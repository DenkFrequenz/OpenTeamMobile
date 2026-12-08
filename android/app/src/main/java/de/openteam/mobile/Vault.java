package de.openteam.mobile;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.*;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.nio.charset.StandardCharsets;

/** Encrypted, atomic, excluded-from-backup storage. Keys never leave Android Keystore. */
final class Vault {
    private static final String ALIAS = "openteam.mobile.v1";
    private final File directory;
    Vault(Context context) { directory = new File(context.getNoBackupFilesDir(), "vault"); directory.mkdirs(); }
    private AtomicFile file(String name) throws IOException {
        if (name == null || !name.matches("[a-zA-Z0-9._-]{1,100}")) throw new IOException("Ungültiger Speicherschlüssel");
        return new AtomicFile(new File(directory, name + ".enc"));
    }
    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return generator.generateKey();
    }
    String read(String name) throws Exception { synchronized(Vault.class){return readLocked(name);} }
    void write(String name,String value) throws Exception { synchronized(Vault.class){writeLocked(name,value);} }
    void remove(String name) throws Exception { synchronized(Vault.class){file(name).delete();} }
    private String readLocked(String name) throws Exception {
        AtomicFile target = file(name); if (!target.getBaseFile().exists()) return null;
        byte[] all = target.readFully(); if (all.length < 29 || all[0] != 1) throw new IOException("Speicherdaten ungültig");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, all, 1, 12));
        cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
        return new String(cipher.doFinal(all, 13, all.length - 13), StandardCharsets.UTF_8);
    }
    private void writeLocked(String name, String value) throws Exception {
        byte[] plain = value.getBytes(StandardCharsets.UTF_8);
        if (plain.length > 16 * 1024 * 1024) throw new IOException("Lokaler Speicher ist zu groß");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, key());
        cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
        byte[] encrypted = cipher.doFinal(plain);
        AtomicFile target = file(name); FileOutputStream stream = null;
        try { stream = target.startWrite(); stream.write(1); stream.write(cipher.getIV()); stream.write(encrypted); target.finishWrite(stream); }
        catch (Exception e) { if (stream != null) target.failWrite(stream); throw e; }
    }
}
