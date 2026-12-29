package app.saveplan.budget;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Asks the user's AI services one after another, in the order she chose, until one answers. It decides only this:
 * - a service that fails BEFORE any text reached the page (no credit, a refused key, overloaded, a model that no longer
 *   exists, a question it refuses to answer) is skipped, the page is told in one event, and the next service is asked;
 * - a failure AFTER text reached the page is final: the partial answer stays and nothing is asked twice;
 * - a model name that the service does not know is replaced by the next model of the same service first;
 * - cancelling at any moment ends everything quietly.
 * Every message the page can see has all of the user's keys taken out of it first, and is cut short afterwards (in that
 * order, so a key can never survive by being cut in half). Plain Java, tested on a computer against mock servers.
 */
final class AiRouter {
    private AiRouter() {
    }

    /** One service the user has a key for. */
    static final class Slot {
        final AiProviders.Provider p;
        final String key;

        Slot(AiProviders.Provider p, String key) {
            this.p = p;
            this.key = key;
        }
    }

    /** Why one service was skipped. The message is short and has no key in it. */
    static final class Fail {
        final String pv;
        final int status;
        final String type;
        final String kind;
        final String message;

        Fail(String pv, int status, String type, String kind, String message) {
            this.pv = pv;
            this.status = status;
            this.type = type;
            this.kind = kind;
            this.message = message;
        }
    }

    /** What the page is told. Exactly one onDone or onError ends a run (none after a cancel). */
    interface Out {
        void onText(String piece);

        /** The next service is about to be asked because the previous one failed. */
        void onSwitch(String from, String to, Fail why);

        /** fell = the services that failed before this one answered, in order. */
        void onDone(String stop, int tokensIn, int tokensOut, String provider, String model, List<Fail> fell);

        /** The last service's error; tried = every service that failed, in order, this one last. */
        void onError(int status, String type, String message, String requestId, String kind, String provider, List<Fail> tried);
    }

    interface Clients {
        AiClient forProvider(AiProviders.Provider p);
    }

    static Clients production() {
        return new Clients() {
            @Override
            public AiClient forProvider(AiProviders.Provider p) {
                return AiClient.production(p);
            }
        };
    }

    private static final int FAIL_CHARS = 200;
    private static final int ERROR_CHARS = 400;

    /** What one call to one service produced. */
    private static final class Capture implements AiClient.Listener {
        private final Out out;
        private final AiClient.Cancel cancel;
        int chars;
        boolean done;
        String stop = "";
        int tin;
        int tout;
        boolean failed;
        int status;
        String type = "";
        String message = "";
        String rid;

        Capture(Out out, AiClient.Cancel cancel) {
            this.out = out;
            this.cancel = cancel;
        }

        @Override
        public void onText(String piece) {
            if (cancel.isOn() || piece == null || piece.length() == 0) {
                return;
            }
            chars += piece.length();
            out.onText(piece);
        }

        @Override
        public void onDone(String stopReason, int tokensIn, int tokensOut) {
            done = true;
            stop = stopReason == null ? "" : stopReason;
            tin = tokensIn;
            tout = tokensOut;
        }

        @Override
        public void onError(int st, String t, String m, String requestId) {
            failed = true;
            status = st;
            type = t == null ? "" : t;
            message = m == null ? "" : m;
            rid = requestId;
        }
    }

    /** Asks the slots in order. */
    static void run(List<Slot> slots, AiPolicy.Request req, Out out, AiClient.Cancel cancel, Clients clients) {
        if (cancel.isOn()) {
            return;
        }
        if (slots == null || slots.isEmpty()) {
            out.onError(0, "no_key", "", null, "other", "", new ArrayList<Fail>());
            return;
        }
        List<String> keys = new ArrayList<String>();
        for (Slot s : slots) {
            keys.add(s.key);
        }
        List<Fail> fell = new ArrayList<Fail>();
        for (int i = 0; i < slots.size(); i++) {
            Slot s = slots.get(i);
            boolean hasNext = i + 1 < slots.size();
            AiClient client = clients.forProvider(s.p);
            List<String> models = AiProviders.models(s.p, req.tier, req.model);
            Fail fail = null;
            Capture last = null;
            for (int m = 0; m < models.size(); m++) {
                if (cancel.isOn()) {
                    return;
                }
                Capture cap = new Capture(out, cancel);
                client.ask(s.key, models.get(m), req, cap, cancel);
                if (cancel.isOn()) {
                    return;
                }
                last = cap;
                if (cap.done) {
                    if ("refusal".equals(cap.stop) && cap.chars == 0 && hasNext) {
                        fail = new Fail(s.p.id, 0, "refusal", "refusal", "");
                        break;
                    }
                    out.onDone(cap.stop, Math.max(0, cap.tin), Math.max(0, cap.tout), s.p.id, models.get(m), fell);
                    return;
                }
                if (!cap.failed) {
                    cap.failed = true;
                    cap.type = "network"; // the client ended without telling anything: treat it as a lost connection
                }
                String msg = scrub(cap.message, keys);
                String kind = AiProviders.kind(s.p.id, cap.status, cap.type, msg);
                fail = new Fail(s.p.id, cap.status, cap.type, kind, cut(msg, FAIL_CHARS));
                if (cap.chars > 0) {
                    out.onError(cap.status, cap.type, cut(msg, ERROR_CHARS), cap.rid, kind, s.p.id, listWith(fell, fail));
                    return; // some of the answer is already on the page: asking another service now would show it twice
                }
                if (kind.equals("model") && m + 1 < models.size()) {
                    continue; // this model name is not available: the next model of the same service, quietly
                }
                break;
            }
            if (!hasNext) {
                if (fail == null || last == null) {
                    out.onError(0, "network", "", null, "net", s.p.id, listWith(fell, new Fail(s.p.id, 0, "network", "net", "")));
                } else {
                    out.onError(last.status, last.type, cut(scrub(last.message, keys), ERROR_CHARS), last.rid, fail.kind, s.p.id, listWith(fell, fail));
                }
                return;
            }
            out.onSwitch(s.p.id, slots.get(i + 1).p.id, fail);
            fell.add(fail);
            if (cancel.isOn()) {
                return;
            }
        }
    }

    private static List<Fail> listWith(List<Fail> before, Fail one) {
        List<Fail> l = new ArrayList<Fail>(before);
        l.add(one);
        return l;
    }

    // ---- keys and short texts ----

    /** The text with every key replaced by [key]; null becomes empty. Keys shorter than 8 characters are never real keys and are skipped. */
    static String scrub(String text, List<String> keys) {
        if (text == null) {
            return "";
        }
        String t = text;
        if (keys != null) {
            for (String k : keys) {
                if (k != null && k.length() >= 8 && t.contains(k)) {
                    t = t.replace(k, "[key]");
                }
            }
        }
        return t;
    }

    private static String cut(String s, int max) {
        if (s == null) {
            return "";
        }
        String t = s.trim();
        return t.length() > max ? t.substring(0, max) : t;
    }

    // ---- what the page receives ----

    private static int count(int n) {
        return Math.max(0, n);
    }

    private static String q(String s) {
        return Json.quote(s == null ? "" : s);
    }

    private static String failJson(Fail f) {
        return "{\"pv\":" + q(f.pv) + ",\"kind\":" + q(f.kind) + ",\"status\":" + count(f.status) + ",\"type\":" + q(f.type) + ",\"message\":" + q(f.message) + "}";
    }

    private static String listJson(List<Fail> l) {
        StringBuilder b = new StringBuilder("[");
        if (l != null) {
            for (int k = 0; k < l.size(); k++) {
                if (k > 0) {
                    b.append(',');
                }
                b.append(failJson(l.get(k)));
            }
        }
        return b.append(']').toString();
    }

    /** {"stop","in","out","pv","md","fell":[...]}: the answer is complete. */
    static String doneJson(String stop, int tokensIn, int tokensOut, String provider, String model, List<Fail> fell) {
        return "{\"stop\":" + q(stop) + ",\"in\":" + count(tokensIn) + ",\"out\":" + count(tokensOut) + ",\"pv\":" + q(provider) + ",\"md\":" + q(model)
                + ",\"fell\":" + listJson(fell) + "}";
    }

    /** {"from","to","kind","status","type","message"}: this service failed, the next one is being asked. */
    static String switchJson(String from, String to, Fail why) {
        Fail f = why == null ? new Fail(from, 0, "", "other", "") : why;
        return "{\"from\":" + q(from) + ",\"to\":" + q(to) + ",\"kind\":" + q(f.kind == null ? "other" : f.kind) + ",\"status\":" + count(f.status)
                + ",\"type\":" + q(f.type) + ",\"message\":" + q(f.message) + "}";
    }

    /** {"status","type","message","rid","kind","pv","tried":[...]}: nothing could answer. */
    static String errorJson(int status, String type, String message, String requestId, String kind, String provider, List<Fail> tried) {
        return "{\"status\":" + count(status) + ",\"type\":" + q(type) + ",\"message\":" + q(message) + ",\"rid\":" + (requestId == null ? "null" : Json.quote(requestId))
                + ",\"kind\":" + q(kind == null || kind.length() == 0 ? "other" : kind.toLowerCase(Locale.ROOT)) + ",\"pv\":" + q(provider) + ",\"tried\":" + listJson(tried) + "}";
    }
}
