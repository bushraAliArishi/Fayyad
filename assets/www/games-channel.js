/* games-channel.js (1.23.0): «المجرى», the flight through a winding channel, on the shared screen of games-host.js (plain look). The rules are in games-channel-core.js (GAMEC.channel).
   A field of 128 x 128 chunky pixels on a canvas: the channel moves from right to left by itself, faster and faster, and a small ship hangs in it at a fixed place across. Pressing (a finger anywhere
   on the field, the big button «دفع», or the keys Space, Up and W) pushes the ship up for as long as it lasts; letting go makes it sink. A wall that touches the ship ends the game. Small amber stones
   hang in the channel here and there and give extra points. Three levels; the highest score is kept, per level. The flame, the sparks and the sliding of the dots are left out while the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.channel0..2 (highest score) and channell (the last choice) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.host.cv || !G.kit || !C || !C.channel || !DC) return;
  var CH = C.channel, K = G.kit, CV = G.host.cv;

  var LV = ['سهل', 'متوسط', 'صعب'];
  var COL = { field: '#181C24', dot: '#262C38', dot2: '#2E3544', wall: '#2A3140', edge: '#4DD0E1', edge2: '#2FA3B4', amber: '#FFB74D', amberL: '#FFE0A8', ship: '#4DD0E1', white: '#E8EAF0', red: '#FF8A80' };
  var TONES = {
    pod: [[784, 0.04], [1175, 0.08]], over: [[330, 0.12], [262, 0.12], [196, 0.14], [147, 0.3]], rec: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]]
  };
  var SHIP = { rows: ['dd.....', 'dcccc..', 'dccwwcc', 'dcccc..', 'dd.....'], pal: { c: '#4DD0E1', d: '#2FA3B4', w: '#E8EAF0' } };
  var POD = { rows: ['..a..', '.aLa.', 'aLLLa', '.aLa.', '..a..'], pal: { a: '#FFB74D', L: '#FFE0A8' } };

  function bestKey(l) { return 'channel' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }

  function preview() {
    var s = '<rect width="64" height="48" fill="' + COL.field + '"/>' +
      '<path d="M0 0H64V12L52 15L40 10L28 7L16 12L0 14Z" fill="' + COL.wall + '"/><path d="M0 14L16 12L28 7L40 10L52 15L64 12" fill="none" stroke="' + COL.edge + '" stroke-width="1.5"/>' +
      '<path d="M0 48H64V38L52 36L40 41L28 41L16 36L0 34Z" fill="' + COL.wall + '"/><path d="M0 34L16 36L28 41L40 41L52 36L64 38" fill="none" stroke="' + COL.edge + '" stroke-width="1.5"/>' +
      '<rect x="3" y="25" width="5" height="1" fill="' + COL.dot2 + '"/><rect x="22" y="19" width="1" height="1" fill="' + COL.dot2 + '"/><rect x="58" y="22" width="2" height="1" fill="' + COL.dot2 + '"/>' +
      '<path d="M44 20L47 24L44 28L41 24Z" fill="' + COL.amber + '"/><path d="M44 22.5L45.5 24L44 25.5L42.5 24Z" fill="' + COL.amberL + '"/>' +
      '<rect x="8" y="23" width="4" height="2" fill="' + COL.amber + '"/>' +
      '<path d="M13 20.5L26 25L13 29.5Z" fill="' + COL.ship + '"/><rect x="19" y="24" width="3" height="2" fill="' + COL.white + '"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function controls() { return '<button type="button" class="gmv-wide" data-gmv-a="hold" data-gmv-hold="1">دفع</button>'; }
  function hud() { return [{ k: 's', label: 'النقاط' }, { k: 'b', label: 'الأفضل' }]; }

  /* the dots of the field: fixed places (no random), three depths; they slide to the left more slowly than the walls */
  var DOTS = (function () {
    var out = [], i, a = 17;
    for (i = 0; i < 26; i++) { a = (a * 73 + 41) % 997; out.push({ x: a % CH.W, y: (a * 7) % CH.H, k: i % 3 === 0 ? 0.25 : i % 3 === 1 ? 0.4 : 0.6, c: i % 3 === 2 ? COL.dot2 : COL.dot, w: i % 4 === 0 ? 2 : 1 }); }
    return out;
  })();

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), level = sel.level === 0 || sel.level === 2 ? sel.level : 1, s = CH.create(seed, level), c = CV.make(h, cv, CH.W, CH.H, COL.field);
    var best0 = h.best(bestKey(level)), endIn = 0, hd = CV.hold(h), shipSpr = c.sprite(SHIP.rows, SHIP.pal), podSpr = c.sprite(POD.rows, POD.pal), tops = [], bots = [], xs;

    function showHud() { h.setHud('s', s.score); h.setHud('b', Math.max(best0, s.score)); }
    /* the walls are drawn a column at a time, from the edges of the channel at the middle of each column; one pass for each colour */
    function walls() {
      var g = c.g, ps = c.ps, dx = Math.floor(s.dist), e, T, B;
      for (xs = 0; xs < CH.W; xs++) { e = CH.edges(s, dx + xs + 0.5); tops[xs] = Math.max(2, Math.round(e.top)); bots[xs] = Math.min(CH.H - 2, Math.round(e.bot)); }
      g.globalAlpha = 1;
      g.fillStyle = COL.wall;
      for (xs = 0; xs < CH.W; xs++) { g.fillRect(xs * ps, 0, ps, tops[xs] * ps); g.fillRect(xs * ps, bots[xs] * ps, ps, (CH.H - bots[xs]) * ps); }
      g.fillStyle = COL.edge2;
      for (xs = 0; xs < CH.W; xs++) { T = tops[xs]; B = bots[xs]; g.fillRect(xs * ps, (T - 2) * ps, ps, ps); g.fillRect(xs * ps, (B + 1) * ps, ps, ps); }
      g.fillStyle = COL.edge;
      for (xs = 0; xs < CH.W; xs++) { T = tops[xs]; B = bots[xs]; g.fillRect(xs * ps, (T - 1) * ps, ps, ps); g.fillRect(xs * ps, B * ps, ps, ps); }
    }
    function paint() {
      var g = c.g, i, d, nd, y, x, f;
      if (!g) return;
      c.clear();
      for (i = 0; i < DOTS.length; i++) {
        d = DOTS[i];
        x = h.rm() ? d.x : ((d.x - s.dist * d.k) % CH.W + CH.W) % CH.W;
        c.rect(x, d.y, d.w, 1, d.c);
      }
      for (i = 0; i < s.nodes.length; i++) {
        nd = s.nodes[i];
        if (nd.pod && !nd.pod.taken) c.draw(podSpr, nd.x - s.dist - 2, nd.pod.y - 2);
      }
      walls();
      if (!s.over) {
        y = Math.round(s.y);
        if (hd.on()) {
          f = h.rm() ? 0 : (Math.floor(s.t * 14) % 2);
          c.rect(CH.SHIPX - 3 - 3 - f, y - 1, 3 + f, 3, COL.amber);
          c.rect(CH.SHIPX - 3 - 2 - f, y, 2 + f, 1, COL.amberL);
        }
        c.draw(shipSpr, CH.SHIPX - 3, y - 2);
      }
      c.paintFx();
    }

    function events() {
      var ev = s.ev.splice(0, s.ev.length), i, tone = '';
      for (i = 0; i < ev.length; i++) {
        if (ev[i] === 'pod') { if (!tone) tone = 'pod'; if (s.got) c.burst(s.got.x - s.dist, s.got.y, 8, COL.amber, 50, 0.35); }
        if (ev[i] === 'over') tone = 'over';
      }
      if (s.over && !endIn) { endIn = h.rm() ? 0.3 : 0.6; c.burst(CH.SHIPX, s.y, 16, COL.ship, 70, 0.5); c.burst(CH.SHIPX, s.y, 8, COL.white, 50, 0.4); }
      if (tone) h.tone(TONES[tone]);
    }
    function done() {
      var rec = s.score > 0 && h.setBest(bestKey(level), s.score);
      paint(); showHud();
      if (rec) h.tone(TONES.rec);
      h.finish({ title: 'انتهت اللعبة', rows: [['النقاط', s.score], ['الأحجار', s.pods], ['الأفضل', Math.max(best0, s.score)]], note: rec ? 'رقم قياسي جديد' : '', say: 'انتهت اللعبة. النقاط ' + s.score + (rec ? '. رقم قياسي جديد' : '') });
    }
    function update(dt) {
      if (endIn > 0) { endIn -= dt; c.fx(dt); if (endIn <= 0) done(); return; }
      CH.step(s, dt, { hold: hd.on() });
      events();
      c.fx(dt); showHud();
    }
    function fit() { c.fit(); }

    showHud();
    return {
      update: update, paint: paint, fit: fit, pointer: hd.pointer, key: hd.key, act: hd.act,
      stop: function () { hd.stop(); }, state: function () { return s; }
    };
  }

  G.host.add({
    id: 'channel', name: 'المجرى',
    blurb: 'سفينة صغيرة تطير داخل مجرى متعرّج يتحرك بنفسه وتزداد سرعته. الضغط يرفعها وتركه يهبط بها، ولمس الجدار نهاية اللعبة. المسافة المقطوعة نقاط، والأحجار الصفراء تزيدها.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أعلى نقاط ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'المجرى ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'المجرى جاهز',
      how: 'الضغط على الشاشة أو على الزر أو على مفتاح المسافة يرفع السفينة، وعند ترك الضغط تهبط. المجرى يضيق ويسرع مع الوقت، ولمس أي جدار هو نهاية اللعبة. وكل حجر أصفر يزيد النقاط.',
      picks: [{ k: 'level', pref: 'channell', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }] }]
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
