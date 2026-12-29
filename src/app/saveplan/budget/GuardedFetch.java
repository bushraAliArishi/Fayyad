package app.saveplan.budget;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * One read-only GET with the rules that every outside address of the app shares:
 * the first address and every redirect target must pass the gate, there are at most a few redirects, the body has a size limit,
 * and the whole request has a time limit. Redirects are never followed by the connection itself.
 * Plain Java (no Android classes), so the same code is tested on a computer against a local server.
 */
final class GuardedFetch {
    /** Says whether an address may be requested: the address to use, or null to refuse it. */
    interface Gate {
        URL admit(String address);
    }

    /** Receives the name of a security event (a fixed word, never an address or any text of the response). */
    interface Sink {
        void event(String name);
    }

    /** The limits and headers of one kind of request. A null userAgent leaves the default one. */
    static final class Rules {
        final int maxBytes;
        final int maxHops;
        final long deadlineMs;
        final int connectMs;
        final int readMs;
        final String accept;
        final String userAgent;
        final Sink sink;

        Rules(int maxBytes, int maxHops, long deadlineMs, int connectMs, int readMs, String accept, String userAgent, Sink sink) {
            this.maxBytes = maxBytes;
            this.maxHops = maxHops;
            this.deadlineMs = deadlineMs;
            this.connectMs = connectMs;
            this.readMs = readMs;
            this.accept = accept;
            this.userAgent = userAgent;
            this.sink = sink;
        }
    }

    /** What came back. status 0 = refused or failed, 413 = body too large; text is empty unless status is 200. */
    static final class Result {
        final int status;
        final String text;

        Result(int status, String text) {
            this.status = status;
            this.text = text;
        }
    }

    static final Result REFUSED = new Result(0, "");

    private GuardedFetch() {
    }

    static Result get(URL first, Gate gate, Rules rules) {
        if (first == null) {
            return REFUSED;
        }
        long deadline = System.currentTimeMillis() + rules.deadlineMs;
        URL cur = first;
        try {
            for (int hop = 0; hop <= rules.maxHops; hop++) {
                HttpURLConnection c = (HttpURLConnection) cur.openConnection();
                try {
                    c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(rules.connectMs);
                    c.setReadTimeout(rules.readMs);
                    if (rules.accept != null) {
                        c.setRequestProperty("Accept", rules.accept);
                    }
                    if (rules.userAgent != null) {
                        c.setRequestProperty("User-Agent", rules.userAgent);
                    }
                    int code = c.getResponseCode();
                    if (code >= 300 && code < 400 && code != 304) {
                        String loc = c.getHeaderField("Location");
                        if (loc == null || hop == rules.maxHops || System.currentTimeMillis() > deadline) {
                            return new Result(code, "");
                        }
                        URL next = gate.admit(new URL(cur, loc).toString());
                        if (next == null) {
                            note(rules, "net-redirect-refused");
                            return REFUSED;
                        }
                        cur = next;
                        continue;
                    }
                    if (code != 200) {
                        return new Result(code, "");
                    }
                    String body = readCapped(c.getInputStream(), rules.maxBytes, deadline);
                    if (body == null) {
                        note(rules, "net-too-large");
                        return new Result(413, "");
                    }
                    return new Result(200, body);
                } finally {
                    c.disconnect();
                }
            }
        } catch (Exception e) {
            return REFUSED;
        }
        return REFUSED;
    }

    private static void note(Rules rules, String name) {
        if (rules.sink != null) {
            rules.sink.event(name);
        }
    }

    /** The whole body as UTF-8 text, or null when it is bigger than the limit. Throws when the deadline passes. */
    private static String readCapped(InputStream in, int maxBytes, long deadline) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            int total = 0;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > maxBytes) {
                    return null;
                }
                if (System.currentTimeMillis() > deadline) {
                    throw new IOException("too slow");
                }
                out.write(buf, 0, n);
            }
            return out.toString("UTF-8");
        } finally {
            in.close();
        }
    }
}
