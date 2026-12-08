import { t, locale } from "./locale";
import { robotFigures } from "./RobotFigure";
import { useEffect, useState } from "react";
import {
  Plus,
  MessageSquare,
  Monitor,
  MoreHorizontal,
  Brain,
  Users,
  Archive,
  Bell,
  Pencil,
  Play,
  Square,
  RefreshCw,
  ArrowUpRight,
  ArrowRight,
  Sparkles,
  Clock3,
  CheckCheck,
  Code2,
  PenLine,
  Compass,
} from "lucide-react";
import type {
  BotMemoryList,
  RoutineView,
  RoutineExecutionView,
} from "@openteam/contracts";
import { api, refresh, request, selectChannel, toast, useApp } from "./store";
import { useAgentAction } from "./useAgentAction";
import { dateTime, isWorking, type BotView, type ChannelView } from "./model";
import {
  Avatar,
  Badge,
  Button,
  Confirm,
  Empty,
  ErrorBox,
  Field,
  IconButton,
  PageHeader,
  SearchDock,
  Section,
  Sheet,
  useAction,
} from "./ui";
import { Markdown } from "./Message";
const colors = [
  "#b7a4ff",
  "#87cddd",
  "#f4af96",
  "#e5a5d9",
  "#8dcff3",
  "#e8d280",
];
export function BotEditor({
  bot,
  onClose,
}: {
  bot?: BotView;
  onClose: () => void;
}) {
  const [name, setName] = useState(bot?.name ?? ""),
    [title, setTitle] = useState(bot?.title ?? ""),
    [description, setDescription] = useState(bot?.description ?? ""),
    [color, setColor] = useState(bot?.color ?? colors[0]),
    [icon, setIcon] = useState(bot?.icon ?? "classic"),
    [notifications, setNotifications] = useState(
      bot?.notificationsEnabled ?? true,
    );
  const a = useAction();
  return (
    <Sheet
      className="agent-editor"
      title={bot ? t("Agent bearbeiten") : t("Neuer Agent")}
      help={{
        label: t("Hilfe"),
        content: (
          <p className="subtle">
            {t("Die Figur bestimmt das Aussehen, nicht die F\u00E4higkeiten.")}
          </p>
        ),
      }}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(async () => {
            const fields = {
              name: name.trim(),
              title: title.trim(),
              description: description.trim(),
              color,
              icon,
              notificationsEnabled: notifications,
            };
            if (bot) await api().updateBot(bot.id, fields);
            else
              await api().createBot({
                ...fields,
                clientRequestId: crypto.randomUUID(),
              });
            await refresh();
            onClose();
          });
        }}
      >
        <div className="identity-preview">
          <Avatar name={name || "AG"} color={color} icon={icon} size="large" />
          <div>
            <strong>{name || t("Dein neuer Agent")}</strong>
            <p>{title || t("Dein pers\u00F6nlicher Assistent")}</p>
          </div>
        </div>
        <Field label="Name">
          <input
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("z. B. Mira")}
            autoComplete="off"
          />
        </Field>
        <Field
          label={t("Beschreibung")}
          hint={t(
            "Optional. Ohne Spezialisierung unterst\u00FCtzt er dich bei allen Aufgaben.",
          )}
        >
          <textarea
            rows={3}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("Wie soll dein Assistent arbeiten?")}
          />
        </Field>
        <Field label={t("Farbe")}>
          <div className="color-options">
            {colors.map((c) => (
              <button
                type="button"
                key={c}
                aria-label={t("Farbe {color}", { color: c })}
                aria-pressed={c === color}
                style={{ background: c }}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
        </Field>
        <fieldset className="figure-picker">
          <legend>{t("Figur ausw\u00E4hlen")}</legend>

          <div
            className="figure-grid"
            role="radiogroup"
            aria-label={t("Figur ausw\u00E4hlen")}
          >
            {robotFigures.map(([value, label]) => (
              <button
                type="button"
                role="radio"
                aria-checked={icon === value}
                tabIndex={icon === value ? 0 : -1}
                onKeyDown={(e) => {
                  const direction =
                    e.key === "ArrowRight" || e.key === "ArrowDown"
                      ? 1
                      : e.key === "ArrowLeft" || e.key === "ArrowUp"
                        ? -1
                        : 0;
                  if (direction) {
                    e.preventDefault();
                    const index = robotFigures.findIndex(
                      ([id]) => id === value,
                    );
                    const next =
                      (index + direction + robotFigures.length) %
                      robotFigures.length;
                    setIcon(robotFigures[next][0]);
                    (
                      e.currentTarget.parentElement?.children[
                        next
                      ] as HTMLButtonElement
                    )?.focus();
                  }
                }}
                aria-label={t("Figur {name}", { name: t(label) })}
                key={value}
                onClick={() => setIcon(value)}
              >
                <Avatar name={label} color={color} icon={value} />
                <span>{t(label)}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <label className="toggle-row">
          <span>{t("Benachrichtigungen dieses Agenten")}</span>
          <input
            type="checkbox"
            checked={notifications}
            onChange={(e) => setNotifications(e.target.checked)}
          />
        </label>
        <ErrorBox error={a.error} />
        <Button busy={a.busy} disabled={!name.trim()} type="submit">
          {bot ? t("\u00C4nderungen speichern") : t("Agent anlegen")}
        </Button>
      </form>
    </Sheet>
  );
}
export function GroupEditor({
  group,
  onClose,
}: {
  group?: ChannelView;
  onClose: () => void;
}) {
  const s = useApp(),
    [name, setName] = useState(group?.name ?? ""),
    [description, setDescription] = useState(group?.description ?? ""),
    [ids, setIds] = useState(group?.members.map((m) => m.botId) ?? []),
    [remove, setRemove] = useState(false);
  const a = useAction();
  return (
    <Sheet
      title={group ? t("Gruppe bearbeiten") : t("Neue Gruppe")}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(async () => {
            if (group) {
              await api().updateChannelProfile(
                group.id,
                name.trim(),
                description.trim(),
              );
              await api().setChannelMembers(group.id, ids);
            } else {
              const created = await api().createGroup({
                name: name.trim(),
                botIds: ids,
              });
              if (description.trim())
                await api().updateChannelProfile(
                  created.id,
                  name.trim(),
                  description.trim(),
                );
            }
            await refresh();
            onClose();
          });
        }}
      >
        <Field label={t("Gruppenname")}>
          <input
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label={t("Gemeinsames Ziel")}>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
          />
        </Field>
        <Section
          title={`Mitglieder · ${ids.length}/6`}
          subtitle={t("Agenten arbeiten in derselben Unterhaltung zusammen.")}
        >
          {s.bootstrap?.bots
            .filter((b) => b.status !== "archived")
            .map((b) => (
              <label className="member-option" key={b.id}>
                <Avatar name={b.name} color={b.color} />
                <span>
                  <strong>{b.name}</strong>
                  <small>{b.title}</small>
                </span>
                <input
                  type="checkbox"
                  checked={ids.includes(b.id)}
                  disabled={!ids.includes(b.id) && ids.length >= 6}
                  onChange={(e) =>
                    setIds(
                      e.target.checked
                        ? [...ids, b.id]
                        : ids.filter((id) => id !== b.id),
                    )
                  }
                />
              </label>
            ))}
        </Section>
        <ErrorBox error={a.error} />
        <Button busy={a.busy} disabled={!name.trim() || ids.length < 1}>
          {t("Gruppe speichern")}
        </Button>
      </form>
      {group ? (
        <Button variant="danger" onClick={() => setRemove(true)}>
          {t("Gruppe l\u00F6schen")}
        </Button>
      ) : null}
      {group && remove ? (
        <Confirm
          title={t("Gruppe l\u00F6schen?")}
          onCancel={() => setRemove(false)}
          onConfirm={async () => {
            await api().deleteGroup(group.id);
            if (s.selected === group.id) selectChannel(null);
            await refresh();
            onClose();
          }}
        >
          {t("Die Gruppe \u201E")}
          {group.name}
          {t(
            "\u201C und ihre Unterhaltung werden gel\u00F6scht. Die Agenten bleiben erhalten.",
          )}
        </Confirm>
      ) : null}
    </Sheet>
  );
}
export function Memory({
  bot,
  onClose,
}: {
  bot: BotView;
  onClose: () => void;
}) {
  const [data, setData] = useState<BotMemoryList | null>(null),
    [remove, setRemove] = useState<string | null>(null);
  const a = useAction();
  useEffect(() => {
    void a.run(async () => setData(await api().botMemories(bot.id)));
  }, [bot.id]);
  return (
    <Sheet
      title={t("Wissen von {n0}", { n0: bot.name })}
      className="memory-sheet"
      onClose={onClose}
      help={{
        label: t("Hilfe zum Wissen"),
        content: (
          <>
            <p>
              {t("Erinnerungen werden auf deinem OpenTeam-Server gespeichert.")}
            </p>
            <p>
              {t(
                "Ergänze Wissen im Chat. Gespeicherte Einträge kannst du hier ansehen und entfernen.",
              )}
            </p>
          </>
        ),
      }}
    >
      <ErrorBox error={a.error} />
      {data?.memories.length === 0 ? (
        <Empty icon={<Brain />} title={t("Noch keine Erinnerungen")}>
          {t("Dieser Agent baut sein Wissen durch eure Zusammenarbeit auf.")}
        </Empty>
      ) : null}
      {data?.memories.map((m) => (
        <div className="memory-card" key={m.id}>
          <Markdown text={m.content} />
          <div className="row-between">
            <small>
              {new Date(m.createdAt).toLocaleDateString(locale())} ·{" "}
              {m.kind === "profile" ? t("Profil") : t("Notiz")}
            </small>
            <Button variant="ghost" onClick={() => setRemove(m.id)}>
              {t("Entfernen")}
            </Button>
          </div>
        </div>
      ))}
      {remove ? (
        <Confirm
          title={t("Erinnerung entfernen?")}
          onCancel={() => setRemove(null)}
          onConfirm={async () => {
            setData(await api().deleteBotMemory(bot.id, remove));
            setRemove(null);
          }}
        >
          {t("Diese Notiz wird aus dem Wissen des Agenten entfernt.")}
        </Confirm>
      ) : null}
    </Sheet>
  );
}
function routineSchedule(
  mode: string,
  time: string,
  day: string,
  interval: string,
  custom: string,
) {
  const [h, m] = time.split(":");
  switch (mode) {
    case "hourly":
      return "0 * * * *";
    case "daily":
      return `${Number(m)} ${Number(h)} * * *`;
    case "weekdays":
      return `${Number(m)} ${Number(h)} * * 1-5`;
    case "weekly":
      return `${Number(m)} ${Number(h)} * * ${day}`;
    case "interval":
      return `@every ${interval}m`;
    default:
      return custom;
  }
}
export function RoutineEditor({
  routine,
  onClose,
  onSaved,
}: {
  routine?: RoutineView;
  onClose: () => void;
  onSaved: () => void;
}) {
  const s = useApp(),
    [name, setName] = useState(routine?.name ?? ""),
    [prompt, setPrompt] = useState(routine?.prompt ?? ""),
    [owner, setOwner] = useState(
      routine
        ? `${routine.ownerKind}:${routine.ownerId}`
        : `bot:${s.bootstrap?.bots.find((bot) => bot.status !== "archived")?.id ?? ""}`,
    ),
    [mode, setMode] = useState(routine ? "custom" : "daily"),
    [time, setTime] = useState("09:00"),
    [day, setDay] = useState("1"),
    [interval, setInterval] = useState("60"),
    [custom, setCustom] = useState(routine?.schedule ?? ""),
    [enabled, setEnabled] = useState(routine?.enabled ?? true);
  const a = useAction();
  return (
    <Sheet
      title={routine ? t("Routine bearbeiten") : t("Neue Routine")}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p className="subtle">
              {t(
                "Die Routine l\u00E4uft auf dem Server weiter, auch wenn dein Handy ausgeschaltet ist. Es gilt die in OpenTeam eingestellte Zeitzone.",
              )}
            </p>
          </>
        ),
      }}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(async () => {
            const [kind, id] = owner.split(":");
            const value = {
              name: name.trim(),
              prompt: prompt.trim(),
              enabled,
              ...(routine && mode === "custom" && custom === routine.schedule
                ? {}
                : {
                    schedule: routineSchedule(
                      mode,
                      time,
                      day,
                      interval,
                      custom,
                    ),
                  }),
            };
            if (routine)
              await api().updateRoutine(routine.id, {
                ...value,
                expectedRevision: routine.revision,
              });
            else await api().createRoutine(id, kind as "bot" | "group", value);
            onSaved();
            onClose();
          });
        }}
      >
        <Field label="Name">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={200}
          />
        </Field>
        <Field label={t("Zust\u00E4ndig")}>
          <select
            value={owner}
            disabled={!!routine}
            onChange={(e) => setOwner(e.target.value)}
          >
            {s.bootstrap?.bots
              .filter((b) => b.status !== "archived")
              .map((b) => (
                <option key={b.id} value={`bot:${b.id}`}>
                  {b.name}
                </option>
              ))}
            {s.bootstrap?.channels
              .filter((c) => c.kind === "group")
              .map((c) => (
                <option key={c.id} value={`group:${c.id}`}>
                  {t("Gruppe:") + " "}
                  {c.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label={t("Aufgabe")}>
          <textarea
            rows={5}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t(
              "Was soll der Agent erledigen und wie soll das Ergebnis aussehen?",
            )}
          />
        </Field>
        <Field label={t("Zeitplan")}>
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="daily">{t("T\u00E4glich")}</option>
            <option value="weekdays">{t("Werktags")}</option>
            <option value="weekly">{t("W\u00F6chentlich")}</option>
            <option value="hourly">{t("St\u00FCndlich")}</option>
            <option value="interval">{t("In festen Abst\u00E4nden")}</option>
            <option value="custom">{t("Eigener Zeitplan")}</option>
          </select>
        </Field>
        {["daily", "weekdays", "weekly"].includes(mode) ? (
          <Field label={t("Uhrzeit")}>
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </Field>
        ) : null}
        {mode === "weekly" ? (
          <Field label={t("Wochentag")}>
            <select value={day} onChange={(e) => setDay(e.target.value)}>
              {[
                t("Sonntag"),
                t("Montag"),
                t("Dienstag"),
                t("Mittwoch"),
                t("Donnerstag"),
                t("Freitag"),
                t("Samstag"),
              ].map((d, i) => (
                <option value={i} key={d}>
                  {d}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        {mode === "interval" ? (
          <Field label={t("Abstand in Minuten")}>
            <input
              type="number"
              min="5"
              required
              value={interval}
              onChange={(e) => setInterval(e.target.value)}
            />
          </Field>
        ) : null}
        {mode === "custom" ? (
          <Field
            label={t("Cron-Ausdruck oder Intervall")}
            hint={t(
              "Zum Beispiel 0 9 * * 1-5 oder @every 30m. Vorhandene Ereignisregeln bleiben beim \u00C4ndern der Aufgabe erhalten.",
            )}
          >
            <input
              required
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
          </Field>
        ) : null}

        <label className="toggle-row">
          <span>{t("Routine aktiv")}</span>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
        </label>
        <ErrorBox error={a.error} />
        <Button busy={a.busy} disabled={!name.trim() || !prompt.trim()}>
          {t("Routine speichern")}
        </Button>
      </form>
    </Sheet>
  );
}
export function Tasks({ onChat }: { onChat?: () => void }) {
  const agentAction = useAgentAction();
  const s = useApp(),
    [routines, setRoutines] = useState<RoutineView[]>([]),
    [edit, setEdit] = useState<RoutineView | "new" | null>(null),
    [remove, setRemove] = useState<RoutineView | null>(null),
    [history, setHistory] = useState<{
      name: string;
      items: RoutineExecutionView[];
    } | null>(null);
  const [view, setView] = useState("all");
  const [query, setQuery] = useState("");
  const a = useAction();
  const load = () =>
    a.run(async () => {
      const owners = [
        ...(s.bootstrap?.bots
          .filter((b) => b.status !== "archived")
          .map((b) => ({ id: b.id, kind: "bot" as const })) ?? []),
        ...(s.bootstrap?.channels
          .filter((c) => c.kind === "group")
          .map((c) => ({ id: c.id, kind: "group" as const })) ?? []),
      ];
      const all: RoutineView[] = [];
      for (const o of owners) all.push(...(await api().routines(o.id, o.kind)));
      setRoutines(all);
    });
  useEffect(() => {
    void load();
  }, [s.bootstrap?.bots.length, s.bootstrap?.channels.length]);
  const runs = s.bootstrap?.activeRuns.filter((r) => isWorking(r.status)) ?? [];
  return (
    <>
      <PageHeader
        title={t("Aufgaben")}
        action={
          <IconButton
            label={t("Routine hinzuf\u00FCgen")}
            {...agentAction(() => setEdit("new"))}
          >
            <Plus />
          </IconButton>
        }
      />
      <div className="page-content tasks-page">
        <div
          className="tabs task-filters"
          role="tablist"
          aria-label={t("Aufgabenfilter")}
        >
          {[
            ["all", t("Alles")],
            ["running", t("Gerade aktiv")],
            ["routines", t("Routinen")],
          ].map(([value, label]) => (
            <button
              key={value}
              role="tab"
              className={view === value ? "active" : ""}
              aria-selected={view === value}
              onClick={() => setView(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <ErrorBox error={a.error} />
        {view !== "routines" ? (
          <Section title={t("Gerade aktiv \u00B7 {n0}", { n0: runs.length })}>
            {!runs.length ? (
              <div className="task-idle">
                <div>
                  <strong>{t("Aktuell keine laufende Aufgabe")}</strong>
                </div>
              </div>
            ) : (
              runs.map((r) => (
                <div className="task-card" key={r.id}>
                  <div className="row-between">
                    <strong>
                      {s.bootstrap?.bots.find((b) => b.id === r.botId)?.name ??
                        "Agent"}
                    </strong>
                    <Badge tone="good">
                      {r.status === "queued"
                        ? t("In Warteschlange")
                        : t("Arbeitet")}
                    </Badge>
                  </div>
                  <p>
                    {r.requestState === "waiting"
                      ? t("Wartet auf eine R\u00FCckmeldung")
                      : r.origin === "routine"
                        ? t("Geplante Routine")
                        : t("Aufgabe im Chat")}
                  </p>
                  <small>
                    {t("Seit") + " "}
                    {dateTime(r.createdAt)}
                  </small>
                  {onChat ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        selectChannel(r.channelId);
                        onChat();
                      }}
                    >
                      {t("Zum Chat")}
                      <ArrowUpRight size={17} />
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    busy={a.busy}
                    onClick={() =>
                      void a.run(async () => {
                        await api().cancelRun(r.id);
                        await refresh();
                      })
                    }
                  >
                    <Square size={16} />
                    {t("Aufgabe stoppen")}
                  </Button>
                </div>
              ))
            )}
          </Section>
        ) : null}
        {view !== "running" ? (
          <Section title={`Routinen · ${routines.length}`}>
            {!routines.length ? (
              <div className="routine-empty">
                <p>{t("Noch keine Routinen")}</p>
                <Button
                  variant="secondary"
                  {...agentAction(() => setEdit("new"))}
                >
                  <Plus size={18} />
                  {t("Routine erstellen")}
                </Button>
              </div>
            ) : (
              routines
                .filter((r) =>
                  (r.name + " " + r.prompt)
                    .toLocaleLowerCase("de")
                    .includes(query.toLocaleLowerCase("de")),
                )
                .map((r) => (
                  <div className="routine-card" key={r.id}>
                    <div className="row-between">
                      <h3>{r.name}</h3>
                      <Badge tone={r.enabled ? "good" : "neutral"}>
                        {r.enabled ? t("Aktiv") : t("Pausiert")}
                      </Badge>
                    </div>
                    <p>{r.prompt}</p>
                    <div className="routine-schedule">
                      <Clock3 size={15} />
                      <span>
                        {/^\d+ \d+ \* \* \*$/.test(r.schedule)
                          ? t("T\u00E4glich um {n0}:{n1} Uhr", {
                              n0: r.schedule.split(" ")[1].padStart(2, "0"),
                              n1: r.schedule.split(" ")[0].padStart(2, "0"),
                            })
                          : `Zeitplan: ${r.schedule}`}{" "}
                        · {r.timezone}
                      </span>
                    </div>
                    <p className="subtle">
                      {r.enabled
                        ? t("N\u00E4chster Lauf: {n0}", {
                            n0: dateTime(r.nextRunAt),
                          })
                        : t(
                            "Pausiert \u00B7 wird nicht automatisch ausgef\u00FChrt",
                          )}
                    </p>
                    <ErrorBox error={r.validationError} />
                    <div className="actions wrap">
                      <Button
                        variant="secondary"
                        busy={a.busy}
                        onClick={() =>
                          void a.run(async () => {
                            await api().runRoutineNow(r.id);
                            toast(t("Routine gestartet."));
                            await refresh();
                          })
                        }
                      >
                        <Play size={16} />
                        {t("Jetzt starten")}
                      </Button>
                      <Button variant="ghost" onClick={() => setEdit(r)}>
                        {t("Bearbeiten")}
                      </Button>
                      <Button
                        variant="ghost"
                        busy={a.busy}
                        onClick={() =>
                          void a.run(async () => {
                            await api().setRoutineEnabled(r, !r.enabled);
                            void load();
                          })
                        }
                      >
                        {r.enabled ? t("Pausieren") : t("Fortsetzen")}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() =>
                          void a.run(async () =>
                            setHistory({
                              name: r.name,
                              items: await api().routineExecutions(r.id),
                            }),
                          )
                        }
                      >
                        {t("Verlauf")}
                      </Button>
                      <Button variant="ghost" onClick={() => setRemove(r)}>
                        {t("L\u00F6schen")}
                      </Button>
                    </div>
                  </div>
                ))
            )}
          </Section>
        ) : null}
      </div>
      {view !== "running" && routines.length > 2 ? (
        <SearchDock
          label={t("Routinen suchen")}
          placeholder={t("Routine suchen")}
          value={query}
          onChange={setQuery}
        />
      ) : null}
      {edit ? (
        <RoutineEditor
          routine={edit === "new" ? undefined : edit}
          onClose={() => setEdit(null)}
          onSaved={() => void load()}
        />
      ) : null}
      {remove ? (
        <Confirm
          title={t("Routine l\u00F6schen?")}
          onCancel={() => setRemove(null)}
          onConfirm={async () => {
            await api().deleteRoutine(remove);
            setRemove(null);
            void load();
          }}
        >
          „{remove.name}
          {t("\u201C wird dauerhaft entfernt.")}
        </Confirm>
      ) : null}
      {history ? (
        <Sheet
          title={`Verlauf · ${history.name}`}
          onClose={() => setHistory(null)}
        >
          {!history.items.length ? (
            <p>{t("Noch keine Ausf\u00FChrungen.")}</p>
          ) : (
            history.items.map((h) => (
              <div className="history-row" key={h.id}>
                <Badge
                  tone={
                    h.status === "failed"
                      ? "bad"
                      : h.status === "completed"
                        ? "good"
                        : "neutral"
                  }
                >
                  {{
                    completed: t("Abgeschlossen"),
                    failed: t("Fehlgeschlagen"),
                    running: t("L\u00E4uft"),
                    queued: t("Geplant"),
                    skipped: t("\u00DCbersprungen"),
                    cancelled: t("Abgebrochen"),
                  }[h.status] ?? h.status}
                </Badge>
                <span>
                  {dateTime(h.createdAt)}
                  {h.skipReason ? <small>{h.skipReason}</small> : null}
                </span>
              </div>
            ))
          )}
        </Sheet>
      ) : null}
    </>
  );
}
