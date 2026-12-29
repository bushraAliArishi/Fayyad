// 1.19.1: the bank messages page in Settings is read top to bottom in the order it is used, the build that cannot read shows the two reading buttons
// switched off (with the reason), and the month's cleanup card has a way back to the messages. Driven in the real page with a fake phone bridge.
// What it proves: the order of the parts in each state (plain build, friends' edition, web page, permission not given, reading build with and without
// messages waiting); the switched-off buttons only in the owner's plain build; no horizontal scroll at 320 px; the long paragraph is folded and still holds
// its text; the shortcut on the cleanup card only where the app reads the messages, and it opens the same sheet as Settings.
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
  window.__toasts = [];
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
    readSms: function (since, senders, max) {
      if ((sessionStorage.getItem('__smsperm') || 'denied') !== 'granted') return '[]';
      var all = JSON.parse(sessionStorage.getItem('__sms') || '[]');
      return JSON.stringify(all.filter(function (m) { return m.d > +since && /[A-Za-z\u0600-\u06FF]/.test(m.a); }).sort(function (x, y) { return y.d - x.d; }).slice(0, +max || 600));
    }
  };
}

(async () => {
  const br = await chromium.launch();
  const mk = async (bridge) => {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
    if (bridge) await ctx.addInitScript(fakeBridge);
    await ctx.addInitScript(require('./nofold.js'));
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(NOW));
    return page;
  };
  let page = await mk(true);
  const errs = [];
  const watch = p => {
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    p.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    p.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
  };
  watch(page);

  const ev = (f, a) => page.evaluate(f, a);
  const text = () => ev(() => document.body.innerText);
  const section = async (name, fn) => { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; const e0 = errs.length; try { await fn(); } catch (e) { fails++; console.log('FAIL ' + name + ' threw: ' + e.message.split('\n')[0]); } if (errs.length > e0) { fails++; console.log('FAIL ' + name + ' raised errors', errs.slice(e0)); } };
  const goTab = require('./nav.js')(page, 150);
  const fresh = async perm => {
    await page.clock.setFixedTime(new Date(NOW));
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await ev(p => sessionStorage.setItem('__smsperm', p), perm); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(300);
  };
  const toSms = async () => { await goTab('g', '#smst'); await page.waitForSelector('#smst'); await page.waitForTimeout(200); };
  const has = id => ev(i => !!document.getElementById(i), id);
  /* true when the ids appear in the page in this order */
  const inOrder = ids => ev(l => { let prev = null; for (const i of l) { const e = document.getElementById(i); if (!e) return 'missing ' + i; if (prev && !(prev.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)) return i + ' is not after ' + prev.id; prev = e; } return true; }, ids);
  const wide = () => ev(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const msg = (d, b) => ({ a: 'AlRajhiBank', d: T(d), b });
  const MSGS = [msg('2026-12-01T12:00:00', 'Purchase SAR 41.25 at HALA MARKET card ending 4417'), msg('2026-12-02T09:00:00', 'Purchase SAR 14.35 at COFFEE A card ending 4417')];
  const grant = async m => { await ev(x => { sessionStorage.setItem('__sms', JSON.stringify(x)); sessionStorage.setItem('__smsperm', 'granted'); }, m); await ev(() => window.__smsChanged()); await page.waitForTimeout(300); };

  await section('the build that cannot read messages (the owner\'s plain build)', async () => {
    await fresh('unavailable'); await toSms();
    const t = await text();
    ok(t.includes('هذي النسخة ما تقرا الرسائل لحالها') && t.includes('مشاركة'), 'the page says so and still lists the two ways in');
    ok((await has('smgo0')) && (await has('smrb0')), 'both reading buttons are drawn');
    ok(await ev(() => document.getElementById('smgo0').disabled && document.getElementById('smrb0').disabled && document.getElementById('smgo0').getAttribute('aria-describedby') === 'smoff'), 'and both are switched off, pointing at the reason');
    ok(!(await has('smgo')) && !(await has('smrb')) && !(await has('smask')) && !(await has('smmode')), 'the real buttons and the controls of the reader are not there');
    ok(t.includes('Fayyad-SMS'), 'the reason names the file that can read');
    ok(await inOrder(['smst', 'smgo0', 'smrb0', 'smoff', 'smpt', 'smpa']) === true, 'order: state, the two switched-off buttons, the reason, then the paste box', await inOrder(['smst', 'smgo0', 'smrb0', 'smoff', 'smpt', 'smpa']));
    ok(await ev(() => { const ol = document.querySelector('#sg-sms ol'), p = document.getElementById('smpt'); return !!ol && !!(ol.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'the steps come before the paste box');
    await ev(() => { document.getElementById('smpt').value = 'Purchase SAR 21.00 at PLAIN SHOP card ending 1234 On 02/12/26 11:00'; document.getElementById('smpa').click(); });
    await page.waitForTimeout(200);
    ok((await ev(() => document.getElementById('smout').innerText)).includes('PLAIN SHOP'), 'the paste box still works');
    await page.setViewportSize({ width: 320, height: 700 }); await page.waitForTimeout(200);
    ok(await wide() <= 0, 'no horizontal scroll at 320 px');
    await page.setViewportSize({ width: 390, height: 844 });
  });

  await section('the friends\' edition', async () => {
    await fresh('unavailable');
    await ev(() => { window.ONB = { start: function () {} }; go('m'); });
    await page.waitForTimeout(150);
    await toSms();
    ok(!(await has('smgo0')) && !(await has('smrb0')) && !(await has('smoff')), 'no switched-off buttons (that edition never reads messages)');
    const t = await text();
    ok(t.includes('هذي النسخة ما تقرا الرسائل لحالها') && !t.includes('Fayyad-SMS') && (await has('smpt')), 'it still explains the two ways in, never names the other file, and keeps the paste box');
  });

  await section('the web page (no phone bridge)', async () => {
    const p2 = await mk(false); watch(p2);
    await p2.goto(PAGE); await p2.waitForSelector('#app .card'); await p2.waitForTimeout(300);
    await require('./nav.js')(p2, 150)('g', '#smst'); await p2.waitForSelector('#smst'); await p2.waitForTimeout(200);
    const r = await p2.evaluate(() => ({ t: document.body.innerText, g0: !!document.getElementById('smgo0'), pt: !!document.getElementById('smpt'), ask: !!document.getElementById('smask') }));
    ok(r.t.includes('تشتغل داخل تطبيق الأندرويد فقط') && r.pt && !r.g0 && !r.ask, 'only the paste way, no buttons that need the phone');
    ok(r.t.includes('إدخال رسالة البنك'), 'the block is named for what it does');
    await p2.context().close();
  });

  await section('permission declared but not given', async () => {
    await fresh('denied'); await toSms();
    ok(await inOrder(['smst', 'smask', 'smopen', 'smpt']) === true, 'order: state, the allow button, the app-info help, then the paste box', await inOrder(['smst', 'smask', 'smopen', 'smpt']));
    ok(!(await has('smgo0')) && !(await has('smgo')) && !(await has('smrb')), 'no reading buttons yet, switched on or off');
    ok((await text()).includes('ما فيه إذن لقراءة الرسائل.'), 'the state is said plainly');
  });

  await section('the reading build with messages waiting', async () => {
    await fresh('denied'); await grant(MSGS); await toSms();
    const n = await ev(() => D.sms.pend.length);
    ok(n >= 1, 'setup: the scan left messages waiting', n);
    ok(await inOrder(['smst', 'smrev', 'smgo', 'smrb', 'smmode', 'smrng', 'smauto', 'smmi', 'smpt']) === true, 'order: state, review, scan, rebuild, then the reader\'s settings, own accounts and the paste box', await inOrder(['smst', 'smrev', 'smgo', 'smrb', 'smmode', 'smrng', 'smauto', 'smmi', 'smpt']));
    ok((await ev(() => document.getElementById('smrb').textContent.trim())) === 'إرجاع مصاريف الفترة من الرسائل', 'the rebuild button keeps its name');
    ok(await ev(() => document.getElementById('smrb').parentElement.nextElementSibling.innerText.includes('تنظيف الشهر')), 'and the line under it still says when to use it');
    ok(!(await has('smgo0')) && !(await has('smrb0')), 'no switched-off buttons where the app can read');
    ok(await ev(() => document.getElementById('smgo').className === 'bt g'), 'with something waiting, the review button is the main one and the scan is the quiet one');
    const d = await ev(() => { const e = document.querySelector('#sg-sms details'); return e ? { open: e.open, t: e.textContent } : null; });
    ok(!!d && d.open === false && d.t.includes('ربطتيها') && d.t.includes('ينتظر مراجعتك'), 'the long paragraph about the clear operations is folded and still holds its text', d);
    ok((await text()).includes('الواضحة: شراء بالريال من متجر له اسم'), 'its first sentence stays on screen');
    await page.click('#smgo'); await page.waitForTimeout(300);
    ok((await ev(() => document.getElementById('smst').innerText)).length > 0 && await inOrder(['smst', 'smgo', 'smrb']) === true, 'pressing the scan keeps the state line (now the result) above the buttons');
    await page.setViewportSize({ width: 320, height: 700 }); await page.waitForTimeout(200);
    ok(await wide() <= 0, 'no horizontal scroll at 320 px');
    await page.setViewportSize({ width: 390, height: 844 });
  });

  await section('the reading build with nothing waiting', async () => {
    await fresh('denied'); await grant([]); await toSms();
    ok(!(await has('smrev')) && (await ev(() => document.getElementById('smgo').className === 'bt')), 'no review button, and the scan is the main button');
    await ev(() => { const s = smsD(); s.mode = 'pick'; s.senders = []; save(); render(); });
    await page.waitForTimeout(200);
    ok((await has('smpick')) && !(await has('smrb')), 'choosing banks by hand with none chosen: the pick button is shown and the rebuild is not');
  });

  await section('the cleanup card on the month page', async () => {
    const card = async perm => { await fresh(perm); if (perm === 'granted') await grant(MSGS); await ev(() => go('m')); await page.waitForSelector('#clbox'); await page.waitForTimeout(200); };
    await card('granted');
    ok(await ev(() => !!document.querySelector('#clbox [data-cl-go]')) && (await ev(() => (document.querySelector('#clbox [data-cl-sms]') || {}).textContent || '')).startsWith('إرجاع مصاريف '), 'where messages are read: the cleanup button and the way back to the messages are both there');
    await page.click('#clbox [data-cl-sms]'); await page.waitForSelector('#smrbn');
    ok((await ev(() => document.getElementById('shb').innerText)).includes('إرجاع مصاريف الفترة'), 'the shortcut opens the same sheet as Settings');
    await ev(() => closeSh());
    await card('denied');
    ok(!(await ev(() => !!document.querySelector('#clbox [data-cl-sms]'))) && !!(await ev(() => document.querySelector('#clbox [data-cl-go]'))), 'permission not given: no shortcut');
    await card('unavailable');
    ok(!(await ev(() => !!document.querySelector('#clbox [data-cl-sms]'))) && !!(await ev(() => document.querySelector('#clbox [data-cl-go]'))), 'plain build: no shortcut');
  });

  ok(!errs.some(e => e.startsWith('network:')), 'the page made no network requests of its own', errs.filter(e => e.startsWith('network:')));
  const allErr = errs.filter(e => !e.startsWith('network:'));
  ok(allErr.length === 0, 'no JavaScript errors in the whole run', allErr);
  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });
