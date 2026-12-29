package app.saveplan.budget;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int REQ_NOTIF = 11;
    private static final int REQ_PICK = 12;
    private static final int REQ_SMS = 13;
    private static final int REQ_LIVE = 14;
    private static final int REQ_PIC = 15;
    private static final String HOME = "file:///android_asset/www/index.html";
    /** The most text taken from another app's Share, and the biggest backup file read back in. */
    private static final int MAX_SHARED_CHARS = 20000;
    private static final int MAX_BACKUP_BYTES = 5000000;

    private WebView web;
    private Db db;
    private String shared;

    /** For the SMS receiver (1.20.0): the open screen while it lives, and whether it is on the display right now. Cleared when the activity is destroyed. */
    private static volatile MainActivity current;
    private static volatile boolean front;

    /** The screen the receiver may talk to, or null when the page is not alive. */
    static MainActivity live() {
        MainActivity m = current;
        return m != null && !m.isFinishing() && m.web != null ? m : null;
    }

    static boolean inFront() {
        return front;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        current = this;
        db = new Db(this);
        Reminders.ensureChannel(this);
        grabShared(getIntent());

        web = new WebView(this);
        setContentView(web);
        applyBars();

        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(false);
        // the page is read from the app package (file:///android_asset), which stays reachable; the phone's own files are not
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setGeolocationEnabled(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        if (Build.VERSION.SDK_INT >= 29 && Build.VERSION.SDK_INT < 33) {
            s.setForceDark(WebSettings.FORCE_DARK_OFF);
        }

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String url = r.getUrl().toString();
                if (PagePolicy.isOwnFile(url)) {
                    return false;
                }
                if (HttpPolicy.openable(url)) {
                    openExternal(url);
                } else {
                    SecLog.warn("navigation-blocked scheme=" + PagePolicy.schemeOf(url));
                }
                return true;
            }

            /** The page never loads anything by itself except its own files and small inline data: any other request is answered with an empty 403. */
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String url = r.getUrl().toString();
                if (PagePolicy.allowsRequest(url)) {
                    return null;
                }
                SecLog.warn("request-blocked scheme=" + PagePolicy.schemeOf(url));
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", null, new ByteArrayInputStream(new byte[0]));
            }
        });
        web.addJavascriptInterface(new Bridge(this, db), "SPNative");

        String hash = "e".equals(getIntent().getStringExtra("tab")) ? "#e" : "";
        web.loadUrl(HOME + hash);
    }

    boolean isDark() {
        int m = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return m == Configuration.UI_MODE_NIGHT_YES;
    }

    private void applyBars() {
        boolean dark = isDark();
        Window w = getWindow();
        w.setStatusBarColor(dark ? 0xFF120C22 : 0xFF1E1536);
        w.setNavigationBarColor(dark ? 0xFF1B1432 : 0xFFFFFFFF);
        if (Build.VERSION.SDK_INT >= 26) {
            View d = w.getDecorView();
            int f = d.getSystemUiVisibility();
            if (dark) {
                f &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            } else {
                f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            d.setSystemUiVisibility(f);
        }
        if (web != null) {
            web.setBackgroundColor(dark ? 0xFF120C22 : 0xFFF6F2FB);
        }
    }

    void runJs(final String js) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web != null) {
                    web.evaluateJavascript(js, null);
                }
            }
        });
    }

    void openExternal(String url) {
        if (!HttpPolicy.openable(url)) {
            SecLog.warn("open-refused");
            return;
        }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(i);
        } catch (Exception e) {
            // no browser installed
        }
    }

    void requestNotif() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            SharedPreferences p = getSharedPreferences("sp_ui", MODE_PRIVATE);
            boolean asked = p.getBoolean("asked_notif", false);
            if (asked && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
                // Android will not show the dialog again; send her to the settings screen
                Intent i = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                i.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName());
                try {
                    startActivity(i);
                } catch (Exception e) {
                    // nothing to open
                }
                return;
            }
            p.edit().putBoolean("asked_notif", true).apply();
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, REQ_NOTIF);
            return;
        }
        runJs("window.__notifChanged&&window.__notifChanged()");
    }

    void requestSmsPerm() {
        if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) {
            SharedPreferences p = getSharedPreferences("sp_ui", MODE_PRIVATE);
            boolean asked = p.getBoolean("asked_sms", false);
            if (asked && !shouldShowRequestPermissionRationale(Manifest.permission.READ_SMS)) {
                // no dialog will show any more (denied for good, or blocked for apps installed outside the store): open the app's info screen
                openAppInfo();
                return;
            }
            p.edit().putBoolean("asked_sms", true).apply();
            // the SMS edition also asks for the receiving permission: it is in the same group, so it is one question
            requestPermissions(declares(Manifest.permission.RECEIVE_SMS)
                    ? new String[] { Manifest.permission.READ_SMS, Manifest.permission.RECEIVE_SMS }
                    : new String[] { Manifest.permission.READ_SMS }, REQ_SMS);
            return;
        }
        runJs("window.__smsChanged&&window.__smsChanged()");
    }

    /** True when this build asks for the permission in its manifest (the plain and friends' builds do not ask for any SMS permission). */
    boolean declares(String permission) {
        try {
            String[] have = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
            if (have != null) {
                for (String h : have) {
                    if (permission.equals(h)) {
                        return true;
                    }
                }
            }
        } catch (Exception e) {
            // fall through
        }
        return false;
    }

    /** 1.20.0: the permission to receive a message the moment it arrives (SMS edition). Same shape as requestSmsPerm. */
    void requestSmsLivePerm() {
        if (Build.VERSION.SDK_INT >= 23 && declares(Manifest.permission.RECEIVE_SMS) && checkSelfPermission(Manifest.permission.RECEIVE_SMS) != PackageManager.PERMISSION_GRANTED) {
            SharedPreferences p = getSharedPreferences("sp_ui", MODE_PRIVATE);
            boolean asked = p.getBoolean("asked_live", false);
            if (asked && !shouldShowRequestPermissionRationale(Manifest.permission.RECEIVE_SMS)) {
                openAppInfo();
                return;
            }
            p.edit().putBoolean("asked_live", true).apply();
            requestPermissions(new String[] { Manifest.permission.RECEIVE_SMS }, REQ_LIVE);
            return;
        }
        runJs("window.__smsChanged&&window.__smsChanged()");
    }

    void openAppInfo() {
        try {
            Intent i = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null));
            startActivity(i);
        } catch (Exception e) {
            // nothing to open
        }
    }

    void pickBackup() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        try {
            startActivityForResult(i, REQ_PICK);
        } catch (Exception e) {
            runJs("window.__backupPicked&&window.__backupPicked(null)");
        }
    }

    /**
     * The picture picker of the dream board (1.25.0). From Android 13 the system photo picker (it needs no permission and shows only what she chooses);
     * on older phones, or when the photo picker is missing, the document picker limited to pictures. The answer comes back through picDone().
     */
    void pickPicture() {
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                startActivityForResult(new Intent(android.provider.MediaStore.ACTION_PICK_IMAGES), REQ_PIC);
                return;
            } catch (Exception e) {
                // no photo picker on this phone: the document picker below
            }
        }
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("image/*");
        try {
            startActivityForResult(i, REQ_PIC);
        } catch (Exception e) {
            picDone(PicLoad.BAD, "");
        }
    }

    /** Tells the page how the picking ended: a status word and, for "ok", the picture as a data address. Nothing else leaves here. */
    private void picDone(String status, String data) {
        runJs("window.__picPicked&&window.__picPicked(" + JSONObject.quote(status) + "," + JSONObject.quote(data) + ")");
    }

    /** Reads and shrinks the chosen picture away from the screen thread, then tells the page. */
    private void picChosen(final Uri uri) {
        final android.content.ContentResolver cr = getContentResolver();
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                PicLoad r;
                try {
                    r = PicLoad.load(cr, uri);
                } catch (Throwable e) {
                    r = PicLoad.of(PicLoad.BAD);
                }
                picDone(r.status, r.data);
            }
        }, "picture-load");
        t.setDaemon(true);
        t.start();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == REQ_NOTIF) {
            runJs("window.__notifChanged&&window.__notifChanged()");
        } else if (code == REQ_SMS || code == REQ_LIVE) {
            runJs("window.__smsChanged&&window.__smsChanged()");
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_PIC) {
            if (res == RESULT_OK && data != null && data.getData() != null) {
                picChosen(data.getData());
            } else {
                picDone(PicLoad.CANCEL, "");
            }
            return;
        }
        if (req != REQ_PICK) {
            return;
        }
        String text = null;
        if (res == RESULT_OK && data != null && data.getData() != null) {
            try {
                InputStream in = getContentResolver().openInputStream(data.getData());
                if (in != null) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    int total = 0;
                    boolean big = false;
                    while ((n = in.read(buf)) > 0) {
                        total += n;
                        if (total > MAX_BACKUP_BYTES) {
                            big = true;
                            break;
                        }
                        out.write(buf, 0, n);
                    }
                    in.close();
                    if (!big) {
                        text = out.toString("UTF-8");
                    }
                }
            } catch (Exception e) {
                text = null;
            }
        }
        runJs("window.__backupPicked&&window.__backupPicked(" + (text == null ? "null" : JSONObject.quote(text)) + ")");
    }

    /** Text shared from another app (Share, or "process text" on a selection). The page picks it up with takeShared(). */
    private void grabShared(Intent i) {
        if (i == null) {
            return;
        }
        String act = i.getAction();
        String t = null;
        if (Intent.ACTION_SEND.equals(act)) {
            CharSequence c = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (c != null) {
                t = c.toString();
            }
        } else if (Build.VERSION.SDK_INT >= 23 && Intent.ACTION_PROCESS_TEXT.equals(act)) {
            CharSequence c = i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
            if (c != null) {
                t = c.toString();
            }
        }
        if (t != null && t.trim().length() > 0) {
            if (t.length() > MAX_SHARED_CHARS) {
                t = t.substring(0, MAX_SHARED_CHARS);
            }
            synchronized (this) {
                shared = t;
            }
            i.setAction(Intent.ACTION_MAIN);
        }
    }

    synchronized String takeShared() {
        String t = shared;
        shared = null;
        return t;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        grabShared(intent);
        if ("e".equals(intent.getStringExtra("tab"))) {
            runJs("location.hash='#e'");
        }
    }

    @Override
    protected void onPause() {
        front = false;
        runJs("window.__paused&&window.__paused()");
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        front = true;
        runJs("window.__resumed&&window.__resumed()");
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        applyBars();
        runJs("window.__setDark&&window.__setDark(" + isDark() + ")");
    }

    @Override
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript("(function(){try{return window.spBack?window.spBack():false}catch(e){return false}})()", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (!"true".equals(v)) {
                    moveTaskToBack(true);
                }
            }
        });
    }

    @Override
    protected void onDestroy() {
        if (current == this) {
            current = null;
            front = false;
        }
        Bridge.cancelAllAi();
        if (web != null) {
            web.removeJavascriptInterface("SPNative");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
