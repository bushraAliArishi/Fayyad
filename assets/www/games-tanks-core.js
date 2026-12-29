/* games-tanks-core.js (1.23.0): the rules of «الدبابتان», a duel of two small tanks on hilly ground, one shot at a time (GAMEC.tanks). No screen, no clock, no browser: only numbers, so that the node tests can play whole matches.
   The ground is a row of 160 columns: s.g[x] is the row where the ground begins in column x (a bigger number is lower ground). The tank on the left (number 0) is the first player's, the one on the right (number 1) is the computer's or a second person's.
   Each turn the one who plays sets an angle (TK.AMIN..TK.AMAX degrees upward, toward the other tank) and a power (TK.PMIN..TK.PMAX), then fires. The shell flies under gravity and a wind that changes a little every turn, and bursts on the ground or on a tank.
   A burst takes a round bite out of the ground and hurts every tank within TK.BLAST of it, the more the nearer. The match ends when a tank has no health left, or when both sides have fired TK.MAXSHOTS times (then the one with more health wins).
   Time runs in fixed ticks of 1/60 s inside TK.step, so a match plays the same whatever the size of the steps it is given, and the computer's search (TK.plan) flies its trial shells through the very same code as a real shell.
   s.ev lists what happened (fire, boom, hit, gone, turn, over); whoever reads it empties it. s.boom is the burst that is showing, s.hurt the damage of the last one. Three levels (the wind, and how far the computer's aim strays): TK.LEVELS. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;
  var STEP = 1 / 60, PI = Math.PI;
  var TK = G.tanks = {
    W: 160, H: 128, G: 120, VK: 1.5, HP: 100, DMG: 45, BLAST: 11, CRATER: 7, TW: 9, TH: 5, BARREL: 6,
    LEFT: 20, RIGHT: 139, PAD: 6, RAMP: 9, TOP: 56,
    AMIN: 5, AMAX: 85, PMIN: 10, PMAX: 100, BOOM: 0.55, WAIT: 0.5, MAXSHOTS: 30, MAXFLY: 6, PX: 0.75, ROUGH: 2.5,
    TURN: { a: 45, p: 55 },
    LEVELS: [{ wind: 6, errA: 9, errP: 14, think: 1 }, { wind: 10, errA: 4, errP: 7, think: 0.8 }, { wind: 14, errA: 2, errP: 3.5, think: 0.6 }]
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist(ax, ay, bx, by) { return Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by)); }
  function surf(s, x) { return s.g[clamp(Math.floor(x), 0, TK.W - 1)]; }
  TK.dir = function (k) { return k === 0 ? 1 : -1; };
  TK.surface = surf;

  /* hills from two sine waves with seeded sizes and places, flat under both tanks and easing into the hills over TK.RAMP columns beyond the flat part (so there is no cliff at its edge for a low shot to hit) */
  function ground(rnd) {
    var g = [], a1 = 7 + rnd() * 9, f1 = (1 + rnd() * 1.4) * 2 * PI / TK.W, p1 = rnd() * 2 * PI, a2 = 2 + rnd() * 4, f2 = (3 + rnd() * 3) * 2 * PI / TK.W, p2 = rnd() * 2 * PI, base = 78 + (rnd() * 2 - 1) * 6, x, k, c, y, i, d, t;
    for (x = 0; x < TK.W; x++) g.push(Math.max(TK.TOP, Math.round(base + a1 * Math.sin(f1 * x + p1) + a2 * Math.sin(f2 * x + p2))));
    for (k = 0; k < 2; k++) {
      c = k === 0 ? TK.LEFT : TK.RIGHT; y = g[c];
      for (i = c - TK.PAD - TK.RAMP; i <= c + TK.PAD + TK.RAMP; i++) {
        d = Math.abs(i - c) - TK.PAD;
        if (d <= 0) g[i] = y;
        else { t = d / (TK.RAMP + 1); g[i] = Math.round(y + (g[i] - y) * t * t * (3 - 2 * t)); }
      }
    }
    return g;
  }

  TK.create = function (seed, level, mode) {
    var lv = level === 0 || level === 2 ? level : 1, rnd = G.rng(seed), s;
    s = { seed: seed, level: lv, mode: mode === 'two' ? 'two' : 'cpu', rnd: rnd, acc: 0, g: ground(rnd), turn: 0, phase: 'aim', shot: null, boom: null, hurt: [0, 0], pause: 0, ai: null, ev: [], count: [0, 0], over: false, winner: null, wind: 0 };
    s.tanks = [{ x: TK.LEFT, hp: TK.HP, ang: 45, pow: 60 }, { x: TK.RIGHT, hp: TK.HP, ang: 45, pow: 60 }];
    s.wind = Math.round((rnd() * 2 - 1) * TK.LEVELS[lv].wind);
    return s;
  };

  /* the tip of the barrel of tank k (at its own angle unless another is given) */
  TK.muzzle = function (s, k, ang) {
    var t = s.tanks[k], a = (ang === undefined ? t.ang : ang) * PI / 180;
    return { x: t.x + TK.dir(k) * Math.cos(a) * TK.BARREL, y: surf(s, t.x) - TK.TH + 1 - Math.sin(a) * TK.BARREL };
  };
  function shell(s, k, ang, pow) {
    var m = TK.muzzle(s, k, ang), a = ang * PI / 180, v = pow * TK.VK;
    return { x: m.x, y: m.y, vx: TK.dir(k) * Math.cos(a) * v, vy: -Math.sin(a) * v };
  }

  /* 1 = left the field, 2 = hit the ground or a tank, 0 = still flying */
  function probe(s, x, y) {
    var k, t, ty;
    if (x < -3 || x > TK.W + 3 || y > TK.H + 3) return 1;
    for (k = 0; k < 2; k++) {
      t = s.tanks[k]; ty = surf(s, t.x);
      if (Math.abs(x - t.x) <= TK.TW / 2 + 0.5 && y >= ty - TK.TH - 0.5 && y <= ty + 0.5) return 2;
    }
    if (x >= 0 && x < TK.W && y >= s.g[Math.floor(x)]) return 2;
    return 0;
  }
  /* moves a shell on by h seconds in steps of px pixels (under a pixel for a real shell); returns what probe says for the first place that is not free */
  function move(s, sh, h, px) {
    var n = Math.max(1, Math.ceil(Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy) * h / px)), d = h / n, i, r;
    for (i = 0; i < n; i++) {
      sh.vx += s.wind * d; sh.vy += TK.G * d;
      sh.x += sh.vx * d; sh.y += sh.vy * d;
      r = probe(s, sh.x, sh.y);
      if (r) return r;
    }
    return 0;
  }
  /* where a shell fired by tank k at this angle and power would burst: { x, y }, or null when it leaves the field (px: the size of the steps, rougher for a quick look) */
  TK.fly = function (s, k, ang, pow, px) {
    var sh = shell(s, k, ang, pow), t = 0, r;
    while (t < TK.MAXFLY) {
      r = move(s, sh, STEP, px || TK.PX); t += STEP;
      if (r) return r === 2 ? { x: sh.x, y: sh.y } : null;
    }
    return null;
  };

  /* the best angle and power that tank k can find against the other tank (no mistakes), or with the mistakes of the level when err is true.
     For each angle the power that just reaches the other tank is found by halving (the farther the power, the farther the burst), first for angles four degrees apart with rough steps, then near the best of them with the real ones. */
  TK.plan = function (s, k, err) {
    var me = s.tanks[k], foe = s.tanks[1 - k], fy = surf(s, foe.x) - TK.TH / 2, my = surf(s, me.x) - TK.TH / 2, sgn = TK.dir(k), ut = sgn * (foe.x - me.x), best = null, bd = 1e9, A, P, L;
    function reach(ang, pow, px) { var r = TK.fly(s, k, ang, pow, px); return r ? sgn * (r.x - me.x) : Infinity; }
    function pass(from, to, step, px) {
      var a, lo, hi, mid, p, r, d;
      best = null; bd = 1e9;
      for (a = from; a <= to; a += step) {
        if (a < TK.AMIN || a > TK.AMAX) continue;
        lo = TK.PMIN; hi = TK.PMAX;
        while (lo < hi) { mid = (lo + hi) >> 1; if (reach(a, mid, px) >= ut) hi = mid; else lo = mid + 1; }
        for (p = lo; p >= lo - 1 && p >= TK.PMIN; p--) {
          r = TK.fly(s, k, a, p, px);
          if (!r || dist(r.x, r.y, me.x, my) < TK.BLAST + 2) continue;
          d = dist(r.x, r.y, foe.x, fy);
          if (d < bd) { bd = d; best = { ang: a, pow: p }; }
        }
      }
    }
    pass(TK.AMIN, TK.AMAX, 4, TK.ROUGH);
    if (best) pass(best.ang - 3, best.ang + 3, 1, TK.PX);
    if (!best) best = { ang: 45, pow: 60 };
    A = best.ang; P = best.pow;
    if (err) {
      L = TK.LEVELS[s.level];
      A += (s.rnd() * 2 - 1) * L.errA;
      P *= 1 + (s.rnd() * 2 - 1) * L.errP / 100;
    }
    return { ang: clamp(A, TK.AMIN, TK.AMAX), pow: clamp(P, TK.PMIN, TK.PMAX) };
  };

  function can(s, k) { return !s.over && s.phase === 'aim' && k === s.turn && !(s.mode === 'cpu' && k === 1); }
  /* the player whose turn it is sets the barrel; anything that is not a number is left as it was */
  TK.aim = function (s, k, ang, pow) {
    var t;
    if (!can(s, k)) return false;
    t = s.tanks[k];
    if (typeof ang === 'number' && ang === ang) t.ang = clamp(ang, TK.AMIN, TK.AMAX);
    if (typeof pow === 'number' && pow === pow) t.pow = clamp(pow, TK.PMIN, TK.PMAX);
    return true;
  };
  function launch(s) {
    var k = s.turn, t = s.tanks[k];
    s.shot = shell(s, k, t.ang, t.pow);
    s.count[k]++; s.phase = 'fly'; s.ev.push('fire');
  }
  TK.fire = function (s, k) {
    if (!can(s, k)) return false;
    launch(s);
    return true;
  };

  function blast(s, bx, by) {
    var k, t, d, dmg;
    s.hurt = [0, 0];
    for (k = 0; k < 2; k++) {
      t = s.tanks[k];
      d = dist(bx, by, t.x, surf(s, t.x) - TK.TH / 2);
      if (d < TK.BLAST) {
        dmg = Math.max(1, Math.round(TK.DMG * (1 - d / TK.BLAST)));
        t.hp = Math.max(0, t.hp - dmg); s.hurt[k] = dmg;
      }
    }
  }
  /* a round bite out of every column the burst reaches from above (a column outside the field has no ground, s.g[x] is undefined there, and the comparison is false) */
  function carve(s, cx, cy) {
    var R = TK.CRATER, x, hc, lo, hi;
    for (x = Math.ceil(cx - R); x <= Math.floor(cx + R); x++) {
      hc = Math.sqrt(R * R - (x - cx) * (x - cx));
      lo = cy - hc; hi = cy + hc;
      if (lo < s.g[x] && hi > s.g[x]) s.g[x] = Math.min(TK.H, Math.ceil(hi));
    }
  }
  function burst(s, x, y) {
    blast(s, x, y); carve(s, x, y);
    s.shot = null; s.boom = { x: x, y: y, t: 0 }; s.phase = 'boom';
    s.ev.push('boom');
    if (s.hurt[0] || s.hurt[1]) s.ev.push('hit');
  }

  function end(s, winner) { s.over = true; s.phase = 'over'; s.winner = winner; s.ev.push('over'); }
  function next(s) {
    var wmax = TK.LEVELS[s.level].wind, a = s.tanks[0].hp, b = s.tanks[1].hp;
    if (s.count[0] >= TK.MAXSHOTS && s.count[1] >= TK.MAXSHOTS) { end(s, a > b ? 0 : a < b ? 1 : -1); return; }
    s.turn = 1 - s.turn;
    s.wind = clamp(Math.round(s.wind + (s.rnd() * 2 - 1) * wmax * 0.6), -wmax, wmax);
    s.phase = 'aim'; s.ai = null; s.ev.push('turn');
  }
  function settle(s) {
    var d0 = s.tanks[0].hp <= 0, d1 = s.tanks[1].hp <= 0;
    s.boom = null;
    if (d0 || d1) end(s, d0 && d1 ? -1 : d0 ? 1 : 0);
    else next(s);
  }

  /* the computer's turn: a short think, then the barrel turns to the aim it found, then it fires */
  function think(s, h) {
    var a = s.ai, t = s.tanks[1], da, dp;
    if (!a) { a = s.ai = TK.plan(s, 1, true); a.wait = TK.LEVELS[s.level].think; }
    if (a.wait > 0) { a.wait -= h; return; }
    da = a.ang - t.ang; dp = a.pow - t.pow;
    t.ang = Math.abs(da) <= TK.TURN.a * h ? a.ang : t.ang + (da > 0 ? 1 : -1) * TK.TURN.a * h;
    t.pow = Math.abs(dp) <= TK.TURN.p * h ? a.pow : t.pow + (dp > 0 ? 1 : -1) * TK.TURN.p * h;
    if (t.ang === a.ang && t.pow === a.pow) { s.ai = null; launch(s); }
  }
  function tick(s, h) {
    var r;
    if (s.phase === 'aim') {
      if (s.mode === 'cpu' && s.turn === 1) think(s, h);
    } else if (s.phase === 'fly') {
      r = move(s, s.shot, h, TK.PX);
      if (r === 2) burst(s, s.shot.x, s.shot.y);
      else if (r === 1) { s.shot = null; s.ev.push('gone'); s.phase = 'wait'; s.pause = TK.WAIT; }
    } else if (s.phase === 'boom') {
      s.boom.t += h;
      if (s.boom.t >= TK.BOOM) settle(s);
    } else if (s.phase === 'wait') {
      s.pause -= h;
      if (s.pause <= 0) next(s);
    }
  }
  TK.step = function (s, dt) {
    if (typeof dt !== 'number' || !(dt > 0)) return;
    if (dt > 1) dt = 1;
    s.acc += dt;
    while (s.acc >= STEP) { s.acc -= STEP; tick(s, STEP); }
  };

  /* 'win' or 'lose' for the first player, 'draw', or '' while the match goes on */
  TK.result = function (s) { return !s.over ? '' : s.winner === 0 ? 'win' : s.winner === 1 ? 'lose' : 'draw'; };
  /* the first player's shots in a win against the computer (fewer is better), else 0 */
  TK.score = function (s) { return s.over && s.mode === 'cpu' && s.winner === 0 ? s.count[0] : 0; };
})(typeof window !== 'undefined' ? window : this);
