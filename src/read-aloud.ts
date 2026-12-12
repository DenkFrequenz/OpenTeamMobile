import { useSyncExternalStore } from "react";
import { registerPlugin } from "@capacitor/core";
import { isNative, secureRead, secureWrite } from "./platform";
import { locale } from "./locale";
import { readingText, speechChunks } from "./read-aloud-text";

export type ReadingState = "idle" | "loading" | "playing" | "paused" | "error";
export type ReadingVoice = { id: string; name: string; language: string; quality: number; online: boolean };
export type ReadingPreferences = { voice: string; rate: number };
type Update = { id: string; state: ReadingState; error?: string; part?: number; parts?: number };
interface SpeechBridge {
  voices(options: { locale: string }): Promise<{ voices: ReadingVoice[] }>;
  play(options: { id: string; chunks: string[]; locale: string; voice: string; rate: number }): Promise<void>;
  pause(): Promise<void>; resume(): Promise<void>; stop(): Promise<void>;
  status(): Promise<Update>; settings(): Promise<void>;
  addListener(name: "state", listener: (event: Update) => void): Promise<unknown>;
}
const bridge = registerPlugin<SpeechBridge>("ReadAloud");
let state: Update & { key: string } = { id: "", key: "", state: "idle" };
const listeners = new Set<() => void>();
const publish = (next: typeof state) => { state = next; listeners.forEach(fn => fn()); };
let operation = 0, pauseRequested = false, attached: Promise<unknown> | undefined;
const language = () => locale().startsWith("de") ? "de-DE" : "en-US";
const update = (event: Update) => {
  if (event.id !== state.id) return;
  if (pauseRequested && ["loading", "playing"].includes(event.state)) return;
  publish({ ...state, ...event });
};
function attach() {
  return attached ??= bridge.addListener("state", update).catch(error => { attached = undefined; throw error; });
}
export function useReading() { return useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => state); }
export function readingSnapshot() { return state; }
export async function readingPreferences(): Promise<ReadingPreferences> {
  const saved = await secureRead<Partial<ReadingPreferences>>("reading-preferences");
  return { voice: typeof saved?.voice === "string" ? saved.voice : "", rate: typeof saved?.rate === "number" && saved.rate >= .75 && saved.rate <= 1.35 ? saved.rate : .95 };
}
export async function saveReadingPreferences(value: ReadingPreferences) {
  await secureWrite("reading-preferences", value);
}
export async function readingVoices(): Promise<ReadingVoice[]> {
  if (isNative) return (await bridge.voices({ locale: language() })).voices;
  if (!window.speechSynthesis) return [];
  return speechSynthesis.getVoices().map(v => ({ id: v.voiceURI, name: v.name, language: v.lang, online: !v.localService, quality: 300 }));
}
let browserParts: string[] = [], browserIndex = 0, browserActive = false;
let browserVoice: SpeechSynthesisVoice | undefined, browserRate = .95;
function browserNext(ticket: number) {
  if (ticket !== operation) return;
  if (pauseRequested) return;
  if (browserIndex >= browserParts.length) { publish({ ...state, state: "idle" }); return; }
  const utterance = new SpeechSynthesisUtterance(browserParts[browserIndex]);
  utterance.lang = language(); utterance.rate = browserRate; if (browserVoice) utterance.voice = browserVoice;
  browserActive = true;
  utterance.onstart = () => { if (ticket === operation && !pauseRequested) publish({ ...state, state: "playing" }); };
  utterance.onend = () => { if (ticket !== operation) return; browserActive = false; browserIndex++; if (state.state !== "paused") browserNext(ticket); };
  utterance.onerror = () => { if (ticket === operation) publish({ ...state, state: "error", error: "Die Sprachausgabe wurde unterbrochen. Bitte erneut starten." }); };
  speechSynthesis.speak(utterance);
}
export async function startReading(key: string, markdown: string, preferences?: ReadingPreferences) {
  const ticket = ++operation, id = crypto.randomUUID();
  pauseRequested = false;
  publish({ id, key, state: "loading" });
  try {
    if (isNative) { await attach(); if (ticket !== operation) return; await bridge.stop(); }
    else { window.speechSynthesis?.cancel(); browserActive = false; }
    const text = readingText(markdown);
    if (!text) throw new Error("Kein lesbarer Nachrichtentext.");
    const chunks = speechChunks(text);
    if (chunks.length > 500) throw new Error("Diese Nachricht ist zu lang zum Vorlesen.");
    const prefs = preferences ?? await readingPreferences();
    if (ticket !== operation) return;
    if (isNative) { await bridge.play({ id, chunks, locale: language(), ...prefs }); if (ticket === operation && pauseRequested) await bridge.pause(); }
    else {
      if (!window.speechSynthesis) throw new Error("Keine Sprachausgabe verfügbar.");
      browserParts = chunks; browserIndex = 0; browserRate = prefs.rate;
      browserVoice = speechSynthesis.getVoices().find(v => v.voiceURI === prefs.voice)
        ?? speechSynthesis.getVoices().find(v => v.lang.startsWith(language().slice(0, 2)));
      browserNext(ticket);
    }
  } catch (error) {
    if (ticket === operation) publish({ ...state, state: "error", error: error instanceof Error ? error.message : String(error) });
  }
}
export async function pauseReading() {
  pauseRequested = true;
  publish({ ...state, state: "paused" });
  if (isNative) await bridge.pause();
  else { speechSynthesis.pause(); publish({ ...state, state: "paused" }); }
}
export async function resumeReading() {
  pauseRequested = false;
  if (isNative) await bridge.resume();
  else { publish({ ...state, state: "playing" }); if (browserActive) speechSynthesis.resume(); else browserNext(operation); }
}
export async function stopReading(key?: string) {
  if (key && key !== state.key) return;
  pauseRequested = false;
  ++operation; publish({ id: "", key: "", state: "idle" });
  if (isNative) await bridge.stop(); else window.speechSynthesis?.cancel();
}
export const openReadingSettings = () => bridge.settings();
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (isNative && !document.hidden && state.state !== "idle") void bridge.status().then(update).catch(() => {});
});
