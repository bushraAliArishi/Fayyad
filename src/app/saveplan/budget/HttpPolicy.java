package app.saveplan.budget;

import java.net.MalformedURLException;
import java.net.URL;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Which web addresses the page may read, and nothing else.
 * Plain Java (no Android classes) so the rules can be tested on a computer.
 * Every address must be https on the normal port, with no user name, and match one of the exact shapes below;
 * a redirect is checked again with the same rules before it is followed.
 */
final class HttpPolicy {
    /** Yahoo Finance daily candles for COMEX gold / silver futures (used only for the small history chart). */
    private static final Pattern YAHOO_Q = Pattern.compile("^range=(5d|1mo|3mo)&interval=1d$");
    /** Google News RSS search, Arabic / Saudi edition; the search words arrive percent-encoded. */
    private static final Pattern NEWS_Q = Pattern.compile("^q=[A-Za-z0-9%._~+-]{1,450}&hl=ar&gl=SA&ceid=SA:ar$");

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
        return false;
    }
}
