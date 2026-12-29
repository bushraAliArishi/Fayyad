// design loop for the skins: pictures of the main screens of the real page (390 x 844), with data like her screenshots.
// usage: node shots_skin.js <out prefix> [light|dark] [skin] [identity n|a|j|m] [screens comma list]
// CSS in assets/www/skin*.css is injected with a style tag until the page loads it by itself.
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const fs = require('fs'), path = require('path');
const PRE = process.argv[2] || '/home/claude/scratch/skin-shots/x', THEME = process.argv[3] || 'light', SKIN = process.argv[4] || '', IDN = process.argv[5] || '', SCREENS = (process.argv[6] || 'month,midlist,fixed,settings,sheet').split(',');
const SCALE = +(process.env.SCALE || 1);
const NOW = process.env.SHOT_NOW || '2026-12-21T09:40:00+03:00';
const WWW = '/home/claude/fayyad-app/work/assets/www/';
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: +(process.env.W || 390), height: 844 }, deviceScaleFactor: SCALE, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX);
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(NOW));
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
  await ev(() => {
    D.pay = 1; newYear(D.cur + 1);
    D.wk = [{ id: 'w1', n: 'بنزين', a: 50, dow: 0, f: D.cur + '-12-01', c: 0, gr: 'car', hw: '' }];
    wkApply(); save(); render();
    const x = D.yrs[D.cur].m[12].x.find(q => q[13] === D.cur + '-12-13'); if (x) { x[2] = 1; save(); render(); }
  });
  const wired = await ev(() => !!window.SKIN && !!document.querySelector('link[href="skin.css"]'));   // the page loads the looks by itself now
  if (!wired) {
    for (const f of ['skin.css', 'skin-glass.css']) { if (fs.existsSync(WWW + f)) await page.addStyleTag({ content: fs.readFileSync(WWW + f, 'utf8') }); }
    if (fs.existsSync(WWW + 'skin.js')) { try { await page.addScriptTag({ content: fs.readFileSync(WWW + 'skin.js', 'utf8') }); } catch (e) { errs.push('skin.js ' + e); } }
  }
  await ev(([t, s, i]) => { const r = document.documentElement; r.setAttribute('data-theme', t); if (s) { r.setAttribute('data-skin', s); try { D.skin = s; } catch (e) { } } if (i) { try { D.idn = i; } catch (e) { } r.setAttribute('data-id', i); } window.__shotId = i; if (i) { const keep = i; const mo = new MutationObserver(() => { if (r.getAttribute('data-id') !== keep) r.setAttribute('data-id', keep); }); mo.observe(r, { attributes: true, attributeFilter: ['data-id'] }); } }, [THEME, SKIN, IDN]);
  const top = async () => { await ev(() => window.scrollTo(0, 0)); await page.waitForTimeout(350); };
  const view = async (v, m) => { await ev(([v, m]) => go(v, m), [v, m]); await page.waitForTimeout(1200); await top(); };
  const shot = async (name, full) => { await page.waitForTimeout(450); await page.screenshot({ path: PRE + '-' + name + '.png', fullPage: !!full }); };
  const run = {
    month: async () => { await view('m', 12); await shot('month'); },
    monthfull: async () => { await view('m', 12); await shot('monthfull', true); },
    midlist: async () => { await view('m', 12); await ev(() => { const g = [...document.querySelectorAll('.gh')].find(e => /السيارة/.test(e.textContent)); window.scrollTo(0, g ? g.getBoundingClientRect().top + scrollY - 140 : 700); }); await shot('midlist'); },
    fixed: async () => { await view('f'); await shot('fixed'); },
    inst: async () => { await view('p'); await shot('inst'); },
    goals: async () => { await view('o'); await shot('goals'); },
    events: async () => { await view('e'); await shot('events'); },
    analysis: async () => { await view('s'); await shot('analysis'); },
    settings: async () => { await view('g'); await shot('settings'); await shot('settingsfull', true); },
    setlook: async () => { await view('g-look'); await shot('setlook'); },
    setpay: async () => { await view('g-pay'); await shot('setpay'); },
    setpriv: async () => { await view('g-priv'); await shot('setpriv'); },
    setdata: async () => { await view('g-data'); await shot('setdata'); },
    setev: async () => { await view('g-ev'); await shot('setev'); },
    setsms: async () => { await view('g-sms'); await shot('setsms'); },
    setvoice: async () => { await view('g-voice'); await shot('setvoice'); },
    inst2: async () => { await view('p'); await shot('inst2'); },
    events2: async () => { await view('e'); await shot('events2'); },
    sheet: async () => { await view('m', 12); await ev(() => document.querySelector('.fab').click()); await page.waitForTimeout(800); await shot('sheet'); await ev(() => closeSh && closeSh()); await page.waitForTimeout(300); },
  };
  for (const s of SCREENS) { try { await run[s](); console.log('shot', s); } catch (e) { console.log('FAILED', s, String(e).split('\n')[0]); } }
  console.log(errs.length ? 'ERRORS ' + JSON.stringify(errs.slice(0, 6)) : 'no page errors');
  await br.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
