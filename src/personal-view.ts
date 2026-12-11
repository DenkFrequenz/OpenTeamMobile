import type { ChannelMessageView, ClientBootstrapView } from "./model";
import { sequence } from "./model";

/** Local account display preferences, kept outside all agent and server data. */
export type PersonalView = {
  version: 1;
  messages: Record<string, string>;
  cleared: Record<string, { sequence: string; createdAt: string }>;
  chats: Record<string, true>;
  bots: Record<string, string>;
  archived?: Record<string, true>;
  remarks?: Record<string, string>;
};
export const emptyPersonalView = (): PersonalView => ({
  version: 1,
  messages: {},
  cleared: {},
  chats: {},
  bots: {},
});

export function visibleMessage(
  view: PersonalView,
  message: {
    id: string;
    channelId: string;
    sequence?: string;
    createdAt: string;
  },
) {
  if (
    view.messages[message.id] ||
    Object.values(view.bots).includes(message.channelId)
  )
    return false;
  const cutoff = view.cleared[message.channelId];
  if (!cutoff) return true;
  // Message sequences are monotonic decimal strings, not JavaScript numbers.
  return message.sequence !== undefined
    ? sequence(message.sequence) > sequence(cutoff.sequence)
    : message.createdAt > cutoff.createdAt;
}

export function clearViewHistory(
  view: PersonalView,
  channelId: string,
  messages: ChannelMessageView[],
  hide = false,
): PersonalView {
  let cutoff = view.cleared[channelId] ?? { sequence: "0", createdAt: "" };
  for (const message of messages) {
    if (message.channelId !== channelId) continue;
    cutoff = {
      sequence:
        sequence(message.sequence) > sequence(cutoff.sequence)
          ? message.sequence
          : cutoff.sequence,
      createdAt:
        message.createdAt > cutoff.createdAt
          ? message.createdAt
          : cutoff.createdAt,
    };
  }
  return {
    ...view,
    messages: Object.fromEntries(
      Object.entries(view.messages).filter(
        ([, channel]) => channel !== channelId,
      ),
    ),
    cleared: { ...view.cleared, [channelId]: cutoff },
    chats: hide ? { ...view.chats, [channelId]: true } : view.chats,
  };
}

export function filterBootstrap(
  view: PersonalView,
  bootstrap: ClientBootstrapView,
): ClientBootstrapView {
  const removed = new Set([
    ...Object.keys(view.bots),
    ...bootstrap.bots.filter((b) => b.status === "archived").map((b) => b.id),
  ]);
  const removedChannels = new Set([
    ...Object.values(view.bots),
    ...bootstrap.bots
      .filter((b) => removed.has(b.id))
      .map((b) => b.dmChannelId),
  ]);
  return {
    ...bootstrap,
    bots: bootstrap.bots.filter((b) => !removed.has(b.id)),
    channels: bootstrap.channels
      .filter((c) => !removedChannels.has(c.id))
      .map((c) => ({
        ...c,
        members: c.members.filter((m) => !removed.has(m.botId)),
        ...(view.chats[c.id]
          ? { hiddenFromSidebar: true, unreadCount: 0 }
          : {}),
      })),
    latestMessages: bootstrap.latestMessages.filter(
      (m) => !removedChannels.has(m.channelId) && visibleMessage(view, m),
    ),
    activeRuns: bootstrap.activeRuns.filter(
      (r) => !removed.has(r.botId) && !removedChannels.has(r.channelId ?? ""),
    ),
  };
}
