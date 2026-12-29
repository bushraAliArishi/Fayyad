package app.saveplan.budget;

/**
 * Groups the small text pieces of a streamed reply, so the page is updated a few times a second instead of once per
 * word: a piece is held back when the last one went out less than gapMs ago, and everything held goes out with the next
 * piece, when it is big enough, or at the end (drain). Plain Java so the timing rule is tested on a computer.
 */
final class DeltaBatcher {
    private final long gapMs;
    private final int maxHeld;
    private long last = Long.MIN_VALUE / 2;
    private final StringBuilder held = new StringBuilder();

    DeltaBatcher(long gapMs, int maxHeld) {
        this.gapMs = gapMs;
        this.maxHeld = maxHeld;
    }

    /** Adds a piece; returns the text to send now, or null to keep waiting. */
    synchronized String add(String piece, long nowMs) {
        held.append(piece);
        if (nowMs - last >= gapMs || held.length() >= maxHeld) {
            last = nowMs;
            String s = held.toString();
            held.setLength(0);
            return s;
        }
        return null;
    }

    /** Whatever is still held, or null. */
    synchronized String drain() {
        if (held.length() == 0) {
            return null;
        }
        String s = held.toString();
        held.setLength(0);
        return s;
    }
}
