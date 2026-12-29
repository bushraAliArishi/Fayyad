#!/usr/bin/env python3
"""Deliberate breakages of "bring the period's spending back from the messages" (1.18.1): the settings button and sheet, the tick in the month cleanup, the rules of what comes back.

Each breakage is made in a scratch copy of assets/www (see mutlib.py), then
  1. tests/sms-rebuild.test.js (the pure functions) is run against the broken copy, and only if that still passes
  2. uitests/sms-rebuild.ui.test.js (the whole flow in the real page) is run against the broken copy: first only the section that should notice, then the whole file.
A breakage that survives both is reported ALIVE and the script exits 1. The breakages of the switch that adds by itself are in mutate_sms_auto.py.

    python3 -I uitests/mutate_sms_rebuild.py            all breakages
    python3 -I uitests/mutate_sms_rebuild.py 3 7        only these numbers
    python3 -I uitests/mutate_sms_rebuild.py --check    only prove that every piece to break is found exactly once
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mutlib  # noqa: E402

mutlib.NODE_TESTS['rebuild'] = 'sms-rebuild.test.js'
mutlib.UI_TESTS['rebuild'] = 'sms-rebuild.ui.test.js'

S = 'sms.js'
T = 'tools.js'

# the sections of sms-rebuild.ui.test.js (a part of the name is enough; no colon in it)
F_BTN = 'the button is only offered'
F_PERIOD = 'the period comes back'
F_TWICE = 'pressing it again'
F_DUP = 'a purchase that is already in the month'
F_CAP = 'at most 60'
F_UNDO = 'an addition from the rebuild can be undone'
F_TICK = 'the tick, on by default'
F_UNTICK = 'unticked, the month stays empty'
F_OFF = 'the tick starts unticked'
F_NOPERM = 'no tick without the permission'
F_PICK = 'only chosen banks'

SAVE_TAIL = "  save();\n  return res;\n}\n/* the sheet that asks first"
APPLY = "    o.auto = true; o.learn = false;\n    r = smsApply(p, o);\n    if (!r.ok) return;\n    s.pend.splice(s.pend.indexOf(p), 1);\n    added.push(smsLogEntry(p, e.b, o, r));"

# (what is broken, file, [(exact text, replacement)], tests: default = the node test, then the whole page test)
MUTANTS = [
    # ---- what may come back (pure) ----
    ('money in comes back too', S, [("  if (!p || p.kind !== 'out') return false;\n", "  if (!p) return false;\n")]),
    ('a message covered by a loan-repayment link is played again', S, [("return !(L && (L.a === 'pay' || L.a === 'skip'));", "return !(L && L.a === 'skip');")]),
    ('a message covered by an ignore link is played again', S, [("return !(L && (L.a === 'pay' || L.a === 'skip'));", "return !(L && L.a === 'pay');")]),
    ('no limit of additions per press', S, [("if (w) return w; if (n >= cap) return 'batch'; n++; return '';", "if (w) return w; n++; return '';")]),
    ('one more than the limit is added', S, [("if (n >= cap) return 'batch';", "if (n > cap) return 'batch';")]),
    ('messages that wait use up the limit', S, [("if (w) return w; if (n >= cap)", "if (w) { n++; return w; } if (n >= cap)")]),
    ('the tick is shown when nothing was added', S, [("return t + (add ? ' ✓' : '');", "return t + ' ✓';")]),
    ('the note about older messages is left out', S, [("  if (r.trunc) t += '. فيه رسائل أقدم ما قريتها';\n", "")]),
    ('the count of waiting messages is left out', S, [("  if (wait) a.push(wait + ' ' + smsOpsWord(wait) + ' تنتظر مراجعتك');\n", "")]),
    ('the count of messages already in the month is left out', S, [("  if (dup) a.push(dup + ' ' + smsOpsWord(dup) + ' موجودة أصلاً في الشهر');\n", "")]),
    ('the count of added messages is left out', S, [("  if (add) a.push('أضفت ' + add + ' ' + smsOpsWord(add) + ' من رسائل البنك');\n", "")]),
    ('a negative count is told', S, [("smsNum(v) && v > 0 ? v : 0", "smsNum(v) ? v : 0")]),
    ('an undo entry of another month is judged dead', S, [("|| !cb || e.y !== cb.y || e.m !== cb.m) return false;", "|| !cb) return false;")]),
    ('an undo entry of any kind is judged dead', S, [("if (!e || (e.t && e.t !== 'new') || !cb", "if (!e || !cb")]),
    ('an undo entry stays when only the name matches a line', S, [("q[0] === e.n && q[4] === e.k", "q[0] === e.n")]),
    ('an undo entry stays when only the note matches a line', S, [("q[0] === e.n && q[4] === e.k", "q[4] === e.k")]),
    ('a damaged line in the month breaks the check', S, [("return Array.isArray(q) && q[0] === e.n", "return q[0] === e.n")]),
    # ---- the rebuild ----
    ('the rebuild reads without the permission', S, [("  if (!smsCanRead()) return null;\n", "")]),
    ('chosen banks with none chosen still read', S, [("return !!(NAT.ok && NAT.sms() === 'granted' && !(s.mode === 'pick' && !s.senders.length));", "return !!(NAT.ok && NAT.sms() === 'granted');")]),
    ('the permission is not asked', S, [("return !!(NAT.ok && NAT.sms() === 'granted' && !(s.mode === 'pick'", "return !!(NAT.ok && !(s.mode === 'pick'")]),
    ('the rebuild reads the whole year', S, [("  inb = smsInbox(smsRangeStart('blk'), 3000);\n  pk = smsRebuildPick(inb.list);", "  inb = smsInbox(smsRangeStart('yr'), 3000);\n  pk = smsRebuildPick(inb.list);")]),
    ('the sheet counts the whole year', S, [("  inb = smsInbox(smsRangeStart('blk'), 3000);\n  n = smsRebuildPick", "  inb = smsInbox(smsRangeStart('yr'), 3000);\n  n = smsRebuildPick")]),
    ('a message that waits in review is taken again', S, [("if (!Y || s.pend.some(function (q) { return q.h === h; }) || smsMineHit(s.mine, p)) return;", "if (!Y || smsMineHit(s.mine, p)) return;")]),
    ('a transfer between her accounts is taken', S, [("|| smsMineHit(s.mine, p)) return;\n    if (!smsRebuildTake", "|| false) return;\n    if (!smsRebuildTake")]),
    ('the link rule is not asked', S, [("    if (!smsRebuildTake(p, smsLinkFor(s.links, p))) return;\n", "")]),
    ('what the month already holds is taken again', S, [("    if (smsDupOf(p, b, Y)) { dup++; return; }\n", "")]),
    ('what the month already holds is not counted', S, [("if (smsDupOf(p, b, Y)) { dup++; return; }", "if (smsDupOf(p, b, Y)) { return; }")]),
    ('the seen mark stays, so nothing comes back', S, [("pk.list.forEach(function (c) { hs[c.h] = 1; delete s.seen[c.h]; });", "pk.list.forEach(function (c) { hs[c.h] = 1; });")]),
    ('dead undo entries stay in the list', S, [("  s.alog = (s.alog || []).filter(function (e) { return !smsAlogStale(e, cb, Y && Y.m[cb.m] ? Y.m[cb.m].x : []); });\n", "")]),
    ('the rebuild asks the switch', S, [("ctx.on = true; ctx.from = 1;", "ctx.from = 1;")]),
    ('the rebuild asks the switch-on time', S, [("ctx.on = true; ctx.from = 1;", "ctx.on = true;")]),
    ('no limit per press (the whole list is added)', S, [("SMS_AUTO_KEEP);\n  pre.forEach(function (e, i) {", "1e9);\n  pre.forEach(function (e, i) {")]),
    ('a message looked at is not marked', S, [("    p.chk = 1;\n    if (whys[i]) return;", "    if (whys[i]) return;")]),
    ('a message that must wait is added anyway', S, [("    p.chk = 1;\n    if (whys[i]) return;", "    p.chk = 1;")]),
    ('an addition teaches the app a category', S, [(APPLY, APPLY.replace("o.learn = false;", "o.learn = true;"))]),
    ('an addition does not say it came by itself', S, [(APPLY, APPLY.replace("o.auto = true; o.learn = false;", "o.learn = false;"))]),
    ('an addition stays in review as well', S, [(APPLY, APPLY.replace("    s.pend.splice(s.pend.indexOf(p), 1);\n", ""))]),
    ('additions are not written in the undo list', S, [(APPLY, APPLY.replace("added.push(smsLogEntry(p, e.b, o, r));", "smsLogEntry(p, e.b, o, r);"))]),
    ('the count of waiting messages counts everything', S, [("return s.pend.indexOf(q) >= 0; }).length;", "return true; }).length;")]),
    ('the rebuild does not save', S, [(SAVE_TAIL, "  return res;\n}\n/* the sheet that asks first")]),
    # ---- the sheet ----
    ('the sheet says today instead of the start of the period', S, [("st = smsFmtDate(smsRangeStart('blk')).slice(0, 10);", "st = smsFmtDate(Date.now()).slice(0, 10);")]),
    ('the sheet offers the button with nothing to bring back', S, [("(n ? '<button class=\"bt\" id=\"smrby\">", "(true ? '<button class=\"bt\" id=\"smrby\">")]),
    ('the sheet opens where the app cannot read', S, [("  if (!smsCanRead()) return;\n", "")]),
    ('the sheet stays open after the rebuild', S, [("closeSh(); render();\n    if (typeof fxToast === 'function') fxToast(r ?", "render();\n    if (typeof fxToast === 'function') fxToast(r ?")]),
    ('the page behind the sheet is not redrawn', S, [("closeSh(); render();\n    if (typeof fxToast === 'function') fxToast(r ?", "closeSh();\n    if (typeof fxToast === 'function') fxToast(r ?")]),
    ('the toast after the rebuild is empty', S, [("fxToast(r ? smsRebuildText(r) : 'ما قدرت أقرا الرسائل')", "fxToast(r ? '' : 'ما قدرت أقرا الرسائل')")]),
    ('the button is offered where the app cannot read', S, [("(smsCanRead() ? '<div class=\"rw\"><button class=\"bt g\" id=\"smrb\">", "(true ? '<div class=\"rw\"><button class=\"bt g\" id=\"smrb\">")]),
    ('the undo list shows only 30 rows', S, [("for (var i = al.length - 1; i >= 0; i--) {", "for (var i = al.length - 1; i >= 0 && i >= al.length - 30; i--) {")]),
    # ---- the month cleanup ----
    ('the tick is always ticked', T, [("(smsD().auto ? ' checked' : '')", "' checked'")]),
    ('the tick is never ticked', T, [("(smsD().auto ? ' checked' : '')", "''")]),
    ('the tick is ignored (it always rebuilds)', T, [("if (back && typeof smsRebuild === 'function') r = smsRebuild();", "if (typeof smsRebuild === 'function') r = smsRebuild();")]),
    ('the tick is read as always on', T, [("back = !!($('clre') && $('clre').checked)", "back = !!$('clre')")]),
    ('the toast leaves out what came back', T, [("(r ? '. ' + smsRebuildText(r) : '')", "''")]),
    ('the tick is offered where the app cannot read', T, [("|| typeof smsCanRead !== 'function' || !smsCanRead()) return '';", "|| typeof smsCanRead !== 'function') return '';")]),
    ('the cleanup rebuilds before it deletes', T, [
        ("  c.x.forEach(function (ix) { drop[ix] = 1; });\n", "  if (back && typeof smsRebuild === 'function') r = smsRebuild();\n  c.x.forEach(function (ix) { drop[ix] = 1; });\n"),
        ("  if (back && typeof smsRebuild === 'function') r = smsRebuild();\n  save(); render();", "  save(); render();")]),
]

# the pure ones are caught by the node test; the page-only ones name the section that should notice (the whole file runs if it does not)
PAGE = {
    'the rebuild reads without the permission': F_BTN,
    'chosen banks with none chosen still read': F_PICK,
    'the permission is not asked': F_BTN,
    'the rebuild reads the whole year': F_PERIOD,
    'the sheet counts the whole year': F_PERIOD,
    'a message that waits in review is taken again': F_PERIOD,
    'a transfer between her accounts is taken': F_PERIOD,
    'the link rule is not asked': F_PERIOD,
    'what the month already holds is taken again': F_DUP,
    'what the month already holds is not counted': F_DUP,
    'the seen mark stays, so nothing comes back': F_PERIOD,
    'dead undo entries stay in the list': F_TICK,
    'the rebuild asks the switch': F_OFF,
    'the rebuild asks the switch-on time': F_PERIOD,
    'no limit per press (the whole list is added)': F_CAP,
    'a message looked at is not marked': F_PERIOD,
    'a message that must wait is added anyway': F_PERIOD,
    'an addition teaches the app a category': F_PERIOD,
    'an addition does not say it came by itself': F_PERIOD,
    'an addition stays in review as well': F_PERIOD,
    'additions are not written in the undo list': F_PERIOD,
    'the count of waiting messages counts everything': F_PERIOD,
    'the rebuild does not save': F_PERIOD,
    'the sheet says today instead of the start of the period': F_PERIOD,
    'the sheet offers the button with nothing to bring back': F_TWICE,
    'the sheet opens where the app cannot read': F_PICK,
    'the sheet stays open after the rebuild': F_PERIOD,
    'the page behind the sheet is not redrawn': F_PERIOD,
    'the toast after the rebuild is empty': F_PERIOD,
    'the button is offered where the app cannot read': F_PICK,
    'the undo list shows only 30 rows': F_CAP,
    'the tick is always ticked': F_OFF,
    'the tick is never ticked': F_TICK,
    'the tick is ignored (it always rebuilds)': F_UNTICK,
    'the tick is read as always on': F_UNTICK,
    'the toast leaves out what came back': F_TICK,
    'the tick is offered where the app cannot read': F_NOPERM,
    'the cleanup rebuilds before it deletes': F_TICK,
}
for i, m in enumerate(MUTANTS):
    if m[0] in PAGE:
        MUTANTS[i] = (m[0], m[1], m[2], ['U:rebuild:' + PAGE[m[0]]])
    else:
        MUTANTS[i] = (m[0], m[1], m[2], ['N:rebuild', 'U:rebuild'])

mutlib.run_all(MUTANTS, ['N:rebuild', 'U:rebuild'], 'rebuild')
