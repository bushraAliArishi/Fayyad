// The PIN lock (1.15.0 security): setting a code, the lock screen, wrong codes and the waiting, a code saved by an older version, backups, the plain-maths path.
//   1. Settings: a code that is not 4 digits is refused with a message; Arabic digits are accepted as the same digits; the saved value is a salted record, never the code
//   2. The lock screen: a wrong code is refused and counted; the right code opens; the 5th wrong code makes the keys wait (30 s), the wait survives closing the app,
//      the right code does nothing while waiting, a clock set back or a far-future time never waits longer than 30 s, after the wait the lock works again and the next wrong code waits 60 s
//   3. A code saved by the first version (a plain string) opens once and is replaced by a record
//   4. The lock stays on the phone: the exported backup has no pin/pinf; a restored backup does not replace the phone's lock, and a backup's own pin is dropped
//   5. A phone whose WebCrypto is missing still sets and opens the lock (the plain maths), within a few seconds
//   6. The messages are the same in both ways of speaking; no page error, dialog or network request in the whole run
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ALL_ERRS = [];

async function open(br, opts = {}) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  if (opts.noSubtle) await ctx.addInitScript(() => { Object.defineProperty(Crypto.prototype, 'subtle', { get() { return undefined; }, configurable: true }); });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(H.NOW));
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 260)); });
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
  await boot(page);
  return { ctx, page, errs };
}
async function boot(page) { await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await sleep(450); }
const lock = page => page.evaluate(() => {
  const l = document.getElementById('lk'), e = document.getElementById('lke'), ks = [...l.querySelectorAll('[data-k]')];
  return { shown: getComputedStyle(l).display, msg: e ? e.textContent : '', role: e ? e.getAttribute('role') : '', keys: ks.length, disabled: ks.filter(b => b.disabled).length, dots: l.querySelectorAll('.dots i.on').length };
});
async function type(page, code) { for (const k of code) await page.click('#lk [data-k="' + k + '"]', { force: true }); }
const waitUnlocked = (page, ms = 8000) => page.waitForFunction(() => getComputedStyle(document.getElementById('lk')).display === 'none', null, { timeout: ms });
async function setCode(page, code) {
  await page.evaluate(() => go('g-priv')); await sleep(300);
  await page.fill('#pn', code); await page.click('#pset');
  await page.waitForFunction(() => !!D.pin && typeof D.pin === 'object', null, { timeout: 8000 }); await sleep(250);
}

(async () => {
  const br = await chromium.launch();

  /* ---------- 1. settings ---------- */
  let have;
  {
    const { ctx, page, errs } = await open(br);
    have = await page.evaluate(() => ({ subtle: !!(window.crypto && window.crypto.subtle), secure: window.isSecureContext }));
    ok(true, 'info: this Chromium on file:// has WebCrypto=' + have.subtle + ', secure context=' + have.secure);
    await page.evaluate(() => go('g-priv')); await sleep(300);
    ok(await page.evaluate(() => !!document.getElementById('pn') && !!document.getElementById('pset') && !document.getElementById('prm') && D.pin === undefined), 'before: a code box and a set button, no remove button, no code');
    ok(await page.evaluate(() => document.getElementById('pn').getAttribute('maxlength') === '4'), 'the code box takes at most 4 characters when typed');
    await page.fill('#pn', '98765'); ok(await page.evaluate(() => document.getElementById('pn').value === '9876'), 'typing 5 digits leaves 4 in the box');
    // values put into the box without typing (paste, autofill, a script) are checked by the page itself
    for (const bad of ['12', '12ab', '12345', '١٢٣', ' ', '']) {
      await page.evaluate(v => { window.__toasts = []; document.getElementById('pn').value = v; }, bad);
      await page.click('#pset'); await sleep(250);
      const r = await page.evaluate(() => ({ pin: D.pin, dis: document.getElementById('pset').disabled, toast: window.__toasts.join('|') }));
      ok(r.pin === undefined && !r.dis && r.toast === 'الرمز لازم يكون 4 أرقام', 'a value of ' + JSON.stringify(bad) + ' is refused with a message and nothing is saved', r);
    }
    const t0 = Date.now();
    await page.fill('#pn', '4821'); await page.click('#pset');
    await page.waitForFunction(() => !!D.pin && typeof D.pin === 'object', null, { timeout: 8000 }); await sleep(300);
    const dt = Date.now() - t0;
    const s1 = await page.evaluate(() => ({ rec: PINLOCK.isRecord(D.pin), json: JSON.stringify(D.pin), pinf: D.pinf, prm: !!document.getElementById('prm'), box: document.getElementById('pn') ? document.getElementById('pn').value : null }));
    ok(s1.rec && s1.json.indexOf('4821') < 0 && s1.pinf === undefined, 'a good code is saved as a salted record (v2, 100000 rounds) and the code itself is not in it', s1.json);
    ok(s1.prm && s1.box === '', 'the remove button appears and the code box is emptied');
    ok(dt < 4000, 'setting the code took ' + dt + ' ms (under 4 s)', dt);
    await page.evaluate(() => { D.pin = undefined; delete D.pin; save(); go('g-priv'); }); await sleep(300);
    await page.fill('#pn', '٤٨٢١'); await page.click('#pset');
    await page.waitForFunction(() => !!D.pin && typeof D.pin === 'object', null, { timeout: 8000 });
    ok(await page.evaluate(() => PINLOCK.check('4821', D.pin).then(r => r.ok)), 'a code typed with Arabic digits (٤٨٢١) is saved as 4821');
    await page.evaluate(() => { D.pinf = { n: 3, t: Date.now() }; save(); go('g-priv'); }); await sleep(300);
    ok(await page.evaluate(() => !!D.pin && !!D.pinf && !!document.getElementById('prm')), 'before removing: a code, a count of 3 wrong tries and the remove button');
    await page.click('#prm'); await sleep(250);
    ok(await page.evaluate(() => D.pin === undefined && D.pinf === undefined && !document.getElementById('prm')), 'the remove button removes the code and the count');
    ok(errs.length === 0, 'settings: no page error, dialog or request', errs); ALL_ERRS.push(...errs);
    await ctx.close();
  }

  /* ---------- 2. the lock screen ---------- */
  {
    const { ctx, page, errs } = await open(br);
    await setCode(page, '4821');
    await boot(page);
    let l = await lock(page);
    ok(l.shown === 'flex' && l.keys === 11 && l.disabled === 0 && l.msg === '' && l.role === 'alert', 'the lock shows at start with 11 keys, none disabled, and an empty message area that is an alert', l);

    await type(page, '1111'); await sleep(500);
    l = await lock(page);
    ok(l.shown === 'flex' && l.msg === 'الرمز غلط' && l.dots === 0 && l.disabled === 0, 'a wrong code is refused with الرمز غلط and the dots are cleared', l);
    ok(await page.evaluate(() => D.pinf && D.pinf.n === 1 && typeof D.pinf.t === 'number'), 'the wrong code is counted (n = 1) and the time is saved');

    await type(page, '4821'); await waitUnlocked(page);
    ok(await page.evaluate(() => D.pinf === undefined), 'the right code opens the app and clears the count');
    await boot(page); await type(page, '4821'); await waitUnlocked(page);
    ok(true, 'after closing and opening the app the right code opens it again');

    // five wrong codes
    await boot(page);
    for (let i = 1; i <= 5; i++) { await type(page, '0000'); await sleep(i < 5 ? 450 : 700); }
    l = await lock(page);
    ok(l.shown === 'flex' && l.disabled === 11 && /بعد 30 ثانية/.test(l.msg) && l.msg !== 'الرمز غلط', 'the 5th wrong code disables the keys and says when the lock opens again (30 s)', l);
    ok(await page.evaluate(() => D.pinf.n === 5), 'the count is 5');
    await type(page, '4821'); await sleep(600);
    l = await lock(page);
    ok(l.shown === 'flex' && l.disabled === 11, 'the right code does nothing while the lock waits (the keys are disabled)', l);
    await boot(page); l = await lock(page);
    ok(l.shown === 'flex' && l.disabled === 11 && /بعد 30 ثانية/.test(l.msg), 'closing and opening the app does not reset the wait', l);

    // a far-future time (a clock set back, or a damaged value) never waits longer than 30 s
    await page.evaluate(() => { D.pinf = { n: 5, t: Date.now() + 86400000 * 400 }; save(); }); await boot(page); l = await lock(page);
    ok(l.disabled === 11 && /بعد 30 ثانية/.test(l.msg), 'a saved time far in the future still waits only 30 s', l);
    // a damaged count does not lock the app
    await page.evaluate(() => { D.pinf = { n: 'x', t: 'y' }; save(); }); await boot(page); l = await lock(page);
    ok(l.disabled === 0 && l.msg === '', 'a damaged count is read as no wrong codes', l);

    // the wait ends (while the screen is open): the keys come back by themselves, the right code opens
    await page.evaluate(() => { D.pinf = { n: 5, t: Date.now() }; save(); }); await boot(page);
    ok((await lock(page)).disabled === 11, 'waiting again (n = 5, just now)');
    await page.evaluate(() => { D.pinf = { n: 5, t: Date.now() - 31000 }; });
    await sleep(1400); l = await lock(page);
    ok(l.disabled === 0 && l.msg === '', 'when the 30 s are over the keys come back by themselves', l);
    // the next wrong code (the 6th) waits 60 s
    await type(page, '0000'); await sleep(600); l = await lock(page);
    ok(l.disabled === 11 && /بعد 60 ثانية/.test(l.msg) && (await page.evaluate(() => D.pinf.n)) === 6, 'the 6th wrong code waits 60 s', l);
    await page.evaluate(() => { D.pinf = { n: 6, t: Date.now() - 61000 }; }); await sleep(1400);
    await type(page, '4821'); await waitUnlocked(page);
    ok(await page.evaluate(() => D.pinf === undefined), 'after the wait the right code opens and clears the count');
    ok(errs.length === 0, 'lock screen: no page error, dialog or request', errs); ALL_ERRS.push(...errs);
    await ctx.close();
  }

  /* ---------- 2b. the lock comes back after the app was in the background ---------- */
  {
    const { ctx, page, errs } = await open(br);
    await setCode(page, '4821'); await boot(page); await type(page, '4821'); await waitUnlocked(page);
    const t0 = new Date(H.NOW).getTime();
    const hide = h => page.evaluate(x => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, h);
    await hide(true); await page.clock.setFixedTime(new Date(t0 + 10000)); await hide(false); await sleep(250);
    ok((await lock(page)).shown === 'none', 'after 10 s in the background the app stays open');
    await hide(true); await page.clock.setFixedTime(new Date(t0 + 10000 + 45000)); await hide(false); await sleep(350);
    const l2 = await lock(page);
    ok(l2.shown === 'flex' && l2.keys === 11 && l2.disabled === 0, 'after 45 s in the background the lock shows again, ready for a code', l2);
    await type(page, '4821'); await waitUnlocked(page);
    ok(true, 'and the right code opens it again');
    // an app with no lock never shows one
    await page.evaluate(() => { delete D.pin; save(); });
    await hide(true); await page.clock.setFixedTime(new Date(t0 + 200000)); await hide(false); await sleep(250);
    ok((await lock(page)).shown === 'none', 'with no lock set, coming back after a long time shows nothing');
    ok(errs.length === 0, 'background: no page error, dialog or request', errs); ALL_ERRS.push(...errs);
    await ctx.close();
  }

  /* ---------- 3. a code saved by the first version ---------- */
  {
    const { ctx, page, errs } = await open(br);
    await page.evaluate(() => { D.pin = PINLOCK.legacyHash('1234'); save(); });
    const legacy = await page.evaluate(() => D.pin);
    ok(typeof legacy === 'string' && /^-?\d+$/.test(legacy), 'a code of the first version is a plain string of digits: ' + legacy);
    await boot(page); await type(page, '9999'); await sleep(500);
    ok((await lock(page)).msg === 'الرمز غلط' && (await page.evaluate(() => D.pin === PINLOCK.legacyHash('1234'))), 'the old value: a wrong code is refused and the old value is kept');
    await type(page, '1234'); await waitUnlocked(page); await sleep(300);
    const up = await page.evaluate(() => ({ rec: PINLOCK.isRecord(D.pin), pinf: D.pinf }));
    ok(up.rec && up.pinf === undefined, 'the old value: the right code opens it once and the page replaces it with a salted record', up);
    await boot(page); await type(page, '1234'); await waitUnlocked(page);
    ok(true, 'the new record opens with the same code after the app is opened again');
    await boot(page); await type(page, '1235'); await sleep(500);
    ok((await lock(page)).msg === 'الرمز غلط', 'and a wrong code is still refused');
    ok(errs.length === 0, 'old value: no page error, dialog or request', errs); ALL_ERRS.push(...errs);
    await ctx.close();
  }

  /* ---------- 4. the lock stays on the phone ---------- */
  {
    const { ctx, page, errs } = await open(br);
    await setCode(page, '4821');
    await page.evaluate(() => { D.pinf = { n: 2, t: 1700000000000 }; save(); window.__export = null; });
    const own = await page.evaluate(() => JSON.stringify({ pin: D.pin, pinf: D.pinf }));
    await page.evaluate(() => exportData()); await sleep(300);
    const exp = await page.evaluate(() => window.__export && window.__export[1]);
    const o = JSON.parse(exp);
    const rec = JSON.parse(own).pin;
    ok(exp && !('pin' in o) && !('pinf' in o) && !!o.yrs, 'the exported backup has no pin and no pinf (and has the rest of the data)', Object.keys(o));
    ok(!exp.includes(rec.s) && !exp.includes(rec.h) && !exp.includes('"pinf"'), 'neither the salt nor the hash of the lock appears anywhere in the exported text');
    ok(await page.evaluate(() => !!D.pin && !!D.pinf), 'exporting did not remove the lock from the phone');

    // restore a backup that carries its own pin / pinf: the phone keeps its own
    const text = JSON.stringify(Object.assign({}, o, { pin: 'abc', pinf: { n: 4, t: 5 } }));
    await page.evaluate(() => { SPNative.pickBackup = function () { setTimeout(function () { window.__backupPicked(window.__pickText); }, 20); }; });
    await page.evaluate(t => { window.__pickText = t; go('g-data'); }, text); await sleep(400);
    await page.click('#cim'); await sleep(400); await page.click('#cok'); await sleep(600);
    ok((await page.evaluate(() => JSON.stringify({ pin: D.pin, pinf: D.pinf }))) === own, 'a restored backup does not replace the phone\'s own lock (its pin and pinf were dropped)');
    ok(await page.evaluate(() => PINLOCK.isRecord(D.pin)), 'the phone still has a salted record');

    // a phone with no lock: a backup's pin is not imported
    await page.evaluate(() => { delete D.pin; delete D.pinf; save(); });
    await page.evaluate(t => { window.__pickText = t; go('g-data'); }, text); await sleep(400);
    await page.click('#cim'); await sleep(400); await page.click('#cok'); await sleep(600);
    ok(await page.evaluate(() => D.pin === undefined && D.pinf === undefined), 'on a phone without a lock a backup\'s pin is not imported either');
    await boot(page);
    ok((await lock(page)).shown === 'none', 'and no lock is shown after the restore');
    ok(errs.length === 0, 'backups: no page error, dialog or request', errs); ALL_ERRS.push(...errs);
    await ctx.close();
  }

  /* ---------- 5. no WebCrypto: the plain maths ---------- */
  {
    const { ctx, page, errs } = await open(br, { noSubtle: true });
    ok(await page.evaluate(() => !(window.crypto && window.crypto.subtle)), 'this context has no WebCrypto');
    const t0 = Date.now();
    await setCode(page, '2468');
    const dt = Date.now() - t0;
    ok(await page.evaluate(() => PINLOCK.isRecord(D.pin)), 'without WebCrypto a code is still saved as a record (the plain maths), in ' + dt + ' ms');
    ok(dt < 6000, 'and it takes less than 6 s on this computer (' + dt + ' ms; a phone is slower, a few seconds at most)', dt);
    await boot(page);
    const t1 = Date.now(); await type(page, '2468'); await waitUnlocked(page, 10000); const du = Date.now() - t1;
    ok(true, 'without WebCrypto the right code opens the app (' + du + ' ms)');
    await boot(page); await type(page, '2469'); await sleep(1500);
    ok((await lock(page)).msg === 'الرمز غلط', 'without WebCrypto a wrong code is refused');
    // a record made with WebCrypto opens without it (the same bytes)
    ok(errs.length === 0, 'plain maths: no page error, dialog or request', errs); ALL_ERRS.push(...errs);
    await ctx.close();
  }
  if (have && have.subtle) {
    // record made with WebCrypto in one context is read by the plain maths in another (same salt, same bytes)
    const a = await open(br); await setCode(a.page, '1357');
    const rec = await a.page.evaluate(() => D.pin); await a.ctx.close();
    const b = await open(br, { noSubtle: true });
    await b.page.evaluate(r => { D.pin = r; save(); }, rec); await boot(b.page);
    await type(b.page, '1357'); await waitUnlocked(b.page, 10000);
    ok(true, 'a record written with WebCrypto opens in a browser without it');
    await b.ctx.close();
  }

  /* ---------- 6. the words ---------- */
  {
    const { ctx, page, errs } = await open(br);
    const words = await page.evaluate(() => {
      const msgs = ['الرمز لازم يكون 4 أرقام', 'تعذر تعيين الرمز', 'تعذر التحقق من الرمز', 'الرمز غلط', lockMsg(30), lockMsg(900)];
      const out = {};
      for (const g of ['f', 'm']) { D.gen = g; out[g] = msgs.filter(m => GEN.text(m) !== m); }
      D.gen = undefined; delete D.gen; return out;
    });
    ok(words.f.length === 0 && words.m.length === 0, 'the lock messages read the same in the feminine and the masculine way of speaking', words);
    ok(errs.length === 0, 'words: no page error, dialog or request', errs); ALL_ERRS.push(...errs);
    await ctx.close();
  }

  ok(ALL_ERRS.length === 0, 'no page error, no console error, no dialog and no network request in the whole run', ALL_ERRS.slice(0, 5));
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  await br.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(2); });
