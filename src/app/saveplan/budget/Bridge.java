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
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** The only door between the page and the phone. Exposed to JavaScript as window.SPNative. */
final class Bridge {
    private static final Pattern KEY = Pattern.compile("^[a-z0-9_.-]{1,40}$");
    private static final Pattern FILE = Pattern.compile("^[A-Za-z0-9._-]{1,80}$");
    private static final Pattern HAS_LETTER = Pattern.compile(".*\\p{L}.*", Pattern.DOTALL);
    private static final int MAX_VALUE = 1500000;

    private final MainActivity a;
    private final Db db;

    Bridge(MainActivity activity, Db database) {
        this.a = activity;
        this.db = database;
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
                    a.startActivity(Intent.createChooser(s, "احفظي النسخة"));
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
