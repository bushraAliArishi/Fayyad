/* games-cross.js (1.23.0): «العبور», the crossing game, on the shared screen of games-host.js (plain look). The rules are in games-cross-core.js (GAMEC.cross).
   A field of 9 x 12 cells of 14 chunky pixels on a canvas: a small traveller starts at the bottom, crosses a road with cars and trucks, rests on the strip of grass in the middle, and then
   crosses a river by hopping from plank to plank. A touch on the field is a hop forward, a swipe is a hop the way the finger goes, and the four keys under the field and the arrow keys
   (or W A S D) do the same. The time bar at the bottom is the time left for this crossing. Three levels; the highest score is kept, per level. The sparks, the ripples on the water and
   the lift of a hop are left out while the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.cross0..2 (highest score) and crossl (the last choice) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.host.cv || !G.kit || !C || !C.cross || !DC) return;
  var CR = C.cross, K = G.kit, CV = G.host.cv;

  var CELL = 14, CW = CR.COLS * CELL, GH = CR.ROWS * CELL, CH = GH + 8, BARY = GH + 2, BARH = 4;   /* 126 x 176 */
  var LV = ['سهل', 'متوسط', 'صعب'];
  var COL = {
    field: '#181C24', grass: '#1E3A2C', tuft: '#2D5A40', goalA: '#2F6B4F', goalB: '#7BE0A1', road: '#222836', line: '#3A4254', water: '#16304A', bank: '#0F2236', ripple: '#2E5A8A',
    wood: '#B07B3E', woodHi: '#D29A58', woodLo: '#7E5628', you: '#4DD0E1', youLo: '#2A8F9C', youHi: '#B2EBF2', dark: '#0E1218', glass: '#CFE8FF', lamp: '#FFF3B0',
    amber: '#FFB74D', green: '#7BE0A1', red: '#FF8A80', blue: '#7FB2FF', grey: '#7A8499', track: '#262C38', white: '#E8EAF0'
  };
  var CARS = ['#FF8A80', '#FFB74D', '#7FB2FF', '#B39DDB', '#E8EAF0', '#7BE0A1'];
  var TONES = {
    hop: [[330, 0.025]], ahead: [[440, 0.03]], crash: [[196, 0.08], [131, 0.14]], water: [[262, 0.05], [196, 0.1]], edge: [[262, 0.05], [196, 0.1]], time: [[220, 0.1], [165, 0.14]],
    cross: [[523, 0.07], [659, 0.07], [784, 0.07], [1047, 0.14]], over: [[330, 0.14], [262, 0.14], [196, 0.16], [147, 0.3]], rec: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]]
  };

  function bestKey(l) { return 'cross' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }
  function isWater(r) { return r >= CR.WATER[0] && r <= CR.WATER[1]; }
  function isRoad(r) { return r >= CR.ROAD[0] && r <= CR.ROAD[1]; }

  function preview() {
    var s = '<rect width="64" height="48" fill="' + COL.grass + '"/>' +
      '<rect y="8" width="64" height="14" fill="' + COL.water + '"/><rect x="6" y="11" width="22" height="7" fill="' + COL.wood + '"/><rect x="38" y="11" width="18" height="7" fill="' + COL.wood + '"/>' +
      '<rect y="22" width="64" height="16" fill="' + COL.road + '"/><rect x="4" y="25" width="16" height="8" fill="' + COL.red + '"/><rect x="38" y="27" width="22" height="8" fill="' + COL.amber + '"/>' +
      '<rect x="6" y="3" width="4" height="3" fill="' + COL.goalB + '"/><rect x="14" y="3" width="4" height="3" fill="' + COL.goalB + '"/><rect x="22" y="3" width="4" height="3" fill="' + COL.goalB + '"/>' +
      '<rect x="28" y="39" width="8" height="8" fill="' + COL.you + '"/><rect x="30" y="40" width="1" height="2" fill="' + COL.dark + '"/><rect x="33" y="40" width="1" height="2" fill="' + COL.dark + '"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function controls() {
    return '<div class="gmv-qp">' +
      '<button type="button" class="gmv-k gmv-kl" data-gmv-a="hop" data-gmv-d="l" aria-label="يسار">' + K.svg(K.PATH.l, 30) + '</button>' +
      '<button type="button" class="gmv-k gmv-ku" data-gmv-a="hop" data-gmv-d="u" aria-label="أعلى">' + K.svg(K.PATH.u, 30) + '</button>' +
      '<button type="button" class="gmv-k gmv-kd" data-gmv-a="hop" data-gmv-d="d" aria-label="أسفل">' + K.svg(K.PATH.d, 30) + '</button>' +
      '<button type="button" class="gmv-k gmv-kr" data-gmv-a="hop" data-gmv-d="r" aria-label="يمين">' + K.svg(K.PATH.r, 30) + '</button></div>';
  }
  function hud() { return [{ k: 's', label: 'النقاط' }, { k: 'c', label: 'العبور' }, { k: 'l', label: 'الأرواح' }]; }

  /* the still part of the picture: grass, the finish line, the road with its lines, the river (drawn once for each size) */
  function ground(g, ps, w, hh) {
    var r, y, i, x;
    function R(a, b, c, d, col) { g.fillStyle = col; g.fillRect(a * ps, b * ps, c * ps, d * ps); }
    R(0, 0, w, hh, COL.field);
    for (r = 0; r < CR.ROWS; r++) {
      y = r * CELL;
      if (r === CR.GOAL) {
        for (i = 0; i < CR.COLS * 2; i++) { R(i * 7, y, 7, 7, i % 2 ? COL.goalA : COL.goalB); R(i * 7, y + 7, 7, 7, i % 2 ? COL.goalB : COL.goalA); }
      } else if (isWater(r)) {
        R(0, y, w, CELL, COL.water);
        if (r === CR.WATER[1]) R(0, y + CELL - 1, w, 1, COL.bank);
      } else if (isRoad(r)) {
        R(0, y, w, CELL, COL.road);
        if (r === CR.ROAD[0]) R(0, y, w, 1, COL.line);
        else for (x = 0; x < w; x += 14) R(x + 2, y, 7, 1, COL.line);
        if (r === CR.ROAD[1]) R(0, y + CELL - 1, w, 1, COL.line);
      } else {
        R(0, y, w, CELL, COL.grass);
        for (i = 0; i < 12; i++) R((i * 37 + r * 13) % (w - 2), y + (i * 11 + r * 5) % (CELL - 2), 1, 2, COL.tuft);
      }
    }
  }

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), level = sel.level === 0 || sel.level === 2 ? sel.level : 1, s = CR.create(seed, level), c = CV.make(h, cv, CW, CH, ground), pad;
    var best0 = h.best(bestKey(level)), t = 0, endIn = 0, face = 'u', hopT = 0, vis = { x: s.p.x * CELL, y: s.p.r * CELL }, pop = null;

    function showHud() { h.setHud('s', s.score, true); h.setHud('c', s.crossings); h.setHud('l', s.lives); }

    function drawCar(x, y, len, dir, col) {
      var px = Math.round(x * CELL) + 1, w = len * CELL - 2, front = dir > 0, cab, i;
      if (px > CW || px + w < 0) return;
      c.rect(px, y + 3, w, 8, col);
      c.rect(px, y + 9, w, 2, '#000000', 0.25);
      if (len > 2) {
        cab = 12;
        if (front) { c.rect(px + w - cab, y + 3, cab, 8, col); c.rect(px + w - cab, y + 9, cab, 2, '#000000', 0.25); c.rect(px, y + 3, w - cab - 1, 8, COL.white, 0.22); c.rect(px + w - 7, y + 4, 5, 4, COL.glass); }
        else { c.rect(px, y + 3, cab, 8, col); c.rect(px, y + 9, cab, 2, '#000000', 0.25); c.rect(px + cab + 1, y + 3, w - cab - 1, 8, COL.white, 0.22); c.rect(px + 2, y + 4, 5, 4, COL.glass); }
      } else if (front) c.rect(px + w - 9, y + 4, 5, 4, COL.glass);
      else c.rect(px + 4, y + 4, 5, 4, COL.glass);
      c.rect(front ? px + w : px - 1, y + 5, 1, 2, COL.lamp);
      for (i = 0; i < 2; i++) c.rect(i ? px + w - 6 : px + 2, y + 10, 4, 3, COL.dark);
    }
    function drawPlank(x, y, len) {
      var px = Math.round(x * CELL) + 1, w = len * CELL - 2, i;
      if (px > CW || px + w < 0) return;
      c.rect(px, y + 2, w, 10, COL.woodLo);
      c.rect(px, y + 2, w, 8, COL.wood);
      c.rect(px, y + 2, w, 2, COL.woodHi);
      for (i = 1; i < len; i++) c.rect(px + i * CELL - 1, y + 2, 1, 10, COL.woodLo);
      c.rect(px, y + 12, w, 1, '#000000', 0.25);
    }
    function drawHero(px, py, lift) {
      var x = Math.round(px) + 2, y = Math.round(py) + 2 - lift;
      c.rect(x + 1, Math.round(py) + 12, 8, 1, '#000000', lift ? 0.18 : 0.3);
      c.rect(x, y + 1, 2, 2, COL.youLo); c.rect(x + 8, y + 1, 2, 2, COL.youLo); c.rect(x, y + 7, 2, 2, COL.youLo); c.rect(x + 8, y + 7, 2, 2, COL.youLo);
      c.rect(x + 2, y, 6, 10, COL.you); c.rect(x + 1, y + 1, 8, 8, COL.you);
      c.rect(x + 4, y + 2, 2, 6, COL.youHi);
      if (face === 'u') { c.rect(x + 2, y + 1, 2, 2, COL.dark); c.rect(x + 6, y + 1, 2, 2, COL.dark); }
      else if (face === 'd') { c.rect(x + 2, y + 7, 2, 2, COL.dark); c.rect(x + 6, y + 7, 2, 2, COL.dark); }
      else if (face === 'l') { c.rect(x + 1, y + 2, 2, 2, COL.dark); c.rect(x + 1, y + 6, 2, 2, COL.dark); }
      else { c.rect(x + 7, y + 2, 2, 2, COL.dark); c.rect(x + 7, y + 6, 2, 2, COL.dark); }
    }

    function paint() {
      var g = c.g, r, y, i, it, items, L, f, col, lift = 0, wx;
      if (!g) return;
      c.clear();
      for (r = CR.WATER[0]; r <= CR.WATER[1]; r++) {
        L = s.lanes[r]; y = r * CELL;
        for (i = 0; i < 3; i++) { wx = h.rm() ? (i * 47 + r * 19) % CW : ((i * 47 + r * 19 + L.dir * L.v * t * 6) % CW + CW) % CW; c.rect(wx, y + 3 + i * 4, 6, 1, COL.ripple); }
      }
      for (r = CR.WATER[0]; r <= CR.WATER[1]; r++) { items = CR.items(s, r); for (i = 0; i < items.length; i++) drawPlank(items[i].x, r * CELL, items[i].len); }
      for (r = CR.ROAD[0]; r <= CR.ROAD[1]; r++) {
        L = s.lanes[r]; items = CR.items(s, r);
        for (i = 0; i < items.length; i++) { it = items[i]; drawCar(it.x, r * CELL, it.len, L.dir, CARS[(r + i) % CARS.length]); }
      }
      if (!s.over) {
        if (hopT > 0 && !h.rm()) lift = Math.round(Math.sin((1 - hopT / CR.HOP) * Math.PI) * 3);
        drawHero(vis.x, vis.y, lift);
      }
      c.paintFx();
      c.rect(0, BARY, CW, BARH, COL.track);
      f = Math.max(0, Math.min(1, s.timer / CR.LEVELS[level].time));
      col = f > 0.33 ? COL.you : f > 0.15 ? COL.amber : COL.red;
      if (f > 0) c.rect(0, BARY, Math.max(1, Math.round(CW * f)), BARH, col);
      if (pop) {
        i = '' + pop.n; r = c.numW(i, 2) + 9; y = Math.round((CW - r) / 2); f = Math.min(1, pop.t * 2);
        c.rect(y, Math.round(pop.y) + 4, 6, 2, COL.amber, f); c.rect(y + 2, Math.round(pop.y) + 2, 2, 6, COL.amber, f);
        c.num(i, y + 9, Math.round(pop.y), COL.amber, 2, f);
      }
    }

    function events() {
      var ev = s.ev.splice(0, s.ev.length), i, tone = '', rank = ['hop', 'ahead', 'crash', 'water', 'edge', 'time', 'cross', 'over'], r, why, gx, gy, last = s.last;
      for (i = 0; i < ev.length; i++) {
        r = ev[i] === 'die' ? rank.indexOf(last ? last.why : 'crash') : rank.indexOf(ev[i]);
        if (r >= 0 && (tone === '' || r > rank.indexOf(tone))) tone = rank[r];
        if (ev[i] === 'die' && last) {
          why = last.why; gx = (last.x + 0.5) * CELL; gy = (last.r + 0.5) * CELL;
          c.burst(gx, gy, why === 'crash' ? 16 : 12, why === 'crash' ? COL.red : why === 'time' ? COL.grey : COL.blue, 70, 0.6);
          hopT = 0;
          h.say('الأرواح ' + s.lives);
        }
        if (ev[i] === 'cross') {
          for (r = 0; r < 4; r++) c.burst((r * 2 + 1) * CELL, CELL / 2, 8, r % 2 ? COL.goalB : COL.amber, 70, 0.7);
          hopT = 0;
          h.say('عبور ' + s.crossings);
        }
      }
      if (tone) h.tone(TONES[tone]);
      if (s.over && !endIn) endIn = h.rm() ? 0.3 : 0.9;
    }

    function go(d) {
      var dc = d === 'l' ? -1 : d === 'r' ? 1 : 0, dr = d === 'u' ? -1 : d === 'd' ? 1 : 0, before = s.score, ok;
      if (!(dc || dr) || s.over || endIn > 0) return;
      ok = CR.hop(s, dc, dr);
      if (!ok) return;
      face = d;
      hopT = h.rm() ? 0 : CR.HOP;
      if (s.ev.indexOf('cross') >= 0) pop = { n: s.score - before, y: 20, t: 1 };
      events();
      showHud();
      if (hopT <= 0) { vis.x = s.p.x * CELL; vis.y = s.p.r * CELL; }
    }

    function done() {
      var rec = s.score > 0 && h.setBest(bestKey(level), s.score);
      paint(); showHud();
      h.tone(rec ? TONES.rec : TONES.over);
      h.finish({ title: 'انتهت اللعبة', rows: [['النقاط', s.score], ['العبور', s.crossings], ['الأفضل', Math.max(best0, s.score)]], note: rec ? 'رقم قياسي جديد' : '', say: 'انتهت اللعبة. النقاط ' + s.score + '. العبور ' + s.crossings + (rec ? '. رقم قياسي جديد' : '') });
    }

    function update(dt) {
      var tx, ty, k;
      t += dt;
      if (pop) { pop.t -= dt; pop.y -= dt * 14; if (pop.t <= 0) pop = null; }
      if (endIn > 0) { endIn -= dt; c.fx(dt); if (endIn <= 0) done(); return; }
      CR.step(s, dt);
      events();
      tx = s.p.x * CELL; ty = s.p.r * CELL;
      if (hopT > 0) { hopT -= dt; k = Math.min(1, dt * 28); vis.x += (tx - vis.x) * k; vis.y += (ty - vis.y) * k; }
      else { vis.x = tx; vis.y = ty; }
      c.fx(dt); showHud();
    }
    function fit() { c.fit(); }

    pad = CV.dpad(h, go);
    showHud();
    return {
      update: update, paint: paint, fit: fit, pointer: pad.pointer, key: pad.key, act: pad.act,
      stop: function () { pad.stop(); }, state: function () { return s; }, view: function () { return { x: vis.x, y: vis.y, face: face, hopT: hopT }; }
    };
  }

  G.host.add({
    id: 'cross', name: 'العبور',
    blurb: 'مسافر صغير يعبر طريقاً تمر فيه السيارات ثم نهراً لا يُعبر إلا فوق ألواح عائمة. اللمسة تنقله خطوة إلى الأمام والسحب يختار الاتجاه، وكل عبور كامل يعطي نقاطاً ويجلب طريقاً جديداً أسرع.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أعلى نقاط ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'العبور ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'العبور جاهز',
      how: 'لمسة على الشاشة تنقل المسافر خطوة إلى الأمام، والسحب إلى أي جهة ينقله إليها، وكذلك الأزرار ومفاتيح الأسهم. السيارات تصدم، والماء يغرق، واللوح العائم يحمل من عليه، وللعبور الواحد وقت محدود.',
      picks: [{ k: 'level', pref: 'crossl', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }] }]
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
