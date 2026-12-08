package de.openteam.mobile;

import android.content.pm.ApplicationInfo;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.FixMethodOrder;
import org.junit.runners.MethodSorters;
import org.junit.runner.RunWith;
import org.json.JSONObject;
import static org.junit.Assert.*;

/** Requires acceptance-input.json and a running, separate, real OpenTeam deployment. */
@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class RealServerAcceptanceTest {
    @Test public void a01_productionApkLogsIntoRealServerThroughNativeTransport() throws Exception {
        assertFalse("Acceptance runs must target the production APK",BuildConfig.DEBUG);
        assertEquals(0,InstrumentationRegistry.getInstrumentation().getTargetContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE);
        try(RealAppDriver app=new RealAppDriver()){
            app.screenshot("01-login");
            app.loginIfNeeded();
            JSONObject session=app.session();
            assertEquals(app.input.getString("serverUrl"),session.getString("baseUrl"));
            JSONObject bootstrap=Net.authenticated("acceptance-bootstrap",session,"/api/v0/client-bootstrap");
            assertTrue(bootstrap.has("capabilities"));
            assertTrue(bootstrap.has("cursor"));
            app.screenshot("02-real-server-inbox");
        }
    }

    @Test public void a02_manageAgentsAndGroupsOnRealServer() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            app.loginIfNeeded();app.clickText("Team");app.clickText("Agent hinzufügen");
            String name="Android Abnahme "+System.currentTimeMillis();
            app.fillLabel("Name",name);app.fillLabel("Rolle","Prüfungen auf einem eigenen Testserver");
            app.fillLabel("Beschreibung","Antworte auf Deutsch. Verwende für Berechnungen ein Werkzeug. Nutze ausschließlich die bereitgestellten Testdateien.");
            app.clickText("Agent anlegen");
            app.waitFor("!document.querySelector('[role=dialog]') && document.body.innerText.includes("+JSONObject.quote(name)+")",120000);
            app.clickText(name+" bearbeiten");app.fillLabel("Rolle","Dokumente und Berechnungen");app.clickText("Änderungen speichern");
            app.waitFor("!document.querySelector('[role=dialog]')",30000);app.textVisible("Dokumente und Berechnungen",30000);
            app.clickText("Gruppe anlegen");app.fillLabel("Gruppenname","Android Arbeitsgruppe");
            app.fillLabel("Gemeinsames Ziel","Dateien gemeinsam prüfen");
            app.js("(()=>{const e=[...document.querySelectorAll('.member-option')].find(x=>x.textContent.includes("+JSONObject.quote(name)+"));e.querySelector('input').click();return true;})()");
            app.clickText("Gruppe speichern");app.waitFor("!document.querySelector('[role=dialog]')",30000);
            app.textVisible("Android Arbeitsgruppe",30000);app.hideKeyboard();app.screenshot("03-agents-and-group");
            app.clickText("Android Arbeitsgruppe bearbeiten");app.fillLabel("Gruppenname","Android Arbeitsgruppe geprüft");app.clickText("Gruppe speichern");
            app.waitFor("!document.querySelector('[role=dialog]')",30000);app.clickText("Android Arbeitsgruppe geprüft bearbeiten");app.clickText("Gruppe löschen");app.clickText("Bestätigen");
            app.waitFor("!document.querySelector('[role=dialog]') && !document.body.innerText.includes('Android Arbeitsgruppe geprüft')",30000);
            JSONObject snapshot=Net.authenticated("acceptance-groups",app.session(),"/api/v0/client-bootstrap");
            for(int i=0;i<snapshot.getJSONArray("channels").length();i++)assertNotEquals("Android Arbeitsgruppe geprüft",snapshot.getJSONArray("channels").getJSONObject(i).optString("name"));
        }
    }

    @Test public void a03_preferencesSurviveActivityRecreation() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            app.loginIfNeeded();app.clickText("Einstellungen");app.fillLabel("Farbschema","light");app.fillLabel("Textgröße","large");
            app.waitFor("document.documentElement.dataset.theme==='light' && document.documentElement.dataset.text==='large'",10000);
            app.waitForSystemBars(true);app.hideKeyboard();app.screenshot("04-light-large-type");app.scenario.recreate();
            app.waitFor("document.documentElement.dataset.theme==='light' && document.documentElement.dataset.text==='large'",30000);
            app.waitForSystemBars(true);app.clickText("Einstellungen");app.fillLabel("Farbschema","dark");app.fillLabel("Textgröße","normal");
            app.waitFor("document.documentElement.dataset.theme==='dark'",10000);app.waitForSystemBars(false);
        }
    }

    @Test public void a04_webToolSettingsRoundTrip() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            app.loginIfNeeded();app.clickText("Einstellungen");app.clickText("Websuche & Webseiten");
            app.waitFor("document.body.innerText.includes('Aktiver Dienst')",30000);
            app.fillLabel("Werkzeug","fetch");app.fillLabel("Webdienst","builtin");app.clickText("Speichern & aktivieren");
            app.textVisible("Webdienst gespeichert und aktiviert.",30000);app.clickText("Verbindung testen");
            app.textVisible("Verbindung geprüft",60000);app.hideKeyboard();app.screenshot("05-web-provider-check");
        }
    }

    @Test public void a05_modelReplyAndDurableDraft() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            app.loginIfNeeded();app.openAcceptanceChat();
            app.fillSelector("textarea[aria-label=Nachricht]","Antworte bitte kurz mit dem Satz: Android-Chat funktioniert.");app.clickText("Nachricht senden");
            app.waitFor("[...document.querySelectorAll('.message.theirs .markdown')].some(e=>e.textContent.includes('Android-Chat funktioniert'))",240000);
            app.fillSelector("textarea[aria-label=Nachricht]","Dieser Entwurf bleibt nach dem App-Neustart erhalten.");
            android.os.SystemClock.sleep(600);app.scenario.recreate();
            app.waitFor("document.querySelector('textarea[aria-label=Nachricht]')?.value==='Dieser Entwurf bleibt nach dem App-Neustart erhalten.'",30000);
            app.hideKeyboard();app.screenshot("07-real-model-reply-and-draft");
            app.fillSelector("textarea[aria-label=Nachricht]","");
        }
    }

    @Test public void a06_lostAcknowledgementAndOfflineRecoveryDoNotDuplicate() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            app.loginIfNeeded();JSONObject bot=app.openAcceptanceChat();String channel=bot.getString("dmChannelId");
            String once="Bestätige kurz: Genau einmal "+System.currentTimeMillis();
            int lostBefore=app.proxyStats().getInt("lostAcknowledgements");
            app.proxy("drop-next");app.fillSelector("textarea[aria-label=Nachricht]",once);app.clickText("Nachricht senden");
            app.waitFor("!document.querySelector('.message.outgoing') && document.body.innerText.includes("+JSONObject.quote(once)+")",60000);
            assertEquals(1,app.messagesWithContent(channel,once));
            assertEquals("The accepted send must really lose its HTTP acknowledgement",lostBefore+1,app.proxyStats().getInt("lostAcknowledgements"));
            String queued="Bestätige kurz: Nach Netzunterbrechung "+System.currentTimeMillis();
            int blockedBefore=app.proxyStats().getInt("offlineRequests");
            try{
                app.proxy("offline");app.fillSelector("textarea[aria-label=Nachricht]",queued);app.clickText("Nachricht senden");
                app.waitFor("!!document.querySelector('.message.outgoing')",15000);
                android.os.SystemClock.sleep(1000);app.scenario.recreate();
                app.waitFor("document.body.innerText.includes("+JSONObject.quote(queued)+")",30000);
                app.hideKeyboard();app.screenshot("08-offline-message-preserved");
                assertTrue("The transport must actually reject requests while offline",app.proxyStats().getInt("offlineRequests")>blockedBefore);
            }finally{app.proxy("online");}
            app.waitFor("!document.querySelector('.message.outgoing')",90000);
            assertEquals(1,app.messagesWithContent(channel,queued));
        }
    }

    @Test public void a07_realComputerViewAndControlLease() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            app.loginIfNeeded();JSONObject bot=app.acceptanceBot();app.clickText("Team");app.clickText("Computer von "+bot.getString("name"));
            app.textVisible("Live-Ansicht",120000);app.hideKeyboard();app.screenshot("09-real-computer-view");
            app.clickText("Übernehmen");app.textVisible("Du steuerst den Computer",30000);
            app.screenshot("10-real-computer-control");app.clickText("Schließen");
            app.waitFor("!document.querySelector('[role=dialog]')",30000);
            JSONObject status=Net.authenticated("acceptance-screen",app.session(),"/api/v0/bots/"+bot.getString("id")+"/screen");
            assertFalse("Closing must release human takeover",status.optBoolean("humanTakeover"));
        }
    }

    @Test public void a08_routineLifecycleAndRealExecution() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            String expected="Die Android-Routine wurde ausgeführt. Prüfung "+System.currentTimeMillis();
            app.loginIfNeeded();JSONObject bot=app.acceptanceBot();app.clickText("Aufgaben");app.clickText("Routine hinzufügen");
            app.fillLabel("Name","Android Routinenprüfung");app.fillLabel("Zuständig","bot:"+bot.getString("id"));
            app.fillLabel("Aufgabe","Antworte nur: "+expected);
            app.fillLabel("Zeitplan","interval");app.fillLabel("Abstand in Minuten","1440");app.clickText("Routine speichern");
            app.waitFor("!document.querySelector('[role=dialog]') && document.body.innerText.includes('Android Routinenprüfung')",30000);
            app.clickText("Pausieren");app.textVisible("Pausiert",20000);
            app.clickText("Bearbeiten");app.fillLabel("Name","Android Routinenprüfung bestätigt");app.clickText("Routine speichern");
            app.waitFor("!document.querySelector('[role=dialog]')",20000);
            JSONObject routine=null;
            var routines=app.serverArray("/api/v0/bots/"+bot.getString("id")+"/routines");
            for(int i=0;i<routines.length();i++)if(routines.getJSONObject(i).getString("prompt").equals("Antworte nur: "+expected))routine=routines.getJSONObject(i);
            assertNotNull("The saved routine must belong to this exact agent and contain the new task",routine);
            String routineId=routine.getString("id");
            var historyBefore=Net.authenticated("routine-before",app.session(),"/api/v0/channels/"+bot.getString("dmChannelId")+"/history?limit=1").getJSONArray("messages");
            java.math.BigInteger before=historyBefore.length()==0?java.math.BigInteger.ZERO:new java.math.BigInteger(historyBefore.getJSONObject(historyBefore.length()-1).getString("sequence"));
            app.clickText("Jetzt starten");app.textVisible("Routine gestartet.",30000);
            app.openAcceptanceChat();
            // OpenTeam posts a completion summary in a separate run. Verify the
            // execution and a NEW agent reply rather than an exact paraphrase.
            long deadline=android.os.SystemClock.elapsedRealtime()+240000;
            boolean executed=false,replied=false;
            do{
                var executions=app.serverArray("/api/v0/routines/"+routineId+"/executions?limit=2");
                for(int i=0;i<executions.length();i++){
                    JSONObject execution=executions.getJSONObject(i);
                    assertNotEquals("The actual routine must not fail","failed",execution.optString("status"));
                    if("completed".equals(execution.optString("status"))&&!execution.isNull("runId")&&!execution.isNull("completedAt"))executed=true;
                }
                var messages=Net.authenticated("routine-after",app.session(),"/api/v0/channels/"+bot.getString("dmChannelId")+"/history?limit=10").getJSONArray("messages");
                for(int i=0;i<messages.length();i++){
                    JSONObject m=messages.getJSONObject(i);
                    if(new java.math.BigInteger(m.getString("sequence")).compareTo(before)>0&&"agent".equals(m.optString("sender"))&&bot.getString("id").equals(m.optString("senderBotId"))&&m.optString("content").contains("Android-Routine"))replied=true;
                }
                if(!executed||!replied)android.os.SystemClock.sleep(500);
            }while((!executed||!replied)&&android.os.SystemClock.elapsedRealtime()<deadline);
            assertTrue("The newly created routine must actually finish",executed);
            assertTrue("This agent must deliver a new routine completion message",replied);
            app.waitFor("[...document.querySelectorAll('.message.theirs .markdown')].some(e=>e.textContent.includes('Android-Routine'))",30000);
            app.clickText("Aufgaben");app.clickText("Verlauf");app.textVisible("Abgeschlossen",30000);app.hideKeyboard();app.screenshot("11-real-routine-execution");
            app.clickText("Schließen");app.clickText("Löschen");app.clickText("Bestätigen");
            app.waitFor("!document.querySelector('[role=dialog]') && !document.body.innerText.includes('Android Routinenprüfung bestätigt')",30000);
        }
    }

    @Test public void a09_privateSkillPersistsOnServer() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            String skillName="Android Rechenkontrolle "+System.currentTimeMillis();
            app.loginIfNeeded();JSONObject bot=app.acceptanceBot();app.clickText("Einstellungen");app.clickText("Verbindungen & Skills");
            app.clickText("Skill erstellen");app.fillLabel("Name",skillName);
            app.fillLabel("Kurzbeschreibung","Rechenergebnisse vor der Antwort prüfen");
            app.fillLabel("Arbeitsanweisung (Markdown)","# Rechenkontrolle\nNutze für Multiplikation das Rechenwerkzeug. Prüfe das Ergebnis vor der Antwort.");
            app.js("(()=>{const l=[...document.querySelectorAll('.toggle-row')].find(x=>x.textContent.trim()==="+JSONObject.quote(bot.getString("name"))+");l.querySelector('input').click();return true;})()");
            app.clickText("Skill speichern");app.waitFor("!document.querySelector('[role=dialog]') && document.body.innerText.includes("+JSONObject.quote(skillName)+")",30000);
            app.scenario.recreate();app.loginIfNeeded();app.clickText("Einstellungen");app.clickText("Verbindungen & Skills");
            app.textVisible(skillName,30000);app.hideKeyboard();app.screenshot("12-real-private-skill");
            app.clickText("Skill erstellen");app.fillLabel("Name",skillName);
            app.fillLabel("Arbeitsanweisung (Markdown)","Dieser doppelte Skill darf nicht gespeichert werden.");app.clickText("Skill speichern");
            app.textVisible("Ein Skill mit diesem Namen existiert bereits.",30000);app.clickText("Schließen");
        }
    }

    @Test public void a10_realStdioMcpAndModelToolCall() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            String connectionName="Android-Rechentest "+System.currentTimeMillis();
            app.loginIfNeeded();app.clickText("Einstellungen");app.clickText("Verbindungen & Skills");app.clickText("Eigenen MCP verbinden");
            app.fillLabel("Name",connectionName);app.fillLabel("Verbindung","stdio");app.fillLabel("Programm","python3");
            app.fillLabel("Argumente (JSON-Liste)","[\"-u\",\"/workspace/android-acceptance-mcp.py\"]");app.clickText("MCP hinzufügen");
            app.waitFor("!document.querySelector('[role=dialog]') && document.body.innerText.includes("+JSONObject.quote(connectionName)+")",120000);
            app.js("(()=>{const row=[...document.querySelectorAll('.connection-row')].find(e=>e.textContent.includes("+JSONObject.quote(connectionName)+"));row.click();return true;})()");
            app.clickText("Verbinden");app.textVisible("multiply",60000);app.hideKeyboard();app.screenshot("13-real-mcp-tools");app.clickText("Schließen");
            app.openAcceptanceChat();app.fillSelector("textarea[aria-label=Nachricht]","Verwende das MCP-Werkzeug multiply aus "+connectionName+" für 19 mal 23. Antworte mit dem Ergebnis und der Werkzeugbestätigung Android-MCP-Prüfung.");app.clickText("Nachricht senden");
            // Markdown may render "437. Android-MCP" as an ordered-list marker;
            // that visible number is represented by <ol start=437>, not textContent.
            app.waitFor("[...document.querySelectorAll('.message.theirs .markdown')].some(e=>(e.textContent.includes('437') || e.querySelector('ol[start=\"437\"]')) && e.textContent.includes('Android-MCP'))",240000);
            app.hideKeyboard();app.screenshot("14-real-mcp-model-result");
        }
    }

    @Test public void a11_nativeFilePickerUploadAndModelReadsPdf() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            var context=app.instrumentation.getTargetContext();var resolver=context.getContentResolver();
            // The answer must come from this upload, not the preceding MCP chat.
            String documentToken="BELEG-"+(100000+new java.security.SecureRandom().nextInt(900000));
            java.io.File source=java.io.File.createTempFile("acceptance-upload-",".pdf",context.getCacheDir());
            var document=new android.graphics.pdf.PdfDocument();
            try{
                var page=document.startPage(new android.graphics.pdf.PdfDocument.PageInfo.Builder(595,842,1).create());
                var paint=new android.graphics.Paint();paint.setTextSize(20);
                page.getCanvas().drawText("Belegkennung: "+documentToken,40,70,paint);
                page.getCanvas().drawText("Rechnung: 31 x 17 = 527",40,110,paint);
                document.finishPage(page);
                try(var output=new java.io.FileOutputStream(source)){document.writeTo(output);}
            }finally{document.close();}
            String name="OpenTeam-Upload-"+System.currentTimeMillis()+".pdf";
            android.content.ContentValues values=new android.content.ContentValues();values.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME,name);values.put(android.provider.MediaStore.MediaColumns.MIME_TYPE,"application/pdf");values.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH,"Download");
            android.net.Uri uri=resolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);assertNotNull(uri);
            try{
                try(java.io.OutputStream out=resolver.openOutputStream(uri)){assertNotNull(out);out.write(Net.read(new java.io.FileInputStream(source),Net.MAX_BYTES));}
                app.loginIfNeeded();app.openAcceptanceChat();app.hideKeyboard();app.tapSelector("button[aria-label='Datei oder Foto anhängen']");
                var file=app.device.wait(androidx.test.uiautomator.Until.findObject(androidx.test.uiautomator.By.text(name)),20000);
                assertNotNull("The actual Android file picker must expose the new PDF",file);file.click();
                app.textVisible(name,60000);app.fillSelector("textarea[aria-label=Nachricht]","Lies die beigefügte PDF. Nenne die darin abgedruckte Belegkennung und die Rechnung mit Ergebnis. Beginne die Antwort mit PDF geprüft.");app.clickText("Nachricht senden");
                app.waitFor("[...document.querySelectorAll('.message.theirs .markdown')].some(e=>e.textContent.includes('PDF geprüft') && e.textContent.includes("+JSONObject.quote(documentToken)+") && e.textContent.includes('527'))",240000);
                app.hideKeyboard();app.screenshot("15-real-pdf-upload-and-reading");
            }finally{resolver.delete(uri,null,null);source.delete();}
        }
    }

    @Test public void a12_nativeBackgroundNotificationOpensTheChat() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            app.loginIfNeeded();app.clickText("Einstellungen");app.clickText("Benachrichtigungen");
            app.clickSelector("[role=dialog] input[type=checkbox]");
            var allow=app.device.wait(androidx.test.uiautomator.Until.findObject(androidx.test.uiautomator.By.res("com.android.permissioncontroller","permission_allow_button")),15000);
            if(allow!=null)allow.click();app.textVisible("Erteilt",15000);app.clickText("Schließen");
            var context=app.instrumentation.getTargetContext();var preferences=context.getSharedPreferences("receiver",0);
            long deadline=android.os.SystemClock.elapsedRealtime()+60000;
            while(!preferences.getBoolean("connected",false)&&android.os.SystemClock.elapsedRealtime()<deadline)android.os.SystemClock.sleep(250);
            assertTrue("Actual native receiver must connect",preferences.getBoolean("connected",false));
            app.openAcceptanceChat();app.fillSelector("textarea[aria-label=Nachricht]","Antworte kurz: Die Hintergrundbenachrichtigung funktioniert.");app.clickText("Nachricht senden");app.clickText("Zurück zu den Chats");app.device.pressHome();
            android.app.NotificationManager manager=context.getSystemService(android.app.NotificationManager.class);android.service.notification.StatusBarNotification found=null;
            deadline=android.os.SystemClock.elapsedRealtime()+240000;
            while(found==null&&android.os.SystemClock.elapsedRealtime()<deadline){for(var n:manager.getActiveNotifications())if(android.app.Notification.CATEGORY_MESSAGE.equals(n.getNotification().category))found=n;if(found==null)android.os.SystemClock.sleep(500);}
            assertNotNull("Real model reply must create a native background notification",found);
            String title=found.getNotification().extras.getString(android.app.Notification.EXTRA_TITLE);
            app.device.openNotification();var notification=app.device.wait(androidx.test.uiautomator.Until.findObject(androidx.test.uiautomator.By.text(title)),15000);assertNotNull(notification);notification.click();
            app.waitFor("!!document.querySelector('textarea[aria-label=Nachricht]')",30000);
            app.waitFor("[...document.querySelectorAll('.message.theirs .markdown')].some(e=>e.textContent.includes('Die Hintergrundbenachrichtigung funktioniert.'))",30000);
            app.hideKeyboard();app.screenshot("16-notification-opened-chat");
        }
    }

    @Test public void a13_nativeImageUploadAndModelVision() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            var context=app.instrumentation.getTargetContext();var resolver=context.getContentResolver();
            String marker="FOTO-"+(100000+new java.security.SecureRandom().nextInt(900000));
            var bitmap=android.graphics.Bitmap.createBitmap(640,420,android.graphics.Bitmap.Config.ARGB_8888);
            var canvas=new android.graphics.Canvas(bitmap);canvas.drawColor(android.graphics.Color.WHITE);
            var paint=new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            paint.setColor(android.graphics.Color.RED);canvas.drawCircle(320,150,90,paint);
            paint.setColor(android.graphics.Color.BLACK);paint.setTextSize(48);canvas.drawText(marker,140,340,paint);
            String name="OpenTeam-Bild-"+System.currentTimeMillis()+".png";
            android.content.ContentValues values=new android.content.ContentValues();values.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME,name);values.put(android.provider.MediaStore.MediaColumns.MIME_TYPE,"image/png");values.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH,"Download");
            android.net.Uri uri=resolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);assertNotNull(uri);
            try{
                try(java.io.OutputStream out=resolver.openOutputStream(uri)){assertNotNull(out);assertTrue(bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG,100,out));}
                app.loginIfNeeded();app.openAcceptanceChat();app.hideKeyboard();app.tapSelector("button[aria-label='Datei oder Foto anhängen']");
                var file=app.device.wait(androidx.test.uiautomator.Until.findObject(androidx.test.uiautomator.By.text(name)),20000);
                assertNotNull("The actual Android file picker must expose the new image",file);file.click();
                app.textVisible(name,60000);app.fillSelector("textarea[aria-label=Nachricht]","Welche Farbe hat der Kreis auf dem Bild und welche Foto-Kennung steht darunter? Beginne die Antwort mit Bild geprüft.");app.clickText("Nachricht senden");
                app.waitFor("[...document.querySelectorAll('.message.theirs .markdown')].some(e=>e.textContent.includes('Bild geprüft') && e.textContent.includes("+JSONObject.quote(marker)+") && e.textContent.toLowerCase().includes('rot'))",240000);
                app.hideKeyboard();app.screenshot("17-real-image-upload-and-vision");
            }finally{resolver.delete(uri,null,null);bitmap.recycle();}
        }
    }
}
