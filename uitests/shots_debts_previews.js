// the pictures of the 1.14.0 loans for the previews folder: viewport pictures (390 x 844 at 2x) of the real app, with her three loans from the screenshot
// usage: node shots_debts_previews.js <existing out folder>
const { chromium } = require('playwright'); const H = require('./pet.harness.js'); const fs = require('fs'), path = require('path');
const OUT = process.argv[2]; if (!OUT || !fs.existsSync(OUT)) { console.log('usage: node shots_debts_previews.js <existing out folder>'); process.exit(2); }
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.addInitScript(H.fakeBridge, H.FX); const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(H.NOW));
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(500);
  // her three loans, as they were saved by 1.13.0: nothing is counted yet
  await ev(() => {
    D.debts = [
      { id: 'd1', dir: 'owe', who: 'عبد العزيز', what: 'سلفه', why: 'اطلب عامله لامي', amt: 300, date: '2026-11-30', pays: [] },
      { id: 'd2', dir: 'owed', who: 'اسماء', what: 'سلفتها', why: '', amt: 1100, date: '2026-09-23', pays: [] },
      { id: 'd3', dir: 'owe', who: 'ماما', what: '٥٠٠', why: 'معرض الكتاب', amt: 500, date: '2026-12-11', pays: [] }];
    delete D.dbv; save(); render();
  });
  const shot = async (name, wait) => { await page.waitForTimeout(wait || 450); await page.screenshot({ path: path.join(OUT, name) }); };
  const toMonth = async (m) => { await ev(m => go('m', m), m); await page.waitForSelector('.big [data-c]'); await page.waitForTimeout(1500); await ev(() => window.scrollTo(0, 0)); await page.waitForTimeout(400); };
  const toInst = async () => { await ev(() => go('p')); await page.waitForSelector('[data-dn]'); await page.waitForTimeout(1400); };
  const scrollTo = async (sel, off) => { await ev(([s, o]) => { const e = document.querySelector(s); window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + window.scrollY - (o || 90))); }, [sel, off]); await page.waitForTimeout(350); };
  const inSheet = async (sel) => { await ev(s => { const e = document.querySelector(s); e.scrollIntoView({ block: 'center' }); }, sel); await page.waitForTimeout(350); };

  // 1. before: the same month with the loans only in the list (1.13.0): the remaining does not know about them
  await toMonth(11);
  await shot('1-month-before-loans-not-counted.png');
  // 2. after the update: the two loans of this period are counted once, the remaining is higher and the Month card says how much comes from loans
  await ev(() => { applyState(JSON.parse(JSON.stringify(D))); }); await page.waitForTimeout(500);
  await toMonth(11);
  await shot('2-month-after-loans-counted.png');
  // 3. the installments page: each loan says where it is counted; the loan she gave in a closed period stays out
  await toInst(); await scrollTo('[data-de="0"]', 330);
  await shot('3-loans-list-counted.png');
  // 4. a new loan: the switch, the period and how much the remaining moves
  await ev(() => document.querySelector('[data-dn]').click()); await page.waitForTimeout(600);
  await page.fill('#d2', 'سارة'); await page.fill('#d3', 'سلفة'); await page.fill('#d4', 'فاتورة الجوال'); await page.fill('#d5', '250'); await page.waitForTimeout(250);
  await inSheet('#d7n');
  await shot('4-new-loan-sheet-switch.png', 500);
  // 5. a loan she gives takes from the remaining
  await page.selectOption('#d1', 'owed'); await page.waitForTimeout(250); await inSheet('#d7n');
  await shot('5-loan-given-sheet.png', 400);
  // 6. a date in a period that is over: nothing can change there, the switch is locked
  await page.fill('#d6', '2026-09-23'); await page.waitForTimeout(250); await inSheet('#d7n');
  await shot('6-closed-period-locked.png', 400);
  await ev(() => closeSh()); await page.waitForTimeout(400);
  // 7. a payment she receives on a loan she gave
  await ev(() => { D.debts[1].cn = undefined; delete D.debts[1].cn; D.debts.push({ id: 'd4', dir: 'owed', who: 'هند', what: 'سلفة', why: '', amt: 400, date: '2026-12-02', pays: [], cn: { k: '2026-11', a: -400 } }); save(); render(); });
  await toInst(); await ev(() => document.querySelector('[data-dp="3"]').click()); await page.waitForTimeout(600);
  await shot('7-payment-received-sheet.png', 400);
  await ev(() => closeSh()); await page.waitForTimeout(400);
  // 8. the Month card again: a loan she gave takes from the line
  await toMonth(11);
  await shot('8-month-loans-line-given-and-taken.png');
  console.log(errs.length ? 'ERRORS ' + JSON.stringify(errs) : 'no page errors'); await br.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
