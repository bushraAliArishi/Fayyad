// 1.13.0: a box is a line of the month. A tick on a goal's box (and on an occasion's box) shows in that month's items on the Month page,
// counts in the month's numbers, can be changed or removed from there, follows the closed-month rule, and the same box without a limit
// is in every occasion's sheet. Her own case first: 500 put in January for "تخرج اسما" must be among January's items.
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(H.NOW));
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
  const ev = (f, a) => page.evaluate(f, a);
  const boot = async () => { await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500); };
  const tap = sel => ev(s => document.querySelector(s).click(), sel);
  const sheetOn = () => ev(() => document.getElementById('sh').classList.contains('on'));
  const month = async m => { await ev(m => { go('m', m); }, m); await page.waitForSelector('#app .it'); await page.waitForTimeout(700); };
  const goalsPage = async () => { await ev(() => { save(); go('o', M); render(); }); await page.waitForTimeout(900); };
  const evPageGo = async () => { await ev(() => { go('e', M); }); await page.waitForSelector('#evq'); await page.waitForTimeout(700); };
  const chipG = (i, y, m) => '[data-gk="g:' + i + '|' + y + '|' + m + '"]';
  const chipE = (k, y, m) => '[data-gk="e:' + k + '|' + y + '|' + m + '"]';
  const toast = () => ev(() => [...document.querySelectorAll('#fxt .fxm')].map(e => e.textContent).join(' | '));
  /* a line of the month page by (part of) its name */
  const line = n => ev(n => {
    const e = [...document.querySelectorAll('#app .it')].filter(x => x.querySelector('.nm b').textContent.includes(n))[0];
    if (!e) return null;
    let g = e.previousElementSibling; while (g && !g.classList.contains('gh')) g = g.previousElementSibling;
    return { t: e.innerText.replace(/\s+/g, ' '), p: e.classList.contains('p'), am: e.querySelector('.am').textContent.trim(), t1: e.querySelector('.ck').getAttribute('data-t'), e1: e.querySelector('.nm').getAttribute('data-e'),
      aria: e.querySelector('.ck').getAttribute('aria-label'), pressed: e.querySelector('.ck').getAttribute('aria-pressed'), grp: g ? g.textContent.replace(/\s+/g, ' ').trim() : '', svg: !!e.querySelector('.nm b svg'), tag: (e.querySelector('.tag') || {}).textContent || '', h: e.getBoundingClientRect().height };
  }, n);
  const lineCount = () => ev(() => document.querySelectorAll('#app .it').length);
  const paid = m => ev(m => tot(m).paid, m);
  const rem = m => ev(m => tot(m).rem, m);

  // ---------- 1. her own case: a goal from 1.12.0 with 500 ticked in January ----------
  await boot();
  const base12 = await ev(() => ({ paid: tot(12).paid, plan: tot(12).plan, rem: tot(12).rem, sv: savings() }));
  await ev(() => { D.goals = [{ n: 'تخرج اسما', b: '', p: 2000, u: '', td: '', done: 0, mo: 500, k: { '2026-12': 500 } }]; save(); });
  await month(12);
  const l1 = await line('تخرج اسما');
  ok(l1 && l1.t.includes('هدف: تخرج اسما') && l1.am === '500' && l1.p && l1.pressed === 'true', 'January (pay period 12) now has the goal among its items: "هدف: تخرج اسما", 500, paid', l1);
  ok(l1 && l1.t.includes('دخل الصندوق') && l1.tag === 'ادخار' && l1.grp.includes('الادخار') && l1.svg, 'it says the money went into the box, is a saving, sits in the «الادخار» group and carries the box icon', l1);
  ok(l1 && l1.t1 === 'b|g:0' && l1.e1 === 'b|g:0' && l1.aria === 'تعديل مبلغ هدف: تخرج اسما' && l1.h >= 44, 'its buttons are for the box (not for ticking paid), labelled for a screen reader, and big enough to tap', l1);
  const after12 = await ev(() => ({ paid: tot(12).paid, plan: tot(12).plan, rem: tot(12).rem, sv: savings() }));
  ok(after12.paid === base12.paid + 500 && after12.plan === base12.plan + 500 && after12.rem === base12.rem - 500 && after12.sv === base12.sv + 500, 'the month\'s paid, planned and remaining numbers all carry the 500, and her saved total grew by 500', { base12, after12 });
  ok((await ev(() => document.querySelector('#app .big [data-c]').dataset.c)) == after12.rem, 'the big "remaining" number at the top of the page is the new remaining');
  await month(11);
  ok((await line('تخرج اسما')) === null, 'another month (the current one) has no such line');
  ok(await ev(() => !('2026-12' in {}) && D.goals[0].k['2026-12'] === 500 && Object.keys(D.goals[0]).sort().join() === 'b,done,k,mo,n,p,td,u'), 'the goal in the data is exactly as 1.12.0 saved it (nothing was written into it by looking)');

  // ---------- 2. tick on the goals page → the line; change it from the month page; remove it ----------
  await ev(() => { D.goals[0].k = {}; save(); });
  await goalsPage();
  await tap(chipG(0, 2026, 12)); await page.waitForTimeout(800);
  ok((await toast()).includes('انضاف 500 لبنود يناير'), 'ticking says where the money went: "انضاف 500 لبنود يناير"', await toast());
  await month(12);
  ok((await line('تخرج اسما')) && (await paid(12)) === base12.paid + 500, 'the tick made a line in January');
  await ev(() => document.querySelector('#app .it .nm[data-e="b|g:0"]').click()); await page.waitForTimeout(450);
  const s2 = await ev(() => ({ on: document.getElementById('sh').classList.contains('on'), h: document.querySelector('#shb h3').textContent, v: document.getElementById('f1').value, note: [...document.querySelectorAll('#shb .mut')].map(x => x.textContent).join(' '), rm: !!document.getElementById('gkr') }));
  ok(s2.on && s2.h.includes('تخرج اسما') && s2.h.includes('يناير') && s2.h.includes('2027') && s2.v === '500' && s2.rm && s2.note.includes('يظهر في بنود يناير كبند ادخار'), 'tapping the line opens that month of the box: the goal, "يناير 2027", 500, a remove button, and a note on where it shows', s2);
  await page.fill('#f1', '700'); await page.press('#f1', 'Enter'); await page.waitForTimeout(900);
  const l2 = await line('تخرج اسما');
  ok(!(await sheetOn()) && l2 && l2.am === '700' && (await paid(12)) === base12.paid + 700 && (await ev(() => D.goals[0].k['2026-12'] === 700)), 'a new amount from the month page changes the line, the month and the box (700)', l2);
  await ev(() => document.querySelector('#app .it .ck[data-t="b|g:0"]').click()); await page.waitForTimeout(450);
  ok(await sheetOn() && await ev(() => document.querySelector('#shb h3').textContent.includes('تخرج اسما')), 'the circle of the line opens the same sheet (it never marks the line unpaid)');
  await page.click('#gkr'); await page.waitForTimeout(900);
  ok((await line('تخرج اسما')) === null && (await paid(12)) === base12.paid && (await ev(() => Object.keys(D.goals[0].k).length === 0 && GB.bal(D.goals[0]) === 0)), 'remove takes the line out of the month and the money out of the box');
  ok((await ev(() => savings())) === base12.sv, 'and her saved total is back to what it was');

  // ---------- 3. a closed month: a tick can be added, never changed or removed ----------
  await goalsPage();
  const before3 = await ev(() => ({ paid: tot(3).paid, sv: savings() }));
  await tap(chipG(0, 2026, 3)); await page.waitForTimeout(450);
  const s3 = await ev(() => ({ on: document.getElementById('sh').classList.contains('on'), note: [...document.querySelectorAll('#shb .mut')].map(x => x.textContent).join(' '), v: document.getElementById('f1').value }));
  ok(s3.on && s3.note.includes('الشهر مقفل') && s3.note.includes('وبعدها ما يتعدل ولا ينشال'), 'a month that is over does not tick in one tap: its sheet opens and says it is closed and what that means', s3);
  await page.fill('#f1', '400'); await page.click('#gks'); await page.waitForTimeout(900);
  ok(await ev(() => D.goals[0].k['2026-3'] === 400) && (await paid(3)) === before3.paid + 400 && (await ev(() => savings())) === before3.sv + 400, 'adding a tick to a closed month is allowed: March (closed) now carries 400 as paid');
  await tap(chipG(0, 2026, 3)); await page.waitForTimeout(450);
  ok(!(await sheetOn()) && (await toast()).includes('هذا الشهر مقفل: المبلغ اللي دخل الصندوق فيه ما يتعدل ولا ينشال') && await ev(() => D.goals[0].k['2026-3'] === 400), 'a tick that is already in a closed month is not opened: a toast says it is locked, nothing changes');
  await month(3);
  const l3 = await line('تخرج اسما');
  ok(l3 && l3.am === '400', 'the closed month shows the line', l3);
  await ev(() => document.querySelector('#app .it .nm[data-e="b|g:0"]').click()); await page.waitForTimeout(450);
  ok(!(await sheetOn()) && (await toast()).includes('هذا الشهر مقفل'), 'on the Month page too, a tap on a line of a closed month only says the month is locked');
  await ev(() => document.querySelector('#app .it .ck[data-t="b|g:0"]').click()); await page.waitForTimeout(450);
  ok(!(await sheetOn()) && await ev(() => D.goals[0].k['2026-3'] === 400), 'and the circle does not open it either');
  await ev(() => { delete D.goals[0].k['2026-3']; save(); });

  // ---------- 4. the long-press cleanup never takes a box line ----------
  await ev(() => { GB.set(D.goals[0], 2026, 12, 500); save(); });
  await month(12);
  const sel = await ev(() => {
    const row = [...document.querySelectorAll('#app .it')].filter(x => x.querySelector('.nm b').textContent.includes('تخرج اسما'))[0];
    const normal = [...document.querySelectorAll('#app .it')].filter(x => x.querySelector('.nm').dataset.e && x.querySelector('.nm').dataset.e.slice(0, 2) !== 'b|')[0];
    selStart(row); const a = selOn; selExit();
    selStart(normal); const b = selOn; selAct('all'); const keys = Object.keys(selKeys); const hasBox = keys.some(k => k.slice(0, 2) === 'b|'); const n = keys.length; selExit();
    return { a, b, hasBox, n, total: [...document.querySelectorAll('#app .it .nm')].length };
  });
  ok(sel.a === false && sel.b === true && sel.hasBox === false && sel.n === sel.total - 1, 'long-press on a box line does not start a selection; "select all" skips it (and takes every other line)', sel);

  // ---------- 5. the occasion's box ----------
  const RN = await ev(() => evMeta('ramadan').n);
  console.log('     the catalogue name of ramadan: ' + RN);
  await ev(() => { D.goals = []; save(); });
  await evPageGo();
  ok((await ev(() => document.body.innerText.includes('في صناديق مناسباتك'))) === false, 'the Occasions page shows no box card while no box holds money');
  await ev(() => evSheet('ramadan')); await page.waitForTimeout(500);
  const e0 = await ev(() => ({ lab: [...document.querySelectorAll('#shb label')].map(l => l.textContent), w: !!document.querySelector('.gb-w[data-ref="e:ramadan"]'), chips: document.querySelectorAll('.gb-w .gb-m').length, tot: document.querySelector('.gb-bal').textContent.replace(/\s+/g, ' ').trim(), hint: document.querySelector('.gb-h').textContent, ok: !!document.getElementById('evok') }));
  ok(e0.lab.includes('صندوق تجميع (بدون حد)') && e0.w && e0.chips === 12 && e0.tot.includes('في الصندوق 0 ريال') && e0.hint.includes('الصندوق ما له حد') && e0.ok, 'a catalogue occasion\'s sheet has «صندوق تجميع (بدون حد)»: its total, twelve chips, a hint that it has no limit, and the usual save button', e0);
  await page.fill('#evt', '1500');
  await tap(chipE('ramadan', 2026, 12)); await page.waitForTimeout(400);
  const e1 = await ev(() => ({ inp: !!document.getElementById('bxn'), val: document.getElementById('bxn') ? document.getElementById('bxn').value : null, ok: !!document.getElementById('evok'), evt: document.getElementById('evt').value, note: document.querySelector('.gb-ed .mut').textContent, sheets: document.querySelectorAll('#shb h3').length, foc: document.activeElement && document.activeElement.id }));
  ok(e1.inp && e1.val === '' && e1.ok && e1.evt === '1500' && e1.sheets === 1 && e1.note.includes('يظهر في بنود يناير') && e1.foc === 'bxn', 'a tap on a month opens the amount editor INSIDE the sheet (what she typed in the sheet stays, the editor has the focus)', e1);
  await page.fill('#bxn', '300'); await page.press('#bxn', 'Enter'); await page.waitForTimeout(800);
  const e2 = await ev(() => ({ tot: document.querySelector('.gb-bal').textContent.replace(/\s+/g, ' ').trim(), chip: document.querySelector('[data-gk="e:ramadan|2026|12"]').innerText.replace(/\s+/g, ' '), on: document.querySelector('[data-gk="e:ramadan|2026|12"]').classList.contains('on'), ed: !!document.getElementById('bxn'), evt: document.getElementById('evt').value, sh: document.getElementById('sh').classList.contains('on'), data: D.ev.b.ramadan, card: document.body.innerText.includes('في صناديق مناسباتك') }));
  ok(e2.on && e2.chip.includes('300') && e2.tot.includes('في الصندوق 300 ريال') && !e2.ed && e2.evt === '1500' && e2.sh && e2.data.k['2026-12'] === 300 && e2.data.mo === 300, 'Enter saves it: the chip shows 300, the total says 300, the editor closes, the sheet stays open with her typing', e2);
  ok(e2.card, 'the Occasions page behind the sheet already has the card «في صناديق مناسباتك»');
  await tap(chipE('ramadan', 2026, 12)); await page.waitForTimeout(300);
  ok(await ev(() => document.getElementById('bxn').value === '300' && !!document.querySelector('[data-bx-rm]')), 'a ticked month opens its amount with an «إزالة» button');
  await page.fill('#bxn', '1000000'); await page.click('[data-bx-ok]'); await page.waitForTimeout(700);
  ok(await ev(() => D.ev.b.ramadan.k['2026-12'] === 1000000 && GB.bal(D.ev.b.ramadan) === 1000000 && document.querySelector('.gb-bal').textContent.includes('1,000,000')), 'no limit: a million goes in without a word (an occasion box has no price to stop at)');
  await tap('[data-gy="e:ramadan|1"]'); await page.waitForTimeout(400);
  ok(await ev(() => document.querySelector('.gb-w .gb-yr b').textContent === '2027' && document.querySelectorAll('.gb-w .gb-m.on').length === 0 && document.getElementById('sh').classList.contains('on')), 'the year buttons work inside the sheet (2027 has no tick), without closing it');
  await tap(chipE('ramadan', 2027, 1)); await page.waitForTimeout(300); await page.fill('#bxn', '50'); await page.click('[data-bx-no]'); await page.waitForTimeout(300);
  ok(await ev(() => !document.getElementById('bxn') && !('2027-1' in D.ev.b.ramadan.k)), 'cancel closes the editor and writes nothing');
  await tap(chipE('ramadan', 2027, 1)); await page.waitForTimeout(300); await page.fill('#bxn', '200'); await page.click('[data-bx-ok]'); await page.waitForTimeout(500);
  ok(await ev(() => D.ev.b.ramadan.k['2027-1'] === 200 && D.ev.b.ramadan.mo === 200), 'a tick in 2027 is kept under its own key (and 200 is the last amount she typed)');
  await tap(chipE('ramadan', 2027, 1)); await page.waitForTimeout(300); await page.click('[data-bx-rm]'); await page.waitForTimeout(500);
  ok(await ev(() => !('2027-1' in D.ev.b.ramadan.k)), 'the remove button of the editor takes the tick off');
  await tap('[data-gy="e:ramadan|-1"]'); await page.waitForTimeout(300);
  await tap(chipE('ramadan', 2026, 12)); await page.waitForTimeout(300); await page.fill('#bxn', '300'); await page.click('[data-bx-ok]'); await page.waitForTimeout(600);
  // closed month inside the sheet
  await tap(chipE('ramadan', 2026, 5)); await page.waitForTimeout(300);
  ok(await ev(() => document.querySelector('.gb-ed .mut').textContent.includes('الشهر مقفل: يتسجّل المبلغ فيه كمدفوع')), 'a closed month inside the sheet says it is closed before it takes the amount');
  await page.fill('#bxn', '80'); await page.click('[data-bx-ok]'); await page.waitForTimeout(500);
  await tap(chipE('ramadan', 2026, 5)); await page.waitForTimeout(400);
  ok(await ev(() => !document.getElementById('bxn') && D.ev.b.ramadan.k['2026-5'] === 80) && (await toast()).includes('هذا الشهر مقفل'), 'and that tick, once in, is locked: a toast, no editor, 80 stays');
  // the sheet's own buttons still work, and the box was saved with the first tap
  await page.click('#evok'); await page.waitForTimeout(600);
  ok(!(await sheetOn()) && await ev(() => D.ev.b.ramadan.k['2026-12'] === 300 && EV().f.ramadan.t === 1500), 'the sheet\'s save button saves her typing (1,500) and keeps the box (300)');
  await ev(() => evSheet('ramadan')); await page.waitForTimeout(400);
  ok(await ev(() => document.querySelector('.gb-bal').textContent.replace(/\s+/g, ' ').includes('المستهدف 1,500')), 'an occasion that already has an amount in mind shows it beside its box (never as a limit)');
  await ev(() => closeSh()); await page.waitForTimeout(300);
  const card5 = await ev(() => document.querySelector('#app .card:nth-child(3)') && [...document.querySelectorAll('#app .card')].filter(c => c.innerText.includes('في صناديق مناسباتك'))[0].innerText.replace(/\s+/g, ' '));
  ok(card5 && card5.includes('380') && card5.includes('رمضان'), 'the Occasions page card totals the boxes (380) and lists the occasion', card5);
  ok(await ev(() => [...document.querySelectorAll('#evcl .evr, #app .evr')].some(r => r.innerText.includes('رمضان') && /380/.test(r.innerText))), 'the occasion\'s row in the list carries its box amount too');

  // ---------- 6. the occasion's lines in the months ----------
  await month(12);
  const o1 = await line('مناسبة: ' + RN);
  ok(o1 && o1.am === '300' && o1.p && o1.t.includes('دخل الصندوق') && o1.t1 === 'b|e:ramadan' && o1.grp.includes('الادخار'), 'the occasion\'s tick is a line of January: «مناسبة: ' + RN + '» 300, paid, in a box', o1);
  const sv6 = await ev(() => savings());
  await ev(() => { delete D.ev.b.ramadan.k['2026-12']; });
  const sv6b = await ev(() => savings());
  ok(sv6 === sv6b, 'an occasion\'s money does not count in the saved total (the rule the planned occasion savings follow): the total is the same with or without it', { sv6, sv6b });
  await ev(() => { GB.set(D.ev.b.ramadan, 2026, 12, 300); save(); });
  const p6 = await paid(12);
  ok(p6 - (await ev(() => { const k = D.ev.b.ramadan.k['2026-12']; delete D.ev.b.ramadan.k['2026-12']; const v = tot(12).paid; D.ev.b.ramadan.k['2026-12'] = k; return v; })) === 300, 'but it does count in the month: 300 more paid');
  await ev(() => { go('m', 12); });
  await page.waitForTimeout(500);
  await ev(() => document.querySelector('#app .it .nm[data-e="b|e:ramadan"]').click()); await page.waitForTimeout(450);
  const s6 = await ev(() => ({ on: document.getElementById('sh').classList.contains('on'), h: document.querySelector('#shb h3').textContent, v: document.getElementById('f1').value, note: [...document.querySelectorAll('#shb .mut')].map(x => x.textContent).join(' ') }));
  ok(s6.on && s6.h.includes('رمضان') && s6.v === '300' && s6.note.includes('يظهر في بنود يناير.') && !s6.note.includes('كبند ادخار'), 'tapping an occasion line opens its month: the occasion, 300, and a note that does not call it a saving', s6);
  await page.click('#gkr'); await page.waitForTimeout(800);
  ok((await line('مناسبة: ' + RN)) === null && await ev(() => !('2026-12' in D.ev.b.ramadan.k)), 'remove takes it out of the month and of the box');

  // ---------- 7. a custom occasion: a hint when it is new, the box when it exists, and deleting it keeps every month as it was ----------
  await evPageGo();
  await ev(() => evNewSheet()); await page.waitForTimeout(400);
  ok(await ev(() => document.getElementById('shb').innerText.includes('بعد ما تحفظين المناسبة تقدرين تجمعين لها في صندوق بدون حد') && !document.querySelector('.gb-w')), 'a new custom occasion has no box yet, and says it will after saving');
  await page.fill('#evn', 'ميلاد سارة'); await page.fill('#evdt', '2027-03-10'); await page.click('#evok'); await page.waitForTimeout(700);
  const cid = await ev(() => D.ev.c[D.ev.c.length - 1].id);
  await ev(id => evSheet('c:' + id), cid); await page.waitForTimeout(400);
  ok(await ev(id => !!document.querySelector('.gb-w[data-ref="e:c:' + id + '"]') && document.querySelectorAll('.gb-w .gb-m').length === 12, cid), 'the saved custom occasion opens with its box');
  await tap(chipE('c:' + cid, 2026, 12)); await page.waitForTimeout(300); await page.fill('#bxn', '250'); await page.click('[data-bx-ok]'); await page.waitForTimeout(600);
  await tap(chipE('c:' + cid, 2026, 4)); await page.waitForTimeout(300); await page.fill('#bxn', '60'); await page.click('[data-bx-ok]'); await page.waitForTimeout(600);
  ok(await ev(id => D.ev.b['c:' + id].k['2026-12'] === 250 && D.ev.b['c:' + id].k['2026-4'] === 60, cid), 'ticks of a custom occasion are kept under its own key');
  await month(12);
  ok((await line('مناسبة: ميلاد سارة')) && (await line('مناسبة: ميلاد سارة')).am === '250', 'its line is in January (the name is the occasion\'s)');
  await ev(id => { evMeta('c:' + id); const c = D.ev.c.filter(x => x.id === id)[0]; c.n = 'ميلاد ساره الصغيرة'; save(); }, cid);
  await month(12);
  ok(await line('مناسبة: ميلاد ساره الصغيرة'), 'rename the occasion and the line is renamed with it');
  const snap7 = await ev(() => ({ p12: tot(12).paid, p4: tot(4).paid, sv: savings() }));
  await evPageGo(); await ev(id => evSheet('c:' + id), cid); await page.waitForTimeout(400);
  await page.click('#evdel'); await page.waitForTimeout(300);
  const dn = await ev(() => ({ t: document.getElementById('evdn').textContent, b: document.getElementById('evdel').textContent, n: D.ev.c.length }));
  ok(dn.b === 'تأكيد الحذف' && dn.t.includes('المبالغ اللي دخلت صندوقها تبقى في أشهرها كبنود عادية') && dn.n >= 1, 'delete asks again, and says what happens to the money that went into its box', dn);
  await page.click('#evdel'); await page.waitForTimeout(800);
  const gone = await ev(id => ({ c: D.ev.c.filter(x => x.id === id).length, b: !!(D.ev.b && D.ev.b['c:' + id]), x12: D.yrs[2026].m[12].x.filter(e => e[0].includes('ميلاد')), x4: D.yrs[2026].m[4].x.filter(e => e[0].includes('ميلاد')), p12: tot(12).paid, p4: tot(4).paid, sv: savings() }), cid);
  ok(gone.c === 0 && gone.b === false && gone.x12.length === 1 && gone.x12[0][1] === 250 && gone.x12[0][2] === 1 && gone.x12[0][3] === 4 && gone.x4.length === 1 && gone.x4[0][1] === 60, 'after deleting the occasion its two ticks are plain paid lines of their months (type "إضافي")', gone);
  ok(gone.p12 === snap7.p12 && gone.p4 === snap7.p4 && gone.sv === snap7.sv, 'no month changed (paid in January and April), and the saved total is the same', { gone, snap7 });
  // a goal's ticks do the same when the goal is deleted
  await ev(() => { D.goals = [{ n: 'سفرة', p: 3000, mo: 500, k: { '2026-12': 500, '2026-2': 200 }, done: 0 }]; save(); });
  const snap8 = await ev(() => ({ p12: tot(12).paid, p2: tot(2).paid, sv: savings() }));
  await goalsPage(); await ev(() => document.querySelector('[data-ge="0"]').click()); await page.waitForTimeout(400);
  await page.click('#gd'); await page.waitForTimeout(250);
  ok((await ev(() => document.getElementById('g9').textContent)).includes('تبقى في أشهرها كبنود ادخار عادية'), 'deleting a goal with ticks says its money stays in its months as ordinary saving lines');
  await page.click('#gd'); await page.waitForTimeout(800);
  const gone8 = await ev(() => ({ g: D.goals.length, x: D.yrs[2026].m[12].x.filter(e => e[0] === 'ادخار: سفرة'), p12: tot(12).paid, p2: tot(2).paid, sv: savings() }));
  ok(gone8.g === 0 && gone8.x.length === 1 && gone8.x[0][3] === 2 && gone8.p12 === snap8.p12 && gone8.p2 === snap8.p2 && gone8.sv === snap8.sv, 'a deleted goal\'s ticks became saving lines; no month and not the saved total changed', { gone8, snap8 });

  // ---------- 8. the rest of the app with boxes around ----------
  await ev(() => { D.goals = [{ n: 'لابتوب', p: 4500, mo: 900, k: { '2026-11': 900, '2026-12': 900, '2027-1': 900 }, done: 0 }]; D.ev.b = { ramadan: { mo: 100, k: { '2026-11': 100, '2026-12': 150 } }, eid: { k: { '2026-6': 70 } } }; save(); });
  for (const v of ['m', 's', 'p', 'o', 'e', 'g', 'f']) { await ev(v => go(v, M), v); await page.waitForTimeout(700); }
  ok(errs.length === 0, 'month, analysis, instalments, goals, occasions, settings and fixed pages all draw with boxes and lines in them', errs);
  await month(11);
  ok(await ev(rn => /هدف: لابتوب/.test(document.getElementById('app').innerText) && document.getElementById('app').innerText.includes('مناسبة: ' + rn), RN), 'the current month shows a goal line and an occasion line together');
  await ev(() => { newYear(2030); });
  ok(await ev(() => D.yrs[2030].items.every(t => !/^gl_|^ev_b_/.test(t.id)) && Object.keys(D.yrs[2030].m[1].v).every(k => !/^gl_|^ev_b_/.test(k))), 'a new year does not copy box lines into its items (they are drawn from the boxes, not stored in a year)');
  const roundtrip = await ev(() => { const j = JSON.stringify(D); const o = JSON.parse(j); const before = GB.lines(D, 2026, 12).map(x => x.n + x.a).join(); applyState(o); return { same: GB.lines(D, 2026, 12).map(x => x.n + x.a).join() === before, n: GB.lines(D, 2026, 12).length, hasB: !!(D.ev && D.ev.b && D.ev.b.ramadan) }; });
  ok(roundtrip.same && roundtrip.n === 2 && roundtrip.hasB, 'a saved backup brings the boxes and their lines back (export, import)', roundtrip);

  // ---------- 9. damaged occasion data ----------
  await ev(() => { D.ev.b = { ramadan: { k: { zzz: 5, '2026-13': 5, '2026-12': 'x' }, mo: 'q' }, eid: null, adha: 7, fitr: { k: [1, 2] } }; save(); });
  for (const v of ['m', 'e']) { await ev(v => go(v, M), v); await page.waitForTimeout(600); }
  await ev(() => evSheet('ramadan')); await page.waitForTimeout(400);
  ok(await ev(() => document.querySelectorAll('.gb-w .gb-m').length === 12 && document.querySelectorAll('.gb-w .gb-m.on').length === 0) && errs.length === 0, 'damaged box data (bad keys, bad amounts, null, a list) draws an empty box and throws nothing', errs);
  await page.keyboard.press('Escape'); await ev(() => closeSh());

  // ---------- 10. numbers hidden, a narrow phone, the masculine wording ----------
  await ev(() => { D.ev.b = { ramadan: { mo: 100, k: { '2026-12': 150 } } }; D.hide = true; save(); });
  await ev(() => evSheet('ramadan')); await page.waitForTimeout(400);
  const hid = await ev(() => { const w = document.querySelector('.gb-w'); return { t: w.innerText, labs: [...w.querySelectorAll('.gb-m')].map(b => b.getAttribute('aria-label')).join(' ') }; });
  ok(!/150/.test(hid.t) && !/150/.test(hid.labs), 'with the numbers hidden the box shows no amount (its total, its chips, their labels)', hid);
  await ev(() => { D.hide = false; closeSh(); });
  await ev(() => evSheet('ramadan')); await page.waitForTimeout(300);
  await page.setViewportSize({ width: 320, height: 640 }); await page.waitForTimeout(400);
  const nr = await ev(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, over: [...document.querySelectorAll('.gb-w .gb-m,.gb-w .gb-pg,#shb input,#shb .bt')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1).length, h: document.querySelector('.gb-w .gb-m').getBoundingClientRect().height }));
  ok(nr.sw <= nr.cw && nr.over === 0 && nr.h >= 44, 'at 320 px the box in the sheet does not spill sideways and its chips are still 44 px or more', nr);
  await tap(chipE('ramadan', 2026, 12)); await page.waitForTimeout(300);
  const nr2 = await ev(() => ({ over: [...document.querySelectorAll('.gb-ed, .gb-ed input, .gb-ed .bt')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1).length }));
  ok(nr2.over === 0, 'and the amount editor fits too', nr2);
  await page.setViewportSize({ width: 390, height: 844 });
  await ev(() => { D.gen = 'm'; save(); closeSh(); render(); evSheet('ramadan'); }); await page.waitForTimeout(500);
  const mt = await ev(() => document.getElementById('shb').innerText);
  ok(!/اضغطي|حطيتي|تجمعين|تحفظين/.test(mt) && /اضغط على شهر معلّم لتعديل مبلغه أو إزالته/.test(mt), 'in the masculine wording the box speaks to him', mt.slice(0, 400));
  await ev(() => { D.gen = 'f'; closeSh(); save(); });

  ok(errs.length === 0, 'no page errors, no dialogs, no network requests the whole way', errs);
  console.log('\n' + (fails ? fails + ' FAILED' : 'all passed') + ' (' + passes + ' ok)');
  await br.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(2); });
