package app.saveplan.budget;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.security.KeyStore;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/**
 * Keeps the user's AI keys (Claude, ChatGPT, Gemini: one each) on the phone, encrypted with an AES-256-GCM key that lives in the
 * Android Keystore (hardware-backed where the phone has it) and cannot be taken out of it. The encrypted bytes sit in a private
 * preferences file, apart from the page's database, and no method here ever hands a key to the page: only this package's network
 * code reads them. If the phone's Keystore does not work, a key is held in memory for this run only (never written in plain
 * text), and the page is told so ("session"). The rules live in AiKeyBook, which is tested on a computer; this class only
 * connects it to the phone's preferences and Keystore.
 */
final class AiKeyStore {
    // These two names keep the app's old name ("Wafra") on purpose: the saved Claude key is stored under them, and renaming them would
    // leave the key saved by an earlier version unreachable after the update. They are internal and never shown.
    private static final String ALIAS = "wafra_ai_key_v1";
    private static final String PREFS = "wafra_ai";

    /** Keys held in memory for this run only, by provider id (shared, so a new Bridge in the same process still finds them). */
    private static final Map<String, String> SESSION = Collections.synchronizedMap(new HashMap<String, String>());

    private final AiKeyBook book;

    AiKeyStore(Context context) {
        final Context ctx = context.getApplicationContext();
        book = new AiKeyBook(new AiKeyBook.Disk() {
            private SharedPreferences prefs() {
                return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            }

            @Override
            public String get(String item) {
                return prefs().getString(item, null);
            }

            @Override
            public boolean put(String item, String value) {
                return prefs().edit().putString(item, value).commit();
            }

            @Override
            public void remove(String item) {
                prefs().edit().remove(item).commit();
            }
        }, new AiKeyBook.Vault() {
            @Override
            public String seal(String plain) throws Exception {
                return Base64.encodeToString(SecretBox.seal(secret(true), plain.getBytes("UTF-8")), Base64.NO_WRAP);
            }

            @Override
            public String open(String sealed) throws Exception {
                SecretKey k = secret(false);
                if (k == null) {
                    return null; // the Keystore lost its key (for example after a lock-screen reset): the saved bytes are useless
                }
                return new String(SecretBox.open(k, Base64.decode(sealed, Base64.NO_WRAP)), "UTF-8");
            }

            @Override
            public void drop() {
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
        }, SESSION);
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

    /** The saved key of one provider, or null. Only for the network code in this package. */
    String get(String providerId) {
        return book.get(providerId);
    }

    /** Saves an already checked key. Returns "secure", "session" or "failed". */
    String set(String providerId, String key) {
        return book.set(providerId, key);
    }

    void clear(String providerId) {
        book.clear(providerId);
    }

    /** What the page may know about the keys: whether each exists, its last four characters, and where it is kept. Never a key. */
    String statusJson() {
        return book.statusJson();
    }
}
