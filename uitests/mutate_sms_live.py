#!/usr/bin/env python3
"""Deliberate breakages of the 1.20.0 code: counting a loan or income in the pay period after the message's (the debt mark, the shift, the link, the review choices, the
undo of income that was put in the next period) and the live arrival of a message (the permission check, the quiet notice only when the app is in the background, no amount or
name in it, the repeat rounds, the list sent to the phone, the row in Settings). Each one must make a test fail.

    python3 -I uitests/mutate_sms_live.py            all breakages
    python3 -I uitests/mutate_sms_live.py 3 7        only these numbers
    python3 -I uitests/mutate_sms_live.py --check    only prove that every piece to break is found exactly once
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mutlib  # noqa: E402

S, DB = 'sms.js', 'debts.js'
PURE = ['N:debts', 'N:links']

M = [
    ('loan: the next-period mark is not written on the debt', S, [("    if (o.nx) debt.nx = 1;   /* 1.20.0: counts in the pay period after its date */\n", "")], PURE + ['U:live:a loan from Dad']),
    ('debts: the snapshot ignores the mark', DB, [("var b = blockOf(d && d.date, pay, d && d.nx), a = num(d && d.amt);", "var b = blockOf(d && d.date, pay), a = num(d && d.amt);")], PURE + ['U:live:a loan from Dad']),
    ('debts: the shift forgets the year', DB, [("m += k; while (m > 12) { m -= 12; y++; }", "m += k; while (m > 12) { m -= 12; }")], PURE),
    ('debts: the list button ignores the mark', DB, [("(b = blockOf(d.date, D.pay, d.nx)) && !closed(b.y, b.m)) st =", "(b = blockOf(d.date, D.pay)) && !closed(b.y, b.m)) st =")], PURE + ['U:live:a loan from Dad']),
    ('debts: the sheet text ignores the mark', DB, [("b = blockOf($('d6').value || today(), D.pay, d.nx), op =", "b = blockOf($('d6').value || today(), D.pay), op =")], PURE + ['U:live:a loan from Dad']),
    ('link: a salary link may carry the mark', S, [("!(L.nx === 1 && (L.a === 'loan' || L.a === 'inc'))", "!(L.nx === 1)")], PURE),
    ('link: the mark is not saved with the link', S, [("  if (spec.nx && (spec.a === 'loan' || spec.a === 'inc')) L.nx = 1;\n", "")], PURE + ['U:live:a loan from Dad']),
    ('income: written into the period of the message', S, [("      nd.inc = nd.inc || []; nd.inc.push([o.name, o.amt]);\n", "      d.inc = d.inc || []; d.inc.push([o.name, o.amt]);\n")], PURE + ['U:live:extra income']),
    ('undo: looks for the income in the period of the message', S, [("  var bb = r.b || b, e = {", "  var bb = b, e = {")], PURE + ['U:live:income by itself']),
    ('arrival: works without the permission to read', S, [("if (typeof D === 'undefined' || !NAT.ok || NAT.sms() !== 'granted') return false;", "if (typeof D === 'undefined' || !NAT.ok) return false;")], PURE + ['U:live:the phone says']),
    ('arrival: the notice is shown with the app in front', S, [("  if (bg) NAT.note('رسائل البنك', smsLiveText(r));", "  if (true) NAT.note('رسائل البنك', smsLiveText(r));")], PURE + ['U:live:the phone says']),
    ('arrival: only one round', S, [("[1200, 5000, 20000].forEach(", "[1200].forEach(")], PURE + ['U:live:the phone says']),
    ('watch: the same list is sent again and again', S, [("  if (j === SMS_WATCH_LAST) return;\n", "")], PURE + ['U:live:the phone says']),
    ('watch: leaving the app sends nothing', S, [("window.__paused = function () { if (typeof D !== 'undefined') smsWatchPush(); };", "window.__paused = function () {};")], PURE + ['U:live:the phone says']),
    ('notice: carries the name of the sender of the money', S, [("if (r.n) a.push(r.n + ' ' + smsOpsWord(r.n) + ' تنتظر المراجعة');", "if (r.n) a.push(r.n + ' ' + smsOpsWord(r.n) + ' تنتظر المراجعة: ' + ((D.sms.pend[0] || {}).mer || ''));")], PURE + ['U:live:the phone says']),
    ('settings: the live row is drawn in a build that cannot receive', S, [("  if (lv !== 'on' && lv !== 'off' && lv !== 'need') return '';\n  var t = lv === 'on'", "  var t = lv === 'on'")], PURE + ['U:live:the live row']),
]

if __name__ == '__main__':
    mutlib.run_all(M, PURE, 'live', jobs=1)
