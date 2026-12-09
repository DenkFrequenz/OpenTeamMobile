import { useEffect, useRef, useState } from "react";
import { ArrowUp, LoaderCircle, Mic, Pause, Play, Trash2 } from "lucide-react";
import { api } from "./store";
import { friendlyError, fromBase64, isNative, native } from "./platform";
import { t } from "./locale";
import { ErrorBox, IconButton } from "./ui";

type Phase = "starting" | "recording" | "paused" | "sending" | "error";

export function VoiceRecorder({
  onSend,
  onClose,
}: {
  onSend: (text: string) => Promise<void>;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("starting");
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array(20).fill(0));
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const chunks = useRef<Blob[]>([]);
  const audio = useRef<Blob | null>(null);
  const text = useRef<string | null>(null);
  const mounted = useRef(true);
  const busy = useRef(false);
  const stopped = useRef(false);
  const elapsed = useRef(0);
  const started = useRef(0);

  function releaseStream() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    void audioContext.current?.close().catch(() => {});
    audioContext.current = null;
    analyser.current = null;
  }

  useEffect(() => {
    mounted.current = true;
    let interrupted: Promise<{ remove(): Promise<void> }> | undefined;
    if (isNative) {
      interrupted = native.addListener("recordingInterrupted", () => {
        if (!mounted.current || stopped.current) return;
        stopped.current = true;
        setPhase("error");
        setError(
          t(
            "Die Aufnahme wurde durch einen App-Wechsel unterbrochen. Bitte neu aufnehmen.",
          ),
        );
      });
    }
    void (async () => {
      try {
        if (isNative) {
          await native.startRecording();
          if (!mounted.current) {
            await native.stopRecording({ discard: true });
            return;
          }
        } else {
          const media = await navigator.mediaDevices.getUserMedia({
            audio: true,
          });
          if (!mounted.current) {
            media.getTracks().forEach((track) => track.stop());
            return;
          }
          stream.current = media;
          const device = new MediaRecorder(media);
          recorder.current = device;
          device.ondataavailable = (event) => {
            if (event.data.size) chunks.current.push(event.data);
          };
          device.start(250);
          // Metering is optional; recording must also work without Web Audio.
          try {
            const context = new AudioContext();
            audioContext.current = context;
            const meter = context.createAnalyser();
            meter.fftSize = 256;
            context.createMediaStreamSource(media).connect(meter);
            analyser.current = meter;
          } catch {
            /* No meter on this device. */
          }
        }
        started.current = performance.now();
        if (mounted.current) setPhase("recording");
      } catch (e) {
        releaseStream();
        if (mounted.current) {
          setError(friendlyError(e));
          setPhase("error");
        }
      }
    })();
    return () => {
      mounted.current = false;
      void interrupted?.then((handle) => handle.remove());
      if (!stopped.current) {
        stopped.current = true;
        if (isNative)
          void native.stopRecording({ discard: true }).catch(() => {});
        else if (recorder.current?.state !== "inactive")
          recorder.current?.stop();
      }
      releaseStream();
    };
  }, []);

  async function pauseOrResume() {
    if (busy.current || (phase !== "recording" && phase !== "paused")) return;
    busy.current = true;
    setChanging(true);
    const pausing = phase === "recording";
    try {
      if (isNative) {
        if (pausing) await native.pauseRecording();
        else await native.resumeRecording();
      } else if (pausing) recorder.current?.pause();
      else recorder.current?.resume();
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
    let sampling = false;
    let active = true;
    const timer = setInterval(() => {
      setSeconds(
        Math.min(
          300,
          Math.floor(
            (elapsed.current + performance.now() - started.current) / 1000,
          ),
        ),
      );
      if (sampling) return;
      sampling = true;
      void (async () => {
        let level = 0;
        try {
          if (isNative) level = (await native.recordingLevel()).level;
          else if (analyser.current) {
            const data = new Uint8Array(analyser.current.fftSize);
            analyser.current.getByteTimeDomainData(data);
            level = Math.sqrt(
              data.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) /
                data.length,
            );
          }
          if (active)
            setLevels((previous) => [
              ...previous.slice(1),
              Math.min(1, Math.sqrt(Math.max(0, level))),
            ]);
        } catch {
          /* A missing meter must not interrupt the recording. */
        } finally {
          sampling = false;
        }
      })();
    }, 100);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [phase]);

  useEffect(() => {
    // Reaching the limit pauses; only the Send button can send a recording.
    if (seconds >= 300 && phase === "recording") void pauseOrResume();
  }, [seconds, phase]);

  async function send() {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setPhase("sending");
    try {
      if (!audio.current) {
        stopped.current = true;
        if (isNative) {
          const result = await native.stopRecording({ discard: false });
          if (result.base64)
            audio.current = new Blob([fromBase64(result.base64)], {
              type: result.mimeType ?? "audio/mp4",
            });
        } else if (recorder.current && recorder.current.state !== "inactive") {
          const device = recorder.current;
          audio.current = await new Promise<Blob>((resolve, reject) => {
            device.onstop = () =>
              resolve(
                new Blob(chunks.current, {
                  type: device.mimeType || "audio/webm",
                }),
              );
            device.onerror = () =>
              reject(
                new Error(
                  t("Die Aufnahme enthält keinen Ton. Bitte erneut aufnehmen."),
                ),
              );
            device.stop();
          });
        }
        releaseStream();
      }
      if (!audio.current?.size)
        throw new Error(
          t("Die Aufnahme enthält keinen Ton. Bitte erneut aufnehmen."),
        );
      if (!mounted.current) return;
      if (!text.current) {
        text.current = (await api().transcribeAudio(audio.current)).text.trim();
        if (!text.current)
          throw new Error(
            t("Es wurde keine Sprache erkannt. Bitte erneut versuchen."),
          );
      }
      if (!mounted.current) return;
      await onSend(text.current);
      if (mounted.current) onClose();
    } catch (e) {
      releaseStream();
      if (mounted.current) {
        setError(friendlyError(e));
        setPhase("error");
      }
    } finally {
      busy.current = false;
    }
  }

  const status =
    phase === "starting"
      ? t("Mikrofon wird geöffnet …")
      : phase === "sending"
        ? t("Wird gesendet …")
        : phase === "paused"
          ? t("Aufnahme pausiert")
          : phase === "error"
            ? t("Aufnahme beendet")
            : t("Aufnahme läuft");
  return (
    <>
      <ErrorBox error={error} />
      <div
        className="composer voice-composer"
        data-phase={phase}
        aria-label={t("Sprachaufnahme")}
      >
        <IconButton
          label={t("Aufnahme verwerfen")}
          onClick={onClose}
          disabled={phase === "sending" || changing}
        >
          <Trash2 size={21} />
        </IconButton>
        <span className="voice-status" role="status">
          {status}
        </span>
        <div className="voice-wave" aria-hidden="true">
          {levels.map((level, index) => (
            <i key={index} style={{ height: `${4 + level * 24}px` }} />
          ))}
        </div>
        <span className="voice-time">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
        {phase === "recording" || phase === "paused" ? (
          <IconButton
            label={
              phase === "paused"
                ? t("Aufnahme fortsetzen")
                : t("Aufnahme pausieren")
            }
            disabled={changing || (phase === "paused" && seconds >= 300)}
            onClick={() => void pauseOrResume()}
          >
            {phase === "paused" ? <Play size={22} /> : <Pause size={22} />}
          </IconButton>
        ) : phase === "error" && !audio.current ? (
          <IconButton label={t("Zurück zur Eingabe")} onClick={onClose}>
            <Mic size={22} />
          </IconButton>
        ) : null}
        <IconButton
          className="send-button"
          label={
            phase === "error"
              ? t("Aufnahme erneut senden")
              : t("Aufnahme senden")
          }
          disabled={
            changing ||
            phase === "starting" ||
            phase === "sending" ||
            (phase === "error" && !audio.current)
          }
          onClick={() => void send()}
        >
          {phase === "sending" || phase === "starting" ? (
            <LoaderCircle className="spin" size={21} />
          ) : (
            <ArrowUp size={23} strokeWidth={2.25} />
          )}
        </IconButton>
      </div>
    </>
  );
}
