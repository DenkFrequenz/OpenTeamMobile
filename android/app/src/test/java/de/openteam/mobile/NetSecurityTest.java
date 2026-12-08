package de.openteam.mobile;
import org.junit.Test;
import static org.junit.Assert.*;
import java.io.*;

public class NetSecurityTest {
    @Test public void rejectsUnsafeOriginsAndEmbeddedCredentials() throws Exception {
        for(String url:new String[]{"http://example.org/api","https://user:pass@example.org/api","file:///etc/passwd","https://example.org/#token"}){
            try{Net.url(url);fail(url);}catch(IOException expected){}
        }
        assertEquals("https",Net.url("https://team.example.org/api/v0/client-bootstrap").getProtocol());
        assertEquals("127.0.0.1",Net.url("http://127.0.0.1:19889").getHost());
    }
    @Test public void downloadLimitIsEnforcedWithoutTruncating() throws Exception {
        assertArrayEquals(new byte[]{1,2,3},Net.read(new ByteArrayInputStream(new byte[]{1,2,3}),3));
        try{Net.read(new ByteArrayInputStream(new byte[4]),3);fail("oversized response accepted");}catch(IOException expected){}
    }
}
