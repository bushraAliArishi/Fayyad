package app.saveplan.budget;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpRetryException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.util.Locale;
import java.util.Map;

/**
 * One streamed call to the Anthropic Messages API, over HTTPS to one fixed address, with the user's own key.
 * Nothing else is ever sent from here, redirects are not followed, and the key only goes into the x-api-key header.
 * Plain Java (HttpURLConnection) so the whole flow is tested on a computer against a local mock server.
 *
 * Retries, each at most once and only before any text has arrived (so nothing is shown twice):
 * - the service refuses the thinking / effort settings (400 naming them): again without those settings;
 * - the service refuses the newer API version (400 naming it): again with the older one;
 * - overloaded or internal error (500, 502, 503, 504, 529, unless x-should-retry says false): again after a short pause.
 * A 429 is never retried: it can mean a spend limit that keeps failing until the user acts.
 */
final class AiClient {
    interface Listener {
        void onText(String piece);

        void onDone(String stopReason, int tokensIn, int tokensOut);

        /** status 0 = no HTTP status (network, timeout, a cut or broken stream); type is an API error type or a local word. */
        void onError(int status, String type, String message, String requestId);
    }

    /** Lets another thread stop a running call: no more events are sent and the connection is closed. */
    static final class Cancel {
        private volatile boolean on;
        private volatile HttpURLConnection conn;

        boolean isOn() {
            return on;
        }

        /** Only marks the call as cancelled (cheap, any thread); cancel() also closes the connection. */
        void flag() {
            on = true;
        }

        void cancel() {
            on = true;
            HttpURLConnection c = conn;
            if (c != null) {
                try {
                    c.disconnect();
                } catch (RuntimeException e) {
                    // already closed
                }
            }
        }
    }

    private static final int DONE = 0;
    private static final int COMPAT = 1;
    private static final int OLD_VERSION = 2;
    private static final int LATER = 3;
    private static final int FAIL = 4;
    private static final int MAX_ERROR_BODY = 65536;

    private static final class Result {
        int code = FAIL;
        int status;
        String type = "";
        String message = "";
        String rid;
        long pauseMs = 1500;
    }

    private final String endpoint;
    private final boolean test;
    private final int connectMs;
    private final int readMs;
    private final long totalMs;
    private final long pauseMs;

    static AiClient production() {
        return new AiClient(AiPolicy.ENDPOINT, false, 10000, 45000, 150000, 1500);
    }

    /** Only tests (in the same package) may point this at another address, with test = true. */
    AiClient(String endpoint, boolean test, int connectMs, int readMs, long totalMs, long pauseMs) {
        this.endpoint = endpoint;
        this.test = test;
        this.connectMs = connectMs;
        this.readMs = readMs;
        this.totalMs = totalMs;
        this.pauseMs = pauseMs;
    }

    /** Blocks until the reply is complete, failed or cancelled. Exactly one onDone or onError, unless cancelled. */
    void ask(String key, AiPolicy.Request req, Listener l, Cancel cancel) {
        if (!test && !AiPolicy.ENDPOINT.equals(endpoint)) {
            l.onError(0, "blocked", "", null);
            return;
        }
        boolean compat = false;
        boolean oldVersion = false;
        boolean retried = false;
        long deadline = System.currentTimeMillis() + totalMs;
        Result r = null;
        for (int round = 0; round < 5; round++) {
            if (cancel.isOn()) {
                return;
            }
            r = once(key, req, compat, oldVersion ? AiPolicy.VERSION_OLD : AiPolicy.VERSION, deadline, l, cancel);
            if (r.code == DONE) {
                return;
            }
            if (r.code == COMPAT && !compat) {
                compat = true;
                continue;
            }
            if (r.code == OLD_VERSION && !oldVersion) {
                oldVersion = true;
                continue;
            }
            if (r.code == LATER && !retried && System.currentTimeMillis() + r.pauseMs < deadline) {
                retried = true;
                if (!pause(r.pauseMs, cancel)) {
                    return;
                }
                continue;
            }
            break;
        }
        if (cancel.isOn() || r == null) {
            return;
        }
        l.onError(r.status, r.type, r.message, r.rid);
    }

    private boolean pause(long ms, Cancel cancel) {
        long end = System.currentTimeMillis() + ms;
        while (System.currentTimeMillis() < end) {
            if (cancel.isOn()) {
                return false;
            }
            try {
                Thread.sleep(Math.min(50, Math.max(1, end - System.currentTimeMillis())));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
        return !cancel.isOn();
    }

    private Result once(String key, AiPolicy.Request req, boolean compat, String version, long deadline, Listener l,
                        Cancel cancel) {
        Result r = new Result();
        r.pauseMs = pauseMs;
        HttpURLConnection c = null;
        AiStream st = null;
        try {
            c = (HttpURLConnection) new URL(endpoint).openConnection();
            cancel.conn = c;
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(connectMs);
            c.setReadTimeout(readMs);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("x-api-key", key);
            c.setRequestProperty("anthropic-version", version);
            c.setRequestProperty("content-type", "application/json");
            c.setRequestProperty("accept", "text/event-stream");
            c.setRequestProperty("accept-encoding", "identity");
            c.setRequestProperty("user-agent", "Fayyad/1.10 (Android)");
            byte[] body = req.bodyJson(compat).getBytes("UTF-8");
            c.setFixedLengthStreamingMode(body.length); // also keeps the library from quietly sending a POST twice
            OutputStream os = c.getOutputStream();
            try {
                os.write(body);
            } finally {
                os.close();
            }
            int status = c.getResponseCode();
            r.rid = cleanId(c.getHeaderField("request-id"));
            String ct = c.getContentType();
            if (status == 200 && ct != null && ct.toLowerCase(Locale.ROOT).contains("text/event-stream")) {
                st = new AiStream(l, deadline);
                try {
                    SseReader.read(c.getInputStream(), st);
                } catch (AiStream.Stop s) {
                    // the reply is complete (or ended on purpose): the listener has been told
                }
                if (cancel.isOn() || st.finished()) {
                    r.code = DONE;
                    return r;
                }
                r.type = "stream_cut";
                r.code = st.textChars() == 0 ? LATER : FAIL;
                return r;
            }
            r.status = status;
            if (status >= 300 && status < 400) {
                r.type = "redirect";
                return r;
            }
            InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            String text = in == null ? "" : readCapped(in, MAX_ERROR_BODY);
            if (status == 200) {
                r.status = 0;
                r.type = "bad_response";
                return r;
            }
            readError(text, r, status);
            String low = r.message.toLowerCase(Locale.ROOT);
            if (status == 400 && (low.contains("thinking") || low.contains("effort") || low.contains("output_config"))) {
                r.code = COMPAT;
            } else if (status == 400 && low.contains("anthropic-version")) {
                r.code = OLD_VERSION;
            } else if ((status == 500 || status == 502 || status == 503 || status == 504 || status == 529)
                    && !"false".equalsIgnoreCase(c.getHeaderField("x-should-retry"))) {
                r.code = LATER;
                r.pauseMs = retryAfterMs(c.getHeaderField("retry-after"), pauseMs);
            }
            return r;
        } catch (HttpRetryException e) {
            // Some HTTP libraries refuse to hand over a 401 or a redirect when the request body was streamed.
            // The answer itself is still a plain HTTP status, so report it as one (a wrong key must say so).
            if (cancel.isOn()) {
                r.code = DONE;
                return r;
            }
            int sc = e.responseCode();
            r.status = sc > 0 ? sc : 0;
            r.type = sc >= 300 && sc < 400 ? "redirect" : (sc > 0 ? typeForStatus(sc) : "network");
            return r;
        } catch (IOException e) {
            if (cancel.isOn() || (st != null && st.finished())) {
                r.code = DONE;
                return r;
            }
            boolean slow = e instanceof SocketTimeoutException || "deadline".equals(e.getMessage());
            r.status = 0;
            r.type = slow ? "timeout" : "network";
            r.code = (!slow && (st == null || st.textChars() == 0)) ? LATER : FAIL;
            return r;
        } catch (RuntimeException e) {
            if (cancel.isOn()) {
                r.code = DONE;
                return r;
            }
            r.status = 0;
            r.type = "network";
            return r;
        } finally {
            if (c != null) {
                c.disconnect();
            }
        }
    }

    /** The error type the API documents for a status, used whenever the body does not give a usable one. */
    static String typeForStatus(int status) {
        switch (status) {
            case 400:
                return "invalid_request_error";
            case 401:
                return "authentication_error";
            case 402:
                return "billing_error";
            case 403:
                return "permission_error";
            case 404:
                return "not_found_error";
            case 413:
                return "request_too_large";
            case 429:
                return "rate_limit_error";
            case 504:
                return "timeout_error";
            case 529:
                return "overloaded_error";
            default:
                return "api_error";
        }
    }

    /** Fills type, message and request id from an error body shaped {"type":"error","error":{"type":..,"message":..},"request_id":..}. */
    private static void readError(String text, Result r, int status) {
        String t = null;
        try {
            Map<String, Object> o = Json.map(Json.parse(text));
            Map<String, Object> e = o == null ? null : Json.map(o.get("error"));
            t = e == null ? null : Json.str(e.get("type"));
            String m = e == null ? null : Json.str(e.get("message"));
            String id = o == null ? null : cleanId(Json.str(o.get("request_id")));
            r.message = m == null ? "" : cleanMessage(m);
            if (r.rid == null && id != null) {
                r.rid = id;
            }
        } catch (Json.ParseException e) {
            // an empty or non-JSON body (a gateway page, or a library that dropped the body): the status decides
        }
        r.type = isTypeWord(t) ? t : typeForStatus(status);
    }

    private static boolean isTypeWord(String t) {
        if (t == null || t.length() == 0 || t.length() > 40) {
            return false;
        }
        for (int i = 0; i < t.length(); i++) {
            char ch = t.charAt(i);
            if (!((ch >= 'a' && ch <= 'z') || ch == '_')) {
                return false;
            }
        }
        return true;
    }

    /** Request ids are only ever shown for support, so anything but a short plain token is dropped. */
    private static String cleanId(String id) {
        if (id == null || id.length() == 0 || id.length() > 80) {
            return null;
        }
        for (int i = 0; i < id.length(); i++) {
            char ch = id.charAt(i);
            boolean ok = (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch == '_' || ch == '-';
            if (!ok) {
                return null;
            }
        }
        return id;
    }

    private static String cleanMessage(String m) {
        StringBuilder b = new StringBuilder(Math.min(m.length(), 400));
        for (int i = 0; i < m.length() && b.length() < 400; i++) {
            char ch = m.charAt(i);
            b.append(ch < 0x20 || ch == 0x7f || ch == 0x2028 || ch == 0x2029 ? ' ' : ch);
        }
        return b.toString().trim();
    }

    private static long retryAfterMs(String h, long fallback) {
        if (h == null) {
            return fallback;
        }
        try {
            long s = Long.parseLong(h.trim());
            return Math.max(0, Math.min(5, s)) * 1000;
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static String readCapped(InputStream in, int max) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0 && out.size() < max) {
                out.write(buf, 0, Math.min(n, max - out.size()));
            }
            return out.toString("UTF-8");
        } finally {
            in.close();
        }
    }
}
