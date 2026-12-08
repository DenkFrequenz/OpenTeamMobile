package de.openteam.mobile;

import android.os.Build;
import android.content.pm.ActivityInfo;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.json.*;
import java.nio.charset.StandardCharsets;
import java.nio.ByteBuffer;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import static org.junit.Assert.*;

/** Production APK, native Back, Android 17 and the actual authenticated server. */
@RunWith(AndroidJUnit4.class)
public class TotpDesignAcceptanceTest {
  static void settings(RealAppDriver app)throws Exception {
    app.waitFor("!!document.querySelector('.bottom-nav')",30000);
    app.clickText("Einstellungen");app.textVisible("Version 1.4.0",10000);
  }
  static JSONObject entry(RealAppDriver app,String name)throws Exception {
    var entries=Net.authenticated("totp-proof-list",app.session(),"/api/v0/private-vault").getJSONArray("entries");
    for(int i=0;i<entries.length();i++)if(name.equals(entries.getJSONObject(i).getString("label")))return entries.getJSONObject(i);
    return null;
  }
  static String expected(long step)throws Exception {
    Mac mac=Mac.getInstance("HmacSHA1");mac.init(new SecretKeySpec("12345678901234567890".getBytes(StandardCharsets.US_ASCII),"HmacSHA1"));
    byte[] digest=mac.doFinal(ByteBuffer.allocate(8).putLong(step).array());int offset=digest[digest.length-1]&15;
    return String.format(java.util.Locale.ROOT,"%06d",(ByteBuffer.wrap(digest,offset,4).getInt()&0x7fffffff)%1000000);
  }
  @Test public void actualTotpEntryAndCode()throws Exception {
    assertTrue(Build.VERSION.SDK_INT >= 26);assertEquals("1.0", BuildConfig.VERSION_NAME);assertFalse(BuildConfig.DEBUG);
    String name="Android 2FA "+System.currentTimeMillis();
    try(var app=new RealAppDriver()) {
      try {
        settings(app);app.clickText("Gemeinsamer Tresor");app.clickText("Zugang");
        app.fillLabel("Bezeichnung",name);app.fillLabel("Webadresse","https://example.com");app.fillLabel("Benutzername","synthetic-test");app.fillLabel("Passwort","synthetic-password");
        app.clickSelector(".totp-settings input[type=checkbox]");
        app.fillLabel("2FA-Einrichtungsschlüssel oder otpauth-Link","otpauth://totp/Test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&digits=6&period=30");
        app.hideKeyboard();app.clickText("Auf dem Server speichern");
        app.waitFor("[...document.querySelectorAll('.vault-row')].some(e=>e.textContent.includes("+JSONObject.quote(name)+"))",20000);
        JSONObject saved=entry(app,name);assertNotNull(saved);assertTrue(saved.getBoolean("totpEnabled"));assertFalse(saved.has("fields"));
        app.clickText(name);app.clickText("2FA-Code anzeigen");app.waitFor("/^\\d{6}$/.test(document.querySelector('.totp-code')?.textContent.replace(/\\s/g,''))",15000);
        String code=app.js("document.querySelector('.totp-code').textContent.replace(/\\s/g,'')");long step=System.currentTimeMillis()/30000;
        assertTrue("Actual server code matches independent Java HMAC",code.equals(expected(step))||code.equals(expected(step-1))||code.equals(expected(step+1)));
        assertEquals("password",app.js("document.querySelector('.totp-settings input:not([type=checkbox])').type"));
        assertEquals("false",app.js("(JSON.stringify(localStorage)+JSON.stringify(sessionStorage)).includes('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')"));
        app.screenshot("release-14-totp");
        app.clickText("2FA-Code verbergen");assertEquals("0",app.js("document.querySelectorAll('.totp-code').length"));
        app.device.pressBack();app.waitFor("document.querySelectorAll('[role=dialog]').length===1",10000);
        app.device.pressBack();app.waitFor("document.querySelectorAll('[role=dialog]').length===0",10000);app.textVisible("Werkzeuge & Fähigkeiten",10000);
      } finally {
        JSONObject saved=entry(app,name);
        if(saved!=null){JSONObject s=app.session();var r=Net.request("totp-cleanup",s.getString("baseUrl")+"/api/v0/private-vault/"+saved.getString("id"),"DELETE",new JSONObject().put("Authorization","Bearer "+s.getString("token")).put("Content-Type","application/json"),new JSONObject().put("revision",saved.getInt("revision")).toString().getBytes(StandardCharsets.UTF_8));assertEquals(200,r.status());}
      }
    }
  }
  @Test public void designsAndNativeBack()throws Exception {
    try(var app=new RealAppDriver()) {
      settings(app);app.clickText("APIs & Verbindungen");app.textVisible("Web & Recherche",15000);app.screenshot("release-14-services");
      app.clickText("Verbindung hinzufügen");app.device.pressBack();app.waitFor("!document.querySelector('[role=dialog]')",10000);app.textVisible("Web & Recherche",10000);
      app.device.pressBack();app.textVisible("Werkzeuge & Fähigkeiten",10000);
      app.clickText("Modell & Anbieter");app.clickText("Modell wechseln");app.textVisible("Hauptmodell wählen",15000);
      app.device.pressBack();app.waitFor("document.querySelectorAll('[role=dialog]').length===1",10000);app.screenshot("release-14-models");
      app.device.pressBack();app.waitFor("!document.querySelector('[role=dialog]')",10000);app.textVisible("Werkzeuge & Fähigkeiten",10000);
      app.clickText("Design & Effekte");assertEquals("6",app.js("document.querySelectorAll('.design-card').length"));
      for(String id:new String[]{"studio","aurora","orbit","botanik","blueprint","pop"}) {
        app.clickSelector(".design-card:has([data-preview="+id+"])");
        app.waitFor("document.documentElement.dataset.design==="+JSONObject.quote(id),10000);
        assertEquals("true",app.js("document.documentElement.scrollWidth<=innerWidth+1"));
        assertEquals("true",app.js("[...document.querySelectorAll('.preview-window > strong')].every(e=>e.scrollWidth<=e.clientWidth+1)"));
        app.screenshot("release-14-design-"+id);
      }
      app.scenario.onActivity(a->a.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE));app.waitFor("innerWidth>innerHeight",15000);
      assertEquals("true",app.js("document.querySelector('[role=dialog]').scrollWidth<=innerWidth+1"));app.screenshot("release-14-design-landscape");
      app.scenario.onActivity(a->a.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));app.waitFor("innerWidth<innerHeight",15000);
      app.device.pressBack();app.waitFor("!document.querySelector('[role=dialog]')",10000);
      app.scenario.recreate();app.waitFor("!!document.querySelector('.bottom-nav')",30000);assertEquals("pop",app.js("document.documentElement.dataset.design"));
      assertEquals("false",app.js("!!document.querySelector('.setup')"));
      app.clickText("Team");app.clickText("Agent hinzufügen");app.textVisible("Figur auswählen",10000);
      assertEquals("12",app.js("document.querySelectorAll('.figure-grid [role=radio] svg').length"));
      assertEquals("false",app.js("!!document.querySelector('select[aria-label=Symbol]')"));
      app.clickSelector(".figure-grid [aria-label='Figur Pilot']");
      assertEquals("true",app.js("document.querySelector('.figure-grid [aria-label=\"Figur Pilot\"]').getAttribute('aria-checked')"));
      app.fillLabel("Name","Figurenvorschau");
      app.js("document.querySelector('.figure-picker').scrollIntoView({block:'center'})");
      app.screenshot("release-14-agent-figures");
      app.device.pressBack();app.waitFor("!document.querySelector('[role=dialog]')",10000);
    }
  }
}
