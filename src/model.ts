import { locale } from "./locale";
import type {
  AssetRef,
  BotView,
  ChannelMessageView,
  ChannelView,
  ClientBootstrapView,
  ChannelClientState,
} from "@openteam/contracts";
export type {
  AssetRef,
  BotView,
  ChannelMessageView,
  ChannelView,
  ClientBootstrapView,
  ChannelClientState,
};
export type Outgoing = {
  id: string;
  channelId: string;
  conversationId?: string;
  content: string;
  attachments: AssetRef[];
  replyTo?: string;
  createdAt: string;
  state: "pending" | "sending" | "failed";
  error?: string;
  attempts?: number;
  retryAt?: number;
  voiceId?: string;
};
export type VoiceDraft = {
  id: string;
  channelId: string;
  replyTo?: string;
  createdAt: string;
};
export type Draft = {
  content: string;
  attachments: AssetRef[];
  replyTo?: string;
};
export type Cache = {
  bootstrap: ClientBootstrapView | null;
  messages: Record<string, ChannelMessageView[]>;
  drafts: Record<string, Draft>;
  outbox: Outgoing[];
  voiceDrafts: Record<string, VoiceDraft>;
  pinned: string[];
  active: string | null;
};
export const emptyCache = (): Cache => ({
  bootstrap: null,
  messages: {},
  drafts: {},
  outbox: [],
  voiceDrafts: {},
  pinned: [],
  active: null,
});
export const metadata = (m: ChannelMessageView): Record<string, unknown> =>
  m.metadata && typeof m.metadata === "object"
    ? (m.metadata as Record<string, unknown>)
    : {};
export const sequence = (s?: string | null) =>
  s && /^\d+$/.test(s) ? BigInt(s) : 0n;
export function mergeMessages(
  previous: ChannelMessageView[],
  next: ChannelMessageView[],
) {
  const rows = new Map(previous.map((m) => [m.id, m]));
  for (const m of next) {
    if (m.clientId)
      for (const [id, old] of rows)
        if (old.clientId === m.clientId && id !== m.id) rows.delete(id);
    rows.set(m.id, m);
  }
  return [...rows.values()].sort((a, b) =>
    sequence(a.sequence) < sequence(b.sequence)
      ? -1
      : sequence(a.sequence) > sequence(b.sequence)
        ? 1
        : a.createdAt.localeCompare(b.createdAt),
  );
}
function isAssetRef(value: unknown): value is AssetRef {
  if (!value || typeof value !== "object") return false;
  const file = value as Record<string, unknown>;
  return (
    typeof file.assetId === "string" && /^[a-f0-9]{64}$/.test(file.assetId) &&
    typeof file.fileName === "string" && file.fileName.length > 0 && file.fileName.length <= 255 &&
    typeof file.mimeType === "string" && file.mimeType.length > 0 && file.mimeType.length <= 120 &&
    typeof file.byteSize === "number" && Number.isInteger(file.byteSize) && file.byteSize >= 0 && file.byteSize <= 200 * 1024 * 1024 &&
    typeof file.kind === "string" && ["image", "video", "audio", "pdf", "text", "file"].includes(file.kind)
  );
}
export function attachments(m: ChannelMessageView): AssetRef[] {
  const data = metadata(m);
  // Agent SendMessage uses a singular reference; client uploads use an array.
  const candidates = [
    ...(Array.isArray(data.attachments) ? data.attachments : []),
    data.attachment,
  ];
  const files = new Map<string, AssetRef>();
  for (const candidate of candidates)
    if (isAssetRef(candidate) && !files.has(candidate.assetId))
      files.set(candidate.assetId, candidate);
  return [...files.values()];
}
export function channelLabel(channel: ChannelView, bots: BotView[]) {
  return channel.kind === "bot_dm"
    ? (bots.find((b) => b.dmChannelId === channel.id)?.name ?? channel.name)
    : channel.name;
}
export const isWorking = (status: string) =>
  ["queued", "running", "provisioning"].includes(status);
export const dateTime = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString(locale(), {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "–";
export const fileSize = (n: number) =>
  n < 1024
    ? `${n} B`
    : n < 1048576
      ? `${(n / 1024).toFixed(0)} KB`
      : `${(n / 1048576).toFixed(1)} MB`;
