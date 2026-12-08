package de.openteam.mobile;
import android.content.*;
import androidx.core.content.ContextCompat;
public final class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context,Intent intent){if((Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())||Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction()))&&context.getSharedPreferences("receiver",0).getBoolean("enabled",false)){
        try{ContextCompat.startForegroundService(context,new Intent(context,MessageService.class));}catch(RuntimeException ignored){context.getSharedPreferences("receiver",0).edit().putBoolean("connected",false).apply();}
    }}
}
