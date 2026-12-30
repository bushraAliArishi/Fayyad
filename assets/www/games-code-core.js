/* games-code-core.js (1.26.0): the rules of «الشفرة», a secret code to guess (GAMEC.code). No screen, no clock, no browser: only numbers, so that the node tests can check every code there is.
   The computer picks a secret of PEGS = 4 places, each one of SYMS = 6 symbols; a symbol may come up more than once. The player guesses a whole row at a time. The answer to a guess has two numbers:
   exact, the places that hold the right symbol, and near, the symbols that are in the secret but stand in other places. Every symbol of the secret is counted once, so a guess with three circles against
   a secret with one circle gets at most one point for them. A guess that is the secret wins. TRIES = 10 guesses are given. A guess of fewer or more places, or with a symbol that does not exist, is
   refused and costs nothing. s.ev lists what happened (guess, win, lose); whoever reads it empties it. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;
  var CD = G.code = { PEGS: 4, SYMS: 6, TRIES: 10 };

  /* a list of PEGS whole numbers from 0 to SYMS - 1 (a text, a missing place or any other thing that is not a number is not equal to its own floor, so it is refused with the fractions and NaN) */
  CD.valid = function (g) {
    var i, v;
    if (!Array.isArray(g) || g.length !== CD.PEGS) return false;
    for (i = 0; i < CD.PEGS; i++) {
      v = g[i];
      if (v !== Math.floor(v) || v < 0 || v >= CD.SYMS) return false;
    }
    return true;
  };

  /* the answer to a guess: exact places, and the symbols that are right but in other places. null when either list is not valid */
  CD.mark = function (secret, guess) {
    var i, a = [], b = [], exact = 0, common = 0;
    if (!CD.valid(secret) || !CD.valid(guess)) return null;
    for (i = 0; i < CD.SYMS; i++) { a[i] = 0; b[i] = 0; }
    for (i = 0; i < CD.PEGS; i++) {
      if (secret[i] === guess[i]) exact++;
      a[secret[i]]++;
      b[guess[i]]++;
    }
    for (i = 0; i < CD.SYMS; i++) common += Math.min(a[i], b[i]);
    return { exact: exact, near: common - exact };
  };

  /* a new game: the secret takes one random number for each place */
  CD.create = function (seed) {
    var rnd = G.rng(seed), secret = [], i;
    for (i = 0; i < CD.PEGS; i++) secret.push(Math.floor(rnd() * CD.SYMS));
    return { seed: seed, secret: secret, rows: [], tries: 0, won: false, over: false, ev: [] };
  };

  /* one guess. Returns its row ({ g, exact, near }) or null when the game is over or the guess is not valid (nothing changes then) */
  CD.guess = function (s, g) {
    var m, row;
    if (!s || s.over || !CD.valid(g)) return null;
    m = CD.mark(s.secret, g);
    row = { g: g.slice(), exact: m.exact, near: m.near };
    s.rows.push(row);
    s.tries++;
    s.ev.push('guess');
    if (m.exact === CD.PEGS) { s.won = true; s.over = true; s.ev.push('win'); }
    else if (s.tries >= CD.TRIES) { s.over = true; s.ev.push('lose'); }
    return row;
  };

  /* 'won', 'lost' or '' while it goes on */
  CD.result = function (s) { return s.won ? 'won' : s.over ? 'lost' : ''; };

  /* what a win is worth as a record: the number of guesses it took (fewer is better); 0 when there was no win */
  CD.score = function (s) { return s.won ? s.tries : 0; };
})(typeof window !== 'undefined' ? window : this);
