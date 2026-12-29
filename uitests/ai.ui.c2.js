// Part C2: the settings page, the analysis button, deleting the key by holding, dark theme and motion, robustness, final leak scan.
module.exports = async function (E) {
  const { page, ok, ev } = E;
  const goTab = require('./nav.js')(page, 260);
  const wide = () => ev(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const reqs = async m => (await E.reqs()).filter(r => r.mode === m);
  const type = async t => { await page.fill('#ai-in', t); await page.keyboard.press('Enter'); };
  const leak = () => ev(k => {
    const hits = [], H = document.documentElement.outerHTML;
    if (H.includes(k)) hits.push('dom');
    for (const s of [localStorage, sessionStorage]) for (let i = 0; i < s.length; i++) { const n = s.key(i); if (n === '__fakeai') continue; if (String(s.getItem(n)).includes(k) || n.includes(k)) hits.push('storage:' + n); }
    try { if (JSON.stringify(D).includes(k)) hits.push('D'); } catch (e) { }
    try { if (JSON.stringify(AI._state).includes(k)) hits.push('AI._state'); } catch (e) { }
    try { if (JSON.stringify(window.__aiReqs).includes(k)) hits.push('requests'); } catch (e) { }
    [...document.querySelectorAll('input,textarea')].forEach(i => { if (String(i.value).includes(k)) hits.push('field:' + i.id); });
    return hits;
  }, E.KEY);
  // what the assistant block of the settings page says
  const st = () => ev(() => {
    const b = [...document.querySelectorAll('#app .swr b')].find(x => /^(شغّال|مو مفعّل)$/.test(x.textContent));
    const sw = document.getElementById('aicard');
    return b ? { t: b.textContent, sub: b.nextElementSibling.textContent, open: !!document.querySelector('#app [data-ax="open"]'), setup: !!document.querySelector('#app [data-ax="setup"]'), sw: sw && sw.getAttribute('aria-checked') } : null;
  });
  const monthCard = () => ev(() => { const c = document.querySelector('#app .ai-cd'); return c ? c.parentElement.innerText : ''; });

  // ---------- 1. the settings page ----------
  await E.wipe(); await E.ping('ok'); await E.delay(25); await E.mode('ok');
  await goTab('g', '#aicard'); await page.waitForSelector('#aicard');
  const s0 = await st();
  ok(s0 && s0.t === 'مو مفعّل' && /يحتاج مفتاح/.test(s0.sub) && !s0.open && s0.setup && s0.sw === 'true', 'settings, before set-up: says it is not on, asks for a key, offers the settings button only', s0);
  await page.click('#app [data-ax="setup"]'); await E.wait(200);
  const o0 = await E.state();
  ok(o0.open && o0.view === 'setup', 'the settings button opens the assistant on its set-up screen', o0);
  await E.enable(); await E.close(); await goTab('g', '#aicard'); await page.waitForSelector('#aicard');
  const s1 = await st();
  ok(s1 && s1.t === 'شغّال' && /المفتاح محفوظ ••••abcd/.test(s1.sub) && s1.open, 'settings, after set-up: on, shows only the last four characters, offers to open it', s1);
  await page.click('#app [data-ax="open"]'); await E.wait(200);
  ok((await E.state()).view === 'chat', 'the open button goes to the chat'); await E.close();
  // the card switch: off removes the Month card, on brings it back, and it is remembered after a restart
  await goTab('m'); ok((await monthCard()).includes('فتح المحادثة'), 'the Month card shows while the switch is on');
  await goTab('g', '#aicard'); await page.click('#aicard'); await E.wait(250);
  const sw1 = await ev(() => ({ checked: document.getElementById('aicard').getAttribute('aria-checked'), card: D.ai.card }));
  await goTab('m');
  ok(sw1.checked === 'false' && sw1.card === 0 && (await monthCard()) === '', 'switch off: the Month card is gone', sw1);
  await E.boot();
  ok((await ev(() => D.ai.card)) === 0 && (await monthCard()) === '', 'and stays off after a restart');
  await goTab('g', '#aicard'); await page.click('#aicard'); await E.wait(250); await goTab('m');
  ok((await ev(() => D.ai.card)) === 1 && (await monthCard()).includes('فتح المحادثة'), 'switch on again: the Month card is back');

  // ---------- 2. the analysis button on the Analysis page ----------
  await E.ready(); await E.delay(25); await E.mode('ok');
  const Q = await ev(() => AIC.ANALYZE_Q);
  await goTab('s'); await E.wait(200);
  const a0 = await ev(() => { const b = document.getElementById('aib'); return b ? { hidden: b.hidden, shown: b.offsetParent !== null } : null; });
  ok(a0 && !a0.hidden && a0.shown, 'inside the app the analysis button is visible', a0);
  await page.click('#aib'); await E.idle();
  const an1 = (await reqs('analysis'))[0], at1 = await E.turn(0), av1 = await E.state();
  ok(an1 && an1.msgs.length === 1 && an1.msgs[0].t === Q && an1.model === 'fast' && an1.ctx && an1.ctx.length > 100, 'it asks the assistant in analysis mode with the fixed question and her budget text', an1 && { n: an1.msgs.length, m: an1.model, ctx: (an1.ctx || '').length });
  ok(av1.open && av1.view === 'chat' && at1 && at1.mode === 'analysis' && at1.done && /ملخص: صرفك/.test(at1.a), 'the chat opens and shows the analysis answer', { av1, at1 });
  await type('وش أول خطوة أسويها؟'); await E.idle();
  const an2 = (await reqs('chat')).pop(), at2 = await E.turn(1);
  ok(an2 && an2.msgs.length === 3 && an2.msgs[0].t === Q && at2 && at2.mode === 'chat', 'the next question is an ordinary chat that remembers the analysis', an2 && an2.msgs.length);
  await E.close(); await goTab('s'); await page.click('#aib'); await E.idle();
  const av3 = await ev(() => ({ n: AI._state.convo.length, mode: AI._state.convo[0].mode }));
  ok((await reqs('analysis')).length === 2 && av3.n === 1 && av3.mode === 'analysis', 'pressing it again starts a fresh analysis, not a long conversation', av3);
  await E.close();
  // not set up yet: the button leads to the set-up screen and sends the analysis once she has enabled it
  await E.wipe(); await E.ping('ok'); await E.delay(25); await E.mode('ok');
  await goTab('s'); await page.click('#aib'); await E.wait(250);
  const n0 = await ev(() => ({ view: AI._state.view, after: AI._state.after && AI._state.after.mode, reqs: window.__aiReqs.length }));
  ok(n0.view === 'setup' && n0.after === 'analysis' && n0.reqs === 0, 'not set up: the button opens the set-up screen and asks nothing yet', n0);
  await page.fill('#ai-key', E.KEY); await page.check('#ai-ok'); await page.click('#ai-save');
  await page.waitForFunction(() => AI._state.view === 'chat', null, { timeout: 8000 }); await E.idle();
  const n1 = await ev(() => ({ n: AI._state.convo.length, mode: AI._state.convo[0] && AI._state.convo[0].mode, after: !!AI._state.after, done: AI._state.convo[0] && AI._state.convo[0].done }));
  ok((await reqs('ping')).length === 1 && (await reqs('analysis')).length === 1 && n1.n === 1 && n1.mode === 'analysis' && n1.done && !n1.after, 'once enabled, the analysis is sent by itself, exactly once', n1);
  await E.close();

  // ---------- 3. deleting the key by holding the button ----------
  await E.ready(); await E.delay(60); await E.mode('slow');
  await ev(() => AI.open('chat')); await E.wait(100); await type('اشرحي لي صرفي بالتفصيل'); await E.wait(350);
  ok((await E.state()).busy === 'chat' && (await ev(() => window.__aiLive())) === 1, 'a long answer is streaming');
  await ev(() => AI.open('setup')); await E.wait(200);
  const sel = '#ai-p [data-ax="delkey"]', box = async () => { const b = await (await page.$(sel)).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const alive = () => ev(() => ({ has: NAT.aiStatus().has, ok: D.ai.ok, busy: !!AI._state.busy, live: window.__aiLive() }));
  const hasHold = await ev(s => { const b = document.querySelector(s); return !!b && b.classList.contains('hold') && b.dataset.hold === '900'; }, sel);
  await page.click(sel); await E.wait(200);
  const t1 = await alive();
  ok(hasHold && t1.has && t1.ok === 1 && t1.busy, 'the delete button needs a long press: a plain tap does nothing', t1);
  let p = await box(); await page.mouse.move(p.x, p.y); await page.mouse.down(); await E.wait(500); await page.mouse.up(); await E.wait(200);
  const t2 = await alive();
  ok(t2.has && t2.ok === 1 && t2.busy, 'half a second is not enough either', t2);
  p = await box(); await page.mouse.move(p.x, p.y); await page.mouse.down(); await E.wait(1300); await page.mouse.up(); await E.wait(300);
  const t3 = await ev(() => ({ has: NAT.aiStatus().has, ok: D.ai.ok, busy: AI._state.busy, live: window.__aiLive(), convo: AI._state.convo.length, news: AI._state.news.status, msg: document.getElementById('ai-ms') && document.getElementById('ai-ms').textContent, view: AI._state.view, bubbles: document.querySelectorAll('#ai-p .ai-a').length }));
  ok(!t3.has && t3.ok === 0 && !t3.busy && t3.live === 0 && t3.convo === 0 && t3.news === 'idle' && t3.view === 'setup' && /انحذف المفتاح من جوالك/.test(t3.msg), 'a full hold deletes the key, stops the running answer and clears the chat and the news', t3);
  await E.wait(500);
  ok((await ev(() => AI._state.convo.length)) === 0 && (await ev(() => document.querySelectorAll('#ai-p .ai-a').length)) === 0, 'nothing from the cancelled answer arrives afterwards');
  await E.close(); await goTab('m');
  ok((await monthCard()).includes('تجربة المساعد'), 'the Month card is back to the invitation');
  await goTab('g', '#aicard'); const s2 = await st();
  ok(s2 && s2.t === 'مو مفعّل' && !s2.open, 'and the settings page says it is not on', s2);

  // ---------- 4. light and dark: text contrast on every screen of the panel ----------
  const scan = () => ev(() => {
    const parse = s => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const mix = (f, b, a) => ({ r: f.r * a + b.r * (1 - a), g: f.g * a + b.g * (1 - a), b: f.b * a + b.b * (1 - a) });
    const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
    const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const dark = /dark/.test(getComputedStyle(document.documentElement).colorScheme);
    const root = document.getElementById('ai-p'), out = { n: 0, grad: 0, bad: [], min: 99 };
    if (!document.getElementById('__still')) { const t = document.createElement('style'); t.id = '__still'; t.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.appendChild(t); }
    const texts = [...root.querySelectorAll('*')].filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
    for (const el of texts) {
      const stack = []; let op = 1;
      for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); stack.unshift({ bg: parse(cs.backgroundColor), img: cs.backgroundImage }); op *= +cs.opacity; }
      let cands = [dark ? { r: 18, g: 12, b: 34 } : { r: 255, g: 255, b: 255 }];
      for (const s of stack) {
        if (s.img && s.img !== 'none') { out.grad++; const cols = (s.img.match(/rgba?\([^)]+\)/g) || []).map(parse).filter(Boolean); if (cols.length) cands = cols.map(c => mix(c, cands[0], c.a)); }
        else if (s.bg && s.bg.a > 0) cands = cands.map(b => mix(s.bg, b, s.bg.a));
      }
      const fg = parse(getComputedStyle(el).color), size = parseFloat(getComputedStyle(el).fontSize);
      let worst = 99;
      for (const b of cands) worst = Math.min(worst, cr(mix(fg, b, fg.a * op), b));
      out.n++; out.min = Math.min(out.min, worst);
      if (worst < 4.5 && out.bad.length < 8) out.bad.push({ c: el.className || el.tagName, t: el.textContent.trim().slice(0, 22), r: +worst.toFixed(2), size });
    }
    out.min = +out.min.toFixed(2); return out;
  });
  await E.ready(); await E.delay(25); await E.mode('ok'); await ev(() => AI.open('chat')); await E.wait(120);
  await type('كم أقدر أصرف اليوم؟'); await E.idle(); await E.mode('e529'); await type('وش رأيك بصرفي؟'); await E.idle(); await E.mode('ok');
  const views = [['chat', 'chat'], ['learn', 'learn'], ['news', 'news'], ['setup', 'setup']];
  const scanAll = async tag => {
    for (const [v, n] of views) {
      await ev(v => AI.open(v), v); await E.wait(450);
      const r = await scan();
      ok(r.n > 5 && r.bad.length === 0, tag + ': the ' + n + ' screen has no text below 4.5:1 (' + r.n + ' texts, lowest ' + r.min + ')', r.bad);
      if (tag === 'dark') await E.shot('c2-dark-' + n);
    }
  };
  await scanAll('light');
  await ev(() => document.documentElement.setAttribute('data-theme', 'dark')); await E.wait(350);
  const pbg = await ev(() => getComputedStyle(document.getElementById('ai-p')).backgroundColor);
  ok(!/255, 255, 255/.test(pbg), 'dark: the panel really is dark', pbg);
  await scanAll('dark');
  await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
  await ev(() => document.documentElement.removeAttribute('data-theme')); await page.emulateMedia({ colorScheme: 'dark' }); await E.wait(350);
  const pbg2 = await ev(() => getComputedStyle(document.getElementById('ai-p')).backgroundColor);
  await ev(() => AI.open('chat')); await E.wait(300); const sysDark = await scan();
  ok(!/255, 255, 255/.test(pbg2) && sysDark.bad.length === 0, 'a phone set to dark mode (no choice made in the app) gets the dark panel with good contrast too', { pbg2, bad: sysDark.bad });
  await page.emulateMedia({ colorScheme: 'light' }); await ev(() => document.documentElement.setAttribute('data-theme', 'light')); await E.wait(200);

  // ---------- 4b. motion: the phone's reduced-motion setting and the app's own Motion switch ----------
  await E.boot(); await ev(() => AI.open('chat')); await E.wait(150);
  const anim = () => ev(() => { const g = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).animationName : null; }; return { u: g('#ai-p .ai-u'), a: g('#ai-p .ai-a'), dots: g('#ai-p .ai-dots i') }; });
  await E.delay(500); await type('سؤال للحركة'); await E.wait(200);
  const m0 = await anim();
  ok(/ai-in/.test(m0.u) && /ai-b/.test(m0.dots), 'by default the bubbles slide in and the three dots bounce while she waits', m0);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await E.wait(100);
  const m1 = await anim();
  ok(m1.u === 'none' && m1.dots === 'none', 'phone setting "reduce motion": the bubbles and the dots stand still', m1);
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await E.idle(); await E.delay(25);
  await ev(() => { D.mo = 0; save(); render(); }); await E.wait(200);
  const m2 = await ev(() => ({ nomo: document.body.classList.contains('nomo'), open: AI._state.open, u: getComputedStyle(document.querySelector('#ai-p .ai-u')).animationName }));
  ok(m2.nomo && m2.open && m2.u === 'none', 'the app\'s Motion switch off: the panel stays open and stops animating', m2);
  await ev(() => { D.mo = 1; save(); render(); }); await E.wait(150);
  ok((await ev(() => !document.body.classList.contains('nomo') && AI._state.open)), 'and turning Motion back on does not close it');

  // ---------- 5. robustness ----------
  await E.boot(); await E.delay(25); await E.mode('ok'); await ev(() => AI.open('chat')); await E.wait(120);
  await type('سؤال أول'); await E.idle();
  const snap = () => ev(() => JSON.stringify(AI._state.convo.map(t => [t.u, t.a, t.done, t.err, t.cost, t.stopped])));
  const before = await snap();
  const thrown = await ev(() => {
    const bad = [[999, 'd', 'x'], ['zz', 'x', '{}'], [null, 'e', '{'], [undefined, 'd', undefined], [1e9, 'x', 'not json'], [-1, 'e', '{"status":"x"}'], [{}, 'd', 'q'], [0, 'zzz', ''], [1, 'x', null], [2, 'e', '[]']];
    const last = window.__aiReqs[window.__aiReqs.length - 1].id;   // this one already finished: whatever arrives for it now is late
    bad.push([last, 'd', 'LATE'], [last, 'x', '{"stop":"end_turn","in":999999,"out":999999}'], [last, 'e', '{"status":500,"type":"api_error","message":"late","rid":null}']);
    const t = []; bad.forEach(a => { try { window.__aiEvt.apply(null, a); } catch (e) { t.push(String(e)); } }); return t;
  });
  await E.wait(250);
  ok(thrown.length === 0 && (await snap()) === before, 'strange or late events from the phone are ignored: nothing throws and nothing changes', thrown);

  // a double tap on send, and on the news button
  await E.delay(120); const nq = (await E.reqs()).length;
  await page.fill('#ai-in', 'ضغطة مزدوجة'); await page.dblclick('#ai-p [data-ax="send"]'); await E.wait(200);
  ok((await E.reqs()).length === nq + 1, 'a double tap on send asks only once');
  await E.idle(); const dt = await E.turn(-1);
  ok(dt.done && !dt.stopped && !dt.err && /حسب أرقامك/.test(dt.a), 'and the answer completes (two clicks in the same instant never reach the stop button)', dt);
  // a slower second tap does land on the stop button: nothing had arrived, so the question must come back, not vanish
  await E.delay(400); await page.fill('#ai-in', 'سؤال نزل بالغلط'); const pn = await ev(() => AI._state.convo.length);
  const bx = await (await page.$('#ai-ft [data-ax="send"]')).boundingBox(), cx = bx.x + bx.width / 2, cy = bx.y + bx.height / 2;
  await page.mouse.click(cx, cy); await E.wait(150); await page.mouse.click(cx, cy); await E.wait(250);
  const bk = await ev(() => ({ n: AI._state.convo.length, v: document.getElementById('ai-in').value, busy: !!AI._state.busy, live: window.__aiLive() }));
  ok(!bk.busy && bk.live === 0 && bk.v === 'سؤال نزل بالغلط' && bk.n === pn, 'a second tap a moment later stops it, and the question comes back into the box instead of being lost', bk);
  await E.delay(25);
  await E.delay(25); await ev(() => AI.open('news')); await E.wait(200); const nn = (await reqs('news')).length;
  await page.dblclick('#ai-p [data-ax="news"]');
  await page.waitForFunction(() => AI._state.news.status === 'done' || AI._state.news.status === 'error', null, { timeout: 8000 }); await E.wait(200);
  ok((await reqs('news')).length === nn + 1 && (await E.state()).news === 'done', 'a double tap on the news button asks once and the summary arrives');

  // the page redraws itself again and again while an answer streams
  await E.delay(40); await E.mode('slow'); await ev(() => AI.open('chat')); await E.wait(150); await type('رد طويل'); await E.wait(300);
  await ev(() => { window.__rr = 0; window.__riv = setInterval(() => { render(); window.__rr++; }, 60); }); await E.wait(1500);
  const mid = await ev(() => ({ rr: window.__rr, panels: document.querySelectorAll('#ai-p').length, open: AI._state.open, busy: !!AI._state.busy, inert: document.getElementById('app').inert === true }));
  await ev(() => clearInterval(window.__riv)); await E.idle(); const full = await E.turn(-1);
  ok(mid.rr > 10 && mid.panels === 1 && mid.open && mid.busy && mid.inert, 'the panel survives the page redrawing 20+ times while streaming', mid);
  ok(full.done && !full.err && (full.a.match(/كلمة\d+/g) || []).length === 150, 'and the whole answer still arrives, in order', { done: full.done, n: (full.a.match(/كلمة\d+/g) || []).length });
  await E.mode('ok'); await E.delay(25);

  // small and large screens, and one very long word with no spaces
  for (const [w, h] of [[320, 568], [820, 1180]]) {
    await page.setViewportSize({ width: w, height: h }); await E.wait(250);
    const r = [];
    for (const v of ['chat', 'learn', 'news', 'setup']) {
      await ev(v => AI.open(v), v); await E.wait(300);
      r.push([v, await ev(() => { const p = document.getElementById('ai-p'), b = document.getElementById('ai-bd'); return { p: p.scrollWidth - p.clientWidth, d: document.documentElement.scrollWidth - document.documentElement.clientWidth, b: b ? b.scrollWidth - b.clientWidth : 0 }; })]);
    }
    ok(r.every(([, m]) => m.p <= 0 && m.d <= 0 && m.b <= 0), w + ' px wide: none of the four screens scrolls sideways', r);
  }
  await page.setViewportSize({ width: 320, height: 568 }); await ev(() => AI.open('chat')); await E.wait(250);
  await page.fill('#ai-in', 'ا'.repeat(600)); await page.keyboard.press('Enter'); await E.idle();
  const lw = await ev(() => { const us = document.querySelectorAll('#ai-p .ai-u'), u = us[us.length - 1].getBoundingClientRect(), c = document.getElementById('ai-in').getBoundingClientRect(), p = document.getElementById('ai-p'); return { l: Math.round(u.left), r: Math.round(u.right), vw: innerWidth, side: p.scrollWidth - p.clientWidth, composerBottom: Math.round(c.bottom), vh: innerHeight }; });
  ok(lw.l >= 0 && lw.r <= lw.vw && lw.side <= 0 && lw.composerBottom <= lw.vh, 'a 600-letter word wraps inside the bubble on a 320 px phone, and the text box stays on screen', lw);
  await page.setViewportSize({ width: 390, height: 844 }); await E.wait(250); await E.close();

  // ---------- 6. the key never left the fake phone, in any of the above ----------
  ok((await leak()).length === 0, 'the key is nowhere in the page, her data, the assistant or any request, after all of it', await leak());
};
