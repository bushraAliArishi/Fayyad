// One generic pass over every game of the app (1.26.0: eighteen games) on the real page, the same checks for each one, on seven phone sizes:
//   1. the wiring: the scripts in their order, one inline script, the helpers of games-cv.js, eighteen tiles in order with a picture and a note
//   2. every game on every size: the ready card (words, choices, the «بدء» key reachable and not covered), start, the numbers, the picture inside the field, the controls
//      (named, 44 px at least, inside the screen, not on the field), pause and resume, the Escape key, the phone's back key, leaving, the focus coming back
//   3. a monkey pass: every game gets a few hundred random touches, drags, two fingers, cancelled touches, keys and key presses, with the clock moving between them
//   4. the tones stay silent until the switch is on; reduced motion; the choices are kept (also after a reload) and damaged saved values do not break anything
//   5. nothing is left behind when a game is closed (no loop, no listener), and no error, dialog or network request anywhere
// The game's own clock is stopped (requestAnimationFrame answers 0) so that GAMES.advance(ms) is the only thing that moves a game; the leak block lets the real loop run.
// usage: node games-all.ui.test.js            (everything)        IDS=soccer,tower SIZES=390x844 node games-all.ui.test.js   (a part)      SKIP=monkey,persist node games-all.ui.test.js
const { chromium } = require('playwright');
const H = require('./pet.harness.js');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
// a list of [condition, text, extra] for one game on one size: one line when all hold, one line per failure otherwise
function group(label, list) {
  const bad = list.filter(c => !c[0]);
  passes += list.length - bad.length; fails += bad.length;
  if (!bad.length) console.log('ok   ' + label + ': ' + list.length + ' checks');
  else bad.forEach(c => console.log('FAIL ' + label + ': ' + c[1] + (c[2] !== undefined ? '  -> ' + JSON.stringify(c[2]) : '')));
}
const ALL = ['snake', 'crates', 'duel', 'pairs', 'seeds', 'tower', 'waves', 'cross', 'rocks', 'tanks', 'bounce', 'channel', 'soccer', 'lanes', 'gaps', 'five', 'code', 'order'];
const NAMES = { snake: 'القافلة', crates: 'صناديق التمر', duel: 'مضربان', pairs: 'أزواج', seeds: 'المنقلة', tower: 'البرج', waves: 'الموجات', cross: 'العبور', rocks: 'الصخور', tanks: 'الدبابتان', bounce: 'الكرة القافزة', channel: 'المجرى', soccer: 'كرة قدم', lanes: 'الطريق', gaps: 'الفجوات', five: 'خمسة في صف', code: 'الشفرة', order: 'ترتيب الأرقام' };
const OLD = ['snake', 'crates'];   // the two games of 1.22.0 have their own screen (games.js) with the same outer parts
const IDS = process.env.IDS ? process.env.IDS.split(',') : ALL;
const SIZES = (process.env.SIZES ? process.env.SIZES.split(',') : ['320x568', '360x640', '390x844', '430x932', '640x360', '667x375', '844x390']).map(s => s.split('x').map(Number));
const SKIP = (process.env.SKIP || '').split(',').filter(Boolean);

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
    const boot = async () => {
      await page.goto(H.PAGE); await page.waitForSelector('#app .card'); await page.waitForFunction(() => window.GAMES && typeof D === 'object' && D);
      await page.waitForFunction(() => D.ev && D.ev.fxts, null, { timeout: 15000 }).catch(() => { }); await page.waitForTimeout(400);
      await page.evaluate(() => { if (!window.__raf0) window.__raf0 = window.requestAnimationFrame; window.requestAnimationFrame = function () { return 0; }; });
    };
    return { ctx, page, errs, ev: (f, a) => page.evaluate(f, a), boot };
  };

  // ---------- what is read from the page ----------
  const READY = () => {
    const q = s => document.querySelector(s), box = e => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const root = q('#gmv'), card = q('#gmv .gmv-card'), start = q('#gmv .gmv-msg [data-gmv-a="start"]'), v = GAMES.live();
    if (!root || !card || !v) return null;
    const cb = box(card), sb = start ? box(start) : null, lab = document.getElementById(card.getAttribute('aria-labelledby') || ''), rl = document.getElementById(root.getAttribute('aria-labelledby') || '');
    const over = [];
    card.querySelectorAll('h3,p,span,i,b,button,.gmp-pl').forEach(e => { if (!e.textContent.trim()) return; const b = box(e); if (b.l < cb.l - 1 || b.r > cb.r + 1) over.push(e.tagName + ':' + e.textContent.slice(0, 20)); });
    const groups = [...card.querySelectorAll('.gmp-pk')].map(g => ({ role: g.getAttribute('role'), lab: (document.getElementById(g.getAttribute('aria-labelledby') || '') || {}).textContent || '', opts: [...g.querySelectorAll('button.gmp-op')].map(o => ({ on: o.getAttribute('aria-pressed'), w: o.getBoundingClientRect().width, h: o.getBoundingClientRect().height, t: o.textContent })) }));
    const a = document.activeElement;
    return {
      id: v.id, st: v.st, role: root.getAttribute('role'), modal: root.getAttribute('aria-modal'), rootLab: rl ? rl.textContent : null,
      h3: card.querySelector('h3').textContent, cardLab: lab ? lab.textContent : null, how: card.querySelector('p') ? card.querySelector('p').textContent.length : 0,
      vw: innerWidth, vh: innerHeight, docw: document.documentElement.scrollWidth, card: cb, start: sb,
      cardScroll: [card.scrollHeight, card.clientHeight], overflowY: getComputedStyle(card).overflowY, over, groups,
      focusIn: root.contains(a), focusA: a && a.getAttribute && a.getAttribute('data-gmv-a'), buttons: [...card.querySelectorAll('button')].map(b => (b.getAttribute('aria-label') || b.textContent).trim())
    };
  };
  const PLAY = () => {
    const q = s => document.querySelector(s), box = e => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
    const v = GAMES.live(), fld = q('#gmv .gmv-fld'), cv = q('#gmv canvas'), ctl = q('#gmv .gmv-ctl'), msg = q('#gmv .gmv-msg');
    if (!v || !fld) return null;
    const fb = box(fld);
    const hud = [...document.querySelectorAll('#gmv .gmv-hud .gmv-s')].map(s => ({ lab: s.querySelector('i') ? s.querySelector('i').textContent : '', val: s.querySelector('b') ? s.querySelector('b').textContent : '', w: s.getBoundingClientRect().width, clip: s.scrollWidth > s.clientWidth + 1 || (s.querySelector('b') && s.querySelector('b').scrollWidth > s.querySelector('b').clientWidth + 1) }));
    const ctls = ctl && !ctl.hidden ? [...ctl.querySelectorAll('button')].map(b => { const r = box(b); return { name: (b.getAttribute('aria-label') || b.textContent).trim(), w: r.w, h: r.h, inView: r.l >= -0.5 && r.r <= innerWidth + 0.5 && r.t >= -0.5 && r.b <= innerHeight + 0.5, touch: getComputedStyle(b).touchAction }; }) : [];
    const cb = ctl && !ctl.hidden ? box(ctl) : null;
    const inter = cb ? Math.max(0, Math.min(fb.r, cb.r) - Math.max(fb.l, cb.l)) * Math.max(0, Math.min(fb.b, cb.b) - Math.max(fb.t, cb.t)) : 0;
    let colors = 0;
    if (cv) { try { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, s = new Set(); for (let i = 0; i < d.length && s.size < 8; i += 4 * 13) s.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); colors = s.size; } catch (e) { colors = -1; } }
    return {
      id: v.id, st: v.st, msgHidden: msg ? msg.hidden : null, fld: fb, cv: cv ? box(cv) : null, cvPx: cv ? [cv.width, cv.height] : null, colors, hud, ctls, inter,
      cvIn: cv ? (box(cv).l >= fb.l - 1 && box(cv).r <= fb.r + 1 && box(cv).t >= fb.t - 1 && box(cv).b <= fb.b + 1) : true,
      docw: document.documentElement.scrollWidth, vw: innerWidth, vh: innerHeight
    };
  };
  const HUDTXT = () => [...document.querySelectorAll('#gmv .gmv-hud .gmv-s b, #gmv [data-gmv-k]')].map(e => e.textContent).join('|');
  // one game, played at random: touches, drags, two fingers, cancelled touches, keys, presses on the keys of the game, time moving between them
  const MONKEY = ([id, steps, sd]) => {
    let a = sd >>> 0; const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const out = { steps: 0, over: 0, again: 0, pauses: 0, bad: [], states: {}, acts: {} };
    const HUDTXT = () => [...document.querySelectorAll('#gmv .gmv-hud .gmv-s b, #gmv [data-gmv-k]')].map(e => e.textContent).join('|');
    GAMES.open(id, { seed: sd }); GAMES.start();
    const root = () => document.getElementById('gmv'), fld = () => document.querySelector('#gmv .gmv-fld');
    const pt = () => { const b = fld().getBoundingClientRect(); return [b.left + rnd() * b.width, b.top + rnd() * b.height]; };
    const fire = (type, x, y, pid) => { const t = type === 'pointerdown' ? document.elementFromPoint(x, y) : root(); if (!t) return; t.dispatchEvent(new PointerEvent(type, { pointerId: pid, pointerType: 'touch', isPrimary: pid === 11, clientX: x, clientY: y, bubbles: true, cancelable: true })); };
    const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyX', 'KeyJ', 'KeyZ'];
    const key = (type, code) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(type, { code, key: code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true }));
    const bad = /NaN|undefined|null|Infinity|\[object/;
    const adv = ms => GAMES.advance(ms);
    const bump = k => { out.acts[k] = (out.acts[k] || 0) + 1; };
    for (let i = 0; i < steps; i++) {
      const v = GAMES.live(); if (!v) { out.bad.push('closed itself at step ' + i); break; }
      out.states[v.st] = (out.states[v.st] || 0) + 1;
      if (v.st === 'over') { out.over++; const b = document.querySelector('#gmv [data-gmv-a="again"]'); if (b) { b.click(); out.again++; } continue; }
      if (v.st === 'pause') { const b = document.querySelector('#gmv [data-gmv-a="resume"]'); if (b) b.click(); continue; }
      if (v.st === 'ready') { GAMES.start(); continue; }
      const r = rnd();
      if (r < 0.28) {
        bump('drag'); const [x0, y0] = pt(), [x1, y1] = pt(); fire('pointerdown', x0, y0, 11); adv(40 + rnd() * 200); fire('pointermove', (x0 + x1) / 2, (y0 + y1) / 2, 11); adv(40 + rnd() * 200); fire('pointermove', x1, y1, 11); adv(40 + rnd() * 120); fire('pointerup', x1, y1, 11);
      } else if (r < 0.42) {
        bump('tap'); const [x, y] = pt(); fire('pointerdown', x, y, 11); adv(30 + rnd() * 80); fire('pointerup', x, y, 11);
      } else if (r < 0.62) {
        const bs = [...document.querySelectorAll('#gmv .gmv-ctl button, #gmv .gmv-fld button')].filter(b => !b.closest('.gmv-msg') && b.offsetParent !== null);
        if (bs.length) {
          const b = bs[(rnd() * bs.length) | 0], rc = b.getBoundingClientRect(), x = rc.left + rc.width / 2, y = rc.top + rc.height / 2;
          if (rnd() < 0.5) { bump('hold'); fire('pointerdown', x, y, 11); adv(60 + rnd() * 500); fire('pointerup', x, y, 11); b.click(); }
          else { bump('press'); b.click(); adv(30 + rnd() * 200); }
        }
      } else if (r < 0.82) {
        bump('key'); const c = KEYS[(rnd() * KEYS.length) | 0]; key('keydown', c); adv(20 + rnd() * 250); key('keyup', c);
      } else if (r < 0.90) {
        bump('two'); const [x0, y0] = pt(), [x1, y1] = pt(); fire('pointerdown', x0, y0, 11); fire('pointerdown', x1, y1, 12); adv(100); fire('pointermove', x1, y0, 12); fire('pointerup', x0, y0, 11); fire('pointerup', x1, y1, 12);
      } else if (r < 0.94) {
        bump('cancel'); const [x, y] = pt(); fire('pointerdown', x, y, 11); adv(60); fire('pointercancel', x, y, 11);
      } else if (r < 0.97) {
        bump('pause'); out.pauses++; const b = document.querySelector('#gmv [data-gmv-a="pause"]'); if (b) b.click(); adv(500);
      } else { bump('wait'); adv(300 + rnd() * 2500); }
      out.steps++;
      const t = HUDTXT(); if (bad.test(t)) { out.bad.push('numbers at step ' + i + ': ' + t); break; }
      const cv = document.querySelector('#gmv canvas'), f = fld();
      if (cv && f) { const c = cv.getBoundingClientRect(), b = f.getBoundingClientRect(); if (c.left < b.left - 1 || c.right > b.right + 1 || c.top < b.top - 1 || c.bottom > b.bottom + 1) { out.bad.push('picture outside the field at step ' + i); break; } }
    }
    const last = GAMES.live(); out.last = last && last.st; out.hud = HUDTXT();
    GAMES.close();
    return out;
  };
  const still = page => page.evaluate(() => { window.requestAnimationFrame = function () { return 0; }; });
  const live = page => page.evaluate(() => { if (window.__raf0) window.requestAnimationFrame = window.__raf0; });
  const tile = id => '.gm-tile[data-gm="' + id + '"]';
  const openByTile = async (A, id) => {
    await A.ev(() => { try { if (GAMES.live()) GAMES.close(); } catch (e) { } go('g-games'); });
    await A.page.waitForSelector(tile(id)); await A.page.click(tile(id)); await A.page.waitForSelector('#gmv'); await A.page.waitForTimeout(330);
  };

  // ---------- 1. the wiring ----------
  if (!SKIP.includes('wiring')) {
    console.log('\n== 1. wiring and the list of games');
    const A = await mk(); await A.boot();
    const w = await A.ev(() => ({
      scripts: [...document.querySelectorAll('script[src]')].map(s => s.getAttribute('src')), links: [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute('href')),
      inline: document.querySelectorAll('script:not([src])').length, cores: ['duel', 'pairs', 'seeds', 'tower', 'waves', 'cross', 'rocks', 'tanks', 'bounce', 'channel', 'soccer', 'lanes', 'gaps', 'five', 'code', 'order'].map(k => typeof GAMEC[k]),
      cv: GAMES.host.cv ? ['make', 'slide', 'hold', 'tap', 'dpad', 'joy', 'clamp'].map(k => typeof GAMES.host.cv[k]) : null, kit: Object.isFrozen(GAMES.kit)
    }));
    const order = ['debts.js', 'games-core.js', 'games-duel-core.js', 'games-pairs-core.js', 'games-seeds-core.js', 'games-tower-core.js', 'games-waves-core.js', 'games-cross-core.js', 'games-rocks-core.js', 'games-tanks-core.js', 'games-bounce-core.js', 'games-channel-core.js', 'games-soccer-core.js', 'games-lanes-core.js', 'games-gaps-core.js', 'games-five-core.js', 'games-code-core.js', 'games-order-core.js', 'games.js', 'games-host.js', 'games-cv.js', 'games-duel.js', 'games-pairs.js', 'games-seeds.js', 'games-tower.js', 'games-waves.js', 'games-cross.js', 'games-rocks.js', 'games-tanks.js', 'games-bounce.js', 'games-channel.js', 'games-soccer.js', 'games-lanes.js', 'games-gaps.js', 'games-five.js', 'games-code.js', 'games-order.js'].map(f => w.scripts.indexOf(f));
    ok(order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), 'the scripts load in this order: the rule files, games.js, the host, games-cv.js, then the games (in the order of the tiles)', order);
    ok(w.links.indexOf('games-plain.css') === w.links.indexOf('games.css') + 1, 'games-plain.css is linked right after games.css', w.links);
    ok(w.inline === 1, 'the page still has exactly one inline script', w.inline);
    ok(w.cores.every(t => t === 'object'), 'the rules of the sixteen newer games are all there (GAMEC.*)', w.cores);
    ok(w.cv && w.cv.every(t => t === 'function') && w.kit, 'games-cv.js has make, slide, hold, tap, dpad, joy and clamp, and GAMES.kit is frozen', w);
    await A.ev(() => go('g-games')); await A.page.waitForTimeout(300);
    const t = await A.ev(() => [...document.querySelectorAll('#sg-games .gm-tile')].map(e => ({ id: e.dataset.gm, tag: e.tagName, name: e.querySelector('b').textContent, blurb: e.querySelector('small').textContent, best: e.querySelector('[data-gmb]').textContent, svg: !!e.querySelector('.gm-pv svg[aria-hidden="true"]'), go: !!e.querySelector('.gm-go'), h: e.getBoundingClientRect().height, text: e.textContent.replace(/\s+/g, ' ') })));
    ok(t.map(x => x.id).join() === ALL.join() && t.map(x => x.name).join() === ALL.map(i => NAMES[i]).join(), 'eighteen tiles, in order: ' + ALL.map(i => NAMES[i]).join('، '), t.map(x => x.id));
    ok(t.every(x => x.tag === 'BUTTON' && x.svg && x.go && x.h >= 72 && x.blurb.length > 25 && x.text.indexOf(x.name) >= 0 && /لم تُلعب بعد/.test(x.best)), 'every tile is a button of 72 px or more with its name, a picture, a description and «لم تُلعب بعد»', t.filter(x => !(x.tag === 'BUTTON' && x.svg && x.go && x.h >= 72 && x.blurb.length > 25)));
    ok(new Set(t.map(x => x.name)).size === 18 && new Set(t.map(x => x.blurb)).size === 18 && t.every(x => !/[<>&"]/.test(x.name + x.blurb)), 'the names and the descriptions are all different and carry no markup characters');
    ok(await A.ev(() => D.gm === undefined), 'nothing is saved before the first game is opened');
    ok(A.errs.length === 0, 'no errors, dialogs or network requests while loading', A.errs.slice(0, 3));
    await A.ctx.close();
  }

  // ---------- 2. every game on every size ----------
  if (!SKIP.includes('screens')) {
    for (const [w, h] of SIZES) {
      const tag = w + 'x' + h, land = w > h;
      console.log('\n== 2. every game on ' + tag + (land ? ' (on its side)' : ''));
      const A = await mk({ vp: { width: w, height: h } }); await A.boot();
      const { page, ev } = A;
      // the page «ألعاب» itself
      await ev(() => go('g-games')); await page.waitForTimeout(300);
      const pg = await ev(() => { const ts = [...document.querySelectorAll('#sg-games .gm-tile')].map(e => { const b = e.getBoundingClientRect(); return [b.left, b.right, b.height]; }); return { docw: document.documentElement.scrollWidth, vw: innerWidth, ts }; });
      group(tag + ' / the page «ألعاب»', [[pg.docw <= pg.vw, 'no sideways scrolling', [pg.docw, pg.vw]], [pg.ts.length === 18, 'eighteen tiles', pg.ts.length], [pg.ts.every(t => t[0] >= -0.5 && t[1] <= pg.vw + 0.5 && t[2] >= 72), 'every tile fits the width and is 72 px or more tall', pg.ts]]);
      for (const id of IDS) {
        const old = OLD.includes(id), lab = tag + ' / ' + NAMES[id];
        await openByTile(A, id);
        const r = await ev(READY);
        if (!r) { ok(false, lab + ': the ready card did not open'); continue; }
        const s = r.start, c = r.card;
        group(lab + ' / ready card', [
          [r.id === id && r.st === 'ready', 'the game that was asked for is open and ready', [r.id, r.st]],
          [r.role === 'dialog' && r.modal === 'true' && !!r.rootLab && r.rootLab.indexOf(NAMES[id]) >= 0, 'the screen is a modal dialog named after the game', [r.role, r.modal, r.rootLab]],
          [r.h3.length > 2 && r.cardLab === r.h3, 'the card has a title and is named after it', [r.h3, r.cardLab]],
          [old || r.how > 40, 'the card says how to play (more than 40 characters)', r.how],
          [!!s && s.l >= c.l - 1 && s.r <= c.r + 1 && s.t >= c.t - 1 && s.b <= c.b + 1, '«بدء» is inside the card', [s, c]],
          [!!s && s.l >= 0 && s.r <= r.vw && s.t >= 0 && s.b <= r.vh, '«بدء» is inside the screen without scrolling', [s, r.vw, r.vh]],
          [!!s && s.r - s.l >= 44 && s.b - s.t >= 44, '«بدء» is 44 px or more in both directions', s && [s.r - s.l, s.b - s.t]],
          [r.over.length === 0, 'no text sticks out of the card on a side', r.over],
          [r.docw <= r.vw, 'the page does not scroll sideways', [r.docw, r.vw]],
          [r.cardScroll[0] <= r.cardScroll[1] + 1 || r.overflowY === 'auto' || r.overflowY === 'scroll', 'a card taller than its room scrolls', [r.cardScroll, r.overflowY]],
          [r.focusIn && !!r.focusA, 'the focus is on a key of the card', [r.focusIn, r.focusA]],
          [r.groups.every(g => g.role === 'group' && g.lab.length > 1 && g.opts.length >= 2 && g.opts.filter(o => o.on === 'true').length === 1 && g.opts.every(o => o.h >= 44 && o.w >= 44)), 'every choice is a group with a name, at least two keys of 44 px or more, and exactly one pressed', r.groups],
          [r.buttons.every(b => b.length > 0), 'every key of the card has a name', r.buttons]
        ]);
        // the real click on «بدء»: Playwright refuses when something covers it
        let started = true;
        try { await page.click('#gmv .gmv-msg [data-gmv-a="start"]', { timeout: 4000 }); } catch (e) { started = false; ok(false, lab + ': «بدء» cannot be pressed (' + String(e.message).split('\n')[0] + ')'); }
        if (!started) { await ev(() => GAMES.close()); continue; }
        await ev(() => GAMES.advance(400)); await page.waitForTimeout(60);
        const p = await ev(PLAY);
        group(lab + ' / playing', [
          [p.st === 'play' && p.msgHidden === true, 'the game runs and the card is gone', [p.st, p.msgHidden]],
          [p.fld.r - p.fld.l >= 150 && p.fld.b - p.fld.t >= 140, 'the field is at least 150 × 140 px', [p.fld.r - p.fld.l, p.fld.b - p.fld.t]],
          [old || p.hud.length >= 2, 'the numbers above the field (two or more)', p.hud.length],
          [p.hud.every(x => x.lab.length > 0 && (old || x.val.length > 0) && !x.clip && x.w >= 40), 'every number has its name, a value (the tries of «صناديق التمر» are little pictures), is not cut and is 40 px or more wide', p.hud],
          [old || p.cv === null || (p.cv.w >= 120 && p.cv.h >= 120 && p.cvIn), 'the picture is at least 120 × 120 px and inside the field', [p.cv, p.cvIn]],
          [p.cv === null || p.colors >= 3, 'the picture is not blank (three colours or more)', p.colors],
          [p.ctls.every(k => k.name.length > 0), 'every control has a name', p.ctls.map(k => k.name)],
          [p.ctls.every(k => k.w >= 44 && k.h >= 44), 'every control is 44 px or more in both directions', p.ctls.filter(k => k.w < 44 || k.h < 44)],
          [p.ctls.every(k => k.inView), 'every control is inside the screen', p.ctls.filter(k => !k.inView)],
          [p.ctls.every(k => k.touch === 'none' || k.touch === 'manipulation'), 'the controls do not scroll or zoom the page when touched', p.ctls.map(k => k.touch)],
          [p.inter <= 4, 'the controls do not lie over the field', p.inter],
          [p.docw <= p.vw, 'the page does not scroll sideways', [p.docw, p.vw]]
        ]);
        // pause and resume with the real keys; the numbers stand still while the game waits
        const hud0 = await ev(HUDTXT);
        await page.click('#gmv [data-gmv-a="pause"]'); await page.waitForTimeout(80);
        const pz = await ev(() => { const v = GAMES.live(); return { st: v.st, h3: (document.querySelector('#gmv .gmv-card h3') || {}).textContent, btns: [...document.querySelectorAll('#gmv .gmv-card button')].map(b => b.textContent.trim()), hidden: document.querySelector('#gmv .gmv-msg').hidden }; });
        await ev(() => GAMES.advance(2500));
        const hud1 = await ev(HUDTXT);
        group(lab + ' / pause', [
          [pz.st === 'pause' && !pz.hidden && pz.h3 === 'إيقاف مؤقت', 'the pause key stops the game and shows the pause card', pz],
          [pz.btns.join() === 'استئناف,إعادة,خروج', 'the pause card has «استئناف», «إعادة», «خروج»', pz.btns],
          [hud0 === hud1, 'the numbers stand still while paused', [hud0, hud1]]
        ]);
        await page.click('#gmv [data-gmv-a="resume"]'); await page.waitForTimeout(60);
        const rs = await ev(() => GAMES.live().st);
        await page.keyboard.press('Escape'); await page.waitForTimeout(60);
        const es = await ev(() => GAMES.live().st);
        await page.keyboard.press('Escape'); await page.waitForTimeout(60);
        const es2 = await ev(() => GAMES.live().st);
        // the phone's back key: the first press pauses, the next one leaves
        const b1 = await ev(() => { const r = window.spBack(); return [r, GAMES.live() && GAMES.live().st]; });
        const b2 = await ev(() => { const r = window.spBack(); return [r, GAMES.live() && GAMES.live().st]; });
        const gone = await ev(() => ({ root: !!document.getElementById('gmv'), live: !!GAMES.live() }));
        const foc = await ev(() => { const a = document.activeElement; return a ? (a.getAttribute && a.getAttribute('data-gm')) || a.tagName : null; });
        group(lab + ' / keys', [
          [rs === 'play', '«استئناف» goes on playing', rs],
          [es === 'pause' && es2 === 'play', 'the Escape key pauses and the next one goes on', [es, es2]],
          [b1[0] === true && b1[1] === 'pause', 'the first press of the phone\'s back key pauses', b1],
          [b2[0] === true && b2[1] === null && !gone.root && !gone.live, 'the second press leaves the game and takes the screen away', [b2, gone]],
          [foc === id, 'the focus goes back to the tile of the game after leaving', foc]
        ]);
        // leaving by the «خروج» key of the ready card
        await openByTile(A, id);
        await page.click('#gmv .gmv-msg [data-gmv-a="exit"]'); await page.waitForTimeout(120);
        ok(await ev(() => !document.getElementById('gmv') && !GAMES.live()), lab + ': «خروج» on the ready card leaves');
      }
      ok(A.errs.length === 0, tag + ': no errors, dialogs or network requests', A.errs.slice(0, 3));
      await A.ctx.close();
    }
  }

  // ---------- 3. the monkey pass ----------
  if (!SKIP.includes('monkey')) {
    for (const [w, h] of [[390, 844], [667, 375]].filter(s => SIZES.some(z => z[0] === s[0] && z[1] === s[1]) || process.env.SIZES === undefined)) {
      console.log('\n== 3. random play on ' + w + 'x' + h);
      const A = await mk({ vp: { width: w, height: h } }); await A.boot();
      for (const id of IDS) {
        const m = await A.ev(MONKEY, [id, 160, 1234567 + id.length * 17]);
        const n = Object.keys(m.acts).reduce((s, k) => s + m.acts[k], 0);
        group(w + 'x' + h + ' / ' + NAMES[id] + ' / random play', [
          [m.bad.length === 0, 'numbers stay numbers, the picture stays inside the field, the game stays open', m.bad],
          [n >= 60, 'at least 60 random actions were made', m.acts],
          [m.last === 'play' || m.last === 'over' || m.last === 'pause' || m.last === 'ready', 'the game ends in a known state', m.last]
        ]);
        await A.page.waitForTimeout(40);
      }
      ok(A.errs.length === 0, w + 'x' + h + ': no errors, dialogs or network requests during the random play', A.errs.slice(0, 3));
      await A.ctx.close();
    }
  }

  // ---------- 4. tones, reduced motion, hidden page ----------
  if (!SKIP.includes('tones')) {
    console.log('\n== 4. tones, reduced motion, a hidden page');
    const A = await mk({ audio: true }); await A.boot();
    const { page, ev } = A;
    for (const id of IDS) { await ev(MONKEY, [id, 40, 777 + id.length]); }
    ok(await ev(() => window.__ac === 0 && window.__osc === 0), 'with the tones off no sound context is made by any game (' + IDS.length + ' games played)');
    await ev(() => { go('g-games'); }); await page.waitForTimeout(200);
    await page.click('#gmsnd'); await page.waitForTimeout(120);
    ok(await ev(() => D.gm && D.gm.snd === 1), 'the tones switch is on');
    const per = {};
    for (const id of IDS) { const o0 = await ev(() => window.__osc); await ev(MONKEY, [id, 80, 4242 + id.length]); per[id] = (await ev(() => window.__osc)) - o0; }
    ok(Object.values(per).reduce((s, x) => s + x, 0) > 0 && await ev(() => window.__ac > 0), 'with the tones on the games make sounds', per);
    console.log('     (oscillators per game: ' + JSON.stringify(per) + ')');
    const sil = IDS.filter(id => !per[id]);
    ok(sil.length <= 3, 'at most three games stay silent in a short random play', sil);
    ok(A.errs.length === 0, 'no errors while the sounds play', A.errs.slice(0, 3));
    await A.ctx.close();

    const R = await mk({ reduced: true }); await R.boot();
    const rm = [];
    for (const id of IDS) { rm.push(await R.ev(MONKEY, [id, 50, 99 + id.length])); }
    ok(rm.every(m => m.bad.length === 0), 'with reduced motion every game plays through random touches without trouble', rm.map(m => m.bad));
    ok(await R.ev(() => { GAMES.open('soccer', { seed: 3 }); const rmv = GAMES.live().rm; GAMES.close(); return rmv; }) === true, 'the host knows that motion is reduced');
    ok(R.errs.length === 0, 'no errors with reduced motion', R.errs.slice(0, 3));
    await R.ctx.close();

    const V = await mk(); await V.boot();
    const hid = [];
    for (const id of IDS) {
      hid.push(await V.ev(id => {
        GAMES.open(id, { seed: 3 }); GAMES.start(); GAMES.advance(300);
        Object.defineProperty(document, 'hidden', { value: true, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        const st = GAMES.live().st;
        delete document.hidden; delete document.visibilityState;
        GAMES.start && GAMES.resume(); const st2 = GAMES.live().st; GAMES.close();
        return [id, st, st2];
      }, id));
    }
    ok(hid.every(x => x[1] === 'pause' && x[2] === 'play'), 'a page that goes out of sight pauses every game, and «استئناف» goes on', hid);
    ok(V.errs.length === 0, 'no errors when the page is hidden', V.errs.slice(0, 3));
    await V.ctx.close();
  }

  // ---------- 5. the choices are kept, damaged saved values ----------
  if (!SKIP.includes('persist')) {
    console.log('\n== 5. choices and saved values');
    const A = await mk(); await A.boot();
    const { page, ev } = A;
    const changed = {};
    for (const id of IDS) {
      if (OLD.includes(id)) continue;
      await openByTile(A, id);
      const before = await ev(() => JSON.stringify((D.gm && D.gm.b) || {}));
      const readGroups = () => [...document.querySelectorAll('#gmv .gmp-pk')].map(g => [...g.querySelectorAll('button.gmp-op')].map(o => [o.getAttribute('data-gmv-p'), o.getAttribute('data-v'), o.getAttribute('aria-pressed')]));
      const want = [];
      for (let gi = 0; ; gi++) {   // the groups are read again after every press: one choice can show or hide the next (the computer's level only matters against the computer)
        const gs = await ev(readGroups);
        if (gi >= gs.length) break;
        const g = gs[gi], cur = g.findIndex(o => o[2] === 'true'), pick = g[cur === g.length - 1 ? 0 : g.length - 1];
        await page.click('#gmv .gmp-op[data-gmv-p="' + pick[0] + '"][data-v="' + pick[1] + '"]'); await page.waitForTimeout(60);
        want.push(pick);
      }
      // the choices move the card (the how-to text and later groups may change): read the pressed keys again
      const pressed = await ev(() => [...document.querySelectorAll('#gmv .gmp-op[aria-pressed="true"]')].map(o => o.getAttribute('data-gmv-p') + '=' + o.getAttribute('data-v')));
      const after = await ev(() => JSON.stringify((D.gm && D.gm.b) || {}));
      changed[id] = { want: want.map(x => x[0] + '=' + x[1]), pressed, saved: before !== after };
      await ev(() => GAMES.close());
      await openByTile(A, id);
      const again = await ev(() => [...document.querySelectorAll('#gmv .gmp-op[aria-pressed="true"]')].map(o => o.getAttribute('data-gmv-p') + '=' + o.getAttribute('data-v')));
      changed[id].again = again;
      await ev(() => GAMES.close());
    }
    ok(IDS.filter(id => !OLD.includes(id)).every(id => changed[id].want.every(x => changed[id].pressed.indexOf(x) >= 0) && (changed[id].want.length === 0 || changed[id].saved) && changed[id].again.join() === changed[id].pressed.join()), 'every choice that is pressed shows as pressed, is saved, and is still there when the game is opened again (a game with no choice, like «الشفرة», has nothing to save)', changed);
    const keys = await ev(() => Object.keys(D.gm.b));
    ok(keys.length <= 96 && keys.every(k => /^[a-z][a-z0-9]{0,15}$/.test(k)) && await ev(() => Object.values(D.gm.b).every(v => Number.isInteger(v) && v >= 0 && v <= 999999)), 'the saved values stay inside the rules: at most 96 keys, plain names, whole numbers from 0 to 999999', keys);
    const db = await ev(() => { save(); return sessionStorage.getItem('__fakedb'); });
    const B = await mk({ db }); await B.boot();
    const rl = [];
    for (const id of IDS.filter(i => !OLD.includes(i))) {
      await openByTile(B, id);
      rl.push([id, (await B.ev(() => [...document.querySelectorAll('#gmv .gmp-op[aria-pressed="true"]')].map(o => o.getAttribute('data-gmv-p') + '=' + o.getAttribute('data-v')))).join() === changed[id].pressed.join()]);
      await B.ev(() => GAMES.close());
    }
    ok(rl.every(x => x[1]), 'after the page is opened again every game still has the choices it was left with', rl.filter(x => !x[1]));
    ok(B.errs.length === 0, 'no errors after reopening the page', B.errs.slice(0, 3));
    // damaged values: every saved key gets something wrong, each game must open, show one pressed key per choice and say nothing odd on its tile
    const bad = [undefined, 'x', -5, 1e12, NaN, null, '<img src=x onerror=alert(1)>', {}, [], 3.7];
    const dres = [];
    for (let i = 0; i < bad.length; i++) {
      await B.ev(([keys, v]) => { D.gm = D.gm || {}; D.gm.b = {}; keys.forEach(k => { D.gm.b[k] = v; }); D.gm.s = v; D.gm.c = v; go('g-games'); }, [keys, bad[i]]);
      await B.page.waitForTimeout(120);
      const txt = await B.ev(() => [...document.querySelectorAll('[data-gmb]')].map(e => e.textContent).join('|') + '#' + GAMES.summary());
      const o = [];
      for (const id of IDS) {
        await openByTile(B, id);
        o.push(await B.ev(() => { const gs = [...document.querySelectorAll('#gmv .gmp-pk')]; return gs.every(g => g.querySelectorAll('button.gmp-op[aria-pressed="true"]').length === 1) && !!GAMES.live(); }));
        await B.ev(() => GAMES.close());
      }
      dres.push([String(bad[i]).slice(0, 12), !/NaN|undefined|null|Infinity|\[object|<img/.test(txt), o.every(Boolean)]);
    }
    ok(dres.every(x => x[1] && x[2]), 'damaged saved values (text, negative, huge, NaN, null, a tag, an object, a fraction) neither break a game nor show up as odd words on a tile', dres.filter(x => !(x[1] && x[2])));
    ok(B.errs.length === 0, 'no errors with damaged values', B.errs.slice(0, 3));
    await B.ctx.close();
    await A.ctx.close();
  }

  // ---------- 6. nothing is left behind ----------
  if (!SKIP.includes('leaks')) {
    console.log('\n== 6. nothing is left behind');
    const A = await mk(); await A.boot();
    const { page, ev } = A;
    await live(page);
    await ev(() => { window.__rafN = 0; const o = window.requestAnimationFrame; window.requestAnimationFrame = function (f) { window.__rafN++; return o.call(window, f); }; });
    await page.waitForTimeout(500);
    const n0 = await ev(() => window.__rafN); await page.waitForTimeout(500); const base = (await ev(() => window.__rafN)) - n0;
    const res = [];
    for (const id of IDS) {
      await openByTile(A, id);
      await page.click('#gmv .gmv-msg [data-gmv-a="start"]'); await page.waitForTimeout(450);
      const running = await ev(() => window.__rafN); await page.waitForTimeout(250); const run = (await ev(() => window.__rafN)) - running;
      await ev(() => GAMES.close()); await page.waitForTimeout(200);
      const c0 = await ev(() => window.__rafN); await page.waitForTimeout(500); const idle = (await ev(() => window.__rafN)) - c0;
      // keys and touches after the game is gone must do nothing (and fail nothing)
      await ev(() => { ['ArrowLeft', 'Space', 'Enter', 'Escape', 'KeyP'].forEach(c => document.dispatchEvent(new KeyboardEvent('keydown', { code: c, key: c, bubbles: true }))); document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 5, bubbles: true, clientX: 50, clientY: 50 })); });
      res.push({ id, run, idle, gone: await ev(() => !document.getElementById('gmv') && !GAMES.live()) });
    }
    console.log('     (frames in a quarter of a second while a game runs / in half a second after it is closed, page without a game: ' + base + ' in half a second)');
    ok(res.every(r => r.run >= 5), 'a running game asks for frames (five or more in a quarter of a second)', res.filter(r => r.run < 5));
    ok(res.every(r => r.idle <= base + 1), 'after a game is closed it asks for no more frames than the page does without a game', { base, res: res.filter(r => r.idle > base + 1) });
    ok(res.every(r => r.gone), 'a closed game takes its screen with it');
    ok(await ev(() => document.querySelectorAll('#gmv').length === 0 && document.querySelectorAll('.gmv').length === 0), 'no game screen is left in the page');
    ok(A.errs.length === 0, 'no errors, dialogs or network requests anywhere in this block', A.errs.slice(0, 3));
    await A.ctx.close();
  }

  await br.close();
  console.log('\ngames-all.ui: ' + passes + ' passed, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
