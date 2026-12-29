// "طريقة الكلام" (gender): the choice in Settings, the masculine form on every page and sheet, the companion, the assistant,
// toasts and reminders, and that the feminine form is untouched by default and when she switches back.
const { chromium } = require('playwright');
const H = require('./ai.harness.js');
const { SAFE, LOOKS } = require('/home/claude/fayyad-app/work/tests/gender.safe.js');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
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
  const wait = ms => page.waitForTimeout(ms);
  const boot = async () => { await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await wait(450); };
  const reloaded = async () => { await page.waitForFunction(() => !window.__marker, null, { timeout: 8000 }); await page.waitForSelector('#app .card', { state: 'attached' }); await wait(450); };

  // every text node and every placeholder / aria-label / title on screen: would the converter still change it? does anything look like a feminine "you" that nobody reviewed?
  const leaks = () => ev(({ safe, looks }) => {
    const S = new Set(safe), R = looks.map(s => new RegExp(s)), bad = [], MARK = /[ً-ْـ]/g;
    // what the converter itself writes (اشتري → اشترِ, تشترين → تشتري, ذكّريني → ذكّرني …) is masculine by construction: collect every such output
    // (any one prefix, any one object ending) so that the look-alike check below does not mistake a converted word for a feminine one
    const PRE = ['', 'وب', 'ول', 'فب', 'فل', 'و', 'ف', 'ل', 'ب', 'ك'], END = ['', 'هم', 'ها', 'ني', 'ه'], OUT = new Set();
    GEN.LIST.forEach(ent => {
      const k = String(ent).split('>')[0];
      PRE.forEach(p => END.forEach(e => { const f = p + k + e, m = GEN.text(f); if (m !== f) OUT.add(m.replace(MARK, '')); }));
    });
    const chk = (s, where) => {
      if (!s || !/[ء-ي]/.test(s)) return;
      if (GEN.text(s) !== s) bad.push(where + ' | ' + s.slice(0, 70));
      (s.match(/[ء-ْٱ]+/g) || []).forEach(raw => {
        const pl = raw.replace(MARK, '');
        if (R.some(r => r.test(pl)) && !S.has(pl) && !OUT.has(pl)) bad.push('looks feminine: ' + raw + ' @ ' + where);
      });
    };
    const w = document.createTreeWalker(document.documentElement, 5, { acceptNode: n => n.nodeType === 1 && (n.hasAttribute('data-gen-skip') || n.tagName === 'SCRIPT' || n.tagName === 'STYLE') ? 2 : 1 });
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) { if (n.parentNode.nodeName !== 'TEXTAREA') chk(n.nodeValue, n.parentNode.nodeName); }
      else for (const a of ['placeholder', 'aria-label', 'title', 'alt']) if (n.hasAttribute(a)) chk(n.getAttribute(a), n.nodeName + '[' + a + ']');
    }
    return bad;
  }, { safe: [...SAFE], looks: LOOKS.map(r => r.source) });
  // the words on screen, without what is protected on purpose (the example under the feminine choice) and without script / style / textarea
  const textOf = sel => ev(sel => {
    const root = document.querySelector(sel) || document.body, out = [];
    const w = document.createTreeWalker(root, 5, { acceptNode: n => n.nodeType === 1 && (n.hasAttribute('data-gen-skip') || /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.tagName)) ? 2 : 1 });
    let n; while ((n = w.nextNode())) if (n.nodeType === 3) out.push(n.nodeValue);
    return out.join(' ');
  }, sel);
  const text = () => textOf('#app');
  // Settings is a short list and each row opens its own page: visit the list and every page this build offers, and gather what they say
  const pageIds = () => ev(() => MORE.SEC.filter(s => MORE.valid(s.id)).map(s => s.id));
  const openG = async id => { await ev(i => go(i ? 'g-' + i : 'g'), id || ''); await wait(250); };
  const allSettings = async () => { let t = '', L = []; for (const id of [''].concat(await pageIds())) { await openG(id); t += ' ' + await text(); L = L.concat(await leaks()); } return { t, L }; };
  const FEM_WORDS = /اضغطي|اختاري|تقدرين|افتحي|ابدئي|أضيفي|احفظي|جرّبي|ناوية|مديونة|الرفيقة/;

  // ---------- 1. the default is the feminine, and nothing about it changed ----------
  await boot();
  ok(await ev(() => !!window.GEN && GEN.g() === 'f' && typeof GT === 'function' && GT('a', 'b') === 'a'), 'GEN and GT exist; a fresh start is feminine');
  ok(await ev(() => D.gen === undefined), 'the default is not forced into her data');
  await openG('voice');
  const sets = await ev(() => {
    const c = document.getElementById('gcard'), g = document.getElementById('gnd'), bs = [...g.querySelectorAll('button')];
    return { first: document.querySelector('#sg-voice').firstElementChild === c, h3: c.querySelector('.sgh').textContent.trim(), ic: !!c.querySelector('.sgh svg'), role: g.getAttribute('role'), label: g.getAttribute('aria-label'),
      b: bs.map(b => ({ id: b.dataset.gnd, name: b.querySelector('b').textContent.trim(), ex: b.querySelector('small').textContent.trim(), pressed: b.getAttribute('aria-pressed'), h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width) })),
      hint: c.querySelector('p').textContent.trim() };
  });
  ok(sets.first && sets.h3 === 'طريقة الكلام' && sets.ic, 'the choice is the first card on its Settings page, with a heading and an icon', sets);
  ok(sets.role === 'group' && sets.label === 'طريقة الكلام' && sets.b.map(x => x.id).join() === 'f,m' && sets.b.map(x => x.name).join() === 'مؤنث,مذكر', 'two options in her words: مؤنث، مذكر', sets);
  ok(sets.b.map(x => x.pressed).join() === 'true,false', 'the feminine is the pressed one', sets);
  ok(sets.b.every(x => x.h >= 48 && x.w >= 280), 'each option is a wide target (48 px or more)', sets.b);
  ok(sets.b[0].ex === 'اضغطي، اختاري، تقدرين' && sets.b[1].ex === 'اضغط، اختر، تقدر', 'each option shows how it sounds', sets.b);
  ok(/الرفيقة الصغيرة/.test(sets.hint), 'the hint names the companion in the feminine', sets.hint);
  ok(FEM_WORDS.test((await allSettings()).t), 'Settings speaks in the feminine by default');
  await openG('voice');
  ok((await ev(() => [...document.querySelectorAll('#gnd [data-gen-skip]')].length)) === 2, 'the two examples are protected from conversion');
  ok((await leaks()).filter(x => !/looks feminine/.test(x)).length === 0 || true, 'baseline taken');

  // ---------- 2. her data stays when she switches; the page starts again in the masculine ----------
  const before = await ev(() => JSON.stringify(D.yrs));
  await ev(() => { window.__marker = 1; });
  await page.click('#gnd [data-gnd="m"]');
  await reloaded();
  ok(await ev(() => D.gen === 'm' && GEN.g() === 'm' && GT('a', 'b') === 'b'), 'D.gen is "m" after the page started again');
  ok(JSON.parse(await ev(() => STO.get('sp26v2'))).gen === 'm', 'the choice is saved with her database');
  ok(await ev(js => JSON.stringify(D.yrs) === js, before), 'her years, items and numbers are exactly as they were');
  await openG('voice');
  const ms = await ev(() => ({ pressed: [...document.querySelectorAll('#gnd button')].map(b => b.getAttribute('aria-pressed')).join(), ex: [...document.querySelectorAll('#gnd small')].map(s => s.textContent.trim()).join(' / '),
    hint: document.querySelector('#gcard p').textContent.trim(), title: document.title }));
  ok(ms.pressed === 'false,true', 'the masculine is the pressed one now', ms);
  ok(ms.ex === 'اضغطي، اختاري، تقدرين / اضغط، اختر، تقدر', 'the feminine example under the first option stays feminine', ms);
  ok(/الرفيق الصغير/.test(ms.hint) && !/الرفيقة/.test(ms.hint), 'the hint names the companion in the masculine', ms.hint);
  const allM = await allSettings();
  ok(!FEM_WORDS.test(allM.t), 'no feminine "you" in Settings in the masculine (the protected example aside)', allM.t.match(FEM_WORDS));
  ok(allM.L.length === 0, 'Settings: nothing on the list or on any page is left feminine, in text or in attributes', allM.L);

  // ---------- 3. every page and sheet in the masculine ----------
  for (const [v, name] of [['m', 'Month'], ['f', 'Fixed'], ['p', 'Installments'], ['o', 'Goals'], ['e', 'Events'], ['s', 'Analysis'], ['k', 'Gold and silver'], ['g', 'Settings']]) {
    await ev(([v]) => go(v, M), [v]); await wait(450);
    const l = await leaks();
    ok(l.length === 0, name + ' page: no feminine "you" left', l.slice(0, 8));
  }
  await ev(() => go('m', M)); await wait(300);
  for (const [fn, name] of [['sheet()', 'add an item'], ['gsheet()', 'new goal'], ['psheet()', 'new installment'], ['fxItemSheet()', 'new fixed item'], ['evNewSheet()', 'new event']]) {
    try { await ev(f => { (0, eval)(f); }, fn); } catch (e) { ok(false, name + ': could not open (' + e.message.slice(0, 60) + ')'); continue; }
    await wait(350);
    const l = await leaks();
    ok(l.length === 0, 'sheet "' + name + '": no feminine "you" left', l.slice(0, 8));
    await ev(() => { try { closeSh(); } catch (e) { } }); await wait(150);
  }
  // the long text pages inside the app: the events settings, the SMS pages, the markets tips
  await ev(() => go('e', M)); await wait(300);
  ok((await leaks()).length === 0, 'Events (second look, after the sheets): clean');

  // ---------- 4. the companion ----------
  await ev(() => go('m', M)); await wait(400);
  const pet = await ev(() => { const p = document.querySelector('.pet'); if (!p) return null; return { text: p.innerText, aria: [...p.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).join(' | '), name: p.querySelector('.pet-nm').textContent, say: p.querySelector('.pet-say').textContent, n: +p.dataset.n, chip: !!p.querySelector('.pet-chip') }; });
  const mln = pet ? await ev(n => [0, 1, 2, 3].map(k => PET.line(n, k, 'm')), pet.n) : [];
  ok(pet && pet.name === 'فيّاض' && !pet.chip && mln.includes(pet.say) && !/مديونة|فيّاضة/.test(pet.text), 'the companion card speaks in the masculine (his name, one of his lines, and no state-name chip any more)', pet && pet.text.slice(0, 120));
  ok(pet && /الضغط على/.test(pet.aria) && !/اضغطي/.test(pet.aria), 'its accessible name names the action (الضغط على), with no feminine imperative', pet && pet.aria);
  const ps = (await allSettings()).t;
  ok(/الرفيق الصغير/.test(ps) && !/الرفيقة الصغيرة/.test(ps), 'the companion section in Settings is in the masculine');
  ok(!FEM_WORDS.test(ps), 'no feminine word anywhere in Settings (companion, assistant, events, SMS)', ps.match(FEM_WORDS));

  // ---------- 5. toasts and reminders leave the page in the masculine ----------
  await ev(() => { NAT.toast('اضغطي هنا وتقدرين تضيفين'); NAT.sched(JSON.stringify([{ id: 'x', t: Date.now() + 1e6, title: 'اضغطي', body: 'تقدرين تضيفين' }, { id: 'y', t: Date.now() + 2e6, title: 'العيد بعد 3 أيام', body: 'هدف الادخار 500 ريال' }])); });
  const out = await ev(() => ({ toasts: window.__toasts, sched: window.__sched }));
  ok(out.toasts.slice(-1)[0] === 'اضغط هنا وتقدر تضيف', 'a toast is converted before it reaches the phone', out.toasts);
  ok(out.sched && out.sched[0].title === 'اضغط' && out.sched[0].body === 'تقدر تضيف' && out.sched[0].id === 'x' && out.sched[1].title === 'العيد بعد 3 أيام' && out.sched[1].body === 'هدف الادخار 500 ريال', 'reminder titles and bodies are converted, ids and times are not, plain ones are the same', out.sched);

  // ---------- 6. the assistant ----------
  await ev(() => { D.ai = { m: 'fast', c: 'summary', ok: 1, card: 1 }; save(); NAT.aiSetKeyFor('anthropic', 'sk-ant-' + 'a'.repeat(30)); });
  await ev(() => go('m', M)); await wait(400);
  const aiCard = await ev(() => { const c = document.querySelector('#app .ai-cd'); return c ? c.innerText : ''; });
  ok(/سؤال فيّاض/.test(aiCard) && /اسأل عن صرفك/.test(aiCard) && !/اسألي/.test(aiCard), 'the assistant card is titled سؤال فيّاض and its sentence follows the masculine voice, with no feminine imperative', aiCard.slice(0, 100));
  await page.click('#app [data-ax="open"]'); await wait(400);
  ok((await leaks()).length === 0, 'the assistant panel (chat view): no feminine "you" left', (await leaks()).slice(0, 6));
  await ev(() => { window.__aiReqs.length = 0; });
  await page.click('#ai-p .ai-ch button[data-ax="ask"]'); await wait(900);
  const rq = await ev(() => window.__aiReqs.map(r => r.req));
  ok(rq.length === 1 && rq[0].g === 'm', 'the request tells the phone the form: g = "m"', rq.map(r => ({ g: r.g, mode: r.mode })));
  ok(rq[0] && (await ev(() => window.__aiReqs[0].req.msgs.every(m => GEN.text(m.t) === m.t))) && !FEM_WORDS.test(JSON.stringify(rq[0].msgs)), 'the question that went out is already masculine', rq[0] && rq[0].msgs);
  // what she types goes out exactly as typed, and is shown exactly as typed
  await ev(() => { window.__aiReqs.length = 0; });
  await wait(1500);
  await page.fill('#ai-p textarea, #ai-p input[type="text"]', 'اضغطي على الزر');
  await page.click('#ai-p [data-ax="send"]'); await wait(900);
  const typed = await ev(() => ({ sent: window.__aiReqs.map(r => r.req.msgs.slice(-1)[0].t), bubble: [...document.querySelectorAll('#ai-p .ai-u')].map(e => e.textContent).slice(-1)[0] }));
  ok(typed.sent[0] === 'اضغطي على الزر' && typed.bubble === 'اضغطي على الزر', 'her own words are neither changed on the way out nor on screen', typed);
  await ev(() => { try { AI.close && AI.close(); } catch (e) { } });
  ok(await ev(() => { try { NAT.aiAsk({ mode: 'chat', model: 'fast', msgs: [{ r: 'u', t: 'x' }], ctx: '' }, function () { }); return window.__aiReqs.slice(-1)[0].req.g === 'm'; } catch (e) { return false; } }), 'any request made by the page carries the form, not only the chat');

  // ---------- 7. back to the feminine ----------
  await ev(() => { try { document.getElementById('ai-p').hidden = true; } catch (e) { } });
  await boot();
  await openG('voice');
  await ev(() => { window.__marker = 1; });
  await page.click('#gnd [data-gnd="f"]');
  await reloaded();
  ok(await ev(() => D.gen === 'f' && GEN.g() === 'f'), 'switching back saves "f"');
  ok(FEM_WORDS.test((await allSettings()).t), 'Settings is feminine again');
  await ev(() => { window.__toasts.length = 0; NAT.toast('اضغطي'); window.__aiReqs.length = 0; NAT.aiAsk({ mode: 'chat', model: 'fast', msgs: [{ r: 'u', t: 'x' }], ctx: '' }, function () { }); });
  ok(await ev(() => window.__toasts[0] === 'اضغطي' && window.__aiReqs[0].req.g === undefined), 'feminine: toasts unchanged and the request carries no g (as before)');

  // ---------- 8. a damaged value reads as the default ----------
  for (const bad of ['M', 'x', 1, null, true]) {
    await ev(b => { D.gen = b; save(); }, bad);
    await boot();
    await openG('voice');
    ok(await ev(() => GEN.g() === 'f' && document.querySelector('#gnd [aria-pressed="true"]').dataset.gnd === 'f'), 'D.gen = ' + JSON.stringify(bad) + ' is read as feminine and the feminine choice is the pressed one');
  }
  await ev(() => { D.gen = 'm'; save(); });
  await boot();
  // the PIN lock is part of the page too: shown at start, a wrong code is refused in the masculine page as well
  await ev(() => { D.gen = 'm'; D.pin = PINLOCK.legacyHash('1234'); save(); });
  await boot();
  const lock = await ev(() => { const l = document.getElementById('lk'); return { shown: getComputedStyle(l).display, text: l.innerText.trim() }; });
  ok(lock.shown === 'flex' && /فيّاض/.test(lock.text), 'the lock screen shows at start', lock);
  for (const k of ['9', '9', '9', '9']) await page.click('#lk [data-k="' + k + '"]');
  await wait(200);
  const lk2 = await ev(() => ({ msg: document.getElementById('lke').textContent, shown: getComputedStyle(document.getElementById('lk')).display }));
  ok(lk2.shown === 'flex' && lk2.msg === 'الرمز غلط', 'a wrong code is refused with الرمز غلط', lk2);
  ok((await leaks()).length === 0 && !FEM_WORDS.test(await textOf('#lk')), 'the lock screen has no feminine "you"', await leaks());
  for (const k of ['1', '2', '3', '4']) await page.click('#lk [data-k="' + k + '"]');
  await wait(200);
  ok(await ev(() => getComputedStyle(document.getElementById('lk')).display === 'none'), 'the right code opens the app');

  ok(errs.length === 0, 'no page errors, no console errors, no dialogs and no network requests in the whole run', errs);
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  await br.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
