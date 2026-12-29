/* node tests/games-seeds.test.js: the rules of «المنقلة» (the seed board game) in assets/www/games-seeds-core.js.
   1) the real file: the start, the sowing (the other store is skipped), the extra turn, the capture, the end and the sweep, what is not allowed, whole games played at random while the
      invariants are checked after every move, and the three levels of the computer (the slow games between the levels run only here)
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-seeds-core.js', 'seeds');

function battery(L, deep) {
  const c = S.counter(), ok = c.ok, near = c.near, G = L.G, SD = G.seeds;
  const total = s => s.pits.reduce((a, b) => a + b, 0);
  const blank = (mode, level) => { const s = SD.create(5, 4, mode, level); s.pits.fill(0); return s; };
  const put = (s, o) => { Object.keys(o).forEach(k => { s.pits[+k] = o[k]; }); return s; };
  const snap = s => JSON.stringify([s.pits, s.turn, s.moves, s.over]);

  /* ---------- the start ---------- */
  {
    const s = SD.create(7);
    ok(s.n === 5 && s.pits.length === 12, 'five pits on each side and a store at each end');
    ok(s.pits[5] === 0 && s.pits[11] === 0, 'both stores are empty');
    ok([0, 1, 2, 3, 4, 6, 7, 8, 9, 10].every(i => s.pits[i] === 4), 'four seeds in every pit by default');
    ok(total(s) === 40 && s.turn === 'a' && s.over === '' && s.moves === 0 && s.last === null, 'a new game: 40 seeds, a to move, nothing played');
    ok(SD.create(7, 3).pits[0] === 3 && total(SD.create(7, 3)) === 30, 'three seeds in a pit when asked');
    ok(SD.create(7, 7).pits[0] === 4 && SD.create(7, '3').pits[0] === 4 && SD.create(7, null).pits[0] === 4, 'any other number of seeds is four');
    ok(SD.create(7).mode === 'cpu' && SD.create(7, 4, 'two').mode === 'two' && SD.create(7, 4, 'x').mode === 'cpu', 'only the word two gives a game for two people');
    ok(SD.create(7, 4, 'cpu', 1).level === 1 && SD.create(7, 4, 'cpu', 2).level === 2 && SD.create(7, 4, 'cpu', 9).level === 0 && SD.create(7, 4, 'cpu', '2').level === 0, 'the level is 0, 1 or 2 and anything else is 0');
    ok(!!SD.create(undefined) && !!SD.create(NaN) && !!SD.create(-3) && !!SD.create(2 ** 40), 'a missing, broken, negative or huge seed still gives a game');
    ok(SD.create(9).rnd() === SD.create(9).rnd() && SD.create(9).rnd() !== SD.create(10).rnd(), 'the same seed gives the same random numbers');
    ok(SD.legal(s, 'a').join() === '0,1,2,3,4' && SD.legal(s, 'b').join() === '6,7,8,9,10', 'the legal slots of each side');
  }

  /* ---------- sowing ---------- */
  {
    const s = SD.create(7);
    ok(SD.sow(s, 0) === true, 'a legal move is accepted');
    ok(s.pits.join() === '0,5,5,5,5,0,4,4,4,4,4,0' && s.turn === 'b' && s.moves === 1, 'the seeds of pit 0 go one by one into pits 1 to 4 and the turn passes');
    ok(s.last.path.join() === '1,2,3,4' && s.last.extra === false && s.last.cap === 0 && s.last.who === 'a' && s.last.pit === 0, 'the move is described: slots, no extra turn, no capture, who and where');
    ok(s.ev.indexOf('sow') >= 0 && s.ev.indexOf('extra') < 0, 'a sow is announced');
  }
  {
    const s = SD.create(7);
    SD.sow(s, 1);
    ok(s.pits[5] === 1 && s.last.extra === true && s.turn === 'a' && s.ev.indexOf('extra') >= 0, 'the last seed in your store gives you another turn');
    ok(s.last.path.join() === '2,3,4,5', 'the path of the extra turn move');
    SD.sow(s, 0);
    ok(s.turn === 'b', 'the turn passes after a move that does not end in the store');
    SD.sow(s, 7);
    ok(s.pits[11] === 1 && s.turn === 'b' && s.last.who === 'b' && s.last.path.join() === '8,9,10,11', 'the other side has its own store and its own extra turn');
  }
  {
    const s = put(blank(), { 4: 12, 6: 1 });
    SD.sow(s, 4);
    ok(s.last.path.join() === '5,6,7,8,9,10,0,1,2,3,4,5', 'twelve seeds from pit 4 go all the way round and skip the other store');
    ok(s.pits[11] === 0 && s.pits[5] === 2 && s.last.extra === true, 'the other store got nothing, yours got two, and the last seed was in your store');
  }
  {
    const s = put(blank(), { 10: 13, 0: 1 });
    s.turn = 'b';
    SD.sow(s, 10);
    ok(s.last.path.join() === '11,0,1,2,3,4,6,7,8,9,10,11,0', 'the other side skips your store as well');
    ok(s.pits[5] === 0 && s.pits[11] === 2 && s.turn === 'a' && s.last.cap === 0, 'your store got nothing, and a last seed on your side is no capture for the other side');
  }

  /* ---------- the capture ---------- */
  {
    const s = put(blank(), { 0: 1, 9: 3, 3: 2, 7: 2 });
    SD.sow(s, 0);
    ok(s.pits[5] === 4 && s.pits[1] === 0 && s.pits[9] === 0 && s.last.cap === 4 && s.last.capPit === 9 && s.ev.indexOf('capture') >= 0, 'the last seed in an empty pit of yours takes the seeds across and goes with them into your store');
    ok(total(s) === 8 && s.turn === 'b', 'the seeds are all still there and the turn passes');
  }
  {
    const s = put(blank(), { 0: 1, 3: 2, 7: 2 });
    SD.sow(s, 0);
    ok(s.pits[1] === 1 && s.pits[5] === 0 && s.last.cap === 0, 'an empty pit with nothing across from it takes nothing');
  }
  {
    const s = put(blank(), { 0: 1, 1: 1, 9: 3, 3: 2, 7: 2 });
    SD.sow(s, 0);
    ok(s.pits[1] === 2 && s.pits[9] === 3 && s.pits[5] === 0, 'a pit that already had a seed takes nothing');
  }
  {
    const s = put(blank(), { 4: 3, 3: 1, 8: 2 });
    SD.sow(s, 4);
    ok(s.last.path.join() === '5,6,7' && s.pits[7] === 1 && s.last.cap === 0 && s.pits[3] === 1, 'an empty pit on the other side takes nothing from your side');
  }
  {
    const s = put(blank(), { 6: 1, 9: 1, 3: 2, 4: 1, 0: 1 });
    s.turn = 'b';
    SD.sow(s, 6);
    ok(s.pits[11] === 3 && s.pits[7] === 0 && s.pits[3] === 0 && s.last.cap === 3 && s.last.capPit === 3, 'the other side captures the same way, into its own store');
  }
  {
    const s = put(blank(), { 0: 11, 9: 1, 3: 1 });
    SD.sow(s, 0);
    ok(s.last.path.join() === '1,2,3,4,5,6,7,8,9,10,0' && s.last.cap === 2, 'eleven seeds from pit 0 come back to pit 0 itself and capture across it');
  }

  /* ---------- the end ---------- */
  {
    const s = put(blank(), { 4: 1, 6: 2, 8: 3, 5: 10, 11: 4 });
    SD.sow(s, 4);
    ok(s.over === 'a' && s.pits[5] === 11 && s.pits[11] === 9, 'when your side is empty the other side keeps its seeds in its store, and the bigger store wins');
    ok([0, 1, 2, 3, 4, 6, 7, 8, 9, 10].every(i => s.pits[i] === 0) && total(s) === 20 && s.last.sweep === 5 && s.ev.indexOf('over') >= 0, 'every pit is empty, nothing was lost, the sweep is told');
    const before = snap(s);
    ok(SD.sow(s, 6) === false && snap(s) === before, 'nothing can be played after the end');
    ok(SD.pick(s) === -1, 'the computer finds nothing to play after the end');
  }
  {
    const s = put(blank(), { 4: 1, 6: 2, 5: 5, 11: 4 });
    SD.sow(s, 4);
    ok(s.pits[5] === 6 && s.pits[11] === 6 && s.over === 'draw', 'equal stores are a draw');
  }
  {
    const s = put(blank(), { 4: 1, 6: 1, 5: 3, 11: 9, 3: 0 });
    s.turn = 'b'; s.pits[6] = 1;
    SD.sow(s, 6);
    ok(s.pits[11] === 9 && s.pits[7] === 1 && s.over === '', 'a move that leaves seeds on both sides does not end the game');
  }
  {
    const s = put(blank(), { 0: 1, 9: 3, 5: 2, 11: 1 });
    SD.sow(s, 0);
    ok(s.over === 'a' && s.pits[5] === 6 && s.pits[11] === 1, 'a capture that takes the last seeds of the other side ends the game');
  }

  /* ---------- what is not allowed ---------- */
  {
    const s = SD.create(7), before = snap(s);
    const bad = [5, 11, -1, 12, 6, 10, 2.5, NaN, Infinity, '1', null, undefined, {}, [1]];
    ok(bad.every(i => SD.sow(s, i) === false) && snap(s) === before, 'an opponent pit, a store, a slot outside the board, a fraction or anything that is not a number is refused and changes nothing');
    const e = put(blank(), { 1: 3, 8: 2 });
    ok(SD.sow(e, 0) === false && SD.canPlay(e, 1) === true && SD.canPlay(e, 0) === false, 'an empty pit cannot be played');
    ok(SD.legal(e, 'a').join() === '1' && SD.legal(e, 'b').join() === '8', 'only pits with seeds are legal');
    e.turn = 'b';
    ok(SD.sow(e, 1) === false && SD.sow(e, 8) === true, 'it is only ever the turn of one side');
  }

  /* ---------- whole games at random: the invariants after every move ---------- */
  {
    const rnd = G.rng(99);
    let bad = '', ended = 0, longest = 0, extras = 0, caps = 0;
    for (let g = 0; g < 80 && !bad; g++) {
      const k = g % 2 ? 3 : 4, s = SD.create(1000 + g, k, 'two'), T = 10 * k;
      let prevA = 0, prevB = 0;
      while (!s.over && s.moves < SD.MAXMOVES + 5 && !bad) {
        const mv = SD.legal(s, s.turn);
        if (!mv.length) { bad = 'no move for ' + s.turn + ' in a game that goes on'; break; }
        const who = s.turn, i = mv[Math.floor(rnd() * mv.length)];
        if (!SD.sow(s, i)) { bad = 'a legal move was refused'; break; }
        if (total(s) !== T) bad = 'seeds were made or lost';
        if (s.pits.some(v => v < 0 || v % 1 !== 0)) bad = 'a pit is negative or broken';
        if (s.pits[5] < prevA || s.pits[11] < prevB) bad = 'a store went down';
        if (s.last.extra && !s.over && s.turn !== who) bad = 'an extra turn passed the turn';
        if (!s.last.extra && !s.over && s.turn === who) bad = 'the turn did not pass';
        if (s.last.path.indexOf(who === 'a' ? 11 : 5) >= 0) bad = 'a seed went into the other store';
        if (s.last.extra) extras++;
        if (s.last.cap) caps++;
        prevA = s.pits[5]; prevB = s.pits[11];
      }
      if (!bad) {
        if (!s.over) bad = 'a game did not end';
        else {
          ended++; longest = Math.max(longest, s.moves);
          const sa = s.pits[5], sb = s.pits[11];
          if (sa + sb !== T) bad = 'the stores do not hold all the seeds at the end';
          if (s.over !== (sa > sb ? 'a' : sb > sa ? 'b' : 'draw')) bad = 'the winner does not match the stores';
          if (s.moves > SD.MAXMOVES) bad = 'a game ran past the limit';
        }
      }
    }
    ok(!bad, 'eighty random games: ' + (bad || 'seeds kept, no negative pit, stores only grow, turns right, no seed in the other store, every game ends with the right winner'));
    ok(ended === 80 && extras > 100 && caps > 20, 'the random games had extra turns and captures in them (' + extras + ', ' + caps + ')');
  }

  /* ---------- the computer ---------- */
  {
    let allLegal = true, played = 0;
    for (let lv = 0; lv < 3; lv++) {
      const rnd = G.rng(50 + lv);
      for (let g = 0; g < 12; g++) {
        const s = SD.create(300 + g, 4, 'two', lv);
        for (let t = 0; t < 30 && !s.over; t++) {
          const i = SD.pick(s), mv = SD.legal(s, s.turn);
          if (mv.indexOf(i) < 0) { allLegal = false; break; }
          SD.sow(s, rnd() < 0.5 ? i : mv[Math.floor(rnd() * mv.length)]); played++;
        }
      }
    }
    ok(allLegal && played > 400, 'the computer always names a legal slot, at every level (' + played + ' positions)');
    const e = put(blank(), { 8: 2 });
    ok(SD.pick(e) === -1, 'it finds nothing when its side has no seeds');
    const one = put(blank(), { 2: 3, 7: 1 });
    ok(SD.pick(one) === 2 && SD.pick(one, 2) === 2, 'with one legal move it plays it');
    const a = SD.create(21, 4, 'cpu', 2), b = SD.create(21, 4, 'cpu', 2);
    ok(SD.pick(a) === SD.pick(b) && SD.pick(a, 0) === SD.pick(b, 0), 'the same game gives the same choice');
    const cap = put(blank(), { 0: 1, 9: 6, 3: 1, 4: 2, 7: 2 });
    cap.rnd = () => 0.9;
    ok(SD.pick(cap, 0) === 0 && SD.pick(cap, 1) === 0, 'a capture of seven seeds is taken by the easy and the middle level');
    const ext = put(blank(), { 4: 1, 0: 3, 8: 2, 9: 1 });
    ext.rnd = () => 0.9;
    ok(SD.pick(ext, 0) === 4, 'the easy level, when it does not play by chance, takes the move that ends in the store');
    const seq = (a) => { let k = 0; return () => a[k++ % a.length]; };
    ext.rnd = seq([0.1, 0.0]);
    ok(SD.pick(ext, 0) === 0, 'the easy level plays by chance when its dice say so (the first slot for a dice of 0)');
    const three = put(blank(), { 0: 3, 2: 2, 4: 1, 8: 1 });
    three.rnd = seq([0.1, 0.7]);
    ok(SD.pick(three, 0) === 4, 'the dice picks among all the legal slots (0.7 of three is the third)');
    three.rnd = seq([0.1, 0.4]);
    ok(SD.pick(three, 0) === 2, 'and 0.4 of three is the second');
    three.rnd = seq([0.51, 0.1]);
    ok(SD.pick(three, 0) === 4 || SD.pick(three, 0) === 0 || SD.pick(three, 0) === 2, 'a dice above the chance plays the best step instead');
    const bb = put(blank(), { 6: 1, 3: 6, 8: 2, 10: 2, 0: 1 });
    bb.turn = 'b'; bb.rnd = () => 0.9;
    ok(SD.pick(bb, 0) === 6 && SD.pick(bb, 1) === 6, 'the computer plays for the second side too (here the capture across from pit 7)');
  }
  if (deep) {
    /* strong levels against weak ones: the strong one plays first in half of the games and second in the other half */
    const rnd = G.rng(777);
    const match = (lvA, lvB, games) => {
      let winA = 0, winB = 0, draws = 0, nodes = 0;
      for (let g = 0; g < games; g++) {
        const s = SD.create(2000 + g, g % 2 ? 3 : 4, 'two'), swap = g % 2 === 1;
        while (!s.over) {
          const lv = (s.turn === 'a') !== swap ? lvA : lvB;
          const i = SD.pick(s, lv);
          nodes = Math.max(nodes, SD.lastNodes);
          if (!SD.sow(s, i)) { winA = -999; break; }
        }
        if (s.over === 'draw') draws++; else if ((s.over === 'a') !== swap) winA++; else winB++;
      }
      return { winA, winB, draws, nodes };
    };
    const m20 = match(2, 0, 12), m10 = match(1, 0, 12), m21 = match(2, 1, 8);
    ok(m20.winA >= 10, 'the hard level beats the easy level at least 10 times in 12 (it won ' + m20.winA + ', lost ' + m20.winB + ')');
    ok(m10.winA >= 8, 'the middle level beats the easy level at least 8 times in 12 (it won ' + m10.winA + ', lost ' + m10.winB + ')');
    ok(m21.winA >= m21.winB, 'the hard level does not lose to the middle level (' + m21.winA + ' to ' + m21.winB + ', ' + m21.draws + ' draws)');
    ok(m20.nodes > 1000, 'the hard level really searches (' + m20.nodes + ' positions at most)');
    SD.TUNE.NODES = 300;
    const t = SD.create(31, 4, 'cpu', 2);
    const i = SD.pick(t, 2);
    ok(SD.legal(t, 'a').indexOf(i) >= 0 && SD.lastNodes <= 300 + 60 && SD.lastNodes > 100, 'a search never looks at more positions than the limit (' + SD.lastNodes + ' of 300) and still gives a legal move');
  }
  return c;
}

const BREAKS = [
  ['the other store is not skipped', 'if (j === skip) continue;', 'if (false) continue;'],
  ['your own store is skipped', 'skip = storeOf(other(w), n), own', 'skip = storeOf(w, n), own'],
  ['no extra turn', 'if (j === own) r.extra = true;', 'if (false) r.extra = true;'],
  ['the extra turn is for the wrong slot', 'if (j === own) r.extra = true;', 'if (j === own - 1) r.extra = true;'],
  ['a capture on any pit with seeds', 'p[j] === 1 && p[2 * n - j] > 0', 'p[j] >= 1 && p[2 * n - j] > 0'],
  ['a capture with nothing across', 'p[j] === 1 && p[2 * n - j] > 0', 'p[j] === 1 && p[2 * n - j] >= 0'],
  ['a capture on the other side too', 'else if (mine(w, j, n) &&', 'else if (true &&'],
  ['the captured seeds stay in the pit', 'p[own] += r.cap; p[j] = 0; p[2 * n - j] = 0;', 'p[own] += r.cap; p[2 * n - j] = 0;'],
  ['only the seeds across are taken', 'r.cap = p[j] + p[2 * n - j];', 'r.cap = p[2 * n - j];'],
  ['the pit across is wrong', 'r.capPit = 2 * n - j;', 'r.capPit = 2 * n - j - 1;'],
  ['the turn does not pass', 'else s.turn = other(w);', 'else s.turn = w;'],
  ['the end does not sweep the seeds', "s.pits[n] += side(s.pits, 'a', n); s.pits[2 * n + 1] += side(s.pits, 'b', n);", ''],
  ['the winner is the other side', "s.over = sa > sb ? 'a' : sb > sa ? 'b' : 'draw';", "s.over = sa > sb ? 'b' : sb > sa ? 'a' : 'draw';"],
  ['a draw is a win', ": 'draw';", ": 'a';"],
  ['an empty pit can be played', 's.pits[i] > 0; };', 's.pits[i] >= 0; };'],
  ['the other side can be played', 'mine(s.turn, i, s.n) &&', 'true &&'],
  ['the sow is not announced', "s.ev.push('sow');", ''],
  ['the capture is not announced', "if (r.cap) s.ev.push('capture');", ''],
  ['the end is not announced', "s.ev.push('over');", ''],
  ['the computer plays when there is no move', 'if (!mv.length || s.over) return -1;', 'if (s.over) return -1;'],
  ['the easy level never plays by chance', 'if (L.rand && s.rnd() < L.rand)', 'if (false)'],
  ['the computer plays for the wrong side', 'sg = w === \'a\' ? 1 : -1', 'sg = 1'],
  ['the greedy step ignores captures', 'else v = sg * (ended(q, n) ? finalDiff(q, n) * 100 : evalP(q, n))', 'else v = 0'],
  ['the search has no limit', 'ctx.nodes > SD.TUNE.NODES', 'false', 'deep'],
  ['the hard level looks no further than the easy one', '{ depth: 7, rand: 0 }', '{ depth: 0, rand: 0.5 }', 'deep'],
  ['the middle level looks no further than the easy one', '{ depth: 3, rand: 0 }', '{ depth: 0, rand: 0.5 }', 'deep'],
  ['a lost seed in the sowing', 'while (cnt > 0) { j = (j + 1) % size;', 'while (cnt > 1) { j = (j + 1) % size;']
];

const n = S.run(battery, BREAKS, 55);
S.purity();
S.end();
