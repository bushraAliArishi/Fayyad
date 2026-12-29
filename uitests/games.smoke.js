// quick look at the games page and both games (not a test: it prints what it sees and saves pictures)
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const OUT = '/home/claude/scratch/gshots';
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(H.NOW));
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
  console.log('GAMES present:', await page.evaluate(() => typeof window.GAMES + ' / ' + typeof window.GAMEC));
  await page.evaluate(() => go('g')); await page.waitForTimeout(400);
  const rows = await page.evaluate(() => [...document.querySelectorAll('button.mr[data-go]')].map(b => b.dataset.go + ':' + b.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)));
  console.log('rows:', rows.join(' | '));
  await page.screenshot({ path: OUT + '/settings.png' });
  await page.evaluate(() => go('g-games')); await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '/games-page.png' });
  console.log('tiles:', await page.evaluate(() => [...document.querySelectorAll('.gm-tile')].map(t => t.dataset.gm + ':' + t.textContent.trim().replace(/\s+/g, ' '))));
  // snake
  await page.click('.gm-tile[data-gm="snake"]'); await page.waitForTimeout(700);
  await page.screenshot({ path: OUT + '/snake-ready.png' });
  await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(300);
  await page.evaluate(() => { GAMES.advance(1200); }); await page.waitForTimeout(100);
  await page.screenshot({ path: OUT + '/snake-play.png' });
  console.log('snake state:', await page.evaluate(() => { const v = GAMES.live(); return JSON.stringify({ st: v.st, score: v.g.score, len: v.g.body && v.g.body.length, dir: [v.g.dx, v.g.dy] }); }));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/snake-pause.png' });
  console.log('after Escape:', await page.evaluate(() => GAMES.live() && GAMES.live().st));
  await page.evaluate(() => GAMES.close()); await page.waitForTimeout(300);
  // crates
  await page.click('.gm-tile[data-gm="crates"]'); await page.waitForTimeout(700);
  await page.screenshot({ path: OUT + '/crates-ready.png' });
  await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/crates-play.png' });
  await page.keyboard.press('Space'); await page.evaluate(() => GAMES.advance(900)); await page.waitForTimeout(100);
  await page.screenshot({ path: OUT + '/crates-flight.png' });
  console.log('crates state:', await page.evaluate(() => { const v = GAMES.live(); return JSON.stringify({ st: v.st, score: v.g.score, lives: v.g.lives, stuck: v.g.stuck }); }));
  console.log('errors:', errs.length ? errs : 'none');
  await br.close();
})().catch(e => { console.log('CRASH', e); process.exit(1); });
