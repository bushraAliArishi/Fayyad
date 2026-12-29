/* tests/games-code.test.js (1.26.0): the rules of «الشفرة» (assets/www/games-code-core.js), as numbers, in node. Three parts:
   1) the real file: the numbers, what counts as a code, the answer to a guess for every one of the 1296 x 1296 pairs of codes (against a second way of counting, written here), how the secret is picked, the
      guesses (refused ones, the copy kept in the row, a win on every one of the ten guesses, the loss on the tenth), and a player that solves every one of the 1296 secrets inside the ten guesses
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-code-core.js', 'code');

const P = 4, N = 6, T = 10;
const ALL = [];
for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) for (let c = 0; c < N; c++) for (let d = 0; d < N; d++) ALL.push([a, b, c, d]);

/* the answer written a second time, from the description: pair off the places that agree, then take each of the guess's other symbols from a symbol of the secret that is still free */
const ref = (s, g) => {
  let exact = 0, near = 0;
  const su = [false, false, false, false], gu = [false, false, false, false];
  for (let i = 0; i < P; i++) if (s[i] === g[i]) { exact++; su[i] = true; gu[i] = true; }
  for (let i = 0; i < P; i++) {
    if (gu[i]) continue;
    for (let j = 0; j < P; j++) if (!su[j] && s[j] === g[i]) { su[j] = true; near++; break; }
  }
  return { exact, near };
};

/* a spread of secrets for the runs on a breakage (every guess against each of them); the real file gets all of them */
const SAMPLE = [];
for (let i = 0; i < ALL.length; i += 37) SAMPLE.push(ALL[i]);

/* [secret, guess, exact, near] worked out by hand */
const HAND = [
  [[0, 1, 2, 3], [0, 1, 2, 3], 4, 0],
  [[0, 1, 2, 3], [3, 2, 1, 0], 0, 4],
  [[0, 1, 2, 3], [1, 0, 2, 3], 2, 2],
  [[0, 1, 2, 3], [0, 0, 0, 0], 1, 0],
  [[0, 1, 2, 3], [1, 1, 1, 1], 1, 0],
  [[0, 1, 2, 3], [4, 5, 4, 5], 0, 0],
  [[0, 0, 1, 1], [0, 1, 0, 1], 2, 2],
  [[0, 0, 0, 1], [0, 1, 1, 1], 2, 0],
  [[0, 0, 0, 1], [1, 0, 0, 0], 2, 2],
  [[2, 2, 3, 3], [3, 3, 2, 2], 0, 4],
  [[5, 5, 5, 5], [5, 5, 5, 4], 3, 0],
  [[1, 2, 1, 2], [2, 1, 2, 1], 0, 4],
  [[1, 2, 1, 2], [1, 1, 1, 1], 2, 0],
  [[1, 2, 3, 4], [4, 4, 1, 1], 0, 2],
  [[0, 1, 1, 0], [1, 0, 0, 1], 0, 4],
  [[3, 3, 4, 5], [3, 4, 3, 3], 1, 2]
];

let runs = 0;
function battery(L, deep) {
  /* the first run is the real file and collects every failure; a run on a breakage stops at the first failed check */
  const mutant = runs++ > 0, c = S.counter(), ok0 = c.ok, G = L.G, CD = G.code;
  const ok = (cond, msg) => { ok0(cond, msg); if (mutant && !cond) throw new Error(msg); };
  c.ok = ok;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const seq = a => { let i = 0; return () => a[i++ % a.length]; };
  /* a game whose random numbers are the given list (and the seed the file asked for) */
  const rigged = vals => { const old = G.rng; let asked = null, calls = 0; G.rng = seed => { asked = seed; const f = seq(vals); return () => { calls++; return f(); }; }; try { const s = CD.create(77); return { s, asked, calls }; } finally { G.rng = old; } };
  /* a game with a known secret, and a guess that is certainly not it */
  const game = secret => { const s = CD.create(5); s.secret = secret.slice(); return s; };
  const wrongFor = secret => (secret[0] === 5 ? [4, 4, 4, 4] : [5, 5, 5, 5]).map((v, i) => i === 0 ? v : v);

  ok(CD.PEGS === P && CD.SYMS === N && CD.TRIES === T, 'four places, six symbols, ten guesses');
  ok(ALL.length === 1296, 'the test knows 1296 codes');

  /* ---- what counts as a code ---- */
  {
    let bad = 0;
    ALL.forEach(a => { if (CD.valid(a) !== true) bad++; });
    ok(bad === 0, 'every one of the 1296 codes is valid (' + bad + ' not)');
    const no = [
      [[], 'an empty list'], [[0, 0, 0], 'three places'], [[0, 0, 0, 0, 0], 'five places'], [[0, 0, 0, -1], 'a symbol below zero'], [[0, 0, 0, 6], 'a symbol past the last'],
      [[-1, 0, 0, 0], 'a first symbol below zero'], [[6, 0, 0, 0], 'a first symbol past the last'], [[0, 0, 0, 1.5], 'a fraction'], [[0.5, 0, 0, 0], 'a fraction in the first place'],
      [[0, 0, 0, NaN], 'NaN'], [[0, 0, 0, Infinity], 'infinity'], [[0, 0, 0, -Infinity], 'minus infinity'], [['0', 0, 0, 0], 'a text'], [[null, 0, 0, 0], 'null'],
      [[undefined, 0, 0, 0], 'undefined'], [[true, 0, 0, 0], 'a boolean'], [[0, 0, 0, [1]], 'a list in a place'], [[0, 0, 0, {}], 'an object in a place'], [[0, , 2, 3], 'a hole in the list'],
      ['0123', 'a text of four digits'], [null, 'null for the code'], [undefined, 'nothing for the code'], [5, 'a number for the code'], [{}, 'an object'],
      [{ 0: 0, 1: 1, 2: 2, 3: 3, length: 4 }, 'a list-like object'], [new Uint8Array([0, 1, 2, 3]), 'a typed array']
    ];
    no.forEach(x => ok(CD.valid(x[0]) === false, 'not a code: ' + x[1]));
    const g = [1, 2, 3, 4], before = JSON.stringify(g);
    CD.valid(g);
    ok(JSON.stringify(g) === before, 'checking a code does not change it');
    ok(CD.valid([0, 0, 0, 0]) && CD.valid([5, 5, 5, 5]) && CD.valid([0, 5, 0, 5]), 'the first and the last symbol are both allowed');
  }

  /* ---- the answer to a guess ---- */
  HAND.forEach(h => {
    const m = CD.mark(h[0], h[1]);
    ok(m && m.exact === h[2] && m.near === h[3], 'by hand, secret ' + h[0].join('') + ' guess ' + h[1].join('') + ' gives ' + h[2] + ' and ' + h[3] + ' (' + (m ? m.exact + ' and ' + m.near : 'nothing') + ')');
  });
  {
    const bad = (a, b) => CD.mark(a, b) === null;
    ok(bad([0, 0, 0], [0, 0, 0, 0]) && bad([0, 0, 0, 0], [0, 0, 0]) && bad('0123', [0, 1, 2, 3]) && bad([0, 1, 2, 3], '0123') && bad(null, [0, 1, 2, 3]) && bad([0, 1, 2, 3], undefined) &&
      bad([0, 1, 2, 3], [0, 1, 2, 6]) && bad([0, 1, 2, 7], [0, 1, 2, 3]) && bad([0, 1, 2, 3], [0, 1, 2, 0.5]), 'no answer (null) when either code is not valid');
    const a = [0, 1, 2, 3], b = [3, 2, 1, 0], x = CD.mark(a, b), y = CD.mark(a, b);
    ok(x !== y && same(x, y), 'every answer is a new object with the same numbers');
    ok(same(a, [0, 1, 2, 3]) && same(b, [3, 2, 1, 0]), 'an answer changes neither code');
  }
  {
    /* how many of the 1296 guesses give each answer, for secrets that can be counted by hand */
    const dist = secret => { const d = {}; ALL.forEach(g => { const m = CD.mark(secret, g), k = m.exact + ',' + m.near; d[k] = (d[k] || 0) + 1; }); return d; };
    const d1 = dist([0, 1, 2, 3]);
    ok(d1['4,0'] === 1 && d1['3,0'] === 20 && d1['0,0'] === 16 && d1['0,4'] === 9 && Object.keys(d1).length === 14, 'secret 0123: one guess wins, 20 are one symbol off, 16 use only the two symbols that are not in it, 9 are all four in the wrong places');
    const d2 = dist([0, 0, 0, 0]);
    ok(d2['4,0'] === 1 && d2['3,0'] === 20 && d2['2,0'] === 150 && d2['1,0'] === 500 && d2['0,0'] === 625 && Object.keys(d2).length === 5, 'secret 0000: the answer is the number of zeros in the guess (1, 20, 150, 500, 625 guesses)');
    const d3 = dist([0, 0, 1, 1]);
    ok(d3['4,0'] === 1 && d3['0,4'] === 1 && d3['2,2'] === 4 && d3['0,0'] === 256, 'secret 0011: of the six ways to put two 0 and two 1, one wins, one gives four near and four give 2 and 2; 256 use only the four symbols that are not in it');
  }
  if (deep) {
    /* whatever the secret, the guesses with exactly k places right are C(4,k) x 5^(4-k) of the 1296 */
    const want = [625, 500, 150, 20, 1];
    let bad = 0;
    ALL.forEach(sec => { const n = [0, 0, 0, 0, 0]; ALL.forEach(g => { n[CD.mark(sec, g).exact]++; }); if (!same(n, want)) bad++; });
    ok(bad === 0, 'for every secret 625 guesses have no place right, 500 one, 150 two, 20 three and 1 four (' + bad + ' secrets differ)');
  }
  {
    /* every secret against every guess, and the answer is the same the other way round */
    const secrets = deep ? ALL : SAMPLE;
    let bad = 0, asym = 0, wins = 0, sums = 0, n = 0, first = '';
    secrets.forEach(s => ALL.forEach(g => {
      const m = CD.mark(s, g), r = ref(s, g), back = CD.mark(g, s);
      n++;
      if (!m || m.exact !== r.exact || m.near !== r.near) { bad++; if (!first) first = s.join('') + ' / ' + g.join(''); }
      if (m && back && (back.exact !== m.exact || back.near !== m.near)) asym++;
      if (m && m.exact === P) wins++;
      if (m && m.exact + m.near > P) sums++;
    }));
    ok(bad === 0, 'the answer is the one of the second way of counting for all ' + n + ' pairs (' + bad + ' differ, first ' + first + ')');
    ok(asym === 0, 'swapping the secret and the guess gives the same answer (' + asym + ' differ)');
    ok(wins === secrets.length, 'four exact only when the two codes are the same (' + wins + ' of ' + secrets.length + ')');
    ok(sums === 0, 'exact and near never add up to more than four places');
  }

  /* ---- the secret ---- */
  {
    const secrets = [];
    for (let seed = 1; seed <= 400; seed++) secrets.push(CD.create(seed));
    ok(secrets.every(s => CD.valid(s.secret)), 'every secret is a valid code');
    ok(secrets.every(s => s.seed !== undefined && s.rows.length === 0 && s.tries === 0 && s.won === false && s.over === false && s.ev.length === 0), 'a new game has no rows, no guesses, no win, is not over and has told nothing');
    ok(secrets.every((s, i) => s.seed === i + 1), 'the seed is kept');
    ok(same(CD.create(9).secret, CD.create(9).secret) && same(CD.create(123456).secret, CD.create(123456).secret), 'the same seed gives the same secret');
    const distinct = {};
    secrets.forEach(s => { distinct[s.secret.join('')] = 1; });
    ok(Object.keys(distinct).length >= 150, 'different seeds give different secrets (' + Object.keys(distinct).length + ' of 400)');
    ok(secrets.some(s => new Set(s.secret).size < P) && secrets.some(s => new Set(s.secret).size === P), 'a symbol can come up more than once, and all four can be different');
    const cnt = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0, 0]);
    const M = 3000;
    for (let seed = 1; seed <= M; seed++) CD.create(seed).secret.forEach((v, i) => { cnt[i][v]++; });
    const lo = M * 0.14, hi = M * 0.195;
    ok(cnt.every(row => row.every(n => n >= lo && n <= hi)), 'every symbol comes up about one time in six in every place (' + JSON.stringify(cnt) + ')');
    const r1 = rigged([0, 0.17, 0.5, 0.999999]);
    ok(same(r1.s.secret, [0, 1, 3, 5]) && r1.asked === 77 && r1.calls === 4, 'one random number for each place, taken in order, from the random of the seed (' + r1.s.secret.join('') + ', seed ' + r1.asked + ', ' + r1.calls + ' numbers)');
    ok(same(rigged([0.1666, 0.1667, 0.8333, 0.8334]).s.secret, [0, 1, 4, 5]), 'a symbol changes at every sixth of the way (0.1666 is the first, 0.1667 the second, 0.8333 the fifth, 0.8334 the sixth)');
    ok(same(rigged([0.9999, 0.9999, 0.9999, 0.9999]).s.secret, [5, 5, 5, 5]) && same(rigged([0, 0, 0, 0]).s.secret, [0, 0, 0, 0]), 'the same symbol in every place is possible');
  }

  /* ---- the guesses ---- */
  {
    const secret = [0, 1, 2, 3], s = game(secret);
    const snap = () => JSON.stringify(s);
    const refused = [[], [0, 1, 2], [0, 1, 2, 3, 4], [0, 1, 2, 6], [0, 1, 2, -1], [0, 1, 2, 1.5], '0123', null, undefined, [0, 1, 2, NaN]];
    const before = snap();
    ok(refused.every(g => CD.guess(s, g) === null) && snap() === before, 'a guess that is not valid is refused and nothing changes (no row, no try, no word)');
    ok(CD.guess(undefined, [0, 1, 2, 3]) === null && CD.guess(null, [0, 1, 2, 3]) === null, 'no game, no guess');
    const g = [4, 1, 5, 3], row = CD.guess(s, g);
    ok(row && same(row, { g: [4, 1, 5, 3], exact: 2, near: 0 }), 'a guess gives its row: the guess and its answer (' + JSON.stringify(row) + ')');
    ok(s.rows.length === 1 && s.rows[0] === row && s.tries === 1, 'the row is kept and counted');
    g[0] = 0; g[1] = 0;
    ok(same(s.rows[0].g, [4, 1, 5, 3]), 'the row keeps its own copy of the guess');
    ok(same(s.ev, ['guess']) && !s.over && !s.won && CD.result(s) === '' && CD.score(s) === 0, 'a wrong guess says "guess" and the game goes on (no result, no score)');
    s.ev.length = 0;
    const row2 = CD.guess(s, [3, 2, 1, 0]);
    ok(row2.exact === 0 && row2.near === 4 && s.rows.length === 2 && s.tries === 2 && same(s.ev, ['guess']), 'the next guess is the second row, and only its own word is told');
    ok(same(s.secret, secret) && same(s.rows[0].g, [4, 1, 5, 3]), 'a guess never changes the secret or the rows before it');
  }
  {
    /* a win at every one of the ten guesses */
    for (let k = 1; k <= T; k++) {
      const secret = [2, 4, 4, 1], s = game(secret);
      for (let i = 1; i < k; i++) CD.guess(s, wrongFor(secret));
      ok(!s.over && s.tries === k - 1, 'before the guess that wins (' + k + ') the game goes on');
      s.ev.length = 0;
      const row = CD.guess(s, secret.slice());
      ok(row && row.exact === P && row.near === 0 && s.won && s.over && s.tries === k && s.rows.length === k, 'the right guess as guess ' + k + ' wins and ends the game');
      ok(same(s.ev, ['guess', 'win']) && CD.result(s) === 'won' && CD.score(s) === k, 'a win says "guess" then "win", the result is won and the record is ' + k);
      const snap = JSON.stringify(s);
      ok(CD.guess(s, secret.slice()) === null && CD.guess(s, wrongFor(secret)) === null && JSON.stringify(s) === snap, 'after a win no guess is taken');
    }
  }
  {
    /* ten wrong guesses lose, on the tenth */
    const secret = [5, 0, 3, 3], s = game(secret);
    for (let i = 1; i <= T - 1; i++) { CD.guess(s, wrongFor(secret)); }
    ok(!s.over && s.tries === T - 1 && CD.result(s) === '', 'nine wrong guesses and the game goes on');
    s.ev.length = 0;
    const row = CD.guess(s, wrongFor(secret));
    ok(row && s.over && !s.won && s.tries === T && s.rows.length === T, 'the tenth wrong guess ends the game');
    ok(same(s.ev, ['guess', 'lose']) && CD.result(s) === 'lost' && CD.score(s) === 0, 'a loss says "guess" then "lose", the result is lost and there is no record');
    const snap = JSON.stringify(s);
    ok(CD.guess(s, secret.slice()) === null && JSON.stringify(s) === snap && s.rows.length === T, 'after the loss no eleventh guess is taken, not even the right one');
  }
  {
    const s = game([1, 1, 1, 1]);
    ok(CD.result(s) === '' && CD.score(s) === 0, 'a game that has not begun has no result and no record');
    s.over = true;
    ok(CD.result(s) === 'lost', 'a game that is over without a win is lost');
    s.won = true; s.tries = 7;
    ok(CD.result(s) === 'won' && CD.score(s) === 7, 'a win is a win, and its record is its number of guesses');
  }

  /* ---- a player that always tries a code that could still be the secret: it has to solve every secret in time ---- */
  if (deep) {
    let worst = 0, total = 0, unsolved = 0, lost = 0;
    ALL.forEach(secret => {
      const s = game(secret);
      let cand = ALL;
      while (!s.over) {
        const g = cand[0], row = CD.guess(s, g);
        if (!row) { unsolved++; break; }
        cand = cand.filter(x => { const m = CD.mark(x, g); return m.exact === row.exact && m.near === row.near; });
      }
      if (!s.won) lost++;
      else { total += s.tries; if (s.tries > worst) worst = s.tries; }
    });
    ok(unsolved === 0 && lost === 0, 'all 1296 secrets are solved by a player that only tries codes that could still be right (' + lost + ' lost, ' + unsolved + ' refused)');
    ok(worst <= T && total / ALL.length < 6, 'and inside the ten guesses: the worst secret takes ' + worst + ' guesses and the average is ' + (total / ALL.length).toFixed(2));
  }
  return c;
}

/* [name, the text in the file (once), what it becomes] */
const BREAKS = [
  ['three places', 'PEGS: 4', 'PEGS: 3'],
  ['five places', 'PEGS: 4', 'PEGS: 5'],
  ['five symbols', 'SYMS: 6', 'SYMS: 5'],
  ['seven symbols', 'SYMS: 6', 'SYMS: 7'],
  ['nine guesses', 'TRIES: 10', 'TRIES: 9'],
  ['eleven guesses', 'TRIES: 10', 'TRIES: 11'],

  ['anything with a length is a code', 'if (!Array.isArray(g) || g.length !== CD.PEGS) return false;', 'if (!g || g.length !== CD.PEGS) return false;'],
  ['a list of five is a code', 'g.length !== CD.PEGS) return false;', 'g.length < CD.PEGS) return false;'],
  ['the last place is not looked at', 'for (i = 0; i < CD.PEGS; i++) {\n      v = g[i];', 'for (i = 0; i < CD.PEGS - 1; i++) {\n      v = g[i];'],
  ['fractions and NaN are symbols', 'if (v !== Math.floor(v) || v < 0 || v >= CD.SYMS) return false;', 'if (v < 0 || v >= CD.SYMS) return false;'],
  ['minus one is a symbol', 'v < 0 || v >= CD.SYMS', 'v < -1 || v >= CD.SYMS'],
  ['zero is not a symbol', 'v < 0 || v >= CD.SYMS', 'v <= 0 || v >= CD.SYMS'],
  ['six is a symbol', 'v < 0 || v >= CD.SYMS', 'v < 0 || v > CD.SYMS'],
  ['five is not a symbol', 'v < 0 || v >= CD.SYMS', 'v < 0 || v >= CD.SYMS - 1'],
  ['no code is valid', '    return true;\n  };\n\n  /* the answer', '    return false;\n  };\n\n  /* the answer'],

  ['a bad secret is answered', 'if (!CD.valid(secret) || !CD.valid(guess)) return null;', 'if (!CD.valid(guess)) return null;'],
  ['a bad guess is answered', 'if (!CD.valid(secret) || !CD.valid(guess)) return null;', 'if (!CD.valid(secret)) return null;'],
  ['the counts do not start at zero', 'for (i = 0; i < CD.SYMS; i++) { a[i] = 0; b[i] = 0; }', 'for (i = 0; i < CD.SYMS; i++) { a[i] = 0; }'],
  ['the exact places are not counted', 'if (secret[i] === guess[i]) exact++;', 'if (secret[i] === guess[i]) exact += 0;'],
  ['the places that differ are counted', 'if (secret[i] === guess[i]) exact++;', 'if (secret[i] !== guess[i]) exact++;'],
  ['the symbols of the secret are not counted', '      a[secret[i]]++;\n', '      a[secret[i]] += 0;\n'],
  ['the symbols of the guess are not counted', '      b[guess[i]]++;\n', '      b[guess[i]] += 0;\n'],
  ['the most of the two counts is taken', 'common += Math.min(a[i], b[i]);', 'common += Math.max(a[i], b[i]);'],
  ['only the secret is counted', 'common += Math.min(a[i], b[i]);', 'common += a[i];'],
  ['the last symbol is not counted', 'for (i = 0; i < CD.SYMS; i++) common +=', 'for (i = 0; i < CD.SYMS - 1; i++) common +='],
  ['the exact places are counted twice', 'near: common - exact', 'near: common'],
  ['near has the exact places', '{ exact: exact, near: common - exact }', '{ exact: common, near: common - exact }'],
  ['near is the exact places', '{ exact: exact, near: common - exact }', '{ exact: exact, near: exact }'],

  ['the random of another seed', 'G.rng(seed)', 'G.rng(1)'],
  ['the last symbol is never picked', 'Math.floor(rnd() * CD.SYMS)', 'Math.floor(rnd() * (CD.SYMS - 1))'],
  ['symbols are rounded', 'Math.floor(rnd() * CD.SYMS)', 'Math.round(rnd() * CD.SYMS)'],
  ['a secret of three', 'for (i = 0; i < CD.PEGS; i++) secret.push', 'for (i = 0; i < CD.PEGS - 1; i++) secret.push'],
  ['the seed is not kept', '{ seed: seed, secret: secret,', '{ seed: 0, secret: secret,'],
  ['a game starts with a row', 'rows: [], tries: 0,', 'rows: [[]], tries: 0,'],
  ['a game starts with a guess made', 'tries: 0, won: false', 'tries: 1, won: false'],
  ['a game starts won', 'won: false, over: false', 'won: true, over: false'],
  ['a game starts over', 'won: false, over: false', 'won: false, over: true'],
  ['a game starts with a word told', 'over: false, ev: [] }', 'over: false, ev: [\'guess\'] }'],

  ['no game is not refused', 'if (!s || s.over || !CD.valid(g)) return null;', 'if (s.over || !CD.valid(g)) return null;'],
  ['a guess after the end is taken', 'if (!s || s.over || !CD.valid(g)) return null;', 'if (!s || !CD.valid(g)) return null;'],
  ['a guess that is not valid is taken', 'if (!s || s.over || !CD.valid(g)) return null;', 'if (!s || s.over) return null;'],
  ['the row is the guess itself', 'row = { g: g.slice(),', 'row = { g: g,'],
  ['the row has the wrong exact', 'exact: m.exact, near: m.near };', 'exact: m.near, near: m.near };'],
  ['the row has the wrong near', 'exact: m.exact, near: m.near };', 'exact: m.exact, near: m.exact };'],
  ['the row is not kept', '    s.rows.push(row);\n', '    s.rows.concat([row]);\n'],
  ['the guesses are not counted', '    s.tries++;\n', '    s.tries += 0;\n'],
  ['a guess tells nothing', "    s.ev.push('guess');\n", ''],
  ['three exact places win', 'if (m.exact === CD.PEGS) {', 'if (m.exact === CD.PEGS - 1) {'],
  ['a win is not marked', 's.won = true; s.over = true;', 's.over = true;'],
  ['a win does not end the game', 's.won = true; s.over = true;', 's.won = true;'],
  ['a win tells nothing', "s.ev.push('win'); }", '}'],
  ['the loss comes a guess late', 's.tries >= CD.TRIES)', 's.tries > CD.TRIES)'],
  ['the loss comes a guess early', 's.tries >= CD.TRIES)', 's.tries >= CD.TRIES - 1)'],
  ['a loss does not end the game', "{ s.over = true; s.ev.push('lose'); }", "{ s.ev.push('lose'); }"],
  ['a loss tells nothing', "{ s.over = true; s.ev.push('lose'); }", '{ s.over = true; }'],
  ['a win on the last guess is a loss too', 'else if (s.tries >= CD.TRIES)', 'if (s.tries >= CD.TRIES)'],
  ['a guess gives nothing back', '    return row;\n  };', '    return null;\n  };'],

  ['a win is called lost', "s.won ? 'won' :", "s.won ? 'lost' :"],
  ['a game that goes on is lost', "s.over ? 'lost' : ''", "'lost'"],
  ['a loss is called won', "s.over ? 'lost' : ''", "s.over ? 'won' : ''"],
  ['the record is one more', 's.won ? s.tries : 0', 's.won ? s.tries + 1 : 0'],
  ['a loss has a record', 's.won ? s.tries : 0', 's.tries'],
  ['the record is ten', 's.won ? s.tries : 0', 's.won ? CD.TRIES : 0']
];

const total = S.run(battery, BREAKS, 100);
S.purity();
console.log('checks in the real run: ' + total);
S.end();
