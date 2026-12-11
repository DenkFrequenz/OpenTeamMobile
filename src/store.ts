import { t } from "./locale";
import { finishVoiceAudio, discardVoiceAudio } from "./voice-audio";
import { useSyncExternalStore } from "react";
import {
  emptyPersonalView,
  filterBootstrap,
  visibleMessage,
  clearViewHistory,
  type PersonalView,
} from "./personal-view";
import type { SearchResultView } from "@openteam/contracts";
import {
  createOpenTeamClient,
  type OpenTeamClient,
} from "../vendor/packages/client-core/src/client";
import { createOpenTeamAuthClient } from "../vendor/packages/client-core/src/auth";
import { OpenTeamClientError } from "../vendor/packages/client-core/src/http";
import { OPENTEAM_API_PROTOCOL_VERSION } from "../vendor/packages/contracts/src/version-compatibility";
import {
  friendlyError,
  native,
  isNative,
  normalizeServer,
  platformFetch,
  secureRead,
  secureWrite,
  secureRemove,
  type Session,
} from "./platform";
import {
  emptyCache,
  mergeMessages,
  sequence,
  type AssetRef,
  type Cache,
  type ChannelClientState,
  type ChannelMessageView,
  type Draft,
  type Outgoing,
  type VoiceDraft,
} from "./model";
export type AppState = Cache & {
  personalView: PersonalView;
  session: Session | null;
  ready: boolean;
  connection: "connecting" | "online" | "offline" | "signed-out";
  error: string | null;
  selected: string | null;
  targetMessage: string | null;
  live: ChannelClientState | null;
  loading: boolean;
  more: Record<string, string | null>;
  notice: string | null;
  noticeTone: "success" | "info";
  noticeRevision: number;
};
let state: AppState = {
  ...emptyCache(),
  personalView: emptyPersonalView(),
  session: null,
  ready: false,
  connection: "signed-out",
  error: null,
  selected: null,
  targetMessage: null,
  live: null,
  loading: false,
  more: {},
  notice: null,
  noticeTone: "success",
  noticeRevision: 0,
};
const listeners = new Set<() => void>();
let generation = 0,
  client: OpenTeamClient | null = null,
  poll: AbortController | null = null,
  retry: ReturnType<typeof setTimeout> | null = null;
let visibleChannel: string | null = null;
export function setVisibleChannel(id: string | null) {
  visibleChannel = id;
  if (isNative) void native.activeChannel({ channelId: id }).catch(() => {});
  if (id) void loadChannel(id, false).catch(() => {});
}
let saveChain = Promise.resolve(),
  refreshTask: Promise<void> | null = null,
  sendingGeneration: number | null = null,
  cacheKey = "";
let draftTimer: ReturnType<typeof setTimeout> | null = null;
let outboxTimer: ReturnType<typeof setTimeout> | null = null;
let viewSaveChain: Promise<void> = Promise.resolve();
const deletingChannels = new Set<string>();
class PendingDeliveryError extends Error {}
function retryableDelivery(error: unknown) {
  return (
    error instanceof PendingDeliveryError ||
    (error instanceof OpenTeamClientError &&
      (error.code === "offline" ||
        error.code === "invalid_response" ||
        [408, 425, 429].includes(error.status) ||
        error.status >= 500))
  );
}
function scheduleOutbox() {
  if (outboxTimer) clearTimeout(outboxTimer);
  outboxTimer = null;
  if (!client || state.connection !== "online") return;
  const pending = state.outbox.filter((entry) => entry.state === "pending");
  if (!pending.length) return;
  const current = generation;
  const next = Math.min(...pending.map((entry) => entry.retryAt ?? 0));
  outboxTimer = setTimeout(
    () => {
      outboxTimer = null;
      if (current === generation) void flushOutbox();
    },
    Math.max(100, next - Date.now()),
  );
}
let refreshQueued = false;
export const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};
export const getState = () => state;
export const useApp = () => useSyncExternalStore(subscribe, getState, getState);
function patch(next: Partial<AppState>) {
  state = { ...state, ...next };
  const view = state.personalView;
  if (state.bootstrap) state.bootstrap = filterBootstrap(view, state.bootstrap);
  state.messages = Object.fromEntries(
    Object.entries(state.messages).map(([id, messages]) => [
      id,
      messages.filter((m) => visibleMessage(view, m)),
    ]),
  );
  state.drafts = Object.fromEntries(
    Object.entries(state.drafts).map(([id, draft]) => [
      id,
      draft.replyTo && view.messages[draft.replyTo]
        ? { ...draft, replyTo: undefined }
        : draft,
    ]),
  );
  state.more = Object.fromEntries(
    Object.entries(state.more).map(([id, before]) => [
      id,
      before && sequence(before) <= sequence(view.cleared[id]?.sequence)
        ? null
        : before,
    ]),
  );
  for (const f of listeners) f();
}
export function toast(
  notice: string | null,
  noticeTone: "success" | "info" = "success",
) {
  patch({ notice, noticeTone, noticeRevision: state.noticeRevision + 1 });
}
export const api = (): OpenTeamClient => {
  if (!client) throw new Error(t("Bitte zuerst anmelden."));
  return client;
};
export function request<T>(path: string, init?: RequestInit): Promise<T> {
  const s = state.session;
  const current = generation;
  if (!s) return Promise.reject(new Error(t("Bitte zuerst anmelden.")));
  return platformFetch(`${s.baseUrl}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${s.token}`,
      ...Object.fromEntries(new Headers(init?.headers)),
    },
  }).then(async (r) => {
    if (current !== generation)
      throw new Error(t("Das Konto wurde gewechselt."));
    if (r.status === 401) {
      expire();
      throw new Error("401");
    }
    const body = await r.json();
    if (!r.ok)
      throw new Error(body.error?.message ?? `Serverfehler ${r.status}`);
    return body as T;
  });
}
function cache(): Cache {
  return {
    bootstrap: state.bootstrap,
    messages: Object.fromEntries(
      Object.entries(state.messages).map(([k, v]) => [k, v.slice(-200)]),
    ),
    drafts: state.drafts,
    outbox: state.outbox,
    voiceDrafts: state.voiceDrafts,
    pinned: state.pinned,
    active: state.selected,
  };
}
export function persist() {
  if (draftTimer) {
    clearTimeout(draftTimer);
    draftTimer = null;
  }
  if (!cacheKey) return Promise.resolve();
  const key = cacheKey,
    data = cache();
  // Submit now: waiting for an earlier bridge callback can strand the newest
  // snapshot in a WebView that Android is about to destroy. Native storage is
  // serialized across Activities; browser storage is synchronous.
  saveChain = secureWrite(key, data);
  saveChain.catch(() =>
    patch({
      error: t(
        "Der lokale Speicher konnte nicht geschrieben werden. Bitte freien Speicher pr\u00FCfen.",
      ),
    }),
  );
  return saveChain;
}
function stopSync() {
  if (outboxTimer) clearTimeout(outboxTimer);
  outboxTimer = null;
  poll?.abort();
  poll = null;
  if (retry) clearTimeout(retry);
  retry = null;
}
function expire() {
  stopSync();
  generation++;
  client = null;
  patch({
    connection: "signed-out",
    error: t(
      "Deine Anmeldung ist abgelaufen. Melde dich erneut an. Deine Entw\u00FCrfe bleiben auf diesem Ger\u00E4t.",
    ),
  });
}
async function installSession(session: Session) {
  stopSync();
  await persist().catch(() => {});
  const current = ++generation;
  refreshTask = null;
  const key = `cache-${Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`${session.baseUrl}\n${session.user.id}`),
      ),
    ),
  )
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")}`;
  const saved = (await secureRead<Cache>(key)) ?? emptyCache();
  const personalView =
    (await secureRead<PersonalView>(`${key}-personal-view`)) ??
    emptyPersonalView();
  if (current !== generation) return;
  cacheKey = key;
  client = createOpenTeamClient({
    baseUrl: session.baseUrl,
    fetch: platformFetch,
    getAuthToken: () => (current === generation ? session.token : null),
    onUnauthorized: () => {
      if (current === generation) expire();
    },
    eventTransport: "long-poll",
  });
  patch({
    ...emptyCache(),
    ...saved,
    personalView,
    session,
    selected: saved.active,
    ready: true,
    connection: "connecting",
    error: null,
    live: null,
    more: {},
    outbox: saved.outbox.map((o) => ({
      ...o,
      state: o.state === "sending" ? "pending" : o.state,
    })),
  });
  void reconnect(current);
}
export async function initialize() {
  try {
    const session = await secureRead<Session>("session");
    if (session) await installSession(session);
    else patch({ ready: true });
  } catch (e) {
    patch({ ready: true, error: friendlyError(e) });
  }
}
export async function connect(
  base: string,
  username: string,
  password: string,
) {
  const baseUrl = normalizeServer(base);
  const auth = createOpenTeamAuthClient({ baseUrl, fetch: platformFetch });
  const mode = await auth.validateServer();
  if (mode !== "required")
    throw new Error(
      t(
        "Dieser Server hat keine Anmeldung aktiviert. Aktiviere den Zugriffsschutz in OpenTeam, bevor du ihn mit der App verbindest.",
      ),
    );
  const result = await auth.signIn(username, password);
  if (!result.user)
    throw new Error(
      t("Der Server hat keine g\u00FCltige Benutzerkennung geliefert."),
    );
  const session: Session = {
    baseUrl,
    token: result.token,
    user: {
      id: result.user.id,
      username: result.user.username ?? result.user.name,
    },
  };
  await secureWrite("session", session);
  await installSession(session);
}
export async function disconnect() {
  const s = state.session,
    key = cacheKey;
  stopSync();
  generation++;
  client = null;
  cacheKey = "";
  refreshTask = null;
  if (draftTimer) clearTimeout(draftTimer);
  draftTimer = null;
  await saveChain.catch(() => {});
  if (isNative) await native.logout();
  else await secureRemove("session");
  if (key) await secureRemove(key);
  patch({
    ...emptyCache(),
    personalView: emptyPersonalView(),
    session: null,
    ready: true,
    connection: "signed-out",
    error: null,
    selected: null,
    live: null,
    loading: false,
    more: {},
  });
  if (s)
    void createOpenTeamAuthClient({ baseUrl: s.baseUrl, fetch: platformFetch })
      .signOut(s.token)
      .catch(() => {});
}
async function reconnect(current: number) {
  if (current !== generation || !client) return;
  patch({ connection: "connecting" });
  try {
    const version = await api().systemVersion();
    if (version.apiProtocolVersion !== OPENTEAM_API_PROTOCOL_VERSION)
      throw new Error(
        t(
          "Dieser Server verwendet Protokoll {n0}. Die App unterst\u00FCtzt Protokoll {n1} (OpenTeam v0.0.21).",
          { n0: version.apiProtocolVersion, n1: OPENTEAM_API_PROTOCOL_VERSION },
        ),
      );
    await refresh();
    if (current !== generation) return;
    patch({ connection: "online", error: null });
    void flushOutbox();
    startEvents(current);
  } catch (e) {
    if (current !== generation) return;
    patch({ connection: "offline", error: friendlyError(e) });
    retry = setTimeout(() => void reconnect(current), 10000);
  }
}
export async function retryConnection() {
  stopSync();
  await reconnect(generation);
}
export async function refresh() {
  if (refreshTask) {
    refreshQueued = true;
    return refreshTask;
  }
  refreshQueued = false;
  const current = generation;
  const task = (async () => {
    const b = await api().bootstrap();
    if (current !== generation) return;
    const channelIds = new Set(b.channels.map((c) => c.id));
    const retained = <T>(entries: Record<string, T>) =>
      Object.fromEntries(
        Object.entries(entries).filter(([id]) => channelIds.has(id)),
      );
    const messages = retained(state.messages);
    for (const m of b.latestMessages)
      messages[m.channelId] = mergeMessages(messages[m.channelId] ?? [], [m]);
    const echoed = new Set(
      Object.values(messages)
        .flat()
        .map((m) => m.clientId)
        .filter(Boolean),
    );
    const confirmedAudio = state.outbox.filter(o => o.voiceId && echoed.has(o.id));
    patch({
      bootstrap: b,
      messages,
      drafts: retained(state.drafts),
      pinned: state.pinned.filter((id) => channelIds.has(id)),
      more: retained(state.more),
      outbox: state.outbox.filter(
        (o) => channelIds.has(o.channelId) && !echoed.has(o.id),
      ),
      connection: "online",
    });
    if (state.selected && !channelIds.has(state.selected)) selectChannel(null);
    if (state.selected) await loadChannel(state.selected, false);
    await persist();
    for (const entry of confirmedAudio) await discardVoiceAudio(entry.voiceId!).catch(() => {});
  })().finally(() => {
    if (refreshTask === task) {
      refreshTask = null;
      if (refreshQueued && current === generation)
        void refresh().catch((e) => patch({ error: friendlyError(e) }));
    }
  });
  refreshTask = task;
  return task;
}
function startEvents(current: number) {
  poll?.abort();
  const controller = new AbortController();
  poll = controller;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  void api()
    .listenForEvents(
      state.bootstrap?.cursor ?? "0",
      {
        onEvent: () => {
          if (debounce) return;
          debounce = setTimeout(() => {
            debounce = undefined;
            if (current === generation)
              void refresh().catch((e) => patch({ error: friendlyError(e) }));
          }, 200);
        },
        onOpen: () => {
          if (current === generation) patch({ connection: "online" });
        },
      },
      controller.signal,
    )
    .catch((e) => {
      if (current === generation && !controller.signal.aborted) {
        patch({ connection: "offline", error: friendlyError(e) });
        retry = setTimeout(() => void reconnect(current), 3000);
      }
    })
    .finally(() => {
      if (debounce) clearTimeout(debounce);
    });
}
export async function loadChannel(id: string, showLoading = true) {
  const current = generation;
  if (showLoading) patch({ loading: true });
  try {
    const [page, live] = await Promise.all([
      api().channelHistory(id, { limit: 80 }),
      api().channelState(id),
    ]);
    if (current !== generation) return;
    patch({
      messages: {
        ...state.messages,
        [id]: mergeMessages(state.messages[id] ?? [], [
          ...page.threadContext,
          ...page.messages,
        ]),
      },
      more: { ...state.more, [id]: page.hasMore ? page.beforeSequence : null },
      ...(state.selected === id ? { live } : {}),
      loading: false,
    });
    if (
      visibleChannel === id &&
      state.selected === id &&
      document.visibilityState === "visible"
    ) {
      const session = state.session;
      const notificationCursor = state.bootstrap?.channels.find(
        (channel) => channel.id === id,
      )?.notificationState?.notificationCursor;
      void api()
        .markChannelRead(
          id,
          page.messages.at(-1)?.sequence ?? "0",
          notificationCursor,
        )
        .then(async (read) => {
          if (current !== generation || !session) return;
          if (isNative)
            await native.channelRead({
              baseUrl: session.baseUrl,
              userId: session.user.id,
              channelId: id,
              lastReadSequence: read.lastReadSequence,
              lastReadNotificationSequence: read.lastReadNotificationSequence,
            });
        })
        .catch(() => {});
    }
    void persist();
  } catch (e) {
    if (current === generation)
      patch({ loading: false, error: friendlyError(e) });
    throw e;
  }
}
export function selectChannel(id: string | null) {
  if (id && state.personalView.chats[id]) {
    void changePersonalView((view) => {
      const chats = { ...view.chats };
      delete chats[id];
      return { ...view, chats };
    })
      .then(async () => {
        await refresh();
        selectChannel(id);
      })
      .catch((e) => toast(friendlyError(e)));
    return;
  }
  patch({ selected: id, live: null, targetMessage: null });
  void persist();
}
export async function revealMessage(channelId: string, messageId: string) {
  if (
    state.personalView.messages[messageId] ||
    state.personalView.chats[channelId]
  )
    return;
  const current = generation;
  selectChannel(channelId);
  const context = await api().messageContext(messageId, {
    before: 25,
    after: 25,
  });
  if (current !== generation || state.selected !== channelId) return;
  patch({
    targetMessage: messageId,
    messages: {
      ...state.messages,
      [channelId]: mergeMessages(state.messages[channelId] ?? [], [
        ...context.threadContext,
        ...context.messages,
      ]),
    },
  });
}
export async function loadOlder(id: string) {
  const before = state.more[id];
  if (!before) return;
  const current = generation;
  const page = await api().channelHistory(id, {
    beforeSequence: before,
    limit: 80,
  });
  if (current !== generation) return;
  patch({
    messages: {
      ...state.messages,
      [id]: mergeMessages(state.messages[id] ?? [], [
        ...page.threadContext,
        ...page.messages,
      ]),
    },
    more: { ...state.more, [id]: page.hasMore ? page.beforeSequence : null },
  });
}
export function updateDraft(id: string, change: Partial<Draft>) {
  patch({
    drafts: {
      ...state.drafts,
      [id]: {
        ...(state.drafts[id] ?? { content: "", attachments: [] }),
        ...change,
      },
    },
  });
  if (isNative) void persist();
  else {
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(() => void persist(), 250);
  }
}
export function pinChannel(id: string) {
  patch({
    pinned: state.pinned.includes(id)
      ? state.pinned.filter((p) => p !== id)
      : [...state.pinned, id],
  });
  void persist();
}
export async function enqueue(id: string, message?: Draft) {
  if (deletingChannels.has(id))
    throw new Error(
      t("Der Chat wird gerade gel\u00F6scht. Bitte kurz warten."),
    );
  const current = generation;
  const d = message ?? state.drafts[id];
  if (!d || (!d.content.trim() && !d.attachments.length)) return;
  const bot = state.bootstrap?.bots.find((b) => b.dmChannelId === id);
  const outgoing: Outgoing = {
    id: crypto.randomUUID(),
    channelId: id,
    conversationId: bot?.conversationId,
    content: d.content.trim(),
    attachments: d.attachments,
    replyTo: d.replyTo,
    createdAt: new Date().toISOString(),
    state: "pending",
  };
  const previous = state.drafts;
  patch({
    outbox: [...state.outbox, outgoing],
    drafts: message
      ? state.drafts
      : { ...state.drafts, [id]: { content: "", attachments: [] } },
  });
  try {
    await persist();
  } catch (e) {
    if (current !== generation) throw e;
    patch({
      outbox: state.outbox.filter((o) => o.id !== outgoing.id),
      drafts: message ? state.drafts : previous,
    });
    throw e;
  }
  void flushOutbox();
}
// A recording is registered durably before the microphone opens. Its UUID is
// also the delivery nonce, so recovery cannot create a second message.
export async function createVoiceDraft(channelId: string, replyTo?: string): Promise<VoiceDraft> {
  if (!state.session) throw new Error(t("Bitte zuerst anmelden."));
  if (state.voiceDrafts[channelId]) return state.voiceDrafts[channelId];
  const draft: VoiceDraft = { id: crypto.randomUUID(), channelId, replyTo, createdAt: new Date().toISOString() };
  patch({ voiceDrafts: { ...state.voiceDrafts, [channelId]: draft } });
  await persist();
  return draft;
}
export async function discardVoiceDraft(draft: VoiceDraft) {
  const previous = state.voiceDrafts;
  const next = { ...previous };
  if (next[draft.channelId]?.id !== draft.id) return;
  delete next[draft.channelId];
  patch({ voiceDrafts: next });
  try { await persist(); } catch (error) { patch({ voiceDrafts: previous }); throw error; }
  await discardVoiceAudio(draft.id);
}
export async function enqueueVoice(draft: VoiceDraft) {
  if (!state.session || state.voiceDrafts[draft.channelId]?.id !== draft.id)
    throw new Error(t("Die Aufnahme ist in diesem Konto nicht verfügbar."));
  if (deletingChannels.has(draft.channelId)) throw new Error(t("Der Chat wird gerade gelöscht. Bitte kurz warten."));
  const current = generation;
  const drafts = { ...state.voiceDrafts };
  delete drafts[draft.channelId];
  const bot = state.bootstrap?.bots.find(bot => bot.dmChannelId === draft.channelId);
  const outgoing: Outgoing = { ...draft, conversationId: bot?.conversationId, voiceId: draft.id, content: "", attachments: [], state: "pending" };
  patch({ voiceDrafts: drafts, outbox: [...state.outbox, outgoing] });
  try { await persist(); } catch (error) {
    if (current === generation) patch({ voiceDrafts: { ...state.voiceDrafts, [draft.channelId]: draft }, outbox: state.outbox.filter(entry => entry.id !== draft.id) });
    throw error;
  }
  // Finish capture even while offline. The outbox owns both audio and sending.
  void finishVoiceAudio(draft.id).catch(() => {});
  void flushOutbox();
}
export async function retryOutgoing(id: string) {
  patch({
    outbox: state.outbox.map((o) =>
      o.id === id
        ? { ...o, state: "pending", error: undefined, attempts: 0, retryAt: 0 }
        : o,
    ),
  });
  await persist();
  void flushOutbox();
}
export async function discardOutgoing(id: string) {
  const entry = state.outbox.find(o => o.id === id);
  patch({ outbox: state.outbox.filter((o) => o.id !== id) });
  await persist();
  if (entry?.voiceId) await discardVoiceAudio(entry.voiceId);
}
async function flushOutbox() {
  if (
    sendingGeneration === generation ||
    state.connection !== "online" ||
    !client
  )
    return;
  const current = generation;
  const owner = client;
  sendingGeneration = current;
  try {
    for (const entry of [...state.outbox]) {
      if (current !== generation || state.connection !== "online") break;
      if (
        deletingChannels.has(entry.channelId) ||
        !state.outbox.some((o) => o.id === entry.id)
      )
        continue;
      if (entry.state === "failed" || (entry.retryAt ?? 0) > Date.now())
        continue;
      patch({
        outbox: state.outbox.map((o) =>
          o.id === entry.id ? { ...o, state: "sending" } : o,
        ),
      });
      try {
        let content = entry.content;
        if (entry.voiceId && !content) {
          const audio = await finishVoiceAudio(entry.voiceId);
          if (current !== generation || !state.outbox.some(o => o.id === entry.id)) break;
          content = (await owner.transcribeAudio(audio.blob)).text.trim();
          if (current !== generation) break;
          if (!state.outbox.some(o => o.id === entry.id)) continue;
          if (!content) throw new Error(t("Es wurde keine Sprache erkannt. Bitte erneut versuchen."));
          patch({ outbox: state.outbox.map(o => o.id === entry.id ? { ...o, content } : o) });
          await persist();
        }
        // A lost acknowledgement must be reconciled before the same nonce is retried.
        const status = await owner.messageDeliveryStatus(
          entry.channelId,
          entry.id,
        );
        if (current !== generation) break;
        let message = status.message;
        if (status.status === "rejected")
          throw new Error(
            status.messageText ??
              t("Die Nachricht wurde vom Server abgelehnt."),
          );
        if (
          status.status === "pending" ||
          status.status === "unknown_durability" ||
          (status.status === "accepted" && !message)
        )
          throw new PendingDeliveryError(
            t(
              "Der Server pr\u00FCft die Zustellung noch. Die App pr\u00FCft automatisch weiter.",
            ),
          );
        if (!message) {
          if (
            deletingChannels.has(entry.channelId) ||
            !state.outbox.some((o) => o.id === entry.id)
          ) {
            patch({
              outbox: state.outbox.map((o) =>
                o.id === entry.id ? { ...o, state: "pending" } : o,
              ),
            });
            continue;
          }
          const send = entry.conversationId
            ? owner.sendDirectMessage.bind(null, entry.conversationId)
            : owner.sendChannelMessage.bind(null, entry.channelId);
          message = (
            await send(content, entry.attachments, entry.replyTo, {
              clientId: entry.id,
            })
          ).message;
        }
        if (current !== generation) break;
        patch({
          messages: {
            ...state.messages,
            [entry.channelId]: mergeMessages(
              state.messages[entry.channelId] ?? [],
              [message],
            ),
          },
          outbox: state.outbox.filter((o) => o.id !== entry.id),
        });
        await persist();
        if (entry.voiceId) await discardVoiceAudio(entry.voiceId).catch(() => {});
      } catch (e) {
        if (current !== generation) break;
        const automatic = retryableDelivery(e);
        const attempts = (entry.attempts ?? 0) + 1;
        patch({
          outbox: state.outbox.map((o) =>
            o.id === entry.id
              ? {
                  ...o,
                  state: automatic ? "pending" : "failed",
                  error: friendlyError(e),
                  attempts,
                  retryAt: automatic
                    ? Date.now() +
                      Math.min(30000, 2000 * 2 ** Math.min(attempts - 1, 4))
                    : undefined,
                }
              : o,
          ),
        });
        await persist();
      }
    }
  } finally {
    if (sendingGeneration === current) {
      sendingGeneration = null;
      scheduleOutbox();
    }
  }
}
export async function replaceMessage(message: ChannelMessageView) {
  if (!state.bootstrap?.channels.some((c) => c.id === message.channelId))
    return;
  patch({
    messages: {
      ...state.messages,
      [message.channelId]: mergeMessages(
        state.messages[message.channelId] ?? [],
        [message],
      ),
    },
  });
  await persist();
}
export async function upload(file: File): Promise<AssetRef> {
  const current = generation;
  const limit = Math.min(
    state.bootstrap?.capabilities.uploads.maxRegularBytes ?? 25 * 1024 * 1024,
    25 * 1024 * 1024,
  );
  if (file.size > limit)
    throw new Error(
      t(
        "Die Datei ist zu gro\u00DF. In dieser App sind maximal {n0} MB pro Datei m\u00F6glich.",
        { n0: Math.floor(limit / 1048576) },
      ),
    );
  const result = await api().uploadAsset(file, file.name, file.type);
  if (current !== generation)
    throw new Error(t("Das Konto wurde w\u00E4hrend des Uploads gewechselt."));
  return result;
}
export async function assetBlob(a: AssetRef, options: { preview?: boolean; signal?: AbortSignal } = {}) {
  const s = state.session;
  const current = generation;
  if (!s) throw new Error(t("Bitte anmelden."));
  const original = api().assetUrl(a);
  const init = { headers: { authorization: `Bearer ${s.token}` }, signal: options.signal };
  let url = original;
  if (options.preview && ["image/jpeg", "image/png", "image/webp"].includes(a.mimeType)) {
    const preview = new URL(original);
    preview.pathname += "/preview";
    preview.search = "width=256&height=256&fit=contain";
    url = preview.toString();
  }
  let r = await platformFetch(url, init);
  if (url !== original && [404, 415].includes(r.status)) {
    await r.body?.cancel();
    r = await platformFetch(original, init);
  }
  if (!r.ok)
    throw new Error(
      t("Datei konnte nicht geladen werden ({n0}).", { n0: r.status }),
    );
  const blob = await r.blob();
  if (current !== generation) throw new Error(t("Die Verbindung wurde gewechselt. Bitte erneut versuchen."));
  return blob;
}
export function sortedChannels(archived = false) {
  return [...(state.bootstrap?.channels ?? [])]
    .filter((c) => !c.hiddenFromSidebar && !state.personalView.chats[c.id])
    .filter((c) => !!state.personalView.archived?.[c.id] === archived)
    .sort(
      (a, b) =>
        Number(state.pinned.includes(b.id)) -
          Number(state.pinned.includes(a.id)) ||
        (state.messages[b.id]?.at(-1)?.createdAt ?? b.updatedAt).localeCompare(
          state.messages[a.id]?.at(-1)?.createdAt ?? a.updatedAt,
        ),
    );
}
export function pendingCount() {
  return state.outbox.length;
}
/** Durable before success is shown; separate from the disposable message cache. */
function changePersonalView(change: (view: PersonalView) => PersonalView) {
  const current = generation,
    key = cacheKey;
  const task = viewSaveChain
    .catch(() => {})
    .then(async () => {
      if (!key || current !== generation)
        throw new Error(
          t("Die Verbindung wurde gewechselt. Bitte erneut versuchen."),
        );
      const personalView = change(state.personalView);
      await secureWrite(`${key}-personal-view`, personalView);
      if (current !== generation) return;
      patch({ personalView });
      await persist();
    });
  viewSaveChain = task;
  return task;
}
export function isVisibleMessage(message: {
  id: string;
  channelId: string;
  sequence?: string;
  createdAt: string;
}) {
  return visibleMessage(state.personalView, message);
}
export function visibleSearchResults(results: SearchResultView[]) {
  const view = state.personalView;
  return results.filter((result) => {
    if (result.botId && view.bots[result.botId]) return false;
    if (
      result.channelId &&
      (view.chats[result.channelId] ||
        Object.values(view.bots).includes(result.channelId))
    )
      return false;
    return (
      !result.messageId ||
      (!!result.channelId &&
        visibleMessage(view, {
          id: result.messageId,
          channelId: result.channelId,
          createdAt: result.createdAt,
        }))
    );
  });
}
export async function deleteMessageForMe(message: ChannelMessageView) {
  await changePersonalView((view) => ({
    ...view,
    messages: { ...view.messages, [message.id]: message.channelId },
  }));
}
export async function setPersonalRemark(channelId: string, value: string) {
  const remark = value.replace(/\s+/gu, " ").trim();
  if (remark.length > 100)
    throw new Error(t("Die Bemerkung darf höchstens 100 Zeichen enthalten."));
  await changePersonalView((view) => {
    const remarks = { ...view.remarks };
    if (remark) remarks[channelId] = remark;
    else delete remarks[channelId];
    return { ...view, remarks };
  });
}
export async function archiveChatForMe(channelId: string, archive = true) {
  await changePersonalView((view) => {
    const archived = { ...view.archived };
    if (archive) archived[channelId] = true;
    else delete archived[channelId];
    return { ...view, archived };
  });
  if (archive && state.selected === channelId) selectChannel(null);
}
function pruneChannelDrafts(ids: string[]) {
  const removed = new Set(ids);
  patch({
    drafts: Object.fromEntries(
      Object.entries(state.drafts).filter(([id]) => !removed.has(id)),
    ),
    pinned: state.pinned.filter((id) => !removed.has(id)),
    outbox: state.outbox.filter((entry) => !removed.has(entry.channelId)),
  });
}
async function waitForPendingSends(ids: string[], current: number) {
  const deadline = Date.now() + 45000;
  while (
    state.outbox.some((o) => ids.includes(o.channelId) && o.state === "sending")
  ) {
    if (current !== generation)
      throw new Error(
        t("Die Verbindung wurde gewechselt. Bitte erneut versuchen."),
      );
    if (Date.now() >= deadline)
      throw new Error(
        t(
          "Die Zustellung einer Nachricht ist noch nicht best\u00E4tigt. Bitte danach erneut l\u00F6schen.",
        ),
      );
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  // An earlier lost HTTP response may already have reached the server. Do not
  // mistake its queued retry for an unsent draft and let it reappear later.
  for (const entry of state.outbox.filter(
    (o) =>
      ids.includes(o.channelId) &&
      o.state === "pending" &&
      (o.attempts ?? 0) > 0,
  )) {
    const delivery = await api().messageDeliveryStatus(
      entry.channelId,
      entry.id,
    );
    if (
      ["pending", "unknown_durability"].includes(delivery.status) ||
      (delivery.status === "accepted" && !delivery.message)
    )
      throw new Error(
        t(
          "Der Server pr\u00FCft eine fr\u00FChere Zustellung noch. Bitte danach erneut l\u00F6schen.",
        ),
      );
  }
}
/** Read the server's latest sequence, including history that was never downloaded. */
async function clearPersonalHistories(ids: string[], hide: boolean) {
  const current = generation;
  for (const id of ids) {
    if (deletingChannels.has(id))
      throw new Error(t("Dieser Chat wird bereits gel\u00F6scht."));
  }
  ids.forEach((id) => deletingChannels.add(id));
  try {
    await waitForPendingSends(ids, current);
    const latest: Record<string, ChannelMessageView[]> = {};
    // Bound network concurrency while deleting every selected history.
    for (let i = 0; i < ids.length; i += 4) {
      await Promise.all(
        ids.slice(i, i + 4).map(async (id) => {
          const page = await api().channelHistory(id, { limit: 1 });
          latest[id] = [...page.threadContext, ...page.messages];
        }),
      );
    }
    if (current !== generation)
      throw new Error(
        t("Die Verbindung wurde gewechselt. Bitte erneut versuchen."),
      );
    await changePersonalView((view) =>
      ids.reduce(
        (value, id) => clearViewHistory(value, id, latest[id], hide),
        view,
      ),
    );
    if (current !== generation) return;
    pruneChannelDrafts(ids);
    if (hide && state.selected && ids.includes(state.selected))
      selectChannel(null);
    await persist();
    for (const id of ids)
      void api()
        .markChannelRead(id)
        .catch(() => {});
  } finally {
    ids.forEach((id) => deletingChannels.delete(id));
    scheduleOutbox();
  }
}
export const clearHistoryForMe = (channelId: string) =>
  clearPersonalHistories([channelId], false);
export const deleteChatForMe = (channelId: string) =>
  clearPersonalHistories([channelId], true);
export async function clearAllHistoriesForMe() {
  const current = generation;
  const bootstrap = await api().bootstrap();
  if (current !== generation)
    throw new Error(t("Die Verbindung wurde gewechselt."));
  await clearPersonalHistories(
    bootstrap.channels.map((c) => c.id),
    true,
  );
}
export async function deleteAgentForMe(botId: string) {
  const bot = state.bootstrap?.bots.find((b) => b.id === botId);
  if (!bot) throw new Error(t("Dieser Agent ist bereits entfernt."));
  const current = generation;
  if (deletingChannels.has(bot.dmChannelId))
    throw new Error(t("Dieser Agent wird bereits entfernt."));
  deletingChannels.add(bot.dmChannelId);
  try {
    await waitForPendingSends([bot.dmChannelId], current);
    // The server cancels runs, child agents and routines before acknowledging.
    // It may retain historical records: the UI explicitly states this scope.
    try {
      await api().archiveBot(botId);
    } catch (error) {
      if (!(error instanceof OpenTeamClientError && error.status === 404))
        throw error;
    }
    if (current !== generation) return;
    await changePersonalView((view) => ({
      ...view,
      bots: { ...view.bots, [botId]: bot.dmChannelId },
      chats: { ...view.chats, [bot.dmChannelId]: true },
    }));
    if (current !== generation) return;
    pruneChannelDrafts([bot.dmChannelId]);
    if (state.selected === bot.dmChannelId) selectChannel(null);
    await persist();
    await refresh();
  } finally {
    deletingChannels.delete(bot.dmChannelId);
    scheduleOutbox();
  }
}
window.addEventListener("online", () => {
  if (state.session) void retryConnection();
});
window.addEventListener("offline", () => patch({ connection: "offline" }));
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && client) void retryConnection();
  else void persist();
});
window.addEventListener("pagehide", () => void persist());
