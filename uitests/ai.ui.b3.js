// Part B3: closing and coming back (the answer keeps coming), the Android back button, Escape, focus, keyboard, hidden numbers, a failed snapshot.
module.exports = async function (E) {
  const { page, ok, ev } = E;
  const type = async t => { await page.fill('#ai-in', t); await page.keyboard.press('Enter'); };
  const chatReqs = async () => (await E.reqs()).filter(r => r.mode === 'chat');
  const panel = () => ev(() => { const p = document.getElementById('ai-p'); return p ? { hidden: p.hidden, view: AI._state.view, inert: document.getElementById('app').inert, open: AI._state.open } : null; });
  await E.ready(); await E.delay(30); await E.mode('ok');

  // ---------- 1. close while it answers, come back ----------
  await page.click('#app [data-ax="open"]'); await E.wait(200);
  await E.mode('slow'); await E.delay(30);
  await type('جواب طويل بالخلفية');
  await page.waitForFunction(() => { const t = AI._state.convo[AI._state.convo.length - 1]; return t && t.a.length > 20; }, null, { timeout: 5000 });
  await page.click('#ai-p [data-ax="close"]'); await E.wait(60);
  const c1 = await ev(() => ({ p: document.getElementById('ai-p').hidden, inert: document.getElementById('app').inert, nav: document.querySelector('nav').inert, busy: !!AI._state.busy, len: AI._state.convo[AI._state.convo.length - 1].a.length,
    focus: document.activeElement && document.activeElement.getAttribute('data-ax') }));
  ok(c1.p && !c1.inert && !c1.nav && c1.busy, 'closing hides the panel and makes the page usable again, while the answer keeps coming', c1);
  ok(c1.focus === 'open', 'the focus goes back to the button she used to open it', c1);
  await E.wait(500);
  const len2 = await ev(() => AI._state.convo[AI._state.convo.length - 1].a.length);
  ok(len2 > c1.len + 5, 'it kept streaming while the panel was closed (' + c1.len + ' → ' + len2 + ' characters)');
  await page.click('#app [data-ax="open"]'); await E.wait(150);
  const re = await ev(() => { const a = document.getElementById('ai-a0'); return { view: AI._state.view, busy: a.getAttribute('aria-busy'), len: AI._state.convo[0].a.length, shown: a.innerText.length, stop: !!document.querySelector('#ai-ft [data-ax="stop"]') }; });
  ok(re.view === 'chat' && re.busy === 'true' && re.len >= len2 && re.shown > 30 && re.stop, 'opening it again shows the live reply with its stop button', re);
  await page.click('#ai-ft [data-ax="stop"]'); await E.wait(80);
  await E.mode('ok');

  // ---------- 2. the Android back button, Escape ----------
  const b1 = await ev(() => window.spBack()), p1 = await panel();
  ok(b1 === true && p1.hidden, 'the phone back button closes the panel and says it handled it', { b1, p1 });
  await ev(() => AI.open('setup')); await E.wait(100);
  const b2 = await ev(() => window.spBack()), p2 = await panel();
  ok(b2 === true && !p2.hidden && p2.view === 'chat', 'from settings the back button goes back to the chat first', p2);
  const b3 = await ev(() => window.spBack()), p3 = await panel();
  ok(b3 === true && p3.hidden, 'and the next press closes it', p3);
  const b4 = await ev(() => window.spBack());
  ok(typeof b4 === 'boolean' && (await panel()).hidden, 'with the panel closed the press goes on to the app\'s own handler (' + b4 + ')');
  await ev(() => AI.open('chat')); await E.wait(100); await page.keyboard.press('Escape'); await E.wait(60);
  ok((await panel()).hidden, 'Escape closes the chat');
  await ev(() => AI.open('setup')); await E.wait(100); await page.keyboard.press('Escape'); await E.wait(60);
  const e2 = await panel();
  ok(!e2.hidden && e2.view === 'chat', 'Escape in settings goes back to the chat', e2);
  await page.keyboard.press('Escape'); await E.wait(60);

  // ---------- 3. keyboard ----------
  await ev(() => AI.open('chat')); await E.wait(120);
  const outside = [];
  for (let i = 0; i < 45; i++) { await page.keyboard.press(i < 35 ? 'Tab' : 'Shift+Tab'); const inside = await ev(() => document.getElementById('ai-p').contains(document.activeElement)); if (!inside) outside.push(i); }
  ok(outside.length === 0, 'Tab and Shift+Tab never leave the dialog (45 presses)', outside);
  await page.focus('#ai-tab-chat'); await page.keyboard.press('ArrowLeft'); await E.wait(60);
  const tabs = await ev(() => ({ view: AI._state.view, sel: [...document.querySelectorAll('#ai-tb [role=tab]')].map(t => t.getAttribute('aria-selected')).join(), focus: document.activeElement.id }));
  ok(tabs.view === 'learn' && tabs.sel === 'false,true,false' && tabs.focus === 'ai-tab-learn', 'the arrow keys move between tabs (left is next in right-to-left)', tabs);
  await page.keyboard.press('ArrowRight'); await E.wait(60);
  ok((await ev(() => AI._state.view)) === 'chat', 'and right goes back');
  const n0 = (await E.reqs()).length;
  await page.fill('#ai-in', 'سطر'); await page.keyboard.press('Shift+Enter'); await page.keyboard.type('ثاني');
  const sh = await ev(() => ({ v: document.getElementById('ai-in').value, h: document.getElementById('ai-in').offsetHeight }));
  ok(sh.v === 'سطر\nثاني' && sh.h > 46 && sh.h <= 132 && (await E.reqs()).length === n0, 'Shift+Enter adds a line and the box grows (' + sh.h + 'px) without sending', sh);
  await page.fill('#ai-in', '   '); await page.keyboard.press('Enter'); await E.wait(50);
  ok((await E.reqs()).length === n0, 'an empty or blank question is never sent');
  await ev(() => { const t = document.getElementById('ai-in'); t.value = 'ل'.repeat(7000); t.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.keyboard.press('Enter'); await E.idle();
  const big = (await chatReqs()).pop();
  ok(big.msgs[big.msgs.length - 1].t.length === 5900, 'a huge question is cut to what the phone accepts instead of failing', big.msgs[big.msgs.length - 1].t.length);
  ok((await ev(() => document.getElementById('ai-in').value)) === '' && (await ev(() => document.getElementById('ai-in').offsetHeight)) === 46, 'the box empties and shrinks after sending');
  await page.click('#ai-p [data-ax="clear"]');

  // ---------- 4. "hide numbers" hides them in the answers too ----------
  await type('كم باقي؟'); await E.idle();
  await ev(() => { D.hide = true; save(); render(); });
  await ev(() => AI.open('chat')); await E.wait(100);
  const hd = await ev(() => document.getElementById('ai-bd').innerText);
  ok(!/1,200/.test(hd) && /••••/.test(hd), 'with the page\'s hide-numbers switch on, amounts in an answer show as ••••', hd.slice(0, 200));
  await ev(() => { D.hide = false; save(); render(); });
  await ev(() => AI.open('chat')); await E.wait(100);
  ok(/1,200/.test(await ev(() => document.getElementById('ai-bd').innerText)), 'and come back when it is off');
  await page.click('#ai-p [data-ax="clear"]');

  // ---------- 5. the page could not be read: the reply is general and says so ----------
  await ev(() => { window.__tot = window.tot; window.tot = function () { throw new Error('boom'); }; });
  await type('سؤال بلا أرقام'); await E.idle();
  await ev(() => { window.tot = window.__tot; });
  const bad = (await chatReqs()).pop(), meta = await ev(() => document.querySelector('#ai-p .ai-a .ai-mt').textContent);
  ok(bad.ctx === '' && /ما قدرنا نجهّز أرقام ميزانيتك/.test(meta), 'if the budget cannot be read, nothing is sent and the answer carries a note that it is general', { ctx: bad.ctx, meta });
  await E.close();
};
