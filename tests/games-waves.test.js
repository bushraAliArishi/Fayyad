/* node tests/games-waves.test.js: the rules of «الموجات» (the wave shooter) in assets/www/games-waves-core.js.
   1) the real file: the start, the ship (keys and a finger), the volleys and the double shot, the plan of every wave, the four kinds of shape (how they move and fire), what a shot does,
      what a hit does (lives, the safe moment, the end), the pickups, clearing a wave and the boss waves, the three levels, and whole games played by bots with the invariants checked
      after every step
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-waves-core.js', 'waves');

function battery(L, deep) {
  const c = S.counter(), ok = c.ok, near = c.near, G = L.G, WV = G.waves, T = 1 / 60;
  const fresh = (lv, seed) => WV.create(seed === undefined ? 5 : seed, lv || 0);
  const run = (s, secs, inp) => { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) WV.step(s, T, inp); };
  /* no wave comes and the ship does not fire */
  const quiet = s => { s.gap = 1e9; s.ship.cd = 1e9; s.ev = []; return s; };
  const count = (s, e) => s.ev.filter(x => x === e).length;
  const P = n => WV.plan(n, G.rng(11));

  /* ---------- the start ---------- */
  {
    const s = fresh(0);
    ok(s.lives === 3 && s.wave === 0 && s.score === 0 && !s.over && s.ship.x === 59 && s.ship.y === 160 && s.ship.w === 9, 'a new game: three lives, no wave yet, no score, the ship in the middle at the bottom');
    ok(s.foes.length === 0 && s.shots.length === 0 && s.eshots.length === 0 && s.picks.length === 0 && s.ev.length === 0 && s.ship.inv === 0 && s.ship.dbl === 0, 'nothing on the field, no safe moment, no double shot');
    ok(s.gap === 0.8, 'the first wave comes after 0.8 seconds');
    ok([5, -1, 1.5, '1', null, undefined, NaN].every(l => WV.create(3, l).level === 0), 'any other level is 0');
    ok(!!WV.create(undefined, 0) && !!WV.create(NaN, 1) && !!WV.create(-5, 2) && !!WV.create(2 ** 40, 0), 'a missing, broken, negative or huge seed still gives a game');
    const lv = WV.LEVELS;
    ok(lv.length === 3 && lv[0].spd < lv[1].spd && lv[1].spd < lv[2].spd && lv[0].fire > lv[1].fire && lv[1].fire > lv[2].fire && lv[0].hp <= lv[1].hp && lv[1].hp < lv[2].hp, 'the three levels: faster, quicker to fire and tougher one after the other');
  }

  /* ---------- the ship ---------- */
  {
    const s = quiet(fresh(0)), x0 = s.ship.x;
    run(s, 0.5, { dir: 1 });
    ok(near(s.ship.x - x0, 39, 0.01), 'the arrow keys move it 78 pixels a second (39 in half a second)');
    run(s, 0.5, { dir: -1 });
    ok(near(s.ship.x, x0, 0.01), 'and back');
    run(s, 3, { dir: 1 });
    ok(s.ship.x === 119, 'it stops at the right edge');
    run(s, 3, { dir: -1 });
    ok(s.ship.x === 0, 'and at the left edge');
    run(s, 0.1, { aim: 100 });
    ok(near(s.ship.x, 17, 0.05), 'a finger pulls it at most 170 pixels a second (17 in a tenth of a second)');
    run(s, 2, { aim: 100 });
    ok(near(s.ship.x + 4.5, 100, 1e-6), 'and it stops with its middle under the finger');
    run(s, 1, { aim: -50 });
    ok(s.ship.x === 0, 'a finger far to the left leaves it at the edge');
    run(s, 1, { aim: 500 });
    ok(s.ship.x === 119, 'and far to the right at the other edge');
    run(s, 0.1, { aim: 10, dir: 1 });
    ok(s.ship.x < 119, 'a finger wins over a key');
    const k = s.ship.x;
    run(s, 0.5, { aim: NaN, dir: 0 });
    ok(s.ship.x === k, 'a broken aim and no direction leave it where it is');
    run(s, 0.1, { aim: NaN, dir: -1 });
    ok(s.ship.x < k, 'a broken aim is ignored and the key is used');
    const k2 = s.ship.x;
    run(s, 0.5, null); run(s, 0.5, {}); run(s, 0.5, { dir: 5 }); run(s, 0.5, { aim: null, dir: 0.5 });
    ok(s.ship.x === k2, 'no input, an empty input, another number or an aim that is null: it stays');
  }

  /* ---------- the shots of the ship ---------- */
  {
    const s = fresh(0); s.gap = 1e9;
    run(s, 1, null);
    ok(count(s, 'shot') === 4, 'one volley soon after the start and then one every 0.26 seconds: 4 in the first second');
    ok(s.shots.length === 4 && s.shots.every(b => b.x === 62), 'a single shot leaves from the middle of the ship');
    const t = quiet(fresh(0));
    t.shots.push({ x: 10, y: 100 });
    run(t, 0.2, null);
    ok(near(t.shots[0].y, 70, 0.01), 'a shot goes up 150 pixels a second');
    t.shots = [{ x: 10, y: -3 }];
    run(t, 0.2, null);
    ok(t.shots.length === 0, 'and is gone when it has left the top of the field');
    const d = fresh(0); d.gap = 1e9; d.ship.dbl = 5; d.ship.x = 40;
    run(d, 0.2, null);
    ok(d.shots.length === 2 && d.shots[0].x === 41 && d.shots[1].x === 46 && count(d, 'shot') === 1, 'a double shot is two shots from the two sides of the ship, with one sound');
    const e = fresh(0); e.gap = 1e9; e.ship.dbl = 1;
    run(e, 1.3, null);
    run(e, 0.6, null);
    ok(e.ship.dbl < 0 && count(e, 'shot') >= 5, 'the double shot ends after its time');
    const f = fresh(0); f.gap = 1e9; f.ship.x = 20; f.ship.dbl = 0; f.ship.cd = 0.01;
    run(f, 0.1, null);
    ok(f.shots.length === 1, 'when it has ended the volleys are single again');
  }

  /* ---------- the plan of a wave ---------- */
  {
    const p1 = P(1), p2 = P(2), p3 = P(3);
    ok(p1.length === 6 && p1.every(e => e.k === 'drifter') && near(p1[0].t, 0.3) && near(p1[1].t - p1[0].t, 0.9), 'wave 1: six drifters, 0.9 seconds apart');
    ok(p2.length === 8 && p2.map(e => e.k).join() === 'drifter,drifter,diver,drifter,drifter,diver,drifter,drifter', 'wave 2: eight, and every third is a diver');
    ok(p3.length === 10 && p3.map(e => e.k).join() === 'drifter,drifter,diver,drifter,shield,diver,drifter,drifter,diver,shield', 'wave 3: ten, with shields (every fifth) and divers (every third)');
    ok(P(4).length === 12 && P(7).length === 16 && P(9).length === 16, 'twelve in wave 4 and never more than sixteen');
    const gaps = n => { const p = P(n); return p[1].t - p[0].t; };
    ok(near(gaps(2), 0.85) && near(gaps(8), 0.55) && near(gaps(9), 0.5) && near(gaps(19), 0.45) && near(gaps(24), 0.45), 'the time between two grows shorter, down to 0.45 seconds');
    const b5 = P(5), b10 = P(10), b40 = P(40);
    ok(b5.length === 4 && b5[0].k === 'boss' && near(b5[0].t, 0.5) && b5[0].x === 52 && b5.slice(1).every(e => e.k === 'drifter'), 'wave 5 is a boss in the middle, then three drifters');
    ok(near(b5[1].t, 3) && near(b5[2].t - b5[1].t, 3.2), 'the helpers of a boss come every 3.2 seconds from the third second');
    ok(b10.length === 5 && b40.length === 9, 'the next boss has one more helper each time, and never more than eight');
    let inside = true, sorted = true;
    for (let n = 1; n <= 40; n++) for (let sd = 1; sd <= 12; sd++) { const p = WV.plan(n, G.rng(sd)); p.forEach((e, i) => { const w = WV.SIZE[e.k][0]; if (e.x < 4 || e.x + w > WV.W - 4) inside = false; if (i && p[i].t < p[i - 1].t) sorted = false; }); }
    ok(inside, 'every shape comes in inside the field, 4 pixels from the sides at the most');
    ok(sorted, 'and the plan is in the order of the time');
    ok(JSON.stringify(WV.plan(3, G.rng(4))) === JSON.stringify(WV.plan(3, G.rng(4))) && JSON.stringify(WV.plan(3, G.rng(4))) !== JSON.stringify(WV.plan(3, G.rng(5))), 'the same seed gives the same plan, another seed another one');
    const xs = {}; for (let sd = 1; sd < 30; sd++) WV.plan(1, G.rng(sd)).forEach(e => { xs[e.x] = 1; });
    ok(Object.keys(xs).length > 40, 'the places are spread over the field');
  }

  /* ---------- the shapes ---------- */
  {
    const s = quiet(fresh(1)); s.ship.inv = 1e9;
    const f = WV.spawn(s, 'drifter', 50); f.ph = 0;
    ok(f.hp === 1 && f.w === 7 && f.h === 7 && f.y === -7 && f.x === 50, 'a drifter is 7 x 7 with one hit and comes in above the top');
    run(s, 1, null);
    ok(near(f.y, 7, 0.5), 'it comes down 14 pixels a second');
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < 300; i++) { WV.step(s, T, null); lo = Math.min(lo, f.x); hi = Math.max(hi, f.x); }
    ok(lo >= 35.99 && hi <= 64.01 && hi - lo > 20, 'and swings from side to side, up to 14 pixels each way');
    const easy = quiet(fresh(0)), hard = quiet(fresh(2)); easy.ship.inv = hard.ship.inv = 1e9;
    const fe = WV.spawn(easy, 'drifter', 50), fh = WV.spawn(hard, 'drifter', 50);
    run(easy, 1, null); run(hard, 1, null);
    ok(near(fe.y, -7 + 14 * 0.85, 0.5) && near(fh.y, -7 + 14 * 1.2, 0.5), 'the level changes how fast it comes down');
    const sh = quiet(fresh(1)); sh.ship.inv = 1e9;
    const g = WV.spawn(sh, 'shield', 50); g.ph = 0;
    ok(g.hp === 3 && g.max === 3 && g.w === 9 && g.h === 8, 'a shield is 9 x 8 and takes three hits');
    run(sh, 1, null);
    ok(near(g.y, -8 + 8, 0.3), 'it comes down 8 pixels a second');
    lo = 1e9; hi = -1e9;
    for (let i = 0; i < 400; i++) { WV.step(sh, T, null); lo = Math.min(lo, g.x); hi = Math.max(hi, g.x); }
    ok(lo >= 39.99 && hi <= 60.01 && hi - lo > 12, 'and swings 10 pixels each way, slower');
    const sh2 = quiet(fresh(0)); sh2.ship.inv = 1e9;
    const sh3 = quiet(fresh(2)); sh3.ship.inv = 1e9;
    const g2 = WV.spawn(sh2, 'shield', 50), g3 = WV.spawn(sh3, 'shield', 50);
    run(sh2, 1, null); run(sh3, 1, null);
    ok(g2.hp === 3 && g3.hp === 4 && g3.max === 4, 'at the hard level a shield takes four hits');
    ok(near(g2.y, -8 + 8 * 0.85, 0.3) && near(g3.y, -8 + 8 * 1.2, 0.3), 'and the level changes how fast it comes down');
    const fires = [];
    for (let lv = 0; lv < 3; lv++) { let lo2 = 1e9, hi2 = -1e9; for (let sd = 1; sd <= 40; sd++) { const q = fresh(lv, sd); const d = WV.spawn(q, 'drifter', 40); lo2 = Math.min(lo2, d.fire); hi2 = Math.max(hi2, d.fire); } fires.push([lo2, hi2]); }
    ok(fires[1][0] >= 2 && fires[1][1] <= 4.2 && fires[1][1] > 3.5, 'a drifter fires for the first time after 2 to 4.2 seconds');
    ok(near(fires[0][0], fires[1][0] * 1.4, 0.7) && fires[0][0] >= 2.8 && fires[0][1] <= 5.9 && fires[2][0] >= 1.5 && fires[2][1] <= 3.15, 'later at the easy level (times 1.4) and sooner at the hard level (times 0.75)');
    const dv = WV.spawn(quiet(fresh(1)), 'diver', 40);
    ok(dv.fire > 1e8 && dv.wait >= 0.9 && dv.wait <= 1.7 && dv.hp === 1, 'a diver never fires and hovers for 0.9 to 1.7 seconds');
    const sf = WV.spawn(quiet(fresh(1)), 'shield', 40);
    ok(sf.fire >= 1.6 && sf.fire <= 3.2, 'a shield fires after 1.6 to 3.2 seconds');
  }
  {
    /* the shots of a shape */
    const s = quiet(fresh(1)); s.ship.inv = 1e9;
    const f = WV.spawn(s, 'drifter', 50); f.fire = 0.01; f.y = -5; f.x0 = 50;
    run(s, 0.05, null);
    ok(s.eshots.length === 0, 'a shape above the top of the field does not fire');
    f.y = 30; f.fire = 0.01;
    run(s, 0.05, null);
    ok(s.eshots.length === 1 && s.eshots[0].vx === 0 && s.eshots[0].vy === 58, 'one on the field fires one shot straight down');
    const y0 = s.eshots[0].y;
    run(s, 1, null);
    ok(near(s.eshots[0].y - y0, 58, 0.5), 'at 58 pixels a second');
    s.foes = [];
    run(s, 4, null);
    ok(s.eshots.length === 0, 'and the shot is gone when it has left the bottom');
    const low = quiet(fresh(1)); low.ship.inv = 1e9;
    const lf = WV.spawn(low, 'drifter', 50); lf.y = 125; lf.fire = 0.01;
    run(low, 0.05, null);
    ok(low.eshots.length === 0, 'a shape near the bottom (below 120) does not fire');
    const b = quiet(fresh(1)); b.ship.inv = 1e9; b.wave = 5;
    const boss = WV.spawn(b, 'boss', 52);
    ok(boss.hp === 24 && boss.max === 24 && boss.w === 24 && boss.h === 12 && near(boss.fire, 1.3) && near(boss.vx, 26), 'the boss is 24 x 12, has 24 hits and a bar of that length, fires after 1.3 seconds and moves 26 a second');
    let guard = 0;
    while (!b.eshots.length && guard++ < 600) WV.step(b, T, null);
    ok(b.eshots.length === 3 && b.eshots.map(e => e.vx).sort((x, y) => x - y).join() === '-18,0,18' && b.eshots.every(e => e.vy === 58), 'the boss fires three shots at a time, one straight down and two slanting');
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < 60 * 30; i++) { WV.step(b, T, null); lo = Math.min(lo, boss.x); hi = Math.max(hi, boss.x); }
    ok(near(lo, 4, 0.5) && near(hi, 100, 0.5) && near(boss.y, 14, 0.001), 'it goes to and fro between 4 and 100 pixels (the field minus its width minus 4) at 14 pixels from the top');
    const b10 = quiet(fresh(2)); b10.wave = 10;
    ok(WV.spawn(b10, 'boss', 52).hp === 24 + 8 + 6 && WV.spawn((() => { const q = quiet(fresh(1)); q.wave = 15; return q; })(), 'boss', 52).hp === 40 && WV.spawn((() => { const q = quiet(fresh(0)); q.wave = 5; return q; })(), 'boss', 52).hp === 24, 'a later boss has 8 more hits each time, the hard level 6 more');
    ok(near(WV.spawn((() => { const q = quiet(fresh(0)); q.wave = 5; return q; })(), 'boss', 52).vx, 26 * 0.85) && near(WV.spawn((() => { const q = quiet(fresh(0)); q.wave = 5; return q; })(), 'boss', 52).fire, 1.3 * 1.4), 'the level changes how fast the boss moves and how often it fires');
  }
  {
    /* the diver */
    const s = quiet(fresh(1)); s.ship.inv = 1e9; s.ship.x = 100;
    const f = WV.spawn(s, 'diver', 10); f.wait = 1;
    run(s, 0.2, null);
    ok(f.st === 0 && near(f.y, 1, 0.3), 'a diver comes in at 40 pixels a second');
    run(s, 1.0, null);
    ok(f.st === 0 && f.y >= 10 && f.y < 11, 'and hovers at 10 pixels from the top');
    run(s, 0.6, null);
    ok(f.st === 1 && f.vx === 30 && f.x > 10, 'then dives, drifting towards where the ship is (at most 30 pixels a second)');
    const y1 = f.y; run(s, 0.5, null);
    ok(near(f.y - y1, 36, 0.5), 'at 72 pixels a second');
    run(s, 4, null);
    ok(s.foes.length === 0, 'and it is gone when it has passed the bottom');
    const t = quiet(fresh(1)); t.ship.inv = 1e9; t.ship.x = 0;
    const g = WV.spawn(t, 'diver', 100); g.wait = 0.01;
    run(t, 0.8, null);
    ok(g.st === 1 && g.vx === -30, 'a ship on the left is dived at to the left');
    const u = quiet(fresh(1)); u.ship.inv = 1e9; u.ship.x = 60;
    const h = WV.spawn(u, 'diver', 60 + 4.5 - 3.5); h.wait = 0.01;
    run(u, 0.8, null);
    ok(h.st === 1 && h.vx === 0, 'and straight down when it is right above');
    const d2 = quiet(fresh(0)); d2.ship.inv = 1e9; d2.ship.x = 60;
    const h2 = WV.spawn(d2, 'diver', 61); h2.wait = 0.01;
    run(d2, 0.7, null);
    const y2 = h2.y; run(d2, 0.5, null);
    ok(near(h2.y - y2, 72 * 0.85 * 0.5, 0.5), 'the level changes how fast it dives');
  }

  /* ---------- what a shot does ---------- */
  {
    const mk = () => { const s = quiet(fresh(1)); s.ship.x = 0; return s; };
    const hitAt = (s, f) => { s.shots.push({ x: f.x + 2, y: f.y + 5 }); };
    let s = mk(), f = WV.spawn(s, 'drifter', 60); f.y = 40; f.ph = 0; hitAt(s, f);
    WV.step(s, T, null);
    ok(s.foes.length === 0 && s.shots.length === 0 && s.score === 10 && count(s, 'kill') === 1, 'a shot that reaches a drifter destroys it and is gone: 10 points');
    s = mk(); f = WV.spawn(s, 'diver', 60); f.y = 40; hitAt(s, f);
    WV.step(s, T, null);
    ok(s.score === 20 && s.foes.length === 0, 'a diver is 20 points');
    s = mk(); f = WV.spawn(s, 'shield', 60); f.y = 40; f.ph = 0;
    hitAt(s, f); WV.step(s, T, null);
    ok(f.hp === 2 && s.foes.length === 1 && s.score === 0 && count(s, 'hurt') === 1 && f.flash > 0.05, 'a shield that is hit once is hurt, lights up and is not destroyed');
    hitAt(s, f); WV.step(s, T, null);
    ok(f.hp === 1 && s.score === 0, 'twice, still there');
    hitAt(s, f); WV.step(s, T, null);
    ok(s.foes.length === 0 && s.score === 40 && count(s, 'kill') === 1, 'three hits destroy it: 40 points');
    s = mk(); s.wave = 5; f = WV.spawn(s, 'boss', 52);
    for (let i = 0; i < 24; i++) { f.y = 14; s.shots.push({ x: f.x + 10, y: 20 }); WV.step(s, T, null); if (i < 23) ok(s.foes.length === 1 && s.score === 0, 'a boss is not destroyed by hit ' + (i + 1)); }
    ok(s.foes.length === 0 && s.score === 500 && count(s, 'bosskill') === 1 && count(s, 'kill') === 0 && s.picks.length === 0, 'the 24th hit destroys the boss: 500 points and its own sound');
    s = mk(); const a = WV.spawn(s, 'drifter', 60), b = WV.spawn(s, 'drifter', 60); a.y = b.y = 40; a.ph = b.ph = 0; hitAt(s, a);
    WV.step(s, T, null);
    ok(s.foes.length === 1 && s.score === 10 && s.shots.length === 0, 'a shot hits one shape only, even when two are on top of each other');
    s = mk(); f = WV.spawn(s, 'drifter', 60); f.y = 40; s.shots.push({ x: f.x + 20, y: f.y + 5 });
    WV.step(s, T, null);
    ok(s.foes.length === 1 && s.shots.length === 1, 'a shot beside a shape misses and goes on');
    s = mk(); f = WV.spawn(s, 'drifter', 60); f.y = 40; s.shots.push({ x: f.x + 2, y: f.y + 30 });
    WV.step(s, T, null);
    ok(s.foes.length === 1 && s.shots.length === 1, 'a shot below a shape misses too');
  }
  {
    /* the pickups */
    const trial = (kind, hp1, seeds) => {
      let n = 0;
      for (let k = 1; k <= seeds; k++) {
        const s = quiet(fresh(1)); s.ship.x = 0; s.rnd = G.rng(k);
        const f = WV.spawn(s, kind, 60); f.y = 40; f.ph = 0; if (hp1) f.hp = 1;
        s.shots.push({ x: f.x + 2, y: f.y + 5 });
        WV.step(s, T, null);
        n += s.picks.length;
      }
      return n;
    };
    const dr = trial('drifter', false, 400), dv = trial('diver', false, 400), sd = trial('shield', true, 400);
    ok(dr >= 24 && dr <= 60 && dv >= 24 && dv <= 60, 'a destroyed drifter or diver leaves a pickup about one time in ten (' + dr + ' and ' + dv + ' in 400)');
    ok(sd >= 80 && sd <= 160, 'a shield about three times in ten (' + sd + ' in 400)');
    let boss = 0;
    for (let k = 1; k <= 200; k++) { const s = quiet(fresh(1)); s.ship.x = 0; s.rnd = G.rng(k); s.wave = 5; const f = WV.spawn(s, 'boss', 52); f.hp = 1; f.y = 14; s.shots.push({ x: f.x + 10, y: 20 }); WV.step(s, T, null); boss += s.picks.length; }
    ok(boss === 0, 'a boss never leaves one');
    const s = quiet(fresh(1)); s.ship.x = 0; s.rnd = G.rng(3);
    let p = null;
    for (let k = 1; k < 200 && !p; k++) { const q = quiet(fresh(1)); q.ship.x = 0; q.rnd = G.rng(k); const f = WV.spawn(q, 'shield', 60); f.hp = 1; f.y = 40; f.ph = 0; q.shots.push({ x: f.x + 2, y: f.y + 5 }); WV.step(q, T, null); if (q.picks.length) p = q.picks[0]; }
    ok(p && p.w === 7 && p.h === 7 && p.x > 55 && p.x < 70 && p.y > 35 && p.y < 50, 'the pickup is 7 x 7 and appears where the shape was');
    const g = quiet(fresh(1)); g.ship.x = 40;
    g.picks.push({ x: 100, y: 20, w: 7, h: 7 });
    run(g, 1, null);
    ok(near(g.picks[0].y, 52, 0.6) && g.ship.dbl === 0, 'a pickup falls 32 pixels a second');
    run(g, 6, null);
    ok(g.picks.length === 0 && g.ship.dbl === 0, 'and is gone when it has left the bottom without being caught');
    const h = quiet(fresh(1)); h.ship.x = 40; h.picks.push({ x: 40, y: 158, w: 7, h: 7 });
    WV.step(h, T, null);
    ok(h.picks.length === 0 && h.ship.dbl === 9 && count(h, 'pick') === 1, 'the ship that catches it gets the double shot for 9 seconds');
    const i = quiet(fresh(1)); i.ship.x = 40; i.picks.push({ x: 70, y: 158, w: 7, h: 7 });
    WV.step(i, T, null);
    ok(i.picks.length === 1 && i.ship.dbl === 0, 'one beside the ship is not caught');
  }

  /* ---------- the hits on the ship ---------- */
  {
    const mk = () => { const s = quiet(fresh(1)); s.ship.x = 60; return s; };
    const shot = s => s.eshots.push({ x: 63, y: 160, vx: 0, vy: 58 });
    const s = mk(); s.ship.dbl = 5; s.eshots.push({ x: 10, y: 20, vx: 0, vy: 58 });
    shot(s);
    WV.step(s, T, null);
    ok(s.lives === 2 && s.ship.inv === WV.SAFE && s.ship.dbl === 0 && s.eshots.length === 0 && count(s, 'hit') === 1 && !s.over, 'a shot that hits the ship: one life less, safe for 1.6 seconds, no double shot, all the shots of the shapes gone');
    shot(s);
    run(s, 0.1, null);
    ok(s.lives === 2 && s.eshots.length === 1, 'while it is safe a shot goes through it and nothing is lost');
    s.eshots = [];
    run(s, 1.6, null);
    ok(s.ship.inv <= 0, 'the safe moment ends after 1.6 seconds');
    shot(s);
    WV.step(s, T, null);
    ok(s.lives === 1 && !s.over, 'and then it can be hit again');
    const keep = s.ship.inv;
    s.ship.inv = 0; shot(s);
    WV.step(s, T, null);
    ok(s.lives === 0 && s.over && count(s, 'over') === 1 && keep > 0, 'the third hit ends the game');
    const before = JSON.stringify(s);
    WV.step(s, 1, null); WV.step(s, T, { aim: 5 });
    ok(JSON.stringify(s) === before && s.lives === 0, 'after the end nothing changes');
    const m = mk(); m.eshots.push({ x: 75, y: 160, vx: 0, vy: 58 }); m.eshots.push({ x: 50, y: 160, vx: 0, vy: 58 }); m.eshots.push({ x: 63, y: 140, vx: 0, vy: 0 });
    WV.step(m, T, null);
    ok(m.lives === 3, 'shots beside or above the ship miss it');
    [[63, 165.9], [59, 161], [68, 161], [60, 156.5]].forEach(p => { const n = mk(); n.eshots.push({ x: p[0], y: p[1], vx: 0, vy: 0 }); WV.step(n, T, null); ok(n.lives === 2, 'the edges of the ship count: a shot at ' + p.join(', ') + ' that only touches it hits'); });
    [[57.9, 161], [69.1, 161], [63, 166.1], [63, 155.9]].forEach(p => { const n = mk(); n.eshots.push({ x: p[0], y: p[1], vx: 0, vy: 0 }); WV.step(n, T, null); ok(n.lives === 3, 'and a shot at ' + p.join(', ') + ' just beside it does not'); });
    const both = mk(); both.eshots.push({ x: 63, y: 160, vx: 0, vy: 0 }); const bf = WV.spawn(both, 'drifter', 60); bf.x = bf.x0 = 60; bf.y = 160; bf.ph = 0;
    WV.step(both, T, null);
    ok(both.lives === 2 && both.foes.length === 0 && count(both, 'crash') === 1, 'a shot and a crash in the same moment cost one life, and the shape is still destroyed');
    const k = mk(); const f = WV.spawn(k, 'drifter', 60); f.x = f.x0 = 60; f.y = 160; f.ph = 0;
    WV.step(k, T, null);
    ok(k.lives === 2 && k.foes.length === 0 && count(k, 'crash') === 1 && k.ship.inv === WV.SAFE, 'a shape that runs into the ship hits it and is destroyed (no points)');
    ok(k.score === 0, 'a crash gives no points');
    const q = mk(); q.ship.inv = 2; const f2 = WV.spawn(q, 'drifter', 60); f2.x = f2.x0 = 60; f2.y = 160; f2.ph = 0;
    WV.step(q, T, null);
    ok(q.lives === 3 && q.foes.length === 1 && count(q, 'crash') === 0, 'while the ship is safe a shape goes through it');
    const r = mk(); r.wave = 5; const bs = WV.spawn(r, 'boss', 52); bs.x = 56; bs.y = 154;
    WV.step(r, T, null);
    ok(r.lives === 2 && r.foes.length === 1 && count(r, 'crash') === 0, 'a boss that runs into the ship hits it and stays');
    const o = mk(); const f3 = WV.spawn(o, 'drifter', 20); f3.x = f3.x0 = 20; f3.y = 160;
    WV.step(o, T, null);
    ok(o.lives === 3 && o.foes.length === 1, 'a shape beside the ship does nothing');
  }

  /* ---------- the waves ---------- */
  {
    const s = fresh(1); s.ship.inv = 1e9;
    run(s, 0.7, null);
    ok(s.wave === 0 && count(s, 'wave') === 0 && s.foes.length === 0, 'nothing comes in the first 0.7 seconds');
    run(s, 0.2, null);
    ok(s.wave === 1 && count(s, 'wave') === 1 && count(s, 'boss') === 0 && s.q.length === 6, 'wave 1 starts at 0.8 seconds with its plan');
    run(s, 0.5, null);
    ok(s.q.length < 6 && s.foes.length + s.score / 10 >= 1, 'the first shape comes at 0.3 seconds into the wave');
    s.ship.cd = 1e9; s.shots = [];
    run(s, 7, null);
    ok(s.q.length === 0 && s.wave === 1, 'all six have come after about five seconds');
    s.q = []; s.foes = []; s.ev = [];
    const sc = s.score;
    run(s, 0.05, null);
    ok(count(s, 'clear') === 1 && s.score - sc === 50 && s.gap > 1.3 && s.gap <= 1.4, 'when nothing is left to come or to shoot the wave is cleared: 50 points times the number of the wave');
    run(s, 1.5, null);
    ok(s.wave === 2 && count(s, 'wave') === 1 && s.q.length === 8, 'and the next wave starts 1.4 seconds later');
    const u = fresh(1); u.ship.inv = 1e9; u.ship.cd = 1e9; u.wave = 2; u.gap = 0; u.q = []; u.foes = [];
    const g = WV.spawn(u, 'shield', 60); g.hp = 999; g.max = 999;
    run(u, 0.5, null);
    ok(count(u, 'clear') === 0 && u.score === 0, 'a wave is not cleared while a shape is still there');
    const v = fresh(1); v.ship.inv = 1e9; v.ship.cd = 1e9; v.wave = 2; v.gap = 0; v.q = [{ t: 99, k: 'drifter', x: 10 }]; v.foes = [];
    run(v, 0.5, null);
    ok(count(v, 'clear') === 0 && v.score === 0, 'or while one is still to come');
    const w = fresh(1); w.ship.inv = 1e9; w.ship.cd = 1e9; w.wave = 3; w.gap = 0; w.q = []; w.foes = [];
    run(w, 0.05, null);
    ok(w.score === 150, 'clearing wave 3 gives 150');
    const b = fresh(1); b.ship.inv = 1e9; b.ship.cd = 1e9; b.wave = 4; b.gap = 0.01;
    run(b, 0.1, null);
    ok(b.wave === 5 && count(b, 'boss') === 1 && count(b, 'wave') === 1 && b.q.length === 4 && b.q[0].k === 'boss', 'wave 5 announces the boss');
    run(b, 0.6, null);
    ok(b.foes.filter(f => f.k === 'boss').length === 1 && b.foes[0].hp === 24, 'and the boss comes at half a second');
  }

  /* ---------- the steps ---------- */
  {
    const a = quiet(fresh(1)), b = quiet(fresh(1));
    a.ship.inv = b.ship.inv = 1e9;
    WV.spawn(a, 'drifter', 50); WV.spawn(b, 'drifter', 50);
    a.foes[0].ph = b.foes[0].ph = 0;
    WV.step(a, 0.9, { dir: 1 });
    for (let i = 0; i < 54; i++) WV.step(b, 1 / 60, { dir: 1 });
    ok(near(a.ship.x, b.ship.x, 0.01) && near(a.foes[0].y, b.foes[0].y, 0.01) && near(a.foes[0].x, b.foes[0].x, 0.01), 'a long step gives the same as many short ones');
    const tun = quiet(fresh(1)); tun.ship.x = 0;
    const tf = WV.spawn(tun, 'diver', 60); tf.y = 40; tf.wait = 99; tun.shots.push({ x: tf.x + 2, y: 100 });
    WV.step(tun, 0.5, null);
    ok(tun.foes.length === 0 && tun.score === 20, 'a shot that would pass through a shape in one long step still hits it');
    const c0 = quiet(fresh(1)), snap = JSON.stringify(c0);
    [0, -1, NaN, Infinity, -Infinity, '1', null, undefined].forEach(d => WV.step(c0, d, { dir: 1 }));
    ok(JSON.stringify(c0) === snap, 'a step of 0, a negative one, a broken one, an endless one or a missing one changes nothing');
    const e = quiet(fresh(1)); e.ship.inv = 1e9;
    WV.step(e, 1e6, { dir: 1 });
    ok(near(e.t, 1, 1e-6), 'a huge step counts as one second');
    const f = fresh(1);
    WV.step(f, 0.5, null);
    ok(near(f.t, 0.5, 1e-9), 'the clock of the game adds up what was stepped');
    ok(WV.score(f) === f.score && WV.score({ score: 7 }) === 7, 'the score is the points');
  }

  /* ---------- whole games ---------- */
  const fine = s => {
    const sh = s.ship;
    if (!(sh.x >= 0 && sh.x <= WV.W - sh.w)) return 'the ship is outside the field';
    if (!(s.lives >= 0 && s.lives <= WV.LIVES) || s.over !== (s.lives === 0)) return 'the lives and the end do not agree';
    for (const f of s.foes) if (!(isFinite(f.x) && isFinite(f.y) && f.hp > 0 && f.hp <= f.max && f.y < WV.H && f.x >= 0 && f.x <= WV.W - f.w + 1e-9)) return 'a shape is wrong: ' + JSON.stringify([f.k, f.x, f.y, f.hp]);
    for (const b of s.shots.concat(s.eshots, s.picks)) if (!(isFinite(b.x) && isFinite(b.y))) return 'a shot or a pickup is broken';
    if (s.shots.length > 40 || s.eshots.length > 90 || s.foes.length > 30) return 'too many on the field';
    return '';
  };
  const bot = (s, how) => {
    const sh = s.ship; let aim = null, best = -1e9;
    if (how === 'passive') return null;
    for (const f of s.foes) if (f.y < sh.y && f.y > best) { best = f.y; aim = f.x + f.w / 2; }
    for (const p of s.picks) if (p.y > best - 30) aim = p.x + 3;
    if (how === 'dodge') {
      for (const b of s.eshots) if (b.y > sh.y - 34 && b.y < sh.y + 4 && Math.abs(b.x + 1 + b.vx * 0.3 - (sh.x + 4.5)) < 10) { const m = sh.x + 4.5; aim = b.x > m ? Math.max(4.5, m - 26) : Math.min(123.5, m + 26); break; }
      for (const f of s.foes) if (f.k === 'diver' && f.st === 1 && f.y > 40 && Math.abs(f.x + 3.5 + f.vx * 0.5 - (sh.x + 4.5)) < 14) aim = f.x > sh.x ? Math.max(4.5, sh.x - 24) : Math.min(123.5, sh.x + 30);
    }
    return aim === null ? null : { aim };
  };
  const play = (seed, lv, how, secs) => {
    const s = WV.create(seed, lv); let problem = '', last = 0, back = false;
    for (let i = 0; i < secs * 60 && !s.over; i++) {
      WV.step(s, T, bot(s, how));
      const p = fine(s); if (p && !problem) problem = p;
      if (s.score < last) back = true; last = s.score;
    }
    return { s, problem, back };
  };
  {
    const r = play(2, 1, 'dodge', 25);
    ok(r.problem === '' && !r.back && r.s.wave >= 1, 'a bot plays 25 seconds and the field stays sane after every step' + (r.problem ? ' (' + r.problem + ')' : ''));
    const q = play(3, 0, 'passive', 30);
    ok(q.problem === '' && !q.back, 'and so does a ship that never moves');
  }
  if (deep) {
    const longest = { passive: [0, 0, 0], dodge: [0, 0, 0] };
    let sane = true, mono = true, bossSeen = false, pickSeen = false;
    for (let lv = 0; lv < 3; lv++) for (const how of ['passive', 'dodge']) {
      let tt = 0, ww = 0;
      for (let sd = 1; sd <= 5; sd++) {
        const r = play(sd, lv, how, 300);
        if (r.problem) sane = false;
        if (r.back) mono = false;
        tt += r.s.t; ww += r.s.wave;
        if (r.s.wave >= 5) bossSeen = true;
        if (r.s.ev.indexOf('pick') >= 0) pickSeen = true;
        ok(r.s.over, 'a ' + how + ' game at level ' + lv + ' (seed ' + sd + ') ends before five minutes');
      }
      longest[how][lv] = tt / 5;
    }
    ok(sane && mono, 'in thirty whole games: the field is sane after every step and the score never goes down');
    ok(bossSeen, 'the bots reach the first boss');
    ok(longest.passive[0] > longest.passive[2] * 1.3, 'a ship that never moves lasts longer at the easy level than at the hard one (' + longest.passive.map(x => x.toFixed(0)).join('/') + ' seconds)');
    ok(longest.dodge[0] > longest.dodge[2] * 1.1, 'and so does a bot that dodges (' + longest.dodge.map(x => x.toFixed(0)).join('/') + ' seconds)');
    ok(longest.dodge[0] > 60 && longest.dodge[1] > 50, 'the easy and the medium level are not over in a minute');
    let pickups = 0, dbl = 0;
    for (let sd = 1; sd <= 5; sd++) { const s = WV.create(sd, 0); for (let i = 0; i < 60 * 120 && !s.over; i++) { WV.step(s, T, bot(s, 'dodge')); pickups += s.ev.filter(e => e === 'pick').length; s.ev = []; if (s.ship.dbl > 0) dbl++; } }
    ok(pickups > 0 && dbl > 0, 'pickups are caught and the double shot is used in whole games (' + pickups + ' caught)');
  }
  return c;
}

const BREAKS = [
  ['the ship goes past the edge', 'sh.x = clampX(sh.x + d, sh.w);', 'sh.x = sh.x + d;'],
  ['keys move at the wrong speed', 'd = inp.dir * WV.SPEED * dt;', 'd = inp.dir * 60 * dt;'],
  ['a finger pulls any distance at once', 'd = Math.max(-WV.REACH * dt, Math.min(WV.REACH * dt, to));', 'd = to;'],
  ['the aim is taken from the left of the ship', 'to = inp.aim - (sh.x + sh.w / 2);', 'to = inp.aim - sh.x;'],
  ['a broken aim is used', "typeof inp.aim === 'number' && inp.aim === inp.aim", "typeof inp.aim === 'number'"],
  ['any number is a direction', '(inp.dir === 1 || inp.dir === -1)', 'inp.dir'],
  ['the ship fires too slowly', 'sh.cd += WV.FIRE;', 'sh.cd += 0.5;'],
  ['the first volley comes late', 'inv: 0, dbl: 0, cd: 0.1 }', 'inv: 0, dbl: 0, cd: 0.5 }'],
  ['the double shot is a single shot', 'if (sh.dbl > 0) { s.shots.push({ x: sh.x + 1,', 'if (false) { s.shots.push({ x: sh.x + 1,'],
  ['the double shot never ends', 'if (sh.dbl > 0) sh.dbl -= dt;', ''],
  ['the shots are slow', 's.shots[i].y -= WV.SHOT * dt;', 's.shots[i].y -= 100 * dt;'],
  ['the shots are kept after they have left', 'if (b.y > -6) keep.push(b);', 'keep.push(b);'],
  ['a shot does no harm', 'f = s.foes[j]; f.hp--;', 'f = s.foes[j]; f.hp -= 0;'],
  ['a shot goes on after a hit', "s.ev.push('hurt'); }", "s.ev.push('hurt'); } keep.push(b);"],
  ['a shield has too little health', 'if (e.k === \'shield\') f.hp = f.max = 3 + L.hp;', 'if (e.k === \'shield\') f.hp = f.max = 1 + L.hp;'],
  ['the level does not toughen a shield', 'f.hp = f.max = 3 + L.hp;', 'f.hp = f.max = 3;'],
  ['a later boss is not tougher', '24 + 8 * (s.wave / WV.BOSS_EVERY - 1) + 6 * L.hp', '24 + 6 * L.hp'],
  ['the level does not toughen the boss', '24 + 8 * (s.wave / WV.BOSS_EVERY - 1) + 6 * L.hp', '24 + 8 * (s.wave / WV.BOSS_EVERY - 1)'],
  ['every shape is worth ten', 's.score += WV.POINTS[f.k];', 's.score += 10;'],
  ['a boss leaves a pickup', "if (f.k === 'boss') return;", ''],
  ['a shield is no better than a drifter for pickups', "chance = f.k === 'shield' ? WV.SHIELD_DROP : WV.DROP;", 'chance = WV.DROP;'],
  ['no pickups', 'if (s.rnd() < chance) s.picks.push(', 'if (false) s.picks.push('],
  ['a pickup gives the wrong time', 'sh.dbl = WV.DOUBLE;', 'sh.dbl = 3;'],
  ['pickups do not fall', 's.picks[i].y += WV.PICK_V * dt;', 's.picks[i].y += 0;'],
  ['pickups stay forever', 'else if (b.y < WV.H) keep.push(b);', 'else keep.push(b);'],
  ['a hit costs no life', 's.lives--; sh.inv = WV.SAFE;', 'sh.inv = WV.SAFE;'],
  ['no safe moment', 'sh.inv = WV.SAFE;', 'sh.inv = 0;'],
  ['the safe moment never ends', 'if (sh.inv > 0) sh.inv -= dt;', ''],
  ['the shots of the shapes stay after a hit', 'sh.dbl = 0; s.eshots = [];', 'sh.dbl = 0;'],
  ['a hit keeps the double shot', 's.lives--; sh.inv = WV.SAFE; sh.dbl = 0;', 's.lives--; sh.inv = WV.SAFE;'],
  ['the game does not end at no lives', 'if (s.lives <= 0) { s.over = true;', 'if (s.lives < 0) { s.over = true;'],
  ['a hit is taken while safe', 'if (sh.inv > 0 || s.over) return;', 'if (s.over) return;'],
  ['a shape runs through a safe ship and is destroyed', 'if (sh.inv <= 0 && !s.over) {', 'if (!s.over) {'],
  ['a crash does not destroy the shape', "if (f.k !== 'boss') { s.foes.splice(i, 1); s.ev.push('crash'); }", "if (f.k !== 'boss') { s.ev.push('crash'); }"],
  ['a boss is destroyed by a crash', "if (f.k !== 'boss') { s.foes.splice(i, 1);", 'if (true) { s.foes.splice(i, 1);'],
  ['a shot of a shape misses the ship', 'hit(s.eshots[i].x, s.eshots[i].y, 2, 4, sh.x, sh.y, sh.w, sh.h)', 'hit(s.eshots[i].x, s.eshots[i].y, 2, 4, sh.x + 3, sh.y, sh.w, sh.h)'],
  ['drifters come down too fast', 'f.y += 14 * L.spd * dt;', 'f.y += 20 * L.spd * dt;'],
  ['drifters swing too far', 'Math.sin(f.t * 1.8 + f.ph) * 14', 'Math.sin(f.t * 1.8 + f.ph) * 30'],
  ['the level does not change a shield\'s speed', 'f.y += 8 * L.spd * dt;', 'f.y += 8 * dt;'],
  ['divers dive away from the ship', 'f.vx = Math.max(-30, Math.min(30, (tx - f.x) * 0.45));', 'f.vx = Math.max(-30, Math.min(30, (f.x - tx) * 0.45));'],
  ['divers never dive', 'if (f.wait <= 0) { f.st = 1;', 'if (f.wait <= -99) { f.st = 1;'],
  ['divers dive at the wrong speed', 'f.y += 72 * L.spd * dt; f.x = clampX(f.x + f.vx * dt, f.w);', 'f.y += 60 * L.spd * dt; f.x = clampX(f.x + f.vx * dt, f.w);'],
  ['the boss sticks to the right edge', 'f.x = WV.W - f.w - 4; f.vx = -Math.abs(f.vx); }', 'f.x = WV.W - f.w - 4; f.vx = Math.abs(f.vx); }'],
  ['the boss fires one shot', "if (f.k === 'boss') { s.eshots.push({ x: x, y: y, vx: -18,", "if (false) { s.eshots.push({ x: x, y: y, vx: -18,"],
  ['shapes fire from above the field', 'f.y > 0 && f.y < 120', 'f.y < 120'],
  ['shapes fire from the bottom', 'f.y > 0 && f.y < 120', 'f.y > 0'],
  ['the level does not change how often they fire', "2 + 2.2 * r) * L.fire;", "2 + 2.2 * r) * 1;"],
  ['no bonus for a cleared wave', 's.score += WV.BONUS * s.wave;', ''],
  ['a wave ends with shapes left', 'if (!s.q.length && !s.foes.length) {', 'if (!s.q.length) {'],
  ['a wave ends before all have come', 'if (!s.q.length && !s.foes.length) {', 'if (!s.foes.length) {'],
  ['a boss wave is not announced', "if (s.wave % WV.BOSS_EVERY === 0) s.ev.push('boss');", ''],
  ['the boss comes in the wrong wave', 'if (n % WV.BOSS_EVERY === 0) {', 'if (n % WV.BOSS_EVERY === 1) {'],
  ['divers come in wave 1', "if (n >= 2 && i % 3 === 2) k = 'diver';", "if (n >= 1 && i % 3 === 2) k = 'diver';"],
  ['shields come in wave 1', "if (n >= 3 && i % 5 === 4) k = 'shield';", "if (n >= 1 && i % 5 === 4) k = 'shield';"],
  ['a wave has no upper size', 'cnt = Math.min(16, 4 + n * 2);', 'cnt = 4 + n * 2;'],
  ['the time between two has no floor', 'gap = Math.max(0.45, 0.95 - n * 0.05);', 'gap = 0.95 - n * 0.05;'],
  ['the helpers of a boss are not capped', 'cnt = Math.min(8, 2 + n / WV.BOSS_EVERY);', 'cnt = 2 + n / WV.BOSS_EVERY;'],
  ['shapes come in outside the field', 'return 4 + Math.floor(rnd() * (WV.W - w - 8 + 1));', 'return 4 + Math.floor(rnd() * (WV.W - w));'],
  ['a text is taken as a step', "typeof dt !== 'number' || dt === Infinity) return;", 'dt === Infinity) return;'],
  ['an endless step is taken', "typeof dt !== 'number' || dt === Infinity) return;", "typeof dt !== 'number') return;"],
  ['a huge step is not limited', 'if (dt > 1) dt = 1;', ''],
  ['a long step is not cut up', 'd = Math.min(dt, 1 / 30);', 'd = dt;'],
  ['the first wave comes at once', 'gap: WV.FIRST,', 'gap: 0,'],
  ['the pause between waves is missing', "s.ev.push('clear'); s.gap = WV.GAP;", "s.ev.push('clear'); s.gap = 0;"],
  ['the wave is not announced', "s.ev.push('wave');", ''],
  ['the level is not checked', 'function level(l) { return l === 1 || l === 2 ? l : 0; }', 'function level(l) { return l; }']
];

const n = S.run(battery, BREAKS, 90);
S.purity();
S.end();
