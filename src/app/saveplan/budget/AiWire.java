package app.saveplan.budget;

import java.util.List;

/**
 * How a request is written for each service and how its streamed answer is read. The instructions, the messages and the
 * limits are the same for every service (they come from AiPolicy and AiProviders); only the shape of the JSON differs.
 * The key never appears in a body: each service gets it in a header (see AiClient). Plain Java, tested on a computer.
 */
final class AiWire {
    private AiWire() {
    }

    /**
     * The JSON body for one provider and one model. compat = the plain form that leaves out the reasoning / thinking setting,
     * used once when the service refuses that setting. Sampling settings (temperature, top_p) are never sent: the newer
     * models reject or ignore them.
     */
    static String body(AiProviders.Provider p, String model, AiPolicy.Request req, boolean compat) {
        if (p == AiProviders.OPENAI_P) {
            return openai(model, req, compat);
        }
        if (p == AiProviders.GEMINI_P) {
            return gemini(req, compat);
        }
        return req.bodyJson(model, compat);
    }

    /** The reader for this provider's stream. */
    static AiSink sink(AiProviders.Provider p, AiClient.Listener l, long deadline) {
        if (p == AiProviders.OPENAI_P) {
            return new AiStreamOpenAi(l, deadline);
        }
        if (p == AiProviders.GEMINI_P) {
            return new AiStreamGemini(l, deadline);
        }
        return new AiStream(l, deadline);
    }

    private static String openai(String model, AiPolicy.Request req, boolean compat) {
        StringBuilder b = new StringBuilder(req.system.length() + 1024);
        b.append("{\"model\":").append(Json.quote(model));
        b.append(",\"stream\":true,\"stream_options\":{\"include_usage\":true}");
        b.append(",\"max_completion_tokens\":").append(AiProviders.maxTokens(AiProviders.OPENAI_P, req.tier));
        if (!compat) {
            b.append(",\"reasoning_effort\":").append(Json.quote(AiProviders.effort(AiProviders.OPENAI_P, req.tier)));
        }
        b.append(",\"messages\":[{\"role\":\"system\",\"content\":").append(Json.quote(req.system)).append('}');
        List<String[]> ms = req.messages;
        for (int k = 0; k < ms.size(); k++) {
            b.append(",{\"role\":").append(Json.quote(ms.get(k)[0])).append(",\"content\":").append(Json.quote(ms.get(k)[1])).append('}');
        }
        return b.append("]}").toString();
    }

    private static String gemini(AiPolicy.Request req, boolean compat) {
        StringBuilder b = new StringBuilder(req.system.length() + 1024);
        b.append("{\"systemInstruction\":{\"parts\":[{\"text\":").append(Json.quote(req.system)).append("}]}");
        b.append(",\"contents\":[");
        List<String[]> ms = req.messages;
        for (int k = 0; k < ms.size(); k++) {
            if (k > 0) {
                b.append(',');
            }
            String role = "assistant".equals(ms.get(k)[0]) ? "model" : "user";
            b.append("{\"role\":").append(Json.quote(role)).append(",\"parts\":[{\"text\":").append(Json.quote(ms.get(k)[1])).append("}]}");
        }
        b.append("],\"generationConfig\":{\"maxOutputTokens\":").append(AiProviders.maxTokens(AiProviders.GEMINI_P, req.tier));
        if (!compat) {
            b.append(",\"thinkingConfig\":{\"thinkingLevel\":").append(Json.quote(AiProviders.effort(AiProviders.GEMINI_P, req.tier))).append('}');
        }
        return b.append("}}").toString();
    }
}
