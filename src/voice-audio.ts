import { fromBase64, isNative, native } from "./platform";

export type SavedAudio = { blob: Blob; seconds: number };
type Capture = {
  id: string;
  recorder: MediaRecorder;
  stream: MediaStream;
  context?: AudioContext;
  analyser?: AnalyserNode;
  chunks: Blob[];
  elapsed: number;
  started: number;
  writes: Promise<void>;
  stopped: Promise<SavedAudio>;
};
let capture: Capture | undefined;
const savedListeners = new Set<(id: string) => void>();
let database: Promise<IDBDatabase> | undefined;
function db() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("openteam-voice", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("audio");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function stored(id: string, value?: SavedAudio | null): Promise<SavedAudio | undefined> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction("audio", value === undefined ? "readonly" : "readwrite");
    const store = tx.objectStore("audio");
    const request = value === undefined ? store.get(id) : value === null ? store.delete(id) : store.put(value, id);
    tx.oncomplete = () => resolve(request.result as SavedAudio | undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Audio storage was interrupted"));
  });
}
const duration = (c: Capture) => (c.elapsed + (c.recorder.state === "recording" ? performance.now() - c.started : 0)) / 1000;
function release(c: Capture) {
  c.stream.getTracks().forEach(track => track.stop());
  void c.context?.close().catch(() => {});
}
export async function startVoiceAudio(id: string) {
  if (isNative) return native.startRecording({ id });
  if (capture) await finishVoiceAudio(capture.id);
  // Open durable storage before requesting microphone access.
  await db();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  try {
    const recorder = new MediaRecorder(stream);
    let resolve!: (audio: SavedAudio) => void, reject!: (error: unknown) => void;
    const stopped = new Promise<SavedAudio>((yes, no) => { resolve = yes; reject = no; });
    void stopped.catch(() => {});
    const c: Capture = { id, recorder, stream, chunks: [], elapsed: 0, started: performance.now(), writes: Promise.resolve(), stopped };
    capture = c;
    const snapshot = (): SavedAudio => ({ blob: new Blob(c.chunks, { type: recorder.mimeType || "audio/webm" }), seconds: duration(c) });
    recorder.ondataavailable = event => {
      if (!event.data.size) return;
      c.chunks.push(event.data);
      const audio = snapshot();
      c.writes = c.writes.catch(() => {}).then(async () => { await stored(id, audio); });
      void c.writes.catch(() => {});
    };
    recorder.onstop = () => {
      release(c);
      const audio = snapshot();
      void c.writes.catch(() => {}).then(async () => {
        if (!audio.blob.size) throw new Error("Die Aufnahme enthält keinen Ton. Bitte erneut aufnehmen.");
        await stored(id, audio);
        if (capture === c) capture = undefined;
        resolve(audio);
        savedListeners.forEach(listener => listener(id));
      }).catch(reject);
    };
    recorder.onerror = () => {
      // The stop event still saves any usable chunks; never clear earlier checkpoints.
      release(c);
      if (recorder.state !== "inactive") recorder.stop();
    };
    recorder.start(250);
    try {
      c.context = new AudioContext();
      c.analyser = c.context.createAnalyser();
      c.analyser.fftSize = 256;
      c.context.createMediaStreamSource(stream).connect(c.analyser);
    } catch { /* Metering is optional. */ }
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    throw error;
  }
}
export async function finishVoiceAudio(id: string): Promise<SavedAudio> {
  if (isNative) {
    const result = await native.stopRecording({ id, discard: false });
    if (!result.base64) throw new Error("Die Aufnahme enthält keinen Ton. Bitte erneut aufnehmen.");
    return { blob: new Blob([fromBase64(result.base64)], { type: result.mimeType ?? "audio/mp4" }), seconds: result.seconds ?? 0 };
  }
  const c = capture;
  if (c?.id === id) {
    if (c.recorder.state !== "inactive") {
      if (c.recorder.state === "recording") c.elapsed += performance.now() - c.started;
      c.recorder.stop();
    }
    return c.stopped;
  }
  const audio = await stored(id);
  if (!audio?.blob.size) throw new Error("Die Aufnahme enthält keinen Ton. Bitte erneut aufnehmen.");
  return audio;
}
export async function discardVoiceAudio(id: string) {
  if (isNative) { await native.stopRecording({ id, discard: true }); return; }
  if (capture?.id === id) await finishVoiceAudio(id).catch(() => {});
  await stored(id, null);
}
export async function pauseVoiceAudio(pausing: boolean) {
  if (isNative) return pausing ? native.pauseRecording() : native.resumeRecording();
  const c = capture;
  if (!c) throw new Error("Aufnahme beendet");
  if (pausing) { c.elapsed += performance.now() - c.started; c.recorder.pause(); }
  else { c.started = performance.now(); c.recorder.resume(); }
}
export async function voiceLevel() {
  if (isNative) return (await native.recordingLevel()).level;
  if (!capture?.analyser) return 0;
  const data = new Uint8Array(capture.analyser.fftSize);
  capture.analyser.getByteTimeDomainData(data);
  return Math.sqrt(data.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / data.length);
}
export function onVoiceSaved(listener: (id: string) => void) {
  savedListeners.add(listener);
  const handle = isNative ? native.addListener("recordingSaved", data => { if (data.id) listener(data.id); }) : undefined;
  return () => { savedListeners.delete(listener); void handle?.then(value => value.remove()); };
}
if (!isNative) {
  const preserve = () => { if (capture) void finishVoiceAudio(capture.id).catch(() => {}); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") preserve(); });
  window.addEventListener("pagehide", preserve);
}
