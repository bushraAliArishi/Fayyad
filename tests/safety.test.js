/* node tests/safety.test.js: assets/www/safety.js, the rules for what comes into the page from outside (a backup file, a saved link).
   1) SAFE.link: only http and https addresses pass, nothing with control characters, nothing too long
   2) SAFE.anchor: the address is escaped for the attribute, so no value can close the attribute or the tag
   3) SAFE.parseBackup: JSON that cannot change a prototype, the shape the page relies on, limits on size/depth/numbers, saved links cleaned
   4) mutation check: the same battery is run on copies of safety.js that are broken on purpose; every copy must be caught.
   FAYYAD_SRC=<dir> points at another copy of the www folder (used by nobody but this file's own mutation run). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const FILE = path.join(process.env.FAYYAD_SRC || path.join(__dirname, '..', 'assets', 'www'), 'safety.js');
const SOURCE = fs.readFileSync(FILE, 'utf8');

function load(code) {
  const win = {};
  vm.runInNewContext(code, { window: win, JSON, Object, Array, String, Number, isFinite, RegExp, Math }, { timeout: 20000 });
  return win.SAFE;
}

/* ---------- states shaped like the app's own (freshState / emptyYear / herState in index.html) ---------- */
function emptyYear() { const m = {}; for (let i = 1; i <= 12; i++) m[i] = { v: {}, x: [], note: '' }; return { s: 0, car: 0, goal: 0, items: [], m }; }
function freshState(y) { return { cur: y || 2026, yrs: { [y || 2026]: emptyYear() }, goals: [], base: 0, plans: [], pay: 26, ver: 5 }; }
function richState() {
  const s = freshState(2026), y = s.yrs[2026];
  y.items = [{ id: '0', n: 'إيجار', c: 0, g: 'fam', pa: 0 }, { id: '1', n: 'نت', c: 0, g: 'bills' }];
  y.m[1].v = { 0: [2500, 1], 1: [200, 0, 1] };
  y.m[1].x = [['عيدية', 500, 1, 4], ['قسط', 120.5, 0, 0, '', '', 'p1', '1/3', 'inst', 5]];
  y.m[1].note = 'ملاحظة';
  s.goals = [{ n: 'سيارة', b: 20000, u: 'https://example.com/car?a=1&b=2', d: 0 }, { n: 'بدون رابط', b: 100 }];
  s.plans = [{ id: 'p1', prov: 'تابي', what: 'جوال', amt: 120.5, n: 3, sm: 1, sy: 2026 }];
  s.wait = [{ n: 'سماعة', why: 'ضروري', url: 'http://shop.example.sa/p/1' }, { n: 'بلا رابط' }];
  s.debts = [{ id: 'd1', dir: 'owe', who: 'أحمد', what: 'سلفة', amt: 800, date: '2026-01-05', pays: [] }];
  s.wk = [{ id: 'w1', n: 'بنزين', a: 60, dow: 5, f: '2026-01-02', c: 0, gr: 'car', hw: '' }];
  s.fxs = [{ f: 2026 * 12, a: 7650 }];
  s.fxt = { 0: [{ f: 2026 * 12, a: 2500 }], 1: [{ f: 2026 * 12, a: 200 }, { f: 2026 * 12 + 4, a: null }] };
  s.ev = { f: { eid: 1 }, c: [{ id: 'u1', n: 'مناسبة', d: '2026-03-01', rep: '0', lead: [7, 1], ic: 'cake', t: 0 }], fx: [], hr: 9, b: { 'c:u1': 100 } };
  s.split = { p: '503020', t: [50, 30, 20] };
  s.pet = { on: 1, name: 'بيبو', three: 0, ch: 'cat', st: {} };
  s.ts = 1766300000000;
  return s;
}
const clone = (o) => JSON.parse(JSON.stringify(o));
function mut(f) { const s = richState(); f(s); return s; }

function battery(SAFE, ok, eq) {
  const parse = (v, spaces) => SAFE.parseBackup(typeof v === 'string' ? v : JSON.stringify(v, null, spaces));
  const why = (v, spaces) => { const r = parse(v, spaces); return r.ok ? 'ACCEPTED' : r.why; };

  /* ---------- 1) SAFE.link ---------- */
  ['https://example.com', 'http://example.com/a?b=c#d', 'HTTPS://EXAMPLE.COM/X', 'https://example.com/a b', 'https://مثال.السعودية/صفحة',
    'https://user@example.com/', 'http://127.0.0.1:8080/x', 'https://example.com/?q=%D8%B3&x=<b>'].forEach(u => eq(SAFE.link(u), u, 'link keeps ' + u));
  eq(SAFE.link('  https://example.com/x  '), 'https://example.com/x', 'link trims the spaces around an address');
  eq(SAFE.link('https://example.com/' + 'a'.repeat(1980)).length, 2000, 'link allows 2000 characters');
  eq(SAFE.link('https://example.com/' + 'a'.repeat(1981)), '', 'link refuses 2001 characters');
  ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', '\tjavascript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,<script>alert(1)</script>',
    'DATA:text/html;base64,PHNjcmlwdD4=', 'vbscript:msgbox(1)', 'file:///etc/passwd', 'ftp://example.com/x', 'blob:https://example.com/1', 'intent://x#Intent;end',
    'content://sms/inbox', 'tel:+966500000000', 'mailto:a@b.c', '//example.com', '/relative/path', 'example.com', 'www.example.com', 'https://', 'http://', 'https:// x',
    'https://example.com/a\nb', 'https://example.com/a\u0000b', 'https://example.com/a\u007fb', 'https://example.com/a\rb', '', '   ', 'https:/example.com', 'https:example.com',
    'httpx://example.com', 'xhttps://example.com', 'javascript:https://example.com'].forEach(u => eq(SAFE.link(u), '', 'link refuses ' + JSON.stringify(u)));
  [null, undefined, 0, 5, true, false, {}, [], NaN].forEach((v, i) => eq(SAFE.link(v), '', 'link of the non-text value #' + i));

  /* ---------- 2) SAFE.anchor ---------- */
  const A = SAFE.anchor('https://example.com/?a=1&b=2', 'الرابط');
  eq(A, '<a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">الرابط</a>', 'anchor of a plain address');
  ['javascript:alert(1)', 'data:text/html,x', '', null, undefined, 'ftp://x.y'].forEach(u => eq(SAFE.anchor(u, 'x'), '', 'anchor of ' + JSON.stringify(u) + ' is empty'));
  [
    'https://x.com/"><script>alert(1)</script>', 'https://x.com/" onmouseover="alert(1)', "https://x.com/' onmouseover='alert(1)", 'https://x.com/"><img src=x onerror=alert(1)>',
    'https://x.com/`onclick=alert(1)', 'https://x.com/</a><script>alert(1)</script>', 'https://x.com/&quot;&gt;&lt;script&gt;', 'https://x.com/"autofocus onfocus="alert(1)'
  ].forEach(u => {
    const h = SAFE.anchor(u, 'T');
    const m = /^<a href="([^"<>']*)" target="_blank" rel="noopener noreferrer">T<\/a>$/.exec(h);
    ok(!!m, 'anchor stays one tag with one href for ' + u + '  [got ' + h + ']');
    if (m) ok(!/[<>"']/.test(m[1]) && !/&(?!amp;|lt;|gt;|quot;|#39;)/.test(m[1]), 'the href of ' + u + ' holds no raw quote, angle bracket or bare ampersand  [got ' + m[1] + ']');
    if (m) eq(m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'), u, 'the href of ' + u + ' says the same address when read back');
  });

  /* ---------- 3) SAFE.parseBackup: good files ---------- */
  let r = parse(freshState());
  ok(r.ok && r.cleaned === 0, 'a fresh state is accepted');
  eq(r.ok && r.state, freshState(), 'a fresh state comes back unchanged');
  r = parse(richState(), 1);
  ok(r.ok && r.cleaned === 0, 'a full state, indented like the export (JSON.stringify(D, null, 1)), is accepted');
  eq(r.ok && r.state, richState(), 'a full state comes back unchanged');
  r = parse(richState(), 0);
  ok(r.ok, 'a full state without indentation is accepted');
  ok(parse(mut(s => { s.cur = '2026'; })).ok, 'cur may be the year as text');
  ok(parse(mut(s => { s.yrs[2027] = emptyYear(); s.yrs[2025] = emptyYear(); })).ok, 'several years are accepted');
  ok(parse(mut(s => { delete s.goals; delete s.plans; delete s.wait; delete s.debts; delete s.wk; delete s.fxs; delete s.fxt; delete s.ev; delete s.split; delete s.base; delete s.pay; delete s.ver; delete s.pet; })).ok, 'an old backup with only cur and yrs is accepted');
  ok(parse(mut(s => { s.pay = null; s.base = null; s.ver = null; s.split = null; s.ev = null; s.fxt = null; s.goals = null; })).ok, 'null in an optional place is the same as missing');
  ok(parse(mut(s => { s.yrs[2026].m[3].v = { 0: [], 5: [1, 2, 3] }; })).ok, 'month values are lists');
  ok(parse(mut(s => { s.yrs[2026].m[3].x = [[], ['a']]; })).ok, 'expense rows are lists');
  ok(parse(mut(s => { s.fxt = {}; s.ev = { c: [] }; })).ok, 'an empty fxt and a small ev are accepted');
  ok(parse(mut(s => { s.ev = { f: {}, c: [], fx: [{ k: 'x' }], hr: 9 }; })).ok, 'ev with all three parts is accepted');
  ok(parse(mut(s => { s.unknownFutureField = { a: [1, 2, { b: 3 }] }; s.yrs[2026].extra = 'x'; })).ok, 'fields this version does not know are kept, not refused');
  eq(parse(mut(s => { s.unknownFutureField = 7; })).state.unknownFutureField, 7, 'an unknown field is still there after the check');
  ok(parse(mut(s => { s.goals[0].d = 1e15; s.base = -250.75; })).ok, 'big and negative finite numbers are accepted');
  ok(parse(mut(s => { s.yrs[2026].m[1].note = 'x'.repeat(199999); })).ok, 'a long note just under the limit is accepted');

  /* ---------- 3) bad files: not a state ---------- */
  ['', null, undefined, 0, 12, true, {}, [], ['{}']].forEach((v, i) => { const x = SAFE.parseBackup(v); ok(x && x.ok === false, 'a non-text input #' + i + ' is refused'); });
  eq(why(''), 'empty', 'empty text says empty');
  eq(why('not json'), 'json', 'text that is not JSON says json');
  eq(why('{'), 'json', 'half a file says json');
  eq(why('{"cur":2026,"yrs":'), 'json', 'a cut-off file says json');
  ['[]', 'null', '123', '"x"', 'true', '[{"yrs":{}}]', '{}', '{"a":1}'].forEach(t => eq(why(t), 'shape', 'the text ' + t + ' is valid JSON but not a state'));
  eq(why('{"cur":2026}'), 'shape', 'no yrs');
  eq(why('{"yrs":{"2026":{"items":[],"m":{}}}}'), 'shape', 'no cur');

  /* ---------- 3) bad files: the shape of the main parts ---------- */
  const shapes = {
    'yrs is a list': s => { s.yrs = [emptyYear()]; },
    'yrs is empty': s => { s.yrs = {}; },
    'yrs is text': s => { s.yrs = '2026'; },
    'cur missing': s => { delete s.cur; },
    'cur is a year that is not there': s => { s.cur = 2030; },
    'cur is a list': s => { s.cur = [2026]; },
    'cur is a boolean': s => { s.cur = true; },
    'cur is an object': s => { s.cur = { a: 1 }; },
    'cur is null': s => { s.cur = null; },
    'a year key of two digits': s => { s.yrs['26'] = emptyYear(); },
    'a year key that is not a number': s => { s.yrs.abcd = emptyYear(); },
    'a year key of five digits': s => { s.yrs['20260'] = emptyYear(); },
    'a year key with a sign': s => { s.yrs['-202'] = emptyYear(); },
    'a year that is a list': s => { s.yrs[2027] = []; },
    'a year that is null': s => { s.yrs[2027] = null; },
    'items is not a list': s => { s.yrs[2026].items = {}; },
    'items holds text': s => { s.yrs[2026].items = ['x']; },
    'items holds null': s => { s.yrs[2026].items = [null]; },
    'items holds a list': s => { s.yrs[2026].items = [[1]]; },
    'items is missing': s => { delete s.yrs[2026].items; },
    'm is missing': s => { delete s.yrs[2026].m; },
    'm is a list': s => { s.yrs[2026].m = []; },
    'one month is missing': s => { delete s.yrs[2026].m[7]; },
    'month 12 is missing': s => { delete s.yrs[2026].m[12]; },
    'month 1 is missing': s => { delete s.yrs[2026].m[1]; },
    'a month is null': s => { s.yrs[2026].m[4] = null; },
    'a month is a list': s => { s.yrs[2026].m[4] = []; },
    'v is a list': s => { s.yrs[2026].m[2].v = []; },
    'v is missing': s => { delete s.yrs[2026].m[2].v; },
    'v holds a number': s => { s.yrs[2026].m[2].v[0] = 5; },
    'v holds an object': s => { s.yrs[2026].m[2].v[0] = { a: 1 }; },
    'v holds null': s => { s.yrs[2026].m[2].v[0] = null; },
    'x is an object': s => { s.yrs[2026].m[2].x = {}; },
    'x is missing': s => { delete s.yrs[2026].m[2].x; },
    'an expense row is text': s => { s.yrs[2026].m[2].x = ['abc']; },
    'an expense row is null': s => { s.yrs[2026].m[2].x = [null]; },
    'an expense row is an object': s => { s.yrs[2026].m[2].x = [{ a: 1 }]; },
    'goals is an object': s => { s.goals = {}; },
    'goals is text': s => { s.goals = 'x'; },
    'a goal is text': s => { s.goals = ['x']; },
    'a goal is null': s => { s.goals = [null]; },
    'a goal is a list': s => { s.goals = [[]]; },
    'plans is an object': s => { s.plans = {}; },
    'a plan is a number': s => { s.plans = [1]; },
    'wait is an object': s => { s.wait = {}; },
    'a wait entry is text': s => { s.wait = ['x']; },
    'debts is an object': s => { s.debts = {}; },
    'a debt is null': s => { s.debts = [null]; },
    'wk is text': s => { s.wk = 'x'; },
    'a weekly rule is text': s => { s.wk = ['x']; },
    'fxs is an object': s => { s.fxs = {}; },
    'an fxs entry is a number': s => { s.fxs = [5]; },
    'fxt is a list': s => { s.fxt = []; },
    'fxt is text': s => { s.fxt = 'x'; },
    'an fxt timeline is an object': s => { s.fxt[0] = {}; },
    'an fxt timeline holds numbers': s => { s.fxt[0] = [1, 2]; },
    'an fxt timeline is text': s => { s.fxt[0] = 'x'; },
    'ev is a list': s => { s.ev = []; },
    'ev is text': s => { s.ev = 'x'; },
    'ev.f is a list': s => { s.ev.f = []; },
    'ev.c is an object': s => { s.ev.c = {}; },
    'ev.c holds text': s => { s.ev.c = ['x']; },
    'ev.fx is an object': s => { s.ev.fx = {}; },
    'base is text': s => { s.base = '5'; },
    'pay is text': s => { s.pay = '26'; },
    'ver is a list': s => { s.ver = [5]; },
    'base is a boolean': s => { s.base = true; },
    'split is a list': s => { s.split = []; },
    'split is text': s => { s.split = 'x'; },
    'split.t is missing': s => { s.split = { p: '503020' }; },
    'split.t is text': s => { s.split = { t: 'abc' }; },
    'split.t has two numbers': s => { s.split = { t: [50, 50] }; },
    'split.t has four numbers': s => { s.split = { t: [25, 25, 25, 25] }; },
    'split.t has text in it': s => { s.split = { t: [50, 30, '20'] }; },
    'split.t has null in it': s => { s.split = { t: [50, 30, null] }; }
  };
  Object.keys(shapes).forEach(k => eq(why(mut(shapes[k])), 'shape', 'refused for shape: ' + k));
  (() => {
    const s = richState(); for (let y = 1990; y < 1990 + 61; y++) s.yrs[y] = emptyYear();
    eq(why(s), 'shape', 'sixty-one years are refused');
    const t = richState(); for (let y = 1990; y < 1990 + 59; y++) t.yrs[y] = emptyYear();
    ok(parse(t).ok, 'sixty years are accepted');
  })();

  /* ---------- 3) bad files: numbers, depth, size ---------- */
  const inf = JSON.stringify(richState(), null, 1).replace('"pay": 26', '"pay": 1e999');
  eq(inf.indexOf('1e999') > 0, true, 'the 1e999 pay-day text was built');
  eq(why(inf), 'shape', '1e999 as the pay day is refused (it reads as Infinity)');
  const inf3 = JSON.stringify(richState()).replace('"amt":120.5', '"amt":1e999');
  eq(inf3.indexOf('1e999') > 0, true, 'the 1e999 plan text was built');
  eq(why(inf3), 'number', 'Infinity inside a plan is refused');
  const inf4 = JSON.stringify(richState()).replace('"amt":800', '"amt":-1e999');
  eq(inf4.indexOf('-1e999') > 0, true, 'the -1e999 debt text was built');
  eq(why(inf4), 'number', '-Infinity inside a debt is refused');
  (() => {
    const deep = (n) => { let o = 1; for (let i = 0; i < n; i++) o = { a: o }; return o; };
    eq(why(mut(s => { s.goals[0].extra = deep(40); })), 'depth', 'an object nested 40 deep is refused');
    eq(why(mut(s => { s.goals[0].extra = deep(30); })), 'depth', 'an object nested 30 deep is refused');
    ok(parse(mut(s => { s.goals[0].extra = deep(6); })).ok, 'an object nested 6 deep is accepted');
    const nest = (n) => '['.repeat(n) + ']'.repeat(n);
    ok(!SAFE.parseBackup('{"cur":2026,"yrs":{"2026":{"items":[],"m":' + nest(100000) + '}}}').ok, 'a hundred thousand nested brackets do not crash the checker');
  })();
  eq(why(mut(s => { s.yrs[2026].m[1].note = 'x'.repeat(200001); })), 'size', 'a text of 200,001 characters is refused');
  eq(why(mut(s => { s.goals[0].n = 'x'.repeat(400000); })), 'size', 'a text of 400,000 characters is refused');
  eq(why('x'.repeat(5000001)), 'size', 'a file of 5,000,001 characters is refused before it is read');
  eq(why(' '.repeat(5000001)), 'size', 'a file of 5,000,001 spaces is refused before it is read');
  (() => {
    const s = richState(); s.goals[0].big = new Array(1000001).fill(1);
    const t = JSON.stringify(s);
    ok(t.length < 5000000, 'the one-million-numbers file is under the file limit (' + t.length + ')');
    eq(why(t), 'size', 'a million small values are refused by count');
    const u = richState(); u.goals[0].big = new Array(100000).fill(1);
    ok(parse(u).ok, 'a hundred thousand small values are accepted');
  })();

  /* ---------- 3) prototype keys ---------- */
  const polluted = () => ({}).polluted === undefined && Object.prototype.polluted === undefined && ({}).x === undefined;
  const ptext = JSON.stringify(richState()).replace('{', '{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":2}},"prototype":{"polluted":3},');
  eq(ptext.indexOf('"__proto__"') >= 0, true, 'the prototype test text carries the key');
  r = parse(ptext);
  ok(r.ok, 'a file that also carries prototype keys is accepted (the keys are dropped, not fatal)');
  ok(r.ok && !Object.prototype.hasOwnProperty.call(r.state, '__proto__'), 'the state has no own __proto__ key');
  ok(r.ok && !Object.prototype.hasOwnProperty.call(r.state, 'constructor'), 'the state has no own constructor key');
  ok(r.ok && !Object.prototype.hasOwnProperty.call(r.state, 'prototype'), 'the state has no own prototype key');
  ok(polluted(), 'no object got a polluted property');
  ok(r.ok && Object.getPrototypeOf(Object.assign({}, r.state)) === Object.prototype, 'copying the state with Object.assign keeps the prototype of the copy');
  ok(r.ok && Object.getPrototypeOf(r.state) === Object.prototype, 'the state itself has the normal prototype');
  const deepProto = JSON.stringify(richState()).replace('"goals":[{', '"goals":[{"__proto__":{"u":"javascript:alert(1)","polluted":1},"constructor":{"prototype":{"polluted":1}},');
  r = parse(deepProto);
  ok(r.ok && r.state.goals[0].u !== undefined && SAFE.link(r.state.goals[0].u) !== '', 'a nested __proto__ is dropped and the goal keeps its own link');
  ok(r.ok && ({}).polluted === undefined && r.state.goals[0].polluted === undefined, 'a nested __proto__ pollutes nothing');
  ok(r.ok && Object.getPrototypeOf(Object.assign({}, r.state.goals[0])) === Object.prototype, 'a goal copied with Object.assign keeps the prototype');
  eq(why('{"cur":2026,"yrs":{"__proto__":{"items":[],"m":{}}}}'), 'shape', 'a year named __proto__ is not a year');
  const ctorDebt = JSON.stringify(richState()).replace('"debts":[{', '"debts":[{"constructor":{"prototype":{"polluted":9}},');
  eq(ctorDebt.indexOf('"polluted":9') > 0, true, 'the constructor-in-a-debt text was built');
  r = parse(ctorDebt);
  ok(r.ok && !Object.prototype.hasOwnProperty.call(r.state.debts[0], 'constructor'), 'a constructor key inside a debt is dropped');
  ok(polluted(), 'still nothing polluted');

  /* ---------- 3) saved links are cleaned ---------- */
  r = parse(mut(s => { s.goals[0].u = 'javascript:alert(1)'; }));
  ok(r.ok && r.state.goals[0].u === '' && r.cleaned === 1, 'a javascript: goal link is blanked and counted');
  r = parse(mut(s => { s.wait[0].url = 'data:text/html,<script>alert(1)</script>'; }));
  ok(r.ok && r.state.wait[0].url === '' && r.cleaned === 1, 'a data: wait-list link is blanked and counted');
  r = parse(mut(s => { s.goals[0].u = '  https://example.com/x  '; }));
  ok(r.ok && r.state.goals[0].u === 'https://example.com/x', 'a link with spaces around it is trimmed');
  r = parse(mut(s => { s.goals[0].u = 'JAVASCRIPT:alert(1)'; s.goals[1].u = 'vbscript:x'; s.wait[0].url = 'file:///x'; s.wait[1].url = 'ftp://x/y'; }));
  ok(r.ok && r.cleaned === 4 && !r.state.goals[0].u && !r.state.goals[1].u && !r.state.wait[0].url && !r.state.wait[1].url, 'four bad links are blanked and counted');
  r = parse(mut(s => { s.goals[0].u = 5; s.wait[0].url = {}; }));
  ok(r.ok && r.state.goals[0].u === '' && r.state.wait[0].url === '' && r.cleaned === 2, 'a link that is not text is blanked');
  r = parse(mut(s => { s.goals[0].u = ''; s.goals[1].u = null; s.wait[0].url = ''; }));
  ok(r.ok && r.cleaned === 0, 'an empty or null link is left alone and not counted');
  r = parse(richState());
  ok(r.ok && r.state.goals[0].u === 'https://example.com/car?a=1&b=2' && r.state.wait[0].url === 'http://shop.example.sa/p/1', 'good links are kept as they are');
  r = parse(mut(s => { s.goals[0].u = 'https://example.com/' + 'a'.repeat(2000); }));
  ok(r.ok && r.state.goals[0].u === '' && r.cleaned === 1, 'a link over 2000 characters is blanked');
  r = parse(mut(s => { s.goals[0].u = 'javascript:alert(1)'; s.goals[0].n = 'javascript:alert(1)'; }));
  ok(r.ok && r.state.goals[0].n === 'javascript:alert(1)', 'only link fields are cleaned (a name that looks like a link stays a name)');
}

/* ---------- run on the real file ---------- */
function runOn(code) {
  const f = []; let n = 0, SAFE;
  const ok = (c, m) => { n++; if (!c) f.push(m); };
  const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '  [got ' + JSON.stringify(a).slice(0, 160) + ', wanted ' + JSON.stringify(b).slice(0, 160) + ']');
  try { SAFE = load(code); } catch (e) { return { n: 0, f: ['LOAD ' + e.message], broken: true }; }
  try { battery(SAFE, ok, eq); } catch (e) { f.push('CRASH ' + (e && e.stack || e)); }
  return { n, f, broken: false };
}

const real = runOn(SOURCE);
real.f.forEach(m => console.log('FAIL ' + m));
let pass = real.n - real.f.length, fail = real.f.length;

/* ---------- 4) the same battery on copies that are broken on purpose ---------- */
const MUTANTS = [
  ['link takes any scheme', "/^https?:\\/\\/[^\\s]/i", "/^[a-z][a-z0-9+.-]*:/i"],
  ['link does not trim', "String(u == null ? '' : u).trim()", "String(u == null ? '' : u)"],
  ['link ignores control characters', " && !/[\\u0000-\\u001f\\u007f]/.test(u)", ''],
  ['link has no length limit', 'u.length <= MAX_LINK && ', ''],
  ['anchor does not escape the quote', "'\"': '&quot;'", "'\"': '\"'"],
  ['anchor does not escape the angle brackets', "'<': '&lt;', '>': '&gt;'", "'<': '<', '>': '>'"],
  ['anchor does not escape the apostrophe', "\"'\": '&#39;'", "\"'\": \"'\""],
  ['anchor does not escape the ampersand', "'&': '&amp;'", "'&': '&'"],
  ['anchor does not check the link', 'var l = link(u);', 'var l = String(u);'],
  ['anchor opens without noopener', ' rel="noopener noreferrer"', ''],
  ['prototype keys are kept', "(k === '__proto__' || k === 'constructor' || k === 'prototype') ? undefined : v", 'v'],
  ['only __proto__ is dropped', "(k === '__proto__' || k === 'constructor' || k === 'prototype') ? undefined : v", "k === '__proto__' ? undefined : v"],
  ['no shape check', "if (!shapeOk(o)) return no('shape');", ''],
  ['no size limits', "if (why) return no(why);", ''],
  ['no file size gate', "if (text.length > MAX_CHARS) return no('size');", ''],
  ['links are not cleaned', 'cleaned: cleanLinks(o)', 'cleaned: 0'],
  ['cur need not be a year of the file', "if (!own(o.yrs, String(o.cur))) return false;", ''],
  ['Infinity is a number', "typeof v === 'number' && isFinite(v)", "typeof v === 'number'"],
  ['any key is a year', "/^\\d{4}$/.test(years[i])", "true"],
  ['depth limit is huge', 'var MAX_DEPTH = 14;', 'var MAX_DEPTH = 100000;'],
  ['string limit is huge', 'var MAX_STRING = 200000;', 'var MAX_STRING = 900000000;'],
  ['node limit is huge', 'var MAX_NODES = 1000000;', 'var MAX_NODES = 900000000;'],
  ['years limit is huge', 'var YEARS_MAX = 60;', 'var YEARS_MAX = 600000;'],
  ['month values are not checked', 'for (k in x.v) if (own(x.v, k) && !Array.isArray(x.v[k])) return false;', ''],
  ['expense rows are not checked', 'for (i = 0; i < x.x.length; i++) if (!Array.isArray(x.x[i])) return false;', ''],
  ['items are not checked', 'for (i = 0; i < Y.items.length; i++) if (!isObj(Y.items[i])) return false;', ''],
  ['lists are not checked', 'for (k = 0; k < LISTS.length; k++) if (o[LISTS[k]] != null && !listOfObjects(o[LISTS[k]])) return false;', ''],
  ['numbers are not checked', 'for (k = 0; k < NUMBERS.length; k++) if (o[NUMBERS[k]] != null && !isNum(o[NUMBERS[k]])) return false;', ''],
  ['optional blocks are not checked', 'return optionalBlocksOk(o);', 'return true;'],
  ['the split is not checked', 'if (o.split != null && !(isObj(o.split) && Array.isArray(o.split.t) && o.split.t.length === 3 && o.split.t.every(isNum))) return false;', ''],
  ['fxt timelines are not checked', 'for (k in o.fxt) if (own(o.fxt, k) && !listOfObjects(o.fxt[k])) return false;', ''],
  ['wait links are not cleaned', "for (i = 0; i < o.wait.length; i++) one(o.wait[i], 'url');", ''],
  ['goal links are not cleaned', "for (i = 0; i < o.goals.length; i++) one(o.goals[i], 'u');", '']
];
MUTANTS.forEach(([name, from, to]) => {
  const n = SOURCE.split(from).length - 1;
  if (n < 1) { fail++; console.log('FAIL mutant "' + name + '" does not match the source (' + n + ' times): the test is out of date'); return; }
  const res = runOn(SOURCE.split(from).join(to));
  if (res.broken) { fail++; console.log('FAIL mutant "' + name + '" does not even load: ' + res.f[0]); return; }
  if (res.f.length === 0) { fail++; console.log('FAIL mutant "' + name + '" was NOT caught'); return; }
  pass++;
});

console.log('safety.js: ' + pass + ' passed, ' + fail + ' failed  (' + real.n + ' checks on the real file, ' + MUTANTS.length + ' deliberate breakages)');
process.exit(fail ? 1 : 0);
