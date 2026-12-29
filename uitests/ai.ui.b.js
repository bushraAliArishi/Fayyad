// Part B: the chat. A question from the card, streaming, what is sent, safe rendering, history, typing while it streams, stop.
module.exports = async function (E) {
  const { page, ok, ev } = E;
  const TEXT = '';
  const type = async t => { await page.fill('#ai-in', t); await page.keyboard.press('Enter'); };
  const body = () => ev(() => document.getElementById('ai-bd').innerText);
  await E.ready();
  await E.mode('ok'); await E.delay(60);
  const names = await ev(() => { const c = new Set(CATS); return [...new Set(tot(M).r.map(x => x.n).filter(n => n && n.length > 3 && !c.has(n)))]; });
  ok(names.length >= 3, 'her period has real item names to look for in what is sent (' + names.slice(0, 3).join('، ') + ')', names);

  // ---------- 1. a chip on the Month card ----------
  const q1 = await ev(() => AIC.STARTERS[0].q);
  await page.click('#app .ai-ch button');
  await page.waitForFunction(() => AI._state.open && AI._state.busy, null, { timeout: 3000 });
  const live = await ev(() => ({ view: AI._state.view, u: (document.querySelector('#ai-p .ai-u') || {}).textContent, a: !!document.getElementById('ai-a0'), busyAttr: (document.getElementById('ai-a0') || document.body).getAttribute('aria-busy'),
    stopBtn: !!document.querySelector('#ai-ft [data-ax="stop"]'), sendBtn: !!document.querySelector('#ai-ft [data-ax="send"]'), ta: !!document.getElementById('ai-in') }));
  ok(live.view === 'chat' && live.u === q1 && live.a && live.busyAttr === 'true' && live.stopBtn && !live.sendBtn && live.ta, 'a chip opens the chat and asks its full question at once; the reply is marked busy and the button became "stop"', live);
  await E.idle();
  const t0 = await E.turn(0);
  const done = await ev(() => { const a = document.getElementById('ai-a0'); return { busy: a.getAttribute('aria-busy'), strong: [...a.querySelectorAll('strong,b')].map(x => x.textContent), li: a.querySelectorAll('li').length, h4: a.querySelectorAll('h4').length, mt: (a.querySelector('.ai-mt') || {}).textContent,
    send: !!document.querySelector('#ai-ft [data-ax="send"]'), stop: !!document.querySelector('#ai-ft [data-ax="stop"]') }; });
  ok(t0.done && !t0.err && t0.a.startsWith('حسب أرقامك، المتبقي **1,200**') && t0.a.endsWith('قلّلي البنود المتغيرة شوي.'), 'the pieces were joined in order, even with **bold** split across two of them', t0.a);
  ok(done.busy === null && done.strong[0] === '1,200' && done.li === 2 && done.h4 === 1 && done.send && !done.stop, 'rendered as bold, 2 bullets and a heading; busy cleared; the send button is back', done);
  ok(/هللة/.test(done.mt) && /≈|أقل من/.test(done.mt), 'a small cost note under the reply: ' + done.mt, done);
  const r1 = (await E.reqs()).filter(r => r.mode === 'chat');
  ok(r1.length === 1 && r1[0].model === 'fast' && r1[0].msgs.length === 1 && r1[0].msgs[0].r === 'u' && r1[0].msgs[0].t === (await ev(() => AIC.STARTERS[0].q)), 'what was sent: chat mode, fast model, exactly her question', r1[0]);
  const c1 = r1[0].ctx;
  ok(/Remaining now/.test(c1) && /Daily allowance/.test(c1) && c1.length > 300 && c1.length < 14000, 'the budget summary rides along (' + c1.length + ' chars)', c1.slice(0, 80));
  ok(names.every(n => !c1.includes(n)), 'at the summary level not one of her item names is in what is sent');
  ok(!/\b\d{9,}\b|@|https?:/.test(c1), 'no long numbers, emails or links in it');
  await E.shot('b-answer');

  // ---------- 2. nothing the model says can run code ----------
  await E.mode('xss'); await type('اختبار');
  await E.idle();
  const x = await ev(() => { const a = document.getElementById('ai-a1'); return { flag: window.__xss, img: a.querySelectorAll('img,script,iframe,object').length, href: [...a.querySelectorAll('a')].map(l => l.getAttribute('href')), text: a.innerText, code: a.querySelectorAll('code').length, strong: a.querySelectorAll('strong,b').length }; });
  ok(x.flag === undefined && x.img === 0 && !x.href.some(h => /^\s*javascript:/i.test(h || '')), 'a reply full of <img onerror>, <script> and javascript: links does nothing', x);
  ok(/<img src=x/.test(x.text) && x.code === 1 && x.strong === 1, 'it is shown as plain text, while `code` and **bold** still render', x);

  // ---------- 3. the second question carries the conversation ----------
  await E.mode('ok'); await type('وش أقدر أقلّل؟'); await E.idle();
  const r3 = (await E.reqs()).filter(r => r.mode === 'chat').pop();
  const hist = await ev(() => AI._state.convo.map(t => t.a));
  ok(r3.msgs.length === 5 && r3.msgs.map(m => m.r).join('') === 'uauau' && r3.msgs[1].t === hist[0] && r3.msgs[3].t === hist[1] && r3.msgs[4].t === 'وش أقدر أقلّل؟', 'the third question sends the two earlier pairs in order, alternating, then the new question', r3.msgs.map(m => m.r + ':' + m.t.slice(0, 12)));
  ok((await ev(() => document.querySelectorAll('#ai-p .ai-u').length)) === 3 && (await ev(() => document.querySelectorAll('#ai-p .ai-a').length)) === 3, 'three questions and three replies on screen');

  // ---------- 4. typing while a reply streams ----------
  await E.delay(120);
  await type('سؤال رابع'); await page.waitForFunction(() => AI._state.busy, null, { timeout: 2000 });
  await page.fill('#ai-in', 'نص أكتبه والرد ينزل');
  const during = await ev(() => ({ v: document.getElementById('ai-in').value, stop: !!document.querySelector('#ai-ft [data-ax="stop"]') }));
  await page.keyboard.press('Enter'); await E.wait(60);
  ok(during.stop && (await ev(() => document.getElementById('ai-in').value)) === 'نص أكتبه والرد ينزل' && (await E.state()).n === 4, 'Enter while it is still answering does not send a second question and keeps what she typed');
  await E.idle();
  ok((await ev(() => document.getElementById('ai-in').value)) === 'نص أكتبه والرد ينزل' && (await ev(() => !!document.querySelector('#ai-ft [data-ax="send"]'))), 'when the reply ends her half-written text is still in the box');
  await page.fill('#ai-in', ''); await E.delay(60);

  // ---------- 5. stop in the middle ----------
  await E.mode('slow'); await E.delay(40);
  await type('سؤال طويل الجواب');
  await page.waitForFunction(() => { const t = AI._state.convo[AI._state.convo.length - 1]; return t && t.a.length > 30; }, null, { timeout: 5000 });
  await page.click('#ai-ft [data-ax="stop"]'); await E.wait(60);
  const len1 = (await E.turn(-1)).a.length; await E.wait(400);
  const t5 = await E.turn(-1), live5 = await ev(() => window.__aiLive());
  ok(live5 === 0 && t5.a.length === len1 && t5.stopped && t5.done && !t5.err, 'stop cancels the call at once: nothing more arrives, the text so far stays, no error', { live5, len1, now: t5.a.length });
  ok(/أوقفتِ الرد/.test(await body()) && (await ev(() => !!document.querySelector('#ai-ft [data-ax="send"]'))), 'it says she stopped it, and the send button is back');
  await E.mode('ok'); await E.delay(30); await type('كمّلي'); await E.idle();
  const r5 = (await E.reqs()).filter(r => r.mode === 'chat').pop();
  ok(r5.msgs.some(m => m.r === 'a' && m.t === t5.a), 'the partial reply is part of the history the next question sends');

  // ---------- 6. stop before a single word: the question goes back into the box ----------
  const n6 = (await E.state()).n;
  await E.delay(700); await type('سؤال أوقفه بسرعة'); await page.waitForFunction(() => AI._state.busy, null, { timeout: 2000 });
  await page.click('#ai-ft [data-ax="stop"]'); await E.wait(900);
  const s6 = await ev(() => ({ n: AI._state.convo.length, v: document.getElementById('ai-in').value, live: window.__aiLive(), busy: !!AI._state.busy, active: document.activeElement.id }));
  ok(s6.n === n6 && s6.v === 'سؤال أوقفه بسرعة' && s6.live === 0 && !s6.busy && s6.active === 'ai-in', 'stopping before any text removes the empty turn and hands the question back in the box (nothing arrives later)', s6);
  await E.delay(30);
};
