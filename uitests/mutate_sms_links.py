#!/usr/bin/env python3
"""Deliberate breakages of the 1.16.0 code: the reader (own-account moves, names after account digits, dates, "received your payment"), the links (matching,
validation, the plan, the rule for acting by itself), the actions (salary, income, loan, repayment, item with overpay, closed months), undo, and the review sheet.
Each one must make a test fail.

Each breakage is made in a scratch copy of assets/www (see mutlib.py) and the tests run cheapest first:
  N:links  N:auto  N:sms      node tests of the pure functions (tests/sms-links.test.js, tests/sms-auto.test.js, tests/sms.test.js)
  U:auto   U:links[:section]  browser tests in the real page (a breakage of the page code names the section that should catch it; when that section
                              does not, the whole file runs before the breakage is called alive)
A breakage that survives all of them is reported ALIVE and the script exits 1.

    python3 -I uitests/mutate_sms_links.py            all breakages
    python3 -I uitests/mutate_sms_links.py 3 7        only these numbers
    python3 -I uitests/mutate_sms_links.py --check    only prove that every piece to break is found exactly once
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mutlib  # noqa: E402

S = 'sms.js'
PURE = ['N:links', 'N:auto', 'N:sms']                     # pure functions: the node tests first, the whole browser file only if they miss it
PAGE = ['U:links']

# the rule for a linked message, from its first line to the batch line (the purchase rule has the same first lines: this keeps each breakage unique)
LRULE = ("function smsLinkAutoWhy(p, plan, ctx) {\n  if (!ctx || !ctx.on) return 'off';\n  if (p.chk) return 'seen';\n  if (p.noauto) return 'undone';\n"
         "  if (typeof p.src !== 'string' || !p.src) return 'pasted';\n"
         "  if (!smsNum(ctx.from) || !(ctx.from > 0) || !smsNum(p.ts) || p.ts < ctx.from) return 'old';\n"
         "  if (!plan) return 'nolink';\n  if (plan.why) return plan.why;\n"
         "  if (plan.t !== 'skip' && !(plan.t === 'sal' && plan.same) && ctx.full) return 'batch';\n")


def lrule(old, new):
    assert LRULE.count(old) == 1, old
    return [(LRULE, LRULE.replace(old, new))]


# the validity check of a link (each line is one thing a saved link must satisfy)
def ok_line(line, new=''):
    return [(line, new)]


# (what is broken, file, [(exact text, replacement)], tests)
MUTANTS = [
    # ================= the rule for a linked message =================
    ('link rule: the switch is not needed', S, lrule("  if (!ctx || !ctx.on) return 'off';\n", ""), PURE),
    ('link rule: a message already looked at is looked at again', S, lrule("  if (p.chk) return 'seen';\n", ""), PURE),
    ('link rule: a message she took back is handled again', S, lrule("  if (p.noauto) return 'undone';\n", ""), PURE),
    ('link rule: pasted text is handled', S, lrule("  if (typeof p.src !== 'string' || !p.src) return 'pasted';\n", ""), PURE),
    ('link rule: a message older than the switch is handled', S, lrule("|| p.ts < ctx.from) return 'old';", "|| false) return 'old';"), PURE),
    ('link rule: a message one millisecond older is handled', S, lrule("|| p.ts < ctx.from) return 'old';", "|| p.ts < ctx.from - 1) return 'old';"), PURE),
    ('link rule: no switch-on time needed', S, lrule("if (!smsNum(ctx.from) || !(ctx.from > 0) || !smsNum(p.ts) ||", "if (!smsNum(p.ts) ||"), PURE),
    ('link rule: a message without a plan is handled', S, lrule("  if (!plan) return 'nolink';\n", ""), PURE),
    ('link rule: the reason the plan gives is ignored', S, lrule("  if (plan.why) return plan.why;\n", ""), PURE),
    ('link rule: the batch limit is ignored', S, lrule("&& ctx.full) return 'batch';", "&& false) return 'batch';"), PURE),
    ('link rule: ignoring a message counts for the batch limit', S, lrule("plan.t !== 'skip' && !(plan.t === 'sal' && plan.same) && ctx.full", "!(plan.t === 'sal' && plan.same) && ctx.full"), PURE),
    ('link rule: the usual salary counts for the batch limit', S, lrule("plan.t !== 'skip' && !(plan.t === 'sal' && plan.same) && ctx.full", "plan.t !== 'skip' && ctx.full"), PURE),
    # ================= the plan of a link =================
    ('plan: an amount that is not a number is handled', S, [("    if (!smsNum(p.amt) || !(p.amt > 0)) r.why = 'amt';\n    else if (p.cur", "    if (false) r.why = 'amt';\n    else if (p.cur")], PURE),
    ('plan: another currency is handled', S, [("    else if (p.cur !== 'SAR') r.why = 'cur';\n", "")], PURE),
    ('plan: a year the app does not have is handled', S, [("    else if (!env.year) r.why = 'noyr';\n", "")], PURE),
    ('plan: a closed month is handled', S, [("    else if (env.locked) r.why = 'lock';\n", "")], PURE),
    ('plan: a different salary is taken as the usual one', S, [("    else if (L.a === 'sal') r.why = 'diff';\n", "")], PURE),
    ('plan: no limit on the amount', S, [("    else if ((L.a === 'inc' || L.a === 'loan' || L.a === 'new' || L.a === 'item') && p.amt > SMS_AUTO_MAX) r.why = 'amt';\n", "")], PURE),
    ('plan: a message from two senders is handled', S, [("    else if (p.dp) r.why = 'dp';\n", "")], PURE),
    ('plan: an item that is gone is handled', S, [("if (!env.item || !env.item.found) r.why = 'noitem';", "if (!env.item) r.why = 'noitem';")], PURE),
    ('plan: an item that is paid is paid again', S, [("      else if (env.item.paid) r.why = 'paid';\n", "")], PURE),
    ('plan: more than the item is marked paid', S, [("      } else if (p.amt > iown + 0.01) r.why = 'over';\n", "      }\n")], PURE),
    ('plan: the item may be 1000 less than the payment', S, [("p.amt > iown + 0.01) r.why = 'over';", "p.amt > iown + 1000) r.why = 'over';")], PURE),
    ('plan: an equal payment is added again', S, [("    } else if (L.a === 'new') {\n      if (env.dup) r.why = 'dup';\n", "    } else if (L.a === 'new') {\n      if (false) r.why = 'dup';\n")], PURE),
    ('plan: paying back more than she owes', S, [("env.owe >= p.amt - 0.01)) r.why = 'owe';", "env.owe >= p.amt - 1000)) r.why = 'owe';")], PURE),
    ('plan: a link that asks acts by itself', S, [("  if (!r.why && L.ask) r.why = 'ask';\n", "")], PURE),
    ('plan: a salary 1000 away is the usual one', S, [("Math.abs(p.amt - env.sal) < 1;", "Math.abs(p.amt - env.sal) < 1000;")], PURE),
    ('plan: ignoring a message needs an amount', S, [("adds = L.a !== 'skip', same;", "adds = true, same;")], PURE),
    ('plan: the usual salary is added to the month', S, [("    adds = !same;\n", "    adds = true;\n")], PURE),
    ('plan: a move between her own accounts is not handled', S, [("return { t: 'skip', ok: true, why: '', own: true };", "return { t: 'skip', ok: false, why: 'x', own: true };")], PURE),
    # ================= which message a link covers =================
    ('link: an income link covers money going out', S, [("  if (L.k !== p.kind || smsSrcKey(p.src) !== smsSrcKey(L.src)) return false;\n", "  if (smsSrcKey(p.src) !== smsSrcKey(L.src)) return false;\n")], PURE),
    ('link: it covers any sender', S, [("  if (L.k !== p.kind || smsSrcKey(p.src) !== smsSrcKey(L.src)) return false;\n", "  if (L.k !== p.kind) return false;\n")], PURE),
    ('link: a link without a word covers every kind of message', S, [("  return !!L.sub && L.sub === p.sub;\n", "  return !!L.sub;\n")], PURE),
    ('link: a link covers pasted text', S, [("  if (!L || !p || typeof p.src !== 'string' || !p.src) return false;\n", "  if (!L || !p) return false;\n")], PURE),
    ('link: part of a word is the word', S, [("(' ' + smsWn(hay) + ' ').indexOf(' ' + w + ' ') >= 0", "smsWn(hay).indexOf(w) >= 0")], PURE),
    ('link: an empty word covers nothing', S, [("  return !w || (' ' + smsWn(hay)", "  return !!w && (' ' + smsWn(hay)")], PURE),
    ('link: the shortest word wins', S, [("if (!best || s > bs ||", "if (!best || s < bs ||")], PURE),
    ('link: the older link wins a tie', S, [("(s === bs && (L.at || 0) > (best.at || 0))", "(s === bs && (L.at || 0) < (best.at || 0))")], PURE),
    ('words: hamza spellings differ', S, [(".replace(/[أإآٱ]/g, 'ا')", "")], PURE),
    ('words: ta marbuta and ha differ', S, [(".replace(/ة/g, 'ه')", "")], PURE),
    ('words: letter case differs', S, [("  return smsNorm(s).toLowerCase().replace(/[", "  return smsNorm(s).replace(/[")], PURE),
    ('sender: Arabic and Latin digits differ', S, [("function smsSrcKey(a) { return smsNorm(a).toLowerCase(); }", "function smsSrcKey(a) { return String(a).toLowerCase(); }")], PURE),
    ('sender: «900» is not the phone company', S, [("['bills', /^(?:900|stc)$/i]", "['bills', /^(?:90|stc)$/i]")], PURE),
    # ================= what a saved link must look like =================
    ('saved link: no id needed', S, ok_line("!smsStr(L.id, 40) || !L.id) return false;", "false) return false;") + [], PURE),
    ('saved link: any direction', S, ok_line("  if (L.k !== 'in' && L.k !== 'out') return false;\n"), PURE),
    ('saved link: no sender needed', S, ok_line("  if (!smsStr(L.src, 60) || !L.src) return false;\n"), PURE),
    ('saved link: a word of any length', S, ok_line("  if (L.w !== undefined && !smsStr(L.w, 80)) return false;\n"), PURE),
    ('saved link: neither a word nor a kind needed', S, ok_line("  if (!L.w && !L.sub) return false;\n"), PURE),
    ('saved link: any action name, even inherited ones', S, ok_line("  if (!Object.prototype.hasOwnProperty.call(SMS_LINK_ACT, L.a)) return false;\n"), PURE),
    ('saved link: an income action on money going out', S, ok_line("  if (SMS_LINK_ACT[L.a] && SMS_LINK_ACT[L.a] !== L.k) return false;\n"), PURE),
    ('saved link: any value for «ask»', S, ok_line("  if (L.ask !== undefined && L.ask !== 0 && L.ask !== 1) return false;\n"), PURE),
    ('saved link: a name of any length', S, ok_line("  if (L.nm !== undefined && !smsStr(L.nm, 60)) return false;\n"), PURE),
    ('saved link: a person of any length', S, ok_line("  if (L.who !== undefined && !smsStr(L.who, 60)) return false;\n"), PURE),
    ('saved link: any group name', S, ok_line("  if (L.g !== undefined && !(typeof L.g === 'string' && /^[a-z]{2,12}$/.test(L.g))) return false;\n"), PURE),
    ('saved link: any type number', S, ok_line("  if (L.c !== undefined && !(smsNum(L.c) && L.c >= 0 && L.c <= 4 && L.c % 1 === 0)) return false;\n"), PURE),
    ('saved link: an item link without an item', S, ok_line("  if (L.a === 'item' && !((typeof L.it === 'string' && L.it.length > 0 && L.it.length <= 60) || smsNum(L.it))) return false;\n"), PURE),
    ('saved link: a loan link without a person', S, ok_line("  if ((L.a === 'loan' || L.a === 'pay') && !(typeof L.who === 'string' && L.who.trim())) return false;\n"), PURE),
    ('saved link: 600 links are kept', S, [("var SMS_LINK_MAX = 60;", "var SMS_LINK_MAX = 600;")], PURE + ['U:links:bad saved data']),
    # ================= what a link makes the page do =================
    ('options: an item payment teaches the app the shop', S, [("case 'item': return { v: 'i:' + L.it, amt: p.amt, learn: false };", "case 'item': return { v: 'i:' + L.it, amt: p.amt, learn: true };")], PURE),
    ('options: a new expense teaches the app the shop', S, [("g: L.g || 'other', learn: false };", "g: L.g || 'other', learn: true };")], PURE),
    ('options: a loan takes the name the bank prints', S, [("case 'loan': return { v: 'loan', who: L.who, name: L.who, amt: p.amt };", "case 'loan': return { v: 'loan', who: p.mer, name: p.mer, amt: p.amt };")], PURE),
    ('options: a repayment goes to the name the bank prints', S, [("case 'pay': return { v: 'pay', who: L.who, name: L.who, amt: p.amt };", "case 'pay': return { v: 'pay', who: p.mer, name: p.mer, amt: p.amt };")], PURE),
    ('options: an income loses the name she gave', S, [("name: L.nm || p.mer || 'دخل إضافي', amt: p.amt };", "name: p.mer || 'دخل إضافي', amt: p.amt };")], PURE),
    ('options: a different salary only gets ignored', S, [("setSal: !(plan && plan.same)", "setSal: false")], PURE),
    ('repayment: any link counts, not only loans', S, [("L.k !== 'in' || L.a !== 'loan' || !L.w", "L.k !== 'in' || !L.w")], PURE),
    ('repayment: a link that was made for money out counts', S, [("L.k !== 'in' || L.a !== 'loan' || !L.w", "L.a !== 'loan' || !L.w")], PURE),
    ('repayment: a link without a word counts', S, [("L.k !== 'in' || L.a !== 'loan' || !L.w || !L.who ||", "L.k !== 'in' || L.a !== 'loan' || !L.who ||")], PURE),
    ('repayment: a loan with the same name is not found', S, [("debtors.forEach(function (x) { if (x && smsSameWho(x.who, w) && smsWho(x.who).length > best) { hit = x; best = smsWho(x.who).length; } });", "")], PURE),
    ('undo list: any type of saved entry', S, [("if (typeof t !== 'string' || !Object.prototype.hasOwnProperty.call(SMS_ALOG_T, t)) return false;", "if (typeof t !== 'string') return false;")], PURE),
    ('undo list: an item entry without cells', S, [("if (t === 'item') return !!r && typeof r === 'object' && Array.isArray(r.cells) && r.cells.length >= 1 && r.cells.length <= 8 && r.cells.every(smsCellOk) &&", "if (t === 'item') return true &&")], PURE),
    ('undo list: a loan entry without its debt', S, [("if (t === 'loan') return !!r && typeof r === 'object' && typeof r.did === 'string' && r.did.length > 0 && r.did.length <= 60;", "if (t === 'loan') return true;")], PURE),
    # ================= the reader =================
    ('reader: a move between her own accounts is a deposit', S, [("var SMS_OWN = /(بين\\s*حساباتك|", "var SMS_OWN = /(")], PURE),
    ('reader: «received your payment» is a deposit', S, [("var SMS_PAID = /(?:received|got)\\s+your", "var SMS_PAID = /(?:recieved|got)\\s+your")], PURE),
    ('reader: a year/month/day date is not understood', S, [("  if (m[1].length === 2 && m[3].length <= 2) cands.push(mk(2000 + a, b, c));", "")], PURE),
    ('reader: the name after the account digits is lost', S, [("\\d{3,6}\\s*[;؛]\\s*([^\\n]+)/i;", "\\d{3,6}\\s*[:]\\s*([^\\n]+)/i;")], PURE),
    ('reader: a Hijri year is read as a day', S, [("t.match(/(?:^|[^\\d])(\\d{1,2})[-\\/.]", "t.match(/(\\d{1,2})[-\\/.]")], PURE),
    # ================= the page: money in =================
    ('loan: it is not counted in the period', S, [("    var cn = DB.apply(debt, true, D.pay);", "    var cn = 'on';")], ['U:links:loans: Abdulaziz']),
    ('loan: it is recorded as money she lent', S, [("dir: 'owe', who: who, what: 'سلفة'", "dir: 'owed', who: who, what: 'سلفة'")], ['U:links:loans: Abdulaziz']),
    ('loan: it gets the date of today', S, [("what: 'سلفة', why: '', amt: o.amt, date: smsIso(p.ts), pays: [] };", "what: 'سلفة', why: '', amt: o.amt, date: smsIso(Date.now()), pays: [] };")], ['U:links:loans: Abdulaziz']),
    ('loan: it is called what the bank prints', S, [("var who = String(o.who || o.name || p.mer || '').trim()", "var who = String(p.mer || o.who || o.name || '').trim()")], ['U:links:dad: a link']),
    ('income: it is added to a closed month', S, [("    if (v === 'inc' && !lockd) {", "    if (v === 'inc') {")], ['U:links:closed months are never']),
    ('salary: a closed month gets a new salary', S, [("    if (lockd) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أغيّر راتبه.' };\n", "")], ['U:links:closed months are never']),
    # ================= the page: money out =================
    ('repayment: more than she owes is accepted', S, [("    if (o.amt > tot + 0.01) return { ok: false, msg: 'المبلغ أكبر من المتبقي من سلفة «' + who2 + '» (' + fm(tot) + ')' };\n", "")], ['U:links:loans: Abdulaziz']),
    ('repayment: no expense is written', S, [("    d.x.push([rn, o.amt, 1, 0, note, '', '', '', 'debt', 0, '', 0]);\n", "")], ['U:links:loans: Abdulaziz']),
    ('repayment: the expense is not marked paid', S, [("d.x.push([rn, o.amt, 1, 0, note,", "d.x.push([rn, o.amt, 0, 0, note,")], ['U:links:loans: Abdulaziz']),
    ('repayment: the expense is in another group', S, [("'', '', '', 'debt', 0, '', 0]);\n    return { ok: true, msg: 'سجّلت سداد '", "'', '', '', 'other', 0, '', 0]);\n    return { ok: true, msg: 'سجّلت سداد '")], ['U:links:loans: Abdulaziz']),
    ('repayment: the newest loan is paid first', S, [(".sort(function (a, c) { return String(a.date).localeCompare(String(c.date)); });", ".sort(function (a, c) { return String(c.date).localeCompare(String(a.date)); });")], ['U:links:loans: Abdulaziz']),
    ('repayment: everything goes on the first loan', S, [("var a = smsRound(Math.min(DB.left(x), left));", "var a = left;")], ['U:links:loans: Abdulaziz']),
    ('repayment: it gets the date of today', S, [("x.pays.push({ d: smsIso(p.ts), a: a });", "x.pays.push({ d: smsIso(Date.now()), a: a });")], ['U:links:loans: Abdulaziz']),
    ('item: it is not marked paid', S, [("    d.v[id] = [own, 1, old[2] || 0];", "    d.v[id] = [own, 0, old[2] || 0];")], ['U:links:stc: linking']),
    ('item: a closed month is marked', S, [("  if (v.indexOf('i:') === 0 && lockd) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أعلّم بنداً فيه مدفوع.' };\n", "")], ['U:links:closed months are never']),
    ('item: the extra is never carried', S, [("var rest = o.carry > 0 ? smsRound(o.carry) : 0, cur = b, moved = 0;", "var rest = 0, cur = b, moved = 0;")], ['U:links:stc: more than']),
    ('item: the extra is taken from a paid month', S, [("      if (!cell || cell[1]) break;\n", "      if (!cell) break;\n")], ['U:links:stc: the extra cannot']),
    ('item: the extra takes more than the month has', S, [("var cut = smsRound(Math.min(+cell[0] || 0, rest));", "var cut = rest;")], ['U:links:stc: the extra is cut']),
    # ================= the page: acting by itself, the list, undo =================
    ('auto: a linked message is not marked as looked at', S, [("      why = smsLinkAutoWhy(p, lk.plan, ctx);\n      p.chk = 1;\n", "      why = smsLinkAutoWhy(p, lk.plan, ctx);\n")], ['U:links:dad: a link']),
    ('auto: a linked message is not written in the list', S, [("      added.push(smsLogEntry(p, b, o, r));\n      return;\n    }\n    why = smsAutoWhy(p, ctx);", "      return;\n    }\n    why = smsAutoWhy(p, ctx);")], ['U:links:loans: Abdulaziz']),
    ('auto: an ignored message counts as added', S, [("function smsIgnored(e) { return e.t === 'skip' || (e.t === 'sal' && !e.r); }", "function smsIgnored(e) { return false; }")], ['U:links:salary']),
    ('auto: an ignored salary counts as added', S, [("function smsIgnored(e) { return e.t === 'skip' || (e.t === 'sal' && !e.r); }", "function smsIgnored(e) { return e.t === 'skip'; }")], ['U:links:salary']),
    ('sweep: a message that must wait is handled', S, [("    if (!plan.ok) { res.held++; return; }\n    var o = smsLinkOpts(L, q, plan), r;", "    if (!plan.ok) { res.held++; }\n    var o = smsLinkOpts(L, q, plan), r;")], ['U:links:stc: linking']),
    ('sweep: nothing is written in the list', S, [("  if (added.length) s.alog = (s.alog || []).concat(added).slice(-SMS_AUTO_KEEP);\n  return res;\n}\n/* every link", "  return res;\n}\n/* every link")], ['U:links:salary']),
    ('sweep: the entries are counted as unseen', S, [("added.push(smsLogEntry(q, smsBlock(q.ts), o, r, true));", "added.push(smsLogEntry(q, smsBlock(q.ts), o, r, false));")], ['U:links:bulk']),
    ('undo: a loan with payments is removed', S, [("    if (Array.isArray(debt.pays) && debt.pays.length) return smsUndoMsg('عليها دفعات مسجّلة، احذفيها من الديون والسلف لو تبين.');\n", "")], ['U:links:loans: undo']),
    ('undo: a loan stays in the debts', S, [("    D.debts.splice(k, 1);   /* its counting (debt.cn) goes with it: the month adds up what sits in D.debts */\n", "")], ['U:links:loans: undo']),
    ('undo: a changed item cell is overwritten', S, [("if (!cd || fxLocked(c.y, c.m) || JSON.stringify(cd.v[c.id]) !== JSON.stringify(c.now)) return gone;", "if (!cd || fxLocked(c.y, c.m)) return gone;")], ['U:links:stc: undo does not']),
    ('undo: a repayment stays on the loan', S, [("    pr.forEach(function (z) { z[0].pays.splice(z[1], 1); });\n", "")], ['U:links:pay link']),
    ('undo: a repayment keeps its expense', S, [("    d.x.splice(k, 1);\n  } else if (t === 'sal' && e.r) {", "  } else if (t === 'sal' && e.r) {")], ['U:links:pay link']),
    ('undo: an income stays in the month', S, [("    d.inc.splice(k, 1);\n", "")], ['U:links:inc link']),
    # ================= the review sheet, the settings, saved data =================
    ('review: money in is not asked about by default', S, [("(!isOut && (v === 'inc' || v === 'sale' || v === 'incit')) ? 'ask' : 'auto'", "'auto'")], ['U:links:dad: a link']),
    ('review: a link that asks forgets her last choice', S, [("if (L.ask || ($('smlkup') && $('smlkup').checked)) {", "if (($('smlkup') && $('smlkup').checked)) {")], ['U:links:dad: a link']),
    ('review: a closed month offers the salary choices', S, [("    if (lockd && inPre !== 'loan') inPre = 'skip';\n", "")], ['U:links:closed month: a link never']),
    ('review: a closed month turns a loan link into something else', S, [("    if (lockd && inPre !== 'loan') inPre = 'skip';\n", "    if (lockd) inPre = 'skip';\n")], ['U:links:closed month: a link never']),
    ('review: a closed month offers income', S, [("    if (!lockd) io.push(['inc', 'دخل إضافي لهذي الفترة'], ['sale', 'بيع أصل (دخل إضافي)'], ['incit', 'دخل لبند معين']);", "    io.push(['inc', 'دخل إضافي لهذي الفترة'], ['sale', 'بيع أصل (دخل إضافي)'], ['incit', 'دخل لبند معين']);")], ['U:links:salary: the closed']),
    ('review: a closed month offers the items', S, [("links = lockd ? [] : smsLinkable(b, Y);", "links = smsLinkable(b, Y);")], ['U:links:closed month']),
    ('review: the loan name forgets the name she used', S, [("v === 'loan' ? ((L && (L.who || L.nm)) || p.mer || '') : nameVal;", "v === 'loan' ? ((L && L.who) || p.mer || '') : nameVal;")], ['U:links:dad: a link']),
    ('review: a loan repaid under another name is not found', S, [("      var dm = smsDebtorFor(p, debtors, smsD().links);", "      var dm = smsDebtorFor(p, debtors, []);")], ['U:links:dad: a loan called']),
    ('review: an own-account move can be added', S, [("if (isOwn) { P.splice(i, 1); smsDone(i, 'تم التجاهل'); return; }", "if (false) { P.splice(i, 1); smsDone(i, 'تم التجاهل'); return; }")], ['U:links:own accounts']),
    ('review: «ignore all own-account moves» ignores everything', S, [("  s.pend = s.pend.filter(function (q) { return q.kind !== 'own'; });", "  s.pend = [];")], ['U:links:own accounts']),
    ('bulk: the links are not applied', S, [("    var r = smsLinksApplyAll(), n = r.done + r.ign;", "    var r = { done: 0, held: 0, ign: 0 }, n = r.done + r.ign;")], ['U:links:bulk']),
    ('bulk: a linked message is added with the plain ones', S, [("    if (smsLinkOf(p)) { sk.lk++; return; }\n", "")], ['U:links:bulk']),
    ('settings: the list of links is not offered', S, [("((s.links || []).length ? '<div class=\"rw\"><button class=\"bt g\" id=\"smlk\">", "(false ? '<div class=\"rw\"><button class=\"bt g\" id=\"smlk\">")], ['U:links:settings']),
    ('settings: a link cannot be deleted from the list', S, [("if (b.dataset.smsLdel !== undefined) { smsLinkDel(b.dataset.smsLdel);", "if (b.dataset.smsLdel !== undefined) { ")], ['U:links:settings']),
    ('settings: the list shows a link as markup', S, [("'</b><br><span class=\"mut\">' + esc(smsLinkLabel(L))", "'</b><br><span class=\"mut\">' + smsLinkLabel(L)")], ['U:links:bad saved data']),
    ('saved links are not cleaned on load', S, [("s.links = Array.isArray(s.links) ? s.links.filter(smsLinkOk).slice(-SMS_LINK_MAX) : [];", "s.links = s.links;")], ['U:links:bad saved data']),
    ('the waiting messages of the version before are not read again', S, [("{ s.v = 3; s.since = 0; smsReread(s); }", "{ s.v = 3; s.since = 0; }")], ['U:links:data of the version']),
    ('the version before is not scanned again', S, [("{ s.v = 3; s.since = 0; smsReread(s); }", "{ s.v = 3; smsReread(s); }")], ['U:links:data of the version']),
    ('a charity sender is not a gift', S, [("['give', /^(?:ehsan|احسان|إحسان)/i]", "['give', /^(?:zzzz)/i]")], PURE),
    ('the sender group is not used for a new expense', S, [("sgp = g[1] === 'other' ? smsSenderGroup(p.src) : ''", "sgp = ''")], ['U:links:senders:']),
]

mutlib.run_all(MUTANTS, PURE + PAGE, 'links')
