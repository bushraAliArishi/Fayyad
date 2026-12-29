package app.saveplan.budget;

import java.util.Map;

/**
 * The user's API keys, one slot per AI service (Claude, ChatGPT, Gemini), kept apart from the page. Plain Java: where the bytes go
 * (the app's private preferences) and how they are sealed (the Android Keystore) are two small interfaces that AiKeyStore fills in on
 * the phone and the tests fill in with memory.
 *
 * - Every key is sealed with ONE vault key and written under its own storage name; taking one key out leaves the others.
 * - The vault key is deleted only when no sealed key is left on the disk, otherwise the others would become unreadable.
 * - When the vault cannot seal or the disk cannot write, the key is held in memory for this run only ("session"), never as plain text.
 * - Nothing here is meant to reach the page: get() is for the network code of this package; the page only ever gets has, the last four
 *   characters and where the key is kept (statusJson).
 */
final class AiKeyBook {
    /** The app's private preferences file, as text under a name. */
    interface Disk {
        /** The saved text, or null. */
        String get(String item);

        /** True when the text was written for good. */
        boolean put(String item, String value);

        void remove(String item);
    }

    /** The phone's Keystore: one key that seals and opens text and can never be taken out. */
    interface Vault {
        /** Seals the text (making the vault key first when there is none) and gives text that is safe to store. */
        String seal(String plain) throws Exception;

        /** The text that was sealed; null when the vault has no key any more; an exception when the text cannot be opened. */
        String open(String sealed) throws Exception;

        /** Deletes the vault key. */
        void drop();
    }

    private final Disk disk;
    private final Vault vault;
    private final Map<String, String> session;

    /** session: the keys held in memory for this run only, by provider id. It may be shared between books of one process. */
    AiKeyBook(Disk disk, Vault vault, Map<String, String> session) {
        this.disk = disk;
        this.vault = vault;
        this.session = session;
    }

    /** The saved key of this provider, or null. A memory-only key comes first, as it is the newer one. Only for the network code in this package. */
    synchronized String get(String providerId) {
        AiProviders.Provider p = AiProviders.byId(providerId);
        if (p == null) {
            return null;
        }
        String s = session.get(p.id);
        if (s != null) {
            return s;
        }
        try {
            String sealed = disk.get(p.slot);
            if (sealed == null) {
                return null;
            }
            String plain = vault.open(sealed);
            return plain == null || plain.length() == 0 ? null : plain; // null: the Keystore lost its key (a lock-screen reset, say), the saved text is useless
        } catch (Exception e) {
            return null;
        }
    }

    /** Saves an already checked key. Answers "secure", "session" (memory only) or "failed" (nothing was saved). */
    synchronized String set(String providerId, String key) {
        AiProviders.Provider p = AiProviders.byId(providerId);
        if (p == null || key == null || key.length() == 0) {
            return "failed";
        }
        try {
            if (disk.put(p.slot, vault.seal(key))) {
                session.remove(p.id);
                return "secure";
            }
        } catch (Exception e) {
            // falls through to the memory-only copy
        }
        session.put(p.id, key);
        disk.remove(p.slot);
        return "session";
    }

    /** Takes this provider's key out. The vault key goes with the last sealed key, not before. */
    synchronized void clear(String providerId) {
        AiProviders.Provider p = AiProviders.byId(providerId);
        if (p == null) {
            return;
        }
        session.remove(p.id);
        disk.remove(p.slot);
        for (AiProviders.Provider q : AiProviders.all()) {
            if (disk.get(q.slot) != null) {
                return;
            }
        }
        try {
            vault.drop();
        } catch (RuntimeException e) {
            // nothing left to remove
        }
    }

    /** "secure", "session" or "none". */
    synchronized String where(String providerId) {
        AiProviders.Provider p = AiProviders.byId(providerId);
        if (p == null) {
            return "none";
        }
        if (session.get(p.id) != null) {
            return "session";
        }
        return get(p.id) != null ? "secure" : "none";
    }

    synchronized boolean any() {
        for (AiProviders.Provider p : AiProviders.all()) {
            if (get(p.id) != null) {
                return true;
            }
        }
        return false;
    }

    /**
     * What the page may know: {"has","hint","store","pv":{"anthropic":{"has","hint","store"},"openai":{...},"gemini":{...}}}.
     * The top three describe the first provider that has a key (older code read only those); hint is the last four characters.
     */
    synchronized String statusJson() {
        StringBuilder pv = new StringBuilder("{");
        boolean any = false;
        String topHint = "";
        String topStore = "none";
        for (AiProviders.Provider p : AiProviders.all()) {
            String k = get(p.id);
            boolean has = k != null;
            String hint = has ? AiProviders.hint(k) : "";
            String store = !has ? "none" : session.get(p.id) != null ? "session" : "secure";
            if (has && !any) {
                any = true;
                topHint = hint;
                topStore = store;
            }
            if (pv.length() > 1) {
                pv.append(',');
            }
            pv.append(Json.quote(p.id)).append(":{\"has\":").append(has).append(",\"hint\":").append(Json.quote(hint))
                    .append(",\"store\":").append(Json.quote(store)).append('}');
        }
        pv.append('}');
        return "{\"has\":" + any + ",\"hint\":" + Json.quote(topHint) + ",\"store\":" + Json.quote(topStore) + ",\"pv\":" + pv + "}";
    }
}
