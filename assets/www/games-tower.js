/* games-tower.js (1.23.0): «البرج», the stacking game, on the shared screen of games-host.js (plain look). The rules are in games-tower-core.js (GAMEC.tower).
   A field of 128 x 176 chunky pixels on a canvas: a block slides to and fro above the tower, one press drops it (a touch anywhere on the field, the big button «إسقاط», or the keys
   Space, Enter and Down). What hangs over the block below is cut off and falls; an exact drop costs nothing and a run of them gives some width back. The view follows the top of the
   tower. Three levels; the tallest tower is kept, per level. The sparks are left out while the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.tower0..2 (tallest) and towerl (the last choice) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.host.cv || !G.kit || !C || !C.tower || !DC) return;
  var TW = C.tower, K = G.kit, CV = G.host.cv;

  var CH = 176, TOPY = 118, GROUND = '#262C38', FIELD = '#181C24';
  var LV = ['سهل', 'متوسط', 'صعب'];
  var COLS = ['#4DD0E1', '#7FB2FF', '#7BE0A1', '#FFB74D', '#FF8A80', '#B39DDB'];
  var TONES = {
    drop: [[220, 0.04]], perfect: [[523, 0.05], [784, 0.08]], grow: [[659, 0.05], [988, 0.09]], cut: [[262, 0.05], [196, 0.06]],
    over: [[330, 0.12], [262, 0.12], [196, 0.14], [147, 0.28]], rec: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]]
  };

  function bestKey(l) { return 'tower' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }
  function col(i) { return COLS[i % COLS.length]; }

  function preview() {
    var s = '<rect width="64" height="48" fill="#181C24"/><rect x="0" y="43" width="64" height="5" fill="#262C38"/>' +
      '<rect x="18" y="37" width="28" height="6" fill="#4DD0E1"/><rect x="20" y="31" width="24" height="6" fill="#7FB2FF"/><rect x="21" y="25" width="21" height="6" fill="#7BE0A1"/>' +
      '<rect x="22" y="19" width="18" height="6" fill="#FFB74D"/><rect x="5" y="11" width="18" height="6" fill="#FF8A80" opacity=".55"/><rect x="26" y="11" width="18" height="6" fill="#FF8A80"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function controls() { return '<button type="button" class="gmv-wide" data-gmv-a="tap" data-gmv-tap="1">إسقاط</button>'; }
  function hud() { return [{ k: 'n', label: 'الارتفاع' }, { k: 'b', label: 'الأفضل' }]; }

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), level = sel.level === 0 || sel.level === 2 ? sel.level : 1, s = TW.create(seed, level), c = CV.make(h, cv, TW.W, CH, FIELD);
    var camN = 0, falls = [], flash = 0, endIn = 0, best0 = h.best(bestKey(level)), tapper;

    function blockY(i) { return TOPY + (camN - i) * TW.BH; }
    function showHud() { h.setHud('n', s.n); h.setHud('b', Math.max(best0, s.n)); }
    function paint() {
      var g = c.g, j, i, y, b, k, q, gy;
      if (!g) return;
      c.clear();
      gy = Math.round(blockY(-1));
      if (gy < CH) c.rect(0, gy, TW.W, CH - gy, GROUND);
      for (j = 0; j < s.blocks.length; j++) {
        i = s.n - (s.blocks.length - 1 - j); y = blockY(i);
        if (y > CH || y < -TW.BH) continue;
        b = s.blocks[j];
        c.rect(b.x, y, b.w, TW.BH, col(i));
        c.rect(b.x, y, b.w, 1, '#FFFFFF', 0.22);
        if (i === s.n && flash > 0) c.rect(b.x, y, b.w, TW.BH, '#FFFFFF', Math.min(0.8, flash * 5));
      }
      if (!s.over) { y = blockY(s.n + 1); c.rect(s.cur.x, y, s.cur.w, TW.BH, col(s.n + 1)); c.rect(s.cur.x, y, s.cur.w, 1, '#FFFFFF', 0.22); }
      for (k = 0; k < falls.length; k++) { q = falls[k]; c.rect(q.x, q.y, q.w, TW.BH, q.c, Math.max(0, 1 - q.t * 1.4)); }
      c.paintFx();
    }
    function spawnFall(piece, i) {
      if (!piece || h.rm()) return;
      falls.push({ x: piece.x, y: blockY(i), w: piece.w, vy: 0, vx: piece.side * 14, t: 0, c: col(i) });
    }
    function drop() {
      if (s.over || endIn > 0) return;
      var ok = TW.drop(s), ev, l, y;
      if (!ok) return;
      ev = s.ev.splice(0, s.ev.length); l = s.last;
      if (s.over) {
        spawnFall(s.cut, s.n + 1);
        endIn = h.rm() ? 0.3 : 1;
        h.tone(TONES.over); showHud();
        return;
      }
      y = blockY(s.n);
      if (s.cut) spawnFall(s.cut, s.n);
      if (l.perfect) {
        flash = 0.2;
        c.burst(s.top.x + s.top.w / 2, y + 2, 8, '#FFFFFF', 60, 0.45);
        h.tone(ev.indexOf('grow') >= 0 ? TONES.grow : TONES.perfect);
      } else {
        h.tone(TONES.cut);
        c.burst(s.top.x + (s.cut && s.cut.side < 0 ? 0 : s.top.w), y + 3, 3, col(s.n), 30, 0.3);
      }
      showHud();
      if (h.rm()) camN = s.n;
    }
    function done() {
      var rec = s.n > 0 && h.setBest(bestKey(level), s.n);
      paint(); showHud();
      h.tone(rec ? TONES.rec : TONES.over);
      h.finish({ title: 'انتهت اللعبة', rows: [['الارتفاع', s.n], ['الأفضل', Math.max(best0, s.n)]], note: rec ? 'رقم قياسي جديد' : '', say: 'انتهت اللعبة. الارتفاع ' + s.n + (rec ? '. رقم قياسي جديد' : '') });
    }
    function update(dt) {
      var k, q;
      if (endIn > 0) { endIn -= dt; if (endIn <= 0) { done(); return; } } else TW.step(s, dt);
      camN += (s.n - camN) * Math.min(1, dt * 9);
      if (Math.abs(s.n - camN) < 0.002) camN = s.n;
      if (flash > 0) flash -= dt;
      for (k = falls.length - 1; k >= 0; k--) { q = falls[k]; q.t += dt; q.vy += 360 * dt; q.y += q.vy * dt; q.x += q.vx * dt; if (q.y > CH + 8 || q.t > 0.8) falls.splice(k, 1); }
      c.fx(dt);
    }
    function fit() { c.fit(); }
    tapper = CV.tap(h, drop);

    showHud();
    return {
      update: update, paint: paint, fit: fit, pointer: tapper.pointer, key: tapper.key, act: tapper.act,
      stop: function () { tapper.stop(); }, state: function () { return s; }, view: function () { return { camN: camN, falls: falls.length }; }
    };
  }

  G.host.add({
    id: 'tower', name: 'البرج',
    blurb: 'كتلة تنزلق فوق البرج ولمسة تنزلها. ما يزيد عن الكتلة التي تحتها يُقطع فيضيق البرج، وكل كتلة أسرع من التي قبلها.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أعلى برج ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'البرج ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'البرج جاهز',
      how: 'لمسة على الشاشة أو زر «إسقاط» أو مفتاح المسافة تُنزل الكتلة المتحركة. ما يزيد عن الكتلة التي تحتها يُقطع ويسقط، والإسقاطة الدقيقة تحفظ العرض. تنتهي اللعبة إذا لم تلمس الكتلة ما تحتها.',
      picks: [{ k: 'level', pref: 'towerl', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }] }]
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
