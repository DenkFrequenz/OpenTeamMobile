import { t } from "./locale";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  Plus,
  Sparkles,
  Layers3,
  MessageSquare,
  Clock3,
  Activity,
  CheckCheck,
  Send,
  Users,
  ShieldCheck,
} from "lucide-react";
import { useApp, sortedChannels, selectChannel, updateDraft } from "./store";
import { useAgentAction } from "./useAgentAction";
import { channelLabel, isWorking, dateTime } from "./model";
import { Avatar, Button, Empty, Field, Sheet } from "./ui";
import { BotEditor, GroupEditor, RoutineEditor } from "./Team";
import { Guide } from "./Guide";
import { PersonalName } from "./PersonalRemark";
export function Home({ navigate }: { navigate: (tab: string) => void }) {
  const s = useApp();
  const agentAction = useAgentAction();
  const bots = s.bootstrap?.bots.filter((b) => b.status !== "archived") ?? [];
  const runs = s.bootstrap?.activeRuns.filter((r) => isWorking(r.status)) ?? [];
  const waiting = runs.filter((r) => r.requestState === "waiting");
  const unread =
    s.bootstrap?.channels.reduce((n, c) => n + (c.unreadCount ?? 0), 0) ?? 0;
  const [dialog, setDialog] = useState<
    "task" | "bot" | "group" | "routine" | "guide" | null
  >(null);
  const [agent, setAgent] = useState("");
  const [brief, setBrief] = useState("");
  const currentAgent = bots.find((b) => b.id === agent) ?? bots[0];
  const recent = sortedChannels().slice(0, 2);
  const open = (id: string | null) => {
    if (!id) {
      navigate("tasks");
      return;
    }
    selectChannel(id);
    navigate("chats");
  };
  const propose = (text: string) =>
    agentAction(() => {
      setBrief(text);
      setDialog("task");
    }).onClick();
  return (
    <div className="workspace-scroll compact-home">
      <header className="workspace-header">
        <a
          className="wordmark"
          href="#"
          aria-label={t("Open Team Mobile \u00DCbersicht")}
          onClick={(e) => {
            e.preventDefault();
            navigate("home");
          }}
        >
          <img src="./icon.svg" alt="" />
          <span>
            Open Team Mobile<small>{t("DEIN PERS\u00D6NLICHER ARBEITSRAUM")}</small>
          </span>
        </a>
        <span
          className={`connection-pill ${s.connection === "online" ? "connected" : ""}`}
        >
          <i />
          {s.connection === "online" ? t("Verbunden") : "Offline"}
        </span>
      </header>
      <div className="workspace-body">
        <section className="workspace-hero compact-hero">
          <div className="hero-copy">
            <h1>{t("Dein Team.")}</h1>
            <p>{t("Was m\u00F6chtest du heute erledigen?")}</p>
          </div>
          <Button {...agentAction(() => setDialog("task"))}>
            <Plus size={19} />
            {t("Neue Aufgabe")}
          </Button>
        </section>
        <div
          className="overview-metrics"
          aria-label={t("Aktueller Teamstatus")}
        >
          <button onClick={() => navigate("team")}>
            <span className="metric-value">
              <Users aria-hidden="true" />
              <b>{bots.length}</b>
            </span>
            <small>
              {bots.length === 1 ? t("Agent im Team") : t("Agenten im Team")}
            </small>
          </button>
          <button onClick={() => navigate("tasks")}>
            <span className="metric-value">
              <Activity aria-hidden="true" />
              <b>{runs.length}</b>
            </span>
            <small>
              {runs.length === 1 ? t("Aktive Aufgabe") : t("Aktive Aufgaben")}
            </small>
          </button>
          <button onClick={() => navigate("chats")}>
            <span className="metric-value">
              <MessageSquare aria-hidden="true" />
              <b>{unread}</b>
            </span>
            <small>{t("Ungelesen")}</small>
          </button>
        </div>
        <button className="guide-banner" onClick={() => setDialog("guide")}>
          <span className="guide-banner-icon">
            <Sparkles size={22} />
          </span>
          <span>
            <strong>{t("Was kann mein Team eigentlich?")}</strong>
            <small>
              {t(
                "Funktionen kennenlernen \u00B7 deinen ersten Auftrag starten",
              )}
            </small>
          </span>
          <ArrowUpRight size={20} />
        </button>
        {waiting.length ? (
          <section className="attention-card">
            <span className="attention-symbol">
              <ArrowDownLeft />
            </span>
            <div>
              <h2>{t("Dein Team braucht dich")}</h2>
              <p>
                {waiting.length === 1
                  ? t("Eine Aufgabe wartet auf deine R\u00FCckmeldung.")
                  : t("{n0} Aufgaben warten auf deine R\u00FCckmeldung.", {
                      n0: waiting.length,
                    })}
              </p>
            </div>
            <Button variant="ghost" onClick={() => open(waiting[0].channelId)}>
              {t("Ansehen")}
              <ArrowRight size={17} />
            </Button>
          </section>
        ) : null}
        <div className="workspace-columns">
          <section className="overview-section">
            <div className="section-title-row">
              <div>
                <span className="overline">{t("IM GESPR\u00C4CH")}</span>
                <h2>{t("Hier geht\u2019s weiter")}</h2>
              </div>
              <button className="text-action" onClick={() => navigate("chats")}>
                {t("Alle Chats")}
                <ArrowRight size={16} />
              </button>
            </div>
            <div className="recent-list">
              {recent.length ? (
                recent.map((c) => {
                  const b = bots.find((b) => b.dmChannelId === c.id),
                    m = s.messages[c.id]?.at(-1);
                  return (
                    <button
                      key={c.id}
                      className="recent-row"
                      onClick={() => open(c.id)}
                    >
                      <Avatar
                        name={channelLabel(c, bots)}
                        color={b?.color}
                        icon={b?.icon}
                        group={c.kind === "group"}
                      />
                      <span>
                        <strong><PersonalName name={channelLabel(c, bots)} channelId={c.id} /></strong>
                        <small>
                          {s.drafts[c.id]?.content
                            ? `Entwurf: ${s.drafts[c.id].content}`
                            : m?.content.replace(/[#*_`]/g, "") ||
                              b?.title ||
                              t("Ein Gespr\u00E4ch beginnen")}
                        </small>
                      </span>
                      <ArrowUpRight size={18} />
                    </button>
                  );
                })
              ) : (
                <Empty
                  title={t("Dein Team beginnt mit einem Agenten")}
                  action={
                    <Button onClick={() => setDialog("bot")}>
                      {t("Agent anlegen")}
                    </Button>
                  }
                >
                  {t("Gib ihm einen Namen und startet eure erste Aufgabe.")}
                </Empty>
              )}
            </div>
          </section>
          <section className="overview-section home-actions">
            <div className="quick-actions">
              <button {...agentAction(() => setDialog("routine"))}>
                <Clock3 size={18} aria-hidden="true" />
                <span>{t("Routine planen")}</span>
              </button>
              <button {...agentAction(() => setDialog("group"))}>
                <Users size={18} aria-hidden="true" />
                <span>{t("Gruppe erstellen")}</span>
              </button>
            </div>
          </section>
        </div>
        {runs.length ? (
          <section className="overview-section active-overview">
            <div className="section-title-row">
              <h2>{t("Gerade in Arbeit")}</h2>
              <button className="text-action" onClick={() => navigate("tasks")}>
                {t("Aufgaben")}
                <ArrowRight size={16} />
              </button>
            </div>
            {runs.slice(0, 2).map((r) => (
              <button
                className="live-task-row"
                key={r.id}
                onClick={() => open(r.channelId)}
              >
                <span className="live-pulse" />
                <span>
                  <strong>
                    {bots.find((b) => b.id === r.botId)?.name ?? t("Dein Team")}
                  </strong>
                  <small>
                    {r.requestState === "waiting"
                      ? t("Wartet auf dich")
                      : r.origin === "routine"
                        ? t("Routine wird ausgef\u00FChrt")
                        : t("Arbeitet an deiner Aufgabe")}{" "}
                    {t("\u00B7 seit") + " "}
                    {dateTime(r.createdAt)}
                  </small>
                </span>
                <ArrowUpRight size={18} />
              </button>
            ))}
          </section>
        ) : null}
      </div>
      {dialog === "task" ? (
        <Sheet
          title={t("Was m\u00F6chtest du erledigen?")}
          onClose={() => setDialog(null)}
          help={{
            label: t("Hilfe"),
            content: (
              <>
                <p className="subtle">
                  {t(
                    "W\u00E4hle einen Agenten und beschreibe dein Ziel. Du kannst die Nachricht im Chat erg\u00E4nzen und absenden.",
                  )}
                </p>
              </>
            ),
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!currentAgent || !brief.trim()) return;
              const previous = s.drafts[currentAgent.dmChannelId]?.content;
              updateDraft(currentAgent.dmChannelId, {
                content: [previous, brief.trim()].filter(Boolean).join("\n\n"),
              });
              open(currentAgent.dmChannelId);
              setDialog(null);
            }}
          >
            <Field label="Agent">
              <select
                value={currentAgent?.id ?? ""}
                onChange={(e) => setAgent(e.target.value)}
              >
                {bots.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} · {b.title || t("Assistent")}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("Deine Aufgabe")}>
              <textarea
                rows={5}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                placeholder={t("Was soll dein Team f\u00FCr dich tun?")}
                required
                autoFocus
              />
            </Field>
            <Button type="submit" disabled={!brief.trim() || !currentAgent}>
              <Send size={17} />
              {t("Im Chat vorbereiten")}
            </Button>
          </form>
        </Sheet>
      ) : null}
      {dialog === "bot" ? <BotEditor onClose={() => setDialog(null)} /> : null}
      {dialog === "guide" ? (
        <Guide
          onClose={() => setDialog(null)}
          onTry={bots.length ? (text) => propose(text) : undefined}
        />
      ) : null}
      {dialog === "group" ? (
        <GroupEditor onClose={() => setDialog(null)} />
      ) : null}
      {dialog === "routine" ? (
        <RoutineEditor
          onClose={() => setDialog(null)}
          onSaved={() => navigate("tasks")}
        />
      ) : null}
    </div>
  );
}
