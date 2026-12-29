# Fayyad (فيّاض)

Personal budget app: an Android WebView app (owner edition `app.saveplan.budget`; an SMS-reading build with the same id and key; a friends' edition `app.saveplan.budget.friends`) and an iPhone web edition. `README.md` is the reference: read the newest "What is inside" entry and "Known limits" section before touching a feature, and "Build (no Gradle)", "Files" and "Data model" before changing the build or the data.

**This repository is public, by the owner's own choice (29 Dec 2026).** The owner edition carries the owner's own budget data (in `tools/save-plan-app.html`, the generated `assets/www/index.html`, some tests, and the personal-word list inside `tools/share_check.py`); she was told that anyone can read it and chose to publish it. Add nothing more of that kind: no real message texts, account, card, phone or ID numbers, and no new names of people.

## Never
- Put the signing key in the repository, a zip, a report or a chat. `keystore/saveplan-release.keystore` and `keystore/password.txt` stay out of git (`.gitignore` covers them). The key is not in this repository; a copy was delivered to the owner on 2026-12-03 as `SavePlan-signing-key.zip`, so ask her for it when a signed build is needed. Never print a password or pass one on a command line. Never run `NEW_KEY=1`: an APK signed with another key cannot be installed over her current app, and her data lives only on her phone.
- Change the package ids or the signer (SHA-256 `67656625bf2fe38369b4ff260551cd4d57e9a656ff1cb89748df25fc2ef32104`). Check every built APK with `apksigner verify --print-certs`.
- Lose her data on update. Every release installs over the current app. New fields in `D` default safely and are written only when first used (`D.lf` is the pattern); a missing or damaged value counts as empty.
- Put personal names or words into the friends' edition or the iPhone site. `tools/share_check.py` guards both (`SHARE=1 ./build.sh` and `tools/pwa_patch.py` run it). Keep hard-coded names out of new code.
- Overwrite or delete a file that was already delivered. Each release goes out under new names that contain the version.
- Let an AI key reach page data, an export or a screenshot, or let a bridge method return one. Providers have fixed addresses (`HttpPolicy`, `AiProviders`).
- Copy known games, characters or brand names. Games are original: their own names, shapes, rules and sounds.
- Commit or tag under any name but hers. Every commit carries her own GitHub identity (the author of the first commit: `git log --max-parents=0 --format='%an <%ae>'`); set `git config user.name` and `git config user.email` to it before committing, and add no `Co-authored-by` line.

## Rules for code
- `assets/www/index.html` is generated. Change `tools/save-plan-app.html` or the `rep(old, new)` replacements in `tools/patch_app.py` (each must match exactly once), then run `python3 -I tools/patch_app.py`. It also seals the CSP hash of the one inline script (`tools/csp.py`): no new inline `<script>`, no `eval` or `Function`.
- New files in `assets/www/` are plain ES5: no arrow functions, template literals, `const`/`let`, `class`, spread, `includes`, `startsWith`, `padStart`, `Object.assign`, or function declarations inside blocks. Fonts are bundled and the page makes no network requests of its own.
- Arabic text addresses her in the feminine, following the voice setting `D.gen` (`'f'` or `'m'`). `assets/www/gender.js` is a closed dictionary: `tests/gender.test.js` reads every source file and fails on a feminine form that is neither listed nor in `tests/gender.safe.js`. Controls and short labels are neutral nouns (`tests/neutral-labels.test.js`).
- Respect `prefers-reduced-motion` and `body.nomo`.
- The Android WebView has no DOM storage. The page saves through `window.STO` -> `SPNative.dbGet/dbSet`, all of `D` under the one key `sp26v2`, rewritten on every `save()`. An uninstall wipes the data; the manual export is the only backup.

## Release
1. Change the source, then `python3 -I tools/patch_app.py`.
2. Bump `AndroidManifest.xml` and the `VCODE`/`VNAME` defaults in `build.sh` together, add `tests/fixtures/manifest-<version>.xmltree.txt` and `manifest-<version>-sms.xmltree.txt` (from `aapt2 dump xmltree`), and update the version in `tests/release-gates.test.py`.
3. Build in the order of `release-tools/build_1250_final.sh`: friends' edition (`SHARE=1 ./build.sh`), iPhone site (`python3 -I tools/pwa_patch.py`), plain (`./build.sh`), SMS (`WITH_SMS=1 ./build.sh`). It needs a JDK 11+, the Android build-tools and an API 33 `android.jar` (`ANDROID_JAR`).
4. Test: every `tests/*.test.js` with node, `python3 -I tests/release-gates.test.py`, and the page suites in `uitests/` (see `uitests/README.md`). Run them one after the other and never together with a build; the sandbox has two cores. `uitests/period.ui.test.js` is a known flaky suite (it fails the same way on 1.24.0).
5. Pack with `release-tools/pack_fayyad_1250.py` and `pack_sms_1250.py` (copy them and bump the version). Before the first delivery of a session, write a baseline with `cd /mnt/user-data/outputs && find . -type f -print0 | sort -z | xargs -0 sha256sum > <baseline>`, and check earlier deliveries again afterwards with `release-tools/verify_outputs.py <baseline>`.

## The owner
She writes Gulf Arabic (sometimes on an English keyboard), works on an Android phone and is often in a hurry. Answer in short Gulf Arabic, keep code and configs in English, skip the step-by-step recap and offer at most one next step.
