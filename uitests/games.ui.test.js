// Drives the real app page with the two first small games (1.22.0, «القافلة» and «صناديق التمر»; the games of 1.23.0 are in games-new.ui.test.js): the entry in Settings, both games on the real screen (moves, what the numbers say, the end cards),
// pause, the phone's back key, the saved best scores and the tones switch, damaged saved values, layout on several screens, reduced motion, and that nothing leaves the phone.
// The game's own clock is stopped (requestAnimationFrame answers 0) so that GAMES.advance(ms) is the only thing that moves a game; one block at the end lets the real loop run.
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
const fs = require('fs'), path = require('path');
let fails = 0, passes = 0;
// the first places where two JSON values differ, as "path: was -> now"
function walk(a, b, path, out) {
  if (out.length > 6 || JSON.stringify(a) === JSON.stringify(b)) return;
  if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], path + '.' + k, out); }
  else out.push(path + ': ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b));
}
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const WWW = path.join(__dirname, '..', 'work', 'assets', 'www');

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
      // the page refreshes the dates of the occasions by itself about 2.5 s after it opens (events.js, silent update) and saves them: wait until that has happened, or a snapshot taken before it differs from one taken after it
      await page.waitForFunction(() => D.ev && D.ev.fxts, null, { timeout: 15000 }).catch(() => { }); await page.waitForTimeout(500); };
    return { ctx, page, errs, ev: (f, a) => page.evaluate(f, a), boot };
  };
  // the game's own clock stops; only GAMES.advance(ms) moves it
  const still = page => page.evaluate(() => { if (!window.__raf0) window.__raf0 = window.requestAnimationFrame; window.requestAnimationFrame = function () { return 0; }; });
  const live = page => page.evaluate(() => { if (window.__raf0) window.requestAnimationFrame = window.__raf0; });
  const INFO = () => {
    const v = GAMES.live(); if (!v) return null;
    const g = v.g, r = { id: v.id, st: v.st, score: g.score, over: g.over || '', pt: v.pt.length, ps: v.ps, best: v.best };
    if (v.id === 'snake') Object.assign(r, { len: g.snake.length, dir: g.dir, lv: g.lv, head: g.snake[0], food: g.food, bonus: g.bonus, dates: g.dates, ticks: g.ticks });
    else Object.assign(r, { lives: g.lives, level: g.level, stuck: g.stuck, pad: { x: g.pad.x, y: g.pad.y, w: g.pad.w }, ball: { x: g.ball.x, y: g.ball.y, vx: g.ball.vx, vy: g.ball.vy }, left: g.left, bricks: g.bricks.length });
    return r;
  };
  const hudOf = () => { const q = k => { const e = document.querySelector('#gmv [data-gmv-k="' + k + '"]'); return e ? e.textContent : null; }; return { score: q('score'), best: q('best'), lv: q('lv') }; };

  const A = await mk({ audio: true });
  const { page, ev, errs } = A;
  const info = () => ev(INFO);
  await A.boot();
  await still(page);

  // ---------- 1. the files and the wiring ----------
  const w = await ev(() => ({
    links: [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute('href')),
    scripts: [...document.querySelectorAll('script[src]')].map(s => s.getAttribute('src')),
    inline: [...document.querySelectorAll('script:not([src])')].length,
    g: typeof window.GAMES, c: typeof window.GAMEC
  }));
  ok(w.links.includes('games.css') && w.links.indexOf('games.css') > w.links.indexOf('splash.css'), 'games.css is linked, after the other sheets', w.links);
  ok(w.scripts.includes('games-core.js') && w.scripts.includes('games.js') && w.scripts.indexOf('games-core.js') < w.scripts.indexOf('games.js') && w.scripts.indexOf('games.js') > w.scripts.indexOf('debts.js'), 'games-core.js comes before games.js, and both after debts.js', w.scripts);
  ok(w.inline === 1, 'the page still has exactly one inline script (the content security policy allows only that one)', w.inline);
  ok(w.g === 'object' && w.c === 'object', 'GAMES and GAMEC exist');
  for (const f of ['games.js', 'games-core.js', 'games.css', 'games-host.js', 'games-duel.js', 'games-pairs.js', 'games-duel-core.js', 'games-pairs-core.js', 'games-plain.css']) ok(fs.existsSync(path.join(WWW, f)), f + ' is in the page folder');
  for (const f of ['games.js', 'games-core.js', 'games-host.js', 'games-duel.js', 'games-pairs.js', 'games-duel-core.js', 'games-pairs-core.js']) {
    const s = fs.readFileSync(path.join(WWW, f), 'utf8');
    ok(!/=>|`|\bconst\b|\blet\b|\bclass\b|\.\.\./.test(s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''")), f + ' is plain ES5 (no arrow, template string, const, let, class or spread)');
    ok(!/\b(eval|new Function|XMLHttpRequest|fetch|WebSocket|sendBeacon|localStorage|sessionStorage)\b/.test(s.replace(/\/\*[\s\S]*?\*\//g, '')), f + ' has no eval, network call or browser storage');
  }
  const css = fs.readFileSync(path.join(WWW, 'games.css'), 'utf8');
  ok(!/url\(|@import|https?:/.test(css), 'games.css loads nothing (no url(), no @import, no address)');
  ok(!/url\(|@import|https?:/.test(fs.readFileSync(path.join(WWW, 'games-plain.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), 'games-plain.css loads nothing either');

  // ---------- 2. the entry in Settings ----------
  await ev(() => go('g')); await page.waitForTimeout(350);
  const row = await ev(() => { const b = document.querySelector('button.mr[data-go="g-games"]'); if (!b) return null; const sec = b.closest('.mg'), h = sec && sec.querySelector('.mgh'); return { text: b.textContent.replace(/\s+/g, ' ').trim(), icon: !!b.querySelector('svg'), group: h ? h.textContent.trim() : '', h: b.getBoundingClientRect().height }; });
  ok(row && /ألعاب/.test(row.text) && /ألعاب صغيرة بدون إنترنت/.test(row.text), 'Settings has the row «ألعاب» with its one-line summary', row);
  ok(row && row.icon && row.group === 'التطبيق' && row.h >= 44, 'the row has its own icon, sits in the group «التطبيق» and is at least 44 px tall', row);
  await ev(() => go('g-games')); await page.waitForTimeout(350);
  const pg = await ev(() => {
    const s = document.getElementById('sg-games'); if (!s) return null;
    const tiles = [...s.querySelectorAll('.gm-tile')].map(t => ({ id: t.dataset.gm, tag: t.tagName, text: t.textContent.replace(/\s+/g, ' ').trim(), h: t.getBoundingClientRect().height, pv: !!t.querySelector('.gm-pv svg[aria-hidden="true"]'), go: !!t.querySelector('.gm-go') }));
    const sw = document.getElementById('gmsnd');
    return { hidden: s.hidden, title: s.querySelector('.sgh').textContent.trim(), tiles, sw: sw && { role: sw.getAttribute('role'), on: sw.getAttribute('aria-checked'), lab: document.getElementById(sw.getAttribute('aria-labelledby')).textContent } };
  });
  ok(pg && !pg.hidden && pg.title === 'ألعاب', 'the page «ألعاب» opens and shows its heading', pg && pg.title);
  ok(pg && pg.tiles.length === 18 && pg.tiles.map(t => t.id).join() === 'snake,crates,duel,pairs,seeds,tower,waves,cross,rocks,tanks,bounce,channel,soccer,lanes,gaps,five,code,order' && pg.tiles.every(t => t.tag === 'BUTTON' && t.h >= 72 && t.pv && t.go), 'eighteen tiles (snake, crates, duel, pairs, seeds, tower, waves, cross, rocks, tanks, bounce, channel, soccer, lanes, gaps, five, code, order), each a button of at least 72 px with a small picture and «بدء»', pg && pg.tiles);
  ok(pg && /القافلة/.test(pg.tiles[0].text) && /صناديق التمر/.test(pg.tiles[1].text) && pg.tiles.every(t => /لم تُلعب بعد/.test(t.text)), 'the tiles carry the game names and «لم تُلعب بعد» before the first game', pg && pg.tiles.map(t => t.text));
  ok(pg && pg.sw && pg.sw.role === 'switch' && pg.sw.on === 'false' && pg.sw.lab === 'الأصوات', 'the tones switch is off by default and is named «الأصوات»', pg && pg.sw);
  const before = await ev(() => JSON.stringify({ yrs: D.yrs, pay: D.pay, fx: D.fx, wk: D.wk, goals: D.goals, skin: D.skin, gm: D.gm }));
  ok(await ev(() => D.gm === undefined), 'nothing is saved about the games before the first game (D.gm is absent)');

  // ---------- 2b. nothing done inside a game reaches the page behind it ----------
  await ev(() => GAMES.open('snake', { seed: 7 })); await page.waitForSelector('#gmv'); await page.waitForTimeout(350);
  await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(60);
  // The page behind has click handlers on every button (they read data-* words of their own, and one of them toggles a month value): nothing done inside the game may reach them.
  await ev(() => {
    window.__leak = 0; window.__mut = 0;
    document.addEventListener('click', window.__lc = e => { if (e.target.closest && e.target.closest('#gmv')) window.__leak++; });
    document.addEventListener('keydown', window.__lk = () => { if (document.getElementById('gmv')) window.__leak++; });
    window.__mo = new MutationObserver(m => { window.__mut += m.length; }); window.__mo.observe(document.getElementById('app'), { subtree: true, childList: true, attributes: true, characterData: true });
  });
  const pageNow = () => ev(() => { const o = Object.assign({}, D); delete o.gm; return JSON.stringify({ D: o, hash: location.hash }); });
  const page0 = await pageNow();
  for (const k of ['ku', 'kl', 'kd', 'kr']) await page.click('.gmv-' + k);
  await page.click('.gmv-ib[data-gmv-a="pause"]'); await page.click('.gmv-card [data-gmv-a="resume"]');
  for (const k of ['ArrowUp', 'KeyD', 'KeyP', 'KeyP', 'Escape', 'Escape']) await page.keyboard.press(k);
  ok(await ev(() => window.__leak) === 0, 'no click or key done inside the game reaches the page behind it (its own handlers never see them)', await ev(() => window.__leak));
  { const page1 = await pageNow(), d = []; walk(JSON.parse(page0), JSON.parse(page1), '', d); ok(d.length === 0, 'pressing every key of the game leaves all the page\'s data and its address exactly as they were', d); }
  ok(await ev(() => window.__mut) === 0, 'and the page behind is not drawn again while the game is played', await ev(() => window.__mut));
  await ev(() => { document.removeEventListener('click', window.__lc); document.removeEventListener('keydown', window.__lk); window.__mo.disconnect(); });
  await ev(() => GAMES.close()); await page.waitForTimeout(200);
  await ev(() => go('g-games')); await page.waitForTimeout(250);

  // ---------- 3. «القافلة» ----------
  await page.click('.gm-tile[data-gm="snake"]'); await page.waitForSelector('#gmv'); await page.waitForTimeout(350);
  const ov = await ev(() => {
    const r = document.getElementById('gmv'), cv = r.querySelector('.gmv-cv'), f = r.querySelector('.gmv-fld').getBoundingClientRect(), c = cv.getBoundingClientRect(), v = GAMES.live();
    return {
      role: r.getAttribute('role'), modal: r.getAttribute('aria-modal'), lab: document.getElementById(r.getAttribute('aria-labelledby')).textContent,
      card: r.querySelector('.gmv-card h3').textContent, active: document.activeElement && document.activeElement.getAttribute('data-gmv-a'),
      ps: v.ps, cw: cv.width, ch: cv.height, cssw: c.width, inside: c.left >= f.left - 1 && c.right <= f.right + 1 && c.top >= f.top - 1 && c.bottom <= f.bottom + 1,
      keys: [...r.querySelectorAll('.gmv-dp button')].map(b => b.getAttribute('aria-label')), st: v.st, z: getComputedStyle(r).zIndex, pos: getComputedStyle(r).position
    };
  });
  ok(ov.role === 'dialog' && ov.modal === 'true' && ov.lab === 'القافلة', 'the game is a modal dialog named «القافلة»', ov);
  ok(ov.card === 'القافلة جاهزة' && ov.active === 'start' && ov.st === 'ready', 'it opens on the ready card with the focus on «بدء»', ov);
  ok(ov.ps >= 3 && ov.cw === 128 * ov.ps && ov.ch === 176 * ov.ps && Math.abs(ov.cssw * 2 - ov.cw) < 1.01 && ov.inside, 'the picture is a whole number of device pixels per game pixel (x' + ov.ps + ') and sits inside its field', ov);
  ok(JSON.stringify(ov.keys) === JSON.stringify(['أعلى', 'يسار', 'أسفل', 'يمين']) && ov.pos === 'fixed' && +ov.z === 200, 'the four arrow keys are named and the game covers the page (fixed, layer 200)', ov);
  ok(JSON.stringify(await ev(hudOf)) === JSON.stringify({ score: '0', best: '0', lv: '1' }), 'the numbers start at 0, 0 and level 1');
  await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(80);
  let s = await info();
  ok(s.st === 'play' && s.len === 3 && s.dir.x === 1 && s.dir.y === 0 && await ev(() => document.querySelector('.gmv-msg').hidden), 'start: the game plays, three camels, heading right, the card is gone', s);
  // a date right in front of the head: the next step eats it
  await ev(() => { const g = GAMES.live().g, h = g.snake[0]; g.food = { x: h.x + 1, y: h.y }; });
  await ev(() => GAMES.advance(160));
  s = await info();
  ok(s.score === 1 && s.len === 4 && s.dates === 1 && s.pt > 0, 'eating a date: 1 point, the line is one longer, a few bits fly', s);
  ok((await ev(hudOf)).score === '1', 'the number on top says 1');
  await page.keyboard.press('ArrowDown'); await ev(() => GAMES.advance(160)); s = await info();
  ok(s.dir.x === 0 && s.dir.y === 1, 'the arrow key down turns the line down', s.dir);
  await page.keyboard.press('KeyA'); await ev(() => GAMES.advance(160)); s = await info();
  ok(s.dir.x === -1 && s.dir.y === 0, 'the key A turns it left', s.dir);
  await page.keyboard.press('ArrowRight'); await ev(() => GAMES.advance(160)); s = await info();
  ok(s.dir.x === -1 && s.dir.y === 0, 'turning straight back is refused', s.dir);
  await page.click('.gmv-ku'); await ev(() => GAMES.advance(160)); s = await info();
  ok(s.dir.x === 0 && s.dir.y === -1, 'the arrow button up turns it up', s.dir);
  // a swipe on the field: right, then down
  const fb = await ev(() => { const r = document.querySelector('.gmv-fld').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(fb.x - 40, fb.y); await page.mouse.down(); await page.mouse.move(fb.x + 30, fb.y, { steps: 5 }); await page.mouse.up();
  await ev(() => GAMES.advance(160)); s = await info();
  ok(s.dir.x === 1 && s.dir.y === 0, 'a swipe to the right on the field turns it right', s.dir);
  await page.mouse.move(fb.x, fb.y - 40); await page.mouse.down(); await page.mouse.move(fb.x, fb.y + 30, { steps: 5 }); await page.mouse.up();
  await ev(() => GAMES.advance(160)); s = await info();
  ok(s.dir.x === 0 && s.dir.y === 1, 'a swipe down turns it down', s.dir);
  // a short touch with no travel does not turn it
  await page.mouse.move(fb.x, fb.y); await page.mouse.down(); await page.mouse.up(); await ev(() => GAMES.advance(160)); s = await info();
  ok(s.dir.x === 0 && s.dir.y === 1, 'a tap on the field does not turn it', s.dir);
  // the line runs into a wall: the end card, the record, the saved best
  await ev(() => GAMES.advance(150 * 40)); s = await info();
  ok(s.st === 'over' && /wall|self/.test(s.over), 'the line ends at a wall (or itself) and the round is over', s);
  const end = await ev(() => ({ h: document.querySelector('.gmv-card h3').textContent, res: [...document.querySelectorAll('.gmv-res b')].map(b => b.textContent), rec: (document.querySelector('.gmv-rec') || {}).textContent, btns: [...document.querySelectorAll('.gmv-card .bt')].map(b => b.textContent.trim()), active: document.activeElement.getAttribute('data-gmv-a'), sr: document.querySelector('.gmv-sr').textContent }));
  ok(end.h === 'انتهت الجولة' && end.res[0] === '1' && end.res[1] === '1' && end.rec === 'رقم قياسي جديد', 'end card: «انتهت الجولة», score 1, best 1, «رقم قياسي جديد»', end);
  ok(JSON.stringify(end.btns) === JSON.stringify(['إعادة', 'خروج']) && end.active === 'again' && /انتهت الجولة/.test(end.sr) && /1/.test(end.sr), 'end card buttons «إعادة» and «خروج», focus on «إعادة», and a screen reader hears the result', end);
  ok(await ev(() => JSON.stringify(D.gm)) === JSON.stringify({ s: 1, c: 0, snd: 0 }), 'D.gm holds the best of the first game and nothing else');
  const held = await ev(() => { const d = JSON.parse(sessionStorage.getItem('__fakedb') || '{}'), v = d.sp26v2 ? JSON.parse(d.sp26v2) : null; return { gm: v && v.gm, db: sessionStorage.getItem('__fakedb') }; });
  ok(held.gm && held.gm.s === 1, 'the best score is in the data the phone keeps (through the bridge)', held.gm);
  // again: a round that ends at once keeps the best and shows no record
  await page.click('.gmv-card [data-gmv-a="again"]'); await page.waitForTimeout(50);
  s = await info(); ok(s.st === 'play' && s.score === 0 && s.len === 3 && s.best === 1, '«إعادة» starts a fresh round (0 points, best still 1)', s);
  ok((await ev(hudOf)).best === '1', 'the best on top says 1');
  await ev(() => GAMES.advance(150 * 40)); s = await info();
  const end2 = await ev(() => ({ res: [...document.querySelectorAll('.gmv-res b')].map(b => b.textContent), rec: !!document.querySelector('.gmv-rec') }));
  ok(s.st === 'over' && end2.res[0] === '0' && end2.res[1] === '1' && !end2.rec && (await ev(() => D.gm.s)) === 1, 'a worse round shows 0 and best 1, no record text, and the saved best stays 1', end2);
  await page.click('.gmv-card [data-gmv-a="exit"]'); await page.waitForTimeout(300);
  ok(await ev(() => !document.getElementById('gmv') && GAMES.live() === null), '«خروج» closes the game');
  { const fo = await ev(() => document.activeElement && (document.activeElement.getAttribute('data-gm') || document.activeElement.outerHTML.slice(0, 90))); ok(fo === 'snake', 'the focus goes back to the tile that opened it', fo); }
  ok(/أعلى نتيجة 1/.test(await ev(() => document.querySelector('[data-gmb="snake"]').textContent)), 'the tile now says «أعلى نتيجة 1»');

  // ---------- 4. «صناديق التمر» ----------
  await page.click('.gm-tile[data-gm="crates"]'); await page.waitForSelector('#gmv'); await page.waitForTimeout(300);
  ok(await ev(() => document.querySelector('.gmv-card h3').textContent) === 'الصناديق جاهزة' && await ev(() => document.getElementById('gmv-t').textContent) === 'صناديق التمر', 'the second game opens on its own ready card');
  const cr0 = await ev(() => ({ hud: [...document.querySelectorAll('#gmv .gmv-s')].map(e => e.querySelector('i').textContent), lives: document.querySelectorAll('.gmv-lv i.on').length, ctl: [...document.querySelectorAll('.gmv-ctl button')].map(b => b.getAttribute('aria-label')), strip: !!document.querySelector('.gmv-strip .gmv-thumb svg') }));
  ok(JSON.stringify(cr0.hud) === JSON.stringify(['النتيجة', 'أعلى نتيجة', 'المستوى', 'المحاولات']) && cr0.lives === 3 && cr0.strip, 'numbers: النتيجة، أعلى نتيجة، المستوى، المحاولات (three dates lit), and a strip with the mat on it', cr0);
  ok(JSON.stringify(cr0.ctl) === JSON.stringify(['يسار', 'يمين']), 'two buttons, left and right, around the strip', cr0.ctl);
  await page.click('.gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(80);
  s = await info();
  ok(s.st === 'play' && s.stuck === true && s.lives === 3 && s.level === 1 && s.bricks === 48, 'start: the date waits on the mat, 3 tries, level 1, 48 crates', s);
  ok(await ev(() => !document.querySelector('.gmv-hint').hidden && document.querySelector('.gmv-hint').textContent === 'لمسة للإطلاق'), 'the hint «لمسة للإطلاق» shows while the date waits');
  const padx0 = s.pad.x;
  await page.keyboard.down('ArrowLeft'); await ev(() => GAMES.advance(200)); await page.keyboard.up('ArrowLeft'); s = await info();
  ok(s.pad.x < padx0 - 20 && s.stuck, 'the arrow key left moves the mat left and the date goes with it', { was: padx0, now: s.pad.x });
  const px1 = s.pad.x; await ev(() => GAMES.advance(200)); s = await info();
  ok(s.pad.x === px1, 'the mat stops when the key is let go', s.pad.x);
  const sb = await ev(() => { const r = document.querySelector('.gmv-strip').getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; });
  await page.mouse.move(sb.x + sb.w * 0.8, sb.y); await page.mouse.down(); await ev(() => GAMES.advance(900)); s = await info();
  ok(Math.abs(s.pad.x + s.pad.w / 2 - 128 * 0.8) < 3, 'touching the strip at 80% puts the mat there (centre ' + (s.pad.x + s.pad.w / 2).toFixed(1) + ' of 128)', s.pad);
  await page.mouse.up();
  await page.mouse.move(...(await ev(() => { const r = document.querySelector('.gmv-hr').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }))); await page.mouse.down();
  const px2 = (await info()).pad.x; await ev(() => GAMES.advance(150)); const px3 = (await info()).pad.x; await page.mouse.up();
  ok(px3 >= px2, 'holding the right button keeps the mat moving right (or at the edge)', { px2, px3 });
  await page.keyboard.press('Space'); s = await info();
  ok(s.stuck === false && s.ball.vy < 0 && await ev(() => document.querySelector('.gmv-hint').hidden), 'Space launches the date upward and the hint goes away', s.ball);
  const by0 = s.ball.y; await ev(() => GAMES.advance(150)); s = await info();
  ok(s.ball.y < by0 - 5, 'the date flies up', { by0, now: s.ball.y });
  // hit the first crate from below
  await ev(() => { const g = GAMES.live().g, b = g.bricks[g.bricks.length - 1]; g.ball.x = b.x + b.w / 2; g.ball.y = b.y + b.h + 4; g.ball.vx = 0; g.ball.vy = -100; g.stuck = false; });
  const sc0 = (await info()).score; await ev(() => GAMES.advance(120)); s = await info();
  ok(s.score > sc0 && s.bricks === 47 && s.pt > 0, 'hitting a crate: points, one crate fewer, bits fly', { sc0, now: s.score, bricks: s.bricks });
  ok(String(s.score) === (await ev(hudOf)).score, 'the number on top follows the score (' + s.score + ')');
  // losing the date: a try is gone
  await ev(() => { const g = GAMES.live().g; g.ball.y = 200; g.ball.vy = 50; });
  await ev(() => GAMES.advance(100)); s = await info();
  ok(s.lives === 2 && s.stuck === true && await ev(() => document.querySelectorAll('.gmv-lv i.on').length) === 2 && await ev(() => document.querySelector('.gmv-lv').getAttribute('aria-label')) === 'المحاولات 2', 'losing the date: 2 tries left, two dates lit, the date is back on the mat', s);
  // the last crate: next level
  await ev(() => { const g = GAMES.live().g, b = g.bricks[0]; g.bricks = [b]; g.left = 1; g.stuck = false; g.ball.x = b.x + b.w / 2; g.ball.y = b.y + b.h + 4; g.ball.vx = 0; g.ball.vy = -100; });
  await ev(() => GAMES.advance(120)); s = await info();
  const ban = await ev(() => ({ t: document.querySelector('.gmv-ban').textContent, on: document.querySelector('.gmv-ban').classList.contains('on') }));
  const want2 = await ev(() => GAMEC.crates.layout(2).reduce((n, r) => n + r.filter(Boolean).length, 0));
  ok(s.level === 2 && want2 === 38 && s.bricks === want2 && s.stuck === true && ban.t === 'المستوى 2' && ban.on, 'the last crate: level 2, its own set of ' + want2 + ' crates (two lanes open), the banner «المستوى 2»', { level: s.level, bricks: s.bricks, want2, ban });
  ok(await ev(() => GAMES.live().g.bricks.filter(b => b.k === 2).length) === 8, 'level 2 puts hard crates (two hits) in the top row, 8 of them');
  ok((await ev(hudOf)).lv === '2', 'the level on top says 2');
  // all tries gone: the end card
  for (let i = 0; i < 3; i++) { await ev(() => { const g = GAMES.live().g; g.stuck = false; g.ball.x = 60; g.ball.y = 200; g.ball.vy = 50; g.ball.vx = 0; }); await ev(() => GAMES.advance(100)); }
  s = await info();
  const e3 = await ev(() => ({ h: (document.querySelector('.gmv-card h3') || {}).textContent, res: [...document.querySelectorAll('.gmv-res b')].map(b => b.textContent), rec: !!document.querySelector('.gmv-rec') }));
  ok(s.st === 'over' && e3.h === 'انتهت الجولة' && Number(e3.res[0]) === s.score && e3.rec && (await ev(() => D.gm.c)) === s.score, 'no tries left: the end card with the score and a record, saved as the best of the second game', { s: s.st, e3 });
  ok((await ev(() => D.gm.s)) === 1, 'the best of the first game is untouched');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  ok(await ev(() => !document.getElementById('gmv')), 'Escape on an end card leaves the game');

  // ---------- 5. pause, the back key, the keyboard, the page going out of sight ----------
  await ev(() => GAMES.open('snake', { seed: 5 })); await page.waitForTimeout(250);
  await page.keyboard.press('Space'); s = await info();
  ok(s.st === 'play', 'Space on the ready card starts the game', s.st);
  ok(await ev(() => window.spBack()) === true && (await info()).st === 'pause', 'the phone\'s back key while playing: the game pauses (and the key is handled)');
  const pz = await ev(() => ({ h: document.querySelector('.gmv-card h3').textContent, b: [...document.querySelectorAll('.gmv-card .bt')].map(b => b.textContent.trim()), a: document.activeElement.getAttribute('data-gmv-a') }));
  ok(pz.h === 'إيقاف مؤقت' && JSON.stringify(pz.b) === JSON.stringify(['استئناف', 'إعادة', 'خروج']) && pz.a === 'resume', 'the pause card: «إيقاف مؤقت» with «استئناف»، «إعادة»، «خروج» and the focus on «استئناف»', pz);
  await ev(() => GAMES.advance(1000)); ok((await info()).ticks === s.ticks, 'while paused nothing moves');
  await page.click('.gmv-card [data-gmv-a="resume"]'); ok((await info()).st === 'play', '«استئناف» continues the game');
  await page.keyboard.press('KeyP'); ok((await info()).st === 'pause', 'the key P pauses'); await page.keyboard.press('KeyP'); ok((await info()).st === 'play', 'and P again resumes');
  await page.keyboard.press('Escape'); ok((await info()).st === 'pause', 'Escape pauses'); await page.keyboard.press('Escape'); ok((await info()).st === 'play', 'and Escape again resumes');
  await page.click('.gmv-ib[data-gmv-a="pause"]'); ok((await info()).st === 'pause', 'the pause button on top pauses');
  ok(await ev(() => window.spBack()) === true && await ev(() => !document.getElementById('gmv')), 'the back key on the pause card leaves the game');
  // the page goes out of sight
  await ev(() => GAMES.open('crates', { seed: 5 })); await page.waitForTimeout(200); await page.click('.gmv-msg [data-gmv-a="start"]');
  await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  ok((await info()).st === 'pause', 'when the page goes out of sight the game pauses by itself');
  await ev(() => { delete document.hidden; delete document.visibilityState; });
  await page.click('.gmv-card [data-gmv-a="resume"]'); await ev(() => window.dispatchEvent(new Event('blur')));
  ok((await info()).st === 'pause', 'when the window loses the focus the game pauses by itself');
  // the lock screen keeps its own back-key handling
  const lkHad = await ev(() => { const l = document.getElementById('lk'); const was = l ? l.style.display : null; if (l) l.style.display = 'flex'; return was; });
  const lkBack = await ev(() => window.spBack());
  ok(lkHad !== null && await ev(() => !!document.getElementById('gmv')) && lkBack === false, 'with the lock screen showing, the back key is left to the lock screen (it answers false) and the game stays', { lkHad, lkBack });
  await ev(w => { const l = document.getElementById('lk'); if (l) l.style.display = w; }, lkHad);
  // keep the focus inside the game: Tab and Shift+Tab never leave it
  let out = 0; for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); if (!await ev(() => document.getElementById('gmv').contains(document.activeElement))) out++; }
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+Tab'); if (!await ev(() => document.getElementById('gmv').contains(document.activeElement))) out++; }
  ok(out === 0, 'Tab and Shift+Tab keep the focus inside the open game', out);
  await ev(() => GAMES.close());
  ok(await ev(() => window.spBack()) !== undefined && await ev(() => !document.getElementById('gmv')), 'with no game open the back key goes on to the page\'s own handling');

  // ---------- 6. the tones, damaged values, the saved scores after a reload ----------
  ok(await ev(() => window.__ac) === 0 && await ev(() => window.__osc) === 0, 'with the tones off no audio object was ever made, in all the rounds above');
  await ev(() => go('g-games')); await page.waitForTimeout(300);
  await page.click('#gmsnd'); await page.waitForTimeout(150);
  ok(await ev(() => document.getElementById('gmsnd').getAttribute('aria-checked')) === 'true' && await ev(() => D.gm.snd) === 1, 'switching the tones on: the switch says so and D.gm.snd is 1');
  ok(await ev(() => window.__ac) === 1 && await ev(() => window.__osc) >= 1, 'switching them on plays a short sample (an audio object, a tone)');
  await page.click('.gm-tile[data-gm="snake"]'); await page.waitForSelector('#gmv'); await page.click('.gmv-msg [data-gmv-a="start"]');
  const oscA = await ev(() => window.__osc);
  await ev(() => { const g = GAMES.live().g, h = g.snake[0]; g.food = { x: h.x + 1, y: h.y }; GAMES.advance(160); });
  const osc1 = await ev(() => window.__osc);
  ok(osc1 - oscA >= 2, 'with the tones on, eating a date plays its two tones', { before: oscA, after: osc1 });
  ok(await ev(() => document.querySelector('.gmv-ib[data-gmv-a="snd"]').getAttribute('aria-pressed')) === 'true', 'the sound button in the game says the tones are on');
  await page.click('.gmv-ib[data-gmv-a="snd"]'); await page.waitForTimeout(100);
  ok(await ev(() => D.gm.snd) === 0 && await ev(() => document.querySelector('.gmv-ib[data-gmv-a="snd"]').getAttribute('aria-pressed')) === 'false', 'the sound button in the game switches them off and saves it');
  await ev(() => { const g = GAMES.live().g, h = g.snake[0]; g.food = { x: h.x + 1, y: h.y }; GAMES.advance(160); });
  ok(await ev(() => window.__osc) === osc1, 'with the tones off again, eating plays nothing');
  await ev(() => GAMES.close());
  // damaged values never reach the screen or the rules
  const bad = [
    [{ s: 'x', c: -5, snd: 7 }, { s: 0, c: 0, snd: 0 }], [{ s: 12.9, c: 1e12, snd: 1 }, { s: 12, c: 999999, snd: 1 }], [null, { s: 0, c: 0, snd: 0 }], [[], { s: 0, c: 0, snd: 0 }],
    ['text', { s: 0, c: 0, snd: 0 }], [{ s: NaN, c: Infinity, snd: '1' }, { s: 0, c: 999999, snd: 0 }], [{ s: '41', c: { a: 1 }, snd: true }, { s: 41, c: 0, snd: 0 }], [{ s: '<img src=x onerror=alert(1)>', c: 3 }, { s: 0, c: 3, snd: 0 }]
  ];
  for (const [v, want] of bad) {
    const got = await ev(v => { D.gm = v; const bb = GAMES.best(), b = { s: bb.s, c: bb.c, snd: bb.snd }; go('g-games'); const html = document.getElementById('sg-games').innerHTML; return { b, hasTag: /<img/i.test(html), txt: [...document.querySelectorAll('[data-gmb]')].map(e => e.textContent) }; }, v);
    ok(JSON.stringify(got.b) === JSON.stringify(want) && !got.hasTag, 'damaged D.gm ' + JSON.stringify(v) + ' reads as ' + JSON.stringify(want), got);
  }
  await ev(() => { D.gm = { s: 1, c: 0, snd: 0 }; });
  const open1 = await ev(() => { GAMES.open('crates', { seed: 2 }); const r = [GAMES.live().best]; GAMES.close(); D.gm = { s: 77, c: 1e9, snd: 1 }; GAMES.open('crates', { seed: 2 }); r.push(GAMES.live().best, document.querySelector('#gmv [data-gmv-k="best"]').textContent); GAMES.close(); return r; });
  ok(open1[0] === 0 && open1[1] === 999999 && open1[2] === '999999', 'a game opened with a huge or missing saved best shows 0 or the capped 999999', open1);
  // the saved best survives opening the page again
  await ev(() => { D.gm = { s: 1, c: 0, snd: 0 }; });
  { // the budget values in this page, after all the rounds: the games must not have touched them
    const late = JSON.parse(await ev(() => JSON.stringify({ yrs: D.yrs, pay: D.pay, fx: D.fx, wk: D.wk, goals: D.goals, skin: D.skin })));
    const b0 = JSON.parse(before), d0 = Object.keys(late).filter(k => JSON.stringify(late[k]) !== JSON.stringify(b0[k]));
    ok(d0.length === 0, 'after all the rounds the budget values in this page are exactly what they were before the first one', d0.reduce((o, k) => { walk(b0[k], late[k], k, o); return o; }, []));
  }
  await ev(() => save());
  const db = await ev(() => sessionStorage.getItem('__fakedb'));
  const B = await mk({ db });
  await B.boot();
  const re = await B.ev(() => ({ best: GAMES.best(), sum: MORE.SUM && MORE.SUM.games ? MORE.SUM.games() : GAMES.summary() }));
  ok(re.best.s === 1 && re.best.c === 0 && /القافلة 1/.test(re.sum), 'after opening the page again the best (1) is still there and the settings row says «القافلة 1»', re);
  await B.ev(() => go('g-games')); await B.page.waitForTimeout(250);
  ok(/أعلى نتيجة 1/.test(await B.ev(() => document.querySelector('[data-gmb="snake"]').textContent)) && /لم تُلعب بعد/.test(await B.ev(() => document.querySelector('[data-gmb="crates"]').textContent)), 'the tiles say «أعلى نتيجة 1» and «لم تُلعب بعد»');
  const snapA = JSON.parse(await B.ev(() => JSON.stringify({ yrs: D.yrs, pay: D.pay, fx: D.fx, wk: D.wk, goals: D.goals, skin: D.skin })));
  const snapB = JSON.parse(before);
  const diff = Object.keys(snapB).filter(k => k !== 'gm' && JSON.stringify(snapA[k]) !== JSON.stringify(snapB[k]));
  ok(diff.length === 0, 'playing and reloading changed nothing of the budget data (' + Object.keys(snapB).filter(k => k !== 'gm').join(', ') + ')', diff.reduce((o, k) => { walk(snapB[k], snapA[k], k, o); return o; }, []));
  ok(B.errs.length === 0, 'no errors or requests while reopening the page', B.errs.slice(0, 3));
  await B.ctx.close();

  // ---------- 7. the game on the real clock, motion off, and the screens ----------
  await live(page);
  await ev(() => { D.gm = { s: 0, c: 0, snd: 0 }; GAMES.open('snake', { seed: 9 }); });
  await page.click('.gmv-msg [data-gmv-a="start"]'); const t0 = (await info()).ticks; await page.waitForTimeout(700);
  ok((await info()).ticks > t0 + 2, 'on the real clock the camels walk by themselves (a step every 150 ms)', { t0, now: (await info()).ticks });
  await ev(() => GAMES.close());
  await ev(() => document.body.classList.add('nomo'));
  await ev(() => { GAMES.open('snake', { seed: 9 }); });
  await page.click('.gmv-msg [data-gmv-a="start"]'); await still(page);
  await ev(() => { const g = GAMES.live().g, h = g.snake[0]; g.food = { x: h.x + 1, y: h.y }; GAMES.advance(160); });
  ok((await info()).score === 1 && (await info()).pt === 0, 'with the page\'s motion switch off, eating still scores but nothing flies');
  ok(await ev(() => getComputedStyle(document.getElementById('gmv')).animationName) === 'none', 'and the game\'s own entrance animation is off');
  await ev(() => { GAMES.close(); document.body.classList.remove('nomo'); });

  const SIZES = [[360, 640], [390, 844], [430, 932], [320, 568], [844, 390], [667, 375]];
  for (const [vw, vh] of SIZES) {
    for (const g of ['snake', 'crates']) {
      await page.setViewportSize({ width: vw, height: vh }); await page.waitForTimeout(120);
      await ev(g => { GAMES.open(g, { seed: 4 }); }, g); await page.waitForTimeout(500);
      const L = await ev(() => {
        const r = document.getElementById('gmv'), vw = innerWidth, vh = innerHeight, bad = [], cv = r.querySelector('.gmv-cv').getBoundingClientRect(), f = r.querySelector('.gmv-fld').getBoundingClientRect();
        for (const b of r.querySelectorAll('button')) { const q = b.getBoundingClientRect(); if (!q.width) continue; if (q.left < -0.5 || q.right > vw + 0.5 || q.top < -0.5 || q.bottom > vh + 0.5) bad.push('outside:' + (b.getAttribute('aria-label') || b.textContent.trim())); if (q.width < 43.5 || q.height < 43.5) bad.push('small:' + (b.getAttribute('aria-label') || b.textContent.trim()) + ' ' + Math.round(q.width) + 'x' + Math.round(q.height)); }
        const card = r.querySelector('.gmv-card').getBoundingClientRect();
        return { sw: r.scrollWidth <= r.clientWidth + 1, sh: r.scrollHeight <= r.clientHeight + 1, canvasIn: cv.left >= -0.5 && cv.right <= vw + 0.5 && cv.top >= -0.5 && cv.bottom <= vh + 0.5 && cv.left >= f.left - 1 && cv.bottom <= f.bottom + 1, ps: GAMES.live().ps, bad, cardIn: card.left >= cv.left - 1 && card.right <= cv.right + 1 && card.top >= cv.top - 1 && card.bottom <= cv.bottom + 1, dw: document.documentElement.scrollWidth <= vw };
      });
      ok(L.sw && L.sh && L.canvasIn && L.bad.length === 0 && L.dw, g + ' at ' + vw + 'x' + vh + ': nothing overflows, the picture (x' + L.ps + ') and every button are on screen, every button is at least 44 px', L);
      ok(L.ps >= 1 && L.cardIn, g + ' at ' + vw + 'x' + vh + ': the ready card fits inside the picture', { ps: L.ps, cardIn: L.cardIn });
      await ev(() => GAMES.close());
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // other pixel densities: the picture always lands on whole device pixels
  for (const dpr of [1, 2, 3]) {
    const C = await mk({ dpr }); await C.boot(); await still(C.page);
    await C.ev(() => GAMES.open('crates', { seed: 1 })); await C.page.waitForTimeout(250);
    const d = await C.ev(() => { const v = GAMES.live(), cv = v.cv, c = cv.getBoundingClientRect(); return { ps: v.ps, w: cv.width, h: cv.height, css: c.width * devicePixelRatio }; });
    ok(d.w === 128 * d.ps && d.h === 176 * d.ps && Math.abs(d.css - d.w) < 1.01 && d.ps >= 1, 'pixel density ' + dpr + ': x' + d.ps + ' device pixels per game pixel, picture of ' + d.w + ' x ' + d.h, d);
    await C.ctx.close();
  }
  // reduced motion asked for by the system
  const R = await mk({ reduced: true }); await R.boot(); await still(R.page);
  await R.ev(() => GAMES.open('snake', { seed: 9 })); await R.page.waitForTimeout(200); await R.page.click('.gmv-msg [data-gmv-a="start"]');
  await R.ev(() => { const g = GAMES.live().g, h = g.snake[0]; g.food = { x: h.x + 1, y: h.y }; GAMES.advance(160); });
  ok((await R.ev(INFO)).score === 1 && (await R.ev(INFO)).pt === 0, 'asked for reduced motion: eating scores and nothing flies');
  const anim = await R.ev(() => [...document.querySelectorAll('#gmv, #gmv *')].filter(e => { const a = getComputedStyle(e).animationName; return a && a !== 'none'; }).length);
  ok(anim === 0, 'asked for reduced motion: no element of the game animates', anim);
  await R.ctx.close();

  ok(errs.length === 0, 'no page errors, dialogs or network requests during all of the above', errs.slice(0, 4));
  await br.close();
  console.log('\ngames.ui: ' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
