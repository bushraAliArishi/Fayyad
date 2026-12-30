/* games-lanes-core.js (1.26.0): the rules of «الطريق», a small car on a road of four lanes (GAMEC.lanes). No screen, no clock, no browser: only numbers, so that the node tests can play whole games.
   Rows of blocks come down the road. The car stays near the bottom and moves one lane to the left or to the right with each move; a block in the lane of the car, while it is level with the car, ends the game.
   Every row leaves a lane open (its way through), and the way through of a row is never more than one lane away from the way through of the row before, so a player who moves in time can always get through.
   There is room between two rows for one move even at the top speed (LN.FREE seconds at least). The road speeds up with the time played. A row that went by is one point; going by with a block right beside the car
   (in the next lane of the same row) is one point more.
   Time runs in fixed ticks of 1/60 s inside LN.step, so a game plays the same whatever the size of the steps it is given. s.ev lists what happened (pass, near, over); whoever reads it empties it.
   Three levels: LN.LEVELS. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;
  var STEP = 1 / 60;
  var LN = G.lanes = {
    W: 80, H: 128, LANES: 4, LW: 20, BLW: 16, BLH: 8, CARW: 12, CARH: 10, CARY: 104, SPACE: 40, JIT: 14, FREE: 0.2,
    LEVELS: [
      { v0: 30, vmax: 70, ramp: 0.5, d0: 0.3, d1: 0.55, far: 2400 },
      { v0: 36, vmax: 84, ramp: 0.7, d0: 0.35, d1: 0.65, far: 2200 },
      { v0: 42, vmax: 98, ramp: 0.9, d0: 0.4, d1: 0.72, far: 2000 }
    ]
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* one more row at the top of the road. It always takes the same six random numbers, whatever the row turns out to be:
     the first moves the way through (one lane left, none, one lane right), the second the space to the next row, the other four say which lanes get a block. */
  function spawn(s, over) {
    var L = LN.LEVELS[s.level], r0 = s.rnd(), r1 = s.rnd(), r = [s.rnd(), s.rnd(), s.rnd(), s.rnd()], i, m = 0, p, dens;
    p = clamp(s.p + (r0 < 1 / 3 ? -1 : r0 < 2 / 3 ? 0 : 1), 0, LN.LANES - 1);
    dens = L.d0 + (L.d1 - L.d0) * Math.min(1, s.dist / L.far);
    for (i = 0; i < LN.LANES; i++) if (i !== p && r[i] < dens) m |= 1 << i;
    s.p = p;
    s.rows.push({ id: s.made++, y: -LN.BLH + over, m: m, p: p, done: false });
    s.next += LN.SPACE + Math.floor(r1 * (LN.JIT + 1));
  }

  LN.create = function (seed, level) {
    var lv = level === 0 || level === 2 ? level : 1;
    return {
      seed: seed, level: lv, rnd: G.rng(seed), acc: 0, t: 0, v: LN.LEVELS[lv].v0, dist: 0, next: 0, lane: 1, p: 1, rows: [], made: 0,
      score: 0, passed: 0, near: 0, moves: 0, ev: [], over: false
    };
  };

  /* the car goes one lane to the left (d = -1) or to the right (d = 1); false when there is no lane there or the game is over */
  LN.move = function (s, d) {
    if (s.over || (d !== -1 && d !== 1)) return false;
    var n = s.lane + d;
    if (n < 0 || n >= LN.LANES) return false;
    s.lane = n;
    s.moves++;
    return true;
  };

  function tick(s, h) {
    var L = LN.LEVELS[s.level], i, r, dy, top = LN.CARY, bot = LN.CARY + LN.CARH;
    s.t += h;
    s.v = Math.min(L.vmax, L.v0 + L.ramp * s.t);
    dy = s.v * h;
    s.dist += dy;
    for (i = 0; i < s.rows.length; i++) s.rows[i].y += dy;
    while (s.dist >= s.next) spawn(s, s.dist - s.next);
    /* a block in the lane of the car while the row and the car overlap (rows that only touch the car do not count) */
    for (i = 0; i < s.rows.length; i++) {
      r = s.rows[i];
      if (r.y < bot && r.y + LN.BLH > top && ((r.m >> s.lane) & 1)) { s.over = true; s.ev.push('over'); return; }
    }
    /* a row whose top edge is below the car has gone by */
    for (i = 0; i < s.rows.length; i++) {
      r = s.rows[i];
      if (!r.done && r.y >= bot) {
        r.done = true; s.passed++; s.score++; s.ev.push('pass');
        if ((s.lane > 0 && ((r.m >> (s.lane - 1)) & 1)) || (s.lane < LN.LANES - 1 && ((r.m >> (s.lane + 1)) & 1))) { s.near++; s.score++; s.ev.push('near'); }
      }
    }
    while (s.rows.length && s.rows[0].y > LN.H) s.rows.shift();
  }

  LN.step = function (s, dt) {
    if (s.over || typeof dt !== 'number' || !(dt > 0)) return;
    if (dt > 1) dt = 1;
    s.acc += dt;
    while (s.acc >= STEP - 1e-9 && !s.over) { s.acc -= STEP; tick(s, STEP); }
  };

  LN.result = function (s) { return s.over ? 'over' : ''; };
  LN.score = function (s) { return s.score; };
})(typeof window !== 'undefined' ? window : this);
