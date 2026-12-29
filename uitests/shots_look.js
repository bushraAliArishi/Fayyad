// pictures of the main screens for the look upgrade (390 x 844 at 2x), with data like her screenshot: weekly petrol, loans, pay day 1.
// usage: node shots_look.js <existing out folder> [prefix]   (writes <prefix>-<name>.png)
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const fs = require('fs'), path = require('path');
const OUT = process.argv[2], PRE = process.argv[3] || 'x';
if (!OUT || !fs.existsSync(OUT)) { console.log('usage: node shots_look.js <existing out folder> [prefix]'); process.exit(2); }
const NOW = process.env.SHOT_NOW || '2026-12-21T09:40:00+03:00';
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX);
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(NOW));
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
  // her setup: pay day 1, next year exists, weekly petrol from the first of December, a few items paid
  await ev(() => {
    D.pay = 1; newYear(D.cur + 1);
    D.wk = [{ id: 'w1', n: 'بنزين', a: 50, dow: 0, f: D.cur + '-12-01', c: 0, gr: 'car', hw: '' }];
    wkApply(); save(); render();
    // one December week was paid (the 13th), the 6th and 20th passed unpaid (they lapse), the 27th is still ahead
    const x = D.yrs[D.cur].m[12].x.find(q => q[13] === D.cur + '-12-13'); if (x) { x[2] = 1; save(); render(); }
  });
  const shot = async (name, wait) => { await page.waitForTimeout(wait || 500); await page.screenshot({ path: path.join(OUT, PRE + '-' + name + '.png') }); console.log('shot', name); };
  const full = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, PRE + '-' + name + '.png'), fullPage: true }); console.log('full', name); };
  const top = async () => { await ev(() => window.scrollTo(0, 0)); await page.waitForTimeout(350); };
  const theme = async (t) => { await ev(t => document.documentElement.setAttribute('data-theme', t), t); await page.waitForTimeout(350); };
  const view = async (v, m) => { await ev(([v, m]) => go(v, m), [v, m]); await page.waitForTimeout(1500); await top(); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { console.log('FAILED', name, String(e).split('\n')[0]); } };

  await theme('dark');
  await step('month-dec', async () => { await view('m', 12); await shot('m-dec-top-dark'); await full('m-dec-full-dark'); });
  await step('month-dec-mid', async () => { await ev(() => { const g = [...document.querySelectorAll('.gh')].find(e => /السيارة/.test(e.textContent)); if (g) window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 110); }); await shot('m-dec-cars-dark', 500); });
  await step('month-jan', async () => { await page.selectOption('#ys', String(await ev(() => D.cur + 1))); await page.waitForTimeout(500); await view('m', 1); await shot('m-jan-top-dark'); await ev(() => { const g = [...document.querySelectorAll('.gh')].find(e => /السيارة/.test(e.textContent)); if (g) window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 110); }); await shot('m-jan-weekly-dark', 500); await page.selectOption('#ys', String(await ev(() => D.cur - 1 + 1 - 1 + 0)).replace(/^NaN$/, '2026')).catch(() => { }); });
  await step('back-to-2026', async () => { await ev(() => { setYear(+Object.keys(D.yrs).sort()[0]); render(); }); await page.waitForTimeout(500); });
  for (const [v, n] of [['f', 'fixed'], ['p', 'installments'], ['o', 'goals'], ['e', 'events'], ['s', 'analysis']]) {
    await step(n, async () => { await view(v); await shot(n + '-dark'); });
  }
  await step('add-sheet', async () => { await view('m', 12); await ev(() => document.querySelector('.fab').click()); await page.waitForTimeout(700); await shot('add-sheet-dark', 400); await ev(() => closeSh()); await page.waitForTimeout(400); });
  await theme('light');
  await step('month-light', async () => { await view('m', 12); await shot('m-dec-top-light'); await ev(() => { const g = [...document.querySelectorAll('.gh')].find(e => /السيارة/.test(e.textContent)); if (g) window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 110); }); await shot('m-dec-cars-light', 500); });
  console.log(errs.length ? 'ERRORS ' + JSON.stringify(errs.slice(0, 6)) : 'no page errors');
  await br.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
