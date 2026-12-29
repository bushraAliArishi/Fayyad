// Weekly expenses (1.15.0, tools.js): the weeks ahead are set aside, a week that passes unpaid lapses (it is not counted, sets no money aside, is never
// "due" and never moves to the next month; a tick brings it back), the weeks of one rule are drawn as one strip, and every module that adds up the plan or
// the reserve (the Month card, the pet, the group header) agrees. Time is fixed at Monday 21 December 2026, pay day 26, so the current period is
// 26 Nov - 25 Dec and the petrol rule (Thursdays from 26 Nov) has the weeks 26/11 3/12 10/12 17/12 (behind us) and 24/12 (ahead).
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const PAGE = process.env.PAGE || H.PAGE;
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-21T09:40:00+03:00'));
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
  const ev = (f, a) => page.evaluate(f, a);
  const month = async (m) => { await ev(m => go('m', m), m); await page.waitForSelector('.big [data-c]'); await page.waitForTimeout(300); };
  const txt = sel => ev(s => (document.querySelector(s) || {}).innerText || '', sel);
  const num = s => +String(s).replace(/,/g, '');

  await page.goto(PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
  ok(await ev(() => curBlock().m === 11 && curBlock().y === 2026 && (D.pay || 26) === 26), 'the fixed time puts us in the 26 Nov - 25 Dec period (block 11)');

  // ---------- 1. the rule writes its weeks; the ones behind us have lapsed ----------
  await ev(() => { D.wk = [{ id: 'w1', n: 'بنزين', a: 50, dow: 4, f: '2026-11-26', c: 0, gr: 'car', hw: '' }]; wkApply(); save(); render(); });
  await month(11);
  const w1 = await ev(() => rows(11).filter(o => o.wr).map(o => o.wd + ':' + o.lp + ':' + o.p));
  ok(JSON.stringify(w1) === JSON.stringify(['2026-11-26:1:0', '2026-12-03:1:0', '2026-12-10:1:0', '2026-12-17:1:0', '2026-12-24:0:0']), 'four weeks behind us lapsed, the week ahead has not', w1);
  ok(await ev(() => wkLapsed(['x', 50, 0, 0, '', '', '', '', 'car', 1, '', 0, 'w1', '2000-01-01']) === 1 && wkLapsed(['x', 50, 1, 0, '', '', '', '', 'car', 1, '', 0, 'w1', '2000-01-01']) === 0 && wkLapsed(['x', 50, 0, 0, '', '', '', '', 'car', 1, '', 0, '', '2000-01-01']) === 0 && wkLapsed(['x', 50, 0, 0, '', '', '', '', 'car', 1, '', 0, 'w1', '2999-01-01']) === 0), 'wkLapsed: unpaid weekly entry in the past only (paid, ordinary and future entries never lapse)');

  // ---------- 2. one strip, five chips with their states ----------
  const st = await ev(() => ({ strips: document.querySelectorAll('.wkc2').length, chips: [...document.querySelectorAll('.wkc2 .wk')].map(b => b.className.replace('wk ', '')), rowsHere: [...document.querySelectorAll('#app > .it')].filter(r => /بنزين/.test(r.textContent)).length }));
  ok(st.strips === 1, 'the five weeks are drawn as one strip', st);
  ok(JSON.stringify(st.chips) === JSON.stringify(['lp', 'lp', 'lp', 'lp', 'up']), 'the chips say: four lapsed, one reserved', st.chips);
  ok(st.rowsHere === 0, 'no separate petrol rows while the strip is folded', st);
  const t1 = await txt('.wkc2');
  ok(t1.includes('أسبوعي • الخميس') && t1.includes('محجوز 50') && t1.includes('4 أسابيع فاتت وما انحسبت'), 'the strip says what is reserved and what lapsed', t1);
  ok(await ev(() => [...document.querySelectorAll('.wkc2 .wk')].every(b => b.getAttribute('aria-label') && b.getAttribute('aria-pressed') === 'false')), 'every chip has a spoken label and is not pressed');

  // ---------- 3. the plan leaves the lapsed weeks out; every module agrees ----------
  const a = await ev(() => { const t = tot(11), exp = t.r.reduce((q, o) => q + (isW(o) || o.lp ? 0 : o.a), 0); return { plan: t.plan, exp, all: t.all, sal: msal(11), fl: t.fl }; });
  ok(a.plan === a.exp, 'tot().plan leaves the lapsed weeks out', a);
  ok(Math.abs(a.all - (a.sal - a.plan + a.fl)) < 0.005, 'and so does "if everything planned is paid"', a);
  const g = await ev(() => { const t = tot(11), rs = t.r.filter(o => gOf(o, t.r) === 'car'), pl = rs.reduce((q, o) => q + (isW(o) || o.lp ? 0 : o.a), 0), h = document.querySelector('.gh[data-cap="car"] .gn').innerText; return { pl, h }; });
  ok(num(g.h.split('من')[1].replace('سقف', '').trim()) === g.pl, 'the group header shows paid of the plan without the lapsed weeks', g);
  const live = await ev(() => { const x = document.body.innerText; const m = /حرّ للصرف (-?[\d,.]+) • محجوز للالتزامات والادخار ([\d,.]+)( • للمصروف الأسبوعي ([\d,.]+))?/.exec(x); return m ? { free: m[1], res: m[2], wk: m[4] || '' } : null; });
  ok(live && live.wk === '50', 'the Month card sets the coming week aside («للمصروف الأسبوعي 50») and nothing for the lapsed ones', live);
  const pet = await ev(() => { const t = tot(11), rem = t.rem + (S.m[11].cr || 0), c = petCtx(t, rem); return c ? Math.round(c.free * 100) / 100 : null; });
  ok(live && pet !== null && Math.abs(pet - num(live.free)) < 0.02, 'the pet counts the same free money as the Month card', { pet, live });
  const reserved = await ev(() => { const t = tot(11); return t.r.filter(o => !o.p && !isW(o) && o.a > 0 && !o.lp && (o.c == 0 || o.c == 2 || o.wr)).reduce((q, o) => q + o.a, 0); });
  ok(live && Math.abs(reserved - (num(live.res) + 50)) < 0.02, 'the reserve is the commitments plus the weekly week ahead', { reserved, live });
  const due = await ev(() => { const c = [...document.querySelectorAll('.card')].find(x => /المستحقات القريبة/.test(x.textContent)); return c ? c.innerText.split('\n').filter(l => /بنزين/.test(l)) : null; });
  ok(due && due.every(l => !/متأخر/.test(l)), 'a lapsed week is never shown as overdue', due);

  // the Fixed page says the same as the strip: the plan of the month has no lapsed weeks, and it says how many passed
  await ev(() => go('f')); await page.waitForSelector('[data-wk-open]'); await page.waitForTimeout(300);
  const fx = await ev(() => { const l = [...document.querySelectorAll('.card .ln')].find(x => /ديسمبر 2026/.test(x.textContent) && /أسابيع/.test(x.textContent)); return l ? l.innerText.replace(/\s+/g, ' ').replace(/,/g, '') : null; });
  ok(fx && fx.includes('5 أسابيع') && fx.includes('0 من 50') && fx.includes('4 أسابيع فاتت') && !fx.includes('250'), 'the Fixed page shows the month as "0 of 50" with 4 weeks passed (not 0 of 250)', fx);
  await month(11);

  // ---------- 4. a tick on a lapsed week brings it back as paid ----------
  const planBefore = a.plan;
  await page.click('.wkc2 .wk:nth-child(4)'); await page.waitForTimeout(300);
  const b = await ev(() => { const t = tot(11); return { plan: t.plan, paid: t.paid, chips: [...document.querySelectorAll('.wkc2 .wk')].map(x => x.className.replace('wk ', '').replace(' drw', '')), pressed: document.querySelectorAll('.wkc2 .wk[aria-pressed="true"]').length }; });
  ok(b.plan === planBefore + 50 && JSON.stringify(b.chips) === JSON.stringify(['lp', 'lp', 'lp', 'p', 'up']) && b.pressed === 1, 'ticking the 17th (late) makes it paid and it counts in the plan again', b);
  const t2 = await txt('.wkc2');
  ok(t2.includes('3 أسابيع فاتت وما انحسبت') && t2.includes('محجوز 50'), 'the strip now says three lapsed', t2);
  const hd = await ev(() => ({ paid: document.querySelector('.wkc2 .wks b').textContent.replace(/,/g, ''), of: document.querySelector('.wkc2 .wks .mut').textContent.replace(/,/g, '').trim() }));
  ok(hd.paid === '50' && hd.of === 'من 100', 'the strip head shows paid 50 of 100', hd);

  // ---------- 5. unfold the weeks one by one, tick inside, fold again ----------
  await page.click('[data-wkx="w1"]'); await page.waitForTimeout(300);
  const u = await ev(() => ({ rows: document.querySelectorAll('.wkc2 .wkr .it').length, exp: document.querySelector('[data-wkx="w1"]').getAttribute('aria-expanded') }));
  ok(u.rows === 5 && u.exp === 'true', 'the arrow unfolds the five weeks as ordinary rows', u);
  await ev(() => document.querySelector('.wkc2 .wkr .it:last-child .ck').click()); await page.waitForTimeout(300);
  const u2 = await ev(() => ({ chips: [...document.querySelectorAll('.wkc2 .wk')].map(x => x.className.replace('wk ', '').replace(' drw', '')), open: !!document.querySelector('.wkc2 .wkr') }));
  ok(JSON.stringify(u2.chips) === JSON.stringify(['lp', 'lp', 'lp', 'p', 'p']) && u2.open, 'a tick on a row updates the chips and the strip stays unfolded', u2);
  const gt = await ev(() => { const h = document.getElementById('fxt'); return h ? h.innerText.replace(/\s+/g, ' ') : ''; });
  ok(gt.includes('انسددت كل بنود السيارة والمواصلات'), 'paying the last open week completes the group and the motion pack says so (chips are counted)', gt);
  await page.click('[data-wkx="w1"]'); await page.waitForTimeout(250);
  ok(await ev(() => !document.querySelector('.wkr') && document.querySelectorAll('.wkc2 .wk').length === 5), 'the arrow folds it back');
  const live2 = await ev(() => { const m = /محجوز للالتزامات والادخار ([\d,.]+)( • للمصروف الأسبوعي ([\d,.]+))?/.exec(document.body.innerText); return m ? { res: m[1], wk: m[3] || '' } : null; });
  ok(live2 && live2.wk === '', 'once the last week is paid nothing is set aside for the weekly expense any more', live2);

  // ---------- 6. whatever its kind, the week ahead is set aside ----------
  await ev(() => { const e = S.m[11].x.find(q => q[13] === '2026-12-24'); e[2] = 0; e[3] = 1; save(); render(); });
  await page.waitForTimeout(250);
  const live3 = await ev(() => { const m = /محجوز للالتزامات والادخار ([\d,.]+)( • للمصروف الأسبوعي ([\d,.]+))?/.exec(document.body.innerText); return m ? { res: m[1], wk: m[3] || '' } : null; });
  ok(live3 && live3.wk === '50', 'an optional (اختياري) weekly expense is set aside as well', live3);

  // ---------- 7. the weeks of the next period are all reserved and nothing moved ----------
  await month(12);
  const n = await ev(() => ({ chips: [...document.querySelectorAll('.wkc2 .wk')].map(x => x.className.replace('wk ', '')), foot: (document.querySelector('.wkf') || {}).innerText || '', live: /تقدرين تصرفين اليوم/.test(document.body.innerText), dates: S.m[12].x.filter(q => q[12] === 'w1').map(q => q[13]).join(), carried: S.m[12].x.filter(q => /مرحّل/.test(q[0])).length }));
  ok(JSON.stringify(n.chips) === JSON.stringify(['up', 'up', 'up', 'up']) && n.foot.includes('محجوز 200'), 'the next period shows its four weeks reserved (200)', n);
  ok(n.dates === '2026-12-31,2027-01-07,2027-01-14,2027-01-21' && n.carried === 0, 'the lapsed weeks of this period did not move to the next one', n);
  ok(!n.live, 'the "you can spend today" card belongs to the current period only');
  ok(await ev(() => S.m[11].x.filter(q => q[12] === 'w1').length === 5), 'the lapsed weeks are still in their own period (nothing was deleted)');

  // ---------- 8. a closed period keeps what was paid; its chips cannot be changed ----------
  await ev(() => { D.wk.push({ id: 'w2', n: 'غسيل سيارة', a: 30, dow: 1, f: '2026-10-05', c: 0, gr: 'car', hw: '' }); wkApply(); save(); render(); });
  await month(10);
  const c = await ev(() => ({ closed: fxLockedM(), chips: [...document.querySelectorAll('.wkc2 .wk')].map(x => x.className.replace('wk ', '')) }));
  ok(c.closed && c.chips.length >= 4 && c.chips.every(x => x === 'p'), 'in a closed period every week is paid', c);
  const toast0 = await ev(() => { const h = document.getElementById('fxt'); return h ? h.innerText.trim() : ''; });
  await page.click('.wkc2 .wk'); await page.waitForTimeout(250);
  const toast1 = await ev(() => { const h = document.getElementById('fxt'); return h ? h.innerText.replace(/\s+/g, ' ').trim() : ''; });
  ok(!toast0.includes('مقفل') && toast1.includes('مقفل') && await ev(() => [...document.querySelectorAll('.wkc2 .wk')].every(x => x.classList.contains('p'))), 'a tap in a closed period shows the locked-month message and changes nothing', { toast0, toast1 });

  // ---------- 9. today's week is reserved, the page text is clean and nothing broke ----------
  await month(11);
  const s9 = await ev(() => ({ strips: document.querySelectorAll('.wkc2').length, w2: [...document.querySelectorAll('.wkc2')].map(c => [...c.querySelectorAll('.wk')].map(x => x.className.replace('wk ', '').replace(' drw', ''))).filter(a => a.length === 4)[0] || null, word: [...document.querySelectorAll('.wkc2 .wk.td small')].map(x => x.textContent) }));
  ok(s9.strips === 2, 'two rules in one group are two strips', s9);
  ok(JSON.stringify(s9.w2) === JSON.stringify(['lp', 'lp', 'lp', 'td']) && JSON.stringify(s9.word) === JSON.stringify(['اليوم']), 'the Monday rule: three weeks passed, today\'s week is marked «اليوم»', s9);
  const live9 = await ev(() => { const m = /محجوز للالتزامات والادخار ([\d,.]+)( • للمصروف الأسبوعي ([\d,.]+))?/.exec(document.body.innerText); return m ? { wk: m[3] || '' } : null; });
  ok(live9 && live9.wk === '80', 'today\'s week (30) is set aside next to the Thursday week (50)', live9);
  const all = await ev(() => document.getElementById('app').innerText);
  ok(!/undefined|NaN|\[object/.test(all), 'no "undefined", "NaN" or "[object" on the month page');
  ok(errs.length === 0, 'no page errors, dialogs or network requests', errs.slice(0, 5));

  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
