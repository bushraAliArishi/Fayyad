/* games-pairs-core.js (1.23.0): the rules of «أزواج», the pairs game behind Settings → ألعاب.
   Plain logic only: no page, no storage, no clock, and no random number except the seeded one from games-core.js (this file loads after it), so the same seed always gives the
   same deal (tests/games-pairs.test.js plays whole games with bots in Node). games-pairs.js draws it and reads the touch and the keys.
   Face-down cards lie in a grid, every picture twice. You turn up two cards: if they are the same picture they stay up, if not they turn back (after a short look).
   A move is two cards turned. The game is won when every pair is found, and the fewest moves is the best.
   Three sizes: 4 x 3 (6 pairs), 4 x 4 (8 pairs) and 4 x 6 (12 pairs); the pictures (twelve plain shapes, drawn by games-pairs.js) are picked from twelve at every deal.
   Our own rules, names and pictures. Nothing here reads or writes D. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;

  var P = G.pairs = {
    SYMS: 12,
    SIZES: [{ cols: 4, rows: 3, pairs: 6 }, { cols: 4, rows: 4, pairs: 8 }, { cols: 4, rows: 6, pairs: 12 }],
    LOOK: 0.9      /* how long (seconds) a wrong pair stays up before it turns back; games-pairs.js waits this long and then calls P.resolve */
  };

  /* Fisher-Yates with the seeded random */
  function shuffle(a, rnd) {
    var i, j, t;
    for (i = a.length - 1; i > 0; i--) {
      j = Math.floor(rnd() * (i + 1));
      t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* size: 0 (4 x 3), 1 (4 x 4) or 2 (4 x 6); anything else is 0 */
  P.create = function (seed, size) {
    var k = size === 1 || size === 2 ? size : 0, z = P.SIZES[k], rnd = G.rng(seed), ids = [], cards = [], i;
    for (i = 0; i < P.SYMS; i++) ids.push(i);
    shuffle(ids, rnd);                                   /* which pictures this deal uses */
    for (i = 0; i < z.pairs; i++) {
      cards.push({ k: ids[i], up: false, done: false });
      cards.push({ k: ids[i], up: false, done: false });
    }
    shuffle(cards, rnd);
    return { seed: seed >>> 0, size: k, cols: z.cols, rows: z.rows, n: z.pairs, cards: cards, first: -1, miss: null, moves: 0, found: 0, over: false, ev: [] };
  };

  /* turn the wrong pair back down; false when there is none */
  P.resolve = function (s) {
    if (!s.miss) return false;
    s.cards[s.miss[0]].up = false;
    s.cards[s.miss[1]].up = false;
    s.miss = null;
    s.ev.push('hide');
    return true;
  };

  /* turn card i up. Gives 'none' (nothing happened), 'first' (the first card of a move), 'match' (the second card, the same picture) or 'miss' (the second card, another picture).
     A card tapped while a wrong pair is still showing turns that pair back first, so nobody has to wait for the look to end. */
  P.flip = function (s, i) {
    var c, d;
    if (s.over || typeof i !== 'number' || i % 1 !== 0 || i < 0 || i >= s.cards.length) return 'none';   /* NaN and Infinity fail the whole-number test */
    c = s.cards[i];
    if (c.done) return 'none';
    if (s.miss) P.resolve(s);
    if (c.up) return 'none';
    c.up = true;
    s.ev.push('flip');
    if (s.first < 0) { s.first = i; return 'first'; }
    d = s.cards[s.first];
    s.moves++;
    if (d.k === c.k) {
      d.done = true; c.done = true; s.first = -1; s.found++;
      s.ev.push('match');
      if (s.found >= s.n) { s.over = true; s.ev.push('win'); }
      return 'match';
    }
    s.miss = [s.first, i]; s.first = -1;
    s.ev.push('miss');
    return 'miss';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = P;
})(typeof window !== 'undefined' ? window : this);
