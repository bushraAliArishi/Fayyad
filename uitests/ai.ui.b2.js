// Part B2: every kind of failure in words she can act on, retry, odd endings, and the level / model choices.
module.exports = async function (E) {
  const { page, ok, ev } = E;
  const type = async t => { await page.fill('#ai-in', t); await page.keyboard.press('Enter'); };
  const last = () => ev(() => { const a = [...document.querySelectorAll('#ai-p .ai-a')].pop(), e = a.querySelector('.ai-er');
    return { text: a.innerText, btns: [...a.querySelectorAll('[data-ax]')].map(b => b.getAttribute('data-ax')), err: !!e, role: e && e.getAttribute('role') }; });
  const clear = async () => { await page.locator('#ai-p [data-ax="clear"]').last().click(); await E.wait(50); };
  const chatReqs = async () => (await E.reqs()).filter(r => r.mode === 'chat');
  await E.ready(); await E.delay(30); await E.mode('ok');
  await ev(() => AI.open('chat'));
  await E.wait(200);

  // ---------- 1. each failure, with what she can do about it ----------
  const CASES = [
    ['e401', /المفتاح غير صحيح/, ['setup'], []],
    ['e402', /الرصيد/, [], ['retry']],
    ['e429', /حدّ الطلبات/, [], ['retry']],
    ['e529', /مشغولة/, ['retry'], []],
    ['net', /تعذر الاتصال/, ['retry'], []],
    ['e413', /طويلة/, ['clear'], ['retry']],
    ['cut', /انقطع الرد/, ['retry'], []],
    ['empty', /غير متوقع/, ['retry'], []]
  ];
  for (const [mode, re, want, notWant] of CASES) {
    await E.mode(mode); await type('سؤال ' + mode); await E.idle();
    const b = await last(), after = await ev(() => ({ busy: !!AI._state.busy, live: window.__aiLive(), send: !!document.querySelector('#ai-ft [data-ax="send"]') }));
    ok(b.err && b.role === 'alert' && re.test(b.text) && want.every(a => b.btns.includes(a)) && notWant.every(a => !b.btns.includes(a)), 'error ' + mode + ': says what happened and offers [' + want.join(',') + ']', b);
    ok(!after.busy && after.live === 0 && after.send, 'error ' + mode + ': nothing is left running and the send button is back', after);
    if (mode === 'e429') ok(/req_01RATE/.test(b.text) && /rate limited/.test(b.text), 'the 429 shows the reason and the request id she can quote to Anthropic', b.text);
    if (mode === 'cut') ok(/بداية الرد/.test(b.text), 'a cut stream keeps what already arrived', b.text);
    await clear();
  }
  await E.shot('b2-error');

  // ---------- 2. retry ----------
  await E.mode('net'); await type('سؤال للمحاولة'); await E.idle();
  await E.mode('ok'); await page.click('#ai-p [data-ax="retry"]'); await E.idle();
  const st = await ev(() => ({ n: AI._state.convo.length, a: AI._state.convo[0].a.length, err: AI._state.convo[0].err, u: AI._state.convo[0].u }));
  const rq = await chatReqs(), l2 = rq.slice(-2);
  ok(st.n === 1 && st.a > 20 && !st.err && st.u === 'سؤال للمحاولة', 'retry replaces the failed turn with a real answer (one turn, her same question)', st);
  ok(l2[0].msgs.length === 1 && l2[1].msgs.length === 1 && l2[0].msgs[0].t === l2[1].msgs[0].t, 'and the retry sends the same single question again, not a longer history', l2.map(r => r.msgs.length));
  await clear();

  // ---------- 3. a failed turn is never sent again as history, and only the last one can be retried ----------
  await E.mode('net'); await type('سؤال فشل'); await E.idle();
  await E.mode('ok'); await type('سؤال ثاني'); await E.idle();
  const old = await ev(() => { const a = document.getElementById('ai-a0'); return { err: !!a.querySelector('.ai-er'), retry: !!a.querySelector('[data-ax="retry"]') }; });
  const r3 = (await chatReqs()).pop();
  ok(old.err && !old.retry, 'an older failed turn stays visible but has no retry button (it would be ambiguous)', old);
  ok(r3.msgs.length === 1 && r3.msgs[0].t === 'سؤال ثاني', 'the failed question is not sent as history with the next one', r3.msgs);
  await clear();

  // ---------- 4. endings that are not errors ----------
  await E.mode('refusal'); await type('سؤال مرفوض'); await E.idle();
  let b = await last();
  ok(!b.err && /ما جاوبت على هذا السؤال/.test(b.text), 'a refusal is explained, not shown as a failure', b);
  await clear();
  await E.mode('maxtok'); await type('سؤال طويل'); await E.idle();
  b = await last();
  ok(!b.err && /انقطع لأنه طويل/.test(b.text) && /كمّلي/.test(b.text), 'a reply cut for length says so and tells her to write «كمّلي»', b);
  await clear(); await E.mode('ok');

  // ---------- 5. what the assistant may see, and which model ----------
  await page.click('#ai-gr'); await E.wait(120);
  const set = await ev(() => ({ view: AI._state.view, radios: [...document.querySelectorAll('#ai-p [role=radio]')].map(r => r.getAttribute('data-ax') + ':' + r.getAttribute('data-axi') + ':' + r.getAttribute('aria-checked')),
    groups: [...document.querySelectorAll('#ai-p [role=radiogroup]')].length, ok: !!document.getElementById('ai-ok'), back: !!document.querySelector('#ai-p .ai-bk') }));
  ok(set.view === 'setup' && set.groups === 2 && set.radios.join() === 'lvl:none:false,lvl:summary:true,lvl:detailed:false,mdl:fast:true,mdl:smart:false' && !set.ok && set.back, 'settings: summary and the fast model are selected, no consent box once enabled, a back link', set);
  await page.click('#ai-p [data-ax="lvl"][data-axi="detailed"]'); await E.wait(60);
  const d1 = await ev(() => ({ c: D.ai.c, on: [...document.querySelectorAll('#ai-p [data-ax=lvl]')].filter(r => r.getAttribute('aria-checked') === 'true').map(r => r.getAttribute('data-axi')), view: AI._state.view }));
  ok(d1.c === 'detailed' && d1.on.join() === 'detailed' && d1.view === 'setup', 'choosing "detailed" saves at once and moves the tick, without leaving the screen', d1);
  await page.click('#ai-p .ai-bk'); await E.wait(100);
  ok((await ev(() => AI._state.view)) === 'chat' && /تفصيلي/.test(await ev(() => document.getElementById('ai-st').textContent)), 'back returns to the chat and the subtitle now says detailed');
  await type('كم باقي لي؟'); await E.idle();
  const names = await ev(() => { const c = new Set(CATS); return [...new Set(tot(M).r.map(x => x.n).filter(n => n && n.length > 3 && !c.has(n)))]; });
  const cd = (await chatReqs()).pop().ctx, seen = names.filter(n => cd.includes(n));
  ok(/Detail shared: detailed/.test(cd) && seen.length >= 3 && cd.length < 14000, 'at the detailed level her item names do go (' + seen.length + ' of ' + names.length + ') and it still fits the limit (' + cd.length + ')', seen);
  ok(!/@|https?:|\b\d{9,}\b/.test(cd), 'and still no emails, links or long numbers in it');
  await clear();
  await page.click('#ai-gr'); await page.click('#ai-p [data-ax="lvl"][data-axi="none"]'); await page.click('#ai-p .ai-bk'); await E.wait(100);
  const hero = await ev(() => ({ chips: document.querySelectorAll('#ai-p .ai-ch button').length, txt: document.querySelector('#ai-p .ai-hi p').textContent, first: document.querySelector('#ai-p .ai-ch button').textContent, card: document.querySelectorAll('#app .ai-ch button').length }));
  ok(hero.chips === 3 && /مقفلة/.test(hero.txt) && hero.first === 'كيف أبدأ ميزانية؟' && hero.card === 3, 'with "none" the starters become general ones and the screen says her data is locked', hero);
  await page.click('#ai-p .ai-ch button'); await E.idle();
  ok((await chatReqs()).pop().ctx === '', 'and the request carries no budget text at all');
  await clear();
  await page.click('#ai-gr'); await page.click('#ai-p [data-ax="lvl"][data-axi="summary"]'); await page.click('#ai-p [data-ax="mdl"][data-axi="smart"]'); await page.click('#ai-p .ai-bk'); await E.wait(100);
  await type('حلّلي'); await E.idle();
  const sm = (await chatReqs()).pop(), cost = await ev(() => document.querySelector('#ai-p .ai-a .ai-mt').textContent);
  ok(sm.model === 'smart' && /≈ 2\.\d هللة/.test(cost), 'the smarter model is used when chosen, and its cost note is about 20 times higher: ' + cost, { m: sm.model, cost });
  await clear();
  await page.click('#ai-gr'); await page.click('#ai-p [data-ax="mdl"][data-axi="fast"]'); await page.click('#ai-p .ai-bk'); await E.wait(100);
  ok((await E.cfg()).m === 'fast' && (await E.cfg()).c === 'summary', 'and back to the defaults for the rest of the run');
  await E.close();
};
