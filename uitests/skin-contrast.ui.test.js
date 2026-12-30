// Contrast of every piece of visible text in the two pixel looks (console, arcade): light and night, three regions, every main screen and every Settings page.
// The text colour is read from the page; what is behind it is read from pixels (a screenshot taken with all text made invisible), so stripes, glows, scan lines and pictures count.
// Normal text needs 4.5 : 1, large text (24 px, or 18.7 px bold) needs 3 : 1 (WCAG 2.1 AA), against the worst pixel behind the text.
// 1.24.0: the page «لوحتي» (habits, mood and sleep, goals, achievements; seeded by life.seed.js) is one of the screens.
// 1.22.0: the page «ألعاب» is one of the screens, and a second pass puts the two games (ready, playing, paused, over) on screen in all five looks, light and night.
// 1.23.0: «مضربان» and «أزواج» (plain look, the same in every look) are put on screen in four states each, and the two older games in the plain look («شكل اللعب» on),
//         in the lightest and the most decorated look, light and night.
// 1.23.0 (all of its games): the nine newer games (the seeds, tower, waves, cross, rocks, tanks, bounce, channel, soccer) are put on screen in the same way, ready, playing and
//         paused (and over, for the five that end by themselves), in the lightest look by day and the most decorated look by night (their look is the same in every look).
// usage: node skin-contrast.ui.test.js            (everything)
//        ONLY="console dark" node skin-contrast.ui.test.js   (one look + theme)
//        SKINS=drawn,glass node skin-contrast.ui.test.js     (other looks in the main pass; default console,arcade)
//        GAMESONLY=1 node skin-contrast.ui.test.js           (only the games pass, all five looks)   NOGAMES=1 leaves the games pass out
//        NEWONLY=1 node skin-contrast.ui.test.js             (only the fourteen newer games; NEWIDS=soccer,tower picks some of them)
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const ONLY = process.env.ONLY || '', ONLY_SCREEN = process.env.SCREEN || '';
const SCREENS = [['m', 12, 'month'], ['f', null, 'fixed'], ['p', null, 'installments'], ['o', null, 'goals'], ['e', null, 'events'], ['l', null, 'life'], ['s', null, 'analysis'], ['g', null, 'settings'],
  ['g-look', null, 'look page'], ['g-games', null, 'games page'], ['g-pay', null, 'pay page'], ['g-priv', null, 'privacy page'], ['g-data', null, 'data page'], ['g-ev', null, 'occasions page'], ['g-sms', null, 'bank messages page'], ['g-voice', null, 'voice page'], ['sheet', null, 'new item sheet']];
const GSCREENS = [['g-games', null, 'games page'],
  ['game:snake:ready', null, 'snake ready'], ['game:snake:play', null, 'snake playing'], ['game:snake:pause', null, 'snake paused'], ['game:snake:over', null, 'snake over'],
  ['game:crates:ready', null, 'crates ready'], ['game:crates:play', null, 'crates playing'], ['game:crates:pause', null, 'crates paused'], ['game:crates:over', null, 'crates over']];
const PSCREENS = [['game:duel:ready', null, 'duel ready'], ['game:duel:play', null, 'duel playing'], ['game:duel:pause', null, 'duel paused'], ['game:duel:over', null, 'duel over'],
  ['game:pairs:ready', null, 'pairs ready'], ['game:pairs:play', null, 'pairs playing'], ['game:pairs:pause', null, 'pairs paused'], ['game:pairs:over', null, 'pairs over'],
  ['game:snake:ready:lk', null, 'snake ready plain'], ['game:snake:over:lk', null, 'snake over plain'], ['game:crates:ready:lk', null, 'crates ready plain'], ['game:crates:over:lk', null, 'crates over plain']];
const NEWIDS = (process.env.NEWIDS ? process.env.NEWIDS.split(',') : ['seeds', 'tower', 'waves', 'cross', 'rocks', 'tanks', 'bounce', 'channel', 'soccer', 'lanes', 'gaps', 'five', 'code', 'order']);
const ENDS = ['waves', 'cross', 'rocks', 'channel', 'soccer', 'lanes', 'gaps'];   // the games that end by themselves when nobody touches them (the others wait for the player)
const NSCREENS = [];
NEWIDS.forEach(id => { ['ready', 'play', 'pause'].concat(ENDS.includes(id) ? ['over'] : []).forEach(st => NSCREENS.push(['game:' + id + ':' + st, null, id + ' ' + st])); });
const FEW = (process.env.FEW || 'month,fixed').split(',');   // the screens the other two regions are checked on (the regions only change colours, so two screens show them)

// runs in the page: every text node that is fully on screen, visible and not covered, with its colour, size and box
function collect() {
  const out = [], vh = innerHeight, vw = innerWidth;
  const parse = s => {
    let m = s.match(/^rgba?\(([^)]+)\)$/); if (m) { const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    m = s.match(/^color\(srgb ([^)]+)\)$/); if (m) { const p = m[1].split(/[ \/]+/).filter(Boolean).map(parseFloat); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
    return null;
  };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const txt = n.nodeValue.replace(/\s+/g, ' ').trim(); if (!txt) continue;
    const el = n.parentElement; if (!el) continue;
    if (el.closest('script,style,noscript,option,select,[hidden]')) continue;
    let op = 1, hid = false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') { hid = true; break; } op *= parseFloat(s.opacity); }
    if (hid || op < 0.5) continue;   // below one half the page dims it on purpose (days of other months): inactive, like a disabled control
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ contentVisibilityAuto: true })) continue;   // inside a closed <details> or another skipped subtree: nothing is drawn
    let shut = false; for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) { const sm = el.closest('summary'); if (!d.open && !(sm && sm.parentElement === d)) { shut = true; break; } }
    if (shut) continue;
    const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect();
    if (b.width < 3 || b.height < 5 || b.top < 0 || b.bottom > vh || b.left < 0 || b.right > vw) continue;
    const eb = el.getBoundingClientRect(); if (eb.width <= 2 || eb.height <= 2) continue;   // a label that is hidden for the eye and kept for screen readers (1 px box, clipped)
    // the whole text box must be free: all four corners and the middle show this element (or something inside or around it), not the bar or a sheet
    const pts = [[b.left + 1, b.top + 1], [b.right - 1, b.top + 1], [b.left + 1, b.bottom - 1], [b.right - 1, b.bottom - 1], [b.left + b.width / 2, b.top + b.height / 2]];
    if (!pts.every(p => { const t = document.elementFromPoint(p[0], p[1]); return t && (el.contains(t) || t.contains(el)); })) continue;
    if (el.closest(':disabled,[aria-disabled="true"],.away')) continue;   // a disabled control is exempt in WCAG; the add button fades out on purpose while the page is scrolled (class away)
    const cs = getComputedStyle(el), svg = el instanceof SVGElement;
    const col = parse(svg ? cs.fill : cs.color); if (!col) continue;
    const fs = parseFloat(cs.fontSize), fw = parseInt(cs.fontWeight, 10) || 400;
    if (svg) {   // fill + opaque outline (paint-order stroke): legible on any ground if the two contrast with each other
      const sk = parse(cs.stroke), sw = parseFloat(cs.strokeWidth);
      if (sk && sk[3] >= 0.9 && sw >= 1.5) {
        const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, lm = c => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
        const a = lm(col), b = lm(sk); if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5) continue;
      }
    }
    const sig = el.tagName.toLowerCase() + (String(el.getAttribute('class') || '').trim() ? '.' + String(el.getAttribute('class')).trim().split(/\s+/).slice(0, 2).join('.') : '') +
      (el.parentElement ? ' < ' + el.parentElement.tagName.toLowerCase() + (String(el.parentElement.getAttribute('class') || '').trim() ? '.' + String(el.parentElement.getAttribute('class')).trim().split(/\s+/)[0] : '') : '');
    // the active tab of the bottom bar is a pill with its own opaque fill. The font's line box runs about a pixel past the pill's rounded end, so the darkest-pixel rule would see the bar behind it;
    // such a label is judged against the pill's own computed fill instead (a real number, not a skip)
    let fill = null; const pill = el.closest('nav button.on'); if (pill) { const pf = parse(getComputedStyle(pill).backgroundColor); if (pf && pf[3] === 1) fill = pf; }
    out.push({ sig, txt: txt.slice(0, 22), x: b.left, y: b.top, w: b.width, h: b.height, col, op, large: fs >= 24 || (fs >= 18.66 && fw >= 700), fs, fill });
  }
  return out;
}
// runs in a blank page: decode the screenshot, find the darkest and the brightest pixel behind each text box, and give the worst contrast
async function measure(arg) {
  const bin = atob(arg.b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
  const cr = (a, b) => { const hi = Math.max(a, b), lo = Math.min(a, b); return (hi + 0.05) / (lo + 0.05); };
  return arg.items.map(it => {
    if (it.fill) { const a0 = it.col[3] * it.op, f0 = [0, 1, 2].map(k => it.col[k] * a0 + it.fill[k] * (1 - a0)); return { ratio: cr(L(f0[0], f0[1], f0[2]), L(it.fill[0], it.fill[1], it.fill[2])), bg: it.fill.slice(0, 3).map(Math.round).join(',') + ' (pill)' }; }
    const iy = Math.min(2, it.h * 0.15), ix = Math.min(1.5, it.w * 0.1);
    const x0 = Math.max(0, Math.floor(it.x + ix)), y0 = Math.max(0, Math.floor(it.y + iy)), w = Math.min(bmp.width - x0, Math.ceil(it.w - 2 * ix)), h = Math.min(bmp.height - y0, Math.ceil(it.h - 2 * iy));
    if (w < 1 || h < 1) return { ratio: 99 };
    const d = g.getImageData(x0, y0, w, h).data, px = [];
    for (let i = 0; i < d.length; i += 4) px.push([L(d[i], d[i + 1], d[i + 2]), d[i], d[i + 1], d[i + 2]]);
    px.sort((a, b) => a[0] - b[0]);
    const lo = px[Math.floor(px.length * 0.04)], hi = px[Math.min(px.length - 1, Math.floor(px.length * 0.96))];
    const a = it.col[3] * it.op;
    const ratioOn = bg => { const f = [0, 1, 2].map(k => it.col[k] * a + bg[1 + k] * (1 - a)); return cr(L(f[0], f[1], f[2]), bg[0]); };
    const r1 = ratioOn(lo), r2 = ratioOn(hi);
    return { ratio: Math.min(r1, r2), bg: (r1 <= r2 ? lo : hi).slice(1).map(Math.round).join(',') };
  });
}

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX);
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date('2026-12-21T09:40:00+03:00'));
  const helper = await ctx.newPage(); await helper.goto('about:blank');
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
  // the same data as the design pictures: a weekly item, a paid line, the second half of the year
  await ev(() => { D.pay = 1; newYear(D.cur + 1); D.wk = [{ id: 'w1', n: 'بنزين', a: 50, dow: 0, f: D.cur + '-12-01', c: 0, gr: 'car', hw: '' }]; wkApply(); save(); render();
    const x = D.yrs[D.cur].m[12].x.find(q => q[13] === D.cur + '-12-13'); if (x) { x[2] = 1; save(); render(); } });
  // 1.24.0: «لوحتي» with a fortnight of habits, mood, sleep, goals and achievements; 1.25.0: and four dreams on the dream board (one without words, one that came true)
  await ev(require('./life.seed.js'), ['2026-12-21', [1, 2, 3, 4].map(i => require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'pics', 'seed-' + i + '.txt'), 'utf8').trim())]);
  await ev(() => { window.__keepId = ''; const r = document.documentElement; const mo = new MutationObserver(() => { if (window.__keepId && r.getAttribute('data-id') !== window.__keepId) r.setAttribute('data-id', window.__keepId); }); mo.observe(r, { attributes: true, attributeFilter: ['data-id'] }); });
  const HIDE = '.fab.away{visibility:hidden!important}*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;-webkit-text-stroke:0!important;caret-color:transparent!important}svg text{fill:transparent!important;stroke:none!important}';

  const view = async (v, m) => {
    if (typeof v === 'string' && v.startsWith('game:')) {   // a game, full screen, in the state asked for; its own clock is stopped so the state holds still for the picture
      const [, id, st, plain] = v.split(':');
      await ev(() => { if (!window.__raf0) window.__raf0 = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; try { if (GAMES.live()) GAMES.close(); } catch (e) { } if (typeof closeSh === 'function') { try { closeSh(); } catch (e) { } } go('g-games'); });
      await page.waitForTimeout(500);
      await ev(([id, st, plain]) => {
        GAMES.kit.put({ lk: plain ? 1 : 0 });
        GAMES.open(id, { seed: 3 });
        if (st !== 'ready') GAMES.start();
        if (id === 'snake' && st === 'play') GAMES.advance(450);
        if (id === 'duel' && st === 'play') GAMES.advance(1500);
        if (id !== 'snake' && id !== 'crates' && id !== 'duel' && id !== 'pairs' && (st === 'play' || st === 'pause')) GAMES.advance(1500);
        if (id === 'pairs' && (st === 'play' || st === 'pause')) {   // one pair found, one wrong card still turned
          const s = GAMES.live().inst.state(), a = 0, b = s.cards.findIndex((c, i) => i !== a && c.k === s.cards[a].k), d = s.cards.findIndex(c => c.k !== s.cards[a].k);
          [a, b, d].forEach(i => document.querySelector('.gpr-t[data-i="' + i + '"]').click());
        }
        if (st === 'pause') GAMES.pause();
        if (st === 'over') {
          if (id === 'snake') GAMES.advance(150 * 60);
          else if (id === 'duel') { const s = GAMES.live().inst.state(); s.serve.t = 0; s.pa = 6; s.ball.x = 5; s.ball.y = 3; s.ball.vx = 0; s.ball.vy = -100; GAMES.advance(300); }
          else if (id === 'pairs') {
            for (;;) { const s = GAMES.live().inst.state(), a = s.cards.findIndex(c => !c.done); if (a < 0) break; const b = s.cards.findIndex((c, i) => i !== a && c.k === s.cards[a].k); [a, b].forEach(i => document.querySelector('.gpr-t[data-i="' + i + '"]').click()); }
            GAMES.advance(900);
          }
          else if (id === 'crates') for (let i = 0; i < 3; i++) { const g = GAMES.live().g; g.stuck = false; g.ball.x = 60; g.ball.y = 200; g.ball.vx = 0; g.ball.vy = 50; GAMES.advance(100); }
          else for (let i = 0; i < 400 && GAMES.live() && GAMES.live().st === 'play'; i++) GAMES.advance(5000);   // the newer games that end by themselves: leave them alone until they do
        }
      }, [id, st, plain]);
      await page.waitForTimeout(900); return;
    }
    await ev(() => { try { if (window.GAMES && GAMES.live()) GAMES.close(); } catch (e) { } });
    if (v === 'sheet') { await ev(() => go('m', 12)); await page.waitForTimeout(900); await ev(() => document.querySelector('.fab').click()); await page.waitForTimeout(900); return; }
    await ev(([v, m]) => { if (typeof closeSh === 'function') { try { closeSh(); } catch (e) { } } if (m) go(v, m); else go(v); }, [v, m]); await page.waitForTimeout(1100);
  };
  const audit = async (label, filter, list) => {
    const worst = [], all = { n: 0, min: 99 };
    for (const [v, m, name] of (list || SCREENS)) {
      if (filter && !filter.includes(name)) continue;
      if (ONLY_SCREEN && name !== ONLY_SCREEN) continue;
      await view(v, m);
      await ev(() => { document.querySelectorAll('details').forEach(d => { d.open = true; }); document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); }); await page.waitForTimeout(250);
      const total = await ev(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
      const ys = []; for (let y = 0; y < total - 844 + 300 && ys.length < 9; y += 560) ys.push(y);
      if (!ys.length || (typeof v === 'string' && v.startsWith('game:'))) { ys.length = 0; ys.push(0); }   // a game is drawn over the page and does not scroll
      for (const y of ys) {
        await ev(y => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, y); }, y); await page.waitForTimeout(300);
        const items = await ev(collect);
        await page.addStyleTag({ content: HIDE }).then(async h => {
          await page.waitForTimeout(120);
          const png = await page.screenshot({ type: 'png' });
          await h.evaluate(e => e.remove());
          const res = await helper.evaluate(measure, { b64: png.toString('base64'), items });
          items.forEach((it, i) => {
            const need = it.large ? 3 : 4.5, r = res[i].ratio; all.n++; if (r < all.min) all.min = r;
            if (r < need) worst.push({ screen: name, y, vy: Math.round(it.y), vx: Math.round(it.x), sig: it.sig, txt: it.txt, fs: it.fs, ratio: +r.toFixed(2), need, bg: res[i].bg, col: it.col.slice(0, 3).map(Math.round).join(',') + (it.col[3] < 1 || it.op < 1 ? '@' + (it.col[3] * it.op).toFixed(2) : '') });
          });
        });
      }
    }
    // one line per kind of text, so a failing rule is easy to find
    const seen = new Set(), uniq = worst.filter(w => { const k = w.screen + w.sig; if (seen.has(k)) return false; seen.add(k); return true; });
    ok(worst.length === 0, label + ': ' + all.n + ' pieces of text, lowest contrast ' + all.min.toFixed(2) + ':1' + (worst.length ? ', ' + worst.length + ' below the line' : ''), uniq.slice(0, 10));
  };

  for (const skin of (process.env.SKINS ? process.env.SKINS.split(',') : ['console', 'arcade'])) {
    for (const theme of ['light', 'dark']) {
      if (process.env.GAMESONLY || process.env.NEWONLY) continue;
      if (ONLY && !(skin + ' ' + theme).includes(ONLY)) continue;
      for (const id of (process.env.IDS ? process.env.IDS.split(',').map(s => s === 'default' ? '' : s) : ['', 'n', 'j'])) {
        await ev(([s, t, i]) => { const r = document.documentElement; D.skin = s; SKIN.apply(); r.setAttribute('data-theme', t); window.__keepId = i; if (i) { D.idn = i; r.setAttribute('data-id', i); } else { delete D.idn; r.removeAttribute('data-id'); } }, [skin, theme, id]);
        await page.waitForTimeout(500);
        await audit(skin + ' / ' + theme + ' / ' + (id || 'default'), id ? FEW : null);
      }
    }
  }
  // the two games in all five looks (the page «ألعاب» and the full-screen game in four states)
  if (!process.env.NOGAMES) {
    for (const skin of ['classic', 'drawn', 'glass', 'console', 'arcade']) {
      for (const theme of ['light', 'dark']) {
        if (ONLY && !(skin + ' ' + theme).includes(ONLY)) continue;
        await ev(([s, t]) => { const r = document.documentElement; window.__keepId = ''; delete D.idn; r.removeAttribute('data-id'); D.skin = s; SKIN.apply(); r.setAttribute('data-theme', t); }, [skin, theme]);
        await page.waitForTimeout(500);
        if (!process.env.NEWONLY) {
          await audit('games / ' + skin + ' / ' + theme, null, GSCREENS);
          if (skin === 'classic' || skin === 'arcade') await audit('plain games / ' + skin + ' / ' + theme, null, PSCREENS);
        }
        if ((skin === 'classic' && theme === 'light') || (skin === 'arcade' && theme === 'dark')) await audit('newer plain games / ' + skin + ' / ' + theme, null, NSCREENS);
      }
    }
    await ev(() => { try { if (GAMES.live()) GAMES.close(); } catch (e) { } if (window.__raf0) window.requestAnimationFrame = window.__raf0; });
  }
  ok(errs.length === 0, 'no page errors during the audit', errs.slice(0, 3));
  await br.close();
  console.log('\nskin-contrast.ui: ' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
