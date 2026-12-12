import { useEffect, useState } from "react";
import { LoaderCircle, Pause, Play, Square, Volume2 } from "lucide-react";
import { t, locale } from "./locale";
import { isNative } from "./platform";
import { Button, ErrorBox, Field, IconButton, SettingsPage, useAction } from "./ui";
import { readingText } from "./read-aloud-text";
import { openReadingSettings, pauseReading, readingPreferences, readingVoices, resumeReading, saveReadingPreferences, startReading, stopReading, useReading, type ReadingPreferences, type ReadingVoice } from "./read-aloud";

export function ReadAloudActions({ messageId, text }: { messageId: string; text: string }) {
  const reading = useReading(), a = useAction();
  const current = reading.key === messageId;
  const active = current && ["loading", "playing", "paused"].includes(reading.state);
  useEffect(() => () => { void stopReading(messageId); }, [messageId]);
  if (!readingText(text)) return null;
  return <>
    <IconButton label={t(active ? reading.state === "paused" ? "Vorlesen fortsetzen" : "Vorlesen pausieren" : "Nachricht vorlesen")}
      className={active ? "reading-active" : ""}
      onClick={() => void a.run(() => active ? reading.state === "paused" ? resumeReading() : pauseReading() : startReading(messageId, text))}>
      {active ? reading.state === "paused" ? <Play size={16}/> : reading.state === "loading" ? <LoaderCircle size={16} className="spin"/> : <Pause size={16}/> : <Volume2 size={16}/>}
    </IconButton>
    {active ? <IconButton label={t("Vorlesen beenden")} onClick={() => void a.run(() => stopReading(messageId))}><Square size={16}/></IconButton> : null}
    {(current && reading.error) || a.error ? <span className="reading-error" role="alert">{t((current && reading.error) || a.error || "")}</span> : null}
  </>;
}

const previewId = "reading-voice-preview";
function voiceLabel(voice: ReadingVoice, index: number) {
  let name = voice.language;
  try { name = new Intl.DisplayNames([locale()], { type: "language" }).of(voice.language) ?? name; } catch { /* Keep the language tag. */ }
  return `${name} · ${t("Stimme")} ${index + 1}${voice.online ? " · Online" : ""}`;
}
export function ReadAloudSettings({ onClose }: { onClose: () => void }) {
  const [prefs, setPrefs] = useState<ReadingPreferences>({ voice: "", rate: .95 });
  const [voices, setVoices] = useState<ReadingVoice[]>([]), [loaded, setLoaded] = useState(false);
  const a = useAction(), reading = useReading();
  useEffect(() => {
    let canceled = false;
    void a.run(async () => {
      const [settings, available] = await Promise.all([readingPreferences(), readingVoices()]);
      if (!canceled) { setPrefs(settings); setVoices(available); setLoaded(true); }
    });
    const refresh = () => void readingVoices().then(v => { if (!canceled) setVoices(v); }).catch(() => {});
    window.speechSynthesis?.addEventListener("voiceschanged", refresh);
    window.addEventListener("focus", refresh);
    return () => { canceled = true; window.speechSynthesis?.removeEventListener("voiceschanged", refresh); window.removeEventListener("focus", refresh); void stopReading(previewId); };
  }, []);
  function change(next: ReadingPreferences) {
    void a.run(async () => { await stopReading(previewId); await saveReadingPreferences(next); setPrefs(next); });
  }
  return <SettingsPage title={t("Vorlesen")} onClose={onClose} help={{ label: t("Hilfe"), content: <>
    <p>{t("Tippe an einer Nachricht auf den Lautsprecher. Du kannst die Wiedergabe pausieren, fortsetzen und beenden. Beim Verlassen des Chats oder Wechseln der App wird sie angehalten.")}</p>
    <p>{t("Automatisch wird eine hochwertige installierte Stimme in der App-Sprache gewählt. Online-Stimmen benötigen eine Verbindung zum Sprachanbieter. Nachrichtentexte werden nicht umgeschrieben und nicht an die Agenten gesendet.")}</p>
  </> }}>
    <Field label={t("Stimme")}><select value={prefs.voice} disabled={a.busy} onChange={e => change({ ...prefs, voice: e.target.value })}>
      <option value="">{t("Automatisch")}</option>
      {voices.map((v, index) => <option key={v.id} value={v.id}>{voiceLabel(v, index)}</option>)}
    </select></Field>
    <Field label={t("Sprechtempo")}><select value={prefs.rate} disabled={a.busy} onChange={e => change({ ...prefs, rate: +e.target.value })}>
      {[.75, .85, .95, 1, 1.15, 1.35].map(rate => <option value={rate} key={rate}>{rate.toLocaleString()} ×</option>)}
    </select></Field>
    <div className="actions">
      <Button disabled={!loaded || a.busy} onClick={() => void startReading(previewId, t("Hallo! So klingt deine Vorlesestimme. Du kannst dir Nachrichten in Ruhe anhören und die Wiedergabe jederzeit pausieren."), prefs)}><Volume2 size={18}/>{t("Stimme anhören")}</Button>
      {reading.key === previewId && ["playing", "loading", "paused"].includes(reading.state) ? <Button variant="secondary" onClick={() => void a.run(() => stopReading(previewId))}>{t("Beenden")}</Button> : null}
    </div>
    <ErrorBox error={a.error || (reading.key === previewId ? reading.error : "")}/>
    {isNative ? <Button variant="ghost" onClick={() => void a.run(openReadingSettings)}>{t("Android Stimmen verwalten")}</Button> : null}
  </SettingsPage>;
}
