package app.saveplan.budget;

import com.sun.net.httpserver.HttpExchange;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Tests for the assistant with several AI providers (Claude, ChatGPT, Gemini): the provider list and its key shapes,
 * the three request bodies, the two new stream readers, the HTTP client against local mock servers speaking each
 * provider's wire format, and the router that moves to the next provider when one fails before any text arrived.
 * Runs inside AiJavaTest (its mock server and counters are shared). Run with tests/ai-java.test.js.
 */
final class AiProvidersJavaTest {
    private AiProvidersJavaTest() {
    }

    static void ok(boolean c, String m) {
        AiJavaTest.ok(c, m);
    }

    static void eq(Object got, Object want, String m) {
        AiJavaTest.eq(got, want, m);
    }

    static final String CLAUDE_KEY = AiJavaTest.KEY;
    static final String GPT_KEY = "sk-proj-" + AiJavaTest.repeat("Ab3_-", 14);
    static final String GPT_OLD_KEY = "sk-" + AiJavaTest.repeat("Xy9Kq", 10);
    static final String GEM_KEY = "AQ.Ab8RN6" + AiJavaTest.repeat("Qq7_-", 10);
    static final String GEM_OLD_KEY = "AIza" + AiJavaTest.repeat("Sy7_-", 7);

    static void run() throws Exception {
        registry();
        kinds();
        keybook();
        bodies();
        openaiStream();
        geminiStream();
        clients();
        router();
        events();
    }

    // ------------------------------------------------------------------ the keys: one sealed slot per provider

    /** A phone's preferences file in memory. */
    static final class MemDisk implements AiKeyBook.Disk {
        final Map<String, String> m = new HashMap<String, String>();
        boolean failPut;

        @Override
        public String get(String item) {
            return m.get(item);
        }

        @Override
        public boolean put(String item, String value) {
            if (failPut) {
                return false;
            }
            m.put(item, value);
            return true;
        }

        @Override
        public void remove(String item) {
            m.remove(item);
        }
    }

    /** The Keystore in memory: "sealing" turns the text round, which is enough to see that it is not stored as it is. */
    static final class MemVault implements AiKeyBook.Vault {
        boolean failSeal;
        boolean lost;
        int drops;
        int seals;

        @Override
        public String seal(String plain) throws Exception {
            if (failSeal) {
                throw new Exception("keystore broken");
            }
            seals++;
            lost = false;
            return "v1:" + new StringBuilder(plain).reverse();
        }

        @Override
        public String open(String sealed) throws Exception {
            if (lost) {
                return null;
            }
            if (sealed == null || !sealed.startsWith("v1:")) {
                throw new Exception("cannot open");
            }
            return new StringBuilder(sealed.substring(3)).reverse().toString();
        }

        @Override
        public void drop() {
            drops++;
            lost = true;
        }
    }

    static String last4(String k) {
        return k.substring(k.length() - 4);
    }

    static void keybook() throws Exception {
        MemDisk d = new MemDisk();
        MemVault v = new MemVault();
        Map<String, String> ses = new HashMap<String, String>();
        AiKeyBook b = new AiKeyBook(d, v, ses);
        String emptyPv = "\"pv\":{\"anthropic\":{\"has\":false,\"hint\":\"\",\"store\":\"none\"},\"openai\":{\"has\":false,\"hint\":\"\",\"store\":\"none\"},\"gemini\":{\"has\":false,\"hint\":\"\",\"store\":\"none\"}}";
        eq(b.get("anthropic"), null, "keys: nothing saved, nothing found");
        eq(b.where("openai"), "none", "keys: where says none");
        eq(b.any(), false, "keys: no key at all");
        eq(b.statusJson(), "{\"has\":false,\"hint\":\"\",\"store\":\"none\"," + emptyPv + "}", "keys: the status of an empty book");

        // one key per provider, each under its own name, sealed
        eq(b.set("anthropic", CLAUDE_KEY), "secure", "keys: Claude's key is saved sealed");
        eq(b.set("openai", GPT_KEY), "secure", "keys: ChatGPT's key is saved sealed");
        eq(b.set("gemini", GEM_KEY), "secure", "keys: Gemini's key is saved sealed");
        eq(b.get("anthropic"), CLAUDE_KEY, "keys: Claude's key comes back");
        eq(b.get("openai"), GPT_KEY, "keys: ChatGPT's key comes back (not Claude's)");
        eq(b.get("gemini"), GEM_KEY, "keys: Gemini's key comes back");
        eq(d.m.keySet(), new HashSet<String>(Arrays.asList("k", "k_oa", "k_gm")), "keys: three storage names, Claude's keeps the old one");
        boolean plain = false;
        for (String x : d.m.values()) {
            plain |= x.contains(CLAUDE_KEY) || x.contains(GPT_KEY) || x.contains(GEM_KEY);
        }
        ok(!plain, "keys: nothing on the disk holds a key as it is");
        eq(b.where("gemini"), "secure", "keys: where says secure");
        eq(b.any(), true, "keys: there are keys");
        String st = b.statusJson();
        ok(!st.contains(CLAUDE_KEY) && !st.contains(GPT_KEY) && !st.contains(GEM_KEY), "keys: the status never holds a key");
        ok(!st.contains(CLAUDE_KEY.substring(0, 12)) && !st.contains(GPT_KEY.substring(0, 12)) && !st.contains(GEM_KEY.substring(0, 12)), "keys: nor the beginning of one");
        Map<String, Object> js = Json.map(Json.parse(st));
        eq(js.get("has"), Boolean.TRUE, "keys: the status says there is a key");
        eq(js.get("hint"), last4(CLAUDE_KEY), "keys: the top hint is the first saved provider's last four (Claude)");
        Map<String, Object> pv = Json.map(js.get("pv"));
        eq(Json.str(Json.map(pv.get("openai")).get("hint")), last4(GPT_KEY), "keys: ChatGPT's own hint is its last four characters");
        eq(Json.str(Json.map(pv.get("gemini")).get("hint")), last4(GEM_KEY), "keys: Gemini's own hint is its last four characters");
        eq(Json.map(pv.get("gemini")).get("has"), Boolean.TRUE, "keys: Gemini has a key");
        eq(Json.str(Json.map(pv.get("anthropic")).get("store")), "secure", "keys: the store of each is its own");

        // a new key replaces the old one
        String other = "sk-ant-" + AiJavaTest.repeat("Zz1_-", 8);
        eq(b.set("anthropic", other), "secure", "keys: a new key replaces the old one");
        eq(b.get("anthropic"), other, "keys: the new one comes back");
        eq(b.get("openai"), GPT_KEY, "keys: the others are not touched");
        eq(b.set("anthropic", CLAUDE_KEY), "secure", "keys: and back");

        // taking one out leaves the others, and the vault key stays while any key is on the disk
        b.clear("openai");
        eq(b.get("openai"), null, "keys: the removed key is gone");
        eq(b.where("openai"), "none", "keys: and says so");
        eq(d.m.containsKey("k_oa"), false, "keys: its storage name is empty");
        eq(b.get("anthropic"), CLAUDE_KEY, "keys: Claude's key is still there");
        eq(b.get("gemini"), GEM_KEY, "keys: Gemini's key is still there");
        eq(v.drops, 0, "keys: the vault key stays while another key needs it");
        b.clear("openai");
        eq(v.drops, 0, "keys: removing a key twice does nothing more");
        b.clear("anthropic");
        eq(v.drops, 0, "keys: still one key left, still no drop");
        eq(b.get("gemini"), GEM_KEY, "keys: and it can still be opened");
        b.clear("gemini");
        eq(v.drops, 1, "keys: the last key out takes the vault key with it");
        eq(d.m.size(), 0, "keys: nothing is left on the disk");
        eq(b.any(), false, "keys: no key at all again");
        b.clear("gemini");
        eq(v.drops, 2, "keys: removing from an empty book drops the vault key again, harmlessly");

        // things that must not be saved
        eq(b.set("mistral", CLAUDE_KEY), "failed", "keys: an unknown provider saves nothing");
        eq(b.set("anthropic", null), "failed", "keys: no key saves nothing");
        eq(b.set("anthropic", ""), "failed", "keys: an empty key saves nothing");
        eq(b.get("mistral"), null, "keys: an unknown provider has no key");
        eq(b.where("mistral"), "none", "keys: and no place");
        b.clear("mistral");
        eq(d.m.size(), 0, "keys: nothing was written");

        // a phone whose Keystore does not work keeps the key in memory only, and says so
        MemDisk d2 = new MemDisk();
        MemVault v2 = new MemVault();
        v2.failSeal = true;
        Map<String, String> ses2 = new HashMap<String, String>();
        AiKeyBook b2 = new AiKeyBook(d2, v2, ses2);
        eq(b2.set("openai", GPT_KEY), "session", "keys: a broken Keystore keeps the key for this run only");
        eq(b2.get("openai"), GPT_KEY, "keys: and it works");
        eq(b2.where("openai"), "session", "keys: and says session");
        eq(d2.m.size(), 0, "keys: nothing at all is written to the disk");
        eq(Json.str(Json.map(Json.map(Json.map(Json.parse(b2.statusJson())).get("pv")).get("openai")).get("store")), "session", "keys: the status says session");
        // taking a key out also takes out the copy that is held in memory, or it would go on being used
        MemDisk d7 = new MemDisk();
        MemVault v7 = new MemVault();
        v7.failSeal = true;
        AiKeyBook b7 = new AiKeyBook(d7, v7, new HashMap<String, String>());
        eq(b7.set("openai", GPT_KEY), "session", "keys: a key held in memory only");
        b7.clear("openai");
        eq(b7.get("openai"), null, "keys: clearing a key held in memory removes it for good");
        eq(b7.where("openai"), "none", "keys: and it is no longer anywhere");
        // a key that was saved before is replaced by the session one, not left behind
        MemDisk d3 = new MemDisk();
        MemVault v3 = new MemVault();
        AiKeyBook b3 = new AiKeyBook(d3, v3, new HashMap<String, String>());
        eq(b3.set("gemini", GEM_KEY), "secure", "keys: saved sealed first");
        v3.failSeal = true;
        eq(b3.set("gemini", GEM_KEY + "x"), "session", "keys: then the Keystore fails");
        eq(d3.m.containsKey("k_gm"), false, "keys: the old sealed key is removed from the disk");
        eq(b3.get("gemini"), GEM_KEY + "x", "keys: the session key is the one in use");
        v3.failSeal = false;
        eq(b3.set("gemini", GEM_KEY), "secure", "keys: the Keystore works again");
        eq(b3.where("gemini"), "secure", "keys: the session copy is gone");
        eq(b3.get("gemini"), GEM_KEY, "keys: and the sealed one is used");

        // a disk that refuses to write
        MemDisk d4 = new MemDisk();
        AiKeyBook b4 = new AiKeyBook(d4, new MemVault(), new HashMap<String, String>());
        d4.failPut = true;
        eq(b4.set("anthropic", CLAUDE_KEY), "session", "keys: a disk that refuses keeps the key for this run only");
        eq(b4.get("anthropic"), CLAUDE_KEY, "keys: the key works");
        eq(d4.m.size(), 0, "keys: nothing is on the disk");

        // damaged or unreadable saved keys are no keys
        MemDisk d5 = new MemDisk();
        MemVault v5 = new MemVault();
        AiKeyBook b5 = new AiKeyBook(d5, v5, new HashMap<String, String>());
        b5.set("openai", GPT_KEY);
        d5.m.put("k_oa", "garbage");
        eq(b5.get("openai"), null, "keys: a damaged saved key is not a key");
        d5.m.put("k_oa", "v1:");
        eq(b5.get("openai"), null, "keys: a saved key that opens to nothing is not a key");
        eq(b5.any(), false, "keys: and does not count as one");
        eq(b5.where("openai"), "none", "keys: and says none");
        eq(b5.statusJson().contains("\"openai\":{\"has\":false"), true, "keys: the status says no key");
        b5.set("openai", GPT_KEY);
        v5.lost = true;
        eq(b5.get("openai"), null, "keys: a Keystore that lost its key cannot open the saved one");
        eq(b5.any(), false, "keys: so there is no key");

        // the top of the status is the first provider that has a key, whichever it is
        MemDisk d6 = new MemDisk();
        AiKeyBook b6 = new AiKeyBook(d6, new MemVault(), new HashMap<String, String>());
        b6.set("gemini", GEM_KEY);
        Map<String, Object> j6 = Json.map(Json.parse(b6.statusJson()));
        ok(Boolean.TRUE.equals(j6.get("has")) && last4(GEM_KEY).equals(j6.get("hint")) && "secure".equals(j6.get("store")), "keys: with only Gemini's key the top of the status is Gemini's");
        // a key too short for a hint gives none
        b6.set("anthropic", "abc1234");
        eq(Json.str(Json.map(Json.map(Json.map(Json.parse(b6.statusJson())).get("pv")).get("anthropic")).get("hint")), "", "keys: a short key gives no hint");
    }

    // ------------------------------------------------------------------ the provider list

    static void registry() {
        eq(AiProviders.all().size(), 3, "providers: three providers");
        eq(AiProviders.all().get(0).id, "anthropic", "providers: Claude first");
        eq(AiProviders.all().get(1).id, "openai", "providers: ChatGPT second");
        eq(AiProviders.all().get(2).id, "gemini", "providers: Gemini third");
        eq(AiProviders.byId("openai"), AiProviders.OPENAI_P, "providers: lookup by id");
        eq(AiProviders.byId("mistral"), null, "providers: an unknown id is not a provider");
        eq(AiProviders.byId(null), null, "providers: null is not a provider");
        eq(AiProviders.byId("OPENAI"), null, "providers: ids are exact, not case-folded");

        eq(AiProviders.ANTHROPIC_P.endpoint, AiPolicy.ENDPOINT, "providers: Claude keeps the address it always had");
        eq(AiProviders.OPENAI_P.endpoint, "https://api.openai.com/v1/chat/completions", "providers: ChatGPT's fixed address");
        eq(AiProviders.GEMINI_P.endpoint, "https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse",
                "providers: Gemini's fixed address (its own route, which accepts the new AQ. keys)");
        Set<String> slots = new HashSet<String>();
        for (AiProviders.Provider p : AiProviders.all()) {
            ok(p.endpoint.startsWith("https://") && p.endpoint.indexOf('@') < 0 && p.endpoint.indexOf(':', 8) < 0 || p.endpoint.indexOf("{model}") > 0,
                    "providers: " + p.id + " address is https, no user name, no port");
            ok(p.label.length() > 0 && p.slot.length() > 0, "providers: " + p.id + " has a label and a storage name");
            ok(slots.add(p.slot), "providers: " + p.id + " has its own storage name");
        }
        eq(AiProviders.ANTHROPIC_P.slot, "k", "providers: Claude's key stays under the name an earlier version used");

        // key shapes, each only for its own provider
        eq(AiProviders.normalizeKey("anthropic", CLAUDE_KEY), CLAUDE_KEY, "keys: a Claude key is accepted by Claude");
        eq(AiProviders.normalizeKey("openai", GPT_KEY), GPT_KEY, "keys: a ChatGPT project key is accepted by ChatGPT");
        eq(AiProviders.normalizeKey("openai", GPT_OLD_KEY), GPT_OLD_KEY, "keys: an older plain sk- key is accepted by ChatGPT");
        eq(AiProviders.normalizeKey("gemini", GEM_KEY), GEM_KEY, "keys: a new AQ. Gemini key is accepted");
        eq(AiProviders.normalizeKey("gemini", GEM_OLD_KEY), GEM_OLD_KEY, "keys: an older AIza Gemini key is accepted");
        String[] all = {CLAUDE_KEY, GPT_KEY, GPT_OLD_KEY, GEM_KEY, GEM_OLD_KEY};
        String[] owner = {"anthropic", "openai", "openai", "gemini", "gemini"};
        for (int k = 0; k < all.length; k++) {
            int hits = 0;
            for (AiProviders.Provider p : AiProviders.all()) {
                if (AiProviders.normalizeKey(p.id, all[k]) != null) {
                    hits++;
                    eq(p.id, owner[k], "keys: key " + k + " belongs to " + owner[k]);
                }
            }
            eq(hits, 1, "keys: key " + k + " fits exactly one provider (no key can travel to another provider)");
            eq(AiProviders.detect(all[k]), owner[k], "keys: key " + k + " is recognised as " + owner[k]);
        }
        eq(AiProviders.normalizeKey("openai", "sk-ant-api03-" + AiJavaTest.repeat("Zz9_-", 8)), null, "keys: ChatGPT refuses a Claude key");
        eq(AiProviders.normalizeKey("openai", "sk-or-v1-" + AiJavaTest.repeat("Zz9_-", 8)), null, "keys: ChatGPT refuses an OpenRouter key");
        eq(AiProviders.normalizeKey("anthropic", GPT_KEY), null, "keys: Claude refuses a ChatGPT key");
        eq(AiProviders.normalizeKey("gemini", GPT_KEY), null, "keys: Gemini refuses a ChatGPT key");
        eq(AiProviders.normalizeKey("gemini", "AIza" + AiJavaTest.repeat("a", 10)), null, "keys: a too short AIza key is refused");
        eq(AiProviders.normalizeKey("gemini", "AQ." + AiJavaTest.repeat("a", 5)), null, "keys: a too short AQ. key is refused");
        eq(AiProviders.normalizeKey("mistral", GPT_KEY), null, "keys: no key for an unknown provider");
        eq(AiProviders.normalizeKey("openai", null), null, "keys: null is not a key");
        eq(AiProviders.normalizeKey("openai", ""), null, "keys: an empty text is not a key");
        eq(AiProviders.normalizeKey("openai", AiJavaTest.repeat("a", 601)), null, "keys: a very long text is not a key");
        eq(AiProviders.normalizeKey("gemini", " \"" + GEM_KEY + "\"\n"), GEM_KEY, "keys: quotes and line breaks around a pasted key are removed");
        eq(AiProviders.normalizeKey("openai", GPT_KEY.substring(0, 20) + "\u200B" + GPT_KEY.substring(20)), GPT_KEY, "keys: an invisible space inside a pasted key is removed");
        eq(AiProviders.normalizeKey("openai", "'" + GPT_KEY + "'"), GPT_KEY, "keys: single quotes around a pasted key are removed");
        eq(AiProviders.normalizeKey("anthropic", "\u00a0" + CLAUDE_KEY + "\u00a0"), CLAUDE_KEY, "keys: non-breaking spaces around a pasted key are removed");
        eq(AiProviders.normalizeKey("openai", GPT_KEY + "\u00e9"), null, "keys: a letter outside the key alphabet is refused");
        eq(AiProviders.detect("hello"), null, "keys: ordinary text is no provider's key");
        eq(AiProviders.detect(null), null, "keys: null is no provider's key");
        eq(AiProviders.hint(GEM_KEY), GEM_KEY.substring(GEM_KEY.length() - 4), "keys: the hint is the last four characters");
        eq(AiProviders.hint("short"), "", "keys: a short text gives no hint");

        // the order the page asks for
        eq(AiProviders.order("{\"mode\":\"chat\"}"), Arrays.asList("anthropic"), "order: a request without a list uses Claude alone (older pages)");
        eq(AiProviders.order("{\"prov\":[\"gemini\",\"anthropic\"]}"), Arrays.asList("gemini", "anthropic"), "order: her order is kept");
        eq(AiProviders.order("{\"prov\":[\"gemini\",\"gemini\",\"openai\",\"gemini\"]}"), Arrays.asList("gemini", "openai"), "order: a provider is used once");
        eq(AiProviders.order("{\"prov\":[\"mistral\",\"openai\",7,null,\"\"]}"), Arrays.asList("openai"), "order: unknown ids and other values are dropped");
        eq(AiProviders.order("{\"prov\":[]}"), new ArrayList<String>(), "order: an empty list stays empty");
        eq(AiProviders.order("{\"prov\":\"gemini\"}"), new ArrayList<String>(), "order: a text instead of a list gives nothing");
        eq(AiProviders.order("{\"prov\":[\"anthropic\",\"openai\",\"gemini\",\"anthropic\"]}"), Arrays.asList("anthropic", "openai", "gemini"), "order: all three");
        eq(AiProviders.order("not json"), new ArrayList<String>(), "order: unreadable text gives nothing");
        eq(AiProviders.order(null), new ArrayList<String>(), "order: null gives nothing");

        // models
        eq(AiProviders.models(AiProviders.ANTHROPIC_P, "fast", "claude-haiku-5-5"), Arrays.asList("claude-haiku-5-5"), "models: Claude uses the model the request chose");
        eq(AiProviders.models(AiProviders.OPENAI_P, "fast", "claude-haiku-5-5").get(0), "gpt-6-luna", "models: ChatGPT fast");
        eq(AiProviders.models(AiProviders.OPENAI_P, "smart", "claude-sonnet-5-5").get(0), "gpt-6.2-sol", "models: ChatGPT smart");
        eq(AiProviders.models(AiProviders.GEMINI_P, "fast", "x").get(0), "gemini-3.5-flash-lite", "models: Gemini fast");
        eq(AiProviders.models(AiProviders.GEMINI_P, "smart", "x").get(0), "gemini-3.8-flash", "models: Gemini smart");
        eq(AiProviders.models(AiProviders.GEMINI_P, "ping", "x"), AiProviders.models(AiProviders.GEMINI_P, "fast", "x"), "models: a connection test uses the fast models");
        for (AiProviders.Provider p : AiProviders.all()) {
            for (String tier : new String[]{"fast", "smart"}) {
                List<String> ms = AiProviders.models(p, tier, "claude-x-1");
                boolean plain = !ms.isEmpty() && ms.size() <= 3 && new HashSet<String>(ms).size() == ms.size();
                for (String m : ms) {
                    plain &= m.matches("[a-z0-9][a-z0-9.-]{1,60}");
                }
                ok(plain, "models: " + p.id + " " + tier + " is a short list of plain, different ids");
            }
        }
        eq(AiProviders.GEMINI_P.url(AiProviders.GEMINI_P.endpoint, "gemini-3.8-flash"),
                "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:streamGenerateContent?alt=sse", "models: the model goes into Gemini's address");
        eq(AiProviders.GEMINI_P.url(AiProviders.GEMINI_P.endpoint, "a/../b"), null, "models: a model id with a slash never reaches the address");
        eq(AiProviders.GEMINI_P.url(AiProviders.GEMINI_P.endpoint, "x?key=1"), null, "models: a model id with a query never reaches the address");
        eq(AiProviders.GEMINI_P.url(AiProviders.GEMINI_P.endpoint, ""), null, "models: an empty model id is refused");
        eq(AiProviders.OPENAI_P.url(AiProviders.OPENAI_P.endpoint, "gpt-6-luna"), AiProviders.OPENAI_P.endpoint, "models: ChatGPT's address does not change with the model");
        eq(AiProviders.maxTokens(AiProviders.OPENAI_P, "fast"), 8192, "limits: ChatGPT fast answers have room for reasoning");
        eq(AiProviders.maxTokens(AiProviders.GEMINI_P, "smart"), 12000, "limits: Gemini smart answers have room for thinking");
        eq(AiProviders.maxTokens(AiProviders.GEMINI_P, "ping"), 256, "limits: a connection test is small but leaves room for thinking");
        eq(AiProviders.maxTokens(AiProviders.ANTHROPIC_P, "fast"), 0, "limits: Claude's limit comes with its request, not from here");
        eq(AiProviders.maxTokens(null, "fast"), 0, "limits: an unknown provider has none");
        eq(AiProviders.effort(AiProviders.OPENAI_P, "fast"), "low", "limits: ChatGPT fast reasons a little");
        eq(AiProviders.effort(AiProviders.OPENAI_P, "smart"), "medium", "limits: ChatGPT smart reasons more");
        eq(AiProviders.effort(AiProviders.GEMINI_P, "fast"), "LOW", "limits: Gemini fast thinks a little (the name Google's API uses)");
        eq(AiProviders.effort(AiProviders.GEMINI_P, "smart"), "MEDIUM", "limits: Gemini smart thinks more");
        eq(AiProviders.effort(AiProviders.GEMINI_P, "ping"), "LOW", "limits: a connection test thinks a little");
    }

    // ------------------------------------------------------------------ why a call failed, in one word

    static void kinds() {
        String[][] t = {
                // provider, status, type, message, kind
                {"anthropic", "401", "authentication_error", "invalid x-api-key", "key"},
                {"anthropic", "403", "permission_error", "no permission", "key"},
                {"anthropic", "402", "billing_error", "billing", "credit"},
                {"anthropic", "400", "invalid_request_error", "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing", "credit"},
                {"anthropic", "429", "rate_limit_error", "slow down", "limit"},
                {"anthropic", "529", "overloaded_error", "Overloaded", "busy"},
                {"anthropic", "500", "api_error", "internal", "busy"},
                {"anthropic", "404", "not_found_error", "model: claude-x", "model"},
                {"anthropic", "400", "invalid_request_error", "messages: roles must alternate", "request"},
                {"anthropic", "413", "request_too_large", "too large", "request"},
                {"anthropic", "0", "network", "", "net"},
                {"anthropic", "0", "timeout", "", "net"},
                {"anthropic", "0", "stream_cut", "", "net"},
                {"anthropic", "0", "overloaded_error", "", "busy"},
                {"anthropic", "0", "rate_limit_error", "", "limit"},
                {"anthropic", "0", "refusal", "", "refusal"},
                {"anthropic", "0", "blocked", "", "blocked"},
                {"openai", "401", "invalid_request_error", "Incorrect API key provided: sk-proj-****abcd", "key"},
                {"openai", "429", "insufficient_quota", "You exceeded your current quota, please check your plan and billing details.", "credit"},
                {"openai", "429", "rate_limit_exceeded", "Rate limit reached for requests", "limit"},
                {"openai", "403", "invalid_request_error", "Country, region, or territory not supported", "region"},
                {"openai", "404", "invalid_request_error", "The model `gpt-x` does not exist or you do not have access to it.", "model"},
                {"openai", "400", "invalid_request_error", "Unsupported parameter: 'reasoning_effort'", "request"},
                {"openai", "503", "server_error", "The server is overloaded", "busy"},
                {"gemini", "400", "authentication_error", "API key not valid. Please pass a valid API key.", "key"},
                {"gemini", "403", "permission_denied", "Your project has been denied access", "key"},
                {"gemini", "400", "failed_precondition", "Gemini API free tier is not available in your country. Please enable billing on your project in Google AI Studio.", "region"},
                {"gemini", "402", "resource_exhausted", "Your Prepay credit balance is depleted.", "credit"},
                {"gemini", "429", "resource_exhausted", "You exceeded your current quota", "limit"},
                {"gemini", "404", "not_found", "models/gemini-x is not found for API version v1beta", "model"},
                {"gemini", "503", "unavailable", "The model is overloaded.", "busy"},
                {"gemini", "504", "deadline_exceeded", "deadline", "busy"},
                {"gemini", "400", "invalid_argument", "Please use a valid role: user, model.", "request"},
                // the answers a wrong key gets in practice: the type alone says nothing, so the status or the words have to
                {"gemini", "400", "invalid_argument", "API key not valid. Please pass a valid API key.", "key"},
                {"gemini", "400", "invalid_argument", "API key expired. Please renew the API key.", "key"},
                {"openai", "401", "invalid_request_error", "You must be a member of an organization to use the API.", "key"},
                {"gemini", "400", "failed_precondition", "The free tier is not available in your region. Please enable billing.", "region"},
        };
        for (String[] r : t) {
            eq(AiProviders.kind(r[0], Integer.parseInt(r[1]), r[2], r[3]), r[4], "kind: " + r[0] + " " + r[1] + " " + r[2] + " is " + r[4]);
        }
        eq(AiProviders.kind("gemini", 418, null, null), "other", "kind: an unknown status is 'other'");
    }

    // ------------------------------------------------------------------ the request bodies

    static AiPolicy.Request chatTier(String tier) throws Exception {
        return AiJavaTest.chat(tier);
    }

    static void bodies() throws Exception {
        AiPolicy.Request fast = chatTier("fast");
        AiPolicy.Request smart = chatTier("smart");
        eq(fast.tier, "fast", "body: a fast request knows its tier");
        eq(smart.tier, "smart", "body: a smart request knows its tier");
        eq(AiPolicy.parse(AiJavaTest.req("ping", null, null, null), AiJavaTest.TODAY).tier, "ping", "body: a connection test knows its tier");

        String ab = AiWire.body(AiProviders.ANTHROPIC_P, fast.model, fast, false);
        eq(ab, fast.bodyJson(false), "body: Claude's body is exactly what it always was");
        eq(AiWire.body(AiProviders.ANTHROPIC_P, fast.model, fast, true), fast.bodyJson(true), "body: Claude's plain body is exactly what it always was");

        Map<String, Object> o = Json.map(Json.parse(AiWire.body(AiProviders.OPENAI_P, "gpt-6-luna", fast, false)));
        eq(Json.str(o.get("model")), "gpt-6-luna", "body: ChatGPT gets the model it was given");
        eq(o.get("stream"), Boolean.TRUE, "body: ChatGPT streams");
        eq(Json.map(o.get("stream_options")).get("include_usage"), Boolean.TRUE, "body: ChatGPT reports usage");
        eq(Json.integer(o.get("max_completion_tokens"), 0), 8192, "body: ChatGPT answer limit (reasoning counts in it)");
        eq(Json.str(o.get("reasoning_effort")), "low", "body: ChatGPT fast reasons a little");
        ok(!o.containsKey("max_tokens") && !o.containsKey("temperature") && !o.containsKey("top_p"), "body: ChatGPT gets no old limit name and no sampling settings");
        List<Object> ms = Json.list(o.get("messages"));
        eq(Json.str(Json.map(ms.get(0)).get("role")), "system", "body: ChatGPT gets the instructions first");
        eq(Json.str(Json.map(ms.get(0)).get("content")), fast.system, "body: the instructions are the same text for every provider");
        eq(Json.str(Json.map(ms.get(1)).get("role")), "user", "body: then the question");
        eq(ms.size(), 1 + fast.messages.size(), "body: one message per message plus the instructions");
        eq(Json.str(Json.map(ms.get(1)).get("content")), fast.messages.get(0)[1], "body: the question text is untouched (Arabic included)");
        Map<String, Object> oc = Json.map(Json.parse(AiWire.body(AiProviders.OPENAI_P, "gpt-6-luna", fast, true)));
        ok(!oc.containsKey("reasoning_effort") && oc.containsKey("stream_options"), "body: the plain ChatGPT body drops only the reasoning setting");
        eq(Json.str(Json.map(Json.parse(AiWire.body(AiProviders.OPENAI_P, "gpt-6.2-sol", smart, false))).get("reasoning_effort")), "medium", "body: ChatGPT smart reasons more");
        eq(Json.integer(Json.map(Json.parse(AiWire.body(AiProviders.OPENAI_P, "gpt-6.2-sol", smart, false))).get("max_completion_tokens"), 0), 12000, "body: ChatGPT smart has more room");

        Map<String, Object> g = Json.map(Json.parse(AiWire.body(AiProviders.GEMINI_P, "gemini-3.5-flash-lite", fast, false)));
        eq(Json.str(Json.list(Json.map(g.get("systemInstruction")).get("parts")).isEmpty() ? null
                : Json.map(Json.list(Json.map(g.get("systemInstruction")).get("parts")).get(0)).get("text")), fast.system, "body: Gemini gets the same instructions");
        List<Object> cs = Json.list(g.get("contents"));
        eq(cs.size(), fast.messages.size(), "body: Gemini gets the messages");
        eq(Json.str(Json.map(cs.get(0)).get("role")), "user", "body: Gemini's first role is user");
        eq(Json.str(Json.map(Json.list(Json.map(cs.get(0)).get("parts")).get(0)).get("text")), fast.messages.get(0)[1], "body: Gemini's question text is untouched");
        Map<String, Object> gc = Json.map(g.get("generationConfig"));
        eq(Json.integer(gc.get("maxOutputTokens"), 0), 8192, "body: Gemini answer limit (thinking counts in it)");
        eq(Json.str(Json.map(gc.get("thinkingConfig")).get("thinkingLevel")), "LOW", "body: Gemini fast thinks a little");
        ok(!g.containsKey("model") && !g.containsKey("stream") && !gc.containsKey("temperature"), "body: Gemini's body has no model (it is in the address), no stream flag, no sampling");
        Map<String, Object> gp = Json.map(Json.parse(AiWire.body(AiProviders.GEMINI_P, "gemini-3.5-flash-lite", fast, true)));
        ok(!Json.map(gp.get("generationConfig")).containsKey("thinkingConfig") && Json.map(gp.get("generationConfig")).containsKey("maxOutputTokens"),
                "body: the plain Gemini body drops only the thinking setting");
        eq(Json.str(Json.map(Json.map(Json.parse(AiWire.body(AiProviders.GEMINI_P, "gemini-3.8-flash", smart, false))).get("generationConfig")).get("thinkingConfig") == null ? null
                : Json.map(Json.map(Json.map(Json.parse(AiWire.body(AiProviders.GEMINI_P, "gemini-3.8-flash", smart, false))).get("generationConfig")).get("thinkingConfig")).get("thinkingLevel")), "MEDIUM", "body: Gemini smart thinks more");

        // a longer talk: roles map to Gemini's "model"
        AiPolicy.Request talk = AiPolicy.parse(AiJavaTest.req("chat", "fast", null, null, "q1", "a1", "q2"), AiJavaTest.TODAY);
        List<Object> tc = Json.list(Json.map(Json.parse(AiWire.body(AiProviders.GEMINI_P, "m-1", talk, false))).get("contents"));
        eq(Json.str(Json.map(tc.get(1)).get("role")), "model", "body: Gemini calls the assistant 'model'");
        eq(tc.size(), 3, "body: three turns for Gemini");
        List<Object> tm = Json.list(Json.map(Json.parse(AiWire.body(AiProviders.OPENAI_P, "m-1", talk, false))).get("messages"));
        eq(Json.str(Json.map(tm.get(2)).get("role")), "assistant", "body: ChatGPT keeps 'assistant'");

        // text with quotes, newlines and a line separator stays valid JSON
        AiPolicy.Request odd = AiPolicy.parse(AiJavaTest.req("chat", "fast", "a\"b\\c\nd", null, "say \"hi\"\nand \u0645\u0631\u062d\u0628\u0627"), AiJavaTest.TODAY);
        for (AiProviders.Provider p : AiProviders.all()) {
            String b = AiWire.body(p, "m-1", odd, false);
            boolean valid = true;
            try {
                Json.parse(b);
            } catch (Json.ParseException e) {
                valid = false;
            }
            ok(valid && b.indexOf('\u2028') < 0 && b.indexOf('\u2029') < 0, "body: " + p.id + " body is valid JSON with awkward text");
            ok(!b.contains(CLAUDE_KEY) && !b.contains(GPT_KEY) && !b.contains(GEM_KEY), "body: " + p.id + " body holds no key");
        }
    }

    // ------------------------------------------------------------------ ChatGPT's stream

    static String oa(String json) {
        return "data: " + json + "\n\n";
    }

    static String oaFirst() {
        return oa("{\"id\":\"c1\",\"object\":\"chat.completion.chunk\",\"model\":\"gpt-6-luna\",\"choices\":[{\"index\":0,\"delta\":{\"role\":\"assistant\",\"content\":\"\"},\"finish_reason\":null}]}");
    }

    static String oaText(String t) {
        return oa("{\"id\":\"c1\",\"object\":\"chat.completion.chunk\",\"choices\":[{\"index\":0,\"delta\":{\"content\":" + Json.quote(t) + "},\"finish_reason\":null}]}");
    }

    static String oaFinish(String reason) {
        return oa("{\"id\":\"c1\",\"object\":\"chat.completion.chunk\",\"choices\":[{\"index\":0,\"delta\":{},\"finish_reason\":" + Json.quote(reason) + "}]}");
    }

    static String oaUsage(int in, int out) {
        return oa("{\"id\":\"c1\",\"object\":\"chat.completion.chunk\",\"choices\":[],\"usage\":{\"prompt_tokens\":" + in + ",\"completion_tokens\":" + out + ",\"total_tokens\":" + (in + out) + "}}");
    }

    static String oaDone() {
        return "data: [DONE]\n\n";
    }

    static AiSink feed(AiSink s, String sse) throws IOException {
        try {
            SseReader.read(new ByteArrayInputStream(sse.getBytes(StandardCharsets.UTF_8)), s);
            s.end();
        } catch (AiStream.Stop e) {
            // complete
        }
        return s;
    }

    static void openaiStream() throws Exception {
        AiJavaTest.Got g = new AiJavaTest.Got();
        AiSink s = feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000),
                oaFirst() + oaText("Hel") + oaText("lo") + oaFinish("stop") + oaUsage(21, 9) + oaDone());
        eq(g.text.toString(), "Hello", "chatgpt stream: the pieces arrive in order");
        eq(g.stop, "end_turn", "chatgpt stream: stop becomes end_turn");
        eq(g.tin, 21, "chatgpt stream: input tokens from the usage chunk");
        eq(g.tout, 9, "chatgpt stream: output tokens from the usage chunk");
        ok(g.done == 1 && g.errs == 0 && s.finished(), "chatgpt stream: one done, no error");
        eq(s.textChars(), 5, "chatgpt stream: counts the characters");

        g = new AiJavaTest.Got();
        feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000), oaText("Hi") + oaFinish("stop") + oaUsage(3, 2));
        ok(g.done == 1 && g.text.toString().equals("Hi") && g.tout == 2, "chatgpt stream: a stream that ends after the usage chunk, without [DONE], is complete");

        g = new AiJavaTest.Got();
        s = feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000), oaText("Hi") + oaFinish("stop"));
        ok(g.done == 1 && g.tin == 0 && g.tout == 0, "chatgpt stream: no usage chunk means zero tokens, not a failure");

        g = new AiJavaTest.Got();
        s = feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000), oaText("Hel") + oaText("lo"));
        ok(g.done == 0 && g.errs == 0 && !s.finished() && s.textChars() == 5, "chatgpt stream: a stream cut before its end is not complete");

        g = new AiJavaTest.Got();
        feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000), oaText("Hi") + oaFinish("length") + oaDone());
        eq(g.stop, "max_tokens", "chatgpt stream: length becomes max_tokens");
        g = new AiJavaTest.Got();
        feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000), oaFinish("content_filter") + oaDone());
        eq(g.stop, "refusal", "chatgpt stream: content_filter becomes refusal");
        g = new AiJavaTest.Got();
        feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000),
                oa("{\"choices\":[{\"index\":0,\"delta\":{\"refusal\":\"I can't help with that.\"},\"finish_reason\":null}]}") + oaFinish("stop") + oaDone());
        ok("refusal".equals(g.stop) && g.text.length() == 0, "chatgpt stream: a refusal from the model is a refusal, with no text shown as an answer");
        g = new AiJavaTest.Got();
        feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000), oaText("Hi") + oaDone());
        eq(g.stop, "end_turn", "chatgpt stream: [DONE] after text without a finish reason still completes");

        g = new AiJavaTest.Got();
        feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000), oaFirst() + oa("not json") + oa("{\"choices\":[{\"delta\":{\"content\":null}}]}")
                + oa("{\"choices\":[{\"delta\":{\"content\":\"A\",\"tool_calls\":[{\"x\":1}]},\"logprobs\":null}],\"system_fingerprint\":\"fp\"}") + oaFinish("stop") + oaDone());
        eq(g.text.toString(), "A", "chatgpt stream: unreadable events, null content and unknown fields are ignored");

        g = new AiJavaTest.Got();
        s = feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000), oaText("Hi") + oa("{\"error\":{\"message\":\"The server had an error\",\"type\":\"server_error\",\"code\":null}}") + oaText("never"));
        ok(g.errs == 1 && "server_error".equals(g.type) && g.msg.contains("server had an error") && g.text.toString().equals("Hi") && g.done == 0,
                "chatgpt stream: an error inside the stream ends it as an error, once");

        g = new AiJavaTest.Got();
        StringBuilder big = new StringBuilder();
        for (int k = 0; k < 70; k++) {
            big.append(oaText(AiJavaTest.repeat("x", 1000)));
        }
        s = feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000), big.toString() + oaFinish("stop") + oaDone());
        ok(g.text.length() == AiStream.MAX_TEXT && "client_limit".equals(g.stop) && g.done == 1, "chatgpt stream: text over the limit is cut and ends as client_limit");

        g = new AiJavaTest.Got();
        Throwable late = AiJavaTest.catching(new AiJavaTest.Thrower() {
            public void run() throws Exception {
                feed(new AiStreamOpenAi(new AiJavaTest.Got(), System.currentTimeMillis() - 1), oaText("x"));
            }
        });
        ok(late instanceof IOException && "deadline".equals(late.getMessage()), "chatgpt stream: past the deadline the read stops");
        g = new AiJavaTest.Got();
        feed(new AiStreamOpenAi(g, System.currentTimeMillis() + 60000), "event: x\r\ndata: {\"choices\":[{\"delta\":{\"content\":\"\u0645\u0631\u062d\u0628\u0627\"}}]}\r\n\r\n" + oaFinish("stop"));
        eq(g.text.toString(), "\u0645\u0631\u062d\u0628\u0627", "chatgpt stream: Arabic text with CRLF line ends");
    }

    // ------------------------------------------------------------------ Gemini's stream

    static String gm(String json) {
        return "data: " + json + "\r\n\r\n";
    }

    static String gmText(String t) {
        return gm("{\"candidates\":[{\"content\":{\"parts\":[{\"text\":" + Json.quote(t) + "}],\"role\":\"model\"},\"index\":0}],\"modelVersion\":\"gemini-3.5-flash-lite\",\"responseId\":\"r1\"}");
    }

    static String gmEnd(String text, String reason, int in, int out, int thoughts) {
        return gm("{\"candidates\":[{\"content\":{\"parts\":[{\"text\":" + Json.quote(text) + "}],\"role\":\"model\"},\"finishReason\":" + Json.quote(reason)
                + ",\"index\":0}],\"usageMetadata\":{\"promptTokenCount\":" + in + ",\"candidatesTokenCount\":" + out + ",\"thoughtsTokenCount\":" + thoughts
                + ",\"totalTokenCount\":" + (in + out + thoughts) + "},\"modelVersion\":\"gemini-3.5-flash-lite\"}");
    }

    static void geminiStream() throws Exception {
        AiJavaTest.Got g = new AiJavaTest.Got();
        AiSink s = feed(new AiStreamGemini(g, System.currentTimeMillis() + 60000), gmText("Hel") + gmText("lo") + gmEnd("!", "STOP", 14, 3, 40));
        eq(g.text.toString(), "Hello!", "gemini stream: the pieces arrive in order");
        eq(g.stop, "end_turn", "gemini stream: STOP becomes end_turn");
        eq(g.tin, 14, "gemini stream: input tokens");
        eq(g.tout, 43, "gemini stream: output tokens include the thinking tokens (they are billed as output)");
        ok(g.done == 1 && g.errs == 0 && s.finished(), "gemini stream: one done, no error");

        g = new AiJavaTest.Got();
        s = feed(new AiStreamGemini(g, System.currentTimeMillis() + 60000), gmText("Hel") + gmText("lo"));
        ok(g.done == 0 && g.errs == 0 && !s.finished() && s.textChars() == 5, "gemini stream: a stream that ends without a finish reason is a cut");

        g = new AiJavaTest.Got();
        feed(new AiStreamGemini(g, System.currentTimeMillis() + 60000), gmEnd("part", "MAX_TOKENS", 5, 6, 7));
        eq(g.stop, "max_tokens", "gemini stream: MAX_TOKENS becomes max_tokens");
        for (String why : new String[]{"SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "RECITATION", "SPII", "OTHER"}) {
            g = new AiJavaTest.Got();
            feed(new AiStreamGemini(g, System.currentTimeMillis() + 60000), gmEnd("", why, 5, 0, 0));
            eq(g.stop, "refusal", "gemini stream: " + why + " becomes refusal");
        }
        g = new AiJavaTest.Got();
        feed(new AiStreamGemini(g, System.currentTimeMillis() + 60000), gm("{\"promptFeedback\":{\"blockReason\":\"SAFETY\"},\"usageMetadata\":{\"promptTokenCount\":9}}"));
        ok("refusal".equals(g.stop) && g.text.length() == 0 && g.done == 1 && g.tin == 9, "gemini stream: a blocked question is a refusal with no text");

        g = new AiJavaTest.Got();
        feed(new AiStreamGemini(g, System.currentTimeMillis() + 60000),
                gm("{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"hidden thoughts\",\"thought\":true},{\"text\":\"A\"},{\"text\":\"B\"}],\"role\":\"model\"}}]}")
                        + gm("{\"candidates\":[{\"finishReason\":\"STOP\"}]}"));
        eq(g.text.toString(), "AB", "gemini stream: thought summaries are never shown, several parts are joined");
        eq(g.stop, "end_turn", "gemini stream: a finish reason alone ends the answer");

        g = new AiJavaTest.Got();
        feed(new AiStreamGemini(g, System.currentTimeMillis() + 60000), gm("not json") + gm("{\"usageMetadata\":{\"promptTokenCount\":4}}") + gmText("x")
                + gm("{\"candidates\":[{\"content\":{\"parts\":[{\"inlineData\":{\"mimeType\":\"image/png\"}},{\"functionCall\":{\"name\":\"f\"}}]},\"safetyRatings\":[]}]}")
                + gmEnd("", "STOP", 4, 1, 0));
        eq(g.text.toString(), "x", "gemini stream: unreadable events, usage-only events and parts without text are ignored");
        eq(g.tin, 4, "gemini stream: the latest usage counts win");

        g = new AiJavaTest.Got();
        s = feed(new AiStreamGemini(g, System.currentTimeMillis() + 60000), gmText("Hi") + gm("{\"error\":{\"code\":503,\"message\":\"The model is overloaded.\",\"status\":\"UNAVAILABLE\"}}") + gmText("never"));
        ok(g.errs == 1 && g.status == 503 && "unavailable".equals(g.type) && g.msg.contains("overloaded") && g.text.toString().equals("Hi") && g.done == 0,
                "gemini stream: an error inside the stream ends it as an error, once, with the status in lower case");

        g = new AiJavaTest.Got();
        StringBuilder big = new StringBuilder();
        for (int k = 0; k < 70; k++) {
            big.append(gmText(AiJavaTest.repeat("y", 1000)));
        }
        feed(new AiStreamGemini(g, System.currentTimeMillis() + 60000), big.toString() + gmEnd("", "STOP", 1, 1, 0));
        ok(g.text.length() == AiStream.MAX_TEXT && "client_limit".equals(g.stop) && g.done == 1, "gemini stream: text over the limit is cut and ends as client_limit");

        Throwable late = AiJavaTest.catching(new AiJavaTest.Thrower() {
            public void run() throws Exception {
                feed(new AiStreamGemini(new AiJavaTest.Got(), System.currentTimeMillis() - 1), gmText("x"));
            }
        });
        ok(late instanceof IOException && "deadline".equals(late.getMessage()), "gemini stream: past the deadline the read stops");
        g = new AiJavaTest.Got();
        feed(new AiStreamGemini(g, System.currentTimeMillis() + 60000), gmText("\u0645\u0631\u062d\u0628\u0627") + gmEnd("", "STOP", 1, 1, 0));
        eq(g.text.toString(), "\u0645\u0631\u062d\u0628\u0627", "gemini stream: Arabic text");
    }

    // ------------------------------------------------------------------ the client, one provider at a time

    static String openaiUrl(AiJavaTest.Mock m) {
        return "http://127.0.0.1:" + m.port + "/v1/chat/completions";
    }

    static String geminiUrl(AiJavaTest.Mock m) {
        return "http://127.0.0.1:" + m.port + "/v1beta/models/{model}:streamGenerateContent?alt=sse";
    }

    static AiClient clientFor(AiProviders.Provider p, AiJavaTest.Mock m) {
        String url = p == AiProviders.OPENAI_P ? openaiUrl(m) : p == AiProviders.GEMINI_P ? geminiUrl(m) : m.url();
        return new AiClient(p, url, true, 2000, 800, 15000, 20);
    }

    static AiJavaTest.Got askOne(AiProviders.Provider p, AiJavaTest.Mock m, String key, String model, AiPolicy.Request r) {
        AiJavaTest.Got g = new AiJavaTest.Got();
        clientFor(p, m).ask(key, model, r, g, new AiClient.Cancel());
        return g;
    }

    static final String OA_OK = oaFirst() + oaText("Hello") + oaText("!") + oaFinish("stop") + oaUsage(20, 5) + oaDone();
    static final String GM_OK = gmText("Hello") + gmEnd("!", "STOP", 20, 2, 3);

    static String oaErr(String type, String code, String message) {
        return "{\"error\":{\"message\":" + Json.quote(message) + ",\"type\":" + Json.quote(type) + ",\"param\":null,\"code\":" + (code == null ? "null" : Json.quote(code)) + "}}";
    }

    static String gmErr(int code, String status, String message) {
        return "{\"error\":{\"code\":" + code + ",\"message\":" + Json.quote(message) + ",\"status\":" + Json.quote(status) + "}}";
    }

    static void clients() throws Exception {
        AiPolicy.Request fast = chatTier("fast");

        // ---- ChatGPT
        AiJavaTest.Mock m = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        AiJavaTest.Got g = askOne(AiProviders.OPENAI_P, m, GPT_KEY, "gpt-6-luna", fast);
        eq(g.text.toString(), "Hello!", "chatgpt client: a streamed reply arrives");
        ok(g.done == 1 && g.errs == 0 && "end_turn".equals(g.stop) && g.tin == 20 && g.tout == 5, "chatgpt client: one done with the tokens");
        AiJavaTest.Seen s = m.seen.get(0);
        eq(s.path, "/v1/chat/completions", "chatgpt client: path");
        eq(s.method, "POST", "chatgpt client: POST");
        eq(s.h.get("authorization"), "Bearer " + GPT_KEY, "chatgpt client: the key is in the Authorization header");
        ok(!s.h.containsKey("x-api-key") && !s.h.containsKey("anthropic-version") && !s.h.containsKey("x-goog-api-key"), "chatgpt client: no other provider's headers");
        ok(!s.body.contains(GPT_KEY) && !s.path.contains(GPT_KEY), "chatgpt client: the key is never in the body or the address");
        eq(s.h.get("content-type"), "application/json", "chatgpt client: JSON content type");
        ok(s.h.get("accept").contains("text/event-stream") && "identity".equals(s.h.get("accept-encoding")), "chatgpt client: asks for an uncompressed event stream");
        eq(Json.str(Json.map(Json.parse(s.body)).get("model")), "gpt-6-luna", "chatgpt client: the model in the body");
        m.stop();

        // (on a computer a 401 to a streamed POST reaches the client as a bare status, without its body, so only the status and the retry are checked here)
        m = new AiJavaTest.Mock().then(AiJavaTest.reply(401, oaErr("invalid_request_error", "invalid_api_key", "Incorrect API key provided: sk-proj-****abcd."), "x-request-id", "req_oa1"));
        g = askOne(AiProviders.OPENAI_P, m, GPT_KEY, "gpt-6-luna", fast);
        ok(g.errs == 1 && g.status == 401 && g.done == 0, "chatgpt client: a refused key is a 401");
        eq(m.seen.size(), 1, "chatgpt client: a 401 is not retried");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(403, oaErr("invalid_request_error", "unsupported_country_region_territory", "Country, region, or territory not supported"), "x-request-id", "req_oa2"));
        g = askOne(AiProviders.OPENAI_P, m, GPT_KEY, "gpt-6-luna", fast);
        ok(g.errs == 1 && g.status == 403 && "invalid_request_error".equals(g.type) && "req_oa2".equals(g.rid) && g.msg.contains("Country") && g.done == 0,
                "chatgpt client: an error carries ChatGPT's type and message and the request id from x-request-id");
        eq(m.seen.size(), 1, "chatgpt client: a 403 is not retried");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(429, "{\"error\":{\"message\":\"Rate limit\",\"type\":\"requests\",\"param\":null,\"code\":\"insufficient_quota\"}}"));
        g = askOne(AiProviders.OPENAI_P, m, GPT_KEY, "gpt-6-luna", fast);
        eq(g.type, "insufficient_quota", "chatgpt client: no credit is recognised from the error code even when the type word says something else");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(429, oaErr("insufficient_quota", "insufficient_quota", "You exceeded your current quota")));
        g = askOne(AiProviders.OPENAI_P, m, GPT_KEY, "gpt-6-luna", fast);
        ok(g.status == 429 && "insufficient_quota".equals(g.type) && m.seen.size() == 1, "chatgpt client: no credit is a 429 insufficient_quota, never retried");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(400, oaErr("invalid_request_error", "unsupported_parameter", "Unsupported parameter: 'reasoning_effort' is not supported with this model.")))
                .then(AiJavaTest.stream(OA_OK));
        g = askOne(AiProviders.OPENAI_P, m, GPT_KEY, "gpt-6-luna", fast);
        ok(g.done == 1 && g.text.toString().equals("Hello!") && m.seen.size() == 2, "chatgpt client: a refused reasoning setting is retried once without it");
        ok(m.seen.get(0).body.contains("reasoning_effort") && !m.seen.get(1).body.contains("reasoning_effort"), "chatgpt client: the second body has no reasoning setting");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(503, oaErr("server_error", null, "overloaded"))).then(AiJavaTest.stream(OA_OK));
        g = askOne(AiProviders.OPENAI_P, m, GPT_KEY, "gpt-6-luna", fast);
        ok(g.done == 1 && m.seen.size() == 2, "chatgpt client: an overloaded server is tried once more");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(200, "{\"hello\":1}"));
        g = askOne(AiProviders.OPENAI_P, m, GPT_KEY, "gpt-6-luna", fast);
        ok(g.errs == 1 && "bad_response".equals(g.type), "chatgpt client: a plain 200 that is not a stream is a bad response");
        m.stop();

        // ---- Gemini
        m = new AiJavaTest.Mock().then(AiJavaTest.stream(GM_OK));
        g = askOne(AiProviders.GEMINI_P, m, GEM_KEY, "gemini-3.5-flash-lite", fast);
        eq(g.text.toString(), "Hello!", "gemini client: a streamed reply arrives");
        ok(g.done == 1 && g.errs == 0 && g.tin == 20 && g.tout == 5, "gemini client: one done with the tokens");
        s = m.seen.get(0);
        eq(s.path, "/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent", "gemini client: the model is in the path");
        eq(s.query, "alt=sse", "gemini client: asks for an event stream");
        eq(s.h.get("x-goog-api-key"), GEM_KEY, "gemini client: the key is in x-goog-api-key");
        ok(!s.h.containsKey("authorization") && !s.h.containsKey("x-api-key"), "gemini client: no other provider's headers");
        ok(!s.body.contains(GEM_KEY) && !s.path.contains(GEM_KEY) && (s.query == null || !s.query.contains(GEM_KEY)), "gemini client: the key is never in the body or the address");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(400, gmErr(400, "INVALID_ARGUMENT", "API key not valid. Please pass a valid API key.")));
        g = askOne(AiProviders.GEMINI_P, m, GEM_KEY, "gemini-3.5-flash-lite", fast);
        ok(g.errs == 1 && g.status == 400 && "authentication_error".equals(g.type), "gemini client: a refused key (400 API key not valid) is reported as an authentication error");
        eq(m.seen.size(), 1, "gemini client: a refused key is not retried");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(429, gmErr(429, "RESOURCE_EXHAUSTED", "You exceeded your current quota")));
        g = askOne(AiProviders.GEMINI_P, m, GEM_KEY, "gemini-3.5-flash-lite", fast);
        ok(g.status == 429 && "resource_exhausted".equals(g.type) && m.seen.size() == 1, "gemini client: a quota error is 429 resource_exhausted, never retried");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(429, "[" + gmErr(429, "RESOURCE_EXHAUSTED", "quota") + "]"));
        g = askOne(AiProviders.GEMINI_P, m, GEM_KEY, "gemini-3.5-flash-lite", fast);
        ok(g.status == 429 && "resource_exhausted".equals(g.type) && g.msg.equals("quota"), "gemini client: an error body wrapped in an array is read too");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(400, gmErr(400, "INVALID_ARGUMENT", "Unable to submit request because thinking_level is not supported by this model.")))
                .then(AiJavaTest.stream(GM_OK));
        g = askOne(AiProviders.GEMINI_P, m, GEM_KEY, "gemini-3.5-flash-lite", fast);
        ok(g.done == 1 && m.seen.size() == 2 && m.seen.get(0).body.contains("thinkingConfig") && !m.seen.get(1).body.contains("thinkingConfig"),
                "gemini client: a refused thinking setting is retried once without it");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(503, gmErr(503, "UNAVAILABLE", "The model is overloaded."))).then(AiJavaTest.stream(GM_OK));
        g = askOne(AiProviders.GEMINI_P, m, GEM_KEY, "gemini-3.5-flash-lite", fast);
        ok(g.done == 1 && m.seen.size() == 2, "gemini client: an overloaded model is tried once more");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.reply(404, gmErr(404, "NOT_FOUND", "models/gemini-x is not found for API version v1beta")));
        g = askOne(AiProviders.GEMINI_P, m, GEM_KEY, "gemini-x", fast);
        ok(g.status == 404 && "not_found".equals(g.type) && g.msg.contains("gemini-x"), "gemini client: an unknown model is a 404 not_found");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.stream(gmText("Hel")));
        g = askOne(AiProviders.GEMINI_P, m, GEM_KEY, "gemini-3.5-flash-lite", fast);
        ok(g.errs == 1 && "stream_cut".equals(g.type) && g.text.toString().equals("Hel") && g.done == 0 && m.seen.size() == 1, "gemini client: a stream cut after some text is an error, not retried");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.stream("")).then(AiJavaTest.stream(GM_OK));
        g = askOne(AiProviders.GEMINI_P, m, GEM_KEY, "gemini-3.5-flash-lite", fast);
        ok(g.done == 1 && m.seen.size() == 2, "gemini client: a stream that ends before any text is tried once more");
        m.stop();

        m = new AiJavaTest.Mock().then(AiJavaTest.stream(GM_OK));
        g = askOne(AiProviders.GEMINI_P, m, GEM_KEY, "a/../b", fast);
        ok(g.errs == 1 && "blocked".equals(g.type) && m.seen.isEmpty(), "gemini client: a model id that is not a plain id is never sent");
        m.stop();

        // ---- Claude is untouched
        m = new AiJavaTest.Mock().then(AiJavaTest.stream(AiJavaTest.OKSTREAM_A, AiJavaTest.OKSTREAM_B));
        g = askOne(AiProviders.ANTHROPIC_P, m, CLAUDE_KEY, fast.model, fast);
        ok(g.done == 1 && g.text.toString().equals("Hello!") && CLAUDE_KEY.equals(m.seen.get(0).h.get("x-api-key")) && !m.seen.get(0).h.containsKey("authorization"),
                "claude client: still speaks Claude's wire through the same client");
        m.stop();

        // ---- the fixed addresses
        Field f = AiClient.class.getDeclaredField("endpoint");
        f.setAccessible(true);
        eq(f.get(AiClient.production(AiProviders.OPENAI_P)), "https://api.openai.com/v1/chat/completions", "client: ChatGPT's production address");
        eq(f.get(AiClient.production(AiProviders.GEMINI_P)), AiProviders.GEMINI_P.endpoint, "client: Gemini's production address");
        eq(f.get(AiClient.production(AiProviders.ANTHROPIC_P)), "https://api.anthropic.com/v1/messages", "client: Claude's production address");
        eq(f.get(AiClient.production()), "https://api.anthropic.com/v1/messages", "client: the old way of asking for the production client is still Claude's");
        for (AiProviders.Provider p : new AiProviders.Provider[]{AiProviders.OPENAI_P, AiProviders.GEMINI_P, AiProviders.ANTHROPIC_P}) {
            m = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
            g = new AiJavaTest.Got();
            new AiClient(p, p == AiProviders.GEMINI_P ? geminiUrl(m) : openaiUrl(m), false, 2000, 800, 5000, 20).ask("k", "gemini-x", fast, g, new AiClient.Cancel());
            ok(g.errs == 1 && "blocked".equals(g.type) && m.seen.isEmpty(), "client: a normal " + p.id + " client refuses any address but its own");
            m.stop();
        }
    }

    // ------------------------------------------------------------------ the router

    static class Rec implements AiRouter.Out {
        final List<String> ev = Collections.synchronizedList(new ArrayList<String>());
        final StringBuilder text = new StringBuilder();
        volatile String stop;
        volatile int tin = -1;
        volatile int tout = -1;
        volatile String pv;
        volatile String md;
        volatile List<AiRouter.Fail> fell;
        volatile int status = -1;
        volatile String type;
        volatile String message;
        volatile String rid;
        volatile String kind;
        volatile List<AiRouter.Fail> tried;
        volatile Runnable afterFirstText;
        final List<String> swFrom = new ArrayList<String>();
        final List<String> swTo = new ArrayList<String>();

        public synchronized void onText(String piece) {
            text.append(piece);
            ev.add("t");
            Runnable r = afterFirstText;
            afterFirstText = null;
            if (r != null) {
                r.run();
            }
        }

        public void onDone(String s, int i, int o, String p, String m, List<AiRouter.Fail> f) {
            ev.add("x");
            stop = s;
            tin = i;
            tout = o;
            pv = p;
            md = m;
            fell = f;
        }

        public void onSwitch(String from, String to, AiRouter.Fail why) {
            ev.add("s:" + from + ">" + to + ":" + why.kind);
            swFrom.add(from);
            swTo.add(to);
        }

        public void onError(int st, String t, String m, String r, String k, String p, List<AiRouter.Fail> tr) {
            ev.add("e");
            status = st;
            type = t;
            message = m;
            rid = r;
            kind = k;
            pv = p;
            tried = tr;
        }

        /** The event order with runs of text collapsed: "t s:anthropic>gemini:key t x". */
        String seq() {
            StringBuilder b = new StringBuilder();
            String last = "";
            synchronized (ev) {
                for (String e : ev) {
                    if (e.equals("t") && last.equals("t")) {
                        continue;
                    }
                    if (b.length() > 0) {
                        b.append(' ');
                    }
                    b.append(e);
                    last = e;
                }
            }
            return b.toString();
        }
    }

    static AiRouter.Clients clientsFor(final AiJavaTest.Mock a, final AiJavaTest.Mock o, final AiJavaTest.Mock g) {
        return new AiRouter.Clients() {
            public AiClient forProvider(AiProviders.Provider p) {
                if (p == AiProviders.ANTHROPIC_P) {
                    return clientFor(p, a);
                }
                return p == AiProviders.OPENAI_P ? clientFor(p, o) : clientFor(p, g);
            }
        };
    }

    static AiRouter.Slot slot(AiProviders.Provider p, String key) {
        return new AiRouter.Slot(p, key);
    }

    static final String CLAUDE_OK = AiJavaTest.OKSTREAM_A + AiJavaTest.OKSTREAM_B;

    static void router() throws Exception {
        AiPolicy.Request fast = chatTier("fast");

        // 1. the first provider answers: nothing else is called
        AiJavaTest.Mock a = new AiJavaTest.Mock().then(AiJavaTest.stream(CLAUDE_OK));
        AiJavaTest.Mock o = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        AiJavaTest.Mock g = new AiJavaTest.Mock().then(AiJavaTest.stream(GM_OK));
        Rec r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, o, g));
        eq(r.seq(), "t x", "router: one provider answers, text then done");
        eq(r.text.toString(), "Hello!", "router: the text is the answer");
        ok("anthropic".equals(r.pv) && fast.model.equals(r.md) && r.fell.isEmpty() && "end_turn".equals(r.stop), "router: done says who answered and with which model, and nobody failed before");
        ok(o.seen.isEmpty() && g.seen.isEmpty(), "router: the other providers are never called");
        eq(CLAUDE_KEY, a.seen.get(0).h.get("x-api-key"), "router: Claude gets its own key");
        a.stop();
        o.stop();
        g.stop();

        // 2. her order is used: Gemini first
        a = new AiJavaTest.Mock().then(AiJavaTest.stream(CLAUDE_OK));
        o = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        g = new AiJavaTest.Mock().then(AiJavaTest.stream(GM_OK));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.GEMINI_P, GEM_KEY), slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, o, g));
        ok("gemini".equals(r.pv) && a.seen.isEmpty() && g.seen.size() == 1 && "gemini-3.5-flash-lite".equals(r.md), "router: the first provider in her order is asked first (Gemini, its fast model)");
        eq(GEM_KEY, g.seen.get(0).h.get("x-goog-api-key"), "router: Gemini gets its own key");
        eq(r.tout, 5, "router: tokens from the provider that answered");
        a.stop();
        o.stop();
        g.stop();

        // 3. the first one is refused (no credit): the next answers, and the page is told in between
        a = new AiJavaTest.Mock().then(AiJavaTest.reply(400, AiJavaTest.err("invalid_request_error", "Your credit balance is too low to access the Anthropic API.")));
        o = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        g = new AiJavaTest.Mock();
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, o, g));
        eq(r.seq(), "s:anthropic>openai:credit t x", "router: no credit at Claude: switch, then ChatGPT answers");
        ok("openai".equals(r.pv) && "gpt-6-luna".equals(r.md) && r.fell.size() == 1 && "anthropic".equals(r.fell.get(0).pv) && "credit".equals(r.fell.get(0).kind)
                && r.fell.get(0).status == 400, "router: done lists who failed and why");
        eq(r.text.toString(), "Hello!", "router: only the second provider's text reaches the page");
        eq(GPT_KEY, o.seen.get(0).h.get("authorization").substring(7), "router: ChatGPT gets only its own key");
        a.stop();
        o.stop();
        g.stop();

        // 4. two fail, the third answers
        a = new AiJavaTest.Mock().then(AiJavaTest.reply(401, AiJavaTest.err("authentication_error", "invalid x-api-key")));
        o = new AiJavaTest.Mock().then(AiJavaTest.reply(429, oaErr("insufficient_quota", "insufficient_quota", "You exceeded your current quota")));
        g = new AiJavaTest.Mock().then(AiJavaTest.stream(GM_OK));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY), slot(AiProviders.GEMINI_P, GEM_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, o, g));
        eq(r.seq(), "s:anthropic>openai:key s:openai>gemini:credit t x", "router: Claude's key refused, ChatGPT out of credit, Gemini answers");
        ok("gemini".equals(r.pv) && r.fell.size() == 2 && "openai".equals(r.fell.get(1).pv), "router: done lists both failures in order");
        a.stop();
        o.stop();
        g.stop();

        // 5. everyone fails: one final error that lists them all
        a = new AiJavaTest.Mock().then(AiJavaTest.reply(401, AiJavaTest.err("authentication_error", "invalid x-api-key")));
        o = new AiJavaTest.Mock().then(AiJavaTest.reply(401, oaErr("invalid_request_error", "invalid_api_key", "Incorrect API key provided.")));
        g = new AiJavaTest.Mock().then(AiJavaTest.reply(503, gmErr(503, "UNAVAILABLE", "The model is overloaded.")));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY), slot(AiProviders.GEMINI_P, GEM_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, o, g));
        eq(r.seq(), "s:anthropic>openai:key s:openai>gemini:key e", "router: all three fail: two switches, one final error");
        ok("gemini".equals(r.pv) && r.status == 503 && "busy".equals(r.kind) && "unavailable".equals(r.type) && r.tried.size() == 3, "router: the final error is the last provider's, with all three listed");
        ok("anthropic".equals(r.tried.get(0).pv) && "key".equals(r.tried.get(0).kind) && "openai".equals(r.tried.get(1).pv) && "busy".equals(r.tried.get(2).kind), "router: the list keeps her order and each reason");
        eq(g.seen.size(), 2, "router: the last provider's own retry for an overloaded model happened inside the client");
        a.stop();
        o.stop();
        g.stop();

        // 6. only one provider and it fails: a normal error, nothing to switch to
        a = new AiJavaTest.Mock().then(AiJavaTest.reply(429, AiJavaTest.err("rate_limit_error", "slow down")));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, new AiJavaTest.Mock(), new AiJavaTest.Mock()));
        ok("e".equals(r.seq()) && r.status == 429 && "limit".equals(r.kind) && "anthropic".equals(r.pv) && r.tried.size() == 1, "router: a single provider that fails gives one error");
        a.stop();

        // 7. a failure after text reached the page is final: nothing is switched, nothing shown twice
        a = new AiJavaTest.Mock().then(AiJavaTest.stream(AiJavaTest.start() + AiJavaTest.delta(0, "Par")));
        o = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, o, new AiJavaTest.Mock()));
        eq(r.seq(), "t e", "router: a stream cut after some text ends with an error and does not switch");
        ok("Par".equals(r.text.toString()) && "anthropic".equals(r.pv) && "net".equals(r.kind) && o.seen.isEmpty() && r.tried != null && r.tried.size() == 1, "router: the partial text stays, the next provider is not called");
        a.stop();
        o.stop();

        // 7b. the error that ends an answer that had started is cut short as well
        a = new AiJavaTest.Mock().then(AiJavaTest.stream(AiJavaTest.start() + AiJavaTest.delta(0, "Par")
                + AiJavaTest.ev("error", "{\"type\":\"error\",\"error\":{\"type\":\"overloaded_error\",\"message\":" + Json.quote(AiJavaTest.repeat("z", 900)) + "}}")));
        o = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, o, new AiJavaTest.Mock()));
        ok("t e".equals(r.seq()) && "busy".equals(r.kind) && r.message.length() == 400 && o.seen.isEmpty(), "router: an error after some text is final and its words are cut to 400 characters");
        ok(r.tried != null && r.tried.size() == 1 && r.tried.get(0).message.length() == 200, "router: and the line about it in the list is cut to 200");
        a.stop();
        o.stop();

        // 8. a refusal with no text moves on; a refusal with text is an answer
        a = new AiJavaTest.Mock().then(AiJavaTest.stream(AiJavaTest.start() + AiJavaTest.finish("refusal", 2)));
        o = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, o, new AiJavaTest.Mock()));
        eq(r.seq(), "s:anthropic>openai:refusal t x", "router: a model that refuses without saying anything is skipped");
        a.stop();
        o.stop();
        a = new AiJavaTest.Mock().then(AiJavaTest.stream(AiJavaTest.start() + AiJavaTest.delta(0, "Sorry,") + AiJavaTest.finish("refusal", 2)));
        o = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, o, new AiJavaTest.Mock()));
        ok("t x".equals(r.seq()) && "refusal".equals(r.stop) && o.seen.isEmpty(), "router: a refusal that came with words is an answer, not a failure");
        a.stop();
        o.stop();
        a = new AiJavaTest.Mock().then(AiJavaTest.stream(AiJavaTest.start() + AiJavaTest.finish("refusal", 2)));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, new AiJavaTest.Mock(), new AiJavaTest.Mock()));
        ok("x".equals(r.seq()) && "refusal".equals(r.stop), "router: the last provider's empty refusal is passed on as the answer");
        a.stop();
        g = new AiJavaTest.Mock().then(AiJavaTest.stream(gm("{\"promptFeedback\":{\"blockReason\":\"SAFETY\"}}")));
        o = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.GEMINI_P, GEM_KEY), slot(AiProviders.OPENAI_P, GPT_KEY)), fast, r, new AiClient.Cancel(), clientsFor(new AiJavaTest.Mock(), o, g));
        eq(r.seq(), "s:gemini>openai:refusal t x", "router: a question Gemini blocks goes to the next provider");
        g.stop();
        o.stop();

        // 9. a model that does not exist: the next model of the same provider first
        o = new AiJavaTest.Mock().then(AiJavaTest.reply(404, oaErr("invalid_request_error", "model_not_found", "The model `gpt-6-luna` does not exist or you do not have access to it."))).then(AiJavaTest.stream(OA_OK));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.OPENAI_P, GPT_KEY)), fast, r, new AiClient.Cancel(), clientsFor(new AiJavaTest.Mock(), o, new AiJavaTest.Mock()));
        eq(r.seq(), "t x", "router: an unknown model is replaced by the next one of the same provider without telling the page");
        ok(o.seen.size() == 2 && Json.str(Json.map(Json.parse(o.seen.get(0).body)).get("model")).equals("gpt-6-luna")
                && Json.str(Json.map(Json.parse(o.seen.get(1).body)).get("model")).equals(AiProviders.models(AiProviders.OPENAI_P, "fast", "").get(1)), "router: the second request names the alternate model");
        eq(r.md, AiProviders.models(AiProviders.OPENAI_P, "fast", "").get(1), "router: done names the model that answered");
        o.stop();
        // ... and when every model of a provider is unknown, the next provider is used
        o = new AiJavaTest.Mock().then(AiJavaTest.reply(404, oaErr("invalid_request_error", "model_not_found", "no such model")));
        g = new AiJavaTest.Mock().then(AiJavaTest.stream(GM_OK));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.OPENAI_P, GPT_KEY), slot(AiProviders.GEMINI_P, GEM_KEY)), fast, r, new AiClient.Cancel(), clientsFor(new AiJavaTest.Mock(), o, g));
        eq(r.seq(), "s:openai>gemini:model t x", "router: no model of ChatGPT works: switch to Gemini");
        eq(o.seen.size(), AiProviders.models(AiProviders.OPENAI_P, "fast", "").size(), "router: every model of ChatGPT was tried once");
        o.stop();
        g.stop();
        // a 401 never tries the other models of the same provider (the key is the problem)
        o = new AiJavaTest.Mock().then(AiJavaTest.reply(401, oaErr("invalid_request_error", "invalid_api_key", "bad key")));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.OPENAI_P, GPT_KEY)), fast, r, new AiClient.Cancel(), clientsFor(new AiJavaTest.Mock(), o, new AiJavaTest.Mock()));
        ok(o.seen.size() == 1 && "key".equals(r.kind), "router: a refused key is tried once, not once per model");
        o.stop();

        // 10. keys never travel back: not even when a server repeats them
        // (the first one is long, with Claude's key across the place where a message is cut: the key goes out first, then the text is cut, so no half key can stay)
        a = new AiJavaTest.Mock().then(AiJavaTest.reply(400, AiJavaTest.err("invalid_request_error", "bad " + AiJavaTest.repeat("x", 180) + CLAUDE_KEY + " and also " + GPT_KEY + " and " + GEM_KEY + AiJavaTest.repeat("y", 400))));
        o = new AiJavaTest.Mock().then(AiJavaTest.reply(400, oaErr("invalid_request_error", null, "echo " + GPT_KEY + " " + CLAUDE_KEY)));
        // (the last one names the other services' keys too: the final error is cleaned the same way as the others)
        g = new AiJavaTest.Mock().then(AiJavaTest.reply(403, gmErr(403, "PERMISSION_DENIED", "denied for " + GEM_KEY + " " + CLAUDE_KEY + " " + GPT_KEY)));
        r = new Rec();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY), slot(AiProviders.GEMINI_P, GEM_KEY)), fast, r, new AiClient.Cancel(), clientsFor(a, o, g));
        String blob = r.message + "|" + r.tried.get(0).message + "|" + r.tried.get(1).message + "|" + r.tried.get(2).message;
        ok(!blob.contains(CLAUDE_KEY) && !blob.contains(GPT_KEY) && !blob.contains(GEM_KEY), "router: no key survives in any message the page can see");
        ok(r.tried.get(0).message.contains("[key]") && r.message.contains("[key]"), "router: where a key was, the text says [key]");
        for (AiRouter.Fail f : r.tried) {
            ok(f.message.length() <= 200, "router: a failure message is short (" + f.pv + ")");
        }
        ok(r.tried.get(0).message.length() == 200 && !r.tried.get(0).message.contains(CLAUDE_KEY.substring(0, 12)), "router: a long message is cut to 200 characters and no piece of a key is left in it");
        ok(r.message.length() <= 400, "router: the final error is short too");
        a.stop();
        o.stop();
        g.stop();

        // 11. cancel: nothing reaches the page, nothing more is called
        a = new AiJavaTest.Mock().then(AiJavaTest.stream(CLAUDE_OK));
        r = new Rec();
        AiClient.Cancel pre = new AiClient.Cancel();
        pre.flag();
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY)), fast, r, pre, clientsFor(a, new AiJavaTest.Mock(), new AiJavaTest.Mock()));
        ok(r.ev.isEmpty() && a.seen.isEmpty(), "router: cancelled before the start: nothing at all");
        a.stop();
        a = new AiJavaTest.Mock().then(AiJavaTest.stream(AiJavaTest.start() + AiJavaTest.delta(0, "One") + AiJavaTest.delta(0, "Two") + AiJavaTest.finish("end_turn", 4)));
        o = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        r = new Rec();
        final AiClient.Cancel mid = new AiClient.Cancel();
        r.afterFirstText = new Runnable() {
            public void run() {
                mid.flag();
            }
        };
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY)), fast, r, mid, clientsFor(a, o, new AiJavaTest.Mock()));
        ok(!r.seq().contains("x") && !r.seq().contains("e") && o.seen.isEmpty(), "router: cancelled while answering: no done, no error, no other provider");
        a.stop();
        o.stop();
        a = new AiJavaTest.Mock().then(AiJavaTest.reply(401, AiJavaTest.err("authentication_error", "bad")));
        o = new AiJavaTest.Mock().then(AiJavaTest.stream(OA_OK));
        r = new Rec();
        final AiClient.Cancel between = new AiClient.Cancel();
        a.then(AiJavaTest.reply(401, AiJavaTest.err("authentication_error", "bad")));
        AiRouter.run(Arrays.asList(slot(AiProviders.ANTHROPIC_P, CLAUDE_KEY), slot(AiProviders.OPENAI_P, GPT_KEY)), fast, new Rec() {
            @Override
            public void onSwitch(String from, String to, AiRouter.Fail why) {
                super.onSwitch(from, to, why);
                between.flag();
            }
        }, between, clientsFor(a, o, new AiJavaTest.Mock()));
        ok(o.seen.isEmpty(), "router: cancelled at the moment of a switch: the next provider is not called");
        a.stop();
        o.stop();

        // 12. no provider with a key (and, when it was cancelled before, not even that is reported)
        r = new Rec();
        AiClient.Cancel pre2 = new AiClient.Cancel();
        pre2.flag();
        AiRouter.run(new ArrayList<AiRouter.Slot>(), fast, r, pre2, clientsFor(new AiJavaTest.Mock(), new AiJavaTest.Mock(), new AiJavaTest.Mock()));
        ok(r.ev.isEmpty(), "router: cancelled before the start with nothing to ask: no error is reported");
        r = new Rec();
        AiRouter.run(new ArrayList<AiRouter.Slot>(), fast, r, new AiClient.Cancel(), clientsFor(new AiJavaTest.Mock(), new AiJavaTest.Mock(), new AiJavaTest.Mock()));
        ok("e".equals(r.seq()) && "no_key".equals(r.type) && r.tried.isEmpty(), "router: nothing to ask gives a no_key error");

        // 13. a connection test goes through the same path with the fast models and the small limit
        g = new AiJavaTest.Mock().then(AiJavaTest.stream(GM_OK));
        r = new Rec();
        AiPolicy.Request ping = AiPolicy.parse(AiJavaTest.req("ping", null, null, null), AiJavaTest.TODAY);
        AiRouter.run(Arrays.asList(slot(AiProviders.GEMINI_P, GEM_KEY)), ping, r, new AiClient.Cancel(), clientsFor(new AiJavaTest.Mock(), new AiJavaTest.Mock(), g));
        ok("t x".equals(r.seq()) && g.seen.get(0).body.contains("\"maxOutputTokens\":256") && g.seen.get(0).path.contains("gemini-3.5-flash-lite"), "router: a connection test uses the small limit and the fast model");
        g.stop();
    }

    // ------------------------------------------------------------------ what the page is told

    static void events() throws Exception {
        List<AiRouter.Fail> none = new ArrayList<AiRouter.Fail>();
        Map<String, Object> x = Json.map(Json.parse(AiRouter.doneJson("end_turn", 12, 34, "gemini", "gemini-3.8-flash", none)));
        eq(Json.str(x.get("stop")), "end_turn", "events: done carries the stop reason");
        ok(Json.integer(x.get("in"), -1) == 12 && Json.integer(x.get("out"), -1) == 34, "events: done carries the tokens");
        eq(Json.str(x.get("pv")), "gemini", "events: done carries the provider");
        eq(Json.str(x.get("md")), "gemini-3.8-flash", "events: done carries the model");
        eq(Json.list(x.get("fell")).size(), 0, "events: done carries an empty list when nobody failed");
        Map<String, Object> neg = Json.map(Json.parse(AiRouter.doneJson(null, -5, -1, "anthropic", "m", none)));
        ok("".equals(Json.str(neg.get("stop"))) && Json.integer(neg.get("in"), -1) == 0 && Json.integer(neg.get("out"), -1) == 0, "events: a missing stop reason and negative tokens are cleaned");

        AiRouter.Fail f = new AiRouter.Fail("openai", 429, "insufficient_quota", "credit", "You exceeded \"your\" quota\n");
        Map<String, Object> d = Json.map(Json.parse(AiRouter.doneJson("end_turn", 1, 1, "gemini", "g", Arrays.asList(f))));
        Map<String, Object> fe = Json.map(Json.list(d.get("fell")).get(0));
        ok("openai".equals(Json.str(fe.get("pv"))) && "credit".equals(Json.str(fe.get("kind"))) && Json.integer(fe.get("status"), 0) == 429 && "insufficient_quota".equals(Json.str(fe.get("type")))
                && Json.str(fe.get("message")).contains("quota"), "events: a failure carries provider, kind, status, type and message");

        Map<String, Object> s = Json.map(Json.parse(AiRouter.switchJson("anthropic", "gemini", f)));
        ok("anthropic".equals(Json.str(s.get("from"))) && "gemini".equals(Json.str(s.get("to"))) && "credit".equals(Json.str(s.get("kind"))) && Json.integer(s.get("status"), -1) == 429,
                "events: a switch says from, to, why");

        Map<String, Object> e = Json.map(Json.parse(AiRouter.errorJson(503, "unavailable", "overloaded", "req_1", "busy", "gemini", Arrays.asList(f))));
        ok(Json.integer(e.get("status"), 0) == 503 && "unavailable".equals(Json.str(e.get("type"))) && "overloaded".equals(Json.str(e.get("message"))) && "req_1".equals(Json.str(e.get("rid")))
                && "busy".equals(Json.str(e.get("kind"))) && "gemini".equals(Json.str(e.get("pv"))) && Json.list(e.get("tried")).size() == 1, "events: an error carries everything the page shows");
        Map<String, Object> e0 = Json.map(Json.parse(AiRouter.errorJson(0, null, null, null, null, null, null)));
        ok(e0.containsKey("rid") && e0.get("rid") == null && "".equals(Json.str(e0.get("type"))) && "other".equals(Json.str(e0.get("kind"))) && Json.list(e0.get("tried")).isEmpty(),
                "events: an error with nothing in it is still well formed");
        String line = AiRouter.errorJson(0, "x", "a\u2028b\u2029c", null, "net", "gemini", none);
        ok(line.indexOf('\u2028') < 0 && line.indexOf('\u2029') < 0, "events: no raw line separator in a payload");

        Map<String, String> seen = new HashMap<String, String>();
        seen.put("k", AiRouter.scrub("x " + CLAUDE_KEY + " y " + GPT_KEY + " z", Arrays.asList(CLAUDE_KEY, GPT_KEY, GEM_KEY)));
        eq(seen.get("k"), "x [key] y [key] z", "events: scrub replaces every key everywhere in a text");
        eq(AiRouter.scrub(null, Arrays.asList(CLAUDE_KEY)), "", "events: scrub of null is empty");
        eq(AiRouter.scrub("abc", new ArrayList<String>()), "abc", "events: scrub without keys leaves the text");
    }
}
