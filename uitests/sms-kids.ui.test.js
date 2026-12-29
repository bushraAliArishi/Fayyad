// 1.16.2, the review sheet of a bank message (assets/www/sms.js), driven in the real page with a fake phone bridge:
// her monthly transfer to her father is ONE bank message (4000) but two things in the app: the item «تحويل بابا» (1500) and the instalment of the car (2500) linked under it («مرتبط»).
// Ticking the item in the month ticks what is linked under it, so the message has to be matched against the item together with what is linked under it:
//  (a) the item is not ticked yet: the message is put on it and what is linked under it (items and one-month lines) is ticked with it, exactly as the tick in the month does;
//  (b) the item is already ticked: the message is the same transfer («مسجّلة أصلاً»), it is never counted twice;
//  (c) amounts that are not the whole (the item alone, more, less), one message that pays several things, a closed month, a link that does the work by itself and its undo.
// What it proves: every choice writes exactly what it says into her months, nothing else changes, a refused save changes nothing.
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
  // her monthly transfer to her father, in the layout she pasted: 4000 from her account to «علي محمد عريشي»
  const dad = (amt, day, hm, mon) => ({ a: B, d: T('2026-' + (mon || '12') + '-' + String(day).padStart(2, '0') + 'T' + (hm || '10:28') + ':00'), b: 'حوالة داخلية صادرة بـSR ' + amt + '\nمن0893\nلـ4798;علي محمد عريشي\n26/' + (mon || '12') + '/' + (+day) + ' ' + (hm || '10:28') });
  const LK = { id: 'k1', k: 'out', src: 'alrajhibank', sub: 'transfer', w: 'عريشي', a: 'item', it: '0', itn: 'تحويل بابا', at: 1 };
  // the item «تحويل بابا» (id 0) and the instalment of the car (id 23, linked under it) in a month: how much, and whether each is paid (carVia: it was ticked together with the item)
  const seedDad = x => ev(a => {
    const d = D.yrs[2026].m[a.m || 11];
    d.v['0'] = [a.own, a.paid ? 1 : 0, 0];
    d.v['23'] = [a.car, a.carPaid ? 1 : 0, a.carVia ? 1 : 0];
    if (d.au) { delete d.au['0']; delete d.au['23']; }
    (a.lines || []).forEach(l => d.x.push([l.n, l.a, l.paid ? 1 : 0, 1, '', '', '', '', 'other', 0, l.pa === undefined ? '0' : l.pa, l.via ? 1 : 0]));
    save();
  }, x);
  const dm = m => ev(k => { const d = D.yrs[2026].m[k || 11]; return { v0: d.v['0'] ? d.v['0'].slice() : null, v23: d.v['23'] ? d.v['23'].slice() : null, x: d.x.map(r => r.slice()) }; }, m);
  const lines = async (m) => (await dm(m)).x.filter(r => /^(قسط مؤقت|رسم التحويل|مصروف الأسبوع)$/.test(r[0])).map(r => [r[0], r[1], r[2], r[11]]);
  const ready = async (msgs, ...seeds) => { await fresh(); for (const s of seeds) await s(); await grant(msgs); };
  const wide = () => ev(() => { smsD().rng = 'all'; smsD().since = 0; save(); });
  const setMsgs = m => ev(x => sessionStorage.setItem('__sms', JSON.stringify(x)), m);
  const resume = async () => { await ev(() => window.__resumed()); await page.waitForTimeout(300); };
  const autoOn = () => ev(() => { smsD().auto = 1; D.sms.autoFrom = 1; save(); });
  const alog = () => ev(() => (D.sms.alog || []).map(e => ({ t: e.t || 'new', n: e.n, a: e.a, kids: e.r && e.r.kids ? e.r.kids.length : 0, xs: e.r && e.r.xs ? e.r.xs.length : 0 })));
  const kidsTxt = () => ev(() => { const e = document.getElementById('smkids'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; });
  const J = x => JSON.stringify(x);

  // ================= the transfer that is not ticked yet =================
  await section('dad: not ticked yet, the car instalment is linked under it', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1500, car: 2500 }));
    const b0 = await dm();
    await openMer('علي محمد عريشي');
    const o = await opt('#sm3');
    ok(await val('sm3') === 'i:0', 'the item «تحويل بابا» is chosen: its 1500 and the 2500 linked under it make the 4000 of the message', { v: await val('sm3'), o });
    ok(o.includes('i:0:تحويل بابا — 4,000 (أساسي 1,500 + مرتبط 2,500)'), 'its line shows the total and how it is made', o);
    ok(o.includes('i:23:قسط السيارة — 2,500'), 'the instalment can still be ticked by itself', o);
    ok(/نفس مبلغ بند «تحويل بابا» مع المرتبط تحته/.test(await txt('smwhy')), 'the reason of the choice says the amount is the item with what is linked under it', await txt('smwhy'));
    ok(await vis('smkids') && /^يعلّم «تحويل بابا» مدفوع ومعه: قسط السيارة \(2,500\)\.$/.test(await kidsTxt()), 'a line says what will be ticked', await kidsTxt());
    ok((await okBtn()).t === 'تعليمه مدفوع' && !(await okBtn()).off, 'the button marks it paid');
    ok(!(await vis('smcarry')), 'nothing is left over to carry to next month');
    await shot('sms-kids-1-open');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[1500,1,0]' && J(m.v23) === '[2500,1,1]', 'the item keeps its own amount and the instalment is paid with it (as when she ticks it in the month)', m);
    ok(J(m.x) === J(b0.x), 'no line was added to the month');
    ok((await pend()).length === 0, 'the message is done');
    ok(/تم تعليم «تحويل بابا» مدفوع ✓ وعلّمت معه «قسط السيارة»/.test(await toast()), 'the toast names both', await toast());
  });

  await section('dad: a link for the transfer is made from the item', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1500, car: 2500 }));
    await openMer('علي محمد عريشي');
    await page.check('#smlkon');
    ok(!(await ev(() => document.getElementById('smlkon').disabled)), 'the link box is open for this choice');
    await page.click('#smok'); await page.waitForTimeout(300);
    const L = await links();
    ok(L.length === 1 && L[0].a === 'item' && String(L[0].it) === '0' && L[0].itn === 'تحويل بابا' && L[0].k === 'out' && L[0].src === 'alrajhibank', 'the link says: transfers like this tick «تحويل بابا»', L);
    ok(J((await dm()).v23) === '[2500,1,1]', 'and the message was applied once, with the instalment');
  });

  // ================= the transfer that is already ticked =================
  await section('dad: already ticked in the month, the message is the same transfer', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1500, paid: 1, car: 2500, carPaid: 1, carVia: 1 }));
    const before = await snap();
    await openMer('علي محمد عريشي');
    const o = await opt('#sm3'), g = await grp();
    ok(/عندك «تحويل بابا» مدفوع بنفس المبلغ في هذا الشهر/.test(await sheet()), 'the sheet says «تحويل بابا» is already paid with this amount', (await sheet()).slice(0, 300));
    ok(g.some(x => /مسجّلة أصلاً/.test(x)) && o.includes('d:i:0:تحويل بابا — 4,000'), '«already recorded» offers the item with the total', { g, o });
    ok(!o.some(x => x.startsWith('i:0:')), 'a paid item is not offered to be ticked a second time', o);
    ok(!(await vis('smkids')), 'no line about linked items: nothing is ticked');
    await page.selectOption('#sm3', 'd:i:0');
    ok((await okBtn()).t === 'تعليمها مسجّلة' && !(await okBtn()).off, 'the button says it only records');
    await shot('sms-kids-2-recorded');
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(await snap() === before, 'nothing in her months, debts or links changed');
    ok((await pend()).length === 0, 'the message is done');
    ok(/ربطتها بـ«تحويل بابا» \(مسجّلة أصلاً/.test(await toast()), 'the toast names the item', await toast());
  });

  await section('dad: a link made from «already recorded» finds the item next time', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1500, paid: 1, car: 2500, carPaid: 1, carVia: 1 }));
    const b0 = await dm();
    await openMer('علي محمد عريشي');
    await page.selectOption('#sm3', 'd:i:0');
    await page.check('#smlkon');
    await page.click('#smok'); await page.waitForTimeout(300);
    const L = await links();
    ok(L.length === 1 && L[0].a === 'item' && String(L[0].it) === '0' && L[0].itn === 'تحويل بابا', 'the link is on the item', L);
    ok(J(await dm()) === J(b0), 'the month is as it was');
  });

  await section('dad: the item is ticked and the link knows it: «already recorded» is chosen', async () => {
    await ready([dad(2500, 3)], () => seedDad({ own: 1000, paid: 1, car: 1500, carPaid: 1, carVia: 1 }), () => ev(l => { smsD().links = [l]; save(); }, LK));
    const before = await snap();
    await openMer('علي محمد عريشي');
    ok(await val('sm3') === 'd:i:0', 'the transfer is put on the entry that is already there, not on a new expense', { v: await val('sm3'), o: await opt('#sm3') });
    ok(/مربوطة: .*تحويل بابا/.test(await sheet()) && /البند مدفوع أصلاً هذا الشهر/.test(await sheet()), 'and the sheet says why the link did not do it by itself', (await sheet()).slice(0, 600));
    ok(/مسجّل عندك «تحويل بابا» بنفس المبلغ في هذا الشهر: غالباً هذي نفس العملية/.test(await txt('smwhy')), 'and the reason of the choice says it is most likely the same transfer', await txt('smwhy'));
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(await snap() === before, 'saving it changes nothing');
  });

  // ================= the lines of the month linked under it =================
  await section('dad: one-month lines are linked under the item', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1500, car: 0, lines: [{ n: 'قسط مؤقت', a: 1800 }, { n: 'رسم التحويل', a: 700 }, { n: 'مصروف الأسبوع', a: 90, pa: '' }] }));
    const b0 = await lines();
    await openMer('علي محمد عريشي');
    const o = await opt('#sm3');
    ok(await val('sm3') === 'i:0' && o.includes('i:0:تحويل بابا — 4,000 (أساسي 1,500 + مرتبط 2,500)'), 'the lines count with the item (a line that is linked to nothing does not)', { v: await val('sm3'), o });
    ok(/^يعلّم «تحويل بابا» مدفوع ومعه: قسط مؤقت \(1,800\) ورسم التحويل \(700\)\.$/.test(await kidsTxt()), 'the line names both', await kidsTxt());
    await shot('sms-kids-3-lines');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[1500,1,0]', 'the item is paid with its own amount', m.v0);
    ok(J(await lines()) === J([['قسط مؤقت', 1800, 1, 1], ['رسم التحويل', 700, 1, 1], ['مصروف الأسبوع', 90, 0, 0]]), 'both lines are paid together with it, the other line is not', { before: b0, after: await lines() });
    ok(/وعلّمت معه «قسط مؤقت» و«رسم التحويل»/.test(await toast()), 'the toast names them', await toast());
  });

  await section('dad: an item and a line are linked under it together', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1000, car: 2000, lines: [{ n: 'قسط مؤقت', a: 1000 }] }));
    await openMer('علي محمد عريشي');
    ok(await val('sm3') === 'i:0' && (await opt('#sm3')).includes('i:0:تحويل بابا — 4,000 (أساسي 1,000 + مرتبط 3,000)'), 'item and line add up to the message', await opt('#sm3'));
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[1000,1,0]' && J(m.v23) === '[2000,1,1]' && J(await lines()) === J([['قسط مؤقت', 1000, 1, 1]]), 'all three are paid', { m, l: await lines() });
    ok(/وعلّمت معه «قسط السيارة» و«قسط مؤقت»/.test(await toast()), 'the toast names them', await toast());
    const t3 = await (async () => { await ready([dad(4000, 3)], () => seedDad({ own: 500, car: 1500, lines: [{ n: 'قسط مؤقت', a: 1000 }, { n: 'رسم التحويل', a: 1000 }] })); await openMer('علي محمد عريشي'); const kt = await kidsTxt(); await page.click('#smok'); await page.waitForTimeout(300); return { t: await toast(), kt }; })();
    ok(/وعلّمت معه 3 بنود/.test(t3.t), 'with three or more it says how many', t3.t);
    ok(/^يعلّم «تحويل بابا» مدفوع ومعه: 3 بنود \(3,500\)\.$/.test(t3.kt), 'and so does the line of the sheet, with what they add up to', t3.kt);
  });

  // ================= amounts that are not the whole =================
  await section('dad: the message is the item alone, what is linked under it is paid another way', async () => {
    await ready([dad(1500, 3)], () => seedDad({ own: 1500, car: 2500 }));
    await openMer('علي محمد عريشي');
    ok(await val('sm3') === 'i:0', 'the item is chosen: the amount is its own', { v: await val('sm3'), o: await opt('#sm3') });
    ok(/نفس مبلغ بند «تحويل بابا»/.test(await txt('smwhy')) && !/مع المرتبط تحته/.test(await txt('smwhy')), 'the reason says it is the amount of the item, not of the item with what is linked under it', await txt('smwhy'));
    ok(await vis('smkids') && /^يعلّم «تحويل بابا» مدفوع لحاله\. المرتبط ما ينلمس: قسط السيارة \(2,500\)\.$/.test(await kidsTxt()), 'the line says the instalment is not touched', await kidsTxt());
    ok(!(await vis('smcarry')), 'nothing to carry');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[1500,1,0]' && J(m.v23) === '[2500,0,0]', 'the item is paid, the instalment is still open', m);
    ok(!/وعلّمت معه/.test(await toast()), 'and the toast does not say it ticked anything else', await toast());
  });

  await section('dad: the message is more than the item with what is linked under it', async () => {
    await ready([dad(4200, 3)], () => seedDad({ own: 1500, car: 2500 }), () => ev(() => { D.yrs[2026].m[12].v['0'] = [1500, 0, 0]; if (D.yrs[2026].m[12].au) delete D.yrs[2026].m[12].au['0']; save(); }));
    await openMer('علي محمد عريشي');
    ok(await val('sm3') !== 'i:0', 'it is not chosen by itself: 4200 is neither amount', await val('sm3'));
    await page.selectOption('#sm3', 'i:0');
    ok(await vis('smcarry') && /الزيادة 200 تنقص من مبلغ هذا البند في الشهر الجاي/.test(await txt('smcarryt')), 'the extra 200 is over the 4000 (not over the 1500)', await txt('smcarryt'));
    ok(/والأساسي يصير 1,700\.$/.test(await kidsTxt()), 'the line says the item amount becomes 1700', await kidsTxt());
    await page.check('#smcarryc');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm(), m2 = await dm(12);
    ok(J(m.v0) === '[1700,1,0]' && J(m.v23) === '[2500,1,1]', 'this month: the item takes the extra and the instalment is paid with it', m);
    ok(J(m2.v0) === '[1300,0,0]', 'next month goes down by 200', m2.v0);
    ok(/وانقص 200 من الأشهر الجاية/.test(await toast()), 'the toast says how much was moved', await toast());
  });

  await section('dad: the message is less than the whole but covers what is linked under it', async () => {
    await ready([dad(3000, 3)], () => seedDad({ own: 1500, car: 2500 }));
    await openMer('علي محمد عريشي');
    await page.selectOption('#sm3', 'i:0');
    ok(/والأساسي يصير 500\.$/.test(await kidsTxt()) && !(await vis('smcarry')), 'the item amount becomes 500', await kidsTxt());
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[500,1,0]' && J(m.v23) === '[2500,1,1]', 'the month adds up to the message again: 500 and 2500', m);
  });

  await section('dad: the message is less than what is linked under it', async () => {
    await ready([dad(2000, 3)], () => seedDad({ own: 1500, car: 2500 }));
    await openMer('علي محمد عريشي');
    await page.selectOption('#sm3', 'i:0');
    ok(/^يعلّم «تحويل بابا» مدفوع لحاله\. المرتبط ما ينلمس/.test(await kidsTxt()), 'only the item is ticked', await kidsTxt());
    ok(await vis('smcarry') && /الزيادة 500 /.test(await txt('smcarryt')), 'and 500 over its own amount can be carried, as before', await txt('smcarryt'));
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[2000,1,0]' && J(m.v23) === '[2500,0,0]', 'the item takes the amount and the instalment is not touched', m);
  });

  await section('dad: what is linked under it was paid on its own, the item is as before', async () => {
    await ready([dad(1500, 3)], () => seedDad({ own: 1500, car: 2500, carPaid: 1 }));
    await openMer('علي محمد عريشي');
    const o = await opt('#sm3');
    ok(await val('sm3') === 'i:0' && o.includes('i:0:تحويل بابا — 1,500'), 'the item is offered with its own amount only', o);
    ok(!(await vis('smkids')), 'no line about linked items');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[1500,1,0]' && J(m.v23) === '[2500,1,0]', 'the item is paid; the instalment stays as it was paid (on its own)', m);
    ok(!/وعلّمت معه/.test(await toast()), 'and the toast says nothing about it', await toast());
  });

  await section('dad: one linked item was paid on its own, a line under it is open', async () => {
    await ready([dad(1700, 3)], () => seedDad({ own: 1000, car: 1500, carPaid: 1, lines: [{ n: 'قسط مؤقت', a: 700 }] }));
    await openMer('علي محمد عريشي');
    const o = await opt('#sm3');
    ok(await val('sm3') === 'i:0' && o.includes('i:0:تحويل بابا — 1,700 (أساسي 1,000 + مرتبط 700)'), 'only what is still open counts under the item', { v: await val('sm3'), o });
    ok(/^يعلّم «تحويل بابا» مدفوع ومعه: قسط مؤقت \(700\)\.$/.test(await kidsTxt()), 'the line names the open line only', await kidsTxt());
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[1000,1,0]' && J(m.v23) === '[1500,1,0]' && J(await lines()) === J([['قسط مؤقت', 700, 1, 1]]), 'the open line is ticked with the item, the instalment paid on its own keeps its mark', { m, l: await lines() });
    ok(/وعلّمت معه «قسط مؤقت»/.test(await toast()) && !/قسط السيارة/.test(await toast()), 'and the toast names only the line', await toast());
  });

  await section('dad: already ticked, an item that was stopped is not part of the total', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1500, paid: 1, car: 2500, carPaid: 1, carVia: 1 }), () => ev(() => {
      const Y = D.yrs[2026];
      Y.items.push(Object.assign({}, Y.items.filter(z => String(z.id) === '23')[0], { id: 'old1', n: 'قسط قديم', pa: '0', rt: fxK(2026, 11) }));
      Y.m[11].v['old1'] = [700, 1, 1];
      save();
    }));
    await openMer('علي محمد عريشي');
    const o = await opt('#sm3');
    ok(o.includes('d:i:0:تحويل بابا — 4,000'), 'the 700 of the stopped item that was paid with it is not part of what the transfer was', o);
    ok(/عندك «تحويل بابا» مدفوع بنفس المبلغ في هذا الشهر/.test(await sheet()), 'and the sheet warns that it is the same transfer', (await sheet()).slice(0, 300));
  });

  await section('dad: marking a paid item does not tick what is linked under it', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1500, paid: 1, car: 2500 }));
    const r = await ev(() => { const p = D.sms.pend[0]; const x = smsApply(p, { v: 'i:0', amt: 4000, name: 'x', learn: false }); const d = D.yrs[2026].m[11]; return { ok: x.ok, msg: x.msg, rk: x.r && x.r.kids ? x.r.kids.length : 0, rx: x.r && x.r.xs ? x.r.xs.length : 0, v23: d.v['23'].slice() }; });
    ok(r.ok && !/وعلّمت معه/.test(r.msg) && r.rk === 0 && r.rx === 0 && J(r.v23) === '[2500,0,0]', 'the instalment stays as it was', r);
  });

  await section('dad: an item that was stopped is not counted under the item', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1500, car: 2500 }), () => ev(() => {
      const Y = D.yrs[2026];
      Y.items.push(Object.assign({}, Y.items.filter(z => String(z.id) === '23')[0], { id: 'old1', n: 'قسط قديم', pa: '0', rt: fxK(2026, 11) }));
      Y.m[11].v['old1'] = [700, 0, 0];
      save();
    }));
    await openMer('علي محمد عريشي');
    const o = await opt('#sm3');
    ok(await val('sm3') === 'i:0' && o.includes('i:0:تحويل بابا — 4,000 (أساسي 1,500 + مرتبط 2,500)'), 'the 700 of the stopped item is not part of the total', { v: await val('sm3'), o });
    ok(/^يعلّم «تحويل بابا» مدفوع ومعه: قسط السيارة \(2,500\)\.$/.test(await kidsTxt()), 'and the line does not name it', await kidsTxt());
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await ev(() => ({ v: D.yrs[2026].m[11].v['old1'].slice() }));
    ok(J(m.v) === '[700,0,0]' && J((await dm()).v23) === '[2500,1,1]', 'it is left alone when the others are ticked', m);
  });

  await section('dad: the item has no amount of its own, only what is linked under it', async () => {
    await ready([dad(2500, 3)], () => seedDad({ own: 0, car: 2500 }));
    await openMer('علي محمد عريشي');
    const o = await opt('#sm3');
    ok(o.includes('i:0:تحويل بابا — 2,500 (مرتبط 2,500)') && !o.some(x => x.includes('أساسي 0')), 'the option says only what is linked under it', o);
    await page.selectOption('#sm3', 'i:0');
    ok(/^يعلّم «تحويل بابا» مدفوع ومعه: قسط السيارة \(2,500\)\.$/.test(await kidsTxt()), 'the line does not say the item amount changes', await kidsTxt());
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[0,1,0]' && J(m.v23) === '[2500,1,1]', 'the item is ticked with nothing of its own and the instalment with it', m);
  });

  // ================= the checklist of one message that pays several things =================
  await section('several: the item and what is linked under it are ticked together', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1500, car: 2500 }));
    await openMer('علي محمد عريشي');
    await page.selectOption('#sm3', 'multi');
    await tick('i:0'); await tick('i:23');
    ok(/المجموع 4,000 يطابق مبلغ الرسالة/.test(await txt('smmt')), 'the checklist adds up to the message', await txt('smmt'));
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[1500,1,0]' && J(m.v23) === '[2500,1,1]', 'the instalment is paid together with the item (so unticking the item in the month unticks it too)', m);
  });

  await section('several: an item that is linked under another and is ticked without it is paid on its own', async () => {
    await ready([dad(2500, 3)], () => seedDad({ own: 1500, car: 2500 }));
    await openMer('علي محمد عريشي');
    await page.selectOption('#sm3', 'multi');
    await tick('i:23'); 
    await setAmt(2500);
    ok(/المجموع 2,500 يطابق مبلغ الرسالة/.test(await txt('smmt')), 'one row is enough when it is the amount', await txt('smmt'));
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[1500,0,0]' && J(m.v23) === '[2500,1,0]', 'the instalment is paid, the item is not, and no «together» mark is made', m);
  });

  // ================= a closed month =================
  await section('closed month: a paid item is still the same transfer', async () => {
    await fresh(); await wide();
    await grant([dad(2730, 28, '10:28', '10')]);
    const before = await snap();
    await openMer('علي محمد عريشي');
    const o = await opt('#sm3');
    ok(/هذا الشهر مقفل/.test(await lockNote()) && /اختاري «مسجّلة أصلاً»/.test(await lockNote()), 'the sheet says the month is closed and points to the entry that is recorded', await lockNote());
    ok(o.includes('d:i:0:تحويل بابا — 2,730') && !o.some(x => x.startsWith('i:0:')), 'the item with what was paid with it (230 and 2500) is offered as recorded; nothing can be ticked', o);
    await page.selectOption('#sm3', 'd:i:0');
    await page.click('#smok'); await page.waitForTimeout(300);
    ok(await snap() === before && (await pend()).length === 0, 'it is recorded as the same transfer and nothing changed');
  });

  // ================= a link that does the work by itself =================
  await section('link: the item with what is linked under it is ticked by itself and undo puts every cell back', async () => {
    await fresh(); await seedDad({ own: 1000, car: 1500 }); await ev(l => { smsD().links = [l]; save(); }, LK);
    await grant([]); await autoOn();
    await setMsgs([dad(2500, 3)]); await resume();
    const m = await dm();
    ok(J(m.v0) === '[1000,1,0]' && J(m.v23) === '[1500,1,1]', 'the item and the instalment were ticked by itself', m);
    const A = await alog();
    ok(A.length === 1 && A[0].t === 'item' && A[0].kids === 1 && A[0].xs === 0, 'one entry in the list she can undo from; it knows about the instalment', A);
    ok((await pend()).length === 0, 'the message is done');
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    const u = await dm();
    ok(J(u.v0) === '[1000,0,0]' && J(u.v23) === '[1500,0,0]', 'undo puts both cells back exactly as they were', u);
    ok((await pend()).length === 1, 'the message is back in the list');
  });

  await section('link: undo does not touch what she changed afterwards', async () => {
    await fresh(); await seedDad({ own: 1000, car: 1500 }); await ev(l => { smsD().links = [l]; save(); }, LK);
    await grant([]); await autoOn();
    await setMsgs([dad(2500, 3)]); await resume();
    await ev(() => { D.yrs[2026].m[11].v['23'] = [1600, 1, 1]; save(); });
    const before = await snap();
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(/تغيّرت بعد ما انضافت/.test(await toast()), 'she is told it changed since', await toast());
    ok(await snap() === before && (await alog()).length === 1, 'nothing was put back and the entry stays');
  });

  await section('link: a line linked under the item is ticked by itself and undone', async () => {
    await fresh(); await seedDad({ own: 1000, car: 0, lines: [{ n: 'قسط مؤقت', a: 1500 }] }); await ev(l => { smsD().links = [l]; save(); }, LK);
    await grant([]); await autoOn();
    await setMsgs([dad(2500, 3)]); await resume();
    ok(J((await dm()).v0) === '[1000,1,0]' && J(await lines()) === J([['قسط مؤقت', 1500, 1, 1]]), 'item and line are ticked', { v0: (await dm()).v0, l: await lines() });
    const A = await alog();
    ok(A.length === 1 && A[0].kids === 0 && A[0].xs === 1, 'the entry knows about the line', A);
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(J((await dm()).v0) === '[1000,0,0]' && J(await lines()) === J([['قسط مؤقت', 1500, 0, 0]]), 'undo unticks both', { v0: (await dm()).v0, l: await lines() });
  });

  await section('link: two equal lines under the item are both ticked and both undone', async () => {
    await fresh(); await seedDad({ own: 1000, car: 0, lines: [{ n: 'قسط مؤقت', a: 750 }, { n: 'قسط مؤقت', a: 750 }] }); await ev(l => { smsD().links = [l]; save(); }, LK);
    await grant([]); await autoOn();
    await setMsgs([dad(2500, 3)]); await resume();
    ok(J(await lines()) === J([['قسط مؤقت', 750, 1, 1], ['قسط مؤقت', 750, 1, 1]]), 'both lines are ticked', await lines());
    ok((await alog()).length === 1 && (await alog())[0].xs === 2, 'the entry knows about both', await alog());
    await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
    await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
    ok(J(await lines()) === J([['قسط مؤقت', 750, 0, 0], ['قسط مؤقت', 750, 0, 0]]) && J((await dm()).v0) === '[1000,0,0]', 'undo unticks both, not the first one twice', { l: await lines(), v0: (await dm()).v0 });
  });

  for (const [what, change] of [['its amount was changed', () => { const x = D.yrs[2026].m[11].x; x.filter(r => r[0] === 'قسط مؤقت')[0][1] = 800; }],
    ['it was renamed', () => { const x = D.yrs[2026].m[11].x; x.filter(r => r[0] === 'قسط مؤقت')[0][0] = 'قسط آخر'; }],
    ['it was unticked', () => { const x = D.yrs[2026].m[11].x; x.filter(r => r[0] === 'قسط مؤقت')[0][2] = 0; }],
    ['it was taken out from under the item', () => { const x = D.yrs[2026].m[11].x; x.filter(r => r[0] === 'قسط مؤقت')[0][10] = ''; }],
    ['it was ticked on its own, not with the item', () => { const x = D.yrs[2026].m[11].x; x.filter(r => r[0] === 'قسط مؤقت')[0][11] = 0; }],
    ['it was deleted', () => { const x = D.yrs[2026].m[11].x; x.splice(x.findIndex(r => r[0] === 'قسط مؤقت'), 1); }]]) {
    await section('link: undo is refused when a line under the item changed afterwards (' + what + ')', async () => {
      await fresh(); await seedDad({ own: 1000, car: 0, lines: [{ n: 'قسط مؤقت', a: 1500 }] }); await ev(l => { smsD().links = [l]; save(); }, LK);
      await grant([]); await autoOn();
      await setMsgs([dad(2500, 3)]); await resume();
      await ev(c => { (new Function('return ' + c))()(); save(); }, change.toString());
      const before = await snap();
      await ev(() => smsAutoSheet()); await page.waitForSelector('[data-sms-undo]');
      await page.click('[data-sms-undo="0"]'); await page.waitForTimeout(300);
      ok(/تغيّرت بعد ما انضافت/.test(await toast()), 'she is told it changed since', await toast());
      ok(await snap() === before && (await alog()).length === 1, 'nothing was put back, not even the item', { v0: (await dm()).v0 });
    });
  }

  await section('link: the item alone is ticked by itself, an amount in between waits', async () => {
    await fresh(); await seedDad({ own: 1000, car: 1500 }); await ev(l => { smsD().links = [l]; save(); }, LK);
    await grant([]); await autoOn();
    await setMsgs([dad(1800, 3, '10:20')]); await resume();
    ok((await alog()).length === 0 && (await pend()).length === 1 && J((await dm()).v0) === '[1000,0,0]', 'an amount that is neither the item nor the item with the instalment is not added by itself', { a: await alog(), p: await pend() });
    await openMer('علي محمد عريشي');
    ok(await val('sm3') === 'i:0', 'the item is chosen for her', await opt('#sm3'));
    ok(/ما تنطبق بنفسها هنا لأن: المبلغ ما يطابق البند لحاله ولا مع البنود المرتبطة تحته/.test(await sheet()), 'and the sheet says why', (await sheet()).slice(0, 700));
    await ev(() => closeSh());
    await setMsgs([dad(1800, 3, '10:20'), dad(1000, 3, '10:40')]); await resume();
    const m = await dm();
    ok(J(m.v0) === '[1000,1,0]' && J(m.v23) === '[1500,0,0]', 'the amount of the item alone ticks the item and leaves the instalment', m);
    ok((await alog()).length === 1 && (await alog())[0].kids === 0, 'and the entry has no linked items', await alog());
  });

  await section('link: 4000 is above what is done by itself, so it waits, and the sheet is ready', async () => {
    await fresh(); await seedDad({ own: 1500, car: 2500 }); await ev(l => { smsD().links = [l]; save(); }, LK);
    await grant([]); await autoOn();
    await setMsgs([dad(4000, 3)]); await resume();
    ok((await alog()).length === 0 && (await pend()).length === 1, 'nothing is added by itself above the limit', { a: await alog(), p: await pend() });
    await openMer('علي محمد عريشي');
    ok(await val('sm3') === 'i:0' && /ما تنطبق بنفسها هنا لأن: المبلغ أكبر من 3,000 ريال/.test(await sheet()), 'the item is chosen for her and the sheet says why it waits', (await sheet()).slice(0, 700));
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm();
    ok(J(m.v0) === '[1500,1,0]' && J(m.v23) === '[2500,1,1]', 'one tap ticks both', m);
    ok((await links()).length === 1, 'the link stays');
  });

  // ================= her pay period: the 4000 of 3 December on pay day 1 =================
  await section('pay day 1: the same transfer in the period she sees as «ديسمبر (راتب ديسمبر)»', async () => {
    await fresh();
    await ev(() => { D.pay = 1; save(); });
    await seedDad({ m: 12, own: 1500, car: 2500 });
    await grant([dad(4000, 3)]);
    await openMer('علي محمد عريشي');
    ok(/تنحسب في ديسمبر \(راتب ديسمبر\)/.test(await sheet()), 'the sheet says December, salary of December', (await sheet()).slice(0, 300));
    ok(await val('sm3') === 'i:0' && (await opt('#sm3')).includes('i:0:تحويل بابا — 4,000 (أساسي 1,500 + مرتبط 2,500)'), 'the item is chosen', await opt('#sm3'));
    await shot('sms-kids-4-her-period');
    await page.click('#smok'); await page.waitForTimeout(300);
    const m = await dm(12);
    ok(J(m.v0) === '[1500,1,0]' && J(m.v23) === '[2500,1,1]', 'December is ticked', m);
  });

  await section('the page keeps working: no errors, digits are Latin', async () => {
    await ready([dad(4000, 3)], () => seedDad({ own: 1500, car: 2500, lines: [{ n: 'قسط مؤقت', a: 100 }] }));
    await openMer('علي محمد عريشي');
    const sh = await sheet();
    ok(!/[٠-٩]/.test(sh), 'no Arabic-Indic digits on the sheet', sh.match(/[٠-٩]+/));
    ok(errs.length === 0, 'no page errors, console errors or network calls', errs);
  });

  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
