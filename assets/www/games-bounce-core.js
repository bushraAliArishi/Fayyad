/* games-bounce-core.js (1.23.0): the rules of «الكرة القافزة», a ball that jumps by itself from platform to platform, higher and higher (GAMEC.bounce). No screen, no clock, no browser: only numbers, so that the node tests can play whole games.
   The ball bounces every time it comes down on a platform; the player only steers it sideways (a direction, or a place to go to), and the ball comes back in on the other side when it leaves one edge. Platforms are one-way: the ball goes up through them and lands on them coming down.
   A solid platform stays, a moving one slides from side to side, a spring throws the ball far higher, and a crumbling one gives way under the ball (after one bounce on it). The camera only goes up: a ball that falls out of the bottom of the view ends the game.
   The score is the height reached, one point for every BN.PTS units. Every row has one platform that is solid, moving or a spring, with no gap that a jump cannot cross, so a crumbling platform is only ever an extra one (a way up that can be missed).
   Time runs in fixed ticks of 1/60 s inside BN.step, so a game plays the same whatever the size of the steps it is given. s.ev lists what happened (bounce, spring, crumble, over); whoever reads it empties it. Three levels: BN.LEVELS. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;
  var STEP = 1 / 60;
  var BN = G.bounce = {
    W: 96, H: 144, R: 3, G: 300, VB: 150, VS: 250, VX: 90, AIM: 10,
    PW: 18, PH: 2, FLOOR: 12, LINE: 0.55, AHEAD: 40, BACK: 30, PTS: 4, MOVEV: 26,
    LEVELS: [
      { gap: [11, 19], ramp: 2, move: 0.12, crumble: 0.1, spring: 0.08 },
      { gap: [13, 23], ramp: 3, move: 0.2, crumble: 0.16, spring: 0.07 },
      { gap: [15, 27], ramp: 3, move: 0.28, crumble: 0.24, spring: 0.06 }
    ]
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  /* the signed distance along the row of the field, the short way round, from -W/2 up to W/2 */
  function wrapd(d) {
    d = d % BN.W;
    if (d > BN.W / 2) d -= BN.W;
    else if (d < -BN.W / 2) d += BN.W;
    return d;
  }
  BN.wrapd = wrapd;

  /* one more row of platforms above the highest one (always the same number of random numbers, whatever the row turns out to be) */
  function row(s) {
    var L = BN.LEVELS[s.level], rnd = s.rnd, r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd(), r5 = rnd(), r6 = rnd(), r7 = rnd(), hw = BN.PW / 2, gmax = L.gap[1] + L.ramp * Math.min(1, s.top / 1500), y = s.top + L.gap[0] + r1 * (gmax - L.gap[0]), p;
    s.top = y;
    p = { x: hw + r2 * (BN.W - BN.PW), y: y, w: BN.PW, k: 'solid', vx: 0, broken: false, vy: 0 };
    if (r3 < L.spring) p.k = 'spring';
    else if (r3 < L.spring + L.move) { p.k = 'move'; p.vx = (r6 < 0.5 ? -1 : 1) * BN.MOVEV; }
    s.plats.push(p);
    if (r4 < L.crumble) s.plats.push({ x: hw + r5 * (BN.W - BN.PW), y: y + (r7 - 0.5) * 8, w: BN.PW, k: 'crumble', vx: 0, broken: false, vy: 0 });
  }
  function fill(s) { while (s.top < s.cam + BN.H + BN.AHEAD) row(s); }

  BN.create = function (seed, level) {
    var lv = level === 0 || level === 2 ? level : 1, s = {
      seed: seed, level: lv, rnd: G.rng(seed), acc: 0, t: 0, x: BN.W / 2, y: BN.FLOOR + BN.R, vx: 0, vy: BN.VB, cam: 0, max: BN.FLOOR + BN.R, score: 0,
      plats: [{ x: BN.W / 2, y: BN.FLOOR, w: BN.W, k: 'floor', vx: 0, broken: false, vy: 0 }], top: BN.FLOOR, ev: [], over: false, hit: null
    };
    fill(s);
    return s;
  };

  function land(s, p) {
    s.y = p.y + BN.R;
    s.vy = p.k === 'spring' ? BN.VS : BN.VB;
    s.hit = { x: s.x, y: p.y, k: p.k };
    s.ev.push(p.k === 'spring' ? 'spring' : 'bounce');
    if (p.k === 'crumble') { p.broken = true; p.vy = 0; s.ev.push('crumble'); }
  }

  function tick(s, h, inp) {
    var i, p, prev, feet, dx, hw = BN.PW / 2, vx = 0, best = null;
    s.t += h;
    /* sideways: a direction wins over a place to go to */
    if (inp && inp.dir) vx = (inp.dir > 0 ? 1 : -1) * BN.VX;
    else if (inp && typeof inp.aim === 'number' && inp.aim === inp.aim) vx = clamp((inp.aim - s.x) * BN.AIM, -BN.VX, BN.VX);
    s.vx = vx;
    s.x += vx * h;
    if (s.x < 0) s.x += BN.W;
    else if (s.x >= BN.W) s.x -= BN.W;
    /* the platforms */
    for (i = s.plats.length - 1; i >= 0; i--) {
      p = s.plats[i];
      if (p.broken) { p.vy -= BN.G * h; p.y += p.vy * h; if (p.y < s.cam - 20) s.plats.splice(i, 1); continue; }
      if (p.k === 'move') {
        p.x += p.vx * h;
        if (p.x < hw) { p.x = hw; p.vx = -p.vx; } else if (p.x > BN.W - hw) { p.x = BN.W - hw; p.vx = -p.vx; }
      }
    }
    /* the ball: it lands on the highest platform whose top it went down through in this tick (a ball that comes back to the very height it left from counts, whatever the rounding of the last digits says) */
    prev = s.y - BN.R;
    s.vy -= BN.G * h;
    s.y += s.vy * h;
    if (s.vy < 0) {
      feet = s.y - BN.R;
      for (i = 0; i < s.plats.length; i++) {
        p = s.plats[i];
        if (p.broken || p.y > prev + 1e-6 || p.y < feet) continue;
        dx = wrapd(s.x - p.x);
        if (Math.abs(dx) > p.w / 2 + BN.R * 0.6) continue;
        if (!best || p.y > best.y) best = p;
      }
      if (best) land(s, best);
    }
    if (s.y > s.max) s.max = s.y;
    if (s.y - s.cam > BN.LINE * BN.H) s.cam = s.y - BN.LINE * BN.H;
    s.score = Math.floor((s.max - (BN.FLOOR + BN.R)) / BN.PTS);
    for (i = s.plats.length - 1; i >= 0; i--) if (!s.plats[i].broken && s.plats[i].y < s.cam - BN.BACK) s.plats.splice(i, 1);
    fill(s);
    if (s.y + BN.R < s.cam) { s.over = true; s.ev.push('over'); }
  }

  /* inp: { aim: a place to go to (or null), dir: -1, 0 or 1 } */
  BN.step = function (s, dt, inp) {
    if (s.over || typeof dt !== 'number' || !(dt > 0)) return;
    if (dt > 1) dt = 1;
    s.acc += dt;
    while (s.acc >= STEP - 1e-9 && !s.over) { s.acc -= STEP; tick(s, STEP, inp); }
  };

  BN.result = function (s) { return s.over ? 'over' : ''; };
  BN.score = function (s) { return s.score; };
})(typeof window !== 'undefined' ? window : this);
