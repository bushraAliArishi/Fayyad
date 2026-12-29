package app.saveplan.budget;

import java.io.IOException;
import java.util.List;
import java.util.Map;

/**
 * Reads a streamed Chat Completions reply (ChatGPT) and turns it into text pieces, one "done" or one error.
 * Every event is "data: {json}" with choices[0].delta.content holding a piece of the answer. The finish reason arrives in a
 * chunk of its own, then (because the request asks for it) one more chunk with the token counts and an empty choices list,
 * then "data: [DONE]". A model that declines puts its words in delta.refusal; they are never shown as an answer.
 * Unknown fields and unreadable events are ignored.
 */
final class AiStreamOpenAi implements AiSink {
    private final AiClient.Listener out;
    private final long deadline;
    private boolean finished;
    private boolean sawFinish;
    private boolean refusal;
    private int chars;
    private int tokensIn;
    private int tokensOut;
    private String stop = "end_turn";

    AiStreamOpenAi(AiClient.Listener out, long deadline) {
        this.out = out;
        this.deadline = deadline;
    }

    @Override
    public boolean finished() {
        return finished;
    }

    @Override
    public int textChars() {
        return chars;
    }

    @Override
    public void event(String name, String data) throws IOException {
        if (finished) {
            throw new AiStream.Stop();
        }
        if (System.currentTimeMillis() > deadline) {
            throw new IOException("deadline");
        }
        if ("[DONE]".equals(data.trim())) {
            if (sawFinish || chars > 0 || refusal) {
                done(null);
            }
            return;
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
        Map<String, Object> err = Json.map(o.get("error"));
        if (err != null) {
            String t = Json.str(err.get("type"));
            String m = Json.str(err.get("message"));
            finished = true;
            out.onError(0, t == null || t.length() == 0 || t.length() > 40 ? "api_error" : t, m == null ? "" : m, null);
            throw new AiStream.Stop();
        }
        boolean usage = false;
        Map<String, Object> u = Json.map(o.get("usage"));
        if (u != null) {
            int pt = Json.integer(u.get("prompt_tokens"), -1);
            int ct = Json.integer(u.get("completion_tokens"), -1);
            if (pt >= 0) {
                tokensIn = pt;
                usage = true;
            }
            if (ct >= 0) {
                tokensOut = ct;
                usage = true;
            }
        }
        List<Object> choices = Json.list(o.get("choices"));
        boolean empty = choices == null || choices.isEmpty();
        if (!empty) {
            Map<String, Object> c = Json.map(choices.get(0));
            if (c != null) {
                Map<String, Object> d = Json.map(c.get("delta"));
                if (d != null) {
                    String text = Json.str(d.get("content"));
                    if (text != null && text.length() > 0) {
                        text(text);
                    }
                    String why = Json.str(d.get("refusal"));
                    if (why != null && why.length() > 0) {
                        refusal = true;
                    }
                }
                String fr = Json.str(c.get("finish_reason"));
                if (fr != null) {
                    sawFinish = true;
                    stop = fr.equals("length") ? "max_tokens" : fr.equals("content_filter") ? "refusal" : "end_turn";
                }
            }
        }
        if (sawFinish && usage && empty) {
            done(null); // the token counts are the last chunk that matters
        }
    }

    /** The stream ended cleanly: a reply that reached its finish reason is complete even when [DONE] never came. */
    @Override
    public void end() {
        if (!finished && sawFinish) {
            finished = true;
            out.onDone(reason(), tokensIn, tokensOut);
        }
    }

    private String reason() {
        return refusal ? "refusal" : stop;
    }

    private void text(String t) throws IOException {
        if (chars + t.length() > AiStream.MAX_TEXT) {
            t = t.substring(0, AiStream.MAX_TEXT - chars);
            if (t.length() > 0) {
                out.onText(t);
            }
            chars = AiStream.MAX_TEXT;
            done("client_limit");
            return;
        }
        chars += t.length();
        out.onText(t);
    }

    private void done(String forced) throws IOException {
        finished = true;
        out.onDone(forced != null ? forced : reason(), tokensIn, tokensOut);
        throw new AiStream.Stop();
    }
}
