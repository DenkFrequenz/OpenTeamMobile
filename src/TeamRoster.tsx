import { t } from "./locale";
import { PersonalName } from "./PersonalRemark";
import { useEffect, useState } from "react";
import {
  Plus,
  MessageSquare,
  Monitor,
  Brain,
  Pencil,
  Trash2,
  MoreHorizontal,
  ArrowUpRight,
  Users,
  Square,
  RefreshCw,
  Sparkles,
  ArrowLeft,
  ChevronRight,
  FileText,
} from "lucide-react";
import { api, getState, refresh, selectChannel, useApp } from "./store";
import { useAgentAction } from "./useAgentAction";
import { isWorking, type BotView, type ChannelView } from "./model";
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
import { BotEditor, GroupEditor, Memory } from "./Team";
import { Markdown } from "./Message";
import { DeletionDialog } from "./DeletionDialog";
import { platformFetch } from "./platform";
export function Team({
  onChat,
  onScreen,
}: {
  onChat: () => void;
  onScreen: (id: string) => void;
}) {
  const s = useApp(),
    a = useAction();
  const agentAction = useAgentAction();
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all");
  const [edit, setEdit] = useState<BotView | "new" | null>(null);
  const [group, setGroup] = useState<ChannelView | "new" | null>(null);
  const [memory, setMemory] = useState<BotView | null>(null);
  const [profile, setProfile] = useState<BotView | null>(null);
  const [archive, setArchive] = useState<BotView | null>(null);
  const bots = s.bootstrap?.bots.filter((b) => b.status !== "archived") ?? [];
  const runs = s.bootstrap?.activeRuns.filter((r) => isWorking(r.status)) ?? [];
  const isActive = (b: BotView) => runs.some((r) => r.botId === b.id);
  const groups = s.bootstrap?.channels.filter((c) => c.kind === "group") ?? [];
  const visible = bots.filter(
    (b) =>
      (filter !== "active" || isActive(b)) &&
      (b.name + " " + b.title)
        .toLocaleLowerCase("de")
        .includes(query.toLocaleLowerCase("de")),
  );
  const open = (id: string) => {
    selectChannel(id);
    onChat();
  };
  const status = (b: BotView) =>
    isActive(b)
      ? t("Arbeitet")
      : b.status === "failed"
        ? t("Fehler")
        : b.status === "provisioning"
          ? t("Wird angelegt")
          : t("Bereit");
  return (
    <>
      <PageHeader
        title={t("Dein Team")}
        action={
          <IconButton
            label={t("Agent hinzuf\u00FCgen")}
            onClick={() => setEdit("new")}
          >
            <Plus />
          </IconButton>
        }
      />
      <div className="page-content team-page">
        <div className="roster-toolbar">
          <div className="tabs" role="tablist" aria-label={t("Teamfilter")}>
            {[
              ["all", t("Alle")],
              ["active", t("Aktiv")],
              ["groups", t("Gruppen")],
            ].map(([value, label]) => (
              <button
                key={value}
                role="tab"
                aria-selected={value === filter}
                className={value === filter ? "active" : ""}
                onClick={() => setFilter(value)}
              >
                {label}
                <span>
                  {value === "all"
                    ? bots.length
                    : value === "groups"
                      ? groups.length
                      : bots.filter(isActive).length}
                </span>
              </button>
            ))}
          </div>
        </div>
        <ErrorBox error={a.error} />
        {!visible.length && filter !== "groups" ? (
          <Empty
            icon={<Users />}
            title={
              !bots.length
                ? t("Wer geh\u00F6rt in dein Team?")
                : t("Keine passenden Agenten")
            }
            action={
              !bots.length ? (
                <Button onClick={() => setEdit("new")}>
                  <Plus size={18} />
                  {t("Ersten Agenten anlegen")}
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setFilter("all");
                    setQuery("");
                  }}
                >
                  {t("Alle Agenten zeigen")}
                </Button>
              )
            }
          >
            {!bots.length
              ? t(
                  "Starte mit einem pers\u00F6nlichen Assistenten. Du kannst dein Team jederzeit erweitern.",
                )
              : t(
                  "\u00C4ndere den Filter oder suche nach einer anderen Rolle.",
                )}
          </Empty>
        ) : null}
        <div className="agent-grid">
          {(filter === "groups" ? [] : visible).map((b) => (
            <article
              className={`agent-card ${isActive(b) ? "is-working" : ""}`}
              key={b.id}
              style={
                {
                  "--agent-color": /^#[0-9a-f]{6}$/i.test(b.color)
                    ? b.color
                    : "#b7a4ff",
                } as React.CSSProperties
              }
            >
              <div className="agent-card-top">
                <Avatar name={b.name} color={b.color} icon={b.icon} />
                <div className="agent-id">
                  <h2>
                    <button
                      className="agent-name"
                      onClick={() => setProfile(b)}
                    >
                      <PersonalName name={b.name} channelId={b.dmChannelId} />
                    </button>
                  </h2>
                  <p className="agent-role">
                    {b.title || t("Pers\u00F6nlicher Assistent")}
                  </p>
                </div>
                <IconButton
                  label={t("{n0} bearbeiten", { n0: b.name })}
                  onClick={() => setEdit(b)}
                >
                  <Pencil size={17} />
                </IconButton>
              </div>
              <div className="agent-context">
                <Badge
                  tone={
                    isActive(b)
                      ? "good"
                      : b.status === "failed"
                        ? "bad"
                        : "neutral"
                  }
                >
                  <i />
                  {status(b)}
                </Badge>
                <span>
                  {runs.some(
                    (r) => r.botId === b.id && r.requestState === "waiting",
                  )
                    ? t("Wartet auf deine R\u00FCckmeldung")
                    : isActive(b)
                      ? t("Bearbeitet eine Aufgabe")
                      : b.status === "failed"
                        ? t("Ben\u00F6tigt einen Neustart")
                        : ""}
                </span>
              </div>
              <Button
                className="agent-chat"
                variant="secondary"
                onClick={() => open(b.dmChannelId)}
              >
                <MessageSquare size={18} />
                {t("Chat \u00F6ffnen")}
                <ArrowUpRight size={17} />
              </Button>
              <div className="agent-tools">
                <button
                  aria-label={t("Computer von {n0}", { n0: b.name })}
                  onClick={() => onScreen(b.id)}
                >
                  <Monitor size={17} />
                  <span>Computer</span>
                </button>
                <button
                  aria-label={t("Wissen von {n0}", { n0: b.name })}
                  onClick={() => setMemory(b)}
                >
                  <Brain size={17} />
                  <span>{t("Wissen")}</span>
                </button>
                <button
                  aria-label={t("{n0} l\u00F6schen", { n0: b.name })}
                  className="delete-agent"
                  onClick={() => setArchive(b)}
                >
                  <Trash2 size={17} />
                  <span>{t("L\u00F6schen")}</span>
                </button>
                <IconButton
                  label={t("Profil von {n0}", { n0: b.name })}
                  onClick={() => setProfile(b)}
                >
                  <MoreHorizontal size={19} />
                </IconButton>
              </div>
            </article>
          ))}
        </div>
        {filter === "groups" || (filter === "all" && groups.length > 0) ? (
          <section className="groups-section">
            <div className="section-title-row">
              <div>
                <h2>
                  {t("Deine Gruppen")}{" "}
                  <span className="count-label">{groups.length}</span>
                </h2>
              </div>
              <IconButton
                label={t("Gruppe anlegen")}
                {...agentAction(() => setGroup("new"))}
              >
                <Plus size={20} />
              </IconButton>
            </div>
            {!groups.length ? (
              <div className="group-invitation">
                <h3>{t("Noch keine Gruppen")}</h3>

                <Button
                  variant="secondary"
                  {...agentAction(() => setGroup("new"))}
                >
                  {t("Erste Gruppe erstellen")}
                  <ArrowUpRight size={17} />
                </Button>
              </div>
            ) : (
              groups.map((c) => (
                <div className="group-row" key={c.id}>
                  <Avatar name={c.name} group />
                  <button className="row-label" onClick={() => open(c.id)}>
                    <strong><PersonalName name={c.name} channelId={c.id} /></strong>
                    <small>
                      {c.members.length}{" "}
                      {c.members.length === 1 ? "Agent" : t("Agenten")}
                      {c.description ? ` · ${c.description}` : ""}
                    </small>
                  </button>
                  <IconButton
                    label={t("{n0} bearbeiten", { n0: c.name })}
                    onClick={() => setGroup(c)}
                  >
                    <Pencil size={17} />
                  </IconButton>
                </div>
              ))
            )}
          </section>
        ) : null}
      </div>
      {filter !== "groups" ? (
        <SearchDock
          label={t("Team durchsuchen")}
          placeholder={t("Name oder Rolle suchen")}
          value={query}
          onChange={setQuery}
        />
      ) : null}
      {profile ? (
        <Sheet
          fullScreen
          className="agent-profile"
          title={t("Agentenprofil")}
          onClose={() => setProfile(null)}
          header={
            <header className="profile-topbar">
              <IconButton
                label={t("Schlie\u00DFen")}
                onClick={() => setProfile(null)}
              >
                <ArrowLeft />
              </IconButton>
              <span>{t("Dein Agent")}</span>
              <IconButton
                label={t("Profil bearbeiten")}
                onClick={() => {
                  setEdit(profile);
                  setProfile(null);
                }}
              >
                <Pencil size={20} />
              </IconButton>
            </header>
          }
        >
          <ErrorBox error={a.error} />
          <div className="profile-hero">
            <Avatar
              name={profile.name}
              color={profile.color}
              icon={profile.icon}
              size="large"
            />
            <h2>{profile.name}</h2>
            <p>{profile.title || t("Pers\u00F6nlicher Assistent")}</p>
            <Badge tone={isActive(profile) ? "good" : "neutral"}>
              {status(profile)}
            </Badge>
          </div>
          <ProfileComputer bot={profile} onOpen={() => onScreen(profile.id)} />
          <div className="profile-actions">
            <Button onClick={() => open(profile.dmChannelId)}>
              <MessageSquare size={18} />
              {t("Chat \u00F6ffnen")}
            </Button>
            <Button variant="secondary" onClick={() => setMemory(profile)}>
              <Brain size={18} />
              {t("Wissen")}
            </Button>
          </div>
          <div className="profile-navigation">
            <button
              onClick={() => {
                setEdit(profile);
                setProfile(null);
              }}
            >
              <span className="profile-nav-icon">
                <FileText />
              </span>
              <span>
                <strong>{t("Profil & Anweisungen")}</strong>
                <small>{t("Rolle, Arbeitsweise und Aussehen festlegen")}</small>
              </span>
              <ChevronRight />
            </button>
            <button onClick={() => setMemory(profile)}>
              <span className="profile-nav-icon">
                <Brain />
              </span>
              <span>
                <strong>{t("Ged\u00E4chtnis")}</strong>
                <small>{t("Gespeichertes Wissen lesen und bearbeiten")}</small>
              </span>
              <ChevronRight />
            </button>
          </div>
          <section className="profile-description">
            <span className="overline">{t("ROLLE & ARBEITSWEISE")}</span>
            <Markdown
              text={
                profile.description ||
                t(
                  "F\u00FCr diesen Agenten ist noch keine Beschreibung hinterlegt.",
                )
              }
            />
          </section>
          <div className="menu-stack">
            {isActive(profile) ? (
              <Button
                variant="secondary"
                busy={a.busy}
                onClick={() =>
                  void a.run(async () => {
                    await api().stopBot(profile.id);
                    await refresh();
                  })
                }
              >
                <Square size={17} />
                {t("Aufgabe stoppen")}
              </Button>
            ) : null}
            {profile.status === "failed" ? (
              <Button
                variant="secondary"
                busy={a.busy}
                onClick={() =>
                  void a.run(async () => {
                    await api().retryBot(profile.id);
                    await refresh();
                    setProfile(null);
                  })
                }
              >
                <RefreshCw size={17} />
                {t("Agent erneut starten")}
              </Button>
            ) : null}
            <Button
              variant="danger"
              onClick={() => {
                setArchive(profile);
                setProfile(null);
              }}
            >
              <Trash2 size={17} />
              {t("Agent l\u00F6schen")}
            </Button>
          </div>
        </Sheet>
      ) : null}
      {edit ? (
        <BotEditor
          bot={edit === "new" ? undefined : edit}
          onClose={() => setEdit(null)}
        />
      ) : null}
      {group ? (
        <GroupEditor
          group={group === "new" ? undefined : group}
          onClose={() => setGroup(null)}
        />
      ) : null}
      {memory ? <Memory bot={memory} onClose={() => setMemory(null)} /> : null}
      {archive ? (
        <DeletionDialog
          target={{ kind: "agent", id: archive.id, name: archive.name }}
          onClose={() => setArchive(null)}
        />
      ) : null}
    </>
  );
}
function ProfileComputer({
  bot,
  onOpen,
}: {
  bot: BotView;
  onOpen: () => void;
}) {
  const [frame, setFrame] = useState(""),
    [attempt, setAttempt] = useState(0),
    [phase, setPhase] = useState("loading");
  useEffect(() => {
    const abort = new AbortController();
    let url = "";
    setPhase("loading");
    void (async () => {
      try {
        const session = getState().session;
        if (!session) return;
        const response = await platformFetch(api().screenFrameUrl(bot.id), {
          headers: { authorization: `Bearer ${session.token}` },
          signal: abort.signal,
        });
        if (
          !response.ok ||
          !response.headers.get("content-type")?.startsWith("image/")
        )
          throw new Error("frame");
        const blob = await response.blob();
        if (abort.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setFrame(url);
        setPhase("ready");
      } catch {
        if (!abort.signal.aborted) {
          setFrame("");
          setPhase("error");
        }
      }
    })();
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [bot.id, attempt]);
  return (
    <section className="profile-computer">
      <div className="profile-computer-label">
        <span>
          <Monitor size={17} />
          Computer
        </span>
        <IconButton
          label={t("Vorschau aktualisieren")}
          onClick={() => setAttempt((a) => a + 1)}
        >
          <RefreshCw size={17} />
        </IconButton>
      </div>
      <button
        className="computer-preview"
        onClick={onOpen}
        aria-label={t("Computer von {n0} \u00F6ffnen", { n0: bot.name })}
      >
        {frame ? (
          <img
            src={frame}
            alt={t("Letzte Bildschirmvorschau des Agentencomputers")}
          />
        ) : (
          <div className="computer-preview-empty">
            <Monitor size={38} />
            <span>
              {phase === "loading"
                ? t("Vorschau wird geladen \u2026")
                : t("Computer \u00F6ffnen")}
            </span>
            <small>
              {phase === "error"
                ? t("Die Live-Ansicht l\u00E4sst sich direkt \u00F6ffnen.")
                : t("Dein gemeinsamer Arbeitsraum")}
            </small>
          </div>
        )}
        <span className="computer-preview-cta">
          {t("Desktop \u00F6ffnen")}
          <ArrowUpRight size={18} />
        </span>
      </button>
    </section>
  );
}
