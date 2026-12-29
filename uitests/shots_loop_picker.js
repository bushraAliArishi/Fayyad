// the picker of the companion in the real page, in a tall window so nothing is cut: node shots_loop_picker.js <out dir> (THEME=dark for night)
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const goTabF = require('./nav.js'); const path = require('path'), fs = require('fs');
const OUT = process.argv[2] || '/home/claude/scratch/p1190'; fs.mkdirSync(OUT, { recursive: true });
const THEME = process.env.THEME || 'light', tag = THEME === 'dark' ? 'night' : 'day', CH = process.env.CH || 'camel', ST = process.env.ST || 'l';
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 4300 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
  const errs = []; page.on('pageerror', e => errs.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  const ev = (f, a) => page.evaluate(f, a); const goTab = goTabF(page, 250);
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
  await ev(([t]) => { const r = document.documentElement; r.setAttribute('data-theme', t); r.setAttribute('data-skin', 'drawn'); try { D.skin = 'drawn'; } catch (e) { } }, [THEME]);
  await ev(([ch, st]) => { D.pet = { on: 1, name: 'فيّاضة', three: 0, ch, st }; save(); render(); }, [CH, ST]);
  await goTab('g', '#ptpick');
  await ev(() => { const d = document.getElementById('ptpick'); d.open = true; d.dispatchEvent(new Event('toggle')); }); await page.waitForTimeout(500);
  const box = async sel => { const e = await page.$(sel); return e.boundingBox(); };
  const pk = await box('#ptpick'), lb = await box('#ptstl'), lk = await box('.pet-looks'), d = await box('#ptlkd'), tiles = await page.$$eval('.pet-tile', ts => ts.map(t => { const r = t.getBoundingClientRect(); return [t.dataset.ch, Math.round(r.top), Math.round(r.bottom)]; }));
  console.log('picker', JSON.stringify(pk), 'looks', JSON.stringify(lk), 'tiles', tiles.length);
  // top: summary + preview + chips + first rows of the grid
  const t6 = tiles[11] ? tiles[11][2] : pk.y + 900;
  await page.screenshot({ path: path.join(OUT, 'picker-top-' + tag + '.png'), clip: { x: 0, y: pk.y - 6, width: 390, height: t6 - pk.y + 14 } });
  // the rows with the newer animals (pixels for now) and the looks row
  const t13 = tiles[12] ? tiles[12][1] : t6;
  await page.screenshot({ path: path.join(OUT, 'picker-bottom-' + tag + '.png'), clip: { x: 0, y: t13 - 8, width: 390, height: (d.y + d.height) - t13 + 20 } });
  await page.screenshot({ path: path.join(OUT, 'picker-looks-' + tag + '.png'), clip: { x: 0, y: lb.y - 8, width: 390, height: (d.y + d.height) - lb.y + 18 } });
  console.log('errors:', JSON.stringify(errs)); await br.close();
})();
