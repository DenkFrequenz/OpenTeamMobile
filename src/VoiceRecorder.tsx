import { stopReading } from "./read-aloud";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, LoaderCircle, Pause, Play, Trash2 } from "lucide-react";
import { createVoiceDraft, discardVoiceDraft, enqueueVoice } from "./store";
import type { VoiceDraft } from "./model";
import { friendlyError } from "./platform";
import { finishVoiceAudio, onVoiceSaved, pauseVoiceAudio, startVoiceAudio, voiceLevel } from "./voice-audio";
import { t } from "./locale";
import { ErrorBox, IconButton } from "./ui";

type Phase = "starting" | "recording" | "paused" | "saved" | "sending" | "error";
export function VoiceRecorder({ channelId, existing, replyTo, onClose }: {
  channelId: string;
  existing?: VoiceDraft;
  replyTo?: string;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("starting");
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array(20).fill(0));
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const draft = useRef(existing);
  const mounted = useRef(true);
  const busy = useRef(false);
  const discarded = useRef(false);
  const elapsed = useRef(0);
  const started = useRef(0);

  useEffect(() => {
    mounted.current = true;
    async function recover(id: string) {
      try {
        const audio = await finishVoiceAudio(id);
        if (mounted.current && !busy.current) {
          setSeconds(Math.floor(audio.seconds));
          setPhase("saved");
        }
      } catch (e) {
        if (mounted.current && !busy.current) { setError(friendlyError(e)); setPhase("error"); }
      }
    }
    const remove = onVoiceSaved(id => {
      if (draft.current?.id === id && !discarded.current) void recover(id);
    });
    void (async () => {
      try {
        if (draft.current) { await recover(draft.current.id); return; }
        const entry = await createVoiceDraft(channelId, replyTo);
        draft.current = entry;
        if (!mounted.current) return;
        await stopReading();
        await startVoiceAudio(entry.id);
        if (!mounted.current) { await finishVoiceAudio(entry.id); return; }
        started.current = performance.now();
        setPhase("recording");
      } catch (e) {
        if (mounted.current) { setError(friendlyError(e)); setPhase("error"); }
      }
    })();
    return () => {
      mounted.current = false;
      remove();
      if (draft.current && !discarded.current) void finishVoiceAudio(draft.current.id).catch(() => {});
    };
  }, []);
  async function pauseOrResume() {
    if (busy.current || (phase !== "recording" && phase !== "paused")) return;
    busy.current = true;
    setChanging(true);
    const pausing = phase === "recording";
    try {
      await pauseVoiceAudio(pausing);
      if (!mounted.current) return;
      if (pausing) elapsed.current += performance.now() - started.current;
      else started.current = performance.now();
      setPhase(pausing ? "paused" : "recording");
    } catch (e) {
      if (mounted.current) setError(friendlyError(e));
    } finally {
      busy.current = false;
      if (mounted.current) setChanging(false);
    }
  }
  useEffect(() => {
    if (phase !== "recording") return;
    let active = true, sampling = false;
    const timer = setInterval(() => {
      setSeconds(Math.min(300, Math.floor((elapsed.current + performance.now() - started.current) / 1000)));
      if (sampling) return;
      sampling = true;
      void voiceLevel().then(level => {
        if (active) setLevels(previous => [...previous.slice(1), Math.min(1, Math.sqrt(Math.max(0, level)))]);
      }).catch(() => {}).finally(() => { sampling = false; });
    }, 100);
    return () => { active = false; clearInterval(timer); };
  }, [phase]);
  useEffect(() => {
    if (seconds >= 300 && phase === "recording") void pauseOrResume();
  }, [seconds, phase]);
  async function send() {
    if (busy.current || !draft.current) return;
    busy.current = true;
    setError(null);
    setPhase("sending");
    try {
      await enqueueVoice(draft.current);
      if (mounted.current) onClose();
    } catch (e) {
      if (mounted.current) { setError(friendlyError(e)); setPhase("error"); }
    } finally { busy.current = false; }
  }
  async function discard() {
    if (busy.current) return;
    busy.current = true;
    setChanging(true);
    try {
      if (draft.current) await discardVoiceDraft(draft.current);
      discarded.current = true;
      if (mounted.current) onClose();
    } catch (e) {
      if (mounted.current) setError(friendlyError(e));
    } finally { busy.current = false; if (mounted.current) setChanging(false); }
  }
  const status = phase === "starting" ? t("Mikrofon wird geöffnet …")
    : phase === "sending" ? t("Wird gespeichert …")
    : phase === "paused" ? t("Aufnahme pausiert")
    : phase === "saved" ? t("Aufnahme gespeichert")
    : phase === "error" ? t("Aufnahme prüfen") : t("Aufnahme läuft");
  return <>
    <ErrorBox error={error} />
    <div className="composer voice-composer" data-phase={phase} aria-label={t("Sprachaufnahme")}>
      <IconButton label={t("Aufnahme verwerfen")} onClick={() => void discard()} disabled={phase === "starting" || phase === "sending" || changing}>
        <Trash2 size={21} />
      </IconButton>
      <span className="voice-status" role="status">{status}</span>
      <div className="voice-wave" aria-hidden="true">{levels.map((level, index) => <i key={index} style={{ height: `${4 + level * 24}px` }} />)}</div>
      <span className="voice-time">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
      {phase === "recording" || phase === "paused" ? <IconButton
        label={phase === "paused" ? t("Aufnahme fortsetzen") : t("Aufnahme pausieren")}
        disabled={changing || (phase === "paused" && seconds >= 300)} onClick={() => void pauseOrResume()}>
        {phase === "paused" ? <Play size={22} /> : <Pause size={22} />}
      </IconButton> : null}
      <IconButton className="send-button" label={phase === "error" ? t("Aufnahme erneut senden") : t("Aufnahme senden")}
        disabled={changing || phase === "starting" || phase === "sending" || !draft.current} onClick={() => void send()}>
        {phase === "sending" || phase === "starting" ? <LoaderCircle className="spin" size={21} /> : <ArrowUp size={23} strokeWidth={2.25} />}
      </IconButton>
    </div>
  </>;
}
