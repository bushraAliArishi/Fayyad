/* tests/games-gaps.test.js (1.26.0): the rules of «الفجوات» (assets/www/games-gaps-core.js), as numbers, in node. Three parts:
   1) the real file: the numbers, the start, the bars (the random number each one takes, where its gap goes, how wide it is), the ball (falling, the floor, steering, landing on a bar, being carried, going
      through a gap, being held inside the opening), the points and the extra lives, the crush and the way back, steps of any size, and bots that play whole games at every level
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-gaps-core.js', 'gaps');

const NUM = { W: 80, H: 128, R: 4, T: 4, SP: 34, FIRST: 52, START: 20, VX: 72, AIM: 10, GRAV: 260, VT: 170, SLACK: 1, MARGIN: 1, LIVES: 3, MAXL: 5, EVERY: 50, SK: 2000 };
const LEVELS = [
  { u0: 20, u1: 34, ux: 0.4, um: 120, g0: 34, g1: 26, s0: 30, s1: 36, far: 60 },
  { u0: 26, u1: 44, ux: 0.6, um: 150, g0: 30, g1: 23, s0: 34, s1: 42, far: 60 },
  { u0: 32, u1: 54, ux: 0.8, um: 180, g0: 28, g1: 20, s0: 36, s1: 46, far: 60 }
];

/* the rules written out a second time, in the test, from the description: the file has to give the same numbers */
const ramp = (lv, a, b, n) => LEVELS[lv][a] + (LEVELS[lv][b] - LEVELS[lv][a]) * Math.min(1, n / LEVELS[lv].far);
const speed = (lv, n) => Math.min(LEVELS[lv].um, ramp(lv, 'u0', 'u1', n) + LEVELS[lv].ux * Math.max(0, n - LEVELS[lv].far));
const shift = (lv, n) => Math.min(ramp(lv, 's0', 's1', n), NUM.SK / speed(lv, n));
const fitW = gw => Math.max(0, gw / 2 - NUM.R + NUM.SLACK);
const place = (prev, r, lv, n) => {
  const gw = ramp(lv, 'g0', 'g1', n), lo = gw / 2 + NUM.MARGIN, hi = NUM.W - lo;
  let g = prev + (r - 0.5) * 2 * shift(lv, n);
  if (g < lo) g = lo + (lo - g); else if (g > hi) g = hi - (g - hi);
  return Math.min(hi, Math.max(lo, g));
};

let runs = 0;
function battery(L, deep) {
  /* the first run is the real file and collects every failure; a run on a breakage stops at the first failed check */
  const mutant = runs++ > 0, c = S.counter(), ok0 = c.ok, near = c.near, G = L.G, GP = G.gaps, T = 1 / 60;
  const ok = (cond, msg) => { ok0(cond, msg); if (mutant && !cond) throw new Error(msg); };
  c.ok = ok;
  const fresh = (lv, seed) => GP.create(seed === undefined ? 5 : seed, lv === undefined ? 1 : lv);
  const ticks = s => Math.round(s.t * 60);
  const has = (s, k) => s.ev.indexOf(k) >= 0;
  const count = (s, k) => s.ev.filter(e => e === k).length;
  const seq = a => { let i = 0; return () => a[i++ % a.length]; };
  /* a game whose random numbers are the given list, taken one after the other and then round again */
  const rigged = (lv, vals) => { const old = G.rng; G.rng = () => seq(vals); try { return fresh(lv, 5); } finally { G.rng = old; } };
  const step = (s, inp) => { GP.step(s, T, inp); };
  const run = (s, secs, inp) => { const n = Math.round(secs * 60); for (let i = 0; i < n && !s.over; i++) { GP.step(s, T, typeof inp === 'function' ? inp(s) : inp); } };
  /* a field with no bars that makes none of its own: the bars are put there by the test */
  const blank = (lv, x, y) => { const s = fresh(lv, 5); s.bars = []; s.nextY = 1e12; if (x !== undefined) s.x = x; if (y !== undefined) s.y = y; return s; };
  const put = (s, y, gx, gw) => { const b = { id: s.made++, y: y, gx: gx, gw: gw === undefined ? 26 : gw, done: false }; s.bars.push(b); s.bars.sort((p, q) => p.y - q.y); return b; };
  const dy0 = lv => LEVELS[lv].u0 * T;
  /* the bar the ball is on or has still to cross: the first one whose underside is below the top of the ball */
  const target = s => { for (const b of s.bars) if (b.y + GP.T > s.y - GP.R) return b; return null; };
  /* a player with no delay that always goes to the middle of the gap of that bar */
  const perfect = s => { const b = target(s); return b ? { aim: b.gx } : {}; };
  /* a player that notices a new bar `delay` seconds late and then moves its aim point at most `k` of the full speed a second */
  const slow = (delay, k) => {
    let id = -1, wait = 0; const lim = k * GP.VX / GP.AIM;
    return s => { const b = target(s); if (!b) return {}; if (b.id !== id) { id = b.id; wait = 0; } wait += T; if (wait < delay) return {}; return { aim: s.x + Math.max(-lim, Math.min(lim, b.gx - s.x)) }; };
  };
  const state = s => JSON.stringify({ t: s.t, u: s.u, x: s.x, y: s.y, vy: s.vy, on: s.on ? s.on.id : null, bars: s.bars, made: s.made, nextY: s.nextY, gx: s.gx, score: s.score, passed: s.passed, lives: s.lives, crushes: s.crushes, over: s.over });
  /* the bars of a game as they are made: the game is kept going whatever happens, so that the bars are those the seed makes */
  const harvest = (lv, seed, want, bot, vals) => {
    const old = G.rng; if (vals) G.rng = () => seq(vals);
    let s; try { s = fresh(lv, seed); } finally { G.rng = old; }
    const out = [], seen = {}; let k = 0;
    const take = () => { for (const b of s.bars) if (!seen[b.id]) { seen[b.id] = true; out.push({ id: b.id, gx: b.gx, gw: b.gw, y: b.y }); } };
    take();
    while (out.length < want) {
      if (k++ > 400000) throw new Error('bars are not made as the game goes on');
      s.lives = 99; s.over = false; GP.step(s, T, (bot || perfect)(s)); take();
    }
    return { s: s, bars: out.slice(0, want) };
  };

  /* ---------- the numbers ---------- */
  ok(Object.keys(NUM).every(k => GP[k] === NUM[k]), 'the numbers of the game are ' + JSON.stringify(NUM));
  ok(Object.keys(GP).sort().join() === Object.keys(NUM).concat(['LEVELS', 'create', 'fit', 'result', 'score', 'shift', 'speed', 'step']).sort().join(), 'the file offers exactly the numbers, the levels and create, fit, speed, shift, step, result, score');
  ok(JSON.stringify(GP.LEVELS) === JSON.stringify(LEVELS), 'three levels: the speed of the bars, how it grows, how wide the gaps are, how far they move, and how many bars it takes to get there');
  ok(GP.T + 2 * GP.R < GP.SP && GP.START + GP.R < GP.FIRST && GP.FIRST < GP.H && GP.R * 2 < GP.W / 4, 'a ball fits between two bars, starts above the first one, and is small next to the field');
  GP.LEVELS.forEach((lv, i) => {
    ok(lv.u0 < lv.u1 && lv.u1 < lv.um && lv.ux > 0 && lv.far > 0, 'level ' + i + ': the bars speed up to a speed at ' + lv.far + ' bars and go on getting faster up to a top');
    ok(lv.g1 < lv.g0 && lv.s0 < lv.s1, 'level ' + i + ': the gaps get narrower and move further');
    ok(fitW(lv.g1) >= 5 && fitW(lv.g1) < fitW(lv.g0) && lv.g0 / 2 + NUM.MARGIN < NUM.W / 4, 'level ' + i + ': even the narrowest gap leaves the ball ' + fitW(lv.g1) + ' on each side of the middle');
    ok(lv.s1 < NUM.W / 1.5 && NUM.SK / lv.um > 8, 'level ' + i + ': a gap never moves further than the field allows, and at the top speed it still moves ' + (NUM.SK / lv.um).toFixed(1));
  });
  const up = k => LEVELS[0][k] < LEVELS[1][k] && LEVELS[1][k] < LEVELS[2][k], down = k => LEVELS[0][k] > LEVELS[1][k] && LEVELS[1][k] > LEVELS[2][k];
  ok(['u0', 'u1', 'ux', 'um', 's0', 's1'].every(up) && ['g0', 'g1'].every(down), 'each level is harder than the one before: faster bars, narrower gaps, gaps that move further');

  /* ---------- speed, shift, fit ---------- */
  ok(GP.speed(1, 0) === 26 && GP.speed(1, 30) === 35 && GP.speed(1, 60) === 44 && near(GP.speed(1, 100), 68) && GP.speed(1, 1000) === 150, 'the speed of the middle level: 26 at the start, 35 half way to the 60th bar, 44 at the 60th, 68 at the 100th, never more than 150');
  ok(GP.speed(0, 0) === 20 && GP.speed(0, 60) === 34 && near(GP.speed(0, 70), 38) && GP.speed(0, 1e6) === 120 && GP.speed(2, 0) === 32 && GP.speed(2, 60) === 54 && near(GP.speed(2, 200), 166) && GP.speed(2, 400) === 180, 'the speed of the other two levels');
  ok(GP.speed(7, 0) === 26 && GP.speed(-1, 0) === 26 && GP.speed(undefined, 0) === 26 && GP.speed(1.5, 60) === 44, 'a level that does not exist is the middle level');
  ok(GP.speed(1, 0) < GP.speed(1, 1) && GP.speed(1, 59) < GP.speed(1, 60) && GP.speed(1, 60) < GP.speed(1, 61) && GP.speed(1, 149) < GP.speed(1, 150), 'the speed only goes up (until the top)');
  ok(GP.shift(1, 0) === 34 && near(GP.shift(1, 30), 38) && GP.shift(1, 60) === 42 && near(GP.shift(1, 100), 2000 / 68) && near(GP.shift(2, 300), 2000 / 180) && near(GP.shift(0, 400), 2000 / 120), 'the shift of a gap: the level\'s own, and never more than 2000 divided by the speed of the bars there');
  ok(GP.shift(9, 0) === 34 && GP.shift(0, 0) === 30 && GP.shift(2, 0) === 36, 'the shift at the start is the first one of the level');
  ok([0, 1, 2].every(lv => [0, 5, 20, 40, 60, 100, 150, 250, 500].every(n => near(GP.shift(lv, n), shift(lv, n)) && near(GP.speed(lv, n), speed(lv, n)))), 'speed and shift at any depth are what the description says');
  ok(GP.fit({ gx: 40, gw: 26 }, 40) === true && GP.fit({ gx: 40, gw: 26 }, 49.99) === true && GP.fit({ gx: 40, gw: 26 }, 50.01) === false && GP.fit({ gx: 40, gw: 26 }, 30.01) === true && GP.fit({ gx: 40, gw: 26 }, 29.99) === false, 'a ball goes through a gap of 26 when its middle is within 10 of the middle of the gap (the width of the ball inside the gap, and one more)');
  ok(GP.fit({ gx: 40, gw: 4 }, 40) === true && GP.fit({ gx: 40, gw: 4 }, 40.5) === false && GP.fit({ gx: 40, gw: 4 }, 39.5) === false, 'a gap too narrow for the ball only lets it through at the very middle');
  ok(GP.fit({ gx: 10, gw: 40 }, 27) === true && GP.fit({ gx: 10, gw: 40 }, 27.5) === false && GP.fit({ gx: 70, gw: 40 }, 53) === true && GP.fit({ gx: 70, gw: 40 }, 52.5) === false && GP.fit({ gx: 10, gw: 40 }, -7) === true && GP.fit({ gx: 10, gw: 40 }, -7.5) === false, 'a gap of 40 lets the ball through within 17 of its middle, wherever the gap is');

  /* ---------- the start ---------- */
  {
    const s = fresh(1, 5);
    ok(s.level === 1 && s.seed === 5 && s.acc === 0 && s.t === 0 && s.x === 40 && s.y === 20 && s.vx === 0 && s.vy === 0 && s.on === null && s.u === 26, 'a game starts at the beginning: the ball in the middle near the top, nothing under it, the bars at the speed of the level');
    ok(s.score === 0 && s.passed === 0 && s.lives === 3 && s.crushes === 0 && s.ev.length === 0 && s.over === false, 'nothing scored, three lives, nothing happened');
    ok(GP.create(5, 0).level === 0 && GP.create(5, 2).level === 2 && GP.create(5, 1).level === 1 && GP.create(5, 7).level === 1 && GP.create(5, -1).level === 1 && GP.create(5).level === 1 && GP.create(5, '2').level === 1, 'level 0 and 2 are kept, anything else is the middle level');
    ok(GP.create(5, 0).u === 20 && GP.create(5, 2).u === 32, 'the speed at the start is the speed of the level');
    ok(!!GP.create(undefined, 1) && !!GP.create(NaN, 1) && !!GP.create(-9, 1) && !!GP.create(2 ** 40, 1), 'a missing, broken, negative or huge seed still gives a game');
    ok(GP.result(s) === '' && GP.score(s) === 0, 'no result yet');
    ok(s.bars.length === 4 && s.made === 4 && s.nextY === 188 && s.bars.map(b => b.y).join() === '52,86,120,154' && s.bars.map(b => b.id).join() === '0,1,2,3', 'four bars are there from the start, 34 apart, the first at 52, the next one is due at 188');
    ok(s.bars.every((b, i) => near(b.gw, ramp(1, 'g0', 'g1', i)) && b.done === false), 'the gaps get narrower from bar to bar, and no bar is done');
    const a = fresh(1, 5), b = fresh(1, 5), d = fresh(1, 6);
    run(a, 8, perfect); run(b, 8, perfect); run(d, 8, perfect);
    ok(state(a) === state(b) && state(a) !== state(d), 'a seed makes the same game every time, another seed another game');
    ok(a.bars.length === 4 || a.bars.length === 5 || a.bars.length === 6, 'a few bars at a time');
  }

  /* ---------- a bar: the random number it takes and what it makes of it ---------- */
  {
    ok(rigged(1, [0.5]).bars.every(b => near(b.gx, 40)), 'with the middle number a gap stays where the one before it is');
    [[0.9999], [0.0001], [0, 1], [0.2], [0.8], [0.35, 0.65], [0.01, 0.5, 0.99]].forEach(vals => [0, 1, 2].forEach(lv => {
      const s = rigged(lv, vals);
      let prev = 40; const want = [];
      for (let n = 0; n < 4; n++) { prev = place(prev, vals[n % vals.length], lv, n); want.push(prev); }
      ok(s.bars.every((b, i) => near(b.gx, want[i], 1e-6)), 'level ' + lv + ', numbers ' + vals.join('/') + ': each gap moves from the one before it by the number, the width of the level at that depth, reflected at the walls: ' + want.map(x => x.toFixed(2)).join(' '));
    }));
    {
      const a = rigged(1, [0.9999]);
      ok(near(a.bars[0].gx, 54.0068, 1e-3), 'the first gap of the middle level with the highest number: 40 + 34 is past the wall at 64, so it comes back to 54.0068');
      const b = rigged(1, [0.7]);
      ok(near(b.bars[0].gx, 40 + 0.2 * 2 * 34), 'a number of 0.7 moves the gap 0.2 of twice the shift to the right: 13.6');
      const d = rigged(1, [0.2]);
      ok(near(d.bars[0].gx, 40 - 0.3 * 2 * 34), 'a number of 0.2 moves it 0.3 of twice the shift to the left: 20.4 less');
    }
    /* a bar takes one number, and a gap that was thrown far outside the field is brought back inside it */
    {
      const s = fresh(1, 9); let calls = 0; const f = s.rnd; s.rnd = () => { calls++; return f(); };
      run(s, 12, perfect);
      ok(calls === s.made - 4 && calls > 3, 'every bar takes exactly one random number (' + calls + ' for ' + (s.made - 4) + ' bars)');
      const t = blank(1); t.gx = 200; t.rnd = seq([0.5]); t.nextY = 150; run(t, 0.2, {});
      const lo = t.bars[0].gw / 2 + 1, hi = 80 - lo;
      ok(t.bars.length === 1 && t.bars[0].gx >= lo - 1e-9 && t.bars[0].gx <= hi + 1e-9, 'whatever came before, a gap is inside the field: ' + (t.bars[0] ? t.bars[0].gx.toFixed(2) : 'none'));
      const u = blank(1); u.gx = -300; u.rnd = seq([0.5]); u.nextY = 150; run(u, 0.2, {});
      ok(u.bars.length === 1 && u.bars[0].gx >= u.bars[0].gw / 2 + 1 - 1e-9 && u.bars[0].gx <= 80 - u.bars[0].gw / 2 - 1 + 1e-9, 'also from far on the other side: ' + (u.bars[0] ? u.bars[0].gx.toFixed(2) : 'none'));
    }
    /* what the bars are like over a long game, at every level */
    [0, 1, 2].forEach(lv => [3, 8].forEach(seed => {
      const h = harvest(lv, seed, 320), bars = h.bars;
      let okShift = true, okIn = true, okW = true, okSp = true, left = 0, right = 0, mn = 1e9, mx = -1e9;
      bars.forEach((b, i) => {
        const prev = i === 0 ? 40 : bars[i - 1].gx, lo = b.gw / 2 + 1, hi = 80 - lo;
        if (Math.abs(b.gx - prev) > shift(lv, i) + 1e-9) okShift = false;
        if (b.gx < lo - 1e-9 || b.gx > hi + 1e-9) okIn = false;
        if (Math.abs(b.gw - ramp(lv, 'g0', 'g1', i)) > 1e-9) okW = false;
        if (b.id !== i) okSp = false;
        if (b.gx > prev + 0.5) right++; if (b.gx < prev - 0.5) left++;
        mn = Math.min(mn, b.gx); mx = Math.max(mx, b.gx);
      });
      ok(okShift, 'level ' + lv + ', seed ' + seed + ': no gap is further from the one before it than its shift');
      ok(okIn, 'level ' + lv + ', seed ' + seed + ': every gap, with its width, is inside the field');
      ok(okW && okSp, 'level ' + lv + ', seed ' + seed + ': the widths follow the level and the ids count up');
      ok(left > 80 && right > 80 && mn < 28 && mx > 52, 'level ' + lv + ', seed ' + seed + ': gaps move both ways and use the width of the field (left ' + left + ', right ' + right + ', from ' + mn.toFixed(0) + ' to ' + mx.toFixed(0) + ')');
      const ys = h.s.bars.map(b => b.y); let even = true;
      for (let i = 1; i < ys.length; i++) if (Math.abs(ys[i] - ys[i - 1] - 34) > 1e-6) even = false;
      ok(even && h.s.bars.length >= 4 && h.s.bars.length <= 7, 'the bars alive are 34 apart and only a few (' + h.s.bars.length + ')');
    }));
    const a = harvest(1, 2, 60).bars, b = harvest(1, 2, 60, slow(0.3, 0.8)).bars, d = harvest(1, 3, 60).bars;
    ok(JSON.stringify(a.map(x => x.gx)) === JSON.stringify(b.map(x => x.gx)) && JSON.stringify(a.map(x => x.gx)) !== JSON.stringify(d.map(x => x.gx)), 'the bars of a seed do not depend on how the ball is steered');
  }

  /* ---------- the ball falls, and the floor ---------- */
  {
    const s = blank(1);
    step(s, {});
    ok(near(s.vy, 260 / 60, 1e-9) && near(s.y, 20 + (260 / 60) / 60, 1e-9) && s.x === 40 && s.on === null && ticks(s) === 1, 'the first tick: the speed is gravity for one tick (4.333), the ball has moved by that speed for one tick');
    step(s, {});
    ok(near(s.vy, 2 * 260 / 60, 1e-9) && near(s.y, 20 + (260 / 60) / 60 + (2 * 260 / 60) / 60, 1e-9), 'the second tick adds to the speed');
    let vy = 0, y = 20; const q = blank(1);
    for (let i = 0; i < 30; i++) { vy = Math.min(170, vy + 260 / 60); y += vy / 60; step(q, {}); }
    ok(near(q.y, y, 1e-9) && near(q.vy, vy, 1e-9), 'thirty ticks fall as the formula says');
    const f = blank(1); run(f, 0.9, {});
    ok(f.vy === 170 && f.y > 20 && f.y < 124, 'the speed of the fall stops at 170');
    const g = blank(1); run(g, 3, {});
    ok(g.y === 124 && g.vy === 0 && g.on === null && g.x === 40, 'the ball stops at the bottom edge of the field: its middle at 124 (the field is 128 high and the ball 4 from its middle to its edge), and no speed left');
    run(g, 2, {});
    ok(g.y === 124 && g.vy === 0 && g.lives === 3 && !g.over, 'it can stay there');
    const h = blank(1, 40, 123.99); step(h, {});
    ok(h.y === 124 && h.vy === 0, 'a fall that would end below the floor ends on it');
    const i0 = blank(2); step(i0, {});
    ok(near(i0.y, 20 + (260 / 60) / 60, 1e-9), 'the same fall at every level');
  }

  /* ---------- steering ---------- */
  {
    const x1 = (inp, x0) => { const s = blank(1, x0 === undefined ? 40 : x0); step(s, inp); return s; };
    ok(near(x1({ dir: 1 }).x, 40 + 72 / 60) && near(x1({ dir: -1 }).x, 40 - 72 / 60) && x1({}).x === 40 && x1({ dir: 0 }).x === 40 && x1(undefined).x === 40 && x1(null).x === 40, 'a direction moves the ball 72 a second, no direction and no input leave it where it is');
    ok(near(x1({ aim: 42 }).x, 40 + 20 / 60) && near(x1({ aim: 38 }).x, 40 - 20 / 60) && near(x1({ aim: 41 }).x, 40 + 10 / 60), 'an aim point moves the ball by ten times the distance a second');
    ok(near(x1({ aim: 70 }).x, 40 + 72 / 60) && near(x1({ aim: 0 }).x, 40 - 72 / 60) && near(x1({ aim: 47.2 }).x, 40 + 72 / 60), 'but never faster than 72 a second');
    ok(near(x1({ aim: 70, dir: -1 }).x, 40 - 72 / 60) && near(x1({ aim: 10, dir: 1 }).x, 40 + 72 / 60), 'a direction wins over an aim point');
    ok(x1({ aim: NaN }).x === 40 && x1({ aim: undefined }).x === 40 && x1({ aim: '60' }).x === 40 && x1({ aim: null }).x === 40 && x1({ aim: Infinity }).x === 40 + 72 / 60, 'an aim point that is not a number is not followed (and one that is far away is the full speed)');
    ok(near(x1({ dir: 7 }).x, 40 + 72 / 60) && near(x1({ dir: -7 }).x, 40 - 72 / 60), 'a direction is its sign');
    const e1 = blank(1, 5); run(e1, 2, { dir: -1 });
    const e2 = blank(1, 75); run(e2, 2, { dir: 1 });
    ok(e1.x === 4 && e2.x === 76, 'the ball stays inside the field: its middle between 4 and 76');
    const r = blank(1, 4.5); step(r, { dir: -1 });
    ok(r.x === 4, 'a step that would cross the wall stops at it');
    const k = blank(1, 40); let top = 0; for (let i = 0; i < 120; i++) { step(k, { aim: 60 }); top = Math.max(top, k.x); }
    ok(top <= 60 + 1e-9 && k.x > 59.999, 'an aim point is reached and not passed (' + k.x.toFixed(4) + ')');
    ok(Math.abs(k.vx) < 0.01, 'the ball is standing still when it has got there');
    const v = blank(1, 40); step(v, { dir: 1 });
    ok(v.vx === 72, 'the sideways speed is kept for the screen');
  }

  /* ---------- a bar that does not let the ball through: landing, being carried, getting off ---------- */
  {
    const s = blank(1, 40, 20), bar = put(s, 60, 10, 26);
    let n = 0, landed = -1;
    while (n < 400 && landed < 0) { step(s, {}); n++; if (has(s, 'land')) landed = n; }
    ok(landed > 0 && s.on === bar && count(s, 'land') === 1 && near(s.y, bar.y - 4, 1e-9) && s.vy === 0, 'a ball over a bar that is not open under it lands on it, and is told so once: its middle 4 above the bar');
    const y0 = bar.y;
    s.vy = 77; step(s, {}); ok(s.vy === 0, 'a ball on a bar has no falling speed');
    for (let i = 0; i < 29; i++) step(s, {});
    ok(near(bar.y, y0 - 30 * dy0(1), 1e-9) && near(s.y, bar.y - 4, 1e-9) && s.on === bar && s.vy === 0 && count(s, 'land') === 1 && s.x === 40, 'it is carried up with the bar, at the speed of the bar, and stays where it is sideways');
    ok(s.lives === 3 && s.passed === 0 && s.score === 0, 'nothing is scored while it is carried');
    /* steering to the gap: off the bar and through */
    s.ev.length = 0;
    let off = -1;
    for (let i = 0; i < 120 && off < 0; i++) { step(s, { aim: 10 }); if (s.on === null) off = i; }
    ok(off > 0 && s.on === null && s.x <= 20 + 1e-9 && s.x > 18.7, 'steering into the gap lets the ball off the bar as soon as it is at the edge of the open part: 10 from the middle of the gap (' + s.x.toFixed(2) + ')');
    for (let i = 0; i < 60; i++) step(s, { aim: 10 });
    ok(s.passed === 1 && s.y - 4 >= bar.y + 4 && count(s, 'land') === 0 && !s.on, 'then it falls through, and the bar is behind it');
  }
  {
    /* a ball that is over the opening goes through without landing */
    const s = blank(1, 45, 20), bar = put(s, 60, 40, 26);
    run(s, 1.2, {});
    ok(count(s, 'land') === 0 && s.on === null && s.passed === 1 && s.y > bar.y + 8 && has(s, 'pass'), 'a ball over the open part goes through the bar and is not caught');
    const edgeIn = blank(1, 49.99, 20), edgeOut = blank(1, 50.01, 20);
    put(edgeIn, 60, 40, 26); put(edgeOut, 60, 40, 26);
    run(edgeIn, 1.2, {}); run(edgeOut, 0.9, {});
    ok(edgeIn.passed === 1 && edgeIn.on === null && edgeOut.on !== null, 'just inside the edge of the opening it goes through, just outside it lands (10 from the middle of a gap of 26)');
    const left = blank(1, 30.01, 20), leftOut = blank(1, 29.99, 20);
    put(left, 60, 40, 26); put(leftOut, 60, 40, 26);
    run(left, 1.2, {}); run(leftOut, 0.9, {});
    ok(left.passed === 1 && leftOut.on !== null, 'and the same on the left');
    const narrow = blank(1, 40, 20); put(narrow, 60, 40, 20);
    const narrow2 = blank(1, 46.9, 20); put(narrow2, 60, 40, 20);
    const narrow3 = blank(1, 47.1, 20); put(narrow3, 60, 40, 20);
    run(narrow, 1.2, {}); run(narrow2, 1.2, {}); run(narrow3, 0.9, {});
    ok(narrow.passed === 1 && narrow2.passed === 1 && narrow3.on !== null, 'a gap of 20 lets the ball through within 7 of its middle');
    /* a bar above the ball does not hold it; a bar the ball has gone through does not pull it back */
    const a = blank(1, 40, 100), b = put(a, 50, 10, 26);
    a.ev.length = 0; run(a, 0.5, {});
    ok(a.on === null && !has(a, 'land') && a.y > 100, 'a bar above the ball, with a gap far from it, does not catch the ball');
    /* from below: a ball on the floor is picked up by a bar that comes up under it */
    const f = blank(1, 40, 124), fb = put(f, 128.5, 10, 26);
    let t = 0; while (t < 10 && !has(f, 'land')) { step(f, {}); t++; }
    ok(t === 2 && f.on === fb && near(f.y, fb.y - 4, 1e-9) && f.vy === 0, 'a bar that comes up from under the field picks up a ball on the floor on the tick its top gets above the bottom of the ball');
    const f2 = blank(1, 40, 124), fb2 = put(f2, 128.5, 40, 26);
    run(f2, 1, {});
    ok(f2.on === null && f2.passed === 1 && count(f2, 'land') === 0 && f2.y === 124, 'a bar with its gap right there goes by a ball on the floor, and the ball stays on the floor');
    const f3 = blank(1, 40, 124), fb3 = put(f3, 130, 40, 26);
    run(f3, 0.05, {});
    ok(f3.on === null && f3.y === 124 && f3.passed === 0, 'a bar still under the field does nothing');
    /* a ball that is already inside the thickness of a bar is not caught by it, and the opening holds it */
    const ins = blank(1, 5, 60 - 4 + 0.5 * dy0(1)), ib = put(ins, 60, 40, 26);
    step(ins, {});
    ok(ins.on === null && !has(ins, 'land') && ins.x === 30 && ins.y > 56.2, 'a ball that is already inside a bar (its bottom below the top of the bar) falls on and is held in the opening');
    const ins2 = blank(1, 5, 60 - 4 - 0.5 * dy0(1)); put(ins2, 60, 40, 26);
    step(ins2, {});
    ok(ins2.on !== null && has(ins2, 'land'), 'while a ball whose bottom is above the bar is caught');
    /* a bar that is carrying the ball: the ball keeps its place on it while steering, the bar goes on */
    const c = blank(1, 40, 20), cb = put(c, 60, 5, 20);
    for (let i = 0; i < 100 && !c.on; i++) step(c, {});
    for (let i = 0; i < 20; i++) step(c, { dir: 1 });
    ok(c.on === cb && near(c.x, 40 + 20 * 72 / 60, 1e-6) && near(c.y, cb.y - 4, 1e-9), 'on a bar the ball can be steered sideways and rises all the time');
  }

  /* ---------- held inside the opening ---------- */
  {
    const s = blank(1, 40, 60), bar = put(s, 60, 40, 26);
    let maxX = 0, overlap = 0, ok1 = true;
    for (let i = 0; i < 80 && !s.over; i++) {
      step(s, { dir: 1 });
      if (s.y + 4 > bar.y && s.y - 4 < bar.y + 4) { overlap++; maxX = Math.max(maxX, s.x); if (s.x > 50 + 1e-9 || s.x < 30 - 1e-9) ok1 = false; }
    }
    ok(ok1 && overlap > 3 && near(maxX, 50, 1e-9), 'a ball in the opening of a bar cannot be steered out of it: it stops 10 from the middle of the gap (' + maxX.toFixed(3) + ')');
    ok(s.x > 70, 'once it is below the bar it can go where it likes (' + s.x.toFixed(1) + ')');
    const t = blank(1, 40, 60), tb = put(t, 60, 40, 26); let minX = 99;
    for (let i = 0; i < 80; i++) { step(t, { dir: -1 }); if (t.y + 4 > tb.y && t.y - 4 < tb.y + 4) minX = Math.min(minX, t.x); }
    ok(near(minX, 30, 1e-9), 'the same to the left');
    const u = blank(1, 25, 60), ub = put(u, 60, 25, 20); let maxU = 0;
    for (let i = 0; i < 80; i++) { step(u, { dir: 1 }); if (u.y + 4 > ub.y && u.y - 4 < ub.y + 4) maxU = Math.max(maxU, u.x); }
    ok(near(maxU, 32, 1e-9), 'the opening is the one of this bar (at most 7 from the middle of a gap of 20)');
  }

  /* ---------- the points, and the extra lives ---------- */
  {
    const s = blank(1, 40, 30), bar = put(s, 40, 40, 26);
    let passAt = -1, tp = 0;
    while (tp < 400 && passAt < 0) { step(s, {}); tp++; if (has(s, 'pass')) passAt = tp; }
    ok(passAt > 0 && s.passed === 1 && s.score === 1 && bar.done === true && count(s, 'pass') === 1 && GP.score(s) === 1, 'a bar is a point when the whole ball is below it');
    ok(s.y - 4 >= bar.y + 4 - 1e-9 && s.y - 4 < bar.y + 4 + 6, 'it counts as soon as the top of the ball is below the underside of the bar, not before');
    run(s, 1, {});
    ok(s.passed === 1 && count(s, 'pass') === 1, 'and only once');
    const two = blank(1, 40, 20); put(two, 40, 40, 26); put(two, 74, 40, 26);
    run(two, 3, {});
    ok(two.passed === 2 && count(two, 'pass') === 2 && two.score === 2, 'two bars are two points');
    const lowFirst = blank(1, 40, 90), lb = put(lowFirst, 40, 40, 26);
    run(lowFirst, 0.1, {});
    ok(lb.done && lowFirst.passed === 1, 'a bar that is already above the ball counts');
    /* lives */
    const life = (passed, lives) => { const q = blank(1, 40, 90); q.passed = passed; q.score = passed; q.lives = lives; put(q, 40, 40, 26); step(q, {}); return q; };
    const a = life(49, 2), b = life(49, 5), c = life(50, 2), d = life(99, 4), e = life(98, 2), f = life(149, 5), g = life(49, 4);
    ok(a.passed === 50 && a.lives === 3 && has(a, 'life') && count(a, 'life') === 1, 'the 50th bar gives a life');
    ok(b.passed === 50 && b.lives === 5 && !has(b, 'life'), 'but not past five');
    ok(c.passed === 51 && c.lives === 2 && !has(c, 'life'), 'the 51st does not');
    ok(d.passed === 100 && d.lives === 5 && has(d, 'life'), 'the 100th does (4 become 5)');
    ok(e.passed === 99 && e.lives === 2 && !has(e, 'life'), 'the 99th does not');
    ok(f.lives === 5 && !has(f, 'life') && g.lives === 5 && has(g, 'life'), 'the cap is five');
    ok(a.ev.indexOf('pass') < a.ev.indexOf('life'), 'the bar is told before the life');
    const speeds = blank(1, 40, 90); speeds.passed = 59; put(speeds, 40, 40, 26); step(speeds, {});
    ok(speeds.passed === 60 && near(speeds.u, 26 + 18 * 59 / 60, 1e-9), 'the speed of the bars follows the number of bars behind the ball (and is that of the tick before)');
    step(speeds, {});
    ok(speeds.u === 44, 'and at the 60th bar it is the speed of the level');
  }

  /* ---------- the crush, and the way back ---------- */
  {
    const mk = (y, lives) => { const s = blank(1, 40, y - 4), b1 = put(s, y, 5, 26), b2 = put(s, y + 34, 70, 26); s.on = b1; s.lives = lives === undefined ? 3 : lives; return { s, b1, b2 }; };
    const d = dy0(1);
    const a = mk(8 + d + 0.01), b = mk(8 + d - 0.01);
    step(a.s, {}); step(b.s, {});
    ok(a.s.lives === 3 && a.s.on === a.b1 && !has(a.s, 'crush'), 'a ball whose top is still above the top edge is carried on');
    ok(b.s.lives === 2 && b.s.crushes === 1 && has(b.s, 'crush') && count(b.s, 'crush') === 1 && !b.s.over, 'a ball whose top gets to the top edge loses a life');
    ok(b.s.on === null && b.s.vy === 0 && near(b.s.y, b.b1.y + 4 + 4 + 1, 1e-9) && b.s.x === 70, 'and is put just below that bar (its middle 9 under the bar), over the gap of the next one');
    ok(b.s.x === b.b2.gx && b.s.lives === 2, 'the gap of the next bar, not the one before');
    step(b.s, {});
    ok(has(b.s, 'pass') && b.b1.done && b.s.passed === 1, 'the bar that carried it counts as passed on the next tick');
    run(b.s, 0.5, {});
    ok(b.s.on === null && b.s.passed >= 2 && b.s.lives === 2, 'and it falls through the next bar without landing');
    const e = mk(8 + d - 0.01, 1);
    step(e.s, {});
    ok(e.s.over && e.s.lives === 0 && e.s.crushes === 1 && e.s.ev.join() === 'crush,over' && GP.result(e.s) === 'over', 'the last life: the game is over (crush, then over)');
    ok(e.s.on === e.b1 && e.s.x === 40 && e.s.y < 5, 'and the ball is where it was crushed, it does not go back');
    const frozen = state(e.s) + e.s.acc; run(e.s, 1, { dir: 1 }); step(e.s, {}); GP.step(e.s, 1, {});
    ok(state(e.s) + e.s.acc === frozen, 'nothing moves after the end, and no time is kept');
    const f = mk(8 + d - 0.01, 3); f.s.crushes = 5; step(f.s, {});
    ok(f.s.crushes === 6, 'the crushes are counted');
    /* three crushes in a row end a game with an idle ball */
    const idle = fresh(1, 4); let first = -1;
    for (let i = 0; i < 60 * 120 && !idle.over; i++) { step(idle, {}); if (first < 0 && idle.crushes > 0) first = i; }
    ok(idle.over && idle.crushes === 3 && idle.lives === 0 && first > 0, 'a ball that is never steered ends up crushed three times');
    /* the ball respawns where the next bar is, not where it was */
    const r = blank(1, 40, 30), r1 = put(r, 34, 12, 26), r2 = put(r, 68, 60, 26), r3 = put(r, 102, 20, 26);
    r.on = r1; r.y = r1.y - 4; r.x = 70;
    step(r, {});
    ok(r.crushes === 0 && r.on === r1 && r.lives === 3, 'a ball that is not near the top is not crushed');
    const z = blank(1, 70, 4.2); const z1 = put(z, 8 + d - 0.001, 12, 26), z2 = put(z, 42 + d - 0.001, 60, 26), z3 = put(z, 76 + d - 0.001, 20, 26);
    z.on = z1; step(z, {});
    ok(z.crushes === 1 && z.x === 60 && near(z.y, z1.y + 9, 1e-9), 'the next bar below is the one the ball goes to, and not the one after');
  }

  /* ---------- bars that leave ---------- */
  {
    const s = fresh(1, 6);
    run(s, 40, perfect);
    ok(s.bars.length <= 7 && s.bars[0].y + 4 >= -34 && s.bars[s.bars.length - 1].y <= 128 + 34 + 1e-6 && s.bars[s.bars.length - 1].y > 128 - 1e-6, 'the bars above the field are dropped and the ones below it are made as they are needed (' + s.bars.length + ' of them)');
    const many = blank(1); many.nextY = 100; step(many, {});
    const rr = dy0(1);
    ok(many.bars.length === 2 && near(many.bars[0].y, 100 - rr, 1e-9) && near(many.bars[1].y, 134 - rr, 1e-9) && near(many.nextY, 168 - rr, 1e-9) && many.made === 6 && many.bars[1].id === 5, 'when the next bar is far behind, one tick makes all the bars that are due (two of them here, 34 apart)');
    const t = blank(1, 40, 60); put(t, -20, 10, 26); put(t, -39, 10, 26); put(t, 80, 10, 26);
    step(t, {});
    ok(t.bars.map(b => Math.round(b.y)).join() === '-20,80', 'a bar goes when its underside is more than 34 above the field');
    const keep = blank(1, 40, -54); const kb = put(keep, -50, 10, 26); put(keep, -16, 40, 26); keep.on = kb; keep.lives = 9;
    step(keep, {});
    ok(keep.bars.indexOf(kb) >= 0 && keep.crushes === 1, 'a bar that the ball is on is not dropped');
  }

  /* ---------- steps of any size ---------- */
  {
    const mkq = () => { const q = fresh(1, 3); return q; };
    const a = mkq(), b = mkq(), d = mkq(), e = mkq();
    [a, b, d, e].forEach(x => { x.lives = 99; });
    for (let i = 0; i < 600; i++) GP.step(a, 1 / 60, { aim: 20 });
    for (let i = 0; i < 100; i++) GP.step(b, 0.1, { aim: 20 });
    for (let i = 0; i < 20; i++) GP.step(d, 0.5, { aim: 20 });
    for (let i = 0; i < 10; i++) GP.step(e, 1, { aim: 20 });
    ok(ticks(a) === 600 && ticks(b) === 600 && ticks(d) === 600 && ticks(e) === 600, 'ten seconds are 600 ticks, whatever the size of the steps');
    const strip = s => state(s).replace(/"acc":[^,]*,/, '');
    ok(strip(a) === strip(b) && strip(a) === strip(d) && strip(a) === strip(e), 'and the game is the same after them');
    const f = mkq(); GP.step(f, 0.01, {}); GP.step(f, 0.01, {}); GP.step(f, 0.01, {});
    ok(ticks(f) === 1 && near(f.acc, 0.03 - 1 / 60, 1e-9), 'steps shorter than a tick are put together');
    const g = mkq(); for (let i = 0; i < 59; i++) GP.step(g, 1 / 60, {});
    ok(ticks(g) === 59 && near(g.acc, 0, 1e-6), 'a tick is a tick even with the rounding of 1/60');
    const h = mkq(); GP.step(h, 5, {});
    ok(ticks(h) === 60, 'a long step counts for one second at most');
    const i0 = mkq(), j = mkq(), k = mkq(), l = mkq();
    GP.step(i0, 0, {}); GP.step(j, -1, {}); GP.step(k, NaN, {}); GP.step(l, '0.5', {});
    ok(ticks(i0) === 0 && ticks(j) === 0 && ticks(k) === 0 && ticks(l) === 0 && i0.acc === 0 && j.acc === 0 && k.acc === 0, 'a step that is zero, negative or not a number does nothing');
    const m = mkq(); m.over = true; GP.step(m, 1, {});
    ok(ticks(m) === 0 && m.acc === 0, 'after the end the steps do nothing and keep no time');
    const o = blank(1, 40, 4), ob = put(o, 8 + 2.5 * dy0(1), 5, 26); o.on = ob; o.lives = 1;
    GP.step(o, 1, {});
    ok(o.over && ticks(o) === 3 && o.ev.join() === 'crush,over', 'a step that goes past the end stops at the tick that ends it (3 ticks, not 60)');
  }

  /* ---------- whole games ---------- */
  {
    /* a player with no delay never loses a life, at any level, on any road */
    [0, 1, 2].forEach(lv => [1, 2, 3, 4].forEach(seed => {
      const s = fresh(lv, seed);
      run(s, 40, perfect);
      ok(!s.over && s.crushes === 0 && s.lives >= 3 && s.passed > 20, 'level ' + lv + ', seed ' + seed + ': steered without delay, the ball is never carried to the top (bars passed: ' + s.passed + ')');
    }));
    /* the gaps that are hardest to follow: always the furthest move there is, one way and then the other */
    const worst = { 'every move right': [0.9999], 'every move left': [0.0001], 'back and forth': [0, 1], 'twice, then back': [0, 0, 1, 1], 'one way, two back': [0, 1, 1], 'two ways, one back': [1, 0, 0], 'far and near': [0.05, 0.95, 0.5] };
    [0, 1, 2].forEach(lv => Object.keys(worst).forEach(name => {
      const s = rigged(lv, worst[name]);
      run(s, 50, perfect);
      ok(!s.over && s.crushes === 0 && s.passed > 30, 'level ' + lv + ', gaps that ' + name + ': no life lost without delay (' + s.passed + ' bars)');
    }));
    /* a ball that is never steered */
    [0, 1, 2].forEach(lv => [1, 2, 3].forEach(seed => {
      const s = fresh(lv, seed); run(s, 120, {});
      ok(s.over && s.crushes === 3 && s.score < 40, 'level ' + lv + ', seed ' + seed + ': never steered, it loses all three lives (' + s.score + ' points)');
    }));
    /* a player that is late: loses lives, and sooner the harder the level */
    const mean = (lv, delay, k) => { let sum = 0, tsum = 0, allOver = true; for (let seed = 1; seed <= 4; seed++) { const s = fresh(lv, seed); run(s, 300, slow(delay, k)); sum += s.score; tsum += s.t; if (!s.over) allOver = false; } return { score: sum / 4, time: tsum / 4, over: allOver }; };
    const m = [0, 1, 2].map(lv => mean(lv, 0.45, 0.8));
    ok(m.every(x => x.over) && m[0].score > m[1].score && m[1].score > m[2].score && m[2].score > 30, 'a player that is half a second late loses all three lives at every level, and the harder the level the sooner (' + m.map(x => Math.round(x.score)).join(' > ') + ' bars)');
    ok(m[0].time > m[1].time && m[1].time > m[2].time, 'the harder the level, the shorter the game (' + m.map(x => Math.round(x.time)).join(' > ') + ' seconds)');
    const q = [0, 1, 2].map(lv => mean(lv, 0.1, 1));
    ok(q.every(x => x.score > 0), 'a player that is a tenth of a second late gets points');
    /* the rise of the speed over a whole game */
    const sp = fresh(2, 3); run(sp, 60, perfect);
    ok(sp.u > 54 && sp.u <= 180 && (near(sp.u, speed(2, sp.passed), 1e-6) || near(sp.u, speed(2, sp.passed - 1), 1e-6)), 'the speed of the bars is the speed of the level at the number of bars behind the ball');
    const ev = fresh(1, 2); let evs = {};
    for (let i = 0; i < 60 * 80 && !ev.over; i++) { GP.step(ev, T, perfect(ev)); ev.ev.forEach(e => { evs[e] = (evs[e] || 0) + 1; }); ev.ev.length = 0; }
    ok(evs.pass === ev.passed && evs.life >= 1 && !evs.crush && !evs.over, 'the events of a game: one pass for each point, a life every 50 bars, no crush');
    ok(ev.lives === Math.min(5, 3 + evs.life) && ev.lives >= 4, 'the lives are three and one for each life told');
  }
  if (deep) {
    /* longer: the same without delay for several minutes, on more roads, and the steps of a game on 7 sizes */
    [0, 1, 2].forEach(lv => [11, 12, 13, 14, 15, 16].forEach(seed => {
      const s = fresh(lv, seed); run(s, 150, perfect);
      ok(!s.over && s.crushes === 0 && s.passed > 100, 'level ' + lv + ', seed ' + seed + ': two and a half minutes without a life lost (' + s.passed + ' bars)');
    }));
    [0, 1, 2].forEach(lv => ['zigzag', 'flat', 'wide'].forEach((name, ix) => {
      const vals = [[0, 1], [0.5], [0.02, 0.5, 0.98, 0.5]][ix];
      const s = rigged(lv, vals); run(s, 150, perfect);
      ok(!s.over && s.crushes === 0, 'level ' + lv + ', ' + name + ': no life lost in two and a half minutes');
    }));
    const sizes = [1 / 60, 1 / 30, 0.05, 0.1, 0.25, 0.5, 1];
    const strip = s => state(s).replace(/"acc":[^,]*,/, '');
    sizes.forEach(sz => {
      const s = fresh(1, 7), r2 = fresh(1, 7); s.lives = 99; r2.lives = 99; const n = Math.round(20 / sz);
      for (let i = 0; i < n; i++) GP.step(s, sz, { aim: 33 });
      for (let i = 0; i < 60 * 20; i++) GP.step(r2, 1 / 60, { aim: 33 });
      ok(strip(s) === strip(r2), 'twenty seconds in steps of ' + sz + ' give the same game');
    });
  }
  return c;
}

const BREAKS = [
  /* the numbers */
  ['the field is wider', 'W: 80, H', 'W: 90, H'],
  ['the field is lower', 'H: 128, R', 'H: 120, R'],
  ['the ball is bigger', 'R: 4, T', 'R: 5, T'],
  ['the bars are thicker', 'T: 4, SP', 'T: 5, SP'],
  ['the bars are further apart', 'SP: 34, FIRST', 'SP: 36, FIRST'],
  ['the first bar is lower', 'FIRST: 52', 'FIRST: 60'],
  ['the ball starts lower', 'START: 20', 'START: 30'],
  ['the ball is faster sideways', 'VX: 72', 'VX: 80'],
  ['the ball follows an aim point more sharply', 'AIM: 10', 'AIM: 14'],
  ['gravity is stronger', 'GRAV: 260', 'GRAV: 300'],
  ['the ball falls faster at the most', 'VT: 170', 'VT: 200'],
  ['the ball needs no room to spare', 'SLACK: 1,', 'SLACK: 0,'],
  ['the gaps may touch the wall', 'MARGIN: 1,', 'MARGIN: 0,'],
  ['four lives', 'LIVES: 3', 'LIVES: 4'],
  ['six lives at the most', 'MAXL: 5', 'MAXL: 6'],
  ['a life every 40 bars', 'EVERY: 50', 'EVERY: 40'],
  ['the cap on the shift is higher', 'SK: 2000', 'SK: 3000'],
  ['the easy level starts faster', '{ u0: 20, u1: 34,', '{ u0: 24, u1: 34,'],
  ['the easy level ends faster', 'u1: 34, ux: 0.4,', 'u1: 38, ux: 0.4,'],
  ['the easy level speeds up faster later', 'ux: 0.4, um: 120,', 'ux: 0.6, um: 120,'],
  ['the easy level has a higher top', 'um: 120, g0: 34,', 'um: 140, g0: 34,'],
  ['the easy level starts with narrower gaps', 'g0: 34, g1: 26, s0: 30,', 'g0: 30, g1: 26, s0: 30,'],
  ['the easy level ends with narrower gaps', 'g1: 26, s0: 30,', 'g1: 22, s0: 30,'],
  ['the easy level moves its gaps further at first', 's0: 30, s1: 36,', 's0: 34, s1: 36,'],
  ['the easy level moves its gaps further in the end', 's1: 36, far: 60 },\n      { u0: 26,', 's1: 40, far: 60 },\n      { u0: 26,'],
  ['the middle level starts faster', '{ u0: 26, u1: 44,', '{ u0: 30, u1: 44,'],
  ['the middle level ends faster', 'u1: 44, ux: 0.6,', 'u1: 50, ux: 0.6,'],
  ['the middle level speeds up faster later', 'ux: 0.6, um: 150,', 'ux: 0.9, um: 150,'],
  ['the middle level has a lower top', 'um: 150, g0: 30,', 'um: 130, g0: 30,'],
  ['the middle level starts with wider gaps', 'g0: 30, g1: 23,', 'g0: 34, g1: 23,'],
  ['the middle level ends with wider gaps', 'g1: 23, s0: 34,', 'g1: 26, s0: 34,'],
  ['the middle level moves its gaps less at first', 's0: 34, s1: 42,', 's0: 30, s1: 42,'],
  ['the middle level moves its gaps less in the end', 's1: 42, far: 60', 's1: 38, far: 60'],
  ['the hard level starts slower', '{ u0: 32, u1: 54,', '{ u0: 28, u1: 54,'],
  ['the hard level ends slower', 'u1: 54, ux: 0.8,', 'u1: 48, ux: 0.8,'],
  ['the hard level speeds up slower later', 'ux: 0.8, um: 180,', 'ux: 0.5, um: 180,'],
  ['the hard level has a lower top', 'um: 180, g0: 28,', 'um: 160, g0: 28,'],
  ['the hard level starts with wider gaps', 'g0: 28, g1: 20,', 'g0: 32, g1: 20,'],
  ['the hard level ends with wider gaps', 'g1: 20, s0: 36,', 'g1: 24, s0: 36,'],
  ['the hard level moves its gaps less at first', 's0: 36, s1: 46,', 's0: 30, s1: 46,'],
  ['the hard level moves its gaps less in the end', 's1: 46, far: 60 }\n    ]', 's1: 40, far: 60 }\n    ]'],
  ['the bars take longer to get fast', '{ u0: 32, u1: 54, ux: 0.8, um: 180, g0: 28, g1: 20, s0: 36, s1: 46, far: 60', '{ u0: 32, u1: 54, ux: 0.8, um: 180, g0: 28, g1: 20, s0: 36, s1: 46, far: 90'],
  ['the middle level gets there sooner', 's0: 34, s1: 42, far: 60', 's0: 34, s1: 42, far: 40'],
  /* the fit */
  ['a ball needs less room', 'Math.max(0, b.gw / 2 - GP.R + GP.SLACK)', 'Math.max(0, b.gw / 2 - GP.R - 1 + GP.SLACK)'],
  ['a ball needs no room at the sides of the gap', 'Math.max(0, b.gw / 2 - GP.R + GP.SLACK)', 'Math.max(0, b.gw / 2 + GP.SLACK)'],
  ['a ball is taken for a point', 'Math.max(0, b.gw / 2 - GP.R + GP.SLACK)', 'Math.max(0, b.gw / 2 + GP.SLACK - 1)'],
  ['the room is the whole gap', 'Math.max(0, b.gw / 2 - GP.R + GP.SLACK)', 'Math.max(0, b.gw - GP.R + GP.SLACK)'],
  ['a gap too narrow has negative room', 'Math.max(0, b.gw / 2 - GP.R + GP.SLACK)', '(b.gw / 2 - GP.R + GP.SLACK)'],
  ['a ball fits on the right side only', 'return Math.abs(x - b.gx) <= fitOf(b) + 1e-9;', 'return (x - b.gx) <= fitOf(b) + 1e-9;'],
  ['a ball fits on the left side only', 'return Math.abs(x - b.gx) <= fitOf(b) + 1e-9;', 'return (b.gx - x) <= fitOf(b) + 1e-9;'],
  ['a ball fits when it is just outside', 'return Math.abs(x - b.gx) <= fitOf(b) + 1e-9;', 'return Math.abs(x - b.gx) <= fitOf(b) + 0.5;'],
  ['a ball only fits at the middle', 'return Math.abs(x - b.gx) <= fitOf(b) + 1e-9;', 'return Math.abs(x - b.gx) < 0.5;'],
  /* speed and shift */
  ['the numbers do not stop growing at the far bar', 'Math.min(1, n / L.far)', 'n / L.far'],
  ['the numbers take twice as long', 'Math.min(1, n / L.far)', 'Math.min(1, n / (2 * L.far))'],
  ['the numbers grow the wrong way', 'return L[a] + (L[b] - L[a]) * Math.min(1, n / L.far);', 'return L[a] + (L[a] - L[b]) * Math.min(1, n / L.far);'],
  ['the numbers start at the end', 'return L[a] + (L[b] - L[a]) * Math.min(1, n / L.far);', 'return L[b] + (L[b] - L[a]) * Math.min(1, n / L.far);'],
  ['the speed has no top', 'return Math.min(L.um, ramp(L, \'u0\', \'u1\', passed) + L.ux * Math.max(0, passed - L.far));', 'return ramp(L, \'u0\', \'u1\', passed) + L.ux * Math.max(0, passed - L.far);'],
  ['the speed does not grow after the far bar', 'L.ux * Math.max(0, passed - L.far)', '0'],
  ['the speed grows from the first bar', 'L.ux * Math.max(0, passed - L.far)', 'L.ux * passed'],
  ['the speed drops before the far bar', 'L.ux * Math.max(0, passed - L.far)', 'L.ux * (passed - L.far)'],
  ['the speed grows twice as fast after the far bar', 'L.ux * Math.max(0, passed - L.far)', '2 * L.ux * Math.max(0, passed - L.far)'],
  ['the speed is the top at once', 'return Math.min(L.um, ramp(L, \'u0\', \'u1\', passed) + L.ux * Math.max(0, passed - L.far));', 'return L.um;'],
  ['the speed function takes the wrong level', 'GP.speed = function (level, passed) { return speedAt(GP.LEVELS[level === 0 || level === 2 ? level : 1], passed); };', 'GP.speed = function (level, passed) { return speedAt(GP.LEVELS[1], passed); };'],
  ['the speed function has no default level', 'GP.speed = function (level, passed) { return speedAt(GP.LEVELS[level === 0 || level === 2 ? level : 1], passed); };', 'GP.speed = function (level, passed) { return speedAt(GP.LEVELS[level], passed); };'],
  ['the shift function takes the wrong level', 'GP.shift = function (level, n) { return shiftAt(GP.LEVELS[level === 0 || level === 2 ? level : 1], n); };', 'GP.shift = function (level, n) { return shiftAt(GP.LEVELS[1], n); };'],
  ['the shift function has no default level', 'GP.shift = function (level, n) { return shiftAt(GP.LEVELS[level === 0 || level === 2 ? level : 1], n); };', 'GP.shift = function (level, n) { return shiftAt(GP.LEVELS[level], n); };'],
  ['the shift is never capped by the speed', 'return Math.min(ramp(L, \'s0\', \'s1\', n), GP.SK / speedAt(L, n));', 'return ramp(L, \'s0\', \'s1\', n);'],
  ['the shift is always the cap', 'return Math.min(ramp(L, \'s0\', \'s1\', n), GP.SK / speedAt(L, n));', 'return GP.SK / speedAt(L, n);'],
  ['the shift does not grow', 'return Math.min(ramp(L, \'s0\', \'s1\', n), GP.SK / speedAt(L, n));', 'return Math.min(L.s0, GP.SK / speedAt(L, n));'],
  ['the cap takes the speed at the start', 'GP.SK / speedAt(L, n)', 'GP.SK / L.u0'],
  ['the cap is twice as loose', 'GP.SK / speedAt(L, n)', '2 * GP.SK / speedAt(L, n)'],
  /* the bars */
  ['a bar is always the same width', 'gw = ramp(L, \'g0\', \'g1\', n),', 'gw = L.g0,'],
  ['a bar is always the narrowest', 'gw = ramp(L, \'g0\', \'g1\', n),', 'gw = L.g1,'],
  ['the shift of the level is not used', 'sh = shiftAt(L, n),', 'sh = L.s0,'],
  ['the shift is counted from the wrong bar', 'sh = shiftAt(L, n),', 'sh = shiftAt(L, 0),'],
  ['a bar does not keep clear of the wall', 'lo = gw / 2 + GP.MARGIN,', 'lo = gw / 2,'],
  ['the right wall is not the same as the left', 'hi = GP.W - lo,', 'hi = GP.W - lo - 6,'],
  ['the gap moves by the number itself', 'gx = s.gx + (r - 0.5) * 2 * sh;', 'gx = s.gx + r * 2 * sh;'],
  ['the gap moves half as far', 'gx = s.gx + (r - 0.5) * 2 * sh;', 'gx = s.gx + (r - 0.5) * sh;'],
  ['the gap moves only to the right', 'gx = s.gx + (r - 0.5) * 2 * sh;', 'gx = s.gx + Math.abs(r - 0.5) * 2 * sh;'],
  ['the gap moves from the middle of the field', 'gx = s.gx + (r - 0.5) * 2 * sh;', 'gx = GP.W / 2 + (r - 0.5) * 2 * sh;'],
  ['the gap moves the wrong way', 'gx = s.gx + (r - 0.5) * 2 * sh;', 'gx = s.gx - (r - 0.5) * 2 * sh;'],
  ['a gap past the left wall sticks to it', 'if (gx < lo) gx = lo + (lo - gx);', 'if (gx < lo) gx = lo;'],
  ['a gap past the right wall sticks to it', 'else if (gx > hi) gx = hi - (gx - hi);', 'else if (gx > hi) gx = hi;'],
  ['a gap past the left wall goes through it', 'if (gx < lo) gx = lo + (lo - gx);', 'if (gx < lo) gx = gx;'],
  ['a gap past the right wall goes through it', 'else if (gx > hi) gx = hi - (gx - hi);', 'else if (gx > hi) gx = gx;'],
  ['a gap is not kept inside the field', 'gx = clamp(gx, lo, hi);', ''],
  ['the gap chain does not go on', 's.gx = gx;', ''],
  ['the ids do not count', 'id: s.made++,', 'id: 0,'],
  ['a bar starts somewhere else', 'y: y, gx: gx,', 'y: y + 2, gx: gx,'],
  ['a bar does not keep its gap', 'y: y, gx: gx, gw: gw,', 'y: y, gx: GP.W / 2, gw: gw,'],
  ['a bar does not keep its width', 'gx: gx, gw: gw,', 'gx: gx, gw: L.g0,'],
  ['a bar starts done', 'gw: gw, done: false', 'gw: gw, done: true'],
  /* the start */
  ['level 1 is not the default', 'var lv = level === 0 || level === 2 ? level : 1,', 'var lv = level === 0 || level === 1 ? level : 2,'],
  ['the seed is not used', 'rnd: G.rng(seed),', 'rnd: G.rng(1),'],
  ['the ball starts at the side', 'x: GP.W / 2, y: GP.START,', 'x: 10, y: GP.START,'],
  ['the ball starts on the floor', 'y: GP.START, vx: 0,', 'y: GP.H - GP.R, vx: 0,'],
  ['the ball starts with a speed', 'vx: 0, vy: 0, on: null,', 'vx: 0, vy: 50, on: null,'],
  ['the ball starts on a bar', 'vy: 0, on: null, bars: [],', 'vy: 0, on: {}, bars: [],'],
  ['the gaps start from the side', 'made: 0, gx: GP.W / 2,', 'made: 0, gx: 10,'],
  ['the first bar is late', 'gx: GP.W / 2, nextY: GP.FIRST,', 'gx: GP.W / 2, nextY: GP.FIRST + 10,'],
  ['the speed starts at the end', 'u: GP.LEVELS[lv].u0,', 'u: GP.LEVELS[lv].um,'],
  ['two lives to start with', 'lives: GP.LIVES,', 'lives: 2,'],
  ['the first bars are not all made', 'while (s.nextY <= GP.H + GP.SP) { makeBar(s, s.nextY); s.nextY += GP.SP; }\n    return s;', 'while (s.nextY < GP.H) { makeBar(s, s.nextY); s.nextY += GP.SP; }\n    return s;'],
  ['the bars are not made as the game goes on', 'while (s.nextY <= GP.H + GP.SP) { makeBar(s, s.nextY); s.nextY += GP.SP; }\n    /* sideways', 'while (s.nextY <= GP.H) { makeBar(s, s.nextY); s.nextY += GP.SP; }\n    /* sideways'],
  ['the next bar is made too late', 'while (s.nextY <= GP.H + GP.SP) { makeBar(s, s.nextY); s.nextY += GP.SP; }\n    /* sideways', 'while (s.nextY <= GP.H + GP.SP - 20) { makeBar(s, s.nextY); s.nextY += GP.SP; }\n    /* sideways'],
  ['the next bar is not spaced', 'while (s.nextY <= GP.H + GP.SP) { makeBar(s, s.nextY); s.nextY += GP.SP; }\n    /* sideways', 'while (s.nextY <= GP.H + GP.SP) { makeBar(s, s.nextY); s.nextY += GP.SP + 1; }\n    /* sideways'],
  ['only one bar is made in a tick', 'while (s.nextY <= GP.H + GP.SP) { makeBar(s, s.nextY); s.nextY += GP.SP; }\n    /* sideways', 'if (s.nextY <= GP.H + GP.SP) { makeBar(s, s.nextY); s.nextY += GP.SP; }\n    /* sideways'],
  /* the time and the bars rising */
  ['the time is not kept', 's.t += h;', 's.t += 0;'],
  ['the speed of the bars is not worked out', 's.u = speedAt(L, s.passed);', 's.u = L.u0;'],
  ['the speed follows the bars made', 's.u = speedAt(L, s.passed);', 's.u = speedAt(L, s.made);'],
  ['the bars rise twice as fast', 'rise = s.u * h;', 'rise = 2 * s.u * h;'],
  ['the bars sink', 's.bars[i].y -= rise;', 's.bars[i].y += rise;'],
  ['the bars do not all rise', 'for (i = 0; i < s.bars.length; i++) s.bars[i].y -= rise;', 'for (i = 1; i < s.bars.length; i++) s.bars[i].y -= rise;'],
  ['the next bar does not rise', 's.nextY -= rise;', ''],
  /* steering */
  ['a direction is always to the right', 'vx = (inp.dir > 0 ? 1 : -1) * GP.VX;', 'vx = GP.VX;'],
  ['a direction is always to the left', 'vx = (inp.dir > 0 ? 1 : -1) * GP.VX;', 'vx = -GP.VX;'],
  ['a direction is slower', 'vx = (inp.dir > 0 ? 1 : -1) * GP.VX;', 'vx = (inp.dir > 0 ? 1 : -1) * GP.VX / 2;'],
  ['a direction is its size', 'vx = (inp.dir > 0 ? 1 : -1) * GP.VX;', 'vx = inp.dir * GP.VX;'],
  ['an aim point wins over a direction', 'if (inp && inp.dir) vx', 'if (inp && inp.dir && !(typeof inp.aim === \'number\')) vx'],
  ['there is no input to look at', 'if (inp && inp.dir) vx', 'if (inp.dir) vx'],
  ['an aim point that is not a number is followed', 'typeof inp.aim === \'number\' && inp.aim === inp.aim)', 'typeof inp.aim !== \'undefined\')'],
  ['a number that is not a number is followed', ' && inp.aim === inp.aim)', ')'],
  ['an aim point is followed with no limit', 'clamp((inp.aim - s.x) * GP.AIM, -GP.VX, GP.VX)', '(inp.aim - s.x) * GP.AIM'],
  ['an aim point only moves to the right', 'clamp((inp.aim - s.x) * GP.AIM, -GP.VX, GP.VX)', 'clamp((inp.aim - s.x) * GP.AIM, 0, GP.VX)'],
  ['an aim point goes the wrong way', 'clamp((inp.aim - s.x) * GP.AIM, -GP.VX, GP.VX)', 'clamp((s.x - inp.aim) * GP.AIM, -GP.VX, GP.VX)'],
  ['an aim point is less sharp', 'clamp((inp.aim - s.x) * GP.AIM, -GP.VX, GP.VX)', 'clamp((inp.aim - s.x) * GP.AIM / 2, -GP.VX, GP.VX)'],
  ['the sideways speed is not kept', 's.vx = vx;', ''],
  ['the ball may leave the field on the left', 's.x = clamp(s.x + vx * h, GP.R, GP.W - GP.R);', 's.x = Math.min(s.x + vx * h, GP.W - GP.R);'],
  ['the ball may leave the field on the right', 's.x = clamp(s.x + vx * h, GP.R, GP.W - GP.R);', 's.x = Math.max(s.x + vx * h, GP.R);'],
  ['the walls are too near', 's.x = clamp(s.x + vx * h, GP.R, GP.W - GP.R);', 's.x = clamp(s.x + vx * h, 0, GP.W);'],
  ['the ball does not move sideways', 's.x = clamp(s.x + vx * h, GP.R, GP.W - GP.R);', 's.x = clamp(s.x, GP.R, GP.W - GP.R);'],
  /* the fall and the floor */
  ['gravity does not add up', 's.vy = Math.min(GP.VT, s.vy + GP.GRAV * h);', 's.vy = Math.min(GP.VT, GP.GRAV * h);'],
  ['the fall has no top speed', 's.vy = Math.min(GP.VT, s.vy + GP.GRAV * h);', 's.vy = s.vy + GP.GRAV * h;'],
  ['the fall is twice as strong', 's.vy = Math.min(GP.VT, s.vy + GP.GRAV * h);', 's.vy = Math.min(GP.VT, s.vy + 2 * GP.GRAV * h);'],
  ['the ball falls by the old speed', 'ny = Math.min(s.y + s.vy * h, GP.H - GP.R);', 'ny = Math.min(s.y + (s.vy - GP.GRAV * h) * h, GP.H - GP.R);'],
  ['there is no floor', 'ny = Math.min(s.y + s.vy * h, GP.H - GP.R);', 'ny = s.y + s.vy * h;'],
  ['the floor is too high', 'ny = Math.min(s.y + s.vy * h, GP.H - GP.R);', 'ny = Math.min(s.y + s.vy * h, GP.H - GP.R - 8);'],
  ['the floor is below the field', 'ny = Math.min(s.y + s.vy * h, GP.H - GP.R);', 'ny = Math.min(s.y + s.vy * h, GP.H);'],
  ['the ball keeps its speed on the floor', 'if (ny >= GP.H - GP.R) s.vy = 0;', ''],
  ['the ball loses its speed above the floor', 'if (ny >= GP.H - GP.R) s.vy = 0;', 'if (ny >= GP.H - GP.R - 30) s.vy = 0;'],
  ['the ball does not fall', 'if (!s.on) { s.y = ny;', 'if (!s.on) { s.y = s.y;'],
  /* landing and carrying */
  ['a ball on a bar does not follow it', 's.y = s.on.y - GP.R; s.vy = 0;', 's.vy = 0;'],
  ['a ball on a bar sinks into it', 's.y = s.on.y - GP.R; s.vy = 0;', 's.y = s.on.y; s.vy = 0;'],
  ['a ball on a bar keeps falling', 's.y = s.on.y - GP.R; s.vy = 0;', 's.y = s.on.y - GP.R;'],
  ['a ball is never let off a bar', 'if (GP.fit(s.on, s.x)) s.on = null;', ''],
  ['a ball is let off a bar anywhere', 'if (GP.fit(s.on, s.x)) s.on = null;', 's.on = null;'],
  ['a ball is let off too soon', 'if (GP.fit(s.on, s.x)) s.on = null;', 'if (Math.abs(s.x - s.on.gx) <= fitOf(s.on) + 6) s.on = null;'],
  ['a ball is let off too late', 'if (GP.fit(s.on, s.x)) s.on = null;', 'if (Math.abs(s.x - s.on.gx) <= 1) s.on = null;'],
  ['a bar below the ball is not caught', 'prev <= oldTop + 1e-9 &&', 'false &&'],
  ['every bar catches', 'prev <= oldTop + 1e-9 &&', ''],
  ['a bar it has to cross catches before it gets there', 'ny + GP.R >= b.y &&', 'ny + GP.R >= b.y - 10 &&'],
  ['a bar catches too late', 'ny + GP.R >= b.y &&', 'ny + GP.R >= b.y + 3 &&'],
  ['a bar with the ball over its gap catches', '&& !GP.fit(b, s.x)) { s.on = b;', ') { s.on = b;'],
  ['a bar with the ball outside its gap lets it through', '&& !GP.fit(b, s.x)) { s.on = b;', '&& GP.fit(b, s.x)) { s.on = b;'],
  ['the ball lands in the bar', 's.on = b; s.y = b.y - GP.R; s.vy = 0; s.ev.push(\'land\');', 's.on = b; s.y = b.y; s.vy = 0; s.ev.push(\'land\');'],
  ['the ball keeps its speed on a bar', 's.on = b; s.y = b.y - GP.R; s.vy = 0; s.ev.push(\'land\');', 's.on = b; s.y = b.y - GP.R; s.ev.push(\'land\');'],
  ['a landing is not told', 's.vy = 0; s.ev.push(\'land\');', 's.vy = 0;'],
  ['the ball is not on the bar it landed on', 's.on = b; s.y = b.y - GP.R; s.vy = 0; s.ev.push(\'land\');', 's.y = b.y - GP.R; s.vy = 0; s.ev.push(\'land\');'],
  ['the bar was not where it was a tick ago', 'oldTop = b.y + rise;', 'oldTop = b.y;'],
  ['the bar was further away a tick ago', 'oldTop = b.y + rise;', 'oldTop = b.y + 2 * rise;'],
  ['the ball is not where it was', 'prev = s.y + GP.R;', 'prev = s.y;'],
  ['the ball was lower a tick ago', 'prev = s.y + GP.R;', 'prev = s.y + GP.R + 3;'],
  /* the opening */
  ['a ball is not held in the opening', 'if (b !== s.on && s.y + GP.R > b.y && s.y - GP.R < b.y + GP.T) { f = fitOf(b); s.x = clamp(s.x, b.gx - f, b.gx + f); }', ''],
  ['a ball is held from the wrong side', 'f = fitOf(b); s.x = clamp(s.x, b.gx - f, b.gx + f);', 'f = fitOf(b); s.x = clamp(s.x, b.gx - f, 80);'],
  ['a ball is held from the other wrong side', 'f = fitOf(b); s.x = clamp(s.x, b.gx - f, b.gx + f);', 'f = fitOf(b); s.x = clamp(s.x, 0, b.gx + f);'],
  ['a ball is held too wide', 'f = fitOf(b); s.x = clamp(s.x, b.gx - f, b.gx + f);', 'f = fitOf(b) + 3; s.x = clamp(s.x, b.gx - f, b.gx + f);'],
  ['a ball is held too narrow', 'f = fitOf(b); s.x = clamp(s.x, b.gx - f, b.gx + f);', 'f = fitOf(b) - 3; s.x = clamp(s.x, b.gx - f, b.gx + f);'],
  ['a ball is held above the bar too', 's.y + GP.R > b.y && s.y - GP.R < b.y + GP.T) {', 's.y + GP.R > b.y - 10 && s.y - GP.R < b.y + GP.T) {'],
  ['a ball is held below the bar too', 's.y + GP.R > b.y && s.y - GP.R < b.y + GP.T) {', 's.y + GP.R > b.y && s.y - GP.R < b.y + GP.T + 10) {'],
  ['a ball is held only when it is all inside the bar', 's.y + GP.R > b.y && s.y - GP.R < b.y + GP.T) {', 's.y - GP.R > b.y && s.y + GP.R < b.y + GP.T) {'],
  /* the points */
  ['a bar counts too early', 'if (!b.done && b.y + GP.T <= s.y - GP.R) {', 'if (!b.done && b.y + GP.T <= s.y) {'],
  ['a bar counts too late', 'if (!b.done && b.y + GP.T <= s.y - GP.R) {', 'if (!b.done && b.y + GP.T + 6 <= s.y - GP.R) {'],
  ['a bar counts when the ball is above it', 'if (!b.done && b.y + GP.T <= s.y - GP.R) {', 'if (!b.done && b.y <= s.y - GP.R) {'],
  ['a bar counts again and again', 'if (!b.done && b.y + GP.T <= s.y - GP.R) {\n        b.done = true;', 'if (b.y + GP.T <= s.y - GP.R) {\n        b.done = false;'],
  ['a bar is not marked', 'b.done = true; s.passed++;', 's.passed++;'],
  ['a bar is not counted', 's.passed++; s.score = s.passed;', 's.score = s.passed;'],
  ['a bar is worth two', 's.passed++; s.score = s.passed;', 's.passed++; s.score = 2 * s.passed;'],
  ['the score is not the bars passed', 's.passed++; s.score = s.passed;', 's.passed++;'],
  ['a bar is not told', 's.score = s.passed; s.ev.push(\'pass\');', 's.score = s.passed;'],
  ['a life every 40 bars in the rules', 's.passed % GP.EVERY === 0', 's.passed % 40 === 0'],
  ['a life for the first bar', 's.passed % GP.EVERY === 0', 's.passed % GP.EVERY === 1'],
  ['no life at all', 's.passed % GP.EVERY === 0 &&', 's.passed < 0 &&'],
  ['a life every bar after the 50th', 's.passed % GP.EVERY === 0 &&', 's.passed >= GP.EVERY &&'],
  ['lives have no top', ' && s.lives < GP.MAXL)', ')'],
  ['lives stop sooner', ' && s.lives < GP.MAXL)', ' && s.lives < GP.MAXL - 1)'],
  ['a life is not added', 's.lives++; s.ev.push(\'life\');', 's.ev.push(\'life\');'],
  ['a life is worth two', 's.lives++; s.ev.push(\'life\');', 's.lives += 2; s.ev.push(\'life\');'],
  ['a life is not told', 's.lives++; s.ev.push(\'life\');', 's.lives++;'],
  ['the score function is wrong', 'GP.score = function (s) { return s.score; };', 'GP.score = function (s) { return s.lives; };'],
  ['the result is always over', 'GP.result = function (s) { return s.over ? \'over\' : \'\'; };', 'GP.result = function (s) { return \'over\'; };'],
  ['the result is never over', 'GP.result = function (s) { return s.over ? \'over\' : \'\'; };', 'GP.result = function (s) { return \'\'; };'],
  /* bars that leave */
  ['old bars are kept', 'while (s.bars.length && s.bars[0].y + GP.T < -GP.SP && s.bars[0] !== s.on) s.bars.shift();', ''],
  ['bars are dropped too early', 'while (s.bars.length && s.bars[0].y + GP.T < -GP.SP && s.bars[0] !== s.on) s.bars.shift();', 'while (s.bars.length && s.bars[0].y + GP.T < 0 && s.bars[0] !== s.on) s.bars.shift();'],
  ['bars are dropped too late', 'while (s.bars.length && s.bars[0].y + GP.T < -GP.SP && s.bars[0] !== s.on) s.bars.shift();', 'while (s.bars.length && s.bars[0].y + GP.T < -3 * GP.SP && s.bars[0] !== s.on) s.bars.shift();'],
  ['the bar the ball is on is dropped', ' && s.bars[0] !== s.on) s.bars.shift();', ') s.bars.shift();'],
  /* the crush */
  ['no crush', 'if (s.on && s.y - GP.R <= 0) crush(s);', ''],
  ['a crush at the middle of the ball', 'if (s.on && s.y - GP.R <= 0) crush(s);', 'if (s.on && s.y <= 0) crush(s);'],
  ['a crush too early', 'if (s.on && s.y - GP.R <= 0) crush(s);', 'if (s.on && s.y - GP.R <= 6) crush(s);'],
  ['a crush that needs more', 'if (s.on && s.y - GP.R <= 0) crush(s);', 'if (s.on && s.y + GP.R <= 0) crush(s);'],
  ['a crush even when the ball is free', 'if (s.on && s.y - GP.R <= 0) crush(s);', 'if (s.y - GP.R <= 0) crush(s);'],
  ['a life is not lost', 's.lives--; s.crushes++;', 's.crushes++;'],
  ['two lives are lost', 's.lives--; s.crushes++;', 's.lives -= 2; s.crushes++;'],
  ['crushes are not counted', 's.lives--; s.crushes++;', 's.lives--;'],
  ['the crush is not told', 's.ev.push(\'crush\');\n    if (s.lives', '\n    if (s.lives'],
  ['the end comes one life too late', 'if (s.lives <= 0) { s.over = true;', 'if (s.lives < 0) { s.over = true;'],
  ['the end comes one life too soon', 'if (s.lives <= 0) { s.over = true;', 'if (s.lives <= 1) { s.over = true;'],
  ['the end is not kept', 'if (s.lives <= 0) { s.over = true; s.ev.push(\'over\'); return; }', 'if (s.lives <= 0) { s.ev.push(\'over\'); return; }'],
  ['the end is not told', 'if (s.lives <= 0) { s.over = true; s.ev.push(\'over\'); return; }', 'if (s.lives <= 0) { s.over = true; return; }'],
  ['the end does not stop the crush', 'if (s.lives <= 0) { s.over = true; s.ev.push(\'over\'); return; }', 'if (s.lives <= 0) { s.over = true; s.ev.push(\'over\'); }'],
  ['the ball goes back over the wrong gap', 'if (nb) s.x = nb.gx;', 'if (nb) s.x = b.gx;'],
  ['the ball goes back to where it was', 'if (nb) s.x = nb.gx;', ''],
  ['the ball goes back over the middle', 'if (nb) s.x = nb.gx;', 'if (nb) s.x = GP.W / 2;'],
  ['the ball goes back over the second bar below', 'if (s.bars[i].y > b.y) { nb = s.bars[i]; break; }', 'if (s.bars[i].y > b.y + GP.SP + 1) { nb = s.bars[i]; break; }'],
  ['the ball goes back over the bar above', 'if (s.bars[i].y > b.y) { nb = s.bars[i]; break; }', 'if (s.bars[i].y < b.y) { nb = s.bars[i]; }'],
  ['the ball goes back too low', 's.y = b.y + GP.T + GP.R + 1;', 's.y = b.y + GP.T + GP.R + 12;'],
  ['the ball goes back into the bar', 's.y = b.y + GP.T + GP.R + 1;', 's.y = b.y + GP.R;'],
  ['the ball goes back to the top', 's.y = b.y + GP.T + GP.R + 1;', 's.y = GP.START;'],
  ['the ball goes back and stays on the bar', 's.y = b.y + GP.T + GP.R + 1; s.on = null;', 's.y = b.y + GP.T + GP.R + 1;'],
  /* the steps */
  ['the step is not 1/60', 'var STEP = 1 / 60;', 'var STEP = 1 / 50;'],
  ['steps go on after the end', 'if (s.over || typeof dt', 'if (typeof dt'],
  ['a step that is not a number counts', "|| typeof dt !== 'number' || !(dt > 0)) return;", '|| !(dt > 0)) return;'],
  ['a negative step counts', "|| typeof dt !== 'number' || !(dt > 0)) return;", "|| typeof dt !== 'number') return;"],
  ['a long step counts in full', 'if (dt > 1) dt = 1;', ''],
  ['a long step is cut short', 'if (dt > 1) dt = 1;', 'if (dt > 0.2) dt = 0.2;'],
  ['the end does not stop the steps', 'while (s.acc >= STEP - 1e-9 && !s.over) {', 'while (s.acc >= STEP - 1e-9) {'],
  ['the remainder is lost', 's.acc += dt;', 's.acc = dt;'],
  ['a step is a tick too early', 'while (s.acc >= STEP - 1e-9', 'while (s.acc >= STEP / 2'],
  ['no tolerance in the tick', 'while (s.acc >= STEP - 1e-9', 'while (s.acc >= STEP + 1e-9']
];

const n = S.run(battery, BREAKS, 200);
S.purity();
S.end();
