// 1.16.3, a bank message and the item that has the same name, driven in the real page with a fake phone bridge.
// Her December screen: the item «STC» (700) stays open while the two STC messages (644 and 59.94) became two more paid lines, and the Claude subscription is ticked by hand (100)
// while the message of the bank (ANTHRO, 88.07) became one more line. The same thing was counted twice.
//  (a) a message whose name is the name of an item settles that item (the review chooses it, «add all» does it, the switch leaves it to her);
//  (b) an item that was paid by a message takes the next message of the same name on top of what it has (644 + 59.94), an item she ticked herself is set to what the bank says (100 -> 88.07);
//  (c) a paid item can be chosen by hand, and a link can be made from it;
//  (d) the lines that are already in her months (made from bank messages, with an open item of their name) are tidied with one tap from the month's page.
// What it proves: every choice writes exactly what it says into her months, nothing else changes, a closed month is never touched.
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


  // ---- the helpers of these tests ----
  const B = 'AlRajhiBank';
  const pad = d => String(d).padStart(2, '0');
  // the bill of STC paid through SADAD, in the layout of her bank (the merchant is «STC», the card is her 6754)
  const stc = (amt, day, hm, mon) => ({ a: B, d: T('2026-' + (mon || '12') + '-' + pad(day) + 'T' + (hm || '11:00') + ':00'), b: 'سداد فاتورة\nالجهة: STC\nمبلغ: SAR ' + amt + '\nبطاقة: 6754\n26/' + (mon || '12') + '/' + (+day) + ' ' + (hm || '11:00') });
  const buy = (mer, amt, day, hm) => ({ a: B, d: T('2026-12-' + pad(day) + 'T' + (hm || '20:00') + ':00'), b: 'Purchase SAR ' + amt + ' at ' + mer + ' card ending 6754' });
  // her December block (salary of November, number 11): «STC» is the commitment of 700 and stays open; «اشتراك كلاود» (100) and «قوقل» (50) are ticked by hand.
  // o.stc = another cell for STC, o.names = {id: name}, o.open2 = the Claude subscription open, o.m = another month, o.lines = lines made from bank messages
  const seedHer = o => ev(a => {
    const Y = D.yrs[2026], d = Y.m[a.m || 11];
    const nameIt = (id, n) => { Y.items.filter(i => i.id === id)[0].n = n; };
    nameIt('1', 'STC'); nameIt('2', 'اشتراك كلاود'); nameIt('12', 'قوقل');
    Object.keys(a.names || {}).forEach(id => nameIt(id, a.names[id]));
    d.v['1'] = a.stc || [700, 0]; d.v['2'] = a.open2 ? [100, 0] : [100, 1]; d.v['12'] = [50, 1];
    if (d.au) { delete d.au['1']; delete d.au['2']; delete d.au['12']; }
    (a.lines || []).forEach(l => d.x.push([l.n, l.a, 1, l.c === undefined ? 0 : l.c, l.note, '', '', '', l.g || 'bills', 0, '', 0]));
    save();
  }, o || {});
  const dmo = m => ev(k => { const d = D.yrs[2026].m[k || 11]; return { v: JSON.parse(JSON.stringify(d.v)), x: d.x.map(r => r.slice()) }; }, m);
  const setl = () => ev(() => JSON.parse(JSON.stringify(smsD().setl || {})));
  const snap2 = () => ev(() => JSON.stringify({ y: D.yrs, d: D.debts, map: D.sms.map, links: D.sms.links, setl: D.sms.setl }));
  const openAmt = async a => { const h = await ev(x => (D.sms.pend.filter(p => Math.abs(p.amt - x) < 0.001)[0] || {}).h, a); if (!h) throw new Error('no pending message of ' + a); await open(h); return h; };
  const gotoMonth = async m => { await ev(k => { go('m', k); }, m); await page.waitForSelector('#app .it'); await page.waitForTimeout(400); };
  const foldCard = () => ev(() => { const e = document.getElementById('smfoldc'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; });
  const flat = s => s.replace(/\s+/g, ' ').trim();
  const ready = async (msgs, ...seeds) => { await fresh(); for (const s of seeds) await s(); await grant(msgs); };
  const wide = () => ev(() => { smsD().rng = 'all'; smsD().since = 0; save(); });
  const setMsgs = m => ev(x => sessionStorage.setItem('__sms', JSON.stringify(x)), m);
  const resume = async () => { await ev(() => window.__resumed()); await page.waitForTimeout(300); };
  const autoOn = () => ev(() => { smsD().auto = 1; D.sms.autoFrom = 1; save(); });
  const alog = () => ev(() => (D.sms.alog || []).map(e => ({ t: e.t || 'new', n: e.n, a: e.a })));
  const kidsTxt = () => ev(() => { const e = document.getElementById('smkids'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; });
  const J = x => JSON.stringify(x);
  const LKS = { id: 'k1', k: 'out', src: 'alrajhibank', sub: 'bill', w: 'stc', a: 'item', it: '1', itn: 'STC', at: 1 };
  // what her December month holds when the old versions turned the same bank messages into lines next to the open item
  const HER_LINES = [
    { n: 'STC', a: 644, g: 'bills', note: 'رسالة بنك 01/12/2026 • 6754' },
    { n: 'STC', a: 59.94, g: 'bills', note: 'رسالة بنك 02/12/2026 • 6754' },
    { n: 'ANTHRO', a: 88.07, g: 'subs', c: 1, note: 'رسالة بنك 02/12/2026 • 6754' }];

  // ================= a message with the name of an item =================
  await section('name: the review chooses the open item with the same name', async () => {
    await ready([stc(644, 1)], () => seedHer());
    const b0 = await dmo();
    await openMer('STC');
    const o = await opt('#sm3');
    ok(await val('sm3') === 'i:1', 'the item «STC» is chosen and not a new expense', { v: await val('sm3'), o });
    ok(/^اقتراح: نفس اسم بند «STC»$/.test(await txt('smwhy')), 'the reason says the name is the same', await txt('smwhy'));
    ok(o.includes('i:1:STC — 700'), 'the item is in the list of items with its amount', o);
    ok((await okBtn()).t === 'تعليمه مدفوع' && !(await okBtn()).off, 'the button ticks the item');
    ok(!(await vis('smnew')) && !(await vis('smcarry')), 'no fields of a new expense and nothing to carry');
    await shot('sms-names-1-open-item');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dmo();
    ok(J(m.v['1']) === '[644,1,0]', 'the item is paid with what the bank took', m.v['1']);
    ok(J(m.x) === J(b0.x), 'no line was added to the month', m.x);
    ok(J(m.v['2']) === J(b0.v['2']) && J(m.v['12']) === J(b0.v['12']), 'the other items are as they were');
    ok(J(await setl()) === J({ '2026:11:1': 644 }), 'the month remembers that this amount came from a message', await setl());
    ok((await pend()).length === 0, 'the message is done');
    ok(/«STC»/.test(await toast()), 'the toast names the item', await toast());
  });

  await section('name: a whole word of the name of the item is enough', async () => {
    await ready([stc(644, 1)], () => seedHer({ names: { '1': 'فاتورة STC' } }));
    await openMer('STC');
    ok(await val('sm3') === 'i:1' && /نفس اسم بند «فاتورة STC»/.test(await txt('smwhy')), 'the item «فاتورة STC» is chosen for the merchant «STC»', { v: await val('sm3'), why: await txt('smwhy') });
  });

  await section('name: two items with the word are no guess', async () => {
    await ready([stc(644, 1)], () => seedHer({ names: { '1': 'فاتورة STC', '2': 'جوال STC' }, open2: 1 }));
    await openMer('STC');
    const o = await opt('#sm3');
    ok(await val('sm3') === 'new', 'with two items that have the word the message stays a new expense, as before', { v: await val('sm3'), o });
    ok(o.includes('i:1:فاتورة STC — 700') && o.includes('i:2:جوال STC — 100'), 'both items can be chosen by hand', o);
    ok(!/نفس اسم بند/.test(await txt('smwhy')), 'and no reason is given', await txt('smwhy'));
  });

  await section('name: a part of a word is not a name', async () => {
    await ready([buy('STCPAY', '120.00', 3)], () => seedHer());
    await openMer('STCPAY');
    ok(await val('sm3') === 'new', 'the merchant «STCPAY» is not the item «STC»', await val('sm3'));
  });

  // ================= the second message of the same name =================
  await section('name: the second message of the same name is added to the paid item', async () => {
    await ready([stc(644, 1), stc('59.94', 2)], () => seedHer());
    const b0 = await dmo();
    await openAmt(644);
    await page.click('#smok'); await page.waitForTimeout(300);
    ok((await pend()).length === 1 && await val('sm2') === '59.94', 'the first one is done and the review goes on to the second', await sheet());
    const o = await opt('#sm3'), g = await grp();
    ok(await val('sm3') === 'a:1', 'the item, which is paid now, is chosen', { v: await val('sm3'), o });
    ok(/^اقتراح: نفس اسم بند «STC»$/.test(await txt('smwhy')), 'the reason says the name is the same', await txt('smwhy'));
    ok(g.some(x => /على بند مدفوع/.test(x)) && o.includes('a:1:STC — 644'), 'it is listed with the paid items, with what it has now', { g, o });
    ok(await vis('smkids') && /^«STC» مدفوع من رسائل البنك \(644\)\. تنزاد 59\.94 فيصير 703\.94\.$/.test(await kidsTxt()), 'a line says what will happen to the amount', await kidsTxt());
    ok((await okBtn()).t === 'زيادتها على البند' && !(await okBtn()).off, 'the button says it adds');
    ok(!(await vis('smnew')) && !(await vis('smcarry')), 'no fields of a new expense and nothing to carry');
    await shot('sms-names-2-add');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dmo();
    ok(J(m.v['1']) === '[703.94,1,0]', 'the item has both: 644 and 59.94', m.v['1']);
    ok(J(m.x) === J(b0.x), 'still no line in the month', m.x);
    ok(J(await setl()) === J({ '2026:11:1': 703.94 }), 'the month remembers the new amount', await setl());
    ok(/زدت 59\.94 على «STC» \(صار 703\.94\) ✓/.test(await toast()), 'the toast says what was added and what the item is now', await toast());
    ok((await pend()).length === 0, 'both messages are done');
  });

  await section('name: the hint follows the amount she types', async () => {
    await ready([stc(644, 1), stc('59.94', 2)], () => seedHer());
    await openAmt(644); await page.click('#smok'); await page.waitForTimeout(300);
    await setAmt(60);
    ok(/تنزاد 60 فيصير 704\b/.test(await kidsTxt()), 'the line changes with the amount', await kidsTxt());
    await setAmt('');
    ok(await kidsTxt() === '', 'and it goes when the amount is empty', await kidsTxt());
    await setAmt(60);
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(J((await dmo()).v['1']) === '[704,1,0]', 'and the amount she wrote is the one that is added', (await dmo()).v['1']);
  });

  await section('name: an item she ticked herself is set to what the bank took', async () => {
    await ready([stc(644, 1)], () => seedHer({ stc: [700, 1] }));
    const b0 = await dmo();
    await openMer('STC');
    ok(await val('sm3') === 'a:1', 'the paid item «STC» is chosen by its name', { v: await val('sm3'), o: await opt('#sm3') });
    ok(/^«STC» مدفوع عندك \(700\)\. مبلغه يصير 644 حسب البنك\.$/.test(await kidsTxt()), 'the line says it is her amount and that it will be the bank amount', await kidsTxt());
    ok((await okBtn()).t === 'تعديل مبلغ البند', 'the button says it changes the amount', await okBtn());
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dmo();
    ok(J(m.v['1']) === '[644,1,0]' && J(m.x) === J(b0.x), 'the item is 644 and no line was added', m);
    ok(J(await setl()) === J({ '2026:11:1': 644 }), 'the month remembers it', await setl());
    ok(/عدّلت «STC» إلى 644 \(كان 700\) ✓/.test(await toast()), 'the toast says what it was', await toast());
  });

  await section('name: the same name and the same amount is the payment that is already there', async () => {
    await ready([stc(644, 1)], () => seedHer({ stc: [644, 1] }));
    const before = await snap2();
    await openMer('STC');
    ok(await val('sm3') === 'd:i:1', 'it is offered as «already recorded»', { v: await val('sm3'), o: await opt('#sm3') });
    ok((await okBtn()).t === 'تعليمها مسجّلة', 'the button only records', await okBtn());
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(await snap2() === before && (await pend()).length === 0, 'nothing in her months changed and the message is done');
  });

  // ================= a paid item chosen by hand =================
  await section('paid item: chosen by hand for a message that has no name of an item', async () => {
    await ready([buy('ANTHRO', '88.07', 2)], () => seedHer());
    const b0 = await dmo();
    await openMer('ANTHRO');
    const o = await opt('#sm3'), g = await grp();
    ok(await val('sm3') === 'new', 'no item has this name: the message stays a new expense, as before', { v: await val('sm3') });
    ok(g.some(x => /على بند مدفوع/.test(x)), 'a group offers the paid items', g);
    ok(o.includes('a:2:اشتراك كلاود — 100') && o.includes('a:12:قوقل — 50'), 'the two items she ticked are in it with their amounts', o);
    ok(!o.some(x => x.startsWith('a:1:')), 'the open item is not in it', o);
    await page.selectOption('#sm3', 'a:2');
    ok(/^«اشتراك كلاود» مدفوع عندك \(100\)\. مبلغه يصير 88\.07 حسب البنك\.$/.test(await kidsTxt()), 'the line says what will happen', await kidsTxt());
    ok((await okBtn()).t === 'تعديل مبلغ البند', 'the button says it changes the amount');
    ok(!(await vis('smnew')) && !(await vis('smcarry')), 'no fields of a new expense and nothing to carry');
    await shot('sms-names-3-paid-item');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dmo();
    ok(J(m.v['2']) === '[88.07,1,0]', 'the subscription is 88.07 now', m.v['2']);
    ok(J(m.x) === J(b0.x) && J(m.v['1']) === J(b0.v['1']) && J(m.v['12']) === J(b0.v['12']), 'no line was added and no other item changed', m);
    ok(/عدّلت «اشتراك كلاود» إلى 88\.07 \(كان 100\) ✓/.test(await toast()), 'the toast says what it was', await toast());
  });

  await section('paid item: a link made from the choice finds the item next time', async () => {
    await ready([buy('ANTHRO', '88.07', 2)], () => seedHer());
    await openMer('ANTHRO');
    await page.selectOption('#sm3', 'a:2');
    await page.check('#smlkon');
    ok(!(await ev(() => document.getElementById('smlkon').disabled)), 'the link box is open for this choice');
    await page.click('#smok'); await page.waitForTimeout(300);
    const L = await links();
    ok(L.length === 1 && L[0].a === 'item' && String(L[0].it) === '2' && L[0].itn === 'اشتراك كلاود' && L[0].w === 'anthro' && L[0].k === 'out', 'the link says: purchases from ANTHRO tick «اشتراك كلاود»', L);
    // next month the subscription is open again and the same kind of message comes
    await ev(() => { D.yrs[2026].m[11].v['2'] = [100, 0]; smsD().setl = {}; save(); });
    await setMsgs([buy('ANTHRO', '88.07', 2), buy('ANTHRO', '90', 3, '09:00')]); await resume();
    await openAmt(90);
    ok(await val('sm3') === 'i:2', 'the next message from ANTHRO chooses the item (it is open again)', { v: await val('sm3'), o: await opt('#sm3') });
  });

  await section('paid item: a link on a paid item chooses it in the review', async () => {
    await fresh(); await seedHer(); await ev(l => { smsD().links = [l]; save(); }, Object.assign({}, LKS, { sub: 'purchase', w: 'anthro', it: '2', itn: 'اشتراك كلاود' }));
    await grant([buy('ANTHRO', '88.07', 2)]);
    await openMer('ANTHRO');
    ok(await val('sm3') === 'a:2', 'the item is paid, so the review offers to change its amount', { v: await val('sm3'), o: await opt('#sm3') });
    ok(/مبلغه يصير 88\.07 حسب البنك/.test(await kidsTxt()), 'and says what will happen', await kidsTxt());
  });

  // ================= «add all» =================
  await section('name: «add all» settles the item, adds the second message on top and leaves the rest as it was', async () => {
    await ready([stc(644, 1), stc('59.94', 2), buy('ANTHRO', '88.07', 2)], () => seedHer());
    const b0 = await dmo();
    await openAmt(644);
    await page.click('#smbulk'); await page.waitForSelector('#smbgo');
    await page.click('#smbgo'); await page.waitForTimeout(400);
    const m = await dmo();
    ok(J(m.v['1']) === '[703.94,1,0]', 'STC has both amounts (the second one was added on top)', m.v['1']);
    ok(m.x.length === b0.x.length + 1 && m.x[m.x.length - 1][0] === 'ANTHRO' && m.x[m.x.length - 1][1] === 88.07, 'the ANTHRO message is one more line, as it always was', m.x);
    ok((await pend()).length === 0, 'nothing waits');
    ok(J(await setl()) === J({ '2026:11:1': 703.94 }), 'the month remembers the amount', await setl());
    ok(/انضافت 3 عمليات على أشهرها ✓/.test(await toast()) && !/تنتظر/.test(await toast()), 'the toast says what was added and not that something waits', await toast());
  });

  await section('name: «add all» leaves the item she ticked herself for her to decide', async () => {
    await ready([stc(644, 1), buy('ANTHRO', '88.07', 2), buy('QAHWA', '17.5', 3)], () => seedHer({ stc: [700, 1] }));
    const b0 = await dmo();
    await openAmt(644);
    await page.click('#smbulk'); await page.waitForSelector('#smbgo');
    await page.click('#smbgo'); await page.waitForTimeout(400);
    const m = await dmo(), P = await pend();
    ok(J(m.v['1']) === '[700,1]', 'her 700 is not touched by a message that would change it', m.v['1']);
    ok(P.length === 1 && P[0].mer === 'STC', 'that message waits in the review', P);
    ok(m.x.length === b0.x.length + 2, 'the other two became lines, as they always did', m.x);
    ok(/وبقي 1 تنتظر قرارك/.test(await toast()), 'the toast says one waits for her', await toast());
  });

  // ================= the switch =================
  await section('name: the switch leaves a message that has the name of an item to her', async () => {
    await fresh(); await seedHer(); await grant([]); await autoOn();
    const b0 = await dmo();
    await setMsgs([buy('STC', '120.00', 3, '12:00'), buy('ANTHRO', '88.07', 3, '12:05')]); await resume();
    const m = await dmo(), P = await pend();
    ok(m.x.length === b0.x.length + 1 && m.x[m.x.length - 1][0] === 'ANTHRO' && m.x[m.x.length - 1][1] === 88.07, 'the message with no name of an item was added by itself', m.x);
    ok(P.length === 1 && P[0].mer === 'STC', 'the one with the name of an item waits', P);
    ok(J(m.v['1']) === '[700,0]', 'and the item is as it was', m.v['1']);
    ok((await alog()).length === 1, 'one entry in the list she can undo from');
    await openMer('STC');
    ok(await val('sm3') === 'i:1', 'in the review the item is chosen', await val('sm3'));
  });

  await section('link: an item ticked by a link leaves the mark and undo takes it away', async () => {
    await fresh(); await seedHer(); await ev(l => { smsD().links = [l]; save(); }, LKS);
    await grant([]); await autoOn();
    await setMsgs([stc(644, 1)]); await resume();
    let m = await dmo();
    ok(J(m.v['1']) === '[644,1,0]' && J(await setl()) === J({ '2026:11:1': 644 }), 'the link ticked the item and the month remembers the amount', { v: m.v['1'], s: await setl() });
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'item' && (await pend()).length === 0, 'one entry she can undo from', A);
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    ok(!/واللي ضممتها في بند/.test(flat(await sheet())), 'the list says nothing about folded items when it holds none', flat(await sheet()));
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    m = await dmo();
    ok(J(m.v['1']) === '[700,0]' && J(await setl()) === '{}', 'undo gives back the item and takes the mark away', { v: m.v['1'], s: await setl() });
    ok((await pend()).length === 1, 'the message is back in the review');
  });

  await section('link: the second message waits for her, and the review adds it', async () => {
    await fresh(); await seedHer(); await ev(l => { smsD().links = [l]; save(); }, LKS);
    await grant([]); await autoOn();
    await setMsgs([stc(644, 1)]); await resume();
    await setMsgs([stc(644, 1), stc('59.94', 2)]); await resume();
    const P = await pend();
    ok(P.length === 1 && P[0].amt === 59.94 && J((await dmo()).v['1']) === '[644,1,0]', 'the switch never touches an item that is paid: the second message waits', { P, v: (await dmo()).v['1'] });
    await openAmt(59.94);
    ok(await val('sm3') === 'a:1' && (await okBtn()).t === 'زيادتها على البند', 'the review chooses the item and offers to add', { v: await val('sm3'), b: await okBtn() });
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(J((await dmo()).v['1']) === '[703.94,1,0]', 'one tap and the item has both', (await dmo()).v['1']);
  });

  // ================= the lines that are already in her months =================
  await section('tidy: lines made from messages are folded into the open item of their name, undo brings them back', async () => {
    await fresh(); await seedHer({ lines: HER_LINES }); await grant([]);
    await ev(() => { const d = D.yrs[2026].m[11]; d.au = d.au || {}; d.au['1'] = 1; save(); });   // a month filled from a history marks its items like this until she changes them
    await gotoMonth(11);
    ok(/«STC» ينحسب مرتين/.test(await foldCard()), 'the month page says STC is counted twice', await foldCard());
    ok(!/ANTHRO/.test(await foldCard()), 'and does not speak about the line that has no item of its name', await foldCard());
    ok(/ضمّها في البند ينحسب مرة وحدة \(703\.94\)/.test(await foldCard()), 'the card says what the item will count once', await foldCard());
    await shot('sms-names-4-tidy-card');
    const b0 = await dmo();
    await page.click('[data-sms-fold]'); await page.waitForSelector('#smfgo');
    const sh = flat(await sheet());
    ok(/STC 644 \+ 59\.94 \(بدل 700\) 703\.94/.test(sh), 'the sheet shows the sum and what the item had', sh);
    ok(!/ANTHRO/.test(sh) && !/[٠-٩]/.test(sh), 'the other line is not in it and the digits are Latin', sh);
    await shot('sms-names-5-tidy-sheet');
    await page.click('#smfgo'); await page.waitForTimeout(400);
    let m = await dmo();
    ok(J(m.v['1']) === '[703.94,1,0]', 'the item is paid with the sum', m.v['1']);
    ok(!(await ev(() => (D.yrs[2026].m[11].au || {})['1'])), 'and it is no longer marked as ticked by the app', await ev(() => D.yrs[2026].m[11].au));
    ok(m.x.length === b0.x.length - 2 && !m.x.some(r => r[0] === 'STC') && m.x.some(r => r[0] === 'ANTHRO' && r[1] === 88.07), 'both STC lines are gone and ANTHRO stays', m.x);
    ok(J(await setl()) === J({ '2026:11:1': 703.94 }), 'the month remembers the amount', await setl());
    ok(/ضممت 2 عمليات في «STC» \(703\.94\) ✓/.test(await toast()), 'the toast says what was folded', await toast());
    ok((await foldCard()) === '', 'the card is gone');
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'fold' && A[0].n === 'STC' && A[0].a === 703.94, 'one entry she can undo from', A);
    ok((await ev(() => (D.sms.alog || []).filter(e => !e.u).length)) === 0, 'it does not show the card of «added by myself»');
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    ok(/واللي ضممتها في بند/.test(flat(await sheet())), 'the list says what undo does for a folded item', flat(await sheet()));
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    m = await dmo();
    ok(J(m.v['1']) === '[700,0]' && J(m.x) === J(b0.x), 'undo gives back the item and both lines exactly, in their places', { v: m.v['1'], x: m.x });
    ok(J(await setl()) === '{}' && (await pend()).length === 0, 'the mark is gone and no message was put in the review (there was none)');
    ok((await alog()).length === 0, 'and the entry is out of the list');
    ok((await ev(() => (D.yrs[2026].m[11].au || {})['1'])) === 1, 'the item is marked as ticked by the app again, as it was', await ev(() => D.yrs[2026].m[11].au));
    await ev(() => { closeSh(); }); await gotoMonth(11);
    ok(/«STC» ينحسب مرتين/.test(await foldCard()), 'the card is back', await foldCard());
  });

  await section('tidy: nothing is folded when she changed a line after the sheet was opened', async () => {
    await fresh(); await seedHer({ lines: HER_LINES }); await grant([]);
    await gotoMonth(11);
    await page.click('[data-sms-fold]'); await page.waitForSelector('#smfgo');
    await ev(() => { D.yrs[2026].m[11].x.filter(r => r[0] === 'STC' && r[1] === 644)[0][1] = 650; save(); });   // she edits one of the lines meanwhile
    const before = await snap2();
    await page.click('#smfgo'); await page.waitForTimeout(300);
    ok(await snap2() === before, 'nothing in her months changed');
    ok(/تغيّرت/.test(await toast()), 'a toast says something changed', await toast());
  });

  await section('tidy: an item that is paid, a line that is not from a message, or a month that is closed is left alone', async () => {
    await fresh(); await seedHer({ stc: [700, 1], lines: HER_LINES.concat([{ n: 'STC', a: 30, g: 'bills', note: 'كتبتها بنفسي' }]) }); await grant([]);
    await gotoMonth(11);
    ok((await foldCard()) === '', 'an item that is already paid has nothing to fold into', await foldCard());
    await fresh(); await seedHer({ lines: [{ n: 'STC', a: 30, g: 'bills', note: 'كتبتها بنفسي' }] }); await grant([]);
    await gotoMonth(11);
    ok((await foldCard()) === '', 'a line she wrote herself is not folded', await foldCard());
    await fresh(); await seedHer({ m: 10, lines: HER_LINES }); await grant([]);
    await gotoMonth(10);
    ok((await foldCard()) === '', 'a closed month shows no card', await foldCard());
  });

  // ================= what comes first =================
  await section('name: a learned class for the merchant does not beat the name of an item', async () => {
    await ready([stc(644, 1)], () => seedHer());
    await ev(() => { D.sms.map[smsKey('STC')] = { t: 'x', c: 0, g: 'bills' }; save(); });
    await openMer('STC');
    ok(await val('sm3') === 'i:1', 'the open item STC is chosen although she once chose «new expense» for this merchant', { v: await val('sm3'), w: await txt('smwhy') });
  });

  await section('name: the name beats the amount of another item', async () => {
    await ready([stc(644, 1)], () => seedHer(), () => ev(() => { D.yrs[2026].m[11].v['23'] = [644, 0]; save(); }));
    await openMer('STC');
    ok(await val('sm3') === 'i:1', 'STC is chosen, not the other open item that has 644', { v: await val('sm3'), w: await txt('smwhy') });
  });

  await section('name: a message in another currency never goes on a paid item', async () => {
    await ready([{ a: B, d: T('2026-12-02T12:00:00'), b: 'Purchase USD 20.00 at STC card ending 6754' }], () => seedHer({ stc: [644, 1] }));
    await openMer('STC');
    ok(await val('sm3') === 'new', 'a message in dollars is a new expense, the paid item is not chosen', { v: await val('sm3'), o: await opt('#sm3') });
  });

  await section('name: an item that was paid together with another, or with nothing in it, cannot take the message', async () => {
    for (const [cv, tag] of [[[700, 1, 1], 'paid together'], [[0, 1, 0], 'nothing in it']]) {
      await ready([stc('59.94', 2), buy('QAHWA', '17.5', 3), buy('SAVOLA', '31', 4)], () => seedHer({ stc: cv }));
      const b0 = await dmo();
      await openAmt(59.94);
      ok(await val('sm3') === 'new', tag + ': in the review the message stays a new expense', { v: await val('sm3'), o: await opt('#sm3') });
      await page.click('#smbulk'); await page.waitForSelector('#smbgo');
      await page.click('#smbgo'); await page.waitForTimeout(400);
      const m = await dmo();
      ok(m.x.length === b0.x.length + 3 && m.x.some(r => r[0] === 'STC' && r[1] === 59.94), tag + ': «add all» adds it as a line, it does not wait', m.x);
      ok(J(m.v['1']) === J(cv) && (await pend()).length === 0, tag + ': the item is as it was and nothing waits', { v: m.v['1'], p: (await pend()).length });
    }
  });

  // ================= a sheet that is older than the month =================
  await section('put on: a paid item that changed after the sheet was opened is never touched', async () => {
    const call = (v, amt) => ev(a => smsApply(D.sms.pend[0], { amt: a.amt, learn: false, name: 'x', c: 1, g: 'other', v: a.v }), { v, amt });
    const cases = [
      ['the item is open again', () => ev(() => { D.yrs[2026].m[11].v['1'] = [644, 0]; save(); }), /ما عاد مدفوع بنفسه/],
      ['the item is paid together with another now', () => ev(() => { D.yrs[2026].m[11].v['1'] = [644, 1, 1]; save(); }), /ما عاد مدفوع بنفسه/],
      ['the item has nothing in it', () => ev(() => { D.yrs[2026].m[11].v['1'] = [0, 1, 0]; save(); }), /ما عاد مدفوع بنفسه/],
      ['the item was stopped', () => ev(() => { D.yrs[2026].items.filter(i => i.id === '1')[0].rt = 2026 * 12 + 10; save(); }), /البند ما عاد موجود/],
      ['the item is not there', () => ev(() => { D.yrs[2026].items = D.yrs[2026].items.filter(i => i.id !== '1'); save(); }), /البند ما عاد موجود/]
    ];
    for (const [tag, mutate, re] of cases) {
      await ready([stc('59.94', 2)], () => seedHer({ stc: [644, 1] }));
      await mutate();
      const before = await snap2();
      const r = await call('a:1', 59.94);
      ok(r.ok === false && re.test(r.msg), tag + ': it is refused and says why', r);
      ok(await snap2() === before, tag + ': nothing changed');
    }
    await ready([stc('59.94', 2)], () => seedHer({ stc: [644, 1] }));
    let before = await snap2();
    const r0 = await call('a:1', 0);
    ok(r0.ok === false && /المبلغ بالريال مطلوب/.test(r0.msg) && await snap2() === before, 'no amount is refused', r0);
    await ev(() => { smsSetlSet({ y: 2026, m: 11 }, '1', 644); const d = D.yrs[2026].m[11]; d.au = d.au || {}; d.au['1'] = 1; save(); });
    const r1 = await call('a:1', 59.94);
    ok(r1.ok === true && J((await dmo()).v['1']) === '[703.94,1,0]' && J(await setl()) === J({ '2026:11:1': 703.94 }), 'and the same call on an item that is still as the sheet showed works', { r1, v: (await dmo()).v['1'] });
    ok(!(await ev(() => (D.yrs[2026].m[11].au || {})['1'])), 'and the item is no longer marked as one the app ticked by itself', await ev(() => D.yrs[2026].m[11].au));
    await fresh(); await seedHer({ m: 10, stc: [644, 1] }); await wide();
    await grant([stc('59.94', 28, '11:00', '10')]);
    before = await snap2();
    const rc = await call('a:1', 59.94);
    ok(rc.ok === false && /مقفل/.test(rc.msg) && await snap2() === before, 'a closed month is refused', rc);
  });

  await section('tidy: nothing is folded when the month changed in some other way after the sheet was opened', async () => {
    const cases = [
      ['the item has another amount', () => ev(() => { D.yrs[2026].m[11].v['1'] = [650, 0]; save(); })],
      ['one of the lines was deleted', () => ev(() => { const x = D.yrs[2026].m[11].x; x.splice(x.findIndex(r => r[0] === 'STC' && r[1] === 59.94), 1); save(); })],
      ['a line was added before them', () => ev(() => { D.yrs[2026].m[11].x.unshift(['قهوة', 12, 1, 1, '', '', '', '', 'other', 0, '', 0]); save(); })],
      ['a line was renamed', () => ev(() => { D.yrs[2026].m[11].x.filter(r => r[0] === 'STC' && r[1] === 644)[0][0] = 'stc'; save(); })],
      ['the item is gone', () => ev(() => { D.yrs[2026].items = D.yrs[2026].items.filter(i => i.id !== '1'); save(); })]
    ];
    for (const [tag, mutate] of cases) {
      await fresh(); await seedHer({ lines: HER_LINES }); await grant([]);
      await gotoMonth(11);
      await page.click('[data-sms-fold]'); await page.waitForSelector('#smfgo');
      await mutate();
      const before = await snap2();
      await page.click('#smfgo'); await page.waitForTimeout(300);
      ok(await snap2() === before, tag + ': nothing in her months changed');
      ok(/تغيّرت/.test(await toast()), tag + ': a toast says something changed', await toast());
    }
    await fresh(); await seedHer({ lines: HER_LINES }); await grant([]);
    await gotoMonth(11);
    const r = await ev(() => smsFoldDo([]));
    ok(r.ok === false, 'a sheet with nothing in it folds nothing', r);
    await fresh(); await seedHer({ m: 10, lines: HER_LINES }); await grant([]);
    await gotoMonth(10);
    const snap = await ev(() => JSON.parse(JSON.stringify(smsFoldFind(D.yrs[2026].m[10], D.yrs[2026].items, { y: 2026, m: 10 }))));
    ok(snap.length === 1 && snap[0].lines.length === 2, 'the lines of the closed month are there for the pure function (it knows nothing of locks)', snap);
    const before = await snap2();
    const rc = await ev(s => smsFoldDo(s), snap);
    ok(rc.ok === false && /مقفل/.test(rc.msg) && await snap2() === before, 'a closed month is never tidied, even with a snapshot of it', rc);
  });

  await section('tidy: undo is refused when the item or the month changed since', async () => {
    const doFold = async () => { await fresh(); await seedHer({ lines: HER_LINES }); await grant([]); await gotoMonth(11); await page.click('[data-sms-fold]'); await page.waitForSelector('#smfgo'); await page.click('#smfgo'); await page.waitForTimeout(400); };
    await doFold();
    await ev(() => { D.yrs[2026].m[11].v['1'] = [800, 1, 0]; save(); });
    let before = await snap2();
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(await snap2() === before && (await alog()).length === 1 && /تغيّرت/.test(await toast()), 'the item was changed by hand: undo does nothing and says so', await toast());
    await doFold();
    await page.clock.setFixedTime(new Date('2026-12-27T10:00:00+03:00'));
    await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await page.waitForTimeout(400);
    before = await snap2();
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(await snap2() === before && (await alog()).length === 1, 'the month is closed now: undo does nothing', await toast());
  });

  await section('tidy: undo never touches a closed month, even when the entry points at one', async () => {
    await fresh(); await seedHer({ lines: HER_LINES }); await grant([]);
    await gotoMonth(11);
    await page.click('[data-sms-fold]'); await page.waitForSelector('#smfgo'); await page.click('#smfgo'); await page.waitForTimeout(400);
    // the entry of the tidy-up now names the closed month 10 (a saved file that was changed), and that month holds the item exactly as the entry says
    await ev(() => { const c = D.sms.alog[0].r.cells[0]; c.m = 10; D.yrs[2026].m[10].v['1'] = c.now.slice(); save(); });
    const before = await snap2();
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(await snap2() === before && (await alog()).length === 1 && /تغيّرت/.test(await toast()), 'nothing in the closed month changed and the entry stays', await toast());
  });

  // ================= a closed month =================
  await section('closed month: the name is not used and no paid item is offered', async () => {
    await fresh(); await seedHer({ m: 10 }); await wide();
    await grant([stc(644, 28, '11:00', '10')]);
    const before = await snap2();
    await openMer('STC');
    const o = await opt('#sm3');
    ok(/هذا الشهر مقفل/.test(await lockNote()) || /هذا الشهر مقفل/.test(await sheet()), 'the sheet says the month is closed', (await sheet()).slice(0, 300));
    ok(await val('sm3') === 'new' && !o.some(x => /^(i|a):/.test(x)), 'the message stays a new paid expense and no item can be chosen', { v: await val('sm3'), o });
    await ev(() => closeSh());
    ok(await snap2() === before, 'nothing changed');
  });

  // ================= saved data that does not make sense =================
  await section('closed month: «add all» still adds a message with the name of a paid item as a new expense', async () => {
    await fresh(); await seedHer({ m: 10, stc: [644, 1] }); await wide();
    const o = (mer, amt, d) => ({ a: B, d: T('2026-10-' + d + 'T12:00:00'), b: 'Purchase SAR ' + amt + ' at ' + mer + ' card ending 6754' });
    await grant([stc('59.94', 27, '11:00', '10'), o('QAHWA', '17.5', 27), o('SAVOLA', '31', 28)]);
    const b0 = await dmo(10);
    await openMer('QAHWA');
    await page.click('#smbulk'); await page.waitForSelector('#smbgo');
    ok(!/باسم بند مدفوع/.test(flat(await sheet())), 'the sheet does not say that a message waits for her', flat(await sheet()));
    await page.click('#smbgo'); await page.waitForTimeout(200);
    await page.click('#smbgo'); await page.waitForTimeout(500);   // a closed month asks once more
    const m = await dmo(10);
    ok(m.x.length === b0.x.length + 3 && m.x.some(r => r[0] === 'STC' && r[1] === 59.94 && r[2] === 1), 'all three are new lines of the closed month, the STC one too', m.x);
    ok(J(m.v['1']) === '[644,1]' && (await pend()).length === 0, 'the item is as it was and nothing waits', { v: m.v['1'], p: (await pend()).length });
  });

  await section('name: an item the sheet does not offer is not chosen', async () => {
    await ready([stc(644, 1)], () => seedHer());
    const r = await ev(() => { const p = D.sms.pend[0], b = smsBlock(p.ts), Y = D.yrs[b.y]; return [smsSuggest(p, [], b, []).t, smsSuggest(p, smsLinkable(b, Y), b, []).t]; });
    ok(r[0] === 'x' && r[1] === 'i', 'with no open item to offer the message is a new expense, with them it is the item STC', r);
  });

  await section('name: an item that keeps nothing of its own leaves no mark', async () => {
    await ready([stc(100, 1)], () => seedHer({ open2: true }), () => ev(() => { D.yrs[2026].items.filter(i => i.id === '2')[0].pa = '1'; save(); }));
    const r = await ev(() => smsApply(D.sms.pend[0], { amt: 100, learn: false, name: 'x', c: 1, g: 'other', v: 'i:1' }));
    const m = await dmo();
    ok(r.ok === true && J(m.v['1']) === '[0,1,0]' && m.v['2'][1] === 1, 'the message ticked the item and what was open under it, and the item keeps nothing', { msg: r.msg, v1: m.v['1'], v2: m.v['2'] });
    ok(r.r && r.r.setl === undefined && J(await setl()) === '{}', 'no mark was written for an item with nothing in it', { r: r.r, s: await setl() });
  });

  await section('name: «add all» says how many messages wait for her and never adds the same payment twice', async () => {
    const goOn = async () => { await page.click('#smbulk'); await page.waitForSelector('#smbgo'); return flat(await sheet()); };
    const done = async () => { await page.click('#smbgo'); await page.waitForTimeout(400); return [await dmo(), await pend()]; };
    // (a) the item she ticked herself: the message waits and the sheet says so
    await ready([stc('59.94', 2), buy('QAHWA', '17.5', 3), buy('SAVOLA', '31', 4)], () => seedHer({ stc: [700, 1] }));
    let b0 = await dmo();
    await openAmt(59.94);
    let t = await goOn();
    ok(/1 رسالة باسم بند مدفوع عندك، وتحتاج اختيارك/.test(t) && /إضافة 2 عمليات/.test(t), 'her item: the sheet says that one message waits and that two are added', t);
    let [m, P] = await done();
    ok(m.x.length === b0.x.length + 2 && J(m.v['1']) === '[700,1]' && P.length === 1 && P[0].mer === 'STC', 'her item: two lines were added, the item is as it was, the STC message waits', { n: m.x.length - b0.x.length, v: m.v['1'], P });
    ok(/انضافت 2 عمليات على أشهرها وبقي 1 تنتظر قرارك ✓/.test(await toast()), 'her item: the toast says so', await toast());
    // (b) the same payment when the check for a payment that is already there misses it
    await ready([stc(644, 2), buy('QAHWA', '17.5', 3), buy('SAVOLA', '31', 4)], () => seedHer({ stc: [644, 1] }));
    await ev(() => { smsDupOf = function () { return null; }; });
    b0 = await dmo();
    await openAmt(644);
    t = await goOn();
    ok(/1 رسالة باسم بند مدفوع عندك، وتحتاج اختيارك/.test(t) && /إضافة 2 عمليات/.test(t), 'same payment: the sheet says that one message waits and that two are added', t);
    [m, P] = await done();
    ok(m.x.length === b0.x.length + 2 && J(m.v['1']) === '[644,1]' && P.length === 1 && P[0].mer === 'STC', 'same payment: two lines were added, the item is as it was, the STC message waits', { n: m.x.length - b0.x.length, v: m.v['1'], P });
    // (c) the same message twice: the first settles the item, the second is the payment that is already there
    await ready([stc(644, 1), stc(644, 2), buy('QAHWA', '17.5', 3)], () => seedHer());
    b0 = await dmo();
    await openMer('QAHWA');
    t = await goOn();
    ok(/إضافة 3 عمليات/.test(t), 'twice: three are added while the item is still open', t);
    [m, P] = await done();
    ok(J(m.v['1']) === '[644,1,0]' && m.x.length === b0.x.length + 1 && P.length === 1 && P[0].mer === 'STC', 'twice: the item is settled once, the coffee is a line, the second STC waits', { v: m.v['1'], n: m.x.length - b0.x.length, P });
    ok(/انضافت 2 عمليات على أشهرها وبقي 1 تنتظر قرارك ✓/.test(await toast()), 'twice: the toast says so', await toast());
    // (d) the mark of the first message is missing when the second is read: the second is not put over the first
    await ready([stc(644, 1), stc('59.94', 2), buy('QAHWA', '17.5', 3)], () => seedHer());
    await ev(() => { smsSetlOk = function () { return false; }; });
    b0 = await dmo();
    await openMer('QAHWA');
    await goOn();
    [m, P] = await done();
    ok(J(m.v['1']) === '[644,1,0]' && m.x.length === b0.x.length + 1 && P.length === 1 && P[0].amt === 59.94, 'no mark: the item keeps the first amount and the second message waits', { v: m.v['1'], n: m.x.length - b0.x.length, P });
  });

  await section('tidy: the sheet of the tidy-up closes when there is nothing to tidy', async () => {
    await fresh(); await seedHer(); await grant([]);
    await gotoMonth(11);
    await ev(() => smsFoldSheet());
    await page.waitForTimeout(300);
    ok(!(await ev(() => !!document.getElementById('smfgo'))), 'no sheet with a button opens', await sheet());
  });

  await section('bad saved data: the mark of paid items and the entries of the tidy-up', async () => {
    await fresh(); await grant([]);
    // the mark: only «year:month:item» = a positive number, never more than 150, the newest stay
    await ev(() => {
      const o = {};
      o['2026:11:1'] = 644; o['2026:11:2'] = 88.07;
      o.abc = 5; o['2026:11:'] = 5; o['26:11:1'] = 5; o['2026:111:1'] = 5; o['2026:11:' + 'x'.repeat(61)] = 5;
      o['2026:10:3'] = 'x'; o['2026:10:4'] = -5; o['2026:10:5'] = 0; o['2026:10:6'] = null; o['2026:10:7'] = {}; o['2026:10:8'] = '5'; o['2026:10:9'] = true;
      o['2026:11:' + 'y'.repeat(60)] = 7;
      D.sms.setl = o; smsD(); save();
    });
    let s = await setl();
    ok(Object.keys(s).join('|') === '2026:11:1|2026:11:2|2026:11:' + 'y'.repeat(60), 'only keys of the form year:month:item with a positive number stay', Object.keys(s));
    await ev(() => {
      const o = {};
      for (let i = 0; i < 160; i++) o['2026:11:a' + i] = i + 1;
      D.sms.setl = o; smsD(); save();
    });
    s = await setl();
    ok(Object.keys(s).length === 150 && Object.keys(s)[0] === '2026:11:a10' && Object.keys(s)[149] === '2026:11:a159', 'never more than 150 of them, and the newest stay', { n: Object.keys(s).length, first: Object.keys(s)[0] });
    await ev(() => { D.sms.setl = [1, 2, 3]; smsD(); save(); });
    ok(J(await setl()) === '{}', 'a list in place of the object is an empty memory', await setl());
    await ev(() => { D.sms.setl = 'x'; smsD(); save(); });
    ok(J(await setl()) === '{}', 'a text in place of the object is an empty memory', await setl());
    // writing the mark and taking it back
    await ev(() => { D.sms.setl = {}; });
    const u1 = await ev(() => smsSetlSet({ y: 2026, m: 11 }, '1', 644));
    ok(J(u1) === J({ k: '2026:11:1', was: null, now: 644 }), 'the first write says that there was nothing before', u1);
    const u2 = await ev(() => smsSetlSet({ y: 2026, m: 11 }, '1', 703.94));
    ok(J(u2) === J({ k: '2026:11:1', was: 644, now: 703.94 }), 'the second says what the mark was before', u2);
    await ev(u => smsSetlUndo(u), u2);
    ok(J(await setl()) === J({ '2026:11:1': 644 }), 'taking back the second puts 644 back', await setl());
    await ev(u => smsSetlUndo(u), u1);
    ok(J(await setl()) === '{}', 'taking back the first takes the mark away', await setl());
    await ev(() => { smsSetlSet({ y: 2026, m: 11 }, '1', 644); });
    const u3 = await ev(() => smsSetlSet({ y: 2026, m: 11 }, '1', 700));
    await ev(() => { smsSetlSet({ y: 2026, m: 11 }, '1', 750); });
    await ev(u => smsSetlUndo(u), u3);
    ok(J(await setl()) === J({ '2026:11:1': 750 }), 'a mark that a later message changed is left as it is', await setl());
    await ev(() => { D.sms.setl = {}; for (let i = 0; i < 150; i++) smsSetlSet({ y: 2026, m: 11 }, 'a' + i, i + 1); smsSetlSet({ y: 2026, m: 11 }, 'a0', 999); smsSetlSet({ y: 2026, m: 11 }, 'zz', 1); });
    s = await setl();
    ok(Object.keys(s).length === 150 && s['2026:11:a0'] === 999 && s['2026:11:a1'] === undefined && s['2026:11:zz'] === 1, 'a mark that is written again moves to the end, so the oldest one goes first', { n: Object.keys(s).length, a0: s['2026:11:a0'], a1: s['2026:11:a1'] });
    await ev(() => { D.sms.setl = { '2026:11:1': 644 }; smsD(); save(); });
    // the entries of the undo list
    const cell = { y: 2026, m: 11, id: '1', was: [700, 0], au: 0, now: [703.94, 1, 0] };
    const row = ['STC', 644, 1, 0, 'رسالة بنك 01/12/2026 • 6754', '', '', '', 'bills', 0, '', 0];
    const good = { p: { h: 'f', ts: 1, kind: 'out', amt: 703.94 }, y: 2026, m: 11, n: 'good', a: 703.94, k: 'ضم عمليات', at: 1, u: 1, t: 'fold',
      r: { cells: [cell], lines: [{ ix: 2, row }], setl: { k: '2026:11:1', was: null, now: 703.94 } } };
    const mkE = (name, f) => { const e = JSON.parse(JSON.stringify(good)); e.n = name; e.p.h = name; f(e); return e; };
    const bad = [
      mkE('b01', e => { delete e.r; }),
      mkE('b02', e => { e.r.cells = []; }),
      mkE('b03', e => { e.r.cells.push(JSON.parse(JSON.stringify(e.r.cells[0]))); }),
      mkE('b04', e => { e.r.cells[0].now = 'x'; }),
      mkE('b05', e => { e.r.lines = []; }),
      mkE('b06', e => { e.r.lines = Array.from({ length: 41 }, (_, i) => ({ ix: i, row })); }),
      mkE('b07', e => { e.r.lines[0].ix = -1; }),
      mkE('b08', e => { e.r.lines[0].ix = 5000; }),
      mkE('b09', e => { e.r.lines[0].row = 'xxxx'; }),
      mkE('b10', e => { e.r.lines[0].row = ['a', 1]; }),
      mkE('b11', e => { e.r.lines[0].row = row.concat(['a', 'b', 'c']); }),
      mkE('b12', e => { e.r.lines[0].row[4] = 'x'.repeat(301); }),
      mkE('b13', e => { e.r.lines[0].row[1] = {}; }),
      mkE('b14', e => { e.r.lines[0].ix = '5'; }),
      mkE('b15', e => { e.r.setl = { k: ['2026:11:1'], was: null, now: 1 }; }),
      mkE('b16', e => { e.r.setl = { k: 'x'.repeat(81), was: null, now: 1 }; }),
      mkE('b17', e => { e.r.setl = { k: '2026:11:1', was: 'x', now: 1 }; }),
      mkE('b18', e => { e.r.setl = { k: '2026:11:1', was: null, now: 'x' }; }),
      mkE('b19', e => { e.p.kind = 'in'; }),
      mkE('b20', e => { e.r.lines = [{ ix: 2, row }, null]; }),
      mkE('b21', e => { e.t = 'item'; delete e.r.lines; e.r.setl = { k: ['2026:11:1'], was: null, now: 1 }; })
    ];
    const edge = [
      mkE('e01', e => { e.r.lines[0].ix = 0; }),
      mkE('e02', e => { e.r.lines[0].ix = 4999; }),
      mkE('e03', e => { e.r.lines[0].row = ['a', 1, 0]; }),
      mkE('e04', e => { e.r.lines[0].row = row.concat(['a', 'b']); }),
      mkE('e05', e => { e.r.lines[0].row[4] = 'x'.repeat(300); }),
      mkE('e06', e => { e.r.lines = Array.from({ length: 40 }, (_, i) => ({ ix: i, row })); }),
      mkE('e07', e => { delete e.r.setl; }),
      mkE('e08', e => { e.r.setl = { k: '2026:11:1', was: 5, now: 1 }; }),
      mkE('e09', e => { e.r.setl = { k: 'x'.repeat(80), was: null, now: 1 }; }),
      mkE('i01', e => { e.t = 'item'; delete e.r.lines; }),
      mkE('i02', e => { e.t = 'item'; delete e.r.lines; delete e.r.setl; })
    ];
    await ev(a => { D.sms.alog = a; smsD(); save(); }, bad.concat(edge, [good]));
    const kept = (await alog()).map(x => x.n);
    ok(J(kept) === J(edge.map(e => e.n).concat(['good'])), 'only well-formed entries stay (the edges of each rule are allowed, one step more is not)', { kept, lost: bad.map(e => e.n).filter(n => kept.indexOf(n) >= 0) });
    await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await page.waitForTimeout(400);
    ok(J((await alog()).map(x => x.n)) === J(kept) && J(await setl()) === J({ '2026:11:1': 644 }), 'and they are the same after the page is opened again', { a: (await alog()).length });
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    ok((await ev(() => document.querySelectorAll('[data-sms-undo]').length)) === kept.length, 'the list shows each of them with its undo button', await ev(() => document.querySelectorAll('[data-sms-undo]').length));
    // undo of an entry whose item is not what the tidy-up left does nothing and says so
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(/تغيّرت|ما لقيت|ما أقدر/.test(await toast()) && (await alog()).length === kept.length, 'undo of a tidy-up whose item is not what it left is refused and the entry stays', await toast());
  });

  await section('the page keeps working: no errors, digits are Latin', async () => {
    await ready([stc(644, 1), stc('59.94', 2)], () => seedHer());
    await openAmt(644); await page.click('#smok'); await page.waitForTimeout(300);
    const sh = await sheet();
    ok(!/[٠-٩]/.test(sh), 'no Arabic-Indic digits on the sheet', sh.match(/[٠-٩]+/));
    ok(errs.length === 0, 'no page errors, console errors or network calls', errs);
  });

  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
