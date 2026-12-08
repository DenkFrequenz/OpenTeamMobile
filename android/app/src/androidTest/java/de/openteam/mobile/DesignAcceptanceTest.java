package de.openteam.mobile;

import android.os.Build;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.FixMethodOrder;
import org.junit.runners.MethodSorters;
import org.junit.runner.RunWith;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import static org.junit.Assert.*;

/** Release-APK regression on an emulator. Never re-enrolls the owner's phone. */
@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class DesignAcceptanceTest {
    @Test public void a00_seedOnlyTheEmulatorWithAnAuthorizedSession() throws Exception {
        assertTrue("Only disposable emulators may seed acceptance credentials", Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish"));
        assertFalse(BuildConfig.DEBUG);
        var context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        var file=new File(context.getExternalFilesDir(null),"acceptance-input.json");
        var input=new JSONObject(new String(Net.read(new FileInputStream(file),65536),StandardCharsets.UTF_8));
        assertTrue(input.getBoolean("dedicatedTestServer"));
        var body=new JSONObject().put("username",input.getString("username")).put("password",input.getString("password")).put("rememberMe",true);
        var response=Net.request("design-login",input.getString("serverUrl")+"/api/auth/login","POST",new JSONObject().put("Content-Type","application/json"),body.toString().getBytes(StandardCharsets.UTF_8));
        assertEquals(200,response.status());
        String token=response.headers().get("set-auth-token"); assertNotNull(token);
        var session=new JSONObject().put("baseUrl",input.getString("serverUrl")).put("token",token).put("user",response.json().getJSONObject("user"));
        var vault=new Vault(context);vault.write("session",session.toString());vault.write("preferences","{\"theme\":\"dark\",\"textSize\":\"normal\"}");
    }
    @Test public void a01_navigationAndGuideOnAndroid17() throws Exception {
        try(var app=new RealAppDriver()) {
            app.loginIfNeeded();assertEquals("false",app.js("!!document.querySelector('.setup')"));
            app.clickText("Übersicht");app.textVisible("Du hast den Plan",20000);app.screenshot("design-01-overview");
            app.clickText("Was kann mein Team eigentlich?");app.textVisible("Dein erster Auftrag",10000);app.clickText("Schließen");
            for(String tab:new String[]{"Team","Aufgaben","Einstellungen","Chats"}){
                app.clickText(tab);assertEquals("true",app.js("document.documentElement.scrollWidth <= innerWidth+1"));app.screenshot("design-"+tab);
            }
            assertEquals("false",app.js("!!document.querySelector('.setup')"));
        }
    }
    @Test public void a02_realAgentAndGroupManagement() throws Exception {new RealServerAcceptanceTest().a02_manageAgentsAndGroupsOnRealServer();}
    @Test public void a03_realOpenAiReplyAndDraft() throws Exception {new RealServerAcceptanceTest().a05_modelReplyAndDurableDraft();}
    @Test public void a04_preferencesAcrossRecreation() throws Exception {new RealServerAcceptanceTest().a03_preferencesSurviveActivityRecreation();}
    @Test public void a05_longProfileAndNativeKeyboard() throws Exception {
        try(var app=new RealAppDriver()) {
            app.loginIfNeeded();var bot=app.acceptanceBot();String name=bot.getString("name");
            app.clickText("Team");app.clickText(name+" bearbeiten");
            String description="Arbeite sorgfältig und auf Deutsch. "+"Lange Beschreibungen müssen vollständig lesbar bleiben. ".repeat(18)+"ENDE DES TESTPROFILS";
            app.fillLabel("Beschreibung",description);app.clickText("Änderungen speichern");app.waitFor("!document.querySelector('[role=dialog]')",15000);app.clickText("Profil von "+name);
            app.textVisible("ENDE DES TESTPROFILS",10000);assertEquals("true",app.js("(()=>{const e=document.querySelector('.profile-description .markdown');return e.scrollHeight<=e.clientHeight+1})()"));app.screenshot("design-long-profile");app.clickText("Schließen");
            app.openAcceptanceChat();app.tapSelector("textarea[aria-label=Nachricht]");app.fillSelector("textarea[aria-label=Nachricht]","Ein Entwurf mit geöffneter Tastatur");
            app.waitFor("(()=>{const e=document.querySelector('[aria-label=\"Nachricht senden\"]'),r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1})()",15000);app.screenshot("design-native-keyboard");app.hideKeyboard();app.fillSelector("textarea[aria-label=Nachricht]","");
        }
    }
    @Test public void a06_realComputerAndControl() throws Exception {new RealServerAcceptanceTest().a07_realComputerViewAndControlLease();}
    @Test public void a07_realRoutineExecution() throws Exception {new RealServerAcceptanceTest().a08_routineLifecycleAndRealExecution();}
    @Test public void a08_realPdfThroughNativePicker() throws Exception {new RealServerAcceptanceTest().a11_nativeFilePickerUploadAndModelReadsPdf();}
}
