// The goals as savings boxes (goals.js): a box per goal, a monthly amount, month chips she ticks, no cap at the price,
// an older goal opens as an empty box, buying still works, and the page never breaks on damaged data.
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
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
  const show = async () => { await ev(() => { save(); go('o', M); render(); }); await page.waitForSelector('.gb-ms, .card.empty'); await page.waitForTimeout(900); };
  const tap = sel => ev(s => document.querySelector(s).click(), sel);                 // a tap that does not care what the bottom bar covers
  const chip = (i, y, m) => '[data-gk="g:' + i + '|' + y + '|' + m + '"]';
  const sheetOn = () => ev(() => document.getElementById('sh').classList.contains('on'));
  const txt = sel => ev(s => (document.querySelector(s) || {}).innerText || '', sel);
  const bal = i => ev(i => GB.bal(D.goals[i]), i);
  const big = () => ev(() => +document.querySelector('.big [data-c]').dataset.c);
  const card = i => ev(i => { const c = document.querySelectorAll('#app > .card')[i + 1]; return c ? { t: c.innerText.replace(/\s+/g, ' '), gl: c.classList.contains('gl'), gold: !!c.querySelector('.bar.gold'), tag: (c.querySelector('.tag') || {}).textContent || '', on: c.querySelectorAll('.gb-m.on').length, chips: c.querySelectorAll('.gb-m').length, buy: (c.querySelector('[data-gb]') || {}).disabled, html: c.innerHTML } : null; }, i);

  // ---------- 1. a goal from an older version opens as an empty box ----------
  await boot();
  await ev(() => { D.goals = [{ n: 'لابتوب', b: 'Apple', p: 4500, u: '', td: '', done: 0 }]; });
  await show();
  let c0 = await card(0);
  ok(c0 && c0.chips === 12 && c0.on === 0, 'an older goal (no new fields) shows twelve month chips, none ticked', c0 && { chips: c0.chips, on: c0.on });
  ok(c0.t.includes('في الصندوق 0 من 4,500') && c0.t.includes('المبلغ الشهري غير محدد') && c0.buy === true, 'it says the box is empty, asks for no guess about the monthly amount, and the buy button waits', c0.t);
  ok(!c0.html.includes('&lt;svg') && !c0.html.includes('&lt;path'), 'no icon turns into escaped markup in the card');
  ok((await big()) === 0 && (await txt('#app > .card')).includes('في صناديق أهدافك'), 'the top card counts what is in the boxes: 0');
  ok(await ev(() => !D.goals[0].k && D.goals[0].mo === undefined), 'looking at the page does not write anything into the old goal');
  ok(c0.t.includes('اضغطي على الشهر اللي دخل فيه المبلغ') && c0.t.includes('وعادي لو تعدّى المطلوب'), 'the hint tells her to tick the month, and that going past the price is fine', c0.t);
  const nomo = await ev(() => { const b = document.querySelector('.gb-m'); const r = b.getBoundingClientRect(); const p = document.querySelector('.gb-pg').getBoundingClientRect(); return { h: r.height, ph: p.height, pw: p.width, t: b.tagName, ty: b.type }; });
  ok(nomo.h >= 44 && nomo.ph >= 44 && nomo.pw >= 44 && nomo.t === 'BUTTON' && nomo.ty === 'button', 'chips and year buttons are real buttons, 44 px or more', nomo);

  // ---------- 2. the first tick asks how much; the next ones are one tap ----------
  await tap(chip(0, 2026, 11)); await page.waitForTimeout(350);
  ok(await sheetOn(), 'ticking a month of a box with no monthly amount asks how much went in');
  const sh1 = await ev(() => ({ h: document.querySelector('#shb h3').textContent, v: document.getElementById('f1').value, lab: document.querySelector('#shb label').textContent, rm: !!document.getElementById('gkr') }));
  ok(sh1.h.includes('لابتوب') && sh1.h.includes('ديسمبر') && sh1.h.includes('2026') && sh1.v === '' && sh1.rm === false, 'the sheet names the goal and the month, starts empty, and has no remove button for an unticked month', sh1);
  await page.fill('#f1', '900'); await page.click('#gks'); await page.waitForTimeout(1300);
  ok(!(await sheetOn()) && (await bal(0)) === 900 && await ev(() => D.goals[0].mo === 900 && D.goals[0].k['2026-11'] === 900), 'saving ticks the month with that amount and keeps it as the monthly amount for the next ticks');
  c0 = await card(0);
  ok(c0.on === 1 && c0.t.includes('في الصندوق 900 من 4,500 (20%)') && c0.t.includes('حوالي 4 أشهر بمبلغ 900 شهرياً') && (await big()) === 900, 'the card, the percent and the total follow: 900 of 4,500, about 4 months', c0.t);
  await tap(chip(0, 2026, 12)); await page.waitForTimeout(700);
  ok(!(await sheetOn()) && (await bal(0)) === 1800, 'the next month is one tap: 900 more, no question asked');
  ok(await ev(() => document.querySelector('[data-gk="g:0|2026|12"]').getAttribute('aria-pressed') === 'true' && /900/.test(document.querySelector('[data-gk="g:0|2026|12"]').getAttribute('aria-label')) && document.querySelector('[data-gk="g:0|2026|12"]').innerText.includes('900')), 'a ticked chip says it is pressed and shows what went in');
  ok(await ev(() => document.querySelector('[data-gk="g:0|2026|11"]').classList.contains('cur')) && !(await ev(() => document.querySelector('[data-gk="g:0|2026|9"]').classList.contains('cur'))), 'the chip of the current pay period carries the gold marker');
  await page.waitForTimeout(900);
  ok((await big()) === 1800, 'the total in the boxes rolled to 1,800');

  // ---------- 3. change a month, or take its tick off ----------
  await tap(chip(0, 2026, 12)); await page.waitForTimeout(350);
  const sh2 = await ev(() => ({ on: document.getElementById('sh').classList.contains('on'), v: document.getElementById('f1').value, rm: !!document.getElementById('gkr') }));
  ok(sh2.on && sh2.v === '900' && sh2.rm, 'tapping a ticked month opens its amount with a remove button (a second tap never removes by accident)', sh2);
  await page.fill('#f1', '1200'); await page.press('#f1', 'Enter'); await page.waitForTimeout(900);
  ok((await bal(0)) === 2100 && await ev(() => D.goals[0].k['2026-12'] === 1200 && D.goals[0].mo === 900), 'Enter saves a different amount for that month (1200); the monthly amount stays 900');
  await tap(chip(0, 2026, 12)); await page.waitForTimeout(350); await page.click('#gkr'); await page.waitForTimeout(900);
  ok((await bal(0)) === 900 && await ev(() => !('2026-12' in D.goals[0].k)) && (await card(0)).on === 1, 'remove takes the tick off and the box goes back to 900');
  await tap(chip(0, 2026, 11)); await page.waitForTimeout(350); await page.click('#gkc'); await page.waitForTimeout(300);
  ok(!(await sheetOn()) && (await bal(0)) === 900, 'cancel closes the sheet and leaves the box as it was');
  await tap(chip(0, 2026, 11)); await page.waitForTimeout(350); await page.fill('#f1', ''); await page.click('#gks'); await page.waitForTimeout(900);
  ok((await bal(0)) === 0 && !(await ev(() => '2026-11' in D.goals[0].k)), 'saving an empty amount on a ticked month takes the tick off');
  await page.keyboard.press('Escape');

  // ---------- 4. past the price: nothing is capped ----------
  await ev(() => { D.goals[0].k = {}; for (let m = 1; m <= 5; m++) GB.set(D.goals[0], 2026, m, 900); });
  await show();
  c0 = await card(0);
  ok((await bal(0)) === 4500, 'five ticks of 900 make 4,500');
  ok(c0.gl && c0.gold && c0.buy === false && c0.tag === '' && c0.t.includes('اكتمل الصندوق') && c0.t.includes('تقدرين تشترينه الحين'), 'exactly the price: the card glows, the bar turns gold, the buy button is on, and no "over" tag yet', c0.t);
  const fx0 = await ev(() => document.getElementById('fxt') && document.getElementById('fxt').textContent);
  await tap(chip(0, 2026, 12)); await page.waitForTimeout(900);
  c0 = await card(0);
  ok((await bal(0)) === 5400 && c0.t.includes('زاد عن المطلوب بـ 900') && c0.tag === 'زيادة 900' && c0.gl && c0.buy === false, 'one more tick goes past the price: 5,400 of 4,500 says "زاد عن المطلوب بـ 900" and shows a tag; still ready', { t: c0.t, tag: c0.tag });
  const pct = await ev(() => document.querySelector('#app > .card:nth-child(3) .bar i').dataset.w);
  ok(+pct === 100, 'the bar stops at full width, the number carries the rest (data-w 100)', pct);
  await ev(() => { for (let m = 6; m <= 10; m++) GB.set(D.goals[0], 2026, m, 900); });
  await tap(chip(0, 2026, 11));
  await page.waitForTimeout(1300);
  c0 = await card(0);
  ok((await bal(0)) === 10800 && c0.on === 12 && c0.tag === 'زيادة 6,300' && c0.t.includes('زاد عن المطلوب بـ 6,300'), 'all twelve months ticked: 10,800 in a 4,500 box, 6,300 over, no limit', { t: c0.t, tag: c0.tag });
  ok((await big()) === 10800, 'the total follows');

  // ---------- 5. other years ----------
  const yr = await ev(() => ({ y: document.querySelector('.gb-yr b').textContent, prev: document.querySelector('[data-gy="g:0|-1"]').disabled, next: document.querySelector('[data-gy="g:0|1"]').disabled, pl: document.querySelector('[data-gy="g:0|-1"]').getAttribute('aria-label'), nl: document.querySelector('[data-gy="g:0|1"]').getAttribute('aria-label') }));
  ok(yr.y === '2026' && yr.prev === true && yr.next === false && yr.pl === 'السنة السابقة' && yr.nl === 'السنة التالية', 'the year starts at the current one; no earlier year exists so "previous" is off', yr);
  await tap('[data-gy="g:0|1"]'); await page.waitForTimeout(500);
  ok(await ev(() => document.querySelector('.gb-yr b').textContent === '2027' && document.querySelectorAll('.gb-m.on').length === 0 && !document.querySelector('.gb-m.cur')), 'next year: 2027, no ticks, no "current" marker');
  await tap(chip(0, 2027, 1)); await page.waitForTimeout(800);
  ok(await ev(() => D.goals[0].k['2027-1'] === 900 && GB.bal(D.goals[0]) === 11700), 'a tick in 2027 is stored under its own key and adds to the same box (11,700)');
  await tap('[data-gy="g:0|-1"]'); await page.waitForTimeout(500);
  ok(await ev(() => document.querySelector('.gb-yr b').textContent === '2026' && document.querySelectorAll('.gb-m.on').length === 12), 'back to 2026: the twelve ticks are still there');
  for (let k = 0; k < 6; k++) await tap('[data-gy="g:0|1"]');
  await page.waitForTimeout(400);
  ok(await ev(() => document.querySelector('.gb-yr b').textContent === '2029' && document.querySelector('[data-gy="g:0|1"]').disabled === true), 'she can plan up to three years ahead, and not further');
  await ev(() => { document.querySelector('[data-gy="g:0|-1"]').click(); document.querySelector('[data-gy="g:0|-1"]').click(); document.querySelector('[data-gy="g:0|-1"]').click(); });

  // ---------- 6. buying ----------
  await show();
  const sv0 = await ev(() => savings());
  await tap('[data-gb="0"]'); await page.waitForTimeout(1200);
  const bought = await ev(() => { const cb = curBlock(), x = D.yrs[cb.y].m[cb.m].x, w = x.filter(e => e[0] === 'شراء: لابتوب'); return { done: D.goals[0].done, n: w.length, amt: w[0] && w[0][1], k: Object.keys(D.goals[0].k).length, sv: savings() }; });
  ok(bought.done === 1 && bought.n === 1 && bought.amt === -4500 && bought.sv === sv0 - 4500, 'buying marks the goal done and takes the price (4,500, not what the box held) out of the savings, as before', bought);
  c0 = await card(0);
  ok(c0.t.includes('تم شراؤه') && c0.chips === 0 && c0.gold && (await big()) === 0, 'a bought goal shows "تم شراؤه", drops its chips, and leaves the total in the boxes', c0.t);
  ok(bought.k === 13, 'its ticks are kept in the data');

  // ---------- 7. a new goal: the sheet, a hint that follows what she types, opening money ----------
  await ev(() => { document.getElementById('fab').click(); });
  await page.waitForTimeout(500);
  const ns = await ev(() => ({ on: document.getElementById('sh').classList.contains('on'), ids: ['g1', 'g2', 'g3', 'g6', 'g7', 'g5', 'g4'].map(i => !!document.getElementById(i)), h: document.querySelector('#shb h3').textContent, del: !!document.getElementById('gd'), labs: [...document.querySelectorAll('#shb label')].map(l => l.textContent) }));
  ok(ns.on && ns.ids.every(Boolean) && ns.h === 'هدف جديد' && !ns.del && ns.labs.includes('المبلغ الشهري للصندوق') && ns.labs.includes('موجود في الصندوق من قبل (اختياري)'), 'the + button opens a new-goal sheet with the box fields (monthly amount, money already in it)', ns);
  await page.fill('#g1', 'سفر'); await page.fill('#g3', '3000'); await page.fill('#g6', '500');
  ok((await txt('#g8')).includes('يكتمل الصندوق بعد حوالي 6 أشهر'), 'the hint says how long it takes at that amount: 6 months', await txt('#g8'));
  await page.fill('#g7', '1000');
  ok((await txt('#g8')).includes('يكتمل الصندوق بعد حوالي 4 أشهر'), 'it updates with the money already in the box: 4 months', await txt('#g8'));
  await page.fill('#g5', '2027-03');
  const hn = await txt('#g8');
  ok(/للوصول بـمارس 2027 يلزم [\d,.]+ شهرياً/.test(hn), 'with a target month it says what each month needs', hn);
  await page.click('#gs'); await page.waitForTimeout(900);
  const nw = await ev(() => D.goals[D.goals.length - 1]);
  ok(nw.n === 'سفر' && nw.p === 3000 && nw.mo === 500 && nw.o === 1000 && nw.td === '2027-03' && nw.done === 0 && !nw.k, 'saved: name, price, monthly amount, opening money, target month', nw);
  ok((await bal(1)) === 1000 && (await card(1)).t.includes('في الصندوق 1,000 من 3,000 (33%)'), 'the opening money is in the box from the start (1,000 of 3,000)', (await card(1)).t);
  const gi = (await card(1)).t;
  ok(gi.includes('للوصول بـمارس 2027 تحتاجين') && gi.includes('شهرياً') && /(ضمن|أعلى من) مبلغ صندوقك الشهري/.test(gi) && !(await card(1)).html.includes('&lt;'), 'the target-month line compares with the box\'s own monthly amount, and its icon is drawn (not shown as text)', gi);

  // ---------- 8. editing keeps the ticks; deleting asks twice ----------
  await tap(chip(1, 2026, 11)); await page.waitForTimeout(700);
  await ev(() => document.querySelector('[data-ge="1"]').click()); await page.waitForTimeout(500);
  const ed = await ev(() => ({ h: document.querySelector('#shb h3').textContent, g1: document.getElementById('g1').value, g3: document.getElementById('g3').value, g6: document.getElementById('g6').value, g7: document.getElementById('g7').value, g5: document.getElementById('g5').value, del: !!document.getElementById('gd') }));
  ok(ed.h === 'تعديل الهدف' && ed.g1 === 'سفر' && ed.g3 === '3000' && ed.g6 === '500' && ed.g7 === '1000' && ed.g5 === '2027-03' && ed.del, 'editing shows what is saved, including the box fields', ed);
  await page.fill('#g1', 'سفرة الصيف'); await page.fill('#g6', '600'); await page.click('#gs'); await page.waitForTimeout(900);
  const kept = await ev(() => ({ n: D.goals[1].n, mo: D.goals[1].mo, k: D.goals[1].k, o: D.goals[1].o, b: GB.bal(D.goals[1]) }));
  ok(kept.n === 'سفرة الصيف' && kept.mo === 600 && kept.k && kept.k['2026-11'] === 500 && kept.o === 1000 && kept.b === 1500, 'editing the goal keeps its ticks and opening money (1,500)', kept);
  await ev(() => document.querySelector('[data-ge="1"]').click()); await page.waitForTimeout(400);
  await page.click('#gd'); ok(await sheetOn() && (await txt('#gd')) === 'تأكيد الحذف' && await ev(() => D.goals.length === 2), 'delete asks again before it deletes');
  await page.click('#gd'); await page.waitForTimeout(700);
  ok(await ev(() => D.goals.length === 1 && D.goals[0].n === 'لابتوب'), 'the second tap deletes the goal');

  // ---------- 9. numbers hidden ----------
  await ev(() => { D.goals = [{ n: 'سماعة', p: 900, mo: 300, k: { '2026-10': 300 }, done: 0 }]; D.hide = true; }); await show();
  const hid = await ev(() => { const c = document.querySelectorAll('#app > .card')[1]; return { t: c.innerText, labs: [...c.querySelectorAll('.gb-m')].map(b => b.getAttribute('aria-label')).join(' '), small: [...c.querySelectorAll('.gb-m small')].map(s => s.textContent).join('') }; });
  ok(!/\d/.test(hid.small) && !/[1-9]/.test(hid.labs.replace(/2026|2027/g, '')) && !/300|900/.test(hid.t), 'with the numbers hidden, no amount shows in the chips, their labels, or the card', hid);
  await ev(() => { D.hide = false; render(); });

  // ---------- 10. the total can be more than the savings; she is told ----------
  await ev(() => { D.goals = [{ n: 'عائلة', p: 1000000, o: 900000, done: 0 }]; }); await show();
  ok((await txt('#app > .card')).includes('صناديقك أكثر منه بـ'), 'when the boxes hold more than the savings she has recorded, the top card says by how much');
  await ev(() => { D.goals = [{ n: 'صغير', p: 100, o: 10, done: 0 }]; }); await show();
  ok((await txt('#app > .card')).includes('غير موزّع على صناديق'), 'otherwise it says how much of her savings is not in any box');

  // ---------- 11. the empty page, and damaged data ----------
  await ev(() => { D.goals = []; }); await show();
  ok((await txt('#app > .card.empty')).includes('ما فيه أهداف بعد') && (await big()) === 0, 'no goals: the invitation to add the first one');
  ok(await ev(() => { const c = document.querySelector('#app > .card.empty'); return !!c && !!c.querySelector('.eic svg') && !!c.querySelector('button[data-empty-add]'); }), 'the invitation has its icon and a button');
  await ev(() => document.querySelector('[data-empty-add]').click()); await page.waitForTimeout(450);
  ok(await ev(() => document.getElementById('sh').classList.contains('on') && /هدف جديد/.test(document.getElementById('shb').innerText)), 'the invitation button opens the new-goal sheet, like the + button');
  await ev(() => closeSh()); await page.waitForTimeout(350);
  await ev(() => { D.goals = [{ n: 'مكسور', p: 'x', mo: -5, o: 'y', k: { 'zzz': 9, '2026-99': 4, '2026-3': 'abc' }, td: 'bad', done: 0 }, { n: 'ثاني', p: 500, k: [1, 2], td: '2026-13', done: 0 }, { n: 'ثالث', p: null, k: 'x', done: 0 }, { n: 'رابع', p: 100, k: null, mo: 'a' }]; });
  await show();
  const dm = await ev(() => document.querySelectorAll('#app .gb-top').length);
  ok(dm === 4 && errs.length === 0, 'damaged goals (bad numbers, bad keys, odd types, a bad target month) still draw and throw nothing', { dm, errs });
  ok((await card(0)).t.includes('السعر غير محدد'), 'a goal with no usable price says the price is missing');

  // ---------- 12. the salary-split tool talks about the box, not about the whole savings ----------
  await ev(() => { D.goals = [{ n: 'لابتوب', p: 4500, mo: 900, k: { '2026-8': 900, '2026-9': 900, '2026-10': 900 }, done: 0 }]; save(); go('s', M); }); await page.waitForTimeout(1200);
  const split = await ev(() => { const g = document.getElementById('wg'), p = document.getElementById('wr'); if (!g || !p) return null; g.onchange(); return p.textContent; });
  ok(split !== null && split.includes('هدفك "لابتوب" يبقى له 2 شهر حتى مع هذا التوفير.') && !/من 2 إلى 2/.test(split), 'the split tool counts what is left in the box (1,800 at 900 a month: 2 months) and, when the saving does not shorten it, says so instead of "from 2 to 2"', split);
  console.log('     split text: ' + split);
  // a smaller monthly amount: the saving does shorten the time, and the sentence gives both numbers
  const split2 = await ev(() => { D.goals[0].mo = 300; save(); go('s', M); return null; }).then(async () => { await page.waitForTimeout(900); return ev(() => { const g = document.getElementById('wg'), p = document.getElementById('wr'); if (!g || !p) return null; g.onchange(); return p.textContent; }); });
  ok(split2 !== null && /هدفك "لابتوب" يقرب من 6 إلى \d شهر\.$/.test(split2) && !/يبقى له/.test(split2) && +split2.match(/إلى (\d)/)[1] < 6, 'with 300 a month and 1,800 to go (6 months) the saving shortens it: "from 6 to N months"', split2);

  // ---------- 13. the other pages still work with goals around ----------
  for (const v of ['m', 'p', 's', 'g']) { await ev(v => go(v, M), v); await page.waitForTimeout(600); }
  ok(errs.length === 0, 'no errors on the month, instalments, analysis and settings pages with boxes saved', errs);

  // ---------- 14. a narrow phone, and the masculine wording ----------
  await ev(() => { D.goals = [{ n: 'لابتوب', p: 4500, mo: 900, k: { '2026-11': 900 }, td: '2027-03', done: 0 }, { n: 'ثاني', p: 100, o: 300, done: 0 }]; save(); go('o', M); }); await page.waitForTimeout(500);
  await page.setViewportSize({ width: 320, height: 640 }); await page.waitForTimeout(500);
  const nr = await ev(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, over: [...document.querySelectorAll('.gb-m,.gb-pg,#app .card')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1).length }));
  ok(nr.sw <= nr.cw && nr.over === 0, 'at 320 px wide nothing spills sideways', nr);
  await page.setViewportSize({ width: 390, height: 844 });
  await ev(() => { D.gen = 'm'; save(); render(); }); await page.waitForTimeout(700);
  const mt = await txt('#app');
  ok(!/اضغطي|تقدرين|تحتاجين|حدّديه|راجعي|تغيّرين|تشيلين/.test(mt) && /اضغط على شهر معلّم لتعديل مبلغه أو إزالة التشك/.test(mt) && mt.includes('تحتاج 1,200 شهرياً'), 'in the masculine wording the card speaks to him, not to her', mt.slice(0, 400));
  await ev(() => { D.gen = 'f'; save(); render(); });

  ok(errs.length === 0, 'no page errors, no dialogs, no network requests the whole way', errs);
  console.log('\n' + (fails ? fails + ' FAILED' : 'all passed') + ' (' + passes + ' ok)');
  await br.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(2); });
