package app.saveplan.budget;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.Reader;

/**
 * Reads a server-sent-events stream (UTF-8) and hands over one event at a time.
 * Rules followed: lines end with LF, CR or CRLF; a blank line ends an event; lines starting with ':' are comments;
 * "data" lines of one event are joined with LF; an event that never got its blank line (a cut stream) is dropped.
 * A single line or event over the limit stops the read, so a broken or hostile server cannot fill the phone's memory.
 */
final class SseReader {
    interface Sink {
        void event(String name, String data) throws IOException;
    }

    static final int MAX_LINE = 262144;

    private SseReader() {
    }

    static void read(InputStream in, Sink sink) throws IOException {
        Reader r = new BufferedReader(new InputStreamReader(in, "UTF-8"), 8192);
        StringBuilder line = new StringBuilder();
        StringBuilder data = new StringBuilder();
        String name = null;
        boolean hasData = false;
        boolean skipLf = false;
        int ch;
        while ((ch = r.read()) != -1) {
            if (skipLf) {
                skipLf = false;
                if (ch == '\n') {
                    continue;
                }
            }
            if (ch != '\n' && ch != '\r') {
                if (line.length() >= MAX_LINE) {
                    throw new IOException("line too long");
                }
                line.append((char) ch);
                continue;
            }
            if (ch == '\r') {
                skipLf = true;
            }
            String l = line.toString();
            line.setLength(0);
            if (l.length() == 0) {
                if (hasData) {
                    sink.event(name == null ? "message" : name, data.toString());
                }
                data.setLength(0);
                name = null;
                hasData = false;
                continue;
            }
            if (l.charAt(0) == ':') {
                continue;
            }
            int c = l.indexOf(':');
            String field = c < 0 ? l : l.substring(0, c);
            String value = c < 0 ? "" : l.substring(c + 1);
            if (value.startsWith(" ")) {
                value = value.substring(1);
            }
            if ("event".equals(field)) {
                name = value;
            } else if ("data".equals(field)) {
                if (data.length() + value.length() > MAX_LINE) {
                    throw new IOException("event too large");
                }
                if (hasData) {
                    data.append('\n');
                }
                data.append(value);
                hasData = true;
            }
        }
    }
}
