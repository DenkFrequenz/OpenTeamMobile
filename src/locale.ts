import { useSyncExternalStore } from "react";
import english from "./locales/en.json";
import pluginGerman from "./locales/plugins-de.json";

export type Language = "de" | "en";
let language: Language = "de";
const listeners = new Set<() => void>();
export const getLanguage = () => language;
export const locale = () => (language === "de" ? "de-DE" : "en-GB");
export function setLanguage(next: Language) {
  if (next !== "de" && next !== "en") return;
  language = next;
  if (typeof document !== "undefined") document.documentElement.lang = next;
  listeners.forEach((fn) => fn());
}
export function useLanguage() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    getLanguage,
    getLanguage,
  );
}
/** Only explicitly marked interface copy passes through this catalog. User content never does. */
export function t(
  source: string,
  values: Record<string, string | number> = {},
): string {
  const key = source.replace(/\s+/g, " ").trim();
  const translation = (english as Record<string, string>)[key];
  const text =
    language === "en" && translation
      ? (source.match(/^\s*/)?.[0] ?? "") +
        translation +
        (source.match(/\s*$/)?.[0] ?? "")
      : source;
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

/** Official metadata is translated only for display; identifiers and form values stay intact. */
export function pluginText(source: string): string {
  return language === "de"
    ? ((pluginGerman as Record<string, string>)[source] ?? source)
    : t(source);
}
const statusNames: Record<string, string> = {
  running: "Läuft",
  queued: "In Warteschlange",
  waiting: "Wartet",
  completed: "Abgeschlossen",
  failed: "Fehlgeschlagen",
  cancelled: "Abgebrochen",
  ready: "Verbunden",
  disconnected: "Getrennt",
  needs_auth: "Anmeldung erforderlich",
  connecting: "Verbindet",
  error: "Fehler",
  blocked: "Blockiert",
  pending: "Ausstehend",
  stopped: "Beendet",
  message: "Nachricht",
  bot: "Agent",
  channel: "Chat",
  file: "Datei",
  memory: "Wissen",
  conversation: "Unterhaltung",
  group: "Gruppe",
  skill: "Skill",
};
export const statusLabel = (value: string) => t(statusNames[value] ?? value);
