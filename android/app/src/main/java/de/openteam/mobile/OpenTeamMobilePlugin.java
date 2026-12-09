package de.openteam.mobile;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.media.MediaRecorder;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

@CapacitorPlugin(name="OpenTeamMobile", permissions={
    @Permission(alias="microphone",strings={Manifest.permission.RECORD_AUDIO}),
    @Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS})
})
public class OpenTeamMobilePlugin extends Plugin {
    private String tr(String source){return AppLanguage.text(getContext(),source);}

    private final ExecutorService executor=Executors.newFixedThreadPool(4);
    // Storage must neither queue behind long HTTP polls nor be cancelled when
    // Android recreates an Activity. Reads in the new Activity follow old writes.
    private static final ExecutorService storageExecutor=Executors.newSingleThreadExecutor();
    private Vault vault;
    private Integer computerOrientation;
    private MediaRecorder recorder;
    private File recording;
    private final java.util.concurrent.atomic.AtomicReference<byte[]> pendingFile=new java.util.concurrent.atomic.AtomicReference<>();
    @Override public void load(){vault=new Vault(getContext());}
    private interface Job{void run() throws Exception;}
    private void background(PluginCall call,Job job){
        try {
            executor.execute(()->{try{job.run();}catch(Exception e){call.reject(safeError(e));}});
        } catch(RejectedExecutionException e) {
            // A bridge call may already be queued when Android destroys its Activity.
            // Reject that old call instead of crashing the process (including the new Activity).
            call.reject(tr("Diese App-Ansicht wurde geschlossen."),"VIEW_CLOSED");
        }
    }
    private void storage(PluginCall call,Job job){storageExecutor.execute(()->{try{job.run();}catch(Exception e){call.reject(safeError(e));}});}
    private String safeError(Exception e){if(e instanceof javax.net.ssl.SSLException)return tr("Das HTTPS-Zertifikat konnte nicht geprüft werden.");if(e instanceof java.net.SocketTimeoutException)return tr("Die Serververbindung hat das Zeitlimit erreicht.");return e.getMessage()!=null?tr(e.getMessage()):tr("Die Aktion konnte nicht abgeschlossen werden.");}

    @PluginMethod public void request(PluginCall call){background(call,()->{
        String address=call.getString("url"),method=call.getString("method","GET"),id=call.getString("id",UUID.randomUUID().toString());
        String body=call.getString("body");byte[] bytes=body==null?null:call.getBoolean("base64",false)?Base64.decode(body,Base64.DEFAULT):body.getBytes(StandardCharsets.UTF_8);
        Net.Result r=Net.request(id,address,method,call.getObject("headers",new JSObject()),bytes);
        boolean binary=!(r.headers().getOrDefault("content-type","").contains("json")||r.headers().getOrDefault("content-type","").startsWith("text/"));
        JSObject result=new JSObject();result.put("status",r.status());result.put("headers",new JSONObject(r.headers()));result.put("base64",binary);result.put("body",binary?Base64.encodeToString(r.body(),Base64.NO_WRAP):r.text());call.resolve(result);
    });}
    @PluginMethod public void computerDisplay(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                Activity activity=getActivity();
                var bars=androidx.core.view.WindowCompat.getInsetsController(activity.getWindow(),activity.getWindow().getDecorView());
                if (call.getBoolean("active",false)) {
                    if(computerOrientation==null) computerOrientation=activity.getRequestedOrientation();
                    String orientation=call.getString("orientation","");
                    if("landscape".equals(orientation)) activity.setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                    else if("portrait".equals(orientation)) activity.setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT);
                    bars.setSystemBarsBehavior(androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    bars.hide(androidx.core.view.WindowInsetsCompat.Type.systemBars());
                    activity.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    if(computerOrientation!=null) activity.setRequestedOrientation(computerOrientation);
                    computerOrientation=null;
                    bars.show(androidx.core.view.WindowInsetsCompat.Type.systemBars());
                    activity.getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
                call.resolve();
            } catch(Exception e) {call.reject(safeError(e));}
        });
    }
    @PluginMethod public void cancel(PluginCall call){Net.cancel(call.getString("id",""));call.resolve();}
    @PluginMethod public void read(PluginCall call){storage(call,()->{JSObject r=new JSObject();String value=vault.read(call.getString("key"));if(value!=null)r.put("value",value);call.resolve(r);});}
    @PluginMethod public void write(PluginCall call){storage(call,()->{String key=call.getString("key");String value=call.getString("value","");vault.write(key,value);if("language".equals(key)&&(value.equals("\"de\"")||value.equals("\"en\"")))AppLanguage.set(getContext(),value.substring(1,3));if("session".equals(key))Net.cancel("background-receiver");call.resolve();});}
    @PluginMethod public void remove(PluginCall call){storage(call,()->{vault.remove(call.getString("key"));call.resolve();});}
    @PluginMethod public void logout(PluginCall call){storage(call,()->{getContext().getSharedPreferences("receiver",0).edit().clear().apply();getContext().stopService(new Intent(getContext(),MessageService.class));Net.cancel("background-receiver");getContext().getSystemService(android.app.NotificationManager.class).cancelAll();vault.remove("session");call.resolve();});}
    @PluginMethod public void activeChannel(PluginCall call){MessageNotifications.active(getContext(),call.getString("channelId",""));call.resolve();}
    @PluginMethod public void channelRead(PluginCall call){storage(call,()->{
        String stored=vault.read("session");
        if(stored!=null){JSONObject session=new JSONObject(stored);
            // A receipt finishing after logout or a server switch belongs to the old account.
            if(session.getString("baseUrl").equals(call.getString("baseUrl"))&&session.getJSONObject("user").getString("id").equals(call.getString("userId")))
                MessageNotifications.syncRead(getContext(),MessageNotifications.identity(session),call.getString("channelId",""),call.getString("lastReadSequence","0"),call.getString("lastReadNotificationSequence","0"));
        }
        call.resolve();
    });}

    private JSObject status(){
        var prefs=getContext().getSharedPreferences("receiver",0);PowerManager power=(PowerManager)getContext().getSystemService(Context.POWER_SERVICE);
        JSObject result=new JSObject();result.put("enabled",prefs.getBoolean("enabled",false));result.put("connected",prefs.getBoolean("connected",false)&&System.currentTimeMillis()-prefs.getLong("lastContact",0)<90000);result.put("lastContact",prefs.getLong("lastContact",0));result.put("batteryExempt",power.isIgnoringBatteryOptimizations(getContext().getPackageName()));result.put("notificationPermission",Build.VERSION.SDK_INT<33||getPermissionState("notifications")==PermissionState.GRANTED);return result;
    }
    @PluginMethod public void notificationStatus(PluginCall call){call.resolve(status());}
    @PluginMethod public void notifications(PluginCall call){
        if(call.getBoolean("enabled",false)&&Build.VERSION.SDK_INT>=33&&getPermissionState("notifications")!=PermissionState.GRANTED){requestPermissionForAlias("notifications",call,"notificationResult");return;}setNotifications(call);
    }
    @PermissionCallback private void notificationResult(PluginCall call){if(getPermissionState("notifications")!=PermissionState.GRANTED){call.reject(tr("Bitte Benachrichtigungen in den Android-Einstellungen erlauben."));return;}setNotifications(call);}
    private void setNotifications(PluginCall call){try{boolean enabled=call.getBoolean("enabled",false);getContext().getSharedPreferences("receiver",0).edit().putBoolean("enabled",enabled).apply();Intent intent=new Intent(getContext(),MessageService.class);if(enabled)ContextCompat.startForegroundService(getContext(),intent);else getContext().stopService(intent);call.resolve(status());}catch(Exception e){getContext().getSharedPreferences("receiver",0).edit().putBoolean("enabled",false).apply();call.reject(safeError(e));}}
    @PluginMethod public void openBatterySettings(PluginCall call){try{Intent intent=new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);getActivity().startActivity(intent);call.resolve();}catch(Exception e){call.reject(tr("Bitte unter Android-Einstellungen → Apps → Open Team Mobile → Akku den Hintergrundbetrieb erlauben."));}}

    @PluginMethod public void previewPdf(PluginCall call){background(call,()->{
        byte[] bytes=Base64.decode(call.getString("base64",""),Base64.DEFAULT);if(bytes.length>Net.MAX_BYTES)throw new IOException(tr("Datei zu groß"));
        File dir=new File(getContext().getCacheDir(),"exports");dir.mkdirs();File target=File.createTempFile("pdf-",".pdf",dir);
        try(FileOutputStream out=new FileOutputStream(target)){out.write(bytes);}
        Intent intent=new Intent(getContext(),PdfActivity.class).putExtra("file",target.getName()).putExtra("name",cleanName(call.getString("name","Dokument.pdf")));
        getActivity().runOnUiThread(()->{getActivity().startActivity(intent);call.resolve();});
    });}
    @PluginMethod public void saveFile(PluginCall call){background(call,()->{
        byte[] bytes=Base64.decode(call.getString("base64",""),Base64.DEFAULT);if(bytes.length>Net.MAX_BYTES)throw new IOException(tr("Datei zu groß"));
        String name=cleanName(call.getString("name","Datei")),mime=call.getString("mimeType","application/octet-stream");
        if(call.getBoolean("share",false)){
            File dir=new File(getContext().getCacheDir(),"exports");dir.mkdirs();File target=new File(dir,UUID.randomUUID()+"-"+name);try(FileOutputStream out=new FileOutputStream(target)){out.write(bytes);}
            Uri uri=FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".fileprovider",target);
            Intent share=new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().runOnUiThread(()->{getActivity().startActivity(Intent.createChooser(share,tr("Datei öffnen oder teilen")));call.resolve();});
        }else{
            if(!pendingFile.compareAndSet(null,bytes))throw new IOException(tr("Bitte zuerst den geöffneten Speicherdialog abschließen."));
            Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE,name);
            getActivity().runOnUiThread(()->{try{startActivityForResult(call,intent,"fileSaved");}catch(Exception e){pendingFile.compareAndSet(bytes,null);call.reject(safeError(e));}});
        }
    });}
    @ActivityCallback private void fileSaved(PluginCall call,ActivityResult result){byte[] data=pendingFile.getAndSet(null);if(call==null)return;if(result.getResultCode()!=Activity.RESULT_OK||result.getData()==null){call.reject(tr("Speichern abgebrochen."));return;}background(call,()->{try(OutputStream out=getContext().getContentResolver().openOutputStream(result.getData().getData())){if(out==null||data==null)throw new IOException(tr("Datei konnte nicht gespeichert werden."));out.write(data);}call.resolve();});}
    static String cleanName(String name){String safe=name.replaceAll("[\\\\/\\p{Cntrl}]","_");return safe.trim().isEmpty()?"Datei":safe.substring(0,Math.min(safe.length(),180));}
    @PluginMethod public void takeShared(PluginCall call){background(call,()->{call.resolve(((MainActivity)getActivity()).consumeIncoming());});}
    void announce(String event,JSObject data){notifyListeners(event,data,true);}

    @PluginMethod public void startRecording(PluginCall call){if(getPermissionState("microphone")!=PermissionState.GRANTED){requestPermissionForAlias("microphone",call,"microphoneResult");return;}beginRecording(call);}
    @PermissionCallback private void microphoneResult(PluginCall call){if(getPermissionState("microphone")==PermissionState.GRANTED)beginRecording(call);else call.reject(tr("Bitte den Mikrofonzugriff erlauben, um eine Sprachnachricht aufzunehmen."));}
    private void beginRecording(PluginCall call){try{
        if(recorder!=null)throw new IOException(tr("Es läuft bereits eine Aufnahme."));recording=File.createTempFile("voice-",".m4a",getContext().getCacheDir());
        recorder=Build.VERSION.SDK_INT>=31?new MediaRecorder(getContext()):new MediaRecorder();recorder.setAudioSource(MediaRecorder.AudioSource.MIC);recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);recorder.setAudioSamplingRate(44100);recorder.setAudioEncodingBitRate(96000);recorder.setOutputFile(recording.getAbsolutePath());recorder.setMaxDuration(305000);recorder.prepare();recorder.start();call.resolve();
    }catch(Exception e){discardRecording();call.reject(safeError(e));}}
    @PluginMethod public void stopRecording(PluginCall call){try{
        if(recorder==null){call.resolve(new JSObject());return;}boolean discard=call.getBoolean("discard",false);try{recorder.stop();}catch(RuntimeException e){if(!discard)throw new IOException(tr("Die Aufnahme war zu kurz. Bitte erneut versuchen."));}finally{recorder.release();recorder=null;}
        JSObject result=new JSObject();if(!discard&&recording!=null){result.put("base64",Base64.encodeToString(Net.read(new FileInputStream(recording),Net.MAX_BYTES),Base64.NO_WRAP));result.put("mimeType","audio/mp4");}if(recording!=null)recording.delete();recording=null;call.resolve(result);
    }catch(Exception e){discardRecording();call.reject(safeError(e));}}
    @PluginMethod public void pauseRecording(PluginCall call){try{if(recorder==null)throw new IOException(tr("Aufnahme beendet"));recorder.pause();call.resolve();}catch(Exception e){call.reject(safeError(e));}}
    @PluginMethod public void resumeRecording(PluginCall call){try{if(recorder==null)throw new IOException(tr("Aufnahme beendet"));recorder.resume();call.resolve();}catch(Exception e){call.reject(safeError(e));}}
    @PluginMethod public void recordingLevel(PluginCall call){try{JSObject result=new JSObject();result.put("level",recorder==null?0:Math.min(1.0,recorder.getMaxAmplitude()/32768.0));call.resolve(result);}catch(Exception e){call.resolve(new JSObject().put("level",0));}}
    private void discardRecording(){if(recorder!=null){try{recorder.stop();}catch(Exception ignored){}recorder.release();recorder=null;}if(recording!=null)recording.delete();recording=null;}
    @Override protected void handleOnPause(){if(recorder!=null){discardRecording();announce("recordingInterrupted",new JSObject());}}
    @Override protected void handleOnDestroy(){discardRecording();executor.shutdownNow();}
}
