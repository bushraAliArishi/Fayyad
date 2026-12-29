/* games-order-core.js (1.26.0): the rules of «ترتيب الأرقام», a sliding number puzzle (GAMEC.order). No screen, no clock, no browser: only numbers, so that the node tests can check every board of the small one.
   The board has n x n places, n = 3 (eight tiles) or 4 (fifteen tiles). A tile next to the empty place, above, below, left or right of it, slides into it; a tile across a corner or round the edge of the
   board does not. The aim is every tile in its own place: 1, 2, 3 ... row after row from the top left, with the empty place last, at the bottom right. cells[i] is the tile at place i (0 is the empty place).
   A new board is made by sliding tiles at random from the solved board, never straight back, so every board can be solved. The walk goes on until it is long enough and the board is far enough from solved.
   s.ev lists what happened (move, win); whoever reads it empties it. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;
  var OR = G.order = { SIZES: [3, 4], WALK: [60, 150], FAR: [12, 30], CAP: 4000 };

  /* the solved board: 1 .. n*n-1, then the empty place */
  OR.goal = function (n) {
    var c = [], i;
    for (i = 1; i < n * n; i++) c.push(i);
    c.push(0);
    return c;
  };

  /* the places next to place b (above, below, left, right), the ones that are on the board */
  function around(n, b) {
    var r = Math.floor(b / n), c = b % n, out = [];
    if (r > 0) out.push(b - n);
    if (r < n - 1) out.push(b + n);
    if (c > 0) out.push(b - 1);
    if (c < n - 1) out.push(b + 1);
    return out;
  }

  /* tiles in their own places (the empty place never counts) */
  OR.placed = function (s) {
    var i, k = 0;
    for (i = 0; i < s.cells.length; i++) if (s.cells[i] === i + 1) k++;
    return k;
  };
  OR.solved = function (s) { return OR.placed(s) === s.cells.length - 1; };

  /* how far the tiles are from their places, in single steps across and down; every slide changes it by exactly one */
  OR.manhattan = function (s) {
    var n = s.n, i, v, t = 0;
    for (i = 0; i < s.cells.length; i++) {
      v = s.cells[i];
      if (v) t += Math.abs(Math.floor(i / n) - Math.floor((v - 1) / n)) + Math.abs(i % n - (v - 1) % n);
    }
    return t;
  };

  /* can the tile at place i slide? Only a place of the board that is next to the empty place, and not the empty place itself */
  OR.legal = function (s, i) {
    var n, b;
    if (!s || !s.cells || i !== Math.floor(i) || i < 0 || i >= s.cells.length) return false;
    n = s.n;
    b = s.cells.indexOf(0);
    return Math.abs(Math.floor(i / n) - Math.floor(b / n)) + Math.abs(i % n - b % n) === 1;
  };

  /* slide the tile at place i. false when it cannot slide or the board is solved already (nothing changes then) */
  OR.move = function (s, i) {
    var b;
    if (!s || s.won || !OR.legal(s, i)) return false;
    b = s.cells.indexOf(0);
    s.cells[b] = s.cells[i];
    s.cells[i] = 0;
    s.moves++;
    s.ev.push('move');
    if (OR.solved(s)) { s.won = true; s.ev.push('win'); }
    return true;
  };

  /* the place of the tile that slides in the direction (dr, dc), rows counted down and columns to the right: the one on the other side of the empty place. -1 when there is none or the direction is not one step */
  OR.dirTile = function (s, dr, dc) {
    var n = s.n, b = s.cells.indexOf(0), r = Math.floor(b / n) - dr, c = b % n - dc;
    if (!((dr === 0 && (dc === 1 || dc === -1)) || (dc === 0 && (dr === 1 || dr === -1)))) return -1;
    if (r < 0 || r >= n || c < 0 || c >= n) return -1;
    return r * n + c;
  };

  /* can a board with these tiles (n x n, the empty place is 0) be solved by sliding? A tile sliding sideways changes no order; one sliding up or down jumps over n - 1 tiles. So with an odd n the
     number of pairs in the wrong order has to be even, and with an even n it has to be odd when the empty place is in a row that counts from the bottom as 1, 3 ... and even when it is in 2, 4 ...
     false for anything that is not a board of that size with every tile once */
  OR.solvable = function (cells, n) {
    var i, j, v, b = -1, inv = 0, seen = [];
    if (n !== Math.floor(n) || n < 2 || !Array.isArray(cells) || cells.length !== n * n) return false;
    for (i = 0; i < cells.length; i++) {
      v = cells[i];
      if (v !== Math.floor(v) || v < 0 || v >= n * n || seen[v]) return false;
      seen[v] = true;
      if (v === 0) b = i;
    }
    for (i = 0; i < cells.length; i++) for (j = i + 1; j < cells.length; j++) if (cells[i] && cells[j] && cells[i] > cells[j]) inv++;
    if (n % 2) return inv % 2 === 0;
    return (inv + n - Math.floor(b / n)) % 2 === 1;
  };

  /* a new game. level 1 is the board of fifteen, anything else the board of eight. One random number for each slide of the walk */
  OR.create = function (seed, level) {
    var lv = level === 1 ? 1 : 0, n = OR.SIZES[lv], rnd = G.rng(seed), prev = -1, steps = 0, b, c, k, i;
    var s = { seed: seed, level: lv, n: n, cells: OR.goal(n), moves: 0, won: false, ev: [] };
    while (steps < OR.CAP) {
      b = s.cells.indexOf(0);
      c = around(n, b);
      if (prev >= 0) c.splice(c.indexOf(prev), 1);
      k = c[Math.floor(rnd() * c.length)];
      s.cells[b] = s.cells[k];
      s.cells[k] = 0;
      prev = b;
      steps++;
      if (steps >= OR.WALK[lv] && OR.manhattan(s) >= OR.FAR[lv]) break;
    }
    /* a board with a distance of FAR or more is not solved; a walk that ran into the limit instead (it cannot with the real random numbers) may have come back to the solved board: one more slide takes it away */
    if (OR.solved(s)) {
      b = s.cells.indexOf(0);
      i = around(n, b)[0];
      s.cells[b] = s.cells[i];
      s.cells[i] = 0;
    }
    return s;
  };

  /* what a win is worth as a record: the number of slides it took (fewer is better); 0 when the board is not solved */
  OR.score = function (s) { return s.won ? s.moves : 0; };
})(typeof window !== 'undefined' ? window : this);
