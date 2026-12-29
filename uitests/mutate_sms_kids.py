#!/usr/bin/env python3
"""Deliberate breakages of the 1.16.2 code: an item with items linked under it («مرتبط»), as in her monthly transfer to her father (the item 1500 with the instalment
of the car 2500 under it, one bank message of 4000). Each one must make a test fail.

Same engine as the other mutate_*.py scripts (see mutlib.py), plus
  N:kids    node tests of the pure functions (tests/sms-kids.test.js)
  U:kids[:text]   browser tests in the real page (uitests/sms-kids.ui.test.js); the text is a piece of the section name that should catch the breakage,
                  and the whole file runs before a breakage is called alive
  N:multi / U:multi[:text]   the tests of one message that pays several rows (only for the breakages of that part)

    python3 -I uitests/mutate_sms_kids.py            all breakages
    python3 -I uitests/mutate_sms_kids.py 3 7        only these numbers
    python3 -I uitests/mutate_sms_kids.py --check    only prove that every piece to break is found exactly once
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mutlib  # noqa: E402

mutlib.NODE_TESTS['kids'] = 'sms-kids.test.js'
mutlib.UI_TESTS['kids'] = 'sms-kids.ui.test.js'
mutlib.NODE_TESTS['multi'] = 'sms-multi.test.js'
mutlib.UI_TESTS['multi'] = 'sms-multi.ui.test.js'

S = 'sms.js'
PURE = ['N:kids']


def u(text):
    return ['N:kids', 'U:kids:' + text]


# the names of the sections of uitests/sms-kids.ui.test.js (a piece of each is enough)
NOT_YET = 'not ticked yet'
LINK_MADE = 'a link for the transfer'
TICKED = 'already ticked in the month'
LINK_REC = 'a link made from'
LINK_KNOWS = 'and the link knows it'
LINES = 'one-month lines'
BOTH = 'an item and a line are linked'
ALONE = 'the message is the item alone'
MORE = 'the message is more than'
LESS_WHOLE = 'the message is less than the whole'
LESS_KIDS = 'the message is less than what'
OWN_WAY = 'was paid on its own, the item is as before'
ONE_PAID = 'one linked item was paid on its own'
STOPPED_PAID = 'an item that was stopped is not part of the total'
PAID_AGAIN = 'marking a paid item'
STOPPED = 'an item that was stopped is not counted'
NO_OWN = 'the item has no amount of its own'
SEVERAL = 'the item and what is linked under it are ticked together'
SEVERAL_ALONE = 'is linked under another and is ticked without it'
CLOSED = 'closed month'
AUTO = 'is ticked by itself and undo puts every cell back'
UNDO_LATER = 'undo does not touch what she changed'
AUTO_LINE = 'a line linked under the item is ticked'
TWO_LINES = 'two equal lines under the item'
UNDO_REFUSED = 'undo is refused when a line'
BETWEEN = 'an amount in between waits'
ABOVE = '4000 is above what is done by itself'

MUTANTS = [
    # ================= what an entry of the undo list must carry =================
    ('undo entry: the lines are not checked at all', S, [("(r.xs === undefined || (Array.isArray(r.xs) && r.xs.length <= SMS_KID_MAX && r.xs.every(smsXsOk)));", "true;")], PURE),
    ('undo entry: any number of lines', S, [("Array.isArray(r.xs) && r.xs.length <= SMS_KID_MAX && r.xs.every(smsXsOk)", "Array.isArray(r.xs) && r.xs.every(smsXsOk)")], PURE),
    ('undo entry: a line is not looked at', S, [("Array.isArray(r.xs) && r.xs.length <= SMS_KID_MAX && r.xs.every(smsXsOk)", "Array.isArray(r.xs) && r.xs.length <= SMS_KID_MAX")], PURE),
    ('undo entry: the instalments are not checked at all', S, [("(r.kids === undefined || (Array.isArray(r.kids) && r.kids.length <= SMS_KID_MAX && r.kids.every(smsCellOk))) &&", "true &&")], PURE),
    ('undo entry: any number of instalments', S, [("Array.isArray(r.kids) && r.kids.length <= SMS_KID_MAX && r.kids.every(smsCellOk)", "Array.isArray(r.kids) && r.kids.every(smsCellOk)")], PURE),
    ('undo entry: an instalment is not looked at', S, [("Array.isArray(r.kids) && r.kids.length <= SMS_KID_MAX && r.kids.every(smsCellOk)", "Array.isArray(r.kids) && r.kids.length <= SMS_KID_MAX")], PURE),
    ('undo entry: a line name of any length', S, [("typeof q.n === 'string' && q.n.length <= 200 && smsNum(q.a)", "typeof q.n === 'string' && smsNum(q.a)")], PURE),
    ('undo entry: a line name that is not text', S, [("typeof q.n === 'string' && q.n.length <= 200", "q.n.length <= 200")], PURE),
    ('undo entry: a line amount is not looked at', S, [("q.n.length <= 200 && smsNum(q.a) &&", "q.n.length <= 200 &&")], PURE),
    ('undo entry: a line with a month that does not exist', S, [("q.m >= 1 && q.m <= 12 && typeof q.n === 'string'", "typeof q.n === 'string'")], PURE),
    ('undo entry: an item id of any length', S, [("(typeof q.p === 'string' && q.p.length <= 60) || smsNum(q.p)", "typeof q.p === 'string' || smsNum(q.p)")], PURE),
    ('undo entry: a line does not need its item', S, [("((typeof q.p === 'string' && q.p.length <= 60) || smsNum(q.p));", "true;")], PURE),
    # ================= what a link may do by itself =================
    ('link: what is linked under the item is not looked at', S, [("else if (iopen > 0.004) {", "else if (false) {")], PURE),
    ('link: the item alone is not enough when something is open under it', S, [("if (Math.abs(p.amt - iown) >= 0.01 && Math.abs(p.amt - iown - iopen) >= 0.01) r.why", "if (Math.abs(p.amt - iown - iopen) >= 0.01) r.why")], PURE),
    ('link: the item with what is open under it is not enough', S, [("if (Math.abs(p.amt - iown) >= 0.01 && Math.abs(p.amt - iown - iopen) >= 0.01) r.why", "if (Math.abs(p.amt - iown) >= 0.01) r.why")], PURE),
    ('link: nothing is enough when something is open under it', S, [("Math.abs(p.amt - iown) >= 0.01 && Math.abs(p.amt - iown - iopen) >= 0.01", "Math.abs(p.amt - iown) >= 0.01 || Math.abs(p.amt - iown - iopen) >= 0.01")], PURE),
    ('link: a hundredth of the item alone is another amount', S, [("Math.abs(p.amt - iown) >= 0.01 && Math.abs(p.amt - iown - iopen)", "Math.abs(p.amt - iown) >= 0.001 && Math.abs(p.amt - iown - iopen)")], PURE),
    ('link: a hundredth of the whole is another amount', S, [("Math.abs(p.amt - iown - iopen) >= 0.01) r.why", "Math.abs(p.amt - iown - iopen) >= 0.001) r.why")], PURE),
    ('link: more than the whole is said to be in between', S, [("r.why = p.amt > iown + iopen + 0.01 ? 'over' : 'kids';", "r.why = 'kids';")], PURE),
    ('link: an amount in between is said to be more than the whole', S, [("r.why = p.amt > iown + iopen + 0.01 ? 'over' : 'kids';", "r.why = 'over';")], PURE),
    ('link: the plan does not know what is open under the item', S, [("iopen = env.item ? +env.item.open || 0 : 0;", "iopen = 0;")], PURE),
    ('link: a paid item with something under it does not wait', S, [("else if (env.item.paid) r.why = 'paid';", "else if (false) r.why = 'paid';")], PURE),
    ('link: a smaller amount for an item with nothing under it is more', S, [("} else if (p.amt > iown + 0.01) r.why = 'over';", "} else if (p.amt !== iown) r.why = 'over';")], PURE),
    # ================= what is linked under an item =================
    ('kids: an item is linked under itself', S, [("if (!z || z.pa == null || String(z.pa) !== sid || String(z.id) === sid) return;", "if (!z || z.pa == null || String(z.pa) !== sid) return;")], PURE),
    ('kids: every item that has a parent is linked under this one', S, [("String(z.pa) !== sid || String(z.id) === sid", "String(z.id) === sid")], PURE),
    ('kids: a retired item counts', S, [("    if (b && z.rt != null && b.y * 12 + b.m - 1 >= z.rt) return;\n", "")], PURE),
    ('kids: an item retired in this very month still counts', S, [(">= z.rt) return;", "> z.rt) return;")], PURE),
    ('kids: the month is needed to read the items', S, [("if (b && z.rt != null", "if (z.rt != null")], PURE),
    ('kids: an item with no amount counts', S, [("if (Array.isArray(e) && +e[0] > 0) out.push", "if (Array.isArray(e)) out.push")], PURE),
    ('kids: an item with a negative amount counts', S, [("Array.isArray(e) && +e[0] > 0", "Array.isArray(e) && +e[0] !== 0")], PURE),
    ('kids: an item that is paid is read as open', S, [("a: +e[0], paid: e[1] ? 1 : 0, via: e[2] ? 1 : 0 });", "a: +e[0], paid: 0, via: e[2] ? 1 : 0 });")], PURE),
    ('kids: an item ticked together is read as paid alone', S, [("a: +e[0], paid: e[1] ? 1 : 0, via: e[2] ? 1 : 0 });", "a: +e[0], paid: e[1] ? 1 : 0, via: 0 });")], PURE),
    ('kids: every line with an item counts', S, [("q[10] != null && String(q[10]) === sid && +q[1] > 0", "q[10] != null && +q[1] > 0")], PURE),
    ('kids: a line with no amount counts', S, [("String(q[10]) === sid && +q[1] > 0", "String(q[10]) === sid")], PURE),
    ('kids: a line that is paid is read as open', S, [("paid: q[2] ? 1 : 0, via: q[11] ? 1 : 0 });", "paid: 0, via: q[11] ? 1 : 0 });")], PURE),
    ('kids: a line ticked together is read as paid alone', S, [("paid: q[2] ? 1 : 0, via: q[11] ? 1 : 0 });", "paid: q[2] ? 1 : 0, via: 0 });")], PURE),
    ('kids: no limit on how many are looked at', S, [("return out.slice(0, SMS_KID_MAX);", "return out;")], PURE),
    ('kids: the limit is higher', S, [("var SMS_KID_MAX = 20;", "var SMS_KID_MAX = 50;")], PURE),
    ('kids: a month without a list of lines is an error', S, [("(Array.isArray(d.x) ? d.x : []).forEach(function (q, ix) {\n    if (Array.isArray(q) && q[10] != null", "d.x.forEach(function (q, ix) {\n    if (Array.isArray(q) && q[10] != null")], PURE),
    ('kids: a month without item amounts is an error', S, [("!Array.isArray(items) || !sid) return out;\n  cells = d.v && typeof d.v === 'object' ? d.v : {};", "!Array.isArray(items) || !sid) return out;\n  cells = d.v;")], PURE),
    ('kids: no month is an error', S, [("if (!d || typeof d !== 'object' || !Array.isArray(items) || !sid) return out;", "if (!Array.isArray(items) || !sid) return out;")], PURE),
    ('kids: no items is an error', S, [("if (!d || typeof d !== 'object' || !Array.isArray(items) || !sid) return out;", "if (!d || typeof d !== 'object' || !sid) return out;")], PURE),
    ('kids: the item 0 is no item', S, [("var out = [], sid = id == null ? '' : String(id), cells;", "var out = [], sid = id ? String(id) : '', cells;")], PURE),
    # ================= what the item stands for =================
    ('sum: everything paid counts as sent with the item', S, [("if (!k.paid) open += k.a; else if (k.via) sent += k.a;", "if (!k.paid) open += k.a; else sent += k.a;")], PURE),
    ('sum: what is paid counts as open', S, [("if (!k.paid) open += k.a; else if (k.via) sent += k.a;", "if (k.paid) open += k.a; else if (k.via) sent += k.a;")], PURE),
    ('sum: nothing counts as sent', S, [("if (!k.paid) open += k.a; else if (k.via) sent += k.a;", "if (!k.paid) open += k.a;")], PURE),
    ('sum: the total forgets the items under it', S, [("    all += k.a;\n", "")], PURE),
    ('sum: a paid item still has something left', S, [("left: paid ? 0 : smsRound(o + open)", "left: smsRound(o + open)")], PURE),
    ('sum: what is left forgets the item', S, [("left: paid ? 0 : smsRound(o + open)", "left: paid ? 0 : smsRound(open)")], PURE),
    ('sum: sent forgets the item', S, [("sent: smsRound(o + sent)", "sent: smsRound(sent)")], PURE),
    ('sum: the total forgets the item', S, [("all: smsRound(o + all)", "all: smsRound(all)")], PURE),
    ('sum: what is left is not rounded to the halala', S, [("left: paid ? 0 : smsRound(o + open)", "left: paid ? 0 : o + open")], PURE),
    # ================= the item alone or with what is open under it =================
    ('mode: the item alone is not the item alone', S, [("if (!(open > 0.004) || Math.abs(amt - own) < 0.01) return 'only';", "if (!(open > 0.004)) return 'only';")], PURE),
    ('mode: an item with nothing open is the whole', S, [("if (!(open > 0.004) || Math.abs(amt - own) < 0.01) return 'only';", "if (Math.abs(amt - own) < 0.01) return 'only';")], PURE),
    ('mode: the whole needs more than what is open', S, [("return amt >= open - 0.005 ? 'with' : 'only';", "return amt > open ? 'with' : 'only';")], PURE),
    ('mode: always the whole', S, [("return amt >= open - 0.005 ? 'with' : 'only';", "return 'with';")], PURE),
    ('mode: the whole needs the item too', S, [("return amt >= open - 0.005 ? 'with' : 'only';", "return amt >= open + own - 0.005 ? 'with' : 'only';")], PURE),
    ('mode: a halala short is not the whole', S, [("return amt >= open - 0.005 ? 'with' : 'only';", "return amt >= open ? 'with' : 'only';")], PURE),
    ('mode: a lot short is the whole', S, [("return amt >= open - 0.005 ? 'with' : 'only';", "return amt >= open - 0.5 ? 'with' : 'only';")], PURE),
    ('mode: the item amount is not the same within a hundredth', S, [("Math.abs(amt - own) < 0.01) return 'only';", "Math.abs(amt - own) < 0.001) return 'only';")], PURE),
    # ================= the paid entries a message could be the same as =================
    ('paid amounts: an item that is not paid has some', S, [("if (!e || !e[1]) return out;", "if (!e) return out;")], PURE),
    ('paid amounts: the item alone is missing', S, [("  out.push(Math.abs(+e[0]));\n", "")], PURE),
    ('paid amounts: what was paid with the item is missing', S, [("[s.sent, s.all].forEach", "[s.all].forEach")], PURE),
    ('paid amounts: the total shown is missing', S, [("[s.sent, s.all].forEach", "[s.sent].forEach")], PURE),
    ('paid amounts: an amount that is twice is listed twice', S, [("if (out.every(function (x) { return Math.abs(x - a) >= 0.005; })) out.push(a);", "out.push(a);")], PURE),
    ('paid amounts: a stopped item counts', S, [("smsItemSum(Math.abs(+e[0]), smsKidsIn(d, items, it.id, b), true);", "smsItemSum(Math.abs(+e[0]), smsKidsIn(d, items, it.id), true);")], PURE),
    ('paid entries: an item is only itself', S, [("smsPaidAmts(d, items, it, b).forEach(function (a) {", "[Math.abs(+e[0])].forEach(function (a) {")], PURE),
    ('paid entries: the amount shown is the total, not the message', S, [("a: Math.abs(Math.abs(+e[0]) - amt) < 0.01 ? +e[0] : hit", "a: hit")], PURE),
    ('paid entries: the amount shown is always the own amount', S, [("a: Math.abs(Math.abs(+e[0]) - amt) < 0.01 ? +e[0] : hit", "a: +e[0]")], PURE),
    # ================= the month the sheet works on =================
    ('env: nothing is open under the item', S, [("open: smsItemSum(0, smsKidsOf(b, Y, it.id), false).open }", "open: 0 }")], u(AUTO)),
    ('duplicate: an item is only itself', S, [("e[1] && smsPaidAmts(d, Y.items, it, b).some(function (x) { return Math.abs(x - a) < 0.01; })) r = it.n;", "e[1] && Math.abs(Math.abs(e[0]) - a) < 0.01) r = it.n;")], u(TICKED)),
    ('duplicate: a stopped item counts', S, [("e[1] && smsPaidAmts(d, Y.items, it, b).some(function (x) { return Math.abs(x - a) < 0.01; })) r = it.n;", "e[1] && smsPaidAmts(d, Y.items, it).some(function (x) { return Math.abs(x - a) < 0.01; })) r = it.n;")], u(STOPPED_PAID)),
    ('linkable: no total is made', S, [("if (sm.open > 0.004) { row.open = sm.open; row.t = sm.left; }", "if (false) { row.open = sm.open; row.t = sm.left; }")], u(NOT_YET)),
    ('linkable: the total is the own amount', S, [("row.t = sm.left;", "row.t = row.a;")], u(NOT_YET)),
    ('linkable: the total forgets the item', S, [("row.t = sm.left;", "row.t = sm.open;")], u(NOT_YET)),
    ('linkable: a paid item has no total', S, [("sm = smsItemSum(row.a, smsKidsIn(d, Y.items, it.id, b), false);", "sm = smsItemSum(row.a, smsKidsIn(d, Y.items, it.id, b), true);")], u(NOT_YET)),
    ('linkable: a stopped item counts', S, [("sm = smsItemSum(row.a, smsKidsIn(d, Y.items, it.id, b), false);", "sm = smsItemSum(row.a, smsKidsIn(d, Y.items, it.id), false);")], u(STOPPED)),
    ('suggest: the total is not the same amount', S, [("|| (l.t > 0 && Math.abs(l.t - p.amt) < 0.01); });", "; });")], u(NOT_YET)),
    ('suggest: the own amount is not the same amount', S, [("return (l.a > 0 && Math.abs(l.a - p.amt) < 0.01) || (l.t > 0", "return (l.t > 0")], u(ALONE)),
    ('suggest: the reason never says it is the total', S, [("(am[0].a > 0 && Math.abs(am[0].a - p.amt) < 0.01 ? '' : ' مع المرتبط تحته')", "''")], u(NOT_YET)),
    ('suggest: the reason always says it is the total', S, [("(am[0].a > 0 && Math.abs(am[0].a - p.amt) < 0.01 ? '' : ' مع المرتبط تحته')", "' مع المرتبط تحته'")], u(ALONE)),
    # ================= what is written into her months =================
    ('same: an item is only itself', S, [("if (de && de[1] && smsPaidAmts(d, Y.items, dit, b).some(function (x) { return Math.abs(x - o.amt) < 0.01; })) dn = String(dit.n);", "if (de && de[1] && Math.abs(Math.abs(+de[0]) - o.amt) < 0.01) dn = String(dit.n);")], u(TICKED)),
    ('apply: a paid item ticks what is under it', S, [("var kopen = old[1] ? [] : smsKidsIn(d, Y.items, it.id, b).filter(function (k) { return !k.paid; }),", "var kopen = smsKidsIn(d, Y.items, it.id, b).filter(function (k) { return !k.paid; }),")], u(PAID_AGAIN)),
    ('apply: what was paid on its own is ticked again', S, [(".filter(function (k) { return !k.paid; }), ksum", ", ksum")], u(ONE_PAID)),
    ('apply: it is always the whole', S, [("smsKidsMode(+old[0] || 0, ksum, o.amt) === 'with'", "true")], u(ALONE)),
    ('apply: it is never the whole', S, [("smsKidsMode(+old[0] || 0, ksum, o.amt) === 'with'", "false")], u(NOT_YET)),
    ('apply: the item takes the whole amount', S, [("own = Math.max(0, smsRound(o.amt - ksum));", "own = o.amt;")], u(MORE)),
    ('apply: the item keeps its old amount', S, [("own = Math.max(0, smsRound(o.amt - ksum));", "own = +old[0] || 0;")], u(MORE)),
    ('apply: an instalment is paid but not together', S, [("d.v[k.ref] = [kc0[0], 1, 1];", "d.v[k.ref] = [kc0[0], 1, 0];")], u(NOT_YET)),
    ('apply: an instalment is marked together but not paid', S, [("d.v[k.ref] = [kc0[0], 1, 1];", "d.v[k.ref] = [kc0[0], 0, 1];")], u(NOT_YET)),
    ('apply: an instalment loses its amount', S, [("d.v[k.ref] = [kc0[0], 1, 1];", "d.v[k.ref] = [0, 1, 1];")], u(NOT_YET)),
    ('apply: a line is paid but not together', S, [("kq[2] = 1; kq[11] = 1;", "kq[2] = 1;")], u(LINES)),
    ('apply: a line is marked together but not paid', S, [("kq[2] = 1; kq[11] = 1;", "kq[11] = 1;")], u(LINES)),
    ('apply: the undo does not know which item the line is under', S, [("a: +kq[1], p: String(kq[10]) });", "a: +kq[1], p: '' });")], u(AUTO_LINE)),
    ('apply: the undo knows the line by another amount', S, [("a: +kq[1], p: String(kq[10]) });", "a: +kq[1] + 1, p: String(kq[10]) });")], u(AUTO_LINE)),
    ('apply: the undo does not know how the instalment was', S, [("was: kc0.slice(),", "was: null,")], u(AUTO)),
    ('apply: the undo list loses the instalments', S, [("if (kcells.length) rr.kids = kcells;", "")], u(AUTO)),
    ('apply: the undo list loses the lines', S, [("if (kxs.length) rr.xs = kxs;", "")], u(AUTO_LINE)),
    ('apply: the toast does not say what else was ticked', S, [("(knames.length ? ' وعلّمت معه ' + smsKidNames(knames) : '')", "''")], u(NOT_YET)),
    ('names: three are named', S, [("names.length <= 2 ? names.map", "names.length <= 3 ? names.map")], u(BOTH)),
    ('names: no «and» between two', S, [("return '«' + n + '»'; }).join(' و') : smsCountOf(names.length, smsRowWord); }", "return '«' + n + '»'; }).join('، ') : smsCountOf(names.length, smsRowWord); }")], u(LINES)),
    ('names: no quotes around a name', S, [("names.map(function (n) { return '«' + n + '»'; })", "names.map(function (n) { return n; })")], u(NOT_YET)),
    ('names: more than two are said without their number', S, [("smsCountOf(names.length, smsRowWord); }", "smsRowWord(names.length); }")], u(BOTH)),
    # ================= one message that pays several rows =================
    ('several: no mark that the instalment was paid together', S, [("d.v[r.id] = [r.a, 1, oc[2] || ((r.pa && picked[r.pa]) ? 1 : 0)];", "d.v[r.id] = [r.a, 1, oc[2] || 0];")], u(SEVERAL)),
    ('several: the mark is made when the item is not ticked', S, [("d.v[r.id] = [r.a, 1, oc[2] || ((r.pa && picked[r.pa]) ? 1 : 0)];", "d.v[r.id] = [r.a, 1, oc[2] || (r.pa ? 1 : 0)];")], u(SEVERAL_ALONE)),
    ('several: the mark overwrites a third cell that was there', S, [("d.v[r.id] = [r.a, 1, oc[2] || ((r.pa && picked[r.pa]) ? 1 : 0)];", "d.v[r.id] = [r.a, 1, (r.pa && picked[r.pa]) ? 1 : 0];")], ['N:kids', 'U:multi:instalments and items together']),
    ('several: the rows that are ticked are not known', S, [("prs.forEach(function (r) { if (!r.q) picked[String(r.id)] = 1; });", "")], u(SEVERAL)),
    ('several: an item does not know the item it is under', S, [("pa: itz && itz.pa != null ? String(itz.pa) : '' });", "pa: '' });")], u(SEVERAL)),
    # ================= undo =================
    ('undo: what changed afterwards is not looked at', S, [("if (!kd || fxLocked(k2.y, k2.m) || JSON.stringify(kd.v[k2.id]) !== JSON.stringify(k2.now)) return gone;", "if (!kd || fxLocked(k2.y, k2.m)) return gone;")], u(UNDO_LATER)),
    ('undo: the instalment is not put back as it was', S, [("if (k3.was) kd3.v[k3.id] = k3.was.slice(); else delete kd3.v[k3.id];", "delete kd3.v[k3.id];")], u(AUTO)),
    ('undo: the line may have another name', S, [("q4[0] === xq.n && +q4[1] === xq.a", "+q4[1] === xq.a")], u(UNDO_REFUSED)),
    ('undo: the line may have another amount', S, [("q4[0] === xq.n && +q4[1] === xq.a && q4[2] === 1", "q4[0] === xq.n && q4[2] === 1")], u(UNDO_REFUSED)),
    ('undo: the line may be unticked', S, [("q4[2] === 1 && q4[11] === 1", "q4[11] === 1")], u(UNDO_REFUSED)),
    ('undo: the line may have been ticked on its own', S, [("q4[2] === 1 && q4[11] === 1 && String(q4[10])", "q4[2] === 1 && String(q4[10])")], u(UNDO_REFUSED)),
    ('undo: the line may be under another item', S, [("q4[11] === 1 && String(q4[10]) === String(xq.p)", "q4[11] === 1")], u(UNDO_REFUSED)),
    ('undo: two equal lines are the same line', S, [("      xused[xq.y + ':' + xq.m + ':' + xi] = 1;\n", "")], u(TWO_LINES)),
    ('undo: a line that is used is used again', S, [("!xused[xq.y + ':' + xq.m + ':' + i4] && ", "")], u(TWO_LINES)),
    ('undo: a line that is gone is not noticed', S, [("      if (xi < 0) return gone;\n", "")], u(UNDO_REFUSED)),
    ('undo: the line is unticked but still marked together', S, [("xhit.forEach(function (q5) { q5[2] = 0; q5[11] = 0; });", "xhit.forEach(function (q5) { q5[2] = 0; });")], u(AUTO_LINE)),
    ('undo: the line is unmarked but still paid', S, [("xhit.forEach(function (q5) { q5[2] = 0; q5[11] = 0; });", "xhit.forEach(function (q5) { q5[11] = 0; });")], u(AUTO_LINE)),
    ('undo: the item is put back before the lines are checked', S, [("    for (j = 0; j < xs.length; j++) {\n      var xq = xs[j]", "    cds.forEach(function (cdx, ix) { var cx = e.r.cells[ix]; if (cx.was) cdx.v[cx.id] = cx.was.slice(); else delete cdx.v[cx.id]; });\n    for (j = 0; j < xs.length; j++) {\n      var xq = xs[j]")], u(UNDO_REFUSED)),
    # ================= the sheet =================
    ('sheet: a paid item is only itself', S, [("smsPaidMatches(Y.m[b.m], Y.items, p.amt, b)", "smsPaidMatches(Y.m[b.m], Y.items, p.amt)")], u(STOPPED_PAID)),
    ('sheet: a link on a paid item is not followed', S, [("else if (L.a === 'item' && paidBy['d:i:' + L.it]) {", "else if (false) {")], u(LINK_KNOWS)),
    ('sheet: a link on a paid item chooses a new expense', S, [("pre = 'd:i:' + L.it; why = 'مسجّل عندك «'", "pre = 'new'; why = 'مسجّل عندك «'")], u(LINK_KNOWS)),
    ('sheet: a link on a paid item says nothing', S, [("pre = 'd:i:' + L.it; why = 'مسجّل عندك «' + paidBy[pre].n + '» بنفس المبلغ في هذا الشهر: غالباً هذي نفس العملية';", "pre = 'd:i:' + L.it; why = '';")], u(LINK_KNOWS)),
    ('sheet: no total on the option', S, [("(l.t > 0 ? ' — ' + fm(l.t)", "(false ? ' — ' + fm(l.t)")], u(NOT_YET)),
    ('sheet: the option says the item amount is 0', S, [("(l.a > 0 ? 'أساسي ' + fm(l.a) + ' + ' : '')", "'أساسي ' + fm(l.a) + ' + '")], u(NO_OWN)),
    ('sheet: the option shows the total as what is linked', S, [("'مرتبط ' + fm(l.open)", "'مرتبط ' + fm(l.t)")], u(NOT_YET)),
    ('sheet: the option shows the own amount as the total', S, [("' — ' + fm(l.t) + ' ('", "' — ' + fm(l.a) + ' ('")], u(NOT_YET)),
    ('sheet: the option shows the total as the own amount', S, [("'أساسي ' + fm(l.a)", "'أساسي ' + fm(l.t)")], u(NOT_YET)),
    ('sheet: the amount of the item is always its own', S, [("return x ? (x.open > 0.004 && smsKidsMode(+x.a || 0, x.open, am) === 'with' ? x.t : +x.a || 0) : 0;", "return x ? +x.a || 0 : 0;")], u(MORE)),
    ('sheet: the amount of the item is always the total', S, [("return x ? (x.open > 0.004 && smsKidsMode(+x.a || 0, x.open, am) === 'with' ? x.t : +x.a || 0) : 0;", "return x ? x.t : 0;")], u(LESS_KIDS)),
    ('sheet: the amount of the item is the total even for the item alone', S, [("(x.open > 0.004 && smsKidsMode(+x.a || 0, x.open, am) === 'with' ? x.t : +x.a || 0)", "(x.open > 0.004 ? x.t : +x.a || 0)")], u(LESS_KIDS)),
    ('sheet: a line for an item with nothing open under it', S, [("if (!x || !(x.open > 0.004)) return '';", "if (!x) return '';")], u(OWN_WAY)),
    ('sheet: the line names what was paid on its own too', S, [("ko = smsKidsOf(b, Y, x.id).filter(function (k) { return !k.paid; });", "ko = smsKidsOf(b, Y, x.id);")], u(ONE_PAID)),
    ('sheet: three are named', S, [("nm = ko.length <= 2 ?", "nm = ko.length <= 3 ?")], u(BOTH)),
    ('sheet: the line does not say what they add up to', S, [("smsCountOf(ko.length, smsRowWord) + ' (' + fm(x.open) + ')'", "smsCountOf(ko.length, smsRowWord)")], u(BOTH)),
    ('sheet: the line does not say how much each is', S, [("k.n + ' (' + fm(k.a) + ')'", "k.n")], u(NOT_YET)),
    ('sheet: no «and» between two', S, [(".join(' و') : smsCountOf(ko.length, smsRowWord)", ".join('، ') : smsCountOf(ko.length, smsRowWord)")], u(LINES)),
    ('sheet: the line says the opposite of what will be ticked', S, [("if (smsKidsMode(+x.a || 0, x.open, am) !== 'with') return", "if (smsKidsMode(+x.a || 0, x.open, am) === 'with') return")], u(NOT_YET)),
    ('sheet: the new amount of the item is the whole amount', S, [("newOwn = Math.max(0, smsRound(am - x.open));", "newOwn = am;")], u(MORE)),
    ('sheet: the line always says the item amount changes', S, [("Math.abs(newOwn - (+x.a || 0)) > 0.004 ? ' والأساسي يصير '", "true ? ' والأساسي يصير '")], u(NOT_YET)),
    ('sheet: the line never says the item amount changes', S, [("Math.abs(newOwn - (+x.a || 0)) > 0.004 ? ' والأساسي يصير '", "false ? ' والأساسي يصير '")], u(MORE)),
    ('sheet: the line is never shown', S, [("$('smkids').style.display = kl ? 'block' : 'none';", "$('smkids').style.display = 'none';")], u(NOT_YET)),
    ('sheet: no line is made', S, [("kl = isI ? kidsLine(v, am) : isA ? paidLine(v, am) : ''", "kl = ''")], u(NOT_YET)),
    ('sheet: what could be carried is counted from the item amount', S, [("cell = isI ? cellAmt(v, am) : 0,", "cell = isI && itemOf(v) ? +itemOf(v).a || 0 : 0,")], u(MORE)),
    ('sheet: what is carried is counted from the item amount', S, [("o.carry = smsRound(amt - cellAmt(v, amt));", "o.carry = smsRound(amt - (itemOf(v) ? +itemOf(v).a || 0 : 0));")], u(MORE)),
    ('words: the reason an amount in between waits is changed', S, [("kids: 'المبلغ ما يطابق البند لحاله ولا مع البنود المرتبطة تحته',", "kids: 'المبلغ ما يطابق',")], u(BETWEEN)),
]

if __name__ == '__main__':
    mutlib.run_all(MUTANTS, PURE, 'kids')
