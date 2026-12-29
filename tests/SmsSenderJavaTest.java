package app.saveplan.budget;

/**
 * Tests for SmsSenderPolicy, run on a computer: which senders of text messages the app may read.
 * Run with tests/sms-sender-java.test.js.
 */
public class SmsSenderJavaTest {
    static int passes;
    static int fails;

    static void check(boolean got, boolean want, String sender) {
        if (got == want) {
            passes++;
            System.out.println("ok   " + (want ? "read     " : "not read ") + "[" + sender + "]");
        } else {
            fails++;
            System.out.println("FAIL " + (want ? "should be read: " : "must not be read: ") + "[" + sender + "]");
        }
    }

    static void yes(String s) {
        check(SmsSenderPolicy.readable(s), true, String.valueOf(s));
    }

    static void no(String s) {
        check(SmsSenderPolicy.readable(s), false, String.valueOf(s));
    }

    public static void main(String[] args) {
        /* names with letters: banks and apps, as before */
        yes("AlRajhiBank");
        yes("BankAlbilad");
        yes("alinma");
        yes("STC Bank");
        yes("Ehsan");
        yes("TABBY");
        yes("Tamara");
        yes("\u0627\u0644\u0631\u0627\u062C\u062D\u064A");
        yes("STC-900");
        yes("Bank1");
        /* short codes of three to six digits, in the three digit alphabets */
        yes("900");
        yes("\u0669\u0660\u0660");
        yes("\u06F9\u06F0\u06F0");
        yes("1234");
        yes("12345");
        yes("123456");
        yes("\u0661\u0662\u0663\u0664\u0665\u0666");
        /* personal numbers and other things that are not read */
        no("99");
        no("\u0669\u0660");
        no("1234567");
        no("0501234567");
        no("966501234567");
        no("+966501234567");
        no("+900");
        no("900 ");
        no(" 900");
        no("9 0 0");
        no("90-0");
        no("\u0669\u0660\u0660\u0669\u0660\u0660\u0669");
        no("");
        no(" ");
        no(null);
        System.out.println();
        System.out.println(passes + " passed, " + fails + " failed");
        if (fails > 0) {
            System.exit(1);
        }
    }
}
