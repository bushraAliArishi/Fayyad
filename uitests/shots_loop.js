// pictures of the cartoon look (l) drawn by the real page: node shots_loop.js <out dir>
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const goTabF = require('./nav.js'); const path = require('path'), fs = require('fs');
const OUT = process.argv[2] || '/home/claude/scratch/p1190'; fs.mkdirSync(OUT, { recursive: true });
const F12 = { 1: 5865, 2: 4100, 3: 3050, 4: 2230, 5: 1585, 6: 1055, 7: 700, 8: 470, 9: 176, 10: -150, 11: -700, 12: -1500 };
const THEME = process.env.THEME || 'light', SKIN = process.env.SKIN || 'drawn';
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
  const errs = []; page.on('pageerror', e => errs.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  const ev = (f, a) => page.evaluate(f, a); const goTab = goTabF(page, 200);
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
  await ev(([t, s]) => { const r = document.documentElement; r.setAttribute('data-theme', t); if (s) { r.setAttribute('data-skin', s); try { D.skin = s; } catch (e) { } } }, [THEME, SKIN]);
  const setFree = F => ev(f => { const t = tot(M), rem = t.rem + (S.m[M].cr || 0), x = petCtx(t, rem); S.m[M].cr = (S.m[M].cr || 0) + (f - x.free); render(); }, F);
  const cfg = o => ev(o => { D.pet = o; save(); render(); }, o);
  const tag = THEME === 'dark' ? 'night' : 'day';
  const what = process.argv[3] || 'all';
  // 1. the Month page with the camel in her cartoon look
  await cfg({ on: 1, name: 'فيّاضة', three: 0, ch: 'camel', st: 'l' }); await setFree(F12[3]); await page.waitForTimeout(500);
  if (what === 'all' || what === 'month') await page.screenshot({ path: path.join(OUT, 'month-' + tag + '.png') });
  // 2. the twelve moods, the card itself
  if (what === 'all' || what === 'moods') for (let n = 1; n <= 12; n++) {
    await setFree(F12[n]); await page.waitForTimeout(250);
    const el = await page.$('.pet'); await el.screenshot({ path: path.join(OUT, 'mood-' + tag + '-' + n + '.png') });
  }
  // 3. the picker
  if (what === 'all' || what === 'picker') {
    await setFree(F12[4]); await goTab('g', '#ptpick');
    await ev(() => { const d = document.getElementById('ptpick'); d.open = true; d.dispatchEvent(new Event('toggle')); }); await page.waitForTimeout(500);
    const pk = await page.$('#ptpick'); await pk.screenshot({ path: path.join(OUT, 'picker-' + tag + '.png') });
  }
  console.log('errors:', JSON.stringify(errs)); await br.close();
})();
