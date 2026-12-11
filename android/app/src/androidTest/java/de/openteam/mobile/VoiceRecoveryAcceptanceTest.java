package de.openteam.mobile;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import androidx.lifecycle.Lifecycle;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.io.File;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

/** Real MediaRecorder, release bridge, Activity backgrounding and recreation. */
@RunWith(AndroidJUnit4.class)
public class VoiceRecoveryAcceptanceTest {
    private final Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private String evaluate(ActivityScenario<MainActivity> app, String expression) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        app.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(expression, value -> { result.set(value); done.countDown(); }));
        assertTrue("Bridge response", done.await(10, TimeUnit.SECONDS));
        return result.get();
    }
    private void waitFor(ActivityScenario<MainActivity> app, String expression) throws Exception {
        long end = SystemClock.elapsedRealtime() + 20000;
        do { if ("true".equals(evaluate(app, expression))) return; SystemClock.sleep(100); } while (SystemClock.elapsedRealtime() < end);
        fail("Timed out: " + expression);
    }
    private ActivityScenario<MainActivity> open() throws Exception {
        InstrumentationRegistry.getInstrumentation().getUiAutomation().grantRuntimePermission(context.getPackageName(), Manifest.permission.RECORD_AUDIO);
        ActivityScenario<MainActivity> app = ActivityScenario.launch(new Intent(context, MainActivity.class));
        waitFor(app, "!!window.Capacitor?.nativePromise");
        return app;
    }
    private void start(ActivityScenario<MainActivity> app, String id) throws Exception {
        evaluate(app, "window.voiceResult=null;window.Capacitor.nativePromise('OpenTeamMobile','startRecording',{id:'"+id+"'}).then(()=>window.voiceResult=true,e=>window.voiceResult=String(e));true");
        waitFor(app, "window.voiceResult===true");
        SystemClock.sleep(1400);
    }
    private JSONObject read(ActivityScenario<MainActivity> app, String id) throws Exception {
        evaluate(app, "window.voiceResult=null;window.Capacitor.nativePromise('OpenTeamMobile','stopRecording',{id:'"+id+"',discard:false}).then(r=>window.voiceResult=r,e=>window.voiceResult={error:String(e)});true");
        waitFor(app, "!!window.voiceResult");
        String encoded = evaluate(app, "JSON.stringify(window.voiceResult)");
        JSONObject value = new JSONObject((String)new org.json.JSONTokener(encoded).nextValue());
        assertFalse(value.toString(), value.has("error"));
        assertTrue(value.getString("base64").length() > 100);
        assertTrue(value.getDouble("seconds") >= 1);
        return value;
    }
    @Test public void appSwitchPreservesCompletedAudioAcrossActivityRecreation() throws Exception {
        String id = UUID.randomUUID().toString();
        try (ActivityScenario<MainActivity> app = open()) {
            start(app, id);
            app.moveToState(Lifecycle.State.CREATED);
            File audio = new File(context.getNoBackupFilesDir(), "voice/"+id+".m4a");
            assertTrue("Backgrounding must retain audio outside cache", audio.isFile() && audio.length()>100);
            app.moveToState(Lifecycle.State.RESUMED);
            JSONObject before = read(app, id);
            app.recreate();
            waitFor(app, "!!window.Capacitor?.nativePromise");
            assertEquals("Recovery must return the original bytes", before.getString("base64"), read(app, id).getString("base64"));
        } finally { VoiceFiles.get(context).discard(id); }
    }
    @Test public void stopAndAppSwitchCanRaceWithoutLosingOrChangingTheAudio() throws Exception {
        String id = UUID.randomUUID().toString();
        try (ActivityScenario<MainActivity> app = open()) {
            start(app, id);
            evaluate(app, "window.Capacitor.nativePromise('OpenTeamMobile','stopRecording',{id:'"+id+"',discard:false});true");
            app.moveToState(Lifecycle.State.CREATED);
            app.moveToState(Lifecycle.State.RESUMED);
            String bytes = read(app, id).getString("base64");
            assertEquals(bytes, read(app, id).getString("base64"));
        } finally { VoiceFiles.get(context).discard(id); }
    }
    @Test public void newRecordingCannotOverwritePendingAudioAndDiscardIsExplicit() throws Exception {
        String first = UUID.randomUUID().toString(), second = UUID.randomUUID().toString();
        try (ActivityScenario<MainActivity> app = open()) {
            start(app, first);
            String bytes = read(app, first).getString("base64");
            start(app, second);
            read(app, second);
            assertEquals(bytes, read(app, first).getString("base64"));
            VoiceFiles.get(context).discard(second);
            assertFalse(new File(context.getNoBackupFilesDir(), "voice/"+second+".m4a").exists());
            assertTrue(new File(context.getNoBackupFilesDir(), "voice/"+first+".m4a").exists());
        } finally { VoiceFiles.get(context).discard(first); VoiceFiles.get(context).discard(second); }
    }
    @Test public void prepareForProcessRestart() throws Exception {
        String id = UUID.randomUUID().toString();
        try (ActivityScenario<MainActivity> app = open()) {
            start(app, id);
            app.moveToState(Lifecycle.State.CREATED);
            JSONObject audio = VoiceFiles.get(context).read(id);
            new Vault(context).write("voice-restart-test", new JSONObject().put("id", id).put("base64", audio.getString("base64")).toString());
        }
    }
    @Test public void recoverAfterProcessRestart() throws Exception {
        String proof = new Vault(context).read("voice-restart-test");
        assertNotNull("The host must run prepare, then force-stop, then recovery", proof);
        JSONObject expected = new JSONObject(proof);
        String id = expected.getString("id");
        try (ActivityScenario<MainActivity> app = open()) {
            assertEquals(expected.getString("base64"), read(app, id).getString("base64"));
        } finally {
            VoiceFiles.get(context).discard(id);
            new Vault(context).remove("voice-restart-test");
        }
    }
}
