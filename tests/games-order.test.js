/* tests/games-order.test.js (1.26.0): the rules of «ترتيب الأرقام» (assets/www/games-order-core.js), as numbers, in node. Three parts:
   1) the real file: the numbers, the solved board, which tile may slide (every place of every blank position, both sizes), the slides, the direction keys, the counts, which boards can be solved at all
      (all 362880 boards of eight against a search written here, and the 24 of three tiles), how a new board is made (against the same walk written a second time, with real and with rigged random numbers),
      every new board of eight against the search (reachable, far enough, at most 31 slides), and games played to the end from those boards
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-order-core.js', 'order');

const WALK = [60, 150], FAR = [12, 30], CAP = 4000;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const seq = a => { let i = 0; return () => a[i++ % a.length]; };
const goal = n => { const c = []; for (let i = 1; i < n * n; i++) c.push(i); c.push(0); return c; };
/* the tiles 1, 2, 3 ... in order, with the empty place at place b */
const withBlank = (n, b) => { const c = []; let v = 1; for (let i = 0; i < n * n; i++) c.push(i === b ? 0 : v++); return c; };
const st = (n, cells) => ({ seed: 0, level: n === 4 ? 1 : 0, n, cells: cells.slice(), moves: 0, won: false, ev: [] });
/* the places next to place b: above, below, left, right */
const refAround = (n, b) => {
  const r = Math.floor(b / n), c = b % n, out = [];
  [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(d => { const rr = r + d[0], cc = c + d[1]; if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc); });
  return out;
};
const refMan = (n, cells) => { let t = 0; cells.forEach((v, i) => { if (v) { const g = v - 1; t += Math.abs(Math.floor(i / n) - Math.floor(g / n)) + Math.abs(i % n - g % n); } }); return t; };
const refPlaced = cells => cells.reduce((k, v, i) => k + (v === i + 1 ? 1 : 0), 0);
/* the walk that makes a board, written a second time */
const refWalk = (n, lv, rnd, cap) => {
  const cells = goal(n);
  let prev = -1, steps = 0;
  while (steps < cap) {
    const b = cells.indexOf(0), c = refAround(n, b).filter(x => x !== prev), k = c[Math.floor(rnd() * c.length)];
    cells[b] = cells[k]; cells[k] = 0; prev = b; steps++;
    if (steps >= WALK[lv] && refMan(n, cells) >= FAR[lv]) break;
  }
  if (same(cells, goal(n))) { const b = cells.indexOf(0), i = refAround(n, b)[0]; cells[b] = cells[i]; cells[i] = 0; }
  return { cells, steps };
};
/* a small random source for the games played here (Park and Miller) */
const lcg = seed => { let x = seed % 2147483646 + 1; return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; };

/* every board of eight: its number among the 362880 (and back), and the fewest slides to solve it from a search that starts at the solved board and slides tiles, written here without the file */
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const rank9 = c => { let r = 0; for (let i = 0; i < 9; i++) { let k = 0; for (let j = i + 1; j < 9; j++) if (c[j] < c[i]) k++; r += k * FACT[8 - i]; } return r; };
const unrank9 = r => { const avail = [0, 1, 2, 3, 4, 5, 6, 7, 8], out = []; for (let i = 0; i < 9; i++) { const f = FACT[8 - i], k = Math.floor(r / f); r %= f; out.push(avail.splice(k, 1)[0]); } return out; };
const DIST = (() => {
  const d = new Int8Array(362880).fill(-1), start = goal(3), counts = [1];
  let q = [start];
  d[rank9(start)] = 0;
  while (q.length) {
    const nxt = [];
    q.forEach(c => { const b = c.indexOf(0); refAround(3, b).forEach(k => { const e = c.slice(); e[b] = e[k]; e[k] = 0; const r = rank9(e); if (d[r] < 0) { d[r] = counts.length; nxt.push(e); } }); });
    if (nxt.length) counts.push(nxt.length);
    q = nxt;
  }
  return { d, counts };
})();
/* how many boards of eight are n slides from solved, n = 0 .. 31 (the known table: the farthest boards are two, 31 slides away) */
const DEPTHS = [1, 2, 4, 8, 16, 20, 39, 62, 116, 152, 286, 396, 748, 1024, 1893, 2512, 4485, 5638, 9529, 10878, 16993, 17110, 23952, 20224, 24047, 15578, 14560, 6274, 3910, 760, 221, 2];
/* the boards of three tiles (2 x 2) that can be reached from the solved one */
const REACH2 = (() => {
  const seen = new Set(['1,2,3,0']), q = [[1, 2, 3, 0]];
  while (q.length) { const c = q.shift(), b = c.indexOf(0); refAround(2, b).forEach(k => { const e = c.slice(); e[b] = e[k]; e[k] = 0; const key = e.join(','); if (!seen.has(key)) { seen.add(key); q.push(e); } }); }
  return seen;
})();

let runs = 0;
function battery(L, deep) {
  /* the first run is the real file and collects every failure; a run on a breakage stops at the first failed check */
  const mutant = runs++ > 0, c = S.counter(), ok0 = c.ok, G = L.G, OR = G.order;
  const ok = (cond, msg) => { ok0(cond, msg); if (mutant && !cond) throw new Error(msg); };
  c.ok = ok;
  /* a board made with the random of the seed, counting the numbers it asks for */
  const counted = (seed, level) => {
    const old = G.rng; let calls = 0, asked = null;
    G.rng = sd => { asked = sd; const f = old(sd); return () => { calls++; return f(); }; };
    try { const s = OR.create(seed, level); return { s, calls, asked }; } finally { G.rng = old; }
  };
  /* a board made with random numbers from a list (and the cap of the walk, when given) */
  const rigged = (vals, level, cap) => {
    const old = G.rng, oldCap = OR.CAP; let calls = 0;
    G.rng = () => { const f = seq(vals); return () => { calls++; return f(); }; };
    if (cap) OR.CAP = cap;
    try { const s = OR.create(3, level); return { s, calls }; } finally { G.rng = old; OR.CAP = oldCap; }
  };

  ok(same(OR.SIZES, [3, 4]) && same(OR.WALK, WALK) && same(OR.FAR, FAR) && OR.CAP === CAP, 'the numbers: boards of 3 and 4, walks of at least 60 and 150 slides, 12 and 30 steps from solved, at most 4000 slides');
  ok(DIST.counts.length === 32 && same(DIST.counts, DEPTHS) && DIST.counts.reduce((a, b) => a + b, 0) === 181440, 'the search here finds the known table: 181440 boards of eight can be solved, the farthest need 31 slides');
  ok(rank9(unrank9(0)) === 0 && rank9(unrank9(362879)) === 362879 && rank9(unrank9(123456)) === 123456 && same(unrank9(0), [0, 1, 2, 3, 4, 5, 6, 7, 8]), 'the test numbers its boards both ways');

  /* ---- the solved board ---- */
  {
    ok(same(OR.goal(3), [1, 2, 3, 4, 5, 6, 7, 8, 0]), 'the solved board of eight: 1 to 8, then the empty place');
    ok(same(OR.goal(4), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0]), 'the solved board of fifteen: 1 to 15, then the empty place');
    ok(same(OR.goal(2), [1, 2, 3, 0]), 'and of three');
    const a = OR.goal(3), b = OR.goal(3);
    ok(a !== b, 'every call gives a new list');
    [3, 4].forEach(n => {
      const s = st(n, goal(n));
      ok(OR.solved(s) && OR.placed(s) === n * n - 1 && OR.manhattan(s) === 0 && OR.solvable(s.cells, n), 'the solved board of ' + (n * n - 1) + ' is solved, has every tile in place, is 0 steps from solved and can be solved');
    });
  }

  /* ---- which tile can slide ---- */
  {
    let bad = 0, first = '';
    [3, 4].forEach(n => {
      for (let b = 0; b < n * n; b++) {
        const s = st(n, withBlank(n, b)), near = refAround(n, b);
        for (let i = -n - 1; i < n * n + n + 1; i++) {
          if (OR.legal(s, i) !== near.includes(i)) { bad++; if (!first) first = n + 'x' + n + ' empty at ' + b + ', place ' + i; }
        }
      }
    });
    ok(bad === 0, 'for both sizes, every empty place and every place from before the board to after it: a tile slides only when it is above, below, left or right of the empty place (' + bad + ' wrong, first ' + first + ')');
    const counts = [3, 4].map(n => { const k = {}; for (let b = 0; b < n * n; b++) { const m = refAround(n, b).length; k[m] = (k[m] || 0) + 1; } return k; });
    ok(same(counts, [{ 2: 4, 3: 4, 4: 1 }, { 2: 4, 3: 8, 4: 4 }]), 'a corner has two tiles that can slide, an edge three and the middle four (the test\'s own count)');
    const row = st(4, withBlank(4, 3));
    ok(OR.legal(row, 4) === false && OR.legal(row, 2) === true && OR.legal(row, 7) === true, 'a tile at the start of the next row is not next to the empty place at the end of the row above');
    const col = st(4, withBlank(4, 4));
    ok(OR.legal(col, 3) === false && OR.legal(col, 5) === true && OR.legal(col, 0) === true, 'and the end of the row above is not next to the start of the row');
    const s = st(3, withBlank(3, 1)), snap = JSON.stringify(s);
    const junk = [NaN, 1.5, 0.5, '0', '2', null, undefined, Infinity, -Infinity, true, false, [], [0], {}, 4.0000001];
    ok(junk.every(i => OR.legal(s, i) === false), 'a place that is not a whole number of the board is refused (a text, null, a fraction, NaN, a list ...)');
    ok(JSON.stringify(s) === snap, 'asking changes nothing');
    ok(OR.legal(null, 0) === false && OR.legal(undefined, 0) === false && OR.legal({}, 0) === false && OR.legal({ n: 3 }, 0) === false, 'no board, no slide');
    const s3 = st(3, withBlank(3, 3));
    ok(OR.legal(s3, null) === false && OR.legal(s3, '0') === false && OR.legal(s3, 0.5) === false, 'null, a text and a fraction are not the first place either');
  }

  /* ---- a slide ---- */
  {
    const s = st(3, goal(3));
    ok(OR.move(s, 5) === true && same(s.cells, [1, 2, 3, 4, 5, 0, 7, 8, 6]), 'the tile above the empty place slides down into it');
    ok(s.moves === 1 && !s.won && same(s.ev, ['move']), 'a slide is counted and says "move"');
    const snap = JSON.stringify(s);
    ok(OR.move(s, 0) === false && OR.move(s, 5) === false && OR.move(s, 8 - 0.5) === false && OR.move(s, -1) === false && OR.move(s, 9) === false && OR.move(s, null) === false && JSON.stringify(s) === snap, 'a tile that cannot slide, the empty place itself and places off the board are refused and nothing changes (no count, no word)');
    ok(OR.move(s, 4) === true && same(s.cells, [1, 2, 3, 4, 0, 5, 7, 8, 6]) && s.moves === 2, 'the tile to the left of the empty place slides right into it');
    ok(OR.move(s, 7) === true && same(s.cells, [1, 2, 3, 4, 8, 5, 7, 0, 6]) && s.moves === 3 && !s.won, 'the tile below the empty place slides up into it');
    ok(OR.move(s, 4) === true && same(s.cells, [1, 2, 3, 4, 0, 5, 7, 8, 6]) && s.moves === 4, 'the tile above the empty place slides down');
    ok(OR.move(s, 5) === true && same(s.cells, [1, 2, 3, 4, 5, 0, 7, 8, 6]) && s.moves === 5 && s.ev.length === 5 && s.ev.every(w => w === 'move'), 'the tile to the right of the empty place slides left; five slides said "move" five times');
    const w = st(3, [1, 2, 3, 4, 5, 6, 7, 0, 8]);
    ok(OR.move(w, 8) === true && same(w.cells, goal(3)) && w.won === true && w.moves === 1 && same(w.ev, ['move', 'win']), 'the slide that puts the last tile in its place wins: "move" then "win"');
    const snap2 = JSON.stringify(w);
    ok(OR.move(w, 5) === false && OR.move(w, 7) === false && JSON.stringify(w) === snap2, 'after the win no slide is taken');
    ok(OR.move(null, 1) === false && OR.move(undefined, 1) === false, 'no board, no slide');
    const x = st(3, goal(3));
    x.won = true;
    ok(OR.move(x, 5) === false && same(x.cells, goal(3)), 'a board marked as won takes no slide');
    const four = st(4, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]);
    ok(OR.move(four, 15) === true && four.won && four.moves === 1 && same(four.cells, goal(4)), 'the board of fifteen wins the same way');
  }

  /* ---- the direction keys ---- */
  {
    let bad = 0, moved = 0;
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    [3, 4].forEach(n => {
      for (let b = 0; b < n * n; b++) {
        dirs.forEach(d => {
          const s = st(n, withBlank(n, b)), r = Math.floor(b / n) - d[0], cc = b % n - d[1], want = (r >= 0 && r < n && cc >= 0 && cc < n) ? r * n + cc : -1;
          const got = OR.dirTile(s, d[0], d[1]);
          if (got !== want) { bad++; return; }
          if (got >= 0) {
            const tile = s.cells[got];
            if (!OR.move(s, got) || s.cells[b] !== tile || s.cells.indexOf(tile) !== got + d[0] * n + d[1]) bad++; else moved++;
          }
        });
      }
    });
    ok(bad === 0 && moved === 72, 'for every empty place and every direction: the tile that slides that way is the one on the opposite side of the empty place (-1 off the board) and sliding it moves it that way (' + moved + ' of 72 slides made, ' + bad + ' wrong)');
    const s = st(3, withBlank(3, 4));
    ok(OR.dirTile(s, -1, 0) === 7 && OR.dirTile(s, 1, 0) === 1 && OR.dirTile(s, 0, -1) === 5 && OR.dirTile(s, 0, 1) === 3, 'with the empty place in the middle: up takes the tile below it (7), down the one above (1), left the one on its right (5), right the one on its left (3)');
    const corner = st(3, goal(3));
    ok(OR.dirTile(corner, 1, 0) === 5 && OR.dirTile(corner, 0, 1) === 7 && OR.dirTile(corner, -1, 0) === -1 && OR.dirTile(corner, 0, -1) === -1, 'with the empty place at the bottom right only down and right have a tile');
    const top = st(4, withBlank(4, 0));
    ok(OR.dirTile(top, 0, -1) === 1 && OR.dirTile(top, -1, 0) === 4 && OR.dirTile(top, 1, 0) === -1 && OR.dirTile(top, 0, 1) === -1, 'with the empty place at the top left only up and left have a tile (the one below it and the one to its right)');
    const odd = [[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [0, 2], [0, -2], [-2, 0], [0.5, 0.5], [0.5, 0], [0, 0.5], [NaN, 0], [0, NaN], ['1', 0], [0, '1'], [null, 0], [undefined, 1], [1, undefined], [Infinity, 0], [true, 0], [0, true]];
    ok(odd.every(d => OR.dirTile(s, d[0], d[1]) === -1 && OR.dirTile(corner, d[0], d[1]) === -1), 'no direction, a slant, two steps, a fraction or anything that is not -1, 0 or 1 gives -1 (with the empty place in the middle and in the corner)');
    ok(same(s.cells, withBlank(3, 4)) && same(corner.cells, goal(3)), 'asking for a tile changes nothing');
  }

  /* ---- counts ---- */
  {
    ok(OR.placed(st(3, [8, 7, 6, 5, 4, 3, 2, 1, 0])) === 0 && OR.manhattan(st(3, [8, 7, 6, 5, 4, 3, 2, 1, 0])) === 16, 'by hand: 8 7 6 5 4 3 2 1 has no tile in place and is 3+3+1+1+1+1+3+3 = 16 steps from solved');
    ok(OR.placed(st(3, [1, 2, 3, 4, 5, 6, 7, 0, 8])) === 7 && OR.manhattan(st(3, [1, 2, 3, 4, 5, 6, 7, 0, 8])) === 1 && !OR.solved(st(3, [1, 2, 3, 4, 5, 6, 7, 0, 8])), 'by hand: one slide from solved is seven tiles in place and 1 step away, and not solved');
    ok(OR.placed(st(3, [2, 1, 3, 4, 5, 6, 7, 8, 0])) === 6 && OR.manhattan(st(3, [2, 1, 3, 4, 5, 6, 7, 8, 0])) === 2, 'by hand: 1 and 2 swapped leaves six in place and is 2 steps away');
    ok(OR.placed(st(4, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15])) === 14 && OR.manhattan(st(4, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15])) === 1, 'by hand: the board of fifteen one slide from solved has 14 in place and is 1 step away');
    ok(OR.placed(st(4, [4, 3, 2, 1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0])) === 11 && OR.manhattan(st(4, [4, 3, 2, 1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0])) === 8, 'by hand: the first row reversed has the 11 other tiles in place and is 3+1+1+3 = 8 steps from solved');
    ok(OR.placed(st(4, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])) === 0 && OR.manhattan(st(4, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])) === 24, 'by hand: with the empty place first and every tile one place early none is in place; 12 tiles are 1 step away and 4, 8 and 12 (one row up, three across) 4 steps each, 24 in all');
    ok(OR.score(Object.assign(st(3, goal(3)), { won: true, moves: 23 })) === 23 && OR.score(Object.assign(st(3, goal(3)), { moves: 23 })) === 0 && OR.score(st(3, goal(3))) === 0, 'the record is the number of slides of a win, 0 for a board that is not won');
    ok(OR.score(Object.assign(st(4, goal(4)), { won: true, moves: 1 })) === 1, 'a win in one slide is a record of 1');
  }

  /* ---- which boards can be solved ---- */
  {
    const step = deep ? 1 : 31;
    let bad = 0, n = 0, yes = 0, first = -1;
    for (let r = 0; r < 362880; r += step) {
      const p = unrank9(r), want = DIST.d[r] >= 0;
      if (OR.solvable(p, 3) !== want) { bad++; if (first < 0) first = r; }
      if (want) yes++;
      n++;
    }
    ok(bad === 0, 'for ' + n + ' of the 362880 boards of eight (all of them in the full run), "can be solved" is the same as "the search from the solved board reaches it" (' + bad + ' differ, first number ' + first + ')');
    if (deep) ok(yes === 181440, 'half of them, 181440, can be solved');
    let bad2 = 0, yes2 = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c3 = 0; c3 < 4; c3++) for (let d = 0; d < 4; d++) {
      if (new Set([a, b, c3, d]).size < 4) continue;
      const p = [a, b, c3, d], want = REACH2.has(p.join(','));
      if (OR.solvable(p, 2) !== want) bad2++;
      if (want) yes2++;
    }
    ok(bad2 === 0 && yes2 === 12, 'the same for the 24 boards of three tiles: the 12 that the search reaches can be solved, the other 12 cannot (' + bad2 + ' differ)');
    ok(OR.solvable([1, 2, 3, 4, 5, 6, 7, 8, 0], 3) && OR.solvable([1, 2, 3, 4, 5, 6, 7, 0, 8], 3) && !OR.solvable([1, 2, 3, 4, 5, 6, 8, 7, 0], 3), 'by hand: solved and one slide away can be solved, 7 and 8 swapped cannot');
    ok(OR.solvable(goal(4), 4) && !OR.solvable([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 14, 0], 4), 'by hand: the board of fifteen with 14 and 15 swapped (the old puzzle that cannot be solved) cannot be solved');
    ok(!OR.solvable([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], 4) && !OR.solvable([4, 1, 2, 3, 0, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], 4), 'by hand: the tiles in order with the empty place first cannot be solved, and neither can 4 1 2 3 on top of the empty place and 5 6 7 ... (three pairs in the wrong order, the empty place in the second row)');
    ok(OR.solvable([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15], 4) && OR.solvable([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 13, 14, 15, 12], 4), 'by hand: one slide sideways and one slide down from solved can both be solved');
    let b4 = 0, s4 = 0;
    for (let seed = 1; seed <= (deep ? 60 : 12); seed++) {
      const cells = OR.create(seed, 1).cells;
      if (!OR.solvable(cells, 4)) b4++;
      /* swap two tiles that are not the empty place: that can never be solved */
      const i = cells.findIndex(v => v > 0), j = cells.findIndex((v, k) => v > 0 && k > i), sw = cells.slice();
      sw[i] = cells[j]; sw[j] = cells[i];
      if (OR.solvable(sw, 4)) s4++;
    }
    ok(b4 === 0 && s4 === 0, 'boards of fifteen made by the game can be solved, and the same board with two tiles swapped cannot (' + b4 + ' and ' + s4 + ' wrong)');
    const goal3 = goal(3);
    const no = [
      [[1, 2, 3, 4, 5, 6, 7, 8], 3, 'eight places for a board of nine'], [[1, 2, 3, 4, 5, 6, 7, 8, 0, 0], 3, 'ten places'], [[1, 2, 3, 4, 5, 6, 7, 8, 8], 3, 'a tile twice and no empty place'],
      [[0, 0, 1, 2, 3, 4, 5, 6, 7], 3, 'two empty places'], [[1, 2, 3, 4, 5, 6, 7, 8, 9], 3, 'a tile past the last'], [[1, 2, 3, 4, 5, 6, 7, 8, -1], 3, 'a tile below zero'],
      [[1, 2, 3, 4, 5, 6, 7, 8, '0'], 3, 'a text'], [[1, 2, 3, 4, 5, 6, 7, 8, null], 3, 'null'], [[1, 2, 3, 4, 5, 6, 7, 8, undefined], 3, 'undefined'], [[1, 2, 3, 4, 5, 6, 7, 8, 0.5], 3, 'a fraction'],
      [[1, 2, 3, 4, 5, 6, 7, 8, NaN], 3, 'NaN'], ['123456780', 3, 'a text for the list'], [null, 3, 'null for the list'], [{ length: 9 }, 3, 'a list-like object without tiles'], [Object.assign({ length: 9 }, goal(3)), 3, 'a list-like object with tiles'], [new Uint8Array(goal(3)), 3, 'a typed array'], [goal3, 2, 'a size of 2 for nine places'],
      [goal3, 4, 'a size of 4 for nine places'], [goal3, 2.5, 'a size with a fraction'], [goal3, '3', 'a size as text'], [goal3, NaN, 'a size of NaN'], [goal3, -3, 'a size below zero (9 places)'],
      [[0], 1, 'a board of one place'], [[], 0, 'a board of none'], [goal3, undefined, 'no size']
    ];
    no.forEach(x => ok(OR.solvable(x[0], x[1]) === false, 'cannot be solved: ' + x[2]));
    const keep = goal3.slice();
    OR.solvable(keep, 3);
    ok(same(keep, goal(3)), 'asking does not change the list');
  }

  /* ---- a new board ---- */
  {
    const seeds = deep ? 400 : 60;
    [0, 1].forEach(lv => {
      const n = lv ? 4 : 3;
      let bad = '', unequal = 0, boards = new Set();
      for (let seed = 1; seed <= seeds; seed++) {
        const cr = counted(seed, lv), s = cr.s, ref = refWalk(n, lv, G.rng(seed), CAP);
        const perm = Array.isArray(s.cells) && s.cells.length === n * n && new Set(s.cells).size === n * n && s.cells.every(v => v === Math.floor(v) && v >= 0 && v < n * n);
        if (!(s.seed === seed && s.level === lv && s.n === n && perm && s.moves === 0 && s.won === false && Array.isArray(s.ev) && s.ev.length === 0)) bad = bad || 'shape of seed ' + seed;
        if (!OR.solvable(s.cells, n)) bad = bad || 'unsolvable seed ' + seed;
        if (same(s.cells, goal(n)) || OR.solved(s)) bad = bad || 'solved seed ' + seed;
        if (refMan(n, s.cells) < FAR[lv] || OR.manhattan(s) !== refMan(n, s.cells)) bad = bad || 'too near / wrong distance seed ' + seed;
        if (!same(s.cells, ref.cells)) unequal++;
        if (cr.asked !== seed || cr.calls !== ref.steps || cr.calls < WALK[lv]) bad = bad || 'random numbers of seed ' + seed + ' (asked ' + cr.asked + ', ' + cr.calls + ' numbers, ' + ref.steps + ' expected)';
        boards.add(s.cells.join(','));
      }
      ok(bad === '', 'level ' + lv + ' (' + (n * n - 1) + ' tiles), ' + seeds + ' seeds: the right size, a permutation of the tiles, nothing played yet, can be solved, not solved, at least ' + FAR[lv] + ' steps from solved, and the random of the seed asked for once for every slide, at least ' + WALK[lv] + ' (' + bad + ')');
      ok(unequal === 0, 'level ' + lv + ': every board is the one of the walk written a second time (' + unequal + ' differ)');
      ok(boards.size >= Math.floor(seeds * 0.95), 'level ' + lv + ': different seeds give different boards (' + boards.size + ' of ' + seeds + ')');
      ok(same(OR.create(11, lv).cells, OR.create(11, lv).cells) && same(OR.create(123456, lv).cells, OR.create(123456, lv).cells) && !same(OR.create(11, lv).cells, OR.create(12, lv).cells), 'level ' + lv + ': the same seed gives the same board');
    });
    ok([undefined, null, 2, -1, '1', true, NaN, 0.5, [], {}].every(l => { const s = OR.create(5, l); return s.n === 3 && s.level === 0 && s.cells.length === 9 && same(s.cells, OR.create(5, 0).cells); }), 'any level but 1 is the board of eight');
    ok(OR.create(5, 1).n === 4 && OR.create(5, 1).level === 1 && OR.create(5, 1).cells.length === 16, 'level 1 is the board of fifteen');
    const a = OR.create(5, 0), b = OR.create(5, 0);
    ok(a !== b && a.cells !== b.cells && a.ev !== b.ev, 'a new game shares nothing with another');
    /* the walk with random numbers that are not random: it must end, make a board that can be solved and is not solved, and be the walk written here */
    const vals = [[0], [0.999999], [0.3, 0.6, 0.9], [0.1, 0.8], [0.5], [0.2, 0.2, 0.9, 0.9, 0.5]];
    let bad = 0;
    vals.forEach(v => [0, 1].forEach(lv => {
      const n = lv ? 4 : 3, r = rigged(v, lv), ref = refWalk(n, lv, seq(v), CAP);
      if (!(same(r.s.cells, ref.cells) && r.calls === ref.steps && r.calls <= CAP && r.calls >= WALK[lv] && OR.solvable(r.s.cells, n) && !OR.solved(r.s))) bad++;
    }));
    ok(bad === 0, 'with fixed random numbers (all low, all high, rising, alternating ...) the walk ends, can be solved, is not solved and is the walk written a second time (' + bad + ' of ' + vals.length * 2 + ' wrong)');
    /* a walk that goes round a block of four places three times is back at the solved board when the cap stops it: one more slide moves it away */
    const loop = rigged([0.9, 0.1, 0.9, 0.9], 0, 12);
    ok(loop.calls === 12 && same(loop.s.cells, [1, 2, 3, 4, 5, 0, 7, 8, 6]) && !OR.solved(loop.s) && OR.solvable(loop.s.cells, 3) && loop.s.moves === 0 && loop.s.ev.length === 0, 'a walk that stops at the cap on the solved board slides once more (the empty place goes up): ' + loop.s.cells.join(''));
    const loop2 = rigged([0.9, 0.1, 0.9, 0.9], 0, 8);
    ok(loop2.calls === 8 && same(loop2.s.cells, [1, 2, 3, 4, 8, 5, 7, 6, 0]), 'stopped after two rounds of the block the board is not solved, and no extra slide is made');
    ok(rigged([0.9, 0.1, 0.9, 0.9], 0, 5).calls === 5, 'the cap stops the walk where it says');
  }

  /* ---- every new board of eight against the search ---- */
  {
    let bad = '', total = 0, hist = {};
    const seeds = deep ? 400 : 80;
    for (let seed = 1; seed <= seeds; seed++) {
      const s = OR.create(seed, 0), d = DIST.d[rank9(s.cells)];
      total += d;
      hist[d] = (hist[d] || 0) + 1;
      if (!(d >= FAR[0] && d <= 31 && d >= refMan(3, s.cells) && (d - refMan(3, s.cells)) % 2 === 0)) bad = bad || 'seed ' + seed + ' is ' + d + ' slides from solved';
    }
    ok(bad === '', 'a new board of eight is reachable, between 12 and 31 slides from solved, never nearer than its steps and an even number of slides more (' + bad + ')');
    ok(total / seeds >= 14 && total / seeds <= 28, 'and the average is a fair mix: ' + (total / seeds).toFixed(1) + ' slides');
  }

  /* ---- boards played to the end ---- */
  {
    /* the shortest way, taken one slide at a time through the file */
    let bad = 0, wins = 0, worst = 0;
    const seeds = deep ? 200 : 25;
    for (let seed = 1; seed <= seeds; seed++) {
      const s = OR.create(seed * 7, 0), d0 = DIST.d[rank9(s.cells)];
      let guard = 0, stuck = false;
      while (!s.won && guard++ < 40 && !stuck) {
        const b = s.cells.indexOf(0), cur = DIST.d[rank9(s.cells)];
        let did = false;
        for (const k of refAround(3, b)) {
          const e = s.cells.slice(); e[b] = e[k]; e[k] = 0;
          if (DIST.d[rank9(e)] === cur - 1) { did = OR.move(s, k); break; }
        }
        if (!did) stuck = true;
        s.ev.length = 0;
      }
      if (!(s.won && s.moves === d0 && OR.score(s) === d0 && OR.solved(s) && same(s.cells, goal(3)))) bad++; else wins++;
      if (d0 > worst) worst = d0;
    }
    ok(bad === 0 && wins === seeds, 'boards of eight played by the shortest way are solved in exactly the fewest slides, and the record is that number (' + wins + ' of ' + seeds + ', the longest ' + worst + ' slides, ' + bad + ' wrong)');
  }
  {
    /* long random games on both sizes: every slide changes the distance by one, the counts agree with the second way of counting, a board that can be solved stays so, and a win comes only on the solved board */
    let bad = '', slides = 0, wins = 0;
    const games = deep ? 24 : 4, len = deep ? 400 : 80;
    [3, 4].forEach(n => {
      for (let g = 1; g <= games; g++) {
        const s = OR.create(g * 13, n === 4 ? 1 : 0), rnd = lcg(g * 101 + n);
        for (let k = 0; k < len && !s.won; k++) {
          const b = s.cells.indexOf(0), cand = refAround(n, b), i = cand[Math.floor(rnd() * cand.length)], before = refMan(n, s.cells);
          const did = OR.move(s, i);
          slides++;
          const same1 = OR.manhattan(s) === refMan(n, s.cells), diff = Math.abs(refMan(n, s.cells) - before);
          if (!did) bad = bad || n + ' refused a slide that is legal';
          else if (diff !== 1) bad = bad || n + ' a slide changed the distance by ' + diff;
          if (!same1 || OR.placed(s) !== refPlaced(s.cells) || !OR.solvable(s.cells, n) || s.moves !== k + 1 || s.won !== same(s.cells, goal(n)) || OR.solved(s) !== same(s.cells, goal(n))) bad = bad || n + ' counts differ after slide ' + (k + 1);
          if (s.won) { wins++; if (!same(s.ev.slice(-2), ['move', 'win'])) bad = bad || 'no win word'; }
          s.ev.length = 0;
        }
      }
    });
    ok(bad === '', 'in ' + slides + ' random slides on both sizes every slide is taken, changes the distance by exactly one, and the counts, the win and "can be solved" always agree (' + bad + ')');
  }
  return c;
}

/* [name, the text in the file (once), what it becomes] */
const BREAKS = [
  ['a board of five', 'SIZES: [3, 4]', 'SIZES: [3, 5]'],
  ['a board of three tiles', 'SIZES: [3, 4]', 'SIZES: [2, 4]'],
  ['a shorter walk for eight', 'WALK: [60, 150]', 'WALK: [6, 150]'],
  ['a shorter walk for fifteen', 'WALK: [60, 150]', 'WALK: [60, 15]'],
  ['a nearer board for eight', 'FAR: [12, 30]', 'FAR: [2, 30]'],
  ['a nearer board for fifteen', 'FAR: [12, 30]', 'FAR: [12, 3]'],
  ['another cap', 'CAP: 4000', 'CAP: 4001'],

  ['the solved board starts at zero', 'for (i = 1; i < n * n; i++) c.push(i);', 'for (i = 0; i < n * n; i++) c.push(i);'],
  ['the solved board has no empty place', '    c.push(0);\n    return c;', '    return c;'],
  ['the solved board has the empty place first', '    for (i = 1; i < n * n; i++) c.push(i);\n    c.push(0);\n', '    c.push(0);\n    for (i = 1; i < n * n; i++) c.push(i);\n'],
  ['the solved board is one tile short', 'for (i = 1; i < n * n; i++) c.push(i);', 'for (i = 1; i < n * n - 1; i++) c.push(i);'],

  ['above the first row is a place', 'if (r > 0) out.push(b - n);', 'if (r >= 0) out.push(b - n);'],
  ['below the last row is a place', 'if (r < n - 1) out.push(b + n);', 'if (r < n) out.push(b + n);'],
  ['left of the first column is a place', 'if (c > 0) out.push(b - 1);', 'if (c >= 0) out.push(b - 1);'],
  ['right of the last column is a place', 'if (c < n - 1) out.push(b + 1);', 'if (c < n) out.push(b + 1);'],
  ['below comes before above', 'if (r > 0) out.push(b - n);\n    if (r < n - 1) out.push(b + n);', 'if (r < n - 1) out.push(b + n);\n    if (r > 0) out.push(b - n);'],

  ['a tile in place is one early', 'if (s.cells[i] === i + 1) k++;', 'if (s.cells[i] === i) k++;'],
  ['a tile in place counts twice', 'if (s.cells[i] === i + 1) k++;', 'if (s.cells[i] === i + 1) k += 2;'],
  ['solved with a tile out of place', 'OR.placed(s) === s.cells.length - 1', 'OR.placed(s) === s.cells.length - 2'],
  ['solved needs one more tile', 'OR.placed(s) === s.cells.length - 1', 'OR.placed(s) === s.cells.length'],
  ['the rows of the places are not counted', 'Math.abs(Math.floor(i / n) - Math.floor((v - 1) / n))', 'Math.abs(Math.floor(i / n) - Math.floor(v / n))'],
  ['the columns of the places are not counted', 'Math.abs(i % n - (v - 1) % n)', 'Math.abs(i % n - v % n)'],
  ['a row difference below zero', 'if (v) t += Math.abs(Math.floor(i / n) - ', 'if (v) t += (Math.floor(i / n) - '],
  ['a column difference below zero', ' + Math.abs(i % n - (v - 1) % n);', ' + (i % n - (v - 1) % n);'],
  ['the empty place is counted', 'if (v) t +=', 't +='],
  ['only the rows are counted', ' + Math.abs(i % n - (v - 1) % n);', ';'],

  ['a place that is not a number is a place', 'i !== Math.floor(i) || i < 0', 'i < 0'],
  ['a place before the board is a place', 'i !== Math.floor(i) || i < 0 || i >=', 'i !== Math.floor(i) || i >='],
  ['the place after the board is a place', 'i >= s.cells.length) return false;', 'i > s.cells.length) return false;'],
  ['no board is a board', 'if (!s || !s.cells || i', 'if (i'],
  ['a board without tiles is a board', 'if (!s || !s.cells || i', 'if (!s || i'],
  ['the empty place can slide', 'Math.abs(i % n - b % n) === 1;', 'Math.abs(i % n - b % n) <= 1;'],
  ['two places away can slide', 'Math.abs(i % n - b % n) === 1;', 'Math.abs(i % n - b % n) <= 2;'],
  ['across a corner can slide', 'Math.abs(i % n - b % n) === 1;', 'Math.abs(i % n - b % n) >= 1;'],
  ['the row is not looked at', 'return Math.abs(Math.floor(i / n) - Math.floor(b / n)) + ', 'return '],
  ['rows run into each other', 'return Math.abs(Math.floor(i / n) - Math.floor(b / n)) + Math.abs(i % n - b % n) === 1;', 'return Math.abs(i - b) === 1 || Math.abs(i - b) === n;'],
  ['the rows count one way only', 'return Math.abs(Math.floor(i / n) - Math.floor(b / n)) + ', 'return (Math.floor(i / n) - Math.floor(b / n)) + '],

  ['a won board takes slides', 'if (!s || s.won || !OR.legal(s, i)) return false;', 'if (!s || !OR.legal(s, i)) return false;'],
  ['a slide that cannot be made is made', 'if (!s || s.won || !OR.legal(s, i)) return false;', 'if (!s || s.won) return false;'],
  ['no board is slid', 'if (!s || s.won || !OR.legal(s, i)) return false;', 'if (s.won || !OR.legal(s, i)) return false;'],
  ['the tile does not leave its place', '    s.cells[i] = 0;\n    s.moves++;', '    s.moves++;'],
  ['the tile is not put in the empty place', '    s.cells[b] = s.cells[i];\n    s.cells[i] = 0;\n    s.moves++;', '    s.cells[i] = 0;\n    s.moves++;'],
  ['a slide counts twice', 's.moves++;', 's.moves += 2;'],
  ['a slide is not counted', 's.moves++;', 's.moves += 0;'],
  ['a slide tells nothing', "    s.ev.push('move');\n", ''],
  ['a win tells nothing', " s.won = true; s.ev.push('win'); }", ' s.won = true; }'],
  ['a win is not marked', " s.won = true; s.ev.push('win'); }", " s.ev.push('win'); }"],
  ['every slide wins', 'if (OR.solved(s)) { s.won = true;', 'if (true) { s.won = true;'],
  ['a slide gives nothing back', '    return true;\n  };\n\n  /* the place of the tile', '    return false;\n  };\n\n  /* the place of the tile'],

  ['the tile slides the wrong way up and down', 'r = Math.floor(b / n) - dr,', 'r = Math.floor(b / n) + dr,'],
  ['the tile slides the wrong way across', 'c = b % n - dc;', 'c = b % n + dc;'],
  ['a standstill is a direction', '(dr === 0 && (dc === 1 || dc === -1)) || (dc === 0 && (dr === 1 || dr === -1))', '(dr === 0 && dc === 0) || (dr === 0 && (dc === 1 || dc === -1)) || (dc === 0 && (dr === 1 || dr === -1))'],
  ['a slant is a direction', '(dr === 0 && (dc === 1 || dc === -1)) || (dc === 0 && (dr === 1 || dr === -1))', '(dr === 0 || dc === 0 || dr === dc)'],
  ['two steps are a direction', '(dc === 0 && (dr === 1 || dr === -1))', '(dc === 0 && (dr === 1 || dr === -1 || dr === 2))'],
  ['a fraction is a direction', '(dr === 0 && (dc === 1 || dc === -1))', '(dr === 0 && Math.abs(dc) > 0 && Math.abs(dc) <= 1)'],
  ['above the board is a tile', 'if (r < 0 || r >= n || c < 0 || c >= n) return -1;', 'if (r >= n || c < 0 || c >= n) return -1;'],
  ['below the board is a tile', 'if (r < 0 || r >= n || c < 0 || c >= n) return -1;', 'if (r < 0 || c < 0 || c >= n) return -1;'],
  ['left of the board is a tile', 'if (r < 0 || r >= n || c < 0 || c >= n) return -1;', 'if (r < 0 || r >= n || c >= n) return -1;'],
  ['right of the board is a tile', 'if (r < 0 || r >= n || c < 0 || c >= n) return -1;', 'if (r < 0 || r >= n || c < 0) return -1;'],
  ['the place is not worked out', '    return r * n + c;\n  };', '    return r * n + c + 1;\n  };'],

  ['a text is a list', 'if (n !== Math.floor(n) || n < 2 || !Array.isArray(cells) || cells.length !== n * n) return false;', 'if (n !== Math.floor(n) || n < 2 || !cells || cells.length !== n * n) return false;'],
  ['a size with a fraction is a size', 'if (n !== Math.floor(n) || n < 2 ||', 'if (n < 2 ||'],
  ['a board of one place is a board', 'n < 2 ||', 'n < 1 ||'],
  ['any length is a board', ' || cells.length !== n * n) return false;', ') return false;'],
  ['a tile past the last is a tile', 'v < 0 || v >= n * n || seen[v]', 'v < 0 || v > n * n || seen[v]'],
  ['a tile below zero is a tile', 'v < 0 || v >= n * n || seen[v]', 'v < -1 || v >= n * n || seen[v]'],
  ['a tile twice is fine', 'v < 0 || v >= n * n || seen[v]', 'v < 0 || v >= n * n'],
  ['a fraction is a tile', 'if (v !== Math.floor(v) || v < 0', 'if (v < 0'],
  ['the empty place is in the count', 'if (cells[i] && cells[j] && cells[i] > cells[j]) inv++;', 'if (cells[i] > cells[j]) inv++;'],
  ['the tiles in order are counted', 'cells[i] > cells[j]) inv++;', 'cells[i] < cells[j]) inv++;'],
  ['an odd board needs an odd count', 'if (n % 2) return inv % 2 === 0;', 'if (n % 2) return inv % 2 === 1;'],
  ['an even board counts the wrong row', '(inv + n - Math.floor(b / n)) % 2 === 1;', '(inv + n - 1 - Math.floor(b / n)) % 2 === 1;'],
  ['an even board needs an even count', '(inv + n - Math.floor(b / n)) % 2 === 1;', '(inv + n - Math.floor(b / n)) % 2 === 0;'],
  ['an even board ignores the row', '(inv + n - Math.floor(b / n)) % 2 === 1;', 'inv % 2 === 0;'],
  ['every board of four can be solved', 'return (inv + n - Math.floor(b / n)) % 2 === 1;', 'return true;'],

  ['any level is the board of fifteen', 'var lv = level === 1 ? 1 : 0,', 'var lv = level ? 1 : 0,'],
  ['the board of fifteen is level 0', 'var lv = level === 1 ? 1 : 0,', 'var lv = level === 1 ? 0 : 0,'],
  ['the random of another seed', 'rnd = G.rng(seed)', 'rnd = G.rng(1)'],
  ['the seed is not kept', '{ seed: seed, level: lv,', '{ seed: 0, level: lv,'],
  ['the level is not kept', 'level: lv, n: n,', 'level: 0, n: n,'],
  ['the size is not kept', 'level: lv, n: n,', 'level: lv, n: 3,'],
  ['a new game has a slide played', 'moves: 0, won: false, ev: [] };', 'moves: 1, won: false, ev: [] };'],
  ['a new game is won', 'moves: 0, won: false, ev: [] };', 'moves: 0, won: true, ev: [] };'],
  ['a new game has a word told', 'moves: 0, won: false, ev: [] };', "moves: 0, won: false, ev: ['move'] };"],
  ['the walk starts from a board that is not solved', 'cells: OR.goal(n), moves: 0,', 'cells: OR.goal(n).reverse(), moves: 0,'],
  ['the walk may go straight back', '      if (prev >= 0) c.splice(c.indexOf(prev), 1);\n', ''],
  ['the walk leaves out the wrong place', '      prev = b;\n', '      prev = k;\n'],
  ['the walk takes the last place', 'k = c[Math.floor(rnd() * c.length)];', 'k = c[c.length - 1];'],
  ['the walk rounds up', 'k = c[Math.floor(rnd() * c.length)];', 'k = c[Math.min(c.length - 1, Math.round(rnd() * c.length))];'],
  ['the walk only goes up or down', 'k = c[Math.floor(rnd() * c.length)];', 'k = c[Math.floor(rnd() * 2) % c.length];'],
  ['the walk stops a slide early', 'if (steps >= OR.WALK[lv] &&', 'if (steps > OR.WALK[lv] &&'],
  ['the walk stops a slide late', 'if (steps >= OR.WALK[lv] &&', 'if (steps >= OR.WALK[lv] + 1 &&'],
  ['the walk stops anywhere near', 'OR.manhattan(s) >= OR.FAR[lv]) break;', 'OR.manhattan(s) > OR.FAR[lv]) break;'],
  ['the walk stops while it is near', 'OR.manhattan(s) >= OR.FAR[lv]) break;', 'OR.manhattan(s) >= OR.FAR[lv] - 1) break;'],
  ['the walk never stops by the distance', 'OR.manhattan(s) >= OR.FAR[lv]) break;', 'false) break;'],
  ['the walk ends with the cap too early', 'while (steps < OR.CAP) {', 'while (steps < OR.CAP - 1) {'],
  ['the walk has no cap', 'while (steps < OR.CAP) {', 'while (steps < 4000) {'],
  ['a solved board is kept', '    if (OR.solved(s)) {\n      b = s.cells.indexOf(0);', '    if (false) {\n      b = s.cells.indexOf(0);'],
  ['the extra slide goes the wrong way', 'i = around(n, b)[0];', 'i = around(n, b)[1];'],
  ['the extra slide is not made', '      s.cells[b] = s.cells[i];\n      s.cells[i] = 0;\n    }\n    return s;', '      s.cells[i] = 0;\n    }\n    return s;'],

  ['the record is one more', 's.won ? s.moves : 0', 's.won ? s.moves + 1 : 0'],
  ['a board that is not won has a record', 's.won ? s.moves : 0', 's.moves'],
  ['a win is always one', 's.won ? s.moves : 0', 's.won ? 1 : 0']
];

const total = S.run(battery, BREAKS, 90);
S.purity();
console.log('checks in the real run: ' + total);
S.end();
