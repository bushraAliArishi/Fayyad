package app.saveplan.budget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String id = i.getStringExtra("id");
        if (id != null) {
            String title = i.getStringExtra("title");
            String body = i.getStringExtra("body");
            Reminders.notifyNow(c, id, title == null ? "مناسبة" : title, body == null ? "" : body);
        }
        // Posts any other reminder that is already due, drops the past ones, arms the next batch.
        Reminders.reschedule(c, true);
    }
}
