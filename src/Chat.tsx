import { statusLabel } from "./locale";
import { t, locale } from "./locale";
import { Fragment, useEffect, useRef, useState } from "react";
import { DeletionDialog, type DeletionTarget } from "./DeletionDialog";
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ChevronDown,
  FileText,
  FolderOpen,
  Mic,
  Monitor,
  MoreHorizontal,
  Paperclip,
  Pin,
  Pencil,
  Send,
  Square,
  Trash2,
  X,
  Brain,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";
import type { ChannelLibraryItem } from "@openteam/contracts";
import {
  api,
  isVisibleMessage,
  discardOutgoing,
  enqueue,
  getState,
  loadOlder,
  pinChannel,
  refresh,
  retryOutgoing,
  selectChannel,
  toast,
  updateDraft,
  upload,
  useApp,
} from "./store";
import {
  attachments,
  channelLabel,
  isWorking,
  metadata,
  type AssetRef,
} from "./model";
import { friendlyError, fromBase64, isNative, native } from "./platform";
import {
  Avatar,
  Badge,
  Button,
  Empty,
  ErrorBox,
  IconButton,
  Sheet,
  useAction,
} from "./ui";
import { FileCard, Markdown, Message } from "./Message";
import { BotEditor, GroupEditor, Memory } from "./Team";
function Library({
  channelId,
  onClose,
}: {
  channelId: string;
  onClose: () => void;
}) {
  useApp();
  const [files, setFiles] = useState<ChannelLibraryItem[]>([]),
    [next, setNext] = useState<string | null>(null);
  const a = useAction();
  async function load(cursor: string | null) {
    await a.run(async () => {
      const r = await api().channelLibrary(channelId, cursor);
      setFiles((p) => (cursor ? [...p, ...r.items] : r.items));
      setNext(r.nextCursor);
    });
  }
  useEffect(() => {
    void load(null);
  }, [channelId]);
  const visibleFiles = files.filter((f) =>
    isVisibleMessage({ id: f.messageId, channelId, createdAt: f.createdAt }),
  );
  return (
    <Sheet title={t("Dateien im Chat")} onClose={onClose}>
      <ErrorBox error={a.error} />
      {!visibleFiles.length && !a.busy ? (
        <Empty icon={<FolderOpen />} title={t("Noch keine Dateien")}>
          {t("Geteilte Dokumente, Bilder und Ergebnisse erscheinen hier.")}
        </Empty>
      ) : null}
      <div className="file-list">
        {visibleFiles.map((f) => (
          <FileCard key={f.id} asset={f.attachment} />
        ))}
      </div>
      {next ? (
        <Button
          variant="secondary"
          busy={a.busy}
          onClick={() => void load(next)}
        >
          {t("Weitere Dateien laden")}
        </Button>
      ) : null}
    </Sheet>
  );
}
function VoiceRecorder({
  onText,
  onClose,
}: {
  onText: (text: string) => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<
      "starting" | "recording" | "transcribing" | "error"
    >("starting"),
    [seconds, setSeconds] = useState(0),
    [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    chunks = useRef<Blob[]>([]),
    stopped = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    if (!isNative) return;
    let closed = false;
    const handle = native.addListener("recordingInterrupted", () => {
      if (closed) return;
      stopped.current = true;
      setPhase("error");
      setError(
        t(
          "Die Aufnahme wurde durch einen App-Wechsel unterbrochen. Bitte neu aufnehmen.",
        ),
      );
    });
    return () => {
      closed = true;
      void handle.then((h) => h.remove());
    };
  }, []);
  const stop = async (discard = false) => {
    if (stopped.current) return;
    stopped.current = true;
    if (!discard) setPhase("transcribing");
    try {
      let blob: Blob | null = null;
      if (isNative) {
        const r = await native.stopRecording({ discard });
        if (r.base64)
          blob = new Blob([fromBase64(r.base64)], {
            type: r.mimeType ?? "audio/mp4",
          });
      } else if (recorder.current && recorder.current.state !== "inactive")
        blob = await new Promise<Blob>((resolve) => {
          recorder.current!.onstop = () =>
            resolve(
              new Blob(chunks.current, {
                type: recorder.current?.mimeType ?? "audio/webm",
              }),
            );
          recorder.current!.stop();
        });
      stream.current?.getTracks().forEach((t) => t.stop());
      if (discard) {
        onClose();
        return;
      }
      if (!blob?.size)
        throw new Error(
          t("Die Aufnahme enth\u00E4lt keinen Ton. Bitte erneut aufnehmen."),
        );
      const r = await api().transcribeAudio(blob);
      if (mounted.current) {
        if (!r.text.trim())
          throw new Error(
            t("Es wurde keine Sprache erkannt. Bitte erneut versuchen."),
          );
        onText(r.text);
        onClose();
      }
    } catch (e) {
      if (mounted.current) {
        setError(friendlyError(e));
        setPhase("error");
      }
    }
  };
  useEffect(() => {
    mounted.current = true;
    void (async () => {
      try {
        if (isNative) await native.startRecording();
        else {
          stream.current = await navigator.mediaDevices.getUserMedia({
            audio: true,
          });
          if (!mounted.current) {
            stream.current.getTracks().forEach((t) => t.stop());
            return;
          }
          recorder.current = new MediaRecorder(stream.current);
          recorder.current.ondataavailable = (e) => {
            if (e.data.size) chunks.current.push(e.data);
          };
          recorder.current.start(250);
        }
        if (mounted.current) setPhase("recording");
        else if (isNative) await native.stopRecording({ discard: true });
      } catch (e) {
        if (mounted.current) {
          setError(friendlyError(e));
          setPhase("error");
        }
      }
    })();
    return () => {
      mounted.current = false;
      stream.current?.getTracks().forEach((t) => t.stop());
      if (!stopped.current) {
        stopped.current = true;
        if (isNative)
          void native.stopRecording({ discard: true }).catch(() => {});
        else if (recorder.current?.state === "recording")
          recorder.current.stop();
      }
    };
  }, []);
  useEffect(() => {
    if (phase !== "recording") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => {
    if (seconds >= 300) void stop();
  }, [seconds]);
  return (
    <div className="voice-panel">
      <div className="record-orb">
        <Mic size={28} />
      </div>
      <strong>
        {phase === "recording"
          ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
          : phase === "transcribing"
            ? t("Sprache wird erkannt \u2026")
            : phase === "starting"
              ? t("Mikrofon wird ge\u00F6ffnet \u2026")
              : t("Aufnahme beendet")}
      </strong>
      <p>{t("Die erkannte Nachricht landet zuerst in deinem Entwurf.")}</p>
      <ErrorBox error={error} />
      <div className="actions">
        {phase === "recording" ? (
          <Button onClick={() => void stop()}>
            <Square size={16} />
            {t("Aufnahme beenden")}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          onClick={() => (phase === "error" ? onClose() : void stop(true))}
          disabled={phase === "transcribing"}
        >
          {t("Abbrechen")}
        </Button>
      </div>
    </div>
  );
}
export function Chat({ onScreen }: { onScreen: (id: string) => void }) {
  const [deletion, setDeletion] = useState<DeletionTarget | null>(null);
  const s = useApp(),
    id = s.selected!,
    channel = s.bootstrap?.channels.find((c) => c.id === id),
    bot = s.bootstrap?.bots.find((b) => b.dmChannelId === id),
    name = channel
      ? channelLabel(channel, s.bootstrap?.bots ?? [])
      : (bot?.name ?? "Chat");
  const [menu, setMenu] = useState(false),
    [library, setLibrary] = useState(false),
    [details, setDetails] = useState(false),
    [memory, setMemory] = useState(false),
    [activity, setActivity] = useState(false),
    [voice, setVoice] = useState(false),
    [screenChoice, setScreenChoice] = useState(false),
    [atBottom, setAtBottom] = useState(true),
    [uploading, setUploading] = useState("");
  const a = useAction();
  const viewport = useRef<HTMLDivElement>(null),
    bottom = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    textInput = useRef<HTMLTextAreaElement>(null),
    initial = useRef("");
  const draft = s.drafts[id] ?? { content: "", attachments: [] },
    messages = s.messages[id] ?? [],
    outgoing = s.outbox.filter((o) => o.channelId === id),
    runs = s.live?.runs.filter((r) => isWorking(r.status)) ?? [],
    working = runs.length > 0;
  const scrollBottom = (smooth = false) =>
    bottom.current?.scrollIntoView({
      behavior: smooth ? "smooth" : "instant",
      block: "end",
    });
  useEffect(() => {
    if (!s.targetMessage) return;
    setAtBottom(false);
    requestAnimationFrame(() =>
      viewport.current
        ?.querySelector(`[data-message-id="${CSS.escape(s.targetMessage!)}"]`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  }, [s.targetMessage]);
  useEffect(() => {
    if (initial.current !== id) {
      initial.current = id;
      setAtBottom(true);
      requestAnimationFrame(() => scrollBottom());
    } else if (atBottom) requestAnimationFrame(() => scrollBottom());
  }, [id, messages.length, outgoing.length]);
  useEffect(() => {
    if (textInput.current) {
      textInput.current.style.height = "auto";
      textInput.current.style.height = `${Math.min(140, textInput.current.scrollHeight)}px`;
    }
  }, [draft.content]);
  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const max =
      s.bootstrap?.capabilities.uploads.maxAttachmentsPerMessage ?? 20;
    await a.run(async () => {
      for (const f of Array.from(files)) {
        const current = getState().drafts[id]?.attachments ?? [];
        if (current.length >= max)
          throw new Error(
            t("Maximal {n0} Dateien pro Nachricht.", { n0: max }),
          );
        setUploading(f.name);
        const asset = await upload(f);
        updateDraft(id, {
          attachments: [...(getState().drafts[id]?.attachments ?? []), asset],
        });
      }
    });
    setUploading("");
    if (input.current) input.current.value = "";
  }
  async function send() {
    await a.run(() => enqueue(id));
    setAtBottom(true);
    requestAnimationFrame(() => scrollBottom(true));
  }
  const reply = messages.find((m) => m.id === draft.replyTo);
  return (
    <section className="chat">
      <header className="chat-header">
        <IconButton
          label={t("Zur\u00FCck zu den Chats")}
          onClick={() => selectChannel(null)}
        >
          <ArrowLeft />
        </IconButton>
        <button className="chat-title" onClick={() => setDetails(true)}>
          <Avatar
            name={name}
            color={bot?.color}
            icon={bot?.icon}
            group={channel?.kind === "group"}
          />
          <span>
            <strong>{name}</strong>
            <small>
              {working
                ? t("Arbeitet gerade \u2026")
                : channel?.kind === "group"
                  ? `${channel.members.length} ${channel.members.length === 1 ? "Agent" : t("Agenten")}`
                  : bot?.title || ""}
            </small>
          </span>
        </button>
        <IconButton label={t("Chat-Men\u00FC")} onClick={() => setMenu(true)}>
          <MoreHorizontal />
        </IconButton>
      </header>
      <div
        className="chat-shortcuts"
        aria-label={t("Werkzeuge in diesem Chat")}
      >
        <button
          aria-label={t("Computer \u00F6ffnen")}
          onClick={() => (bot ? onScreen(bot.id) : setScreenChoice(true))}
        >
          <Monitor size={15} />
          Computer
        </button>
        <button onClick={() => setLibrary(true)}>
          <FolderOpen size={15} />
          {t("Dateien")}
        </button>
        {bot ? (
          <button onClick={() => setMemory(true)}>
            <Brain size={15} />
            {t("Wissen")}
          </button>
        ) : null}
        <button onClick={() => setActivity(true)}>
          <Activity size={15} />
          {t("Aktivit\u00E4t")}
          {working ? <i className="live-pulse" /> : null}
        </button>
      </div>
      <div
        className="messages"
        ref={viewport}
        onScroll={() => {
          const e = viewport.current!;
          setAtBottom(e.scrollHeight - e.scrollTop - e.clientHeight < 130);
        }}
      >
        {s.more[id] ? (
          <Button
            className="older"
            variant="ghost"
            busy={a.busy}
            onClick={() =>
              void a.run(async () => {
                const h = viewport.current!.scrollHeight;
                await loadOlder(id);
                requestAnimationFrame(() => {
                  if (viewport.current)
                    viewport.current.scrollTop +=
                      viewport.current.scrollHeight - h;
                });
              })
            }
          >
            {t("\u00C4ltere Nachrichten laden")}
          </Button>
        ) : null}
        {!messages.length && !outgoing.length ? (
          <div className="conversation-start">
            <Avatar
              name={name}
              color={bot?.color}
              icon={bot?.icon}
              group={channel?.kind === "group"}
              size="large"
            />
            <span className="overline">{t("DEIN DIREKTER DRAHT")}</span>
            <h2>{t("Woran arbeiten wir?")}</h2>
            <p>
              {name}
              {" " +
                t(
                  "ist bereit. Beschreibe dein Ziel oder h\u00E4nge eine Datei an.",
                )}
            </p>
            <div className="conversation-prompts">
              {[
                t("Recherchiere f\u00FCr mich \u2026"),
                t("Hilf mir, einen Plan zu erstellen f\u00FCr \u2026"),
                t("Pr\u00FCfe und verbessere folgenden Text: \u2026"),
              ].map((text) => (
                <button
                  key={text}
                  onClick={() => {
                    updateDraft(id, { content: text });
                    textInput.current?.focus();
                  }}
                >
                  <Sparkles size={16} />
                  <span>{text}</span>
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {messages.map((m, i) => (
          <Fragment key={m.id}>
            {!i ||
            new Date(messages[i - 1].createdAt).toDateString() !==
              new Date(m.createdAt).toDateString() ? (
              <div className="message-date">
                <span>
                  {new Date(m.createdAt).toLocaleDateString(locale(), {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </span>
              </div>
            ) : null}
            <Message message={m} onScreen={onScreen} />
          </Fragment>
        ))}
        {outgoing.map((o) => (
          <article className="message mine outgoing" key={o.id}>
            <div className="message-name">{t("Du")}</div>
            <div className="bubble">
              <Markdown text={o.content} />
              {o.attachments.map((f) => (
                <small key={f.assetId}>{f.fileName}</small>
              ))}
              <div className="message-footer">
                {o.state === "failed"
                  ? t("Zustellung offen")
                  : o.state === "sending"
                    ? t("Wird gesendet \u2026")
                    : o.error
                      ? t(
                          "Gespeichert \u00B7 wird automatisch erneut gepr\u00FCft",
                        )
                      : t("Gespeichert \u00B7 wartet auf Verbindung")}
              </div>
            </div>
            {o.error ? (
              <div className="outgoing-error">
                <span>{o.error}</span>
                <div className="actions">
                  <Button
                    variant="secondary"
                    onClick={() => void retryOutgoing(o.id)}
                  >
                    {t("Erneut pr\u00FCfen")}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => void discardOutgoing(o.id)}
                  >
                    {t("Verwerfen")}
                  </Button>
                </div>
              </div>
            ) : null}
          </article>
        ))}
        {working ? (
          <button className="working-bubble" onClick={() => setActivity(true)}>
            <span className="typing">
              <i />
              <i />
              <i />
            </span>
            <span>
              {bot?.name ?? t("Dein Team")}
              {" " + t("arbeitet")} <small>{t("Aktivit\u00E4t ansehen")}</small>
            </span>
            <Activity size={18} />
          </button>
        ) : null}
        <div ref={bottom} />
      </div>
      {!atBottom ? (
        <button
          className="scroll-bottom"
          aria-label={t("Zu den neuesten Nachrichten")}
          onClick={() => {
            setAtBottom(true);
            scrollBottom(true);
          }}
        >
          <ArrowDown size={20} />
        </button>
      ) : null}
      <div className="composer-wrap">
        <ErrorBox error={a.error} />
        {uploading ? (
          <div className="upload-status">
            {t("Wird hochgeladen:") + " "}
            {uploading}
          </div>
        ) : null}
        {voice ? (
          <VoiceRecorder
            onText={(text) =>
              updateDraft(id, {
                content: [getState().drafts[id]?.content, text]
                  .filter(Boolean)
                  .join("\n"),
              })
            }
            onClose={() => setVoice(false)}
          />
        ) : (
          <>
            {reply ? (
              <div className="reply-draft">
                <span>
                  {t("Antwort auf:") + " "}
                  {reply.content.slice(0, 120)}
                </span>
                <IconButton
                  label={t("Antwortbezug entfernen")}
                  onClick={() => updateDraft(id, { replyTo: undefined })}
                >
                  <X size={15} />
                </IconButton>
              </div>
            ) : null}
            {draft.attachments.length ? (
              <div className="draft-files">
                {draft.attachments.map((f, i) => (
                  <div className="draft-file" key={`${f.assetId}-${i}`}>
                    <FileText size={16} />
                    <span>{f.fileName}</span>
                    <IconButton
                      label={t("{n0} entfernen", { n0: f.fileName })}
                      onClick={() =>
                        updateDraft(id, {
                          attachments: draft.attachments.filter(
                            (_, idx) => idx !== i,
                          ),
                        })
                      }
                    >
                      <X size={14} />
                    </IconButton>
                  </div>
                ))}
              </div>
            ) : null}
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <input
                ref={input}
                type="file"
                multiple
                hidden
                onChange={(e) => void addFiles(e.target.files)}
              />
              <IconButton
                type="button"
                label={t("Datei oder Foto anh\u00E4ngen")}
                disabled={a.busy}
                onClick={() => input.current?.click()}
              >
                <Paperclip size={22} />
              </IconButton>
              <textarea
                ref={textInput}
                aria-label={t("Nachricht")}
                placeholder={t("Nachricht an {n0} \u2026", { n0: name })}
                value={draft.content}
                rows={1}
                onChange={(e) => updateDraft(id, { content: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
              {draft.content.trim() || draft.attachments.length ? (
                <button
                  className="send-button"
                  type="submit"
                  disabled={a.busy || !!uploading}
                  aria-label={t("Nachricht senden")}
                >
                  <Send size={20} />
                </button>
              ) : (
                <IconButton
                  type="button"
                  label={t("Sprachnachricht aufnehmen")}
                  onClick={() => setVoice(true)}
                >
                  <Mic size={22} />
                </IconButton>
              )}
            </form>
            {s.connection !== "online" ? (
              <div className="composer-note">
                {t("Offline \u00B7 dein Entwurf bleibt gespeichert")}
              </div>
            ) : null}
          </>
        )}
      </div>
      {menu ? (
        <Sheet
          title={name}
          className="chat-actions-sheet"
          onClose={() => setMenu(false)}
        >
          <div className="menu-stack chat-actions-menu">
            <Button
              variant="ghost"
              onClick={() => {
                setLibrary(true);
                setMenu(false);
              }}
            >
              <FolderOpen size={19} />
              {t("Dateien")}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setActivity(true);
                setMenu(false);
              }}
            >
              <Activity size={19} />
              {t("Aktivit\u00E4t & Aufgaben")}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                pinChannel(id);
                setMenu(false);
              }}
            >
              <Pin size={19} />
              {s.pinned.includes(id)
                ? t("Nicht mehr anheften")
                : t("Chat anheften")}
            </Button>
            {bot ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setMemory(true);
                  setMenu(false);
                }}
              >
                <Brain size={19} />
                {t("Wissen des Agenten")}
              </Button>
            ) : null}
            <Button
              variant="ghost"
              onClick={() => {
                setDetails(true);
                setMenu(false);
              }}
            >
              <Pencil size={19} />
              {t("Profil bearbeiten")}
            </Button>
            {working ? (
              <Button
                variant="danger"
                onClick={() =>
                  void a.run(async () => {
                    for (const r of runs) await api().cancelRun(r.id);
                    await refresh();
                    setMenu(false);
                  })
                }
              >
                <Square size={17} />
                {t("Laufende Arbeit stoppen")}
              </Button>
            ) : null}
            <Button
              variant="danger"
              onClick={() => {
                setMenu(false);
                setDeletion({ kind: "history", id, name });
              }}
            >
              <Trash2 size={18} />
              {" " + t("Chatverlauf l\u00F6schen")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setMenu(false);
                setDeletion({ kind: "chat", id, name });
              }}
            >
              <Trash2 size={18} />
              {" " + t("Chat l\u00F6schen")}
            </Button>
          </div>
        </Sheet>
      ) : null}
      {library ? (
        <Library channelId={id} onClose={() => setLibrary(false)} />
      ) : null}
      {deletion ? (
        <DeletionDialog target={deletion} onClose={() => setDeletion(null)} />
      ) : null}
      {details ? (
        bot ? (
          <BotEditor bot={bot} onClose={() => setDetails(false)} />
        ) : channel ? (
          <GroupEditor group={channel} onClose={() => setDetails(false)} />
        ) : null
      ) : null}
      {memory && bot ? (
        <Memory bot={bot} onClose={() => setMemory(false)} />
      ) : null}
      {screenChoice ? (
        <Sheet
          title={t("Computer ausw\u00E4hlen")}
          onClose={() => setScreenChoice(false)}
        >
          {channel?.members.map((m) => {
            const b = s.bootstrap?.bots.find((b) => b.id === m.botId);
            return b ? (
              <Button
                key={b.id}
                variant="ghost"
                onClick={() => {
                  setScreenChoice(false);
                  onScreen(b.id);
                }}
              >
                <Monitor size={18} />
                {b.name}
              </Button>
            ) : null;
          })}
        </Sheet>
      ) : null}
      {activity ? (
        <Sheet
          title={t("Aktivit\u00E4t im Chat")}
          onClose={() => setActivity(false)}
        >
          {s.live?.runItems.length ? (
            s.live.runItems.map((item) => (
              <div className="activity-item" key={item.id}>
                <Badge
                  tone={
                    item.status === "failed"
                      ? "bad"
                      : item.status === "completed"
                        ? "good"
                        : "neutral"
                  }
                >
                  {statusLabel(item.status)}
                </Badge>
                <strong>{item.title ?? item.kind}</strong>
                <pre>
                  {typeof item.content === "string"
                    ? item.content
                    : JSON.stringify(item.content, null, 2)}
                </pre>
              </div>
            ))
          ) : (
            <p>
              {t("Hier erscheinen Werkzeuge und Arbeitsschritte des Agenten.")}
            </p>
          )}
          {s.live?.subagents.map((sub) => (
            <div className="activity-item" key={sub.id}>
              <strong>{sub.description}</strong>
              <Badge>{statusLabel(sub.status)}</Badge>
              <p>{sub.summary}</p>
            </div>
          ))}
        </Sheet>
      ) : null}
    </section>
  );
}
function MessageSquareSymbol() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
    >
      <path d="M4 4h16v13H9l-5 4V4Z" />
      <path d="M8 8h8M8 12h5" />
    </svg>
  );
}
