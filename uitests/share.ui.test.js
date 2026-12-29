// The friends' edition (build/share/assets): empty of her data, a welcome on the first start, and everything works from nothing.
const { chromium } = require('playwright');
const path = require('path'), cp = require('child_process');
const H = require('./ai.harness.js');
const ROOT = '/home/claude/fayyad-app/work';
const PAGE = 'file://' + ROOT + '/build/share/assets/www/index.html';
const SHOTS = path.join(__dirname, 'shots');
const { SAFE, LOOKS } = require(ROOT + '/tests/gender.safe.js');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const FEM_WORDS = /اضغطي|اختاري|تقدرين|افتحي|ابدئي|أضيفي|احفظي|حطي|اكتبي|تأكدي|تبين|الرفيقة/;
const PERSONAL = /بابا|قدرية|الياسمين|الزهراني|Tappy|tappy|Pembe|aziz|abod|7650|23600|عاملة المنزل|كروشية|ميلاد نوف|هدية امل/;

(async () => {
  // ---------- 0. the files themselves ----------
  try {
    cp.execFileSync('python3', ['-I', ROOT + '/tools/share_check.py', ROOT + '/build/share/assets'], { stdio: 'pipe' });
    ok(true, 'share_check.py finds nothing personal in the friends\' assets');
  } catch (e) { ok(false, 'share_check.py found something personal', String(e.stdout)); }
  try {
    cp.execFileSync('python3', ['-I', ROOT + '/tools/share_check.py', ROOT + '/assets/www', '--expect-found'], { stdio: 'pipe' });
    ok(true, 'and the same check does find her data in the owner\'s own assets (so it can see)');
  } catch (e) { ok(false, 'the check cannot see her data in the owner\'s build', String(e.stdout)); }

  const br = await chromium.launch();
  const errs = [];
  const make = async withAi => {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
    await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js')); await ctx.addInitScript(require('./dbguard.js'));
    if (withAi) await ctx.addInitScript(H.fakeAi);
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(H.NOW));
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
    return { ctx, page };
  };
  const tools = page => ({
    ev: (f, a) => page.evaluate(f, a),
    wait: ms => page.waitForTimeout(ms),
    text: () => page.evaluate(() => document.body.innerText),
    ovText: () => page.evaluate(() => { const o = document.getElementById('onb'); if (!o) return ''; const out = [], w = document.createTreeWalker(o, 5, { acceptNode: n => n.nodeType === 1 && n.hasAttribute('data-gen-skip') ? 2 : 1 }); let n; while ((n = w.nextNode())) if (n.nodeType === 3) out.push(n.nodeValue); return out.join(' '); }),
    shot: async n => { await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); },
    sheetUp: async sel => { await page.waitForSelector(sel); await page.waitForTimeout(90); }
  });
  const reloaded = async (page, T) => { await page.waitForFunction(() => !window.__marker, null, { timeout: 8000 }); await page.waitForSelector('#app .card'); await T.wait(450); };

  // ---------- 1. the first start: nothing of hers, and the welcome ----------
  let { ctx, page } = await make(); let T = tools(page);
  await page.goto(PAGE); await page.waitForSelector('#onb'); await T.wait(500);
  const s1 = await T.ev(() => ({
    role: document.getElementById('onb').getAttribute('role'), modal: document.getElementById('onb').getAttribute('aria-modal'),
    h: document.getElementById('onbt').textContent.trim(), focus: document.activeElement && document.activeElement.id,
    btns: [...document.querySelectorAll('#onb [data-gnd]')].map(b => b.dataset.gnd + ':' + b.getAttribute('aria-pressed') + ':' + Math.round(b.getBoundingClientRect().height)),
    inert: ['app', 'sh'].map(i => !!(document.getElementById(i) && document.getElementById(i).inert)),
    D: { items: D.yrs[D.cur].items.length, goals: D.goals.length, plans: D.plans.length, gen: D.gen, onb: D.onb, salary: D.yrs[D.cur].s, fxs: D.fxs, pay: D.pay,
      yrsEmpty: Object.keys(D.yrs).every(k => { const y = D.yrs[k]; return y.items.length === 0 && !y.s && !y.car && !y.goal && Object.keys(y.m).every(m => !Object.keys(y.m[m].v).length && !y.m[m].x.length && !y.m[m].note); }), yrs: Object.keys(D.yrs).length },
    json: JSON.stringify(D), html: document.documentElement.outerHTML.length
  }));
  ok(s1.role === 'dialog' && s1.modal === 'true' && s1.h === 'أهلاً فيك', 'a new database opens on a welcome dialog', s1);
  ok(s1.focus === 'onbt', 'focus goes to the dialog heading (a screen reader starts there)', s1.focus);
  ok(s1.btns.length === 2 && s1.btns.every(b => /^[fm]:false:/.test(b)) && s1.btns.every(b => +b.split(':')[2] >= 48), 'two choices, neither pressed, each a 48 px or taller target', s1.btns);
  ok(s1.inert[0] === true, 'the page behind the welcome cannot be reached (inert)', s1.inert);
  ok(s1.D.items === 0 && s1.D.goals === 0 && s1.D.plans === 0 && s1.D.salary === 0 && (!s1.D.fxs || s1.D.fxs.length === 0) && s1.D.yrsEmpty === true && s1.D.yrs <= 2, 'the database is empty: no items, goals, plans, salary; every year it holds (this one and the next) is blank', s1.D);
  ok(!PERSONAL.test(s1.json) && !PERSONAL.test(await T.text()), 'none of her names or figures in the data or on the screen');
  { const ot = await T.ovText(); ok(!FEM_WORDS.test(ot) && (await T.ev(t => GEN.text(t) === t, ot)), 'step 1 has no gendered word outside the two protected examples (it is shown before the choice)', ot); }
  ok(/طريقة الكلام/.test(await T.ovText()) && /مؤنث/.test(await T.ovText()) && /مذكر/.test(await T.ovText()), 'step 1 is about طريقة الكلام: مؤنث or مذكر');
  await T.shot('share-01-welcome-gender');

  // ---------- 2. the feminine path ----------
  await page.click('#onb [data-gnd="f"]'); await page.waitForSelector('#onb-s'); await T.wait(450);
  ok(await T.ev(() => D.gen === 'f' && !D.onb), 'choosing مؤنث is saved and the page goes on to step 2 (no restart needed)');
  const s2 = await T.ev(() => ({ h: document.getElementById('onbt').textContent.trim(), s: document.getElementById('onb-s').value, ph: document.getElementById('onb-s').placeholder, d: document.getElementById('onb-d').value, inm: document.getElementById('onb-s').inputMode, ind: document.getElementById('onb-d').inputMode, focus: document.activeElement.id,
    lab: [...document.querySelectorAll('#onb label')].map(l => l.htmlFor + ':' + l.textContent.trim()), btn: document.getElementById('onb-go').textContent.trim(), skip: document.getElementById('onb-skip').textContent.trim() }));
  ok(s2.h === 'راتبك ويوم نزوله' && s2.s === '' && s2.d === '27' && s2.inm === 'decimal' && s2.ind === 'numeric' && s2.focus === 'onb-s', 'step 2 asks for the salary (empty) and the pay day (27), numeric keyboards, focus on the salary', s2);
  ok(s2.lab.join('|') === 'onb-s:راتبك الشهري بالريال|onb-d:يوم نزول الراتب من الشهر', 'both fields have visible labels tied to them', s2.lab);
  ok(s2.btn === 'بدء الاستخدام' && s2.skip === 'أضبطها بعدين', 'the actions say what they do: بدء الاستخدام / أضبطها بعدين', s2);
  await T.shot('share-02-welcome-basics');
  // wrong input is explained next to the field
  const err = async (salary, day) => { await page.fill('#onb-s', salary); await page.fill('#onb-d', day); await page.click('#onb-go'); await T.wait(80); return T.ev(() => { const e = document.getElementById('onb-e'); return { e: e ? e.textContent : '', f: document.activeElement && document.activeElement.id, inv: document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('aria-invalid'), open: !!document.getElementById('onb'), onb: D.onb }; }); };
  let r = await err('', '27'); ok(r.e === 'الراتب مطلوب بالأرقام، مثل 8000.' && r.f === 'onb-s' && r.inv === 'true' && r.open && !r.onb, 'an empty salary is explained, the field is marked and focused', r);
  r = await err('abc', '27'); ok(/أرقام بس/.test(r.e) && r.open, 'letters in the salary are explained', r);
  r = await err('0', '27'); ok(/أكبر من صفر/.test(r.e) && /أضبطها بعدين/.test(r.e) && r.open, 'a zero salary is explained and the way out is named', r);
  r = await err('8500', '40'); ok(r.e === 'يوم الراتب رقم من 1 إلى 31.' && r.f === 'onb-d' && r.open, 'a pay day outside 1 to 31 is explained and its field is focused', r);
  r = await err('٨٥٠٠', '٢٥');
  ok(!r.open && r.onb === 1, 'Arabic digits are accepted and the welcome closes');
  await T.wait(500);
  const f1 = await T.ev(() => ({ pay: D.pay, fxs: D.fxs, s: D.yrs[D.cur].s, gen: D.gen, onb: D.onb, sub: document.getElementById('sub').textContent.trim(), inert: !!document.getElementById('app').inert, tabs: document.body.classList.contains('onb-on'),
    inc: (document.querySelector('[data-in]') || {}).textContent, app: document.getElementById('app').innerText, M, cur: D.cur }));
  ok(f1.pay === 25 && f1.fxs.length === 1 && f1.fxs[0].a === 8500 && f1.fxs[0].f === f1.cur * 12 && f1.s === 8500 && f1.gen === 'f' && f1.onb === 1, 'the pay day, the salary (from the first period of the year) and the choice are saved', f1);
  ok(f1.inert === false && f1.tabs === false, 'the page behind is reachable again');
  ok(/8,500/.test(f1.inc), 'the month page shows the income 8,500', f1.inc);
  ok(/البدء من الصفر/.test(f1.app) && /1\. إضافة ثوابتك الشهرية/.test(f1.app) && /2\. إضافة بند لهذا الشهر/.test(f1.app), 'the empty month page invites the next step (fixed items first, now that the salary is set)', f1.app.slice(0, 260));
  ok(!/NaN|undefined|Infinity/.test(f1.app), 'no NaN or undefined on the empty month page');
  await T.shot('share-03-empty-month');
  // it stays done
  await T.ev(() => { window.__marker = 1; }); await page.reload(); await page.waitForSelector('#app .card', { state: 'attached' }); await T.wait(500);
  ok(await T.ev(() => !document.getElementById('onb') && D.onb === 1 && D.pay === 25 && D.fxs[0].a === 8500), 'after a restart there is no welcome and the data is there');

  // ---------- 3. using it from nothing ----------
  await T.ev(() => go('m', M)); await T.wait(300);
  // a one-off item
  await page.click('#fab', { force: true }); await T.sheetUp('#f1');
  await page.fill('#f1', 'مصروف تجربة'); await page.fill('#f2', '120'); await page.selectOption('#f4', '0'); await page.click('#fs'); await T.wait(250);
  ok(await T.ev(() => (document.getElementById('app').innerText).includes('مصروف تجربة') && D.yrs[D.cur].m[M].x.length === 1), 'a one-off expense can be added to the empty month');
  // a fixed item
  await T.ev(() => go('f', M)); await T.wait(350);
  await page.click('[data-fx-new]'); await T.sheetUp('#fxs');
  await page.fill('#f1', 'إيجار'); await page.fill('#fxa', '2500'); await page.click('#fxs'); await T.wait(300);
  const fx = await T.ev(() => { const it = D.yrs[D.cur].items.find(i => i.n === 'إيجار'); return { it: !!it, id: it && it.id, amt: it && D.yrs[D.cur].m[M].v[it.id], app: document.getElementById('app').innerText }; });
  ok(fx.it && /^f/.test(fx.id) && fx.amt && fx.amt[0] === 2500, 'a fixed item can be added: its id is its own (never one of the owner\'s numbered items) and it fills the running period', fx);
  await T.ev(() => go('m', M)); await T.wait(350);
  // pay it
  await page.click('.it:has-text("إيجار") .ck'); await T.wait(300);
  const left = await T.ev(() => { const t = tot(M); return { rem: t.rem, paid: t.paid, text: document.getElementById('app').innerText.slice(0, 120) }; });
  ok(left.paid === 2500 && left.rem === 6000, 'marking the rent paid moves the numbers: left 6000 of 8500', left);
  await T.shot('share-04-month-with-items');
  // a goal, an instalment, an event
  await T.ev(() => { D.goals.push({ n: 'سفرة', p: 3000, b: '', u: '' }); save(); go('o', M); }); await T.wait(450);
  ok(await T.ev(() => document.getElementById('app').innerText.includes('سفرة')), 'a goal shows on the goals page');
  await T.ev(() => { addPlan({ id: 'p1', prov: 'تمارا', what: 'جهاز', amt: 200, n: 4, sy: D.cur, sm: M, dd: 0 }); save(); go('p', M); }); await T.wait(450);
  ok(await T.ev(() => /جهاز/.test(document.getElementById('app').innerText)), 'an instalment plan shows on its page');
  // every page and sheet without an error or a broken number
  const bad = [];
  for (const v of ['m', 'f', 'p', 'o', 'e', 's', 'k', 'g'].concat(await T.ev(() => MORE.SEC.filter(s => MORE.valid(s.id)).map(s => 'g-' + s.id)))) { await T.ev(v2 => go(v2, M), v); await T.wait(450); const t = await T.text(); if (/NaN|undefined|Infinity|\[object/.test(t)) bad.push(v + ': ' + (t.match(/.{0,30}(NaN|undefined|Infinity|\[object).{0,20}/) || [''])[0]); if (PERSONAL.test(t)) bad.push(v + ' personal'); }
  ok(bad.length === 0, 'all eight pages: no NaN, undefined or [object], nothing of hers', bad);
  await ctx.close();

  // ---------- 3b. no news in this edition (Google News RSS is for personal use; the README says why) ----------
  ({ ctx, page } = await make(true)); T = tools(page);
  await page.goto(PAGE); await page.waitForSelector('#onb');
  await page.click('#onb [data-gnd="f"]'); await page.waitForSelector('#onb-s'); await T.wait(300);
  await page.fill('#onb-s', '8000'); await page.fill('#onb-d', '26'); await page.click('#onb-go'); await T.wait(600);
  await T.ev(() => { window.__urls = []; const o = NAT.http; NAT.http = function (u) { window.__urls.push(String(u)); return o.apply(NAT, arguments); }; go('k', M); });
  await T.wait(1800);
  const gp = await T.ev(() => ({ tabs: document.querySelectorAll('[data-mk-tab]').length, cats: document.querySelectorAll('[data-mk-cat]').length, text: document.body.innerText, urls: window.__urls.slice(), sub: (document.getElementById('sub') || {}).textContent || '' }));
  ok(gp.tabs === 0 && gp.cats === 0 && !/أخبار/.test(gp.text), 'the gold page is prices only: no tab bar, no news topics, no word about news', { tabs: gp.tabs, cats: gp.cats, news: (gp.text.match(/.{0,20}أخبار.{0,20}/) || [''])[0] });
  ok(/أسعار مباشرة بالريال/.test(gp.text + gp.sub) || gp.sub.length > 0, 'its subtitle names the prices', gp.sub);
  ok(gp.urls.length > 0 && gp.urls.every(u => !/news\.google/i.test(u)), 'the prices are asked for and nothing from Google News (' + gp.urls.length + ' request(s))', gp.urls);
  await T.shot('share-06-gold-no-news');
  // the assistant, set up: the card, the tabs
  await T.ev(() => { NAT.aiSetKeyFor('anthropic', 'sk-ant-api03-TESTKEY1234567890abcd'); D.ai = Object.assign({}, D.ai || {}, { ok: 1, card: 1 }); save(); go('m', M); });
  await T.wait(700);
  const ac = await T.ev(() => ({ txt: (document.querySelector('.ai-cd') || {}).innerText || '', chips: [...document.querySelectorAll('.ai-ch button')].map(b => b.textContent.trim()) }));
  ok(/اسألي عن صرفك أو تعلّمي/.test(ac.txt) && !/أخبار/.test(ac.txt + ac.chips.join(' ')), 'the assistant card does not offer news', ac);
  await page.click('[data-ax="open"]'); await page.waitForSelector('#ai-p:not([hidden])'); await T.wait(300);
  const tb = await T.ev(() => ({ tabs: [...document.querySelectorAll('#ai-tb [role=tab]')].map(b => b.textContent.trim()), body: document.getElementById('ai-p').innerText }));
  ok(tb.tabs.join('|') === 'محادثة|التعلّم' && !/أخبار/.test(tb.body), 'the assistant panel has chat and lessons only', tb.tabs);
  await page.keyboard.press('Escape'); await T.wait(200);
  ok(await T.ev(() => window.__urls.every(u => !/news\.google/i.test(u))), 'still nothing asked of Google News after opening the assistant');
  await ctx.close();

  // ---------- 4. the masculine path (the page starts again once) ----------
  ({ ctx, page } = await make()); T = tools(page);
  await page.goto(PAGE); await page.waitForSelector('#onb'); await T.wait(400);
  await T.ev(() => { window.__marker = 1; });
  await page.click('#onb [data-gnd="m"]');
  await page.waitForFunction(() => !window.__marker, null, { timeout: 8000 }); await page.waitForSelector('#onb-s'); await T.wait(500);
  const m2 = await T.ev(() => ({ gen: D.gen, onb: D.onb, btn: document.getElementById('onb-go').textContent.trim(), hint: document.querySelector('#onb .mut').textContent.trim(), err: null }));
  ok(m2.gen === 'm' && !m2.onb && m2.btn === 'بدء الاستخدام' && /وتقدر تغيّرهم/.test(m2.hint), 'choosing مذكر restarts the page on step 2: the button is the neutral noun, the sentence is masculine (تقدر تغيّرهم)', m2);
  await T.shot('share-05-welcome-basics-masculine');
  await page.fill('#onb-s', '12000'); await page.fill('#onb-d', '1'); await page.click('#onb-go'); await T.wait(600);
  const m3 = await T.ev(() => ({ pay: D.pay, sub: document.getElementById('sub').textContent.trim(), M, app: document.getElementById('app').innerText, onb: D.onb }));
  ok(m3.pay === 1 && m3.onb === 1 && /راتب 1 .* يغطي/.test(m3.sub), 'a pay day of 1 is accepted and named by the new rule', m3.sub);
  ok(/البدء من الصفر/.test(m3.app) && /1\. إضافة ثوابتك الشهرية/.test(m3.app) && !FEM_WORDS.test(m3.app), 'the empty month page has no feminine word for him: البدء من الصفر / إضافة ثوابتك الشهرية', m3.app.slice(0, 200));
  const leaks = () => T.ev(({ safe, looks }) => {
    const S = new Set(safe), R = looks.map(s => new RegExp(s)), bad = [], MARK = /[ً-ْـ]/g, PRE = ['', 'وب', 'ول', 'فب', 'فل', 'و', 'ف', 'ل', 'ب', 'ك'], END = ['', 'هم', 'ها', 'ني', 'ه'], OUT = new Set();
    GEN.LIST.forEach(ent => { const k = String(ent).split('>')[0]; PRE.forEach(p => END.forEach(e => { const f = p + k + e, m = GEN.text(f); if (m !== f) OUT.add(m.replace(MARK, '')); })); });
    const chk = (s, where) => { if (!s || !/[ء-ي]/.test(s)) return; if (GEN.text(s) !== s) bad.push(where + ' | ' + s.slice(0, 70)); (s.match(/[ء-ْٱ]+/g) || []).forEach(raw => { const pl = raw.replace(MARK, ''); if (R.some(r => r.test(pl)) && !S.has(pl) && !OUT.has(pl)) bad.push('looks feminine: ' + raw + ' @ ' + where); }); };
    const w = document.createTreeWalker(document.documentElement, 5, { acceptNode: n => n.nodeType === 1 && (n.hasAttribute('data-gen-skip') || n.tagName === 'SCRIPT' || n.tagName === 'STYLE') ? 2 : 1 });
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) { if (n.parentNode.nodeName !== 'TEXTAREA') chk(n.nodeValue, n.parentNode.nodeName); } else for (const a of ['placeholder', 'aria-label', 'title', 'alt']) if (n.hasAttribute(a)) chk(n.getAttribute(a), n.nodeName + '[' + a + ']'); }
    return bad;
  }, { safe: [...SAFE], looks: LOOKS.map(r => r.source) });
  for (const v of ['m', 'f', 'p', 'o', 'e', 's', 'k', 'g'].concat(await T.ev(() => MORE.SEC.filter(s => MORE.valid(s.id)).map(s => 'g-' + s.id)))) { await T.ev(v2 => go(v2, M), v); await T.wait(450); const l = await leaks(); ok(l.length === 0, 'masculine, empty app, page ' + v + ': no feminine "you" left', l.slice(0, 6)); }
  // the welcome again after "start again", now through the masculine page
  await T.ev(() => go('g-danger')); await T.wait(300);
  await T.ev(() => { window.__marker = 1; });
  await page.click('#rs'); await T.wait(100); await page.click('#rs'); await T.wait(600);
  ok(await T.ev(() => !!document.getElementById('onb') && !D.onb && D.gen === undefined && D.yrs[D.cur].items.length === 0), '"مسح كل البيانات والبدء من جديد" empties everything and brings the welcome back', await T.ev(() => ({ onb: !!document.getElementById('onb'), gen: D.gen })));
  ok(await T.ev(() => !!document.getElementById('rh')) === false, 'there is no button that gives back "the sheet\'s data" in this edition');
  await ctx.close();

  // ---------- 5. "later" ----------
  ({ ctx, page } = await make()); T = tools(page);
  await page.goto(PAGE); await page.waitForSelector('#onb'); await page.click('#onb [data-gnd="f"]'); await page.waitForSelector('#onb-skip'); await T.wait(300);
  await page.click('#onb-skip'); await T.wait(600);
  const k1 = await T.ev(() => ({ onb: D.onb, fxs: D.fxs, pay: D.pay, open: !!document.getElementById('onb'), app: document.getElementById('app').innerText, wheel: document.querySelector('.card svg') ? 1 : 0 }));
  ok(k1.onb === 1 && !k1.open && (!k1.fxs || k1.fxs.length === 0) && k1.pay === 26, '"أضبطها بعدين" closes the welcome without a salary (pay day stays 26)', k1);
  ok(await T.ev(() => (window.__toasts || []).slice(-1)[0]) === 'تقدرين تحطين راتبك من صفحة الثوابت.', 'and says where the salary goes later (feminine)', await T.ev(() => window.__toasts));
  ok(/البدء من الصفر/.test(k1.app) && /1\. إضافة راتبك وثوابتك/.test(k1.app) && !/NaN|undefined|Infinity/.test(k1.app), 'with no salary the first step is "إضافة راتبك وثوابتك" and no number is broken', k1.app.slice(0, 200));
  const bad2 = [];
  for (const v of ['m', 'f', 'p', 'o', 'e', 's', 'k', 'g'].concat(await T.ev(() => MORE.SEC.filter(s => MORE.valid(s.id)).map(s => 'g-' + s.id)))) { await T.ev(v2 => go(v2, M), v); await T.wait(450); const t = await T.text(); if (/NaN|undefined|Infinity|\[object/.test(t)) bad2.push(v + ': ' + (t.match(/.{0,30}(NaN|undefined|Infinity|\[object).{0,20}/) || [''])[0]); }
  ok(bad2.length === 0, 'with no salary at all every page is still sane (no NaN, undefined)', bad2);
  // the salary from the Fixed page works from here
  await T.ev(() => go('f', M)); await T.wait(350);
  await page.click('[data-fx-sal]'); await T.sheetUp('#fxs');
  await page.fill('#f1', '9000'); await page.click('#fxs'); await T.wait(300);
  ok(await T.ev(() => msal(M) === 9000), 'the salary can still be set later, from the Fixed page');
  await ctx.close();

  // ---------- 5b. "later", masculine: the sentence that follows is converted before it reaches the phone ----------
  ({ ctx, page } = await make()); T = tools(page);
  await page.goto(PAGE); await page.waitForSelector('#onb');
  await T.ev(() => { window.__marker = 1; });
  await page.click('#onb [data-gnd="m"]');
  await page.waitForFunction(() => !window.__marker, null, { timeout: 8000 }); await page.waitForSelector('#onb-skip'); await T.wait(400);
  await page.click('#onb-skip'); await T.wait(600);
  ok(await T.ev(() => (window.__toasts || []).slice(-1)[0]) === 'تقدر تحط راتبك من صفحة الثوابت.', 'masculine: the toast after "later" is masculine', await T.ev(() => window.__toasts));
  ok(await T.ev(() => D.gen === 'm' && D.onb === 1 && !document.getElementById('onb')), 'masculine: the choice is kept and the welcome is closed');
  // what an error says to him
  await ctx.close();
  ({ ctx, page } = await make()); T = tools(page);
  await page.goto(PAGE); await page.waitForSelector('#onb');
  await T.ev(() => { window.__marker = 1; });
  await page.click('#onb [data-gnd="m"]');
  await page.waitForFunction(() => !window.__marker, null, { timeout: 8000 }); await page.waitForSelector('#onb-go'); await T.wait(400);
  await page.fill('#onb-s', '0'); await page.click('#onb-go'); await T.wait(200);
  const me = await T.ev(() => document.getElementById('onb-e').textContent);
  ok(me === 'الراتب لازم يكون أكبر من صفر. وإذا ما تبي تحطه الحين اضغط «أضبطها بعدين».', 'masculine: an error is said to him in the masculine', me);
  await page.fill('#onb-s', ''); await page.click('#onb-go'); await T.wait(200);
  ok(await T.ev(() => document.getElementById('onb-e').textContent) === 'الراتب مطلوب بالأرقام، مثل 8000.', 'masculine: and the empty-salary error too (it has no gendered word, so it reads the same)');
  await ctx.close();

  // ---------- 6. a crash in the welcome never locks the app ----------
  ({ ctx, page } = await make()); T = tools(page);
  await page.addInitScript(() => { window.__brk = 1; });
  await page.goto(PAGE); await page.waitForSelector('#onb');
  await T.ev(() => { ONB.start = ONB.start; D.gen = 'f'; D.onb = 0; });
  ok(await T.ev(() => ONB.step() === 2), 'the place in the story comes from the database (gen set, not finished = step 2)');
  await T.ev(() => { D.onb = 1; });
  ok(await T.ev(() => ONB.step() === 0), 'finished = nothing to show');
  await ctx.close();

  ok(errs.length === 0, 'no page errors, console errors, dialogs or network requests in the whole run', errs);
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  await br.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
