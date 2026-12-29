// Drives the real app page with the camel: card on the Month page (12 and 3 moods, percent of her pay), tap, settings, gender, privacy, robustness, dark mode.
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const path = require('path');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(H.NOW));
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
  const ev = (f, a) => page.evaluate(f, a);
  const boot = async () => { await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(700); };
  const card = () => ev(() => { const c = document.querySelector('.pet'); if (!c) return null; const i = [...c.querySelectorAll('.pet-bars i')];
    return { n: +c.dataset.n, chip: !!c.querySelector('.pet-chip'), ch: c.dataset.ch, name: c.querySelector('.pet-nm').textContent, say: c.querySelector('.pet-say').textContent, al: c.querySelector('.pet-al').textContent,
      bars: i.length, on: i.map((e, k) => e.classList.contains('on') ? k + 1 : 0).filter(Boolean), art: (c.querySelector('svg').getAttribute('class') || ''), label: c.querySelector('.pet-art').getAttribute('aria-label'),
      txt: c.innerText, svgs: c.querySelectorAll('svg').length }; });
  // put "free money after the unpaid commitments" at exactly F by moving this month's salary, then draw the page again
  const setFree = F => ev(f => { const t = tot(M), rem = t.rem + (S.m[M].cr || 0), x = petCtx(t, rem);
    S.m[M].cr = (S.m[M].cr || 0) + (f - x.free); render(); const t2 = tot(M), x2 = petCtx(t2, t2.rem + (S.m[M].cr || 0)); return { free: x2.free, left: x2.left, inc: x2.inc, days: x2.days }; }, F);
  const hasArt = (cls, n) => cls.split(/\s+/).includes('pt-s' + n);
  const NM = n => ['', 'ملكة الوفرة', 'طايرة من الفرح', 'مبسوطة', 'رايقة', 'ماشي حالها', 'حاسبة حسابها', 'قلقانة', 'مضيّقة', 'على الحديدة', 'عليها دين', 'مديونة', 'غرقانة'][n];
  const cfg = o => ev(o => { D.pet = o; save(); render(); }, o);
  const goTab = require('./nav.js')(page, 150);
  const wide = async () => { await page.waitForTimeout(450); return ev(() => document.documentElement.scrollWidth - window.innerWidth); };

  // ---------- 1. her data on the first run ----------
  await boot();
  let c = await card();
  const her = await ev(() => { const t = tot(M), r = t.rem + (S.m[M].cr || 0), x = petCtx(t, r); return { M, free: x.free, left: x.left, cards: document.querySelectorAll('#app .card').length, idx: [...document.querySelectorAll('#app .card')].findIndex(e => e.classList.contains('pet')) }; });
  ok(c && her.left === 23, 'first run: the card shows on her current pay period (23 days left on 3 December)', her);
  ok(await ev(() => { const t = tot(M), x = petCtx(t, t.rem + (S.m[M].cr || 0)); return x.inc === 7650 && x.days === 30; }), 'first run: the card knows her pay (7650) and the length of the period (30 days)');
  ok(her.free < -900 && her.free > -1000 && c.n === 11 && !c.chip, 'her real numbers owe 962.67 of a 7650 pay (12.6%, between 4% and 15%): state 11, in debt', { her, c });
  ok(c.al === 'ينقصك 962.67 ريال للالتزامات', 'the debt line says what is missing, not "debt" she never took: ' + c.al);
  ok(her.idx === 1, 'the camel is the second card, right under the remaining-money card', her);
  ok(c.name === 'فيّاضة' && /فيّاضة/.test(c.label) && c.svgs === 1, 'default name فيّاضة (she is the default), button label names it, one drawing', c);
  const box = await ev(() => { const a = document.querySelector('.pet-art').getBoundingClientRect(), k = document.querySelector('.pet').getBoundingClientRect(); return { w: a.width, h: a.height, cw: k.width, ch: k.height }; });
  ok(Math.round(box.w) === 112 && Math.round(box.h) === 112 && box.ch < 170, 'cartoon look (the default since 1.19.0): the drawing is 112 px and the card stays short', box);
  ok(/\blp\b/.test(c.art) && /\bpt-c-camel\b/.test(c.art), 'first run: the drawing is the cartoon camel (classes lp and pt-c-camel)', c.art);
  ok((await wide()) <= 0, 'no horizontal scroll with the card');
  ok(await ev(() => document.querySelector('.pet-art svg').getAttribute('aria-hidden') === 'true' && !!document.querySelector('.pet-say[aria-live="polite"]')), 'drawing is hidden from screen readers and the line is a polite live region');

  // ---------- 2. the twelve moods, with money moved to the middle of each band (pay 7650 over 30 days, 23 days left: 1% of the daily pay is 58.65) ----------
  const F12 = { 1: 5865, 2: 4100, 3: 3050, 4: 2230, 5: 1585, 6: 1055, 7: 700, 8: 470, 9: 176, 10: -150, 11: -700, 12: -1500 };
  await cfg({ on: 1, name: 'وفرة', three: 0 });
  for (let n = 1; n <= 12; n++) {
    const r = await setFree(F12[n]); c = await card();
    const core = await ev(a => PET.mood({ free: a.free, left: a.left, inc: a.inc, days: a.days }).n, r);
    ok(c && c.n === n && core === n, 'mood ' + n + ' at ' + F12[n] + ': the card agrees with pet-core', { c: c && c.n, core });
    ok(!c.chip && hasArt(c.art, n), 'mood ' + n + ': the drawing matches and there is no state-name chip', c);
    ok(c.bars === 12 && c.on.length === 1 && c.on[0] === n, 'mood ' + n + ': 12 bars, bar ' + n + ' is lit', c);
    const lines = await ev(n => [0, 1, 2, 3].map(k => PET.line(n, k, 'f')), n);
    ok(lines.includes(c.say), 'mood ' + n + ': the line is one of its own', c.say);
    const want = n < 10 ? 'المسموح اليوم ' + (await ev(a => fm(a[0] / a[1]), [F12[n], 23])) + ' ريال' : 'ينقصك ' + (await ev(v => fm(v), -F12[n])) + ' ريال للالتزامات';
    ok(c.al === want, 'mood ' + n + ': money line "' + c.al + '"', want);
    ok(!/NaN|undefined|Infinity|null/.test(c.txt), 'mood ' + n + ': no NaN/undefined in the card');
    await page.waitForTimeout(650);
    await page.locator('.pet').screenshot({ path: path.join(H.SHOTS, 'pet-state-' + n + '.png') });
  }
  // the edges (80, 60, 45, 32, 22, 15, 10 and 6 percent are 4692, 3519, 2639.25, 1876.8, 1290.3, 879.75, 586.5 and 351.9; debt 4% = 306 and 15% = 1147.5)
  for (const [F, n] of [[4693, 1], [4691, 2], [3520, 2], [3518, 3], [2640, 3], [2638, 4], [1878, 4], [1876, 5], [1292, 5], [1289, 6], [881, 6], [879, 7], [588, 7], [585, 8], [353, 8], [351, 9], [0, 9], [-0.01, 10], [-305, 10], [-307, 11], [-1147, 11], [-1148, 12]]) {
    await setFree(F); c = await card();
    ok(c.n === n, 'edge: free ' + F + ' gives mood ' + n, c.n);
  }
  // the same money is a different mood on another pay: double the pay, and 2640 is no longer comfortable
  await setFree(2640);
  const dbl = await ev(() => { const k0 = S.m[M].sal, c0 = S.m[M].cr, k = k0 != null ? k0 : salDef(M); S.m[M].sal = k * 2; S.m[M].cr = (c0 || 0) - k; render(); const n = +document.querySelector('.pet').dataset.n; S.m[M].sal = k0; S.m[M].cr = c0; render(); return n; });
  ok(dbl === 5, 'the percent is of her pay: the same 2640 free on a double pay (15300) is 22.5% of a day, mood 5 (was 3)', dbl);

  // ---------- 3. three moods ----------
  await cfg({ on: 1, name: 'وفرة', three: 1 });
  const T = [[5865, 3, 1, 'مبسوطة'], [2230, 3, 1, 'مبسوطة'], [1055, 3, 1, 'مبسوطة'], [700, 9, 2, 'على الحديدة'], [176, 9, 2, 'على الحديدة'], [-150, 11, 3, 'مديونة'], [-1500, 11, 3, 'مديونة']];
  for (const [F, art, idx, nm] of T) {
    await setFree(F); c = await card();
    ok(!c.chip && hasArt(c.art, art) && c.bars === 3 && c.on[0] === idx && c.on.length === 1, '3 moods: free ' + F + ' -> ' + nm + ' (art ' + art + ', bar ' + idx + ' of 3)', c);
  }
  await setFree(176); await page.waitForTimeout(650);
  await page.locator('.pet').screenshot({ path: path.join(H.SHOTS, 'pet-three-line.png') });

  // ---------- 4. tap ----------
  await cfg({ on: 1, name: 'وفرة', three: 0 }); await setFree(3050); await page.waitForTimeout(600);
  const before = await card();
  await ev(() => { window.__haptics = []; window.__petEl = document.querySelector('.pet'); });
  await page.click('.pet-art'); await page.waitForTimeout(60);
  c = await card();
  const after = await ev(() => ({ same: window.__petEl === document.querySelector('.pet'), h: window.__haptics, cls: document.querySelector('.pet-art svg').getAttribute('class'), anim: getComputedStyle(document.querySelector('.pet-art svg')).animationName }));
  ok(c.say !== before.say && (await ev(() => [0, 1, 2, 3].map(k => PET.line(3, k, 'f')))).includes(c.say), 'tap: a new line from the same mood', [before.say, c.say]);
  ok(after.same, 'tap: the page is not redrawn (the card element stays)');
  ok(after.h.length === 1 && after.h[0] === 0, 'tap: one light tick', after.h);
  ok(/pt-poke/.test(after.cls) && after.anim === 'pt-poke', 'tap: the (cartoon) squash animation runs', after);
  const seen = new Set([before.say, c.say]); for (let i = 0; i < 8; i++) { await page.click('.pet-art'); seen.add((await card()).say); }
  ok(seen.size === 4, 'tap: the four lines of a mood take turns', [...seen]);
  await page.focus('.pet-art'); const k1 = (await card()).say; await page.keyboard.press('Enter'); await page.waitForTimeout(30); const k2 = (await card()).say;
  ok(k1 !== k2, 'tap: Enter on the focused button works too');
  await ev(() => { D.mo = 0; render(); }); await page.waitForTimeout(100);
  await ev(() => { window.__haptics = []; }); const s0 = (await card()).say; await page.click('.pet-art'); await page.waitForTimeout(40);
  const nomo = await ev(() => ({ nomo: document.body.classList.contains('nomo'), anim: getComputedStyle(document.querySelector('.pet-art svg')).animationName, inner: getComputedStyle(document.querySelector('.pet-art svg g')).animationName }));
  ok(nomo.nomo && nomo.anim === 'none' && nomo.inner === 'none', 'Motion off: the drawing stands still, also when tapped', nomo);
  ok((await card()).say !== s0, 'Motion off: the tap still changes the line');
  await ev(() => { D.mo = 1; render(); });
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(80);
  const rm = await ev(() => getComputedStyle(document.querySelector('.pet-art svg g')).animationName);
  ok(rm === 'none', 'reduced-motion phone setting: the drawing stands still', rm);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // ---------- 5. settings ----------
  await cfg(undefined); await goTab('g', '#pton'); await page.waitForSelector('#pton');
  const sd = await ev(() => ({ on: $('pton').getAttribute('aria-checked'), name: $('ptn').value, mode: $('ptmode').value, rows: document.querySelectorAll('#ptb .ln').length, h: !!document.querySelector('.pet-hico svg'), lab: document.querySelector('label[for=ptn]').textContent, line: !!$('ptline') }));
  ok(sd.on === 'true' && sd.name === 'فيّاضة' && sd.mode === '12' && sd.rows === 12 && sd.h && sd.lab === 'اسمها' && !sd.line, 'settings: defaults are on, فيّاضة, 12 moods, a 12-row table, and no poverty-line box any more', sd);
  ok((await wide()) <= 0 && !/NaN|undefined/.test(await ev(() => document.body.innerText)), 'settings: no horizontal scroll, no NaN/undefined');
  const tb = () => ev(() => [...document.querySelectorAll('#ptb .ln')].map(e => e.textContent.replace(/\s+/g, ' ')));
  let bt = await tb();
  ok(bt[0].includes('80%') && bt[0].includes('204') && bt[1].includes('60%') && bt[1].includes('153') && bt[1].includes('204') && bt[8].includes('6%') && bt[8].includes('15') && bt[9].includes('4%') && bt[9].includes('306') && bt[10].includes('15%') && bt[10].includes('1,148') && bt[11].includes('15%') && bt[11].includes('1,148'), 'settings: the table is in percent of the daily pay, with the money for her pay (7650 over 30 days)', bt);
  ok(['ملكة', 'طايرة', 'مبسوطة', 'رايقة', 'ماشي', 'حاسبة', 'قلقانة', 'مضيّقة', 'على', 'عليها', 'مديونة', 'غرقانة'].every((w, i) => bt[i] && bt[i].startsWith(w)), 'settings: the twelve names in order', bt.map(t => t.slice(0, 14)));
  await page.fill('#ptn', 'نوره'); await page.locator('#ptn').blur();
  ok(await ev(() => D.pet.name === 'نوره'), 'settings: the name is kept');
  await page.fill('#ptn', '  '); await page.locator('#ptn').blur();
  ok(await ev(() => $('ptn').value === 'فيّاضة' && D.pet.name === 'فيّاضة'), 'settings: an empty name goes back to فيّاضة');
  await page.fill('#ptn', 'اسم طويل جدا جدا جدا جدا'); await page.locator('#ptn').blur();
  ok(await ev(() => D.pet.name.length === 14), 'settings: the name stops at 14 letters', await ev(() => D.pet.name));
  await page.fill('#ptn', '<img src=x onerror=alert(1)>'); await page.locator('#ptn').blur();
  ok(await ev(() => D.pet.line === undefined), 'settings: the old poverty-line value is not kept any more');
  // the table follows her pay
  await ev(() => { window.__sal = S.m[M].sal; S.m[M].sal = (S.m[M].sal != null ? S.m[M].sal : salDef(M)) * 2; save(); });
  await goTab('m'); await goTab('g', '#ptb'); bt = await tb();
  ok(bt[0].includes('408') && bt[10].includes('2,295'), 'settings: the table follows her pay (double pay, double money)', bt);
  await ev(() => { S.m[M].sal = window.__sal; save(); });
  await goTab('m'); await goTab('g', '#ptb');
  await page.selectOption('#ptmode', '3'); await page.waitForTimeout(40);
  ok(await ev(() => D.pet.three === 1 && document.querySelectorAll('#ptb .ln').length === 3), 'settings: 3 moods saves and shows the 3-row table');
  const b3 = await tb();
  ok(b3[0].includes('15%') && b3[1].includes('15%') && /مديونة/.test(b3[2]), 'settings: the 3-mood table has the 15% cut', b3);
  ok(await ev(() => document.querySelector('#ptmode option[value="3"]').textContent === '3 حالات: مبسوطة، على الحديدة، مديونة'), 'settings: the 3-mood option names its three states');
  await page.selectOption('#ptmode', '12');
  await page.screenshot({ path: path.join(H.SHOTS, 'pet-settings.png') });
  // the name with markup is safe on the Month page
  await goTab('m'); await page.waitForTimeout(150);
  const inj = await ev(() => ({ imgs: document.querySelectorAll('.pet img').length, nm: document.querySelector('.pet-nm').textContent, lab: document.querySelector('.pet-art').getAttribute('aria-label') }));
  ok(inj.imgs === 0 && inj.nm.startsWith('<img') && inj.lab.includes('&lt;') === false && !errs.some(e => /dialog/.test(e)), 'a name with markup stays text (no image element, no alert)', inj);
  await goTab('g', '#ptn'); await page.fill('#ptn', 'نوره'); await page.locator('#ptn').blur(); await goTab('m');
  c = await card(); ok(c.name === 'نوره' && c.label.includes('نوره'), 'the Month page uses the new name', c);
  // switch off and on
  await goTab('g', '#pton'); await page.click('#pton'); await page.waitForTimeout(250);
  ok(await ev(() => D.pet.on === 0 && $('pton').getAttribute('aria-checked') === 'false'), 'settings: the switch turns the camel off');
  await goTab('m'); ok(!(await card()), 'off: no camel card on the Month page');
  await goTab('g', '#pton'); await page.click('#pton'); await page.waitForTimeout(250); await goTab('m');
  ok(!!(await card()) && await ev(() => D.pet.on === 1), 'on again: the card is back');
  // it survives closing the app
  await boot(); c = await card();
  ok(c && c.name === 'نوره', 'after reopening the app the choices are still there', c);

  // ---------- 6. hide numbers (Ink) ----------
  await setFree(3050); await ev(() => { D.hide = true; render(); });
  c = await card();
  ok(c.al === 'المسموح اليوم •••• ريال' && !/[0-9٠-٩]/.test(c.txt), 'Ink mode: no digits anywhere in the card', c.txt);
  await setFree(-200); c = await card();
  ok(c.al === 'ينقصك •••• ريال للالتزامات' && !/[0-9٠-٩]/.test(c.txt), 'Ink mode, short: no digits either', c.al);
  await goTab('g', '#ptb'); const hid = await ev(() => document.getElementById('ptb').textContent); await goTab('m');
  ok(!/204|153|306|1,148/.test(hid) && hid.includes('••••') && hid.includes('80%'), 'Ink mode: the table keeps the percents and hides the money', hid);
  await ev(() => { D.hide = false; render(); });

  // ---------- 7. where it does not show ----------
  await setFree(3050);
  await ev(() => go('m', 5)); await page.waitForTimeout(150); ok(!(await card()), 'a closed month has no camel');
  await ev(() => go('m', 12)); await page.waitForTimeout(150); ok(!(await card()), 'the next pay period has no camel (it is not "today" yet)');
  await ev(() => go('m', 11)); await page.waitForTimeout(150); ok(!!(await card()), 'back on the current period it is there');
  for (const v of ['s', 'o', 'p', 'e', 'f']) { await goTab(v); ok(!(await card()), 'tab ' + v + ': no camel card'); }
  await goTab('m');

  // ---------- 8. it can never break the page ----------
  const base = await ev(() => document.querySelectorAll('#app .card').length);
  for (const bad of ['junk', 5, null, [], { on: 'x', name: 123, line: 'abc', three: 'y' }, { on: 0 }, { line: 1e9, name: { a: 1 } }]) {
    const r = await ev(b => { try { D.pet = b; render(); const c = document.querySelector('.pet'); return { ok: true, cards: document.querySelectorAll('#app .card').length, n: c && c.dataset.n, nm: c && c.querySelector('.pet-nm').textContent }; } catch (e) { return { ok: false, e: String(e) }; } }, bad);
    const off = bad && bad.on === 0;
    ok(r.ok && (off ? r.cards === base - 1 : r.cards === base), 'damaged choices ' + JSON.stringify(bad) + ' do not break the page', r);
  }
  await ev(() => { D.pet = { on: 1, name: 'وفرة', line: 50, three: 0 }; });
  const thr = await ev(() => { const k0 = PET.paint, k1 = PET.svg, k2 = PET.pix; PET.paint = PET.svg = PET.pix = () => { throw new Error('boom'); }; try { render(); return { cards: document.querySelectorAll('#app .card').length, has: !!document.querySelector('.pet') }; } finally { PET.paint = k0; PET.svg = k1; PET.pix = k2; render(); } });
  ok(thr.cards === base - 1 && !thr.has, 'if drawing fails (the look painter or the base drawings) the card is simply left out and the page is fine', thr);
  const thr2 = await ev(() => { const keep = PET.mood; PET.mood = () => null; try { render(); return !!document.querySelector('.pet'); } finally { PET.mood = keep; render(); } });
  ok(thr2 === false, 'if the mood cannot be worked out the card is left out');

  // ---------- 9. dark mode and contrast ----------
  const contrast = () => ev(() => {
    const parse = s => { const m = s.match(/rgba?\(([^)]+)\)/); const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const eff = el => { const stack = []; for (let e = el; e; e = e.parentElement) { stack.push(parse(getComputedStyle(e).backgroundColor)); } let base = { r: 255, g: 255, b: 255 };
      const cs = getComputedStyle(document.documentElement).colorScheme; if (/dark/.test(cs)) base = { r: 18, g: 12, b: 34 };
      for (let i = stack.length - 1; i >= 0; i--) { const s = stack[i]; base = { r: s.r * s.a + base.r * (1 - s.a), g: s.g * s.a + base.g * (1 - s.a), b: s.b * s.a + base.b * (1 - s.a) }; } return base; };
    const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
    const cr = (fg, bg) => { const a = lum(fg), b = lum(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
    const out = {}; for (const [k, sel] of [['say', '.pet-say'], ['al', '.pet-al'], ['nm', '.pet-nm']]) { const el = document.querySelector(sel); out[k] = +cr(parse(getComputedStyle(el).color), eff(el)).toFixed(2); } return out; });
  await setFree(3050); await page.waitForTimeout(700);
  const lightC = await contrast(); ok(Object.values(lightC).every(v => v >= 4.5), 'light theme: text contrast is 4.5 or more everywhere', lightC);
  await ev(() => document.documentElement.setAttribute('data-theme', 'dark')); await page.waitForTimeout(300);
  const isDarkNow = await ev(() => getComputedStyle(document.querySelector('.card')).backgroundColor);
  ok(isDarkNow !== 'rgb(255, 255, 255)', 'the page really is in the dark theme for this check', isDarkNow);
  const darkC = await contrast(); ok(Object.values(darkC).every(v => v >= 4.5), 'dark theme: text contrast is 4.5 or more everywhere', darkC);
  await page.screenshot({ path: path.join(H.SHOTS, 'pet-dark-month.png') });
  await ev(() => document.documentElement.setAttribute('data-theme', 'light'));

  // ---------- 9b. her gender: the companion speaks as she (or he) does ----------
  await cfg({ on: 1, name: 'وفرة', three: 0 });
  await ev(() => { D.gen = 'm'; save(); render(); });
  for (const [F, n] of [[3050, 3], [1585, 5], [-700, 11], [-1500, 12], [5865, 1], [470, 8]]) {
    await setFree(F); c = await card();
    const mname = await ev(n => PET.name(n, false, 'm'), n), mlines = await ev(n => [0, 1, 2, 3].map(k => PET.line(n, k, 'm')), n);
    ok(c.n === n && !c.chip && mlines.includes(c.say), 'male: state ' + n + ' speaks in the masculine (' + mname + ')', c);
  }
  ok(await ev(() => document.querySelector('.pet-art').getAttribute('aria-label') === 'الضغط على فيّاض ليسولف'), 'male: the button label is masculine');
  await goTab('g', '#pton'); await page.waitForSelector('#pton');
  const gm = await ev(() => ({ h: document.querySelector('.pet-hico').parentElement.textContent, sw: $('ptl').textContent, nm: document.querySelector('label[for=ptn]').textContent, sum: document.querySelector('.pet-bands summary').textContent, rows: [...document.querySelectorAll('#ptb .ln span')].map(e => e.textContent), opt: document.querySelector('#ptmode option[value="3"]').textContent }));
  ok(gm.h === 'الرفيق الصغير' && gm.sw === 'إظهار الرفيق' && gm.nm === 'اسمه' && gm.sum === 'كيف يتحدد مزاجه؟', 'male: the settings wording is masculine', gm);
  ok(gm.rows[0] === 'ملك الوفرة' && gm.rows[2] === 'مبسوط' && gm.rows[11] === 'غرقان' && gm.opt === '3 حالات: مبسوط، على الحديدة، مديون', 'male: the table and the 3-mood option use masculine names', gm);
  await page.click('#ptpick summary'); await page.waitForTimeout(120);
  const pv = await ev(() => document.querySelector('.pet-prev p').textContent);
  ok(/فيّاض/.test(pv) && !/ملك الوفرة|غرقان|من .* إلى/.test(pv) && !/اضغط عليه/.test(pv), 'male: the preview shows his name and a line, no state names and no explanation (the extra texts are gone)', pv);
  const q0 = await ev(() => document.getElementById('ptpvq').textContent), ml3 = await ev(() => [0, 1, 2, 3].map(k => PET.line(3, k, 'm')));
  ok(ml3.includes(q0) && await ev(() => !document.querySelector('.pet-prev .pet-tr')), 'male: the preview line is one of his lines for the first mood, and the camel has no persona text', q0);
  await page.click('#ptpv'); await page.waitForTimeout(40);
  const q1 = await ev(() => document.getElementById('ptpvq').textContent), ml4 = await ev(() => [0, 1, 2, 3].map(k => PET.line(4, k, 'm')));
  ok(ml4.includes(q1), 'male: a tap on the preview moves to the next mood and says one of its lines', q1);
  await page.click('#ptpick summary'); await goTab('m');
  for (const gv of ['f', null, 'x', 5, 'M', undefined]) {
    await ev(g => { if (g === undefined) delete D.gen; else D.gen = g; save(); render(); }, gv);
    await setFree(3050); c = await card();
    ok(!c.chip && c.n === 3 && c.label === 'الضغط على فيّاضة ليسولف', 'gender ' + String(gv) + ' is read as feminine, the default', c);
  }
  await ev(() => { delete D.gen; save(); render(); });

  // ---------- 9c. v1.10.0: the default name is the app's name in her gender (فيّاضة / فيّاض); a name she typed is left alone ----------
  const pname = () => ev(() => document.querySelector('.pet-nm').textContent);
  await cfg({ on: 1, name: 'وفرة', three: 0 });   // saved by 1.9.0 or earlier: that was the default then
  ok(await pname() === 'فيّاضة' && await ev(() => D.pet.name === 'وفرة'), 'an old saved default (وفرة) shows as the new default, and the saved value is not rewritten', await pname());
  await ev(() => { D.gen = 'm'; save(); render(); });
  ok(await pname() === 'فيّاض', 'the same saved name shows as فيّاض when he is chosen', await pname());
  await cfg({ on: 1, name: 'فيّاضة', three: 0 });
  ok(await pname() === 'فيّاض', 'a saved default name follows a change of gender (he)', await pname());
  await cfg({ on: 1, name: 'لؤلؤة', three: 0 });
  ok(await pname() === 'لؤلؤة', 'a name she typed stays as typed (he is chosen)', await pname());
  await ev(() => { delete D.gen; save(); render(); });
  ok(await pname() === 'لؤلؤة', 'a name she typed stays as typed (she is chosen)', await pname());
  await goTab('g', '#ptn'); await page.waitForSelector('#ptn');
  ok(await ev(() => $('ptn').value === 'لؤلؤة'), 'settings: the box shows the typed name');
  await ev(() => { const i = $('ptn'); i.value = ''; i.dispatchEvent(new Event('change', { bubbles: true })); });
  ok(await ev(() => $('ptn').value === 'فيّاضة' && D.pet.name === 'فيّاضة'), 'settings: clearing the box brings back فيّاضة');
  await goTab('m'); await cfg({ on: 1, name: 'وفرة', three: 0 });

  // ---------- 9d. v1.11.0 + v1.12.0: ten new animals, eight looks, a name and a voice of their own, and no state-name text ----------
  const NEW = ['wolf', 'hedgehog', 'jerboa', 'dhab', 'turtle', 'falcon', 'hoopoe', 'ostrich', 'horse', 'ibex'];
  const LOOKS8 = [['p', 'بكسل'], ['d', 'حرير'], ['g', 'فصوص'], ['s', 'ملصق'], ['t', 'تطريز'], ['w', 'سدو'], ['m', 'فسيفساء'], ['n', 'وهج']];
  const DESC8 = { p: 'مثل ألعاب زمان', d: 'ناعم ومجسّم', g: 'أحجار صغيرة لامعة', s: 'ملصق بحواف بيضاء', t: 'غرز تطريز على قماش', w: 'خيوط سدو منسوجة', m: 'بلاط فسيفساء صغير', n: 'وهج مضيء بالليل' };
  const HICO = { p: 'p', d: 'd', g: 'g', s: 's', t: 't', w: 'w', m: 'm', n: 'd' };   // the little icon in the settings: the glow is far too fine for 32 px, so it shows the plain soft drawing
  // which look a drawing is in, from the class of its root
  const kindOf = c => /\blp\b/.test(c) ? 'l' : /\bprf-t\b/.test(c) ? 't' : /\bprf-w\b/.test(c) ? 'w' : /\bprf-m\b/.test(c) ? 'm' : /\bprf-n\b/.test(c) ? 'n' : /\bsk\b/.test(c) ? 's' : /\bgm\b/.test(c) ? 'g' : /\bpx\b/.test(c) ? 'p' : 'd';
  const PN = { wolf: ['ذيبة', 'ذياب'], hedgehog: ['شوكية', 'شوكي'], jerboa: ['نطّوطة', 'نطّوط'], dhab: ['صابرة', 'صابر'], turtle: ['رويدة', 'رويد'], falcon: ['شاهينة', 'شاهين'], hoopoe: ['يقين', 'يقين'], ostrich: ['نعيمة', 'نعيم'], horse: ['أصيلة', 'أصيل'], ibex: ['شامخة', 'شامخ'] };
  const pcard = () => ev(() => { const k = document.querySelector('.pet'); if (!k) return null; return { n: +k.dataset.n, ch: k.dataset.ch, kls: k.className, name: k.querySelector('.pet-nm').textContent, say: k.querySelector('.pet-say').textContent, root: k.querySelector('svg').getAttribute('class') || '', chip: !!k.querySelector('.pet-chip'), svgs: k.querySelectorAll('svg').length, label: k.querySelector('.pet-art').getAttribute('aria-label'), kids: k.querySelectorAll('svg *').length, hid: k.querySelector('svg').getAttribute('aria-hidden') === 'true' && !k.querySelector('svg').hasAttribute('focusable') || k.querySelector('svg').getAttribute('focusable') === 'false' }; });
  const vl = (id, n, g) => ev(a => [0, 1, 2].map(i => PET.vline(a.id, a.n, i, a.g)), { id, n, g });
  await ev(() => { delete D.gen; save(); });
  await cfg({ on: 1, name: 'وفرة', three: 0 }); await setFree(3050);
  ok(await ev(() => document.querySelectorAll('.pet-chip').length === 0 && !document.querySelector('.pet-hd .pet-chip')), 'no state-name chip anywhere on the Month page');
  ok(await ev(() => document.querySelectorAll('.pet-hd').length === 1 && document.querySelector('.pet-hd').children.length === 1), 'the card head holds only the name');
  // the picker: twenty-three tiles, the ten new ones with their own names
  await goTab('g', '#ptpick'); await page.waitForSelector('#ptpick'); await page.click('#ptpick summary'); await page.waitForTimeout(200);
  const tiles = await ev(() => [...document.querySelectorAll('#ptgrid .pet-tile')].map(b => ({ ch: b.dataset.ch, name: b.querySelector('b').textContent, sub: b.querySelector('i').textContent, svgs: b.querySelectorAll('svg').length, aria: b.getAttribute('aria-label') })));
  ok(tiles.length === 23 && tiles.every(t => t.svgs === 1), 'picker: 23 tiles, one drawing each', tiles.length);
  ok(NEW.every(id => tiles.some(t => t.ch === id)), 'picker: all ten new animals are there', tiles.map(t => t.ch));
  ok(NEW.every(id => tiles.find(t => t.ch === id).name === PN[id][0] && tiles.find(t => t.ch === id).aria.startsWith(PN[id][0] + '،')), 'picker: each new animal shows its own name (feminine by default), and its label says both names', tiles.filter(t => NEW.includes(t.ch)).map(t => t.name));
  ok(tiles.filter(t => !NEW.includes(t.ch)).every(t => !NEW.some(id => t.name === PN[id][0])), 'picker: the other characters keep their ordinary names');
  await page.click('#ptpick [data-cat="animal"]'); await page.waitForTimeout(80);
  const animals = await ev(() => [...document.querySelectorAll('#ptgrid .pet-tile')].map(b => b.dataset.ch));
  ok(NEW.every(id => animals.includes(id)) && animals.length >= 16, 'picker: the animals tab lists the ten new ones next to the old ones', animals);
  await page.click('#ptpick [data-cat="all"]'); await page.waitForTimeout(80);
  // choose the wolf
  await page.click('#ptgrid [data-ch="wolf"]'); await page.waitForTimeout(120);
  const q = () => ev(() => ({ ch: D.pet.ch, st: D.pet.st, saved: D.pet.name, nm: document.getElementById('ptpvn').textContent, tr: (document.getElementById('ptpvt') || {}).textContent, q: document.getElementById('ptpvq').textContent, cur: document.getElementById('ptcur').textContent, pressed: document.querySelector('#ptgrid .pet-tile[aria-pressed="true"]').dataset.ch }));
  let pw = await q();
  ok(pw.ch === 'wolf' && pw.nm === 'ذيبة' && pw.tr === 'حارسة القطيع، وفيّة ويقظة' && pw.pressed === 'wolf' && pw.st === 'l', 'picker: the wolf is chosen and the preview shows her name and character; the stored look stays the cartoon', pw);
  ok(kindOf(await ev(() => document.querySelector('#ptpv svg').getAttribute('class') || '')) === 'p', 'picker: the wolf has no cartoon drawing yet, so the preview shows her in pixels');
  const pv0 = await ev(() => petPv || 3);
  ok((await vl('wolf', pv0, 'f')).includes(pw.q), 'picker: the preview quote is one of the wolf\'s own lines for the mood it shows (' + pv0 + ')', pw.q);
  await page.click('#ptpv'); await page.waitForTimeout(40);
  pw = await q(); const pv1 = await ev(() => petPv);
  ok(pv1 === pv0 % 12 + 1 && (await vl('wolf', pv1, 'f')).includes(pw.q), 'picker: a tap on the preview moves on to the next mood (' + pv0 + ' -> ' + pv1 + ') and the wolf says one of its lines', pw.q);
  ok(await ev(() => !/[\u0600-\u06FF]+ ← |من .+ إلى/.test(document.querySelector('.pet-prev p').textContent)), 'picker: no mood name and no "from ... to ..." explanation next to the preview');
  // the eight looks
  const looks = await ev(() => [...document.querySelectorAll('.pet-looks .pet-lk')].map(b => [b.dataset.st, b.querySelector('b').textContent, b.getAttribute('aria-checked'), b.getAttribute('role'), b.querySelectorAll('svg').length, b.type]));
  ok(JSON.stringify(looks.map(l => l[0])) === JSON.stringify(LOOKS8.map(l => l[0])) && looks.map(l => l[1]).join('|') === LOOKS8.map(l => l[1]).join('|') && looks[0][2] === 'true' && looks.slice(1).every(l => l[2] === 'false') && looks.every(l => l[3] === 'radio' && l[4] === 1 && l[5] === 'button'), 'picker, for the wolf (no cartoon yet): eight looks (pixels, silk, gems, sticker, stitch, Sadu weave, mosaic, glow), pixels is on, one drawing each', looks);
  ok(await ev(() => { const g = document.querySelector('.pet-looks'); return g.getAttribute('role') === 'radiogroup' && !!document.getElementById(g.getAttribute('aria-labelledby')) && document.getElementById(g.getAttribute('aria-labelledby')).textContent === 'الشكل'; }), 'picker: the looks are a radio group with a visible label');
  const ownArt = await ev(() => [...document.querySelectorAll('.pet-looks .pet-lk')].map(b => [b.dataset.st, b.querySelector('svg').getAttribute('class') || '']));
  ok(ownArt.every(([st, c]) => kindOf(c) === st), 'picker: each look button shows a drawing in its own look', ownArt);
  ok((await ev(() => document.getElementById('ptlkd').textContent)) === 'بكسل: ' + DESC8.p, 'picker: the line under the looks names the look that is on and says what it is like');
  const rootOf = () => ev(() => ({ prev: (document.querySelector('#ptpv svg').getAttribute('class') || ''), tile: (document.querySelector('#ptgrid .pet-tile[data-ch="wolf"] svg').getAttribute('class') || ''), hico: (document.querySelector('.pet-hico svg') || { getAttribute: () => '' }).getAttribute('class') || '', st: D.pet.st, desc: document.getElementById('ptlkd').textContent, focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.st : '', pressed: [...document.querySelectorAll('.pet-looks .pet-lk')].filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.dataset.st) }));
  for (const st of ['n', 'm', 'w', 't', 's', 'g', 'd', 'p']) {
    await page.click('.pet-looks [data-st="' + st + '"]'); await page.waitForTimeout(120);
    const r = await rootOf();
    ok(r.st === st && r.pressed.length === 1 && r.pressed[0] === st && kindOf(r.prev) === st && kindOf(r.tile) === st && kindOf(r.hico) === HICO[st], 'picker: look ' + st + ' is saved and the preview, the 23 tiles and the header icon all draw in it', r);
    ok(r.desc === LOOKS8.find(l => l[0] === st)[1] + ': ' + DESC8[st] && r.focus === st, 'picker: look ' + st + ': the line under the looks follows, and the focus stays on the look she chose', r);
    ok(await ev(() => { const ids = [...document.querySelectorAll('[id]')].map(e => e.id); return ids.length === new Set(ids).size; }), 'picker, look ' + st + ': no id is used twice on the page (card, preview, 23 tiles, 8 look buttons and the header icon all draw at once)');
    ok(await ev(() => [...document.querySelectorAll('#ptpick svg, .pet svg, .pet-hico svg')].every(v => v.getAttribute('aria-hidden') === 'true')), 'picker, look ' + st + ': every drawing is hidden from screen readers (the buttons carry the names)');
    ok(await ev(() => document.querySelectorAll('#ptgrid .pet-tile svg').length === 23 && [...document.querySelectorAll('#ptgrid .pet-tile svg')].every(v => (v.getBoundingClientRect().width > 30 && v.getBoundingClientRect().height > 30))), 'picker, look ' + st + ': all 23 tiles have a drawing you can see (wider than 30 px)');
    await page.waitForTimeout(250); await page.locator('#ptpick').screenshot({ path: path.join(H.SHOTS, 'pet-picker-wolf-' + st + '.png') });
  }
  ok((await wide()) <= 0, 'picker: no horizontal scroll with 23 tiles, the longer preview and eight look buttons');
  const segOf = () => ev(() => { const s = document.querySelector('.pet-looks').getBoundingClientRect(), p = document.querySelector('#ptpick').getBoundingClientRect(), bs = [...document.querySelectorAll('.pet-lk')].map(b => b.getBoundingClientRect()); return { s: Math.round(s.width), p: Math.round(p.width), l: Math.round(s.left - p.left), r: Math.round(p.right - s.right), n: bs.length, minW: Math.round(Math.min(...bs.map(b => b.width))), minH: Math.round(Math.min(...bs.map(b => b.height))), out: bs.filter(b => b.left < s.left - 1 || b.right > s.right + 1).length, vw: window.innerWidth }; });
  let segw = await segOf();
  ok(segw.s <= segw.p && segw.l >= 0 && segw.r >= 0 && segw.out === 0 && segw.n === 8, 'picker: the eight look buttons stay inside the card', segw);
  ok(segw.minW >= 44 && segw.minH >= 44, 'picker: every look button is a finger-sized target (44 px or more each way)', segw);
  // the same on the narrowest phone
  const vp0 = page.viewportSize(); await page.setViewportSize({ width: 320, height: 760 }); await page.waitForTimeout(350);
  segw = await segOf(); ok(segw.vw === 320 && segw.s <= segw.p && segw.l >= 0 && segw.r >= 0 && segw.out === 0 && segw.n === 8 && segw.minW >= 44 && segw.minH >= 44 && (await wide()) <= 0, 'picker at 320 px: eight look buttons inside the card, 44 px targets, no horizontal scroll', segw);
  await page.locator('#ptpick').screenshot({ path: path.join(H.SHOTS, 'pet-picker-320.png') });
  for (const st of ['t', 'n']) { await page.click('.pet-looks [data-st="' + st + '"]'); await page.waitForTimeout(120); ok((await wide()) <= 0 && (await segOf()).out === 0, 'picker at 320 px, look ' + st + ': still no horizontal scroll'); await page.locator('#ptpick').screenshot({ path: path.join(H.SHOTS, 'pet-picker-320-' + st + '.png') }); }
  await page.click('.pet-looks [data-st="p"]'); await page.setViewportSize(vp0); await page.waitForTimeout(300);
  // a tap on the big preview changes its mood, and the eight little looks follow it
  const mood0 = await ev(() => petPv), art0 = await ev(() => document.querySelector('.pet-lk[data-st="t"] svg').outerHTML.length);
  await page.click('#ptpv'); await page.waitForTimeout(60);
  const mood1 = await ev(() => petPv), art1 = await ev(() => [...document.querySelectorAll('.pet-lk svg')].map(v => v.getAttribute('class') || ''));
  ok(mood1 === mood0 % 12 + 1 && art1.length === 8 && art1.every(c => new RegExp('\\bpt-s' + mood1 + '\\b').test(c)), 'picker: a tap on the preview moves its mood on (' + mood0 + ' -> ' + mood1 + ') and all eight look buttons show the new mood', art1);
  // switching the look redraws 23 tiles and 8 buttons: it has to stay quick, also for the finest looks
  const tms = await ev(() => { const o = {}; for (const st of ['t', 'w', 'm', 'n', 'g', 'p']) { const b = document.querySelector('.pet-looks [data-st="' + st + '"]'), t0 = performance.now(); b.click(); void document.body.offsetHeight; o[st] = Math.round(performance.now() - t0); } return o; });
  ok(Math.max(...Object.values(tms)) < 500, 'picker: switching to any look redraws everything in under half a second (ms: ' + JSON.stringify(tms) + ')', tms);
  console.log('   look switch times in ms (in the page, with layout):', JSON.stringify(tms));
  ok((await ev(() => D.pet.st)) === 'p', 'picker: and she is back on pixels');
  // her own name stays when she changes animal; the app's own names follow the animal and the way of speaking
  await page.click('#ptpick summary');
  await page.fill('#ptn', 'لولو'); await page.locator('#ptn').blur(); await page.click('#ptpick summary'); await page.waitForTimeout(100);
  await page.click('#ptgrid [data-ch="falcon"]'); await page.waitForTimeout(100);
  let pf = await q(); ok(pf.ch === 'falcon' && pf.nm === 'لولو' && pf.saved === 'لولو' && pf.tr === 'حادّة النظر، تحسبها وتصيب الهدف', 'picker: a name she typed stays when she changes animal (the character text still follows the animal)', pf);
  await goTab('m'); let k = await pcard(); ok(k.name === 'لولو' && k.ch === 'falcon' && /لولو/.test(k.label), 'the Month card uses the typed name with the falcon', k);
  // every new animal, every look, every mood: its own name, its own tier of lines, the right drawing, nothing else on the card
  const bad = [], t0 = Date.now();
  for (const id of NEW) {
    for (const st of ['p', 'd', 'g', 's', 't', 'w', 'm', 'n']) {
      await cfg({ on: 1, name: 'وفرة', three: 0, ch: id, st });
      for (const n of (st === 'g' || st === 'p' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [1, 4, 8, 12])) {
        await setFree(F12[n]); k = await pcard(); const own = await vl(id, n, 'f');
        if (!(k && k.n === n && k.ch === id && !k.chip && k.name === PN[id][0] && own.includes(k.say) && k.svgs === 1 && hasArt(k.root, n) && kindOf(k.root) === st && k.kids > 12 && k.hid && /الضغط على/.test(k.label))) bad.push([id, st, n, k && k.name, k && k.say, k && k.root]);
      }
    }
  }
  ok(bad.length === 0, 'ten animals x eight looks x their moods on the Month card: name, line of the right tier, drawing and look all match (' + (Date.now() - t0) + ' ms)', bad.slice(0, 6));
  // motion of the new looks: the glow breathes and its ten stars twinkle, a few mosaic tiles glint, the stitches and the weave shine; "reduce motion" and the app's own Motion switch stop all of it
  const mv = sel => ev(sel => [...document.querySelectorAll(sel)].map(e => getComputedStyle(e).animationName), sel);
  const mvAll = () => ev(() => [...document.querySelectorAll('.pet svg *')].filter(e => getComputedStyle(e).animationName !== 'none').length);
  const WANT = { n: ['.pet .nw-f', 'nw-f', 1], t: ['.pet .gm-h', 'gm-h', 1], w: ['.pet .gm-h', 'gm-h', 1], m: ['.pet .mz-s', 'mz-s', 1] };
  for (const [st, [sel, nm, min]] of Object.entries(WANT)) {
    await cfg({ on: 1, name: 'وفرة', three: 0, ch: 'camel', st }); await setFree(F12[3]); await page.waitForTimeout(60);
    const a = await mv(sel); ok(a.length >= min && a.every(x => x === nm), 'look ' + st + ': ' + nm + ' runs (' + a.length + ' elements)', a);
    if (st === 'n') { const stars = await mv('.pet .nw-s'); ok(stars.length === 10 && stars.every(x => x === 'nw-s'), 'glow: ten stars twinkle', stars); }
    ok(await ev(sel => [...document.querySelectorAll(sel)].every(e => parseFloat(getComputedStyle(e).animationDuration) > 0), sel), 'look ' + st + ': the animation has a duration');
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(60);
    ok((await mvAll()) === 0, 'look ' + st + ': reduced motion stops every animation inside the drawing');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await ev(() => { D.mo = 0; render(); }); await page.waitForTimeout(60);
    ok((await mvAll()) === 0, 'look ' + st + ': the app\'s Motion switch off stops every animation inside the drawing');
    await ev(() => { D.mo = 1; render(); }); await page.waitForTimeout(60);
  }
  // masculine: the names, the characters and the lines
  await ev(() => { D.gen = 'm'; save(); render(); });
  const badM = [];
  for (const id of NEW) {
    await cfg({ on: 1, name: 'وفرة', three: 0, ch: id, st: 'p' });
    for (const n of [1, 3, 5, 7, 9, 11, 12]) { await setFree(F12[n]); k = await pcard(); const own = await vl(id, n, 'm'); if (!(k.name === PN[id][1] && own.includes(k.say) && /الضغط على/.test(k.label))) badM.push([id, n, k.name, k.say]); }
  }
  ok(badM.length === 0, 'masculine: ten animals speak as he does (his name, his lines)', badM.slice(0, 5));
  await goTab('g', '#ptpick summary'); await page.click('#ptpick summary'); await page.waitForTimeout(150);
  const mt = await ev(() => ({ t: [...document.querySelectorAll('#ptgrid .pet-tile')].filter(b => ['wolf', 'hedgehog', 'ibex'].includes(b.dataset.ch)).map(b => b.querySelector('b').textContent), tr: (document.getElementById('ptpvt') || {}).textContent, nm: document.getElementById('ptpvn').textContent }));
  ok(mt.t.join('|') === 'ذياب|شوكي|شامخ' || mt.t.slice().sort().join('|') === ['ذياب', 'شوكي', 'شامخ'].sort().join('|'), 'masculine: the tiles show the masculine names', mt);
  ok(mt.nm === 'شامخ' && mt.tr === 'يتسلّق الجبال، وخطوته ثابتة', 'masculine: the preview shows his name and character', mt);
  await page.click('#ptpick summary'); await ev(() => { delete D.gen; save(); render(); }); await goTab('m');
  // old and damaged saves
  const sv = async o => { await cfg(o); return pcard(); };
  k = await sv({ on: 1, name: 'وفرة', ch: 'wolf', st: 'x' }); ok(k.ch === 'wolf' && /\bpx\b/.test(k.root) && k.name === 'ذيبة', 'an unknown look is read as pixels, and the old default name gives the wolf\'s own', k);
  k = await sv({ on: 1, ch: 'nope', st: 'g', name: 'ذيبة' }); ok(k.ch === 'camel' && /\bgm\b/.test(k.root) && k.name === 'فيّاضة', 'an unknown animal is the camel, in the look she chose, with the camel\'s name', k);
  k = await sv({ on: 1, ch: 'hoopoe', st: 's', name: 'نعيمة' }); ok(k.ch === 'hoopoe' && /\bsk\b/.test(k.root) && k.name === 'يقين', 'a name the app itself gave to another animal is not a typed name', k);
  k = await sv({ on: 1, ch: 'ibex', st: 5, name: '<b>x</b>' }); ok(k.ch === 'ibex' && /\bpx\b/.test(k.root) && k.name === '<b>x</b>' && await ev(() => document.querySelectorAll('.pet b b').length === 0), 'a look that is not a letter is read as pixels; a name with markup stays text', k);
  for (const st of ['t', 'w', 'm', 'n']) { k = await sv({ on: 1, ch: 'camel', st, name: 'وفرة' }); ok(kindOf(k.root) === st && k.ch === 'camel' && k.name === 'فيّاضة', 'a saved look "' + st + '" is read as that look, for the camel too', k); }
  for (const junk of ['T', 'ن', 'tt', '', null, 0, {}, []]) { k = await sv({ on: 1, ch: 'wolf', st: junk, name: 'ذيبة' }); ok(kindOf(k.root) === 'p' && k.ch === 'wolf', 'a look that is not one of ours (' + JSON.stringify(junk) + ') is read as pixels', k); }
  // three moods with a new animal: the three states use the lines of their own tiers
  await ev(() => { delete D.gen; save(); });
  await cfg({ on: 1, name: 'وفرة', three: 1, ch: 'ostrich', st: 'g' });
  for (const [F, art] of [[3050, 3], [176, 9], [-700, 11]]) { await setFree(F); k = await pcard(); ok(k.n === art && (await vl('ostrich', art, 'f')).includes(k.say) && k.name === 'نعيمة', '3 moods, ostrich, gems: free ' + F + ' -> state ' + art + ' and its own lines', k); }
  // contrast of the new text in both themes
  await cfg({ on: 1, name: 'وفرة', three: 0, ch: 'turtle', st: 'p' });
  await goTab('g', '#ptpick summary'); await page.click('#ptpick summary'); await page.waitForTimeout(150);
  const cOf = sels => ev(sels => {
    const parse = s => { const m = s.match(/rgba?\(([^)]+)\)/); const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const eff = el => { const st = []; for (let e = el; e; e = e.parentElement) st.push(parse(getComputedStyle(e).backgroundColor)); let b = { r: 255, g: 255, b: 255 }; if (/dark/.test(getComputedStyle(document.documentElement).colorScheme)) b = { r: 18, g: 12, b: 34 };
      for (let i = st.length - 1; i >= 0; i--) { const s = st[i]; b = { r: s.r * s.a + b.r * (1 - s.a), g: s.g * s.a + b.g * (1 - s.a), b: s.b * s.a + b.b * (1 - s.a) }; } return b; };
    const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
    const cr = (fg, bg) => { const a = lum(fg), b = lum(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
    const out = {}; for (const sel of sels) { const el = document.querySelector(sel); if (!el) { out[sel] = 0; continue; } out[sel] = +cr(parse(getComputedStyle(el).color), eff(el)).toFixed(2); } return out; }, sels);
  const SELS = ['#ptpvn', '#ptpvt', '#ptpvq', '#ptgrid .pet-tile[data-ch="wolf"] b', '#ptgrid .pet-tile[data-ch="wolf"] i', '#ptgrid .pet-tile[data-ch="camel"] b', '#ptgrid .pet-tile[data-ch="camel"] i', '.pet-lk[aria-checked="true"] b', '.pet-lk[aria-checked="false"] b', '#ptlkd', '#ptstl'];
  const lc = await cOf(SELS); ok(Object.values(lc).every(v => v >= 4.5), 'light theme: the preview name, character, quote, tiles, look names and the line under them are readable (4.5 or more)', lc);
  await ev(() => document.documentElement.setAttribute('data-theme', 'dark')); await page.waitForTimeout(250);
  const dc = await cOf(SELS); ok(Object.values(dc).every(v => v >= 4.5), 'dark theme: the same, readable (4.5 or more)', dc);
  await page.screenshot({ path: path.join(H.SHOTS, 'pet-picker-dark.png') });
  await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
  await page.click('#ptpick summary'); await cfg({ on: 1, name: 'وفرة', three: 0 }); await goTab('m');

  // ---------- 9e. v1.19.0: the cartoon look is the new default; what is stored, what is shown ----------
  const LOOP13 = ['camel', 'oryx', 'cat', 'fennec', 'leopard', 'gazelle', 'lavender', 'rose', 'palm', 'cactus', 'kadi', 'basil', 'coffee'];
  const dpet = () => ev(() => D.pet === undefined ? 'none' : JSON.stringify(D.pet));
  const cardWith = async o => { await cfg(o); return pcard(); };
  await goTab('m'); await setFree(F12[3]);
  // a new install (nothing stored for the companion) shows the cartoon camel, and showing it writes nothing
  await ev(() => { delete D.pet; save(); render(); });
  k = await pcard();
  ok(k && kindOf(k.root) === 'l' && /\bpt-c-camel\b/.test(k.root) && k.kids > 12 && k.svgs === 1, 'cartoon: a new install (nothing stored for the companion) shows the cartoon camel', k);
  ok((await dpet()) === 'none', 'cartoon: showing it writes nothing to her data', await dpet());
  // the old default (a stored "pixels" that nobody chose): the cartoon for the 13 characters that have it, pixels for the 10 that do not
  const oldDef = [];
  for (const id of LOOP13.concat(NEW)) {
    const x = await cardWith({ on: 1, name: 'وفرة', three: 0, ch: id, st: 'p' }), want = LOOP13.includes(id) ? 'l' : 'p';
    if (!(x && x.ch === id && kindOf(x.root) === want && x.kids > 12 && x.svgs === 1)) oldDef.push([id, want, x && x.root]);
  }
  ok(oldDef.length === 0, 'cartoon: a stored pixel look that nobody chose shows as the cartoon for the 13 characters that have it and stays pixels for the 10 that do not', oldDef);
  // a look she chose in an older version (anything but the old default) is kept
  const kept = [];
  for (const st of ['d', 'g', 's', 't', 'w', 'm', 'n']) { const x = await cardWith({ on: 1, name: 'وفرة', three: 0, ch: 'camel', st }); if (!(x && kindOf(x.root) === st)) kept.push([st, x && x.root]); }
  ok(kept.length === 0, 'cartoon: a look she chose in an older version (soft, gems, sticker, stitch, weave, mosaic, glow) is kept, the new default does not replace it', kept);
  // pixels that she picked herself (v: 1) stay pixels, also after the page is loaded again; the old default is shown as the cartoon after a reload and is not rewritten
  k = await cardWith({ on: 1, name: 'وفرة', three: 0, ch: 'camel', st: 'p', v: 1 });
  ok(kindOf(k.root) === 'p', 'cartoon: pixels that she picked herself (v: 1) stay pixels', k.root);
  const savedP = await dpet(); await boot(); k = await pcard();
  ok(k && kindOf(k.root) === 'p' && (await dpet()) === savedP, 'cartoon: pixels she picked herself are still pixels after the page is loaded again, and nothing is rewritten', [k && k.root, savedP, await dpet()]);
  await cfg({ on: 1, name: 'وفرة', three: 0, ch: 'camel', st: 'p' }); const savedOld = await dpet(); await boot(); k = await pcard();
  ok(k && kindOf(k.root) === 'l' && (await dpet()) === savedOld, 'cartoon: the old default shows as the cartoon after a reload, and loading does not rewrite it', [k && k.root, savedOld, await dpet()]);
  // damaged values: a look that is not one of ours, a v that is not the number 1
  const jbad = [];
  for (const j of [{}, [], 5, null, true, 'zzz', 'L', '']) { const x = await cardWith({ on: 1, name: 'وفرة', three: 0, ch: 'camel', st: j }); if (!(x && kindOf(x.root) === 'l' && x.kids > 12)) jbad.push([JSON.stringify(j), x && x.root]); }
  for (const vv of ['1', 2, true, -1, {}]) { const x = await cardWith({ on: 1, name: 'وفرة', three: 0, ch: 'camel', st: 'p', v: vv }); if (!(x && kindOf(x.root) === 'l')) jbad.push(['v ' + JSON.stringify(vv), x && x.root]); }
  ok(jbad.length === 0, 'cartoon: a look that is not one of ours, or a v that is not the number 1, reads as "nobody chose": the cartoon camel', jbad);
  // a saved animal named like a property that every object has
  const inh = [];
  for (const nm of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', 'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString']) {
    const r = await ev(nm => { try { D.pet = JSON.parse('{"on":1,"name":"وفرة","three":0,"ch":"' + nm + '","st":"l"}'); save(); render(); const c = document.querySelector('.pet'), s = c && c.querySelector('svg'); return { ok: true, ch: c && c.dataset.ch, root: s && (s.getAttribute('class') || ''), kids: s ? s.querySelectorAll('*').length : 0 }; } catch (e) { return { ok: false, e: String(e) }; } }, nm);
    if (!(r.ok && r.ch === 'camel' && kindOf(r.root) === 'l' && /\bpt-c-camel\b/.test(r.root) && r.kids > 12)) inh.push([nm, r]);
  }
  ok(inh.length === 0, 'a saved animal named like a property every object has (constructor, __proto__, toString ...) reads as the camel, and the card still has its drawing', inh);
  // motion in the cartoon: the camel breathes, the sea swells in state 12; "reduce motion" and the app's Motion switch stop both
  await cfg({ on: 1, name: 'وفرة', three: 0, ch: 'camel' }); await setFree(F12[3]); await page.waitForTimeout(80);
  const anim1 = await mv('.pet .pt-breathe'); ok(anim1.length >= 1 && anim1.every(x => x === 'pt-breathe'), 'cartoon: the camel breathes (pt-breathe)', anim1);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(60);
  ok((await mvAll()) === 0, 'cartoon: reduced motion stops every animation inside the drawing');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await ev(() => { D.mo = 0; render(); }); await page.waitForTimeout(60);
  ok((await mvAll()) === 0, 'cartoon: the app\'s Motion switch off stops every animation inside the drawing');
  await ev(() => { D.mo = 1; render(); }); await setFree(F12[12]); await page.waitForTimeout(80);
  const anim2 = await mv('.pet .lp-w'); ok(anim2.length === 1 && anim2[0] === 'pt-bob', 'cartoon: in state 12 the sea swells (pt-bob)', anim2);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(60);
  ok((await mvAll()) === 0, 'cartoon, state 12: reduced motion stops the swell');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await ev(() => { D.mo = 0; render(); }); await page.waitForTimeout(60);
  ok((await mvAll()) === 0, 'cartoon, state 12: the app\'s Motion switch off stops the swell');
  await ev(() => { D.mo = 1; render(); }); await setFree(F12[3]);
  // the pixel look squashes with its own animation when it is tapped
  await cfg({ on: 1, name: 'وفرة', three: 0, ch: 'camel', st: 'p', v: 1 }); await page.waitForTimeout(300);
  await page.click('.pet-art'); await page.waitForTimeout(60);
  const apx = await ev(() => { const s = document.querySelector('.pet-art svg'); return { cls: s.getAttribute('class'), anim: getComputedStyle(s).animationName }; });
  ok(/\bpx\b/.test(apx.cls) && /pt-poke/.test(apx.cls) && apx.anim === 'px-poke', 'tap: the pixel look squashes with its own animation (px-poke)', apx);
  // the picker with the new default: nine looks for the camel (the cartoon first and on), 13 cartoon tiles and 10 pixel tiles
  await ev(() => { delete D.pet; save(); render(); });
  await goTab('g', '#ptpick summary'); await page.click('#ptpick summary'); await page.waitForTimeout(250);
  const l9 = await ev(() => [...document.querySelectorAll('.pet-looks .pet-lk')].map(b => [b.dataset.st, b.querySelector('b').textContent, b.getAttribute('aria-checked'), b.querySelector('svg').getAttribute('class') || '']));
  ok(l9.map(x => x[0]).join('') === 'lpdgstwmn' && l9[0][1] === 'كرتون' && l9[0][2] === 'true' && l9.slice(1).every(x => x[2] === 'false') && l9.every(x => kindOf(x[3]) === x[0]), 'picker, camel: nine looks, the cartoon first and on, each button drawn in its own look', l9.map(x => x.slice(0, 3)));
  ok((await ev(() => document.getElementById('ptlkd').textContent)) === 'كرتون: رسم كرتوني بحدّ سميك وألوان مسطّحة وأطراف زرقاء', 'picker: the line under the looks names the cartoon and says what it is like');
  const tk = await ev(() => [...document.querySelectorAll('#ptgrid .pet-tile')].map(b => [b.dataset.ch, b.querySelector('svg').getAttribute('class') || '', Math.round(b.querySelector('svg').getBoundingClientRect().width)]));
  ok(tk.length === 23 && tk.every(t => kindOf(t[1]) === (LOOP13.includes(t[0]) ? 'l' : 'p')) && tk.every(t => t[2] > 30), 'picker: 13 tiles in the cartoon and the 10 newer animals in pixels (they have no cartoon yet), every drawing wider than 30 px', tk.filter(t => !(kindOf(t[1]) === (LOOP13.includes(t[0]) ? 'l' : 'p') && t[2] > 30)));
  const hico = await ev(() => { const s = document.querySelector('.pet-hico svg'), r = s && s.getBoundingClientRect(); return s ? { cls: s.getAttribute('class') || '', w: Math.round(r.width), h: Math.round(r.height) } : null; });
  ok(hico && kindOf(hico.cls) === 'l' && hico.w >= 28 && hico.w <= 44 && hico.w === hico.h, 'settings: the little icon in the header shows the cartoon camel, square and finger-sized', hico);
  const rowsOf = () => ev(() => { const m = {}; [...document.querySelectorAll('.pet-looks .pet-lk')].forEach(b => { const t = Math.round(b.getBoundingClientRect().top); m[t] = (m[t] || 0) + 1; }); return Object.keys(m).map(Number).sort((a, b) => a - b).map(t => m[t]); });
  let rows9 = await rowsOf(), sg9 = await segOf();
  ok(rows9.join(',') === '3,3,3', 'picker, camel: the nine looks sit in three rows of three (no button alone in the last row)', rows9);
  ok(sg9.n === 9 && sg9.s <= sg9.p && sg9.l >= 0 && sg9.r >= 0 && sg9.out === 0 && sg9.minW >= 44 && sg9.minH >= 44, 'picker, camel: the nine look buttons stay inside the card and are finger-sized', sg9);
  const vpA = page.viewportSize(); await page.setViewportSize({ width: 320, height: 760 }); await page.waitForTimeout(350);
  rows9 = await rowsOf(); sg9 = await segOf();
  ok(rows9.join(',') === '3,3,3' && sg9.vw === 320 && sg9.n === 9 && sg9.s <= sg9.p && sg9.l >= 0 && sg9.r >= 0 && sg9.out === 0 && sg9.minW >= 44 && sg9.minH >= 44 && (await wide()) <= 0, 'picker at 320 px, camel: nine looks in three rows of three, inside the card, 44 px targets, no horizontal scroll', { rows9, sg9 });
  await page.locator('#ptpick').screenshot({ path: path.join(H.SHOTS, 'pet-picker-320-camel-l.png') });
  await page.setViewportSize(vpA); await page.waitForTimeout(300);
  ok(await ev(() => { const ids = [...document.querySelectorAll('[id]')].map(e => e.id); return ids.length === new Set(ids).size; }), 'picker, cartoon: no id is used twice (preview, 23 tiles, nine look buttons and the header icon draw at once)');
  ok(await ev(() => [...document.querySelectorAll('#ptpick svg, .pet-hico svg')].every(v => v.getAttribute('aria-hidden') === 'true')), 'picker, cartoon: every drawing is hidden from screen readers');
  ok((await wide()) <= 0, 'picker, cartoon: no horizontal scroll');
  await page.waitForTimeout(250); await page.locator('#ptpick').screenshot({ path: path.join(H.SHOTS, 'pet-picker-camel-l.png') });
  // looking at other animals does not change the look she has: the wolf shows in pixels, the camel comes back as the cartoon, nothing says she chose a look
  const snap = () => ev(() => ({ pet: JSON.parse(JSON.stringify(D.pet)), prev: document.querySelector('#ptpv svg').getAttribute('class') || '', looks: [...document.querySelectorAll('.pet-looks .pet-lk')].map(b => b.dataset.st).join(''), on: (document.querySelector('.pet-lk[aria-checked="true"]') || { dataset: {} }).dataset.st, tiles: [...document.querySelectorAll('#ptgrid .pet-tile svg')].map(v => v.getAttribute('class') || '') }));
  await page.click('#ptgrid [data-ch="wolf"]'); await page.waitForTimeout(120);
  let sn = await snap();
  ok(sn.pet.ch === 'wolf' && sn.pet.st === 'l' && sn.pet.v === undefined && kindOf(sn.prev) === 'p' && sn.looks === 'pdgstwmn' && sn.on === 'p', 'picker: she picks the wolf: pixels (no cartoon wolf yet), the stored look stays the cartoon, and nothing says she chose a look', { pet: sn.pet, looks: sn.looks, on: sn.on });
  await page.click('#ptgrid [data-ch="camel"]'); await page.waitForTimeout(120); sn = await snap();
  ok(sn.pet.ch === 'camel' && sn.pet.st === 'l' && sn.pet.v === undefined && kindOf(sn.prev) === 'l' && sn.looks === 'lpdgstwmn' && sn.on === 'l', 'picker: back to the camel the cartoon is back, and still nothing says she chose a look', { pet: sn.pet, looks: sn.looks, on: sn.on });
  // now she picks pixels herself: v is 1, every tile that can show pixels does, and it survives a visit to the wolf
  await page.click('.pet-looks [data-st="p"]'); await page.waitForTimeout(120); sn = await snap();
  ok(sn.pet.st === 'p' && sn.pet.v === 1 && kindOf(sn.prev) === 'p' && sn.on === 'p' && sn.tiles.length === 23 && sn.tiles.every(c => kindOf(c) === 'p'), 'picker: she picks pixels herself: stored as p with v 1, the preview and all 23 tiles are pixels', { pet: sn.pet, on: sn.on });
  await page.click('#ptgrid [data-ch="wolf"]'); await page.waitForTimeout(100); await page.click('#ptgrid [data-ch="camel"]'); await page.waitForTimeout(120); sn = await snap();
  ok(sn.pet.ch === 'camel' && sn.pet.st === 'p' && sn.pet.v === 1 && kindOf(sn.prev) === 'p', 'picker: after a visit to the wolf and back her own choice (pixels) is still there', { pet: sn.pet });
  // and the cartoon again, picked on purpose
  await page.click('.pet-looks [data-st="l"]'); await page.waitForTimeout(120); sn = await snap();
  ok(sn.pet.st === 'l' && sn.pet.v === 1 && kindOf(sn.prev) === 'l' && sn.on === 'l' && sn.tiles.every((c, i) => kindOf(c) === 'l' || kindOf(c) === 'p') && sn.tiles.filter(c => kindOf(c) === 'l').length === 13 && sn.tiles.filter(c => kindOf(c) === 'p').length === 10, 'picker: she picks the cartoon on purpose: stored as l with v 1, 13 cartoon tiles and 10 pixel tiles', { pet: sn.pet, on: sn.on });
  await ev(() => document.documentElement.setAttribute('data-theme', 'dark')); await page.waitForTimeout(250);
  await page.waitForTimeout(250); await page.locator('#ptpick').screenshot({ path: path.join(H.SHOTS, 'pet-picker-camel-l-dark.png') });
  await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
  await page.click('#ptpick summary'); await cfg({ on: 1, name: 'وفرة', three: 0 }); await goTab('m');

  // ---------- 10. a new, empty database ----------
  await ev(() => { D = freshState(); fxBoot(); M = curBlock().m; save(); render(); }); await page.waitForTimeout(200);
  ok(!(await card()), 'a new empty database (no salary yet): no camel that would panic for nothing');
  ok(!errs.length, 'no page errors, dialogs or network requests in the whole run', errs);

  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(2); });
