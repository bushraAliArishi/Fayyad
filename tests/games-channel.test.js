/* tests/games-channel.test.js (1.23.0): the rules of «المجرى» (assets/www/games-channel-core.js), as numbers, in node. Three parts:
   1) the real file: the numbers, the start, the channel (nodes, the narrowing gap, the walk of the middle, the pods, the same random numbers for every node), the flight of the ship (against the formulas),
      the walls (exact to the tick, a bend at a node), the pods, the score, the end, steps of any size, and games played by bots of different quality at every level
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice
   3) the file itself (tests/games-kit.js): plain ES5, no page, no storage, no network, no clock, no random number except the seeded one */
const { suite } = require('./games-kit.js');
const S = suite('games-channel-core.js', 'channel');

const NUM = { W: 128, H: 128, SHIPX: 32, HW: 3, HH: 1.5, SEG: 8, MARGIN: 6, START: 12, EXTRA: 16, GRAV: 150, UP: 210, VMAX: 55, PODR: 3, PODM: 7, PODGAP: 6, PODPTS: 5, DPT: 8 };
const LEVELS = [
  { v0: 45, vmax: 80, ramp: 1.2, gap0: 64, gapMin: 48, far: 3000, curve: 1, smax: 2, keep: 0.9, pods: 0.16 },
  { v0: 55, vmax: 100, ramp: 1.6, gap0: 58, gapMin: 40, far: 3000, curve: 1.3, smax: 2.5, keep: 0.9, pods: 0.15 },
  { v0: 65, vmax: 120, ramp: 2, gap0: 52, gapMin: 34, far: 2800, curve: 1.6, smax: 3, keep: 0.9, pods: 0.14 }
];

let runs = 0;
function battery(L, deep) {
  /* the first run is the real file and collects every failure; a run on a breakage stops at the first failed check (that is all it has to show) */
  const mutant = runs++ > 0, c = S.counter(), ok0 = c.ok, near = c.near, G = L.G, CH = G.channel, T = 1 / 60;
  const ok = (cond, msg) => { ok0(cond, msg); if (mutant && !cond) throw new Error(msg); };
  c.ok = ok;
  const fresh = (lv, seed) => CH.create(seed === undefined ? 5 : seed, lv === undefined ? 1 : lv);
  const run = (s, secs, inp) => { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) CH.step(s, T, inp); };
  const ticks = s => Math.round(s.t * 60);
  const has = (s, name) => s.ev.indexOf(name) >= 0;
  const count = (s, name) => s.ev.filter(e => e === name).length;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /* a straight tunnel of any width, long enough that nothing new is made during a test: the middle c, the gap g */
  const tunnel = (lv, c, g, seed) => {
    const s = fresh(lv, seed); s.nodes = [];
    for (let i = 0; i * CH.SEG < 4000; i++) s.nodes.push({ x: i * CH.SEG, c: c, g: g, pod: null });
    s.made = s.nodes.length; s.slope = 0;
    return s;
  };
  const state = s => JSON.stringify({ y: s.y, vy: s.vy, dist: s.dist, v: s.v, t: s.t, acc: s.acc, pods: s.pods, score: s.score, over: s.over, got: s.got, nodes: s.nodes });
  /* the channel of a seed, node by node, as far as wanted: the distance is moved on in jumps of 100 and the ship is kept alive (what is made does not depend on the ship) */
  const harvest = (lv, seed, want) => {
    const s = fresh(lv, seed), out = s.nodes.slice(); let last = out[out.length - 1].x;
    for (let k = 0; out.length < want; k++) {
      if (k > 4000) throw new Error('the channel is not made as the view moves on');
      s.dist += 100; s.over = false; s.y = -1e6; s.vy = 0; CH.step(s, T); s.ev.length = 0;
      for (const n of s.nodes) if (n.x > last) { out.push(n); last = n.x; }
    }
    return out.slice(0, want);
  };
  const free = n => 64 + 150 / 3600 * (n * (n + 1) / 2);
  /* a bot that steers the ship to the middle of the channel a little ahead (further when it is faster) */
  const bot = s => {
    const e = CH.edges(s, s.dist + CH.SHIPX + 14 + 0.12 * s.v), target = (e.top + e.bot) / 2;
    return { hold: (s.y + s.vy * 0.22) > target };
  };
  /* a slower player: what it sees is acted on a fifth of a second later and decided only every third tick */
  const slow = () => {
    let q = [], held = false, n = 0;
    return s => {
      if (n++ % 3 === 0) q.push(bot(s).hold); else q.push(q.length ? q[q.length - 1] : false);
      if (q.length > 9) held = q.shift();
      return { hold: held };
    };
  };

  /* ---------- the numbers ---------- */
  ok(Object.keys(NUM).every(k => CH[k] === NUM[k]), 'the numbers of the game are ' + JSON.stringify(NUM));
  ok(Object.keys(CH).sort().join() === Object.keys(NUM).concat(['LEVELS', 'create', 'edges', 'result', 'score', 'step']).sort().join(), 'the file offers exactly the numbers, the levels and create, step, edges, result, score');
  ok(JSON.stringify(CH.LEVELS) === JSON.stringify(LEVELS), 'three levels: the speed, how it grows, the gap and how it narrows, the bends, the pods');
  ok(near(CH.UP / CH.GRAV, 1.4) && CH.UP > CH.GRAV && CH.VMAX < 60, 'the push up is stronger than the pull down, and the ship is not too fast');
  CH.LEVELS.forEach((lv, i) => {
    ok(lv.v0 < lv.vmax && lv.ramp > 0 && lv.gapMin < lv.gap0 && lv.gapMin >= 30 && lv.far > 1000, 'level ' + i + ': the speed grows to a top, the gap narrows to at least 30');
    ok(lv.smax / CH.SEG * lv.vmax <= 0.85 * CH.VMAX, 'level ' + i + ': the steepest bend (' + (lv.smax / CH.SEG * lv.vmax).toFixed(1) + ' per second at the top speed) is within what the ship can follow');
    ok(lv.gap0 + CH.EXTRA < CH.H - 2 * CH.MARGIN && lv.curve <= lv.smax && lv.keep > 0 && lv.keep < 1 && lv.pods > 0 && lv.pods < 0.5, 'level ' + i + ': the start fits in the view and the bends and pods make sense');
  });
  ok(LEVELS[0].v0 < LEVELS[1].v0 && LEVELS[1].v0 < LEVELS[2].v0 && LEVELS[0].vmax < LEVELS[1].vmax && LEVELS[1].vmax < LEVELS[2].vmax && LEVELS[0].gapMin > LEVELS[1].gapMin && LEVELS[1].gapMin > LEVELS[2].gapMin &&
    LEVELS[0].gap0 > LEVELS[1].gap0 && LEVELS[1].gap0 > LEVELS[2].gap0 && LEVELS[0].smax < LEVELS[1].smax && LEVELS[1].smax < LEVELS[2].smax && LEVELS[0].curve < LEVELS[1].curve && LEVELS[1].curve < LEVELS[2].curve,
    'each level is harder than the one before: faster, narrower, more bends');

  /* ---------- the start ---------- */
  {
    const s = fresh(1, 5);
    ok(s.level === 1 && s.seed === 5 && s.acc === 0 && s.t === 0 && s.dist === 0 && s.pods === 0 && s.score === 0 && !s.over && s.ev.length === 0 && s.got === null && s.vy === 0, 'a game starts at the beginning: nothing taken, nothing happened');
    ok(s.y === 64 && s.v === 55, 'the ship starts in the middle and the channel moves at the speed of the level');
    ok(s.nodes.length === 18 && s.nodes[0].x === 0 && s.nodes[17].x === 136 && s.made === 18, 'the channel is made up to a little past the right edge of the view (18 nodes, the last at 136)');
    ok(BN0(s) && near(s.nodes[12].g, 58 - 18 * 96 / 3000, 1e-9), 'the first twelve nodes are a straight start in the middle, wide at first, and the gap goes on narrowing from there');
    function BN0(q) {
      for (let i = 0; i < 12; i++) { const n = q.nodes[i]; if (n.x !== i * 8 || n.c !== 64 || !near(n.g, 58 + 16 * (1 - i / 12), 1e-9) || n.pod) return false; }
      return true;
    }
    ok(CH.create(5, 0).level === 0 && CH.create(5, 2).level === 2 && CH.create(5, 1).level === 1 && CH.create(5, 7).level === 1 && CH.create(5, -1).level === 1 && CH.create(5).level === 1 && CH.create(5, '2').level === 1, 'level 0 and 2 are kept, anything else is the middle level');
    ok(CH.create(5, 0).v === 45 && CH.create(5, 2).v === 65 && near(CH.create(5, 0).nodes[0].g, 80) && near(CH.create(5, 2).nodes[0].g, 68), 'the speed and the start gap are those of the level');
    ok(same(fresh(1, 5).nodes, fresh(1, 5).nodes) && !same(fresh(1, 5).nodes.slice(14), fresh(1, 6).nodes.slice(14)) && !same(fresh(1, 5).nodes.slice(14), fresh(0, 5).nodes.slice(14)), 'a seed makes the same channel every time, another seed or level makes another one');
    ok(CH.result(s) === '' && CH.score(s) === 0, 'no result yet');
  }

  /* ---------- the channel: nodes, the gap, the walk of the middle, the pods ---------- */
  for (let lv = 0; lv < 3; lv++) {
    const LV = LEVELS[lv], seeds = deep ? [1, 2, 3, 4, 5, 6] : [1, 2, 3], per = deep ? 800 : 600;
    let spread = 0, above = 0, below = 0, nodes = 0, pods = 0, bad = 0, wall = 0, stepMax = 0, stepSum = 0, steps = 0, cMin = 1e9, cMax = -1e9, gapBad = 0, podGap = 1e9, podOut = 0, podEarly = 0, taken = 0, xBad = 0, startBad = 0, mono = 0;
    seeds.forEach(seed => {
      const n = harvest(lv, seed, per);
      for (let i = 0; i < n.length; i++) {
        if (n[i].x !== i * 8) xBad++;
        if (i < 12 && (n[i].c !== 64 || n[i].pod || Math.abs(n[i].g - (LV.gap0 + 16 * (1 - i / 12))) > 1e-9)) startBad++;
        if (i >= 12) {
          const g = LV.gap0 + (LV.gapMin - LV.gap0) * Math.min(1, n[i].x / LV.far);
          if (Math.abs(n[i].g - g) > 1e-9) gapBad++;
          if (n[i].g > n[i - 1].g + 1e-9) mono++;
          const st = Math.abs(n[i].c - n[i - 1].c);
          stepMax = Math.max(stepMax, st); stepSum += st; steps++;
          cMin = Math.min(cMin, n[i].c); cMax = Math.max(cMax, n[i].c);
          nodes++;
        }
        if (n[i].c - n[i].g / 2 < 6 - 1e-9 || n[i].c + n[i].g / 2 > 122 + 1e-9) wall++;
        if (n[i].pod) {
          pods++;
          if (i < 14) podEarly++;
          if (n[i].pod.taken) taken++;
          if (Math.abs(n[i].pod.y - n[i].c) > n[i].g / 2 - 7 + 1e-9) podOut++;
          spread += Math.abs(n[i].pod.y - n[i].c) / (n[i].g - 14); if (n[i].pod.y > n[i].c) above++; else below++;
          for (let j = Math.max(0, i - 5); j < i; j++) if (n[j].pod) podGap = Math.min(podGap, i - j);
        }
      }
    });
    ok(xBad === 0 && startBad === 0, 'level ' + lv + ': nodes are 8 apart and the start is straight (' + xBad + ', ' + startBad + ' wrong)');
    ok(gapBad === 0 && mono === 0, 'level ' + lv + ': the gap narrows evenly from ' + LV.gap0 + ' to ' + LV.gapMin + ' over ' + LV.far + ' (' + gapBad + ' nodes off)');
    ok(wall === 0, 'level ' + lv + ': the channel never goes nearer than 6 to the top or the bottom of the view (' + wall + ' nodes did)');
    ok(stepMax <= LV.smax + 1e-9 && stepMax > 0.9 * LV.smax, 'level ' + lv + ': the middle moves at most ' + LV.smax + ' from node to node and does reach it (' + stepMax.toFixed(2) + ')');
    const mean = stepSum / steps;
    ok(mean > 0.3 * LV.smax && mean < 0.7 * LV.smax, 'level ' + lv + ': the middle wanders at a steady pace (an average of ' + mean.toFixed(2) + ' a node)');
    ok(cMin < 64 - 30 + LV.gapMin / 2 - 6 && cMax > 64 + 30 - LV.gapMin / 2 + 6, 'level ' + lv + ': the middle goes high and low (' + cMin.toFixed(0) + ' to ' + cMax.toFixed(0) + ')');
    const expect = CH.PODGAP - 1 + 1 / LV.pods, got = nodes / pods;
    ok(pods > 30 && Math.abs(got / expect - 1) < 0.15, 'level ' + lv + ': a pod about every ' + expect.toFixed(1) + ' nodes (' + got.toFixed(1) + ')');
    ok(Math.abs(spread / pods - 0.25) < 0.04 && above > pods * 0.4 && below > pods * 0.4, 'level ' + lv + ': pods are spread over the width of the gap, above and below the middle (' + (spread / pods).toFixed(3) + ' of the room on average, ' + above + ' above, ' + below + ' below)');
    ok(podGap >= CH.PODGAP && podOut === 0 && podEarly === 0 && taken === 0, 'level ' + lv + ': pods are at least ' + CH.PODGAP + ' nodes apart, inside the channel and 7 from its walls, never at the start, none taken at first');
  }
  {
    /* the same random numbers for every node, so a channel is the same however the ship got there */
    const x = fresh(1, 9); let r = 0, m0 = x.made; x.rnd = () => { r++; return 0.5; };
    x.dist = 3000; CH.step(x, T);
    const nn = x.made - m0;
    ok(nn > 300 && r === nn * 3, 'every node takes exactly three random numbers (' + r + ' for ' + nn + ' nodes)');
    const a = harvest(1, 9, 600), b = fresh(1, 9);
    b.dist = 2000; CH.step(b, T);
    const bx = b.nodes.filter(n => n.x >= 2000), mine = a.filter(n => n.x >= 2000 && n.x <= bx[bx.length - 1].x);
    ok(bx.length > 10 && mine.length === bx.length && same(bx, mine), 'a channel is the same whether the ship flew there or the view was moved there (' + bx.length + ' nodes compared)');
    const w = fresh(1, 9), seen = {}; let nseen = 0, badSeen = 0;
    for (let i = 0; i < 60 * 30 && !w.over; i++) {
      CH.step(w, T, bot(w)); w.ev.length = 0;
      for (const n of w.nodes) if (!(n.x in seen)) { seen[n.x] = true; nseen++; const m = a[n.x / 8]; if (!m || m.c !== n.c || m.g !== n.g || (m.pod ? m.pod.y : null) !== (n.pod ? n.pod.y : null)) badSeen++; }
    }
    ok(!w.over && w.dist > 1000 && nseen > 150 && badSeen === 0, 'and the same when the bot flew it for thirty seconds (' + nseen + ' nodes compared, ' + badSeen + ' different)');
  }
  {
    /* the middle turns back at the borders: after touching one, the next node moves away from it */
    const gap = x => 58 + (40 - 58) * x / 3000;
    const probe = (c0, slope0) => {
      const x = fresh(1, 9); x.rnd = () => 0.5;
      x.nodes[x.nodes.length - 1].c = c0; x.slope = slope0;
      const m0 = x.made; x.dist = 8; CH.step(x, T);
      return x.nodes.filter(n => n.x >= m0 * 8);
    };
    const lo = 6 + gap(144) / 2, hi = 122 - gap(144) / 2;
    const b = probe(93, 1);
    ok(b.length >= 2 && near(b[0].c, hi, 1e-9) && b[1].c < hi - 0.5 && near(b[1].c, hi - 0.81, 0.01), 'a middle that reaches the bottom border stops there and the next node goes back up (' + b[0].c.toFixed(2) + ', ' + b[1].c.toFixed(2) + ')');
    const t = probe(35, -1);
    ok(t.length >= 2 && near(t[0].c, lo, 1e-9) && t[1].c > lo + 0.5 && near(t[1].c, lo + 0.81, 0.01), 'a middle that reaches the top border stops there and the next node goes back down (' + t[0].c.toFixed(2) + ', ' + t[1].c.toFixed(2) + ')');
    const q = probe(60, 0);
    ok(q.length >= 2 && near(q[0].c, 60, 1e-9) && near(q[1].c, 60, 1e-9) && q[0].pod === null, 'with no push at all the middle stays where it is, and no pod is made (a random number of one half is no chance)');
  }
  {
    /* old nodes are dropped, one is kept at the left */
    const s = fresh(1, 5);
    run(s, 10, { hold: false });
    const w = fresh(1, 5); for (let i = 0; i < 60 * 20 && !w.over; i++) { CH.step(w, T, bot(w)); w.ev.length = 0; }
    ok(w.nodes.length >= 17 && w.nodes.length <= 20, 'the channel keeps about eighteen nodes (' + w.nodes.length + ')');
    ok(w.nodes[0].x <= w.dist && w.nodes[1].x > w.dist, 'the first node is at or left of the view and the second is inside it');
    ok(w.nodes[w.nodes.length - 1].x >= w.dist + 128 && w.nodes[w.nodes.length - 1].x < w.dist + 128 + 16, 'and the last is just past the right edge');
    ok(w.nodes.every((n, i) => i === 0 || n.x === w.nodes[i - 1].x + 8), 'with no gap between them');
  }

  /* ---------- the walls between nodes ---------- */
  {
    const s = { nodes: [{ x: 0, c: 60, g: 40, pod: null }, { x: 8, c: 70, g: 30, pod: null }, { x: 16, c: 75, g: 24, pod: null }] };
    let e = CH.edges(s, 0); ok(e.top === 40 && e.bot === 80, 'at a node the walls are those of the node');
    e = CH.edges(s, 4); ok(near(e.top, 47.5) && near(e.bot, 82.5), 'halfway between two nodes the walls are halfway (47.5 and 82.5)');
    e = CH.edges(s, 2); ok(near(e.top, 43.75) && near(e.bot, 81.25), 'a quarter of the way: 43.75 and 81.25');
    e = CH.edges(s, 12); ok(near(e.top, 59) && near(e.bot, 86), 'between the second and third node the walls are halfway (59 and 86)');
    e = CH.edges(s, 8); ok(e.top === 55 && e.bot === 85, 'at the second node: its own walls');
    e = CH.edges(s, 100); ok(e.top === 63 && e.bot === 87, 'past the last node the last walls go on');
    e = CH.edges(s, 16); ok(e.top === 63 && e.bot === 87, 'at the last node: its own walls');
    e = CH.edges(s, -5); ok(e.top === 40 && e.bot === 80, 'before the first node the first walls');
  }

  /* ---------- the flight of the ship (against the formulas) ---------- */
  {
    const s = tunnel(1, 64, 120);
    run(s, 1 / 3);
    ok(ticks(s) === 20 && near(s.vy, 50) && near(s.y, free(20)), 'falling from rest: after 20 ticks 50 a second and ' + free(20).toFixed(3) + ' (' + s.vy + ', ' + s.y + ')');
    run(s, 2 / 60);
    ok(near(s.vy, 55) && near(s.y, free(22)), 'after 22 ticks the speed is 55 (the top speed) at ' + free(22).toFixed(4));
    run(s, 1 / 60);
    ok(s.vy === 55 && near(s.y, free(22) + 55 / 60), 'and it does not get faster than the top speed');
    const h = tunnel(1, 64, 120);
    run(h, 10 / 60, { hold: true });
    ok(near(h.vy, -35) && near(h.y, 64 - 210 / 3600 * 55), 'holding from rest: after 10 ticks -35 a second and ' + (64 - 210 / 3600 * 55).toFixed(3));
    run(h, 5 / 60, { hold: true });
    ok(near(h.vy, -52.5) && near(h.y, 57), 'after 15 ticks -52.5 and exactly 57');
    run(h, 1 / 60, { hold: true });
    ok(h.vy === -55 && near(h.y, 57 - 55 / 60), 'then it does not rise faster than the top speed');
    run(h, 0.5, { hold: true });
    ok(!h.over && h.vy === -55, 'and stays at it');
    const m = tunnel(1, 64, 120); m.y = 64;
    run(m, 0.5, { hold: true }); const vy1 = m.vy; run(m, 0.5, { hold: false });
    ok(vy1 === -55 && near(m.vy, 20) && !m.over, 'letting go turns the rise into a fall: -55 after half a second held, +20 after half a second let go');
    const q = tunnel(1, 64, 120); q.vy = -30;
    run(q, 1 / 60);
    ok(near(q.vy, -30 + 2.5) && near(q.y, 64 + (-30 + 2.5) / 60), 'a ship that is rising and let go slows down by 150 a second');
    const r = tunnel(1, 64, 120); r.vy = -30; run(r, 1 / 60, { hold: true });
    ok(near(r.vy, -33.5) && near(r.y, 64 - 33.5 / 60), 'a ship that is rising and held rises faster by 210 a second');
    const t0 = tunnel(1, 64, 120), t1 = tunnel(1, 64, 120);
    run(t0, 0.5, { hold: false }); run(t1, 0.5, {});
    ok(state(t0) === state(t1), 'no input and an input that does not hold are the same');
    const t2 = tunnel(1, 64, 120), t3 = tunnel(1, 64, 120);
    run(t2, 0.5, { hold: true }); run(t3, 0.5, { hold: 1 });
    ok(state(t2) === state(t3), 'any true value holds');
  }

  /* ---------- the speed and the distance ---------- */
  for (let lv = 0; lv < 3; lv++) {
    const LV = LEVELS[lv], s = tunnel(lv, 64, 120);
    run(s, 1);
    const expect = LV.v0 + LV.ramp / 3600 * (60 * 61 / 2);
    ok(near(s.v, LV.v0 + LV.ramp) && near(s.dist, expect, 1e-6), 'level ' + lv + ': after a second the speed is ' + (LV.v0 + LV.ramp) + ' and the distance ' + expect.toFixed(3) + ' (' + s.v + ', ' + s.dist.toFixed(3) + ')');
    s.t = 1000; CH.step(s, T);
    ok(s.v === LV.vmax, 'level ' + lv + ': the speed stops growing at ' + LV.vmax);
    const d = s.dist; s.t = 1000; CH.step(s, T);
    ok(near(s.dist - d, LV.vmax / 60), 'level ' + lv + ': at the top speed the channel moves ' + (LV.vmax / 60).toFixed(3) + ' a tick');
  }

  /* ---------- the walls, to the tick ---------- */
  {
    const s = tunnel(1, 64, 30);
    run(s, 22 / 60, { hold: true });
    ok(!s.over && near(s.y, 64 - 0.0583333333 * 15 * 16 / 2 - 55 / 60 * 7, 1e-6), 'held for 22 ticks in a gap of 30: still inside (' + s.y.toFixed(3) + ')');
    CH.step(s, T, { hold: true });
    ok(s.over && ticks(s) === 23 && has(s, 'over') && CH.result(s) === 'over' && s.y - CH.HH < 49, 'held, the ship reaches the top wall at the 23rd tick (' + s.y.toFixed(3) + ')');
    const f = tunnel(1, 64, 30);
    run(f, 25 / 60);
    ok(!f.over && f.y + CH.HH < 79, 'falling, still inside after 25 ticks (' + f.y.toFixed(3) + ')');
    CH.step(f, T);
    ok(f.over && ticks(f) === 26 && f.y + CH.HH > 79, 'and at the bottom wall at the 26th tick (' + f.y.toFixed(3) + ')');
  }
  {
    /* exact edges: a step that ends exactly on the wall is still inside, a hair further is out */
    const top = (dy) => { const s = tunnel(1, 64, 40); s.y = 44 + CH.HH + 210 / 3600 + dy; s.vy = 0; CH.step(s, T, { hold: true }); return s.over; };
    ok(!top(0.001) && top(-0.001), 'the top wall: 44 for the top edge of the ship is inside, a hair above is out');
    const bot = (dy) => { const s = tunnel(1, 64, 40); s.y = 84 - CH.HH - 150 / 3600 + dy; s.vy = 0; CH.step(s, T); return s.over; };
    ok(!bot(-0.001) && bot(0.001), 'the bottom wall: 84 for the bottom edge of the ship is inside, a hair below is out');
    const out = (y) => { const s = tunnel(1, 64, 120); s.y = y; s.vy = 0; CH.step(s, T); return s.over; };
    ok(out(-20) && out(300) && !out(64), 'a ship far outside the view is out, one in the middle is not');
  }
  {
    /* a node in the middle of the ship's width counts even when the walls under both ends are far enough: a bend that points in */
    const mk = (topMid, bump) => {
      const s = fresh(1, 5);
      s.nodes = [{ x: 24, c: 70, g: 60, pod: null }, { x: 32, c: 70, g: 60, pod: null }, { x: 40, c: 70, g: 60, pod: null }, { x: 48, c: 70, g: 60, pod: null }, { x: 56, c: 70, g: 60, pod: null }, { x: 64, c: 70, g: 60, pod: null }, { x: 72, c: 70, g: 60, pod: null }, { x: 80, c: 70, g: 60, pod: null }, { x: 88, c: 70, g: 60, pod: null }];
      s.made = 9; s.slope = 0; s.dist = 16 - 1; s.y = 64; s.vy = 0;
      /* the ship is at x = dist + 32 (about 47..48 after the tick): the node at 48 is under it; its top edge is lowered to make a point */
      s.nodes[3] = { x: 48, c: topMid, g: bump, pod: null };
      return s;
    };
    const a = mk(70, 60); CH.step(a, T);
    ok(!a.over, 'a straight tunnel is free (' + a.y.toFixed(2) + ')');
    const b = mk(80, 40); b.y = 57; CH.step(b, T);
    ok(b.over, 'a node whose wall points in at the middle of the ship ends the game although the walls at both ends of the ship are far away');
    const d = mk(80, 40); d.y = 63; CH.step(d, T);
    ok(!d.over, 'and the same node does not when the ship is low enough');
  }

  {
    /* a node inside the width of the ship counts (3 each side of the middle), one outside does not; the walls under both ends of the ship are checked, and the worse of the two counts */
    const adv = (55 + 1.6 / 60) / 60;
    const mk = (nodes, off, y) => {
      /* nodes: [top, bottom] of the walls at x = 32, 40, 48, 56, 64; the ship's middle is, after the tick, at 48 + off */
      const s = fresh(1, 5);
      s.nodes = [24, 32, 40, 48, 56, 64, 72].map((x, i) => { const t = nodes[i][0], b = nodes[i][1]; return { x: x, c: (t + b) / 2, g: b - t, pod: null }; });
      s.made = 20; s.slope = 0; s.dist = 48 + off - CH.SHIPX - adv; s.y = y; s.vy = 0;
      return s;
    };
    const flat = [[20, 80], [20, 80], [20, 80], [20, 80], [20, 80], [20, 80], [20, 80]];
    const withTop = (v) => flat.map((n, i) => i === 3 ? [v, 80] : n);
    const crash = (nodes, off, y) => { const s = mk(nodes, off, y); CH.step(s, T); return s.over; };
    ok(!crash(flat, 0, 60), 'a straight tunnel is free');
    /* a bump in the top wall: 60 at the node, 20 at its neighbours; the ship's top edge is at 58.5 */
    const bump = withTop(60);
    ok(crash(bump, -2.5, 60) && crash(bump, 2.5, 60) && crash(bump, 0, 60), 'a bump of the wall that is inside the ship (2.5 to either side) ends the game although the walls at both ends of the ship are far enough');
    ok(!crash(bump, -3.5, 60) && !crash(bump, 3.5, 60) && !crash(bump, 5, 60) && !crash(bump, -5, 60), 'and a bump just outside the ship (3.5 and more) does not');
    ok(!crash(bump, 0, 63), 'and a ship that is low enough passes the bump');
    /* a bump from below: 70 at the node, 120 at its neighbours (the ship's bottom edge at 71.5) */
    const up = flat.map((n, i) => i === 3 ? [20, 70] : [20, 120]);
    ok(crash(up, -2.5, 70) && crash(up, 2.5, 70), 'the same from below');
    ok(!crash(up, -3.5, 70) && !crash(up, 5, 70) && !crash(up, 0, 66), 'and a bump from below just outside does not count, nor does a ship that is high enough');
    /* a slope under the ship, between two nodes with no node inside its width (middle at 44, nodes at 40 and 48): the worse of the two ends counts */
    const wall = (t2, t3, b2, b3) => flat.map((n, i) => i === 2 ? [t2, b2] : i === 3 ? [t3, b3] : [20, 120]).map((n, i) => (i === 2 || i === 3) ? n : [i < 2 ? t2 : t3, i < 2 ? b2 : b3]);
    const A = wall(60, 20, 120, 120), B = wall(20, 60, 120, 120), C = wall(20, 20, 70, 110), D = wall(20, 20, 110, 70);
    ok(crash(A, -4, 55.5) && !crash(A, -4, 57.5), 'a top wall that falls away to the right: the left end of the ship is the one that counts (55 there)');
    ok(crash(B, -4, 55.5) && !crash(B, -4, 57.5), 'a top wall that comes in from the right: the right end of the ship counts');
    ok(crash(C, -4, 73.5) && !crash(C, -4, 71.5), 'a bottom wall that falls away to the right: the left end of the ship counts (75 there)');
    ok(crash(D, -4, 73.5) && !crash(D, -4, 71.5), 'a bottom wall that comes in from the right: the right end counts');
  }

  /* ---------- the pods ---------- */
  {
    const pass = (dy, X) => {
      const s = tunnel(1, 64, 100), nd = s.nodes[12]; nd.pod = { y: 64, taken: false };
      s.dist = nd.x - CH.SHIPX - 30;
      let first = -1;
      for (let i = 0; i < 90; i++) { s.y = 64 + dy - 150 / 3600; s.vy = 0; CH.step(s, T); if (first < 0 && s.pods > 0) first = nd.x - (s.dist + CH.SHIPX); }
      return { s, first, nd };
    };
    const a = pass(4.4);
    ok(a.s.pods === 1 && a.nd.pod.taken === true && count(a.s, 'pod') === 1 && a.s.got && a.s.got.x === a.nd.x && a.s.got.y === 64, 'a ship 4.4 from a pod takes it, once (told once, the place is kept)');
    ok(a.first <= 6 + 1e-9 && a.first > 4.5, 'it is taken as the pod comes within 6 across the ship (' + a.first.toFixed(2) + ')');
    const b = pass(-4.4); ok(b.s.pods === 1, 'a pod just above is taken too');
    const c1 = pass(4.6), c2 = pass(-4.6); ok(c1.s.pods === 0 && c2.s.pods === 0 && c1.s.ev.length === 0 && c1.s.got === null && c1.nd.pod.taken === false, 'a ship 4.6 from a pod does not take it');
    ok(a.s.score === Math.floor(a.s.dist / 8) + 5 && CH.score(a.s) === a.s.score, 'a pod is worth five points more than the distance (' + a.s.score + ')');
    const e = pass(0);
    ok(e.s.pods === 1, 'a ship right at a pod takes it');
    /* two pods: both are taken, each once */
    const s = tunnel(1, 64, 100), n12 = s.nodes[12], n22 = s.nodes[22]; n12.pod = { y: 64, taken: false }; n22.pod = { y: 64, taken: false };
    s.dist = n12.x - CH.SHIPX - 30;
    for (let i = 0; i < 160; i++) { s.y = 64 - 150 / 3600; s.vy = 0; CH.step(s, T); }
    ok(s.pods === 2 && count(s, 'pod') === 2 && s.got.x === n22.x, 'two pods give two (the last taken is kept)');
    /* a pod that is behind the ship when the game starts is not taken from behind */
    const q = tunnel(1, 64, 100); q.nodes[2].pod = { y: 64, taken: false }; q.dist = 0;
    run(q, 0.5, { hold: false });
    ok(q.pods === 0, 'a pod that has gone past the ship is not taken');
  }
  {
    /* the pod and the wall in the same tick: both are told, the pod first */
    const s = tunnel(1, 64, 30), n12 = s.nodes[12]; n12.pod = { y: 50, taken: false };
    s.dist = n12.x - CH.SHIPX - 5.5 - 0.92; s.y = 51.2; s.vy = -50;
    CH.step(s, T);
    ok(s.over && s.pods === 1 && s.ev.join() === 'pod,over' && s.score === Math.floor(s.dist / 8) + 5, 'a pod taken in the tick of the crash counts, and is told before the end');
  }

  /* ---------- the score ---------- */
  {
    const hover = (q, secs) => { for (let i = 0; i < Math.round(secs * 60); i++) CH.step(q, T, { hold: q.y + q.vy * 0.2 > 64 }); };
    const s = tunnel(1, 64, 120);
    hover(s, 2);
    ok(!s.over && s.score === Math.floor(s.dist / 8) && CH.score(s) === s.score && s.score > 12 && s.score < 16, 'one point for every 8 of distance (' + s.score + ' for ' + s.dist.toFixed(1) + ')');
    const a = tunnel(0, 64, 120), b = tunnel(2, 64, 120); hover(a, 5); hover(b, 5);
    ok(!a.over && !b.over && a.score < s.score * 3 && b.score > a.score, 'a faster level scores faster');
    const w = tunnel(1, 64, 120); w.dist = 7.9; CH.step(w, T);
    ok(w.score === 1 && w.dist >= 8, 'the first point comes at 8');
    const z = tunnel(1, 64, 120); z.dist = 100; z.pods = 3; CH.step(z, T);
    ok(z.score === Math.floor(z.dist / 8) + 15, 'three pods are fifteen points');
  }

  /* ---------- the end ---------- */
  {
    const s = fresh(1, 5);
    run(s, 3);
    ok(s.over && has(s, 'over') && count(s, 'over') === 1 && CH.result(s) === 'over', 'a ship that is never held falls into the bottom wall (told once)');
    ok(ticks(s) >= 30 && ticks(s) <= 70, 'and it takes about a second (' + (ticks(s) / 60).toFixed(2) + ')');
    const st = state(s), n = s.ev.length; CH.step(s, 1); CH.step(s, T, { hold: true });
    ok(state(s) === st && s.ev.length === n, 'after the end nothing changes');
    for (let lv = 0; lv < 3; lv++) { const t = fresh(lv, 3); run(t, 4); ok(t.over && ticks(t) > 25 && ticks(t) < 80, 'level ' + lv + ': a ship nobody holds is out in the first second or so (' + ticks(t) + ' ticks)'); }
    const w = fresh(1, 5); CH.step(w, 50);
    ok(w.over && ticks(w) < 80 && count(w, 'over') === 1, 'a long step that goes over the end stops at the end (' + ticks(w) + ' ticks), told once');
    const u = fresh(1, 5), u2 = fresh(1, 5);
    run(u, 1, { hold: true }); run(u2, 1, { hold: true });
    ok(state(u) === state(u2), 'the same play gives the same game');
  }

  /* ---------- steps of any size ---------- */
  {
    const s = tunnel(1, 64, 120);
    CH.step(s, T); ok(ticks(s) === 1, 'a step of one tick is one tick');
    CH.step(s, 1 / 120); ok(ticks(s) === 1, 'half a tick is kept for later');
    CH.step(s, 1 / 120); ok(ticks(s) === 2, 'and two halves make one');
    const a = tunnel(1, 64, 120); CH.step(a, 0.5); ok(ticks(a) === 30, 'a step of half a second is thirty ticks (' + ticks(a) + ')');
    const b = tunnel(1, 64, 120); for (let i = 0; i < 100; i++) CH.step(b, 0.005); ok(ticks(b) === 30, 'a hundred steps of 0.005 are thirty ticks (' + ticks(b) + ')');
    const d = tunnel(1, 64, 120); CH.step(d, 5); ok(ticks(d) === 60 && !d.over, 'a step of five seconds counts as one second');
    if (!mutant) { const e = tunnel(1, 64, 120); CH.step(e, Infinity); ok(ticks(e) === 60, 'an endless step counts as one second'); }
    const f = tunnel(1, 64, 120); for (let i = 0; i < 30; i++) CH.step(f, 0.0123); ok(ticks(f) === 22, 'odd steps add up (30 x 0.0123 is 22 ticks, ' + ticks(f) + ')');
    const g = tunnel(1, 64, 120), g0 = state(g);
    CH.step(g, 0); CH.step(g, -1); CH.step(g, NaN); CH.step(g, '1'); CH.step(g, null); CH.step(g, undefined); CH.step(g, {}); CH.step(g, -Infinity);
    ok(state(g) === g0 && g.t === 0 && g.acc === 0, 'steps that are zero, negative or not numbers do nothing');
    const h1 = tunnel(1, 64, 120), h2 = tunnel(1, 64, 120);
    run(h1, 0.9, { hold: true }); for (let i = 0; i < 9; i++) CH.step(h2, 0.1, { hold: true });
    ok(h1.y === h2.y && h1.vy === h2.vy && h1.dist === h2.dist && ticks(h1) === 54 && ticks(h2) === 54, 'the same inputs in other step sizes give the same game (' + h1.y.toFixed(3) + ' and ' + h2.y.toFixed(3) + ')');
    const k1 = fresh(2, 8), k2 = fresh(2, 8);
    for (let i = 0; i < 1200; i++) { CH.step(k1, T, bot(k1)); CH.step(k2, T, bot(k2)); }
    ok(state(k1) === state(k2), 'the same seed and the same steering play the same game');
  }

  /* ---------- bots at every level ---------- */
  {
    const seeds = deep ? 14 : 5, MIN = [540, 680, 880], secs = 60;
    for (let lv = 0; lv < 3; lv++) {
      let min = 1e9, dead = 0, sum = 0, pods = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        const s = fresh(lv, seed);
        for (let i = 0; i < 60 * secs && !s.over; i++) { CH.step(s, T, bot(s)); s.ev.length = 0; }
        min = Math.min(min, s.score); sum += s.score; pods += s.pods; if (s.over) dead++;
      }
      ok(dead === 0, 'level ' + lv + ': the bot never touches a wall in a minute (' + dead + ' of ' + seeds + ' did)');
      ok(min >= MIN[lv], 'level ' + lv + ': and scores at least ' + MIN[lv] + ' on every seed in a minute (lowest ' + min + ', average ' + Math.round(sum / seeds) + ')');
      ok(pods > seeds * 5, 'level ' + lv + ': and passes pods on the way (' + pods + ')');
    }
  }
  {
    /* a slower player (acts a fifth of a second late): easy for the first level, then harder at each level */
    const seeds = deep ? 8 : 4, med = [];
    for (let lv = 0; lv < 3; lv++) {
      const ts = [];
      for (let seed = 1; seed <= seeds; seed++) {
        const s = fresh(lv, seed), p = slow();
        for (let i = 0; i < 60 * 90 && !s.over; i++) { CH.step(s, T, p(s)); s.ev.length = 0; }
        ts.push(s.t);
      }
      ts.sort((a, b) => a - b); med.push(ts[seeds >> 1]);
    }
    ok(med[0] > 60 && med[1] > 20 && med[1] < 80 && med[2] < 40, 'a slower player lasts ' + med.map(m => m.toFixed(0)).join(', ') + ' seconds at the three levels');
    ok(med[0] > med[1] && med[1] > med[2], 'and lasts less at each level');
  }
  return c;
}

const BREAKS = [
  /* the numbers */
  ['the ship is faster across', 'W: 128,', 'W: 140,'],
  ['the view is lower', 'H: 128,', 'H: 120,'],
  ['the ship is further to the right', 'SHIPX: 32,', 'SHIPX: 40,'],
  ['the ship is wider', 'HW: 3,', 'HW: 4,'],
  ['the ship is taller', 'HH: 1.5,', 'HH: 2.5,'],
  ['nodes are further apart', 'SEG: 8,', 'SEG: 10,'],
  ['the channel may go nearer the edge', 'MARGIN: 6,', 'MARGIN: 3,'],
  ['the start is shorter', 'START: 12,', 'START: 8,'],
  ['the start is less wide', 'EXTRA: 16,', 'EXTRA: 8,'],
  ['gravity is stronger', 'GRAV: 150,', 'GRAV: 180,'],
  ['the push is weaker', 'UP: 210,', 'UP: 170,'],
  ['the top speed is higher', 'VMAX: 55,', 'VMAX: 70,'],
  ['pods are bigger', 'PODR: 3,', 'PODR: 4,'],
  ['pods may be near the walls', 'PODM: 7,', 'PODM: 4,'],
  ['pods may be close together', 'PODGAP: 6,', 'PODGAP: 3,'],
  ['a pod is worth more', 'PODPTS: 5,', 'PODPTS: 8,'],
  ['a point is every ten units', 'DPT: 8', 'DPT: 10'],
  ['the easy level is faster', 'v0: 45, vmax: 80, ramp: 1.2,', 'v0: 55, vmax: 80, ramp: 1.2,'],
  ['the easy level tops out higher', 'v0: 45, vmax: 80,', 'v0: 45, vmax: 95,'],
  ['the speed grows faster on the middle level', 'v0: 55, vmax: 100, ramp: 1.6,', 'v0: 55, vmax: 100, ramp: 2.4,'],
  ['the hard level is slower', 'v0: 65, vmax: 120,', 'v0: 65, vmax: 105,'],
  ['the easy level is narrower', 'gap0: 64, gapMin: 48,', 'gap0: 64, gapMin: 40,'],
  ['the middle level starts wider', 'gap0: 58, gapMin: 40,', 'gap0: 66, gapMin: 40,'],
  ['the hard level ends wider', 'gapMin: 34, far: 2800,', 'gapMin: 38, far: 2800,'],
  ['the gap narrows more slowly', 'gapMin: 40, far: 3000,', 'gapMin: 40, far: 4000,'],
  ['the easy level bends more', 'far: 3000, curve: 1, smax: 2,', 'far: 3000, curve: 1.5, smax: 2,'],
  ['the middle level may bend steeper', 'curve: 1.3, smax: 2.5,', 'curve: 1.3, smax: 3.5,'],
  ['the hard level has less memory', 'curve: 1.6, smax: 3, keep: 0.9,', 'curve: 1.6, smax: 3, keep: 0.5,'],
  ['the easy level has more pods', 'keep: 0.9, pods: 0.16', 'keep: 0.9, pods: 0.3'],
  ['the hard level has fewer pods', 'keep: 0.9, pods: 0.14', 'keep: 0.9, pods: 0.07'],
  /* the making of the channel */
  ['the step is not 1/60', 'var STEP = 1 / 60;', 'var STEP = 1 / 50;'],
  ['level 1 is not the default', 'var lv = level === 0 || level === 2 ? level : 1', 'var lv = level === 0 || level === 1 ? level : 2'],
  ['the seed is not used', 'rnd: G.rng(seed),', 'rnd: G.rng(1),'],
  ['the ship starts too high', 'y: CH.H / 2, vy: 0', 'y: CH.H / 2 - 10, vy: 0'],
  ['the ship starts moving', 'y: CH.H / 2, vy: 0', 'y: CH.H / 2, vy: -10'],
  ['the start speed is not the level speed', 'v: CH.LEVELS[lv].v0,', 'v: CH.LEVELS[lv].vmax,'],
  ['the channel is not made past the edge', 'while (s.nodes[s.nodes.length - 1].x < s.dist + CH.W + CH.SEG) node(s);', 'while (s.nodes[s.nodes.length - 1].x < s.dist + CH.W) node(s);'],
  ['a node takes two random numbers', 'r1 = s.rnd(), r2 = s.rnd(), r3 = s.rnd(),', 'r1 = s.rnd(), r2 = s.rnd(), r3 = 0.5,'],
  ['a start node takes no random number', 'var L = CH.LEVELS[s.level], r1 = s.rnd(), r2 = s.rnd(), r3 = s.rnd(), n = s.made', 'var L = CH.LEVELS[s.level], r1 = 0.5, r2 = 0.5, r3 = 0.5, n = s.made'],
  ['a node is not on the grid', 'x = n * CH.SEG,', 'x = n * CH.SEG + 1,'],
  ['the start is not in the middle', 'c = CH.H / 2; s.slope = 0; }', 'c = CH.H / 2 + 5; s.slope = 0; }'],
  ['the start does not narrow', 'g = L.gap0 + CH.EXTRA * (1 - n / CH.START);', 'g = L.gap0 + CH.EXTRA;'],
  ['the gap does not narrow', 'g = lerp(L.gap0, L.gapMin, Math.min(1, x / L.far));', 'g = L.gap0;'],
  ['the gap narrows without end', 'g = lerp(L.gap0, L.gapMin, Math.min(1, x / L.far));', 'g = lerp(L.gap0, L.gapMin, x / L.far);'],
  ['the middle has no memory', 's.slope = clamp(s.slope * L.keep + (r1 - 0.5) * 2 * L.curve, -L.smax, L.smax);', 's.slope = clamp((r1 - 0.5) * 2 * L.curve, -L.smax, L.smax);'],
  ['the middle may bend without a limit', 's.slope = clamp(s.slope * L.keep + (r1 - 0.5) * 2 * L.curve, -L.smax, L.smax);', 's.slope = s.slope * L.keep + (r1 - 0.5) * 2 * L.curve;'],
  ['the bends are one-sided', '(r1 - 0.5) * 2 * L.curve', 'r1 * L.curve'],
  ['the middle does not follow the last node', 'c = last.c + s.slope;', 'c = CH.H / 2 + s.slope * 5;'],
  ['the middle may leave the top', 'if (c < lo) { c = lo; s.slope = Math.abs(s.slope); }', 'if (c < lo - 10) { c = lo; s.slope = Math.abs(s.slope); }'],
  ['the middle does not turn back at the top', 'if (c < lo) { c = lo; s.slope = Math.abs(s.slope); }', 'if (c < lo) { c = lo; }'],
  ['the middle does not turn back at the bottom', 'else if (c > hi) { c = hi; s.slope = -Math.abs(s.slope); }', 'else if (c > hi) { c = hi; }'],
  ['the middle may leave the bottom', 'else if (c > hi) { c = hi; s.slope = -Math.abs(s.slope); }', 'else if (c > hi + 10) { c = hi; s.slope = -Math.abs(s.slope); }'],
  ['the top limit uses no gap', 'lo = CH.MARGIN + g / 2;', 'lo = CH.MARGIN;'],
  ['the bottom limit uses no gap', 'hi = CH.H - CH.MARGIN - g / 2;', 'hi = CH.H - CH.MARGIN;'],
  ['pods start at the start', 'n >= CH.START + 2 && r2 < L.pods', 'n >= 0 && r2 < L.pods'],
  ['pods are not by chance', 'r2 < L.pods && n - s.lastPod', 'r2 < 0.5 && n - s.lastPod'],
  ['pods may follow each other', 'n - s.lastPod >= CH.PODGAP', 'n - s.lastPod >= 1'],
  ['pods are too far apart', 'n - s.lastPod >= CH.PODGAP', 'n - s.lastPod >= CH.PODGAP + 6'],
  ['the last pod is not remembered', 's.lastPod = n; }', 's.lastPod = -100; }'],
  ['a pod is at the middle', 'y: c + (r3 - 0.5) * (g - 2 * CH.PODM)', 'y: c'],
  ['a pod may be at the wall', 'y: c + (r3 - 0.5) * (g - 2 * CH.PODM)', 'y: c + (r3 - 0.5) * g'],
  ['a pod is above the middle only', 'y: c + (r3 - 0.5) * (g - 2 * CH.PODM)', 'y: c - r3 * (g - 2 * CH.PODM)'],
  ['a pod starts taken', 'taken: false }; s.lastPod = n;', 'taken: true }; s.lastPod = n;'],
  /* the walls */
  ['the edges are not interpolated', 'f = clamp((x - a.x) / CH.SEG, 0, 1);', 'f = 0;'],
  ['the edges are not kept in range', 'f = clamp((x - a.x) / CH.SEG, 0, 1);', 'f = (x - a.x) / CH.SEG;'],
  ['the top is the bottom', 'top: lerp(a.c - a.g / 2, b.c - b.g / 2, f), bot: lerp(a.c + a.g / 2, b.c + b.g / 2, f)', 'top: lerp(a.c - a.g / 2, b.c - b.g / 2, f), bot: lerp(a.c + a.g / 2, b.c + b.g / 2, 0)'],
  ['the gap is not halved', 'top: lerp(a.c - a.g / 2,', 'top: lerp(a.c - a.g,'],
  ['the index goes wrong before the first node', 'if (i < 0) i = 0;', 'if (i < 0) i = 1;'],
  ['the index goes wrong past the last node', 'if (i > n.length - 2) i = n.length - 2;', 'if (i > n.length - 3) i = n.length - 3;'],
  ['the ship width is not used on the left', 'var x0 = s.dist + CH.SHIPX - CH.HW,', 'var x0 = s.dist + CH.SHIPX,'],
  ['the ship width is not used on the right', 'x1 = x0 + 2 * CH.HW,', 'x1 = x0,'],
  ['the left end is not looked at', 'e = CH.edges(s, x1);\n    if (e.top > top) top = e.top;', 'e = CH.edges(s, x1);\n    top = e.top;'],
  ['the bottom at the right end is not looked at', 'if (e.bot < bot) bot = e.bot;', 'bot = e.bot;'],
  ['the top at the right end is not looked at', 'if (e.top > top) top = e.top;', 'if (e.top < top) top = e.top;'],
  ['nodes under the ship are not looked at', 'if (nd.x > x0 && nd.x < x1) {', 'if (nd.x > x0 && nd.x < x0) {'],
  ['the top at a node is not looked at', 'if (nd.c - nd.g / 2 > top) top = nd.c - nd.g / 2;', 'if (nd.c - nd.g / 2 < top) top = nd.c - nd.g / 2;'],
  ['the bottom at a node is not looked at', 'if (nd.c + nd.g / 2 < bot) bot = nd.c + nd.g / 2;', 'if (nd.c + nd.g / 2 > bot) bot = nd.c + nd.g / 2;'],
  ['the top has no ship height', 'return s.y - CH.HH < top ||', 'return s.y < top ||'],
  ['the bottom has no ship height', '|| s.y + CH.HH > bot;', '|| s.y > bot;'],
  ['the top wall is soft', 'return s.y - CH.HH < top ||', 'return s.y - CH.HH < top - 1 ||'],
  ['the bottom wall is soft', '|| s.y + CH.HH > bot;', '|| s.y + CH.HH > bot + 1;'],
  ['the top wall is not there', 'return s.y - CH.HH < top ||', 'return false ||'],
  ['the bottom wall is not there', '|| s.y + CH.HH > bot;', '|| false;'],
  /* the flight */
  ['holding does not push up', 'inp && inp.hold ? -CH.UP : CH.GRAV', 'inp && inp.hold ? CH.GRAV : CH.GRAV'],
  ['holding pushes down', 'inp && inp.hold ? -CH.UP : CH.GRAV', 'inp && inp.hold ? CH.UP : CH.GRAV'],
  ['letting go does not pull down', 'inp && inp.hold ? -CH.UP : CH.GRAV', 'inp && inp.hold ? -CH.UP : 0'],
  ['letting go pulls up', 'inp && inp.hold ? -CH.UP : CH.GRAV', 'inp && inp.hold ? -CH.UP : -CH.GRAV'],
  ['the speed is not limited going down', 'clamp(s.vy + (inp && inp.hold ? -CH.UP : CH.GRAV) * h, -CH.VMAX, CH.VMAX)', 'clamp(s.vy + (inp && inp.hold ? -CH.UP : CH.GRAV) * h, -CH.VMAX, 1e9)'],
  ['the speed is not limited going up', 'clamp(s.vy + (inp && inp.hold ? -CH.UP : CH.GRAV) * h, -CH.VMAX, CH.VMAX)', 'clamp(s.vy + (inp && inp.hold ? -CH.UP : CH.GRAV) * h, -1e9, CH.VMAX)'],
  ['the speed is not used', 's.y += s.vy * h;', 's.y += s.vy * h * 0.5;'],
  ['the ship moves before the speed changes', 's.vy = clamp(s.vy + (inp && inp.hold ? -CH.UP : CH.GRAV) * h, -CH.VMAX, CH.VMAX);\n    s.y += s.vy * h;', 's.y += s.vy * h;\n    s.vy = clamp(s.vy + (inp && inp.hold ? -CH.UP : CH.GRAV) * h, -CH.VMAX, CH.VMAX);'],
  ['the channel does not move', 's.dist += s.v * h;', 's.dist += 0;'],
  ['the channel moves by the top speed', 's.dist += s.v * h;', 's.dist += L.vmax * h;'],
  ['the speed does not grow', 's.v = Math.min(L.vmax, L.v0 + L.ramp * s.t);', 's.v = L.v0;'],
  ['the speed has no top', 's.v = Math.min(L.vmax, L.v0 + L.ramp * s.t);', 's.v = L.v0 + L.ramp * s.t;'],
  ['the speed grows with the distance', 's.v = Math.min(L.vmax, L.v0 + L.ramp * s.t);', 's.v = Math.min(L.vmax, L.v0 + L.ramp * s.dist / 50);'],
  ['time does not pass', 's.t += h;', 's.t += 0;'],
  ['the channel is made before it moves', 'sx = s.dist + CH.SHIPX;\n    fill(s);', 'sx = s.dist + CH.SHIPX;'],
  ['old nodes are kept', 'while (s.nodes.length > 2 && s.nodes[1].x <= s.dist) s.nodes.shift();', ''],
  ['too many nodes are dropped', 'while (s.nodes.length > 2 && s.nodes[1].x <= s.dist) s.nodes.shift();', 'while (s.nodes.length > 2 && s.nodes[1].x <= s.dist + 40) s.nodes.shift();'],
  /* the pods */
  ['pods are taken from further away across', 'Math.abs(nd.x - sx) <= CH.HW + CH.PODR', 'Math.abs(nd.x - sx) <= CH.HW + CH.PODR + 4'],
  ['pods are taken from less far across', 'Math.abs(nd.x - sx) <= CH.HW + CH.PODR', 'Math.abs(nd.x - sx) <= CH.PODR'],
  ['pods are taken from further away up and down', 'Math.abs(nd.pod.y - s.y) <= CH.HH + CH.PODR', 'Math.abs(nd.pod.y - s.y) <= CH.HH + CH.PODR + 2'],
  ['pods are taken from less far up and down', 'Math.abs(nd.pod.y - s.y) <= CH.HH + CH.PODR', 'Math.abs(nd.pod.y - s.y) <= CH.PODR'],
  ['pods are taken more than once', '!nd.pod.taken &&', 'true &&'],
  ['a pod is not marked as taken', 'nd.pod.taken = true;', 'nd.pod.taken = false;'],
  ['a pod does not count', 's.pods++;', 's.pods += 0;'],
  ['a pod counts twice', 's.pods++;', 's.pods += 2;'],
  ['the place of a pod is not kept', 's.got = { x: nd.x, y: nd.pod.y };', 's.got = null;'],
  ['the place of a pod is wrong', 's.got = { x: nd.x, y: nd.pod.y };', 's.got = { x: nd.x, y: s.y };'],
  ['a pod is not told', "s.ev.push('pod');", ''],
  ['a pod is told as the end', "s.ev.push('pod');", "s.ev.push('over');"],
  ['pods are not looked at', 'if (nd.pod && !nd.pod.taken', 'if (false && nd.pod && !nd.pod.taken'],
  ['pods are looked at after the walls', "if (blocked(s)) { s.over = true; s.ev.push('over'); }", "if (blocked(s)) { s.over = true; s.ev.length = 0; s.ev.push('over'); }"],
  /* the score and the end */
  ['the distance does not score', 's.score = Math.floor(s.dist / CH.DPT) + CH.PODPTS * s.pods;', 's.score = CH.PODPTS * s.pods;'],
  ['the pods do not score', 's.score = Math.floor(s.dist / CH.DPT) + CH.PODPTS * s.pods;', 's.score = Math.floor(s.dist / CH.DPT);'],
  ['the score is rounded up', 's.score = Math.floor(s.dist / CH.DPT) +', 's.score = Math.ceil(s.dist / CH.DPT) +'],
  ['the score is not whole', 's.score = Math.floor(s.dist / CH.DPT) +', 's.score = (s.dist / CH.DPT) +'],
  ['the game does not end', "if (blocked(s)) { s.over = true; s.ev.push('over'); }", "if (blocked(s)) { s.ev.push('over'); }"],
  ['the end is not told', "if (blocked(s)) { s.over = true; s.ev.push('over'); }", 'if (blocked(s)) { s.over = true; }'],
  ['the end is told twice', "if (blocked(s)) { s.over = true; s.ev.push('over'); }", "if (blocked(s)) { s.over = true; s.ev.push('over'); s.ev.push('over'); }"],
  ['the result is always over', "CH.result = function (s) { return s.over ? 'over' : ''; };", "CH.result = function (s) { return 'over'; };"],
  ['the result is never over', "CH.result = function (s) { return s.over ? 'over' : ''; };", "CH.result = function (s) { return ''; };"],
  ['the score function is wrong', 'CH.score = function (s) { return s.score; };', 'CH.score = function (s) { return s.pods; };'],
  ['steps go on after the end', 'if (s.over || typeof dt', 'if (typeof dt'],
  ['a step that is not a number counts', "|| typeof dt !== 'number' || !(dt > 0)) return;", '|| !(dt > 0)) return;'],
  ['a negative step counts', "|| typeof dt !== 'number' || !(dt > 0)) return;", "|| typeof dt !== 'number') return;"],
  ['a long step counts in full', 'if (dt > 1) dt = 1;', ''],
  ['a long step is cut short', 'if (dt > 1) dt = 1;', 'if (dt > 0.2) dt = 0.2;'],
  ['the end does not stop the steps', 'while (s.acc >= STEP - 1e-9 && !s.over) {', 'while (s.acc >= STEP - 1e-9) {'],
  ['the remainder is lost', 's.acc += dt;', 's.acc = dt;'],
  ['a step is a tick too early', 'while (s.acc >= STEP - 1e-9', 'while (s.acc >= STEP / 2'],
  ['no tolerance in the tick', 'while (s.acc >= STEP - 1e-9', 'while (s.acc >= STEP + 1e-9'],
  ['the tick leaves out the pull of the input', 'tick(s, STEP, inp);', 'tick(s, STEP);']
];

const n = S.run(battery, BREAKS, 130);
S.purity();
S.end();
