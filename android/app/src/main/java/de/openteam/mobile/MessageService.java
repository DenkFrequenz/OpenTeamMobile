package de.openteam.mobile;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.os.*;
import androidx.core.app.NotificationCompat;
import org.json.*;
import java.math.BigInteger;
import java.util.*;

/** User-enabled direct receiver; no FCM, analytics, polling relay, or external account. */
public final class MessageService extends Service {
    private String tr(String source){return AppLanguage.text(this,source);}

    static final String STOP="de.openteam.mobile.STOP_RECEIVER";
    private static final String CONNECTION="openteam-connection",MESSAGES="openteam-messages";
    private static final int SERVICE_ID=7001;
    private volatile boolean running;
    private Thread worker;
    private final String requestId="background-receiver";
    private SharedPreferences prefs;
    private NotificationManager manager;
    @Override public void onCreate(){super.onCreate();prefs=getSharedPreferences("receiver",0);manager=getSystemService(NotificationManager.class);
        updateChannels();
    }
    private void updateChannels(){
        NotificationChannel connection=new NotificationChannel(CONNECTION,tr("Hintergrundempfang"),NotificationManager.IMPORTANCE_LOW);connection.setDescription(tr("Zeigt die direkte Verbindung zu deinem OpenTeam-Server."));manager.createNotificationChannel(connection);
        NotificationChannel messages=new NotificationChannel(MESSAGES,tr("Nachrichten deiner Agenten"),NotificationManager.IMPORTANCE_DEFAULT);messages.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);manager.createNotificationChannel(messages);
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if((intent!=null&&STOP.equals(intent.getAction()))||!prefs.getBoolean("enabled",false)){prefs.edit().putBoolean("enabled",false).apply();stopSelf();return START_NOT_STICKY;}
        updateChannels();
        Notification n=connectionNotification(prefs.getBoolean("connected",false)?tr("Direkt mit deinem Server verbunden"):tr("Verbindung wird aufgebaut …"));
        if(Build.VERSION.SDK_INT>=34)startForeground(SERVICE_ID,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);else startForeground(SERVICE_ID,n);
        if(!running){running=true;worker=new Thread(this::receive,"openteam-message-receiver");worker.start();}return START_STICKY;
    }
    private PendingIntent open(String channel){Intent intent=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);if(channel!=null)intent.putExtra("channelId",channel);return PendingIntent.getActivity(this,channel==null?0:channel.hashCode(),intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
    private Notification connectionNotification(String text){
        PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,MessageService.class).setAction(STOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this,CONNECTION).setSmallIcon(R.drawable.ic_notification).setContentTitle(tr("Open Team Mobile · Hintergrundempfang")).setContentText(text).setOngoing(true).setOnlyAlertOnce(true).setContentIntent(open(null)).addAction(0,tr("Beenden"),stop).setCategory(NotificationCompat.CATEGORY_SERVICE).build();
    }
    private void connection(boolean connected,String message){if(!running||!prefs.getBoolean("enabled",false))return;prefs.edit().putBoolean("connected",connected).apply();manager.notify(SERVICE_ID,connectionNotification(message));}
    private static BigInteger number(String value){try{return new BigInteger(value);}catch(Exception e){return BigInteger.ZERO;}}
    private void receive(){int backoff=1500;Vault vault=new Vault(this);String attemptSession=null;
        while(running&&prefs.getBoolean("enabled",false))try{
            String stored=vault.read("session");attemptSession=stored;if(stored==null){prefs.edit().putBoolean("enabled",false).apply();break;}JSONObject session=new JSONObject(stored);
            String identity=MessageNotifications.identity(session);
            JSONObject initial=Net.authenticated(requestId,session,"/api/v0/client-bootstrap");
            if(!stored.equals(vault.read("session")))continue;
            deliver(initial,identity);String cursor=initial.getString("cursor");backoff=1500;connection(true,tr("Direkt mit deinem Server verbunden"));
            while(running&&prefs.getBoolean("enabled",false)){
                JSONObject batch=Net.authenticated(requestId,session,"/api/v0/events/poll?after="+cursor+"&waitMs=25000");if(!stored.equals(vault.read("session")))break;prefs.edit().putLong("lastContact",System.currentTimeMillis()).putBoolean("connected",true).apply();
                JSONArray events=batch.getJSONArray("events");if(events.length()==0)continue;
                for(int i=0;i<events.length();i++){String seq=events.getJSONObject(i).getString("sequence");if(number(seq).compareTo(number(cursor))>0)cursor=seq;}
                JSONObject bootstrap=Net.authenticated(requestId,session,"/api/v0/client-bootstrap");if(!stored.equals(vault.read("session")))break;deliver(bootstrap,identity);
            }
        }catch(Net.AuthException e){try{if(!Objects.equals(attemptSession,vault.read("session")))continue;}catch(Exception ignored){}prefs.edit().putBoolean("enabled",false).putBoolean("connected",false).apply();manager.notify(7002,new NotificationCompat.Builder(this,MESSAGES).setSmallIcon(R.drawable.ic_notification).setContentTitle(tr("Open Team Mobile erneut anmelden")).setContentText(tr("Deine Server-Anmeldung ist abgelaufen.")).setContentIntent(open(null)).setAutoCancel(true).build());break;
        }catch(Exception e){if(!running)break;connection(false,tr("Verbindung unterbrochen · neuer Versuch folgt"));try{Thread.sleep(backoff);}catch(InterruptedException ignored){}backoff=Math.min(backoff*2,30000);}
        running=false;stopSelf();
    }
    private void deliver(JSONObject snapshot,String identity) throws Exception {
        synchronized(MessageNotifications.LOCK){
        if(!running||!prefs.getBoolean("enabled",false))return;
        JSONArray channels=snapshot.getJSONArray("channels"),bots=snapshot.getJSONArray("bots");Set<String> muted=new HashSet<>();for(int i=0;i<bots.length();i++){JSONObject b=bots.getJSONObject(i);if(!b.optBoolean("notificationsEnabled",true))muted.add(b.getString("id"));}
        String key="cursor-"+identity;BigInteger last=number(prefs.getString(key,"0")),max=last;boolean first=!prefs.contains(key);
        for(int i=0;i<channels.length();i++){
            JSONObject c=channels.getJSONObject(i),state=c.optJSONObject("notificationState");if(state==null)continue;String channel=c.getString("id");
            JSONObject readState=MessageNotifications.syncRead(this,identity,channel,state.optString("lastReadSequence"),state.optString("lastReadNotificationSequence"));
            boolean active=MainActivity.foreground&&channel.equals(prefs.getString("activeChannel",""));
            if(active)MessageNotifications.cancelChannel(this,channel);
            JSONArray ns=state.optJSONArray("notifications");if(ns==null)continue;
            boolean anyUnread=false;
            for(int j=0;j<ns.length();j++){
                JSONObject n=ns.getJSONObject(j);
                if(!MessageNotifications.isRead(n.optString("kind"),n.optString("messageSequence"),n.optString("notificationSequence"),readState.optString("lastReadSequence"),readState.optString("lastReadNotificationSequence"))&&!muted.contains(n.optString("botId")))anyUnread=true;
            }
            if(!anyUnread)MessageNotifications.cancelChannel(this,channel);
            for(int j=0;j<ns.length();j++){
                JSONObject n=ns.getJSONObject(j);BigInteger seq=number(n.optString("notificationSequence"));if(seq.compareTo(max)>0)max=seq;
                boolean read=MessageNotifications.isRead(n.optString("kind"),n.optString("messageSequence"),n.optString("notificationSequence"),readState.optString("lastReadSequence"),readState.optString("lastReadNotificationSequence"));
                if(first||seq.compareTo(last)<=0||read||muted.contains(n.optString("botId")))continue;
                if(active)continue;
                Notification publicView=new NotificationCompat.Builder(this,MESSAGES).setSmallIcon(R.drawable.ic_notification).setContentTitle(getString(R.string.app_name)).setContentText(tr("Eine neue Nachricht wartet auf dich.")).build();
                Notification notification=new NotificationCompat.Builder(this,MESSAGES).setSmallIcon(R.drawable.ic_notification).setContentTitle("Open Team Mobile · "+n.optString("title",c.optString("name",tr("Dein Agent")))).setContentText(tr("Eine neue Nachricht wartet auf dich.")).setContentIntent(open(channel)).setAutoCancel(true).setOnlyAlertOnce(false).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(publicView).setCategory(NotificationCompat.CATEGORY_MESSAGE).build();
                notification.extras.putAll(MessageNotifications.metadata(channel,n));
                manager.notify(MessageNotifications.tag(identity,channel),MessageNotifications.ID,notification);
            }
        }
        prefs.edit().putString(key,max.toString()).putLong("lastContact",System.currentTimeMillis()).apply();
        }
    }
    @Override public void onDestroy(){running=false;Net.cancel(requestId);if(worker!=null)worker.interrupt();if(prefs!=null)prefs.edit().putBoolean("connected",false).apply();super.onDestroy();}
    @Override public IBinder onBind(Intent intent){return null;}
}
