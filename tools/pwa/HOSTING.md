# Fayyad (فيّاض) — iPhone edition @VERSION@

`site/` is a folder of static files: the friends' (empty) edition of the app as a web app that is added to the iPhone Home Screen.
No server, no account, no analytics, no external requests (the fonts are in the folder). Every phone keeps its own data in the browser's storage.

## 1. Host it (any HTTPS static host)

HTTPS is required (service worker and "Add to Home Screen" as a web app). All addresses in the files are relative, so a sub-path such as `/fayyad/` works.

**GitHub Pages (about 3 minutes)**
1. New repository (for example `fayyad`). Upload the *contents* of `site/` to the repository root, so that `index.html` is at the top. Include the hidden file `.nojekyll`.
2. Settings -> Pages -> Build and deployment -> Deploy from a branch -> `main` / `(root)`.
3. After a minute the app is at `https://<user>.github.io/fayyad/`.

**Netlify / Cloudflare Pages**: drag the `site` folder in. `_headers` makes the three files that decide the version (`index.html`, `/`, `sw.js`) bypass the browser cache.

The pages carry `noindex`, so search engines are asked to skip them; anyone with the link can open it, and it contains no one's data.

## 2. On the iPhone

1. Open the address in **Safari** (a link opened inside WhatsApp or another app must be opened in Safari first).
2. Share -> **Add to Home Screen**.
3. Open Fayyad from its new icon.

In a Safari tab (not added) the app shows a screen that explains this and stores nothing: Safari keeps a site's data apart from the Home Screen app and deletes it after 7 days without a visit.
For testing in Safari only, add `#nogate` to the address.

## 3. Updating

Rebuild and replace the files on the host:

```
python3 -I tools/patch_app.py && python3 -I tools/share_patch.py && python3 -I tools/pwa_patch.py   # -> build/pwa/site
```

`sw.js` carries a cache name made of the version and a hash of every file. A phone that opens the app fetches the new `sw.js`, installs the new files in the background (the app shows "فيه تحديث جديد"),
and switches at the next launch (close the app from the app switcher and open it again). Saved data is never touched by an update (localStorage key `sp26v2`).

### Coming from Wafra (1.9.0 or earlier)

The app was called Wafra (وفرة) until 1.9.0. How the data is stored did not change.

- **Same address (recommended).** Upload the new `site/` over the old files at the same address. The phones keep their data and their current icon; the app says "فيه تحديث جديد", switches at the next launch, and from then on its name inside is Fayyad. The new `sw.js` also deletes the old `wafra-pwa-…` cache.
- **The icon already on the Home Screen keeps its old name and picture.** iOS fixes both when the icon is added. To get the new ones: in Settings save a copy of the data, delete the old icon, add the app again from Safari, and restore the copy. Deleting the icon deletes the app's data, so take the copy first.
- **A new address** (for example a repository called `fayyad`) is a different place for the browser, so it starts empty: restore a saved copy there.

## 4. What is different from the Android app

| | Android app | iPhone edition |
|---|---|---|
| Budget, fixed items, installments, goals, analysis, the companion, gender setting, welcome | yes | yes |
| Works offline | yes | yes (service worker) |
| Backup / restore (Settings) | file picker | iOS share sheet (Save to Files), file picker |
| Reminders and the occasions tab | yes | no (a web app on iOS cannot show a reminder while it is closed); the tab is hidden |
| Live gold and silver prices | yes | no; the header button is hidden |
| Assistant | yes (own key) | no |
| Reading bank messages | owner's build only | no; the paste box in Settings stays |

## 5. Check on a real iPhone once (about 5 minutes)

This edition was tested in desktop Chromium acting as an iPhone (WebKit is not available in the build environment). These need a real device:

1. Open the address in Safari: the "add to Home Screen" screen shows. Add it, open it from the icon: the welcome opens.
2. Status bar: the time and battery are readable in light and dark mode; nothing is hidden under the notch or the home bar.
3. Add an expense, close the app from the app switcher, open it again: the data is there.
4. Airplane mode, open the app: it opens.
5. Settings -> save a copy: the share sheet opens and the file can be saved to Files. Restore it from Settings. (If the share sheet does not open, the page says so and tries nothing else: inside the Home Screen app a download link would open the file over the app with no way back, which is a known iOS problem. Tell me if you ever see that message.)
6. Tap a field: the page does not zoom, and the keyboard does not hide the field or the buttons.
7. Long-press a row on the month page: the multi-select starts without a text-selection menu.

## 6. Limits

- Use iOS 16.4 or newer (the page uses CSS and JavaScript that Safari has had since 15.4, and 16.4 is where web apps on the Home Screen became reliable).
- iOS may remove a web app's storage if the phone runs very low on space, or if the icon is deleted. Take a copy from Settings now and then.
- Safari and the Home Screen app do not share data: what was typed inside a Safari tab (only possible with `#nogate`) is not in the icon's app.
- Two phones do not sync. There is no account.

## 7. Security of the hosted copy

What is already in the files: the page carries its own content security policy (a `<meta>` tag): only its own scripts run, nothing is loaded from or sent to the web, and there are no frames or forms. There is no account, no key and no personal data in `site/`.

What the host has to do:

- **HTTPS only.** GitHub Pages: Settings -> Pages -> tick **Enforce HTTPS**. Netlify and Cloudflare Pages serve over HTTPS only.
- **Headers.** `_headers` (read by Netlify and Cloudflare Pages) sends `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` with `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, a `Permissions-Policy` that turns off camera, microphone, location and similar, and the cross-origin policies. **GitHub Pages cannot send custom headers**, so there the page's own policy is what protects it, and another site could show the app inside a frame (clickjacking). The data stays in the visitor's own browser and the app has no account to act on, so the risk is small; use Netlify or Cloudflare Pages if you want the headers too.
- **Check the folder before it goes up:** `python3 -I tools/secret_scan.py build/pwa/site --public build/pwa/site`. It refuses hidden files and folders (except `.nojekyll` and `.well-known`), source maps, notes, key files and any file type a static page does not need, and it looks for keys inside the files.
- The repository can be public because it holds no data. Do not put the Android APKs, the signing key or anyone's backup file in the same repository.
