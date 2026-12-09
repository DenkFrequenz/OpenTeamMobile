package de.openteam.mobile;

import android.app.NotificationManager;
import android.os.SystemClock;
import android.content.Context;
import android.content.Intent;
import android.media.MediaMetadataRetriever;
import android.util.Base64;
import androidx.core.app.NotificationCompat;
import androidx.lifecycle.Lifecycle;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.io.File;
import java.io.FileOutputStream;
import java.util.function.BooleanSupplier;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class VoiceNotificationAcceptanceTest {
    private static final String FIXTURE="http://127.0.0.1:19889";
    private void waitUntil(String message, BooleanSupplier condition) {
        long end=SystemClock.elapsedRealtime()+15000;
        do { if(condition.getAsBoolean())return; SystemClock.sleep(100); } while(SystemClock.elapsedRealtime()<end);
        fail(message);
    }
    private JSONObject request(String path, JSONObject body) throws Exception {
        return new JSONObject(new String(Net.request("voice-notification-test",FIXTURE+path,"POST",new JSONObject().put("Authorization","Bearer fixture-token").put("Content-Type","application/json"),body.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)).body(),java.nio.charset.StandardCharsets.UTF_8));
    }
    private boolean posted(Context context,String channel) {
        for(var item:context.getSystemService(NotificationManager.class).getActiveNotifications())
            if(channel.equals(item.getNotification().extras.getString("otChannel")))return true;
        return false;
    }
    @Test public void actualReceiverRemovesReadAlertsAndKeepsOtherChats() throws Exception {
        Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        request("/__test/reset",new JSONObject());
        try(RealAppDriver app=new RealAppDriver()) {
            app.loginIfNeeded();
            app.js("(()=>{window.receiverTest={};window.Capacitor.Plugins.OpenTeamMobile.notifications({enabled:true}).then(()=>window.receiverTest.enabled=true).catch(e=>window.receiverTest.error=String(e));return true;})()");
            app.waitFor("window.receiverTest.enabled===true",15000);
            waitUntil("Receiver must connect to fixture",()->context.getSharedPreferences("receiver",0).getBoolean("connected",false));
            app.scenario.moveToState(Lifecycle.State.CREATED);
            JSONObject mira=request("/__test/notify",new JSONObject().put("channelId","dm-mira"));
            JSONObject leo=request("/__test/notify",new JSONObject().put("channelId","dm-leo"));
            waitUntil("Both unread chats must post notifications",()->posted(context,"dm-mira")&&posted(context,"dm-leo"));
            app.scenario.moveToState(Lifecycle.State.RESUMED);
            app.clickSelector(".bottom-nav button:nth-child(2)");
            app.waitFor("!!document.querySelector('.chat-row')",10000);
            app.js("(()=>{[...document.querySelectorAll('.chat-row')].find(e=>e.textContent.includes('Mira')).click();return true;})()");
            waitUntil("Opening a chat directly must remove its existing alert",()->!posted(context,"dm-mira"));
            assertTrue("Unread Leo must remain",posted(context,"dm-leo"));
            request("/api/v0/channels/dm-leo/read",new JSONObject().put("throughSequence",leo.getString("sequence")));
            waitUntil("A server read receipt must remove Leo's alert",()->!posted(context,"dm-leo"));
            request("/__test/notify",new JSONObject().put("channelId","dm-mira"));
            SystemClock.sleep(1500);
            assertFalse("Visible chat must not produce an obsolete alert",posted(context,"dm-mira"));
            app.clickSelector(".chat-header > button:first-child");
            app.scenario.moveToState(Lifecycle.State.CREATED);
            request("/__test/notify",new JSONObject().put("channelId","dm-mira"));
            waitUntil("A genuinely new background message must still notify",()->posted(context,"dm-mira"));
        } finally {
            context.getSharedPreferences("receiver",0).edit().putBoolean("enabled",false).apply();
            context.stopService(new Intent(context,MessageService.class));
            context.getSystemService(NotificationManager.class).cancelAll();
        }
    }

    @Test public void readWatermarksCannotRegressOrClearANewerMessage() throws Exception {
        Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        NotificationManager manager=context.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new android.app.NotificationChannel(MessageNotifications.CHANNEL,"Test messages",NotificationManager.IMPORTANCE_DEFAULT));
        String identity="test-"+System.nanoTime(),channel="watermark-test";
        JSONObject notification=new JSONObject().put("kind","message").put("messageSequence","22").put("notificationSequence","32");
        manager.notify(MessageNotifications.tag(identity,channel),1,new NotificationCompat.Builder(context,MessageNotifications.CHANNEL).setSmallIcon(R.drawable.ic_notification).setContentTitle("Test").addExtras(MessageNotifications.metadata(channel,notification)).build());
        MessageNotifications.syncRead(context,identity,channel,"21","31");
        assertTrue("New message remains unread",posted(context,channel));
        JSONObject stale=MessageNotifications.syncRead(context,identity,channel,"10","11");
        assertEquals("21",stale.getString("lastReadSequence"));
        assertEquals("31",stale.getString("lastReadNotificationSequence"));
        MessageNotifications.syncRead(context,identity,channel,"22","32");
        assertFalse("Read notification removed",posted(context,channel));
        assertFalse(MessageNotifications.isRead("reaction","1","33","100","32"));
        assertTrue(MessageNotifications.isRead("reaction","100","32","1","32"));
    }

    @Test public void nativePauseResumeExcludePausedTimeAndProduceAudio() throws Exception {
        try(RealAppDriver app=new RealAppDriver()) {
            app.js("(()=>{window.audioTest={};window.Capacitor.Plugins.OpenTeamMobile.startRecording().then(()=>window.audioTest.started=true).catch(e=>window.audioTest.error=String(e));return true;})()");
            app.waitFor("window.audioTest.started===true",15000);
            SystemClock.sleep(1000);
            app.js("(()=>{window.Capacitor.Plugins.OpenTeamMobile.pauseRecording().then(()=>window.audioTest.paused=true);return true;})()");
            app.waitFor("window.audioTest.paused===true",10000);
            SystemClock.sleep(3000);
            app.js("(()=>{window.Capacitor.Plugins.OpenTeamMobile.resumeRecording().then(()=>window.audioTest.resumed=true);return true;})()");
            app.waitFor("window.audioTest.resumed===true",10000);
            SystemClock.sleep(1000);
            app.js("(()=>{window.Capacitor.Plugins.OpenTeamMobile.stopRecording({discard:false}).then(r=>window.audioTest.result=r);return true;})()");
            app.waitFor("!!window.audioTest.result?.base64",10000);
            JSONObject result=new JSONObject(app.js("JSON.stringify(window.audioTest.result)"));
            assertEquals("audio/mp4",result.getString("mimeType"));
            File audio=File.createTempFile("native-audio-test",".m4a",app.instrumentation.getTargetContext().getCacheDir());
            try {
                try(var output=new FileOutputStream(audio)){output.write(Base64.decode(result.getString("base64"),Base64.DEFAULT));}
                try(MediaMetadataRetriever metadata=new MediaMetadataRetriever()) {
                    metadata.setDataSource(audio.getAbsolutePath());
                    long duration=Long.parseLong(metadata.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
                    assertTrue("Only active recording time should be encoded: "+duration,duration>=1700&&duration<4000);
                }
            } finally {audio.delete();}
        }
    }
}
