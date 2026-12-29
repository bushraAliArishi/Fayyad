# خطة الصرف — Save Plan (Android)

Personal budget app. The database lives only on the phone.
Package `app.saveplan.budget` · v1.3.1 (versionCode 5) · Android 7.0+ (API 24+).

**This build contains the owner's own budget data** (the sheet, items for 2026, the 2024/2025 archive). Do not share the APK or the source zip.
On first launch the database is filled with the sheet data; after that it is whatever is saved on the phone.

## What is inside
- **WebView shell** (plain Android `Activity`, no libraries) that loads `assets/www/index.html`.
- **Local database**: SQLite table `kv(k, v, ts)` behind the `SPNative` JS bridge. No server, no account, no sync.
  `allowBackup=false`, no cleartext traffic. Permissions: INTERNET (holiday calendars only), RECEIVE_BOOT_COMPLETED, POST_NOTIFICATIONS (+ READ_SMS in the `WITH_SMS=1` build only, see below). Use the in-app export button for backups.
- **Closed months**: a month is closed once its pay period has passed (today it is every month before the current one).
  In a closed month nothing can be edited or deleted (a 🔒 shows on its chip and a banner on the page); it is still possible to
  **add** a new entry, which is saved as paid. The current month (December 2026 = pay block 11, paid 26 Nov) and later months stay fully editable.
  **Installments (v1.3.2)**: the "starts from" month of a new installment is open to every month of the year (passed ones are marked 🔒). The installments that fall in a closed month are saved as *paid* (a closed month can't be ticked afterwards); the rest start unpaid. Pick another year with the year switch first.
  **Donations and gifts (v1.4.1)**: two more groups in `GR` (`give` التبرعات 🤲, `gift` الهدايا والإهداءات 🎁, before `other`): they show as their own sections on the month page and are offered in every group picker; bank-message merchants like Ehsan / charity / gift shops are guessed into them (`SMS_GROUPS`).
  **Weekly expenses (v1.4.0, `assets/www/tools.js`)**: a card on the Fixed page. A rule (name, weekly amount, weekday, start date, type, group) writes one dated entry per week into the pay period the date falls in (entry = normal extra, tagged `q[12]` = rule id and `q[13]` = date). Entries are written ahead to the end of the last year the app has (`rule.hw` is the last date written, so a week deleted by hand is never re-created). Weeks in closed months are saved as paid. The card lists, per month up to the current one, how many weeks, what was paid and the total paid. A rule can replace a monthly item (stops it from the current month on). Editing changes the open, unpaid weeks (a new weekday applies from tomorrow); deleting removes the open unpaid weeks and keeps closed and paid ones.
  **Clean the month (v1.4.0)**: on the current month page a button deletes every ordinary entry: items that are not fixed / not group `inst` (through `fxDelItem`: gone from this month on, closed months keep their figures) and one-off entries of the month. Fixed items, installments and weekly entries stay. Two taps (the second shows the list and how many are paid).
  A month closes by itself when the next pay period starts. Deleting an item that has amounts in closed months *retires* it:
  closed months keep their figures, and it is removed from the current month on.
  Wiping closed months is only possible with "مسح كل البيانات" / "إرجاع بيانات الشييت" (two taps each) in settings, or by uninstalling.
- **Promote to fixed**: inside an item's edit sheet, the button "حوّليه لثابت شهري" turns an ordinary item into a monthly fixed item
  from the current month on. Months already marked paid stay as they are. The Fixed page starts empty.
- **Restore sheet data**: settings → "إرجاع بيانات الشييت (يستبدل كل شي)" reloads the original sheet data; "مسح كل البيانات" starts from an empty database.
- **Two builds (v1.3.1)**: Google Play Protect automatically blocks installing an APK from a browser, messaging app or file manager when it declares
  `READ_SMS` / `RECEIVE_SMS` / notification-listener / accessibility ("App blocked to protect your device", no override button).
  So the default build **omits `READ_SMS`** (`./build.sh` -> `build/SavePlan.apk`) and installs from a file; `WITH_SMS=1 ./build.sh` -> `build/SavePlan-SMS.apk`
  keeps it (reads the inbox itself) and is meant for `adb install -r` from a computer. adb is not one of the sources Google lists; that is untested on the owner's phone.
  Without the permission `Bridge.smsStatus()` returns `unavailable` and Settings explains the two ways in: **share** (long-press a message in the Messages app -> Share -> the app, or
  select text -> ⋮ -> the app; `ACTION_SEND` and `ACTION_PROCESS_TEXT` filters, `launchMode=singleTask`, `Bridge.takeShared()`) or **paste** into the Settings box.
  A shared or pasted message has no sender time, so the review sheet shows a date field (default: now, or the date written in the text) to move it to an earlier period.
- **Bank messages (v1.2.0, extended in v1.3.0)**: the app can read bank SMS (permission `READ_SMS` in the `WITH_SMS` build, asked from Settings only) and turn each money message
  into a *suggestion*. Nothing reaches a month until she confirms it. Details:
  - **Which senders (v1.3.0)**: by default *every* sender whose name contains letters (banks, Tamara, Tabby, delivery apps...) is read and only messages that parse as money transactions are kept;
    senders that are plain phone numbers are never read (`Bridge.readSms`). Settings can switch to "hand-pick" (the v1.2.0 picker). In the review sheet,
    "وقّفي متابعة «sender»" leaves a sender out (`D.sms.skip`); Settings lists the left-out ones with a button to bring them back.
    Data saved by v1.2.0 is migrated once to "all banks" and its range is re-read (already handled messages are skipped by hash).
  - `assets/www/sms.js` parses Arabic/English messages: purchase, ATM, bill (SADAD), transfer out/in, salary, refund; skips OTP, declined, promos, balances/limits/fees.
  - **Dates and earlier months (v1.3.0)**: a date maps to a pay period like `curBlock()` (day 26 or later belongs to that month's period). The received time of the SMS is used, not the date in the text.
    The first scan starts at the range chosen in Settings (this period, 30/90 days, 6 months, from the start of the year, or the whole inbox up to 3000 messages); changing it scans at once.
    Messages dated in a year the app does not have are dropped and counted. The message date is written in the note of every entry it creates.
  - Review sheet, one suggestion at a time: add as a new paid expense (type and group are guessed from the merchant and remembered per merchant),
    or tick an existing unpaid item (suggested when the amount matches), or an installment payment, or ignore. Incoming money can become extra income for the period.
  - **Installments linked to a sender (v1.3.0)**: a plan has optional `sn` (sender) and `kw` (words, `|` or comma separated, any one). Both filled = both must match; one filled = that one.
    Tabby and Tamara plans match by their own names when nothing is written. A matching message marks that plan's unpaid payment paid (actual amount; the message date is added to its note).
    It looks in the message's period first, then the previous and next period, **open periods only**.
  - **Warnings**: the same amount already paid in that period (her sheet may hold the purchase), and the same amount from two different senders within 30 minutes (bank + merchant app).
  - **Add all at once (v1.3.0)**: a preview per month (count and total, closed months marked) comes first. Duplicates-looking, foreign-currency and incoming items stay in the list for manual review.
    With closed months included, a second tap confirms. Bulk adding does not teach the merchant memory.
  - Closed months: a purchase that falls in one can only be added as a new paid entry (never linked to an item or plan payment, never extra income) and cannot be deleted afterwards, like everything else there.
  - Dedupe by a hash of sender+time+text; only the amount, merchant, card digits, date and a 240-character copy are kept until handled.
  - Settings has a paste box that runs the same parser (a tester and a manual add). Blank line between messages.
  - Android 13+: an APK installed outside the Play Store may get the SMS permission greyed out until *App info -> ⋮ -> Allow restricted settings*; Settings shows these steps while the permission is missing.
  - Parser unit tests: `node tests/sms.test.js`. The sample messages are modelled on public examples, not verified copies of every bank's real text.
- **Months and years**: the current year, and next year from October, are created automatically.
- **Salary history**: every salary change has an "effective from" month. Earlier months keep the old figure.
- **Fixed page (الثوابت)**: mandatory monthly items (rent, bills...) are added to every month by themselves.
  A price change starts from the month you choose. Months you edited by hand are left alone.
- **Regular items**: carry forward to later months automatically (this month only / from this month on / stop).
- **Events tab**: calendar grid (Sunday first, Gregorian + Hijri), alerts 30 days before by default (per event).
  Built-in (22): Hijri new year, Ashura, Mawlid, Isra and Mi'raj, Ramadan, Laylat al-Qadr, both Eids, Arafah, the months of
  Rajab / Shaban / Ramadan / Muharram and the first ten of Dhul Hijjah, Founding Day, Flag Day, National Day,
  White Friday, Cyber Monday, 11.11, Riyadh International Book Fair, Riyadh Season.
  Your own events (birthdays...) repeat weekly, monthly or yearly. Any event can feed a savings plan.
- **Online update**: Hijri-based dates are refreshed from Google's public holiday calendars (Saudi + Muslim) when the
  phone is online. Until then they show as "متوقع" (expected). Manual dates always win.
- **Reminders**: scheduled with `AlarmManager`, re-armed after reboot and after app update.

## Build (no Gradle)
Needs: JDK 11+, Android build-tools (`aapt2`, `zipalign`, `apksigner`, `dalvik-exchange`), `android.jar` for API 33.
```
python3 tools/patch_app.py        # regenerates assets/www/index.html from tools/save-plan-app.html
ANDROID_JAR=/path/to/android.jar ./build.sh   # -> build/SavePlan.apk (signed, no READ_SMS)
WITH_SMS=1 ANDROID_JAR=/path/to/android.jar ./build.sh   # -> build/SavePlan-SMS.apk (with READ_SMS)
```
Defaults: `VCODE=8`, `VNAME=1.4.1` (override with env vars).
`build.sh` creates `keystore/saveplan-release.keystore` if it is missing. To update an installed app you must sign with the
**same key**; keep the keystore and `password.txt` somewhere safe.

## Files
- `src/app/saveplan/budget/` — `MainActivity`, `Bridge` (JS interface, incl. `smsStatus/requestSms/readSms/openAppInfo`), `Db`, `Reminders`, `ReminderReceiver`, `BootReceiver`
- `assets/www/` — `index.html` (generated), `events.js`, `fixed.js`, `sms.js`, `native.js`, bundled fonts
- `tools/` — `patch_app.py` (web app -> Android page), `save-plan-app.html` (web app source), `make_icons.py`

## Data model (JSON saved under key `sp26v2`)
`D.yrs[year] = { items[], m[1..12]{ v{id:[amount,paid,via]}, x[], sal, inc, au{id:1} }, s }`,
`D.fxs = [{f, a}]` salary history, `D.fxt = {id: [{f, a|null}]}` price history per fixed item
(`f` = year*12 + month - 1). Events live under `D.ev`.

Closed-month rule in code: `fxLocked(y,b) = fxK(y,b) < fxNow()`; retired items carry `it.rt` (month key from which they are gone);
the first-run state is `herState()` in the generated page (`tools/patch_app.py`), the empty one is `freshState()`.

## Upgrading
v1.1.0 ... v1.4.0 -> v1.4.1 keeps all data (the two v1.4.1 builds share versionCode 8, so `adb install -r` of the SMS build over the plain one works) (same signing key, same database). Installing over v1.0.0 (empty database) keeps that old database;
use settings → "إرجاع بيانات الشييت", or uninstall first (that deletes the data).
