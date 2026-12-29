/* games-waves-core.js (1.23.0): the rules of «الموجات», the wave shooter behind Settings → ألعاب.
   Plain logic only: no page, no storage, no clock, and no random number except the seeded one from games-core.js (this file loads after it), so the same seed always gives the same
   game (tests/games-waves.test.js plays whole games with bots in Node). games-waves.js draws it and reads the touch and the keys.
   A small ship at the bottom moves left and right and fires by itself. Waves of shapes come down from the top: drifters that swing from side to side, divers that hover and then
   dive at where the ship was, and shields that take several hits. Every 5th wave is a boss (a big shape with a bar of health that fires three at a time). Shapes shoot back,
   the ship has three lives and is safe for a moment after a hit, and a destroyed shape sometimes leaves a pickup that doubles the shot for a while.
   Three levels (how fast the shapes move, how long they wait between shots, how much health a shield and a boss have): WV.LEVELS.
   Our own rules, names and numbers. Nothing here reads or writes D. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;

  var WV = G.waves = {
    W: 128, H: 176,   /* the field in game pixels (games-waves.js draws 128 x 176) */
    SHIPW: 9, SHIPH: 6, SHIPY: 160,
    SPEED: 78,        /* pixels a second with the arrow keys or the arrow buttons */
    REACH: 170,       /* the most a finger can pull the ship in a second */
    LIVES: 3,
    FIRE: 0.26,       /* seconds between volleys */
    SHOT: 150,        /* the speed of a shot of the ship (upwards) */
    ESHOT: 58,        /* the speed of a shot of a shape (downwards) */
    DOUBLE: 9,        /* seconds a double shot lasts */
    SAFE: 1.6,        /* seconds the ship is safe after a hit */
    FIRST: 0.8,       /* seconds before the first wave */
    GAP: 1.4,         /* seconds between a cleared wave and the next */
    BOSS_EVERY: 5,
    BONUS: 50,        /* times the number of the wave, for clearing it */
    DROP: 0.1,        /* the chance that a destroyed drifter or diver leaves a pickup */
    SHIELD_DROP: 0.3,
    PICK_V: 32,       /* how fast a pickup falls */
    SIZE: { drifter: [7, 7], diver: [7, 7], shield: [9, 8], boss: [24, 12] },
    POINTS: { drifter: 10, diver: 20, shield: 40, boss: 500 },
    LEVELS: [
      { spd: 0.85, fire: 1.4, hp: 0 },
      { spd: 1, fire: 1, hp: 0 },
      { spd: 1.2, fire: 0.75, hp: 1 }
    ]
  };

  function level(l) { return l === 1 || l === 2 ? l : 0; }
  function clampX(x, w) { return Math.max(0, Math.min(WV.W - w, x)); }
  function pos(rnd, w) { return 4 + Math.floor(rnd() * (WV.W - w - 8 + 1)); }
  function hit(ax, ay, aw, ah, bx, by, bw, bh) { return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by; }

  /* what comes in wave n: a list of { t: seconds after the start of the wave, k: the kind, x: the left edge }, in the order of t */
  WV.plan = function (n, rnd) {
    var out = [], i, cnt, gap, k;
    if (n % WV.BOSS_EVERY === 0) {
      out.push({ t: 0.5, k: 'boss', x: Math.floor((WV.W - WV.SIZE.boss[0]) / 2) });
      cnt = Math.min(8, 2 + n / WV.BOSS_EVERY);
      for (i = 0; i < cnt; i++) out.push({ t: 3 + i * 3.2, k: 'drifter', x: pos(rnd, WV.SIZE.drifter[0]) });
      return out;
    }
    cnt = Math.min(16, 4 + n * 2);
    gap = Math.max(0.45, 0.95 - n * 0.05);
    for (i = 0; i < cnt; i++) {
      k = 'drifter';
      if (n >= 2 && i % 3 === 2) k = 'diver';
      if (n >= 3 && i % 5 === 4) k = 'shield';
      out.push({ t: 0.3 + i * gap, k: k, x: pos(rnd, WV.SIZE[k][0]) });
    }
    return out;
  };

  WV.create = function (seed, lv) {
    var l = level(lv), s = {
      seed: seed >>> 0, level: l, rnd: G.rng(seed), t: 0, score: 0, lives: WV.LIVES, wave: 0, over: false, gap: WV.FIRST, clock: 0, q: [],
      ship: { x: Math.floor((WV.W - WV.SHIPW) / 2), w: WV.SHIPW, h: WV.SHIPH, y: WV.SHIPY, inv: 0, dbl: 0, cd: 0.1 },
      shots: [], eshots: [], foes: [], picks: [], ev: []
    };
    return s;
  };

  function fireIn(s, k) {
    var L = WV.LEVELS[s.level], r = s.rnd();
    return (k === 'boss' ? 1.3 : k === 'shield' ? 1.6 + 1.6 * r : 2 + 2.2 * r) * L.fire;
  }

  function spawn(s, e) {
    var sz = WV.SIZE[e.k], L = WV.LEVELS[s.level], f = { k: e.k, x: e.x, x0: e.x, y: -sz[1], w: sz[0], h: sz[1], hp: 1, max: 1, ph: s.rnd() * 6.28, t: 0, st: 0, flash: 0, vx: 0, wait: 0, fire: 1e9 };
    if (e.k === 'shield') f.hp = f.max = 3 + L.hp;
    if (e.k === 'boss') { f.hp = f.max = 24 + 8 * (s.wave / WV.BOSS_EVERY - 1) + 6 * L.hp; f.vx = 26 * L.spd; }
    if (e.k === 'diver') f.wait = 0.9 + s.rnd() * 0.8;
    if (e.k !== 'diver') f.fire = fireIn(s, e.k);
    s.foes.push(f);
  }

  /* a shape of kind k with its left edge at x, put at the top (for the waves, and for the tests) */
  WV.spawn = function (s, k, x) { spawn(s, { k: k, x: x }); return s.foes[s.foes.length - 1]; };

  function shoot(s, f) {
    var x = f.x + f.w / 2 - 1, y = f.y + f.h;
    s.eshots.push({ x: x, y: y, vx: 0, vy: WV.ESHOT });
    if (f.k === 'boss') { s.eshots.push({ x: x, y: y, vx: -18, vy: WV.ESHOT }); s.eshots.push({ x: x, y: y, vx: 18, vy: WV.ESHOT }); }
  }

  function moveFoe(s, f, dt) {
    var L = WV.LEVELS[s.level], k = f.k, sh = s.ship, tx;
    f.t += dt;
    if (f.flash > 0) f.flash -= dt;
    if (k === 'drifter') {
      f.y += 14 * L.spd * dt; f.x = clampX(f.x0 + Math.sin(f.t * 1.8 + f.ph) * 14, f.w);
    } else if (k === 'shield') {
      f.y += 8 * L.spd * dt; f.x = clampX(f.x0 + Math.sin(f.t * 1.2 + f.ph) * 10, f.w);
    } else if (k === 'diver') {
      if (f.st === 0) {
        if (f.y < 10) f.y += 40 * dt;
        else {
          f.wait -= dt;
          if (f.wait <= 0) { f.st = 1; tx = sh.x + sh.w / 2 - f.w / 2; f.vx = Math.max(-30, Math.min(30, (tx - f.x) * 0.45)); }
        }
      } else { f.y += 72 * L.spd * dt; f.x = clampX(f.x + f.vx * dt, f.w); }
    } else {
      if (f.y < 14) f.y += 30 * dt;
      f.x += f.vx * dt;
      if (f.x < 4) { f.x = 4; f.vx = Math.abs(f.vx); }
      if (f.x > WV.W - f.w - 4) { f.x = WV.W - f.w - 4; f.vx = -Math.abs(f.vx); }
    }
    if (f.fire < 1e8 && f.y > 0 && f.y < 120) {
      f.fire -= dt;
      if (f.fire <= 0) { shoot(s, f); f.fire = fireIn(s, k); }
    }
  }

  function hurt(s) {
    var sh = s.ship;
    if (sh.inv > 0 || s.over) return;
    s.lives--; sh.inv = WV.SAFE; sh.dbl = 0; s.eshots = [];
    s.ev.push('hit');
    if (s.lives <= 0) { s.over = true; s.ev.push('over'); }
  }

  function kill(s, f) {
    var chance;
    s.score += WV.POINTS[f.k];
    s.ev.push(f.k === 'boss' ? 'bosskill' : 'kill');
    if (f.k === 'boss') return;
    chance = f.k === 'shield' ? WV.SHIELD_DROP : WV.DROP;
    if (s.rnd() < chance) s.picks.push({ x: f.x + f.w / 2 - 3, y: f.y, w: 7, h: 7 });
  }

  function volley(s) {
    var sh = s.ship;
    if (sh.dbl > 0) { s.shots.push({ x: sh.x + 1, y: sh.y - 2 }); s.shots.push({ x: sh.x + sh.w - 3, y: sh.y - 2 }); }
    else s.shots.push({ x: sh.x + Math.floor(sh.w / 2) - 1, y: sh.y - 2 });
    s.ev.push('shot');
  }

  function moveShip(s, dt, inp) {
    var sh = s.ship, d = 0, to;
    if (inp && typeof inp.aim === 'number' && inp.aim === inp.aim) {
      to = inp.aim - (sh.x + sh.w / 2);
      d = Math.max(-WV.REACH * dt, Math.min(WV.REACH * dt, to));
    } else if (inp && (inp.dir === 1 || inp.dir === -1)) d = inp.dir * WV.SPEED * dt;
    sh.x = clampX(sh.x + d, sh.w);
  }

  function waves(s, dt) {
    if (s.gap > 0) {
      s.gap -= dt;
      if (s.gap > 0) return;
      s.wave++; s.q = WV.plan(s.wave, s.rnd); s.clock = 0;
      s.ev.push('wave');
      if (s.wave % WV.BOSS_EVERY === 0) s.ev.push('boss');
      return;
    }
    s.clock += dt;
    while (s.q.length && s.q[0].t <= s.clock) spawn(s, s.q.shift());
    if (!s.q.length && !s.foes.length) { s.score += WV.BONUS * s.wave; s.ev.push('clear'); s.gap = WV.GAP; }
  }

  function tick(s, dt, inp) {
    var sh = s.ship, i, j, m, f, b, keep;
    s.t += dt;
    moveShip(s, dt, inp);
    if (sh.inv > 0) sh.inv -= dt;
    if (sh.dbl > 0) sh.dbl -= dt;
    sh.cd -= dt;
    if (sh.cd <= 0) { volley(s); sh.cd += WV.FIRE; }
    waves(s, dt);
    for (i = 0; i < s.foes.length; i++) moveFoe(s, s.foes[i], dt);
    for (i = 0; i < s.shots.length; i++) s.shots[i].y -= WV.SHOT * dt;
    for (i = 0; i < s.eshots.length; i++) { b = s.eshots[i]; b.x += b.vx * dt; b.y += b.vy * dt; }
    for (i = 0; i < s.picks.length; i++) s.picks[i].y += WV.PICK_V * dt;
    /* the shots of the ship against the shapes (a shot hits one shape) */
    keep = [];
    for (i = 0; i < s.shots.length; i++) {
      b = s.shots[i]; j = -1;
      for (m = 0; m < s.foes.length; m++) if (hit(b.x, b.y, 2, 4, s.foes[m].x, s.foes[m].y, s.foes[m].w, s.foes[m].h)) { j = m; break; }
      if (j < 0) { if (b.y > -6) keep.push(b); continue; }
      f = s.foes[j]; f.hp--;
      if (f.hp <= 0) { s.foes.splice(j, 1); kill(s, f); } else { f.flash = 0.1; s.ev.push('hurt'); }
    }
    s.shots = keep;
    /* the shapes and their shots against the ship */
    if (sh.inv <= 0 && !s.over) {
      for (i = 0; i < s.eshots.length; i++) if (hit(s.eshots[i].x, s.eshots[i].y, 2, 4, sh.x, sh.y, sh.w, sh.h)) { hurt(s); break; }
      for (i = 0; i < s.foes.length; i++) {
        f = s.foes[i];
        if (hit(f.x, f.y, f.w, f.h, sh.x, sh.y, sh.w, sh.h)) { if (f.k !== 'boss') { s.foes.splice(i, 1); s.ev.push('crash'); } hurt(s); break; }
      }
    }
    keep = [];
    for (i = 0; i < s.picks.length; i++) {
      b = s.picks[i];
      if (hit(b.x, b.y, b.w, b.h, sh.x, sh.y, sh.w, sh.h)) { sh.dbl = WV.DOUBLE; s.ev.push('pick'); } else if (b.y < WV.H) keep.push(b);
    }
    s.picks = keep;
    s.eshots = s.eshots.filter(function (e) { return e.y < WV.H && e.x > -4 && e.x < WV.W + 4; });
    s.foes = s.foes.filter(function (e) { return e.y < WV.H; });
  }

  /* move the game on by dt seconds (in small steps, whatever dt is); inp = { aim: the x the ship's middle is pulled to (or null), dir: -1, 0 or 1 } */
  WV.step = function (s, dt, inp) {
    var d;
    if (s.over || typeof dt !== 'number' || dt === Infinity) return;
    if (dt > 1) dt = 1;
    while (dt > 0 && !s.over) { d = Math.min(dt, 1 / 30); tick(s, d, inp); dt -= d; }
  };

  WV.score = function (s) { return s.score; };
})(typeof window !== 'undefined' ? window : this);
