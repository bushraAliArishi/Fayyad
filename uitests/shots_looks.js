// the eight looks inside the real app: the Month card of one character in every look, and the picker (preview tiles of the looks) -> shots/looks/app-*.png
// usage: node shots_looks.js [character] [mood]
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const path = require('path'), fs = require('fs');
const CH = process.argv[2] || 'camel', MOOD = +(process.argv[3] || 3), F12 = { 1: 5865, 2: 4100, 3: 3050, 4: 2230, 5: 1585, 6: 1055, 7: 700, 8: 470, 9: 176, 10: -150, 11: -700, 12: -1500 };
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
  const out = path.join(H.SHOTS, 'looks'); fs.mkdirSync(out, { recursive: true });
  for (const st of ['p', 'd', 'g', 's', 't', 'w', 'm', 'n']) {
    await page.evaluate(a => { D.pet = { on: 1, name: 'وفرة', three: 0, ch: a.ch, st: a.st }; save(); const t = tot(M), rem = t.rem + (S.m[M].cr || 0), x = petCtx(t, rem); S.m[M].cr = (S.m[M].cr || 0) + (a.F - x.free); render(); }, { ch: CH, st, F: F12[MOOD] });
    await page.waitForTimeout(700);
    await page.locator('.pet').screenshot({ path: path.join(out, 'app-card-' + st + '.png') });
  }
  // the picker
  await page.evaluate(() => go('g-look')); await page.waitForSelector('#ptpick'); await page.click('#ptpick summary'); await page.waitForTimeout(400);
  await page.locator('#ptpick').scrollIntoViewIfNeeded();
  await page.locator('.pet-looks').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await page.locator('#ptpick').screenshot({ path: path.join(out, 'app-picker.png') });
  for (const st of ['t', 'w', 'm', 'n']) { await page.click('.pet-looks [data-st="' + st + '"]'); await page.waitForTimeout(300); await page.locator('#ptpick').screenshot({ path: path.join(out, 'app-picker-' + st + '.png') }); }
  console.log('done', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no errors');
  await br.close();
})();
