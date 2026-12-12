package de.openteam.mobile;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.WebView;
import com.getcapacitor.*;
import org.json.*;
import java.util.*;

public class MainActivity extends BridgeActivity {
    private String tr(String source){return AppLanguage.text(this,source);}

    static volatile boolean foreground;
    private Intent incoming;
    @Override public void onCreate(Bundle state){registerPlugin(OpenTeamMobilePlugin.class);registerPlugin(ReadAloudPlugin.class);super.onCreate(state);WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);receive(getIntent());
        // Capacitor SystemBars handles keyboard/safe-area insets, including older WebViews.
        FileCleanup.clean(this);
    }
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);receive(intent);}
    private void receive(Intent intent){if(intent==null)return;String channel=intent.getStringExtra("channelId");
        if(channel!=null){pluginEvent("notificationOpen",new JSObject().put("channelId",channel));intent.removeExtra("channelId");}
        if(Intent.ACTION_SEND.equals(intent.getAction())||Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())){synchronized(this){incoming=intent;}pluginEvent("shared",new JSObject());}
    }
    private void pluginEvent(String name,JSObject data){PluginHandle handle=bridge==null?null:bridge.getPlugin("OpenTeamMobile");if(handle!=null)((OpenTeamMobilePlugin)handle.getInstance()).announce(name,data);}
    @Override public void onResume(){super.onResume();foreground=true;}
    @Override public void onPause(){foreground=false;super.onPause();}
    @SuppressWarnings("deprecation") JSObject consumeIncoming() throws Exception {
        Intent intent;synchronized(this){intent=incoming;incoming=null;}if(intent==null)return new JSObject();
        try {
        JSObject result=new JSObject();CharSequence text=intent.getCharSequenceExtra(Intent.EXTRA_TEXT);if(text!=null)result.put("text",text.toString());
        ArrayList<Uri> uris=new ArrayList<>();if(Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())){ArrayList<Uri> multiple=intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);if(multiple!=null)uris.addAll(multiple);}else{Uri one=intent.getParcelableExtra(Intent.EXTRA_STREAM);if(one!=null)uris.add(one);}
        if(uris.size()>20)throw new IllegalArgumentException("Maximal 20 Dateien gleichzeitig teilen.");JSONArray files=new JSONArray();long total=0;
        for(Uri uri:uris){if(!"content".equals(uri.getScheme()))throw new IllegalArgumentException("Nur Dateien aus einem Android-Dateianbieter sind erlaubt.");
            String name="Datei",mime=getContentResolver().getType(uri);try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst())name=c.getString(0);}
            byte[] data=Net.read(getContentResolver().openInputStream(uri),25*1024*1024);total+=data.length;if(total>50*1024*1024)throw new IllegalArgumentException(tr("Bitte insgesamt höchstens 50 MB gleichzeitig teilen."));
            files.put(new JSONObject().put("name",OpenTeamMobilePlugin.cleanName(name)).put("mimeType",mime==null?"application/octet-stream":mime).put("base64",Base64.encodeToString(data,Base64.NO_WRAP)));
        }
        result.put("files",files);return result;
        } catch(Exception e) {synchronized(this){if(incoming==null)incoming=intent;}throw e;}
    }
}
