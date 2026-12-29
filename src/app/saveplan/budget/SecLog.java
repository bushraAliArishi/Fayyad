package app.saveplan.budget;

import android.util.Log;

/**
 * The security log: one line in the device log for each thing a security rule refused or a secret changed.
 * The event is a fixed word (for example "request-blocked scheme=https"). It never holds an address, a key, a message or any of her figures,
 * so the log can be read or shared without exposing anything. The device log is only readable from a computer with USB debugging.
 */
final class SecLog {
    private static final String TAG = "FayyadSecurity";

    private SecLog() {
    }

    /** Something was refused, or looked wrong. */
    static void warn(String event) {
        Log.w(TAG, event);
    }

    /** A security-relevant change that is normal (a key saved or removed). */
    static void info(String event) {
        Log.i(TAG, event);
    }

    /** As a GuardedFetch sink. */
    static final GuardedFetch.Sink NET = new GuardedFetch.Sink() {
        @Override
        public void event(String name) {
            warn(name);
        }
    };
}
