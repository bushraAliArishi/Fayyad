/* node tests/games-tanks.test.js: the rules of «الدبابتان» (the tank duel) in assets/www/games-tanks-core.js.
   1) the real file: the ground and the wind, the geometry of the barrel, aiming and firing, the flight of a shell on flat ground (against the formula) and in wind, what a shell hits, the bite out of the ground,
      the damage by distance, the turns, the computer's turn (the think, the turning of the barrel, the fire), the search for the best aim, the end of a match, steps of any size, and whole matches played by bots
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-tanks-core.js', 'tanks');

let runs = 0;
function battery(L, deep) {
  /* the first run is the real file and collects every failure; a run on a breakage stops at the first failed check (that is all it has to show) */
  const mutant = runs++ > 0, c = S.counter(), ok0 = c.ok, near = c.near, G = L.G, TK = G.tanks, T = 1 / 60;
  const ok = (cond, msg) => { ok0(cond, msg); if (mutant && !cond) throw new Error(msg); };
  c.ok = ok;
  const fresh = (lv, seed, mode) => TK.create(seed === undefined ? 5 : seed, lv === undefined ? 1 : lv, mode || 'two');
  const run = (s, secs) => { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) TK.step(s, T); };
  const until = (s, f, secs) => { const n = Math.round(secs * 60); let i = 0; while (i < n && !f(s)) { TK.step(s, T); i++; } return f(s); };
  const ticksUntil = (s, f, secs) => { const n = Math.round(secs * 60); let i = 0; while (i < n && !f(s)) { TK.step(s, T); i++; } return f(s) ? i : -1; };
  const flat = (s, y) => { for (let x = 0; x < TK.W; x++) s.g[x] = y; s.wind = 0; return s; };
  const shoot = (s, x, y, vx, vy) => { s.phase = 'fly'; s.shot = { x: x, y: y, vx: vx, vy: vy }; return s; };
  /* a burst at exactly this place: the shell is put inside the ground (or a tank) and stands still for the one tick */
  const inBox = (s, x, y) => s.tanks.some(t => { const ty = s.g[t.x]; return Math.abs(x - t.x) <= TK.TW / 2 + 0.5 && y >= ty - TK.TH - 0.5 && y <= ty + 0.5; });
  const burstAt = (s, x, y) => { s.wind = 0; if (!inBox(s, x, y) && s.g[Math.floor(x)] > y) s.g[Math.floor(x)] = Math.floor(y); shoot(s, x, y, 0, -TK.G * T); TK.step(s, T); return s; };
  const mid = (s, k) => s.g[s.tanks[k].x] - TK.TH / 2;
  const dist = (ax, ay, bx, by) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
  const sum = g => g.reduce((a, y, i) => a + y * (i + 1), 0);
  const calm = s => { s.rnd = () => 0.5; return s; };
  const strong = s => { s.tanks[0].hp = 1e6; s.tanks[1].hp = 1e6; return s; };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* ---------- the start ---------- */
  {
    const s = fresh(1, 5, 'cpu');
    ok(TK.W === 160 && TK.H === 128, 'the field is 160 x 128');
    ok(s.g.length === TK.W && s.g.every(y => Number.isInteger(y) && y >= TK.TOP && y < TK.H), 'a row of 160 ground levels, whole numbers, none above the top limit and none below the field');
    ok(s.tanks.length === 2 && s.tanks[0].x === TK.LEFT && s.tanks[1].x === TK.RIGHT && s.tanks.every(t => t.hp === TK.HP && t.ang === 45 && t.pow === 60), 'two tanks, on the left and on the right, full health, 45 degrees, power 60');
    ok(TK.HP === 100 && TK.LEFT < TK.RIGHT, 'a hundred health, the first tank on the left');
    ok(s.turn === 0 && s.phase === 'aim' && !s.over && s.winner === null && s.count[0] === 0 && s.count[1] === 0 && s.ev.length === 0 && s.shot === null && s.boom === null && s.mode === 'cpu', 'the first player starts, aiming; nothing has happened');
    ok(TK.result(s) === '' && TK.score(s) === 0, 'no result yet');
    ok(TK.dir(0) === 1 && TK.dir(1) === -1, 'the left tank shoots to the right, the right one to the left');
    ok(fresh(1, 5).mode === 'two' && TK.create(5, 1).mode === 'cpu' && TK.create(5, 1, 'x').mode === 'cpu' && TK.create(5, 1, null).mode === 'cpu', 'the mode is two or cpu, anything else is cpu');
    ok([undefined, null, 7, -1, 'x', 1.5, NaN].every(lv => TK.create(5, lv).level === 1) && TK.create(5, 0).level === 0 && TK.create(5, 2).level === 2, 'a level that is not 0, 1 or 2 is the middle one');
    ok([undefined, NaN, -5, 0, 2 ** 40, 'abc', null].every(seed => { const q = TK.create(seed, 1); return q.g.length === TK.W && Number.isFinite(q.wind) && q.g.every(Number.isFinite); }), 'a missing, broken, negative or huge seed still makes a match');
    ok(same(TK.create(9, 1).g, TK.create(9, 1).g) && TK.create(9, 1).wind === TK.create(9, 1).wind && same(TK.create(7, 0).g, TK.create(7, 2).g), 'the same seed gives the same ground, at any level');
    ok([1, 2, 3, 5].every((seed, i) => sum(TK.create(seed, 1).g) === [1079881, 999425, 1057593, 1045150][i]), 'the ground of four seeds is the one that was frozen (it changes only if the hills are made another way)');
    ok([1, 2, 3, 5].every((seed, i) => TK.create(seed, 1).wind === [4, -3, -7, -1][i]), 'and so is the first wind of those seeds');
  }
  {
    let okPad = true, lo = 1e9, hi = 0;
    const sigs = new Set();
    for (let seed = 1; seed <= 300; seed++) {
      const s = TK.create(seed, 1); sigs.add(s.g.join());
      for (const y of s.g) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
      for (const k of [0, 1]) { const cx = s.tanks[k].x; for (let i = cx - TK.PAD; i <= cx + TK.PAD; i++) if (s.g[i] !== s.g[cx]) okPad = false; }
    }
    ok(okPad, 'the ground is flat under both tanks, as far as the pad goes on both sides, in 300 seeds');
    ok(lo === TK.TOP, 'no ground rises above the top limit, and some seeds reach it (' + lo + ')');
    let e1 = 0, e2 = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const q = TK.create(seed, 1);
      for (const k of [0, 1]) for (const d of [-1, 1]) { const cx = q.tanks[k].x, a = cx + d * TK.PAD; e1 = Math.max(e1, Math.abs(q.g[a + d] - q.g[a])); e2 = Math.max(e2, Math.abs(q.g[a + 2 * d] - q.g[a + d])); }
    }
    ok(e1 <= 1 && e2 <= 2, 'the ground eases into the hills beside each flat part: at most 1 row of step at its edge and 2 at the next column, on both sides of both tanks, in 300 seeds (' + e1 + ', ' + e2 + ')');
    ok(hi > TK.TOP + 40 && hi < TK.H - 15, 'the hills and valleys span a good range (' + lo + ' to ' + hi + ')');
    ok(sigs.size === 300, 'every seed makes its own ground');
    const s = TK.create(4, 1);
    let k0 = 40; while (s.g[k0] === s.g[k0 + 1]) k0++;
    ok(TK.surface(s, -4) === s.g[0] && TK.surface(s, 200) === s.g[TK.W - 1] && TK.surface(s, k0 + 0.7) === s.g[k0] && TK.surface(s, k0) === s.g[k0] && TK.surface(s, k0 + 1.1) === s.g[k0 + 1] && TK.surface(s, 159.9) === s.g[159], 'the ground level under any x: whole columns, the edge columns beyond the field');
    for (const lv of [0, 1, 2]) {
      const wm = TK.LEVELS[lv].wind; let wmax = 0, neg = 0, pos = 0, allInt = true;
      for (let seed = 1; seed <= 200; seed++) { const w = TK.create(seed, lv).wind; if (!Number.isInteger(w)) allInt = false; wmax = Math.max(wmax, Math.abs(w)); if (w < 0) neg++; if (w > 0) pos++; }
      ok(allInt && wmax <= wm && wmax >= wm - 1 && neg > 40 && pos > 40, 'level ' + lv + ': the first wind is a whole number up to ' + wm + ', blowing both ways (' + wmax + ', ' + neg + ' left, ' + pos + ' right)');
    }
    ok(TK.LEVELS[0].wind < TK.LEVELS[1].wind && TK.LEVELS[1].wind < TK.LEVELS[2].wind && TK.LEVELS[0].errA > TK.LEVELS[1].errA && TK.LEVELS[1].errA > TK.LEVELS[2].errA && TK.LEVELS[0].errP > TK.LEVELS[1].errP && TK.LEVELS[1].errP > TK.LEVELS[2].errP && TK.LEVELS[0].think > TK.LEVELS[1].think && TK.LEVELS[1].think > TK.LEVELS[2].think, 'the harder the level, the stronger the wind, the smaller the computer\'s mistakes and the shorter its think');
  }

  /* ---------- the barrel ---------- */
  {
    const s = fresh(1, 5);
    for (const k of [0, 1]) for (const a of [5, 30, 45, 60, 85]) {
      const m = TK.muzzle(s, k, a), t = s.tanks[k], r = a * Math.PI / 180;
      ok(near(m.x, t.x + TK.dir(k) * Math.cos(r) * TK.BARREL) && near(m.y, s.g[t.x] - TK.TH + 1 - Math.sin(r) * TK.BARREL), 'the tip of the barrel of tank ' + k + ' at ' + a + ' degrees: out toward the other tank and up');
    }
    ok(same(TK.muzzle(s, 0), TK.muzzle(s, 0, 45)) && same(TK.muzzle(s, 1), TK.muzzle(s, 1, 45)), 'without an angle the barrel is where the tank has set it');
    s.tanks[0].ang = 70; ok(same(TK.muzzle(s, 0), TK.muzzle(s, 0, 70)), 'and it follows the tank\'s angle');
    let clear = true;
    for (let seed = 1; seed <= 12; seed++) for (const k of [0, 1]) for (let a = 5; a <= 85; a += 5) for (const p of [10, 60]) {
      const q = fresh(1, seed); q.turn = k; q.wind = 0; TK.aim(q, k, a, p); TK.fire(q, k); TK.step(q, T);
      if (q.phase !== 'fly') clear = false;
    }
    ok(clear, 'a shell never bursts on the tank that fired it in the first tick, at any angle (12 grounds, both tanks)');
  }

  /* ---------- aiming and firing ---------- */
  {
    const s = fresh(1, 5, 'two');
    ok(TK.aim(s, 0, 30, 70) === true && s.tanks[0].ang === 30 && s.tanks[0].pow === 70, 'the player whose turn it is sets angle and power');
    ok(TK.aim(s, 0, 31) === true && s.tanks[0].ang === 31 && s.tanks[0].pow === 70, 'an angle alone leaves the power');
    ok(TK.aim(s, 0, undefined, 72) === true && s.tanks[0].ang === 31 && s.tanks[0].pow === 72, 'a power alone leaves the angle');
    TK.aim(s, 0, -50, -50); ok(s.tanks[0].ang === TK.AMIN && s.tanks[0].pow === TK.PMIN, 'too small a number is the smallest');
    TK.aim(s, 0, 500, 500); ok(s.tanks[0].ang === TK.AMAX && s.tanks[0].pow === TK.PMAX, 'too big a number is the biggest');
    TK.aim(s, 0, -Infinity, Infinity); ok(s.tanks[0].ang === TK.AMIN && s.tanks[0].pow === TK.PMAX, 'and so is an endless one');
    TK.aim(s, 0, 40, 50); TK.aim(s, 0, NaN, NaN); TK.aim(s, 0, '60', null); TK.aim(s, 0, {}, []);
    ok(s.tanks[0].ang === 40 && s.tanks[0].pow === 50, 'something that is not a number leaves the barrel as it was');
    ok(TK.aim(s, 1, 10, 10) === false && s.tanks[1].ang === 45 && s.tanks[1].pow === 60, 'the other player cannot set the barrel');
    ok(TK.AMIN === 5 && TK.AMAX === 85 && TK.PMIN === 10 && TK.PMAX === 100, 'angles from 5 to 85 degrees, powers from 10 to 100');
    const q = fresh(1, 5, 'cpu'); q.turn = 1;
    ok(TK.aim(q, 1, 10, 10) === false && TK.fire(q, 1) === false && q.tanks[1].ang === 45 && q.phase === 'aim', 'in a match against the computer nobody can set or fire its tank');
    const o = fresh(1, 5, 'two'); o.over = true;
    ok(TK.aim(o, 0, 10, 10) === false && TK.fire(o, 0) === false, 'when the match is over nothing can be set or fired');
    const f = flat(fresh(1, 5, 'two'), 100); TK.aim(f, 0, 40, 70);
    ok(TK.fire(f, 1) === false && f.phase === 'aim' && f.count[1] === 0, 'the other player cannot fire');
    ok(TK.fire(f, 0) === true, 'the player whose turn it is fires');
    const m = TK.muzzle(f, 0), v = 70 * TK.VK, a = 40 * Math.PI / 180;
    ok(f.phase === 'fly' && f.count[0] === 1 && f.ev.length === 1 && f.ev[0] === 'fire' && near(f.shot.x, m.x) && near(f.shot.y, m.y) && near(f.shot.vx, Math.cos(a) * v) && near(f.shot.vy, -Math.sin(a) * v), 'the shell starts at the tip of the barrel, at power x ' + TK.VK + ' along the barrel, and the shot is counted');
    ok(TK.fire(f, 0) === false && TK.aim(f, 0, 10, 10) === false && f.count[0] === 1 && f.tanks[0].ang === 40, 'while the shell flies nothing changes it');
    const g = flat(fresh(1, 5, 'two'), 100); g.turn = 1; TK.aim(g, 1, 40, 70); TK.fire(g, 1);
    const m1 = TK.muzzle(g, 1);
    ok(near(g.shot.x, m1.x) && near(g.shot.vx, -Math.cos(a) * v) && near(g.shot.vy, -Math.sin(a) * v) && g.count[1] === 1 && g.count[0] === 0, 'the right tank shoots to the left');
  }

  /* ---------- the flight ---------- */
  {
    const analytic = (s, k, ang, pow) => {
      const m = TK.muzzle(s, k, ang), a = ang * Math.PI / 180, v = pow * TK.VK, vx = TK.dir(k) * Math.cos(a) * v, vy = -Math.sin(a) * v;
      const t = (-vy + Math.sqrt(vy * vy - 2 * TK.G * (m.y - 100))) / TK.G;
      return { x: m.x + vx * t, t: t };
    };
    for (const [ang, pow] of [[45, 50], [30, 60], [60, 45], [20, 70], [75, 55]]) for (const k of [0, 1]) {
      const s = flat(fresh(1, 5), 100), want = analytic(s, k, ang, pow), got = TK.fly(s, k, ang, pow);
      ok(got && Math.abs(got.x - want.x) < 1.5 && got.y >= 100 && got.y < 101.2, 'flat ground, no wind: tank ' + k + ' at ' + ang + ' degrees and power ' + pow + ' bursts where the formula says (' + (got ? got.x.toFixed(1) : 'nowhere') + ' against ' + want.x.toFixed(1) + ')');
    }
    for (const k of [0, 1]) {
      const base = flat(fresh(1, 5), 100), x0 = TK.fly(base, k, 45, 60), t = analytic(base, k, 45, 60).t;
      for (const w of [14, -14]) {
        const s = flat(fresh(1, 5), 100); s.wind = w;
        const x1 = TK.fly(s, k, 45, 60).x;
        ok(Math.abs((x1 - x0.x) - 0.5 * w * t * t) < 2, 'a wind of ' + w + ' moves the burst of tank ' + k + ' by about half the wind times the time squared (' + (x1 - x0.x).toFixed(1) + ' against ' + (0.5 * w * t * t).toFixed(1) + ')');
      }
    }
    let more = true, prev = -1;
    for (const p of [20, 30, 40, 50, 60, 70, 80]) { const r = TK.fly(flat(fresh(1, 5), 100), 0, 45, p); if (!r || r.x <= prev) more = false; else prev = r.x; }
    ok(more, 'more power goes farther (45 degrees, seven powers)');
    const lowA = TK.fly(flat(fresh(1, 5), 100), 0, 45, 60), flatA = TK.fly(flat(fresh(1, 5), 100), 0, 10, 60), highA = TK.fly(flat(fresh(1, 5), 100), 0, 80, 60);
    ok(lowA.x > flatA.x && lowA.x > highA.x, 'at the same power 45 degrees goes farther than a very flat or a very steep shot');
    const far = flat(fresh(1, 5), 100); far.tanks[1].x = 150; ok(TK.fly(far, 0, 45, 100) === null, 'a shell that flies past the edge of the field has no burst (null)');
    const hit = flat(fresh(1, 5), 100), p = TK.fly(hit, 0, 45, 50);
    ok(p && p.x > 60 && p.x < 80, 'a burst on the ground is a point { x, y }');
    const q = flat(fresh(1, 5), 100); q.tanks[1].x = 100;
    let onTank = null, short = 0, over = 0;
    for (let p = 30; p <= 100; p++) { const r = TK.fly(q, 0, 45, p); if (r && r.y < 99.5 && Math.abs(r.x - 100) <= 5.5) onTank = onTank || r; else if (r && r.x < 94 && r.y >= 100) short++; else if (!r || r.x > 106) over++; }
    ok(onTank && onTank.y > 94 && short > 5 && over > 5, 'powers that fall short burst on the ground, then some burst on the tank above the ground, and the rest fly over (' + (onTank ? onTank.x.toFixed(1) + ', ' + onTank.y.toFixed(1) : 'none') + ', ' + short + ' short, ' + over + ' over)');
  }

  /* ---------- what a shell hits ---------- */
  {
    const s = flat(fresh(1, 5), 100);
    shoot(s, 100, 95, 200, 0); run(s, 1);
    ok(s.boom !== null || s.ev.includes('boom'), 'a shell that flies into the tank bursts');
    ok(s.tanks[1].hp < TK.HP && s.hurt[1] > 0 && s.ev.includes('hit') && s.hurt[0] === 0, 'and hurts it, and only it');
    const t = flat(fresh(1, 5), 100); shoot(t, 100, 95, 200, 0); TK.step(t, 0.25);
    ok(t.boom && t.boom.x >= 134 && t.boom.x < 134.8, 'the burst is where the shell first touched the tank (' + (t.boom ? t.boom.x.toFixed(2) : '-') + ')');
    const over = flat(fresh(1, 5), 100); shoot(over, 100, 88, 300, 0); run(over, 0.5);
    ok(!over.ev.includes('boom') && over.ev.includes('gone') && over.tanks[1].hp === TK.HP, 'a shell over the tank does not touch it');
    const top = flat(fresh(1, 5), 100); shoot(top, 100, 93.5, 400, 0); run(top, 0.5);
    ok(!top.ev.includes('boom') && top.ev.includes('gone'), 'a shell that passes just above the box does not hit it');
    const low = flat(fresh(1, 5), 100); shoot(low, 100, 95, 400, 0); run(low, 0.5);
    ok(low.ev.includes('boom') && low.tanks[1].hp < TK.HP, 'a shell that passes through the top of the box hits it');
    const side = flat(fresh(1, 5), 100); shoot(side, 139 + 4.9, 60, 0, 0); run(side, 1);
    ok(side.boom !== null || side.ev.includes('boom'), 'a shell falling beside the tank at 4.9 hits the tank (it bursts above the ground)');
    const sideBoom = flat(fresh(1, 5), 100); shoot(sideBoom, 139 + 4.9, 60, 0, 0); TK.step(sideBoom, 1);
    ok(sideBoom.boom && sideBoom.boom.y < 97, 'on the top of the box, not on the ground');
    const next = flat(fresh(1, 5), 100); shoot(next, 139 + 5.2, 60, 0, 0); TK.step(next, 1);
    ok(next.boom && next.boom.y >= 100 && next.boom.y < 101.5 && next.tanks[1].hp === TK.HP - next.hurt[1], 'a shell falling 5.2 to the side misses the box and bursts on the ground');
    const gr = flat(fresh(1, 5), 100); shoot(gr, 80, 50, 40, 0); TK.step(gr, 2);
    ok(gr.boom && gr.boom.y >= 100 && gr.boom.y < 101.5 && gr.boom.x > 80 && gr.boom.x < 120 && gr.phase === 'boom', 'a shell bursts where it meets the ground');
    ok(gr.g[Math.floor(gr.boom.x)] > 100, 'and the ground there is lower afterwards');
    const hill = flat(fresh(1, 5), 100); hill.g[100] = 60; shoot(hill, 80, 70, 150, 0); TK.step(hill, 0.3);
    ok(hill.boom && hill.boom.x >= 100 && hill.boom.x < 100.8 && hill.boom.y >= 60, 'a shell bursts on the side of a hill that stands in its way');
    const left = flat(fresh(1, 5), 100); shoot(left, 3, 90, -200, 0); run(left, 0.2);
    ok(left.ev.includes('gone') && !left.ev.includes('boom') && left.phase === 'wait' && left.shot === null && left.boom === null, 'a shell that leaves on the left is gone: no burst, no damage, a short wait');
    const right = flat(fresh(1, 5), 100); shoot(right, 158, 50, 200, 0); run(right, 5 / 60);
    ok(right.ev.includes('gone') && right.phase === 'wait', 'and one that leaves on the right too, at a few pixels beyond the edge');
    const band = flat(fresh(1, 5), 100); shoot(band, -2.5, 50, 50, 0); run(band, 0.3);
    ok(band.phase === 'fly', 'a shell just beyond the left edge is still in play, and comes back in');
    run(band, 1.5); ok(band.ev.includes('boom') && !band.ev.includes('gone'), 'and bursts on the ground');
    const hole = flat(fresh(1, 5), 100); shoot(hole, -1.5, 120, 0, 0); run(hole, 0.3);
    ok(hole.phase === 'fly', 'a shell that falls beside the field is still falling a moment later');
    run(hole, 0.4); ok(hole.ev.includes('gone') && hole.phase === 'wait', 'and is gone when it has fallen beyond the bottom');
    const top2 = flat(fresh(1, 5), 100); shoot(top2, 80, -80, 0, 0); run(top2, 0.3);
    ok(top2.phase === 'fly', 'a shell high above the field is still in play');
    run(top2, 2); ok(top2.ev.includes('boom') && !top2.ev.includes('gone'), 'and comes down');
    const w = flat(fresh(1, 5), 100), tk = ticksUntil((() => { shoot(w, 3, 90, -200, 0); return w; })(), q => q.phase === 'aim', 2);
    ok(tk >= Math.round(TK.WAIT * 60) && tk <= Math.round(TK.WAIT * 60) + 6 && w.turn === 1, 'after a lost shell the turn passes after the short wait (' + tk + ' ticks)');
  }

  /* ---------- the bite out of the ground ---------- */
  {
    const s = flat(fresh(1, 5), 100); burstAt(s, 80, 100.3);
    const dep = dx => s.g[80 + dx] - 100, sym = [0, 1, 2, 3, 4, 5, 6, 7].every(d => s.g[80 - d] === s.g[80 + d]);
    ok(sym, 'the bite is the same on both sides of the burst');
    ok(s.g[80] === 108 && s.g[83] === 107 && s.g[85] === 106 && s.g[86] === 104, 'a round bite: 8 deep in the middle, 7, 6 and 4 deeper than the old level at 3, 5 and 6 columns away (' + [s.g[80], s.g[83], s.g[85], s.g[86]] + ')');
    ok(s.g[72] === 100 && s.g[88] === 100 && s.g[73] === 100 && s.g[87] === 100 && s.g[70] === 100 && s.g[95] === 100, 'nothing beyond the reach of the bite changes');
    ok([0, 1, 2, 3, 4, 5, 6].every(d => dep(d) >= dep(d + 1)), 'the bite gets shallower toward its edge');
    const e = flat(fresh(1, 5), 100); e.g[90] = 60; e.g[91] = 60; e.g[92] = 60; burstAt(e, 85, 100.3);
    ok(e.g[90] === 60 && e.g[91] === 60 && e.g[92] === 60 && e.g[85] === 108, 'a wall of ground that the burst only touches at its foot is not eaten');
    const fr = flat(fresh(1, 5), 100); burstAt(fr, 80.4, 100.3);
    ok(fr.g[74] > 100 && fr.g[87] > 100 && fr.g[73] === 100 && fr.g[88] === 100, 'a burst between two columns bites from the first column it reaches to the last (' + fr.g[74] + ', ' + fr.g[87] + ')');
    const lo = flat(fresh(1, 5), 125); burstAt(lo, 80, 125.3);
    ok(lo.g[80] === TK.H && lo.g.every(y => y <= TK.H), 'the ground is never lower than the bottom of the field');
    const l = flat(fresh(1, 5), 100); burstAt(l, 2, 100.3);
    ok(l.g.length === TK.W && l.g.every(Number.isInteger) && [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7].every(d => l.g[2 + d] === s.g[80 + d]) && l.g[10] === 100, 'a burst near the left edge bites the columns that exist as it would in the open');
    const r = flat(fresh(1, 5), 100); burstAt(r, 157, 100.3);
    ok(r.g.length === TK.W && r.g.every(Number.isInteger) && [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2].every(d => r.g[157 + d] === s.g[80 + d]) && r.g[149] === 100, 'and near the right edge');
    const rim = flat(fresh(1, 5), 96); burstAt(rim, 80, 102.5);
    ok(rim.g[80] === 110 && rim.g[78] > 96 && rim.g[82] > 96 && rim.g[77] === 96 && rim.g[83] === 96, 'a burst that reaches up through the surface eats the columns it reaches and no more (' + rim.g[80] + ')');
    const cave = flat(fresh(1, 5), 96); burstAt(cave, 80, 103.5);
    ok(cave.g[80] === 96 && cave.g.every(y => y === 96), 'a burst whose circle lies wholly below the surface leaves the ground as it is');
    const tk = flat(fresh(1, 5), 100), before = TK.muzzle(tk, 0).y; burstAt(tk, 20, 97.5);
    ok(tk.g[20] === 105 && near(TK.muzzle(tk, 0).y - before, 5), 'a burst on a tank digs under it, and the tank, and its barrel, sink with the ground (' + tk.g[20] + ')');
    ok(tk.g[19] > 100 && tk.g[15] > 100 && tk.g[13] === 100 && tk.g[27] === 100, 'the ground around it is bitten too');
  }

  /* ---------- the damage ---------- */
  {
    const dmg = (off, who, lv) => { const s = flat(fresh(1, 5), 100); const t = s.tanks[who || 1]; burstAt(s, t.x + off, mid(s, who || 1)); return { s: s, d: s.hurt[who || 1] }; };
    ok(dmg(0).d === TK.DMG && dmg(0).s.tanks[1].hp === TK.HP - TK.DMG, 'a burst on the middle of a tank does the full damage (' + TK.DMG + ')');
    ok(dmg(-3).d === Math.round(TK.DMG * (1 - 3 / TK.BLAST)) && dmg(3).d === dmg(-3).d, 'less the farther away, the same on both sides (3: ' + dmg(3).d + ')');
    ok(dmg(5).d === Math.round(TK.DMG * (1 - 5 / TK.BLAST)) && dmg(8).d === Math.round(TK.DMG * (1 - 8 / TK.BLAST)) && dmg(10).d === Math.round(TK.DMG * (1 - 10 / TK.BLAST)), 'by the distance: 5, 8 and 10 away');
    ok(dmg(0).d > dmg(3).d && dmg(3).d > dmg(5).d && dmg(5).d > dmg(8).d && dmg(8).d > dmg(10).d && dmg(10).d >= 1, 'and every step away is a step down, but never to nothing inside the blast');
    ok(dmg(TK.BLAST - 0.05).d === 1, 'just inside the blast the damage is still 1, never nothing');
    ok(dmg(TK.BLAST).d === 0 && dmg(TK.BLAST).s.tanks[1].hp === TK.HP && !dmg(TK.BLAST).s.ev.includes('hit'), 'exactly the blast distance away does nothing, and no hit is reported');
    ok(dmg(TK.BLAST + 1).d === 0 && dmg(40).d === 0, 'and beyond it neither');
    const s = flat(fresh(1, 5), 100), t = s.tanks[1]; burstAt(s, t.x - 10, mid(s, 1) + 0.5);
    ok(s.hurt[1] === Math.max(1, Math.round(TK.DMG * (1 - dist(t.x - 10, mid(s, 1) + 0.5, t.x, mid(s, 1)) / TK.BLAST))) && s.hurt[1] > 0, 'the distance is measured to the middle of the tank, up as well as sideways');
    const own = flat(fresh(1, 5), 100); burstAt(own, own.tanks[0].x + 2, mid(own, 0));
    ok(own.hurt[0] > 0 && own.tanks[0].hp < TK.HP && own.hurt[1] === 0 && own.tanks[1].hp === TK.HP, 'a tank can hurt itself');
    const two = flat(fresh(1, 5), 100); two.tanks[1].x = two.tanks[0].x + 12; for (let x = two.tanks[1].x - 6; x <= two.tanks[1].x + 6; x++) two.g[x] = 100;
    burstAt(two, two.tanks[0].x + 6, mid(two, 0));
    ok(two.hurt[0] === Math.round(TK.DMG * (1 - 6 / TK.BLAST)) && two.hurt[1] === two.hurt[0] && two.hurt[0] > 0 && two.ev.filter(e => e === 'hit').length === 1, 'two tanks close together are both hurt by one burst, and one hit is reported');
    const weak = flat(fresh(1, 5), 100); weak.tanks[1].hp = 10; burstAt(weak, weak.tanks[1].x, mid(weak, 1));
    ok(weak.tanks[1].hp === 0 && weak.hurt[1] === TK.DMG, 'health does not go below nothing, while the damage reported is the full one');
    const hit = flat(fresh(1, 5), 100); burstAt(hit, hit.tanks[1].x, mid(hit, 1));
    ok(hit.ev.indexOf('boom') >= 0 && hit.ev.indexOf('hit') === hit.ev.indexOf('boom') + 1, 'a burst is reported first, then the hit');
    ok(hit.hurt.length === 2 && flat(fresh(1, 5), 100).hurt[0] === 0, 'the damage of the last burst is kept for the picture');
    const mis = flat(fresh(1, 5), 100); burstAt(mis, mis.tanks[1].x, mid(mis, 1)); burstAt(mis, 80, 100.3);
    ok(mis.hurt[0] === 0 && mis.hurt[1] === 0 && mis.ev.join() === 'boom,hit,boom' && mis.phase === 'boom', 'a burst far from both tanks hurts nobody, and the damage of the burst before is not kept');
  }

  /* ---------- the turns ---------- */
  {
    const s = strong(flat(fresh(1, 5, 'two'), 100)); TK.aim(s, 0, 45, 20); TK.fire(s, 0);
    ok(until(s, q => q.phase === 'boom', 5), 'the shell lands');
    const b0 = s.boom.t, n = ticksUntil(s, q => q.phase !== 'boom', 2);
    ok(b0 === 0 && n >= Math.round(TK.BOOM * 60) - 1 && n <= Math.round(TK.BOOM * 60) + 1, 'the burst shows for a little over half a second (' + n + ' ticks)');
    ok(s.turn === 1 && s.phase === 'aim' && s.boom === null && s.shot === null && s.count[0] === 1 && s.count[1] === 0, 'then it is the other player\'s turn');
    ok(same(s.ev, ['fire', 'boom', 'turn']), 'the turn is reported in order: fire, boom, turn (' + s.ev + ')');
    ok(TK.aim(s, 1, 50, 20) === true && TK.aim(s, 0, 10, 10) === false, 'and now the other player sets the barrel');
    TK.fire(s, 1); until(s, q => q.phase === 'aim', 6);
    ok(s.turn === 0 && s.count[1] === 1, 'and the turn comes back');
    for (const lv of [0, 1, 2]) {
      const q = strong(flat(fresh(lv, 11, 'two'), 100)), wm = TK.LEVELS[lv].wind; let w0 = q.wind, maxStep = 0, mx = Math.abs(w0), changes = 0, neg = w0 < 0, pos = w0 > 0;
      for (let i = 0; i < 80; i++) {
        TK.aim(q, q.turn, 45, 20); TK.fire(q, q.turn); until(q, z => z.phase === 'aim', 6);
        maxStep = Math.max(maxStep, Math.abs(q.wind - w0)); mx = Math.max(mx, Math.abs(q.wind)); if (q.wind !== w0) changes++; if (q.wind < 0) neg = true; if (q.wind > 0) pos = true; w0 = q.wind;
      }
      ok(maxStep <= Math.ceil(0.6 * wm) && mx <= wm && changes > 40 && neg && pos && Number.isInteger(q.wind), 'level ' + lv + ': the wind changes a little at every turn (never by more than ' + Math.ceil(0.6 * wm) + '), stays within ' + wm + ', and blows both ways (step ' + maxStep + ', top ' + mx + ', ' + changes + ' changes)');
    }
    const g = flat(fresh(1, 5, 'two'), 100); g.turn = 0; shoot(g, 3, 90, -200, 0);
    ok(until(g, q => q.phase === 'aim', 2) && g.turn === 1 && same(g.ev, ['gone', 'turn']), 'a lost shell also passes the turn (' + g.ev + ')');
    const lim = strong(flat(fresh(1, 5, 'two'), 100));
    lim.count = [TK.MAXSHOTS, TK.MAXSHOTS - 2]; lim.turn = 1; TK.aim(lim, 1, 45, 20); TK.fire(lim, 1); until(lim, q => q.phase !== 'fly' && q.phase !== 'boom', 5);
    ok(!lim.over && lim.turn === 0, 'a side that has fired the most allowed does not end the match while the other has shots left');
    lim.turn = 1; lim.count = [TK.MAXSHOTS, TK.MAXSHOTS - 1]; lim.phase = 'aim'; TK.aim(lim, 1, 45, 20); TK.fire(lim, 1); until(lim, q => q.over, 5);
    ok(lim.over && lim.phase === 'over' && lim.winner === -1 && lim.ev.includes('over') && TK.result(lim) === 'draw', 'when both have fired the most allowed and health is equal the match is a draw');
    for (const [h0, h1, win, res] of [[80, 60, 0, 'win'], [60, 80, 1, 'lose']]) {
      const z = strong(flat(fresh(1, 5, 'two'), 100)); z.tanks[0].hp = h0; z.tanks[1].hp = h1; z.count = [TK.MAXSHOTS, TK.MAXSHOTS - 1]; z.turn = 1; TK.aim(z, 1, 45, 20); TK.fire(z, 1); until(z, q => q.over, 5);
      ok(z.over && z.winner === win && TK.result(z) === res, 'at the limit the one with more health wins (' + h0 + ' against ' + h1 + ': ' + res + ')');
    }
  }

  /* ---------- the end of a match ---------- */
  {
    const s = flat(fresh(1, 5, 'two'), 100); s.tanks[1].hp = 30; burstAt(s, s.tanks[1].x, mid(s, 1));
    ok(s.tanks[1].hp === 0 && !s.over && s.phase === 'boom', 'a tank with no health left is still shown in the burst');
    run(s, 1);
    ok(s.over && s.winner === 0 && s.phase === 'over' && s.ev.includes('over') && !s.ev.includes('turn') && TK.result(s) === 'win', 'and then the match is won by the other (first player: win)');
    const ev = s.ev.length; run(s, 2); ok(s.ev.length === ev && TK.aim(s, 0, 10, 10) === false && TK.fire(s, 0) === false && s.turn === 0, 'a finished match stays as it is');
    const lose = flat(fresh(1, 5, 'two'), 100); lose.tanks[0].hp = 20; burstAt(lose, lose.tanks[0].x + 1, mid(lose, 0)); run(lose, 1);
    ok(lose.over && lose.winner === 1 && TK.result(lose) === 'lose', 'a tank that hurts only itself to death loses');
    const dr = flat(fresh(1, 5, 'two'), 100); dr.tanks[1].x = dr.tanks[0].x + 12; for (let x = dr.tanks[1].x - 6; x <= dr.tanks[1].x + 6; x++) dr.g[x] = 100;
    dr.tanks[0].hp = 5; dr.tanks[1].hp = 5; burstAt(dr, dr.tanks[0].x + 6, mid(dr, 0)); run(dr, 1);
    ok(dr.over && dr.winner === -1 && TK.result(dr) === 'draw', 'when both tanks are gone in one burst it is a draw');
    const cp = flat(fresh(1, 5, 'cpu'), 100); cp.count[0] = 4; cp.tanks[1].hp = 1; burstAt(cp, cp.tanks[1].x, mid(cp, 1)); run(cp, 1);
    ok(TK.score(cp) === 4 && TK.result(cp) === 'win', 'the score of a win against the computer is the number of shots it took');
    const cl = flat(fresh(1, 5, 'cpu'), 100); cl.count[0] = 4; cl.tanks[0].hp = 1; burstAt(cl, cl.tanks[0].x, mid(cl, 0)); run(cl, 1);
    ok(TK.result(cl) === 'lose' && TK.score(cl) === 0, 'a loss scores nothing');
    const tw = flat(fresh(1, 5, 'two'), 100); tw.count[0] = 4; tw.tanks[1].hp = 1; burstAt(tw, tw.tanks[1].x, mid(tw, 1)); run(tw, 1);
    ok(TK.result(tw) === 'win' && TK.score(tw) === 0, 'a win against another person scores nothing');
    const gone = flat(fresh(1, 5, 'cpu'), 100); gone.count[0] = 4;
    ok(TK.score(gone) === 0 && TK.result(gone) === '', 'a match that is not over scores nothing');
    const dd = flat(fresh(1, 5, 'cpu'), 100); dd.over = true; dd.winner = -1;
    ok(TK.score(dd) === 0 && TK.result(dd) === 'draw', 'nor does a draw');
  }

  /* ---------- the computer's turn ---------- */
  {
    const ready = lv => { const s = calm(flat(fresh(lv, 5, 'cpu'), 100)); s.turn = 1; s.wind = 3; return s; };
    for (const lv of [0, 2]) {
      const s = ready(lv), plan = TK.plan(s, 1, false), da = Math.abs(plan.ang - 45), dp = Math.abs(plan.pow - 60), travel = Math.max(da / TK.TURN.a, dp / TK.TURN.p), think = TK.LEVELS[lv].think;
      run(s, think - 0.1);
      ok(s.tanks[1].ang === 45 && s.tanks[1].pow === 60 && s.count[1] === 0 && s.phase === 'aim', 'level ' + lv + ': the computer thinks first, for ' + think + ' s, and the barrel stays');
      const n = ticksUntil(s, q => q.ev.includes('fire'), 6);
      ok(n >= 0 && Math.abs(n - Math.round((travel + 0.1) * 60)) <= 3, 'level ' + lv + ': then it turns the barrel at ' + TK.TURN.a + ' degrees and ' + TK.TURN.p + ' power a second and fires (' + n + ' ticks, expected ' + Math.round((travel + 0.1) * 60) + ')');
      ok(s.tanks[1].ang === plan.ang && s.tanks[1].pow === plan.pow && s.count[1] === 1 && s.phase === 'fly', 'level ' + lv + ': it fires with exactly the aim it found, without mistakes when the dice say so (' + plan.ang + ', ' + plan.pow + ')');
    }
    const r = ready(0), plan = TK.plan(r, 1, false);
    run(r, TK.LEVELS[0].think + 0.2);
    const moved = Math.min(Math.abs(plan.ang - 45), TK.TURN.a * 0.2), got = Math.abs(r.tanks[1].ang - 45);
    ok(Math.abs(got - moved) < TK.TURN.a * 3 / 60 + 0.01 && r.tanks[1].ang * (plan.ang - 45) >= 45 * (plan.ang - 45) - 1e-9, 'the barrel turns toward the aim at the set speed (' + got.toFixed(1) + ' degrees in 0.2 s)');
    ok(TK.aim(r, 1, 10, 10) === false && TK.aim(r, 0, 10, 10) === false, 'meanwhile nobody can set the barrels');
    const hum = calm(flat(fresh(1, 5, 'cpu'), 100)); run(hum, 20);
    ok(hum.phase === 'aim' && hum.turn === 0 && hum.count[0] === 0 && hum.count[1] === 0 && hum.ai === null && hum.tanks[1].ang === 45 && hum.tanks[1].pow === 60, 'in a match against the computer nothing happens by itself while it is the player\'s turn');
    const e = ready(1); e.rnd = () => 1; const want = TK.plan(e, 1, true), clean = TK.plan(e, 1, false);
    ok(ticksUntil(e, q => q.ev.includes('fire'), 8) > 0 && e.tanks[1].ang === want.ang && e.tanks[1].pow === want.pow && (want.ang !== clean.ang || want.pow !== clean.pow), 'the computer fires with the aim it found plus the mistakes of its level (' + want.ang.toFixed(1) + '/' + want.pow.toFixed(1) + ' against ' + clean.ang + '/' + clean.pow + ' without them)');
    const two = flat(fresh(1, 5, 'two'), 100); two.turn = 1; run(two, 20);
    ok(two.phase === 'aim' && two.turn === 1 && two.count[1] === 0 && two.tanks[1].ang === 45, 'against another person nothing happens by itself on their turn');
    const a = calm(flat(fresh(1, 5, 'cpu'), 100)); a.turn = 1; a.rnd = () => 1; const hi = TK.plan(a, 1, true), pl = TK.plan(a, 1, false);
    ok(near(hi.ang, Math.min(TK.AMAX, pl.ang + TK.LEVELS[1].errA)) && near(hi.pow, Math.min(TK.PMAX, pl.pow * (1 + TK.LEVELS[1].errP / 100))), 'the computer\'s mistake can be as big as the level says, one way');
    a.rnd = () => 0; const lo = TK.plan(a, 1, true);
    ok(near(lo.ang, pl.ang - TK.LEVELS[1].errA) && near(lo.pow, pl.pow * (1 - TK.LEVELS[1].errP / 100)), 'and the other way');
    a.rnd = () => 0.5; const mm = TK.plan(a, 1, true);
    ok(near(mm.ang, pl.ang) && near(mm.pow, pl.pow), 'and none when the dice say none');
    const big = calm(flat(fresh(0, 5, 'cpu'), 100)), saveA = TK.LEVELS[0].errA, saveP = TK.LEVELS[0].errP; big.turn = 1; TK.LEVELS[0].errA = 500; TK.LEVELS[0].errP = 5000;
    big.rnd = () => 1; const bb = TK.plan(big, 1, true); big.rnd = () => 0; const bl = TK.plan(big, 1, true);
    TK.LEVELS[0].errA = saveA; TK.LEVELS[0].errP = saveP;
    ok(bb.ang === TK.AMAX && bb.pow === TK.PMAX && bl.ang === TK.AMIN && bl.pow === TK.PMIN, 'whatever the mistake, the aim stays inside the limits of the barrel');
    const lvl = lv => { const s = calm(flat(fresh(lv, 5, 'cpu'), 100)); s.turn = 1; run(s, TK.LEVELS[lv].think - 0.05); const before = s.tanks[1].ang; run(s, 0.12); return s.tanks[1].ang !== before || s.tanks[1].pow !== 60; };
    ok(!lvl(0) === false && lvl(2) === true, 'the barrel starts to move after the think of the level, not before');
    const far = ready(1); TK.step(far, 50);
    ok(far.count[1] === 0 && far.phase === 'aim', 'a step of a long time is cut to one second (the computer is not done thinking and turning)');
    const o = flat(fresh(1, 5, 'cpu'), 100); o.over = true; o.phase = 'over'; o.turn = 1; run(o, 5);
    ok(o.count[1] === 0 && o.ev.length === 0, 'a finished match is not played on');
  }

  /* ---------- the search for the best aim ---------- */
  {
    const gold = [[1, [52, 72], [52, 86]], [2, [62, 90], [72, 97]], [3, [36, 75], [67, 90]]];
    for (const [seed, p0, p1] of gold) {
      const s = fresh(1, seed, 'cpu'), a = TK.plan(s, 0, false), b = TK.plan(s, 1, false);
      ok(a.ang === p0[0] && a.pow === p0[1] && b.ang === p1[0] && b.pow === p1[1], 'the best aim for ground ' + seed + ' is the one that was frozen (' + a.ang + '/' + a.pow + ' and ' + b.ang + '/' + b.pow + '); it changes only if the search or the flight changes');
    }
    const s = fresh(1, 3, 'cpu'), g0 = s.g.slice(), t0 = JSON.stringify(s.tanks), w0 = s.wind, ev0 = s.ev.length, again = fresh(1, 3, 'cpu');
    TK.plan(s, 0, false); TK.plan(s, 1, false);
    ok(same(s.g, g0) && JSON.stringify(s.tanks) === t0 && s.wind === w0 && s.ev.length === ev0 && s.phase === 'aim' && s.rnd() === again.rnd(), 'searching changes nothing in the match and uses up no random number');
    for (const k of [0, 1]) {
      const q = fresh(1, 4, 'cpu'), p = TK.plan(q, k, false), r = TK.fly(q, k, p.ang, p.pow), foe = q.tanks[1 - k];
      ok(r && dist(r.x, r.y, foe.x, mid(q, 1 - k)) < 5 && dist(r.x, r.y, q.tanks[k].x, mid(q, k)) >= TK.BLAST + 2, 'the aim found for tank ' + k + ' lands on the other tank and not on its own');
    }
    const near2 = fresh(1, 4, 'cpu'); near2.tanks[1].x = near2.tanks[0].x;
    const nf = TK.plan(near2, 0, false);
    ok(nf.ang === 45 && nf.pow === 60, 'when the other tank is right on top and every shot that reaches it would also hit its own, the search gives up with 45 degrees and power 60');
    const nr = fresh(1, 4, 'cpu'); nr.tanks[1].x = nr.tanks[0].x + 16; for (let x = nr.tanks[0].x - 6; x <= nr.tanks[1].x + 6; x++) nr.g[x] = nr.g[nr.tanks[0].x];
    const np = TK.plan(nr, 0, false), nrr = TK.fly(nr, 0, np.ang, np.pow);
    ok(nrr && dist(nrr.x, nrr.y, nr.tanks[1].x, mid(nr, 1)) < 7 && dist(nrr.x, nrr.y, nr.tanks[0].x, mid(nr, 0)) >= TK.BLAST + 2, 'a little farther away it finds a shot (' + np.ang + ', ' + np.pow + ')');
    const wall = fresh(1, 4, 'cpu'); wall.wind = 0; for (let x = 60; x <= 80; x++) wall.g[x] = 40;
    const wp = TK.plan(wall, 0, false), wr = TK.fly(wall, 0, wp.ang, wp.pow);
    ok(wr && wr.x > 100 && dist(wr.x, wr.y, wall.tanks[1].x, mid(wall, 1)) < 8 && wp.ang > 45, 'with a tall wall between the tanks the search lobs the shell over it (' + wp.ang + ' degrees)');
    if (deep) {
      let good = 0, total = 0, selfOk = true;
      for (let seed = 1; seed <= 24; seed++) for (const k of [0, 1]) {
        const q = fresh(1 + (seed % 2), seed, 'cpu'), p = TK.plan(q, k, false), r = TK.fly(q, k, p.ang, p.pow); total++;
        if (r && dist(r.x, r.y, q.tanks[1 - k].x, mid(q, 1 - k)) < 4) good++;
        if (r && dist(r.x, r.y, q.tanks[k].x, mid(q, k)) < TK.BLAST + 2) selfOk = false;
      }
      ok(good >= total * 0.9 && selfOk, 'on 24 grounds the search lands within 4 pixels of the other tank in nine cases of ten, and never hurts its own (' + good + ' of ' + total + ')');
    }
  }

  /* ---------- steps of any size ---------- */
  {
    const s = strong(flat(fresh(1, 5, 'cpu'), 100)); s.turn = 1; run(s, 0.5);
    const snap = JSON.stringify(s);
    for (const bad of [NaN, -1, 0, '5', null, undefined, {}, [], true, -Infinity]) TK.step(s, bad);
    ok(JSON.stringify(s) === snap, 'a step that is not a positive number changes nothing');
    const fp = (lv, dt) => {
      const q = TK.create(3, lv, 'cpu'); let guard = 0;
      while (!q.over && guard++ < 6000) { if (q.turn === 0 && q.phase === 'aim') { const p = TK.plan(q, 0, false); TK.aim(q, 0, p.ang, p.pow); TK.fire(q, 0); } TK.step(q, dt); }
      return JSON.stringify([q.g, q.tanks, q.count, q.winner, q.wind]);
    };
    if (deep) {
      const a = fp(1, T);
      ok(a === fp(1, 0.05) && a === fp(1, 0.3) && a === fp(1, 1) && a === fp(1, 7) && a === fp(1, 0.0123), 'a match plays out the same whether it is stepped by a sixtieth of a second, by 0.0123, 0.05, 0.3, one or seven seconds');
      ok(JSON.parse(a)[3] === 0, 'and the player with the best aim wins it');
    }
    const a1 = flat(fresh(1, 5), 100), a2 = flat(fresh(1, 5), 100); shoot(a1, 60, 50, 30, 0); shoot(a2, 60, 50, 30, 0);
    for (let i = 0; i < 6; i++) TK.step(a1, 0.01); TK.step(a2, 0.06);
    ok(same(a1.shot, a2.shot) && a1.shot.x > 61 && a1.shot.x < 62, 'small steps add up: six of 0.01 s make three ticks, like one of 0.06 s (' + a1.shot.x.toFixed(2) + ')');
    if (deep) { const inf = strong(flat(fresh(1, 5, 'cpu'), 100)); inf.turn = 1; TK.step(inf, Infinity); ok(inf.count[1] === 0 && inf.phase === 'aim', 'an endless step is cut like a long one (one second)'); }
  }

  /* ---------- play at random ---------- */
  {
    let fine = true, why = '';
    const phases = ['aim', 'fly', 'boom', 'wait', 'over'];
    for (let seed = 1; seed <= 12; seed++) {
      const s = TK.create(seed, seed % 3, seed % 2 ? 'two' : 'cpu'), r = G.rng(seed * 7 + 1);
      for (let i = 0; i < 400 && fine; i++) {
        const a = r();
        if (a < 0.3) TK.aim(s, s.turn, r() * 120 - 20, r() * 130 - 10);
        else if (a < 0.45) TK.fire(s, s.turn);
        else TK.step(s, r() * 0.2);
        const bad = !phases.includes(s.phase) || s.tanks.some(t => !(t.hp >= 0 && t.hp <= TK.HP && t.ang >= TK.AMIN && t.ang <= TK.AMAX && t.pow >= TK.PMIN && t.pow <= TK.PMAX)) ||
          !s.g.every(y => Number.isInteger(y) && y >= 0 && y <= TK.H) || (s.over && s.winner === null) || (!s.over && s.winner !== null) || Math.abs(s.wind) > TK.LEVELS[s.level].wind ||
          (s.phase === 'fly') !== (s.shot !== null) || (s.phase === 'boom') !== (s.boom !== null) || s.count[0] > TK.MAXSHOTS || s.count[1] > TK.MAXSHOTS || s.tanks[0].x !== TK.LEFT || s.tanks[1].x !== TK.RIGHT ||
          (s.shot && ![s.shot.x, s.shot.y, s.shot.vx, s.shot.vy].every(Number.isFinite));
        if (bad) { fine = false; why = 'seed ' + seed + ' step ' + i + ' phase ' + s.phase; }
      }
    }
    ok(fine, 'twelve matches of random aiming, firing and stepping keep every number in range and every phase consistent (' + why + ')');
  }

  /* ---------- whole matches against the computer ---------- */
  if (deep) {
    const match = (seed, lv, bot) => {
      const s = TK.create(seed, lv, 'cpu'); let guard = 0;
      while (!s.over && guard++ < 20000) {
        if (s.turn === 0 && s.phase === 'aim') {
          if (bot === 'best') { const p = TK.plan(s, 0, false); TK.aim(s, 0, p.ang, p.pow); }
          TK.fire(s, 0);
        }
        TK.step(s, 0.05);
      }
      return s;
    };
    for (const lv of [0, 1, 2]) {
      let win = true, shots = 0;
      for (let seed = 1; seed <= 6; seed++) { const s = match(seed, lv, 'best'); if (!(s.over && s.winner === 0 && s.count[0] <= 4)) win = false; shots += s.count[0]; }
      ok(win, 'level ' + lv + ': a player with the best aim wins in four shots at most (' + (shots / 6).toFixed(1) + ' on average)');
    }
    const mean = lv => { let n = 0, k = 0; for (let seed = 1; seed <= 6; seed++) { const s = match(seed, lv, 'idle'); if (s.over && s.winner === 1) { n += s.count[1]; k++; } else n += 99; } return n / 6; };
    const e = mean(0), m = mean(1), h = mean(2);
    ok(e > m + 2 && m > h + 2 && h <= 8 && e < 40, 'a player that always fires the same shot is beaten sooner at every harder level (' + e.toFixed(1) + ', ' + m.toFixed(1) + ', ' + h.toFixed(1) + ' shots of the computer)');
  }
  return c;
}

const BREAKS = [
  /* the ground */
  ['no top limit for the ground', 'g.push(Math.max(TK.TOP, Math.round(', 'g.push((Math.round('],
  ['the hills have no height', 'base = 78 + (rnd() * 2 - 1) * 6', 'base = 78'],
  ['the flat part is wider than the pad', 'd = Math.abs(i - c) - TK.PAD;', 'd = Math.abs(i - c) - TK.PAD - 2;'],
  ['the flat part is narrower than the pad', 'd = Math.abs(i - c) - TK.PAD;', 'd = Math.abs(i - c) - TK.PAD + 3;'],
  ['there is no ramp', 'else { t = d / (TK.RAMP + 1); g[i] = Math.round(y + (g[i] - y) * t * t * (3 - 2 * t)); }', ''],
  ['the ramp is a straight line', 't * t * (3 - 2 * t)', 't'],
  ['the ramp is too short', 't = d / (TK.RAMP + 1);', 't = Math.min(1, d / (TK.RAMP - 3));'],
  ['the ramp is missing on the left', 'for (i = c - TK.PAD - TK.RAMP; i <= c + TK.PAD + TK.RAMP; i++) {', 'for (i = c - TK.PAD; i <= c + TK.PAD + TK.RAMP; i++) {'],
  ['the ramp is missing on the right', 'for (i = c - TK.PAD - TK.RAMP; i <= c + TK.PAD + TK.RAMP; i++) {', 'for (i = c - TK.PAD - TK.RAMP; i <= c + TK.PAD; i++) {'],
  ['only the left tank gets a pad', 'c = k === 0 ? TK.LEFT : TK.RIGHT;', 'c = TK.LEFT;'],
  ['a level that is not known is used as it is', 'lv = level === 0 || level === 2 ? level : 1', 'lv = level'],
  ['any mode is taken', "mode: mode === 'two' ? 'two' : 'cpu'", 'mode: mode'],
  ['the wind blows one way only', 'Math.round((rnd() * 2 - 1) * TK.LEVELS[lv].wind)', 'Math.round(rnd() * TK.LEVELS[lv].wind)'],
  ['the wind is not a whole number', 'Math.round((rnd() * 2 - 1) * TK.LEVELS[lv].wind)', '(rnd() * 2 - 1) * TK.LEVELS[lv].wind'],
  ['the ground under an x outside the field breaks', 's.g[clamp(Math.floor(x), 0, TK.W - 1)]', 's.g[Math.floor(x)]'],
  ['the ground under an x is rounded', 's.g[clamp(Math.floor(x), 0, TK.W - 1)]', 's.g[clamp(Math.round(x), 0, TK.W - 1)]'],
  ['clamping has no upper limit', 'return v < a ? a : v > b ? b : v;', 'return v < a ? a : v;'],
  ['clamping has no lower limit', 'return v < a ? a : v > b ? b : v;', 'return v > b ? b : v;'],
  /* the barrel and the shell */
  ['the right tank shoots the wrong way from its barrel', 'x: t.x + TK.dir(k) * Math.cos(a) * TK.BARREL', 'x: t.x + Math.cos(a) * TK.BARREL'],
  ['the barrel points down', 'surf(s, t.x) - TK.TH + 1 - Math.sin(a) * TK.BARREL', 'surf(s, t.x) - TK.TH + 1 + Math.sin(a) * TK.BARREL'],
  ['the barrel forgets the tank\'s angle', '(ang === undefined ? t.ang : ang)', '(ang === undefined ? 45 : ang)'],
  ['the right tank shoots to the right', 'vx: TK.dir(k) * Math.cos(a) * v', 'vx: Math.cos(a) * v'],
  ['the shell flies down', 'vy: -Math.sin(a) * v', 'vy: Math.sin(a) * v'],
  ['power does not give speed', 'v = pow * TK.VK', 'v = pow'],
  ['there is no gravity', 'sh.vy += TK.G * d;', ''],
  ['there is no wind', 'sh.vx += s.wind * d;', ''],
  ['the wind blows the other way', 'sh.vx += s.wind * d;', 'sh.vx -= s.wind * d;'],
  ['a gone shell has a burst', 'return r === 2 ? { x: sh.x, y: sh.y } : null;', 'return { x: sh.x, y: sh.y };'],
  /* what a shell hits */
  ['a shell that crosses the left border by a little is gone', 'if (x < -3 || x > TK.W + 3 || y > TK.H + 3) return 1;', 'if (x < 0 || x > TK.W + 3 || y > TK.H + 3) return 1;'],
  ['a shell can go far beyond the right edge', 'if (x < -3 || x > TK.W + 3 || y > TK.H + 3) return 1;', 'if (x < -3 || x > TK.W + 30 || y > TK.H + 3) return 1;'],
  ['a shell that falls beside the field never ends', 'if (x < -3 || x > TK.W + 3 || y > TK.H + 3) return 1;', 'if (x < -3 || x > TK.W + 3) return 1;'],
  ['a shell that falls beside the field is gone too late', 'if (x < -3 || x > TK.W + 3 || y > TK.H + 3) return 1;', 'if (x < -3 || x > TK.W + 3 || y > TK.H + 30) return 1;'],
  ['the box of a tank is too narrow', 'Math.abs(x - t.x) <= TK.TW / 2 + 0.5', 'Math.abs(x - t.x) <= TK.TW / 2 - 0.5'],
  ['the box of a tank is too wide', 'Math.abs(x - t.x) <= TK.TW / 2 + 0.5', 'Math.abs(x - t.x) <= TK.TW / 2 + 3'],
  ['the box of a tank is too low', 'y >= ty - TK.TH - 0.5', 'y >= ty - 0.5'],
  ['the box of a tank is too high', 'y >= ty - TK.TH - 0.5', 'y >= ty - TK.TH - 4'],
  ['the ground is not hit', 'if (x >= 0 && x < TK.W && y >= s.g[Math.floor(x)]) return 2;', ''],
  ['a tank cannot be hit', 'if (Math.abs(x - t.x) <= TK.TW / 2 + 0.5 && y >= ty - TK.TH - 0.5 && y <= ty + 0.5) return 2;', ''],
  ['the second tank cannot be hit', 'for (k = 0; k < 2; k++) {\n      t = s.tanks[k]; ty = surf(s, t.x);', 'for (k = 0; k < 1; k++) {\n      t = s.tanks[k]; ty = surf(s, t.x);'],
  ['the steps of a shell are too coarse', 'Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy) * h / px)', 'Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy) * h / (px * 40))'],
  ['a lost shell is not reported', "s.shot = null; s.ev.push('gone'); s.phase = 'wait'; s.pause = TK.WAIT;", "s.shot = null; s.phase = 'wait'; s.pause = TK.WAIT;"],
  ['a lost shell passes the turn at once', "s.ev.push('gone'); s.phase = 'wait'; s.pause = TK.WAIT;", "s.ev.push('gone'); s.phase = 'wait'; s.pause = 0;"],
  ['a lost shell makes a burst', "if (r === 2) burst(s, s.shot.x, s.shot.y);\n      else if (r === 1)", "if (r) burst(s, s.shot.x, s.shot.y);\n      else if (r === 1)"],
  /* the bite and the damage */
  ['the bite is made before the damage', 'blast(s, x, y); carve(s, x, y);', 'carve(s, x, y); blast(s, x, y);'],
  ['no bite', 'blast(s, x, y); carve(s, x, y);', 'blast(s, x, y);'],
  ['the bite eats walls at their foot', 'if (lo < s.g[x] && hi > s.g[x])', 'if (hi > s.g[x])'],
  ['the bite does not reach a rim that touches the surface', 'if (lo < s.g[x] && hi > s.g[x])', 'if (lo < s.g[x] - 1 && hi > s.g[x])'],
  ['the bite can leave the field', 's.g[x] = Math.min(TK.H, Math.ceil(hi));', 's.g[x] = Math.ceil(hi);'],
  ['the bite is rounded the wrong way', 's.g[x] = Math.min(TK.H, Math.ceil(hi));', 's.g[x] = Math.min(TK.H, Math.floor(hi));'],
  ['the bite is one column short', 'x <= Math.floor(cx + R); x++', 'x < Math.floor(cx + R); x++'],
  ['the bite is one column short on the left', 'x = Math.ceil(cx - R)', 'x = Math.ceil(cx - R) + 1'],
  ['the bite is a square', 'hc = Math.sqrt(R * R - (x - cx) * (x - cx));', 'hc = R;'],
  ['the damage does not depend on the distance', 'dmg = Math.max(1, Math.round(TK.DMG * (1 - d / TK.BLAST)));', 'dmg = TK.DMG;'],
  ['the damage can be nothing inside the blast', 'dmg = Math.max(1, Math.round(TK.DMG * (1 - d / TK.BLAST)));', 'dmg = Math.round(TK.DMG * (1 - d / TK.BLAST));'],
  ['the damage is rounded down', 'dmg = Math.max(1, Math.round(TK.DMG * (1 - d / TK.BLAST)));', 'dmg = Math.max(1, Math.floor(TK.DMG * (1 - d / TK.BLAST)));'],
  ['the blast has no edge of its own', 'if (d < TK.BLAST) {', 'if (d <= TK.BLAST) {'],
  ['the blast reaches too far', 'if (d < TK.BLAST) {', 'if (d < TK.BLAST + 2) {'],
  ['health goes below nothing', 't.hp = Math.max(0, t.hp - dmg);', 't.hp = t.hp - dmg;'],
  ['the damage is not kept', 's.hurt[k] = dmg;', ''],
  ['the damage is kept from burst to burst', 's.hurt = [0, 0];\n    for (k = 0; k < 2; k++) {\n      t = s.tanks[k];\n      d = dist', 'for (k = 0; k < 2; k++) {\n      t = s.tanks[k];\n      d = dist'],
  ['the distance is measured to the ground under the tank', 'surf(s, t.x) - TK.TH / 2);', 'surf(s, t.x));'],
  ['a burst is not reported', "s.ev.push('boom');", ''],
  ['a hit is reported when nobody is hurt', 'if (s.hurt[0] || s.hurt[1]) s.ev.push', 'if (true) s.ev.push'],
  ['a hit is not reported when the second tank is hurt', 'if (s.hurt[0] || s.hurt[1]) s.ev.push', 'if (s.hurt[0]) s.ev.push'],
  /* aiming and firing */
  ['anyone can aim', 'function can(s, k) { return !s.over && s.phase === \'aim\' && k === s.turn && !(s.mode === \'cpu\' && k === 1); }', 'function can(s, k) { return !s.over && s.phase === \'aim\' && !(s.mode === \'cpu\' && k === 1); }'],
  ['the computer\'s tank can be set by hand', 'k === s.turn && !(s.mode === \'cpu\' && k === 1); }', 'k === s.turn; }'],
  ['aiming works while the shell flies', "return !s.over && s.phase === 'aim' && k", 'return !s.over && k'],
  ['aiming works after the end', "return !s.over && s.phase === 'aim' && k", "return s.phase === 'aim' && k"],
  ['a number that is not one is taken', "if (typeof ang === 'number' && ang === ang) t.ang = clamp(ang, TK.AMIN, TK.AMAX);", 'if (ang !== undefined) t.ang = clamp(ang, TK.AMIN, TK.AMAX);'],
  ['NaN is taken for the angle', "typeof ang === 'number' && ang === ang", "typeof ang === 'number'"],
  ['NaN is taken for the power', "typeof pow === 'number' && pow === pow", "typeof pow === 'number'"],
  ['the angle is not limited', 't.ang = clamp(ang, TK.AMIN, TK.AMAX);', 't.ang = ang;'],
  ['the power is not limited', 't.pow = clamp(pow, TK.PMIN, TK.PMAX);', 't.pow = pow;'],
  ['a shot is not counted', 's.count[k]++; s.phase = \'fly\';', "s.phase = 'fly';"],
  ['a shot is not reported', "s.ev.push('fire');", ''],
  ['firing does not start the flight', "s.count[k]++; s.phase = 'fly';", "s.count[k]++; s.phase = 'aim';"],
  /* turns */
  ['the turn does not pass', 's.turn = 1 - s.turn;', ''],
  ['the wind never changes', 's.wind = clamp(Math.round(s.wind + (s.rnd() * 2 - 1) * wmax * 0.6), -wmax, wmax);', ''],
  ['the wind changes too much', '(s.rnd() * 2 - 1) * wmax * 0.6)', '(s.rnd() * 2 - 1) * wmax * 3)'],
  ['the wind has no limit', 's.wind = clamp(Math.round(s.wind + (s.rnd() * 2 - 1) * wmax * 0.6), -wmax, wmax);', 's.wind = Math.round(s.wind + (s.rnd() * 2 - 1) * wmax * 0.6);'],
  ['the wind is not whole', 's.wind = clamp(Math.round(s.wind + (s.rnd() * 2 - 1) * wmax * 0.6), -wmax, wmax);', 's.wind = clamp(s.wind + (s.rnd() * 2 - 1) * wmax * 0.6, -wmax, wmax);'],
  ['a turn is not reported', "s.phase = 'aim'; s.ai = null; s.ev.push('turn');", "s.phase = 'aim'; s.ai = null;"],
  ['the burst shows for too short a time', 'if (s.boom.t >= TK.BOOM) settle(s);', 'if (s.boom.t >= TK.BOOM / 3) settle(s);'],
  ['the wait after a lost shell is too short', 'if (s.pause <= 0) next(s);', 'if (s.pause <= TK.WAIT) next(s);'],
  ['the limit comes too soon', 'if (s.count[0] >= TK.MAXSHOTS && s.count[1] >= TK.MAXSHOTS)', 'if (s.count[0] >= TK.MAXSHOTS || s.count[1] >= TK.MAXSHOTS)'],
  ['the limit comes one shot late', 'if (s.count[0] >= TK.MAXSHOTS && s.count[1] >= TK.MAXSHOTS)', 'if (s.count[0] > TK.MAXSHOTS && s.count[1] > TK.MAXSHOTS)'],
  ['the limit is won by the one with less health', 'a > b ? 0 : a < b ? 1 : -1', 'a > b ? 1 : a < b ? 0 : -1'],
  ['the limit has no draw', 'a > b ? 0 : a < b ? 1 : -1', 'a > b ? 0 : 1'],
  /* the end */
  ['a dead tank does not end the match', 'if (d0 || d1) end(s, d0 && d1 ? -1 : d0 ? 1 : 0);', 'if (false) end(s, d0 && d1 ? -1 : d0 ? 1 : 0);'],
  ['the wrong player wins', 'end(s, d0 && d1 ? -1 : d0 ? 1 : 0)', 'end(s, d0 && d1 ? -1 : d0 ? 0 : 1)'],
  ['two dead tanks are not a draw', 'end(s, d0 && d1 ? -1 : d0 ? 1 : 0)', 'end(s, d0 ? 1 : 0)'],
  ['the end is not reported', "s.winner = winner; s.ev.push('over'); }", 's.winner = winner; }'],
  ['the end does not stop the match', "function end(s, winner) { s.over = true; s.phase = 'over';", "function end(s, winner) { s.over = false; s.phase = 'over';"],
  ['a win is a loss', "s.winner === 0 ? 'win' : s.winner === 1 ? 'lose' : 'draw'", "s.winner === 0 ? 'lose' : s.winner === 1 ? 'win' : 'draw'"],
  ['a result before the end', "return !s.over ? '' :", "return false ? '' :"],
  ['a lost match scores', 'return s.over && s.mode === \'cpu\' && s.winner === 0 ? s.count[0] : 0;', 'return s.over && s.mode === \'cpu\' ? s.count[0] : 0;'],
  ['a win against a person scores', 'return s.over && s.mode === \'cpu\' && s.winner === 0 ? s.count[0] : 0;', 'return s.over && s.winner === 0 ? s.count[0] : 0;'],
  ['the score is the shots of the other', 's.winner === 0 ? s.count[0] : 0;', 's.winner === 0 ? s.count[1] : 0;'],
  /* the computer */
  ['the computer does not think', 'a.wait = TK.LEVELS[s.level].think;', 'a.wait = 0;'],
  ['the computer thinks too long', 'a.wait = TK.LEVELS[s.level].think;', 'a.wait = TK.LEVELS[s.level].think * 3;'],
  ['the think does not run down', 'if (a.wait > 0) { a.wait -= h; return; }', 'if (a.wait > 0) { return; }'],
  ['the barrel turns too slowly', 'Math.abs(da) <= TK.TURN.a * h ? a.ang : t.ang + (da > 0 ? 1 : -1) * TK.TURN.a * h;', 'Math.abs(da) <= TK.TURN.a * h / 4 ? a.ang : t.ang + (da > 0 ? 1 : -1) * TK.TURN.a * h / 4;'],
  ['the barrel turns the wrong way', 't.ang + (da > 0 ? 1 : -1) * TK.TURN.a * h;', 't.ang + (da > 0 ? -1 : 1) * TK.TURN.a * h;'],
  ['the power changes the wrong way', 't.pow + (dp > 0 ? 1 : -1) * TK.TURN.p * h;', 't.pow + (dp > 0 ? -1 : 1) * TK.TURN.p * h;'],
  ['the power is set at once', 't.pow = Math.abs(dp) <= TK.TURN.p * h ? a.pow : t.pow + (dp > 0 ? 1 : -1) * TK.TURN.p * h;', 't.pow = a.pow;'],
  ['the computer fires when one number is right', 'if (t.ang === a.ang && t.pow === a.pow)', 'if (t.ang === a.ang || t.pow === a.pow)'],
  ['the computer never fires', 'if (t.ang === a.ang && t.pow === a.pow) { s.ai = null; launch(s); }', 'if (t.ang === a.ang && t.pow === a.pow) { s.ai = null; }'],
  ['the computer plays on the human\'s turn too', "if (s.mode === 'cpu' && s.turn === 1) think(s, h);", "if (s.mode === 'cpu') think(s, h);"],
  ['the computer plays for a person', "if (s.mode === 'cpu' && s.turn === 1) think(s, h);", 'if (s.turn === 1) think(s, h);'],
  ['the computer plans without its mistakes', 'a = s.ai = TK.plan(s, 1, true);', 'a = s.ai = TK.plan(s, 1, false);'],
  ['the mistake is in the wrong place', 'A += (s.rnd() * 2 - 1) * L.errA;', 'A += (s.rnd() * 2 - 1) * L.errP;'],
  ['the power mistake is ten times bigger', 'P *= 1 + (s.rnd() * 2 - 1) * L.errP / 100;', 'P *= 1 + (s.rnd() * 2 - 1) * L.errP / 10;'],
  ['the power mistake is added instead of multiplied', 'P *= 1 + (s.rnd() * 2 - 1) * L.errP / 100;', 'P += (s.rnd() * 2 - 1) * L.errP / 100;'],
  ['the mistake can leave the barrel\'s limits', 'return { ang: clamp(A, TK.AMIN, TK.AMAX), pow: clamp(P, TK.PMIN, TK.PMAX) };', 'return { ang: A, pow: P };'],
  ['the search ignores the side it shoots to', 'sgn = TK.dir(k), ut = sgn * (foe.x - me.x)', 'sgn = 1, ut = sgn * (foe.x - me.x)'],
  ['the search does not mind its own tank', 'if (!r || dist(r.x, r.y, me.x, my) < TK.BLAST + 2) continue;', 'if (!r) continue;'],
  ['the search has no way out', 'if (!best) best = { ang: 45, pow: 60 };', 'if (!best) best = { ang: 45, pow: 100 };'],
  ['the halving is the wrong way round', 'if (reach(a, mid, px) >= ut) hi = mid; else lo = mid + 1;', 'if (reach(a, mid, px) < ut) hi = mid; else lo = mid + 1;'],
  ['the search looks only at the better power', 'for (p = lo; p >= lo - 1 && p >= TK.PMIN; p--) {', 'for (p = lo; p >= lo && p >= TK.PMIN; p--) {'],
  ['the search does not refine', 'if (best) pass(best.ang - 3, best.ang + 3, 1, TK.PX);', ''],
  ['the search refines only to one side', 'pass(best.ang - 3, best.ang + 3, 1, TK.PX);', 'pass(best.ang, best.ang + 3, 1, TK.PX);'],
  ['the rough search is too rough', 'pass(TK.AMIN, TK.AMAX, 4, TK.ROUGH);', 'pass(TK.AMIN, TK.AMAX, 40, TK.ROUGH);'],
  ['the refined search is as rough', 'pass(best.ang - 3, best.ang + 3, 1, TK.PX);', 'pass(best.ang - 3, best.ang + 3, 1, TK.ROUGH);'],
  /* steps */
  ['a broken step is taken', "if (typeof dt !== 'number' || !(dt > 0)) return;", ''],
  ['a step that is not a number is taken', "if (typeof dt !== 'number' || !(dt > 0)) return;", 'if (!(dt > 0)) return;'],
  ['a step of nothing or less is taken', "if (typeof dt !== 'number' || !(dt > 0)) return;", "if (typeof dt !== 'number') return;"],
  ['a huge step is not limited', 'if (dt > 1) dt = 1;', ''],
  ['time is not kept between steps', 's.acc += dt;', 's.acc = dt;'],
  ['a tick is not a sixtieth of a second', 'var STEP = 1 / 60,', 'var STEP = 1 / 30,']
];

const n = S.run(battery, BREAKS, 150);
S.purity();
S.end();
