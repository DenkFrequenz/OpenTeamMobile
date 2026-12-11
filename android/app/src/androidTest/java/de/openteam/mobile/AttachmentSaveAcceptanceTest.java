package de.openteam.mobile;

import android.content.Context;
import android.os.SystemClock;
import android.util.Base64;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.uiautomator.By;
import androidx.test.uiautomator.UiDevice;
import androidx.test.uiautomator.Until;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;
import static org.junit.Assert.*;

/** Exercises the release app's real bridge and Android document picker. */
@RunWith(AndroidJUnit4.class)
public class AttachmentSaveAcceptanceTest {
    private String evaluate(ActivityScenario<MainActivity> app, String expression) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        app.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(expression, value -> { result.set(value); done.countDown(); }));
        assertTrue(done.await(10, TimeUnit.SECONDS));
        return result.get();
    }

    @Test public void savesCsvBytesThroughTheNativeBridge() throws Exception {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        UiDevice device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation());
        byte[] bytes = "Name,Kontakt\nBeispiel,Öffentlich\n".getBytes(StandardCharsets.UTF_8);
        String name = "OpenTeam-CSV-" + System.currentTimeMillis() + ".csv";
        String expected = java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(new android.content.Intent(context, MainActivity.class))) {
            long deadline = SystemClock.elapsedRealtime() + 30000;
            while (!"true".equals(evaluate(app, "!!window.Capacitor?.nativePromise")) && SystemClock.elapsedRealtime() < deadline) SystemClock.sleep(150);
            JSONObject options = new JSONObject().put("name", name).put("mimeType", "text/csv").put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP)).put("share", false);
            evaluate(app, "window.attachmentSaveResult='pending';window.Capacitor.nativePromise('OpenTeamMobile','saveFile'," + options + ").then(()=>window.attachmentSaveResult='saved',e=>window.attachmentSaveResult=String(e));true");
            var save = device.wait(Until.findObject(By.text(Pattern.compile("Save|Speichern", Pattern.CASE_INSENSITIVE))), 15000);
            assertNotNull("Android document picker must open", save);
            save.click();
            deadline = SystemClock.elapsedRealtime() + 15000;
            boolean verified = false;
            do {
                try (android.os.ParcelFileDescriptor result = InstrumentationRegistry.getInstrumentation().getUiAutomation().executeShellCommand("sha256sum /sdcard/Download/" + name);
                     InputStream in = new android.os.ParcelFileDescriptor.AutoCloseInputStream(result)) {
                    verified = new String(Net.read(in, 4096), StandardCharsets.UTF_8).startsWith(expected);
                }
                if (!verified) SystemClock.sleep(200);
            } while (!verified && SystemClock.elapsedRealtime() < deadline);
            assertTrue("Saved CSV must match the downloaded bytes", verified);
            assertEquals("\"saved\"", evaluate(app, "window.attachmentSaveResult"));
        }
    }
}
