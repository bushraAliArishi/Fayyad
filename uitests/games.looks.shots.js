// pictures of the games page and both games in the five looks, day and night (a look-and-feel check, not a test)
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const OUT = process.env.OUT || '/home/claude/scratch/gshots';
const LOOKS = (process.env.LOOKS || 'classic,drawn,glass,console,arcade').split(',');
const THEMES = (process.env.THEMES || 'light,dark').split(',');
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(H.NOW));
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
  for (const look of LOOKS) for (const theme of THEMES) {
    await page.evaluate(([s, t]) => { D.skin = s; SKIN.apply(); document.documentElement.setAttribute('data-theme', t); }, [look, theme]);
    await page.waitForTimeout(450);
    const tag = OUT + '/' + look + '-' + theme + '-';
    await page.evaluate(() => go('g-games')); await page.waitForTimeout(450);
    await page.screenshot({ path: tag + 'page.png' });
    await page.evaluate(() => { GAMES.open('snake', { seed: 7 }); }); await page.waitForTimeout(450);
    await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(150);
    await page.evaluate(() => { GAMES.advance(450); }); await page.waitForTimeout(200);
    await page.screenshot({ path: tag + 'snake.png' });
    await page.evaluate(() => GAMES.close()); await page.waitForTimeout(250);
    await page.evaluate(() => { GAMES.open('crates', { seed: 7 }); }); await page.waitForTimeout(450);
    await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(350);
    await page.screenshot({ path: tag + 'crates.png' });
    await page.evaluate(() => { GAMES.pause(); }); await page.waitForTimeout(450);
    await page.screenshot({ path: tag + 'pause.png' });
    await page.evaluate(() => GAMES.close()); await page.waitForTimeout(250);
  }
  console.log('errors:', errs.length ? errs : 'none');
  await br.close();
})().catch(e => { console.log('CRASH', e); process.exit(1); });
