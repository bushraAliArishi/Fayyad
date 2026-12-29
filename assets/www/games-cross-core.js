/* games-cross-core.js (1.23.0): the rules of «العبور», the crossing game behind Settings → ألعاب.
   Plain logic only: no page, no storage, no clock, and no random number except the seeded one from games-core.js (this file loads after it), so the same seed always gives the same
   game (tests/games-cross.test.js plays whole games with a bot in Node). games-cross.js draws it and reads the touch and the keys.
   A small traveller starts at the bottom of a field of 9 x 12 cells and has to reach the top: first a road with cars and trucks (touching one costs a life), then a strip of safe ground,
   then a wadi where the only way across is to hop from one floating plank to the next (the water costs a life, and so does being carried off the side of the field). Each hop moves one
   cell. The time for one crossing is limited. Every new cell nearer to the top gives points, every crossing gives a bonus, and the next crossing has a new layout and is a little faster.
   Three levels (speed, how crowded the road is, which planks, the time for a crossing): CR.LEVELS.
   Our own rules, names and numbers. Nothing here reads or writes D. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;

  var CR = G.cross = {
    COLS: 9, ROWS: 12,
    P: 15, M: 3,             /* a lane loops over P cells: the 9 of the field and 3 more on each side, so that everything leaves and comes in unseen */
    START: 11, MID: 5, GOAL: 0,
    WATER: [1, 4], ROAD: [6, 10],
    LIVES: 3,
    HOP: 0.12,               /* seconds before the next hop is allowed */
    REST: 0.4,               /* the same after a life is lost */
    GAP_ROAD: 1.8, GAP_WATER: 1.0, JITTER: 1.5,
    STEP: 10,                /* points for each row nearer to the top than ever before in this try */
    BONUS: 100,              /* for a crossing, plus a point for each whole second that was left */
    GROWTH: 0.07, MAXGROW: 10,   /* every crossing makes the lanes 7 per cent faster, ten times at the most */
    HIT: [0.12, 0.88],       /* the part of its cell the traveller fills, for the cars */
    EDGE: [-0.45, 8.45],     /* how far a plank may carry it before it is lost */
    /* the three kinds of planks: [how many in a lane, how long]; LEVELS[l].planks gives the weight of each kind at level l */
    PLANKS: [[3, 4], [3, 3], [2, 4]],
    LEVELS: [
      { spd: 0.8, dens: 0.3, time: 60, planks: [6, 4, 0] },
      { spd: 1, dens: 0.6, time: 45, planks: [3, 5, 2] },
      { spd: 1.25, dens: 0.9, time: 35, planks: [0, 3, 7] }
    ]
  };

  function level(l) { return l === 1 || l === 2 ? l : 0; }
  function mod(a, p) { var r = a % p; return r < 0 ? r + p : r; }

  /* the cars or planks of lane r at time t (default: now): their left edges (the field is 0..9) and lengths */
  CR.items = function (s, r, t) {
    var L = s.lanes[r], out = [], i, x;
    if (!L) return out;   /* safe ground has n = 0: nothing on it */
    if (t === undefined) t = s.t;
    for (i = 0; i < L.n; i++) {
      x = mod(L.a[i] + L.dir * L.v * t, CR.P) - CR.M;
      out.push({ x: x, len: L.len });
      if (x + L.len - CR.P > 0) out.push({ x: x - CR.P, len: L.len });   /* a long plank that leaves on the right is already coming in on the left: the same plank, 15 cells back */
    }
    return out;
  };

  function lane(s, r) {
    var L = CR.LEVELS[s.level], rnd = s.rnd, sp = L.spd * (1 + CR.GROWTH * Math.min(s.crossings, CR.MAXGROW));
    var dir = (r % 2 ? 1 : -1) * s.flip, o, len, n, gap, slack, jr, i, a = [], x, k, tot;
    if (r === CR.GOAL || r === CR.MID || r === CR.START) return { k: 'safe', dir: 0, v: 0, len: 0, n: 0, a: [] };
    if (r >= CR.ROAD[0] && r <= CR.ROAD[1]) {
      len = rnd() < 0.35 ? 3 : 2;
      n = Math.max(1, Math.floor(CR.P / (len + CR.GAP_ROAD)) - (rnd() < L.dens ? 0 : 1));
      gap = CR.GAP_ROAD;
      o = { k: 'road', dir: dir, v: (2 + rnd() * 2.2) * sp };
    } else {
      tot = L.planks[0] + L.planks[1] + L.planks[2]; x = rnd() * tot; k = 0;
      while (k < 2 && x >= L.planks[k]) { x -= L.planks[k]; k++; }
      n = CR.PLANKS[k][0]; len = CR.PLANKS[k][1];
      gap = CR.GAP_WATER;
      o = { k: 'water', dir: dir, v: (1.1 + rnd() * 1.4) * sp };
    }
    slack = CR.P / n - len;
    jr = Math.min(Math.max(0, slack - gap), CR.JITTER);
    for (i = 0; i < n; i++) a.push(i * CR.P / n + rnd() * jr);
    o.len = len; o.n = n; o.a = a;
    return o;
  }

  function reset(s) {
    s.p = { x: 4, r: CR.START, cd: CR.REST };
    s.best = CR.START;
    s.timer = CR.LEVELS[s.level].time;
  }

  /* a new layout (and the traveller back at the start) */
  function round(s) {
    var r;
    s.flip = s.rnd() < 0.5 ? 1 : -1;
    s.lanes = [];
    for (r = 0; r < CR.ROWS; r++) s.lanes.push(lane(s, r));
    reset(s);
  }

  CR.create = function (seed, lv) {
    var l = level(lv), s = { seed: seed >>> 0, level: l, rnd: G.rng(seed), t: 0, lives: CR.LIVES, score: 0, crossings: 0, over: false, ev: [], last: null, lanes: [], p: null, best: CR.START, timer: 0, flip: 1 };
    round(s);
    s.p.cd = 0;
    return s;
  };

  function die(s, why) {
    s.last = { x: s.p.x, r: s.p.r, why: why };
    s.lives--; s.ev.push('die');
    if (s.lives <= 0) { s.over = true; s.ev.push('over'); return; }
    reset(s);
  }

  function tick(s, dt) {
    var p = s.p, L = s.lanes[p.r], items, i, it, on = false, cx, lo, hi;
    s.t += dt; s.timer -= dt;
    if (p.cd > 0) p.cd -= dt;
    if (L.k === 'water') {
      cx = p.x + 0.5; items = CR.items(s, p.r);
      for (i = 0; i < items.length; i++) { it = items[i]; if (cx >= it.x && cx <= it.x + it.len) on = true; }
      if (!on) { die(s, 'water'); return; }
      p.x += L.dir * L.v * dt;
      if (p.x < CR.EDGE[0] || p.x > CR.EDGE[1]) { die(s, 'edge'); return; }
    } else if (L.k === 'road') {
      lo = p.x + CR.HIT[0]; hi = p.x + CR.HIT[1]; items = CR.items(s, p.r);
      for (i = 0; i < items.length; i++) { it = items[i]; if (lo < it.x + it.len && hi > it.x) { die(s, 'crash'); return; } }
    }
    if (s.timer <= 0) die(s, 'time');
  }

  /* move the game on by dt seconds (in small steps, whatever dt is) */
  CR.step = function (s, dt) {
    var d;
    if (s.over || typeof dt !== 'number' || dt === Infinity) return;
    if (dt > 1) dt = 1;
    while (dt > 0 && !s.over) { d = Math.min(dt, 1 / 30); tick(s, d); dt -= d; }
  };

  /* hop one cell: dc = -1 or 1 sideways, dr = -1 (towards the top) or 1 (back). false when nothing happened */
  CR.hop = function (s, dc, dr) {
    var p = s.p, nr, nx;
    if (s.over || p.cd > 0) return false;
    if (!((dc === 0 && (dr === 1 || dr === -1)) || (dr === 0 && (dc === 1 || dc === -1)))) return false;
    nr = p.r + dr; nx = p.x + dc;
    if (nr < CR.GOAL || nr > CR.START) return false;
    if (dc !== 0 && (nx < 0 || nx > CR.COLS - 1)) return false;   /* sideways: not out of the field (a hop up or down always works, a plank may have carried the traveller a little past the side) */
    if (s.lanes[nr].k !== 'water') nx = Math.max(0, Math.min(CR.COLS - 1, Math.round(nx)));   /* on land the traveller stands in the middle of a cell */
    p.x = nx; p.r = nr; p.cd = CR.HOP;
    s.ev.push('hop');
    if (nr < s.best) { s.best = nr; s.score += CR.STEP; s.ev.push('ahead'); }
    if (nr === CR.GOAL) {
      s.last = { x: nx, r: nr, why: 'cross' };
      s.score += CR.BONUS + Math.max(0, Math.floor(s.timer));
      s.crossings++; s.ev.push('cross');
      round(s);
    }
    return true;
  };

  CR.score = function (s) { return s.score; };
})(typeof window !== 'undefined' ? window : this);
