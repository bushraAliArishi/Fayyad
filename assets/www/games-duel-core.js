/* games-duel-core.js (1.23.0): the rules of «مضربان», the paddle duel behind Settings → ألعاب.
   Plain logic only: no page, no storage, no clock, and no random number except the seeded one from games-core.js (this file loads after it), so the same seed and the
   same moves always give the same match (tests/games-duel.test.js plays whole matches with bots in Node). games-duel.js draws it and reads the touch and the keys.
   Two bars and one ball on a 128 x 176 court. The bottom bar is «a» (you), the top bar is «b» (the computer, or the second person). A ball that passes a bar is a point
   for the other side; the first to 7 wins. After a point the ball waits in the middle for a moment and then goes toward the side that lost it.
   Every number that sets the feel (the ball's speed, the three levels of the computer) sits in DU.TUNE / DU.LEVELS so it can be changed in one place.
   Our own rules, names and pictures. Nothing here reads or writes D. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;

  var DU = G.duel = {
    W: 128, H: 176, PADW: 26, PADH: 4, TOPY: 12, BOTY: 160, R: 2.5, WIN: 7,
    /* the ball: speed in court pixels per second; every hit adds STEP up to MAXV, a new serve starts again at BASE; ANG is the widest turn a bar gives (radians) */
    TUNE: { BASE: 84, STEP: 4, MAXV: 175, ANG: 1.05, SERVE: 0.9, KEYSPEED: 170, LAUNCH: 0.45, SLIPHIT: 0.006, SLIPMAX: 0.45 },
    /* the computer: spd = how fast its bar slides (px/s), react = how often it looks again (s), err = how far off it aims (px, either way),
       fore = how much of the ball's path it works out ahead (0 = it only follows the ball where it is now, 1 = it knows where the ball will land),
       atk = how far off the middle of its bar it meets the ball (px) to send it to the side away from your bar (0 = it just returns the ball),
       see = it only notices the ball once the ball is nearer to it than this part of the court (0..1 of the court height),
       slip = the chance that it misjudges a ball by more than the width of its bar (it grows a little with every hit of the rally, see TUNE.SLIPHIT) */
    LEVELS: [
      { spd: 46, react: 0.28, err: 10, fore: 0, atk: 0, slip: 0.25, see: 0.6 },
      { spd: 74, react: 0.18, err: 7, fore: 0.3, atk: 5, slip: 0.14, see: 0.8 },
      { spd: 104, react: 0.10, err: 4, fore: 0.6, atk: 9, slip: 0.07, see: 1 }
    ]
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pad(y) { return { x: (DU.W - DU.PADW) / 2, y: y, w: DU.PADW, h: DU.PADH }; }
  function padTo(s, p, cx) { p.x = clamp(cx - p.w / 2, 0, s.w - p.w); }

  /* mode: 'cpu' (the top bar is the computer) or 'two' (a finger for each bar); level: 0 easy, 1 medium, 2 hard (only the computer uses it) */
  DU.create = function (seed, mode, level) {
    var s = {
      w: DU.W, h: DU.H, seed: seed >>> 0, rnd: G.rng(seed), mode: mode === 'two' ? 'two' : 'cpu', level: level === 1 || level === 2 ? level : 0,
      a: pad(DU.BOTY), b: pad(DU.TOPY), pa: 0, pb: 0, last: '',
      ball: { x: DU.W / 2, y: DU.H / 2, vx: 0, vy: 0, r: DU.R }, serve: { t: DU.TUNE.SERVE, to: -1 }, hits: 0, over: '', ev: [], time: 0,
      ai: { tx: DU.W / 2, wait: 0, slip: 0, off: 0 }
    };
    return s;
  };

  DU.speed = function (s) { return Math.min(DU.TUNE.MAXV, DU.TUNE.BASE + DU.TUNE.STEP * s.hits); };

  function center(s) { s.ball.x = s.w / 2; s.ball.y = s.h / 2; s.ball.vx = 0; s.ball.vy = 0; }

  /* the computer's chance to misjudge the ball that is now coming to it: if it does, it aims past the edge of its bar, toward the middle of the court so the wall cannot save it */
  function roll(s) {
    var L = DU.LEVELS[s.level], q = Math.min(L.slip + DU.TUNE.SLIPHIT * s.hits, DU.TUNE.SLIPMAX), land;
    s.ai.slip = 0;
    if (s.mode !== 'cpu' || s.ball.vy >= 0) return;
    s.ai.off = (s.a.x + s.a.w / 2 < s.w / 2 ? 1 : -1) * L.atk;
    if (s.rnd() < q) {
      land = DU.predict(s);
      s.ai.slip = (land < s.w / 2 ? 1 : -1) * (DU.PADW / 2 + s.ball.r + 3 + s.rnd() * 9);
    }
  }

  function launch(s) {
    var a = (s.rnd() * 2 - 1) * DU.TUNE.LAUNCH, sp = DU.speed(s);
    s.ball.vx = sp * Math.sin(a); s.ball.vy = s.serve.to * sp * Math.cos(a);
    s.serve.t = 0; s.ev.push('serve');
    roll(s);
  }

  function point(s, who) {
    if (who === 'a') s.pa++; else s.pb++;
    s.last = who; s.hits = 0; s.ev.push('point');
    center(s);
    if (s.pa >= DU.WIN) { s.over = 'a'; s.ev.push('over'); }
    else if (s.pb >= DU.WIN) { s.over = 'b'; s.ev.push('over'); }
    else s.serve = { t: DU.TUNE.SERVE, to: who === 'a' ? -1 : 1 };   /* toward the side that lost the point: -1 is up (the top bar), 1 is down */
  }

  /* where the ball will be when it reaches the top bar (the walls folded out) */
  DU.predict = function (s) {
    var b = s.ball, p = s.b, r = b.r, ty = p.y + p.h + r, span = s.w - 2 * r, t, x, m;
    if (b.vy >= 0) return b.x;
    t = (b.y - ty) / -b.vy;
    if (t < 0) return b.x;
    x = b.x + b.vx * t - r;
    m = ((x % (2 * span)) + 2 * span) % (2 * span);
    if (m > span) m = 2 * span - m;
    return m + r;
  };

  function think(s, dt) {
    var L = DU.LEVELS[s.level], A = s.ai, p = s.b, b = s.ball, cx, d, mv, lead;
    A.wait -= dt;
    if (A.wait <= 0) {
      A.wait = L.react;
      if (s.serve.t <= 0 && b.vy < 0 && b.y < s.h * L.see) {
        lead = b.x + (DU.predict(s) - b.x) * L.fore;
        A.tx = lead + (s.rnd() * 2 - 1) * L.err + A.slip - A.off;
      } else A.tx = s.w / 2 + (s.rnd() * 2 - 1) * 8;
    }
    cx = p.x + p.w / 2; d = A.tx - cx; mv = Math.min(Math.abs(d), L.spd * dt);
    p.x = clamp(p.x + (d > 0 ? mv : -mv), 0, s.w - p.w);
  }

  function hitA(s) {
    var b = s.ball, p = s.a, r = b.r, t, sp;
    if (b.vy > 0 && b.y + r >= p.y && b.y - r <= p.y + p.h && b.x + r >= p.x && b.x - r <= p.x + p.w) {
      b.y = p.y - r; s.hits++;
      t = clamp((b.x - (p.x + p.w / 2)) / (p.w / 2 + r), -1, 1) * DU.TUNE.ANG;
      sp = DU.speed(s); b.vx = sp * Math.sin(t); b.vy = -sp * Math.cos(t);
      s.ev.push('hit');
      roll(s);
    }
  }
  function hitB(s) {
    var b = s.ball, p = s.b, r = b.r, t, sp;
    if (b.vy < 0 && b.y - r <= p.y + p.h && b.y + r >= p.y && b.x + r >= p.x && b.x - r <= p.x + p.w) {
      b.y = p.y + p.h + r; s.hits++;
      t = clamp((b.x - (p.x + p.w / 2)) / (p.w / 2 + r), -1, 1) * DU.TUNE.ANG;
      sp = DU.speed(s); b.vx = sp * Math.sin(t); b.vy = sp * Math.cos(t);
      s.ev.push('hit');
    }
  }

  function move(s, h) {
    var b = s.ball, r = b.r;
    b.x += b.vx * h; b.y += b.vy * h;
    if (b.x - r < 0) { b.x = r; b.vx = Math.abs(b.vx); s.ev.push('wall'); }
    else if (b.x + r > s.w) { b.x = s.w - r; b.vx = -Math.abs(b.vx); s.ev.push('wall'); }
    hitA(s); hitB(s);
    if (b.y - r > s.h) point(s, 'b');
    else if (b.y + r < 0) point(s, 'a');
  }

  /* dt in seconds; inp = { aimA, dirA, aimB, dirB }: aim = x of the middle of the bar (a finger or a mouse), dir = -1 | 0 | 1 (keys, buttons) */
  DU.step = function (s, dt, inp) {
    if (s.over || typeof dt !== 'number' || !(dt > 0)) return s;
    var i, n, h, K = DU.TUNE.KEYSPEED;
    if (dt > 0.5) dt = 0.5;                   /* a long pause is never played through in one go */
    inp = inp || {};
    if (typeof inp.aimA === 'number') padTo(s, s.a, inp.aimA);
    else if (inp.dirA) s.a.x = clamp(s.a.x + inp.dirA * K * dt, 0, s.w - s.a.w);
    if (s.mode === 'two') {
      if (typeof inp.aimB === 'number') padTo(s, s.b, inp.aimB);
      else if (inp.dirB) s.b.x = clamp(s.b.x + inp.dirB * K * dt, 0, s.w - s.b.w);
    }
    s.time += dt;
    n = Math.max(1, Math.ceil(dt * 120)); h = dt / n;
    for (i = 0; i < n && !s.over; i++) {
      if (s.mode === 'cpu') think(s, h);
      if (s.serve.t > 0) {
        s.serve.t -= h;
        if (s.serve.t <= 0) launch(s);
      } else move(s, h);
    }
    return s;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DU;
})(typeof window !== 'undefined' ? window : this);
