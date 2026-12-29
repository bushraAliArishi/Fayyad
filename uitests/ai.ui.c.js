// Part C1: lessons and the news summary.
module.exports = async function (E) {
  const { page, ok, ev } = E;
  const type = async t => { await page.fill('#ai-in', t); await page.keyboard.press('Enter'); };
  const reqs = async m => (await E.reqs()).filter(r => r.mode === m);
  const hits = () => ev(() => ({ http: window.__http || [], denied: window.__httpDenied || [] }));
  await E.ready(); await E.delay(30); await E.mode('ok');

  // ---------- 1. lessons ----------
  await ev(() => AI.open('learn')); await E.wait(150);
  const lt = await ev(() => ({ tiles: document.querySelectorAll('#ai-p .ai-t').length, titles: [...document.querySelectorAll('#ai-p .ai-t b')].map(b => b.textContent), svgs: document.querySelectorAll('#ai-p .ai-t svg').length, sub: document.querySelectorAll('#ai-p .ai-t small').length }));
  ok(lt.tiles === 8 && lt.svgs === 8 && lt.sub === 8 && lt.titles[0] === 'صندوق الطوارئ', 'the lessons tab has 8 topics, each with an icon and a one-line promise', lt);
  const topic0 = await ev(() => AIC.TOPICS[0].q);
  await page.click('#ai-p .ai-t:nth-child(1)'); await E.idle();
  const l1 = (await reqs('learn'))[0], v1 = await ev(() => ({ view: AI._state.view, u: document.querySelector('#ai-p .ai-u').textContent, ol: document.querySelectorAll('#ai-p .ai-a ol li').length, h4: document.querySelectorAll('#ai-p .ai-a h4').length }));
  ok(l1 && l1.msgs.length === 1 && l1.msgs[0].t === topic0 && l1.model === 'fast' && v1.view === 'chat' && v1.u === topic0, 'a topic switches to the chat and asks its lesson in learn mode', { l1: l1 && l1.msgs, v1 });
  ok(v1.ol === 2 && v1.h4 === 1, 'the lesson renders with a heading and a numbered list', v1);
  await type('اشرحي أكثر'); await E.idle();
  const l2 = (await reqs('learn'))[1];
  ok(l2 && l2.msgs.length === 3 && l2.msgs[2].t === 'اشرحي أكثر', 'a follow-up stays in learn mode and carries the lesson so far', l2 && l2.msgs.length);
  await ev(() => AI.open('learn')); await page.click('#ai-p .ai-t:nth-child(2)'); await E.idle();
  const l3 = (await reqs('learn'))[2], n3 = await E.state();
  ok(l3.msgs.length === 1 && n3.n === 1, 'a new topic starts a fresh conversation (no old lesson sent along)', { len: l3.msgs.length, n: n3.n });
  await page.click('#ai-p [data-ax="clear"]'); await type('سؤال عادي'); await E.idle();
  ok((await reqs('chat')).pop().msgs.length === 1 && (await E.state()).mode === 'chat', 'clearing the chat leaves learn mode');
  await E.mode('slow'); await E.delay(40); await ev(() => AI.open('learn')); await page.click('#ai-p .ai-t:nth-child(3)'); await E.wait(120);
  await page.click('#ai-p [data-ax="tab"][data-axi="learn"]'); await E.wait(60);
  const n4 = (await reqs('learn')).length; await page.click('#ai-p .ai-t:nth-child(4)'); await E.wait(60);
  const hint = await ev(() => document.getElementById('ai-st').textContent);
  ok((await reqs('learn')).length === n4 && /انتظري/.test(hint), 'tapping a topic while an answer is streaming does not start a second one; a hint says why', hint);
  await ev(() => AI.open('chat')); await page.click('#ai-ft [data-ax="stop"]'); await E.mode('ok'); await E.delay(30);

  // ---------- 2. the news summary ----------
  await ev(() => AI.open('news')); await E.wait(150);
  const n0 = (await hits()).http.length;
  ok((await ev(() => /تلخيص الأخبار/.test(document.getElementById('ai-bd').innerText))) && (await reqs('news')).length === 0, 'the news tab waits for her: nothing is fetched or asked until she taps');
  await page.click('#ai-p [data-ax="news"]');
  await page.waitForFunction(() => AI._state.news.status === 'streaming' || AI._state.news.status === 'done', null, { timeout: 8000 });
  await page.waitForFunction(() => AI._state.news.status === 'done', null, { timeout: 8000 }); await E.wait(100);
  const nq = (await reqs('news'))[0], h = await hits(), nw = await ev(() => ({ n: AI._state.news.n, failed: AI._state.news.failed, h4: [...document.querySelectorAll('#ai-nw h4')].map(x => x.textContent), src: (document.querySelector('.ai-src') || {}).textContent, btns: [...document.querySelectorAll('#ai-bd .rw [data-ax]')].map(b => b.getAttribute('data-ax')) }));
  ok(nq && nq.model === 'fast' && nq.ctx === '' && nq.msgs.length === 1 && nq.msgs[0].r === 'u', 'the summary request: news mode, no budget text, one short instruction', nq && { ctx: nq.ctx, msgs: nq.msgs });
  ok(typeof nq.news === 'string' && /^## /m.test(nq.news) && (nq.news.match(/^- /gm) || []).length >= 10 && nq.news.length < 9000 && !/https?:|<|>/.test(nq.news), 'the headlines it is given: grouped, a dozen or more lines, under the limit, no links and no markup (' + nq.news.length + ' chars)', nq.news.slice(0, 160));
  const fresh = h.http.slice(n0);
  ok(fresh.length === 3 && fresh.every(u => /^https:\/\/news\.google\.com\/rss\/search\?q=/.test(u)) && h.denied.length === 0, 'the page fetched exactly 3 Google News searches and nothing the phone would refuse', fresh);
  ok(nw.n >= 10 && nw.h4.length >= 2 && /عنوان من أخبار Google/.test(nw.src) && nw.btns.join() === 'news,headlines', 'shown with its sources note and two buttons: refresh and read the headlines', nw);
  const hlBtn = '#ai-p [data-ax="headlines"]';
  await page.click(hlBtn); await E.wait(80);
  const hl = await ev(() => ({ li: document.querySelectorAll('#ai-hl li').length, h4: document.querySelectorAll('#ai-hl h4').length, label: document.querySelector('[data-ax="headlines"]').textContent.trim(), links: document.querySelectorAll('#ai-hl a').length }));
  ok(hl.li === nw.n && hl.h4 >= 2 && /إخفاء/.test(hl.label) && hl.links === 0, 'the headlines list shows every headline as text, with no links', hl);
  await page.click(hlBtn); await E.wait(60);
  ok((await ev(() => document.querySelectorAll('#ai-hl').length)) === 0, 'and hides again');
  await page.click('#ai-p [data-ax="news"]'); await page.waitForFunction(() => AI._state.news.status === 'done', null, { timeout: 8000 }); await E.wait(100);
  ok((await hits()).http.length - n0 === 6, 'refresh asks Google News again (a forced update, not the 10-minute copy)', (await hits()).http.length - n0);
  await E.shot('c-news');

  // ---------- 3. what a hostile headline cannot do ----------
  await ev(() => sessionStorage.setItem('__news', 'evil')); await page.click('#ai-p [data-ax="news"]'); await page.waitForFunction(() => AI._state.news.status === 'done', null, { timeout: 8000 }); await E.wait(100);
  const ev1 = (await reqs('news')).pop(), evs = await ev(() => ({ flag: window.__xss, img: document.querySelectorAll('#ai-bd img, #ai-bd script').length, text: document.getElementById('ai-bd').innerText }));
  ok(!/<|>|javascript:|https?:/.test(ev1.news) && evs.img === 0, 'headlines with markup, javascript: and phishing links are cleaned before they go to the model and nothing runs', { news: ev1.news.slice(0, 200), evs: evs.img });
  await ev(() => sessionStorage.setItem('__news', 'gold'));

  // ---------- 4. the model fails after the headlines arrived ----------
  await E.mode('e529'); await page.click('#ai-p [data-ax="news"]'); await page.waitForFunction(() => AI._state.news.status === 'error', null, { timeout: 8000 }); await E.wait(100);
  const ne = await ev(() => ({ alert: !!document.querySelector('#ai-nw .ai-er'), text: document.querySelector('#ai-nw .ai-er').innerText, btns: [...document.querySelectorAll('#ai-bd [data-ax]')].map(b => b.getAttribute('data-ax')), busy: !!AI._state.busy }));
  ok(ne.alert && /مشغولة/.test(ne.text) && ne.btns.includes('news') && ne.btns.includes('headlines') && !ne.busy, 'a busy model: the news tab says so, and she can still read the headlines or try again', ne);
  await E.mode('ok'); await page.click('#ai-p .ai-er [data-ax="news"]'); await page.waitForFunction(() => AI._state.news.status === 'done', null, { timeout: 8000 });
  ok((await ev(() => !document.querySelector('#ai-nw .ai-er'))), 'trying again clears the error and shows the summary');

  // ---------- 5. no headlines at all (offline, nothing saved) ----------
  await E.wipe(); await E.ping('ok'); await E.enable();
  ok((await ev(() => (typeof STO !== 'undefined' && STO.get('mk1')) || '')) === '', 'precondition: a really empty start has no saved market data');
  await ev(() => sessionStorage.setItem('__httpMode', 'fail')); await ev(() => AI.open('news')); await E.wait(100);
  await page.click('#ai-p [data-ax="news"]'); await page.waitForFunction(() => AI._state.news.status === 'error', null, { timeout: 8000 }); await E.wait(100);
  const off = await ev(() => ({ text: document.querySelector('#ai-nw .ai-er').innerText, btns: [...document.querySelectorAll('#ai-bd [data-ax]')].map(b => b.getAttribute('data-ax')), busy: !!AI._state.busy }));
  ok(/ما قدرنا نجيب الأخبار/.test(off.text) && off.btns.includes('news') && !off.btns.includes('headlines') && !off.busy && (await reqs('news')).length === 0, 'no headlines: says so, offers retry, and asks the model nothing', off);
  await ev(() => sessionStorage.removeItem('__httpMode')); await page.click('#ai-p .ai-er [data-ax="news"]'); await page.waitForFunction(() => AI._state.news.status === 'done', null, { timeout: 8000 });
  ok((await reqs('news')).length === 1, 'and once the network is back the same button works');
  await E.close();
};
