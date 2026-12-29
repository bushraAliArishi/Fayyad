// Part K (1.18.1): the assistant panel in every look, at day and at night.
// The hand-drawn look at night paints its cream surfaces with --card but keeps the light --ink meant for the navy page, so the question
// chips, the inactive tabs, the answer bubbles and the footnote had light text on cream. Every text of every screen is measured here.
module.exports = async function (E) {
  const { page, ok, ev } = E;
  const type = async t => { await page.fill('#ai-in', t); await page.keyboard.press('Enter'); };
  const scan = () => ev(() => {
    const parse = s => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const mix = (f, b, a) => ({ r: f.r * a + b.r * (1 - a), g: f.g * a + b.g * (1 - a), b: f.b * a + b.b * (1 - a) });
    const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
    const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const root = document.getElementById('ai-p'), out = { n: 0, bad: [], min: 99 };
    if (!document.getElementById('__still')) { const t = document.createElement('style'); t.id = '__still'; t.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.appendChild(t); }
    const texts = [...root.querySelectorAll('*')].filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
    for (const el of texts) {
      const stack = []; let op = 1;
      for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); stack.unshift({ bg: parse(cs.backgroundColor), img: cs.backgroundImage }); op *= +cs.opacity; }
      // what lies under the panel: the page colour of the look (the panel paints its own --bg first, so this base only matters for see-through panels)
      let cands = [{ r: 128, g: 128, b: 128 }];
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
  const look = (sk, th) => ev(([sk, th]) => { D.skin = sk === 'classic' ? '' : sk; save(); __setDark(th === 'dark'); render(); }, [sk, th]);

  await E.ready(); await E.delay(25); await E.mode('ok');

  // every screen the panel has, in the states that paint something different: tiles, answers, the error bubble, set-up rows, the red message under the key box
  const views = [['empty', 'the first screen with its question chips'], ['chat', 'a conversation with an answer and an error'], ['learn', 'the learning tab'], ['topic', 'a lesson'],
    ['news', 'the news tab'], ['setup', 'the set-up screen'], ['bad', 'the set-up form with its red message']];
  let looks = 0, texts = 0;
  for (const sk of ['classic', 'drawn', 'glass']) {
    for (const th of ['light', 'dark']) {
      await look(sk, th); await E.wait(200);
      for (const [v, name] of views) {
        await ev(() => AI.close()); await E.wait(60);
        if (v === 'empty') { await ev(() => { AI._state.convo.length = 0; AI.open('chat'); }); }
        else if (v === 'chat') { await ev(() => AI.open('chat')); await E.wait(150); await type('كم أقدر أصرف اليوم؟'); await E.idle(); await E.mode('e529'); await type('وش رأيك بصرفي؟'); await E.idle(); await E.mode('ok'); }
        else if (v === 'topic') { await ev(() => AI.open('learn')); await E.wait(200); await page.click('#ai-p [data-ax="topic"]'); await E.idle(); }
        else if (v === 'news') { await ev(() => AI.open('news')); await E.wait(200); const b = await page.$('#ai-p [data-ax="news"]'); if (b) { await b.click(); await E.idle(); } }
        else if (v === 'bad') {
          await ev(() => AI.open('setup')); await E.wait(200);
          const cx = await page.$('#ai-p [data-ax="cancel"]'); if (cx) { await cx.click(); await E.wait(100); }   // a form left open by the last round
          await page.click('#ai-p [data-ax="add"]'); await E.wait(150);
          await page.click('#ai-p [data-ax="pvsel"][data-axi="openai"]'); await E.wait(100);
          await page.fill('#ai-key', 'not a key'); await page.check('#ai-ok'); await page.click('#ai-save'); await E.wait(150);
          ok(await ev(() => { const m = document.getElementById('ai-ms'); return !!m && m.classList.contains('bad') && !!m.textContent.trim(); }), 'the red message is on the screen while it is measured');
        }
        else await ev(v => AI.open(v), v);
        await E.wait(450);
        const r = await scan(); looks++; texts += r.n;
        ok(r.n > 3 && r.bad.length === 0, sk + ' / ' + th + ': ' + name + ' has no text below 4.5:1 (' + r.n + ' texts, lowest ' + r.min + ')', r.bad);
        if (sk === 'drawn' && th === 'dark') await E.shot('k-drawn-dark-' + v);
      }
      await ev(() => AI.close()); await E.wait(100);
    }
  }
  ok(looks === 42 && texts > 400, 'the check really looked at 3 looks x day and night x 7 screens', { looks, texts });
  await ev(() => AI.open('setup')); await E.wait(150);
  const cx2 = await page.$('#ai-p [data-ax="cancel"]'); if (cx2) await cx2.click();
  await ev(() => AI.close());
  await look('classic', 'light'); await E.wait(150);
};
