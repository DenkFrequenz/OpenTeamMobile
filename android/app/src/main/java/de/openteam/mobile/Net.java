package de.openteam.mobile;

import org.json.JSONObject;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** TLS verification is the platform default. Redirects never carry credentials elsewhere. */
final class Net {
    static final int MAX_BYTES = 28 * 1024 * 1024;
    static final ConcurrentHashMap<String, HttpURLConnection> active = new ConcurrentHashMap<>();
    record Result(int status, Map<String,String> headers, byte[] body) {
        String text() { return new String(body, StandardCharsets.UTF_8); }
        JSONObject json() throws Exception { return new JSONObject(text()); }
    }
    static URL url(String value) throws Exception {
        URI uri = new URI(value);
        String host = uri.getHost();
        boolean local = "localhost".equals(host) || "127.0.0.1".equals(host) || "[::1]".equals(host) || "::1".equals(host);
        if (host == null || uri.getRawUserInfo() != null || uri.getFragment() != null || !("https".equals(uri.getScheme()) || (local && "http".equals(uri.getScheme()))))
            throw new IOException("Nur HTTPS-Adressen ohne eingebettete Zugangsdaten sind erlaubt");
        return uri.toURL();
    }
    static byte[] read(InputStream input, int limit) throws IOException {
        if (input == null) return new byte[0];
        try (InputStream stream = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16384]; int n;
            while ((n = stream.read(buffer)) != -1) { if (out.size() + n > limit) throw new IOException("Datei oder Antwort überschreitet das Größenlimit"); out.write(buffer,0,n); }
            return out.toByteArray();
        }
    }
    static Result request(String id, String address, String method, JSONObject headers, byte[] body) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) url(address).openConnection(); active.put(id,conn);
        try {
            conn.setInstanceFollowRedirects(false); conn.setConnectTimeout(15000); conn.setReadTimeout(40000);
            conn.setRequestMethod(method); conn.setUseCaches(false);
            if (headers != null) for (Iterator<String> it=headers.keys();it.hasNext();) {
                String name=it.next(); if (name.equalsIgnoreCase("host") || name.equalsIgnoreCase("cookie") || name.equalsIgnoreCase("content-length")) continue;
                String value=headers.getString(name);if(name.contains("\n")||value.contains("\n")||value.contains("\r"))throw new IOException("Ungültiger Header");
                conn.setRequestProperty(name,value);
            }
            if (body != null) { if(body.length>MAX_BYTES)throw new IOException("Datei zu groß");conn.setDoOutput(true);conn.setFixedLengthStreamingMode(body.length);try(OutputStream out=conn.getOutputStream()){out.write(body);} }
            int code=conn.getResponseCode();Map<String,String> resultHeaders=new HashMap<>();
            for(Map.Entry<String,List<String>> h:conn.getHeaderFields().entrySet())if(h.getKey()!=null)resultHeaders.put(h.getKey().toLowerCase(Locale.ROOT),String.join(", ",h.getValue()));
            return new Result(code,resultHeaders,read(code>=400?conn.getErrorStream():conn.getInputStream(),MAX_BYTES));
        } finally { active.remove(id,conn);conn.disconnect(); }
    }
    static JSONObject authenticated(String id, JSONObject session, String path) throws Exception {
        String base=session.getString("baseUrl");
        Result result=request(id,base+path,"GET",new JSONObject().put("Authorization","Bearer "+session.getString("token")),null);
        if(result.status==401)throw new AuthException();
        if(result.status<200||result.status>=300)throw new IOException("Serverantwort "+result.status);
        return result.json();
    }
    static void cancel(String id) { HttpURLConnection c=active.remove(id);if(c!=null)c.disconnect(); }
    static final class AuthException extends IOException {}
}
