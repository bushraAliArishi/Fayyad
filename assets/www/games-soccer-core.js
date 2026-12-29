/* games-soccer-core.js (1.23.0): the rules of «كرة قدم», a small football match of two round players and a ball on a pitch seen from above (GAMEC.soccer). No screen, no clock, no browser: only numbers, so that they can be tested.
   The pitch is SC.W x SC.H. The goal lines are at SC.Y0 (the top) and SC.Y1 (the bottom); the mouth of each goal is between SC.GX0 and SC.GX1 and behind it is a pocket as deep as the strip above SC.Y0 (or below SC.Y1) with walls on three sides.
   Player 0 (the person) defends the bottom goal and scores at the top; player 1 (the computer) is the other way round. A goal counts when the whole ball is over the line. Everything else is a wall, and the ball bounces off the walls and the posts.
   A player is a disc (radius SC.PR) that speeds up toward where the person steers it (dx, dy between -1 and 1) at most SC.PV (the computer's own top speed is in SC.LEVELS) and cannot leave the pitch or go into a pocket. The ball (radius SC.BR) rolls on and slows down by itself (SC.BF),
   bounces off the walls (SC.BE) and off the players (SC.PE, and it takes the player's own speed with it, so running into it is a shot). A kick (SC.KS) sends the ball away from the player at once if it is within reach (SC.KREACH); a miss only costs SC.WHIFF seconds, a kick SC.KCD.
   A match lasts SC.TIMES seconds (60, 90 or 120). After each goal and at the start the players stand still for a moment (SC.READY) and go back to their places with the ball in the middle. At the end the one with more goals wins; with the same number of goals
   the next goal wins (up to SC.GOLD seconds, then it is a draw). A ball that has hardly moved for SC.STILL seconds is put back in the middle. Time runs in fixed ticks of 1/120 s inside SC.step, so a match plays the same whatever the size of the steps it is given.
   SC.plan(s, side, P) is the computer's player: every SC.THINK ticks it looks at the ball as it was a moment ago (P.lag), guesses a little ahead (P.pred) and either stands in front of its goal following the ball (when the ball is on the other half) or goes round the ball to get behind it
   and runs through it toward the goal (P.aim is how far it misses the middle of the goal by, P.kick whether it kicks, P.av its top speed). It is the same for either side, so a test can let it play for the person too. Three levels in SC.LEVELS.
   s.ev lists what happened (go, hit, wall, kick, goal, reset, golden, time, over); whoever reads it empties it. s.goals are the goals of each side, s.left the seconds left of the match, s.phase 'ready', 'play', 'goal' or 'over'. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;
  var STEP = 1 / 120, RATE = 120;
  var SC = G.soccer = {
    W: 96, H: 128, Y0: 8, Y1: 120, GX0: 30, GX1: 66, BR: 3, PR: 5,
    PV: 60, PA: 420, BF: 0.6, BE: 0.8, PE: 0.6, BMAX: 160, KS: 105, KREACH: 4, KCD: 0.55, WHIFF: 0.15,
    READY: 0.7, GOALWAIT: 1.2, GOLD: 30, STILL: 4, THINK: 10, TIMES: [60, 90, 120],
    START: { me: [48, 98], foe: [48, 30], ball: [48, 64] }, NEAR: 14,
    LEVELS: [
      { av: 30, lag: 0.35, pred: 0, aim: 20, kick: false, line: 18, over: 2 },
      { av: 40, lag: 0.25, pred: 0.05, aim: 12, kick: true, line: 16, over: 6 },
      { av: 52, lag: 0.14, pred: 0.12, aim: 6, kick: true, line: 15, over: 10 }
    ]
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  /* the walls the ball bounces off: the sides, the two goal lines (each in two pieces) and the three walls of each pocket */
  var SEG = [
    [0, SC.Y0, SC.GX0, SC.Y0], [SC.GX1, SC.Y0, SC.W, SC.Y0], [0, SC.Y1, SC.GX0, SC.Y1], [SC.GX1, SC.Y1, SC.W, SC.Y1], [0, SC.Y0, 0, SC.Y1], [SC.W, SC.Y0, SC.W, SC.Y1],
    [SC.GX0, 0, SC.GX0, SC.Y0], [SC.GX1, 0, SC.GX1, SC.Y0], [SC.GX0, 0, SC.GX1, 0], [SC.GX0, SC.Y1, SC.GX0, SC.H], [SC.GX1, SC.Y1, SC.GX1, SC.H], [SC.GX0, SC.H, SC.GX1, SC.H]
  ];
  SC.SEG = SEG;

  SC.create = function (seed, level, secs) {
    var lv = level === 0 || level === 2 ? level : 1, sc = secs === 60 || secs === 120 ? secs : 90, st = SC.START;
    return {
      seed: seed, level: lv, secs: sc, rnd: G.rng(seed), acc: 0, t: 0, tick: 0, played: 0, limit: sc * RATE, left: sc, golden: false, gold: 0, goldTicks: 0,
      phase: 'ready', pause: SC.READY, goals: [0, 0], last: -1, still: 0, kickReq: false, brain: [null, null], cmd: { dx: 0, dy: 0, kick: false }, ev: [], over: false,
      p: [{ x: st.me[0], y: st.me[1], vx: 0, vy: 0, kd: 0 }, { x: st.foe[0], y: st.foe[1], vx: 0, vy: 0, kd: 0 }],
      b: { x: st.ball[0], y: st.ball[1], vx: 0, vy: 0 }
    };
  };

  function restart(s) {
    var st = SC.START, a = s.p[0], c = s.p[1];
    a.x = st.me[0]; a.y = s.last === 1 ? st.ball[1] + SC.NEAR : st.me[1]; c.x = st.foe[0]; c.y = s.last === 0 ? st.ball[1] - SC.NEAR : st.foe[1];
    a.vx = a.vy = c.vx = c.vy = 0; a.kd = c.kd = 0;
    s.b.x = st.ball[0]; s.b.y = st.ball[1]; s.b.vx = s.b.vy = 0;
    s.phase = 'ready'; s.pause = SC.READY; s.still = 0; s.tick = 0; s.kickReq = false; s.cmd = { dx: 0, dy: 0, kick: false }; s.brain = [null, null];
  }
  function finish(s, bell) {
    s.over = true; s.phase = 'over';
    if (bell) s.ev.push('time');
    s.ev.push('over');
  }

  /* ---------- the computer's player ---------- */
  function brainOf(s, side) {
    if (!s.brain[side]) s.brain[side] = { n: 0, hist: [], err: 0 };
    return s.brain[side];
  }
  SC.plan = function (s, side, P) {
    var br = brainOf(s, side), me = s.p[side], dir = side === 0 ? -1 : 1, goalY = dir > 0 ? SC.Y1 : SC.Y0, ownY = dir > 0 ? SC.Y0 : SC.Y1, think = SC.THINK / RATE;
    var lagN = Math.round(P.lag / think), n = br.hist.length, pb, pp, bx, by, vx, vy, t, mine, tx, ty, ux, uy, dl, rx, ry, along, lat, R = SC.PR + SC.BR, sgn, kick = false, dx, dy, m, slow = 5;
    br.hist.push({ x: s.b.x, y: s.b.y }); n++;
    if (n > 14) { br.hist.shift(); n--; }
    pb = br.hist[Math.max(0, n - 1 - lagN)]; pp = br.hist[Math.max(0, n - 2 - lagN)];
    vx = (pb.x - pp.x) / think; vy = (pb.y - pp.y) / think;
    bx = clamp(pb.x + vx * P.pred, SC.BR, SC.W - SC.BR); by = clamp(pb.y + vy * P.pred, SC.Y0 + SC.BR, SC.Y1 - SC.BR);
    if (br.n % 6 === 0) br.err = (s.rnd() - 0.5) * 2 * P.aim;
    br.n++;
    mine = dir > 0 ? by < SC.H / 2 + P.over : by > SC.H / 2 - P.over;
    if (!mine) {
      /* the ball is on the other half: stand in front of the goal and follow it sideways */
      ty = ownY + dir * P.line; tx = bx;
      if (vy * dir < -8) {
        /* a ball coming toward the goal: wait where it will cross the line (it may bounce off a side wall on the way) */
        t = Math.min(0.8, (ty - by) / vy); tx = bx + vx * t;
        if (tx < SC.BR) tx = 2 * SC.BR - tx; else if (tx > SC.W - SC.BR) tx = 2 * (SC.W - SC.BR) - tx;
      }
      tx = clamp(tx, SC.GX0 + 3, SC.GX1 - 3);
    } else {
      dx = SC.W / 2 + br.err - bx; dy = goalY - by; dl = Math.sqrt(dx * dx + dy * dy) || 1; ux = dx / dl; uy = dy / dl;
      rx = me.x - bx; ry = me.y - by;
      along = rx * ux + ry * uy; lat = rx * -uy + ry * ux;
      if (along > -R * 0.6) {
        /* in front of the ball (or beside it): go round it to a place to the side and a little behind it */
        sgn = lat >= 0 ? 1 : -1;
        tx = bx - ux * R * 0.5 + -uy * sgn * (R + 6); ty = by - uy * R * 0.5 + ux * sgn * (R + 6);
      } else if (Math.abs(lat) > 4) {
        /* behind the ball but off its line: get on the line a little behind it */
        tx = bx - ux * (R + 4); ty = by - uy * (R + 4);
      } else {
        /* behind it and on the line: run through the ball toward the goal */
        tx = bx + ux * 8; ty = by + uy * 8;
        kick = P.kick && Math.sqrt(rx * rx + ry * ry) <= R + SC.KREACH - 1;
      }
    }
    dx = tx - me.x; dy = ty - me.y; m = Math.sqrt(dx * dx + dy * dy);
    if (m > slow) { dx /= m; dy /= m; } else { dx /= slow; dy /= slow; }
    return { dx: dx, dy: dy, kick: kick };
  };

  /* ---------- one tick ---------- */
  function doKick(s, k) {
    var p = s.p[k], b = s.b, dx = b.x - p.x, dy = b.y - p.y, d = Math.sqrt(dx * dx + dy * dy);
    if (p.kd > 0) return;
    if (d > SC.PR + SC.BR + SC.KREACH) { p.kd = SC.WHIFF; return; }
    if (d < 1e-6) { dx = 0; dy = k === 0 ? -1 : 1; d = 1; }
    b.vx = dx / d * SC.KS; b.vy = dy / d * SC.KS; p.kd = SC.KCD;
    s.ev.push('kick');
  }
  function wallHit(s) {
    var b = s.b, i, sg, ex, ey, t, qx, qy, dx, dy, d, nx, ny, vn, hit = 0;
    for (i = 0; i < SEG.length; i++) {
      sg = SEG[i]; ex = sg[2] - sg[0]; ey = sg[3] - sg[1];
      t = clamp(((b.x - sg[0]) * ex + (b.y - sg[1]) * ey) / (ex * ex + ey * ey), 0, 1);
      qx = sg[0] + ex * t; qy = sg[1] + ey * t; dx = b.x - qx; dy = b.y - qy; d = Math.sqrt(dx * dx + dy * dy);
      if (d < SC.BR) {
        if (d < 1e-6) {
          nx = -ey; ny = ex; d = Math.sqrt(nx * nx + ny * ny); nx /= d; ny /= d;
          if ((SC.W / 2 - qx) * nx + (SC.H / 2 - qy) * ny < 0) { nx = -nx; ny = -ny; }
        } else { nx = dx / d; ny = dy / d; }
        b.x = qx + nx * SC.BR; b.y = qy + ny * SC.BR;
        vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { b.vx -= (1 + SC.BE) * vn * nx; b.vy -= (1 + SC.BE) * vn * ny; hit = Math.max(hit, -vn); }
      }
    }
    return hit;
  }
  function playerHit(s) {
    var b = s.b, k, p, dx, dy, d, nx, ny, vn, R = SC.PR + SC.BR, hit = 0;
    for (k = 0; k < 2; k++) {
      p = s.p[k]; dx = b.x - p.x; dy = b.y - p.y; d = Math.sqrt(dx * dx + dy * dy);
      if (d < R) {
        if (d < 1e-6) { nx = 0; ny = k === 0 ? -1 : 1; } else { nx = dx / d; ny = dy / d; }
        b.x = p.x + nx * R; b.y = p.y + ny * R;
        vn = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
        if (vn < 0) { b.vx -= (1 + SC.PE) * vn * nx; b.vy -= (1 + SC.PE) * vn * ny; hit = Math.max(hit, -vn); }
      }
    }
    return hit;
  }
  function keepIn(p) {
    var x = clamp(p.x, SC.PR, SC.W - SC.PR), y = clamp(p.y, SC.Y0 + SC.PR, SC.Y1 - SC.PR);
    if (x !== p.x) { p.x = x; p.vx = 0; }
    if (y !== p.y) { p.y = y; p.vy = 0; }
  }
  function drive(p, ux, uy, vmax) {
    var m = Math.sqrt(ux * ux + uy * uy), tx, ty, dx, dy, d, a = SC.PA * STEP;
    if (m > 1) { ux /= m; uy /= m; }
    tx = ux * vmax; ty = uy * vmax; dx = tx - p.vx; dy = ty - p.vy; d = Math.sqrt(dx * dx + dy * dy);
    if (d <= a) { p.vx = tx; p.vy = ty; } else { p.vx += dx / d * a; p.vy += dy / d * a; }
    p.x += p.vx * STEP; p.y += p.vy * STEP; keepIn(p);
  }

  function score(s, side) {
    s.goals[side]++; s.last = side; s.ev.push('goal');
    s.b.vx = s.b.vy = 0; s.p[0].vx = s.p[0].vy = s.p[1].vx = s.p[1].vy = 0;
    if (s.golden) { finish(s, false); return; }
    s.phase = 'goal'; s.pause = SC.GOALWAIT;
  }

  function tick(s, inp) {
    var P = SC.LEVELS[s.level], a = s.p[0], c = s.p[1], b = s.b, i, k, d, nx, ny, sp, hit, wall, ov, R2 = SC.PR * 2, ix = 0, iy = 0;
    s.t += STEP;
    if (s.phase === 'ready') { s.pause -= STEP; if (s.pause <= 1e-9) { s.phase = 'play'; s.ev.push('go'); } return; }
    if (s.phase === 'goal') { s.pause -= STEP; if (s.pause <= 1e-9) restart(s); return; }
    if (inp) { ix = clamp(num(inp.dx), -1, 1); iy = clamp(num(inp.dy), -1, 1); }
    if (s.kickReq) { s.kickReq = false; doKick(s, 0); }
    if (s.tick % SC.THINK === 0) s.cmd = SC.plan(s, 1, P);
    s.tick++;
    if (s.cmd.kick) { s.cmd.kick = false; doKick(s, 1); }
    a.kd = Math.max(0, a.kd - STEP); c.kd = Math.max(0, c.kd - STEP);
    drive(a, ix, iy, SC.PV); drive(c, s.cmd.dx, s.cmd.dy, P.av);
    /* the two players do not go through each other */
    nx = c.x - a.x; ny = c.y - a.y; d = Math.sqrt(nx * nx + ny * ny);
    if (d < R2) {
      if (d < 1e-6) { nx = 0; ny = 1; d = 1; }
      ov = (R2 - d) / 2; nx /= d; ny /= d;
      a.x -= nx * ov; a.y -= ny * ov; c.x += nx * ov; c.y += ny * ov; keepIn(a); keepIn(c);
    }
    /* the ball rolls on, slowing down, and is pushed out of whatever it is in */
    sp = Math.exp(-SC.BF * STEP); b.vx *= sp; b.vy *= sp; b.x += b.vx * STEP; b.y += b.vy * STEP;
    hit = 0; wall = 0;
    for (i = 0; i < 3; i++) { hit = Math.max(hit, playerHit(s)); wall = Math.max(wall, wallHit(s)); }
    /* a ball pinned between a player and a wall stops the player */
    for (k = 0; k < 2; k++) {
      d = Math.sqrt((b.x - s.p[k].x) * (b.x - s.p[k].x) + (b.y - s.p[k].y) * (b.y - s.p[k].y));
      if (d < SC.PR + SC.BR - 1e-6 && d > 1e-6) {
        ov = SC.PR + SC.BR - d; s.p[k].x -= (b.x - s.p[k].x) / d * ov; s.p[k].y -= (b.y - s.p[k].y) / d * ov; keepIn(s.p[k]);
      }
    }
    sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (sp > SC.BMAX) { b.vx *= SC.BMAX / sp; b.vy *= SC.BMAX / sp; sp = SC.BMAX; }
    if (hit > 12) s.ev.push('hit');
    if (wall > 25) s.ev.push('wall');
    s.still = sp < 4 ? s.still + 1 : 0;
    if (b.y < SC.Y0 - SC.BR) { score(s, 0); return; }
    if (b.y > SC.Y1 + SC.BR) { score(s, 1); return; }
    if (s.still >= SC.STILL * RATE) { restart(s); s.ev.push('reset'); return; }
    if (!s.golden) {
      s.played++; s.left = (s.limit - s.played) / RATE;
      if (s.played >= s.limit) {
        s.left = 0;
        if (s.goals[0] !== s.goals[1]) finish(s, true);
        else { s.golden = true; s.goldTicks = 0; s.ev.push('golden'); }
      }
    } else {
      s.goldTicks++;
      if (s.goldTicks >= SC.GOLD * RATE) finish(s, true);
    }
  }

  /* the person steers with inp.dx, inp.dy (between -1 and 1; more than that is brought back to 1) and asks for a kick with inp.kick (it counts for the first moment of this call) */
  SC.step = function (s, dt, inp) {
    if (s.over || typeof dt !== 'number' || !(dt > 0)) return;
    if (inp && inp.kick && s.phase === 'play') s.kickReq = true;
    s.acc += Math.min(dt, 1);
    while (s.acc >= STEP - 1e-9 && !s.over) { s.acc -= STEP; tick(s, inp); }
    s.kickReq = false;
  };
  SC.result = function (s) { return !s.over ? '' : s.goals[0] > s.goals[1] ? 'win' : s.goals[0] < s.goals[1] ? 'lose' : 'draw'; };
  /* what is kept as the best: the goals by which a match was won */
  SC.score = function (s) { return s.over && s.goals[0] > s.goals[1] ? s.goals[0] - s.goals[1] : 0; };
})(typeof window !== 'undefined' ? window : this);
