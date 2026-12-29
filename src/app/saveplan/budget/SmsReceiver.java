package app.saveplan.budget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Telephony;
import android.telephony.SmsMessage;

/**
 * SMS edition only (1.20.0): a text message reached the phone. It is not exported to apps: only the system may send it (BROADCAST_SMS in the manifest).
 *
 * It reads the SENDER of the message and nothing else (never the text). When the sender is one she follows it asks the page, if the page is alive, to read the inbox right now;
 * the page does everything else (what the message is, her links, the switch). When the app is not on the screen it also shows one quiet notice; the page replaces that
 * notice with what it did. When the page is not alive nothing is written anywhere: the next time the app opens it reads the inbox as it always did.
 */
public final class SmsReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        try {
            if (c == null || i == null || !Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(i.getAction())) {
                return;
            }
            SharedPreferences p = c.getSharedPreferences(Bridge.SMS_PREFS, Context.MODE_PRIVATE);
            if (!p.getBoolean("live", true)) {
                return;
            }
            SmsMessage[] ms = Telephony.Sms.Intents.getMessagesFromIntent(i);
            if (ms == null || ms.length == 0 || ms[0] == null) {
                return;
            }
            String from = ms[0].getOriginatingAddress();
            if (!SmsWatch.wanted(from, p.getString("mode", "all"), p.getString("senders", ""), p.getString("skip", ""))) {
                return;
            }
            MainActivity page = MainActivity.live();
            if (page != null) {
                page.runJs("window.__smsArrived&&window.__smsArrived()");
            }
            if ((page == null || !MainActivity.inFront()) && SmsWatch.known(from, p.getString("known", ""))) {
                SmsNote.post(c, "رسالة جديدة من البنك", "تنتظر التسجيل في فيّاض");
            }
        } catch (RuntimeException e) {
            // a text message must never be able to crash the app
        }
    }
}
