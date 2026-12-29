/* games-rocks-core.js (1.23.0): the rules of «الصخور», the rock-breaking game behind Settings → ألعاب.
   Plain logic only: no page, no storage, no clock, and no random number except the seeded one from games-core.js (this file loads after it), so the same seed and the same moves always give
   the same game (tests/games-rocks.test.js plays whole games with bots in Node). games-rocks.js draws it and reads the touch and the keys.
   A small ship floats in a field that has no walls (whatever leaves one side comes back on the other). Rocks drift through it. The ship fires by itself at the nearest rock that is in range;
   a rock that is hit breaks into two smaller ones (large, medium, small) and a small one is gone. The player only steers: the finger's drag (or the arrow keys) says where to go and how fast.
   A rock that touches the ship costs a life and the ship is safe for a moment. When the field is empty the next wave comes, with more large rocks, a little faster.
   s.ev lists what happened (shot, split, kill, hit, clear, wave, over) and s.bits where each rock broke (x, y, size) for the picture and the sounds; whoever reads them empties them.
   Three levels (speed, how many rocks, how long the ship is safe after a hit): RK.LEVELS.
   Our own rules, names and numbers. Nothing here reads or writes D. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;

  var RK = G.rocks = {
    W: 128, H: 176,
    SHIP_R: 3.5,
    VMAX: 58, ACC: 7,            /* the top speed of the ship; how quickly its speed follows the finger (per second) */
    FIRE: 0.45, RANGE: 80,       /* seconds between two shots; how far away a rock can be and still be shot at */
    SHOT: 120, LIFE: 0.85, SHOT_R: 1.5, MAXSHOTS: 6,
    LIVES: 3,
    FIRST: 0.6, GAP: 1.4,        /* seconds before the first wave; between a cleared wave and the next */
    KEEP: 38,                    /* a new rock never starts closer than this to the ship */
    BONUS: 50,                   /* for a cleared wave */
    GROWTH: 0.06, MAXGROW: 10,   /* each wave makes the rocks 6 per cent faster, ten times at the most */
    HIT: 0.85,                   /* the part of a rock's radius that counts when it touches the ship */
    MAXN: 9,
    RADIUS: [0, 3.5, 5.5, 9],    /* by size: 1 small, 2 medium, 3 large */
    POINTS: [0, 40, 20, 10],
    SPEED: [null, [35, 58], [25, 42], [15, 28]],   /* the speed range of a rock by size (small, medium, large) before the level and the wave change it */
    LEVELS: [
      { spd: 0.8, base: 2, safe: 2.6 },
      { spd: 1, base: 3, safe: 2.1 },
      { spd: 1.25, base: 4, safe: 1.6 }
    ]
  };

  function level(l) { return l === 1 || l === 2 ? l : 0; }
  /* the shortest way from b to a on a field with no walls (size p): between -p/2 and p/2 */
  function delta(a, b, p) { var d = a - b; if (d > p / 2) d -= p; else if (d < -p / 2) d += p; return d; }
  function wrap(v, p) { v = v % p; return v < 0 ? v + p : v; }
  RK.delta = delta;
  RK.wrap = wrap;

  /* the number of large rocks in wave n at a level */
  RK.count = function (n, lv) { return Math.min(RK.MAXN, RK.LEVELS[level(lv)].base + Math.max(1, n) - 1); };

  RK.rock = function (s, size, x, y, ang) {
    var sp = RK.SPEED[size], L = RK.LEVELS[s.level], v, r = s.rnd, grow = 1 + RK.GROWTH * Math.min(Math.max(0, s.wave - 1), RK.MAXGROW);
    v = (sp[0] + r() * (sp[1] - sp[0])) * L.spd * grow;
    return { x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, size: size, r: RK.RADIUS[size], ph: r() * 6.28, spin: (r() - 0.5) * 3 };
  };

  RK.create = function (seed, lv) {
    var l = level(lv), s = { seed: seed >>> 0, level: l, rnd: G.rng(seed), t: 0, score: 0, lives: RK.LIVES, wave: 0, over: false, live: false, gap: RK.FIRST, ev: [], bits: [],
      ship: { x: RK.W / 2, y: 100, vx: 0, vy: 0, inv: 0, cd: 0.2 }, rocks: [], shots: [] };
    return s;
  };

  /* the next wave: large rocks drifting in from the sides, none of them near the ship */
  function spawn(s) {
    var n = RK.count(s.wave, s.level), i, k, x, y, e, ok, sh = s.ship, dx, dy;
    for (i = 0; i < n; i++) {
      for (k = 0, ok = false; k < 12 && !ok; k++) {
        e = s.rnd();
        if (s.rnd() < 0.5) { x = 0; y = e * RK.H; } else { x = e * RK.W; y = 0; }   /* on the left edge or the top edge (the field has no walls: it is also the right and the bottom one) */
        dx = delta(x, sh.x, RK.W); dy = delta(y, sh.y, RK.H);
        ok = Math.sqrt(dx * dx + dy * dy) >= RK.KEEP;
      }
      if (!ok) { x = wrap(sh.x + RK.W / 2, RK.W); y = wrap(sh.y + RK.H / 2, RK.H); }
      s.rocks.push(RK.rock(s, 3, x, y, s.rnd() * 6.283));
    }
    s.live = true;
  }

  /* what comes of a rock that is hit */
  function crack(s, k, free) {
    var rk = s.rocks[k], a, i, c, base;
    s.rocks.splice(k, 1);
    s.bits.push({ x: rk.x, y: rk.y, size: rk.size });
    if (!free) s.score += RK.POINTS[rk.size];
    if (rk.size > 1) {
      base = Math.atan2(rk.vy, rk.vx);
      for (i = 0; i < 2; i++) {
        a = base + (i ? 1 : -1) * (0.45 + s.rnd() * 0.7);
        c = RK.rock(s, rk.size - 1, rk.x, rk.y, a);
        s.rocks.push(c);
      }
      s.ev.push('split');
    } else s.ev.push('kill');
  }

  function aim(s) {
    var sh = s.ship, best = null, bd = 1e9, i, rk, dx, dy, d, tt, ax, ay, m;
    for (i = 0; i < s.rocks.length; i++) {
      rk = s.rocks[i]; dx = delta(rk.x, sh.x, RK.W); dy = delta(rk.y, sh.y, RK.H); d = Math.sqrt(dx * dx + dy * dy);
      if (d <= RK.RANGE + rk.r && d < bd) { bd = d; best = { dx: dx, dy: dy, d: d, rk: rk }; }
    }
    if (!best) return null;
    tt = best.d / RK.SHOT;
    ax = best.dx + best.rk.vx * tt; ay = best.dy + best.rk.vy * tt;
    m = Math.sqrt(ax * ax + ay * ay);
    return m > 0 ? { x: ax / m, y: ay / m } : { x: 0, y: -1 };
  }

  function tick(s, dt, inp) {
    var sh = s.ship, k, j, rk, sd, dx, dy, d, tx, ty, kk, a, hit;
    s.t += dt;
    /* the ship follows the finger */
    tx = inp.dx * RK.VMAX; ty = inp.dy * RK.VMAX; kk = Math.min(1, dt * RK.ACC);
    sh.vx += (tx - sh.vx) * kk; sh.vy += (ty - sh.vy) * kk;
    sh.x = wrap(sh.x + sh.vx * dt, RK.W); sh.y = wrap(sh.y + sh.vy * dt, RK.H);
    if (sh.inv > 0) sh.inv -= dt;
    /* it fires by itself */
    if (sh.cd > 0) sh.cd -= dt;
    if (sh.cd <= 0 && s.shots.length < RK.MAXSHOTS) {
      a = aim(s);
      if (a) { s.shots.push({ x: sh.x, y: sh.y, vx: a.x * RK.SHOT, vy: a.y * RK.SHOT, t: 0 }); sh.cd = RK.FIRE; s.ev.push('shot'); }
    }
    /* things move */
    for (k = s.shots.length - 1; k >= 0; k--) {
      sd = s.shots[k]; sd.t += dt; sd.x = wrap(sd.x + sd.vx * dt, RK.W); sd.y = wrap(sd.y + sd.vy * dt, RK.H);
      if (sd.t >= RK.LIFE) s.shots.splice(k, 1);
    }
    for (k = 0; k < s.rocks.length; k++) {
      rk = s.rocks[k]; rk.x = wrap(rk.x + rk.vx * dt, RK.W); rk.y = wrap(rk.y + rk.vy * dt, RK.H); rk.ph += rk.spin * dt;
    }
    /* shots break rocks */
    for (k = s.shots.length - 1; k >= 0; k--) {
      sd = s.shots[k];
      for (j = 0; j < s.rocks.length; j++) {
        rk = s.rocks[j]; dx = delta(sd.x, rk.x, RK.W); dy = delta(sd.y, rk.y, RK.H);
        if (dx * dx + dy * dy <= (rk.r + RK.SHOT_R) * (rk.r + RK.SHOT_R)) { s.shots.splice(k, 1); crack(s, j); break; }
      }
    }
    /* a rock that touches the ship */
    if (sh.inv <= 0) {
      hit = -1;
      for (j = 0; j < s.rocks.length && hit < 0; j++) {
        rk = s.rocks[j]; dx = delta(rk.x, sh.x, RK.W); dy = delta(rk.y, sh.y, RK.H); d = rk.r * RK.HIT + RK.SHIP_R;
        if (dx * dx + dy * dy < d * d) hit = j;
      }
      if (hit >= 0) {
        s.lives--; s.ev.push('hit');
        if (s.lives <= 0) { s.over = true; s.ev.push('over'); return; }
        sh.inv = RK.LEVELS[s.level].safe;
        crack(s, hit, true);   /* the rock that hit breaks too (no points) */
      }
    }
    /* the next wave */
    if (s.live && s.rocks.length === 0) { s.live = false; s.gap = RK.GAP; s.score += RK.BONUS; s.ev.push('clear'); }
    if (!s.live) {
      s.gap -= dt;
      if (s.gap <= 0) { s.wave++; spawn(s); s.ev.push('wave'); }
    }
  }

  /* move the game on by dt seconds (in small steps, whatever dt is); inp = { dx, dy }: where the finger or the keys say the ship should go, each between -1 and 1 */
  RK.step = function (s, dt, inp) {
    var dx = 0, dy = 0, m, d, v;
    if (typeof dt !== 'number') return;
    if (dt > 1) dt = 1;
    if (inp && typeof inp.dx === 'number' && isFinite(inp.dx)) dx = inp.dx;
    if (inp && typeof inp.dy === 'number' && isFinite(inp.dy)) dy = inp.dy;
    m = Math.sqrt(dx * dx + dy * dy);
    if (m > 1) { dx /= m; dy /= m; }
    v = { dx: dx, dy: dy };
    while (dt > 0 && !s.over) { d = Math.min(dt, 1 / 30); tick(s, d, v); dt -= d; }
  };

  RK.score = function (s) { return s.score; };
})(typeof window !== 'undefined' ? window : this);
