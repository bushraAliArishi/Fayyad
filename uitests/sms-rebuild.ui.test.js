// 1.18.1: bring the period's spending back from the bank messages after «تنظيف الشهر» (assets/www/sms.js smsRebuild, tools.js cleanup, the button in Settings),
// driven in the real page with a fake phone bridge.
// What it proves: the messages of the CURRENT period come back (clear purchases are added, everything else waits in review); money in, her own accounts, repayments of a loan,
// messages that already wait and what is already in the month are never touched; at most 60 are added (the size of the undo list); every addition can be undone;
// pressing twice changes nothing; the tick in the cleanup asks for it and follows her switch; without the SMS permission none of it is offered.
const { chromium } = require('playwright');
const path = require('path');

const PAGE = process.env.FAYYAD_PAGE || 'file:///home/claude/fayyad-app/work/assets/www/index.html';
const SHOTS = path.join(__dirname, 'shots');
const NOW = '2026-12-03T10:00:00+03:00';
const T = d => new Date(d + '+03:00').getTime();

let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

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
      window.__smsReads = (window.__smsReads || 0) + 1;
      if ((sessionStorage.getItem('__smsperm') || 'denied') !== 'granted') return '[]';
      var all = JSON.parse(sessionStorage.getItem('__sms') || '[]'), allow = null;
      if (senders && senders.length > 2) allow = JSON.parse(senders).map(function (x) { return x.toLowerCase(); });
      return JSON.stringify(all.filter(function (m) { return m.d > +since && (allow ? allow.indexOf(m.a.toLowerCase()) >= 0 : /[A-Za-z\u0600-\u06FF]/.test(m.a)); })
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
  const grant = async m => { await ev(x => { sessionStorage.setItem('__sms', JSON.stringify(x)); sessionStorage.setItem('__smsperm', 'granted'); }, m); await ev(() => window.__smsChanged()); await page.waitForTimeout(300); };
  const toast = () => ev(() => (document.getElementById('fxt') || {}).innerText || '');
  const clearToast = () => ev(() => { const t = document.getElementById('fxt'); if (t) t.remove(); });
  const dec = () => ev(() => D.yrs[2026].m[11].x.map(r => ({ n: r[0], a: r[1], paid: r[2], note: r[4] })));
  const pend = () => ev(() => D.sms.pend.map(p => ({ mer: p.mer, sub: p.sub, amt: p.amt, cur: p.cur, chk: p.chk || 0, noauto: p.noauto || 0, kind: p.kind })));
  const names = async () => (await pend()).map(p => p.mer);
  const lines = async () => (await dec()).map(r => r.n + ':' + r.a);
  const msg = (a, d, b) => ({ a, d: T(d), b });
  const BANK = 'AlRajhiBank';

  // the period that is running on NOW: 26 November 2026 to 25 December 2026 (named after December)
  const M = {
    old: msg(BANK, '2026-11-20T09:00:00', 'Purchase SAR 99.07 at OLDMONTH card ending 4417'),
    c1: msg(BANK, '2026-11-28T10:00:00', 'Purchase of SAR 30.88 on card ending 4417 at CARREFOUR'),
    c2: msg(BANK, '2026-12-01T12:00:00', 'Purchase SAR 41.25 at HALA MARKET card ending 4417'),
    cA: msg(BANK, '2026-12-02T09:00:00', 'Purchase SAR 14.35 at COFFEE A card ending 4417'),
    cB: msg(BANK, '2026-12-02T09:05:00', 'Purchase SAR 14.35 at COFFEE B card ending 4417'),
    lk: msg(BANK, '2026-12-02T10:00:00', 'Purchase SAR 53.70 at STREAMCO card ending 4417'),
    atm: msg(BANK, '2026-12-02T11:00:00', 'ATM Withdrawal\nAmount: SAR 507.00\nCard: **4417'),
    tr: msg(BANK, '2026-12-02T12:00:00', 'Outgoing Transfer SAR 1,511.00 To: Khalid Omar'),
    usd: msg(BANK, '2026-12-02T13:00:00', 'Purchase USD 12.99 at NETFLIX.COM card ending 4417'),
    big: msg(BANK, '2026-12-02T14:00:00', 'Purchase of SAR 3,512.00 on card ending 4417 at JARIR BOOKSTORE'),
    inc: msg(BANK, '2026-12-02T15:00:00', 'Incoming transfer SAR 300.00 from Sara'),
    own: msg(BANK, '2026-12-02T16:00:00', 'حوالة صادرة\nمن:1843\nمبلغ:SR 4000\nإلى:0893;نورة الحربي'),
    pay: msg(BANK, '2026-12-02T17:00:00', 'Outgoing Transfer SAR 800.00 To: Ahmed Ali'),
    wait: msg(BANK, '2026-12-03T08:00:00', 'Purchase SAR 18.40 at ALREADYWAITING card ending 4417')
  };
  const ALL = [M.old, M.c1, M.c2, M.cA, M.cB, M.lk, M.atm, M.tr, M.usd, M.big, M.inc, M.own, M.pay, M.wait];
  const LINKS = [
    { id: 'kn', k: 'out', src: 'alrajhibank', w: 'streamco', a: 'new', nm: 'اشتراك بث', c: 1, g: 'other', at: 1 },
    { id: 'kp', k: 'out', src: 'alrajhibank', w: 'ahmed ali', a: 'pay', who: 'أحمد علي', at: 2 }
  ];
  const DEBT = { id: 'dbt1', dir: 'owe', who: 'أحمد علي', what: 'سلفة', why: '', amt: 2000, date: '2026-11-01', pays: [{ d: '2026-12-02', a: 800 }] };

  // the state she is in after a cleanup: every message was handled once (it is in "seen"), only one still waits, the month has no lines of the messages
  const afterCleanup = async (msgs, opts) => {
    opts = opts || {};
    await fresh();
    await ev(o => { const s = smsD(); s.mine = ['0893']; s.links = o.links; D.debts = o.debt ? [o.debt] : []; save(); }, { links: opts.links === false ? [] : LINKS, debt: opts.links === false ? null : DEBT });
    await grant(msgs);
    await ev(() => { D.sms.pend = D.sms.pend.filter(p => p.mer === 'ALREADYWAITING'); save(); });
  };
  const settings = async () => { if (!(await ev(() => !!document.getElementById('smrb')))) await goTab('g', '#smrb'); await page.waitForSelector('#smrb'); };
  const press = async () => { await settings(); await page.click('#smrb'); await page.waitForSelector('#smrbn'); await page.waitForTimeout(150); };
  const sheet = () => ev(() => document.getElementById('shb').innerText);

  // ---------- 1. only where messages are read ----------
  await section('the button is only offered where the app reads the messages', async () => {
    await fresh();
    await goTab('g', '#smask'); await page.waitForSelector('#smask');
    ok(!(await ev(() => !!document.getElementById('smrb'))), 'without the SMS permission there is no button');
    ok((await ev(() => smsRebuild())) === null, 'and calling it anyway reads nothing and changes nothing (returns null)');
    ok(await ev(() => !D.sms || (D.sms.pend.length === 0 && D.sms.alog === undefined)), 'no state was created by that call');
    await grant(ALL);
    await settings();
    const b = await ev(() => { const e = document.getElementById('smrb'); return { t: e.textContent.trim(), p: e.parentElement.nextElementSibling ? e.parentElement.nextElementSibling.innerText : '' }; });
    ok(b.t === 'إرجاع مصاريف الفترة من الرسائل', 'with the permission there is a button named as a noun, not a command', b);
    ok(/تنظيف الشهر/.test(b.p) || /تنظيف الشهر/.test(await text()), 'and a line says when to use it (after a cleanup)', b.p);
  });

  // ---------- 2. the period comes back ----------
  await section('the period comes back after a cleanup', async () => {
    await afterCleanup(ALL);
    const x0 = (await dec()).length, debt0 = await ev(() => JSON.stringify(D.debts));
    const seen0 = await ev(() => Object.keys(D.sms.seen).length);
    const map0 = await ev(() => JSON.stringify(smsD().map));
    ok(await ev(() => D.sms.pend.length) === 1 && x0 >= 0, 'the setup: everything was handled once and only one message still waits', await names());
    await press();
    const s = await sheet();
    ok(/26\/11\/2026/.test(s), 'the sheet says from which day it reads (the start of the period)', s);
    ok(/9 عمليات/.test(s), 'and how many messages would come back (9 outgoing ones: the old month, the waiting one, money in, her own account and the repayment are left out)', s);
    ok(/أرجع منها العمليات اللي مو موجودة/.test(s) && /3,000/.test(s), 'it explains the rules, with the 3,000 limit', s);
    await clearToast();
    await shot('sms-rebuild-1-sheet');
    ok((await dec()).length === x0, 'asking changes nothing');
    await page.click('#smrby'); await page.waitForTimeout(400);
    const X = await dec(), add = X.slice(x0);
    ok(add.length === 5, 'five lines were added to December', add);
    ok(['CARREFOUR:30.88', 'HALA MARKET:41.25', 'COFFEE A:14.35', 'COFFEE B:14.35', 'اشتراك بث:53.7'].every(k => add.map(r => r.n + ':' + r.a).includes(k)), 'the four plain purchases, and the linked one under the name of its link', add);
    ok(add.every(r => r.paid === 1 && /^رسالة بنك \d\d\/\d\d\/2026 • 4417 • تلقائي$/.test(r.note)), 'they are paid and say they came from a bank message, by itself', add);
    ok(add.filter(r => r.a === 14.35).length === 2, 'two purchases of the same amount both come back (they are two messages)');
    const P = await pend(), nm = P.map(p => p.mer);
    ok(['ALREADYWAITING', 'Khalid Omar', 'NETFLIX.COM', 'JARIR BOOKSTORE'].every(n => nm.includes(n)) && P.some(p => p.sub === 'atm') && P.length === 5, 'the waiting message stays, and the ATM, the transfer, the dollars and the big purchase wait in review', P);
    ok(P.filter(p => p.mer !== 'ALREADYWAITING').every(p => p.chk === 1), 'everything that waits was looked at once and is marked, so the switch never touches it', P);
    ok(P.find(p => p.mer === 'ALREADYWAITING').chk === 0, 'the message that was already waiting is exactly as it was (not marked, not moved)');
    ok(!nm.includes('Sara') && !nm.includes('Ahmed Ali') && !nm.includes('OLDMONTH') && !nm.some(n => /نورة/.test(n || '')), 'money in, the repayment, her own account and last month do not show up in review', nm);
    ok(!add.some(r => /Sara|Ahmed|OLDMONTH/.test(r.n) || [99.07, 300, 800, 4000].includes(r.a)), 'and none of them became a line', add);
    ok(await ev(() => JSON.stringify(D.debts)) === debt0, 'the loan keeps exactly the payment it had: it is not counted a second time');
    ok(await ev(() => JSON.stringify(smsD().map)) === map0, 'nothing was learned: the app does not remember a group or an item for these shops, because she did not choose them (only a choice of her own teaches it)', await ev(() => smsD().map));
    const al = await ev(() => D.sms.alog.map(e => ({ n: e.n, t: e.t })));
    ok(al.length === 1 + 5 && al.filter(e => e.t === 'new').length === 5, 'the five additions are in the undo list (after the one earlier entry of her own account)', al);
    const t = await toast();
    ok(/أضفت 5 عمليات من رسائل البنك، و4 عمليات تنتظر مراجعتك ✓/.test(t), 'a toast says what was added and what waits', t);
    ok(await ev(() => !document.getElementById('sh').classList.contains('on')), 'the sheet closed');
    ok(await ev(n => Object.keys(D.sms.seen).length >= n, seen0), 'nothing was forgotten from the messages the app has seen');
    const cnt = await ev(() => ({ al: (document.getElementById('smal') || {}).textContent || '', rv: (document.getElementById('smrev') || {}).textContent || '' }));
    ok(/\(6\)/.test(cnt.al) && /5/.test(cnt.rv), 'the settings page behind the sheet shows the new counts at once (undo list 6, review list 5)', cnt);
    await goTab('m'); await goM(11);
    const tm = await text();
    ok(/أضفت 5 عمليات من رسائل البنك بنفسي/.test(tm) || /COFFEE A/.test(tm), 'the month page shows them', tm.slice(0, 300));
    await clearToast();
    await shot('sms-rebuild-2-month');
    // the app is closed and opened again: what came back is still there (the rebuild saves by itself, nothing else does after the sheet)
    await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await page.waitForTimeout(400);
    const R = await dec(), back = R.slice(x0).map(r => r.n);
    ok(['CARREFOUR', 'HALA MARKET', 'COFFEE A', 'COFFEE B', 'اشتراك بث'].every(n => back.includes(n)), 'after the app is opened again the five lines are still in December', back);
    ok((await ev(() => D.sms.alog.length)) === 6 && (await ev(() => D.sms.pend.length)) === 5, 'and so are the undo list (6) and the review list (5)');
  });

  // ---------- 3. twice is the same as once ----------
  await section('pressing it again changes nothing', async () => {
    await afterCleanup(ALL);
    await press(); await page.click('#smrby'); await page.waitForTimeout(400);
    const x1 = await lines(), p1 = await ev(() => JSON.stringify(D.sms.pend)), a1 = await ev(() => D.sms.alog.length);
    await clearToast();
    await press();
    const s = await sheet();
    ok(/ما فيه رسائل ترجع/.test(s) && !(await ev(() => !!document.getElementById('smrby'))), 'the sheet says there is nothing to bring back and offers no button for it', s);
    await shot('sms-rebuild-3-nothing');
    await page.click('#smrbn'); await page.waitForTimeout(200);
    ok(JSON.stringify(await lines()) === JSON.stringify(x1) && (await ev(() => JSON.stringify(D.sms.pend))) === p1 && (await ev(() => D.sms.alog.length)) === a1, 'the month, the review list and the undo list are untouched');
    ok(await ev(() => !document.getElementById('sh').classList.contains('on')), 'cancel closes the sheet');
  });

  // ---------- 4. what is already in the month is left alone ----------
  await section('a purchase that is already in the month is not added again, and does not clutter review', async () => {
    await afterCleanup(ALL);
    await ev(() => { D.yrs[2026].m[11].x.push(['كارفور (أضفته أنا)', 30.88, 1, 0, '']); save(); });
    const before = (await dec()).length;
    await press();
    ok(/8 عمليات/.test(await sheet()), 'the sheet counts one less (8): the purchase she typed herself is the same one', await sheet());
    await page.click('#smrby'); await page.waitForTimeout(400);
    const X = await lines();
    ok(X.filter(l => /:30\.88$/.test(l)).length === 1 && (await dec()).length === before + 4, 'December still has one line of 30.88 and four new ones', X);
    ok(!(await names()).includes('CARREFOUR'), 'the message is not in review either: it is already in the month');
    const t = await toast();
    ok(/1 عملية موجودة أصلاً في الشهر/.test(t), 'the toast says one was already there', t);
  });

  // ---------- 5. the limit ----------
  await section('at most 60 are added; every one can be undone from the list', async () => {
    const many = [];
    for (let i = 0; i < 70; i++) many.push(msg(BANK, '2026-11-27T08:00:00', 'Purchase SAR ' + (11.01 + i * 0.97).toFixed(2) + ' at SHOP' + i + ' card ending 4417'));
    many.forEach((m, i) => { m.d += i * 20 * 60e3; });
    await fresh();
    await grant(many);
    await ev(() => { D.sms.pend = []; save(); });
    const x0 = (await dec()).length;
    await press();
    ok(/70 عملية/.test(await sheet()), 'the sheet counts all 70', await sheet());
    await page.click('#smrby'); await page.waitForTimeout(600);
    const X = (await dec()).slice(x0);
    ok(X.length === 60 && X[0].n === 'SHOP0' && X[59].n === 'SHOP59', 'the first 60 (by time) were added', [X.length, X[0] && X[0].n, X[59] && X[59].n]);
    const P = await pend();
    ok(P.length === 10 && P.every(p => p.chk === 1) && P[0].mer === 'SHOP60' && P[9].mer === 'SHOP69', 'the last 10 wait in review, marked', P.map(p => p.mer));
    ok(await ev(() => D.sms.alog.length) === 60, 'the undo list holds exactly the 60 additions');
    const t = await toast();
    ok(/أضفت 60 عملية من رسائل البنك، و10 عمليات تنتظر مراجعتك ✓/.test(t), 'the toast tells both numbers', t);
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    ok(await ev(() => document.querySelectorAll('[data-sms-undo]').length) === 60, 'and the list shows all 60 (it used to stop at 30)');
    await ev(() => closeSh());
  });

  // ---------- 6. undo ----------
  await section('an addition from the rebuild can be undone like any other', async () => {
    await afterCleanup([M.c1, M.c2, M.atm]);
    await press(); await page.click('#smrby'); await page.waitForTimeout(400);
    const n0 = (await dec()).length;
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    const first = await ev(() => document.querySelector('[data-sms-undo]').closest('.rw').previousElementSibling.innerText.split('\n')[0]);
    ok(first === 'HALA MARKET', 'the newest is first', first);
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(!(await lines()).includes('CARREFOUR:30.88') && (await dec()).length === n0 - 1, 'undo removes the line from the month');
    const back = (await ev(() => D.sms.pend.filter(p => p.mer === 'CARREFOUR')))[0];
    ok(back && back.noauto === 1 && back.chk === 1 && back.amt === 30.88, 'and the message is back in review, marked so nothing adds it by itself again', back);
    await ev(() => closeSh());
    await settings(); await press();
    ok(/ما فيه رسائل ترجع/.test(await sheet()), 'the rebuild does not bring it back either: it waits in review now');
    await page.click('#smrbn');
  });

  // ---------- 7. the cleanup ----------
  const hold = async sel => { await page.waitForTimeout(1300); await ev(s => document.querySelector(s).click(), sel); await page.waitForTimeout(500); };
  await section('cleanup: the tick, on by default when she lets the app add by itself', async () => {
    await fresh();
    await ev(() => { const s = smsD(); s.auto = 1; s.autoFrom = Date.UTC(2026, 10, 20); save(); });
    await grant([M.c1, M.c2, M.atm]);
    const L = await lines();
    const P0 = await pend();
    ok(L.includes('CARREFOUR:30.88') && L.includes('HALA MARKET:41.25') && P0.length === 1 && P0[0].sub === 'atm', 'the setup: the switch added the two purchases by itself and the ATM withdrawal waits', [L, P0]);
    const n0 = await ev(() => D.sms.alog.length);
    await goTab('m'); await goM(11);
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]');
    const tick = await ev(() => { const e = document.getElementById('clre'); return e ? { checked: e.checked, label: e.closest('label').innerText.trim() } : null; });
    ok(tick && tick.checked === true, 'the tick is there and ticked', tick);
    ok(tick && tick.label === 'إرجاع مصاريف الشهر من رسائل البنك بعد الحذف', 'it is named as a noun phrase', tick);
    await clearToast();
    await shot('sms-rebuild-4-cleanup-tick');
    await hold('[data-cl-yes]');
    const X = await lines(), t = await toast();
    ok(X.includes('CARREFOUR:30.88') && X.includes('HALA MARKET:41.25'), 'the two purchases are in the month again after the cleanup took everything out', X);
    ok(/تم حذف \d+ بند من/.test(t) && /أضفت 2 عمليات من رسائل البنك/.test(t), 'one toast says what was deleted and what came back', t);
    const al = await ev(() => D.sms.alog.map(e => ({ n: e.n, found: smsAutoFind(e) })));
    ok(al.length === n0 && al.every(e => e.found >= 0), 'the undo list has each purchase once, and every entry can really be undone (the entries of the deleted lines are gone)', al);
    ok((await names()).filter(n => n === 'CARREFOUR').length === 0, 'nothing was put into review twice');
  });
  await section('cleanup: unticked, the month stays empty', async () => {
    await fresh();
    await ev(() => { const s = smsD(); s.auto = 1; s.autoFrom = Date.UTC(2026, 10, 20); save(); });
    await grant([M.c1, M.c2]);
    await goTab('m'); await goM(11);
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]');
    await page.uncheck('#clre');
    await clearToast();
    await hold('[data-cl-yes]');
    const X = await lines(), t = await toast();
    ok(!X.some(l => /CARREFOUR|HALA/.test(l)), 'without the tick nothing comes back', X);
    ok(/تم حذف \d+ بند من/.test(t) && !/أضفت/.test(t), 'and the toast only talks about the deletion', t);
  });
  await section('cleanup: the tick starts unticked when she approves each message herself', async () => {
    await fresh();
    await grant([M.c1, M.c2]);
    await ev(() => { D.sms.pend = []; save(); });   // she approved both herself earlier: they are seen, nothing waits
    ok(await ev(() => !D.sms.auto), 'the switch is off');
    await goTab('m'); await goM(11);
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]');
    ok(await ev(() => { const e = document.getElementById('clre'); return !!e && e.checked === false; }), 'the tick is there, unticked');
    await page.check('#clre');
    await hold('[data-cl-yes]');
    ok((await lines()).includes('CARREFOUR:30.88'), 'ticking it herself brings the purchase back even with the switch off (she asked for it)', await lines());
  });
  await section('cleanup: no tick without the permission', async () => {
    await fresh();
    await goTab('m'); await goM(11);
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]');
    ok(!(await ev(() => !!document.getElementById('clre'))), 'without the SMS permission the cleanup looks exactly as before');
    await page.click('[data-cl-no]');
  });

  await section('only chosen banks, and none chosen yet: nothing is read', async () => {
    await fresh();
    await grant(ALL);
    await ev(() => { const s = smsD(); s.mode = 'pick'; s.senders = []; save(); });
    ok(await ev(() => smsCanRead()) === false, 'with "only my chosen banks" and no bank chosen the app cannot read');
    ok((await ev(() => smsRebuild())) === null, 'the rebuild returns null, as the scan does not read either');
    await ev(() => smsRebuildAsk());
    ok(await ev(() => !document.getElementById('sh').classList.contains('on')), 'and the sheet does not open either');
    await goTab('g', '#smmode'); await page.waitForSelector('#smmode');
    ok(!(await ev(() => !!document.getElementById('smrb'))), 'and the settings offer no button');
    await goTab('m'); await goM(11);
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]');
    ok(!(await ev(() => !!document.getElementById('clre'))), 'nor does the cleanup offer the tick');
    await page.click('[data-cl-no]');
    await ev(() => { const s = smsD(); s.senders = ['alrajhibank']; save(); });
    ok(await ev(() => smsCanRead()) === true, 'one chosen bank and the app can read again');
    await goTab('g', '#smrb'); await page.waitForSelector('#smrb');
    ok(await ev(() => !!document.getElementById('smrb')), 'and the button is back');
  });

  ok(!errs.some(e => e.startsWith('network:')), 'the page made no network requests of its own', errs.filter(e => e.startsWith('network:')));
  const allErr = errs.filter(e => !e.startsWith('network:'));
  ok(allErr.length === 0, 'no JavaScript errors in the whole run', allErr);
  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });
