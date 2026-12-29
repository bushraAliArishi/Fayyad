// the pictures of the 1.13.0 boxes for the previews folder: viewport pictures (390 x 844 at 2x) of the real app
// usage: node shots_boxes_previews.js <existing out folder>
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const fs = require('fs'), path = require('path');
const OUT = process.argv[2]; if (!OUT || !fs.existsSync(OUT)) { console.log('usage: node shots_boxes_previews.js <existing out folder>'); process.exit(2); }
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
  await ev(() => {
    D.goals = [
      { n: 'تخرج اسما', b: '', p: 2000, td: '', done: 0, mo: 500, k: { '2026-12': 500, '2027-1': 0 } },
      { n: 'لابتوب', b: 'Apple', p: 4500, td: '2027-06', done: 0, mo: 900, k: { '2026-11': 900, '2026-12': 900 } }
    ];
    D.ev = D.ev || {}; D.ev.b = { ramadan: { mo: 300, k: { '2026-12': 300, '2027-1': 300 } }, fitr: { mo: 150, k: { '2026-12': 150 } } };
    EV().f.ramadan = Object.assign(EV().f.ramadan || {}, { on: 1, lead: [30], t: 1500 });
    save();
  });
  const shot = async (name) => { await page.waitForTimeout(450); await page.screenshot({ path: path.join(OUT, name) }); };
  const scrollSheet = async (sel, off) => { await ev(([s, o]) => { const e = document.querySelector(s); let p = e.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(p).overflowY))) p = p.parentElement; if (p) p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - (o || 90); }, [sel, off]); await page.waitForTimeout(450); };
  const scrollTo = async (sel, off) => { await ev(([s, o]) => { const e = document.querySelector(s); window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + window.scrollY - (o || 90))); }, [sel, off]); await page.waitForTimeout(350); };
  // 1. the month page: January (pay period 12) with the goal's line and the occasions' lines in the savings group
  await ev(() => go('m', 12)); await page.waitForSelector('#app .it'); await page.waitForTimeout(1300);
  await scrollTo('#app .it .nm[data-e="b|g:0"]', 260);
  await shot('1-month-box-lines.png');
  // 2. tapping the line opens that month of the box
  await ev(() => document.querySelector('#app .it .nm[data-e="b|g:0"]').click()); await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, '2-tap-a-line-opens-its-box.png') });
  await ev(() => closeSh()); await page.waitForTimeout(400);
  // 3. the goals page: what the top card says now, and the chips
  await ev(() => go('o', M)); await page.waitForTimeout(1500);
  await shot('3-goals-card.png');
  // 4. a month that is over: it asks how much and says it is closed
  await scrollTo('.gb-top', 80);
  await ev(() => document.querySelector('[data-gk="g:0|2026|3"]').click()); await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, '4-goals-closed-month.png') });
  await ev(() => closeSh()); await page.waitForTimeout(400);
  // 5. the occasions page with the box card and the amount on the occasion's row
  await ev(() => go('e', M)); await page.waitForSelector('#evq'); await page.waitForTimeout(1300);
  await shot('5-occasions-box-card.png');
  // 6. the occasion's sheet: the box without a limit, and the amount editor inside the sheet
  await ev(() => evSheet('ramadan')); await page.waitForTimeout(600);
  await scrollSheet('.gb-w', 70);
  await shot('6-occasion-sheet-box.png');
  await ev(() => document.querySelector('[data-gk="e:ramadan|2026|11"]').click()); await page.waitForTimeout(500);
  await scrollSheet('.gb-ed', 330);
  await page.screenshot({ path: path.join(OUT, '7-occasion-amount-editor.png') });
  await ev(() => closeSh()); await page.waitForTimeout(400);
  // 8. dark
  await ev(() => { document.documentElement.setAttribute('data-theme', 'dark'); go('m', 12); }); await page.waitForTimeout(1300);
  await scrollTo('#app .it .nm[data-e="b|g:0"]', 260);
  await shot('8-month-box-lines-dark.png');
  console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors'); await br.close();
})();
