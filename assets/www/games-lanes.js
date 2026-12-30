/* games-lanes.js (1.26.0): «الطريق», a small car on a road of four lanes, on the shared screen of games-host.js (plain look). The rules are in games-lanes-core.js (GAMEC.lanes).
   A field of 80 x 128 chunky pixels on a canvas. Rows of striped blocks come down the road, each row with at least one lane left open, faster and faster. The car stays near the bottom and moves
   one lane at a time: a touch on the left or the right half of the field, the two big arrow keys under it, or the arrow keys (A and D). A block that reaches the car in its own lane ends the game.
   Every row that goes by is a point; going by with a block right beside the car is one point more. Three levels; the highest score is kept, per level. The sliding of the car between two lanes,
   the moving lane marks and the sparks are left out while the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.lanes0..2 (highest score) and lanesl (the last choice) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.host.cv || !G.kit || !C || !C.lanes || !DC) return;
  var LN = C.lanes, K = G.kit, CV = G.host.cv;

  var LV = ['سهل', 'متوسط', 'صعب'];
  var COL = { field: '#181C24', mark: '#2E3544', edge: '#3A4254', amber: '#FFB74D', amberL: '#FFE0A8', amberD: '#C98625', car: '#4DD0E1', white: '#E8EAF0' };
  var TONES = {
    move: [[262, 0.02]], near: [[880, 0.03], [1175, 0.05]], over: [[330, 0.12], [262, 0.12], [196, 0.14], [147, 0.3]], rec: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]]
  };
  /* a barrier: light top edge, dark bottom edge, slanting dark stripes between */
  var BLOCK = (function () {
    var rows = ['LLLLLLLLLLLLLLLL'], r, x, line;
    for (r = 0; r < 6; r++) {
      line = '';
      for (x = 0; x < LN.BLW; x++) line += ((x + r * 2) % 6 < 2) ? 'D' : 'M';
      rows.push(line);
    }
    rows.push('DDDDDDDDDDDDDDDD');
    return { rows: rows, pal: { L: COL.amberL, M: COL.amber, D: COL.amberD } };
  })();
  var CAR = {
    rows: ['..w......w..', '.dccccccccd.', 'kdcchhhhccdk', 'kdchhhhhhcdk', '.dccccccccd.', '.dccccccccd.', 'kdcddddddcdk', 'kdcddddddcdk', '.dccccccccd.', '..dddddddd..'],
    pal: { c: '#4DD0E1', d: '#2FA3B4', h: '#B2EBF2', k: '#3A4254', w: '#E8EAF0' }
  };

  function bestKey(l) { return 'lanes' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }
  /* the left edge of a car (or of a block) in a lane */
  function carX(lane) { return lane * LN.LW + (LN.LW - LN.CARW) / 2; }
  function blockX(lane) { return lane * LN.LW + (LN.LW - LN.BLW) / 2; }

  function preview() {
    var s = '<rect width="64" height="48" fill="' + COL.field + '"/>', i, x;
    for (i = 1; i < 4; i++) s += '<path d="M' + (i * 16) + ' 0V48" stroke="' + COL.mark + '" stroke-width="1" stroke-dasharray="4 4" fill="none"/>';
    function block(lane, y) {
      x = lane * 16 + 2;
      return '<rect x="' + x + '" y="' + y + '" width="12" height="6" fill="' + COL.amber + '"/><rect x="' + x + '" y="' + y + '" width="12" height="1" fill="' + COL.amberL + '"/>' +
        '<rect x="' + (x + 3) + '" y="' + (y + 2) + '" width="2" height="3" fill="' + COL.amberD + '"/><rect x="' + (x + 8) + '" y="' + (y + 2) + '" width="2" height="3" fill="' + COL.amberD + '"/>';
    }
    s += block(0, 5) + block(2, 5) + block(3, 5) + block(1, 20) + block(3, 20);
    s += '<rect x="36" y="33" width="8" height="11" fill="' + COL.car + '"/><rect x="38" y="36" width="4" height="3" fill="#B2EBF2"/><rect x="36" y="42" width="8" height="2" fill="#2FA3B4"/>' +
      '<rect x="35" y="35" width="1" height="3" fill="' + COL.edge + '"/><rect x="44" y="35" width="1" height="3" fill="' + COL.edge + '"/><rect x="35" y="40" width="1" height="3" fill="' + COL.edge + '"/><rect x="44" y="40" width="1" height="3" fill="' + COL.edge + '"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function controls() {
    return '<button type="button" class="gmv-k gmv-hl gln-k" data-gmv-a="ln" data-gmv-l="-1" aria-label="يسار">' + K.svg(K.PATH.l, 30) + '</button>' +
      '<button type="button" class="gmv-k gmv-hr gln-k" data-gmv-a="ln" data-gmv-l="1" aria-label="يمين">' + K.svg(K.PATH.r, 30) + '</button>';
  }
  function hud() { return [{ k: 's', label: 'النقاط' }, { k: 'b', label: 'الأفضل' }]; }

  /* the way the player moves the car: a touch on the left or right half of the field, the two keys under it, the arrow keys (and A, D); each is one lane */
  function steer(h, c, go) {
    var KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
    return {
      pointer: function (type, e) {
        var tg = e.target, el;
        if (type !== 'down') return;
        el = tg && tg.closest ? tg.closest('[data-gmv-l]') : null;
        if (el) { go(+el.getAttribute('data-gmv-l')); e.preventDefault(); return; }
        if (tg && tg.closest && tg.closest('.gmv-fld')) { go(c.x(e) < LN.W / 2 ? -1 : 1); e.preventDefault(); }
      },
      key: function (e, down) {
        var d = KEYS[e.code || e.key];
        if (!d) return false;
        if (down && !e.repeat) go(d);
        return true;
      },
      /* a click that came from a key on one of the two buttons (a touch has already acted on pointerdown) */
      act: function (a, el, e) { if (a === 'ln' && e.detail === 0) go(+el.getAttribute('data-gmv-l')); },
      stop: function () { }
    };
  }

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), level = sel.level === 0 || sel.level === 2 ? sel.level : 1, s = LN.create(seed, level), c = CV.make(h, cv, LN.W, LN.H, COL.field);
    var best0 = h.best(bestKey(level)), endIn = 0, x = carX(s.lane), blockSpr = c.sprite(BLOCK.rows, BLOCK.pal), carSpr = c.sprite(CAR.rows, CAR.pal), st;

    function showHud() { h.setHud('s', s.score); h.setHud('b', Math.max(best0, s.score)); }
    function go(d) { if (!endIn && LN.move(s, d)) h.tone(TONES.move); }
    function paint() {
      var g = c.g, i, l, y, r, off;
      if (!g) return;
      c.clear();
      /* the edges of the road, and the dashes between the lanes, which slide down with the road */
      c.rect(0, 0, 1, LN.H, COL.edge); c.rect(LN.W - 1, 0, 1, LN.H, COL.edge);
      off = h.rm() ? 0 : Math.floor(s.dist) % 12;
      for (l = 1; l < LN.LANES; l++) for (y = off - 12; y < LN.H; y += 12) c.rect(l * LN.LW - 1, y, 2, 6, COL.mark);
      for (i = 0; i < s.rows.length; i++) {
        r = s.rows[i];
        if (r.y > LN.H || r.y < -LN.BLH) continue;
        for (l = 0; l < LN.LANES; l++) if ((r.m >> l) & 1) c.draw(blockSpr, blockX(l), r.y);
      }
      if (!s.over) c.draw(carSpr, x, LN.CARY);
      c.paintFx();
    }

    function events() {
      var ev = s.ev.splice(0, s.ev.length), i, tone = '';
      for (i = 0; i < ev.length; i++) {
        if (ev[i] === 'near') { if (!tone) tone = 'near'; c.burst(x + LN.CARW / 2, LN.CARY + 2, 5, COL.amber, 40, 0.3); }
        if (ev[i] === 'over') tone = 'over';
      }
      if (s.over && !endIn) {
        endIn = h.rm() ? 0.3 : 0.6;
        c.burst(x + LN.CARW / 2, LN.CARY + LN.CARH / 2, 16, COL.car, 70, 0.5);
        c.burst(x + LN.CARW / 2, LN.CARY + LN.CARH / 2, 8, COL.amber, 55, 0.4);
        c.burst(x + LN.CARW / 2, LN.CARY + LN.CARH / 2, 6, COL.white, 45, 0.35);
      }
      if (tone) h.tone(TONES[tone]);
    }
    function done() {
      var rec = s.score > 0 && h.setBest(bestKey(level), s.score);
      paint(); showHud();
      if (rec) h.tone(TONES.rec);
      h.finish({ title: 'انتهت اللعبة', rows: [['النقاط', s.score], ['مرور قريب', s.near], ['الأفضل', Math.max(best0, s.score)]], note: rec ? 'رقم قياسي جديد' : '', say: 'انتهت اللعبة. النقاط ' + s.score + (rec ? '. رقم قياسي جديد' : '') });
    }
    function update(dt) {
      var t;
      if (endIn > 0) { endIn -= dt; c.fx(dt); if (endIn <= 0) done(); return; }
      LN.step(s, dt);
      /* the car glides to its lane in a few hundredths of a second (the game itself already has it in the new lane) */
      t = carX(s.lane);
      x = h.rm() ? t : x + (t - x) * Math.min(1, dt * 28);
      if (Math.abs(t - x) < 0.5) x = t;
      events();
      c.fx(dt); showHud();
    }
    function fit() { c.fit(); }

    st = steer(h, c, go);
    showHud();
    return {
      update: update, paint: paint, fit: fit, pointer: st.pointer, key: st.key, act: st.act,
      stop: function () { st.stop(); }, state: function () { return s; }
    };
  }

  G.host.add({
    id: 'lanes', name: 'الطريق',
    blurb: 'سيارة صغيرة على طريق من أربعة مسارات، وصفوف من الحواجز تنزل نحوها وتزداد سرعتها. كل صف يترك مساراً مفتوحاً، وكل صف يمرّ نقطة، والمرور بجانب حاجز مباشرة يزيد نقطة.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أعلى نقاط ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'الطريق ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'الطريق جاهز',
      how: 'لمس نصف الشاشة الأيسر أو الأيمن، أو الضغط على السهمين أو على مفاتيح الأسهم، ينقل السيارة مساراً واحداً في كل مرة. كل صف يترك مساراً مفتوحاً، والحاجز الذي يصل إلى السيارة في مسارها هو نهاية اللعبة.',
      picks: [{ k: 'level', pref: 'lanesl', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }] }]
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
