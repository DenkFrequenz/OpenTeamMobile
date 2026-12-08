package de.openteam.mobile;

import android.os.Build;
import android.os.SystemClock;
import android.content.pm.ActivityInfo;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.*;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import org.json.*;
import org.junit.Test;
import org.junit.FixMethodOrder;
import org.junit.runner.RunWith;
import org.junit.runners.MethodSorters;
import static org.junit.Assert.*;

/** Exercises the signed APK against the dedicated WSL server and real OpenAI. */
@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class ModelOpenAiAcceptanceTest {
    private static JSONObject request(RealAppDriver app, String path, String method, JSONObject body) throws Exception {
        JSONObject s=app.session();
        assertEquals(app.input.getString("serverUrl"),s.getString("baseUrl"));
        Net.Result r=Net.request("model-openai-acceptance",s.getString("baseUrl")+path,method,
            new JSONObject().put("Authorization","Bearer "+s.getString("token")).put("Content-Type","application/json"),
            body==null?null:body.toString().getBytes(StandardCharsets.UTF_8));
        assertTrue("Actual server request must succeed: "+path+" ("+r.status()+")",r.status()>=200&&r.status()<300);
        return r.text().isBlank()?new JSONObject():r.json();
    }
    private static void writeProof(RealAppDriver app,String name,JSONObject data) throws Exception {
        File directory=new File(app.instrumentation.getTargetContext().getExternalFilesDir(null),"acceptance");
        directory.mkdirs();
        try(var out=new FileOutputStream(new File(directory,name+".json"))){out.write(data.toString(2).getBytes(StandardCharsets.UTF_8));}
    }
    @Test public void a00_authorizeOnlyTheDisposableEmulator() throws Exception {
        assertTrue(Build.HARDWARE.contains("ranchu")||Build.HARDWARE.contains("goldfish"));
        assertFalse(BuildConfig.DEBUG);
        var context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        var file=new File(context.getExternalFilesDir(null),"acceptance-input.json");
        var input=new JSONObject(new String(Net.read(new FileInputStream(file),65536),StandardCharsets.UTF_8));
        assertTrue(input.getBoolean("dedicatedTestServer"));
        assertEquals("1.0",BuildConfig.VERSION_NAME);
        assertEquals("https",java.net.URI.create(input.getString("serverUrl")).getScheme());
        new Vault(context).write("preferences","{\"design\":\"aurora\",\"theme\":\"dark\",\"textSize\":\"normal\",\"language\":\"de\",\"effects\":false}");
    }
    @Test public void a01_modelActionsProbeRealOpenAiAndPersist() throws Exception {
        try(var app=new RealAppDriver()){
            app.loginIfNeeded();
            JSONObject before=request(app,"/api/v0/server-settings","GET",null).getJSONObject("inference");
            assertEquals("openai",before.getString("providerId"));
            app.clickText("Einstellungen");app.clickText("Modell & Anbieter");
            app.waitFor("!!document.querySelector('.model-name') && !document.querySelector('.model-name').textContent.includes('geladen')",30000);
            assertEquals("true",app.js("(()=>{const b=[...document.querySelectorAll('.model-actions button')].map(e=>e.getBoundingClientRect());return b.length===2&&b[0].y===b[1].y&&b[0].height===b[1].height&&document.querySelector('.models-page').scrollWidth<=innerWidth+1})()"));
            app.screenshot("public-model-portrait");
            app.tapSelector(".model-actions > .button.primary");
            app.fillLabel("Modell",before.getString("modelId"));
            if(before.has("reasoning"))app.fillLabel("Denktiefe",before.getString("reasoning"));
            app.clickText("Auswahl testen");app.textVisible("Modellaufruf mit Werkzeugdefinition erfolgreich.",180000);
            app.screenshot("public-model-real-openai-probe");
            app.clickText("Als Hauptmodell speichern");
            app.waitFor("document.querySelectorAll('[role=dialog]').length===1",180000);
            JSONObject after=request(app,"/api/v0/server-settings","GET",null).getJSONObject("inference");
            assertEquals(before.getString("providerId"),after.getString("providerId"));
            assertEquals(before.getString("modelId"),after.getString("modelId"));
            assertEquals(before.getString("reasoning"),after.getString("reasoning"));
            app.tapSelector(".model-actions > .button.secondary");app.textVisible("OpenAI",15000);
            app.clickSelector(".sheet:not(.settings-subpage) > .sheet-header [aria-label='Schließen']");
            String position=app.js("JSON.stringify(document.querySelector('.model-overview').getBoundingClientRect())");
            app.tapSelector(".models-page > .sheet-header [aria-haspopup='dialog']");
            app.waitFor("!!document.querySelector('.sheet-help-dialog')",10000);
            assertEquals(position,app.js("JSON.stringify(document.querySelector('.model-overview').getBoundingClientRect())"));
            app.device.pressBack();app.waitFor("!document.querySelector('.sheet-help-dialog')",10000);
            app.scenario.onActivity(a->a.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE));
            app.waitFor("innerWidth>innerHeight",15000);app.screenshot("public-model-landscape");
            assertEquals("true",app.js("document.querySelector('.models-page').scrollWidth<=innerWidth+1"));
            app.scenario.onActivity(a->a.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));
            app.waitFor("innerWidth<innerHeight",15000);
            writeProof(app,"public-model-openai-probe",new JSONObject().put("version",BuildConfig.VERSION_NAME).put("inference",after).put("realModelProbePassed",true).put("selectionPersisted",true));
        }
    }
    @Test public void a02_newAgentReceivesFreshOpenAiReplyAndKeepsDraft() throws Exception {
        try(var app=new RealAppDriver()){
            app.loginIfNeeded();
            JSONObject inference=request(app,"/api/v0/server-settings","GET",null).getJSONObject("inference");
            assertEquals("openai",inference.getString("providerId"));
            JSONArray fallbacks=request(app,"/api/v0/model-control","GET",null).getJSONArray("fallbacks");
            JSONObject bot=null;
            try {
                request(app,"/api/v0/model-control/fallbacks","POST",new JSONObject().put("fallbacks",new JSONArray()));
                String name="Android Abnahme "+System.currentTimeMillis();
                app.clickText("Team");app.clickText("Agent hinzufügen");app.fillLabel("Name",name);
                app.fillLabel("Beschreibung","Antworte kurz auf Deutsch. Verwende keine weiteren Dienste für einfache Textantworten.");
                app.clickText("Agent anlegen");app.waitFor("!document.querySelector('[role=dialog]')",120000);
                bot=app.acceptanceBot();assertEquals(name,bot.getString("name"));app.openAcceptanceChat();
                String marker="OpenAI-Abnahme-"+java.util.UUID.randomUUID().toString().substring(0,8);
                long started=SystemClock.elapsedRealtime();
                app.fillSelector("textarea[aria-label=Nachricht]","Antworte ausschließlich mit: "+marker);app.clickText("Nachricht senden");
                app.waitFor("[...document.querySelectorAll('.message.theirs .markdown')].some(e=>e.textContent.includes("+JSONObject.quote(marker)+"))",240000);
                JSONArray history=request(app,"/api/v0/channels/"+bot.getString("dmChannelId")+"/history?limit=30","GET",null).getJSONArray("messages");
                BigInteger userSequence=null,agentSequence=null;String reply="";
                for(int i=0;i<history.length();i++){
                    JSONObject message=history.getJSONObject(i);
                    if(!message.optString("content").contains(marker))continue;
                    if("user".equals(message.optString("sender")))userSequence=new BigInteger(message.getString("sequence"));
                    if("agent".equals(message.optString("sender"))){agentSequence=new BigInteger(message.getString("sequence"));reply=message.getString("content");}
                }
                assertNotNull(userSequence);assertNotNull(agentSequence);assertTrue(agentSequence.compareTo(userSequence)>0);
                app.hideKeyboard();app.screenshot("public-model-fresh-openai-chat");
                String draft="Entwurf nach OpenAI-Test "+marker;
                app.fillSelector("textarea[aria-label=Nachricht]",draft);SystemClock.sleep(700);app.scenario.recreate();
                app.waitFor("document.querySelector('textarea[aria-label=Nachricht]')?.value==="+JSONObject.quote(draft),30000);
                app.fillSelector("textarea[aria-label=Nachricht]","");
                writeProof(app,"public-model-openai-chat",new JSONObject().put("version",BuildConfig.VERSION_NAME).put("inference",inference)
                    .put("reply",reply).put("userSequence",userSequence.toString()).put("agentSequence",agentSequence.toString())
                    .put("durationMs",SystemClock.elapsedRealtime()-started).put("fallbacksDisabledDuringTest",true).put("draftSurvivedRecreation",true));
            } finally {
                request(app,"/api/v0/model-control/fallbacks","POST",new JSONObject().put("fallbacks",fallbacks));
                if(bot!=null)request(app,"/api/v0/bots/"+bot.getString("id"),"DELETE",null);
            }
        }
    }
}
