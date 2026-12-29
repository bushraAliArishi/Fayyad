#!/usr/bin/env python3
"""Deliberate breakages of the 1.17.1 code: her list of OTHER accounts («حساباتي الثانية»). A transfer or a deposit whose OTHER side is on her list is ignored by itself
and written to the list she can undo from. Each breakage must make a test fail.

Same engine as the other mutate_*.py scripts (see mutlib.py), plus
  N:mine   node tests of the pure functions (tests/sms-mine.test.js)
  U:mine[:text]   browser tests in the real page (uitests/sms-mine.ui.test.js); the text is a piece of the name of the section that should catch the breakage,
                  and the whole file runs before a breakage is called alive

    python3 -I uitests/mutate_sms_mine.py            all breakages
    python3 -I uitests/mutate_sms_mine.py 3 7        only these numbers
    python3 -I uitests/mutate_sms_mine.py --check    only prove that every piece to break is found exactly once

Left out on purpose (the result is the same with or without the piece):
  - the final «.trim()» of the entry in smsMineParse (smsNorm trims already), and the entry written as typed in smsMineAdd (smsD cleans the list again every time the page reads it),
  - «if (typeof x !== 'string') return;» in smsMineClean (smsMineParse refuses a value that is not text the same way; each guard covers the other),
  - «r.n = SMS_LABEL.own» in the sweep (smsApply already names an ignored message after its kind, and the kind is «own» by then),
  - «learn: false» and «auto: true» in the options of the sweep (an ignored message learns nothing whatever the flag says, and nothing reads the note of an ignored line),
  - the 'm' flag of the regular expression of smsMineSide (a line break is not a letter, so the marker after it is found anyway),
  - the zero-length guard «re.lastIndex++» (a match always holds the marker, so it is never empty), and the final «.trim()» (the matcher does not mind spaces around the side),
  - «!list.length» and «typeof p.raw !== 'string' || !p.raw» in smsMineHit (an empty list or a message with no text finds nothing anyway),
  - the text smsMineHit returns for a hit (the caller only asks whether there is one),
  - «if (!side) return ''» in smsMineHit (nothing is found in an empty side),
  - «if (!(s.mine && s.mine.length)) return 0» in the sweep when the list is empty (nothing in it can match, and a message already read as hers has been handled by the scan that read it).
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mutlib  # noqa: E402

mutlib.NODE_TESTS['mine'] = 'sms-mine.test.js'
mutlib.UI_TESTS['mine'] = 'sms-mine.ui.test.js'

S = 'sms.js'
PURE = ['N:mine']
SRC = open(mutlib.WWW + '/' + S, encoding='utf-8').read()


def u(text):
    return ['N:mine', 'U:mine:' + text]


def only_u(text):
    return ['U:mine:' + text]


def line(start):
    """the whole line of sms.js that starts with this text (there must be exactly one)"""
    hits = [l for l in SRC.splitlines(True) if l.startswith(start)]
    assert len(hits) == 1, (start, len(hits))
    return hits[0]


def swap(whole, old, new):
    """one piece of one line (or block) replaced; the piece must be there exactly once"""
    assert whole.count(old) == 1, (old, whole.count(old))
    return [(whole, whole.replace(old, new))]


# the names of the sections of uitests/sms-mine.ui.test.js (a piece of each is enough; no colon in them)
WHERE = 'where messages are read'
DIGITS = 'digits'
NAME = 'a name'
MAIN = 'main account never hides'
SWITCH = 'with the switch on'
UNDO = 'undo puts the plain transfer back'
REMOVE = 'removing an account'
WRITE = 'what she may write'
PASTED = 'pasted text is never ignored'
CLOSED = 'a closed month does not stop it'
NOYEAR = 'a year the app does not have'
HOSTILE = 'hostile text and damaged saved data'
BACKUP = 'a backup carries'

# ---- the pieces ----
L_NONTEXT = "  if (typeof raw !== 'string') return { ok: false, why: 'empty' };\n"
L_LEN = "  if (t.length > 40) return { ok: false, why: 'long' };\n"
L_DSHORT = "    if (dg.length < 4) return { ok: false, why: 'short' };\n"
L_DLONG = "    if (dg.length > 24) return { ok: false, why: 'long' };\n"
L_DG = line("  dg = t.replace(")
L_NOWORD = "  if (!ws.length) return { ok: false, why: 'empty' };\n"
L_ONE = line("  if (ws.length < 2 && ")
L_SHORTW = "  if (ws.some(function (x) { return x.length < 2; })) return { ok: false, why: 'short' };\n"
L_T = line("  t = smsNorm(raw)")
L_KEY = line("function smsMineKey(p)")
L_GUARD_LIST = "  if (!Array.isArray(a)) return out;\n"
L_PARSEOK = "    if (!p.ok) return;\n"
L_SEEN = "    if (seen[k]) return;\n"
L_SLICE = "  return out.slice(-SMS_MINE_MAX);\n"
L_PUSH = "    seen[k] = 1; out.push(p.e);\n"
L_SIDE = line("  var L = 'a-z")
L_CUT = line("var SMS_MINE_CUT = ")
L_NORM = "  raw = smsNorm(raw);\n  while ((m = re.exec(raw))) {\n"
L_CUTUSE = "    out.push(c ? m[1].slice(0, c.index) : m[1]);\n"
L_JOIN = "  return out.join('\\n').trim();\n"
L_DIGITS = line("function smsMineDigits(")
L_WORDS = "  return w.split(' ').every(function (x) { return h.indexOf(' ' + x + ' ') >= 0; });\n"
L_HIT_GUARD = "  if (!Array.isArray(list) || !list.length || !p || typeof p.raw !== 'string' || !p.raw) return '';\n"
L_HIT_KINDS = "  var isOut = p.kind === 'out' && p.sub === 'transfer', isIn = p.kind === 'in' && p.sub === 'deposit', side, i, e;\n"
L_HIT_NONE = "  if (!isOut && !isIn) return '';\n"
L_HIT_SIDE = "  side = smsMineSide(p.raw, isOut);\n"
L_HIT_OKP = "    if (!e.ok) continue;\n"
L_HIT_CMP = "    if (e.t === 'd' ? smsMineDigits(e.d, side) : smsMineWords(e.w, side)) return list[i];\n"
L_HIT_LOOP = "  for (i = 0; i < list.length; i++) {\n    e = smsMineParse(list[i]);\n"
L_OK = line("function smsMineOk(")
L_TAG = line("function smsMineTag(")
L_UNTAG = line("function smsMineUntag(")
L_AUTOOK = line("  if (e.p.mine !== undefined && ")
L_LOAD = line("  if (s.mine !== undefined) s.mine = smsMineClean")
L_INGEST = line("    if (smsMineHit(s.mine, p)) smsMineTag(p);")
L_SCAN = line("  var g = smsIngest(list, false), mi = smsMineSweep()")
L_SCAN_ING = "  r.auto = ar.add; r.ign = ar.ign + mi;\n  r.n = Math.max(0, g.n - ar.add - ar.ign - mi); r.noyr = g.noyr;\n"
L_SW_EMPTY = "  if (!(s.mine && s.mine.length)) return 0;\n"
L_SW_SKIP = "    if (p.noauto || typeof p.src !== 'string' || !p.src) return;\n"
L_SW_TAG = "    if (!(p.kind === 'own' && smsMineOk(p.mine))) {   /* not read as hers yet: it waited before she wrote the list */\n      if (!smsMineHit(s.mine, p)) return;\n      smsMineTag(p);\n    }\n"
L_SW_APPLY = "    b = smsBlock(p.ts); o = { v: 'skip', auto: true, learn: false }; r = smsApply(p, o);\n    if (!r.ok) return;\n"
L_SW_SPLICE = "    r.n = SMS_LABEL.own;\n    s.pend.splice(s.pend.indexOf(p), 1);\n    added.push(smsLogEntry(p, b, o, r));\n"
L_SW_LOG = "  if (added.length) s.alog = (s.alog || []).concat(added).slice(-SMS_AUTO_KEEP);\n  return added.length;\n"
L_UNDO = "  e.p.chk = 1; e.p.noauto = 1;\n  smsMineUntag(e.p);   /* 1.17.1: a message read as her other account goes back as the plain transfer it was */\n"
L_ADD_PARSE = "  if (!p.ok) return { ok: false, msg: smsMineWhy(p, text) };\n"
L_ADD_DUP = "  if (list.some(function (x) { var q = smsMineParse(x); return q.ok && smsMineKey(q) === k; })) return { ok: false, msg: 'هذا مسجّل من قبل.' };\n"
L_ADD_MAX = "  if (list.length >= SMS_MINE_MAX) return { ok: false, msg:"
L_ADD_SET = "  s.mine = list.concat([p.e]);\n"
L_WHY = line("function smsMineWhy(")
L_WHY_DIGITS = "  var digits = /^[0-9\\s*•·\\-_.]+$/.test(smsNorm(text));\n"
L_HTML_INPUT = line("    '<div class=\"rw\"><input id=\"smmi\"")
L_HTML_ROWS = line("    return '<div class=\"ln\" style=\"align-items:center;gap:10px\">")
L_WIRE_ADD = "      var r = smsMineAdd(q('smmi').value), msg = q('smmin'), k;\n      if (!r.ok) { if (msg) msg.textContent = r.msg; return; }\n      k = smsMineSweep();\n      save(); render();\n"
L_WIRE_ENTER = "    q('smmi').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); q('smmia').onclick(); } };\n"
L_WIRE_DEL = "      if (was === undefined) return;\n      s.mine.splice(i, 1); save(); render();\n"
L_SETTINGS = "'<div class=\"mut\" id=\"smst\">' + perm + '</div>' + btns + help +\n"
L_SETTINGS_BLOCK = "      smsMineHtml(s);   /* 1.17.1: only where the phone's messages are read: the list is for what the reader ignores by itself */\n"
L_CONST = "var SMS_MINE_MAX = 20;\n"

# the words that can stand on their own as markers or as cut words (the same lists as in the code, written out here so that a word dropped from the code shows)
OUT_MARKS = ['الى', 'إلى', 'لـ', 'لحساب', 'المستفيد', 'المستلم', 'to', 'beneficiary', 'recipient', 'payee']
IN_MARKS = ['من', 'from', 'المرسل', 'sender']
CUT_WORDS = ['by', 'on', 'using', 'via', 'with', 'date', 'card', 'ending', 'at', 'to', 'from', 'in', 'your', 'amount', 'balance', 'remaining', 'available', 'sar', 'sr',
             'في', 'بـ', 'بواسطة', 'بتاريخ', 'بطاقة', 'بالبطاقة', 'ببطاقة', 'باستخدام', 'إلى', 'الى', 'لحساب', 'لحسابك', 'حسابك', 'بمبلغ', 'مبلغ', 'الرصيد', 'رصيد', 'ريال']
OUT_JOIN = '|'.join(OUT_MARKS)
IN_JOIN = '|'.join(IN_MARKS)
CUT_JOIN = '|'.join(CUT_WORDS)
assert "'" + OUT_JOIN + "'" in L_SIDE and "'" + IN_JOIN + "'" in L_SIDE, 'the marker lists changed: update this script'
assert '(?:' + CUT_JOIN + ')' in L_CUT, 'the cut words changed: update this script'


def without(words, w):
    rest = [x for x in words if x != w]
    return '|'.join(rest)


for _n in (WHERE, DIGITS, NAME, MAIN, SWITCH, UNDO, REMOVE, WRITE, PASTED, CLOSED, NOYEAR, HOSTILE, BACKUP):
    assert ':' not in _n, 'a section name with a colon is cut by the engine: ' + _n

MUTANTS = []


def add(name, pairs, tests=None):
    MUTANTS.append((name, S, pairs) if tests is None else (name, S, pairs, tests))


# ======================= one entry as she typed it (pure) =======================
add('parse: a value that is not text is read as text', [(L_NONTEXT, '')])
add('parse: 41 letters are accepted', [(L_LEN, L_LEN.replace('> 40', '> 41'))])
add('parse: the length of a name is not checked', [(L_LEN, '')])
add('parse: 3 digits are an account', [(L_DSHORT, L_DSHORT.replace('< 4', '< 3'))])
add('parse: 5 digits are needed for an account', [(L_DSHORT, L_DSHORT.replace('< 4', '< 5'))])
add('parse: the digits are not checked for the least', [(L_DSHORT, '')])
add('parse: 25 digits are accepted', [(L_DLONG, L_DLONG.replace('> 24', '> 25'))])
add('parse: 23 digits are the most', [(L_DLONG, L_DLONG.replace('> 24', '> 22'))])
add('parse: the digits are not checked for the most', [(L_DLONG, '')])
for sep, nm in [('*', 'stars'), ('•', 'bullets'), ('·', 'middle dots'), ('\\-', 'dashes'), ('_', 'underscores'), ('.', 'dots')]:
    add('parse: %s inside the digits are not ignored' % nm, swap(L_DG, '[\\s*•·\\-_.]', '[\\s*•·\\-_.]'.replace(sep, '', 1)))
add('parse: spaces inside the digits are not ignored', swap(L_DG, '[\\s*•·\\-_.]', '[*•·\\-_.]'))
add('parse: a text of only marks is accepted as a word', [(L_NOWORD, '')])
add('parse: one word alone is a name', swap(L_ONE, 'ws.length < 2', 'ws.length < 1'))
add('parse: an IBAN may not stand alone', swap(L_ONE, ' && !/^[a-z]{2}[0-9]{2}[a-z0-9]{11,30}$/.test(w)', ''))
add('parse: any code of letters and digits stands alone', swap(L_ONE, '[a-z0-9]{11,30}', '[a-z0-9]{1,30}'))
add('parse: an IBAN needs 10 characters after its start', swap(L_ONE, '{11,30}', '{10,30}'))
add('parse: an IBAN needs 12 characters after its start', swap(L_ONE, '{11,30}', '{12,30}'))
add('parse: an IBAN may have 31 characters after its start', swap(L_ONE, '{11,30}', '{11,31}'))
add('parse: an IBAN may have 29 characters after its start', swap(L_ONE, '{11,30}', '{11,29}'))
add('parse: an IBAN may start with digits', swap(L_ONE, '[a-z]{2}[0-9]{2}', '[a-z0-9]{2}[0-9]{2}'))
add('parse: a word of one letter is accepted', [(L_SHORTW, L_SHORTW.replace('x.length < 2', 'x.length < 1'))])
add('parse: a word of two letters is refused', [(L_SHORTW, L_SHORTW.replace('x.length < 2', 'x.length < 3'))])
add('parse: the short words are not checked', [(L_SHORTW, '')])
add('parse: spaces around and inside are kept', swap(L_T, ".replace(/\\s+/g, ' ')", ''))
# ======================= the list as it is kept (pure) =======================
add('key: the order of the words matters', swap(L_KEY, ".sort()", ''))
add('clean: a value that is not a list is walked', [(L_GUARD_LIST, '')])
add('clean: an entry that is not an entry is kept', [(L_PARSEOK, '')])
add('clean: an entry twice is kept twice', [(L_SEEN, '')])
add('clean: the oldest 20 are kept', [(L_SLICE, '  return out.slice(0, SMS_MINE_MAX);\n')])
add('clean: the list has no limit', [(L_SLICE, '  return out;\n')])
add('clean: the entry is kept as it was written', [(L_PUSH, '    seen[k] = 1; out.push(x);\n')])
add('clean: the limit is 21', [(L_CONST, 'var SMS_MINE_MAX = 21;\n')])
add('clean: the limit is 200', [(L_CONST, 'var SMS_MINE_MAX = 200;\n')])
# ======================= the other side of a transfer (pure) =======================
for w in OUT_MARKS:
    add('side: «%s» is no marker for money out' % w, swap(L_SIDE, "'" + OUT_JOIN + "'", "'" + without(OUT_MARKS, w) + "'"))
for w in IN_MARKS:
    add('side: «%s» is no marker for money in' % w, swap(L_SIDE, "'" + IN_JOIN + "'", "'" + without(IN_MARKS, w) + "'"))
add('side: the markers of money in are used for money out', swap(L_SIDE, '(isOut ?', '(!isOut ?'))
add('side: the marker may sit inside another word (before it)', swap(L_SIDE, "'(?:^|[^' + L + '])(?:'", "'(?:'"))
add('side: the marker may be the start of another word', swap(L_SIDE, "')(?![' + L + '])", "')"))
add('side: a colon of the wide kind is not skipped', swap(L_SIDE, '[:：]?', '[:]?'))
add('side: the side is the rest of the message, not the line', swap(L_SIDE, '([^\\\\n]*)', '([\\\\s\\\\S]*)'))
add('side: capital letters are not markers', swap(L_SIDE, "'gim'", "'gm'"))
add('side: only the first marker is read', [(L_NORM, "  raw = smsNorm(raw);\n  while (!out.length && (m = re.exec(raw))) {\n")])
add('side: the text is not normalised', [(L_NORM, "  while ((m = re.exec(raw))) {\n")])
add('side: the side never stops early', [(L_CUTUSE, "    out.push(m[1]);\n")])
add('side: the side stops one piece too late', [(L_CUTUSE, "    out.push(c ? m[1].slice(0, c.index + c[0].length) : m[1]);\n")])
add('side: each side is not on its own line', [(L_JOIN, "  return out.join(' ').trim();\n")])
for w in CUT_WORDS:
    add('cut: «%s» does not end the side' % w, swap(L_CUT, '(?:' + CUT_JOIN + ')', '(?:' + without(CUT_WORDS, w) + ')'))
add('cut: a word that only starts like a cut word ends the side', swap(L_CUT, '(?=[\\s:]|$)', ''))
add('cut: a word right before a colon does not end the side', swap(L_CUT, '(?=[\\s:]|$)', '(?=[\\s]|$)'))
add('cut: a word at the very end of the text does not end the side', swap(L_CUT, '(?=[\\s:]|$)', '(?=[\\s:])'))
add('cut: the cut word may be glued to the name', swap(L_CUT, '\\s+(?:' + CUT_JOIN + ')', '\\s*(?:' + CUT_JOIN + ')'))
DATE = '\\d{1,4}[\\/\\-]\\d{1,2}[\\/\\-]\\d{1,4}'
add('cut: a date with dashes does not end the side', swap(L_CUT, DATE, '\\d{1,4}[\\/]\\d{1,2}[\\/]\\d{1,4}'))
add('cut: a date with slashes does not end the side', swap(L_CUT, DATE, '\\d{1,4}[\\-]\\d{1,2}[\\-]\\d{1,4}'))
add('cut: no date ends the side', swap(L_CUT, '|\\s+\\d{1,4}[\\/\\-]\\d{1,2}[\\/\\-]\\d{1,4}', ''))
add('cut: the cut is case sensitive', swap(L_CUT, '/i;', '/;'))
# ======================= the digits and the words (pure) =======================
add('digits: the digits may sit inside a longer number (before)', swap(L_DIGITS, "'(?:^|[^0-9])' + d", "d"))
add('digits: the digits may sit inside a longer number (after)', swap(L_DIGITS, "(?![0-9])", ""))
add('digits: the digits may sit at the very start only', swap(L_DIGITS, "'(?:^|[^0-9])'", "'^'"))
add('words: one word of the entry is enough', [(L_WORDS, "  return w.split(' ').some(function (x) { return h.indexOf(' ' + x + ' ') >= 0; });\n")])
add('words: a word may be inside another word', [(L_WORDS, "  return w.split(' ').every(function (x) { return h.indexOf(x) >= 0; });\n")])
add('words: the words are looked up in the text as it was written', [("  var h = ' ' + smsWn(text) + ' ';\n", "  var h = ' ' + String(text).toLowerCase() + ' ';\n")])
# ======================= does this message name one of her accounts (pure) =======================
add('hit: a value that is not a list is read as a list', [(L_HIT_GUARD, L_HIT_GUARD.replace('!Array.isArray(list) || ', ''))])
add('hit: a missing message is not guarded', [(L_HIT_GUARD, L_HIT_GUARD.replace(' || !p ||', ' ||'))])
add('hit: any message can be one of hers', [(L_HIT_NONE, '')])
add('hit: any purchase out can be one of hers', swap(L_HIT_KINDS, " && p.sub === 'transfer'", ''))
add('hit: any deposit or salary or refund can be one of hers', swap(L_HIT_KINDS, " && p.sub === 'deposit'", ''))
add('hit: a transfer that came in can be read as one that went out', swap(L_HIT_KINDS, "isOut = p.kind === 'out' && ", "isOut = "))
add('hit: a deposit that went out can be read as one that came in', swap(L_HIT_KINDS, "isIn = p.kind === 'in' && ", "isIn = "))
add('hit: money out is read from the side of money in', [(L_HIT_SIDE, "  side = smsMineSide(p.raw, !isOut);\n")])
add('hit: every message is read as money out', [(L_HIT_SIDE, "  side = smsMineSide(p.raw, true);\n")])
add('hit: the whole message is looked at, not the other side', [(L_HIT_SIDE, "  side = smsNorm(p.raw);\n")])
add('hit: a damaged entry of the list is not passed over', [(L_HIT_OKP, '')])
add('hit: the last matching entry is named', [(L_HIT_LOOP, "  for (i = list.length - 1; i >= 0; i--) {\n    e = smsMineParse(list[i]);\n")])
add('hit: a name is looked up as digits', [(L_HIT_CMP, "    if (smsMineDigits(e.d || e.w, side)) return list[i];\n")])
# ======================= the mark on a message (pure) =======================
add('ok: any two values are a good mark', [(L_OK, "function smsMineOk(m) { return Array.isArray(m) && m.length === 2; }\n")])
add('ok: a transfer that came in is a good mark', [(L_OK, L_OK.replace("(m[0] === 'out' && m[1] === 'transfer')", "(m[0] === 'out' && m[1] === 'transfer') || (m[0] === 'in' && m[1] === 'transfer')"))])
add('ok: a purchase is a good mark', [(L_OK, L_OK.replace("(m[0] === 'out' && m[1] === 'transfer')", "(m[0] === 'out' && m[1] === 'purchase')"))])
add('ok: a deposit that went out is a good mark', [(L_OK, L_OK.replace("(m[0] === 'in' && m[1] === 'deposit')", "(m[0] === 'out' && m[1] === 'deposit')"))])
add('ok: a text is a good mark', [(L_OK, L_OK.replace('Array.isArray(m) && ', ''))])
add('ok: a mark of three values is good', [(L_OK, L_OK.replace(' && m.length === 2', ''))])
add('tag: the message does not remember what it was', [(L_TAG, "function smsMineTag(p) { p.kind = 'own'; p.sub = 'own'; }\n")])
add('tag: the message stays what it was', [(L_TAG, "function smsMineTag(p) { p.mine = [p.kind, p.sub]; }\n")])
add('tag: the message keeps its sub', [(L_TAG, L_TAG.replace(" p.sub = 'own';", ''))])
add('tag: the message remembers the wrong thing', [(L_TAG, L_TAG.replace('[p.kind, p.sub]', "['out', 'transfer']"))])
add('untag: the message does not go back', [(L_UNTAG, "function smsMineUntag(p) { delete p.mine; }\n")])
add('untag: the mark stays', [(L_UNTAG, L_UNTAG.replace(' delete p.mine;', ''))])
add('untag: a damaged mark is trusted', [(L_UNTAG, L_UNTAG.replace('if (smsMineOk(p.mine)) { p.kind = p.mine[0]; p.sub = p.mine[1]; }', 'if (p.mine) { p.kind = p.mine[0]; p.sub = p.mine[1]; }'))])
add('untag: the kind and the sub change places', [(L_UNTAG, L_UNTAG.replace('p.kind = p.mine[0]; p.sub = p.mine[1];', 'p.kind = p.mine[1]; p.sub = p.mine[0];'))])
add('log: the mark of a line is not checked', [(L_AUTOOK, '')])
add('log: a mark on a message that is not hers is good', [(L_AUTOOK, L_AUTOOK.replace("!(kd === 'own' && smsMineOk(e.p.mine))", "!smsMineOk(e.p.mine)"))])
add('log: any mark of a message that is hers is good', [(L_AUTOOK, L_AUTOOK.replace("!(kd === 'own' && smsMineOk(e.p.mine))", "kd !== 'own'"))])
add('log: a mark is refused whatever it is', [(L_AUTOOK, L_AUTOOK.replace("!(kd === 'own' && smsMineOk(e.p.mine))", "true"))])
# ======================= in the real page =======================
add('load: the saved list is not cleaned', [(L_LOAD, '')], u(HOSTILE))
add('load: the list is made when there is none', swap(L_LOAD, 'if (s.mine !== undefined)', 'if (true)'), u(WHERE))
add('ingest: a message is not read as hers when it is read', [(L_INGEST, '')], u(PASTED))
add('ingest: every message is read as hers when there is a list', swap(L_INGEST, 'if (smsMineHit(s.mine, p))', 'if (s.mine && s.mine.length)'), u(MAIN))
add('scan: the list is not looked at after a scan', swap(L_SCAN, 'mi = smsMineSweep()', 'mi = 0'), u(DIGITS))
add('scan: the banner does not count what the list ignored', [(L_SCAN_ING, L_SCAN_ING.replace('r.ign = ar.ign + mi;', 'r.ign = ar.ign;'))], u(DIGITS))
add('scan: what the list ignored is still counted as waiting', [(L_SCAN_ING, L_SCAN_ING.replace(' - mi)', ')'))], u(DIGITS))
add('sweep: nothing waiting is ignored when an account is added', [(L_WIRE_ADD, L_WIRE_ADD.replace('k = smsMineSweep();', 'k = 0;'))], u(DIGITS))
add('sweep: it works only when the switch is on', [(L_SW_EMPTY, "  if (!(s.mine && s.mine.length) || !s.auto) return 0;\n")], u(DIGITS))
add('sweep: a message she took back is ignored again', [(L_SW_SKIP, L_SW_SKIP.replace('p.noauto || ', ''))], u(UNDO))
add('sweep: pasted text is ignored', [(L_SW_SKIP, "    if (p.noauto) return;\n")], u(PASTED))
add('sweep: every waiting message is ignored when there is a list', [(L_SW_TAG, "    smsMineTag(p);\n")], u(MAIN))
add('sweep: a message is ignored without being tagged', [(L_SW_TAG, L_SW_TAG.replace('      smsMineTag(p);\n', ''))], u(DIGITS))
add('sweep: a message that did not apply is ignored anyway', [(L_SW_APPLY, L_SW_APPLY.replace('    if (!r.ok) return;\n', ''))], u(NOYEAR))
add('sweep: the message stays in the waiting list', [(L_SW_SPLICE, L_SW_SPLICE.replace('    s.pend.splice(s.pend.indexOf(p), 1);\n', ''))], u(DIGITS))
add('sweep: no line is written for what it ignored', [(L_SW_SPLICE, L_SW_SPLICE.replace('    added.push(smsLogEntry(p, b, o, r));\n', ''))], u(DIGITS))
add('sweep: the lines are not kept in the list', [(L_SW_LOG, "  return added.length;\n")], u(DIGITS))
add('undo: the plain transfer does not come back', [(L_UNDO, L_UNDO.replace("  smsMineUntag(e.p);   /* 1.17.1: a message read as her other account goes back as the plain transfer it was */\n", ''))], u(UNDO))
add('undo: nothing stops the list from taking it again', [(L_UNDO, L_UNDO.replace(' e.p.noauto = 1;', ''))], u(UNDO))
add('add: a second entry that means the same is accepted', [(L_ADD_DUP, '')], u(WRITE))
add('add: the limit is not kept', swap(L_ADD_MAX, "list.length >= SMS_MINE_MAX", "false"), u(WRITE))
add('add: the new entry goes first', [(L_ADD_SET, "  s.mine = [p.e].concat(list);\n")], u(WRITE))
add('add: an entry that is not good is accepted', [(L_ADD_PARSE, '')], u(WRITE))
add('add: the reason for a refusal is the same for all', [(L_WHY_DIGITS, "  var digits = false;\n")], u(WRITE))
add('wire: the reason is not shown', [(L_WIRE_ADD, L_WIRE_ADD.replace('if (msg) msg.textContent = r.msg; ', ''))], u(WRITE))
add('wire: the page is not drawn again after an addition', [(L_WIRE_ADD, L_WIRE_ADD.replace('      save(); render();\n', ''))], u(DIGITS))
add('wire: an addition is not saved', [(L_WIRE_ADD, L_WIRE_ADD.replace('      save(); render();\n', '      render();\n'))], u(BACKUP))
add('wire: the key «Enter» does not add', [(L_WIRE_ENTER, '')], u(WRITE))
add('wire: the first entry is removed instead of the one chosen', [(L_WIRE_DEL, L_WIRE_DEL.replace('splice(i, 1)', 'splice(0, 1)'))], u(REMOVE))
add('wire: a removal is not saved', [(L_WIRE_DEL, L_WIRE_DEL.replace('save(); render();', 'render();'))], u(REMOVE))
add('wire: a removal is not drawn', [(L_WIRE_DEL, L_WIRE_DEL.replace('save(); render();', 'save();'))], u(REMOVE))
add('wire: an entry that is not there is removed anyway', [(L_WIRE_DEL, L_WIRE_DEL.replace('      if (was === undefined) return;\n', ''))], u(REMOVE))
add('html: an entry is written into the page as it is', [(L_HTML_ROWS, L_HTML_ROWS.replace('esc(x)', 'x'))], u(HOSTILE))
add('html: every button removes the first entry', [(L_HTML_ROWS, L_HTML_ROWS.replace("' + i + '", "0"))], u(REMOVE))
add('html: the box takes more than 40 letters', swap(L_HTML_INPUT, ' maxlength="40"', ''), u(WHERE))
add('html: the list is shown even without the permission to read messages', [(L_SETTINGS, L_SETTINGS.replace('btns + help +', "btns + help + (st === 'granted' ? '' : smsMineHtml(s)) +"))], u(WHERE))
add('html: the list is not shown where messages are read', [(L_SETTINGS_BLOCK, "      '';\n")], u(WHERE))


if __name__ == '__main__':
    mutlib.run_all(MUTANTS, PURE, 'mine')
