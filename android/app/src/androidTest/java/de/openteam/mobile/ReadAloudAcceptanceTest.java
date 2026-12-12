package de.openteam.mobile;
import android.content.*;
import android.os.*;
import androidx.lifecycle.Lifecycle;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.*;
import org.junit.Test;
import org.junit.Before;
import org.junit.After;
import org.junit.runner.RunWith;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class ReadAloudAcceptanceTest {
    private final Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
    private Vault vault;
    private final java.util.Map<String,String> backup=new java.util.HashMap<>();
    @Before public void localFixture()throws Exception {
        assertTrue("Only a disposable emulator",Build.HARDWARE.contains("ranchu")||Build.HARDWARE.contains("goldfish"));
        vault=new Vault(context);
        for(String key:new String[]{"session","language","private-device"})backup.put(key,vault.read(key));
        vault.write("session","{\"baseUrl\":\"http://127.0.0.1:19889\",\"token\":\"fixture-token\",\"user\":{\"id\":\"fixture-owner\",\"username\":\"tester\"}}");
        vault.write("language","\"de\"");
        String revision=InstrumentationRegistry.getArguments().getString("deviceRevision");
        if(revision!=null)vault.write("private-device",new JSONObject().put("id","speech-fixture-device").put("secret","local-fixture-only").put("registered",true).put("authorizationRevision",revision).toString());
    }
    @After public void restoreFixture()throws Exception {
        if(vault==null)return;
        for(java.util.Map.Entry<String,String> entry:backup.entrySet())if(entry.getValue()==null)vault.remove(entry.getKey());else vault.write(entry.getKey(),entry.getValue());
    }
    private String js(ActivityScenario<MainActivity> app,String expression)throws Exception {
        CountDownLatch done=new CountDownLatch(1);AtomicReference<String> result=new AtomicReference<>();
        app.onActivity(activity->activity.getBridge().getWebView().evaluateJavascript(expression,value->{result.set(value);done.countDown();}));
        assertTrue(done.await(10,TimeUnit.SECONDS));return result.get();
    }
    private JSONObject invoke(ActivityScenario<MainActivity> app,String method,JSONObject options)throws Exception {
        js(app,"window.speechTestResult=null;window.Capacitor.nativePromise('ReadAloud',"+JSONObject.quote(method)+","+options+").then(v=>window.speechTestResult={ok:true,value:v||{}}).catch(e=>window.speechTestResult={ok:false,error:String(e)});true");
        long end=SystemClock.elapsedRealtime()+25000;
        while(!"true".equals(js(app,"window.speechTestResult!==null"))&&SystemClock.elapsedRealtime()<end)SystemClock.sleep(100);
        String encoded=(String)new JSONTokener(js(app,"JSON.stringify(window.speechTestResult)")).nextValue();
        JSONObject result=new JSONObject(encoded);assertTrue(result.toString(),result.optBoolean("ok"));return result.getJSONObject("value");
    }
    private JSONObject status(ActivityScenario<MainActivity> app)throws Exception{return invoke(app,"status",new JSONObject());}
    private void waitState(ActivityScenario<MainActivity> app,String wanted)throws Exception{
        long end=SystemClock.elapsedRealtime()+65000;JSONObject value;
        do{value=status(app);if(wanted.equals(value.getString("state")))return;if("error".equals(value.getString("state")))fail(value.toString());SystemClock.sleep(150);}while(SystemClock.elapsedRealtime()<end);
        fail("Expected "+wanted+": "+value);
    }
    @Test public void actualGermanSpeechPausesResumesAndStops()throws Exception{
        assertTrue("Only a disposable emulator",Build.HARDWARE.contains("ranchu")||Build.HARDWARE.contains("goldfish"));
        try(ActivityScenario<MainActivity> app=ActivityScenario.launch(new Intent(context,MainActivity.class))){
            long end=SystemClock.elapsedRealtime()+20000;
            while(!"true".equals(js(app,"!!window.Capacitor?.nativePromise"))&&SystemClock.elapsedRealtime()<end)SystemClock.sleep(100);
            JSONObject voices=invoke(app,"voices",new JSONObject().put("locale","de-DE"));assertTrue(voices.getJSONArray("voices").length()>0);
            String text="Hallo! So klingt deine Vorlesestimme. Du kannst dir Nachrichten in Ruhe anhören und die Wiedergabe jederzeit pausieren. Die Nachricht wird vollständig vorgelesen, ohne ihren Inhalt zu verändern. Auch längere Texte sollen angenehm und verständlich klingen.";
            JSONObject request=new JSONObject().put("id","native-speech-check").put("chunks",new JSONArray().put(text).put("Dies ist der zweite Absatz.")).put("locale","de-DE").put("voice","").put("rate",0.95);
            invoke(app,"play",request);waitState(app,"playing");
            invoke(app,"pause",new JSONObject());assertEquals("paused",status(app).getString("state"));
            int position=status(app).getInt("positionMs");SystemClock.sleep(450);assertTrue(Math.abs(status(app).getInt("positionMs")-position)<50);
            File[] files=context.getCacheDir().listFiles((dir,name)->name.startsWith("read-aloud-")&&name.endsWith(".wav"));assertNotNull(files);assertTrue(files.length>0);assertTrue(files[0].length()>1000);
            Files.copy(files[0].toPath(),new File(context.getExternalFilesDir(null),"read-aloud-sample.wav").toPath(),StandardCopyOption.REPLACE_EXISTING);
            invoke(app,"resume",new JSONObject());waitState(app,"playing");SystemClock.sleep(600);assertTrue(status(app).getInt("positionMs")>position);
            app.moveToState(Lifecycle.State.CREATED);app.moveToState(Lifecycle.State.RESUMED);assertEquals("paused",status(app).getString("state"));
            invoke(app,"resume",new JSONObject());waitState(app,"playing");
            invoke(app,"stop",new JSONObject());assertEquals("idle",status(app).getString("state"));
            invoke(app,"play",request.put("id","cancel-during-synthesis"));invoke(app,"stop",new JSONObject());SystemClock.sleep(2500);assertEquals("idle",status(app).getString("state"));
        }
    }
}
