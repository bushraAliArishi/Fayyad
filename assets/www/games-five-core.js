/* games-five-core.js (1.26.0): the rules of «خمسة في صف», five in a row, and the computer's play. Plain logic only: no page, no storage, no clock, and no random number except a seeded one.
   A board of 9 x 9. Two sides put one stone each turn, the first side begins; five stones or more in a straight line (across, down or on a slant) win, a full board is a draw.
   The computer sees the board as 140 windows of five cells (across, down and on both slants). A window with stones of one side only is worth more the more stones it has (V); a window with both
   sides in it is dead. The sum of the windows is the value of a position. Every level first completes a five if it can, then stops a five that the other side threatens; after that:
   level 0 plays the move that gains most at once, and sometimes (SLIP) one of the next best instead; level 1 looks at its move and the answer to it; level 2 looks two moves of each side ahead.
   The levels that look ahead keep to the few best moves at each step (the cells near the stones, best value first) and pick by chance only among moves of exactly the same value.
   s.ev lists place / win / draw for the screen. The same seed and the same moves give the same game.
   FV.value (a board worked out from nothing), FV.fives (the cells that would complete a five) and FV.candidates (the cells the computer looks at) show what the computer sees. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;
  var FV = G.five = {
    N: 9, LEN: 5, V: [0, 1, 10, 100, 1000, 100000], WIN: 1000000, SLIP: 0.3, PICK: 5, NEAR: 2,
    LEVELS: [{ depth: 1, breadth: 99, slip: true }, { depth: 2, breadth: 10, slip: false }, { depth: 4, breadth: 8, slip: false }]
  };
  var N = FV.N, NN = N * N, LEN = FV.LEN, V = FV.V;

  /* the windows of five cells, and for each cell the windows it is in; the cells within 2 of each cell */
  var DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]], WINS = [], OF = [], NB = [];
  (function () {
    var d, r, c, k, w, rr, cc, i, j;
    for (i = 0; i < NN; i++) OF.push([]);
    for (d = 0; d < DIRS.length; d++) for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      w = [];
      for (k = 0; k < LEN; k++) {
        rr = r + DIRS[d][0] * k; cc = c + DIRS[d][1] * k;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) break;
        w.push(rr * N + cc);
      }
      if (w.length === LEN) { for (k = 0; k < LEN; k++) OF[w[k]].push(WINS.length); WINS.push(w); }
    }
    for (i = 0; i < NN; i++) {
      NB.push([]);
      for (j = 0; j < NN; j++) {
        if (j !== i && Math.abs(Math.floor(j / N) - Math.floor(i / N)) <= FV.NEAR && Math.abs(j % N - i % N) <= FV.NEAR) NB[i].push(j);
      }
    }
  })();
  FV.WINDOWS = WINS.length;
  FV.windowsOf = function (i) { return OF[i] ? OF[i].length : 0; };

  /* what a window is worth to the first side: with stones of one side only it is that side's count in V, with both sides it is dead */
  function contrib(a, b) { return a && b ? 0 : a ? V[a] : b ? -V[b] : 0; }
  function sgn(p) { return p === 1 ? 1 : -1; }

  /* the value of a position for the first side, worked out from nothing (the search keeps it up to date by itself) */
  FV.value = function (cells) {
    var t = 0, w, k, a, b, x;
    for (w = 0; w < WINS.length; w++) {
      a = 0; b = 0;
      for (k = 0; k < LEN; k++) { x = cells[WINS[w][k]]; if (x === 1) a++; else if (x === 2) b++; }
      t += contrib(a, b);
    }
    return t;
  };

  /* ---------- the game ---------- */
  FV.create = function (seed, level) {
    var cells = [], i;
    for (i = 0; i < NN; i++) cells.push(0);
    return {
      n: N, seed: seed >>> 0, level: level === 0 || level === 2 ? level : 1, rnd: G.rng(seed), cells: cells, turn: 1, moves: 0, mv: [0, 0, 0], last: -1,
      winner: 0, line: [], draw: false, over: false, ev: []
    };
  };
  /* a number that is not a cell (-1, 81, 1.5, NaN) has no entry in cells, so it is never 0; a text that looks like a cell is turned away by typeof */
  FV.legal = function (s, i) { return !s.over && typeof i === 'number' && s.cells[i] === 0; };

  /* the cells of the straight runs of five or more through cell i, for side p */
  function runs(cells, i, p) {
    var out = [], d, k, run, rr, cc;
    for (d = 0; d < DIRS.length; d++) {
      run = [i];
      for (k = 1; k < NN; k++) {
        rr = Math.floor(i / N) - DIRS[d][0] * k; cc = i % N - DIRS[d][1] * k;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N || cells[rr * N + cc] !== p) break;
        run.unshift(rr * N + cc);
      }
      for (k = 1; k < NN; k++) {
        rr = Math.floor(i / N) + DIRS[d][0] * k; cc = i % N + DIRS[d][1] * k;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N || cells[rr * N + cc] !== p) break;
        run.push(rr * N + cc);
      }
      if (run.length >= LEN) for (k = 0; k < run.length; k++) if (out.indexOf(run[k]) < 0) out.push(run[k]);
    }
    return out.sort(function (a, b) { return a - b; });
  }

  FV.play = function (s, i) {
    var p = s.turn, line;
    if (!FV.legal(s, i)) return false;
    s.cells[i] = p; s.mv[p]++; s.moves++; s.last = i; s.ev.push('place');
    line = runs(s.cells, i, p);
    if (line.length) { s.winner = p; s.line = line; s.over = true; s.ev.push('win'); }
    else if (s.moves >= NN) { s.draw = true; s.over = true; s.ev.push('draw'); }
    else s.turn = 3 - p;
    return true;
  };
  FV.result = function (s) { return s.winner === 1 ? 'first' : s.winner === 2 ? 'second' : s.draw ? 'draw' : ''; };
  FV.score = function (s) { return s.winner === 1 ? s.mv[1] : 0; };

  /* ---------- the computer ---------- */
  function engine(cells) {
    var e = { cells: cells.slice(), n1: [], n2: [], near: [], E: 0 }, w, i, j;
    for (w = 0; w < WINS.length; w++) { e.n1.push(0); e.n2.push(0); }
    for (i = 0; i < NN; i++) e.near.push(0);
    for (i = 0; i < NN; i++) if (cells[i]) {
      for (j = 0; j < OF[i].length; j++) { if (cells[i] === 1) e.n1[OF[i][j]]++; else e.n2[OF[i][j]]++; }
      for (j = 0; j < NB[i].length; j++) e.near[NB[i][j]]++;
    }
    e.E = FV.value(cells);
    return e;
  }
  /* put a stone of side p on cell i, and take it off again */
  function put(e, i, p) {
    var list = OF[i], k, w, nb = NB[i];
    e.cells[i] = p;
    for (k = 0; k < list.length; k++) {
      w = list[k]; e.E -= contrib(e.n1[w], e.n2[w]);
      if (p === 1) e.n1[w]++; else e.n2[w]++;
      e.E += contrib(e.n1[w], e.n2[w]);
    }
    for (k = 0; k < nb.length; k++) e.near[nb[k]]++;
  }
  function take(e, i, p) {
    var list = OF[i], k, w, nb = NB[i];
    e.cells[i] = 0;
    for (k = 0; k < list.length; k++) {
      w = list[k]; e.E -= contrib(e.n1[w], e.n2[w]);
      if (p === 1) e.n1[w]--; else e.n2[w]--;
      e.E += contrib(e.n1[w], e.n2[w]);
    }
    for (k = 0; k < nb.length; k++) e.near[nb[k]]--;
  }
  /* the empty cells where side p would complete a five, each once, in the order of the cells */
  function fives(e, p) {
    var out = [], w, k, mine, other, c, spot;
    for (w = 0; w < WINS.length; w++) {
      mine = p === 1 ? e.n1[w] : e.n2[w]; other = p === 1 ? e.n2[w] : e.n1[w];
      if (mine === LEN - 1 && other === 0) {
        for (k = 0; k < LEN; k++) { c = WINS[w][k]; if (e.cells[c] === 0) spot = c; }
        if (out.indexOf(spot) < 0) out.push(spot);
      }
    }
    return out.sort(function (a, b) { return a - b; });
  }
  /* the cells worth a look for side p, best first: empty cells near the stones (the middle when there are none), each with the value its stone would give p */
  function moves(e, p, breadth) {
    var out = [], i, any = false, v;
    for (i = 0; i < NN; i++) {
      if (e.cells[i] === 0 && e.near[i] > 0) {
        put(e, i, p); v = sgn(p) * e.E; take(e, i, p);
        out.push({ i: i, v: v });
      }
      if (e.cells[i]) any = true;
    }
    if (!any) return [{ i: (NN - 1) / 2, v: 0 }];
    out.sort(function (a, b) { return b.v - a.v || a.i - b.i; });
    return out.slice(0, breadth);
  }
  /* the value for side p, who is to move, of the position in e, looking depth moves ahead and keeping to the best br moves at each step. A five that the other side threatens has to be
     stopped, and two such fives cannot both be stopped: that is a lost game, worth less the sooner it comes. (A five that p itself can make never turns up here: the move that made
     it would have left the other side two fives to stop or one to stop at once, and ai plays a five it can make before it looks at anything else.) */
  function search(e, p, depth, alpha, beta, ply, br) {
    var q = 3 - p, theirs, list, k, v, best, i;
    theirs = fives(e, q);
    if (theirs.length > 1) return ply - FV.WIN;
    if (depth === 0) return sgn(p) * e.E;
    list = theirs.length ? [{ i: theirs[0], v: 0 }] : moves(e, p, br);
    best = -Infinity;
    for (k = 0; k < list.length; k++) {
      i = list[k].i;
      put(e, i, p);
      v = -search(e, q, depth - 1, -beta, -alpha, ply + 1, br);
      take(e, i, p);
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best === -Infinity ? 0 : best;
  }

  /* the empty cells where side p would complete a five, each once, lowest first */
  FV.fives = function (cells, p) { return fives(engine(cells), p); };
  /* the cells that side p may look at, best first (at most breadth, all by default): the empty cells within 2 of a stone, each with the value of the board after its stone, as side p sees it;
     the middle when the board is empty */
  FV.candidates = function (cells, p, breadth) { return moves(engine(cells), p, breadth || FV.LEVELS[0].breadth); };

  /* the cell that side p (the side to move, unless p says otherwise) plays on its level */
  FV.ai = function (s, level, p) {
    var lv = level === 0 || level === 2 ? level : (level === 1 ? 1 : s.level), L = FV.LEVELS[lv], me = p === 1 || p === 2 ? p : s.turn, q = 3 - me, e, win, stop, list, k, i, v, best, ties, top;
    if (s.over) return -1;
    e = engine(s.cells); win = fives(e, me); stop = fives(e, q);
    if (win.length) return win[0];
    if (stop.length) return stop[0];
    list = moves(e, me, L.breadth);
    if (list.length === 1) return list[0].i;
    if (L.slip) {
      top = list.slice(0, FV.PICK);
      if (s.rnd() < FV.SLIP) return top[Math.floor(s.rnd() * top.length)].i;
      ties = [];
      for (k = 0; k < list.length; k++) if (list[k].v === list[0].v) ties.push(list[k].i);
      return ties[Math.floor(s.rnd() * ties.length)];
    }
    best = -Infinity; ties = [];
    for (k = 0; k < list.length; k++) {
      i = list[k].i;
      put(e, i, me);
      v = -search(e, q, L.depth - 1, -Infinity, Infinity, 1, L.breadth);
      take(e, i, me);
      if (v > best) { best = v; ties = [i]; } else if (v === best) ties.push(i);
    }
    return ties[Math.floor(s.rnd() * ties.length)];
  };
})(typeof window !== 'undefined' ? window : this);
