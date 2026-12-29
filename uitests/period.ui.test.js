// The name of a period follows the pay day: 1 to 15 = the same month, 16 and later = the next month.
// (A salary paid on the 1st of December covers December; a salary paid on the 26th covers January.)
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const AM = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const nameOf = (pay, b) => AM[pay <= 15 ? b - 1 : b % 12];
const yearOf = (pay, y, b) => y + (pay > 15 && b === 12 ? 1 : 0);

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
  const ev = (f, a) => page.evaluate(f, a);
  const wait = ms => page.waitForTimeout(ms);
  const boot = async iso => { await page.clock.setFixedTime(new Date(iso)); await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await wait(350); };
  const sub = () => ev(() => document.getElementById('sub').textContent.trim());

  await boot('2026-12-05T10:00:00+03:00');
  const before = await ev(() => JSON.stringify(D));

  // ---------- 1. the helpers, for every period and the five pay days ----------
  const grid = await ev(() => { const o = {}; for (const p of [1, 7, 15, 16, 26, 31]) { D.pay = p; o[p] = { n: [], y: [] }; for (let b = 1; b <= 12; b++) { o[p].n.push(covName(b)); o[p].y.push(covYear(2026, b)); } } D.pay = 26; return o; });
  for (const p of [1, 7, 15, 16, 26, 31]) {
    ok(JSON.stringify(grid[p].n) === JSON.stringify(Array.from({ length: 12 }, (_, i) => nameOf(p, i + 1))), 'pay day ' + p + ': all 12 names are right', grid[p].n);
    ok(JSON.stringify(grid[p].y) === JSON.stringify(Array.from({ length: 12 }, (_, i) => yearOf(p, 2026, i + 1))), 'pay day ' + p + ': the year of every name is right (only 16+ and period 12 moves to the next year)', grid[p].y);
  }
  ok(await ev(() => { D.pay = undefined; const a = covName(12); D.pay = 0; const b = covName(12); D.pay = 26; return a === 'يناير' && b === 'يناير'; }), 'no pay day set (or 0) reads as 26, like curBlock()');

  // ---------- 2. what she sees today (Saturday 5 December 2026) ----------
  const today = [
    [26, 11, 'راتب 26 نوفمبر يغطي ديسمبر'],
    [1, 12, 'راتب 1 ديسمبر يغطي ديسمبر'],
    [5, 12, 'راتب 5 ديسمبر يغطي ديسمبر'],
    [6, 11, 'راتب 6 نوفمبر يغطي نوفمبر'],
    [15, 11, 'راتب 15 نوفمبر يغطي نوفمبر'],
    [16, 11, 'راتب 16 نوفمبر يغطي ديسمبر'],
    [31, 11, 'راتب 31 نوفمبر يغطي ديسمبر']
  ];
  for (const [p, blk, line] of today) {
    await ev(p => { D.pay = p; save(); }, p);
    await boot('2026-12-05T10:00:00+03:00');
    const r = await ev(() => ({ sub: document.getElementById('sub').textContent.trim(), title: document.title, M, cur: document.querySelector('#chips .chip.cur') && document.querySelector('#chips .chip.cur').textContent, h1: document.querySelector('.hd h1').textContent.trim() }));
    ok(r.M === blk, 'pay day ' + p + ', 5 December: the running period is ' + blk, r);
    ok(r.sub === line, 'pay day ' + p + ': the header says "' + line + '"', r.sub);
    ok(r.title.indexOf(nameOf(p, blk)) > 0, 'pay day ' + p + ': the tab title names ' + nameOf(p, blk), r.title);
    ok(r.cur && r.cur.indexOf(nameOf(p, blk)) >= 0 && r.cur.indexOf('راتب ' + AM[blk - 1]) >= 0, 'pay day ' + p + ': the highlighted chip is ' + nameOf(p, blk) + ' / salary of ' + AM[blk - 1], r.cur);
    ok(r.h1.indexOf('2026') > 0, 'the year in the header is still the working year (2026)', r.h1);
  }

  // ---------- 3. across New Year ----------
  for (const [p, now, y, blk, line] of [
    [26, '2027-01-03T10:00:00+03:00', 2026, 12, 'راتب 26 ديسمبر يغطي يناير 2027'],
    [1, '2027-01-03T10:00:00+03:00', 2027, 1, 'راتب 1 يناير يغطي يناير'],
    [16, '2027-01-03T10:00:00+03:00', 2026, 12, 'راتب 16 ديسمبر يغطي يناير 2027'],
    [15, '2027-01-03T10:00:00+03:00', 2026, 12, 'راتب 15 ديسمبر يغطي ديسمبر'],
    [1, '2026-12-31T20:00:00+03:00', 2026, 12, 'راتب 1 ديسمبر يغطي ديسمبر']
  ]) {
    await ev(p => { D.pay = p; save(); }, p);
    await boot(now);
    const r = await ev(() => ({ sub: document.getElementById('sub').textContent.trim(), M, cur: D.cur }));
    ok(r.cur === y && r.M === blk && r.sub === line, 'pay day ' + p + ', ' + now.slice(0, 10) + ': year ' + y + ', period ' + blk + ', "' + line + '"', r);
  }

  // ---------- 4. the other places that print a period name ----------
  await ev(() => { D.pay = 26; save(); });
  await boot('2026-12-05T10:00:00+03:00');
  const lab = p => ev(p => { D.pay = p; return { fx: fxLabel(2026 * 12 + 11), fxP: fxLabelP(2026 * 12 + 11), sms: smsCover({ y: 2026, m: 12 }), sms1: smsCover({ y: 2026, m: 6 }), c12: covName(12) + ' ' + covYear(2026, 12) }; }, p);
  let l = await lab(26);
  ok(l.fx === 'يناير 2027' && l.sms === 'يناير 2027' && l.sms1 === 'يوليو 2026' && l.fxP === 'يناير 2027 (راتب ديسمبر)', 'pay 26: the Fixed page, the bank messages and the headers agree (يناير 2027)', l);
  l = await lab(1);
  ok(l.fx === 'ديسمبر 2026' && l.sms === 'ديسمبر 2026' && l.sms1 === 'يونيو 2026' && l.fxP === 'ديسمبر 2026 (راتب ديسمبر)', 'pay 1: the Fixed page, the bank messages and the headers agree (ديسمبر 2026)', l);
  await ev(() => { D.pay = 26; });

  // ---------- 5. Settings: the hint, and a pay day change opens the period that is running now ----------
  await ev(() => go('g-pay')); await wait(300);
  const hint = await ev(() => { const i = document.getElementById('s6'); return { v: i.value, p: i.nextElementSibling && i.nextElementSibling.textContent.trim(), tag: i.nextElementSibling && i.nextElementSibling.tagName }; });
  ok(hint.v === '26' && hint.tag === 'P' && /من 1 إلى 15/.test(hint.p) && /من 16 وطالع/.test(hint.p) && /راتب 26 ديسمبر يغطي يناير/.test(hint.p), 'Settings explains the rule under the pay day, with an example for the saved day', hint);
  await ev(() => { document.getElementById('s6').value = '1'; });
  await page.click('#ss'); await wait(500);
  const j1 = await ev(() => ({ pay: D.pay, M, hash: location.hash, sub: document.getElementById('sub').textContent.trim() }));
  ok(j1.pay === 1 && j1.M === 12 && j1.hash === '#m-12' && j1.sub === 'راتب 1 ديسمبر يغطي ديسمبر', 'changing the pay day to 1 opens the running period (12) with its new name', j1);
  // saving again without a change leaves her where she is
  await ev(() => go('m', 5)); await wait(300);
  await ev(() => go('g-pay')); await wait(300);
  await page.click('#ss'); await wait(500);
  const j2 = await ev(() => ({ pay: D.pay, M, hash: location.hash }));
  ok(j2.pay === 1 && j2.M === 5 && j2.hash === '#m-5', 'saving Settings without changing the pay day keeps the period she was on', j2);
  // a value outside 1 to 31 is clamped as before
  await ev(() => go('g-pay')); await wait(300);
  await ev(() => { document.getElementById('s6').value = '45'; });
  await page.click('#ss'); await wait(500);
  ok(await ev(() => D.pay === 31), 'a pay day of 45 is kept as 31');
  await ev(() => go('g-pay')); await wait(300);
  await ev(() => { document.getElementById('s6').value = ''; });
  await page.click('#ss'); await wait(500);
  ok(await ev(() => D.pay === 26), 'an empty pay day is read as 26');

  // ---------- 6. chips and the installments page use the same names ----------
  await ev(() => { D.pay = 1; save(); }); await boot('2026-12-05T10:00:00+03:00');
  const chips1 = await ev(() => [...document.querySelectorAll('#chips .chip')].map(c => c.querySelector('small') ? c.textContent.replace(c.querySelector('small').textContent, '').trim() : c.textContent.trim()));
  ok(JSON.stringify(chips1) === JSON.stringify(AM), 'pay day 1: the twelve chips are يناير ... ديسمبر', chips1);
  await ev(() => { D.pay = 26; save(); }); await boot('2026-12-05T10:00:00+03:00');
  const chips26 = await ev(() => [...document.querySelectorAll('#chips .chip')].map(c => c.querySelector('small') ? c.textContent.replace(c.querySelector('small').textContent, '').trim() : c.textContent.trim()));
  ok(JSON.stringify(chips26) === JSON.stringify(Array.from({ length: 12 }, (_, i) => AM[(i + 1) % 12])), 'pay day 26: the twelve chips are فبراير ... يناير (as before)', chips26);
  await ev(() => { addPlan({ id: 'p1', prov: 'تمارا', what: 'اختبار', amt: 100, n: 6, sy: 2026, sm: 10, dd: 0 }); save(); go('p', M); }); await wait(400);
  const inst = await ev(() => document.getElementById('app').innerText);
  ok(/ينتهي أبريل 2027/.test(inst), 'pay 26: an instalment plan of 6 starting in period 10 ends in period 3 of 2027, named أبريل 2027', inst.match(/ينتهي[^\n]*/g));
  await ev(() => { D.pay = 1; save(); go('p', M); }); await wait(400);
  const inst1 = await ev(() => document.getElementById('app').innerText);
  ok(/ينتهي مارس 2027/.test(inst1), 'pay 1: the same plan ends in the same period (3 of 2027), named one month earlier: مارس 2027', inst1.match(/ينتهي[^\n]*/g));

  // ---------- 7. nothing but the names moved: the database is the same ----------
  await ev(() => { D.pay = 26; save(); });
  await boot('2026-12-05T10:00:00+03:00');
  const after = JSON.parse(await ev(() => JSON.stringify(D)));
  const was = JSON.parse(before);
  const strip = d => { const c = JSON.parse(JSON.stringify(d)); delete c.ts; delete c.pay; delete c.plans; if (c.fxs) delete c.fxs; if (c.fxt) delete c.fxt; return c; };
  ok(JSON.stringify(Object.keys(after.yrs)) === JSON.stringify(Object.keys(was.yrs)) || Object.keys(after.yrs).length >= Object.keys(was.yrs).length, 'her years are all still there');
  // the test's own instalment plan wrote into periods 10, 11 and 12 of 2026; periods 1 to 9 must be exactly as they were
  let same = true; for (let b = 1; b <= 9; b++) { const a = after.yrs[2026].m[b], w = was.yrs[2026].m[b]; if (JSON.stringify([a.v, a.x, a.note]) !== JSON.stringify([w.v, w.x, w.note])) { same = false; console.log('  differs: period', b); } }
  ok(same, 'periods 1 to 9 of 2026: every amount, every entry and every note is exactly as it was after all the pay day changes');

  ok(errs.length === 0, 'no page errors, no console errors, no dialogs and no network requests in the whole run', errs);
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  await br.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
