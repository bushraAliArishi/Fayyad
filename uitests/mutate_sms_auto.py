#!/usr/bin/env python3
"""Deliberate breakages of the "add the clear purchases by itself" switch (the rule, the page code around it and the undo list): each one must make a test fail.

Each breakage is made in a scratch copy of assets/www (see mutlib.py), then
  1. tests/sms-auto.test.js (the rule, pure) is run against the broken copy, and only if that still passes
  2. uitests/sms-auto.ui.test.js (the whole flow in the real page) is run against the broken copy.
A breakage that survives both is reported ALIVE and the script exits 1. The breakages of the links (1.16.0) are in mutate_sms_links.py.

    python3 -I uitests/mutate_sms_auto.py            all breakages
    python3 -I uitests/mutate_sms_auto.py 3 7        only these numbers
    python3 -I uitests/mutate_sms_auto.py --check    only prove that every piece to break is found exactly once
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mutlib  # noqa: E402

S = 'sms.js'
H = 'index.html'

# the purchase rule, from its first line to the line that tells a purchase from other messages (the link rule has the same first lines: this keeps each breakage unique)
RULE = ("function smsAutoWhy(p, ctx) {\n  if (!ctx || !ctx.on) return 'off';\n  if (p.chk) return 'seen';\n  if (p.noauto) return 'undone';\n"
        "  if (typeof p.src !== 'string' || !p.src) return 'pasted';\n"
        "  if (!smsNum(ctx.from) || !(ctx.from > 0) || !smsNum(p.ts) || p.ts < ctx.from) return 'old';\n"
        "  if (p.kind !== 'out' || p.sub !== 'purchase') return 'kind';\n")


def rule(old, new):
    assert RULE.count(old) == 1, old
    return [(RULE, RULE.replace(old, new))]


# (what is broken, file, [(exact text, replacement)])
MUTANTS = [
    # ---- the rule ----
    ('a message already looked at is looked at again', S, rule("  if (p.chk) return 'seen';\n", "")),
    ('a message she took back is added again', S, rule("  if (p.noauto) return 'undone';\n", "")),
    ('pasted text is added', S, rule("  if (typeof p.src !== 'string' || !p.src) return 'pasted';\n", "")),
    ('a message one millisecond older is added', S, rule("|| p.ts < ctx.from) return 'old';", "|| p.ts < ctx.from - 1) return 'old';")),
    ('a message at the very moment is not added', S, rule("|| p.ts < ctx.from) return 'old';", "|| p.ts <= ctx.from) return 'old';")),
    ('no switch-on time needed', S, rule("if (!smsNum(ctx.from) || !(ctx.from > 0) || !smsNum(p.ts) ||", "if (!smsNum(p.ts) ||")),
    ('ATM and bills are added', S, [("if (p.kind !== 'out' || p.sub !== 'purchase') return 'kind';", "if (p.kind !== 'out') return 'kind';")]),
    ('any currency is added', S, [("  if (p.cur !== 'SAR') return 'cur';\n  if (!smsNum(p.amt) || !(p.amt > 0) || p.amt > SMS_AUTO_MAX) return 'amt';\n  if (typeof p.mer", "  if (!smsNum(p.amt) || !(p.amt > 0) || p.amt > SMS_AUTO_MAX) return 'amt';\n  if (typeof p.mer")]),
    ('exactly 3000 waits', S, [("p.amt > SMS_AUTO_MAX) return 'amt';\n  if (typeof p.mer", "p.amt >= SMS_AUTO_MAX) return 'amt';\n  if (typeof p.mer")]),
    ('the limit is 30000', S, [("var SMS_AUTO_MAX = 3000;", "var SMS_AUTO_MAX = 30000;")]),
    ('an amount stored as text is added', S, [("  if (!smsNum(p.amt) || !(p.amt > 0) || p.amt > SMS_AUTO_MAX) return 'amt';\n  if (typeof p.mer", "  if (!(p.amt > 0) || p.amt > SMS_AUTO_MAX) return 'amt';\n  if (typeof p.mer")]),
    ('a one-letter merchant is added', S, [("p.mer.trim().length < 2) return 'mer';", "p.mer.trim().length < 1) return 'mer';")]),
    ('no merchant needed', S, [("  if (typeof p.mer !== 'string' || p.mer.trim().length < 2) return 'mer';\n", "")]),
    ('the same purchase from two senders is added', S, [("  if (p.dp) return 'dp';\n  if (!ctx.year) return 'noyr';\n", "  if (!ctx.year) return 'noyr';\n")]),
    ('a year the app does not have is added', S, [("  if (!ctx.year) return 'noyr';\n", "")]),
    ('closed months are not held (rule)', S, [("  if (ctx.locked) return 'lock';\n", "")]),
    ('duplicates are not held (rule)', S, [("  if (ctx.dup) return 'dup';\n", "")]),
    ('installments are not held (rule)', S, [("  if (ctx.plan) return 'plan';\n", "")]),
    ('item matches are not held (rule)', S, [("  if (ctx.link) return 'link';\n", "")]),
    ('the batch limit is ignored (rule)', S, [("  if (ctx.full) return 'batch';\n  return '';\n}\nfunction smsNum", "  return '';\n}\nfunction smsNum")]),
    ('the batch limit is 200', S, [("var SMS_AUTO_BATCH = 20;", "var SMS_AUTO_BATCH = 200;")]),
    ('the list keeps 600', S, [("var SMS_AUTO_KEEP = 60;", "var SMS_AUTO_KEEP = 600;")]),
    ('a saved entry of the wrong direction is kept', S, [("  if (SMS_ALOG_T[t] ? kd !== SMS_ALOG_T[t] : (kd !== 'out' && kd !== 'in' && kd !== 'own')) return false;\n", "")]),
    ('the word after 11 is wrong', S, [("n === 1 || n >= 11 ? 'عملية'", "n === 1 || n >= 12 ? 'عملية'")]),
    # ---- the page ----
    ('switch off still adds', S, [("if (!s.auto || !(s.autoFrom > 0)) return res;", "if (!(s.autoFrom > 0)) return res;")]),
    ('a message is not marked when looked at', S, [("    why = smsAutoWhy(p, ctx);\n    p.chk = 1;\n", "    why = smsAutoWhy(p, ctx);\n")]),
    ('no limit per look', S, [("ctx.full = added.length >= SMS_AUTO_BATCH;", "ctx.full = false;")]),
    ('an addition teaches the app a category', S, [("o = { v: 'new', auto: true, learn: false, amt: p.amt,", "o = { v: 'new', auto: true, learn: true, amt: p.amt,")]),
    ('duplicates are not looked for', S, [("ctx.dup = !!smsDupOf(p, b, Y);", "ctx.dup = false;")]),
    ('installments are not looked for', S, [("ctx.plan = (D.plans || []).some(function (pl) { return smsPlanHit(pl, p); });", "ctx.plan = false;")]),
    ('item matches are not looked for', S, [("ctx.link = ctx.sug.t !== 'x';", "ctx.link = false;")]),
    ('closed months are not looked for', S, [("ctx.locked = fxLocked(b.y, b.m);\n  ctx.dup", "ctx.locked = false;\n  ctx.dup")]),
    ('the switch-on time is the beginning of time', S, [("if (on && !s.auto) s.autoFrom = Date.now();", "if (on && !s.auto) s.autoFrom = 1;")]),
    ('additions are not written in the list', S, [("  if (added.length) s.alog = (s.alog || []).concat(added).slice(-SMS_AUTO_KEEP);\n  added.forEach(", "  added.forEach(")]),
    ('undo does not remove the entry', S, [("    d.x.splice(k, 1);\n  } else if (t === 'inc') {", "  } else if (t === 'inc') {")]),
    ('undo loses the suggestion', S, [("  if (!s.pend.some(function (q2) { return q2.h === e.p.h; })) s.pend.push(e.p);\n", "")]),
    ('an undone purchase is added again', S, [("  e.p.chk = 1; e.p.noauto = 1;\n", "")]),
    ('undo ignores a closed month', S, [("    if (fxLocked(e.y, e.m)) return smsUndoMsg('هذا الشهر انقفل، ما أقدر أتراجع. احذفيها من الشهر لو تبين.');\n", "")]),
    ('undo ignores a changed amount', S, [("x[i][1] === e.a && x[i][2] === 1 && x[i][4] === e.k) return i;", "x[i][2] === 1 && x[i][4] === e.k) return i;")]),
    ('undo ignores a changed note', S, [("x[i][2] === 1 && x[i][4] === e.k) return i;", "x[i][2] === 1) return i;")]),
    ('the saved list is not cleaned on load', S, [("s.alog = Array.isArray(s.alog) ? s.alog.filter(smsAutoOk).slice(-SMS_AUTO_KEEP) : [];", "s.alog = s.alog;")]),
    ('the list shows names as markup', S, [("'<div class=\"ln\"><span><b>' + esc(e.n) + '</b><br>", "'<div class=\"ln\"><span><b>' + e.n + '</b><br>")]),
    ('opening the list does not mark it seen', S, [("  al.forEach(function (e) { e.u = 1; });\n", "")]),
    ('the month card for added ones is gone', S, [("  if (u.length) {\n    var ad = ", "  if (false) {\n    var ad = ")]),
    ('a scan never runs the switch', S, [("mi = smsMineSweep(), ar = smsAutoRun();", "mi = smsMineSweep(), ar = { add: 0, ign: 0 };")]),
    ('a restored backup brings the switch back', H, [("if(D.sms&&typeof D.sms==='object'){D.sms.auto=0;delete D.sms.autoFrom}", "")]),
]

mutlib.run_all(MUTANTS, ['N:auto', 'U:auto'], 'auto')
