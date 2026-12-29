/* tests/games-lanes.test.js (1.26.0): the rules of «الطريق» (assets/www/games-lanes-core.js), as numbers, in node. Three parts:
   1) the real file: the numbers, the start, the rows (the random numbers each one takes, the way through, the spacing, the blocks), the car (moves, edges of a block to the tick, every lane against every row),
      the points (a row that went by, a block right beside the car), the speed, the end, steps of any size, and bots that play whole games at every level
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-lanes-core.js', 'lanes');

const NUM = { W: 80, H: 128, LANES: 4, LW: 20, BLW: 16, BLH: 8, CARW: 12, CARH: 10, CARY: 104, SPACE: 40, JIT: 14, FREE: 0.2 };
const LEVELS = [
  { v0: 30, vmax: 70, ramp: 0.5, d0: 0.3, d1: 0.55, far: 2400 },
  { v0: 36, vmax: 84, ramp: 0.7, d0: 0.35, d1: 0.65, far: 2200 },
  { v0: 42, vmax: 98, ramp: 0.9, d0: 0.4, d1: 0.72, far: 2000 }
];

let runs = 0;
function battery(L, deep) {
  /* the first run is the real file and collects every failure; a run on a breakage stops at the first failed check */
  const mutant = runs++ > 0, c = S.counter(), ok0 = c.ok, near = c.near, LN = L.G.lanes, T = 1 / 60;
  const ok = (cond, msg) => { ok0(cond, msg); if (mutant && !cond) throw new Error(msg); };
  c.ok = ok;
  const fresh = (lv, seed) => LN.create(seed === undefined ? 5 : seed, lv === undefined ? 1 : lv);
  const ticks = s => Math.round(s.t * 60);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const has = (s, k) => s.ev.indexOf(k) >= 0;
  const count = (s, k) => s.ev.filter(e => e === k).length;
  const run = (s, secs, fn) => { const n = Math.round(secs * 60); for (let i = 0; i < n && !s.over; i++) { if (fn) fn(s); LN.step(s, T); } };
  /* a road with no rows that makes none of its own: the rows are put there by the test */
  const blank = (lv, lane) => { const s = fresh(lv, 5); s.next = 1e12; if (lane !== undefined) s.lane = lane; return s; };
  const put = (s, y, m, p) => { const r = { id: s.made++, y: y, m: m, p: p === undefined ? 0 : p, done: false }; s.rows.push(r); return r; };
  /* what a tick moves the rows by, at the start of a level (t = 0) */
  const dy0 = lv => { const v = Math.min(LEVELS[lv].vmax, LEVELS[lv].v0 + LEVELS[lv].ramp * T); return v * T; };
  /* a list of numbers for the random function, taken one after the other and then round again */
  const seq = a => { let i = 0; return () => a[i++ % a.length]; };
  const bits = m => [0, 1, 2, 3].filter(i => (m >> i) & 1).join('');
  /* the rows of a game, as many as asked: the road is kept clear of the car by moving it out of the way, so the rows are those the seed makes */
  const harvest = (lv, seed, want, dt) => {
    const s = fresh(lv, seed), out = [], seen = {};
    for (let k = 0; out.length < want; k++) {
      if (k > 200000) throw new Error('rows are not made as the road moves on');
      s.over = false; s.lane = -1; LN.step(s, dt || T); s.over = false;
      for (const r of s.rows) if (!seen[r.id]) { seen[r.id] = true; out.push({ id: r.id, m: r.m, p: r.p, dist: s.dist, next: s.next, y: r.y }); }
    }
    return out.slice(0, want);
  };
  /* the lanes a car can be in when it goes by each row, if it moves one lane at the most between two rows; empty means there is no way through */
  const reach = rows => {
    let cur = [1]; const sizes = [];
    for (const r of rows) {
      const nx = [];
      for (let l = 0; l < 4; l++) if (!((r.m >> l) & 1) && cur.some(q => Math.abs(q - l) <= 1)) nx.push(l);
      cur = nx; sizes.push(cur.length);
      if (!cur.length) break;
    }
    return { left: cur, sizes };
  };
  /* a player that follows the way through of the next row as soon as the road is free of rows that overlap the car, after a pause of `delay` seconds */
  const overlapped = s => s.rows.some(r => r.y < LN.CARY + LN.CARH && r.y + LN.BLH > LN.CARY);
  const nextRow = s => { let b = null; for (const r of s.rows) if (r.y + LN.BLH <= LN.CARY && (!b || r.y > b.y)) b = r; return b; };
  const player = delay => {
    let wait = 0, was = true;
    return s => {
      const busy = overlapped(s);
      if (busy) { was = true; return; }
      if (was) { wait = 0; was = false; }
      wait += T;
      if (wait < delay) return;
      const r = nextRow(s);
      if (!r) return;
      if (s.lane < r.p) { LN.move(s, 1); wait = -1e9; } else if (s.lane > r.p) { LN.move(s, -1); wait = -1e9; }
    };
  };
  const state = s => JSON.stringify({ t: s.t, v: s.v, dist: s.dist, next: s.next, lane: s.lane, p: s.p, rows: s.rows, score: s.score, passed: s.passed, near: s.near, moves: s.moves, over: s.over, acc: s.acc });

  /* ---------- the numbers ---------- */
  ok(Object.keys(NUM).every(k => LN[k] === NUM[k]), 'the numbers of the game are ' + JSON.stringify(NUM));
  ok(Object.keys(LN).sort().join() === Object.keys(NUM).concat(['LEVELS', 'create', 'move', 'result', 'score', 'step']).sort().join(), 'the file offers exactly the numbers, the levels and create, move, step, result, score');
  ok(JSON.stringify(LN.LEVELS) === JSON.stringify(LEVELS), 'three levels: the speed, how it grows, how many blocks, and how far the blocks take to get there');
  ok(LN.LW * LN.LANES === LN.W && LN.BLW < LN.LW && LN.CARW < LN.LW && LN.CARY + LN.CARH < LN.H && LN.CARY > LN.H / 2, 'four lanes fill the width, the blocks and the car are narrower than a lane, and the car is in the lower part of the road');
  LN.LEVELS.forEach((lv, i) => {
    ok(lv.v0 < lv.vmax && lv.ramp > 0 && lv.d0 > 0 && lv.d0 < lv.d1 && lv.d1 < 1 && lv.far > 1000, 'level ' + i + ': the speed grows to a top, and blocks get more frequent but never fill a row');
    const free = (LN.SPACE - LN.BLH - LN.CARH) / lv.vmax;
    ok(free >= LN.FREE && free < 0.5, 'level ' + i + ': between two rows there is room for one move even at the top speed (' + free.toFixed(3) + ' s, at least ' + LN.FREE + ')');
    ok(LN.SPACE > LN.BLH + LN.CARH, 'level ' + i + ': a row has gone before the next one comes');
  });
  ok(LEVELS[0].v0 < LEVELS[1].v0 && LEVELS[1].v0 < LEVELS[2].v0 && LEVELS[0].vmax < LEVELS[1].vmax && LEVELS[1].vmax < LEVELS[2].vmax && LEVELS[0].ramp < LEVELS[1].ramp && LEVELS[1].ramp < LEVELS[2].ramp &&
    LEVELS[0].d0 < LEVELS[1].d0 && LEVELS[1].d0 < LEVELS[2].d0 && LEVELS[0].d1 < LEVELS[1].d1 && LEVELS[1].d1 < LEVELS[2].d1 && LEVELS[0].far > LEVELS[1].far && LEVELS[1].far > LEVELS[2].far, 'each level is harder than the one before: faster, more blocks, sooner');

  /* ---------- the start ---------- */
  {
    const s = fresh(1, 5);
    ok(s.level === 1 && s.seed === 5 && s.acc === 0 && s.t === 0 && s.dist === 0 && s.next === 0 && s.lane === 1 && s.p === 1 && s.rows.length === 0 && s.made === 0, 'a game starts at the beginning: the car in the second lane, no rows yet');
    ok(s.score === 0 && s.passed === 0 && s.near === 0 && s.moves === 0 && s.ev.length === 0 && s.over === false && s.v === 36, 'nothing scored, nothing happened, and the road moves at the speed of the level');
    ok(LN.create(5, 0).level === 0 && LN.create(5, 2).level === 2 && LN.create(5, 1).level === 1 && LN.create(5, 7).level === 1 && LN.create(5, -1).level === 1 && LN.create(5).level === 1 && LN.create(5, '2').level === 1, 'level 0 and 2 are kept, anything else is the middle level');
    ok(LN.create(5, 0).v === 30 && LN.create(5, 2).v === 42, 'the speed at the start is the speed of the level');
    ok(!!LN.create(undefined, 1) && !!LN.create(NaN, 1) && !!LN.create(-9, 1) && !!LN.create(2 ** 40, 1), 'a missing, broken, negative or huge seed still gives a game');
    ok(LN.result(s) === '' && LN.score(s) === 0, 'no result yet');
    const a = fresh(1, 5), b = fresh(1, 5), d = fresh(1, 6);
    run(a, 8); run(b, 8); run(d, 8);
    ok(same(a.rows, b.rows) && !same(a.rows, d.rows), 'a seed makes the same road every time, another seed another road');
  }

  /* ---------- a row: the random numbers it takes and what it makes of them ---------- */
  {
    /* numbers: way through, space, then the four lanes */
    const mk = (vals, lv) => { const s = fresh(lv === undefined ? 1 : lv, 5); s.rnd = seq(vals); LN.step(s, T); return s; };
    const a = mk([0.5, 0.5, 0.9, 0.9, 0.9, 0.9]);
    ok(a.rows.length === 1 && a.rows[0].p === 1 && a.rows[0].m === 0 && a.p === 1, 'with the middle numbers the way through stays where it is and nothing blocks it (the blocks need a number under ' + 0.35 + ')');
    ok(a.next === 40 + 7, 'a half for the space is 40 + 7 (' + a.next + ')');
    const b = mk([0.1, 0.5, 0.1, 0.1, 0.1, 0.1]);
    ok(b.rows[0].p === 0 && b.rows[0].m === 14 && bits(b.rows[0].m) === '123', 'a low first number moves the way through one lane to the left, and low numbers block every other lane');
    const d = mk([0.9, 0.5, 0.1, 0.1, 0.1, 0.1]);
    ok(d.rows[0].p === 2 && d.rows[0].m === 11 && bits(d.rows[0].m) === '013', 'a high first number moves it one lane to the right (lanes 0, 1 and 3 blocked)');
    const e = mk([0.4, 0.5, 0.9, 0.1, 0.9, 0.1]);
    ok(e.rows[0].p === 1 && bits(e.rows[0].m) === '3' && e.rows[0].m === 8, 'the four lane numbers go to the four lanes in order, and the way through is never blocked (lane 1 has a low number and is open)');
    const f = mk([0.3333, 0.5, 0.9, 0.9, 0.9, 0.9]), g = mk([0.3334, 0.5, 0.9, 0.9, 0.9, 0.9]), h = mk([0.6666, 0.5, 0.9, 0.9, 0.9, 0.9]), i = mk([0.6667, 0.5, 0.9, 0.9, 0.9, 0.9]);
    ok(f.rows[0].p === 0 && g.rows[0].p === 1 && h.rows[0].p === 1 && i.rows[0].p === 2, 'the thirds: under 1/3 left, under 2/3 stay, over that right');
    const j = mk([0.999, 0.999, 0.9, 0.9, 0.9, 0.9]);
    ok(j.next === 40 + 14, 'the largest space is 40 + 14');
    const k = mk([0.5, 0, 0.9, 0.9, 0.9, 0.9]);
    ok(k.next === 40, 'the smallest space is 40');
    /* a number just under the level's chance blocks, just over does not */
    const dens = LEVELS[1].d0 + (LEVELS[1].d1 - LEVELS[1].d0) * (36 / 60 / 2200);
    const lo = mk([0.5, 0.5, dens - 1e-6, 0.9, 0.9, 0.9]), hi = mk([0.5, 0.5, dens + 1e-6, 0.9, 0.9, 0.9]);
    ok(((lo.rows[0].m >> 0) & 1) === 1 && ((hi.rows[0].m >> 0) & 1) === 0, 'a lane is blocked by a number below the chance of the level at that distance and left alone by one above it');
    const edge = (p0, first) => { const s = fresh(1, 5); s.p = p0; s.rnd = seq([first, 0.5, 0.9, 0.9, 0.9, 0.9]); LN.step(s, T); return s.rows[0].p; };
    ok(edge(0, 0.1) === 0 && edge(3, 0.9) === 3 && edge(0, 0.9) === 1 && edge(3, 0.1) === 2 && edge(2, 0.5) === 2, 'the way through stays inside the four lanes');
    /* six numbers for every row, whatever the row turns out to be */
    const x = fresh(1, 9); let r = 0; const f0 = x.rnd; x.rnd = () => { r++; return f0(); };
    run(x, 12);
    ok(x.made >= 5 && r === 6 * x.made, 'every row takes exactly six random numbers (' + r + ' for ' + x.made + ' rows)');
    const y = fresh(2, 9); r = 0; const f1 = y.rnd; y.rnd = () => { r++; return f1(); };
    run(y, 12);
    ok(y.made >= 5 && r === 6 * y.made, 'also at the hard level');
  }
  {
    /* the first row comes in at the top, just outside the view, and moves down with the road */
    const s = fresh(1, 5); LN.step(s, T);
    ok(s.rows.length === 1 && s.rows[0].id === 0 && near(s.rows[0].y, -LN.BLH + s.dist, 1e-9) && s.rows[0].done === false, 'the first row is made in the first tick, its top edge at -8 plus what the road has moved');
    ok(s.made === 1 && s.next >= 40 && s.next <= 54, 'and the next one is 40 to 54 of distance away (' + s.next + ')');
    const before = s.rows[0].y; LN.step(s, T);
    ok(near(s.rows[0].y - before, s.v * T, 1e-9), 'every tick the row moves down by the speed of the road times the tick');
    const w = fresh(1, 5); run(w, 2);
    ok(w.rows.length === 1 || w.rows.length === 2, 'two seconds in, the first row is on its way down and the second not made yet');
    ok(w.rows.every(r => r.y >= -LN.BLH - 1e-9) && w.rows.every((r, i) => i === 0 || r.y < w.rows[i - 1].y), 'rows come in order, the oldest the lowest, none above the view');
    const od = fresh(1, 5); od.next = -60; LN.step(od, T);
    ok(od.rows.length === 2 && od.made === 2 && od.rows[0].y > od.rows[1].y && od.next > od.dist, 'rows that are overdue are all made in the same tick, the older one lower down');
  }

  /* ---------- the rows of whole games: the way through, the spacing, the blocks ---------- */
  for (let lv = 0; lv < 3; lv++) {
    const LV = LEVELS[lv], seeds = deep ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4], per = deep ? 700 : 400;
    let bad = 0, full = 0, spaceBad = 0, spaceMin = 1e9, spaceMax = 0, noWay = 0, wayShort = 0, stepBad = 0, moves = { '-1': 0, '0': 0, '1': 0 }, lateBlocks = 0, lateLanes = 0, earlyBlocks = 0, earlyLanes = 0, lanesUsed = {}, p0 = 1, openBad = 0;
    seeds.forEach(seed => {
      const rows = harvest(lv, seed, per);
      p0 = 1;
      rows.forEach((r, i) => {
        if (r.m < 0 || r.m > 14) full++;
        if (r.p < 0 || r.p > 3 || ((r.m >> r.p) & 1)) openBad++;
        const d = r.p - p0;
        if (Math.abs(d) > 1) stepBad++;
        if (p0 === 1 || p0 === 2) moves[d]++;
        lanesUsed[r.p] = 1; p0 = r.p;
        if (i > 0) { const sp = rows[i].next - rows[i - 1].next; spaceMin = Math.min(spaceMin, sp); spaceMax = Math.max(spaceMax, sp); if (sp < 40 || sp > 54) spaceBad++; }
        if (r.dist < 200) { for (let l = 0; l < 4; l++) if (l !== r.p) { earlyLanes++; earlyBlocks += (r.m >> l) & 1; } }
        if (r.dist > LV.far + 100) { for (let l = 0; l < 4; l++) if (l !== r.p) { lateLanes++; lateBlocks += (r.m >> l) & 1; } }
      });
      const rc = reach(rows);
      if (!rc.left.length) noWay++;
      if (Math.min.apply(null, rc.sizes) < 1) wayShort++;
    });
    ok(full === 0 && openBad === 0, 'level ' + lv + ': a row never blocks all four lanes and its way through is always open (' + full + ', ' + openBad + ' wrong)');
    ok(stepBad === 0, 'level ' + lv + ': the way through moves one lane at the most from one row to the next (' + stepBad + ' jumps)');
    ok(noWay === 0 && wayShort === 0, 'level ' + lv + ': worked out from the blocks alone, a car that moves one lane between two rows can always get through (' + noWay + ' roads with no way)');
    ok(spaceBad === 0 && spaceMin === 40 && spaceMax === 54, 'level ' + lv + ': two rows are 40 to 54 apart, and both ends are used (' + spaceMin + ' to ' + spaceMax + ')');
    const tot = moves['-1'] + moves['0'] + moves['1'];
    ok(tot > 600 && moves['-1'] > tot * 0.28 && moves['1'] > tot * 0.28 && moves['0'] > tot * 0.28, 'level ' + lv + ': away from the edges the way through goes left, stays and goes right about equally often (' + moves['-1'] + ', ' + moves['0'] + ', ' + moves['1'] + ')');
    ok(Object.keys(lanesUsed).length === 4, 'level ' + lv + ': the way through uses all four lanes');
    ok(Math.abs(earlyBlocks / earlyLanes - LV.d0) < 0.05, 'level ' + lv + ': at the start about ' + Math.round(LV.d0 * 100) + ' of every 100 other lanes get a block (' + (earlyBlocks / earlyLanes).toFixed(3) + ')');
    ok(Math.abs(lateBlocks / lateLanes - LV.d1) < 0.03, 'level ' + lv + ': further on about ' + Math.round(LV.d1 * 100) + ' of every 100 (' + (lateBlocks / lateLanes).toFixed(3) + ')');
  }
  {
    /* rows are the same whether the car lived or not: they depend on the seed and on the distance only */
    const a = harvest(1, 3, 100), b = harvest(1, 3, 100, 0.1), d = harvest(1, 4, 100);
    ok(a.every((r, i) => r.m === b[i].m && r.p === b[i].p), 'the road of a seed is the same road whatever the size of the steps');
    ok(!a.every((r, i) => r.m === d[i].m && r.p === d[i].p), 'and another seed gives another road');
  }

  /* ---------- the car: moves ---------- */
  {
    const s = blank(1, 1);
    ok(LN.move(s, 1) === true && s.lane === 2 && s.moves === 1, 'a move to the right goes one lane and is counted');
    ok(LN.move(s, 1) === true && s.lane === 3 && LN.move(s, 1) === false && s.lane === 3 && s.moves === 2, 'the right edge stops the car (a move that goes nowhere is not counted)');
    ok(LN.move(s, -1) && LN.move(s, -1) && LN.move(s, -1) && s.lane === 0 && LN.move(s, -1) === false && s.lane === 0 && s.moves === 5, 'the same at the left edge');
    const t = blank(1, 1);
    ok(LN.move(t, 0) === false && LN.move(t, 2) === false && LN.move(t, -2) === false && LN.move(t, NaN) === false && LN.move(t, '1') === false && LN.move(t, null) === false && LN.move(t, undefined) === false && t.lane === 1 && t.moves === 0, 'only -1 and 1 are moves');
    const o = blank(1, 1); o.over = true;
    ok(LN.move(o, 1) === false && o.lane === 1 && o.moves === 0, 'no moves after the end');
    const u = blank(1, 2); LN.move(u, -1); LN.move(u, -1); LN.move(u, 1);
    ok(u.lane === 1 && u.moves === 3, 'moves add up');
  }

  /* ---------- the car: where a block hurts, to the tick ---------- */
  {
    const dy = dy0(1);
    /* a row 96 + a hair from the top of the road overlaps the car (the car's top edge is at 104, the block is 8 high) */
    const hit = (y, m, lane, lv) => { const s = blank(lv === undefined ? 1 : lv, lane); put(s, y - dy0(lv === undefined ? 1 : lv), m); LN.step(s, T); return s.over; };
    ok(hit(96.02, 2, 1) === true && hit(95.98, 2, 1) === false, 'a block that is 8 high reaches the car when its top edge is below 96 (a hair under: hit, a hair over: free)');
    ok(hit(113.98, 2, 1) === true && hit(114.02, 2, 1) === false, 'and is clear of it when its top edge is at 114, the bottom of the car (a hair under: hit)');
    ok(hit(96, 2, 1) === false && hit(114, 2, 1) === false, 'a block that only touches the car does not hurt');
    ok(hit(105, 2, 1, 0) === true && hit(105, 2, 1, 2) === true && hit(96.02, 2, 1, 0) === true && hit(95.98, 2, 1, 2) === false, 'the same at the other levels');
    /* every lane against every mask */
    let wrong = 0, n = 0;
    for (let lane = 0; lane < 4; lane++) for (let m = 0; m < 16; m++) { n++; if (hit(105, m, lane) !== !!((m >> lane) & 1)) wrong++; }
    ok(wrong === 0 && n === 64, 'a car is hit exactly when its own lane has a block, whatever the other lanes have (' + n + ' cases)');
    /* the row of the right height in another place is no danger */
    const s = blank(1, 1); put(s, 105 - dy, 1 << 2); put(s, 60, 1 << 1); put(s, 20, 1 << 1);
    LN.step(s, T);
    ok(!s.over, 'rows that are not level with the car do not hurt');
    const a = blank(1, 1); put(a, 105 - dy, 1 << 1); LN.step(a, T);
    ok(a.over === true && count(a, 'over') === 1 && has(a, 'over') && LN.result(a) === 'over', 'a hit ends the game (told once)');
    /* a move into a block ends the game at the next tick, a move out of the way in time does not */
    const b = blank(1, 1); put(b, 100 - dy, 1 << 2);
    LN.move(b, 1); LN.step(b, T);
    ok(b.over, 'a car that goes into a lane with a block level with it is hit');
    const d = blank(1, 1); put(d, 100 - dy, 1 << 1);
    LN.move(d, 1); LN.step(d, T);
    ok(!d.over, 'and one that goes out of the way is not');
    /* when two rows overlap the car, either can hurt */
    const e = blank(1, 1); put(e, 100 - dy, 1 << 0); put(e, 108 - dy, 1 << 1);
    LN.step(e, T);
    ok(e.over, 'a second row that overlaps the car can hurt too');
    const e2 = blank(1, 1); put(e2, 100 - dy, 1 << 1); put(e2, 108 - dy, 1 << 1);
    LN.step(e2, T);
    ok(e2.over && count(e2, 'over') === 1, 'two blocks that hurt in the same tick end the game once');
    const e3 = blank(1, 1); put(e3, 105 - dy, 1 << 1); put(e3, 130 - dy, 0);
    LN.step(e3, T);
    ok(e3.over && e3.passed === 0 && e3.score === 0 && !has(e3, 'pass'), 'the tick that ends the game scores nothing more');
    const e4 = blank(1, 1); put(e4, 105 - dy, 1 << 2);
    LN.step(e4, T); LN.move(e4, 1); LN.step(e4, T);
    ok(e4.over, 'a row stays on the road until it is far below the car: a car that moves into its lane while the two overlap is hit');
  }

  /* ---------- the points ---------- */
  {
    const dy = dy0(1);
    const pass = (m, lane) => { const s = blank(1, lane); put(s, 114 - dy + 0.01, m); LN.step(s, T); return s; };
    const a = pass(0, 1);
    ok(!a.over && a.passed === 1 && a.score === 1 && a.near === 0 && has(a, 'pass') && !has(a, 'near') && a.rows[0].done === true, 'a row that has gone by is one point, told once, and marked');
    const b = pass(1 << 0, 1);
    ok(b.score === 2 && b.passed === 1 && b.near === 1 && b.ev.join() === 'pass,near', 'a block right beside the car (the lane to its left) is one point more, told after the pass');
    const c1 = pass(1 << 2, 1);
    ok(c1.score === 2 && c1.near === 1, 'the lane to its right counts too');
    const d = pass((1 << 0) | (1 << 2), 1);
    ok(d.score === 2 && d.near === 1, 'blocks on both sides are still only one point more');
    const e = pass(1 << 3, 1);
    ok(e.score === 1 && e.near === 0, 'a block two lanes away is no bonus');
    const f = pass(1 << 1, 0), g = pass(1 << 3, 0), h = pass(1 << 2, 3), i = pass(1 << 0, 3);
    ok(f.score === 2 && g.score === 1 && h.score === 2 && i.score === 1, 'at an edge only the one lane that is there counts (and nothing wraps round to the other side)');
    const j = blank(1, 1); put(j, 114 - dy - 0.01, 0); LN.step(j, T);
    ok(j.passed === 0 && j.score === 0 && !j.rows[0].done, 'a row whose top edge has not reached the bottom of the car has not gone by');
    LN.step(j, T);
    ok(j.passed === 1, 'it has a tick later');
    LN.step(j, T); LN.step(j, T);
    ok(j.passed === 1 && j.score === 1, 'and is not counted twice');
    const k = blank(1, 1); put(k, 114 - dy + 0.01, 0); put(k, 150 - dy, 1 << 0); put(k, 114 - dy + 0.02, 1 << 3);
    LN.step(k, T);
    ok(k.passed === 3 && k.near === 1 && k.score === 3 + 1, 'rows that go by in the same tick are each counted (a block beside the car in one of them, one two lanes away in another)');
    ok(count(k, 'pass') === 3 && count(k, 'near') === 1, 'three told, one bonus told');
    ok(LN.score(a) === 1 && LN.score(b) === 2 && a.score === a.passed + a.near && b.score === b.passed + b.near, 'the score is the rows gone by plus the close passes');
    const z = blank(1, 1); z.rows.push({ id: 0, y: 200, m: 0, p: 1, done: true }); z.rows.push({ id: 1, y: 70, m: 0, p: 1, done: false });
    LN.step(z, T);
    ok(z.rows.length === 1 && z.rows[0].id === 1, 'a row that is far below the road is thrown away');
  }
  {
    /* the lane of the car at the moment the row goes by is the one that counts */
    const dy = dy0(1);
    const s = blank(1, 1); put(s, 108 - dy, 1 << 0);   /* overlapped by the car in lane 1: the car is not in lane 0, so no hit */
    LN.step(s, T);
    ok(!s.over && s.passed === 0, 'a block in a lane next to the car, level with it, hurts nothing and is not yet a pass');
    for (let i = 0; i < 20 && s.passed === 0; i++) LN.step(s, T);
    ok(s.passed === 1 && s.near === 1, 'it counts when the row has gone by');
    const t = blank(1, 1); put(t, 108 - dy, 1 << 0);
    LN.step(t, T); LN.move(t, 1);
    for (let i = 0; i < 20 && t.passed === 0; i++) LN.step(t, T);
    ok(t.passed === 1 && t.near === 0, 'a car that has moved away to lane 2 (two lanes from the block) gets no bonus');
  }

  /* ---------- the speed and the distance ---------- */
  for (let lv = 0; lv < 3; lv++) {
    const LV = LEVELS[lv], s = blank(lv, 1);
    run(s, 1);
    ok(near(s.v, LV.v0 + LV.ramp) && ticks(s) === 60 && near(s.t, 1, 1e-9), 'level ' + lv + ': after a second the speed is ' + (LV.v0 + LV.ramp) + ' (' + s.v + ')');
    ok(near(s.dist, LV.v0 + LV.ramp * (61 / 120), 1e-6), 'level ' + lv + ': and the road has moved ' + (LV.v0 + LV.ramp * 61 / 120).toFixed(3) + ' (' + s.dist.toFixed(3) + ')');
    s.t = 1000; const d = s.dist; LN.step(s, T);
    ok(s.v === LV.vmax && near(s.dist - d, LV.vmax * T, 1e-9), 'level ' + lv + ': the speed stops growing at ' + LV.vmax);
    const q = blank(lv, 1); q.t = (LV.vmax - LV.v0) / LV.ramp - 1 / 60 - 1e-9; LN.step(q, T);
    ok(q.v <= LV.vmax && near(q.v, LV.vmax, 1e-6), 'level ' + lv + ': it gets there smoothly (' + q.v.toFixed(4) + ')');
  }

  /* ---------- the end ---------- */
  {
    const s = fresh(1, 5);
    run(s, 40);
    ok(s.over && count(s, 'over') === 1 && LN.result(s) === 'over', 'a car that never moves is hit by a row sooner or later (told once)');
    ok(ticks(s) > 60 && ticks(s) < 60 * 40, 'and not at once (' + (ticks(s) / 60).toFixed(1) + ' s)');
    const st = state(s), n = s.ev.length;
    LN.step(s, 1); LN.step(s, T); LN.move(s, 1);
    ok(state(s) === st && s.ev.length === n, 'after the end nothing changes');
    for (let lv = 0; lv < 3; lv++) {
      let sum = 0; const N = 20;
      for (let seed = 1; seed <= N; seed++) { const t = fresh(lv, seed); run(t, 60); sum += t.t; if (!t.over) sum += 1000; }
      ok(sum / N < 25, 'level ' + lv + ': a car that stays where it is lasts ' + (sum / N).toFixed(1) + ' seconds on average');
    }
    const w = blank(1, 1); put(w, 70, 1 << 1);
    LN.step(w, 50);
    ok(w.over && ticks(w) > 30 && ticks(w) < 60 && count(w, 'over') === 1, 'a long step is counted as one second at the most, and stops at the end (' + ticks(w) + ' ticks)');
  }

  /* ---------- steps of any size ---------- */
  {
    const s = blank(1, 1);
    LN.step(s, T); ok(ticks(s) === 1, 'a step of one tick is one tick');
    LN.step(s, 1 / 120); ok(ticks(s) === 1, 'half a tick is kept for later');
    LN.step(s, 1 / 120); ok(ticks(s) === 2, 'and two halves make one');
    const a = blank(1, 1); LN.step(a, 0.5); ok(ticks(a) === 30, 'half a second is thirty ticks (' + ticks(a) + ')');
    const b = blank(1, 1); for (let i = 0; i < 100; i++) LN.step(b, 0.005); ok(ticks(b) === 30, 'a hundred steps of 0.005 are thirty ticks (' + ticks(b) + ')');
    const d = blank(1, 1); LN.step(d, 5); ok(ticks(d) === 60, 'a step of five seconds counts as one second');
    if (!mutant) { const e = blank(1, 1); LN.step(e, Infinity); ok(ticks(e) === 60, 'an endless step counts as one second'); }
    const f = blank(1, 1); for (let i = 0; i < 30; i++) LN.step(f, 0.0123); ok(ticks(f) === 22, 'odd steps add up (30 x 0.0123 is 22 ticks, ' + ticks(f) + ')');
    const g = blank(1, 1), g0 = state(g);
    LN.step(g, 0); LN.step(g, -1); LN.step(g, NaN); LN.step(g, '1'); LN.step(g, null); LN.step(g, undefined); LN.step(g, {}); LN.step(g, -Infinity);
    ok(state(g) === g0 && g.t === 0 && g.acc === 0, 'steps that are zero, negative or not numbers do nothing');
    /* a car outside the road is never hit, so the whole nine seconds are played; the left-over part of a step (acc) is not part of the game */
    const road = s => JSON.stringify(JSON.parse(state(s), (k, v) => k === 'acc' ? undefined : v));
    const h1 = fresh(2, 4), h2 = fresh(2, 4);
    h1.lane = -1; h2.lane = -1;
    for (let i = 0; i < 540; i++) LN.step(h1, T);
    for (let i = 0; i < 90; i++) LN.step(h2, 0.1);
    ok(road(h1) === road(h2) && ticks(h1) === 540 && ticks(h2) === 540 && h1.made >= 8, 'the same time in other step sizes gives the same game');
    const k1 = fresh(2, 8), k2 = fresh(2, 8), pl1 = player(0.1), pl2 = player(0.1);
    for (let i = 0; i < 1500; i++) { pl1(k1); LN.step(k1, T); pl2(k2); LN.step(k2, T); }
    ok(state(k1) === state(k2), 'the same seed and the same play give the same game');
  }

  /* ---------- bots at every level ---------- */
  {
    const seeds = deep ? 10 : 4, secs = 150, MIN = [200, 270, 330];
    for (let lv = 0; lv < 3; lv++) {
      [0, 0.1, 0.16].forEach(delay => {
        let dead = 0, min = 1e9, sum = 0, near0 = 0;
        for (let seed = 1; seed <= seeds; seed++) {
          const s = fresh(lv, seed), p = player(delay);
          for (let i = 0; i < 60 * secs && !s.over; i++) { p(s); LN.step(s, T); s.ev.length = 0; }
          if (s.over) dead++; min = Math.min(min, s.score); sum += s.score; near0 += s.near;
        }
        ok(dead === 0, 'level ' + lv + ': a player that follows the way through, ' + delay + ' s after the road is free, is never hit in ' + secs + ' seconds (' + dead + ' of ' + seeds + ' were)');
        if (delay === 0) ok(min >= MIN[lv] && near0 > seeds * 20, 'level ' + lv + ': and scores at least ' + MIN[lv] + ' on every seed, with close passes on the way (lowest ' + min + ', average ' + Math.round(sum / seeds) + ', ' + near0 + ' close passes)');
      });
    }
  }
  {
    /* a player that moves at random is hit sooner than one that looks, and a level is harder than the one before */
    const seeds = deep ? 16 : 8, life = [];
    for (let lv = 0; lv < 3; lv++) {
      let sum = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        const s = fresh(lv, seed); let r = seed * 7919 + 13;
        for (let i = 0; i < 60 * 120 && !s.over; i++) {
          r = (r * 1103515245 + 12345) >>> 0;
          if (!(i % 20)) { const q = (r >>> 16) % 3; if (q === 0) LN.move(s, -1); else if (q === 2) LN.move(s, 1); }
          LN.step(s, T);
        }
        sum += s.t;
      }
      life.push(sum / seeds);
    }
    ok(life.every(x => x > 1.5 && x < 40) && life[2] < life[0], 'a player that moves at random lasts ' + life.map(x => x.toFixed(1)).join(', ') + ' seconds at the three levels, less at the last than at the first');
  }
  return c;
}

const BREAKS = [
  /* the numbers */
  ['the road is wider', 'W: 80,', 'W: 90,'],
  ['the road is shorter', 'H: 128,', 'H: 120,'],
  ['there are five lanes', 'LANES: 4,', 'LANES: 5,'],
  ['a lane is wider', 'LW: 20,', 'LW: 24,'],
  ['a block is wider', 'BLW: 16,', 'BLW: 18,'],
  ['a block is taller', 'BLH: 8,', 'BLH: 10,'],
  ['the car is wider', 'CARW: 12,', 'CARW: 14,'],
  ['the car is taller', 'CARH: 10,', 'CARH: 12,'],
  ['the car is higher up', 'CARY: 104,', 'CARY: 96,'],
  ['rows are closer', 'SPACE: 40,', 'SPACE: 34,'],
  ['rows are less irregular', 'JIT: 14,', 'JIT: 8,'],
  ['less room for a move is allowed', 'FREE: 0.2', 'FREE: 0.1'],
  ['the easy level is faster', 'v0: 30, vmax: 70, ramp: 0.5,', 'v0: 38, vmax: 70, ramp: 0.5,'],
  ['the easy level tops out higher', 'v0: 30, vmax: 70,', 'v0: 30, vmax: 80,'],
  ['the middle level speeds up faster', 'v0: 36, vmax: 84, ramp: 0.7,', 'v0: 36, vmax: 84, ramp: 1.1,'],
  ['the hard level is slower', 'v0: 42, vmax: 98,', 'v0: 42, vmax: 90,'],
  ['the easy level has more blocks at first', 'd0: 0.3, d1: 0.55,', 'd0: 0.4, d1: 0.55,'],
  ['the middle level ends with fewer blocks', 'd0: 0.35, d1: 0.65,', 'd0: 0.35, d1: 0.55,'],
  ['the hard level ends with more blocks', 'd0: 0.4, d1: 0.72,', 'd0: 0.4, d1: 0.85,'],
  ['the blocks come on more slowly', 'd1: 0.55, far: 2400', 'd1: 0.55, far: 3600'],
  /* the making of the rows */
  ['the step is not 1/60', 'var STEP = 1 / 60;', 'var STEP = 1 / 50;'],
  ['level 1 is not the default', 'var lv = level === 0 || level === 2 ? level : 1;', 'var lv = level === 0 || level === 1 ? level : 2;'],
  ['the seed is not used', 'rnd: G.rng(seed),', 'rnd: G.rng(1),'],
  ['the car starts in another lane', 'lane: 1, p: 1,', 'lane: 2, p: 1,'],
  ['the way through starts elsewhere', 'lane: 1, p: 1,', 'lane: 1, p: 3,'],
  ['the road starts at another speed', 'v: LN.LEVELS[lv].v0,', 'v: LN.LEVELS[lv].vmax,'],
  ['the first row waits', 'dist: 0, next: 0,', 'dist: 0, next: 40,'],
  ['the way through never moves', 'p = clamp(s.p + (r0 < 1 / 3 ? -1 : r0 < 2 / 3 ? 0 : 1), 0, LN.LANES - 1);', 'p = s.p;'],
  ['the way through jumps by two', 'p = clamp(s.p + (r0 < 1 / 3 ? -1 : r0 < 2 / 3 ? 0 : 1), 0, LN.LANES - 1);', 'p = clamp(s.p + (r0 < 1 / 3 ? -2 : r0 < 2 / 3 ? 0 : 2), 0, LN.LANES - 1);'],
  ['the way through only goes right', 'p = clamp(s.p + (r0 < 1 / 3 ? -1 : r0 < 2 / 3 ? 0 : 1), 0, LN.LANES - 1);', 'p = clamp(s.p + (r0 < 1 / 2 ? 0 : 1), 0, LN.LANES - 1);'],
  ['the way through may leave the road', 'p = clamp(s.p + (r0 < 1 / 3 ? -1 : r0 < 2 / 3 ? 0 : 1), 0, LN.LANES - 1);', 'p = s.p + (r0 < 1 / 3 ? -1 : r0 < 2 / 3 ? 0 : 1);'],
  ['the way through is blocked too', 'if (i !== p && r[i] < dens) m |= 1 << i;', 'if (r[i] < dens) m |= 1 << i;'],
  ['every lane is blocked', 'if (i !== p && r[i] < dens) m |= 1 << i;', 'if (i !== p) m |= 1 << i;'],
  ['the blocks go to the wrong lanes', 'if (i !== p && r[i] < dens) m |= 1 << i;', 'if (i !== p && r[3 - i] < dens) m |= 1 << i;'],
  ['the blocks have the wrong chance', 'if (i !== p && r[i] < dens)', 'if (i !== p && r[i] < dens / 2)'],
  ['the chance does not grow', 'dens = L.d0 + (L.d1 - L.d0) * Math.min(1, s.dist / L.far);', 'dens = L.d0;'],
  ['the chance grows without end', 'dens = L.d0 + (L.d1 - L.d0) * Math.min(1, s.dist / L.far);', 'dens = L.d0 + (L.d1 - L.d0) * (s.dist / L.far);'],
  ['the chance is the last one at once', 'dens = L.d0 + (L.d1 - L.d0) * Math.min(1, s.dist / L.far);', 'dens = L.d1;'],
  ['a row takes five random numbers', 'r = [s.rnd(), s.rnd(), s.rnd(), s.rnd()], i,', 'r = [s.rnd(), s.rnd(), s.rnd(), 0.9], i,'],
  ['the space is not irregular', 's.next += LN.SPACE + Math.floor(r1 * (LN.JIT + 1));', 's.next += LN.SPACE;'],
  ['the space may be shorter', 's.next += LN.SPACE + Math.floor(r1 * (LN.JIT + 1));', 's.next += LN.SPACE - 6 + Math.floor(r1 * (LN.JIT + 1));'],
  ['the space is longer', 's.next += LN.SPACE + Math.floor(r1 * (LN.JIT + 1));', 's.next += LN.SPACE + Math.floor(r1 * (LN.JIT + 8));'],
  ['a row starts inside the view', 'y: -LN.BLH + over,', 'y: 0 + over,'],
  ['a row does not keep the distance it has gone', 'y: -LN.BLH + over,', 'y: -LN.BLH,'],
  ['the ids do not count', 'id: s.made++,', 'id: 0,'],
  ['rows do not carry their way through', 'm: m, p: p, done: false', 'm: m, p: 0, done: false'],
  ['a new row is made late', 'while (s.dist >= s.next) spawn(s, s.dist - s.next);', 'while (s.dist > s.next + 20) spawn(s, s.dist - s.next);'],
  ['only one row is made in a tick', 'while (s.dist >= s.next) spawn(s, s.dist - s.next);', 'if (s.dist >= s.next) spawn(s, s.dist - s.next);'],
  /* the moves */
  ['a move to the left does not work', 'if (s.over || (d !== -1 && d !== 1)) return false;', 'if (s.over || d !== 1) return false;'],
  ['a move may be two lanes', 'if (s.over || (d !== -1 && d !== 1)) return false;', 'if (s.over) return false;'],
  ['moves go on after the end', 'if (s.over || (d !== -1 && d !== 1)) return false;', 'if ((d !== -1 && d !== 1)) return false;'],
  ['the car may leave the road on the left', 'if (n < 0 || n >= LN.LANES) return false;', 'if (n >= LN.LANES) return false;'],
  ['the car may leave the road on the right', 'if (n < 0 || n >= LN.LANES) return false;', 'if (n < 0) return false;'],
  ['the car wraps round', 'if (n < 0 || n >= LN.LANES) return false;', 'if (n < 0) n = LN.LANES - 1; else if (n >= LN.LANES) n = 0;'],
  ['moves are not counted', 's.lane = n;\n    s.moves++;', 's.lane = n;'],
  ['a move that goes nowhere is counted', 'if (n < 0 || n >= LN.LANES) return false;\n    s.lane = n;', 'if (n < 0 || n >= LN.LANES) { s.moves++; return false; }\n    s.lane = n;'],
  /* the road */
  ['the speed does not grow', 's.v = Math.min(L.vmax, L.v0 + L.ramp * s.t);', 's.v = L.v0;'],
  ['the speed has no top', 's.v = Math.min(L.vmax, L.v0 + L.ramp * s.t);', 's.v = L.v0 + L.ramp * s.t;'],
  ['the speed grows twice as fast', 's.v = Math.min(L.vmax, L.v0 + L.ramp * s.t);', 's.v = Math.min(L.vmax, L.v0 + 2 * L.ramp * s.t);'],
  ['the time is not kept', 's.t += h;', 's.t += 0;'],
  ['the road does not move', 's.dist += dy;', 's.dist += 0;'],
  ['the rows do not move', 'for (i = 0; i < s.rows.length; i++) s.rows[i].y += dy;', 'for (i = 0; i < s.rows.length; i++) s.rows[i].y += dy / 2;'],
  ['old rows are kept', 'while (s.rows.length && s.rows[0].y > LN.H) s.rows.shift();', ''],
  ['rows are thrown away too early', 'while (s.rows.length && s.rows[0].y > LN.H) s.rows.shift();', 'while (s.rows.length && s.rows[0].y > LN.CARY) s.rows.shift();'],
  /* the hit */
  ['a block above the car hurts', 'r.y < bot && r.y + LN.BLH > top &&', 'r.y < bot &&'],
  ['a block below the car hurts', 'r.y < bot && r.y + LN.BLH > top &&', 'r.y + LN.BLH > top &&'],
  ['a block that touches the top hurts', 'r.y + LN.BLH > top &&', 'r.y + LN.BLH >= top &&'],
  ['a block that touches the bottom hurts', 'r.y < bot &&', 'r.y <= bot &&'],
  ['a block has no height', 'r.y + LN.BLH > top &&', 'r.y > top &&'],
  ['the car has no height', 'r.y < bot &&', 'r.y < top &&'],
  ['any block hurts', '((r.m >> s.lane) & 1)) { s.over = true; s.ev.push(\'over\'); return; }', 'r.m) { s.over = true; s.ev.push(\'over\'); return; }'],
  ['the next lane is the one that counts', '((r.m >> s.lane) & 1)) { s.over = true;', '((r.m >> (s.lane + 1)) & 1)) { s.over = true;'],
  ['the end is not kept', "{ s.over = true; s.ev.push('over'); return; }", "{ s.ev.push('over'); return; }"],
  ['the end is not told', "{ s.over = true; s.ev.push('over'); return; }", '{ s.over = true; return; }'],
  ['the end does not stop the tick', "{ s.over = true; s.ev.push('over'); return; }", "{ s.over = true; s.ev.push('over'); }"],
  /* the points */
  ['a row goes by too early', 'if (!r.done && r.y >= bot) {', 'if (!r.done && r.y >= top) {'],
  ['a row goes by too late', 'if (!r.done && r.y >= bot) {', 'if (!r.done && r.y > bot + 6) {'],
  ['a row is counted again and again', 'if (!r.done && r.y >= bot) {\n        r.done = true;', 'if (r.y >= bot) {\n        r.done = false;'],
  ['a row is not marked', 'r.done = true; s.passed++;', 's.passed++;'],
  ['a row is not counted', 's.passed++; s.score++;', 's.score++;'],
  ['a row is worth nothing', 's.passed++; s.score++;', 's.passed++;'],
  ['a row is not told', "s.ev.push('pass');", ''],
  ['a bonus on the left only', '|| (s.lane < LN.LANES - 1 && ((r.m >> (s.lane + 1)) & 1))) {', ') {'],
  ['a bonus on the right only', 'if ((s.lane > 0 && ((r.m >> (s.lane - 1)) & 1)) ||', 'if (('],
  ['the left edge wraps', 'if ((s.lane > 0 && ((r.m >> (s.lane - 1)) & 1))', 'if (((r.m >> ((s.lane + 3) % 4)) & 1)'],
  ['the right edge wraps', '(s.lane < LN.LANES - 1 && ((r.m >> (s.lane + 1)) & 1))', '((r.m >> ((s.lane + 1) % 4)) & 1)'],
  ['a block two lanes away is a bonus', '(s.lane > 0 && ((r.m >> (s.lane - 1)) & 1))', '(s.lane > 1 && ((r.m >> (s.lane - 2)) & 1))'],
  ['the bonus is not counted', 's.near++; s.score++;', 's.score++;'],
  ['the bonus is worth nothing', 's.near++; s.score++;', 's.near++;'],
  ['the bonus is worth two', 's.near++; s.score++;', 's.near++; s.score += 2;'],
  ['the bonus is not told', "s.ev.push('near');", ''],
  ['the bonus comes before the pass', "r.done = true; s.passed++; s.score++; s.ev.push('pass');", "r.done = true; s.passed++; s.score++;"],
  ['the score function is wrong', 'LN.score = function (s) { return s.score; };', 'LN.score = function (s) { return s.passed; };'],
  ['the result is always over', "LN.result = function (s) { return s.over ? 'over' : ''; };", "LN.result = function (s) { return 'over'; };"],
  ['the result is never over', "LN.result = function (s) { return s.over ? 'over' : ''; };", "LN.result = function (s) { return ''; };"],
  /* the steps */
  ['steps go on after the end', 'if (s.over || typeof dt', 'if (typeof dt'],
  ['a step that is not a number counts', "|| typeof dt !== 'number' || !(dt > 0)) return;", '|| !(dt > 0)) return;'],
  ['a negative step counts', "|| typeof dt !== 'number' || !(dt > 0)) return;", "|| typeof dt !== 'number') return;"],
  ['a long step counts in full', 'if (dt > 1) dt = 1;', ''],
  ['a long step is cut short', 'if (dt > 1) dt = 1;', 'if (dt > 0.2) dt = 0.2;'],
  ['the end does not stop the steps', 'while (s.acc >= STEP - 1e-9 && !s.over) {', 'while (s.acc >= STEP - 1e-9) {'],
  ['the remainder is lost', 's.acc += dt;', 's.acc = dt;'],
  ['a step is a tick too early', 'while (s.acc >= STEP - 1e-9', 'while (s.acc >= STEP / 2'],
  ['no tolerance in the tick', 'while (s.acc >= STEP - 1e-9', 'while (s.acc >= STEP + 1e-9']
];

const n = S.run(battery, BREAKS, 130);
S.purity();
S.end();
