package de.openteam.mobile;

import android.app.Instrumentation;
import android.graphics.Bitmap;
import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.uiautomator.UiDevice;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

/** Drives the real installed app; no app/network code is replaced by test doubles. */
final class RealAppDriver implements AutoCloseable {
    final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    final UiDevice device = UiDevice.getInstance(instrumentation);
    final ActivityScenario<MainActivity> scenario;
    final JSONObject input;

    RealAppDriver() throws Exception {
        File credentials = new File(instrumentation.getTargetContext().getExternalFilesDir(null), "acceptance-input.json");
        input = new JSONObject(new String(Net.read(new FileInputStream(credentials), 65536), StandardCharsets.UTF_8));
        assertTrue("Only a dedicated acceptance account is allowed", input.getBoolean("dedicatedTestServer"));
        // Match the explicit Intent used by the real notification. ActivityScenario
        // otherwise stops observing lifecycle events after onNewIntent replaces
        // its synthetic MAIN/LAUNCHER Intent with the notification Intent.
        scenario = ActivityScenario.launch(new android.content.Intent(
            instrumentation.getTargetContext(), MainActivity.class));
        waitFor("document.readyState === 'complete' && document.querySelector('#root')?.children.length > 0", 30000);
    }

    String js(String expression) throws Exception {
        CountDownLatch ready = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        scenario.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
            "(()=>{try{return JSON.stringify({value:(" + expression + ")})}catch(e){return JSON.stringify({error:String(e)})}})()",
            value -> { result.set(value); ready.countDown(); }));
        assertTrue("WebView evaluation timed out", ready.await(15, TimeUnit.SECONDS));
        Object decoded = new org.json.JSONTokener(result.get()).nextValue();
        JSONObject wrapped = new JSONObject(String.valueOf(decoded));
        if (wrapped.has("error")) throw new AssertionError(wrapped.getString("error"));
        return wrapped.has("value") ? String.valueOf(wrapped.get("value")) : "undefined";
    }

    void waitFor(String expression, long timeout) throws Exception {
        long end = SystemClock.elapsedRealtime() + timeout;
        String last = "";
        do {
            try { last=js(expression); if ("true".equals(last)) return; }
            // Activity recreation briefly replaces the document. Treat an absent
            // DOM like an unmet condition, retaining its error for a real timeout.
            catch (Exception | AssertionError e) { last=e.getMessage(); }
            SystemClock.sleep(150);
        } while (SystemClock.elapsedRealtime() < end);
        screenshot("failure-"+System.currentTimeMillis());
        fail("Condition timed out: " + expression + " (" + last + ")");
    }

    void waitForSystemBars(boolean light) {
        long end = SystemClock.elapsedRealtime() + 10000;
        java.util.concurrent.atomic.AtomicBoolean matches = new java.util.concurrent.atomic.AtomicBoolean();
        do {
            scenario.onActivity(activity -> {
                androidx.core.view.WindowInsetsControllerCompat controller = androidx.core.view.WindowCompat.getInsetsController(activity.getWindow(), activity.getWindow().getDecorView());
                matches.set(controller.isAppearanceLightStatusBars() == light && controller.isAppearanceLightNavigationBars() == light);
            });
            if (matches.get()) return;
            SystemClock.sleep(100);
        } while (SystemClock.elapsedRealtime() < end);
        fail("Android system bars do not match the " + (light ? "light" : "dark") + " theme");
    }

    void textVisible(String text, long timeout) throws Exception {
        waitFor("document.body.innerText.includes("+JSONObject.quote(text)+")", timeout);
    }

    void fillLabel(String label, String value) throws Exception {
        waitFor("[...document.querySelectorAll('label')].some(x=>x.textContent.trim()==="+JSONObject.quote(label)+")",15000);
        String script="(()=>{const l=[...document.querySelectorAll('label')].find(x=>x.textContent.trim()==="+JSONObject.quote(label)+");"
            +"const e=l&&(l.htmlFor?document.getElementById(l.htmlFor):l.querySelector('input,textarea,select'));"
            +"if(!e)throw Error('Missing input');e.focus();const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;"
            +"Object.getOwnPropertyDescriptor(p,'value').set.call(e,"+JSONObject.quote(value)+");"
            +"e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()";
        assertEquals("true",js(script));
    }

    void clickSelector(String selector) throws Exception {
        waitFor("(()=>{const e=document.querySelector("+JSONObject.quote(selector)+");return !!e&&e.getClientRects().length>0&&!e.disabled})()",15000);
        assertEquals("true",js("(()=>{const e=document.querySelector("+JSONObject.quote(selector)+");if(!e)throw Error('Missing control');e.scrollIntoView({block:'center'});e.click();return true;})()"));
        SystemClock.sleep(150);
    }

    void fillSelector(String selector,String value) throws Exception {
        waitFor("!!document.querySelector("+JSONObject.quote(selector)+")",15000);
        assertEquals("true",js("(()=>{const e=document.querySelector("+JSONObject.quote(selector)+");if(!e)throw Error('Missing input');"
            +"const p=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,"+JSONObject.quote(value)+");"
            +"e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()"));
    }

    void hideKeyboard(){scenario.onActivity(activity->{
        android.view.inputmethod.InputMethodManager ime=(android.view.inputmethod.InputMethodManager)activity.getSystemService(android.content.Context.INPUT_METHOD_SERVICE);
        ime.hideSoftInputFromWindow(activity.getBridge().getWebView().getWindowToken(),0);
    });}

    void clickText(String text) throws Exception {
        // On a phone the full-screen chat deliberately hides the main tabs.
        // Follow the same back control a person uses before navigating elsewhere.
        if(java.util.Set.of("Übersicht","Team","Einstellungen","Aufgaben","Chats").contains(text)
            && "true".equals(js("(()=>{const back=document.querySelector('[aria-label=\"Zurück zu den Chats\"]');return !!back&&back.getClientRects().length>0})()")))
            clickText("Zurück zu den Chats");
        String q=JSONObject.quote(text);
        waitFor("[...document.querySelectorAll('button,a,[role=button]')].some(e=>e.getClientRects().length&&!e.disabled&&(e.textContent.trim()==="+q+"||e.getAttribute('aria-label')==="+q+"||e.textContent.trim().includes("+q+")))",15000);
        assertEquals("true",js("(()=>{const es=[...document.querySelectorAll('button,a,[role=button]')].filter(e=>e.getClientRects().length&&!e.disabled);"
            +"const e=es.find(x=>x.textContent.trim()==="+q+"||x.getAttribute('aria-label')==="+q+")||es.find(x=>x.textContent.trim().includes("+q+"));"
            +"if(!e)throw Error('Button missing');e.scrollIntoView({block:'center'});e.click();return true;})()"));
        SystemClock.sleep(150);
    }

    void tapSelector(String selector) throws Exception {
        waitFor("(()=>{const e=document.querySelector("+JSONObject.quote(selector)+");return !!e&&e.getClientRects().length>0&&!e.disabled})()",30000);
        JSONObject rect=new JSONObject(js("(()=>{const e=document.querySelector("+JSONObject.quote(selector)+");if(!e)throw Error('Missing control');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,scale:window.devicePixelRatio};})()"));
        final int[] origin=new int[2];scenario.onActivity(activity->activity.getBridge().getWebView().getLocationOnScreen(origin));
        device.click(origin[0]+(int)Math.round(rect.getDouble("x")*rect.getDouble("scale")),origin[1]+(int)Math.round(rect.getDouble("y")*rect.getDouble("scale")));
    }

    JSONObject acceptanceBot() throws Exception {
        JSONObject snapshot=Net.authenticated("acceptance-bot",session(),"/api/v0/client-bootstrap");
        JSONObject found=null;
        for(int i=0;i<snapshot.getJSONArray("bots").length();i++){
            JSONObject bot=snapshot.getJSONArray("bots").getJSONObject(i);
            if(bot.getString("name").startsWith("Android Abnahme ")&&!"archived".equals(bot.optString("status"))){
                // Server ordering changes with activity. Always address the
                // newest fixture, including after a routine updates a chat.
                if(found==null || bot.getString("name").compareTo(found.getString("name"))>0)found=bot;
            }
        }
        assertNotNull("An actual acceptance agent must have been created",found);return found;
    }

    JSONObject openAcceptanceChat() throws Exception {
        JSONObject bot=acceptanceBot();clickText("Team");
        waitFor("[...document.querySelectorAll('.agent-card h2')].some(e=>e.textContent==="+JSONObject.quote(bot.getString("name"))+")",15000);
        js("(()=>{const card=[...document.querySelectorAll('.agent-card')].find(x=>x.querySelector('h2')?.textContent==="+JSONObject.quote(bot.getString("name"))+");[...card.querySelectorAll('button')].find(x=>x.textContent.includes('Chat öffnen')).click();return true;})()");
        waitFor("!!document.querySelector('textarea[aria-label=Nachricht]')",15000);return bot;
    }

    void proxy(String operation) throws Exception {
        Net.Result r=Net.request("acceptance-fault","http://127.0.0.1:19890/"+operation,"POST",null,new byte[0]);
        assertEquals(200,r.status());
    }

    JSONObject proxyStats() throws Exception {
        Net.Result r=Net.request("acceptance-fault-proof","http://127.0.0.1:19890/","GET",null,null);
        assertEquals(200,r.status());return r.json();
    }

    int messagesWithContent(String channel,String content) throws Exception {
        JSONObject history=Net.authenticated("acceptance-history",session(),"/api/v0/channels/"+channel+"/history?limit=80");
        int count=0;for(int i=0;i<history.getJSONArray("messages").length();i++)if(content.equals(history.getJSONArray("messages").getJSONObject(i).optString("content")))count++;return count;
    }

    void screenshot(String name) throws Exception {
        CountDownLatch painted=new CountDownLatch(1);
        scenario.onActivity(activity->{
            var web=activity.getBridge().getWebView();
            web.postVisualStateCallback(SystemClock.uptimeMillis(),new android.webkit.WebView.VisualStateCallback(){
                @Override public void onComplete(long id){
                    // A JS/animation callback can precede SurfaceFlinger receiving
                    // the frame after Activity recreation. Wait for its commit.
                    if(android.os.Build.VERSION.SDK_INT>=29){
                        web.getViewTreeObserver().registerFrameCommitCallback(painted::countDown);
                        web.invalidate();
                    }else{web.invalidate();web.postOnAnimation(()->web.postOnAnimation(painted::countDown));}
                }
            });
        });
        assertTrue("The current WebView frame must be rendered before capturing it",painted.await(10,TimeUnit.SECONDS));
        SystemClock.sleep(300);
        File dir=new File(instrumentation.getTargetContext().getExternalFilesDir(null),"acceptance");dir.mkdirs();
        Bitmap bitmap=instrumentation.getUiAutomation().takeScreenshot();
        if(bitmap!=null){try(OutputStream out=new FileOutputStream(new File(dir,name+".png"))){bitmap.compress(Bitmap.CompressFormat.PNG,100,out);}finally{bitmap.recycle();}}
    }

    JSONObject session() throws Exception {
        String stored = new Vault(instrumentation.getTargetContext()).read("session");
        assertNotNull("The actual app must create its encrypted session",stored);
        return new JSONObject(stored);
    }

    org.json.JSONArray serverArray(String path) throws Exception {
        JSONObject s=session();
        Net.Result result=Net.request("acceptance-array",s.getString("baseUrl")+path,"GET",
            new JSONObject().put("Authorization","Bearer "+s.getString("token")),null);
        assertEquals("Actual server array request must succeed",200,result.status());
        return new org.json.JSONArray(result.text());
    }

    void loginIfNeeded() throws Exception {
        // Decrypting the persisted session is asynchronous. A mounted React root
        // can still show its startup spinner before either screen is ready.
        waitFor("!!document.querySelector('.setup') || !!document.querySelector('.bottom-nav')",30000);
        if("true".equals(js("!!document.querySelector('.setup')"))){
            waitFor("document.querySelector('.setup')?.dataset.step !== 'loading'",10000);
            if("0".equals(js("document.querySelector('.setup').dataset.step")))clickText("Einrichtung starten");
            if("1".equals(js("document.querySelector('.setup').dataset.step")))clickText("Weiter");
            if("2".equals(js("document.querySelector('.setup').dataset.step")))clickText("Verstanden und weiter");
            if("3".equals(js("document.querySelector('.setup').dataset.step")))clickText("Mein Server ist bereit");
            fillLabel("Serveradresse",input.getString("serverUrl"));
            fillLabel("Benutzername",input.getString("username"));
            fillLabel("Passwort",input.getString("password"));
            clickText("Mit meinem Team verbinden");
        }
        waitFor("!!document.querySelector('.bottom-nav')",60000);
    }

    @Override public void close(){scenario.close();}
}
