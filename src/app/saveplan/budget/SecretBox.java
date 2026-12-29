package app.saveplan.budget;

import java.security.GeneralSecurityException;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * AES-256-GCM sealing of a small secret (the assistant's API key): output is 12 random IV bytes followed by the
 * ciphertext and its 16-byte tag. Plain Java so the format and the tamper checks are tested on a computer;
 * on the phone the SecretKey lives in the Android Keystore (see AiKeyStore) and never leaves it.
 */
final class SecretBox {
    private static final int IV_LEN = 12;
    private static final int TAG_BITS = 128;

    private SecretBox() {
    }

    static byte[] seal(SecretKey key, byte[] plain) throws GeneralSecurityException {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key); // the provider picks a fresh random IV (the Keystore insists on that)
        byte[] iv = c.getIV();
        if (iv == null || iv.length != IV_LEN) {
            throw new GeneralSecurityException("unexpected IV length");
        }
        byte[] ct = c.doFinal(plain);
        byte[] out = new byte[IV_LEN + ct.length];
        System.arraycopy(iv, 0, out, 0, IV_LEN);
        System.arraycopy(ct, 0, out, IV_LEN, ct.length);
        return out;
    }

    static byte[] open(SecretKey key, byte[] blob) throws GeneralSecurityException {
        if (blob == null || blob.length < IV_LEN + TAG_BITS / 8) {
            throw new GeneralSecurityException("sealed data too short");
        }
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, blob, 0, IV_LEN));
        return c.doFinal(blob, IV_LEN, blob.length - IV_LEN);
    }
}
