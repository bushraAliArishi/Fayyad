package app.saveplan.budget;

import java.util.regex.Pattern;

/**
 * Which senders of text messages the app may read.
 *
 * A sender whose name has a letter (a bank or an app) is read, and so is a short number of three to six digits:
 * the short code a phone company or a bank sends its bills and notices from (like 900). Both Latin and Arabic-Indic digits count.
 * A phone number (seven digits or more, with or without a plus sign) is somebody's own number and is never read.
 *
 * Small and pure on purpose: it has its own test (tests/SmsSenderJavaTest.java, run by tests/sms-sender-java.test.js).
 */
final class SmsSenderPolicy {
    private static final Pattern HAS_LETTER = Pattern.compile(".*\\p{L}.*", Pattern.DOTALL);
    private static final Pattern SHORT_CODE = Pattern.compile("^[0-9\\u0660-\\u0669\\u06F0-\\u06F9]{3,6}$");

    private SmsSenderPolicy() {
    }

    /** True when messages from this sender (the address column of the inbox) may be read. */
    static boolean readable(String address) {
        if (address == null) {
            return false;
        }
        return HAS_LETTER.matcher(address).matches() || SHORT_CODE.matcher(address).matches();
    }
}
