// «لوحتي» (life.js + life-core.js), on the page: where it lives, the first use, habits (a tick, a counter with a target, days of the week), a day picked from the strip,
// mood, note and sleep, goals of a year, achievements and points, stop / restart / delete, what is kept after a reload and in a backup, damaged data, names
// that try to be markup, the voice setting, reduced motion, the keyboard, sizes of the controls on narrow phones, and the iPhone edition's switch.
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const seed = require('./life.seed.js');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const T = '2026-12-28', NOW = '2026-12-28T09:40:00+03:00';   // a Monday

(async () => {
  const br = await chromium.launch();
  const mk = async (o) => {
    const ctx = await br.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' }, o || {}));
    await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js')); await ctx.addInitScript(require('./dbguard.js'));
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(NOW));
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
    return { ctx, page, errs };
  };
  const kit = (page) => {
    const ev = (f, a) => page.evaluate(f, a);
    return {
      ev,
      boot: async () => { await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500); },
      show: async () => { await ev(() => go('l')); await page.waitForSelector('.lf'); await page.waitForTimeout(120); },
      tap: sel => ev(s => { const e = document.querySelector(s); if (!e) throw new Error('missing ' + s); e.click(); }, sel),
      n: sel => ev(s => document.querySelectorAll(s).length, sel),
      txt: sel => ev(s => ((document.querySelector(s) || {}).innerText || '').replace(/\s+/g, ' ').trim(), sel),
      attr: (sel, a) => ev(([s, a]) => { const e = document.querySelector(s); return e ? e.getAttribute(a) : null; }, [sel, a]),
      lf: () => ev(() => (D.lf === undefined ? undefined : JSON.parse(JSON.stringify(D.lf)))),
      shOn: () => ev(() => document.getElementById('sh').classList.contains('on')),
      toasts: () => ev(() => [...document.querySelectorAll('#fxt .fxm')].map(e => e.textContent.trim())),
      pts: () => ev(() => LIFEC.summary(D.lf, '2026-12-28').points.total),
    };
  };

  // =====================================================================================================================
  // A. a fresh app: where the screen lives, the empty state, the first habits, ticks and counters
  // =====================================================================================================================
  {
    const { page, errs } = await mk(); const k = kit(page), ev = k.ev;
    await k.boot();
    // D as it is saved, without the time stamp and without D.ev.fx and D.ev.fxts (the occasions module fills that cache of computed dates by itself two or three seconds after the page opens)
    const core = () => ev(() => { const c = JSON.parse(JSON.stringify(D)); delete c.ts; if (c.ev) { delete c.ev.fx; delete c.ev.fxts; } return JSON.stringify(c); });
    const snap0 = await core();
    ok(await ev(() => !('lf' in D)), 'A1 a fresh app has no D.lf');
    await ev(() => go('o')); await page.waitForTimeout(300);
    const seg = await ev(() => [...document.querySelectorAll('.seg button')].map(b => b.textContent.trim()));
    ok(seg.join('|') === 'الأهداف|المناسبات|لوحتي', 'A2 the plan group has three tabs: الأهداف، المناسبات، لوحتي', seg);
    await k.tap('.seg [data-go="l"]'); await page.waitForSelector('.lf'); await page.waitForTimeout(200);
    const meta = await ev(() => ({ hash: location.hash, title: document.title, sub: document.getElementById('sub').textContent, fab: document.getElementById('fab').style.display,
      planLit: [...document.querySelectorAll('button.on')].some(b => b.textContent.trim() === 'الخطة'), tabOn: (document.querySelector('.seg [aria-selected="true"]') || {}).textContent }));
    ok(meta.hash === '#l' && meta.title.includes('لوحتي') && meta.sub === 'عاداتك ومزاجك وأهداف سنتك' && meta.fab === 'none' && meta.planLit && meta.tabOn === 'لوحتي',
      'A3 the tab opens #l: title, sub line, no add button, الخطة lit in the bottom bar, the tab selected', meta);
    ok(await core() === snap0 && await ev(() => !('lf' in D)), 'A4 only looking at the screen writes nothing (D is the same, no D.lf)');
    const empty = await ev(() => ({ ring: document.querySelector('.lf-ring').getAttribute('aria-label'), rc: document.querySelector('.lf-rc').innerText.replace(/\s+/g, ' '), chips: document.querySelectorAll('.lf-chip[data-lf="preset"]').length,
      faces: document.querySelectorAll('.lf-face').length, note: !!document.getElementById('lfn'), sv: document.querySelector('.lf-sv').innerText, goals: document.querySelector('.lf-goals .lf-empty').innerText,
      achs: document.querySelector('.lf-achs .lf-ch .mut').innerText, locked: document.querySelectorAll('.lf-ach:not(.on)').length, days: document.querySelectorAll('.lf-day').length,
      hint: document.querySelector('.lf-habs .lf-empty p').innerText }));
    ok(empty.ring === 'عادات اليوم: لا عادات' && /—/.test(empty.rc) && empty.chips === 7 && empty.faces === 6 && !empty.note && empty.sv === '—' && /ما فيه أهداف لسنة 2026 بعد/.test(empty.goals) && /0 من 13/.test(empty.achs) && empty.locked === 13 && empty.days === 7,
      'A5 the empty state: ring says no habits, seven suggestions, six faces, no note field, no sleep, no goals, 0 of 13 achievements, seven days', empty);
    ok(/ابدئي بعادة واحدة/.test(empty.hint), 'A6 the hint speaks to her in the feminine by default', empty.hint);
    // picking a day, the week arrows, the sheets opened and cancelled, the stopped list: none of it writes
    await k.tap('.lf-day[data-lfd="2026-12-27"]'); await page.waitForTimeout(100);
    await k.tap('[data-lf="wk"][data-lfd="-7"]'); await page.waitForTimeout(100);
    await k.tap('[data-lf="gy"][data-lfd="1"]'); await page.waitForTimeout(100);
    await k.tap('[data-lf="hadd"]'); await page.waitForTimeout(300); await k.tap('#lfc'); await page.waitForTimeout(300);
    await k.tap('[data-lf="gadd"]'); await page.waitForTimeout(300); await k.tap('#lfc'); await page.waitForTimeout(300);
    ok(await core() === snap0 && await ev(() => !('lf' in D)), 'A6b picking a day, the week and year arrows and opening and cancelling the two sheets write nothing: D is still the same (D.lf does not exist)');
    await k.tap('[data-lf="today"]'); await page.waitForTimeout(100);
    await k.tap('[data-lf="gy"][data-lfd="-1"]'); await page.waitForTimeout(100);
    // the first habit from a suggestion
    await k.tap('.lf-chip[data-lf="preset"][data-lfi="0"]'); await page.waitForTimeout(150);
    let s = await k.lf();
    ok(s && s.v === 1 && s.h.length === 1 && s.h[0].n === 'شرب الماء' && s.h[0].k === 'c' && s.h[0].t === 8 && s.h[0].u === 'كوب' && s.h[0].a === T && Array.isArray(s.g) && s.g.length === 0,
      'A7 a suggestion makes a counter habit (water, 8 cups) starting today; D.lf is created by this first change', s && s.h);
    const keys = await ev(snap => { const a = JSON.parse(snap), b = JSON.parse(JSON.stringify(D)); if (b.ev) { delete b.ev.fx; delete b.ev.fxts; } const ch = Object.keys(b).filter(k => k !== 'lf' && k !== 'ts' && JSON.stringify(a[k]) !== JSON.stringify(b[k])); return { added: Object.keys(b).filter(k => k !== 'ts' && !(k in a)), changed: ch }; }, snap0);
    ok(keys.added.join() === 'lf' && keys.changed.length === 0, 'A8 the first change adds D.lf and touches nothing else in D (besides the time stamp of the save)', keys);
    ok(await k.n('.lf-chip[data-lf="preset"]') === 0 && /0 من 8 كوب/.test(await k.txt('.lf-row')), 'A9 the suggestions go once there is a habit; the row shows 0 of 8 cups');
    // a habit from the sheet: validation, weekdays (Saturday and Monday), Enter saves
    await k.tap('[data-lf="hadd"]'); await page.waitForTimeout(350);
    ok(await k.shOn() && (await k.txt('#shb h3')) === 'عادة جديدة', 'A10 «إضافة عادة» opens the sheet «عادة جديدة»');
    await k.tap('#lfs'); await page.waitForTimeout(100);
    ok(await k.shOn() && (await k.txt('#lfm')) === 'الاسم مطلوب', 'A11 saving with no name says «الاسم مطلوب» and keeps the sheet open');
    ok(await ev(() => document.getElementById('f1').maxLength) === 40 && await ev(() => document.getElementById('lfcb').hidden) === true, 'A12 the name allows 40 characters; the target field is hidden for a tick habit');
    await page.fill('#f1', 'الرياضة'); await k.tap('[data-w="6"]'); await k.tap('[data-w="1"]');
    ok(await ev(() => ['6', '1', '0'].map(d => document.querySelector('[data-w="' + d + '"]').getAttribute('aria-pressed')).join()) === 'true,true,false', 'A13 weekday chips: Saturday and Monday pressed, Sunday not');
    await page.press('#f1', 'Enter'); await page.waitForTimeout(400);
    s = await k.lf();
    ok(!(await k.shOn()) && s.h.length === 2 && s.h[1].n === 'الرياضة' && s.h[1].k === 'k' && JSON.stringify(s.h[1].d) === '[1,6]', 'A14 Enter saves; the days are kept as numbers in order (Monday 1, Saturday 6)', s.h[1]);
    // a counter habit: the target is checked, Arabic-Indic digits are read
    await k.tap('[data-lf="hadd"]'); await page.waitForTimeout(300);
    await page.fill('#f1', 'القراءة'); await k.tap('#shb [data-k="c"]');
    ok(await ev(() => document.getElementById('lfcb').hidden) === false && await k.attr('#shb [data-k="c"]', 'aria-checked') === 'true' && /بلوغ العدّاد هدفه اليومي/.test(await k.txt('#lfkh')), 'A15 choosing «عدّاد» shows target and unit and explains when it is done');
    await page.fill('#lft', '0'); await k.tap('#lfs');
    ok(/من 1 إلى 99,999/.test(await k.txt('#lfm')) && await k.shOn(), 'A16 a target of 0 is refused with its range', await k.txt('#lfm'));
    await page.fill('#lft', '100000'); await k.tap('#lfs'); ok(/من 1 إلى 99,999/.test(await k.txt('#lfm')) && await k.shOn(), 'A17 a target of 100000 is refused');
    await page.fill('#lft', 'abc'); await k.tap('#lfs'); ok(await k.shOn(), 'A18 a target of letters is refused');
    await page.fill('#lft', '١٠'); await page.fill('#lfu', 'صفحة'); await k.tap('#lfs'); await page.waitForTimeout(400);
    s = await k.lf();
    ok(!(await k.shOn()) && s.h.length === 3 && s.h[2].k === 'c' && s.h[2].t === 10 && s.h[2].u === 'صفحة', 'A19 Arabic-Indic digits are read (١٠ = 10); the counter habit is saved', s.h[2]);
    await k.tap('[data-lf="hadd"]'); await page.waitForTimeout(300); await k.tap('#lfc'); await page.waitForTimeout(300);
    ok(!(await k.shOn()) && (await k.lf()).h.length === 3, 'A20 cancel closes the sheet and saves nothing');
    // today is Monday: water, sport (Mon) and reading are due
    ok(await k.n('.lf-habs .lf-row') === 3 && /0 من 3/.test(await k.attr('.lf-ring', 'aria-label')), 'A21 three habits due today (Monday): ring 0 of 3', await k.attr('.lf-ring', 'aria-label'));
    // ticking
    const sport = s.h[1].id, water = s.h[0].id, read = s.h[2].id;
    await k.tap('[data-lf="tick"][data-lfi="' + sport + '"]'); await page.waitForTimeout(250);
    s = await k.lf();
    ok(s.r[T] && s.r[T].c[sport] === 1 && await k.attr('[data-lf="tick"][data-lfi="' + sport + '"]', 'aria-pressed') === 'true' && /1 من 3/.test(await k.attr('.lf-ring', 'aria-label')), 'A22 a tap on the tick marks today and the ring follows: 1 of 3', s.r);
    ok(s.a && s.a.first === T && (await k.toasts()).some(t => /إنجاز جديد: أول خطوة \(10 نقاط\)/.test(t)), 'A23 the first done habit earns «أول خطوة» (10 points) with a toast, saved with its date', { a: s.a, t: await k.toasts() });
    await k.tap('[data-lf="tick"][data-lfi="' + sport + '"]'); await page.waitForTimeout(200);
    s = await k.lf();
    ok(!(s.r[T] && s.r[T].c && s.r[T].c[sport]) && s.a.first === T, 'A24 a second tap takes the tick off; an achievement once earned stays');
    await page.focus('[data-lf="tick"][data-lfi="' + sport + '"]'); await page.keyboard.press('Space'); await page.waitForTimeout(200);
    ok(await ev(() => document.activeElement && document.activeElement.getAttribute('data-lfi')) === sport && await ev(id => LIFEC.val(D.lf, '2026-12-28', id), sport) === 1, 'A25 with the keyboard a tick is toggled and, after the screen is drawn again, the focus is back on the same control');
    await page.keyboard.press('Space'); await page.waitForTimeout(200);
    // counters
    await k.tap('[data-lf="inc"][data-lfi="' + read + '"]'); await k.tap('[data-lf="inc"][data-lfi="' + read + '"]'); await page.waitForTimeout(200);
    ok(await ev(id => LIFEC.val(D.lf, '2026-12-28', id), read) === 2 && /2 من 10 صفحة/.test(await k.txt('.lf-habs')), 'A26 the plus of a counter adds one (target 10 → step 1) and the pill says 2 of 10');
    await k.tap('[data-lf="dec"][data-lfi="' + read + '"]'); await page.waitForTimeout(150);
    ok(await ev(id => LIFEC.val(D.lf, '2026-12-28', id), read) === 1, 'A27 the minus takes one off');
    await k.tap('[data-lf="dec"][data-lfi="' + read + '"]'); await k.tap('[data-lf="dec"][data-lfi="' + read + '"]'); await page.waitForTimeout(150);
    ok(await ev(id => LIFEC.val(D.lf, '2026-12-28', id), read) === 0 && await k.attr('[data-lf="dec"][data-lfi="' + read + '"]', 'aria-disabled') === 'true', 'A28 the minus stops at 0 and says it cannot move (aria-disabled)');
    await k.tap('[data-lf="done"][data-lfi="' + read + '"]'); await page.waitForTimeout(150);
    ok(await ev(id => LIFEC.val(D.lf, '2026-12-28', id), read) === 10 && await k.attr('[data-lf="done"][data-lfi="' + read + '"]', 'aria-pressed') === 'true', 'A29 the check of a counter sets it to the target (10) and marks it done');
    await k.tap('[data-lf="done"][data-lfi="' + read + '"]'); await page.waitForTimeout(150);
    ok(await ev(id => LIFEC.val(D.lf, '2026-12-28', id), read) === 0, 'A30 the check again sets it back to 0');
    // the exact number
    await k.tap('[data-lf="val"][data-lfi="' + water + '"]'); await page.waitForTimeout(350);
    ok(await k.shOn() && (await k.txt('#shb h3')) === 'شرب الماء' && await ev(() => document.getElementById('f1').value) === '0', 'A31 the pill opens the exact-number sheet named after the habit, showing the current value');
    await page.fill('#f1', '-5'); await k.tap('#lfs'); ok(await k.shOn() && /من 0 إلى 99,999/.test(await k.txt('#lfm')), 'A32 a negative number is refused');
    await page.fill('#f1', ''); await k.tap('#lfs'); ok(await k.shOn(), 'A33 an empty number is refused');
    await page.fill('#f1', '٧'); await page.press('#f1', 'Enter'); await page.waitForTimeout(300);
    ok(!(await k.shOn()) && await ev(id => LIFEC.val(D.lf, '2026-12-28', id), water) === 7 && /7 من 8 كوب/.test(await k.txt('.lf-habs')), 'A34 «٧» is read as 7 and Enter saves: 7 of 8 cups');
    // a big target steps by 500, numbers are grouped
    await ev(() => { LIFEC.addHabit(D.lf, { n: 'المشي', k: 'c', t: 8000, u: 'خطوة' }, '2026-12-28'); save(); render(); });
    const walk = (await k.lf()).h[3].id;
    await k.tap('[data-lf="inc"][data-lfi="' + walk + '"]'); await page.waitForTimeout(150);
    ok(await ev(id => LIFEC.val(D.lf, '2026-12-28', id), walk) === 500 && /500 من 8,000 خطوة/.test(await k.txt('.lf-habs')), 'A35 a target of 8000 steps by 500 and numbers are grouped: 500 of 8,000');
    // the full day
    await k.tap('[data-lf="done"][data-lfi="' + water + '"]'); await k.tap('[data-lf="done"][data-lfi="' + read + '"]'); await k.tap('[data-lf="done"][data-lfi="' + walk + '"]'); await k.tap('[data-lf="tick"][data-lfi="' + sport + '"]'); await page.waitForTimeout(250);
    ok(/4 من 4/.test(await k.attr('.lf-ring', 'aria-label')) && (await k.toasts()).some(t => /اكتملت عادات هذا اليوم/.test(t)) && await ev(() => LIFEC.dayStats(D.lf, '2026-12-28').full), 'A36 the last habit of the day completes it: ring 4 of 4 and a toast', await k.toasts());
    s = await k.lf();
    ok(s.a.day1 === T, 'A37 a full day earns «يوم كامل»', s.a);
    // the totals on the screen are the rules file's own numbers
    const shown = await ev(() => { const b = [...document.querySelectorAll('.lf-stats b')].map(x => x.textContent); const u = LIFEC.summary(D.lf, '2026-12-28'); return { b, p: u.points.total, st: u.streak, best: u.best, lv: u.level.n, lvShown: document.querySelector('.lf-lv b').textContent }; });
    ok(shown.b[0] === String(shown.p).replace(/\B(?=(\d{3})+(?!\d))/g, ',') && shown.b[1] === String(shown.st) && shown.b[2] === String(shown.best) && shown.lvShown === String(shown.lv), 'A38 points, streak, best streak and level on the screen are the rules file\'s numbers', shown);
    ok(!errs.length, 'A39 no page error, no dialog, no network request in part A', errs);
    await page.context().close();
  }

  // =====================================================================================================================
  // B. a fortnight of data: days, mood and sleep, goals, achievements, edit / stop / restart / delete, reload, backup
  // =====================================================================================================================
  {
    const { page, errs } = await mk(); const k = kit(page), ev = k.ev;
    await k.boot();
    const ids = await ev(seed, T);
    await k.show();
    ok(/2 من 5/.test(await k.attr('.lf-ring', 'aria-label')), 'B1 the seeded Monday: 2 of 5 habits done', await k.attr('.lf-ring', 'aria-label'));
    const wk = await ev(() => [...document.querySelectorAll('.lf-day')].map(b => b.getAttribute('data-lfd') + (b.disabled ? ':off' : '') + (b.getAttribute('aria-pressed') === 'true' ? ':on' : '')));
    ok(wk.join(' ') === '2026-12-26 2026-12-27 2026-12-28:on 2026-12-29:off 2026-12-30:off 2026-12-31:off 2027-01-01:off', 'B2 the week starts on Saturday and ends on Friday; today is picked; the days after today are disabled', wk);
    ok(await ev(() => document.querySelector('.lf-day.today').getAttribute('aria-current')) === 'date' && /ديسمبر 2026 – يناير 2027/.test(await k.txt('.lf-wh b')), 'B3 today carries aria-current and the title names both months of the week');
    ok(await k.attr('[data-lf="wk"][data-lfd="7"]', 'disabled') !== null && await k.attr('[data-lf="wk"][data-lfd="-7"]', 'disabled') === null, 'B4 the next-week arrow is disabled on the current week, the previous one is not');
    // pick yesterday
    await k.tap('.lf-day[data-lfd="2026-12-27"]'); await page.waitForTimeout(150);
    ok(await k.attr('.lf-day[data-lfd="2026-12-27"]', 'aria-pressed') === 'true' && /3 من 4/.test(await k.attr('.lf-ring', 'aria-label')) && /عادات الأحد 27 ديسمبر/.test(await k.txt('.lf-k')) && (await k.n('.lf-back')) === 1,
      'B5 a day picked from the strip: its own ring (3 of 4), its own label, and a way back to today', await k.attr('.lf-ring', 'aria-label'));
    ok(await k.n('.lf-oth .lf-ob') === 1 && /الرياضة/.test(await k.txt('.lf-oth')), 'B6 the Monday/Wednesday/Saturday habit is listed as «ليست في هذا اليوم» on a Sunday (not a row to tick)');
    await k.tap('[data-lf="done"][data-lfi="' + ids.h.rd + '"]'); await page.waitForTimeout(200);
    let s = await k.lf();
    ok(s.r['2026-12-27'].c[ids.h.rd] === 10 && /4 من 4/.test(await k.attr('.lf-ring', 'aria-label')), 'B7 ticking on a picked day writes that day, not today', s.r['2026-12-27'].c);
    ok((await k.toasts()).some(t => /اكتملت عادات هذا اليوم/.test(t)), 'B8 finishing a past day is celebrated too');
    await k.tap('.lf-day[data-lfd="2026-12-29"]'); await page.waitForTimeout(100);
    ok(await k.attr('.lf-day[data-lfd="2026-12-27"]', 'aria-pressed') === 'true', 'B9 a future day cannot be picked');
    await k.tap('[data-lf="wk"][data-lfd="-7"]'); await page.waitForTimeout(150);
    ok(await ev(() => document.querySelector('.lf-day[aria-pressed="true"]').getAttribute('data-lfd')) === '2026-12-20' && /ديسمبر 2026/.test(await k.txt('.lf-wh b')) && await ev(() => document.querySelectorAll('.lf-day:not([disabled])').length) === 7, 'B10 the previous week keeps the same weekday picked (20 Dec) and all its days can be picked');
    await k.tap('[data-lf="wk"][data-lfd="7"]'); await page.waitForTimeout(100);
    ok(await ev(() => document.querySelector('.lf-day[aria-pressed="true"]').getAttribute('data-lfd')) === '2026-12-27', 'B11 the next week brings it back to the same weekday');
    await k.tap('[data-lf="today"]'); await page.waitForTimeout(100);
    ok(await k.attr('.lf-day[data-lfd="2026-12-28"]', 'aria-pressed') === 'true' && (await k.n('.lf-back')) === 0 && /عادات اليوم/.test(await k.txt('.lf-k')), 'B12 «العودة إلى اليوم» goes back');
    // mood
    ok(await k.attr('.lf-face[data-lfm="1"]', 'aria-pressed') === 'true' && await ev(() => document.getElementById('lfn').value) === 'خلصت شغلة مهمة', 'B13 today has mood 1 (فرح) with its note');
    await k.tap('.lf-face[data-lfm="3"]'); await page.waitForTimeout(150);
    s = await k.lf();
    ok(s.r[T].m === 3 && s.r[T].mn === 'خلصت شغلة مهمة', 'B14 another face changes the mood and keeps the note', s.r[T]);
    await k.tap('.lf-face[data-lfm="3"]'); await page.waitForTimeout(150);
    s = await k.lf();
    ok(!s.r[T].m && !s.r[T].mn && !(await k.n('#lfn')), 'B15 the same face again clears the mood and its note; the note field goes', s.r[T]);
    await k.tap('.lf-face[data-lfm="5"]'); await page.waitForTimeout(150);
    ok(await ev(() => document.getElementById('lfn').maxLength) === 80, 'B16 the note allows 80 characters');
    const evil = '<img src=x onerror="window.__xss=1">"\' & <b>x</b>';
    await page.fill('#lfn', evil); await page.locator('#lfn').blur(); await page.waitForTimeout(200);
    s = await k.lf();
    ok(s.r[T].mn === evil && await ev(() => document.activeElement && document.activeElement.id) !== 'lfn', 'B17 the note is saved when she leaves the field, as typed', s.r[T].mn);
    await k.tap('.lf-face[data-lfm="2"]'); await page.waitForTimeout(150);
    ok(await ev(() => document.getElementById('lfn').value) === evil && !(await ev(() => window.__xss)) && await k.n('#app img') === 0, 'B18 markup in a note is shown as text: no image is made, nothing runs');
    await page.fill('#lfn', 'س'.repeat(100)); await page.locator('#lfn').blur(); await page.waitForTimeout(150);
    ok((await k.lf()).r[T].mn.length === 80, 'B19 a longer note is cut to 80');
    // sleep
    ok(await k.txt('.lf-sv') === '7.5 ساعة', 'B20 today\'s sleep reads «7.5 ساعة»');
    await k.tap('[data-lf="sinc"]'); await page.waitForTimeout(100); ok((await k.lf()).r[T].s === 8, 'B21 plus is half an hour');
    await k.tap('[data-lf="sdec"]'); await k.tap('[data-lf="sdec"]'); await page.waitForTimeout(100); ok((await k.lf()).r[T].s === 7, 'B22 minus is half an hour');
    await k.tap('[data-lf="sclr"]'); await page.waitForTimeout(100);
    ok(!(await k.lf()).r[T].s && await k.txt('.lf-sv') === '—' && !(await k.n('[data-lf="sclr"]')), 'B23 «مسح» clears the sleep; the value is a dash and the button goes');
    await k.tap('[data-lf="sdec"]'); await page.waitForTimeout(100); ok((await k.lf()).r[T].s === 7, 'B24 the first press of either button on an empty sleep sets 7 hours');
    await ev(() => { const c = JSON.parse(JSON.stringify(D.lf)); c.r['2026-12-28'].s = 16; D.lf = c; save(); render(); });
    await k.tap('[data-lf="sinc"]'); await page.waitForTimeout(100);
    ok((await k.lf()).r[T].s === 16 && await k.attr('[data-lf="sinc"]', 'aria-disabled') === 'true', 'B25 sleep stops at 16 hours and the plus says so');
    // goals
    ok(/1 من 4 مكتملة/.test(await k.txt('.lf-gs')) && await k.n('.lf-goals .lf-row') === 4 && await k.n('.lf-goals .lf-row.done') === 1, 'B26 four goals for 2026, one done');
    await k.tap('[data-lf="ginc"][data-lfi="' + ids.g.g1 + '"]'); await page.waitForTimeout(150);
    ok((await k.lf()).g.find(g => g.id === ids.g.g1).c === 18 && /18 من 24 كتاب/.test(await k.txt('.lf-goals')), 'B27 a goal counter adds one (target 24 → step 1): 18 of 24');
    await k.tap('[data-lf="ginc"][data-lfi="' + ids.g.g4 + '"]'); await page.waitForTimeout(150);
    let g4 = (await k.lf()).g.find(g => g.id === ids.g.g4);
    ok(g4.c === 505 && g4.d === T && /اكتمل في 28 ديسمبر/.test(await k.txt('.lf-goals')) && await k.n('.lf-goals .lf-row.done') === 2, 'B28 a target of 500 steps by 25; passing the target completes the goal with today\'s date', g4);
    await k.tap('[data-lf="gdec"][data-lfi="' + ids.g.g4 + '"]'); await page.waitForTimeout(150);
    g4 = (await k.lf()).g.find(g => g.id === ids.g.g4);
    ok(g4.c === 480 && !g4.d && await k.n('.lf-goals .lf-row.done') === 1, 'B29 going back under the target takes the completion off', g4);
    await k.tap('[data-lf="gtick"][data-lfi="' + ids.g.g2 + '"]'); await page.waitForTimeout(150);
    ok((await k.lf()).g.find(g => g.id === ids.g.g2).d === T && await k.attr('[data-lf="gtick"][data-lfi="' + ids.g.g2 + '"]', 'aria-pressed') === 'true', 'B30 a tick goal completes with one tap');
    await k.tap('[data-lf="gtick"][data-lfi="' + ids.g.g2 + '"]'); await page.waitForTimeout(150);
    ok(!(await k.lf()).g.find(g => g.id === ids.g.g2).d, 'B31 and opens again with another');
    await k.tap('[data-lf="gval"][data-lfi="' + ids.g.g1 + '"]'); await page.waitForTimeout(300);
    await page.fill('#f1', '24'); await k.tap('#lfs'); await page.waitForTimeout(300);
    ok((await k.lf()).g.find(g => g.id === ids.g.g1).d === T, 'B32 typing the target in the exact-number sheet completes a counter goal');
    // years
    await k.tap('[data-lf="gy"][data-lfd="-1"]'); await page.waitForTimeout(100);
    ok(/أهداف 2025/.test(await k.txt('.lf-goals .lf-h')) && /ما فيه أهداف لسنة 2025/.test(await k.txt('.lf-goals')), 'B33 the year arrow shows 2025: no goals there');
    await k.tap('[data-lf="gy"][data-lfd="1"]'); await k.tap('[data-lf="gy"][data-lfd="1"]'); await page.waitForTimeout(100);
    ok(/أهداف 2027/.test(await k.txt('.lf-goals .lf-h')), 'B34 and 2027 two arrows later');
    await k.tap('[data-lf="gadd"]'); await page.waitForTimeout(300);
    ok(await ev(() => document.getElementById('lfy').value) === '2027' && (await k.txt('#shb h3')) === 'هدف جديد', 'B35 a new goal starts in the year being looked at (2027)');
    await k.tap('#lfs'); ok(/الاسم مطلوب/.test(await k.txt('#lfm')), 'B36 a goal needs a name');
    await page.fill('#f1', 'السفر'); await page.fill('#lfy', '1999'); await k.tap('#lfs'); ok(/من 2000 إلى 2099/.test(await k.txt('#lfm')) && await k.shOn(), 'B37 a year before 2000 is refused');
    await page.fill('#lfy', '2100'); await k.tap('#lfs'); ok(/من 2000 إلى 2099/.test(await k.txt('#lfm')), 'B38 a year after 2099 is refused');
    await page.fill('#lfy', '٢٠٢٧'); await page.press('#f1', 'Enter'); await page.waitForTimeout(400);
    s = await k.lf();
    ok(!(await k.shOn()) && s.g.some(g => g.n === 'السفر' && g.y === 2027 && g.k === 'k') && /السفر/.test(await k.txt('.lf-goals')), 'B39 saved for 2027 (Arabic-Indic year read); it shows under 2027', s.g.map(g => g.n + ':' + g.y));
    await k.tap('[data-lf="gedit"][data-lfi="' + s.g.find(g => g.n === 'السفر').id + '"]'); await page.waitForTimeout(300);
    ok(await ev(() => document.getElementById('f1').value) === 'السفر' && (await k.txt('#shb h3')) === 'تعديل الهدف', 'B40 a goal opens in the sheet with its name');
    await page.fill('#f1', 'السفر مع العائلة'); await k.tap('#lfs'); await page.waitForTimeout(300);
    ok(/السفر مع العائلة/.test(await k.txt('.lf-goals')), 'B41 renaming works');
    await k.tap('[data-lf="gedit"][data-lfi="' + s.g.find(g => g.n === 'السفر').id + '"]'); await page.waitForTimeout(300);
    await k.tap('#lfd'); ok(await k.txt('#lfd') === 'تأكيد الحذف' && (await k.lf()).g.length === 5, 'B42 delete asks again first: the label changes and nothing is removed');
    await k.tap('#lfd'); await page.waitForTimeout(300);
    ok((await k.lf()).g.length === 4 && !(await k.shOn()), 'B43 the second tap deletes the goal');
    await k.tap('[data-lf="gy"][data-lfd="-1"]'); await k.tap('[data-lf="gy"][data-lfd="-1"]'); await page.waitForTimeout(100);
    // achievements and points
    const ach = await ev(() => ({ on: document.querySelectorAll('.lf-ach.on').length, all: document.querySelectorAll('.lf-ach').length, head: document.querySelector('.lf-achs .lf-ch .mut').textContent, saved: Object.keys(D.lf.a).length,
      lockedHasLock: [...document.querySelectorAll('.lf-ach:not(.on)')].every(e => /لم يتحقّق بعد/.test(e.textContent)), how: document.querySelector('.lf-how').textContent }));
    ok(ach.all === 13 && ach.on === ach.saved && ach.head === ach.saved + ' من 13' && ach.lockedHasLock, 'B44 achievements: 13 badges, the earned ones are the saved ones, locked ones say so', ach);
    ok(/10 لكل عادة منجزة/.test(ach.how) && /20 لليوم الكامل/.test(ach.how) && /100 لكل هدف مكتمل/.test(ach.how), 'B45 the points line is built from the rules file\'s numbers', ach.how);
    // edit, stop, restart, delete
    await k.tap('.lf-day[data-lfd="2026-12-28"]'); await page.waitForTimeout(100);
    await k.tap('[data-lf="hedit"][data-lfi="' + ids.h.w + '"]'); await page.waitForTimeout(300);
    ok((await k.txt('#shb h3')) === 'تعديل العادة' && await ev(() => document.getElementById('f1').value) === 'شرب الماء' && await k.attr('#shb [data-k="c"]', 'aria-checked') === 'true' && await ev(() => document.getElementById('lft').value) === '8' && await ev(() => document.getElementById('lfu').value) === 'كوب',
      'B46 a habit opens in the sheet with its name, type, target and unit');
    await page.fill('#lft', '10'); await k.tap('#lfs'); await page.waitForTimeout(300);
    ok((await k.lf()).h.find(h => h.id === ids.h.w).t === 10 && /من 10 كوب/.test(await k.txt('.lf-habs')), 'B47 a new target is saved and shown');
    await k.tap('[data-lf="hedit"][data-lfi="' + ids.h.rv + '"]'); await page.waitForTimeout(300);
    await k.tap('#lfx'); await page.waitForTimeout(300);
    s = await k.lf(); const rv = s.h.find(h => h.id === ids.h.rv);
    ok(rv.x === 1 && rv.xd === T && !(await k.n('[data-lf="tick"][data-lfi="' + ids.h.rv + '"]')) && /العادات الموقوفة \(1\)/.test(await k.txt('.lf-habs')), 'B48 stopping hides the habit from today on and counts it under «العادات الموقوفة»', rv);
    await k.tap('.lf-day[data-lfd="2026-12-27"]'); await page.waitForTimeout(100);
    ok(await k.n('[data-lf="tick"][data-lfi="' + ids.h.rv + '"]') === 1, 'B49 the stopped habit still shows on the days before it was stopped');
    await k.tap('[data-lf="today"]'); await k.tap('[data-lf="stopped"]'); await page.waitForTimeout(150);
    ok(await k.attr('[data-lf="stopped"]', 'aria-expanded') === 'true' && /موقوفة منذ 28 ديسمبر/.test(await k.txt('.lf-stl')), 'B50 the stopped list opens and says since when');
    const before = (await k.lf()).h.length;
    await k.tap('[data-lf="hres"][data-lfi="' + ids.h.rv + '"]'); await page.waitForTimeout(200);
    s = await k.lf();
    ok(s.h.length === before + 1 && s.h[s.h.length - 1].n === 'مراجعة المصروف' && s.h[s.h.length - 1].a === T && !s.h[s.h.length - 1].x && s.h.find(h => h.id === ids.h.rv).x === 1, 'B51 «إعادة» makes a new habit from the old one starting today; the old one keeps its history', s.h.map(h => h.id + (h.x ? 'x' : '')));
    await k.tap('[data-lf="hedit"][data-lfi="' + ids.h.az + '"]'); await page.waitForTimeout(300);
    await k.tap('#lfd'); ok(await k.txt('#lfd') === 'تأكيد الحذف' && !!(await k.lf()).h.find(h => h.id === ids.h.az) && /سجل العادة/.test(await k.txt('#lfm')), 'B52 delete of a habit asks again and says what is lost');
    await k.tap('#lfd'); await page.waitForTimeout(300);
    s = await k.lf();
    ok(!s.h.find(h => h.id === ids.h.az) && Object.keys(s.r).every(d => !(s.r[d].c && ids.h.az in s.r[d].c)), 'B53 deleting a habit removes its habit and every record of it');
    // reload and backup
    const kept = await k.lf();
    await page.reload(); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
    ok(JSON.stringify(await k.lf()) === JSON.stringify(kept), 'B54 after a reload D.lf is exactly what it was');
    await k.show();
    ok(await k.n('.lf-habs .lf-row') > 0 && await ev(() => location.hash) === '#l', 'B55 the screen opens again with its data');
    const bk = await ev(() => { const r = SAFE.parseBackup(JSON.stringify(D)); return { ok: r.ok, same: r.ok && JSON.stringify(r.state.lf) === JSON.stringify(D.lf) }; });
    ok(bk.ok && bk.same, 'B56 a backup of the app carries D.lf and the backup reader accepts it unchanged', bk);
    const imp = await ev(() => { const txt = JSON.stringify(D); const copy = JSON.parse(txt); copy.lf.h[0].n = 'اسم من نسخة'; const r = SAFE.parseBackup(JSON.stringify(copy)); return r.ok && r.state.lf.h[0].n === 'اسم من نسخة'; });
    ok(imp, 'B57 an edited backup still parses with its D.lf');
    // another day: midnight, and coming back after a while
    await k.tap('.lf-day[data-lfd="2026-12-27"]'); await page.waitForTimeout(100);
    await page.clock.setFixedTime(new Date('2026-12-29T00:05:00+03:00'));
    await ev(() => render()); await page.waitForTimeout(150);
    ok(await ev(() => document.querySelector('.lf-day.today').getAttribute('data-lfd')) === '2026-12-29' && await k.attr('.lf-day[data-lfd="2026-12-29"]', 'aria-pressed') === 'true' && /29 ديسمبر/.test(await k.txt('.lf-dl b')),
      'B58 after midnight, and after a while away, the screen is on the new today (29 Dec), not on the old day she was looking at');
    await page.clock.setFixedTime(new Date(NOW));
    // the screen fails softly
    await ev(() => { window.__sum = LIFEC.summary; LIFEC.summary = () => { throw new Error('boom'); }; render(); });
    ok(await k.n('.card.empty [data-lf="retry"]') === 1 && /تعذّر عرض لوحتي/.test(await k.txt('#app')) && /بياناتك محفوظة/.test(await k.txt('#app')), 'B59 if drawing fails there is a calm card with a retry button, not a blank page');
    await ev(() => { LIFEC.summary = window.__sum; }); await k.tap('[data-lf="retry"]'); await page.waitForTimeout(150);
    ok(await k.n('.lf-hero') === 1, 'B60 «إعادة المحاولة» brings the screen back');
    await ev(() => { window.__sv = LIFEC.bump; LIFEC.bump = () => { throw new Error('boom'); }; });
    await k.tap('[data-lf="inc"][data-lfi="' + ids.h.w + '"]'); await page.waitForTimeout(200);
    ok((await k.toasts()).some(t => /تعذّر تنفيذ الطلب/.test(t)), 'B61 a failing change says so in a toast and leaves the data alone');
    await ev(() => { LIFEC.bump = window.__sv; });
    ok(!errs.length, 'B62 no page error, no dialog, no network request in part B', errs);
    await page.context().close();
  }

  // =====================================================================================================================
  // C. damaged data in D.lf: the screen opens, looking does not rewrite it, the next change replaces it with a clean block
  // =====================================================================================================================
  {
    const { page, errs } = await mk(); const k = kit(page), ev = k.ev;
    await k.boot();
    const bad = [
      ['a string', 'abc'], ['a number', 42], ['an array', []], ['null', null], ['habits as text', { v: 1, h: 'x', r: {}, g: [], a: {} }],
      ['junk inside', { v: 1, h: [null, 1, 'x', { id: 'h1', n: 123, k: 'q', t: -5, a: 'nope' }], r: 5, g: {}, a: [] }],
      ['a bad day key', { v: 1, h: [], r: { bad: { c: 1 }, '2026-12-28': { c: 'x', m: 99, s: 'z', mn: 5 } }, g: [{}], a: { zzz: '2026-01-01' } }],
      ['huge values', { v: 1, h: [{ id: 'h1', n: 'x'.repeat(5000), k: 'c', t: 1e12, u: 'y'.repeat(900), a: '2026-12-01' }], r: { '2026-12-28': { c: { h1: 1e15 } } }, g: [], a: {} }],
      ['a future start', { v: 1, h: [{ id: 'h1', n: 'بعد', k: 'k', a: '2999-01-01' }], r: {}, g: [], a: {} }],
    ];
    for (const [label, val] of bad) {
      await ev(v => { D.lf = v; save(); }, val);
      const was = await ev(() => JSON.stringify(D.lf));
      await ev(() => go('m', 12)); await k.show(); await page.waitForTimeout(100);
      const view = await ev(() => ({ lf: !!document.querySelector('.lf'), hero: !!document.querySelector('.lf-hero'), txt: document.querySelector('#app').innerText.length }));
      ok(view.lf && view.hero && view.txt > 50 && await ev(w => JSON.stringify(D.lf) === w, was), 'C ' + label + ': the screen opens and looking leaves D.lf as it was', view);
    }
    // the prototype-looking key is ignored and the next change writes a clean block
    await ev(t => { D.lf = JSON.parse(t); save(); render(); }, '{"__proto__":{"polluted":1},"v":1,"h":"x"}');
    await k.tap('.lf-chip[data-lf="preset"][data-lfi="0"]'); await page.waitForTimeout(200);
    const clean = await k.lf();
    ok(clean && clean.v === 1 && Array.isArray(clean.h) && clean.h.length === 1 && Array.isArray(clean.g) && typeof clean.r === 'object' && typeof clean.a === 'object' && ({}).polluted === undefined && !('polluted' in clean), 'C10 the next change replaces damaged data with a clean block (and nothing leaks into Object.prototype)', clean);
    ok(!errs.length, 'C11 no page error in part C', errs);
    await page.context().close();
  }

  // =====================================================================================================================
  // D. names that try to be markup, the voice setting, reduced motion, keyboard, sizes, the iPhone edition
  // =====================================================================================================================
  {
    const { page, errs } = await mk(); const k = kit(page), ev = k.ev;
    await k.boot();
    const ids = await ev(seed, T);
    await ev(() => { LIFEC.addHabit(D.lf, { n: '<img src=x onerror=__xss=1><b>x</b>', k: 'c', t: 5, u: '"<b x=1>' }, '2026-12-14'); LIFEC.addGoal(D.lf, { n: '<script>__xss=3</script>" autofocus onfocus="__xss=4', y: 2026, k: 'k' }, '2026-12-28'); save(); });
    await k.show(); await page.waitForTimeout(200);
    const inj = await ev(() => ({ xss: window.__xss, img: document.querySelectorAll('#app img').length, svgOnload: !![...document.querySelectorAll('#app svg')].find(s => s.hasAttribute('onload')), onfocus: document.querySelectorAll('#app [onfocus], #app [onerror]').length,
      scripts: document.querySelectorAll('#app script').length, shown: document.querySelector('.lf-habs').innerText.includes('<img src=x') && document.querySelector('.lf-goals').innerText.includes('<script>'), bold: document.querySelectorAll('.lf-habs .lf-nm b b').length }));
    ok(inj.xss === undefined && inj.img === 0 && !inj.svgOnload && inj.onfocus === 0 && inj.scripts === 0 && inj.shown && inj.bold === 0, 'D1 a habit name, a unit and a goal name that are markup stay text: nothing runs, no element or attribute is made', inj);
    const newH = await ev(() => D.lf.h[D.lf.h.length - 1].id);
    await k.tap('[data-lf="hedit"][data-lfi="' + newH + '"]'); await page.waitForTimeout(300);
    ok(await ev(() => document.getElementById('f1').value) === '<img src=x onerror=__xss=1><b>x</b>' && (await ev(() => window.__xss)) === undefined && await k.n('#shb img') === 0, 'D2 the edit sheet shows the same name back as text');
    await k.tap('#lfc'); await page.waitForTimeout(250);
    // voice
    await ev(() => { const c = JSON.parse(JSON.stringify(D.lf)); c.h = []; c.r = {}; D.lf = c; D.gen = 'm'; save(); render(); }); await page.waitForTimeout(250);
    const male = await k.txt('.lf-habs .lf-empty p'); const chipsM = await ev(() => [...document.querySelectorAll('.lf-chip[data-lf="preset"]')].length);
    ok(/ابدأ بعادة واحدة/.test(male) && /اختر من/.test(male) && !/ابدئي|اختاري/.test(male) && chipsM === 7, 'D3 with the masculine voice the hint speaks to him: «ابدأ بعادة واحدة، أو اختر من هذي الاقتراحات»', male);
    await ev(() => { D.gen = 'f'; save(); render(); }); await page.waitForTimeout(200);
    ok(/ابدئي بعادة واحدة/.test(await k.txt('.lf-habs .lf-empty p')), 'D4 and back to the feminine');
    await ev(seed, T); await ev(() => { LIFEC.addHabit(D.lf, { n: 'اكتبي يومياتك', k: 'k' }, '2026-12-14'); D.gen = 'm'; save(); render(); }); await page.waitForTimeout(250);
    ok(/اكتبي يومياتك/.test(await k.txt('.lf-habs')), 'D5 what she typed is shown as she typed it, whatever the voice (a name with a feminine command stays)', await k.txt('.lf-habs'));
    await ev(() => { D.gen = 'f'; save(); render(); });
    // reduced motion
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(100);
    await ev(() => go('m', 12)); await k.show(); await page.waitForTimeout(150);
    const rm = await ev(() => { const a = getComputedStyle(document.querySelector('.lf-rp')), b = getComputedStyle(document.querySelector('.lf-bar i')), c = getComputedStyle(document.querySelector('.lf-cb')); return { a: a.animationName, b: b.animationName, t: c.transitionDuration }; });
    ok(rm.a === 'none' && rm.b === 'none' && /^0s/.test(rm.t), 'D6 with «reduce motion» on the phone the ring and bars do not animate and nothing eases', rm);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await ev(() => { document.body.classList.add('nomo'); }); await page.waitForTimeout(80);
    ok(await ev(() => getComputedStyle(document.querySelector('.lf-rp')).animationName) === 'none', 'D7 with the app\'s own «الحركات» switch off (body.nomo) the ring does not animate either');
    await ev(() => { document.body.classList.remove('nomo'); });
    // keyboard
    await ev(() => go('m', 12)); await k.show(); await page.waitForTimeout(100);
    await page.focus('.lf-day[data-lfd="2026-12-27"]'); await page.keyboard.press('Space'); await page.waitForTimeout(200);
    ok(await ev(() => document.activeElement.getAttribute('data-lfd')) === '2026-12-27' && await k.attr('.lf-day[data-lfd="2026-12-27"]', 'aria-pressed') === 'true', 'D8 a day is picked with the keyboard and the focus stays on it after the redraw');
    await page.focus('[data-lf="done"][data-lfi="' + ids.h.w + '"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    ok(await ev(() => document.activeElement.getAttribute('data-lf') + ':' + document.activeElement.getAttribute('data-lfi')) === 'done:' + ids.h.w, 'D9 a check is toggled with Enter and keeps the focus');
    ok(await ev(() => [...document.querySelectorAll('.lf button')].every(b => b.type === 'button')) && await ev(() => [...document.querySelectorAll('button.lf-ck, .lf-sb, .lf-day, .lf-face, .lf-nav')].every(b => (b.getAttribute('aria-label') || b.textContent.trim()).length > 0)), 'D10 every button is a real button of type button with a name');
    ok(await ev(() => [...document.querySelectorAll('button.lf-ck')].every(b => b.hasAttribute('aria-pressed'))) && await ev(() => [...document.querySelectorAll('.lf-face')].every(b => b.hasAttribute('aria-pressed'))), 'D11 the checks and the faces are toggle buttons with aria-pressed (the check of a counter goal is only a picture, hidden from assistive tools)');
    ok(await ev(() => [...document.querySelectorAll('span.lf-ck')].every(b => b.getAttribute('aria-hidden') === 'true')), 'D11b a check that is only a picture is hidden from assistive tools');
    await ev(() => go('m', 12)); await k.show();
    // sizes on narrow phones
    for (const [w, h] of [[320, 640], [360, 740], [390, 844], [430, 932]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(250);
      await ev(() => { document.documentElement.style.scrollBehavior = 'auto'; });
      const m = await ev(() => {
        const bad = [], small = [];
        document.querySelectorAll('.lf-ck, .lf-sb, .lf-nav, .lf-chip, .lf-vl, .lf-nm, .lf-clr, .lf-back, .lf-tgl, .lf-addb, .lf-rs, .lf-ob, .lf-face, .lf-day').forEach(b => {
          const r = b.getBoundingClientRect(); if (r.width === 0) return;
          const isDay = b.classList.contains('lf-day'), isFace = b.classList.contains('lf-face');
          const narrow = innerWidth <= 320, minW = isDay ? (narrow ? 38 : 44) : isFace ? (narrow ? 43 : 44) : 44, minH = isDay ? 60 : isFace ? 60 : 44;
          if (r.width + 0.5 < minW || r.height + 0.5 < minH) small.push(b.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
        });
        const over = document.documentElement.scrollWidth > innerWidth + 1;
        const cards = [...document.querySelectorAll('.lf .card')].filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.className);
        return { over, small: small.slice(0, 6), cards };
      });
      ok(!m.over && m.cards.length === 0 && m.small.length === 0, 'D12 ' + w + ' px wide: nothing overflows sideways, every control is big enough', m);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    // the iPhone edition: no occasions screen, so its switch holds the goals and «لوحتي»
    await ev(() => { window.WEB = true; render(); }); await page.waitForTimeout(100);
    ok((await ev(() => [...document.querySelectorAll('.seg button')].map(b => b.textContent.trim()))).join('|') === 'الأهداف|لوحتي', 'D13 in the iPhone edition the switch holds الأهداف and لوحتي only');
    await ev(() => { window.WEB = false; render(); });
    ok(!errs.length, 'D14 no page error in part D', errs);
    await page.context().close();
  }

  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  await br.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
