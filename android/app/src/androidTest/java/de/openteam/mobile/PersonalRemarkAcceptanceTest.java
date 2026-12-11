package de.openteam.mobile;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

/** Run against tests/fixture-server.mjs through adb reverse tcp:19889 tcp:19889.
 * Run the two methods separately with am force-stop between them. Uses the signed release app.
 */
@RunWith(AndroidJUnit4.class)
public class PersonalRemarkAcceptanceTest {
    private static final String NOTE = "Nur lokal im Android Test";
    private final Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private final Vault vault = new Vault(context);

    private String cacheKey() throws Exception {
        byte[] bytes = MessageDigest.getInstance("SHA-256").digest(
            "http://127.0.0.1:19889\nfixture-owner".getBytes(StandardCharsets.UTF_8));
        StringBuilder key = new StringBuilder("cache-");
        for (byte b : bytes) key.append(String.format("%02x", b & 255));
        return key.toString();
    }
    private String js(ActivityScenario<MainActivity> app, String expression) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        app.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(expression,
            value -> { result.set(value); done.countDown(); }));
        assertTrue("WebView evaluation", done.await(10, TimeUnit.SECONDS));
        return result.get();
    }
    private void waitFor(ActivityScenario<MainActivity> app, String expression) throws Exception {
        long end = SystemClock.elapsedRealtime() + 30000;
        do { if ("true".equals(js(app, expression))) return; SystemClock.sleep(120); }
        while (SystemClock.elapsedRealtime() < end);
        fail("Timed out: " + expression);
    }
    private void click(ActivityScenario<MainActivity> app, String selector) throws Exception {
        String target = "document.querySelector(" + JSONObject.quote(selector) + ")";
        waitFor(app, "!!(" + target + ")");
        js(app, "(" + target + ").click();true");
    }
    private void chats(ActivityScenario<MainActivity> app) throws Exception {
        waitFor(app, "!!document.querySelector('.bottom-nav')");
        js(app, "[...document.querySelectorAll('.bottom-nav button')].find(e=>e.textContent.trim()==='Chats').click();true");
        waitFor(app, "!!document.querySelector('button.chat-row')");
    }
    private ActivityScenario<MainActivity> open() {
        assertTrue("Only run in a disposable emulator", Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish"));
        return ActivityScenario.launch(new Intent(context, MainActivity.class));
    }
    private void backup(String key) throws Exception {
        String old = vault.read(key);
        vault.write("remark-test-backup-" + key, new JSONObject().put("value", old == null ? JSONObject.NULL : old).toString());
    }
    private void restore(String key) throws Exception {
        String old = new JSONObject(vault.read("remark-test-backup-" + key)).optString("value", null);
        if (old == null) vault.remove(key); else vault.write(key, old);
        vault.remove("remark-test-backup-" + key);
    }

    @Test public void saveNoteThroughTheReleaseUi() throws Exception {
        assertTrue(Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish"));
        backup("session"); backup("language");
        vault.write("session", "{\"baseUrl\":\"http://127.0.0.1:19889\",\"token\":\"fixture-token\",\"user\":{\"id\":\"fixture-owner\",\"username\":\"tester\"}}");
        vault.write("language", "\"de\"");
        vault.remove(cacheKey()); vault.remove(cacheKey() + "-personal-view");
        try (ActivityScenario<MainActivity> app = open()) {
            chats(app);
            js(app, "document.querySelector('button.chat-row').dispatchEvent(new KeyboardEvent('keydown',{key:'F10',shiftKey:true,bubbles:true}));true");
            waitFor(app, "!!document.querySelector('[role=dialog]')");
            js(app, "[...document.querySelectorAll('[role=dialog] button')].find(e=>e.textContent.includes('Persönliche Bemerkung')).click();true");
            waitFor(app, "!!document.querySelector('.personal-remark-sheet input')");
            js(app, "(()=>{const e=document.querySelector('.personal-remark-sheet input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e," + JSONObject.quote(NOTE) + ");e.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
            click(app, ".personal-remark-sheet button[type=submit]");
            waitFor(app, "!document.querySelector('[role=dialog]') && document.querySelector('.personal-remark')?.textContent.includes(" + JSONObject.quote(NOTE) + ")");
            assertTrue(vault.read(cacheKey() + "-personal-view").contains(NOTE));
            byte[] encrypted = Files.readAllBytes(new File(context.getNoBackupFilesDir(), "vault/" + cacheKey() + "-personal-view.enc").toPath());
            assertFalse("Private notes must not be stored in plaintext", new String(encrypted, StandardCharsets.UTF_8).contains(NOTE));
            app.recreate();
            chats(app);
            waitFor(app, "document.querySelector('.personal-remark')?.textContent.includes(" + JSONObject.quote(NOTE) + ") === true");
        }
    }

    @Test public void recoverNoteAfterProcessRestart() throws Exception {
        try (ActivityScenario<MainActivity> app = open()) {
            chats(app);
            waitFor(app, "document.querySelector('.personal-remark')?.textContent.includes(" + JSONObject.quote(NOTE) + ") === true");
            assertTrue(vault.read(cacheKey() + "-personal-view").contains(NOTE));
        } finally {
            vault.remove(cacheKey()); vault.remove(cacheKey() + "-personal-view");
            restore("session"); restore("language");
        }
    }
}
