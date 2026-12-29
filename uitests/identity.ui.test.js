// "الطابع" (identity): Najdi / Jazani / mix. The setting, what it changes (header sprigs, band, footer divider, lock screen, companion trims and order),
// what it must never change (contrast, layout, data), and what happens when it is missing or damaged.
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

(async () => {
  const br = await chromium.launch();
  const mk = async (o) => {
    const ctx = await br.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' }, o || {}));
    await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(H.NOW));
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
    return { ctx, page, errs };
  };
  const { ctx, page, errs } = await mk();
  const ev = (f, a) => page.evaluate(f, a);
  const boot = async () => { await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500); };
  const attr = () => ev(() => document.documentElement.getAttribute('data-id'));
  const openSettings = async () => { await page.evaluate(() => go('g-look')); await page.waitForSelector('#idn'); await page.waitForTimeout(150); };
  const pick = async id => { await page.click('#idn [data-idn="' + id + '"]'); await page.waitForTimeout(200); };
  // what the page draws for each look, read from computed styles (no pixel diffs)
  const look = () => ev(() => {
    const kz = [...document.querySelectorAll('.kz')], g = el => getComputedStyle(el), nj = g(document.querySelector('.kzs .nj')), af = getComputedStyle(document.getElementById('app'), '::after');
    const h = s => { let x = 0; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return x; };
    return { kz: kz.map(k => h(g(k).backgroundImage)), nCount: kz.length, njMask: nj.webkitMaskImage || nj.maskImage, njBg: h(nj.backgroundImage), njH: nj.height, afH: af.height, afMask: af.webkitMaskImage || af.maskImage, afBg: h(af.backgroundImage),
      lat: h(g(document.querySelector('.kzs .lat')).backgroundImage) };
  });

  // ---------- 1. default, API, settings ----------
  await boot();
  ok(await attr() === 'm', 'a fresh start uses the mix (مزيج): <html data-id="m">');
  ok(await ev(() => !!window.IDN && IDN.get() === 'm' && IDN.pat() === 'm' && IDN.pref() === ''), 'IDN: default m, no region preference');
  ok(await ev(() => D.idn === undefined || D.idn === 'm'), 'the default is not forced into her data');
  await openSettings();
  const opts = await ev(() => [...document.querySelectorAll('#idn button')].map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.idn, name: b.querySelector('b').textContent.trim(), pressed: b.getAttribute('aria-pressed'), h: Math.round(r.height), w: Math.round(r.width), pv: !!b.querySelector('.idn-pv'), desc: b.querySelector('small').textContent.trim() }; }));
  ok(opts.map(o => o.id).join() === 'm,n,a,j' && opts.map(o => o.name).join() === 'مزيج,نجدي,عسيري,جيزاني', 'four options in her words: مزيج، نجدي، عسيري، جيزاني', opts);
  ok(opts.map(o => o.pressed).join() === 'true,false,false,false', 'the mix is the pressed one', opts);
  ok(opts.every(o => o.h >= 48 && o.w >= 280 && o.pv && o.desc.length > 8), 'each option is a wide target (48 px or more) with a preview strip and a sentence', opts);
  ok(await ev(() => { const g = document.getElementById('idn'); return g.getAttribute('role') === 'group' && g.getAttribute('aria-label') === 'الطابع'; }), 'the options are a labelled group of toggle buttons (aria-pressed), reachable by Tab');
  const hd = await ev(() => { const h = document.getElementById('idn').previousElementSibling.previousElementSibling; return { t: h.textContent.trim(), ic: !!h.querySelector('svg') }; });
  ok(hd.t === 'الطابع' && hd.ic, 'the section has a heading with an icon, not an emoji', hd);
  ok(await ev(() => document.querySelector('#idn').compareDocumentPosition(document.getElementById('ptpick')) & Node.DOCUMENT_POSITION_FOLLOWING), 'it sits right above the companion settings');
  ok(!(await ev(() => /[\u{1F300}-\u{1FAFF}☀-➿]/u.test(document.getElementById('idn').innerText))), 'no emoji in the section');
  const dig = await ev(() => /[٠-٩]/.test(document.getElementById('idn').innerText));
  ok(!dig, 'no Arabic-Indic digits in the section (the app writes 0-9)');

  // ---------- 2. choosing ----------
  const base = await look();
  ok(base.nCount === 10, 'ten sprigs along the header', base.nCount);
  await pick('j');
  ok(await attr() === 'j' && await ev(() => D.idn === 'j' && IDN.pat() === 'j' && IDN.pref() === 'j'), 'Jazani: attribute, data and API agree');
  ok(await ev(() => [...document.querySelectorAll('#idn button')].map(b => b.getAttribute('aria-pressed')).join()) === 'false,false,false,true', 'the pressed state follows the choice');
  ok(JSON.parse(await ev(() => STO.get('sp26v2'))).idn === 'j', 'it is saved with her database');
  const lj = await look();
  ok(lj.kz[0] !== base.kz[0] && lj.kz[1] !== lj.kz[0] && lj.kz[2] !== lj.kz[1] && lj.kz[3] !== lj.kz[2], 'Jazani sprigs: basil, rose, jasmine, marigold (not the lavender of before)', { base: base.kz, lj: lj.kz });
  ok(new Set(lj.kz).size === 4, 'Jazani header uses four different plants, repeating', lj.kz);
  ok(lj.njMask === 'none' && lj.njBg !== base.njBg && lj.njH === '14px', 'the band under the header is the garland (a picture, not the gold mask)', lj);
  ok(lj.afMask === 'none' && lj.afH === '14px' && lj.afBg !== base.afBg, 'the footer divider is the garland too', lj);
  ok(lj.lat !== base.lat, 'the lattice behind the header takes the Asiri colours');
  await pick('n');
  const ln = await look();
  ok(await attr() === 'n' && ln.kz.every(h => h === ln.kz[0]) && /url/.test(ln.njMask) && ln.njH === '9px' && ln.afH === '12px', 'Najdi: one lavender sprig everywhere, the gold triangle band, the 12 px triangle divider (as in 1.7.0)', ln);
  ok(ln.kz[0] === base.kz[1] || ln.kz.every(h => h !== lj.kz[1]), 'the Najdi sprig is the lavender, the same picture the mix uses for its odd sprigs');
  await pick('m');
  const lm = await look();
  ok(lm.kz[0] === ln.kz[0] && lm.kz[1] !== lm.kz[0] && lm.kz[3] !== lm.kz[1] && new Set(lm.kz).size === 4, 'mix: lavender next to a rose, marigold and jasmine', lm.kz);
  ok(lm.njMask === 'none' && lm.njBg !== lj.njBg && lm.afMask === 'none', 'mix band: triangle then garland, a different picture from the Jazani one', lm);

  // ---------- 3. the companion follows the identity ----------
  const art = () => ev(() => { const s = document.querySelector('.pet-art svg'); return s ? s.outerHTML.length + ':' + [...s.querySelectorAll('path')].map(p => p.getAttribute('fill') || '').join('').length : ''; });
  await ev(() => { D.pet = { on: 1, name: 'وفرة', line: 50, three: 0, ch: 'camel', st: 'p' }; save(); document.querySelector('nav button[data-v="m"]').click(); render(); }); await page.waitForTimeout(300);
  const camel = {}; for (const id of ['n', 'j', 'm']) { await ev(i => IDN.set(i), id); await page.waitForTimeout(150); camel[id] = await ev(() => document.querySelector('.pet-art svg').outerHTML); }
  ok(camel.n !== camel.j && camel.j !== camel.m && camel.n !== camel.m, 'the camel wears a different blanket trim for each look (the card redraws when the identity changes)');
  ok(await ev(() => document.querySelectorAll('.pet').length) === 1, 'still one companion card');
  const order = async id => { await ev(i => IDN.set(i), id); return ev(() => petChars().map(c => c.id).join()); };
  const on = await order('n'), oj = await order('j'), om = await order('m');
  ok(on.split(',')[0] === 'camel' && oj.split(',')[0] === 'kadi' && om.split(',')[0] === 'camel', 'the picker leads with Najd characters for Najdi, Jazan characters for Jazani', { on, oj, om });
  ok(oj.split(',').slice(0, 5).sort().join() === 'basil,coffee,gazelle,kadi,turtle' && oj.split(',').slice(5, 7).sort().join() === 'ibex,leopard', 'Jazani: Jazan first (the turtle joined in 1.11.0), then the rest of the south (the leopard and the ibex), then the others', oj);
  ok(on.split(',').slice(0, 10).sort().join() === 'camel,dhab,falcon,fennec,horse,jerboa,lavender,oryx,palm,wolf', 'Najdi: the ten Najd characters come first (the wolf, jerboa, dhab, falcon and horse joined in 1.11.0)', on);
  ok(on.split(',').length === 23 && oj.split(',').length === 23 && om.split(',').length === 23 && new Set(oj.split(',')).size === 23 && new Set(on.split(',')).size === 23, 'nobody is lost or doubled by the reordering (23 characters)');
  // while the picker is open, switching refreshes it
  await ev(() => { document.querySelector('[data-v="m"]').click(); }); await openSettings();
  await page.click('#ptpick > summary'); await page.waitForTimeout(250);
  await pick('n'); const t1 = await ev(() => document.querySelector('#ptgrid .pet-tile').dataset.ch);
  await pick('j'); const t2 = await ev(() => document.querySelector('#ptgrid .pet-tile').dataset.ch);
  ok(t1 === 'camel' && t2 === 'kadi', 'an open picker re-orders at once when the identity changes', { t1, t2 });

  // ---------- 4. it survives a restart and a damaged value ----------
  await pick('j'); await boot();
  ok(await attr() === 'j' && await ev(() => IDN.get()) === 'j', 'after a restart the choice is still Jazani');
  const bad = [undefined, null, '', 'x', 'J', 1, {}, ['j'], 'نجدي'];
  let allM = true; const seen = [];
  for (const v of bad) { const r = await ev(v => { D.idn = v; render(); return { a: document.documentElement.getAttribute('data-id'), g: IDN.get(), p: IDN.pref() }; }, v === undefined ? undefined : v); seen.push(r); if (r.a !== 'm' || r.g !== 'm' || r.p !== '') allM = false; }
  ok(allM, 'a damaged value (' + bad.length + ' kinds) falls back to the mix and draws', seen);
  await ev(() => { IDN.set('bogus'); IDN.set(undefined); IDN.set('jj'); });
  ok(await attr() === 'm', 'IDN.set ignores anything that is not n, j or m');
  await ev(() => IDN.set('j'));
  ok(await ev(() => { D.idn = 'n'; render(); return document.documentElement.getAttribute('data-id'); }) === 'n', 'render() brings the attribute back in line with her data (for example after a restore)');

  // ---------- 5. lock screen ----------
  const lock = async id => ev(i => { IDN.set(i); D.pin = 'x'; showLock(); const l = document.getElementById('lk'), cs = getComputedStyle(l), b = getComputedStyle(l, '::before'); const r = { bg: cs.backgroundImage.length, bgs: cs.backgroundImage, sp: b.backgroundImage, disp: cs.display, keys: [...l.querySelectorAll('.kp button')].map(k => { const q = k.getBoundingClientRect(); return Math.min(q.width, q.height); }) }; D.pin = ''; l.style.display = 'none'; return r; }, id);
  const L = { n: await lock('n'), j: await lock('j'), m: await lock('m') };
  ok(L.n.bgs !== L.j.bgs && L.j.bgs !== L.m.bgs && L.n.sp !== L.j.sp && L.j.sp !== L.m.sp, 'the lock screen lattice and the four plants at its foot differ between the three looks');
  ok(L.n.disp === 'flex' && [L.n, L.j, L.m].every(r => r.keys.length === 11 && r.keys.every(k => k >= 60)), 'the lock screen still shows its keypad: 11 keys, each 60 px or more, in every look');

  // ---------- 6. contrast: text over the header never gets harder to read ----------
  // text is hidden, the header is photographed, and the lightest/closest pixel behind each text box is compared with the text colour
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'idn-'));
  const PY = `
import sys, json
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); boxes = json.load(open(sys.argv[2]))
def lin(v):
    v /= 255.0
    return v / 12.92 if v <= .03928 else ((v + .055) / 1.055) ** 2.4
def lum(c): return .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2])
out = []
for b in boxes:
    x0, y0, x1, y1 = [max(0, int(round(v))) for v in b['r']]
    x1 = min(x1, im.width); y1 = min(y1, im.height)
    if x1 <= x0 or y1 <= y0: out.append({'k': b['k'], 'cr': 99}); continue
    fl = lum(b['c']); worst = 99
    for y in range(y0, y1, 2):
        for x in range(x0, x1, 2):
            l = lum(im.getpixel((x, y))); cr = (max(fl, l) + .05) / (min(fl, l) + .05)
            worst = min(worst, cr)
    out.append({'k': b['k'], 'cr': round(worst, 2)})
print(json.dumps(out))`;
  fs.writeFileSync(path.join(tmp, 'c.py'), PY);
  await ev(() => { document.documentElement.setAttribute('data-theme', 'light'); D.pet = { on: 0 }; save(); render(); });
  const worst = {};
  for (const id of ['n', 'j', 'm']) {
    await ev(i => { IDN.set(i); render(); }, id); await page.waitForTimeout(250);
    const boxes = await ev(() => {
      const out = [], add = (k, el) => { if (!el) return; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); const m = cs.color.match(/[\d.]+/g).map(Number); out.push({ k, r: [r.left, r.top, r.right, r.bottom], c: m.slice(0, 3) }); };
      add('title', document.querySelector('.hd h1')); add('sub', document.getElementById('sub'));
      document.querySelectorAll('.chip:not(.on)').forEach((c, i) => { if (i < 4) { add('chip' + i + 'b', c.querySelector('b')); add('chip' + i + 's', c.querySelector('small')); } });
      return out;
    });
    // hide the text (keep every background), then photograph
    await ev(() => { const s = document.createElement('style'); s.id = 'notext'; s.textContent = '.hd *{color:transparent!important;text-shadow:none!important}.hd .ic{opacity:0!important}.hd .kz{animation:none!important}.hd::before,.hd::after{animation:none!important}'; document.head.appendChild(s); });
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(tmp, id + '.png'), clip: { x: 0, y: 0, width: 390, height: 300 } });
    await ev(() => document.getElementById('notext').remove());
    fs.writeFileSync(path.join(tmp, id + '.json'), JSON.stringify(boxes));
    const res = JSON.parse(execFileSync('python3', ['-I', path.join(tmp, 'c.py'), path.join(tmp, id + '.png'), path.join(tmp, id + '.json')], { encoding: 'utf8' }));
    worst[id] = res.reduce((m, r) => Math.min(m, r.cr), 99);
    worst[id + 'n'] = res.length;
  }
  ok(worst.nn >= 6 && worst.jn >= 6 && worst.mn >= 6, 'the contrast check looked at the title, the subtitle and the month chips in all three looks', worst);
  ok(worst.n >= 4.5 && worst.j >= 4.5 && worst.m >= 4.5, 'header text keeps 4.5:1 against the darkest-to-lightest pixel behind it in all three looks (n ' + worst.n + ', j ' + worst.j + ', m ' + worst.m + ')', worst);

  // settings text in both themes
  const sc = async () => ev(() => {
    const parse = s => { const m = s.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
    const eff = el => { const st = []; for (let e = el; e; e = e.parentElement) st.push(parse(getComputedStyle(e).backgroundColor)); let b = /dark/.test(getComputedStyle(document.documentElement).colorScheme) ? { r: 18, g: 12, b: 34 } : { r: 255, g: 255, b: 255 }; for (let i = st.length - 1; i >= 0; i--) { const s = st[i]; b = { r: s.r * s.a + b.r * (1 - s.a), g: s.g * s.a + b.g * (1 - s.a), b: s.b * s.a + b.b * (1 - s.a) }; } return b; };
    const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
    const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const out = {}; [['h3', '#idn'], ['b', '#idn button b'], ['small', '#idn button small'], ['ck', '#idn button[aria-pressed="true"] .ck']].forEach(([k, sel]) => { const el = k === 'h3' ? document.querySelector(sel).previousElementSibling.previousElementSibling : document.querySelector(sel); if (!el) return; out[k] = +cr(parse(getComputedStyle(el).color), eff(el)).toFixed(2); });
    const sel = document.querySelector('#idn button[aria-pressed="true"]'), bd = getComputedStyle(sel).borderColor; out.border = +cr(parse(bd), eff(sel.parentElement)).toFixed(2); return out; });
  await openSettings(); await ev(() => { document.documentElement.setAttribute('data-theme', 'light'); });
  const c1 = await sc();
  await ev(() => document.documentElement.setAttribute('data-theme', 'dark')); await page.waitForTimeout(200);
  const c2 = await sc();
  ok(Object.entries(c1).every(([k, v]) => v >= (k === 'border' ? 3 : 4.5)), 'light theme: the section text is 4.5:1 or more and the selected border 3:1', c1);
  ok(Object.entries(c2).every(([k, v]) => v >= (k === 'border' ? 3 : 4.5)), 'dark theme: the section text is 4.5:1 or more and the selected border 3:1', c2);
  await ev(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
  let reached = false;
  for (let i = 0; i < 80 && !reached; i++) { await page.keyboard.press('Tab'); reached = await ev(() => !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#idn'))); }
  ok(reached, 'Tab reaches the options');
  const ring = await ev(() => { const cs = getComputedStyle(document.activeElement); return { s: cs.outlineStyle, w: parseFloat(cs.outlineWidth) }; });
  ok(ring.s !== 'none' && ring.w >= 2, 'a focused option shows a clear focus ring (keyboard)', ring);
  const first = await ev(() => document.activeElement.dataset.idn);
  await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  const second = await ev(() => document.querySelector('#idn button[aria-pressed="true"]').dataset.idn);
  ok(first === 'm' && second === 'n', 'Tab moves to the next option and Enter chooses it (مزيج then نجدي)', { first, second });
  ok(await ev(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'no horizontal scroll on the settings page');
  await ev(() => document.documentElement.setAttribute('data-theme', 'light'));

  // ---------- 7. reduced motion ----------
  const rm = await mk({ reducedMotion: 'reduce' }); const rp = rm.page;
  await rp.goto(H.PAGE); await rp.waitForSelector('#app .card'); await rp.waitForTimeout(400);
  ok(await rp.evaluate(() => { IDN.set('j'); return [...document.querySelectorAll('.kz')].every(k => getComputedStyle(k).animationName === 'none'); }), 'reduced motion: the sprigs stand still in every look');
  await rm.ctx.close();

  // ---------- 8. without identity.js the app is as before ----------
  const nb = await mk(); const np = nb.page;
  await nb.ctx.addInitScript(() => { Object.defineProperty(window, 'IDN', { get() { return undefined; }, set() { }, configurable: false }); });
  await np.goto(H.PAGE); await np.waitForSelector('#app .card'); await np.waitForTimeout(500);
  await np.evaluate(() => go('g-look')); await np.waitForTimeout(200);
  const nr = await np.evaluate(() => ({ has: !!document.getElementById('idn'), pick: !!document.getElementById('ptpick'), order: petChars().map(c => c.id)[0], cards: document.querySelectorAll('#app .card').length || document.querySelectorAll('#app > *').length }));
  ok(!nr.has && nr.pick && nr.order === 'camel', 'without IDN: no identity section, the companion settings and the original order are intact', nr);
  await np.evaluate(() => { document.querySelector('[data-v="m"]').click(); }); await np.waitForTimeout(250);
  ok(await np.evaluate(() => !!document.querySelector('.pet') && document.querySelectorAll('.kz').length === 10), 'without IDN: the month page, the companion and the header sprigs still draw');
  ok(nb.errs.length === 0, 'without IDN: no errors', nb.errs);
  await nb.ctx.close();

  ok(errs.length === 0, 'no page errors, dialogs or network requests in the whole run', errs);
  fs.rmSync(tmp, { recursive: true, force: true });
  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
