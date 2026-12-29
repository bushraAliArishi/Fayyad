// Part P: several services (Claude, ChatGPT, Gemini). Choosing one, a key that belongs to another service, adding a second and a third,
// the order, the fallback when one does not answer, changing / trying / deleting one, the old single-key save, layout and contrast,
// and that no key reaches the page.
module.exports = async function (E) {
  const { page, ok, ev } = E;
  const K = E.KEYS, ALL = Object.values(K);
  const type = async t => { await page.fill('#ai-in', t); await page.keyboard.press('Enter'); };
  const msg = () => ev(() => { const m = document.getElementById('ai-ms'); return m ? { t: m.textContent, bad: m.classList.contains('bad') } : null; });
  const leak = () => ev(keys => {
    const hits = [], H = document.documentElement.outerHTML;
    for (const k of keys) {
      if (H.includes(k)) hits.push('dom');
      for (const s of [localStorage, sessionStorage]) for (let i = 0; i < s.length; i++) { const n = s.key(i); if (n === '__fakeai') continue; if (String(s.getItem(n)).includes(k) || n.includes(k)) hits.push('storage:' + n); }
      try { if (JSON.stringify(D).includes(k)) hits.push('D'); } catch (e) { }
      try { if (JSON.stringify(AI._state).includes(k)) hits.push('AI._state'); } catch (e) { }
      try { if (JSON.stringify(window.__aiReqs).includes(k)) hits.push('requests'); } catch (e) { }
      [...document.querySelectorAll('input,textarea')].forEach(i => { if (String(i.value).includes(k)) hits.push('field:' + i.id); });
    }
    return hits;
  }, ALL);
  const rows = () => ev(() => [...document.querySelectorAll('#ai-p .ai-row')].map(r => {
    const pill = r.querySelector('.ai-pill'), up = r.querySelector('[data-ax="up"]'), dn = r.querySelector('[data-ax="down"]');
    return { n: r.querySelector('.ai-rh b').textContent, pos: (r.querySelector('.ai-pos') || {}).textContent || '', on: pill.classList.contains('on'), pill: pill.textContent,
      hint: r.querySelector('.ai-rm b').textContent, rm: r.querySelector('.ai-rm').textContent, up: up ? !up.disabled : null, dn: dn ? !dn.disabled : null,
      acts: [...r.querySelectorAll('.ai-ra [data-ax]')].map(b => b.getAttribute('data-ax')).filter(x => x !== 'up' && x !== 'down'), label: r.getAttribute('aria-label') };
  }));
  const names = async () => (await rows()).map(r => r.n).join('>');
  const order = () => ev(() => (D.ai.pv || []).join('>'));
  const okp = () => ev(() => (D.ai.okp || []).join('>'));
  const lastTurn = () => ev(() => { const t = AI._state.convo[AI._state.convo.length - 1]; return t && { a: t.a, pv: t.pv, np: t.np, sw: t.sw || [], cost: t.cost, stop: t.stop, err: t.err, done: t.done, stopped: t.stopped }; });
  const lastDom = () => ev(() => {
    const a = [...document.querySelectorAll('#ai-p .ai-a')].pop(); if (!a) return null;
    const s = a.querySelector('.ai-sw'), mt = a.querySelector('.ai-mt'), er = a.querySelector('.ai-er');
    return { sw: s ? s.innerText.split('\n').map(x => x.trim()).filter(Boolean) : [], swRole: s && s.getAttribute('role'), mt: mt ? mt.innerText : '', costTitle: mt && mt.querySelector('[title]') ? mt.querySelector('[title]').getAttribute('title') : '',
      er: er && { role: er.getAttribute('role'), head: er.firstElementChild.textContent, li: [...er.querySelectorAll('li')].map(x => x.textContent), btn: [...er.querySelectorAll('[data-ax]')].map(b => b.getAttribute('data-ax')) } };
  });
  const status = () => ev(() => JSON.parse(JSON.stringify(NAT.aiStatus().pv)));
  const wide = () => ev(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  // where the result line sits (under the list when no key box is open, under the save button when one is) and whether she can see it
  const where = () => ev(() => {
    const m = document.getElementById('ai-ms'), bd = document.getElementById('ai-bd'), r = m.getBoundingClientRect(), q = bd.getBoundingClientRect();
    const svc = document.querySelector('#ai-p .ai-svc'), save = document.getElementById('ai-save');
    return { seen: r.top >= q.top - 0.5 && r.bottom <= q.bottom + 0.5, afterRows: !!svc && !!(m.compareDocumentPosition(svc) & Node.DOCUMENT_POSITION_PRECEDING), inListCard: !!(svc && m.closest('.card') === svc.closest('.card')),
      afterSave: !!save && !!(save.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING), text: m.textContent };
  });
  // a page that is already set up with these services (in this order), the way the screens would leave it
  const withServices = async (ids, o) => {
    o = o || {};
    await E.fresh(); await E.ping('ok'); await E.mode('ok'); await E.delay(25);
    await ev(([ids, keys, extra]) => { ids.forEach(id => NAT.aiSetKeyFor(id, keys[id])); D.ai = Object.assign({ m: 'fast', c: 'summary', ok: 1, card: 1, pv: ids.slice(), okp: ids.slice() }, extra || {}); save(); }, [ids, K, o.cfg]);
    await E.boot();
  };
  const openChat = async () => { await ev(() => AI.open('chat')); await E.wait(150); };
  const holdDelete = async id => {
    const sel = '#ai-p [data-ax="delkey"][data-axi="' + id + '"]';
    const b = await (await page.$(sel)).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await E.wait(1300); await page.mouse.up(); await E.wait(300);
  };

  // ---------- 1. first run: three services to choose from ----------
  await E.fresh(); await E.ping('ok'); await E.mode('ok'); await E.delay(25);
  await ev(() => AI.open('setup')); await E.wait(250);
  const f1 = await ev(() => {
    const g = document.querySelector('#ai-p [role=radiogroup][aria-label="الخدمة"]');
    return { radios: g ? [...g.querySelectorAll('[role=radio]')].map(r => r.getAttribute('data-axi') + ':' + r.getAttribute('aria-checked')) : null,
      names: g ? [...g.querySelectorAll('[role=radio] b')].map(b => b.textContent) : null, subs: g ? [...g.querySelectorAll('[role=radio] small')].map(b => b.textContent) : null,
      ph: document.getElementById('ai-key').placeholder, rows: document.querySelectorAll('#ai-p .ai-row').length, save: document.getElementById('ai-save').textContent,
      add: !!document.querySelector('#ai-p [data-ax="add"]'), cancel: !!document.querySelector('#ai-p [data-ax="cancel"]'), back: !!document.querySelector('#ai-p .ai-bk'),
      mdl: [...document.querySelectorAll('#ai-p [data-ax="mdl"] b')].map(b => b.textContent), mdlSub: [...document.querySelectorAll('#ai-p [data-ax="mdl"] small')].map(b => b.textContent).join(' | ') };
  });
  ok(f1.radios && f1.radios.join() === 'anthropic:true,openai:false,gemini:false' && f1.names.join() === 'Claude,ChatGPT,Gemini' && f1.rows === 0 && f1.ph === 'sk-ant-…' && f1.save === 'حفظ وبدء' && !f1.add && !f1.cancel && !f1.back,
    'first run: Claude, ChatGPT and Gemini to choose from with Claude first, no list yet, no cancel and no back link', f1);
  ok(f1.subs && /باقة مجانية/.test(f1.subs[2]) && !/باقة مجانية/.test(f1.subs[0]) && !/باقة مجانية/.test(f1.subs[1]), 'only Gemini is marked as having a free tier', f1.subs);
  ok(f1.mdl.join() === 'سريع واقتصادي · Haiku 5.5,أذكى وأدق · Sonnet 5.5' && /هللة/.test(f1.mdlSub), 'the model choice names the Claude models and gives the Claude prices', f1);
  await E.shot('p-first');

  const per = {};
  for (const id of ['openai', 'gemini', 'anthropic']) {
    await page.click('#ai-p [data-ax="pvsel"][data-axi="' + id + '"]'); await E.wait(80);
    per[id] = await ev(() => ({ ph: document.getElementById('ai-key').placeholder, label: document.querySelector('label[for="ai-key"]').textContent, pay: (document.querySelector('#ai-p .ai-pay') || {}).textContent || '',
      consent: document.querySelector('#ai-p .ai-ok span').textContent, steps: document.querySelectorAll('#ai-p details li').length, mdl: [...document.querySelectorAll('#ai-p [data-ax="mdl"] b')].map(b => b.textContent).join(),
      mdlSub: [...document.querySelectorAll('#ai-p [data-ax="mdl"] small')].map(b => b.textContent).join(' | '), geminiNote: [...document.querySelectorAll('#ai-p .ai-pay')].some(p => /Gemini: ما نعرض تكلفته/.test(p.textContent)) }));
    await page.click('#ai-p [data-ax="getkey"]'); per[id].url = await ev(() => window.__opened);
  }
  ok(per.openai.ph === 'sk-…' && /ChatGPT/.test(per.openai.label) && per.openai.url === 'https://platform.openai.com/api-keys' && /OpenAI/.test(per.openai.consent) && !/تحسين منتجاتها/.test(per.openai.consent) && per.openai.steps === 4 && /رصيد/.test(per.openai.pay) && /GPT-6 Luna/.test(per.openai.mdl) && !per.openai.geminiNote,
    'ChatGPT chosen: its own key shape, steps, prepaid-credit note, official keys page and consent naming OpenAI', per.openai);
  ok(per.gemini.ph === 'AQ.…' && /Gemini/.test(per.gemini.label) && per.gemini.url === 'https://aistudio.google.com/apikey' && /Google/.test(per.gemini.consent) && /الباقة المجانية.*تحسين منتجاتها/.test(per.gemini.consent) && /باقة مجانية/.test(per.gemini.pay) && /Gemini 3.5 Flash-Lite/.test(per.gemini.mdl) && per.gemini.geminiNote,
    'Gemini chosen: AQ. key, official AI Studio page, free-tier and data-use sentence in the consent, no price claims for it', per.gemini);
  ok(!/هللة|ضعف/.test(per.gemini.mdlSub) && /هللة/.test(per.openai.mdlSub) && /هللة/.test(per.anthropic.mdlSub), 'the "pennies" prices are shown for Claude and ChatGPT and left out for Gemini', { g: per.gemini.mdlSub, o: per.openai.mdlSub });
  ok(per.anthropic.ph === 'sk-ant-…' && per.anthropic.url === 'https://platform.claude.com/keys/api-keys' && /اشتراك Claude/.test(per.anthropic.pay) && /Anthropic/.test(per.anthropic.consent), 'and Claude again: the Claude box, with the note that a Claude subscription gives no credit', per.anthropic);
  // what she typed stays when she changes her mind about the service, the tick does not
  await page.fill('#ai-key', 'abc-typed'); await page.check('#ai-ok');
  await page.click('#ai-p [data-ax="pvsel"][data-axi="openai"]'); await E.wait(80);
  const sw1 = await ev(() => ({ v: document.getElementById('ai-key').value, tick: document.getElementById('ai-ok').checked, focus: document.activeElement.getAttribute('data-axi'), ph: document.getElementById('ai-key').placeholder }));
  ok(sw1.v === 'abc-typed' && sw1.tick === false && sw1.focus === 'openai' && sw1.ph === 'sk-…', 'switching service keeps what she typed, clears the tick and keeps the focus on the choice', sw1);

  // ---------- 2. a key that belongs to another service ----------
  await page.click('#ai-p [data-ax="pvsel"][data-axi="anthropic"]');
  await page.fill('#ai-key', K.openai); await page.check('#ai-ok'); await page.click('#ai-save'); await E.wait(200);
  const wrongState = () => ev(() => ({ sel: [...document.querySelectorAll('#ai-p [data-ax="pvsel"]')].map(r => r.getAttribute('aria-checked')).join(), v: document.getElementById('ai-key').value, tick: document.getElementById('ai-ok').checked,
    ph: document.getElementById('ai-key').placeholder, focus: document.activeElement.id, has: NAT.aiStatus().has, busy: !!AI._state.busy, consent: document.querySelector('#ai-p .ai-ok span').textContent }));
  let w = await wrongState(), wm = await msg();
  ok(w.sel === 'false,true,false' && w.v === K.openai && !w.tick && w.ph === 'sk-…' && w.focus === 'ai-ok' && !w.has && !w.busy && wm.bad && /ChatGPT/.test(wm.t) && /Claude/.test(wm.t) && /OpenAI/.test(w.consent),
    'an OpenAI key pasted into the Claude box: it says whose key it is, switches to ChatGPT, keeps what she pasted, asks for the tick again and focuses it', { w, wm });
  await page.fill('#ai-key', K.gemini); await page.check('#ai-ok'); await page.click('#ai-save'); await E.wait(200);
  w = await wrongState(); wm = await msg();
  ok(w.sel === 'false,false,true' && w.v === K.gemini && !w.tick && w.ph === 'AQ.…' && !w.has && wm.bad && /Gemini/.test(wm.t) && /ChatGPT/.test(wm.t) && /الباقة المجانية/.test(w.consent), 'a Gemini key in the ChatGPT box switches to Gemini the same way', { w, wm });
  await page.fill('#ai-key', K.anthropic); await page.check('#ai-ok'); await page.click('#ai-save'); await E.wait(200);
  w = await wrongState(); wm = await msg();
  ok(w.sel === 'true,false,false' && w.v === K.anthropic && !w.tick && w.ph === 'sk-ant-…' && !w.has && wm.bad && /Claude/.test(wm.t) && /Gemini/.test(wm.t), 'and a Claude key in the Gemini box switches back to Claude', { w, wm });
  ok((await E.reqs()).length === 0 && !(await ev(() => (D.ai || {}).ok)), 'none of those mistakes sent a request or saved anything');
  await page.fill('#ai-key', 'not a key'); await page.check('#ai-ok'); await page.click('#ai-save'); await E.wait(120);
  wm = await msg();
  ok(wm.bad && /sk-ant-/.test(wm.t) && (await ev(() => document.getElementById('ai-key').value)) === 'not a key' && (await ev(() => document.querySelector('#ai-p [data-ax="pvsel"][aria-checked="true"]').getAttribute('data-axi'))) === 'anthropic', 'a key of no service says what a Claude key looks like and leaves the choice alone', wm);
  await page.click('#ai-p [data-ax="pvsel"][data-axi="gemini"]'); await page.fill('#ai-key', 'not a key'); await page.check('#ai-ok'); await page.click('#ai-save'); await E.wait(120);
  wm = await msg();
  ok(wm.bad && /AQ\./.test(wm.t) && /AIza/.test(wm.t), 'the same for Gemini names both key starts', wm);

  // ---------- 3. ChatGPT first, the whole way through the screen ----------
  await page.click('#ai-p [data-ax="pvsel"][data-axi="openai"]'); await page.fill('#ai-key', K.openai); await page.check('#ai-ok'); await page.click('#ai-save');
  await page.waitForFunction(() => AI._state.view === 'chat' && !AI._state.busy, null, { timeout: 8000 }); await E.wait(150);
  const c3 = await E.cfg(), pg = (await E.reqs()).filter(r => r.mode === 'ping');
  ok(c3.ok === 1 && c3.pv.join() === 'openai' && c3.okp.join() === 'openai' && c3.m === 'fast' && c3.c === 'summary' && c3.card === 1, 'ChatGPT alone is saved as the first service, agreed to, with the usual defaults', c3);
  ok(pg.length === 1 && pg[0].prov.join() === 'openai' && pg[0].ctx === '' && pg[0].msgs.length === 0 && pg[0].model === 'fast', 'the check went to ChatGPT only, with no budget numbers and no messages', pg);
  ok((await ev(() => document.getElementById('ai-st').textContent)) === 'يشوف: ملخص · سريع واقتصادي', 'with one service the header does not list an order');
  await type('كم أقدر أصرف اليوم؟'); await E.idle();
  const q3 = (await E.reqs()).filter(r => r.mode === 'chat'), t3 = await lastTurn(), d3 = await lastDom();
  ok(q3.length === 1 && q3[0].prov.join() === 'openai' && t3.pv === 'openai' && t3.np === 1 && t3.sw.length === 0 && d3.sw.length === 0 && !/الرد من/.test(d3.mt), 'a question goes to ChatGPT, and with one service there is no "answered by" line or switch note', { q3: q3.map(r => r.prov), t3, d3 });
  ok(/≈|هللة/.test(t3.cost || '') && /OpenAI/.test(d3.costTitle), 'its cost estimate says the real bill is with OpenAI', { t3, d3 });
  ok((await leak()).length === 0, 'the three keys are nowhere in the page after the first set-up', await leak());

  // ---------- 4. a second and a third service, and their order ----------
  await ev(() => AI.open('setup')); await E.wait(250);
  let r4 = await rows();
  const s4 = await ev(() => ({ back: !!document.querySelector('#ai-p .ai-bk'), add: !!document.querySelector('#ai-p [data-ax="add"]'), key: !!document.getElementById('ai-key'), tick: !!document.getElementById('ai-ok'), save: !!document.getElementById('ai-save'), head: [...document.querySelectorAll('#ai-p h3')].map(h => h.textContent.trim()) }));
  ok(r4.length === 1 && r4[0].n === 'ChatGPT' && r4[0].on && r4[0].pill === 'شغّال' && r4[0].hint === '••••wxyz' && r4[0].pos === '' && r4[0].up === null && r4[0].acts.join() === 'test,change,delkey' && r4[0].label === 'ChatGPT', 'one service: a row with its last four letters, "on", try / change / delete and no order arrows', r4);
  ok(s4.back && s4.add && !s4.key && !s4.tick && !s4.save && s4.head.some(h => /الخدمات/.test(h)), 'with a service working the screen is a list with "add a service", a back link and no key box', s4);
  await page.click('#ai-p [data-ax="add"]'); await E.wait(120);
  const a4 = await ev(() => ({ radios: [...document.querySelectorAll('#ai-p [role=radiogroup][aria-label="الخدمة"] [role=radio]')].map(r => r.getAttribute('data-axi') + ':' + r.getAttribute('aria-checked')).join(), cancel: !!document.querySelector('#ai-p [data-ax="cancel"]'),
    save: document.getElementById('ai-save').textContent, tick: document.getElementById('ai-ok').checked, add: !!document.querySelector('#ai-p [data-ax="add"]'), focus: document.activeElement.id }));
  ok(a4.radios === 'anthropic:true,gemini:false' && a4.cancel && a4.save === 'حفظ وإضافة' && !a4.tick && !a4.add && a4.focus === 'ai-key', '"add a service" offers only the two not added, Claude first, with cancel, its own save button and the box focused', a4);
  await E.shot('p-add-form');
  await page.click('#ai-p [data-ax="cancel"]'); await E.wait(100);
  ok((await ev(() => !!document.querySelector('#ai-p [data-ax="add"]') && !document.getElementById('ai-key'))), 'cancel puts the list back');
  await page.click('#ai-p [data-ax="add"]'); await page.fill('#ai-key', K.anthropic); await page.check('#ai-ok'); await page.click('#ai-save');
  await page.waitForFunction(() => !AI._state.busy, null, { timeout: 8000 }); await E.wait(200);
  r4 = await rows(); wm = await msg();
  const v4 = await ev(() => ({ view: AI._state.view, order: document.querySelector('#ai-p .ai-pay') && document.querySelector('#ai-p .ai-pay').textContent, key: !!document.getElementById('ai-key') }));
  ok(v4.view === 'setup' && r4.map(r => r.n).join('>') === 'ChatGPT>Claude' && r4.every(r => r.on) && wm.t.indexOf('Claude جاهز') === 0 && /الثاني/.test(wm.t) && !wm.bad && !v4.key, 'Claude added as the second: she stays on the list and is told where it stands', { v4, r4, wm });
  ok(r4[0].pos === '1' && r4[1].pos === '2' && r4[0].up === false && r4[0].dn === true && r4[1].up === true && r4[1].dn === false && r4[0].label === 'ChatGPT، الأول في الترتيب', 'two services: numbered, the first cannot move up and the last cannot move down', r4);
  ok((await order()) === 'openai>anthropic' && (await okp()) === 'openai>anthropic' && /الترتيب الحالي: ChatGPT ثم Claude/.test(v4.order || ''), 'the order is saved and written out below the list', { o: await order(), v4 });
  await page.click('#ai-p [data-ax="add"]'); await E.wait(100);
  const a5 = await ev(() => ({ radios: document.querySelectorAll('#ai-p [role=radiogroup][aria-label="الخدمة"] [role=radio]').length, label: document.querySelector('label[for="ai-key"]').textContent, consent: document.querySelector('#ai-p .ai-ok span').textContent }));
  ok(a5.radios === 0 && /Gemini/.test(a5.label) && /تحسين منتجاتها/.test(a5.consent), 'with one service left to add there is nothing to choose, and the Gemini free-tier sentence is in the consent', a5);
  await page.fill('#ai-key', K.gemini); await page.check('#ai-ok'); await page.click('#ai-save');
  await page.waitForFunction(() => !AI._state.busy, null, { timeout: 8000 }); await E.wait(200);
  r4 = await rows(); wm = await msg();
  const v5 = await ev(() => ({ add: !!document.querySelector('#ai-p [data-ax="add"]'), key: !!document.getElementById('ai-key'), note: [...document.querySelectorAll('#ai-p .ai-pay')].map(p => p.textContent).join(' || '), mdlExtra: [...document.querySelectorAll('#ai-p [data-ax="mdl"] bdi')].map(b => b.textContent).join(' ; ') }));
  ok(r4.map(r => r.n).join('>') === 'ChatGPT>Claude>Gemini' && /Gemini جاهز/.test(wm.t) && /الثالث/.test(wm.t) && !v5.add && !v5.key, 'Gemini added as the third: three rows and no "add" button any more', { r4, wm, v5 });
  const wh5 = await where();
  ok(wh5.seen && wh5.afterRows && wh5.inListCard && /Gemini جاهز/.test(wh5.text), 'the "Gemini is ready" line sits under the list and is on screen even though the key box that was at the bottom has gone', wh5);
  ok(/الترتيب الحالي: ChatGPT ثم Claude ثم Gemini/.test(v5.note) && /Gemini: ما نعرض تكلفته/.test(v5.note) && v5.mdlExtra.indexOf('ChatGPT: GPT-6 Luna ; Claude: Haiku 5.5 ; Gemini 3.5 Flash-Lite ; ChatGPT: GPT-6.2 Sol ; Claude: Sonnet 5.5 ; Gemini 3.8 Flash') === 0, 'the list shows the order, says Gemini has no cost line, and the model choice names each service\'s model', v5);
  await ev(() => document.querySelector('#ai-p .ai-svc').scrollIntoView({ block: 'start' })); await E.wait(150);
  await E.shot('p-three-rows');
  // the arrows: one step at a time, persisted, the focus follows the row
  await page.click('#ai-p [data-ax="up"][data-axi="gemini"]'); await E.wait(120);
  wm = await msg(); const f2 = await ev(() => { const a = document.activeElement; return a.getAttribute('data-ax') + ':' + a.getAttribute('data-axi'); });
  ok((await order()) === 'openai>gemini>anthropic' && (await names()) === 'ChatGPT>Gemini>Claude' && /Gemini صار الثاني في الترتيب/.test(wm.t) && f2 === 'up:gemini', 'moving Gemini up puts it second, says so, and keeps the focus on the same arrow', { o: await order(), wm, f2 });
  await page.click('#ai-p [data-ax="up"][data-axi="gemini"]'); await E.wait(120);
  const f3 = await ev(() => { const a = document.activeElement; return a.getAttribute('data-ax') + ':' + a.getAttribute('data-axi'); });
  ok((await order()) === 'gemini>openai>anthropic' && f3 === 'down:gemini', 'at the top its up arrow is off, so the focus moves to its down arrow instead of being lost', { o: await order(), f3 });
  await page.click('#ai-p [data-ax="down"][data-axi="gemini"]'); await E.wait(100); await page.click('#ai-p [data-ax="down"][data-axi="gemini"]'); await E.wait(120);
  ok((await order()) === 'openai>anthropic>gemini' && (await rows()).map(r => r.pos).join() === '1,2,3', 'two steps down puts it last again', await order());
  await ev(() => AI.close()); await E.boot(); await ev(() => AI.open('setup')); await E.wait(250);
  ok((await names()) === 'ChatGPT>Claude>Gemini' && (await order()) === 'openai>anthropic>gemini' && (await okp()) === 'openai>anthropic>gemini', 'the order and the agreements are still there after the app is reopened');
  ok((await leak()).length === 0, 'no key in the page after adding three services', await leak());

  // ---------- 5. every question carries the order, and the first service answers ----------
  await openChat();
  await ev(() => AI.open('chat')); await type('وين راح راتبي؟'); await E.idle();
  let q5 = (await E.reqs()).filter(r => r.mode === 'chat').pop(), t5 = await lastTurn(), d5 = await lastDom();
  ok((await ev(() => document.getElementById('ai-st').textContent)) === 'يشوف: ملخص · سريع واقتصادي · ChatGPT ثم Claude ثم Gemini', 'in the chat the header lists the order once there are several services', await ev(() => document.getElementById('ai-st').textContent));
  ok(q5.prov.join() === 'openai,anthropic,gemini' && t5.pv === 'openai' && t5.np === 3 && t5.sw.length === 0 && d5.sw.length === 0 && /الرد من ChatGPT/.test(d5.mt), 'the request lists the services in her order, the first one answers, and the reply says who answered', { q5: q5.prov, t5, d5 });

  // ---------- 6. one does not answer, the next one is asked ----------
  const ask = async (q, mode) => { await E.pvMode(mode); await type(q); await E.idle(); return { t: await lastTurn(), d: await lastDom(), q: (await E.reqs()).filter(r => r.mode === 'chat').pop() }; };
  let r6 = await ask('سؤال بعد خلص الرصيد', { openai: 'e402' });
  ok(r6.t.pv === 'anthropic' && r6.t.sw.length === 1 && r6.d.sw.length === 1 && r6.d.sw[0] === 'ChatGPT ما رد (الرصيد خلص أو ما انضاف). جرّبت Claude.' && r6.d.swRole === 'status' && /الرد من Claude/.test(r6.d.mt) && !r6.t.err && r6.t.a.length > 10 && r6.q.prov.join() === 'openai,anthropic,gemini',
    'ChatGPT out of credit: the page says so in one line above the answer, Claude answers, and the reply names Claude', r6);
  r6 = await ask('سؤال والثنتين تعطلت', { openai: 'e402', anthropic: 'e429' });
  ok(r6.t.pv === 'gemini' && r6.d.sw.join('|') === 'ChatGPT ما رد (الرصيد خلص أو ما انضاف). جرّبت Claude.|Claude ما رد (وصل حدّ الطلبات). جرّبت Gemini.' && /الرد من Gemini/.test(r6.d.mt) && !r6.t.cost && !r6.d.costTitle, 'two services in a row fail: two lines, Gemini answers, and no cost estimate is shown for Gemini', r6);
  await E.shot('p-fallback');
  r6 = await ask('سؤال بدون رد من الكل', { openai: 'e402', anthropic: 'e429', gemini: 'e529' });
  ok(r6.t.err && r6.d.er && r6.d.er.role === 'alert' && r6.d.er.head === 'ما رد أي من المزوّدين اللي أضفتيهم.' && r6.d.er.li.join('|') === 'ChatGPT: الرصيد خلص أو ما انضاف|Claude: وصل حدّ الطلبات|Gemini: مشغول الحين' && r6.d.er.btn.includes('setup') && r6.d.sw.length === 0,
    'nobody answers: one sentence, a line for each service with its reason, a button to the settings, and no switch notes above it', r6);
  await E.shot('p-allfail');
  await page.click('#ai-p .ai-er [data-ax="setup"]'); await E.wait(200);
  ok((await ev(() => AI._state.view)) === 'setup' && (await ev(() => !!document.querySelector('#ai-p .ai-bk'))), 'that button opens the services list');
  await page.click('#ai-p .ai-bk'); await E.wait(200);
  ok((await ev(() => AI._state.view)) === 'chat' && (await ev(() => AI._state.convo.length)) >= 4, 'and back returns to the chat with the conversation intact');
  r6 = await ask('سؤال ينقطع في النص', { openai: 'cut' });
  ok(r6.t.err && r6.t.err.t === 'انقطع الرد في النص.' && /بداية الرد/.test(r6.t.a) && r6.t.sw.length === 0 && r6.d.sw.length === 0 && r6.t.pv !== 'anthropic', 'once text has reached the page a failure is final: the next service is not asked, so the answer is never mixed from two', r6);
  r6 = await ask('سؤال يرفضه الأول', { openai: 'refusal' });
  ok(r6.t.pv === 'anthropic' && r6.d.sw.join('|') === 'ChatGPT ما جاوب على السؤال. جرّبت Claude.' && !r6.t.err, 'a service that declines to answer is skipped like one that fails', r6);
  r6 = await ask('سؤال يرفضه الكل', { openai: 'refusal', anthropic: 'refusal', gemini: 'refusal' });
  ok(r6.t.stop === 'refusal' && /ما جاوبت على هذا السؤال/.test(r6.d.mt) && !r6.t.err && r6.t.sw.length === 2, 'when every service declines, the last one decides and the reply says nobody answered this question', r6);
  r6 = await ask('سؤال والثاني خربان', { anthropic: 'e402' });
  ok(r6.t.pv === 'openai' && r6.t.sw.length === 0 && r6.d.sw.length === 0 && /الرد من ChatGPT/.test(r6.d.mt), 'a failing second service costs nothing while the first one answers', r6);
  await E.pvMode({});
  ok((await leak()).length === 0, 'no key in the page after the fallback cases', await leak());

  // ---------- 7. the news tab falls back the same way ----------
  await E.pvMode({ openai: 'e529' }); await ev(() => AI.open('news')); await E.wait(150);
  await page.click('#ai-p [data-ax="news"]'); await page.waitForFunction(() => AI._state.news.status === 'done', null, { timeout: 10000 }); await E.wait(120);
  const nq = (await E.reqs()).filter(r => r.mode === 'news').pop();
  const nw = await ev(() => ({ sw: [...document.querySelectorAll('#ai-nw .ai-sw')].map(x => x.innerText.trim()), src: (document.querySelector('.ai-src') || {}).textContent || '', pv: AI._state.news.pv, nsw: AI._state.news.sw.length }));
  ok(nq.prov.join() === 'openai,anthropic,gemini' && nw.pv === 'anthropic' && nw.nsw === 1 && /ChatGPT ما رد \(مشغول الحين\)\. جرّبت Claude\./.test(nw.sw.join()) && /الرد من Claude/.test(nw.src), 'the news summary is asked in her order, falls back to Claude when ChatGPT is busy, and says so', { nq: nq.prov, nw });
  await E.pvMode({});

  // ---------- 8. adding a service while another works: a wrong key, then no credit ----------
  await E.fresh(); await E.ping('ok'); await E.mode('ok'); await E.delay(25); await E.enable(); await E.close(); await E.boot();
  await ev(() => AI.open('setup')); await E.wait(250);
  await E.pvPing({ openai: 'e401' });
  await page.click('#ai-p [data-ax="add"]'); await page.click('#ai-p [data-ax="pvsel"][data-axi="openai"]'); await page.fill('#ai-key', K.openai); await page.check('#ai-ok'); await page.click('#ai-save');
  await page.waitForFunction(() => !AI._state.busy, null, { timeout: 8000 }); await E.wait(200);
  const p8 = await ev(() => ({ has: NAT.aiStatus().pv.openai.has, cl: NAT.aiStatus().pv.anthropic.has, pv: (D.ai.pv || []).join(), okp: (D.ai.okp || []).join(), ok: D.ai.ok, view: AI._state.view, key: document.getElementById('ai-key') && document.getElementById('ai-key').value,
    sel: [...document.querySelectorAll('#ai-p [data-ax="pvsel"]')].map(r => r.getAttribute('data-axi') + ':' + r.getAttribute('aria-checked')).join(), cancel: !!document.querySelector('#ai-p [data-ax="cancel"]'), rows: document.querySelectorAll('#ai-p .ai-row').length }));
  wm = await msg();
  ok(!p8.has && p8.cl && p8.pv === 'anthropic' && p8.okp === 'anthropic' && p8.ok === 1 && p8.view === 'setup' && p8.key === '' && p8.sel === 'openai:true,gemini:false' && p8.cancel && p8.rows === 1 && wm.bad && /رفضت OpenAI/.test(wm.t),
    'OpenAI refuses the new key: it is thrown away from the phone and the list, Claude keeps working, and the add box is back with ChatGPT still chosen', { p8, wm });
  await E.pvPing({ openai: 'e402' });
  await page.fill('#ai-key', K.openai); await page.check('#ai-ok'); await page.click('#ai-save');
  await page.waitForFunction(() => !AI._state.busy, null, { timeout: 8000 }); await E.wait(200);
  r4 = await rows(); wm = await msg();
  const p8b = await ev(() => ({ has: NAT.aiStatus().pv.openai.has, pv: (D.ai.pv || []).join(), okp: (D.ai.okp || []).join(), tick: document.getElementById('ai-ok') && document.getElementById('ai-ok').checked, save: document.getElementById('ai-save') && document.getElementById('ai-save').textContent,
    saveOff: document.getElementById('ai-save') && document.getElementById('ai-save').disabled, key: !!document.getElementById('ai-key'), view: AI._state.view }));
  ok(p8b.has && p8b.pv === 'anthropic,openai' && p8b.okp === 'anthropic' && r4.length === 2 && r4[0].on && !r4[1].on && r4[1].pill === 'غير مفعّل' && r4[1].acts.join() === 'enable,change,delkey' && /محفوظ بس ما فعّلتيه/.test(r4[1].rm) && wm.bad && /رصيد|الرصيد|الفوترة/.test(wm.t),
    'no credit on the new service: the key stays, the row says "not on", and the message says what to fix', { p8b, r4, wm });
  ok(p8b.tick === true && p8b.save === 'تفعيل المساعد' && !p8b.saveOff && !p8b.key && p8b.view === 'setup', 'the consent she already ticked is kept and the button now enables it without asking for the key again', p8b);
  await openChat(); await type('سؤال والثاني ما فعّلته'); await E.idle();
  const q8 = (await E.reqs()).filter(r => r.mode === 'chat').pop();
  ok(q8.prov.join() === 'anthropic', 'a service with a key but no agreement is never asked', q8.prov);
  await E.pvPing({}); await ev(() => AI.open('setup')); await E.wait(200);
  await page.click('#ai-save'); await page.waitForFunction(() => !AI._state.busy, null, { timeout: 8000 }); await E.wait(200);
  r4 = await rows(); wm = await msg();
  ok(r4.length === 2 && r4.every(r => r.on) && (await okp()) === 'anthropic>openai' && wm.t.indexOf('ChatGPT جاهز') === 0 && /الثاني/.test(wm.t) && (await ev(() => AI._state.view)) === 'setup', 'enabling it later works: both are on, ChatGPT second, and she stays on the list', { r4, wm });
  await openChat(); await type('وبعد التفعيل'); await E.idle();
  ok((await E.reqs()).filter(r => r.mode === 'chat').pop().prov.join() === 'anthropic,openai', 'and now both are asked, in order');
  // the "enable" button on a row of a service that was saved but not agreed to
  await E.pvPing({ gemini: 'e402' });
  await ev(() => AI.open('setup')); await E.wait(200); await page.click('#ai-p [data-ax="add"]'); await page.fill('#ai-key', K.gemini); await page.check('#ai-ok'); await page.click('#ai-save');
  await page.waitForFunction(() => !AI._state.busy, null, { timeout: 8000 }); await E.wait(200);
  wm = await msg();
  ok(/Gemini|فوترة/.test(wm.t) && wm.bad && (await okp()) === 'anthropic>openai', 'a Gemini key without billing is kept but not enabled, with a message about billing', wm);
  await page.click('#ai-p [data-ax="up"][data-axi="gemini"]').catch(() => { }); // (no arrows of its own matter here; the list is what counts)
  await E.pvPing({}); await ev(() => AI.open('setup')); await E.wait(150);
  const enBtn = await ev(() => !!document.querySelector('#ai-p [data-ax="enable"][data-axi="gemini"]'));
  ok(enBtn || (await ev(() => !!document.getElementById('ai-save') && document.getElementById('ai-save').textContent === 'تفعيل المساعد')), 'the unfinished service can be enabled from its row or from the consent card');

  // ---------- 9. change a key, try a service, delete one ----------
  await withServices(['openai', 'anthropic']);
  await ev(() => AI.open('setup')); await E.wait(250);
  await page.click('#ai-p [data-ax="change"][data-axi="anthropic"]'); await E.wait(100);
  const ch = await ev(() => ({ label: document.querySelector('label[for="ai-key"]').textContent, radios: document.querySelectorAll('#ai-p [role=radiogroup][aria-label="الخدمة"]').length, save: document.getElementById('ai-save').textContent, cancel: !!document.querySelector('#ai-p [data-ax="cancel"]'), rows: document.querySelectorAll('#ai-p .ai-row').length }));
  ok(/لصق مفتاح Claude الجديد/.test(ch.label) && ch.radios === 0 && ch.save === 'حفظ المفتاح' && ch.cancel && ch.rows === 2, '"change key" on Claude: a box for the new Claude key only, with cancel and its own save button', ch);
  await page.fill('#ai-key', K.openai); await page.check('#ai-ok'); await page.click('#ai-save'); await E.wait(150);
  wm = await msg();
  const whc = await where();
  ok(whc.afterSave && !whc.inListCard && whc.seen, 'with a key box open the line stays under the save button, on screen', whc);
  ok(wm.bad && /هذا مفتاح ChatGPT مو Claude/.test(wm.t) && (await ev(() => /لصق مفتاح Claude الجديد/.test(document.querySelector('label[for="ai-key"]').textContent))) && (await status()).anthropic.hint === 'abcd' && (await status()).openai.hint === 'wxyz', 'another service\'s key in a change box is refused with a message, and neither key changes', wm);
  const NEW = 'sk-ant-api03-TESTKEY1234567890zzzz';
  await page.fill('#ai-key', NEW); await page.check('#ai-ok'); await page.click('#ai-save');
  await page.waitForFunction(() => AI._state.view === 'chat' && !AI._state.busy, null, { timeout: 8000 }); await E.wait(150);
  ok((await status()).anthropic.hint === 'zzzz' && (await order()) === 'openai>anthropic' && (await okp()) === 'openai>anthropic' && (await ev(() => D.ai.ok)) === 1, 'a new Claude key replaces the old one, keeps its place in the order and its agreement, and returns to the chat', await status());
  ok((await leak()).length === 0 && (await ev(n => JSON.stringify(D).includes(n) || document.documentElement.outerHTML.includes(n), NEW)) === false, 'the new key is not in the page either');
  // trying one service
  await ev(() => AI.open('setup')); await E.wait(250);
  await E.pvPing({ anthropic: 'e429' });
  await page.click('#ai-p [data-ax="test"][data-axi="anthropic"]'); await page.waitForFunction(() => !AI._state.busy, null, { timeout: 8000 }); await E.wait(150);
  wm = await msg();
  const tp = (await E.reqs()).filter(r => r.mode === 'ping').pop();
  ok(wm.bad && /حدّ الطلبات/.test(wm.t) && tp.prov.join() === 'anthropic' && tp.ctx === '' && (await order()) === 'openai>anthropic' && (await status()).anthropic.has, '"try it" asks only that service, shows its answer, and changes nothing else', { wm, tp });
  await E.pvPing({}); await page.click('#ai-p [data-ax="test"][data-axi="anthropic"]'); await page.waitForFunction(() => !AI._state.busy, null, { timeout: 8000 }); await E.wait(150);
  wm = await msg();
  ok(!wm.bad && wm.t === 'Claude شغّال ورد على التجربة.' && (await ev(() => AI._state.view)) === 'setup', 'and when it answers the message says so and she stays on the list', wm);
  await E.pvPing({ openai: 'e401' }); await page.click('#ai-p [data-ax="test"][data-axi="openai"]'); await page.waitForFunction(() => !AI._state.busy, null, { timeout: 8000 }); await E.wait(200);
  wm = await msg();
  ok(!(await status()).openai.has && (await order()) === 'anthropic' && (await okp()) === 'anthropic' && wm.bad && /رفضت OpenAI/.test(wm.t) && (await ev(() => D.ai.ok)) === 1, 'trying a service whose key was refused removes that key and that service, and Claude stays', { wm, o: await order() });
  await E.pvPing({}); await withServices(['openai', 'anthropic', 'gemini']);
  // deleting one while another is answering
  await E.delay(60); await E.mode('slow'); await openChat(); await type('اشرحي لي صرفي بالتفصيل'); await E.wait(350);
  ok((await E.state()).busy === 'chat' && (await ev(() => window.__aiLive())) === 1, 'a long answer is streaming');
  await ev(() => AI.open('setup')); await E.wait(200);
  await page.click('#ai-p [data-ax="delkey"][data-axi="gemini"]'); await E.wait(150);
  ok((await status()).gemini.has && (await order()) === 'openai>anthropic>gemini', 'a plain tap on delete does nothing');
  await holdDelete('gemini');
  const d9 = await ev(() => ({ st: NAT.aiStatus().pv, pv: (D.ai.pv || []).join('>'), okp: (D.ai.okp || []).join('>'), ok: D.ai.ok, busy: !!AI._state.busy, live: window.__aiLive(), view: AI._state.view, n: AI._state.convo.length,
    last: (() => { const t = AI._state.convo[AI._state.convo.length - 1]; return t && { done: t.done, stopped: t.stopped, len: (t.a || '').length }; })(), msg: document.getElementById('ai-ms').textContent }));
  ok(!d9.st.gemini.has && d9.st.openai.has && d9.st.anthropic.has && d9.pv === 'openai>anthropic' && d9.okp === 'openai>anthropic' && d9.ok === 1 && /انحذف المفتاح من جوالك \(Gemini\)/.test(d9.msg) && d9.view === 'setup',
    'holding delete on Gemini removes its key, its place and its agreement, and the others stay', d9);
  const wh9 = await where();
  ok(wh9.seen && wh9.afterRows && wh9.inListCard && /انحذف المفتاح/.test(wh9.text), 'the "deleted" line is under the list and on screen', wh9);
  ok(!d9.busy && d9.live === 0 && d9.n === 1 && d9.last && d9.last.done && d9.last.stopped, 'the answer that was running is closed and kept as far as it got, and the chat stays', d9);
  await E.wait(500);
  ok((await ev(() => { const t = AI._state.convo[AI._state.convo.length - 1]; return (t.a || '').length; })) === d9.last.len, 'nothing from the cancelled answer arrives afterwards');
  await E.mode('ok');
  await holdDelete('openai');
  ok((await order()) === 'anthropic' && (await ev(() => AI._state.convo.length)) === 1 && (await ev(() => D.ai.ok)) === 1, 'deleting a second service keeps the conversation while one is left');
  await holdDelete('anthropic');
  const d9b = await ev(() => ({ has: NAT.aiStatus().has, ok: D.ai.ok, n: AI._state.convo.length, news: AI._state.news.status, view: AI._state.view, pv: (D.ai.pv || []).length, okp: (D.ai.okp || []).length, key: !!document.getElementById('ai-key'), back: !!document.querySelector('#ai-p .ai-bk'), rows: document.querySelectorAll('#ai-p .ai-row').length }));
  ok(!d9b.has && d9b.ok === 0 && d9b.n === 0 && d9b.news === 'idle' && d9b.pv === 0 && d9b.okp === 0 && d9b.key && !d9b.back && d9b.rows === 0, 'deleting the last one switches the assistant off: chat and news cleared, the first-run box is back, no back link', d9b);
  await E.close();
  ok((await ev(() => { const c = document.querySelector('#app .ai-cd'); return c ? c.parentElement.innerText : ''; })).includes('تجربة المساعد'), 'the Month card is back to the invitation');

  // ---------- 10. a save from before there were several services ----------
  await E.fresh(); await E.ping('ok'); await E.mode('ok'); await E.delay(25);
  await ev(k => { NAT.aiSetKeyFor('anthropic', k); D.ai = { m: 'smart', c: 'detailed', ok: 1, card: 1 }; save(); }, K.anthropic);
  await E.boot();
  const m10 = await ev(() => ({ chips: document.querySelectorAll('#app .ai-ch button').length, btn: (document.querySelector('#app [data-ax="open"]') || {}).textContent }));
  ok(m10.chips === 3 && /فتح المحادثة/.test(m10.btn), 'an old save (agreed, one key, no list of services) still counts as Claude, agreed to', m10);
  await ev(() => AI.open('chat')); await E.wait(150); await type('كم باقي لي؟'); await E.idle();
  const q10 = (await E.reqs()).filter(r => r.mode === 'chat').pop();
  ok(q10.prov.join() === 'anthropic' && q10.model === 'smart' && q10.ctx.length > 20, 'its questions go to Claude with the level and model she had chosen', { prov: q10.prov, model: q10.model, ctx: q10.ctx.length });
  await ev(() => AI.open('setup')); await E.wait(200);
  r4 = await rows();
  ok(r4.length === 1 && r4[0].n === 'Claude' && r4[0].on, 'and the settings list it as Claude, on', r4);
  await E.fresh(); await ev(() => { D.ai = { m: 'fast', c: 'summary', ok: 1, card: 1 }; save(); }); await E.boot();
  ok((await ev(() => (document.querySelector('#app .ai-cd') || { parentElement: { innerText: '' } }).parentElement.innerText)).includes('تجربة المساعد'), 'an old "agreed" flag with no key on the phone is not ready');

  // ---------- 11. layout and contrast with three services, 320 px wide, light and dark ----------
  const scan = () => ev(() => {
    const parse = s => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const mix = (f, b, a) => ({ r: f.r * a + b.r * (1 - a), g: f.g * a + b.g * (1 - a), b: f.b * a + b.b * (1 - a) });
    const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
    const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const dark = /dark/.test(getComputedStyle(document.documentElement).colorScheme);
    const root = document.getElementById('ai-p'), out = { n: 0, bad: [], min: 99 };
    if (!document.getElementById('__still')) { const t = document.createElement('style'); t.id = '__still'; t.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.appendChild(t); }
    const texts = [...root.querySelectorAll('*')].filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
    for (const el of texts) {
      const stack = []; let op = 1;
      for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); stack.unshift({ bg: parse(cs.backgroundColor), img: cs.backgroundImage }); op *= +cs.opacity; }
      let cands = [dark ? { r: 18, g: 12, b: 34 } : { r: 255, g: 255, b: 255 }];
      for (const s of stack) {
        if (s.img && s.img !== 'none') { const cols = (s.img.match(/rgba?\([^)]+\)/g) || []).map(parse).filter(Boolean); if (cols.length) cands = cols.map(c => mix(c, cands[0], c.a)); }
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
  await withServices(['openai', 'anthropic', 'gemini']);
  await page.setViewportSize({ width: 320, height: 568 }); await E.wait(200);
  await ev(() => AI.open('setup')); await E.wait(300);
  const lay = await ev(() => {
    const p = document.getElementById('ai-p').getBoundingClientRect(), bd = document.getElementById('ai-bd');
    const rs = [...document.querySelectorAll('#ai-p .ai-row')].map(r => r.getBoundingClientRect());
    const mv = [...document.querySelectorAll('#ai-p .ai-mv')].map(b => { const q = b.getBoundingClientRect(); return Math.min(q.width, q.height); });
    const bt = [...document.querySelectorAll('#ai-p .ai-ra .bt')].map(b => b.getBoundingClientRect().height);
    return { bodyW: bd.scrollWidth - bd.clientWidth, inside: rs.every(r => r.left >= p.left - 0.5 && r.right <= p.right + 0.5), n: rs.length, mvMin: Math.min(...mv), btMin: Math.min(...bt), mvN: mv.length };
  });
  ok(lay.n === 3 && lay.bodyW <= 0 && lay.inside && (await wide()) <= 0 && lay.mvN === 6 && lay.mvMin >= 44 && lay.btMin >= 44, 'three services on a 320 px phone: no sideways scroll, every row inside the panel, arrows and buttons at least 44 px', { lay, w: await wide() });
  await ev(() => { document.getElementById('ai-bd').scrollTop = 0; }); await E.wait(100);
  await page.click('#ai-p [data-ax="test"][data-axi="openai"]'); await page.waitForFunction(() => !AI._state.busy, null, { timeout: 8000 }); await E.wait(250);
  const wh11 = await where();
  ok(wh11.seen && wh11.afterRows && wh11.inListCard && wh11.text === 'ChatGPT شغّال ورد على التجربة.', 'on a 320 px phone «try it» on the first service shows its answer on screen, under the list', wh11);
  await ev(() => document.querySelector('#ai-p .ai-svc').scrollIntoView({ block: 'start' })); await E.wait(150);
  await E.shot('p-three-rows-320');
  const scanSetup = async tag => {
    const s1 = await scan();
    ok(s1.n > 20 && s1.bad.length === 0, tag + ': the list of three services has no text below 4.5:1 (' + s1.n + ' texts, lowest ' + s1.min + ')', s1.bad);
    await page.click('#ai-p [data-ax="change"][data-axi="openai"]'); await E.wait(150);
    const s2 = await scan();
    ok(s2.n > 20 && s2.bad.length === 0, tag + ': the same list with the change-key box open has no text below 4.5:1 (lowest ' + s2.min + ')', s2.bad);
    await page.click('#ai-p [data-ax="cancel"]'); await E.wait(100);
  };
  await scanSetup('light');
  await openChat(); await E.delay(25);
  await ask('سؤال أول', { openai: 'e402', anthropic: 'e429' });
  await ask('سؤال ثاني', { openai: 'e402', anthropic: 'e429', gemini: 'e529' });
  await E.pvMode({}); await E.wait(100);
  const sc = await scan();
  ok(sc.n > 8 && sc.bad.length === 0 && (await wide()) <= 0 && (await ev(() => { const b = document.getElementById('ai-bd'); return b.scrollWidth - b.clientWidth; })) <= 0, 'light: switch notes, "answered by" and the list of reasons are readable and fit 320 px (lowest ' + sc.min + ')', sc.bad);
  await ev(() => document.documentElement.setAttribute('data-theme', 'dark')); await E.wait(350);
  const sdk = await scan();
  ok(sdk.n > 8 && sdk.bad.length === 0, 'dark: the same chat is readable (lowest ' + sdk.min + ')', sdk.bad);
  await E.shot('p-dark-chat');
  await ev(() => AI.open('setup')); await E.wait(300);
  await scanSetup('dark');
  await ev(() => document.querySelector('#ai-p .ai-svc').scrollIntoView({ block: 'start' })); await E.wait(150);
  await E.shot('p-dark-rows');
  await ev(() => document.documentElement.setAttribute('data-theme', 'light')); await ev(() => document.documentElement.removeAttribute('data-theme')); await E.wait(250);

  // ---------- 11b. the buttons of a row: no word is cut off at any phone width, and the lines are the same everywhere ----------
  // (the red «delete key» button hides what overflows it, so a narrow row used to squeeze it until «المفتاح» lost its last letter)
  const shape = () => ev(() => [...document.querySelectorAll('#ai-p .ai-row')].map(r => {
    const bs = [...r.querySelectorAll('.ai-ra > *')], clip = [], line = {}, wid = {};
    bs.forEach(b => {
      const br = b.getBoundingClientRect(), k = b.getAttribute('data-ax') || '?', wk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      line[k] = Math.round(br.top); wid[k] = Math.round(br.width);
      let n;
      while ((n = wk.nextNode())) {
        if (!n.nodeValue.trim()) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        for (const q of rg.getClientRects()) if (q.left < br.left - 1 || q.right > br.right + 1) { clip.push(k + ':' + n.nodeValue.trim().slice(0, 14)); break; }
      }
    });
    return { clip, line, wid };
  }));
  for (const w of [390, 360, 320]) {
    await page.setViewportSize({ width: w, height: 800 }); await E.wait(150);
    await withServices(['openai', 'anthropic', 'gemini']); await ev(() => AI.open('setup')); await E.wait(300);
    const sh = await shape();
    ok(sh.length === 3 && sh.every(r => r.clip.length === 0), w + ' px, three services: no word on a button is cut off', sh);
    ok(sh.length === 3 && sh.every(r => r.line.up === r.line.down && r.line.down === r.line.test && r.line.change === r.line.delkey && r.line.change > r.line.test),
      w + ' px, three services: the arrows and «try it» share the first line, «change key» and «delete key» the second', sh);
  }
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 800 }); await E.wait(150);
    await withServices(['anthropic']); await ev(() => AI.open('setup')); await E.wait(300);
    const sh1 = await shape();
    ok(sh1.length === 1 && sh1[0].clip.length === 0 && sh1[0].line.up === undefined, w + ' px, one service: no arrows and no word on a button is cut off', sh1);
    if (w === 390) ok(sh1[0].line.test === sh1[0].line.change && sh1[0].line.change === sh1[0].line.delkey, '390 px, one service: «try it», «change key» and «delete key» sit on one line', sh1);
  }
  await page.setViewportSize({ width: 390, height: 844 }); await E.wait(250);
  await E.close();

  // ---------- 12. the end: no key anywhere ----------
  ok((await leak()).length === 0, 'after everything, none of the three keys is in the page, her data, the assistant, a request or a field', await leak());
};
