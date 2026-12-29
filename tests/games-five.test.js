/* tests/games-five.test.js (1.26.0): the rules and the computer of «خمسة في صف» (assets/www/games-five-core.js), as numbers, in node. Three parts:
   1) the real file: the numbers, the 140 lines of five, the start, the moves and the turns, every five on every line for both sides, fours that do not win, longer rows, crossing rows, rows that
      would only be rows if the board wrapped round, a win on the last cell, the draw, the value of a position (against a second count written here), and the computer: it completes a five, stops a
      five, plays the middle first, picks as described at each level (against a second, slow search written here from the description) and wins against the level below it
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-five-core.js', 'five');

const N = 9, NN = 81, LEN = 5, MID = 40;
const V = [0, 1, 10, 100, 1000, 100000], WIN = 1000000, SLIP = 0.3, PICK = 5;
const LEVELS = [{ depth: 1, breadth: 99, slip: true }, { depth: 2, breadth: 10, slip: false }, { depth: 4, breadth: 8, slip: false }];

/* the lines of five written out a second time, and for each cell by a different count (the place of the cell inside the line) */
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
const WINS = [];
DIRS.forEach(d => { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const er = r + d[0] * 4, ec = c + d[1] * 4; if (er < 0 || er >= N || ec < 0 || ec >= N) continue; const w = []; for (let k = 0; k < LEN; k++) w.push((r + d[0] * k) * N + c + d[1] * k); WINS.push(w); } });
const through = (r, c) => {
  let n = 0;
  for (let k = 0; k < LEN; k++) {
    if (c - k >= 0 && c - k + 4 < N) n++;
    if (r - k >= 0 && r - k + 4 < N) n++;
    if (r - k >= 0 && r - k + 4 < N && c - k >= 0 && c - k + 4 < N) n++;
    if (r - k >= 0 && r - k + 4 < N && c + k < N && c + k - 4 >= 0) n++;
  }
  return n;
};
const contrib = (a, b) => (a && b ? 0 : a ? V[a] : b ? -V[b] : 0);
const evalRef = cells => { let t = 0; for (const w of WINS) { let a = 0, b = 0; for (const i of w) { if (cells[i] === 1) a++; else if (cells[i] === 2) b++; } t += contrib(a, b); } return t; };
const sgn = p => (p === 1 ? 1 : -1);
const swap = cells => cells.map(x => (x === 1 ? 2 : x === 2 ? 1 : 0));
const lcg = seed => { let x = (seed >>> 0) || 1; return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; };

/* the computer written out a second time, slowly, from the description: every number is worked out from nothing, nothing is kept up to date and nothing is cut short */
const fivesRef = (cells, p) => {
  const out = [];
  for (const w of WINS) {
    let mine = 0, other = 0, e = -1;
    for (const i of w) { if (cells[i] === p) mine++; else if (cells[i] === 0) e = i; else other++; }
    if (mine === 4 && other === 0 && out.indexOf(e) < 0) out.push(e);
  }
  return out.sort((a, b) => a - b);
};
const nearRef = (cells, i) => { const r = Math.floor(i / N), k = i % N; for (let j = 0; j < NN; j++) if (cells[j] && j !== i && Math.abs(Math.floor(j / N) - r) <= 2 && Math.abs(j % N - k) <= 2) return true; return false; };
const deltaRef = (cells, i, p) => {
  let d = 0;
  for (const w of WINS) {
    if (w.indexOf(i) < 0) continue;
    let a = 0, b = 0; for (const j of w) { if (cells[j] === 1) a++; else if (cells[j] === 2) b++; }
    const before = contrib(a, b); if (p === 1) a++; else b++; d += contrib(a, b) - before;
  }
  return d;
};
const memo = {};
const cached = (key, f) => (key in memo ? memo[key] : (memo[key] = f()));
const candRef = (cells, p, breadth) => cached('c' + cells.join('') + p + '/' + breadth, () => {
  if (!cells.some(x => x)) return [{ i: MID, v: 0 }];
  const base = evalRef(cells), out = [];
  for (let i = 0; i < NN; i++) if (!cells[i] && nearRef(cells, i)) out.push({ i: i, v: sgn(p) * (base + deltaRef(cells, i, p)) });
  out.sort((a, b) => b.v - a.v || a.i - b.i);
  return out.slice(0, breadth);
});
const searchRef = (cells, p, depth, ply, br) => {
  const q = 3 - p;
  const theirs = fivesRef(cells, q);
  if (theirs.length > 1) return ply - WIN;
  if (depth === 0) return sgn(p) * evalRef(cells);
  const list = theirs.length ? [theirs[0]] : candRef(cells, p, br).map(x => x.i);
  let best = -Infinity;
  for (const i of list) { cells[i] = p; const v = -searchRef(cells, q, depth - 1, ply + 1, br); cells[i] = 0; if (v > best) best = v; }
  return best === -Infinity ? 0 : best;
};
/* the cells that tie for best at a level that looks ahead, in the order of the candidates */
const bestRef = (cells0, p, lv) => cached('b' + cells0.join('') + p + '/' + lv, () => {
  const cells = cells0.slice(), L = LEVELS[lv], list = candRef(cells, p, L.breadth);
  let best = -Infinity, set = [];
  for (const x of list) { cells[x.i] = p; const v = -searchRef(cells, 3 - p, L.depth - 1, 1, L.breadth); cells[x.i] = 0; if (v > best) { best = v; set = [x.i]; } else if (v === best) set.push(x.i); }
  return set;
});
/* the cell the computer plays when its random numbers are r1 and then r2 */
const expectAI = (cells, p, lv, r1, r2) => {
  const win = fivesRef(cells, p); if (win.length) return win[0];
  const stop = fivesRef(cells, 3 - p); if (stop.length) return stop[0];
  const L = LEVELS[lv], list = candRef(cells, p, L.breadth);
  if (list.length === 1) return list[0].i;
  if (L.slip) {
    if (r1 < SLIP) { const top = list.slice(0, PICK); return top[Math.floor(r2 * top.length)].i; }
    const ties = list.filter(x => x.v === list[0].v); return ties[Math.floor(r2 * ties.length)].i;
  }
  const set = bestRef(cells, p, lv); return set[Math.floor(r1 * set.length)];
};

/* positions from real games (made once with the real file, so that every breakage is asked about the same positions) */
const REAL = S.mk();
const POS = [];
for (let seed = 1; seed <= 60; seed++) {
  const s = REAL.create(seed, 1), plies = 4 + (seed * 7) % 37;
  while (!s.over && s.moves < plies) REAL.play(s, REAL.ai(s));
  if (!s.over) POS.push({ cells: s.cells.slice(), turn: s.turn, n: s.moves });
}
/* the full board without a five, written out: the first side (41 stones) on the zeros, the second (40) on the ones */
const PAT = [];
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) PAT.push((r + Math.floor(c / 2)) % 2);
const BOARD = PAT.map(x => (x === 0 ? 1 : 2));
/* boards with only a few cells left, where the search runs into the end of the game */
const NEARFULL = [2, 3, 4, 6].map((k, t) => {
  const rnd = lcg(100 + t), cells = BOARD.slice(); let left = 0;
  while (left < k) { const i = Math.floor(rnd() * NN); if (cells[i]) { cells[i] = 0; left++; } }
  return { cells: cells, turn: (NN - k) % 2 === 0 ? 1 : 2, n: NN - k };
});
const ALL = POS.concat(NEARFULL);
/* tactical positions, found by looking for the ones where a change in the search changes the move at level 2: a double four to be made or stopped, a loss that comes sooner or later,
   moves that are not among the first three, and the last of them with 3 cells left, so that the search runs into the end of the game (the rows are the board, 0 empty, 1 and 2 the sides) */
const TACT = [
  { turn: 1, rows: ['100000000', '020000000', '011120000', '000122221', '000210200', '000102000', '001000000', '000000000', '000000000'] },
  { turn: 2, rows: ['010000000', '002021220', '012222100', '012121020', '000112110', '000211112', '000012210', '021111220', '002221010'] },
  { turn: 2, rows: ['000000000', '000020100', '000211121', '000012100', '000012000', '000022000', '000002000', '000001000', '000000000'] },
  { turn: 1, rows: ['000000000', '000000020', '002000100', '000121000', '000012000', '000201100', '000000200', '000000000', '000000000'] },
  { turn: 2, rows: ['012012202', '020120110', '011211121', '012021200', '210211102', '021222120', '000102210', '000020100', '000010000'] },
  { turn: 1, rows: ['122211221', '221102212', '112211221', '221102111', '112011221', '221122112', '112211221', '221122212', '112211221'] }
].map(t => ({ cells: [].concat(...t.rows.map(r => r.split('').map(Number))), turn: t.turn, n: t.rows.join('').replace(/0/g, '').length }));

let runs = 0;
function battery(L, deep) {
  /* the first run is the real file and collects every failure; a run on a breakage stops at the first failed check */
  const mutant = runs++ > 0, c = S.counter(), ok0 = c.ok;
  const G = L.G, FV = G.five;
  const ok = (cond, msg) => { ok0(cond, msg); if (mutant && !cond) throw new Error(msg); };
  c.ok = ok;
  const J = JSON.stringify;
  const fresh = (lv, seed) => FV.create(seed === undefined ? 5 : seed, lv === undefined ? 1 : lv);
  const seq = a => { let i = 0; return () => a[i++ % a.length]; };
  const snap = s => J({ cells: s.cells, turn: s.turn, moves: s.moves, mv: s.mv, last: s.last, winner: s.winner, line: s.line, draw: s.draw, over: s.over, ev: s.ev, level: s.level, seed: s.seed, n: s.n });
  const board = (rows, turn, level) => {
    const s = fresh(level === undefined ? 1 : level);
    rows.forEach((row, r) => { for (let k = 0; k < N; k++) { const ch = row[k]; s.cells[r * N + k] = ch === 'X' ? 1 : ch === 'O' ? 2 : 0; } });
    s.turn = turn; s.moves = s.cells.filter(x => x).length; return s;
  };
  const withCells = (cells, turn, level) => { const s = fresh(level === undefined ? 1 : level); for (let i = 0; i < NN; i++) s.cells[i] = cells[i]; s.turn = turn; s.moves = cells.filter(x => x).length; return s; };
  const rig = (s, vals) => { const calls = { n: 0 }; let k = 0; s.rnd = () => { calls.n++; return vals[k++ % vals.length]; }; return calls; };
  const aiWith = (s, lv, vals, p) => { const calls = rig(s, vals); const i = FV.ai(s, lv, p); return { i: i, calls: calls.n }; };
  const sorted = a => a.slice().sort((x, y) => x - y);

  /* ---------- the numbers and the lines ---------- */
  c.ok(FV.N === 9 && FV.LEN === 5, 'the board is 9 by 9 and five in a row win');
  c.ok(J(FV.V) === J(V), 'a line is worth 0, 1, 10, 100, 1000 and 100000 with 0 to 5 stones');
  c.ok(FV.WIN === WIN && FV.SLIP === SLIP && FV.PICK === PICK && FV.NEAR === 2, 'a win is 1000000, the easy level slips 3 times in 10 over the best 5, and the search looks 2 cells round the stones');
  c.ok(J(FV.LEVELS) === J(LEVELS), 'the three levels: one move, two moves and four moves deep, keeping 99, 10 and 8 moves');
  c.ok(WINS.length === 140 && FV.WINDOWS === 140, 'there are 140 lines of five (45 across, 45 down, 25 and 25 on the slants)');
  for (let i = 0; i < NN; i++) {
    const n = WINS.filter(w => w.indexOf(i) >= 0).length, r = Math.floor(i / N), k = i % N;
    c.ok(n === through(r, k), 'the two counts of lines through cell ' + i + ' agree');
    c.ok(FV.windowsOf(i) === n, 'cell ' + i + ' is on ' + n + ' lines');
  }
  c.ok(FV.windowsOf(0) === 3 && FV.windowsOf(MID) === 20 && FV.windowsOf(4) === 8, 'a corner is on 3 lines, the middle on 20, the middle of an edge on 8');
  c.ok(FV.windowsOf(-1) === 0 && FV.windowsOf(81) === 0 && FV.windowsOf(1.5) === 0 && FV.windowsOf(NaN) === 0 && FV.windowsOf(undefined) === 0, 'a cell that is not on the board is on no line');

  /* ---------- the start ---------- */
  const s0 = fresh();
  c.ok(s0.n === 9 && s0.cells.length === 81 && s0.cells.every(x => x === 0), 'the board starts empty');
  c.ok(s0.turn === 1 && s0.moves === 0 && J(s0.mv) === '[0,0,0]' && s0.last === -1, 'the first side begins, with no moves');
  c.ok(s0.winner === 0 && J(s0.line) === '[]' && s0.draw === false && s0.over === false && J(s0.ev) === '[]', 'nobody has won, nothing is told');
  c.ok(fresh(0).level === 0 && fresh(2).level === 2 && fresh(1).level === 1, 'levels 0, 1 and 2 are kept');
  c.ok(fresh(7).level === 1 && fresh(-1).level === 1 && fresh(undefined).level === 1 && fresh('2').level === 1 && fresh(1.5).level === 1, 'any other level is 1');
  c.ok(FV.create(7).seed === 7 && FV.create(-1).seed === 4294967295 && FV.create(1.9).seed === 1 && FV.create(4294967299).seed === 3, 'the seed is a whole number from 0 up');
  const ra = FV.create(7).rnd, rb = FV.create(7).rnd, rc = FV.create(8).rnd;
  const va = [ra(), ra(), ra()], vb = [rb(), rb(), rb()], vc = [rc(), rc(), rc()];
  c.ok(J(va) === J(vb) && J(va) !== J(vc), 'the same seed gives the same random numbers, another seed other ones');
  { const g = G.rng(7); c.ok(J(va) === J([g(), g(), g()]), 'the random numbers are those of the seeded random of games-core.js'); }
  { const old = G.rng; G.rng = () => () => 0.25; let v; try { v = fresh().rnd(); } finally { G.rng = old; } c.ok(v === 0.25, 'the random number is asked for when the game is made'); }
  { const a = fresh(), b = fresh(); a.cells[3] = 1; a.mv[1] = 4; a.ev.push('x'); a.line.push(1); c.ok(b.cells[3] === 0 && b.mv[1] === 0 && b.ev.length === 0 && b.line.length === 0, 'two games share nothing'); }

  /* ---------- who may put a stone where ---------- */
  { const s = fresh(); s.cells[10] = 2;
    c.ok(FV.legal(s, 0) && FV.legal(s, 80) && FV.legal(s, 40), 'an empty cell may be played');
    c.ok(!FV.legal(s, 10), 'a cell with a stone may not');
    c.ok(!FV.legal(s, -1) && !FV.legal(s, 81) && !FV.legal(s, 1.5) && !FV.legal(s, NaN) && !FV.legal(s, '3') && !FV.legal(s, null) && !FV.legal(s, undefined) && !FV.legal(s, Infinity), 'a cell that is not a whole number on the board may not');
    s.over = true; c.ok(!FV.legal(s, 0), 'nothing may be played after the end'); }

  /* ---------- moves, turns and what is told ---------- */
  { const s = fresh();
    c.ok(FV.play(s, 40) === true, 'a legal move is made');
    c.ok(s.cells[40] === 1 && s.turn === 2 && s.moves === 1 && J(s.mv) === '[0,1,0]' && s.last === 40 && J(s.ev) === '["place"]' && !s.over, 'the first stone is the first side\'s, then it is the second side\'s turn');
    c.ok(FV.play(s, 41) === true && s.cells[41] === 2 && s.turn === 1 && s.moves === 2 && J(s.mv) === '[0,1,1]' && s.last === 41 && J(s.ev) === '["place","place"]', 'the second stone is the second side\'s');
    const before = snap(s);
    c.ok(FV.play(s, 40) === false && FV.play(s, -1) === false && FV.play(s, 81) === false && FV.play(s, 2.5) === false && FV.play(s, 'a') === false, 'a move that is not legal is refused');
    c.ok(snap(s) === before, 'a refused move changes nothing'); }

  /* ---------- a five on every line, for both sides, with the last stone anywhere on the line ---------- */
  WINS.forEach((w, wi) => [1, 2].forEach(p => w.forEach(last => {
    const s = fresh(); w.forEach(i => { if (i !== last) s.cells[i] = p; }); s.turn = p;
    const made = FV.play(s, last);
    c.ok(made && s.over && s.winner === p && J(s.line) === J(sorted(w)) && s.turn === p && !s.draw && s.last === last && J(s.ev) === '["place","win"]' && s.moves === 1 && s.mv[p] === 1, 'a five for side ' + p + ' on line ' + wi + ' with the last stone on ' + last);
  })));
  WINS.forEach((w, wi) => [1, 2].forEach(p => {
    const s = fresh(); for (let k = 0; k < 3; k++) s.cells[w[k]] = p; s.turn = p;
    FV.play(s, w[3]);
    c.ok(!s.over && s.winner === 0 && s.turn === 3 - p && J(s.line) === '[]' && J(s.ev) === '["place"]', 'four stones of side ' + p + ' on line ' + wi + ' do not win');
  }));
  { const s = fresh(); [37, 38, 39].forEach(i => { s.cells[i] = 1; }); s.cells[36] = 2; s.cells[41] = 2; s.turn = 1; FV.play(s, 40);
    c.ok(!s.over && s.winner === 0, 'four across with a stone of the other side at both ends do not win'); }
  /* longer rows win and the whole row is told */
  const longRow = (stones, put, expect, label, p) => {
    const s = fresh(); stones.forEach(i => { s.cells[i] = p || 1; }); s.turn = p || 1; FV.play(s, put);
    c.ok(s.over && s.winner === (p || 1) && J(s.line) === J(expect), label + ' (told: ' + J(s.line) + ')');
  };
  longRow([36, 37, 38, 39, 41], 40, [36, 37, 38, 39, 40, 41], 'six across wins with all six');
  longRow([36, 37, 38, 40, 41, 42], 39, [36, 37, 38, 39, 40, 41, 42], 'two threes joined by the last stone are seven');
  longRow([36, 37, 38, 39, 41, 42, 43, 44], 40, [36, 37, 38, 39, 40, 41, 42, 43, 44], 'nine across, the whole row');
  longRow([4, 13, 22, 31, 49], 40, [4, 13, 22, 31, 40, 49], 'six down wins with all six');
  longRow([0, 10, 20, 30, 50], 40, [0, 10, 20, 30, 40, 50], 'six on the slant down and right wins with all six');
  longRow([8, 16, 24, 32, 48], 40, [8, 16, 24, 32, 40, 48], 'six on the slant down and left wins with all six');
  longRow([36, 37, 38, 39, 41], 40, [36, 37, 38, 39, 40, 41], 'six across wins for the second side too', 2);
  /* rows that cross: both fives are told, a four across is not */
  { const s = fresh(); [36, 37, 38, 39, 4, 13, 22, 31].forEach(i => { s.cells[i] = 1; }); s.turn = 1; FV.play(s, 40);
    c.ok(s.over && J(s.line) === J([4, 13, 22, 31, 36, 37, 38, 39, 40]), 'two fives that cross are told together (' + J(s.line) + ')'); }
  { const s = fresh(); [36, 37, 38, 39, 13, 22, 31].forEach(i => { s.cells[i] = 1; }); s.turn = 1; FV.play(s, 40);
    c.ok(s.over && J(s.line) === J([36, 37, 38, 39, 40]), 'a four that crosses a five is not told (' + J(s.line) + ')'); }
  { const s = fresh(); [36, 37, 38, 39, 31, 22, 13, 49, 58].forEach(i => { s.cells[i] = 1; }); s.cells[40] = 0; s.turn = 1; FV.play(s, 40);
    c.ok(s.over && J(s.line) === J([13, 22, 31, 36, 37, 38, 39, 40, 49, 58]), 'a five across and a six down are told together (' + J(s.line) + ')'); }
  { const s = fresh(); [36, 37, 38, 39, 31, 22, 13, 49, 58].forEach(i => { s.cells[i] = 1; }); s.turn = 1; s.cells[40] = 2; FV.play(s, 41);
    c.ok(!s.over, 'a stone of the other side in the row stops it'); }
  /* a row of the other side does not count for this one */
  { const s = fresh(); [36, 37, 38, 39].forEach(i => { s.cells[i] = 2; }); s.turn = 1; FV.play(s, 40);
    c.ok(!s.over && s.winner === 0, 'a stone next to four of the other side is not a five'); }
  /* rows that would only be rows if the board wrapped round: five stones with the steps 1, 9, 10 and 8 that are no line do not win, whichever of the five is put down last */
  [1, 9, 10, 8].forEach(step => {
    for (let a = 0; a + 4 * step < NN; a++) {
      const cs = [0, 1, 2, 3, 4].map(k => a + k * step);
      if (WINS.some(w => w.every((x, k) => x === cs[k]))) continue;
      [1, 2].forEach(side => cs.forEach((last, at) => {
        const s = fresh(); cs.forEach(i => { if (i !== last) s.cells[i] = side; }); s.turn = side; FV.play(s, last);
        c.ok(!s.over, 'five cells ' + step + ' apart from cell ' + a + ' are no line and do not win (side ' + side + ', the ' + (at + 1) + '. put down last)');
      }));
    }
  });
  /* after a win nothing goes on */
  { const s = fresh(); [36, 37, 38, 39].forEach(i => { s.cells[i] = 1; }); s.turn = 1; FV.play(s, 40);
    const before = snap(s);
    c.ok(FV.play(s, 0) === false && FV.play(s, 41) === false, 'no move is made after a win');
    c.ok(snap(s) === before, 'nothing changes after a win');
    let any = false; for (let i = 0; i < NN; i++) if (FV.legal(s, i)) any = true; c.ok(!any, 'no cell is legal after a win'); }
  /* the last cell: a five wins, otherwise it is a draw */
  { const e = 4, cells = BOARD.slice(); [0, 1, 2, 3].forEach(i => { cells[i] = 1; }); cells[5] = 2; cells[e] = 0;
    const s = withCells(cells, 1); s.moves = 80; FV.play(s, e);
    c.ok(s.over && s.winner === 1 && !s.draw && J(s.line) === '[0,1,2,3,4]' && J(s.ev) === '["place","win"]' && s.moves === 81, 'a five on the last cell is a win and no draw'); }
  { const e = BOARD.indexOf(1), cells = BOARD.slice(); cells[e] = 0;
    const s = withCells(cells, 1); s.moves = 80; FV.play(s, e);
    c.ok(s.over && s.draw && s.winner === 0 && J(s.line) === '[]' && s.turn === 1 && J(s.ev) === '["place","draw"]' && s.moves === 81, 'a last cell with no five is a draw'); }
  { const e = BOARD.indexOf(1), cells = BOARD.slice(); cells[e] = 0;
    const s = withCells(cells, 1); s.moves = 79; FV.play(s, e);
    c.ok(!s.over && !s.draw && s.moves === 80 && s.turn === 2, 'the game is not a draw one move before the board is full'); }
  /* the whole board, move by move, with no five on the way: a draw */
  { const s = fresh(), xs = [], os = [];
    for (let i = 0; i < NN; i++) (BOARD[i] === 1 ? xs : os).push(i);
    c.ok(xs.length === 41 && os.length === 40 && !WINS.some(w => w.every(i => BOARD[i] === 1) || w.every(i => BOARD[i] === 2)), 'the board of the test has 41 and 40 stones and no five');
    let all = true, early = false;
    for (let m = 0; m < NN; m++) { const i = m % 2 === 0 ? xs[m / 2] : os[(m - 1) / 2]; if (!FV.play(s, i)) all = false; if (m < NN - 1 && s.over) early = true; }
    c.ok(all && !early, 'all 81 moves are made and the game goes on until the last');
    c.ok(s.over && s.draw && s.winner === 0 && J(s.line) === '[]' && s.moves === 81 && J(s.mv) === '[0,41,40]' && s.last === xs[40], 'a full board with no five is a draw (41 and 40 moves)');
    c.ok(J(s.ev.slice(-2)) === '["place","draw"]' && s.ev.filter(e => e === 'place').length === 81 && s.ev.indexOf('win') < 0, 'a place is told for every move and a draw at the end');
    c.ok(FV.result(s) === 'draw' && FV.score(s) === 0, 'the result is a draw and the score 0'); }

  /* ---------- the result and the score ---------- */
  { const s = fresh();
    c.ok(FV.result(s) === '' && FV.score(s) === 0, 'a game that goes on has no result and no score');
    s.winner = 1; s.over = true; s.mv = [0, 17, 16]; c.ok(FV.result(s) === 'first' && FV.score(s) === 17, 'a win of the first side: its moves are the score');
    s.winner = 2; c.ok(FV.result(s) === 'second' && FV.score(s) === 0, 'a win of the second side scores nothing');
    s.winner = 0; s.draw = true; c.ok(FV.result(s) === 'draw' && FV.score(s) === 0, 'a draw scores nothing'); }

  /* ---------- the value of a position ---------- */
  c.ok(FV.value(fresh().cells) === 0, 'an empty board is worth 0');
  { const a = fresh(); a.cells[MID] = 1; const b = fresh(); b.cells[MID] = 2; c.ok(FV.value(a.cells) === 20 && FV.value(b.cells) === -20, 'a stone in the middle is worth 20 to its side (one for each of 20 lines)'); }
  { const a = fresh(); a.cells[0] = 1; c.ok(FV.value(a.cells) === 3, 'a stone in a corner is worth 3'); }
  { const a = fresh(); a.cells[0] = 1; a.cells[1] = 1; c.ok(FV.value(a.cells) === 15, 'two stones next to each other in the corner row are worth 15'); }
  { const a = fresh(); a.cells[0] = 1; a.cells[4] = 2; c.ok(FV.value(a.cells) === evalRef(a.cells) && FV.value(a.cells) === 2 - 7, 'a line with a stone of both sides is worth nothing to either (a corner stone is on 3 lines and a stone in the middle of an edge on 8, one line is shared)'); }
  { const a = fresh(); [36, 37, 38, 39, 40].forEach(i => { a.cells[i] = 1; }); c.ok(FV.value(a.cells) === evalRef(a.cells) && FV.value(a.cells) >= V[5], 'a five is worth the most'); }
  { const rnd = lcg(11); let allSame = true, allNeg = true;
    for (let t = 0; t < 120; t++) {
      const cells = []; const dens = 0.05 + rnd() * 0.6;
      for (let i = 0; i < NN; i++) cells.push(rnd() < dens ? (rnd() < 0.5 ? 1 : 2) : 0);
      const v = FV.value(cells);
      if (v !== evalRef(cells)) allSame = false;
      if (FV.value(swap(cells)) !== -v) allNeg = false;
    }
    c.ok(allSame, 'the value of 120 boards is the count of the lines worked out a second time');
    c.ok(allNeg, 'the value with the two sides swapped is the same with the sign changed'); }
  { const cells = fresh().cells, before = J(cells); FV.value(cells); c.ok(J(cells) === before, 'working out a value does not change the board'); }

  /* ---------- what the computer sees: the cells that would complete a five, and the cells it looks at ---------- */
  const rows = {
    w1: ['.........', '....X....', '....X....', '....X....', '....X....', '.........', '.........', '.....XXXX', '.........'],
    b1: ['.........', '.........', '.........', '..OXXXX..', '.........', '.........', '.........', '.........', '.........'],
    d1: ['.........', '.OOOO....', '.........', '..XXXX...', '.........', '.........', '.........', '.........', '.........'],
    k1: ['.........', '.........', '.........', 'OXXXXO...', '.........', '.........', '.........', '.........', '.........'],
    dup: ['.........', '.........', '.........', 'XXXX.X...', '.........', '.........', '.........', '.........', '.........'],
    cross: ['....X....', '....X....', '....X....', '....X....', 'XXXX.....', '.........', '.........', '.........', '.........'],
    one: ['.........', '.........', '.........', '.........', '....X....', '.........', '.........', '.........', '.........']
  };
  const cellsOf = r => board(r, 1).cells;
  { const f = (name, p) => J(FV.fives(cellsOf(rows[name]), p));
    c.ok(f('w1', 1) === '[4,49,67]' && f('w1', 2) === '[]', 'a vertical four open at both ends and a row four give three cells, lowest first, each once');
    c.ok(f('b1', 1) === '[34]' && f('b1', 2) === '[]', 'a four with a stone of the other side at one end gives the one cell at the other');
    c.ok(f('d1', 1) === '[28,33]' && f('d1', 2) === '[9,14]', 'both sides\' fours give their own cells');
    c.ok(f('k1', 1) === '[]' && f('k1', 2) === '[]', 'a four with a stone of the other side at both ends gives no cell');
    c.ok(f('dup', 1) === '[31]', 'a cell that completes two lines is given once');
    c.ok(f('cross', 1) === '[40]' && f('cross', 2) === '[]', 'a cell that completes a row and a column is given once');
    c.ok(f('one', 1) === '[]' && FV.fives(fresh().cells, 1).length === 0, 'one stone, or none, threatens nothing'); }
  { let fine = true, which = '';
    ALL.forEach((p, k) => [1, 2].forEach(side => { if (J(FV.fives(p.cells, side)) !== J(fivesRef(p.cells, side))) { fine = false; if (!which) which = 'position ' + k + ' side ' + side; } }));
    c.ok(fine, 'the cells that complete a five are those of the second count in ' + ALL.length + ' positions and both sides (first miss: ' + which + ')'); }
  { const e = FV.candidates(fresh().cells, 1), e2 = FV.candidates(fresh().cells, 2);
    c.ok(J(e) === '[{"i":40,"v":0}]' && J(e2) === '[{"i":40,"v":0}]', 'on an empty board the one cell to look at is the middle');
    const o = FV.candidates(cellsOf(rows.one), 1);
    c.ok(o.length === 24 && o.every(x => x.i !== MID) && J(o.map(x => x.i).sort((a, b) => a - b)) === J([...Array(NN).keys()].filter(i => i !== MID && Math.abs(Math.floor(i / N) - 4) <= 2 && Math.abs(i % N - 4) <= 2)), 'round one stone the cells to look at are the 24 within 2 of it'); }
  { let fine = true, which = '';
    ALL.forEach((p, k) => [1, 2].forEach(side => {
      const got = FV.candidates(p.cells, side), want = candRef(p.cells, side, 99);
      if (J(got) !== J(want)) { fine = false; if (!which) which = 'position ' + k + ' side ' + side + ': ' + J(got.slice(0, 3)) + ' and ' + J(want.slice(0, 3)); }
    }));
    c.ok(fine, 'the cells to look at, their order and their values are those of the second count in ' + ALL.length + ' positions and both sides (first miss: ' + which + ')'); }
  { let fine = true, which = '';
    ALL.slice(0, 40).forEach((p, k) => [1, 2].forEach(side => {
      const before = J(p.cells), got = FV.candidates(p.cells, side, 7), all = candRef(p.cells, side, 99);
      if (J(got) !== J(all.slice(0, 7)) || J(FV.candidates(p.cells, side, 1)) !== J(all.slice(0, 1)) || J(p.cells) !== before) { fine = false; if (!which) which = 'position ' + k; }
    }));
    c.ok(fine, 'a breadth keeps the best cells only, and the board is left alone (first miss: ' + which + ')'); }
  { let fine = true, which = '';
    ALL.slice(0, 14).forEach((p, k) => [1, 2].forEach(side => FV.candidates(p.cells, side).forEach(x => {
      const cells = p.cells.slice(); cells[x.i] = side;
      if (x.v !== sgn(side) * evalRef(cells) || p.cells[x.i] !== 0) { fine = false; if (!which) which = 'position ' + k + ' cell ' + x.i; }
    })));
    c.ok(fine, 'the value of a cell is the whole board\'s value with its stone, from the side\'s point of view (first miss: ' + which + ')'); }

  /* ---------- the computer: five, stop, middle ---------- */
  const forLevels = f => [0, 1, 2].forEach(lv => f(lv));
  forLevels(lv => {
    [1, 2].forEach(p => { const r = aiWith(fresh(lv), lv, [0.5, 0.5], p); c.ok(r.i === MID && r.calls === 0, 'level ' + lv + ' plays the middle first for side ' + p + ' without a random number'); });
    const W1 = rows.w1;
    const w1 = board(W1, 1, lv); const r1 = aiWith(w1, lv, [0.5, 0.5]);
    c.ok(r1.i === 4 && r1.calls === 0, 'level ' + lv + ' completes a five when it can, at the lowest cell of three (' + r1.i + ')');
    const b1 = board(rows.b1, 2, lv); const r2 = aiWith(b1, lv, [0.5, 0.5]);
    c.ok(r2.i === 34 && r2.calls === 0, 'level ' + lv + ' stops a four that is open at one end (' + r2.i + ')');
    const D1 = rows.d1;
    const d1 = board(D1, 2, lv); const r3 = aiWith(d1, lv, [0.5, 0.5]);
    c.ok(r3.i === 9 && r3.calls === 0, 'level ' + lv + ' completes its own five before it stops the other (' + r3.i + ')');
    const d2 = board(D1, 1, lv); const r4 = aiWith(d2, lv, [0.5, 0.5]);
    c.ok(r4.i === 28 && r4.calls === 0, 'and the other side, with the same two fours, completes its own at the lowest cell (' + r4.i + ')');
    const O1 = ['.........', '.........', '.........', '..XXXX...', '.........', '.........', '.........', '.........', '.........'];
    const o1 = board(O1, 2, lv); const r5 = aiWith(o1, lv, [0.5, 0.5]);
    c.ok(r5.i === 28 && r5.calls === 0, 'level ' + lv + ' stops an open four at the lowest of its two cells (' + r5.i + ')');
    [1, 2].forEach(p => { const k1 = board(rows.k1, p, lv); const r6 = aiWith(k1, lv, [0.5, 0.5]);
      c.ok(r6.i >= 0 && r6.i < NN && FV.legal(k1, r6.i) && (lv === 2 || r6.i === expectAI(k1.cells, p, lv, 0.5, 0.5)), 'level ' + lv + ' does not mistake a four with a stone of the other side at both ends for a threat (side ' + p + ', played ' + r6.i + ')'); });
    const ov = board(W1, 1, lv); ov.over = true;
    c.ok(FV.ai(ov, lv) === -1, 'level ' + lv + ' plays nothing after the end');
    const one = withCells(BOARD, 1, lv); one.cells[17] = 0; one.moves = 80; one.turn = BOARD[17] === 1 ? 1 : 2;
    const r7 = aiWith(one, lv, [0.5, 0.5]);
    c.ok(r7.i === 17 && r7.calls === 0, 'level ' + lv + ' takes the one cell that is left without a random number');
  });
  /* the other side's turn and the side asked for */
  { const s = board(rows.d1, 1, 1); const a = aiWith(s, 1, [0.5], 2); const b = aiWith(s, 1, [0.5]); const d = aiWith(s, 1, [0.5], 3); const e = aiWith(s, 1, [0.5], 0);
    c.ok(a.i === 9 && b.i === 28 && d.i === 28 && e.i === 28, 'the side to play is the one asked for, and the side whose turn it is when none is asked for'); }
  /* what the computer leaves alone */
  { let fine = true;
    POS.slice(0, 12).forEach(p => { forLevels(lv => { const s = withCells(p.cells, p.turn, lv); const before = snap(s); rig(s, [0.4, 0.4]); FV.ai(s, lv); if (snap(s) !== before) fine = false; }); });
    c.ok(fine, 'the computer changes nothing on the board, whose turn it is or anything told'); }
  { let fine = true;
    POS.forEach(p => { forLevels(lv => { const s = withCells(p.cells, p.turn, lv); rig(s, [0.4, 0.4]); const i = FV.ai(s, lv); if (!FV.legal(s, i)) fine = false; }); });
    c.ok(fine, 'the computer plays a cell that may be played, in ' + POS.length + ' positions at each level'); }
  c.ok(POS.length >= 40, 'there are at least 40 positions from real games to ask about (' + POS.length + ')');
  c.ok(TACT.length === 6 && TACT.every(p => {
    const ones = p.cells.filter(v => v === 1).length, twos = p.cells.filter(v => v === 2).length;
    return p.cells.length === NN && ones + twos === p.n && p.turn === (ones === twos ? 1 : 2) && !WINS.some(w => p.cells[w[0]] && w.every(i => p.cells[i] === p.cells[w[0]]))
      && fivesRef(p.cells, 1).length === 0 && fivesRef(p.cells, 2).length === 0;
  }), 'the tactical positions are 6 boards with no five, no five to make or to stop, and the side to play is the one with the fewer stones (or the first)');

  /* ---------- the computer: how many random numbers, and what it does with them ---------- */
  { let fine = true, which = '';
    POS.forEach((p, k) => {
      const win = fivesRef(p.cells, p.turn).length, stop = fivesRef(p.cells, 3 - p.turn).length;
      forLevels(lv => { const s = withCells(p.cells, p.turn, lv); const r = aiWith(s, lv, [0.5, 0.5]); const want = (win || stop) ? 0 : (lv === 0 ? 2 : 1); if (r.calls !== want) { fine = false; which = 'position ' + k + ' level ' + lv + ' used ' + r.calls + ' not ' + want; } });
    });
    c.ok(fine, 'the easy level uses two random numbers (slip, pick), the others one (the tie), none when a five is made or stopped: ' + which); }
  /* the easy level against the list of the best moves by value */
  { let fine = true, which = '';
    const combos = [[0.1, 0], [0.1, 0.999], [0.1, 0.45], [0.1, 0.2], [0.29999, 0.6], [0.3, 0], [0.3, 0.999], [0.5, 0], [0.5, 0.999], [0.5, 0.5], [0.99, 0.1]];
    POS.forEach((p, k) => combos.forEach(cb => {
      const s = withCells(p.cells, p.turn, 0); const got = aiWith(s, 0, cb).i, want = expectAI(p.cells, p.turn, 0, cb[0], cb[1]);
      if (got !== want) { fine = false; if (!which) which = 'position ' + k + ' with ' + cb + ': ' + got + ' not ' + want; }
    }));
    c.ok(fine, 'the easy level plays what the description says in ' + POS.length + ' positions and ' + combos.length + ' pairs of random numbers (first: ' + which + ')'); }
  /* the same one stone: the cells round it tie, the top five are the nearest ones */
  { const s = board(['.........', '.........', '.........', '.........', '....X....', '.........', '.........', '.........', '.........'], 2, 0);
    const list = candRef(s.cells, 2, 99);
    c.ok(list.length === 24 && list.every((x, k) => k === 0 || list[k - 1].v >= x.v), 'one stone in the middle has 24 cells within 2, best first');
    const first = aiWith(withCells(s.cells, 2, 0), 0, [0.5, 0]).i, last = aiWith(withCells(s.cells, 2, 0), 0, [0.5, 0.999]).i;
    const ties = list.filter(x => x.v === list[0].v);
    c.ok(ties.length >= 2 && first === ties[0].i && last === ties[ties.length - 1].i, 'the easy level picks among cells of the same value by the random number (' + first + ' and ' + last + ' of ' + ties.map(x => x.i) + ')');
    const sl = [0, 0.2, 0.4, 0.6, 0.8, 0.999].map(r2 => aiWith(withCells(s.cells, 2, 0), 0, [0.1, r2]).i);
    c.ok(J(sl) === J([0, 0.2, 0.4, 0.6, 0.8, 0.999].map(r2 => list[Math.floor(r2 * 5)].i)), 'a slip takes one of the best five by the second random number (' + sl + ')'); }
  /* the levels that look ahead: ties by one random number, the whole set of best moves */
  { let fine = true, which = '';
    ALL.forEach((p, k) => [0, 0.999, 0.5].forEach(r1 => {
      const s = withCells(p.cells, p.turn, 1); const got = aiWith(s, 1, [r1, 0]).i, want = expectAI(p.cells, p.turn, 1, r1, 0);
      if (got !== want) { fine = false; if (!which) which = 'position ' + k + ' with ' + r1 + ': ' + got + ' not ' + want; }
    }));
    c.ok(fine, 'level 1 plays what the description says in ' + ALL.length + ' positions, some with only a few cells left (first: ' + which + ')'); }
  /* the two sides are treated alike: a board with the colours swapped and the other side to play gives the same cell */
  { let fine = true, which = '';
    POS.forEach((p, k) => [0, 1].forEach(lv => [[0.5, 0], [0.5, 0.999], [0.1, 0.7]].forEach(cb => {
      const a = aiWith(withCells(p.cells, p.turn, lv), lv, cb).i, b = aiWith(withCells(swap(p.cells), 3 - p.turn, lv), lv, cb).i;
      if (a !== b) { fine = false; if (!which) which = 'position ' + k + ' level ' + lv + ': ' + a + ' and ' + b; }
    })));
    c.ok(fine, 'with the colours swapped the computer plays the same cell (first difference: ' + which + ')'); }
  /* the level asked for, and the level of the game */
  { let found = null;
    for (const p of POS) {
      if (fivesRef(p.cells, p.turn).length || fivesRef(p.cells, 3 - p.turn).length) continue;
      const e0 = expectAI(p.cells, p.turn, 0, 0.5, 0), e1 = expectAI(p.cells, p.turn, 1, 0.5, 0);
      if (e0 !== e1) { found = { p: p, e0: e0, e1: e1 }; break; }
    }
    c.ok(found !== null, 'there is a position where level 0 and level 1 play different cells');
    if (found) {
      const mk = lv => withCells(found.p.cells, found.p.turn, lv);
      c.ok(aiWith(mk(0), undefined, [0.5, 0]).i === found.e0 && aiWith(mk(1), undefined, [0.5, 0]).i === found.e1, 'with no level asked for, the level of the game is used');
      c.ok(aiWith(mk(2), 0, [0.5, 0]).i === found.e0 && aiWith(mk(2), 1, [0.5, 0]).i === found.e1 && aiWith(mk(0), 1, [0.5, 0]).i === found.e1 && aiWith(mk(1), 0, [0.5, 0]).i === found.e0, 'a level asked for (0 or 1) is used whatever the level of the game is');
      c.ok(aiWith(mk(0), 7, [0.5, 0]).i === found.e0 && aiWith(mk(1), 7, [0.5, 0]).i === found.e1 && aiWith(mk(0), -1, [0.5, 0]).i === found.e0 && aiWith(mk(1), '0', [0.5, 0]).i === found.e1 && aiWith(mk(0), null, [0.5, 0]).i === found.e0, 'a level that is not 0, 1 or 2 means the level of the game');
      const s2 = mk(2), a2 = aiWith(s2, 2, [0.5, 0]).i, b2 = aiWith(mk(2), undefined, [0.5, 0]).i, c2 = aiWith(mk(0), 2, [0.5, 0]).i;
      c.ok(a2 === b2 && a2 === c2, 'level 2 is the same whether it is asked for or the level of the game'); } }
  /* two games with the same seed and the same levels are the same game */
  { const play = (seed, a, b) => { const s = FV.create(seed, 1), out = []; while (!s.over) { const i = FV.ai(s, s.turn === 1 ? a : b); out.push(i); FV.play(s, i); } return J(out); };
    c.ok(play(3, 0, 0) === play(3, 0, 0) && play(4, 1, 0) === play(4, 1, 0), 'the same seed and the same levels give the same game');
    c.ok(play(3, 0, 0) !== play(4, 0, 0) || play(3, 0, 0) !== play(5, 0, 0) || play(3, 0, 0) !== play(6, 0, 0), 'another seed gives another game at the easy level'); }

  /* ---------- slow checks ---------- */
  if (deep) {
    /* level 2 against the slow search, in the positions that have a number of stones where it matters */
    { let n = 0, fine = true, which = '';
      for (let k = 0; k < POS.length && n < 7; k++) {
        const p = POS[k];
        if (p.n < 8 || fivesRef(p.cells, p.turn).length || fivesRef(p.cells, 3 - p.turn).length) continue;
        n++;
        [0, 0.999].forEach(r1 => { const got = aiWith(withCells(p.cells, p.turn, 2), 2, [r1, 0]).i, want = expectAI(p.cells, p.turn, 2, r1, 0); if (got !== want) { fine = false; if (!which) which = 'position ' + k + ' with ' + r1 + ': ' + got + ' not ' + want; } });
      }
      c.ok(n === 7 && fine, 'level 2 plays what the description says in 7 positions (first: ' + which + ')'); }
    /* level 2 in the tactical positions, at both ends of the random number */
    { let fine = true, which = '';
      TACT.forEach((p, k) => [0, 0.999].forEach(r1 => {
        const got = aiWith(withCells(p.cells, p.turn, 2), 2, [r1, 0]).i, want = expectAI(p.cells, p.turn, 2, r1, 0);
        if (got !== want) { fine = false; if (!which) which = 'position ' + k + ' with ' + r1 + ': ' + got + ' not ' + want; }
      }));
      c.ok(fine, 'level 2 plays what the description says in the ' + TACT.length + ' tactical positions (first: ' + which + ')'); }
    /* level 1 in every position: its own pick among the best moves of the slow search */
    { let fine = true, which = '';
      POS.forEach((p, k) => { const set = bestRef(p.cells, p.turn, 1); if (fivesRef(p.cells, p.turn).length || fivesRef(p.cells, 3 - p.turn).length) return; const got = aiWith(withCells(p.cells, p.turn, 1), 1, [0.7, 0]).i; if (set.indexOf(got) < 0) { fine = false; if (!which) which = 'position ' + k; } });
      c.ok(fine, 'level 1 plays one of the best moves of the slow search everywhere (first miss: ' + which + ')'); }
    /* whole games: every level wins against the one below */
    const game = (seed, lvFirst, lvSecond) => { const s = FV.create(seed, 1); let guard = 0; while (!s.over && guard++ < 100) { const i = FV.ai(s, s.turn === 1 ? lvFirst : lvSecond); if (!FV.play(s, i)) throw new Error('the computer played a cell that is not legal'); } return s; };
    const series = (a, b, n) => { let wa = 0, wb = 0, d = 0, long = false; for (let seed = 1; seed <= n; seed++) { const odd = seed % 2 === 1, s = odd ? game(seed, a, b) : game(seed, b, a); if (!s.over || s.moves > 81) long = true; const aw = odd ? s.winner === 1 : s.winner === 2, bw = odd ? s.winner === 2 : s.winner === 1; if (aw) wa++; else if (bw) wb++; else d++; } return { a: wa, b: wb, d: d, long: long }; };
    const r10 = series(1, 0, 20), r20 = series(2, 0, 20), r21 = series(2, 1, 20), r00 = series(0, 0, 20);
    c.ok(!r10.long && !r20.long && !r21.long && !r00.long, 'every game ends, with at most 81 moves');
    c.ok(r10.a >= 17 && r10.b <= 2, 'level 1 beats level 0 in at least 17 of 20 games, playing first and second (' + r10.a + ' to ' + r10.b + ')');
    c.ok(r20.a >= 17 && r20.b <= 2, 'level 2 beats level 0 in at least 17 of 20 games (' + r20.a + ' to ' + r20.b + ')');
    c.ok(r21.a >= 3 && r21.b <= 1, 'level 2 beats level 1 in some games and loses almost none (' + r21.a + ' to ' + r21.b + ')');
    c.ok(r00.a + r00.b + r00.d === 20 && r00.a >= 4 && r00.b >= 4, 'two games of the easy level are not always won by the same side (' + r00.a + ' to ' + r00.b + ')');
  }
  return c;
}

/* Not tried, because no game can tell them from the real file: the order of cells with the same value (the sort keeps equal items in order anyway), a five that the side to move could make
   inside the search (it never turns up there: the move that made it left the other side two fives to stop or one to stop, and ai plays a five it can make first), how many plies a certain
   loss is counted from (only the order of losses matters), and a full board counted as a win for the side that cannot move (every path ends in the same way at the depth that reaches it). */
const NL = '\n        ', I6 = '\n      ';
const BREAKS = [
  /* the numbers */
  ['the board is 8 wide', 'N: 9, LEN: 5,', 'N: 8, LEN: 5,'],
  ['six in a row are needed', 'N: 9, LEN: 5,', 'N: 9, LEN: 6,'],
  ['four in a row are enough', 'N: 9, LEN: 5,', 'N: 9, LEN: 4,'],
  ['the board has one cell fewer', 'NN = N * N,', 'NN = N * N - 1,'],
  ['three stones are worth as much as two', 'V: [0, 1, 10, 100, 1000, 100000]', 'V: [0, 1, 10, 10, 1000, 100000]'],
  ['a four is worth less', 'V: [0, 1, 10, 100, 1000, 100000]', 'V: [0, 1, 10, 100, 100, 100000]'],
  ['a five is worth less', 'V: [0, 1, 10, 100, 1000, 100000]', 'V: [0, 1, 10, 100, 1000, 10000]'],
  ['one stone is worth more', 'V: [0, 1, 10, 100, 1000, 100000]', 'V: [0, 2, 10, 100, 1000, 100000]'],
  ['a win is worth less', 'WIN: 1000000', 'WIN: 100000'],
  ['the easy level slips more', 'SLIP: 0.3', 'SLIP: 0.5'],
  ['a slip takes from fewer cells', 'PICK: 5', 'PICK: 3'],
  ['the search looks at cells 1 round the stones', 'NEAR: 2', 'NEAR: 1'],
  ['the easy level looks two moves deep', '{ depth: 1, breadth: 99, slip: true }', '{ depth: 2, breadth: 99, slip: true }'],
  ['the easy level does not slip', 'slip: true', 'slip: false'],
  ['level 1 looks one move only', '{ depth: 2, breadth: 10, slip: false }', '{ depth: 1, breadth: 10, slip: false }'],
  ['level 1 keeps fewer moves', '{ depth: 2, breadth: 10, slip: false }', '{ depth: 2, breadth: 5, slip: false }'],
  ['level 2 looks three moves', '{ depth: 4, breadth: 8, slip: false }', '{ depth: 3, breadth: 8, slip: false }'],
  ['level 2 keeps fewer moves', '{ depth: 4, breadth: 8, slip: false }', '{ depth: 4, breadth: 5, slip: false }'],
  /* the lines of five */
  ['no line on the slant down and left', '[[0, 1], [1, 0], [1, 1], [1, -1]]', '[[0, 1], [1, 0], [1, 1]]'],
  ['lines only across and down', '[[0, 1], [1, 0], [1, 1], [1, -1]]', '[[0, 1], [1, 0]]'],
  ['the two slants are the same', '[1, 1], [1, -1]]', '[1, 1], [1, 1]]'],
  ['lines run off the right edge', 'if (rr < 0 || rr >= N || cc < 0 || cc >= N) break;', 'if (rr < 0 || rr >= N || cc < 0) break;'],
  ['lines run off the bottom', 'if (rr < 0 || rr >= N || cc < 0 || cc >= N) break;', 'if (rr < 0 || cc < 0 || cc >= N) break;'],
  ['lines are cut short', 'if (w.length === LEN)', 'if (w.length >= LEN - 1)'],
  ['a cell does not know its lines', 'OF[w[k]].push(WINS.length);', ''],
  ['a cell knows the wrong lines', 'OF[w[k]].push(WINS.length);', 'OF[w[k]].push(WINS.length + 1);'],
  ['the cells near are 1 apart across', '<= FV.NEAR && Math.abs(j % N - i % N) <= FV.NEAR', '<= FV.NEAR && Math.abs(j % N - i % N) < FV.NEAR'],
  ['the cells near ignore the rows', 'Math.abs(Math.floor(j / N) - Math.floor(i / N)) <= FV.NEAR &&', 'true &&'],
  ['the cells near ignore the columns', '&& Math.abs(j % N - i % N) <= FV.NEAR', '&& true'],
  ['a cell that is not on the board is on a line', 'return OF[i] ? OF[i].length : 0;', 'return OF[i].length;'],
  /* the value of a position */
  ['a line with both sides is worth the difference', 'return a && b ? 0 : a ? V[a] : b ? -V[b] : 0;', 'return a && b ? V[a] - V[b] : a ? V[a] : b ? -V[b] : 0;'],
  ['the second side counts for the first', ': b ? -V[b] : 0;', ': b ? V[b] : 0;'],
  ['the sign of the side is wrong', 'return p === 1 ? 1 : -1;', 'return p === 1 ? -1 : 1;'],
  ['the value forgets the last line', 'for (w = 0; w < WINS.length; w++) {' + NL.slice(0, 7) + 'a = 0; b = 0;', 'for (w = 0; w < WINS.length - 1; w++) {' + NL.slice(0, 7) + 'a = 0; b = 0;'],
  ['the value counts empty cells for the second side', 'if (x === 1) a++; else if (x === 2) b++; }', 'if (x === 1) a++; else b++; }'],
  ['the value keeps only the last line', 't += contrib(a, b);', 't = contrib(a, b);'],
  /* the start */
  ['the seed is not made a whole number', 'seed: seed >>> 0,', 'seed: seed,'],
  ['every level is kept', 'level: level === 0 || level === 2 ? level : 1,', 'level: level,'],
  ['level 2 becomes level 1', 'level: level === 0 || level === 2 ? level : 1,', 'level: level === 0 ? level : 1,'],
  ['level 0 is the default', 'level === 2 ? level : 1,', 'level === 2 ? level : 0,'],
  ['the second side begins', 'cells: cells, turn: 1,', 'cells: cells, turn: 2,'],
  ['the last move starts at 0', 'last: -1,', 'last: 0,'],
  ['the counts have no second side', 'mv: [0, 0, 0],', 'mv: [0, 0],'],
  ['the random number is not seeded', 'rnd: G.rng(seed),', 'rnd: G.rng(1),'],
  ['the board has one cell fewer at the start', 'for (i = 0; i < NN; i++) cells.push(0);', 'for (i = 0; i < NN - 1; i++) cells.push(0);'],
  ['the game starts over', 'winner: 0, line: [], draw: false, over: false, ev: []', 'winner: 0, line: [], draw: false, over: true, ev: []'],
  ['the game starts a draw', 'winner: 0, line: [], draw: false, over: false, ev: []', 'winner: 0, line: [], draw: true, over: false, ev: []'],
  /* who may play where */
  ['a stone can be put on a stone', "typeof i === 'number' && s.cells[i] === 0; };", "typeof i === 'number'; };"],
  ['text is taken for a cell', "typeof i === 'number' && ", ''],
  ['moves are allowed after the end', 'return !s.over && typeof', 'return typeof'],
  /* the moves */
  ['a stone is not put down', 's.cells[i] = p; s.mv[p]++;', 's.mv[p]++;'],
  ['the stone is the other side\'s', 's.cells[i] = p; s.mv[p]++;', 's.cells[i] = 3 - p; s.mv[p]++;'],
  ['moves are not counted for the side', 's.mv[p]++; s.moves++;', 's.moves++;'],
  ['moves are not counted', 's.moves++; s.last = i;', 's.last = i;'],
  ['the last move is not kept', "s.last = i; s.ev.push('place');", "s.ev.push('place');"],
  ['a place is not told', "s.last = i; s.ev.push('place');", 's.last = i;'],
  ['the win goes to the other side', 's.winner = p; s.line = line;', 's.winner = 3 - p; s.line = line;'],
  ['the line is not kept', 's.winner = p; s.line = line; s.over = true;', 's.winner = p; s.over = true;'],
  ['a win does not end the game', "s.line = line; s.over = true; s.ev.push('win');", "s.line = line; s.ev.push('win');"],
  ['a win is not told', "s.over = true; s.ev.push('win'); }", 's.over = true; }'],
  ['a win passes the turn', 'if (line.length) { s.winner = p;', 'if (line.length) { s.turn = 3 - p; s.winner = p;'],
  ['the board is full one move early', 's.moves >= NN)', 's.moves >= NN - 1)'],
  ['the board is never full', 's.moves >= NN)', 's.moves > NN)'],
  ['a draw is not kept', 'else if (s.moves >= NN) { s.draw = true; s.over = true;', 'else if (s.moves >= NN) { s.over = true;'],
  ['a draw does not end the game', "{ s.draw = true; s.over = true; s.ev.push('draw'); }", "{ s.draw = true; s.ev.push('draw'); }"],
  ['a draw is not told', "s.over = true; s.ev.push('draw'); }", 's.over = true; }'],
  ['the turn does not pass', 'else s.turn = 3 - p;', 'else s.turn = p;'],
  ['a refused move is made', 'if (!FV.legal(s, i)) return false;', ''],
  ['a refused move changes the turn', 'if (!FV.legal(s, i)) return false;', 'if (!FV.legal(s, i)) { s.turn = 3 - s.turn; return false; }'],
  ['a move made is told as refused', 'else s.turn = 3 - p;' + '\n    return true;', 'else s.turn = 3 - p;' + '\n    return false;'],
  /* the rows */
  ['rows are looked for the same way twice', 'rr = Math.floor(i / N) - DIRS[d][0] * k; cc = i % N - DIRS[d][1] * k;', 'rr = Math.floor(i / N) + DIRS[d][0] * k; cc = i % N + DIRS[d][1] * k;'],
  ['the first way goes the wrong way across', 'cc = i % N - DIRS[d][1] * k;', 'cc = i % N + DIRS[d][1] * k;'],
  ['the first way goes the wrong way down', 'rr = Math.floor(i / N) - DIRS[d][0] * k;', 'rr = Math.floor(i / N) + DIRS[d][0] * k;'],
  ['the second way goes the wrong way across', 'cc = i % N + DIRS[d][1] * k;', 'cc = i % N - DIRS[d][1] * k;'],
  ['the second way goes the wrong way down', 'rr = Math.floor(i / N) + DIRS[d][0] * k;', 'rr = Math.floor(i / N) - DIRS[d][0] * k;'],
  ['a row runs round the right edge (first way)', 'cc = i % N - DIRS[d][1] * k;' + NL + 'if (rr < 0 || rr >= N || cc < 0 || cc >= N ||', 'cc = i % N - DIRS[d][1] * k;' + NL + 'if (rr < 0 || rr >= N || cc < 0 ||'],
  ['a row runs round the right edge (second way)', 'cc = i % N + DIRS[d][1] * k;' + NL + 'if (rr < 0 || rr >= N || cc < 0 || cc >= N ||', 'cc = i % N + DIRS[d][1] * k;' + NL + 'if (rr < 0 || rr >= N || cc < 0 ||'],
  ['a row runs round the left edge (first way)', 'cc = i % N - DIRS[d][1] * k;' + NL + 'if (rr < 0 || rr >= N || cc < 0 || cc >= N ||', 'cc = i % N - DIRS[d][1] * k;' + NL + 'if (rr < 0 || rr >= N || cc >= N ||'],
  ['a row runs round the left edge (second way)', 'cc = i % N + DIRS[d][1] * k;' + NL + 'if (rr < 0 || rr >= N || cc < 0 || cc >= N ||', 'cc = i % N + DIRS[d][1] * k;' + NL + 'if (rr < 0 || rr >= N || cc >= N ||'],
  ['stones of the other side are part of a row (first way)', 'cells[rr * N + cc] !== p) break;' + NL + 'run.unshift', 'cells[rr * N + cc] === 0) break;' + NL + 'run.unshift'],
  ['stones of the other side are part of a row (second way)', 'cells[rr * N + cc] !== p) break;' + NL + 'run.push', 'cells[rr * N + cc] === 0) break;' + NL + 'run.push'],
  ['empty cells are part of a row (first way)', 'cells[rr * N + cc] !== p) break;' + NL + 'run.unshift', 'false) break;' + NL + 'run.unshift'],
  ['the row does not start with the new stone', 'run = [i];', 'run = [];'],
  ['a row of six does not win', 'if (run.length >= LEN)', 'if (run.length === LEN)'],
  ['a row of five does not win', 'if (run.length >= LEN)', 'if (run.length > LEN)'],
  ['a row of four wins', 'if (run.length >= LEN)', 'if (run.length >= LEN - 1)'],
  ['a crossing cell is told twice', 'if (out.indexOf(run[k]) < 0) out.push(run[k]);', 'out.push(run[k]);'],
  ['only the last row is told', 'if (run.length >= LEN) for (k = 0; k < run.length; k++) if (out.indexOf(run[k]) < 0) out.push(run[k]);', 'if (run.length >= LEN) out = run.slice();'],
  ['the cells of a win are not in order', 'return out.sort(function (a, b) { return a - b; });' + '\n  }\n\n  FV.play', 'return out;' + '\n  }\n\n  FV.play'],
  /* the result and the score */
  ['the winner is the other side', "return s.winner === 1 ? 'first' : s.winner === 2 ? 'second' : s.draw ? 'draw' : '';", "return s.winner === 1 ? 'second' : s.winner === 2 ? 'first' : s.draw ? 'draw' : '';"],
  ['a draw has no result', "s.draw ? 'draw' : ''", "s.draw ? '' : ''"],
  ['the second side scores too', 'return s.winner === 1 ? s.mv[1] : 0;', 'return s.winner ? s.mv[s.winner] : 0;'],
  ['the score counts every move', 's.winner === 1 ? s.mv[1] : 0;', 's.winner === 1 ? s.moves : 0;'],
  ['a draw scores', 'return s.winner === 1 ? s.mv[1] : 0;', 'return s.winner === 1 || s.draw ? s.mv[1] : 0;'],
  /* what the computer keeps track of */
  ['stones are counted for the other side', 'if (cells[i] === 1) e.n1[OF[i][j]]++; else e.n2[OF[i][j]]++;', 'if (cells[i] === 1) e.n2[OF[i][j]]++; else e.n1[OF[i][j]]++;'],
  ['stones on the board are not near anything', 'for (j = 0; j < NB[i].length; j++) e.near[NB[i][j]]++;', ''],
  ['the value of the board is not worked out', 'e.E = FV.value(cells);', 'e.E = 0;'],
  ['the value of the board has the wrong sign', 'e.E = FV.value(cells);', 'e.E = -FV.value(cells);'],
  ['a stone put keeps the old value of its lines', 'w = list[k]; e.E -= contrib(e.n1[w], e.n2[w]);' + I6 + 'if (p === 1) e.n1[w]++;', 'w = list[k];' + I6 + 'if (p === 1) e.n1[w]++;'],
  ['a stone put is counted for the other side', 'if (p === 1) e.n1[w]++; else e.n2[w]++;', 'if (p === 1) e.n2[w]++; else e.n1[w]++;'],
  ['a stone put does not change the value', 'if (p === 1) e.n1[w]++; else e.n2[w]++;' + I6 + 'e.E += contrib(e.n1[w], e.n2[w]);', 'if (p === 1) e.n1[w]++; else e.n2[w]++;'],
  ['a stone put is not near anything', 'for (k = 0; k < nb.length; k++) e.near[nb[k]]++;', ''],
  ['a stone put is not on the board', '    e.cells[i] = p;' + '\n    for (k = 0; k < list.length; k++) {', '    for (k = 0; k < list.length; k++) {'],
  ['a stone taken stays on the board', '    e.cells[i] = 0;' + '\n    for (k = 0; k < list.length; k++) {', '    for (k = 0; k < list.length; k++) {'],
  ['a stone taken is taken from the other side', 'if (p === 1) e.n1[w]--; else e.n2[w]--;', 'if (p === 1) e.n2[w]--; else e.n1[w]--;'],
  ['a stone taken stays counted', 'if (p === 1) e.n1[w]--; else e.n2[w]--;', ''],
  ['a stone taken does not change the value', 'if (p === 1) e.n1[w]--; else e.n2[w]--;' + I6 + 'e.E += contrib(e.n1[w], e.n2[w]);', 'if (p === 1) e.n1[w]--; else e.n2[w]--;'],
  ['a stone taken keeps the old value of its lines', 'w = list[k]; e.E -= contrib(e.n1[w], e.n2[w]);' + I6 + 'if (p === 1) e.n1[w]--;', 'w = list[k];' + I6 + 'if (p === 1) e.n1[w]--;'],
  ['a stone taken is still near', 'for (k = 0; k < nb.length; k++) e.near[nb[k]]--;', ''],
  ['a stone taken makes cells near', 'e.near[nb[k]]--;', 'e.near[nb[k]]++;'],
  /* the fives */
  ['the sides are swapped in the fives', 'mine = p === 1 ? e.n1[w] : e.n2[w]; other = p === 1 ? e.n2[w] : e.n1[w];', 'mine = p === 1 ? e.n2[w] : e.n1[w]; other = p === 1 ? e.n1[w] : e.n2[w];'],
  ['three stones are a threat', 'if (mine === LEN - 1 && other === 0) {', 'if (mine === LEN - 2 && other === 0) {'],
  ['a four with a stone of the other side is a threat', 'if (mine === LEN - 1 && other === 0) {', 'if (mine === LEN - 1) {'],
  ['the cell is the one with a stone', 'if (e.cells[c] === 0) spot = c;', 'if (e.cells[c] !== 0) spot = c;'],
  ['a cell is given twice', 'if (out.indexOf(spot) < 0) out.push(spot);', 'out.push(spot);'],
  ['the cells of the fives are not in order', 'return out.sort(function (a, b) { return a - b; });' + '\n  }\n  /* the cells worth a look', 'return out;' + '\n  }\n  /* the cells worth a look'],
  /* the cells to look at */
  ['every empty cell is looked at', 'if (e.cells[i] === 0 && e.near[i] > 0) {', 'if (e.cells[i] === 0) {'],
  ['cells with a stone are looked at', 'if (e.cells[i] === 0 && e.near[i] > 0) {', 'if (e.near[i] > 0) {'],
  ['the value is not the side\'s', 'v = sgn(p) * e.E;', 'v = e.E;'],
  ['the value is taken before the stone', 'put(e, i, p); v = sgn(p) * e.E; take(e, i, p);', 'v = sgn(p) * e.E; put(e, i, p); take(e, i, p);'],
  ['the stone is not taken back', 'put(e, i, p); v = sgn(p) * e.E; take(e, i, p);', 'put(e, i, p); v = sgn(p) * e.E;'],
  ['no stones means no cells', 'if (!any) return [{ i: (NN - 1) / 2, v: 0 }];', 'if (!any) return [];'],
  ['the middle is between two cells', '(NN - 1) / 2', 'NN / 2'],
  ['the middle has a value', '[{ i: (NN - 1) / 2, v: 0 }]', '[{ i: (NN - 1) / 2, v: 1 }]'],
  ['stones are not found', 'if (e.cells[i]) any = true;', ''],
  ['the worst cell is first', 'return b.v - a.v || a.i - b.i;', 'return a.v - b.v || a.i - b.i;'],
  ['ties go to the highest cell', 'return b.v - a.v || a.i - b.i;', 'return b.v - a.v || b.i - a.i;'],
  ['the breadth is one more', 'return out.slice(0, breadth);', 'return out.slice(0, breadth + 1);'],
  ['the best cell is left out', 'return out.slice(0, breadth);', 'return out.slice(1, breadth);'],
  ['the breadth is not used', 'return out.slice(0, breadth);', 'return out;'],
  ['the fives are for the other side', 'FV.fives = function (cells, p) { return fives(engine(cells), p); };', 'FV.fives = function (cells, p) { return fives(engine(cells), 3 - p); };'],
  ['the cells to look at are for the other side', 'return moves(engine(cells), p, breadth || FV.LEVELS[0].breadth);', 'return moves(engine(cells), 3 - p, breadth || FV.LEVELS[0].breadth);'],
  ['no breadth means one cell', 'breadth || FV.LEVELS[0].breadth', 'breadth || 1'],
  ['a breadth is not used', 'breadth || FV.LEVELS[0].breadth', 'FV.LEVELS[0].breadth'],
  /* the search */
  ['two fives to stop are not seen', 'if (theirs.length > 1) return ply - FV.WIN;', '', 'deep'],
  ['one five to stop is taken for two', 'if (theirs.length > 1)', 'if (theirs.length > 0)'],
  ['three fives to stop are needed for a loss', 'if (theirs.length > 1)', 'if (theirs.length > 2)', 'deep'],
  ['a loss is the same however late', 'return ply - FV.WIN;', 'return -FV.WIN;', 'deep'],
  ['a loss that comes sooner is better', 'return ply - FV.WIN;', 'return -ply - FV.WIN;', 'deep'],
  ['a five to stop is not stopped', 'list = theirs.length ? [{ i: theirs[0], v: 0 }] : moves(e, p, br);', 'list = moves(e, p, br);', 'deep'],
  ['a five to stop is stopped even when there is none', 'list = theirs.length ? [{ i: theirs[0], v: 0 }] : moves(e, p, br);', 'list = [{ i: theirs[0], v: 0 }];'],
  ['the end of the search is for the wrong side', 'if (depth === 0) return sgn(p) * e.E;', 'if (depth === 0) return -sgn(p) * e.E;'],
  ['the end of the search is for the first side', 'if (depth === 0) return sgn(p) * e.E;', 'if (depth === 0) return e.E;'],
  ['the search does not change sides', 'v = -search(e, q, depth - 1, -beta, -alpha, ply + 1, br);', 'v = search(e, q, depth - 1, -beta, -alpha, ply + 1, br);'],
  ['the search does not take the stone back', 'v = -search(e, q, depth - 1, -beta, -alpha, ply + 1, br);' + I6 + 'take(e, i, p);', 'v = -search(e, q, depth - 1, -beta, -alpha, ply + 1, br);'],
  ['the search plays for the other side', 'put(e, i, p);' + I6 + 'v = -search(e, q, depth - 1', 'put(e, i, q);' + I6 + 'v = -search(e, q, depth - 1'],
  ['the search does not keep the best', 'if (v > best) best = v;', ''],
  ['the search keeps the worst', 'if (v > best) best = v;', 'if (v < best || best === -Infinity) best = v;'],
  ['the search looks at 99 moves', ': moves(e, p, br);', ': moves(e, p, 99);', 'deep'],
  ['the search looks at 3 moves', ': moves(e, p, br);', ': moves(e, p, 3);', 'deep'],
  ['a board with no cells left is not a draw', 'return best === -Infinity ? 0 : best;', 'return best;', 'deep'],
  ['the window is the wrong way round', '-beta, -alpha, ply + 1', '-alpha, -beta, ply + 1', 'deep'],
  ['the search stops after the first move', 'if (alpha >= beta) break;', 'break;', 'deep'],
  ['the search stops too soon', 'if (alpha >= beta) break;', 'if (alpha > beta - 1000) break;', 'deep'],
  /* the computer's move */
  ['the side to play is the one whose turn it is', 'me = p === 1 || p === 2 ? p : s.turn,', 'me = s.turn,'],
  ['the side to play must be asked for', 'me = p === 1 || p === 2 ? p : s.turn,', 'me = p,'],
  ['level 1 is the level of the game', 'level === 0 || level === 2 ? level : (level === 1 ? 1 : s.level)', 'level === 0 || level === 2 ? level : s.level'],
  ['the level of the game is always used', 'level === 0 || level === 2 ? level : (level === 1 ? 1 : s.level)', 's.level'],
  ['level 2 is not asked for', 'var lv = level === 0 || level === 2 ? level :', 'var lv = level === 0 ? level :'],
  ['level 1 is the level for every other level', '(level === 1 ? 1 : s.level)', '1'],
  ['the end is played on', 'if (s.over) return -1;', ''],
  ['a five is not completed', 'if (win.length) return win[0];', ''],
  ['a five is not stopped', 'if (stop.length) return stop[0];', ''],
  ['the highest cell completes the five', 'if (win.length) return win[0];', 'if (win.length) return win[win.length - 1];'],
  ['the highest cell stops the five', 'if (stop.length) return stop[0];', 'if (stop.length) return stop[stop.length - 1];'],
  ['a five is stopped before it is completed', 'if (win.length) return win[0];' + '\n    if (stop.length) return stop[0];', 'if (stop.length) return stop[0];' + '\n    if (win.length) return win[0];'],
  ['the fives are looked for the wrong way round', 'win = fives(e, me); stop = fives(e, q);', 'win = fives(e, q); stop = fives(e, me);'],
  ['the one cell left is not taken at once', 'if (list.length === 1) return list[0].i;', ''],
  ['two cells are taken at once', 'if (list.length === 1)', 'if (list.length <= 2)'],
  ['the easy level does not slip at all', 'if (L.slip) {', 'if (false) {'],
  ['every level slips', 'if (L.slip) {', 'if (L.slip || true) {'],
  ['a slip takes from the wrong cells', 'top = list.slice(0, FV.PICK);', 'top = list.slice(1, FV.PICK + 1);'],
  ['a slip takes from one more', 'top = list.slice(0, FV.PICK);', 'top = list.slice(0, FV.PICK + 1);'],
  ['a slip takes the best', 'top = list.slice(0, FV.PICK);', 'top = list.slice(0, 1);'],
  ['a slip is at the number', 'if (s.rnd() < FV.SLIP)', 'if (s.rnd() <= FV.SLIP)'],
  ['a slip is above the number', 'if (s.rnd() < FV.SLIP)', 'if (s.rnd() > FV.SLIP)'],
  ['a slip is always', 'if (s.rnd() < FV.SLIP)', 'if (s.rnd() < 1)'],
  ['a slip takes the best of five', 'return top[Math.floor(s.rnd() * top.length)].i;', 'return top[0].i;'],
  ['a slip takes the last of five', 'return top[Math.floor(s.rnd() * top.length)].i;', 'return top[top.length - 1].i;'],
  ['the easy level takes the first of the best', 'return ties[Math.floor(s.rnd() * ties.length)];' + '\n    }\n    best', 'return ties[0];' + '\n    }\n    best'],
  ['the easy level takes the last of the best', 'return ties[Math.floor(s.rnd() * ties.length)];' + '\n    }\n    best', 'return ties[ties.length - 1];' + '\n    }\n    best'],
  ['the easy level counts near values as the best', 'if (list[k].v === list[0].v) ties.push(list[k].i);', 'if (list[k].v >= list[0].v - 1) ties.push(list[k].i);'],
  ['the easy level takes the worst', 'if (list[k].v === list[0].v) ties.push(list[k].i);', 'if (list[k].v === list[list.length - 1].v) ties.push(list[k].i);'],
  ['the easy level has no ties', 'if (list[k].v === list[0].v) ties.push(list[k].i);', 'if (k === 0) ties.push(list[k].i);'],
  ['the levels that look ahead take the first of the best', 'return ties[Math.floor(s.rnd() * ties.length)];' + '\n  };', 'return ties[0];' + '\n  };'],
  ['the levels that look ahead take the last of the best', 'return ties[Math.floor(s.rnd() * ties.length)];' + '\n  };', 'return ties[ties.length - 1];' + '\n  };'],
  ['the move is not made before the search', 'put(e, i, me);' + I6 + 'v = -search(', 'v = -search('],
  ['the move is made for the other side', 'put(e, i, me);' + I6 + 'v = -search(', 'put(e, i, q);' + I6 + 'v = -search('],
  ['the move is not taken back', 'Infinity, Infinity, 1, L.breadth);' + I6 + 'take(e, i, me);', 'Infinity, Infinity, 1, L.breadth);'],
  ['the answer is searched for the same side', 'v = -search(e, q, L.depth - 1, -Infinity, Infinity, 1, L.breadth);', 'v = -search(e, me, L.depth - 1, -Infinity, Infinity, 1, L.breadth);'],
  ['the answer is not turned round', 'v = -search(e, q, L.depth - 1,', 'v = search(e, q, L.depth - 1,'],
  ['the search is one move too deep', 'search(e, q, L.depth - 1, -Infinity', 'search(e, q, L.depth, -Infinity'],
  ['the search is one move too shallow', 'search(e, q, L.depth - 1, -Infinity', 'search(e, q, L.depth - 2, -Infinity'],
  ['the search keeps 5 moves', 'Infinity, 1, L.breadth', 'Infinity, 1, 5', 'deep'],
  ['the first cells to look at are all of them', 'list = moves(e, me, L.breadth);', 'list = moves(e, me, 99);'],
  ['the first cells to look at are 3', 'list = moves(e, me, L.breadth);', 'list = moves(e, me, 3);'],
  ['the best is the last that is as good', 'if (v > best) { best = v; ties = [i]; } else if (v === best) ties.push(i);', 'if (v >= best) { best = v; ties = [i]; }'],
  ['the worst is taken', 'if (v > best) { best = v; ties = [i]; }', 'if (v < best || best === -Infinity) { best = v; ties = [i]; }'],
  ['ties are not kept', 'else if (v === best) ties.push(i);', ''],
  ['the first value is not kept', 'if (v > best) { best = v; ties = [i]; }', 'if (v > best) { best = v; }']
];

const n = S.run(battery, BREAKS, 1500);
S.purity();
S.end();
