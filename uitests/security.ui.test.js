// Security (1.15.0): hostile text in every place the app shows text, on every screen and form, and the content security policy behind it.
// Every free-text field of the saved data gets a payload that tries to break out of a text node, a quoted attribute and a tag (">, ', ` and </textarea>, a new <i id="PWN_n">,
// an <img onerror>, an <svg onload>, a <script>). The same payload class arrives from the outside through a restored backup, the holiday calendar, the news feed, a bank
// message that anybody can send, and text shared into the app. After every screen and every sheet the page is scanned: no element with an on* attribute, no element with an
// id that starts PWN_, no extra script / link / meta / iframe / form, no link that is not http(s), and window.__pwn (set by every payload) must still be undefined.
// Each payload starts with a plain marker (ZQnZQ) so the test also proves the text was SHOWN somewhere (a field that is never drawn cannot be tested by looking).
//   A  the page as it ships (escaping + CSP),
//   B  the same page without the CSP, so escaping alone has to hold,
//   C  negative control: no CSP and esc() turned into "return the text as it is": the scan must find injected elements AND the payload must run (proves the test can fail),
//   D  the CSP on its own: markup injected by hand does not run, a network request is refused, inline script is refused; without the CSP the same markup does run (control).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const H = require('./pet.harness.js');
const PAGE = process.env.PAGE || H.PAGE;
const WWW = path.dirname(PAGE.replace(/^file:\/\//, ''));
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- page-side helpers (stringified by Playwright: they cannot see anything from this file) ---------- */
function secInit() {
  const TAGS = ['SCRIPT', 'LINK', 'META', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'BASE', 'FRAME', 'APPLET'];
  window.__sec = {
    base: null,
    tags() { const c = {}; TAGS.forEach(t => { c[t] = document.getElementsByTagName(t).length; }); return c; },
    mark() { this.base = this.tags(); },
    bad() {
      const out = [], b = this.base || {}, t = this.tags();
      TAGS.forEach(k => { if (t[k] > (b[k] || 0)) out.push('more <' + k + '> than at the start (' + (b[k] || 0) + ' -> ' + t[k] + ')'); });
      document.querySelectorAll('*').forEach(el => {
        for (const a of el.attributes) if (/^on/i.test(a.name)) out.push('<' + el.tagName + '> has the attribute ' + a.name);
        if (el.id && /^PWN_/.test(el.id)) out.push('an element was injected: id ' + el.id);
        const src = el.getAttribute('src');
        if (src !== null && el.tagName !== 'SCRIPT' && !/^(data:|blob:)/i.test(src)) out.push('<' + el.tagName + '> has src=' + src.slice(0, 60));
        if (el.tagName === 'A') { const h = el.getAttribute('href'); if (h !== null && !/^(https?:\/\/|#)/i.test(h)) out.push('<A> has href=' + h.slice(0, 60)); }
        if (el.getAttribute('formaction') !== null) out.push('<' + el.tagName + '> has formaction');
        const st = el.getAttribute('style');
        if (st && /expression\(|@import|javascript:|url\((?!["']?data:)/i.test(st)) out.push('<' + el.tagName + '> has a style with a url or expression: ' + st.slice(0, 60));
      });
      document.querySelectorAll('style').forEach(el => { if (/ZQ\d|PWN_|onerror|javascript:/.test(el.textContent)) out.push('a <style> element holds payload text'); });
      if (window.__pwn !== undefined) out.push('window.__pwn is ' + window.__pwn + ': injected code ran');
      return out;
    },
    seen() {
      const parts = [document.body.textContent];
      document.querySelectorAll('input,textarea,select').forEach(e => parts.push(e.value || ''));
      document.querySelectorAll('[title],[aria-label],[placeholder],[alt]').forEach(e => parts.push(e.getAttribute('title') || '', e.getAttribute('aria-label') || '', e.getAttribute('placeholder') || ''));
      return parts.join('\n');
    }
  };
}

/* one payload per field: a marker first (to see that it was drawn), then every way out of a text node, a quoted attribute and a tag.
   payload('{k}') is the template that the page-side builder fills in with the number of the field. */
function payload(k) {
  return 'ZQ' + k + 'ZQ"><i id="PWN_' + k + '"></i><img src=x onerror="window.__pwn=\'' + k + '\'"><svg onload="window.__pwn=\'' + k + '\'"></svg><script>window.__pwn=\'' + k + '\'</script>\'><i id=\'PWN_' + k + 'b\'></i>`</textarea></select></a></button></td></div></span>${' + k + '}';
}

/* builds a whole saved state with a payload in every free-text field; returns { what: {k: description} } and leaves the page showing it */
function buildHostile(TPL) {
  const PAY = k => TPL.split('{k}').join(String(k));
  const what = {}; let n = 0;
  const P = (d) => { n++; what[n] = d; return PAY(n); };
  const st = herState(), Y = st.yrs[2026];
  Y.items.slice(0, 8).forEach((it, i) => { it.n = P('item name #' + i); });
  [10, 11, 12].forEach(m => { Y.m[m].note = P('note of month ' + m); });
  Y.m[11].x.push([P('expense name'), 120, 0, 1, P('expense note'), '', '', '', 'shop', 0]);
  Y.m[11].x.push([P('quick expense name') + ' • 5/12', 40, 1, 1, '', '', '', '', 'food', 0]);
  Y.m[12].x.push([P('expense name, next month'), 20, 0, 1, P('expense note, next month'), '', '', '', 'shop', 0]);
  Y.m[11].inc = [[P('extra income name'), 300]];
  st.goals = [
    { n: P('goal name'), b: P('goal brand'), p: 5000, o: 100, mo: 500, k: { '2026-11': 500, '2026-12': 500 }, u: 'https://example.com/g?a=1&b="><i id="PWN_gu"></i>' },
    { n: P('goal 2 name'), b: '', p: 900, u: "javascript:window.__pwn='gj'" }
  ];
  st.wait = [
    { id: 'w1', name: P('wait-list name'), price: 300, why: P('wait-list reason'), url: 'https://example.com/w?x="><i id="PWN_wu"></i>', added: '2026-12-01', days: 7, st: 'wait' },
    { id: 'w2', name: P('wait-list name 2'), price: 100, why: '', url: "javascript:window.__pwn='wj'", added: '2026-12-01', days: 3, st: 'wait' }
  ];
  st.debts = [
    { id: 'd1', dir: 'owe', who: P('debt: who (owe)'), what: P('debt: what (owe)'), why: P('debt: why (owe)'), amt: 800, date: '2026-12-01', pays: [] },
    { id: 'd2', dir: 'owed', who: P('debt: who (owed)'), what: P('debt: what (owed)'), why: P('debt: why (owed)'), amt: 300, date: '2026-12-02', pays: [] }
  ];
  st.wk = [{ id: 'w1', n: P('weekly rule name'), a: 50, dow: 4, f: '2026-11-26', c: 0, gr: 'car', hw: '' }];
  st.ev = {
    f: {}, fx: [], hr: 9,
    c: [
      { id: 'u1', n: P('custom event name'), d: '2026-12-10', rep: '0', lead: [7, 1], ic: 'cake', t: 0, note: P('custom event note') },
      { id: 'u2', n: P('custom event 2 name'), d: '2026-12-20', rep: 'm', lead: [1], ic: 'cake', t: 900, note: '' }
    ],
    b: { 'c:u1': { k: { '2026-12': 100 } }, 'c:gone': { n: P('name saved with the box of a deleted occasion'), k: { '2026-12': 80 } } }
  };
  st.pet = { on: 1, name: P('pet name'), three: 0, ch: 'cat', st: {} };
  applyState(st);
  addPlan({ id: 'pp1', prov: P('plan: company'), what: P('plan: what'), amt: 100, n: 3, sm: 11, sy: 2026, note: P('plan: note'), dd: 0 });
  wkApply();
  save(); render();
  return what;
}

/* ---------- the sweep: every screen, every sheet ---------- */
async function sweep(page, tag, errs) {
  const bad = [], seen = new Set(); let fullText = '';
  async function look(where) {
    const b = await page.evaluate(() => window.__sec.bad());
    b.forEach(x => bad.push(where + ' | ' + x));
    const t = await page.evaluate(() => window.__sec.seen());
    fullText += '\n' + t;
    for (const m of t.matchAll(/ZQ(\d+)ZQ/g)) seen.add(+m[1]);
  }
  const call = async (where, fn, arg) => {
    try { await page.evaluate(fn, arg); } catch (e) { errs.push(tag + ' ' + where + ': ' + String(e.message).split('\n')[0]); }
    await sleep(60);
    await look(where);
  };
  const view = async (h) => { await page.evaluate(h => { location.hash = h; }, h); await sleep(250); await look('view #' + h); };
  const closeAll = async () => { await page.evaluate(() => { try { closeSh(); } catch (e) { } }); await sleep(40); };

  /* the main screens */
  const gpages = await page.evaluate(() => (window.MORE ? MORE.SEC.filter(s => MORE.valid(s.id)).map(s => 'g-' + s.id) : []));
  for (const h of ['m-11', 'm-12', 'm-10', 'm-1', 'f', 'p', 'o', 'e', 's', 'g', 'k'].concat(gpages)) await view(h);
  await view('m-11');

  /* every row of the month that carries a payload: the sheet that edits it */
  const rowsHere = await page.evaluate(() => rows(11).filter(r => /ZQ/.test(r.n)).map(r => [r.x, r.k]));
  for (const [x, k] of rowsHere) { await call('row sheet x=' + x + ' k=' + k, ([x, k]) => { sheet(x, x ? +k : k); }, [x, k]); await closeAll(); }
  await view('m-12');
  const rows12 = await page.evaluate(() => rows(12).filter(r => /ZQ/.test(r.n) && r.x).map(r => [r.x, r.k]));
  for (const [x, k] of rows12) { await call('row sheet (next month) x=' + x + ' k=' + k, ([x, k]) => { sheet(x, +k); }, [x, k]); await closeAll(); }
  await view('m-11');

  /* the sheets that open from lists */
  const counts = await page.evaluate(() => ({ plans: D.plans.length, goals: D.goals.length, wait: D.wait.length, debts: D.debts.length, wk: D.wk.length, evc: D.ev.c.length, items: S.items.length }));
  for (let i = 0; i < counts.plans; i++) { await call('plan sheet ' + i, i => { psheet(i); }, i); await closeAll(); }
  for (let i = 0; i < counts.goals; i++) { await call('goal sheet ' + i, i => { gsheet(i); }, i); await closeAll(); }
  for (let i = 0; i < counts.wait; i++) { await call('wait-list buy sheet ' + i, i => { if (D.wait[i].st === 'wait') wbsheet(i); }, i); await closeAll(); }
  for (let i = 0; i < counts.debts; i++) { await call('debt sheet ' + i, i => { dsheet(i); }, i); await closeAll(); }
  await call('weekly rule sheet', () => { wkSheet('w1'); }); await closeAll();
  await call('weekly rule sheet (new)', () => { wkSheet(); }); await closeAll();
  for (const id of ['u1', 'u2']) { await call('custom event sheet ' + id, id => { evCustomSheet(id); }, id); await closeAll(); }
  /* the month chips of a goal box and of an occasion box, as a finger would press them (one that is ticked, one that is empty) */
  await view('o');
  for (const sel of ['.gb-m[data-gk="g:0|2026|11"]', '.gb-m[data-gk="g:0|2026|3"]']) {
    if (await page.$(sel)) { await page.click(sel); await sleep(250); await look('goal chip ' + sel); await closeAll(); await page.evaluate(() => render()); await sleep(100); }
    else errs.push(tag + ' no chip ' + sel);
  }
  await view('e');
  await page.evaluate(() => { EVS.y = 2026; EVS.m = 12; EVS.sel = '2026-12-10'; evRedraw(); }); await sleep(200);
  for (const sel of ['.gb-m[data-gk^="e:c:u1|2026|12"]', '.gb-m[data-gk^="e:c:u1|2026|11"]']) {
    if (await page.$(sel)) { await page.click(sel); await sleep(250); await look('occasion chip ' + sel); await closeAll(); await page.evaluate(() => evRedraw()); await sleep(100); }
  }
  await call('new-expense sheet', () => { sheet(); }); await closeAll();
  await call('quick sheet', () => { qsheet(); }); await closeAll();
  await call('income sheet', () => { isheet(); }); await closeAll();
  await call('wait-list add sheet', () => { wsheet(); }); await closeAll();
  await call('carry-over sheet', () => { csheet(); }); await closeAll();
  await call('plan sheet (new)', () => { psheet(); }); await closeAll();
  await call('goal sheet (new)', () => { gsheet(); }); await closeAll();
  await call('debt sheet (new)', () => { dsheet(); }); await closeAll();
  await call('event sheet (new)', () => { evNewSheet('2026-12-12', ''); }); await closeAll();
  const fxIds = await page.evaluate(() => S.items.filter(i => /ZQ/.test(i.n)).map(i => i.id));
  for (const id of fxIds) { await call('fixed item sheet ' + id, id => { fxItemSheet(id); }, id); await closeAll(); }

  /* the events page on the days that have the custom events */
  await view('e');
  for (const d of ['2026-12-10', '2026-12-20', '2026-12-12']) {
    await call('events page, day ' + d, d => { EVS.y = +d.slice(0, 4); EVS.m = +d.slice(5, 7); EVS.sel = d; evRedraw(); }, d); await sleep(100); await look('events page, day ' + d + ' (settled)');
  }
  await view('m-11');
  return { bad, seen, text: fullText };
}

async function openPage(br, url, opts = {}) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, opts.fx || H.FX); await ctx.addInitScript(require('./nofold.js'));
  await ctx.addInitScript(secInit);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(H.NOW));
  const errs = [], csp = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') { const t = m.text(); (/Content Security Policy|Refused to/i.test(t) ? csp : errs).push('console: ' + t.slice(0, 260)); } });
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
  await page.goto(url); await page.waitForSelector('#app .card'); await sleep(500);
  await page.evaluate(() => window.__sec.mark());
  return { ctx, page, errs, csp };
}

(async () => {
  const br = await chromium.launch();

  /* the same page without the CSP, in a scratch folder */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fayyad-sec-'));
  fs.cpSync(WWW, path.join(tmp, 'www'), { recursive: true });
  const nocsp = path.join(tmp, 'www', 'index.html');
  const html = fs.readFileSync(nocsp, 'utf8');
  const stripped = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\s*/, '');
  ok(html.includes('http-equiv="Content-Security-Policy"') && !stripped.includes('Content-Security-Policy'), 'the shipped page carries a content security policy, and the scratch copy for B/C/D has none');
  fs.writeFileSync(nocsp, stripped);
  const NOCSP = 'file://' + nocsp;

  /* and one where esc() hands the text back as it is (the negative control) */
  fs.cpSync(WWW, path.join(tmp, 'www-noesc'), { recursive: true });
  const noesc = path.join(tmp, 'www-noesc', 'index.html');
  const ESC_DEF = "const esc=s=>String(s).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));";
  ok(stripped.split(ESC_DEF).length === 2, 'the definition of esc() is in index.html exactly once (the negative control replaces it)');
  fs.writeFileSync(noesc, stripped.replace(ESC_DEF, 'const esc=s=>String(s);'));
  const NOESC = 'file://' + noesc;

  const TPL = payload('{k}');
  const plant = page => page.evaluate(buildHostile, TPL);

  const results = {};
  for (const [label, url] of [['A', PAGE], ['B', NOCSP], ['C', NOESC]]) {
    const { ctx, page, errs, csp } = await openPage(br, url);
    const what = await plant(page).catch(e => { errs.push('plant: ' + e.message); return {}; });
    await sleep(300);
    const r = await sweep(page, label, errs);
    const pwn = await page.evaluate(() => window.__pwn);
    results[label] = { what, r, errs, csp, pwn };
    await ctx.close();
  }

  const A = results.A, B = results.B, C = results.C;
  const keys = Object.keys(A.what).map(Number);
  console.log('payloads planted: ' + keys.length);

  /* A: the page as it ships */
  ok(A.r.bad.length === 0, 'A (as shipped): nothing was injected on any screen or sheet (no on* attribute, no PWN_ element, no extra script/link/meta/iframe/form, no non-http link)', A.r.bad.slice(0, 6));
  ok(A.pwn === undefined, 'A: no payload ran (window.__pwn is undefined)', A.pwn);
  ok(A.errs.length === 0, 'A: no page error, dialog, console error or network request during the sweep', A.errs.slice(0, 6));
  ok(A.csp.length === 0, 'A: the content security policy never had to refuse anything (the escaping kept the markup out before the policy was needed)', A.csp.slice(0, 4));
  const unseenA = keys.filter(k => !A.r.seen.has(k));
  ok(unseenA.length === 0, 'A: every one of the ' + keys.length + ' payloads was drawn somewhere (a field nobody sees cannot be looked at)', unseenA.map(k => k + ':' + A.what[k]));
  ok(A.r.text.includes('<img src=x onerror="window.__pwn='), 'A: the payload text is shown as text (the literal <img src=x onerror=…> can be read on screen)');
  ok(A.r.text.includes('</textarea></select></a></button></td></div></span>'), 'A: the closing tags in the payload are shown as text too');

  /* B: no CSP: escaping alone */
  ok(B.r.bad.length === 0, 'B (no policy): nothing was injected; the escaping alone keeps every screen clean', B.r.bad.slice(0, 6));
  ok(B.pwn === undefined, 'B: no payload ran without the policy either', B.pwn);
  ok(B.errs.length === 0, 'B: no page error, dialog, console error or network request', B.errs.slice(0, 6));
  const unseenB = keys.filter(k => !B.r.seen.has(k));
  ok(unseenB.length === 0, 'B: every payload was drawn somewhere', unseenB.map(k => k + ':' + B.what[k]));

  /* C: negative control: esc() does nothing: the test must notice */
  ok(C.r.bad.length > 20, 'C (negative control, esc turned off): the scan finds the injected elements and attributes (' + C.r.bad.length + ' findings)', C.r.bad.length);
  ok(C.r.bad.some(x => /an element was injected/.test(x)) && C.r.bad.some(x => /has the attribute on(error|load)/.test(x)), 'C: it finds both an injected element and an onerror/onload attribute');
  ok(C.pwn !== undefined, 'C: and the payload really runs (window.__pwn = ' + C.pwn + '), so a clean A and B mean something');

  /* the outside world: a stranger's text arrives through the backup file, the holiday calendar, the news feed, bank messages and shared text */
  const hostileIcs = fs.readFileSync(path.join(__dirname, 'fixtures', 'saudi.ics'), 'utf8').replace(/END:VCALENDAR\s*$/, '') +
    'BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261231\r\nSUMMARY:' + payload(901) + '\r\nDESCRIPTION:' + payload(902) + '\r\nLOCATION:' + payload(903) + '\r\nEND:VEVENT\r\n' +
    'BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:' + payload(904) + '\r\nSUMMARY:' + payload(905) + '\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270101\r\nSUMMARY:Public holiday' + payload(906) + '\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
  ok(hostileIcs.includes('ZQ901ZQ') && hostileIcs.includes('BEGIN:VEVENT'), 'the hostile calendar file was built');

  for (const [label, url] of [['A', PAGE], ['B', NOCSP]]) {
    const FXH = Object.assign({}, H.FX, { saudi: hostileIcs, muslim: hostileIcs });
    const { ctx, page, errs, csp } = await openPage(br, url, { fx: FXH });
    const seenBefore = await page.evaluate(() => JSON.stringify(D.ev || {}));
    await page.evaluate(() => { evUpdate(); });
    await sleep(900);
    await page.evaluate(() => { location.hash = 'e'; }); await sleep(400);
    const bad = await page.evaluate(() => window.__sec.bad()), txt = await page.evaluate(() => window.__sec.seen());
    ok(bad.length === 0 && (await page.evaluate(() => window.__pwn)) === undefined, label + ': a hostile holiday calendar (names, descriptions, places and dates full of markup) injects nothing', bad.slice(0, 4));
    ok(!/ZQ90\dZQ/.test(txt), label + ': and none of its text is shown anywhere (only the names the app knows are used)', (txt.match(/ZQ90\dZQ/g) || []).slice(0, 3));
    ok(errs.length === 0, label + ': the calendar update raised no error and no request left the page', errs.slice(0, 4));
    await ctx.close();
  }

  for (const [label, url] of [['A', PAGE], ['B', NOCSP]]) {
    const { ctx, page, errs } = await openPage(br, url);
    await page.evaluate(() => { location.hash = 'k'; }); await sleep(500);
    await page.click('[data-mk-tab="n"]').catch(() => errs.push('no news tab')); await sleep(600);
    await page.evaluate(() => { sessionStorage.setItem('__news', 'evil'); });
    await page.click('[data-mk-cat="off"]').catch(() => errs.push('no news topic button'));
    await sleep(900);
    const bad = await page.evaluate(() => window.__sec.bad()), n = await page.evaluate(() => document.querySelectorAll('#mknl .mk-nw').length);
    ok(n > 0 && bad.length === 0, label + ': a hostile news feed shows ' + n + ' headlines as plain text and injects nothing', bad.slice(0, 4));
    ok(errs.length === 0, label + ': no error and no request left the page while the news loaded', errs.slice(0, 4));
    await ctx.close();
  }

  /* bank messages: anybody can send text to this phone */
  const T = s => new Date(s + '+03:00').getTime();
  const evilMsgs = [
    { a: 'AlRajhiBank', d: T('2026-12-02T14:20:00'), b: 'شراء عبر نقاط البيع\nبطاقة: 1234 ; مدى\nمن: ' + payload(910) + '\nمبلغ: SAR 25.00\nفي: 02-12-26 14:20' },
    { a: payload(911).slice(0, 80), d: T('2026-12-02T15:20:00'), b: 'POS Purchase Amount 62.50 SAR At ' + payload(912) + ' By Credit Card **1234 On 02/12/26 15:20 Remaining limit 5000.00 SAR' },
    { a: 'SNB-AlAhli', d: T('2026-12-02T08:00:00'), b: 'Incoming transfer SAR 300.00 from ' + payload(913) },
    { a: 'SNB-AlAhli', d: T('2026-12-02T09:00:00'), b: 'Purchase SAR 15.00 at ' + payload(914) + ' card ending ' + payload(915) },
    { a: 'Bank', d: T('2026-12-02T10:00:00'), b: payload(916) + ' purchase amount SAR 20.00 at SHOP' }
  ];
  for (const [label, url] of [['A', PAGE], ['B', NOCSP]]) {
    const { ctx, page, errs } = await openPage(br, url);
    await page.evaluate(m => { sessionStorage.setItem('__sms', JSON.stringify(m)); sessionStorage.setItem('__smsperm', 'granted'); window.__smsChanged(); }, evilMsgs);
    await sleep(500);
    const pend = await page.evaluate(() => (D.sms && D.sms.pend || []).length);
    ok(pend >= 3, label + ': the hostile bank messages were read and parsed into ' + pend + ' suggestions (so the screens below have something to show)', pend);
    const bad = [], seen = new Set();
    const look = async (w) => { (await page.evaluate(() => window.__sec.bad())).forEach(b => bad.push(w + ' | ' + b)); (await page.evaluate(() => window.__sec.seen())).replace(/ZQ(\d+)ZQ/g, (_, d) => { seen.add(+d); return ''; }); };
    for (let i = 0; i < Math.min(pend, 8); i++) { await page.evaluate(i => smsReview(i), i); await sleep(120); await look('review ' + i); await page.evaluate(() => closeSh()); }
    for (const h of ['g'].concat(await page.evaluate(() => MORE.SEC.filter(s => MORE.valid(s.id)).map(s => 'g-' + s.id)))) { await page.evaluate(h => { location.hash = h; }, h); await sleep(300); await look('settings ' + h); }
    await page.evaluate(() => { smsPickSheet(false); }); await sleep(200); await look('sender picker'); await page.evaluate(() => closeSh());
    await page.evaluate(() => { location.hash = 'm-11'; }); await sleep(300); await look('month');
    await page.evaluate(() => { const o = D.sms.pend.length; if (o > 2) smsReview(0); }); await sleep(100);
    const bulk = await page.evaluate(() => !!document.getElementById('smbulk'));
    if (bulk) { await page.evaluate(() => document.getElementById('smbulk').click()); await sleep(200); await look('bulk sheet'); await page.evaluate(() => closeSh()); }
    const shownMarkers = [...seen].filter(k => k >= 910 && k <= 916);
    ok(bad.length === 0 && (await page.evaluate(() => window.__pwn)) === undefined, label + ': hostile bank messages (merchant, sender, card, text) inject nothing in the review sheet, the sender list, the settings or the month', bad.slice(0, 5));
    ok(shownMarkers.length >= 2, label + ': and their text really was shown (' + shownMarkers.join(',') + ')', shownMarkers);
    ok(errs.length === 0, label + ': no error, dialog or request', errs.slice(0, 4));
    // the paste box and the shared text use the same parser
    await page.evaluate(() => { location.hash = 'g-sms'; }); await sleep(300);
    await page.fill('#smpt', evilMsgs.map(m => m.b).join('\n\n')); await page.click('#smpa'); await sleep(250);
    const bad2 = await page.evaluate(() => window.__sec.bad());
    ok(bad2.length === 0, label + ': the paste box (“analyse a message”) shows the hostile messages as text only', bad2.slice(0, 4));
    await page.evaluate(m => { sessionStorage.setItem('__shared', m); smsTakeShared(); }, evilMsgs[0].b + '\n\n' + evilMsgs[3].b);
    await sleep(300);
    const bad3 = await page.evaluate(() => window.__sec.bad());
    ok(bad3.length === 0, label + ': text shared into the app (the Share and “process text” entries) is shown as text only', bad3.slice(0, 4));
    await ctx.close();
  }

  /* text typed into the real forms (not planted in the data): a new item, a quick expense, a wait-list entry, a goal with a javascript: link */
  for (const [label, url] of [['A', PAGE], ['B', NOCSP]]) {
    const { ctx, page, errs } = await openPage(br, url);
    await page.evaluate(() => { sheet(); }); await page.fill('#f1', payload(950)); await page.fill('#f2', '75'); await page.click('#fs'); await sleep(300);
    await page.evaluate(() => { qsheet(); }); await page.fill('#q1', '12'); await page.fill('#q2', payload(951)); await page.click('#qs'); await sleep(300);
    await page.evaluate(() => { wsheet(); }); await page.fill('#w1', payload(952)); await page.fill('#w2', '300'); await page.fill('#w3', payload(953)); await page.fill('#w4', 'https://example.com/x"><i id="PWN_t1"></i>'); await page.click('#ws'); await sleep(300);
    await page.evaluate(() => { gsheet(); }); await page.fill('#g1', payload(954)); await page.fill('#g2', payload(955)); await page.fill('#g3', '1000'); await page.fill('#g4', "javascript:window.__pwn='typed'"); await page.click('#gs'); await sleep(300);
    const bad = [], seen = new Set();
    for (const h of ['m-11', 'o', 'f', 's']) {
      await page.evaluate(h => { location.hash = h; }, h); await sleep(300);
      (await page.evaluate(() => window.__sec.bad())).forEach(b => bad.push('#' + h + ' | ' + b));
      (await page.evaluate(() => window.__sec.seen())).replace(/ZQ(\d+)ZQ/g, (_, d) => { seen.add(+d); return ''; });
    }
    const goalUrl = await page.evaluate(() => D.goals[D.goals.length - 1].u);
    ok(bad.length === 0 && errs.length === 0, label + ': text typed into the forms (item, quick expense, wait-list entry, goal) is saved and shown as text only', bad.concat(errs).slice(0, 5));
    ok([950, 951, 952, 953, 954, 955].every(k => seen.has(k)), label + ': and all six typed texts were shown on the screens', [...seen]);
    ok(/^https:\/\/javascript:/.test(goalUrl), label + ': a goal link typed as javascript:… is stored as an https address (' + goalUrl.slice(0, 40) + '…), never as a script link', goalUrl);
    await ctx.close();
  }

  /* a restored backup: the file is the way hostile data can arrive in bulk */
  {
    const { ctx, page, errs } = await openPage(br, PAGE);
    await page.evaluate(buildHostile, TPL);
    const text = await page.evaluate(() => JSON.stringify(D, null, 1).replace('{\n', '{\n "__proto__": {"polluted": 1},\n "constructor": {"prototype": {"polluted": 2}},\n'));
    ok(text.includes('"__proto__"') && text.includes('javascript:window.__pwn'), 'the hostile backup file was built (prototype keys and a javascript: link inside)');
    // restore it onto a clean page
    await page.evaluate(() => { D = freshState(); applyState(D); SPNative.pickBackup = function () { setTimeout(function () { window.__backupPicked(window.__pickText); }, 20); }; });
    await page.evaluate(t => { window.__pickText = t; location.hash = 'g-data'; }, text); await sleep(400);
    await page.click('#cim'); await sleep(400);
    ok((await page.evaluate(() => document.getElementById('cst').textContent)).includes('النسخة جاهزة'), 'the backup passed the checker and waits for the confirm button');
    await page.click('#cok'); await sleep(500);
    const st = await page.evaluate(() => ({ polluted: ({}).polluted, own: Object.prototype.hasOwnProperty.call(D, '__proto__'), g0: D.goals[0].u, g1: D.goals[1].u, w0: D.wait[0].url, w1: D.wait[1].url, proto: Object.getPrototypeOf(D) === Object.prototype }));
    ok(st.polluted === undefined && !st.own && st.proto, 'restore: the prototype keys of the file did nothing', st);
    ok(st.g1 === '' && st.w1 === '', 'restore: the javascript: links of the file were blanked (goal and wait-list)', st);
    ok(/^https:\/\/example\.com\/g/.test(st.g0) && /^https:\/\/example\.com\/w/.test(st.w0), 'restore: the two https links were kept', st);
    const r = await sweep(page, 'restored', errs);
    ok(r.bad.length === 0 && (await page.evaluate(() => window.__pwn)) === undefined, 'restore: after restoring the hostile backup every screen and sheet is still clean', r.bad.slice(0, 5));
    ok(errs.length === 0, 'restore: no page error, dialog or request during the restore and the sweep', errs.slice(0, 5));
    await page.evaluate(() => { location.hash = 'o'; }); await sleep(300);
    const links = await page.evaluate(() => [...document.querySelectorAll('#app a[href]')].map(a => ({ h: a.getAttribute('href'), t: a.getAttribute('target'), r: a.getAttribute('rel') })));
    ok(links.length >= 1 && links.every(l => /^https?:\/\//.test(l.h) && l.t === '_blank' && /noopener/.test(l.r || '') && /noreferrer/.test(l.r || '')), 'links on the goals page are http(s), open in a new tab and carry noopener noreferrer', links);
    await ctx.close();
  }

  /* a backup that is not a state at all is refused and nothing changes */
  {
    const { ctx, page } = await openPage(br, PAGE);
    await page.evaluate(() => { location.hash = 'g-data'; }); await sleep(400);
    // (the background calendar refresh fills ev.fx once; that is not part of a restore, so ev.fx is left out of the comparison)
    await sleep(2500);
    const before = await page.evaluate(() => { SPNative.pickBackup = function () { setTimeout(function () { window.__backupPicked(window.__pickText); }, 20); }; return JSON.stringify((() => { const o = JSON.parse(JSON.stringify(D)); if (o.ev) delete o.ev.fx; return o; })()); });
    for (const [name, text] of [['not JSON', 'hello'], ['an array', '[1,2,3]'], ['a state with no months', JSON.stringify({ cur: 2026, yrs: { 2026: { items: [], m: {} } } })], ['a huge file', ' '.repeat(5000001)]]) {
      await page.evaluate(t => { window.__pickText = t; location.hash = 'g-data'; }, text); await sleep(300);
      await page.click('#cim'); await sleep(300);
      const msg = await page.evaluate(() => document.getElementById('cst').textContent);
      const hasConfirm = await page.evaluate(() => !!document.getElementById('cok'));
      ok(msg.includes('ما هو نسخة صالحة') && !hasConfirm, 'restore: ' + name + ' is refused with the usual message and there is no confirm button', msg);
    }
    ok((await page.evaluate(() => JSON.stringify((() => { const o = JSON.parse(JSON.stringify(D)); if (o.ev) delete o.ev.fx; return o; })()))) === before, 'restore: after four refused files the data is exactly as it was');
    await ctx.close();
  }

  /* D: the content security policy by itself */
  for (const [label, url, expectRun] of [['A (shipped)', PAGE, false], ['B (no policy)', NOCSP, true]]) {
    const { ctx, page, csp } = await openPage(br, url);
    const net = [];
    page.on('response', r => { if (/^https?:/.test(r.url())) net.push(r.url()); });
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<img id="d1" src="x" onerror="window.__pwn=\'inline-handler\'">');
      const s = document.createElement('script'); s.textContent = "window.__pwn2='inline-script'"; document.body.appendChild(s);
      const l = document.createElement('img'); l.src = 'https://example.com/leak.png?x=1'; document.body.appendChild(l);
      fetch('https://example.com/leak').catch(e => { window.__fetchErr = String(e); });
      const f = document.createElement('iframe'); f.src = 'https://example.com/'; document.body.appendChild(f);
    });
    await sleep(700);
    const r = await page.evaluate(() => ({ pwn: window.__pwn, pwn2: window.__pwn2, ferr: window.__fetchErr }));
    if (expectRun) ok(r.pwn === 'inline-handler' && r.pwn2 === 'inline-script', 'D ' + label + ': (control) without the policy an injected handler and an injected script DO run', r);
    else {
      ok(r.pwn === undefined && r.pwn2 === undefined, 'D ' + label + ': an injected inline handler and an injected inline script do not run', r);
      const dirs = ['script-src', 'connect-src', 'img-src', 'frame-src'].filter(d => csp.some(x => x.includes(d)));
      ok(dirs.length === 4, 'D ' + label + ': the browser logged a refusal for each of script-src, connect-src, img-src and frame-src (' + dirs.join(', ') + ')', csp.map(x => x.slice(0, 120)));
      ok(net.length === 0 && !!r.ferr, 'D ' + label + ': no web response reached the page (image, fetch and iframe to a web address were all refused)', { net, ferr: r.ferr });
    }
    await ctx.close();
  }

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { }
  await br.close();
  console.log('\nsecurity.ui: ' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
