// Responsive layout: 18 screen sizes (small phones, big phones, a folded/unfolded foldable, tablets, phones held sideways) x every tab.
// Phones: bottom bar. 640 and up: one centred column. 840 and up, or a phone on its side: a rail on the start side (right, in Arabic).
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

const SIZES = [[300, 600], [320, 640], [360, 740], [390, 844], [412, 915], [430, 932], [600, 960], [640, 800], [768, 1024], [839, 1000], [840, 1000], [1024, 768], [1280, 800],
  [559, 360], [640, 360], [740, 360], [844, 390], [915, 412]];
const mode = (w, h) => (w >= 840 || (w > h && h <= 520 && w >= 560)) ? 'rail' : w >= 640 ? 'column' : 'bar';

(async () => {
  const br = await chromium.launch();
  const probe = () => {
    const vw = innerWidth, vh = innerHeight, out = [];
    const scroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
    document.querySelectorAll('body *').forEach(el => {
      if (el.closest('.kzs') || el.closest('svg') || el.closest('#lk') || el.closest('.sh:not(.on)')) return;
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      if ((r.right > vw + 1 || r.left < -1) && !scroller(el)) out.push((el.tagName + '.' + (typeof el.className === 'string' ? el.className : '') + '#' + el.id).slice(0, 40));
    });
    return { sw: document.documentElement.scrollWidth, vw, vh, out: [...new Set(out)].slice(0, 5), txt: document.body.innerText };
  };
  const geo = () => {
    const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
    const nav = document.querySelector('nav'), fab = document.getElementById('fab'), hd = document.querySelector('.hd'), wrap = document.getElementById('app');
    return { nav: R(nav), fab: R(fab), hd: R(hd), wrap: R(wrap), btn: [...nav.querySelectorAll('button')].map(R), ind: getComputedStyle(nav.querySelector('.ind')).display,
      lab: [...nav.querySelectorAll('button span')].map(s => s.scrollWidth <= s.clientWidth + 1) };
  };
  let digitsDone = false;
  for (const [w, h] of SIZES) {
    const md = mode(w, h), tag = w + 'x' + h + ' (' + md + ')';
    const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh', hasTouch: true });
    await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
    const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
    await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
    const bad = [];
    for (const tab of ['m', 'f', 'p', 'o', 'e', 's', 'g', 'g-pay', 'g-look', 'g-voice', 'g-priv', 'g-ev', 'g-sms', 'g-ai', 'g-mk', 'g-data', 'g-danger']) {
      await page.evaluate(t => go(t), tab);
      await page.waitForTimeout(350);
      const r = await page.evaluate(probe);
      if (r.sw > r.vw || r.out.length) bad.push({ tab, sw: r.sw, vw: r.vw, out: r.out });
      if (!digitsDone && w === 390) { const d = /[٠-٩]/.test(r.txt); if (d) bad.push({ tab, digits: r.txt.match(/.{0,12}[٠-٩]+.{0,12}/)[0] }); }
    }
    if (w === 390) {
      await page.evaluate(() => document.getElementById('mk').click()); await page.waitForTimeout(400);
      const r = await page.evaluate(probe); if (/[٠-٩]/.test(r.txt)) bad.push({ tab: 'k', digits: r.txt.match(/.{0,12}[٠-٩]+.{0,12}/)[0] });
      digitsDone = true;
    }
    ok(bad.length === 0, tag + ': no horizontal scroll, nothing outside the screen, no Arabic-Indic digits, on all tabs', bad);

    await page.evaluate(() => { document.querySelector('nav button[data-v="m"]').click(); window.scrollTo(0, 0); }); await page.waitForTimeout(400);
    const g = await page.evaluate(geo);
    const touching = !(g.fab.r <= g.nav.l || g.fab.l >= g.nav.r || g.fab.b <= g.nav.t || g.fab.t >= g.nav.b);
    ok(!touching && g.fab.l >= 0 && g.fab.r <= w && g.fab.t >= 0 && g.fab.b <= h && g.fab.w >= 48, tag + ': the + button is fully on screen, 48 px or more, and clear of the navigation', { fab: g.fab, nav: g.nav });
    ok(g.btn.length === 5 && g.btn.every(b => b.h >= 44 && b.w >= 44 && b.l >= -1 && b.r <= w + 1 && b.t >= -1 && b.b <= h + 1), tag + ': five navigation buttons, each 44 px or more and fully visible', g.btn.map(b => [Math.round(b.w), Math.round(b.h), Math.round(b.t), Math.round(b.b)]));
    ok(g.lab.every(Boolean) || w <= 320, tag + ': no navigation label is cut off', g.lab);
    if (md === 'bar') {
      ok(g.nav.w >= w - 25 && g.nav.w <= w - 15 && Math.abs((g.nav.l + g.nav.r) / 2 - w / 2) <= 1 && g.nav.b >= h - 16 && g.nav.b <= h - 8 && g.ind !== 'none', tag + ': floating bar (the screen width minus about 12 px each side, 10 px above the bottom) with the sliding leaf', g.nav);
      ok(g.fab.l > w / 2, tag + ': + button on the thumb side (right, in Arabic)', g.fab);
      ok(Math.abs(g.wrap.w - (w - 24)) <= 1, tag + ': the page is the screen width minus 12 px each side', g.wrap.w);
    } else if (md === 'column') {
      ok(Math.abs(g.nav.w - Math.min(680, w - 24)) <= 1 && Math.abs((g.nav.l + g.nav.r) / 2 - w / 2) <= 1 && g.nav.b >= h - 16 && g.nav.b <= h - 8, tag + ': floating bar is a centred column (680 px at most)', g.nav);
      ok(g.wrap.w <= 681 && Math.abs((g.wrap.l + g.wrap.r) / 2 - w / 2) <= 1, tag + ': the page is one centred column (680 px at most)', g.wrap);
      ok(Math.abs(g.hd.w - w) <= 1 && g.fab.l > w / 2 && g.fab.r <= g.nav.r + 1, tag + ': the header keeps the full width; the + button stays inside the column', { hd: g.hd.w, fab: g.fab, nav: g.nav });
    } else {
      ok(Math.abs(g.nav.w - 88) <= 1 && Math.abs(g.nav.r - w) <= 1 && g.nav.t <= 1 && Math.abs(g.nav.b - h) <= 1 && g.ind === 'none', tag + ': an 88 px rail on the start side (right), full height, no sliding leaf', g.nav);
      ok(g.wrap.w <= 721 && g.wrap.r <= g.nav.l + 1 && g.wrap.l >= 0, tag + ': the page (720 px at most) sits beside the rail, never under it', { wrap: g.wrap, nav: g.nav });
      ok(g.hd.r <= g.nav.l + 1 && g.fab.l < w / 2, tag + ': the header stops at the rail; the + button moves to the other side so it never covers numbers on the right', { hd: g.hd, fab: g.fab });
      const act = await page.evaluate(() => { const b = document.querySelector('nav button.on'), c = getComputedStyle(b); return { bg: c.backgroundImage !== 'none', col: c.color }; });
      ok(act.bg && act.col === 'rgb(255, 255, 255)', tag + ': the active item is marked by its own background in the rail', act);
      if (h <= 520) { const top = g.wrap.t; ok(top <= h * .42, tag + ': in landscape the first card starts within the top 42% of the height (' + Math.round(top) + ' of ' + h + ')', top); }
    }
    // the add sheet: a bottom sheet on phones, a centred card on wide screens
    await page.evaluate(() => document.getElementById('fab').click()); await page.waitForTimeout(450);
    const sh = await page.evaluate(() => { const d = document.querySelector('.sh.on > div'); if (!d) return null; const r = d.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, rad: getComputedStyle(d).borderBottomLeftRadius }; });
    if (!sh) ok(false, tag + ': the + button opens the add sheet');
    else if (w < 640) ok(Math.abs(sh.w - w) <= 1 && Math.abs(sh.b - h) <= 1 && sh.t >= 0, tag + ': the add sheet is a bottom sheet the full width', sh);
    else ok(sh.w <= 561 && Math.abs((sh.l + sh.r) / 2 - w / 2) <= 1 && sh.t >= 0 && sh.b <= h && sh.rad !== '0px', tag + ': the add sheet is a centred card (560 px at most), fully on screen', sh);
    await page.evaluate(() => closeSh()); await page.waitForTimeout(200);
    ok(errs.length === 0, tag + ': no errors', errs);
    await ctx.close();
  }

  // ---------- notches: the page asks for the left and right safe areas ----------
  const c2 = await br.newContext({ viewport: { width: 390, height: 844 } }); await c2.addInitScript(H.fakeBridge, H.FX);
  const p2 = await c2.newPage(); await p2.goto(H.PAGE); await p2.waitForSelector('#app .card');
  const css = await p2.evaluate(() => { let t = ''; const walk = rs => { for (const r of rs) { t += r.cssText + '\n'; if (r.cssRules && !r.selectorText) walk(r.cssRules); } }; for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) { } } return t; });
  ok(/safe-area-inset-left/.test(css) && /safe-area-inset-right/.test(css) && /safe-area-inset-bottom/.test(css) && /safe-area-inset-top/.test(css), 'the page asks for all four safe areas (a notch or a gesture bar on any edge)');
  ok(/--cw:\s*680px/.test(css) && /--rail:\s*88px/.test(css), 'column width (680 px) and rail width (88 px) are named values in :root');
  await c2.close();
  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
