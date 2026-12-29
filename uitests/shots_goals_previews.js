// the goals pictures for the previews folder: viewport pictures (390 x 844 at 2x) of the real app, so the bottom bar and the + button sit where they sit on the phone
// usage: node shots_goals_previews.js <existing out folder>
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const fs = require('fs'), path = require('path');
const OUT = process.argv[2]; if (!OUT || !fs.existsSync(OUT)) { console.log('usage: node shots_goals_previews.js <existing out folder>'); process.exit(2); }
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
  await page.evaluate(() => {
    D.goals = [
      { n: 'لابتوب', b: 'Apple', p: 4500, u: 'https://example.com', td: '2027-03', done: 0, mo: 900, o: 0, k: { '2026-8': 900, '2026-9': 900, '2026-10': 900 } },
      { n: 'سفرة الصيف', b: '', p: 3000, td: '', done: 0, mo: 1000, k: { '2026-5': 1000, '2026-6': 1000, '2026-7': 1000, '2026-8': 1000 } },
      { n: 'جوال جديد', b: 'Samsung', p: 2800, td: '', done: 0 },
      { n: 'سماعة', b: 'Sony', p: 300, done: 1, mo: 100, k: { '2026-1': 100, '2026-2': 100, '2026-3': 100 } }
    ]; save(); go('o', M);
  });
  await page.waitForTimeout(1500);
  const shot = async (name, y) => { await page.evaluate(y => window.scrollTo(0, y), y); await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, name) }); };
  await shot('1-goals-boxes.png', 0);
  // the second box: full, and past its price
  const y2 = await page.evaluate(() => { const c = document.querySelectorAll('.gb-top')[1].closest('.card'); return Math.max(0, c.getBoundingClientRect().top + window.scrollY - 76); });
  await shot('2-goals-past-the-price.png', y2);
  // the box with no monthly amount yet: tapping a month asks how much went in
  const y3 = await page.evaluate(() => { const c = document.querySelectorAll('.gb-top')[2].closest('.card'); return Math.max(0, c.getBoundingClientRect().top + window.scrollY - 76); });
  await page.evaluate(y => window.scrollTo(0, y), y3); await page.waitForTimeout(300);
  await page.click('[data-gk="2|2026|11"]'); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '3-goals-tick-a-month.png') });
  await page.fill('#f1', '700'); await page.click('#gks'); await page.waitForTimeout(1200);
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
  await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); }); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '4-goals-dark.png') });
  console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors'); await br.close();
})();
