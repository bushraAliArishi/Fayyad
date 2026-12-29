package app.saveplan.budget;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;

/**
 * Event reminders. The web layer hands over the full list of upcoming reminders
 * (id, time, title, body). We keep it in SharedPreferences and arm the nearest
 * MAX_ALARMS of them with AlarmManager. When one fires, or the phone restarts,
 * the next batch is armed from the stored list.
 */
final class Reminders {
    static final String CHANNEL = "events_v1";
    static final int MAX_ALARMS = 40;
    private static final long MISSED_WINDOW_MS = 24L * 60L * 60L * 1000L;

    private Reminders() {
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("sp_rem", Context.MODE_PRIVATE);
    }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {
                return;
            }
            NotificationChannel ch = new NotificationChannel(CHANNEL, "تنبيهات المناسبات", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("تذكير قبل المناسبات اللي في المتابعة");
            nm.createNotificationChannel(ch);
        }
    }

    /** Store a new full list from the web layer and arm the nearest alarms. */
    static void setList(Context c, String json) {
        try {
            new JSONArray(json);
        } catch (JSONException e) {
            return;
        }
        prefs(c).edit().putString("list", json).apply();
        reschedule(c, false);
    }

    static void notifyNow(Context c, String id, String title, String body) {
        ensureChannel(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }
        Intent open = new Intent(c, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra("tab", "e");
        PendingIntent pi = PendingIntent.getActivity(c, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            b = new Notification.Builder(c, CHANNEL);
        } else {
            b = new Notification.Builder(c);
            b.setPriority(Notification.PRIORITY_HIGH);
            b.setDefaults(Notification.DEFAULT_ALL);
        }
        b.setSmallIcon(R.drawable.ic_stat);
        b.setContentTitle(title);
        b.setContentText(body);
        b.setStyle(new Notification.BigTextStyle().bigText(body));
        b.setContentIntent(pi);
        b.setAutoCancel(true);
        b.setCategory(Notification.CATEGORY_REMINDER);
        nm.notify(id.hashCode(), b.build());
    }

    private static int code(String id) {
        return id.hashCode() & 0x7fffffff;
    }

    private static PendingIntent alarmIntent(Context c, String id, String title, String body, int flags) {
        Intent i = new Intent(c, ReminderReceiver.class);
        i.putExtra("id", id);
        i.putExtra("title", title);
        i.putExtra("body", body);
        return PendingIntent.getBroadcast(c, code(id), i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void cancelArmed(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        String armed = prefs(c).getString("armed", "");
        if (am != null && armed.length() > 0) {
            for (String s : armed.split(",")) {
                try {
                    int rc = Integer.parseInt(s);
                    Intent i = new Intent(c, ReminderReceiver.class);
                    PendingIntent pi = PendingIntent.getBroadcast(c, rc, i, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
                    if (pi != null) {
                        am.cancel(pi);
                        pi.cancel();
                    }
                } catch (NumberFormatException e) {
                    // ignore a corrupt code
                }
            }
        }
        prefs(c).edit().putString("armed", "").apply();
    }

    /**
     * Drop past reminders (optionally showing the ones missed in the last 24 h,
     * for example after a restart) and arm the nearest future ones.
     */
    static void reschedule(Context c, boolean showMissed) {
        cancelArmed(c);
        JSONArray in;
        try {
            in = new JSONArray(prefs(c).getString("list", "[]"));
        } catch (JSONException e) {
            return;
        }
        long now = System.currentTimeMillis();
        ArrayList<JSONObject> future = new ArrayList<JSONObject>();
        for (int k = 0; k < in.length(); k++) {
            JSONObject o = in.optJSONObject(k);
            if (o == null) {
                continue;
            }
            String id = o.optString("id", "");
            long t = o.optLong("t", 0L);
            if (id.length() == 0 || t <= 0) {
                continue;
            }
            if (t > now) {
                future.add(o);
            } else if (showMissed && now - t < MISSED_WINDOW_MS) {
                notifyNow(c, id, o.optString("title", "مناسبة"), o.optString("body", ""));
            }
        }
        Collections.sort(future, new Comparator<JSONObject>() {
            @Override
            public int compare(JSONObject a, JSONObject b) {
                long x = a.optLong("t", 0L);
                long y = b.optLong("t", 0L);
                return x < y ? -1 : (x > y ? 1 : 0);
            }
        });
        JSONArray keep = new JSONArray();
        for (JSONObject o : future) {
            keep.put(o);
        }
        prefs(c).edit().putString("list", keep.toString()).apply();

        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return;
        }
        StringBuilder armed = new StringBuilder();
        int n = Math.min(MAX_ALARMS, future.size());
        for (int k = 0; k < n; k++) {
            JSONObject o = future.get(k);
            String id = o.optString("id");
            PendingIntent pi = alarmIntent(c, id, o.optString("title", "مناسبة"), o.optString("body", ""), PendingIntent.FLAG_UPDATE_CURRENT);
            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, o.optLong("t"), pi);
                if (armed.length() > 0) {
                    armed.append(',');
                }
                armed.append(code(id));
            } catch (RuntimeException e) {
                // alarm quota reached; the rest is armed at the next reschedule
                break;
            }
        }
        prefs(c).edit().putString("armed", armed.toString()).apply();
    }
}
