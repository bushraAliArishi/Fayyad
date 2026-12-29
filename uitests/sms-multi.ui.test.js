// 1.16.1, the review sheet of a bank message (assets/www/sms.js), driven in the real page with a fake phone bridge:
//  (a) a transfer that repays a loan whose name is written another way («عبد الاله» in her loan, «عبدالاله عريشي» in the bank's message), with the repayment
//      not yet recorded, already recorded from the debts page, or the loan already finished: it is never counted twice, and she can link the message to what is recorded;
//  (b) one message that pays several instalments (Tabby / Tamara) or several items at once: a checklist with the running total, saved only when the total is the amount.
// What it proves: every choice writes exactly what it says into her months and debts, nothing else changes, a refused save changes nothing.
const { chromium } = require('playwright');
const path = require('path');

const PAGE = process.env.FAYYAD_PAGE || 'file:///home/claude/fayyad-app/work/assets/www/index.html';
const SHOTS = path.join(__dirname, 'shots');
const NOW = '2026-12-22T10:00:00+03:00';
const T = d => new Date(d + '+03:00').getTime();

let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

// the phone bridge, reduced to what the page needs at start and what the bank-message code calls
function fakeBridge() {
  var KEY = '__fakedb';
  function db() { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  window.__toasts = []; window.__fetches = [];
  window.SPNative = {
    dbGet: function (k) { var d = db(); return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
    dbSet: function (k, v) { if (!/^[a-z0-9_.-]{1,40}$/.test(k) || v.length > 1500000) return false; var d = db(); d[k] = v; sessionStorage.setItem(KEY, JSON.stringify(d)); return true; },
    scheduleReminders: function () {},
    notifStatus: function () { return 'granted'; },
    requestNotifPermission: function () {},
    testNotification: function () {},
    fetchText: function (id) { setTimeout(function () { window.__fetchDone(id, false, ''); }, 5); },
    openUrl: function () {},
    httpGet: function (id) { setTimeout(function () { window.__httpDone(id, 0, ''); }, 5); },
    exportBackup: function (n, j) { window.__export = [n, j]; return 'تم حفظ النسخة في مجلد التنزيلات: ' + n; },
    pickBackup: function () { setTimeout(function () { window.__backupPicked(sessionStorage.getItem('__pick')); }, 20); },
    isDark: function () { return false; },
    version: function () { return '1.0.0'; },
    toast: function (s) { window.__toasts.push(String(s)); },
    haptic: function () {},
    openAppSettings: function () {},
    smsStatus: function () { return sessionStorage.getItem('__smsperm') || 'denied'; },
    requestSms: function () {},
    takeShared: function () { var t = sessionStorage.getItem('__shared') || ''; sessionStorage.removeItem('__shared'); return t; },
    openAppInfo: function () {},
    readSms: function (since, senders, max) {
      if ((sessionStorage.getItem('__smsperm') || 'denied') !== 'granted') return '[]';
      var all = JSON.parse(sessionStorage.getItem('__sms') || '[]'), allow = null;
      if (senders && senders.length > 2) allow = JSON.parse(senders).map(function (x) { return x.toLowerCase(); });
      return JSON.stringify(all.filter(function (m) { return m.d > +since && (allow ? allow.indexOf(m.a.toLowerCase()) >= 0 : (/\p{L}/u.test(m.a) || /^[0-9\u0660-\u0669\u06F0-\u06F9]{3,6}$/.test(m.a))); })
        .sort(function (x, y) { return y.d - x.d; }).slice(0, +max || 600));
    }
  };
}

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(fakeBridge); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });

  const ev = (f, a) => page.evaluate(f, a);
  const shot = async n => { await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const section = async (name, fn) => { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; const e0 = errs.length; try { await fn(); } catch (e) { fails++; console.log('FAIL ' + name + ' threw: ' + e.message.split('\n')[0] + (process.env.STACK ? '\n' + e.stack.split('\n').slice(0, 4).join('\n') : '')); } if (errs.length > e0) { fails++; console.log('FAIL ' + name + ' produced errors', errs.slice(e0)); } };
  const fresh = async () => { await page.clock.setFixedTime(new Date(NOW)); await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(300); };
  const grant = async m => { await ev(x => { sessionStorage.setItem('__sms', JSON.stringify(x)); sessionStorage.setItem('__smsperm', 'granted'); }, m); await ev(() => window.__smsChanged()); await page.waitForTimeout(300); };
  const toast = () => ev(() => (document.getElementById('fxt') || {}).innerText || '');
  const open = async h => { const i = await ev(x => D.sms.pend.findIndex(p => p.h === x), h); await ev(k => smsReview(k), i); await page.waitForSelector('#smok'); await page.waitForTimeout(100); };
  const openMer = async mer => { const h = await ev(x => (D.sms.pend.filter(p => (p.mer || '') === x)[0] || {}).h, mer); if (!h) throw new Error('no pending message for ' + mer); await open(h); return h; };
  const pend = () => ev(() => D.sms.pend.map(p => ({ h: p.h, mer: p.mer, kind: p.kind, amt: p.amt, src: p.src })));
  const links = () => ev(() => (D.sms.links || []).map(l => Object.assign({}, l)));
  const mon = m => ev(k => { const d = D.yrs[2026].m[k]; return { x: d.x.map(r => ({ n: r[0], a: r[1], paid: r[2], note: r[4], g: r[8], plan: r[6] || '', lab: r[7] || '' })), v: JSON.parse(JSON.stringify(d.v)) }; }, m);
  const debts = () => ev(() => JSON.parse(JSON.stringify(D.debts || [])));
  const snap = () => ev(() => JSON.stringify({ y: D.yrs, d: D.debts, map: D.sms.map, links: D.sms.links }));
  const sheet = () => ev(() => document.getElementById('shb').innerText);
  const lockNote = () => ev(() => [...document.querySelectorAll('#shb .mut')].map(d => d.textContent.replace(/\s+/g, ' ').trim()).filter(t => t.indexOf('هذا الشهر مقفل') >= 0).join(' | '));
  const opt = sel => ev(s => [...document.querySelectorAll(s + ' option')].map(o => o.value + ':' + o.textContent.trim()), sel);
  const val = id => ev(x => document.getElementById(x).value, id);
  const vis = id => ev(x => { const e = document.getElementById(x); return !!e && e.offsetParent !== null && getComputedStyle(e).display !== 'none'; }, id);
  const txt = id => ev(x => (document.getElementById(x) || {}).innerText || '', id);
  const okBtn = () => ev(() => { const b = document.getElementById('smok'); return { t: b.textContent.trim(), off: !!b.disabled }; });
  const grp = () => ev(() => [...document.querySelectorAll('#sm3 optgroup')].map(g => g.label));
  const ticks = () => ev(() => [...document.querySelectorAll('#smmulti input.smmk')].map(x => ({ k: x.dataset.k, on: x.checked })));
  const tickedKeys = async () => (await ticks()).filter(x => x.on).map(x => x.k);
  const tick = async (k, on) => { const l = page.locator('#smmulti input.smmk[data-k="' + k + '"]'); if (on === false) await l.uncheck(); else await l.check(); await page.waitForTimeout(60); };
  const setAmt = async v => { await page.fill('#sm2', String(v)); await page.waitForTimeout(60); };

  // ---- the data of these tests ----
  const B = 'AlRajhiBank';
  const abdul = { a: B, d: T('2026-12-03T10:28:00'), b: 'حوالة داخلية صادرة بـSR 500\nمن1843\nلـ3980;عبدالاله عريشي\n26/12/3 10:27' };   // her real message
  const tabby = (amt, day, hm) => ({ a: 'Tabby', d: T('2026-12-' + day + 'T' + (hm || '13:30') + ':00'), b: 'Purchase SAR ' + amt + ' at SOMEWHERE card ending 4417' });
  const tamara = (amt, day, hm) => ({ a: 'Tamara', d: T('2026-12-' + day + 'T' + (hm || '14:30') + ':00'), b: 'Purchase SAR ' + amt + ' at SOMEWHERE card ending 4417' });
  const payTo = (amt, day, who, hm) => ({ a: B, d: T('2026-12-' + day + 'T' + (hm || '12:10') + ':00'), b: 'Outgoing Transfer SAR ' + amt + ' To: ' + who });
  // the loan from Abdulilah, called by the short name; how much of it was repaid and whether the repayment is already a line of the month
  const seedLoan = (amt, paid, line) => ev(x => {
    D.debts = [{ id: 'dd1', dir: 'owe', who: 'عبد الاله', what: 'سلفة', why: '', amt: x[0], date: '2026-11-20', pays: x[1] ? [{ d: '2026-12-03', a: x[1] }] : [] }];
    if (x[2]) D.yrs[2026].m[11].x.push(['سداد دين: عبد الاله', x[1], 1, 0, 'سلفة', '', '', '', 'debt', 0]);
    save();
  }, [amt, paid, line]);
  // known amounts on two items of December (the demo items may have none)
  const seedItems = () => ev(() => { const d = D.yrs[2026].m[11]; d.v['2'] = [200, 0]; d.v['3'] = [300, 0]; if (d.au) { delete d.au['2']; delete d.au['3']; } save(); });
  const seedPlans = () => ev(() => {
    addPlan({ id: 'ptab', prov: 'تابي', what: 'جوال', amt: 187.5, n: 4, sy: 2026, sm: 11, note: '', dd: 0 });
    addPlan({ id: 'ptam', prov: 'تمارا', what: 'سماعة', amt: 125, n: 3, sy: 2026, sm: 11, note: '', dd: 0 });
    save();
  });
  const KT = ['p:2026:11:ptab', 'p:2026:12:ptab', 'p:2027:1:ptab', 'p:2027:2:ptab'];
  const KM = ['p:2026:11:ptam', 'p:2026:12:ptam', 'p:2027:1:ptam'];
  const ready = async (msgs, ...seeds) => { await fresh(); for (const s of seeds) await s(); await grant(msgs); };

  // ================= (a) the transfer that repays the loan =================
  await section('loan: a name written another way, repayment not recorded yet', async () => {
    await ready([abdul], () => seedLoan(1500, 0, false));
    const m0 = await mon(11);
    await openMer('عبدالاله عريشي');
    ok(await val('sm3') === 'pay', 'the loan «عبد الاله» is found for «عبدالاله عريشي»: repayment is chosen', await opt('#sm3'));
    ok(await vis('smpw') && await val('smwho') === 'عبد الاله', 'the person field shows the loan', await val('smwho'));
    ok(/عليك سلفة لـ«عبد الاله» \(المتبقي 1,500\)/.test(await txt('smwhy')), 'the line says why', await txt('smwhy'));
    ok((await okBtn()).t === 'تسجيل السداد' && !(await okBtn()).off, 'the button says it records the repayment');
    await page.click('#smok'); await page.waitForTimeout(300);
    const d = await debts(), m = await mon(11);
    ok(d.length === 1 && d[0].pays.length === 1 && d[0].pays[0].a === 500 && d[0].pays[0].d === '2026-12-03', 'the repayment is on the loan, dated by the message', d);
    ok(m.x.length === m0.x.length + 1 && m.x[m.x.length - 1].n === 'سداد دين: عبد الاله' && m.x[m.x.length - 1].a === 500 && m.x[m.x.length - 1].paid === 1, 'one paid line «سداد دين» in the month', m.x[m.x.length - 1]);
    ok((await pend()).length === 0, 'the message is done');
  });

  await section('loan: the repayment is already in the month (entered from the debts page)', async () => {
    await ready([abdul], () => seedLoan(1500, 500, true));
    const before = await snap(), m0 = await mon(11);
    await openMer('عبدالاله عريشي');
    const v = await val('sm3'), o = await opt('#sm3'), g = await grp();
    ok(/^d:x:\d+$/.test(v) && /سداد دين: عبد الاله/.test((o.filter(x => x.startsWith(v + ':'))[0] || '')), '«already recorded» is chosen and it is the line «سداد دين: عبد الاله»', { v, o });
    ok(g.some(x => /مسجّلة أصلاً بنفس المبلغ/.test(x)), 'the group is called «مسجّلة أصلاً بنفس المبلغ»', g);
    ok(o.some(x => x.startsWith('pay:')), 'the repayment choice is still there (the loan is open)');
    ok(/مسجّل عندك «سداد دين: عبد الاله» بنفس المبلغ/.test(await txt('smwhy')), 'the line says why', await txt('smwhy'));
    ok(/اختاري «مسجّلة أصلاً» تحت/.test(await sheet()), 'the warning at the top tells her where to go', (await sheet()).slice(0, 400));
    ok((await okBtn()).t === 'تعليمها مسجّلة', 'the button says it marks the message as recorded');
    await shot('sms-multi-1-already-recorded');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await mon(11), d = await debts();
    ok(JSON.stringify(m) === JSON.stringify(m0) && d[0].pays.length === 1 && d[0].pays[0].a === 500, 'nothing was counted twice: the month and the loan are exactly as before', { d: d[0].pays });
    ok((await pend()).length === 0 && /ما انحسبت مرة ثانية/.test(await toast()), 'the message is done and the toast says it was not counted again', await toast());
    const after = await snap();
    ok(before === after, 'nothing else changed (months, debts, learned shops, links)');
  });

  await section('loan: the loan is already finished', async () => {
    await ready([abdul], () => seedLoan(500, 500, true));
    await openMer('عبدالاله عريشي');
    const o = await opt('#sm3');
    ok(/^d:x:\d+$/.test(await val('sm3')), 'the recorded repayment is chosen', await val('sm3'));
    ok(!o.some(x => x.startsWith('pay:')), 'no repayment choice (nothing is left to repay)', o);
    const m0 = await mon(11);
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(JSON.stringify(await mon(11)) === JSON.stringify(m0) && (await pend()).length === 0, 'nothing changed and the message is done');
  });

  await section('loan: tick the link and the next message of this person is understood', async () => {
    await ready([abdul], () => seedLoan(500, 500, true));
    await openMer('عبدالاله عريشي');
    ok(!(await ev(() => document.getElementById('smlkon').disabled)), 'the link box is offered for a recorded repayment');
    await page.check('#smlkon'); await page.waitForTimeout(80);
    await page.click('#smok'); await page.waitForTimeout(300);
    const L = await links();
    ok(L.length === 1 && L[0].a === 'pay' && L[0].who === 'عبد الاله' && L[0].k === 'out' && L[0].w === 'عبدالاله عريشي', 'a repayment link for «عبد الاله» was made', L);
  });

  await section('loan: another person with a similar name is not the loan', async () => {
    await ready([abdul], () => ev(() => { D.debts = [{ id: 'dd2', dir: 'owe', who: 'عبدالله', what: 'سلفة', why: '', amt: 500, date: '2026-11-20', pays: [] }]; save(); }));
    await openMer('عبدالاله عريشي');
    ok(await val('sm3') !== 'pay' && !/عليك سلفة/.test(await txt('smwhy')), 'the choice is not the repayment of «عبدالله»', { v: await val('sm3'), w: await txt('smwhy') });
  });

  await section('already recorded: a paid item of that amount can be chosen, and linked as an item', async () => {
    await ready([payTo(500, '05', 'Some Landlord')], () => ev(() => { const d = D.yrs[2026].m[11]; d.v['3'] = [500, 1]; save(); }));
    await openMer('Some Landlord');
    const o = await opt('#sm3'), mine = o.filter(x => /^d:i:3:/.test(x))[0];
    ok(!!mine && /أقساط تمارا|500/.test(mine), 'the paid item shows in the group «مسجّلة أصلاً»', o);
    ok(await val('sm3') === 'new', 'it is not chosen by itself (only the repayment of a loan is: a name must agree)', await val('sm3'));
    await page.selectOption('#sm3', 'd:i:3'); await page.waitForTimeout(80);
    ok((await okBtn()).t === 'تعليمها مسجّلة' && !(await vis('smnew')), 'choosing it: the button changes, the new-expense fields hide');
    await page.check('#smlkon'); await page.waitForTimeout(80);
    const before = await snap();
    await page.click('#smok'); await page.waitForTimeout(300);
    const L = await links();
    ok(L.length === 1 && L[0].a === 'item' && String(L[0].it) === '3', 'an item link was made', L);
    const m = await mon(11);
    ok(JSON.stringify(m.v['3']) === JSON.stringify([500, 1]), 'the item is exactly as it was', m.v['3']);
    ok((await pend()).length === 0, 'the message is done');
    ok(before !== await snap() && JSON.parse(await snap()).links.length === 1, 'only the link was added');
  });

  await section('already recorded: changing the amount after choosing refuses the save', async () => {
    await ready([abdul], () => seedLoan(500, 500, true));
    await openMer('عبدالاله عريشي');
    const before = await snap();
    await setAmt(450);
    await page.click('#smok'); await page.waitForTimeout(200);
    ok(/تغيّر مبلغها|ما عادت موجودة/.test(await toast()) && (await pend()).length === 1 && before === await snap(), 'a message that says so, the message still waits, nothing changed', await toast());
  });

  await section('auto: a repayment link holds a message when the same amount is already paid in the month', async () => {
    await ready([], () => seedLoan(1500, 500, true));
    const r = await ev(() => {
      const p = { kind: 'out', sub: 'transfer', mer: 'عبدالاله عريشي', amt: 500, cur: 'SAR', ts: new Date('2026-12-03T10:28:00+03:00').getTime(), src: 'AlRajhiBank', raw: '' };
      const L = { id: 'k1', k: 'out', src: 'alrajhibank', sub: 'transfer', w: 'عبدالاله عريشي', a: 'pay', who: 'عبد الاله', at: 1 };
      const a = smsLinkPlan(L, p, smsLinkEnv(L, p));
      D.yrs[2026].m[11].x = D.yrs[2026].m[11].x.filter(q => q[0] !== 'سداد دين: عبد الاله');
      D.yrs[2026].m[11].v['22'] = (D.yrs[2026].m[11].v['22'] || [0, 0]).slice(); D.yrs[2026].m[11].v['22'] = [123, 1];
      const b = smsLinkPlan(L, p, smsLinkEnv(L, p));
      return { a: a.why, aok: a.ok, b: b.why, bok: b.ok };
    });
    ok(r.a === 'dup' && !r.aok, 'with the repayment already in the month the link waits for her (reason: dup)', r);
    ok(r.b === '' && r.bok, 'with nothing equal in the month and enough still owed the link may act', r);
  });

  // ================= (b) one message, several payments =================
  await section('several: two Tabby instalments in one message are ticked by themselves', async () => {
    await ready([tabby('375.00', '03')], seedPlans, seedItems);
    const m0 = await mon(11), m12 = await mon(12);
    await openMer('SOMEWHERE');
    const o = await opt('#sm3');
    ok(await val('sm3') === 'multi' && o.some(x => x.startsWith('multi:')), 'the choice «أكثر من بند أو قسط» is chosen', { v: await val('sm3'), o });
    ok(await vis('smmulti') && !(await vis('smnew')) && !(await vis('smcarry')), 'the checklist shows, the new-expense fields do not');
    ok(JSON.stringify(await tickedKeys()) === JSON.stringify([KT[0], KT[1]]), 'the first two Tabby instalments are ticked', await tickedKeys());
    ok(/مبلغ الرسالة يساوي مجموع قسطين \(تابي\)/.test(await txt('smwhy')), 'the line says why', await txt('smwhy'));
    ok(/المجموع 375 يطابق مبلغ الرسالة ✓/.test(await txt('smmt')), 'the total line says it matches', await txt('smmt'));
    const b = await okBtn();
    ok(b.t === 'تعليمها مدفوعة (2)' && !b.off, 'the button counts them and is on', b);
    const pn = await txt('smmulti');
    ok(/^تابي/m.test(pn) && /4 أقساط • 750/.test(pn) && /^بنود هذا الشهر/m.test(pn) && !/^تمارا/m.test(pn), 'groups: Tabby (the plan the message matches, 4 instalments, 750) and the items of the month; Tamara has no part in a Tabby message', pn.slice(0, 500));
    ok(!(await ev(() => document.getElementById('smlkon').checked)) && await ev(() => document.getElementById('smlkon').disabled), 'no link can be made from this choice');
    await shot('sms-multi-2-two-instalments');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m1 = await mon(11), m2 = await mon(12), y27 = await ev(() => D.yrs[2027].m[1].x.concat(D.yrs[2027].m[2].x).filter(r => r[6] === 'ptab').map(r => r[2]));
    const row = (m, id) => m.x.filter(r => r.plan === id)[0];
    ok(row(m1, 'ptab').paid === 1 && row(m1, 'ptab').a === 187.5 && row(m2, 'ptab').paid === 1 && row(m2, 'ptab').a === 187.5, 'December and January instalments are paid, with their own amounts', [row(m1, 'ptab'), row(m2, 'ptab')]);
    ok(y27.every(x => !x), 'the later instalments are untouched', y27);
    ok(/رسالة بنك/.test(row(m1, 'ptab').note) && /رسالة بنك/.test(row(m2, 'ptab').note), 'each carries the note of the message', row(m1, 'ptab').note);
    ok(m1.x.length === m0.x.length && m2.x.length === m12.x.length, 'no new line was added anywhere');
    ok(JSON.stringify(m1.v) === JSON.stringify(m0.v), 'the items are untouched');
    ok((await pend()).length === 0 && /علّمت قسطين مدفوعين \(المجموع 375\) ✓/.test(await toast()), 'the message is done and the toast counts them', await toast());
    ok(await ev(() => JSON.stringify(smsD().map)) === '{}' || (await ev(() => Object.keys(smsD().map).length)) === 0, 'the shop was not learned for the next message');
  });

  await section('several: the running total, and the button only when it is the amount', async () => {
    await ready([tabby('375.00', '03')], seedPlans, seedItems);
    await openMer('SOMEWHERE');
    await tick(KT[1], false);
    ok(/المجموع 187\.5 من 375: ناقص 187\.5/.test(await txt('smmt')) && (await okBtn()).off && (await okBtn()).t === 'تعليمها مدفوعة (1)', 'one instalment: «ناقص 187.5», button off', { t: await txt('smmt'), b: await okBtn() });
    await tick(KT[0], false);
    ok(/اختاري الأقساط والبنود اللي دفعتيها\. مبلغ الرسالة 375\./.test(await txt('smmt')) && (await okBtn()).off && (await okBtn()).t === 'تعليمها مدفوعة (0)', 'nothing ticked: the instruction, button off', { t: await txt('smmt'), b: await okBtn() });
    await tick(KT[0]); await tick(KT[1]); await tick(KT[2]);
    ok(/المجموع 562\.5 من 375: زايد 187\.5/.test(await txt('smmt')) && (await okBtn()).off, 'three instalments: «زايد 187.5», button off', await txt('smmt'));
    await tick(KT[2], false);
    ok(!(await okBtn()).off, 'back to two: the button is on again');
    await setAmt(380);
    ok(/المجموع 375 من 380: ناقص 5/.test(await txt('smmt')) && (await okBtn()).off, 'she changes the message amount: the total line follows and the button goes off', await txt('smmt'));
    await setAmt(375);
    ok(!(await okBtn()).off, 'the amount is back: on');
    await setAmt('');
    ok(/مبلغ الرسالة مطلوب/.test(await txt('smmt')) && (await okBtn()).off, 'no amount: the line asks for it', await txt('smmt'));
  });

  await section('several: instalments and items together, each with its own amount', async () => {
    await ready([tabby('387.50', '03')], seedPlans, seedItems);
    await ev(() => { const d = D.yrs[2026].m[11]; d.v['2'] = [200, 0, 5]; d.au = d.au || {}; d.au['2'] = 1; save(); });   // item 2 has a third cell and an amount that came from the history
    const m0 = await mon(11);
    await openMer('SOMEWHERE');
    ok(await val('sm3') !== 'multi', 'no combination of instalments gives 387.5, so nothing is chosen for her', await val('sm3'));
    await page.selectOption('#sm3', 'multi'); await page.waitForTimeout(80);
    ok((await tickedKeys()).length === 0, 'nothing is ticked', await tickedKeys());
    const ks = (await ticks()).map(x => x.k);
    ok(KT.every(k => ks.includes(k)) && ks.includes('i:2') && ks.includes('i:3') && !ks.some(k => /ptam/.test(k)), 'the rows: the 4 Tabby instalments, the items with an amount, no Tamara', ks);
    await tick(KT[0]); await tick('i:2');
    ok(/المجموع 387\.5 يطابق مبلغ الرسالة ✓/.test(await txt('smmt')) && !(await okBtn()).off && (await okBtn()).t === 'تعليمها مدفوعة (2)', 'one instalment and one item: it matches', { t: await txt('smmt'), b: await okBtn() });
    await shot('sms-multi-3-mixed');
    ok(!(await vis('smwhy')), 'the reason for the old suggestion (one instalment) is hidden while she builds her own selection');
    ok(!(await vis('smlkon')), 'no link box in this choice');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await mon(11);
    ok(m.x.filter(r => r.plan === 'ptab')[0].paid === 1 && m.v['2'][0] === 200 && m.v['2'][1] === 1 && JSON.stringify(m.v['3']) === JSON.stringify(m0.v['3']), 'the instalment and item «2» (200) are paid; item «3» is not', { v2: m.v['2'], v3: m.v['3'] });
    ok(/علّمت قسطين|علّمت بندين/.test(await toast()) || /علّمت 2/.test(await toast()) || /مدفوعين/.test(await toast()), 'the toast says two were marked', await toast());
    ok(JSON.stringify(m.v['2']) === '[200,1,5]', 'the item keeps its third cell', m.v['2']);
    ok(await ev(() => !(D.yrs[2026].m[11].au || {})['2']), 'and it is no longer marked as an automatic amount', await ev(() => JSON.stringify(D.yrs[2026].m[11].au)));
  });

  await section('several: a long list is a window with the total above it', async () => {
    await ready([tabby('80.00', '03')], seedPlans, seedItems, () => ev(() => { addPlan({ id: 'plong', prov: 'تابي', what: 'طويل', amt: 40, n: 20, sy: 2026, sm: 11, note: '', dd: 0 }); save(); }));
    await openMer('SOMEWHERE');
    const ks = (await ticks()).map(x => x.k);
    ok(ks.filter(k => /^p:/.test(k)).length === 24, 'the instalments of both Tabby plans are listed (4 + 20)', ks.length);
    ok(JSON.stringify(ks.filter(k => /^p:/.test(k)).slice(0, 6)) === JSON.stringify(['p:2026:11:ptab', 'p:2026:11:plong', 'p:2026:12:ptab', 'p:2026:12:plong', 'p:2027:1:ptab', 'p:2027:1:plong']), 'the rows follow the months, the two plans side by side (not one plan after the other)', ks.slice(0, 8));
    ok(JSON.stringify(await tickedKeys()) === JSON.stringify(['p:2026:11:plong', 'p:2026:12:plong']), 'the fewest that add up to 80 are ticked: two of the 40', await tickedKeys());
    await page.waitForTimeout(700);   // the sheet's own slide-in animation has to be over before positions are compared
    const g0 = await ev(() => { const l = document.getElementById('smml'), t = document.getElementById('smmt'); return { sh: l.scrollHeight, ch: l.clientHeight, ov: getComputedStyle(l).overflowY, top: Math.round(t.getBoundingClientRect().top) }; });
    ok(g0.ov === 'auto' && g0.sh > g0.ch + 200, 'the list is a window of its own, longer than what it shows', g0);
    ok(g0.ch <= 0.47 * 844, 'and the window is at most about half of the screen', g0);
    await ev(() => { document.getElementById('smml').scrollTop = 99999; });
    const g1 = await ev(() => { const l = document.getElementById('smml'), t = document.getElementById('smmt'); return { st: l.scrollTop, top: Math.round(t.getBoundingClientRect().top), last: Math.round(l.lastElementChild.getBoundingClientRect().bottom - l.getBoundingClientRect().top) }; });
    ok(g1.st > 300, 'the list scrolls inside', g1);
    ok(g1.top === g0.top, 'the total line does not move while the list scrolls', [g0.top, g1.top]);
    ok(g1.last <= g0.ch + 1, 'the last row is reachable', g1);
    ok(/المجموع 80 يطابق مبلغ الرسالة ✓/.test(await txt('smmt')), 'and the total line says the total', await txt('smmt'));
    await shot('sms-multi-4-long-list');
    const lastP = ks.filter(k => /^p:/.test(k)).pop();
    await tick(lastP, true);
    ok(/زايد 40/.test(await txt('smmt')), 'ticking the last row, far down in the window, updates the line above it', await txt('smmt'));
    ok(await ev(() => document.getElementById('smml').scrollTop) > 300, 'and the window stayed where it was', await ev(() => document.getElementById('smml').scrollTop));
  });

  await section('several: items only, any message (no installment company needed)', async () => {
    await ready([payTo(500, '05', 'Some Landlord')], seedItems);
    await openMer('Some Landlord');
    ok(await val('sm3') === 'new', 'nothing is chosen by itself', await val('sm3'));
    await page.selectOption('#sm3', 'multi'); await page.waitForTimeout(80);
    const ks = (await ticks()).map(x => x.k), pn = await txt('smmulti');
    ok(!ks.some(k => /^p:/.test(k)) && ks.includes('i:2') && ks.includes('i:3'), 'only items are listed', ks);
    ok(/^بنود هذا الشهر/m.test(pn) && !/^(تابي|تمارا)/m.test(pn), 'one group: «بنود هذا الشهر»', pn.slice(0, 200));
    await tick('i:2'); await tick('i:3');
    ok(/المجموع 500 يطابق/.test(await txt('smmt')), '200 + 300 = 500', await txt('smmt'));
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await mon(11);
    ok(m.v['2'][0] === 200 && m.v['2'][1] === 1 && m.v['3'][0] === 300 && m.v['3'][1] === 1, 'both items are paid with their own amounts', { v2: m.v['2'], v3: m.v['3'] });
    ok(/علّمت بندين مدفوعين \(المجموع 500\) ✓/.test(await toast()), 'the toast: «بندين»', await toast());
  });

  await section('several: closed months are never listed or touched', async () => {
    await ready([tabby('375.00', '03')], seedItems, () => ev(() => { addPlan({ id: 'pold', prov: 'تابي', what: 'قديم', amt: 90, n: 4, sy: 2026, sm: 9, note: '', dd: 0 }); save(); }), seedPlans);
    const closed = await ev(() => D.yrs[2026].m[9].x.filter(r => r[6] === 'pold').map(r => r[2]).concat(D.yrs[2026].m[10].x.filter(r => r[6] === 'pold').map(r => r[2])));
    ok(closed.length === 2 && closed.every(x => x === 1), 'the instalments of the closed months came in as paid', closed);
    // older data may still have an unpaid instalment in a closed month: it must not be offered either
    await ev(() => { [9, 10].forEach(m => D.yrs[2026].m[m].x.filter(r => r[6] === 'pold').forEach(r => { r[2] = 0; })); save(); });
    await openMer('SOMEWHERE');
    const ks = (await ticks()).map(x => x.k);
    ok(!ks.some(k => /^p:2026:(9|10):/.test(k)) && ks.includes('p:2026:11:pold') && ks.includes('p:2026:12:pold'), 'only the open months of the old plan are listed', ks);
    // the suggestion: 2 x 187.5 or 90 + 90 + ...? 375 = 187.5 + 187.5 (2 rows) is the fewest
    ok(JSON.stringify(await tickedKeys()) === JSON.stringify([KT[0], KT[1]]), 'the suggestion is the fewest instalments that add up (two of 187.5)', await tickedKeys());
    // a direct save that names an unpaid instalment of a closed month is refused too: the function must not trust the sheet
    const w0 = await snap();
    const rc = await ev(() => smsApply(D.sms.pend[0], { v: 'multi', parts: ['p:2026:10:pold', 'p:2026:11:pold'], amt: 180, learn: false }));
    ok(rc.ok === false && w0 === await snap(), 'a direct save with an instalment of a closed month is refused and changes nothing', rc);
  });

  await section('several: paid rows and rows without an amount are not offered', async () => {
    await ready([tabby('375.00', '03')], seedPlans, seedItems, () => ev(() => {
      D.yrs[2027].m[1].x.filter(r => r[6] === 'ptab').forEach(r => { r[2] = 1; });   // January's instalment is paid already
      D.yrs[2027].m[2].x.filter(r => r[6] === 'ptab').forEach(r => { r[1] = 0; });   // February's has no amount
      save();
    }));
    await openMer('SOMEWHERE');
    const ks = (await ticks()).map(x => x.k);
    ok(ks.includes(KT[0]) && ks.includes(KT[1]), 'the unpaid instalments with an amount are there', ks);
    ok(!ks.includes(KT[2]) && !ks.includes(KT[3]), 'January (paid) and February (no amount) are not offered', ks);
    const zero = await ev(() => [...document.querySelectorAll('#smmulti input.smmk')].map(x => x.dataset.k).filter(k => /^i:/.test(k) && !((D.yrs[2026].m[11].v[k.slice(2)] || [0])[0] > 0)));
    ok(ks.includes('i:2') && ks.includes('i:3') && zero.length === 0, 'items are offered only with an amount: «2» and «3» yes, the empty ones no', { zero, items: ks.filter(k => /^i:/.test(k)) });
  });

  await section('several: a very long list stops at 60 rows, and a save of more is refused', async () => {
    await ready([tabby('80.00', '03')], seedItems, () => ev(() => {
      ['pa', 'pb', 'pc'].forEach(id => addPlan({ id: id, prov: 'تابي', what: 'خطة ' + id, amt: 40, n: 30, sy: 2026, sm: 11, note: '', dd: 0 }));
      save();
    }));
    await openMer('SOMEWHERE');
    const ks = (await ticks()).map(x => x.k);
    ok(ks.length === 60 && ks.every(k => /^p:/.test(k)), 'three plans of 25 open months would be 75 rows: the list stops at 60', { n: ks.length });
    ok(ks[0] === 'p:2026:11:pa' && ks[59] === 'p:2028:6:pc', 'from November 2026 to June 2028, the oldest first', [ks[0], ks[59]]);
    const w0 = await snap();
    const r61 = await ev(() => {
      const keys = [];
      ['pa', 'pb', 'pc'].forEach(id => { for (let i = 0; i < 25 && keys.length < 61; i++) { const t = 10 + i, y = 2026 + Math.floor(t / 12), m = (t % 12) + 1; keys.push('p:' + y + ':' + m + ':' + id); } });
      const x = smsApply(D.sms.pend[0], { v: 'multi', parts: keys, amt: keys.length * 40, learn: false });
      return { n: keys.length, ok: x.ok, msg: x.msg };
    });
    ok(r61.n === 61 && r61.ok === false && w0 === await snap(), 'a save of 61 real instalments with the right total is refused, and changes nothing', r61);
  });

  await section('several: one instalment of exactly that amount wins over two that add up to it', async () => {
    await ready([tabby('187.50', '03')], seedPlans, () => ev(() => { addPlan({ id: 'phalf', prov: 'تابي', what: 'نصف', amt: 93.75, n: 4, sy: 2026, sm: 11, note: '', dd: 0 }); save(); }));
    await openMer('SOMEWHERE');
    ok(await val('sm3') === 'p:2026:11:ptab', 'the instalment of exactly 187.5 is chosen, not the two halves of 93.75', await val('sm3'));
    ok(!(await vis('smmulti')) && /يشبه قسط «جوال»/.test(await txt('smwhy')), 'the usual line and no checklist', await txt('smwhy'));
  });

  await section('several: one instalment far ahead is not taken for the message', async () => {
    await ready([tabby('150.00', '03')], () => ev(() => { addPlan({ id: 'pfar', prov: 'تابي', what: 'بعيد', amt: 150, n: 3, sy: 2027, sm: 3, note: '', dd: 0 }); save(); }));
    await openMer('SOMEWHERE');
    ok(await val('sm3') === 'new' && !(await vis('smmulti')), 'nothing is chosen for her and there is no checklist', await val('sm3'));
    ok(/ما لقيت دفعة غير مدفوعة قريبة/.test(await txt('smwhy')), 'the line says there is no unpaid instalment near that date', await txt('smwhy'));
  });

  await section('several: the checklist needs at least two rows', async () => {
    await ready([payTo(500, '05', 'Some Landlord')], () => ev(() => { const d = D.yrs[2026].m[11]; Object.keys(d.v).forEach(id => { if (id !== '6') d.v[id] = [d.v[id][0], 1, d.v[id][2] || 0]; }); save(); }));
    await openMer('Some Landlord');
    ok(!(await opt('#sm3')).some(x => x.startsWith('multi:')), 'only item «6» is left to pay: one row is no checklist', await opt('#sm3'));
  });

  await section('several: a single instalment message still goes to that instalment', async () => {
    await ready([tabby('187.50', '03')], seedPlans, seedItems);
    await openMer('SOMEWHERE');
    ok(await val('sm3') === 'p:2026:11:ptab', 'the instalment of this month with that amount is chosen', await val('sm3'));
    ok(!(await vis('smmulti')) && (await okBtn()).t === 'تعليمه مدفوع', 'no checklist, the usual button');
    ok(/يشبه قسط «جوال»/.test(await txt('smwhy')), 'the usual reason', await txt('smwhy'));
    const o = await opt('#sm3');
    ok(o.some(x => x.startsWith('multi:')), 'the multi choice is there if she wants it');
  });

  await section('several: the add-all sheet leaves such a message for her', async () => {
    await ready([tabby('375.00', '03'), payTo(40, '04', 'Cafe One', '09:10'), payTo(55, '04', 'Cafe Two', '09:20')], seedPlans, seedItems);
    await ev(() => smsBulk()); await page.waitForTimeout(200);
    const sh = await sheet();
    ok(/1 رسالة تدفع أكثر من قسط مرة وحدة، وتحتاج اختيارك/.test(sh), 'it says one message pays several instalments and waits', sh.slice(0, 600));
    ok(/إضافة 2 عمليات/.test(sh), 'the two cafe payments are the ones it adds', sh.slice(0, 600));
    await page.click('#smbgo'); await page.waitForTimeout(300);
    const P = await pend();
    ok(P.length === 1 && P[0].src === 'Tabby', 'the instalments message is still waiting', P);
    const m = await mon(11);
    ok(m.x.filter(r => r.plan === 'ptab')[0].paid === 0, 'and its instalments are unpaid', m.x.filter(r => r.plan === 'ptab')[0]);
  });

  await section('several: a save that cannot be right changes nothing', async () => {
    await ready([tabby('375.00', '03')], seedPlans, seedItems);
    await openMer('SOMEWHERE');
    const r = await ev((K) => {
      D.yrs[2027].m[2].x.filter(q => q[6] === 'ptab').forEach(q => { q[1] = 0; });   // February's instalment has no amount
      const p = D.sms.pend[0], before = JSON.stringify([D.yrs, D.debts, D.sms.map]), out = {};
      const t = (name, parts, amt) => { const x = smsApply(p, { v: 'multi', parts: parts, amt: amt == null ? 375 : amt, learn: false }); out[name] = { ok: x.ok, msg: x.msg, same: JSON.stringify([D.yrs, D.debts, D.sms.map]) === before }; };
      t('empty', []);
      t('notarray', null);
      t('dup', [K[0], K[0]], 375);
      t('short', [K[0]], 375);
      t('long', [K[0], K[1], K[2]], 375);
      t('closed', ['p:2026:10:ptab', K[0]], 375);
      t('missing', ['p:2026:12:nope', K[0]], 375);
      t('itemgone', ['i:999', K[0]], 375);
      t('junk', ['x:1', K[0]], 375);
      t('number', [5, K[0]], 375);
      t('amt', [K[0], K[1]], 0);
      // from here on the good parts already add up to the amount: each one is refused only because of its one bad part (or the amount itself)
      t('near', [K[0], K[1]], 375.5);
      t('cent', [K[0], K[1]], 375.02);
      t('junk2', [K[0], K[1], 'x:1'], 375);
      t('missing2', [K[0], K[1], 'p:2026:12:nope'], 375);
      t('itemgone2', [K[0], K[1], 'i:999'], 375);
      t('paiditem', [K[0], 'i:1'], 587.5);
      t('zeroitem', [K[0], K[1], 'i:17'], 375);
      t('zeroinst', [K[0], K[1], K[3]], 375);
      t('month0', [K[0], K[1], 'p:2026:0:ptab'], 375);
      t('month13', [K[0], K[1], 'p:2026:13:ptab'], 375);
      t('monthx', [K[0], K[1], 'p:2026:x:ptab'], 375);
      t('noyear', [K[0], K[1], 'p:1999:5:ptab'], 375);
      return out;
    }, KT);
    for (const k of Object.keys(r)) ok(r[k].ok === false && r[k].same === true && !!r[k].msg, 'refused and unchanged: ' + k, r[k]);
    ok(/اختيار قسط أو بند/.test(r.empty.msg) && /مرتين/.test(r.dup.msg) && /ما يطابق/.test(r.short.msg) && /ما يطابق/.test(r.long.msg), 'the messages say what is wrong', [r.empty.msg, r.dup.msg, r.short.msg]);
    ok(/ما يطابق/.test(r.near.msg) && /ما يطابق/.test(r.cent.msg), 'half a riyal and two halalas off are not the amount either', [r.near.msg, r.cent.msg]);
    ok(/ما فهمت/.test(r.junk2.msg) && /ما عادت موجودة/.test(r.missing2.msg) && /ما عاد موجود/.test(r.itemgone2.msg) && /ما عاد موجود أو صار مدفوع/.test(r.paiditem.msg) && /ما عاد موجود أو صار مدفوع/.test(r.zeroitem.msg) && /ما عادت موجودة/.test(r.zeroinst.msg), 'each one says which part is wrong', { j: r.junk2.msg, m: r.missing2.msg, p: r.paiditem.msg, z: r.zeroitem.msg, zi: r.zeroinst.msg });
    const sh = await sheet();
    ok(/تابي/.test(sh), 'the sheet is still open and working');
  });

  await section('several: an instalment that was paid meanwhile is refused', async () => {
    await ready([tabby('375.00', '03')], seedPlans, seedItems);
    await openMer('SOMEWHERE');
    await ev(() => { D.yrs[2026].m[12].x.filter(r => r[6] === 'ptab').forEach(r => { r[2] = 1; }); });
    const before = await snap();
    await page.click('#smok'); await page.waitForTimeout(200);
    ok(/ما عادت موجودة/.test(await toast()) && (await pend()).length === 1 && before === await snap(), 'a message that says so; nothing changed; the message still waits', await toast());
  });

  await section('several: a closed month cannot get an item marked paid', async () => {
    await ready([{ a: B, d: T('2026-10-05T12:10:00'), b: 'Outgoing Transfer SAR 500 To: Old Landlord' }], seedItems);
    await ev(() => { smsD().rng = 'all'; smsD().since = 0; save(); });
    await ev(() => window.__smsChanged()); await page.waitForTimeout(300);
    const p = await pend();
    if (!p.length) { ok(true, 'the old message is not read (older than the app years), nothing to check'); return; }
    await openMer('Old Landlord');
    ok(!(await opt('#sm3')).some(x => x.startsWith('multi:')), 'a closed month offers no checklist', await opt('#sm3'));
    const r = await ev(() => smsApply(D.sms.pend[0], { v: 'multi', parts: ['i:2', 'i:3'], amt: 500, learn: false }));
    ok(r.ok === false && /مقفل/.test(r.msg), 'and a direct save is refused: «مقفل»', r);
  });

  await section('already recorded: the notice of a closed month points to the entry that is recorded, and says «only» when there is none', async () => {
    await ready([{ a: B, d: T('2026-10-05T12:10:00'), b: 'Outgoing Transfer SAR 731.25 To: Old Landlord' }, { a: B, d: T('2026-10-06T12:10:00'), b: 'Outgoing Transfer SAR 612.5 To: Other Landlord' }],
      () => ev(() => { D.yrs[2026].m[9].x.push(['إيجار قديم', 731.25, 1, 0, '', '', '', '', 'other', 0, '', 0]); save(); }));
    await ev(() => { smsD().rng = 'all'; smsD().since = 0; save(); });
    await ev(() => window.__smsChanged()); await page.waitForTimeout(300);
    if ((await pend()).length < 2) { ok(true, 'the old messages are not read (older than the app years), nothing to check'); return; }
    await openMer('Old Landlord');
    const t = await lockNote(), o = await opt('#sm3');
    ok(/ولو هي مسجّلة عندك اختاري «مسجّلة أصلاً»/.test(t) && !/جديد بس/.test(t), 'with an entry recorded: the notice of the closed month points to «مسجّلة أصلاً» and no longer says «only»', t.slice(0, 400));
    ok(o.some(x => /^d:x:\d+:/.test(x)) && !o.some(x => x.startsWith('multi:')), 'the recorded entry is in the list, a checklist is not', o);
    await openMer('Other Landlord');
    const t2 = await lockNote(), o2 = await opt('#sm3');
    ok(/تنضاف كمصروف مدفوع جديد بس/.test(t2) && !/مسجّلة أصلاً/.test(t2) && !o2.some(x => x.startsWith('d:')), 'with nothing recorded: the notice of the closed month says a new paid expense only', t2.slice(0, 400));
  });

  await section('several: a message that falls in a closed month gets no checklist, even with instalments to pay in open months', async () => {
    await ready([{ a: 'Tabby', d: T('2026-10-05T13:30:00'), b: 'Purchase SAR 375.00 at SOMEWHERE card ending 4417' }], seedItems, seedPlans);
    await ev(() => { smsD().rng = 'all'; smsD().since = 0; save(); });
    await ev(() => window.__smsChanged()); await page.waitForTimeout(300);
    ok((await pend()).length === 1, 'the old message is read', await pend());
    await openMer('SOMEWHERE');
    ok(!(await opt('#sm3')).some(x => x.startsWith('multi:')) && await val('sm3') !== 'multi' && !(await vis('smmulti')), 'no «أكثر من بند أو قسط» choice and nothing ticked for her', await opt('#sm3'));
    const before = await snap();
    const r = await ev(() => smsApply(D.sms.pend[0], { v: 'multi', parts: ['p:2026:11:ptab', 'p:2026:12:ptab'], amt: 375, learn: false }));
    ok(r.ok === false && /مقفل/.test(r.msg) && await snap() === before, 'a direct save of open-month instalments is refused: «مقفل», and nothing changed', r);
  });

  await section('already recorded: an item is not linked once its amount has changed', async () => {
    await ready([payTo(500, '05', 'Some Landlord')], () => ev(() => { const d = D.yrs[2026].m[11]; d.v['3'] = [500, 1]; save(); }));
    await openMer('Some Landlord');
    await page.selectOption('#sm3', 'd:i:3'); await page.waitForTimeout(80);
    await ev(() => { D.yrs[2026].m[11].v['3'] = [450, 1]; });
    await page.click('#smok'); await page.waitForTimeout(200);
    ok(/تغيّر مبلغها|ما عادت موجودة/.test(await toast()) && (await pend()).length === 1, 'a message that says so, and the message still waits', await toast());
    await ev(() => { D.yrs[2026].m[11].v['3'] = [500, 0]; });
    await page.click('#smok'); await page.waitForTimeout(200);
    ok(/تغيّر مبلغها|ما عادت موجودة/.test(await toast()) && (await pend()).length === 1, 'the same when the item is not paid any more', await toast());
  });

  await section('already recorded: a line is not linked once it is no longer paid', async () => {
    await ready([abdul], () => seedLoan(500, 500, true));
    await openMer('عبدالاله عريشي');
    ok(/^d:x:\d+$/.test(await val('sm3')), 'the recorded repayment is chosen', await val('sm3'));
    await ev(() => { D.yrs[2026].m[11].x.filter(r => r[0] === 'سداد دين: عبد الاله').forEach(r => { r[2] = 0; }); });
    await page.click('#smok'); await page.waitForTimeout(200);
    ok(/تغيّر مبلغها|ما عادت موجودة/.test(await toast()) && (await pend()).length === 1, 'refused: the line is not paid any more', await toast());
  });

  await section('already recorded: a repayment of someone else, or an ordinary line, is not chosen for her', async () => {
    await ready([abdul], () => ev(() => {
      D.debts = [{ id: 'dd2', dir: 'owe', who: 'عبدالله', what: 'سلفة', why: '', amt: 500, date: '2026-11-20', pays: [{ d: '2026-12-03', a: 500 }] }];
      const x = D.yrs[2026].m[11].x;
      x.push(['سداد دين: عبدالله', 500, 1, 0, 'سلفة', '', '', '', 'debt', 0]);
      x.push(['تحويل الى عبدالاله', 500, 1, 0, '', '', '', '', 'other', 0]);   // after its first ten letters it reads like the name in the message
      save();
    }));
    await openMer('عبدالاله عريشي');
    const o = await opt('#sm3');
    ok(await val('sm3') === 'new', 'nothing is chosen for her: one line repays another person, the other is an ordinary line', await val('sm3'));
    ok(o.filter(x => /^d:x:/.test(x)).length === 2, 'both are still listed under «مسجّلة أصلاً» for her to choose', o);
  });

  await section('already recorded: a link that says skip is not overridden by a recorded repayment', async () => {
    await ready([abdul], () => seedLoan(500, 500, true), () => ev(() => { smsD().links = [{ id: 'k9', k: 'out', src: 'alrajhibank', sub: 'transfer', w: 'عبدالاله عريشي', a: 'skip', at: 1 }]; save(); }));
    await openMer('عبدالاله عريشي');
    ok(await val('sm3') === 'skip', 'the choice is what her link says (skip), not the recorded repayment', await val('sm3'));
    ok((await opt('#sm3')).some(x => /^d:x:\d+:/.test(x)), 'the recorded repayment is still in the list to choose', await opt('#sm3'));
  });

  const seedArs = () => ev(() => { addPlan({ id: 'pars', prov: 'عريشي', what: 'قسط', kw: 'عريشي', amt: 500, n: 3, sy: 2026, sm: 11, note: '', dd: 0 }); save(); });

  await section('already recorded: an instalment of that amount comes before a recorded repayment of the same person', async () => {
    await ready([abdul], () => seedLoan(500, 500, true), seedArs);
    await openMer('عبدالاله عريشي');
    ok(await val('sm3') === 'p:2026:11:pars', 'the instalment is chosen, as for any message that matches a plan', await val('sm3'));
    ok((await opt('#sm3')).some(x => /^d:x:\d+:/.test(x)) && /مسجّلة أصلاً/.test(await sheet()), 'the recorded repayment is still there to choose, and the warning at the top points to it', await opt('#sm3'));
  });

  await section('loan: an instalment of that amount comes before an open loan of the same person', async () => {
    await ready([abdul], () => seedLoan(1500, 0, false), seedArs);
    await openMer('عبدالاله عريشي');
    ok(await val('sm3') === 'p:2026:11:pars', 'the instalment is chosen, not the repayment of the loan', await val('sm3'));
    ok((await opt('#sm3')).some(x => x.startsWith('pay:')), 'the repayment of the loan can still be chosen by hand', await opt('#sm3'));
  });

  await section('already recorded: a message in another currency is not matched by its number', async () => {
    await ready([{ a: B, d: T('2026-12-05T12:10:00'), b: 'Purchase USD 500.00 at SOMEWHERE card ending 4417' }], () => ev(() => { D.yrs[2026].m[11].x.push(['قهوة', 500, 1, 1, '', '', '', '', 'other', 0, '', 0]); save(); }));
    await openMer('SOMEWHERE');
    ok((await grp()).every(x => !/مسجّلة أصلاً/.test(x)) && !(await opt('#sm3')).some(x => /^d:/.test(x)), 'no «مسجّلة أصلاً» choice for 500 USD next to a paid 500 riyals', { g: await grp(), o: await opt('#sm3') });
  });

  await section('several: a message in another currency is not ticked by its number', async () => {
    await ready([{ a: 'Tabby', d: T('2026-12-03T13:30:00'), b: 'Purchase USD 375.00 at SOMEWHERE card ending 4417' }], seedPlans, seedItems);
    await openMer('SOMEWHERE');
    ok(await val('sm3') !== 'multi' && (await tickedKeys()).length === 0, 'nothing is ticked for her', { v: await val('sm3'), k: await tickedKeys() });
  });

  await section('the page keeps working: no errors, digits are Latin', async () => {
    await ready([tabby('375.00', '03')], seedPlans, seedItems);
    await openMer('SOMEWHERE');
    const sh = await sheet();
    ok(!/[٠-٩]/.test(sh), 'no Arabic-Indic digits on the sheet', sh.match(/[٠-٩]+/));
    ok(errs.length === 0, 'no page errors, console errors or network calls', errs);
  });

  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
