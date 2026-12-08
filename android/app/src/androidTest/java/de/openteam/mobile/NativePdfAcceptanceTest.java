package de.openteam.mobile;

import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.pdf.PdfDocument;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.uiautomator.By;
import androidx.test.uiautomator.UiDevice;
import androidx.test.uiautomator.Until;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.io.*;
import java.util.regex.Pattern;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class NativePdfAcceptanceTest {
    @Test public void actualAndroidRendererPagesRotatesAndSavesDocument() throws Exception {
        Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        UiDevice device=UiDevice.getInstance(InstrumentationRegistry.getInstrumentation());
        File directory=new File(context.getCacheDir(),"exports");assertTrue(directory.isDirectory()||directory.mkdirs());
        File source=new File(directory,"acceptance-three-pages.pdf");
        PdfDocument pdf=new PdfDocument();
        try{
            Paint text=new Paint();text.setColor(Color.BLACK);text.setTextSize(24);
            for(int i=1;i<=3;i++){
                PdfDocument.Page page=pdf.startPage(new PdfDocument.PageInfo.Builder(595,842,i).create());
                page.getCanvas().drawColor(Color.WHITE);
                page.getCanvas().drawText("OpenTeam Android Abnahme - Seite "+i,40,80,text);
                page.getCanvas().drawText("Pruefsumme: 19 x 23 = 437",40,140,text);
                pdf.finishPage(page);
            }
            try(OutputStream out=new FileOutputStream(source)){pdf.writeTo(out);}
        }finally{pdf.close();}
        String exportName="OpenTeam-Abnahme-"+System.currentTimeMillis()+".pdf";
        String expected=java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(Net.read(new FileInputStream(source),Net.MAX_BYTES)));
        Intent launch=new Intent(context,PdfActivity.class).putExtra("file",source.getName()).putExtra("name",exportName);
        try(ActivityScenario<PdfActivity> activity=ActivityScenario.launch(launch)){
            assertNotNull(device.wait(Until.findObject(By.text("1 / 3")),15000));
            assertNotNull(device.wait(Until.findObject(By.text(Pattern.compile(AppLanguage.text(context,"Nächste"),Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE)).enabled(true)),15000));
            device.findObject(By.text(Pattern.compile(AppLanguage.text(context,"Nächste"),Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE))).click();
            assertNotNull(device.wait(Until.findObject(By.text("2 / 3")),10000));
            activity.recreate();
            assertNotNull(device.wait(Until.findObject(By.text("2 / 3")),15000));
            File screenshots=new File(context.getExternalFilesDir(null),"acceptance");screenshots.mkdirs();
            device.takeScreenshot(new File(screenshots,"06-native-pdf.png"));
            device.findObject(By.desc(AppLanguage.text(context,"PDF speichern oder teilen"))).click();
            assertNotNull(device.wait(Until.findObject(By.text(AppLanguage.text(context,"Speichern"))),5000));
            device.findObject(By.text(AppLanguage.text(context,"Speichern"))).click();
            var save=device.wait(Until.findObject(By.text(Pattern.compile("Save|Speichern",Pattern.CASE_INSENSITIVE))),15000);
            assertNotNull("Android document picker must open",save);save.click();
            long deadline=android.os.SystemClock.elapsedRealtime()+20000;boolean verified=false;
            do {
                try(android.os.ParcelFileDescriptor result=InstrumentationRegistry.getInstrumentation().getUiAutomation().executeShellCommand("sha256sum /sdcard/Download/"+exportName);
                    InputStream in=new android.os.ParcelFileDescriptor.AutoCloseInputStream(result)){
                    verified=new String(Net.read(in,4096),java.nio.charset.StandardCharsets.UTF_8).startsWith(expected);
                }
                if(!verified)android.os.SystemClock.sleep(250);
            }while(!verified&&android.os.SystemClock.elapsedRealtime()<deadline);
            assertTrue("Saved PDF must match the source byte for byte",verified);
        }
    }
}

