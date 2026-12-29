// Screenshots of the goals page (savings boxes) in a few states. Not a test: it writes PNGs to shots/ and prints what the page says.
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const path = require('path');
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(H.NOW));
  const errs = []; page.on('pageerror', e => errs.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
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
  await page.screenshot({ path: path.join(H.SHOTS, 'goals-1.png'), fullPage: true });
  console.log(await page.evaluate(() => document.getElementById('app').innerText.replace(/\n+/g, ' | ')));
  // tick a month on the empty box (asks the amount), then a month on the first card (one tap)
  await page.click('[data-gk="2|2026|11"]'); await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(H.SHOTS, 'goals-2-sheet.png') });
  await page.fill('#f1', '700'); await page.click('#gks'); await page.waitForTimeout(1200);
  await page.click('[data-gk="0|2026|11"]'); await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(H.SHOTS, 'goals-3.png'), fullPage: true });
  console.log(await page.evaluate(() => JSON.stringify(D.goals.map(g => ({ n: g.n, bal: GB.bal(g), mo: g.mo, k: g.k })))));
  // dark
  await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(H.SHOTS, 'goals-4-dark.png'), fullPage: true });
  console.log('errors:', JSON.stringify(errs));
  await br.close();
})();
