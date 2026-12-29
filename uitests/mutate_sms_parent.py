#!/usr/bin/env python3
"""Deliberate breakages of the 1.17.0 code: a bank message that becomes a NEW line can be put under an item («يدخل ضمن بند»), by hand in the review sheet and
by a link that remembers the item. Each one must make a test fail.

Same engine as the other mutate_*.py scripts (see mutlib.py), plus
  N:parent   node tests of the pure functions (tests/sms-parent.test.js)
  U:parent[:text]   browser tests in the real page (uitests/sms-parent.ui.test.js); the text is a piece of the section name that should catch the breakage,
                    and the whole file runs before a breakage is called alive

    python3 -I uitests/mutate_sms_parent.py            all breakages
    python3 -I uitests/mutate_sms_parent.py 3 7        only these numbers
    python3 -I uitests/mutate_sms_parent.py --check    only prove that every piece to break is found exactly once

Left out on purpose (the result is the same with or without the piece): the cut of an id to 60 characters in the link (an item id is never that long), the guard of an
empty id in smsParentOf (smsLinkOk and smsApply already refuse an empty one), the check that a remembered item is still offered before it is preselected (an option that
is not there cannot be selected anyway), and the guard «v === 'new'» before the item is put in the saved choice (every other choice ignores it),
the «display:none» the hint box starts with (the sheet draws the box again right after it is built, so the start never shows), the item saved as an empty text when nothing is
chosen (smsApply treats an empty item as none, the same as the guard that «apply: an empty item is looked up» breaks), and the rounding of the total in the hint (the money
formatter rounds to two places by itself).
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mutlib  # noqa: E402

mutlib.NODE_TESTS['parent'] = 'sms-parent.test.js'
mutlib.UI_TESTS['parent'] = 'sms-parent.ui.test.js'

S = 'sms.js'
PURE = ['N:parent']


def u(text):
    return ['N:parent', 'U:parent:' + text]


# the names of the sections of uitests/sms-parent.ui.test.js (a piece of each is enough; no colon in them)
DROP = 'the items a line can go under'
NONE = 'no item to put it under'
SAVE = 'the line goes under the item, the item itself'
TWO = 'two messages under the same item'
DEFAULT = 'keeps a plain line as before'
HINT = 'follows the item, the amount and the choice'
OTHER = 'other choices never put anything'
LINK = 'the choice is remembered'
SWITCH = 'the switch adds the next message'
GONE = 'the item is gone, the message waits'
UPDATE = 'changes the item, and without it'
ASKS = 'asks every time remembers'
APPLY = 'one tap puts every waiting message'
CLOSED = 'closed month'
REFUSED = 'is gone, under another item'
ONLYNEW = 'only a new line takes an item'
LATER = 'a message that pays the item'

OK_LINE = "  if (L.pa !== undefined && !(L.a === 'new' && ((typeof L.pa === 'string' && L.pa.length > 0 && L.pa.length <= 60) || smsNum(L.pa)))) return false;\n"
PAN_LINE = "  if (L.pan !== undefined && !(L.pa !== undefined && smsStr(L.pan, 60))) return false;\n"


def okline(old, new):
    assert OK_LINE.count(old) == 1, old
    return [(OK_LINE, OK_LINE.replace(old, new))]


APPLY_PIECE = ("  var pn = null;\n  if (!lockd && o.pa != null && o.pa !== '') {\n    pn = smsParentOf(d, Y.items, b, o.pa);\n"
               "    if (!pn) return { ok: false, msg: 'البند اللي اخترتي ما عاد موجود، اختاري غيره أو «بدون»' };\n  }\n")


def applyp(old, new):
    assert APPLY_PIECE.count(old) == 1, old
    return [(APPLY_PIECE, APPLY_PIECE.replace(old, new))]


PARENTS_LINE = "    if (!smsItemOk(it, b) || it.pa || out.length >= SMS_PARENT_MAX) return;\n"
PUSH_LINE = "    out.push({ id: it.id, n: it.n, a: Array.isArray(e) ? +e[0] || 0 : 0, paid: Array.isArray(e) && e[1] ? 1 : 0 });\n"
HINT_LINE = ("      var par = $('sm7') ? parentBy($('sm7').value) : null, pt = v === 'new' && par && am > 0 ? 'ينضاف تحت «' + par.n + '»: إجماله يصير ' + "
             "fm(smsRound(smsItemSum(par.a, smsKidsOf(b, Y, par.id), par.paid).all + am)) + '، و«' + par.n + '» نفسه ما يتغيّر.' : '';\n")


def hintl(old, new):
    assert HINT_LINE.count(old) == 1, old
    return [(HINT_LINE, HINT_LINE.replace(old, new))]


OPT_LINE = ("(parents.length ? '<label>يدخل ضمن بند (يُحسب مع تحويله)</label><select id=\"sm7\"><option value=\"\">بدون</option>' + parents.map(function (x) { "
            "return '<option value=\"' + esc(x.id) + '\"' + (parPre === String(x.id) ? ' selected' : '') + '>' + esc(x.n) + (x.a > 0 ? ' — ' + fm(x.a) : '') + '</option>'; })"
            ".join('') + '</select><div class=\"mut\" id=\"smpah\" style=\"display:none;margin-top:6px\"></div>' : '')")


def optl(old, new):
    assert OPT_LINE.count(old) == 1, old
    return [(OPT_LINE, OPT_LINE.replace(old, new))]


# (what is broken, file, [(exact text, replacement)], tests)
MUTANTS = [
    # ---- what a link may hold (pure) ----
    ('link: the item is not checked at all', S, [(OK_LINE, '')], PURE),
    ('link: an item is accepted on any kind of link', S, okline("L.a === 'new' && ((typeof", "((typeof"), PURE),
    ('link: an empty item id is accepted', S, okline("L.pa.length > 0 &&", "L.pa.length >= 0 &&"), PURE),
    ('link: an item id of 61 characters is accepted', S, okline("L.pa.length <= 60)", "L.pa.length <= 61)"), PURE),
    ('link: an item id as a number is refused', S, okline(" || smsNum(L.pa)", ""), PURE),
    ('link: an item id of any kind of text-like value is accepted', S, okline("typeof L.pa === 'string' && L.pa.length > 0 && L.pa.length <= 60", "L.pa.length > 0 && L.pa.length <= 60"), PURE),
    ('link: a number that is not a number is accepted', S, okline("|| smsNum(L.pa)", "|| typeof L.pa === 'number'"), PURE),
    ('link: the name of the item is not checked', S, [(PAN_LINE, '')], PURE),
    ('link: a name without an item is accepted', S, [(PAN_LINE, PAN_LINE.replace("L.pa !== undefined && smsStr(L.pan, 60)", "smsStr(L.pan, 60)"))], PURE),
    ('link: any name is accepted', S, [(PAN_LINE, PAN_LINE.replace("!(L.pa !== undefined && smsStr(L.pan, 60))", "!(L.pa !== undefined)"))], PURE),
    ('link: a name of 61 characters is accepted', S, [(PAN_LINE, PAN_LINE.replace("smsStr(L.pan, 60)", "smsStr(L.pan, 61)"))], PURE),
    # ---- what a link does with it (pure) ----
    ('plan: a link whose item is gone is not held', S, [("      else if (L.pa !== undefined && !(env.parent && env.parent.found)) r.why = 'noparent';   /* 1.17.0: the item the line goes under is gone */\n", "")], PURE),
    ('plan: the item is taken as found without looking', S, [("!(env.parent && env.parent.found)) r.why = 'noparent';", "!(env.parent)) r.why = 'noparent';")], PURE),
    ('plan: a link without an item is held', S, [("else if (L.pa !== undefined && !(env.parent", "else if (!(env.parent")], PURE),
    ('plan: a missing item comes before a duplicate', S, [("      if (env.dup) r.why = 'dup';\n      else if (L.pa !== undefined && !(env.parent && env.parent.found)) r.why = 'noparent';   /* 1.17.0: the item the line goes under is gone */\n",
                                                           "      if (L.pa !== undefined && !(env.parent && env.parent.found)) r.why = 'noparent';\n      else if (env.dup) r.why = 'dup';\n")], PURE),
    ('opts: the item is not passed on', S, [("      if (L.pa !== undefined) o.pa = String(L.pa);   /* 1.17.0: put the line under this item */\n", "")], PURE),
    ('opts: the item is passed on as it is (a number stays a number)', S, [("o.pa = String(L.pa);   /* 1.17.0", "o.pa = L.pa;   /* 1.17.0")], PURE),
    ('opts: every link passes an item on', S, [("      if (L.pa !== undefined) o.pa = String(L.pa);   /* 1.17.0", "      o.pa = String(L.pa);   /* 1.17.0")], PURE),
    ('label: the item is not named', S, [("a += L.pan ? ' ضمن «' + L.pan + '»' : ' ضمن بند';", "a += ' ضمن بند';")], PURE),
    ('label: a link with an item says nothing about it', S, [("  if (L.a === 'new' && L.pa !== undefined) a += L.pan ? ' ضمن «' + L.pan + '»' : ' ضمن بند';   /* 1.17.0 */\n", "")], PURE),
    ('label: a link without an item names one', S, [("if (L.a === 'new' && L.pa !== undefined) a +=", "if (L.a === 'new') a +=")], PURE),
    # ---- the items a line can go under (pure) ----
    ('parents: an item that sits under another item is offered', S, [(PARENTS_LINE, PARENTS_LINE.replace(" || it.pa ||", " ||"))], PURE),
    ('parents: an occasion or a stopped item is offered', S, [(PARENTS_LINE, PARENTS_LINE.replace("!smsItemOk(it, b) || ", ""))], PURE),
    ('parents: the most is 201', S, [(PARENTS_LINE, PARENTS_LINE.replace("out.length >= SMS_PARENT_MAX", "out.length > SMS_PARENT_MAX"))], PURE),
    ('parents: the most is 2000', S, [("var SMS_PARENT_MAX = 200;", "var SMS_PARENT_MAX = 2000;")], PURE),
    ('parents: the amount is taken from the wrong place', S, [(PUSH_LINE, PUSH_LINE.replace("+e[0] || 0", "+e[1] || 0"))], PURE),
    ('parents: a damaged cell is not guarded', S, [(PUSH_LINE, PUSH_LINE.replace("Array.isArray(e) ? +e[0] || 0 : 0", "+e[0] || 0"))], PURE),
    ('parents: a damaged amount is passed on', S, [(PUSH_LINE, PUSH_LINE.replace("+e[0] || 0", "e[0]"))], PURE),
    ('parents: paid is always yes', S, [(PUSH_LINE, PUSH_LINE.replace("Array.isArray(e) && e[1] ? 1 : 0", "1"))], PURE),
    ('parents: paid is always no', S, [(PUSH_LINE, PUSH_LINE.replace("Array.isArray(e) && e[1] ? 1 : 0", "0"))], PURE),
    ('parents: the name is lost', S, [(PUSH_LINE, PUSH_LINE.replace("n: it.n, ", ""))], PURE),
    ('parents: junk input is not guarded', S, [("function smsParents(d, items, b) {\n  var out = [], cells;\n  if (!d || typeof d !== 'object' || !Array.isArray(items)) return out;\n", "function smsParents(d, items, b) {\n  var out = [], cells;\n")], PURE),
    ('parents: a list of items that is not a list is not guarded', S, [("function smsParents(d, items, b) {\n  var out = [], cells;\n  if (!d || typeof d !== 'object' || !Array.isArray(items)) return out;\n", "function smsParents(d, items, b) {\n  var out = [], cells;\n  if (!d || typeof d !== 'object') return out;\n")], PURE),
    ('parents: a month without cells is not guarded', S, [("function smsParents(d, items, b) {\n  var out = [], cells;\n  if (!d || typeof d !== 'object' || !Array.isArray(items)) return out;\n  cells = d.v && typeof d.v === 'object' ? d.v : {};\n",
                                                          "function smsParents(d, items, b) {\n  var out = [], cells;\n  if (!d || typeof d !== 'object' || !Array.isArray(items)) return out;\n  cells = d.v;\n")], PURE),
    ('parent of: an id that is not text or a number is looked up', S, [("  if (typeof id !== 'string' && !smsNum(id)) return null;\n  sid = String(id);\n", "  sid = String(id);\n")], PURE),
    ('parent of: ids are compared strictly (a number never finds a text id)', S, [("if (!hit && String(x.id) === sid) hit = x;", "if (!hit && x.id === id) hit = x;")], PURE),
    ('parent of: the last one is found', S, [("if (!hit && String(x.id) === sid) hit = x;", "if (String(x.id) === sid) hit = x;")], PURE),
    ('parent of: an item that is not offered is found', S, [("  smsParents(d, items, b).forEach(function (x) { if (!hit && String(x.id) === sid) hit = x; });\n",
                                                          "  (items || []).forEach(function (x) { if (!hit && x && String(x.id) === sid) hit = { id: x.id, n: x.n, a: 0, paid: 0 }; });\n")], PURE),
    # ---- the link looks the item up (the real month) ----
    ('env: the item is taken as found without looking', S, [("env.parent = { found: !!smsParentOf(Y.m[b.m], Y.items, b, L.pa) };", "env.parent = { found: true };")], u(GONE)),
    ('env: the item is looked up in the wrong month', S, [("env.parent = { found: !!smsParentOf(Y.m[b.m], Y.items, b, L.pa) };", "env.parent = { found: !!smsParentOf(Y.m[1], Y.items, b, L.pa) };")], u(GONE)),
    ('env: no item is ever found', S, [("env.parent = { found: !!smsParentOf(Y.m[b.m], Y.items, b, L.pa) };", "env.parent = { found: false };")], u(SWITCH)),
    # ---- writing the line ----
    ('apply: the line is not put under the item', S, [("pn ? String(pn.id) : '', 0]);", "'', 0]);")], u(SAVE)),
    ('apply: the item is written as it was chosen', S, [("pn ? String(pn.id) : '', 0]);", "pn ? pn.id : '', 0]);")], u(REFUSED)),
    ('apply: the line is put under the wrong column', S, [("o.g, 0, pn ? String(pn.id) : '', 0]);", "o.g, String(pn ? pn.id : ''), 0, 0]);")], u(SAVE)),
    ('apply: the line is ticked together with the item', S, [("pn ? String(pn.id) : '', 0]);", "pn ? String(pn.id) : '', 1]);")], u(SAVE)),
    ('apply: a closed month puts the line under the item', S, applyp("if (!lockd && o.pa != null", "if (o.pa != null"), u(CLOSED)),
    ('apply: an empty item is looked up', S, applyp("if (!lockd && o.pa != null && o.pa !== '') {", "if (!lockd && o.pa != null) {"), u(REFUSED)),
    ('apply: a missing item is not refused', S, applyp("    if (!pn) return { ok: false, msg: 'البند اللي اخترتي ما عاد موجود، اختاري غيره أو «بدون»' };\n", ""), u(REFUSED)),
    ('apply: the item is trusted without looking', S, applyp("    pn = smsParentOf(d, Y.items, b, o.pa);\n", "    pn = { id: o.pa, n: String(o.pa) };\n"), u(REFUSED)),
    ('apply: the reason for the refusal is changed', S, applyp("اخترتي ما عاد موجود", "اخترتي مو موجود"), u(REFUSED)),
    ('apply: the toast does not name the item', S, [("(pn ? ' تحت «' + pn.n + '»' : '') + ' ✓', t: 'new', n: o.name };", "' ✓', t: 'new', n: o.name };")], u(SAVE)),
    ('apply: the toast names an item when there is none', S, [("(pn ? ' تحت «' + pn.n + '»' : '')", "(' تحت «' + (pn ? pn.n : '') + '»')")], u(DEFAULT)),
    ('apply: a plain line is written with an item id', S, [("o.g, 0, pn ? String(pn.id) : '', 0]);", "o.g, 0, pn ? String(pn.id) : String(o.pa || ''), 0]);")], u(CLOSED)),
    ('words: the reason the link waits is changed', S, [("noparent: 'البند اللي ربطتي الرسالة تحته ما عاد موجود في هذا الشهر',", "noparent: 'البند ما عاد موجود',")], u(GONE)),
    # ---- the link remembers the item ----
    ('link: the item is not kept when the link is made', S, [("L.pa = String(spec.pa).slice(0, 60); L.pan = String(spec.pan || '').slice(0, 60); }   /* 1.17.0: the item the line goes under */",
                                                              "}   /* 1.17.0: the item the line goes under */")], u(LINK)),
    ('link: the name of the item is not kept when the link is made', S, [("L.pa = String(spec.pa).slice(0, 60); L.pan = String(spec.pan || '').slice(0, 60); }", "L.pa = String(spec.pa).slice(0, 60); }")], u(LINK)),
    ('link: a link for a message with an empty item keeps an empty item', S, [("if (spec.a === 'new' && spec.pa != null && spec.pa !== '') { L.pa", "if (spec.a === 'new' && spec.pa != null) { L.pa")], u(UPDATE)),
    ('link: the item is kept for any kind of link', S, [("if (spec.a === 'new' && spec.pa != null && spec.pa !== '') { L.pa", "if (spec.pa != null && spec.pa !== '') { L.pa")], u(LINK)),
    ('link: updating does not change the item', S, [("if (spec.a === 'new' && spec.pa != null && spec.pa !== '') { N.pa = String(spec.pa).slice(0, 60); N.pan = String(spec.pan || '').slice(0, 60); }", "")], u(UPDATE)),
    ('link: updating keeps the old item when none is chosen', S, [("  if (spec.c != null) N.c = spec.c;\n  if (spec.g) N.g = spec.g;\n  if (spec.a === 'new'", "  if (spec.c != null) N.c = spec.c;\n  if (spec.g) N.g = spec.g;\n  if (L.pa !== undefined) { N.pa = L.pa; N.pan = L.pan; }\n  if (spec.a === 'new'")], u(UPDATE)),
    # ---- the review sheet ----
    ('sheet: a closed month offers the items', S, [("    parents = lockd ? [] : smsParents(Y.m[b.m], Y.items, b);", "    parents = smsParents(Y.m[b.m], Y.items, b);")], u(CLOSED)),
    ('sheet: no item is ever offered', S, [("    parents = lockd ? [] : smsParents(Y.m[b.m], Y.items, b);", "    parents = [];")], u(DROP)),
    ('sheet: the items of another month are offered', S, [("parents = lockd ? [] : smsParents(Y.m[b.m], Y.items, b);", "parents = lockd ? [] : smsParents(Y.m[1], Y.items, b);")], u(DROP)),
    ('sheet: the remembered item is not chosen', S, [("parPre = String(L.pa); }", "parPre = ''; }")], u(LINK)),
    ('sheet: the dropdown is on the sheet when there is nothing to choose', S, optl("(parents.length ? '<label>", "(true ? '<label>"), u(NONE)),
    ('sheet: the dropdown is never on the sheet', S, optl("(parents.length ? '<label>", "(false ? '<label>"), u(DROP)),
    ('sheet: the dropdown does not start at «بدون»', S, optl("<option value=\"\">بدون</option>", "<option value=\"\" disabled>بدون</option>"), u(DROP)),
    ('sheet: the label is changed', S, optl("يدخل ضمن بند (يُحسب مع تحويله)", "ضمن بند"), u(DROP)),
    ('sheet: the remembered item is not selected', S, optl("(parPre === String(x.id) ? ' selected' : '')", "''"), u(LINK)),
    ('sheet: every item is selected', S, optl("(parPre === String(x.id) ? ' selected' : '')", "' selected'"), u(DROP)),
    ('sheet: the amount of the item is not shown', S, optl("(x.a > 0 ? ' — ' + fm(x.a) : '')", "''"), u(DROP)),
    ('sheet: an item of 0 is shown with its amount', S, optl("(x.a > 0 ? ' — ' + fm(x.a) : '')", "' — ' + fm(x.a)"), u(DROP)),
    ('sheet: the hint box is not there', S, optl("<div class=\"mut\" id=\"smpah\" style=\"display:none;margin-top:6px\"></div>", ""), u(SAVE)),
    ('sheet: the option value is the name', S, optl("'<option value=\"' + esc(x.id) + '\"'", "'<option value=\"' + esc(x.n) + '\"'"), u(SAVE)),
    ('sheet: the item is looked up by the wrong id', S, [("function parentBy(id) { return id ? parents.filter(function (x) { return String(x.id) === String(id); })[0] || null : null; }",
                                                         "function parentBy(id) { return id ? parents.filter(function (x) { return String(x.id) === String(id); })[1] || null : null; }")], u(SAVE)),
    ('sheet: the first item is never found (the id 0 counts as nothing)', S, [("function parentBy(id) { return id ?", "function parentBy(id) { return +id ?")], u(SAVE)),
    ('sheet: the choice does not reach the save', S, [("      if (v === 'new' && $('sm7') && $('sm7').value) o.pa = $('sm7').value;   /* 1.17.0 */\n", "")], u(SAVE)),
    ('sheet: the link does not remember the item', S, [("      if (sq) { sn.pa = String(sq.id); sn.pan = sq.n; }   /* 1.17.0 */\n", "")], u(LINK)),
    ('sheet: the link does not remember the name of the item', S, [("sn.pan = sq.n; }   /* 1.17.0 */", "}   /* 1.17.0 */")], u(LINK)),
    ('sheet: the link looks at the item for any choice', S, [("sq = $('sm7') ? parentBy($('sm7').value) : null;", "sq = null;")], u(LINK)),
    ('sheet: a link that asks every time does not take the new item', S, [("        if (L.ask || ($('smlkup') && $('smlkup').checked)) { if (smsLinkSet(L, spec) && !L.ask) extra", "        if (($('smlkup') && $('smlkup').checked)) { if (smsLinkSet(L, spec) && !L.ask) extra")], u(ASKS)),
    ('sheet: a change of the item does not update the hint', S, [("  if ($('sm7')) $('sm7').onchange = upd;\n", "")], u(HINT)),
    ('hint: shown for every choice', S, hintl("pt = v === 'new' && par && am > 0 ?", "pt = par && am > 0 ?"), u(HINT)),
    ('hint: shown without an amount', S, hintl("par && am > 0 ?", "par ?"), u(HINT)),
    ('hint: shown without an item', S, hintl("pt = v === 'new' && par && am > 0 ? 'ينضاف", "pt = v === 'new' && am > 0 ? 'ينضاف"), u(DROP)),
    ('hint: the total leaves out the line', S, hintl(".all + am))", ".all))"), u(SAVE)),
    ('hint: the total leaves out what is under the item', S, hintl("smsKidsOf(b, Y, par.id)", "[]"), u(SAVE)),
    ('hint: the total leaves out the item itself', S, hintl("smsItemSum(par.a,", "smsItemSum(0,"), u(HINT)),
    ('hint: the total counts only what is open', S, hintl(".all + am", ".open + am"), u(TWO)),
    ('hint: it says the item changes', S, hintl("، و«' + par.n + '» نفسه ما يتغيّر.", "، و«' + par.n + '» يتغيّر.") , u(SAVE)),
    ('hint: it names the wrong item', S, hintl("'ينضاف تحت «' + par.n + '»: إجماله", "'ينضاف تحت «' + par.id + '»: إجماله"), u(SAVE)),
    ('sheet: the hint is always shown', S, [("$('smpah').style.display = pt ? 'block' : 'none'; }", "$('smpah').style.display = 'block'; }")], u(DROP)),
    ('sheet: the hint is never shown', S, [("$('smpah').style.display = pt ? 'block' : 'none'; }", "$('smpah').style.display = 'none'; }")], u(SAVE)),
    ('sheet: the hint text is not set', S, [("if ($('smpah')) { $('smpah').textContent = pt; ", "if ($('smpah')) { ")], u(SAVE)),
]

if __name__ == '__main__':
    mutlib.run_all(MUTANTS, PURE, 'parent')
