// Part A: the card, the set-up screen, consent, the key (checked once, never kept by the page).
module.exports = async function (E) {
  const { page, ok, ev } = E;
  const msg = () => ev(() => { const m = document.getElementById('ai-ms'); return { t: m.textContent, bad: m.classList.contains('bad') }; });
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

  // ---------- 1. first run ----------
  await E.fresh();
  const first = await ev(() => ({ ai: typeof window.AI, na: NAT.aiStatus().na, has: NAT.aiStatus().has, cfg: D.ai || null,
    cards: [...document.querySelectorAll('#app .card')].map(c => (c.querySelector('h3') || {}).textContent || '').map(t => t.trim()),
    btn: (document.querySelector('#app [data-ax="open"]') || {}).textContent, chips: document.querySelectorAll('#app .ai-ch button').length, panel: !!document.getElementById('ai-p') }));
  ok(first.ai === 'object' && !first.na && !first.has, 'first run: the assistant is there inside the app and no key is saved', first);
  ok(first.cards.includes('سؤال فيّاض') && /تجربة المساعد/.test(first.btn) && first.chips === 0, 'the Month card invites her to try it, with no question chips yet', first);
  ok(!first.panel, 'the panel is not built until she opens it');
  const cardCss = await ev(() => { const b = document.querySelector('#app .ai-cd .ai-bd'); const s = b && getComputedStyle(b); return s && { w: s.width, r: s.borderRadius, d: s.display }; });
  ok(cardCss && cardCss.w === '48px' && cardCss.d === 'grid', 'the card is styled before the panel ever opens', cardCss);
  ok((await ev(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'no sideways scroll on the Month page with the card');

  // ---------- 2. opening it ----------
  await page.click('#app [data-ax="open"]'); await E.wait(300);
  const o1 = await ev(() => { const p = document.getElementById('ai-p'), i = document.getElementById('ai-key');
    return { hidden: p.hidden, role: p.getAttribute('role'), modal: p.getAttribute('aria-modal'), view: AI._state.view, appInert: document.getElementById('app').inert, navInert: document.querySelector('nav').inert,
      focusIn: p.contains(document.activeElement), title: document.getElementById('ai-tt').textContent, tabsHidden: document.getElementById('ai-tb').hidden, gear: document.getElementById('ai-gr').style.visibility,
      footHidden: document.getElementById('ai-ft').hidden, input: i && { type: i.type, ac: i.autocomplete, sp: i.spellcheck, v: i.value }, back: !!p.querySelector('.ai-bk') }; });
  ok(!o1.hidden && o1.role === 'dialog' && o1.modal === 'true', 'tapping the card opens a modal dialog', o1);
  ok(o1.view === 'setup' && o1.title === 'إعدادات المساعد' && o1.tabsHidden && o1.gear === 'hidden' && o1.footHidden && !o1.back, 'without a key it lands on set-up: no tabs, no composer, no gear, no back link', o1);
  ok(o1.appInert === true && o1.navInert === true && o1.focusIn, 'the page behind is inert and the focus moved into the dialog', o1);
  ok(o1.input && o1.input.type === 'password' && o1.input.ac === 'off' && o1.input.sp === false, 'the key box is a password field with autofill and spell-check off', o1.input);
  await page.click('#ai-p [data-ax="reveal"]');
  ok(await ev(() => document.getElementById('ai-key').type) === 'text', 'the eye shows the key');
  await page.click('#ai-p [data-ax="reveal"]');
  ok(await ev(() => document.getElementById('ai-key').type) === 'password', 'and hides it again');
  await page.click('#ai-p [data-ax="getkey"]');
  ok(await ev(() => window.__opened) === 'https://platform.claude.com/keys/api-keys', 'the button opens the official Anthropic keys page');
  await E.shot('a-setup-first');

  // ---------- 3. what the screen refuses ----------
  await page.click('#ai-save'); let m = await msg();
  ok(m.bad && /الموافقة/.test(m.t), 'saving without the consent tick says so', m);
  await page.check('#ai-ok'); await page.click('#ai-save'); m = await msg();
  ok(m.bad && /الصقي المفتاح/.test(m.t), 'consent but no key: asks for the key', m);
  await page.fill('#ai-key', 'not a key'); await page.click('#ai-save'); m = await msg();
  ok(m.bad && /sk-ant-/.test(m.t) && (await ev(() => document.getElementById('ai-key').value)) === 'not a key', 'a wrong shape is refused, the right shape is shown, and what she typed stays so she can fix it', m);
  await ev(() => sessionStorage.setItem('__aiSetFail', '1')); await page.fill('#ai-key', E.KEY); await page.click('#ai-save'); m = await msg();
  ok(m.bad && /ما قدرنا نحفظ/.test(m.t) && !(await ev(() => NAT.aiStatus().has)), 'a phone that cannot store the key says so and keeps nothing', m);
  await ev(() => sessionStorage.removeItem('__aiSetFail'));
  ok((await E.reqs()).length === 0 && !(await ev(() => (D.ai || {}).ok)), 'none of those attempts sent a request or saved consent');

  // ---------- 4. Anthropic says the key is wrong: it is thrown away ----------
  await E.ping('e401'); await page.fill('#ai-key', E.KEY); await page.click('#ai-save');
  await page.waitForFunction(() => !AI._state.busy, null, { timeout: 5000 }); await E.wait(120);
  m = await msg();
  const s401 = await ev(() => ({ has: NAT.aiStatus().has, ok: (D.ai || {}).ok, view: AI._state.view, input: !!document.getElementById('ai-key'), v: (document.getElementById('ai-key') || {}).value }));
  ok(m.bad && /رفض/.test(m.t) && !s401.has && !s401.ok && s401.input && s401.v === '', 'Anthropic rejecting the key: deleted from the phone, no consent saved, empty box back', { m, s401 });
  const rq = await E.reqs();
  ok(rq.length === 1 && rq[0].mode === 'ping' && rq[0].model === 'fast' && rq[0].msgs.length === 0 && rq[0].ctx === '', 'the check is a tiny ping on the cheap model with no question and none of her data', rq);

  // ---------- 5. no credit: the key is fine, the assistant stays off ----------
  await E.ping('e402'); await page.fill('#ai-key', E.KEY); await page.check('#ai-ok'); await page.click('#ai-save');
  await page.waitForFunction(() => !AI._state.busy, null, { timeout: 5000 }); await E.wait(120);
  m = await msg();
  const s402 = await ev(() => ({ has: NAT.aiStatus().has, ok: (D.ai || {}).ok, input: !!document.getElementById('ai-key'), hint: document.querySelector('#ai-p b[dir=ltr]') && document.querySelector('#ai-p b[dir=ltr]').textContent,
    tick: document.getElementById('ai-ok') && document.getElementById('ai-ok').checked, saveBtn: (document.getElementById('ai-save') || {}).textContent, dis: (document.getElementById('ai-save') || {}).disabled }));
  ok(m.bad && /الرصيد|الفوترة/.test(m.t) && s402.has && !s402.ok, 'no credit: key kept, assistant still off, message points at billing', { m, s402 });
  ok(!s402.input && s402.hint === '••••abcd' && s402.tick === true && s402.saveBtn === 'تفعيل المساعد' && s402.dis === false, 'the screen now shows the saved key, keeps her consent tick, and offers "enable" (no new key needed)', s402);
  await E.shot('a-setup-nocredit');

  // ---------- 6. a network failure, then success ----------
  await E.ping('net'); await page.click('#ai-save');
  await page.waitForFunction(() => !AI._state.busy, null, { timeout: 5000 }); await E.wait(100);
  m = await msg();
  ok(m.bad && /الاتصال|الإنترنت/.test(m.t) && (await ev(() => NAT.aiStatus().has)) && !(await ev(() => (D.ai || {}).ok)), 'offline during the check: key kept, nothing enabled, tells her to check the internet', m);
  await E.ping('ok'); await page.click('#ai-save');
  await page.waitForFunction(() => AI._state.view === 'chat' && !AI._state.busy, null, { timeout: 8000 }); await E.wait(200);
  const on = await ev(() => ({ cfg: JSON.parse(JSON.stringify(D.ai)), has: NAT.aiStatus().has, view: AI._state.view, tabs: document.querySelectorAll('#ai-tb [role=tab]').length, foot: !document.getElementById('ai-ft').hidden,
    gear: document.getElementById('ai-gr').style.visibility, chips: document.querySelectorAll('#ai-p .ai-ch button').length, title: document.getElementById('ai-tt').textContent, sub: document.getElementById('ai-st').textContent,
    cardChips: document.querySelectorAll('#app .ai-ch button').length, cardBtn: (document.querySelector('#app [data-ax="open"]') || {}).textContent }));
  ok(on.cfg.ok === 1 && on.cfg.c === 'summary' && on.cfg.m === 'fast' && on.cfg.card === 1 && on.has, 'enabled: consent saved with the defaults (summary level, fast model, card on)', on);
  ok(on.view === 'chat' && on.tabs === 3 && on.foot && on.gear !== 'hidden' && on.chips === 5 && on.title === 'مساعد فيّاض' && /ملخص/.test(on.sub), 'it opens the chat: 3 tabs, composer, 5 starter questions, subtitle says what she shares', on);
  ok(on.cardChips === 3 && /فتح المحادثة/.test(on.cardBtn), 'the Month card turns into 3 question chips and an open-chat button', on);
  const pings = (await E.reqs()).filter(r => r.mode === 'ping').length;
  ok(pings === 4 && (await E.reqs()).every(r => r.mode === 'ping' && r.ctx === ''), 'four checks reached the phone (rejected, no credit, offline, ok) and none carried a question or her data', pings);
  await E.shot('a-chat-ready');

  // ---------- 7. the key is nowhere in the page ----------
  ok((await leak()).length === 0, 'the key is not in the DOM, storage, her data, the assistant state or any request', await leak());
  await page.reload(); await page.waitForSelector('#app .card'); await E.wait(500);
  const rel = await ev(() => ({ cfg: D.ai, has: NAT.aiStatus().has, chips: document.querySelectorAll('#app .ai-ch button').length }));
  ok(rel.cfg && rel.cfg.ok === 1 && rel.has && rel.chips === 3, 'after a restart the choices and the (phone-side) key are still there', rel);
  ok((await leak()).length === 0, 'and still not in the page after the restart');

  // ---------- 8. outside the app (a plain browser) it stays out of the way ----------
  const plain = await E.ctx.browser().newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  const pp = await plain.newPage(); await pp.clock.setFixedTime(new Date(E.H.NOW));
  const perrs = []; pp.on('pageerror', e => perrs.push(e.message));
  await pp.goto(E.H.PAGE); await pp.waitForSelector('#app .card'); await pp.waitForTimeout(500);
  const pl = await pp.evaluate(() => ({ na: NAT.aiStatus().na, cards: [...document.querySelectorAll('#app .card h3')].map(h => h.textContent).filter(t => /اسألي|المساعد/.test(t)), aib: (document.getElementById('aib') || {}).hidden, ai: typeof window.AI }));
  ok(pl.ai === 'object' && pl.na === true && pl.cards.length === 0, 'in a plain browser: no assistant card', pl);
  await pp.evaluate(() => go('g')); await pp.waitForTimeout(250);
  ok((await pp.evaluate(() => /المساعد الذكي/.test(document.getElementById('app').innerText))) === false, 'and no assistant row in the settings list');
  await pp.evaluate(() => go('g-ai')); await pp.waitForTimeout(250);
  ok((await pp.evaluate(() => /المساعد الذكي/.test(document.getElementById('app').innerText) && !!document.getElementById('aicard'))) === false, 'and an address that names the assistant page shows no assistant section');
  ok(perrs.length === 0, 'and no errors there', perrs);
  await plain.close();
};
