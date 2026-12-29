package app.saveplan.budget;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * The AI services the assistant can use, and everything that is different between them: the one fixed address of each,
 * the shape of its key, its model names, its limits, and what an error from it means. Plain Java (no Android classes) so
 * every rule is tested on a computer.
 *
 * Why the key shapes never overlap: a key is only ever sent to the provider it belongs to, so each provider accepts only
 * its own shape (Claude "sk-ant-", ChatGPT "sk-" but not "sk-ant-" or OpenRouter's "sk-or-", Gemini "AIza" or the newer "AQ.").
 * A key pasted into the wrong box is refused, never sent anywhere.
 */
final class AiProviders {
    static final int MAX = 3;
    static final String ANTHROPIC = "anthropic";
    static final String OPENAI = "openai";
    static final String GEMINI = "gemini";

    /** The model name goes into Gemini's address, so it has to be a plain id (letters, digits, dot, dash, underscore). */
    private static final Pattern MODEL_ID = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$");

    static final class Provider {
        final String id;
        final String label;
        /** How the request is written and the answer read: "anthropic", "openai" (Chat Completions) or "gemini" (native streamGenerateContent). */
        final String wire;
        /** The only address this provider is ever called at. Gemini's holds {model}. */
        final String endpoint;
        /** The name its key is stored under (Claude keeps "k", the name an earlier version used). */
        final String slot;
        private final Pattern keyShape;
        private final String[] fast;
        private final String[] smart;

        Provider(String id, String label, String wire, String endpoint, String slot, String keyShape, String[] fast, String[] smart) {
            this.id = id;
            this.label = label;
            this.wire = wire;
            this.endpoint = endpoint;
            this.slot = slot;
            this.keyShape = Pattern.compile(keyShape);
            this.fast = fast;
            this.smart = smart;
        }

        boolean accepts(String cleanKey) {
            return cleanKey != null && keyShape.matcher(cleanKey).matches();
        }

        /** The address to call for a model, or null when the model id is not a plain id. Only Gemini's address holds the model. */
        String url(String address, String model) {
            if (address == null) {
                return null;
            }
            if (address.indexOf("{model}") < 0) {
                return address;
            }
            if (model == null || !MODEL_ID.matcher(model).matches()) {
                return null;
            }
            return address.replace("{model}", model);
        }

        @Override
        public String toString() {
            return id;
        }
    }

    static final Provider ANTHROPIC_P = new Provider(ANTHROPIC, "Claude", "anthropic", AiPolicy.ENDPOINT, "k",
            "^sk-ant-[A-Za-z0-9_-]{16,400}$", new String[0], new String[0]);
    static final Provider OPENAI_P = new Provider(OPENAI, "ChatGPT", "openai", "https://api.openai.com/v1/chat/completions", "k_oa",
            "^sk-(?!ant-)(?!or-)[A-Za-z0-9_-]{20,400}$",
            new String[]{"gpt-6-luna", "gpt-6.1-terra"}, new String[]{"gpt-6.2-sol", "gpt-6.1-terra"});
    static final Provider GEMINI_P = new Provider(GEMINI, "Gemini", "gemini",
            "https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse", "k_gm",
            "^(AIza[0-9A-Za-z_-]{30,60}|AQ\\.[0-9A-Za-z._-]{20,300})$",
            new String[]{"gemini-3.5-flash-lite", "gemini-3.1-flash-lite"}, new String[]{"gemini-3.8-flash", "gemini-helium"});

    private static final List<Provider> ALL = Collections.unmodifiableList(Arrays.asList(ANTHROPIC_P, OPENAI_P, GEMINI_P));

    private AiProviders() {
    }

    static List<Provider> all() {
        return ALL;
    }

    /** The provider with exactly this id, or null. */
    static Provider byId(String id) {
        if (id == null) {
            return null;
        }
        for (Provider p : ALL) {
            if (p.id.equals(id)) {
                return p;
            }
        }
        return null;
    }

    // ---- the key ----

    /** A pasted text with quotes, any kind of whitespace and invisible spaces removed; null when it is absent or absurdly long. */
    private static String clean(String raw) {
        if (raw == null || raw.length() > 600) {
            return null;
        }
        StringBuilder b = new StringBuilder(raw.length());
        for (int k = 0; k < raw.length(); k++) {
            char c = raw.charAt(k);
            if (Character.isWhitespace(c) || c == '"' || c == '\'' || c == 0x00A0 || c == 0x200B || c == 0x200C || c == 0x200D
                    || c == 0x2060 || c == 0xFEFF) {
                continue;
            }
            b.append(c);
        }
        return b.toString();
    }

    /** The key as pasted, cleaned, or null when it does not have the shape of this provider's keys. */
    static String normalizeKey(String providerId, String raw) {
        Provider p = byId(providerId);
        String s = p == null ? null : clean(raw);
        return s != null && p.accepts(s) ? s : null;
    }

    /** The id of the provider this key belongs to, or null when it is nobody's. */
    static String detect(String raw) {
        String s = clean(raw);
        if (s == null) {
            return null;
        }
        for (Provider p : ALL) {
            if (p.accepts(s)) {
                return p.id;
            }
        }
        return null;
    }

    /** The last four characters, for "which key is saved?" */
    static String hint(String key) {
        return key == null || key.length() < 8 ? "" : key.substring(key.length() - 4);
    }

    // ---- the order the page asks for ----

    /**
     * The providers a request may use, in the order the page chose, from {"prov":["gemini","anthropic"]}.
     * Without "prov" (an older page) it is Claude alone. Unknown names, repeats and other values are dropped, at most three are kept,
     * and anything that is not a list gives no provider at all.
     */
    static List<String> order(String json) {
        List<String> out = new ArrayList<String>();
        if (json == null) {
            return out;
        }
        Map<String, Object> o;
        try {
            o = Json.map(Json.parse(json));
        } catch (Json.ParseException e) {
            return out;
        }
        if (o == null) {
            return out;
        }
        if (!o.containsKey("prov")) {
            out.add(ANTHROPIC);
            return out;
        }
        List<Object> l = Json.list(o.get("prov"));
        if (l == null) {
            return out;
        }
        for (Object x : l) {
            Provider p = byId(Json.str(x));
            if (p != null && !out.contains(p.id) && out.size() < MAX) {
                out.add(p.id);
            }
        }
        return out;
    }

    // ---- models and limits ----

    /**
     * The models to try for a request, best first. Claude uses the one the request chose. For the others a short list: if the first
     * name is unknown to the service (it was renamed or retired), the next one is tried before giving up on the provider.
     * tier is "ping", "fast" or "smart"; a connection test uses the fast models.
     */
    static List<String> models(Provider p, String tier, String anthropicModel) {
        if (p == null || p == ANTHROPIC_P) {
            return Collections.singletonList(anthropicModel == null ? AiPolicy.MODEL_FAST : anthropicModel);
        }
        return new ArrayList<String>(Arrays.asList("smart".equals(tier) ? p.smart : p.fast));
    }

    /** The answer limit for ChatGPT and Gemini (thinking and reasoning count inside it, so it is generous). Claude's limits come with the request. */
    static int maxTokens(Provider p, String tier) {
        if (p == null || p == ANTHROPIC_P) {
            return 0;
        }
        if ("ping".equals(tier)) {
            return 256;
        }
        return "smart".equals(tier) ? 12000 : 8192;
    }

    /** How much ChatGPT reasons ("low", "medium") or Gemini thinks ("LOW", "MEDIUM", the names Google's API uses). Null for Claude. */
    static String effort(Provider p, String tier) {
        if (p == OPENAI_P) {
            return "smart".equals(tier) ? "medium" : "low";
        }
        if (p == GEMINI_P) {
            return "smart".equals(tier) ? "MEDIUM" : "LOW";
        }
        return null;
    }

    // ---- why a call failed, in one word the page can turn into a sentence ----

    /**
     * credit (no balance or no quota to pay with) | region (not offered in this country) | key (refused or not allowed) |
     * model (that model is not available) | limit (too many requests) | busy (the service is overloaded or down) |
     * request (the service rejected what was sent) | net (no connection, a timeout or a cut stream) | refusal | blocked | other.
     * Credit and region come first: a missing balance or a country limit is answered with the same status codes as a bad key.
     */
    static String kind(String providerId, int status, String type, String message) {
        String t = type == null ? "" : type.toLowerCase(Locale.ROOT);
        String m = message == null ? "" : message.toLowerCase(Locale.ROOT);
        if (status == 402 || t.equals("billing_error") || t.equals("insufficient_quota") || m.contains("credit balance is too low")) {
            return "credit";
        }
        if (m.contains("free tier is not available") || m.contains("territory not supported")
                || (m.contains("country") && (m.contains("not supported") || m.contains("not available")))) {
            return "region";
        }
        if (status == 401 || status == 403 || t.equals("authentication_error") || t.equals("permission_error") || t.equals("permission_denied")
                || t.equals("unauthenticated") || m.contains("api key not valid") || m.contains("api key expired") || m.contains("invalid api key")
                || m.contains("incorrect api key")) {
            return "key";
        }
        if (status == 404 || (status == 400 && m.contains("model") && (m.contains("not found") || m.contains("does not exist")
                || m.contains("not supported") || m.contains("deprecated") || m.contains("no such model")))) {
            return "model";
        }
        if (status == 429 || t.equals("rate_limit_error") || t.equals("rate_limit_exceeded")) {
            return "limit";
        }
        if (status >= 500 || t.equals("overloaded_error") || t.equals("unavailable") || t.equals("deadline_exceeded") || t.equals("server_error")
                || t.equals("timeout_error")) {
            return "busy";
        }
        if (status == 400 || status == 413 || status == 422) {
            return "request";
        }
        if (t.equals("network") || t.equals("timeout") || t.equals("stream_cut") || t.equals("bad_response") || t.equals("redirect")) {
            return "net";
        }
        if (t.equals("refusal")) {
            return "refusal";
        }
        if (t.equals("blocked")) {
            return "blocked";
        }
        return "other";
    }
}
