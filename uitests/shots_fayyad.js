// Screenshots of the real Fayyad screens in the fake phone (390x844): header, lock screen, assistant card, companion, iPhone gate, friends' welcome
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const H = require('./pet.harness.js');
const OUT = '/home/claude/fayyad-app/previews/screens'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const br = await chromium.launch();
  async function open(url, opts) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh', hasTouch: true });
    await ctx.addInitScript(H.fakeBridge, H.FX);
    if (opts && opts.init) await ctx.addInitScript(opts.init);
    const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
    await page.goto(url); await page.waitForSelector(opts && opts.sel || '#app .card'); await page.waitForTimeout(900);
    return { ctx, page };
  }
  // 1) owner app: month page (header + companion card)
  let { ctx, page } = await open(H.PAGE);
  await page.screenshot({ path: path.join(OUT, '01-owner-month.png') });
  const hd = await page.evaluate(() => ({ h1: document.querySelector('.hd h1').textContent, title: document.title, font: getComputedStyle(document.querySelector('.hd h1')).fontFamily.slice(0, 60) }));
  console.log('header', JSON.stringify(hd));
  // 2) settings (assistant card + companion settings)
  await page.evaluate(() => go('g-look')); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '02-owner-settings.png'), fullPage: false });
  await ctx.close();
  // 3) masculine mode
  ({ ctx, page } = await open(H.PAGE));
  await page.evaluate(() => { D.gen = 'm'; save(); render(); }); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '03-owner-month-masculine.png') });
  const mm = await page.evaluate(() => ({ pet: document.querySelector('.pet-nm') && document.querySelector('.pet-nm').textContent, ai: [...document.querySelectorAll('#app .card h3')].map(h => h.textContent).filter(t => /فيّاض/.test(t)) }));
  console.log('masculine', JSON.stringify(mm));
  await ctx.close();
  // 4) friends' welcome (empty database)
  const SH = 'file:///home/claude/fayyad-app/work/build/share/assets/www/index.html';
  ({ ctx, page } = await open(SH, { sel: '.onb, #onb, [class*=onb]' }).catch(async e => { console.log('welcome open failed', e.message.slice(0, 120)); return {}; }));
  if (page) { await page.screenshot({ path: path.join(OUT, '04-friends-welcome.png') }); await ctx.close(); }
  await br.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
