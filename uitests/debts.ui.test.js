// Loans move the remaining (debts.js): a loan she takes adds to the pay period it belongs to, a loan she gives takes from it, payments she receives add,
// closed periods never change, the loan sheet has a switch, the old loans of this period start to count once, and the page never breaks on damaged data.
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
  const tap = sel => ev(s => document.querySelector(s).click(), sel);
  const sheetOn = () => ev(() => document.getElementById('sh').classList.contains('on'));
  const txt = sel => ev(s => (document.querySelector(s) || {}).innerText || '', sel);
  const toast = () => ev(() => { const h = document.getElementById('fxt'); return h ? h.innerText.replace(/\s+/g, ' ') : ''; });
  const CUR = 11;   // the current pay period at the fixed test time (3 December 2026, pay day 26)
  const month = async (m) => { await ev(m => { go('m', m == null ? 11 : m); }, m); await page.waitForSelector('.big [data-c]'); await page.waitForTimeout(250); };
  const inst = async () => { await ev(() => { go('p'); }); await page.waitForSelector('[data-dn]'); await page.waitForTimeout(250); };
  const rem = () => ev(() => +document.querySelector('.big [data-c]').dataset.c);
  const fl = (y, b) => ev(a => DB.flow(D, a[0], a[1]), [y, b]);
  const reset = async () => { await ev(() => { D.debts = []; delete D.dbv; save(); render(); }); };
  const fillSheet = async (o) => {
    if (o.dir) await page.selectOption('#d1', o.dir);
    if (o.who != null) await page.fill('#d2', o.who);
    if (o.what != null) await page.fill('#d3', o.what);
    if (o.why != null) await page.fill('#d4', o.why);
    if (o.amt != null) await page.fill('#d5', String(o.amt));
    if (o.date != null) await page.fill('#d6', o.date);
    if (o.sw != null) await page.selectOption('#d7', o.sw);
  };
  const save1 = async () => { await page.click('#ds'); await page.waitForTimeout(450); };

  // ---------- 1. her case: add a loan for this period and the remaining goes up ----------
  await boot();
  await reset();
  await month();
  const R0 = await rem();
  ok(Number.isFinite(R0), 'the Month page shows a remaining now', R0);
  ok(await ev(() => !document.querySelector('[data-dbgo]')), 'with no loans the Month card has no loans line');
  ok(await ev(() => tot(M).fl === 0 && tot(M).rem === +document.querySelector('.big [data-c]').dataset.c - (S.m[M].cr || 0)), 'tot() has a loans figure of 0 when there are no loans');

  await inst();
  ok((await txt('#app')).includes('الديون والسلف'), 'the installments page has the debts card');
  await tap('[data-dn]'); await page.waitForTimeout(350);
  ok(await sheetOn(), 'the loan button opens the sheet');
  const sh0 = await ev(() => ({ lab: document.getElementById('d7l').textContent, v: document.getElementById('d7').value, dis: document.getElementById('d7').disabled, date: document.getElementById('d6').value, note: document.getElementById('d7n').textContent, lf: document.getElementById('d7l').getAttribute('for'), live: document.getElementById('d7n').getAttribute('aria-live'), opts: [...document.querySelectorAll('#d7 option')].map(o => o.textContent).join('|') }));
  ok(sh0.lab === 'يضاف لمتبقي الفترة؟' && sh0.v === '1' && !sh0.dis && sh0.date === '2026-12-03' && sh0.lf === 'd7' && sh0.live === 'polite' && sh0.opts === 'نعم|لا', 'a new loan she took: the switch asks "يضاف لمتبقي الفترة؟", is on, is labelled, and the date is today', sh0);
  ok(sh0.note.includes('ديسمبر 2026'), 'the note names the period the loan falls in (ديسمبر 2026)', sh0.note);
  await fillSheet({ who: 'ماما', what: '٥٠٠', why: 'معرض الكتاب', amt: 500 });
  const sh1 = await txt('#d7n');
  ok(sh1.includes('المتبقي يزيد') && sh1.includes('500') && sh1.includes('ديسمبر 2026'), 'once the amount is typed the note says how much the remaining grows and in which period', sh1);
  await save1();
  ok(!(await sheetOn()), 'saving closes the sheet');
  const d0 = await ev(() => JSON.stringify(D.debts[0].cn));
  ok(d0 === '{"k":"2026-11","a":500}', 'the loan is counted in period 11 of 2026 with +500', d0);
  const t1 = await toast();
  ok(t1.includes('انضاف') && t1.includes('500') && t1.includes('لمتبقي ديسمبر 2026'), 'a toast says what happened: "انضاف 500 لمتبقي ديسمبر 2026"', t1);
  const c1 = await ev(() => document.querySelector('#app').innerText.replace(/\s+/g, ' '));
  ok(c1.includes('محسوب في متبقي ديسمبر 2026') && c1.includes('+500'), 'the loan card says it is counted in the remaining of December 2026 (+500)', c1.slice(0, 400));
  ok(await ev(() => !document.querySelector('[data-dc]')), 'a counted loan has no "count it" button');
  await month();
  ok((await rem()) === R0 + 500, 'THE REMAINING NOW GREW BY 500 (her case)', [R0, await rem()]);
  const line = await ev(() => { const b = document.querySelector('[data-dbgo]'); return b ? { t: b.innerText.replace(/\s+/g, ' '), tag: b.tagName, h: b.getBoundingClientRect().height } : null; });
  ok(line && line.tag === 'BUTTON' && line.t.includes('سلف وديون هذي الفترة') && line.t.includes('+500') && line.h >= 40, 'the Month card has a loans line with +500 (a real button)', line);
  ok(await ev(() => tot(M).fl === 500 && tot(M).all === msal(M) - tot(M).plan + 500), 'the "if everything planned is paid" figure moves with it');
  await tap('[data-dbgo]'); await page.waitForTimeout(500);
  ok(await ev(() => location.hash === '#p') && await ev(() => !!document.querySelector('[data-dn]')), 'a tap on the loans line opens the installments page where the loans are');

  // ---------- 2. a loan she gave takes from the remaining ----------
  await tap('[data-dn]'); await page.waitForTimeout(300);
  await page.selectOption('#d1', 'owed');
  const lab2 = await txt('#d7l');
  await fillSheet({ who: 'اسماء', what: 'سلفتها', amt: 300 });
  const note2 = await txt('#d7n');
  ok(lab2 === 'ينخصم من متبقي الفترة؟' && note2.includes('المتبقي ينقص') && note2.includes('300'), 'a loan she gives: the switch says "ينخصم من متبقي الفترة؟" and the note says the remaining drops', [lab2, note2]);
  await save1();
  ok((await ev(() => JSON.stringify(D.debts[1].cn))) === '{"k":"2026-11","a":-300}', 'it is counted as -300');
  ok((await toast()).includes('انخصم') && (await toast()).includes('300'), 'the toast says "انخصم 300 من متبقي …"', await toast());
  await month();
  ok((await rem()) === R0 + 200 && (await txt('[data-dbgo]')).includes('+200'), 'the remaining is R0 + 500 - 300 and the line says +200', [R0, await rem()]);

  // ---------- 3. the switch: off means nothing moves, and it can be counted later ----------
  await inst(); await tap('[data-dn]'); await page.waitForTimeout(300);
  await fillSheet({ who: 'عبد العزيز', what: 'سلفه', amt: 300, date: '2026-11-30', sw: '0' });
  const note3 = await txt('#d7n');
  ok(note3.includes('ما يتغير متبقي') && note3.includes('ديسمبر 2026'), 'switch off: the note says the remaining does not change', note3);
  await save1();
  ok(await ev(() => D.debts[2].cn === undefined), 'switch off: nothing is counted');
  await month(); ok((await rem()) === R0 + 200, 'the remaining did not move');
  await inst();
  const btn = await ev(() => { const b = document.querySelector('[data-dc="2"]'); return b ? { t: b.innerText, h: b.getBoundingClientRect().height } : null; });
  ok(btn && btn.t.includes('تسجيله في متبقي ديسمبر') && btn.h >= 40, 'an uncounted loan of an open period has a button to count it', btn);
  ok(await ev(() => !document.querySelector('[data-dc="0"]') && !document.querySelector('[data-dc="1"]')), 'the loans that are counted have no such button');
  await tap('[data-dc="2"]'); await page.waitForTimeout(400);
  ok((await ev(() => JSON.stringify(D.debts[2].cn))) === '{"k":"2026-11","a":300}' && (await toast()).includes('انضاف'), 'the button counts it (+300 in period 11) and says so');
  await month(); ok((await rem()) === R0 + 500, 'the remaining is R0 + 500', [R0, await rem()]);

  // ---------- 4. a date in a period that is over cannot be counted ----------
  await inst(); await tap('[data-dn]'); await page.waitForTimeout(300);
  await fillSheet({ who: 'سارة', what: 'قديمة', amt: 1100, date: '2026-09-23' });
  const cl = await ev(() => ({ dis: document.getElementById('d7').disabled, v: document.getElementById('d7').value, note: document.getElementById('d7n').textContent }));
  ok(cl.dis && cl.v === '0' && cl.note.includes('مقفلة') && cl.note.includes('ما يتغير شي'), 'a date in a period that is over: the switch is off and locked, the note says that period is closed', cl);
  await page.fill('#d6', '2026-12-04'); await page.waitForTimeout(100);
  const op = await ev(() => ({ dis: document.getElementById('d7').disabled, v: document.getElementById('d7').value }));
  ok(!op.dis && op.v === '1', 'moving the date back to an open period turns the switch back on', op);
  await page.fill('#d6', '2026-09-23'); await save1();
  ok(await ev(() => D.debts[3].cn === undefined && D.debts[3].date === '2026-09-23'), 'saved with that date: not counted');
  ok(await ev(() => !document.querySelector('[data-dc="3"]')), 'and no "count it" button for a period that is over');
  await month(); ok((await rem()) === R0 + 500, 'the remaining still did not move');

  // ---------- 5. editing a counted loan: amount, date, direction, switch ----------
  await inst();
  await tap('[data-de="0"]'); await page.waitForTimeout(300);
  const ed = await ev(() => ({ v: document.getElementById('d7').value, a: document.getElementById('d5').value, dis: document.getElementById('d7').disabled }));
  ok(ed.v === '1' && ed.a === '500' && !ed.dis, 'editing a counted loan: the switch is on', ed);
  await page.fill('#d5', '700'); await save1();
  ok((await ev(() => D.debts[0].cn.a)) === 700 && (await toast()).includes('700'), 'the amount follows: +700 (and a toast says so)');
  await month(); ok((await rem()) === R0 + 700, 'the remaining follows the new amount', [R0, await rem()]);
  await inst(); await tap('[data-de="0"]'); await page.waitForTimeout(300);
  await page.fill('#d6', '2026-12-27'); await page.waitForTimeout(100);
  ok((await txt('#d7n')).includes('يناير 2027'), 'a date after the pay day falls in the next period (يناير 2027) and the note says so', await txt('#d7n'));
  await save1();
  ok((await ev(() => D.debts[0].cn.k)) === '2026-12' && (await fl(2026, 12)) === 700 && (await fl(2026, 11)) === 0, 'the counting moved with the date: period 12 has +700, period 11 keeps only the other two (-300 +300 = 0)', [await fl(2026, 12), await fl(2026, 11)]);
  await month(); ok((await rem()) === R0, 'the remaining of this period no longer has the 700 (back to R0)', [R0, await rem()]);
  await inst(); await tap('[data-de="0"]'); await page.waitForTimeout(300);
  await page.fill('#d6', '2026-12-04'); await page.selectOption('#d7', '0'); await save1();
  ok(await ev(() => D.debts[0].cn === undefined), 'switch off while editing: the counting goes away');
  await tap('[data-de="0"]'); await page.waitForTimeout(300);
  await page.selectOption('#d7', '1'); await page.selectOption('#d1', 'owed'); await save1();
  ok((await ev(() => JSON.stringify(D.debts[0].cn))) === '{"k":"2026-11","a":-700}', 'switch on again with the other direction: -700');
  await tap('[data-de="0"]'); await page.waitForTimeout(300);
  await page.selectOption('#d1', 'owe'); await page.fill('#d5', '500'); await save1();
  ok((await ev(() => JSON.stringify(D.debts[0].cn))) === '{"k":"2026-11","a":500}', 'and back to the first loan: +500');

  // ---------- 6. payments ----------
  await month(); const R6 = await rem();
  await inst();
  await tap('[data-dp="1"]'); await page.waitForTimeout(300);          // the loan she gave (اسماء 300): a payment she receives
  const pl = await ev(() => ({ h: document.querySelector('#shb h3').textContent, lab: [...document.querySelectorAll('#shb label')].map(l => l.textContent).join('|'), v: document.getElementById('z2').value }));
  ok(pl.h.includes('استلام دفعة') && pl.lab.includes('تسجيلها كدخل في الفترة الحالية؟') && pl.v === '1', 'a payment received on a loan she gave asks if it is income of the current period (default yes)', pl);
  await page.fill('#z1', '100'); await page.click('#zs'); await page.waitForTimeout(500);
  ok((await ev(() => JSON.stringify(D.debts[1].pays[0].cn))) === '{"k":"2026-11","a":100}', 'the payment is counted: +100 in the current period');
  ok((await toast()).includes('انضاف') && (await toast()).includes('100'), 'a toast says so');
  await month(); ok((await rem()) === R6 + 100, 'the remaining grew by the payment received', [R6, await rem()]);
  await inst(); await tap('[data-dp="1"]'); await page.waitForTimeout(300);
  await page.selectOption('#z2', '0'); await page.fill('#z1', '50'); await page.click('#zs'); await page.waitForTimeout(500);
  ok(await ev(() => D.debts[1].pays.length === 2 && D.debts[1].pays[1].cn === undefined), 'a payment received with "no": kept on the loan, not counted in the period');
  await month(); ok((await rem()) === R6 + 100, 'and the remaining did not move');
  // paying back a loan she took: the existing way (a real expense of the current period) still works
  await inst(); await tap('[data-dp="0"]'); await page.waitForTimeout(300);
  const pl2 = await ev(() => ({ h: document.querySelector('#shb h3').textContent, lab: [...document.querySelectorAll('#shb label')].map(l => l.textContent).join('|') }));
  ok(pl2.h.includes('سداد دفعة') && pl2.lab.includes('تسجيلها كمصروف في الفترة الحالية؟'), 'a payment on a loan she took still asks if it is an expense of the current period', pl2);
  const nx = await ev(() => S.m[curBlock().m].x.length);
  await page.fill('#z1', '200'); await page.click('#zs'); await page.waitForTimeout(500);
  ok(await ev(a => S.m[curBlock().m].x.length === a + 1 && S.m[curBlock().m].x[a][0] === 'سداد دين: ماما' && S.m[curBlock().m].x[a][1] === 200 && S.m[curBlock().m].x[a][2] === 1 && S.m[curBlock().m].x[a][8] === 'debt', nx), 'the repayment is a paid row "سداد دين: ماما" of 200 in the current period, as before');
  ok(await ev(() => D.debts[0].pays[0].cn === undefined), 'and it adds no counting of its own');
  await month(); ok((await rem()) === R6 + 100 - 200, 'the remaining dropped by the repayment (the loan was +500, the repayment -200)', [R6, await rem()]);

  // ---------- 7. deleting ----------
  await inst(); await tap('[data-de="3"]'); await page.waitForTimeout(300);        // سارة, not counted
  await tap('#dd'); await page.waitForTimeout(150);
  ok((await txt('#dd')) === 'تأكيد الحذف' && (await txt('#ddn')) === '', 'delete asks to confirm; a loan that was not counted has nothing to warn about', [await txt('#dd'), await txt('#ddn')]);
  await tap('#dd'); await page.waitForTimeout(400);
  ok(await ev(() => D.debts.length === 3), 'confirmed: gone');
  await tap('[data-de="2"]'); await page.waitForTimeout(300);                        // عبد العزيز, counted +300 in an open period
  await tap('#dd'); await page.waitForTimeout(150);
  const dn = await txt('#ddn');
  ok(dn.includes('حذف الدين يلغي حسابه في متبقي الفترة') && !dn.includes('المقفلة'), 'deleting a loan counted in an open period warns that its counting goes away', dn);
  await month(); const R7 = await rem(); await inst(); await tap('[data-de="2"]'); await page.waitForTimeout(300); await tap('#dd'); await page.waitForTimeout(100); await tap('#dd'); await page.waitForTimeout(400);
  await month(); ok((await rem()) === R7 - 300 && await ev(() => D.debts.length === 2), 'and it does go away with it: the remaining dropped by 300', [R7, await rem()]);
  // a loan counted in a period that is over stays as an ordinary line of that period
  const b8 = await ev(() => { const before = tot(8).rem; D.debts.push({ id: 'dz', dir: 'owed', who: 'هند', what: 'قديمة', why: '', amt: 400, date: '2026-09-10', pays: [], cn: { k: '2026-8', a: -400 } }); save(); render(); return before - 400; });
  ok(await ev(b => tot(8).rem === b, b8), 'a counting that sits in a period that is over still moves that period (what was true when she saved it)');
  await inst(); const ix = await ev(() => D.debts.length - 1); await tap('[data-de="' + ix + '"]'); await page.waitForTimeout(300);
  const fzn = await ev(() => ({ v: document.getElementById('d7').value, dis: document.getElementById('d7').disabled, note: document.getElementById('d7n').textContent }));
  ok(fzn.v === '1' && fzn.dis && fzn.note.includes('انحسب في') && fzn.note.includes('(فترة مقفلة)') && fzn.note.includes('وما يتغير'), 'editing it: the switch is locked on and the note says it was counted in a period that is over and stays', fzn);
  await page.fill('#d5', '999'); await save1();
  ok(await ev(() => D.debts[D.debts.length - 1].cn.a === -400 && D.debts[D.debts.length - 1].amt === 999), 'a new amount changes the loan but not what that period counted');
  await ev(() => { go('m', 8); }); await page.waitForSelector('.big [data-c]'); await page.waitForTimeout(250);
  const l8 = await ev(() => { const b = document.querySelector('[data-dbgo]'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; });
  ok(l8.includes('سلف وديون هذي الفترة') && l8.includes('400'), 'the closed period shows its loans line (-400)', l8);
  const rem8 = await ev(() => tot(8).rem), x8 = await ev(() => (S.m[8].x || []).length), inc8 = await ev(() => (S.m[8].inc || []).length);
  await inst(); await tap('[data-de="' + ix + '"]'); await page.waitForTimeout(300); await tap('#dd'); await page.waitForTimeout(100);
  const dn2 = await txt('#ddn');
  ok(dn2.includes('المقفلة') && dn2.includes('بند عادي') && !dn2.includes('حذف الدين يلغي'), 'deleting it warns that its counting in the period that is over stays as an ordinary line', dn2);
  await tap('#dd'); await page.waitForTimeout(400);
  ok(await ev(a => tot(8).rem === a[0] && (S.m[8].x || []).length === a[1] + 1 && S.m[8].x[S.m[8].x.length - 1][0] === 'سلفة: هند' && S.m[8].x[S.m[8].x.length - 1][1] === 400 && S.m[8].x[S.m[8].x.length - 1][2] === 1, [rem8, x8]), 'after deleting it the closed period is exactly as it was: the 400 is now an ordinary paid line');
  ok(await ev(() => !D.debts.some(d => d.who === 'هند')), 'and the loan itself is gone');

  // ---------- 8. the old loans of this period start to count, once ----------
  await ev(() => { D.debts = []; delete D.dbv; save(); render(); }); await month(); const R8 = await rem();
  const old = [
    { id: 'd1', dir: 'owe', who: 'عبد العزيز', what: 'سلفه', why: 'اطلب عامله لامي', amt: 300, date: '2026-11-30', pays: [] },
    { id: 'd2', dir: 'owed', who: 'اسماء', what: 'سلفتها', why: '', amt: 1100, date: '2026-09-23', pays: [] },
    { id: 'd3', dir: 'owe', who: 'ماما', what: '٥٠٠', why: 'معرض الكتاب', amt: 500, date: '2026-12-11', pays: [] }];
  const mig = await ev(o => { const j = JSON.parse(JSON.stringify(D)); j.debts = o; delete j.dbv; applyState(j); return { f: DB.flow(D, 2026, 11), dbv: D.dbv, cns: D.debts.map(d => d.cn ? d.cn.k + ':' + d.cn.a : '-').join(',') }; }, old);
  ok(mig.f === 800 && mig.dbv === 1 && mig.cns === '2026-11:300,-,2026-11:500', 'old data from 1.13.0: the two loans of this period (عبد العزيز 300, ماما 500) start to count; اسماء (a period that is over, and a loan she gave) does not', mig);
  await month(); ok((await rem()) === R8 + 800, 'the remaining of this period went up by 800', [R8, await rem()]);
  const again = await ev(() => { const j = JSON.parse(JSON.stringify(D)); applyState(j); return DB.flow(D, 2026, 11); });
  ok(again === 800, 'restoring the same data again does not count them twice');
  await ev(() => { D.debts[0].cn = undefined; delete D.debts[0].cn; save(); render(); });
  const again2 = await ev(() => { const j = JSON.parse(JSON.stringify(D)); applyState(j); return { f: DB.flow(D, 2026, 11), cn: !!D.debts[0].cn }; });
  ok(again2.f === 500 && !again2.cn, 'a loan she switched off stays off after a restore', again2);

  // ---------- 9. backup round trip, damaged data ----------
  const rt = await ev(() => { const a = DB.flow(D, 2026, 11), j = JSON.stringify(D), o = JSON.parse(j); applyState(o); return { a, b: DB.flow(D, 2026, 11), cn: JSON.stringify(D.debts[2].cn) }; });
  ok(rt.a === rt.b && rt.cn === '{"k":"2026-11","a":500}', 'a saved backup brings the counting back (export, import)', rt);
  await ev(() => { D.debts = [null, 'x', { who: 'أ', what: 'ب', amt: 'q', date: 5, pays: 'x', cn: { k: 'bad', a: 'z' } }, { who: 'ج', what: 'د', amt: 10, date: '2026-12-04', pays: [null, { a: 'x', cn: 5 }], cn: { k: '2026-11', a: 'nan' } }, { who: 'ه', what: 'و', dir: 'owe', amt: 25, date: '2026-12-04', pays: [], cn: { k: '2026-11', a: 25 } }]; });
  const dmg = await ev(() => { try { render(); return { ok: true, f: DB.flow(D, 2026, 11), r: tot(M).fl }; } catch (e) { return { ok: false, e: String(e) }; } });
  ok(dmg.ok && dmg.f === 25 && dmg.r === 25, 'damaged debts (null entries, text numbers, bad counting) never break the Month page; only the good counting is used', dmg);
  await inst();
  const dmgp = await ev(() => ({ cards: document.querySelectorAll('#app .card').length, has: !!document.querySelector('[data-dn]'), btns: [...document.querySelectorAll('[data-de]')].map(b => b.dataset.de).join(','), undef: document.getElementById('app').innerText.includes('undefined') || document.getElementById('app').innerText.includes('NaN') }));
  ok(dmgp.has && dmgp.btns === '2,3,4' && !dmgp.undef, 'damaged debts never break the installments page: the good cards keep their own numbers (2,3,4), nothing prints "undefined" or "NaN"', dmgp);
  await tap('[data-dp="3"]'); await page.waitForTimeout(300); await page.click('#zs'); await page.waitForTimeout(400);
  ok(await ev(() => Array.isArray(D.debts[3].pays) && D.debts[3].pays.length >= 2), 'a payment on a loan whose payments were damaged still works');
  await reset();

  // ---------- 10. the assistant sees the loans ----------
  await ev(() => { D.debts = [{ id: 'q', dir: 'owe', who: 'ن', what: 'م', amt: 250, date: '2026-12-04', pays: [], cn: { k: '2026-11', a: 250 } }]; save(); render(); });
  const ai = await ev(() => { const s = AI.snapshot('summary'); return { loans: s.loans, text: AIC.build(s, 'summary') }; });
  ok(ai.loans === 250 && ai.text.includes('Loans and debts counted in this period') && ai.text.includes('already inside the remaining): 250'), 'the assistant is told about the loans counted in the period (and that they are already inside the remaining)', ai.text.split('\n').filter(l => /Loans|Remaining/.test(l)));
  await reset();
  const ai0 = await ev(() => AIC.build(AI.snapshot('summary'), 'summary'));
  ok(!ai0.includes('Loans and debts'), 'with no loans the assistant text has no loans line');

  // ---------- 10b. spoken to a man (the friends' edition): every new sentence is already in the masculine ----------
  await ev(() => { document.getElementById('shb').innerHTML = ''; D.gen = 'm'; D.debts = [{ id: 'm1', dir: 'owe', who: 'خالد', what: 'سلفة', amt: 200, date: '2026-12-04', pays: [], cn: { k: '2026-11', a: 200 } }, { id: 'm2', dir: 'owe', who: 'سعد', what: 'سلفة', amt: 90, date: '2026-12-05', pays: [] }, { id: 'm3', dir: 'owed', who: 'فهد', what: 'سلفة', amt: 70, date: '2026-12-05', pays: [{ d: '2026-12-06', a: 10 }] }]; save(); render(); });
  await inst();
  const man = async (tag) => { const bad = await ev(() => { const out = []; ['app', 'shb'].forEach(id => { const root = document.getElementById(id); if (!root || (id === 'shb' && !document.getElementById('sh').classList.contains('on'))) return; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const s = n.nodeValue; if (s && s.trim() && GEN.text(s) !== s) out.push(s.trim().slice(0, 60)); } }); return out; }); ok(bad.length === 0, 'in the masculine nothing on screen is still feminine: ' + tag, bad.slice(0, 4)); };
  await man('the installments page');
  const mt = await ev(() => document.getElementById('app').innerText.replace(/\s+/g, ' '));
  ok(mt.includes('تسجيله في متبقي ديسمبر') && !mt.includes('سجّليه') && mt.includes('محسوب في متبقي ديسمبر 2026') && mt.includes('استلمت') && !mt.includes('استلمتي'), 'the loan cards speak to a man (تسجيله، استلمت)', mt.slice(0, 300));
  await tap('[data-de="1"]'); await page.waitForTimeout(300); await man('the loan sheet'); await tap('#dc'); await page.waitForTimeout(250);
  await tap('[data-dp="0"]'); await page.waitForTimeout(300); await man('the payment sheet (a loan he took)');
  ok((await txt('#shb')).includes('تسجيلها كمصروف في الفترة الحالية؟'), 'the payment question is "تسجيلها كمصروف …؟"');
  await tap('#zc'); await page.waitForTimeout(250);
  await tap('[data-dp="2"]'); await page.waitForTimeout(300); await man('the payment sheet (a loan he gave)');
  ok((await txt('#shb')).includes('تسجيلها كدخل في الفترة الحالية؟'), 'and "تسجيلها كدخل …؟" for a payment he receives');
  await tap('#zc'); await page.waitForTimeout(250);
  await ev(() => { delete D.gen; save(); render(); });
  await reset();

  // ---------- 11. phone widths ----------
  await ev(() => { D.debts = [{ id: 'q', dir: 'owe', who: 'عبد العزيز الطويل جداً جداً', what: 'سلفه كبيرة جداً بدون مبرر', why: 'سبب طويل طويل طويل طويل طويل', amt: 1234567.5, date: '2026-12-04', pays: [], cn: { k: '2026-11', a: 1234567.5 } }, { id: 'r', dir: 'owe', who: 'ب', what: 'ج', amt: 5, date: '2026-12-04', pays: [] }]; save(); render(); });
  for (const w of [320, 360, 390]) {
    await page.setViewportSize({ width: w, height: 760 });
    await inst(); await page.waitForTimeout(1100);   // the page slides in for a moment: measure after it has settled
    const ov = await ev(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    ok(ov.sw <= ov.cw + 1, 'the installments page with loans does not scroll sideways at ' + w + ' px', ov);
    await tap('[data-de="0"]'); await page.waitForTimeout(300);
    const so = await ev(() => { const b = document.getElementById('shb'); const el = document.getElementById('d7'), n = document.getElementById('d7n'); return { sw: b.scrollWidth, cw: b.clientWidth, h: el.getBoundingClientRect().height, nw: n.getBoundingClientRect().width, nr: n.getBoundingClientRect().right, vw: innerWidth }; });
    ok(so.sw <= so.cw + 1 && so.h >= 40 && so.nr <= so.vw + 1, 'the loan sheet fits at ' + w + ' px (no sideways scroll, the switch is 40 px or taller)', so);
    await tap('#dc'); await page.waitForTimeout(200);
    await month(); await page.waitForTimeout(1100);
    const mv = await ev(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    ok(mv.sw <= mv.cw + 1, 'the Month page with the loans line does not scroll sideways at ' + w + ' px', mv);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await reset();

  // ---------- 12. the page stayed clean ----------
  ok(errs.length === 0, 'no page errors, dialogs or network requests', errs.slice(0, 5));
  await br.close();
  console.log(fails ? fails + ' FAILED of ' + (fails + passes) : 'all ' + passes + ' debts UI checks pass');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
