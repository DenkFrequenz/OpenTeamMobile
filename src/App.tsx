import { statusLabel } from "./locale";
import { t, locale } from "./locale";
import { useLanguage, setLanguage, type Language } from "./locale";
import { Setup } from "./Setup";
import { useLongPress } from "./useLongPress";
import { useAgentAction } from "./useAgentAction";
import { useEffect, useRef, useState } from "react";
import { DeletionDialog, type DeletionTarget } from "./DeletionDialog";
import { App as CapacitorApp } from "@capacitor/app";
import {
  Archive,
  ArchiveRestore,
  Pin,
  Bell,
  Check,
  Info,
  ChevronRight,
  Clock3,
  LayoutDashboard,
  LoaderCircle,
  MessageSquare,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Users,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import type { SearchResultView } from "@openteam/contracts";
import {
  archiveChatForMe,
  pinChannel,
  revealMessage,
  api,
  getState,
  initialize,
  retryConnection,
  selectChannel,
  sortedChannels,
  toast,
  updateDraft,
  upload,
  useApp,
  visibleSearchResults,
} from "./store";
import { channelLabel } from "./model";
import {
  friendlyError,
  fromBase64,
  isNative,
  native,
  openLink,
  secureRead,
} from "./platform";
import {
  Avatar,
  Badge,
  Button,
  Empty,
  ErrorBox,
  IconButton,
  PageHeader,
  SearchDock,
  Sheet,
  useAction,
} from "./ui";
import { BotEditor, GroupEditor, Tasks } from "./Team";
import { Team } from "./TeamRoster";
import { Settings, applyPreferences, type Preferences } from "./Settings";
import { Chat } from "./Chat";
import { MarkdownPreview } from "./MarkdownPreview";
import { Screen } from "./Screen";
import { Home } from "./Home";
import { PersonalName, PersonalRemarkEditor, RemarkAction } from "./PersonalRemark";
function ChatRow({
  children,
  onOpen,
  onMenu,
  selected,
}: {
  children: React.ReactNode;
  onOpen: () => void;
  onMenu: () => void;
  selected: boolean;
}) {
  const press = useLongPress(onMenu, onOpen);
  return (
    <button
      className={`chat-row ${selected ? "selected" : ""}`}
      aria-haspopup="dialog"
      {...press}
    >
      {children}
    </button>
  );
}
function Inbox({ onScreen }: { onScreen: (id: string) => void }) {
  const [chatMenu, setChatMenu] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [deletion, setDeletion] = useState<DeletionTarget | null>(null);
  const [remark, setRemark] = useState<{ id: string; name: string } | null>(null);
  const s = useApp(),
    [filter, setFilter] = useState("all"),
    [query, setQuery] = useState(""),
    [results, setResults] = useState<SearchResultView[] | null>(null),
    [newItem, setNewItem] = useState<"choose" | "bot" | "group" | null>(null);
  const agentAction = useAgentAction();
  const a = useAction();
  const channels = sortedChannels(filter === "archived").filter(
    (c) =>
      (filter !== "groups" || c.kind === "group") &&
      (filter !== "unread" || (c.unreadCount ?? 0) > 0),
  );
  useEffect(() => {
    if (!query.trim()) {
      setResults(null);
      return;
    }
    const abort = new AbortController();
    const timer = setTimeout(() => {
      void api()
        .search(query, "all", abort.signal)
        .then((r) => setResults(visibleSearchResults(r.results)))
        .catch(() => {});
    }, 350);
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [query, s.personalView]);
  const working =
    s.bootstrap?.activeRuns.filter((r) =>
      ["queued", "running"].includes(r.status),
    ).length ?? 0;
  return (
    <div className={`inbox ${s.selected ? "has-chat" : ""}`}>
      <aside className="inbox-list">
        <PageHeader
          title={t("Deine Chats")}
          action={
            <div className="header-actions">
              <IconButton
                label={t("Neuen Chat erstellen")}
                onClick={() => setNewItem("choose")}
              >
                <Plus />
              </IconButton>
            </div>
          }
        />
        <div className="inbox-tools">
          <div className="tabs" role="tablist" aria-label={t("Chatfilter")}>
            {[
              ["all", t("Alle")],
              ["unread", t("Ungelesen")],
              ["groups", t("Gruppen")],
              ["archived", t("Archiv")],
            ].map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={filter === key}
                className={filter === key ? "active" : ""}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="chat-list">
          {results !== null ? (
            <>
              {results.length === 0 ? (
                <Empty icon={<Search />} title={t("Keine Treffer")}>
                  {t("Versuche einen anderen Suchbegriff.")}
                </Empty>
              ) : (
                results.map((r) => (
                  <button
                    className="search-result"
                    key={r.id}
                    onClick={() => {
                      const target =
                        r.channelId ??
                        s.bootstrap?.bots.find((b) => b.id === r.botId)
                          ?.dmChannelId;
                      if (target) {
                        if (r.messageId)
                          void revealMessage(target, r.messageId).catch((e) =>
                            toast(friendlyError(e)),
                          );
                        else selectChannel(target);
                        setQuery("");
                      } else if (r.url) void openLink(r.url);
                    }}
                  >
                    <Badge>{statusLabel(r.kind)}</Badge>
                    <strong>{r.title}</strong>
                    <p>{r.subtitle}</p>
                  </button>
                ))
              )}
            </>
          ) : channels.length ? (
            channels.map((c) => {
              const bot = s.bootstrap?.bots.find((b) => b.dmChannelId === c.id),
                last = s.messages[c.id]?.at(-1),
                d = s.drafts[c.id],
                running = s.bootstrap?.activeRuns.some(
                  (r) =>
                    r.channelId === c.id &&
                    ["running", "queued"].includes(r.status),
                ),
                name = channelLabel(c, s.bootstrap?.bots ?? []);
              return (
                <div className="chat-list-item" key={c.id}>
                  <ChatRow
                    selected={s.selected === c.id}
                    onOpen={() => selectChannel(c.id)}
                    onMenu={() => setChatMenu({ id: c.id, name })}
                  >
                    <div className="avatar-wrap">
                      <Avatar
                        name={name}
                        color={bot?.color}
                        icon={bot?.icon}
                        group={c.kind === "group"}
                      />
                      {running ? <span className="online-indicator" /> : null}
                    </div>
                    <div className="chat-row-main">
                      <div className="row-between">
                        <strong><PersonalName name={name} channelId={c.id} /></strong>
                        <time>
                          {last
                            ? new Date(last.createdAt).toLocaleTimeString(
                                locale(),
                                { hour: "2-digit", minute: "2-digit" },
                              )
                            : ""}
                        </time>
                      </div>
                      <div className="row-between">
                        <p className="chat-preview">
                          {d?.content ? (
                            <>
                              <em>{t("Entwurf:") + " "}</em>
                              <MarkdownPreview text={d.content} />
                            </>
                          ) : last?.content ? (
                            <MarkdownPreview text={last.content} />
                          ) : (
                            bot?.title ||
                            c.description ||
                            t("Eine neue Unterhaltung beginnen")
                          )}
                        </p>
                        {(c.unreadCount ?? 0) > 0 ? (
                          <span className="unread">{c.unreadCount}</span>
                        ) : s.pinned.includes(c.id) ? (
                          <span className="pinned">•</span>
                        ) : null}
                      </div>
                    </div>
                  </ChatRow>
                </div>
              );
            })
          ) : (
            <Empty
              title={
                filter === "archived"
                  ? t("Keine archivierten Chats")
                  : filter === "unread"
                    ? t("Alles gelesen")
                    : filter === "groups"
                      ? t("Noch keine Gruppen")
                      : s.bootstrap?.bots.length
                        ? t("Deine Chat\u00FCbersicht ist leer")
                        : t("Dein erster Agent wartet")
              }
              action={
                filter === "all" ? (
                  <Button
                    onClick={() =>
                      setNewItem(s.bootstrap?.bots.length ? "choose" : "bot")
                    }
                  >
                    <Plus size={17} />
                    {s.bootstrap?.bots.length
                      ? t("Chat \u00F6ffnen")
                      : t("Agent anlegen")}
                  </Button>
                ) : undefined
              }
            >
              {filter === "all"
                ? s.bootstrap?.bots.length
                  ? t(
                      "\u00D6ffne einen Agenten aus deinem Team, um eine Unterhaltung zu beginnen.",
                    )
                  : t("Erstelle deinen ersten Agenten.")
                : t("Neue Unterhaltungen erscheinen hier.")}
            </Empty>
          )}
        </div>
        <SearchDock
          className="inbox-search-dock"
          label={t("Chats und Nachrichten durchsuchen")}
          placeholder={t("Chats und Nachrichten suchen")}
          value={query}
          onChange={setQuery}
        />
      </aside>
      <div className="chat-pane">
        {s.selected ? (
          <Chat key={s.selected} onScreen={onScreen} />
        ) : (
          <div className="chat-welcome">
            <img src="./icon.svg" alt="" width="78" height="78" />
            <h2>{t("Ein ganzes Team. Ein Ort.")}</h2>
            <p>{t("W\u00E4hle einen Chat, um loszulegen.")}</p>
            <div className="welcome-features">
              <span>
                <MessageSquare size={16} />
                {t("Einzelne Agenten")}
              </span>
              <span>
                <Users size={16} />
                {t("Gemeinsame Aufgaben")}
              </span>
              <span>
                <ShieldCheck size={16} />
                {t("Dein Server")}
              </span>
            </div>
          </div>
        )}
      </div>
      {newItem === "choose" ? (
        <Sheet
          title={t("Was m\u00F6chtest du starten?")}
          onClose={() => setNewItem(null)}
        >
          <div className="menu-stack">
            {s.bootstrap?.bots.map((bot) => (
              <Button
                key={bot.id}
                variant="secondary"
                onClick={() => {
                  setNewItem(null);
                  selectChannel(bot.dmChannelId);
                }}
              >
                <MessageSquare size={18} />
                {t("Mit {name} schreiben", { name: bot.name })}
              </Button>
            ))}
            <Button variant="secondary" onClick={() => setNewItem("bot")}>
              <Plus size={20} />
              {t("Einen neuen Agenten anlegen")}
            </Button>
            <Button
              variant="secondary"
              {...agentAction(() => setNewItem("group"))}
            >
              <Users size={20} />
              {t("Agenten in einer Gruppe verbinden")}
            </Button>
          </div>
        </Sheet>
      ) : null}
      {newItem === "bot" ? (
        <BotEditor onClose={() => setNewItem(null)} />
      ) : null}
      {newItem === "group" ? (
        <GroupEditor onClose={() => setNewItem(null)} />
      ) : null}
      {chatMenu ? (
        <Sheet
          title={chatMenu.name}
          className="chat-actions-sheet"
          onClose={() => setChatMenu(null)}
        >
          <div className="menu-stack chat-actions-menu">
            <RemarkAction onClick={() => { setRemark(chatMenu); setChatMenu(null); }} />
            <Button
              variant="ghost"
              onClick={() => {
                pinChannel(chatMenu.id);
                setChatMenu(null);
              }}
            >
              <Pin size={19} />
              {s.pinned.includes(chatMenu.id)
                ? t("Nicht mehr anheften")
                : t("Chat anheften")}
            </Button>
            <Button
              variant="ghost"
              busy={a.busy}
              onClick={() =>
                void a.run(async () => {
                  await archiveChatForMe(chatMenu.id, filter !== "archived");
                  setChatMenu(null);
                })
              }
            >
              {filter === "archived" ? (
                <ArchiveRestore size={19} />
              ) : (
                <Archive size={19} />
              )}{" "}
              {filter === "archived"
                ? t("Aus Archiv holen")
                : t("Chat archivieren")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDeletion({ kind: "chat", ...chatMenu });
                setChatMenu(null);
              }}
            >
              <Trash2 size={19} />
              {t("Chat l\u00F6schen")}
            </Button>
          </div>
          <ErrorBox error={a.error} />
        </Sheet>
      ) : null}
      {remark ? <PersonalRemarkEditor key={remark.id} channelId={remark.id}
        name={remark.name} onClose={() => setRemark(null)} /> : null}
      {deletion ? (
        <DeletionDialog target={deletion} onClose={() => setDeletion(null)} />
      ) : null}
    </div>
  );
}
export default function App() {
  useLanguage();
  const [pendingChannel, setPendingChannel] = useState<string | null>(null);
  const s = useApp(),
    [tab, setTabState] = useState("home"),
    [screen, setScreen] = useState<string | null>(null),
    [shared, setShared] = useState<Awaited<
      ReturnType<typeof native.takeShared>
    > | null>(null);
  const action = useAction();
  const tabHistory = useRef<string[]>(["home"]);
  const setTab = (next: string) => {
    if (tabHistory.current.at(-1) !== next) tabHistory.current.push(next);
    setTabState(next);
  };
  const restored = useRef(false);
  useEffect(() => {
    if (!s.ready || !s.session || restored.current) return;
    restored.current = true;
    if (s.selected) setTab("chats");
  }, [s.ready, s.session, s.selected]);
  useEffect(() => {
    void (async () => {
      const language = await secureRead<Language>("language");
      setLanguage(language ?? "de");
      await initialize();
    })();
    void secureRead<Preferences>("preferences").then((p) =>
      applyPreferences(p ?? { theme: "dark", textSize: "normal" }),
    );
  }, []);
  useEffect(() => {
    if (!s.notice) return;
    const t = setTimeout(() => toast(null), 5000);
    return () => clearTimeout(t);
  }, [s.notice, s.noticeRevision]);
  useEffect(() => {
    if (!isNative) return;
    const disposers: Array<() => void> = [];
    void CapacitorApp.addListener("backButton", () => {
      if (document.querySelector('[role="dialog"]'))
        window.dispatchEvent(new Event("ot:back"));
      else if (document.querySelector(".setup [data-back]"))
        document
          .querySelector<HTMLButtonElement>(".setup [data-back]")!
          .click();
      else if (document.querySelector(".page-header [data-back]"))
        document
          .querySelector<HTMLButtonElement>(".page-header [data-back]")!
          .click();
      else if (tab === "chats" && getState().selected) selectChannel(null);
      else if (tabHistory.current.length > 1) {
        tabHistory.current.pop();
        setTabState(tabHistory.current.at(-1)!);
      } else void CapacitorApp.minimizeApp();
    }).then((h) => disposers.push(() => h.remove()));
    void native
      .addListener("notificationOpen", (r) => {
        if (r.channelId) {
          setTab("chats");
          setPendingChannel(r.channelId);
        }
      })
      .then((h) => disposers.push(() => h.remove()));
    const take = () =>
      void native.takeShared().then((r) => {
        if (r.text || r.files?.length) setShared(r);
      });
    void native
      .addListener("shared", take)
      .then((h) => disposers.push(() => h.remove()));
    take();
    return () => disposers.forEach((d) => d());
  }, [tab]);
  useEffect(() => {
    if (
      pendingChannel &&
      s.ready &&
      s.bootstrap &&
      s.connection !== "signed-out"
    ) {
      selectChannel(pendingChannel);
      setPendingChannel(null);
    }
  }, [pendingChannel, s.ready, s.bootstrap, s.connection]);

  if (!s.ready)
    return (
      <div className="app-loading">
        <img src="./icon.svg" width="80" alt={t("Open Team Mobile")} />
        <LoaderCircle className="spin" />
        <span>{t("Dein Team wird ge\u00F6ffnet \u2026")}</span>
      </div>
    );
  if (!s.session || s.connection === "signed-out") return <Setup />;
  return (
    <div
      className={`app-shell ${tab === "chats" && s.selected ? "chat-open" : ""}`}
    >
      <div className="desktop-brand">
        <img src="./icon.svg" width="34" alt="" />
        <strong>
          Open Team Mobile
        </strong>
      </div>
      {s.connection !== "online" ? (
        <div className="connection-banner" role="status">
          <WifiOff size={16} />
          <span>
            {s.connection === "connecting"
              ? t("Verbindung wird aufgebaut \u2026")
              : t("Offline \u00B7 gespeicherte Chats verf\u00FCgbar")}
          </span>
          <button onClick={() => void retryConnection()}>
            {t("Erneut versuchen")}
          </button>
        </div>
      ) : null}
      <main className="app-main">
        {tab === "home" ? (
          <Home navigate={setTab} />
        ) : tab === "chats" ? (
          <Inbox onScreen={setScreen} />
        ) : tab === "team" ? (
          <Team onChat={() => setTab("chats")} onScreen={setScreen} />
        ) : tab === "tasks" ? (
          <Tasks onChat={() => setTab("chats")} />
        ) : (
          <Settings />
        )}
      </main>
      <nav className="bottom-nav" aria-label={t("Hauptnavigation")}>
        {[
          { id: "home", label: t("\u00DCbersicht"), icon: <LayoutDashboard /> },
          { id: "chats", label: "Chats", icon: <MessageSquare /> },
          { id: "team", label: "Team", icon: <Users /> },
          { id: "tasks", label: t("Aufgaben"), icon: <Clock3 /> },
          { id: "settings", label: t("Einstellungen"), icon: <Settings2 /> },
        ].map((n) => (
          <button
            key={n.id}
            className={tab === n.id ? "active" : ""}
            aria-current={tab === n.id ? "page" : undefined}
            aria-label={n.label}
            onClick={() => setTab(n.id)}
          >
            <span className="nav-symbol" aria-hidden="true">
              {n.icon}
            </span>
            <span className="nav-label">{n.label}</span>
            {n.id === "chats" &&
            s.bootstrap?.channels.some((c) => (c.unreadCount ?? 0) > 0) ? (
              <i
                className="nav-notification"
                aria-label={t("Ungelesene Nachrichten")}
              />
            ) : null}
          </button>
        ))}
      </nav>
      {s.notice ? (
        <div className="toast" role="status" key={s.noticeRevision}>
          {s.noticeTone === "info" ? (
            <Info size={17} aria-hidden="true" />
          ) : (
            <Check size={17} aria-hidden="true" />
          )}
          {s.notice}
        </div>
      ) : null}
      {screen ? (
        <Screen botId={screen} onClose={() => setScreen(null)} />
      ) : null}
      {shared ? (
        <Sheet
          title={t("Mit einem Agenten teilen")}
          onClose={() => setShared(null)}
        >
          <p>
            {t(
              "W\u00E4hle den Chat. Du kannst den Entwurf vor dem Senden bearbeiten.",
            )}
          </p>
          <ErrorBox error={action.error} />
          {s.bootstrap?.channels
            .filter((c) => !c.hiddenFromSidebar)
            .map((c) => (
              <Button
                variant="ghost"
                key={c.id}
                busy={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    const files: Awaited<ReturnType<typeof upload>>[] = [];
                    for (const f of shared.files ?? [])
                      files.push(
                        await upload(
                          new File([fromBase64(f.base64)], f.name, {
                            type: f.mimeType,
                          }),
                        ),
                      );
                    const old = getState().drafts[c.id];
                    updateDraft(c.id, {
                      content: [old?.content, shared.text]
                        .filter(Boolean)
                        .join("\n"),
                      attachments: [...(old?.attachments ?? []), ...files],
                    });
                    selectChannel(c.id);
                    setTab("chats");
                    setShared(null);
                  })
                }
              >
                {channelLabel(c, s.bootstrap?.bots ?? [])}
                <ChevronRight size={17} />
              </Button>
            ))}
        </Sheet>
      ) : null}
    </div>
  );
}
