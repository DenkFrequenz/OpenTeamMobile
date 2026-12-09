package de.openteam.mobile;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.StatusBarNotification;
import org.json.JSONObject;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/** Serializes delivery and read receipts, including stale in-flight server snapshots. */
final class MessageNotifications {
    static final Object LOCK = new Object();
    static final String CHANNEL = "openteam-messages";
    static final int ID = 1;

    static BigInteger number(String value) {
        try { return new BigInteger(value); } catch (Exception ignored) { return BigInteger.ZERO; }
    }
    static String identity(JSONObject session) throws Exception {
        return UUID.nameUUIDFromBytes((session.getString("baseUrl") + session.getJSONObject("user").getString("id")).getBytes(StandardCharsets.UTF_8)).toString();
    }
    static String tag(String identity, String channel) { return "message:" + identity + ":" + channel; }
    static boolean isRead(String kind, String message, String notification, String readMessage, String readNotification) {
        return "reaction".equals(kind)
            ? number(notification).compareTo(number(readNotification)) <= 0
            : number(message).compareTo(number(readMessage)) <= 0;
    }
    static void active(Context context, String channel) {
        synchronized (LOCK) {
            context.getSharedPreferences("receiver", 0).edit().putString("activeChannel", channel == null ? "" : channel).apply();
            if (MainActivity.foreground && channel != null && !channel.isEmpty()) cancelChannel(context, channel);
        }
    }
    static void cancelChannel(Context context, String channel) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        for (StatusBarNotification posted : manager.getActiveNotifications()) {
            Notification n = posted.getNotification();
            if (!CHANNEL.equals(n.getChannelId())) continue;
            boolean matching = channel.equals(n.extras.getString("otChannel"));
            // Migrate notifications posted by app versions before channel tags existed.
            boolean legacy = posted.getTag() == null && posted.getId() == channel.hashCode();
            if (matching || legacy) manager.cancel(posted.getTag(), posted.getId());
        }
    }
    static JSONObject syncRead(Context context, String identity, String channel, String message, String notification) throws Exception {
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences("receiver", 0);
            String prefix = tag(identity, channel);
            String readMessage = number(message).max(number(prefs.getString(prefix + ":read", "0"))).toString();
            String readNotification = number(notification).max(number(prefs.getString(prefix + ":activity", "0"))).toString();
            prefs.edit().putString(prefix + ":read", readMessage).putString(prefix + ":activity", readNotification).apply();
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            for (StatusBarNotification posted : manager.getActiveNotifications()) {
                if (!prefix.equals(posted.getTag())) continue;
                Bundle info = posted.getNotification().extras;
                if (isRead(info.getString("otKind"), info.getString("otMessage"), info.getString("otSequence"), readMessage, readNotification))
                    manager.cancel(posted.getTag(), posted.getId());
            }
            return new JSONObject().put("lastReadSequence", readMessage).put("lastReadNotificationSequence", readNotification);
        }
    }
    static Bundle metadata(String channel, JSONObject notification) {
        Bundle info = new Bundle();
        info.putString("otChannel", channel);
        info.putString("otKind", notification.optString("kind"));
        info.putString("otMessage", notification.optString("messageSequence"));
        info.putString("otSequence", notification.optString("notificationSequence"));
        return info;
    }
}
