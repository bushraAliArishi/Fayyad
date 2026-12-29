/* games-gaps-core.js (1.26.0): the rules of «الفجوات», a ball that falls through the gaps of bars that rise from the bottom (GAMEC.gaps). No screen, no clock, no browser: only numbers, so that the node tests can play whole games.
   The bars are as wide as the field and each has one gap. They rise by themselves, faster the deeper the ball has got. The ball falls; it stands on a bar when it does not fit through the gap (and rises with it),
   and it goes through when it is over the gap with its whole width. The bottom edge of the field is a floor: the ball rests there, and the bars come up through it from below. The player only steers it sideways (a direction, or a place to go to). A ball that is carried up to the top edge loses a life and is put back
   just below that bar, over the gap of the next one. Every bar the ball has got below is one point; every EVERY bars give one more life, up to MAXL.
   The gap of a bar is never further from the gap of the bar before it than GP.shift allows, and always inside the field, so that a ball that is steered without delay always has time to get through.
   Time runs in fixed ticks of 1/60 s inside GP.step, so a game plays the same whatever the size of the steps it is given. s.ev lists what happened (land, pass, life, crush, over); whoever reads it empties it.
   Three levels: GP.LEVELS. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;
  var STEP = 1 / 60;
  var GP = G.gaps = {
    W: 80, H: 128, R: 4, T: 4, SP: 34, FIRST: 52, START: 20, VX: 72, AIM: 10, GRAV: 260, VT: 170, SLACK: 1, MARGIN: 1, LIVES: 3, MAXL: 5, EVERY: 50, SK: 2000,
    LEVELS: [
      { u0: 20, u1: 34, ux: 0.4, um: 120, g0: 34, g1: 26, s0: 30, s1: 36, far: 60 },
      { u0: 26, u1: 44, ux: 0.6, um: 150, g0: 30, g1: 23, s0: 34, s1: 42, far: 60 },
      { u0: 32, u1: 54, ux: 0.8, um: 180, g0: 28, g1: 20, s0: 36, s1: 46, far: 60 }
    ]
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  /* how far from the middle of its gap the middle of the ball may be and still go through (the ball's whole width inside the gap, and SLACK more) */
  function fitOf(b) { return Math.max(0, b.gw / 2 - GP.R + GP.SLACK); }
  GP.fit = function (b, x) { return Math.abs(x - b.gx) <= fitOf(b) + 1e-9; };
  /* a number of the level that grows from its first value to its last over the first L.far bars */
  function ramp(L, a, b, n) { return L[a] + (L[b] - L[a]) * Math.min(1, n / L.far); }
  /* how fast the bars rise once `passed` bars are behind the ball: it grows to u1 over the first far bars, then goes on growing by ux for every bar more, up to um */
  function speedAt(L, passed) { return Math.min(L.um, ramp(L, 'u0', 'u1', passed) + L.ux * Math.max(0, passed - L.far)); }
  GP.speed = function (level, passed) { return speedAt(GP.LEVELS[level === 0 || level === 2 ? level : 1], passed); };

  /* how far a gap may be from the one before it: the level's shift at that depth, and never more than SK divided by the speed the bars will have there. The faster the bars rise, the less time there is to cross,
     and SK is what a ball steered without delay can still always cross (the tests play that out). */
  function shiftAt(L, n) { return Math.min(ramp(L, 's0', 's1', n), GP.SK / speedAt(L, n)); }
  GP.shift = function (level, n) { return shiftAt(GP.LEVELS[level === 0 || level === 2 ? level : 1], n); };

  /* one more bar at the bottom. It always takes one random number: how far the gap moves from the gap of the bar before it (in either direction, the most shiftAt allows at that depth) */
  function makeBar(s, y) {
    var L = GP.LEVELS[s.level], n = s.made, gw = ramp(L, 'g0', 'g1', n), sh = shiftAt(L, n), r = s.rnd(), lo = gw / 2 + GP.MARGIN, hi = GP.W - lo, gx = s.gx + (r - 0.5) * 2 * sh;
    if (gx < lo) gx = lo + (lo - gx);
    else if (gx > hi) gx = hi - (gx - hi);
    gx = clamp(gx, lo, hi);
    s.gx = gx;
    s.bars.push({ id: s.made++, y: y, gx: gx, gw: gw, done: false });
  }

  GP.create = function (seed, level) {
    var lv = level === 0 || level === 2 ? level : 1, s = {
      seed: seed, level: lv, rnd: G.rng(seed), acc: 0, t: 0, u: GP.LEVELS[lv].u0, x: GP.W / 2, y: GP.START, vx: 0, vy: 0, on: null, bars: [], made: 0, gx: GP.W / 2, nextY: GP.FIRST,
      score: 0, passed: 0, lives: GP.LIVES, crushes: 0, ev: [], over: false
    };
    while (s.nextY <= GP.H + GP.SP) { makeBar(s, s.nextY); s.nextY += GP.SP; }
    return s;
  };

  /* the ball has been carried to the top: a life goes, and the ball is put just below the bar that carried it, over the gap of the next bar */
  function crush(s) {
    var b = s.on, i, nb = null;
    s.lives--; s.crushes++; s.ev.push('crush');
    if (s.lives <= 0) { s.over = true; s.ev.push('over'); return; }
    for (i = 0; i < s.bars.length; i++) if (s.bars[i].y > b.y) { nb = s.bars[i]; break; }
    if (nb) s.x = nb.gx;
    s.y = b.y + GP.T + GP.R + 1; s.on = null;
  }

  /* inp: { aim: a place to go to (or null), dir: -1, 0 or 1 } */
  function tick(s, h, inp) {
    var L = GP.LEVELS[s.level], rise, i, b, vx = 0, prev, nb, ny, oldTop, f;
    s.t += h;
    s.u = speedAt(L, s.passed);
    rise = s.u * h;
    for (i = 0; i < s.bars.length; i++) s.bars[i].y -= rise;
    s.nextY -= rise;
    while (s.nextY <= GP.H + GP.SP) { makeBar(s, s.nextY); s.nextY += GP.SP; }
    /* sideways: a direction wins over a place to go to */
    if (inp && inp.dir) vx = (inp.dir > 0 ? 1 : -1) * GP.VX;
    else if (inp && typeof inp.aim === 'number' && inp.aim === inp.aim) vx = clamp((inp.aim - s.x) * GP.AIM, -GP.VX, GP.VX);
    s.vx = vx;
    s.x = clamp(s.x + vx * h, GP.R, GP.W - GP.R);
    /* up and down: on a bar the ball rises with it until it is over the gap; otherwise it falls, and lands on the first bar it meets whose gap it does not fit */
    if (s.on) {
      s.y = s.on.y - GP.R; s.vy = 0;
      if (GP.fit(s.on, s.x)) s.on = null;
    }
    if (!s.on) {
      prev = s.y + GP.R;
      s.vy = Math.min(GP.VT, s.vy + GP.GRAV * h);
      ny = Math.min(s.y + s.vy * h, GP.H - GP.R);
      for (i = 0; i < s.bars.length; i++) {
        b = s.bars[i]; oldTop = b.y + rise;
        if (prev <= oldTop + 1e-9 && ny + GP.R >= b.y && !GP.fit(b, s.x)) { s.on = b; s.y = b.y - GP.R; s.vy = 0; s.ev.push('land'); break; }
      }
      if (!s.on) { s.y = ny; if (ny >= GP.H - GP.R) s.vy = 0; }
    }
    /* a ball that is in the opening of a bar stays inside it */
    for (i = 0; i < s.bars.length; i++) {
      b = s.bars[i];
      if (b !== s.on && s.y + GP.R > b.y && s.y - GP.R < b.y + GP.T) { f = fitOf(b); s.x = clamp(s.x, b.gx - f, b.gx + f); }
    }
    /* the bars that the ball is wholly below are points */
    for (i = 0; i < s.bars.length; i++) {
      b = s.bars[i];
      if (!b.done && b.y + GP.T <= s.y - GP.R) {
        b.done = true; s.passed++; s.score = s.passed; s.ev.push('pass');
        if (s.passed % GP.EVERY === 0 && s.lives < GP.MAXL) { s.lives++; s.ev.push('life'); }
      }
    }
    while (s.bars.length && s.bars[0].y + GP.T < -GP.SP && s.bars[0] !== s.on) s.bars.shift();
    if (s.on && s.y - GP.R <= 0) crush(s);
  }

  GP.step = function (s, dt, inp) {
    if (s.over || typeof dt !== 'number' || !(dt > 0)) return;
    if (dt > 1) dt = 1;
    s.acc += dt;
    while (s.acc >= STEP - 1e-9 && !s.over) { s.acc -= STEP; tick(s, STEP, inp); }
  };

  GP.result = function (s) { return s.over ? 'over' : ''; };
  GP.score = function (s) { return s.score; };
})(typeof window !== 'undefined' ? window : this);
