// Drives the real app page with the two games of 1.23.0 («مضربان» and «أزواج») and the plain look: the entry in Settings, the ready cards with their choices and what is kept,
// every way of moving (touch, keys, buttons), the rules on the real screen (points, streaks, best scores, pairs, the look at a wrong pair), pause, the phone's back key,
// damaged saved values, that the plain look is the same in all five looks, the switch «شكل اللعب» on the two older games, layout on several screens, reduced motion,
// and that nothing leaves the phone. The game's own clock is stopped (requestAnimationFrame answers 0) so that GAMES.advance(ms) is the only thing that moves a game;
// one block near the end lets the real loop run.
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const fs = require('fs'), path = require('path');
let fails = 0, passes = 0;
function walk(a, b, path, out) {
  if (out.length > 6 || JSON.stringify(a) === JSON.stringify(b)) return;
  if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], path + '.' + k, out); }
  else out.push(path + ': ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b));
}
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const WWW = path.join(__dirname, '..', 'work', 'assets', 'www');
const NAMES = ['دائرة', 'مربع', 'مثلث', 'معين', 'علامة زائد', 'علامة ضرب', 'نجمة', 'سداسي', 'حلقة', 'هلال', 'شريط', 'سهم'];

(async () => {
  const br = await chromium.launch();
  const mk = async (o = {}) => {
    const ctx = await br.newContext({ viewport: o.vp || { width: 390, height: 844 }, deviceScaleFactor: o.dpr || 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh', reducedMotion: o.reduced ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(H.fakeBridge, H.FX); await ctx.addInitScript(require('./nofold.js'));
    if (o.db) await ctx.addInitScript(db => { try { sessionStorage.setItem('__fakedb', db); } catch (e) { } }, o.db);
    if (o.audio) await ctx.addInitScript(() => {
      window.__ac = 0; window.__osc = 0;
      window.AudioContext = function () {
        window.__ac++; this.currentTime = 0; this.state = 'running'; this.destination = {}; this.resume = () => Promise.resolve();
        this.createOscillator = () => { window.__osc++; return { connect() { }, start() { }, stop() { }, frequency: { value: 0 }, type: '' }; };
        this.createGain = () => ({ connect() { }, gain: { setValueAtTime() { }, exponentialRampToValueAtTime() { }, linearRampToValueAtTime() { } } });
      };
    });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(H.NOW));
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    page.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
    page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errs.push('network: ' + r.url()); });
    const boot = async () => { await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForFunction(() => window.GAMES && typeof D === 'object' && D);
      await page.waitForFunction(() => D.ev && D.ev.fxts, null, { timeout: 15000 }).catch(() => { }); await page.waitForTimeout(500); };
    return { ctx, page, errs, ev: (f, a) => page.evaluate(f, a), boot };
  };
  const still = page => page.evaluate(() => { if (!window.__raf0) window.__raf0 = window.requestAnimationFrame; window.requestAnimationFrame = function () { return 0; }; });
  const live = page => page.evaluate(() => { if (window.__raf0) window.requestAnimationFrame = window.__raf0; });

  const A = await mk({ audio: true });
  const { page, ev, errs } = A;
  await A.boot(); await still(page);
  // small readers
  const st = () => ev(() => { const h = GAMES.live(); return h ? h.st : null; });
  const hud = () => ev(() => { const o = {}; document.querySelectorAll('#gmv [data-gmv-k]').forEach(e => { o[e.getAttribute('data-gmv-k')] = e.textContent; }); return o; });
  const hudLabels = () => ev(() => [...document.querySelectorAll('#gmv .gmv-s i')].map(e => e.textContent));
  const duelS = () => ev(() => { const s = GAMES.live().inst.state(); return { pa: s.pa, pb: s.pb, over: s.over, mode: s.mode, level: s.level, ax: s.a.x, bx: s.b.x, ball: { x: s.ball.x, y: s.ball.y, vx: s.ball.vx, vy: s.ball.vy }, serve: s.serve.t, time: s.time, hits: s.hits }; });
  const pairsS = () => ev(() => { const s = GAMES.live().inst.state(); return { moves: s.moves, found: s.found, n: s.n, miss: s.miss, over: s.over, size: s.size, first: s.first, cards: s.cards.map(c => [c.k, c.up ? 1 : 0, c.done ? 1 : 0]) }; });
  const card = () => ev(() => { const c = document.querySelector('#gmv .gmv-card'); if (!c) return null; return { h: c.querySelector('h3').textContent, p: (c.querySelector('p') || {}).textContent || '', btns: [...c.querySelectorAll('button')].map(b => b.textContent.trim()), res: [...c.querySelectorAll('.gmv-res span')].map(s => [s.querySelector('i').textContent, s.querySelector('b').textContent]), rec: (c.querySelector('.gmv-rec') || {}).textContent || '', active: document.activeElement && document.activeElement.textContent.trim() }; });
  const dgm = () => ev(() => JSON.stringify(D.gm === undefined ? null : D.gm));
  const forceDuel = what => ev(what => {
    const s = GAMES.live().inst.state(); s.serve.t = 0;
    if (what === 'win') { s.pa = Math.max(s.pa, 6); s.ball.x = 5; s.ball.y = 3; s.ball.vx = 0; s.ball.vy = -100; }
    else { s.pb = Math.max(s.pb, 6); s.ball.x = 5; s.ball.y = 170; s.ball.vx = 0; s.ball.vy = 100; }
  }, what);
  const startGame = async () => { await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(60); };
  const closeGame = async () => { await ev(() => GAMES.close()); await page.waitForTimeout(120); };
  const pairsSolve = async (misses) => {   // play every pair through the real taps; `misses` wrong pairs are tried first (each one a move)
    for (let m = 0; m < misses; m++) {
      const s = await pairsS(); const live = s.cards.map((c, i) => [c, i]).filter(([c]) => !c[2] && !c[1]);
      const a = live[0], b = live.find(([c]) => c[0] !== a[0][0]);
      await page.click('.gpr-t[data-i="' + a[1] + '"]'); await page.click('.gpr-t[data-i="' + b[1] + '"]');
      await ev(() => GAMES.advance(1000));
    }
    for (;;) {
      const s = await pairsS(); const live = s.cards.map((c, i) => [c, i]).filter(([c]) => !c[2]);
      if (!live.length) break;
      const a = live[0], b = live.find(([c, i]) => i !== a[1] && c[0] === a[0][0]);
      await page.click('.gpr-t[data-i="' + a[1] + '"]'); await page.click('.gpr-t[data-i="' + b[1] + '"]');
    }
  };
  const pe = (type, id, x, y) => ev(([type, id, x, y]) => {
    const t = type === 'pointerdown' ? document.elementFromPoint(x, y) : document.getElementById('gmv');
    t.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 11, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  }, [type, id, x, y]);

  // ---------- 1. the files and the wiring ----------
  const w = await ev(() => ({
    links: [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute('href')),
    scripts: [...document.querySelectorAll('script[src]')].map(s => s.getAttribute('src')),
    inline: document.querySelectorAll('script:not([src])').length,
    c: [typeof GAMEC.duel, typeof GAMEC.pairs, typeof GAMES.host, typeof GAMES.host.add, typeof GAMES.kit]
  }));
  const order = ['debts.js', 'games-core.js', 'games-duel-core.js', 'games-pairs-core.js', 'games.js', 'games-host.js', 'games-duel.js', 'games-pairs.js'].map(f => w.scripts.indexOf(f));
  ok(order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), 'the scripts load in this order: debts, the three rule files, games.js, the host, then the two games', w.scripts);
  ok(w.links.indexOf('games-plain.css') === w.links.indexOf('games.css') + 1 && w.links.indexOf('games.css') > w.links.indexOf('splash.css'), 'games-plain.css is linked right after games.css, after the other sheets', w.links);
  ok(w.inline === 1, 'the page still has exactly one inline script', w.inline);
  ok(JSON.stringify(w.c) === JSON.stringify(['object', 'object', 'object', 'function', 'object']), 'GAMEC.duel, GAMEC.pairs, GAMES.host.add and GAMES.kit exist', w.c);
  ok(await ev(() => GAMES.host.add(null) === false && GAMES.host.add({ id: 'Bad Id' }) === false && GAMES.host.add({ id: 'ok1', name: 'a<b', blurb: 'x', make() { }, field() { }, hud() { }, ready: { title: 't', how: 'h' } }) === false), 'a game with a broken description is refused (no id, a bad id, a tag in its name)');
  ok(await ev(() => { GAMES.open('nope'); return !document.getElementById('gmv'); }), 'opening an id that does not exist opens nothing and fails nothing');

  // ---------- 2. the page «ألعاب» ----------
  await ev(() => go('g-games')); await page.waitForTimeout(400);
  const tiles = await ev(() => [...document.querySelectorAll('#sg-games .gm-tile')].map(t => ({ id: t.dataset.gm, name: t.querySelector('b').textContent, pl: t.querySelector('.gm-pv').classList.contains('gmp'), dpl: t.querySelector('.gm-pv').getAttribute('data-pl'), svg: !!t.querySelector('.gm-pv svg'), best: t.querySelector('[data-gmb]').textContent, h: t.getBoundingClientRect().height, blurb: t.querySelector('small').textContent.length })));
  ok(tiles.map(t => t.id).join() === 'snake,crates,duel,pairs,seeds,tower,waves,cross,rocks,tanks,bounce,channel,soccer,lanes,gaps,five,code,order' && tiles.map(t => t.name).join() === 'القافلة,صناديق التمر,مضربان,أزواج,المنقلة,البرج,الموجات,العبور,الصخور,الدبابتان,الكرة القافزة,المجرى,كرة قدم,الطريق,الفجوات,خمسة في صف,الشفرة,ترتيب الأرقام', 'eighteen tiles in order: القافلة، صناديق التمر، مضربان، أزواج، المنقلة، البرج، الموجات، العبور، الصخور، الدبابتان، الكرة القافزة، المجرى، كرة قدم، الطريق، الفجوات، خمسة في صف، الشفرة، ترتيب الأرقام', tiles.map(t => t.id + ':' + t.name));
  ok(tiles.every(t => t.svg && t.h >= 72 && t.blurb > 20 && /لم تُلعب بعد/.test(t.best)), 'every tile has a small picture, a description, is at least 72 px tall and says «لم تُلعب بعد»', tiles);
  ok(tiles.map(t => t.pl).join() === 'false,false' + ',true'.repeat(16) && tiles.map(t => t.dpl).join() === '0,0' + ',1'.repeat(16), 'the pictures of the sixteen newer games are in the plain look, the two oldest ones in the app\'s own look until «شكل اللعب» is on', tiles.map(t => t.pl));
  const lk = await ev(() => { const b = document.getElementById('gmlk'); return b && { role: b.getAttribute('role'), on: b.getAttribute('aria-checked'), lab: document.getElementById(b.getAttribute('aria-labelledby')).textContent, h: b.getBoundingClientRect().height, small: b.closest('.swr').querySelector('small').textContent }; });
  ok(lk && lk.role === 'switch' && lk.on === 'false' && lk.lab === 'شكل اللعب' && /القافلة وصناديق التمر/.test(lk.small), 'the switch «شكل اللعب» is off by default, named, and its note names the two older games', lk);
  ok(await ev(() => D.gm === undefined), 'nothing is saved before the first game (D.gm is absent)');
  const snapBefore = await ev(() => JSON.stringify({ yrs: D.yrs, pay: D.pay, fx: D.fx, wk: D.wk, goals: D.goals, skin: D.skin }));
  // the switch: on gives the older games the plain look, off takes it away, and the saved value is back to what it was
  await page.click('#gmlk'); await page.waitForTimeout(150);
  const lkOn = await ev(() => ({ chk: document.getElementById('gmlk').getAttribute('aria-checked'), gm: JSON.stringify(D.gm), pl: [...document.querySelectorAll('#sg-games .gm-pv')].map(p => p.classList.contains('gmp') + ':' + p.getAttribute('data-pl')) }));
  ok(lkOn.chk === 'true' && lkOn.gm === JSON.stringify({ s: 0, c: 0, snd: 0, lk: 1 }) && lkOn.pl.join() === Array(18).fill('true:1').join(), '«شكل اللعب» on: the switch says so, D.gm = {s:0,c:0,snd:0,lk:1}, all eighteen pictures are plain', lkOn);
  await page.click('#gmlk'); await page.waitForTimeout(150);
  const lkOff = await ev(() => ({ chk: document.getElementById('gmlk').getAttribute('aria-checked'), gm: JSON.stringify(D.gm), pl: [...document.querySelectorAll('#sg-games .gm-pv')].map(p => p.classList.contains('gmp')).join() }));
  ok(lkOff.chk === 'false' && lkOff.gm === JSON.stringify({ s: 0, c: 0, snd: 0 }) && lkOff.pl === 'false,false' + ',true'.repeat(16), 'and off again: D.gm has no lk field, the two older pictures are back in the app\'s own look', lkOff);

  // ---------- 3. «مضربان»: the ready card, the choices and what is kept ----------
  await page.click('.gm-tile[data-gm="duel"]'); await page.waitForSelector('#gmv'); await page.waitForTimeout(350);
  const d0 = await ev(() => {
    const r = document.getElementById('gmv'), cv = r.querySelector('.gmv-cv'), f = r.querySelector('.gmv-fld').getBoundingClientRect(), c = cv.getBoundingClientRect(), h = GAMES.live();
    return {
      cls: r.className, role: r.getAttribute('role'), modal: r.getAttribute('aria-modal'), lab: document.getElementById(r.getAttribute('aria-labelledby')).textContent, st: h.st,
      card: r.querySelector('.gmv-card h3').textContent, how: r.querySelector('.gmv-card p').textContent, active: document.activeElement && document.activeElement.getAttribute('data-gmv-a'),
      groups: [...r.querySelectorAll('.gmp-pk')].map(g => ({ lab: g.querySelector('.gmp-pl').textContent, opts: [...g.querySelectorAll('.gmp-op')].map(o => o.textContent + ':' + o.getAttribute('aria-pressed')), role: g.getAttribute('role') })),
      cw: cv.width, ch: cv.height, cssw: c.width, inside: c.left >= f.left - 1 && c.right <= f.right + 1 && c.top >= f.top - 1 && c.bottom <= f.bottom + 1,
      ctl: [...r.querySelectorAll('.gmv-ctl button')].map(b => b.getAttribute('aria-label')), strip: !!r.querySelector('.gmv-strip .gmd-th'), z: getComputedStyle(r).zIndex, pos: getComputedStyle(r).position
    };
  });
  ok(/\bgmp\b/.test(d0.cls) && d0.role === 'dialog' && d0.modal === 'true' && d0.lab === 'مضربان' && d0.st === 'ready', 'the game is a modal dialog named «مضربان», with the plain-look class, on its ready card', d0);
  ok(d0.card === 'مضربان جاهز' && /7 نقاط/.test(d0.how) && d0.active === 'start' && d0.pos === 'fixed' && +d0.z === 200, 'the card says «مضربان جاهز» and how to play, the focus is on «بدء», the game covers the page', d0);
  ok(JSON.stringify(d0.groups.map(g => [g.lab, g.opts, g.role])) === JSON.stringify([['الخصم', ['الجهاز:true', 'لاعب ثان:false'], 'group'], ['المستوى', ['سهل:false', 'متوسط:true', 'صعب:false'], 'group']]), 'two groups of choices: «الخصم» (الجهاز chosen) and «المستوى» (متوسط chosen)', d0.groups);
  ok(d0.cw % 128 === 0 && d0.ch === d0.cw / 128 * 176 && d0.cw / 128 >= 3 && Math.abs(d0.cssw * 2 - d0.cw) < 1.01 && d0.inside, 'the picture is a whole number of device pixels per game pixel (x' + d0.cw / 128 + ') and sits inside its field', d0);
  ok(JSON.stringify(d0.ctl) === JSON.stringify(['يسار', 'يمين']) && d0.strip, 'two named arrow buttons around a strip with a thumb', d0.ctl);
  ok(JSON.stringify(await hudLabels()) === JSON.stringify(['الجهاز', 'أنت', 'سلسلة الفوز']) && JSON.stringify(await hud()) === JSON.stringify({ b: '0', a: '0', st: '0' }), 'the numbers: الجهاز، أنت، سلسلة الفوز, all 0');
  // choices
  await page.click('.gmp-op[data-gmv-p="level"][data-v="2"]'); await page.waitForTimeout(60);
  ok(await ev(() => document.querySelector('.gmp-op[data-gmv-p="level"][data-v="2"]').getAttribute('aria-pressed')) === 'true' && await ev(() => GAMES.kit.getPref('duell', 1)) === 2 && await dgm() === JSON.stringify({ s: 0, c: 0, snd: 0, b: { duell: 3 } }), 'choosing «صعب»: it is pressed, the choice (2) is kept, stored as 3 so that a choice of 0 can be told from none', await dgm());
  ok(await ev(() => document.activeElement.getAttribute('data-v') + document.activeElement.getAttribute('data-gmv-p')) === '2level', 'the focus stays on the choice that was pressed');
  await page.click('.gmp-op[data-gmv-p="level"][data-v="0"]'); ok(await ev(() => GAMES.kit.getPref('duell', 1)) === 0 && (JSON.parse(await dgm()).b.duell) === 1, 'choosing «سهل»: the choice 0 is kept (stored as 1)');
  await page.click('.gmp-op[data-gmv-p="mode"][data-v="1"]'); await page.waitForTimeout(60);
  const two = await ev(() => ({ groups: document.querySelectorAll('.gmp-pk').length, how: document.querySelector('.gmv-card p').textContent, labels: [...document.querySelectorAll('#gmv .gmv-s i')].map(e => e.textContent), pm: GAMES.kit.getPref('duelm', 0) }));
  ok(two.groups === 1 && /النصف العلوي/.test(two.how) && JSON.stringify(two.labels) === JSON.stringify(['فوق', 'تحت']) && two.pm === 1, '«لاعب ثان»: the level choice goes away, the text and the two numbers change (فوق، تحت), the choice is kept', two);
  await closeGame();
  await ev(() => GAMES.open('duel', { seed: 5 })); await page.waitForTimeout(250);
  ok(await ev(() => [...document.querySelectorAll('.gmp-op')].filter(o => o.getAttribute('aria-pressed') === 'true').map(o => o.textContent).join()) === 'لاعب ثان' && await ev(() => document.querySelectorAll('.gmp-pk').length) === 1, 'opened again, the game remembers «لاعب ثان»');
  await page.click('.gmp-op[data-gmv-p="mode"][data-v="0"]'); await page.waitForTimeout(60);
  ok(await ev(() => [...document.querySelectorAll('.gmp-op')].filter(o => o.getAttribute('aria-pressed') === 'true').map(o => o.textContent).join()) === 'الجهاز,سهل', 'and back to «الجهاز»: the level choice returns with «سهل» (the last one)');
  await page.click('.gmp-op[data-gmv-p="level"][data-v="1"]');

  // ---------- 3b. «مضربان»: moving ----------
  await startGame();
  ok(await st() === 'play' && await ev(() => document.querySelector('.gmv-msg').hidden), 'start: the game plays and the card is gone');
  let s = await duelS();
  ok(s.mode === 'cpu' && s.level === 1 && s.pa === 0 && s.pb === 0 && s.serve > 0, 'medium against the computer, 0 : 0, the ball waits a moment before the serve', s);
  await ev(() => GAMES.advance(1100)); s = await duelS();
  ok(s.serve <= 0 && Math.abs(s.ball.vy) > 50, 'after the wait the ball is served and moves', s);
  await ev(() => { const x = GAMES.live().inst.state(); x.a.x = 51; x.ball.x = 100; x.ball.y = 60; x.ball.vx = 0; x.ball.vy = -60; });   // keep the ball away from the bottom bar while moving it
  const ax0 = (await duelS()).ax;
  await page.keyboard.down('ArrowLeft'); await ev(() => GAMES.advance(200)); await page.keyboard.up('ArrowLeft');
  s = await duelS(); ok(s.ax < ax0 - 25, 'the left arrow key moves your bar left while it is held', { ax0, now: s.ax });
  const ax1 = s.ax; await ev(() => GAMES.advance(200)); ok((await duelS()).ax === ax1, 'and it stops when the key is let go');
  await page.keyboard.down('ArrowRight'); await ev(() => GAMES.advance(300)); await page.keyboard.up('ArrowRight');
  ok((await duelS()).ax > ax1 + 30, 'the right arrow key moves it right');
  const bb = await ev(() => { const r = document.querySelector('.gmv-hl').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const ax2 = (await duelS()).ax;
  await page.mouse.move(bb[0], bb[1]); await page.mouse.down(); await ev(() => GAMES.advance(200)); const ax3 = (await duelS()).ax; await page.mouse.up(); await ev(() => GAMES.advance(200)); const ax4 = (await duelS()).ax;
  ok(ax3 < ax2 - 20 && ax4 === ax3, 'holding the left button moves the bar left, and it stops when the finger is lifted', { ax2, ax3, ax4 });
  const sb = await ev(() => { const r = document.querySelector('.gmv-strip').getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; });
  await page.mouse.move(sb.x + sb.w * 0.8, sb.y); await page.mouse.down(); await ev(() => GAMES.advance(900));
  s = await duelS(); ok(Math.abs(s.ax + 13 - 128 * 0.8) < 3, 'touching the strip at 80% puts the middle of the bar there (' + (s.ax + 13).toFixed(1) + ' of 128)', s.ax);
  const th = await ev(() => parseFloat(document.querySelector('.gmd-th').style.left));
  ok(Math.abs(th - 80) < 3, 'and the thumb on the strip is there too (' + th.toFixed(1) + '%)', th); await page.mouse.up();
  // the field: a drag moves the bar by as much as the finger moved (no jump to the finger)
  const fc = await ev(() => { const r = document.querySelector('.gmv-cv').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await ev(() => { const x = GAMES.live().inst.state(); x.a.x = 51; x.ball.x = 100; x.ball.y = 60; x.ball.vy = -60; });
  await page.mouse.move(fc.x + fc.w * 0.2, fc.y + fc.h * 0.7); await page.mouse.down(); await ev(() => GAMES.advance(300));
  ok(Math.abs((await duelS()).ax - 51) < 0.01, 'touching the field does not move the bar (it is not pulled to the finger)');
  await page.mouse.move(fc.x + fc.w * 0.2 + 40, fc.y + fc.h * 0.7, { steps: 4 }); await ev(() => GAMES.advance(900));
  s = await duelS(); const want = 51 + 40 * 128 / fc.w; ok(Math.abs(s.ax - want) < 3, 'dragging the finger 40 px moves the bar the same distance (' + (s.ax - 51).toFixed(1) + ' of ' + (40 * 128 / fc.w).toFixed(1) + ' game pixels)', { ax: s.ax, want }); await page.mouse.up();
  const ax5 = (await duelS()).ax; await ev(() => GAMES.advance(500)); ok((await duelS()).ax === ax5, 'when the finger is lifted the bar stays where it is');

  // ---------- 3c. «مضربان»: points, the end, streaks and the best ----------
  await forceDuel('win'); await ev(() => GAMES.advance(400));
  s = await duelS(); let c = await card();
  ok(await st() === 'over' && s.over === 'a' && s.pa === 7, 'the seventh point ends the match (7 : ' + s.pb + ')', s);
  ok(c.h === 'فوز' && c.res.map(r => r[0]).join() === 'أنت,الجهاز,سلسلة الفوز' && c.res[0][1] === '7' && c.res[2][1] === '1' && c.rec === 'رقم قياسي جديد' && c.btns.join() === 'إعادة,خروج' && c.active === 'إعادة', 'end card: «فوز», أنت 7، الجهاز ' + (c.res[1] || [])[1] + '، سلسلة الفوز 1, «رقم قياسي جديد», «إعادة» and «خروج», focus on «إعادة»', c);
  ok(/فوز/.test(await ev(() => document.querySelector('.gmv-sr').textContent)), 'a screen reader is told «فوز» (the status line)');
  ok(JSON.stringify(await hud()) === JSON.stringify({ b: String(s.pb), a: '7', st: '1' }), 'the numbers on top agree with the end card', await hud());
  ok(await dgm() === JSON.stringify({ s: 0, c: 0, snd: 0, b: { duell: 2, duelm: 1, duel1: 1 } }) || JSON.parse(await dgm()).b.duel1 === 1, 'the first win is kept: D.gm.b.duel1 = 1 (the longest run of wins in a row at medium)', await dgm());
  await page.click('.gmv-card [data-gmv-a="again"]'); await page.waitForTimeout(60);
  s = await duelS(); ok(await st() === 'play' && s.pa === 0 && s.pb === 0, '«إعادة» starts a fresh match at 0 : 0 on the same screen', s);
  ok((await hud()).st === '1', 'the streak (1) carries over to the next match');
  await forceDuel('win'); await ev(() => GAMES.advance(400)); c = await card();
  ok(c.res[2][1] === '2' && c.rec === 'رقم قياسي جديد' && JSON.parse(await dgm()).b.duel1 === 2, 'a second win in a row: streak 2, a record again, kept as 2', { c, gm: await dgm() });
  await page.click('.gmv-card [data-gmv-a="again"]'); await forceDuel('lose'); await ev(() => GAMES.advance(400)); c = await card(); s = await duelS();
  ok(await st() === 'over' && s.over === 'b' && c.h === 'خسارة' && c.res[2][1] === '0' && c.rec === '' && JSON.parse(await dgm()).b.duel1 === 2, 'a loss: «خسارة», the streak goes back to 0, no record text, the best stays 2', { c, s });
  ok((await hud()).st === '0', 'the streak number on top says 0');
  await page.click('.gmv-card [data-gmv-a="again"]'); await forceDuel('win'); await ev(() => GAMES.advance(400)); c = await card();
  ok(c.res[2][1] === '1' && c.rec === '' && JSON.parse(await dgm()).b.duel1 === 2, 'a win after the loss: streak 1, which is not a record, the best stays 2', c);
  await page.click('.gmv-card [data-gmv-a="exit"]'); await page.waitForTimeout(300);
  ok(await ev(() => !document.getElementById('gmv') && GAMES.live() === null) && await ev(() => document.activeElement.getAttribute('data-gm')) === 'duel', '«خروج» closes the game and the focus goes back to its tile');
  ok(/أطول سلسلة فوز 2 · متوسط/.test(await ev(() => document.querySelector('[data-gmb="duel"]').textContent)), 'the tile now says «أطول سلسلة فوز 2 · متوسط»', await ev(() => document.querySelector('[data-gmb="duel"]').textContent));
  ok(await ev(() => GAMES.summary()) === 'مضربان سلسلة 2', 'the line under «ألعاب» in the settings list says «مضربان سلسلة 2»', await ev(() => GAMES.summary()));
  // a new screen starts a new streak; another level has its own best
  await page.click('.gm-tile[data-gm="duel"]'); await page.waitForSelector('#gmv'); await page.waitForTimeout(250);
  ok((await hud()).st === '0', 'opened again, the streak starts from 0');
  await page.click('.gmp-op[data-gmv-p="level"][data-v="2"]'); await startGame(); await forceDuel('win'); await ev(() => GAMES.advance(400)); c = await card();
  ok(c.rec === 'رقم قياسي جديد' && JSON.parse(await dgm()).b.duel2 === 1 && JSON.parse(await dgm()).b.duel1 === 2, 'a win at «صعب»: its own record (1), the medium best (2) untouched', await dgm());
  await page.click('.gmv-card [data-gmv-a="exit"]'); await page.waitForTimeout(300);
  ok(/أطول سلسلة فوز 1 · صعب/.test(await ev(() => document.querySelector('[data-gmb="duel"]').textContent)), 'the tile shows the hardest level that has a best: «أطول سلسلة فوز 1 · صعب»');
  // a match played without touching anything: the computer wins on its own
  await page.click('.gm-tile[data-gm="duel"]'); await page.waitForSelector('#gmv'); await page.waitForTimeout(250);
  await page.click('.gmp-op[data-gmv-p="level"][data-v="1"]'); await startGame(); await ev(() => GAMES.advance(120000)); s = await duelS(); c = await card();
  ok(await st() === 'over' && s.over === 'b' && s.pb === 7 && s.pa < 7 && c.h === 'خسارة', 'left alone, a match ends with the computer\'s seventh point (' + s.pa + ' : ' + s.pb + ')', s);
  await page.click('.gmv-card [data-gmv-a="exit"]'); await page.waitForTimeout(250);

  // ---------- 3d. «مضربان»: two people on one screen ----------
  await page.click('.gm-tile[data-gm="duel"]'); await page.waitForSelector('#gmv'); await page.waitForTimeout(250);
  await page.click('.gmp-op[data-gmv-p="mode"][data-v="1"]'); await startGame();
  ok(JSON.stringify(await hudLabels()) === JSON.stringify(['فوق', 'تحت']) && (await duelS()).mode === 'two', 'two people: the numbers are فوق and تحت');
  const f2 = await ev(() => { const r = document.querySelector('.gmv-cv').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await ev(() => { const x = GAMES.live().inst.state(); x.serve.t = 0; x.ball.x = 100; x.ball.y = 88; x.ball.vx = 0; x.ball.vy = 0; });
  const b0 = await duelS();
  await pe('pointerdown', 11, f2.x + f2.w * 0.5, f2.y + f2.h * 0.8); await pe('pointerdown', 12, f2.x + f2.w * 0.5, f2.y + f2.h * 0.2);
  await pe('pointermove', 11, f2.x + f2.w * 0.5 + 30, f2.y + f2.h * 0.8); await pe('pointermove', 12, f2.x + f2.w * 0.5 - 30, f2.y + f2.h * 0.2);
  await ev(() => GAMES.advance(900)); s = await duelS();
  { const mv = 30 * 128 / f2.w;
    ok(Math.abs(s.ax - b0.ax - mv) < 2 && Math.abs(b0.bx - s.bx - mv) < 2, 'two fingers at once: the one in the lower half drags the lower bar right, the one in the upper half drags the upper bar left, each by the distance its finger moved (' + mv.toFixed(1) + ' game pixels)', { b0: [b0.ax, b0.bx], now: [s.ax, s.bx], mv }); }
  await pe('pointerup', 11, 0, 0); await pe('pointerup', 12, 0, 0);
  const k0 = await duelS(); await page.keyboard.down('KeyA'); await ev(() => GAMES.advance(200)); await page.keyboard.up('KeyA'); const k1 = await duelS();
  ok(k1.bx < k0.bx - 20 && k1.ax === k0.ax, 'the key A moves the upper bar left and not the lower one');
  await page.keyboard.down('ArrowRight'); await ev(() => GAMES.advance(100)); await page.keyboard.up('ArrowRight'); const k2 = await duelS();
  ok(k2.ax > k1.ax + 8 && k2.bx === k1.bx, 'the arrow key right moves the lower bar and not the upper one');
  await forceDuel('win'); await ev(() => GAMES.advance(400)); c = await card();
  ok(c.h === 'فوز السفلي' && c.res.map(r => r.join(' ')).join('|') === 'فوق ' + (await duelS()).pb + '|تحت 7' && c.rec === '', 'the lower player reaches 7: «فوز السفلي», rows فوق and تحت, no record', c);
  await page.click('.gmv-card [data-gmv-a="again"]'); await forceDuel('lose'); await ev(() => GAMES.advance(400)); c = await card();
  ok(c.h === 'فوز العلوي' && c.res[0][1] === '7', 'the upper player reaches 7: «فوز العلوي»', c);
  { const b = JSON.parse(await dgm()).b; ok(b.duel1 === 2 && b.duel2 === 1 && !('duel0' in b), 'matches between two people keep no best (the streaks are unchanged)', b); }
  await page.click('.gmv-card [data-gmv-a="exit"]'); await page.waitForTimeout(250);

  ok(await ev(() => window.__ac) === 0 && await ev(() => window.__osc) === 0, 'with the tones off no audio object was made in any round so far (the tones switch in the settings is still off)');
  // ---------- 3e. «مضربان»: pause, the back key, the focus, nothing leaks to the page behind ----------
  await ev(() => GAMES.open('duel', { seed: 3, sel: { mode: 0, level: 1 } })); await page.waitForTimeout(250);
  await page.keyboard.press('Space'); ok(await st() === 'play', 'Space on the ready card starts the game');
  await ev(() => { window.__leak = 0; window.__mut = 0;
    document.addEventListener('click', window.__lc = e => { if (e.target.closest && e.target.closest('#gmv')) window.__leak++; });
    document.addEventListener('keydown', window.__lk = () => { if (document.getElementById('gmv')) window.__leak++; });
    window.__mo = new MutationObserver(m => { window.__mut += m.length; }); window.__mo.observe(document.getElementById('app'), { subtree: true, childList: true, attributes: true, characterData: true }); });
  const pageNow = () => ev(() => { const o = Object.assign({}, D); delete o.gm; return JSON.stringify({ D: o, hash: location.hash }); });
  const page0 = await pageNow();
  for (const k of ['.gmv-hl', '.gmv-hr', '.gmv-ib[data-gmv-a="snd"]', '.gmv-ib[data-gmv-a="snd"]']) await page.click(k);
  for (const k of ['ArrowLeft', 'KeyD', 'KeyA', 'ArrowRight']) await page.keyboard.press(k);
  ok(await ev(() => window.__leak) === 0, 'no click or key done inside «مضربان» reaches the page behind it', await ev(() => window.__leak));
  { const page1 = await pageNow(), dd = []; walk(JSON.parse(page0), JSON.parse(page1), '', dd); ok(dd.length === 0, 'and the page\'s data and address are exactly as they were', dd); }
  ok(await ev(() => window.__mut) === 0, 'the page behind is not drawn again while the game is played', await ev(() => window.__mut));
  await ev(() => { document.removeEventListener('click', window.__lc); document.removeEventListener('keydown', window.__lk); window.__mo.disconnect(); });
  await ev(() => GAMES.advance(200));
  const t0 = (await duelS()).time;
  ok(await ev(() => window.spBack()) === true && await st() === 'pause', 'the phone\'s back key while playing pauses the game (and is handled)');
  c = await card(); ok(c.h === 'إيقاف مؤقت' && c.btns.join() === 'استئناف,إعادة,خروج' && c.active === 'استئناف', 'the pause card: «استئناف»، «إعادة»، «خروج», focus on «استئناف»', c);
  await ev(() => GAMES.advance(2000)); ok((await duelS()).time === t0 + 0 || Math.abs((await duelS()).time - t0) < 1e-9, 'while paused nothing moves');
  await page.click('.gmv-card [data-gmv-a="resume"]'); ok(await st() === 'play', '«استئناف» continues');
  await page.keyboard.press('KeyP'); ok(await st() === 'pause', 'the key P pauses'); await page.keyboard.press('KeyP'); ok(await st() === 'play', 'P again resumes');
  await page.keyboard.press('Escape'); ok(await st() === 'pause', 'Escape pauses'); await page.keyboard.press('Escape'); ok(await st() === 'play', 'Escape again resumes');
  await page.click('.gmv-ib[data-gmv-a="pause"]'); ok(await st() === 'pause', 'the pause button on top pauses');
  await page.click('.gmv-card [data-gmv-a="again"]'); ok(await st() === 'play' && (await duelS()).pa === 0 && (await duelS()).time < 0.2, '«إعادة» on the pause card starts a new match');
  await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  ok(await st() === 'pause', 'when the page goes out of sight the game pauses by itself');
  await ev(() => { delete document.hidden; delete document.visibilityState; });
  await page.click('.gmv-card [data-gmv-a="resume"]'); await ev(() => window.dispatchEvent(new Event('blur'))); ok(await st() === 'pause', 'when the window loses the focus it pauses by itself');
  const lkHad = await ev(() => { const l = document.getElementById('lk'); const was = l ? l.style.display : null; if (l) l.style.display = 'flex'; return was; });
  const lkBack = await ev(() => window.spBack());
  ok(lkHad !== null && await ev(() => !!document.getElementById('gmv')) && lkBack === false, 'with the lock screen showing, the back key is left to the lock screen and the game stays');
  await ev(w => { const l = document.getElementById('lk'); if (l) l.style.display = w; }, lkHad);
  let out = 0; for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); if (!await ev(() => document.getElementById('gmv').contains(document.activeElement))) out++; }
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+Tab'); if (!await ev(() => document.getElementById('gmv').contains(document.activeElement))) out++; }
  ok(out === 0, 'Tab and Shift+Tab keep the focus inside the open game', out);
  ok(await ev(() => window.spBack()) === true && await ev(() => !document.getElementById('gmv')), 'the back key on the pause card leaves the game');
  const oscAfter3e = await ev(() => window.__osc);   // the sound button was pressed on and off above, which plays a short tone once
  ok(await ev(() => { GAMES.open('duel', { seed: 1 }); GAMES.open('pairs', { seed: 1 }); return document.querySelectorAll('#gmv').length === 1 && GAMES.live().id === 'pairs'; }), 'opening one game while another is open leaves exactly one screen, the new one');
  await closeGame();

  // ---------- 4. «أزواج» ----------
  await ev(() => go('g-games')); await page.waitForTimeout(300);
  await page.click('.gm-tile[data-gm="pairs"]'); await page.waitForSelector('#gmv'); await page.waitForTimeout(350);
  const p0 = await ev(() => {
    const r = document.getElementById('gmv'), t = [...r.querySelectorAll('.gpr-t')], g = r.querySelector('.gpr-grid').getBoundingClientRect(), f = r.querySelector('.gmv-fld').getBoundingClientRect(), q = t[0].getBoundingClientRect();
    return {
      cls: r.className, lab: document.getElementById(r.getAttribute('aria-labelledby')).textContent, card: r.querySelector('.gmv-card h3').textContent, how: r.querySelector('.gmv-card p').textContent, active: document.activeElement.getAttribute('data-gmv-a'),
      groups: [...r.querySelectorAll('.gmp-pk')].map(g => [g.querySelector('.gmp-pl').textContent, [...g.querySelectorAll('.gmp-op')].map(o => o.textContent + ':' + o.getAttribute('aria-pressed'))]),
      n: t.length, tag: t.map(b => b.tagName).join(''), label0: t[0].getAttribute('aria-label'), tab: t.every(b => b.tabIndex === 0), size: q.width, inside: g.left >= f.left - 1 && g.right <= f.right + 1 && g.top >= f.top - 1 && g.bottom <= f.bottom + 1,
      ctlHidden: r.querySelector('.gmv-ctl').hidden && getComputedStyle(r.querySelector('.gmv-ctl')).display === 'none'
    };
  });
  ok(/\bgmp\b/.test(p0.cls) && p0.lab === 'أزواج' && p0.card === 'أزواج جاهزة' && /أقل عدد من الحركات/.test(p0.how) && p0.active === 'start', 'the game is named «أزواج», on its ready card, focus on «بدء»', p0);
  ok(JSON.stringify(p0.groups) === JSON.stringify([['الحجم', ['صغيرة:false', 'متوسطة:true', 'كبيرة:false']]]) && p0.n === 16 && p0.tag === 'BUTTON'.repeat(16) && p0.label0 === 'بطاقة 1 من 16، مغطاة', 'one choice «الحجم» (متوسطة), sixteen cards that are real buttons, each with a name', p0);
  ok(p0.size >= 60 && p0.inside && p0.ctlHidden, 'the cards are ' + p0.size.toFixed(0) + ' px wide and the grid sits inside the field (there are no keys under it)', p0);
  ok(JSON.stringify(await hudLabels()) === JSON.stringify(['حركات', 'أزواج', 'أفضل']) && JSON.stringify(await hud()) === JSON.stringify({ mv: '0', fd: '0/8', bs: '-' }), 'the numbers: حركات 0، أزواج 0/8، أفضل -', await hud());
  await page.click('.gmp-op[data-gmv-p="size"][data-v="0"]'); await page.waitForTimeout(80);
  ok(await ev(() => document.querySelectorAll('.gpr-t').length) === 12 && (await hud()).fd === '0/6' && await ev(() => GAMES.kit.getPref('pairsz', 1)) === 0, '«صغيرة»: 12 cards, 6 pairs, the choice is kept');
  await page.click('.gmp-op[data-gmv-p="size"][data-v="2"]'); await page.waitForTimeout(80);
  ok(await ev(() => document.querySelectorAll('.gpr-t').length) === 24 && (await hud()).fd === '0/12' && await ev(() => GAMES.kit.getPref('pairsz', 1)) === 2, '«كبيرة»: 24 cards, 12 pairs');
  await page.click('.gmp-op[data-gmv-p="size"][data-v="1"]'); await page.waitForTimeout(80);
  await startGame();
  let ps = await pairsS();
  ok(ps.n === 8 && ps.cards.length === 16 && ps.cards.every(c => c[1] === 0 && c[2] === 0), 'start: eight pairs, all sixteen cards face down');
  const live0 = ps.cards.map((c, i) => [c[0], i]); const pi = live0[0], pj = live0.find(x => x[0] === pi[0] && x[1] !== pi[1]), pm = live0.find(x => x[0] !== pi[0]);
  await page.click('.gpr-t[data-i="' + pi[1] + '"]'); await page.waitForTimeout(350);
  let tl = await ev(i => { const b = document.querySelector('.gpr-t[data-i="' + i + '"]'); return { up: b.getAttribute('data-up'), lab: b.getAttribute('aria-label'), sym: !!b.querySelector('.gpr-fr svg'), sr: document.querySelector('.gmv-sr').textContent }; }, pi[1]);
  ok(tl.up === '1' && tl.lab === NAMES[pi[0]] && tl.sym && tl.sr === NAMES[pi[0]], 'a tap turns a card: it shows its picture, its name is «' + NAMES[pi[0]] + '», and the screen reader hears it', tl);
  ok((await hud()).mv === '0', 'one card is not a move yet');
  await page.click('.gpr-t[data-i="' + pi[1] + '"]'); ps = await pairsS();
  ok(ps.moves === 0 && ps.cards[pi[1]][1] === 1, 'tapping the same card again does nothing');
  await page.click('.gpr-t[data-i="' + pm[1] + '"]'); await page.waitForTimeout(300);
  ps = await pairsS(); ok(ps.moves === 1 && ps.miss && (await hud()).mv === '1' && await ev(() => document.querySelector('.gmv-sr').textContent) === 'لا تطابق', 'a second card that does not match: one move, both stay up for a look, «لا تطابق» is announced', ps);
  await ev(() => GAMES.advance(500)); ok((await pairsS()).cards[pi[1]][1] === 1, 'half a second later they are still up');
  await ev(() => GAMES.advance(500)); ps = await pairsS();
  ok(ps.cards[pi[1]][1] === 0 && ps.cards[pm[1]][1] === 0 && !ps.miss && await ev(i => document.querySelector('.gpr-t[data-i="' + i + '"]').getAttribute('aria-label'), pi[1]) === 'بطاقة ' + (pi[1] + 1) + ' من 16، مغطاة', 'after about a second they turn back by themselves and are «مغطاة» again');
  // a tap during the look turns the wrong pair back at once and turns the new card
  await page.click('.gpr-t[data-i="' + pi[1] + '"]'); await page.click('.gpr-t[data-i="' + pm[1] + '"]'); const third = live0.find(x => x[1] !== pi[1] && x[1] !== pm[1] && x[1] !== pj[1]);
  await page.click('.gpr-t[data-i="' + third[1] + '"]'); ps = await pairsS();
  ok(ps.cards[pi[1]][1] === 0 && ps.cards[pm[1]][1] === 0 && ps.cards[third[1]][1] === 1 && ps.moves === 2, 'a tap during the look: the wrong pair turns back at once and the new card turns', ps);
  await page.click('.gpr-t[data-i="' + third[1] + '"]');   // put it back to a clean state: the same card again does nothing, so turn the pair by the clock
  // pause holds the look
  const m1 = live0.find(x => x[1] !== third[1]); const m2 = live0.find(x => x[0] !== m1[0] && x[0] !== third[0] && x[1] !== third[1]);
  ps = await pairsS(); const up0 = ps.cards.map((c, i) => [c, i]).filter(([c]) => c[1] && !c[2]).map(([, i]) => i);
  await page.click('.gpr-t[data-i="' + (up0[0] === third[1] ? m1[1] : third[1]) + '"]').catch(() => { });
  ps = await pairsS();
  await ev(() => GAMES.pause()); await ev(() => GAMES.advance(3000)); const heldUp = (await pairsS()).cards.filter(c => c[1] && !c[2]).length;
  ok(heldUp === ps.cards.filter(c => c[1] && !c[2]).length, 'while the game is paused a wrong pair stays turned (the look is part of the game\'s clock)');
  await ev(() => GAMES.resume());
  await ev(() => GAMES.advance(1200)); ok((await pairsS()).cards.filter(c => c[1] && !c[2]).length === 0, 'and after «استئناف» it turns back');
  // a match
  ps = await pairsS(); const mv0 = ps.moves, f0 = ps.found;
  const a = ps.cards.map((c, i) => [c[0], i]).find(x => !ps.cards[x[1]][2]); const b = ps.cards.map((c, i) => [c[0], i]).find(x => x[0] === a[0] && x[1] !== a[1]);
  await page.click('.gpr-t[data-i="' + a[1] + '"]'); await page.click('.gpr-t[data-i="' + b[1] + '"]'); await page.waitForTimeout(450);
  ps = await pairsS();
  const dn = await ev(([i, j]) => [i, j].map(n => { const e = document.querySelector('.gpr-t[data-i="' + n + '"]'); return { done: e.getAttribute('data-done'), dis: e.getAttribute('aria-disabled'), tab: e.tabIndex, lab: e.getAttribute('aria-label'), border: getComputedStyle(e.querySelector('.gpr-fr')).borderTopColor }; }), [a[1], b[1]]);
  ok(ps.moves === mv0 + 1 && ps.found === f0 + 1 && dn.every(x => x.done === '1' && x.dis === 'true' && x.tab === -1 && x.lab === NAMES[a[0]] + '، متطابقة' && x.border === 'rgb(123, 224, 161)'), 'a match: the pair stays up with a green outline, is named «متطابقة», is out of the Tab order and disabled for the reader', dn);
  ok((await hud()).fd === (ps.found + '/8') && /تطابق/.test(await ev(() => document.querySelector('.gmv-sr').textContent)), 'the number «أزواج» follows (' + ps.found + '/8) and «تطابق» is announced');
  await page.click('.gpr-t[data-i="' + a[1] + '"]', { force: true }); ok((await pairsS()).moves === ps.moves, 'tapping a matched card does nothing');
  // the keyboard
  await page.keyboard.press('Tab'); await ev(() => document.activeElement.blur()); await ev(() => document.getElementById('gmv').focus());
  const seq = []; for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowUp']) { await page.keyboard.press(k); seq.push(await ev(() => document.activeElement.getAttribute('data-i'))); }
  ok(seq.join() === '0,1,5,4,0,0', 'arrow keys move between cards: first press lands on card 1, then right, down (a row), left, up, and stop at the edge', seq);
  // finish the round: the end card, the best, records
  await pairsSolve(0); await ev(() => GAMES.advance(900)); ps = await pairsS(); c = await card();
  ok(await st() === 'over' && ps.over && c.h === 'اكتملت الأزواج' && c.res.map(r => r[0]).join() === 'حركات,أفضل' && c.res[0][1] === String(ps.moves) && c.btns.join() === 'إعادة,خروج' && c.active === 'إعادة', 'every pair found: the end card «اكتملت الأزواج» with حركات ' + ps.moves + ' and أفضل, «إعادة» focused', { c, ps });
  ok(c.rec === 'رقم قياسي جديد' && JSON.parse(await dgm()).b.pairs1 === ps.moves && c.res[1][1] === String(ps.moves) && (await hud()).bs === String(ps.moves), 'the first finished round is a record: kept as D.gm.b.pairs1 = ' + ps.moves + ', shown as أفضل', { gm: await dgm(), c });
  const first = ps.moves;
  await page.click('.gmv-card [data-gmv-a="again"]'); await page.waitForTimeout(80); await pairsSolve(0); await ev(() => GAMES.advance(900)); ps = await pairsS(); c = await card();
  ok(ps.moves === 8 && (first === 8 ? c.rec === '' : c.rec === 'رقم قياسي جديد') && JSON.parse(await dgm()).b.pairs1 === 8, 'a perfect round takes 8 moves; the best is 8' + (first === 8 ? ' (not better than before: no record text)' : ' (better than ' + first + ': a record)'), { first, c, gm: await dgm() });
  await page.click('.gmv-card [data-gmv-a="again"]'); await page.waitForTimeout(80); await pairsSolve(2); await ev(() => GAMES.advance(900)); ps = await pairsS(); c = await card();
  ok(ps.moves === 10 && c.rec === '' && JSON.parse(await dgm()).b.pairs1 === 8 && c.res[1][1] === '8', 'two wrong pairs first: 10 moves, no record, the best stays 8', { moves: ps.moves, c });
  await page.click('.gmv-card [data-gmv-a="again"]'); await page.waitForTimeout(80); await pairsSolve(0); await ev(() => GAMES.advance(900)); c = await card();
  ok(c.rec === '' && JSON.parse(await dgm()).b.pairs1 === 8, 'the same 8 again is not a new record');
  await page.click('.gmv-card [data-gmv-a="exit"]'); await page.waitForTimeout(300);
  ok(/أقل حركات 8 · متوسطة/.test(await ev(() => document.querySelector('[data-gmb="pairs"]').textContent)) && await ev(() => document.activeElement.getAttribute('data-gm')) === 'pairs', 'the tile says «أقل حركات 8 · متوسطة» and holds the focus');
  ok(await ev(() => GAMES.summary()) === 'مضربان سلسلة 1 · أزواج 8 حركات', 'the settings line lists both, the duel by its hardest level that has a best: «مضربان سلسلة 1 · أزواج 8 حركات»', await ev(() => GAMES.summary()));
  // the small size has its own best
  await page.click('.gm-tile[data-gm="pairs"]'); await page.waitForSelector('#gmv'); await page.waitForTimeout(250);
  await page.click('.gmp-op[data-gmv-p="size"][data-v="0"]'); await startGame(); await pairsSolve(0); await ev(() => GAMES.advance(900)); c = await card();
  ok(c.rec === 'رقم قياسي جديد' && JSON.parse(await dgm()).b.pairs0 === 6 && JSON.parse(await dgm()).b.pairs1 === 8, 'the small size (6 pairs) has its own best: 6 moves; the medium best is untouched', await dgm());
  await page.click('.gmv-card [data-gmv-a="exit"]'); await page.waitForTimeout(250);
  ok(/أقل حركات 8 · متوسطة/.test(await ev(() => document.querySelector('[data-gmb="pairs"]').textContent)), 'the tile shows the largest size that has a best (متوسطة), with its 8');

  // ---------- 5. the budget is untouched ----------
  { const late = JSON.parse(await ev(() => JSON.stringify({ yrs: D.yrs, pay: D.pay, fx: D.fx, wk: D.wk, goals: D.goals, skin: D.skin })));
    const b0 = JSON.parse(snapBefore), d0 = Object.keys(late).filter(k => JSON.stringify(late[k]) !== JSON.stringify(b0[k]));
    ok(d0.length === 0, 'after all those rounds the budget values in this page are exactly what they were before the first one', d0.reduce((o, k) => { walk(b0[k], late[k], k, o); return o; }, [])); }
  ok(await ev(() => window.__osc) === oscAfter3e, 'with the tones off again, no tone was played in any of the pairs rounds', { was: oscAfter3e, now: await ev(() => window.__osc) });

  // ---------- 6. the tones in the new games ----------
  await ev(() => go('g-games')); await page.waitForTimeout(300); await page.click('#gmsnd'); await page.waitForTimeout(120);
  const o0 = await ev(() => window.__osc);
  await page.click('.gm-tile[data-gm="duel"]'); await page.waitForSelector('#gmv'); await startGame();
  await forceDuel('win'); await ev(() => GAMES.advance(400));
  ok(await ev(() => window.__osc) - o0 >= 2, 'with the tones on, a point and the win play tones', { o0, now: await ev(() => window.__osc) });
  const o1 = await ev(() => window.__osc);
  await page.click('.gmv-card [data-gmv-a="again"]'); await page.click('.gmv-ib[data-gmv-a="snd"]'); await page.waitForTimeout(80);
  ok(await ev(() => D.gm.snd) === 0 && await ev(() => document.querySelector('.gmv-ib[data-gmv-a="snd"]').getAttribute('aria-pressed')) === 'false', 'the sound button in the game switches the tones off and saves it');
  const o2 = await ev(() => window.__osc); await forceDuel('win'); await ev(() => GAMES.advance(400)); ok(await ev(() => window.__osc) === o2, 'with the tones off again, nothing plays');
  await closeGame();

  // ---------- 7. damaged saved values ----------
  const badB = [
    [{ s: 3, b: { duel1: '5', duel2: 2.9, Bad: 3, 'a b': 1, pairs0: -4, pairs1: 1e12, pairsz: 'x', k: null, abcdefghijklmnopq: 4 }, lk: '1' }, { duel1: 5, duel2: 2, pairs1: 999999 }, 0],
    [{ b: [1, 2, 3], lk: 1 }, {}, 1], [{ b: 'text', lk: true }, {}, 0], [{ b: null }, {}, 0], [{ b: 7 }, {}, 0], [{ b: { __proto__: { evil: 1 }, ok1: 2 } }, { ok1: 2 }, 0], [{ lk: 2 }, {}, 0], [{ lk: 1, b: { duel1: 4 } }, { duel1: 4 }, 1]
  ];
  for (const [v, want, wl] of badB) {
    const got = await ev(v => { D.gm = JSON.parse(JSON.stringify(v)); if (v.b && Object.prototype.hasOwnProperty.call(v.b, '__proto__')) { D.gm = v; } const b = GAMES.best(); go('g-games'); const html = document.getElementById('sg-games').innerHTML; return { b: b.b, lk: b.lk, hasTag: /<img|undefined|NaN|null/i.test(html) }; }, v);
    ok(JSON.stringify(got.b) === JSON.stringify(want) && got.lk === wl && !got.hasTag, 'damaged D.gm.b / lk ' + JSON.stringify(v).slice(0, 90) + ' reads as b=' + JSON.stringify(want) + ' lk=' + wl, got);
  }
  { const many = {}; for (let i = 0; i < 100; i++) many['k' + i] = i + 1; const n = await ev(m => { D.gm = { b: m }; return Object.keys(GAMES.best().b).length; }, many); ok(n === 96, 'a saved b with 100 keys is read as 96 keys at most', n); }
  { // a damaged last choice falls back to the default, and the texts on the tiles follow the values
    await ev(() => { D.gm = { b: { duelm: 99, duell: 50, pairsz: 7, duel0: 2, duel1: 3, pairs0: 9, pairs2: 30 } }; go('g-games'); });
    const tx = await ev(() => [...document.querySelectorAll('[data-gmb]')].map(e => e.textContent));
    ok(/أطول سلسلة فوز 3 · متوسط/.test(tx[2]) && /أقل حركات 30 · كبيرة/.test(tx[3]), 'tile texts follow the saved values: the highest level or size that has a best wins', tx);
    await ev(() => GAMES.open('duel', { seed: 1 })); await page.waitForTimeout(150);
    ok(await ev(() => [...document.querySelectorAll('.gmp-op[aria-pressed="true"]')].map(o => o.textContent).join()) === 'الجهاز,متوسط', 'a damaged last choice (99, 50) opens on the defaults «الجهاز» and «متوسط»');
    await ev(() => { GAMES.close(); GAMES.open('pairs', { seed: 1 }); }); await page.waitForTimeout(150);
    ok(await ev(() => [...document.querySelectorAll('.gmp-op[aria-pressed="true"]')].map(o => o.textContent).join()) === 'متوسطة' && await ev(() => document.querySelectorAll('.gpr-t').length) === 16, 'and a damaged size (7) opens on «متوسطة»');
    await closeGame();
  }
  ok(await ev(() => { D.gm = { s: '<img src=x onerror=alert(1)>', b: { duel1: '<b>' } }; go('g-games'); return !/<img|<b>/i.test(document.getElementById('sg-games').innerHTML.replace(/<b>[^<]*<\/b>|<\/b>|<b data/g, '')) && GAMES.summary() === 'ألعاب صغيرة بدون إنترنت'; }), 'text that looks like a tag in the saved values never reaches the screen; with no real best the settings line says «ألعاب صغيرة بدون إنترنت»');
  ok(await ev(() => { D.gm = { b: { duel1: 3 } }; return GAMES.summary(); }) === 'مضربان سلسلة 3' && await ev(() => { D.gm = { b: { pairs1: 14 } }; return GAMES.summary(); }) === 'أزواج 14 حركة' && await ev(() => { D.gm = { b: { pairs0: 6 } }; return GAMES.summary(); }) === 'أزواج 6 حركات', 'the settings line reads «مضربان سلسلة 3», «أزواج 14 حركة», «أزواج 6 حركات»');
  // saved scores of the older games and the new fields live side by side and survive a reload
  await ev(() => { D.gm = { s: 4, c: 9, snd: 0, b: { duel1: 2, pairs1: 8, duelm: 2, pairsz: 3 }, lk: 1 }; save(); });
  const dbS = await ev(() => sessionStorage.getItem('__fakedb'));
  const B = await mk({ db: dbS }); await B.boot();
  const re = await B.ev(() => ({ gm: JSON.stringify(D.gm), best: GAMES.best(), sum: GAMES.summary() }));
  ok(re.best.s === 4 && re.best.c === 9 && re.best.b.duel1 === 2 && re.best.b.pairs1 === 8 && re.best.lk === 1 && re.sum === 'القافلة 4 · صناديق التمر 9', 'after opening the page again the older bests, the new bests, the last choices and the switch are all still there', re);
  await B.ev(() => go('g-games')); await B.page.waitForTimeout(300);
  const tx2 = await B.ev(() => ({ t: [...document.querySelectorAll('[data-gmb]')].map(e => e.textContent), pl: [...document.querySelectorAll('.gm-pv')].map(p => p.classList.contains('gmp')).join(), sw: document.getElementById('gmlk').getAttribute('aria-checked') }));
  ok(/أعلى نتيجة 4/.test(tx2.t[0]) && /أقل حركات 8 · متوسطة/.test(tx2.t[3]) && /أطول سلسلة فوز 2 · متوسط/.test(tx2.t[2]) && tx2.pl === Array(18).fill('true').join() && tx2.sw === 'true', 'the tiles say so, all eighteen pictures are plain and the switch is on after a reload', tx2);
  ok(B.errs.length === 0, 'no errors or requests while reopening the page', B.errs.slice(0, 3));
  await B.ctx.close();

  // ---------- 8. the switch «شكل اللعب» on the two older games ----------
  await ev(() => { D.gm = { s: 0, c: 0, snd: 0 }; });
  for (const g of ['snake', 'crates']) {
    await ev(g => { GAMES.kit.put({ lk: 1 }); GAMES.open(g, { seed: 3 }); }, g); await page.waitForTimeout(300);
    const L = await ev(() => { const r = document.getElementById('gmv'), cs = getComputedStyle(r), v = GAMES.live(); return { cls: r.className, bg: cs.backgroundColor, btn: [...r.querySelectorAll('.gmv-card button')].map(b => b.className), cvbg: getComputedStyle(r.querySelector('.gmv-cv')).backgroundColor, pl: v.pl, h3: getComputedStyle(r.querySelector('.gmv-card h3')).fontFamily.slice(0, 8) }; });
    ok(/\bgmp\b/.test(L.cls) && L.bg === 'rgb(17, 20, 26)' && L.btn.join() === 'gmp-bt,gmp-bt gmp-g' && L.cvbg === 'rgb(24, 28, 36)' && L.pl === true && L.h3 === 'Handjet,', g + ' with «شكل اللعب» on: the plain class, the plain frame and field colours, the plain buttons, Handjet titles', L);
    await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(60); await ev(() => GAMES.advance(900));
    const play = await ev(() => { const v = GAMES.live(); return { st: v.st, score: v.g.score, ok: v.cv.width > 0 }; });
    ok(play.st === 'play' && play.ok, g + ' in the plain look still plays');
    if (g === 'snake') { await ev(() => { const gg = GAMES.live().g, h = gg.snake[0]; gg.food = { x: h.x + 1, y: h.y }; GAMES.advance(160); }); ok((await ev(() => GAMES.live().g.score)) === 1 && /\d/.test((await hud()).score), 'and eating a date still scores (the plain colours change nothing of the rules)'); }
    await page.keyboard.press('Escape'); c = await card(); ok(c.h === 'إيقاف مؤقت' && c.btns.join() === 'استئناف,إعادة,خروج', g + ': the pause card in the plain look has the same three buttons', c);
    await closeGame();
    await ev(() => { GAMES.kit.put({ lk: 0 }); GAMES.open('snake', { seed: 3 }); }); await page.waitForTimeout(250);
    ok(await ev(() => !/\bgmp\b/.test(document.getElementById('gmv').className) && getComputedStyle(document.getElementById('gmv')).backgroundColor !== 'rgb(17, 20, 26)'), g === 'snake' ? 'with the switch off the older game is back in the app\'s own look' : 'and back off again for the older game');
    await closeGame();
  }

  // ---------- 9. the plain look is the same in every look of the app ----------
  const SNAP = () => {
    const q = (s, p) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e), o = {}; for (const k of p) o[k] = c[k]; return o; };
    const box = ['backgroundColor', 'backgroundImage', 'borderTopWidth', 'borderTopColor', 'borderTopLeftRadius', 'boxShadow', 'backdropFilter', 'color', 'outlineStyle'];
    const text = ['fontFamily', 'fontVariationSettings', 'fontSize', 'fontWeight', 'letterSpacing', 'textShadow', 'color'];
    const out = {};
    const L = [['root', '#gmv', ['backgroundColor', 'backgroundImage', 'color', 'fontFamily', 'fontVariationSettings', 'letterSpacing']], ['ib', '.gmv-ib', box], ['k', '.gmv-k', box], ['s', '.gmv-s', box], ['si', '.gmv-s i', text], ['sb', '.gmv-s b', text], ['t', '.gmv-t', text],
      ['strip', '.gmv-strip', box], ['th', '.gmd-th', ['backgroundColor', 'borderTopLeftRadius']], ['cv', '.gmv-cv', ['backgroundColor', 'boxShadow', 'borderTopLeftRadius']], ['msg', '.gmv-msg', ['backgroundColor']],
      ['card', '.gmv-card', box], ['h3', '.gmv-card h3', text], ['p', '.gmv-card p', text], ['bt', '.gmp-bt', box.concat(['fontFamily', 'fontSize'])], ['btg', '.gmp-bt.gmp-g', box], ['pl', '.gmp-pl', text],
      ['op', '.gmp-op', box.concat(['fontFamily'])], ['opx', '.gmp-op[aria-pressed="true"]', box], ['res', '.gmv-res span', ['backgroundColor']], ['resb', '.gmv-res b', text], ['rec', '.gmv-rec', text],
      ['grid', '.gpr-grid', box], ['tile', '.gpr-bk', box], ['face', '.gpr-fr', box]];
    for (const [k, s, p] of L) out[k] = q(s, p);
    return out;
  };
  const LOOKS = ['classic', 'drawn', 'glass', 'console', 'arcade'];
  const snaps = {};
  for (const skin of LOOKS) for (const theme of ['light', 'dark']) {
    await ev(([s, t]) => { const r = document.documentElement; D.skin = s; SKIN.apply(); r.setAttribute('data-theme', t); D.gm = { s: 0, c: 0, snd: 0 }; }, [skin, theme]); await page.waitForTimeout(250);
    const o = {};
    await ev(() => GAMES.open('duel', { seed: 3, sel: { mode: 0, level: 1 } })); await page.waitForTimeout(250); o.duelReady = await ev(SNAP);
    await ev(() => GAMES.start()); await ev(() => GAMES.advance(300)); o.duelPlay = await ev(SNAP);
    await ev(() => { const s = GAMES.live().inst.state(); s.serve.t = 0; s.pa = 6; s.ball.x = 5; s.ball.y = 3; s.ball.vx = 0; s.ball.vy = -100; GAMES.advance(300); }); o.duelOver = await ev(SNAP);
    await ev(() => GAMES.open('pairs', { seed: 3 })); await page.waitForTimeout(250); o.pairsReady = await ev(SNAP);
    await ev(() => GAMES.start());
    await ev(() => { const s = GAMES.live().inst.state(); const a = s.cards.findIndex(() => true), b = s.cards.findIndex((c, i) => i !== a && c.k === s.cards[a].k), d = s.cards.findIndex(c => c.k !== s.cards[a].k); [a, b, d].forEach(i => document.querySelector('.gpr-t[data-i="' + i + '"]').click()); });
    await page.waitForTimeout(450); o.pairsPlay = await ev(SNAP);
    await ev(() => GAMES.pause()); o.pairsPause = await ev(SNAP);
    await ev(() => { GAMES.close(); GAMES.kit.put({ lk: 1 }); GAMES.open('snake', { seed: 3 }); }); await page.waitForTimeout(250); o.snakeReady = await ev(SNAP);
    await ev(() => GAMES.start()); o.snakePlay = await ev(SNAP);
    await ev(() => { GAMES.close(); GAMES.open('crates', { seed: 3 }); }); await page.waitForTimeout(250); o.cratesReady = await ev(SNAP);
    await ev(() => { GAMES.close(); GAMES.kit.put({ lk: 0 }); });
    snaps[skin + '/' + theme] = o;
  }
  { const base = snaps['classic/light'], bad = [];
    for (const k of Object.keys(snaps)) for (const st of Object.keys(base)) { const d = []; walk(base[st], snaps[k][st], k + ' ' + st, d); if (d.length) bad.push(d[0]); }
    ok(bad.length === 0, 'the plain screens («مضربان»، «أزواج» and the two older games with «شكل اللعب» on) have identical computed styles in all five looks, day and night (' + Object.keys(snaps).length + ' combinations, ' + Object.keys(base).length + ' states)', bad.slice(0, 4));
    const seen = Object.values(base).reduce((n, st) => n + Object.values(st).filter(Boolean).length, 0);
    ok(seen > 100, 'and the comparison looked at many elements (' + seen + ' measured)', seen);
    ok(base.duelReady.root.backgroundColor === 'rgb(17, 20, 26)' && base.duelReady.s.backgroundColor === 'rgb(30, 35, 45)' && base.duelReady.s.boxShadow === 'none' && base.duelReady.s.backdropFilter === 'none' && base.duelReady.s.backgroundImage === 'none' && base.duelReady.t.fontFamily.startsWith('Handjet'), 'the values are the plain ones: frame #11141A, plates #1E232D with no shadow, no blur, no pattern, Handjet titles', base.duelReady.s);
    ok(base.pairsPlay.face.borderTopColor === 'rgb(232, 234, 240)' || base.pairsPlay.face.borderTopColor === 'rgb(123, 224, 161)', 'the cards\' faces are outlined (white for a turned card, green for a match)', base.pairsPlay.face);
  }
  // the older games do change with the look when «شكل اللعب» is off (so the comparison above can tell a look from no look)
  { const rd = [];
    for (const skin of ['drawn', 'arcade']) { await ev(s => { D.skin = s; SKIN.apply(); GAMES.kit.put({ lk: 0 }); GAMES.open('snake', { seed: 3 }); }, skin); await page.waitForTimeout(250); rd.push(await ev(() => { const c = getComputedStyle(document.querySelector('.gmv-s')); return c.borderTopWidth + '|' + c.backgroundImage.slice(0, 12) + '|' + c.boxShadow.slice(0, 20); })); await closeGame(); }
    ok(rd[0] !== rd[1], 'sanity check: with the switch off the older game\'s plates do differ between «مرسوم» and «أركيد»', rd); }
  await ev(() => { D.skin = 'classic'; SKIN.apply(); document.documentElement.removeAttribute('data-theme'); });

  // ---------- 10. layout on several screens ----------
  const SIZES = [[360, 640], [390, 844], [430, 932], [320, 568], [844, 390], [667, 375]];
  const lay = await ev(() => 0);
  for (const [vw, vh] of SIZES) {
    for (const g of ['duel', 'pairs']) {
      for (const sz of (g === 'pairs' ? [0, 1, 2] : [0])) {
        await page.setViewportSize({ width: vw, height: vh }); await page.waitForTimeout(120);
        await ev(([g, sz]) => { GAMES.open(g, { seed: 4, sel: g === 'pairs' ? { size: sz } : { mode: 0, level: 1 } }); }, [g, sz]); await page.waitForTimeout(450);
        const Lr = await ev(() => {
          const r = document.getElementById('gmv'), vw = innerWidth, vh = innerHeight, bad = [], f = r.querySelector('.gmv-fld').getBoundingClientRect(), small = [];
          for (const b of r.querySelectorAll('button')) { const q = b.getBoundingClientRect(); if (!q.width) continue; if (q.left < -0.5 || q.right > vw + 0.5 || q.top < -0.5 || q.bottom > vh + 0.5) bad.push('outside:' + (b.getAttribute('aria-label') || b.textContent.trim()));
            if (!b.classList.contains('gpr-t') && (q.width < 43.5 || q.height < 43.5)) small.push((b.getAttribute('aria-label') || b.textContent.trim()) + ' ' + Math.round(q.width) + 'x' + Math.round(q.height)); }
          const el = r.querySelector('.gmv-cv') || r.querySelector('.gpr-grid'), q = el.getBoundingClientRect(), cardR = r.querySelector('.gmv-card').getBoundingClientRect();
          const t = r.querySelector('.gpr-t'), ts = t ? t.getBoundingClientRect().width : 0;
          const mr = r.querySelector('.gmv-msg').getBoundingClientRect(), cd = r.querySelector('.gmv-card');
          return { sw: r.scrollWidth <= r.clientWidth + 1, sh: r.scrollHeight <= r.clientHeight + 1, inField: q.left >= f.left - 1 && q.right <= f.right + 1 && q.top >= f.top - 1 && q.bottom <= f.bottom + 1, bad, small, tile: ts, cardIn: cardR.left >= mr.left - 0.5 && cardR.right <= mr.right + 0.5 && cardR.top >= mr.top - 0.5 && cardR.bottom <= mr.bottom + 0.5, cardScroll: cd.scrollHeight - cd.clientHeight, w: Math.round(q.width), h: Math.round(q.height), cardH: Math.round(cardR.height) };
        });
        ok(Lr.sw && Lr.sh && Lr.inField && Lr.cardIn && Lr.cardScroll <= 0 && Lr.bad.length === 0 && Lr.small.length === 0, g + (g === 'pairs' ? ' (size ' + sz + ')' : '') + ' at ' + vw + 'x' + vh + ': nothing overflows, the ready card sits inside the game area without scrolling, the field content and every button are on screen, buttons are at least 44 px' + (g === 'pairs' ? ', cards ' + Math.round(Lr.tile) + ' px' : ''), Lr);
        if (g === 'pairs') ok(Lr.tile >= 40, 'pairs (size ' + sz + ') at ' + vw + 'x' + vh + ': the cards are at least 40 px (' + Math.round(Lr.tile) + ')', Lr.tile);
        await ev(() => GAMES.close());
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // the ready card of «مضربان» fits inside the game area even on the smallest screen when it shows the most
  await page.setViewportSize({ width: 320, height: 568 }); await page.waitForTimeout(100);
  await ev(() => GAMES.open('duel', { seed: 4, sel: { mode: 0, level: 1 } })); await page.waitForTimeout(350);
  { const m = await ev(() => { const c = document.querySelector('.gmv-card').getBoundingClientRect(), s = document.querySelector('.gmv-msg').getBoundingClientRect(); return { cardIn: c.top >= s.top - 0.5 && c.bottom <= s.bottom + 0.5 && c.left >= s.left - 0.5 && c.right <= s.right + 0.5, ch: Math.round(c.height), mh: Math.round(s.height) }; });
    ok(m.cardIn, 'at 320x568 the ready card with both choices fits inside the game area (card ' + m.ch + ' of ' + m.mh + ' px)', m); }
  await ev(() => GAMES.close()); await page.setViewportSize({ width: 390, height: 844 });
  for (const dpr of [1, 2, 3]) {
    const C = await mk({ dpr }); await C.boot(); await still(C.page);
    await C.ev(() => GAMES.open('duel', { seed: 1 })); await C.page.waitForTimeout(250);
    const d = await C.ev(() => { const cv = document.querySelector('.gmv-cv'), c = cv.getBoundingClientRect(); return { w: cv.width, h: cv.height, css: c.width * devicePixelRatio }; });
    ok(d.w % 128 === 0 && d.h === d.w / 128 * 176 && Math.abs(d.css - d.w) < 1.01, 'pixel density ' + dpr + ': «مضربان» draws x' + d.w / 128 + ' device pixels per game pixel on whole pixels', d);
    await C.ctx.close();
  }

  // ---------- 11. reduced motion, and the real clock ----------
  const R = await mk({ reduced: true }); await R.boot(); await still(R.page);
  await R.ev(() => GAMES.open('pairs', { seed: 9 })); await R.page.waitForTimeout(250); await R.page.click('.gmv-msg [data-gmv-a="start"]');
  await R.page.click('.gpr-t[data-i="0"]');
  const rm = await R.ev(() => { const e = [...document.querySelectorAll('#gmv, #gmv *')].filter(x => { const a = getComputedStyle(x).animationName; return a && a !== 'none'; }).length, tr = getComputedStyle(document.querySelector('.gpr-in')).transitionDuration; return { anim: e, tr, rm: GAMES.live().rm }; });
  ok(rm.anim === 0 && /^0s(, 0s)*$/.test(rm.tr) && rm.rm === true, 'asked for reduced motion: nothing animates and a card turns at once (transition ' + rm.tr + ')', rm);
  await R.ev(() => GAMES.close());
  await R.ev(() => GAMES.open('duel', { seed: 9 })); await R.page.waitForTimeout(250); await R.page.click('.gmv-msg [data-gmv-a="start"]');
  const an2 = await R.ev(() => [...document.querySelectorAll('#gmv, #gmv *')].filter(x => { const a = getComputedStyle(x).animationName; return a && a !== 'none'; }).length);
  ok(an2 === 0, 'asked for reduced motion: no element of «مضربان» animates', an2);
  await R.ctx.close();
  await ev(() => document.body.classList.add('nomo'));
  await ev(() => GAMES.open('pairs', { seed: 9 })); await page.waitForTimeout(200);
  ok(await ev(() => getComputedStyle(document.getElementById('gmv')).animationName) === 'none' && /^0s/.test(await ev(() => getComputedStyle(document.querySelector('.gpr-in')).transitionDuration)), 'with the page\'s own motion switch off the game\'s entrance animation and the card turn are off too');
  await ev(() => { GAMES.close(); document.body.classList.remove('nomo'); });
  await live(page);
  await ev(() => GAMES.open('duel', { seed: 9, sel: { mode: 0, level: 0 } })); await page.waitForTimeout(250); await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(1500);
  { const t = (await duelS()).time; ok(t > 0.8 && t < 2.2, 'on the real clock «مضربان» runs by itself (' + t.toFixed(2) + ' s of game time after 1.5 s)', t); }
  await ev(() => GAMES.close());
  await ev(() => GAMES.open('pairs', { seed: 9 })); await page.waitForTimeout(250); await page.click('.gmv-msg [data-gmv-a="start"]');
  { const ps2 = await pairsS(); const x = ps2.cards.map((c, i) => [c[0], i]); const p1 = x[0], p2 = x.find(v => v[0] !== p1[0]);
    await page.click('.gpr-t[data-i="' + p1[1] + '"]'); await page.click('.gpr-t[data-i="' + p2[1] + '"]'); await page.waitForTimeout(400);
    const upNow = (await pairsS()).cards.filter(c => c[1] && !c[2]).length; await page.waitForTimeout(1000);
    const upLater = (await pairsS()).cards.filter(c => c[1] && !c[2]).length;
    ok(upNow === 2 && upLater === 0, 'on the real clock a wrong pair turns back by itself after about a second', { upNow, upLater }); }
  await ev(() => GAMES.close());
  await still(page);

  ok(errs.length === 0, 'no page errors, dialogs or network requests during all of the above', errs.slice(0, 4));
  await br.close();
  console.log('\ngames-new.ui: ' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
