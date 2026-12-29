/* games-seeds-core.js (1.23.0): the rules of «المنقلة», the seed board game behind Settings → ألعاب.
   Plain logic only: no page, no storage, no clock, and no random number except the seeded one from games-core.js (this file loads after it), so the same seed and the same moves always
   give the same game (tests/games-seeds.test.js plays whole games with bots in Node). games-seeds.js draws it and reads the touch and the keys.
   Two rows of 5 pits and a store at each end, 3 or 4 seeds in every pit. Slots are numbered round the board: your pits 0..4 (left to right on the screen), your store 5, the other side's
   pits 6..10 (right to left on the screen), its store 11. A move takes every seed of one of your pits and drops them one by one into the slots that follow, skipping the other side's store.
   - The last seed in your store: you move again.
   - The last seed in an empty pit of yours, with seeds in the pit across from it: both go into your store.
   - When one side has no seeds left in its pits the game ends: the seeds still on the other side go to that side's store, and the bigger store wins.
   «a» is you (or the first person), «b» is the computer (or the second person). a moves first. Three levels of the computer: 0 plays by chance half of the time and otherwise takes the best
   next step, 1 looks 3 moves ahead, 2 looks 7 moves ahead (the search stops by itself after SD.TUNE.NODES positions). Every number that sets the feel sits in SD.TUNE / SD.LEVELS.
   Traditional rules of a family of games that nobody owns; our own name, pictures and code. Nothing here reads or writes D. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;

  var SD = G.seeds = {
    N: 5, SEEDS: [3, 4], MAXMOVES: 400, lastNodes: 0,
    /* EXTRA: what a move that earns another turn is worth to the greedy step; SIDE: how much a seed on your own side is worth next to a seed in the store; NODES: the most positions one search looks at */
    TUNE: { EXTRA: 1.6, SIDE: 0.2, NODES: 30000 },
    /* depth: how many moves ahead (0 = only the next step); rand: the chance that it plays a move at random instead */
    LEVELS: [{ depth: 0, rand: 0.5 }, { depth: 3, rand: 0 }, { depth: 7, rand: 0 }]
  };

  function other(w) { return w === 'a' ? 'b' : 'a'; }
  function storeOf(w, n) { return w === 'a' ? n : 2 * n + 1; }
  function firstOf(w, n) { return w === 'a' ? 0 : n + 1; }
  function mine(w, j, n) { return w === 'a' ? (j >= 0 && j < n) : (j > n && j <= 2 * n); }
  function side(p, w, n) { var k = firstOf(w, n), t = 0, e = k + n; for (; k < e; k++) t += p[k]; return t; }

  /* one move on a list of slots (changed in place); gives the slots that got a seed, whether the move earns another turn and what was captured */
  function play(p, w, i, n) {
    var size = 2 * n + 2, skip = storeOf(other(w), n), own = storeOf(w, n), cnt = p[i], j = i, r = { path: [], extra: false, cap: 0, capPit: -1 };
    p[i] = 0;
    while (cnt > 0) { j = (j + 1) % size; if (j === skip) continue; p[j]++; cnt--; r.path.push(j); }
    if (j === own) r.extra = true;
    else if (mine(w, j, n) && p[j] === 1 && p[2 * n - j] > 0) {
      r.capPit = 2 * n - j; r.cap = p[j] + p[2 * n - j];
      p[own] += r.cap; p[j] = 0; p[2 * n - j] = 0;
    }
    return r;
  }
  function ended(p, n) { return side(p, 'a', n) === 0 || side(p, 'b', n) === 0; }

  /* seeds: 3 or 4 in every pit (anything else is 4); mode: 'cpu' or 'two'; level: 0, 1 or 2 (anything else is 0) */
  SD.create = function (seed, seeds, mode, level) {
    var n = SD.N, k = seeds === 3 ? 3 : 4, p = [], i;
    for (i = 0; i < 2 * n + 2; i++) p.push(i === n || i === 2 * n + 1 ? 0 : k);
    return {
      n: n, seed: seed >>> 0, rnd: G.rng(seed), seeds: k, mode: mode === 'two' ? 'two' : 'cpu', level: level === 1 || level === 2 ? level : 0,
      pits: p, turn: 'a', over: '', moves: 0, last: null, ev: []
    };
  };

  SD.store = function (s, w) { return s.pits[storeOf(w, s.n)]; };
  SD.legal = function (s, w) {
    var out = [], k = firstOf(w, s.n), e = k + s.n;
    for (; k < e; k++) if (s.pits[k] > 0) out.push(k);
    return out;
  };
  SD.canPlay = function (s, i) { return !s.over && typeof i === 'number' && i % 1 === 0 && mine(s.turn, i, s.n) && s.pits[i] > 0; };

  /* the player whose turn it is plays slot i; false (and nothing changes) when that is not allowed */
  SD.sow = function (s, i) {
    if (!SD.canPlay(s, i)) return false;
    var n = s.n, w = s.turn, r = play(s.pits, w, i, n), sa, sb;
    s.moves++;
    s.last = { who: w, pit: i, path: r.path, extra: r.extra, capPit: r.capPit, cap: r.cap, sweep: 0 };
    s.ev.push('sow');
    if (r.cap) s.ev.push('capture');
    if (ended(s.pits, n) || s.moves >= SD.MAXMOVES) {
      s.last.sweep = side(s.pits, 'a', n) + side(s.pits, 'b', n);
      s.pits[n] += side(s.pits, 'a', n); s.pits[2 * n + 1] += side(s.pits, 'b', n);
      for (i = 0; i < n; i++) { s.pits[i] = 0; s.pits[n + 1 + i] = 0; }
      sa = s.pits[n]; sb = s.pits[2 * n + 1];
      s.over = sa > sb ? 'a' : sb > sa ? 'b' : 'draw';
      s.ev.push('over');
    } else if (r.extra) s.ev.push('extra');
    else s.turn = other(w);
    return true;
  };

  /* ---------- the computer ---------- */
  function evalP(p, n) { return p[n] - p[2 * n + 1] + SD.TUNE.SIDE * (side(p, 'a', n) - side(p, 'b', n)); }
  function finalDiff(p, n) { return (p[n] + side(p, 'a', n)) - (p[2 * n + 1] + side(p, 'b', n)); }

  /* the value for «a» (a high number is good for a) of a position where `w` is to move, looking `depth` moves ahead (alpha-beta) */
  function minimax(p, w, depth, alpha, beta, n, ctx) {
    var k, e, best, q, r, v;
    ctx.nodes++;
    if (ended(p, n)) return finalDiff(p, n) * 100;
    if (depth <= 0 || ctx.nodes > SD.TUNE.NODES) return evalP(p, n);
    best = w === 'a' ? -1e9 : 1e9;
    k = firstOf(w, n); e = k + n;
    for (; k < e; k++) {
      if (p[k] === 0) continue;
      q = p.slice(); r = play(q, w, k, n);
      v = minimax(q, r.extra ? w : other(w), depth - 1, alpha, beta, n, ctx);
      if (w === 'a') { if (v > best) best = v; if (best > alpha) alpha = best; }
      else { if (v < best) best = v; if (best < beta) beta = best; }
      if (beta <= alpha) break;
    }
    return best;
  }

  /* the slot that the computer plays for whoever is to move (level: 0, 1 or 2; the level of the game when it is left out); -1 when there is no move */
  SD.pick = function (s, level) {
    var w = s.turn, n = s.n, lv = level === 0 || level === 1 || level === 2 ? level : s.level, L = SD.LEVELS[lv], mv = SD.legal(s, w), sg = w === 'a' ? 1 : -1;
    var i, q, r, v, best = -1e9, pool = [], ctx = { nodes: 0 };
    if (!mv.length || s.over) return -1;
    if (mv.length === 1) return mv[0];
    if (L.rand && s.rnd() < L.rand) return mv[Math.floor(s.rnd() * mv.length)];
    for (i = 0; i < mv.length; i++) {
      q = s.pits.slice(); r = play(q, w, mv[i], n);
      if (L.depth > 0) v = sg * minimax(q, r.extra ? w : other(w), L.depth - 1, -1e9, 1e9, n, ctx);
      else v = sg * (ended(q, n) ? finalDiff(q, n) * 100 : evalP(q, n)) + (r.extra ? SD.TUNE.EXTRA : 0);
      if (v > best + 1e-9) { best = v; pool = [mv[i]]; } else if (v > best - 1e-9) pool.push(mv[i]);
    }
    SD.lastNodes = ctx.nodes;
    return pool.length === 1 ? pool[0] : pool[Math.floor(s.rnd() * pool.length)];
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SD;
})(typeof window !== 'undefined' ? window : this);
