package app.saveplan.budget;

import java.io.IOException;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Reads a streamed Gemini reply (streamGenerateContent with alt=sse). Every event is a whole GenerateContentResponse:
 * candidates[0].content.parts[].text holds a piece of the answer (parts marked "thought" are the model's own thinking and are
 * never shown), usageMetadata holds the token counts so far (thinking tokens are billed as output, so they are added), and the
 * chunk that carries candidates[0].finishReason is the last one: Gemini sends no closing event. A question the service refuses
 * to answer comes as promptFeedback.blockReason with no candidates. A stream that ends without either is a cut.
 */
final class AiStreamGemini implements AiSink {
    private final AiClient.Listener out;
    private final long deadline;
    private boolean finished;
    private int chars;
    private int tokensIn;
    private int tokensOut;

    AiStreamGemini(AiClient.Listener out, long deadline) {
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
            String st = Json.str(err.get("status"));
            String m = Json.str(err.get("message"));
            String type = st == null || st.length() == 0 || st.length() > 40 ? "api_error" : st.toLowerCase(Locale.ROOT);
            finished = true;
            out.onError(Math.max(0, Json.integer(err.get("code"), 0)), type, m == null ? "" : m, null);
            throw new AiStream.Stop();
        }
        Map<String, Object> um = Json.map(o.get("usageMetadata"));
        if (um != null) {
            int in = Json.integer(um.get("promptTokenCount"), -1);
            if (in >= 0) {
                tokensIn = in;
            }
            if (um.containsKey("candidatesTokenCount") || um.containsKey("thoughtsTokenCount")) {
                tokensOut = Math.max(0, Json.integer(um.get("candidatesTokenCount"), 0)) + Math.max(0, Json.integer(um.get("thoughtsTokenCount"), 0));
            }
        }
        Map<String, Object> pf = Json.map(o.get("promptFeedback"));
        boolean blocked = pf != null && Json.str(pf.get("blockReason")) != null && Json.str(pf.get("blockReason")).length() > 0;
        String reason = null;
        List<Object> cands = Json.list(o.get("candidates"));
        if (cands != null && !cands.isEmpty()) {
            Map<String, Object> c = Json.map(cands.get(0));
            if (c != null) {
                Map<String, Object> content = Json.map(c.get("content"));
                List<Object> parts = content == null ? null : Json.list(content.get("parts"));
                if (parts != null) {
                    StringBuilder b = new StringBuilder();
                    for (Object p : parts) {
                        Map<String, Object> part = Json.map(p);
                        String t = part == null ? null : Json.str(part.get("text"));
                        if (t != null && t.length() > 0 && !Boolean.TRUE.equals(part.get("thought"))) {
                            b.append(t);
                        }
                    }
                    if (b.length() > 0) {
                        text(b.toString());
                    }
                }
                String fr = Json.str(c.get("finishReason"));
                if (fr != null && fr.length() > 0 && !fr.equals("FINISH_REASON_UNSPECIFIED")) {
                    reason = fr.equals("STOP") ? "end_turn" : fr.equals("MAX_TOKENS") ? "max_tokens" : "refusal";
                }
            }
        }
        if (reason == null && blocked) {
            reason = "refusal";
        }
        if (reason != null) {
            done(reason);
        }
    }

    /** Gemini sends no closing event: a stream that ended without a finish reason is a cut, so there is nothing to finish here. */
    @Override
    public void end() {
        // nothing to do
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

    private void done(String reason) throws IOException {
        finished = true;
        out.onDone(reason, tokensIn, tokensOut);
        throw new AiStream.Stop();
    }
}
