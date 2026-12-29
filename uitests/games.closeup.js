// a close look at the drawn pieces (the camels, the dates, the crates), no overlay on top
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const OUT = '/home/claude/scratch/gshots/';
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(H.NOW));
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
  await page.evaluate(() => { GAMES.open('snake', { seed: 11 }); }); await page.waitForTimeout(500);
  await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(60);
  await page.evaluate(() => {
    const g = GAMES.live().g;
    // an S-shaped line of eleven, head first, heading up at the end
    const c = [[9,12],[8,12],[7,12],[6,12],[5,12],[5,13],[5,14],[6,14],[7,14],[8,14],[9,14]];
    g.snake = c.map(p => ({ x: p[0], y: p[1] })); g.dir = { x: 1, y: 0 };
    g.food = { x: 12, y: 12 }; g.bonus = { x: 12, y: 9, ttl: 40 };
    g.ticks = 0;
  });
  await page.waitForTimeout(30);
  const box = await page.evaluate(() => { const r = document.querySelector('.gmv-cv').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await page.screenshot({ path: OUT + 'close-snake.png', clip: { x: box.x, y: box.y + box.h * 0.38, width: box.w, height: box.h * 0.42 } });
  await page.evaluate(() => GAMES.close()); await page.waitForTimeout(200);
  await page.evaluate(() => { GAMES.open('crates', { seed: 3 }); }); await page.waitForTimeout(500);
  await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(60);
  await page.evaluate(() => { const g = GAMES.live().g; /* mix of states: a cracked hard crate and a normal one */ });
  const b2 = await page.evaluate(() => { const r = document.querySelector('.gmv-cv').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await page.screenshot({ path: OUT + 'close-crates.png', clip: { x: b2.x, y: b2.y, width: b2.w, height: b2.h * 0.5 } });
  await br.close();
})().catch(e => { console.log('CRASH', e); process.exit(1); });
