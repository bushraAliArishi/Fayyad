// 1.18.0 arrangement of the screens: five places in the bar, a two-way switch inside الالتزامات and الخطة, the Settings home with one page per section,
// the Month groups that fold, and the same structure in all three looks (كلاسيك, مرسوم, زجاج) in day and night.
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

// every id that the old Settings screen had; each must still exist exactly once (the wiring is by id)
const OLD_IDS = 's3 s5 s6 s4 ss skn sknG sknd idn mol mo ptl pton ptn ptpick ptcur ptpk ptmode ptb gcard gnd hdl hd pn pset evhr evns evtst smst smask smopen smpt smpa smout mkal mka cst ce cim cokw rh rs'.split(' ');

(async () => {
  const br = await chromium.launch();
  const open = async (w, h, bridge) => {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh', hasTouch: true });
    await ctx.addInitScript(() => { window.__keepFold = 1; });
    if (bridge !== false) await ctx.addInitScript(H.fakeBridge, H.FX);
    const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
    await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(600);
    return { ctx, page, errs, ev: (f, a) => page.evaluate(f, a) };
  };
  const goto = async (A, r, t) => { await A.ev(x => go(x), r); await A.page.waitForTimeout(t || 200); };
  const wide = A => A.ev(() => document.documentElement.scrollWidth - window.innerWidth);

  // ---------- 1. the bar ----------
  const A = await open(390, 844); const { page, ev } = A;
  const nav = await ev(() => [...document.querySelectorAll('nav button[data-v]')].map(b => ({ v: b.dataset.v, t: (b.querySelector('span') || {}).textContent, svg: !!b.querySelector('svg.ic'), h: Math.round(b.getBoundingClientRect().height) })));
  ok(nav.map(x => x.v).join() === 'm,f,o,s,g', 'the bar has five places, in this order: الشهر، الالتزامات، الخطة، التحليل، الإعدادات', nav);
  ok(nav.map(x => x.t).join('|') === 'الشهر|الالتزامات|الخطة|التحليل|الإعدادات', 'and they are named so', nav.map(x => x.t));
  ok(nav.every(x => x.svg && x.h >= 44), 'each place has an icon and is 44 px tall or more', nav);
  ok(await ev(() => !document.getElementById('gear') && !!document.getElementById('eye')), 'the header has no gear any more (settings is a place in the bar); the eye stays');

  // ---------- 2. which place is lit ----------
  const LIT = { m: 'm', f: 'f', p: 'f', o: 'o', e: 'o', l: 'o', s: 's', g: 'g', 'g-pay': 'g', 'g-look': 'g', 'g-data': 'g', k: 'g' };
  for (const [r, want] of Object.entries(LIT)) {
    await goto(A, r, 150);
    const got = await ev(() => [...document.querySelectorAll('nav button.on')].map(b => b.dataset.v).join());
    ok(got === want, 'screen ' + r + ' lights the place ' + want + ' and only that one', got);
  }

  // ---------- 3. the switch inside الالتزامات (two sides) and الخطة (three sides since 1.24.0: الأهداف، المناسبات، لوحتي) ----------
  const seg = () => ev(() => {
    const s = document.querySelector('#app .seg'); if (!s) return null;
    return { first: s === document.getElementById('app').firstElementChild, role: s.getAttribute('role'), label: s.getAttribute('aria-label'), more: document.getElementById('app').children.length > 1,
      tabs: [...s.querySelectorAll('button')].map(b => ({ t: b.textContent, sel: b.getAttribute('aria-selected'), go: b.dataset.go, role: b.getAttribute('role'), h: Math.round(b.getBoundingClientRect().height) })) };
  });
  const lit = () => ev(() => [...document.querySelectorAll('nav button.on')].map(b => b.dataset.v).join());
  for (const [start, other, names, lab] of [['f', 'p', ['الثوابت', 'الأقساط والديون'], 'الالتزامات'], ['o', 'e', ['الأهداف', 'المناسبات', 'لوحتي'], 'الخطة']]) {
    await goto(A, start, 250);
    let s = await seg();
    ok(s && s.first && s.more && s.role === 'tablist' && s.label === lab && s.tabs.map(t => t.t).join('|') === names.join('|') && s.tabs.every(t => t.role === 'tab' && t.h >= 38), lab + ': the screen opens with a switch at the top (' + names.join(' / ') + ') above the screen itself', s);
    ok(s && s.tabs[0].sel === 'true' && s.tabs[1].sel === 'false' && s.tabs[0].go === start && s.tabs[1].go === other, lab + ': the first side is selected and each side knows its screen', s && s.tabs);
    await page.click('#app .seg button[data-go="' + other + '"]'); await page.waitForTimeout(300);
    s = await seg();
    ok((await ev(() => V)) === other && s && s.first && s.more && s.tabs[1].sel === 'true' && s.tabs[0].sel === 'false', lab + ': the second side opens its screen and the switch follows', s);
    ok((await lit()) === start, lab + ': the bar still lights the same place (' + start + ')', await lit());
    await page.goBack(); await page.waitForTimeout(250);
    ok((await ev(() => V)) === start, lab + ': the back button returns to the first side', await ev(() => V));
    await page.focus('#app .seg button[data-go="' + other + '"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
    ok((await ev(() => V)) === other, lab + ': the switch works from the keyboard (Enter on a focused side)');
  }
  // 1.24.0: the third side of the plan group, «لوحتي»
  await goto(A, 'o', 250);
  await page.click('#app .seg button[data-go="l"]'); await page.waitForTimeout(300);
  {
    const s3 = await seg();
    ok((await ev(() => V)) === 'l' && s3 && s3.first && s3.more && s3.tabs.length === 3 && s3.tabs[2].sel === 'true' && s3.tabs[0].sel === 'false' && s3.tabs[1].sel === 'false' && s3.tabs[2].go === 'l', 'الخطة: the third side opens «لوحتي» and the switch follows', s3);
    ok((await lit()) === 'o', 'الخطة: on «لوحتي» the bar still lights the plan place', await lit());
    ok(await ev(() => document.getElementById('fab').style.display === 'none' && document.title.includes('لوحتي')), 'الخطة: «لوحتي» has its own title and no add button');
    await page.goBack(); await page.waitForTimeout(250);
    ok((await ev(() => V)) === 'o', 'الخطة: the back button leaves «لوحتي» for the goals', await ev(() => V));
    await page.focus('#app .seg button[data-go="l"]'); await page.keyboard.press('Space'); await page.waitForTimeout(250);
    ok((await ev(() => V)) === 'l', 'الخطة: «لوحتي» opens from the keyboard (Space on the focused side)');
    await ev(() => { location.hash = '#l'; }); await page.waitForTimeout(200);
    ok((await ev(() => V)) === 'l' && (await lit()) === 'o', 'the address #l opens «لوحتي» and the plan place is lit');
  }
  for (const r of ['m', 's', 'g']) { await goto(A, r, 150); ok(await ev(() => !document.querySelector('#app .seg')), 'no switch on ' + r + ' (it belongs to the two places that hold two screens)'); }

  // ---------- 4. the Settings home and its pages ----------
  await goto(A, 'g', 250);
  const want = await ev(() => MORE.SEC.filter(s => MORE.valid(s.id)).map(s => s.id));
  const hub = await ev(ids => ({
    rows: [...document.querySelectorAll('#mh button.mr')].map(b => ({ go: b.dataset.go, t: b.querySelector('.mt b').textContent, small: (b.querySelector('.mt small') || {}).textContent || '', h: Math.round(b.getBoundingClientRect().height), dz: b.classList.contains('dz') })),
    heads: [...document.querySelectorAll('#mh h2.mgh')].map(h => ({ t: h.textContent, sr: h.classList.contains('sr') })),
    ver: (document.querySelector('#mh .mver') || {}).textContent || '', sgb: !!document.getElementById('sgb'),
    shown: ids.filter(i => { const e = document.getElementById(i); return e && e.getClientRects().length > 0; })
  }), OLD_IDS);
  ok(hub.rows.map(r => r.go.slice(2)).join() === want.filter(i => i !== 'danger').concat('danger').join(), 'the list has one row for every page this build offers, the destructive one last', { rows: hub.rows.map(r => r.go), want });
  ok(hub.rows.length >= 8 && hub.rows.every(r => r.t && r.h >= 44), 'each row has a name and is 44 px tall or more', hub.rows.map(r => [r.go, r.h]));
  ok(hub.rows.filter(r => !r.dz).every(r => r.small && r.small.length < 60), 'every row says in one short line what is set now', hub.rows.map(r => [r.go, r.small]));
  ok(hub.rows[hub.rows.length - 1].dz && hub.rows[hub.rows.length - 1].go === 'g-danger', 'the delete-everything row is last and marked');
  ok(hub.heads.length === 3 && hub.heads[0].sr && !hub.heads[1].sr && !hub.heads[2].sr, 'three groups; the first heading is spoken but not drawn (the list starts where the other screens start)', hub.heads);
  ok(/الإصدار/.test(hub.ver) && !hub.sgb, 'the version sits at the bottom of the list and there is no back bar on the list', hub.ver);
  ok(hub.shown.length === 0, 'no setting control is drawn on the list itself', hub.shown);
  const counts = await ev(ids => ids.map(i => [i, document.querySelectorAll('[id="' + i + '"]').length]).filter(x => x[1] !== 1), OLD_IDS);
  ok(counts.length === 0, 'every id of the old Settings screen still exists exactly once (all wiring is by id)', counts);
  ok(await ev(() => ['sg-pay', 'sg-look', 'sg-priv', 'sg-data', 'sg-danger'].every(i => document.getElementById(i))), 'the sections keep their ids (#sg-pay, #sg-look, ...)');

  for (const id of want) {
    await goto(A, 'g', 150);
    await page.click('#mh button.mr[data-go="g-' + id + '"]'); await page.waitForTimeout(300);
    const pg = await ev(i => ({ V, SG, back: !!document.getElementById('sgb'), vis: [...document.querySelectorAll('[data-sgs]')].filter(s => !s.hidden && s.getClientRects().length > 0).map(s => s.dataset.sgs), head: ((document.querySelector('[data-sgs="' + i + '"] h2.sgh') || {}).textContent || '').trim(), hub: !!document.getElementById('mh'), top: window.scrollY, hash: location.hash }), id);
    ok(pg.V === 'g' && pg.SG === id && pg.hash === '#g-' + id && pg.back && !pg.hub && pg.vis.join() === id, 'row ' + id + ': opens its own page (only that section drawn, a back bar on top, its own address)', pg);
    ok(pg.head === (await ev(i => MORE.title(i), id)), 'row ' + id + ': the page heading is the row name', pg.head);
    ok((await wide(A)) <= 0, 'row ' + id + ': no horizontal scroll');
    await page.goBack(); await page.waitForTimeout(250);
    ok(await ev(() => V === 'g' && !SG && !!document.getElementById('mh') && !document.getElementById('sgb')), 'row ' + id + ': the back button returns to the list');
  }
  await goto(A, 'g-look', 250);
  await page.click('#sgb button.sgbk'); await page.waitForTimeout(300);
  ok(await ev(() => V === 'g' && !SG && !!document.getElementById('mh')), 'the bar on a page has a back button («الإعدادات») that returns to the list');
  await ev(() => { location.hash = '#g-bogus'; }); await page.waitForTimeout(250);
  ok(await ev(() => V === 'g' && !SG && !!document.getElementById('mh')), 'an unknown page address (#g-bogus) falls back to the list');
  await ev(() => { location.hash = '#g-data'; }); await page.waitForTimeout(250);
  ok(await ev(() => V === 'g' && SG === 'data' && !document.getElementById('mh')), 'a link straight to a page (#g-data) opens that page');
  await ev(() => { location.hash = '#sg'; }); await page.waitForTimeout(250);
  ok(await ev(() => V === 'm'), 'a hash that is only part of a route name (#sg) opens the Month, not a blank screen', await ev(() => V));

  // a page opens at its top; the list too
  await goto(A, 'g-look', 250); await ev(() => window.scrollTo(0, 600)); await page.waitForTimeout(100);
  await goto(A, 'g', 250);
  ok((await ev(() => window.scrollY)) === 0, 'coming back to the list shows its top');
  await goto(A, 'g-look', 250);
  ok((await ev(() => window.scrollY)) === 0, 'opening a page shows its top');

  // what she changes on a page shows on the list
  await goto(A, 'g-priv', 250); await page.click('#hd'); await page.waitForTimeout(300);
  await goto(A, 'g', 250);
  const sm = await ev(() => (document.querySelector('#mh button[data-go="g-priv"] small') || {}).textContent);
  ok(/الأرقام مخفية/.test(sm || ''), 'hiding the numbers on the privacy page shows on its row of the list', sm);
  await goto(A, 'g-priv', 250); await page.click('#hd'); await page.waitForTimeout(300);
  ok(await ev(() => !D.hide), 'and back off again');

  // ---------- 5. Month: the groups fold ----------
  await goto(A, 'm', 400);
  const FG = () => ev(() => [...document.querySelectorAll('#app .gh[data-cap]')].map(h => {
    let n = h.nextElementSibling, shown = 0, hid = 0;
    while (n && !n.classList.contains('ge') && !(n.classList.contains('gh') && n.dataset.cap)) { if (getComputedStyle(n).display === 'none') hid++; else shown++; n = n.nextElementSibling; }
    return { id: h.dataset.cap, done: h.dataset.done === '1', fold: h.classList.contains('fold'), exp: h.querySelector('.gt').getAttribute('aria-expanded'), shown, hid, cap: !!(n && n.classList.contains('ge')) && getComputedStyle(n).display === 'none' };
  }));
  const bar = () => ev(() => { const b = document.querySelector('#app .gtb'); return b ? { t: b.querySelector('.mut').textContent, btn: b.querySelector('button').textContent } : null; });
  let g = await FG(), tb = await bar();
  const nDone = g.filter(x => x.done).length;
  ok(g.length >= 3 && nDone >= 1 && nDone < g.length, 'the Month has groups, some paid up and some not (the case the folding is for)', { n: g.length, nDone });
  ok(tb && tb.t.includes(String(g.length)) && tb.t.includes(nDone + ' مكتملة') && tb.btn === 'توسيع الكل', 'one line above the groups counts them and the paid-up ones, with a button to open all', tb);
  ok(g.every(x => x.fold === x.done && x.exp === (x.done ? 'false' : 'true')), 'the first time the month shows, paid-up groups are folded and the others open', g.map(x => [x.id, x.done, x.fold]));
  ok(g.filter(x => x.fold).every(x => x.shown === 0 && x.hid >= 1 && x.cap) && g.filter(x => !x.fold).every(x => x.hid === 0 && x.shown >= 1), 'a folded group hides its rows and its closing cap; an open one shows them', g.map(x => [x.id, x.shown, x.hid]));
  ok(await ev(() => [...document.querySelectorAll('#app .gh.fold')].every(h => h.querySelector('.gn b') && h.querySelector('.gp') && h.getClientRects().length > 0)), 'a folded group still shows its name, the amount paid and the bar');

  const f0 = g.find(x => x.fold).id;
  await page.click('#app .gh[data-cap="' + f0 + '"] .gt'); await page.waitForTimeout(250);
  g = await FG(); let x0 = g.find(x => x.id === f0);
  ok(!x0.fold && x0.exp === 'true' && x0.shown >= 1 && x0.hid === 0, 'a tap on a folded group opens it', x0);
  ok(g.filter(x => x.id !== f0).every(x => x.fold === x.done), 'and touches no other group');
  await page.click('#app .gh[data-cap="' + f0 + '"] .gt'); await page.waitForTimeout(250);
  g = await FG(); x0 = g.find(x => x.id === f0);
  ok(x0.fold && x0.exp === 'false' && x0.shown === 0, 'a second tap folds it again', x0);

  await page.click('#app .gh[data-cap="' + f0 + '"] .gc'); await page.waitForTimeout(300);
  ok(await ev(() => !!document.querySelector('.sh.on')), 'the pencil on a folded group still opens its limit sheet');
  await ev(() => closeSh()); await page.waitForTimeout(250);
  g = await FG(); x0 = g.find(x => x.id === f0);
  ok(x0.fold, 'and the pencil does not open or fold the group', x0);

  await page.click('#app .gtb .gta'); await page.waitForTimeout(250);
  g = await FG(); tb = await bar();
  ok(g.every(x => !x.fold && x.hid === 0) && tb.btn === 'طي الكل', 'the button opens every group and then reads «طي الكل»', tb);
  await page.click('#app .gtb .gta'); await page.waitForTimeout(250);
  g = await FG(); tb = await bar();
  ok(g.every(x => x.fold && x.exp === 'false') && tb.btn === 'توسيع الكل', 'and a second tap folds every group, the button reads «توسيع الكل» again', tb);

  // what she opens by hand stays open while the page redraws; leaving the Month and coming back starts from the paid-up groups again
  await page.click('#app .gh[data-cap="' + f0 + '"] .gt'); await page.waitForTimeout(250);
  await ev(() => render()); await page.waitForTimeout(250);
  g = await FG(); ok(!g.find(x => x.id === f0).fold, 'a group she opened stays open when the page redraws');
  await goto(A, 's', 250); await goto(A, 'm', 400);
  g = await FG(); ok(g.every(x => x.fold === x.done), 'leaving the Month and coming back folds the paid-up groups again', g.map(x => [x.id, x.done, x.fold]));

  // a folded group that stops being paid up opens by itself
  const tk = await ev(() => {
    const h = document.querySelector('#app .gh.fold'); if (!h) return null;
    let n = h.nextElementSibling; while (n && !n.classList.contains('ge')) { const b = n.querySelector && n.querySelector('.ck[aria-pressed="true"]'); if (b) { const id = h.dataset.cap; b.click(); return id; } n = n.nextElementSibling; }
    return 'none';
  });
  await page.waitForTimeout(400);
  g = await FG(); const xr = g.find(x => x.id === tk);
  ok(tk && tk !== 'none' && xr && !xr.done && !xr.fold && xr.hid === 0, 'a paid-up group that is folded opens by itself when one of its items is taken off «paid»', { tk, xr });

  // what she folds by hand stays folded when the page redraws, also a group that still has open items (only a paid-up group that stops being paid up opens by itself)
  await goto(A, 's', 250); await goto(A, 'm', 400);
  g = await FG(); const o0 = (g.find(x => !x.done) || {}).id;
  await page.click('#app .gh[data-cap="' + o0 + '"] .gt'); await page.waitForTimeout(250);
  g = await FG(); ok(o0 && g.find(x => x.id === o0).fold, 'a tap folds a group that still has open items', g.map(x => [x.id, x.done, x.fold]));
  await ev(() => render()); await page.waitForTimeout(250);
  g = await FG(); ok(g.find(x => x.id === o0).fold, 'and it stays folded when the page redraws, because she folded it', g.map(x => [x.id, x.done, x.fold]));
  await goto(A, 's', 250); await goto(A, 'm', 400);
  await page.click('#app .gtb .gta'); await page.waitForTimeout(250);
  await page.click('#app .gtb .gta'); await page.waitForTimeout(250);
  g = await FG(); ok(g.some(x => !x.done) && g.every(x => x.fold), 'the button that folds every group folds the ones with open items too', g.map(x => [x.id, x.done, x.fold]));
  await ev(() => render()); await page.waitForTimeout(250);
  g = await FG(); ok(g.every(x => x.fold), 'and they stay folded when the page redraws', g.map(x => [x.id, x.done, x.fold]));

  // the month card of numbers moved to the analysis: the Month no longer repeats it
  const txt = await ev(() => document.getElementById('app').innerText);
  ok(!/مخطط مقابل هدف تقسيمتك/.test(txt) && !/توزيع المصروف حسب النوع/.test(txt), 'the Month no longer carries the split strip or the donut');
  await goto(A, 's', 300);
  const an = await ev(() => [...document.querySelectorAll('#app .card h3')].map(h => h.textContent));
  ok(/توزيع المصروف حسب النوع/.test(an[0] || '') && an.some(t => /تقسيمة الراتب/.test(t)), 'the analysis opens with the donut, and keeps the salary split', an.slice(0, 3));
  ok(A.errs.length === 0, 'no errors in the run so far', A.errs);

  // ---------- 6. the same structure in the three looks, day and night, at three widths ----------
  const probe = () => {
    const vw = innerWidth, out = [];
    const scroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
    document.querySelectorAll('#app *, nav *').forEach(el => {
      if (el.closest('svg') || el.closest('.kzs')) return;
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      if ((r.right > vw + 1 || r.left < -1) && !scroller(el)) out.push((el.tagName + '.' + (typeof el.className === 'string' ? el.className : '')).slice(0, 36));
    });
    return { sw: document.documentElement.scrollWidth, vw, out: [...new Set(out)].slice(0, 4) };
  };
  // the top of each new control must be reachable: the header must not paint over it
  const reach = sel => ev(s => {
    window.scrollTo(0, 0); const e = document.querySelector(s); if (!e) return 'missing';
    const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 20));
    return t && (e === t || e.contains(t) || t.contains(e)) ? 'ok' : (t ? t.tagName + '.' + t.className : 'none');
  }, sel);
  const LOOKS = [['', 'كلاسيك'], ['drawn', 'مرسوم'], ['glass', 'زجاج']];
  for (const [w, h] of [[320, 640], [360, 740], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const [sk, name] of LOOKS) for (const th of ['light', 'dark']) {
      await ev(([k, t]) => { D.skin = k; save(); __setDark(t === 'dark'); render(); }, [sk, th]); await page.waitForTimeout(250);
      const tag = w + ' ' + name + ' ' + th;
      const bad = [];
      for (const r of ['m', 'f', 'p', 'o', 'e', 's', 'g', 'g-look', 'g-pay']) {
        await goto(A, r, 160);
        const p = await ev(probe);
        if (p.sw > p.vw || p.out.length) bad.push([r, p]);
      }
      ok(bad.length === 0, tag + ': Month, both sides of both switches, analysis, the settings list and two pages fit the screen', bad);
      await goto(A, 'f', 200); const r1 = await reach('#app .seg button'); await goto(A, 'g', 200); const r2 = await reach('#mh button.mr'); await goto(A, 'g-look', 200); const r3 = await reach('#sgb button');
      ok(r1 === 'ok' && r2 === 'ok' && r3 === 'ok', tag + ': the switch, the first row of the list and the back button can be tapped (nothing paints over them)', [r1, r2, r3]);
      const nb = await ev(() => [...document.querySelectorAll('nav button')].map(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.left >= -1 && r.right <= innerWidth + 1; }));
      ok(nb.length === 5 && nb.every(Boolean), tag + ': five bar buttons, each 44 px or more and fully on screen', nb);
    }
  }
  await ev(() => { D.skin = ''; save(); __setDark(false); render(); });
  ok(A.errs.length === 0, 'no errors in any look', A.errs);
  await A.ctx.close();

  // ---------- 7. a wide screen (the rail) ----------
  const W = await open(1024, 768);
  await goto(W, 'f', 300);
  const rail = await W.ev(() => { const n = document.querySelector('nav').getBoundingClientRect(), s = document.querySelector('#app .seg').getBoundingClientRect(), a = document.getElementById('app').getBoundingClientRect(); return { n: [n.left, n.right], s: [s.left, s.right], a: [a.left, a.right], btn: document.querySelectorAll('nav button').length }; });
  ok(rail.btn === 5 && rail.s[1] <= rail.n[0] + 1 && rail.s[0] >= 0 && rail.a[1] <= rail.n[0] + 1, 'wide screen: five rail buttons and the switch sits beside the rail, never under it', rail);
  await goto(W, 'g', 300);
  const rh = await W.ev(() => { const l = document.querySelector('#mh .ml').getBoundingClientRect(), n = document.querySelector('nav').getBoundingClientRect(); return { l: [l.left, l.right], n: [n.left, n.right], w: l.width }; });
  ok(rh.l[1] <= rh.n[0] + 1 && rh.l[0] >= 0 && rh.w <= 721, 'wide screen: the settings list is one column beside the rail (720 px at most)', rh);
  ok(W.errs.length === 0, 'wide screen: no errors', W.errs);
  await W.ctx.close();

  // ---------- 8. in a plain browser there is no phone behind the page: the pages that need one are not offered ----------
  const P = await open(390, 844, false);
  const pv = await P.ev(() => ({ rows: [...document.querySelectorAll('#mh')].length, valid: ['pay', 'look', 'priv', 'data', 'danger', 'mk', 'ai'].map(i => [i, MORE.valid(i)]) }));
  await goto(P, 'g', 250);
  const prow = await P.ev(() => [...document.querySelectorAll('#mh button.mr')].map(b => b.dataset.go.slice(2)));
  ok(prow.includes('pay') && prow.includes('look') && prow.includes('priv') && prow.includes('data') && prow.includes('danger') && !prow.includes('mk') && !prow.includes('ai'), 'plain browser: the list has the pages that work here and not the gold or assistant pages', prow);
  await goto(P, 'g-mk', 250);
  ok(await P.ev(() => V === 'g' && !SG && !!document.getElementById('mh')), 'plain browser: a link to a page that is not offered (#g-mk) opens the list', pv.valid);
  await goto(P, 'g-pay', 250);
  ok(await P.ev(() => SG === 'pay' && !!document.getElementById('s3')), 'plain browser: the salary page works');
  ok(P.errs.length === 0, 'plain browser: no errors', P.errs);
  await P.ctx.close();

  // ---------- 9. nothing that the page draws sits above the bar or the + button ----------
  // (the invisible tap layer of a group header on the Month screen once did: a tap meant for the + button or for a place in the bar toggled a group)
  const Z = await open(390, 844);
  const hit = () => Z.ev(() => {
    const out = [], f = document.getElementById('fab');
    const topAt = el => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); };
    const name = e => e ? e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0] : 'nothing';
    if (f && getComputedStyle(f).display !== 'none') { const e = topAt(f); if (!e || !e.closest('#fab')) out.push('+ <- ' + name(e)); }
    document.querySelectorAll('nav button[data-v]').forEach(b => { const e = topAt(b); if (!e || e.closest('nav button') !== b) out.push(b.dataset.v + ' <- ' + name(e)); });
    return out;
  });
  for (const r of ['m', 'f', 'o', 's', 'g-look']) {
    await goto(Z, r, 300);
    const total = await Z.ev(() => document.documentElement.scrollHeight - innerHeight);
    const bad = []; let steps = 0;
    for (let y = 0; y <= total + 80; y += 40) { steps++; await Z.ev(y => scrollTo(0, y), y); await Z.page.waitForTimeout(30); const h = await hit(); if (h.length) bad.push(y + ': ' + h.join(', ')); }
    ok(bad.length === 0 && steps >= 3, 'screen ' + r + ': scrolling down the whole page (' + steps + ' stops), the + button and each place of the bar stay the top thing at their own spot', bad.slice(0, 4));
  }
  ok(Z.errs.length === 0, 'the scroll check ran without errors', Z.errs);
  await Z.ctx.close();

  // ---------- 11. text can be read: every look, day and night, on the pages that hold fields and on the add sheet ----------
  // (night is switched the way the phone does it: __setDark sets data-theme. The paste box for bank messages once had dark text on a dark fill in مرسوم at night.)
  const contrast = () => {
    const parse = s => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(parseFloat); return { c: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 }; };
    const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    // the colours behind an element: a solid layer (or, on a see-through one, the page colours behind it, worst case of the glow colours of the glass look); null when a picture or gradient is behind it
    const cssCol = n => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;background:var(' + n + ')'; document.body.appendChild(d); const b = parse(getComputedStyle(d).backgroundColor); d.remove(); return b && b.a > 0 ? b.c : null; };
    const mix = (t, b) => t.c.map((v, i) => v * t.a + b[i] * (1 - t.a));
    const under = el => {
      // what is painted behind the element at its centre, top to bottom as the browser stacks it: that includes a band behind a bar that is not its parent
      let r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cy < 0 || cy > innerHeight - 1 || cx < 0 || cx > innerWidth - 1) { el.scrollIntoView({ block: 'center' }); r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
      const stack = document.elementsFromPoint(cx, cy), at = stack.indexOf(el); if (at < 0) return null;
      const layers = []; let solid = null, root = false;
      for (let k = at; k < stack.length; k++) {
        const p = stack[k], cs = getComputedStyle(p); if (cs.backgroundImage !== 'none') return null;
        const b = parse(cs.backgroundColor); if (!b || b.a === 0) continue;
        if (b.a === 1) { solid = b.c; root = p === document.documentElement || p === document.body; break; } layers.push(b);
      }
      const bases = solid ? [solid] : [cssCol('--bg') || [255, 255, 255]];
      if (!solid || root) for (const n of ['--g1', '--g2', '--g3']) { const c = cssCol(n); if (c) bases.push(c); }
      return bases.map(base => { let c = base; for (let i = layers.length - 1; i >= 0; i--) c = mix(layers[i], c); return c; });
    };
    const bad = []; let seen = 0;
    document.querySelectorAll('#app *, .sh *').forEach(el => {
      if (el.closest('svg') || el.closest('[hidden]') || el.closest('.sh:not(.on)')) return;
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1) || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
      if (!own || (el.tagName === 'INPUT' && /^(checkbox|radio|range|color|hidden|file)$/.test(el.type))) return;
      const fg = parse(cs.color); const bg = under(el); if (!fg || fg.a < 1 || !bg) return;
      seen++;
      const q = Math.min(...bg.map(b => ratio(fg.c, b))); if (q < 3) bad.push((el.tagName + '.' + String(el.className).split(' ')[0] + '#' + el.id).slice(0, 30) + ' ' + q.toFixed(1));
    });
    return { bad: [...new Set(bad)].slice(0, 5), seen };
  };
  const T = await open(390, 844);
  for (const [sk, name] of LOOKS) for (const th of ['light', 'dark']) {
    await T.ev(([k, t]) => { D.skin = k; save(); __setDark(t === 'dark'); render(); }, [sk, th]); await T.page.waitForTimeout(250);
    const found = []; let total = 0;
    for (const r of ['m', 'f', 'p', 'o', 'e', 's', 'g', 'g-pay', 'g-sms', 'g-ev', 'g-ai', 'g-data', 'g-priv', 'g-look', 'g-voice', 'g-danger']) {
      await goto(T, r, 250); const c = await T.ev(contrast); total += c.seen; if (c.bad.length) found.push([r, c.bad]);
    }
    await goto(T, 'm', 250); await T.ev(() => document.getElementById('fab').click()); await T.page.waitForTimeout(500);
    const c = await T.ev(contrast); total += c.seen; if (c.bad.length) found.push(['+', c.bad]);
    ok(found.length === 0 && total > 60, name + ' ' + th + ': text and fields on every screen, the settings pages and the add sheet read at 3:1 or better (' + total + ' checked; on a see-through surface the worst of the page colours behind it counts; text over a picture or gradient is left out)', found);
    await T.ev(() => { const o = document.querySelector('.sh.on'); if (o) o.classList.remove('on'); });
  }
  await T.ev(() => { D.skin = ''; save(); __setDark(false); render(); });
  ok(T.errs.length === 0, 'the reading check ran without errors', T.errs);
  await T.ctx.close();

  // ---------- 10. the iPhone edition (the page marks itself with WEB): no occasions side, which cannot remind there; the plan switch keeps the goals and «لوحتي» (1.24.0) ----------
  const I = await open(390, 844);
  await I.ev(() => { window.WEB = {}; });
  await goto(I, 'o', 250);
  const iw = await I.ev(() => ({ seg: [...document.querySelectorAll('#app .seg button')].map(b => b.dataset.go).join(), v: V, goals: !!document.querySelector('#app .card') }));
  ok(iw.seg === 'o,l' && iw.v === 'o' && iw.goals, 'iPhone edition: the plan screen has a switch with the goals and «لوحتي» only (no switch to the occasions)', iw);
  await goto(I, 'f', 250);
  const iw2 = await I.ev(() => [...document.querySelectorAll('#app .seg button')].map(b => b.dataset.go).join());
  ok(iw2 === 'f,p', 'iPhone edition: the commitments screen keeps its own switch (ثوابت, أقساط)', iw2);
  // without the phone the iPhone edition builds nothing for the reminders page (evSettingsHtml returns ''): the list must not offer a page that opens empty
  await I.ev(() => { window.evSettingsHtml = function () { return ''; }; });
  await goto(I, 'g', 250);
  const irow = await I.ev(() => [...document.querySelectorAll('#mh button.mr')].map(b => b.dataset.go.slice(2)));
  ok(irow.includes('pay') && irow.includes('look') && !irow.includes('ev'), 'iPhone edition: the list does not offer the reminders page, which would open empty', irow);
  await goto(I, 'g-ev', 250);
  ok(await I.ev(() => V === 'g' && !SG && !!document.getElementById('mh')), 'iPhone edition: a link to the reminders page (#g-ev) opens the list');
  ok(I.errs.length === 0, 'iPhone edition: no errors', I.errs);
  await I.ctx.close();

  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
