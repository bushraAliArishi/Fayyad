#!/usr/bin/env bash
# Builds a signed SavePlan.apk without Gradle: aapt2 -> javac -> dex -> zipalign -> apksigner.
#   ./build.sh                 -> build/SavePlan.apk      WITHOUT the READ_SMS permission (installs from a file even when Play Protect
#                                                         blocks sideloaded apps that read SMS; bank messages come in by paste / share)
#   WITH_SMS=1 ./build.sh      -> build/SavePlan-SMS.apk  with READ_SMS (reads the inbox itself; Play Protect blocks installing it from a file)
# Needs: aapt2, javac (JDK 11+), dalvik-exchange, zipalign, apksigner, keytool, zip, and an android.jar (API 33).
set -euo pipefail
cd "$(dirname "$0")"

ANDROID_JAR="${ANDROID_JAR:-/tmp/dl1/androidjar33.jar}"
KS="${KS:-keystore/saveplan-release.keystore}"
KS_PASS_FILE="${KS_PASS_FILE:-keystore/password.txt}"
WITH_SMS="${WITH_SMS:-0}"
if [ "$WITH_SMS" = "1" ]; then OUT="${OUT:-build/SavePlan-SMS.apk}"; else OUT="${OUT:-build/SavePlan.apk}"; fi
VCODE="${VCODE:-13}"
VNAME="${VNAME:-1.8.0}"

[ -f "$ANDROID_JAR" ] || { echo "android.jar not found: $ANDROID_JAR" >&2; exit 1; }

rm -rf build/res.zip build/gen build/classes build/dex build/base.apk build/unaligned.apk build/aligned.apk
mkdir -p build/gen build/classes build/dex keystore
MANIFEST=AndroidManifest.xml
if [ "$WITH_SMS" != "1" ]; then
  grep -v 'android.permission.READ_SMS' AndroidManifest.xml > build/AndroidManifest.nosms.xml
  MANIFEST=build/AndroidManifest.nosms.xml
fi

echo "1/6 resources"
aapt2 compile --dir res -o build/res.zip
aapt2 link -o build/base.apk -I "$ANDROID_JAR" \
  --manifest "$MANIFEST" --java build/gen -A assets \
  --min-sdk-version 24 --target-sdk-version 33 \
  --version-code "$VCODE" --version-name "$VNAME" \
  --rename-manifest-package app.saveplan.budget \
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
  head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20 > "$KS_PASS_FILE"
  keytool -genkeypair -keystore "$KS" -storepass "$(cat "$KS_PASS_FILE")" -keypass "$(cat "$KS_PASS_FILE")" \
    -alias saveplan -keyalg RSA -keysize 3072 -validity 36500 \
    -dname "CN=SavePlan, O=Personal, C=SA" >/dev/null 2>&1
  echo "created a new signing key: $KS (password in $KS_PASS_FILE) - keep both"
fi
PASS="$(cat "$KS_PASS_FILE")"
apksigner sign --ks "$KS" --ks-pass "pass:$PASS" --key-pass "pass:$PASS" --ks-key-alias saveplan \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out "$OUT" build/aligned.apk
apksigner verify --verbose "$OUT" | head -8
ls -l "$OUT"
