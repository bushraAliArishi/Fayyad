/* games-core.js (1.22.0): the rules of the two small games behind Settings → ألعاب.
   Plain logic only: no page, no storage, no clock, and no random number except a seeded one, so the same seed and the same moves always give the same game
   (tests/games.test.js plays both of them in Node). games.js draws them and reads the touch, the keys and the buttons.
   «القافلة»: a camel leads a line of camels over a 16 x 22 field. Each date makes the line longer; the wall or the line itself ends the round.
   «صناديق التمر»: a mat bounces a date up at 8 x 6 crates. Three lives; when the crates are gone the next pattern comes with a faster date.
   Both are our own rules, names and pictures. Nothing here reads or writes D. */
(function (W) {
  'use strict';
  var G = W.GAMEC = {};

  /* ---------- seeded random: the same seed gives the same numbers ---------- */
  function imul(a, b) {
    if (Math.imul) return Math.imul(a, b);
    var ah = (a >>> 16) & 0xffff, al = a & 0xffff, bh = (b >>> 16) & 0xffff, bl = b & 0xffff;
    return ((al * bl) + (((ah * bl + al * bh) << 16) >>> 0)) | 0;
  }
  G.rng = function (seed) {
    var a = (seed >>> 0) || 0x9E3779B9;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = imul(a ^ (a >>> 15), 1 | a);
      t = (t + imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ================= «القافلة» ================= */
  var SN = G.snake = { COLS: 16, ROWS: 22, BONUS_EVERY: 4, BONUS_TTL: 48, START: 3 };

  SN.create = function (seed, cols, rows) {
    var c = cols > 5 ? cols | 0 : SN.COLS, r = rows > 5 ? rows | 0 : SN.ROWS;
    var s = {
      cols: c, rows: r, seed: seed >>> 0, rnd: G.rng(seed),
      snake: [], dir: { x: 1, y: 0 }, queue: [], grow: 0,
      food: null, bonus: null, score: 0, dates: 0, lv: 1, ticks: 0, over: '', ev: []
    };
    var y = Math.floor(r / 2), x = Math.max(SN.START - 1, Math.floor(c / 3)), i;
    for (i = 0; i < SN.START; i++) s.snake.push({ x: x - i, y: y });
    s.food = SN.spawn(s);
    return s;
  };

  SN.occupied = function (s, x, y) {
    var i, a = s.snake;
    for (i = 0; i < a.length; i++) if (a[i].x === x && a[i].y === y) return true;
    if (s.food && s.food.x === x && s.food.y === y) return true;
    if (s.bonus && s.bonus.x === x && s.bonus.y === y) return true;
    return false;
  };

  /* a random free cell, or null when the field is full */
  SN.spawn = function (s) {
    var free = [], x, y;
    for (y = 0; y < s.rows; y++) for (x = 0; x < s.cols; x++) if (!SN.occupied(s, x, y)) free.push({ x: x, y: y });
    if (!free.length) return null;
    return free[Math.floor(s.rnd() * free.length)];
  };

  SN.level = function (s) { return Math.min(12, 1 + Math.floor(s.dates / 4)); };
  /* milliseconds between two moves: 150 at the start, 7 less per level, never under 70 */
  SN.interval = function (s) { return Math.max(70, 150 - 7 * (SN.level(s) - 1)); };

  /* a turn is kept (at most two waiting) unless it repeats or reverses the one before it */
  SN.turn = function (s, dx, dy) {
    if (s.over) return false;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return false;
    var last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
    if (dx === last.x && dy === last.y) return false;
    if (dx === -last.x && dy === -last.y) return false;
    if (s.queue.length >= 2) return false;
    s.queue.push({ x: dx, y: dy });
    return true;
  };

  SN.end = function (s, why) { s.over = why; s.ev.push('over'); return s; };

  SN.step = function (s) {
    if (s.over) return s;
    s.ticks++;
    if (s.queue.length) s.dir = s.queue.shift();
    var h = s.snake[0], nx = h.x + s.dir.x, ny = h.y + s.dir.y, i;
    if (nx < 0 || ny < 0 || nx >= s.cols || ny >= s.rows) return SN.end(s, 'wall');
    var food = !!(s.food && s.food.x === nx && s.food.y === ny);
    var bonus = !!(s.bonus && s.bonus.x === nx && s.bonus.y === ny);
    /* the tail cell is free to enter when the tail moves on this turn, but not when the line is growing */
    var keep = food || bonus || s.grow > 0;
    var lim = keep ? s.snake.length : s.snake.length - 1;
    for (i = 0; i < lim; i++) if (s.snake[i].x === nx && s.snake[i].y === ny) return SN.end(s, 'self');
    s.snake.unshift({ x: nx, y: ny });
    var pend = s.grow + (food ? 1 : 0) + (bonus ? 2 : 0);
    if (pend > 0) s.grow = pend - 1; else { s.snake.pop(); s.grow = 0; }
    if (food) {
      s.score += 1; s.dates += 1; s.ev.push('eat');
      s.food = SN.spawn(s);
      if (!s.food) return SN.end(s, 'win');
      if (s.dates % SN.BONUS_EVERY === 0 && !s.bonus) {
        var b = SN.spawn(s);
        if (b) { b.ttl = SN.BONUS_TTL; s.bonus = b; s.ev.push('bonusnew'); }
      }
      var lv = SN.level(s);
      if (lv !== s.lv) { s.lv = lv; s.ev.push('level'); }
    }
    if (bonus) { s.score += 5; s.bonus = null; s.ev.push('bonus'); }
    if (s.bonus) { s.bonus.ttl--; if (s.bonus.ttl <= 0) { s.bonus = null; s.ev.push('bonusgone'); } }
    return s;
  };

  /* ================= «صناديق التمر» ================= */
  var CR = G.crates = {
    W: 128, H: 176, COLS: 8, ROWS: 6, BW: 12, BH: 6, X0: 9, Y0: 18, PX: 14, PY: 8,
    PADW: 26, PADH: 4, PADY: 160, R: 2, LIVES: 3, PADSPEED: 170, VAL: [7, 7, 5, 5, 3, 3]
  };

  /* 0 = no crate, 1 = one hit, 2 = a hard crate (two hits). Levels 2 and up have hard crates on top; every third level has lanes, every other a chessboard. */
  CR.layout = function (level) {
    var rows = [], r, c, k;
    for (r = 0; r < CR.ROWS; r++) {
      rows.push([]);
      for (c = 0; c < CR.COLS; c++) {
        k = 1;
        if (level % 3 === 0 && (r + c) % 2 === 1) k = 0;
        if (level % 3 === 2 && c % 4 === 3 && r > 0) k = 0;
        if (k && r < Math.min(3, level - 1)) k = 2;
        rows[r].push(k);
      }
    }
    return rows;
  };

  CR.fill = function (s) {
    var lay = CR.layout(s.level), r, c, k;
    s.bricks = [];
    for (r = 0; r < CR.ROWS; r++) for (c = 0; c < CR.COLS; c++) {
      k = lay[r][c];
      if (k) s.bricks.push({ x: CR.X0 + c * CR.PX, y: CR.Y0 + r * CR.PY, w: CR.BW, h: CR.BH, k: k, k0: k, r: r, c: c, v: CR.VAL[r] * k });
    }
    s.left = s.bricks.length; s.broke = 0;
  };

  CR.reset = function (s) {
    s.stuck = true;
    s.ball.vx = 0; s.ball.vy = 0;
    s.ball.x = s.pad.x + s.pad.w / 2;
    s.ball.y = s.pad.y - s.ball.r - 0.5;
  };

  CR.create = function (seed, level) {
    var s = {
      w: CR.W, h: CR.H, seed: seed >>> 0, rnd: G.rng(seed), level: level > 0 ? level | 0 : 1, lives: CR.LIVES, score: 0,
      pad: { x: (CR.W - CR.PADW) / 2, y: CR.PADY, w: CR.PADW, h: CR.PADH },
      ball: { x: 0, y: 0, vx: 0, vy: 0, r: CR.R }, stuck: true, bricks: [], left: 0, broke: 0, over: '', ev: [], time: 0
    };
    CR.fill(s); CR.reset(s);
    return s;
  };

  CR.speed = function (s) { return Math.min(150, 80 + 9 * (s.level - 1) + Math.min(24, Math.floor(s.broke / 6) * 3)); };

  CR.launch = function (s) {
    if (s.over || !s.stuck) return false;
    var a = (s.rnd() * 2 - 1) * 0.3, sp = CR.speed(s);
    s.ball.vx = sp * Math.sin(a); s.ball.vy = -sp * Math.cos(a);
    s.stuck = false; s.ev.push('launch');
    return true;
  };

  function clampPad(s, x) { return Math.max(0, Math.min(s.w - s.pad.w, x)); }
  /* put the middle of the mat under a point (a finger or a mouse) */
  CR.aim = function (s, cx) { s.pad.x = clampPad(s, cx - s.pad.w / 2); };

  function loseLife(s) {
    s.lives--; s.ev.push('life');
    if (s.lives <= 0) { s.lives = 0; s.over = 'lost'; s.ev.push('over'); }
    else CR.reset(s);
  }

  function nextLevel(s) {
    s.level++; s.score += 100; s.ev.push('level');
    CR.fill(s); CR.reset(s);
  }

  function hitBrick(s) {
    var b = s.ball, r = b.r, i, br, ox, oy, left;
    for (i = 0; i < s.bricks.length; i++) {
      br = s.bricks[i];
      if (b.x + r <= br.x || b.x - r >= br.x + br.w || b.y + r <= br.y || b.y - r >= br.y + br.h) continue;
      ox = Math.min(b.x + r, br.x + br.w) - Math.max(b.x - r, br.x);
      oy = Math.min(b.y + r, br.y + br.h) - Math.max(b.y - r, br.y);
      if (ox < oy) {
        left = b.x < br.x + br.w / 2;
        b.vx = left ? -Math.abs(b.vx) : Math.abs(b.vx);
        b.x += left ? -ox : ox;
      } else {
        left = b.y < br.y + br.h / 2;
        b.vy = left ? -Math.abs(b.vy) : Math.abs(b.vy);
        b.y += left ? -oy : oy;
      }
      br.k--;
      if (br.k <= 0) {
        s.bricks.splice(i, 1);
        s.score += br.v; s.left--; s.broke++; s.ev.push('brick');
        /* the date gets a little faster as the crates go */
        var sp = CR.speed(s), cur = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        if (cur > 0 && sp > cur) { b.vx *= sp / cur; b.vy *= sp / cur; }
        if (s.left <= 0) nextLevel(s);
      } else s.ev.push('tough');
      return true;
    }
    return false;
  }

  function advance(s, h) {
    var b = s.ball, p = s.pad, r = b.r, t;
    b.x += b.vx * h; b.y += b.vy * h;
    if (b.x - r < 0) { b.x = r; b.vx = Math.abs(b.vx); s.ev.push('wall'); }
    else if (b.x + r > s.w) { b.x = s.w - r; b.vx = -Math.abs(b.vx); s.ev.push('wall'); }
    if (b.y - r < 0) { b.y = r; b.vy = Math.abs(b.vy); s.ev.push('wall'); }
    if (b.y - r > s.h) { loseLife(s); return; }
    if (b.vy > 0 && b.y + r >= p.y && b.y - r <= p.y + p.h && b.x + r >= p.x && b.x - r <= p.x + p.w) {
      b.y = p.y - r;
      t = (b.x - (p.x + p.w / 2)) / (p.w / 2 + r);
      t = Math.max(-1, Math.min(1, t)) * 1.05;
      var sp = CR.speed(s);
      b.vx = sp * Math.sin(t); b.vy = -sp * Math.cos(t);
      s.ev.push('paddle');
    }
    hitBrick(s);
  }

  /* dt in seconds; inp = { dir: -1 | 0 | 1 (keys, buttons), aim: x or null (a finger) } */
  CR.step = function (s, dt, inp) {
    if (s.over) return s;
    var i, n, h;
    inp = inp || {};
    if (typeof inp.aim === 'number') CR.aim(s, inp.aim);
    else if (inp.dir) s.pad.x = clampPad(s, s.pad.x + inp.dir * CR.PADSPEED * dt);
    s.time += dt;
    if (s.stuck) { s.ball.x = s.pad.x + s.pad.w / 2; s.ball.y = s.pad.y - s.ball.r - 0.5; return s; }
    n = Math.max(1, Math.ceil(dt * 120)); h = dt / n;
    for (i = 0; i < n; i++) {
      advance(s, h);
      if (s.stuck || s.over) break;
    }
    return s;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : this);
