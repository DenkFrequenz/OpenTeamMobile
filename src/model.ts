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
  pinned: string[];
  active: string | null;
};
export const emptyCache = (): Cache => ({
  bootstrap: null,
  messages: {},
  drafts: {},
  outbox: [],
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
export function attachments(m: ChannelMessageView): AssetRef[] {
  const v = metadata(m).attachments;
  return Array.isArray(v)
    ? v.filter(
        (a): a is AssetRef =>
          !!a &&
          typeof a.assetId === "string" &&
          typeof a.fileName === "string",
      )
    : [];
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
