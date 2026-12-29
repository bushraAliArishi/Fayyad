package app.saveplan.budget;

import android.Manifest;
import android.app.NotificationManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Telephony;
import android.provider.Settings;
import android.view.HapticFeedbackConstants;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;

/** The only door between the page and the phone. Exposed to JavaScript as window.SPNative. */
final class Bridge {
    private static final Pattern KEY = Pattern.compile("^[a-z0-9_.-]{1,40}$");
    private static final Pattern FILE = Pattern.compile("^[A-Za-z0-9._-]{1,80}$");
    private static final Pattern HAS_LETTER = Pattern.compile(".*\\p{L}.*", Pattern.DOTALL);
    private static final Pattern REQ_ID = Pattern.compile("^[A-Za-z0-9_-]{1,40}$");
    private static final int MAX_VALUE = 1500000;
    private static final int HTTP_MAX_BYTES = 1500000;
    private static final int HTTP_MAX_HOPS = 3;
    private static final int HTTP_MAX_PARALLEL = 6;
    private static final long HTTP_DEADLINE_MS = 25000;
    private static final AtomicInteger HTTP_BUSY = new AtomicInteger();
    private static final int AI_MAX_PARALLEL = 2;
    private static final AtomicInteger AI_BUSY = new AtomicInteger();
    private static final ConcurrentHashMap<String, AiClient.Cancel> AI_LIVE = new ConcurrentHashMap<String, AiClient.Cancel>();

    private final MainActivity a;
    private final Db db;
    private final AiKeyStore aiKeys;
    private final String userAgent;

    Bridge(MainActivity activity, Db database) {
        this.a = activity;
        this.db = database;
        this.aiKeys = new AiKeyStore(activity);
        String ua = "Mozilla/5.0 (Linux; Android) Fayyad";
        try {
            // the same string the page's own web view sends, plus the app name; some price sites turn away plain Java clients
            ua = WebSettings.getDefaultUserAgent(activity) + " Fayyad";
        } catch (RuntimeException e) {
            // keep the plain one
        }
        this.userAgent = ua.replace('\n', ' ').replace('\r', ' ');
    }

    // ---- local database ----

    @JavascriptInterface
    public String dbGet(String k) {
        if (k == null || !KEY.matcher(k).matches()) {
            return null;
        }
        try {
            return db.get(k);
        } catch (RuntimeException e) {
            return null;
        }
    }

    @JavascriptInterface
    public boolean dbSet(String k, String v) {
        if (k == null || v == null || !KEY.matcher(k).matches() || v.length() > MAX_VALUE) {
            return false;
        }
        try {
            db.set(k, v);
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    // ---- reminders ----

    @JavascriptInterface
    public void scheduleReminders(String json) {
        if (json == null || json.length() > 900000) {
            return;
        }
        Reminders.setList(a, json);
    }

    @JavascriptInterface
    public String notifStatus() {
        if (Build.VERSION.SDK_INT >= 33
                && a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return "denied";
        }
        NotificationManager nm = (NotificationManager) a.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && !nm.areNotificationsEnabled()) {
            return "blocked";
        }
        return "granted";
    }

    @JavascriptInterface
    public void requestNotifPermission() {
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                a.requestNotif();
            }
        });
    }

    @JavascriptInterface
    public void testNotification() {
        Reminders.notifyNow(a, "test", "اختبار التنبيه", "وصلك التنبيه ✓ التنبيهات شغّالة على جوالك.");
    }

    // ---- bank messages (read-only; nothing is sent anywhere, the page decides what to keep) ----

    /** True when this build declares READ_SMS. The build without it installs on phones where Play Protect blocks sideloaded apps that read SMS. */
    private boolean smsDeclared() {
        try {
            PackageInfo pi = a.getPackageManager().getPackageInfo(a.getPackageName(), PackageManager.GET_PERMISSIONS);
            if (pi.requestedPermissions != null) {
                for (String p : pi.requestedPermissions) {
                    if (Manifest.permission.READ_SMS.equals(p)) {
                        return true;
                    }
                }
            }
        } catch (Exception e) {
            // fall through
        }
        return false;
    }

    @JavascriptInterface
    public String takeShared() {
        String t = a.takeShared();
        return t == null ? "" : t;
    }

    @JavascriptInterface
    public String smsStatus() {
        if (!smsDeclared()) {
            return "unavailable";
        }
        if (Build.VERSION.SDK_INT < 23) {
            return "granted";
        }
        return a.checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED ? "granted" : "denied";
    }

    @JavascriptInterface
    public void requestSms() {
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                a.requestSmsPerm();
            }
        });
    }

    @JavascriptInterface
    public void openAppInfo() {
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                a.openAppInfo();
            }
        });
    }

    /**
     * Inbox messages newer than sinceStr (epoch ms), newest first, as a JSON array of {a: sender, b: body, d: date}.
     * sendersJson: a JSON array of sender names to keep; empty means every sender that has letters in its name
     * (personal phone numbers are never returned).
     */
    @JavascriptInterface
    public String readSms(String sinceStr, String sendersJson, String maxStr) {
        JSONArray out = new JSONArray();
        if (!"granted".equals(smsStatus())) {
            return "[]";
        }
        long since = 0;
        int max = 600;
        try {
            since = Long.parseLong(sinceStr);
        } catch (Exception e) {
            since = 0;
        }
        try {
            max = Math.min(3000, Math.max(1, Integer.parseInt(maxStr)));
        } catch (Exception e) {
            max = 600;
        }
        Set<String> allow = null;
        if (sendersJson != null && sendersJson.length() > 2) {
            try {
                JSONArray arr = new JSONArray(sendersJson);
                allow = new HashSet<String>();
                for (int i = 0; i < arr.length() && i < 50; i++) {
                    allow.add(arr.getString(i).toLowerCase(Locale.ROOT));
                }
            } catch (JSONException e) {
                return "[]";
            }
        }
        Cursor c = null;
        try {
            c = a.getContentResolver().query(Telephony.Sms.Inbox.CONTENT_URI,
                    new String[] { "_id", "address", "body", "date" }, "date > ?", new String[] { String.valueOf(since) }, "date DESC");
            while (c != null && c.moveToNext() && out.length() < max) {
                String ad = c.getString(1);
                String body = c.getString(2);
                if (ad == null || body == null) {
                    continue;
                }
                if (allow != null) {
                    if (!allow.contains(ad.toLowerCase(Locale.ROOT))) {
                        continue;
                    }
                } else if (!HAS_LETTER.matcher(ad).matches()) {
                    continue;
                }
                JSONObject o = new JSONObject();
                o.put("a", ad);
                o.put("b", body.length() > 700 ? body.substring(0, 700) : body);
                o.put("d", c.getLong(3));
                out.put(o);
            }
        } catch (Exception e) {
            return "[]";
        } finally {
            if (c != null) {
                c.close();
            }
        }
        return out.toString();
    }

    // ---- online update (read-only, one allowed host) ----

    @JavascriptInterface
    public void fetchText(final String id, final String url) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                boolean ok = false;
                String text = "";
                try {
                    URL u = new URL(url);
                    if (!"https".equals(u.getProtocol()) || !"calendar.google.com".equals(u.getHost())
                            || !u.getPath().startsWith("/calendar/ical/")) {
                        throw new IllegalArgumentException("host not allowed");
                    }
                    HttpURLConnection c = (HttpURLConnection) u.openConnection();
                    c.setConnectTimeout(12000);
                    c.setReadTimeout(20000);
                    c.setRequestProperty("Accept", "text/calendar,text/plain,*/*");
                    if (c.getResponseCode() == 200) {
                        InputStream in = c.getInputStream();
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buf = new byte[8192];
                        int n;
                        int total = 0;
                        while ((n = in.read(buf)) > 0) {
                            total += n;
                            if (total > 3000000) {
                                throw new IllegalStateException("too large");
                            }
                            out.write(buf, 0, n);
                        }
                        in.close();
                        text = out.toString("UTF-8");
                        ok = true;
                    }
                    c.disconnect();
                } catch (Exception e) {
                    ok = false;
                    text = "";
                }
                a.runJs("window.__fetchDone&&window.__fetchDone(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(text) + ")");
            }
        }).start();
    }

    // ---- live prices and news: read-only GET requests to a short list of addresses (see HttpPolicy) ----

    /**
     * Fetches one address and answers through window.__httpDone(id, status, text).
     * status is the HTTP status; 0 means the request was refused or failed (blocked address, no network, timeout).
     * Nothing from the page's data is sent: the page can only choose among the addresses HttpPolicy allows.
     */
    @JavascriptInterface
    public void httpGet(final String id, final String url) {
        if (id == null || !REQ_ID.matcher(id).matches()) {
            return;
        }
        final URL first = HttpPolicy.parse(url);
        if (first == null) {
            httpDone(id, 0, "");
            return;
        }
        if (HTTP_BUSY.incrementAndGet() > HTTP_MAX_PARALLEL) {
            HTTP_BUSY.decrementAndGet();
            httpDone(id, 0, "");
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                int status = 0;
                String text = "";
                long deadline = System.currentTimeMillis() + HTTP_DEADLINE_MS;
                try {
                    URL cur = first;
                    for (int hop = 0; hop <= HTTP_MAX_HOPS; hop++) {
                        HttpURLConnection c = (HttpURLConnection) cur.openConnection();
                        try {
                            c.setInstanceFollowRedirects(false);
                            c.setConnectTimeout(8000);
                            c.setReadTimeout(12000);
                            c.setRequestProperty("Accept", "application/json,application/rss+xml,application/xml,text/xml;q=0.9,*/*;q=0.5");
                            c.setRequestProperty("User-Agent", userAgent);
                            int code = c.getResponseCode();
                            if (code >= 300 && code < 400 && code != 304) {
                                String loc = c.getHeaderField("Location");
                                if (loc == null || hop == HTTP_MAX_HOPS || System.currentTimeMillis() > deadline) {
                                    status = code;
                                    break;
                                }
                                URL next = HttpPolicy.parse(new URL(cur, loc).toString());
                                if (next == null) {
                                    status = 0;
                                    break;
                                }
                                cur = next;
                                continue;
                            }
                            status = code;
                            if (code == 200) {
                                String body = readCapped(c.getInputStream(), deadline);
                                if (body == null) {
                                    status = 413;
                                } else {
                                    text = body;
                                }
                            }
                            break;
                        } finally {
                            c.disconnect();
                        }
                    }
                } catch (Exception e) {
                    status = 0;
                    text = "";
                } finally {
                    HTTP_BUSY.decrementAndGet();
                }
                httpDone(id, status, text);
            }
        }).start();
    }

    /** The whole body as UTF-8 text, or null when it is bigger than the limit. Throws when the deadline passes. */
    private static String readCapped(InputStream in, long deadline) throws java.io.IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            int total = 0;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > HTTP_MAX_BYTES) {
                    return null;
                }
                if (System.currentTimeMillis() > deadline) {
                    throw new java.io.IOException("too slow");
                }
                out.write(buf, 0, n);
            }
            return out.toString("UTF-8");
        } finally {
            in.close();
        }
    }

    private void httpDone(String id, int status, String text) {
        // the id passed REQ_ID; the text goes through JSONObject.quote, and the two separators that older script engines reject are swapped for spaces
        String safe = text.replace('\u2028', ' ').replace('\u2029', ' ');
        a.runJs("window.__httpDone&&window.__httpDone(" + JSONObject.quote(id) + "," + status + "," + JSONObject.quote(safe) + ")");
    }

    // ---- AI assistant: the user's own Anthropic key, one fixed address, nothing else (see AiPolicy and AiClient) ----

    /** {"has":true,"hint":"ab12","store":"secure"}. The key itself is never returned; hint is its last four characters. */
    @JavascriptInterface
    public String aiStatus() {
        try {
            String key = aiKeys.get();
            if (key == null) {
                return "{\"has\":false,\"hint\":\"\",\"store\":\"none\"}";
            }
            return "{\"has\":true,\"hint\":" + Json.quote(AiPolicy.hint(key)) + ",\"store\":" + Json.quote(aiKeys.where()) + "}";
        } catch (RuntimeException e) {
            return "{\"has\":false,\"hint\":\"\",\"store\":\"none\"}";
        }
    }

    /** Saves a pasted key, encrypted. Answers "ok", "bad_format" (not a key of the expected shape) or "failed". */
    @JavascriptInterface
    public String aiSetKey(String raw) {
        String key = AiPolicy.normalizeKey(raw);
        if (key == null) {
            return "bad_format";
        }
        try {
            aiKeys.set(key);
            return "ok";
        } catch (RuntimeException e) {
            return "failed";
        }
    }

    /** Removes the saved key and stops anything that is still running with it. */
    @JavascriptInterface
    public void aiClearKey() {
        cancelAllAi();
        try {
            aiKeys.clear();
        } catch (RuntimeException e) {
            // nothing more to remove
        }
    }

    /**
     * Sends one question and streams the answer back through window.__aiEvt(id, kind, payload):
     * kind "d" = a piece of text, "x" = finished ({"stop","in","out"}), "e" = failed ({"status","type","message","rid"}).
     * Exactly one "x" or "e" ends every call (none after aiCancel). The page only chooses a mode, a model size and the
     * text; the instructions, the address, the limits and the key are all fixed on this side.
     */
    @JavascriptInterface
    public void aiAsk(final String id, final String json) {
        if (id == null || !REQ_ID.matcher(id).matches()) {
            return;
        }
        final AiPolicy.Request req;
        try {
            req = AiPolicy.parse(json, AiPolicy.todayRiyadh());
        } catch (AiPolicy.Bad e) {
            aiEvt(id, "e", aiErr(0, "bad_request", e.getMessage(), null));
            return;
        } catch (RuntimeException e) {
            aiEvt(id, "e", aiErr(0, "bad_request", "json", null));
            return;
        }
        final String key = aiKeys.get();
        if (key == null) {
            aiEvt(id, "e", aiErr(0, "no_key", "", null));
            return;
        }
        if (AI_BUSY.incrementAndGet() > AI_MAX_PARALLEL) {
            AI_BUSY.decrementAndGet();
            aiEvt(id, "e", aiErr(0, "busy", "", null));
            return;
        }
        final AiClient.Cancel cancel = new AiClient.Cancel();
        if (AI_LIVE.putIfAbsent(id, cancel) != null) {
            AI_BUSY.decrementAndGet();
            aiEvt(id, "e", aiErr(0, "busy", "", null));
            return;
        }
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                final DeltaBatcher batch = new DeltaBatcher(40, 400);
                try {
                    AiClient.production().ask(key, req, new AiClient.Listener() {
                        @Override
                        public void onText(String piece) {
                            if (cancel.isOn()) {
                                return;
                            }
                            String out = batch.add(piece, System.currentTimeMillis());
                            if (out != null) {
                                aiEvt(id, "d", out);
                            }
                        }

                        @Override
                        public void onDone(String stop, int tokensIn, int tokensOut) {
                            flush();
                            if (cancel.isOn()) {
                                return;
                            }
                            aiEvt(id, "x", "{\"stop\":" + Json.quote(stop == null ? "" : stop) + ",\"in\":" + Math.max(0, tokensIn)
                                    + ",\"out\":" + Math.max(0, tokensOut) + "}");
                        }

                        @Override
                        public void onError(int status, String type, String message, String requestId) {
                            flush();
                            if (cancel.isOn()) {
                                return;
                            }
                            String m = message == null ? "" : message;
                            if (m.contains(key)) {
                                m = m.replace(key, "[key]"); // defence in depth: the key must never travel back to the page
                            }
                            aiEvt(id, "e", aiErr(status, type, m, requestId));
                        }

                        private void flush() {
                            String rest = batch.drain();
                            if (rest != null && !cancel.isOn()) {
                                aiEvt(id, "d", rest);
                            }
                        }
                    }, cancel);
                } catch (RuntimeException e) {
                    if (!cancel.isOn()) {
                        aiEvt(id, "e", aiErr(0, "network", "", null));
                    }
                } finally {
                    AI_LIVE.remove(id);
                    AI_BUSY.decrementAndGet();
                }
            }
        }, "fayyad-ai");
        t.setDaemon(true);
        t.start();
    }

    /** Stops one running call: no further events reach the page for it. */
    @JavascriptInterface
    public void aiCancel(final String id) {
        if (id == null || !REQ_ID.matcher(id).matches()) {
            return;
        }
        AiClient.Cancel c = AI_LIVE.get(id);
        if (c != null) {
            c.flag();
            closeLater(c);
        }
    }

    /** Stops every running call (the screen is closing, or the key was removed). Safe to call from the main thread. */
    static void cancelAllAi() {
        final List<AiClient.Cancel> all = new ArrayList<AiClient.Cancel>(AI_LIVE.values());
        for (AiClient.Cancel c : all) {
            c.flag();
        }
        if (!all.isEmpty()) {
            closeLater(all);
        }
    }

    private static void closeLater(AiClient.Cancel one) {
        List<AiClient.Cancel> l = new ArrayList<AiClient.Cancel>(1);
        l.add(one);
        closeLater(l);
    }

    /** Closing a connection can touch the network layer, which the main thread may not do, so it happens on a short-lived thread. */
    private static void closeLater(final List<AiClient.Cancel> list) {
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                for (AiClient.Cancel c : list) {
                    c.cancel();
                }
            }
        }, "fayyad-ai-close");
        t.setDaemon(true);
        t.start();
    }

    private static String aiErr(int status, String type, String message, String rid) {
        return "{\"status\":" + status + ",\"type\":" + Json.quote(type == null ? "" : type) + ",\"message\":"
                + Json.quote(message == null ? "" : message) + ",\"rid\":" + (rid == null ? "null" : Json.quote(rid)) + "}";
    }

    /** Json.quote leaves no raw line or paragraph separator and no control character, so the text is safe inside the script line. */
    private void aiEvt(String id, String kind, String payload) {
        a.runJs("window.__aiEvt&&window.__aiEvt(" + Json.quote(id) + "," + Json.quote(kind) + "," + Json.quote(payload) + ")");
    }

    @JavascriptInterface
    public void openUrl(final String url) {
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) {
            return;
        }
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                a.openExternal(url);
            }
        });
    }

    // ---- backup ----

    @JavascriptInterface
    public String exportBackup(String filename, String json) {
        if (filename == null || json == null || !FILE.matcher(filename).matches()) {
            return "تعذر حفظ النسخة";
        }
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
                cv.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = a.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                if (uri == null) {
                    throw new IllegalStateException("no uri");
                }
                OutputStream o = a.getContentResolver().openOutputStream(uri);
                if (o == null) {
                    throw new IllegalStateException("no stream");
                }
                o.write(json.getBytes("UTF-8"));
                o.close();
                return "تم حفظ النسخة في مجلد التنزيلات: " + filename;
            }
            final String text = json;
            a.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Intent s = new Intent(Intent.ACTION_SEND);
                    s.setType("text/plain");
                    s.putExtra(Intent.EXTRA_TEXT, text);
                    a.startActivity(Intent.createChooser(s, "حفظ النسخة"));
                }
            });
            return "اختاري مكان حفظ النسخة من القائمة";
        } catch (Exception e) {
            return "تعذر حفظ النسخة";
        }
    }

    @JavascriptInterface
    public void pickBackup() {
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                a.pickBackup();
            }
        });
    }

    // ---- misc ----

    @JavascriptInterface
    public boolean isDark() {
        return a.isDark();
    }

    @JavascriptInterface
    public String version() {
        try {
            return a.getPackageManager().getPackageInfo(a.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public void toast(final String s) {
        if (s == null) {
            return;
        }
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(a, s, Toast.LENGTH_SHORT).show();
            }
        });
    }

    /** A short buzz for long-press and confirm moments. Uses the view's haptic feedback, so it needs no permission and follows the phone's touch-feedback setting. kind: 0 tick, 1 press, 2 confirm. */
    @JavascriptInterface
    public void haptic(final int kind) {
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    int f = HapticFeedbackConstants.KEYBOARD_TAP;
                    if (kind == 1) {
                        f = HapticFeedbackConstants.LONG_PRESS;
                    } else if (kind == 2) {
                        f = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.LONG_PRESS;
                    }
                    a.getWindow().getDecorView().performHapticFeedback(f);
                } catch (RuntimeException e) {
                    // no haptics on this phone
                }
            }
        });
    }

    @JavascriptInterface
    public void openAppSettings() {
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                i.putExtra(Settings.EXTRA_APP_PACKAGE, a.getPackageName());
                try {
                    a.startActivity(i);
                } catch (Exception e) {
                    // no settings screen to open
                }
            }
        });
    }
}
