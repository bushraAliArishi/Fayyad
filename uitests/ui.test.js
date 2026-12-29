// Drives the real app page (assets/www/index.html) in Chromium with a fake SPNative bridge.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const PAGE = 'file:///home/claude/fayyad-app/work/assets/www/index.html';
const SAUDI = fs.readFileSync(path.join(__dirname, 'fixtures/saudi.ics'), 'utf8');
const MUSLIM = fs.readFileSync(path.join(__dirname, 'fixtures/muslim.ics'), 'utf8');
const MKFX = {};
for (const [k, f] of [['gold', 'gold-spot.json'], ['silver', 'silver-spot.json'], ['gc', 'yahoo-gc.json'], ['si', 'yahoo-si.json'],
  ['news-gold', 'news-gold.xml'], ['news-evil', 'news-evil.xml'], ['news-empty', 'news-empty.xml'], ['news-broken', 'news-broken.xml']]) MKFX[k] = fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
const SHOTS = path.join(__dirname, 'shots');
const NOW = '2026-12-03T10:00:00+03:00';

const ST = {};
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

function fakeBridge(fx) {
  // 1.19.0: the opening film (the setting «شاشة الافتتاح» = 'o', never) is off in every suite that uses this bridge, so that the film does not cover the page under test; splash.ui.test.js turns it on itself
  var KEY = '__fakedb';
  function db() { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  // the film reads its setting the way the page does: from the bridge's database when there is a bridge (the phone has no browser storage), else from localStorage
  try { var d0 = db(); if (!Object.prototype.hasOwnProperty.call(d0, 'sp26spl')) { d0.sp26spl = 'o'; sessionStorage.setItem(KEY, JSON.stringify(d0)); } } catch (e) { /* no storage here */ }
  window.__toasts = []; window.__fetches = []; window.__sched = null; window.__schedN = 0;
  window.SPNative = {
    dbGet: function (k) { var d = db(); return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
    dbSet: function (k, v) { if (!/^[a-z0-9_.-]{1,40}$/.test(k) || v.length > 1500000) return false; var d = db(); d[k] = v; sessionStorage.setItem(KEY, JSON.stringify(d)); return true; },
    scheduleReminders: function (j) { window.__sched = JSON.parse(j); window.__schedN++; },
    notifStatus: function () { return sessionStorage.getItem('__notif') || 'granted'; },
    requestNotifPermission: function () { window.__askN = (window.__askN || 0) + 1; },
    testNotification: function () { window.__test = (window.__test || 0) + 1; },
    fetchText: function (id, url) {
      window.__fetches.push(url);
      var mode = sessionStorage.getItem('__fetchMode') || 'ok';
      setTimeout(function () {
        if (mode !== 'ok') return window.__fetchDone(id, false, '');
        window.__fetchDone(id, true, url.indexOf('saudiarabian') >= 0 ? fx.saudi : fx.muslim);
      }, 30);
    },
    openUrl: function (u) { window.__opened = u; },
    // the phone's HTTP bridge: same address rules as HttpPolicy.java; answers come from fixtures, steered through sessionStorage
    httpGet: function (id, url) {
      window.__http = (window.__http || []).concat([url]);
      var POL = [/^https:\/\/api\.gold-api\.com\/price\/(XAU|XAG)$/, /^https:\/\/query[12]\.finance\.yahoo\.com\/v8\/finance\/chart\/(GC=F|SI=F)\?range=(5d|1mo|3mo)&interval=1d$/,
        /^https:\/\/news\.google\.com\/rss\/search\?q=[A-Za-z0-9%._~+-]{1,450}&hl=ar&gl=SA&ceid=SA:ar$/];
      if (!POL.some(function (r) { return r.test(url); })) {
        window.__httpDenied = (window.__httpDenied || []).concat([url]);
        setTimeout(function () { window.__httpDone(id, 0, ''); }, 5); return;
      }
      var mode = sessionStorage.getItem('__httpMode') || 'ok', delay = +(sessionStorage.getItem('__httpDelay') || 25), m;
      setTimeout(function () {
        if (mode === 'fail') return window.__httpDone(id, 0, '');
        if ((m = /\/price\/(XAU|XAG)$/.exec(url))) {
          var o = JSON.parse(m[1] === 'XAU' ? fx.mk.gold : fx.mk.silver), px = sessionStorage.getItem('__' + m[1]);
          if (px) o.price = +px;
          o.updatedAt = new Date(Date.now() - +(sessionStorage.getItem('__srcAge') || 20000)).toISOString();
          return window.__httpDone(id, 200, JSON.stringify(o));
        }
        if (/chart\/(GC|SI)=F/.test(url)) {
          if (sessionStorage.getItem('__yh') === 'fail') return window.__httpDone(id, 0, '');
          return window.__httpDone(id, 200, /GC=F/.test(url) ? fx.mk.gc : fx.mk.si);
        }
        var nf = sessionStorage.getItem('__news') || 'gold';
        window.__newsQ = decodeURIComponent(url.split('q=')[1].split('&')[0]);
        if (nf === 'fail') return window.__httpDone(id, 0, '');
        return window.__httpDone(id, 200, fx.mk['news-' + nf]);
      }, delay);
    },
    exportBackup: function (n, j) { window.__export = [n, j]; return 'تم حفظ النسخة في مجلد التنزيلات: ' + n; },
    pickBackup: function () { setTimeout(function () { window.__backupPicked(sessionStorage.getItem('__pick')); }, 20); },
    isDark: function () { return sessionStorage.getItem('__dark') === '1'; },
    version: function () { return '1.0.0'; },
    toast: function (s) { window.__toasts.push(String(s)); },
    haptic: function (k) { window.__haptics = (window.__haptics || []).concat([k]); },
    openAppSettings: function () { window.__openedSettings = 1; },
    smsStatus: function () { return sessionStorage.getItem('__smsperm') || 'denied'; },
    requestSms: function () { window.__smsAsk = (window.__smsAsk || 0) + 1; },
    takeShared: function () { var t = sessionStorage.getItem('__shared') || ''; sessionStorage.removeItem('__shared'); return t; },
    openAppInfo: function () { window.__openedInfo = (window.__openedInfo || 0) + 1; },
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
  await ctx.addInitScript(fakeBridge, { saudi: SAUDI, muslim: MUSLIM, mk: MKFX }); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });

  const ev = (f, a) => page.evaluate(f, a);
  const dbState = () => ev(() => JSON.parse(sessionStorage.getItem('__fakedb') || '{}'));
  const text = () => ev(() => document.body.innerText);
  const shot = async n => { await page.waitForTimeout(1000); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const section = async (name, fn) => { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; const e0 = errs.length; try { await fn(); } catch (e) { fails++; console.log('FAIL ' + name + ' threw: ' + (process.env.STACK ? e.message : e.message.split('\n')[0]) + (process.env.STACK ? '\n' + e.stack.split('\n').filter(l => /ui\.test\.js/.test(l)).slice(0, 3).join('\n') : '')); } if (errs.length > e0) { fails++; console.log('FAIL ' + name + ' produced errors', errs.slice(e0)); } };
  const goTab = require('./nav.js')(page, 120);
  // the app focuses the name field 30ms after a sheet opens; let that settle so typed text goes where intended
  // the tab change slides cards in; measure the page width after that animation has settled
  const settledWide = async () => { await page.waitForTimeout(500); return ev(() => document.documentElement.scrollWidth - window.innerWidth); };
  const sheetUp = async sel => { await page.waitForSelector(sel); await page.waitForTimeout(90); };
  const fab = async () => { await page.click('#fab', { force: true }); await page.waitForTimeout(80); };
  const K = (y, b) => y * 12 + b - 1, NOWK = K(2026, 11);
  const goM = async b => { await ev(x => go('m', x), b); await page.waitForTimeout(120); };
  // press and hold a hold-to-confirm button (900 ms fill + 300 ms for the check) with a real pointer, then let go
  const hold = async (sel, ms) => {
    const el = page.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(80);
    const b = await el.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
    await page.waitForTimeout(ms || 1050); await page.mouse.up(); await page.waitForTimeout(450);
  };

  // ---------- 0. her own data on the first run, closed months ----------
  await section('her data and closed months', async () => {
    await page.goto(PAGE);
    await page.waitForSelector('#app .card');
    await page.waitForTimeout(300);
    const a = await ev(() => ({ cur: D.cur, M, yrs: Object.keys(D.yrs).join(), items: D.yrs[2026].items.length, fxs: D.fxs, sal: msal(M), title: document.querySelector('.hd h1').textContent, dad: D.yrs[2026].m[11].v['0'], car: D.yrs[2026].m[11].v['23'], ex: D.yrs[2026].m[11].x.map(q => q[0]).join('|'), hist: Object.keys(H).join(), sal25: SAL[2025], y27: (() => { const k = S; S = D.yrs[2027]; const r = rows(1).filter(o => o.a).length; S = k; return r; })() }));
    ok(a.cur === 2026 && a.M === 11 && /2026/.test(a.title), 'first run opens her December page (pay period 26 Nov)', a);
    ok(a.items === 24 && a.fxs.length === 1 && a.fxs[0].a === 7650 && a.sal === 7650, 'her 24 items and 7,650 salary are in', a);
    ok(a.dad[0] === 1696 && a.car[0] === 2500 && a.ex === 'aziz|tamara abod', 'December numbers come from her sheet (Dad 4,196 incl. car 2,500)', a);
    ok(a.yrs === '2026,2027' && a.y27 > 5, 'next year already exists and carries her regular amounts', a);
    ok(a.hist === '2024,2025' && a.sal25 === 7200, 'her 2024-2025 sheets are kept as history', a);
    const lk = await ev(() => [1, 5, 10, 11, 12].map(b => fxLocked(2026, b)).join());
    ok(lk === 'true,true,true,false,false', 'months 1-10 are closed, December and January are open', lk);
    const chip = await ev(() => [...document.querySelectorAll('#chips .chip')].map(c => c.querySelector('svg.ic') ? 1 : 0).join(''));
    ok(chip === '111111111100', 'closed months show a lock on their chips', chip);
    await shot('11-her-december');
    for (const v of ['s', 'o', 'p', 'e', 'f', 'g']) {
      await goTab(v);
      const t = await text();
      ok(!/NaN|undefined|Infinity/.test(t), 'her data: tab ' + v + ' has no NaN/undefined');
      ok((await settledWide()) <= 0, 'her data: tab ' + v + ' has no horizontal scroll');
      if (v === 's') await shot('14-her-analysis');
    }
    await goTab('m');

    // a closed month: look, but no edit / no delete
    await ev(() => go('m', 5)); await page.waitForTimeout(150);
    const before = await ev(() => JSON.stringify(D.yrs[2026]));
    ok((await text()).includes('مقفل'), 'closed month says it is closed');
    await page.click('[data-t="0|0"]'); await page.waitForTimeout(100);
    ok(await ev(() => !!document.getElementById('fxt')), 'tapping a check in a closed month explains why nothing happened');
    await page.click('[data-e="0|0"]'); await page.waitForTimeout(150);
    ok(await ev(() => !document.getElementById('sh').classList.contains('on')), 'tapping an item in a closed month does not open the editor');
    await page.click('[data-in="1"]'); await page.waitForTimeout(150);
    ok(await ev(() => !document.getElementById('sh').classList.contains('on')), 'income of a closed month can not be edited');
    ok((await ev(() => JSON.stringify(D.yrs[2026]))) === before, 'nothing changed in the data');
    await shot('12-her-closed-month');

    // adding to a closed month is allowed; it is saved as paid and is closed too
    const n0 = await ev(() => D.yrs[2026].m[5].x.length), paid0 = await ev(() => tot(5).paid);
    if (process.env.DIAG) console.log('DIAG fab', JSON.stringify(await ev(() => { const f = document.getElementById('fab'), r = f.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { cls: f.className, disp: getComputedStyle(f).display, op: getComputedStyle(f).opacity, tr: getComputedStyle(f).transform, rect: [r.x, r.y, r.width, r.height].map(Math.round), top: e && (e.tagName + '#' + e.id + '.' + e.className), vw: innerWidth, vh: innerHeight, V, hash: location.hash, sh: document.getElementById('sh').className, scr: scrollY }; })));
    await fab();
    if (process.env.DIAG) console.log('DIAG after', JSON.stringify(await ev(() => ({ sh: document.getElementById('sh').className, f1: !!document.getElementById('f1'), toast: (document.getElementById('fxt') || {}).textContent, sheet: document.getElementById('sh').innerText.slice(0, 120) }))));
    const modes = await ev(() => [...document.querySelectorAll('#f4 option')].map(o => o.value).join());
    ok(modes === '0', 'adding in a closed month offers "this month only" and nothing else', modes);
    ok((await text()).includes('الشهر مقفل'), 'the add sheet says the month is closed');
    await page.fill('#f1', 'عزيمة'); await page.fill('#f2', '120'); await page.click('#fs'); await page.waitForTimeout(150);
    const nx = await ev(() => D.yrs[2026].m[5].x.slice(-1)[0]);
    ok(await ev(() => D.yrs[2026].m[5].x.length) === n0 + 1 && nx[0] === 'عزيمة' && nx[1] === 120 && nx[2] === 1, 'new entry is saved in the closed month as paid', nx);
    ok(await ev(() => tot(5).paid) === paid0 + 120, 'it counts in that month');
    const lastIdx = n0;
    await page.click('[data-e="1|' + lastIdx + '"]'); await page.waitForTimeout(150);
    ok(await ev(() => !document.getElementById('sh').classList.contains('on')), 'the entry just added is closed as well (no edit, no delete)');

    // December is open: toggle, edit, add, delete
    await ev(() => go('m', 11)); await page.waitForTimeout(150);
    ok(await ev(() => !$('app').classList.contains('lkm') && !document.querySelector('#app .card b').textContent.includes('مقفل')), 'December has no closed banner');
    await ev(() => { const t = document.getElementById('fxt'); if (t) t.remove(); });
    const p0 = await ev(() => D.yrs[2026].m[11].v['1'][1]);
    await page.click('[data-t="0|1"]'); await page.waitForTimeout(100);
    ok((await ev(() => D.yrs[2026].m[11].v['1'][1])) !== p0 && !(await ev(() => !!document.getElementById('fxt'))), 'December: check toggles');
    await page.click('[data-e="0|1"]'); await sheetUp('#f2');
    await page.fill('#f2', '450'); await page.click('#fs'); await page.waitForTimeout(150);
    ok((await ev(() => D.yrs[2026].m[11].v['1'][0])) === 450, 'December: amount can be edited');
    ok((await ev(() => D.yrs[2026].m[5].v['1'][0])) === 517 && (await ev(() => D.yrs[2026].m[1].v['1'][0])) === 580, 'earlier months of the same item stay as they were');
    await fab();
    const modes2 = await ev(() => [...document.querySelectorAll('#f4 option')].map(o => o.value).join());
    ok(modes2 === '1,2,0', 'December add sheet offers all three choices', modes2);
    await page.fill('#f1', 'مؤقت'); await page.fill('#f2', '30'); await page.selectOption('#f4', '0'); await page.click('#fs'); await page.waitForTimeout(150);
    const xi = await ev(() => D.yrs[2026].m[11].x.length - 1);
    await page.click('[data-e="1|' + xi + '"]'); await sheetUp('#fd');
    await page.click('#fd'); await page.click('#fd'); await page.waitForTimeout(150);
    ok((await ev(() => D.yrs[2026].m[11].x.map(q => q[0]).join('|'))) === 'aziz|tamara abod', 'December: an entry can be deleted');

    // deleting a regular item that has amounts in closed months keeps those months intact
    const gym = await ev(() => ({ m5: D.yrs[2026].m[5].v['13'][0], m12: D.yrs[2026].m[12].v['13'][0] }));
    await page.click('[data-e="0|13"]'); await sheetUp('#fd');
    await page.click('#fd'); await page.click('#fd'); await page.waitForTimeout(150);
    const del = await ev(() => { const g = (y, m) => { const k = S; S = D.yrs[y]; const r = rows(m).some(o => o.k == '13'); S = k; return r; }; return { m5: g(2026, 5), m11: g(2026, 11), m12: g(2026, 12), y27: g(2027, 1), amt5: D.yrs[2026].m[5].v['13'][0], rt: D.yrs[2026].items.find(i => i.id == '13').rt }; });
    ok(del.m5 && !del.m11 && !del.m12 && !del.y27 && del.amt5 === gym.m5 && del.rt === NOWK, 'deleted item disappears from December on but stays in closed months', del);

    // the Fixed page only works from the current month, and old salary history is closed
    await goTab('f');
    ok((await ev(() => document.querySelectorAll('[data-fx-sd]').length)) === 0, 'the salary she started with (closed month) can not be deleted');
    await page.click('[data-fx-sal]'); await sheetUp('#fxs');
    const so = await ev(() => { const o = [...document.querySelectorAll('#fxf option')]; return [o.length, o[0].value, o[0].textContent]; });
    ok(so[1] === String(NOWK) && /الحالي/.test(so[2]), 'month choices start from the current month', so);
    await page.click('#fxx');

    // turn an ordinary item into a fixed one
    await goM(11);
    await page.click('[data-e="0|1"]'); await sheetUp('#f11');
    await page.click('#f11'); await page.waitForTimeout(150);
    const pr = await ev(() => { const g = (y, b) => { const c = D.yrs[y].m[b].v['1']; return c ? c[0] : null; }; return { fx: !!D.yrs[2026].items.find(i => i.id == '1').fx, tl: JSON.stringify(D.fxt['1']), dec: g(2026, 11), jan: g(2026, 12), feb: g(2027, 1), dec27: g(2027, 12), nov: g(2026, 10) }; });
    ok(pr.fx && pr.dec === 450 && pr.jan === 700 && pr.feb === 450 && pr.dec27 === 450 && pr.nov === 700, 'ordinary item becomes fixed: same amount in every later month, paid or earlier months untouched', pr);
    await goTab('f');
    ok((await text()).includes('فاتورة STC') && (await text()).includes('مجموع الثوابت'), 'it appears on the Fixed page');
    await shot('13-her-fixed');

    // v1.3.2: the start month of an installment is open to every month; the ones that already passed are marked and saved as paid
    await goTab('p'); await fab();
    const po = await ev(() => [...document.querySelectorAll('#p6 option')].map(o => o.value).join());
    ok(po === '1,2,3,4,5,6,7,8,9,10,11,12', 'a new installment can start from any month', po);
    const pl = await ev(() => [...document.querySelectorAll('#p6 option')].map(o => /\(فات\)/.test(o.textContent)).join());
    ok(pl === 'true,true,true,true,true,true,true,true,true,true,false,false', 'months that already passed are marked, the current and later ones are not', pl);
    ok((await ev(() => document.getElementById('p6').value)) === '11', 'the form still opens on the current month');
    await page.fill('#p3', 'جهاز'); await page.fill('#p4', '100'); await page.fill('#p5', '4');
    await ev(() => { const s = document.getElementById('p6'); s.value = '9'; s.onchange(); });
    ok((await ev(() => document.getElementById('pv').textContent)).includes('تبدين من شهر فات'), 'choosing a passed month shows a note about it');
    const xs0 = await ev(() => [9, 10, 11, 12].map(b => D.yrs[2026].m[b].x.length));
    await page.click('#ps'); await page.waitForTimeout(250);
    const pe = await ev(() => [9, 10, 11, 12].map(b => { const q = D.yrs[2026].m[b].x.slice(-1)[0]; return q[7] + ':' + q[2] + ':' + q[1]; }));
    ok(pe.join() === '1/4:1:100,2/4:1:100,3/4:0:100,4/4:0:100', 'installments in passed months are saved as paid, the rest are not', pe);
    ok(JSON.stringify(await ev(() => [9, 10, 11, 12].map(b => D.yrs[2026].m[b].x.length))) === JSON.stringify(xs0.map(n => n + 1)), 'one entry per month, nothing else touched');
    await page.waitForSelector('.card');
    ok((await text()).includes('2/4'), 'the installments page counts the two paid ones');
    await ev(() => { go('m', 9); });
    await page.waitForTimeout(150);
    ok(await ev(() => document.getElementById('app').classList.contains('lkm')), 'that month is still closed (no edit or delete)');
    await goTab('p');

    // "restore sheet data" brings her original data back (two taps)
    await goTab('g', '#rh'); await page.waitForSelector('#rh');
    await page.click('#rh');
    ok(await ev(() => !!D.fxt['1'] && !!D.yrs[2026].items.find(i => i.id == '13').rt), 'first tap alone changes nothing');
    await page.click('#rh'); await page.waitForTimeout(250);
    const rs0 = await ev(() => ({ items: D.yrs[2026].items.length, stc: D.yrs[2026].m[11].v['1'][0], fxt: Object.keys(D.fxt).length, rt: D.yrs[2026].items.filter(i => i.rt != null).length, M }));
    ok(rs0.items === 24 && rs0.stc === 400 && rs0.fxt === 0 && rs0.rt === 0 && rs0.M === 11, 'restore sheet data brings her original numbers back', rs0);

    // start over wipes everything (two taps) and the rest of the suite runs from an empty database
    await goTab('g', '#rs'); await page.waitForSelector('#rs');
    await page.click('#rs'); await page.click('#rs'); await page.waitForTimeout(200);
    const e0 = await ev(() => ({ items: D.yrs[2026].items.length, fxs: D.fxs.length, fxt: Object.keys(D.fxt).length }));
    ok(e0.items === 0 && e0.fxs === 0 && e0.fxt === 0, 'start over gives an empty database', e0);
  });

  // ---------- 0b. bank messages: permission, picking banks, review, closed months, paste ----------
  await section('bank messages', async () => {
    const T = d => new Date(d + '+03:00').getTime();
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(300);
    const am = await ev(() => { const Y = D.yrs[2026], d = Y.m[11]; const c = Y.items.filter(i => !String(i.id).startsWith('ev_')).map(i => ({ id: i.id, n: i.n, a: (d.v[i.id] || [0, 0])[0], p: (d.v[i.id] || [0, 0])[1] })).filter(x => x.a > 0 && !x.p); return c.filter(x => c.filter(y => y.a === x.a).length === 1)[0]; });
    ok(!!am, 'there is an unpaid December item with a unique amount to match against', am);
    const MSGS = [
      { a: 'SNB-AlAhli', d: T('2026-12-02T18:30:00'), b: 'POS Purchase Amount 62.50 SAR At Panda By Credit Card **1234 (Apple Pay) On 02/12/26 18:30 Remaining limit 5000.00 SAR' },
      { a: 'AlRajhiBank', d: T('2026-12-01T14:20:00'), b: 'شراء عبر نقاط البيع\nبطاقة: 1234 ; مدى\nمن: STARBUCKS\nمبلغ: SAR 25.00\nفي: 01-12-26 14:20' },
      { a: 'AlRajhiBank', d: T('2026-12-01T14:25:00'), b: 'Your OTP is 123456 for purchase of SAR 250.00. Do not share it.' },
      { a: '+966500000000', d: T('2026-12-02T09:00:00'), b: 'Purchase SAR 10.00 at X' },
      { a: 'Mom', d: T('2026-12-02T12:00:00'), b: 'see you at 5' },
      { a: 'SNB-AlAhli', d: T('2026-12-02T19:00:00'), b: 'Purchase SAR ' + am.a.toFixed(2) + ' at SOME SHOP card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-11-10T11:00:00'), b: 'شراء عبر نقاط البيع\nمن: JARIR\nمبلغ: SAR 120.00\nبطاقة: 1234' },
      { a: 'SNB-AlAhli', d: T('2026-12-02T08:00:00'), b: 'Incoming transfer SAR 300.00 from Sara' },
      { a: 'SNB-AlAhli', d: T('2026-11-26T09:00:00'), b: 'Salary credited to your account SAR 7,650.00 from AMAMI' }
    ];
    await ev(m => sessionStorage.setItem('__sms', JSON.stringify(m)), MSGS);

    // permission and help
    await goTab('g', '#smask'); await page.waitForSelector('#smask');
    let t = await text();
    ok(t.includes('رسائل البنك') && t.includes('تفعيل قراءة الرسائل'), 'settings has the bank messages section with an enable button');
    ok(t.includes('السماح بالإعدادات المقيّدة'), 'the restricted-settings help is shown while the permission is missing');
    await page.click('#smask'); ok(await ev(() => window.__smsAsk) === 1, 'the enable button asks Android for the permission');
    await page.click('#smopen'); ok(await ev(() => window.__openedInfo) === 1, 'the help button opens the app info screen');
    ok((await ev(() => NAT.readSms(0, null, 50))).length === 0, 'nothing is read while the permission is missing');
    ok(await ev(() => { const o = NAT.ok; NAT.ok = false; const h = smsSettingsHtml(); NAT.ok = o; return h.includes('الأندرويد') && h.includes('smpa') && !h.includes('smask'); }), 'in a plain browser the section only offers pasting');

    // permission granted -> every bank is followed at once (default mode), no picker
    await ev(() => sessionStorage.setItem('__smsperm', 'granted'));
    await ev(() => window.__smsChanged());
    await page.waitForTimeout(250);
    const d0 = await ev(() => ({ mode: D.sms.mode, pend: D.sms.pend.length, sheet: document.getElementById('sh').classList.contains('on'), known: D.sms.known.slice().sort().join(), toast: !!document.getElementById('fxt') }));
    ok(d0.mode === 'all' && d0.pend === 5 && !d0.sheet, 'granting the permission follows every bank at once: 5 suggestions and no picker', d0);
    ok(d0.known === 'AlRajhiBank,SNB-AlAhli', 'only senders that sent money messages are remembered (no phone numbers, no chats)', d0.known);
    ok(d0.toast, 'a toast says how many were found');

    // hand-pick mode still exists
    await goTab('g', '#smmode'); await page.waitForSelector('#smmode');
    t = await text();
    ok(t.includes('مفعّلة ✓ تتابع كل البنوك') && !(await ev(() => !!document.getElementById('smpick'))), 'settings says every bank is followed and hides the picker button');
    await page.selectOption('#smmode', 'pick'); await sheetUp('#smsv');
    t = await ev(() => document.getElementById('shb').innerText);
    ok(t.includes('SNB-AlAhli') && t.includes('AlRajhiBank'), 'the picker lists the banks that send money messages', t);
    ok(!t.includes('+966') && !t.includes('Mom'), 'personal numbers and chats are not listed');
    const pre = await ev(() => [...document.querySelectorAll('#shb [data-smn]')].map(c => c.checked));
    ok(pre.length === 2 && pre.every(Boolean), 'both banks start ticked', pre);
    await page.click('#small'); await sheetUp('#smsv');
    const all = await ev(() => [...document.querySelectorAll('#shb label')].map(l => ({ n: l.querySelector('b').textContent, on: l.querySelector('input').checked })));
    ok(all.some(x => x.n === 'Mom' && !x.on) && !all.some(x => /966/.test(x.n)), 'show-all adds the other letter senders, unticked, still no phone numbers', all);
    await page.click('#smsv'); await page.waitForTimeout(250);
    let d1 = await ev(() => ({ mode: D.sms.mode, senders: D.sms.senders, pend: D.sms.pend.length, seen: Object.keys(D.sms.seen).length }));
    ok(d1.mode === 'pick' && d1.senders.join() === 'SNB-AlAhli,AlRajhiBank', 'chosen banks are saved and the mode is hand-pick', d1);
    ok(d1.pend === 5 && d1.seen === 5, 'scanning again with the picked banks adds no duplicates', d1);
    await goTab('g', '#smmode'); await page.waitForSelector('#smmode');
    await page.selectOption('#smmode', 'all'); await page.waitForTimeout(250);
    ok((await ev(() => D.sms.mode)) === 'all' && (await ev(() => D.sms.pend.length)) === 5, 'switching back to every bank keeps the list as it was');
    ok(!(await ev(() => JSON.stringify(D.yrs[2026].m[11].x))).includes('Panda'), 'nothing is added to a month before she confirms');

    // banner
    await goTab('m'); await goM(11);
    t = await text();
    ok(t.includes('5 عمليات') && t.includes('مراجعتها'), 'month page shows the review banner');
    await shot('17-sms-banner');

    // 1) new expense with a guessed group
    const before = await ev(() => ({ paid: tot(11).paid, x: D.yrs[2026].m[11].x.length, pend: D.sms.pend.length }));
    const idx = n => ev(n => D.sms.pend.findIndex(p => p.mer === n), n);
    await ev(i => smsReview(i), await idx('Panda')); await sheetUp('#smok');
    t = await ev(() => document.getElementById('shb').innerText);
    ok(t.includes('ديسمبر') && t.includes('02/12/2026 18:30') && t.includes('1234'), 'review shows date, period and card', t);
    ok((await ev(() => document.getElementById('sm5').value)) === 'food' && (await ev(() => document.getElementById('sm1').value)) === 'Panda' && (await ev(() => document.getElementById('sm2').value)) === '62.5', 'merchant, amount and a food group are pre-filled');
    await shot('15-sms-review');
    ok(await ev(() => { const b = document.getElementById('shb'); return b.scrollWidth <= b.clientWidth + 1; }), 'review sheet fits the screen');
    await page.click('#smok'); await page.waitForTimeout(200);
    const x1 = await ev(() => D.yrs[2026].m[11].x.slice(-1)[0]);
    ok(x1[0] === 'Panda' && x1[1] === 62.5 && x1[2] === 1 && x1[8] === 'food', 'confirming adds a paid expense to December', x1);
    ok((await ev(() => tot(11).paid)) === before.paid + 62.5 && (await ev(() => D.sms.pend.length)) === before.pend - 1, 'it counts as paid and leaves the list');
    ok(await ev(() => document.getElementById('sh').classList.contains('on') && /\(4 من 4\)/.test(document.getElementById('shb').innerText)), 'the next suggestion opens by itself');

    // 2) link to an existing item (amount match)
    await ev(i => smsReview(i), await idx('SOME SHOP')); await sheetUp('#smok');
    ok((await ev(() => document.getElementById('sm3').value)) === 'i:' + am.id, 'same amount as an unpaid item pre-selects that item', await ev(() => document.getElementById('sm3').value));
    ok((await ev(() => document.getElementById('smwhy').innerText)).includes('نفس مبلغ'), 'the reason for the suggestion is shown');
    ok((await ev(() => document.getElementById('smok').textContent)) === 'تعليمه مدفوع' && (await ev(() => document.getElementById('smnew').style.display)) === 'none', 'linking hides the type/group fields');
    const p0 = await ev(() => tot(11).paid);
    await page.click('#smok'); await page.waitForTimeout(200);
    const cell = await ev(id => D.yrs[2026].m[11].v[id], am.id);
    ok(cell[1] === 1 && cell[0] === am.a, 'the item is marked paid with the real amount', cell);
    ok((await ev(() => tot(11).paid)) === p0 + am.a, 'December paid total grew by that amount');
    ok(!(await ev(() => (D.yrs[2026].m[11].x.map(q => q[0]).join('|')))).includes('SOME SHOP'), 'linking does not also create an extra entry');
    await page.click('#smcl').catch(() => {}); await page.waitForTimeout(100);
    await ev(() => { closeSh(); });

    // 3) incoming: transfer becomes extra income, salary is ignored by default
    await ev(i => smsReview(i), await idx('Sara')); await sheetUp('#smok');
    ok((await ev(() => document.getElementById('sm3').value)) === 'inc', 'incoming transfer defaults to extra income');
    const inc0 = await ev(() => msal(11));
    await page.click('#smok'); await page.waitForTimeout(200);
    ok((await ev(() => msal(11))) === inc0 + 300 && (await ev(() => D.yrs[2026].m[11].inc.slice(-1)[0].join('|'))) === 'Sara|300', 'income entry added to the period');
    await ev(() => closeSh());
    await ev(i => smsReview(i), await idx('AMAMI')); await sheetUp('#smok');
    ok((await ev(() => document.getElementById('sm3').value)) === 'sal' && (await text()).includes('موجود أصلاً'), 'salary defaults to "it is already there, nothing is added" (v1.16.0: the choice «sal») and explains why');
    const inc1 = await ev(() => msal(11));
    await page.click('#smok'); await page.waitForTimeout(200);
    ok((await ev(() => msal(11))) === inc1, 'ignoring the salary changes nothing');
    await ev(() => closeSh());

    // 4) rescan: nothing duplicates; handled ones stay handled
    const nDup = await ev(() => smsScan());
    ok(nDup === 0, 'scanning again finds nothing new', nDup);

    // 5) closed month: widen the range, the old purchase can only be added as paid
    await goTab('g', '#smrng'); await page.waitForSelector('#smrng');
    await page.selectOption('#smrng', '90'); await page.waitForTimeout(250);
    ok((await text()).includes('لقيت 1 عملية جديدة ✓'), 'a wider range finds the older purchase and says so');
    const j = await ev(() => D.sms.pend.findIndex(p => p.mer === 'JARIR'));
    const m10 = await ev(() => JSON.stringify({ v: D.yrs[2026].m[10].v, inc: D.yrs[2026].m[10].inc || null, sal: D.yrs[2026].m[10].sal == null ? null : D.yrs[2026].m[10].sal }));
    await ev(i => smsReview(i), j); await sheetUp('#smok');
    t = await ev(() => document.getElementById('shb').innerText);
    ok(t.includes('مقفل') && t.includes('نوفمبر'), 'closed-month suggestion says so', t);
    const opts = await ev(() => [...document.querySelectorAll('#sm3 option')].map(o => o.value).join());
    ok(opts === 'new,skip' && !(await ev(() => !!document.querySelector('#sm3 optgroup'))), 'a closed month offers only "new paid expense" (and ignore), no linking', opts);
    await page.click('#smok'); await page.waitForTimeout(200);
    const xj = await ev(() => D.yrs[2026].m[10].x.slice(-1)[0]);
    ok(xj[0] === 'JARIR' && xj[1] === 120 && xj[2] === 1, 'added to the closed month as paid', xj);
    ok((await ev(() => JSON.stringify({ v: D.yrs[2026].m[10].v, inc: D.yrs[2026].m[10].inc || null, sal: D.yrs[2026].m[10].sal == null ? null : D.yrs[2026].m[10].sal }))) === m10, 'its other items, income and salary are untouched');
    await ev(() => closeSh());

    // 6) she is remembered: same merchant again -> same group; ignoring changes no data
    const more = JSON.parse(await ev(() => sessionStorage.getItem('__sms')));
    more.push({ a: 'SNB-AlAhli', d: T('2026-12-03T08:00:00'), b: 'POS Purchase Amount 40.00 SAR At Panda By Credit Card **1234 On 03/12/26 08:00 Remaining limit 4900.00 SAR' });
    await ev(m => sessionStorage.setItem('__sms', JSON.stringify(m)), more);
    ok(await ev(() => smsScan()) === 1, 'a new message arriving later is picked up');
    await ev(i => smsReview(i), await idx('Panda')); await sheetUp('#smok');
    ok((await ev(() => document.getElementById('smwhy').innerText)).includes('نفس تصنيفك السابق') && (await ev(() => document.getElementById('sm5').value)) === 'food', 'same merchant again reuses her earlier choice');
    const snap = await ev(() => JSON.stringify(D.yrs));
    await page.click('#smskip'); await page.waitForTimeout(200);
    ok((await ev(() => JSON.stringify(D.yrs))) === snap && (await ev(() => D.sms.pend.length)) === 1, 'ignoring a suggestion changes no month');
    ok(await ev(() => document.getElementById('sh').classList.contains('on') && /\(1 من 1\)/.test(document.getElementById('shb').innerText)), 'the last suggestion (the Arabic STARBUCKS message) opens next');
    ok((await ev(() => document.getElementById('sm5').value)) === 'food' && (await ev(() => document.getElementById('sm1').value)) === 'STARBUCKS', 'its merchant is read from the Arabic "من:" line and guessed as food');
    await page.click('#smok'); await page.waitForTimeout(200);
    const xs = await ev(() => D.yrs[2026].m[11].x.slice(-1)[0]);
    ok(xs[0] === 'STARBUCKS' && xs[1] === 25 && xs[2] === 1, 'confirming it adds STARBUCKS 25 as paid', xs);
    ok(await ev(() => D.sms.pend.length === 0 && !document.getElementById('sh').classList.contains('on')), 'the sheet closes when the list is empty');

    // 7) paste tester
    await goTab('g', '#smpt'); await page.waitForSelector('#smpt');
    await page.fill('#smpt', 'Purchase SAR 18.00 at ALBAIK card ending 4417\n\nمبلغ: SAR 99.00\nشراء\nمن: JARIR\n\nhello there');
    await page.click('#smpa'); await page.waitForTimeout(100);
    const out = await ev(() => document.getElementById('smout').innerText);
    ok((out.match(/✓/g) || []).length === 2 && (out.match(/✗/g) || []).length === 1, 'paste tester shows 2 understood and 1 not understood', out);
    ok(out.includes('ALBAIK') && out.includes('18') && out.includes('JARIR') && out.includes('99'), 'it shows merchant and amount for each', out);
    await shot('16-sms-settings');
    ok((await settledWide()) <= 0, 'settings with the bank section has no horizontal scroll');
    await page.click('#smadd'); await sheetUp('#smok');
    ok((await ev(() => D.sms.pend.length)) === 2, 'adding the pasted messages puts them in the review list');
    await ev(() => closeSh());
    await goTab('g', '#smpt'); await page.waitForSelector('#smpt');
    await page.fill('#smpt', 'Purchase SAR 18.00 at ALBAIK card ending 4417'); await page.click('#smpa'); await page.click('#smadd'); await page.waitForTimeout(100);
    ok((await ev(() => D.sms.pend.length)) === 2 && (await text()).includes('موجودة أصلاً'), 'pasting the same message twice does not duplicate it');

    // 8) narrow screen
    await page.setViewportSize({ width: 320, height: 700 });
    await ev(() => smsReview(0)); await sheetUp('#smok');
    ok(await ev(() => { const b = document.getElementById('shb'); return b.scrollWidth <= b.clientWidth + 1; }), 'review sheet fits a 320px screen');
    await ev(() => closeSh()); await goTab('g', '#smpt');
    ok((await settledWide()) <= 0, 'settings fit a 320px screen');
    await page.setViewportSize({ width: 390, height: 844 });

    // 9) backup carries the suggestions list; start over removes them
    await goTab('g', '#rs'); await page.waitForSelector('#rs');
    await page.click('#rs'); await page.click('#rs'); await page.waitForTimeout(200);
    ok((await ev(() => (D.sms ? D.sms.pend.length : 0))) === 0, 'start over leaves no suggestions behind');
  });

  // ---------- 0c. bank messages v1.3: every bank, installments linked to a sender, earlier months ----------
  await section('bank messages: installments and earlier months', async () => {
    const T = d => new Date(d + '+03:00').getTime();
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(300);
    const pd = await ev(() => { const d = D.yrs[2026].m[11], Y = D.yrs[2026]; const c = Y.items.map(i => ({ n: i.n, a: (d.v[i.id] || [0, 0])[0], p: (d.v[i.id] || [0, 0])[1] })).filter(x => x.a > 0 && x.p && x.a !== 62.5 && x.a !== 125); return c[0]; });
    ok(!!pd, 'her December has a paid item to test the "already recorded" warning with', pd);
    // plans: Tamara by its own name, a bank car loan (sender AND words), a Tabby plan that started in closed months
    await ev(() => {
      addPlan({ id: 'ptam', prov: 'تمارا', what: 'سماعة', amt: 125, n: 4, sy: 2026, sm: 11, note: '', dd: 0 });
      addPlan({ id: 'pcar', prov: 'الراجحي', what: 'تمويل سيارة', amt: 913.4, n: 6, sy: 2026, sm: 11, note: '', dd: 0, sn: 'AlRajhiBank', kw: 'car loan' });
      addPlan({ id: 'pold', prov: 'تابي', what: 'جوال', amt: 80, n: 4, sy: 2026, sm: 9, note: '', dd: 0 });
      save();
    });
    const MSGS = [
      { a: 'AlRajhiBank', d: T('2026-12-02T18:30:00'), b: 'POS Purchase Amount 62.50 SAR At Panda By Credit Card **1234 On 02/12/26 18:30 Remaining limit 5000.00 SAR' },
      { a: 'SpamStore', d: T('2026-12-02T10:00:00'), b: 'Purchase SAR 15.00 at SPAMSTORE card ending 9999' },
      { a: 'Tamara', d: T('2026-12-02T12:00:00'), b: 'Purchase SAR 125.00 at Tamara card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-12-02T13:00:00'), b: 'Purchase SAR 913.40 at CAR LOAN INSTALLMENT card ending 1234' },
      { a: 'Tamara', d: T('2026-12-03T09:00:00'), b: 'Purchase SAR 125.00 at Tamara card ending 4417' },
      { a: 'Tabby', d: T('2026-10-05T10:00:00'), b: 'Purchase SAR 80.00 at Tabby card ending 4417' },
      { a: 'AlRajhiBank', d: T('2026-12-02T20:00:00'), b: 'Purchase SAR 33.10 at JAHEZ card ending 1234' },
      { a: 'Jahez', d: T('2026-12-02T20:10:00'), b: 'Purchase SAR 33.10 at JAHEZ' },
      { a: 'AlRajhiBank', d: T('2026-12-01T09:00:00'), b: 'Purchase SAR ' + pd.a.toFixed(2) + ' at KNOWNSHOP card ending 1234' },
      { a: 'AlRajhiBank', d: T('2026-12-01T15:00:00'), b: 'Purchase USD 12.99 at NETFLIX.COM card ending 1234' },
      { a: 'AlRajhiBank', d: T('2026-12-02T08:00:00'), b: 'Incoming transfer SAR 300.00 from Sara' },
      { a: 'AlRajhiBank', d: T('2026-11-10T11:00:00'), b: 'Purchase SAR 121.35 at JARIR card ending 1234' },
      { a: 'AlRajhiBank', d: T('2026-03-15T12:00:00'), b: 'Purchase SAR 47.15 at NOON card ending 1234' },
      { a: 'AlRajhiBank', d: T('2025-12-30T12:00:00'), b: 'Purchase SAR 70.00 at ZARA card ending 1234' },
      { a: '+966511111111', d: T('2026-12-02T09:30:00'), b: 'Purchase SAR 9.00 at PERSON' },
      { a: 'Mom', d: T('2026-12-02T12:30:00'), b: 'dinner at 8?' }
    ];
    await ev(m => sessionStorage.setItem('__sms', JSON.stringify(m)), MSGS);

    // 1) every bank at once; only this period is read first
    await ev(() => sessionStorage.setItem('__smsperm', 'granted'));
    await ev(() => window.__smsChanged()); await page.waitForTimeout(250);
    const pend0 = await ev(() => D.sms.pend.map(p => p.src + '|' + p.amt).sort());
    ok(pend0.length === 10 && !pend0.some(x => /Tabby|966|Mom/.test(x)), 'first scan: this pay period only, from all senders with money messages (10), no phone numbers or chats', pend0);
    const idxBy = (src, amt, ts) => ev(a => D.sms.pend.findIndex(p => p.src === a[0] && p.amt === a[1] && (!a[2] || p.ts === a[2])), [src, amt, ts || 0]);
    const review = async i => { await ev(i => smsReview(i), i); await sheetUp('#smok'); };
    const sel = () => ev(() => document.getElementById('sm3').value);
    const why = () => ev(() => document.getElementById('smwhy').innerText);
    const optList = () => ev(() => [...document.querySelectorAll('#sm3 option')].map(o => o.value).join());

    // 2) a Tamara message marks the Tamara payment of its own period paid
    await review(await idxBy('Tamara', 125, T('2026-12-02T12:00:00')));
    ok((await sel()) === 'p:2026:11:ptam' && (await why()).includes('يشبه قسط «سماعة»'), 'a Tamara message is matched to the Tamara plan by its name, no setup needed', await sel());
    ok(await ev(() => document.querySelector('#sm3 optgroup').label.includes('قسط')), 'the installment shows up as an option group');
    const paid0 = await ev(() => planStat(D.plans.find(p => p.id === 'ptam')).paid);
    const nx0 = await ev(() => D.yrs[2026].m[11].x.length);
    await page.click('#smok'); await page.waitForTimeout(200);
    const q1 = await ev(() => D.yrs[2026].m[11].x.find(q => q[6] === 'ptam'));
    ok(q1[2] === 1 && q1[1] === 125 && q1[4].includes('02/12/2026') && (await ev(() => D.yrs[2026].m[11].x.length)) === nx0, 'the existing plan payment is marked paid (no extra entry) and the message date is noted', q1);
    ok((await ev(() => planStat(D.plans.find(p => p.id === 'ptam')).paid)) === paid0 + 1, 'the plan counter moves to 1/4');
    await ev(() => closeSh());

    // 3) paid early: this period's payment is already paid, so the next period's is offered
    await review(await idxBy('Tamara', 125, T('2026-12-03T09:00:00')));
    ok((await sel()) === 'p:2026:12:ptam' && (await why()).includes('يناير 2027'), 'a second Tamara message goes to the next unpaid payment and says which month it is', [await sel(), await why()]);
    ok((await ev(() => document.getElementById('shb').innerText)).includes('عندك') && await ev(() => !!document.querySelector('#shb svg.ic')), 'it warns that the same amount is already paid this month');
    await page.click('#smok'); await page.waitForTimeout(200);
    ok((await ev(() => D.yrs[2026].m[12].x.find(q => q[6] === 'ptam')[2])) === 1 && (await ev(() => planStat(D.plans.find(p => p.id === 'ptam')).paid)) === 2, 'that payment is marked paid');
    await ev(() => closeSh());

    // 4) bank installment: sender AND words must both match
    await review(await idxBy('AlRajhiBank', 913.4));
    ok((await sel()) === 'p:2026:11:pcar', 'a bank message with the plan words is matched to the bank installment', await sel());
    await ev(() => closeSh());
    await review(await idxBy('AlRajhiBank', 62.5));
    ok((await sel()) === 'new' && !(await optList()).includes('p:'), 'the same bank sender without the words is not matched to the installment', await optList());
    await ev(() => closeSh());

    // 5) possible duplicates are flagged
    const dpi = await idxBy('Jahez', 33.1);
    ok(await ev(i => D.sms.pend[i].dp === 'AlRajhiBank', dpi), 'the same amount from two senders within minutes is flagged as the same transaction');
    await review(dpi);
    ok((await ev(() => document.getElementById('shb').innerText)).includes('ممكن هي نفس العملية'), 'the review says so');
    await ev(() => closeSh());
    await review(await idxBy('AlRajhiBank', pd.a));
    ok((await ev(() => document.getElementById('shb').innerText)).includes('عندك «' + pd.n + '»'), 'a purchase with the amount of an item she already paid this month warns about it', pd.n);
    await ev(() => closeSh());

    // 6) stop following a sender
    const si = await idxBy('SpamStore', 15);
    await review(si);
    await page.click('#smns'); await page.waitForTimeout(250);
    const sk = await ev(() => ({ skip: D.sms.skip.join(), left: D.sms.pend.some(p => p.src === 'SpamStore') }));
    ok(sk.skip === 'spamstore' && !sk.left, 'the sender goes to the left-out list and its suggestions disappear', sk);
    await ev(() => closeSh());
    ok((await ev(() => smsScan())) === 0 && !(await ev(() => D.sms.pend.some(p => p.src === 'SpamStore'))), 'scanning again does not bring it back');
    await goTab('g', '#smst'); await page.waitForSelector('#smst');
    ok((await ev(() => document.getElementById('smst').innerText)).includes('ما عدا: spamstore') && !!(await ev(() => document.getElementById('smunskip'))), 'settings lists the left-out sender with a way to bring it back');

    // 7) earlier months: widen the range, each message goes to its own period
    await page.selectOption('#smrng', 'all'); await page.waitForTimeout(300);
    const rep = await ev(() => document.getElementById('smst').innerText);
    ok(rep.includes('لقيت 3 عمليات جديدة ✓') && rep.includes('1 أقدم من سنوات التطبيق'), 'the whole inbox finds 3 older purchases and ignores the one from a year the app does not have', rep);
    ok(await ev(() => [smsBlock(D.sms.pend.find(p => p.mer === 'JARIR').ts), smsBlock(D.sms.pend.find(p => p.mer === 'NOON').ts), smsBlock(D.sms.pend.find(p => p.mer === 'Tabby').ts)].map(b => b.y + '/' + b.m).join() === '2026/10,2026/2,2026/9'), 'dates map to periods: 10 Nov -> period 10, 15 Mar -> period 2, 5 Oct -> period 9');
    ok(await ev(() => smsRangeStart('yr') === new Date(2026, 0, 26).getTime() && smsRangeStart('180') < Date.now() - 179 * 864e5), 'the year and 6-month range options start where they say');

    // 8) installment in a closed month: only a new paid entry, the planned payment stays untouched
    await review(await ev(() => D.sms.pend.findIndex(p => p.src === 'Tabby')));
    const t8 = await ev(() => document.getElementById('shb').innerText);
    ok(t8.includes('مقفل') && t8.includes('ما تقدرين تحذفينها') && t8.includes('مسجّلة أصلاً') && (await optList()) === 'new,d:x:0,skip', 'closed period: a new paid expense, the entry that is recorded already (it changes nothing), or ignore; no checklist; and it says a new one cannot be deleted later', await optList());
    ok((await ev(() => document.getElementById('sm1').value)) === 'تابي: جوال' && (await ev(() => document.getElementById('sm5').value)) === 'inst', 'it is still named and grouped as the installment');
    const m9 = await ev(() => ({ n: D.yrs[2026].m[9].x.length, plan: D.yrs[2026].m[9].x.find(q => q[6] === 'pold').slice(0, 3).join('|') }));
    await page.click('#smok'); await page.waitForTimeout(200);
    const m9b = await ev(() => ({ n: D.yrs[2026].m[9].x.length, plan: D.yrs[2026].m[9].x.find(q => q[6] === 'pold').slice(0, 3).join('|'), last: D.yrs[2026].m[9].x.slice(-1)[0] }));
    ok(m9b.n === m9.n + 1 && m9b.plan === m9.plan && m9b.last[0] === 'تابي: جوال' && m9b.last[2] === 1, 'a new paid entry was added; the planned payment in the closed month was not edited', m9b);
    await ev(() => closeSh());

    // 9) add many at once, with a preview per month
    await review(0);
    ok(await ev(() => !!document.getElementById('smbulk')), 'the review offers "add all at once" when there are several');
    await page.click('#smbulk'); await sheetUp('#smbgo');
    const bt = await ev(() => document.getElementById('shb').innerText);
    ok(bt.includes('إضافة 5 عمليات') && bt.includes('الأشهر المقفلة') && bt.includes('تحذفينها'), 'the preview counts 5 purchases, marks closed months and warns they cannot be deleted', bt);
    ok(/ممكن تكون مسجلة أصلاً/.test(bt) && /بعملة غير الريال/.test(bt) && /إيداع أو استرداد/.test(bt), 'duplicates, foreign currency and deposits stay out and are explained', bt);
    await shot('18-sms-bulk');
    ok(await ev(() => { const b = document.getElementById('shb'); return b.scrollWidth <= b.clientWidth + 1; }), 'the preview fits the screen');
    const snap = await ev(() => JSON.stringify({ v10: D.yrs[2026].m[10].v, i10: D.yrs[2026].m[10].inc || null, v2: D.yrs[2026].m[2].v, i2: D.yrs[2026].m[2].inc || null, x10: D.yrs[2026].m[10].x.length, x2: D.yrs[2026].m[2].x.length }));
    await page.click('#smbgo'); await page.waitForTimeout(150);
    ok((await ev(() => D.sms.pend.length)) === 9 && (await ev(() => document.getElementById('smbgo').textContent)).includes('تأكيد'), 'with closed months the first tap only asks to confirm; nothing is added yet');
    await page.click('#smbgo'); await page.waitForTimeout(250);
    const after = await ev(() => ({ pend: D.sms.pend.map(p => p.src + '|' + p.amt).sort().join(), car: D.yrs[2026].m[11].x.find(q => q[6] === 'pcar')[2], jar: D.yrs[2026].m[10].x.slice(-1)[0], noon: D.yrs[2026].m[2].x.slice(-1)[0], panda: D.yrs[2026].m[11].x.find(q => q[0] === 'Panda'), jahez: D.yrs[2026].m[11].x.find(q => q[0] === 'JAHEZ'), map: Object.keys(D.sms.map).join() }));
    ok(after.pend.split(',').length === 4 && !after.pend.includes('Tamara'), 'the 4 held-back ones stay in the review list', after.pend);
    ok(after.car === 1, 'the car-loan message marked the installment paid');
    ok(after.jar[0] === 'JARIR' && after.jar[1] === 121.35 && after.jar[2] === 1 && after.jar[4].includes('10/11/2026'), 'the November purchase went into period 10 as a paid entry with its date', after.jar);
    ok(after.noon[0] === 'NOON' && after.noon[1] === 47.15 && after.noon[4].includes('15/03/2026'), 'the March purchase went into period 2 with its date', after.noon);
    ok(after.panda && after.panda[2] === 1 && after.jahez && after.jahez[2] === 1, 'this period\'s purchases were added as paid');
    ok(JSON.stringify({ v10: await ev(() => D.yrs[2026].m[10].v), i10: await ev(() => D.yrs[2026].m[10].inc || null), v2: await ev(() => D.yrs[2026].m[2].v), i2: await ev(() => D.yrs[2026].m[2].inc || null), x10: await ev(() => D.yrs[2026].m[10].x.length), x2: await ev(() => D.yrs[2026].m[2].x.length) }) === JSON.stringify({ ...JSON.parse(snap), x10: JSON.parse(snap).x10 + 1, x2: JSON.parse(snap).x2 + 1 }), 'closed periods only gained one entry each; their items and income did not change');
    ok(!after.map.includes('jarir') && !after.map.includes('noon') && !after.map.includes('panda'), 'bulk adding does not teach the merchant memory (only her own choices do)', after.map);

    // 10) the installment sheet has the link fields; plans show their link
    await goTab('p'); await page.waitForTimeout(200);
    let ptxt = await text();
    ok(ptxt.includes('يتعلّم مدفوع من رسائل') && ptxt.includes('tamara / تمارا') && ptxt.includes('AlRajhiBank + car loan'), 'the installments page shows how each plan is linked (Tamara by name, the car loan by sender + words)', ptxt.slice(0, 300));
    await ev(() => psheet()); await sheetUp('#p9');
    ok(await ev(() => !!document.getElementById('p10') && document.getElementById('p9l').children.length === 4), 'the new-installment sheet has sender and words fields; the sender list offers the senders found so far (not the one she left out)', await ev(() => document.getElementById('p9l').children.length));
    await page.fill('#p3', 'غسالة'); await page.fill('#p4', '300'); await page.fill('#p9', 'SNB-AlAhli'); await page.fill('#p10', 'غسالة|washer');
    await page.click('#ps'); await page.waitForTimeout(200);
    const np = await ev(() => D.plans[D.plans.length - 1]);
    ok(np.sn === 'SNB-AlAhli' && np.kw === 'غسالة|washer' && np.what === 'غسالة', 'the sender and words are saved on the plan', np);
    await ev(i => psheet(i), await ev(() => D.plans.length - 1)); await sheetUp('#p9');
    ok((await ev(() => document.getElementById('p9').value)) === 'SNB-AlAhli' && (await ev(() => document.getElementById('p10').value)) === 'غسالة|washer', 'editing shows them again');
    await page.fill('#p9', ''); await page.fill('#p10', '');
    await page.click('#ps'); await page.waitForTimeout(150);
    const np2 = await ev(() => D.plans[D.plans.length - 1]);
    ok(np2.sn === '' && np2.kw === '', 'clearing both removes the link', np2);
    ok((await settledWide()) <= 0, 'installments page has no horizontal scroll');

    const hit = await ev(() => {
      const o = (pl, p) => smsPlanHit(pl, Object.assign({ kind: 'out', src: '', mer: '', raw: '' }, p));
      return [
        o({ sn: 'Tamara' }, { src: '', raw: 'Purchase at X' }),                       // sender only, pasted text without a sender -> no
        o({ sn: 'tamara' }, { src: 'TAMARA' }),                                      // sender is case-insensitive -> yes
        o({ sn: 'Bank', kw: 'loan' }, { src: 'Bank', raw: 'LOAN installment' }),     // both match -> yes
        o({ sn: 'Bank', kw: 'loan' }, { src: 'Other', raw: 'loan installment' }),    // words but wrong sender -> no
        o({ kw: 'قرض|loan' }, { src: 'Any', raw: 'سداد قرض شخصي' }),                  // any of the words, any sender -> yes
        o({ prov: 'أخرى' }, { src: 'Any', raw: 'anything' }),                         // nothing linked -> no
        o({ prov: 'تابي' }, { src: 'Tabby', raw: '' }),                               // Tabby by name -> yes
        o({ sn: 'Tamara' }, { kind: 'in', src: 'Tamara' })                            // money in is never an installment payment -> no
      ].join();
    });
    ok(hit === 'false,true,true,false,true,false,true,false', 'installment matching rules: sender, words, both, and the cases that must not match', hit);

    // 11) data saved by v1.2.0 is upgraded without losing anything
    const mig = await ev(() => { D.sms = { senders: ['SNB-AlAhli'], since: 999, rng: '30', seen: { a: 1 }, pend: [], map: { x: { t: 'x', c: 1, g: 'food' } } }; const s = smsD(); return { mode: s.mode, since: s.since, v: s.v, skip: s.skip, known: s.known, seen: Object.keys(s.seen).length, map: Object.keys(s.map).length, senders: s.senders.join(), rng: s.rng }; });
    ok(mig.mode === 'all' && mig.since === 0 && mig.v === 3 && mig.seen === 1 && mig.map === 1 && mig.senders === 'SNB-AlAhli' && mig.rng === '30', 'v1.2.0 data now follows every bank, rereads its range once, and keeps its memory and choices', mig);

    // 12) narrow screen
    await page.setViewportSize({ width: 320, height: 700 });
    await ev(() => { D.sms.pend = [{ h: 'x1', kind: 'out', sub: 'purchase', amt: 20, cur: 'SAR', mer: 'A', card: '', ts: Date.now() - 1e6, src: 'AlRajhiBank', raw: 'Purchase SAR 20 at A' }, { h: 'x2', kind: 'out', sub: 'purchase', amt: 21, cur: 'SAR', mer: 'B', card: '', ts: Date.now() - 2e6, src: 'AlRajhiBank', raw: 'Purchase SAR 21 at B' }, { h: 'x3', kind: 'out', sub: 'purchase', amt: 22, cur: 'SAR', mer: 'C', card: '', ts: Date.now() - 3e6, src: 'AlRajhiBank', raw: 'Purchase SAR 22 at C' }]; smsReview(0); });
    await sheetUp('#smok');
    ok(await ev(() => { const b = document.getElementById('shb'); return b.scrollWidth <= b.clientWidth + 1; }), 'review with the extra buttons fits a 320px screen');
    await ev(() => smsBulk()); await sheetUp('#smbno');
    ok(await ev(() => { const b = document.getElementById('shb'); return b.scrollWidth <= b.clientWidth + 1; }), 'the bulk preview fits a 320px screen');
    await ev(() => closeSh());
    await page.setViewportSize({ width: 390, height: 844 });

    // the rest of the suite runs from an empty database
    await goTab('g', '#rs'); await page.waitForSelector('#rs');
    await page.click('#rs'); await page.click('#rs'); await page.waitForTimeout(200);
    ok((await ev(() => D.yrs[2026].items.length + D.plans.length + (D.sms ? D.sms.pend.length : 0))) === 0, 'start over leaves no items, plans or suggestions behind');
  });

  // ---------- 0h. v1.4.2: long press to select several entries and delete them ----------
  await section('long press multi-select', async () => {
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(300);
    await ev(() => { S.m[11].x.push(['مشوار 1', 11, 0, 1, '', '', '', '', 'other', 0, '', 0], ['مشوار 2', 22, 0, 1, '', '', '', '', 'other', 0, '', 0], ['مشوار 3', 33, 1, 1, '', '', '', '', 'other', 0, '', 0]); save(); go('m', 11); });
    await page.waitForTimeout(700);
    const lp = async (sel, i, ms, move) => {
      const el = page.locator(sel).nth(i); await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(80);
      const b = await el.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
      if (move) await page.mouse.move(b.x + b.width / 2 + move, b.y + b.height / 2 + move, { steps: 4 });
      await page.waitForTimeout(ms || 650); await page.mouse.up(); await page.waitForTimeout(200);
    };
    const bar = () => ev(() => { const b = document.getElementById('selbar'); return b ? b.innerText.replace(/\s+/g, ' ') : null; });
    const sel = () => ev(() => [...document.querySelectorAll('#app .it.sel')].map(r => r.querySelector('.nm').dataset.e));
    const R = await ev(() => document.querySelectorAll('#app .it').length);
    // a quick tap still works as before (opens the entry, ticks it)
    const ck0 = await ev(() => document.querySelector('#app .it .ck').getAttribute('aria-pressed'));
    await lp('#app .it .nm', 0, 80); await page.waitForTimeout(200);
    ok((await ev(() => document.getElementById('sh').classList.contains('on'))) && (await bar()) === null, 'a short tap opens the entry and does not start selecting');
    await ev(() => closeSh());
    // press, move, hold: it is a scroll, not a selection
    await lp('#app .it .nm', 1, 650, 40);
    ok((await bar()) === null, 'holding while moving does not select');
    // long press
    const before = await ev(() => document.querySelectorAll('#app .it .ck[aria-pressed="true"]').length);
    await lp('#app .it .nm', 2, 650);
    let b = await bar();
    ok(b && b.includes('1 محدد') && b.includes('تحديد الكل') && b.includes('حذف'), 'a long press starts selection with a bar and the count', b);
    ok((await sel()).length === 1 && (await ev(() => document.querySelectorAll('#app .it.sel').length)) === 1, 'the pressed entry is marked');
    ok(!(await ev(() => document.getElementById('sh').classList.contains('on'))) && (await ev(() => document.querySelectorAll('#app .it .ck[aria-pressed="true"]').length)) === before, 'releasing the press neither opens the entry nor ticks it');
    // tap others to add; tap the tick button too: selects, never ticks
    await page.locator('#app .it .nm').nth(4).scrollIntoViewIfNeeded(); await page.locator('#app .it .nm').nth(4).click(); await page.waitForTimeout(100);
    await page.locator('#app .it .ck').nth(5).click(); await page.waitForTimeout(100);
    b = await bar();
    ok(b.includes('3 محدد') && (await ev(() => document.querySelectorAll('#app .it .ck[aria-pressed="true"]').length)) === before && !(await ev(() => document.getElementById('sh').classList.contains('on'))), 'tapping entries or their tick buttons adds them without ticking or opening', b);
    await page.locator('#app .it .nm').nth(4).click(); await page.waitForTimeout(100);
    ok((await bar()).includes('2 محدد'), 'tapping a selected entry unselects it');
    await page.click('#selbar [data-sel="all"]'); await page.waitForTimeout(100);
    ok((await sel()).length === R && (await bar()).includes(R + ' محدد'), 'select all marks every entry on the page', (await bar()));
    await page.click('#selbar [data-sel="x"]'); await page.waitForTimeout(100);
    ok((await bar()) === null && (await sel()).length === 0, 'the cross ends selecting and clears the marks');
    // the Android back button ends selecting before anything else
    await lp('#app .it .nm', 3, 650);
    ok((await bar()) !== null && (await ev(() => window.spBack())) === true && (await bar()) === null, 'the back button ends selecting');
    // delete: two items and two extras
    const picks = await ev(() => { const r = [...document.querySelectorAll('#app .it .nm')].map(n => n.dataset.e), X = S.m[11].x.map(q => q[0]); return { it: r.filter(k => k.startsWith('0|')).slice(0, 2), x: ['1|' + X.indexOf('مشوار 1'), '1|' + X.indexOf('مشوار 3')], xn: X.length }; });
    const tap = async i => { const el = page.locator('#app .it .nm').nth(i); await el.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(100); await el.click({ timeout: 4000 }); await page.waitForTimeout(100); };
    const keyIdx = k => ev(k => [...document.querySelectorAll('#app .it .nm')].findIndex(n => n.dataset.e === k), k);
    await lp('#app .it .nm', await keyIdx(picks.it[0]), 650);
    for (const k of [picks.it[1], picks.x[0], picks.x[1]]) await tap(await keyIdx(k));
    ok((await bar()).includes('4 محدد'), 'four entries selected (two items, two extras)', await bar());
    await page.click('#selbar [data-sel="del"]'); await page.waitForTimeout(150);
    b = await bar();
    ok(b.includes('حذف 4 بند؟') && /منها \d+ مدفوع/.test(b) && b.includes('تأكيد الحذف'), 'delete asks to confirm and says how many are paid', b);
    const n0 = await ev(() => S.m[11].x.length);
    await page.click('#selbar [data-sel="no"]'); await page.waitForTimeout(100);
    ok((await bar()).includes('4 محدد') && (await ev(() => S.m[11].x.length)) === n0, 'cancel keeps the selection and deletes nothing');
    await page.click('#selbar [data-sel="del"]'); await hold('#selbar [data-sel="yes"]'); await page.waitForTimeout(350);
    const r = await ev(p => ({ x: S.m[11].x.map(q => q[0]).join('|'), c0: S.m[11].v[p.it[0].split('|')[1]], c1: S.m[11].v[p.it[1].split('|')[1]], next: S.m[12].v[p.it[0].split('|')[1]], rows: document.querySelectorAll('#app .it').length, bar: !!document.getElementById('selbar'), toast: document.body.innerText.includes('تم حذف 4 بند') }), picks);
    ok(r.x.split('|').length === picks.xn - 2 && r.x.includes('مشوار 2') && !r.x.includes('مشوار 1') && !r.x.includes('مشوار 3') && r.c0 === undefined && r.c1 === undefined && r.next === undefined, 'the selected extras are gone (the one in between stays) and the items stop from this month on', r);
    ok(r.rows === R - 4 && !r.bar && r.toast, 'four fewer rows, the bar is gone and a message says so', r);
    // a closed month cannot be selected
    await ev(() => go('m', 9)); await page.waitForTimeout(600);
    await lp('#app .it .nm', 0, 650);
    const cb = await bar(), ct = await text();
    ok(cb === null && ct.includes('مقفل'), 'in a closed month a long press only explains that it is closed', [cb, ct.slice(0, 160), await ev(() => [V, M, fxLockedM(), document.querySelectorAll('#app .it').length].join())]);
    // narrow screen: the confirmation bar fits
    await ev(() => go('m', 11)); await page.waitForTimeout(600);
    await page.setViewportSize({ width: 320, height: 700 }); await page.waitForTimeout(200);
    await lp('#app .it .nm', 0, 650);
    await page.click('#selbar [data-sel="del"]'); await page.waitForTimeout(150);
    ok(await ev(() => { const bb = document.getElementById('selbar'); return bb.scrollWidth <= bb.clientWidth + 1 && bb.getBoundingClientRect().right <= innerWidth + 1; }), 'the bar fits a 320px screen');
    await shot('22-multi-select');
    await page.click('#selbar [data-sel="no"]'); await page.click('#selbar [data-sel="x"]');
    await page.setViewportSize({ width: 390, height: 844 });
  });

  // ---------- 0i. v1.5.0: the motion pack (check drawing, odometer, tide, hold to confirm, toast stack, switches, leaf nav) ----------
  await section('motion pack', async () => {
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(1600);
    const unpaid = '#app .it.w:not(.kid) .ck';
    // --- the check mark is drawn, not typed ---
    const c0 = await ev(s => { const b = document.querySelector(s); return { svg: !!b.querySelector('svg.tk path'), txt: b.textContent, pressed: b.getAttribute('aria-pressed') }; }, unpaid);
    ok(c0.pressed === 'false' && c0.txt === '' && !c0.svg, 'an unpaid check is empty', c0);
    const big0 = await ev(() => { const h = document.querySelector('.big [data-c]'); return { v: +h.dataset.v, t: h.textContent, want: fm(+h.dataset.c), od: h.querySelectorAll('.od').length, busy: h.classList.contains('odoing') }; });
    ok(big0.t === big0.want && big0.od > 0 && !big0.busy, 'the big number settled on its final text after the entrance roll (digits are real text inside the columns)', big0);
    ok(await ev(() => getComputedStyle(document.querySelector('.big [data-c]')).direction === 'ltr'), 'the rolled number keeps its left-to-right digit order inside the right-to-left page');
    const w0 = await ev(() => ({ p: MEM.c.w, lv: +document.querySelector('.lv').dataset.lv, ring: !!document.querySelector('svg circle[data-o]'), waves: document.querySelectorAll('.lv .wv, .lv .wv2').length }));
    ok(w0.waves === 2 && w0.ring && w0.p > 0, 'the month ring holds a two-wave tide next to the ring', w0);
    await page.click(unpaid); await page.waitForTimeout(150);
    const t1 = await ev(() => { const b = document.querySelector('#app .ck.drw'); return b ? { svg: !!b.querySelector('svg.tk path'), pressed: b.getAttribute('aria-pressed'), row: b.closest('.it').className, anim: getComputedStyle(b.querySelector('.tk path')).animationName } : null; });
    ok(t1 && t1.svg && t1.pressed === 'true' && /\bpd\b/.test(t1.row) && /mo-tkd/.test(t1.anim), 'paying draws the check (svg stroke animation) and marks the row', t1);
    const big1 = await ev(() => { const h = document.querySelector('.big [data-c]'); return { t: h.textContent, want: fm(+h.dataset.c), f: +h.dataset.f, v: +h.dataset.v, od: h.querySelectorAll('.od.r').length, busy: h.classList.contains('odoing') }; });
    ok(big1.t === big1.want && big1.f === big0.v && big1.v < big1.f && big1.od > 0 && big1.busy, 'the remaining amount rolls from what it showed before to the new value, and reads as the final number at once', { big0, big1 });
    const w1 = await ev(() => ({ prev: MEM.p.w, cur: MEM.c.w, lv: +document.querySelector('.lv').dataset.lv }));
    ok(w1.prev === w0.p && w1.cur > w0.p && w1.lv < w0.lv, 'the tide remembers the old level and rises to the new one', { w0, w1 });
    ok(await ev(() => document.getElementById('app').classList.contains('ns')), 'a redraw of the same page does not replay the page entrance');
    await page.waitForTimeout(1300);
    ok(!(await ev(() => document.querySelector('.big [data-c]').classList.contains('odoing'))), 'the odometer settles back to plain text');
    await page.click('#app .it.p:not(.kid) .ck'); await page.waitForTimeout(150);
    ok(!(await ev(() => !!document.querySelector('#app .ck.drw'))), 'un-paying draws nothing');
    // a page change starts again from zero and replays the entrance
    await goM(10); await page.waitForTimeout(200);
    const nav1 = await ev(() => ({ prev: MEM.p.w, ns: document.getElementById('app').classList.contains('ns'), sw: document.getElementById('app').classList.contains('sw'), f: document.querySelector('.big [data-c]').dataset.f }));
    ok(nav1.prev === undefined && !nav1.ns && nav1.sw && nav1.f === '0', 'another month starts the number and the water from zero and slides in', nav1);
    await goM(11); await page.waitForTimeout(1500);
    // --- numbers: hidden and motion-off modes stay plain ---
    await ev(() => { D.hide = true; render(); }); await page.waitForTimeout(200);
    const hid = await ev(() => { const h = document.querySelector('.big [data-c]'); return { t: h.textContent, od: h.querySelectorAll('.od').length }; });
    ok(hid.t === '••••' && hid.od === 0, 'hidden numbers stay dots, no digit columns', hid);
    await ev(() => { D.hide = false; D.mo = 0; render(); }); await page.waitForTimeout(200);
    const off = await ev(() => { const h = document.querySelector('.big [data-c]'); return { t: h.textContent, want: fm(+h.dataset.c), od: h.querySelectorAll('.od').length, nomo: document.body.classList.contains('nomo') }; });
    ok(off.nomo && off.t === off.want && off.od === 0, 'with motion off the number is plain text', off);
    await page.click(unpaid); await page.waitForTimeout(150);
    ok(!(await ev(() => !!document.querySelector('#app .ck.drw, #app .it.pd, .spk'))), 'with motion off paying adds no drawing, sweep or sparks');
    await page.click('#app .it.p:not(.kid) .ck'); await ev(() => { D.mo = 1; render(); }); await page.waitForTimeout(200);

    // --- finishing a group, then the month ---
    await ev(() => {
      const d = S.m[11];
      d.x.push(['اختبار أ', 50, 0, 1, '', '', '', '', 'other', 0, '', 0]);
      S.items.forEach(i => { const c = d.v[i.id]; if (c && c[0] !== 0) c[1] = 1; });
      d.x.forEach(q => { if (q[0] !== 'اختبار أ') q[2] = 1; });
      const z = S.items.find(i => (i.g || 'other') !== 'other' && !i.pa && !S.items.some(j => j.pa == i.id) && d.v[i.id] && d.v[i.id][0] > 0);
      d.v[z.id][1] = 0; window.__z = z.id; window.__haptics = [];
      save(); go('m', 11);
    });
    await page.waitForTimeout(700);
    const ix = await ev(() => S.m[11].x.findIndex(q => q[0] === 'اختبار أ'));
    await page.click('#app .ck[data-t="1|' + ix + '"]'); await page.waitForTimeout(200);
    const g1 = await ev(() => ({ toast: (document.getElementById('fxt') || {}).textContent || '', gdn: document.querySelectorAll('.gh.gdn').length, spk: document.querySelectorAll('.spk .ss').length }));
    ok(g1.toast.includes('انسددت كل بنود') && !/\p{Extended_Pictographic}/u.test(g1.toast) && g1.gdn === 1 && g1.spk >= 8, 'finishing a group rings its icon with sparks and says so', g1);
    await page.waitForTimeout(1000);
    ok((await ev(() => document.querySelectorAll('.spk').length)) === 0, 'the sparks clean themselves up');
    await page.click('#app .ck[data-t="0|' + (await ev(() => window.__z)) + '"]'); await page.waitForTimeout(250);
    const m1 = await ev(() => ({ toast: (document.getElementById('fxt') || {}).textContent || '', cf: document.querySelectorAll('.cf').length, hap: window.__haptics }));
    ok(m1.toast.includes('انسددت كل بنود ديسمبر') && !/\p{Extended_Pictographic}/u.test(m1.toast) && m1.cf >= 30 && m1.hap.includes(2), 'finishing the month throws confetti, buzzes and says so', m1);

    // --- the toast stack ---
    await page.waitForTimeout(4300);
    ok(!(await ev(() => !!document.getElementById('fxt'))), 'toasts remove themselves (and the stack with them)');
    const ts = await ev(() => { fxToast('أول'); fxToast('ثاني'); fxToast('ثالث'); fxToast('رابع'); fxToast('رابع'); const h = document.getElementById('fxt'); return { n: h.children.length, ns: [...h.children].map(m => m.style.getPropertyValue('--n')), last: h.lastChild.textContent, role: h.getAttribute('role') }; });
    ok(ts.n === 3 && ts.ns.join() === '2,1,0' && ts.last === 'رابع' && ts.role === 'status', 'at most three toasts stack, the newest in front, a repeat is not added twice', ts);
    await page.waitForTimeout(4300);
    ok(!(await ev(() => !!document.getElementById('fxt'))), 'the whole stack is gone after a few seconds');

    // --- switches in settings ---
    await goTab('g', '#mo'); await page.waitForTimeout(500);
    const sw0 = await ev(() => ({ mo: [document.getElementById('mo').getAttribute('role'), document.getElementById('mo').getAttribute('aria-checked')], hd: [document.getElementById('hd').getAttribute('role'), document.getElementById('hd').getAttribute('aria-checked')], petals: document.querySelectorAll('#mo i').length }));
    ok(sw0.mo.join() === 'switch,true' && sw0.hd.join() === 'switch,false' && sw0.petals === 6, 'motion is a bloom switch (on) and hide-numbers an ink switch (off)', sw0);
    await goTab('g', '#hd'); await page.click('#hd'); await page.waitForTimeout(400);
    ok((await ev(() => D.hide === true && document.getElementById('hd').getAttribute('aria-checked') === 'true')), 'tapping the ink switch hides the numbers and the switch follows');
    await page.focus('#hd'); await page.keyboard.press('Space'); await page.waitForTimeout(400);
    ok((await ev(() => !D.hide && document.getElementById('hd').getAttribute('aria-checked') === 'false')), 'the switch works from the keyboard too');
    await goTab('g', '#mo'); await page.click('#mo'); await page.waitForTimeout(400);
    ok((await ev(() => D.mo === 0 && document.getElementById('mo').getAttribute('aria-checked') === 'false' && document.body.classList.contains('nomo'))), 'the bloom switch turns motion off');
    await page.click('#mo'); await page.waitForTimeout(400);
    ok((await ev(() => D.mo === 1 && document.getElementById('mo').getAttribute('aria-checked') === 'true' && !document.body.classList.contains('nomo'))), 'and back on');

    // --- the nav leaf ---
    await goTab('m'); await page.waitForTimeout(800);
    await page.click('nav button[data-v="o"]'); await page.waitForTimeout(150);
    const lf = await ev(() => { const i = document.querySelector('nav .ind'); return { lf: i.classList.contains('lf'), ld: i.style.getPropertyValue('--ld'), r: getComputedStyle(i).borderRadius }; });
    ok(lf.lf && (lf.ld === '1' || lf.ld === '-1') && lf.r.split(' ').length >= 2, 'the nav leaf turns while it slides to the new tab', lf);
    // the turn is around the leaf's own centre, in its own place. (It once turned around the start of the bar and carried the slide with it: for a moment the leaf swelled to three times its width and left the screen.)
    // Frozen at the peak of the turn (35% of the animation) with the slide finished: still about as wide as its place, and over it.
    const lt = await ev(() => {
      const i = document.querySelector('nav .ind'), b = document.querySelector('nav button.on');
      i.getAnimations().forEach(a => { if (a.transitionProperty) a.finish(); else if (a.animationName === 'mo-leaf') { a.pause(); a.currentTime = 650 * .35; } });
      const r = i.getBoundingClientRect(), q = b.getBoundingClientRect();
      return { w: Math.round(r.width), bw: Math.round(q.width), dc: Math.round(Math.abs((r.left + r.right) / 2 - (q.left + q.right) / 2)), rot: getComputedStyle(i).rotate, l: Math.round(r.left), r: Math.round(r.right), vw: innerWidth };
    });
    ok(lt.rot !== 'none' && lt.w <= lt.bw * 1.3 && lt.dc <= 12 && lt.l >= 0 && lt.r <= lt.vw, 'at the peak of its turn the leaf is still about as wide as its place, sits over it and stays on the screen', lt);
    await page.waitForTimeout(800);
    ok(!(await ev(() => document.querySelector('nav .ind').classList.contains('lf'))), 'and settles');
    await ev(() => { D.mo = 0; render(); });
    await page.click('nav button[data-v="m"]'); await page.waitForTimeout(150);
    ok(!(await ev(() => document.querySelector('nav .ind').classList.contains('lf'))), 'with motion off it just moves');
    await ev(() => { D.mo = 1; render(); });
  });

  // ---------- 0j. v1.5.0: hold to confirm (a tap only explains; a full hold, the keyboard or a screen reader confirm) ----------
  await section('hold to confirm', async () => {
    const fresh = async () => { await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE); await page.waitForSelector('#clbox'); await page.waitForTimeout(500); await ev(() => { window.__haptics = []; }); };
    const R = () => ev(() => rows(M).length);
    await fresh();
    const n0 = await R();
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]');
    const hb = await ev(() => { const b = document.querySelector('[data-cl-yes]'); return { hold: b.classList.contains('hold'), ms: b.dataset.hold, hint: (b.querySelector('small') || {}).textContent, fill: !!b.querySelector('.hf') }; });
    ok(hb.hold && hb.ms === '900' && hb.hint === 'ضغطة مطوّلة للتأكيد' && hb.fill, 'the red button says it needs a hold', hb);
    await page.click('[data-cl-yes]'); await page.waitForTimeout(300);
    const tap = await ev(() => ({ n: rows(M).length, small: document.querySelector('[data-cl-yes] small').textContent, hn: document.querySelector('[data-cl-yes]').classList.contains('hn') }));
    ok(tap.n === n0 && tap.small.includes('استمرار الضغط') && tap.hn, 'a plain tap deletes nothing and tells her to keep pressing', tap);
    await page.waitForTimeout(1500);
    ok((await ev(() => document.querySelector('[data-cl-yes] small').textContent)) === 'ضغطة مطوّلة للتأكيد', 'the hint goes back by itself');
    // let go too early: the fill drains and nothing happens
    const b = await page.locator('[data-cl-yes]').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(400);
    const mid = await ev(() => { const f = document.querySelector('[data-cl-yes] .hf'); return { holding: document.querySelector('[data-cl-yes]').hasAttribute('data-holding'), sx: parseFloat((f.style.transform.match(/scaleX\(([\d.]+)\)/) || [])[1]) }; });
    await page.mouse.up(); await page.waitForTimeout(400);
    ok(mid.holding && mid.sx > 0.25 && mid.sx < 0.75 && (await R()) === n0 && !(await ev(() => document.querySelector('[data-cl-yes]').hasAttribute('data-holding'))), 'part of a hold fills part of the button and a release cancels it', mid);
    // keyboard: hold Space
    await page.focus('[data-cl-yes]'); await page.keyboard.down('Space'); await page.waitForTimeout(500);
    ok((await R()) === n0, 'half a keyboard hold is not enough');
    await page.waitForTimeout(700); await page.keyboard.up('Space'); await page.waitForTimeout(500);
    ok((await R()) < n0 && (await ev(() => window.__haptics)).includes(2), 'holding Space for the full time confirms (with a buzz)', await R());
    // a screen reader's double tap / a script click is deliberate and goes straight through
    await fresh();
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]');
    await page.waitForTimeout(1300); // a script click right after a real finger or key is still treated as that finger
    await ev(() => document.querySelector('[data-cl-yes]').click()); await page.waitForTimeout(300);
    ok((await R()) < n0, 'a click that is not from a finger or a key (assistive technology) confirms at once');
    // motion off: still a hold
    await fresh();
    await ev(() => { D.mo = 0; render(); });
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]');
    await page.click('[data-cl-yes]'); await page.waitForTimeout(300);
    ok((await R()) === n0 && (await ev(() => document.querySelector('[data-cl-yes] small').textContent)).includes('استمرار'), 'with motion off a tap still only explains');
    await hold('[data-cl-yes]'); await page.waitForTimeout(300);
    ok((await R()) < n0, 'and a full hold still confirms');
    // the click that ends the hold must not hit what the page shows under the finger afterwards
    await fresh();
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]');
    const hb2 = await page.locator('[data-cl-yes]').boundingBox();
    await page.mouse.move(hb2.x + hb2.width / 2, hb2.y + hb2.height / 2); await page.mouse.down(); await page.waitForTimeout(1500);
    const afterRows = await ev(() => document.querySelectorAll('#app .it .ck[aria-pressed="true"]').length);
    await page.mouse.up(); await page.waitForTimeout(300);
    ok((await ev(() => document.querySelectorAll('#app .it .ck[aria-pressed="true"]').length)) === afterRows, 'lifting the finger after a hold does not tick whatever is now under it');
  });

  // ---------- 0k. v1.6.0: the app's icon set (no emoji on any page, an icon over every tab, old saved emoji still show) ----------
  await section('icons', async () => {
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(400);
    const bad = {};
    for (const v of ['m', 'f', 'p', 'o', 'e', 's', 'g']) {
      await goTab(v); await page.waitForTimeout(400);
      const m = (await text()).match(/\p{Extended_Pictographic}/gu);
      if (m) bad[v] = [...new Set(m)].join('');
    }
    ok(Object.keys(bad).length === 0, 'no emoji on any page (month, fixed, instalments, goals, events, analysis, settings)', bad);
    const nav = await ev(() => [...document.querySelectorAll('nav button[data-v]')].map(b => ({ v: b.dataset.v, svg: !!b.querySelector('svg.ic'), lab: (b.querySelector('span') || {}).textContent })));
    ok(nav.length === 5 && nav.every(x => x.svg && x.lab), 'every tab has an icon over its label (five places)', nav);
    ok(await ev(() => getComputedStyle(document.querySelector('nav button')).flexDirection === 'column'), 'the icon sits above the label');
    // the header buttons draw icons and the eye changes when the numbers are hidden
    await goTab('m'); await page.waitForTimeout(300);
    const e1 = await ev(() => ({ gear: !!document.querySelector('nav button[data-v="g"] svg.ic'), eye: document.querySelector('#eye').innerHTML }));
    await page.click('#eye'); await page.waitForTimeout(300);
    const e2 = await ev(() => document.querySelector('#eye').innerHTML);
    ok(e1.gear && e1.eye.includes('<svg') && e2.includes('<svg') && e1.eye !== e2, 'the settings tab and the eye are icons, and the eye closes when numbers are hidden', { e1: e1.eye.slice(0, 40), e2: e2.slice(0, 40) });
    await page.click('#eye'); await page.waitForTimeout(200);
    // groups
    const gr = await ev(() => ({ heads: document.querySelectorAll('.gh.gb').length, withIcon: document.querySelectorAll('.gh.gb .ico svg.ic').length, all: GR.every(g => typeof IC[g[2]] === 'string'), names: GR.every(g => gname(g[0]) === g[1]) }));
    ok(gr.heads > 3 && gr.heads === gr.withIcon && gr.all && gr.names, 'every group header on the month page has its own icon, and names have no icon in text', gr);
    // old saved emoji (custom events from v1.5 and older) still show as icons
    await ev(() => { D.ev.c = [{ id: 'o1', n: 'ميلاد قديم', d: '2026-12-20', rep: 'y', lead: [1], ic: '🎂' }, { id: 'o2', n: 'رحلة قديمة', d: '2026-12-22', rep: '0', lead: [1], ic: '✈️' }, { id: 'n1', n: 'بيت جديد', d: '2026-12-24', rep: '0', lead: [1], ic: 'home' }, { id: 'o3', n: 'بلا رمز', d: '2026-12-26', rep: '0', lead: [1] }]; save(); });
    const mt = await ev(() => ['o1', 'o2', 'n1', 'o3'].map(k => evMeta('c:' + k).ic));
    ok(JSON.stringify(mt) === JSON.stringify(['cake', 'plane', 'home', 'calendar']), 'old emoji, new names and a missing icon all resolve to icon names', mt);
    await goTab('e'); await page.waitForTimeout(500);
    await ev(() => { EVS.sel = '2026-12-20'; });
    const list = await ev(() => { const t = document.body.innerText; return { pic: /\p{Extended_Pictographic}/u.test(t), n: document.querySelectorAll('.evr .evi svg.ic').length }; });
    ok(!list.pic, 'the events list has no emoji even with old events', list);
    // the editor: eight icon buttons with names for a screen reader, and the chosen icon name is what gets saved
    await ev(() => evCustomSheet('o1')); await sheetUp('#evic');
    const pk = await ev(() => [...document.querySelectorAll('#evic button')].map(b => ({ n: b.dataset.evIc, svg: !!b.querySelector('svg.ic'), lab: b.getAttribute('aria-label'), on: b.getAttribute('aria-pressed') })));
    ok(pk.length === 8 && pk.every(x => x.svg && x.lab) && pk.filter(x => x.on === 'true').map(x => x.n).join() === 'cake', 'the picker has eight icon buttons, each named, with the old birthday emoji shown as the cake', pk);
    await page.click('#evic [data-ev-ic="gift"]'); await page.click('#evok'); await page.waitForTimeout(200);
    ok(await ev(() => D.ev.c.find(x => x.id === 'o1').ic) === 'gift', 'saving stores the icon name, not an emoji');
    // notifications are text: no icon names or markup leak into a reminder title
    await ev(() => { D.ev.f['c:o1'] = { on: 1, lead: [1] }; save(); evSync(); });
    const nt = await ev(() => (window.__sched || []).filter(r => /ميلاد قديم/.test(r.title || '')).map(r => r.title));
    ok(nt.length > 0 && nt.every(t => !/\p{Extended_Pictographic}/u.test(t) && !/<|gift|cake/.test(t)), 'reminder titles are plain text: the event name and the lead, no emoji and no icon name', nt);
    // toasts: an icon before the text, and the text is still the only text
    await ev(() => { fxToast('تم الحفظ', 'check'); });
    const tt = await ev(() => { const e = [...document.querySelectorAll('.fxm')].pop(); return { svg: !!e.querySelector('svg.ic'), txt: e.textContent }; });
    ok(tt.svg && tt.txt === 'تم الحفظ', 'a toast shows the icon and only the message as text', tt);
    await ev(() => { fxToast('تم الحفظ', 'check'); fxToast('تم الحفظ', 'check'); });
    ok(await ev(() => [...document.querySelectorAll('.fxm')].filter(e => e.textContent === 'تم الحفظ').length) === 1, 'the same toast twice stays one');
    // a hostile icon name or class never produces markup
    ok(await ev(() => ic('x"><img src=x onerror=alert(1)>') === '' && !ic('home', '"><img>').includes('<img')), 'unknown names give nothing and the class argument is cleaned');
    await goTab('m');
    await shot('15-icons-month');
    await goTab('e'); await shot('16-icons-events');
  });

  // ---------- 0g. v1.4.1: donations and gifts are groups of their own ----------
  await section('donations and gifts', async () => {
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(300);
    ok(await ev(() => gname('give') === 'التبرعات' && gname('gift') === 'الهدايا والإهداءات' && GR.every(g => typeof IC[g[2]] === 'string')), 'the two groups exist with their names');
    ok(await ev(() => GR.map(g => g[0]).join() === 'fam,bills,subs,car,inst,debt,food,care,shop,save,hobby,give,gift,other'), 'they sit before "other" and the others are unchanged');
    const g = await ev(() => ['EHSAN PLATFORM', 'جمعية خيرية', 'Gift Box', 'متجر هدايا', 'Starbucks', 'Mobily', 'Jarir'].map(n => smsGroupGuess(n, 'purchase')[1]).join());
    ok(g === 'give,give,gift,gift,food,bills,shop', 'merchant names for charities and gifts are guessed, the others keep their groups', g);
    await ev(() => qsheet()); await page.waitForTimeout(200);
    const sh = await ev(() => document.getElementById('shb').innerText);
    ok(sh.includes('التبرعات') && sh.includes('الهدايا والإهداءات') || (await ev(() => [...document.querySelectorAll('#shb option')].map(o => o.textContent).join('|'))).includes('التبرعات'), 'the quick expense sheet offers them');
    await ev(() => closeSh());
    await ev(() => { S.m[11].x.push(['تبرع لجمعية', 100, 1, 0, '', '', '', '', 'give', 0, '', 0], ['هدية صديقة', 150, 0, 1, '', '', '', '', 'gift', 0, '', 0]); save(); go('m', 11); });
    await page.waitForTimeout(300);
    const t = await text();
    ok(t.includes('التبرعات') && await ev(() => !!document.querySelector('[data-cap="give"] svg.ic') && !!document.querySelector('[data-cap="gift"] svg.ic')) && t.includes('الهدايا والإهداءات') && t.includes('تبرع لجمعية') && t.includes('هدية صديقة'), 'the month page shows a section for each with its entries');
    ok(await ev(() => { const r = tot(11).r; return r.filter(o => o.g === 'give').length === 1 && r.filter(o => o.g === 'gift').length === 1; }), 'the entries count in the month like any other');
  });

  // ---------- 0f. v1.4.0: weekly expenses and "clean the month" ----------
  await section('weekly expenses', async () => {
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(300);
    await ev(() => { S.items.push({ id: '99', n: 'وقود السيارة', c: 0, g: 'car' }); for (let b = 1; b <= 12; b++) S.m[b].v['99'] = [500, 0]; save(); });
    await goTab('f'); await page.waitForSelector('[data-wk-new]');
    ok((await text()).includes('المصروف الأسبوعي'), 'the Fixed page has the weekly expense card');
    await page.click('[data-wk-new]'); await sheetUp('#ws');
    ok((await ev(() => document.getElementById('w1').value)) === 'بنزين', 'the name starts as بنزين');
    await page.fill('#w2', '100'); await page.selectOption('#w3', '4'); await ev(() => { const d = document.getElementById('w4'); d.value = '2026-10-01'; d.dispatchEvent(new Event('input')); });
    await page.selectOption('#w7', '99');
    const pv = await ev(() => document.getElementById('w9').textContent);
    ok(pv.includes('ديسمبر') && pv.includes('5 أسابيع') && pv.includes('500'), 'the preview counts the Thursdays of this pay period', pv);
    await page.click('#ws'); await page.waitForTimeout(300);
    const r1 = await ev(() => {
      const cnt = (y, b) => D.yrs[y].m[b].x.filter(q => q[12] === D.wk[0].id);
      const c = (y, b) => cnt(y, b).map(q => q[2]).join('');
      return { n: D.wk.length, b9: cnt(2026, 9).length, b10: cnt(2026, 10).length, b11: cnt(2026, 11).length, b12: cnt(2026, 12).length, p9: c(2026, 9), p10: c(2026, 10), p11: c(2026, 11), first: cnt(2026, 9)[0][13], y27: cnt(2027, 1).length, hw: D.wk[0].hw, dowHw: new Date(D.wk[0].hw + 'T12:00:00').getDay(), q0: cnt(2026, 11)[1].slice(0, 5).join('|') + '|' + cnt(2026, 11)[1][8] + '|' + cnt(2026, 11)[1][9] };
    });
    ok(r1.n === 1 && r1.b9 === 4 && r1.b10 === 4 && r1.b11 === 5 && r1.b12 === 4 && r1.y27 === 5, 'one entry per Thursday in each pay period (4, 4, 5, 4, and 5 in the next year)', r1);
    ok(r1.p9 === '1111' && r1.p10 === '1111' && r1.p11 === '00000', 'weeks in closed months are saved as paid, the current period starts unpaid', r1);
    ok(r1.first === '2026-10-01' && r1.dowHw === 4 && r1.hw > '2028-01-10' && r1.hw <= '2028-01-25', 'it is written ahead to the end of the last year the app has', r1);
    ok(r1.q0.startsWith('بنزين|100|0|0|أسبوعي • الخميس 03/12') && r1.q0.endsWith('|car|3'), 'an entry carries the name, amount, date note, car group and day', r1.q0);
    const rep = await ev(() => ({ old: !!S.m[10].v['99'], b9: !!S.m[9].v['99'], cur: !!S.m[11].v['99'], next: !!S.m[12].v['99'] }));
    ok(rep.old && rep.b9 && !rep.cur && !rep.next, 'the monthly fuel item it replaces stops from this month; closed months keep it', rep);
    ok((await ev(() => document.getElementById('sh').classList.contains('on'))) === false, 'the sheet closes after saving');
    let t = await text();
    ok(t.includes('أكتوبر 2026') && t.includes('نوفمبر 2026') && t.includes('المجموع المدفوع') && t.includes('800'), 'the Fixed page lists each month with what was paid and the total', t.slice(t.indexOf('المصروف الأسبوعي'), t.indexOf('المصروف الأسبوعي') + 500));
    ok((await text()).includes('ديسمبر 2026 •') && !(await text()).includes('يناير 2027 •'), 'the current month is listed, months that have not started are not');
    await page.setViewportSize({ width: 320, height: 700 });
    ok((await settledWide()) <= 0, 'the Fixed page has no horizontal scroll at 320px');
    await shot('21-fixed-weekly');
    await page.setViewportSize({ width: 390, height: 844 });
    await ev(() => go('m', 11)); await page.waitForTimeout(250);
    t = await text();
    ok(t.includes('أسبوعي • الخميس') && t.includes('السيارة والمواصلات'), 'the entries show on the month page under the car group', t.slice(0, 80));
    // edit the amount: only open weeks change
    await goTab('f'); await page.click('[data-wk-open]'); await sheetUp('#ws');
    ok(await ev(() => document.getElementById('w4').disabled), 'the start date cannot be changed when editing');
    await page.fill('#w2', '120'); await page.click('#ws'); await page.waitForTimeout(250);
    const r2 = await ev(() => { const e = D.yrs[2026].m[11].x.filter(q => q[12] === D.wk[0].id), c = D.yrs[2026].m[10].x.filter(q => q[12] === D.wk[0].id); return { a: e.map(q => q[1]).join(), closed: c.map(q => q[1]).join(), next: D.yrs[2027].m[1].x.filter(q => q[12] === D.wk[0].id).map(q => q[1]).join() }; });
    ok(r2.a === '120,120,120,120,120' && r2.closed === '100,100,100,100' && r2.next === '120,120,120,120,120', 'a new amount reaches the open weeks, closed ones keep theirs', r2);
    // paid weeks keep their amount
    await ev(() => { D.yrs[2026].m[11].x.filter(q => q[12] === D.wk[0].id)[0][2] = 1; save(); });
    await goTab('f'); await page.click('[data-wk-open]'); await sheetUp('#ws');
    await page.fill('#w2', '130'); await page.click('#ws'); await page.waitForTimeout(250);
    const r3 = await ev(() => D.yrs[2026].m[11].x.filter(q => q[12] === D.wk[0].id).map(q => q[1]).join());
    ok(r3 === '120,130,130,130,130', 'a week already paid keeps its amount', r3);
    // change the weekday: weeks after today move, earlier ones stay
    await goTab('f'); await page.click('[data-wk-open]'); await sheetUp('#ws');
    await page.selectOption('#w3', '5'); await page.click('#ws'); await page.waitForTimeout(250);
    const r4 = await ev(() => D.yrs[2026].m[11].x.filter(q => q[12] === D.wk[0].id).map(q => q[13]).join());
    ok(r4 === '2026-11-26,2026-12-03,2026-12-04,2026-12-11,2026-12-18,2026-12-25', 'a new weekday applies from tomorrow on', r4);
    // a week she deleted by hand is not written again, even after the app restarts
    await ev(() => { const X = D.yrs[2026].m[11].x, i = X.findIndex(q => q[13] === '2026-12-11'); X.splice(i, 1); save(); });
    await page.goto(PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
    const r5 = await ev(() => D.yrs[2026].m[11].x.filter(q => q[12] === D.wk[0].id).map(q => q[13]).join());
    ok(r5 === '2026-11-26,2026-12-03,2026-12-04,2026-12-18,2026-12-25', 'a week deleted by hand stays deleted after a restart', r5);
    ok((await ev(() => D.wk.length)) === 1, 'and the rule is not duplicated');
    // delete the rule: open weeks go, closed and paid ones stay
    await goTab('f'); await page.click('[data-wk-open]'); await sheetUp('#wd');
    await page.click('#wd'); ok((await ev(() => D.wk.length)) === 1, 'first tap on delete changes nothing');
    await page.click('#wd'); await page.waitForTimeout(250);
    const r6 = await ev(() => { let all = 0, open = 0, paidOpen = 0; Object.keys(D.yrs).forEach(y => { for (let b = 1; b <= 12; b++) D.yrs[y].m[b].x.forEach(q => { if (q[12]) { all++; if (!fxLocked(+y, b)) { open++; if (q[2]) paidOpen++; } } }); }); return { rules: D.wk.length, all, open, paidOpen }; });
    ok(r6.rules === 0 && r6.all === 9 && r6.open === 1 && r6.paidOpen === 1, 'deleting the rule keeps closed weeks and the paid one, removes the other open weeks', r6);
  });

  await section('clean the month', async () => {
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(300);
    await goTab('g', '#rs'); await page.waitForSelector('#rs'); await page.click('#rs'); await page.click('#rs'); await page.waitForTimeout(300);
    await ev(() => {
      S.items.push({ id: 't1', n: 'مقاضي', c: 1, g: 'food' }, { id: 't2', n: 'قهوة الصباح', c: 1, g: 'food' }, { id: 't3', n: 'إيجار', c: 0, g: 'fam', fx: 1 }, { id: 't4', n: 'قسط قديم', c: 0, g: 'inst' });
      S.m[11].v['t1'] = [200, 0]; S.m[11].v['t2'] = [50, 1]; S.m[11].v['t3'] = [900, 0]; S.m[11].v['t4'] = [300, 0];
      S.m[11].x.push(['سوق', 80, 1, 0, '', '', '', '', 'shop', 0, '', 0], ['جهاز: 1/3', 100, 0, 0, '', '', 'p1', '1/3', 'inst', 0, '', 0], ['بنزين', 100, 0, 0, '', '', '', '', 'car', 3, '', 0]);
      S.m[11].x[S.m[11].x.length - 1][12] = 'wkx';
      S.m[9].v['t1'] = [70, 1]; save(); go('m', 11);
    });
    await page.waitForSelector('#clbox'); await page.waitForTimeout(200);
    let t = await text();
    ok(t.includes('تنظيف ديسمبر (3 بند)'), 'the month page ends with a clean button that counts the ordinary entries (2 items + 1 extra)', t.slice(-200));
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]');
    t = await text();
    ok(t.includes('حذف 3 بند') && t.includes('منها 2 مدفوع') && t.includes('مقاضي') && t.includes('قهوة الصباح') && t.includes('سوق'), 'the confirmation names what will go and how much of it is paid', t.slice(-420));
    ok(!(await text()).includes('تنظيف ديسمبر (3 بند)') && (await ev(() => S.m[11].v['t1'] !== undefined)), 'nothing is deleted before the confirmation');
    await page.click('[data-cl-no]'); await page.waitForTimeout(200);
    ok((await ev(() => S.m[11].v['t1'][0])) === 200 && (await text()).includes('تنظيف ديسمبر (3 بند)'), 'cancel keeps everything and brings the button back');
    await page.click('[data-cl-go]'); await page.waitForSelector('[data-cl-yes]'); await hold('[data-cl-yes]'); await page.waitForTimeout(300);
    const r = await ev(() => ({ t1: S.m[11].v['t1'], t2: S.m[11].v['t2'], t3: S.m[11].v['t3'], t4: S.m[11].v['t4'], x: S.m[11].x.map(q => q[0]).join('|'), old: S.m[9].v['t1'], items: S.items.length, rt1: S.items.find(i => i.id === 't1').rt, now: fxNow() }));
    ok(r.t1 === undefined && r.t2 === undefined && r.t3[0] === 900 && r.t4[0] === 300 && r.x === 'جهاز: 1/3|بنزين', 'ordinary entries are gone; the fixed item, the old installment item, the installment and the weekly entry stay', r);
    ok(r.old[0] === 70 && r.items === 3 && r.rt1 === r.now, 'closed months keep their figures; an item with past amounts is retired from now on, one without is removed', r);
    t = await text();
    ok(!t.includes('مقاضي') && !t.includes('قهوة الصباح') && t.includes('إيجار') && t.includes('ما فيه بنود عادية'), 'the page no longer shows them, and the button says there is nothing left', t.slice(0, 80));
    ok(await ev(() => document.querySelector('[data-cl-go]').disabled), 'the button is disabled when nothing is left to clean');
    await ev(() => go('m', 9)); await page.waitForTimeout(250);
    ok((await ev(() => !document.getElementById('clbox'))), 'a closed month has no clean button');
    ok((await text()).includes('مقاضي'), 'the closed month still shows the cleaned item with its figure');
    await ev(() => go('m', 12)); await page.waitForTimeout(250);
    ok((await ev(() => !document.getElementById('clbox'))), 'a later month has no clean button either (the button works on the current month)');
    await goTab('f');
    ok((await ev(() => !document.getElementById('clbox'))), 'and the other pages do not either');
  });

  // ---------- 0e. v1.3.2: after a redraw (no card animation) the first card must stay above the header ----------
  await section('first card stays above the header', async () => {
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(300);
    const covered = () => ev(() => {
      const c = document.querySelector('.wrap .card'), h = document.querySelector('.hd').getBoundingClientRect(), b = c.getBoundingClientRect();
      if (b.top >= h.bottom - 8) return 'no-overlap';
      const el = document.elementFromPoint(b.left + b.width / 2, b.top + 6);
      return c.contains(el) ? 'above' : 'covered';
    });
    for (const v of ['m', 'f', 'p', 'o', 'e', 's']) {
      await goTab(v); await page.waitForTimeout(900);
      await ev(() => document.getElementById('app').classList.add('noan')); await page.waitForTimeout(100);
      const r = await covered();
      // the pages with a two-way switch on top (f p o e) start their first card below the header; the others start under it and must stay above it
      ok(r === (/[fpoe]/.test(v) ? 'no-overlap' : 'above'), 'tab ' + v + ': with animations off the first card is not hidden under the header', r);
    }
    // the check can see the old behaviour: with the card made static again it reports covered (on a page whose first card starts under the header)
    await goTab('s'); await page.waitForTimeout(900);
    await ev(() => { const s = document.createElement('style'); s.id = 'oldcss'; s.textContent = '.noan .card{position:static!important}'; document.head.appendChild(s); document.getElementById('app').classList.add('noan'); });
    await page.waitForTimeout(100);
    const old = await covered();
    ok(old === 'covered', 'sanity: the check reports covered when the card is static (the old behaviour)', old);
    await ev(() => document.getElementById('oldcss').remove());
  });

  // ---------- 0d. v1.3.1: the build without the SMS permission (Play Protect blocks installing the one with it) ----------
  await section('no-SMS-permission build: share and paste', async () => {
    await page.goto(PAGE); await ev(() => sessionStorage.clear()); await page.goto(PAGE);
    await page.waitForSelector('#app .card'); await page.waitForTimeout(300);
    await ev(() => sessionStorage.setItem('__smsperm', 'unavailable'));
    await goTab('g', '#smst'); await page.waitForSelector('#smst');
    let t = await text();
    ok(t.includes('هذي النسخة ما تقرا الرسائل لحالها') && t.includes('مشاركة'), 'settings explain this build and the two ways to bring a message in');
    ok(!(await ev(() => !!document.getElementById('smask') || !!document.getElementById('smmode') || !!document.getElementById('smrng') || !!document.getElementById('smopen'))), 'no permission button, no mode or range controls, no app-info steps');
    ok(!!(await ev(() => document.getElementById('smpt'))), 'the paste box is still there');
    ok((await ev(() => smsScan())) === 0 && (await ev(() => window.__smsChanged && (window.__smsChanged(), true))), 'scanning and the permission callback do nothing without the permission');

    // share a message from the Messages app (the page picks it up when the app comes to the front)
    const body = 'Purchase SAR 58.25 at HALA CAFE card ending 1234';
    await ev(b => sessionStorage.setItem('__shared', b), body);
    await ev(() => window.__resumed());
    await sheetUp('#smok');
    const r1 = await ev(() => ({ n: D.sms.pend.length, mer: D.sms.pend[0].mer, amt: D.sms.pend[0].amt, src: D.sms.pend[0].src, hasDate: !!document.getElementById('sm6') }));
    ok(r1.n === 1 && r1.mer === 'HALA CAFE' && r1.amt === 58.25 && r1.src === '' && r1.hasDate, 'a shared message opens the review at once, with a date field because the message has no sender time', r1);
    ok((await ev(() => NAT.shared())) === '', 'the shared text is taken once');
    // a message with no date in it is dated now; she moves it to an earlier month with the date field
    const before = await ev(() => document.getElementById('shb').innerText);
    ok(before.includes('تنحسب في ديسمبر'), 'with no date in the text it lands in the current period', before.slice(0, 200));
    await page.fill('#sm1', 'قهوة هلا'); await page.fill('#sm2', '60');
    await page.fill('#sm6', '2026-10-12'); await page.waitForTimeout(250);
    const r2 = await ev(() => ({ date: document.getElementById('sm6').value, nm: document.getElementById('sm1').value, am: document.getElementById('sm2').value, head: document.getElementById('shb').innerText, ts: new Date(D.sms.pend[0].ts).toISOString().slice(0, 10) }));
    ok(r2.date === '2026-10-12' && r2.nm === 'قهوة هلا' && r2.am === '60', 'changing the date keeps the name and amount she typed', r2);
    ok(r2.head.includes('12/10/2026') && r2.head.includes('تنحسب في أكتوبر') && r2.head.includes('مقفل'), 'the review now shows the new date, its period (October, a closed one) and the closed-month rule', r2.head.slice(0, 260));
    const mx = await ev(() => document.getElementById('sm6').max);
    ok(/^\d{4}-\d{2}-\d{2}$/.test(mx), 'the date cannot be in the future');
    const x10 = await ev(() => D.yrs[2026].m[9].x.length);
    await page.click('#smok'); await page.waitForTimeout(250);
    const q = await ev(() => D.yrs[2026].m[9].x.slice(-1)[0]);
    ok((await ev(() => D.yrs[2026].m[9].x.length)) === x10 + 1 && q[0] === 'قهوة هلا' && q[1] === 60 && q[2] === 1 && q[4].includes('12/10/2026'), 'it is added to October as a new paid entry carrying the date she set', q);
    ok((await ev(() => D.sms.pend.length)) === 0, 'and leaves the list');

    // a message that already has a date in its text keeps it; a second share of the same text is recognised
    await ev(() => sessionStorage.setItem('__shared', 'Purchase SAR 31.00 at JARIR card ending 1234 On 05/11/26 14:00'));
    await ev(() => window.__resumed()); await sheetUp('#smok');
    ok((await ev(() => document.getElementById('sm6').value)) === '2026-11-05', 'the date inside the text is used (5 Nov)');
    await ev(() => closeSh());
    await ev(() => sessionStorage.setItem('__shared', 'Purchase SAR 31.00 at JARIR card ending 1234 On 05/11/26 14:00'));
    await ev(() => window.__resumed()); await page.waitForTimeout(250);
    ok((await ev(() => D.sms.pend.length)) === 1 && (await ev(() => document.getElementById('fxt') && document.getElementById('fxt').innerText)).includes('موجودة أصلاً'), 'sharing the same message twice does not add it twice and says so');
    await ev(() => { D.sms.pend = []; save(); });

    // a message the parser cannot read
    await ev(() => sessionStorage.setItem('__shared', 'hello, are you coming tonight?'));
    await ev(() => window.__resumed()); await page.waitForTimeout(250);
    ok((await ev(() => D.sms.pend.length)) === 0 && (await ev(() => document.getElementById('fxt') && document.getElementById('fxt').innerText)).includes('ما فهمت'), 'an unreadable message adds nothing and says so');

    // several messages in one share
    await ev(() => sessionStorage.setItem('__shared', 'Purchase SAR 11.00 at A card ending 1234 On 02/12/26 09:00\n\nPurchase SAR 12.00 at B card ending 1234 On 02/12/26 10:00'));
    await ev(() => window.__resumed()); await sheetUp('#smok');
    ok((await ev(() => D.sms.pend.length)) === 2 && (await ev(() => document.getElementById('shb').innerText)).includes('(1 من 2)'), 'two messages in one share both reach the list');
    await ev(() => { closeSh(); D.sms.pend = []; save(); });

    // the page started by the share (cold start): picked up by init
    await ev(() => sessionStorage.setItem('__shared', 'Purchase SAR 19.00 at COLD card ending 1234 On 02/12/26 09:00'));
    await page.goto(PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(900);
    ok((await ev(() => D.sms.pend.length)) === 1 && (await ev(() => D.sms.pend[0].mer)) === 'COLD', 'a share that starts the app is picked up once the page has loaded');
    await ev(() => { closeSh(); D.sms.pend = []; save(); });

    // the build with the permission still behaves as before (denied -> ask button)
    await ev(() => sessionStorage.setItem('__smsperm', 'denied'));
    await goTab('g', '#smask'); await page.waitForSelector('#smask');
    ok(!!(await ev(() => document.getElementById('smask'))) && !(await text()).includes('هذي النسخة ما تقرا الرسائل لحالها'), 'with the permission declared (denied) the settings offer to enable it');

    // narrow screen
    await page.setViewportSize({ width: 320, height: 700 });
    await ev(() => sessionStorage.setItem('__smsperm', 'unavailable'));
    await ev(() => sessionStorage.setItem('__shared', 'Purchase SAR 21.00 at NARROW SHOP card ending 1234 On 02/12/26 11:00'));
    await ev(() => window.__resumed()); await sheetUp('#smok');
    ok(await ev(() => { const b = document.getElementById('shb'); return b.scrollWidth <= b.clientWidth + 1; }), 'the review with the date field fits a 320px screen');
    await shot('19-share-review');
    await ev(() => { closeSh(); D.sms.pend = []; save(); });
    await goTab('g', '#smst'); await page.waitForSelector('#smst');
    ok((await settledWide()) <= 0, 'settings of the no-permission build have no horizontal scroll at 320px');
    await shot('20-sms-settings-nopermission');
    await page.setViewportSize({ width: 390, height: 844 });
    await goTab('g', '#rs'); await page.waitForSelector('#rs');
    await page.click('#rs'); await page.click('#rs'); await page.waitForTimeout(200);
  });

  // ---------- 1. empty first run ----------
  await section('empty start', async () => {
    await page.goto(PAGE);
    await page.waitForSelector('#app .card');
    const t = await text();
    ok(t.includes('البدء من الصفر'), 'month page shows the first-run guide');
    const d = await ev(() => D);
    const y = d.yrs[d.cur];
    ok(JSON.stringify(Object.keys(d.yrs)) === '["2026","2027"]', 'years are created by themselves (2026 now, 2027 ready from October)', Object.keys(d.yrs));
    ok(Object.keys(d.yrs).every(k => d.yrs[k].items.length === 0) && y.s === 0 && d.fxs.length === 0 && Object.keys(d.fxt).length === 0, 'database starts empty (no items, no salary, no history)');
    ok(d.goals.length === 0 && d.plans.length === 0 && !d.base, 'no goals, no installments, no savings base');
    ok(d.cur === 2026, 'starts in the current year', d.cur);
    for (const v of ['f', 'p', 'o', 'e', 's', 'g', 'm']) {
      await goTab(v);
      const bt = await text();
      ok(!/NaN|undefined|Infinity|\[object/.test(bt), 'tab ' + v + ' has no NaN/undefined text');
      const wide = await settledWide();
      ok(wide <= 0, 'tab ' + v + ' has no horizontal scroll', wide);
    }
    await shot('01-empty-month');
    const fonts = await ev(() => Array.from(document.fonts).filter(f => f.status === 'loaded').map(f => f.family + f.weight).length);
    ok(fonts > 0, 'bundled fonts load from the app (no network)', fonts);
  });

  // ---------- 2. salary, fixed items, price changes ----------
  await section('salary and fixed items', async () => {
    await goTab('g', '#s3');
    ok(!(await ev(() => !!$('s1'))) && !(await ev(() => !!$('ny'))), 'settings no longer ask for salary or a manual new-year button');
    await page.fill('#s3', '12000'); await page.click('#ss'); await page.waitForTimeout(120);
    ok((await ev(() => D.yrs[2026].goal)) === 12000, 'yearly savings goal saved');

    await goTab('f');
    ok((await text()).includes('ما حطيتي راتبك بعد'), 'fixed page explains the empty state');
    await shot('02a-fixed-empty');
    await page.click('[data-fx-sal]'); await sheetUp('#fxs');
    ok((await ev(() => +$('fxf').value)) === NOWK, 'first salary defaults to starting this month');
    await page.fill('#f1', '9000'); await page.click('#fxs'); await page.waitForTimeout(100);
    let sl = await ev(() => D.fxs);
    ok(sl.length === 1 && sl[0].f === NOWK && sl[0].a === 9000, 'salary saved with its start month', sl);
    ok((await text()).includes('راتبك في ديسمبر 2026 (راتب نوفمبر)'), 'page shows the salary for the current month');
    ok((await ev(() => [msal(10), msal(11), msal(12)])).join() === '0,9000,9000', 'months before the start month have no salary', await ev(() => [msal(10), msal(11), msal(12)]));

    // salary raise from January 2027
    await page.click('[data-fx-sal]'); await sheetUp('#fxs');
    ok((await ev(() => +$('fxf').value)) === NOWK + 1, 'a salary update defaults to next month');
    await page.fill('#f1', '9500'); await page.selectOption('#fxf', String(K(2027, 1))); await page.click('#fxs'); await page.waitForTimeout(100);
    const sal = await ev(() => { const g = (y, b) => { const k = S; S = D.yrs[y]; const v = msal(b); S = k; return v; }; return [g(2026, 11), g(2026, 12), g(2027, 1), g(2027, 12)]; });
    ok(sal.join() === '9000,9000,9500,9500', 'new salary applies from the chosen month only', sal);
    await shot('02b-fixed-salary');

    // fixed item
    await page.click('[data-fx-new]'); await sheetUp('#fxs');
    await shot('02c-fixed-sheet');
    await page.click('#fxs');
    ok((await text()).includes('المبلغ الشهري مطلوب'), 'saving a fixed item without an amount explains what is missing');
    await page.fill('#f1', 'إيجار'); await page.fill('#fxa', '2500'); await page.click('#fxs'); await page.waitForTimeout(120);
    const info = await ev(() => { const id = D.yrs[2026].items.find(i => i.n === 'إيجار').id; const g = (y, b) => { const c = D.yrs[y].m[b].v[id]; return c ? c[0] : null; }; return { id, oct: g(2026, 10), nov: g(2026, 11), dec: g(2026, 12), jan: g(2027, 1), dec27: g(2027, 12), in27: D.yrs[2027].items.some(i => i.id === id && i.fx) }; });
    ok(info.oct === null && info.nov === 2500 && info.dec === 2500 && info.jan === 2500 && info.dec27 === 2500 && info.in27, 'fixed item fills every month from its start, in both years', info);
    ST.RENT = info.id;
    await goTab('m');
    ok((await text()).includes('إيجار') && await ev(() => [...document.querySelectorAll('.it')].some(e => e.textContent.includes('إيجار') && e.querySelector('svg.ic'))), 'fixed item shows with a pin on the month page');
    await shot('02d-month-fixed');

    // pay this month's rent, then raise the price from now: the paid month must not change
    await page.click('[data-t="0|' + info.id + '"]'); await page.waitForTimeout(120);
    await goTab('f');
    ok((await text()).includes('إيجار') && (await text()).includes('مجموع الثوابت'), 'fixed page lists the item and its total');
    await page.click('[data-fx-open]'); await sheetUp('#fxs');
    await page.fill('#fxa', '2600'); await page.click('#fxs'); await page.waitForTimeout(120);
    let c = await ev(id => { const g = (y, b) => D.yrs[y].m[b].v[id]; return { nov: g(2026, 11), dec: g(2026, 12)[0], jan: g(2027, 1)[0] }; }, info.id);
    ok(c.nov[0] === 2500 && c.nov[1] === 1 && c.dec === 2600 && c.jan === 2600, 'price change keeps the paid month and updates later ones', c);

    // edit December by hand ("this month only"), then schedule another raise from April 2027
    await goM(12);
    await page.click('[data-e="0|' + info.id + '"]'); await sheetUp('#f2');
    ok((await ev(() => $('f9w').style.display)) === 'none', 'scope choice is hidden until the amount is changed');
    await page.fill('#f2', '2000');
    ok((await ev(() => $('f9w').style.display)) === 'block', 'scope choice appears when the amount changes');
    await page.click('#fs'); await page.waitForTimeout(120);
    ok((await ev(id => D.yrs[2026].m[12].v[id][0] + '|' + !!(D.yrs[2026].m[12].au || {})[id], info.id)) === '2000|false', 'a month she edits herself becomes manual');
    await goTab('f');
    await page.click('[data-fx-open]'); await sheetUp('#fxs');
    await page.fill('#fxa', '2800'); await page.selectOption('#fxf', String(K(2027, 3))); await page.click('#fxs'); await page.waitForTimeout(120);
    c = await ev(id => { const g = (y, b) => D.yrs[y].m[b].v[id][0]; return [g(2026, 12), g(2027, 1), g(2027, 2), g(2027, 3), g(2027, 12)]; }, info.id);
    ok(c.join() === '2000,2600,2600,2800,2800', 'a later price change starts at its month and leaves manual months alone', c);
    const t = await text();
    ok(/يصير 2,800 من أبريل 2027/.test(t), 'fixed page announces the coming price change', t.slice(0, 300));
    await shot('02e-fixed-list');
    await page.click('[data-fx-open]'); await sheetUp('#fxs');
    ok((await ev(() => document.querySelectorAll('[data-fxh]').length)) === 2, 'price history lists both entries');
    await shot('02f-fixed-history');
    await page.click('#fxx');
  });

  // ---------- 2b. regular items carry forward ----------
  await section('regular items', async () => {
    await goM(11);
    await fab();
    ok((await ev(() => $('f4').value)) === '1', 'new item defaults to "every month from now"');
    await page.fill('#f1', 'كهرباء'); await page.fill('#f2', '300'); await page.click('#fs'); await page.waitForTimeout(120);
    const e = await ev(() => { const id = D.yrs[2026].items.find(i => i.n === 'كهرباء').id; const g = (y, b) => { const c = D.yrs[y].m[b].v[id]; return c ? c[0] : null; }; return { id, oct: g(2026, 10), nov: g(2026, 11), dec: g(2026, 12), may27: g(2027, 5), fx: !!D.yrs[2026].items.find(i => i.id === id).fx }; });
    ok(e.oct === null && e.nov === 300 && e.dec === 300 && e.may27 === 300 && !e.fx, 'item added with "every month" appears in all later months by itself', e);
    ST.ELEC = e.id;
    await fab(); await page.fill('#f1', 'هدية'); await page.fill('#f2', '100'); await page.selectOption('#f4', '0'); await page.click('#fs'); await page.waitForTimeout(120);
    ok((await ev(() => S.m[11].x.length)) === 1 && (await ev(() => D.yrs[2026].m[12].x.length)) === 0, '"this month only" stays in this month');
    await fab(); await page.fill('#f1', 'اشتراك مؤقت'); await page.fill('#f2', '50'); await page.selectOption('#f4', '2'); await page.click('#fs'); await page.waitForTimeout(120);
    ok((await ev(() => D.yrs[2026].items.find(i => i.n === 'اشتراك مؤقت').fx)) === 1, '"fixed" option puts the item on the Fixed page');
    ST.TEMP = await ev(() => D.yrs[2026].items.find(i => i.n === 'اشتراك مؤقت').id);

    // change the price from December on
    await goM(12);
    await page.click('[data-e="0|' + e.id + '"]'); await sheetUp('#f2');
    await page.fill('#f2', '350'); await page.selectOption('#f9', '1'); await page.click('#fs'); await page.waitForTimeout(120);
    let g = await ev(id => { const f = (y, b) => D.yrs[y].m[b].v[id][0]; return [f(2026, 11), f(2026, 12), f(2027, 2)]; }, e.id);
    ok(g.join() === '300,350,350', '"from this month on" leaves earlier months and updates later ones', g);
    ok(!/NaN|undefined/.test(await text()), 'month page with carried items has no NaN');

    // stop from December: earlier month stays, later months disappear
    await page.click('[data-e="0|' + e.id + '"]'); await sheetUp('#f10');
    await page.click('#f10'); ok((await ev(() => $('f10').textContent)).includes('تأكيد'), 'stop asks for confirmation');
    await page.click('#f10'); await page.waitForTimeout(120);
    g = await ev(id => { const f = (y, b) => { const c = D.yrs[y].m[b].v[id]; return c ? c[0] : null; }; return [f(2026, 11), f(2026, 12), f(2027, 2)]; }, e.id);
    ok(g.join() === '300,,', 'stopping removes later months and keeps earlier ones', g);

    // delete the temporary fixed item from the Fixed page: gone from every year
    await goTab('f');
    await page.click('[data-fx-open="' + ST.TEMP + '"]'); await sheetUp('#fxdl');
    await page.click('#fxdl'); await page.click('#fxdl'); await page.waitForTimeout(120);
    const gone = await ev(id => ({ items: Object.keys(D.yrs).some(y => D.yrs[y].items.some(i => i.id === id)), tl: !!D.fxt[id], cells: Object.keys(D.yrs).some(y => Object.keys(D.yrs[y].m).some(m => D.yrs[y].m[m].v[id])) }), ST.TEMP);
    ok(!gone.items && !gone.tl && !gone.cells, 'deleting a fixed item removes it from every month of every year', gone);

    // a salary row can be removed too
    const n0 = await ev(() => D.fxs.length);
    await page.locator('[data-fx-sd]').last().click(); await page.locator('[data-fx-sd]').last().click();
    await page.waitForTimeout(100);
    // put it back for the remaining tests
    await page.click('[data-fx-sal]'); await sheetUp('#fxs');
    await page.fill('#f1', '9500'); await page.selectOption('#fxf', String(K(2027, 1))); await page.click('#fxs'); await page.waitForTimeout(100);
    ok((await ev(() => D.fxs.length)) === n0, 'salary history rows can be deleted and re-added');
    for (const v of ['m', 'f', 's', 'o', 'p']) { await goTab(v); ok(!/NaN|undefined|Infinity/.test(await text()), 'tab ' + v + ' with data has no NaN'); }
    await goTab('m'); await shot('02g-month-data');
  });

  // ---------- 2c. years and months roll over by themselves ----------
  await section('automatic years', async () => {
    await page.clock.setFixedTime(new Date('2027-02-27T10:00:00+03:00'));
    await ev(() => window.__resumed()); await page.waitForTimeout(150);
    const a = await ev(() => ({ cur: D.cur, M, years: Object.keys(D.yrs).join(), title: document.querySelector('.hd h1').textContent }));
    ok(a.cur === 2027 && a.M === 2 && /2027/.test(a.title), 'on the first day of a new pay period the app moves to it by itself', a);
    ok(a.years === '2026,2027', 'no extra year yet in February', a.years);
    await page.clock.setFixedTime(new Date('2027-10-27T10:00:00+03:00'));
    await ev(() => window.__resumed()); await page.waitForTimeout(150);
    const y28 = await ev(rid => { const Y = D.yrs[2028]; if (!Y) return null; const c = Y.m[1].v[rid]; const k = S; S = Y; const sal = msal(1); S = k; return { items: Y.items.filter(i => i.fx).map(i => i.n), rent: c ? c[0] : null, sal, empty: Y.m[1].x.length }; }, ST.RENT);
    ok(y28 && y28.items.includes('إيجار') && y28.rent === 2800 && y28.sal === 9500, 'next year is created in October with the latest rent and salary', y28);
    await page.clock.setFixedTime(new Date(NOW));
    await ev(() => window.__resumed()); await page.waitForTimeout(150);
    ok((await ev(() => D.cur)) === 2026, 'going back to today returns to the current year');
    await page.reload(); await page.waitForSelector('#app .card');
    ok((await ev(() => Object.keys(D.yrs).join())) === '2026,2027,2028', 'created years are saved on the phone');
  });

  // ---------- 3. events page ----------
  await section('events page', async () => {
    await goTab('e');
    await page.waitForSelector('.evg');
    const t = await text();
    ok(t.includes('2026') && t.includes('ديسمبر'), 'calendar shows December 2026');
    const first = await ev(() => document.querySelector('.evd').dataset.evDay);
    ok(first === '2026-11-29', 'week starts on Sunday (grid begins 29 Nov)', first);
    const hdr = await ev(() => document.querySelector('.evh small').textContent.trim());
    ok(/1448/.test(hdr), 'header shows the Hijri month/year', hdr);
    const cell = await ev(() => { const c = document.querySelector('[data-ev-day="2026-12-03"]'); return [c.querySelector('b').textContent, c.querySelector('i').textContent]; });
    ok(cell[0] === '3' && cell[1] !== '', 'a day cell carries Gregorian + Hijri numbers', cell);
    ok(t.includes('ما تابعتي أي مناسبة بعد'), 'empty "next" card explains how to follow');
    await shot('03-events-top');

    ok((await ev(() => evNext('blackfriday').date)) === '2027-11-26', 'next Black Friday is 26 Nov 2027');
    ok((await ev(() => evNext('cyber').date)) === '2027-11-29', 'Cyber Monday = Black Friday + 3');
    const bf = await ev(() => { const o = evOccFor('bookfair', '2026-12-01', '2026-12-31')[0]; return o && [o.date, o.end]; });
    ok(bf && bf[0] === '2026-12-10' && bf[1] === '2026-12-19', 'Riyadh Book Fair 10-19 Dec 2026', bf);

    await page.click('[data-ev-basic]');
    await page.waitForTimeout(150);
    let d = await ev(() => D.ev.f);
    ok(['ramadan', 'fitr', 'adha', 'founding', 'national', 'blackfriday', 'bookfair'].every(k => d[k] && d[k].on === 1 && d[k].lead[0] === 30), 'basic events are followed with a 30-day alert');
    let sched = await ev(() => window.__sched);
    ok(Array.isArray(sched) && sched.length > 3, 'reminders were sent to the phone', sched && sched.length);
    ok(sched.every(r => r.t > Date.parse(NOW) && r.id && r.title && r.body), 'every reminder is in the future with id/title/body');
    ok(sched.every((r, i) => i === 0 || sched[i - 1].t <= r.t), 'reminders sorted by time');
    const ram = await ev(() => evNext('ramadan'));
    const expect = Date.parse(ram.date.replace(/-\d\d$/, m => m) + 'T09:00:00+03:00') - 30 * 86400000;
    ok(sched.some(r => r.t === expect), 'a Ramadan reminder fires exactly one month before at 09:00', { ram: ram.date, expect: new Date(expect).toISOString() });
    ok((await text()).includes('أقرب تنبيه'), 'next-up card shows the nearest alert');
    await shot('04-events-followed');
  });

  // ---------- 4. tap a day, follow, edit lead ----------
  await section('day, bell and lead time', async () => {
    await page.click('[data-ev-day="2026-12-10"]');
    await page.waitForTimeout(120);
    ok((await text()).includes('معرض الرياض الدولي للكتاب'), 'tapping 10 Dec lists the Book Fair');
    await page.click('.evr [data-ev-open^="bookfair|"]');
    await sheetUp('#evok');
    await shot('05-event-sheet');
    // lead chips: add 3 days
    await page.click('[data-ev-lead="3"]');
    const note = await ev(() => $('evlw').textContent);
    ok(/الموعد أقرب من/.test(note), 'sheet warns that the 30-day alert already passed', note);
    await page.fill('#evt', '600');
    await page.waitForTimeout(80);
    ok((await ev(() => $('evpv').style.display)) === 'block', 'saving preview appears when a target is entered');
    await page.click('#evok');
    await page.waitForTimeout(150);
    const f = await ev(() => D.ev.f.bookfair);
    ok(f.lead.includes(30) && f.lead.includes(3) && f.t === 600, 'lead times and target saved', f);
    const sched = await ev(() => window.__sched);
    const exp = Date.parse('2026-12-07T09:00:00+03:00');
    ok(sched.some(r => r.t === exp && /معرض/.test(r.title + r.body)), 'Book Fair alert 3 days before at 09:00 is scheduled');
  });

  // ---------- 5. saving item from an event ----------
  await section('save for an event', async () => {
    await page.click('[data-ev-clear]');
    await page.click('[data-ev-open^="ramadan|"]');
    await sheetUp('#evt');
    await page.fill('#evt', '3000');
    await page.waitForSelector('#evsv', { state: 'visible' });
    const pv = await ev(() => $('evpv').textContent);
    ok(/ريال كل شهر/.test(pv), 'preview shows monthly amount', pv);
    await page.click('#evsv');
    await page.waitForTimeout(200);
    const r = await ev(() => { const out = { n: 0, sum: 0 }; for (const y in D.yrs) { const s = D.yrs[y]; const it = s.items.find(i => i.k === 'ev_ramadan' || i.id === 'ev_ramadan'); if (it) { out.n++; out.item = it; for (const m in s.m) { const v = s.m[m].v['ev_ramadan']; if (v) out.sum += v[0]; } } } return out; });
    ok(r.n >= 1 && r.sum >= 3000 && r.sum < 3000 + 12, 'a saving item was created and spreads at least the target', r);
    ok(!/NaN|undefined/.test(await text()), 'month page after saving item has no NaN');
    ok((await ev(() => window.__toasts.slice(-1)[0])).includes('ريال شهرياً'), 'confirmation toast shown');
    await goTab('e');
  });

  // ---------- 6. custom events ----------
  await section('custom events', async () => {
    await goTab('e');
    await fab();
    await sheetUp('#evn');
    await shot('06-custom-sheet');
    const defaults = await ev(() => [$('evrp').value, Array.from(document.querySelectorAll('#evlc [aria-pressed="true"]')).map(b => +b.dataset.evLead).sort((a, b) => b - a)]);
    ok(defaults[0] === 'y' && JSON.stringify(defaults[1]) === '[7,0]', 'new custom event defaults: yearly, alert 7 days + same day', defaults);
    await page.fill('#evn', 'ميلاد سارة'); await page.fill('#evdt', '2026-12-20');
    await page.click('#evok');
    await page.waitForTimeout(150);
    let c = await ev(() => D.ev.c);
    ok(c.length === 1 && c[0].n === 'ميلاد سارة' && c[0].rep === 'y', 'birthday saved as yearly', c);
    let sched = await ev(() => window.__sched);
    ok(sched.some(r => r.t === Date.parse('2026-12-13T09:00:00+03:00')) && sched.some(r => r.t === Date.parse('2026-12-20T09:00:00+03:00')), 'birthday alerts (7 days before and on the day) are scheduled');
    ok(sched.some(r => r.t === Date.parse('2027-12-13T09:00:00+03:00')), 'the yearly repeat is scheduled for next year too');

    // weekly
    await fab(); await sheetUp('#evn');
    await page.fill('#evn', 'اجتماع الأسبوع'); await page.fill('#evdt', '2026-12-04'); await page.selectOption('#evrp', 'w');
    ok(/كل أسبوع/.test(await ev(() => $('evrn').textContent)), 'weekly hint shown');
    await page.click('#evok'); await page.waitForTimeout(120);
    const wk = await ev(() => { const id = D.ev.c.find(x => x.n === 'اجتماع الأسبوع').id; return evOccFor('c:' + id, '2026-12-01', '2026-12-31').map(o => o.date); });
    ok(JSON.stringify(wk) === JSON.stringify(['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']), 'weekly repeats every 7 days', wk);

    // monthly, day 31
    await fab(); await sheetUp('#evn');
    await page.fill('#evn', 'قسط الجمعية'); await page.fill('#evdt', '2026-12-31'); await page.selectOption('#evrp', 'm');
    await page.click('#evok'); await page.waitForTimeout(120);
    const mo = await ev(() => { const id = D.ev.c.find(x => x.n === 'قسط الجمعية').id; return evOccFor('c:' + id, '2027-01-01', '2027-04-30').map(o => o.date); });
    ok(JSON.stringify(mo) === JSON.stringify(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']), 'monthly day-31 clamps to month end', mo);

    // one-off in the past never repeats
    await fab(); await sheetUp('#evn');
    await page.fill('#evn', 'مرة وحدة'); await page.fill('#evdt', '2026-12-15'); await page.selectOption('#evrp', '0');
    await page.click('#evok'); await page.waitForTimeout(120);
    const one = await ev(() => { const id = D.ev.c.find(x => x.n === 'مرة وحدة').id; return evOccFor('c:' + id, '2026-01-01', '2030-01-01').map(o => o.date); });
    ok(JSON.stringify(one) === '["2026-12-15"]', 'one-time event occurs once', one);

    // calendar marks the custom ones
    await page.click('[data-ev-nav="0"]');
    const dots = await ev(() => document.querySelector('[data-ev-day="2026-12-20"] .ds').children.length);
    ok(dots >= 1, 'the birthday is marked on the calendar grid', dots);
    await shot('07-events-custom');

    // edit then delete (two-step)
    await page.click('[data-ev-day="2026-12-20"]');
    await page.click('.evr [data-ev-open^="c:"]');
    await sheetUp('#evdel');
    await page.fill('#evn', 'ميلاد سارة 🎂');
    await page.click('#evok'); await page.waitForTimeout(100);
    ok((await ev(() => D.ev.c.some(x => x.n === 'ميلاد سارة 🎂'))), 'custom event can be edited');
    await page.click('.evr [data-ev-open^="c:"]');
    await sheetUp('#evdel');
    await page.click('#evdel');
    ok((await ev(() => D.ev.c.length)) === 4, 'first tap on delete only asks for confirmation');
    await page.click('#evdel'); await page.waitForTimeout(100);
    ok((await ev(() => D.ev.c.length)) === 3, 'second tap deletes');
    // custom event with saving target
    await fab(); await sheetUp('#evn');
    await page.fill('#evn', 'هدية أمي'); await page.fill('#evdt', '2027-03-10'); await page.fill('#evt', '1200');
    await page.waitForSelector('#evsv', { state: 'visible' });
    await page.click('#evsv'); await page.waitForTimeout(200);
    const sv = await ev(() => D.ev.c.find(x => x.n === 'هدية أمي'));
    ok(sv && sv.sv && sv.sv.monthly > 0, 'custom event can create its own saving item', sv && sv.sv);
  });

  // ---------- 7. update from the Google calendars ----------
  await section('online update', async () => {
    await goTab('e');
    await page.click('[data-ev-upd]');
    await page.waitForFunction(() => !EVU.busy, null, { timeout: 8000 });
    const f = await ev(() => window.__fetches);
    ok(f.length === 2 && f.every(u => u.startsWith('https://calendar.google.com/calendar/ical/')), 'fetches exactly the two Google calendar feeds', f);
    const e = await ev(() => ({ fx: D.ev.fx.length, ts: D.ev.fxts, msg: EVU.msg }));
    ok(e.fx >= 20 && e.ts > 0, 'feed dates stored with a timestamp', e);
    const fitr = await ev(() => evNext('fitr'));
    ok(fitr.date === '2027-03-10', 'Eid al-Fitr 2027 follows the feed date (10 Mar)', fitr);
    ok((await text()).includes('آخر تحديث'), 'update card shows last update');
    // the failing path keeps old data
    await ev(() => sessionStorage.setItem('__fetchMode', 'fail'));
    const before = await ev(() => JSON.stringify(D.ev.fx));
    await page.click('[data-ev-upd]');
    await page.waitForFunction(() => !EVU.busy, null, { timeout: 8000 });
    ok((await ev(() => JSON.stringify(D.ev.fx))) === before, 'failed update keeps the old dates');
    const msg = await ev(() => EVU.msg);
    ok(/ما قدرت|تعذر|فشل|ما تم/.test(msg || ''), 'failed update tells her what happened', msg);
    await ev(() => sessionStorage.setItem('__fetchMode', 'ok'));
    await shot('08-update-card');
  });

  // ---------- 8. notification permission states ----------
  await section('notifications', async () => {
    await ev(() => sessionStorage.setItem('__notif', 'denied'));
    await page.reload(); await page.waitForSelector('#app .card');
    await goTab('e');
    ok((await text()).includes('تفعيل الإشعارات'), 'denied state shows the enable-notifications card');
    await page.click('[data-ev-perm]');
    ok((await ev(() => window.__askN)) === 1, 'tapping it asks the phone for permission');
    await ev(() => { sessionStorage.setItem('__notif', 'granted'); window.__notifChanged(); });
    await page.waitForTimeout(100);
    ok(!(await ev(() => !!document.querySelector('[data-ev-perm]'))), 'card disappears once granted');
    await goTab('g', '#evtst');
    await page.click('#evtst');
    ok((await ev(() => window.__test)) === 1, 'settings test-notification button reaches the phone');
    await page.selectOption('#evhr', '20');
    ok((await ev(() => D.ev.hr)) === 20, 'alert hour is configurable');
    const sched = await ev(() => window.__sched);
    ok(sched.some(r => new Date(r.t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Riyadh' }).startsWith('20:00')), 'reminders move to the new hour');
    await page.selectOption('#evhr', '9');
  });

  // ---------- 9. back button ----------
  await section('back button', async () => {
    await goTab('e');
    await fab(); await sheetUp('#evn');
    ok((await ev(() => window.spBack())) === true && !(await ev(() => $('sh').classList.contains('on'))), 'back closes the open sheet');
    ok((await ev(() => window.spBack())) === true && (await ev(() => V)) === 'm', 'back from another tab goes to the month page');
    ok((await ev(() => window.spBack())) === false, 'back on the month page leaves the app');
  });

  // ---------- 10. persistence, backup, import, reset ----------
  await section('backup and reset', async () => {
    await page.reload(); await page.waitForSelector('#app .card');
    const kept = await ev(() => ({ items: D.yrs[D.cur].items.map(i => i.n), c: D.ev.c.length, f: Object.keys(D.ev.f).length }));
    ok(kept.items.includes('إيجار') && kept.c === 4 && kept.f >= 7, 'everything survives closing and reopening the app', kept);
    await goTab('g', '#ce');
    await page.click('#ce'); await page.waitForTimeout(100);
    const ex = await ev(() => window.__export);
    ok(ex && ex[0] === 'budget-backup-2026-12-03.json', 'export names the file with today\'s date', ex && ex[0]);
    const exported = JSON.parse(ex[1]);
    ok(exported.yrs && exported.ev && exported.ev.c.length === 4 && exported.fxs.length === 2 && Object.keys(exported.fxt).length === 2, 'export contains items, events, salary history and price history');
    ok((await text()).includes('تم حفظ النسخة'), 'export result is shown to her');
    await goTab('g', '#rs');
    await page.click('#rs');
    ok((await text()).includes('ضغطة ثانية'), 'reset needs a second tap');
    await page.click('#rs'); await page.waitForTimeout(200);
    const z = await ev(() => ({ items: D.yrs[D.cur].items.length, c: D.ev.c.length, f: Object.keys(D.ev.f).length, sched: window.__sched, fxs: D.fxs.length, fxt: Object.keys(D.fxt).length, yrs: Object.keys(D.yrs).join() }));
    ok(z.items === 0 && z.c === 0 && z.f === 0 && z.fxs === 0 && z.fxt === 0 && z.yrs === '2026,2027', 'reset returns to an empty database (salary and price history cleared too)', z);
    ok(Array.isArray(z.sched) && z.sched.length === 0, 'reset also cancels every scheduled reminder', z.sched && z.sched.length);
    // import
    await goTab('g', '#cim');
    await ev(a => sessionStorage.setItem('__pick', a), ex[1]);
    await page.click('#cim'); await sheetUp('#cok');
    await page.click('#cok'); await page.waitForTimeout(250);
    const r = await ev(() => ({ items: D.yrs[D.cur].items.map(i => i.n), c: D.ev.c.length, sched: (window.__sched || []).length, fxs: D.fxs.length, rent: D.yrs[2027].m[5].v[Object.keys(D.fxt).find(k => D.yrs[2027].items.find(i => i.id === k && i.fx))][0] }));
    ok(r.items.includes('إيجار') && r.c === 4 && r.sched > 0 && r.fxs === 2 && r.rent === 2800, 'import restores items, events, salary/price history and reminders', r);
    await ev(() => sessionStorage.setItem('__pick', 'not json'));
    await goTab('g', '#cim');
    await page.click('#cim'); await page.waitForTimeout(100);
    ok((await text()).includes('ما هو نسخة صالحة'), 'a bad file is rejected with a clear message');
    await ev(() => sessionStorage.removeItem('__pick'));
    await page.click('#cim'); await page.waitForTimeout(100);
    ok((await text()).includes('ما انقرى'), 'cancelling the file picker is handled');
  });

  // ---------- 11. dark mode + narrow screens ----------
  await section('dark mode and narrow screens', async () => {
    await goTab('e');
    await page.click('[data-ev-day="2026-12-20"]');
    await ev(() => window.__setDark(true));
    await page.waitForTimeout(100);
    await shot('09-events-dark');
    const bg = await ev(() => getComputedStyle(document.body).backgroundColor);
    ok(bg !== 'rgb(250, 247, 240)', 'dark theme changes the background', bg);
    const sel = await ev(() => { const e = document.querySelector('.evd.sl'); const s = getComputedStyle(e); return [s.color, s.backgroundColor]; });
    ok(sel[0] !== sel[1], 'selected day has contrasting text in dark', sel);
    await ev(() => window.__setDark(false));
    await page.setViewportSize({ width: 320, height: 640 });
    for (const v of ['e', 'g', 'm']) {
      await goTab(v);
      const wide = await settledWide();
      ok(wide <= 0, 'no horizontal scroll at 320px on tab ' + v, wide);
    }
    await goTab('e'); await shot('10-events-320');
    await page.setViewportSize({ width: 390, height: 844 });
  });

  // ---------- 12. hide-numbers must not break reminder text ----------
  await section('privacy mode', async () => {
    await goTab('g', '#hd');
    await page.click('#hd'); await page.waitForTimeout(100);
    await ev(() => evSync());
    const s = await ev(() => window.__sched.map(r => r.title + ' ' + r.body).join('|'));
    ok(!/•••|\*\*\*|undefined|NaN/.test(s), 'reminder text stays readable with hide-numbers on');
    await page.click('#hd');
  });

  // ---------- 12b. gold and silver: live prices in riyals, signals, calculator, news ----------
  await section('gold and silver', async () => {
    const T0 = new Date(NOW).getTime(), MINUTE = 60000;
    const setNow = ms => page.clock.setFixedTime(new Date(ms));
    const ss = (k, v) => ev(a => sessionStorage.setItem(a[0], a[1]), [k, v]);
    const ssx = k => ev(k => sessionStorage.removeItem(k), k);
    const http = () => ev(() => (window.__http || []).slice());
    const pgram = (usd, f) => usd * 3.75 / 31.1034768 * f;
    const fmt = x => (Math.round(x * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const txt = sel => ev(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
    const until = (fn, arg, ms) => page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: ms || 5000 });
    const fresh = async () => {                  // a clean start: no market cache, no steering keys, time back at T0
      await setNow(T0);
      await page.goto(PAGE);                     // sessionStorage is only reachable once a real page is loaded
      await ev(() => { const d = JSON.parse(sessionStorage.getItem('__fakedb') || '{}'); delete d.mk1; sessionStorage.setItem('__fakedb', JSON.stringify(d));
        ['__XAU', '__XAG', '__httpMode', '__httpDelay', '__srcAge', '__yh', '__news'].forEach(k => sessionStorage.removeItem(k)); });
      await page.goto(PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(1700);
    };
    await fresh();

    // --- the header button and the first-run promise: nothing goes out before the page is opened
    const hd = await ev(() => { const b = document.getElementById('mk'); if (!b) return null; const r = b.getBoundingClientRect(); return { svg: !!b.querySelector('svg.ic'), label: b.getAttribute('aria-label'), arrow: !!b.querySelector('.mkb'), w: r.width, h: r.height }; });
    ok(hd && hd.svg && hd.label === 'الذهب والفضة' && !hd.arrow && hd.w >= 36 && hd.h >= 36, 'header: a gold button with an icon, a name, no arrow yet', hd);
    ok((await http()).length === 0, 'before the gold page is first opened the app asks the internet for nothing', await http());
    const stateBefore = (await dbState()).sp26v2;

    // --- opening the page
    await page.click('#mk');
    await until(() => /\d/.test((document.getElementById('mkpr-gold') || {}).textContent || '') && document.querySelectorAll('#mkt-silver .mk-r').length > 0);
    await until(() => { const c = document.getElementById('mkch-gold'); return c && c.querySelector('.mk-ln'); });
    await page.waitForTimeout(400);
    const v = await ev(() => ({ V, hash: location.hash, title: document.title, sub: document.getElementById('sub').textContent, nav: document.querySelectorAll('nav button.on').length, lit: (document.querySelector('nav button.on') || { dataset: {} }).dataset.v,
      ind: getComputedStyle(document.querySelector('nav .ind')).opacity, fab: getComputedStyle(document.getElementById('fab')).display, chips: getComputedStyle(document.getElementById('chips')).display }));
    ok(v.V === 'k' && v.hash === '#k' && /الذهب والفضة/.test(v.title) && v.sub === 'أسعار مباشرة بالريال والأخبار', 'the gold page opens with its own title', v);
    ok(v.nav === 1 && v.lit === 'g' && v.ind === '1' && v.fab === 'none' && v.chips === 'none', 'the Settings tab stays lit (the gold page belongs to it), no add button, no month chips', v);
    const XAU = 4215.4, XAG = 58.72;
    ok((await txt('#mkpr-gold .mk-pr b')) === fmt(pgram(XAU, 0.875)) && fmt(pgram(XAU, 0.875)) === '444.70', 'gold: karat 21 gram price 444.70', await txt('#mkpr-gold .mk-pr b'));
    ok(/ر\.س \/ جرام/.test(await txt('#mkpr-gold')) && /\$4,215\.40/.test(await txt('#mkpr-gold')), 'gold: unit and the world price are shown');
    ok((await txt('#mkt-gold h3, #mkt-gold .mk-th')).includes('الذهب') && (await txt('#mkt-gold .mk-th')).includes('عيار 21') && (await ev(() => document.querySelectorAll('#mkt-gold .mk-r').length)) === 0, 'gold: one purity only (karat 21), no purity table');
    ok((await txt('#mkpr-silver .mk-pr b')) === '7.07', 'silver: headline is the 999 gram price', await txt('#mkpr-silver .mk-pr b'));
    const rows = await ev(() => [...document.querySelectorAll('#mkt-silver .mk-r')].map(r => [r.querySelector('b').textContent.trim(), r.lastElementChild.textContent.trim()]));
    const F = [['999', .999], ['958', .958], ['925', .925], ['900', .9], ['875', .875], ['835', .835], ['800', .8], ['750', .75]];
    ok(rows.length === 8 && F.every((f, i) => rows[i][0] === f[0] && rows[i][1] === fmt(pgram(XAG, f[1]))), 'silver: all eight purities, each at the right riyal price', rows);
    ok((await txt('#mkpill')) === 'مباشر' && (await ev(() => document.getElementById('mkpill').classList.contains('on'))), 'badge says live (fresh price, market open)', await txt('#mkpill'));
    const urls = await http();
    ok(urls[0] === 'https://api.gold-api.com/price/XAU' && urls[1] === 'https://api.gold-api.com/price/XAG', 'first requests: the two live prices', urls);
    ok(urls.slice(2).sort().join() === 'https://query1.finance.yahoo.com/v8/finance/chart/GC=F?range=3mo&interval=1d,https://query1.finance.yahoo.com/v8/finance/chart/SI=F?range=3mo&interval=1d' && urls.length === 4, 'then the two daily histories, once', urls);
    ok(!(await ev(() => window.__httpDenied)), 'every address the page asked for is one the phone allows');
    const chip = async m => ev(m => { const c = document.querySelector('#mkpr-' + m + ' .mk-ch'); return c ? { cls: c.className, t: c.textContent.replace(/\s+/g, ' ').trim(), caret: !!c.querySelector('svg') } : null; }, m);
    let cg = await chip('gold'), cs = await chip('silver');
    ok(cg.cls.includes('up') && cg.caret && /\+1\.22%/.test(cg.t) && /\+5\.[34]\d ر\.س/.test(cg.t) && /عن الإغلاق السابق/.test(await txt('#mkpr-gold')), 'gold: up 1.22% against the previous close, shown with an up arrow and riyals', cg);
    ok(cs.cls.includes('dn') && cs.caret && /−0\.94%/.test(cs.t), 'silver: down 0.94%, shown with a down arrow', cs);
    const kind = { dip: 'قريب من أدنى مستوى في 3 شهور', below: 'أقل من متوسط الشهر', near: 'قريب من متوسط الشهر', above: 'أعلى من متوسط الشهر', peak: 'قريب من أعلى مستوى في 3 شهور' };
    const exp = await ev(() => ['XAU', 'XAG'].map((k, i) => { const S = MK.state(), a = S.h[k].pts.map(p => p[1]); a[a.length - 1] = S.q[k].usd; return MK.read(MK.stats(a), i ? 3.0 : 1.8); }));
    for (const [i, m] of ['gold', 'silver'].entries()) {
      const g = await ev(m => { const e = document.querySelector('#mksg-' + m + ' .mk-sg'); return e ? { cls: e.className, t: e.textContent.replace(/\s+/g, ' ') } : null; }, m);
      ok(g && g.t.includes(kind[exp[i].k]) && g.cls.includes(exp[i].tone) && /متوسط الشهر \d/.test(g.t), m + ': the reading matches the price position (' + exp[i].k + ')', g);
      ok(g && !/يجب|لازم تشترين|اشتري الحين|مضمون/.test(g.t), m + ': the reading gives no orders');
    }
    ok(/مو نصيحة استثمارية/.test(await txt('#app')) && /gold-api\.com/.test(await txt('#app')) && /3\.75/.test(await txt('#app')), 'page says it is not investment advice and names the source and the 3.75 peg');
    const ch = await ev(() => { const s = document.querySelector('#mkch-gold svg'); const ln = s.querySelector('.mk-ln'); return { pts: (ln.getAttribute('d').match(/L/g) || []).length + 1, dot: !!document.querySelector('#mkch-gold .mk-dot'), pressed: [...document.querySelectorAll('#mkch-gold [data-mk-rng]')].map(b => b.getAttribute('aria-pressed')).join(), cap: document.querySelector('#mkch-gold .mk-cap').textContent.replace(/\s+/g, ' ') }; });
    ok(ch.pts === 22 && ch.dot && ch.pressed === 'false,true,false' && /خلال الشهر/.test(ch.cap) && /[+−]\d+\.\d\d%/.test(ch.cap), 'gold chart: the last month (22 days) with the period change in its caption', ch);
    ok((await settledWide()) <= 0, 'the gold page has no horizontal scroll at 390px');
    await page.waitForTimeout(2300);
    const db1 = await dbState();
    { const strip = j => { const o = JSON.parse(j); delete o.ev; return JSON.stringify(o); };       // the events calendar refreshes itself a moment after start-up; that is not the gold page
      const a = strip(stateBefore), b = strip(db1.sp26v2); let i = 0; while (i < a.length && a[i] === b[i]) i++;
      ok(a === b, 'looking at prices did not touch her budget data', a === b ? undefined : { at: i, before: a.slice(Math.max(0, i - 50), i + 70), after: b.slice(Math.max(0, i - 50), i + 70) }); }
    const mk1 = JSON.parse(db1.mk1 || '{}');
    ok(mk1.v === 1 && mk1.used === 1 && mk1.q.XAU.usd === XAU && mk1.h.XAU.pts.length === 62 && db1.mk1.length < 100000, 'prices and history are cached on the phone under their own key (' + (db1.mk1 || '').length + ' bytes)');
    await shot('mk-01-prices');

    // --- live updates: a higher price, then a lower one
    const pre = (await http()).filter(u => /price\/XAU/.test(u)).length;
    await ss('__XAU', '4230.5'); await setNow(T0 + 31000);
    await until(n => (window.__http || []).filter(u => /price\/XAU/.test(u)).length > n, pre);
    await until(e => document.querySelector('#mkpr-gold .mk-pr b').textContent === e, fmt(pgram(4230.5, .875)));
    ok((await txt('#mkpr-gold .mk-pr b')) === fmt(pgram(4230.5, .875)), 'a new price shows after the 30-second poll', await txt('#mkpr-gold .mk-pr b'));
    ok(await ev(() => document.querySelector('#mkpr-gold .mk-pr').classList.contains('up')), 'a rising price flashes up');
    const prev = await ev(() => MK.state().h.XAU.prev), pct1 = (4230.5 / prev - 1) * 100;
    cg = await chip('gold');
    ok(cg.cls.includes('up') && cg.t.includes('+' + pct1.toFixed(2) + '%'), 'the change figure follows the new price (+' + pct1.toFixed(2) + '%)', cg);
    ok((await http()).filter(u => /chart/.test(u)).length === 2, 'no new history request: the cached one is still fresh');
    ok(await ev(() => !!document.querySelector('#mk .mkb.up')) && /مرتفع/.test(await ev(() => document.getElementById('mk').getAttribute('aria-label'))), 'header button gets a green up arrow and says gold is up', await ev(() => document.getElementById('mk').getAttribute('aria-label')));
    await ss('__XAU', '4150'); await setNow(T0 + 62000);
    await until(e => document.querySelector('#mkpr-gold .mk-pr b').textContent === e, fmt(pgram(4150, .875)));
    ok(await ev(() => document.querySelector('#mkpr-gold .mk-pr').classList.contains('dn')), 'a falling price flashes down');
    cg = await chip('gold');
    ok(cg.cls.includes('dn') && /−0\.\d\d%/.test(cg.t), 'gold now shows a small fall against the previous close', cg);
    ok(await ev(() => !!document.querySelector('#mk .mkb.dn')) && /منخفض/.test(await ev(() => document.getElementById('mk').getAttribute('aria-label'))), 'header arrow turns red and says gold is down');
    await setNow(T0 + 72000); await page.waitForTimeout(1300);
    ok(/آخر تحديث قبل \d+ ثوان/.test(await txt('#mksub')), 'the "last update" line counts the seconds', await txt('#mksub'));

    // --- chart ranges
    await page.click('#mkt-gold [data-mk-rng="live"]'); await page.waitForTimeout(200);
    const lv = await ev(() => ({ ln: !!document.querySelector('#mkch-gold .mk-ln'), cap: document.querySelector('#mkch-gold .mk-cap') && document.querySelector('#mkch-gold .mk-cap').textContent, pr: document.querySelector('#mkch-silver [data-mk-rng="live"]').getAttribute('aria-pressed'), focus: document.activeElement && document.activeElement.dataset.mkRng }));
    ok(lv.ln && /آخر/.test(lv.cap) && lv.pr === 'true' && lv.focus === 'live', 'live range: drawn from the app\'s own readings; both cards switch; focus stays on the button', lv);
    await page.click('#mkt-gold [data-mk-rng="m3"]'); await page.waitForTimeout(200);
    ok((await ev(() => (document.querySelector('#mkch-gold .mk-ln').getAttribute('d').match(/L/g) || []).length + 1)) === 62 && /خلال 3 شهور/.test(await txt('#mkch-gold .mk-cap')), '3-month range: all 62 daily points, caption says "3 months"');
    await page.click('#mkt-gold [data-mk-rng="m1"]'); await page.waitForTimeout(150);

    // --- the shop calculator
    await page.selectOption('#mkck', 's925'); await page.fill('#mkcw', '10'); await page.fill('#mkcm', '15'); await page.waitForTimeout(150);
    const pg925 = pgram(XAG, .925), t925 = (pg925 * 10 + 150) * 1.15;
    const calc = await txt('#mkcr');
    ok(calc.includes(fmt(pg925 * 10)) && calc.includes('150.00') && calc.includes(fmt((pg925 * 10 + 150) * .15)) && calc.includes(fmt(t925)), 'calculator: silver 925, 10 g, making 15/g, VAT 15% -> ' + fmt(t925), calc);
    await page.selectOption('#mkck', 'g21'); await page.waitForTimeout(100);
    const pg21 = pgram(4150, .875);
    ok((await txt('#mkcr')).includes(fmt((pg21 * 10 + 150) * 1.15)), 'calculator: karat 21 uses the current gold price', await txt('#mkcr'));
    await page.fill('#mkcv', '0'); await page.waitForTimeout(100);
    ok((await txt('#mkcr')).includes(fmt(pg21 * 10 + 150)), 'calculator: VAT 0 leaves metal plus making');
    await page.fill('#mkcw', ''); await page.waitForTimeout(100);
    ok(/اكتبي الوزن/.test(await txt('#mkcr')) && !/NaN|undefined|Infinity/.test(await txt('#mkcr')), 'calculator: empty weight asks for the weight');
    await page.fill('#mkcw', '10'); await page.fill('#mkcv', '15');
    await shot('mk-02-calc');

    // --- the two tabs, accessibility basics
    const names = await ev(() => [...document.querySelectorAll('#app button')].filter(b => !((b.getAttribute('aria-label') || b.textContent).trim())).length);
    ok(names === 0, 'every button on the prices tab has a name');
    ok((await ev(() => ['#mkch-gold', '#mkch-silver'].map(s => document.querySelectorAll(s + ' [aria-pressed=true]').length).join())) === '1,1', 'each range control has exactly one pressed button');

    // --- news
    await page.click('[data-mk-tab="n"]');
    await until(() => document.querySelectorAll('#mknl .mk-nw').length > 0);
    ok((await ev(() => window.__newsQ)) === 'أسعار الذهب والفضة', 'news: the first topic asks for gold and silver news', await ev(() => window.__newsQ));
    const nz = await ev(() => [...document.querySelectorAll('#mknl .mk-nw')].map(b => ({ t: b.querySelector('b').textContent, m: b.querySelector('small').textContent })));
    ok(nz.length === 8 && nz[0].t === 'الذهب يرتفع مع تراجع الدولار وترقب بيانات التضخم' && !/ - العربية$/.test(nz[0].t), 'news: 8 headlines, newest first, the source name is not repeated in the title', nz.map(n => n.t));
    ok(/^العربية · قبل ساعة$/.test(nz[0].m) && /^الاقتصادية · قبل ساعتين$/.test(nz[1].m), 'news: source and age under each headline', nz.slice(0, 2));
    ok((await ev(() => document.querySelector('[data-mk-tab="n"]').getAttribute('aria-pressed'))) === 'true' && (await ev(() => document.activeElement && document.activeElement.dataset.mkTab)) === 'n', 'news tab is pressed and keeps focus');
    await page.click('#mknl .mk-nw >> nth=0');
    ok((await ev(() => window.__opened)) === 'https://news.google.com/rss/articles/CBMi00?oc=5', 'tapping a headline opens its Google News link', await ev(() => window.__opened));
    const nreq = (await http()).filter(u => /news\.google/.test(u)).length;
    await page.click('[data-mk-cat="eco"]'); await until(() => window.__newsQ === 'الاقتصاد السعودي'); await page.waitForTimeout(150);
    await page.click('[data-mk-cat="gold"]'); await page.waitForTimeout(200);
    ok((await http()).filter(u => /news\.google/.test(u)).length === nreq + 1, 'news: going back to a topic loaded in the last 10 minutes does not ask again');
    await page.fill('#mknq', 'ذهب عيار 21'); await page.press('#mknq', 'Enter');
    await until(() => window.__newsQ === 'ذهب عيار 21'); await page.waitForTimeout(200);
    ok(await ev(() => document.getElementById('mknq').value === 'ذهب عيار 21' && document.querySelectorAll('[data-mk-cat][aria-pressed=true]').length === 0 && document.querySelectorAll('#mknl .mk-nw').length > 0), 'news: a typed search (Enter) loads and shows results, no topic chip is lit');
    await shot('mk-03-news');
    // hostile feed
    await ss('__news', 'evil'); await page.click('[data-mk-cat="off"]');
    await until(() => window.__newsQ === 'عروض وتخفيضات'); await page.waitForTimeout(300);
    const ev1 = await ev(() => ({ n: document.querySelectorAll('#mknl .mk-nw').length, imgs: document.querySelectorAll('#mknl img, #mknl b b, #mknl script, #mknl a, #mknl [href], #mknl [src]').length,
      on: [...document.querySelectorAll('#mknl *')].filter(e => [...e.attributes].some(a => /^on/i.test(a.name))).length, html: document.getElementById('mknl').innerHTML,
      titles: [...document.querySelectorAll('#mknl .mk-nw b')].map(b => b.textContent), xss: window.__xss || 0 }));
    ok(ev1.n === 6 && ev1.imgs === 0 && ev1.on === 0 && !/<img|<script/i.test(ev1.html) && ev1.xss === 0, 'hostile feed: 6 safe items out of 13; no injected element; no script link', { n: ev1.n, imgs: ev1.imgs });
    ok(ev1.titles[0].includes('<img src=x onerror=alert(1)>') || ev1.titles.some(t => t.includes('<img src=x onerror=alert(1)>')), 'hostile feed: markup in a title is shown as plain text');
    ok(ev1.titles.every(t => t.length <= 170 && !/[\u0000-\u001F\u202E\u2028]/.test(t)) && ev1.titles.filter(t => t === 'عنوان مكرر').length === 1, 'hostile feed: long titles cut, control characters gone, duplicates merged', ev1.titles.map(t => t.length));
    const evil = await ev(() => [...document.querySelectorAll('#mknl .mk-nw')].map((b, i) => { const c = MK.state().news.c.off; return c.items[i].u; }));
    ok(evil.every(u => /^https:\/\/news\.google\.com\/[^\s"'<>]+$/.test(u)), 'hostile feed: every kept link is a plain https://news.google.com/ link', evil);
    // empty, broken, failing feeds
    await ss('__news', 'empty'); await page.click('[data-mk-cat="sav"]'); await until(() => window.__newsQ === 'الادخار والمال الشخصي'); await page.waitForTimeout(250);
    ok(/ما لقينا أخبار/.test(await txt('#mknl')) && (await ev(() => !!document.querySelector('#mknl [data-mk-nr]'))), 'empty feed: says nothing was found and offers to retry', await txt('#mknl'));
    await ss('__news', 'broken'); await page.click('[data-mk-nr]'); await page.waitForTimeout(400);
    ok(/ما لقينا أخبار|ما قدرنا/.test(await txt('#mknl')) && !/NaN|undefined/.test(await txt('#mknl')), 'broken XML: shows a plain message, no crash', await txt('#mknl'));
    await ss('__news', 'fail'); await page.click('[data-mk-nr]'); await page.waitForTimeout(400);
    ok(/ما قدرنا نجيب الأخبار/.test(await txt('#mknl')), 'no connection: says so and offers to retry', await txt('#mknl'));
    await page.click('[data-mk-cat="gold"]'); await page.waitForTimeout(200);
    await page.click('#mknl [data-mk-nr]'); await page.waitForTimeout(500);
    ok(/آخر أخبار محفوظة/.test(await txt('#mkns')) && (await ev(() => document.querySelectorAll('#mknl .mk-nw').length)) === 8, 'no connection with saved news: keeps showing them and says they are the saved ones', await txt('#mkns'));
    await ssx('__news');
    ok(!(await ev(() => window.__httpDenied)), 'every news address was an allowed one');
    ok((await settledWide()) <= 0, 'the news tab has no horizontal scroll');
    ok((await ev(() => [...document.querySelectorAll('#app button')].filter(b => !((b.getAttribute('aria-label') || b.textContent).trim())).length)) === 0, 'every button on the news tab has a name');

    // --- leaving the page stops everything
    await page.click('[data-mk-tab="p"]'); await page.waitForTimeout(200);
    await goTab('m');
    const left = (await http()).length;
    await setNow(T0 + 20 * MINUTE); await page.waitForTimeout(2600);
    ok((await http()).length === left, 'off the gold page nothing is requested, however much time passes');
    ok((await ev(() => MK.rt().timer)) === 0, 'the polling timer is switched off');
    await ev(() => go('k'));
    ok(await until(() => V === 'k' && !!document.getElementById('mkt-gold')).then(() => true, () => false), 'the gold page can be reopened');
    await until(n => (window.__http || []).length > n, left);
    ok((await http()).slice(left, left + 2).join().includes('price/XAU'), 'coming back refreshes the price at once (the data was 20 minutes old)');
    const bk = await ev(() => window.spBack()); await page.waitForTimeout(250);
    ok(bk === true && (await ev(() => V)) === 'm', 'the back button leaves the gold page for the month page', { bk, V: await ev(() => V) });

    // --- opening the app later: the header arrow comes from the cache, then a quiet refresh
    await page.waitForTimeout(2300);
    await setNow(T0 + 40 * MINUTE);
    await page.goto(PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
    ok(await ev(() => Date.now()) === T0 + 40 * MINUTE, 'the frozen clock survives a reload (test harness check)');
    ok(await ev(() => !!document.querySelector('#mk .mkb')), 'after a restart the header arrow is back at once, from the cache', await ev(() => document.getElementById('mk').innerHTML.length));
    ok((await http()).length === 0, 'and nothing has been asked for yet (the quiet refresh waits a moment)', await http());
    await page.waitForTimeout(1500);
    const amb = await http();
    ok(amb.length === 2 && /price\/XAU/.test(amb[0]) && /price\/XAG/.test(amb[1]), 'about a second after the app opens it refreshes the two prices, once', amb);
    // her switch in settings
    await goTab('g', '#mka'); await page.waitForTimeout(200);
    const sw = await ev(() => { const b = document.getElementById('mka'); return b && { role: b.getAttribute('role'), on: b.getAttribute('aria-checked'), lab: document.getElementById('mkal') && document.getElementById('mkal').textContent }; });
    ok(sw && sw.role === 'switch' && sw.on === 'true' && /تحديث الأسعار عند فتح التطبيق/.test(sw.lab), 'settings: a switch for "refresh prices when the app opens", on by default', sw);
    await page.click('#mka'); await page.waitForTimeout(700);
    ok((await ev(() => D.mkAuto)) === 0 && (await ev(() => document.getElementById('mka').getAttribute('aria-checked'))) === 'false', 'settings: switching it off is saved');
    await setNow(T0 + 80 * MINUTE);
    await page.goto(PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(2200);
    ok((await http()).length === 0, 'with the switch off the app asks for nothing when it opens', await http());
    await goTab('g', '#mka'); await page.click('#mka'); await page.waitForTimeout(500);
    ok((await ev(() => D.mkAuto)) === 1, 'and it can be switched back on');

    // --- no connection: old prices stay, clearly marked; recovery
    await ss('__httpMode', 'fail');
    await setNow(T0 + 100 * MINUTE);
    await ev(() => go('k')); await until(() => document.getElementById('mkpill') && document.getElementById('mkpill').textContent.includes('بدون اتصال'));
    ok(/آخر سعر محفوظ قبل/.test(await txt('#mksub')) && /\d/.test(await txt('#mkpr-gold .mk-pr b')) && await ev(() => !!document.querySelector('#mkpr-gold .mk-old')), 'offline: the saved price stays, dimmed, with its age', await txt('#mksub'));
    ok(!/NaN|undefined|Infinity/.test(await txt('#app')), 'offline: no NaN or undefined anywhere on the page');
    await ss('__httpMode', 'ok'); await setNow(T0 + 101 * MINUTE);
    await page.click('.mk-rf'); await until(() => document.getElementById('mkpill').classList.contains('on'));
    ok(await txt('#mkpill') === 'مباشر', 'tapping refresh brings the page back to live');
    // --- the source is slow, and the world market is shut
    await ss('__srcAge', String(30 * MINUTE)); await setNow(T0 + 110 * MINUTE); await page.click('.mk-rf');
    await until(() => document.getElementById('mkpill').textContent.includes('متأخر'));
    ok(/المصدر ما حدّث السعر من 30 دقيقة/.test(await txt('#mksub')), 'delayed source: says it, with the age', await txt('#mksub'));
    await ssx('__srcAge');
    await setNow(new Date('2026-12-05T10:00:00+03:00').getTime()); await page.click('.mk-rf');
    await until(() => document.getElementById('mkpill').textContent.includes('السوق مغلق'));
    ok(/عطلة نهاية الأسبوع/.test(await txt('#mksub')), 'Saturday: "market closed", with a one-line reason', await txt('#mksub'));
    await shot('mk-04-weekend');

    // --- narrow screen, dark mode
    await page.setViewportSize({ width: 320, height: 700 });
    for (const t of ['p', 'n']) { await page.click('[data-mk-tab="' + t + '"]'); await page.waitForTimeout(700); ok((await settledWide()) <= 0, 'no horizontal scroll at 320px on the gold page, tab ' + t); }
    await page.click('[data-mk-tab="p"]'); await shot('mk-05-320');
    await page.setViewportSize({ width: 390, height: 844 });
    await ev(() => { document.documentElement.setAttribute('data-theme', 'dark'); }); await shot('mk-06-dark'); await ev(() => { document.documentElement.removeAttribute('data-theme'); });
    await goTab('m');
    ok(!(await ev(() => window.__httpDenied)), 'in the whole section the page never asked for an address the phone refuses');
  });

  // the same page in a normal browser (no phone bridge): an explanation, no requests, no errors
  await section('gold page without the app', async () => {
    const ctx2 = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
    const p2 = await ctx2.newPage(), e2 = [];
    p2.on('pageerror', e => e2.push('pageerror: ' + e.message));
    p2.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) e2.push('network: ' + r.url()); });
    await p2.goto(PAGE); await p2.waitForSelector('#app .card'); await p2.waitForTimeout(1500);
    await p2.click('#mk'); await p2.waitForTimeout(500);
    const t = await p2.evaluate(() => document.getElementById('app').innerText);
    ok(/تشتغل داخل تطبيق الجوال/.test(t) && e2.length === 0, 'in a plain browser the gold page explains itself and makes no requests', { t, e2 });
    await ctx2.close();
  });

  // ---------- 13. offline: nothing leaves the device unasked ----------
  ok(!errs.some(e => e.startsWith('network:')), 'the page made no network requests of its own', errs.filter(e => e.startsWith('network:')));
  const allErr = errs.filter(e => !e.startsWith('network:'));
  ok(allErr.length === 0, 'no JavaScript errors in the whole run', allErr);

  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });
