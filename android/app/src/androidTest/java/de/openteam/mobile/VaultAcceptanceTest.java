package de.openteam.mobile;
import android.os.Build;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.json.*;
import static org.junit.Assert.*;
@RunWith(AndroidJUnit4.class)
public class VaultAcceptanceTest {
  @Test public void sharedVaultAndServerSettings() throws Exception {
    assertTrue(Build.VERSION.SDK_INT >= 26);
    String name="Android Tresortest "+System.currentTimeMillis();
    try(var app=new RealAppDriver()) {
      app.waitFor("!!document.querySelector('.bottom-nav')",30000);
      app.clickText("Einstellungen");app.clickText("Gemeinsamer Tresor");app.clickText("Zugang");
      app.fillLabel("Bezeichnung",name);app.fillLabel("Webadresse","https://example.com");
      app.fillLabel("Benutzername","android-test");app.fillLabel("Passwort","synthetic-test-password-2026");
      app.clickText("Auf dem Server speichern");
      app.waitFor("!!document.querySelector('.vault-row') || !!document.querySelector('.vault-page [role=alert]')",15000);
      assertEquals("Vault save must succeed", "false",app.js("!!document.querySelector('.vault-page [role=alert]')"));
      app.waitFor("document.querySelectorAll('[role=dialog]').length===1",15000);
      JSONObject list=Net.authenticated("vault-proof",app.session(),"/api/v0/private-vault"),entry=null;
      for(int i=0;i<list.getJSONArray("entries").length();i++) {JSONObject e=list.getJSONArray("entries").getJSONObject(i);if(name.equals(e.getString("label")))entry=e;}
      assertNotNull("Entry must reach the real server",entry);
      app.screenshot("vault-server-entry");
      app.clickText(name);app.waitFor("!![...document.querySelectorAll('input')].find(x=>x.type==='password'&&x.value==='synthetic-test-password-2026')",15000);
      app.clickText("Werte anzeigen");
      app.waitFor("!![...document.querySelectorAll('input')].find(x=>x.type==='text'&&x.value==='synthetic-test-password-2026')",10000);
      app.clickText("Werte verbergen");app.clickText("Löschen");app.clickText("Endgültig löschen");
      app.waitFor("!document.body.innerText.includes("+JSONObject.quote(name)+")",15000);
      list=Net.authenticated("vault-deleted",app.session(),"/api/v0/private-vault");
      assertFalse(list.toString().contains(entry.getString("id")));
      createAndRemove(app,"Zahlungskarte","Android Kartenprüfung "+System.currentTimeMillis(),new String[][]{{"Karteninhaber","Synthetischer Test"},{"Kartennummer","4242424242424242"},{"Gültig bis – Monat","12"},{"Gültig bis – Jahr","2030"}});
      createAndRemove(app,"API-Schlüssel","Android API-Prüfung "+System.currentTimeMillis(),new String[][]{{"Dienst","2captcha"},{"API-Schlüssel","synthetic-not-a-valid-service-key"}});
      app.clickSelector(".vault-page [aria-label='Schließen']");
      JSONObject before=Net.authenticated("model-before",app.session(),"/api/v0/server-settings").getJSONObject("inference");
      app.clickText("Modell & Anbieter");
      app.waitFor("!![...document.querySelectorAll('label')].find(x=>x.textContent==='Denktiefe')",15000);
      String old=before.getString("reasoning");String alternative="medium".equals(old)?"high":"medium";
      try {
        app.fillLabel("Denktiefe",alternative);app.clickText("Speichern");
        app.textVisible("Modelleinstellungen gespeichert",15000);
        JSONObject after=Net.authenticated("model-after",app.session(),"/api/v0/server-settings").getJSONObject("inference");
        assertEquals(alternative,after.getString("reasoning"));
        assertEquals(before.getString("modelId"),after.getString("modelId"));
        app.clickText("Verbindung testen");app.textVisible("Modelltest erfolgreich",90000);
        app.screenshot("model-server-test");
      } finally {
        app.fillLabel("Denktiefe",old);app.clickText("Speichern");
        long end=android.os.SystemClock.elapsedRealtime()+15000;
        String restored="";
        do {restored=Net.authenticated("model-restored",app.session(),"/api/v0/server-settings").getJSONObject("inference").getString("reasoning");if(old.equals(restored))break;android.os.SystemClock.sleep(200);}while(android.os.SystemClock.elapsedRealtime()<end);
        assertEquals("Original model settings must be restored",old,restored);
      }
    }
  }
  private static void createAndRemove(RealAppDriver app,String kind,String name,String[][] fields)throws Exception {
    app.clickText(kind);app.fillLabel("Bezeichnung",name);
    for(String[] field:fields)app.fillLabel(field[0],field[1]);
    app.clickText("Auf dem Server speichern");
    app.waitFor("!!document.querySelector('.vault-row')",15000);
    JSONObject list=Net.authenticated("vault-kind-saved",app.session(),"/api/v0/private-vault"),entry=null;
    for(int i=0;i<list.getJSONArray("entries").length();i++){JSONObject candidate=list.getJSONArray("entries").getJSONObject(i);if(name.equals(candidate.getString("label")))entry=candidate;}
    assertNotNull("Card/API entry must reach the server",entry);
    assertFalse("List must not disclose fields",entry.has("fields"));
    app.clickText(name);app.clickText("Löschen");app.clickText("Endgültig löschen");
    app.waitFor("!document.body.innerText.includes("+JSONObject.quote(name)+")",15000);
    assertFalse(Net.authenticated("vault-kind-removed",app.session(),"/api/v0/private-vault").toString().contains(entry.getString("id")));
  }
}
