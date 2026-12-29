#!/bin/bash
# the build chain for 1.25.0 in the order that matters; stops at the first failure
cd /home/claude/fayyad-app/work || exit 1
export ANDROID_JAR=/tmp/dl1/androidjar33.jar PATH=/opt/node22/bin:$PATH
L=/home/claude/fayyad-app/uitests/logs/final-1250-build.log
: > "$L"
step() { echo "=== $*" >> "$L"; "$@" >> "$L" 2>&1; rc=$?; echo "--- exit $rc" >> "$L"; if [ $rc -ne 0 ]; then echo "BUILD FAILED at: $*" >> "$L"; exit $rc; fi; }
step python3 -I tools/patch_app.py
step env SHARE=1 ./build.sh
step python3 -I tools/pwa_patch.py
step ./build.sh
step env WITH_SMS=1 ./build.sh
echo "BUILD DONE" >> "$L"
