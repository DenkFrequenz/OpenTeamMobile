package de.openteam.mobile;

import android.content.Context;
import android.media.MediaMetadataRetriever;
import android.media.MediaRecorder;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.JSObject;
import java.io.*;

/** Recordings outlive Activities and are removed only by discard or delivery acknowledgement. */
final class VoiceFiles {
    private static VoiceFiles instance;
    static synchronized VoiceFiles get(Context context) {
        if (instance == null) instance = new VoiceFiles(context.getApplicationContext());
        return instance;
    }
    private final Context context;
    private final File directory;
    private MediaRecorder recorder;
    private String activeId;
    private VoiceFiles(Context context) {
        this.context = context;
        directory = new File(context.getNoBackupFilesDir(), "voice");
        directory.mkdirs();
    }
    private File file(String id) throws IOException {
        if (id == null || !id.matches("[a-fA-F0-9-]{36}")) throw new IOException("Invalid recording identifier");
        return new File(directory, id + ".m4a");
    }
    synchronized boolean isActive(String id) { return recorder != null && id != null && id.equals(activeId); }
    synchronized void start(String id, Runnable saved) throws Exception {
        File target = file(id);
        if (isActive(id)) return;
        if (recorder != null) finish(activeId);
        if (target.exists()) throw new IOException("A saved recording already exists");
        activeId = id;
        try {
            recorder = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(context) : new MediaRecorder();
            recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            recorder.setAudioSamplingRate(44100);
            recorder.setAudioEncodingBitRate(96000);
            recorder.setOutputFile(target.getAbsolutePath());
            recorder.setMaxDuration(305000);
            recorder.setOnInfoListener((device, what, extra) -> {
                if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) {
                    // Android may already have stopped. Either way, retain the file.
                    try { finish(id); } catch (Exception ignored) { }
                    saved.run();
                }
            });
            recorder.prepare();
            recorder.start();
        } catch (Exception e) {
            if (recorder != null) recorder.release();
            recorder = null;
            activeId = null;
            throw e;
        }
    }
    synchronized void finish(String id) throws Exception {
        if (!isActive(id)) return;
        try { recorder.stop(); }
        finally { recorder.release(); recorder = null; activeId = null; }
        // Make completed bytes durable before returning across the bridge.
        try (FileOutputStream stream = new FileOutputStream(file(id), true)) { stream.getFD().sync(); }
    }
    synchronized void pause(String id) throws Exception {
        if (!isActive(id)) throw new IOException("Aufnahme beendet");
        recorder.pause();
    }
    synchronized void resume(String id) throws Exception {
        if (!isActive(id)) throw new IOException("Aufnahme beendet");
        recorder.resume();
    }
    synchronized double level(String id) {
        return isActive(id) ? Math.min(1.0, recorder.getMaxAmplitude() / 32768.0) : 0;
    }
    synchronized JSObject read(String id) throws Exception {
        finish(id);
        File target = file(id);
        if (!target.isFile() || target.length() == 0) throw new IOException("Die Aufnahme enthält keinen Ton. Bitte erneut aufnehmen.");
        long duration;
        try (MediaMetadataRetriever metadata = new MediaMetadataRetriever()) {
            metadata.setDataSource(target.getAbsolutePath());
            duration = Long.parseLong(metadata.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
        }
        JSObject result = new JSObject();
        result.put("base64", Base64.encodeToString(Net.read(new FileInputStream(target), Net.MAX_BYTES), Base64.NO_WRAP));
        result.put("mimeType", "audio/mp4");
        result.put("seconds", duration / 1000.0);
        return result;
    }
    synchronized void discard(String id) throws Exception {
        try { finish(id); } finally {
            File target = file(id);
            if (target.exists() && !target.delete()) throw new IOException("Recording could not be removed");
        }
    }
}
