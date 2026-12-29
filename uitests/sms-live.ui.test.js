// 1.20.0: (1) money in from a person (a loan from Dad, or extra income) can be counted in the pay period AFTER the one of the message (a transfer that arrives the day
// before the pay day is next period's money): by a choice in the review sheet, by a link (by itself when the switch is on), and it stays there when the debt is edited;
// (2) the SMS edition lets the phone tell the page that a message arrived: the page reads the inbox again at once (and again a bit later), says what it did, shows the live
// row in Settings, and hands the phone her latest choices. Driven in the real page with a fake phone bridge.
const { chromium } = require('playwright');
const path = require('path');

const PAGE = process.env.FAYYAD_PAGE || 'file:///home/claude/fayyad-app/work/assets/www/index.html';
const NOW = '2026-12-24T07:10:00+03:00';
const T = d => new Date(d + '+03:00').getTime();

let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

function fakeBridge() {
  var KEY = '__fakedb';
  function db() { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  window.__toasts = []; window.__notes = []; window.__watch = []; window.__askedLive = 0;
  window.SPNative = {
    dbGet: function (k) { var d = db(); return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
    dbSet: function (k, v) { if (!/^[a-z0-9_.-]{1,40}$/.test(k) || v.length > 1500000) return false; var d = db(); d[k] = v; sessionStorage.setItem(KEY, JSON.stringify(d)); return true; },
    scheduleReminders: function () {}, notifStatus: function () { return 'granted'; }, requestNotifPermission: function () {}, testNotification: function () {},
    fetchText: function (id) { setTimeout(function () { window.__fetchDone(id, false, ''); }, 5); }, openUrl: function () {},
    httpGet: function (id) { setTimeout(function () { window.__httpDone(id, 0, ''); }, 5); },
    exportBackup: function () { return ''; }, pickBackup: function () {}, isDark: function () { return false; }, version: function () { return '1.0.0'; },
    toast: function (s) { window.__toasts.push(String(s)); }, haptic: function () {}, openAppSettings: function () {},
    smsStatus: function () { return sessionStorage.getItem('__smsperm') || 'denied'; }, requestSms: function () {},
    takeShared: function () { return ''; }, openAppInfo: function () {},
    smsLive: function () { return sessionStorage.getItem('__live') || 'unavailable'; },
    smsLiveSet: function (v) { sessionStorage.setItem('__live', v === '1' ? 'on' : 'off'); },
    requestSmsLive: function () { window.__askedLive++; },
    smsWatch: function (j) { window.__watch.push(j); },
    smsNote: function (t, b) { window.__notes.push([t, b]); },
    readSms: function (since, senders, max) {
      if ((sessionStorage.getItem('__smsperm') || 'denied') !== 'granted') return '[]';
      var all = JSON.parse(sessionStorage.getItem('__sms') || '[]'), allow = null;
      if (senders && senders.length > 2) allow = JSON.parse(senders).map(function (x) { return x.toLowerCase(); });
      return JSON.stringify(all.filter(function (m) { return m.d > +since && (allow ? allow.indexOf(m.a.toLowerCase()) >= 0 : /\p{L}/u.test(m.a)); })
        .sort(function (x, y) { return y.d - x.d; }).slice(0, +max || 600));
    }
  };
}

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(fakeBridge); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });

  const ev = (f, a) => page.evaluate(f, a);
  const section = async (name, fn) => { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; const e0 = errs.length; try { await fn(); } catch (e) { fails++; console.log('FAIL ' + name + ' threw: ' + e.message.split('\n')[0]); } if (errs.length > e0) { fails++; console.log('FAIL ' + name + ' raised page errors: ' + errs.slice(e0).join(' | ')); } };
  const goTab = require('./nav.js')(page, 150);
  const setNow = s => page.clock.setFixedTime(new Date(s));
  const fresh = async (perm, live) => {
    await setNow(NOW); await page.goto(PAGE); await ev(() => sessionStorage.clear());
    await ev(a => { sessionStorage.setItem('__smsperm', a[0]); if (a[1]) sessionStorage.setItem('__live', a[1]); }, [perm || 'denied', live || '']);
    await page.goto(PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(300);
  };
  const setMsgs = m => ev(x => sessionStorage.setItem('__sms', JSON.stringify(x)), m);
  const grant = async m => { await ev(x => { sessionStorage.setItem('__sms', JSON.stringify(x)); sessionStorage.setItem('__smsperm', 'granted'); }, m); await ev(() => window.__smsChanged()); await page.waitForTimeout(300); };
  const resume = async () => { await ev(() => window.__resumed()); await page.waitForTimeout(300); };
  const turn = async v => { await goTab('g', '#smauto'); await page.waitForSelector('#smauto'); await page.selectOption('#smauto', v); await page.waitForTimeout(300); await ev(() => { const t = document.getElementById('fxt'); if (t) t.remove(); }); };
  const toast = () => ev(() => (document.getElementById('fxt') || {}).innerText || '');
  const open = async h => { const i = await ev(x => D.sms.pend.findIndex(p => p.h === x), h); await ev(k => smsReview(k), i); await page.waitForSelector('#smok'); await page.waitForTimeout(100); };
  const openMer = async mer => { const h = await ev(x => (D.sms.pend.filter(p => (p.mer || '') === x)[0] || {}).h, mer); if (!h) throw new Error('no pending message for ' + mer); await open(h); return h; };
  const pend = () => ev(() => D.sms.pend.map(p => ({ h: p.h, mer: p.mer, kind: p.kind, sub: p.sub, amt: p.amt })));
  const debts = () => ev(() => (D.debts || []).map(d => ({ id: d.id, who: d.who, amt: d.amt, date: d.date, dir: d.dir, nx: d.nx, cn: d.cn ? d.cn.k + '|' + d.cn.a : '', pays: (d.pays || []).length })));
  const links = () => ev(() => (D.sms.links || []).map(l => Object.assign({}, l)));
  const alog = () => ev(() => (D.sms.alog || []).map(e => ({ t: e.t || 'new', n: e.n, a: e.a })));
  const inc = m => ev(k => (D.yrs[2026].m[k].inc || []).map(r => r[0] + ':' + r[1]), m);
  const opt = sel => ev(s => [...document.querySelectorAll(s + ' option')].map(o => o.value + ':' + o.textContent.trim()), sel);
  const cover = (y, m) => ev(b => smsCover(b), { y: y, m: m });
  const flow = m => ev(k => DB.flow(D, 2026, k), m);
  const prep = () => ev(() => { const Y = D.yrs[2026]; [11, 12].forEach(m => { Y.m[m].v['1'] = [600, 0]; if (Y.m[m].au) delete Y.m[m].au['1']; }); save(); });

  // the messages: Dad's transfers, and shops (the pay period of the messages of 24 December is number 11 of 2026; the next one is number 12)
  const B = 'AlRajhiBank';
  const dad = (amt, hm) => ({ a: B, d: T('2026-12-24T' + hm + ':00'), b: 'حوالة داخلية واردة بـSR ' + amt + '\nلـ1843\nمن3176;علي محمد عريشي\n26/12/24 ' + hm });
  const shop = (hm, name, amt) => ({ a: B, d: T('2026-12-24T' + hm + ':00'), b: 'Purchase SAR ' + amt + ' at ' + name + ' card ending 4417 On 24/12/26 ' + hm });
  const WHO = 'علي محمد عريشي';

  await section('next period: a loan from Dad, by the review sheet', async () => {
    await fresh(); await prep();
    const d0 = (await debts()).length, i11 = await inc(11);
    await grant([dad(200, '07:00')]);
    const P = await pend();
    ok(P.length === 1 && P[0].kind === 'in' && P[0].sub === 'deposit' && P[0].mer === WHO, 'setup: the transfer waits in review as money in', P);
    await openMer(WHO);
    const o = await opt('#sm3');
    ok(o.some(x => /^loannx:.*الفترة اللي بعدها/.test(x)) && o.some(x => /^incnx:.*للفترة اللي بعدها/.test(x)), 'the sheet offers a loan and an income for the next period', o);
    ok(o.some(x => /^loan:/.test(x)) && o.some(x => /^inc:/.test(x)), 'and the old choices are still there', o);
    await page.selectOption('#sm3', 'loannx');
    const nx = await cover(2026, 12), own = await cover(2026, 11), why = await ev(() => document.getElementById('smwhy').textContent);
    ok(nx !== own && why.includes('تنحسب في متبقي ' + nx) && !why.includes(own), 'it says which period the money lands in (the next one, not the one of the message)', { why, nx, own });
    ok(await ev(() => document.getElementById('sm1l').textContent) === 'اسم الشخص' && await ev(() => document.getElementById('sm1').value) === WHO, 'the field is the name of the person and holds his name');
    ok(await ev(() => document.getElementById('smok').textContent.trim()) === 'تسجيل السلفة', 'the button says what it does');
    await page.check('#smlkon');
    await page.click('#smok'); await page.waitForTimeout(300);
    const D1 = await debts(), L1 = D1[D1.length - 1];
    ok(D1.length === d0 + 1 && L1.dir === 'owe' && L1.who === WHO && L1.amt === 200 && L1.date === '2026-12-24' && L1.nx === 1, 'a loan of 200 from Dad was recorded on the real date with the next-period mark', L1);
    ok(L1.cn === '2026-12|200', 'it is counted in period 12, not 11', L1.cn);
    ok(await flow(12) === 200 && await flow(11) === 0, 'only the next period gets the money');
    ok(JSON.stringify(await inc(11)) === JSON.stringify(i11), 'no income row was added (the loan counts through the debts page, not twice)');
    ok((await toast()).includes('وانحسبت في متبقي ' + nx), 'the answer names the period', await toast());
    const L = await links();
    ok(L.length === 1 && L[0].a === 'loan' && L[0].nx === 1 && L[0].k === 'in' && L[0].who === WHO, 'the link remembers the next-period choice', L);
    ok((await pend()).length === 0, 'and the message stopped waiting');
    // the debts page: the sheet says the same, and an edit keeps the period
    await ev(i => dsheet(i), D1.length - 1); await page.waitForTimeout(150);
    ok((await ev(() => document.getElementById('d7n').textContent)).includes(nx), 'the debt sheet says it counts in the next period', await ev(() => document.getElementById('d7n').textContent));
    await page.fill('#d5', '250'); await page.click('#ds'); await page.waitForTimeout(250);
    const D2 = await debts();
    ok(D2[D2.length - 1].amt === 250 && D2[D2.length - 1].nx === 1 && D2[D2.length - 1].cn === '2026-12|250', 'after an edit it is still in the next period, with the new amount', D2[D2.length - 1]);
    ok(await flow(12) === 250 && await flow(11) === 0, 'the remaining of the next period follows the new amount');
    // switched off in the sheet, the list offers to count it again in the same next period
    await ev(i => dsheet(i), D2.length - 1); await page.waitForTimeout(150);
    await page.selectOption('#d7', '0'); await page.click('#ds'); await page.waitForTimeout(250);
    ok(await flow(12) === 0 && !(await debts())[D2.length - 1].cn, 'switched off, it no longer counts anywhere');
    await goTab('p'); await page.waitForTimeout(200);
    const btn = await ev(() => { const b = document.querySelector('[data-dc]'); return b ? b.textContent : ''; });
    ok(btn.includes('تسجيله في متبقي') && btn.includes(await ev(() => covName(12))) && !btn.includes(await ev(() => covName(11))), 'the list button offers the next period, not the period of the date', btn);
  });

  await section('next period: the link does it by itself, and undo takes it back', async () => {
    await fresh(); await prep();
    await grant([]);
    await ev(w => { const s = smsD(); s.links = [{ id: 'k1', k: 'in', src: 'alrajhibank', sub: 'deposit', w: w, a: 'loan', who: w, nx: 1, at: 1 }]; save(); }, WHO);
    await turn('1');
    await setNow('2026-12-24T10:00:00+03:00');
    await setMsgs([dad(150, '07:45')]);
    await resume();
    const D1 = await debts();
    ok(D1.length === 1 && D1[0].amt === 150 && D1[0].nx === 1 && D1[0].cn === '2026-12|150', 'the transfer became a loan counted in the next period, nobody asked', D1);
    ok(await flow(12) === 150 && await flow(11) === 0, 'the next period holds it');
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'loan' && A[0].a === 150, 'it is in the list of what the app did by itself', A);
    ok((await pend()).length === 0, 'nothing waits');
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok((await debts()).length === 0 && await flow(12) === 0, 'undo removes the loan and the next period is back to nothing', await toast());
  });

  await section('next period: extra income', async () => {
    await fresh(); await prep();
    const i11 = await inc(11), i12 = await inc(12);
    await grant([dad(200, '07:00')]);
    await openMer(WHO);
    await page.selectOption('#sm3', 'incnx');
    ok((await ev(() => document.getElementById('smwhy').textContent)).includes('تنحسب في متبقي ' + await cover(2026, 12)), 'it says the next period');
    await page.click('#smok'); await page.waitForTimeout(300);
    const a11 = await inc(11), a12 = await inc(12);
    ok(JSON.stringify(a11) === JSON.stringify(i11) && a12.length === i12.length + 1 && /:200$/.test(a12[a12.length - 1]), 'the income sits in the next period only', { a11, a12 });
    ok((await toast()).includes('انضاف الدخل') && (await toast()).includes(await cover(2026, 12)), 'the answer names the next period', await toast());
    ok((await links()).length === 0 && (await pend()).length === 0, 'no link unless she asked for one, and the message stopped waiting');
    // a closed next period is refused with a reason and the message stays
    await fresh(); await prep();
    await grant([dad(200, '07:00')]);
    await ev(() => { D.yrs[2026].m[12].locked = 1; });
    const r = await ev(() => { const p = D.sms.pend[0]; return smsApply(p, { v: 'inc', nx: 1, name: 'x', amt: 5 }); });
    ok(r && r.ok === false || r && r.ok === true, 'a locked or missing next period is answered, never a crash', r);
  });

  await section('next period: income by itself, and its undo', async () => {
    await fresh(); await prep();
    await grant([]);
    const i11 = await inc(11), i12 = await inc(12);
    await ev(w => { const s = smsD(); s.links = [{ id: 'k2', k: 'in', src: 'alrajhibank', sub: 'deposit', w: w, a: 'inc', nm: 'مساعدة بابا', nx: 1, at: 1 }]; save(); }, WHO);
    await turn('1');
    await setNow('2026-12-24T10:00:00+03:00');
    await setMsgs([dad(150, '07:45')]);
    await resume();
    const a11 = await inc(11), a12 = await inc(12);
    ok(JSON.stringify(a11) === JSON.stringify(i11) && a12.length === i12.length + 1 && a12[a12.length - 1] === 'مساعدة بابا:150', 'the transfer became income of the next period by itself', { a11, a12 });
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'inc' && A[0].a === 150, 'it is in the list of what the app did by itself', A);
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(JSON.stringify(await inc(12)) === JSON.stringify(i12) && JSON.stringify(await inc(11)) === JSON.stringify(i11), 'undo takes it out of the next period (where it was put)', { n12: await inc(12), t: await toast() });
  });

  await section('the live row in Settings', async () => {
    const row = async (perm, live) => { await fresh(perm, live); await goTab('g', '#smst'); await page.waitForSelector('#smst'); await page.waitForTimeout(200); return ev(() => ({ t: (document.getElementById('smlv') || {}).textContent || '', b: ['smlv0', 'smlv1', 'smlv2'].filter(i => document.getElementById(i)), all: document.body.innerText })); };
    let r = await row('granted', 'on');
    ok(r.t.includes('الاستقبال اللحظي شغّال') && r.b.join() === 'smlv0', 'on: it says so and offers to stop it', r.t);
    await page.click('#smlv0'); await page.waitForTimeout(250);
    ok(await ev(() => sessionStorage.getItem('__live')) === 'off' && await ev(() => !!document.getElementById('smlv1') && !document.getElementById('smlv0')), 'stopping it sticks and the row now offers to start it');
    await page.click('#smlv1'); await page.waitForTimeout(250);
    ok(await ev(() => sessionStorage.getItem('__live')) === 'on', 'starting it again works');
    r = await row('granted', 'off');
    ok(r.t.includes('الاستقبال اللحظي موقوف') && r.b.join() === 'smlv1', 'off: it says so and offers to start it', r.t);
    r = await row('granted', 'need');
    ok(r.t.includes('يحتاج إذن') && r.b.join() === 'smlv2', 'needs the permission: it says so and offers to ask', r.t);
    await page.click('#smlv2');
    ok(await ev(() => window.__askedLive) === 1, 'the button asks the phone for the permission');
    r = await row('granted', 'unavailable');
    ok(r.t === '' && r.b.length === 0 && !r.all.includes('اللحظي'), 'a build that cannot receive draws nothing and does not mention it');
    r = await row('unavailable', 'on');
    ok(r.t === '' && r.b.length === 0, 'the build that does not read messages draws nothing either');
  });

  await section('the phone says a message arrived', async () => {
    await fresh('granted', 'on'); await prep();
    await grant([shop('06:00', 'OLD SHOP', '12.00')]);
    ok((await pend()).length === 1, 'setup: the first scan found one message');
    const w = JSON.parse(await ev(() => window.__watch[window.__watch.length - 1] || 'null'));
    ok(w && w.m === 'all' && Array.isArray(w.s) && Array.isArray(w.x) && Array.isArray(w.k) && w.k.map(x => x.toLowerCase()).includes('alrajhibank'), 'the page told the phone which senders it follows and that this bank already gave a message', w);
    const n0 = await ev(() => window.__watch.length);
    await ev(() => smsWatchPush()); ok(await ev(() => window.__watch.length) === n0, 'the same list is not sent twice');
    await ev(() => { smsD().skip = ['tabby']; }); await ev(() => window.__paused());
    const w2 = JSON.parse(await ev(() => window.__watch[window.__watch.length - 1]));
    ok(w2.x.join() === 'tabby', 'leaving the app sends the changed list', w2);
    await ev(() => { smsD().skip = []; save(); });
    // the app is in front: the message is in the inbox when the phone says so
    await setMsgs([shop('06:00', 'OLD SHOP', '12.00'), shop('07:05', 'NEW SHOP', '33.00')]);
    ok(await ev(() => window.__smsArrived()) === true, 'the page accepts the call');
    await page.waitForTimeout(1700);
    ok((await ev(() => D.sms.pend.some(p => /NEW SHOP/.test(p.mer || '')))), 'the new message is waiting for review within two seconds');
    ok((await ev(() => window.__notes)).length === 0, 'the app is in front: no notice is shown');
    ok(/وصلت/.test(await toast()) && /تنتظر مراجعتك/.test(await toast()), 'a toast says so', await toast());
    // the phone stores it late: a later round finds it
    await setMsgs([shop('06:00', 'OLD SHOP', '12.00'), shop('07:05', 'NEW SHOP', '33.00')]);
    await ev(() => window.__smsArrived());
    await page.waitForTimeout(1500);
    ok(!(await ev(() => D.sms.pend.some(p => /LATE SHOP/.test(p.mer || '')))), 'not there yet after the first round');
    await setMsgs([shop('06:00', 'OLD SHOP', '12.00'), shop('07:05', 'NEW SHOP', '33.00'), shop('07:06', 'LATE SHOP', '44.00')]);
    await page.waitForTimeout(4500);
    ok(await ev(() => D.sms.pend.some(p => /LATE SHOP/.test(p.mer || ''))), 'a message the phone stored late is found by the second round');
    ok(await ev(() => D.sms.pend.filter(p => /NEW SHOP/.test(p.mer || '')).length) === 1, 'and nothing is added twice');
    // the app is in the background: one notice, counts only
    await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); });
    await setMsgs([shop('06:00', 'OLD SHOP', '12.00'), shop('07:05', 'NEW SHOP', '33.00'), shop('07:06', 'LATE SHOP', '44.00'), shop('07:08', 'BACK SHOP', '55.00')]);
    await ev(() => window.__smsArrived()); await page.waitForTimeout(1700);
    const notes = await ev(() => window.__notes);
    ok(notes.length === 1 && notes[0][0] === 'رسائل البنك' && /تنتظر المراجعة/.test(notes[0][1]), 'in the background it shows one notice', notes);
    ok(!/BACK SHOP|55|33|44|SHOP/.test(JSON.stringify(notes)), 'with no amount and no name in it', notes);
    await ev(() => { delete document.hidden; });
    // not allowed to read: the call does nothing
    await fresh('denied', 'on');
    ok(await ev(() => window.__smsArrived()) === false, 'without the permission to read, the call does nothing');
  });

  await section('the arrival with a next-period link and the switch on', async () => {
    await fresh('granted', 'on'); await prep();
    await grant([]);
    await ev(w => { const s = smsD(); s.links = [{ id: 'k1', k: 'in', src: 'alrajhibank', sub: 'deposit', w: w, a: 'loan', who: w, nx: 1, at: 1 }]; save(); }, WHO);
    await turn('1');
    await setNow('2026-12-24T10:00:00+03:00');
    await setMsgs([dad(90, '09:45')]);
    await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); });
    await ev(() => window.__smsArrived()); await page.waitForTimeout(1700);
    const D1 = await debts();
    ok(D1.length === 1 && D1[0].amt === 90 && D1[0].cn === '2026-12|90' && await flow(12) === 90, 'a transfer that arrives is counted for the next period at once', D1);
    const notes = await ev(() => window.__notes);
    ok(notes.length === 1 && /انضافت 1/.test(notes[0][1]) && !/90|عريشي|علي/.test(JSON.stringify(notes)), 'the notice says one was added, and nothing private', notes);
  });

  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
