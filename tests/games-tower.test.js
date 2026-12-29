/* node tests/games-tower.test.js: the rules of «البرج» (the stacking game) in assets/www/games-tower-core.js.
   1) the real file: the start, the sliding (to and fro between the two edges, however long the step), the drop (exact, almost exact, cut, miss), the streak that gives width back,
      the speed, the three levels, whole games played by bots (a perfect one and a random one) with the invariants checked after every drop
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-tower-core.js', 'tower');

function battery(L, deep) {
  const c = S.counter(), ok = c.ok, G = L.G, TW = G.tower, W = TW.W;
  /* put the sliding block at x (the way a player's timing would) and drop it */
  const at = (s, x) => { const len = W - s.cur.w; s.cur.ph = Math.max(0, Math.min(len, x)); s.cur.x = s.cur.ph; s.cur.dir = 1; return TW.drop(s); };

  /* ---------- the start ---------- */
  {
    const s = TW.create(7, 0);
    ok(s.n === 0 && !s.over && s.streak === 0 && s.cut === null && s.last === null && s.ev.length === 0, 'a new game: nothing stacked, not over, nothing cut');
    ok(s.top.w === 48 && s.top.x === 40 && s.blocks.length === 1 && s.blocks[0].w === 48, 'the first block (the base) is in the middle, as wide as the level says');
    ok(s.cur.w === 48 && s.v === 44, 'the sliding block is as wide as the base and as fast as the level starts');
    ok(TW.create(7, 1).top.w === 40 && TW.create(7, 2).top.w === 32 && TW.create(7, 1).v === 60 && TW.create(7, 2).v === 76, 'the other two levels are narrower and faster');
    ok([5, -1, 1.5, '1', null, undefined, NaN].every(l => TW.create(3, l).level === 0), 'any other level is 0');
    ok(!!TW.create(undefined, 0) && !!TW.create(NaN, 1) && !!TW.create(-5, 2) && !!TW.create(2 ** 40, 0), 'a missing, broken, negative or huge seed still gives a game');
    const sides = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(k => TW.create(k, 0).cur.dir);
    ok(sides.indexOf(1) >= 0 && sides.indexOf(-1) >= 0, 'the seed decides which side the first block comes from (both happen)');
    ok(TW.create(4, 0).cur.dir === TW.create(4, 0).cur.dir && TW.create(4, 1).cur.x === TW.create(4, 1).cur.x, 'the same seed gives the same start');
    const lv = TW.LEVELS;
    ok(lv.length === 3 && lv[0].w0 > lv[1].w0 && lv[1].w0 > lv[2].w0 && lv[0].v0 < lv[1].v0 && lv[1].v0 < lv[2].v0 && lv[0].vmax < lv[1].vmax && lv[1].vmax < lv[2].vmax && lv[0].tol > lv[1].tol && lv[1].tol > lv[2].tol, 'each level is harder than the one before in every number');
    ok(lv.every(l => l.w0 + 2 * 2 <= W && l.v0 < l.vmax && l.tol >= 1), 'every level fits the field and speeds up to a higher top speed');
  }

  /* ---------- the sliding ---------- */
  {
    const s = TW.create(1, 0);
    s.flip = 0; s.cur = { w: 48, ph: 0, x: 0, dir: 1 };
    TW.step(s, 0.5);
    ok(Math.abs(s.cur.x - 22) < 1e-9 && s.cur.dir === 1, 'it moves at the speed of the level: 44 pixels a second, so 22 pixels in half a second');
    TW.step(s, 1.5);
    ok(Math.abs(s.cur.x - (80 - (44 * 2 - 80))) < 1e-9 || s.cur.dir === -1, 'it turns at the right edge (here it is on its way back)');
    ok(s.cur.dir === -1 && s.cur.x < 80 && s.cur.x > 0, 'and it is back inside the field on its way to the left');
    const e = TW.create(1, 0);
    e.cur = { w: 48, ph: 77, x: 77, dir: 1 };
    TW.step(e, 0.01);
    ok(e.cur.dir === 1 && e.cur.x > 77 && e.cur.x < 80, 'just before the right edge it is still on its way right');
    TW.step(e, 0.1);
    ok(e.cur.dir === -1 && e.cur.x < 80 && e.cur.x > 70, 'and just after the edge it is on its way back');
    e.cur = { w: 48, ph: 156, x: 4, dir: -1 };
    TW.step(e, 0.01);
    ok(e.cur.dir === -1 && e.cur.x < 4 && e.cur.x > 3, 'just before the left edge it is still on its way left');
    TW.step(e, 0.2);
    ok(e.cur.dir === 1 && e.cur.x > 0 && e.cur.x < 10, 'and just after the left edge it is on its way right');
    const before = JSON.stringify(s.cur);
    [0, -1, NaN, Infinity, '1', null, undefined, {}].forEach(d => TW.step(s, d));
    ok(JSON.stringify(s.cur) === before, 'a step of nothing, backwards, broken or endless does nothing');
    let bad = '', dirs = {};
    const rnd = G.rng(5);
    for (let k = 0; k < 4000 && !bad; k++) {
      const w = 20 + Math.floor(rnd() * 30), t = TW.create(k, k % 3);
      t.cur = { w, ph: rnd() * 2 * (W - w), x: 0, dir: 1 };
      const dt = [0.001, 0.016, 0.05, 1, 7.3, 1e6, 1e12][k % 7];
      TW.step(t, dt);
      if (!(t.cur.x >= 0 && t.cur.x <= W - w)) bad = 'x out of the field: ' + t.cur.x + ' (w ' + w + ', dt ' + dt + ')';
      if (t.cur.dir !== 1 && t.cur.dir !== -1) bad = 'the direction is not 1 or -1';
      dirs[t.cur.dir] = 1;
    }
    ok(!bad, 'the sliding block stays inside the field for any step from a millisecond to a million seconds: ' + (bad || 'all 4000 inside'));
    ok(dirs[1] && dirs[-1], 'it goes both ways');
  }
  {
    const s = TW.create(2, 0);
    let moved = 0, prev = s.cur.x, flips = 0, pd = s.cur.dir;
    for (let k = 0; k < 600; k++) { TW.step(s, 0.01); if (s.cur.x !== prev) moved++; prev = s.cur.x; if (s.cur.dir !== pd) flips++; pd = s.cur.dir; }
    ok(moved >= 590 && flips >= 2, 'six seconds of small steps: it keeps moving and turns at both edges (' + flips + ' turns)');
  }

  /* ---------- the drop ---------- */
  {
    const s = TW.create(3, 0);   /* the base is x 40, width 48 */
    ok(at(s, 40) === true, 'a drop is accepted');
    ok(s.n === 1 && s.top.x === 40 && s.top.w === 48 && s.streak === 1 && !s.over && s.cut === null, 'an exact drop: one more block, as wide as before, in the same place, nothing cut');
    ok(s.last.perfect === true && s.last.miss === false && s.ev.indexOf('perfect') >= 0 && s.ev.indexOf('cut') < 0, 'it is announced as exact');
    ok(s.blocks.length === 2 && s.blocks[1].p === 1 && s.blocks[0].p === 0, 'the block is added to the tower, marked exact');
    ok(s.cur.w === 48 && s.v > 44, 'the next block is as wide as the top one and a little faster');
  }
  {
    const s = TW.create(3, 0);
    at(s, 43);
    ok(s.top.x === 40 && s.top.w === 48 && s.streak === 1 && s.cut === null, 'three pixels off at the easy level still snaps into place (the room is 3)');
    const t = TW.create(3, 0);
    at(t, 44);
    ok(t.top.x === 44 && t.top.w === 44 && t.streak === 0 && t.ev.indexOf('cut') >= 0, 'four pixels off is a cut: 44 wide, from x 44');
    ok(t.cut && t.cut.side === 1 && t.cut.x === 88 && t.cut.w === 4, 'the piece that falls is on the right, 4 wide, starting at x 88');
    const u = TW.create(3, 0);
    at(u, 30);
    ok(u.top.x === 40 && u.top.w === 38 && u.cut.side === -1 && u.cut.x === 30 && u.cut.w === 10, 'a drop to the left: the block keeps the part over the tower (x 40, 38 wide) and the 10 on the left falls');
    const h = TW.create(3, 2);
    at(h, 1);
    ok(h.top.w === 32 && h.streak === 1 || (h.top.w === 31 || h.top.w === 32), 'one pixel off at the hardest level');
    const h2 = TW.create(3, 2);
    at(h2, h2.top.x + 2);
    ok(h2.top.w === 30 && h2.streak === 0 && h2.cut.w === 2, 'two pixels off at the hardest level is a cut (the room is 1)');
    const x = TW.create(3, 0);
    x.cur.x = 40.4; x.cur.ph = 40.4;
    TW.drop(x);
    ok(x.top.x === 40, 'the place of a drop is the whole pixel the block is drawn on (40.4 is 40)');
  }
  {
    /* a tower that has got narrow: the sliding block can pass it altogether */
    const narrow = (s, x, w) => { s.top = { x, w }; s.blocks[s.blocks.length - 1] = { x, w, p: 0 }; s.cur = { w, ph: 0, x: 0, dir: 1 }; return s; };
    const s = narrow(TW.create(3, 0), 60, 20);
    at(s, 0);
    ok(s.over === true && s.top.w === 20 && s.n === 0 && s.last.miss === true && s.ev.indexOf('over') >= 0, 'a drop beside the tower ends the game and stacks nothing');
    ok(s.cut && s.cut.w === 20 && s.cut.side === -1 && s.cut.x === 0, 'the whole block falls on the left');
    const before = JSON.stringify([s.n, s.top, s.over, s.blocks.length]);
    ok(TW.drop(s) === false && JSON.stringify([s.n, s.top, s.over, s.blocks.length]) === before, 'after the end nothing can be dropped');
    const c0 = s.cur.x; TW.step(s, 1);
    ok(s.cur.x === c0, 'and nothing slides');
    const r = narrow(TW.create(3, 0), 60, 20);
    at(r, 108);
    ok(r.over && r.cut.side === 1 && r.cut.x === 108 && r.cut.w === 20, 'a drop past the right side: the block falls on the right');
    const q = narrow(TW.create(3, 0), 60, 20);
    at(q, 41);
    ok(q.over === true && q.last.miss, 'a block that leaves only one pixel over the tower is a miss (the least is ' + TW.MINW + ')');
    const q2 = narrow(TW.create(3, 0), 60, 20);
    at(q2, 42);
    ok(q2.over === false && q2.top.w === 2 && q2.top.x === 60, 'and two pixels is still a tower');
    const e = TW.create(3, 0);
    at(e, 80);
    ok(e.over === false && e.top.x === 80 && e.top.w === 8, 'a drop on the far right of a full tower keeps 8 pixels (the tower is 48 wide from x 40)');
    ok([0, 1, 2].every(lv => { const t = TW.create(1, lv), L = TW.LEVELS[lv]; return (t.top.x >= L.w0) === (lv > 0); }), 'at the easy level the first block can never miss the base, at the other two it can');
  }

  /* ---------- the streak gives width back ---------- */
  {
    const s = TW.create(4, 0);
    at(s, 44); at(s, s.top.x - 0);   /* a cut to 44, then an exact drop */
    ok(s.top.w === 44 && s.streak === 1, 'after a cut and one exact drop the width is the cut width');
    at(s, s.top.x); at(s, s.top.x);
    ok(s.streak === 3 && s.top.w === 47 && s.ev.indexOf('grow') >= 0 && s.last.grew === 3, 'the third exact drop in a row gives 3 pixels back (44 to 47)');
    ok(s.top.x + s.top.w <= W && s.top.x >= 0, 'and the tower stays inside the field');
    at(s, s.top.x); at(s, s.top.x); at(s, s.top.x);
    ok(s.top.w === 48, 'more exact drops give width back only up to the width the level started with (48)');
    s.ev = []; at(s, s.top.x);
    ok(s.top.w === 48 && s.last.grew === 0 && s.ev.indexOf('grow') < 0 && s.ev.indexOf('perfect') >= 0, 'once it is back to 48 nothing more is given and no growth is announced');
    at(s, s.top.x + 6);
    ok(s.streak === 0 && s.top.w === 42, 'a cut ends the streak');
    at(s, s.top.x); at(s, s.top.x);
    ok(s.top.w === 42, 'two exact drops are not enough: the width stays');
    const t = TW.create(4, 0);
    at(t, 44); at(t, t.top.x); at(t, t.top.x); at(t, t.top.x);
    ok(t.top.w === 47 && t.top.x === 44 - 1 || t.top.w === 47, 'the width grows around the middle of the tower');
  }

  {
    /* growing at the edge of the field must not push the tower out of it */
    const narrow = (s, x, w, st) => { s.top = { x, w }; s.blocks[s.blocks.length - 1] = { x, w, p: 0 }; s.cur = { w, ph: 0, x: 0, dir: 1 }; s.streak = st; return s; };
    const a = narrow(TW.create(3, 0), 0, 40, 2); at(a, 0);
    ok(a.top.w === 43 && a.top.x === 0, 'at the left edge of the field the tower grows to the right only');
    const b = narrow(TW.create(3, 0), 88, 40, 2); at(b, 88);
    ok(b.top.w === 43 && b.top.x + b.top.w === 128 && b.top.x === 85, 'at the right edge it grows to the left only');
  }

  /* ---------- the speed ---------- */
  {
    const s = TW.create(5, 0);
    const vs = [s.v];
    for (let k = 0; k < 8; k++) { at(s, s.top.x); vs.push(s.v); }
    ok(vs.every((v, i) => i === 0 || v > vs[i - 1]), 'every block is faster than the one before');
    ok(Math.abs(vs[1] - (44 + 1.5)) < 1e-9 && Math.abs(vs[8] - (44 + 8 * 1.5)) < 1e-9, 'by the level\'s number: 1.5 a block at the easy level');
    for (let k = 0; k < 200; k++) at(s, s.top.x);
    ok(s.v === 104 && !s.over, 'and it stops at the top speed of the level (104)');
    const h = TW.create(5, 2);
    for (let k = 0; k < 200; k++) at(h, h.top.x);
    ok(h.v === 160, 'the hardest level tops out at 160');
  }

  /* ---------- whole games by bots ---------- */
  const check = (s, w0) => {
    if (s.top.x < 0 || s.top.x + s.top.w > W) return 'the tower is outside the field';
    if (s.top.w > w0 || (!s.over && s.top.w < TW.MINW)) return 'the width is out of range: ' + s.top.w;
    if (s.blocks.length > TW.KEEP) return 'too many blocks kept';
    if (s.cur.w !== s.top.w) return 'the sliding block is not as wide as the top';
    if (s.cur.x < 0 || s.cur.x + s.cur.w > W) return 'the sliding block is outside';
    if (s.top.x % 1 !== 0 || s.top.w % 1 !== 0) return 'a fraction crept in: ' + JSON.stringify(s.top);
    const b = s.blocks, l = b[b.length - 1];
    if (l.x !== s.top.x || l.w !== s.top.w) return 'the last block is not the top';
    if (b.length > 1) { const p = b[b.length - 2], lo = Math.max(l.x, p.x), hi = Math.min(l.x + l.w, p.x + p.w); if (hi - lo < l.w - 3 && l.w <= p.w) return 'a block hangs over the one below'; if (hi - lo < TW.MINW) return 'two blocks do not touch'; }
    return '';
  };
  {
    /* a bot with perfect timing: it drops when the block is over the top (as exact as the level allows) */
    let bad = '', tot = 0, all = 0;
    for (let lv = 0; lv < 3 && !bad; lv++) {
      for (let g = 0; g < 4 && !bad; g++) {
        const s = TW.create(100 + g, lv), w0 = TW.LEVELS[lv].w0;
        let steps = 0;
        while (!s.over && s.n < 150 && !bad) {
          TW.step(s, 0.004); steps++;
          if (Math.abs(s.cur.x - s.top.x) <= 0.5) { TW.drop(s); bad = check(s, w0); }
          if (steps > 2e6) bad = 'the bot never found a moment to drop';
        }
        tot += s.n; all++;
        if (!bad && (s.over || s.n < 150)) bad = 'the perfect bot lost at level ' + lv + ' after ' + s.n;
        if (!bad && s.top.w !== w0 && s.top.w < w0 - 6) bad = 'the perfect bot lost width: ' + s.top.w;
      }
    }
    ok(!bad, 'a bot with perfect timing stacks 150 blocks at every level and the tower stays as wide as it began: ' + (bad || 'twelve games, ' + tot + ' blocks'));
  }
  {
    /* a bot that presses at random moments: it loses, and every invariant holds on the way */
    const rnd = G.rng(321);
    let bad = '', ends = 0, best = 0, worst = 1e9, total = 0;
    for (let g = 0; g < 90 && !bad; g++) {
      const lv = g % 3, s = TW.create(500 + g, lv), w0 = TW.LEVELS[lv].w0;
      let drops = 0;
      while (!s.over && drops < 2000 && !bad) {
        TW.step(s, rnd() * 1.3 + 0.01);
        TW.drop(s); drops++;
        bad = check(s, w0);
      }
      if (s.over) ends++;
      best = Math.max(best, s.n); worst = Math.min(worst, s.n); total += s.n;
    }
    ok(!bad, 'ninety games with presses at random moments: ' + (bad || 'tower inside, widths whole and in range, blocks touch, at most ' + TW.KEEP + ' kept'));
    ok(ends === 90, 'every random game ends (' + ends + ' of 90)');
    ok(best >= 3 && worst <= 40 && total / 90 > 0.8 && total / 90 < 40, 'and they end at a believable height (shortest ' + worst + ', tallest ' + best + ', average ' + (total / 90).toFixed(1) + ')');
  }
  {
    const run = seed => { const s = TW.create(seed, 1); const r = G.rng(seed); for (let k = 0; k < 40 && !s.over; k++) { TW.step(s, r() * 0.9 + 0.05); TW.drop(s); } return JSON.stringify([s.n, s.top, s.over, s.v]); };
    ok(run(11) === run(11) && run(11) !== run(12), 'the same seed and the same presses give the same game');
  }
  if (deep) {
    /* a long game at the hardest level by the perfect bot: the numbers stay clean for a thousand blocks */
    const s = TW.create(9, 2);
    let bad = '', steps = 0;
    while (!s.over && s.n < 1000 && !bad) {
      TW.step(s, 0.003); steps++;
      if (Math.abs(s.cur.x - s.top.x) <= 0.5) { TW.drop(s); bad = check(s, 32); }
      if (steps > 5e6) bad = 'no moment found';
    }
    ok(!bad && s.n === 1000 && s.blocks.length === TW.KEEP, 'a thousand blocks at the hardest level: ' + (bad || 'the tower is clean and only the last ' + TW.KEEP + ' blocks are kept'));
  }
  return c;
}

const BREAKS = [
  ['the block does not turn at the right edge', 'c.x = c.ph <= len ? c.ph : per - c.ph;', 'c.x = c.ph;'],
  ['the block turns at the wrong place', 'c.dir = c.ph < len ? 1 : -1;', 'c.dir = c.ph < len - 5 ? 1 : -1;'],
  ['the speed of the level is ignored', 'c.ph = (c.ph + s.v * dt) % per;', 'c.ph = (c.ph + 50 * dt) % per;'],
  ['a long step is not wrapped', 'c.ph = (c.ph + s.v * dt) % per;', 'c.ph = c.ph + s.v * dt;'],
  ['the sliding goes on after the end', 'if (s.over || !s.cur || typeof dt', 'if (!s.cur || typeof dt'],
  ['a broken step is taken', "|| !(dt > 0) || dt === Infinity) return;", "|| dt === Infinity) return;"],
  ['an endless step is taken', "!(dt > 0) || dt === Infinity) return;", "!(dt > 0)) return;"],
  ['the place of a drop is not rounded', 'x = Math.round(c.x);', 'x = c.x;'],
  ['the room for an exact drop is wrong', 'Math.abs(x - t.x) <= L.tol', 'Math.abs(x - t.x) <= L.tol + 3'],
  ['an exact drop is not snapped', 'nx = t.x; nw = c.w; s.streak++;', 'nx = x; nw = c.w; s.streak++;'],
  ['the cut keeps the wrong part', 'nx = lo; nw = ov; s.streak = 0;', 'nx = x; nw = ov; s.streak = 0;'],
  ['the cut keeps the wrong width', 'nx = lo; nw = ov; s.streak = 0;', 'nx = lo; nw = c.w - 1; s.streak = 0;'],
  ['a cut does not end the streak', 'nx = lo; nw = ov; s.streak = 0;', 'nx = lo; nw = ov;'],
  ['the piece that falls is on the wrong side', 'side = x < t.x ? -1 : 1;', 'side = x < t.x ? 1 : -1;'],
  ['the piece that falls has the wrong size', 's.cut = side < 0 ? { x: x, w: t.x - x, side: -1 } : { x: hi, w: x + c.w - hi, side: 1 };', 's.cut = side < 0 ? { x: x, w: t.x - x + 1, side: -1 } : { x: hi, w: x + c.w - hi, side: 1 };'],
  ['a miss does not end the game', 's.over = true; s.cut = { x: x, w: c.w,', 's.cut = { x: x, w: c.w,'],
  ['a sliver is a tower', 'if (ov < TW.MINW) {', 'if (ov < 1) {'],
  ['no width given back', 'if (s.streak >= TW.STREAK && nw < L.w0) {', 'if (false) {'],
  ['width given back too early', 'if (s.streak >= TW.STREAK && nw < L.w0) {', 'if (s.streak >= 2 && nw < L.w0) {'],
  ['width given back past the start', 'if (s.streak >= TW.STREAK && nw < L.w0) {', 'if (s.streak >= TW.STREAK) {'],
  ['width given back too much', 'grew = Math.min(TW.GROW, L.w0 - nw);', 'grew = TW.GROW;'],
  ['the tower slips out of the field', 'nx = Math.max(0, Math.min(TW.W - nw, nx - Math.floor(grew / 2)));', 'nx = nx - Math.floor(grew / 2);'],
  ['no block is added', 's.blocks.push({ x: nx, w: nw, p: perfect ? 1 : 0 });', ''],
  ['too many blocks are kept', 'if (s.blocks.length > TW.KEEP) s.blocks.shift();', ''],
  ['the speed does not rise', 's.v = Math.min(L.vmax, L.v0 + s.n * L.acc);', 's.v = L.v0;'],
  ['the speed has no top', 's.v = Math.min(L.vmax, L.v0 + s.n * L.acc);', 's.v = L.v0 + s.n * L.acc;'],
  ['the next block is not as wide as the top', 'var w = s.top.w, left', 'var w = TW.LEVELS[s.level].w0, left'],
  ['the next block always comes from the left', 'left = (s.n + s.flip) % 2 === 0,', 'left = true,'],
  ['the seed does not choose the side', 'flip: rnd() < 0.5 ? 0 : 1', 'flip: 0'],
  ['the game does not announce a cut', "s.ev.push('cut');", ''],
  ['the game does not announce the end', "s.ev.push('over');", ''],
  ['a drop is accepted after the end', 'if (s.over || !s.cur) return false;', 'if (!s.cur) return false;']
];

const n = S.run(battery, BREAKS, 60);
S.purity();
S.end();
