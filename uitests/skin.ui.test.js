// Drives the real app page with the five looks (classic, drawn, glass, console, arcade): the picker, saving, damaged values, the short opening moment,
// reduced motion, layout, keyboard focus, and the files that carry the two pixel looks (no network, no names that are not ours).
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const fs = require('fs'), path = require('path');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const WWW = path.join(__dirname, '..', 'work', 'assets', 'www');
const TOOLS = path.join(__dirname, '..', 'work', 'tools');

(async () => {
  const br = await chromium.launch();
  const mk = async reduced => {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh', reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(H.NOW));
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
    return { ctx, page, errs, ev: (f, a) => page.evaluate(f, a), boot: async () => { await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500); } };
  };
  const A = await mk(false);
  const { page, ev, errs } = A;
  const goTab = require('./nav.js')(page, 150);
  await A.boot();

  // ---------- 1. the files: all five looks are linked and loaded, in the order that lets a look win over the page ----------
  const links = await ev(() => [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute('href')));
  const want = ['skin.css', 'skin-glass.css', 'skin-console.css', 'skin-arcade.css'];
  ok(want.every(f => links.includes(f)), 'the page links the four look sheets', links);
  ok(links.indexOf('skin-console.css') > links.indexOf('skin-glass.css') && links.indexOf('skin-arcade.css') > links.indexOf('skin-console.css'), 'the new sheets come after the older ones');
  const loaded = await ev(() => [...document.styleSheets].map(s => (s.href || '').split('/').pop()));
  ok(want.every(f => loaded.includes(f)), 'all four sheets are loaded by the browser', loaded);
  ok(await ev(() => !document.documentElement.hasAttribute('data-skin') || document.documentElement.getAttribute('data-skin') === 'classic'), 'first run: the classic look (no look word on the page)');
  ok(await ev(() => SKIN.get() === 'classic' && D.skin === undefined), 'first run: nothing saved about a look');

  // ---------- 2. the picker: five looks in a fixed order, one pressed, a line that says what the pressed one does ----------
  await goTab('g'); await ev(() => go('g-look')); await page.waitForTimeout(300);
  const pick = await ev(() => { const b = [...document.querySelectorAll('#skn button[data-skn]')]; return { keys: b.map(x => x.dataset.skn), names: b.map(x => x.querySelector('b').firstChild.textContent), pressed: b.filter(x => x.getAttribute('aria-pressed') === 'true').map(x => x.dataset.skn), desc: document.getElementById('sknd').textContent, group: document.getElementById('skn').getAttribute('aria-label') }; });
  ok(JSON.stringify(pick.keys) === JSON.stringify(['classic', 'drawn', 'glass', 'console', 'arcade']), 'the picker lists classic, drawn, glass, console, arcade in that order', pick.keys);
  ok(JSON.stringify(pick.names) === JSON.stringify(['كلاسيك', 'مرسوم', 'زجاج', 'كونسول', 'أركيد']), 'the names are كلاسيك، مرسوم، زجاج، كونسول، أركيد', pick.names);
  ok(pick.pressed.length === 1 && pick.pressed[0] === 'classic' && pick.group === 'المظهر', 'exactly one button is pressed (classic) and the group is named المظهر', pick);
  ok(await ev(() => [...document.querySelectorAll('#skn button')].every(b => b.querySelector('.skn-pv svg') && b.querySelector('.skn-pv').getAttribute('aria-hidden') === 'true')), 'every look has a small picture that screen readers skip');
  ok(await ev(() => [...document.querySelectorAll('#skn button')].every(b => { const r = b.getBoundingClientRect(); return r.width >= 90 && r.height >= 80; })), 'each choice is a big target (at least 90 x 80)');

  // ---------- 3. choosing: the page wears the look, it is saved, it survives a reload, and no other data moves ----------
  const snap = () => ev(() => JSON.stringify({ yrs: D.yrs, pay: D.pay, fx: D.fx, wk: D.wk, goals: D.goals }));
  const before = await snap();
  for (const k of ['console', 'arcade', 'glass', 'drawn']) {
    await page.click('#skn button[data-skn="' + k + '"]'); await page.waitForTimeout(250);
    const s = await ev(() => ({ attr: document.documentElement.getAttribute('data-skin'), d: D.skin, get: SKIN.get(), pressed: [...document.querySelectorAll('#skn button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.skn), desc: document.getElementById('sknd').textContent, label: SKIN.label() }));
    ok(s.attr === k && s.d === k && s.get === k && s.pressed.length === 1 && s.pressed[0] === k, 'tap ' + k + ': the page, D.skin and the pressed button all say ' + k, s);
    ok(s.desc.length > 20 && s.desc.length < 130, k + ': the line under the choices says what it does (' + s.desc.length + ' letters)');
    await page.waitForFunction(() => !document.documentElement.classList.contains('skn-go'), null, { timeout: 6000 }).catch(() => { });
    // what the phone's bridge holds right now (the page wrote it through dbSet, which is synchronous): the look word has to be in it
    const held = await ev(() => { const d = JSON.parse(sessionStorage.getItem('__fakedb') || '{}'), v = d.sp26v2 ? JSON.parse(d.sp26v2) : null; return { v: v && v.skin, db: sessionStorage.getItem('__fakedb') }; });
    ok(held.v === k, k + ': the saved data held by the bridge carries the look word', held.v);
    // The next page load starts from exactly those saved bytes. They are handed over by this script, not by the browser's session storage: the test browser lets a reload read a copy that is
    // one write behind now and then on a slow machine (seen twice in 30 runs), and then the page's own save at startup writes the old copy back. The phone's bridge has no such delay.
    await page.addInitScript(db => { try { sessionStorage.setItem('__fakedb', db); } catch (e) { } }, held.db);
    await page.reload(); await page.waitForFunction(() => window.SKIN && typeof D === 'object' && D && document.getElementById('app')); await page.waitForTimeout(600);
    await page.waitForFunction(k => document.documentElement.getAttribute('data-skin') === k, k, { timeout: 8000 }).catch(() => { });
    const worn = await ev(() => [document.documentElement.getAttribute('data-skin'), D.skin, location.hash].join(' | '));
    ok(worn.split(' | ')[0] === k && worn.split(' | ')[1] === k, k + ': still worn after the page is opened again (saved through the bridge)', worn);
    await goTab('g'); await ev(() => go('g-look')); await page.waitForTimeout(250);
  }
  await page.click('#skn button[data-skn="classic"]'); await page.waitForTimeout(250);
  ok(await ev(() => document.documentElement.getAttribute('data-skin') === 'classic' && D.skin === undefined), 'back to classic: the look word is gone from the saved data (nothing is left behind)');
  ok((await snap()) === before, 'choosing looks changed no money, pay, goals or weekly data');
  ok(await ev(() => typeof SKIN.set === 'function' && (SKIN.set('nope'), SKIN.get() === 'classic')), 'an unknown word passed to set() is ignored');

  // ---------- 4. damaged values are classic ----------
  for (const bad of ['neon', '', 5, null, {}, [], '__proto__', 'ARCADE', ' console', 'console ', 'drawn\u0000']) {
    const g = await ev(b => { D.skin = b; SKIN.apply(); return { get: SKIN.get(), attr: document.documentElement.getAttribute('data-skin') }; }, bad);
    ok(g.get === 'classic' && g.attr === 'classic', 'D.skin = ' + JSON.stringify(bad) + ' is read as classic', g);
  }
  await ev(() => { delete D.skin; SKIN.apply(); });

  // ---------- 5. the opening moment: only the two pixel looks have one, it lasts about two and a half seconds, and reduced motion silences it ----------
  const intro = async k => ev(async k => { const r = document.documentElement; r.classList.remove('skn-go'); SKIN.set(k); const on = r.classList.contains('skn-go'); await new Promise(f => setTimeout(f, 2900)); return { on, off: !r.classList.contains('skn-go') }; }, k);
  for (const k of ['console', 'arcade']) { const i = await intro(k); ok(i.on && i.off, k + ': the opening class is added at once and gone after three seconds', i); }
  for (const k of ['drawn', 'glass', 'classic']) { const i = await intro(k); ok(!i.on && i.off, k + ': no opening moment', i); }
  await ev(() => SKIN.set('arcade')); await page.waitForTimeout(3000);
  const rapid = await ev(async () => { const r = document.documentElement; SKIN.set('console'); SKIN.set('arcade'); SKIN.set('console'); await new Promise(f => setTimeout(f, 2900)); return { goClass: r.classList.contains('skn-go'), skin: r.getAttribute('data-skin') }; });
  ok(!rapid.goClass && rapid.skin === 'console', 'three quick taps leave the last look and no stuck opening class', rapid);

  // ---------- 6. what the looks do to the page: the camel and the bulbs exist, nothing overflows, text stays inside its box ----------
  const screens = [['m', 12, 'month'], ['f', null, 'fixed'], ['p', null, 'installments'], ['o', null, 'goals'], ['e', null, 'events'], ['s', null, 'analysis'], ['g', null, 'settings'], ['g-look', null, 'look picker'], ['g-pay', null, 'pay settings'], ['g-sms', null, 'sms settings']];
  for (const k of ['console', 'arcade']) {
    await ev(k => { SKIN.set(k); }, k); await page.waitForTimeout(2800);
    for (const th of ['light', 'dark']) {
      await ev(t => document.documentElement.setAttribute('data-theme', t), th);
      for (const [v, m, name] of screens) {
        await ev(([v, m]) => { if (m) go(v, m); else go(v); window.scrollTo(0, 0); }, [v, m]); await page.waitForTimeout(450);
        const o = await ev(() => { const d = document.documentElement; const bad = [...document.querySelectorAll('body *')].filter(e => { if (getComputedStyle(e).position === 'fixed') return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.chips,.ct,[data-scroll-x],.scx,svg,nav'); }).slice(0, 3).map(e => e.tagName + '.' + e.className); return { sw: d.scrollWidth - innerWidth, bad }; });
        ok(o.sw <= 0 && o.bad.length === 0, k + ' ' + th + ' ' + name + ': no sideways scroll, nothing pokes out of the screen', o);
      }
    }
  }
  await ev(() => { go('m', 12); window.scrollTo(0, 0); }); await page.waitForTimeout(500);
  await ev(() => SKIN.set('console')); await page.waitForTimeout(2800);
  const cam = await ev(() => { const s = getComputedStyle(document.querySelector('.hd'), '::after'); return { d: s.display, w: s.width, h: s.height, bg: s.backgroundImage.slice(0, 30), f: s.filter, an: s.animationName }; });
  ok(cam.d === 'block' && cam.w === '48px' && cam.h === '36px' && /^url\("data:image\/svg\+xml/.test(cam.bg) && cam.f === 'none', 'console: the camel is a 48 x 36 picture inside the header, crisp (no blur)', cam);
  ok(cam.an === 'none', 'console: after the opening moment the camel stands still', cam.an);
  await ev(() => SKIN.set('arcade')); await page.waitForTimeout(2800);
  const bulbs = await ev(() => { const s = getComputedStyle(document.querySelector('.hd'), '::after'); return { d: s.display, bg: s.backgroundImage.split('),').length, an: s.animationName }; });
  ok(bulbs.d === 'block' && bulbs.bg >= 3 && bulbs.an === 'arcBulbs', 'arcade: the header carries the row of bulbs and they blink', bulbs);
  await ev(() => { go('f'); window.scrollTo(0, 0); }); await page.waitForTimeout(500);
  const cols = await ev(() => { const r = document.documentElement; r.setAttribute('data-theme', 'light'); const c = el => getComputedStyle(el).backgroundColor; return { card: c(document.querySelector('.card:not(.hero)')), page: c(document.body) }; });
  ok(cols.card === 'rgb(21, 15, 51)', 'arcade: cards are dark screens even in the light theme', cols);
  await ev(() => SKIN.set('console')); await page.waitForTimeout(2800);
  await ev(() => { go('f'); window.scrollTo(0, 0); }); await page.waitForTimeout(400);
  const ccol = await ev(() => { const r = document.documentElement; r.setAttribute('data-theme', 'light'); const c = el => getComputedStyle(el).backgroundColor; const card = document.querySelector('.card:not(.hero)'); return { card: c(card), border: getComputedStyle(card).borderTopWidth, radius: getComputedStyle(card).borderTopLeftRadius }; });
  ok(ccol.card === 'rgb(255, 255, 255)' && ccol.border === '4px' && ccol.radius === '0px', 'console: white cards, 4 px outline, square corners (in light)', ccol);

  // ---------- 7. identities: the console stripes follow the region ----------
  const stripe = async id => ev(i => { const r = document.documentElement; if (i) { D.idn = i; r.setAttribute('data-id', i); } else { delete D.idn; r.removeAttribute('data-id'); } const s = getComputedStyle(r); return [1, 2, 3, 4].map(n => s.getPropertyValue('--s' + n).trim().toLowerCase()); }, id);
  const sd = await stripe(''), sn = await stripe('n'), sj = await stripe('j');
  ok(sd.join() === '#ff8a1f,#e23d4b,#8a2f9c,#2a2f7a', 'console stripes, default: orange, red, purple, indigo', sd);
  ok(sn.join() === '#f6b01e,#e0592a,#a3283b,#4f2447', 'console stripes, Najd: gold, ember, crimson, plum', sn);
  ok(sj.join() === '#2dd4bf,#1fa3c9,#2f6fd0,#1b3a8c', 'console stripes, Jazan: teal to deep blue', sj);
  await stripe('');

  // ---------- 8. keyboard: every button and field shows a clear ring when tabbed to, in both pixel looks ----------
  for (const k of ['console', 'arcade']) {
    await ev(k => { SKIN.set(k); go('m', 12); window.scrollTo(0, 0); document.documentElement.setAttribute('data-theme', 'dark'); }, k); await page.waitForTimeout(2800);
    await page.keyboard.press('Tab');
    const seen = [];
    for (let i = 0; i < 14; i++) {
      const f = await ev(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e); return { tag: e.tagName, cls: String(e.className).slice(0, 30), ol: s.outlineStyle, ow: parseFloat(s.outlineWidth) || 0, oc: s.outlineColor, bs: s.boxShadow !== 'none' }; });
      if (f) seen.push(f);
      await page.keyboard.press('Tab');
    }
    const noRing = seen.filter(f => !((f.ol !== 'none' && f.ow >= 2) || f.bs));
    ok(seen.length >= 8 && noRing.length === 0, k + ': ' + seen.length + ' tab stops, each with a visible ring (outline of 2 px or more, or a lit frame)', noRing.slice(0, 3));
  }

  // ---------- 9. the files themselves: no network address, no import, only data pictures; no names that are not ours ----------
  for (const f of ['skin-console.css', 'skin-arcade.css']) {
    const css = fs.readFileSync(path.join(WWW, f), 'utf8');
    ok(!/@import/i.test(css) && !/https?:\/\//i.test(css.replace(/xmlns=%22http:\/\/www\.w3\.org\/2000\/svg%22|xmlns='http:\/\/www\.w3\.org\/2000\/svg'|xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '')), f + ': no import and no web address');
    const urls = [...css.matchAll(/url\(([^)]{0,40})/g)].map(m => m[1].replace(/^["']/, ''));
    ok(urls.every(u => /^data:image\/svg\+xml/.test(u)), f + ': every url() is a built-in picture (data:image/svg+xml); found ' + urls.length);
    ok(!/expression\(|javascript:|-moz-binding|behavior:/i.test(css), f + ': nothing that runs code');
    ok(css.length < 60000, f + ': stays small (' + css.length + ' bytes)');
  }
  const names = new RegExp(['at' + 'ari', 'pac' + '[ -]?man', 'nok' + 'ia', 'nam' + 'co'].join('|'), 'i');
  const scan = [path.join(WWW, 'skin.js'), path.join(WWW, 'skin-console.css'), path.join(WWW, 'skin-arcade.css'), path.join(WWW, 'fonts.css'), ...['skin-pixel.tpl.css', 'skin-console.tpl.css', 'skin-arcade.tpl.css', 'skin_art.py'].map(f => path.join(TOOLS, f))];
  for (const f of scan) { const t = fs.readFileSync(f, 'utf8'); const m = t.match(names); ok(!m, path.basename(f) + ': no brand or game names in the file', m && m[0]); }
  const lic = fs.existsSync(path.join(WWW, 'fonts', 'LICENSE-Handjet.txt')) && /SIL OPEN FONT LICENSE/i.test(fs.readFileSync(path.join(WWW, 'fonts', 'LICENSE-Handjet.txt'), 'utf8'));
  ok(lic && fs.existsSync(path.join(WWW, 'fonts', 'handjet-arabic-full-normal.woff2')) && fs.existsSync(path.join(WWW, 'fonts', 'handjet-latin-full-normal.woff2')), 'the pixel font (Handjet, both scripts) ships with its open licence next to it');
  const js = fs.readFileSync(path.join(WWW, 'skin.js'), 'utf8');
  ok(!/=>|`|\bconst\b|\blet\b/.test(js), 'skin.js is plain ES5 (no arrow functions, template strings, const or let)');
  ok(!/\beval\b|new Function|innerHTML\s*=\s*[^;]*\bD\./.test(js), 'skin.js has no eval and puts no saved text into the page');

  // ---------- 10. nothing went wrong while all of that ran ----------
  ok(errs.length === 0, 'no page errors, no dialogs, no network calls in the whole run', errs.slice(0, 4));

  // ---------- 11. reduced motion: the same page with the setting on has no movement from either look ----------
  const R = await mk(true);
  await R.boot();
  for (const k of ['console', 'arcade']) {
    const m = await R.ev(async k => {
      SKIN.set(k); go('m', 12); window.scrollTo(0, 0); await new Promise(f => setTimeout(f, 400));
      const names = [];
      for (const e of document.querySelectorAll('#app, #app *, nav, nav *, .fab, .hd, .hd *')) { for (const p of [null, '::before', '::after']) { const n = getComputedStyle(e, p).animationName; if (n && /(^|, )(cns|arc)[A-Z]/.test(n)) names.push((e.className || e.tagName) + (p || '') + ':' + n); } }
      return names;
    }, k);
    ok(m.length === 0, k + ' with reduced motion: none of the look\'s own animations (cns*, arc*) runs anywhere on the month screen', m.slice(0, 5));
  }
  const live = await ev(() => { SKIN.set('arcade'); go('m', 12); window.scrollTo(0, 0); const names = []; for (const e of document.querySelectorAll('.hd, .hd *')) for (const p of [null, '::before', '::after']) { const n = getComputedStyle(e, p).animationName; if (n && /(^|, )(cns|arc)[A-Z]/.test(n)) names.push(n); } return names; });
  ok(live.length > 0, 'the same probe does see the look\'s animations when motion is allowed (so the silence above means something)', live);
  ok(R.errs.length === 0, 'reduced-motion run: no errors', R.errs.slice(0, 3));

  await br.close();
  console.log('\nskin.ui: ' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
