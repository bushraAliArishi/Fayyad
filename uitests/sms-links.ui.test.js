// Links («اربطي كل رسالة مثل هذي») and what the review sheet and the automatic mode do with money in, loans, repayments, the salary and moves
// between her own accounts (assets/www/sms.js), driven in the real page with a fake phone bridge.
// What it proves: every choice writes exactly what it says into her months and debts, nothing else changes, a link only acts by itself when the switch is on,
// the message is newer than the switch, the plan is safe and the month is open; everything that is not clear waits; undo puts things back; bad data cannot hurt the page.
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
    // the same rule as SmsSenderPolicy.java: a name with a letter, or a short number of 3 to 6 digits
    readSms: function (since, senders, max) {
      window.__smsReads = (window.__smsReads || 0) + 1;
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
  const text = () => ev(() => document.body.innerText);
  const shot = async n => { await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const section = async (name, fn) => { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; const e0 = errs.length; try { await fn(); } catch (e) { fails++; console.log('FAIL ' + name + ' threw: ' + e.message.split('\n')[0] + (process.env.STACK ? '\n' + e.stack.split('\n').slice(0, 4).join('\n') : '')); } if (errs.length > e0) { fails++; console.log('FAIL ' + name + ' produced errors', errs.slice(e0)); } };
  const goTab = require('./nav.js')(page, 150);
  const goM = async b => { await ev(x => go('m', x), b); await page.waitForTimeout(150); };

  const setNow = s => page.clock.setFixedTime(new Date(s));
  const fresh = async () => { await setNow(NOW); await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(300); };
  const setMsgs = m => ev(x => sessionStorage.setItem('__sms', JSON.stringify(x)), m);
  const grant = async m => { await ev(x => { sessionStorage.setItem('__sms', JSON.stringify(x)); sessionStorage.setItem('__smsperm', 'granted'); }, m); await ev(() => window.__smsChanged()); await page.waitForTimeout(300); };
  const resume = async () => { await ev(() => window.__resumed()); await page.waitForTimeout(300); };
  const turn = async v => { await goTab('g', '#smauto'); await page.waitForSelector('#smauto'); await page.selectOption('#smauto', v); await page.waitForTimeout(300); await ev(() => { const t = document.getElementById('fxt'); if (t) t.remove(); }); };
  const toast = () => ev(() => (document.getElementById('fxt') || {}).innerText || '');
  const open = async h => { const i = await ev(x => D.sms.pend.findIndex(p => p.h === x), h); await ev(k => smsReview(k), i); await page.waitForSelector('#smok'); await page.waitForTimeout(100); };
  const DEC = T('2026-11-26T00:00:00');   // from here on: the pay period of December (open); before it: the closed one of November
  const openMer = async (mer, k, after) => { const h = await ev(x => (D.sms.pend.filter(p => ((p.mer || '') === x[0] || (x[1] && p.sub === x[1])) && p.ts > (x[2] || 0))[0] || {}).h, [mer, k, after]); if (!h) throw new Error('no pending message for ' + mer); await open(h); return h; };
  const pend = () => ev(() => D.sms.pend.map(p => ({ h: p.h, mer: p.mer, kind: p.kind, sub: p.sub, amt: p.amt, src: p.src, chk: p.chk || 0, noauto: p.noauto || 0 })));
  const links = () => ev(() => (D.sms.links || []).map(l => Object.assign({}, l)));
  const alog = () => ev(() => (D.sms.alog || []).map(e => ({ t: e.t || 'new', n: e.n, a: e.a, u: e.u })));
  const mon = m => ev(k => { const d = D.yrs[2026].m[k]; return { x: d.x.map(r => ({ n: r[0], a: r[1], paid: r[2], note: r[4], g: r[8] })), inc: (d.inc || []).map(r => ({ n: r[0], a: r[1] })), sal: d.sal === undefined ? null : d.sal, v1: d.v['1'] ? d.v['1'].slice() : null, au1: !!(d.au && d.au['1']) }; }, m);
  const debts = () => ev(() => (D.debts || []).map(d => ({ id: d.id, dir: d.dir, who: d.who, what: d.what, amt: d.amt, date: d.date, pays: (d.pays || []).map(p => ({ d: p.d, a: p.a })), cn: d.cn ? d.cn.k : '' })));
  const sheet = () => ev(() => document.getElementById('shb').innerText);
  const opt = sel => ev(s => [...document.querySelectorAll(s + ' option')].map(o => o.value + ':' + o.textContent.trim()), sel);
  const vis = id => ev(x => { const e = document.getElementById(x); return !!e && e.offsetParent !== null && getComputedStyle(e).display !== 'none'; }, id);
  // December 2026 = the pay period that began on 26 November (pay day 26): month number 11, open. Her November period (number 10) is closed.
  // read every message on the phone (the default only reads from the start of the current pay period)
  const wide = () => ev(() => { smsD().rng = 'all'; smsD().since = 0; save(); });
  const prep = () => ev(() => {
    const Y = D.yrs[2026];
    [11, 12].forEach(m => { Y.m[m].v['1'] = [600, 0]; if (Y.m[m].au) delete Y.m[m].au['1']; });
    save();
  });

  // ---- the messages, in the layouts she pasted (the dates are in the body too) ----
  const B = 'AlRajhiBank';
  const salary = (amt, day) => ({ a: B, d: T('2026-12-' + day + 'T09:01:00'), b: 'حوالة محلية واردة بـSR ' + amt + '\nلـ1843\nمن0978;First Imami Co Business Services\n26/12/' + (+day) + ' 09:01' });
  const borrow = (amt, day, who) => ({ a: B, d: T('2026-12-' + day + 'T15:10:00'), b: 'حوالة داخلية واردة بـSR ' + amt + '\nلـ1843\nمن2342;' + (who || 'عبدالعزيز عريشي') + '\n' + day + '/12/26 15:10' });
  const dad = (amt, day) => ({ a: B, d: T('2026-12-' + day + 'T06:59:00'), b: 'حوالة داخلية واردة بـSR ' + amt + '\nلـ1843\nمن3176;علي محمد عريشي\n26/12/' + (+day) + ' 06:59' });
  const own = (amt, day) => ({ a: B, d: T('2026-12-' + day + 'T09:05:00'), b: 'حوالة بين حساباتك\nمبلغ:SR ' + amt + '\nمن:1843\nالى:0893\n26/12/' + (+day) + ' 09:05' });
  const loanPay = (amt, day) => ({ a: B, d: T('2026-12-' + day + 'T09:36:00'), b: 'قسط شركة تمويلية\nمبلغ: SAR ' + amt + '\nمن: 1843\n' + day + '/12/26 09:36' });
  // a different minute for each amount: the scan goes on from the newest message it has read (two messages never arrive in the same millisecond)
  const sendTo = (amt, day, who) => ({ a: B, d: T('2026-12-' + day + 'T12:' + String(10 + (Math.floor(+amt) % 40)) + ':00'), b: 'Outgoing Transfer SAR ' + amt + ' To: ' + who });
  const stcBill = (amt, day, hm) => ({ a: '900', d: T('2026-12-' + day + 'T' + (hm || '11:00') + ':00'), b: 'سداد فاتورة\nالجهة: STC\nمبلغ: SAR ' + amt + '\nبطاقة: 0868\n26/12/' + (+day) + ' ' + (hm || '11:00') });
  const stcOld = (amt) => ({ a: B, d: T('2026-11-03T09:01:00'), b: 'حوالة محلية واردة بـSR ' + amt + '\nلـ1843\nمن0978;First Imami Co Business Services\n26/11/3 09:01' });

  // ---------- 1. the review sheet speaks about a move between her own accounts ----------
  await section('own accounts: the sheet and one button', async () => {
    await fresh();
    const x0 = (await mon(11)).x.length, i0 = (await mon(11)).inc.length;
    await grant([own(4000, '05'), own(250, '06'), salary(7650, '03')]);
    const P = await pend();
    ok(P.length === 3 && P.filter(p => p.kind === 'own').length === 2, 'two moves between her own accounts and one deposit wait', P);
    await openMer('', 'own');
    const sh = await sheet();
    ok(/تحويل بين حساباتك/.test(sh) && /ما يغيّر فلوسك/.test(sh), 'the sheet says what it is and that it changes nothing', sh.slice(0, 200));
    ok(!(await vis('sm3')) && !(await vis('sm2')) && (await vis('smok')) && /^تجاهل$/.test(await ev(() => document.getElementById('smok').textContent.trim())), 'no amount or choice to make, only an ignore button');
    ok(!(await vis('smlkon')), 'there is no link box (the move is always ignored)');
    ok(/تجاهل كل التحويلات بين حساباتك \(2\)/.test(sh), 'one button ignores all of them and says how many', sh);
    await shot('sms-links-1-own');
    await page.click('#smown'); await page.waitForTimeout(300);
    const P2 = await pend();
    ok(P2.length === 1 && P2[0].kind === 'in' && /تجاهلت 2 تحويل/.test(await toast()), 'both are gone, the deposit stays, a toast says 2', { P2, t: await toast() });
    const m = await mon(11);
    ok(m.x.length === x0 && m.inc.length === i0 && (await alog()).length === 0, 'her month is exactly as before and nothing is in the undo list');
    // a single one: the ignore button
    await ev(() => window.__resumed()); await page.waitForTimeout(200);
    await grant([own(4000, '05'), own(250, '06'), salary(7650, '03'), own(90, '07')]);
    const h = await openMer('', 'own');
    await page.click('#smok'); await page.waitForTimeout(300);
    ok((await pend()).filter(p => p.kind === 'own').length === 2 || (await pend()).every(p => p.h !== h), 'the ignore button removes that one message');
  });

  // ---------- 2. the salary deposit ----------
  await section('salary: a link ignores the usual deposit and holds a different one', async () => {
    await fresh(); await prep(); await wide();
    const m0 = await mon(11);
    await grant([stcOld(7650), salary(7650, '03')]);
    ok((await pend()).length === 2, 'the deposit of December and the deposit of November wait', await pend());
    await openMer('First Imami Co Business Services', null, DEC);
    const sh = await sheet();
    const o = await opt('#sm3');
    ok(await ev(() => document.getElementById('sm3').value) === 'sal', 'the deposit equals the salary of the month in the app, so "salary: already there" is chosen', o);
    ok(o.some(x => /^salset:/.test(x)) === false && /7,650/.test(sh), 'the sheet shows the month salary and no "different salary" choice', sh.slice(0, 300));
    ok(['inc', 'sale', 'incit', 'loan', 'sal', 'skip'].every(v => o.some(x => x.startsWith(v + ':'))), 'the choices: income, sale of an asset, income for an item, loan, salary, ignore', o);
    ok(!(await vis('smlkb')) && !(await ev(() => document.getElementById('smlkon').checked)), 'the link box is there and closed');
    await page.check('#smlkon');
    ok(await vis('smlkb') && await ev(() => document.getElementById('smlkw').value) === 'first imami co business services' && await ev(() => document.getElementById('smlkm').value) === 'auto', 'ticking it shows the word (the name of the sender, in plain letters) and "by myself" as the way');
    ok(/1 رسالة ثانية مثلها تنتظر/.test(await ev(() => document.getElementById('smlkn').textContent)), 'it counts the other message that looks the same', await ev(() => document.getElementById('smlkn').textContent));
    await shot('sms-links-2-salary-link');
    await page.click('#smok'); await page.waitForTimeout(300);
    const L = await links();
    ok(L.length === 1 && L[0].k === 'in' && L[0].a === 'sal' && L[0].src === 'alrajhibank' && L[0].w === 'first imami co business services' && L[0].sub === 'deposit' && !L[0].ask, 'a salary link was saved', L);
    ok((await pend()).length === 0, 'both deposits left the review list (the other one by the link: the salary of that month is the same too)');
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'sal' && A[0].u === 1, 'the one the link handled is in the list she can undo from, already seen', A);
    const m1 = await mon(11);
    ok(JSON.stringify(m1) === JSON.stringify(m0), 'her December is exactly as it was (no income added, no salary changed)', { m0, m1 });
    ok(/ربطت الرسائل اللي تشبهها وطبّقته على 1 منها/.test(await toast()), 'the toast says what the link did', await toast());

    // switch on: the next deposit is ignored by itself; a different amount is held
    await turn('1');
    await setNow('2026-12-24T10:00:00+03:00');
    await setMsgs([stcOld(7650), salary(7650, '03'), salary(7650, '23'), salary(8012.5, '24')]);
    await resume();
    const A2 = await alog();
    ok(A2.length === 2 && A2[1].t === 'sal' && A2[1].u === 0, 'the same salary of the new message was ignored by itself and is waiting to be seen', A2);
    const P = await pend();
    ok(P.length === 1 && P[0].amt === 8012.5 && P[0].chk === 1, 'a deposit of another amount is held for her', P);
    ok(JSON.stringify(await mon(11)) === JSON.stringify(m0), 'still nothing changed in the month');
    await goTab('m'); await goM(11);
    const t = await text();
    ok(/سوّيت بنفسي: تجاهلت 1 رسالة/.test(t) && /تنتظر مراجعتك/.test(t), 'the month page says it ignored one message and one waits', t.slice(0, 300));
    await shot('sms-links-2-salary-banner');
    // the held one: «راتب نزل مختلف» is chosen and explained
    await openMer('First Imami Co Business Services', null, DEC);
    const o2 = await opt('#sm3'), sh2 = await sheet();
    ok(await ev(() => document.getElementById('sm3').value) === 'salset' && o2.some(x => /^salset:/.test(x)), 'for a different amount the choice is "different salary: change the salary of this month"', o2);
    ok(/ما تنطبق بنفسها هنا لأن: المبلغ يختلف عن راتب هذا الشهر/.test(sh2) && /مربوطة/.test(sh2), 'the link box says it is linked and why it did not act', sh2);
    await page.click('#smok'); await page.waitForTimeout(300);
    const m2 = await mon(11);
    ok(m2.sal === 8012.5 && m2.inc.length === m0.inc.length && m2.x.length === m0.x.length, 'the salary of December is now 8,012.50 and nothing else changed', m2);
    ok((await links()).length === 1, 'still one link');
    // undo of the ignored one
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="1"]'); await page.waitForTimeout(300);
    const back = (await pend())[0];
    ok(back && back.amt === 7650 && back.noauto === 1 && back.chk === 1 && (await alog()).length === 1, 'undo of an ignored message brings it back to the review list, marked so nothing touches it again', back);
  });

  await section('salary: the closed month and a plain income', async () => {
    await fresh(); await prep(); await wide();
    await grant([stcOld(8012.5)]);
    await openMer('First Imami Co Business Services');
    const o = await opt('#sm3'), sh = await sheet();
    ok(o.length === 4 && ['loan', 'loannx', 'incnx', 'skip'].every(k => o.some(x => x.indexOf(k + ':') === 0)) && o.every(x => !/^(inc|sale|incit|sal|salset):/.test(x)) && await ev(() => document.getElementById('sm3').value) === 'skip', 'a closed month offers only a loan, the two next-period choices and ignore (no income for the closed month itself), and ignore is chosen', o);
    ok(/هذا الشهر مقفل/.test(sh) && /ما ينضاف له دخل/.test(sh), 'the sheet explains', sh.slice(0, 260));
    await page.click('#smok'); await page.waitForTimeout(300);
    ok((await pend()).length === 0 && (await links()).length === 0, 'it is ignored and no link was made (she did not tick it)');
    // a plain extra income, named by her
    await setNow(NOW);
    await setMsgs([stcOld(8012.5), dad(200, '02')]);
    await resume();
    await openMer('علي محمد عريشي');
    ok(await ev(() => document.getElementById('sm3').value) === 'inc' && /لا تنتظر|دخل إضافي/.test((await opt('#sm3')).join('|')), 'money in from a person is "extra income" by default (not a salary)', await opt('#sm3'));
    await page.fill('#sm1', 'مبلغ من بابا'); await page.fill('#sm2', '200');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await mon(11);
    ok(m.inc.some(r => r.n === 'مبلغ من بابا' && r.a === 200) && m.inc.length === 1, 'the income was added to December with her name for it', m.inc);
  });

  // ---------- 3. a loan from a person, and paying it back ----------
  await section('loans: Abdulaziz lends 100 and she pays it back', async () => {
    await fresh(); await prep();
    const m0 = await mon(11), d0 = (await debts()).length;
    await grant([borrow(100, '05')]);
    await openMer('عبدالعزيز عريشي');
    const o = await opt('#sm3');
    ok(o.some(x => /^loan:/.test(x)), 'money in from a person can be recorded as a loan from that person', o);
    await page.selectOption('#sm3', 'loan');
    ok(/اسم الشخص/.test(await ev(() => document.getElementById('sm1l').textContent)) && await ev(() => document.getElementById('sm1').value) === 'عبدالعزيز عريشي', 'the field becomes the name of the person and holds his name');
    ok(await ev(() => document.getElementById('smok').textContent.trim()) === 'تسجيل السلفة', 'the button says what it does');
    await page.check('#smlkon');
    ok(await ev(() => document.getElementById('smlkm').value) === 'auto', 'a link for loans acts by itself by default');
    await page.click('#smok'); await page.waitForTimeout(300);
    const D1 = await debts();
    ok(D1.length === d0 + 1 && D1[D1.length - 1].dir === 'owe' && D1[D1.length - 1].who === 'عبدالعزيز عريشي' && D1[D1.length - 1].amt === 100 && D1[D1.length - 1].what === 'سلفة' && D1[D1.length - 1].date === '2026-12-05' && D1[D1.length - 1].pays.length === 0, 'a loan of 100 from Abdulaziz was recorded on the date of the message', D1[D1.length - 1]);
    ok(D1[D1.length - 1].cn === '2026-11', 'it is counted in the pay period of that date (the money came in)', D1[D1.length - 1]);
    ok(await ev(() => DB.flow(D, 2026, 11)) === 100, 'the remaining of the period grows by 100 through the debts page rules');
    const m1 = await mon(11);
    ok(JSON.stringify(m1) === JSON.stringify(m0), 'no income row was added (the loan counts through the debts page, not twice)', m1);
    ok(/سجّلت سلفة من عبدالعزيز عريشي وانحسبت في متبقي/.test(await toast()), 'the toast says what happened', await toast());
    const L = await links();
    ok(L.length === 1 && L[0].a === 'loan' && L[0].who === 'عبدالعزيز عريشي' && L[0].w === 'عبدالعزيز عريشي' && L[0].k === 'in', 'a loan link was saved', L);
    // the page of the debts shows him
    await goTab('p'); await page.waitForTimeout(200);

    // switch on: his next transfer becomes another loan by itself; undo removes only that one
    await turn('1');
    await setNow('2026-12-24T10:00:00+03:00');
    await setMsgs([borrow(100, '05'), borrow(50, '23')]);
    await resume();
    const D2 = await debts();
    ok(D2.length === d0 + 2 && D2[D2.length - 1].amt === 50 && D2[D2.length - 1].who === 'عبدالعزيز عريشي', 'the second transfer became a second loan by itself', D2);
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'loan' && A[0].u === 0 && /أضفت 1 عملية/.test(await toast()), 'it is in the list she can undo from, and the toast says one was added', { A, t: await toast() });
    ok(await ev(() => smsOweLeft('عبدالعزيز عريشي')) === 150, 'she owes him 150 now (100 + 50)');

    // she pays him back: a transfer out to him is offered as a repayment of his loans (the messages are of the 24th, the page is on the 25th)
    await setNow('2026-12-25T18:00:00+03:00');
    await setMsgs([borrow(100, '05'), borrow(50, '23'), sendTo('120.00', '24', 'عبدالعزيز عريشي')]);
    await resume();
    await openMer('عبدالعزيز عريشي', 'transfer');
    ok(await ev(() => document.getElementById('sm3').value) === 'pay', 'a transfer out to him is chosen as "paying back a loan"', await opt('#sm3'));
    ok(/عليك سلفة لـ«عبدالعزيز عريشي» \(المتبقي 150/.test(await ev(() => document.getElementById('smwhy').textContent)), 'it says why', await ev(() => document.getElementById('smwhy').textContent));
    ok(await vis('smpw') && /المتبقي 150/.test(await ev(() => document.getElementById('smwho').selectedOptions[0].textContent)), 'it asks whom she paid and shows what is left');
    await shot('sms-links-3-repay');
    await page.click('#smok'); await page.waitForTimeout(300);
    const D3 = await debts();
    const mine = D3.filter(d => d.who === 'عبدالعزيز عريشي');
    ok(mine.length === 2 && mine[0].pays.length === 1 && mine[0].pays[0].a === 100 && mine[0].pays[0].d === '2026-12-24' && mine[1].pays.length === 1 && mine[1].pays[0].a === 20, 'the 120 paid the oldest loan fully (100) and 20 of the next one', mine);
    ok(await ev(() => smsOweLeft('عبدالعزيز عريشي')) === 30, 'she still owes him 30');
    const m2 = await mon(11);
    ok(m2.x.length === m0.x.length + 1 && m2.x[m2.x.length - 1].n === 'سداد دين: عبدالعزيز عريشي' && m2.x[m2.x.length - 1].a === 120 && m2.x[m2.x.length - 1].paid === 1 && m2.x[m2.x.length - 1].g === 'debt', 'the payment is an expense of the month, paid, in the debts group', m2.x[m2.x.length - 1]);

    // paying more than she owes is refused, with the reason
    await setMsgs([borrow(100, '05'), borrow(50, '23'), sendTo('120.00', '24', 'عبدالعزيز عريشي'), sendTo('500.00', '24', 'عبدالعزيز عريشي')]);
    await resume();
    const h = await openMer('عبدالعزيز عريشي', 'transfer');
    await page.selectOption('#sm3', 'pay'); await page.click('#smok'); await page.waitForTimeout(300);
    ok(/أكبر من المتبقي من سلفة «عبدالعزيز عريشي» \(30/.test(await toast()) && (await pend()).some(p => p.h === h), 'a payment bigger than what she owes is refused and stays in review', await toast());
    ok(JSON.stringify((await debts()).filter(d => d.who === 'عبدالعزيز عريشي')) === JSON.stringify(mine), 'the debts did not change');
    // the exact amount she owes closes it
    await ev(() => { const el = document.getElementById('sm2'); el.value = '30'; el.dispatchEvent(new Event('input')); });
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(await ev(() => smsOweLeft('عبدالعزيز عريشي')) === 0, 'paying exactly what is left closes the debt');
    // and after that there is nothing to pay back: the choice is not offered
    await setMsgs([borrow(100, '05'), borrow(50, '23'), sendTo('120.00', '24', 'عبدالعزيز عريشي'), sendTo('500.00', '24', 'عبدالعزيز عريشي'), sendTo('77.00', '24', 'عبدالعزيز عريشي')]);
    await resume();
    await openMer('عبدالعزيز عريشي', 'transfer');
    ok(!(await opt('#sm3')).some(x => /^pay:/.test(x)), 'with nothing left to pay back, "paying back a loan" is not offered', await opt('#sm3'));
  });

  await section('loans: undo of a loan made by itself', async () => {
    await fresh(); await prep();
    await grant([]);
    await ev(() => { const s = smsD(); s.links = [{ id: 'k1', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'عبدالعزيز عريشي', a: 'loan', who: 'عبدالعزيز عريشي', at: 1 }]; save(); });
    await turn('1');
    await setNow('2026-12-24T10:00:00+03:00');
    await setMsgs([borrow(50, '23')]);
    await resume();
    ok((await debts()).length === 1 && (await alog())[0].t === 'loan', 'the link made the loan by itself');
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    ok(/سلفة/.test(await sheet()) && /عبدالعزيز عريشي/.test(await sheet()), 'the list says what kind of thing it was');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok((await debts()).length === 0 && (await pend()).length === 1 && (await pend())[0].noauto === 1, 'undo removes the loan and brings the message back, never to be handled by itself again');
    ok(await ev(() => DB.flow(D, 2026, 11)) === 0, 'and the remaining of the period is as before');
    // a loan that has a payment on it cannot be undone from here
    await resume();
    await openMer('عبدالعزيز عريشي'); await page.selectOption('#sm3', 'loan'); await page.click('#smok'); await page.waitForTimeout(300);
    ok((await debts()).length === 1, 'when she records it herself it is a loan');
    await ev(() => { const s = smsD(); const p = { h: 'zz', ts: Date.now() - 1000, amt: 50, kind: 'in', sub: 'deposit', cur: 'SAR', src: 'AlRajhiBank', mer: 'عبدالعزيز عريشي', chk: 1 }; s.alog = [{ p: p, y: 2026, m: 11, n: 'عبدالعزيز عريشي', a: 50, k: 'n', at: 1, u: 0, t: 'loan', r: { did: D.debts[0].id } }]; D.debts[0].pays = [{ d: '2026-12-10', a: 10 }]; save(); });
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(/عليها دفعات مسجّلة/.test(await toast()) && (await debts()).length === 1 && (await alog()).length === 1, 'a loan that already has a payment is not undone from here (she is told where to do it)', await toast());
  });

  // ---------- 4. Dad: "ask me each time" ----------
  await section('dad: a link that asks each time and remembers the last choice', async () => {
    await fresh(); await prep();
    const m0 = await mon(11);
    await grant([dad(200, '02')]);
    await openMer('علي محمد عريشي');
    ok(await ev(() => document.getElementById('sm3').value) === 'inc', 'by default it is extra income');
    await page.fill('#sm1', 'بابا');
    await page.check('#smlkon');
    ok(await ev(() => document.getElementById('smlkm').value) === 'ask', 'for money in, the way "ask me" is chosen first');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m1 = await mon(11);
    ok(m1.inc.length === m0.inc.length + 1 && m1.inc[m1.inc.length - 1].n === 'بابا' && m1.inc[m1.inc.length - 1].a === 200, 'she called it «بابا» and it was added as income', m1.inc);
    let L = await links();
    ok(L.length === 1 && L[0].ask === 1 && L[0].a === 'inc' && L[0].nm === 'بابا' && L[0].w === 'علي محمد عريشي', 'a link that asks each time was saved', L);

    await turn('1');
    await setNow('2026-12-24T10:00:00+03:00');
    await setMsgs([dad(200, '02'), dad(100, '23')]);
    await resume();
    ok((await alog()).length === 0 && (await pend()).length === 1 && (await pend())[0].chk === 1, 'with the switch on, a link that asks never acts: the message waits', await pend());
    await openMer('علي محمد عريشي');
    const sh = await sheet();
    ok(await ev(() => document.getElementById('sm3').value) === 'inc' && await ev(() => document.getElementById('sm1').value) === 'بابا', 'the review remembers her last choice and name', sh.slice(0, 200));
    ok(/اخترتي إني أسألك كل مرة/.test(sh) && /أتذكّر اختيارك الأخير/.test(sh), 'it says why it did not act and that it remembers', sh);
    // this time it is a loan
    await page.selectOption('#sm3', 'loan');
    await page.click('#smok'); await page.waitForTimeout(300);
    L = await links();
    ok(L.length === 1 && L[0].a === 'loan' && L[0].who === 'بابا' && L[0].ask === 1, 'a link that asks follows her last choice: now it is a loan from «بابا»', L);
    ok((await debts()).some(d => d.who === 'بابا' && d.amt === 100), 'and the loan was made');
    await setMsgs([dad(200, '02'), dad(100, '23'), dad(60, '24')]);
    await ev(() => { smsD().since = 0; });
    await resume();
    await openMer('علي محمد عريشي');
    ok(await ev(() => document.getElementById('sm3').value) === 'loan' && await ev(() => document.getElementById('sm1').value) === 'بابا', 'the next one is offered as a loan from «بابا»');
    // the link can be removed from the sheet
    await page.click('#smlkdel'); await page.waitForTimeout(300);
    ok((await links()).length === 0 && /فكيت الربط/.test(await toast()), 'one button removes the link', await toast());
    ok((await debts()).some(d => d.who === 'بابا') && (await mon(11)).inc.some(r => r.n === 'بابا'), 'removing a link does not undo anything that was already recorded');
  });

  // ---------- 5. STC: a bill from the short number «900», linked to its item ----------
  const openAmt = async (amt, sub) => { const h = await ev(x => (D.sms.pend.filter(p => p.amt === x[0] && (!x[1] || p.sub === x[1]))[0] || {}).h, [amt, sub]); if (!h) throw new Error('no pending message of ' + amt); await open(h); return h; };
  const cell = (m, id) => ev(x => { const c = D.yrs[2026].m[x[0]].v[x[1]]; return c ? c.slice() : null; }, [m, id || '1']);
  const STC = { id: 'k1', k: 'out', src: '900', sub: 'bill', w: 'stc', a: 'item', it: '1', itn: 'فاتورة STC', at: 1 };
  const switchOnEarly = async (at) => { await setNow(at || '2026-12-22T09:00:00+03:00'); await turn('1'); await setNow(NOW); };

  await section('stc: linking a bill to its item', async () => {
    await fresh(); await prep();
    await grant([stcBill(600, '10'), stcBill(650, '12')]);
    const ph = await ev(() => D.sms.pend.map(p => [p.src, p.sub, p.mer, p.amt].join('|')).sort());
    ok(JSON.stringify(ph) === JSON.stringify(['900|bill|STC|600', '900|bill|STC|650']), 'two bills that came from the short number «900» were read', ph);
    await openAmt(600, 'bill');
    const o = await opt('#sm3');
    ok(o.some(x => /^i:1:/.test(x)), 'the bill can be put on the item «فاتورة STC»', o);
    await page.selectOption('#sm3', 'i:1');
    await page.check('#smlkon');
    ok(await ev(() => document.getElementById('smlkw').value) === 'stc', 'the word of the link is the biller (the message has no shop name)');
    ok(await ev(() => document.getElementById('smlkm').value) === 'auto', 'for a payment out the link acts by itself by default');
    ok(/1 رسالة ثانية مثلها تنتظر/.test(await ev(() => document.getElementById('smlkn').textContent)), 'it tells her one more bill like this waits', await ev(() => document.getElementById('smlkn').textContent));
    await page.click('#smok'); await page.waitForTimeout(300);
    const c = await cell(11);
    ok(c && c[0] === 600 && c[1] === 1, 'the item is paid in the month of the message', c);
    const L = await links();
    ok(L.length === 1 && L[0].k === 'out' && L[0].src === '900' && L[0].sub === 'bill' && L[0].w === 'stc' && L[0].a === 'item' && String(L[0].it) === '1' && L[0].itn === 'فاتورة STC' && !L[0].ask, 'a link was saved: bills of STC from «900» mark that item paid', L);
    ok(/ربطت الرسائل اللي تشبهها \(1 تنتظر قرارك\)/.test(await toast()), 'the other bill is held because the item is already paid, and she is told', await toast());
    const P = await pend();
    ok(P.length === 1 && P[0].amt === 650, 'the held bill stays in the list', P);
    await openAmt(650, 'bill');
    ok(/ما تنطبق بنفسها هنا لأن: البند مدفوع أصلاً/.test(await sheet()), 'and its sheet says why', (await sheet()).slice(0, 400));
    const c12 = await cell(12);
    ok(c12 && c12[0] === 600 && c12[1] === 0, 'next month is untouched', c12);
  });

  await section('stc: more than the bill waits and she decides about the extra', async () => {
    await fresh(); await prep();
    await ev(l => { smsD().links = [l]; save(); }, STC);
    await grant([]);
    await switchOnEarly();
    await setMsgs([stcBill(800, '22', '09:30')]);
    await resume();
    ok((await alog()).length === 0 && (await pend()).length === 1, 'an amount above the bill is not added by itself', { a: await alog(), p: await pend() });
    ok(JSON.stringify(await cell(11)) === '[600,0]', 'and the month is untouched', await cell(11));
    await openAmt(800, 'bill');
    ok(await ev(() => document.getElementById('sm3').value) === 'i:1', 'the linked item is chosen', await opt('#sm3'));
    ok(await vis('smcarry') && /الزيادة 200 تنقص من مبلغ هذا البند في الشهر الجاي/.test(await ev(() => document.getElementById('smcarryt').textContent)), 'it offers to take the extra 200 from next month', await ev(() => document.getElementById('smcarryt').textContent));
    ok(/ما تنطبق بنفسها هنا لأن: المبلغ أكبر من مبلغ البند/.test(await sheet()), 'and says why it did not add it by itself');
    await shot('sms-links-5-over');
    await page.check('#smcarryc');
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(JSON.stringify(await cell(11)) === '[800,1,0]' && JSON.stringify(await cell(12)) === '[400,0,0]', 'this month is paid with 800 and next month goes down by 200', { m11: await cell(11), m12: await cell(12) });
    ok(/وانقص 200 من الأشهر الجاية/.test(await toast()), 'the toast says how much was moved', await toast());
    ok((await links()).length === 1 && (await links())[0].id === 'k1', 'the link is unchanged');
  });

  await section('stc: the same amount is added by itself and undo puts the cells back', async () => {
    await fresh(); await prep();
    await ev(l => { smsD().links = [l]; save(); }, STC);
    await grant([]);
    await switchOnEarly();
    await setMsgs([stcBill(600, '22', '09:30')]);
    await resume();
    ok(JSON.stringify(await cell(11)) === '[600,1,0]', 'the bill marked the item paid by itself', await cell(11));
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'item' && A[0].u === 0, 'it is in the list she can undo from', A);
    ok(/أضفت 1 عملية/.test(await toast()), 'the toast says what was done', await toast());
    await setMsgs([stcBill(600, '22', '09:30'), stcBill(600, '22', '09:45')]);
    await resume();
    ok((await alog()).length === 1 && (await pend()).length === 1, 'a second bill in the same month waits (the item is already paid)', { a: await alog(), p: await pend() });
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    ok(/فاتورة STC/.test(await sheet()), 'the list names the item');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(JSON.stringify(await cell(11)) === '[600,0]', 'undo puts the cell back exactly as it was', await cell(11));
    const P = await ev(() => D.sms.pend.map(p => [p.amt, p.noauto || 0, p.chk || 0]));
    ok(P.length === 2 && P.every(x => x[1] === 1 || x[2] === 1) && P.some(x => x[1] === 1), 'the undone message is back in the list and will not be handled by itself again', P);
  });

  await section('closed month: a linked bill waits and only a new expense is offered', async () => {
    await fresh(); await prep();
    await ev(l => { smsD().links = [l]; save(); }, STC);
    await wide();
    await grant([]);
    await switchOnEarly('2026-11-10T09:00:00+03:00');
    // a bill of the closed period (26 Oct to 25 Nov) that reaches the phone after the switch was turned on
    await setMsgs([{ a: '900', d: T('2026-11-15T11:00:00'), b: 'سداد فاتورة\nالجهة: STC\nمبلغ: SAR 612\nبطاقة: 0868\n26/11/15 11:00' }]);
    await resume();
    ok((await alog()).length === 0 && (await pend()).length === 1, 'a linked message of a closed month is not added by itself', { a: await alog(), p: await pend() });
    await openAmt(612, 'bill');
    const o = await opt('#sm3');
    ok(o.every(x => !/^i:/.test(x)) && o.some(x => /^new:/.test(x)) && o.some(x => /^skip:/.test(x)), 'only «new expense» and «ignore» are offered', o);
    ok(/هذا الشهر مقفل/.test(await sheet()) && /ما تنطبق بنفسها هنا لأن: الشهر مقفل/.test(await sheet()), 'the sheet says the month is closed, twice (the month, and the link)', (await sheet()).slice(0, 500));
    const m10 = await ev(() => JSON.stringify(D.yrs[2026].m[10].v));
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(await ev(() => JSON.stringify(D.yrs[2026].m[10].v)) === m10 && (await mon(10)).x.some(r => r.n === 'STC' && r.a === 612 && r.paid === 1), 'saving adds a new paid expense to that month and touches none of its items', (await mon(10)).x.slice(-2));
  });

  // ---------- 6. settings: the list of links ----------
  await section('closed month: a link never preselects what the sheet does not offer', async () => {
    const LK = (a, more) => Object.assign({ id: 'kc', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'first imami', a, at: 1 }, more || {});
    for (const [a, more, want] of [['sal', {}, 'skip'], ['inc', { nm: 'راتب' }, 'skip'], ['loan', { who: 'الشركة' }, 'loan'], ['inc', { nm: 'راتب', nx: 1 }, 'incnx'], ['loan', { who: 'الشركة', nx: 1 }, 'loannx']]) {
      await fresh(); await prep(); await wide();
      await ev((l) => { smsD().links = [l]; save(); }, LK(a, more));
      await grant([stcOld(8012.5)]);
      await openMer('First Imami Co Business Services');
      const v = await ev(() => document.getElementById('sm3').value), o = await opt('#sm3');
      ok(v === want && o.length === 4 && o.some(x => x.indexOf(want + ':') === 0), 'in a closed month a link that says «' + a + (more.nx ? ', next period' : '') + '» is shown as «' + want + '» (the sheet offers a loan, the two next-period choices and ignore)', { v, o });
    }
  });

  await section('settings: the list of links and deleting one', async () => {
    await fresh(); await prep();
    await ev(l => { smsD().links = [l, { id: 'k2', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'عبدالعزيز عريشي', a: 'loan', who: 'عبدالعزيز', at: 2 }]; save(); }, STC);
    await grant([]);
    await goTab('g', '#smlk'); await page.waitForSelector('#smlk');
    ok(/روابط الرسائل \(2\)/.test(await ev(() => document.getElementById('smlk').textContent)), 'the settings show how many links she has', await ev(() => document.getElementById('smlk').textContent));
    const g = await text();
    ok(/3 إلى 6 أرقام مثل 900 حق STC/.test(g) && /ما تنقرا أبداً/.test(g), 'the privacy text names the short numbers it reads and says phone numbers are never read');
    await page.click('#smlk'); await page.waitForSelector('[data-sms-ldel]');
    const sh = await sheet();
    ok(/stc • 900/.test(sh) && /يعلّم «فاتورة STC» مدفوع/.test(sh) && /عبدالعزيز عريشي • alrajhibank/.test(sh) && /سلفة عبدالعزيز/.test(sh), 'the list says, for each link, which messages and what happens', sh);
    await shot('sms-links-6-list');
    await page.click('[data-sms-ldel="k1"]'); await page.waitForTimeout(300);
    const L = await links();
    ok(L.length === 1 && L[0].id === 'k2' && /فكيت الربط/.test(await toast()), 'deleting removes only that link', L);
    ok(!/يعلّم «فاتورة STC»/.test(await sheet()) && /عبدالعزيز/.test(await sheet()), 'and the list shows the rest');
    await page.click('[data-sms-ldel="k2"]'); await page.waitForTimeout(300);
    ok((await links()).length === 0 && /ما عندك روابط/.test(await sheet()), 'with none left the list says how to make one');
    await page.click('#smlx'); await page.waitForTimeout(200);
    await goTab('g', '#smauto'); await page.waitForSelector('#smauto');
    ok(!(await ev(() => !!document.getElementById('smlk'))), 'with no links the settings do not show the list button');
  });

  // ---------- 7. short numbers ----------
  await section('short numbers are read like a name and phone numbers are not', async () => {
    await fresh(); await prep();
    await grant([
      stcBill(600, '10'),
      { a: '٩٠٠', d: T('2026-12-10T12:00:00'), b: 'سداد فاتورة\nالجهة: STC\nمبلغ: SAR 61\nبطاقة: 0868\n10/12/26 12:00' },
      { a: '0501234567', d: T('2026-12-10T12:10:00'), b: 'Purchase SAR 15.00 at PHONESHOP card ending 4417' },
      { a: '+966501234567', d: T('2026-12-10T12:20:00'), b: 'Purchase SAR 16.00 at PHONESHOP2 card ending 4417' },
      { a: '12', d: T('2026-12-10T12:30:00'), b: 'Purchase SAR 17.00 at TOOSHORT card ending 4417' },
      { a: '1234567', d: T('2026-12-10T12:40:00'), b: 'Purchase SAR 18.00 at SEVENDIGITS card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-12-10T12:50:00'), b: 'Purchase SAR 19.00 at NAMEDSHOP card ending 4417' }
    ]);
    const P = await ev(() => D.sms.pend.map(p => p.src + '|' + p.amt).sort());
    ok(JSON.stringify(P) === JSON.stringify(['900|600', 'AlRajhiBank|19', '٩٠٠|61'].sort()), 'only the names and the short numbers were read', P);
    const all = await ev(() => JSON.stringify(D.sms));
    ok(!/0501234567|966501234567|1234567|TOOSHORT|PHONESHOP/.test(all), 'nothing of a phone number or of its message is kept anywhere');
    ok((await ev(() => D.sms.known.slice().sort())).join() === ['900', 'AlRajhiBank', '٩٠٠'].sort().join(), 'the senders she can pick from are the names and the short numbers', await ev(() => D.sms.known));
    // a link made on «900» also covers the same number written in Arabic digits
    await openAmt(600, 'bill'); await page.selectOption('#sm3', 'i:1'); await page.check('#smlkon');
    await page.click('#smok'); await page.waitForTimeout(300);
    const left = await ev(() => D.sms.pend.map(p => p.src + '|' + p.amt).sort());
    ok(left.every(x => !/^٩٠٠\|61$/.test(x)) || /تنتظر قرارك/.test(await toast()), 'the link of «900» reaches the same number written «٩٠٠»', { left, t: await toast() });
  });

  // ---------- 8. bad saved data ----------
  await section('bad saved data: links and the undo list', async () => {
    await fresh(); await prep();
    await grant([]);
    const evil = '<img src=x onerror=alert(1)>';
    await ev(e => {
      const good1 = { id: 'g1', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'zaid', a: 'loan', who: e, at: 1 };
      D.sms.links = [null, 5, 'x', {}, []];
      for (let i = 0; i < 80; i++) D.sms.links.push({ id: 'm' + i, k: 'in', src: 'bank' + i, sub: 'deposit', w: 'w' + i, a: 'skip', at: i });
      D.sms.links.push(
        { id: 'b1', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'x', a: 'constructor', at: 1 },
        { id: 'b2', k: 'out', src: 'x', sub: 'bill', w: 'y', a: 'loan', who: 'z', at: 1 },
        { id: 'b3', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'x'.repeat(200), a: 'inc', at: 1 },
        { id: 'b4', k: 'in', src: 'alrajhibank', w: '', a: 'inc', at: 1 },
        { id: 'b5', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'q', a: 'loan', at: 1 },
        { id: 'b6', k: 'out', src: 'x', sub: 'bill', w: 'y', a: 'item', at: 1 },
        { id: 'b7', k: 'in', src: '__proto__', sub: 'deposit', w: 'q', a: 'skip', ask: 7, at: 1 },
        good1);
      smsD(); save();
    }, evil);
    const L = await ev(() => D.sms.links.map(l => l.id));
    ok(L.length === 60 && L[0] === 'm21' && L[59] === 'g1', 'only well-formed links stay, never more than 60, and the newest are the ones kept', { n: L.length, first: L[0], last: L[L.length - 1] });
    ok(!L.some(id => /^b\d$/.test(id)), 'every malformed link is gone', L.filter(id => /^b\d$/.test(id)));
    await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await page.waitForTimeout(400);
    ok((await ev(() => D.sms.links.length)) === 60, 'and they are the same after the page is opened again');
    await goTab('g', '#smlk'); await page.waitForSelector('#smlk'); await page.click('#smlk'); await page.waitForSelector('#smlx');
    ok(await ev(() => document.querySelectorAll('#shb img, #shb script, [onerror]').length) === 0, 'the list shows names as text (no element is made from them)');
    ok(/<img src=x onerror=alert\(1\)>/.test(await sheet()), 'the markup is visible as plain text in the list', (await sheet()).slice(-300));
    // an undo entry of a loan whose debt is gone does nothing and says so
    await page.click('#smlx'); await page.waitForTimeout(200);
    await ev(() => { D.sms.alog = [{ p: { h: 'z', ts: 1, kind: 'in', amt: 5 }, y: 2026, m: 11, n: 'x', a: 5, k: 'k', at: 1, u: 0, t: 'loan', r: { did: 'nope' } }]; smsD(); save(); });
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(/تغيّرت|ما لقيت|ما أقدر/.test(await toast()) && (await debts()).length === 0 && (await alog()).length === 1, 'undo of a loan whose debt does not exist is refused and nothing changes', await toast());
  });

  // ---------- 9. data from the version before ----------
  await section('data of the version before: own transfers are recognised again', async () => {
    await fresh(); await prep();
    await ev(x => {
      D.sms = { v: 2, mode: 'all', senders: [], skip: [], known: ['alrajhibank'], since: x[1], rng: 'blk', seen: {}, map: {},
        pend: [{ kind: 'in', sub: 'deposit', amt: 4000, cur: 'SAR', mer: '', card: '', ts: x[1], h: 'old1', src: 'AlRajhiBank', raw: x[0], chk: 0 }] };
      save();
    }, ['حوالة بين حساباتك\nمبلغ:SR 4000\nمن:1843\nالى:0893\n26/12/3 09:05', T('2026-12-03T09:05:00')]);
    await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await page.waitForTimeout(400);
    const r = await ev(() => ({ v: D.sms.v, since: D.sms.since, kinds: D.sms.pend.map(p => p.kind) }));
    ok(r.v === 3 && r.since === 0 && r.kinds.join() === 'own', 'it is read again and it is now a move between her own accounts, the scan starts over', r);
  });

  // ---------- 10. repayments ----------
  await section('dad: a loan called «بابا» is found when the bank prints his full name', async () => {
    await fresh(); await prep();
    await grant([dad(200, '02')]);
    await openMer('علي محمد عريشي');
    await page.selectOption('#sm3', 'loan');
    await page.fill('#sm1', 'بابا');
    await page.check('#smlkon');
    await page.click('#smok'); await page.waitForTimeout(300);
    ok((await debts()).some(d => d.who === 'بابا' && d.amt === 200), 'the loan is called «بابا»', await debts());
    await setNow('2026-12-24T18:00:00+03:00');
    await setMsgs([dad(200, '02'), sendTo('150.00', '24', 'علي محمد عريشي')]);
    await resume();
    await openMer('علي محمد عريشي', 'transfer');
    ok(await ev(() => document.getElementById('sm3').value) === 'pay' && await ev(() => document.getElementById('smwho').value) === 'بابا', 'a transfer to his full name is chosen as a repayment of «بابا»', { sm3: await ev(() => document.getElementById('sm3').value), who: await ev(() => document.getElementById('smwho').value) });
    ok(/عليك سلفة لـ«بابا» \(المتبقي 200/.test(await ev(() => document.getElementById('smwhy').textContent)), 'and it says why', await ev(() => document.getElementById('smwhy').textContent));
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(await ev(() => smsOweLeft('بابا')) === 50, 'she owes him 50 after paying 150');
  });

  await section('pay link: repayments by itself, and a stop when she owes less', async () => {
    await fresh(); await prep();
    await grant([borrow(150, '05')]);
    await openMer('عبدالعزيز عريشي');
    await page.selectOption('#sm3', 'loan'); await page.click('#smok'); await page.waitForTimeout(300);
    ok((await debts()).length === 1 && (await debts())[0].amt === 150, 'she borrowed 150');
    // the first repayment by hand, and a link for the next ones
    await setNow('2026-12-24T18:00:00+03:00');
    await setMsgs([borrow(150, '05'), sendTo('50.00', '24', 'عبدالعزيز عريشي')]);
    await resume();
    await openMer('عبدالعزيز عريشي', 'transfer');
    ok(await ev(() => document.getElementById('sm3').value) === 'pay', 'the transfer to him is chosen as a repayment');
    await page.check('#smlkon');
    ok(await ev(() => document.getElementById('smlkm').value) === 'auto', 'the link acts by itself');
    await page.click('#smok'); await page.waitForTimeout(300);
    const L = await links();
    ok(L.length === 1 && L[0].k === 'out' && L[0].a === 'pay' && L[0].who === 'عبدالعزيز عريشي' && L[0].sub === 'transfer', 'a repayment link was saved', L);
    ok(await ev(() => smsOweLeft('عبدالعزيز عريشي')) === 100, 'she owes him 100');
    // the switch on: 60 is paid by itself, 70 is more than she owes then (40), so it waits
    await turn('1');
    await setNow('2026-12-25T18:00:00+03:00');
    await setMsgs([borrow(150, '05'), sendTo('50.00', '24', 'عبدالعزيز عريشي'), sendTo('60.00', '25', 'عبدالعزيز عريشي'), sendTo('70.00', '25', 'عبدالعزيز عريشي')]);
    await resume();
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'pay' && A[0].a === 60, 'the 60 was paid back by itself', A);
    ok(await ev(() => smsOweLeft('عبدالعزيز عريشي')) === 40, 'she owes him 40', await ev(() => smsOweLeft('عبدالعزيز عريشي')));
    const P = await pend();
    ok(P.length === 1 && P[0].amt === 70 && P[0].chk === 1, 'the 70 waits: it is more than what is left', P);
    await openAmt(70, 'transfer');
    ok(/ما تنطبق بنفسها هنا لأن: ما فيه سلفة مفتوحة بهالاسم تكفي المبلغ/.test(await sheet()), 'and its sheet says so', (await sheet()).slice(0, 300));
    await page.click('#smcl'); await page.waitForTimeout(200);
    // undo takes the payment and its expense away
    const x0 = (await mon(11)).x.length;
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    ok(/سداد سلفة|سداد/.test(await sheet()), 'the list names it a repayment', (await sheet()).slice(0, 200));
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(await ev(() => smsOweLeft('عبدالعزيز عريشي')) === 100 && (await mon(11)).x.length === x0 - 1, 'undo gives the 60 back to the loan and removes the expense', { owe: await ev(() => smsOweLeft('عبدالعزيز عريشي')), rows: (await mon(11)).x.length, before: x0 });
  });

  // ---------- 11. the button that applies every link at once, closed months, the cells an undo must not overwrite ----------
  await section('bulk: one button applies the links', async () => {
    await fresh(); await prep(); await wide();
    await ev(l => {
      smsD().links = [
        { id: 'k1', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'عبدالعزيز عريشي', a: 'loan', who: 'عبدالعزيز عريشي', at: 1 },
        { id: 'k2', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'first imami co business services', a: 'sal', at: 2 },
        l];
      save();
    }, STC);
    await grant([borrow(100, '05'), salary(7650, '03'), salary(8012.5, '04'), stcBill(600, '10'), stcBill(650, '12'), dad(200, '02'),
      { a: B, d: T('2026-12-06T10:00:00'), b: 'Purchase of SAR 25.00 at BULKSHOP card ending 4417' }]);
    ok((await pend()).length === 7, 'seven messages wait (the switch is off)', await pend());
    const h = await ev(() => D.sms.pend[0].h); await open(h);
    await page.click('#smbulk'); await page.waitForSelector('#smblk');
    const t = await sheet();
    ok(/مربوطة برابط \(زر/.test(t) && /5 مربوطة/.test(t), 'the sheet says five messages are covered by links', t.slice(0, 500));
    ok(/تطبيق الروابط \(5\)/.test(await ev(() => document.getElementById('smblk').textContent)), 'the button names the five');
    ok(/إضافة 1 عملية/.test(await ev(() => document.getElementById('smbgo').textContent)), 'and the one plain purchase is left for «add all»');
    await page.click('#smblk'); await page.waitForTimeout(400);
    ok(/طبّقت الروابط على 3 \(منها 1 تجاهلتها\) وبقي 2 تنتظر قرارك ✓/.test(await toast()), 'one tap: three done (one of them ignored), two wait for her', await toast());
    const ds = await debts();
    ok(ds.length === 1 && ds[0].amt === 100 && ds[0].who === 'عبدالعزيز عريشي', 'the loan was made', ds);
    const c = await cell(11);
    ok(c && c[0] === 600 && c[1] === 1, 'the bill marked its item paid', c);
    const left = await pend();
    ok(left.length === 4 && left.some(p => p.amt === 8012.5) && left.some(p => p.amt === 650) && left.some(p => p.amt === 200) && left.some(p => p.amt === 25), 'the different salary, the second bill, Dad and the purchase are still waiting', left.map(p => p.amt));
    const A = await alog();
    ok(A.length === 3 && A.map(e => e.t).sort().join() === 'item,loan,sal' && A.every(e => e.u === 1), 'three entries in the list she can undo from, already counted as seen', A);
    ok((await mon(11)).sal === null, 'the salary of the month is untouched');
  });

  await section('closed months are never written to, even when called directly', async () => {
    await fresh(); await prep();
    const before = await ev(() => JSON.stringify(D.yrs[2026].m[10]));
    const r = await ev(() => {
      const p = { h: 'zz', ts: new Date('2026-11-03T09:01:00+03:00').getTime(), kind: 'in', sub: 'deposit', amt: 50, cur: 'SAR', src: 'AlRajhiBank', mer: 'X', raw: 'x' };
      const q = Object.assign({}, p, { kind: 'out', sub: 'purchase' });
      return [smsApply(p, { v: 'inc', name: 'X', amt: 50 }), smsApply(p, { v: 'sal', amt: 9000, setSal: true }), smsApply(q, { v: 'i:1', amt: 600 }), smsApply(q, { v: 'p:2026:10:nope', amt: 5 })]
        .map(o => [o.ok, o.t || '', o.msg].join('|'));
    });
    ok(r[0].indexOf('true|skip|') === 0, 'income into a closed month is not added (the message is only ignored)', r[0]);
    ok(r[1].indexOf('false||هذا الشهر مقفل') === 0, 'a closed month keeps its salary', r[1]);
    ok(r[2].indexOf('false||هذا الشهر مقفل') === 0, 'an item of a closed month is not marked paid (and no nameless row is written)', r[2]);
    ok(r[3].indexOf('false||') === 0, 'a payment of an installment in a closed month is refused', r[3]);
    ok(await ev(() => JSON.stringify(D.yrs[2026].m[10])) === before, 'the closed month is exactly as it was');
  });

  await section('stc: the extra cannot reduce a month that is already paid', async () => {
    await fresh(); await prep();
    await ev(() => { D.yrs[2026].m[12].v['1'] = [600, 1, 0]; save(); });
    await grant([stcBill(800, '10')]);
    await openAmt(800, 'bill');
    await page.selectOption('#sm3', 'i:1');
    ok(await vis('smcarry'), 'the offer to carry the extra is shown');
    await page.check('#smcarryc');
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(JSON.stringify(await cell(11)) === '[800,1,0]' && JSON.stringify(await cell(12)) === '[600,1,0]', 'this month is paid with 800, the paid month after it keeps its 600', { m11: await cell(11), m12: await cell(12) });
    ok(!/وانقص/.test(await toast()), 'and the toast does not claim anything was taken from next month', await toast());
  });

  await section('stc: undo does not overwrite a cell she changed since', async () => {
    await fresh(); await prep();
    await ev(l => { smsD().links = [l]; save(); }, STC);
    await grant([]);
    await switchOnEarly();
    await setMsgs([stcBill(600, '22', '09:30')]);
    await resume();
    ok(JSON.stringify(await cell(11)) === '[600,1,0]', 'the bill marked the item paid by itself');
    ok(Object.keys(await ev(() => D.sms.map)).length === 0, 'doing it by itself did not teach the app anything about the merchant', await ev(() => D.sms.map));
    await ev(() => { D.yrs[2026].m[11].v['1'] = [650, 1, 0]; save(); });
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(/تغيّرت/.test(await toast()) && JSON.stringify(await cell(11)) === '[650,1,0]' && (await alog()).length === 1 && (await pend()).length === 0, 'undo refuses: the cell is as she left it, the entry stays, the message does not come back', { t: await toast(), c: await cell(11) });
  });


  await section('stc: the extra is cut down to what the next month still has', async () => {
    await fresh(); await prep();
    await ev(() => { D.yrs[2026].m[12].v['1'] = [100, 0, 0]; save(); });
    const jan0 = await ev(() => { const c = D.yrs[2027].m[1].v['1']; return c ? c.slice() : null; });
    await grant([stcBill(800, '10')]);
    await openAmt(800, 'bill');
    await page.selectOption('#sm3', 'i:1'); await page.check('#smcarryc');
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(JSON.stringify(await cell(11)) === '[800,1,0]' && JSON.stringify(await cell(12)) === '[0,0,0]', 'next month goes down to 0, not below', { m11: await cell(11), m12: await cell(12) });
    const jan1 = await ev(() => { const c = D.yrs[2027].m[1].v['1']; return c ? c.slice() : null; });
    ok(jan0 && jan1 && Math.abs(jan0[0] - jan1[0] - 100) < 0.01 && jan1[1] === 0, 'what is left of the extra (100) is taken from the month after', { jan0, jan1 });
    ok(/وانقص 200 من الأشهر الجاية/.test(await toast()), 'and the toast counts both (100 + 100)', await toast());
  });

  await section('inc link: income by itself, and undo takes it away', async () => {
    await fresh(); await prep();
    await ev(() => { smsD().links = [{ id: 'k1', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'علي محمد عريشي', a: 'inc', nm: 'بابا', at: 1 }]; save(); });
    await grant([]);
    await switchOnEarly();
    await setMsgs([{ a: B, d: T('2026-12-22T09:30:00'), b: 'حوالة داخلية واردة بـSR 200\nلـ1843\nمن3176;علي محمد عريشي\n26/12/22 09:30' }]);
    const m0 = await mon(11);
    await resume();
    const m1 = await mon(11);
    ok(m1.inc.length === m0.inc.length + 1 && m1.inc[m1.inc.length - 1].n === 'بابا' && m1.inc[m1.inc.length - 1].a === 200, 'the deposit became income called «بابا» by itself', m1.inc);
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'inc' && A[0].u === 0, 'it is in the list she can undo from', A);
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(JSON.stringify((await mon(11)).inc) === JSON.stringify(m0.inc) && (await pend()).length === 1 && (await alog()).length === 0, 'undo removes the income and brings the message back', { inc: (await mon(11)).inc, p: await pend() });
    ok((await ev(() => D.sms.pend[0].noauto)) === 1, 'it will not be handled by itself again');
  });

  await section('senders: charity and installment companies give the first guess for the group', async () => {
    await fresh(); await prep();
    await grant([
      { a: 'Ehsan', d: T('2026-12-10T10:00:00'), b: 'Purchase SAR 30.00 at XYZCAMPAIGN card ending 4417' },
      { a: 'Tabby', d: T('2026-12-10T10:10:00'), b: 'Purchase SAR 31.00 at QWERTYSHOP card ending 4417' }
    ]);
    await openAmt(30, 'purchase');
    ok(await ev(() => document.getElementById('sm5').value) === 'give' && /حسب المرسل «Ehsan»/.test(await ev(() => document.getElementById('smwhy').textContent)), 'a message of «Ehsan» is guessed to be a gift, and it says why', await ev(() => [document.getElementById('sm5').value, document.getElementById('smwhy').textContent]));
    await page.click('#smcl'); await page.waitForTimeout(200);
    await openAmt(31, 'purchase');
    ok(await ev(() => document.getElementById('sm5').value) === 'inst', 'a message of «Tabby» is guessed to be an installment', await ev(() => document.getElementById('sm5').value));
  });

  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})();
