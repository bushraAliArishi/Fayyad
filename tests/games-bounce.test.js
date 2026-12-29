/* node tests/games-bounce.test.js: the rules of «الكرة القافزة» (the ball that jumps from platform to platform) in assets/www/games-bounce-core.js.
   1) the real file: the numbers, the start, the rows of platforms (spacing, places, kinds, the same random numbers for every row), the flight of the ball (against the formula), landing (from above only, at the edge, through the wrap, at any speed),
      the four kinds of platform, steering by direction and by place, the wrap at the edges, the camera, the score, the end, steps of any size, and games played by a bot at every level
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-bounce-core.js', 'bounce');

const NUM = { W: 96, H: 144, R: 3, G: 300, VB: 150, VS: 250, VX: 90, AIM: 10, PW: 18, PH: 2, FLOOR: 12, LINE: 0.55, AHEAD: 40, BACK: 30, PTS: 4, MOVEV: 26 };
const LEVELS = [
  { gap: [11, 19], ramp: 2, move: 0.12, crumble: 0.1, spring: 0.08 },
  { gap: [13, 23], ramp: 3, move: 0.2, crumble: 0.16, spring: 0.07 },
  { gap: [15, 27], ramp: 3, move: 0.28, crumble: 0.24, spring: 0.06 }
];

let runs = 0;
function battery(L, deep) {
  /* the first run is the real file and collects every failure; a run on a breakage stops at the first failed check (that is all it has to show) */
  const mutant = runs++ > 0, c = S.counter(), ok0 = c.ok, near = c.near, G = L.G, BN = G.bounce, T = 1 / 60;
  const ok = (cond, msg) => { ok0(cond, msg); if (mutant && !cond) throw new Error(msg); };
  c.ok = ok;
  const fresh = (lv, seed) => BN.create(seed === undefined ? 5 : seed, lv === undefined ? 1 : lv);
  const run = (s, secs, inp) => { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) BN.step(s, T, inp); };
  const ticks = s => Math.round(s.t * 60);
  const has = (s, name) => s.ev.indexOf(name) >= 0;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /* an empty sky: only the platforms the test puts there (no row is made, the camera stays where it is) */
  const bare = (lv, seed) => { const s = fresh(lv, seed); s.plats.length = 0; s.top = 1e9; return s; };
  const plat = (s, k, x, y, o) => { const p = Object.assign({ x: x, y: y, w: BN.PW, k: k, vx: 0, broken: false, vy: 0 }, o || {}); s.plats.push(p); return p; };
  const ball = (s, x, y, vy) => { s.x = x; s.y = y; s.vy = vy; s.vx = 0; return s; };
  const state = s => JSON.stringify({ x: s.x, y: s.y, vy: s.vy, cam: s.cam, max: s.max, score: s.score, over: s.over, hit: s.hit, t: s.t, acc: s.acc, plats: s.plats });
  const JUMP = NUM.VB * NUM.VB / (2 * NUM.G), SPRING = NUM.VS * NUM.VS / (2 * NUM.G);
  /* a bot: aims at the highest platform it can still come down on (a moving one by where it will be) */
  const bot = s => {
    const feet = s.y - BN.R, apex = s.vy > 0 ? feet + s.vy * s.vy / (2 * BN.G) : feet;
    let best = null;
    for (const p of s.plats) {
      if (p.broken || p.k === 'crumble') continue;
      if (s.vy > 0 && p.y > apex - 2) continue;
      if (s.vy <= 0 && p.y > feet + 0.5) continue;
      if (!best || p.y > best.y) best = p;
    }
    if (!best) { for (const p of s.plats) { if (p.broken || p.k === 'crumble' || p.y <= feet) continue; if (!best || p.y < best.y) best = p; } }
    if (!best) return { dir: 0, aim: null };
    const dh = Math.max(0, apex - best.y), t = (s.vy > 0 ? s.vy / BN.G : 0) + Math.sqrt(2 * dh / BN.G);
    let px = best.x + (best.k === 'move' ? best.vx * t : 0);
    if (px < BN.PW / 2) px = BN.PW - px;
    if (px > BN.W - BN.PW / 2) px = 2 * (BN.W - BN.PW / 2) - px;
    const dx = BN.wrapd(px - s.x);
    return Math.abs(dx) < 1.5 ? { dir: 0, aim: null } : { dir: dx > 0 ? 1 : -1, aim: null };
  };

  /* ---------- the numbers ---------- */
  ok(Object.keys(NUM).every(k => BN[k] === NUM[k]), 'the numbers of the game are ' + JSON.stringify(NUM));
  ok(Object.keys(BN).sort().join() === Object.keys(NUM).concat(['LEVELS', 'create', 'result', 'score', 'step', 'wrapd']).sort().join(), 'the file offers exactly the numbers, the levels and create, step, result, score, wrapd');
  ok(JSON.stringify(BN.LEVELS) === JSON.stringify(LEVELS), 'three levels: gaps, how much the gap grows, and the chances of moving, crumbling and spring platforms');
  ok(near(JUMP, 37.5) && near(SPRING, 104.1666667, 1e-3), 'a jump goes 37.5 high and a spring throws 104 high');
  BN.LEVELS.forEach((lv, i) => {
    ok(lv.gap[0] >= 2 * BN.R + 2 && lv.gap[0] < lv.gap[1], 'level ' + i + ': rows are far enough apart for the ball to go between them, and the nearest is nearer than the farthest');
    ok(lv.gap[1] + lv.ramp <= 0.82 * JUMP, 'level ' + i + ': even the farthest row (' + (lv.gap[1] + lv.ramp) + ') is within 82 % of a jump');
    ok(lv.spring + lv.move <= 1 && lv.spring > 0 && lv.move > 0 && lv.crumble > 0 && lv.crumble < 1, 'level ' + i + ': the chances of the kinds make sense');
  });
  ok(LEVELS[0].gap[1] < LEVELS[1].gap[1] && LEVELS[1].gap[1] < LEVELS[2].gap[1] && LEVELS[0].move < LEVELS[1].move && LEVELS[1].move < LEVELS[2].move &&
    LEVELS[0].crumble < LEVELS[1].crumble && LEVELS[1].crumble < LEVELS[2].crumble, 'each level is harder than the one before: wider gaps, more moving and more crumbling platforms');

  /* ---------- the start ---------- */
  {
    const s = fresh(1, 5);
    ok(s.level === 1 && s.seed === 5 && s.acc === 0 && s.t === 0 && s.cam === 0 && s.score === 0 && !s.over && s.ev.length === 0 && s.hit === null && s.vx === 0, 'a game starts with the camera at the bottom, no score, nothing happened');
    ok(s.x === 48 && s.y === 15 && s.vy === 150 && s.max === 15, 'the ball starts in the middle, on the floor, already going up');
    ok(s.plats[0].k === 'floor' && s.plats[0].w === 96 && s.plats[0].y === 12 && s.plats[0].x === 48, 'the first platform is the floor, as wide as the field');
    ok(BN.create(5, 0).level === 0 && BN.create(5, 2).level === 2 && BN.create(5, 1).level === 1 && BN.create(5, 7).level === 1 && BN.create(5, -1).level === 1 && BN.create(5).level === 1 && BN.create(5, '2').level === 1, 'level 0 and 2 are kept, anything else is the middle level');
    ok(s.top >= 144 + 40 && s.top < 144 + 40 + 24, 'rows are made up to above the top of the view (and not much further): the highest is at ' + s.top.toFixed(1));
    ok(s.plats.every(p => p.y <= s.top + 4 + 1e-9), 'none is above the highest row');
    ok(s.plats.filter(p => p.k !== 'floor' && p.k !== 'crumble').length >= 8, 'a screenful of platforms at the start');
    ok(same(fresh(1, 5).plats, fresh(1, 5).plats) && !same(fresh(1, 5).plats, fresh(1, 6).plats) && !same(fresh(1, 5).plats, fresh(0, 5).plats), 'a seed makes the same platforms every time, another seed or level makes other ones');
    ok(BN.result(s) === '' && BN.score(s) === 0, 'no result yet');
  }

  /* ---------- the rows: spacing, places, kinds (a long climb is made at once by moving the camera far up) ---------- */
  const made = (lv, seed, cam) => {
    const s = fresh(lv, seed);
    s.plats.length = 0; s.top = BN.FLOOR; s.cam = cam; s.x = 48; s.y = cam + 10; s.vy = 100; s.max = s.y;
    BN.step(s, T);
    return s;
  };
  for (let lv = 0; lv < 3; lv++) {
    const LV = LEVELS[lv], seeds = deep ? [1, 2, 3, 4, 5, 6] : [1, 2, 3];
    let rows = 0, mv = 0, sp = 0, cr = 0, bad = 0, gapMin = 1e9, gapMax = 0, outside = 0, crOff = 0, order = 0, over = 0, xMin = 1e9, xMax = 0, left = 0, right = 0, crSame = 0, crX = 0;
    seeds.forEach(seed => {
      const s = made(lv, seed, 6000);
      const mains = s.plats.filter(p => p.k !== 'crumble'), crum = s.plats.filter(p => p.k === 'crumble');
      let prev = BN.FLOOR;
      mains.forEach(p => {
        const gap = p.y - prev, max = LV.gap[1] + LV.ramp * Math.min(1, prev / 1500);
        gapMin = Math.min(gapMin, gap); gapMax = Math.max(gapMax, gap);
        if (gap < LV.gap[0] - 1e-9 || gap > max + 1e-9) bad++;
        if (gap > 0.82 * JUMP) over++;
        if (p.x < BN.PW / 2 - 1e-9 || p.x > BN.W - BN.PW / 2 + 1e-9) outside++;
        if (p.y <= prev) order++;
        xMin = Math.min(xMin, p.x); xMax = Math.max(xMax, p.x);
        prev = p.y; rows++;
        if (p.k === 'move') { mv++; if (p.vx === BN.MOVEV) right++; else if (p.vx === -BN.MOVEV) left++; else bad++; }
        else if (p.vx !== 0) bad++;
        if (p.k === 'spring') sp++;
      });
      crum.forEach(p => {
        cr++;
        if (p.x < BN.PW / 2 - 1e-9 || p.x > BN.W - BN.PW / 2 + 1e-9) outside++;
        const m = mains.filter(q => Math.abs(q.y - p.y) <= 4 + 1e-9);
        if (m.length !== 1) crOff++; else if (Math.abs(m[0].x - p.x) < 1e-9) crSame++;
        if (p.broken || p.vx !== 0 || p.w !== BN.PW) bad++;
        crX += p.x;
      });
      ok(s.plats.every(p => p.w === BN.PW && Number.isFinite(p.x) && Number.isFinite(p.y)), 'every platform is 18 wide with real numbers');
    });
    ok(rows > 250 * seeds.length && bad === 0, 'level ' + lv + ': ' + rows + ' rows, every gap between its minimum and its maximum at that height, every speed right (' + bad + ' wrong)');
    ok(gapMin < LV.gap[0] + 1.5 && gapMax > LV.gap[1] && gapMax <= LV.gap[1] + LV.ramp + 1e-9, 'level ' + lv + ': the gaps use the whole range (' + gapMin.toFixed(1) + ' to ' + gapMax.toFixed(1) + ')');
    ok(over === 0, 'level ' + lv + ': no gap is beyond 82 % of a jump');
    ok(outside === 0 && order === 0, 'level ' + lv + ': every platform is fully inside the field, rows go up');
    ok(xMin < BN.PW / 2 + 3 && xMax > BN.W - BN.PW / 2 - 3, 'level ' + lv + ': platforms use the whole width (' + xMin.toFixed(1) + ' to ' + xMax.toFixed(1) + ')');
    ok(Math.abs(mv / rows - LV.move) < 0.05 && Math.abs(sp / rows - LV.spring) < 0.05, 'level ' + lv + ': moving ' + (mv / rows).toFixed(3) + ' and springs ' + (sp / rows).toFixed(3) + ' of the rows (about ' + LV.move + ' and ' + LV.spring + ')');
    ok(left > 0 && right > 0, 'level ' + lv + ': moving platforms start both ways (' + left + ' left, ' + right + ' right)');
    ok(Math.abs(cr / rows - LV.crumble) < 0.05 && crOff === 0 && crSame === 0, 'level ' + lv + ': crumbling extras ' + (cr / rows).toFixed(3) + ' of the rows (about ' + LV.crumble + '), each next to one row and not on the same place');
    ok(Math.abs(crX / cr - 48) < 6, 'level ' + lv + ': crumbling extras are all over the width');
  }
  {
    /* every row uses the same random numbers, so the rows of a seed are the same whatever the camera did before */
    const a = made(1, 9, 1500), b = made(1, 9, 800);
    const ma = a.plats.filter(p => p.k !== 'crumble'), mb = b.plats.filter(p => p.k !== 'crumble');
    ok(mb.length < ma.length && mb.every((p, i) => same(p, ma[i])), 'the rows of a seed are the same however far the camera went (the first rows match one for one)');
    const x = fresh(1, 9); let r = 0; x.rnd = () => { r++; return 0.5; };
    x.plats.length = 0; x.top = BN.FLOOR; x.cam = 400; x.y = 410; x.vy = 100; x.max = 410; BN.step(x, T);
    const nr = x.plats.filter(p => p.k !== 'crumble').length;
    ok(nr > 20 && r === nr * 7, 'every row takes exactly seven random numbers (' + r + ' for ' + nr + ' rows)');
  }

  /* ---------- the flight of the ball ---------- */
  {
    const s = bare(); plat(s, 'solid', 40, 30); ball(s, 40, 33, BN.VB);
    let apex = 0; const tl = [];
    for (let i = 0; i < 200; i++) {
      BN.step(s, T);
      apex = Math.max(apex, s.y);
      if (s.ev.length) { tl.push(i); s.ev.length = 0; }
    }
    ok(near(apex - 33, 36.25, 1e-6) && Math.abs(apex - 33 - JUMP) < 1.6, 'a bounce rises to the height of the formula, a little less because time goes in ticks: ' + (apex - 33).toFixed(3) + ' of ' + JUMP);
    ok(tl.join() === '59,119,179', 'it comes back to the platform every sixtieth tick, a second (' + tl.join() + ')');
    ok(near(s.x, 40), 'with no steering the ball stays where it is sideways');
  }
  {
    const s = bare(); plat(s, 'solid', 40, 30); ball(s, 40, 37, -40);
    BN.step(s, T);
    ok(near(s.vy, -45, 1e-9) && near(s.y, 37 + s.vy * T, 1e-9), 'one tick: the speed changes by g times a tick, then the ball moves by the new speed');
    ok(s.ev.length === 0 && s.hit === null, 'nothing happens while the ball is above the platform');
  }

  /* ---------- landing ---------- */
  {
    const s = bare(); plat(s, 'solid', 40, 30); ball(s, 40, 36, -60);
    let n = 0; while (!s.ev.length && n++ < 100) BN.step(s, T);
    ok(s.ev.length === 1 && s.ev[0] === 'bounce', 'coming down on a platform is a bounce');
    ok(s.vy === BN.VB && s.y === 33, 'the ball is put on the platform (feet on its top) and goes up at the bounce speed');
    ok(s.hit && s.hit.k === 'solid' && s.hit.y === 30 && near(s.hit.x, 40), 'the place and kind of the landing are remembered');
    ok(n >= 3 && n <= 6, 'and it lands when its feet reach the top (after ' + n + ' ticks), not before');
  }
  {
    const s = bare(); plat(s, 'solid', 40, 30); ball(s, 40, 20, 100);
    run(s, 0.25);
    ok(s.y > 30 + BN.R && s.ev.length === 0 && s.vy > 0, 'going up through a platform from below does nothing (it is one-way)');
    run(s, 2);
    ok(has(s, 'bounce'), 'and it lands on it coming back down');
  }
  {
    const under = (y, vy) => { const s = bare(); plat(s, 'solid', 40, 60); ball(s, 40, y, vy); run(s, 0.2); return has(s, 'bounce') || s.hit !== null; };
    ok(!under(40, -10), 'a ball falling under a platform does not jump up to it');
    ok(!under(61, -10), 'nor one whose feet are already under its top (it is going through from below)');
    ok(under(64, -10), 'but one that is still above it lands');
    const hair = d => { const s = bare(); plat(s, 'solid', 40, 30); ball(s, 40, 33 + d, -10); BN.step(s, T); return has(s, 'bounce'); };
    ok(hair(0) && hair(-5e-7) && !hair(-1e-4), 'a hair under the top (rounding) still lands, a real step under does not');
  }
  {
    const edge = dx => { const s = bare(); plat(s, 'solid', 40, 30); ball(s, 40 + dx, 33.2, -30); run(s, 0.3); return has(s, 'bounce'); };
    const lim = BN.PW / 2 + BN.R * 0.6;
    ok(edge(lim - 0.1) && edge(-(lim - 0.1)), 'a ball just inside the edge of the platform (a little over the edge counts) lands, on either side');
    ok(!edge(lim + 0.1) && !edge(-(lim + 0.1)), 'a ball just outside does not');
    ok(edge(0) && edge(5) && !edge(30) && !edge(-30), 'in the middle it lands, far away it does not');
  }
  {
    const wrapLand = (bx, px) => { const s = bare(); plat(s, 'solid', px, 30); ball(s, bx, 33.2, -30); run(s, 0.3); return has(s, 'bounce'); };
    ok(wrapLand(95.5, 9) && wrapLand(0.5, 87) && !wrapLand(90, 9) && !wrapLand(5, 87), 'a platform at the edge is landed on from the other side of the wrap (and not when the ball is farther away)');
    const s = bare(); plat(s, 'floor', 48, 30, { w: 96 }); ball(s, 2, 33.2, -30); run(s, 0.3);
    ok(has(s, 'bounce'), 'the floor reaches the whole width (it is as wide as the field)');
  }
  {
    const s = bare(); plat(s, 'solid', 40, 30); ball(s, 40, 36.5, -400);
    BN.step(s, T);
    ok(s.ev.length === 1 && s.y === 33 && s.vy === BN.VB, 'a ball falling fast moves several units in one tick and still lands on what it went through');
    const t = bare(); plat(t, 'solid', 40, 30); ball(t, 40, 33.1, -480);
    BN.step(t, T);
    ok(t.ev.length === 1 && t.y === 33 && t.vy === BN.VB, 'it lands even when one tick takes it right under the platform (no gaps to fall through at any speed)');
    const u = bare(); plat(u, 'solid', 40, 30); plat(u, 'solid', 40, 28.5); ball(u, 40, 35, -480);
    BN.step(u, T);
    ok(u.hit && u.hit.y === 30 && u.ev.length === 1, 'when one tick goes through two platforms it lands on the higher one');
    const v = bare(); plat(v, 'solid', 40, 28.5); plat(v, 'solid', 40, 30); ball(v, 40, 35, -480);
    BN.step(v, T);
    ok(v.hit && v.hit.y === 30 && v.ev.length === 1, 'whichever of the two is first in the list');
  }
  {
    const s = bare(); plat(s, 'solid', 40, 30, { broken: true }); ball(s, 40, 36, -60);
    run(s, 0.3);
    ok(!has(s, 'bounce') && s.hit === null && s.y < 30, 'a broken platform is not landed on');
  }

  /* ---------- the kinds ---------- */
  {
    const s = bare(); plat(s, 'spring', 40, 30); ball(s, 40, 36, -60);
    let n = 0; while (!s.ev.length && n++ < 100) BN.step(s, T);
    ok(s.ev.length === 1 && s.ev[0] === 'spring' && s.vy === BN.VS && s.hit.k === 'spring' && s.y === 33, 'a spring throws the ball up at the spring speed, and it is told apart from a bounce');
    s.ev.length = 0; let apex = 0; for (let i = 0; i < 60; i++) { BN.step(s, T); apex = Math.max(apex, s.y); }
    ok(Math.abs(apex - 33 - SPRING) < 2.6 && apex - 33 > 100, 'it rises to the height of the formula for a spring (' + (apex - 33).toFixed(1) + ' of ' + SPRING.toFixed(1) + ')');
  }
  {
    const s = bare(); const p = plat(s, 'crumble', 40, 30); ball(s, 40, 36, -60);
    let n = 0; while (!s.ev.length && n++ < 100) BN.step(s, T);
    ok(s.ev.length === 2 && s.ev[0] === 'bounce' && s.ev[1] === 'crumble', 'a crumbling platform is a bounce and then a crumble');
    ok(s.vy === BN.VB && s.y === 33 && p.broken === true && p.vy === 0, 'the ball still bounces on it, once; the platform is broken');
    const y0 = p.y; run(s, 0.3);
    ok(near(p.vy, -90, 1e-9) && near(p.y, y0 - 14.25, 1e-9), 'a broken platform falls with the same gravity (' + (y0 - p.y).toFixed(2) + ' in 0.3 s)');
    s.cam = 100; BN.step(s, T);
    ok(s.plats.indexOf(p) < 0, 'it is taken away when it is far below the camera');
    const t = bare(); plat(t, 'crumble', 40, 30); ball(t, 40, 36, -60); run(t, 0.1);
    t.ev.length = 0; t.hit = null; ball(t, 40, 36, -60); run(t, 0.3);
    ok(!has(t, 'bounce') && t.hit === null, 'the ball falls through where the crumbling platform was');
  }
  {
    const s = bare(); const p = plat(s, 'move', 20, 60, { vx: BN.MOVEV }); ball(s, 48, 100, 0);
    BN.step(s, T);
    ok(near(p.x, 20 + BN.MOVEV * T, 1e-9) && p.vx === BN.MOVEV, 'a moving platform goes sideways by its speed every tick');
    const q = bare(); const r = plat(q, 'move', 86, 60, { vx: BN.MOVEV }); ball(q, 48, 100, 0);
    let top = 0, flips = 0, lastv = r.vx; for (let i = 0; i < 30; i++) { BN.step(q, T); top = Math.max(top, r.x); if (r.vx !== lastv) { flips++; lastv = r.vx; } }
    ok(top <= BN.W - BN.PW / 2 + 1e-9 && r.vx === -BN.MOVEV && flips === 1 && r.x < 87 - 3, 'it turns round at the right wall (it stays inside the field) and goes back');
    const q2 = bare(); const r2 = plat(q2, 'move', 10, 60, { vx: -BN.MOVEV }); ball(q2, 48, 100, 0);
    let low = 1e9; for (let i = 0; i < 30; i++) { BN.step(q2, T); low = Math.min(low, r2.x); }
    ok(low >= BN.PW / 2 - 1e-9 && r2.vx === BN.MOVEV && r2.x > 9 + 3, 'and at the left wall');
    const m = bare(); plat(m, 'move', 40, 30, { vx: BN.MOVEV }); ball(m, 54, 40, -10);
    run(m, 0.4);
    ok(m.hit && m.hit.k === 'move' && has(m, 'bounce'), 'the ball lands on a moving platform where it is now (it has gone 5 units toward the ball)');
    const f = bare(); plat(f, 'move', 40, 30, { vx: 0 }); ball(f, 54, 40, -10); run(f, 0.4);
    ok(!has(f, 'bounce'), 'and not where it started');
    const sol = bare(); const sp = plat(sol, 'solid', 20, 60, { vx: BN.MOVEV }); ball(sol, 48, 100, 0); run(sol, 0.2);
    ok(sp.x === 20, 'a solid platform does not move, whatever its speed field says');
  }

  /* ---------- steering ---------- */
  {
    const go = (inp, secs) => { const s = bare(); ball(s, 40, 20, 0); const x0 = s.x; run(s, secs === undefined ? 0.1 : secs, inp); return { s, dx: s.x - x0 }; };
    const r = go({ dir: 1 }), l = go({ dir: -1 }), n = go({ dir: 0 }), u = go(undefined), nn = go(null);
    ok(near(r.dx, BN.VX * 0.1, 1e-6) && r.s.vx === BN.VX, 'direction right: 90 units a second');
    ok(near(l.dx, -BN.VX * 0.1, 1e-6) && l.s.vx === -BN.VX, 'direction left: 90 units a second the other way');
    ok(n.dx === 0 && u.dx === 0 && nn.dx === 0 && n.s.vx === 0 && u.s.vx === 0, 'no direction and no place: it stays; steering may be left out or null');
    ok(near(go({ dir: 5 }).dx, BN.VX * 0.1, 1e-6) && near(go({ dir: -0.2 }).dx, -BN.VX * 0.1, 1e-6), 'any positive number is right and any negative one is left (no half speed)');
    const a = go({ aim: 60 }), d = go({ aim: 10 }), b = go({ aim: 41 }), cc = go({ aim: 40 });
    ok(a.s.vx === BN.VX && a.dx > 8.9 && d.s.vx === -BN.VX && d.dx < -8.9, 'a place far away: full speed toward it');
    ok(go({ aim: 42 }, T).s.vx === 20 && go({ aim: 38 }, T).s.vx === -20, 'a place two units away is a speed of twenty (the gain is ten for every unit)');
    ok(b.s.vx > 0 && b.s.vx < BN.VX && b.dx > 0.3 && b.dx < 1, 'a place near: slower, in proportion to how far (it has gone ' + b.dx.toFixed(2) + ' of one unit)');
    ok(cc.dx === 0 && cc.s.vx === 0, 'a place right here: it stays');
    ok(go({ aim: NaN }).dx === 0 && go({ aim: 'x' }).dx === 0 && go({ aim: null }).dx === 0 && go({ aim: undefined }).dx === 0 && go({ aim: NaN }).s.x === 40, 'a place that is not a number is ignored');
    ok(go({ dir: -1, aim: 90 }).dx < 0 && go({ dir: 1, aim: 0 }).dx > 0, 'a direction wins over a place');
    ok(go({ dir: 0, aim: 90 }).dx > 0, 'no direction leaves the place');
    const edge = (x, dir) => { const s = bare(); ball(s, x, 20, 0); BN.step(s, T, { dir }); return s.x; };
    ok(near(edge(95, 1), 0.5, 1e-9) && near(edge(94.6, 1), 0.1, 1e-9), 'leaving at the right edge, the ball comes in at the left');
    ok(near(edge(0.5, -1), 95, 1e-9) && near(edge(0.2, -1), 94.7, 1e-9), 'and the other way round');
    ok(near(edge(93.6, 1), 95.1, 1e-9) && near(edge(1.7, -1), 0.2, 1e-9), 'inside the field nothing is wrapped (up to the very edge)');
    ok(BN.wrapd(10) === 10 && BN.wrapd(50) === -46 && BN.wrapd(-50) === 46 && near(BN.wrapd(48), 48) && near(BN.wrapd(144), 48) && near(BN.wrapd(-91), 5) && near(BN.wrapd(100), 4), 'the short way round a row of 96');
  }

  /* ---------- the camera and the score ---------- */
  {
    const s = bare(); ball(s, 40, 60, 0);
    BN.step(s, T);
    ok(s.cam === 0, 'a ball low in the view does not move the camera');
    ball(s, 40, 120, 0); BN.step(s, T);
    ok(near(s.cam, s.y - 79.2, 1e-9) && s.cam > 40, 'a ball above the line pulls the camera up so that it is on the line (' + s.cam.toFixed(1) + ')');
    const cam = s.cam; ball(s, 40, 100, 0); BN.step(s, T);
    ok(s.cam === cam, 'the camera never goes down');
  }
  {
    const s = bare(); ball(s, 40, 80, 0); BN.step(s, T);
    ok(s.score === Math.floor((s.max - 15) / 4) && s.score === 16 && s.max > 79.9, 'the score is the height gained over the start, one point for four units (' + s.score + ')');
    ball(s, 40, 83.2, 0); s.max = 83.2; BN.step(s, T);
    const sc = s.score; ball(s, 40, 50, 0); BN.step(s, T);
    ok(s.score === sc && s.max === 83.2, 'falling does not take points away');
    const t = bare(); ball(t, 40, 15.9, 0); BN.step(t, T);
    ok(t.score === 0 && BN.score(t) === 0, 'under four units of height is no point');
    const u = bare(); ball(u, 40, 19.5, 0); u.max = 19.5; BN.step(u, T);
    ok(u.score === 1 && BN.score(u) === 1, 'four units over the start is one point');
    const w = bare(); ball(w, 40, 100, 3000); BN.step(w, T);
    ok(w.max > 149 && w.y > 149 && BN.result(w) === '', 'the highest point is kept');
  }

  /* ---------- the end ---------- */
  {
    const s = bare(); s.cam = 100; ball(s, 40, 100 - BN.R + 0.2, 0);
    BN.step(s, T);
    ok(!s.over && s.ev.length === 0, 'a ball that is still partly in the view is not out');
    ball(s, 40, 100 - BN.R - 0.2, 0); BN.step(s, T);
    ok(s.over && s.ev.length === 1 && s.ev[0] === 'over' && BN.result(s) === 'over', 'a ball that has fallen out of the bottom of the view ends the game (told once)');
    const st = state(s); BN.step(s, 1); BN.step(s, T, { dir: 1 });
    ok(state(s) === st && s.ev.length === 1, 'after the end nothing changes');
    const q = bare(); ball(q, 40, 10, -100);
    BN.step(q, 1); BN.step(q, 1);
    ok(q.over && q.ev.filter(e => e === 'over').length === 1 && ticks(q) < 20, 'a long step that goes over the end stops at the end (' + ticks(q) + ' ticks), told once');
  }
  {
    const s = bare(); plat(s, 'floor', 48, 12, { w: 96 }); ball(s, 48, 15, 150);
    let b = 0; for (let i = 0; i < 1200; i++) { BN.step(s, T); b += s.ev.filter(e => e === 'bounce').length; s.ev.length = 0; }
    ok(!s.over && s.score === 9 && b >= 19 && b <= 20 && s.cam === 0, 'a ball nobody steers keeps bouncing on the floor (' + b + ' bounces in twenty seconds, ' + s.score + ' points)');
    const t = bare(); ball(t, 48, 15, 150); run(t, 3);
    ok(t.over && has(t, 'over') && t.score === 9, 'a ball with nothing under it falls out of the view in about a second');
    const u = fresh(1, 5); u.cam = 3000; BN.step(u, T);
    ok(u.over, 'a ball far under the camera is out at once');
  }

  /* ---------- the platforms that are kept and made ---------- */
  {
    const s = fresh(1, 3); let most = 0;
    for (let i = 0; i < 60 * 40 && !s.over; i++) { BN.step(s, T, bot(s)); s.ev.length = 0; if (i % 20 === 0) most = Math.max(most, s.plats.length); }
    ok(!s.over && s.score > 300, 'the bot climbs (' + s.score + ' points in forty seconds)');
    ok(most < 40, 'platforms far below are taken away (never more than ' + most + ' at once)');
    ok(s.plats.every(p => p.broken || p.y >= s.cam - BN.BACK - 1e-9), 'nothing is left below the camera but breaking platforms');
    ok(s.top >= s.cam + BN.H + BN.AHEAD, 'rows are made above the view as the camera goes up');
    ok(s.plats.some(p => p.y > s.cam + BN.H), 'there are platforms above the top of the view');
    ok(s.plats.every(p => p.y <= s.top + 4 + 1e-9), 'and none above the highest row');
  }

  /* ---------- steps of any size ---------- */
  {
    const s = fresh(1, 5);
    BN.step(s, T); ok(ticks(s) === 1, 'a step of one tick is one tick');
    BN.step(s, 1 / 120); ok(ticks(s) === 1, 'half a tick is kept for later');
    BN.step(s, 1 / 120); ok(ticks(s) === 2, 'and two halves make one');
    const a = fresh(1, 5); BN.step(a, 1); ok(ticks(a) === 60, 'a step of one second is sixty ticks (' + ticks(a) + ')');
    const b = fresh(1, 5); for (let i = 0; i < 100; i++) BN.step(b, 0.01); ok(ticks(b) === 60, 'a hundred steps of 0.01 are sixty ticks (' + ticks(b) + ')');
    const d = fresh(1, 5); BN.step(d, 5); ok(ticks(d) === 60, 'a step of five seconds counts as one second');
    if (!mutant) { const e = fresh(1, 5); BN.step(e, Infinity); ok(ticks(e) === 60, 'an endless step counts as one second'); }
    const f = fresh(1, 5); for (let i = 0; i < 30; i++) BN.step(f, 0.0123); ok(ticks(f) === 22, 'odd steps add up (30 x 0.0123 is 22 ticks, ' + ticks(f) + ')');
    const g = fresh(1, 5), g0 = state(g);
    BN.step(g, 0); BN.step(g, -1); BN.step(g, NaN); BN.step(g, '1'); BN.step(g, null); BN.step(g, undefined); BN.step(g, {}); BN.step(g, -Infinity);
    ok(state(g) === g0 && g.t === 0 && g.acc === 0, 'steps that are zero, negative or not numbers do nothing');
    const h1 = fresh(1, 5), h2 = fresh(1, 5);
    run(h1, 1.5, { dir: 1 }); for (let i = 0; i < 15; i++) BN.step(h2, 0.1, { dir: 1 });
    ok(h1.x === h2.x && h1.y === h2.y && h1.vy === h2.vy && ticks(h1) === 90 && ticks(h2) === 90, 'the same inputs in other step sizes give the same game (' + h1.x.toFixed(3) + ' and ' + h2.x.toFixed(3) + ')');
    const k1 = fresh(2, 8), k2 = fresh(2, 8);
    for (let i = 0; i < 600; i++) { BN.step(k1, T, bot(k1)); BN.step(k2, T, bot(k2)); }
    ok(state(k1) === state(k2), 'the same seed and the same steering play the same game');
  }

  /* ---------- the bot at every level ---------- */
  {
    const seeds = deep ? 14 : 5;
    for (let lv = 0; lv < 3; lv++) {
      let min = 1e9, dead = 0, kinds = { bounce: 0, spring: 0, crumble: 0 }, sum = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        const s = fresh(lv, seed);
        for (let i = 0; i < 60 * 70 && !s.over; i++) {
          BN.step(s, T, bot(s));
          for (const e of s.ev) if (kinds[e] !== undefined) kinds[e]++;
          s.ev.length = 0;
        }
        min = Math.min(min, s.score); sum += s.score; if (s.over) dead++;
      }
      ok(min >= 400, 'level ' + lv + ': the bot climbs at least 400 points on every seed in seventy seconds (lowest ' + min + ', average ' + Math.round(sum / seeds) + ')');
      ok(dead === 0, 'level ' + lv + ': and never falls (' + dead + ' of ' + seeds + ' fell)');
      ok(kinds.bounce > 100 && kinds.spring > 0, 'level ' + lv + ': it meets bounces and springs on the way (' + kinds.bounce + ', ' + kinds.spring + ')');
    }
  }
  {
    /* a player who steers by place: the finger goes some way toward the platform the bot would take */
    const s = fresh(1, 4);
    for (let i = 0; i < 60 * 30 && !s.over; i++) { const b = bot(s); BN.step(s, T, { aim: b.dir ? s.x + b.dir * 20 : null, dir: 0 }); s.ev.length = 0; }
    ok(!s.over && s.score > 200, 'steering by place works as well (' + s.score + ' points)');
  }
  return c;
}

const BREAKS = [
  /* the numbers */
  ['the jump is higher', 'VB: 150,', 'VB: 160,'],
  ['the spring is as weak as a jump', 'VS: 250,', 'VS: 150,'],
  ['gravity is weaker', 'G: 300,', 'G: 250,'],
  ['the ball is slower sideways', 'VX: 90,', 'VX: 60,'],
  ['the field is narrower', 'W: 96,', 'W: 90,'],
  ['the ball is bigger', 'R: 3,', 'R: 4,'],
  ['platforms are wider', 'PW: 18,', 'PW: 22,'],
  ['the camera line is lower', 'LINE: 0.55,', 'LINE: 0.4,'],
  ['a point is five units', 'PTS: 4,', 'PTS: 5,'],
  ['moving platforms are faster', 'MOVEV: 26', 'MOVEV: 40'],
  ['the floor is higher', 'FLOOR: 12,', 'FLOOR: 20,'],
  ['the easy level has big gaps', 'gap: [11, 19], ramp: 2,', 'gap: [11, 29], ramp: 2,'],
  ['the middle level has a gap that is too small', 'gap: [13, 23], ramp: 3,', 'gap: [6, 23], ramp: 3,'],
  ['the hard level cannot be reached', 'gap: [15, 27], ramp: 3,', 'gap: [15, 31], ramp: 3,'],
  ['the hard level has no ramp', 'gap: [15, 27], ramp: 3, move: 0.28', 'gap: [15, 27], ramp: 0, move: 0.28'],
  ['the middle level moves as often as the easy', 'move: 0.2, crumble: 0.16', 'move: 0.12, crumble: 0.16'],
  ['the easy level crumbles as the hard', 'move: 0.12, crumble: 0.1,', 'move: 0.12, crumble: 0.24,'],
  ['springs are common', 'spring: 0.08 }', 'spring: 0.2 }'],
  /* the rows */
  ['the gap has no minimum', 'y = s.top + L.gap[0] + r1 * (gmax - L.gap[0])', 'y = s.top + r1 * (gmax - L.gap[0])'],
  ['the gap ignores the ramp', 'L.gap[0] + r1 * (gmax - L.gap[0])', 'L.gap[0] + r1 * (L.gap[1] - L.gap[0])'],
  ['the gap grows twice as fast', 'Math.min(1, s.top / 1500)', 'Math.min(1, s.top / 750)'],
  ['the gap grows without a stop', 'Math.min(1, s.top / 1500)', 's.top / 1500'],
  ['the gap never grows', 'L.ramp * Math.min(1, s.top / 1500)', '0'],
  ['rows are drawn from one side', 'x: hw + r2 * (BN.W - BN.PW)', 'x: hw + r2 * (BN.W - BN.PW) / 2'],
  ['platforms can stick out of the field', 'x: hw + r2 * (BN.W - BN.PW)', 'x: r2 * BN.W'],
  ['no springs', "if (r3 < L.spring) p.k = 'spring';", "if (false) p.k = 'spring';"],
  ['no moving platforms', 'else if (r3 < L.spring + L.move) {', 'else if (false) {'],
  ['springs and moving ones overlap', 'else if (r3 < L.spring + L.move) {', 'else if (r3 < L.move) {'],
  ['a moving platform stands still', 'p.vx = (r6 < 0.5 ? -1 : 1) * BN.MOVEV;', 'p.vx = 0;'],
  ['moving platforms all go one way', 'p.vx = (r6 < 0.5 ? -1 : 1) * BN.MOVEV;', 'p.vx = BN.MOVEV;'],
  ['moving ones start slower', 'p.vx = (r6 < 0.5 ? -1 : 1) * BN.MOVEV;', 'p.vx = (r6 < 0.5 ? -1 : 1) * BN.MOVEV / 2;'],
  ['no crumbling extras', 'if (r4 < L.crumble) s.plats.push(', 'if (false) s.plats.push('],
  ['crumbling extras every row', 'if (r4 < L.crumble) s.plats.push(', 'if (r4 < 2) s.plats.push('],
  ['crumbling extras far from the row', 'y: y + (r7 - 0.5) * 8,', 'y: y + (r7 - 0.5) * 30,'],
  ['crumbling extras at the same place as the row', 'x: hw + r5 * (BN.W - BN.PW), y: y + (r7', 'x: p.x, y: y + (r7'],
  ['the extra is not a crumbling one', "w: BN.PW, k: 'crumble', vx: 0, broken: false, vy: 0 });", "w: BN.PW, k: 'solid', vx: 0, broken: false, vy: 0 });"],
  ['a row uses fewer random numbers', 'r6 = rnd(), r7 = rnd(), hw', 'r6 = 0.5, r7 = 0.5, hw'],
  ['rows are made too late', 'while (s.top < s.cam + BN.H + BN.AHEAD) row(s);', 'while (s.top < s.cam + BN.H) row(s);'],
  ['rows are made too early', 'while (s.top < s.cam + BN.H + BN.AHEAD) row(s);', 'while (s.top < s.cam + BN.H + BN.AHEAD * 4) row(s);'],
  ['no rows at the start', '    fill(s);\n    return s;', '    return s;'],
  ['no rows as the ball climbs', '    fill(s);\n    if (s.y + BN.R < s.cam)', '    if (s.y + BN.R < s.cam)'],
  ['the level is not kept', 'var lv = level === 0 || level === 2 ? level : 1,', 'var lv = 1,'],
  ['any level is taken as it is', 'level === 0 || level === 2 ? level : 1,', 'level,'],
  ['the seed is not used', 'rnd: G.rng(seed),', 'rnd: G.rng(1),'],
  ['the floor is not wide', "w: BN.W, k: 'floor'", "w: BN.PW, k: 'floor'"],
  ['the ball starts at rest', 'vy: BN.VB, cam: 0,', 'vy: 0, cam: 0,'],
  ['the ball starts away from the middle', 'x: BN.W / 2, y: BN.FLOOR + BN.R,', 'x: BN.W / 4, y: BN.FLOOR + BN.R,'],
  /* landing */
  ['the ball never lands', 'if (best) land(s, best);', ''],
  ['the ball lands on broken platforms', 'if (p.broken || p.y > prev + 1e-6 || p.y < feet) continue;', 'if (p.y > prev + 1e-6 || p.y < feet) continue;'],
  ['the ball lands on a platform it is under', 'if (p.broken || p.y > prev + 1e-6 || p.y < feet) continue;', 'if (p.broken || p.y < feet) continue;'],
  ['the ball lands on a platform it has not reached', 'if (p.broken || p.y > prev + 1e-6 || p.y < feet) continue;', 'if (p.broken || p.y > prev + 1e-6) continue;'],
  ['a hair under the top is under', 'p.y > prev + 1e-6', 'p.y > prev'],
  ['a long way under the top is a hair', 'p.y > prev + 1e-6', 'p.y > prev + 1e-3'],
  ['the edge is the middle', 'if (Math.abs(dx) > p.w / 2 + BN.R * 0.6) continue;', 'if (Math.abs(dx) > p.w / 2) continue;'],
  ['the edge is wide', 'if (Math.abs(dx) > p.w / 2 + BN.R * 0.6) continue;', 'if (Math.abs(dx) > p.w / 2 + BN.R * 2) continue;'],
  ['the width of the platform is not used', 'if (Math.abs(dx) > p.w / 2 + BN.R * 0.6) continue;', 'if (Math.abs(dx) > BN.PW / 2 + BN.R * 0.6) continue;'],
  ['the edge does not go round', 'dx = wrapd(s.x - p.x);', 'dx = s.x - p.x;'],
  ['the lowest platform wins', 'if (!best || p.y > best.y) best = p;', 'if (!best || p.y < best.y) best = p;'],
  ['the first platform wins', 'if (!best || p.y > best.y) best = p;', 'if (!best) best = p;'],
  ['the landing leaves the ball in the platform', 's.y = p.y + BN.R;', 's.y = p.y;'],
  ['the landing leaves the ball under', 's.y = p.y + BN.R;', 's.y = p.y - BN.R;'],
  ['a spring is a bounce', "s.vy = p.k === 'spring' ? BN.VS : BN.VB;", 's.vy = BN.VB;'],
  ['a bounce is a spring', "s.vy = p.k === 'spring' ? BN.VS : BN.VB;", 's.vy = BN.VS;'],
  ['the landing is not remembered', 's.hit = { x: s.x, y: p.y, k: p.k };', ''],
  ["the landing is remembered at the ball's height", 's.hit = { x: s.x, y: p.y, k: p.k };', 's.hit = { x: s.x, y: s.y, k: p.k };'],
  ['the landing has no kind', 's.hit = { x: s.x, y: p.y, k: p.k };', 's.hit = { x: s.x, y: p.y, k: 0 };'],
  ['a spring is not told', "s.ev.push(p.k === 'spring' ? 'spring' : 'bounce');", "s.ev.push('bounce');"],
  ['a bounce is told as a spring', "s.ev.push(p.k === 'spring' ? 'spring' : 'bounce');", "s.ev.push('spring');"],
  ['a bounce is not told', "s.ev.push(p.k === 'spring' ? 'spring' : 'bounce');", ''],
  ['a crumbling platform does not break', "if (p.k === 'crumble') { p.broken = true; p.vy = 0; s.ev.push('crumble'); }", "if (p.k === 'crumble') { p.vy = 0; s.ev.push('crumble'); }"],
  ['a crumbling platform is not told', "p.broken = true; p.vy = 0; s.ev.push('crumble'); }", 'p.broken = true; p.vy = 0; }'],
  ['a solid platform breaks too', "if (p.k === 'crumble') { p.broken", "if (p.k !== 'floor') { p.broken"],
  ['a spring breaks too', "if (p.k === 'crumble') { p.broken", "if (p.k !== 'solid') { p.broken"],
  ['a broken platform keeps going up', 'p.broken = true; p.vy = 0;', 'p.broken = true; p.vy = 40;'],
  /* the ball and the platforms */
  ['the ball falls without gravity', 's.vy -= BN.G * h;', ''],
  ['gravity pulls the ball up', 's.vy -= BN.G * h;', 's.vy += BN.G * h;'],
  ['the ball moves by the old speed', 's.vy -= BN.G * h;\n    s.y += s.vy * h;', 's.y += s.vy * h;\n    s.vy -= BN.G * h;'],
  ['the ball moves too slowly', 's.y += s.vy * h;', 's.y += s.vy * h / 2;'],
  ['the previous feet are the centre', 'prev = s.y - BN.R;', 'prev = s.y;'],
  ['the new feet are the centre', 'feet = s.y - BN.R;', 'feet = s.y;'],
  ['a moving platform does not move', 'p.x += p.vx * h;', ''],
  ['a moving platform moves twice as fast', 'p.x += p.vx * h;', 'p.x += p.vx * h * 2;'],
  ['a moving platform leaves at the left', 'if (p.x < hw) { p.x = hw; p.vx = -p.vx; }', 'if (p.x < 0) { p.x = 0; p.vx = -p.vx; }'],
  ['a moving platform leaves at the right', 'else if (p.x > BN.W - hw) { p.x = BN.W - hw; p.vx = -p.vx; }', 'else if (p.x > BN.W) { p.x = BN.W; p.vx = -p.vx; }'],
  ['a moving platform does not turn at the right', 'else if (p.x > BN.W - hw) { p.x = BN.W - hw; p.vx = -p.vx; }', 'else if (p.x > BN.W - hw) { p.x = BN.W - hw; }'],
  ['a moving platform does not turn at the left', 'if (p.x < hw) { p.x = hw; p.vx = -p.vx; }', 'if (p.x < hw) { p.x = hw; }'],
  ['anything with a speed moves', "if (p.k === 'move') {", 'if (p.vx !== 0) {'],
  ['a broken platform stays in the air', 'if (p.broken) { p.vy -= BN.G * h; p.y += p.vy * h;', 'if (p.broken) {'],
  ['a broken platform falls slowly', 'p.vy -= BN.G * h; p.y += p.vy * h; if (p.y < s.cam - 20)', 'p.vy -= BN.G * h / 4; p.y += p.vy * h; if (p.y < s.cam - 20)'],
  ['a broken platform is never taken away', 'if (p.y < s.cam - 20) s.plats.splice(i, 1); continue; }', 'continue; }'],
  ['a broken platform is taken away too soon', 'if (p.y < s.cam - 20) s.plats.splice(i, 1); continue; }', 'if (p.y < s.cam + 20) s.plats.splice(i, 1); continue; }'],
  ['platforms are not taken away', 'if (!s.plats[i].broken && s.plats[i].y < s.cam - BN.BACK) s.plats.splice(i, 1);', 'if (false) s.plats.splice(i, 1);'],
  ['platforms are taken away while in view', 's.plats[i].y < s.cam - BN.BACK)', 's.plats[i].y < s.cam + BN.H / 2)'],
  /* steering */
  ['the direction is ignored', 'if (inp && inp.dir) vx = (inp.dir > 0 ? 1 : -1) * BN.VX;', 'if (false) vx = (inp.dir > 0 ? 1 : -1) * BN.VX;'],
  ['right is left', 'vx = (inp.dir > 0 ? 1 : -1) * BN.VX;', 'vx = (inp.dir > 0 ? -1 : 1) * BN.VX;'],
  ['the direction is a speed', 'vx = (inp.dir > 0 ? 1 : -1) * BN.VX;', 'vx = inp.dir * BN.VX;'],
  ['a place wins over a direction',
    "if (inp && inp.dir) vx = (inp.dir > 0 ? 1 : -1) * BN.VX;\n    else if (inp && typeof inp.aim === 'number' && inp.aim === inp.aim) vx = clamp((inp.aim - s.x) * BN.AIM, -BN.VX, BN.VX);",
    "if (inp && typeof inp.aim === 'number' && inp.aim === inp.aim) vx = clamp((inp.aim - s.x) * BN.AIM, -BN.VX, BN.VX);\n    else if (inp && inp.dir) vx = (inp.dir > 0 ? 1 : -1) * BN.VX;"],
  ['the place is ignored', "else if (inp && typeof inp.aim === 'number' && inp.aim === inp.aim) vx", 'else if (false) vx'],
  ['a place that is not a number is taken', "else if (inp && typeof inp.aim === 'number' && inp.aim === inp.aim) vx", 'else if (inp && inp.aim === inp.aim && inp.aim !== null && inp.aim !== undefined) vx'],
  ['a place that is NaN is taken', "else if (inp && typeof inp.aim === 'number' && inp.aim === inp.aim) vx", "else if (inp && typeof inp.aim === 'number') vx"],
  ['the place is a direction', 'vx = clamp((inp.aim - s.x) * BN.AIM, -BN.VX, BN.VX);', 'vx = inp.aim > s.x ? BN.VX : -BN.VX;'],
  ['the place pulls the wrong way', 'vx = clamp((inp.aim - s.x) * BN.AIM, -BN.VX, BN.VX);', 'vx = clamp((s.x - inp.aim) * BN.AIM, -BN.VX, BN.VX);'],
  ['the place has no limit', 'vx = clamp((inp.aim - s.x) * BN.AIM, -BN.VX, BN.VX);', 'vx = (inp.aim - s.x) * BN.AIM;'],
  ['the place gain is small', 'vx = clamp((inp.aim - s.x) * BN.AIM, -BN.VX, BN.VX);', 'vx = clamp((inp.aim - s.x) * BN.AIM / 5, -BN.VX, BN.VX);'],
  ['the speed is not kept', '    s.vx = vx;\n', ''],
  ['the ball does not move sideways', 's.x += vx * h;', ''],
  ['the ball moves sideways too fast', 's.x += vx * h;', 's.x += vx * h * 2;'],
  ['the ball does not wrap at the left', 'if (s.x < 0) s.x += BN.W;', 'if (s.x < 0) s.x = 0;'],
  ['the ball does not wrap at the right', 'else if (s.x >= BN.W) s.x -= BN.W;', 'else if (s.x >= BN.W) s.x = BN.W - 0.01;'],
  ['the ball wraps one unit early', 'else if (s.x >= BN.W) s.x -= BN.W;', 'else if (s.x >= BN.W - 1) s.x -= BN.W;'],
  ['the ball wraps too late at the left', 'if (s.x < 0) s.x += BN.W;', 'if (s.x < -2) s.x += BN.W;'],
  ['the short way is the long way', 'if (d > BN.W / 2) d -= BN.W;', 'if (d > BN.W / 4) d -= BN.W;'],
  ['the short way has no left side', 'else if (d < -BN.W / 2) d += BN.W;', ''],
  ['the short way takes the remainder wrongly', 'd = d % BN.W;', 'd = d % (BN.W + 1);'],
  /* camera, score, end */
  ['the camera does not follow', 'if (s.y - s.cam > BN.LINE * BN.H) s.cam = s.y - BN.LINE * BN.H;', ''],
  ['the camera follows down too', 'if (s.y - s.cam > BN.LINE * BN.H) s.cam = s.y - BN.LINE * BN.H;', 's.cam = s.y - BN.LINE * BN.H;'],
  ['the camera goes ahead of the ball', 'if (s.y - s.cam > BN.LINE * BN.H) s.cam = s.y - BN.LINE * BN.H;', 'if (s.y - s.cam > BN.LINE * BN.H) s.cam = s.y;'],
  ['the camera moves from the start', 'if (s.y - s.cam > BN.LINE * BN.H) s.cam', 'if (s.y - s.cam > 0) s.cam'],
  ['the highest point is not kept', 'if (s.y > s.max) s.max = s.y;', ''],
  ['the highest point is the lowest', 'if (s.y > s.max) s.max = s.y;', 'if (s.y < s.max) s.max = s.y;'],
  ['the score counts from nothing', 's.score = Math.floor((s.max - (BN.FLOOR + BN.R)) / BN.PTS);', 's.score = Math.floor(s.max / BN.PTS);'],
  ['the score rounds up', 's.score = Math.floor((s.max - (BN.FLOOR + BN.R)) / BN.PTS);', 's.score = Math.ceil((s.max - (BN.FLOOR + BN.R)) / BN.PTS);'],
  ['the score follows the ball down', 's.score = Math.floor((s.max - (BN.FLOOR + BN.R)) / BN.PTS);', 's.score = Math.floor((s.y - (BN.FLOOR + BN.R)) / BN.PTS);'],
  ['the score is not whole', 's.score = Math.floor((s.max - (BN.FLOOR + BN.R)) / BN.PTS);', 's.score = (s.max - (BN.FLOOR + BN.R)) / BN.PTS;'],
  ['the end is when the ball is under the camera', 'if (s.y + BN.R < s.cam) {', 'if (s.y < s.cam) {'],
  ['the end is too late', 'if (s.y + BN.R < s.cam) {', 'if (s.y + BN.R < s.cam - 30) {'],
  ['the end is too early', 'if (s.y + BN.R < s.cam) {', 'if (s.y + BN.R < s.cam + 10) {'],
  ['the end is not told', "s.over = true; s.ev.push('over'); }", 's.over = true; }'],
  ['the end is not an end', "s.over = true; s.ev.push('over'); }", "s.ev.push('over'); }"],
  ['the end can be undone', 'if (s.over || typeof dt', 'if (typeof dt'],
  ['the end is not seen in the loop', 'while (s.acc >= STEP - 1e-9 && !s.over)', 'while (s.acc >= STEP - 1e-9)'],
  ['a result before the end', "BN.result = function (s) { return s.over ? 'over' : ''; };", "BN.result = function (s) { return 'over'; };"],
  ['the result is never', "BN.result = function (s) { return s.over ? 'over' : ''; };", "BN.result = function (s) { return ''; };"],
  ['the score is not the score', 'BN.score = function (s) { return s.score; };', 'BN.score = function (s) { return s.max; };'],
  /* steps */
  ['a broken step is taken', "if (s.over || typeof dt !== 'number' || !(dt > 0)) return;", 'if (s.over) return;'],
  ['a step that is not a number is taken', "if (s.over || typeof dt !== 'number' || !(dt > 0)) return;", 'if (s.over || !(dt > 0)) return;'],
  ['a step of nothing or less is taken', "if (s.over || typeof dt !== 'number' || !(dt > 0)) return;", "if (s.over || typeof dt !== 'number') return;"],
  ['a huge step is not limited', 'if (dt > 1) dt = 1;', ''],
  ['time is not kept between steps', 's.acc += dt;', 's.acc = dt;'],
  ['a long step loses a tick', 'while (s.acc >= STEP - 1e-9 &&', 'while (s.acc >= STEP &&'],
  ['a tick is not a sixtieth of a second', 'var STEP = 1 / 60;', 'var STEP = 1 / 30;'],
  ['time is not counted', 's.t += h;', '']
];

const n = S.run(battery, BREAKS, 150);
S.purity();
S.end();
