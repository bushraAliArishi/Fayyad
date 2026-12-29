/* node tests/games-rocks.test.js: the rules of «الصخور» (the rock-breaking game) in assets/www/games-rocks-core.js.
   1) the real file: the start, the wrap-around field, the ship (speed, following the finger, the walls that are none), the gun (what it aims at, the lead, the rate, the reach), breaking rocks
      (large, medium, small, the points), the hits on the ship (the box, the protection, the last life), the waves (how many, how fast, the bonus), steps of any size, and whole games played by two bots
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-rocks-core.js', 'rocks');

function battery(L, deep) {
  const c = S.counter(), ok = c.ok, near = c.near, G = L.G, RK = G.rocks, T = 1 / 60;
  const still = { dx: 0, dy: 0 };
  const fresh = (lv, seed) => RK.create(seed === undefined ? 5 : seed, lv || 0);
  const run = (s, secs, inp) => { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) RK.step(s, T, inp || still); };
  const until = (s, f, secs, inp) => { const n = Math.round(secs * 60); let i = 0; while (i < n && !f(s) && !s.over) { RK.step(s, T, inp || still); i++; } return f(s); };
  const count = (s, e) => s.ev.filter(x => x === e).length;
  /* a field where no wave comes and the ship does not fire: whatever happens, happens because of what the check put there */
  const bare = (lv, seed) => { const s = fresh(lv, seed); s.gap = 1e9; s.ship.cd = 1e9; return s; };
  const put = (s, size, x, y, vx, vy) => { const r = RK.rock(s, size, x, y, 0); r.vx = vx || 0; r.vy = vy || 0; r.spin = 0; s.rocks.push(r); s.live = true; return r; };
  const shotAt = (s, x, y) => s.shots.push({ x: x, y: y, vx: 0, vy: 0, t: 0 });
  const finite = s => [s.t, s.score, s.lives, s.ship.x, s.ship.y, s.ship.vx, s.ship.vy, s.ship.inv, s.ship.cd].every(Number.isFinite) &&
    s.rocks.every(r => [r.x, r.y, r.vx, r.vy, r.r, r.ph, r.spin].every(Number.isFinite)) && s.shots.every(h => [h.x, h.y, h.vx, h.vy, h.t].every(Number.isFinite));
  const inField = s => s.rocks.every(r => r.x >= 0 && r.x < RK.W && r.y >= 0 && r.y < RK.H) && s.shots.every(h => h.x >= 0 && h.x < RK.W && h.y >= 0 && h.y < RK.H) &&
    s.ship.x >= 0 && s.ship.x < RK.W && s.ship.y >= 0 && s.ship.y < RK.H;
  const ang = (vx, vy) => Math.atan2(vy, vx);

  /* ---------- the start ---------- */
  {
    const s = fresh(1);
    ok(s.lives === 3 && s.score === 0 && s.wave === 0 && !s.over && !s.live && s.t === 0 && s.ev.length === 0, 'a new game: three lives, no points, no wave yet, not over');
    ok(s.rocks.length === 0 && s.shots.length === 0, 'an empty field');
    ok(s.ship.x === 64 && s.ship.y === 100 && s.ship.vx === 0 && s.ship.vy === 0 && s.ship.inv === 0, 'the ship waits in the lower middle, at rest and not protected');
    ok(RK.W === 128 && RK.H === 176, 'the field is 128 x 176');
    ok([5, -1, 1.5, '1', null, undefined, NaN].every(l => RK.create(3, l).level === 0), 'any other level is 0');
    ok(!!RK.create(undefined, 0) && !!RK.create(NaN, 1) && !!RK.create(-5, 2) && !!RK.create(2 ** 40, 0), 'a missing, broken, negative or huge seed still gives a game');
    const lv = RK.LEVELS;
    ok(lv.length === 3 && lv[0].spd < lv[1].spd && lv[1].spd < lv[2].spd && lv[0].base < lv[1].base && lv[1].base < lv[2].base && lv[0].safe > lv[1].safe && lv[1].safe > lv[2].safe,
      'three levels: faster, with more rocks and less time protected');
    ok(RK.RADIUS[1] < RK.RADIUS[2] && RK.RADIUS[2] < RK.RADIUS[3] && RK.POINTS[1] > RK.POINTS[2] && RK.POINTS[2] > RK.POINTS[3] &&
      RK.SPEED[1][0] > RK.SPEED[2][0] && RK.SPEED[2][0] > RK.SPEED[3][0], 'the smaller the rock: the worth more, the faster');
    ok(RK.SPEED.slice(1).every(r => r[0] > 0 && r[0] < r[1]), 'every size has a speed range');
    ok(RK.RANGE < Math.hypot(RK.W / 2, RK.H / 2) && RK.LIFE * RK.SHOT >= RK.RANGE, 'the gun reaches what it aims at');
    ok(RK.score(s) === 0 && RK.score(Object.assign({}, s, { score: 70 })) === 70, 'the score of a game is its points');
  }

  /* ---------- the field has no walls ---------- */
  {
    ok(RK.wrap(-1, 128) === 127 && RK.wrap(129, 128) === 1 && RK.wrap(0, 128) === 0 && RK.wrap(127.5, 128) === 127.5 && RK.wrap(-129, 128) === 127 && RK.wrap(256, 128) === 0, 'wrap: back into the field from either side');
    ok(RK.delta(127, 1, 128) === -2 && RK.delta(1, 127, 128) === 2 && RK.delta(10, 4, 128) === 6 && RK.delta(4, 10, 128) === -6 && RK.delta(100, 0, 176) === -76 && RK.delta(0, 100, 176) === 76,
      'delta: the short way round');
    ok(RK.delta(64, 0, 128) === 64 && RK.delta(0, 64, 128) === -64 && RK.delta(5, 5, 128) === 0, 'delta: half the field and nothing');
  }

  /* ---------- how many rocks come ---------- */
  {
    ok([0, 1, 2].every(l => RK.count(1, l) === RK.LEVELS[l].base), 'the first wave: the base number of its level');
    ok([0, 1, 2].every(l => RK.count(2, l) === Math.min(RK.MAXN, RK.LEVELS[l].base + 1) && RK.count(3, l) === Math.min(RK.MAXN, RK.LEVELS[l].base + 2)), 'one more rock in each wave');
    ok(RK.count(0, 1) === RK.count(1, 1) && RK.count(-5, 2) === RK.count(1, 2), 'wave 0 or less counts as the first');
    ok(RK.count(50, 0) === RK.MAXN && RK.count(50, 2) === RK.MAXN && RK.count(RK.MAXN, 2) === RK.MAXN && RK.MAXN >= 6 && RK.MAXN <= 12, 'never more than the largest number');
    ok(RK.count(1, 7) === RK.count(1, 0) && RK.count(1, '1') === RK.count(1, 0) && RK.count(3, null) === RK.count(3, 0), 'any other level counts as 0');
    let up = true; for (let w = 1; w < 14; w++) if (RK.count(w + 1, 1) < RK.count(w, 1)) up = false;
    ok(up, 'the number never goes down');
  }

  /* ---------- the first wave ---------- */
  {
    const s = fresh(0, 3);
    run(s, RK.FIRST - 0.1);
    ok(s.rocks.length === 0 && s.wave === 0 && count(s, 'wave') === 0 && !s.live, 'the first wave does not come at once');
    run(s, 0.2);
    ok(s.wave === 1 && s.rocks.length === RK.LEVELS[0].base && count(s, 'wave') === 1 && s.live, 'then it comes: wave 1 with the rocks of the level');
  }
  {
    const bad = [];
    let leftEdge = 0, topEdge = 0, goL = 0, goR = 0, goU = 0, goD = 0;
    for (let lv = 0; lv < 3; lv++) for (let sd = 1; sd <= 14; sd++) {
      const s = fresh(lv, sd), tag = 'level ' + lv + ' seed ' + sd;
      until(s, q => q.wave > 0, RK.FIRST + 0.5);
      if (s.wave !== 1) { bad.push(tag + ': no wave'); continue; }
      if (s.rocks.length !== RK.count(1, lv)) bad.push(tag + ': ' + s.rocks.length + ' rocks');
      const lo = RK.SPEED[3][0] * RK.LEVELS[lv].spd - 1e-9, hi = RK.SPEED[3][1] * RK.LEVELS[lv].spd + 1e-9;
      s.rocks.forEach(r => {
        const v = Math.hypot(r.vx, r.vy);
        if (r.size !== 3 || r.r !== RK.RADIUS[3]) bad.push(tag + ': not a large rock');
        if (!(r.x === 0 || r.y === 0)) bad.push(tag + ': not on the left or the top edge');
        if (r.x === 0) leftEdge++;
        if (r.y === 0) topEdge++;
        if (!(v >= lo && v <= hi)) bad.push(tag + ': speed ' + v);
        if (r.vx < 0) goL++; else goR++;
        if (r.vy < 0) goU++; else goD++;
        if (Math.hypot(RK.delta(r.x, s.ship.x, RK.W), RK.delta(r.y, s.ship.y, RK.H)) < RK.KEEP) bad.push(tag + ': too near the ship');
      });
    }
    ok(bad.length === 0, 'every first wave (3 levels x 14 seeds): ' + bad.slice(0, 3).join('; '));
    ok(leftEdge > 5 && topEdge > 5 && goL > 5 && goR > 5 && goU > 5 && goD > 5, 'rocks come in from both edges and fly every way');
  }
  {
    /* the ship in a corner: no rock starts near it; with no free place at all the rock starts on the far side of the ship */
    const bad = [];
    for (let lv = 0; lv < 3; lv++) for (let sd = 1; sd <= 20; sd++) {
      const s = fresh(lv, sd); s.ship.x = 1; s.ship.y = 1;
      until(s, q => q.wave > 0, RK.FIRST + 0.5);
      s.rocks.forEach(r => { if (Math.hypot(RK.delta(r.x, 1, RK.W), RK.delta(r.y, 1, RK.H)) < RK.KEEP) bad.push('level ' + lv + ' seed ' + sd); });
    }
    ok(bad.length === 0, 'with the ship in a corner no rock starts near it ' + bad.slice(0, 2).join(','));
    const s = fresh(2, 4); s.ship.x = 1; s.ship.y = 1; s.rnd = () => 0;
    until(s, q => q.wave > 0, RK.FIRST + 0.5);
    ok(s.rocks.length === RK.count(1, 2) && s.rocks.every(r => r.x === 65 && r.y === 89), 'when no place is free the rock starts on the far side of the ship (65, 89)');
  }

  /* ---------- the speed of rocks ---------- */
  {
    const bad = [];
    for (const w of [0, 1, 2, 6, 11, 12, 40]) {
      const s = fresh(1, 3); s.wave = w;
      const grow = 1 + RK.GROWTH * Math.min(Math.max(0, w - 1), RK.MAXGROW);
      for (const size of [1, 2, 3]) {
        let lo = 1e9, hi = 0;
        for (let i = 0; i < 60; i++) { const r = RK.rock(s, size, 0, 0, 0.3 * i); const v = Math.hypot(r.vx, r.vy); lo = Math.min(lo, v); hi = Math.max(hi, v); }
        const a = RK.SPEED[size][0] * grow - 1e-9, b = RK.SPEED[size][1] * grow + 1e-9;
        if (lo < a || hi > b) bad.push('wave ' + w + ' size ' + size + ': ' + lo.toFixed(1) + ' .. ' + hi.toFixed(1) + ' for ' + a.toFixed(1) + ' .. ' + b.toFixed(1));
      }
    }
    ok(bad.length === 0, 'the speed of a rock by its size, the level and the wave: ' + bad.slice(0, 2).join('; '));
    const mean = (w, lv) => { const s = fresh(lv, 3); s.wave = w; let t = 0; for (let i = 0; i < 200; i++) { const r = RK.rock(s, 3, 0, 0, 0); t += Math.hypot(r.vx, r.vy); } return t / 200; };
    ok(mean(11, 1) > mean(1, 1) * 1.3 && near(mean(40, 1), mean(11, 1), 2), 'later waves are faster, up to a limit');
    ok(mean(1, 0) < mean(1, 1) && mean(1, 1) < mean(1, 2), 'higher levels are faster');
    const s = fresh(2, 3), dirs = [0, 1, 2, 3, 4, 5, 6].map(a => { const r = RK.rock(s, 2, 0, 0, a); return ang(r.vx, r.vy) - a; });
    ok(dirs.every(d => Math.abs(Math.sin(d / 2)) < 1e-9), 'a rock flies the way it was sent (every angle)');
    const r = RK.rock(s, 1, 10, 20, 1);
    ok(r.x === 10 && r.y === 20 && r.size === 1 && r.r === RK.RADIUS[1], 'a rock of any size starts where it was put, with the radius of its size');
  }

  /* ---------- the ship ---------- */
  {
    const s = bare(0), sh = s.ship;
    run(s, 0.1, { dx: 1, dy: 0 });
    ok(sh.vx > RK.VMAX * 0.2 && sh.vx < RK.VMAX * 0.7 && near(sh.vy, 0, 1e-9), 'the ship needs a moment to pick up speed');
    run(s, 0.9, { dx: 1, dy: 0 });
    ok(sh.vx > RK.VMAX * 0.95 && sh.vx <= RK.VMAX + 1e-9 && near(sh.vy, 0, 1e-9), 'after a second to the right it goes at its top speed');
    ok(sh.x > 108 && sh.x < 120 && near(sh.y, 100, 1e-9), 'and has moved some fifty cells to the right (' + sh.x.toFixed(1) + ')');
    run(s, 0.1, still);
    ok(sh.vx > RK.VMAX * 0.2, 'when the finger lifts the ship does not stop dead');
    run(s, 2, still);
    ok(Math.abs(sh.vx) < 1 && Math.abs(sh.vy) < 1e-6, 'it comes to rest');
    ok(near(bare(0).t, 0) && (() => { const k = bare(0); run(k, 1); return near(k.t, 1, 1e-6); })(), 'the clock counts the seconds');
    const u = bare(0); run(u, 1, { dx: 0, dy: -1 });
    ok(u.ship.vy < -RK.VMAX * 0.95 && u.ship.y > 40 && u.ship.y < 60 && near(u.ship.x, 64, 1e-9), 'up');
    const d = bare(0); run(d, 1, { dx: 0, dy: 1 });
    ok(d.ship.vy > RK.VMAX * 0.95 && d.ship.y > 140 && d.ship.y < 160, 'down (the field is 176 high)');
    const l = bare(0); run(l, 1, { dx: -1, dy: 0 });
    ok(l.ship.vx < -RK.VMAX * 0.95 && l.ship.x > 10 && l.ship.x < 20, 'left');
    const dg = bare(0); run(dg, 1, { dx: 1, dy: 1 });
    ok(Math.hypot(dg.ship.vx, dg.ship.vy) <= RK.VMAX + 1e-9 && dg.ship.vx > 0 && near(dg.ship.vx, dg.ship.vy, 1e-9), 'a diagonal is no faster than straight on');
    const hf = bare(0); run(hf, 1.5, { dx: 0.5, dy: 0 });
    ok(near(hf.ship.vx, RK.VMAX * 0.5, 0.5), 'half way is half the speed');
    const big = bare(0); run(big, 1.5, { dx: 7, dy: 0 });
    ok(big.ship.vx <= RK.VMAX + 1e-9 && big.ship.vx > RK.VMAX * 0.99, 'a push far beyond one is cut at one');
    const bk = bare(0);
    [null, undefined, {}, { dx: NaN, dy: NaN }, { dx: Infinity, dy: -Infinity }, { dx: '1', dy: '1' }, 5, 'x'].forEach(i => RK.step(bk, T, i));
    ok(bk.ship.vx === 0 && bk.ship.vy === 0 && bk.ship.x === 64 && bk.ship.y === 100 && finite(bk), 'missing or broken input means standing still');
    const wr = bare(0); wr.ship.x = 127; run(wr, 0.2, { dx: 1, dy: 0 });
    ok(wr.ship.x >= 0 && wr.ship.x < 12, 'out on the right, back in on the left');
    const wl = bare(0); wl.ship.x = 1; run(wl, 0.2, { dx: -1, dy: 0 });
    ok(wl.ship.x > 116 && wl.ship.x < 128, 'out on the left, back in on the right');
    const wu = bare(0); wu.ship.y = 1; run(wu, 0.2, { dx: 0, dy: -1 });
    ok(wu.ship.y > 164 && wu.ship.y < 176, 'out at the top, back in at the bottom');
    const wd = bare(0); wd.ship.y = 175; run(wd, 0.2, { dx: 0, dy: 1 });
    ok(wd.ship.y >= 0 && wd.ship.y < 12, 'out at the bottom, back in at the top');
  }

  /* ---------- the gun ---------- */
  {
    const f = () => { const s = fresh(0, 2); s.gap = 1e9; return s; };
    const a = f(); put(a, 1, 0, 160, 0, 0);       /* 64 across and 60 down: 87.7 away; a small rock reaches 83.5 */
    run(a, 1.5);
    ok(a.shots.length === 0 && count(a, 'shot') === 0 && a.rocks.length === 1, 'a rock out of reach is not shot at');
    const b = f(); put(b, 1, 0, 150, 0, 0);       /* 81.2 away: just inside */
    run(b, 0.15);
    ok(count(b, 'shot') === 0, 'the first shot waits for the gun');
    run(b, 0.15);
    ok(count(b, 'shot') === 1 && b.shots.length === 1, 'then it fires at a rock in reach');
    const dirs = [[114, 100, 1, 0], [14, 100, -1, 0], [64, 60, 0, -1], [64, 140, 0, 1]];
    dirs.forEach(q => {
      const s = f(); put(s, 2, q[0], q[1], 0, 0);
      until(s, w => w.shots.length > 0, 1);
      const h = s.shots[0];
      ok(!!h && near(h.vx, q[2] * RK.SHOT, 1e-6) && near(h.vy, q[3] * RK.SHOT, 1e-6) && h.t > 0 && h.t < 0.05, 'it aims at a rock ' + q.join(',') + ' at the speed of a shot');
      ok(!!h && near(Math.hypot(h.x - 64, h.y - 100), RK.SHOT * h.t, 1e-6), 'the shot starts at the ship and flies at its speed');
    });
    const n = f(); put(n, 2, 34, 100, 0, 0); put(n, 2, 124, 100, 0, 0);    /* 30 to the left, 60 to the right */
    until(n, w => w.shots.length > 0, 1);
    ok(n.shots[0].vx < 0, 'it aims at the nearest rock');
    const m = f(); put(m, 2, 124, 100, 0, 0); put(m, 2, 34, 100, 0, 0);
    until(m, w => w.shots.length > 0, 1);
    ok(m.shots[0].vx < 0, 'the nearest, whatever the order of the rocks');
    const ld = f(); put(ld, 2, 124, 100, 0, 40);
    until(ld, w => w.shots.length > 0, 1);
    const hl = ld.shots[0];
    ok(hl.vy / hl.vx > 0.3 && hl.vy / hl.vx < 0.7, 'it leads a rock that moves across (' + (hl.vy / hl.vx).toFixed(2) + ')');
    const lh = f(); put(lh, 2, 124, 100, 0, 40);
    ok(until(lh, w => count(w, 'split') > 0, 1.5), 'and so it hits it');
    const ed = f(); ed.ship.x = 4; put(ed, 2, 100, 100, 0, 0);          /* 32 away across the left edge */
    until(ed, w => w.shots.length > 0, 1);
    ok(ed.shots[0].vx < 0 && Math.abs(ed.shots[0].vy) < 1e-6, 'it aims across the edge of the field');
    ok(until(ed, w => count(w, 'split') > 0, 1.5), 'and the shot comes in on the other side and hits');
    const ov = f(); ov.ship.inv = 99; put(ov, 2, 64, 100, 0, 0);          /* a rock exactly on the ship: no direction to aim in */
    run(ov, 0.4);
    ok(finite(ov) && count(ov, 'shot') === 1 && count(ov, 'split') === 1 && ov.rocks.length === 2, 'a rock right on the ship is shot at without a broken number');
    const life = f(); put(life, 2, 114, 100, 0, 0);
    until(life, w => w.shots.length > 0, 1);
    life.rocks.length = 0;
    const born = life.shots[0].t;
    run(life, RK.LIFE - born - 0.1);
    ok(life.shots.length === 1, 'a shot flies for a while');
    run(life, 0.2);
    ok(life.shots.length === 0, 'and then it is gone');
  }
  {
    /* the rate: one shot each RK.FIRE seconds, however many rocks there are */
    const s = fresh(0, 2); s.gap = 1e9;
    for (let i = 0; i < 40; i++) put(s, 1, 64 + 35 * Math.cos(i * Math.PI / 20), 100 + 35 * Math.sin(i * Math.PI / 20), 0, 0);
    run(s, 3);
    const want = Math.floor((3 - 0.2) / RK.FIRE) + 1, got = count(s, 'shot');
    ok(got >= want - 1 && got <= want + 1 && RK.FIRE > 0.15 && RK.FIRE < 0.8, 'one shot every ' + RK.FIRE + ' seconds: ' + got + ' in three seconds (about ' + want + ')');
    ok(s.score === RK.POINTS[1] * got || s.score >= RK.POINTS[1] * (got - 1), 'each shot found its small rock');
    /* few shots in the air at once */
    const f = RK.FIRE; RK.FIRE = 0.01;
    const q = fresh(0, 2); q.gap = 1e9;
    for (let i = 0; i < 21; i++) put(q, 1, 54 + i, 22, 0, 0);          /* 78 away, so every shot is still flying for the first 0.6 seconds */
    run(q, 0.6);
    RK.FIRE = f;
    ok(q.shots.length === RK.MAXSHOTS && RK.MAXSHOTS >= 4 && RK.MAXSHOTS <= 10, 'at most ' + RK.MAXSHOTS + ' shots in the air');
  }
  {
    /* a shot that comes in from the other side of the field */
    const s = bare(0); put(s, 2, 126, 100, 0, 0); shotAt(s, 1, 100);
    RK.step(s, T, still);
    ok(count(s, 'split') === 1 && s.shots.length === 0, 'a shot just inside the left edge hits a rock just inside the right edge');
    const t = bare(0); put(t, 2, 64, 174, 0, 0); shotAt(t, 64, 1);
    RK.step(t, T, still);
    ok(count(t, 'split') === 1 && t.shots.length === 0, 'and the same at the top and the bottom');
  }

  /* ---------- breaking rocks ---------- */
  {
    for (const size of [3, 2, 1]) {
      const s = bare(1), r = put(s, size, 30, 40, 0, 0);
      put(s, 3, 110, 150, 0, 0);               /* a bystander far away, so the field is never empty (an empty field would add the bonus) */
      shotAt(s, 30, 40);
      RK.step(s, T, still);
      const lo = RK.SPEED[size - 1] ? RK.SPEED[size - 1][0] * RK.LEVELS[1].spd - 1e-9 : 0, hi = RK.SPEED[size - 1] ? RK.SPEED[size - 1][1] * RK.LEVELS[1].spd + 1e-9 : 0;
      ok(s.shots.length === 0 && s.score === RK.POINTS[size], 'a rock of size ' + size + ' that is hit: the shot is used up and the points are those of its size');
      ok(s.bits.length === 1 && s.bits[0].x === 30 && s.bits[0].y === 40 && s.bits[0].size === size, 'the break is reported with its place and size');
      if (size > 1) {
        const p = s.rocks.filter(q => q.x === 30 && q.y === 40), a = p.map(q => ang(q.vx, q.vy));
        ok(p.length === 2 && p.every(q => q.size === size - 1 && q.r === RK.RADIUS[size - 1] && q.x === 30 && q.y === 40) && count(s, 'split') === 1 && count(s, 'kill') === 0, 'it breaks in two, one size smaller, where it was');
        ok(p.every(q => { const v = Math.hypot(q.vx, q.vy); return v >= lo && v <= hi; }), 'the pieces have the speeds of their size');
        ok(a[0] < -0.45 + 1e-9 && a[0] > -1.15 - 1e-9 && a[1] > 0.45 - 1e-9 && a[1] < 1.15 + 1e-9, 'one piece to each side of the way it was going (' + a.map(x => x.toFixed(2)).join(' and ') + ')');
      } else ok(s.rocks.length === 1 && s.rocks[0].x === 110 && count(s, 'kill') === 1 && count(s, 'split') === 0, 'a small rock is gone');
    }
    const s = bare(1); put(s, 3, 30, 40, 20, -30); shotAt(s, 30, 40);
    RK.step(s, T, still);
    const base = ang(20, -30), d = s.rocks.map(q => Math.atan2(Math.sin(ang(q.vx, q.vy) - base), Math.cos(ang(q.vx, q.vy) - base)));
    ok(s.rocks.length === 2 && d[0] < -0.45 + 1e-9 && d[0] > -1.15 - 1e-9 && d[1] > 0.45 - 1e-9 && d[1] < 1.15 + 1e-9, 'the pieces of a moving rock part either side of its way (' + d.map(x => x.toFixed(2)).join(' and ') + ')');
    /* where a shot has to be */
    const near1 = bare(1); put(near1, 3, 30, 40, 0, 0); shotAt(near1, 30 + RK.RADIUS[3] + RK.SHOT_R - 0.3, 40);
    RK.step(near1, T, still);
    ok(count(near1, 'split') === 1, 'a shot that touches the edge of a rock hits it');
    const far1 = bare(1); put(far1, 3, 30, 40, 0, 0); shotAt(far1, 30 + RK.RADIUS[3] + RK.SHOT_R + 0.3, 40);
    RK.step(far1, T, still);
    ok(count(far1, 'split') === 0 && far1.shots.length === 1 && far1.rocks.length === 1, 'a shot just past the edge misses');
    const diag = bare(1); put(diag, 2, 30, 40, 0, 0); const dd = (RK.RADIUS[2] + RK.SHOT_R) * 0.68; shotAt(diag, 30 + dd, 40 + dd);
    RK.step(diag, T, still);
    ok(count(diag, 'split') === 1, 'a shot diagonally inside the reach hits');
    const out = bare(1); put(out, 2, 30, 40, 0, 0); const dq = (RK.RADIUS[2] + RK.SHOT_R) * 0.78; shotAt(out, 30 + dq, 40 + dq);
    RK.step(out, T, still);
    ok(count(out, 'split') === 0, 'the reach is round: the corner of the square around a rock does not count');
    /* one shot, one rock */
    const two = bare(1); put(two, 3, 30, 40, 0, 0); put(two, 3, 30, 40, 0, 0); shotAt(two, 30, 40);
    RK.step(two, T, still);
    ok(count(two, 'split') === 1 && two.rocks.length === 3 && two.shots.length === 0, 'one shot breaks one rock, even where two lie on top of each other');
    const tw = bare(1); put(tw, 3, 30, 40, 0, 0); shotAt(tw, 30, 40); shotAt(tw, 30, 40);
    RK.step(tw, T, still);
    ok(count(tw, 'split') >= 1 && tw.score >= RK.POINTS[3], 'two shots can be spent in one step');
    const fl = bare(1), rr = put(fl, 2, 30, 40, 0, 0); rr.spin = 2; rr.ph = 0;
    run(fl, 0.5);
    ok(near(rr.ph, 1, 0.02), 'a rock turns as it goes');
    const mv = bare(1); put(mv, 2, 120, 10, 60, -30); run(mv, 1);
    ok(near(mv.rocks[0].x, 52, 0.01) && near(mv.rocks[0].y, 156, 0.01), 'a rock drifts out of the field and comes back in on the other side (' + mv.rocks[0].x.toFixed(2) + ', ' + mv.rocks[0].y.toFixed(2) + ')');
  }

  /* ---------- the ship is hit ---------- */
  {
    const th = RK.RADIUS[3] * RK.HIT + RK.SHIP_R;
    const s = bare(0); put(s, 3, 64 + th - 0.15, 100, 0, 0);
    RK.step(s, T, still);
    ok(s.lives === 2 && count(s, 'hit') === 1 && near(s.ship.inv, RK.LEVELS[0].safe, 1e-9) && !s.over, 'a rock that touches the ship costs a life and the ship is protected');
    ok(s.rocks.length === 2 && s.rocks.every(r => r.size === 2) && s.score === 0, 'the rock that hit breaks in two and gives no points');
    ok(s.bits.length === 1 && s.bits[0].size === 3, 'and its break is reported too');
    const m = bare(0); put(m, 3, 64 + th + 0.15, 100, 0, 0);
    RK.step(m, T, still);
    ok(m.lives === 3 && count(m, 'hit') === 0 && m.rocks.length === 1 && m.ship.inv === 0, 'just outside the reach: nothing');
    const th1 = RK.RADIUS[1] * RK.HIT + RK.SHIP_R;
    const a = bare(0); put(a, 1, 64, 100 - th1 + 0.15, 0, 0); RK.step(a, T, still);
    const b = bare(0); put(b, 1, 64, 100 - th1 - 0.15, 0, 0); RK.step(b, T, still);
    ok(a.lives === 2 && a.rocks.length === 0 && b.lives === 3 && b.rocks.length === 1, 'the reach depends on the size of the rock (small, from above)');
    const e1 = bare(0); e1.ship.x = 2; put(e1, 3, 126, 100, 0, 0); RK.step(e1, T, still);
    const e2 = bare(0); e2.ship.y = 2; put(e2, 3, 64, 174, 0, 0); RK.step(e2, T, still);
    ok(e1.lives === 2 && e2.lives === 2, 'a rock across the edge of the field touches the ship (left-right and top-bottom)');
    const q = bare(2); put(q, 3, 64, 100, 0, 0); RK.step(q, T, still);
    ok(q.lives === 2 && near(q.ship.inv, RK.LEVELS[2].safe, 1e-9) && RK.LEVELS[2].safe !== RK.LEVELS[0].safe, 'the time the ship is protected depends on the level');
    run(q, 0.5);
    put(q, 3, 64, 100, 0, 0);
    run(q, 0.3);
    ok(q.lives === 2 && q.ship.inv > 0, 'while the ship is protected nothing hurts it, even a rock right on it');
    run(q, RK.LEVELS[2].safe);
    ok(q.lives === 1 && count(q, 'hit') === 2, 'when the protection ends the rock that is still there hurts');
    const w = bare(0); w.ship.inv = 0.05; put(w, 3, 64, 100, 0, 0);
    run(w, 0.04);
    ok(w.lives === 3 && w.ship.inv > 0 && w.ship.inv < 0.05, 'the protection runs down with the time');
    run(w, 0.05);
    ok(w.lives === 2, 'and ends');
    const o = bare(0); o.lives = 1; put(o, 3, 64, 100, 0, 0);
    RK.step(o, T, still);
    ok(o.over && o.lives === 0 && count(o, 'hit') === 1 && count(o, 'over') === 1 && o.rocks.length === 1 && o.rocks[0].size === 3, 'the last life: the game is over, and the rock that did it is still there');
    const snap = JSON.stringify(o); run(o, 1); RK.step(o, 5, still);
    ok(JSON.stringify(o) === snap, 'nothing changes after the end');
    const p = bare(0); p.lives = 2; put(p, 3, 64, 100, 0, 0);
    RK.step(p, 3, still);
    ok(p.lives === 1 && !p.over && count(p, 'hit') === 1, 'a long step does not hit twice in a row');
    const z = bare(0); z.lives = 1; put(z, 3, 64, 100, 0, 0); put(z, 3, 64, 100, 0, 0);
    RK.step(z, 3, still);
    ok(z.over && z.lives === 0 && count(z, 'hit') === 1 && count(z, 'over') === 1, 'the end comes once, even in a long step');
  }

  /* ---------- waves ---------- */
  {
    const s = fresh(1, 6); s.ship.cd = 1e9;
    until(s, q => q.wave > 0, 2);
    ok(s.wave === 1 && s.rocks.length === RK.count(1, 1), 'wave 1');
    s.rocks.length = 0;
    RK.step(s, T, still);
    ok(count(s, 'clear') === 1 && s.score === RK.BONUS && !s.live, 'an empty field: the bonus, once');
    run(s, RK.GAP - 0.2);
    ok(s.rocks.length === 0 && s.wave === 1 && count(s, 'clear') === 1 && s.score === RK.BONUS, 'the next wave waits a little');
    run(s, 0.4);
    ok(s.wave === 2 && s.rocks.length === RK.count(2, 1) && count(s, 'wave') === 2 && s.live, 'then it comes with one more rock');
    ok(s.rocks.every(r => r.size === 3), 'and its rocks are large');
    const w = fresh(0, 8); w.ship.cd = 1e9;
    until(w, q => q.wave > 0, 2);
    shotAt(w, w.rocks[0].x, w.rocks[0].y);
    const before = w.score;
    RK.step(w, T, still);
    ok(w.score === before + RK.POINTS[3] && count(w, 'clear') === 0 && w.rocks.length > 1, 'the field is not clear while rocks are left');
  }

  /* ---------- steps of any size ---------- */
  {
    const s = bare(0), snap = JSON.stringify(s);
    [NaN, 'x', '0.5', null, undefined, {}, [], -1, 0, -1e9].forEach(v => RK.step(s, v, still));
    ok(JSON.stringify(s) === snap, 'a missing, broken, negative or zero step changes nothing');
    const a = bare(0), b = bare(0);
    put(a, 2, 90, 100, -30, 0); put(b, 2, 90, 100, -30, 0);
    RK.step(a, 100, { dx: 1, dy: 0 }); RK.step(b, 1, { dx: 1, dy: 0 });
    ok(near(a.t, 1, 1e-9) && near(a.ship.x, b.ship.x, 1e-9) && near(a.rocks[0].x, b.rocks[0].x, 1e-9), 'a huge step is one second');
    const c1 = bare(0), c2 = bare(0);
    put(c1, 2, 90, 100, -30, 0); put(c2, 2, 90, 100, -30, 0);
    RK.step(c1, 1, { dx: 1, dy: 0 }); for (let i = 0; i < 30; i++) RK.step(c2, 1 / 30, { dx: 1, dy: 0 });
    ok(near(c1.t, c2.t, 1e-6) && near(c1.ship.x, c2.ship.x, 1e-6) && near(c1.ship.vx, c2.ship.vx, 1e-6) && near(c1.rocks[0].x, c2.rocks[0].x, 1e-6), 'one long step is the same game as many short ones');
    const play = (seed, lv) => { const g = RK.create(seed, lv); for (let i = 0; i < 600; i++) RK.step(g, T, { dx: Math.sin(i / 40), dy: Math.cos(i / 55) }); return JSON.stringify(g); };
    ok(play(7, 1) === play(7, 1), 'same seed, same moves, same game');
    ok(play(7, 1) !== play(8, 1) && play(7, 1) !== play(7, 2), 'another seed or level, another game');
  }

  /* ---------- whatever happens, the numbers stay sane ---------- */
  {
    let seed = 12345; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const bad = [];
    for (let g = 0; g < 12; g++) {
      const s = RK.create(g + 1, g % 3);
      let prev = 0;
      for (let i = 0; i < 1800 && !s.over; i++) {
        const inp = i % 90 < 5 ? { dx: rnd() * 4 - 2, dy: rnd() * 4 - 2 } : (i % 90 < 40 ? { dx: Math.sin(i / 17), dy: Math.cos(i / 23) } : still);
        RK.step(s, rnd() < 0.2 ? rnd() * 0.5 : T, inp);
        const tag = 'game ' + g + ' step ' + i + ': ';
        if (!finite(s)) { bad.push(tag + 'a broken number'); break; }
        if (!inField(s)) { bad.push(tag + 'something outside the field'); break; }
        if (s.score < prev) { bad.push(tag + 'the score went down'); break; }
        prev = s.score;
        if (s.lives < 0 || s.lives > RK.LIVES || s.shots.length > RK.MAXSHOTS || s.rocks.length > 90) { bad.push(tag + 'lives ' + s.lives + ', shots ' + s.shots.length + ', rocks ' + s.rocks.length); break; }
        if (s.rocks.some(r => !(r.size === 1 || r.size === 2 || r.size === 3))) { bad.push(tag + 'a rock of a strange size'); break; }
        if (s.over !== (s.lives === 0)) { bad.push(tag + 'over and lives disagree'); break; }
      }
    }
    ok(bad.length === 0, 'twelve games with wild input and uneven steps: ' + bad.slice(0, 2).join('; '));
  }

  /* ---------- whole games ---------- */
  if (deep) {
    const a = bare(0), b = bare(0);
    RK.step(a, Infinity, still); RK.step(b, 1, still);
    ok(JSON.stringify(a) === JSON.stringify(b), 'an endless step is one second');
    /* a bot that keeps away from the nearest rock, and one that stands still */
    const dodge = s => {
      const sh = s.ship; let best = null, bd = 1e9;
      for (const r of s.rocks) { const dx = RK.delta(r.x, sh.x, RK.W), dy = RK.delta(r.y, sh.y, RK.H), d = Math.hypot(dx, dy) - r.r; if (d < bd) { bd = d; best = { dx, dy, d: Math.hypot(dx, dy) }; } }
      if (!best || bd > 26) return still;
      return { dx: -best.dx / best.d, dy: -best.dy / best.d };
    };
    const idle = () => still;
    const CAP = 150, SEEDS = [1, 2, 3, 4, 5];
    const game = (lv, sd, bot) => {
      const s = RK.create(sd, lv); let seen = 0, wrong = 0;
      while (!s.over && s.t < CAP) {
        RK.step(s, T, bot(s));
        if (s.wave !== seen) { seen = s.wave; if (s.rocks.length !== RK.count(s.wave, lv)) wrong++; }
      }
      return { t: s.t, wave: s.wave, score: s.score, alive: !s.over, wrong, ok: finite(s) && inField(s) };
    };
    const rows = (lv, bot) => SEEDS.map(sd => game(lv, sd, bot));
    const mean = (r, k) => r.reduce((x, y) => x + y[k], 0) / r.length;
    const still0 = rows(0, idle), still1 = rows(1, idle), still2 = rows(2, idle);
    const dg0 = rows(0, dodge), dg1 = rows(1, dodge), dg2 = rows(2, dodge);
    ok([still0, still1, still2, dg0, dg1, dg2].every(r => r.every(g => g.ok && g.wrong === 0)), 'in every game each wave has as many rocks as the count says, and the numbers stay sane');
    ok(still0.concat(still1, still2).every(g => !g.alive), 'a ship that does not move is always lost within ' + CAP + ' seconds');
    ok(mean(still0, 't') > mean(still1, 't') + 10 && mean(still1, 't') > mean(still2, 't') + 10, 'and sooner at the higher levels (' + [still0, still1, still2].map(r => mean(r, 't').toFixed(0)).join(', ') + ' seconds on average)');
    ok(dg0.filter(g => g.alive).length >= 4 && dg1.filter(g => g.alive).length >= 4, 'a ship that keeps away from rocks lasts at the first two levels');
    ok(dg2.filter(g => g.alive).length <= 3 && mean(dg2, 't') < mean(dg0, 't') - 10, 'and has a harder time at the third (' + mean(dg2, 't').toFixed(0) + ' seconds on average)');
    ok(mean(dg0, 'wave') >= 6 && mean(dg1, 'wave') >= 5 && mean(dg0, 'score') > mean(still0, 'score') * 1.5, 'the waves go on (' + mean(dg0, 'wave').toFixed(1) + ' waves) and keeping away pays more than standing still');
  }
  return c;
}

const BREAKS = [
  /* the numbers of the start */
  ['the level is not checked', 'function level(l) { return l === 1 || l === 2 ? l : 0; }', 'function level(l) { return l; }'],
  ['a game starts with one life', 'LIVES: 3,', 'LIVES: 1,'],
  ['no wave ever comes', 'gap: RK.FIRST', 'gap: 1e9'],
  ['the first wave comes at once', 'gap: RK.FIRST', 'gap: 0'],
  ['the ship starts somewhere else', 'ship: { x: RK.W / 2, y: 100,', 'ship: { x: RK.W / 2, y: 80,'],
  ['the clock does not run', 's.t += dt;', ''],
  ['the score is not the points', 'RK.score = function (s) { return s.score; };', 'RK.score = function (s) { return s.lives; };'],
  /* the field */
  ['wrap does not mend a negative', 'function wrap(v, p) { v = v % p; return v < 0 ? v + p : v; }', 'function wrap(v, p) { return v % p; }'],
  ['delta takes the long way', 'if (d > p / 2) d -= p; else if (d < -p / 2) d += p;', ''],
  ['delta mends one side only', 'else if (d < -p / 2) d += p;', ''],
  ['delta mends the other side only', 'if (d > p / 2) d -= p; else if', 'if (false) d -= p; else if'],
  /* how many rocks */
  ['the count does not grow', 'RK.LEVELS[level(lv)].base + Math.max(1, n) - 1', 'RK.LEVELS[level(lv)].base'],
  ['the count has no limit', 'return Math.min(RK.MAXN, RK.LEVELS[level(lv)].base + Math.max(1, n) - 1);', 'return RK.LEVELS[level(lv)].base + Math.max(1, n) - 1;'],
  ['the count ignores the level', 'RK.LEVELS[level(lv)].base', 'RK.LEVELS[0].base'],
  ['the count of wave 0 is wrong', 'Math.max(1, n) - 1', 'n - 1'],
  /* the rocks themselves */
  ['the speed ignores the level', 'L = RK.LEVELS[s.level]', 'L = RK.LEVELS[0]'],
  ['the speed ignores the size', 'var sp = RK.SPEED[size],', 'var sp = RK.SPEED[3],'],
  ['the speed does not grow', 'grow = 1 + RK.GROWTH * Math.min(Math.max(0, s.wave - 1), RK.MAXGROW)', 'grow = 1'],
  ['the growth has no limit', 'Math.min(Math.max(0, s.wave - 1), RK.MAXGROW)', 'Math.max(0, s.wave - 1)'],
  ['the growth starts a wave too early', 'Math.max(0, s.wave - 1)', 'Math.max(0, s.wave)'],
  ['all rocks fly to the right', 'vx: Math.cos(ang) * v, vy: Math.sin(ang) * v', 'vx: Math.abs(Math.cos(ang)) * v, vy: Math.sin(ang) * v'],
  ['all rocks are the same size', 'size: size, r: RK.RADIUS[size]', 'size: size, r: RK.RADIUS[3]'],
  ['rocks start in the middle of the field', 'if (s.rnd() < 0.5) { x = 0; y = e * RK.H; } else { x = e * RK.W; y = 0; }', 'x = e * RK.W; y = e * RK.H;'],
  ['rocks come from the left only', 'if (s.rnd() < 0.5) { x = 0; y = e * RK.H; }', 'if (true) { x = 0; y = e * RK.H; }'],
  ['a rock may start next to the ship', 'ok = Math.sqrt(dx * dx + dy * dy) >= RK.KEEP;', 'ok = true;'],
  ['the distance to the ship ignores the edge', 'dx = delta(x, sh.x, RK.W); dy = delta(y, sh.y, RK.H);\n        ok =', 'dx = x - sh.x; dy = y - sh.y;\n        ok ='],
  ['no place left: the rock stays where it is', 'if (!ok) {', 'if (false) {'],
  ['no place left: the rock goes onto the ship', 'x = wrap(sh.x + RK.W / 2, RK.W); y = wrap(sh.y + RK.H / 2, RK.H);', 'x = sh.x; y = sh.y;'],
  ['rocks do not move', 'rk.x = wrap(rk.x + rk.vx * dt, RK.W); rk.y = wrap(rk.y + rk.vy * dt, RK.H); rk.ph += rk.spin * dt;', 'rk.ph += rk.spin * dt;'],
  ['rocks leave the field', 'rk.x = wrap(rk.x + rk.vx * dt, RK.W);', 'rk.x = rk.x + rk.vx * dt;'],
  ['rocks wrap with the wrong height', 'rk.y = wrap(rk.y + rk.vy * dt, RK.H);', 'rk.y = wrap(rk.y + rk.vy * dt, RK.W);'],
  ['rocks do not turn', 'rk.ph += rk.spin * dt;', ''],
  /* the ship */
  ['the ship does not move', 'sh.x = wrap(sh.x + sh.vx * dt, RK.W); sh.y = wrap(sh.y + sh.vy * dt, RK.H);', ''],
  ['the ship does not follow the finger', 'sh.vx += (tx - sh.vx) * kk; sh.vy += (ty - sh.vy) * kk;', 'sh.vx = tx; sh.vy = ty;'],
  ['the ship does not slow down', 'sh.vx += (tx - sh.vx) * kk; sh.vy += (ty - sh.vy) * kk;', 'if (tx || ty) { sh.vx += (tx - sh.vx) * kk; sh.vy += (ty - sh.vy) * kk; }'],
  ['the ship is twice as fast', 'tx = inp.dx * RK.VMAX; ty = inp.dy * RK.VMAX;', 'tx = inp.dx * RK.VMAX * 2; ty = inp.dy * RK.VMAX * 2;'],
  ['the ship leaves the field', 'sh.x = wrap(sh.x + sh.vx * dt, RK.W);', 'sh.x = sh.x + sh.vx * dt;'],
  ['the ship wraps with the wrong height', 'sh.y = wrap(sh.y + sh.vy * dt, RK.H);', 'sh.y = wrap(sh.y + sh.vy * dt, RK.W);'],
  ['a diagonal is faster', 'if (m > 1) { dx /= m; dy /= m; }', ''],
  ['broken input is taken', "if (inp && typeof inp.dx === 'number' && isFinite(inp.dx)) dx = inp.dx;", 'if (inp) dx = inp.dx;'],
  ['a missing input fails', "if (inp && typeof inp.dy === 'number' && isFinite(inp.dy)) dy = inp.dy;", 'dy = inp.dy;'],
  /* the gun */
  ['the ship never fires', "if (a) { s.shots.push({ x: sh.x, y: sh.y, vx: a.x * RK.SHOT, vy: a.y * RK.SHOT, t: 0 }); sh.cd = RK.FIRE; s.ev.push('shot'); }", ''],
  ['the gun has no rest', "sh.cd = RK.FIRE; s.ev.push('shot');", "s.ev.push('shot');"],
  ['the gun does not run down', 'if (sh.cd > 0) sh.cd -= dt;', ''],
  ['a shot is not announced', "sh.cd = RK.FIRE; s.ev.push('shot');", 'sh.cd = RK.FIRE;'],
  ['any number of shots', 'if (sh.cd <= 0 && s.shots.length < RK.MAXSHOTS) {', 'if (sh.cd <= 0) {'],
  ['shots fly the wrong way', 'vx: a.x * RK.SHOT, vy: a.y * RK.SHOT', 'vx: -a.x * RK.SHOT, vy: -a.y * RK.SHOT'],
  ['shots are slow', 'vx: a.x * RK.SHOT, vy: a.y * RK.SHOT', 'vx: a.x * RK.SHOT * 0.5, vy: a.y * RK.SHOT * 0.5'],
  ['shots start away from the ship', 'x: sh.x, y: sh.y, vx:', 'x: sh.x + 5, y: sh.y, vx:'],
  ['shots live for ever', 'if (sd.t >= RK.LIFE) s.shots.splice(k, 1);', ''],
  ['shots do not age', 'sd = s.shots[k]; sd.t += dt;', 'sd = s.shots[k];'],
  ['shots do not move', 'sd.x = wrap(sd.x + sd.vx * dt, RK.W); sd.y = wrap(sd.y + sd.vy * dt, RK.H);', ''],
  ['shots stop at the edge', 'sd.x = wrap(sd.x + sd.vx * dt, RK.W);', 'sd.x = sd.x + sd.vx * dt;'],
  ['it shoots at what is out of reach', 'd <= RK.RANGE + rk.r && d < bd', 'd < bd'],
  ['it shoots at the farthest', 'if (d <= RK.RANGE + rk.r && d < bd) {', 'if (d <= RK.RANGE + rk.r && (best === null || d > bd)) {'],
  ['it does not lead', 'ax = best.dx + best.rk.vx * tt; ay = best.dy + best.rk.vy * tt;', 'ax = best.dx; ay = best.dy;'],
  ['it aims past the edge', 'rk = s.rocks[i]; dx = delta(rk.x, sh.x, RK.W); dy = delta(rk.y, sh.y, RK.H); d = Math.sqrt(dx * dx + dy * dy);', 'rk = s.rocks[i]; dx = rk.x - sh.x; dy = rk.y - sh.y; d = Math.sqrt(dx * dx + dy * dy);'],
  ['no aim at a rock right on the ship', 'return m > 0 ? { x: ax / m, y: ay / m } : { x: 0, y: -1 };', 'return { x: ax / m, y: ay / m };'],
  /* breaking rocks */
  ['shots break nothing', 'if (dx * dx + dy * dy <= (rk.r + RK.SHOT_R) * (rk.r + RK.SHOT_R)) {', 'if (false) {'],
  ['a shot has to hit the middle', '<= (rk.r + RK.SHOT_R) * (rk.r + RK.SHOT_R)', '<= RK.SHOT_R * RK.SHOT_R'],
  ['a shot is too big', '(rk.r + RK.SHOT_R) * (rk.r + RK.SHOT_R)', '(rk.r + RK.SHOT_R + 3) * (rk.r + RK.SHOT_R + 3)'],
  ['the reach is a box, not a circle', 'dx * dx + dy * dy <= (rk.r + RK.SHOT_R) * (rk.r + RK.SHOT_R)', 'Math.abs(dx) <= rk.r + RK.SHOT_R && Math.abs(dy) <= rk.r + RK.SHOT_R'],
  ['a shot misses across the left and right edge', 'dx = delta(sd.x, rk.x, RK.W); dy = delta(sd.y, rk.y, RK.H);', 'dx = sd.x - rk.x; dy = delta(sd.y, rk.y, RK.H);'],
  ['a shot misses across the top and bottom edge', 'dx = delta(sd.x, rk.x, RK.W); dy = delta(sd.y, rk.y, RK.H);', 'dx = delta(sd.x, rk.x, RK.W); dy = sd.y - rk.y;'],
  ['a shot is not used up', 's.shots.splice(k, 1); crack(s, j); break;', 'crack(s, j); break;'],
  ['a shot breaks many rocks', 'crack(s, j); break; }', 'crack(s, j); }'],
  ['a break is not reported', 's.bits.push({ x: rk.x, y: rk.y, size: rk.size });', ''],
  ['a break is reported in the wrong place', 's.bits.push({ x: rk.x, y: rk.y, size: rk.size });', 's.bits.push({ x: 0, y: 0, size: rk.size });'],
  ['a break is reported with the wrong size', 's.bits.push({ x: rk.x, y: rk.y, size: rk.size });', 's.bits.push({ x: rk.x, y: rk.y, size: 1 });'],
  ['a hit rock does not split', 'if (rk.size > 1) {', 'if (false) {'],
  ['a small rock splits too', 'if (rk.size > 1) {', 'if (rk.size > 0) {'],
  ['only one piece', 'for (i = 0; i < 2; i++) {\n        a = base', 'for (i = 0; i < 1; i++) {\n        a = base'],
  ['three pieces', 'for (i = 0; i < 2; i++) {\n        a = base', 'for (i = 0; i < 3; i++) {\n        a = base'],
  ['the pieces are as big as the rock', 'c = RK.rock(s, rk.size - 1, rk.x, rk.y, a);', 'c = RK.rock(s, rk.size, rk.x, rk.y, a);'],
  ['the pieces start elsewhere', 'c = RK.rock(s, rk.size - 1, rk.x, rk.y, a);', 'c = RK.rock(s, rk.size - 1, 0, 0, a);'],
  ['both pieces fly the same way', 'a = base + (i ? 1 : -1) * (0.45 + s.rnd() * 0.7);', 'a = base + (0.45 + s.rnd() * 0.7);'],
  ['the pieces fly any way', 'a = base + (i ? 1 : -1) * (0.45 + s.rnd() * 0.7);', 'a = s.rnd() * 6.283;'],
  ['the pieces fly straight on', '(0.45 + s.rnd() * 0.7)', '0'],
  ['the pieces fly too wide', '(0.45 + s.rnd() * 0.7)', '(0.45 + s.rnd() * 1.7)'],
  ['a rock is worth nothing', 'if (!free) s.score += RK.POINTS[rk.size];', ''],
  ['a rock is worth the wrong points', 's.score += RK.POINTS[rk.size];', 's.score += RK.POINTS[1];'],
  ['a split is not announced', "s.ev.push('split');", ''],
  ['a kill is not announced', "} else s.ev.push('kill');", '}'],
  /* the ship is hit */
  ['a rock does not hurt', 'if (dx * dx + dy * dy < d * d) hit = j;', 'if (false) hit = j;'],
  ['a hit costs no life', "s.lives--; s.ev.push('hit');", "s.ev.push('hit');"],
  ['a hit is not announced', "s.lives--; s.ev.push('hit');", 's.lives--;'],
  ['no protection after a hit', 'sh.inv = RK.LEVELS[s.level].safe;', ''],
  ['the protection ignores the level', 'sh.inv = RK.LEVELS[s.level].safe;', 'sh.inv = RK.LEVELS[0].safe;'],
  ['the protection never ends', 'if (sh.inv > 0) sh.inv -= dt;', ''],
  ['the protection protects nothing', 'if (sh.inv <= 0) {\n      hit = -1;', 'if (true) {\n      hit = -1;'],
  ['the rock that hit stays', 'crack(s, hit, true);', ''],
  ['the rock that hit pays', 'crack(s, hit, true);', 'crack(s, hit, false);'],
  ['the hit box is too big', 'd = rk.r * RK.HIT + RK.SHIP_R;', 'd = rk.r + RK.SHIP_R;'],
  ['the hit box is too small', 'd = rk.r * RK.HIT + RK.SHIP_R;', 'd = rk.r * RK.HIT;'],
  ['the hit box ignores the size', 'd = rk.r * RK.HIT + RK.SHIP_R;', 'd = RK.RADIUS[3] * RK.HIT + RK.SHIP_R;'],
  ['a hit is missed across the left and right edge', 'rk = s.rocks[j]; dx = delta(rk.x, sh.x, RK.W); dy = delta(rk.y, sh.y, RK.H); d = rk.r * RK.HIT', 'rk = s.rocks[j]; dx = rk.x - sh.x; dy = delta(rk.y, sh.y, RK.H); d = rk.r * RK.HIT'],
  ['a hit is missed across the top and bottom edge', 'rk = s.rocks[j]; dx = delta(rk.x, sh.x, RK.W); dy = delta(rk.y, sh.y, RK.H); d = rk.r * RK.HIT', 'rk = s.rocks[j]; dx = delta(rk.x, sh.x, RK.W); dy = rk.y - sh.y; d = rk.r * RK.HIT'],
  ['no end at no lives', "if (s.lives <= 0) { s.over = true; s.ev.push('over'); return; }", "if (s.lives < 0) { s.over = true; s.ev.push('over'); return; }"],
  ['the end is not announced', "s.over = true; s.ev.push('over'); return;", 's.over = true; return;'],
  ['the end does not stop the step', "s.over = true; s.ev.push('over'); return; }", "s.over = true; s.ev.push('over'); }"],
  ['the game goes on after the end', 'while (dt > 0 && !s.over) {', 'while (dt > 0) {'],
  /* waves */
  ['no bonus for a wave', "s.score += RK.BONUS; s.ev.push('clear');", "s.ev.push('clear');"],
  ['a clear field is not noticed', 's.live = false; s.gap = RK.GAP;', 's.gap = RK.GAP;'],
  ['a wave is never live', 's.live = true;', ''],
  ['the next wave comes at once', 's.gap = RK.GAP; s.score', 's.gap = 0; s.score'],
  ['the waiting does not run', 's.gap -= dt;', ''],
  ['the wave is not counted', 's.wave++; spawn(s);', 'spawn(s);'],
  ['a wave is not announced', "spawn(s); s.ev.push('wave');", 'spawn(s);'],
  /* steps */
  ['a broken step is taken', "if (typeof dt !== 'number') return;", ''],
  ['a huge step is not limited', 'if (dt > 1) dt = 1;', ''],
  ['a long step is not cut up', 'd = Math.min(dt, 1 / 30);', 'd = dt;']
];

const n = S.run(battery, BREAKS, 60);
S.purity();
S.end();
