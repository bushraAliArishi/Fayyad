package app.saveplan.budget;

/**
 * Tests for SmsWatch, run on a computer: which arriving text messages wake the page, and which senders may show a notice.
 * Run with tests/sms-watch-java.test.js.
 */
public class SmsWatchJavaTest {
    static int passes;
    static int fails;

    static void check(boolean got, boolean want, String what) {
        if (got == want) {
            passes++;
            System.out.println("ok   " + what);
        } else {
            fails++;
            System.out.println("FAIL " + what + " (got " + got + ", want " + want + ")");
        }
    }

    public static void main(String[] args) {
        String none = "";
        String picked = "alrajhibank\nstc bank";
        String off = "tabby\n900";
        /* every sender except the ones she turned off */
        check(SmsWatch.wanted("AlRajhiBank", "all", none, none), true, "all: a bank is wanted");
        check(SmsWatch.wanted("AlRajhiBank", "all", none, off), true, "all: a bank that is not turned off is wanted");
        check(SmsWatch.wanted("Tabby", "all", none, off), false, "all: a sender she turned off is not wanted (any letter case)");
        check(SmsWatch.wanted("900", "all", none, off), false, "all: a short code she turned off is not wanted");
        check(SmsWatch.wanted("902", "all", none, off), true, "all: another short code is wanted");
        check(SmsWatch.wanted("  AlRajhiBank ", "all", none, none), true, "all: spaces around the name do not matter");
        /* chosen banks only */
        check(SmsWatch.wanted("AlRajhiBank", "pick", picked, none), true, "pick: a chosen bank is wanted");
        check(SmsWatch.wanted("ALRAJHIBANK", "pick", picked, none), true, "pick: letter case does not matter");
        check(SmsWatch.wanted("Tabby", "pick", picked, none), false, "pick: a sender she did not choose is not wanted");
        check(SmsWatch.wanted("AlRajhiBank", "pick", none, none), false, "pick: with nothing chosen nothing is wanted");
        check(SmsWatch.wanted("AlRajhiBank", "pick", null, null), false, "pick: no list at all, nothing is wanted");
        /* a personal phone number or nothing is never wanted, whatever the lists say */
        check(SmsWatch.wanted("+966501234567", "all", none, none), false, "a phone number is never wanted (all)");
        check(SmsWatch.wanted("0501234567", "pick", "0501234567", none), false, "a phone number is never wanted (even when listed)");
        check(SmsWatch.wanted(null, "all", none, none), false, "no sender is never wanted");
        check(SmsWatch.wanted("", "all", none, none), false, "an empty sender is never wanted");
        check(SmsWatch.wanted("AlRajhiBank", null, picked, none), true, "an unknown mode reads as all");
        /* a notice only for a sender that already gave a bank message */
        String known = "alrajhibank\nalinma";
        check(SmsWatch.known("AlRajhiBank", known), true, "known: a sender that gave a bank message");
        check(SmsWatch.known("Tabby", known), false, "known: another sender gets no notice");
        check(SmsWatch.known("AlRajhiBank", none), false, "known: an empty list gives no notice");
        check(SmsWatch.known("AlRajhiBank", null), false, "known: no list gives no notice");
        check(SmsWatch.known(null, known), false, "known: no sender gives no notice");
        check(SmsWatch.known("rajhi", known), false, "known: a part of a name is not the name");
        check(SmsWatch.has("a\nb", ""), false, "has: an empty name is never in a list");
        System.out.println();
        System.out.println(passes + " passed, " + fails + " failed");
        if (fails > 0) {
            System.exit(1);
        }
    }
}
