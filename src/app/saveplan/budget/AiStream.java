package app.saveplan.budget;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/**
 * Turns the events of a streamed reply into three calls: text pieces, one "done", or one error.
 * Event order (Anthropic streaming docs): message_start, then per content block content_block_start / _delta / _stop,
 * then message_delta (stop reason, tokens) and message_stop; "ping" can appear anywhere, an "error" event can end the
 * stream, and unknown event types must be ignored. Only text pieces of text blocks are passed on; thinking, signatures,
 * tool input and anything new are skipped.
 */
final class AiStream implements AiSink {
    /** Text beyond this is dropped and the reply ends with the stop reason "client_limit". */
    static final int MAX_TEXT = 60000;

    /** Thrown to stop reading once the reply is complete or cut short on purpose. */
    static final class Stop extends IOException {
        private static final long serialVersionUID = 1L;

        Stop() {
            super("stop");
        }
    }

    private final AiClient.Listener out;
    private final long deadline;
    private final Map<Integer, String> blocks = new HashMap<Integer, String>();
    private boolean finished;
    private int chars;
    private int tokensIn;
    private int tokensOut;
    private String stop = "";
    private int events;

    AiStream(AiClient.Listener out, long deadline) {
        this.out = out;
        this.deadline = deadline;
    }

    @Override
    public boolean finished() {
        return finished;
    }

    int events() {
        return events;
    }

    @Override
    public int textChars() {
        return chars;
    }

    /** Claude's stream has its own closing event (message_stop), so a stream that ends without it is a cut. */
    @Override
    public void end() {
        // nothing to do
    }

    @Override
    public void event(String name, String data) throws IOException {
        if (finished) {
            throw new Stop();
        }
        if (System.currentTimeMillis() > deadline) {
            throw new IOException("deadline");
        }
        Map<String, Object> o;
        try {
            o = Json.map(Json.parse(data));
        } catch (Json.ParseException e) {
            return; // one unreadable event does not spoil the rest
        }
        if (o == null) {
            return;
        }
        events++;
        String type = Json.str(o.get("type"));
        if (type == null) {
            type = name;
        }
        if (type.equals("message_start")) {
            Map<String, Object> m = Json.map(o.get("message"));
            Map<String, Object> u = m == null ? null : Json.map(m.get("usage"));
            if (u != null) {
                tokensIn = Json.integer(u.get("input_tokens"), 0);
            }
        } else if (type.equals("content_block_start")) {
            Map<String, Object> b = Json.map(o.get("content_block"));
            String t = b == null ? null : Json.str(b.get("type"));
            blocks.put(Json.integer(o.get("index"), -1), t == null ? "" : t);
        } else if (type.equals("content_block_delta")) {
            Map<String, Object> d = Json.map(o.get("delta"));
            String dt = d == null ? null : Json.str(d.get("type"));
            String text = d == null ? null : Json.str(d.get("text"));
            String bt = blocks.get(Json.integer(o.get("index"), -1));
            if ("text_delta".equals(dt) && text != null && text.length() > 0 && (bt == null || bt.equals("text"))) {
                text(text);
            }
        } else if (type.equals("message_delta")) {
            Map<String, Object> d = Json.map(o.get("delta"));
            String sr = d == null ? null : Json.str(d.get("stop_reason"));
            if (sr != null) {
                stop = sr;
            }
            Map<String, Object> u = Json.map(o.get("usage"));
            if (u != null) {
                tokensOut = Json.integer(u.get("output_tokens"), tokensOut);
                int in = Json.integer(u.get("input_tokens"), -1);
                if (in >= 0) {
                    tokensIn = in;
                }
            }
        } else if (type.equals("message_stop")) {
            finish(stop);
        } else if (type.equals("error")) {
            Map<String, Object> e = Json.map(o.get("error"));
            String et = e == null ? null : Json.str(e.get("type"));
            String em = e == null ? null : Json.str(e.get("message"));
            finished = true;
            out.onError(0, et == null ? "api_error" : et, em == null ? "" : em, null);
            throw new Stop();
        }
        // "ping" and every event type this code does not know are ignored on purpose
    }

    private void text(String t) throws IOException {
        if (chars + t.length() > MAX_TEXT) {
            t = t.substring(0, MAX_TEXT - chars);
            if (t.length() > 0) {
                out.onText(t);
            }
            chars = MAX_TEXT;
            finish("client_limit");
            return;
        }
        chars += t.length();
        out.onText(t);
    }

    private void finish(String reason) throws IOException {
        finished = true;
        out.onDone(reason, tokensIn, tokensOut);
        throw new Stop();
    }
}
