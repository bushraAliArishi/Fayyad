// 1.17.0, a bank message that becomes a NEW line can be put under an item («يدخل ضمن بند»), driven in the real page with a fake phone bridge.
// Her monthly transfer is one item with an instalment under it; the other transfers of the month are lines that belong under it. The review sheet has a second dropdown with the items:
//  (a) the dropdown lists only the items a line can go under, and starts at «بدون» (nothing changes unless she chooses);
//  (b) the choice writes the line under the item (the month shows «أساسي + مرتبط», the item's total grows, the item itself is not touched), and a hint says what the total becomes;
//  (c) a link made from the choice remembers the item: the next message is preselected, the switch adds it under the item by itself, undo takes it away;
//  (d) an item that is gone makes the link wait with a reason; a closed month never gets a line under an item.
// What it proves: every choice writes exactly what it says into her months, nothing else changes.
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

  // ---- the helpers of these tests ----
  const cafe = (amt, day, hm) => buy('CAFE ROMA', amt, day, hm);
  const cafeOct = (amt, day) => ({ a: B, d: T('2026-10-' + pad(day) + 'T12:00:00'), b: 'Purchase SAR ' + amt + ' at CAFE ROMA card ending 6754' });
  // her month (block 11): the monthly transfer «تحويل شهري» (2000, open) with the instalment «قسط السيارة» (2500, open) under it, «وجبات الغداء» (1000, open) with nothing under it;
  // one occasion and one item that stops in this month, which can never be a parent. o.m = another month (10 is closed).
  const seedPar = o => ev(a => {
    const Y = D.yrs[2026], mm = a.m || 11, d = Y.m[mm];
    const nameIt = (id, n) => { Y.items.filter(i => i.id === id)[0].n = n; };
    nameIt('0', 'تحويل شهري'); nameIt('6', 'وجبات الغداء');
    d.v['0'] = [2000, 0]; d.v['23'] = [2500, 0, 0]; d.v['6'] = [1000, 0];
    if (d.au) { delete d.au['0']; delete d.au['23']; delete d.au['6']; }
    d.x.length = 0;
    if (!Y.items.some(i => i.id === 'ev_t')) Y.items.push({ id: 'ev_t', n: 'العيد', c: 1, g: 'other' }, { id: 'st1', n: 'نادي قديم', c: 1, g: 'other', rt: 2026 * 12 + mm - 1 });
    d.v['ev_t'] = [300, 0]; d.v['st1'] = [100, 0];
    save();
  }, o || {});
  const removeItem = id => ev(k => {
    const Y = D.yrs[2026]; Y.items.splice(Y.items.findIndex(i => i.id === k), 1);
    Y.items.forEach(i => { if (i.pa == k) i.pa = ''; });
    for (const m in Y.m) { delete Y.m[m].v[k]; Y.m[m].x.forEach(q => { if (q[10] == k) q[10] = ''; }); }
    save();
  }, id);
  const hint = async () => flat(await txt('smpah'));
  const remNow = () => ev(() => tot(11).rem);
  const others = () => ev(() => JSON.stringify([D.debts, Object.keys(D.yrs[2026].m).filter(k => +k !== 11).map(k => D.yrs[2026].m[k]), D.yrs[2027]]));
  const LKP = { id: 'k1', k: 'out', src: 'alrajhibank', sub: 'purchase', w: 'cafe roma', a: 'new', nm: 'CAFE ROMA', c: 1, g: 'other', pa: '0', pan: 'تحويل شهري', at: 1 };
  const setLink = l => ev(x => { smsD().links = [x]; save(); }, l);

  // ================= (a) the dropdown =================
  await section('dropdown: lists the items a line can go under and starts at «بدون»', async () => {
    await ready([cafe(35, 3)], () => seedPar());
    const b0 = await snap2();
    await openMer('CAFE ROMA');
    ok(await val('sm3') === 'new' && await vis('smnew'), 'a plain purchase is a new expense', await val('sm3'));
    ok(await vis('sm7') && /يدخل ضمن بند \(يُحسب مع تحويله\)/.test(await sheet()), 'the dropdown is on the sheet with the same label as the item sheet');
    const o = await opt('#sm7');
    ok(o[0] === ':بدون' && await val('sm7') === '', 'it starts at «بدون»', o[0]);
    ok(o.includes('0:تحويل شهري — 2,000') && o.includes('6:وجبات الغداء — 1,000') && o.includes('2:اشتراك Netflix'), 'the items are there with what the month holds for them (only the name when it holds nothing)', o.slice(0, 5));
    ok(!o.some(x => /^(23|ev_t|st1):/.test(x)), 'no item that sits under another item, no occasion, no stopped item', o);
    ok(o.length === 24, 'every other item is offered once (23 items and «بدون»)', o.length);
    ok(!(await vis('smpah')), 'no hint while nothing is chosen');
    await shot('sms-parent-1-dropdown');
    await page.selectOption('#sm3', 'skip');
    ok(!(await vis('sm7')), 'it goes away with the other fields of a new expense');
    await ev(() => closeSh());
    ok(await snap2() === b0, 'nothing changed');
  });

  await section('no item to put it under: the dropdown is not on the sheet', async () => {
    await ready([cafe(35, 3)], () => seedPar());
    await ev(() => { D.yrs[2026].items.length = 0; save(); });
    await openMer('CAFE ROMA');
    ok(await ev(() => !document.getElementById('sm7') && !document.getElementById('smpah')), 'no dropdown and no hint when there is nothing to choose', await sheet());
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dmo();
    ok(m.x.length === 1 && m.x[0][10] === '' && m.x[0][1] === 35, 'a plain line, as before', m.x);
  });

  // ================= (b) the choice writes the line under the item =================
  await section('save: the line goes under the item, the item itself is not touched', async () => {
    await ready([cafe(35, 3)], () => seedPar());
    const b0 = await dmo(), rem0 = await remNow(), o0 = await others();
    await openMer('CAFE ROMA');
    await page.selectOption('#sm7', '0');
    ok(await hint() === 'ينضاف تحت «تحويل شهري»: إجماله يصير 4,535، و«تحويل شهري» نفسه ما يتغيّر.', 'the hint says what the total of the item becomes (2,000 + 2,500 + 35)', await hint());
    ok(await vis('smpah'), 'and it is on the screen', await vis('smpah'));
    await shot('sms-parent-2-hint');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dmo();
    ok(m.x.length === 1 && m.x[0][0] === 'CAFE ROMA' && m.x[0][1] === 35 && m.x[0][2] === 1 && m.x[0][10] === '0' && m.x[0][11] === 0, 'one paid line, under the item, not ticked together with it', m.x);
    ok(J(m.v) === J(b0.v), 'no cell of the month changed (the item and the instalment under it are as they were)');
    ok(await others() === o0, 'no other month, no debt and no other year changed');
    ok(await toast() === 'انضاف «CAFE ROMA» كمصروف مدفوع تحت «تحويل شهري» ✓', 'the toast names the item', await toast());
    ok((await pend()).length === 0, 'the message is done');
    const rem1 = await remNow();
    ok(Math.round((rem0 - rem1) * 100) === 3500, 'the month counts the 35 once: what is left is 35 less', [rem0, rem1]);
    await gotoMonth(11);
    const rows = await ev(() => [...document.querySelectorAll('#app .it')].map(r => ({ kid: r.classList.contains('kid'), t: r.innerText.replace(/\s+/g, ' ').trim() })));
    const par = rows.filter(r => !r.kid && /تحويل شهري/.test(r.t))[0], kid = rows.filter(r => r.kid && /CAFE ROMA/.test(r.t))[0];
    ok(par && /أساسي 2,000 \+ مرتبط 2,535/.test(par.t) && /CAFE ROMA/.test(par.t) && /4,535/.test(par.t), 'the month shows the item as «أساسي 2,000 + مرتبط 2,535» with the new line named', par);
    ok(kid && /↳ CAFE ROMA/.test(kid.t) && /• مدفوع/.test(kid.t) && !/ضمن التحويل/.test(kid.t), 'the line shows under it as paid on its own', kid);
    await ev(() => { const k = document.querySelector('#app .it.kid'); if (k) k.scrollIntoView({ block: 'center' }); });
    await page.waitForTimeout(3300);   // the toast is gone
    await shot('sms-parent-3-month');
  });

  await section('save: two messages under the same item add up in the hint and in the month', async () => {
    await ready([cafe(35, 3), buy('BAKERY ONE', 48, 4)], () => seedPar());
    await openMer('CAFE ROMA'); await page.selectOption('#sm7', '0'); await page.click('#smok'); await page.waitForTimeout(300);
    await openMer('BAKERY ONE'); await page.selectOption('#sm7', '0');
    ok(await hint() === 'ينضاف تحت «تحويل شهري»: إجماله يصير 4,583، و«تحويل شهري» نفسه ما يتغيّر.', 'the second hint counts the first line too (2,000 + 2,500 + 35 + 48)', await hint());
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dmo();
    ok(m.x.length === 2 && m.x.every(r => r[10] === '0' && r[2] === 1), 'both lines are under the item', m.x);
    ok(J(m.v['0']) === '[2000,0]' && J(m.v['23']) === '[2500,0,0]', 'the item and the instalment are untouched', m.v);
  });

  await section('default: «بدون» keeps a plain line as before', async () => {
    await ready([cafe(35, 3)], () => seedPar());
    await openMer('CAFE ROMA');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dmo();
    ok(m.x.length === 1 && m.x[0][10] === '' && m.x[0][1] === 35 && m.x[0][2] === 1, 'a plain paid line with no item', m.x);
    ok(await toast() === 'انضاف «CAFE ROMA» كمصروف مدفوع ✓', 'the toast is the old one', await toast());
    await gotoMonth(11);
    ok(await ev(() => document.querySelectorAll('#app .it.kid').length) === 1, 'only the instalment of the seed is under an item', await ev(() => document.querySelectorAll('#app .it.kid').length));
  });

  await section('hint: follows the item, the amount and the choice', async () => {
    await ready([cafe(35, 3)], () => seedPar());
    await openMer('CAFE ROMA');
    await page.selectOption('#sm7', '6');
    ok(await hint() === 'ينضاف تحت «وجبات الغداء»: إجماله يصير 1,035، و«وجبات الغداء» نفسه ما يتغيّر.', 'an item with nothing under it: its own amount and the line', await hint());
    ok(await vis('smpah'), 'the hint is shown while an item and an amount are there');
    await setAmt(100);
    ok(await hint() === 'ينضاف تحت «وجبات الغداء»: إجماله يصير 1,100، و«وجبات الغداء» نفسه ما يتغيّر.', 'the hint follows the amount she types', await hint());
    await setAmt(0);
    ok(!(await vis('smpah')), 'no amount, no hint');
    await setAmt(35); await page.selectOption('#sm7', '');
    ok(!(await vis('smpah')), '«بدون» takes the hint away');
    await page.selectOption('#sm7', '0'); await page.selectOption('#sm3', 'skip');
    ok(!(await vis('smpah')) && !(await vis('sm7')) && (await okBtn()).t === 'تجاهل', 'another choice takes the dropdown and the hint away');
    ok(await ev(() => document.getElementById('smpah').textContent) === '', 'and the hint has no text left for the other choice', await ev(() => document.getElementById('smpah').textContent));
    await page.click('#smok'); await page.waitForTimeout(300);
    ok((await dmo()).x.length === 0 && (await pend()).length === 0, 'ignore adds nothing, even with an item chosen before');
  });

  await section('other choices never put anything under an item', async () => {
    await ready([cafe(1000, 3)], () => seedPar());
    await openMer('CAFE ROMA');
    ok(await val('sm3') === 'i:6', 'an amount that equals an open item starts as that item (so the dropdown is hidden)', await val('sm3'));
    await page.selectOption('#sm3', 'new'); await page.selectOption('#sm7', '0'); await page.selectOption('#sm3', 'i:6');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dmo();
    ok(J(m.v['6']) === '[1000,1,0]' && m.x.length === 0, 'the item is ticked and no line is added', { v: m.v['6'], x: m.x });
    ok(J(m.v['0']) === '[2000,0]' && J(m.v['23']) === '[2500,0,0]', 'the item chosen before in the dropdown is untouched', m.v);
  });

  // ================= (c) a link remembers the item =================
  await section('link: the choice is remembered, the waiting message goes under it, the next one is preselected', async () => {
    await ready([cafe(35, 3), cafe(48, 4)], () => seedPar());
    await openAmt(35);
    await page.selectOption('#sm7', '0');
    await page.check('#smlkon'); await page.waitForTimeout(80);
    await page.click('#smok'); await page.waitForTimeout(400);
    const Ls = await links();
    ok(Ls.length === 1 && Ls[0].a === 'new' && Ls[0].pa === '0' && Ls[0].pan === 'تحويل شهري' && Ls[0].w === 'cafe roma' && Ls[0].nm === 'CAFE ROMA', 'the link keeps the item (its id and its name)', Ls);
    let m = await dmo();
    ok(m.x.length === 2 && m.x.every(r => r[10] === '0' && r[2] === 1) && m.x.map(r => r[1]).sort().join() === '35,48', 'the message that was waiting went under the item too', m.x);
    ok(/ربطت الرسائل اللي تشبهها وطبّقته على 1 منها/.test(await toast()), 'the toast says so', await toast());
    ok((await alog()).length === 1, 'and that one can be undone', await alog());
    await setMsgs([cafe(35, 3), cafe(48, 4), cafe(52, 5)]); await resume();
    ok((await pend()).length === 1, 'a new message waits (the switch is off)');
    await openAmt(52);
    ok(await val('sm3') === 'new' && await val('sm7') === '0', 'the review starts as a new expense under the same item', { v: await val('sm3'), p: await val('sm7') });
    ok(await hint() === 'ينضاف تحت «تحويل شهري»: إجماله يصير 4,635، و«تحويل شهري» نفسه ما يتغيّر.', 'and the hint counts everything under it (2,000 + 2,500 + 35 + 48 + 52)', await hint());
    ok(/← مصروف: CAFE ROMA ضمن «تحويل شهري»/.test(flat(await sheet())), 'the link box names the item', flat(await sheet()).slice(0, 700));
    await shot('sms-parent-4-link');
    await page.click('#smok'); await page.waitForTimeout(300);
    m = await dmo();
    ok(m.x.length === 3 && m.x.every(r => r[10] === '0'), 'three lines under the item', m.x);
  });

  await section('link: the switch adds the next message under the item by itself, undo takes it away', async () => {
    await fresh(); await seedPar(); await setLink(LKP);
    await grant([]); await autoOn();
    const b0 = await dmo();
    await setMsgs([cafe(35, 3)]); await resume();
    const m = await dmo();
    ok(m.x.length === 1 && m.x[0][0] === 'CAFE ROMA' && m.x[0][10] === '0' && m.x[0][2] === 1, 'added under the item, paid', m.x);
    ok(J(m.v) === J(b0.v), 'the item and the instalment are as they were');
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'new' && (await pend()).length === 0, 'one entry she can undo from', A);
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    const m2 = await dmo();
    ok(m2.x.length === 0 && J(m2.v) === J(b0.v), 'undo takes the line away', m2.x);
    ok((await pend()).length === 1, 'the message is back in the review');
  });

  await section('link: the item is gone, the message waits and the sheet says why', async () => {
    await fresh(); await seedPar(); await setLink(LKP); await removeItem('0');
    await grant([]); await autoOn();
    await setMsgs([cafe(35, 3)]); await resume();
    ok((await pend()).length === 1 && (await dmo()).x.length === 0, 'the switch leaves it for her and adds nothing');
    await openAmt(35);
    ok(await val('sm7') === '' && !(await opt('#sm7')).some(x => /^0:/.test(x)), 'the dropdown starts at «بدون» and the item is not in it any more', await opt('#sm7'));
    ok(/ما تنطبق بنفسها هنا لأن: البند اللي ربطتي الرسالة تحته ما عاد موجود في هذا الشهر\./.test(flat(await sheet())), 'the sheet says why', flat(await sheet()).slice(0, 800));
    await page.check('#smlkup'); await page.click('#smok'); await page.waitForTimeout(300);
    const L = (await links())[0];
    ok(L && L.pa === undefined && L.pan === undefined && L.a === 'new' && L.nm === 'CAFE ROMA' && L.id === 'k1', 'updating the link takes the missing item out of it', L);
    ok((await dmo()).x.length === 1 && (await dmo()).x[0][10] === '', 'the line is a plain one');
  });

  await section('link: the item is looked up in the month of the message, whatever another month holds', async () => {
    await fresh(); await seedPar(); await setLink(LKP);
    await ev(() => { delete D.yrs[2026].m[1]; save(); });
    await grant([]); await autoOn();
    await setMsgs([cafe(35, 3)]); await resume();
    const m = await dmo();
    ok(m.x.length === 1 && m.x[0][10] === '0' && (await pend()).length === 0, 'added under the item although January has no data at all', { x: m.x, p: await pend() });
  });

  await section('link: «حدّثي الربط» changes the item, and without it the link stays as it is', async () => {
    await ready([cafe(35, 3)], () => seedPar(), () => setLink(LKP));
    await openAmt(35);
    ok(await val('sm7') === '0', 'the link preselects its item');
    await page.selectOption('#sm7', '6'); await page.click('#smok'); await page.waitForTimeout(300);
    ok((await dmo()).x[0][10] === '6' && J((await links())[0]) === J(LKP), 'this once under another item, the link is as it was', await links());
    await ready([cafe(35, 3)], () => seedPar(), () => setLink(LKP));
    await openAmt(35); await page.selectOption('#sm7', '6'); await page.check('#smlkup'); await page.click('#smok'); await page.waitForTimeout(300);
    let L = (await links())[0];
    ok(L && L.pa === '6' && L.pan === 'وجبات الغداء' && L.id === 'k1' && L.w === 'cafe roma' && L.a === 'new', 'with the tick the link follows the choice', L);
    ok(/حدّثت الربط/.test(await toast()), 'and the toast says so', await toast());
    await ready([cafe(35, 3)], () => seedPar(), () => setLink(LKP));
    await openAmt(35); await page.selectOption('#sm7', ''); await page.check('#smlkup'); await page.click('#smok'); await page.waitForTimeout(300);
    L = (await links())[0];
    ok(L && L.pa === undefined && L.pan === undefined && L.a === 'new' && (await dmo()).x[0][10] === '', 'with «بدون» ticked the link no longer names an item', L);
  });

  await section('link: made directly, an empty item is no item, and only a new line keeps one', async () => {
    await ready([cafe(35, 3)], () => seedPar());
    const r = await ev(() => {
      const p = D.sms.pend[0], plain = o => o && Object.assign({}, o);
      const a = smsLinkMake(p, { a: 'new', nm: 'CAFE ROMA', c: 1, g: 'other', w: 'cafe roma', pa: '', pan: 'x' });
      const b = smsLinkMake(p, { a: 'item', it: '6', itn: 'وجبات الغداء', w: 'lunch', pa: '0', pan: 'تحويل شهري' });
      const L0 = smsD().links.filter(x => x.w === 'cafe roma')[0], L1 = smsD().links.filter(x => x.w === 'lunch')[0];
      const c = L0 ? smsLinkSet(L0, { a: 'new', nm: 'CAFE ROMA', c: 1, g: 'other', pa: '', pan: 'x' }) : null;
      const d = L1 ? smsLinkSet(L1, { a: 'item', it: '6', itn: 'وجبات الغداء', pa: '0', pan: 'تحويل شهري' }) : null;
      return { a: plain(a), b: plain(b), c, d, A: plain(smsD().links.filter(x => x.w === 'cafe roma')[0]), B: plain(smsD().links.filter(x => x.w === 'lunch')[0]) };
    });
    ok(r.a && r.a.a === 'new' && r.a.pa === undefined && r.a.pan === undefined, 'an empty item is no item: the link is made without one', r.a);
    ok(r.b && r.b.a === 'item' && r.b.pa === undefined && r.b.pan === undefined, 'a link that ticks an item never carries a line\'s item', r.b);
    ok(r.c === true && r.A && r.A.pa === undefined && r.A.pan === undefined, 'changing a link with an empty item keeps it valid and without an item', r.A);
    ok(r.d === true && r.B && r.B.pa === undefined && r.B.a === 'item', 'changing an item link never gives it an item', r.B);
  });

  await section('link: a link that asks every time remembers the last item', async () => {
    await ready([cafe(35, 3)], () => seedPar(), () => setLink(Object.assign({}, LKP, { ask: 1 })));
    await openAmt(35);
    ok(await val('sm7') === '0', 'the item is preselected');
    await page.selectOption('#sm7', '6'); await page.click('#smok'); await page.waitForTimeout(300);
    const L = (await links())[0];
    ok(L && L.pa === '6' && L.pan === 'وجبات الغداء' && L.ask === 1, 'it follows the choice by itself and still asks', L);
  });

  await section('apply links: one tap puts every waiting message of the link under the item', async () => {
    await fresh(); await seedPar(); await setLink(LKP);
    await grant([cafe(35, 3), cafe(48, 4), buy('OTHER SHOP', 20, 5)]);
    ok((await pend()).length === 3, 'three messages wait (the switch is off)', await pend());
    const h = await ev(() => D.sms.pend[0].h); await open(h);
    await page.click('#smbulk'); await page.waitForSelector('#smblk');
    ok(/تطبيق الروابط \(2\)/.test(await ev(() => document.getElementById('smblk').textContent)), 'the button names the two');
    await page.click('#smblk'); await page.waitForTimeout(400);
    const m = await dmo();
    ok(m.x.length === 2 && m.x.every(r => r[10] === '0' && r[2] === 1), 'both lines went under the item', m.x);
    ok(/طبّقت الروابط على 2 ✓/.test(await toast()), 'the toast says two', await toast());
    const P = await pend();
    ok(P.length === 1 && P[0].amt === 20 && (await alog()).length === 2, 'the other purchase still waits and both can be undone', { P, a: await alog() });
  });

  // ================= (d) what is refused =================
  await section('closed month: no dropdown, and a line is never put under an item there', async () => {
    await fresh(); await seedPar({ m: 10 }); await wide(); await setLink(LKP);
    await grant([cafeOct(35, 28), { a: B, d: T('2026-10-28T13:00:00'), b: 'Purchase SAR 12 at BAKERY ONE card ending 6754' }]);
    await openMer('CAFE ROMA');
    ok(/هذا الشهر مقفل/.test(await lockNote()) || /هذا الشهر مقفل/.test(await sheet()), 'the sheet says the month is closed');
    ok(await ev(() => !document.getElementById('sm7') && !document.getElementById('smpah')), 'there is no dropdown and no hint', await sheet());
    ok(/ما تنطبق بنفسها هنا لأن: الشهر مقفل/.test(flat(await sheet())), 'the link says the month is closed', flat(await sheet()).slice(0, 700));
    await page.click('#smok'); await page.waitForTimeout(300);
    let m = await dmo(10);
    ok(m.x.length === 1 && m.x[0][10] === '' && m.x[0][2] === 1, 'a plain line, as before', m.x);
    const r = await ev(() => { const p = D.sms.pend[0]; return smsApply(p, { v: 'new', name: 'X', amt: 12, c: 1, g: 'other', pa: '0', learn: false }); });
    m = await dmo(10);
    ok(r.ok === true && m.x.length === 2 && m.x[1][10] === '' && !/تحت/.test(r.msg), 'asked directly, smsApply still ignores the item in a closed month', { r, x: m.x });
  });

  await section('apply: an item that is gone, under another item, or an occasion is refused and nothing changes', async () => {
    await ready([cafe(35, 3)], () => seedPar());
    const b0 = await snap2();
    const tries = await ev(() => { const p = D.sms.pend[0]; return ['nope', '23', 'ev_t', 'st1', 23, 'x'.repeat(70), {}, [], true].map(pa => { const r = smsApply(p, { v: 'new', name: 'X', amt: 10, c: 1, g: 'other', pa: pa, learn: false }); return [r.ok, r.msg]; }); });
    ok(tries.every(t => t[0] === false && /ما عاد موجود/.test(t[1])), 'every one is refused with a reason', tries);
    ok(await snap2() === b0, 'nothing was written');
    const ok2 = await ev(() => { const p = D.sms.pend[0]; const r = smsApply(p, { v: 'new', name: 'X', amt: 10, c: 1, g: 'other', pa: 0, learn: false }); return [r.ok, D.yrs[2026].m[11].x.map(q => q[10])]; });
    ok(J(ok2) === '[true,["0"]]', 'an id of 0 is a real id', ok2);
    const ok3 = await ev(() => { const p = D.sms.pend[0]; const r = smsApply(p, { v: 'new', name: 'Y', amt: 11, c: 1, g: 'other', pa: '', learn: false }); return [r.ok, D.yrs[2026].m[11].x.map(q => q[10])]; });
    ok(J(ok3) === '[true,["0",""]]', 'an empty item is no item: a plain line', ok3);
  });

  await section('apply: an item whose id is a number is written as text', async () => {
    await ready([cafe(35, 3)], () => seedPar());
    const r = await ev(() => {
      const Y = D.yrs[2026]; Y.items.push({ id: 77, n: 'بند برقم', c: 0, g: 'other' }); Y.m[11].v[77] = [500, 0]; save();
      const p = D.sms.pend[0], r = smsApply(p, { v: 'new', name: 'X', amt: 10, c: 1, g: 'other', pa: 77, learn: false });
      return [r.ok, Y.m[11].x.map(q => q[10]), typeof Y.m[11].x[0][10]];
    });
    ok(J(r) === '[true,["77"],"string"]', 'the item is stored as text, the way the item sheet stores it', r);
  });

  await section('apply: only a new line takes an item', async () => {
    await ready([cafe(1000, 3), buy('SECOND SHOP', 20, 4)], () => seedPar());
    const r = await ev(() => { const p = D.sms.pend.filter(q => q.mer === 'CAFE ROMA')[0]; const x0 = D.yrs[2026].m[11].x.length; const r = smsApply(p, { v: 'i:6', amt: 1000, pa: '0', learn: false }); return [r.ok, r.t, D.yrs[2026].m[11].x.length - x0, JSON.stringify(D.yrs[2026].m[11].v['6'])]; });
    ok(J(r) === '[true,"item",0,"[1000,1,0]"]', 'an item is ticked and no line is added', r);
    const r2 = await ev(() => { const p = D.sms.pend.filter(q => q.mer === 'SECOND SHOP')[0]; const r = smsApply(p, { v: 'skip', pa: '0' }); return [r.ok, r.t, D.yrs[2026].m[11].x.length]; });
    ok(J(r2) === '[true,"skip",0]', 'ignoring adds nothing', r2);
  });

  // ================= (e) the item keeps working with what is under it =================
  await section('later: a message that pays the item leaves the line under it alone', async () => {
    await ready([cafe(35, 3), buy('TRANSFER CO', 4500, 5)], () => seedPar());
    await openAmt(35); await page.selectOption('#sm7', '0'); await page.click('#smok'); await page.waitForTimeout(300);
    const mid = await dmo();
    await openAmt(4500); await page.selectOption('#sm3', 'i:0');
    ok(/يعلّم «تحويل شهري» مدفوع ومعه: قسط السيارة \(2,500\)\./.test(await kidsTxt()), 'the sheet names only the instalment that is still open', await kidsTxt());
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dmo();
    ok(J(m.v['0']) === '[2000,1,0]' && J(m.v['23']) === '[2500,1,1]', 'the item and the instalment are paid together', { a: m.v['0'], b: m.v['23'] });
    ok(m.x.length === 1 && J(m.x) === J(mid.x), 'the line under the item is exactly as it was', m.x);
  });

  await section('the page keeps working: no errors, digits are Latin', async () => {
    await ready([cafe(35, 3)], () => seedPar());
    await openMer('CAFE ROMA'); await page.selectOption('#sm7', '0');
    const sh = await sheet();
    ok(!/[٠-٩]/.test(sh), 'no Arabic-Indic digits on the sheet', sh.match(/[٠-٩]+/));
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(errs.length === 0, 'no page errors, console errors or network calls', errs);
  });

  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
