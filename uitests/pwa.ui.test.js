// The iPhone / web edition (build/pwa/site): the gate in Safari, the Home Screen app, offline, updates, backup, and the texts that were Android-only.
// WebKit is not installed here: Chromium plays the part (iPhone user agent, navigator.standalone). What this cannot show is iOS itself:
// the share sheet, the status bar and the keyboard have to be looked at on a real iPhone once.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = '/home/claude/fayyad-app/work';
const SITE = ROOT + '/build/pwa/site';
// the version under test is the one in the manifest, so this file does not go stale at the next release
const VERSION = (fs.readFileSync(ROOT + '/AndroidManifest.xml', 'utf8').match(/android:versionName="([^"]+)"/) || [])[1];
if (!VERSION) throw new Error('no versionName in AndroidManifest.xml');
const CACHE_PREFIX = 'fayyad-pwa-' + VERSION.replace(/\./g, '\\.') + '-';
const SHOTS = path.join(__dirname, 'shots');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
const FEM_WORDS = /اضغطي|اختاري|تقدرين|افتحي|ابدئي|أضيفي|احفظي|حطي|اكتبي|تأكدي|تبين|انسخي|الصقي|تلصقين/;
const ANDROIDY = /أندرويد|الأندرويد|Android|(تشتغل|يشتغل|يعمل|تعمل) داخل|تطبيق الجوال|داخل تطبيق|Play Protect|APK|البطارية/;
const PERSONAL = /بابا|قدرية|الياسمين|الزهراني|Tappy|tappy|Pembe|aziz|abod|7650|23600|عاملة المنزل|كروشية|ميلاد نوف|هدية امل/;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

let swOverride = null;
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(SITE, p);
  if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('not found'); return; }
  const h = { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' };
  if (/\/(sw\.js|index\.html)$/.test(p)) h['cache-control'] = 'no-cache';
  r.writeHead(200, h);
  r.end(p === '/sw.js' && swOverride ? swOverride : fs.readFileSync(f));
});
const png = f => { const b = fs.readFileSync(f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), type: b[25] }; };

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const ORIGIN = 'http://127.0.0.1:' + server.address().port;
  const br = await chromium.launch();
  const errs = [];

  // ---------- 0. the files ----------
  const man = JSON.parse(fs.readFileSync(SITE + '/manifest.webmanifest', 'utf8'));
  ok(man.name === 'فيّاض' && man.short_name === 'فيّاض' && man.display === 'standalone' && man.start_url === './' && man.scope === './' && man.lang === 'ar' && man.dir === 'rtl', 'manifest: name, standalone, relative start_url and scope, Arabic RTL', man);
  ok(man.icons.length === 3 && man.icons.every(i => fs.existsSync(SITE + '/' + i.src) && png(SITE + '/' + i.src).w === +i.sizes.split('x')[0] && png(SITE + '/' + i.src).h === +i.sizes.split('x')[1]), 'manifest: three icons, each file exists at the size it declares');
  ok(man.icons.some(i => i.purpose === 'maskable') && man.icons.some(i => i.purpose === 'any' && i.sizes === '512x512') && man.icons.some(i => i.sizes === '192x192'), 'manifest: 192 and 512 "any" and a maskable one');
  { const a = png(SITE + '/apple-touch-icon.png'); ok(a.w === 180 && a.h === 180 && a.type === 2, 'apple-touch-icon is 180x180 and has no transparency (iOS would turn it black)', a); }
  const html = fs.readFileSync(SITE + '/index.html', 'utf8');
  ok(/<link rel="manifest" href="manifest.webmanifest">/.test(html) && /<link rel="apple-touch-icon" href="apple-touch-icon.png">/.test(html) && /apple-mobile-web-app-capable" content="yes"/.test(html) && /viewport-fit=cover/.test(html) && /name="format-detection" content="telephone=no"/.test(html) && /name="robots" content="noindex/.test(html), 'index.html: manifest, apple-touch-icon, standalone meta, viewport-fit=cover, no phone-number links, noindex');
  { const a = html.indexOf('src="onboard.js"'), b = html.indexOf('src="web.js"'), c = html.indexOf('src="icons.js"'); ok(a > 0 && b > a && c > b, 'web.js loads right after onboard.js and before the page\'s own scripts', [a, b, c]); }
  ok(!/(src|href)="https?:/i.test(html) && !/url\(\s*['"]?https?:/i.test(fs.readFileSync(SITE + '/web.css', 'utf8') + fs.readFileSync(SITE + '/fonts.css', 'utf8')), 'nothing is loaded from another site (fonts and icons are in the folder)');
  const sw = fs.readFileSync(SITE + '/sw.js', 'utf8');
  const listed = JSON.parse(sw.match(/var FILES = (\[[\s\S]*?\]);/)[1]);
  const onDisk = []; (function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(e => e.isDirectory() ? walk(path.join(d, e.name)) : onDisk.push(path.relative(SITE, path.join(d, e.name)).split(path.sep).join('/'))); })(SITE);
  const want = onDisk.filter(f => !['sw.js', '.nojekyll', '_headers'].includes(f)).sort();
  ok(listed[0] === './' && JSON.stringify(listed.slice(1)) === JSON.stringify(want.map(f => './' + f)), 'sw.js lists "./" and every file of the site, and nothing else (' + want.length + ' files)', { missing: want.filter(f => !listed.includes('./' + f)), extra: listed.slice(1).filter(f => !want.includes(f.slice(2))) });
  ok(new RegExp("^var CACHE = '" + CACHE_PREFIX + "[0-9a-f]{10}';$", 'm').test(sw), 'sw.js: the cache name is the version plus a hash of the files');
  try { cp.execFileSync('python3', ['-I', ROOT + '/tools/share_check.py', SITE], { stdio: 'pipe' }); ok(true, 'share_check.py finds nothing personal in the iPhone edition'); }
  catch (e) { ok(false, 'share_check.py found something personal', String(e.stdout)); }
  ok(!/SPNative\./.test(fs.readFileSync(SITE + '/web.js', 'utf8')), 'web.js does not depend on the Android bridge');

  const make = async o => {
    const ctx = await br.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: !!o.ua && o.ua !== IPAD, hasTouch: !!o.ua, userAgent: o.ua,
      locale: 'ar-SA', timezoneId: 'Asia/Riyadh', colorScheme: o.dark ? 'dark' : 'light', serviceWorkers: o.sw ? 'allow' : 'block'
    });
    if (o.standalone) await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
    if (o.ua === IPAD) await ctx.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
    await ctx.addInitScript(require('./nofold.js'));
    // 1.19.0: where the page is not behind the Home Screen gate, the opening film (the setting «شاشة الافتتاح») is switched off so that it does not cover the page under test.
    // Behind the gate the film never starts and nothing is written to storage (the checks below count the keys).
    if (!o.ua || o.standalone) await ctx.addInitScript(() => { try { localStorage.setItem('sp26spl', 'o'); } catch (e) { /* no storage here */ } });
    return ctx;
  };
  const watch = (page, tag) => {
    page.on('pageerror', e => errs.push(tag + ' pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(tag + ' console: ' + m.text()); });
    page.on('dialog', d => { errs.push(tag + ' dialog: ' + d.message()); d.dismiss(); });
    page.on('request', r => { if (!r.url().startsWith(ORIGIN + '/') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) errs.push(tag + ' network: ' + r.url()); });
    return page;
  };
  const text = page => page.evaluate(() => document.body.innerText);
  const wait = (page, ms) => page.waitForTimeout(ms);
  const shot = async (page, n) => { await wait(page, 700); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };

  // ---------- 1. Safari without the Home Screen icon: the gate ----------
  let ctx = await make({ ua: IPHONE });
  let page = watch(await ctx.newPage(), 'gate');
  await page.goto(ORIGIN + '/index.html'); await page.waitForSelector('#wgate'); await wait(page, 900);
  const g = await page.evaluate(() => {
    const el = document.getElementById('wgate'), r = el.getBoundingClientRect(), t = el.innerText;
    const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest('#wgate')); };
    return {
      role: el.getAttribute('role'), modal: el.getAttribute('aria-modal'), parent: el.parentNode === document.documentElement, h: document.getElementById('wgt').textContent.trim(),
      focus: document.activeElement && document.activeElement.id, inert: document.body.inert === true, hidden: document.body.getAttribute('aria-hidden'),
      rect: [Math.round(r.width), Math.round(r.height)], hits: [hit(195, 422), hit(5, 5), hit(385, 835), hit(195, 700)], t,
      onb: !!document.getElementById('onb'), ls: localStorage.length, overflow: document.documentElement.scrollWidth > innerWidth,
      neutral: typeof GEN !== 'undefined' && GEN.text(t) === t, cls: document.documentElement.className, imgs: [...el.querySelectorAll('img')].map(i => i.naturalWidth),
      steps: [...el.querySelectorAll('li')].length, ph: (window.WEB || {}).gated
    };
  });
  ok(g.role === 'dialog' && g.modal === 'true' && g.h === 'فيّاض على الآيفون' && g.parent && g.ph === true, 'iPhone Safari (not added): the app is covered by a dialog about adding it to the Home Screen', g);
  ok(g.focus === 'wgt' && g.inert && g.hidden === 'true', 'focus goes to its heading and the app behind it is inert and hidden from VoiceOver');
  ok(g.rect[0] === 390 && g.rect[1] === 844 && g.hits.every(Boolean), 'it covers the whole screen: a tap anywhere lands on it', g.hits);
  ok(g.steps === 3 && /زر المشاركة/.test(g.t) && /إضافة إلى الشاشة الرئيسية/.test(g.t) && /واتساب/.test(g.t) && /Safari/.test(g.t), 'three steps, and the note about WhatsApp opening links inside itself', g.t);
  ok(!FEM_WORDS.test(g.t) && g.neutral, 'the gate has no gendered word (it is shown before the person chooses how the app talks to them)');
  ok(!g.onb && g.ls === 0, 'nothing started behind it: no welcome and nothing written to Safari\'s storage', { onb: g.onb, ls: g.ls });
  ok(!g.overflow && g.imgs.every(n => n > 0), 'no sideways scroll, and its icons loaded', g.imgs);
  await page.mouse.click(195, 300); await page.mouse.click(60, 60); await wait(page, 300);
  ok(await page.evaluate(() => localStorage.length === 0 && !document.getElementById('sh').classList.contains('on')), 'taps on it do not reach the app');
  await shot(page, 'pwa-01-gate');
  { const p2 = watch(await ctx.newPage(), 'gate-bypass'); await p2.goto(ORIGIN + '/index.html#nogate'); await p2.waitForSelector('#onb');
    ok(await p2.evaluate(() => !document.getElementById('wgate') && !!document.getElementById('onb') && WEB.gated === false), '#nogate opens the app inside Safari (for testing only)'); await p2.close(); }
  await ctx.close();
  ctx = await make({ ua: IPHONE, dark: true }); page = watch(await ctx.newPage(), 'gate-dark');
  await page.goto(ORIGIN + '/index.html'); await page.waitForSelector('#wgate'); await shot(page, 'pwa-02-gate-dark'); await ctx.close();
  ctx = await make({ ua: IPAD }); page = watch(await ctx.newPage(), 'gate-ipad');
  await page.goto(ORIGIN + '/index.html'); await wait(page, 500);
  ok(await page.evaluate(() => !!document.getElementById('wgate')), 'iPad (Safari asks for a desktop site) gets the gate too'); await ctx.close();
  ctx = await make({ ua: undefined }); page = watch(await ctx.newPage(), 'desktop');
  await page.goto(ORIGIN + '/index.html'); await page.waitForSelector('#onb');
  ok(await page.evaluate(() => !document.getElementById('wgate') && WEB.ios === false), 'a computer or an Android browser gets no gate: the welcome opens');
  await page.evaluate(() => go('g-data')); await wait(page, 500);
  { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.evaluate(() => document.getElementById('ce').click())]);
    ok(!!dl && /^budget-backup-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), 'a computer or an Android browser still downloads the backup file (only the iPhone Home Screen app never does)', dl && dl.suggestedFilename()); }
  await ctx.close();

  // ---------- 2. the Home Screen app ----------
  ctx = await make({ ua: IPHONE, standalone: true, sw: true }); page = watch(await ctx.newPage(), 'app');
  await page.goto(ORIGIN + '/index.html'); await page.waitForSelector('#onb'); await wait(page, 500);
  ok(await page.evaluate(() => !document.getElementById('wgate') && document.documentElement.classList.contains('w-standalone') && document.documentElement.classList.contains('w-ios') && WEB.standalone === true && WEB.gated === false), 'added to the Home Screen: no gate, the welcome opens, and the page knows it is standalone');
  await page.click('[data-gnd="f"]'); await page.waitForSelector('#onb-s');
  await page.fill('#onb-s', '9,000'); await page.fill('#onb-d', '27'); await page.click('#onb-go'); await page.waitForSelector('#onb', { state: 'detached' });
  const toast1 = await page.evaluate(() => ({ t: document.getElementById('wtoast').textContent, on: document.getElementById('wtoast').classList.contains('on'), role: document.getElementById('wtoast').getAttribute('role') }));
  ok(toast1.t === 'تم حفظ راتبك.' && toast1.on && toast1.role === 'status', 'the message after the welcome is shown inside the page (the Android app shows it natively)', toast1);
  const st1 = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('sp26v2')); return { onb: d.onb, gen: d.gen, pay: d.pay, sal: d.fxs && d.fxs[0] && d.fxs[0].a }; });
  ok(st1.onb === 1 && st1.gen === 'f' && st1.pay === 27 && st1.sal === 9000, 'the salary and its day are saved on the phone (localStorage)', st1);
  await shot(page, 'pwa-03-home');

  // using it from nothing, with no bridge at all
  await page.evaluate(() => go('m', M)); await wait(page, 300);
  await page.click('#fab', { force: true }); await page.waitForSelector('#f1'); await wait(page, 150);
  await page.fill('#f1', 'مصروف تجربة'); await page.fill('#f2', '120'); await page.selectOption('#f4', '0'); await page.click('#fs'); await wait(page, 300);
  ok(await page.evaluate(() => document.getElementById('app').innerText.includes('مصروف تجربة') && D.yrs[D.cur].m[M].x.length === 1), 'a one-off expense can be added (no bridge at all)');
  await page.evaluate(() => go('f', M)); await wait(page, 400);
  await page.click('[data-fx-new]'); await page.waitForSelector('#fxs'); await wait(page, 150);
  await page.fill('#f1', 'إيجار'); await page.fill('#fxa', '2500'); await page.click('#fxs'); await wait(page, 350);
  await page.evaluate(() => go('m', M)); await wait(page, 400);
  await page.click('.it:has-text("إيجار") .ck'); await wait(page, 350);
  const left = await page.evaluate(() => { const t = tot(M); return { rem: t.rem, paid: t.paid, saved: JSON.parse(localStorage.getItem('sp26v2')).yrs[D.cur].items.some(i => i.n === 'إيجار') }; });
  ok(left.paid === 2500 && left.rem > 0 && left.rem < 9000 && left.saved, 'a fixed item can be added and paid, the numbers move, and it is saved on the phone', left);

  // every page: the texts that were "inside the Android app" now say what is true
  const views = {};
  for (const v of ['m', 'f', 'p', 'o', 'e', 's', 'g', 'k']) {
    await page.evaluate(x => go(x, M), v); await wait(page, 700);
    views[v] = await page.evaluate(() => ({ t: document.body.innerText, over: document.documentElement.scrollWidth > innerWidth }));
    if (v === 'e') await shot(page, 'pwa-05-events');
    if (v === 'g') await shot(page, 'pwa-04-settings');
    if (v === 'k') await shot(page, 'pwa-06-gold');
  }
  // Settings is a short list and each row opens its own page: "settings" below means the list and every page the iPhone edition offers
  const gIds = await page.evaluate(() => MORE.SEC.filter(s => MORE.valid(s.id)).map(s => s.id));
  for (const id of gIds) {
    await page.evaluate(i => go('g-' + i), id); await wait(page, 500);
    const pv = await page.evaluate(() => ({ t: document.body.innerText, over: document.documentElement.scrollWidth > innerWidth }));
    views.g = { t: views.g.t + '\n' + pv.t, over: views.g.over || pv.over };
    if (id === 'sms') await shot(page, 'pwa-04b-settings-messages');
  }
  console.log('info settings pages in the iPhone edition:', JSON.stringify(gIds));
  const all = Object.values(views).map(x => x.t).join('\n');
  ok(!ANDROIDY.test(all), 'no page mentions Android, the Android app, APK, Play Protect or the battery setting', all.match(ANDROIDY));
  ok(!/NaN|undefined|\[object|null/.test(all) && !PERSONAL.test(all), 'no NaN or undefined on any page, and none of her names or figures');
  ok(Object.values(views).every(x => !x.over), 'no page scrolls sideways at 390 px', Object.entries(views).filter(([, x]) => x.over).map(([k]) => k));
  const navI = await page.evaluate(() => { const bs = [...document.querySelectorAll('nav button')], vis = bs.filter(b => getComputedStyle(b).display !== 'none'), n = document.querySelector('nav').getBoundingClientRect(), r = vis.map(b => b.getBoundingClientRect()); return { total: bs.length, vis: vis.map(b => b.dataset.v).join(''), noOverlap: r.every((x, i) => !i || x.right <= r[i - 1].left + 1), inside: r.every(x => x.left >= n.left - 1 && x.right <= n.right + 1), minH: Math.min(...r.map(x => Math.round(x.height))), minW: Math.min(...r.map(x => Math.round(x.width))) }; });
  ok(navI.vis === 'mfosg' && navI.noOverlap && navI.inside && navI.minH >= 44 && navI.minW >= 44, 'the bottom bar has five tabs, none overlapping, each 44 px or larger', navI);
  // the occasions screen is about reminders, which an iPhone Home Screen app cannot fire: the plan page offers no switch to it (since 1.24.0 the switch is there for «لوحتي» and holds two sides)
  await page.evaluate(() => go('o')); await wait(page, 400);
  ok(await page.evaluate(() => !document.querySelector('[data-go="e"]') && [...document.querySelectorAll('.seg button')].map(b => b.textContent.trim()).join('|') === 'الأهداف|لوحتي'), 'the plan page has no switch to the occasions screen in the iPhone edition (reminders cannot fire there); its switch holds the goals and «لوحتي» (v1.24.0)');
  await page.evaluate(() => go('f')); await wait(page, 400);
  ok(await page.evaluate(() => !!document.querySelector('.seg') && document.querySelectorAll('.seg button').length === 2), 'the commitments page keeps its two-way switch (fixed items and instalments)');
  ok(!/تنبيهات المناسبات|وقت وصول التنبيه|اختبري التنبيه|تجربة التنبيه|فعّلي الإشعارات|تفعيل الإشعارات/.test(views.g.t), 'settings: no reminders block (hour picker, test button) that cannot work');
  ok(await page.evaluate(() => window.MORE && MORE.valid('ev') === false && MORE.valid('mk') === false && MORE.valid('pay') === true && MORE.valid('sms') === true), 'settings: the iPhone edition offers no page for reminders or gold (a link to one opens the list) and keeps the others, the bank-message page included (a message can be pasted)');
  console.log('info "مناسب" mentions:', JSON.stringify(Object.entries(views).filter(([k]) => k !== 'e').map(([k, x]) => [k, (x.t.match(/[^\n]*مناسب[^\n]*/g) || []).slice(0, 3)]).filter(([, a]) => a.length)));
  ok(/الأسعار المباشرة ما تتوفر في نسخة الآيفون/.test(views.k.t), 'gold page: live prices are not there, and says so', views.k.t.slice(0, 200));
  ok(/رسائل البنك/.test(views.g.t) && /قراءة الرسائل تلقائياً ما تتوفر في الآيفون/.test(views.g.t) && /تلصقين رسالة البنك بنفسك/.test(views.g.t) && !/يقرا التطبيق رسائل المرسلين/.test(views.g.t), 'settings: the bank-message box says that the message is pasted, not read');
  ok(await page.evaluate(() => { const b = document.getElementById('mk'); return !b || getComputedStyle(b).display === 'none'; }), 'the gold button in the header (it leads to a page that needs the Android app) is not shown');
  const aiView = Object.keys(views).filter(k => /المساعد ما يتوفر في نسخة الآيفون/.test(views[k].t));
  const aiAny = Object.keys(views).filter(k => /مساعد فيّاض/.test(views[k].t));
  console.log('info assistant card on views:', JSON.stringify(aiAny), 'with the iPhone text on:', JSON.stringify(aiView));
  ok(aiAny.length === 0 || aiView.length === aiAny.length, 'the assistant card, wherever it shows, says it is not in the iPhone edition');

  // messages: through GEN like the Android app does
  await page.evaluate(() => { D.gen = 'm'; GEN.apply && GEN.apply(); WEB.toast('اضغطي هنا وتقدرين'); });
  await wait(page, 200);
  ok(await page.evaluate(() => document.getElementById('wtoast').textContent) === 'اضغط هنا وتقدر', 'a message follows the chosen way of speaking (masculine here)');
  await page.evaluate(() => { D.gen = 'f'; });

  // the page is told when it comes back to the front
  await page.evaluate(() => { window.__n = 0; window.__resumed = function () { window.__n++; }; Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  ok(await page.evaluate(() => window.__n) === 1, 'coming back to the app calls __resumed once (the Android app does that natively)');

  // backup out
  await page.evaluate(() => go('g-data')); await wait(page, 600);
  await page.evaluate(() => { window.__shared = null; navigator.canShare = d => !!(d && d.files && d.files.length); navigator.share = d => { window.__shared = d; return Promise.resolve(); }; });
  await page.click('#ce'); await wait(page, 400);
  const bk = await page.evaluate(async () => ({ st: document.getElementById('cst').textContent, name: window.__shared && window.__shared.files[0].name, type: window.__shared && window.__shared.files[0].type, body: window.__shared && await window.__shared.files[0].text() }));
  ok(bk.st === 'تم تجهيز النسخة الاحتياطية' && /^budget-backup-\d{4}-\d{2}-\d{2}\.json$/.test(bk.name) && bk.type === 'application/json', 'backup: the iOS share sheet gets the .json file', { st: bk.st, name: bk.name, type: bk.type });
  const bkj = JSON.parse(bk.body);
  ok(bkj.yrs && bkj.cur && bkj.onb === 1 && bkj.fxs[0].a === 9000, 'the file is the whole database (years, salary, welcome finished)');
  await page.evaluate(() => { navigator.share = () => Promise.reject(new DOMException('cancelled', 'AbortError')); });
  await page.click('#ce'); await wait(page, 300);
  ok(await page.evaluate(() => document.getElementById('cst').textContent) === '', 'backup: closing the share sheet is not an error (no message)');
  // in the Home Screen app a download link would open the file inside the app with no way back: a failed share is reported, never downloaded
  await page.evaluate(() => { navigator.share = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  { let dl = null; const h = d => { dl = d; }; page.on('download', h);
    await page.click('#ce'); await wait(page, 1200); page.off('download', h);
    const st = await page.evaluate(() => document.getElementById('cst').textContent);
    ok(!dl && /ما انفتحت المشاركة/.test(st) && !FEM_WORDS.test(st), 'backup: if the share sheet fails, a message says so and nothing is downloaded (the app would be stuck)', { dl: dl && dl.suggestedFilename(), st }); }
  await page.evaluate(() => { navigator.share = undefined; navigator.canShare = undefined; });
  { let dl = null; const h = d => { dl = d; }; page.on('download', h);
    await page.click('#ce'); await wait(page, 1200); page.off('download', h);
    const st = await page.evaluate(() => document.getElementById('cst').textContent);
    ok(!dl && /iOS 16\.4/.test(st) && !FEM_WORDS.test(st), 'backup: an iPhone without a share sheet for files gets the iOS version it needs, not a download', { dl: dl && dl.suggestedFilename(), st }); }
  // a second tap while the share sheet is still opening must not report an error or open a second sheet
  await page.evaluate(() => { window.__calls = 0; window.__res = null; navigator.canShare = d => !!(d && d.files && d.files.length); navigator.share = () => { window.__calls++; return new Promise(r => { window.__res = r; }); }; });
  await page.evaluate(() => { const b = document.getElementById('ce'); b.click(); b.click(); });
  await wait(page, 300);
  ok(await page.evaluate(() => window.__calls) === 1, 'backup: two quick taps open the share sheet once');
  await page.evaluate(() => window.__res());
  await wait(page, 300);
  ok(await page.evaluate(() => document.getElementById('cst').textContent) === 'تم تجهيز النسخة الاحتياطية', 'backup: and the message after the first one is the success message, not an error');
  await page.evaluate(() => { navigator.share = () => { throw new TypeError('x'); }; });
  await page.click('#ce'); await wait(page, 300);
  ok(/ما انفتحت المشاركة/.test(await page.evaluate(() => document.getElementById('cst').textContent)), 'backup: a share that throws instead of rejecting is handled the same way');
  await page.evaluate(() => { navigator.share = d => { window.__shared = d; return Promise.resolve(); }; });
  await page.click('#ce'); await wait(page, 300);
  ok(await page.evaluate(() => document.getElementById('cst').textContent) === 'تم تجهيز النسخة الاحتياطية', 'backup: and after that failure the next tap works again (the lock is released)');

  // backup in: a backup of the owner's own build has no "welcome finished" mark and must not bring the welcome back
  const owner = JSON.parse(JSON.stringify(bkj)); delete owner.onb; delete owner.gen; owner.fxs = [{ f: owner.fxs[0].f, a: 5555 }];
  { const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.click('#cim')]);
    await fc.setFiles({ name: 'owner.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(owner)) });
    await page.waitForSelector('#cok', { timeout: 5000 });
    ok(/النسخة جاهزة/.test(await page.evaluate(() => document.getElementById('cst').textContent)), 'restore: the file picker opens from the page and the backup is read');
    await page.click('#cok'); await wait(page, 500); }
  const imp = await page.evaluate(() => ({ a: D.fxs[0].a, onb: D.onb, saved: JSON.parse(localStorage.getItem('sp26v2')).fxs[0].a }));
  ok(imp.a === 5555 && imp.onb === 1 && imp.saved === 5555, 'restore: the data is replaced and saved, and marked as welcomed', imp);
  { const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.click('#cim')]);
    await fc.setFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') }); await wait(page, 500);
    ok(/ما هو نسخة صالحة/.test(await page.evaluate(() => document.getElementById('cst').textContent)), 'restore: a file that is not a backup is refused with a message'); }
  await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await wait(page, 700);
  ok(await page.evaluate(() => !document.getElementById('onb') && D.fxs[0].a === 5555), 'after a restart the restored data is there and the welcome does not come back over it');

  // ---------- 3. offline ----------
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await wait(page, 500);
  const swst = await page.evaluate(async () => ({ ctl: !!navigator.serviceWorker.controller, keys: await caches.keys(), n: (await (await caches.open((await caches.keys())[0])).keys()).length }));
  ok(swst.ctl && swst.keys.length === 1 && new RegExp('^' + CACHE_PREFIX + '[0-9a-f]{10}$').test(swst.keys[0]) && swst.n === listed.length, 'the service worker controls the page and has cached all ' + listed.length + ' files', swst);
  const off = []; page.on('requestfailed', r => off.push(r.url()));
  await ctx.setOffline(true);
  await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await wait(page, 800);
  const o1 = await page.evaluate(() => ({ fx: D.fxs[0].a, online: navigator.onLine, font: document.fonts.check('16px "IBM Plex Sans Arabic"'), cards: document.querySelectorAll('#app .card').length, ctl: !!navigator.serviceWorker.controller }));
  ok(o1.online === false && o1.fx === 5555 && o1.cards > 0 && o1.ctl, 'OFFLINE: the app opens from the phone with its data', o1);
  ok(o1.font && off.filter(u => !/sw\.js/.test(u)).length === 0, 'OFFLINE: the fonts load too and no request fails', off);
  { const p2 = watch(await ctx.newPage(), 'offline2'); await p2.goto(ORIGIN + '/index.html?from=homescreen'); await p2.waitForSelector('#app .card');
    const a = await p2.evaluate(() => D.fxs[0].a); await p2.goto(ORIGIN + '/'); await p2.waitForSelector('#app .card');
    ok(a === 5555 && await p2.evaluate(() => D.fxs[0].a) === 5555, 'OFFLINE: the folder address and an address with a query open it as well'); await p2.close(); }
  await ctx.setOffline(false);

  // ---------- 4. an update: a new version waits, and takes over at the next launch ----------
  await page.evaluate(async () => { const c = await caches.open('wafra-pwa-0.0.1-stale'); await c.put('./old', new Response('old')); const c2 = await caches.open('fayyad-pwa-0.0.1-stale'); await c2.put('./old', new Response('old')); });   // one cache of the old name (1.9.0 and before) and one of the new name: both must be cleaned
  swOverride = sw.replace(/var CACHE = '[^']+';/, "var CACHE = 'fayyad-pwa-9.9.9-new';");
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  let waiting = false; for (let i = 0; i < 40 && !waiting; i++) { await wait(page, 250); waiting = await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting); }
  const keys2 = await page.evaluate(() => caches.keys());
  ok(waiting && keys2.includes('fayyad-pwa-9.9.9-new') && keys2.length === 4, 'update: the new version installs in the background and waits; nothing is deleted yet', keys2);
  ok(/فيه تحديث جديد/.test(await page.evaluate(() => document.getElementById('wtoast').textContent)), 'update: the page says that a new version is ready');
  ok(await page.evaluate(() => document.getElementById('app').innerText.length > 50), 'update: the open app is not interrupted');
  await page.close();
  page = watch(await ctx.newPage(), 'app-after-update'); await wait(page, 1200);
  await page.goto(ORIGIN + '/index.html'); await page.waitForSelector('#app .card');
  let keys3 = []; for (let i = 0; i < 40; i++) { keys3 = await page.evaluate(() => caches.keys()); if (keys3.length === 1 && keys3[0] === 'fayyad-pwa-9.9.9-new') break; await wait(page, 250); }
  ok(keys3.length === 1 && keys3[0] === 'fayyad-pwa-9.9.9-new', 'update: after the app was closed and opened again the new version is active and every older cache is gone', keys3);
  ok(await page.evaluate(() => D.fxs[0].a) === 5555, 'update: her data is untouched by the update');
  swOverride = null; await ctx.close();

  // ---------- 5. the manifest the way Chromium reads it ----------
  ctx = await make({ ua: undefined, sw: true }); page = watch(await ctx.newPage(), 'manifest');
  await page.goto(ORIGIN + '/index.html'); await wait(page, 1500);
  const cdp = await ctx.newCDPSession(page);
  const am = await cdp.send('Page.getAppManifest');
  ok(/manifest\.webmanifest$/.test(am.url) && (am.errors || []).length === 0 && JSON.parse(am.data).name === 'فيّاض', 'Chromium reads the manifest with no errors', am.errors);
  let inst = null; try { inst = await cdp.send('Page.getInstallabilityErrors'); } catch (e) { inst = { error: String(e) }; }
  console.log('info installability:', JSON.stringify(inst));
  ok(!inst || !inst.installabilityErrors || inst.installabilityErrors.length === 0, 'Chromium finds nothing that stops the app from being installed', inst);
  await ctx.close();

  // ---------- 6. nothing else went wrong ----------
  ok(errs.length === 0, 'no page error, console error, dialog or request outside the folder in any run', errs.slice(0, 10));
  await br.close(); server.close();
  console.log('\n' + (fails ? fails + ' FAILED, ' : 'ALL PASSED, ') + passes + ' ok');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(2); });
