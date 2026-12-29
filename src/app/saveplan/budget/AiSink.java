package app.saveplan.budget;

import java.io.IOException;

/**
 * What the HTTP client needs from a reader of a streamed reply, whichever service wrote it: events go in through
 * SseReader.Sink, and the client asks afterwards whether the reply is complete, how much text arrived, and tells the
 * reader when the stream ended cleanly (some services have no closing event, so the end of the stream is the signal).
 */
interface AiSink extends SseReader.Sink {
    /** True once the listener has been told the reply is done (or failed): nothing more is read after that. */
    boolean finished();

    /** How many characters of answer text have been passed on. */
    int textChars();

    /** The stream ended without an error: a reader whose service sends no closing event finishes the reply here. */
    void end() throws IOException;
}
