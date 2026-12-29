package app.saveplan.budget;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.MalformedURLException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;

/**
 * Tests for what the app may reach and load, run on a computer:
 * HttpPolicy (the addresses the page may read, and the links it may hand to the browser),
 * PagePolicy (what the WebView may load), and GuardedFetch (redirects, size and time limits) against a local server.
 * Run with tests/net-java.test.js.
 */
public class NetPolicyJavaTest {
    static int passes;
    static int fails;

    static void ok(boolean c, String m) {
        if (c) {
            passes++;
            System.out.println("ok   " + m);
        } else {
            fails++;
            System.out.println("FAIL " + m);
        }
    }

    static void eq(Object got, Object want, String m) {
        boolean same = got == null ? want == null : got.equals(want);
        if (same) {
            passes++;
            System.out.println("ok   " + m);
        } else {
            fails++;
            System.out.println("FAIL " + m + "  -> got [" + got + "] wanted [" + want + "]");
        }
    }

    static boolean allowed(String s) {
        return HttpPolicy.parse(s) != null;
    }

    public static void main(String[] args) throws Exception {
        addresses();
        links();
        pageLoads();
        guardedFetch();
        System.out.println(passes + " passed, " + fails + " failed");
        System.exit(fails == 0 ? 0 : 1);
    }

    // ------------------------------------------------------------------ HttpPolicy.parse
    static void addresses() {
        String sa = "https://calendar.google.com/calendar/ical/ar.saudiarabian%23holiday%40group.v.calendar.google.com/public/basic.ics";
        String mu = "https://calendar.google.com/calendar/ical/en.islamic%23holiday%40group.v.calendar.google.com/public/basic.ics";
        ok(allowed(sa), "address: the Saudi holidays calendar is allowed");
        ok(allowed(mu), "address: the Islamic dates calendar is allowed");
        ok(allowed("https://api.gold-api.com/price/XAU") && allowed("https://api.gold-api.com/price/XAG"), "address: the gold and silver prices are allowed");
        ok(allowed("https://query1.finance.yahoo.com/v8/finance/chart/GC=F?range=5d&interval=1d"), "address: the gold chart is allowed");
        ok(allowed("https://query2.finance.yahoo.com/v8/finance/chart/SI=F?range=3mo&interval=1d"), "address: the silver chart is allowed");
        ok(allowed("https://news.google.com/rss/search?q=gold%2Bprice&hl=ar&gl=SA&ceid=SA:ar"), "address: the news search is allowed");

        // the calendar host is no longer open to every calendar
        ok(!allowed("https://calendar.google.com/calendar/ical/someone%40gmail.com/private-abc123/basic.ics"), "address: another calendar on the same host is refused");
        ok(!allowed("https://calendar.google.com/calendar/ical/ar.saudiarabian%23holiday%40group.v.calendar.google.com/public/basic.ics?x=1"), "address: a query on a calendar address is refused");
        ok(!allowed("https://calendar.google.com/calendar/ical/../render"), "address: a path that climbs out of the calendar folder is refused");
        ok(!allowed("https://calendar.google.com/calendar/ical/ar.saudiarabian%2523holiday%40group.v.calendar.google.com/public/basic.ics"), "address: a double-encoded calendar name is refused");
        ok(!allowed("https://calendar.google.com/"), "address: the calendar host root is refused");
        ok(!allowed("https://calendar.google.com/calendar/ical/en.islamic%23holiday%40group.v.calendar.google.com/public/basic.ics#x"), "address: a fragment is refused");

        // scheme, port, user name, host look-alikes
        ok(!allowed(sa.replaceFirst("https://", "http://")), "address: plain http is refused");
        ok(!allowed(sa.replaceFirst("https://calendar\\.google\\.com/", "https://calendar.google.com:8443/")), "address: another port is refused");
        ok(allowed(sa.replaceFirst("https://calendar\\.google\\.com/", "https://calendar.google.com:443/")), "address: the normal https port written out is allowed");
        ok(!allowed("https://user:pw@api.gold-api.com/price/XAU"), "address: a user name in the address is refused");
        ok(!allowed("https://api.gold-api.com.evil.example/price/XAU"), "address: a host that only starts like an allowed one is refused");
        ok(!allowed("https://evilapi.gold-api.com/price/XAU"), "address: a sub-host that is not on the list is refused");
        ok(!allowed("https://api.gold-api.com./price/XAU"), "address: a host with a trailing dot is refused");
        ok(!allowed("https://api.gold-api.com/price/XAU?x=1"), "address: an extra query on a price address is refused");
        ok(!allowed("https://api.gold-api.com/price/BTC"), "address: another price is refused");
        ok(allowed("HTTPS://API.GOLD-API.COM/price/XAU"), "address: upper-case scheme and host are the same address");
        ok(!allowed("https://news.google.com/rss/search?q=x&hl=ar&gl=SA&ceid=SA:ar&extra=1"), "address: an extra news parameter is refused");
        ok(!allowed("https://news.google.com/rss/search?q=<script>&hl=ar&gl=SA&ceid=SA:ar"), "address: markup in the news words is refused");
        ok(!allowed("https://example.com/"), "address: an unknown host is refused");
        ok(!allowed("file:///android_asset/www/index.html") && !allowed("ftp://api.gold-api.com/price/XAU") && !allowed("javascript:alert(1)"), "address: file, ftp and javascript addresses are refused");
        ok(!allowed(null) && !allowed("") && !allowed("not a url"), "address: nothing, empty and junk are refused");
        StringBuilder long700 = new StringBuilder("https://api.gold-api.com/price/XAU?");
        while (long700.length() < 705) {
            long700.append('a');
        }
        ok(!allowed(long700.toString()), "address: an address longer than 700 characters is refused");
    }

    // ------------------------------------------------------------------ HttpPolicy.openable
    static void links() {
        ok(HttpPolicy.openable("https://www.google.com/search?q=%D8%B1%D9%85%D8%B6%D8%A7%D9%86"), "link: a search link opens");
        ok(HttpPolicy.openable("https://shop.example/item?id=7#reviews"), "link: a shop link with a query and a fragment opens");
        ok(HttpPolicy.openable("http://shop.example/item"), "link: an http shop link a person typed is handed to the browser (the app never loads it)");
        ok(HttpPolicy.openable("https://shop.example/a b"), "link: a space inside is left to the browser");
        ok(!HttpPolicy.openable("javascript:alert(1)"), "link: javascript: is refused");
        ok(!HttpPolicy.openable("JaVaScRiPt:alert(1)"), "link: javascript: in mixed case is refused");
        ok(!HttpPolicy.openable("intent://scan/#Intent;scheme=zxing;end"), "link: intent: is refused");
        ok(!HttpPolicy.openable("file:///data/data/app.saveplan.budget/databases/saveplan.db"), "link: file: is refused");
        ok(!HttpPolicy.openable("content://sms/inbox"), "link: content: is refused");
        ok(!HttpPolicy.openable("data:text/html,<script>alert(1)</script>"), "link: data: is refused");
        ok(!HttpPolicy.openable("tel:+966500000000") && !HttpPolicy.openable("sms:+966500000000"), "link: tel: and sms: are refused");
        ok(!HttpPolicy.openable("ftp://shop.example/file") && !HttpPolicy.openable("file://shop.example/share/x"), "link: ftp: and file: with a host are refused");
        ok(!HttpPolicy.openable("jar:https://shop.example/x.jar!/a") && !HttpPolicy.openable("jar:file:/data/x.jar!/a"), "link: jar: is refused");
        ok(!HttpPolicy.openable("https://") && !HttpPolicy.openable("https:///path"), "link: no host is refused");
        ok(!HttpPolicy.openable("https://user:pw@shop.example/"), "link: a user name is refused");
        ok(!HttpPolicy.openable("https://shop.example/\u0000x") && !HttpPolicy.openable("https://shop.example/\nx") && !HttpPolicy.openable("https://shop.example/\rx"), "link: control characters are refused");
        ok(!HttpPolicy.openable("shop.example") && !HttpPolicy.openable("//shop.example/x"), "link: no scheme is refused");
        ok(!HttpPolicy.openable(null) && !HttpPolicy.openable(""), "link: nothing and empty are refused");
        StringBuilder b = new StringBuilder("https://shop.example/");
        while (b.length() < 2000) {
            b.append('a');
        }
        ok(HttpPolicy.openable(b.toString()), "link: exactly 2000 characters is allowed");
        b.append('a');
        ok(!HttpPolicy.openable(b.toString()), "link: 2001 characters is refused");
    }

    // ------------------------------------------------------------------ PagePolicy
    static void pageLoads() {
        ok(PagePolicy.isOwnFile("file:///android_asset/www/index.html"), "page: the main page is its own file");
        ok(PagePolicy.isOwnFile("file:///android_asset/www/index.html#e"), "page: the main page with #e is its own file");
        ok(PagePolicy.isOwnFile("file:///android_asset/www/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2"), "page: a font file is its own file");
        ok(PagePolicy.isOwnFile("file:///android_asset/www/look.css"), "page: a style sheet is its own file");
        ok(!PagePolicy.isOwnFile("file:///android_asset/www/../../data/data/app.saveplan.budget/databases/saveplan.db"), "page: a path climbing out of www is refused");
        ok(!PagePolicy.isOwnFile("file:///android_asset/www/%2e%2e/secret"), "page: an encoded climb is refused");
        ok(!PagePolicy.isOwnFile("file:///android_asset/www//x"), "page: a double slash is refused");
        ok(!PagePolicy.isOwnFile("file:///android_asset/other/index.html"), "page: another asset folder is refused");
        ok(!PagePolicy.isOwnFile("file:///data/data/app.saveplan.budget/databases/saveplan.db"), "page: the app's database file is refused");
        ok(!PagePolicy.isOwnFile("file:///sdcard/Download/x.html") && !PagePolicy.isOwnFile("file:///proc/self/environ"), "page: files outside the package are refused");
        ok(!PagePolicy.isOwnFile("https://example.com/index.html") && !PagePolicy.isOwnFile("http://example.com/") && !PagePolicy.isOwnFile("content://sms/inbox"), "page: web and content addresses are not its own files");
        ok(!PagePolicy.isOwnFile(null) && !PagePolicy.isOwnFile(""), "page: nothing is not a file");
        ok(PagePolicy.allowsRequest("file:///android_asset/www/native.js"), "request: a script of the page is allowed");
        ok(PagePolicy.allowsRequest("data:image/svg+xml,%3Csvg%3E%3C/svg%3E"), "request: an inline picture is allowed");
        ok(PagePolicy.allowsRequest("blob:null/1234"), "request: a blob the page built is allowed");
        ok(PagePolicy.allowsRequest("about:blank"), "request: about:blank is allowed");
        ok(!PagePolicy.allowsRequest("https://example.com/pixel.gif"), "request: a web picture is blocked");
        ok(!PagePolicy.allowsRequest("http://192.168.1.1/admin"), "request: a local network address is blocked");
        ok(!PagePolicy.allowsRequest("https://calendar.google.com/calendar/ical/x/public/basic.ics"), "request: even an address the phone itself may read is blocked for the page (the phone reads it, not the page)");
        ok(!PagePolicy.allowsRequest("ws://example.com/socket") && !PagePolicy.allowsRequest("ftp://example.com/x"), "request: web sockets and ftp are blocked");
        ok(!PagePolicy.allowsRequest("file:///android_res/raw/x") && !PagePolicy.allowsRequest("content://app.saveplan.budget/x"), "request: resources outside www and content addresses are blocked");
        ok(!PagePolicy.allowsRequest(null), "request: nothing is blocked");
        eq(PagePolicy.schemeOf("https://example.com/x?token=secret"), "https", "log: only the scheme of a blocked address is kept");
        eq(PagePolicy.schemeOf("HTTP://x"), "http", "log: the scheme is lower-cased");
        eq(PagePolicy.schemeOf("no scheme here"), "", "log: no scheme gives an empty word");
        eq(PagePolicy.schemeOf("jav\nascript:x"), "", "log: a scheme with odd characters gives an empty word");
        eq(PagePolicy.schemeOf(null), "", "log: nothing gives an empty word");
    }

    // ------------------------------------------------------------------ GuardedFetch against a local server
    /** Admits only addresses on the local test server (the production gate is https-only, so the test uses its own). */
    static GuardedFetch.Gate localGate(final int port, final List<String> asked) {
        return new GuardedFetch.Gate() {
            @Override
            public URL admit(String address) {
                asked.add(address);
                try {
                    URL u = new URL(address);
                    return "127.0.0.1".equals(u.getHost()) && u.getPort() == port && !u.getPath().startsWith("/forbidden") ? u : null;
                } catch (MalformedURLException e) {
                    return null;
                }
            }
        };
    }

    static GuardedFetch.Rules rules(int maxBytes, int maxHops, long deadlineMs, final List<String> events) {
        return new GuardedFetch.Rules(maxBytes, maxHops, deadlineMs, 2000, 3000, "text/plain", "FayyadTest", new GuardedFetch.Sink() {
            @Override
            public void event(String name) {
                events.add(name);
            }
        });
    }

    static void reply(HttpExchange x, int code, String body) throws IOException {
        byte[] b = body.getBytes(StandardCharsets.UTF_8);
        x.sendResponseHeaders(code, b.length == 0 ? -1 : b.length);
        if (b.length > 0) {
            OutputStream o = x.getResponseBody();
            o.write(b);
            o.close();
        }
        x.close();
    }

    static void guardedFetch() throws Exception {
        final HttpServer srv = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        final int port = srv.getAddress().getPort();
        final String base = "http://127.0.0.1:" + port;
        final List<String> seenUserAgents = new ArrayList<String>();
        srv.createContext("/", new HttpHandler() {
            @Override
            public void handle(HttpExchange x) throws IOException {
                String p = x.getRequestURI().getPath();
                String ua = x.getRequestHeaders().getFirst("User-Agent");
                synchronized (seenUserAgents) {
                    seenUserAgents.add(ua);
                }
                if (p.equals("/ok")) {
                    reply(x, 200, "مرحبا hello");
                } else if (p.equals("/big")) {
                    StringBuilder sb = new StringBuilder();
                    for (int k = 0; k < 2000; k++) {
                        sb.append("0123456789");
                    }
                    reply(x, 200, sb.toString());
                } else if (p.equals("/missing")) {
                    reply(x, 404, "nope");
                } else if (p.equals("/boom")) {
                    reply(x, 500, "");
                } else if (p.equals("/go-ok")) {
                    x.getResponseHeaders().add("Location", "/ok");
                    reply(x, 302, "");
                } else if (p.equals("/go-forbidden")) {
                    x.getResponseHeaders().add("Location", "/forbidden/secret");
                    reply(x, 302, "");
                } else if (p.equals("/go-away")) {
                    x.getResponseHeaders().add("Location", "https://evil.example/steal");
                    reply(x, 301, "");
                } else if (p.equals("/go-file")) {
                    x.getResponseHeaders().add("Location", "file:///data/data/app.saveplan.budget/databases/saveplan.db");
                    reply(x, 302, "");
                } else if (p.startsWith("/loop")) {
                    x.getResponseHeaders().add("Location", "/loop" + (x.getRequestURI().toString().length() % 7));
                    reply(x, 302, "");
                } else if (p.equals("/no-location")) {
                    reply(x, 302, "");
                } else if (p.equals("/slow")) {
                    try {
                        Thread.sleep(1500);
                    } catch (InterruptedException e) {
                        // ignore
                    }
                    reply(x, 200, "late");
                } else if (p.equals("/forbidden/secret")) {
                    reply(x, 200, "secret that the gate must keep from the page");
                } else {
                    reply(x, 404, "");
                }
            }
        });
        srv.setExecutor(Executors.newFixedThreadPool(4));
        srv.start();
        try {
            List<String> asked = new ArrayList<String>();
            List<String> ev = new ArrayList<String>();
            GuardedFetch.Gate gate = localGate(port, asked);
            GuardedFetch.Result r = GuardedFetch.get(new URL(base + "/ok"), gate, rules(1000, 3, 10000, ev));
            ok(r.status == 200 && "مرحبا hello".equals(r.text), "fetch: a normal answer comes back as UTF-8 text");
            synchronized (seenUserAgents) {
                ok("FayyadTest".equals(seenUserAgents.get(seenUserAgents.size() - 1)), "fetch: the user agent that was asked for is sent");
            }
            r = GuardedFetch.get(new URL(base + "/missing"), gate, rules(1000, 3, 10000, ev));
            ok(r.status == 404 && r.text.length() == 0, "fetch: a 404 is a 404 with no text");
            r = GuardedFetch.get(new URL(base + "/boom"), gate, rules(1000, 3, 10000, ev));
            ok(r.status == 500 && r.text.length() == 0, "fetch: a 500 is a 500 with no text");

            ev.clear();
            r = GuardedFetch.get(new URL(base + "/big"), gate, rules(1000, 3, 10000, ev));
            ok(r.status == 413 && r.text.length() == 0, "fetch: a body over the limit is 413 and none of it is kept");
            ok(ev.contains("net-too-large"), "fetch: the size refusal is logged as an event word");
            r = GuardedFetch.get(new URL(base + "/big"), gate, rules(20000, 3, 10000, ev));
            ok(r.status == 200 && r.text.length() == 20000, "fetch: the same body under a bigger limit is read in full");

            asked.clear();
            r = GuardedFetch.get(new URL(base + "/go-ok"), gate, rules(1000, 3, 10000, ev));
            ok(r.status == 200 && "مرحبا hello".equals(r.text), "redirect: a redirect to an allowed address is followed");
            ok(asked.size() == 1 && asked.get(0).endsWith("/ok"), "redirect: the target was shown to the gate in full before it was requested");

            ev.clear();
            r = GuardedFetch.get(new URL(base + "/go-forbidden"), gate, rules(1000, 3, 10000, ev));
            ok(r.status == 0 && r.text.length() == 0, "redirect: a redirect to a refused path on the same host is not followed");
            ok(ev.contains("net-redirect-refused"), "redirect: the refusal is logged as an event word");

            ev.clear();
            r = GuardedFetch.get(new URL(base + "/go-away"), gate, rules(1000, 3, 10000, ev));
            ok(r.status == 0 && r.text.length() == 0, "redirect: a redirect to another host is not followed");
            r = GuardedFetch.get(new URL(base + "/go-file"), gate, rules(1000, 3, 10000, ev));
            ok(r.status == 0 && r.text.length() == 0, "redirect: a redirect to a file: address is not followed");
            for (String e : ev) {
                ok(!e.contains("evil") && !e.contains("127.0.0.1") && !e.contains("saveplan"), "log: event word holds no address (" + e + ")");
            }

            r = GuardedFetch.get(new URL(base + "/loop"), gate, rules(1000, 3, 10000, ev));
            ok(r.status >= 300 && r.status < 400 && r.text.length() == 0, "redirect: a loop stops after the limit and returns the redirect status");
            r = GuardedFetch.get(new URL(base + "/no-location"), gate, rules(1000, 3, 10000, ev));
            ok(r.status == 302 && r.text.length() == 0, "redirect: a redirect with no target returns its status");
            r = GuardedFetch.get(new URL(base + "/go-ok"), gate, rules(1000, 0, 10000, ev));
            ok(r.status == 302 && r.text.length() == 0, "redirect: with no redirects allowed, the first one is returned and not followed");

            long t0 = System.currentTimeMillis();
            r = GuardedFetch.get(new URL(base + "/slow"), gate, rules(1000, 3, 300, ev));
            long took = System.currentTimeMillis() - t0;
            ok(r.status == 0 && r.text.length() == 0, "time: an answer that arrives after the limit is not used");
            ok(took < 4000, "time: the request ended long before a hung one would (took " + took + " ms)");

            r = GuardedFetch.get(null, gate, rules(1000, 3, 1000, ev));
            ok(r.status == 0, "fetch: no address is refused");
            URL none = new URL("http://127.0.0.1:1/closed");
            r = GuardedFetch.get(none, gate, rules(1000, 3, 3000, ev));
            ok(r.status == 0 && r.text.length() == 0, "fetch: a closed port is status 0, never an exception");
        } finally {
            srv.stop(0);
        }
    }
}
