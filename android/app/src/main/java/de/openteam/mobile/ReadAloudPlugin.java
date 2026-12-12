package de.openteam.mobile;

import android.content.*;
import android.media.*;
import android.os.*;
import android.speech.tts.*;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.*;

/** Local speech synthesis followed by seekable playback, so pause never loses a sentence. */
@CapacitorPlugin(name = "ReadAloud")
public class ReadAloudPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Runnable> waiting = new ArrayList<>();
    private final Map<String, File> synthesis = new HashMap<>();
    private TextToSpeech engine;
    private boolean ready, initializing, paused, prepared;
    private MediaPlayer player;
    private AudioFocusRequest focus;
    private long revision;
    private String id = "", state = "idle", error = "", utterance = "";
    private List<String> chunks = Collections.emptyList();
    private int index;
    private File playingFile;

    @Override public void load() {
        File[] stale = getContext().getCacheDir().listFiles((dir, name) -> name.startsWith("read-aloud-") && name.endsWith(".wav"));
        if (stale != null) for (File file : stale) file.delete();
    }

    private JSObject snapshot() {
        int position = 0;
        try { if (prepared && player != null) position = player.getCurrentPosition(); } catch (IllegalStateException ignored) { }
        return new JSObject().put("id", id).put("state", state).put("error", error).put("positionMs", position)
            .put("part", index).put("parts", chunks.size());
    }
    private void emit(String value) { state = value; notifyListeners("state", snapshot()); }
    private void withEngine(PluginCall call, Runnable action) {
        if (ready) { action.run(); return; }
        waiting.add(() -> { if (ready) action.run(); else call.reject("Keine Sprachausgabe verfügbar. Bitte eine Stimme in den Android Spracheinstellungen installieren."); });
        if (initializing) return;
        initializing = true;
        engine = new TextToSpeech(getContext(), result -> main.post(() -> {
            if (!initializing) return;
            ready = result == TextToSpeech.SUCCESS;
            finishInit();
        }));
        main.postDelayed(() -> { if (initializing) finishInit(); }, 15000);
    }
    private void finishInit() {
        initializing = false;
        if (ready) engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String key) { }
            @Override public void onDone(String key) { main.post(() -> synthesized(key, false)); }
            @Override public void onError(String key) { main.post(() -> synthesized(key, true)); }
            @Override public void onError(String key, int code) { onError(key); }
        });
        else { if (engine != null) engine.shutdown(); engine = null; }
        List<Runnable> callbacks = new ArrayList<>(waiting); waiting.clear();
        for (Runnable action : callbacks) action.run();
    }
    private List<Voice> voices() {
        Set<Voice> all = engine.getVoices();
        List<Voice> result = new ArrayList<>();
        if (all != null) for (Voice v : all)
            if (!v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) result.add(v);
        return result;
    }
    private int score(Voice v, Locale language) {
        return (v.getLocale().getLanguage().equals(language.getLanguage()) ? 100000 : 0)
            + (!v.isNetworkConnectionRequired() ? 10000 : 0)
            + v.getQuality() * 10
            + (v.getLocale().getCountry().equals(language.getCountry()) ? 500 : 0)
            - v.getLatency();
    }
    @PluginMethod public void voices(PluginCall call) {
        main.post(() -> withEngine(call, () -> {
            Locale language = Locale.forLanguageTag(call.getString("locale", "de-DE"));
            List<Voice> list = voices(); list.sort(Comparator.comparingInt((Voice v) -> score(v, language)).reversed().thenComparing(Voice::getName));
            JSArray result = new JSArray();
            for (Voice v : list) result.put(new JSObject().put("id", v.getName()).put("language", v.getLocale().toLanguageTag())
                .put("name", v.getName()).put("quality", v.getQuality()).put("online", v.isNetworkConnectionRequired()));
            call.resolve(new JSObject().put("voices", result));
        }));
    }
    @PluginMethod public void play(PluginCall call) {
        main.post(() -> {
            clear(); final long request = ++revision;
            withEngine(call, () -> {
                if (request != revision) { call.reject("Abgebrochen"); return; }
                try {
                    JSArray values = call.getArray("chunks");
                    if (values == null || values.length() == 0 || values.length() > 500) throw new IllegalArgumentException("Kein lesbarer Nachrichtentext.");
                    List<String> text = new ArrayList<>();
                    for (int i = 0; i < values.length(); i++) {
                        String value = values.getString(i);
                        if (value.isBlank() || value.length() > TextToSpeech.getMaxSpeechInputLength()) throw new IllegalArgumentException("Ein Textabschnitt ist zu lang.");
                        text.add(value);
                    }
                    Locale language = Locale.forLanguageTag(call.getString("locale", "de-DE"));
                    String preferred = call.getString("voice", "");
                    List<Voice> list = voices();
                    Voice voice = list.stream().filter(v -> v.getName().equals(preferred)).findFirst().orElse(null);
                    if (voice == null) voice = list.stream().filter(v -> v.getLocale().getLanguage().equals(language.getLanguage()))
                        .max(Comparator.comparingInt(v -> score(v, language))).orElse(null);
                    if (voice == null || engine.setVoice(voice) != TextToSpeech.SUCCESS)
                        throw new IllegalArgumentException("Keine passende Stimme installiert. Bitte die Android Spracheinstellungen öffnen.");
                    double rate = call.getDouble("rate", 0.95);
                    if (!Double.isFinite(rate) || rate < 0.75 || rate > 1.35) throw new IllegalArgumentException("Ungültiges Sprechtempo.");
                    engine.setSpeechRate((float) rate);
                    id = call.getString("id", UUID.randomUUID().toString()); chunks = text; index = 0; paused = !MainActivity.foreground; error = "";
                    next(); call.resolve();
                } catch (Exception e) { clear(); call.reject(e.getMessage()); }
            });
        });
    }
    private void next() {
        releasePlayer();
        if (index >= chunks.size()) { clear(); emit("idle"); return; }
        utterance = revision + ":" + index;
        File file = new File(getContext().getCacheDir(), "read-aloud-" + UUID.randomUUID() + ".wav");
        synthesis.put(utterance, file);
        emit(paused ? "paused" : "loading");
        if (engine.synthesizeToFile(chunks.get(index), new Bundle(), file, utterance) != TextToSpeech.SUCCESS) {
            synthesized(utterance, true); return;
        }
        final String key = utterance;
        main.postDelayed(() -> { if (key.equals(utterance) && synthesis.containsKey(key)) fail("Die Stimme antwortet nicht. Bitte erneut versuchen oder eine andere Stimme wählen."); }, 60000);
    }
    private void synthesized(String key, boolean failed) {
        File file = synthesis.remove(key);
        if (file == null) return;
        if (!key.equals(utterance)) { file.delete(); return; }
        if (failed || file.length() == 0) { file.delete(); fail("Die Nachricht konnte nicht vorgelesen werden. Bitte eine andere Stimme wählen."); return; }
        try {
            playingFile = file; player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            player.setDataSource(file.getAbsolutePath());
            player.setOnPreparedListener(p -> { if (p == player) { prepared = true; if (paused) emit("paused"); else startPlayer(); } });
            player.setOnCompletionListener(p -> { if (p == player) { index++; next(); } });
            player.setOnErrorListener((p, what, extra) -> { if (p == player) fail("Die Sprachausgabe wurde unterbrochen. Bitte erneut starten."); return true; });
            player.prepareAsync();
        } catch (Exception e) { fail("Die Sprachausgabe konnte nicht gestartet werden."); }
    }
    private void startPlayer() {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (focus == null) {
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setWillPauseWhenDucked(true).setOnAudioFocusChangeListener(change -> { if (change < 0) main.post(this::pauseInternal); }, main).build();
        }
        if (audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { pauseInternal(); return; }
        try { player.start(); paused = false; emit("playing"); }
        catch (IllegalStateException e) { fail("Die Sprachausgabe konnte nicht fortgesetzt werden."); }
    }
    private void pauseInternal() {
        if (chunks.isEmpty()) return;
        paused = true;
        try { if (player != null && player.isPlaying()) player.pause(); } catch (IllegalStateException ignored) { }
        emit("paused");
        abandonFocus();
    }
    private void abandonFocus() {
        if (focus != null) { ((AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE)).abandonAudioFocusRequest(focus); focus = null; }
    }
    private void releasePlayer() {
        prepared = false;
        if (player != null) { player.release(); player = null; }
        if (playingFile != null) { playingFile.delete(); playingFile = null; }
    }
    private void clear() {
        revision++; utterance = "";
        if (engine != null && ready) engine.stop();
        releasePlayer(); abandonFocus();
        for (File file : synthesis.values()) { file.delete(); main.postDelayed(file::delete, 2000); }
        synthesis.clear(); chunks = Collections.emptyList(); index = 0; paused = false;
    }
    private void fail(String message) { clear(); error = message; emit("error"); }
    @PluginMethod public void pause(PluginCall call) { main.post(() -> { pauseInternal(); call.resolve(); }); }
    @PluginMethod public void resume(PluginCall call) {
        main.post(() -> { paused = false; if (!chunks.isEmpty()) { if (player != null && prepared) startPlayer(); else emit("loading"); } call.resolve(); });
    }
    @PluginMethod public void stop(PluginCall call) { main.post(() -> { clear(); error = ""; emit("idle"); call.resolve(); }); }
    @PluginMethod public void status(PluginCall call) { main.post(() -> call.resolve(snapshot())); }
    @PluginMethod public void settings(PluginCall call) {
        main.post(() -> { try { getActivity().startActivity(new Intent("com.android.settings.TTS_SETTINGS")); call.resolve(); }
            catch (ActivityNotFoundException e) { call.reject("Die Android Spracheinstellungen sind nicht verfügbar."); } });
    }
    @Override protected void handleOnPause() { main.post(this::pauseInternal); }
    @Override protected void handleOnDestroy() { main.post(() -> { clear(); ready = false; initializing = false; waiting.clear(); if (engine != null) engine.shutdown(); engine = null; }); }
}
