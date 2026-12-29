// «لوحة الأحلام» (1.25.0, life.js + life-pic.js + life-core.js) on the page:
//   A  the browser path: the hidden file chooser, shrinking on a canvas (a photo, a picture stored sideways, a see-through PNG, noise, a text file, an SVG that carries a script,
//      a file that is too big, a double tap, cancelling), what the sheet shows, what is saved
//   B  the phone path (a test double of SPNative.pickPicture and window.__picPicked): every answer the phone can give, wrong answers, answers that arrive twice or late,
//      the limit of ten and a limit reached while the picker was open, the room that is left in the saved data
//   C  a dream: look at it, rename it, mark it as come true (once: toast, badge, first day kept), open it again, delete it (two steps), the empty state, the pictures that are kept between redraws, the keyboard
//   D  what is kept: a reload, a backup and its restore, wiping everything, damaged data, names that try to be markup, the voice setting
//   E  sizes on narrow phones, right-to-left order, and what the source of the page may and may not contain
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const H = require('./pet.harness.js');
const seed = require('./life.seed.js');
const makeGoTab = require('./nav.js');
const PICS = path.join(__dirname, 'fixtures', 'pics');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const T = '2026-12-28', NOW = '2026-12-28T09:40:00+03:00';   // a Monday
const SEED = [1, 2, 3, 4].map(i => fs.readFileSync(path.join(PICS, 'seed-' + i + '.txt'), 'utf8').trim());
const P = 'data:image/jpeg;base64,/9j/';
const fake = k => P + 'QUJD'.repeat(k);          // a JPEG-looking address of 27 + 4 * k characters (not a real picture; the page only checks the shape)
const near = (a, b, tol) => !!a && a.length >= 3 && [0, 1, 2].every(i => Math.abs(a[i] - b[i]) <= tol);

// the phone's picker as a test double: the test queues the answers; 'hold' keeps a call until __release()
const NATIVE = function () {
  window.__pickQueue = []; window.__pickCalls = 0; window.__held = null;
  var N = window.SPNative;
  N.pickPicture = function () {
    window.__pickCalls++;
    var a = window.__pickQueue.shift() || ['cancel', ''];
    if (a[2] === 'hold') { window.__held = a; return; }
    setTimeout(function () { window.__picPicked(a[0], a[1]); }, 15);
  };
  window.__release = function () { var a = window.__held; window.__held = null; if (a) window.__picPicked(a[0], a[1]); };
};

(async () => {
  const br = await chromium.launch();
  const mk = async (o, native) => {
    const ctx = await br.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' }, o || {}));
    await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js')); await ctx.addInitScript(require('./dbguard.js'));
    if (native) await ctx.addInitScript(NATIVE);
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(NOW));
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
    return { ctx, page, errs };
  };
  const kit = (page) => {
    const ev = (f, a) => page.evaluate(f, a);
    return {
      ev,
      boot: async () => { await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500); },
      show: async () => { await ev(() => go('l')); await page.waitForSelector('.lf'); await page.waitForTimeout(150); },
      tap: sel => ev(s => { const e = document.querySelector(s); if (!e) throw new Error('missing ' + s); e.click(); }, sel),
      n: sel => ev(s => document.querySelectorAll(s).length, sel),
      txt: sel => ev(s => ((document.querySelector(s) || {}).innerText || '').replace(/\s+/g, ' ').trim(), sel),
      attr: (sel, a) => ev(([s, a]) => { const e = document.querySelector(s); return e ? e.getAttribute(a) : null; }, [sel, a]),
      lf: () => ev(() => (D.lf === undefined ? undefined : JSON.parse(JSON.stringify(D.lf)))),
      shOn: () => ev(() => document.getElementById('sh').classList.contains('on')),
      toasts: () => ev(() => [...document.querySelectorAll('#fxt .fxm')].map(e => e.textContent.trim())),
      clearToasts: () => ev(() => { const h = document.getElementById('fxt'); if (h) h.remove(); }),
      dr: async () => { const s = await ev(() => (D.lf === undefined ? undefined : JSON.parse(JSON.stringify(D.lf)))); return s ? s.dr : undefined; },
      // the pictures on the board are all decoded
      pics: () => ev(() => [...document.querySelectorAll('.lf-dt .lf-im')].map(i => i.complete && i.naturalWidth > 0)),
      // a picture's size, and the colour at some places (as fractions of its width and height)
      probe: (src, pts) => ev(([src, pts]) => new Promise(res => {
        const i = new Image();
        i.onload = () => {
          const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
          const g = c.getContext('2d'); g.drawImage(i, 0, 0);
          res({ w: i.naturalWidth, h: i.naturalHeight, px: pts.map(([fx, fy]) => Array.from(g.getImageData(Math.min(c.width - 1, Math.floor(fx * c.width)), Math.min(c.height - 1, Math.floor(fy * c.height)), 1, 1).data)) });
        };
        i.onerror = () => res(null);
        i.src = src;
      }), [src, pts || []]),
      // waits until the picture has been dealt with: the sheet is open, or a message was shown
      settle: async () => { await page.waitForFunction(() => document.getElementById('sh').classList.contains('on') || !!document.querySelector('#fxt .fxm'), null, { timeout: 12000 }); await page.waitForTimeout(200); },
      // taps the add tile with a real click and answers the file chooser with a file (a path or a { name, mimeType, buffer })
      choose: async (file) => {
        await ev(() => { const h = document.getElementById('fxt'); if (h) h.remove(); });
        const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 6000 }), page.click('[data-lf="dadd"]')]);
        await fc.setFiles(file);
        await page.waitForFunction(() => document.getElementById('sh').classList.contains('on') || !!document.querySelector('#fxt .fxm'), null, { timeout: 12000 });
        await page.waitForTimeout(200);
      },
      // a native answer: queue it, tap, wait for the sheet or a message
      nat: async (status, data, hold) => {
        await ev(([s, d, h]) => { const h0 = document.getElementById('fxt'); if (h0) h0.remove(); window.__pickQueue.push(h ? [s, d, 'hold'] : [s, d]); }, [status, data, hold]);
        await page.click('[data-lf="dadd"]');
        if (!hold) { await page.waitForTimeout(260); }
      },
    };
  };
  const pic = f => path.join(PICS, f);

  // =====================================================================================================================
  // A. the browser path
  // =====================================================================================================================
  {
    const { page, errs } = await mk(); const k = kit(page), ev = k.ev;
    await k.boot();
    ok(await ev(() => !('lf' in D)) && await ev(() => typeof LIFEPIC === 'object' && !LIFEPIC.native()), 'A1 a fresh app has no D.lf, and with no phone picker the page uses the file chooser');
    await k.show();
    const a0 = await ev(() => ({ h: (document.querySelector('.lf-dr h2') || {}).textContent, m: (document.querySelector('.lf-dm') || {}).textContent, add: [...document.querySelectorAll('[data-lf="dadd"]')].map(b => b.innerText.trim()),
      tiles: document.querySelectorAll('.lf-dt').length, count: document.querySelectorAll('.lf-dr .lf-ch .mut').length, empty: document.querySelectorAll('.lf-drg.empty').length, role: document.querySelector('.lf-drg').getAttribute('role'), lab: document.querySelector('.lf-drg').getAttribute('aria-label') }));
    ok(a0.h === 'لوحة الأحلام' && a0.m === 'صورة لكل حلم، وعلامة عند تحقيقه.' && a0.add.length === 1 && a0.add[0] === 'إضافة حلم' && a0.tiles === 0 && a0.count === 0 && a0.empty === 1 && a0.role === 'group' && a0.lab === 'لوحة الأحلام',
      'A2 the empty board: its title, one line of help, one add tile «إضافة حلم», no count, a group for assistive tools', a0);
    ok(await ev(() => !('lf' in D)), 'A3 only looking at the board writes nothing');

    // the chooser
    const [fc0] = await Promise.all([page.waitForEvent('filechooser', { timeout: 6000 }), page.click('[data-lf="dadd"]')]);
    const inp = await ev(() => { const i = document.querySelector('input[type=file]'); return i ? { acc: i.accept, hid: i.getAttribute('aria-hidden'), tab: i.tabIndex, multi: i.multiple, par: i.parentNode === document.body } : null; });
    ok(!!inp && inp.acc === 'image/*' && inp.hid === 'true' && inp.tab === -1 && !inp.multi && inp.par, 'A4 the add tile opens a hidden file chooser for one picture (image/*), outside the tab order and hidden from assistive tools', inp);
    // a second tap while the chooser is open is ignored (no second input)
    await ev(() => { document.querySelector('[data-lf="dadd"]').click(); });
    ok(await k.n('input[type=file]') === 1, 'A5 a second tap while a chooser is open does not open another');
    // cancel
    await ev(() => { document.querySelector('input[type=file]').dispatchEvent(new Event('cancel')); }); await page.waitForTimeout(150);
    ok(await k.n('input[type=file]') === 0 && !(await k.shOn()) && (await k.toasts()).length === 0 && await ev(() => !('lf' in D)), 'A6 cancelling the chooser: the input is gone, no sheet, no message, nothing written');
    void fc0;

    // a photo
    await k.choose(pic('photo.jpg'));
    ok(await k.shOn() && await k.txt('#shb h3') === 'حلم جديد', 'A7 a photo: the sheet «حلم جديد» opens', await k.txt('#shb h3'));
    const pv = await ev(() => ({ src: document.getElementById('lfpv').src, alt: document.getElementById('lfpv').alt, lab: (document.querySelector('#shb label') || {}).textContent, max: document.getElementById('f1').maxLength, ph: document.getElementById('f1').placeholder, val: document.getElementById('f1').value,
      inputs: document.querySelectorAll('input[type=file]').length, srcAttrInHtml: /data:image/.test(document.getElementById('shb').innerHTML.replace(/<img[^>]*>/g, '')) }));
    const d1 = await k.probe(pv.src, [[0.5, 0.5]]);
    ok(pv.src.startsWith(P) && pv.src.length <= 64000 && pv.src.length > 1000 && await ev(s => LIFEC.okPic(s), pv.src), 'A8 the picture is a JPEG data address of at most 64,000 characters that the rules file accepts', pv.src.length);
    ok(!!d1 && [512, 435, 358].includes(Math.max(d1.w, d1.h)) && Math.abs(d1.w / d1.h - 4 / 3) < 0.02, 'A9 a 1600 × 1200 photo is shrunk to the same shape with the long side 512 (or a smaller step if it did not fit)', d1 && [d1.w, d1.h]);
    ok(pv.alt === 'الصورة المختارة' && pv.lab === 'الوصف (اختياري)' && pv.max === 40 && pv.ph === 'وصف قصير' && pv.val === '' && pv.inputs === 0 && !pv.srcAttrInHtml, 'A10 the sheet: preview with a description, a label, 40 characters at most, empty, and no leftover file input', pv);
    ok(await ev(() => !('lf' in D)), 'A11 choosing a picture writes nothing until «حفظ»');
    await k.tap('#lfs'); await page.waitForTimeout(300);
    let dr = await k.dr();
    ok(!!dr && dr.length === 1 && dr[0].id === 'd1' && dr[0].n === '' && dr[0].t === T && dr[0].d === '' && dr[0].img === pv.src && Object.keys(dr[0]).sort().join() === 'd,id,img,n,t', 'A12 saved: id d1, no words, today, open, exactly the picture that was shown', dr && dr[0] && Object.keys(dr[0]));
    ok(!(await k.shOn()) && await k.n('.lf-dt') === 1 && (await k.pics()).every(Boolean) && (await k.pics()).length === 1, 'A13 the sheet closed, one tile with its picture decoded');
    const t1 = await ev(() => { const t = document.querySelector('.lf-dt'); return { lab: t.getAttribute('aria-label'), cap: t.querySelector('.lf-dcap').textContent, capMut: t.querySelector('.lf-dcap').classList.contains('mut'), done: t.classList.contains('done'), badge: !!t.querySelector('.lf-dok'),
      alt: t.querySelector('.lf-im').alt, drag: t.querySelector('.lf-im').draggable, skip: t.hasAttribute('data-gen-skip'), type: t.type, cnt: document.querySelector('.lf-dr .lf-ch .mut').textContent.trim(), add: document.querySelectorAll('[data-lf="dadd"]').length }; });
    ok(t1.lab === 'حلم بدون وصف' && t1.cap === 'بدون وصف' && t1.capMut && !t1.done && !t1.badge && t1.alt === '' && t1.drag === false && t1.skip && t1.type === 'button' && t1.cnt === '0 من 1 محققة' && t1.add === 1, 'A14 the tile: «حلم بدون وصف», open, a decorative picture, a plain button, the count «0 من 1 محققة», the add tile still there', t1);

    // a picture stored sideways (EXIF 6): shown upright
    await k.choose(pic('exif6.jpg'));
    const sx = await ev(() => document.getElementById('lfpv').src);
    const e6 = await k.probe(sx, [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]);
    ok(!!e6 && e6.h > e6.w && Math.abs(e6.h / e6.w - 4 / 3) < 0.03, 'A15 a picture stored sideways comes out upright (portrait, 3:4)', e6 && [e6.w, e6.h]);
    ok(!!e6 && near(e6.px[0], [255, 0, 0], 70) && near(e6.px[1], [0, 200, 0], 70) && near(e6.px[2], [0, 0, 255], 70) && near(e6.px[3], [255, 255, 0], 70), 'A16 and the four corners are where they should be: red top-left, green top-right, blue bottom-left, yellow bottom-right', e6 && e6.px);
    await page.fill('#f1', 'بيت صغير على البحر'); await k.tap('#lfs'); await page.waitForTimeout(300);
    dr = await k.dr();
    ok(dr.length === 2 && dr[1].id === 'd2' && dr[1].n === 'بيت صغير على البحر' && dr[1].img === sx && await ev(() => document.querySelectorAll('.lf-dt')[1].querySelector('.lf-dcap').textContent) === 'بيت صغير على البحر', 'A17 the second dream keeps its words, comes second, and the first one is untouched', dr.map(d => d.id + ':' + d.n));
    ok(await ev(() => document.querySelectorAll('.lf-dt')[1].getAttribute('aria-label')) === 'حلم: بيت صغير على البحر' && await k.txt('.lf-dr .lf-ch .mut') === '0 من 2 محققة', 'A18 its label and the count «0 من 2 محققة»');

    // see-through parts go on white
    await k.choose(pic('alpha.png'));
    const as = await ev(() => document.getElementById('lfpv').src);
    const al = await k.probe(as, [[0.1, 0.5], [0.9, 0.5]]);
    ok(!!al && near(al.px[0], [255, 255, 255], 12) && near(al.px[1], [255, 127, 127], 30), 'A19 a PNG with see-through parts: the clear half becomes white, the half-clear red half becomes pink (a JPEG has no transparency)', al && al.px);
    const before = await k.lf();
    await k.tap('#lfc'); await page.waitForTimeout(250);
    ok(!(await k.shOn()) && JSON.stringify(await k.lf()) === JSON.stringify(before) && await k.n('.lf-dt') === 2, 'A20 «إلغاء» on the new-dream sheet writes nothing');

    // pictures that cannot be used
    await k.choose(pic('notimage.jpg'));
    ok(!(await k.shOn()) && (await k.toasts()).some(t => t === 'تعذر فتح هذه الصورة') && JSON.stringify(await k.lf()) === JSON.stringify(before), 'A21 a text file named .jpg: «تعذر فتح هذه الصورة», no sheet, nothing written');
    await k.choose({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    ok(!(await k.shOn()) && (await k.toasts()).some(t => t === 'تعذر فتح هذه الصورة'), 'A22 a text file: the same message');
    await k.choose({ name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" onload="window.__xss=7"><script>window.__xss=8</script><rect width="200" height="100" fill="#c33"/></svg>') });
    const svgOpen = await k.shOn(), svgSrc = svgOpen ? await ev(() => document.getElementById('lfpv').src) : '';
    ok(await ev(() => window.__xss) === undefined && (svgOpen ? svgSrc.startsWith(P) : (await k.toasts()).some(t => t === 'تعذر فتح هذه الصورة')), 'A23 an SVG that carries a script: nothing runs; it is either turned into a plain JPEG or refused', { svgOpen });
    if (svgOpen) { await k.tap('#lfc'); await page.waitForTimeout(250); }
    const big = path.join(os.tmpdir(), 'dreams-test-61mb.jpg');
    fs.writeFileSync(big, ''); fs.truncateSync(big, 61 * 1024 * 1024);
    await k.choose(big);
    ok(!(await k.shOn()) && (await k.toasts()).some(t => t === 'الصورة كبيرة جدًا') && JSON.stringify(await k.lf()) === JSON.stringify(before), 'A24 a file of 61 MB is not even opened: «الصورة كبيرة جدًا»');
    try { fs.unlinkSync(big); } catch (e) { /* already gone */ }
    // noise: whatever happens, the rules hold
    await k.choose(pic('noise.jpg'));
    const nOpen = await k.shOn(), nSrc = nOpen ? await ev(() => document.getElementById('lfpv').src) : '';
    ok(nOpen ? (nSrc.length <= 64000 && await ev(s => LIFEC.okPic(s), nSrc)) : (await k.toasts()).some(t => t === 'الصورة كبيرة جدًا'), 'A25 a picture that is mostly noise: it either fits the limit or is refused as too big, never kept too long', { nOpen, len: nSrc.length });
    if (nOpen) { await k.tap('#lfc'); await page.waitForTimeout(250); }
    // extreme shapes
    await k.choose(pic('tiny.png'));
    const ti = await k.shOn() ? await k.probe(await ev(() => document.getElementById('lfpv').src), [[0.5, 0.5]]) : null;
    ok(!!ti && ti.w === 1 && ti.h === 1, 'A26 a 1 × 1 picture is kept as 1 × 1 (never enlarged)', ti && [ti.w, ti.h]);
    await k.tap('#lfc'); await page.waitForTimeout(250);
    await k.choose(pic('wide.png'));
    const wi = await k.shOn() ? await k.probe(await ev(() => document.getElementById('lfpv').src), []) : null;
    ok(!!wi && wi.w === 512 && wi.h === 3, 'A27 a 3000 × 20 strip becomes 512 × 3', wi && [wi.w, wi.h]);
    await k.tap('#lfc'); await page.waitForTimeout(250);
    // the shrinker itself, with stand-ins for pictures
    const sh = await ev(() => {
      // stand-ins are not real pictures, so drawing them throws; the page catches that and calls it «bad» (pickWeb), so a throw counts as «tried»
      const run = o => { try { return LIFEPIC.shrink(o).status; } catch (e) { return 'tried'; } };
      return { huge: run({ naturalWidth: 20000, naturalHeight: 10000 }), zero: run({ naturalWidth: 0, naturalHeight: 0 }), edge: run({ naturalWidth: 10000, naturalHeight: 10000 }) };
    });
    ok(sh.huge === 'big' && sh.zero === 'bad' && sh.edge === 'tried', 'A28 more than 100 million pixels is «big», no pixels is «bad», exactly 100 million is still tried', sh);
    // the tries, one after the other, with a stand-in for the browser's JPEG writer (the first three answers are too long, the fourth fits)
    const loop = await ev(() => {
      const orig = HTMLCanvasElement.prototype.toDataURL, out = {};
      const run = (fitAt, kind) => {
        const calls = []; let res;
        HTMLCanvasElement.prototype.toDataURL = function (t, q) { calls.push([this.width, this.height, q]); return kind === 'png' ? 'data:image/png;base64,AAAA' : 'data:image/jpeg;base64,/9j/' + 'QUJD'.repeat(calls.length < fitAt ? 16000 : 100); };
        const src = document.createElement('canvas'); src.width = 1600; src.height = 1200;
        try { res = LIFEPIC.shrink(src); } catch (e) { res = { status: 'threw ' + e.message }; }
        return { calls, status: res.status, len: res.data ? res.data.length : 0 };
      };
      try { out.fit4 = run(4); out.never = run(99); out.png = run(1, 'png'); } finally { HTMLCanvasElement.prototype.toDataURL = orig; }
      return out;
    });
    ok(loop.fit4.status === 'ok' && loop.fit4.calls.length === 4 && loop.fit4.len === 427 && loop.fit4.calls.map(c => c.join('x')).join() === '512x384x0.78,512x384x0.7,512x384x0.62,512x384x0.54', 'A29 the first try that fits is kept, in the order of the table: 0.78, 0.70, 0.62, 0.54 at 512 × 384', loop.fit4);
    ok(loop.never.status === 'big' && loop.never.calls.map(c => c.join('x')).join() === '512x384x0.78,512x384x0.7,512x384x0.62,512x384x0.54,512x384x0.46,435x326x0.62,435x326x0.54,435x326x0.46,358x269x0.54,358x269x0.46', 'A30 when nothing fits there are ten tries, each smaller than the one before, then «big»', loop.never);
    ok(loop.png.status === 'bad' && loop.png.calls.length === 1, 'A31 a browser that cannot write a JPEG gives «bad» at once', loop.png);
    ok(await k.n('input[type=file]') === 0 && JSON.stringify(await k.lf()) === JSON.stringify(before), 'A32 no file input is left behind and nothing was written by the refused ones');
    ok(!errs.length, 'A33 no page error, no console error, no network request in part A', errs);
    await page.context().close();
  }

  // =====================================================================================================================
  // B. the phone path
  // =====================================================================================================================
  {
    const { page, errs } = await mk({}, true); const k = kit(page), ev = k.ev;
    await k.boot(); await k.show();
    ok(await ev(() => LIFEPIC.native()) && await k.n('[data-lf="dadd"]') === 1, 'B1 with the phone picker present the page uses it (and shows the add tile)');
    await k.nat('ok', SEED[0]); await page.waitForTimeout(100);
    ok(await k.shOn() && await k.txt('#shb h3') === 'حلم جديد' && await ev(() => document.getElementById('lfpv').src) === SEED[0] && await ev(() => window.__pickCalls) === 1 && await k.n('input[type=file]') === 0, 'B2 a picture from the phone opens the sheet with exactly that picture, and no file chooser is used');
    await page.fill('#f1', 'سفر'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    let dr = await k.dr();
    ok(!(await k.shOn()) && dr.length === 1 && dr[0].n === 'سفر' && dr[0].img === SEED[0] && await ev(() => document.activeElement && document.activeElement.getAttribute('data-lfi')) === 'd1', 'B3 Enter in the description saves; the picture is stored byte for byte as the phone gave it, and the focus goes to the new tile');
    await k.nat('cancel', ''); await page.waitForTimeout(100);
    ok(!(await k.shOn()) && (await k.toasts()).length === 0 && (await k.dr()).length === 1, 'B4 «cancel»: nothing happens');
    await k.nat('bad', ''); await page.waitForTimeout(100);
    ok(!(await k.shOn()) && (await k.toasts()).includes('تعذر فتح هذه الصورة'), 'B5 «bad»: «تعذر فتح هذه الصورة»');
    await k.nat('big', ''); await page.waitForTimeout(100);
    ok(!(await k.shOn()) && (await k.toasts()).includes('الصورة كبيرة جدًا'), 'B6 «big»: «الصورة كبيرة جدًا»');
    // wrong answers
    const wrong = [['a status that does not exist', 'weird', SEED[1]], ['ok with no picture', 'ok', ''], ['ok with a PNG address', 'ok', 'data:image/png;base64,' + 'iVBO'.repeat(40)], ['ok with a JPEG that is too long', 'ok', fake(16000)],
      ['ok with the right start but characters that are not base64', 'ok', fake(30) + '!!!!'], ['ok with a web address', 'ok', 'https://example.com/a.jpg'], ['ok with a script address', 'ok', 'javascript:alert(1)'], ['ok with a JPEG that is too short', 'ok', P + 'QUJD']];
    for (const [name, st, data] of wrong) {
      await k.nat(st, data); await page.waitForTimeout(80);
      ok(!(await k.shOn()) && (await k.toasts()).includes('تعذر فتح هذه الصورة') && (await k.dr()).length === 1, 'B7 ' + name + ': refused with «تعذر فتح هذه الصورة», nothing written');
    }
    await ev(() => { window.__picPicked('ok', 12345); }); await page.waitForTimeout(80);
    ok(!(await k.shOn()) && (await k.dr()).length === 1 && !errs.length, 'B8 an answer nobody asked for, with a number as the picture: ignored');
    await ev(([d]) => { window.__picPicked('ok', d); }, [SEED[1]]); await page.waitForTimeout(80);
    ok(!(await k.shOn()) && (await k.dr()).length === 1, 'B9 an «ok» that arrives with no picker open does nothing');
    // a double tap, a picker that never answers, an answer that arrives late
    await k.nat('ok', SEED[1], true);
    const cA = await ev(() => window.__pickCalls);
    await ev(() => { document.querySelector('[data-lf="dadd"]').click(); });
    const cB = await ev(() => window.__pickCalls);
    await ev(() => window.__release()); await page.waitForTimeout(150);
    ok(cB === cA && await k.shOn() && await ev(() => document.getElementById('lfpv').src) === SEED[1] && await k.n('#shb #lfpv') === 1, 'B10 a double tap while the phone is still choosing: one picker call, one sheet', { cA, cB });
    await k.tap('#lfc'); await page.waitForTimeout(250);
    await k.nat('ok', SEED[2], true); const c1 = await ev(() => window.__pickCalls);
    await page.clock.setFixedTime(new Date(Date.parse(NOW) + 2500));
    await k.nat('ok', SEED[3]); await page.waitForTimeout(150);
    const c2 = await ev(() => window.__pickCalls);
    ok(c2 === c1 + 1 && await k.shOn() && await ev(() => document.getElementById('lfpv').src) === SEED[3], 'B11 a picker that never answered is replaced by a new tap after a moment: the new picture is the one shown', { c1, c2 });
    await ev(() => window.__release()); await page.waitForTimeout(150);
    ok(await ev(() => document.getElementById('lfpv').src) === SEED[3] && await k.n('#shb #lfpv') === 1, 'B12 the old picker answering later changes nothing');
    await k.tap('#lfc'); await page.waitForTimeout(250);
    await page.clock.setFixedTime(new Date(NOW));
    const api = await ev(() => new Promise(res => {
      const cases = [['weird', 'data:image/jpeg;base64,/9j/' + 'QUJD'.repeat(30)], ['ok', 'data:image/jpeg;base64,/9j/' + 'QUJD'.repeat(16000)], ['cancel', 'data:image/jpeg;base64,/9j/' + 'QUJD'.repeat(30)], ['ok', 'data:image/jpeg;base64,/9j/' + 'QUJD'.repeat(30)], ['ok', 5], ['big', 'x'], ['ok', 'data:image/png;base64,/9j/' + 'QUJD'.repeat(30)], ['ok', '']];
      const out = []; let i = 0;
      const next = () => { if (i >= cases.length) return res(out); const c = cases[i++]; LIFEPIC.pick((s, d) => { out.push([s, d.length]); setTimeout(next, 5); }); window.__pickQueue.length = 0; window.__picPicked(c[0], c[1]); };
      next();
    }));
    ok(JSON.stringify(api) === JSON.stringify([['bad', 0], ['bad', 0], ['cancel', 0], ['ok', 27 + 120], ['bad', 0], ['big', 0], ['bad', 0], ['bad', 0]]), 'B13 the picker\'s own checks: an unknown status, a picture over 64,000 characters, a picture of another kind and a number all become «bad» with no picture; «cancel» and «big» carry no picture; a good one passes unchanged', api);
    await page.waitForTimeout(100);
    ok(!errs.length, 'B14 no page error so far', errs);

    // the limit of ten
    await ev(([s]) => { const C = LIFEC, S = C.clean(D.lf, '2026-12-28'); while (S.dr.length < 9) C.addDream(S, { n: 'حلم ' + (S.dr.length + 1), img: s[S.dr.length % 4] }, '2026-12-28'); D.lf = S; save(); render(); }, [SEED]);
    await page.waitForTimeout(200);
    ok(await k.n('.lf-dt') === 9 && await k.n('[data-lf="dadd"]') === 1 && !(await k.txt('.lf-dr')).includes('وصلت إلى الحد الأقصى'), 'B15 nine dreams: the add tile is still there');
    await k.nat('ok', SEED[0], true);
    await ev(([s]) => { const S = LIFEC.clean(D.lf, '2026-12-28'); LIFEC.addDream(S, { n: 'العاشر', img: s[2] }, '2026-12-28'); D.lf = S; save(); render(); }, [SEED]);
    await ev(() => window.__release()); await page.waitForTimeout(200);
    ok(!(await k.shOn()) && (await k.toasts()).includes('وصلت إلى الحد الأقصى: 10 أحلام') && (await k.dr()).length === 10, 'B16 the tenth dream appears while the picker is open: when the picture comes, no sheet and the message about the limit');
    ok(await k.n('.lf-dt') === 10 && await k.n('[data-lf="dadd"]') === 0 && await k.txt('.lf-dmax') === 'وصلت إلى الحد الأقصى: 10 أحلام' && await k.txt('.lf-dr .lf-ch .mut') === '0 من 10 محققة', 'B17 ten dreams: no add tile, the note about the limit, the count «0 من 10 محققة»');

    // the room left in the saved data
    const size0 = await ev(() => JSON.stringify(D).length);
    // (a) not enough room even for a small picture: the picker is not opened at all
    await ev(() => { const S = LIFEC.clean(D.lf, '2026-12-28'); S.dr.pop(); D.lf = S; save(); render(); });
    const size1 = await ev(() => JSON.stringify(D).length);
    const calls1 = await ev(() => window.__pickCalls);
    await ev(([n]) => { D.__pad = 'x'.repeat(n); }, [1000000 - 300 - 3000 - size1]);
    await k.clearToasts(); await page.click('[data-lf="dadd"]'); await page.waitForTimeout(150);
    ok(!(await k.shOn()) && (await k.toasts()).includes('ما فيه مساحة كافية لصورة جديدة. حذف حلم يوفر مساحة.') && await ev(() => window.__pickCalls) === calls1, 'B18 with almost no room left the picker is not even opened: «ما فيه مساحة كافية لصورة جديدة…»', { size0, size1 });
    // (b) room for a small picture but not for the one that came
    await ev(([n]) => { D.__pad = 'x'.repeat(n); }, [1000000 - 300 - 4000 - size1 - 2000]);
    await k.nat('ok', fake(15000), false); await page.waitForTimeout(150);
    ok(!(await k.shOn()) && (await k.toasts()).includes('ما فيه مساحة كافية لصورة جديدة. حذف حلم يوفر مساحة.'), 'B19 room for a small picture but not for the one that came (60,027 characters): the same message, no sheet');
    // (c) room when the sheet opened, none when «حفظ» is pressed
    await ev(([n]) => { D.__pad = 'x'.repeat(n); }, [1000000 - 300 - 60027 - size1 - 2000]);
    await k.nat('ok', fake(15000), false); await page.waitForTimeout(150);
    ok(await k.shOn(), 'B20 with room for it the sheet opens');
    await ev(([n]) => { D.__pad = 'x'.repeat(n); }, [1000000 - size1]);
    const lfBefore = await k.lf();
    await k.tap('#lfs'); await page.waitForTimeout(150);
    ok(await k.shOn() && await k.txt('#lfm') === 'ما فيه مساحة كافية لصورة جديدة. حذف حلم يوفر مساحة.' && JSON.stringify(await k.lf()) === JSON.stringify(lfBefore), 'B21 the data grew while the sheet was open: «حفظ» says there is no room, stays open, writes nothing');
    await k.tap('#lfc'); await page.waitForTimeout(250);
    await ev(() => { delete D.__pad; });
    ok(!errs.length, 'B22 no page error, no network request in part B', errs);
    await page.context().close();
  }

  // =====================================================================================================================
  // C. a dream: look, rename, mark, delete
  // =====================================================================================================================
  {
    const { page, errs } = await mk({}, true); const k = kit(page), ev = k.ev;
    await k.boot();
    const ids = await ev(seed, T);
    await ev(([s]) => { const S = LIFEC.clean(D.lf, '2026-12-28'); LIFEC.addDream(S, { n: 'بيت صغير', img: s[0] }, '2026-12-20'); LIFEC.addDream(S, { n: 'رحلة', img: s[1] }, '2026-12-21'); LIFEC.addDream(S, { n: '', img: s[2] }, '2026-12-22'); D.lf = S; save(); }, [SEED]);
    await k.show();
    ok(await k.n('.lf-dt') === 3 && (await k.pics()).every(Boolean), 'C1 three seeded dreams, their pictures decoded');
    await k.tap('[data-lf="dview"][data-lfi="d1"]'); await page.waitForTimeout(250);
    const sheet = await ev(() => ({ h: document.querySelector('#shb h3').textContent, v: document.getElementById('f1').value, src: document.getElementById('lfpv').src, alt: document.getElementById('lfpv').alt, chips: [...document.querySelectorAll('#shb [data-st]')].map(b => b.textContent.trim() + ':' + b.getAttribute('aria-checked')),
      btns: [...document.querySelectorAll('#shb .rw .bt')].map(b => b.textContent.trim()), grp: document.querySelector('#shb .lf-chips').getAttribute('role'), when: !!document.querySelector('#shb .mut:not(#lfm)') && /تحقق في/.test(document.getElementById('shb').innerText) }));
    ok(sheet.h === 'الحلم' && sheet.v === 'بيت صغير' && sheet.src === SEED[0] && sheet.alt === 'صورة الحلم' && sheet.chips.join('|') === 'لم يتحقق بعد:true|تحقق:false' && sheet.btns.join('|') === 'حفظ|حذف|إلغاء' && sheet.grp === 'radiogroup' && !sheet.when, 'C2 the sheet of an open dream: its words, its picture, the status «لم يتحقق بعد», the three buttons', sheet);
    await page.fill('#f1', 'بيت أكبر'); await k.tap('#lfs'); await page.waitForTimeout(250);
    let dr = await k.dr();
    ok(!(await k.shOn()) && dr[0].n === 'بيت أكبر' && dr[0].d === '' && dr[0].t === '2026-12-20' && dr[0].img === SEED[0] && (await k.toasts()).length === 0, 'C3 renaming: new words, still open, no celebration, the day added and the picture untouched');
    // mark it
    await k.tap('[data-lf="dview"][data-lfi="d1"]'); await page.waitForTimeout(250);
    await k.tap('#shb [data-st="1"]');
    ok(await ev(() => [...document.querySelectorAll('#shb [data-st]')].map(b => b.getAttribute('aria-checked')).join()) === 'false,true', 'C4 choosing «تحقق» moves the radio');
    await k.clearToasts(); await k.tap('#lfs'); await page.waitForTimeout(300);
    dr = await k.dr();
    ok(dr[0].d === T && (await k.toasts()).includes('تحقق حلم') && await ev(() => document.querySelector('.lf-dt').classList.contains('done')) && await k.txt('.lf-dt .lf-dok') === 'تحقق' && await k.attr('.lf-dt', 'aria-label') === 'حلم: بيت أكبر، تحقق' && await k.txt('.lf-dr .lf-ch .mut') === '1 من 3 محققة',
      'C5 marked: today is kept, the toast «تحقق حلم», the tile is marked with the badge «تحقق», its label says so, the count «1 من 3 محققة»', { d: dr[0].d, t: await k.toasts() });
    await k.tap('[data-lf="dview"][data-lfi="d1"]'); await page.waitForTimeout(250);
    ok(/تحقق في/.test(await k.txt('#shb')) && await ev(() => [...document.querySelectorAll('#shb [data-st]')].map(b => b.getAttribute('aria-checked')).join()) === 'false,true', 'C6 opened again: «تحقق في …» and the radio on «تحقق»', await k.txt('#shb'));
    await k.clearToasts(); await page.clock.setFixedTime(new Date('2026-12-30T10:00:00+03:00'));
    await page.fill('#f1', 'بيت أكبر وأجمل'); await k.tap('#lfs'); await page.waitForTimeout(250);
    dr = await k.dr();
    ok(dr[0].d === T && dr[0].n === 'بيت أكبر وأجمل' && (await k.toasts()).length === 0, 'C7 saved again two days later: the first day it came true is kept, and no second celebration', dr[0]);
    await page.clock.setFixedTime(new Date(NOW));
    await k.tap('[data-lf="dview"][data-lfi="d1"]'); await page.waitForTimeout(250);
    await k.tap('#shb [data-st="0"]'); await k.tap('#lfs'); await page.waitForTimeout(250);
    dr = await k.dr();
    ok(dr[0].d === '' && !(await ev(() => document.querySelector('.lf-dt').classList.contains('done'))) && await k.n('.lf-dok') === 0 && await k.txt('.lf-dr .lf-ch .mut') === '0 من 3 محققة', 'C8 taking the mark off opens it again: no badge, the count «0 من 3 محققة»');
    // cancel and delete
    const lf0 = await k.lf();
    await k.tap('[data-lf="dview"][data-lfi="d2"]'); await page.waitForTimeout(250);
    await page.fill('#f1', 'تغيير لن يحفظ'); await k.tap('#shb [data-st="1"]'); await k.tap('#lfc'); await page.waitForTimeout(250);
    ok(!(await k.shOn()) && JSON.stringify(await k.lf()) === JSON.stringify(lf0), 'C9 «إلغاء» after changes writes nothing');
    await k.tap('[data-lf="dview"][data-lfi="d2"]'); await page.waitForTimeout(250);
    ok(await k.txt('#lfd') === 'حذف' && await ev(() => document.getElementById('f1').value) === 'رحلة', 'C10 a sheet opened again starts fresh: «حذف», the saved words');
    await k.tap('#lfd');
    ok(await k.txt('#lfd') === 'تأكيد الحذف' && await k.txt('#lfm') === 'يُحذف الحلم مع صورته ولا يمكن الرجوع عنه.' && JSON.stringify(await k.lf()) === JSON.stringify(lf0) && await k.shOn(), 'C11 the first tap on «حذف» only asks again and says what is lost; nothing is deleted yet');
    await k.tap('#lfd'); await page.waitForTimeout(300);
    dr = await k.dr();
    ok(!(await k.shOn()) && dr.length === 2 && dr.map(d => d.id).join() === 'd1,d3' && await k.n('.lf-dt') === 2, 'C12 the second tap deletes the dream with its picture; the others stay in their order', dr.map(d => d.id));
    ok((await ev(s => JSON.stringify(D).includes(s), SEED[1])) === false && (await ev(s => (window.SPNative.dbGet('sp26v2') || '').includes(s), SEED[1])) === false, 'C13 the deleted picture is gone from the saved data and from the phone\'s database');
    // the pictures are kept between redraws
    await ev(() => { document.querySelectorAll('.lf-dt .lf-im').forEach(i => { i.__m = 1; }); });
    await k.tap('[data-lf="tick"][data-lfi="' + ids.h.az + '"]'); await page.waitForTimeout(250);
    ok(await ev(() => [...document.querySelectorAll('.lf-dt .lf-im')].every(i => i.__m === 1)) && await k.n('.lf-dt .lf-im') === 2, 'C14 ticking a habit redraws the page, and the pictures of the board are the same elements (no decoding again)');
    await ev(() => { document.querySelectorAll('.lf-dt .lf-im').forEach(i => { i.__m = 1; }); });
    await k.tap('[data-lf="dview"][data-lfi="d3"]'); await page.waitForTimeout(250); await page.fill('#f1', 'اسم جديد'); await k.tap('#lfs'); await page.waitForTimeout(250);
    ok(await ev(() => [...document.querySelectorAll('.lf-dt .lf-im')].every(i => i.__m === 1)), 'C15 renaming a dream keeps the pictures too');
    // keyboard
    await page.focus('[data-lf="dview"][data-lfi="d1"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
    ok(await k.shOn() && await ev(() => document.getElementById('f1').value) === 'بيت أكبر وأجمل', 'C16 a tile opens with Enter');
    await k.tap('#lfs'); await page.waitForTimeout(300);
    const foc = await ev(() => ({ a: document.activeElement && document.activeElement.getAttribute('data-lf'), i: document.activeElement && document.activeElement.getAttribute('data-lfi') }));
    ok(foc.a === 'dview' && foc.i === 'd1', 'C17 after the sheet closes the focus is back on the same tile', foc);
    // the last dreams, the empty state
    for (const id of ['d1', 'd3']) { await k.tap('[data-lf="dview"][data-lfi="' + id + '"]'); await page.waitForTimeout(250); await k.tap('#lfd'); await k.tap('#lfd'); await page.waitForTimeout(300); }
    ok(await ev(() => document.activeElement && document.activeElement.getAttribute('data-lf')) === 'dadd', 'C18 after the last dream is deleted the focus goes to the add tile');
    ok((await k.dr()).length === 0 && await k.n('.lf-dt') === 0 && await k.txt('.lf-dm') === 'صورة لكل حلم، وعلامة عند تحقيقه.' && await k.n('.lf-drg.empty') === 1 && await k.n('.lf-dr .lf-ch .mut') === 0, 'C19 with no dream left the empty board comes back: the help line, no count');
    ok(!errs.length, 'C20 no page error, no network request in part C', errs);
    await page.context().close();
  }

  // =====================================================================================================================
  // D. what is kept, backups, wiping, damaged data, markup in names, the voice
  // =====================================================================================================================
  {
    const { page, errs } = await mk({}, true); const k = kit(page), ev = k.ev;
    await k.boot();
    await ev(seed, T);
    await ev(([s]) => { const S = LIFEC.clean(D.lf, '2026-12-28'); for (let i = 0; i < 4; i++) LIFEC.addDream(S, { n: 'حلم ' + (i + 1), img: s[i] }, '2026-12-2' + i); LIFEC.editDream(S, 'd2', { n: 'حلم 2', done: true }, '2026-12-27'); D.lf = S; save(); }, [SEED]);
    await k.show();
    const kept = await k.lf();
    await page.reload(); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
    ok(JSON.stringify(await k.lf()) === JSON.stringify(kept), 'D1 after a reload D.lf is exactly what it was, pictures included');
    await k.show();
    ok(await k.n('.lf-dt') === 4 && (await k.pics()).every(Boolean) && await k.n('.lf-dt.done') === 1 && await k.txt('.lf-dr .lf-ch .mut') === '1 من 4 محققة', 'D2 the board opens again with its four pictures and the one that came true');
    // a backup and its restore
    const ex = await ev(async () => { const r = await exportData(); const j = window.__export && window.__export[1]; const p = SAFE.parseBackup(j); return { r, len: j.length, ok: p.ok, same: p.ok && JSON.stringify(p.state.lf) === JSON.stringify(D.lf), imgs: p.ok && p.state.lf.dr.length }; });
    ok(ex.len > 0 && ex.ok && ex.same && ex.imgs === 4, 'D3 the backup carries the dreams with their pictures, and the backup reader accepts them unchanged', ex);
    const rs = await ev(async () => {
      const j = window.__export[1], o = JSON.parse(j);
      D.lf = undefined; delete D.lf; save(); render();
      const gone = !('lf' in D);
      const p = SAFE.parseBackup(j); applyState(p.state);
      return { gone, back: JSON.stringify(D.lf.dr.map(d => d.id + d.n + d.d + d.img.length)) === JSON.stringify(o.lf.dr.map(d => d.id + d.n + d.d + d.img.length)) };
    });
    await k.show();
    ok(rs.gone && rs.back && await k.n('.lf-dt') === 4 && (await k.pics()).every(Boolean), 'D4 after losing everything, restoring the backup brings the four dreams and their pictures back', rs);
    // ten pictures of the largest size: the backup and the saved value still fit
    const mx = await ev(async () => {
      const S = LIFEC.clean(D.lf, '2026-12-28'); S.dr = [];
      for (let i = 0; i < 10; i++) LIFEC.addDream(S, { n: 'x' + i, img: 'data:image/jpeg;base64,/9j/' + 'QUJD'.repeat(15993 - i) }, '2026-12-28');
      D.lf = S; save();
      const r = await exportData(), j = window.__export[1], p = SAFE.parseBackup(j);
      return { n: S.dr.length, d: JSON.stringify(D).length, ex: j.length, ok: p.ok, len: S.dr[0].img.length, db: (window.SPNative.dbGet('sp26v2') || '').length };
    });
    ok(mx.n === 10 && mx.len === 63999 && mx.ok && mx.ex < 5000000 && mx.d < 1000000 && mx.db === mx.d, 'D5 ten pictures of the biggest size: the saved value (' + mx.d + ' characters) stays under 1,000,000, the backup (' + mx.ex + ') under 5,000,000, and the backup reader accepts it', mx);
    // wiping everything removes the pictures, from the page and from the phone's database
    await makeGoTab(page, 150)('g', '#rs'); await page.waitForSelector('#rs'); await page.click('#rs'); await page.click('#rs'); await page.waitForTimeout(500);
    const wp = await ev(() => ({ lf: 'lf' in D, db: (window.SPNative.dbGet('sp26v2') || '').includes('data:image/jpeg'), stored: Object.keys(JSON.parse(sessionStorage.getItem('__fakedb') || '{}')).filter(x => (JSON.parse(sessionStorage.getItem('__fakedb'))[x] || '').includes('data:image/jpeg')) }));
    ok(!wp.lf && !wp.db && wp.stored.length === 0, 'D6 «مسح كل شي» removes the dreams and their pictures from D and from the database, nothing else keeps a copy', wp);
    await k.show();
    ok(await k.n('.lf-dt') === 0 && await k.n('.lf-drg.empty') === 1, 'D7 the board is empty afterwards');

    // damaged data
    await ev(([s]) => {
      const bad = [{ id: 'd1', n: 'سليم', t: '2026-12-01', d: '', img: s[0] }, { id: 'd2', n: 'عنوان خطير', t: '2026-12-01', d: '', img: 'javascript:alert(1)' }, { id: 'd3', n: 'كبير', t: '2026-12-01', d: '', img: 'data:image/jpeg;base64,/9j/' + 'QUJD'.repeat(16000) },
        { id: 'd1', n: 'مكرر', t: '2026-12-01', d: '', img: s[1] }, { id: 'x4', n: 'رقم خطأ', t: '2026-12-01', d: '', img: s[1] }, null, 'نص', 42, { id: 'd5', n: '<img src=x onerror=__xss=2><b>x</b>"><svg onload=__xss=3>', t: 'bad', d: 'bad', img: s[2] },
        { id: 'd6', n: 7, img: s[3] }, { id: 'd7', n: '"><img src=x onerror=__xss=5>', t: '2026-12-02', d: '', img: s[0] }];
      D.lf = { v: 1, h: [], r: {}, g: [], a: {}, dr: bad }; save();
    }, [SEED]);
    const rawBefore = await ev(() => window.SPNative.dbGet('sp26v2'));
    await page.reload(); await page.waitForSelector('#app .card'); await page.waitForTimeout(500); await k.show();
    const shown = await ev(() => [...document.querySelectorAll('.lf-dt')].map(t => t.getAttribute('data-lfi') + ':' + t.querySelector('.lf-dcap').textContent));
    ok(shown.length === 4 && shown[0] === 'd1:سليم' && shown[1].startsWith('d5:<img src=x onerror=__xss=2>') && shown[2] === 'd6:بدون وصف' && shown[3] === 'd7:"><img src=x onerror=__xss=5>', 'D8 damaged data: only the four good dreams are shown (a bad picture, a too long one, a duplicate, a bad id and things that are not dreams are skipped); a name that is markup is shown as text', shown);
    ok(await ev(() => window.__xss) === undefined && await k.n('.lf-dt img') === 4 && await ev(() => [...document.querySelectorAll('#app img')].every(i => i.classList.contains('lf-im'))) && await k.n('#app [onerror], #app [onload], #app svg[onload]') === 0 && await ev(() => document.querySelector('[data-lfi="d7"]').getAttribute('aria-label')) === 'حلم: "><img src=x onerror=__xss=5>', 'D9 nothing runs and no element is made from a name (also one that tries to leave an attribute): only the four picture elements exist, and the label keeps the name as text', await ev(() => window.__xss));
    ok(await ev(() => window.SPNative.dbGet('sp26v2')) === rawBefore, 'D10 looking at damaged data does not rewrite it');
    await k.tap('[data-lf="dview"][data-lfi="d5"]'); await page.waitForTimeout(250);
    ok(await ev(() => document.getElementById('f1').value) === '<img src=x onerror=__xss=2><b>x</b>"><svg onload=__xss=3>'.slice(0, 40) && await ev(() => window.__xss) === undefined && await k.n('#shb img') === 1, 'D11 the sheet shows the same name back as text (cut at 40 characters), with the one preview picture', await ev(() => document.getElementById('f1').value));
    await k.tap('#lfc'); await page.waitForTimeout(250);
    // there are no habits in this data, so the first real change is a new goal
    await k.tap('[data-lf="gadd"]'); await page.waitForTimeout(250); await page.fill('#f1', 'هدف'); await k.tap('#lfs'); await page.waitForTimeout(300);
    const cleaned = await k.dr();
    ok(cleaned.map(d => d.id).join() === 'd1,d5,d6,d7' && cleaned.every(d => /^\d{4}-\d\d-\d\d$/.test(d.t) && (d.d === '' || /^\d{4}-\d\d-\d\d$/.test(d.d))) && cleaned[1].n.length <= 40, 'D12 the first real change saves only the good dreams, with good dates and short names', cleaned.map(d => [d.id, d.t, d.d, d.n.length]));
    // the voice: what she typed stays as typed
    await ev(() => { LIFEC.editDream(D.lf, 'd1', { n: 'اكتبي يومياتك', done: false }, '2026-12-28'); D.gen = 'm'; save(); render(); }); await page.waitForTimeout(250);
    ok(await k.txt('[data-lf="dview"][data-lfi="d1"] .lf-dcap') === 'اكتبي يومياتك' && await k.attr('[data-lf="dview"][data-lfi="d1"]', 'aria-label') === 'حلم: اكتبي يومياتك', 'D13 with the masculine voice a name she typed (with a feminine command) is shown as she typed it');
    await ev(() => { D.gen = 'f'; save(); render(); }); await page.waitForTimeout(150);
    ok(await k.txt('[data-lf="dview"][data-lfi="d1"] .lf-dcap') === 'اكتبي يومياتك', 'D14 and with the feminine voice');
    ok(!errs.length, 'D15 no page error, no network request in part D', errs);
    await page.context().close();
  }

  // =====================================================================================================================
  // E. sizes, order, source
  // =====================================================================================================================
  {
    const { page, errs } = await mk({}, true); const k = kit(page), ev = k.ev;
    await k.boot();
    await ev(seed, T);
    await ev(([s]) => { const S = LIFEC.clean(D.lf, '2026-12-28'); const long = 'ابتسامةطويلةجداجداجداجداجداجداجداجداجداج'; for (let i = 0; i < 10; i++) LIFEC.addDream(S, { n: i % 2 ? long : 'حلم ' + i, img: s[i % 4] }, '2026-12-28'); LIFEC.editDream(S, 'd3', { n: long, done: true }, '2026-12-28'); D.lf = S; save(); }, [SEED]);
    await k.show();
    for (const [w, h] of [[320, 640], [360, 740], [390, 844], [430, 932]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(250);
      const m = await ev(() => {
        const over = document.documentElement.scrollWidth > innerWidth + 1;
        const tiles = [...document.querySelectorAll('.lf-dt')], rects = tiles.map(t => t.getBoundingClientRect());
        const cards = [...document.querySelectorAll('.lf .card')].filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.className);
        const caps = tiles.filter(t => t.scrollWidth > t.clientWidth + 1).length;
        const small = rects.filter(r => r.width < 44 || r.height < 44).length;
        const ratio = tiles.map(t => { const b = t.querySelector('.lf-dimg').getBoundingClientRect(); return b.width / b.height; });
        const im = tiles.map(t => { const a = t.querySelector('.lf-dimg').getBoundingClientRect(), b = t.querySelector('.lf-im').getBoundingClientRect(); return Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1; });
        return { over, cards, caps, small, ratioOk: ratio.every(r => Math.abs(r - 4 / 3) < 0.03), imFill: im.every(Boolean), cols: new Set(rects.map(r => Math.round(r.left))).size, firstRight: rects[0].right, secondRight: rects[1].right, sameRow: Math.abs(rects[0].top - rects[1].top) < 2 };
      });
      ok(!m.over && m.cards.length === 0 && m.caps === 0 && m.small === 0 && m.ratioOk && m.imFill && m.cols === 2 && m.sameRow && m.firstRight > m.secondRight, 'E1 ' + w + ' px wide: nothing overflows (a 40-letter name without spaces too), two columns, pictures 4:3 and filling their frame, the first dream on the right (right-to-left)', m);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    // the add tile and the sheet on a narrow phone
    await ev(() => { const S = LIFEC.clean(D.lf, '2026-12-28'); S.dr.pop(); D.lf = S; save(); render(); }); await page.waitForTimeout(200);
    const addBox = await ev(() => { const r = document.querySelector('[data-lf="dadd"]').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
    ok(addBox[0] >= 44 && addBox[1] >= 44, 'E2 the add tile is big enough to touch', addBox);
    await page.setViewportSize({ width: 320, height: 640 }); await page.waitForTimeout(200);
    await k.tap('[data-lf="dview"][data-lfi="d1"]'); await page.waitForTimeout(300);
    const sb = await ev(() => { const s = document.getElementById('sh').getBoundingClientRect(), v = document.querySelector('#shb .lf-dview img').getBoundingClientRect(), bt = [...document.querySelectorAll('#shb .rw .bt')].map(b => b.getBoundingClientRect()), ch = [...document.querySelectorAll('#shb .lf-chips button')].map(b => b.getBoundingClientRect());
      return { fits: v.right <= s.right + 1 && v.left >= s.left - 1, over: document.documentElement.scrollWidth > innerWidth + 1, bt: bt.every(r => r.height >= 44 && r.width >= 44), ch: ch.every(r => r.height >= 44), vh: Math.round(v.height), vw: Math.round(v.width) }; });
    ok(sb.fits && !sb.over && sb.bt && sb.ch && sb.vh <= 0.52 * 640 + 2, 'E3 the dream sheet on a 320 px phone: the picture inside the sheet and not taller than half the screen, buttons and radios big enough', sb);
    await k.tap('#lfc'); await page.waitForTimeout(250);
    await page.setViewportSize({ width: 390, height: 844 });
    // reduced motion and the app's own switch
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(100);
    const rm = await ev(() => { const t = document.querySelector('.lf-dt'), n = document.querySelector('.lf-dnew'); return { a: getComputedStyle(t).animationName, tt: getComputedStyle(t).transitionDuration, a2: getComputedStyle(n).animationName, t2: getComputedStyle(n).transitionDuration }; });
    ok(rm.a === 'none' && /^0s/.test(rm.tt) && rm.a2 === 'none' && /^0s/.test(rm.t2), 'E4 with «reduce motion» the tiles do not animate or ease', rm);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // the source
    const www = path.join(__dirname, '..', 'work', 'assets', 'www');
    const js = fs.readFileSync(path.join(www, 'life.js'), 'utf8'), pj = fs.readFileSync(path.join(www, 'life-pic.js'), 'utf8');
    ok(!/\bsrc=["'\\]/.test(js) && !/innerHTML\s*[+]?=[^;]*\.img\b/.test(js) && !/\.img\s*\+/.test(js) && /\.src = d\.img/.test(js) && /\.src = data/.test(js), 'E5 life.js never writes a picture into HTML text: it only sets the src property of an element it made');
    ok(!/=>|`|\bconst\b|\blet\b|\bclass\b|\.includes\(|\.startsWith\(|\.padStart\(|Math\.trunc|Object\.assign|\.\.\./.test(pj.replace(/\/\*[\s\S]*?\*\//g, '').replace(/'[^'\n]*'/g, "''")), 'E6 life-pic.js is plain ES5');
    ok(!/\beval\s*\(|new Function|XMLHttpRequest|\bfetch\s*\(|WebSocket|sendBeacon|localStorage|sessionStorage|document\.cookie|indexedDB/.test(pj), 'E7 life-pic.js uses no eval, no network and keeps nothing');
    ok(!errs.length, 'E8 no page error, no network request in part E', errs);
    await page.context().close();
  }

  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  await br.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
