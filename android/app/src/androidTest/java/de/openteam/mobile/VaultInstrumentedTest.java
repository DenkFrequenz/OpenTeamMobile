package de.openteam.mobile;
import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** Execute on a phone/emulator: connectedDebugAndroidTest. Uses only synthetic data. */
@RunWith(AndroidJUnit4.class)
public class VaultInstrumentedTest {
    @Test public void encryptedEntrySurvivesReopeningAndRejectsTampering() throws Exception {
        Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        Vault first=new Vault(context);String key="instrumentation-test";
        try {
            first.write(key,"synthetic-private-value");
            assertEquals("synthetic-private-value",new Vault(context).read(key));
            File file=new File(context.getNoBackupFilesDir(),"vault/"+key+".enc");
            byte[] bytes=Net.read(new FileInputStream(file),4096);
            assertFalse(new String(bytes,StandardCharsets.UTF_8).contains("synthetic-private-value"));
            bytes[bytes.length-1]^=1;try(FileOutputStream out=new FileOutputStream(file)){out.write(bytes);}
            try{first.read(key);fail("tampering accepted");}catch(javax.crypto.AEADBadTagException expected){}
        } finally {first.remove(key);}
        assertNull(first.read(key));
    }
}
