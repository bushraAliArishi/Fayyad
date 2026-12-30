#!/bin/bash
# runs every node suite in tests/ one after the other (never together with a build) and writes one line per suite
cd /home/claude/fayyad-app/work || exit 1
export PATH=/opt/node22/bin:$PATH ANDROID_JAR=/tmp/dl1/androidjar33.jar
L=/home/claude/fayyad-app/uitests/logs/node-suites-1260.log
: > "$L"
for f in tests/*.test.js; do
  out=$(timeout 280 node "$f" 2>&1); rc=$?
  last=$(echo "$out" | grep -E "passed|failed|checks|ok:" | tail -1 | cut -c1-160)
  echo "$f exit=$rc :: $last" >> "$L"
  if [ $rc -ne 0 ]; then echo "$out" | tail -15 >> "$L"; fi
done
echo "ALL DONE" >> "$L"
