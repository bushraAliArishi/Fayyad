package app.saveplan.budget;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * The one quiet notice about bank messages (1.20.0): «a message arrived» while the app is closed, replaced by the page with what it did once it has read it.
 * The text never holds an amount or a name, so the lock screen shows nothing private. Tapping it opens the app, which reads the inbox by itself.
 */
final class SmsNote {
    static final String CHANNEL = "bank_sms_v1";
    private static final int ID = 7301;

    private SmsNote() {
    }

    static void post(Context c, String title, String body) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {
                return;
            }
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "رسائل البنك", NotificationManager.IMPORTANCE_LOW);
                ch.setDescription("إشعار هادي لما توصل رسالة من البنك");
                nm.createNotificationChannel(ch);
            }
            Intent open = new Intent(c, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(c, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) {
                b = new Notification.Builder(c, CHANNEL);
            } else {
                b = new Notification.Builder(c);
                b.setPriority(Notification.PRIORITY_LOW);
            }
            b.setSmallIcon(R.drawable.ic_stat);
            b.setContentTitle(title);
            b.setContentText(body);
            b.setStyle(new Notification.BigTextStyle().bigText(body));
            b.setContentIntent(pi);
            b.setAutoCancel(true);
            b.setOnlyAlertOnce(true);
            b.setVisibility(Notification.VISIBILITY_PRIVATE);
            nm.notify(ID, b.build());
        } catch (RuntimeException e) {
            // a notice is never worth a crash (no permission to show it, a closed system service)
        }
    }
}
