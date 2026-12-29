/* node tests/games.test.js: the rules of the two small games («القافلة» and «صناديق التمر») in assets/www/games-core.js.
   1) the real file: the seeded random, every rule of the snake-style game and of the paddle-and-ball game, and two bots that play whole games while the
      invariants (nothing outside the field, no two camels on one cell, the crate count, the score) are checked after every move
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice, so a check that can no longer fail is found here
   3) the file itself: plain ES5, no page, no storage, no network, no clock, no random number except the seeded one
   FAYYAD_ROOT=<dir> points at another copy of the work folder (used by nobody but a mutation run). */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.FAYYAD_ROOT || path.join(__dirname, '..');
const FILE = path.join(ROOT, 'assets', 'www', 'games-core.js');
const SRC = fs.readFileSync(FILE, 'utf8');

function load(source, noImul) {
  const ctx = vm.createContext({});
  if (noImul) vm.runInContext('Math.imul = undefined;', ctx);
  vm.runInContext(source, ctx, { filename: 'games-core.js' });
  return vm.runInContext('GAMEC', ctx);
}

/* the reference version of the seeded random (the well known 32-bit generator the file is meant to be) */
function refRng(seed) {
  let a = (seed >>> 0) || 0x9E3779B9;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function battery(G) {
  const f = []; let n = 0;
  const ok = (c, m) => { n++; if (!c) f.push(m); };
  const SN = G.snake, CR = G.crates;
  const cell = (x, y) => ({ x: x, y: y });
  const drain = s => { const e = s.ev.slice(); s.ev.length = 0; return e; };
  const has = (e, k) => e.indexOf(k) >= 0;

  /* ---------- the seeded random ---------- */
  {
    const a = G.rng(7), b = G.rng(7), c = G.rng(8), r = refRng(7);
    let same = true, diff = false, inRange = true, ref = true;
    for (let i = 0; i < 1000; i++) {
      const x = a(), y = b(), z = c(), w = r();
      if (x !== y) same = false;
      if (x !== z) diff = true;
      if (!(x >= 0 && x < 1)) inRange = false;
      if (x !== w) ref = false;
    }
    ok(same, 'the same seed gives the same numbers');
    ok(diff, 'another seed gives other numbers');
    ok(inRange, 'every number is at least 0 and under 1');
    ok(ref, 'the numbers are the ones of the reference generator');
    const z0 = G.rng(0), z1 = G.rng(0);
    ok(z0() === z1() && z0() !== z0(), 'seed 0 works and moves on');
  }

  /* ---------- «القافلة»: the start ---------- */
  {
    const s = SN.create(7);
    ok(s.cols === 16 && s.rows === 22, 'the field is 16 x 22');
    ok(s.snake.length === 3 && s.dates === 0 && s.score === 0 && s.lv === 1 && s.over === '', 'three camels, nothing eaten, level 1, not over');
    ok(s.snake.every(c => c.x >= 0 && c.y >= 0 && c.x < s.cols && c.y < s.rows), 'the line starts inside the field');
    ok(s.dir.x === 1 && s.dir.y === 0, 'it starts going right');
    ok(s.snake[0].x === s.snake[1].x + 1 && s.snake[1].x === s.snake[2].x + 1, 'the head is the right-most camel');
    ok(!!s.food && !s.snake.some(c => c.x === s.food.x && c.y === s.food.y), 'the first date is not under a camel');
    const spots = {};
    for (let k = 1; k <= 30; k++) { const t = SN.create(k); spots[t.food.x + ',' + t.food.y] = 1; }
    ok(Object.keys(spots).length > 8, 'the first date lands in many places across seeds');
    const small = SN.create(5, 8, 9);
    ok(small.cols === 8 && small.rows === 9, 'a size can be given');
  }

  /* ---------- moving, eating, growing ---------- */
  {
    const s = SN.create(7); s.food = cell(15, 0);
    const h = s.snake[0], t = s.snake[2];
    SN.step(s);
    ok(s.snake[0].x === h.x + 1 && s.snake[0].y === h.y, 'the head moves one cell');
    ok(s.snake.length === 3 && !s.snake.some(c => c.x === t.x && c.y === t.y), 'the tail follows and the length stays');
    ok(s.ticks === 1, 'the move is counted');
  }
  {
    const s = SN.create(7); const h = s.snake[0]; s.food = cell(h.x + 1, h.y);
    const old = s.food;
    SN.step(s); const e = drain(s);
    ok(s.score === 1 && s.dates === 1 && s.snake.length === 4, 'a date: 1 point, 1 date, one more camel');
    ok(has(e, 'eat'), 'a date gives the event «eat»');
    ok(!!s.food && !(s.food.x === old.x && s.food.y === old.y) && !s.snake.some(c => c.x === s.food.x && c.y === s.food.y), 'the next date is somewhere else and not under a camel');
    SN.step(s);
    ok(s.snake.length === 4, 'the line does not grow again without a date');
  }

  /* ---------- turning ---------- */
  {
    const s = SN.create(7); s.food = cell(0, 0);
    ok(SN.turn(s, -1, 0) === false, 'a reverse is refused');
    ok(SN.turn(s, 1, 0) === false, 'the same way is refused');
    ok(SN.turn(s, 1, 1) === false && SN.turn(s, 0, 0) === false && SN.turn(s, 2, 0) === false, 'a diagonal or no move is refused');
    ok(SN.turn(s, 0, 1) === true, 'a turn down is taken');
    ok(SN.turn(s, 0, -1) === false, 'a reverse of the turn that waits is refused');
    ok(SN.turn(s, 1, 0) === true, 'a second turn can wait');
    ok(SN.turn(s, 0, 1) === false, 'no more than two turns wait');
    SN.step(s);
    ok(s.dir.x === 0 && s.dir.y === 1 && s.queue.length === 1, 'the first move takes the first turn');
    SN.step(s);
    ok(s.dir.x === 1 && s.dir.y === 0 && s.queue.length === 0, 'the second move takes the second turn');
    s.over = 'wall';
    ok(SN.turn(s, 0, 1) === false, 'after the end nothing is taken');
  }

  /* ---------- the four walls ---------- */
  {
    const cases = [
      ['right', [cell(15, 5), cell(14, 5), cell(13, 5)], { x: 1, y: 0 }],
      ['left', [cell(0, 5), cell(1, 5), cell(2, 5)], { x: -1, y: 0 }],
      ['top', [cell(5, 0), cell(5, 1), cell(5, 2)], { x: 0, y: -1 }],
      ['bottom', [cell(5, 21), cell(5, 20), cell(5, 19)], { x: 0, y: 1 }]
    ];
    cases.forEach(c => {
      const s = SN.create(7); s.snake = c[1]; s.dir = c[2]; s.food = cell(8, 8);
      SN.step(s); const e = drain(s);
      ok(s.over === 'wall' && has(e, 'over'), 'the ' + c[0] + ' wall ends the round');
      ok(s.snake.length === 3 && s.snake[0].x === c[1][0].x && s.snake[0].y === c[1][0].y, 'the line stays where it was at the ' + c[0] + ' wall');
      const before = JSON.stringify(s.snake); SN.step(s);
      ok(JSON.stringify(s.snake) === before && s.ticks === 1, 'a move after the end changes nothing');
    });
    const s = SN.create(7); s.snake = [cell(15, 5), cell(14, 5), cell(13, 5)]; s.dir = { x: 1, y: 0 }; s.food = cell(8, 8);
    SN.turn(s, 0, 1); SN.step(s);
    ok(s.over === '' && s.snake[0].x === 15 && s.snake[0].y === 6, 'a turn at the wall edge saves the line');
  }

  /* ---------- the line itself ---------- */
  {
    const s = SN.create(7); s.food = cell(0, 0);
    s.snake = [cell(5, 5), cell(6, 5), cell(6, 6), cell(5, 6), cell(4, 6)]; s.dir = { x: -1, y: 0 };
    SN.turn(s, 0, 1); SN.step(s);
    ok(s.over === 'self', 'running into the line ends the round');
  }
  {
    const s = SN.create(7); s.food = cell(0, 0);
    s.snake = [cell(5, 5), cell(6, 5), cell(6, 6), cell(5, 6)]; s.dir = { x: -1, y: 0 };
    SN.turn(s, 0, 1); SN.step(s);
    ok(s.over === '' && s.snake[0].x === 5 && s.snake[0].y === 6 && s.snake.length === 4, 'the cell the tail leaves is free');
  }
  {
    const s = SN.create(7); s.food = cell(0, 0); s.grow = 1;
    s.snake = [cell(5, 5), cell(6, 5), cell(6, 6), cell(5, 6)]; s.dir = { x: -1, y: 0 };
    SN.turn(s, 0, 1); SN.step(s);
    ok(s.over === 'self', 'the cell of the tail is not free while the line is growing');
  }

  /* ---------- the golden date ---------- */
  {
    const s = SN.create(7); s.dates = 3; s.score = 3; const h = s.snake[0]; s.food = cell(h.x + 1, h.y);
    SN.step(s); const e = drain(s);
    ok(s.dates === 4 && !!s.bonus && has(e, 'bonusnew'), 'after the fourth date a golden date appears');
    ok(s.bonus && s.bonus.ttl <= 48 && s.bonus.ttl >= 45, 'the golden date stays for 48 moves');
    ok(s.bonus && !s.snake.some(c => c.x === s.bonus.x && c.y === s.bonus.y) && !(s.bonus.x === s.food.x && s.bonus.y === s.food.y), 'the golden date is on a free cell');
    ok(s.lv === 2 && has(e, 'level'), 'the fourth date raises the level');
  }
  {
    const s = SN.create(7); s.food = cell(0, 0); const h = s.snake[0]; s.bonus = { x: h.x + 1, y: h.y, ttl: 10 };
    SN.step(s); const e = drain(s);
    ok(s.score === 5 && s.dates === 0 && s.bonus === null && has(e, 'bonus'), 'the golden date is worth 5 and is not a date');
    ok(s.snake.length === 4, 'the golden date adds a camel now');
    SN.step(s);
    ok(s.snake.length === 5, 'and one more on the next move');
    SN.step(s);
    ok(s.snake.length === 5, 'then the line stays the same');
  }
  {
    const s = SN.create(7); s.food = cell(0, 0); s.bonus = { x: 12, y: 3, ttl: 2 };
    SN.step(s); ok(!!s.bonus && s.bonus.ttl === 1, 'the golden date counts its moves down');
    SN.step(s); const e = drain(s);
    ok(s.bonus === null && has(e, 'bonusgone'), 'the golden date goes when its time is up');
  }

  /* ---------- level and speed ---------- */
  {
    const L = d => SN.level({ dates: d });
    ok(L(0) === 1 && L(3) === 1 && L(4) === 2 && L(8) === 3 && L(44) === 12 && L(400) === 12, 'a level every four dates, 12 at most');
    ok(SN.interval({ dates: 0 }) === 150 && SN.interval({ dates: 4 }) === 143, 'the first move takes 150 ms, 7 ms less each level');
    let mono = true, floor = true, prev = 1e9;
    for (let d = 0; d <= 200; d++) { const v = SN.interval({ dates: d }); if (v > prev) mono = false; if (v < 70) floor = false; prev = v; }
    ok(mono && floor, 'the line never slows down and never goes under 70 ms');
  }

  /* ---------- a full field ---------- */
  {
    const s = SN.create(5, 6, 6); const path = [];
    for (let y = 0; y < 6; y++) for (let k = 0; k < 6; k++) path.push(cell(y % 2 === 0 ? k : 5 - k, y));
    s.snake = path.slice(0, 35).reverse(); s.dir = { x: -1, y: 0 }; s.food = path[35]; s.bonus = null; s.grow = 0;
    SN.step(s); const e = drain(s);
    ok(s.over === 'win' && s.snake.length === 36 && has(e, 'over'), 'a camel on every cell is a win');
  }

  /* ---------- a bot plays whole games ---------- */
  {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let totalDates = 0, allSound = true, why = '';
    for (let seed = 1; seed <= 6; seed++) {
      const s = SN.create(seed), mirror = SN.create(seed);
      let bonuses = 0, eats = 0, dead = false;
      for (let i = 0; i < 4000 && !s.over; i++) {
        const h = s.snake[0], d = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
        const T = s.food, last = s.snake[s.snake.length - 1];
        let best = null, bd = 1e9;
        dirs.forEach(v => {
          if (v[0] === -d.x && v[1] === -d.y) return;
          const nx = h.x + v[0], ny = h.y + v[1];
          if (nx < 0 || ny < 0 || nx >= s.cols || ny >= s.rows) return;
          if (s.snake.some((c, k) => c.x === nx && c.y === ny && !(k === s.snake.length - 1 && !s.grow))) return;
          const dist = Math.abs(nx - T.x) + Math.abs(ny - T.y);
          if (dist < bd) { bd = dist; best = v; }
        });
        if (best && (best[0] !== d.x || best[1] !== d.y)) SN.turn(s, best[0], best[1]);
        SN.step(s);
        const e = drain(s);
        e.forEach(k => { if (k === 'bonus') bonuses++; if (k === 'eat') eats++; });
        /* the same moves on a second copy give the same game */
        if (best && (best[0] !== mirror.dir.x || best[1] !== mirror.dir.y) && mirror.queue.length === 0) SN.turn(mirror, best[0], best[1]);
        else if (best && mirror.queue.length) SN.turn(mirror, best[0], best[1]);
        SN.step(mirror); mirror.ev.length = 0;
        if (!s.over) {
          const seen = {};
          for (const c of s.snake) {
            const key = c.x + ',' + c.y;
            if (c.x < 0 || c.y < 0 || c.x >= s.cols || c.y >= s.rows || seen[key]) { allSound = false; why = 'cells ' + key + ' seed ' + seed + ' step ' + i; }
            seen[key] = 1;
          }
          if (s.food && seen[s.food.x + ',' + s.food.y]) { allSound = false; why = 'date under a camel'; }
          if (s.bonus && (seen[s.bonus.x + ',' + s.bonus.y] || (s.food && s.food.x === s.bonus.x && s.food.y === s.bonus.y))) { allSound = false; why = 'golden date under something'; }
          if (s.snake.length + s.grow !== 3 + s.dates + 2 * bonuses) { allSound = false; why = 'length ' + s.snake.length + '+' + s.grow + ' vs ' + (3 + s.dates + 2 * bonuses); }
          if (s.score !== s.dates + 5 * bonuses) { allSound = false; why = 'score'; }
          if (s.dates !== eats) { allSound = false; why = 'dates vs events'; }
          if (s.lv !== SN.level(s)) { allSound = false; why = 'level'; }
        }
        if (!allSound) break;
      }
      dead = !!s.over;
      totalDates += s.dates;
      ok(JSON.stringify(s) === JSON.stringify(mirror) || !allSound, 'the same seed and the same moves give the same game (seed ' + seed + ')');
      ok(allSound, 'the bot game keeps its rules (seed ' + seed + '): ' + why);
      ok(dead || s.ticks >= 4000, 'a bot game ends or runs its length (seed ' + seed + ')');
    }
    ok(totalDates >= 30, 'the bots ate at least 30 dates in total, so the checks are looking at real games (' + totalDates + ')');
  }

  /* ---------- «صناديق التمر»: the crates ---------- */
  {
    const s = CR.create(3, 1);
    ok(s.w === 128 && s.h === 176, 'the field is 128 x 176');
    ok(s.bricks.length === 48 && s.left === 48 && s.lives === 3 && s.level === 1 && s.score === 0 && s.over === '', 'level 1: 48 crates, 3 lives');
    ok(s.stuck && s.ball.vx === 0 && s.ball.vy === 0, 'the date waits on the mat');
    ok(Math.abs(s.ball.x - (s.pad.x + s.pad.w / 2)) < 1e-9 && s.ball.y < s.pad.y, 'and sits above the middle of the mat');
    let inside = true, hard = 0, disjoint = true;
    s.bricks.forEach((b, i) => {
      if (b.x < 0 || b.y < 0 || b.x + b.w > s.w || b.y + b.h > s.h * 0.5) inside = false;
      if (b.k === 2) hard++;
      for (let j = i + 1; j < s.bricks.length; j++) {
        const c = s.bricks[j];
        if (b.x < c.x + c.w && c.x < b.x + b.w && b.y < c.y + c.h && c.y < b.y + b.h) disjoint = false;
      }
    });
    ok(inside && hard === 0 && disjoint, 'every crate is inside the upper half, none overlaps another, none is hard on level 1');
    const minX = Math.min.apply(null, s.bricks.map(b => b.x)), maxX = Math.max.apply(null, s.bricks.map(b => b.x + b.w));
    ok(Math.abs(minX - (s.w - maxX)) < 1e-9, 'the crates sit in the middle (the same space left and right)');
    const rowVal = {}; s.bricks.forEach(b => { rowVal[b.r] = b.v; });
    ok([0, 1, 2, 3, 4, 5].map(r => rowVal[r]).join() === '7,7,5,5,3,3', 'the rows are worth 7, 7, 5, 5, 3, 3');
    const l2 = CR.create(3, 2), l3 = CR.create(3, 3), l4 = CR.create(3, 4);
    ok(l2.bricks.filter(b => b.k === 2).length === 8 && l2.bricks.length === 38, 'level 2: a hard top row and two empty lanes (38 crates)');
    ok(l3.bricks.length < 48 && l3.bricks.some(b => b.k === 2) && l3.bricks.some(b => b.k === 1), 'level 3: a chessboard with hard crates on top');
    ok(l4.bricks.filter(b => b.k === 2).length > 8, 'level 4: more hard crates');
    let all = true;
    for (let lv = 1; lv <= 40; lv++) if (!CR.create(1, lv).bricks.length) all = false;
    ok(all, 'every level up to 40 has crates');
  }

  /* ---------- speed ---------- */
  {
    const s = CR.create(3, 1);
    ok(CR.speed(s) === 80, 'level 1 starts at 80');
    s.level = 2; ok(CR.speed(s) === 89, 'level 2 starts at 89');
    s.level = 1; s.broke = 6; ok(CR.speed(s) === 83, 'every 6 crates add 3');
    s.broke = 500; ok(CR.speed(s) === 104, 'the crate part adds 24 at most');
    s.level = 60; ok(CR.speed(s) === 150, 'never over 150');
  }

  /* ---------- the mat and the date ---------- */
  {
    const s = CR.create(3, 1);
    CR.aim(s, -50); ok(s.pad.x === 0, 'the mat stops at the left wall');
    CR.aim(s, 500); ok(s.pad.x === s.w - s.pad.w, 'the mat stops at the right wall');
    CR.aim(s, 64); ok(Math.abs(s.pad.x - (64 - s.pad.w / 2)) < 1e-9, 'the mat is centred under a finger');
    const x0 = s.pad.x; CR.step(s, 0.1, { dir: 1 });
    ok(Math.abs(s.pad.x - (x0 + 17)) < 1e-9, 'a key moves the mat 170 px per second');
    CR.step(s, 10, { dir: -1 }); ok(s.pad.x === 0, 'and the mat does not leave the field');
    ok(Math.abs(s.ball.x - (s.pad.x + s.pad.w / 2)) < 1e-9, 'the waiting date moves with the mat');
  }
  {
    const s = CR.create(3, 1);
    ok(CR.launch(s) === true && !s.stuck, 'a launch frees the date');
    const sp = Math.sqrt(s.ball.vx * s.ball.vx + s.ball.vy * s.ball.vy);
    ok(Math.abs(sp - 80) < 1e-9 && s.ball.vy < 0 && Math.abs(s.ball.vx / s.ball.vy) <= Math.tan(0.3) + 1e-9, 'it goes up at the speed of the level, within about 17 degrees of straight');
    ok(CR.launch(s) === false, 'a second launch does nothing');
    const y0 = s.ball.y; CR.step(s, 1 / 60, {});
    ok(s.ball.y < y0, 'the date moves');
  }

  /* ---------- the walls ---------- */
  {
    const s = CR.create(3, 1); s.bricks = []; s.left = 1; s.bricks.push({ x: 60, y: 100, w: 12, h: 6, k: 1, k0: 1, r: 5, c: 3, v: 3 });
    s.stuck = false; s.ball.x = 3; s.ball.y = 80; s.ball.vx = -90; s.ball.vy = 0.001;
    CR.step(s, 1 / 30, {}); const e = drain(s);
    ok(s.ball.vx > 0 && s.ball.x >= s.ball.r && has(e, 'wall'), 'the left wall turns the date');
    s.ball.x = s.w - 3; s.ball.y = 80; s.ball.vx = 90; CR.step(s, 1 / 30, {});
    ok(s.ball.vx < 0 && s.ball.x <= s.w - s.ball.r, 'the right wall turns the date');
    s.ball.x = 30; s.ball.y = 3; s.ball.vx = 0; s.ball.vy = -90; CR.step(s, 1 / 30, {});
    ok(s.ball.vy > 0 && s.ball.y >= s.ball.r, 'the top turns the date');
  }

  /* ---------- the mat bounces by where it is hit ---------- */
  {
    const hit = off => {
      const s = CR.create(3, 1); s.bricks = []; s.left = 5; s.stuck = false;
      s.ball.x = s.pad.x + s.pad.w / 2 + off; s.ball.y = s.pad.y - s.ball.r - 0.2; s.ball.vx = 0; s.ball.vy = 80;
      CR.step(s, 1 / 60, {}); return { s: s, e: drain(s) };
    };
    const mid = hit(0), l = hit(-10), r = hit(10), edge = hit(14);
    ok(Math.abs(mid.s.ball.vx) < 1e-6 && mid.s.ball.vy < 0 && has(mid.e, 'paddle'), 'the middle sends the date straight up');
    ok(l.s.ball.vx < 0 && r.s.ball.vx > 0 && Math.abs(l.s.ball.vx + r.s.ball.vx) < 1e-6, 'the left half sends it left and the right half sends it right, the same either way');
    ok(Math.abs(edge.s.ball.vx) > Math.abs(r.s.ball.vx) && edge.s.ball.vy < -35, 'the edge leans further, but never flat');
    const spd = Math.sqrt(edge.s.ball.vx * edge.s.ball.vx + edge.s.ball.vy * edge.s.ball.vy);
    ok(Math.abs(spd - 80) < 1e-6, 'the speed after a bounce is the speed of the level');
    const miss = (() => { const s = CR.create(3, 1); s.bricks = []; s.left = 5; s.stuck = false; s.ball.x = s.pad.x + s.pad.w + 9; s.ball.y = s.pad.y - 1; s.ball.vx = 0; s.ball.vy = 80; CR.step(s, 1 / 60, {}); return s; })();
    ok(miss.ball.vy > 0, 'a date beside the mat is not bounced');
  }

  /* ---------- crates ---------- */
  {
    const s = CR.create(3, 1); const br = s.bricks.filter(b => b.r === 5)[3];
    s.stuck = false; s.ball.x = br.x + br.w / 2; s.ball.y = br.y + br.h + s.ball.r + 0.2; s.ball.vx = 0; s.ball.vy = -80;
    CR.step(s, 1 / 60, {}); const e = drain(s);
    ok(s.bricks.length === 47 && s.left === 47 && s.score === 3 && s.broke === 1, 'a hit takes the crate and gives its points');
    ok(s.ball.vy > 0 && has(e, 'brick'), 'from below the date turns back down');
  }
  {
    const s = CR.create(3, 1); const br = s.bricks.filter(b => b.r === 2 && b.c === 0)[0];
    s.stuck = false; s.ball.x = br.x - s.ball.r - 0.2; s.ball.y = br.y + br.h / 2; s.ball.vx = 100; s.ball.vy = -10;
    CR.step(s, 1 / 60, {});
    ok(s.bricks.length === 47 && s.ball.vx < 0, 'from the side the date turns back');
    const t = CR.create(3, 1); const bt = t.bricks.filter(b => b.r === 5 && b.c === 7)[0];
    t.stuck = false; t.ball.x = bt.x + bt.w + t.ball.r + 0.2; t.ball.y = bt.y + bt.h / 2; t.ball.vx = -100; t.ball.vy = -10;
    CR.step(t, 1 / 60, {});
    ok(t.bricks.length === 47 && t.ball.vx > 0, 'from the other side as well');
  }
  {
    const s = CR.create(3, 2); const br = s.bricks.filter(b => b.k === 2)[0], far = s.bricks[s.bricks.length - 1];
    s.bricks = [br, far]; s.left = 2;
    s.stuck = false; s.ball.x = br.x + br.w / 2; s.ball.y = br.y + br.h + s.ball.r + 0.2; s.ball.vx = 0; s.ball.vy = -80;
    CR.step(s, 1 / 60, {}); const e1 = drain(s);
    ok(s.bricks.length === 2 && br.k === 1 && s.score === 0 && has(e1, 'tough'), 'a hard crate survives the first hit and gives nothing');
    s.ball.y = br.y + br.h + s.ball.r + 0.2; s.ball.vy = -80; CR.step(s, 1 / 60, {});
    ok(s.bricks.length === 1 && s.score === br.v && br.v === 14, 'and goes with the second hit for double points');
  }
  {
    const s = CR.create(3, 1); s.bricks = s.bricks.slice(0, 1); s.left = 1; const br = s.bricks[0]; const sc = s.score;
    s.stuck = false; s.ball.x = br.x + br.w / 2; s.ball.y = br.y + br.h + s.ball.r + 0.2; s.ball.vx = 0; s.ball.vy = -80;
    CR.step(s, 1 / 60, {}); const e = drain(s);
    ok(s.level === 2 && s.score === sc + br.v + 100 && s.bricks.length === 38 && s.stuck && has(e, 'level'), 'the last crate opens the next level (+100, new crates, the date waits again)');
    ok(s.lives === 3 && s.broke === 0, 'the lives stay and the crate count starts over');
  }

  /* ---------- lives ---------- */
  {
    const s = CR.create(3, 1); s.bricks = s.bricks.slice(0, 3); s.left = 3; s.stuck = false;
    s.ball.x = 20; s.ball.y = 150; s.ball.vx = 0; s.ball.vy = 80; s.pad.x = 90;
    let e = [], frames = 0;
    while (s.lives === 3 && frames < 600) { CR.step(s, 1 / 60, {}); e = e.concat(drain(s)); frames++; }
    ok(s.lives === 2 && has(e, 'life') && s.stuck && s.over === '', 'a missed date costs a life and waits on the mat');
    s.stuck = false; s.ball.x = 20; s.ball.y = 150; s.ball.vx = 0; s.ball.vy = 80; frames = 0;
    while (s.lives === 2 && frames < 600) { CR.step(s, 1 / 60, {}); frames++; }
    s.stuck = false; s.ball.x = 20; s.ball.y = 150; s.ball.vx = 0; s.ball.vy = 80; frames = 0; e = [];
    while (s.lives === 1 && frames < 600) { CR.step(s, 1 / 60, {}); e = e.concat(drain(s)); frames++; }
    ok(s.lives === 0 && s.over === 'lost' && has(e, 'over'), 'the third miss ends the round');
    const sc = s.score; CR.step(s, 1 / 60, { dir: 1 });
    ok(s.score === sc && CR.launch(s) === false, 'after the end nothing moves');
  }

  /* ---------- a long pause does not let the date through a crate ---------- */
  {
    const s = CR.create(3, 1); const br = s.bricks.filter(b => b.r === 5)[3]; s.bricks = [br, s.bricks[0]]; s.left = 2;
    s.stuck = false; s.ball.x = br.x + br.w / 2; s.ball.y = br.y + br.h + 14; s.ball.vx = 0; s.ball.vy = -80;
    CR.step(s, 0.5, {});
    ok(s.score === 3 && s.bricks.length === 1, 'a long step (half a second, the date would travel 40 px) still hits the crate on the way');
  }
  {
    const s = CR.create(3, 1); CR.launch(s);
    let inside = true;
    for (let i = 0; i < 40; i++) {
      CR.step(s, 0.5, { aim: s.ball.x }); drain(s);
      if (!(s.ball.x >= 0 && s.ball.x <= s.w && s.ball.y >= 0 && s.ball.y <= s.h + 5)) inside = false;
      if (s.over) break;
    }
    ok(inside, 'long steps (half a second) keep the date inside the field');
  }

  /* ---------- a bot plays whole games ---------- */
  {
    let clears = 0, totalBroken = 0, sound = true, why = '', overs = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = CR.create(seed, 1), rnd = G.rng(seed * 31), mirror = CR.create(seed, 1), rnd2 = G.rng(seed * 31);
      let prevScore = 0;
      for (let i = 0; i < 30000 && !s.over; i++) {
        if (s.stuck) { CR.launch(s); CR.launch(mirror); }
        const off = (rnd() - 0.5) * 18, off2 = (rnd2() - 0.5) * 18;
        CR.step(s, 1 / 60, { aim: s.ball.x + off });
        CR.step(mirror, 1 / 60, { aim: mirror.ball.x + off2 });
        const e = drain(s); mirror.ev.length = 0;
        if (has(e, 'level')) clears++;
        const b = s.ball;
        if (!(b.x >= -0.001 && b.x <= s.w + 0.001 && b.y >= -0.001) || isNaN(b.x) || isNaN(b.y)) { sound = false; why = 'ball left the field seed ' + seed + ' frame ' + i; }
        if (s.bricks.length !== s.left) { sound = false; why = 'crate count'; }
        if (s.pad.x < 0 || s.pad.x + s.pad.w > s.w) { sound = false; why = 'mat'; }
        if (s.score < prevScore) { sound = false; why = 'score went down'; }
        if (s.lives < 0 || s.lives > 3) { sound = false; why = 'lives'; }
        prevScore = s.score;
        if (!sound) break;
      }
      if (s.over) overs++;
      totalBroken += (s.level - 1) * 48 + (48 - s.left);
      ok(sound, 'the bot game keeps its rules (seed ' + seed + '): ' + why);
      ok(JSON.stringify(s) === JSON.stringify(mirror) || !sound, 'the same seed and the same moves give the same game (seed ' + seed + ')');
    }
    ok(totalBroken >= 150, 'the bots broke at least 150 crates in total, so the checks are looking at real games (' + totalBroken + ')');
    ok(clears >= 1, 'at least one bot game cleared a whole level');
  }

  return { f: f, n: n };
}

function hasExactlyOnce(src, old) { return src.split(old).length === 2; }

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

// ---- 1. the real file
const real = battery(load(SRC));
real.f.forEach(m => console.log('FAIL: ' + m));
fail += real.f.length; pass += real.n - real.f.length;
ok(real.n >= 130, 'the battery has at least 130 checks (it has ' + real.n + ')');

// ---- the same file where Math.imul is missing gives the same numbers
{
  const G1 = load(SRC), G2 = load(SRC, true);
  const a = G1.rng(12345), b = G2.rng(12345); let same = true;
  for (let i = 0; i < 2000; i++) if (a() !== b()) same = false;
  ok(same, 'without Math.imul the seeded random gives the same numbers');
}

// ---- 2. deliberate breakages
const BREAKS = [
  ['the right wall one cell late', 'nx >= s.cols', 'nx > s.cols'],
  ['the bottom wall one cell late', 'ny >= s.rows', 'ny > s.rows'],
  ['the left wall one cell late', 'nx < 0 ||', 'nx < -1 ||'],
  ['the top wall one cell late', 'ny < 0 ||', 'ny < -1 ||'],
  ['the tail cell free while growing', 'var lim = keep ? s.snake.length : s.snake.length - 1;', 'var lim = s.snake.length - 1;'],
  ['the tail cell never free', 'var lim = keep ? s.snake.length : s.snake.length - 1;', 'var lim = s.snake.length;'],
  ['growth forgotten while it is pending', 'var keep = food || bonus || s.grow > 0;', 'var keep = food || bonus;'],
  ['a golden date worth 1', 's.score += 5;', 's.score += 1;'],
  ['a golden date adds one camel', 'bonus ? 2 : 0', 'bonus ? 1 : 0'],
  ['a date worth 2', 's.score += 1; s.dates += 1;', 's.score += 2; s.dates += 1;'],
  ['a reverse is allowed', 'if (dx === -last.x && dy === -last.y) return false;', ''],
  ['the same way is taken', 'if (dx === last.x && dy === last.y) return false;', ''],
  ['five turns can wait', 's.queue.length >= 2', 's.queue.length >= 5'],
  ['a golden date after every fifth date', 'BONUS_EVERY: 4', 'BONUS_EVERY: 5'],
  ['a golden date that never goes', 'BONUS_TTL: 48', 'BONUS_TTL: 480'],
  ['the speed never rises', '150 - 7 * (SN.level(s) - 1)', '150 - 0 * (SN.level(s) - 1)'],
  ['a level every five dates', 'Math.floor(s.dates / 4)', 'Math.floor(s.dates / 5)'],
  ['no win on a full field', 'if (!s.food) return SN.end(s, \'win\');', ''],
  ['the date always lands in the first free cell', 'free[Math.floor(s.rnd() * free.length)]', 'free[0]'],
  ['the random is not mixed', 't = (t + imul(t ^ (t >>> 7), 61 | t)) ^ t;', 't = t ^ (t >>> 7);'],
  ['a vertical hit does not turn the date the right way', 'b.vy = left ? -Math.abs(b.vy) : Math.abs(b.vy);', 'b.vy = left ? Math.abs(b.vy) : -Math.abs(b.vy);'],
  ['a side hit does not turn the date the right way', 'b.vx = left ? -Math.abs(b.vx) : Math.abs(b.vx);', 'b.vx = left ? Math.abs(b.vx) : -Math.abs(b.vx);'],
  ['no life is lost', 's.lives--; s.ev.push(\'life\');', 's.ev.push(\'life\');'],
  ['the mat bounces straight whatever the hit', 't = Math.max(-1, Math.min(1, t)) * 1.05;', 't = 0;'],
  ['the last crate opens nothing', 'if (s.left <= 0) nextLevel(s);', ''],
  ['hard crates go with one hit', 'br.k--;', 'br.k -= 2;'],
  ['no speed cap', 'Math.min(150,', 'Math.min(1500,'],
  ['no level bonus', 's.score += 100;', 's.score += 0;'],
  ['a date that never falls out', 'if (b.y - r > s.h) {', 'if (b.y - r > s.h + 100000) {'],
  ['the mat leaves the field', 'return Math.max(0, Math.min(s.w - s.pad.w, x));', 'return x;'],
  ['crates not in the middle', 'X0: 9', 'X0: 5'],
  ['other crate values', 'VAL: [7, 7, 5, 5, 3, 3]', 'VAL: [7, 7, 5, 5, 3, 4]'],
  ['the date never leaves the mat', 's.stuck = false; s.ev.push(\'launch\');', 's.ev.push(\'launch\');'],
  ['the left wall is too far out', 'if (b.x - r < 0) { b.x = r;', 'if (b.x - r < -50) { b.x = r;'],
  ['the top is too far out', 'if (b.y - r < 0) { b.y = r;', 'if (b.y - r < -50) { b.y = r;'],
  ['steps too long after a pause', 'Math.ceil(dt * 120)', 'Math.ceil(dt * 1)']
];
let caught = 0;
BREAKS.forEach(b => {
  const [name, old, rep] = b;
  if (!hasExactlyOnce(SRC, old)) { ok(false, 'the breakage "' + name + '" does not match the file exactly once, so it tests nothing'); return; }
  let found = 0;
  try {
    const r = battery(load(SRC.split(old).join(rep)));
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
  const G = load(SRC);
  ok(G && typeof G.rng === 'function' && G.snake && G.crates, 'the file gives GAMEC with rng, snake and crates');
}

console.log(fail ? ('FAILED: ' + fail + ' of ' + (pass + fail)) : ('all ' + pass + ' checks passed'));
process.exit(fail ? 1 : 0);
