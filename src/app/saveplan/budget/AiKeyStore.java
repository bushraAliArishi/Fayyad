package app.saveplan.budget;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.security.KeyStore;

import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/**
 * Keeps the user's Anthropic key on the phone, encrypted with an AES-256-GCM key that lives in the Android Keystore
 * (hardware-backed where the phone has it) and cannot be taken out of it. The encrypted bytes sit in a private
 * preferences file, apart from the page's database, and no method here ever hands the key to the page: only this
 * package's network code reads it. If the phone's Keystore does not work, the key is held in memory for this run only
 * (never written in plain text), and the page is told so ("session").
 */
final class AiKeyStore {
    // These two names keep the app's old name ("Wafra") on purpose: the saved key is stored under them, and renaming them would
    // leave the key saved by an earlier version unreachable after the update. They are internal and never shown.
    private static final String ALIAS = "wafra_ai_key_v1";
    private static final String PREFS = "wafra_ai";
    private static final String ITEM = "k";

    private static volatile String sessionKey;

    private final Context ctx;

    AiKeyStore(Context context) {
        this.ctx = context.getApplicationContext();
    }

    private SharedPreferences prefs() {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static SecretKey secret(boolean create) throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) {
            return (SecretKey) ks.getKey(ALIAS, null);
        }
        if (!create) {
            return null;
        }
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return g.generateKey();
    }

    /** The saved key, or null. Only for the network code in this package. */
    synchronized String get() {
        String s = sessionKey;
        if (s != null) {
            return s;
        }
        try {
            String b64 = prefs().getString(ITEM, null);
            if (b64 == null) {
                return null;
            }
            SecretKey k = secret(false);
            if (k == null) {
                return null; // the Keystore lost its key (for example after a lock-screen reset): the saved bytes are useless
            }
            return new String(SecretBox.open(k, Base64.decode(b64, Base64.NO_WRAP)), "UTF-8");
        } catch (Exception e) {
            return null;
        }
    }

    /** Saves an already validated key. Returns "secure" or "session". */
    synchronized String set(String key) {
        try {
            byte[] blob = SecretBox.seal(secret(true), key.getBytes("UTF-8"));
            if (prefs().edit().putString(ITEM, Base64.encodeToString(blob, Base64.NO_WRAP)).commit()) {
                sessionKey = null;
                return "secure";
            }
        } catch (Exception e) {
            // fall through to the memory-only copy
        }
        sessionKey = key;
        prefs().edit().remove(ITEM).apply();
        return "session";
    }

    synchronized void clear() {
        sessionKey = null;
        prefs().edit().remove(ITEM).commit();
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias(ALIAS)) {
                ks.deleteEntry(ALIAS);
            }
        } catch (Exception e) {
            // nothing left to remove
        }
    }

    /** "secure", "session" or "none". */
    synchronized String where() {
        if (sessionKey != null) {
            return "session";
        }
        return get() != null ? "secure" : "none";
    }
}
