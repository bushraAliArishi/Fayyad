// full-page pictures of the Month page with a new animal, for the previews folder: shots/page/NAME.png
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const path = require('path'), fs = require('fs');
const CASES = [
  ['month-she-hoopoe-stickers', { ch: 'hoopoe', st: 's' }, 'f', 3050],
  ['month-he-wolf-gems', { ch: 'wolf', st: 'g' }, 'm', 1585],
  ['month-she-ostrich-soft-debt', { ch: 'ostrich', st: 'd' }, 'f', -700],
  ['month-he-falcon-pixels', { ch: 'falcon', st: 'p' }, 'm', 470]
];
(async () => {
  const br = await chromium.launch(); const out = path.join(H.SHOTS, 'page'); fs.mkdirSync(out, { recursive: true });
  for (const [name, pet, gen, F] of CASES) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
    await ctx.addInitScript(H.fakeBridge, H.FX); const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
    await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
    await page.evaluate(a => { D.gen = a.gen; D.pet = { on: 1, name: 'وفرة', three: 0, ch: a.pet.ch, st: a.pet.st }; save(); const t = tot(M), rem = t.rem + (S.m[M].cr || 0), x = petCtx(t, rem); S.m[M].cr = (S.m[M].cr || 0) + (a.F - x.free); render(); }, { pet, gen, F });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(out, name + '.png') });
    await ctx.close();
  }
  await br.close(); console.log('done');
})();
