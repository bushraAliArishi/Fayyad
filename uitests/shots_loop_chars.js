// two sheets drawn by the real page code: all thirteen characters at one mood (with the names the picker shows), and the whole matrix (13 characters x 12 moods)
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const path = require('path'), fs = require('fs');
const OUT = process.argv[2] || '/home/claude/scratch/p1190'; fs.mkdirSync(OUT, { recursive: true });
const THEME = process.env.THEME || 'light';
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1320, height: 1020 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
  const errs = []; page.on('pageerror', e => errs.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
  await page.evaluate(([t]) => { const r = document.documentElement; r.setAttribute('data-theme', t); r.setAttribute('data-skin', 'drawn'); try { D.skin = 'drawn'; } catch (e) { } }, [THEME]);
  const night = THEME === 'dark';
  // sheet A: the thirteen
  await page.evaluate(([night]) => {
    const ids = ['camel', 'oryx', 'cat', 'fennec', 'leopard', 'gazelle', 'lavender', 'palm', 'cactus', 'kadi', 'basil', 'rose', 'coffee'];
    const nm = {}; PET.chars().forEach(c => nm[c.id] = c.name);
    const o = document.createElement('div'); o.id = 'shA';
    o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:' + (night ? '#172044' : '#FFF7E0') + ';padding:40px 48px;direction:rtl;font-family:"Readex Pro","IBM Plex Sans Arabic",sans-serif;color:' + (night ? '#FFF7E0' : '#2C3E6B') + ';overflow:hidden';
    let h = '<div style="font-size:34px;font-weight:700;margin-bottom:6px">الشخصيات بالشكل الجديد (كرتون)</div><div style="font-size:16px;opacity:.75;margin-bottom:26px">من التطبيق نفسه، مو من الرسومات التجريبية</div><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:22px">';
    ids.forEach(id => { h += '<div style="text-align:center;background:' + (night ? '#22305F' : '#FFFDF3') + ';border:3px solid ' + (night ? '#8AA0D6' : '#2C3E6B') + ';border-radius:26px;padding:14px 10px 12px;box-shadow:6px 6px 0 ' + (night ? '#0A0F2B' : '#9CC3EC') + '"><div style="width:190px;height:190px;margin:0 auto">' + PET.paint('l', 3, { ch: id, uid: 'a' + id }).replace('<svg ', '<svg style="width:100%;height:100%" ') + '</div><div style="font-size:21px;font-weight:700;margin-top:8px">' + nm[id] + '</div></div>'; });
    o.innerHTML = h + '</div>'; document.body.appendChild(o);
  }, [night]);
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, 'characters-' + (night ? 'night' : 'day') + '.png') });
  await page.evaluate(() => document.getElementById('shA').remove());
  // sheet B: the matrix
  await page.setViewportSize({ width: 1320, height: 1400 });
  await page.evaluate(([night]) => {
    const ids = ['camel', 'oryx', 'cat', 'fennec', 'leopard', 'gazelle', 'lavender', 'palm', 'cactus', 'kadi', 'basil', 'rose', 'coffee'];
    const o = document.createElement('div'); o.id = 'shB';
    o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:' + (night ? '#172044' : '#FFF7E0') + ';padding:16px;direction:ltr';
    let h = '<div style="display:grid;grid-template-columns:repeat(12,92px);gap:8px;width:max-content">';
    ids.forEach(id => { for (let n = 1; n <= 12; n++) h += '<div style="width:92px;height:92px">' + PET.paint('l', n, { ch: id, uid: 'b' + id + n }).replace('<svg ', '<svg style="width:100%;height:100%" ') + '</div>'; });
    o.innerHTML = h + '</div>'; document.body.appendChild(o);
  }, [night]);
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, 'matrix-' + (night ? 'night' : 'day') + '.png'), clip: { x: 0, y: 0, width: 1260, height: 1350 } });
  console.log('errors:', JSON.stringify(errs)); await br.close();
})();
