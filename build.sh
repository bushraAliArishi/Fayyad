#!/usr/bin/env bash
# Builds a signed Fayyad.apk without Gradle: aapt2 -> javac -> dex -> zipalign -> apksigner.
#   ./build.sh                 -> build/Fayyad.apk        WITHOUT the READ_SMS permission (installs from a file even when Play Protect
#                                                         blocks sideloaded apps that read SMS; bank messages come in by paste / share)
#   WITH_SMS=1 ./build.sh      -> build/Fayyad-SMS.apk    with READ_SMS (reads the inbox itself; Play Protect blocks installing it from a file)
#   SHARE=1 ./build.sh         -> build/Fayyad-Friends.apk the friends' edition: the same app, EMPTY of the owner's data, with a welcome that asks
#                                                         for the way of speaking, the salary and the pay day. It is a separate app (its own
#                                                         application id app.saveplan.budget.friends), so it can sit on the same phone as the
#                                                         owner's app and cannot reach its data. Never reads SMS. The build stops, and the file
#                                                         is deleted, if anything of the owner's is found in it (tools/share_check.py).
#                                                         Run `python3 -I tools/patch_app.py` first, as for the owner's app.
# Needs: aapt2, javac (JDK 11+), dalvik-exchange, zipalign, apksigner, keytool, zip, and an android.jar (API 33).
set -euo pipefail
cd "$(dirname "$0")"

ANDROID_JAR="${ANDROID_JAR:-/tmp/dl1/androidjar33.jar}"
KS="${KS:-keystore/saveplan-release.keystore}"
KS_PASS_FILE="${KS_PASS_FILE:-keystore/password.txt}"
WITH_SMS="${WITH_SMS:-0}"
SHARE="${SHARE:-0}"
APP_ID="app.saveplan.budget"
ASSETS="assets"
EXTRA_LINK=""
if [ "$SHARE" = "1" ]; then
  [ "$WITH_SMS" != "1" ] || { echo "the friends' edition never reads SMS: do not combine SHARE=1 with WITH_SMS=1" >&2; exit 1; }
  OUT="${OUT:-build/Fayyad-Friends.apk}"
  APP_ID="app.saveplan.budget.friends"
  ASSETS="build/share/assets"
  EXTRA_LINK="--custom-package app.saveplan.budget"   # R.java stays in the original package, so the Java code is the same in both apps
elif [ "$WITH_SMS" = "1" ]; then OUT="${OUT:-build/Fayyad-SMS.apk}"; else OUT="${OUT:-build/Fayyad.apk}"; fi
VCODE="${VCODE:-32}"
VNAME="${VNAME:-1.20.0}"

[ -f "$ANDROID_JAR" ] || { echo "android.jar not found: $ANDROID_JAR" >&2; exit 1; }

rm -rf build/res.zip build/gen build/classes build/dex build/base.apk build/unaligned.apk build/aligned.apk
mkdir -p build/gen build/classes build/dex keystore
MANIFEST=AndroidManifest.xml
if [ "$SHARE" = "1" ]; then
  [ -f assets/www/index.html ] || { echo "assets/www/index.html is missing: run python3 -I tools/patch_app.py first" >&2; exit 1; }
  echo "0/6 the friends' assets (the owner's page with her data taken out)"
  python3 -I tools/share_patch.py
fi
if [ "$WITH_SMS" != "1" ]; then
  sed -e '/<!--SMS-ONLY-->/,/<!--\/SMS-ONLY-->/d' AndroidManifest.xml | grep -v -e 'android.permission.READ_SMS' -e 'android.permission.RECEIVE_SMS' > build/AndroidManifest.nosms.xml
  MANIFEST=build/AndroidManifest.nosms.xml
fi

# gate 1: the page that goes into the app must carry its content security policy, sealed and unchanged since it was generated
python3 -I tools/csp.py check "$ASSETS/www/index.html" app

echo "1/6 resources"
aapt2 compile --dir res -o build/res.zip
aapt2 link -o build/base.apk -I "$ANDROID_JAR" \
  --manifest "$MANIFEST" --java build/gen -A "$ASSETS" \
  --min-sdk-version 24 --target-sdk-version 33 \
  --version-code "$VCODE" --version-name "$VNAME" \
  --rename-manifest-package "$APP_ID" $EXTRA_LINK \
  build/res.zip

echo "2/6 compile java"
javac --release 8 -Xlint:all -Xlint:-options -encoding UTF-8 -cp "$ANDROID_JAR" -d build/classes \
  $(find src build/gen -name '*.java')

echo "3/6 dex"
dalvik-exchange --dex --min-sdk-version=24 --output=build/dex/classes.dex build/classes

echo "4/6 package"
cp build/base.apk build/unaligned.apk
( cd build/dex && zip -q -j ../unaligned.apk classes.dex )

echo "5/6 align"
zipalign -f -p 4 build/unaligned.apk build/aligned.apk

echo "6/6 sign"
if [ ! -f "$KS" ]; then
  # a new key would make every new build refuse to install over the old app, so it is created only on purpose
  [ "${NEW_KEY:-0}" = "1" ] || { echo "STOP: the signing key $KS is missing. Restore it (a new key cannot update the installed app), or run with NEW_KEY=1 on purpose." >&2; exit 1; }
  ( umask 077; head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20 > "$KS_PASS_FILE" )
  # the password is read from the file, never put on the command line (where any process on the machine can see it)
  keytool -genkeypair -keystore "$KS" -storepass:file "$KS_PASS_FILE" -keypass:file "$KS_PASS_FILE" \
    -alias saveplan -keyalg RSA -keysize 3072 -validity 36500 \
    -dname "CN=SavePlan, O=Personal, C=SA" >/dev/null 2>&1
  echo "created a new signing key: $KS (password in $KS_PASS_FILE) - keep both"
fi
# the signing key and its password: readable by the owner of the folder only
chmod 700 "$(dirname "$KS")" 2>/dev/null || true
chmod 600 "$KS" "$KS_PASS_FILE"
# the key has the same password as the keystore (keytool above sets both from the one file), so apksigner is given it once: it reads one line of a
# password file for every time the file is named, and a second reading of this one-line file would fail with "end of file reached"
apksigner sign --ks "$KS" --ks-pass "file:$KS_PASS_FILE" --ks-key-alias saveplan \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out "$OUT" build/aligned.apk
apksigner verify --verbose "$OUT" | head -8
# gate 2: the manifest of the signed file says what the release promises (permissions, exported parts, no debugging, no backups, no clear text)
SMS_FLAG=""; [ "$WITH_SMS" = "1" ] && SMS_FLAG="--sms"
if ! python3 -I tools/apk_audit.py "$OUT" --package "$APP_ID" --version-code "$VCODE" --version-name "$VNAME" $SMS_FLAG; then
  rm -f "$OUT"; echo "STOP: the manifest does not match the release rules; the file was deleted" >&2; exit 1
fi
# gate 3: no key, token or key file inside the signed file
if ! python3 -I tools/secret_scan.py "$OUT"; then rm -f "$OUT"; echo "STOP: a secret was found inside the app; the file was deleted" >&2; exit 1; fi
if [ "$SHARE" = "1" ]; then
  # gate 4 (friends' edition only): read the signed file itself (the page, the scripts, the dex, the resources) for anything of the owner's
  if ! python3 -I tools/share_check.py "$OUT"; then rm -f "$OUT"; echo "STOP: the friends' app held something personal; it was deleted" >&2; exit 1; fi
fi
ls -l "$OUT"
