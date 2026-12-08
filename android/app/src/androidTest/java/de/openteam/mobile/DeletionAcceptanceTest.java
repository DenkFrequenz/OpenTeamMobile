package de.openteam.mobile;

import android.os.Build;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import static org.junit.Assert.*;

/** Exercises only an explicitly named temporary agent on the real server. */
@RunWith(AndroidJUnit4.class)
public class DeletionAcceptanceTest {
    @Test public void deletionAndRecreationOnAndroid17() throws Exception {
        assertTrue(Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish"));
        assertTrue(Build.VERSION.SDK_INT >= 26);
        assertEquals("1.0", BuildConfig.VERSION_NAME);
        String name="Android Löschen "+System.currentTimeMillis();
        String first="Löschprüfung eins "+System.currentTimeMillis()+". Antworte nur mit OK.";
        String second="Löschprüfung zwei "+System.currentTimeMillis()+". Antworte nur mit OK.";
        try(var app=new RealAppDriver()) {
            app.waitFor("!!document.querySelector('.bottom-nav')",30000);
            app.clickText("Team");app.clickText("Agent hinzufügen");app.fillLabel("Name",name);
            app.fillLabel("Rolle","Vorübergehender Löschtest");
            app.fillLabel("Beschreibung","Antworte auf Testnachrichten nur kurz mit OK. Verwende keine weiteren Werkzeuge.");
            app.clickText("Agent anlegen");app.waitFor("!document.querySelector('[role=dialog]')",45000);
            JSONObject snapshot=Net.authenticated("deletion-created",app.session(),"/api/v0/client-bootstrap");
            JSONObject bot=null;
            for(int i=0;i<snapshot.getJSONArray("bots").length();i++) {
                JSONObject candidate=snapshot.getJSONArray("bots").getJSONObject(i);
                if(name.equals(candidate.getString("name"))) bot=candidate;
            }
            assertNotNull(bot);
            File artifact=new File(InstrumentationRegistry.getInstrumentation().getTargetContext().getExternalFilesDir(null),"deletion-created-agent.json");
            try(var out=new FileOutputStream(artifact)){out.write(bot.toString().getBytes(StandardCharsets.UTF_8));}
            String id=bot.getString("id"), channel=bot.getString("dmChannelId");
            String card="[...document.querySelectorAll('.agent-card')].find(x=>x.querySelector('h2')?.textContent==="+JSONObject.quote(name)+")";
            app.waitFor("!!("+card+")",20000);

            app.screenshot("deletion-agent-action");
            app.js("(()=>{("+card+").querySelector('.agent-name').click();return true})()");
            app.waitFor("!!document.querySelector('.agent-profile')",10000);
            app.screenshot("profile-fullscreen");
            app.clickSelector(".computer-preview");
            app.waitFor("!!document.querySelector('.screen-canvas canvas')",30000);
            app.waitFor("document.querySelector('.computer-status').textContent.includes('Live-Ansicht')",30000);
            app.screenshot("computer-portrait");
            String marker=String.valueOf(System.currentTimeMillis());
            app.js("window.rotationProof="+JSONObject.quote(marker));
            app.clickText("Querformat");
            app.waitFor("innerWidth>innerHeight",10000);
            assertEquals(marker,app.js("window.rotationProof"));
            app.waitFor("document.querySelector('.screen-canvas canvas').getBoundingClientRect().width>0",10000);
            app.screenshot("computer-landscape");
            app.clickText("Hochformat");
            app.waitFor("innerHeight>innerWidth",10000);
            app.clickSelector(".computer-viewer [aria-label='Schließen']");
            app.waitFor("!document.querySelector('.computer-viewer')",10000);
            app.clickSelector(".agent-profile [aria-label='Schließen']");

            app.js("(()=>{[...("+card+").querySelectorAll('button')].find(x=>x.textContent.includes('Chat öffnen')).click();return true})()");
            app.fillSelector("textarea[aria-label=Nachricht]",first);app.clickText("Nachricht senden");
            app.waitFor("[...document.querySelectorAll('.message.mine[data-message-id]')].some(x=>x.textContent.includes("+JSONObject.quote(first)+"))",45000);
            app.waitFor("document.querySelectorAll('.message.theirs').length>0",90000);
            app.js("(()=>{const m=[...document.querySelectorAll('.message.mine[data-message-id]')].find(x=>x.textContent.includes("+JSONObject.quote(first)+"));m.querySelector('[aria-label=\"Nachricht für mich löschen\"]').click();return true})()");
            app.screenshot("deletion-message-confirmation");app.clickText("Für mich löschen");
            app.waitFor("![...document.querySelectorAll('.message')].some(x=>x.textContent.includes("+JSONObject.quote(first)+"))",10000);
            assertEquals(1,app.messagesWithContent(channel,first));
            app.scenario.recreate();app.waitFor("!!document.querySelector('.chat-title')",30000);
            assertEquals("false",app.js("[...document.querySelectorAll('.message')].some(x=>x.textContent.includes("+JSONObject.quote(first)+"))"));
            app.clickText("Chat-Menü");app.clickText("Chatverlauf löschen");app.clickText("Für mich löschen");
            app.waitFor("document.querySelectorAll('.message').length===0",10000);
            app.fillSelector("textarea[aria-label=Nachricht]",second);app.clickText("Nachricht senden");
            app.waitFor("[...document.querySelectorAll('.message.mine')].some(x=>x.textContent.includes("+JSONObject.quote(second)+"))",30000);
            app.screenshot("deletion-new-message");
            app.clickText("Chat-Menü");app.clickText("Chat löschen");app.clickText("Für mich löschen");
            app.waitFor("!document.querySelector('.chat-title')",60000);
            assertEquals("false",app.js("[...document.querySelectorAll('button.chat-row')].some(x=>x.textContent.includes("+JSONObject.quote(name)+"))"));
            app.clickText("Team");app.clickText(name+" löschen");app.screenshot("deletion-agent-confirmation");
            app.clickText("Agent löschen");app.waitFor("!document.querySelector('[role=dialog]')",60000);
            app.waitFor("!("+card+")",15000);app.scenario.recreate();
            app.waitFor("!!document.querySelector('.bottom-nav')",30000);app.clickText("Team");
            assertEquals("false",app.js("!!("+card+")"));
            snapshot=Net.authenticated("deletion-after",app.session(),"/api/v0/client-bootstrap");
            for(int i=0;i<snapshot.getJSONArray("bots").length();i++)assertNotEquals(id,snapshot.getJSONArray("bots").getJSONObject(i).getString("id"));
            for(int i=0;i<snapshot.getJSONArray("activeRuns").length();i++)assertNotEquals(id,snapshot.getJSONArray("activeRuns").getJSONObject(i).optString("botId"));
            app.screenshot("deletion-final-team");
        }
    }
}
