/* node tests/games-cross.test.js: the rules of «العبور» (the crossing game) in assets/www/games-cross-core.js.
   1) the real file: the start, the lanes (every layout of every level and of ten crossings in a row: kinds, directions, speeds, gaps between cars and between planks), where the cars and
      planks are at any time, the hops (the four directions, the edges, the pause between two, the points), the road (the hit box), the wadi (riding a plank, the water, being carried
      off the side), the time, a crossing (bonus, new layout, faster), the end, and whole games played by a bot that looks ahead
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-cross-core.js', 'cross');

function battery(L, deep) {
  const c = S.counter(), ok = c.ok, near = c.near, G = L.G, CR = G.cross, T = 1 / 60;
  const fresh = (lv, seed) => CR.create(seed === undefined ? 5 : seed, lv || 0);
  const run = (s, secs) => { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) CR.step(s, T); };
  const place = (s, r, x) => { s.p.r = r; s.p.x = x; s.p.cd = 0; s.best = Math.min(s.best, r); return s; };
  const safeRow = () => ({ k: 'safe', dir: 0, v: 0, len: 0, n: 0, a: [] });
  const setLane = (s, r, k, dir, v, len, a) => { s.lanes[r] = { k, dir, v, len, n: a.length, a }; };
  const count = (s, e) => s.ev.filter(x => x === e).length;
  const gaps = Ln => { const a = Ln.a.map(x => ((x % 15) + 15) % 15).sort((p, q) => p - q); return a.map((x, i) => (i + 1 < a.length ? a[i + 1] : a[0] + 15) - x - Ln.len); };

  /* ---------- the start ---------- */
  {
    const s = fresh(1);
    ok(s.lives === 3 && s.score === 0 && s.crossings === 0 && !s.over && s.t === 0 && s.ev.length === 0 && s.last === null, 'a new game: three lives, no points, no crossing, not over');
    ok(s.p.x === 4 && s.p.r === 11 && s.p.cd === 0 && s.best === 11, 'the traveller is in the middle of the bottom row and can hop at once');
    ok(s.timer === 45 && fresh(0).timer === 60 && fresh(2).timer === 35, 'the time for a crossing: 60, 45 and 35 seconds at the three levels');
    ok(s.lanes.length === 12, 'twelve rows');
    ok(s.lanes.map((l, r) => (r === 0 || r === 5 || r === 11) === (l.k === 'safe') && (r >= 1 && r <= 4) === (l.k === 'water') && (r >= 6 && r <= 10) === (l.k === 'road')).every(Boolean), 'the goal, the middle and the start are safe ground, rows 1-4 are the wadi and rows 6-10 the road');
    ok([5, -1, 1.5, '1', null, undefined, NaN].every(l => CR.create(3, l).level === 0), 'any other level is 0');
    ok(!!CR.create(undefined, 0) && !!CR.create(NaN, 1) && !!CR.create(-5, 2) && !!CR.create(2 ** 40, 0), 'a missing, broken, negative or huge seed still gives a game');
    const lv = CR.LEVELS;
    ok(lv.length === 3 && lv[0].spd < lv[1].spd && lv[1].spd < lv[2].spd && lv[0].dens < lv[1].dens && lv[1].dens < lv[2].dens && lv[0].time > lv[1].time && lv[1].time > lv[2].time, 'the three levels: faster, more crowded and with less time one after the other');
    ok(JSON.stringify(fresh(1, 9).lanes) === JSON.stringify(fresh(1, 9).lanes) && JSON.stringify(fresh(1, 9).lanes) !== JSON.stringify(fresh(1, 10).lanes), 'the same seed gives the same lanes, another seed other ones');
  }

  /* ---------- the lanes, level by level, crossing after crossing ---------- */
  {
    const bad = [], seen = { plank: {}, road: {} };
    let dirs = 0, speeds = 0; const side = {};
    for (let lv = 0; lv < 3; lv++) for (let sd = 1; sd <= 12; sd++) {
      const s = CR.create(sd, lv);
      for (let k = 0; k <= 12; k++) {
        const sp = CR.LEVELS[lv].spd * (1 + 0.07 * Math.min(k, 10));
        s.lanes.forEach((l, r) => {
          const tag = 'level ' + lv + ' seed ' + sd + ' crossing ' + k + ' row ' + r;
          if (l.k === 'safe') { if (l.n !== 0 || l.a.length !== 0 || l.v !== 0) bad.push(tag + ': safe ground has things on it'); return; }
          const g = gaps(l);
          if (l.a.length !== l.n || l.a.some(x => !(x >= 0 && x < 15))) bad.push(tag + ': the places');
          if (l.k === 'road') {
            seen.road[l.len + ':' + l.n] = 1;
            if (!(l.len === 2 || l.len === 3) || l.n < 1 || l.n > Math.floor(15 / (l.len + 1.8))) bad.push(tag + ': the road lane is ' + l.n + ' x ' + l.len);
            if (Math.min.apply(null, g) < 1.8 - 1e-9) bad.push(tag + ': two cars closer than 1.8 cells');
            if (!(l.v >= 2 * sp - 1e-9 && l.v <= 4.2 * sp + 1e-9)) bad.push(tag + ': road speed ' + l.v + ' for ' + sp);
          } else {
            seen.plank[l.n + ':' + l.len] = 1;
            if (!CR.PLANKS.some(p => p[0] === l.n && p[1] === l.len)) bad.push(tag + ': planks ' + l.n + ' x ' + l.len);
            if (Math.min.apply(null, g) < 1 - 1e-9 || Math.max.apply(null, g) > 5 + 1e-9) bad.push(tag + ': the gap between planks ' + g.join());
            if (!(l.v >= 1.1 * sp - 1e-9 && l.v <= 2.5 * sp + 1e-9)) bad.push(tag + ': plank speed ' + l.v + ' for ' + sp);
            if (lv === 0 && l.n === 2) bad.push(tag + ': the easy level has long gaps');
            if (lv === 2 && l.n === 3 && l.len === 4) bad.push(tag + ': the hard level has the best planks');
          }
          if (Math.abs(l.dir) !== 1) bad.push(tag + ': direction');
          dirs++; speeds += l.v;
        });
        side[s.lanes[10].dir] = (side[s.lanes[10].dir] || 0) + 1;
        const nonSafe = s.lanes.map((l, r) => r).filter(r => s.lanes[r].k !== 'safe');
        for (let i = 1; i < nonSafe.length; i++) if (nonSafe[i] === nonSafe[i - 1] + 1 && s.lanes[nonSafe[i]].dir === s.lanes[nonSafe[i - 1]].dir) bad.push('level ' + lv + ' seed ' + sd + ' crossing ' + k + ': two neighbouring lanes go the same way (rows ' + nonSafe[i - 1] + ', ' + nonSafe[i] + ')');
        place(s, 1, 4); s.best = 1; CR.hop(s, 0, -1);
      }
    }
    ok(bad.length === 0, 'in 468 layouts (3 levels, 12 seeds, 13 crossings): cars, planks, gaps, speeds and directions are all as they should be' + (bad.length ? ' (' + bad.slice(0, 3).join('; ') + ')' : ''));
    ok(Object.keys(seen.road).length === 4 && Object.keys(seen.plank).length === 3, 'the layouts have cars (2 cells) and trucks (3 cells), two or three of them in a lane, and all three kinds of planks (' + Object.keys(seen.road).length + ' road kinds, ' + Object.keys(seen.plank).length + ' plank kinds)');
    ok(dirs > 3000, 'lanes were counted (' + dirs + ')');
    ok(side[1] > 100 && side[-1] > 100, 'the first lane goes to the right in about half of the layouts and to the left in the other half (' + side[1] + ' and ' + side[-1] + ' of 468)');
  }
  {
    /* the level shows in the lanes (averages over many seeds) */
    const avg = lv => { let cars = 0, v = 0, n = 0; for (let sd = 1; sd <= 60; sd++) CR.create(sd, lv).lanes.forEach(l => { if (l.k === 'road') { cars += l.n; v += l.v; n++; } }); return [cars / n, v / n]; };
    const a = avg(0), b = avg(1), d = avg(2);
    ok(a[0] < b[0] && b[0] < d[0], 'the road is more crowded at the harder levels (' + a[0].toFixed(2) + ', ' + b[0].toFixed(2) + ', ' + d[0].toFixed(2) + ' cars a lane)');
    ok(near(a[1] / 3.1, 0.8, 0.12) && near(b[1] / 3.1, 1, 0.12) && near(d[1] / 3.1, 1.25, 0.12), 'and faster (on average 3.1 cells a second times 0.8, 1 and 1.25)');
    const w = lv => { let two = 0, n = 0; for (let sd = 1; sd <= 80; sd++) CR.create(sd, lv).lanes.forEach(l => { if (l.k === 'water') { n++; if (l.n === 2) two++; } }); return two / n; };
    ok(w(0) === 0 && w(1) > 0.1 && w(1) < 0.35 && w(2) > 0.55, 'the wadi has more long gaps at the harder levels (' + w(0).toFixed(2) + ', ' + w(1).toFixed(2) + ', ' + w(2).toFixed(2) + ')');
    const s = CR.create(4, 1); const v0 = s.lanes.filter(l => l.k !== 'safe').map(l => l.v).reduce((x, y) => x + y, 0) / 9;
    let after = 0; const k10 = CR.create(4, 1); k10.crossings = 10; for (let sd = 1; sd <= 40; sd++) { const q = CR.create(sd, 1); q.crossings = 10; place(q, 1, 4); q.best = 1; CR.hop(q, 0, -1); q.lanes.forEach(l => { if (l.k === 'road') after += l.v / 3.1 / 1.7 / 5 / 40; }); }
    ok(after > 0.85 && after < 1.2, 'ten crossings in, the lanes are 70 per cent faster (' + after.toFixed(2) + ' of the expected speed)');
    ok(v0 > 1, 'the lanes of a medium game move');
  }

  /* ---------- where the cars and planks are ---------- */
  {
    const s = fresh(1);
    ok(CR.items(s, 0).length === 0 && CR.items(s, 5).length === 0 && CR.items(s, 11).length === 0, 'safe rows have no cars or planks');
    setLane(s, 8, 'road', 1, 2, 2, [5, 10]);
    let it = CR.items(s, 8, 0);
    ok(it.length === 2 && it[0].x === 2 && it[0].len === 2 && it[1].x === 7, 'at the start a car is at its place minus 3 (the lane begins 3 cells left of the field)');
    it = CR.items(s, 8, 1);
    ok(near(it[0].x, 4) && near(it[1].x, 9), 'a lane that goes right moves its cars 2 cells a second to the right');
    setLane(s, 8, 'road', -1, 2, 2, [5, 10]);
    it = CR.items(s, 8, 1);
    ok(near(it[0].x, 0) && near(it[1].x, 5), 'and one that goes left to the left');
    it = CR.items(s, 8, 1.5);
    ok(near(it[0].x, -1) && near(it[1].x, 4), 'also by half seconds');
    it = CR.items(s, 8, 2.6);
    ok(near(it[0].x, 11.8) && near(it[1].x, 1.8), 'a car that leaves on the left (past -3) comes back in on the right: after 2.6 seconds the first one is at 11.8 and the second one at 1.8');
    setLane(s, 8, 'road', 1, 2, 2, [5]);
    ok(near(CR.items(s, 8, 5)[0].x, -3), 'after 5 seconds at 2 cells a second a car has gone the 15 cells round and is where it started');
    ok(near(CR.items(s, 8, 5.4)[0].x, -2.2), 'one that leaves on the right comes back in on the left: after 5.4 seconds it is at -2.2');
    ok(near(CR.items(s, 8, 3.4)[0].x, 8.8), 'and in between it is where it should be (8.8 after 3.4 seconds)');
    ok(near(CR.items(s, 8, 7.5)[0].x, CR.items(s, 8, 0)[0].x), 'a lane goes round in 15 cells: after 7.5 seconds at 2 cells a second everything is back');
    s.t = 1; ok(near(CR.items(s, 8)[0].x, 4), 'without a time it is the time of the game');
    ok(CR.items(s, 99).length === 0 && CR.items(s, -1).length === 0, 'a row that does not exist has nothing');
    /* a long plank that leaves on the right is already coming in on the left */
    setLane(s, 3, 'water', 1, 2, 4, [14]);
    ok(CR.items(s, 3, 0).length === 1 && near(CR.items(s, 3, 0)[0].x, 11), 'a plank of 4 cells at 11 (ending at 15) is just one plank');
    it = CR.items(s, 3, 0.25);
    ok(it.length === 2 && near(it[0].x, 11.5) && near(it[1].x, -3.5) && it[1].len === 4, 'at 11.5 its end is already on the left side of the lane (15 cells back: at -3.5), so it is seen twice');
    ok(CR.items(s, 3, 0.45).some(q => q.x < 0 && q.x + q.len > 0.9), 'and there it covers the first cell of the field');
    const w2 = fresh(1); w2.lanes.forEach(l => { l.v = 0; }); setLane(w2, 3, 'water', 1, 2, 4, [14]); place(w2, 3, 0); w2.t = 0.43;
    CR.step(w2, 0.02);
    ok(w2.lives === 3, 'a traveller in the first cell stands on the plank that is coming in there and is not lost to the water');
    setLane(s, 3, 'water', 1, 2, 3, [14]);
    ok(CR.items(s, 3, 0.25).length === 1, 'planks of 3 cells and cars never need it');
  }

  /* ---------- the hops ---------- */
  {
    const s = fresh(1);
    ok(CR.hop(s, 0, -1) === true && s.p.r === 10 && s.p.x === 4 && s.p.cd === 0.12 && s.score === 10 && s.best === 10 && count(s, 'hop') === 1 && count(s, 'ahead') === 1, 'a hop up: one row up, 10 points, the next hop only after 0.12 seconds');
    ok(CR.hop(s, 0, -1) === false && s.p.r === 10 && s.score === 10, 'and not before');
    run(s, 0.1);
    ok(CR.hop(s, 0, -1) === false, 'not after 0.1 seconds either');
    run(s, 0.03);
    const free = () => { const q = fresh(1); q.lanes.forEach(l => { l.v = 0; }); place(q, 5, 4); return q; };
    const q = free();
    ok(CR.hop(q, 1, 0) && q.p.x === 5 && q.p.r === 5 && q.score === 0 && count(q, 'ahead') === 0, 'sideways: one cell to the right, no points');
    q.p.cd = 0; ok(CR.hop(q, -1, 0) && q.p.x === 4, 'and back to the left');
    place(q, 5, 0); ok(CR.hop(q, -1, 0) === false && q.p.x === 0, 'not out of the field on the left');
    place(q, 5, 8); ok(CR.hop(q, 1, 0) === false && q.p.x === 8, 'nor on the right');
    place(q, 11, 4); ok(CR.hop(q, 0, 1) === false && q.p.r === 11, 'and not below the start');
    place(q, 0, 4); ok(CR.hop(q, 0, -1) === false && q.p.r === 0, 'and not above the top row');
    place(q, 10, 4); ok(CR.hop(q, 0, 1) === true && q.p.r === 11, 'back down one row is fine');
    q.p.cd = 0;
    const before = JSON.stringify([q.p, q.score, q.ev]);
    [[1, 1], [0, 0], [2, 0], [0, -2], [-1, -1], [NaN, 0], [0, NaN], ['1', 0], [0, '-1'], [null, null], [undefined, undefined], [0.5, 0]].forEach(a => { q.p.cd = 0; CR.hop(q, a[0], a[1]); });
    q.p.cd = 0;
    ok(JSON.stringify([q.p, q.score, q.ev]) === before, 'a diagonal, a long, a half, a zero or a broken hop does nothing');
    const r = free(); r.best = 11; place(r, 11, 4);
    CR.hop(r, 0, -1); r.p.cd = 0; CR.hop(r, 0, -1); r.p.cd = 0; CR.hop(r, 0, -1);
    ok(r.score === 30 && r.best === 8, 'three rows up: 30 points');
    r.p.cd = 0; CR.hop(r, 0, 1); r.p.cd = 0; CR.hop(r, 0, -1);
    ok(r.score === 30 && r.best === 8, 'one back and up again: no points for the same row twice');
    r.p.cd = 0; CR.hop(r, 0, -1);
    ok(r.score === 40 && r.best === 7, 'and 10 more for a row that is new');
    const wtr = free(); place(wtr, 3, 3.4);
    ok(CR.hop(wtr, 1, 0) && near(wtr.p.x, 4.4), 'on a plank a sideways hop keeps the place on the plank (3.4 becomes 4.4)');
    wtr.p.cd = 0; ok(CR.hop(wtr, 0, -1) && near(wtr.p.x, 4.4) && wtr.p.r === 2, 'and a hop to the next wadi lane keeps it too');
    place(wtr, 4, 3.4); ok(CR.hop(wtr, 0, 1) && wtr.p.x === 3 && wtr.p.r === 5, 'a hop from a plank to land puts the traveller in the middle of the nearest cell (3.4 becomes 3)');
    place(wtr, 4, 3.6); CR.hop(wtr, 0, 1); ok(wtr.p.x === 4, 'and 3.6 becomes 4');
    place(wtr, 4, -0.4); CR.hop(wtr, 0, 1); ok(wtr.p.x === 0, 'a plank that has carried it a little off the left side: 0');
    place(wtr, 4, 8.4); CR.hop(wtr, 0, 1); ok(wtr.p.x === 8, 'and on the right: 8');
    place(wtr, 5, 3); CR.hop(wtr, 0, -1); ok(wtr.p.x === 3 && wtr.p.r === 4, 'from land to the wadi the place stays');
    place(wtr, 3, -0.3); ok(CR.hop(wtr, -1, 0) === false, 'a plank that has carried it to the edge: it cannot hop further out');
    place(wtr, 3, -0.3); ok(CR.hop(wtr, 1, 0) === true && near(wtr.p.x, 0.7), 'but it can hop back in');
    place(wtr, 3, 8.3); ok(CR.hop(wtr, 1, 0) === false, 'the same on the right');
    const o = free(); o.over = true; ok(CR.hop(o, 0, -1) === false, 'nothing can hop after the end');
  }

  /* ---------- the road ---------- */
  {
    const mk = () => { const s = fresh(1); s.lanes.forEach(l => { l.v = 0; }); setLane(s, 8, 'road', 1, 0, 2, [5]); return s; };
    const hitAt = x => { const s = mk(); place(s, 8, x); CR.step(s, T); return s.lives === 2; };
    ok(hitAt(3) && hitAt(2) && hitAt(1.15) && hitAt(3.85), 'standing on a car or reaching into it: a life is lost');
    ok(!hitAt(1.1) && !hitAt(3.9) && !hitAt(0) && !hitAt(6) && !hitAt(8), 'but not beside it (the traveller fills 0.12 to 0.88 of its cell)');
    const s = mk(); place(s, 8, 3);
    CR.step(s, T);
    ok(s.lives === 2 && s.p.r === 11 && s.p.x === 4 && s.p.cd === 0.4 && s.best === 11 && s.timer === 45 && count(s, 'die') === 1 && s.last.why === 'crash' && s.last.r === 8 && s.last.x === 3 && !s.over, 'a crash: a life less, back at the start (with 0.4 seconds before the first hop), the time and the best row start again');
    const t = mk(); place(t, 8, 6); setLane(t, 8, 'road', 1, 3, 2, [1]);
    run(t, 1.9);
    ok(t.lives === 3, 'a car that is still on its way does nothing (it starts at -2 and moves 3 cells a second: its front reaches the traveller after 2.04 seconds)');
    run(t, 0.2);
    ok(t.lives === 2 && t.last.why === 'crash', 'and when it arrives it runs the waiting traveller over');
    const u = mk(); setLane(u, 8, 'road', -1, 3, 2, [10]); place(u, 8, 3);
    run(u, 0.9);
    ok(u.lives === 3, 'a car from the right is not there yet after 0.9 seconds (it starts at 7 and moves 3 cells a second to the left)');
    run(u, 0.3);
    ok(u.lives === 2, 'and it arrives after 1.04 seconds');
    const v = mk(); [0, 5, 11].forEach(r => { place(v, r, 4); run(v, 2); });
    ok(v.lives === 3, 'safe rows are safe');
    const w = mk(); place(w, 7, 3); run(w, 2);
    ok(w.lives === 3, 'another lane without a car is safe');
  }

  /* ---------- the wadi ---------- */
  {
    const mk = () => { const s = fresh(1); s.lanes.forEach(l => { l.v = 0; }); setLane(s, 3, 'water', 1, 2, 4, [4]); return s; };
    const s = mk(); place(s, 3, 2);
    run(s, 0.5);
    ok(s.lives === 3 && near(s.p.x, 3, 0.04), 'on a plank (here from 1 to 5) the traveller is carried along at the speed of the lane: 2 cells in a second');
    const q = mk(); setLane(q, 3, 'water', -1, 2, 4, [4]); place(q, 3, 2); run(q, 0.5);
    ok(near(q.p.x, 1, 0.04), 'and to the left in a lane that goes left');
    const d = mk(); place(d, 3, 5.6);
    CR.step(d, T);
    ok(d.lives === 2 && d.last.why === 'water' && d.p.r === 11, 'the traveller whose middle is past the end of the plank falls in the water');
    const e = mk(); place(e, 3, 0.6); CR.step(e, T);
    ok(e.lives === 3, 'the middle just on the plank is still safe (the plank starts at 1, the middle is at 1.1)');
    const g = mk(); place(g, 3, 0.3); CR.step(g, T);
    ok(g.lives === 2, 'and one just before the start of the plank falls in (the middle at 0.8)');
    const h = mk(); place(h, 3, 8); setLane(h, 3, 'water', 1, 2, 4, [9]); CR.step(h, T);
    ok(h.lives === 3, 'a plank at the right edge of the field');
    run(h, 0.3);
    ok(h.lives === 2 && h.last.why === 'edge' && h.last.x > 8.4, 'carried past the right side of the field: a life is lost (when the traveller has gone 0.45 of a cell past the side)');
    const i = mk(); setLane(i, 3, 'water', -1, 2, 4, [3]); place(i, 3, 1.5);
    run(i, 0.9);
    ok(i.lives === 3 && i.p.x < 0, 'carried to the left it is still alive a little past the side (at -0.3)');
    run(i, 0.2);
    ok(i.lives === 2 && i.last.why === 'edge' && i.last.x < -0.4, 'and lost a little later');
    const j = mk(); place(j, 3, 2); CR.hop(j, 0, -1);
    ok(j.p.r === 2, 'a hop from a plank into the next lane');
    const k = mk(); place(k, 2, 2); setLane(k, 2, 'water', 1, 0, 4, [3]);
    CR.step(k, T);
    ok(k.lives === 3 && k.p.r === 2, 'a plank in the next lane catches it');
    const m = mk(); place(m, 3, 2); run(m, 0.3);
    ok(near(m.p.x, 2.6, 0.04) && m.lives === 3, 'a traveller on a plank for 0.3 seconds has been carried 0.6 of a cell');
  }

  /* ---------- the time ---------- */
  {
    const s = fresh(1);
    run(s, 10);
    ok(near(s.timer, 35, 0.02) && s.lives === 3, 'the time runs down a second a second');
    run(s, 34.8);
    ok(s.lives === 3, 'a few tenths before the end nothing happens');
    run(s, 0.4);
    ok(s.lives === 2 && s.last.why === 'time' && s.timer > 44.6 && s.timer <= 45 && s.p.r === 11 && s.p.cd > 0.1 && s.p.cd <= 0.4 && count(s, 'die') === 1, 'at 45 seconds a life is lost and the time starts again (with the pause before the first hop)');
    const t = fresh(0); run(t, 59); ok(t.lives === 3, 'the easy level has 60 seconds'); run(t, 1.1); ok(t.lives === 2, 'and loses a life after that');
    const u = fresh(2); run(u, 34); ok(u.lives === 3, 'the hard level has 35 seconds'); run(u, 1.1); ok(u.lives === 2, 'and loses a life after that');
    const p = fresh(1);
    for (let i = 0; i < 20; i++) run(p, 20);
    ok(p.over && p.lives === 0 && p.t > 130 && p.t < 140, 'a traveller that never moves loses all three lives from the time alone, after 135 seconds');
  }

  /* ---------- a crossing ---------- */
  {
    const s = fresh(1, 7); s.lanes.forEach(l => { l.v = 0; });
    s.lanes[1] = safeRow();
    const lanes0 = JSON.stringify(s.lanes);
    place(s, 1, 4); run(s, 0.5);
    const timer = s.timer;
    ok(CR.hop(s, 0, -1) === true, 'the last hop to the top row');
    ok(s.crossings === 1 && s.score === 10 + 100 + Math.floor(timer) && count(s, 'cross') === 1 && s.last.why === 'cross' && s.last.r === 0, 'a crossing: 10 for the row, 100 for the crossing and a point for each whole second left (' + s.score + ')');
    ok(s.p.r === 11 && s.p.x === 4 && s.p.cd === 0.4 && s.best === 11 && s.timer === 45 && s.lives === 3 && !s.over, 'and the traveller is at the start again with the whole time and all its lives');
    ok(JSON.stringify(s.lanes) !== lanes0 && s.lanes.length === 12 && s.lanes[5].k === 'safe' && s.lanes[0].k === 'safe' && s.lanes[11].k === 'safe', 'with a new layout');
    place(s, 1, 4); s.best = 2; s.lanes[1] = safeRow(); s.timer = 20.9;
    const sc = s.score; CR.hop(s, 0, -1);
    ok(s.score - sc === 10 + 100 + 20 && s.crossings === 2, 'the seconds are counted whole: 20.9 gives 20');
    place(s, 1, 4); s.best = 1; s.lanes[1] = safeRow(); s.timer = -3;
    const sc2 = s.score; CR.hop(s, 0, -1);
    ok(s.score - sc2 === 10 + 100 && s.crossings === 3, 'and never less than none');
    const lost = fresh(1, 7); lost.lanes.forEach(l => { l.v = 0; }); lost.lanes[1] = safeRow(); lost.lives = 2; place(lost, 1, 4); CR.hop(lost, 0, -1);
    ok(lost.lives === 2, 'a crossing does not give a life back');
  }

  /* ---------- the end ---------- */
  {
    const s = fresh(1); s.lanes.forEach(l => { l.v = 0; }); setLane(s, 8, 'road', 1, 0, 2, [5]);
    for (let k = 1; k <= 3; k++) { place(s, 8, 3); CR.step(s, T); ok(s.lives === 3 - k && s.over === (k === 3), 'crash number ' + k + (k === 3 ? ': the end' : ': not the end')); }
    ok(count(s, 'over') === 1 && count(s, 'die') === 3 && s.last.why === 'crash', 'the end is announced once');
    ok(s.p.r === 8 && s.p.x === 3, 'and the traveller stays where it was lost');
    const before = JSON.stringify(s);
    CR.step(s, 1); CR.hop(s, 0, -1); CR.step(s, T);
    ok(JSON.stringify(s) === before, 'after the end nothing changes');
  }

  /* ---------- the steps ---------- */
  {
    const a = fresh(1, 3), b = fresh(1, 3);
    a.lanes.forEach(l => { l.v = l.v; });
    CR.step(a, 0.9); for (let i = 0; i < 54; i++) CR.step(b, 1 / 60);
    ok(near(a.t, b.t, 1e-9) && near(a.timer, b.timer, 1e-9) && JSON.stringify(a.p) === JSON.stringify(b.p) && a.lives === b.lives, 'a long step gives the same as many short ones');
    const c0 = fresh(1), snap = JSON.stringify(c0);
    [0, -1, NaN, Infinity, -Infinity, '1', null, undefined].forEach(d => CR.step(c0, d));
    ok(JSON.stringify(c0) === snap, 'a step of 0, a negative one, a broken one, an endless one or a missing one changes nothing');
    const e = fresh(1); CR.step(e, 1e6);
    ok(near(e.t, 1, 1e-9), 'a huge step counts as one second');
    const tun = fresh(1); tun.lanes.forEach(l => { l.v = 0; }); setLane(tun, 8, 'road', 1, 8, 2, [0]); place(tun, 8, 4);
    CR.step(tun, 1);
    ok(tun.lives === 2, 'a fast car (8 cells a second) that drives through the traveller during one long step of a second still hits it');
    ok(CR.score(tun) === tun.score && CR.score({ score: 9 }) === 9, 'the score is the points');
  }

  /* ---------- whole games ---------- */
  const survive = (s, r, x, dur) => {
    const Ln = s.lanes[r];
    if (Ln.k === 'safe') return true;
    for (let d = 0; d <= dur + 1e-9; d += 0.05) {
      const t = s.t + d;
      if (Ln.k === 'road') { const lo = x + CR.HIT[0], hi = x + CR.HIT[1]; for (const it of CR.items(s, r, t)) if (lo < it.x + it.len && hi > it.x) return false; }
      else { const px = x + Ln.dir * Ln.v * d; if (px < CR.EDGE[0] || px > CR.EDGE[1]) return false; const cx = px + 0.5; if (!CR.items(s, r, t).some(it => cx >= it.x && cx <= it.x + it.len)) return false; }
    }
    return true;
  };
  const bot = s => {
    const p = s.p; if (p.cd > 0 || s.over) return;
    const up = s.lanes[p.r - 1], ux = up.k === 'water' ? p.x : Math.max(0, Math.min(8, Math.round(p.x)));
    if (survive(s, p.r - 1, ux, 0.2)) { CR.hop(s, 0, -1); return; }
    if (survive(s, p.r, p.x, 0.15)) return;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1]]) {
      const nr = p.r + dr, nx = p.x + dc; if (nr > 11 || nx < 0 || nx > 8) continue;
      if (survive(s, nr, s.lanes[nr].k === 'water' ? nx : Math.round(nx), 0.2)) { CR.hop(s, dc, dr); return; }
    }
    CR.hop(s, 0, -1);
  };
  const fine = s => {
    const p = s.p, Ln = s.lanes[p.r];
    if (!(p.r >= 0 && p.r <= 11)) return 'the row';
    if (s.over) return s.lives === 0 ? '' : 'the lives';
    if (Ln.k === 'water' ? !(p.x >= CR.EDGE[0] - 1e-9 && p.x <= CR.EDGE[1] + 1e-9) : !(p.x >= 0 && p.x <= 8 && p.x === Math.round(p.x))) return 'the place ' + p.x + ' in row ' + p.r;
    if (!(s.lives >= 0 && s.lives <= 3) || s.over !== (s.lives === 0)) return 'the lives';
    if (!(s.timer <= CR.LEVELS[s.level].time + 1e-9) || !isFinite(s.timer)) return 'the time';
    return '';
  };
  const play = (seed, lv, secs) => {
    const s = CR.create(seed, lv); let problem = '', last = 0, back = false;
    for (let i = 0; i < secs * 60 && !s.over; i++) {
      bot(s); CR.step(s, T);
      const q = fine(s); if (q && !problem) problem = q;
      if (s.score < last) back = true; last = s.score;
    }
    return { s, problem, back };
  };
  {
    const r = play(2, 0, 40);
    ok(r.problem === '' && !r.back && r.s.crossings >= 1, 'a bot plays 40 seconds at the easy level and the traveller is always in a legal place' + (r.problem ? ' (' + r.problem + ')' : ''));
  }
  if (deep) {
    const tot = [0, 0, 0]; let sane = true, mono = true;
    for (let lv = 0; lv < 3; lv++) for (let sd = 1; sd <= 6; sd++) {
      const r = play(sd, lv, 240);
      if (r.problem) { sane = false; console.log('  problem: ' + r.problem); }
      if (r.back) mono = false;
      tot[lv] += r.s.crossings;
    }
    ok(sane && mono, 'in eighteen whole games: the traveller is always in a legal place and the score never goes down');
    ok(tot[0] >= 30 && tot[1] >= 8 && tot[2] >= 3, 'a bot that looks ahead crosses ' + tot.join(', ') + ' times in six games at the three levels (so every level can be won)');
    ok(tot[0] > tot[1] && tot[1] > tot[2], 'and fewer times at each harder level');
  }
  return c;
}

const BREAKS = [
  ['items do not move', 'x = mod(L.a[i] + L.dir * L.v * t, CR.P) - CR.M;', 'x = mod(L.a[i], CR.P) - CR.M;'],
  ['items move the wrong way', 'x = mod(L.a[i] + L.dir * L.v * t, CR.P) - CR.M;', 'x = mod(L.a[i] - L.dir * L.v * t, CR.P) - CR.M;'],
  ['items do not wrap', 'x = mod(L.a[i] + L.dir * L.v * t, CR.P) - CR.M;', 'x = L.a[i] + L.dir * L.v * t - CR.M;'],
  ['items use the wrong time', 'if (t === undefined) t = s.t;', 'if (t === undefined) t = 0;'],
  ['a long plank has no end on the left', 'if (x + L.len - CR.P > 0) out.push({ x: x - CR.P, len: L.len });', ''],
  ['the end of a plank is put on the wrong side', 'out.push({ x: x - CR.P, len: L.len });', 'out.push({ x: x + CR.P, len: L.len });'],
  ['the end of a plank comes too early', 'if (x + L.len - CR.P > 0)', 'if (x + L.len - CR.P > -2)'],
  ['safe ground gets a car', "return { k: 'safe', dir: 0, v: 0, len: 0, n: 0, a: [] };", "return { k: 'safe', dir: 0, v: 0, len: 2, n: 1, a: [3] };"],
  ['a car is as long as a truck', 'len = rnd() < 0.35 ? 3 : 2;', 'len = 2;'],
  ['the road is too crowded', 'Math.floor(CR.P / (len + CR.GAP_ROAD)) - (rnd() < L.dens ? 0 : 1)', 'Math.floor(CR.P / (len + 0.5)) - (rnd() < L.dens ? 0 : 1)'],
  ['the level does not change the crowd', '(rnd() < L.dens ? 0 : 1)', '(rnd() < 0.5 ? 0 : 1)'],
  ['road speed is wrong', 'v: (2 + rnd() * 2.2) * sp', 'v: (3 + rnd() * 2.2) * sp'],
  ['plank speed is wrong', 'v: (1.1 + rnd() * 1.4) * sp', 'v: (1.1 + rnd() * 3) * sp'],
  ['the level does not change the speed', 'sp = L.spd * (1 + CR.GROWTH', 'sp = 1 * (1 + CR.GROWTH'],
  ['crossings do not speed it up', '(1 + CR.GROWTH * Math.min(s.crossings, CR.MAXGROW))', '(1 + 0 * Math.min(s.crossings, CR.MAXGROW))'],
  ['the speed keeps growing', 'Math.min(s.crossings, CR.MAXGROW)', 's.crossings'],
  ['neighbouring lanes go the same way', 'var dir = (r % 2 ? 1 : -1) * s.flip,', 'var dir = s.flip,'],
  ['the side does not change', 's.flip = s.rnd() < 0.5 ? 1 : -1;', 's.flip = 1;'],
  ['planks are always the same', 'while (k < 2 && x >= L.planks[k]) { x -= L.planks[k]; k++; }', 'k = 0;'],
  ['the level does not choose the planks', 'tot = L.planks[0] + L.planks[1] + L.planks[2];', 'tot = CR.LEVELS[1].planks[0] + CR.LEVELS[1].planks[1] + CR.LEVELS[1].planks[2]; L = CR.LEVELS[1];'],
  ['the places are not spread', 'a.push(i * CR.P / n + rnd() * jr);', 'a.push(i * CR.P / n);'],
  ['the places are spread too far', 'jr = Math.min(Math.max(0, slack - gap), CR.JITTER);', 'jr = Math.max(0, slack - gap) * 3;'],
  ['the gaps can be too small', 'jr = Math.min(Math.max(0, slack - gap), CR.JITTER);', 'jr = CR.JITTER;'],
  ['a hop does not move up', 'nr = p.r + dr; nx = p.x + dc;', 'nr = p.r + dr * 0; nx = p.x + dc;'],
  ['a hop does not move sideways', 'nr = p.r + dr; nx = p.x + dc;', 'nr = p.r + dr; nx = p.x;'],
  ['a hop goes past the start', 'if (nr < CR.GOAL || nr > CR.START) return false;', 'if (nr < CR.GOAL || nr > CR.START + 1) return false;'],
  ['a hop goes past the top', 'if (nr < CR.GOAL || nr > CR.START) return false;', 'if (nr < CR.GOAL - 1 || nr > CR.START) return false;'],
  ['a hop goes out of the field', 'if (dc !== 0 && (nx < 0 || nx > CR.COLS - 1)) return false;', 'if (dc !== 0 && (nx < -1 || nx > CR.COLS)) return false;'],
  ['a hop up is refused at the side', 'if (dc !== 0 && (nx < 0 || nx > CR.COLS - 1)) return false;', 'if (nx < 0 || nx > CR.COLS - 1) return false;'],
  ['the field edge is not checked at all', 'if (dc !== 0 && (nx < 0 || nx > CR.COLS - 1)) return false;', ''],
  ['a diagonal hop is allowed', '!((dc === 0 && (dr === 1 || dr === -1)) || (dr === 0 && (dc === 1 || dc === -1)))', 'false'],
  ['a longer hop is allowed', '!((dc === 0 && (dr === 1 || dr === -1)) || (dr === 0 && (dc === 1 || dc === -1)))', '!((dc === 0 && dr) || (dr === 0 && dc))'],
  ['there is no pause between hops', 'p.x = nx; p.r = nr; p.cd = CR.HOP;', 'p.x = nx; p.r = nr; p.cd = 0;'],
  ['hops are allowed in the pause', 'if (s.over || p.cd > 0) return false;', 'if (s.over) return false;'],
  ['the pause never ends', 'if (p.cd > 0) p.cd -= dt;', ''],
  ['land does not snap', 'if (s.lanes[nr].k !== \'water\') nx =', 'if (false) nx ='],
  ['water snaps too', "if (s.lanes[nr].k !== 'water') nx =", 'if (true) nx ='],
  ['snapping rounds down', 'Math.round(nx)));', 'Math.floor(nx)));'],
  ['no points for a new row', 'if (nr < s.best) { s.best = nr; s.score += CR.STEP;', 'if (nr < s.best) { s.best = nr;'],
  ['points for the same row again', 'if (nr < s.best) { s.best = nr; s.score += CR.STEP;', 'if (nr < s.best || true) { s.best = nr; s.score += CR.STEP;'],
  ['no crossing at the top', 'if (nr === CR.GOAL) {', 'if (nr === CR.GOAL - 1) {'],
  ['no bonus for a crossing', 's.score += CR.BONUS + Math.max(0, Math.floor(s.timer));', ''],
  ['the time is not counted in the bonus', 's.score += CR.BONUS + Math.max(0, Math.floor(s.timer));', 's.score += CR.BONUS;'],
  ['a seconds are not made whole', 'Math.max(0, Math.floor(s.timer))', 'Math.max(0, Math.round(s.timer))'],
  ['the bonus can go negative', 'Math.max(0, Math.floor(s.timer))', 'Math.floor(s.timer)'],
  ['a crossing is not counted', 's.crossings++; s.ev.push(\'cross\');', "s.ev.push('cross');"],
  ['a crossing keeps the layout', 'round(s);\n    }\n    return true;', 'reset(s);\n    }\n    return true;'],
  ['the crossing is not announced', "s.ev.push('cross');", ''],
  ['a hit box that is too wide', 'HIT: [0.12, 0.88],', 'HIT: [0, 1],'],
  ['a hit box that is too narrow', 'HIT: [0.12, 0.88],', 'HIT: [0.3, 0.7],'],
  ['cars do not hurt', "if (lo < it.x + it.len && hi > it.x) { die(s, 'crash'); return; }", 'if (false) { die(s, \'crash\'); return; }'],
  ['water does not hurt', "if (!on) { die(s, 'water'); return; }", 'if (false) { die(s, \'water\'); return; }'],
  ['a plank does not carry', 'p.x += L.dir * L.v * dt;', 'p.x += 0;'],
  ['a plank carries the wrong way', 'p.x += L.dir * L.v * dt;', 'p.x -= L.dir * L.v * dt;'],
  ['the side of the field does not matter', 'if (p.x < CR.EDGE[0] || p.x > CR.EDGE[1]) { die(s, \'edge\'); return; }', ''],
  ['the plank is judged by the left of the traveller', 'cx = p.x + 0.5; items = CR.items(s, p.r);', 'cx = p.x; items = CR.items(s, p.r);'],
  ['the time does not run', 's.t += dt; s.timer -= dt;', 's.t += dt;'],
  ['the time never ends the try', "if (s.timer <= 0) die(s, 'time');", ''],
  ['a life is not lost', 's.lives--; s.ev.push(\'die\');', "s.ev.push('die');"],
  ['no end at no lives', 'if (s.lives <= 0) { s.over = true;', 'if (s.lives < 0) { s.over = true;'],
  ['the traveller does not go back', 'function reset(s) {\n    s.p = { x: 4, r: CR.START, cd: CR.REST };', 'function reset(s) {\n    s.p = s.p || { x: 4, r: CR.START, cd: CR.REST };'],
  ['no rest after a life', 's.p = { x: 4, r: CR.START, cd: CR.REST };', 's.p = { x: 4, r: CR.START, cd: 0 };'],
  ['the best row is kept after a life', 's.best = CR.START;\n    s.timer', 's.timer'],
  ['the time is not reset', 's.timer = CR.LEVELS[s.level].time;\n  }', '\n  }'],
  ['the level does not give the time', 's.timer = CR.LEVELS[s.level].time;', 's.timer = 45;'],
  ['a broken step is taken', "typeof dt !== 'number' || dt === Infinity) return;", 'dt === Infinity) return;'],
  ['an endless step is taken', "typeof dt !== 'number' || dt === Infinity) return;", "typeof dt !== 'number') return;"],
  ['a huge step is not limited', 'if (dt > 1) dt = 1;', ''],
  ['a long step is not cut up', 'd = Math.min(dt, 1 / 30);', 'd = dt;'],
  ['the end is not announced', "s.ev.push('over');", ''],
  ['the level is not checked', 'function level(l) { return l === 1 || l === 2 ? l : 0; }', 'function level(l) { return l; }']
];

const n = S.run(battery, BREAKS, 80);
S.purity();
S.end();
