/* games-rocks.js (1.23.0): «الصخور», the rock-breaking game, on the shared screen of games-host.js (plain look). The rules are in games-rocks-core.js (GAMEC.rocks).
   A field of 128 x 176 chunky pixels with no walls (what leaves one side comes back on the other): a small ship floats among drifting rocks and fires by itself at the nearest one in reach.
   The finger only steers: it lands anywhere on the field and how far it is dragged from there says which way and how fast the ship goes (the arrow keys and W A S D do the same).
   A rock that is hit breaks in two smaller ones, a small one is gone; one that touches the ship costs a life and the ship is protected for a moment. Three levels; the highest score is kept,
   per level. The sparks and the blinking of a protected ship are left out while the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.rocks0..2 (highest score) and rocksl (the last choice) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.host.cv || !G.kit || !C || !C.rocks || !DC) return;
  var RK = C.rocks, K = G.kit, CV = G.host.cv;

  var CW = RK.W, CH = RK.H;      /* 128 x 176 */
  var LV = ['سهل', 'متوسط', 'صعب'];
  var COL = {
    field: '#181C24', star: '#262C38', star2: '#3A4254', rock: '#7A8499', rockHi: '#A9B3C6', rockLo: '#4A5366', crater: '#3A4254',
    you: '#4DD0E1', youHi: '#B2EBF2', youLo: '#2A8F9C', amber: '#FFB74D', red: '#FF8A80', white: '#E8EAF0'
  };
  var TONES = {
    kill: [[330, 0.03]], split: [[220, 0.04]], wave: [[392, 0.06], [523, 0.1]], clear: [[523, 0.07], [659, 0.07], [784, 0.12]],
    hit: [[196, 0.08], [131, 0.14]], over: [[330, 0.14], [262, 0.14], [196, 0.16], [147, 0.3]], rec: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]]
  };

  function bestKey(l) { return 'rocks' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }

  function preview() {
    var s = '<rect width="64" height="48" fill="' + COL.field + '"/>' +
      '<rect x="6" y="6" width="1" height="1" fill="' + COL.star2 + '"/><rect x="54" y="30" width="1" height="1" fill="' + COL.star2 + '"/><rect x="40" y="42" width="1" height="1" fill="' + COL.star2 + '"/>' +
      '<circle cx="16" cy="15" r="9" fill="' + COL.rock + '"/><circle cx="13" cy="12" r="4" fill="' + COL.rockHi + '"/><rect x="19" y="17" width="2" height="2" fill="' + COL.crater + '"/>' +
      '<circle cx="50" cy="12" r="5" fill="' + COL.rock + '"/><circle cx="48" cy="10" r="2" fill="' + COL.rockHi + '"/>' +
      '<circle cx="52" cy="36" r="3.5" fill="' + COL.rock + '"/>' +
      '<polygon points="30,28 36,42 24,42" fill="' + COL.you + '"/><rect x="29" y="32" width="2" height="3" fill="' + COL.youHi + '"/>' +
      '<rect x="29" y="21" width="2" height="2" fill="' + COL.amber + '"/><rect x="29" y="14" width="2" height="2" fill="' + COL.amber + '"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function hud() { return [{ k: 's', label: 'النقاط' }, { k: 'w', label: 'الموجة' }, { k: 'l', label: 'الأرواح' }]; }

  /* the still part of the picture: the dark field and a few faint stars (drawn once for each size) */
  function ground(g, ps, w, hh) {
    var i, x, y;
    g.fillStyle = COL.field; g.fillRect(0, 0, w * ps, hh * ps);
    for (i = 0; i < 46; i++) {
      x = (i * 53 + 17) % w; y = (i * 97 + 29) % hh;
      g.fillStyle = i % 5 === 0 ? COL.star2 : COL.star; g.fillRect(x * ps, y * ps, ps, ps);
    }
  }

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), level = sel.level === 0 || sel.level === 2 ? sel.level : 1, s = RK.create(seed, level), c = CV.make(h, cv, CW, CH, ground), jy = CV.joy(h, { reach: 44 });
    var best0 = h.best(bestKey(level)), t = 0, endIn = 0, face = -Math.PI / 2;

    function showHud() { h.setHud('s', s.score, true); h.setHud('w', Math.max(1, s.wave)); h.setHud('l', s.lives); }

    /* something drawn at a place and again on the other side of the field when it reaches the edge */
    function twice(x, y, r, fn) {
      var xs = [x], ys = [y], i, j;
      if (x < r + 1) xs.push(x + CW); else if (x > CW - r - 1) xs.push(x - CW);
      if (y < r + 1) ys.push(y + CH); else if (y > CH - r - 1) ys.push(y - CH);
      for (i = 0; i < xs.length; i++) for (j = 0; j < ys.length; j++) fn(xs[i], ys[j]);
    }
    function drawRock(rk) {
      var r = rk.r;
      twice(rk.x, rk.y, r, function (x, y) {
        c.disc(x, y, r, COL.rockLo);
        c.disc(x - r * 0.1, y - r * 0.1, r * 0.88, COL.rock);
        c.disc(x - r * 0.3, y - r * 0.32, r * 0.42, COL.rockHi);
        c.rect(x + Math.cos(rk.ph) * r * 0.5 - 1, y + Math.sin(rk.ph) * r * 0.5 - 1, rk.size > 1 ? 2 : 1, rk.size > 1 ? 2 : 1, COL.crater);
        if (rk.size === 3) c.rect(x + Math.cos(rk.ph + 2.3) * r * 0.45 - 1, y + Math.sin(rk.ph + 2.3) * r * 0.45 - 1, 3, 2, COL.crater);
      });
    }
    function drawShip() {
      var sh = s.ship, f = face, cs = Math.cos(f), sn = Math.sin(f), v = Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy);
      if (sh.inv > 0 && !h.rm() && Math.floor(t * 6) % 2) return;
      twice(sh.x, sh.y, 8, function (x, y) {
        if (sh.inv > 0) c.disc(x, y, 7, COL.white, 0.14);
        if (v > 8) c.rect(x - cs * 5 - 1, y - sn * 5 - 1, 2, 2, COL.amber);
        c.rect(x - sn * 3 - cs - 1, y + cs * 3 - sn - 1, 2, 2, COL.youLo);
        c.rect(x + sn * 3 - cs - 1, y - cs * 3 - sn - 1, 2, 2, COL.youLo);
        c.disc(x, y, 3.5, COL.you);
        c.rect(x + cs * 3.5 - 1, y + sn * 3.5 - 1, 2, 2, COL.youHi);
      });
    }

    function paint() {
      var g = c.g, i, st, v, gx, gy;
      if (!g) return;
      c.clear();
      for (i = 0; i < s.rocks.length; i++) drawRock(s.rocks[i]);
      for (i = 0; i < s.shots.length; i++) twice(s.shots[i].x, s.shots[i].y, 2, function (x, y) { c.rect(x - 1, y - 1, 2, 2, COL.amber); });
      if (!s.over) drawShip();
      c.paintFx();
      st = jy.stick();
      if (st && !s.over) {
        v = jy.vec(); gx = c.x({ clientX: st.x0 }); gy = c.y({ clientY: st.y0 });
        c.disc(gx, gy, 11, COL.white, 0.1);
        c.disc(gx + v.dx * 11, gy + v.dy * 11, 4, COL.white, 0.3);
      }
    }

    function events() {
      var ev = s.ev.splice(0, s.ev.length), bits = s.bits.splice(0, s.bits.length), i, tone = '', rank = ['kill', 'split', 'wave', 'clear', 'hit', 'over'], r, sh = s.ship;
      for (i = 0; i < bits.length; i++) c.burst(bits[i].x, bits[i].y, bits[i].size === 3 ? 10 : bits[i].size === 2 ? 7 : 5, COL.rockHi, 55, 0.5);
      for (i = 0; i < ev.length; i++) {
        r = rank.indexOf(ev[i]);
        if (r >= 0 && (tone === '' || r > rank.indexOf(tone))) tone = ev[i];
        if (ev[i] === 'hit') { c.burst(sh.x, sh.y, 16, COL.red, 70, 0.6); h.say('الأرواح ' + s.lives); }
        if (ev[i] === 'wave') h.say('الموجة ' + s.wave);
      }
      if (tone) h.tone(TONES[tone]);
      if (s.over && !endIn) { c.burst(sh.x, sh.y, 24, COL.you, 80, 0.8); endIn = h.rm() ? 0.3 : 0.9; }
    }

    function done() {
      var rec = s.score > 0 && h.setBest(bestKey(level), s.score);
      paint(); showHud();
      h.tone(rec ? TONES.rec : TONES.over);
      h.finish({ title: 'انتهت اللعبة', rows: [['النقاط', s.score], ['الموجة', Math.max(1, s.wave)], ['الأفضل', Math.max(best0, s.score)]], note: rec ? 'رقم قياسي جديد' : '', say: 'انتهت اللعبة. النقاط ' + s.score });
    }

    function update(dt) {
      var sh = s.ship;
      t += dt;
      if (endIn > 0) { endIn -= dt; c.fx(dt); if (endIn <= 0) done(); return; }
      RK.step(s, dt, jy.vec());
      if (sh.vx * sh.vx + sh.vy * sh.vy > 64) face = Math.atan2(sh.vy, sh.vx);
      events();
      c.fx(dt); showHud();
    }
    function fit() { c.fit(); }

    showHud();
    return {
      update: update, paint: paint, fit: fit, pointer: jy.pointer, key: jy.key, act: jy.act,
      stop: function () { jy.stop(); }, state: function () { return s; }, view: function () { return { face: face, stick: jy.stick(), vec: jy.vec() }; }
    };
  }

  G.host.add({
    id: 'rocks', name: 'الصخور',
    blurb: 'سفينة صغيرة تطفو بين صخور منجرفة في ميدان بلا جدران. السفينة تطلق النار وحدها على أقرب صخرة، والصخرة المصابة تنكسر إلى قطعتين أصغر حتى تزول، وكل موجة منتهية تمنح نقاطاً إضافية وتجلب صخوراً أكثر وأسرع.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أعلى نقاط ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'الصخور ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'الصخور جاهزة',
      how: 'السحب بإصبع من أي مكان على الشاشة يوجّه السفينة، وكلما ابتعد الإصبع عن موضع اللمس زادت السرعة، وكذلك مفاتيح الأسهم. السفينة تطلق النار وحدها، واصطدام صخرة بها يكلّف روحاً من ثلاث، وبعده فترة حماية قصيرة.',
      picks: [{ k: 'level', pref: 'rocksl', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }] }]
    },
    hud: hud, field: field, make: make
  });
})(typeof window !== 'undefined' ? window : this);
