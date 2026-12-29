package app.saveplan.budget;

import java.util.Locale;

/**
 * Which incoming text messages the live receiver reacts to (1.20.0).
 *
 * The page decides what a bank message is. This class only repeats her choice of senders, so the phone can wake the page, or show a notice, without the page running:
 *  - the sender must be one the app may read at all (SmsSenderPolicy: a name or a short code, never a phone number);
 *  - when she follows chosen banks only ("pick"), only those; otherwise every sender except the ones she turned off;
 *  - a notice (when the page is not open) only for a sender that has already produced a bank message.
 * The lists are lower-case names joined by a line break. The body of a message is never looked at here.
 *
 * Small and pure on purpose: it has its own test (tests/SmsWatchJavaTest.java, run by tests/sms-watch-java.test.js).
 */
final class SmsWatch {
    private SmsWatch() {
    }

    /** True when the line-break separated list holds exactly this name. */
    static boolean has(String list, String name) {
        if (list == null || name == null || name.isEmpty()) {
            return false;
        }
        for (String s : list.split("\n")) {
            if (s.equals(name)) {
                return true;
            }
        }
        return false;
    }

    private static String key(String address) {
        return address.trim().toLowerCase(Locale.ROOT);
    }

    /** True when the page should look at the inbox because a message from this sender arrived. */
    static boolean wanted(String address, String mode, String senders, String skip) {
        if (!SmsSenderPolicy.readable(address)) {
            return false;
        }
        String a = key(address);
        if ("pick".equals(mode)) {
            return has(senders, a);
        }
        return !has(skip, a);
    }

    /** True when this sender has already produced a bank message, so a notice for it is worth showing while the page is closed. */
    static boolean known(String address, String known) {
        return address != null && has(known, key(address));
    }
}
