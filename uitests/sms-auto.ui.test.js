// The switch "add the clear purchases from my messages by itself" (assets/www/sms.js), driven in the real page with a fake phone bridge.
// What it proves: off until she turns it on; only messages that arrive AFTER she turned it on; only plain riyal purchases; everything else waits in the review list;
// undo puts a purchase back into the review list; a backup never brings the switch back on; hostile text and bad saved data cannot hurt the page.
const { chromium } = require('playwright');
const path = require('path');

const PAGE = process.env.FAYYAD_PAGE || 'file:///home/claude/fayyad-app/work/assets/www/index.html';
const SHOTS = path.join(__dirname, 'shots');
const NOW = '2026-12-03T10:00:00+03:00';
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
  const setMsgs = m => ev(x => sessionStorage.setItem('__sms', JSON.stringify(x)), m);
  const grant = async m => { await ev(x => { sessionStorage.setItem('__sms', JSON.stringify(x)); sessionStorage.setItem('__smsperm', 'granted'); }, m); await ev(() => window.__smsChanged()); await page.waitForTimeout(300); };
  const resume = async () => { await ev(() => window.__resumed()); await page.waitForTimeout(300); };
  const turn = async v => { await goTab('g', '#smauto'); await page.waitForSelector('#smauto'); await page.selectOption('#smauto', v); await page.waitForTimeout(300); };
  const dec = () => ev(() => D.yrs[2026].m[11].x.map(r => ({ n: r[0], a: r[1], paid: r[2], note: r[4] })));
  const pend = () => ev(() => D.sms.pend.map(p => ({ mer: p.mer, sub: p.sub, amt: p.amt, cur: p.cur, chk: p.chk || 0, noauto: p.noauto || 0 })));
  const unpaidUnique = () => ev(() => { const Y = D.yrs[2026], d = Y.m[11]; const c = Y.items.filter(i => !String(i.id).startsWith('ev_')).map(i => ({ id: i.id, n: i.n, a: (d.v[i.id] || [0, 0])[0], p: (d.v[i.id] || [0, 0])[1] })).filter(x => x.a > 0 && !x.p); return c.filter(x => c.filter(y => y.a === x.a).length === 1)[0]; });

  // messages that were already on the phone before she turned the switch on
  const OLD = [
    { a: 'AlRajhiBank', d: T('2026-12-01T09:00:00'), b: 'Purchase SAR 17.10 at OLDCAFE card ending 4417' },
    { a: 'SNB-AlAhli', d: T('2026-12-02T18:30:00'), b: 'Purchase SAR 62.50 at PANDA card ending 1234' },
    { a: 'AlRajhiBank', d: T('2026-12-02T20:00:00'), b: 'Purchase SAR 88.80 at OLDSHOP card ending 4417' }
  ];

  // ---------- 1. off until she turns it on ----------
  await section('switch is off by default', async () => {
    await fresh();
    const x0 = (await dec()).length;
    await goTab('g', '#smask'); await page.waitForSelector('#smask');
    ok(!(await ev(() => !!document.getElementById('smauto'))), 'without the SMS permission the switch is not even shown');
    await grant(OLD);
    const a = await ev(() => ({ auto: D.sms.auto, autoFrom: D.sms.autoFrom, pend: D.sms.pend.length, alog: D.sms.alog }));
    ok(!a.auto && a.autoFrom === undefined && a.alog === undefined, 'a fresh install has no switch data at all', a);
    ok(a.pend === OLD.length && (await dec()).length === x0, 'with the switch never touched the messages only wait for review', a);
    await goTab('g', '#smauto'); await page.waitForSelector('#smauto');
    const s = await ev(() => { const e = document.getElementById('smauto'); return { v: e.value, o: [...e.options].map(o => o.value + ':' + o.textContent) }; });
    ok(s.v === '0' && s.o.length === 2 && /أنتظر موافقتك/.test(s.o[0]) && /أضيفها بنفسي/.test(s.o[1]), 'settings offers two choices and starts on "wait for my OK"', s);
    ok(/3,000/.test(await text()) || /3000/.test(await text()), 'the settings text states the 3,000 riyal limit');
    await ev(() => { const t = document.getElementById('fxt'); if (t) t.remove(); document.getElementById('smauto').scrollIntoView({ block: 'center' }); });
    await shot('sms-auto-1-settings');
    ok(await ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'the settings page still fits the screen');
  });

  // ---------- 2. on: only messages that arrive afterwards ----------
  await section('switch on: new clear purchases only', async () => {
    await fresh();
    const am = await unpaidUnique();
    ok(!!am, 'there is an unpaid December item with a unique amount to test the item match with', am);
    await ev(() => { addPlan({ id: 'ptab', prov: 'تابي', what: 'جوال', amt: 77, n: 4, sy: 2026, sm: 11, note: '', dd: 0 }); save(); });
    await grant(OLD);
    const x0 = (await dec()).length;
    await turn('1');
    const on = await ev(() => ({ auto: D.sms.auto, from: D.sms.autoFrom, toast: (document.getElementById('fxt') || {}).innerText || '' }));
    ok(on.auto === 1 && on.from === T('2026-12-03T10:00:00'), 'turning it on records the switch and the moment she did it', on);
    ok(/من الحين/.test(on.toast), 'a toast confirms it', on.toast);
    ok((await dec()).length === x0 && (await ev(() => D.sms.pend.length)) === OLD.length, 'turning it on adds nothing and moves nothing: the messages already on the phone stay in review');

    await setNow('2026-12-03T16:00:00+03:00');
    const NEW = [
      { a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'Purchase of SAR 30.88 on card ending 4417 at CARREFOUR' },
      { a: 'SNB-AlAhli', d: T('2026-12-03T11:30:00'), b: 'Purchase SAR 30.88 at ANOTHER SHOP card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-12-03T12:00:00'), b: 'Purchase USD 12.99 at NETFLIX.COM card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-12-03T12:10:00'), b: 'ATM Withdrawal\nAmount: SAR 500.00\nCard: **4417' },
      { a: 'AlRajhiBank', d: T('2026-12-03T12:20:00'), b: 'Outgoing Transfer SAR 1,500.00 To: Ahmed Ali' },
      { a: 'AlRajhiBank', d: T('2026-12-03T12:30:00'), b: 'Incoming transfer SAR 300.00 from Sara' },
      { a: 'AlRajhiBank', d: T('2026-12-03T12:40:00'), b: 'Purchase of SAR 3,500.00 on card ending 4417 at JARIR BOOKSTORE' },
      { a: 'AlRajhiBank', d: T('2026-12-03T13:00:00'), b: 'Purchase SAR ' + am.a.toFixed(2) + ' at LINKSHOP card ending 4417' },
      { a: 'Tabby', d: T('2026-12-03T13:30:00'), b: 'Purchase SAR 77.00 at SOMEWHERE card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-12-03T14:00:00'), b: 'Purchase SAR 22.00 on card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-12-03T14:30:00'), b: 'Purchase SAR 41.25 at HALA MARKET card ending 4417' }
    ];
    await setMsgs(OLD.concat(NEW));
    await resume();
    const X = await dec();
    const added = X.slice(x0);
    ok(added.length === 2 && added[0].n === 'CARREFOUR' && added[0].a === 30.88 && added[1].n === 'HALA MARKET' && added[1].a === 41.25, 'exactly the two plain riyal purchases were added to December', added);
    ok(added.every(r => r.paid === 1 && /^رسالة بنك 03\/12\/2026 • 4417 • تلقائي$/.test(r.note)), 'they are paid and the note says they came from a bank message, by itself', added);
    const P = await pend();
    const names = P.map(p => p.mer);
    ok(['NETFLIX.COM', 'Ahmed Ali', 'Sara', 'JARIR BOOKSTORE', 'LINKSHOP', 'SOMEWHERE', 'ANOTHER SHOP'].every(n => names.includes(n)), 'foreign currency, transfer, money in, over 3,000, item match, installment sender and a repeated amount all wait in review', names);
    ok(P.some(p => p.sub === 'atm'), 'the ATM withdrawal waits');
    ok(!names.includes('CARREFOUR') && !names.includes('HALA MARKET'), 'the added ones left the review list');
    ok(['OLDCAFE', 'PANDA', 'OLDSHOP'].every(n => names.includes(n)) && !X.some(r => ['OLDCAFE', 'PANDA', 'OLDSHOP'].includes(r.n)), 'the three messages that were on the phone before she turned it on are untouched');
    const noMer = P.filter(p => p.cur === 'SAR' && p.amt === 22);
    ok(!X.some(r => r.a === 22), 'a purchase without a merchant name is never added (' + (noMer.length ? 'it waits in review' : 'it was not understood at all') + ')');
    ok(P.filter(p => !OLD.some(o => o.b.includes(p.mer || '\u0000'))).every(p => p.chk === 1), 'every new message was looked at once and marked, so it is never looked at again', P);
    const st = await ev(() => ({ alog: D.sms.alog.length, toast: (document.getElementById('fxt') || {}).innerText || '', learned: Object.keys(D.sms.map).length }));
    ok(st.alog === 2, 'both additions are in the undo list', st);
    ok(st.learned === 0, 'adding by itself teaches the app nothing: only her own choices in review are remembered per merchant', st);
    ok(/أضفت 2 عمليات/.test(st.toast), 'a toast says two were added', st.toast);

    // the month page tells her
    await goTab('m'); await goM(11);
    const t = await text();
    ok(/أضفت 2 عمليات من رسائل البنك بنفسي/.test(t) && /المجموع 72\.13/.test(t), 'the month shows a card with what was added and the total (72.13)', t.slice(0, 400));
    ok(/تنتظر مراجعتك/.test(t), 'the review card is still there for everything else');
    await ev(() => { const t = document.getElementById('fxt'); if (t) t.remove(); });
    await shot('sms-auto-2-banner');
  });

  // ---------- 3. undo ----------
  await section('undo puts the purchase back in review', async () => {
    await fresh();
    await grant(OLD); await turn('1');
    await setNow('2026-12-03T16:00:00+03:00');
    await setMsgs(OLD.concat([{ a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'Purchase of SAR 30.88 on card ending 4417 at CARREFOUR' }, { a: 'AlRajhiBank', d: T('2026-12-03T12:00:00'), b: 'Purchase SAR 41.25 at HALA MARKET card ending 4417' }]));
    await resume();
    const x1 = (await dec()).length;
    await goTab('m'); await goM(11);
    await page.click('[data-sms-al="open"]'); await page.waitForSelector('[data-sms-undo]');
    const sheet = await ev(() => document.getElementById('shb').innerText);
    ok(/CARREFOUR/.test(sheet) && /HALA MARKET/.test(sheet) && /تراجع/.test(sheet), 'the list shows both with an undo button', sheet);
    ok(await ev(() => D.sms.alog.every(e => e.u === 1)), 'opening the list marks them as seen');
    await ev(() => { const t = document.getElementById('fxt'); if (t) t.remove(); });
    await shot('sms-auto-3-list');
    const first = await ev(() => [...document.querySelectorAll('[data-sms-undo]')].map(b => b.closest('.rw').previousElementSibling.innerText.split('\n')[0]));
    ok(first[0] === 'HALA MARKET', 'the newest is first', first);
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(!(await dec()).some(r => r.n === 'CARREFOUR') && (await dec()).length === x1 - 1, 'undo removes the entry from the month');
    const back = (await ev(() => D.sms.pend.filter(p => p.mer === 'CARREFOUR')))[0];
    ok(back && back.noauto === 1 && back.chk === 1 && back.amt === 30.88, 'and puts the suggestion back in the review list, marked so the switch never touches it again', back);
    ok(await ev(() => D.sms.alog.length) === 1, 'it leaves the undo list');
    ok(/رجّعتها/.test(await ev(() => (document.getElementById('fxt') || {}).innerText || '')), 'a toast confirms');
    await resume(); await resume();
    ok(!(await dec()).some(r => r.n === 'CARREFOUR') && (await ev(() => D.sms.pend.filter(p => p.mer === 'CARREFOUR').length)) === 1, 'scanning again does not add it back and does not duplicate it');
    // she can still add it herself from review
    const i = await ev(() => D.sms.pend.findIndex(p => p.mer === 'CARREFOUR'));
    await ev(k => smsReview(k), i); await page.waitForSelector('#smok'); await page.waitForTimeout(100);
    await page.click('#smok'); await page.waitForTimeout(300);
    const mine = (await dec()).filter(r => r.n === 'CARREFOUR');
    ok(mine.length === 1 && mine[0].paid === 1 && !/تلقائي/.test(mine[0].note), 'adding it herself from review works and does not say "by itself"', mine);
  });

  // ---------- 4. undo says no when it cannot be sure ----------
  await section('undo refuses when the entry changed or the month closed', async () => {
    await fresh();
    await grant(OLD); await turn('1');
    await setNow('2026-12-03T16:00:00+03:00');
    await setMsgs(OLD.concat([{ a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'Purchase of SAR 30.88 on card ending 4417 at CARREFOUR' }, { a: 'AlRajhiBank', d: T('2026-12-03T12:00:00'), b: 'Purchase SAR 41.25 at HALA MARKET card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-12-03T13:00:00'), b: 'Purchase SAR 12.12 at THIRDSHOP card ending 4417' }]));
    await resume();
    ok(await ev(() => D.sms.alog.map(e => e.n).join()) === 'CARREFOUR,HALA MARKET,THIRDSHOP', 'three purchases were added');
    const toast = () => ev(() => (document.getElementById('fxt') || {}).innerText || '');
    // she changes the amount of the first and the note of the second by hand
    await ev(() => { const X = D.yrs[2026].m[11].x; X.filter(x => x[0] === 'CARREFOUR')[0][1] = 35; X.filter(x => x[0] === 'HALA MARKET')[0][4] = 'غدا مع الشلة'; save(); });
    await goTab('m'); await goM(11);
    await page.click('[data-sms-al="open"]'); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok((await dec()).some(r => r.n === 'CARREFOUR' && r.a === 35) && /تغيّرت/.test(await toast()), 'an entry whose amount she changed stays, with a reason');
    await page.click('[data-sms-undo="1"]'); await page.waitForTimeout(300);
    ok((await dec()).some(r => r.n === 'HALA MARKET' && r.note === 'غدا مع الشلة') && /تغيّرت/.test(await toast()), 'an entry whose note she changed stays, with a reason');
    ok(await ev(() => D.sms.alog.length) === 3, 'neither refusal loses the list');
    // a closed month: pretend it closed
    await ev(() => { window.__fxLocked = window.fxLocked; window.fxLocked = () => true; });
    await page.click('[data-sms-undo="2"]'); await page.waitForTimeout(300);
    ok((await dec()).some(r => r.n === 'THIRDSHOP') && /انقفل/.test(await toast()), 'in a closed month undo is refused with a reason');
    await ev(() => { window.fxLocked = window.__fxLocked; });
    ok(await ev(() => D.sms.alog.length) === 3, 'the list is still whole');
    // with nothing in the way, the same click works
    await page.click('[data-sms-undo="2"]'); await page.waitForTimeout(300);
    ok(!(await dec()).some(r => r.n === 'THIRDSHOP') && (await ev(() => D.sms.alog.length)) === 2, 'and in an open month an untouched entry is undone');
  });

  // ---------- 5. switch off again ----------
  await section('switch off stops it, the list stays', async () => {
    await fresh();
    await grant(OLD); await turn('1');
    await setNow('2026-12-03T16:00:00+03:00');
    await setMsgs(OLD.concat([{ a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'Purchase of SAR 30.88 on card ending 4417 at CARREFOUR' }]));
    await resume();
    await turn('0');
    const a = await ev(() => ({ auto: D.sms.auto, alog: D.sms.alog.length }));
    ok(a.auto === 0 && a.alog === 1, 'off keeps the list so earlier additions can still be undone', a);
    await setNow('2026-12-03T18:00:00+03:00');
    await setMsgs(OLD.concat([{ a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'Purchase of SAR 30.88 on card ending 4417 at CARREFOUR' }, { a: 'AlRajhiBank', d: T('2026-12-03T17:00:00'), b: 'Purchase SAR 55.55 at LATERSHOP card ending 4417' }]));
    const x0 = (await dec()).length;
    await resume();
    ok((await dec()).length === x0 && (await ev(() => D.sms.pend.some(p => p.mer === 'LATERSHOP'))), 'a purchase that arrives while it is off waits in review');
    ok(!(await ev(() => D.sms.pend.filter(p => p.mer === 'LATERSHOP')[0].chk)), 'and while it is off the message is not even marked as looked at: off means nothing is touched');
    await turn('1');
    await setNow('2026-12-03T20:00:00+03:00');
    await setMsgs(OLD.concat([{ a: 'AlRajhiBank', d: T('2026-12-03T17:00:00'), b: 'Purchase SAR 55.55 at LATERSHOP card ending 4417' }, { a: 'AlRajhiBank', d: T('2026-12-03T19:00:00'), b: 'Purchase SAR 12.34 at AFTERON card ending 4417' }]));
    await resume();
    const X = await dec();
    ok(X.some(r => r.n === 'AFTERON') && !X.some(r => r.n === 'LATERSHOP'), 'turning it on again only counts what arrives after that moment: the one that waited stays in review');
  });

  // ---------- 6. things that are never added ----------
  await section('pasted text, closed months, many at once, wide range', async () => {
    await fresh();
    await grant(OLD); await turn('1');
    // pasted or shared text has no sender
    await ev(() => { smsIngest([{ a: '', b: 'Purchase SAR 18.00 at PASTESHOP card ending 1111', d: 0 }], true); smsAutoRun(); save(); });
    ok((await ev(() => D.sms.pend.some(p => p.mer === 'PASTESHOP'))) && !(await dec()).some(r => r.n === 'PASTESHOP'), 'pasted text is never added by itself');
    // a message that reaches the phone late, for a month that has closed meanwhile
    await setNow('2026-12-28T10:00:00+03:00');
    const lk = await ev(() => [fxLocked(2026, 11), fxLocked(2026, 12)].join());
    ok(lk === 'true,false', 'on 28 December the pay period of December is closed and the next is open', lk);
    await setMsgs(OLD.concat([
      { a: 'AlRajhiBank', d: T('2026-12-20T12:00:00'), b: 'Purchase SAR 44.40 at LATESHOP card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-12-27T12:00:00'), b: 'Purchase SAR 55.50 at OPENSHOP card ending 4417' }]));
    await resume();
    ok(!(await dec()).some(r => r.n === 'LATESHOP') && (await ev(() => D.sms.pend.some(p => p.mer === 'LATESHOP'))), 'a purchase that belongs to a closed month waits in review');
    const jan = await ev(() => D.yrs[2026].m[12].x.map(r => r[0]));
    ok(jan.includes('OPENSHOP'), 'a purchase that belongs to the open month is added to that month, not to the current page', jan);
    // reading a wider range later never adds the old ones
    await ev(() => { document.querySelector('#gear'); });
    await goTab('g', '#smrng'); await page.waitForSelector('#smrng');
    await setMsgs(OLD.concat([{ a: 'AlRajhiBank', d: T('2026-10-05T12:00:00'), b: 'Purchase SAR 66.60 at OCTSHOP card ending 4417' }]));
    await page.selectOption('#smrng', 'all'); await page.waitForTimeout(400);
    ok((await ev(() => D.sms.pend.some(p => p.mer === 'OCTSHOP'))) && !(await ev(() => JSON.stringify(D.yrs[2026].m[10].x))).includes('OCTSHOP'), 'reading a wider range brings old purchases to review only');
  });

  await section('at most 20 in one look', async () => {
    await fresh();
    await grant(OLD); await turn('1');
    await setNow('2026-12-03T16:00:00+03:00');
    const many = [];
    for (let i = 0; i < 25; i++) many.push({ a: 'AlRajhiBank', d: T('2026-12-03T11:00:00') + i * 60000, b: 'Purchase SAR ' + (101 + i * 1.5).toFixed(2) + ' at SHOP' + String.fromCharCode(65 + i) + 'X card ending 4417' });
    await setMsgs(OLD.concat(many));
    const x0 = (await dec()).length;
    await resume();
    const added = (await dec()).length - x0;
    const waiting = await ev(() => D.sms.pend.filter(p => /^SHOP.X$/.test(p.mer)).length);
    ok(added === 20 && waiting === 5, '25 clear purchases at once: 20 are added, 5 wait for her', { added, waiting });
    ok(await ev(() => D.sms.alog.length) === 20 && /أضفت 20 عملية من رسائل البنك بنفسي/.test(await ev(() => (document.getElementById('fxt') || {}).innerText || '')), 'the list and the toast say 20 (with the right Arabic word for 11 and more)');
    await goTab('m'); await goM(11);
    ok(/أضفت 20 عملية من رسائل البنك بنفسي/.test(await text()) && /\d+ عمليات من رسائل البنك تنتظر مراجعتك|\d+ عملية من رسائل البنك تنتظر مراجعتك/.test(await text()), 'the month card says 20 too');
    await resume();
    ok((await dec()).length - x0 === 20, 'the five that waited are not picked up by the next look');
    // three more waves (1.16.0: the list keeps the newest 60)
    for (let w = 1; w <= 3; w++) {
      await setNow('2026-12-03T' + (17 + w) + ':00:00+03:00');
      const more = [];
      for (let i = 0; i < 25; i++) more.push({ a: 'AlRajhiBank', d: T('2026-12-03T16:00:00') + w * 3600000 + i * 60000, b: 'Purchase SAR ' + (301 + w * 100 + i * 1.5).toFixed(2) + ' at WAVE' + w + String.fromCharCode(65 + i) + 'Z card ending 4417' });
      await setMsgs(OLD.concat(many, more));
      await resume();
    }
    const al = await ev(() => D.sms.alog.map(e => e.n));
    ok(al.length === 60 && /^WAVE3/.test(al[al.length - 1]) && !al.some(n => /^SHOP/.test(n)), 'the undo list keeps only the newest 60', { n: al.length, last: al[al.length - 1], first: al[0] });
  });

  // ---------- 7. hostile text ----------
  await section('hostile merchant names stay text', async () => {
    await fresh();
    await grant(OLD); await turn('1');
    await setNow('2026-12-03T16:00:00+03:00');
    await setMsgs(OLD.concat([{ a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'Purchase of SAR 19.00 at <img src=x onerror=alert(1)> card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-12-03T11:10:00'), b: 'Purchase SAR 29.00 at <script>alert(2)</script>SHOP card ending 4417' }]));
    await resume();
    const X = await dec();
    ok(X.filter(r => /<img|<script/.test(r.n)).length >= 1, 'a name with markup is added as plain text', X.map(r => r.n));
    await goTab('m'); await goM(11);
    await page.click('[data-sms-al="open"]'); await page.waitForSelector('[data-sms-undo]');
    const bad = await ev(() => ({ img: document.querySelectorAll('img[src="x"]').length, scripts: document.querySelectorAll('#shb script, #app script').length, handler: document.querySelectorAll('[onerror]').length }));
    ok(bad.img === 0 && bad.scripts === 0 && bad.handler === 0, 'no element is created from the name in the month, the card or the list', bad);
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    const bad2 = await ev(() => ({ img: document.querySelectorAll('img[src="x"]').length, handler: document.querySelectorAll('[onerror]').length }));
    ok(bad2.img === 0 && bad2.handler === 0, 'nor after an undo and in the review sheet');
  });

  // ---------- 8. bad saved data ----------
  await section('bad saved data and backups', async () => {
    await fresh();
    await grant(OLD);
    await ev(() => { D.sms.alog = 'x'; D.sms.auto = 'yes'; D.sms.autoFrom = 'x'; save(); });
    await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await page.waitForTimeout(400);
    let a = await ev(() => { const s = smsD(); return { auto: s.auto, from: s.autoFrom, alog: s.alog }; });
    ok(a.auto === 1 && a.from === 0 && Array.isArray(a.alog) && a.alog.length === 0, 'a list that is not a list, a time that is not a number: cleaned on load', a);
    await ev(() => { D.sms.alog = [null, 5, {}, { n: '<img src=x onerror=alert(3)>', k: 'k', y: 2026, m: 11, a: 1, p: { h: 'z', ts: 1, kind: 'out', amt: 1 } }, { n: 'bad', k: 'k', y: 2026, m: 99, a: 1, p: { h: 'q', ts: 1, kind: 'out', amt: 1 } }]; smsD(); });
    a = await ev(() => D.sms.alog.map(e => e.n));
    ok(a.length === 1 && /img/.test(a[0]), 'only the entry with the right shape stays', a);
    await goTab('g', '#smal'); await page.waitForSelector('#smal'); await page.click('#smal'); await page.waitForSelector('#smalx');
    ok(await ev(() => document.querySelectorAll('img[src="x"], [onerror]').length) === 0, 'the list shows its name as text');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(/تغيّرت/.test(await ev(() => (document.getElementById('fxt') || {}).innerText || '')) && (await ev(() => D.sms.alog.length)) === 1, 'undo of an entry whose month entry does not exist is refused');
    await page.click('#smalx'); await page.waitForTimeout(200);

    // a backup carries the list but never the switch
    await fresh();
    await grant(OLD); await turn('1');
    await setNow('2026-12-03T16:00:00+03:00');
    await setMsgs(OLD.concat([{ a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'Purchase of SAR 30.88 on card ending 4417 at CARREFOUR' }]));
    await resume();
    await ev(() => exportData()); await page.waitForTimeout(300);
    const j = await ev(() => window.__export && window.__export[1]);
    const o = JSON.parse(j);
    ok(o.sms && o.sms.auto === 1 && o.sms.alog.length === 1, 'the backup file holds the list (and what the switch was)', o.sms && { auto: o.sms.auto, n: (o.sms.alog || []).length });
    await ev(t => { applyState(JSON.parse(t)); }, j); await page.waitForTimeout(300);
    a = await ev(() => ({ auto: D.sms.auto, from: D.sms.autoFrom, alog: D.sms.alog.length }));
    ok(a.auto === 0 && a.from === undefined && a.alog === 1, 'a restored backup comes back with the switch off and the list intact', a);
    await setNow('2026-12-03T18:00:00+03:00');
    await setMsgs(OLD.concat([{ a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'Purchase of SAR 30.88 on card ending 4417 at CARREFOUR' }, { a: 'AlRajhiBank', d: T('2026-12-03T17:00:00'), b: 'Purchase SAR 55.55 at LATERSHOP card ending 4417' }]));
    const x0 = (await dec()).length;
    await resume();
    ok((await dec()).length === x0, 'after restoring, nothing is added by itself until she turns it on again');
  });

  // ---------- 9. builds without the SMS permission ----------
  await section('no permission: nothing happens', async () => {
    await fresh();
    await ev(() => { smsD().auto = 1; D.sms.autoFrom = 1; save(); });
    await setMsgs(OLD.concat([{ a: 'AlRajhiBank', d: T('2026-12-03T09:30:00'), b: 'Purchase SAR 9.99 at SOMESHOP card ending 4417' }]));
    const x0 = (await dec()).length;
    await resume();
    ok((await dec()).length === x0 && (await ev(() => D.sms.pend.length)) === 0, 'with the permission missing (the plain, friends and iPhone builds) nothing is read and nothing is added even if the setting is on');
    await goTab('g', '#smask'); await page.waitForSelector('#smask');
    ok(!(await ev(() => !!document.getElementById('smauto') || !!document.getElementById('smal'))), 'and no switch is offered');
  });

  ok(!errs.some(e => e.startsWith('network:')), 'the page made no network requests of its own', errs.filter(e => e.startsWith('network:')));
  const allErr = errs.filter(e => !e.startsWith('network:'));
  ok(allErr.length === 0, 'no JavaScript errors in the whole run', allErr);
  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });
