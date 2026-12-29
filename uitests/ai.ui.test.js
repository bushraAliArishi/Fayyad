// Drives the real app page with the assistant: card, key setup and consent, chat streaming / stop / errors, lessons, news, settings,
// analysis button, hold-to-delete, themes and motion, and that the key never leaves the fake phone. Parts live in ai.ui.a/b/c.js.
const { chromium } = require('playwright');
const H = require('./ai.harness.js');
const path = require('path');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  // first of all (before the fake phone reads anything): a page opened with window.name '__wipe' starts with empty storage
  await ctx.addInitScript(() => { try { if (window.name === '__wipe') { var spl = localStorage.getItem('sp26spl'); localStorage.clear(); sessionStorage.clear(); if (spl !== null) localStorage.setItem('sp26spl', spl); window.name = ''; } } catch (e) { /* no storage here */ } });
  await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
  await ctx.addInitScript(H.fakeAi);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(H.NOW));
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
  const ev = (f, a) => page.evaluate(f, a);
  const E = { page, ctx, br, ok, ev, H, errs, path };
  E.shot = n => page.screenshot({ path: path.join(H.SHOTS, 'ai-' + n + '.png') });
  E.wait = ms => page.waitForTimeout(ms);
  E.boot = async () => { await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForTimeout(700); };
  E.fresh = async () => { await page.goto(H.PAGE); await ev(() => { sessionStorage.clear(); localStorage.clear(); }); await E.boot(); };
  // a start that really is empty: the old page has already unloaded (and written what it wanted) when the storage is wiped
  E.wipe = async () => { await page.goto(H.PAGE); await ev(() => { window.name = '__wipe'; }); await E.boot(); };
  E.mode = m => ev(m => sessionStorage.setItem('__aiMode', m), m);
  E.ping = m => ev(m => sessionStorage.setItem('__aiPing', m), m);
  E.delay = n => ev(n => sessionStorage.setItem('__aiDelay', String(n)), n);
  E.state = () => ev(() => { const s = AI._state; return { open: s.open, view: s.view, busy: s.busy && s.busy.kind, n: s.convo.length, mode: s.mode, news: s.news.status, setup: JSON.stringify(s.setup) }; });
  E.cfg = () => ev(() => JSON.parse(JSON.stringify(D.ai || null)));
  E.reqs = () => ev(() => window.__aiReqs.map(r => r.req));
  E.turn = i => ev(i => { const t = AI._state.convo[i < 0 ? AI._state.convo.length + i : i]; return t ? { u: t.u, a: t.a, done: t.done, stopped: t.stopped, err: t.err, cost: t.cost, stop: t.stop, mode: t.mode } : null; }, i);
  E.idle = async () => { await page.waitForFunction(() => !AI._state.busy, null, { timeout: 15000 }); await page.waitForTimeout(80); };
  E.KEY = 'sk-ant-api03-TESTKEY1234567890abcd';
  // one valid-looking test key per service (hints abcd, wxyz, efgh); each one only has the shape of its own service
  E.KEYS = { anthropic: E.KEY, openai: 'sk-proj-TESTOPENAIKEY1234567890wxyz', gemini: 'AQ.TestGeminiKey1234567890abcdefgh' };
  E.pvMode = m => ev(m => sessionStorage.setItem('__aiPvMode', JSON.stringify(m)), m);
  E.pvPing = m => ev(m => sessionStorage.setItem('__aiPvPing', JSON.stringify(m)), m);
  // the whole set-up through the screen: card, key, consent, save
  E.enable = async (key) => {
    await ev(() => window.AI.open('setup'));
    await page.fill('#ai-key', key || E.KEY);
    await page.check('#ai-ok');
    await page.click('#ai-save');
    await page.waitForFunction(() => AI._state.view === 'chat' && !AI._state.busy, null, { timeout: 8000 });
    await page.waitForTimeout(150);
  };
  // a page that is already set up (key and consent), whatever ran before
  E.ready = async () => {
    await E.boot();
    if (!(await ev(() => NAT.aiStatus().has && D.ai && D.ai.ok === 1))) { await E.fresh(); await E.ping('ok'); await E.enable(); await E.close(); await E.boot(); }
  };
  E.close = async () => { await ev(() => window.AI.close()); await page.waitForTimeout(80); };
  E.bytes = async () => ev(() => document.documentElement.outerHTML.length);

  for (const part of (process.env.PARTS || 'a,b,b2,b3,c,c2,p,k').split(',')) await require('./ai.ui.' + part + '.js')(E);

  ok(errs.length === 0, 'no page errors, no console errors, no dialogs and no network request outside the phone bridge', errs);
  await br.close();
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
