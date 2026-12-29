// one picture of the Month card for every new animal in every look, at one mood (argv[2], default 3) -> shots/cards/LOOK_CH.png
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const path = require('path'), fs = require('fs');
const MOOD = +(process.argv[2] || 3), F12 = { 1: 5865, 2: 4100, 3: 3050, 4: 2230, 5: 1585, 6: 1055, 7: 700, 8: 470, 9: 176, 10: -150, 11: -700, 12: -1500 };
const NEW = ['wolf', 'hedgehog', 'jerboa', 'dhab', 'turtle', 'falcon', 'hoopoe', 'ostrich', 'horse', 'ibex'];
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
  const out = path.join(H.SHOTS, 'cards'); fs.mkdirSync(out, { recursive: true });
  for (const ch of NEW) for (const st of ['p', 'd', 'g', 's']) {
    await page.evaluate(a => { D.pet = { on: 1, name: 'وفرة', three: 0, ch: a.ch, st: a.st }; save(); const t = tot(M), rem = t.rem + (S.m[M].cr || 0), x = petCtx(t, rem); S.m[M].cr = (S.m[M].cr || 0) + (a.F - x.free); render(); }, { ch, st, F: F12[MOOD] });
    await page.waitForTimeout(700);
    await page.locator('.pet').screenshot({ path: path.join(out, 'm' + MOOD + '_' + st + '_' + ch + '.png') });
  }
  await br.close(); console.log('done');
})();
