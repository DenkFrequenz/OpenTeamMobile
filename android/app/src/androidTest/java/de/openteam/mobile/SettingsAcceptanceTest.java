package de.openteam.mobile;

import android.os.Build;
import android.content.pm.ActivityInfo;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.Test;
import org.junit.FixMethodOrder;
import org.junit.runners.MethodSorters;
import org.junit.runner.RunWith;
import org.json.*;
import java.nio.charset.StandardCharsets;
import static org.junit.Assert.*;

/** Real release APK and real HTTPS server. Only temporary synthetic settings are changed. */
@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class SettingsAcceptanceTest {
  private static void settings(RealAppDriver app)throws Exception {
    app.waitFor("!!document.querySelector('.bottom-nav')",30000);
    assertEquals("false",app.js("!!document.querySelector('.setup')"));
    app.clickText("Einstellungen");
    app.waitFor("document.querySelector('.server-card')?.textContent.includes('Verbunden')",30000);
  }
  private static void safeHeader(RealAppDriver app)throws Exception {
    final float[] inset={0};
    app.scenario.onActivity(a->{var insets=a.getWindow().getDecorView().getRootWindowInsets();inset[0]=insets.getInsets(android.view.WindowInsets.Type.statusBars()).top/a.getResources().getDisplayMetrics().density;});
    double top=Double.parseDouble(app.js("document.querySelector('.sheet-header h2').getBoundingClientRect().top"));
    assertTrue("Sheet title must clear the Android status bar: "+top+" / "+inset[0],top>=inset[0]);
    assertEquals("true",app.js("document.querySelector('[role=dialog]').scrollWidth<=innerWidth+1"));
  }
  private static JSONObject entry(RealAppDriver app,String name)throws Exception {
    JSONArray all=Net.authenticated("settings-entry",app.session(),"/api/v0/private-vault").getJSONArray("entries");
    for(int i=0;i<all.length();i++)if(name.equals(all.getJSONObject(i).getString("label")))return all.getJSONObject(i);
    return null;
  }
  private static JSONObject request(RealAppDriver app,String path,String method,JSONObject body)throws Exception {
    JSONObject session=app.session();
    var result=Net.request("settings-proof",session.getString("baseUrl")+path,method,
      new JSONObject().put("Authorization","Bearer "+session.getString("token")).put("Content-Type","application/json"),body.toString().getBytes(StandardCharsets.UTF_8));
    assertEquals("Actual server operation must succeed",200,result.status());return result.json();
  }
  @Test public void a01_menuAndNativeSafeArea()throws Exception {
    assertTrue(Build.VERSION.SDK_INT >= 26);assertEquals("1.0", BuildConfig.VERSION_NAME);assertFalse(BuildConfig.DEBUG);
    try(var app=new RealAppDriver()) {
      settings(app);app.textVisible("Version 1.3.0",10000);
      for(String title:new String[]{"Gemeinsamer Tresor","APIs & Verbindungen","Modell & Anbieter","MCP & Konnektoren","Eigene Skills"})
        assertEquals("Exactly one settings entry: "+title,"1",app.js("[...document.querySelectorAll('.setting-row')].filter(e=>e.textContent.includes("+JSONObject.quote(title)+")).length"));
      app.screenshot("settings-01-menu");app.clickText("Gemeinsamer Tresor");safeHeader(app);
      assertEquals("2",app.js("document.querySelectorAll('.vault-create button').length"));
      assertEquals("false",app.js("document.querySelector('.vault-create').textContent.includes('API')"));
      app.screenshot("settings-02-vault");app.clickSelector(".vault-page [aria-label='Schließen']");
    }
  }
  @Test public void a02_customApiReachesActualServer()throws Exception {
    String name="Android API-Abnahme "+System.currentTimeMillis();
    try(var app=new RealAppDriver()) {
      try {
        settings(app);app.clickText("APIs & Verbindungen");app.clickText("Verbindung hinzufügen");
        for(String service:new String[]{"Tavily","Deepgram","2Captcha","Eigene API"})app.textVisible(service,10000);
        app.clickText("Eigene API");app.fillLabel("Bezeichnung",name);app.fillLabel("API-Basisadresse",app.input.getString("apiTestBase"));
        app.fillLabel("Authentifizierung","bearer");app.fillLabel("API-Schlüssel","synthetic-provider-proof");
        app.fillLabel("Aufgabe dieser API","Temporäre technische Abnahme");app.fillLabel("Testpfad (GET, optional)","models");
        app.hideKeyboard();app.clickText("Auf dem Server speichern");
        app.waitFor("[...document.querySelectorAll('.api-service-row')].some(e=>e.textContent.includes("+JSONObject.quote(name)+"))",20000);
        JSONObject saved=entry(app,name);assertNotNull(saved);assertFalse(saved.has("fields"));
        JSONObject revealed=request(app,"/api/v0/private-vault/"+saved.getString("id")+"/reveal","POST",new JSONObject());
        assertEquals(app.input.getString("apiTestBase"),revealed.getJSONObject("fields").getString("baseUrl"));
        assertEquals("models",revealed.getJSONObject("fields").getString("testPath"));
        assertEquals("false",app.js("document.body.innerText.includes('synthetic-provider-proof')"));
        app.screenshot("settings-03-api-saved");app.clickText(name);app.textVisible("Gespeicherte Verbindung prüfen",15000);
        app.clickText("Gespeicherte Verbindung prüfen");app.textVisible("HTTP 200",30000);app.screenshot("settings-04-api-verified");
        app.clickText("Löschen");app.clickText("Endgültig löschen");app.waitFor("document.querySelectorAll('[role=dialog]').length===0",15000);
        assertNull(entry(app,name));
      } finally {JSONObject remaining=entry(app,name);if(remaining!=null)request(app,"/api/v0/private-vault/"+remaining.getString("id"),"DELETE",new JSONObject().put("revision",remaining.getInt("revision")));}
    }
  }
  @Test public void a03_verifiedModelsAndRealFallbackSettings()throws Exception {
    try(var app=new RealAppDriver()) {
      JSONObject before=Net.authenticated("settings-model-before",app.session(),"/api/v0/server-settings").getJSONObject("inference");
      JSONArray fallbacks=Net.authenticated("settings-fallback-before",app.session(),"/api/v0/model-control").getJSONArray("fallbacks");
      try {
        settings(app);app.clickText("Modell & Anbieter");app.textVisible("gpt-6-astra",20000);safeHeader(app);
        app.waitFor("[...document.querySelectorAll('select')].some(s=>!s.disabled&&[...s.options].some(o=>o.value==='settings-integration-proof'))",20000);
        app.fillLabel("Anbieter","settings-integration-proof");app.textVisible("Geprüft nutzbar",20000);
        app.waitFor("[...document.querySelectorAll('option')].some(e=>e.value==='fixture-ok')",20000);
        assertEquals("false",app.js("[...document.querySelectorAll('option')].some(e=>e.value==='fixture-denied')"));
        app.fillLabel("Modell","fixture-ok");app.clickText("Auswahl als Ersatz hinzufügen");
        app.waitFor("!!document.querySelector('.fallback-list')",30000);
        JSONArray after=Net.authenticated("settings-fallback-after",app.session(),"/api/v0/model-control").getJSONArray("fallbacks");
        assertTrue(after.toString().contains("fixture-ok"));app.screenshot("settings-05-model-fallback");
        app.clickText("fixture-ok entfernen");app.textVisible("Keine Ersatzmodelle eingerichtet.",20000);
        app.clickText("Anbieter hinzufügen");app.clickText("Eigener Anbieter");app.textVisible("API-Protokoll",10000);app.screenshot("settings-06-provider");
        app.js("(()=>{[...document.querySelectorAll('[role=dialog]')].at(-1).querySelector('[aria-label=Schließen]').click();return true;})()");
        app.scenario.onActivity(a->a.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE));
        app.waitFor("innerWidth>innerHeight",15000);safeHeader(app);app.screenshot("settings-07-model-landscape");
        app.scenario.onActivity(a->a.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));app.waitFor("innerWidth<innerHeight",15000);
      } finally {request(app,"/api/v0/model-control/fallbacks","POST",new JSONObject().put("fallbacks",fallbacks));}
      JSONObject after=Net.authenticated("settings-model-after",app.session(),"/api/v0/server-settings").getJSONObject("inference");
      assertEquals(before.toString(),after.toString());
    }
  }
  @Test public void a04_skillsAndConnectorsAreSeparated()throws Exception {
    try(var app=new RealAppDriver()) {
      settings(app);app.clickText("Eigene Skills");app.textVisible("Skill erstellen",15000);
      app.textVisible("Deine eigenen Abläufe",20000);
      assertEquals("false",app.js("document.body.innerText.includes('Gemeinsamer Tresor und APIs')"));
      assertEquals("false",app.js("document.body.innerText.includes('Eigenen MCP verbinden')"));
      app.screenshot("settings-08-skills");app.clickText("Zurück");app.clickText("MCP & Konnektoren");app.textVisible("Eigenen MCP verbinden",15000);
      app.textVisible("1Password",20000);
      assertEquals("false",app.js("document.body.innerText.includes('Skill erstellen')"));app.screenshot("settings-09-connectors");
    }
  }
}
