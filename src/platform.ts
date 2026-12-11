import { t } from "./locale";
import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from "@capacitor/core";
import { Browser } from "@capacitor/browser";
export const isNative = Capacitor.isNativePlatform();
export type Session = {
  baseUrl: string;
  token: string;
  user: {
    id: string;
    username: string;
  };
};
type HttpResult = {
  status: number;
  headers: Record<string, string>;
  body: string;
  base64: boolean;
};
export type NativeStatus = {
  enabled: boolean;
  connected: boolean;
  lastContact: number;
  batteryExempt: boolean;
  notificationPermission: boolean;
};
export interface MobileBridge {
  computerDisplay(options: {
    active: boolean;
    orientation?: "landscape" | "portrait";
  }): Promise<void>;
  request(options: {
    url: string;
    method: string;
    headers: Record<string, string>;
    body?: string;
    base64?: boolean;
    id: string;
  }): Promise<HttpResult>;
  cancel(options: { id: string }): Promise<void>;
  read(options: { key: string }): Promise<{
    value?: string;
  }>;
  write(options: { key: string; value: string }): Promise<void>;
  remove(options: { key: string }): Promise<void>;
  logout(): Promise<void>;
  notifications(options: { enabled: boolean }): Promise<NativeStatus>;
  notificationStatus(): Promise<NativeStatus>;
  openBatterySettings(): Promise<void>;
  activeChannel(options: { channelId: string | null }): Promise<void>;
  channelRead(options: {
    baseUrl: string;
    userId: string;
    channelId: string;
    lastReadSequence: string;
    lastReadNotificationSequence?: string;
  }): Promise<void>;
  saveFile(options: {
    base64: string;
    name: string;
    mimeType: string;
    share: boolean;
  }): Promise<void>;
  previewPdf(options: { base64: string; name: string }): Promise<void>;
  takeShared(): Promise<{
    text?: string;
    files?: Array<{
      name: string;
      mimeType: string;
      base64: string;
    }>;
  }>;
  startRecording(options: { id: string }): Promise<void>;
  pauseRecording(): Promise<void>;
  resumeRecording(): Promise<void>;
  recordingLevel(): Promise<{ level: number }>;
  stopRecording(options: { id: string; discard: boolean }): Promise<{
    base64?: string;
    mimeType?: string;
    seconds?: number;
  }>;
  addListener(
    name: "notificationOpen" | "shared" | "recordingSaved",
    callback: (data: { channelId?: string; id?: string; error?: string }) => void,
  ): Promise<PluginListenerHandle>;
}
export const native = registerPlugin<MobileBridge>("OpenTeamMobile");
export function normalizeServer(value: string) {
  const u = new URL(
    value.trim().includes("://") ? value.trim() : `https://${value.trim()}`,
  );
  if (u.username || u.password || u.search || u.hash)
    throw new Error(
      t(
        "Bitte nur die Serveradresse eingeben, ohne Zugangsdaten oder Zusatzparameter.",
      ),
    );
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(local && u.protocol === "http:"))
    throw new Error(
      t(
        "F\u00FCr die Verbindung ist eine HTTPS-Adresse mit g\u00FCltigem Zertifikat erforderlich.",
      ),
    );
  return u.href.replace(/\/+$/, "");
}
export function bytesToBase64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192)
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}
export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}
export const platformFetch: typeof fetch = async (input, init) => {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  if (!isNative)
    return fetch(input, { ...init, redirect: "error", credentials: "omit" });
  if (init?.signal?.aborted)
    throw new DOMException(t("Abgebrochen"), "AbortError");
  const id = crypto.randomUUID();
  const headers = new Headers(init?.headers);
  // OpenTeam binds each one-use VNC ticket to the viewer's Origin. Native HTTP
  // has no automatic Origin, while the subsequent WebView WebSocket does.
  if (
    (init?.method ?? "GET").toUpperCase() === "POST" &&
    /\/api\/v0\/bots\/[^/]+\/screen\/vnc$/.test(new URL(url).pathname)
  )
    headers.set("Origin", window.location.origin);
  let body: string | undefined,
    base64 = false;
  if (init?.body != null) {
    if (typeof init.body === "string") body = init.body;
    else {
      body = bytesToBase64(
        new Uint8Array(await new Response(init.body).arrayBuffer()),
      );
      base64 = true;
    }
  }
  const abort = () => {
    void native.cancel({ id });
  };
  init?.signal?.addEventListener("abort", abort, { once: true });
  try {
    const r = await native.request({
      url,
      method: init?.method ?? "GET",
      headers: Object.fromEntries(headers),
      body,
      base64,
      id,
    });
    if (init?.signal?.aborted)
      throw new DOMException(t("Abgebrochen"), "AbortError");
    return new Response(
      r.status === 204 || r.status === 304
        ? null
        : r.base64
          ? fromBase64(r.body)
          : r.body,
      { status: r.status, headers: r.headers },
    );
  } finally {
    init?.signal?.removeEventListener("abort", abort);
  }
};
// The browser build is for local development; production secrets use Android Keystore.
export async function secureRead<T>(key: string): Promise<T | null> {
  const value = isNative
    ? (await native.read({ key })).value
    : sessionStorage.getItem(`ot:${key}`);
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}
export async function secureWrite(key: string, value: unknown) {
  const encoded = JSON.stringify(value);
  if (isNative) await native.write({ key, value: encoded });
  else sessionStorage.setItem(`ot:${key}`, encoded);
}
export async function secureRemove(key: string) {
  if (isNative) await native.remove({ key });
  else sessionStorage.removeItem(`ot:${key}`);
}
export async function openLink(value: string) {
  const u = new URL(value);
  if (!["https:", "http:", "mailto:", "tel:"].includes(u.protocol))
    throw new Error(t("Dieser Linktyp wird nicht ge\u00F6ffnet."));
  if (isNative && /^https?:/.test(u.protocol))
    await Browser.open({ url: u.href });
  else window.open(u.href, "_blank", "noopener,noreferrer");
}
export async function saveBlob(blob: Blob, name: string, share = false) {
  if (isNative)
    await native.saveFile({
      base64: bytesToBase64(new Uint8Array(await blob.arrayBuffer())),
      name,
      mimeType: blob.type || "application/octet-stream",
      share,
    });
  else {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
export function friendlyError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (/401|unauthorized|unauthenticated/i.test(text))
    return t("Deine Anmeldung ist abgelaufen. Bitte erneut anmelden.");
  if (
    /fetch|network|offline|timeout|timed out|unreachable|failed to connect/i.test(
      text,
    )
  )
    return t(
      "Der Server ist gerade nicht erreichbar. Deine Nachricht bleibt gespeichert. Verbindung und Serveradresse pr\u00FCfen.",
    );
  if (/certificate|ssl|tls/i.test(text))
    return t(
      "Das Serverzertifikat ist ung\u00FCltig oder wird nicht vertraut. Bitte das HTTPS-Zertifikat am Server korrigieren.",
    );
  return text
    .replace(/Bearer\s+\S+/gi, t("[Zugangsdaten entfernt]"))
    .slice(0, 600);
}
