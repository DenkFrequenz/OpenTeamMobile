package de.openteam.mobile;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import java.util.Locale;
import androidx.core.content.ContextCompat;

/** App-owned copy follows the language saved by the authenticated settings view. */
final class AppLanguage {
    static String get(Context context) {return context.getSharedPreferences("app-language",0).getString("language","de");}
    @android.annotation.SuppressLint("ApplySharedPref") // Called on the storage executor; acknowledge durable saves only.
    static void set(Context context,String language) {
        if(!language.equals("de")&&!language.equals("en"))throw new IllegalArgumentException("Invalid language");
        if(language.equals(get(context)))return;
        if(!context.getSharedPreferences("app-language",0).edit().putString("language",language).commit())
            throw new IllegalStateException("Language could not be saved");
        if(context.getSharedPreferences("receiver",0).getBoolean("enabled",false)) {
            try {ContextCompat.startForegroundService(context,new Intent(context,MessageService.class));}
            catch(RuntimeException ignored) { /* The next receiver start uses the saved language. */ }
        }
    }
    static Context wrap(Context context) {
        Configuration configuration=new Configuration(context.getResources().getConfiguration());
        configuration.setLocale(Locale.forLanguageTag(get(context)));
        return context.createConfigurationContext(configuration);
    }
    static String text(Context context,String source) {
        if(!"en".equals(get(context)))return source;
        return switch(source) {
            case "Hintergrundempfang" -> "Background messages";
            case "Zeigt die direkte Verbindung zu deinem OpenTeam-Server." -> "Shows the direct connection to your OpenTeam server.";
            case "Nachrichten deiner Agenten" -> "Messages from your agents";
            case "Verbindung wird aufgebaut …" -> "Connecting …";
            case "Open Team Mobile · Hintergrundempfang" -> "Open Team Mobile · Background messages";
            case "Beenden" -> "Stop";
            case "Direkt mit deinem Server verbunden" -> "Connected directly to your server";
            case "Open Team Mobile erneut anmelden" -> "Sign in to Open Team Mobile again";
            case "Deine Server-Anmeldung ist abgelaufen." -> "Your server session has expired.";
            case "Verbindung unterbrochen · neuer Versuch folgt" -> "Connection lost · retrying shortly";
            case "Eine neue Nachricht wartet auf dich." -> "You have a new message.";
            case "Dein Agent" -> "Your agent";
            case "Datei konnte nicht geöffnet werden" -> "The file could not be opened";
            case "Zurück" -> "Back";
            case "Mehr" -> "More";
            case "PDF speichern oder teilen" -> "Save or share PDF";
            case "Speichern" -> "Save";
            case "Teilen" -> "Share";
            case "PDF teilen" -> "Share PDF";
            case "PDF-Seite. Mit zwei Fingern vergrößern, mit einem Finger verschieben." -> "PDF page. Pinch to zoom and drag to pan.";
            case "Vorherige" -> "Previous";
            case "Nächste" -> "Next";
            case "Ungültiger Dateipfad" -> "Invalid file path";
            case "Das HTTPS-Zertifikat konnte nicht geprüft werden." -> "The HTTPS certificate could not be verified.";
            case "Die Serververbindung hat das Zeitlimit erreicht." -> "The server connection timed out.";
            case "Die Aktion konnte nicht abgeschlossen werden." -> "The action could not be completed.";
            case "Diese App-Ansicht wurde geschlossen." -> "This app view has been closed.";
            case "Bitte Benachrichtigungen in den Android-Einstellungen erlauben." -> "Please allow notifications in Android settings.";
            case "Bitte unter Android-Einstellungen → Apps → Open Team Mobile → Akku den Hintergrundbetrieb erlauben." -> "Please allow background activity under Android Settings → Apps → Open Team Mobile → Battery.";
            case "Datei zu groß" -> "File too large";
            case "Datei öffnen oder teilen" -> "Open or share file";
            case "Bitte zuerst den geöffneten Speicherdialog abschließen." -> "Please finish the open save dialog first.";
            case "Speichern abgebrochen." -> "Save cancelled.";
            case "Datei konnte nicht gespeichert werden." -> "The file could not be saved.";
            case "Bitte den Mikrofonzugriff erlauben, um eine Sprachnachricht aufzunehmen." -> "Please allow microphone access to record a voice message.";
            case "Es läuft bereits eine Aufnahme." -> "A recording is already in progress.";
            case "Die Aufnahme war zu kurz. Bitte erneut versuchen." -> "The recording was too short. Please try again.";
            case "Bitte insgesamt höchstens 50 MB gleichzeitig teilen." -> "Please share no more than 50 MB at a time.";
            case "Ungültiger Speicherschlüssel" -> "Invalid storage key";
            case "Speicherdaten ungültig" -> "Invalid stored data";
            case "Lokaler Speicher ist zu groß" -> "Local storage is too large";
            case "Datei oder Antwort überschreitet das Größenlimit" -> "The file or response exceeds the size limit";
            case "Ungültiger Header" -> "Invalid header";
            default -> source;
        };
    }
}
