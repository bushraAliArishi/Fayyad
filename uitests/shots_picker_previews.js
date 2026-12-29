// the picker in two looks (real app, bottom bar hidden so nothing covers the look buttons) -> /tmp/picker-<look>.png, to be joined into one preview picture
const { chromium } = require('playwright'); const H = require('./pet.harness.js');
const F12 = { 3: 3050 };
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
  await page.evaluate(a => { D.pet = { on: 1, name: 'وفرة', three: 0, ch: 'camel', st: 'p' }; save(); const t = tot(M), rem = t.rem + (S.m[M].cr || 0), x = petCtx(t, rem); S.m[M].cr = (S.m[M].cr || 0) + (a.F - x.free); render(); }, { F: F12[3] });
  await page.waitForTimeout(500);
  await page.evaluate(() => go('g-look')); await page.waitForSelector('#ptpick'); await page.click('#ptpick summary'); await page.waitForTimeout(400);
  await page.evaluate(() => { for (const e of document.querySelectorAll('body *')) { if (e.closest('#ptpick')) continue; const p = getComputedStyle(e).position; if (p === 'fixed') e.style.visibility = 'hidden'; } });
  for (const st of ['t', 'n']) {
    await page.click('.pet-looks [data-st="' + st + '"]'); await page.waitForTimeout(500);
    await page.evaluate(() => { for (const e of document.querySelectorAll('body *')) { if (e.closest('#ptpick')) continue; if (getComputedStyle(e).position === 'fixed') e.style.visibility = 'hidden'; } });
    await page.locator('#ptpick').screenshot({ path: '/tmp/picker-' + st + '.png' });
  }
  console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors'); await br.close();
})();
