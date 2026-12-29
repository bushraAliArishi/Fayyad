package app.saveplan.budget;

import java.net.MalformedURLException;
import java.net.URL;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Which web addresses the page may read, and nothing else.
 * Plain Java (no Android classes) so the rules can be tested on a computer.
 * Every address must be https on the normal port, with no user name, and match one of the exact shapes below;
 * a redirect is checked again with the same rules before it is followed (see GuardedFetch).
 * openable() is the separate, wider rule for a link the person chose herself and that is handed to the browser.
 */
final class HttpPolicy {
    /** Yahoo Finance daily candles for COMEX gold / silver futures (used only for the small history chart). */
    private static final Pattern YAHOO_Q = Pattern.compile("^range=(5d|1mo|3mo)&interval=1d$");
    /** Google News RSS search, Arabic / Saudi edition; the search words arrive percent-encoded. */
    private static final Pattern NEWS_Q = Pattern.compile("^q=[A-Za-z0-9%._~+-]{1,450}&hl=ar&gl=SA&ceid=SA:ar$");

    /** The two public holiday calendars of Google Calendar that the occasions page reads (Saudi holidays, Islamic dates); nothing else on that host. */
    private static final Pattern CALENDAR_PATH = Pattern.compile(
            "^/calendar/ical/(ar\\.saudiarabian|en\\.islamic)%23holiday%40group\\.v\\.calendar\\.google\\.com/public/basic\\.ics$");
    /** The longest link that is handed to the browser. */
    private static final int MAX_LINK_CHARS = 2000;

    /** The rule above as a gate for GuardedFetch: the address to use, or null. */
    static final GuardedFetch.Gate GATE = new GuardedFetch.Gate() {
        @Override
        public URL admit(String address) {
            return parse(address);
        }
    };

    private HttpPolicy() {
    }

    /** The parsed address when it is allowed, otherwise null. */
    static URL parse(String s) {
        if (s == null || s.length() > 700) {
            return null;
        }
        try {
            URL u = new URL(s);
            return allowed(u) ? u : null;
        } catch (MalformedURLException e) {
            return null;
        }
    }

    static boolean allowed(URL u) {
        if (u == null || !"https".equals(u.getProtocol())) {
            return false;
        }
        if (u.getUserInfo() != null || u.getRef() != null) {
            return false;
        }
        int port = u.getPort();
        if (port != -1 && port != 443) {
            return false;
        }
        String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
        String path = u.getPath() == null ? "" : u.getPath();
        String q = u.getQuery();
        if (host.equals("api.gold-api.com")) {
            return q == null && (path.equals("/price/XAU") || path.equals("/price/XAG"));
        }
        if (host.equals("query1.finance.yahoo.com") || host.equals("query2.finance.yahoo.com")) {
            return q != null && YAHOO_Q.matcher(q).matches()
                    && (path.equals("/v8/finance/chart/GC=F") || path.equals("/v8/finance/chart/SI=F"));
        }
        if (host.equals("news.google.com")) {
            return path.equals("/rss/search") && q != null && NEWS_Q.matcher(q).matches();
        }
        if (host.equals("calendar.google.com")) {
            return q == null && CALENDAR_PATH.matcher(path).matches();
        }
        return false;
    }

    /**
     * Whether a link may be handed to the browser: an http or https address with a host, no user name, no control characters and a sane length.
     * Everything else (javascript:, intent:, file:, content:, data:, a bare word) is refused. The app itself never loads these links.
     */
    static boolean openable(String s) {
        if (s == null || s.length() == 0 || s.length() > MAX_LINK_CHARS) {
            return false;
        }
        for (int k = 0; k < s.length(); k++) {
            char ch = s.charAt(k);
            if (ch < ' ' || ch == 0x7f) {
                return false;
            }
        }
        try {
            URL u = new URL(s);
            String sc = u.getProtocol();
            return ("https".equals(sc) || "http".equals(sc)) && u.getHost() != null && u.getHost().length() > 0 && u.getUserInfo() == null;
        } catch (MalformedURLException e) {
            return false;
        }
    }
}
