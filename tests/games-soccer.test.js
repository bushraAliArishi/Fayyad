/* tests/games-soccer.test.js (1.23.0): the rules of «كرة قدم» (assets/www/games-soccer-core.js), as numbers, in node. Three parts:
   1) the real file: the numbers, the start, the steps of time, the movement of a player, the ball (friction, walls, posts, pockets, speed limit, no way out), the contact of ball and player (a player running into it, a ball
      pinned against a wall), the kick (reach, cooldown, a miss), goals (the whole ball over the line), the match (clock, end, the next goal wins, a draw), a ball that stays still, the computer's player one decision at a time (stand in
      front of the goal, wait where a shot will cross the line, go round the ball, get behind it, run through it, the lag, the mistake in aiming, the same for either side) and whole matches played by scripted players of different quality
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-soccer-core.js', 'soccer');

const NUM = {
  W: 96, H: 128, Y0: 8, Y1: 120, GX0: 30, GX1: 66, BR: 3, PR: 5, PV: 60, PA: 420, BF: 0.6, BE: 0.8, PE: 0.6, BMAX: 160, KS: 105, KREACH: 4, KCD: 0.55, WHIFF: 0.15,
  READY: 0.7, GOALWAIT: 1.2, GOLD: 30, STILL: 4, THINK: 10, NEAR: 14
};
const LEVELS = [
  { av: 30, lag: 0.35, pred: 0, aim: 20, kick: false, line: 18, over: 2 },
  { av: 40, lag: 0.25, pred: 0.05, aim: 12, kick: true, line: 16, over: 6 },
  { av: 52, lag: 0.14, pred: 0.12, aim: 6, kick: true, line: 15, over: 10 }
];

let runs = 0;
function battery(L, deep) {
  /* the first run is the real file and collects every failure; a run on a breakage stops at the first failed check (that is all it has to show) */
  const mutant = runs++ > 0, c = S.counter(), ok0 = c.ok, near = c.near, G = L.G, SC = G.soccer, T = 1 / 120;
  const ok = (cond, msg) => { ok0(cond, msg); if (mutant && !cond) throw new Error(msg); };
  c.ok = ok;
  const REAL = JSON.parse(JSON.stringify(SC.LEVELS));
  const setAI = on => SC.LEVELS.forEach((P, i) => { P.av = on ? REAL[i].av : 0; P.kick = on ? REAL[i].kick : false; });
  const fresh = (lv, seed, secs) => SC.create(seed === undefined ? 5 : seed, lv === undefined ? 1 : lv, secs);
  const run = (s, ticks, inp) => { for (let i = 0; i < ticks; i++) SC.step(s, T, inp); };
  const has = (s, name) => s.ev.indexOf(name) >= 0;
  const count = (s, name) => s.ev.filter(e => e === name).length;
  const dist = (a, b) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  const speed = b => Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  const lcg = (() => { let x = 20261228; return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; })();
  /* a match in play with the computer's players held still (setAI(false) at the start) and everything placed by hand */
  const arena = o => {
    o = o || {};
    const s = fresh(o.level, o.seed, o.secs), b = o.ball || [48, 64, 0, 0], me = o.me || [14, 108], foe = o.foe || [82, 20];
    s.phase = 'play'; s.pause = 0; s.tick = 1;
    s.b.x = b[0]; s.b.y = b[1]; s.b.vx = b[2] || 0; s.b.vy = b[3] || 0;
    s.p[0].x = me[0]; s.p[0].y = me[1]; s.p[1].x = foe[0]; s.p[1].y = foe[1];
    return s;
  };

  /* ---------- the numbers ---------- */
  for (const k of Object.keys(NUM)) ok(SC[k] === NUM[k], 'SC.' + k + ' is ' + NUM[k] + ' (it is ' + SC[k] + ')');
  ok(JSON.stringify(SC.TIMES) === '[60,90,120]', 'the matches last 60, 90 or 120 seconds');
  ok(JSON.stringify(SC.START) === '{"me":[48,98],"foe":[48,30],"ball":[48,64]}', 'the places of the start');
  ok(JSON.stringify(SC.LEVELS) === JSON.stringify(LEVELS), 'the three levels of the computer are as they were tuned');
  ok(SC.SEG.length === 12, 'twelve walls: the sides, the goal lines in two pieces each and three walls round each pocket');
  ok(SC.SEG.every(g => g.length === 4 && g.every(v => typeof v === 'number')), 'every wall is a line from one point to another');
  ok(SC.Y0 === SC.H - SC.Y1, 'the two pockets are equally deep');
  ok(SC.GX0 + SC.GX1 === SC.W, 'the goal is in the middle of the width');
  ok(Math.abs((SC.Y0 + SC.Y1) / 2 - SC.H / 2) < 1e-9 && SC.START.ball[1] === SC.H / 2, 'the middle of the pitch is the middle of the field and the ball starts there');
  ok(SC.START.me[1] - SC.START.ball[1] === SC.START.ball[1] - SC.START.foe[1], 'the two players start equally far from the ball');
  ok(SC.KS < SC.BMAX && SC.KREACH > 0 && SC.PV * (1 + SC.PE) < SC.KS + 0.1 * SC.PV, 'a kick is a bit stronger than a run-in at full speed');
  setAI(false);

  /* ---------- the start ---------- */
  const s0 = fresh(1, 7, 60);
  ok(s0.phase === 'ready' && near(s0.pause, SC.READY) && s0.goals[0] === 0 && s0.goals[1] === 0 && !s0.over && s0.ev.length === 0, 'a new match waits to start, with no goals and nothing happened');
  ok(s0.p[0].x === 48 && s0.p[0].y === 98 && s0.p[1].x === 48 && s0.p[1].y === 30 && s0.b.x === 48 && s0.b.y === 64 && speed(s0.b) === 0, 'the players and the ball stand in their places');
  ok(s0.secs === 60 && s0.limit === 7200 && s0.left === 60 && s0.played === 0 && s0.last === -1 && !s0.golden, 'the clock of a 60 second match');
  ok(fresh(1, 5, 120).limit === 14400 && fresh(1, 5, 120).left === 120 && fresh(1, 5, 90).limit === 10800, 'the clock of a 120 and a 90 second match');
  ok(fresh(1, 5, 45).secs === 90 && fresh(1, 5, 'x').secs === 90 && fresh(1, 5).secs === 90 && fresh(1, 5, 61).secs === 90, 'any other length is a match of 90 seconds');
  ok(fresh(0).level === 0 && fresh(2).level === 2 && fresh(1).level === 1, 'levels 0, 1 and 2 are kept');
  ok([3, 7, -1, 1.5, 0.5, '2', '0', 'x', null, undefined, NaN, [], {}].every(v => fresh(v).level === 1), 'anything else is the middle level (3, 7, -1, 1.5, "2", "x", null, undefined, NaN ...)');
  ok(SC.create(9, 1).rnd() === SC.create(9, 1).rnd() && SC.create(9, 1).rnd() !== SC.create(10, 1).rnd(), 'the seed makes the random numbers');
  ok(JSON.stringify(fresh(1, 3)) === JSON.stringify(fresh(1, 3)), 'two matches made the same way are the same');
  ok(s0.p[0].kd === 0 && s0.p[1].kd === 0 && s0.cmd.dx === 0 && s0.cmd.dy === 0 && s0.cmd.kick === false && s0.brain[0] === null && s0.brain[1] === null && s0.kickReq === false, 'nothing is cooling down or planned at the start');

  /* ---------- the steps of time ---------- */
  {
    const s = arena(), before = JSON.stringify(s);
    for (const bad of [0, -1, NaN, '1', undefined, null, {}, [], true]) SC.step(s, bad, { dx: 1, dy: 0 });
    ok(JSON.stringify(s) === before, 'a step that is not a positive number does nothing');
    const e = arena(); SC.step(e, 5, { dx: 1, dy: 0 });
    ok(Math.round(e.t * 120) === 120, 'one step is at most one second (' + Math.round(e.t * 120) + ' ticks)');
    const h = arena(); SC.step(h, T / 2, { dx: 1, dy: 0 }); SC.step(h, T / 2, { dx: 1, dy: 0 });
    ok(Math.round(h.t * 120) === 1 && h.p[0].vx > 0, 'two half ticks make one tick');
    const t2 = arena(); SC.step(t2, T * 0.9, { dx: 1, dy: 0 });
    ok(t2.t === 0 && t2.p[0].vx === 0, 'less than a tick does nothing yet');
    const key = s => JSON.stringify([s.t, s.b, s.p, s.goals, s.phase, s.played, s.left]);
    const sets = [[360, T], [180, 1 / 60], [90, 1 / 30], [60, 0.05], [3, 1]];
    const ref = [];
    for (const [n, d] of sets) {
      const q = arena({ ball: [40, 40, 50, 30] }); for (let i = 0; i < n; i++) SC.step(q, d, { dx: 0.5, dy: -0.3 });
      ref.push(key(q));
    }
    ok(ref.every(k => k === ref[0]), 'three seconds play the same in steps of 1/120, 1/60, 1/30, 1/20 or a whole second');
    const q = arena(); SC.step(q, 0.5, { dx: 1, dy: 0 }); const q2 = arena(); run(q2, 60, { dx: 1, dy: 0 });
    ok(key(q) === key(q2), 'one long step is the same as many ticks with the same steering');
  }

  /* ---------- the wait at the start ---------- */
  {
    const s = fresh(1, 5);
    for (let i = 0; i < 83; i++) SC.step(s, T, { dx: 1, dy: -1, kick: true });
    ok(s.phase === 'ready' && s.ev.length === 0 && s.p[0].x === 48 && s.p[0].y === 98 && s.played === 0, 'for 83 ticks nothing moves, nothing is counted and steering is ignored');
    SC.step(s, T, { dx: 1, dy: 0 });
    ok(s.phase === 'play' && count(s, 'go') === 1, 'on the 84th tick (0.7 s) the match starts');
    run(s, 12, { dx: 1, dy: 0 });
    ok(s.p[0].vx > 0 && s.played === 12 && near(s.left, 90 - 12 / 120, 1e-9), 'then the clock runs and the player moves');
  }

  /* ---------- a player ---------- */
  {
    let s = arena({ me: [48, 98] });
    run(s, 12, { dx: 1, dy: 0 });
    ok(near(s.p[0].vx, 42, 1e-9) && s.p[0].vy === 0 && near(s.p[0].x, 50.275, 1e-9), 'it speeds up by 420 a second: 42 after 0.1 s, and moved 2.275');
    s = arena({ me: [48, 98] }); run(s, 17, { dx: 1, dy: 0 });
    ok(near(s.p[0].vx, 59.5, 1e-9), 'one tick before full speed it is 59.5');
    SC.step(s, T, { dx: 1, dy: 0 });
    ok(near(s.p[0].vx, 60, 1e-9) && near(s.p[0].x, 52.9625, 1e-9), 'full speed 60 on the 18th tick, never more');
    run(s, 60, { dx: 1, dy: 0 });
    ok(near(s.p[0].vx, 60, 1e-9), 'and it stays 60');
    s = arena({ me: [20, 30] }); run(s, 40, { dx: 1, dy: 1 });
    ok(near(speed(s.p[0]), 60, 1e-9) && near(s.p[0].vx, s.p[0].vy, 1e-9) && s.p[0].vx > 42 && s.p[0].vx < 43, 'across, it is no faster: 60 along the slant (42.4 each way)');
    const a = arena({ me: [48, 98] }), b = arena({ me: [48, 98] });
    run(a, 30, { dx: 5, dy: 0 }); run(b, 30, { dx: 1, dy: 0 });
    ok(a.p[0].x === b.p[0].x && a.p[0].vx === b.p[0].vx, 'steering of 5 is the same as 1');
    const big = arena({ me: [48, 98] }); run(big, 30, { dx: 1e308, dy: -1e308 });
    ok(isFinite(big.p[0].x) && isFinite(big.p[0].y) && near(speed(big.p[0]), 60, 1e-6), 'huge steering is no faster');
    const n = arena({ me: [48, 98] }); run(n, 30, { dx: NaN, dy: 'x' }); run(n, 30, { dx: undefined, dy: Infinity }); run(n, 30, { dx: '1', dy: true }); run(n, 30, { dx: [1], dy: {} }); run(n, 30, { dx: null, dy: -Infinity });
    ok(n.p[0].x === 48 && n.p[0].y === 98 && n.p[0].vx === 0 && n.p[0].vy === 0, 'steering that is not a number (NaN, text, infinity, true, a list, null) is no steering at all');
    const nn = arena({ me: [48, 98] }); run(nn, 30, null); run(nn, 30, {}); run(nn, 30);
    ok(nn.p[0].x === 48 && nn.p[0].y === 98, 'no steering at all is standing still');
    s = arena({ me: [48, 98] }); run(s, 40, { dx: 1, dy: 0 }); run(s, 17, { dx: 0, dy: 0 });
    ok(near(s.p[0].vx, 0.5, 1e-9), 'letting go it slows down at the same rate: 0.5 left after 17 ticks');
    SC.step(s, T, { dx: 0, dy: 0 });
    ok(s.p[0].vx === 0, 'and stops on the 18th');
    s = arena({ me: [48, 98] }); run(s, 40, { dx: 1, dy: 0 }); run(s, 12, { dx: -1, dy: 0 });
    ok(near(s.p[0].vx, 18, 1e-9), 'turning round takes the speed through zero: 60 - 42 = 18 after 0.1 s');
    for (const [name, inp, key, val, vkey] of [['right', { dx: 1, dy: 0 }, 'x', 91, 'vx'], ['left', { dx: -1, dy: 0 }, 'x', 5, 'vx'], ['up', { dx: 0, dy: -1 }, 'y', 13, 'vy'], ['down', { dx: 0, dy: 1 }, 'y', 115, 'vy']]) {
      const w = arena({ me: [48, 64] }); run(w, 360, inp);
      ok(near(w.p[0][key], val, 1e-9) && w.p[0][vkey] === 0, 'a player stops at the ' + name + ' edge (' + key + ' = ' + val + ', not into the pocket) with that speed gone');
    }
    const cr = arena({ me: [48, 64] }); run(cr, 360, { dx: 1, dy: -1 });
    ok(near(cr.p[0].x, 91, 1e-9) && near(cr.p[0].y, 13, 1e-9), 'in a corner it stops in both ways');
    const sl = arena({ me: [86, 64] }); run(sl, 120, { dx: 1, dy: 0.5 });
    ok(near(sl.p[0].x, 91, 1e-9) && sl.p[0].y > 64 && sl.p[0].vy > 20, 'along a wall it goes on sliding');
  }

  /* ---------- the two players are not in each other ---------- */
  {
    const s = arena({ me: [48, 80], foe: [48, 60], ball: [80, 100, 0, 0] });
    run(s, 60, { dx: 0, dy: -1 });
    ok(dist(s.p[0], s.p[1]) >= 10 - 1e-9, 'running into the other player never gets nearer than two radii (' + dist(s.p[0], s.p[1]).toFixed(3) + ')');
    ok(s.p[1].y < 56 && s.p[1].y > 50 && s.p[1].x === 48, 'the other one is pushed too, straight up the pitch (to ' + s.p[1].y.toFixed(2) + ')');
    const o = arena({ me: [48, 64], foe: [48, 64], ball: [80, 100, 0, 0] }); run(o, 3, { dx: 0, dy: 0 });
    ok(dist(o.p[0], o.p[1]) >= 10 - 1e-9 && o.p[0].y !== o.p[1].y, 'two on the same spot are pushed apart (one up, one down)');
    const w = arena({ me: [8, 64], foe: [8, 64.5], ball: [80, 100, 0, 0] }); run(w, 30, { dx: -1, dy: 0 });
    ok(w.p[0].x >= 5 - 1e-9 && w.p[1].x >= 5 - 1e-9 && w.p[0].y >= 13 - 1e-9, 'and neither is pushed out of the pitch');
  }

  /* ---------- the ball on its own ---------- */
  {
    let s = arena({ ball: [20, 64, 80, 0] }), x = 20, v = 80;
    run(s, 60);
    for (let i = 0; i < 60; i++) { v *= Math.exp(-SC.BF / 120); x += v * T; }
    ok(near(s.b.vx, 80 * Math.exp(-0.3), 1e-9) && near(s.b.x, x, 1e-9) && s.b.vy === 0 && s.b.y === 64, 'it rolls and slows down by e^(-0.6 t): 80 becomes 59.26 after half a second');
    s = arena({ ball: [20, 64, 0, 0] }); run(s, 100);
    ok(s.b.x === 20 && s.b.y === 64, 'a ball at rest stays');
    s = arena({ ball: [20, 64, 500, 0] }); SC.step(s, T);
    ok(near(speed(s.b), 160, 1e-9), 'no ball is faster than 160');
    s = arena({ ball: [20, 64, 100, 0] }); SC.step(s, T);
    ok(near(speed(s.b), 100 * Math.exp(-0.005), 1e-9), 'and one that is not is not cut');
    for (const [name, ball, axis, wallPos, side] of [['right wall', [80, 64, 100, 0], 'x', 93, 1], ['left wall', [16, 64, -100, 0], 'x', 3, -1], ['top wall', [15, 24, 0, -100], 'y', 11, -1], ['bottom wall', [15, 104, 0, 100], 'y', 117, 1]]) {
      const w = arena({ ball: ball, me: [48, 40], foe: [48, 90] });
      let before = 0, after = 0, k, at = null;
      const vk = axis === 'x' ? 'vx' : 'vy';
      for (k = 0; k < 120; k++) { before = w.b[vk]; SC.step(w, T); if (Math.sign(w.b[vk]) !== Math.sign(before)) { after = w.b[vk]; at = w.b[axis]; break; } }
      ok(at !== null && near(after / before, -SC.BE * Math.exp(-SC.BF / 120), 1e-9), 'it bounces off the ' + name + ' with 0.8 of its speed (' + (after / before).toFixed(4) + ')');
      ok(near(at, wallPos, 1e-9), 'at the ' + name + ' its middle is a radius away (' + axis + ' = ' + wallPos + ')');
      const other = axis === 'x' ? 'vy' : 'vx';
      ok(w.b[other] === 0, 'and the other way it is not changed');
      run(w, 100);
      ok(side * (w.b[axis] - wallPos) <= 1e-9, 'it does not come back through');
    }
    s = arena({ ball: [80, 20, 70, -70], me: [14, 108], foe: [14, 100] }); let b0 = null;
    for (let i = 0; i < 60 && !b0; i++) { const pv = s.b.vy; SC.step(s, T); if (s.b.vx < 0) b0 = [pv, s.b.vy]; }
    ok(b0 && near(b0[1], b0[0] * Math.exp(-0.005), 1e-9), 'along a wall the speed is kept');
    s = arena({ ball: [15, 24, 0, -40] }); run(s, 60);
    ok(has(s, 'wall') && count(s, 'wall') === 1, 'a bounce at 40 is heard once');
    s = arena({ ball: [15, 14, 0, -15] }); run(s, 80);
    ok(!has(s, 'wall') && s.b.vy > 0, 'a bounce at 15 is not (it did bounce: ' + s.b.vy.toFixed(2) + ')');
    s = arena({ ball: [15, 11, 0, 0] });
    s.b.y = 8; SC.step(s, T);
    ok(near(s.b.y, 11, 1e-9) && isFinite(s.b.x), 'a ball exactly on a wall is pushed to the pitch side (not lost)');
  }

  /* ---------- posts, pockets and no way out ---------- */
  {
    const away = { me: [90, 64], foe: [6, 64] };
    for (const [x, kind] of [[20, 'wall'], [28.5, 'wall'], [30, 'wall'], [31.5, 'post'], [33, 'goal'], [48, 'goal'], [63, 'goal'], [64.5, 'post'], [66, 'wall'], [70, 'wall']]) {
      const up = arena({ ball: [x, 40, 0, -120], me: away.me, foe: away.foe }), dn = arena({ ball: [x, 88, 0, 120], me: away.me, foe: away.foe });
      let minY = 999, maxY = -1, k = 0;
      while (up.phase === 'play' && k++ < 120) { SC.step(up, T); minY = Math.min(minY, up.b.y); }
      k = 0; while (dn.phase === 'play' && k++ < 120) { SC.step(dn, T); maxY = Math.max(maxY, dn.b.y); }
      const what = kind === 'goal' ? 'goes in' : kind === 'post' ? 'is turned away by the post' : 'is stopped by the goal line';
      ok(up.goals[0] === (kind === 'goal' ? 1 : 0) && up.goals[1] === 0, 'at the top, a shot up at x = ' + x + ' ' + what);
      ok(dn.goals[1] === (kind === 'goal' ? 1 : 0) && dn.goals[0] === 0, 'at the bottom, a shot down at x = ' + x + ' ' + what);
      if (kind === 'wall') ok(near(minY, 11, 1e-6) && near(maxY, 117, 1e-6), 'x = ' + x + ': the middle of the ball stays 3 from the goal line (' + minY.toFixed(2) + ', ' + maxY.toFixed(2) + ')');
      if (kind === 'post') ok(minY > 10.3 && minY < 10.8 && maxY > 117.2 && maxY < 117.7, 'x = ' + x + ': it gets to the post and no further (' + minY.toFixed(2) + ', ' + maxY.toFixed(2) + ')');
      if (kind === 'goal') ok(up.b.y < 5 && up.b.y > 3 && dn.b.y > 123 && dn.b.y < 125, 'x = ' + x + ': it is whole over the line when it counts (' + up.b.y.toFixed(2) + ', ' + dn.b.y.toFixed(2) + ')');
    }
    let s;
    for (const [x, y, vx, name, side] of [[33.5, 6, -60, 'top left', -1], [62.5, 6, 60, 'top right', 1], [33.5, 122, -60, 'bottom left', -1], [62.5, 122, 60, 'bottom right', 1]]) {
      const w = arena({ ball: [x, y, vx, 0], me: [90, 64], foe: [6, 64] }); let ext = side * x;
      for (let i = 0; i < 20; i++) { SC.step(w, T); ext = Math.max(ext, side * w.b.x); }
      ok(side * w.b.x <= (side > 0 ? 63 : -33) + 1e-9 && ext <= (side > 0 ? 63 : -33) + 1e-9 && side * w.b.vx < 0 && w.goals[0] + w.goals[1] === 0, 'the ' + name + ' wall of the pocket sends a ball back: it never gets past ' + (side > 0 ? '63' : '33') + ' and no goal is counted');
    }
    s = arena({ ball: [48, 6, 0, -30] }); SC.step(s, T);
    ok(s.goals[0] === 0 && s.b.y < 6, 'a ball with its middle over the line by two is not yet in');
    /* the ball never leaves the pitch and its pockets, whatever is done to it */
    let bad = 0, pockets = 0, worst = '';
    for (let n = 0; n < 40; n++) {
      const q = fresh(n % 3, 100 + n, 60); q.phase = 'play'; q.pause = 0;
      q.b.x = 10 + lcg() * 76; q.b.y = 14 + lcg() * 100; q.b.vx = (lcg() - 0.5) * 400; q.b.vy = (lcg() - 0.5) * 400;
      q.p[0].x = 10 + lcg() * 76; q.p[0].y = 14 + lcg() * 100; q.p[1].x = 10 + lcg() * 76; q.p[1].y = 14 + lcg() * 100;
      setAI(true);
      for (let i = 0; i < 900 && !q.over; i++) {
        SC.step(q, T, { dx: Math.sin(i * 0.05 + n) * 1.5, dy: Math.cos(i * 0.031 + n * 2) * 1.5, kick: i % 17 === 0 });
        if (i % 90 === 0 && q.phase === 'play') { q.b.vx = (lcg() - 0.5) * 400; q.b.vy = (lcg() - 0.5) * 400; }
        const b = q.b, p = q.p;
        const inside = b.x >= 3 - 1e-6 && b.x <= 93 + 1e-6 && b.y >= 3 - 1e-6 && b.y <= 125 + 1e-6 && (b.y >= 8 - 1e-9 && b.y <= 120 + 1e-9 || b.x >= 33 - 1e-6 && b.x <= 63 + 1e-6);
        const pin = p.every(z => z.x >= 5 - 1e-6 && z.x <= 91 + 1e-6 && z.y >= 13 - 1e-6 && z.y <= 115 + 1e-6);
        if (b.y < 8 || b.y > 120) pockets++;
        let wd = 1e9; for (const sg of SC.SEG) { const ex = sg[2] - sg[0], ey = sg[3] - sg[1], t = Math.max(0, Math.min(1, ((b.x - sg[0]) * ex + (b.y - sg[1]) * ey) / (ex * ex + ey * ey))); wd = Math.min(wd, Math.sqrt((b.x - sg[0] - ex * t) * (b.x - sg[0] - ex * t) + (b.y - sg[1] - ey * t) * (b.y - sg[1] - ey * t))); }
        const touching = p.some(z => dist(z, b) < 8 - 1e-6);
        if (wd < 3 - 1e-6 || touching) { bad++; if (!worst) worst = 'match ' + n + ' tick ' + i + ' ball in a wall (' + wd.toFixed(2) + ') or a player'; }
        if (!inside || !pin || !isFinite(b.x + b.y + b.vx + b.vy)) { bad++; if (!worst) worst = 'match ' + n + ' tick ' + i + ' ball ' + b.x.toFixed(2) + ',' + b.y.toFixed(2); }
        if (q.phase === 'goal') q.ev.length = 0;
      }
      setAI(false);
    }
    ok(bad === 0, 'in 40 wild matches of 7.5 s the ball is always inside the pitch or a pocket, never in a wall or a player, and the players stay inside the pitch (' + worst + ')');
    ok(pockets > 0, 'and those matches did take the ball into the pockets (' + pockets + ' ticks)');
    for (const [name, x, y, vx, vy] of [['into the left post from the side', 40, 8.5, -150, 0], ['into the right post from the side', 56, 8.5, 150, 0], ['into a corner', 6, 14, -110, -110], ['into the bottom left post', 40, 119.5, -150, 0],
      ['into the bottom right corner', 90, 114, 110, 110], ['along the bottom line', 70, 117, 160, 0], ['up at the post at speed', 29.5, 60, 0, -160], ['up at the other post', 66.5, 60, 0, -160]]) {
      const w = arena({ ball: [x, y, vx, vy], me: [48, 40], foe: [48, 90] });
      let fine = true;
      for (let i = 0; i < 240; i++) { SC.step(w, T); const b = w.b; if (!(b.x >= 3 - 1e-6 && b.x <= 93 + 1e-6 && b.y >= 3 - 1e-6 && b.y <= 125 + 1e-6 && isFinite(b.x + b.y))) fine = false; if (w.phase !== 'play') break; }
      ok(fine, 'a ball at full speed ' + name + ' stays in');
    }
  }

  /* ---------- ball and player ---------- */
  {
    const s = arena({ ball: [48, 64, 0, 0], me: [48, 80] });
    s.p[0].vy = -60;
    for (let i = 0; i < 16; i++) SC.step(s, T, { dx: 0, dy: -1 });
    ok(s.b.vy === 0 && !has(s, 'hit'), 'before they touch nothing happens');
    SC.step(s, T, { dx: 0, dy: -1 });
    ok(near(s.b.vy, -96, 1e-9) && s.b.vx === 0 && near(s.b.y, 63.5, 1e-9) && has(s, 'hit'), 'a player running at 60 into a ball sends it off at 96 (1.6 times) and it is heard');
    let gap = 99;
    for (let i = 0; i < 40; i++) { SC.step(s, T, { dx: 0, dy: -1 }); gap = Math.min(gap, dist(s.p[0], s.b)); }
    ok(gap >= 8 - 1e-9, 'and they are not in each other after that (' + gap.toFixed(3) + ')');
    const r = arena({ ball: [48, 40, 0, 100], me: [48, 90], foe: [48, 52] });
    let bv = 0, av = 0;
    for (let i = 0; i < 60; i++) { bv = r.b.vy; SC.step(r, T); if (r.b.vy < 0) { av = r.b.vy; break; } }
    ok(av < 0 && near(av / bv, -SC.PE * Math.exp(-SC.BF / 120), 1e-9), 'a ball into a player standing still comes back with 0.6 of its speed (' + (av / bv).toFixed(4) + ')');
    const d = arena({ ball: [48, 64, 0, 0], me: [48, 72], foe: [48, 20] }); run(d, 30);
    ok(d.b.y === 64 && !has(d, 'hit') && d.b.vy === 0, 'a player standing still next to a ball at rest does nothing to it');
    const slow = arena({ ball: [48, 64, 0, 0], me: [48, 80] }); slow.p[0].vy = -8; for (let i = 0; i < 150; i++) SC.step(slow, T, { dx: 0, dy: -8 / 60 });
    ok(!has(slow, 'hit') && slow.b.vy < 0, 'a touch at 8 is not heard (but moves the ball)');
    const side = arena({ ball: [48, 64, 0, 0], me: [43, 80] }); side.p[0].vy = -60; side.p[0].vx = 0; for (let i = 0; i < 40; i++) SC.step(side, T, { dx: 0, dy: -1 });
    ok(side.b.vx > 5 && side.b.vy < -20, 'a glancing touch sends the ball off at an angle');
    const mid = arena({ ball: [48, 64, 0, 0], me: [48, 64], foe: [48, 20] }); SC.step(mid, T);
    ok(mid.b.vy < 0 || mid.b.y < 64, 'a ball exactly under the player is pushed up the pitch (toward the other goal)');
    const mid2 = arena({ ball: [48, 64, 0, 0], me: [14, 108], foe: [48, 64] }); SC.step(mid2, T);
    ok(mid2.b.y > 64, 'and the other player pushes it down');
    /* a ball pinned against a wall stops the player */
    const w = arena({ ball: [3, 64, 0, 0], me: [20, 64] }); run(w, 240, { dx: -1, dy: 0 });
    ok(near(w.p[0].x, 11, 1e-6) && near(w.b.x, 3, 1e-9) && dist(w.p[0], w.b) >= 8 - 1e-6, 'a player cannot push a ball through a wall: it stops 8 from it (x = ' + w.p[0].x.toFixed(3) + ')');
    const g = arena({ ball: [3, 11, 0, 0], me: [20, 30] }); run(g, 360, { dx: -1, dy: -1 });
    ok(g.b.x >= 3 - 1e-9 && g.b.y >= 11 - 1e-9 && dist(g.p[0], g.b) >= 8 - 1e-6, 'nor into a corner');
  }

  /* ---------- the kick ---------- */
  {
    const k = (me, ball, steps) => { const s = arena({ me: me, ball: ball }); SC.step(s, T, { dx: 0, dy: 0, kick: true }); return s; };
    let s = k([48, 80], [48, 71, 0, 0]);
    ok(near(s.b.vy, -105 * Math.exp(-0.005), 1e-9) && s.b.vx === 0 && has(s, 'kick') && near(s.p[0].kd, 0.55 - T, 1e-9), 'a kick at 9 away sends the ball off at 105, straight away from the player, and starts a pause of 0.55 s');
    s = k([48, 80], [54, 74, 0, 0]);
    ok(near(s.b.vx, 105 * Math.exp(-0.005) * 6 / Math.sqrt(72), 1e-9) && near(s.b.vy, -105 * Math.exp(-0.005) * 6 / Math.sqrt(72), 1e-9), 'at an angle it goes along the line from the player');
    s = k([48, 80], [48, 71, 0, -80]);
    ok(near(s.b.vy, -105 * Math.exp(-0.005), 1e-9), 'a kick sends the ball off at 105 whatever it was doing');
    s = k([48, 80], [48, 71, 90, 90]);
    ok(near(s.b.vx, 0, 1e-9) && near(s.b.vy, -105 * Math.exp(-0.005), 1e-9), 'even a ball coming at the player');
    s = k([48, 80], [48, 68, 0, 0]);
    ok(has(s, 'kick') && s.b.vy < -100, 'a ball 12 away (the reach) is kicked');
    s = k([48, 80], [48, 67.99, 0, 0]);
    ok(!has(s, 'kick') && s.b.vy === 0 && near(s.p[0].kd, 0.15 - T, 1e-9), 'one a little further is not: only a pause of 0.15 s');
    s = k([48, 80], [48, 72, 0, 0]);
    ok(has(s, 'kick') && s.b.vy < -100, 'a ball touching the player is kicked');
    const e = arena({ me: [48, 80], ball: [48, 71, 0, 0] });
    SC.step(e, T, { dx: 0, dy: 0, kick: true });
    run(e, 54, { dx: 0, dy: 0 });
    e.b.x = 48; e.b.y = 71; e.b.vx = e.b.vy = 0; e.ev.length = 0;
    SC.step(e, T, { dx: 0, dy: 0, kick: true });
    ok(!has(e, 'kick') && e.b.vy === 0, 'asking again within the pause (0.46 s later) does nothing');
    run(e, 10, { dx: 0, dy: 0 });
    e.b.x = 48; e.b.y = 71; e.b.vx = e.b.vy = 0; e.ev.length = 0;
    SC.step(e, T, { dx: 0, dy: 0, kick: true });
    ok(has(e, 'kick') && e.b.vy < -100, 'a little later it works again');
    const m = arena({ me: [48, 80], ball: [48, 60, 0, 0] });
    SC.step(m, T, { dx: 0, dy: 0, kick: true }); m.b.x = 48; m.b.y = 71; m.b.vx = m.b.vy = 0;
    run(m, 11, { dx: 0, dy: 0 }); m.b.x = 48; m.b.y = 71; m.b.vx = m.b.vy = 0; m.ev.length = 0;
    SC.step(m, T, { dx: 0, dy: 0, kick: true });
    ok(!has(m, 'kick'), 'after a miss a new try within 0.15 s does nothing');
    run(m, 8, { dx: 0, dy: 0 }); m.b.x = 48; m.b.y = 71; m.b.vx = m.b.vy = 0; m.ev.length = 0;
    SC.step(m, T, { dx: 0, dy: 0, kick: true });
    ok(has(m, 'kick'), 'and after 0.15 s it works');
    const lg = arena({ me: [48, 80], ball: [48, 55, 0, 90] });
    SC.step(lg, 0.5, { dx: 0, dy: 0, kick: true });
    ok(!has(lg, 'kick') && has(lg, 'hit') && lg.p[0].kd === 0, 'a kick asked for in a long step is tried once, at the start (it missed: the ball was not near yet and did not get kicked when it came)');
    const r = fresh(1, 5); r.p[0].x = 48; r.p[0].y = 80; r.b.x = 48; r.b.y = 74;
    SC.step(r, T, { dx: 0, dy: 0, kick: true });
    ok(r.b.vy === 0 && !has(r, 'kick') && r.p[0].kd === 0, 'a kick asked for while waiting to start does nothing');
    const r2 = fresh(1, 5); r2.p[0].x = 48; r2.p[0].y = 80; r2.b.x = 48; r2.b.y = 74; r2.pause = 0.01;
    SC.step(r2, 0.05, { dx: 0, dy: 0, kick: true });
    ok(!has(r2, 'kick') && r2.phase === 'play', 'nor one asked for just before it starts');
    const q = arena({ me: [48, 80], ball: [48, 71, 0, 0] });
    SC.step(q, 0.001, { dx: 0, dy: 0, kick: true }); SC.step(q, 0.01, { dx: 0, dy: 0 });
    ok(!has(q, 'kick') && q.b.vy === 0, 'a kick asked for in a step that was too short to do anything is not kept for the next one');
    const g = arena({ me: [48, 80], ball: [48, 71, 0, 0] }); g.phase = 'goal'; g.pause = 1;
    SC.step(g, T, { dx: 0, dy: 0, kick: true });
    ok(!has(g, 'kick'), 'nor in the pause after a goal');
    const o = arena({ me: [48, 80], ball: [48, 71, 0, 0] }); SC.step(o, T, { dx: 0, dy: 0, kick: false }); SC.step(o, T, { dx: 0, dy: 0, kick: 0 }); SC.step(o, T, { dx: 0, dy: 0 });
    ok(!has(o, 'kick'), 'no kick is no kick');
    const x = arena({ me: [48, 64], ball: [48, 64, 0, 0] }); SC.step(x, T, { kick: true });
    ok(x.b.vy < -100, 'a ball right under the player is kicked up the pitch');
  }

  /* ---------- goals ---------- */
  {
    let s = arena({ ball: [48, 30, 0, -100] }); let t = 0;
    while (s.phase === 'play' && t < 300) { SC.step(s, T); t++; }
    ok(s.goals[0] === 1 && s.goals[1] === 0 && s.last === 0 && s.phase === 'goal' && near(s.pause, SC.GOALWAIT, 1e-9) && count(s, 'goal') === 1 && speed(s.b) === 0, 'a ball up the middle is a goal for the person: counted, heard once, the ball and players stop');
    ok(s.b.y < 5 && s.b.y >= 3 - 1e-9, 'with the whole ball over the line (y = ' + s.b.y.toFixed(2) + ')');
    const before = JSON.stringify([s.b, s.p, s.played]);
    run(s, 100, { dx: 1, dy: 1 });
    ok(JSON.stringify([s.b, s.p, s.played]) === before, 'for the next 100 ticks nobody moves and the clock stands still');
    run(s, 43);
    ok(s.phase === 'goal', 'a goal is celebrated for 144 ticks (1.2 s): at 143 it is still on');
    SC.step(s, T);
    ok(s.phase === 'ready' && s.p[0].x === 48 && s.p[0].y === 98 && s.p[1].x === 48 && s.p[1].y === 50 && s.b.x === 48 && s.b.y === 64 && speed(s.b) === 0 && near(s.pause, SC.READY, 1e-9) && s.goals[0] === 1,
      'then everybody goes back: the one who let it in starts nearer the ball (14 away) and the goals stay');
    run(s, 84);
    ok(s.phase === 'play' && count(s, 'go') === 1, 'and 0.7 s later it goes on');
    s = arena({ ball: [48, 100, 0, 100], me: [14, 20], foe: [82, 20] }); t = 0;
    while (s.phase === 'play' && t < 300) { SC.step(s, T); t++; }
    ok(s.goals[0] === 0 && s.goals[1] === 1 && s.last === 1 && s.phase === 'goal' && count(s, 'goal') === 1, 'a ball down the middle is a goal for the computer');
    ok(s.b.y > 123 && s.b.y <= 125 + 1e-9, 'with the whole ball over the bottom line (y = ' + s.b.y.toFixed(2) + ')');
    run(s, 144);
    ok(s.phase === 'ready' && s.p[0].y === 78 && s.p[0].x === 48 && s.p[1].y === 30 && s.p[1].x === 48, 'afterwards the person, who let it in, starts nearer the ball');
    for (const [y, goal, name] of [[5, false, 'on the line by 3 (the middle at 5)'], [4.99, true, 'a little further in'], [8, false, 'on the goal line itself']]) {
      const q = arena({ ball: [48, y, 0, 0] }); SC.step(q, T);
      ok((q.goals[0] === 1) === goal, 'a ball ' + name + ' at rest: ' + (goal ? 'a goal' : 'not yet'));
    }
    for (const [y, goal, name] of [[123, false, 'on the line by 3 (the middle at 123)'], [123.01, true, 'a little further in'], [120, false, 'on the goal line itself']]) {
      const q = arena({ ball: [48, y, 0, 0] }); SC.step(q, T);
      ok((q.goals[1] === 1) === goal, 'at the bottom, a ball ' + name + ': ' + (goal ? 'a goal' : 'not yet'));
    }
    const d = arena({ ball: [20, 30, 0, -120], me: [90, 64], foe: [6, 64] }); run(d, 120);
    ok(d.goals[0] === 0 && d.goals[1] === 0, 'a ball up at the side of the goal does not count');
    const kk = arena({ ball: [48, 17, 0, 0], me: [48, 26], foe: [90, 64] });
    SC.step(kk, T, { dx: 0, dy: 0, kick: true });
    while (kk.phase === 'play') SC.step(kk, T, { dx: 0, dy: 0 });
    ok(kk.goals[0] === 1 && kk.p[0].kd > 0.3 && kk.p[0].kd < 0.5, 'a kick just before a goal still has most of its pause when the goal counts (' + kk.p[0].kd.toFixed(2) + ')');
    run(kk, 144);
    ok(kk.phase === 'ready' && kk.p[0].kd === 0 && kk.p[1].kd === 0, 'and the restart clears the pauses');
    const gd = arena({ ball: [48, 30, 0, -100] }); gd.golden = true; gd.goals = [1, 1]; gd.played = gd.limit; t = 0;
    while (!gd.over && t < 300) { SC.step(gd, T); t++; }
    ok(gd.over && gd.goals[0] === 2 && SC.result(gd) === 'win' && gd.ev.join() === 'goal,over' && gd.phase === 'over', 'in the extra time the first goal ends the match (a win)');
    const gl = arena({ ball: [48, 100, 0, 100], me: [14, 20] }); gl.golden = true; gl.goals = [1, 1]; t = 0;
    while (!gl.over && t < 300) { SC.step(gl, T); t++; }
    ok(gl.over && SC.result(gl) === 'lose' && SC.score(gl) === 0, 'and for the computer a loss');
    SC.step(gl, T, { dx: 1, dy: 0 }); const af = JSON.stringify(gl); SC.step(gl, 1, { dx: 1, dy: 0, kick: true });
    ok(JSON.stringify(gl) === af, 'a match that is over does not change any more');
    const two = arena({ ball: [48, 30, 0, -100], me: [90, 64], foe: [6, 64] });
    while (two.phase === 'play') SC.step(two, T);
    run(two, 144 + 84);
    ok(two.phase === 'play' && two.goals[0] === 1, 'after the goal and the wait the next play begins');
    two.b.x = 48; two.b.y = 30; two.b.vx = 0; two.b.vy = -100; two.p[0].x = 90; two.p[0].y = 64; two.p[1].x = 6; two.p[1].y = 64;
    while (two.phase === 'play') SC.step(two, T);
    ok(two.goals[0] === 2 && two.goals[1] === 0 && two.last === 0 && count(two, 'goal') === 2, 'goals add up over the match: 2 - 0, heard twice');
    const mixed = arena({ ball: [48, 100, 0, 100], me: [90, 64], foe: [6, 64] });
    while (mixed.phase === 'play') SC.step(mixed, T);
    mixed.goals[0] = 3; run(mixed, 144 + 84);
    ok(mixed.goals.join() === '3,1' && mixed.last === 1, 'and each side adds to its own count');
  }

  /* ---------- the clock ---------- */
  {
    const s = arena({ secs: 60 });
    run(s, 24);
    ok(s.played === 24 && s.left === (7200 - 24) / 120 && near(s.left, 59.8, 1e-9), 'the clock counts down: 59.8 after 0.2 s');
    const r = fresh(1, 5);
    run(r, 60);
    ok(r.played === 0 && r.left === 90, 'not while waiting to start');
    const gg = arena({ ball: [48, 30, 0, -100] }); while (gg.phase === 'play') SC.step(gg, T); const pl = gg.played; run(gg, 100);
    ok(gg.played === pl, 'nor in the pause after a goal');
    const w = arena({ ball: [30, 40, 0, 0], secs: 60 }); w.goals = [2, 1]; w.played = w.limit - 1; SC.step(w, T);
    ok(w.over && w.left === 0 && SC.result(w) === 'win' && w.ev.join() === 'time,over' && SC.score(w) === 1 && w.phase === 'over', 'at 0 seconds the one ahead wins: heard as time and over, and the best is the margin (1)');
    const l = arena({ ball: [30, 40, 0, 0] }); l.goals = [0, 3]; l.played = l.limit - 1; SC.step(l, T);
    ok(l.over && SC.result(l) === 'lose' && SC.score(l) === 0, 'behind it is a loss and no margin');
    const m = arena({ ball: [30, 40, 0, 0] }); m.goals = [5, 1]; m.played = m.limit - 2; SC.step(m, T);
    ok(!m.over && m.played === m.limit - 1, 'one tick before the end it is not over');
    SC.step(m, T);
    ok(m.over && SC.score(m) === 4, 'on the last tick it is, and the margin is 4');
    ok(SC.result(arena()) === '' && SC.score(arena()) === 0, 'while it goes on there is no result and no margin');
    const lead = arena(); lead.goals = [3, 1];
    ok(SC.result(lead) === '' && SC.score(lead) === 0, 'even when one side is ahead');
    const ls = arena({ ball: [30, 40, 0, 0] }); ls.goals = [1, 0]; ls.played = ls.limit - 5;
    SC.step(ls, 1, { dx: 0, dy: 0 });
    ok(ls.over && ls.played === ls.limit && Math.round(ls.t * 120) === 5 && count(ls, 'time') === 1 && count(ls, 'over') === 1 && SC.score(ls) === 1, 'a long step that goes past the end stops at the end: 5 ticks, one bell, one end');
    const t = arena({ ball: [30, 40, 0, 0] }); t.goals = [2, 2]; t.played = t.limit - 1; SC.step(t, T);
    ok(!t.over && t.golden && t.goldTicks === 0 && has(t, 'golden') && t.left === 0 && t.phase === 'play', 'with the same number of goals it goes on: the next goal wins');
    t.ev.length = 0;
    let n = 0;
    for (; n < 3700 && !t.over; n++) { if (n % 200 === 0) { t.b.x = 30; t.b.y = 40; t.b.vx = 5; t.b.vy = 0; } SC.step(t, T); }
    ok(t.over && n === 3600 && SC.result(t) === 'draw' && SC.score(t) === 0 && t.ev.join() === 'time,over', 'if nobody scores in 30 s of extra time (3600 ticks) it is a draw');
    ok(t.played === t.limit, 'the clock of the match stood still in the extra time');
    const lv = arena({ ball: [30, 40, 0, 0] }); lv.goals = [0, 1]; lv.golden = true; run(lv, 10);
    ok(lv.goldTicks === 10 && !lv.over, 'the extra time is counted in ticks');
  }

  /* ---------- a ball that stays where it is ---------- */
  {
    const s = arena({ ball: [30, 80, 3.9, 0] });
    run(s, 479);
    ok(s.phase === 'play' && !has(s, 'reset') && s.still === 479 && s.b.x > 30 && s.b.vx > 0, 'a ball that has only crept for 479 ticks is left where it is');
    SC.step(s, T);
    ok(s.phase === 'ready' && has(s, 'reset') && s.b.x === 48 && s.b.y === 64 && speed(s.b) === 0 && s.still === 0 && s.p[0].x === 48 && s.p[0].y === 98 && s.p[1].y === 30, 'on the 480th (4 s) it goes back to the middle, at rest, and everybody to their places');
    const m = arena({ ball: [30, 80, 0, 0] }); run(m, 300); m.b.vx = 10; SC.step(m, T);
    ok(m.still === 0, 'a ball that moves at 10 starts the counting again');
    m.b.vx = 0; SC.step(m, T);
    ok(m.still === 1, 'and a ball at rest adds one');
    const f = arena({ ball: [30, 80, 3.99 / Math.exp(-0.005), 0] }); SC.step(f, T);
    ok(f.still === 1, 'a ball slower than 4 counts as still');
    const g = arena({ ball: [30, 80, 4.02 / Math.exp(-0.005), 0] }); SC.step(g, T);
    ok(g.still === 0, 'a ball at 4 or more does not');
    const rv = arena({ ball: [30, 80, 0, 0], me: [20, 30] });
    run(rv, 479, { dx: 0, dy: 0 }); rv.p[0].vx = 30; rv.p[0].kd = 0.4; rv.p[1].kd = 0.3; SC.step(rv, T, { dx: 1, dy: 0 });
    ok(has(rv, 'reset') && rv.phase === 'ready' && rv.p[0].vx === 0 && rv.p[0].vy === 0 && rv.p[1].vx === 0 && rv.p[0].kd === 0 && rv.p[1].kd === 0, 'a put-back stops both players and clears their pauses');
  }

  /* ---------- the computer's player, one decision at a time ---------- */
  {
    const P0 = { av: 50, lag: 0, pred: 0, aim: 0, kick: true, line: 16, over: 6 };
    const mk = (me, ball, side, seed) => { const s = fresh(1, seed || 5); s.phase = 'play'; s.p[side === undefined ? 1 : side].x = me[0]; s.p[side === undefined ? 1 : side].y = me[1]; s.b.x = ball[0]; s.b.y = ball[1]; return s; };
    const unit = (dx, dy) => { const m = Math.sqrt(dx * dx + dy * dy); return m > 5 ? [dx / m, dy / m] : [dx / 5, dy / 5]; };
    const chk = (r, tx, ty, from, msg, kick) => { const u = unit(tx - from[0], ty - from[1]); ok(near(r.dx, u[0], 1e-9) && near(r.dy, u[1], 1e-9) && (kick === undefined || r.kick === kick), msg + ' (' + r.dx.toFixed(3) + ', ' + r.dy.toFixed(3) + ' -> ' + u[0].toFixed(3) + ', ' + u[1].toFixed(3) + ')'); };
    let r = SC.plan(mk([48, 40], [20, 100]), 1, P0);
    chk(r, 33, 24, [48, 40], 'with the ball on the other half it stands in front of its own goal (16 from the line), following the ball sideways, but not past the posts', false);
    r = SC.plan(mk([48, 40], [90, 100]), 1, P0);
    chk(r, 63, 24, [48, 40], 'and keeps three from the post on the other side');
    r = SC.plan(mk([48, 40], [50, 100]), 1, P0);
    chk(r, 50, 24, [48, 40], 'in between it is under the ball');
    r = SC.plan(mk([40, 104], [20, 20], 0), 0, P0);
    chk(r, 33, 104, [40, 104], 'for the person\'s side it is the other way up (16 from the bottom line)');
    r = SC.plan(mk([48, 24], [48, 100]), 1, P0);
    ok(r.dx === 0 && r.dy === 0 && !r.kick, 'standing on the place it stays still');
    r = SC.plan(mk([49.5, 24], [48, 100]), 1, P0);
    ok(near(r.dx, -0.3, 1e-9) && r.dy === 0, 'within 5 of the place it slows down in proportion (1.5 away: 0.3)');
    /* a ball that comes toward the goal: wait where it will cross the line */
    let s = mk([48, 24], [60, 80]), t0 = SC.plan(s, 1, P0);
    s.b.x = 60; s.b.y = 80 - 100 * (10 / 120);
    r = SC.plan(s, 1, P0);
    chk(r, 60, 24, [48, 24], 'a ball coming straight at the goal is waited for under it');
    s = mk([48, 24], [50, 80]); SC.plan(s, 1, P0); s.b.x = 50 + 30 * (10 / 120); s.b.y = 80 - 100 * (10 / 120);
    r = SC.plan(s, 1, P0);
    { const bx = s.b.x, by = s.b.y, tt = (24 - by) / -100, tx = bx + 30 * tt; chk(r, tx, 24, [48, 24], 'a slanting one at the place where it will cross the line (x ' + tx.toFixed(2) + ')'); }
    s = mk([48, 24], [80, 90]); SC.plan(s, 1, P0); s.b.x = 80 + 60 * (10 / 120); s.b.y = 90 - 100 * (10 / 120);
    r = SC.plan(s, 1, P0);
    { const bx = s.b.x, by = s.b.y, tt = Math.min(0.8, (24 - by) / -100); let tx = bx + 60 * tt; if (tx > 93) tx = 186 - tx; tx = Math.max(33, Math.min(63, tx)); chk(r, tx, 24, [48, 24], 'one that will bounce off the side wall on the way is waited for where it will come back'); }
    s = mk([48, 24], [10, 90]); SC.plan(s, 1, P0); s.b.x = 10 - 60 * (10 / 120); s.b.y = 90 - 100 * (10 / 120);
    r = SC.plan(s, 1, P0);
    { const bx = s.b.x, by = s.b.y, tt = Math.min(0.8, (24 - by) / -100); let tx = bx - 60 * tt; if (tx < 3) tx = 6 - tx; tx = Math.max(33, Math.min(63, tx)); chk(r, tx, 24, [48, 24], 'and off the left wall'); }
    s = mk([60, 24], [60, 90]); SC.plan(s, 1, P0); s.b.x = 62.5; s.b.y = 90 - 5 * (10 / 120);
    r = SC.plan(s, 1, P0);
    chk(r, 62.5, 24, [60, 24], 'a ball that is hardly moving toward the goal (5 a second) is followed sideways, not waited for');
    { const vx = (40 - 38.5) / (10 / 120);
      s = mk([52, 24], [38.5, 90]); SC.plan(s, 1, P0); s.b.x = 40; s.b.y = 87.5; r = SC.plan(s, 1, P0);
      chk(r, 40 + vx * 0.8, 24, [52, 24], 'a slow ball from far away is waited for where it will be in 0.8 s, not where it will cross the line (that is 2 s away)'); }
    { const vx = (3 - 6.4) / (10 / 120), tx = 2 * 3 - (3 + vx * 0.8);
      s = mk([38, 24], [6.4, 90]); SC.plan(s, 1, P0); s.b.x = 3; s.b.y = 87.5; r = SC.plan(s, 1, P0);
      ok(tx > 33 && tx < 63, 'sanity: the fold lands in front of the goal (' + tx.toFixed(2) + ')');
      chk(r, tx, 24, [38, 24], 'a ball going left that will hit the left wall is waited for where it will come back to'); }
    { const vx = (93 - 89.6) / (10 / 120), tx = 2 * 93 - (93 + vx * 0.8);
      s = mk([56, 24], [89.6, 90]); SC.plan(s, 1, P0); s.b.x = 93; s.b.y = 87.5; r = SC.plan(s, 1, P0);
      ok(tx > 33 && tx < 63, 'sanity: the fold lands in front of the goal (' + tx.toFixed(2) + ')');
      chk(r, tx, 24, [56, 24], 'and the same for the right wall'); }
    s = mk([48, 24], [60, 90]); SC.plan(s, 1, P0); s.b.x = 62; s.b.y = 95;
    r = SC.plan(s, 1, P0);
    chk(r, 62, 24, [48, 24], 'a ball that moves away (down the pitch) is followed, not waited for');
    s = mk([48, 24], [80, 110]); SC.plan(s, 1, P0); s.b.x = 80 + 1000 * (10 / 120); s.b.y = 110;
    r = SC.plan(s, 1, P0);
    ok(isFinite(r.dx) && isFinite(r.dy), 'a ball that is thrown sideways makes no trouble');
    /* the ball on its own half: the three ways of playing it */
    r = SC.plan(mk([48, 90], [48, 60], 1), 1, P0);
    chk(r, 34, 56, [48, 90], 'in front of the ball it goes round it, to its side and a little behind it', false);
    r = SC.plan(mk([62, 90], [48, 60], 1), 1, P0);
    chk(r, 62, 56, [62, 90], 'on the other side of the line it goes round the other way');
    { const bx = 30, by = 60, me = [48, 90], ex = 48 - bx, ey = 120 - by, dl = Math.sqrt(ex * ex + ey * ey), ux = ex / dl, uy = ey / dl, R = 8;
      const lat = (me[0] - bx) * -uy + (me[1] - by) * ux, sgn = lat >= 0 ? 1 : -1;
      r = SC.plan(mk(me, [bx, by], 1), 1, P0);
      chk(r, bx - ux * R * 0.5 - uy * sgn * (R + 6), by - uy * R * 0.5 + ux * sgn * (R + 6), me, 'with a slanting aim it goes round the ball to the side that is nearer, and a little behind it'); }
    r = SC.plan(mk([70, 40], [48, 60], 1), 1, P0);
    chk(r, 48, 48, [70, 40], 'behind it but off the line it gets on the line, 12 behind the ball');
    r = SC.plan(mk([48, 40], [48, 60], 1), 1, P0);
    chk(r, 48, 68, [48, 40], 'behind it and on the line it runs through the ball', false);
    r = SC.plan(mk([48, 50], [48, 60], 1), 1, P0);
    ok(r.kick === true && r.dy > 0.99, 'ten from the ball, on the line, it kicks');
    r = SC.plan(mk([48, 49], [48, 60], 1), 1, P0);
    ok(r.kick === true, 'eleven from it (the reach less one), too');
    r = SC.plan(mk([48, 48.9], [48, 60], 1), 1, P0);
    ok(r.kick === false, 'but not any further away');
    r = SC.plan(mk([48, 50], [48, 60], 1), 1, Object.assign({}, P0, { kick: false }));
    ok(r.kick === false && r.dy > 0.99, 'a player that does not kick runs through it all the same');
    r = SC.plan(mk([44, 50], [48, 60], 1), 1, P0);
    ok(r.kick === true, 'four to the side is still "on the line"');
    r = SC.plan(mk([43.9, 50], [48, 60], 1), 1, P0);
    ok(r.kick === false, 'a little more is not: it first gets on the line');
    r = SC.plan(mk([47, 50], [48, 60], 1), 1, P0);
    ok(r.kick === true, 'one to the side is on the line');
    r = SC.plan(mk([48, 56], [48, 60], 1), 1, P0);
    ok(r.kick === false, 'next to the ball (nearly level with it) it is not "behind": it goes round');
    r = SC.plan(mk([48, 53.1], [48, 60], 1), 1, P0);
    ok(r.kick === true, 'with the ball a little ahead of it (7 away) it is behind');
    /* for the person's side, everything upside down */
    r = SC.plan(mk([48, 90], [48, 60], 0), 0, P0);
    chk(r, 48, 68, [48, 90], 'the person\'s side behind the ball on the line (the goal is up) runs through it', false);
    const rr = SC.plan(mk([48, 70], [48, 60], 0), 0, P0);
    ok(rr.kick === true && rr.dy < -0.99, 'and kicks, up');
    for (let k = 0; k < 60; k++) {
      const x1 = 10 + lcg() * 76, y1 = 14 + lcg() * 100, bx = 6 + lcg() * 84, by = 14 + lcg() * 100;
      const a = SC.plan(mk([x1, y1], [bx, by], 1, 3), 1, P0), b = SC.plan(mk([x1, 128 - y1], [bx, 128 - by], 0, 3), 0, P0);
      ok(near(a.dx, b.dx, 1e-9) && near(a.dy, -b.dy, 1e-9) && a.kick === b.kick, 'the same for either side, mirrored (' + k + ')');
    }
    /* what it looks at: the ball a moment ago, and a little ahead */
    const PL = Object.assign({}, P0, { lag: 0.25 });
    s = mk([48, 24], [20, 100]);
    const outs = [];
    for (let i = 0; i < 3; i++) outs.push(SC.plan(s, 1, PL));
    s.b.x = 90; s.b.y = 100;
    for (let i = 0; i < 4; i++) outs.push(SC.plan(s, 1, PL));
    ok(outs[0].dx === outs[1].dx && outs[3].dx === outs[0].dx && outs[4].dx === outs[0].dx && outs[5].dx === outs[0].dx && outs[6].dx > 0 && outs[0].dx < 0, 'with a lag of 0.25 s it still sees the ball where it was for three more looks, and then sees it where it is now');
    s = mk([48, 24], [20, 100]);
    for (let i = 0; i < 3; i++) SC.plan(s, 1, P0);
    s.b.x = 90; r = SC.plan(s, 1, P0);
    ok(r.dx > 0, 'with no lag it sees it at once');
    s = mk([48, 24], [20, 100]); for (let i = 0; i < 100; i++) SC.plan(s, 1, PL);
    ok(s.brain[1].hist.length === 14 && s.brain[1].n === 100, 'it remembers 14 looks at the ball, no more');
    const PP = Object.assign({}, P0, { pred: 0.5 });
    s = mk([48, 24], [20, 100]); SC.plan(s, 1, PP); s.b.x = 20 + 6; r = SC.plan(s, 1, PP);
    { const ex = 26 + (6 / (10 / 120)) * 0.5; chk(r, Math.max(33, Math.min(63, ex)), 24, [48, 24], 'a guess a little ahead (0.5 s) puts the ball further along the way it is going'); }
    s = mk([48, 24], [20, 100]); SC.plan(s, 1, PP); s.b.x = 20; s.b.y = 100 + 6; r = SC.plan(s, 1, PP);
    ok(isFinite(r.dx), 'a guess ahead is held inside the pitch');
    s = mk([48, 40], [13, 60]); SC.plan(s, 1, PP); s.b.x = 10; r = SC.plan(s, 1, PP);
    { const e = SC.plan(mk([48, 40], [3, 60], 1), 1, P0);
      ok(near(r.dx, e.dx, 1e-9) && near(r.dy, e.dy, 1e-9), 'a guess past the left wall is held at the wall (3): the same as a ball resting there (' + r.dx.toFixed(3) + ', ' + r.dy.toFixed(3) + ' and ' + e.dx.toFixed(3) + ', ' + e.dy.toFixed(3) + ')'); }
    s = mk([48, 40], [83, 60]); SC.plan(s, 1, PP); s.b.x = 86; r = SC.plan(s, 1, PP);
    { const e = SC.plan(mk([48, 40], [93, 60], 1), 1, P0);
      ok(near(r.dx, e.dx, 1e-9) && near(r.dy, e.dy, 1e-9), 'and past the right wall it is held at 93'); }
    s = mk([48, 24], [37, 25]); SC.plan(s, 1, PP); s.b.x = 40; s.b.y = 20; r = SC.plan(s, 1, PP);
    { const e = SC.plan(mk([48, 24], [58, 11], 1), 1, P0);
      ok(near(r.dx, e.dx, 1e-9) && near(r.dy, e.dy, 1e-9), 'a guess up into the pocket is held at the line of the pocket (11): the same as a ball resting there'); }
    s = mk([48, 90], [60, 100], 0); SC.plan(s, 0, PP); s.b.y = 105; r = SC.plan(s, 0, PP);
    { const e = SC.plan(mk([48, 90], [60, 117], 0), 0, P0);
      ok(near(r.dx, e.dx, 1e-9) && near(r.dy, e.dy, 1e-9), 'and a guess down into the other pocket is held at 117'); }
    s = mk([48, 24], [48, 60]); SC.plan(s, 1, PP); s.b.y = 62; r = SC.plan(s, 1, PP);
    ok(r.dx === 0 && r.dy === 0 && !r.kick, 'a ball racing down the pitch is guessed to be on the other half soon: it stays in front of its goal');
    s = mk([48, 24], [48, 60]); SC.plan(s, 1, P0); s.b.y = 62; r = SC.plan(s, 1, P0);
    ok(r.dy > 0.99, 'the same ball with no guess ahead is still on its own half: it goes for it');
    s = mk([48, 90], [48, 125]); r = SC.plan(s, 1, PP);
    ok(isFinite(r.dx), 'a ball in the pocket is no trouble');
    /* the mistake in aiming */
    const PA = Object.assign({}, P0, { aim: 20 });
    const e1 = SC.plan(mk([48, 40], [48, 60], 1, 11), 1, PA), e2 = SC.plan(mk([48, 40], [48, 60], 1, 11), 1, PA), e3 = SC.plan(mk([48, 40], [48, 60], 1, 12), 1, PA), e0 = SC.plan(mk([48, 40], [48, 60], 1, 11), 1, P0);
    ok(e1.dx === e2.dx && e1.dx !== e3.dx && e1.dx !== e0.dx, 'the mistake in aiming comes from the seed and is nothing with aim 0');
    s = mk([48, 40], [48, 60], 1, 11);
    const first = SC.plan(s, 1, PA);
    const draws = []; for (let i = 0; i < 12; i++) { const q = s.brain[1].err; SC.plan(s, 1, PA); draws.push(s.brain[1].err === q); }
    ok(draws.slice(0, 5).every(Boolean) && draws[5] === false, 'it keeps one mistake for 6 looks (half a second) and then makes a new one');
    ok(Math.abs(s.brain[1].err) <= 20, 'a mistake of at most the aim (20)');
    let sum = 0, mx = 0, cnt = 0;
    for (let sd = 1; sd <= 120; sd++) { const q = mk([48, 40], [48, 60], 1, sd); SC.plan(q, 1, PA); sum += q.brain[1].err; mx = Math.max(mx, Math.abs(q.brain[1].err)); cnt++; }
    ok(Math.abs(sum / cnt) < 3 && mx > 15 && mx <= 20, 'the mistakes are on both sides and spread over the whole range (mean ' + (sum / cnt).toFixed(2) + ', greatest ' + mx.toFixed(1) + ')');
    for (let k = 0; k < 300; k++) {
      const q = mk([6 + lcg() * 84, 13 + lcg() * 102], [4 + lcg() * 88, 11 + lcg() * 106], lcg() < 0.5 ? 0 : 1, k), side = lcg() < 0.5 ? 0 : 1;
      q.p[side].x = 6 + lcg() * 84; q.p[side].y = 13 + lcg() * 102;
      const o = SC.plan(q, side, SC.LEVELS[k % 3]);
      if (!(isFinite(o.dx) && isFinite(o.dy) && Math.sqrt(o.dx * o.dx + o.dy * o.dy) <= 1 + 1e-9 && typeof o.kick === 'boolean')) { ok(false, 'the plan is always a steering of at most 1 and a yes or no for the kick'); break; }
      if (k === 299) ok(true, 'the plan is always a steering of at most 1 and a yes or no for the kick (300 places)');
    }
  }

  /* ---------- the computer's kick, level by level ---------- */
  {
    const kickAt = lv => {
      setAI(true); SC.LEVELS[lv].aim = 0; SC.LEVELS[lv].lag = 0;
      const k = arena({ level: lv, ball: [48, 60, 0, 0], me: [90, 20], foe: [48, 50] }); k.tick = 0;
      SC.step(k, T, { dx: 0, dy: 0 });
      const out = { kicked: has(k, 'kick'), vy: k.b.vy, vx: k.b.vx, foeKd: k.p[1].kd, meKd: k.p[0].kd };
      SC.LEVELS[lv].aim = REAL[lv].aim; SC.LEVELS[lv].lag = REAL[lv].lag; setAI(false);
      return out;
    };
    const k0 = kickAt(0), k1 = kickAt(1), k2 = kickAt(2);
    ok(!k0.kicked && k0.vy === 0 && k0.foeKd === 0, 'the easy level, right behind the ball and on its line, does not kick (it only runs into it)');
    for (const [lv, k] of [[1, k1], [2, k2]]) ok(k.kicked && near(k.vy, 105 * Math.exp(-0.005), 1e-9) && k.vx === 0 && near(k.foeKd, 0.55 - T, 1e-9) && k.meKd === 0, 'level ' + lv + ' kicks at the first look: the ball goes down at 105, its own pause starts and the person\'s does not');
  }

  /* ---------- the computer thinks every 10 ticks ---------- */
  {
    setAI(true);
    const s = fresh(1, 5); s.phase = 'play'; s.pause = 0; s.p[1].x = 48; s.p[1].y = 30; s.b.x = 20; s.b.y = 100;
    const cmds = [];
    for (let i = 0; i < 25; i++) { SC.step(s, T, { dx: 0, dy: 0 }); cmds.push(s.cmd); }
    ok(cmds[0] !== undefined && cmds[0] === cmds[9] && cmds[10] !== cmds[9] && cmds[10] === cmds[19] && cmds[20] !== cmds[19], 'its decision changes on the 1st, 11th and 21st tick of play (every 10)');
    const q = fresh(1, 5); q.phase = 'play'; q.pause = 0;
    SC.step(q, T, { dx: 0, dy: 0 });
    ok(q.brain[1] !== null && q.brain[0] === null && q.tick === 1, 'it plans for its own side only');
    const hp = fresh(2, 5); hp.phase = 'play'; hp.pause = 0; hp.b.x = 80; hp.b.y = 100; hp.p[1].x = 48; hp.p[1].y = 40;
    let top = 0; for (let i = 0; i < 360; i++) { SC.step(hp, T, { dx: 0, dy: 0 }); top = Math.max(top, speed(hp.p[1])); }
    ok(top <= 52 + 1e-6 && top > 40, 'the computer is never faster than its top speed (52 on the hard level; reached ' + top.toFixed(2) + ')');
    const lo = fresh(0, 5); lo.phase = 'play'; lo.pause = 0; lo.b.x = 80; lo.b.y = 100; lo.p[1].x = 48; lo.p[1].y = 40; top = 0;
    for (let i = 0; i < 360; i++) { SC.step(lo, T, { dx: 0, dy: 0 }); top = Math.max(top, speed(lo.p[1])); }
    ok(top <= 30 + 1e-6 && top > 20, 'nor 30 on the easy level (reached ' + top.toFixed(2) + ')');
    const rs = fresh(1, 5); rs.phase = 'play'; rs.pause = 0; rs.b.x = 48; rs.b.y = 30; rs.b.vy = -100; rs.p[0].x = 14; rs.p[0].y = 108; rs.p[1].x = 82; rs.p[1].y = 40;
    let guard = 0; while (rs.phase === 'play' && guard++ < 300) SC.step(rs, T, { dx: 0, dy: 0 });
    ok(rs.phase === 'goal' && rs.tick > 0, 'a match with some moves behind it has counted its looks (' + rs.tick + ')');
    run(rs, 144, { dx: 0, dy: 0 });
    ok(rs.phase === 'ready' && rs.tick === 0 && rs.still === 0 && rs.brain[0] === null && rs.brain[1] === null && rs.cmd.dx === 0 && rs.cmd.dy === 0, 'after a goal the count of looks, what the computer remembers and what it planned are all new');
    setAI(false);
  }

  /* ---------- whole matches ---------- */
  if (deep) {
    setAI(true);
    const match = (lv, seed, secs, P, scale, idle) => {
      const s = fresh(lv, seed, secs); let cmd = { dx: 0, dy: 0, kick: false }, g = 0, kicks = 0;
      while (!s.over && g++ < 60000) {
        if (!idle && s.phase === 'play' && s.tick % SC.THINK === 0) cmd = SC.plan(s, 0, P); else if (s.phase !== 'play') cmd = { dx: 0, dy: 0, kick: false };
        const k = cmd.kick; cmd.kick = false;
        SC.step(s, T, { dx: cmd.dx * scale, dy: cmd.dy * scale, kick: k });
        kicks += count(s, 'kick'); s.ev.length = 0;
      }
      s.kicks = kicks;
      return s;
    };
    const idle = lv => { let lost = 0, won = 0, over = 0, kicks = 0; for (let sd = 1; sd <= 6; sd++) { const s = match(lv, sd, 60, REAL[1], 1, true); const r = SC.result(s); if (r === 'lose') lost++; else if (r === 'win') won++; over += s.over ? 1 : 0; kicks += s.kicks; } return { lost, won, over, kicks }; };
    const i0 = idle(0), i1 = idle(1), i2 = idle(2);
    ok(i0.over === 6 && i1.over === 6 && i2.over === 6, 'every match is over after its time (18 of 18)');
    ok(i0.lost >= 4 && i1.lost >= 4 && i2.lost >= 5, 'a person who does not move loses most matches of 60 s at every level (' + i0.lost + ', ' + i1.lost + ' and ' + i2.lost + ' of 6)');
    ok(i0.won === 0 && i1.won === 0 && i2.won === 0, 'and never wins one');
    ok(i0.kicks === 0 && i1.kicks >= 40 && i2.kicks >= 40, 'the easy level never kicks; the other two kick again and again (' + i1.kicks + ' and ' + i2.kicks + ' kicks in 6 matches)');
    const lad = (bl, scale, lv) => { let w = 0, l = 0, gf = 0, ga = 0; for (let sd = 1; sd <= 8; sd++) { const s = match(lv, sd * 7 + bl + lv, 60, REAL[bl], scale); const r = SC.result(s); if (r === 'win') w++; else if (r === 'lose') l++; gf += s.goals[0]; ga += s.goals[1]; } return { w, l, gf, ga }; };
    const ok0 = [0, 1, 2].map(lv => lad(0, 1, lv)), gd1 = [0, 1, 2].map(lv => lad(1, 1, lv));
    ok(ok0[0].w > ok0[0].l && ok0[0].w >= 4, 'a plain player beats the easy level more often than it loses (' + ok0[0].w + ' wins, ' + ok0[0].l + ' losses of 8)');
    ok(ok0[2].l > ok0[2].w && ok0[2].l >= 5, 'and is beaten by the hard one (' + ok0[2].w + ' wins, ' + ok0[2].l + ' losses)');
    ok(ok0[0].w > ok0[1].w && ok0[1].w >= ok0[2].w && ok0[0].ga < ok0[1].ga && ok0[1].ga < ok0[2].ga, 'wins fall and goals conceded rise with the level (' + ok0.map(x => x.w + 'w ' + x.ga + 'ga').join(', ') + ')');
    ok(gd1[0].w >= 6 && gd1[0].ga <= gd1[2].ga && gd1[0].w >= gd1[2].w, 'a good player beats the easy level in at least 6 of 8 (' + gd1[0].w + ')');
    ok(gd1[2].l > gd1[0].l && gd1[2].ga > gd1[0].ga, 'and has a harder time against the hard level (' + gd1[2].w + ' wins, ' + gd1[2].l + ' losses, ' + gd1[2].ga + ' conceded)');
    setAI(false);
  }

  return c;
}

const breaks = [
  ['faster players', 'PV: 60,', 'PV: 66,'],
  ['slower speeding up', 'PA: 420,', 'PA: 300,'],
  ['less friction on the ball', 'BF: 0.6,', 'BF: 0.2,'],
  ['perfect bounce off the walls', 'BE: 0.8,', 'BE: 1,'],
  ['a livelier player', 'PE: 0.6,', 'PE: 0.9,'],
  ['a stronger kick', 'KS: 105,', 'KS: 150,'],
  ['a shorter pause after a kick', 'KCD: 0.55,', 'KCD: 0.2,'],
  ['a longer pause after a miss', 'WHIFF: 0.15,', 'WHIFF: 0.5,'],
  ['a shorter wait at the start', 'READY: 0.7,', 'READY: 0.2,'],
  ['a shorter pause after a goal', 'GOALWAIT: 1.2,', 'GOALWAIT: 0.3,'],
  ['a smaller goal', 'GX0: 30, GX1: 66,', 'GX0: 36, GX1: 60,'],
  ['the middle level made easier', '{ av: 40, lag: 0.25, pred: 0.05, aim: 12, kick: true, line: 16, over: 6 }', '{ av: 30, lag: 0.25, pred: 0.05, aim: 12, kick: true, line: 16, over: 6 }'],
  ['no catching up after a goal (the computer)', 'c.y = s.last === 0 ? st.ball[1] - SC.NEAR : st.foe[1];', 'c.y = st.foe[1];'],
  ['no catching up after a goal (the person)', 'a.y = s.last === 1 ? st.ball[1] + SC.NEAR : st.me[1];', 'a.y = st.me[1];'],
  ['the catching up the wrong way round', 'a.y = s.last === 1 ? st.ball[1] + SC.NEAR : st.me[1];', 'a.y = s.last === 0 ? st.ball[1] + SC.NEAR : st.me[1];'],
  ['the ball keeps its speed at a restart', 's.b.x = st.ball[0]; s.b.y = st.ball[1]; s.b.vx = s.b.vy = 0;', 's.b.x = st.ball[0]; s.b.y = st.ball[1];'],
  ['the players keep their speed at a restart', 'a.vx = a.vy = c.vx = c.vy = 0; a.kd = c.kd = 0;', 'a.kd = c.kd = 0;'],
  ['the pauses of the kick stay at a restart', 'a.vx = a.vy = c.vx = c.vy = 0; a.kd = c.kd = 0;', 'a.vx = a.vy = c.vx = c.vy = 0;'],
  ['no wait after a restart', "s.phase = 'ready'; s.pause = SC.READY; s.still = 0; s.tick = 0;", "s.phase = 'play'; s.pause = 0; s.still = 0; s.tick = 0;"],
  ['the count of looks goes on after a restart', 's.still = 0; s.tick = 0; s.kickReq = false;', 's.still = 0; s.kickReq = false;'],
  ['the still counter goes on after a restart', "s.pause = SC.READY; s.still = 0; s.tick = 0;", "s.pause = SC.READY; s.tick = 0;"],
  ['the computer\'s memory stays after a restart', 's.cmd = { dx: 0, dy: 0, kick: false }; s.brain = [null, null];', 's.cmd = { dx: 0, dy: 0, kick: false };'],
  ['the end is not heard as time', 'if (bell) s.ev.push(\'time\');', 'if (!bell) s.ev.push(\'time\');'],
  ['the end is not heard', "    s.ev.push('over');\n", ''],
  ['the end does not stop the match', "s.over = true; s.phase = 'over';", "s.over = true;"],
  ['no look back at all', 'var lagN = Math.round(P.lag / think)', 'var lagN = 0'],
  ['too long a look back', 'pb = br.hist[Math.max(0, n - 1 - lagN)]; pp = br.hist[Math.max(0, n - 2 - lagN)];', 'pb = br.hist[Math.max(0, n - 2 - lagN)]; pp = br.hist[Math.max(0, n - 3 - lagN)];'],
  ['the speed of the ball a second slower', 'vx = (pb.x - pp.x) / think; vy = (pb.y - pp.y) / think;', 'vx = (pb.x - pp.x) / 1; vy = (pb.y - pp.y) / 1;'],
  ['no guess ahead', 'bx = clamp(pb.x + vx * P.pred, SC.BR, SC.W - SC.BR);', 'bx = clamp(pb.x, SC.BR, SC.W - SC.BR);'],
  ['no guess ahead in length', 'by = clamp(pb.y + vy * P.pred, SC.Y0 + SC.BR, SC.Y1 - SC.BR);', 'by = clamp(pb.y, SC.Y0 + SC.BR, SC.Y1 - SC.BR);'],
  ['a guess outside the pitch', 'bx = clamp(pb.x + vx * P.pred, SC.BR, SC.W - SC.BR);', 'bx = pb.x + vx * P.pred;'],
  ['a guess into the pockets', 'by = clamp(pb.y + vy * P.pred, SC.Y0 + SC.BR, SC.Y1 - SC.BR);', 'by = pb.y + vy * P.pred;'],
  ['the memory of looks grows without end', 'if (n > 14) { br.hist.shift(); n--; }', 'if (n > 14000) { br.hist.shift(); n--; }'],
  ['no memory of looks', 'if (!s.brain[side]) s.brain[side] = { n: 0, hist: [], err: 0 };', 's.brain[side] = { n: 0, hist: [], err: 0 };'],
  ['a mistake at every look', 'if (br.n % 6 === 0) br.err =', 'if (br.n % 1 === 0) br.err ='],
  ['a mistake that is not renewed', 'if (br.n % 6 === 0) br.err =', 'if (br.n === 0) br.err ='],
  ['a mistake one side only', 'br.err = (s.rnd() - 0.5) * 2 * P.aim;', 'br.err = s.rnd() * 2 * P.aim;'],
  ['a mistake of half the size', 'br.err = (s.rnd() - 0.5) * 2 * P.aim;', 'br.err = (s.rnd() - 0.5) * P.aim;'],
  ['no mistake', 'br.err = (s.rnd() - 0.5) * 2 * P.aim;', 'br.err = 0 * P.aim * s.rnd();'],
  ['the mistake not used', 'dx = SC.W / 2 + br.err - bx;', 'dx = SC.W / 2 - bx;'],
  ['the ball counted as its own half the wrong way', 'mine = dir > 0 ? by < SC.H / 2 + P.over : by > SC.H / 2 - P.over;', 'mine = dir > 0 ? by > SC.H / 2 + P.over : by < SC.H / 2 - P.over;'],
  ['the ball counted as its own with no margin', 'mine = dir > 0 ? by < SC.H / 2 + P.over : by > SC.H / 2 - P.over;', 'mine = dir > 0 ? by < SC.H / 2 : by > SC.H / 2;'],
  ['the margin the wrong way for the person', 'mine = dir > 0 ? by < SC.H / 2 + P.over : by > SC.H / 2 - P.over;', 'mine = dir > 0 ? by < SC.H / 2 + P.over : by > SC.H / 2 + P.over;'],
  ['standing on the wrong side of the line', 'ty = ownY + dir * P.line; tx = bx;', 'ty = ownY - dir * P.line; tx = bx;'],
  ['standing at the wrong distance', 'ty = ownY + dir * P.line; tx = bx;', 'ty = ownY + dir * 10; tx = bx;'],
  ['waiting for shots going away', 'if (vy * dir < -8) {', 'if (vy * dir > -8) {'],
  ['waiting for every ball', 'if (vy * dir < -8) {', 'if (vy * dir < 800) {'],
  ['waiting for slow balls', 'if (vy * dir < -8) {', 'if (vy * dir < -0.8) {'],
  ['a wait that is too long', 't = Math.min(0.8, (ty - by) / vy);', 't = Math.min(8, (ty - by) / vy);'],
  ['a wait that is too short', 't = Math.min(0.8, (ty - by) / vy);', 't = Math.min(0.2, (ty - by) / vy);'],
  ['no waiting at the place of crossing', 't = Math.min(0.8, (ty - by) / vy); tx = bx + vx * t;', 't = Math.min(0.8, (ty - by) / vy); tx = bx;'],
  ['no bounce off the left wall', 'if (tx < SC.BR) tx = 2 * SC.BR - tx; else', 'if (tx < SC.BR) tx = SC.BR; else'],
  ['no bounce off the right wall', 'else if (tx > SC.W - SC.BR) tx = 2 * (SC.W - SC.BR) - tx;', 'else if (tx > SC.W - SC.BR) tx = SC.W - SC.BR;'],
  ['past the posts', 'tx = clamp(tx, SC.GX0 + 3, SC.GX1 - 3);', 'tx = clamp(tx, SC.GX0 - 6, SC.GX1 + 6);'],
  ['too close to the posts', 'tx = clamp(tx, SC.GX0 + 3, SC.GX1 - 3);', 'tx = clamp(tx, SC.GX0, SC.GX1);'],
  ['the posts only on one side', 'tx = clamp(tx, SC.GX0 + 3, SC.GX1 - 3);', 'tx = clamp(tx, SC.GX0 + 3, SC.W);'],
  ['the wrong goal to aim at', 'goalY = dir > 0 ? SC.Y1 : SC.Y0, ownY = dir > 0 ? SC.Y0 : SC.Y1', 'goalY = dir > 0 ? SC.Y0 : SC.Y1, ownY = dir > 0 ? SC.Y1 : SC.Y0'],
  ['the person\'s side plays the wrong way', 'dir = side === 0 ? -1 : 1,', 'dir = side === 0 ? 1 : -1,'],
  ['aiming at a corner', 'dx = SC.W / 2 + br.err - bx; dy = goalY - by;', 'dx = SC.W / 2 + br.err - bx; dy = goalY - by + 30;'],
  ['going round on the wrong test', 'if (along > -R * 0.6) {', 'if (along > R * 0.6) {'],
  ['going round only when level', 'if (along > -R * 0.6) {', 'if (along > 0) {'],
  ['going round when far behind', 'if (along > -R * 0.6) {', 'if (along > -R * 6) {'],
  ['always the same side', 'sgn = lat >= 0 ? 1 : -1;', 'sgn = 1;'],
  ['the side the wrong way', 'sgn = lat >= 0 ? 1 : -1;', 'sgn = lat >= 0 ? -1 : 1;'],
  ['the round-about place in front of the ball', 'tx = bx - ux * R * 0.5 + -uy * sgn * (R + 6);', 'tx = bx + ux * R * 0.5 + -uy * sgn * (R + 6);'],
  ['the round-about place too near', 'tx = bx - ux * R * 0.5 + -uy * sgn * (R + 6); ty = by - uy * R * 0.5 + ux * sgn * (R + 6);', 'tx = bx - ux * R * 0.5 + -uy * sgn * (R); ty = by - uy * R * 0.5 + ux * sgn * (R);'],
  ['the round-about place length', 'ty = by - uy * R * 0.5 + ux * sgn * (R + 6);', 'ty = by + uy * R * 0.5 + ux * sgn * (R + 6);'],
  ['the line more loose', 'else if (Math.abs(lat) > 4) {', 'else if (Math.abs(lat) > 40) {'],
  ['the line more strict', 'else if (Math.abs(lat) > 4) {', 'else if (Math.abs(lat) > 0.4) {'],
  ['getting behind too near', 'tx = bx - ux * (R + 4); ty = by - uy * (R + 4);', 'tx = bx - ux * (R - 4); ty = by - uy * (R - 4);'],
  ['getting behind in front', 'tx = bx - ux * (R + 4); ty = by - uy * (R + 4);', 'tx = bx + ux * (R + 4); ty = by + uy * (R + 4);'],
  ['running through the wrong way', 'tx = bx + ux * 8; ty = by + uy * 8;', 'tx = bx - ux * 8; ty = by - uy * 8;'],
  ['running through only to the ball', 'tx = bx + ux * 8; ty = by + uy * 8;', 'tx = bx; ty = by;'],
  ['a kick from further away', 'kick = P.kick && Math.sqrt(rx * rx + ry * ry) <= R + SC.KREACH - 1;', 'kick = P.kick && Math.sqrt(rx * rx + ry * ry) <= R + SC.KREACH + 4;'],
  ['a kick only from nearer', 'kick = P.kick && Math.sqrt(rx * rx + ry * ry) <= R + SC.KREACH - 1;', 'kick = P.kick && Math.sqrt(rx * rx + ry * ry) <= R;'],
  ['a kick when it does not kick', 'kick = P.kick && Math.sqrt(rx * rx + ry * ry) <= R + SC.KREACH - 1;', 'kick = Math.sqrt(rx * rx + ry * ry) <= R + SC.KREACH - 1;'],
  ['a kick that is never meant', 'kick = P.kick && Math.sqrt(rx * rx + ry * ry) <= R + SC.KREACH - 1;', 'kick = false;'],
  ['full speed up to the spot', 'if (m > slow) { dx /= m; dy /= m; } else { dx /= slow; dy /= slow; }', 'if (m > 0) { dx /= m; dy /= m; } else { dx /= slow; dy /= slow; }'],
  ['slowing down from further', 'm = Math.sqrt(dx * dx + dy * dy);\n    if (m > slow)', 'm = Math.sqrt(dx * dx + dy * dy);\n    slow = 20;\n    if (m > slow)'],
  ['the aim for a kick of the wrong side', 'd > SC.PR + SC.BR + SC.KREACH) { p.kd = SC.WHIFF; return; }', 'd >= SC.PR + SC.BR + SC.KREACH) { p.kd = SC.WHIFF; return; }'],
  ['a kick that is never over', 'if (p.kd > 0) return;', 'if (p.kd > 1e9) return;'],
  ['a miss that costs as much as a kick', 'p.kd = SC.WHIFF; return; }', 'p.kd = SC.KCD; return; }'],
  ['a miss that costs nothing', 'p.kd = SC.WHIFF; return; }', 'return; }'],
  ['a kick that costs nothing', 'b.vy = dy / d * SC.KS; p.kd = SC.KCD;', 'b.vy = dy / d * SC.KS;'],
  ['a half strong kick', 'b.vx = dx / d * SC.KS; b.vy = dy / d * SC.KS;', 'b.vx = dx / d * SC.KS * 0.5; b.vy = dy / d * SC.KS * 0.5;'],
  ['a kick that adds to the ball', 'b.vx = dx / d * SC.KS; b.vy = dy / d * SC.KS;', 'b.vx += dx / d * SC.KS; b.vy += dy / d * SC.KS;'],
  ['a kick that is not heard', "    s.ev.push('kick');\n", ''],
  ['a kick under the player the wrong way', 'if (d < 1e-6) { dx = 0; dy = k === 0 ? -1 : 1; d = 1; }', 'if (d < 1e-6) { dx = 0; dy = k === 0 ? 1 : -1; d = 1; }'],
  ['no kick under the player', 'if (d < 1e-6) { dx = 0; dy = k === 0 ? -1 : 1; d = 1; }', 'if (d < 0) { dx = 0; dy = k === 0 ? -1 : 1; d = 1; }'],
  ['walls the ball goes through', 't = clamp(((b.x - sg[0]) * ex + (b.y - sg[1]) * ey) / (ex * ex + ey * ey), 0, 1);', 't = ((b.x - sg[0]) * ex + (b.y - sg[1]) * ey) / (ex * ex + ey * ey);'],
  ['a ball that sinks into walls', 'b.x = qx + nx * SC.BR; b.y = qy + ny * SC.BR;', 'b.x = qx + nx * (SC.BR - 1); b.y = qy + ny * (SC.BR - 1);'],
  ['a ball that does not turn', 'if (vn < 0) { b.vx -= (1 + SC.BE) * vn * nx;', 'if (vn > 0) { b.vx -= (1 + SC.BE) * vn * nx;'],
  ['a ball that turns off the wall by a different rule', 'b.vx -= (1 + SC.BE) * vn * nx; b.vy -= (1 + SC.BE) * vn * ny; hit = Math.max(hit, -vn); }\n      }\n    }\n    return hit;\n  }\n  function playerHit', 'b.vx -= (1 + SC.BE) * vn * nx; b.vy -= 2 * vn * ny; hit = Math.max(hit, -vn); }\n      }\n    }\n    return hit;\n  }\n  function playerHit'],
  ['no pushing back from the wall of a flat line', 'if (d < SC.BR) {\n        if (d < 1e-6) {', 'if (d < SC.BR - 1) {\n        if (d < 1e-6) {'],
  ['a ball on a wall that is lost', 'if (d < 1e-6) {\n          nx = -ey; ny = ex;', 'if (d < 0) {\n          nx = -ey; ny = ex;'],
  ['a ball on a wall pushed out of the pitch', 'if ((SC.W / 2 - qx) * nx + (SC.H / 2 - qy) * ny < 0) { nx = -nx; ny = -ny; }', 'if ((SC.W / 2 - qx) * nx + (SC.H / 2 - qy) * ny > 0) { nx = -nx; ny = -ny; }'],
  ['the wall not heard', 'if (wall > 25) s.ev.push(\'wall\');', 'if (wall > 250) s.ev.push(\'wall\');'],
  ['every wall touch heard', 'if (wall > 25) s.ev.push(\'wall\');', 'if (wall > 2) s.ev.push(\'wall\');'],
  ['a ball in a player that is pushed the wrong way', 'b.x = p.x + nx * R; b.y = p.y + ny * R;', 'b.x = p.x + nx * (R - 2); b.y = p.y + ny * (R - 2);'],
  ['a ball under a player pushed the wrong way', 'if (d < 1e-6) { nx = 0; ny = k === 0 ? -1 : 1; } else', 'if (d < 1e-6) { nx = 0; ny = k === 0 ? 1 : -1; } else'],
  ['a player with no speed of its own in the contact', 'vn = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;', 'vn = b.vx * nx + b.vy * ny;'],
  ['a player that is too heavy a hit', 'if (vn < 0) { b.vx -= (1 + SC.PE) * vn * nx; b.vy -= (1 + SC.PE) * vn * ny; hit = Math.max(hit, -vn); }\n      }\n    }\n    return hit;', 'if (vn < 0) { b.vx -= (1 + SC.PE) * vn * nx; b.vy -= (1 + SC.PE) * vn * ny * 0.5; hit = Math.max(hit, -vn); }\n      }\n    }\n    return hit;'],
  ['a touch that is never heard', 'if (hit > 12) s.ev.push(\'hit\');', 'if (hit > 120) s.ev.push(\'hit\');'],
  ['every touch heard', 'if (hit > 12) s.ev.push(\'hit\');', 'if (hit > 1) s.ev.push(\'hit\');'],
  ['players in the pockets', 'y = clamp(p.y, SC.Y0 + SC.PR, SC.Y1 - SC.PR);', 'y = clamp(p.y, SC.Y0, SC.Y1);'],
  ['players out of the sides', 'var x = clamp(p.x, SC.PR, SC.W - SC.PR),', 'var x = clamp(p.x, 0, SC.W),'],
  ['players that keep their speed at an edge', 'if (x !== p.x) { p.x = x; p.vx = 0; }', 'if (x !== p.x) { p.x = x; }'],
  ['players that keep their speed at the top', 'if (y !== p.y) { p.y = y; p.vy = 0; }', 'if (y !== p.y) { p.y = y; }'],
  ['faster across', 'if (m > 1) { ux /= m; uy /= m; }', 'if (m > 1.5) { ux /= m; uy /= m; }'],
  ['no limit on steering', 'if (m > 1) { ux /= m; uy /= m; }', 'if (m > 1e9) { ux /= m; uy /= m; }'],
  ['steering not kept in', 'ix = clamp(num(inp.dx), -1, 1); iy = clamp(num(inp.dy), -1, 1);', 'ix = num(inp.dx); iy = num(inp.dy);'],
  ['bad steering believed', 'function num(v) { return typeof v === \'number\' && isFinite(v) ? v : 0; }', 'function num(v) { return +v || 0; }'],
  ['steering that is not a number breaks it', 'function num(v) { return typeof v === \'number\' && isFinite(v) ? v : 0; }', 'function num(v) { return typeof v === \'number\' ? v : 0; }'],
  ['speeding up in one go', 'if (d <= a) { p.vx = tx; p.vy = ty; } else { p.vx += dx / d * a; p.vy += dy / d * a; }', 'p.vx = tx; p.vy = ty;'],
  ['speeding up the wrong way', 'p.vx += dx / d * a; p.vy += dy / d * a; }', 'p.vx += dx / d * a; p.vy -= dy / d * a; }'],
  ['no stop after a speed up', 'if (d <= a) { p.vx = tx; p.vy = ty; }', 'if (d <= 0) { p.vx = tx; p.vy = ty; }'],
  ['players that overlap more', 'R2 = SC.PR * 2,', 'R2 = SC.PR,'],
  ['players only half pushed', 'ov = (R2 - d) / 2; nx /= d; ny /= d;', 'ov = (R2 - d) / 4; nx /= d; ny /= d;'],
  ['players pushed together', 'a.x -= nx * ov; a.y -= ny * ov; c.x += nx * ov; c.y += ny * ov;', 'a.x += nx * ov; a.y += ny * ov; c.x -= nx * ov; c.y -= ny * ov;'],
  ['players pushed out of the pitch', 'c.x += nx * ov; c.y += ny * ov; keepIn(a); keepIn(c);', 'c.x += nx * ov; c.y += ny * ov;'],
  ['two on one spot stay', 'if (d < 1e-6) { nx = 0; ny = 1; d = 1; }\n      ov', 'if (d < 0) { nx = 0; ny = 1; d = 1; }\n      ov'],
  ['pauses that do not run out', 'a.kd = Math.max(0, a.kd - STEP); c.kd = Math.max(0, c.kd - STEP);', 'a.kd = Math.max(0, a.kd - 0); c.kd = Math.max(0, c.kd - 0);'],
  ['the computer\'s pause that does not run out', 'c.kd = Math.max(0, c.kd - STEP);', 'c.kd = Math.max(0, c.kd - 0);'],
  ['no friction', 'sp = Math.exp(-SC.BF * STEP); b.vx *= sp; b.vy *= sp;', 'sp = 1; b.vx *= sp; b.vy *= sp;'],
  ['friction on one way only', 'b.vx *= sp; b.vy *= sp; b.x += b.vx * STEP;', 'b.vx *= sp; b.x += b.vx * STEP;'],
  ['the ball moved before the friction', 'sp = Math.exp(-SC.BF * STEP); b.vx *= sp; b.vy *= sp; b.x += b.vx * STEP; b.y += b.vy * STEP;', 'b.x += b.vx * STEP; b.y += b.vy * STEP; sp = Math.exp(-SC.BF * STEP); b.vx *= sp; b.vy *= sp;'],
  ['players that do not stop at a ball against a wall', 'if (d < SC.PR + SC.BR - 1e-6 && d > 1e-6) {', 'if (d < 0) {'],
  ['players pushed the wrong way by a ball against a wall', 's.p[k].x -= (b.x - s.p[k].x) / d * ov; s.p[k].y -= (b.y - s.p[k].y) / d * ov;', 's.p[k].x += (b.x - s.p[k].x) / d * ov; s.p[k].y += (b.y - s.p[k].y) / d * ov;'],
  ['a ball with no speed limit', 'if (sp > SC.BMAX) {', 'if (sp > 1e9) {'],
  ['a goal at the line', 'if (b.y < SC.Y0 - SC.BR) { score(s, 0); return; }', 'if (b.y < SC.Y0) { score(s, 0); return; }'],
  ['a goal at the bottom line', 'if (b.y > SC.Y1 + SC.BR) { score(s, 1); return; }', 'if (b.y > SC.Y1) { score(s, 1); return; }'],
  ['a goal that is further in', 'if (b.y < SC.Y0 - SC.BR) { score(s, 0); return; }', 'if (b.y < SC.Y0 - SC.BR - 1) { score(s, 0); return; }'],
  ['a goal at the bottom that is further in', 'if (b.y > SC.Y1 + SC.BR) { score(s, 1); return; }', 'if (b.y > SC.Y1 + SC.BR + 1) { score(s, 1); return; }'],
  ['the goals the wrong way', 'if (b.y < SC.Y0 - SC.BR) { score(s, 0); return; }', 'if (b.y < SC.Y0 - SC.BR) { score(s, 1); return; }'],
  ['the goal not counted', 's.goals[side]++; s.last = side;', 's.last = side;'],
  ['the scorer forgotten', 's.goals[side]++; s.last = side;', 's.goals[side]++;'],
  ['the scorer the wrong one', 's.goals[side]++; s.last = side;', 's.goals[side]++; s.last = 1 - side;'],
  ['a goal not heard', "s.last = side; s.ev.push('goal');", 's.last = side;'],
  ['a ball that keeps rolling after a goal', 's.b.vx = s.b.vy = 0; s.p[0].vx = s.p[0].vy = s.p[1].vx = s.p[1].vy = 0;', 's.p[0].vx = s.p[0].vy = s.p[1].vx = s.p[1].vy = 0;'],
  ['the extra time goes on after a goal', 'if (s.golden) { finish(s, false); return; }', 'if (s.golden) { s.ev.push(\'x\'); }'],
  ['the extra time ends with a bell', 'if (s.golden) { finish(s, false); return; }', 'if (s.golden) { finish(s, true); return; }'],
  ['no pause after a goal', "s.phase = 'goal'; s.pause = SC.GOALWAIT;", "s.phase = 'play'; s.pause = 0;"],
  ['the pause after a goal is not counted down', "if (s.phase === 'goal') { s.pause -= STEP; if (s.pause <= 1e-9) restart(s); return; }", "if (s.phase === 'goal') { if (s.pause <= 1e-9) restart(s); return; }"],
  ['no wait counted down at the start', "if (s.phase === 'ready') { s.pause -= STEP; if (s.pause <= 1e-9) { s.phase = 'play'; s.ev.push('go'); } return; }", "if (s.phase === 'ready') { s.phase = 'play'; s.ev.push('go'); return; }"],
  ['the start not heard', "{ s.phase = 'play'; s.ev.push('go'); } return; }", "{ s.phase = 'play'; } return; }"],
  ['the wait at the start that waits a tick too long', "if (s.pause <= 1e-9) { s.phase = 'play'; s.ev.push('go'); } return; }", "if (s.pause < -1e-9) { s.phase = 'play'; s.ev.push('go'); } return; }"],
  ['the pause after a goal a tick too long', "if (s.pause <= 1e-9) restart(s); return; }", "if (s.pause < -1e-9) restart(s); return; }"],
  ['a ball that is still but hit', 's.still = sp < 4 ? s.still + 1 : 0;', 's.still = sp < 40 ? s.still + 1 : 0;'],
  ['a ball that is never still', 's.still = sp < 4 ? s.still + 1 : 0;', 's.still = sp < 0.4 ? s.still + 1 : 0;'],
  ['a ball that is still but not counted', 's.still = sp < 4 ? s.still + 1 : 0;', 's.still = sp < 4 ? s.still + 1 : s.still;'],
  ['a ball put back too soon', 'if (s.still >= SC.STILL * RATE) {', 'if (s.still >= SC.STILL * RATE - 1) {'],
  ['a ball put back too late', 'if (s.still >= SC.STILL * RATE) {', 'if (s.still > SC.STILL * RATE) {'],
  ['a ball put back and not heard', "restart(s); s.ev.push('reset'); return; }", 'restart(s); return; }'],
  ['a ball that is put back and play goes on', "restart(s); s.ev.push('reset'); return; }", "s.still = 0; s.ev.push('reset'); return; }"],
  ['a clock that runs in ticks of the wrong size', 's.played++; s.left = (s.limit - s.played) / RATE;', 's.played++; s.left = (s.limit - s.played) / 100;'],
  ['a clock that does not count', 's.played++; s.left = (s.limit - s.played) / RATE;', 's.left = (s.limit - s.played) / RATE;'],
  ['a clock that shows nothing', 's.played++; s.left = (s.limit - s.played) / RATE;', 's.played++;'],
  ['an end a tick too late', 'if (s.played >= s.limit) {', 'if (s.played > s.limit) {'],
  ['an end a tick too early', 'if (s.played >= s.limit) {', 'if (s.played >= s.limit - 1) {'],
  ['an end with the same goals', 'if (s.goals[0] !== s.goals[1]) finish(s, true);', 'if (s.goals[0] >= s.goals[1]) finish(s, true);'],
  ['an end without extra time', 'else { s.golden = true; s.goldTicks = 0; s.ev.push(\'golden\'); }', 'else finish(s, true);'],
  ['extra time not heard', "s.golden = true; s.goldTicks = 0; s.ev.push('golden'); }", 's.golden = true; s.goldTicks = 0; }'],
  ['extra time that is too long', 'if (s.goldTicks >= SC.GOLD * RATE) finish(s, true);', 'if (s.goldTicks >= SC.GOLD * RATE * 2) finish(s, true);'],
  ['extra time that is a tick too long', 'if (s.goldTicks >= SC.GOLD * RATE) finish(s, true);', 'if (s.goldTicks > SC.GOLD * RATE) finish(s, true);'],
  ['extra time that never counts', 's.goldTicks++;', 's.goldTicks += 0;'],
  ['extra time that does not end the match', 'if (s.goldTicks >= SC.GOLD * RATE) finish(s, true);', 'if (s.goldTicks >= SC.GOLD * RATE) { s.goldTicks = 0; }'],
  ['a step of any length', 's.acc += Math.min(dt, 1);', 's.acc += Math.min(dt, 100);'],
  ['no steps of less than a tick', 'while (s.acc >= STEP - 1e-9 && !s.over)', 'while (s.acc > STEP && !s.over)'],
  ['steps that do not stop at the end', 'while (s.acc >= STEP - 1e-9 && !s.over)', 'while (s.acc >= STEP - 1e-9)'],
  ['steps that do not take away', 's.acc -= STEP; tick(s, inp);', 'tick(s, inp); s.acc -= STEP * 0;'],
  ['steps of any kind', "if (s.over || typeof dt !== 'number' || !(dt > 0)) return;", "if (s.over || !(dt > 0)) return;"],
  ['steps of text', "if (s.over || typeof dt !== 'number' || !(dt > 0)) return;", "if (s.over || typeof dt !== 'number') return;"],
  ['a match that goes on when over', "if (s.over || typeof dt !== 'number' || !(dt > 0)) return;", "if (typeof dt !== 'number' || !(dt > 0)) return;"],
  ['a kick asked for out of play', "if (inp && inp.kick && s.phase === 'play') s.kickReq = true;", 'if (inp && inp.kick) s.kickReq = true;'],
  ['a kick that is kept', '    s.kickReq = false;\n  };', '  };'],
  ['a kick that is not asked for', "if (inp && inp.kick && s.phase === 'play') s.kickReq = true;", "if (inp && inp.kick === 2 && s.phase === 'play') s.kickReq = true;"],
  ['a kick only for the first of two', 'if (s.kickReq) { s.kickReq = false; doKick(s, 0); }', 'if (s.kickReq) { doKick(s, 0); }'],
  ['no kick for the person', 'if (s.kickReq) { s.kickReq = false; doKick(s, 0); }', 'if (s.kickReq) { s.kickReq = false; }'],
  ['the computer\'s kick for the person', 'if (s.cmd.kick) { s.cmd.kick = false; doKick(s, 1); }', 'if (s.cmd.kick) { s.cmd.kick = false; doKick(s, 0); }'],
  ['the computer that never kicks', 'if (s.cmd.kick) { s.cmd.kick = false; doKick(s, 1); }', 'if (s.cmd.kick) { s.cmd.kick = false; }'],
  ['the computer that thinks every tick', 'if (s.tick % SC.THINK === 0) s.cmd = SC.plan(s, 1, P);', 's.cmd = SC.plan(s, 1, P);'],
  ['the computer that thinks every 5', 'if (s.tick % SC.THINK === 0) s.cmd = SC.plan(s, 1, P);', 'if (s.tick % 5 === 0) s.cmd = SC.plan(s, 1, P);'],
  ['the computer that thinks later', 'if (s.tick % SC.THINK === 0) s.cmd = SC.plan(s, 1, P);\n    s.tick++;', 's.tick++;\n    if (s.tick % SC.THINK === 0) s.cmd = SC.plan(s, 1, P);'],
  ['the computer that never thinks', 'if (s.tick % SC.THINK === 0) s.cmd = SC.plan(s, 1, P);', 'if (s.tick % SC.THINK === -1) s.cmd = SC.plan(s, 1, P);'],
  ['the computer with the wrong level', 'SC.plan(s, 1, P);', 'SC.plan(s, 1, SC.LEVELS[1]);'],
  ['the computer with the wrong speed', 'drive(c, s.cmd.dx, s.cmd.dy, P.av);', 'drive(c, s.cmd.dx, s.cmd.dy, SC.PV);'],
  ['the person with the computer\'s speed', 'drive(a, ix, iy, SC.PV);', 'drive(a, ix, iy, P.av);'],
  ['the computer that is not moved', 'drive(a, ix, iy, SC.PV); drive(c, s.cmd.dx, s.cmd.dy, P.av);', 'drive(a, ix, iy, SC.PV);'],
  ['the person that is not moved', 'drive(a, ix, iy, SC.PV); drive(c, s.cmd.dx, s.cmd.dy, P.av);', 'drive(c, s.cmd.dx, s.cmd.dy, P.av);'],
  ['a result the wrong way', "s.goals[0] > s.goals[1] ? 'win' : s.goals[0] < s.goals[1] ? 'lose' : 'draw'", "s.goals[0] < s.goals[1] ? 'win' : s.goals[0] > s.goals[1] ? 'lose' : 'draw'"],
  ['a result before the end', "return !s.over ? '' :", "return !s.over && false ? '' :"],
  ['a draw that is a win', "s.goals[0] < s.goals[1] ? 'lose' : 'draw'", "s.goals[0] < s.goals[1] ? 'lose' : 'win'"],
  ['a margin that is the goals', 'return s.over && s.goals[0] > s.goals[1] ? s.goals[0] - s.goals[1] : 0;', 'return s.over && s.goals[0] > s.goals[1] ? s.goals[0] : 0;'],
  ['a margin for a loss', 'return s.over && s.goals[0] > s.goals[1] ? s.goals[0] - s.goals[1] : 0;', 'return s.over ? Math.abs(s.goals[0] - s.goals[1]) : 0;'],
  ['a margin before the end', 'return s.over && s.goals[0] > s.goals[1] ? s.goals[0] - s.goals[1] : 0;', 'return s.goals[0] > s.goals[1] ? s.goals[0] - s.goals[1] : 0;'],
  ['levels that go wrong', 'var lv = level === 0 || level === 2 ? level : 1,', 'var lv = level === 0 || level === 2 || level === 3 ? level : 1,'],
  ['any length', 'sc = secs === 60 || secs === 120 ? secs : 90,', 'sc = secs > 0 ? secs : 90,'],
  ['a match that is not made again', 'rnd: G.rng(seed),', 'rnd: G.rng(1),'],
  ['no kick-off places', "p: [{ x: st.me[0], y: st.me[1], vx: 0, vy: 0, kd: 0 }", "p: [{ x: st.me[0], y: st.me[1] - 10, vx: 0, vy: 0, kd: 0 }"],
  ['a ball not in the middle', 'b: { x: st.ball[0], y: st.ball[1], vx: 0, vy: 0 }', 'b: { x: st.ball[0], y: st.ball[1] + 2, vx: 0, vy: 0 }'],
  ['the right wall of the top pocket stops short of the goal line', '[SC.GX1, 0, SC.GX1, SC.Y0],', '[SC.GX1, 0, SC.GX1, SC.Y0 - 4],'],
  ['no wall on the left side', '[0, SC.Y0, 0, SC.Y1],', '[0, SC.Y0, 0, SC.Y0 + 0.001],'],
  ['no wall on the right side', '[SC.W, SC.Y0, SC.W, SC.Y1],', '[SC.W, SC.Y0, SC.W, SC.Y0 + 0.001],'],
  ['no left piece of the top line', '[0, SC.Y0, SC.GX0, SC.Y0],', '[0, SC.Y0, 1, SC.Y0],'],
  ['no right piece of the top line', '[SC.GX1, SC.Y0, SC.W, SC.Y0],', '[SC.GX1, SC.Y0, SC.GX1 + 1, SC.Y0],'],
  ['no left piece of the bottom line', '[0, SC.Y1, SC.GX0, SC.Y1],', '[0, SC.Y1, 1, SC.Y1],'],
  ['no right piece of the bottom line', '[SC.GX1, SC.Y1, SC.W, SC.Y1],', '[SC.GX1, SC.Y1, SC.GX1 + 1, SC.Y1],'],
  ['no wall of the bottom pocket on the left', '[SC.GX0, SC.Y1, SC.GX0, SC.H],', '[SC.GX0, SC.Y1, SC.GX0, SC.Y1 + 1],'],
  ['no wall of the bottom pocket on the right', '[SC.GX1, SC.Y1, SC.GX1, SC.H],', '[SC.GX1, SC.Y1, SC.GX1, SC.Y1 + 1],'],
  ['no wall of the top pocket on the left', '[SC.GX0, 0, SC.GX0, SC.Y0],', '[SC.GX0, 6, SC.GX0, SC.Y0],']
];
/* the breakages that only the whole matches notice carry 'deep' as a fourth entry */

S.purity();
S.run(battery, breaks, 250);
S.end();
