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

import java.io.OutputStream;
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
    /** 1.20.0: what the SMS receiver may know without the page: whether live receiving is on, and her choice of senders (see SmsWatch). */
    static final String SMS_PREFS = "sp_sms";
    private static final Pattern KEY = Pattern.compile("^[a-z0-9_.-]{1,40}$");
    private static final Pattern FILE = Pattern.compile("^[A-Za-z0-9._-]{1,80}$");
    private static final Pattern REQ_ID = Pattern.compile("^[A-Za-z0-9_-]{1,40}$");
    private static final int MAX_VALUE = 1500000;
    /** A backup file the page may hand over to be saved (the same limit as for reading one back in MainActivity). */
    private static final int MAX_BACKUP_CHARS = 5000000;
    private static final int HTTP_MAX_HOPS = 3;
    /** Prices and news (up to 5 at once) and the two occasion calendars share this limit. */
    private static final int HTTP_MAX_PARALLEL = 8;
    private static final AtomicInteger HTTP_BUSY = new AtomicInteger();
    private static final int AI_MAX_PARALLEL = 2;
    private static final AtomicInteger AI_BUSY = new AtomicInteger();
    private static final ConcurrentHashMap<String, AiClient.Cancel> AI_LIVE = new ConcurrentHashMap<String, AiClient.Cancel>();

    private final MainActivity a;
    private final Db db;
    private final AiKeyStore aiKeys;
    /** Prices and news: small JSON / RSS answers, 25 s in all. */
    private final GuardedFetch.Rules priceRules;
    /** The two public occasion calendars: bigger files, slower host, no special user agent. */
    private final GuardedFetch.Rules calendarRules;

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
        String userAgent = ua.replace('\n', ' ').replace('\r', ' ');
        this.priceRules = new GuardedFetch.Rules(1500000, HTTP_MAX_HOPS, 25000, 8000, 12000,
                "application/json,application/rss+xml,application/xml,text/xml;q=0.9,*/*;q=0.5", userAgent, SecLog.NET);
        this.calendarRules = new GuardedFetch.Rules(3000000, HTTP_MAX_HOPS, 35000, 12000, 20000,
                "text/calendar,text/plain,*/*", null, SecLog.NET);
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
            SecLog.warn("db-set-refused");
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
            SecLog.warn("reminders-refused");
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

    // ---- 1.20.0: a bank message reaches the app the moment it arrives (SMS edition only; the other builds say "unavailable") ----

    /** "unavailable" (this build cannot receive), "need" (no permission yet), "on" or "off" (her switch). */
    @JavascriptInterface
    public String smsLive() {
        if (!a.declares(Manifest.permission.RECEIVE_SMS)) {
            return "unavailable";
        }
        if (Build.VERSION.SDK_INT >= 23 && a.checkSelfPermission(Manifest.permission.RECEIVE_SMS) != PackageManager.PERMISSION_GRANTED) {
            return "need";
        }
        return a.getSharedPreferences(SMS_PREFS, Context.MODE_PRIVATE).getBoolean("live", true) ? "on" : "off";
    }

    @JavascriptInterface
    public void requestSmsLive() {
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                a.requestSmsLivePerm();
            }
        });
    }

    @JavascriptInterface
    public void smsLiveSet(String on) {
        a.getSharedPreferences(SMS_PREFS, Context.MODE_PRIVATE).edit().putBoolean("live", "1".equals(on)).apply();
    }

    /** The senders she follows, as the page keeps them: {m: "all"|"pick", s: [picked], x: [turned off], k: [senders that already gave a bank message]}. Stored as lower-case lines. */
    @JavascriptInterface
    public void smsWatch(String json) {
        try {
            JSONObject o = new JSONObject(json);
            a.getSharedPreferences(SMS_PREFS, Context.MODE_PRIVATE).edit()
                    .putString("mode", "pick".equals(o.optString("m")) ? "pick" : "all")
                    .putString("senders", lines(o.optJSONArray("s")))
                    .putString("skip", lines(o.optJSONArray("x")))
                    .putString("known", lines(o.optJSONArray("k")))
                    .apply();
        } catch (JSONException e) {
            // a list the page could not write: the old one stays
        }
    }

    private static String lines(JSONArray arr) {
        StringBuilder sb = new StringBuilder();
        if (arr != null) {
            for (int i = 0; i < arr.length() && i < 80; i++) {
                String s = arr.optString(i, "").trim().toLowerCase(Locale.ROOT);
                if (!s.isEmpty() && s.length() <= 40 && s.indexOf('\n') < 0) {
                    sb.append(sb.length() == 0 ? "" : "\n").append(s);
                }
            }
        }
        return sb.toString();
    }

    /** What the page did with a message that arrived while the app was in the background: one quiet notice, with no amount and no name in it. */
    @JavascriptInterface
    public void smsNote(String title, String body) {
        if (title == null || body == null || !"on".equals(smsLive())) {
            return;
        }
        SmsNote.post(a, title.length() > 60 ? title.substring(0, 60) : title, body.length() > 160 ? body.substring(0, 160) : body);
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
     * or is a short number of 3 to 6 digits (see SmsSenderPolicy). Personal phone numbers are never returned.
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
                } else if (!SmsSenderPolicy.readable(ad)) {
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

    // ---- outside addresses: read-only GET requests to a short list of addresses (see HttpPolicy and GuardedFetch) ----

    /** What to do with the answer of one guarded request (always called once, on the request's own thread). */
    private interface FetchDone {
        void finished(GuardedFetch.Result r);
    }

    /** Runs one request on its own thread under the shared limit on parallel requests. A refused start answers at once with status 0. */
    private static void runGuarded(final URL first, final GuardedFetch.Rules rules, final FetchDone done) {
        if (HTTP_BUSY.incrementAndGet() > HTTP_MAX_PARALLEL) {
            HTTP_BUSY.decrementAndGet();
            SecLog.warn("net-busy");
            done.finished(GuardedFetch.REFUSED);
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                GuardedFetch.Result r;
                try {
                    r = GuardedFetch.get(first, HttpPolicy.GATE, rules);
                } finally {
                    HTTP_BUSY.decrementAndGet();
                }
                done.finished(r);
            }
        }, "fayyad-http").start();
    }

    /**
     * Downloads one of the two public occasion calendars and answers through window.__fetchDone(id, ok, text).
     * Only those two addresses pass (HttpPolicy); a redirect is checked again, and the size and the time are limited.
     */
    @JavascriptInterface
    public void fetchText(final String id, final String url) {
        if (id == null || !REQ_ID.matcher(id).matches()) {
            return;
        }
        final URL first = HttpPolicy.parse(url);
        if (first == null) {
            SecLog.warn("net-address-refused");
            fetchDone(id, GuardedFetch.REFUSED);
            return;
        }
        runGuarded(first, calendarRules, new FetchDone() {
            @Override
            public void finished(GuardedFetch.Result r) {
                fetchDone(id, r);
            }
        });
    }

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
            SecLog.warn("net-address-refused");
            httpDone(id, 0, "");
            return;
        }
        runGuarded(first, priceRules, new FetchDone() {
            @Override
            public void finished(GuardedFetch.Result r) {
                httpDone(id, r.status, r.text);
            }
        });
    }

    private void fetchDone(String id, GuardedFetch.Result r) {
        String ok = r.status == 200 ? "true" : "false";
        String safe = r.status == 200 ? r.text.replace('\u2028', ' ').replace('\u2029', ' ') : "";
        a.runJs("window.__fetchDone&&window.__fetchDone(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(safe) + ")");
    }

    private void httpDone(String id, int status, String text) {
        // the id passed REQ_ID; the text goes through JSONObject.quote, and the two separators that older script engines reject are swapped for spaces
        String safe = text.replace('\u2028', ' ').replace('\u2029', ' ');
        a.runJs("window.__httpDone&&window.__httpDone(" + JSONObject.quote(id) + "," + status + "," + JSONObject.quote(safe) + ")");
    }

    // ---- AI assistant: the user's own keys (Claude, ChatGPT, Gemini), one fixed address each, nothing else (see AiPolicy, AiProviders, AiClient, AiRouter) ----

    /**
     * What the page may know about the saved keys: {"has":true,"hint":"ab12","store":"secure","pv":{"anthropic":{"has":true,"hint":"ab12","store":"secure"},
     * "openai":{...},"gemini":{...}}}. A key itself is never returned; hint is its last four characters. The three top values describe the first provider that has one.
     */
    @JavascriptInterface
    public String aiStatus() {
        try {
            return aiKeys.statusJson();
        } catch (RuntimeException e) {
            return "{\"has\":false,\"hint\":\"\",\"store\":\"none\",\"pv\":{}}";
        }
    }

    /**
     * Saves a pasted key for one provider ("anthropic", "openai" or "gemini"), encrypted. Answers "ok", "bad_format" (not a key of that provider's shape),
     * "other:&lt;provider&gt;" (it is another provider's key: the page says which box it belongs in) or "failed".
     */
    @JavascriptInterface
    public String aiSetKeyFor(String provider, String raw) {
        AiProviders.Provider p = AiProviders.byId(provider);
        if (p == null) {
            return "bad_format";
        }
        String key = AiProviders.normalizeKey(p.id, raw);
        if (key == null) {
            String other = AiProviders.detect(raw);
            return other != null ? "other:" + other : "bad_format";
        }
        try {
            if ("failed".equals(aiKeys.set(p.id, key))) {
                return "failed";
            }
            SecLog.info("ai-key-saved");
            return "ok";
        } catch (RuntimeException e) {
            return "failed";
        }
    }

    /** Removes one provider's saved key and stops anything that is still running. */
    @JavascriptInterface
    public void aiClearKeyFor(String provider) {
        AiProviders.Provider p = AiProviders.byId(provider);
        if (p == null) {
            return;
        }
        cancelAllAi();
        SecLog.info("ai-key-removed");
        try {
            aiKeys.clear(p.id);
        } catch (RuntimeException e) {
            // nothing more to remove
        }
    }

    /**
     * Sends one question and streams the answer back through window.__aiEvt(id, kind, payload):
     * kind "d" = a piece of text, "s" = a provider failed before any text and the next one is being asked ({"from","to","kind","status","type","message"}),
     * "x" = finished ({"stop","in","out","pv","md","fell":[...]}), "e" = failed ({"status","type","message","rid","kind","pv","tried":[...]}).
     * Exactly one "x" or "e" ends every call (none after aiCancel). The page only chooses a mode, a model size, the text and the order of its providers
     * ({"prov":["gemini","anthropic"]}); the instructions, the addresses, the limits and the keys are all fixed on this side, and only providers that have a saved key are asked.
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
        final List<AiRouter.Slot> slots = new ArrayList<AiRouter.Slot>();
        try {
            for (String pid : AiProviders.order(json)) {
                String key = aiKeys.get(pid);
                if (key != null) {
                    slots.add(new AiRouter.Slot(AiProviders.byId(pid), key));
                }
            }
        } catch (RuntimeException e) {
            slots.clear();
        }
        if (slots.isEmpty()) {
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
                    AiRouter.run(slots, req, new AiRouter.Out() {
                        @Override
                        public void onText(String piece) {
                            if (cancel.isOn()) {
                                return;
                            }
                            String text = batch.add(piece, System.currentTimeMillis());
                            if (text != null) {
                                aiEvt(id, "d", text);
                            }
                        }

                        @Override
                        public void onSwitch(String from, String to, AiRouter.Fail why) {
                            flush();
                            if (cancel.isOn()) {
                                return;
                            }
                            aiEvt(id, "s", AiRouter.switchJson(from, to, why));
                        }

                        @Override
                        public void onDone(String stop, int tokensIn, int tokensOut, String provider, String model, List<AiRouter.Fail> fell) {
                            flush();
                            if (cancel.isOn()) {
                                return;
                            }
                            aiEvt(id, "x", AiRouter.doneJson(stop, tokensIn, tokensOut, provider, model, fell));
                        }

                        @Override
                        public void onError(int status, String type, String message, String requestId, String kind, String provider, List<AiRouter.Fail> tried) {
                            flush();
                            if (cancel.isOn()) {
                                return;
                            }
                            // the router has already taken every saved key out of the texts: the keys never travel back to the page
                            aiEvt(id, "e", AiRouter.errorJson(status, type, message, requestId, kind, provider, tried));
                        }

                        private void flush() {
                            String rest = batch.drain();
                            if (rest != null && !cancel.isOn()) {
                                aiEvt(id, "d", rest);
                            }
                        }
                    }, cancel, AiRouter.production());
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

    /** An error that no provider produced (a bad request, no key, too many calls at once): same shape as the router's. */
    private static String aiErr(int status, String type, String message, String rid) {
        return AiRouter.errorJson(status, type == null ? "" : type, message == null ? "" : message, rid, "other", "", new ArrayList<AiRouter.Fail>());
    }

    /** Json.quote leaves no raw line or paragraph separator and no control character, so the text is safe inside the script line. */
    private void aiEvt(String id, String kind, String payload) {
        a.runJs("window.__aiEvt&&window.__aiEvt(" + Json.quote(id) + "," + Json.quote(kind) + "," + Json.quote(payload) + ")");
    }

    @JavascriptInterface
    public void openUrl(final String url) {
        if (!HttpPolicy.openable(url)) {
            SecLog.warn("open-refused");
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
            SecLog.warn("backup-refused name");
            return "تعذر حفظ النسخة";
        }
        if (json.length() > MAX_BACKUP_CHARS) {
            SecLog.warn("backup-refused size");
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
                    try {
                        Intent s = new Intent(Intent.ACTION_SEND);
                        s.setType("text/plain");
                        s.putExtra(Intent.EXTRA_TEXT, text);
                        a.startActivity(Intent.createChooser(s, "حفظ النسخة"));
                    } catch (RuntimeException e) {
                        // a very large copy cannot travel through the share sheet on Android 9 and older (binder limit): say so instead of closing the app.
                        // This text is shown by the phone, not by the page, so it never goes through the page's feminine/masculine converter: it is worded without any "you" form.
                        Toast.makeText(a, "النسخة كبيرة على المشاركة في هذا الجوال. الحفظ يحتاج جوال أحدث أو بيانات أقل.", Toast.LENGTH_LONG).show();
                    }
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

    /** The dream board (1.25.0): opens the system picture picker; the answer comes back to window.__picPicked(status, data). Takes no argument, returns nothing. */
    @JavascriptInterface
    public void pickPicture() {
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                a.pickPicture();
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
