/* node tests/games-pairs.test.js: the rules of «أزواج» (the pairs game) in assets/www/games-pairs-core.js.
   1) the real file: the deal (every picture twice, a fair shuffle, three sizes, the same seed the same deal), turning cards (first, match, miss, turning back, taps while a wrong pair
      shows, cards that cannot be turned, bad indexes), the win, and bots that play whole games while the invariants are checked after every card
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice, so a check that can no longer fail is found here
   3) the file itself: plain ES5, no page, no storage, no network, no clock, no random number except the seeded one, and games-core.js left as it was
   FAYYAD_ROOT=<dir> points at another copy of the work folder (used by nobody but a mutation run). */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.FAYYAD_ROOT || path.join(__dirname, '..');
const WWW = path.join(ROOT, 'assets', 'www');
const CORE = fs.readFileSync(path.join(WWW, 'games-core.js'), 'utf8');
const SRC = fs.readFileSync(path.join(WWW, 'games-pairs-core.js'), 'utf8');

function load(source, withCore) {
  const ctx = vm.createContext({});
  if (withCore !== false) vm.runInContext(CORE, ctx, { filename: 'games-core.js' });
  vm.runInContext(source, ctx, { filename: 'games-pairs-core.js' });
  return vm.runInContext('typeof GAMEC === "undefined" ? undefined : GAMEC', ctx);
}

function battery(G) {
  const f = []; let n = 0;
  const ok = (c, m) => { n++; if (!c) f.push(m); };
  const P = G.pairs;
  const drain = s => s.ev.splice(0);
  const has = (e, k) => e.indexOf(k) >= 0;
  const SIZES = [{ cols: 4, rows: 3, pairs: 6 }, { cols: 4, rows: 4, pairs: 8 }, { cols: 4, rows: 6, pairs: 12 }];
  const snap = s => JSON.stringify([s.cards, s.first, s.miss, s.moves, s.found, s.over, s.ev]);
  /* a deal where the pictures lie in a known order: 0 0 1 1 2 2 ... */
  const known = (size) => { const s = P.create(3, size); s.cards.forEach((c, i) => { c.k = Math.floor(i / 2); }); return s; };
  /* the same but the second copy of every picture is at the far end: i and i + n are a pair */
  const spread = (size) => { const s = P.create(3, size); s.cards.forEach((c, i) => { c.k = i % s.n; }); return s; };

  /* ---------- the deal ---------- */
  SIZES.forEach((z, size) => {
    const s = P.create(11, size);
    ok(s.cols === z.cols && s.rows === z.rows && s.n === z.pairs && s.size === size, 'size ' + size + ': ' + z.cols + ' x ' + z.rows + ' with ' + z.pairs + ' pairs');
    ok(s.cards.length === 2 * z.pairs && s.cols * s.rows === s.cards.length, 'size ' + size + ': the cards fill the grid');
    const count = {};
    s.cards.forEach(c => { count[c.k] = (count[c.k] || 0) + 1; });
    const keys = Object.keys(count);
    ok(keys.length === z.pairs && keys.every(k => count[k] === 2), 'size ' + size + ': every picture is there exactly twice');
    ok(keys.every(k => +k >= 0 && +k < P.SYMS && (+k) % 1 === 0), 'size ' + size + ': the pictures are among the twelve');
    ok(s.cards.every(c => c.up === false && c.done === false), 'size ' + size + ': every card is face down');
    ok(s.first === -1 && s.miss === null && s.moves === 0 && s.found === 0 && s.over === false && s.ev.length === 0, 'size ' + size + ': a new game has not begun');
  });
  {
    ok(P.create(5, 3).n === 6 && P.create(5, -1).n === 6 && P.create(5, '1').n === 6 && P.create(5, undefined).n === 6 && P.create(5).size === 0, 'any size other than 1 or 2 is the small one');
    ok(P.create(5, 1).n === 8 && P.create(5, 2).n === 12, 'sizes 1 and 2 are the middle and the large one');
    ok(!!P.create(undefined, 1) && !!P.create(NaN, 1) && !!P.create(-9, 1) && !!P.create(2 ** 40, 1), 'a missing, broken, negative or huge seed still gives a deal');
    ok(P.SYMS === 12, 'twelve pictures to pick from');
    ok(P.LOOK >= 0.4 && P.LOOK <= 1.5, 'a wrong pair stays up for a short moment (' + P.LOOK + ' s)');
    ok(P.SIZES.length === 3 && P.SIZES.every((z, i) => z.cols === SIZES[i].cols && z.rows === SIZES[i].rows && z.pairs === SIZES[i].pairs), 'the size table is the one above');
  }
  {
    const a = JSON.stringify(P.create(77, 2).cards), b = JSON.stringify(P.create(77, 2).cards), c = JSON.stringify(P.create(78, 2).cards);
    ok(a === b, 'the same seed gives the same deal');
    ok(a !== c, 'another seed gives another deal');
    const seen = {}; for (let i = 0; i < 100; i++) seen[JSON.stringify(P.create(i * 7919 + 1, 1).cards)] = 1;
    ok(Object.keys(seen).length >= 99, '100 seeds give (nearly) 100 different deals (' + Object.keys(seen).length + ')');
    ok(P.create(77, 0).seed === 77 && P.create(-1, 0).seed === 4294967295, 'the seed is kept as a whole number');
  }
  {
    /* fairness: which picture lies where, over many deals of the middle size */
    const r = G.rng(424242), N = 3000, at0 = new Array(P.SYMS).fill(0), at15 = new Array(P.SYMS).fill(0);
    let adj = 0, usedCount = new Array(P.SYMS).fill(0), partner = 0;
    for (let i = 0; i < N; i++) {
      const s = P.create(Math.floor(r() * 4294967296), 1);
      at0[s.cards[0].k]++; at15[s.cards[15].k]++;
      if (s.cards[0].k === s.cards[1].k) adj++;
      const seen = {}; s.cards.forEach(c => { seen[c.k] = 1; }); Object.keys(seen).forEach(k => usedCount[k]++);
      const first = s.cards.findIndex((c, ix) => ix > 0 && c.k === s.cards[0].k); partner += first;
    }
    const exp = N / P.SYMS;
    ok(at0.every(c => c > exp * 0.7 && c < exp * 1.3), 'the first place gets every picture about equally (' + Math.min.apply(null, at0) + ' to ' + Math.max.apply(null, at0) + ' of ' + exp + ' each)');
    ok(at15.every(c => c > exp * 0.7 && c < exp * 1.3), 'so does the last place');
    ok(usedCount.every(c => c > N * 8 / 12 * 0.9 && c < N * 8 / 12 * 1.1), 'every picture is used in about two deals of three at the middle size');
    ok(adj / N > 0.03 && adj / N < 0.11, 'the two copies of a picture lie side by side now and then, as often as chance says (' + (adj / N * 100).toFixed(1) + '% against 6.7%)');
    ok(Math.abs(partner / N - 8.5) < 0.5, 'the partner of the first card is anywhere from place 2 to 16, on average the middle (' + (partner / N).toFixed(2) + ')');
  }

  /* ---------- turning a card ---------- */
  {
    const s = known(0);
    ok(P.flip(s, 0) === 'first', 'the first card of a move is "first"');
    ok(s.cards[0].up === true && s.first === 0 && s.moves === 0 && s.found === 0, 'it is up, remembered, and no move is counted yet');
    ok(JSON.stringify(drain(s)) === '["flip"]', 'one flip event');
    const before = snap(s);
    ok(P.flip(s, 0) === 'none' && snap(s) === before, 'the same card again does nothing');
    ok(P.flip(s, 1) === 'match', 'the other copy is a match');
    ok(s.cards[0].done && s.cards[1].done && s.cards[0].up && s.cards[1].up, 'both cards stay up and are done');
    ok(s.found === 1 && s.moves === 1 && s.first === -1 && s.miss === null && !s.over, 'one pair, one move, nothing waiting');
    ok(JSON.stringify(drain(s)) === '["flip","match"]', 'the events are flip, match');
    ok(P.flip(s, 0) === 'none' && P.flip(s, 1) === 'none', 'a done card cannot be turned');
    ok(s.moves === 1 && s.ev.length === 0, 'and nothing is counted for it');
  }
  {
    const s = known(0);
    P.flip(s, 0); drain(s);
    ok(P.flip(s, 2) === 'miss', 'another picture is a miss');
    ok(s.cards[0].up && s.cards[2].up && !s.cards[0].done && !s.cards[2].done, 'both stay up for a look and are not done');
    ok(s.miss && s.miss[0] === 0 && s.miss[1] === 2 && s.first === -1, 'the wrong pair is remembered and no first card waits');
    ok(s.moves === 1 && s.found === 0, 'a miss is a move');
    ok(JSON.stringify(drain(s)) === '["flip","miss"]', 'the events are flip, miss');
    ok(P.resolve(s) === true, 'the pair turns back');
    ok(!s.cards[0].up && !s.cards[2].up && s.miss === null, 'both are face down again');
    ok(JSON.stringify(drain(s)) === '["hide"]', 'the event is hide');
    ok(P.resolve(s) === false && s.ev.length === 0, 'turning back again does nothing');
    ok(P.resolve(known(0)) === false, 'turning back with nothing wrong does nothing');
  }
  {
    /* a tap while the wrong pair is still showing */
    const s = known(0); P.flip(s, 0); P.flip(s, 2); drain(s);
    ok(P.flip(s, 4) === 'first', 'a card tapped while a wrong pair shows becomes the first card of the next move');
    ok(!s.cards[0].up && !s.cards[2].up && s.cards[4].up && s.miss === null && s.first === 4, 'and the wrong pair turned back first');
    ok(JSON.stringify(drain(s)) === '["hide","flip"]', 'the events are hide, flip');
    const t = known(0); P.flip(t, 0); P.flip(t, 2); drain(t);
    ok(P.flip(t, 0) === 'first' && t.cards[0].up && !t.cards[2].up && t.first === 0, 'tapping one of the two wrong cards turns the pair back and picks that one again');
    const u = known(0); P.flip(u, 0); P.flip(u, 1); P.flip(u, 2); P.flip(u, 4); drain(u);
    ok(P.flip(u, 0) === 'none' && u.miss && u.miss[0] === 2, 'a done card tapped while a wrong pair shows does nothing, and the wrong pair stays');
    const v = known(0); P.flip(v, 0); P.flip(v, 2); P.flip(v, 4); drain(v);
    ok(P.flip(v, 4) === 'none', 'the first card of a move cannot be turned twice');
    ok(P.flip(v, 6) === 'miss' && v.moves === 2, 'and the next card completes the move');
  }
  {
    const s = known(1), before = snap(s);
    const bad = [-1, 16, 99, 1.5, NaN, '3', null, undefined, Infinity, -Infinity, {}, [], true];
    ok(bad.every(i => P.flip(s, i) === 'none'), 'a place that is not a whole number from 0 to 15 does nothing');
    ok(snap(s) === before, 'and changes nothing');
    ok(P.flip(s, 15) === 'first' && P.flip(s, 0) === 'miss', 'the first and the last place both work');
  }
  {
    const s = known(0);
    for (let i = 0; i < 12; i += 2) { P.flip(s, i); const r = P.flip(s, i + 1); if (i < 10 && r !== 'match') ok(false, 'a pair side by side is a match'); }
    ok(s.over === true && s.found === 6 && s.moves === 6, 'six pairs in a row: over, six found, six moves');
    ok(s.ev.filter(e => e === 'win').length === 1 && s.ev[s.ev.length - 1] === 'win', 'one win event, last');
    const before = snap(s);
    ok(P.flip(s, 0) === 'none' && P.flip(s, 5) === 'none' && P.resolve(s) === false && snap(s) === before, 'after the win nothing can be turned');
    const t = known(0);
    for (let i = 0; i < 10; i += 2) { P.flip(t, i); P.flip(t, i + 1); }
    ok(!t.over && t.found === 5, 'five of six pairs is not the end');
    ok(P.flip(t, 10) === 'first' && P.flip(t, 11) === 'match' && t.over, 'the last pair ends it');
    const u = spread(0);
    ok(P.flip(u, 0) === 'first' && P.flip(u, 6) === 'match' && P.flip(u, 1) === 'first' && P.flip(u, 8) === 'miss', 'pairs far apart work the same');
  }

  /* ---------- the invariants ---------- */
  const inv = (s, v) => {
    const bad = m => { if (v.length < 6) v.push(m); };
    const up = s.cards.filter(c => c.up && !c.done).length, done = s.cards.filter(c => c.done).length;
    if (up !== (s.first >= 0 ? 1 : 0) + (s.miss ? 2 : 0)) bad('face-up cards: ' + up + ' with first ' + s.first + ' and miss ' + JSON.stringify(s.miss));
    if (s.cards.some(c => c.done && !c.up)) bad('a done card is face down');
    if (done !== 2 * s.found) bad('done cards ' + done + ' but found ' + s.found);
    if (s.over !== (s.found === s.n)) bad('over does not match found');
    if (s.moves < s.found) bad('fewer moves than pairs found');
    if (s.first >= 0 && (s.cards[s.first].done || !s.cards[s.first].up)) bad('the first card is not up or is done');
    if (s.miss && (s.miss[0] === s.miss[1] || s.cards[s.miss[0]].k === s.cards[s.miss[1]].k || s.cards[s.miss[0]].done || s.cards[s.miss[1]].done)) bad('the wrong pair is not wrong');
    if (s.first >= 0 && s.miss) bad('a first card and a wrong pair at once');
  };
  const play = (seed, size, strategy) => {
    const s = P.create(seed, size), v = [], rnd = G.rng(seed ^ 0xabcdef), known = {};
    let guard = 0, flips = 0;
    const maxIt = strategy === 'random' ? 12 * s.n * s.n : 12 * s.n;       /* a game that is not over by then is broken, and the test must not wait for it */
    const hidden = () => { const r = []; s.cards.forEach((c, i) => { if (!c.done && !c.up) r.push(i); }); return r; };
    const turn = i => { const r = P.flip(s, i); flips++; if (s.cards[i]) known[i] = s.cards[i].k; s.ev.length = 0; inv(s, v); return r; };
    while (!s.over && guard++ < maxIt) {
      if (s.miss && rnd() < 0.5) { P.resolve(s); s.ev.length = 0; inv(s, v); }
      if (strategy === 'random') {
        const h = hidden(); const a = h[Math.floor(rnd() * h.length)]; turn(a);
        if (s.miss === null && s.first >= 0) { const h2 = hidden(); turn(h2[Math.floor(rnd() * h2.length)]); }
      } else {
        /* perfect memory: a known pair first, else one new card, and its partner when it is known */
        let pairAt = null;
        const byK = {};
        Object.keys(known).forEach(i => { i = +i; if (s.cards[i].done) return; (byK[known[i]] = byK[known[i]] || []).push(i); });
        Object.keys(byK).forEach(k => { if (byK[k].length === 2 && !pairAt) pairAt = byK[k]; });
        if (pairAt) { turn(pairAt[0]); turn(pairAt[1]); continue; }
        const h = hidden().filter(i => known[i] === undefined);
        const a = h[Math.floor(rnd() * h.length)]; turn(a);
        const partner = Object.keys(known).map(Number).find(i => i !== a && !s.cards[i].done && known[i] === s.cards[a].k);
        if (partner !== undefined) turn(partner);
        else { const h2 = hidden().filter(i => known[i] === undefined && i !== a); turn(h2[Math.floor(rnd() * h2.length)]); }
      }
    }
    return { s, v, flips };
  };
  {
    let viol = 0, all = true, firstBad = '';
    const stat = [0, 0, 0].map(() => ({ tot: 0, min: 1e9, max: 0, cnt: 0 }));
    SIZES.forEach((z, size) => {
      for (let i = 0; i < 150; i++) {
        const r = play(1000 + i * 31 + size, size, 'memory');
        viol += r.v.length; if (r.v.length && !firstBad) firstBad = r.v[0];
        if (!r.s.over) all = false;
        const st = stat[size]; st.tot += r.s.moves; st.min = Math.min(st.min, r.s.moves); st.max = Math.max(st.max, r.s.moves); st.cnt++;
      }
    });
    ok(viol === 0, 'the invariants hold after every card of 450 games with perfect memory (' + (firstBad || 'none broken') + ')');
    ok(all, 'every one of them ends in a win');
    SIZES.forEach((z, size) => {
      const st = stat[size], avg = st.tot / st.cnt;
      ok(st.min >= z.pairs && st.max <= 2 * z.pairs, 'size ' + size + ': with perfect memory a game takes between ' + z.pairs + ' and ' + 2 * z.pairs + ' moves (' + st.min + ' to ' + st.max + ')');
      ok(avg > 1.25 * z.pairs && avg < 1.85 * z.pairs, 'size ' + size + ': on average ' + avg.toFixed(1) + ' moves for ' + z.pairs + ' pairs (about 1.6 times the pairs)');
    });
    let rviol = 0, rall = true; const rtot = [0, 0, 0];
    SIZES.forEach((z, size) => {
      for (let i = 0; i < 60; i++) {
        const r = play(5000 + i * 17 + size, size, 'random');
        rviol += r.v.length; if (!r.s.over) rall = false; rtot[size] += r.s.moves;
      }
    });
    ok(rviol === 0 && rall, 'a bot with no memory also keeps the invariants and finishes (' + rviol + ' broken)');
    ok(SIZES.every((z, size) => rtot[size] / 60 > 2 * z.pairs && rtot[size] / 60 > stat[size].tot / stat[size].cnt * 1.5), 'with no memory it takes clearly more moves than with perfect memory');
    ok(rtot[2] / 60 > rtot[1] / 60 && rtot[1] / 60 > rtot[0] / 60, 'and a bigger size takes more moves');
    const a = play(321, 1, 'memory'), b = play(321, 1, 'memory'), c = play(322, 1, 'memory');
    ok(a.s.moves === b.s.moves && a.flips === b.flips && JSON.stringify(a.s.cards) === JSON.stringify(b.s.cards), 'the same seed and the same play give the same game');
    ok(JSON.stringify(a.s.cards) !== JSON.stringify(c.s.cards), 'another seed gives another game');
  }

  return { f, n };
}

function hasExactlyOnce(src, old) { return src.split(old).length === 2; }

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

// ---- 1. the real file
const GREAL = load(SRC);
const real = battery(GREAL);
real.f.forEach(m => console.log('FAIL: ' + m));
fail += real.f.length; pass += real.n - real.f.length;
ok(real.n >= 80, 'the battery has at least 80 checks (it has ' + real.n + ')');

// ---- 2. deliberate breakages
const BREAKS = [
  ['two different pictures are a pair', 'if (d.k === c.k) {', 'if (d.k !== c.k) {'],
  ['every two cards are a pair', 'if (d.k === c.k) {', 'if (true) {'],
  ['no two cards are a pair', 'if (d.k === c.k) {', 'if (false) {'],
  ['a pair is not marked done', 'd.done = true; c.done = true;', 'd.done = true;'],
  ['a pair is not counted', 's.found++;', ''],
  ['a pair is counted twice', 's.found++;', 's.found += 2;'],
  ['the win comes one pair early', 'if (s.found >= s.n) { s.over = true;', 'if (s.found >= s.n - 1) { s.over = true;'],
  ['the win never comes', 'if (s.found >= s.n) { s.over = true;', 'if (s.found > s.n) { s.over = true;'],
  ['the win is not announced', 's.over = true; s.ev.push(\'win\');', 's.over = true;'],
  ['a move is counted for every card', 's.first = i; return \'first\';', 's.first = i; s.moves++; return \'first\';'],
  ['a move is counted twice', 'd = s.cards[s.first];\n    s.moves++;', 'd = s.cards[s.first];\n    s.moves += 2;'],
  ['a move is never counted', 'd = s.cards[s.first];\n    s.moves++;', 'd = s.cards[s.first];'],
  ['a wrong pair is forgotten', 's.miss = [s.first, i]; s.first = -1;', 's.first = -1;'],
  ['the first card is not forgotten after a miss', 's.miss = [s.first, i]; s.first = -1;', 's.miss = [s.first, i];'],
  ['the first card is not forgotten after a pair', 'c.done = true; s.first = -1; s.found++;', 'c.done = true; s.found++;'],
  ['a wrong pair is not announced', 's.ev.push(\'miss\');', ''],
  ['a pair is not announced', 's.ev.push(\'match\');', ''],
  ['a turn is not announced', 's.ev.push(\'flip\');\n    if (s.first < 0)', 'if (s.first < 0)'],
  ['one card stays up after the look', 's.cards[s.miss[1]].up = false;', ''],
  ['the other card stays up after the look', 's.cards[s.miss[0]].up = false;', ''],
  ['the wrong pair is not cleared', 's.miss = null;\n    s.ev.push(\'hide\');', 's.ev.push(\'hide\');'],
  ['turning back does not say so', 's.ev.push(\'hide\');', ''],
  ['a tap during the look does not turn the pair back', 'if (s.miss) P.resolve(s);', ''],
  ['a done card can be turned', 'if (c.done) return \'none\';', ''],
  ['a card that is up can be turned again', 'if (c.up) return \'none\';', ''],
  ['a tap on a done card ends the look', 'if (c.done) return \'none\';\n    if (s.miss) P.resolve(s);', 'if (s.miss) P.resolve(s);\n    if (c.done) return \'none\';'],
  ['a place that is not a number is accepted', 'typeof i !== \'number\' ||', ''],
  ['half a place is accepted', 'i % 1 !== 0 ||', ''],
  ['a place below 0 is accepted', 'i < 0 ||', ''],
  ['the place after the last is accepted', 'i >= s.cards.length', 'i > s.cards.length'],
  ['the deck is not shuffled', 'shuffle(cards, rnd);', ''],
  ['the pictures are always the same', 'shuffle(ids, rnd);', ''],
  ['a picture has no partner', 'cards.push({ k: ids[i], up: false, done: false });\n      cards.push({ k: ids[i], up: false, done: false });', 'cards.push({ k: ids[i], up: false, done: false });\n      cards.push({ k: ids[(i + 1) % P.SYMS], up: false, done: false });'],
  ['the shuffle is weak', 'j = Math.floor(rnd() * (i + 1));', 'j = Math.floor(rnd() * (i + 1)) % 2;'],
  ['the shuffle leaves out the last place', 'j = Math.floor(rnd() * (i + 1));', 'j = Math.floor(rnd() * i);'],
  ['the seed is ignored', 'rnd = G.rng(seed)', 'rnd = G.rng(1)'],
  ['the middle size has seven pairs', '{ cols: 4, rows: 4, pairs: 8 }', '{ cols: 4, rows: 4, pairs: 7 }'],
  ['the large size is 5 rows', '{ cols: 4, rows: 6, pairs: 12 }', '{ cols: 4, rows: 5, pairs: 10 }'],
  ['the cards stay up very long', 'LOOK: 0.9', 'LOOK: 9'],
  ['only eleven pictures', 'SYMS: 12', 'SYMS: 11'],
  ['size 2 is taken for size 0', 'var k = size === 1 || size === 2 ? size : 0', 'var k = size === 1 ? size : 0']
];
let caught = 0;
BREAKS.forEach(b => {
  const [name, old, rep] = b;
  if (!hasExactlyOnce(SRC, old)) { ok(false, 'the breakage "' + name + '" does not match the file exactly once, so it tests nothing'); return; }
  let found = 0;
  const t0 = Date.now();
  try {
    const r = battery(load(SRC.split(old).join(rep)));
    found = r.f.length;
  } catch (e) { found = 1; }
  if (process.env.DUEL_TIMES) console.log((Date.now() - t0) + ' ms  ' + name);
  if (found) caught++;
  ok(found > 0, 'the breakage "' + name + '" is noticed');
});
ok(caught === BREAKS.length, 'every deliberate breakage is caught (' + caught + ' of ' + BREAKS.length + ')');

// ---- 3. the file itself
{
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/=>|`|\bconst\b|\blet\b|\.\.\.|\bclass\s+\w|\basync\b|\bawait\b|\byield\b|\bimport\b|\bexport\b/.test(code), 'plain ES5 (no arrows, template strings, const, let, spread, classes)');
  ok(!/\beval\s*\(|\bFunction\s*\(|setTimeout|setInterval|requestAnimationFrame|\bdocument\b|\bwindow\.|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|\binnerHTML\b|\bAndroid\b|\bDate\b|Math\.random|performance\./.test(code),
    'it runs no text, touches no page, storage, network or clock and uses no unseeded random');
  ok(/^\/\*[\s\S]*?\*\/\s*\(function \(W\) \{\s*'use strict';/.test(SRC), 'one closed block in strict mode');
  let acorn = null;
  for (const t of ['acorn', '/opt/npm-tools/node_modules/acorn', '/opt/node-tools/node_modules/acorn']) { try { acorn = require(t); break; } catch (e) { /* next */ } }
  if (acorn) {
    let parsed = true; try { acorn.parse(SRC, { ecmaVersion: 5 }); } catch (e) { parsed = false; console.log(String(e)); }
    ok(parsed, 'the file parses as ES5');
  }
  ok(GREAL && GREAL.pairs && typeof GREAL.pairs.create === 'function' && typeof GREAL.pairs.flip === 'function' && typeof GREAL.pairs.resolve === 'function', 'the file adds pairs with create, flip and resolve to GAMEC');
  ok(GREAL && typeof GREAL.rng === 'function' && GREAL.snake && GREAL.crates, 'the two older games and the random are still there');
  ok(Object.keys(GREAL).sort().join(',') === 'crates,pairs,rng,snake', 'GAMEC holds exactly rng, snake, crates and pairs');
  ok(load(SRC, false) === undefined, 'without games-core.js loaded the file does nothing and does not fail');
  const g1 = load(SRC), g2 = load(SRC);
  ok(g1.pairs !== g2.pairs, 'two loads do not share state');
  ok(g1.rng(5)() === GREAL.rng(5)(), 'the random of games-core.js is not changed by this file');
}

console.log(fail ? ('FAILED: ' + fail + ' of ' + (pass + fail)) : ('all ' + pass + ' checks passed'));
process.exit(fail ? 1 : 0);
