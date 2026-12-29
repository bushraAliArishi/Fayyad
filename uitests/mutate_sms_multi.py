#!/usr/bin/env python3
"""Deliberate breakages of the 1.16.1 code: one person written two ways (name matching), the paid entries a message may already be (the «مسجّلة أصلاً» choice and the
repayment that is not counted twice), and one message that pays several instalments or items at once (the picker, the total, the checks before anything is written).
Each one must make a test fail.

Same engine and the same test names as mutate_sms_links.py (see mutlib.py), plus
  N:multi   node tests of the pure functions (tests/sms-multi.test.js)
  U:multi[:text]   browser tests in the real page (uitests/sms-multi.ui.test.js); the text is a piece of the section name that should catch the breakage,
                   and the whole file runs before a breakage is called alive

    python3 -I uitests/mutate_sms_multi.py            all breakages
    python3 -I uitests/mutate_sms_multi.py 3 7        only these numbers
    python3 -I uitests/mutate_sms_multi.py --check    only prove that every piece to break is found exactly once
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mutlib  # noqa: E402

mutlib.NODE_TESTS['multi'] = 'sms-multi.test.js'
mutlib.UI_TESTS['multi'] = 'sms-multi.ui.test.js'

S = 'sms.js'
PURE = ['N:multi', 'N:links', 'N:auto', 'N:sms', 'U:multi']
PAGE = ['U:multi']


def u(text):
    return ['U:multi:' + text]


MUTANTS = [
    # ================= one person, two ways of writing the name =================
    ('name: the spaces inside a name are kept', S, [("function smsWho(s) { return smsWn(s).replace(/ /g, ''); }", "function smsWho(s) { return smsWn(s); }")], PURE),
    ('name: letters with other spaces are another person', S, [("  if (x.replace(/ /g, '') === y.replace(/ /g, '')) return true;\n", "  if (x === y) return true;\n")], PURE),
    ('name: a first name does not stand for the full name', S, [("  for (i = 0; i < ws.length - 1; i++) { acc += ws[i]; if (acc === lo) return true; }\n", "")], PURE),
    ('name: a first name is only the start of the letters', S, [("  for (i = 0; i < ws.length - 1; i++) { acc += ws[i]; if (acc === lo) return true; }\n", "  if (hi.replace(/ /g, '').indexOf(lo) === 0) return true;\n")], PURE),
    ('name: any word of the full name stands for it', S, [("for (i = 0; i < ws.length - 1; i++) { acc += ws[i]; if (acc === lo) return true; }", "for (i = 0; i < ws.length - 1; i++) { if (ws[i] === lo) return true; }")], PURE),
    ('name: the end of a full name stands for it', S, [("  lo = x.length <= y.length ? x : y; hi = lo === x ? y : x;\n  lo = lo.replace(/ /g, '');\n  ws = hi.split(' ');\n", "  lo = x.length <= y.length ? x : y; hi = lo === x ? y : x;\n  lo = lo.replace(/ /g, '');\n  ws = hi.split(' ').reverse();\n")], PURE),
    ('name: two empty names are the same person', S, [("  if (!x || !y) return false;\n  if (x.replace", "  if (x.replace")], PURE),
    ('repayment: the loan has to be written exactly like the message', S, [("smsSameWho(x.who, w) && smsWho(x.who).length > best", "smsWn(x.who) === w && smsWho(x.who).length > best")], PURE),
    ('repayment: the loan with the shortest name wins', S, [("smsSameWho(x.who, w) && smsWho(x.who).length > best", "smsSameWho(x.who, w) && smsWho(x.who).length < best + 1000000")], PURE),
    ('repayment: the link path forgets that spaces do not matter', S, [("debtors.forEach(function (x) { if (!hit && x && smsWho(x.who) === smsWho(L.who)) hit = x; });", "debtors.forEach(function (x) { if (!hit && x && smsWn(x.who) === smsWn(L.who)) hit = x; });")], PURE),
    # ================= the picker and the total =================
    ('picker: one row is enough', S, [("lo = Math.max(1, (min | 0) || 1);", "lo = 1;")], PURE),
    ('picker: the most rows first', S, [("for (k = lo; k <= Math.min(m, SMS_PICK_COUNT) && !found && steps <= SMS_PICK_STEPS; k++) dfs(0, t, k, []);", "for (k = Math.min(m, SMS_PICK_COUNT); k >= lo && !found && steps <= SMS_PICK_STEPS; k--) dfs(0, t, k, []);")], PURE),
    ('picker: the last row can never complete the sum', S, [("      if (v[j] > left) continue;\n", "      if (v[j] >= left) continue;\n")], PURE),
    ('picker: the target is not rounded to the halala', S, [("var t = Math.round(+target * 100), v = [],", "var t = +target * 100, v = [],")], PURE),
    ('picker: the rows are not rounded to the halala', S, [("n = rows[i] && typeof rows[i] === 'object' ? Math.round(+rows[i].a * 100) : 0;", "n = rows[i] && typeof rows[i] === 'object' ? +rows[i].a * 100 : 0;")], PURE),
    ('picker: no limit on the rows searched', S, [("for (i = 0; i < rows.length && v.length < SMS_PICK_ROWS; i++) {", "for (i = 0; i < rows.length; i++) {")], PURE),
    ('picker: no limit on the rows used', S, [("k <= Math.min(m, SMS_PICK_COUNT) && !found", "k <= m && !found")], PURE),
    ('picker: no limit on the search steps', S, [("SMS_PICK_COUNT = 8, SMS_PICK_STEPS = 200000;", "SMS_PICK_COUNT = 8, SMS_PICK_STEPS = Infinity;")], PURE),
    ('picker: a row without an amount counts', S, [("    if (n > 0 && isFinite(n)) { v.push(n); idx.push(i); }\n", "    { v.push(n); idx.push(i); }\n")], PURE),
    ('total: one halala off is the amount', S, [("  if (s === t) return { k: 'ok', diff: 0 };", "  if (Math.abs(s - t) <= 1) return { k: 'ok', diff: 0 };")], PURE),
    ('total: less and more are swapped', S, [("return s < t ? { k: 'less', diff: (t - s) / 100 } : { k: 'more', diff: (s - t) / 100 };", "return s > t ? { k: 'less', diff: (t - s) / 100 } : { k: 'more', diff: (s - t) / 100 };")], PURE),
    ('total: nothing ticked is less', S, [("  if (!(s > 0)) return { k: 'none', diff: t / 100 };\n", "")], PURE),
    ('total: a message without an amount is fine', S, [("  if (!(t > 0) || !isFinite(t)) return { k: 'bad', diff: 0 };\n  if (!(s > 0))", "  if (!(s > 0))")], PURE),
    ('words: two instalments are «أقساط»', S, [("function smsInstWord(n) { return n === 2 ? 'قسطين' :", "function smsInstWord(n) { return n === 2 ? 'أقساط' :")], PURE),
    ('words: two items are «بنود»', S, [("function smsRowWord(n) { return n === 2 ? 'بندين' :", "function smsRowWord(n) { return n === 2 ? 'بنود' :")], PURE),
    ('words: the number of two is said twice', S, [("function smsCountOf(n, word) { return n === 2 ? word(2) :", "function smsCountOf(n, word) { return n === 2 ? '2 ' + word(2) :")], PURE),
    # ================= the paid entries a message may already be =================
    ('recorded: a line that is not paid counts', S, [("if (Array.isArray(q) && q[2] && Math.abs(Math.abs(+q[1]) - amt) < 0.01) out.push({ k: 'x'", "if (Array.isArray(q) && Math.abs(Math.abs(+q[1]) - amt) < 0.01) out.push({ k: 'x'")], PURE),
    ('recorded: an item that is not paid counts', S, [("    if (!e || !e[1]) return;\n    smsPaidAmts(d, items, it, b)", "    if (!e) return;\n    smsPaidAmts(d, items, it, b)"), ("  if (!e || !e[1]) return out;\n  out.push(Math.abs(+e[0]));", "  if (!e) return out;\n  out.push(Math.abs(+e[0]));")], PURE),
    ('recorded: a line a pound away counts', S, [("if (Array.isArray(q) && q[2] && Math.abs(Math.abs(+q[1]) - amt) < 0.01)", "if (Array.isArray(q) && q[2] && Math.abs(Math.abs(+q[1]) - amt) < 1)")], PURE),
    ('recorded: an item a pound away counts', S, [("if (hit === null && Math.abs(a - amt) < 0.01) hit = a;", "if (hit === null && Math.abs(a - amt) < 1) hit = a;")], PURE),
    ('recorded: any line of the debts group is a repayment', S, [("debt: q[8] === 'debt' && String(q[0]).indexOf(SMS_PAY_PFX) === 0 });", "debt: q[8] === 'debt' });")], PURE),
    ('recorded: any line named like a repayment is one', S, [("debt: q[8] === 'debt' && String(q[0]).indexOf(SMS_PAY_PFX) === 0 });", "debt: String(q[0]).indexOf(SMS_PAY_PFX) === 0 });")], PURE),
    ('recorded: an amount of zero is searched', S, [("  if (!d || typeof d !== 'object' || !smsNum(amt) || !(amt > 0)) return out;\n", "  if (!d || typeof d !== 'object') return out;\n")], PURE),
    # ================= the rows of the checklist and what is ticked for her =================
    ('rows: a closed month is listed', S, [("      if (!Y || fxLocked(sb.y, sb.m)) continue;\n", "      if (!Y) continue;\n")], u('closed months are never listed')),
    ('rows: an instalment that is paid is listed', S, [("        if (q[6] != pl.id || q[2]) return false;\n        if (smsNum(+q[1]) && +q[1] > 0) out.push({ key: 'p:'", "        if (q[6] != pl.id) return false;\n        if (smsNum(+q[1]) && +q[1] > 0) out.push({ key: 'p:'")], u('two Tabby instalments in one message')),
    ('rows: an instalment without an amount is listed', S, [("        if (smsNum(+q[1]) && +q[1] > 0) out.push({ key: 'p:'", "        if (true) out.push({ key: 'p:'")], u('two Tabby instalments in one message')),
    ('rows: only the next instalments are listed', S, [("for (var k = -3; k <= 24; k++) {", "for (var k = -3; k <= 3; k++) {")], u('a long list is a window')),
    ('rows: an item without an amount is listed', S, [("(links || []).forEach(function (l) { if (+l.a > 0) items.push(", "(links || []).forEach(function (l) { if (true) items.push(")], u('items only, any message')),
    ('rows: the instalments of different plans are not in month order', S, [("  out.sort(function (x, z) { return (x.y * 12 + x.m) - (z.y * 12 + z.m); });\n", "")], u('a long list is a window')),
    ('rows: the items of the message are not offered', S, [("  return out.concat(items).slice(0, SMS_MULTI_MAX);", "  return out.slice(0, SMS_MULTI_MAX);")], u('instalments and items together')),
    ('rows: no limit on the list', S, [("  return out.concat(items).slice(0, SMS_MULTI_MAX);", "  return out.concat(items);")], PAGE),
    ('pick: a single instalment with the exact amount does not stop it', S, [("  if ((cands || []).some(function (c) { return Math.abs(c.a - p.amt) < 0.01; })) return null;\n", "")], u('a single instalment message still goes')),
    ('pick: one instalment is enough', S, [("at = smsPickSum(ins, p.amt, 2);", "at = smsPickSum(ins, p.amt, 1);")], u('a single instalment message still goes')),
    ('pick: items are ticked for her too', S, [("var ins = rows.filter(function (r) { return r.t === 'p'; }), at", "var ins = rows.slice(), at")], u('instalments and items together')),
    ('suggest: nothing is ticked for her', S, [("  var mk = smsMultiPick(p, cands, mrows);\n", "  var mk = null;\n")], u('two Tabby instalments in one message')),
    ('suggest: only the first instalment is ticked', S, [("keys: mk.map(function (r) { return r.key; }),", "keys: [mk[0].key],")], u('two Tabby instalments in one message')),
    ('review: the several-choice is not preselected', S, [("sg.t === 'm' ? 'multi' : sg.t === 'd'", "sg.t === 'm' ? 'new' : sg.t === 'd'")], u('two Tabby instalments in one message')),
    ('review: the several-choice is offered with one row', S, [("(mrows.length >= 2 ? '<option value=\"multi\"'", "(mrows.length >= 1 ? '<option value=\"multi\"'")], u('a single instalment message still goes')),
    ('review: the several-choice is never offered', S, [("(mrows.length >= 2 ? '<option value=\"multi\"'", "(false ? '<option value=\"multi\"'")], u('items only, any message')),
    ('review: the button is on when the total is wrong', S, [("      $('smok').disabled = isM && !ms.ok;\n", "      $('smok').disabled = false;\n")], u('the running total, and the button only')),
    ('review: the ticks are not read when she saves', S, [("      if (v === 'multi') o.parts = multiState().keys;\n", "")], u('two Tabby instalments in one message')),
    ('review: the total is not updated when she ticks', S, [("function (x) { x.onchange = upd; });", "function (x) { x.onchange = null; });")], u('the running total, and the button only')),
    ('review: the total is not updated when she changes the amount', S, [("  if ($('sm2') && isOut) $('sm2').oninput = upd;\n", "")], u('the running total, and the button only')),
    ('review: the old reason stays over her own selection', S, [("      if ($('smwhy')) $('smwhy').style.display = isM && pre !== 'multi' ? 'none' : '';", "")], u('instalments and items together')),
    ('review: the link box stays in the several-choice', S, [("    if ($('smlkc')) $('smlkc').style.display = isOut && v === 'multi' ? 'none' : '';\n", "")], u('instalments and items together')),
    ('review: the link of the several-choice is not refused', S, [("    if (v.indexOf('i:') === 0) { var l = links.filter(function (z) { return 'i:' + z.id === v; })[0]; return l ? { a: 'item', it: l.id, itn: l.n } : null; }\n    return null;", "    if (v.indexOf('i:') === 0) { var l = links.filter(function (z) { return 'i:' + z.id === v; })[0]; return l ? { a: 'item', it: l.id, itn: l.n } : null; }\n    if (v === 'multi') return { a: 'skip' };\n    return null;")], u('instalments and items together')),
    # ================= the checks before anything is written =================
    ('several: the same row twice', S, [("if (typeof k !== 'string' || seenK[k]) {", "if (typeof k !== 'string') {")], u('a save that cannot be right')),
    ('several: the total is not compared with the message', S, [("    if (Math.abs(sum2 - o.amt) > 0.01) return { ok: false, msg: 'مجموع المحدد (", "    if (false) return { ok: false, msg: 'مجموع المحدد (")], u('a save that cannot be right')),
    ('several: a total a pound off is fine', S, [("if (Math.abs(sum2 - o.amt) > 0.01) return", "if (Math.abs(sum2 - o.amt) > 1) return")], u('a save that cannot be right')),
    ('several: nothing ticked is saved', S, [("    if (!ks.length || ks.length > SMS_MULTI_MAX) return", "    if (ks.length > SMS_MULTI_MAX) return")], u('a save that cannot be right')),
    ('several: any number of rows is saved', S, [("    if (!ks.length || ks.length > SMS_MULTI_MAX) return", "    if (!ks.length) return")], u('a save that cannot be right')),
    ('several: an instalment of a closed month is marked', S, [("mm <= 12 && !fxLocked(yy, mm) ? YY2.m[mm]", "mm <= 12 ? YY2.m[mm]")], u('a save that cannot be right')),
    ('several: a month that does not exist breaks it', S, [("var qq = YY2 && mm >= 1 && mm <= 12 && !fxLocked(yy, mm) ?", "var qq = YY2 && !fxLocked(yy, mm) ?")], u('a save that cannot be right')),
    ('several: an instalment that is paid is marked again', S, [("YY2.m[mm].x.filter(function (e) { return e[6] == pid2 && !e[2]; })[0] : null;", "YY2.m[mm].x.filter(function (e) { return e[6] == pid2; })[0] : null;")], u('an instalment that was paid meanwhile')),
    ('several: an instalment without an amount is marked', S, [("        if (!qq || !(+qq[1] > 0)) { bad = 'دفعة قسط", "        if (!qq) { bad = 'دفعة قسط")], u('a save that cannot be right')),
    ('several: a message of a closed month is saved as several payments', S, [("    if (lockd) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أعلّم أقساط أو بنود برسالة منه.' };\n", "")], u('a closed month cannot get an item')),
    ('rows: a message of a closed month gets a list', S, [("  if (!D.yrs[b.y] || fxLocked(b.y, b.m)) return out;   /* a message of a closed month adds a new paid expense, is marked as recorded, or is ignored; it never ticks instalments of other months */\n", "")], u('gets no checklist')),
    ('review: the notice of a closed month says only although an entry is recorded', S, [("(paid.length ? '' : ' بس')", "' بس'")], u('the notice of a closed month')),
    ('review: the notice of a closed month does not point to the recorded entry', S, [("(paid.length ? ' ولو هي مسجّلة عندك اختاري «مسجّلة أصلاً» تحت.' : '')", "''")], u('the notice of a closed month')),
    ('several: an item that is paid is marked again', S, [("        var iid = k.slice(2), ln = smsLinkable(b, Y).filter(function (l) { return String(l.id) === iid; })[0], itz = Y.items.filter(function (z) { return String(z.id) === iid; })[0];\n", "        var iid = k.slice(2), itz = Y.items.filter(function (z) { return String(z.id) === iid; })[0], ln = (itz ? { id: iid, a: (d.v[iid] || [0])[0], n: iid } : null);\n")], u('a save that cannot be right')),
    ('several: an item without an amount is marked', S, [("        if (!ln || !(+ln.a > 0)) { bad = 'بند ما عاد موجود أو صار مدفوع'; return; }", "        if (!ln) { bad = 'بند ما عاد موجود أو صار مدفوع'; return; }")], u('a save that cannot be right')),
    ('several: a key of another kind is skipped', S, [("      } else bad = 'ما فهمت وحدة من الدفعات';\n", "      }\n")], u('a save that cannot be right')),
    ('several: the nearest rows are written before the rest is checked', S, [("    if (bad) return { ok: false, msg: bad };\n    sum2 =", "    sum2 =")], u('a save that cannot be right')),
    ('several: the amount of an instalment is replaced by the total', S, [("      if (r.q) { r.q[2] = 1; r.q[4] = r.q[4] ? r.q[4] + ' • ' + note : note; }", "      if (r.q) { r.q[2] = 1; r.q[1] = o.amt; r.q[4] = r.q[4] ? r.q[4] + ' • ' + note : note; }")], u('two Tabby instalments in one message')),
    ('several: an instalment keeps no note of the message', S, [("r.q[4] = r.q[4] ? r.q[4] + ' • ' + note : note; }\n      else { var oc", "r.q[4] = r.q[4]; }\n      else { var oc")], u('two Tabby instalments in one message')),
    ('several: an item loses its third cell', S, [("d.v[r.id] = [r.a, 1, oc[2] || ((r.pa && picked[r.pa]) ? 1 : 0)]; if (d.au) delete d.au[r.id]; }", "d.v[r.id] = [r.a, 1]; if (d.au) delete d.au[r.id]; }")], u('instalments and items together')),
    ('several: an item stays automatic', S, [("d.v[r.id] = [r.a, 1, oc[2] || ((r.pa && picked[r.pa]) ? 1 : 0)]; if (d.au) delete d.au[r.id]; }", "d.v[r.id] = [r.a, 1, oc[2] || ((r.pa && picked[r.pa]) ? 1 : 0)]; }")], u('instalments and items together')),
    ('several: an item is marked but not paid', S, [("d.v[r.id] = [r.a, 1, oc[2] || ((r.pa && picked[r.pa]) ? 1 : 0)];", "d.v[r.id] = [r.a, 0, (oc[2] || (r.pa && picked[r.pa])) ? 1 : 0];")], u('instalments and items together')),
    ('several: the message says the wrong word for items', S, [("var allP = prs.every(function (r) { return !!r.q; }), w2 = allP ? smsInstWord : smsRowWord,", "var allP = true, w2 = smsInstWord,")], u('instalments and items together')),
    ('several: it is learned for the next message of the merchant', S, [("    return { ok: true, msg: 'علّمت ' + smsCountOf(nn, w2)", "    if (key) mp[key] = { t: 'x', c: o.c, g: o.g };\n    return { ok: true, msg: 'علّمت ' + smsCountOf(nn, w2)")], u('two Tabby instalments in one message')),
    ('bulk: such a message is added with the plain ones', S, [("    if (smsMultiPick(p, smsPlanCands(p, b), smsMultiRows(p, b, []))) { sk.multi++; return; }\n", "")], u('the add-all sheet leaves such a message')),
    ('bulk: the sheet does not say why they stay', S, [("  if (sk.multi) skipLines.push(", "  if (false) skipLines.push(")], u('the add-all sheet leaves such a message')),
    # ================= already recorded =================
    ('recorded choice: a line is linked without a check of its amount', S, [("if (dw === 'x:' && /^\\d+$/.test(dr)) { de = d.x[+dr]; if (Array.isArray(de) && de[2] && Math.abs(Math.abs(+de[1]) - o.amt) < 0.01) dn = String(de[0]); }", "if (dw === 'x:' && /^\\d+$/.test(dr)) { de = d.x[+dr]; if (Array.isArray(de) && de[2]) dn = String(de[0]); }")], u('changing the amount after choosing')),
    ('recorded choice: an item is linked without a check of its amount', S, [("if (de && de[1] && smsPaidAmts(d, Y.items, dit, b).some(function (x) { return Math.abs(x - o.amt) < 0.01; })) dn = String(dit.n); }", "if (de && de[1]) dn = String(dit.n); }")], u('a paid item of that amount can be chosen')),
    ('recorded choice: a line that is not paid is linked', S, [("if (Array.isArray(de) && de[2] && Math.abs(Math.abs(+de[1]) - o.amt) < 0.01) dn = String(de[0]); }", "if (Array.isArray(de) && Math.abs(Math.abs(+de[1]) - o.amt) < 0.01) dn = String(de[0]); }")], u('changing the amount after choosing')),
    ('recorded choice: an item that is not paid is linked', S, [("if (de && de[1] && smsPaidAmts(d, Y.items, dit, b).some(function (x) { return Math.abs(x - o.amt) < 0.01; })) dn = String(dit.n); }", "if (de && Math.abs(Math.abs(+de[0]) - o.amt) < 0.01) dn = String(dit.n); }")], u('a paid item of that amount can be chosen')),
    ('recorded choice: it counts the payment again', S, [("    return { ok: true, msg: 'ربطتها بـ«' + dn + '» (مسجّلة أصلاً، ما انحسبت مرة ثانية) ✓', t: 'same', n: dn };", "    d.x.push([o.name, o.amt, 1, o.c, note, '', '', '', o.g, 0, '', 0]);\n    return { ok: true, msg: 'ربطتها بـ«' + dn + '» (مسجّلة أصلاً، ما انحسبت مرة ثانية) ✓', t: 'same', n: dn };")], u('the repayment is already in the month')),
    ('recorded choice: it is not offered', S, [("(paid.length ? '<optgroup label=\"مسجّلة أصلاً بنفس المبلغ", "(false ? '<optgroup label=\"مسجّلة أصلاً بنفس المبلغ")], u('the repayment is already in the month')),
    ('recorded choice: it is offered for another currency', S, [("var paid = isOut && !noYear && p.cur === 'SAR' ? smsPaidMatches(", "var paid = isOut && !noYear ? smsPaidMatches(")], PAGE),
    ('recorded choice: it is not preselected for the same person', S, [("    if (sameDebt && sg.t !== 'p' && sg.t !== 'm' && (!L || L.a === 'pay')) { pre = sameDebt.v;", "    if (false) { pre = sameDebt.v;")], u('the repayment is already in the month')),
    ('recorded choice: it is preselected for any repayment line', S, [("var sameDebt = paid.filter(function (m) { return m.debt && smsSameWho(String(m.n).slice(SMS_PAY_PFX.length), p.mer); })[0];", "var sameDebt = paid.filter(function (m) { return m.debt; })[0];")], u('another person with a similar name')),
    ('recorded choice: it is preselected for any recorded line', S, [("var sameDebt = paid.filter(function (m) { return m.debt && smsSameWho(String(m.n).slice(SMS_PAY_PFX.length), p.mer); })[0];", "var sameDebt = paid.filter(function (m) { return smsSameWho(String(m.n).slice(SMS_PAY_PFX.length), p.mer); })[0];")], u('another person with a similar name')),
    ('recorded choice: it overrides a link that says skip', S, [("(!L || L.a === 'pay')) { pre = sameDebt.v;", "true) { pre = sameDebt.v;")], u('tick the link and the next message')),
    ('recorded choice: it overrides the suggestion of an instalment', S, [("if (sameDebt && sg.t !== 'p' && sg.t !== 'm' && (!L", "if (sameDebt && (!L")], u('a single instalment message still goes')),
    ('recorded choice: the loan suggestion wins over an instalment', S, [("    } else if (sg.t !== 'p' && sg.t !== 'm') {\n      var dm = smsDebtorFor(", "    } else {\n      var dm = smsDebtorFor(")], u('a single instalment message still goes')),
    ('recorded choice: a recorded repayment makes no link', S, [("      return m0.debt ? { a: 'pay', who: String(m0.n).slice(SMS_PAY_PFX.length) } : null;", "      return null;")], u('tick the link and the next message')),
    ('recorded choice: a recorded item makes no link', S, [("      if (m0.k === 'i') return { a: 'item', it: m0.ref, itn: m0.n };\n", "")], u('a paid item of that amount can be chosen')),
    ('recorded choice: the button still says save', S, [("isM ? 'تعليمها مدفوعة (' + ms.n + ')' : isD ? 'تعليمها مسجّلة' :", "isM ? 'تعليمها مدفوعة (' + ms.n + ')' :")], u('the repayment is already in the month')),
    ('recorded choice: the warning does not point to the choice', S, [("لو هي نفس العملية اختاري «مسجّلة أصلاً» تحت، وإلا خلّيها مصروف جديد.", "خلّيها مصروف جديد.")], u('the repayment is already in the month')),
    ('auto: a repayment link does not see a recorded repayment', S, [("  if (L.a === 'new' || L.a === 'pay') env.dup = smsDupOf(p, b, Y) || '';", "  if (L.a === 'new') env.dup = smsDupOf(p, b, Y) || '';")], u('a repayment link holds a message')),
    ('auto: a repayment link ignores a recorded repayment', S, [("      if (env.dup) r.why = 'dup'; else if (!(smsNum(env.owe) && env.owe >= p.amt - 0.01)) r.why = 'owe';", "      if (!(smsNum(env.owe) && env.owe >= p.amt - 0.01)) r.why = 'owe';")], u('a repayment link holds a message')),
    ('auto: a loan that is too small is the reason before the same repayment already in the month', S, [("      if (env.dup) r.why = 'dup'; else if (!(smsNum(env.owe) && env.owe >= p.amt - 0.01)) r.why = 'owe';", "      if (!(smsNum(env.owe) && env.owe >= p.amt - 0.01)) r.why = 'owe'; else if (env.dup) r.why = 'dup';")], PURE),
    ('pick: a message in another currency is ticked for her', S, [("  if (p.cur !== 'SAR') return null;   /* the rows are riyals, the amount of a message in another currency cannot be compared with them */\n", "")], PURE),
]

mutlib.run_all(MUTANTS, PURE + PAGE, 'multi')
