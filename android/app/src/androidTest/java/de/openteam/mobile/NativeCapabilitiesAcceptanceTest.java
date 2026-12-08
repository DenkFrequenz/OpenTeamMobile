package de.openteam.mobile;

import android.os.SystemClock;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.uiautomator.By;
import androidx.test.uiautomator.Until;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

/** Exercises the release APK's actual Capacitor plugin and Android services. */
@RunWith(AndroidJUnit4.class)
public class NativeCapabilitiesAcceptanceTest {
    @Test public void storageSurvivesRecreationWithBlockedNetworkRequests() throws Exception {
        var context=androidx.test.platform.app.InstrumentationRegistry.getInstrumentation().getTargetContext();
        Vault vault=new Vault(context);String session=vault.read("session");
        // An unauthenticated screen creates no background polls of its own.
        vault.remove("session");
        var accepted=new java.util.concurrent.CountDownLatch(4);
        var sockets=new java.util.concurrent.CopyOnWriteArrayList<java.net.Socket>();
        try(var server=new java.net.ServerSocket(0);RealAppDriver app=new RealAppDriver()){
            Thread peer=new Thread(()->{try{for(int i=0;i<4;i++){sockets.add(server.accept());accepted.countDown();}}catch(java.io.IOException ignored){}});
            peer.setDaemon(true);peer.start();
            String url="https://127.0.0.1:"+server.getLocalPort()+"/unresponsive-tls-peer";
            app.js("(()=>{for(let i=0;i<4;i++)window.Capacitor.Plugins.OpenTeamMobile.request({id:'blocked-'+i,url:"+org.json.JSONObject.quote(url)+",method:'GET',headers:{}}).catch(()=>{});return true;})()");
            assertTrue("All four real network workers must be waiting on the unresponsive peer",accepted.await(15,java.util.concurrent.TimeUnit.SECONDS));
            app.js("(()=>{window.Capacitor.Plugins.OpenTeamMobile.write({key:'storage-recreation-probe',value:'durable while the network is blocked'});return true;})()");
            app.scenario.recreate();
            app.waitFor("!!window.Capacitor?.Plugins?.OpenTeamMobile",15000);
            app.js("(()=>{window.Capacitor.Plugins.OpenTeamMobile.read({key:'storage-recreation-probe'}).then(r=>window.storageProbe=r.value);return true;})()");
            app.waitFor("window.storageProbe==='durable while the network is blocked'",10000);
        }finally{
            for(var socket:sockets)try{socket.close();}catch(java.io.IOException ignored){}
            vault.remove("storage-recreation-probe");
            if(session!=null)vault.write("session",session);
        }
    }

    @Test public void microphonePermissionRecordingAndInterruption() throws Exception {
        try(RealAppDriver app=new RealAppDriver()){
            app.js("(()=>{window.recordingCheck={};window.Capacitor.Plugins.OpenTeamMobile.startRecording().then(()=>window.recordingCheck.started=true).catch(e=>window.recordingCheck.error=String(e));return true;})()");
            if(androidx.core.content.ContextCompat.checkSelfPermission(app.instrumentation.getTargetContext(),android.Manifest.permission.RECORD_AUDIO)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
                var allow=app.device.wait(Until.findObject(By.res("com.android.permissioncontroller","permission_allow_foreground_only_button").enabled(true)),20000);
                assertNotNull("Android must show the microphone permission choice",allow);
                SystemClock.sleep(500);allow.click();
            }
            app.waitFor("window.recordingCheck.started===true || !!window.recordingCheck.error",20000);
            assertEquals("Microphone must start: "+app.js("JSON.stringify(window.recordingCheck)"),"true",app.js("window.recordingCheck.started===true"));
            SystemClock.sleep(1500);
            app.js("(()=>{window.Capacitor.Plugins.OpenTeamMobile.stopRecording({discard:false}).then(r=>window.recordingCheck.result={length:r.base64?.length,type:r.mimeType}).catch(e=>window.recordingCheck.error=String(e));return true;})()");
            app.waitFor("window.recordingCheck.result?.length>100 && window.recordingCheck.result.type==='audio/mp4'",20000);
            app.js("(()=>{window.recordingCheck={};window.Capacitor.Plugins.OpenTeamMobile.addListener('recordingInterrupted',()=>window.recordingCheck.interrupted=true);window.Capacitor.Plugins.OpenTeamMobile.startRecording().then(()=>window.recordingCheck.started=true);return true;})()");
            app.waitFor("window.recordingCheck.started===true",15000);
            SystemClock.sleep(1200);
            app.scenario.moveToState(androidx.lifecycle.Lifecycle.State.CREATED);
            app.scenario.moveToState(androidx.lifecycle.Lifecycle.State.RESUMED);
            app.waitFor("window.recordingCheck.interrupted===true",15000);
        }
    }

    @Test public void tlsRejectsWrongHostname() throws Exception {
        try {
            Net.request("acceptance-wrong-host","https://10.0.2.2:18787/health","GET",null,null);
            fail("A valid CA must never bypass the certificate hostname check");
        } catch(javax.net.ssl.SSLException expected) { /* Required rejection, no trust override. */ }
    }
}
