/* node tests/games-duel.test.js: the rules of «مضربان» (the paddle duel) in assets/www/games-duel-core.js.
   1) the real file: the serve, the walls, the bars and the angle they give, the speed, the points and the end of a match, the keys and the finger, the three levels of the computer,
      and bots that play whole matches (alone against the computer and two bots against each other) while the invariants are checked after every step
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice, so a check that can no longer fail is found here
   3) the file itself: plain ES5, no page, no storage, no network, no clock, no random number except the seeded one, and games-core.js left as it was
   FAYYAD_ROOT=<dir> points at another copy of the work folder (used by nobody but a mutation run). */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.FAYYAD_ROOT || path.join(__dirname, '..');
const WWW = path.join(ROOT, 'assets', 'www');
const CORE = fs.readFileSync(path.join(WWW, 'games-core.js'), 'utf8');
const SRC = fs.readFileSync(path.join(WWW, 'games-duel-core.js'), 'utf8');

function load(source, withCore) {
  const ctx = vm.createContext({});
  if (withCore !== false) vm.runInContext(CORE, ctx, { filename: 'games-core.js' });
  vm.runInContext(source, ctx, { filename: 'games-duel-core.js' });
  return { G: vm.runInContext('typeof GAMEC === "undefined" ? undefined : GAMEC', ctx), ctx: ctx };
}

/* a bot that moves one bar: it looks every `react` seconds, aims at where the ball will arrive (+ a little error), meets the ball with the edge of the bar when `attack` is set
   (to send it away from the other bar), sometimes misjudges a ball on purpose (`miss`) and slides at most `spd` px/s */
function mkBot(G, skill, seed, side) {
  const rnd = G.rng((seed ^ 0x5bd1e995) >>> 0), st = { wait: 0, tx: 64, slip: 0, was: false };
  return function (s, dt) {
    const mine = s[side], other = s[side === 'a' ? 'b' : 'a'], b = s.ball;
    const incoming = side === 'a' ? b.vy > 0 : b.vy < 0;
    st.wait -= dt;
    if (incoming && !st.was) { st.slip = 0; if (rnd() < (skill.miss || 0)) st.slip = (rnd() < 0.5 ? -1 : 1) * (22 + rnd() * 10); }
    st.was = incoming;
    if (st.wait <= 0) {
      st.wait = skill.react;
      if (incoming) {
        const r = b.r, ty = side === 'a' ? mine.y - r : mine.y + mine.h + r, span = s.w - 2 * r;
        const t = (ty - b.y) / b.vy;
        const x = b.x + b.vx * t - r;
        let m = ((x % (2 * span)) + 2 * span) % (2 * span); if (m > span) m = 2 * span - m;
        const land = m + r;
        const off = skill.attack ? ((other.x + other.w / 2) < s.w / 2 ? 1 : -1) * skill.attack : 0;
        st.tx = land - off + (rnd() * 2 - 1) * skill.err + st.slip;
      } else st.tx = s.w / 2;
    }
    const cx = mine.x + mine.w / 2, d = st.tx - cx, mv = Math.min(Math.abs(d), skill.spd * dt);
    return cx + (d > 0 ? mv : -mv);
  };
}
const SKILL = {
  casual: { react: 0.25, err: 8, spd: 90, attack: 0, miss: 0.14 },
  decent: { react: 0.16, err: 6, spd: 130, attack: 6, miss: 0.07 },
  perfect: { react: 0.02, err: 0, spd: 400, attack: 12, miss: 0 },
  idle: null
};

function battery(L, deep) {
  const G = L.G, f = []; let n = 0;
  const ok = (c, m) => { n++; if (!c) f.push(m); };
  const DU = G.duel;
  const near = (a, b, e) => Math.abs(a - b) <= (e === undefined ? 1e-6 : e);
  const drain = s => s.ev.splice(0);
  const has = (e, k) => e.indexOf(k) >= 0;
  /* play `secs` seconds in steps of at most a quarter of a second (one step is never longer than half a second) */
  const adv = (s, secs, inp) => { let left = secs; while (left > 1e-12) { const d = Math.min(0.25, left); DU.step(s, d, inp); left -= d; } return s; };
  const fresh = (seed, mode, level) => DU.create(seed === undefined ? 7 : seed, mode, level);
  /* put the ball somewhere and make the serve wait over */
  const put = (s, x, y, vx, vy) => { s.ball.x = x; s.ball.y = y; s.ball.vx = vx; s.ball.vy = vy; s.serve.t = 0; return s; };

  /* ---------- the start ---------- */
  {
    const s = fresh(7);
    ok(s.w === 128 && s.h === 176, 'the court is 128 x 176');
    ok(near(s.ball.x, 64) && near(s.ball.y, 88) && s.ball.vx === 0 && s.ball.vy === 0, 'the ball waits in the middle');
    ok(s.pa === 0 && s.pb === 0 && s.over === '' && s.hits === 0, 'a new match is 0 : 0');
    ok(s.a.y > s.b.y && near(s.a.x + s.a.w / 2, 64) && near(s.b.x + s.b.w / 2, 64), 'your bar is the lower one and both bars start in the middle');
    ok(s.a.w === DU.PADW && s.a.h === DU.PADH && s.b.w === DU.PADW, 'the bars have the size of the constants');
    ok(s.mode === 'cpu' && s.level === 0, 'by default it is against the computer, easy');
    ok(fresh(7, 'two').mode === 'two' && fresh(7, 'x').mode === 'cpu', 'only the word two gives a match for two people');
    ok(fresh(7, 'cpu', 1).level === 1 && fresh(7, 'cpu', 2).level === 2 && fresh(7, 'cpu', 5).level === 0 && fresh(7, 'cpu', '2').level === 0 && fresh(7, 'cpu', -1).level === 0, 'the level is 0, 1 or 2 and anything else is 0');
    ok(DU.WIN === 7, 'the first to 7 wins');
    ok(!!fresh(undefined) && !!fresh(NaN) && !!fresh(-5) && !!fresh(2 ** 40), 'a missing, broken, negative or huge seed still gives a match');
  }

  /* ---------- the serve ---------- */
  {
    const s = fresh(7);
    DU.step(s, 0.5);
    ok(s.ball.vx === 0 && s.ball.vy === 0 && near(s.ball.y, 88), 'the ball still waits after half a second');
    ok(drain(s).indexOf('serve') < 0, 'no serve event while it waits');
    DU.step(s, 0.45);
    const e = drain(s), sp = Math.sqrt(s.ball.vx * s.ball.vx + s.ball.vy * s.ball.vy);
    ok(has(e, 'serve'), 'the serve event comes when it leaves');
    ok(near(sp, DU.TUNE.BASE, 1e-9), 'it leaves at the base speed');
    ok(s.ball.vy < 0, 'the first serve goes up, to the other bar');
    ok(Math.abs(Math.atan2(s.ball.vx, -s.ball.vy)) <= DU.TUNE.LAUNCH + 1e-9, 'its angle is inside the launch angle');
    let left = 0, right = 0, within = true;
    for (let i = 0; i < 200; i++) {
      const t = fresh(1000 + i); adv(t, 0.95);
      const a = Math.atan2(t.ball.vx, -t.ball.vy);
      if (a < 0) left++; else right++;
      if (Math.abs(a) > DU.TUNE.LAUNCH + 1e-9) within = false;
    }
    ok(left > 40 && right > 40, 'the serve goes to both sides (' + left + ' left, ' + right + ' right of 200)');
    ok(within, 'no serve is outside the launch angle');
    ok(DU.TUNE.LAUNCH > 0 && DU.TUNE.LAUNCH <= 0.6, 'the launch angle is a modest 0.6 rad or less off straight');
  }

  /* ---------- the walls ---------- */
  {
    const s = put(fresh(7, 'two'), 124, 88, 80, -30);
    DU.step(s, 0.1);
    ok(s.ball.vx < 0 && s.ball.x <= s.w - s.ball.r + 1e-9, 'the right wall sends the ball back');
    ok(has(drain(s), 'wall'), 'a wall hit gives the wall event');
    const t = put(fresh(7, 'two'), 4, 88, -80, -30);
    DU.step(t, 0.1);
    ok(t.ball.vx > 0 && t.ball.x >= t.ball.r - 1e-9, 'the left wall sends the ball back');
    ok(near(Math.hypot(t.ball.vx, t.ball.vy), Math.hypot(80, 30), 1e-9), 'a wall keeps the speed');
    ok(near(t.ball.vy, -30, 1e-9), 'a wall leaves the up and down speed alone');
  }

  /* ---------- your bar: the angle ---------- */
  {
    const s = put(fresh(7, 'two'), 64, 150, 0, 84);
    s.a.x = 64 - 13;
    DU.step(s, 0.1);
    const e = drain(s);
    ok(has(e, 'hit'), 'a hit gives the hit event');
    ok(s.ball.vy < 0, 'a hit on your bar sends the ball up');
    ok(near(s.ball.vx, 0, 1e-6), 'a hit in the middle of the bar goes straight');
    ok(s.hits === 1, 'the hit is counted');
    ok(near(Math.hypot(s.ball.vx, s.ball.vy), DU.TUNE.BASE + DU.TUNE.STEP, 1e-9), 'the ball is a little faster after a hit');
    ok(s.ball.y <= s.a.y - s.ball.r + 1e-9, 'the ball is put above the bar, not inside it');

    const r = put(fresh(7, 'two'), 64 + 13, 150, 0, 84); r.a.x = 64 - 13; DU.step(r, 0.1);
    ok(r.ball.vx > 0 && r.ball.vy < 0, 'a hit on the right end of the bar goes up and to the right');
    const l = put(fresh(7, 'two'), 64 - 13, 150, 0, 84); l.a.x = 64 - 13; DU.step(l, 0.1);
    ok(l.ball.vx < 0 && l.ball.vy < 0, 'a hit on the left end of the bar goes up and to the left');
    ok(near(r.ball.vx, -l.ball.vx, 1e-6) && near(r.ball.vy, l.ball.vy, 1e-6), 'the two ends are mirror images');
    const ang = Math.atan2(r.ball.vx, -r.ball.vy);
    ok(ang > 0.5 && ang <= DU.TUNE.ANG + 1e-9, 'the end of the bar gives a wide but not the widest angle (' + ang.toFixed(2) + ' rad)');
    const mid = put(fresh(7, 'two'), 64 + 6, 150, 0, 84); mid.a.x = 64 - 13; DU.step(mid, 0.1);
    const angMid = Math.atan2(mid.ball.vx, -mid.ball.vy);
    ok(angMid > 0 && angMid < ang, 'a hit between the middle and the end gives an angle between');
    const edge = put(fresh(7, 'two'), 64 + 13 + 2.5, 150, 0, 84); edge.a.x = 64 - 13; DU.step(edge, 0.1);
    ok(near(Math.atan2(edge.ball.vx, -edge.ball.vy), DU.TUNE.ANG, 1e-6), 'the very edge gives the widest angle');
    const miss = put(fresh(7, 'two'), 64 + 13 + 2.5 + 2, 150, 0, 84); miss.a.x = 64 - 13; DU.step(miss, 0.1);
    ok(miss.ball.vy > 0 && miss.hits === 0, 'a ball past the end of the bar is not a hit');
  }

  /* ---------- the other bar ---------- */
  {
    const s = put(fresh(7, 'two'), 64, 22, 0, -84); s.b.x = 64 - 13;
    DU.step(s, 0.1);
    ok(has(drain(s), 'hit') && s.ball.vy > 0, 'a hit on the top bar sends the ball down');
    ok(near(s.ball.vx, 0, 1e-6) && s.hits === 1, 'in the middle it goes straight and counts');
    ok(s.ball.y >= s.b.y + s.b.h + s.ball.r - 1e-9, 'the ball is put below the top bar');
    const r = put(fresh(7, 'two'), 64 + 12, 22, 0, -84); r.b.x = 64 - 13; DU.step(r, 0.1);
    const l = put(fresh(7, 'two'), 64 - 12, 22, 0, -84); l.b.x = 64 - 13; DU.step(l, 0.1);
    ok(r.ball.vx > 0 && l.ball.vx < 0 && near(r.ball.vx, -l.ball.vx, 1e-6), 'the top bar turns the ball to the side it was hit on, both ways alike');
  }

  /* ---------- the speed ---------- */
  {
    const s = fresh(7);
    ok(near(DU.speed(s), DU.TUNE.BASE), 'no hits: the base speed');
    s.hits = 5; ok(near(DU.speed(s), DU.TUNE.BASE + 5 * DU.TUNE.STEP), 'five hits: five steps faster');
    s.hits = 100000; ok(near(DU.speed(s), DU.TUNE.MAXV), 'it never goes past the top speed');
    let prev = 0, mono = true;
    for (let i = 0; i < 60; i++) { s.hits = i; const v = DU.speed(s); if (v < prev) mono = false; prev = v; }
    ok(mono, 'the speed never drops while the rally goes on');
    ok(DU.TUNE.BASE < DU.TUNE.MAXV && DU.TUNE.STEP > 0, 'the base is under the top and the step is positive');
  }

  /* ---------- a point, the serve after it, the end ---------- */
  {
    const s = put(fresh(7, 'two'), 20, 175, 0, 84); s.hits = 6;
    DU.step(s, 0.1);
    const e = drain(s);
    ok(s.pb === 1 && s.pa === 0, 'a ball past your bar is a point for the top one');
    ok(has(e, 'point') && !has(e, 'over'), 'the point event comes, and not the end');
    ok(s.last === 'b', 'the last point is remembered');
    ok(near(s.ball.x, 64) && near(s.ball.y, 88) && s.ball.vx === 0 && s.ball.vy === 0, 'the ball goes back to the middle and waits');
    ok(s.hits === 0, 'the speed starts again');
    ok(s.serve.to === 1, 'the next serve goes down, to the side that lost the point');
    adv(s, 1);
    ok(s.ball.vy > 0 && near(Math.hypot(s.ball.vx, s.ball.vy), DU.TUNE.BASE, 1e-6), 'and it goes down at the base speed');

    const t = put(fresh(7, 'two'), 20, 1, 0, -84);
    t.b.x = 100;
    DU.step(t, 0.2);
    ok(t.pa === 1 && t.pb === 0 && t.last === 'a', 'a ball past the top bar is a point for you');
    ok(t.serve.to === -1, 'the next serve goes up');
  }
  {
    const s = put(fresh(7, 'two'), 20, 1, 0, -84); s.b.x = 100; s.pa = 6;
    DU.step(s, 0.2);
    const e = drain(s);
    ok(s.pa === 7 && s.over === 'a' && has(e, 'over') && has(e, 'point'), 'the seventh point ends the match for you');
    const snap = JSON.stringify([s.a, s.b, s.ball, s.pa, s.pb, s.time, s.over]);
    DU.step(s, 0.5, { aimA: 10 }); DU.step(s, 0.5);
    ok(JSON.stringify([s.a, s.b, s.ball, s.pa, s.pb, s.time, s.over]) === snap, 'after the end nothing moves any more');
    ok(drain(s).length === 0, 'and no more events come');
    const t = put(fresh(7, 'two'), 20, 175, 0, 84); t.pb = 6; t.a.x = 100;
    DU.step(t, 0.2);
    ok(t.pb === 7 && t.over === 'b' && has(drain(t), 'over'), 'the seventh point ends the match for the other side');
    const u = put(fresh(7, 'two'), 20, 175, 0, 84); u.pb = 5; u.pa = 6; u.a.x = 100;
    DU.step(u, 0.2);
    ok(u.pb === 6 && u.over === '', 'six all but one is not the end');
  }

  /* ---------- the keys and the finger ---------- */
  {
    const s = fresh(7, 'two'); s.serve.t = 5;
    DU.step(s, 0.1, { dirA: 1 });
    ok(near(s.a.x + s.a.w / 2, 64 + DU.TUNE.KEYSPEED * 0.1, 1e-9), 'a key moves the bar at the key speed');
    adv(s, 5, { dirA: 1 });
    ok(near(s.a.x, s.w - s.a.w, 1e-9), 'and the bar stops at the right wall');
    adv(s, 5, { dirA: -1 });
    ok(near(s.a.x, 0, 1e-9), 'and at the left wall');
    DU.step(s, 0.01, { aimA: 40 });
    ok(near(s.a.x + s.a.w / 2, 40, 1e-9), 'a finger puts the middle of the bar under it');
    DU.step(s, 0.01, { aimA: -50 }); ok(near(s.a.x, 0), 'a finger far to the left stops at the wall');
    DU.step(s, 0.01, { aimA: 900 }); ok(near(s.a.x, s.w - s.a.w), 'a finger far to the right stops at the wall');
    DU.step(s, 0.01, { aimA: 30, dirA: 1 }); ok(near(s.a.x + s.a.w / 2, 30), 'the finger wins over the key');
    DU.step(s, 0.01, { aimB: 100 }); ok(near(s.b.x + s.b.w / 2, 100), 'in a match for two the second finger moves the top bar');
    DU.step(s, 0.1, { dirB: -1 }); ok(near(s.b.x + s.b.w / 2, 100 - DU.TUNE.KEYSPEED * 0.1, 1e-9), 'and the second key too');
    const c = fresh(7, 'cpu'); c.serve.t = 5;
    DU.step(c, 0.01, { aimB: 5, dirB: -1 });
    ok(c.b.x > 20, 'against the computer the second finger and key are ignored');
    const k = fresh(7, 'two'); k.serve.t = 5; DU.step(k, 0.1, { dirA: 0 }); ok(near(k.a.x, 51), 'no key and no finger leaves the bar where it is');
  }

  /* ---------- odd times ---------- */
  {
    const s = fresh(7);
    const a = JSON.stringify([s.a, s.b, s.ball, s.time]);
    DU.step(s, 0); DU.step(s, -1); DU.step(s, NaN); DU.step(s, undefined); DU.step(s, '0.5');
    ok(JSON.stringify([s.a, s.b, s.ball, s.time]) === a, 'a time of nothing, below nothing, not a number or text changes nothing');
    /* inside the sandbox with a time limit, so a file that loops for ever is a failed check and not a hung test */
    let endless = false;
    try { endless = vm.runInContext('(function () { var s = GAMEC.duel.create(7); GAMEC.duel.step(s, Infinity); return isFinite(s.time) && s.time <= 0.5 + 1e-9 && isFinite(s.ball.y); })()', L.ctx, { timeout: 3000 }); } catch (e) { endless = false; }
    ok(endless, 'an endless time is cut to half a second');
    const t = fresh(7); DU.step(t, 1e9);
    ok(isFinite(t.ball.x) && isFinite(t.ball.y) && t.time <= 0.5 + 1e-9, 'a huge time is cut too');
    const u = put(fresh(7, 'two'), 64, 140, 0, 175); u.a.x = 51; u.hits = 100;
    DU.step(u, 0.5);
    ok(u.ball.vy < 0 && u.hits === 101, 'even after a long pause a ball does not pass through the bar');
    const v = put(fresh(7, 'two'), 64, 36, 0, -175); v.b.x = 51; v.hits = 100;
    DU.step(v, 0.5);
    ok(v.ball.vy > 0, 'nor through the top bar');
  }

  /* ---------- where the ball will land ---------- */
  {
    const rnd = G.rng(99); let worst = 0, cnt = 0;
    for (let i = 0; i < 300; i++) {
      const s = fresh(7);
      const x = 3 + rnd() * 122, y = 40 + rnd() * 120, sp = 84 + rnd() * 90, a = (rnd() * 2 - 1) * 1.05;
      put(s, x, y, sp * Math.sin(a), -sp * Math.cos(a));
      const guess = DU.predict(s);
      /* the same ball moved in very small steps with only walls in the way */
      let bx = x, by = y, vx = s.ball.vx; const vy = s.ball.vy, r = s.ball.r, ty = s.b.y + s.b.h + r;
      for (let k = 0; k < 200000 && by > ty; k++) {
        bx += vx * 0.0005; by += vy * 0.0005;
        if (bx - r < 0) { bx = r; vx = Math.abs(vx); } else if (bx + r > s.w) { bx = s.w - r; vx = -Math.abs(vx); }
      }
      worst = Math.max(worst, Math.abs(guess - bx)); cnt++;
    }
    ok(worst < 0.4, 'the computer\'s guess of where the ball lands is right to under half a pixel over ' + cnt + ' balls (worst ' + worst.toFixed(3) + ')');
    const s = put(fresh(7), 50, 100, 10, 80);
    ok(DU.predict(s) === 50, 'a ball going away is not guessed at, it stays where it is');
  }

  /* ---------- the three levels of the computer ---------- */
  {
    const L = DU.LEVELS;
    ok(L.length === 3, 'there are three levels');
    let order = true;
    for (let i = 1; i < 3; i++) {
      if (!(L[i].spd > L[i - 1].spd)) order = false;
      if (!(L[i].react < L[i - 1].react)) order = false;
      if (!(L[i].err < L[i - 1].err)) order = false;
      if (!(L[i].slip < L[i - 1].slip)) order = false;
      if (!(L[i].fore >= L[i - 1].fore)) order = false;
      if (!(L[i].atk >= L[i - 1].atk)) order = false;
      if (!(L[i].see >= L[i - 1].see)) order = false;
    }
    ok(order, 'each level is faster, quicker to look, more exact, less careless, and looks and attacks more than the one before');
    ok(L.every(l => ['spd', 'react', 'err', 'fore', 'atk', 'slip', 'see'].every(k => typeof l[k] === 'number' && isFinite(l[k]) && l[k] >= 0)), 'every number of every level is a number of at least 0');
    ok(L.every(l => l.slip < 0.5 && l.fore <= 1 && l.see <= 1 && l.atk < DU.PADW / 2), 'a level never slips half the time, never knows more than all of it, and never aims off the bar');

    /* the bar of the computer: stays in the court and never goes faster than its level allows */
    [0, 1, 2].forEach(level => {
      const s = fresh(31 + level, 'cpu', level); const rnd = G.rng(level + 5);
      let inside = true, speedOk = true, prevX = s.b.x, steps = 0;
      while (!s.over && steps < 20000) {
        const dt = 1 / 60;
        DU.step(s, dt, { aimA: 64 + 50 * Math.sin(steps / 25) });
        if (s.b.x < -1e-9 || s.b.x > s.w - s.b.w + 1e-9) inside = false;
        if (Math.abs(s.b.x - prevX) > L[level].spd * dt + 1e-9) speedOk = false;
        prevX = s.b.x; steps++; s.ev.length = 0; rnd();
      }
      ok(inside, 'level ' + level + ': the computer\'s bar never leaves the court');
      ok(speedOk, 'level ' + level + ': the computer\'s bar never slides faster than its level (' + L[level].spd + ' px/s)');
    });

    /* how often it misjudges a ball, per level, measured on the serve toward it */
    const slipRate = level => {
      let slips = 0, N = 500, rightSide = true;
      for (let i = 0; i < N; i++) {
        const s = fresh(5000 + i, 'cpu', level);
        adv(s, 0.95);                                  /* the serve goes up, to the computer */
        if (s.ai.slip !== 0) {
          slips++;
          const land = DU.predict(s);
          if (Math.sign(s.ai.slip) !== (land < s.w / 2 ? 1 : -1)) rightSide = false;
          if (Math.abs(s.ai.slip) < DU.PADW / 2 + s.ball.r) rightSide = false;
        }
      }
      return { rate: slips / N, rightSide: rightSide };
    };
    const r0 = slipRate(0), r1 = slipRate(1), r2 = slipRate(2);
    ok(Math.abs(r0.rate - L[0].slip) < 0.08, 'level 0 misjudges about ' + L[0].slip * 100 + '% of the serves (' + (r0.rate * 100).toFixed(1) + '%)');
    ok(Math.abs(r1.rate - L[1].slip) < 0.06, 'level 1 misjudges about ' + L[1].slip * 100 + '% of the serves (' + (r1.rate * 100).toFixed(1) + '%)');
    ok(Math.abs(r2.rate - L[2].slip) < 0.05, 'level 2 misjudges about ' + L[2].slip * 100 + '% of the serves (' + (r2.rate * 100).toFixed(1) + '%)');
    ok(r0.rightSide && r1.rightSide && r2.rightSide, 'a misjudgement always aims past the end of the bar, toward the middle of the court, so the wall cannot save it');
    const two = fresh(9, 'two', 2); adv(two, 0.95);
    ok(two.ai.slip === 0 && two.ai.off === 0, 'in a match for two people the computer\'s brain does nothing');
  }

  /* ---------- whole matches ---------- */
  const inv = (s, v, prev) => {
    const bad = m => { if (v.length < 6) v.push(m); };
    const eps = 1e-6, b = s.ball;
    if (!(s.a.x >= -eps && s.a.x <= s.w - s.a.w + eps)) bad('your bar left the court: ' + s.a.x);
    if (!(s.b.x >= -eps && s.b.x <= s.w - s.b.w + eps)) bad('the top bar left the court: ' + s.b.x);
    if (!(b.x >= b.r - eps && b.x <= s.w - b.r + eps)) bad('the ball is out at the side: ' + b.x);
    if (!(b.y >= -b.r - eps && b.y <= s.h + b.r + eps)) bad('the ball is further above or below than its own size: ' + b.y);
    if (!(s.pa >= 0 && s.pb >= 0 && s.pa <= DU.WIN && s.pb <= DU.WIN)) bad('a score is out of range');
    if (s.over === '' && (s.pa >= DU.WIN || s.pb >= DU.WIN)) bad('seven points and the match goes on');
    if (s.over === 'a' && !(s.pa === DU.WIN && s.pb < DU.WIN)) bad('the end for you with the wrong score');
    if (s.over === 'b' && !(s.pb === DU.WIN && s.pa < DU.WIN)) bad('the end for the other side with the wrong score');
    if (s.over !== '' && s.over !== 'a' && s.over !== 'b') bad('the end is neither side');
    if (!(s.hits >= 0)) bad('hits below 0');
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0 && !(sp >= DU.TUNE.BASE - 1e-6 && sp <= DU.TUNE.MAXV + 1e-6)) bad('a speed outside the allowed: ' + sp);
    if (sp === 0 && s.serve.t <= 0 && !s.over) bad('the ball stands still with no serve waiting');
    if (s.serve.t > 0 && sp !== 0) bad('the ball moves while the serve waits');
    if (prev && s.time < prev.time) bad('the time went back');
    if (prev && (s.pa + s.pb) < (prev.pa + prev.pb)) bad('a score went down');
  };
  const match = (seed, mode, level, botA, botB, opts) => {
    opts = opts || {};
    const s = DU.create(seed, mode, level), v = [], jit = G.rng(seed + 77);
    const fa = botA ? mkBot(G, botA, seed, 'a') : null, fb = botB ? mkBot(G, botB, seed + 1, 'b') : null;
    const sizes = [1 / 120, 1 / 60, 1 / 60, 1 / 30, 1 / 20, 0.1];
    let t = 0, points = 0, pointEv = 0, steps = 0, prev = { time: 0, pa: 0, pb: 0 };
    while (!s.over && t < (opts.maxT || 900)) {
      const dt = opts.jitter ? sizes[Math.floor(jit() * sizes.length)] : 1 / 60;
      const inp = {};
      if (fa) inp.aimA = fa(s, dt);
      if (fb) inp.aimB = fb(s, dt);
      DU.step(s, dt, inp);
      const e = s.ev.splice(0);
      pointEv += e.filter(x => x === 'point').length;
      if (opts.check !== false) inv(s, v, prev);
      points = s.pa + s.pb;
      if (pointEv !== points) { if (v.length < 6) v.push('point events ' + pointEv + ' but score ' + points); }
      prev = { time: s.time, pa: s.pa, pb: s.pb };
      t += dt; steps++;
    }
    return { s, t, v, steps, pointEv };
  };
  const rate = (level, skill, N, base) => {
    let w = 0, over = 0, bad = 0;
    for (let i = 0; i < N; i++) {
      const r = match((base || 100) + i, 'cpu', level, skill, null, { check: i < 6 });
      if (r.s.over) over++;
      if (r.s.over === 'a') w++;
      bad += r.v.length;
    }
    return { win: w / N, ended: over === N, bad };
  };

  {
    /* invariants on a few full matches with other sizes of step too */
    let viol = 0, endedAll = true, firstBad = '';
    [[1, 0], [2, 1], [3, 2], [4, 0], [5, 1], [6, 2]].forEach(p => {
      [false, true].forEach(j => {
        const r = match(p[0] * 13, 'cpu', p[1], SKILL.casual, null, { jitter: j });
        viol += r.v.length; if (r.v.length && !firstBad) firstBad = r.v[0];
        if (!r.s.over) endedAll = false;
      });
    });
    ok(viol === 0, 'the invariants hold after every step of 12 matches (' + (firstBad || 'none broken') + ')');
    ok(endedAll, 'all 12 matches end');
    const two = match(21, 'two', 0, SKILL.casual, SKILL.casual, { jitter: true });
    ok(two.v.length === 0 && !!two.s.over, 'a match for two bots keeps the invariants and ends (' + (two.v[0] || 'ok') + ')');
    const bots = [];
    for (let i = 0; i < 20; i++) { const r = match(300 + i, 'two', 0, SKILL.decent, SKILL.decent); bots.push(r); }
    ok(bots.every(r => r.s.over && r.v.length === 0), 'twenty matches of two decent bots all end and keep the invariants');
    const wa = bots.filter(r => r.s.over === 'a').length;
    ok(wa >= 4 && wa <= 16, 'two equal bots win about half each (' + wa + ' of 20 for the lower bar)');
  }
  if (deep) {
    const N = 40;
    const idle = [0, 1, 2].map(l => rate(l, null, N, 700));
    ok(idle.every(r => r.ended), 'a player who never moves still gets a match that ends');
    ok(idle[0].win < 0.25, 'a player who never moves loses nearly always on easy (wins ' + (idle[0].win * 100).toFixed(0) + '%)');
    ok(idle[1].win < 0.1 && idle[2].win < 0.1, 'and on the other two levels (' + (idle[1].win * 100).toFixed(0) + '%, ' + (idle[2].win * 100).toFixed(0) + '%)');
    const perfect = [0, 1, 2].map(l => rate(l, SKILL.perfect, N, 900));
    ok(perfect.every(r => r.ended && r.win === 1), 'a bot that never errs beats all three levels in every match, so a match always ends');
    const casual = [0, 1, 2].map(l => rate(l, SKILL.casual, 60, 1100));
    ok(casual.every(r => r.ended), 'every match of the casual bot ends');
    ok(casual[0].win >= 0.85, 'easy: a casual bot wins at least 85% (' + (casual[0].win * 100).toFixed(0) + '%)');
    ok(casual[1].win >= 0.5 && casual[1].win <= 0.92, 'medium: a casual bot wins between 50% and 92% (' + (casual[1].win * 100).toFixed(0) + '%)');
    ok(casual[2].win <= 0.45, 'hard: a casual bot wins at most 45% (' + (casual[2].win * 100).toFixed(0) + '%)');
    ok(casual[0].win > casual[1].win && casual[1].win > casual[2].win, 'the levels get harder one after the other for a casual bot');
    const decent = [0, 1, 2].map(l => rate(l, SKILL.decent, 60, 1300));
    ok(decent[0].win >= decent[1].win - 0.05 && decent[1].win > decent[2].win, 'and for a decent bot too');
    ok(decent[2].win >= 0.55 && decent[2].win < 1, 'hard is a real fight for a decent bot, not a wall and not nothing (' + (decent[2].win * 100).toFixed(0) + '%)');
    ok(casual.concat(decent).concat(perfect).concat(idle).every(r => r.bad === 0), 'no invariant broke in any of those matches');
  }
  if (deep) {
    /* how long a match takes: the game time of a casual bot on each level */
    const avg = level => { let t = 0; for (let i = 0; i < 30; i++) t += match(1500 + i, 'cpu', level, SKILL.casual, null, { check: false }).t; return t / 30; };
    const t0 = avg(0), t1 = avg(1), t2 = avg(2);
    ok(t0 > 20 && t0 < 150 && t1 > 40 && t1 < 240 && t2 > 60 && t2 < 360, 'a match takes about one to three minutes (' + t0.toFixed(0) + ' s, ' + t1.toFixed(0) + ' s, ' + t2.toFixed(0) + ' s)');
    ok(t0 < t2, 'a hard match lasts longer than an easy one');
  }

  /* ---------- the same seed, the same match ---------- */
  {
    const run = (seed, level) => { const r = match(seed, 'cpu', level, SKILL.casual, null, { check: false }); const s = r.s; return JSON.stringify([s.a, s.b, s.ball, s.pa, s.pb, s.over, s.time, s.hits, s.serve, s.ai]); };
    ok(run(42, 1) === run(42, 1), 'the same seed and the same moves give the same match');
    ok(run(42, 1) !== run(43, 1), 'another seed gives another match');
    ok(run(42, 0) !== run(42, 2), 'another level gives another match');
    const a = match(77, 'cpu', 1, SKILL.casual, null, { jitter: true, check: false }), b = match(77, 'cpu', 1, SKILL.casual, null, { jitter: true, check: false });
    ok(a.s.pa === b.s.pa && a.s.pb === b.s.pb && a.steps === b.steps, 'also with the uneven steps');
  }

  return { f, n };
}

function hasExactlyOnce(src, old) { return src.split(old).length === 2; }

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

// ---- 1. the real file
const LREAL = load(SRC), GREAL = LREAL.G;
const real = battery(LREAL, true);
real.f.forEach(m => console.log('FAIL: ' + m));
fail += real.f.length; pass += real.n - real.f.length;
ok(real.n >= 100, 'the battery has at least 100 checks (it has ' + real.n + ')');

// ---- 2. deliberate breakages
const BREAKS = [
  ['the right wall too far out', 'else if (b.x + r > s.w) {', 'else if (b.x + r > s.w + 50) {'],
  ['the left wall too far out', 'if (b.x - r < 0) { b.x = r;', 'if (b.x - r < -50) { b.x = r;'],
  ['a wall turns the ball the wrong way', 'b.vx = -Math.abs(b.vx); s.ev.push(\'wall\');', 'b.vx = Math.abs(b.vx); s.ev.push(\'wall\');'],
  ['a ball past your bar scores for you', 'if (b.y - r > s.h) point(s, \'b\');', 'if (b.y - r > s.h) point(s, \'a\');'],
  ['a ball past the top bar scores for the top', 'else if (b.y + r < 0) point(s, \'a\');', 'else if (b.y + r < 0) point(s, \'b\');'],
  ['a match goes on past seven for you', 'if (s.pa >= DU.WIN) { s.over = \'a\';', 'if (s.pa >= DU.WIN + 1) { s.over = \'a\';'],
  ['a match goes on past seven for the other side', 'else if (s.pb >= DU.WIN) { s.over = \'b\';', 'else if (s.pb >= DU.WIN + 1) { s.over = \'b\';'],
  ['the end is for the wrong side', 'if (s.pa >= DU.WIN) { s.over = \'a\';', 'if (s.pa >= DU.WIN) { s.over = \'b\';'],
  ['the serve after a point goes to the winner', 'to: who === \'a\' ? -1 : 1', 'to: who === \'a\' ? 1 : -1'],
  ['the first serve goes the other way', 'serve: { t: DU.TUNE.SERVE, to: -1 }', 'serve: { t: DU.TUNE.SERVE, to: 1 }'],
  ['the serve does not wait', 'serve: { t: DU.TUNE.SERVE, to: -1 }', 'serve: { t: 0, to: -1 }'],
  ['the speed never rises', 'DU.TUNE.BASE + DU.TUNE.STEP * s.hits', 'DU.TUNE.BASE'],
  ['no top speed', 'Math.min(DU.TUNE.MAXV, DU.TUNE.BASE', 'Math.min(99999, DU.TUNE.BASE'],
  ['the speed starts again never', 's.last = who; s.hits = 0;', 's.last = who;'],
  ['a hit is not counted', 'b.y = p.y - r; s.hits++;', 'b.y = p.y - r;'],
  ['a hit on the top bar is not counted', 'b.y = p.y + p.h + r; s.hits++;', 'b.y = p.y + p.h + r;'],
  ['your bar always bounces straight', 'ANG: 1.05', 'ANG: 0'],
  ['your bar turns the ball the wrong way', 'b.vx = sp * Math.sin(t); b.vy = -sp * Math.cos(t);', 'b.vx = -sp * Math.sin(t); b.vy = -sp * Math.cos(t);'],
  ['the top bar turns the ball the wrong way', 'b.vx = sp * Math.sin(t); b.vy = sp * Math.cos(t);', 'b.vx = -sp * Math.sin(t); b.vy = sp * Math.cos(t);'],
  ['a hit leaves the ball inside your bar', 'b.y = p.y - r; s.hits++;', 'b.y = p.y + 1; s.hits++;'],
  ['your bar catches a ball going away', 'if (b.vy > 0 && b.y + r >= p.y', 'if (b.vy < 0 && b.y + r >= p.y'],
  ['the top bar does not catch', 'if (b.vy < 0 && b.y - r <= p.y + p.h', 'if (b.vy > 0 && b.y - r <= p.y + p.h'],
  ['a ball just past the end still counts', 'b.x + r >= p.x && b.x - r <= p.x + p.w) {\n      b.y = p.y - r;', 'b.x + r >= p.x - 6 && b.x - r <= p.x + p.w + 6) {\n      b.y = p.y - r;'],
  ['the finger can take the bar out of the court', 'function padTo(s, p, cx) { p.x = clamp(cx - p.w / 2, 0, s.w - p.w); }', 'function padTo(s, p, cx) { p.x = cx - p.w / 2; }'],
  ['a key is too quick', 's.a.x + inp.dirA * K * dt', 's.a.x + inp.dirA * K * dt * 3'],
  ['the keys can take the bar out of the court', 's.a.x = clamp(s.a.x + inp.dirA * K * dt, 0, s.w - s.a.w);', 's.a.x = s.a.x + inp.dirA * K * dt;'],
  ['the second finger works against the computer', 'if (s.mode === \'two\') {', 'if (true) {'],
  ['the computer is not slowed', 'mv = Math.min(Math.abs(d), L.spd * dt);', 'mv = Math.abs(d);'],
  ['the computer never slips', 'if (s.rnd() < q) {', 'if (false) {'],
  ['the computer slips every time', 'if (s.rnd() < q) {', 'if (true) {'],
  ['the computer slips toward the wall', 's.ai.slip = (land < s.w / 2 ? 1 : -1) *', 's.ai.slip = (land < s.w / 2 ? -1 : 1) *'],
  ['the computer sees nothing ahead', 'lead = b.x + (DU.predict(s) - b.x) * L.fore;', 'lead = s.w / 2;', 'deep'],
  ['the computer thinks in two player matches', 'if (s.mode === \'cpu\') think(s, h);', 'think(s, h);'],
  ['the guess of the landing is not folded at the walls', 'if (m > span) m = 2 * span - m;', ''],
  ['steps too long after a pause', 'Math.ceil(dt * 120)', 'Math.ceil(dt * 1)'],
  ['no cut of a long pause', 'if (dt > 0.5) dt = 0.5;', ''],
  ['a time that is not a number is played', 'if (s.over || typeof dt !== \'number\' || !(dt > 0)) return s;', 'if (s.over) return s;'],
  ['play goes on after the end', 'if (s.over || typeof dt !== \'number\' || !(dt > 0)) return s;', 'if (typeof dt !== \'number\' || !(dt > 0)) return s;'],
  ['the ball stays where it went out', 'center(s);\n    if (s.pa', 'if (s.pa'],
  ['the launch angle is wider than it should be', 'LAUNCH: 0.45', 'LAUNCH: 1.2'],
  ['the level 2 is easier than level 0', '{ spd: 104, react: 0.10, err: 4, fore: 0.6, atk: 9, slip: 0.07, see: 1 }', '{ spd: 30, react: 0.5, err: 20, fore: 0, atk: 0, slip: 0.4, see: 0.3 }'],
  ['the serve is not announced', 's.serve.t = 0; s.ev.push(\'serve\');', 's.serve.t = 0;']
];
let caught = 0;
BREAKS.forEach(b => {
  const [name, old, rep] = b;
  if (!hasExactlyOnce(SRC, old)) { ok(false, 'the breakage "' + name + '" does not match the file exactly once, so it tests nothing'); return; }
  let found = 0;
  try {
    const r = battery(load(SRC.split(old).join(rep)), b[3] === 'deep');
    found = r.f.length;
  } catch (e) { found = 1; }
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
  ok(GREAL && GREAL.duel && typeof GREAL.duel.create === 'function' && typeof GREAL.duel.step === 'function' && typeof GREAL.duel.predict === 'function', 'the file adds duel with create, step and predict to GAMEC');
  ok(GREAL && typeof GREAL.rng === 'function' && GREAL.snake && GREAL.crates, 'the two older games and the random are still there');
  ok(Object.keys(GREAL).sort().join(',') === 'crates,duel,rng,snake', 'GAMEC holds exactly rng, snake, crates and duel');
  const alone = load(SRC, false).G;
  ok(alone === undefined, 'without games-core.js loaded the file does nothing and does not fail');
  const g1 = load(SRC).G, g2 = load(SRC).G;
  ok(g1.duel !== g2.duel, 'two loads do not share state');
  const a = g1.rng(5), b = GREAL.rng(5);
  ok(a() === b(), 'the random of games-core.js is not changed by this file');
}

console.log(fail ? ('FAILED: ' + fail + ' of ' + (pass + fail)) : ('all ' + pass + ' checks passed'));
process.exit(fail ? 1 : 0);
