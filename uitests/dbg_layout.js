const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const PAGES = { new: H.PAGE, base: 'file:///home/claude/saveplan-android/assets/www/index.html' };
(async () => {
  const br = await chromium.launch();
  for (const [name, url] of Object.entries(PAGES)) for (const [w, h, tab] of [[320, 640, 'e'], [390, 844, 'g']]) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh', hasTouch: true });
    await ctx.addInitScript(H.fakeBridge, H.FX);
    const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
    await page.goto(url); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
    await page.evaluate(t => go(t), tab);
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const vw = innerWidth, out = [];
      document.querySelectorAll('#app *').forEach(el => {
        if (el.closest('svg')) return;
        const r = el.getBoundingClientRect(); if (!r.width) return;
        if (r.right > vw + 1 || r.left < -1) out.push({ tag: el.tagName + '.' + (el.className || ''), l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), txt: (el.textContent || '').trim().slice(0, 60) });
      });
      return { sw: document.documentElement.scrollWidth, vw, out: out.slice(0, 14) };
    });
    console.log('\n== ' + name + ' ' + w + 'x' + h + ' tab ' + tab + ' sw=' + r.sw);
    for (const o of r.out) console.log('  ', JSON.stringify(o));
    await ctx.close();
  }
  await br.close();
})();
