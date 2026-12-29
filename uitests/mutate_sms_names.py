#!/usr/bin/env python3
"""Deliberate breakages of the 1.16.3 code: a bank message and the item that has the same name («STC» the open item of 700 and the two messages of 644 and 59.94), the paid item that
takes one more message (the Claude subscription 100 that becomes 88.07, or 644 + 59.94), the mark of what the messages made (D.sms.setl), «add all», and the tidy-up of the lines
that are already in her months. Each one must make a test fail.

Same engine as the other mutate_*.py scripts (see mutlib.py), plus
  N:names           node tests of the pure functions (tests/sms-names.test.js)
  U:names[:text]    browser tests in the real page (uitests/sms-names.ui.test.js); the text is a piece of the section name that should catch the breakage
                    (it has no colon), and the whole file runs before a breakage is called alive

    python3 -I uitests/mutate_sms_names.py            all breakages
    python3 -I uitests/mutate_sms_names.py 3 7        only these numbers
    python3 -I uitests/mutate_sms_names.py --check    only prove that every piece to break is found exactly once
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mutlib  # noqa: E402

mutlib.NODE_TESTS['names'] = 'sms-names.test.js'
mutlib.UI_TESTS['names'] = 'sms-names.ui.test.js'

S = 'sms.js'
PURE = ['N:names']

# a piece of the name of a section of uitests/sms-names.ui.test.js (without a colon)
F_OPEN = 'the review chooses the open item'
F_WORD = 'a whole word of the name of the item is enough'
F_PART = 'a part of a word is not a name'
F_SECOND = 'the second message of the same name is added to the paid item'
F_HINT = 'the hint follows the amount she types'
F_HAND = 'an item she ticked herself is set to what the bank took'
F_SAME = 'the same name and the same amount is the payment that is already there'
F_BYHAND = 'chosen by hand for a message that has no name of an item'
F_LINKMADE = 'a link made from the choice finds the item next time'
F_LINKPAID = 'a link on a paid item chooses it in the review'
F_BULK = 'settles the item, adds the second message on top'
F_BULK2 = 'leaves the item she ticked herself for her to decide'
F_SWITCH = 'the switch leaves a message that has the name of an item to her'
F_MARK = 'an item ticked by a link leaves the mark and undo takes it away'
F_WAIT = 'the second message waits for her, and the review adds it'
F_TIDY = 'lines made from messages are folded into the open item'
F_STALE = 'nothing is folded when she changed a line after the sheet was opened'
F_LEFT = 'a month that is closed is left alone'
F_CLOSED = 'the name is not used and no paid item is offered'
F_BAD = 'bad saved data'
F_PUT = 'a paid item that changed after the sheet was opened'
F_CUR = 'another currency'
F_TOGETHER = 'cannot take the message'
F_CLOSEDBULK = 'still adds a message with the name of a paid item as a new expense'
F_NOTOFFERED = 'an item the sheet does not offer is not chosen'
F_NOMARK = 'an item that keeps nothing of its own leaves no mark'
F_COUNTS = 'says how many messages wait for her and never adds the same payment twice'
F_NOTHING = 'closes when there is nothing to tidy'
F_UNDOCLOSED = 'undo never touches a closed month, even when the entry points at one'
F_OTHERWAY = 'the month changed in some other way'


def u(text):
    return ['N:names', 'U:names:' + text]


def R(old, new):
    return [(old, new)]


# the line of the checks of a message that makes a line of the month a «line from a bank message» (one place, so each breakage of it is unique)
FOLD_LINE = "if (!Array.isArray(q) || !q[2] || !(+q[1] > 0) || typeof q[4] !== 'string' || q[4].indexOf('رسالة بنك') !== 0) return;"
FOLD_LINK = "if ((q[6] != null && q[6] !== '') || (q[10] != null && q[10] !== '') || q[8] === 'debt') return;"
NAME_PAID = "if (p.cur !== 'SAR' || !(p.amt > 0) || !Array.isArray(cell) || cell[2] || !(+cell[0] > 0)) return null;"
APPLY_A = "if (!Array.isArray(aold) || !aold[1] || aold[2] || !(+aold[0] > 0)) return { ok: false, msg: 'البند ما عاد مدفوع بنفسه، افتحي الرسالة من جديد' };"
STALE = "return !h || h.own !== g.own || h.lines.length !== g.lines.length || h.lines.some(function (l, i) { return l.ix !== g.lines[i].ix || l.n !== g.lines[i].n || l.a !== g.lines[i].a; });"
UNDO_ITEM = "    if (e.r.setl) smsSetlUndo(e.r.setl);\n  } else if (t === 'fold') {"
UNDO_FOLD = "    if (e.r.setl) smsSetlUndo(e.r.setl);\n    s.alog.splice(i, 1);"
OK_FOLD = "if (t === 'fold') return !!r && typeof r === 'object' && Array.isArray(r.cells) && r.cells.length === 1 && smsCellOk(r.cells[0]) && Array.isArray(r.lines) && r.lines.length >= 1 && r.lines.length <= SMS_FOLD_MAX &&\n    r.lines.every(smsFoldLineOk) && (r.setl === undefined || smsSetlRefOk(r.setl));"
LINE_OK = "return !!q && typeof q === 'object' && smsNum(q.ix) && q.ix >= 0 && q.ix < 5000 && Array.isArray(q.row) && q.row.length >= 3 && q.row.length <= 14 &&\n    q.row.every(function (c) { return typeof c === 'string' ? c.length <= 300 : smsNum(c); });"


def okfold(old, new):
    assert OK_FOLD.count(old) == 1, old
    return R(OK_FOLD, OK_FOLD.replace(old, new))


def lineok(old, new):
    assert LINE_OK.count(old) == 1, old
    return R(LINE_OK, LINE_OK.replace(old, new))


def fl(old, new):
    assert FOLD_LINE.count(old) == 1, old
    return R(FOLD_LINE, FOLD_LINE.replace(old, new))


def fk(old, new):
    assert FOLD_LINK.count(old) == 1, old
    return R(FOLD_LINK, FOLD_LINK.replace(old, new))


def npd(old, new):
    assert NAME_PAID.count(old) == 1, old
    return R(NAME_PAID, NAME_PAID.replace(old, new))


def aa(old, new):
    assert APPLY_A.count(old) == 1, old
    return R(APPLY_A, APPLY_A.replace(old, new))


def st(old, new):
    assert STALE.count(old) == 1, old
    return R(STALE, STALE.replace(old, new))


MUTANTS = [
    # ================= the item with the name of the message =================
    ('item: an item of an occasion can be matched', S, R("  if (String(it.id).indexOf('ev_') === 0) return false;\n", ""), PURE),
    ('item: an item stopped in or before this month can be matched', S, R("  if (b && it.rt != null && b.y * 12 + b.m - 1 >= it.rt) return false;\n", ""), PURE),
    ('item: an item stopped in this very month can be matched', S, R("b.y * 12 + b.m - 1 >= it.rt) return false;", "b.y * 12 + b.m - 1 > it.rt) return false;"), PURE),
    ('item: something that is not an item is not skipped', S, R("  if (!it || typeof it !== 'object' || typeof it.n !== 'string' ||", "  if (typeof it.n !== 'string' ||"), PURE),
    ('name: one letter is a name', S, R("|| w.length < 2) return null;\n  items.forEach", "|| w.length < 1) return null;\n  items.forEach"), PURE),
    ('name: no month is an error', S, R("if (!d || typeof d !== 'object' || !Array.isArray(items) || w.length < 2) return null;", "if (!Array.isArray(items) || w.length < 2) return null;"), PURE),
    ('name: no items is an error', S, R("if (!d || typeof d !== 'object' || !Array.isArray(items) || w.length < 2) return null;", "if (!d || typeof d !== 'object' || w.length < 2) return null;"), PURE),
    ('name: the whole name is not preferred to a word of a name', S, R("if (n === w) ex.push(it); else if (", "if (false) ex.push(it); else if ("), PURE),
    ('name: a word of two letters is a word of a name', S, R("else if (w.length >= 3 && smsWordIn(w, it.n)) pa.push(it);", "else if (smsWordIn(w, it.n)) pa.push(it);"), PURE),
    ('name: part of a word is a word', S, R("else if (w.length >= 3 && smsWordIn(w, it.n)) pa.push(it);", "else if (w.length >= 3 && n.indexOf(w) >= 0) pa.push(it);"), PURE),
    ('name: two items with the same whole name are one', S, R("hit = ex.length ? (ex.length === 1 ? ex[0] : null) :", "hit = ex.length ? ex[0] :"), PURE),
    ('name: two items with the same word are one', S, R(": (pa.length === 1 ? pa[0] : null);", ": pa[0];"), PURE),
    ('name: a whole name and a word of another name are one guess', S, R("hit = ex.length ? (ex.length === 1 ? ex[0] : null) : (pa.length === 1 ? pa[0] : null);", "hit = (ex.length + pa.length) === 1 ? (ex[0] || pa[0]) : null;"), PURE),
    ('name: a month with no cells is an error', S, R("  if (!hit) return null;\n  cells = d.v && typeof d.v === 'object' ? d.v : {};", "  if (!hit) return null;\n  cells = d.v;"), PURE),
    ('name: the paid mark is not told', S, R("paid: Array.isArray(e) && e[1] ? 1 : 0, a:", "paid: 0, a:"), PURE),
    ('name: the amount is not told', S, R("a: Array.isArray(e) ? +e[0] || 0 : 0 };", "a: 0 };"), PURE),
    ('name: money coming in has a name', S, R("if (!p || typeof p !== 'object' || p.kind !== 'out') return null;", "if (!p || typeof p !== 'object') return null;"), PURE),
    # ================= what the messages made of a paid item =================
    ('mark: the month is not in the key', S, R("function smsSetlKey(b, id) { return b.y + ':' + b.m + ':' + id; }", "function smsSetlKey(b, id) { return b.y + ':' + id; }"), PURE),
    ('mark: the year is not in the key', S, R("function smsSetlKey(b, id) { return b.y + ':' + b.m + ':' + id; }", "function smsSetlKey(b, id) { return b.m + ':' + id; }"), PURE),
    ('mark: an item that is not paid is made by messages', S, R("!Array.isArray(cell) || !cell[1]) return false;", "!Array.isArray(cell)) return false;"), PURE),
    ('mark: any amount counts as made by messages', S, R("return smsNum(v) && smsNum(+cell[0]) && Math.abs(v - +cell[0]) < 0.005;", "return smsNum(v);"), PURE),
    ('mark: an amount a half riyal away counts', S, R("&& Math.abs(v - +cell[0]) < 0.005;", "&& Math.abs(v - +cell[0]) < 0.5;"), PURE),
    ('mark: a thousandth is a change', S, R("&& Math.abs(v - +cell[0]) < 0.005;", "&& Math.abs(v - +cell[0]) < 0.0005;"), PURE),
    ('mark: no memory is an error', S, R("if (!setl || typeof setl !== 'object' || !b || !Array.isArray(cell) || !cell[1]) return false;", "if (!b || !Array.isArray(cell) || !cell[1]) return false;"), PURE),
    ('put on it: the amount is always added', S, R("return smsRound(add ? old + amt : amt);", "return smsRound(old + amt);"), PURE),
    ('put on it: the amount is always the bank amount', S, R("return smsRound(add ? old + amt : amt);", "return smsRound(amt);"), PURE),
    ('put on it: the amount is not rounded', S, R("return smsRound(add ? old + amt : amt);", "return add ? old + amt : amt;"), PURE),
    ('put on it: no cell is an error', S, R("var old = Array.isArray(cell) ? +cell[0] || 0 : 0;", "var old = +cell[0];"), PURE),
    ('paid items: an item that is not paid is offered', S, R("if (Array.isArray(e) && e[1] && !e[2] && +e[0] > 0) out.push(", "if (Array.isArray(e) && !e[2] && +e[0] > 0) out.push("), PURE),
    ('paid items: an item paid together with another is offered', S, R("if (Array.isArray(e) && e[1] && !e[2] && +e[0] > 0) out.push(", "if (Array.isArray(e) && e[1] && +e[0] > 0) out.push("), PURE),
    ('paid items: an item with nothing in it is offered', S, R("if (Array.isArray(e) && e[1] && !e[2] && +e[0] > 0) out.push(", "if (Array.isArray(e) && e[1] && !e[2] && +e[0] >= 0) out.push("), PURE),
    ('paid items: an item with less than nothing in it is offered', S, R("if (Array.isArray(e) && e[1] && !e[2] && +e[0] > 0) out.push(", "if (Array.isArray(e) && e[1] && !e[2]) out.push("), PURE),
    ('paid items: a stopped item is offered', S, R("    if (!smsItemOk(it, b)) return;\n    e = cells[it.id];", "    e = cells[it.id];"), PURE),
    ('paid items: no month is an error', S, R("function smsPaidItems(d, items, b) {\n  var out = [], cells;\n  if (!d || typeof d !== 'object' || !Array.isArray(items)) return out;\n  cells", "function smsPaidItems(d, items, b) {\n  var out = [], cells;\n  if (!Array.isArray(items)) return out;\n  cells"), PURE),
    ('paid items: a month with no cells is an error', S, R("function smsPaidItems(d, items, b) {\n  var out = [], cells;\n  if (!d || typeof d !== 'object' || !Array.isArray(items)) return out;\n  cells = d.v && typeof d.v === 'object' ? d.v : {};", "function smsPaidItems(d, items, b) {\n  var out = [], cells;\n  if (!d || typeof d !== 'object' || !Array.isArray(items)) return out;\n  cells = d.v;"), PURE),
    # ================= the lines made from bank messages that have an open item with their name =================
    ('tidy: something that is not a line is not skipped', S, fl("!Array.isArray(q) || ", ""), PURE),
    ('tidy: a line that is not paid is folded', S, fl("|| !q[2] ", ""), PURE),
    ('tidy: a line with nothing in it is folded', S, fl("|| !(+q[1] > 0) ", ""), PURE),
    ('tidy: a line she wrote herself is folded', S, fl("|| typeof q[4] !== 'string' || q[4].indexOf('رسالة بنك') !== 0)", ")"), PURE),
    ('tidy: a note that only mentions a bank message is a message', S, fl("q[4].indexOf('رسالة بنك') !== 0)", "q[4].indexOf('رسالة بنك') < 0)"), PURE),
    ('tidy: the payment of an installment plan is folded', S, fk("(q[6] != null && q[6] !== '') || ", ""), PURE),
    ('tidy: a line linked under an item is folded', S, fk("(q[10] != null && q[10] !== '') || ", ""), PURE),
    ('tidy: the repayment of a loan is folded', S, fk(" || q[8] === 'debt')", ")"), PURE),
    ('tidy: a line undo could not put back is folded', S, R("    if (!smsFoldLineOk({ ix: ix, row: q })) return;   /* what undo cannot put back is not folded */\n", ""), PURE),
    ('tidy: a paid item is folded into', S, R("    if (!hit || hit.paid) return;", "    if (!hit) return;"), PURE),
    ('tidy: an item with something open under it is folded into', S, R("if (smsKidsIn(d, items, hit.id, b).some(function (k) { return !k.paid; })) {", "if (false) {"), PURE),
    ('tidy: the lines of one item have no end', S, R("if (g.skip || g.lines.length >= SMS_FOLD_MAX) return;", "if (g.skip) return;"), PURE),
    ('tidy: one line more than the end', S, R("if (g.skip || g.lines.length >= SMS_FOLD_MAX) return;", "if (g.skip || g.lines.length > SMS_FOLD_MAX) return;"), PURE),
    ('tidy: the sum is not rounded', S, R("g.sum = smsRound(g.lines.reduce(function (t, l) { return t + l.a; }, 0));", "g.sum = g.lines.reduce(function (t, l) { return t + l.a; }, 0);"), PURE),
    ('tidy: the amount of the item is not told', S, R("g = by[String(hit.id)] = { id: hit.id, n: hit.n, own: hit.a, sum: 0, lines: [] };", "g = by[String(hit.id)] = { id: hit.id, n: hit.n, own: 0, sum: 0, lines: [] };"), PURE),
    ('tidy: an item that is left alone is offered', S, R("if (g && !g.skip && g.lines.length) {", "if (g && g.lines.length) {"), PURE),
    # ================= the suggestion =================
    ('suggestion: a closed month uses the name', S, R("if (!d || fxLocked(b.y, b.m)) return null;\n  nm = smsNameItem(p, d, Y.items, b);", "if (!d) return null;\n  nm = smsNameItem(p, d, Y.items, b);"), u(F_CLOSEDBULK)),
    ('suggestion: the name is not used at all', S, R("  var nsg = smsNameSug(p, links, b);\n  if (nsg) return nsg;", "  var nsg = null;\n  if (nsg) return nsg;"), u(F_OPEN)),
    ('suggestion: a learned class beats the name', S, R("  if (nsg) return nsg;\n  if (mp && mp.t === 'x')", "  if (nsg && !(mp && mp.t === 'x')) return nsg;\n  if (mp && mp.t === 'x')"), u('a learned class')),
    ('suggestion: the amount of another item beats the name', S, R("  if (nsg) return nsg;\n  if (mp && mp.t === 'x')", "  if (nsg && !links.some(function (l) { return l.a > 0 && Math.abs(l.a - p.amt) < 0.01 && String(l.id) !== String(nsg.id); })) return nsg;\n  if (mp && mp.t === 'x')"), u('the name beats the amount')),
    ('suggestion: a foreign currency goes on a paid item', S, npd("p.cur !== 'SAR' || ", ""), u(F_CUR)),
    ('suggestion: an item paid together with another takes the message', S, npd("|| cell[2] ", ""), u(F_TOGETHER)),
    ('suggestion: an item with nothing in it takes the message', S, npd("|| !(+cell[0] > 0)", ""), u(F_TOGETHER)),
    ('suggestion: the same amount is not the same payment', S, R("if (smsPaidAmts(d, Y.items, { id: nm.id }, b).some(function (a) { return Math.abs(a - p.amt) < 0.01; })) return { t: 'd',", "if (false) return { t: 'd',"), u(F_SAME)),
    ('suggestion: the same payment is put on the item', S, R("return { t: 'd', id: nm.id, why: why + ' وبنفس المبلغ المسجّل: غالباً هذي نفس العملية' };", "return { t: 'a', id: nm.id, add: true, why: why };"), u(F_SAME)),
    ('suggestion: the message always goes on top of the paid item', S, R("add: smsSetlOk(smsD().setl, b, nm.id, cell), why: why };", "add: true, why: why };"), u(F_HAND)),
    ('suggestion: the message never goes on top of the paid item', S, R("add: smsSetlOk(smsD().setl, b, nm.id, cell), why: why };", "add: false, why: why };"), u(F_SECOND)),
    ('suggestion: the reason has no name', S, R("why = 'نفس اسم بند «' + nm.n + '»';", "why = '';"), u(F_OPEN)),
    ('suggestion: an open item that cannot be chosen is chosen', S, R("return f ? { t: 'i', id: f.id, why: why } : null;", "return { t: 'i', id: nm.id, why: why };"), u(F_NOTOFFERED)),
    # ================= putting the message on a paid item =================
    ('put on: a closed month is changed', S, R("    if (lockd) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أغيّر مبلغ بند فيه.' };\n", ""), u(F_PUT)),
    ('put on: an item that is gone is changed', S, R("    if (!ait || !smsItemOk(ait, b)) return { ok: false, msg: 'البند ما عاد موجود' };\n", "    if (!ait) return { ok: false, msg: 'البند ما عاد موجود' };\n"), u(F_PUT)),
    ('put on: an item that is not paid is changed', S, aa("!aold[1] || ", ""), u(F_PUT)),
    ('put on: an item paid together with another is changed', S, aa(" aold[2] ||", ""), u(F_PUT)),
    ('put on: an item with nothing in it is changed', S, aa(" || !(+aold[0] > 0))", ")"), u(F_PUT)),
    ('put on: no amount is accepted', S, R("    if (!(o.amt > 0)) return { ok: false, msg: 'المبلغ بالريال مطلوب' };\n    var aadd", "    var aadd"), u(F_PUT)),
    ('put on: the amount always goes on top', S, R("anew = smsPaidTarget(aold, aadd, o.amt);", "anew = smsPaidTarget(aold, true, o.amt);"), u(F_HAND)),
    ('put on: the amount never goes on top', S, R("anew = smsPaidTarget(aold, aadd, o.amt);", "anew = smsPaidTarget(aold, false, o.amt);"), u(F_SECOND)),
    ('put on: the item is not paid after it', S, R("d.v[ait.id] = [anew, 1, aold[2] || 0];", "d.v[ait.id] = [anew, 0, aold[2] || 0];"), u(F_SECOND)),
    ('put on: the item stays marked as made by the app', S, R("    if (d.au) delete d.au[ait.id];\n    acell.now", "    acell.now"), u(F_PUT)),
    ('put on: the mark is the amount of the message', S, R("setl: smsSetlSet(b, ait.id, anew) } };", "setl: smsSetlSet(b, ait.id, o.amt) } };"), u(F_SECOND)),
    ('put on: no mark is written', S, R("r: { cells: [acell], setl: smsSetlSet(b, ait.id, anew) } };", "r: { cells: [acell] } };"), u(F_SECOND)),
    ('put on: the toast gives the amount of the message as the total', S, R("' على «' + ait.n + '» (صار ' + fm(anew) + ') ✓'", "' على «' + ait.n + '» (صار ' + fm(o.amt) + ') ✓'"), u(F_SECOND)),
    ('put on: the toast gives the new amount as the old one', S, R("(كان ' + fm(aold[0]) + ') ✓'", "(كان ' + fm(anew) + ') ✓'"), u(F_HAND)),
    ('item: an item ticked by a message leaves no mark', S, R("    if (d.v[id][0] > 0) rr.setl = smsSetlSet(b, it.id, d.v[id][0]);", ""), u(F_MARK)),
    ('item: an item with nothing in it leaves a mark', S, R("    if (d.v[id][0] > 0) rr.setl = smsSetlSet(b, it.id, d.v[id][0]);", "    rr.setl = smsSetlSet(b, it.id, d.v[id][0]);"), u(F_NOMARK)),
    # ================= the mark and its undo =================
    ('mark: bad saved data is not cleaned', S, R("  if (s.setl !== undefined) s.setl = smsSetlClean(s.setl);", ""), u(F_BAD)),
    ('mark: a list is the memory', S, R("if (!o || typeof o !== 'object' || Array.isArray(o)) return {};", "if (!o || typeof o !== 'object') return {};"), u(F_BAD)),
    ('mark: a key may have no item', S, R(r"/^\d{4}:\d{1,2}:.{1,60}$/.test(k)", r"/^\d{4}:\d{1,2}:.{0,60}$/.test(k)"), u(F_BAD)),
    ('mark: a key may have a year of two digits', S, R(r"/^\d{4}:\d{1,2}:.{1,60}$/.test(k)", r"/^\d{2,4}:\d{1,2}:.{1,60}$/.test(k)"), u(F_BAD)),
    ('mark: a key may have a month of three digits', S, R(r"/^\d{4}:\d{1,2}:.{1,60}$/.test(k)", r"/^\d{4}:\d{1,3}:.{1,60}$/.test(k)"), u(F_BAD)),
    ('mark: a key may have an item of 61 letters', S, R(r"/^\d{4}:\d{1,2}:.{1,60}$/.test(k)", r"/^\d{4}:\d{1,2}:.{1,61}$/.test(k)"), u(F_BAD)),
    ('mark: any text is an amount', S, R("smsNum(o[k]) && o[k] > 0)) delete o[k];", "o[k] > 0)) delete o[k];"), u(F_BAD)),
    ('mark: nothing is an amount', S, R("smsNum(o[k]) && o[k] > 0)) delete o[k];", "smsNum(o[k]) && o[k] >= 0)) delete o[k];"), u(F_BAD)),
    ('mark: a negative amount is an amount', S, R("smsNum(o[k]) && o[k] > 0)) delete o[k];", "smsNum(o[k]))) delete o[k];"), u(F_BAD)),
    ('mark: the memory has no end', S, R("  for (i = 0; i < ks.length - SMS_SETL_MAX; i++) delete o[ks[i]];\n", ""), u(F_BAD)),
    ('mark: the memory keeps one more than its end', S, R("var SMS_SETL_MAX = 150;", "var SMS_SETL_MAX = 151;"), u(F_BAD)),
    ('mark: the memory forgets the newest first', S, R("  for (i = 0; i < ks.length - SMS_SETL_MAX; i++) delete o[ks[i]];\n", "  for (i = SMS_SETL_MAX; i < ks.length; i++) delete o[ks[i]];\n"), u(F_BAD)),
    ('mark: a mark that is written again stays in its old place', S, R("delete o[k]; o[k] = val;", "o[k] = val;"), u(F_BAD)),
    ('mark: what it was before is not told', S, R("return { k: k, was: was, now: val };", "return { k: k, was: null, now: val };"), u(F_BAD)),
    ('mark: undo takes back a mark that changed since', S, R("|| Math.abs(o[u.k] - u.now) > 0.005) return;", ") return;"), u(F_BAD)),
    ('mark: undo takes the mark away when there was one before', S, R("if (u.was === null) delete o[u.k]; else o[u.k] = u.was;", "delete o[u.k];"), u(F_BAD)),
    ('mark: undo of an item does not take the mark away', S, R(UNDO_ITEM, "  } else if (t === 'fold') {"), u(F_MARK)),
    ('mark: a mark with a key of 81 letters is valid', S, R("typeof u.k === 'string' && u.k.length <= 80 &&", "typeof u.k === 'string' &&"), u(F_BAD)),
    ('mark: a mark that was text is valid', S, R("(u.was === null || smsNum(u.was)) && smsNum(u.now); }", "(u.was === null || u.was) && smsNum(u.now); }"), u(F_BAD)),
    ('mark: a mark that is now text is valid', S, R("(u.was === null || smsNum(u.was)) && smsNum(u.now); }", "(u.was === null || smsNum(u.was)); }"), u(F_BAD)),
    ('mark: a mark with a key that is not text is valid', S, R("typeof u.k === 'string' && u.k.length <= 80 &&", "u.k.length <= 80 &&"), u(F_BAD)),
    # ================= the review sheet =================
    ('review: a closed month offers the paid items', S, R("paidIts = lockd ? [] : smsPaidItems(Y.m[b.m], Y.items, b);", "paidIts = smsPaidItems(Y.m[b.m], Y.items, b);"), u(F_CLOSED)),
    ('review: no paid item is offered', S, R("paidIts = lockd ? [] : smsPaidItems(Y.m[b.m], Y.items, b);", "paidIts = [];"), u(F_BYHAND)),
    ('review: the paid item of the name is not chosen', S, R("sg.t === 'a' && paidItBy[String(sg.id)] ? 'a:' + sg.id : 'new', payWho = '';", "'new', payWho = '';"), u(F_SECOND)),
    ('review: the same payment is not chosen', S, R("sg.t === 'd' && paidBy['d:i:' + sg.id] ? 'd:i:' + sg.id : sg.t === 'a'", "sg.t === 'a'"), u(F_SAME)),
    ('review: a link on a paid item does not choose it', S, R("      else if (L.a === 'item' && paidItBy[String(L.it)]) pre = 'a:' + L.it;", ""), u(F_LINKPAID)),
    ('review: the group of paid items has another name', S, R('<optgroup label="على بند مدفوع (يتغيّر مبلغه)">', '<optgroup label="بنود">'), u(F_BYHAND)),
    ('review: a paid item is shown without its amount', S, R("'>' + esc(x.n) + ' — ' + fm(x.a) + '</option>'; }).join('') + '</optgroup>' : '') +\n      (mrows", "'>' + esc(x.n) + '</option>'; }).join('') + '</optgroup>' : '') +\n      (mrows"), u(F_BYHAND)),
    ('review: the paid item of the choice is not selected', S, R("(pre === 'a:' + x.id ? ' selected' : '') + '>' + esc(x.n) + ' — ' + fm(x.a)", "'' + '>' + esc(x.n) + ' — ' + fm(x.a)"), u(F_SECOND)),
    ('review: every paid item is said to be made by messages', S, R("return !!c && smsSetlOk(smsD().setl, b, x.id, c); }", "return !!c; }"), u(F_HAND)),
    ('review: no paid item is said to be made by messages', S, R("return !!c && smsSetlOk(smsD().setl, b, x.id, c); }", "return false; }"), u(F_SECOND)),
    ('review: the hint shows without an amount', S, R("if (!x || !(am > 0)) return '';", "if (!x) return '';"), u(F_HINT)),
    ('review: the hint adds the message to itself', S, R("fm(smsPaidTarget([x.a, 1, 0], true, am)) + '.'", "fm(am) + '.'"), u(F_SECOND)),
    ('review: the hint of a paid item she ticked says the old amount', S, R("'). مبلغه يصير ' + fm(am) + ' حسب البنك.';", "'). مبلغه يصير ' + fm(x.a) + ' حسب البنك.';"), u(F_HAND)),
    ('review: the hint is never shown', S, R("kl = isI ? kidsLine(v, am) : isA ? paidLine(v, am) : '';", "kl = isI ? kidsLine(v, am) : '';"), u(F_HINT)),
    ('review: the button of a paid item says the same as a tick', S, R("isA ? (paidAdds(paidOf(v)) ? 'زيادتها على البند' : 'تعديل مبلغ البند') : isI || isP", "isI || isA || isP"), u(F_SECOND)),
    ('review: the button of an item made by messages says «set»', S, R("(paidAdds(paidOf(v)) ? 'زيادتها على البند' : 'تعديل مبلغ البند')", "(paidAdds(paidOf(v)) ? 'تعديل مبلغ البند' : 'تعديل مبلغ البند')"), u(F_SECOND)),
    ('review: the button of an item she ticked says «add»', S, R("(paidAdds(paidOf(v)) ? 'زيادتها على البند' : 'تعديل مبلغ البند')", "(paidAdds(paidOf(v)) ? 'زيادتها على البند' : 'زيادتها على البند')"), u(F_HAND)),
    ('review: a paid item cannot be chosen at all', S, R("isA = v.indexOf('a:') === 0,", "isA = false,"), u(F_SECOND)),
    ('review: a link cannot be made from a paid item', S, R("if (v.indexOf('a:') === 0) { var xa = paidOf(v); return xa ? { a: 'item', it: xa.id, itn: xa.n } : null; }", "if (v.indexOf('a:') === 0) { return null; }"), u(F_LINKMADE)),
    ('review: the link of a paid item has no name', S, R("return xa ? { a: 'item', it: xa.id, itn: xa.n } : null; }", "return xa ? { a: 'item', it: xa.id } : null; }"), u(F_LINKMADE)),
    ('review: the link of a paid item is another kind', S, R("return xa ? { a: 'item', it: xa.id, itn: xa.n } : null; }", "return xa ? { a: 'new', nm: xa.n, c: 1, g: 'other' } : null; }"), u(F_LINKMADE)),
    # ================= «add all» =================
    ('bulk: the message of the same payment is added', S, R("if (ns.t === 'd' || (ns.t === 'a' && !ns.add)) { sk.name++; return; }", "if (ns.t === 'a' && !ns.add) { sk.name++; return; }"), u(F_COUNTS)),
    ('bulk: the message on an item she ticked is added', S, R("if (ns.t === 'd' || (ns.t === 'a' && !ns.add)) { sk.name++; return; }", "if (ns.t === 'd') { sk.name++; return; }"), u(F_COUNTS)),
    ('bulk: a message on a paid item is not counted as waiting', S, R("if (ns.t === 'd' || (ns.t === 'a' && !ns.add)) { sk.name++; return; }", ""), u(F_COUNTS)),
    ('bulk: the line that says what waits is gone', S, R("  if (sk.name) skipLines.push(sk.name + ' ' + smsMsgWord(sk.name) + ' باسم بند مدفوع عندك، وتحتاج اختيارك');\n", ""), u(F_COUNTS)),
    ('bulk: the same payment is applied', S, R("      if (sg.t === 'd' || (sg.t === 'a' && !sg.add)) { rest.push(p); return; }", "      if (sg.t === 'a' && !sg.add) { rest.push(p); return; }"), u(F_COUNTS)),
    ('bulk: the message on an item she ticked is applied', S, R("      if (sg.t === 'd' || (sg.t === 'a' && !sg.add)) { rest.push(p); return; }", "      if (sg.t === 'd') { rest.push(p); return; }"), u(F_COUNTS)),
    ('bulk: a message on a paid item is added as a new line', S, R(" else if (sg.t === 'a') o.v = 'a:' + sg.id;", ""), u(F_BULK)),
    ('bulk: the toast does not say what waits', S, R("var held = sk.name + rest.length;", "var held = rest.length;"), u(F_BULK)),
    ('bulk: the toast always says something waits', S, R("(held ? ' وبقي ' + held + ' تنتظر قرارك' : '')", "(' وبقي ' + held + ' تنتظر قرارك')"), u(F_BULK)),
    # ================= the switch that adds by itself =================
    ('switch: a message with the name of an item is added by itself', S, R("  var nsg = smsNameSug(p, links, b);\n  if (nsg) return nsg;", "  var nsg = null;\n  if (nsg) return nsg;"), u(F_SWITCH)),
    # ================= the tidy-up in the month =================
    ('tidy page: a closed month shows the card', S, R("if (!Y || !d || fxLocked(y, M)) return [];", "if (!Y || !d) return [];"), u(F_LEFT)),
    ('tidy page: the card is shown with nothing to tidy', S, R("  var g = smsFoldView(), one = g.length === 1;\n  if (!g.length) return '';", "  var g = smsFoldView(), one = g.length === 1;"), u(F_TIDY)),
    ('tidy page: the card is never shown', S, R("  return top + mid + smsFoldCard() + h;", "  return top + mid + h;"), u(F_TIDY)),
    ('tidy page: the card does nothing', S, R("if (b.dataset.smsFold !== undefined) smsFoldSheet();", ""), u(F_TIDY)),
    ('tidy page: the sheet opens with nothing to tidy', S, R("  if (!g.length) { closeSh(); render(); return; }\n  snap", "  snap"), u(F_NOTHING)),
    ('tidy page: a closed month is tidied', S, R("if (!d || fxLocked(y, M)) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أضم فيه.' };", "if (!d) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أضم فيه.' };"), u(F_OTHERWAY)),
    ('tidy page: nothing at all is tidied', S, R("  if (!snap.length || snap.some(function (g) {", "  if (snap.some(function (g) {"), u(F_OTHERWAY)),
    ('tidy page: an item that changed since the sheet opened is tidied', S, st(" || h.own !== g.own", ""), u(F_OTHERWAY)),
    ('tidy page: a line that was deleted since is tidied', S, st(" || h.lines.length !== g.lines.length", ""), u(F_OTHERWAY)),
    ('tidy page: a line that moved since is tidied', S, st("return l.ix !== g.lines[i].ix || ", "return "), u(F_OTHERWAY)),
    ('tidy page: a line that was renamed since is tidied', S, st(" || l.n !== g.lines[i].n", ""), u(F_OTHERWAY)),
    ('tidy page: a line that changed amount since is tidied', S, st(" || l.a !== g.lines[i].a;", ";"), u(F_STALE)),
    ('tidy page: an item that is gone since is tidied', S, st("return !h || ", "return "), u(F_OTHERWAY)),
    ('tidy page: the item is not paid after it', S, R("cell = [g.sum, 1, old ? old[2] || 0 : 0], e;", "cell = [g.sum, 0, old ? old[2] || 0 : 0], e;"), u(F_TIDY)),
    ('tidy page: the item gets the amount it had', S, R("cell = [g.sum, 1, old ? old[2] || 0 : 0], e;", "cell = [old ? old[0] : 0, 1, old ? old[2] || 0 : 0], e;"), u(F_TIDY)),
    ('tidy page: the item stays marked as made by the app', S, R("    if (d.au) delete d.au[g.id];\n    g.lines", "    g.lines"), u(F_TIDY)),
    ('tidy page: the lines stay in the month', S, R("d.x.splice(l.ix, 1); });\n    e = {", " });\n    e = {"), u(F_TIDY)),
    ('tidy page: the lines are taken out from the first', S, R(".sort(function (a, c) { return c.ix - a.ix; }).forEach(function (l) { d.x.splice(l.ix, 1); });", ".sort(function (a, c) { return a.ix - c.ix; }).forEach(function (l) { d.x.splice(l.ix, 1); });"), u(F_TIDY)),
    ('tidy page: the entry cannot be undone', S, R("sub: 'bill' }, y: y, m: M, n: g.n, a: g.sum, k: 'ضم عمليات', at: Date.now(), u: 1, t: 'fold',", "sub: 'bill' }, y: y, m: M, n: g.n, a: g.sum, k: 'ضم عمليات', at: Date.now(), u: 1, t: 'new',"), u(F_TIDY)),
    ('tidy page: the entry is shown to her as new', S, R("k: 'ضم عمليات', at: Date.now(), u: 1, t: 'fold',", "k: 'ضم عمليات', at: Date.now(), u: 0, t: 'fold',"), u(F_TIDY)),
    ('tidy page: the lines are not kept for undo', S, R("r: { cells: [{ y: y, m: M, id: g.id, was: old, au: au, now: cell.slice() }], lines: rows, setl:", "r: { cells: [{ y: y, m: M, id: g.id, was: old, au: au, now: cell.slice() }], lines: rows.slice(0, 1), setl:"), u(F_TIDY)),
    ('tidy page: the item is not marked as made by messages', S, R("lines: rows, setl: smsSetlSet(b, g.id, g.sum) } };", "lines: rows } };"), u(F_TIDY)),
    ('tidy page: the entries are not written in the list', S, R("  s.alog = (s.alog || []).concat(entries).slice(-SMS_AUTO_KEEP);\n  return { ok: true, msg: 'ضممت '", "  return { ok: true, msg: 'ضممت '"), u(F_TIDY)),
    ('tidy page: the toast counts the items as lines', S, R("'ضممت ' + nl + ' ' + smsOpsWord(nl)", "'ضممت ' + snap.length + ' ' + smsOpsWord(nl)"), u(F_TIDY)),
    ('tidy page: the card says the item is counted once', S, R("'ضمّها في البند ينحسب مرة وحدة (' + fm(g[0].sum) + ').'", "'ضمّيها في البند وينحسب مرة وحدة.'"), u(F_TIDY)),
    # ================= undo of the tidy-up =================
    ('undo tidy: an item that changed since is overwritten', S, R("|| JSON.stringify(fdd.v[fc.id]) !== JSON.stringify(fc.now)) return gone;", ") return gone;"), u(F_TIDY)),
    ('undo tidy: a closed month is changed', S, R("if (!fdd || fxLocked(fc.y, fc.m) || JSON.stringify", "if (!fdd || JSON.stringify"), u(F_UNDOCLOSED)),
    ('undo tidy: the lines come back from the last', S, R(".sort(function (a1, a2) { return a1.ix - a2.ix; })", ".sort(function (a1, a2) { return a2.ix - a1.ix; })"), u(F_TIDY)),
    ('undo tidy: the lines do not come back', S, R("fdd.x.splice(Math.min(l.ix, fdd.x.length), 0, l.row.slice()); });\n    if (fc.was)", " });\n    if (fc.was)"), u(F_TIDY)),
    ('undo tidy: the item does not come back as it was', S, R("if (fc.was) fdd.v[fc.id] = fc.was.slice(); else delete fdd.v[fc.id];\n    if (fc.au)", "delete fdd.v[fc.id];\n    if (fc.au)"), u(F_TIDY)),
    ('undo tidy: the item is not marked as made by the app again', S, R("    if (fc.au) { fdd.au = fdd.au || {}; fdd.au[fc.id] = 1; }\n    if (e.r.setl)", "    if (e.r.setl)"), u(F_TIDY)),
    ('undo tidy: the mark is not taken away', S, R(UNDO_FOLD, "    s.alog.splice(i, 1);"), u(F_TIDY)),
    ('undo tidy: the entry stays in the list', S, R("    s.alog.splice(i, 1);\n    save();\n    return { ok: true, msg: 'رجّعت البند والعمليات زي ما كانوا ✓' };", "    save();\n    return { ok: true, msg: 'رجّعت البند والعمليات زي ما كانوا ✓' };"), u(F_TIDY)),
    ('undo tidy: the lines go back to the review as messages', S, R("    s.alog.splice(i, 1);\n    save();\n    return { ok: true, msg: 'رجّعت البند", "    s.pend.push(e.p);\n    s.alog.splice(i, 1);\n    save();\n    return { ok: true, msg: 'رجّعت البند"), u(F_TIDY)),
    ('undo tidy: the list does not say what undo does for them', S, R("(al.some(function (x) { return x.t === 'fold'; }) ? '<p class=\"mut\">واللي ضممتها في بند: «تراجع» ترجّع البند والعمليات زي ما كانوا.</p>' : '')", "''"), u(F_TIDY)),
    ('undo tidy: the list always says what undo does for them', S, R("(al.some(function (x) { return x.t === 'fold'; }) ? '<p class=\"mut\">واللي ضممتها", "(true ? '<p class=\"mut\">واللي ضممتها"), u(F_MARK)),
    # ================= saved entries of the undo list =================
    ('saved: a tidy-up entry with no rows is valid', S, okfold("Array.isArray(r.cells) && r.cells.length === 1 && smsCellOk(r.cells[0])", "Array.isArray(r.cells) && smsCellOk(r.cells[0])"), u(F_BAD)),
    ('saved: a tidy-up entry with more than one item is valid', S, okfold("r.cells.length === 1 && ", "r.cells.length >= 1 && "), u(F_BAD)),
    ('saved: a tidy-up entry with no lines is valid', S, okfold("r.lines.length >= 1 &&", ""), u(F_BAD)),
    ('saved: a tidy-up entry with too many lines is valid', S, okfold(" && r.lines.length <= SMS_FOLD_MAX &&\n", " &&\n"), u(F_BAD)),
    ('saved: a tidy-up entry with a bad line is valid', S, okfold("    r.lines.every(smsFoldLineOk) && ", "    "), u(F_BAD)),
    ('saved: a tidy-up entry with a bad mark is valid', S, okfold("(r.setl === undefined || smsSetlRefOk(r.setl))", "true"), u(F_BAD)),
    ('saved: a tidy-up entry must have a mark', S, okfold("(r.setl === undefined || smsSetlRefOk(r.setl))", "smsSetlRefOk(r.setl)"), u(F_BAD)),
    ('saved: an entry of an item with a bad mark is valid', S, R("r.cells.every(smsCellOk) && (r.setl === undefined || smsSetlRefOk(r.setl)) &&\n    (r.kids", "r.cells.every(smsCellOk) &&\n    (r.kids"), u(F_BAD)),
    ('saved: a tidy-up entry of money coming in is valid', S, R("loan: 'in', pay: 'out', sal: 'in', skip: '', fold: 'out' };", "loan: 'in', pay: 'out', sal: 'in', skip: '', fold: '' };"), u(F_BAD)),
    ('saved: a row with a place that is not a number is valid', S, lineok("smsNum(q.ix) && ", ""), u(F_BAD)),
    ('saved: a row with a place below nothing is valid', S, lineok("q.ix >= 0 && ", ""), u(F_BAD)),
    ('saved: a row with a place of 5000 is valid', S, lineok("q.ix < 5000 &&", "q.ix <= 5000 &&"), u(F_BAD)),
    ('saved: a row with a place far away is valid', S, lineok(" q.ix < 5000 &&", ""), u(F_BAD)),
    ('saved: a row that is not a list is valid', S, lineok(" Array.isArray(q.row) &&", ""), u(F_BAD)),
    ('saved: a row with two columns is valid', S, lineok("q.row.length >= 3 && ", ""), u(F_BAD)),
    ('saved: a row with 15 columns is valid', S, lineok("q.row.length <= 14 &&", "q.row.length <= 15 &&"), u(F_BAD)),
    ('saved: a row with too many columns is valid', S, lineok(" && q.row.length <= 14", ""), u(F_BAD)),
    ('saved: a text of 301 letters in a row is valid', S, lineok("c.length <= 300 :", "c.length <= 301 :"), u(F_BAD)),
    ('saved: a text of any length in a row is valid', S, lineok("c.length <= 300 :", "true :"), u(F_BAD)),
    ('saved: something that is not text or a number in a row is valid', S, lineok(" : smsNum(c); });", " : true; });"), u(F_BAD)),
    ('saved: nothing in place of a row is valid', S, lineok("return !!q && typeof q === 'object' && ", "return typeof q === 'object' && "), u(F_BAD)),
]

if __name__ == '__main__':
    mutlib.run_all(MUTANTS, PURE, 'names')
