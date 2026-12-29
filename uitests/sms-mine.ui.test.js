// Her list of OTHER accounts («حساباتي الثانية», assets/www/sms.js 1.17.1), driven in the real page with a fake phone bridge.
// What it proves: the list lives in Settings only where messages are read; a transfer or deposit whose OTHER side is on her list is ignored by itself, with the switch off or on,
// and is written to the list she can undo from; messages that waited before she wrote the list are swept at once; the account a message is about never hides anything;
// undo puts the message back as the plain transfer it was and nothing takes it again; what she may write is checked; nothing is ever written into her months;
// pasted text is never ignored behind her back; hostile text and damaged saved data cannot hurt the page.
// The names and numbers are made up.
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
  const yrs = () => ev(() => JSON.stringify(D.yrs));
  const toast = () => ev(() => (document.getElementById('fxt') || {}).innerText || '');
  // what waits in review: "kind/sub/amount", sorted (the same shape of message has the same key)
  const keys = () => ev(() => D.sms.pend.map(p => p.kind + '/' + p.sub + '/' + p.amt).sort());
  const alog = () => ev(() => (D.sms.alog || []).map(e => ({ t: e.t, n: e.n, k: e.p.kind, mine: e.p.mine || null, amt: e.p.amt })));
  const mine = () => ev(() => (D.sms && D.sms.mine) || null);
  const settings = async () => { if (!(await ev(() => !!document.getElementById('smmi')))) await goTab('g', '#smmi'); await page.waitForSelector('#smmi'); };
  const addMine = async v => { await settings(); await page.fill('#smmi', v); await page.click('#smmia'); await page.waitForTimeout(300); };
  const note = () => ev(() => (document.getElementById('smmin') || {}).textContent || '');

  const K = (kind, sub, amt) => kind + '/' + sub + '/' + amt;
  const M = {
    salary: { a: 'AlRajhiBank', d: T('2026-12-01T08:00:00'), b: 'Salary credited SAR 7,650.00 to account 1843 from ACME CO' },
    outMe: { a: 'AlRajhiBank', d: T('2026-12-02T09:00:00'), b: 'حوالة صادرة\nمن:1843\nمبلغ:SR 4000\nإلى:0893;نورة الحربي' },
    inMe: { a: 'STCBank', d: T('2026-12-02T09:01:00'), b: 'حوالة داخلية واردة بـSR 4000\nلـ0893\nمن1843;نورة الحربي' },
    outDad: { a: 'AlRajhiBank', d: T('2026-12-02T11:00:00'), b: 'حوالة صادرة\nمن:1843\nمبلغ:SR 1500\nإلى:5555;علي الحربي' },
    inDad: { a: 'AlRajhiBank', d: T('2026-12-02T12:00:00'), b: 'حوالة داخلية واردة بـSR 500\nلـ1843\nمن2342;علي الحربي' },
    inFirst: { a: 'AlRajhiBank', d: T('2026-12-02T13:00:00'), b: 'حوالة داخلية واردة بـSR 300\nلـ1843\nمن7777;نورة العتيبي' },
    buy: { a: 'AlRajhiBank', d: T('2026-12-02T14:00:00'), b: 'Purchase SAR 17.10 at KAFE card ending 4417' }
  };
  const ALL = [M.salary, M.outMe, M.inMe, M.outDad, M.inDad, M.inFirst, M.buy];
  const KEYS_ALL = [K('in', 'salary', 7650), K('out', 'transfer', 4000), K('in', 'deposit', 4000), K('out', 'transfer', 1500), K('in', 'deposit', 500), K('in', 'deposit', 300), K('out', 'purchase', 17.1)].sort();
  const without = (...ks) => KEYS_ALL.filter(k => !ks.includes(k));

  // ---------- 1. where the list is ----------
  await section('the list is in Settings, where messages are read', async () => {
    await fresh();
    await goTab('g', '#smask'); await page.waitForSelector('#smask');
    ok(!(await ev(() => !!document.getElementById('smmi') || !!document.getElementById('smmia'))), 'without the SMS permission the list is not offered');
    await grant(ALL);
    ok((await keys()).join() === KEYS_ALL.join(), 'the seven messages wait in review before any list exists', await keys());
    ok(await ev(() => D.sms.mine === undefined && !D.sms.auto), 'a fresh install has no list at all and the switch is off');
    await goTab('g', '#smmi'); await page.waitForSelector('#smmi');
    const b = await ev(() => ({ label: (document.querySelector('label[for="smmi"]') || {}).textContent || '', add: (document.getElementById('smmia') || {}).textContent, rows: document.querySelectorAll('#smmil').length, ph: document.getElementById('smmi').placeholder, max: document.getElementById('smmi').maxLength }));
    ok(/حساباتي الثانية/.test(b.label) && b.add === 'إضافة' && b.rows === 0 && b.max === 40 && /آخر أرقام/.test(b.ph), 'an empty list shows the heading, the box and «إضافة»', b);
    const t = await text();
    ok(/اسمين على الأقل/.test(t) && /4 أرقام أو أكثر/.test(t) && /اللي أضفته بنفسي/.test(t), 'the text says what to write (two words, or 4 digits or more) and where undo is');
    ok(await ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'the settings page still fits the screen');
    await ev(() => { const t = document.getElementById('fxt'); if (t) t.remove(); document.getElementById('smmi').scrollIntoView({ block: 'center' }); });
    await shot('sms-mine-1-settings');
  });

  // ---------- 2. her other account, by its digits ----------
  await section('digits: the transfer to her other account is ignored, the switch stays off', async () => {
    await fresh();
    await grant(ALL);
    const y0 = await yrs();
    await addMine('0893');
    ok(JSON.stringify(await mine()) === '["0893"]', 'the list holds the digits', await mine());
    ok(JSON.stringify(await keys()) === JSON.stringify(without(K('out', 'transfer', 4000))), 'the transfer out to 0893 left the review list; the six others still wait', await keys());
    const a = await alog();
    ok(a.length === 1 && a[0].t === 'skip' && a[0].k === 'own' && a[0].n === 'تحويل بين حساباتك' && JSON.stringify(a[0].mine) === '["out","transfer"]' && a[0].amt === 4000, 'it is in the list she can undo from, as a move between her accounts that remembers what it was', a);
    ok(await ev(() => !D.sms.auto), 'the switch for clear purchases is still off: the list works on its own');
    ok((await yrs()) === y0, 'nothing was written into any month');
    const tt = await toast();
    ok(/تمت الإضافة/.test(tt) && /تم تجاهل 1 رسالة/.test(tt), 'a toast says it was added and that one waiting message was ignored', tt);
    const shown = await ev(() => ({ rows: [...document.querySelectorAll('#smmil .ln b')].map(e => e.textContent.trim()), del: document.querySelectorAll('[data-smmd]').length, btn: (document.getElementById('smal') || {}).innerText || '' }));
    ok(shown.rows.length === 1 && shown.rows[0] === '0893' && shown.del === 1 && /\(1\)/.test(shown.btn), 'the list shows it with a delete button, and «اللي أضفته بنفسي» now counts one', shown);
    await ev(() => { const t = document.getElementById('fxt'); if (t) t.remove(); document.getElementById('smmi').scrollIntoView({ block: 'center' }); });
    await shot('sms-mine-2-list');
    await goTab('m'); await goM(11);
    ok(/تجاهلت 1 رسالة/.test(await text()), 'the month page tells her one message was ignored');

    // a message that arrives later is ignored the moment it is read
    await setNow('2026-12-03T16:00:00+03:00');
    const later = { a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'حوالة صادرة\nمن:1843\nمبلغ:SR 150\nإلى:0893;نورة الحربي' };
    const buy2 = { a: 'AlRajhiBank', d: T('2026-12-03T11:30:00'), b: 'Purchase SAR 9.50 at TEAHOUSE card ending 4417' };
    await setMsgs(ALL.concat([later, buy2])); await resume();
    const k2 = await keys();
    ok(!k2.includes(K('out', 'transfer', 150)) && k2.includes(K('out', 'purchase', 9.5)), 'a later transfer to the same account is ignored, a later purchase waits', k2);
    ok((await alog()).length === 2 && (await yrs()) === y0, 'it is a second line in the undo list and the months are still untouched');
    ok(await ev(() => D.sms.pend.every(p => p.kind !== 'own')), 'no half-read message is left behind in review');
  });

  // ---------- 3. her name catches both sides ----------
  await section('a name: both sides of her own transfer, nobody else', async () => {
    await fresh();
    await grant(ALL);
    await addMine('نورة الحربي');
    const k = await keys();
    ok(JSON.stringify(k) === JSON.stringify(without(K('out', 'transfer', 4000), K('in', 'deposit', 4000))), 'her name took the transfer out AND the deposit in; her father, a person with only her first name, the salary and the purchase still wait', k);
    const a = await alog();
    ok(a.length === 2 && a.every(e => e.t === 'skip' && e.k === 'own') && JSON.stringify(a.map(e => e.mine).sort()) === JSON.stringify([['in', 'deposit'], ['out', 'transfer']]), 'two lines in the undo list, each remembering what it was', a);
    ok(/تم تجاهل 2 رسائل/.test(await toast()), 'the toast says two messages (the plural word)', await toast());
    await addMine('0893');
    ok((await alog()).length === 2 && JSON.stringify(await mine()) === JSON.stringify(['نورة الحربي', '0893']), 'adding the digits as well finds nothing more to ignore and keeps both entries');
    ok(/اللي أضفته بنفسي \(2\)/.test(await text()), 'and the button counts two');
  });

  // ---------- 4. the account a message is about ----------
  await section('her main account never hides anything', async () => {
    await fresh();
    await grant(ALL);
    await addMine('1843');
    const k = await keys();
    ok(JSON.stringify(k) === JSON.stringify(without(K('in', 'deposit', 4000))), 'only the deposit that CAME FROM account 1843 into her other account is ignored; the transfer out of 1843, her father, the salary into 1843 and the purchase all wait', k);
    const a = await alog();
    ok(a.length === 1 && JSON.stringify(a[0].mine) === '["in","deposit"]', 'that one is written to the undo list', a);
  });

  // ---------- 5. with the switch on ----------
  await section('with the switch on both work, once each', async () => {
    await fresh();
    await grant([M.salary]);
    await turn('1');
    await setNow('2026-12-03T16:00:00+03:00');
    await addMine('نورة الحربي');
    const x0 = (await dec()).length;
    const newMe = { a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'حوالة صادرة\nمن:1843\nمبلغ:SR 4000\nإلى:0893;نورة الحربي' };
    const newBuy = { a: 'AlRajhiBank', d: T('2026-12-03T12:00:00'), b: 'Purchase SAR 41.25 at HALA MARKET card ending 4417' };
    const newDad = { a: 'AlRajhiBank', d: T('2026-12-03T12:30:00'), b: 'حوالة صادرة\nمن:1843\nمبلغ:SR 1500\nإلى:5555;علي الحربي' };
    await setMsgs([M.salary, newMe, newBuy, newDad]); await resume();
    const X = await dec(), added = X.slice(x0);
    ok(added.length === 1 && added[0].n === 'HALA MARKET' && added[0].a === 41.25, 'the plain purchase is added by itself as before; the transfer to her own account is not a line in the month', added);
    const a = await alog();
    ok(a.length === 2 && a[0].t === 'skip' && a[0].k === 'own' && a[1].t === 'new', 'the undo list has one line for the ignored transfer and one for the purchase, not two for the same message', a);
    ok((await keys()).join() === [K('in', 'salary', 7650), K('out', 'transfer', 1500)].sort().join(), 'the salary and the transfer to her father still wait', await keys());
    ok(await ev(() => SMSLAST.ign === 1 && SMSLAST.auto === 1), 'the scan counts one ignored and one added', await ev(() => SMSLAST));
    await goTab('m'); await goM(11);
    ok(/تجاهلت 1 رسالة/.test(await text()) && /أضفت 1/.test(await text()), 'the month page says both things');
  });

  // ---------- 6. undo ----------
  await section('undo puts the plain transfer back and nothing takes it again', async () => {
    await fresh();
    await grant(ALL);
    await addMine('نورة الحربي');
    const y0 = await yrs();
    await goTab('g', '#smal'); await page.waitForSelector('#smal'); await page.click('#smal'); await page.waitForSelector('[data-sms-undo]');
    const sheet = await ev(() => document.getElementById('shb').innerText);
    ok(/تحويل بين حساباتك/.test(sheet) && /تجاهلتها/.test(sheet) && (await ev(() => document.querySelectorAll('[data-sms-undo]').length)) === 2, 'the list shows both lines as ignored moves between her accounts', sheet);
    await ev(() => { const t = document.getElementById('fxt'); if (t) t.remove(); });
    await shot('sms-mine-3-undo-list');
    await page.click('[data-sms-undo="1"]'); await page.waitForTimeout(300);
    ok(/رجّعتها/.test(await toast()), 'a toast confirms');
    const back = await ev(() => D.sms.pend.filter(p => p.kind === 'in' && p.amt === 4000)[0]);
    ok(back && back.sub === 'deposit' && back.mine === undefined && back.noauto === 1 && back.chk === 1, 'the deposit is back in review as the plain deposit it was, marked so nothing takes it again', back);
    ok((await alog()).length === 1 && (await yrs()) === y0, 'it left the undo list and no month changed');
    await resume(); await resume();
    ok((await ev(() => D.sms.pend.filter(p => p.kind === 'in' && p.amt === 4000).length)) === 1 && (await alog()).length === 1, 'scanning again does not ignore it again or duplicate it');
    await page.click('#smalx'); await page.waitForTimeout(200);   // undo leaves the list open: close it to go on
    await addMine('0893');
    ok((await ev(() => D.sms.pend.filter(p => p.kind === 'in' && p.amt === 4000 && p.noauto === 1).length)) === 1, 'adding another account does not take it either: what she took back stays hers to decide');
    // she can handle it herself from review
    const i = await ev(() => D.sms.pend.findIndex(p => p.kind === 'in' && p.amt === 4000));
    await ev(k => smsReview(k), i); await page.waitForTimeout(300);
    const rv = await ev(() => document.getElementById('shb').innerText);
    ok(!/بين حساباتك/.test(rv) && /4,?000/.test(rv), 'the review sheet shows it as an ordinary deposit of 4,000', rv.slice(0, 200));
    await ev(() => closeSh());
  });

  // ---------- 7. removing an account ----------
  await section('removing an account', async () => {
    await fresh();
    await grant([M.salary]);
    await addMine('0893'); await addMine('نورة الحربي'); await addMine('1234');
    ok(JSON.stringify(await mine()) === '["0893","نورة الحربي","1234"]', 'three entries');
    await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await page.waitForTimeout(300);
    ok(JSON.stringify(await ev(() => { smsD(); return D.sms.mine; })) === '["0893","نورة الحربي","1234"]', 'the additions are saved: after a reload the list is the same');
    await goTab('g', '[data-smmd="1"]'); await page.waitForSelector('[data-smmd="1"]');
    await page.click('[data-smmd="1"]'); await page.waitForTimeout(300);
    ok(JSON.stringify(await mine()) === '["0893","1234"]' && /تم حذف «نورة الحربي»/.test(await toast()), 'the one chosen is gone (not the first one) and a toast says which', { m: await mine(), t: await toast() });
    const rows1 = await ev(() => [...document.querySelectorAll('#smmil .ln b')].map(e => e.textContent.trim()));
    ok(JSON.stringify(rows1) === '["0893","1234"]', 'the list on the page is drawn again without it', rows1);
    await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await page.waitForTimeout(300);
    ok(JSON.stringify(await ev(() => { smsD(); return D.sms.mine; })) === '["0893","1234"]', 'the removal is saved: after a reload the list is the same');
    await goTab('g', '[data-smmd="0"]'); await page.waitForSelector('[data-smmd="0"]');
    await page.click('[data-smmd="0"]'); await page.waitForTimeout(300);
    ok(JSON.stringify(await mine()) === '["1234"]' && /تم حذف «0893»/.test(await toast()), 'the first is gone and a toast says which', { m: await mine(), t: await toast() });
    await setNow('2026-12-03T16:00:00+03:00');
    const later = { a: 'AlRajhiBank', d: T('2026-12-03T11:00:00'), b: 'Transfer SAR 70.00 To: 0893' };
    await setMsgs([M.salary, later]); await resume();
    ok((await keys()).includes(K('out', 'transfer', 70)), 'a transfer to the removed account waits in review from now on', await keys());
    await goTab('g', '[data-smmd="0"]'); await page.waitForSelector('[data-smmd="0"]');
    // a delete button that no longer matches an entry (a tap on a stale button) does nothing and says nothing
    await ev(() => { window.__stale = document.querySelector('[data-smmd="0"]'); D.sms.mine = []; const t = document.getElementById('fxt'); if (t) t.remove(); window.__stale.click(); });
    await page.waitForTimeout(300);
    ok(!/تم حذف/.test(await toast()) && !/undefined/.test(await text()), 'a stale delete button does nothing and says nothing', await toast());
    await goTab('g', '#smmi'); await page.waitForSelector('#smmi');
    ok((await mine()) === null || (await mine()).length === 0, 'the list is empty');
    ok(await ev(() => !document.getElementById('smmil') && !!document.getElementById('smmi')), 'and the box is still there to add again');
  });

  // ---------- 8. what she may write ----------
  await section('what she may write', async () => {
    await fresh();
    await grant([M.salary]);
    // the box stops typing at 40 letters (maxlength), so a longer text can only come from outside: it is set on the box directly
    const refuse = async (v, re, why, direct) => {
      await settings();
      if (direct) await ev(x => { document.getElementById('smmi').value = x; }, v); else await page.fill('#smmi', v);
      await page.click('#smmia'); await page.waitForTimeout(150);
      const n = await note();
      ok(re.test(n) && (await mine()) === null, 'refused: ' + why, { n, m: await mine() });
    };
    await refuse('', /فاضية/, 'nothing');
    await refuse('   ', /فاضية/, 'only spaces');
    await refuse('123', /4 على الأقل/, '3 digits');
    await refuse('نورة', /اسمين على الأقل/, 'one word');
    await refuse('Noura', /اسمين على الأقل/, 'one Latin word');
    await refuse('نورة ع', /حرفين/, 'a word of one letter');
    await refuse('x'.repeat(41), /طويل/, 'more than 40 letters', true);
    await refuse('12345678901234567890123456', /كثيرة/, 'more than 24 digits');
    ok(await ev(() => document.getElementById('smmi').maxLength === 40), 'and typing in the box stops at 40 letters');
    ok(await ev(() => D.sms.mine === undefined), 'a refusal saves nothing: there is still no list');
    await addMine('٠٨٩٣');
    ok(JSON.stringify(await mine()) === '["0893"]', 'Arabic-Indic digits are written as digits', await mine());
    await settings(); await page.fill('#smmi', '0893'); await page.click('#smmia'); await page.waitForTimeout(150);
    ok(/مسجّل من قبل/.test(await note()) && (await mine()).length === 1, 'the same digits again: refused as already there');
    await addMine('نورة   الحربي');
    ok(JSON.stringify(await mine()) === '["0893","نورة الحربي"]', 'spaces inside a name are collapsed');
    await settings(); await page.fill('#smmi', 'الحربي نورة'); await page.click('#smmia'); await page.waitForTimeout(150);
    ok(/مسجّل من قبل/.test(await note()) && (await mine()).length === 2, 'the same words in another order are the same entry: refused as already there');
    await ev(() => { D.sms.mine = D.sms.mine.slice(0, 2); save(); render(); });
    await settings(); await page.fill('#smmi', 'NOURA ALHARBI'); await page.press('#smmi', 'Enter'); await page.waitForTimeout(300);
    ok((await mine()).includes('NOURA ALHARBI'), 'the Enter key adds');
    await ev(() => { D.sms.mine = Array.from({ length: 20 }, (_, i) => String(2000 + i)); save(); render(); });
    await settings(); await page.fill('#smmi', '3000'); await page.click('#smmia'); await page.waitForTimeout(150);
    ok(/20/.test(await note()) && (await mine()).length === 20 && !(await mine()).includes('3000'), 'the 21st is refused with the limit named', { n: await note() });
    await page.click('[data-smmd="0"]'); await page.waitForTimeout(300);
    await addMine('3000');
    ok((await mine()).length === 20 && (await mine()).includes('3000'), 'after one is removed there is room again');
    ok(await ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'twenty lines still fit the screen');
  });

  // ---------- 9. pasted text ----------
  await section('pasted text is never ignored behind her back', async () => {
    await fresh();
    await grant([M.salary]);
    await addMine('0893');
    await ev(t => { smsIngest([{ a: '', b: t, d: 0 }], true); save(); }, M.outMe.b);
    const p = await ev(() => D.sms.pend.filter(q => !q.src)[0]);
    ok(p && p.kind === 'own' && JSON.stringify(p.mine) === '["out","transfer"]', 'a pasted transfer to her account is read as a move between her accounts and waits in review', p);
    ok((await alog()).length === 0, 'it is not written to the undo list: she decides what happens to pasted text');
    await ev(() => { smsMineSweep(); save(); });
    ok(await ev(() => D.sms.pend.some(q => !q.src)), 'the sweep leaves it alone');
    await ev(() => { document.getElementById('smmi'); });
    await ev(i => smsReview(i), await ev(() => D.sms.pend.findIndex(q => !q.src))); await page.waitForTimeout(300);
    ok(/بين حساباتك/.test(await ev(() => document.getElementById('shb').innerText)), 'the review sheet names it as a move between her accounts');
    await ev(() => closeSh());
  });

  // ---------- 10. a closed month ----------
  await section('a closed month does not stop it', async () => {
    await fresh();
    await grant(ALL);
    await ev(() => { window.__fxLocked = window.fxLocked; window.fxLocked = () => true; });
    const y0 = await yrs();
    await addMine('0893');
    ok(!(await keys()).includes(K('out', 'transfer', 4000)) && (await alog()).length === 1, 'ignoring needs no open month');
    await goTab('g', '#smal'); await page.waitForSelector('#smal'); await page.click('#smal'); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok((await keys()).includes(K('out', 'transfer', 4000)) && (await alog()).length === 0 && /رجّعتها/.test(await toast()), 'and undo needs none either');
    await ev(() => { window.fxLocked = window.__fxLocked; });
    ok((await yrs()) === y0, 'no month changed');
  });

  // ---------- 10b. a message of a year the app does not have ----------
  await section('a message of a year the app does not have waits', async () => {
    await fresh();
    await grant([M.salary]);
    await ev(() => {
      D.sms.pend.push({ h: 'old1', src: 'AlRajhiBank', raw: 'حوالة صادرة\nمن:1843\nمبلغ:SR 5\nإلى:0893', kind: 'out', sub: 'transfer', amt: 5, cur: 'SAR', ts: new Date('2010-03-01T10:00:00+03:00').getTime() });
      save();
    });
    await addMine('0893');
    const w = await ev(() => D.sms.pend.filter(p => p.h === 'old1').length), lg = await alog();
    ok(w === 1 && lg.length === 0, 'a waiting message of a year the app does not have stays in review, and nothing is written for it', { w, lg });
  });

  // ---------- 11. hostile text and damaged saved data ----------
  await section('hostile text and damaged saved data', async () => {
    await fresh();
    await grant(ALL);
    const evil = '<img src=xx onerror=window.__pwn=11> ab';   // every word has two letters or more, so it is a valid entry: it has to be shown as text
    await ev(e => {
      D.sms.mine = ['0893', 5, null, 'x', e, '0893', { a: 1 }, ['0893'], '٠٨٩٣'];
      D.sms.alog = [
        { n: 'تحويل بين حساباتك', k: 'k', y: 2026, m: 11, a: 4000, t: 'skip', p: { h: 'good', ts: 1, amt: 4000, kind: 'own', sub: 'own', mine: ['out', 'transfer'] } },
        { n: 'bad pair', k: 'k', y: 2026, m: 11, a: 1, t: 'skip', p: { h: 'bad1', ts: 1, amt: 1, kind: 'own', sub: 'own', mine: ['out', 'purchase'] } },
        { n: 'bad text', k: 'k', y: 2026, m: 11, a: 1, t: 'skip', p: { h: 'bad2', ts: 1, amt: 1, kind: 'own', sub: 'own', mine: '<script>window.__pwn=2</script>' } },
        { n: 'mark on a plain transfer', k: 'k', y: 2026, m: 11, a: 1, t: 'skip', p: { h: 'bad3', ts: 1, amt: 1, kind: 'out', sub: 'transfer', mine: ['out', 'transfer'] } },
        { n: 'added expense with a mark', k: 'k', y: 2026, m: 11, a: 1, t: 'new', p: { h: 'bad4', ts: 1, amt: 1, kind: 'own', sub: 'own', mine: ['out', 'transfer'] } }
      ];
      D.sms.pend.push({ h: 'hostile', src: 'AlRajhiBank', raw: 'x', kind: 'own', sub: 'own', mine: ['<img src=x onerror=window.__pwn=3>', 'x'], amt: 1, cur: 'SAR', ts: 1767000000000 });
      save();
    }, evil);
    await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await page.waitForTimeout(400);
    const m = await ev(() => { smsD(); return D.sms.mine; });
    ok(JSON.stringify(m) === JSON.stringify(['0893', evil]), 'on load the list keeps only what can be an entry, each once', m);
    // the page also scans the inbox 500 ms after it starts, and that adds its own line (with its own hash) when the fixture's transfer to 0893 is read, so the check names the seeded lines instead of counting
    const kept = await ev(() => (D.sms.alog || []).map(e => e.p && e.p.h));
    ok(kept.filter(h => h === 'good').length === 1 && !kept.some(h => /^bad/.test(String(h))), 'on load only the line with the right shape stays in the undo list (the four damaged ones are gone)', kept);
    await goTab('g', '#smmil'); await page.waitForSelector('#smmil');
    const sh = await ev(() => ({ imgs: document.querySelectorAll('img[src="xx"], [onerror]').length, scripts: document.querySelectorAll('#app script').length, pwn: window.__pwn || 0, shown: document.getElementById('smmil').innerText }));
    ok(sh.imgs === 0 && sh.scripts === 0 && sh.pwn === 0 && sh.shown.includes('<img src=xx'), 'an entry with markup is shown as plain text and creates no element', sh);
    await addMine('نورة الحربي');
    ok(await ev(() => window.__pwn === undefined) && (await ev(() => D.sms.pend.some(p => p.h === 'hostile'))), 'the sweep passes over a waiting message with a damaged mark without touching it or failing');
    await page.click('#smal'); await page.waitForSelector('[data-sms-undo]');
    const idx = await ev(() => D.sms.alog.findIndex(e => e.p.h === 'good'));
    await page.click('[data-sms-undo="' + idx + '"]'); await page.waitForTimeout(300);
    ok(/تغيّرت|رجّعتها/.test(await toast()), 'undo of a line with a good mark answers (it came from a month entry that does not exist, so it may refuse) and does not break');
  });

  // ---------- 12. a backup ----------
  await section('a backup carries the list and the lines', async () => {
    await fresh();
    await grant(ALL);
    await addMine('نورة الحربي');
    await ev(() => exportData()); await page.waitForTimeout(300);
    const j = await ev(() => window.__export && window.__export[1]);
    const o = JSON.parse(j);
    ok(o.sms && JSON.stringify(o.sms.mine) === '["نورة الحربي"]' && o.sms.alog.length === 2 && o.sms.alog.every(e => e.p.kind === 'own' && Array.isArray(e.p.mine)), 'the file holds the list and the two ignored lines with their marks', o.sms && { m: o.sms.mine, n: (o.sms.alog || []).length });
    await ev(t => { applyState(JSON.parse(t)); }, j); await page.waitForTimeout(300);
    ok(JSON.stringify(await mine()) === '["نورة الحربي"]' && (await alog()).length === 2, 'a restored backup comes back with the list and the lines');
    const k0 = JSON.stringify(await keys());
    await resume(); await resume();
    ok(JSON.stringify(await keys()) === k0, 'scanning again after a restore does not bring the ignored messages back');
    await goTab('g', '#smal'); await page.waitForSelector('#smal'); await page.click('#smal'); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok((await alog()).length === 1 && (await keys()).length === KEYS_ALL.length - 1, 'undo still works on a restored line');
  });

  ok(!errs.some(e => e.startsWith('network:')), 'the page made no network requests of its own', errs.filter(e => e.startsWith('network:')));
  const allErr = errs.filter(e => !e.startsWith('network:'));
  ok(allErr.length === 0, 'no JavaScript errors in the whole run', allErr);
  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });
