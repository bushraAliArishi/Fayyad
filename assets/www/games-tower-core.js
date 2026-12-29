/* games-tower-core.js (1.23.0): the rules of «البرج», the stacking game behind Settings → ألعاب.
   Plain logic only: no page, no storage, no clock, and no random number except the seeded one from games-core.js (this file loads after it), so the same seed always gives the
   same game (tests/games-tower.test.js plays whole games with bots in Node). games-tower.js draws it and reads the touch and the keys.
   A block slides to and fro above the tower; a press drops it. What hangs over the edge of the block below is cut off and falls, so the tower gets narrower; a drop that lands
   almost exactly (within a few pixels, fewer at the harder levels) snaps into place and costs nothing, and a run of such drops gives some width back. A drop that misses the tower
   altogether ends the game. Every block is a little faster than the one before, up to a limit. The score is the number of blocks stacked.
   Three levels (width at the start, speed at the start, how fast it grows, the top speed and how exact a drop must be): TW.LEVELS.
   Our own rules, names and numbers. Nothing here reads or writes D. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;

  var TW = G.tower = {
    W: 128,           /* the width of the field in game pixels (games-tower.js draws 128 x 176) */
    BH: 6,            /* the height of one block */
    MINW: 2,          /* a drop that leaves less than this much of the block is a miss */
    STREAK: 3,        /* this many exact drops in a row give some width back */
    GROW: 3,          /* how much (never past the width at the start) */
    KEEP: 40,         /* the blocks kept for drawing (the screen holds about thirty) */
    LEVELS: [
      { w0: 48, v0: 44, vmax: 104, acc: 1.5, tol: 3 },
      { w0: 40, v0: 60, vmax: 132, acc: 1.9, tol: 2 },
      { w0: 32, v0: 76, vmax: 160, acc: 2.3, tol: 1 }
    ]
  };

  function level(l) { return l === 1 || l === 2 ? l : 0; }

  /* the block that slides next: as wide as the top of the tower, from the left on every other block (which side to begin on is chosen by the seed) */
  function next(s) {
    var w = s.top.w, left = (s.n + s.flip) % 2 === 0, len = TW.W - w;
    s.cur = { w: w, ph: left ? 0 : len, x: left ? 0 : len, dir: left ? 1 : -1 };
  }

  TW.create = function (seed, lv) {
    var l = level(lv), L = TW.LEVELS[l], rnd = G.rng(seed), x = Math.floor((TW.W - L.w0) / 2), s;
    s = { seed: seed >>> 0, level: l, n: 0, v: L.v0, streak: 0, top: { x: x, w: L.w0 }, blocks: [{ x: x, w: L.w0, p: 0 }], cur: null, cut: null, over: false, last: null, ev: [], flip: rnd() < 0.5 ? 0 : 1 };
    next(s);
    return s;
  };

  /* move the sliding block on by dt seconds: to and fro between the two edges, however long dt is */
  TW.step = function (s, dt) {
    var c, len, per;
    if (s.over || !s.cur || typeof dt !== 'number' || !(dt > 0) || dt === Infinity) return;
    c = s.cur; len = TW.W - c.w; per = 2 * len;
    if (len <= 0) { c.x = 0; return; }
    c.ph = (c.ph + s.v * dt) % per;
    c.x = c.ph <= len ? c.ph : per - c.ph;
    c.dir = c.ph < len ? 1 : -1;
  };

  /* drop the sliding block where it is. false when nothing was dropped (the game is over) */
  TW.drop = function (s) {
    var c, t, L, x, lo, hi, ov, nx, nw, grew = 0, perfect, side;
    if (s.over || !s.cur) return false;
    c = s.cur; t = s.top; L = TW.LEVELS[s.level];
    x = Math.round(c.x);
    lo = Math.max(x, t.x); hi = Math.min(x + c.w, t.x + t.w); ov = hi - lo;
    s.cut = null;
    if (ov < TW.MINW) {
      s.over = true; s.cut = { x: x, w: c.w, side: x < t.x ? -1 : 1 };
      s.last = { perfect: false, miss: true, x: x, w: c.w, grew: 0 };
      s.ev.push('over');
      return true;
    }
    perfect = Math.abs(x - t.x) <= L.tol;
    if (perfect) {
      nx = t.x; nw = c.w; s.streak++;
      if (s.streak >= TW.STREAK && nw < L.w0) {
        grew = Math.min(TW.GROW, L.w0 - nw);
        nw += grew;
        nx = Math.max(0, Math.min(TW.W - nw, nx - Math.floor(grew / 2)));
        s.ev.push('grow');
      }
      s.ev.push('perfect');
    } else {
      nx = lo; nw = ov; s.streak = 0;
      side = x < t.x ? -1 : 1;
      s.cut = side < 0 ? { x: x, w: t.x - x, side: -1 } : { x: hi, w: x + c.w - hi, side: 1 };
      s.ev.push('cut');
    }
    s.top = { x: nx, w: nw };
    s.n++;
    s.blocks.push({ x: nx, w: nw, p: perfect ? 1 : 0 });
    if (s.blocks.length > TW.KEEP) s.blocks.shift();
    s.v = Math.min(L.vmax, L.v0 + s.n * L.acc);
    s.last = { perfect: perfect, miss: false, x: x, w: c.w, grew: grew };
    next(s);
    return true;
  };

  TW.score = function (s) { return s.n; };
})(typeof window !== 'undefined' ? window : this);
