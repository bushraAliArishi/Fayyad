#!/bin/bash
# runs the given page suites one after the other (never two browsers at once); one log per suite, one summary line each
# usage: run_ui_chain.sh <summary-file> <suite> [<suite> ...]    (suite = file name without .ui.test.js)
SUM="$1"; shift
export NODE_PATH=/home/claude/.npm-global/lib/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers
cd /home/claude/fayyad-app/uitests || exit 2
: > "$SUM"
for s in "$@"; do
  f="$s.ui.test.js"; [ "$s" = "ui" ] && f="ui.test.js"
  log="/home/claude/scratch/ui-$s.log"
  t0=$(date +%s)
  timeout 900 /opt/node22/bin/node "$f" > "$log" 2>&1
  rc=$?
  t1=$(date +%s)
  last=$(grep -E "passed|failed" "$log" | tail -n 1 | cut -c1-160)
  echo "$s rc=$rc $((t1-t0))s :: $last" >> "$SUM"
done
echo "CHAIN DONE" >> "$SUM"
