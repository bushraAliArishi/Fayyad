/* games-gaps.js (1.26.0): «الفجوات», a ball falling down a shaft of rising bars, on the shared screen of games-host.js (plain look). The rules are in games-gaps-core.js (GAMEC.gaps).
   A field of 80 x 128 chunky pixels on a canvas. Bars as wide as the field come up from below, each with one gap, faster and faster. The ball falls by itself, stands on a bar when it does not fit
   the gap and rises with it, and drops through when it is over the gap. Only its way sideways is steered: a finger dragging on the field (it goes as far as the finger goes), the strip under the field,
   the two arrow buttons while held, the arrow keys (or A and D). A ball carried to the spiked top edge loses a life and is put back under that bar, over the next gap; every bar the ball has got
   below is a point, and every 50 bars give one more life (five at the most). Three levels; the highest score is kept, per level. The dots that stream past, the sparks, the flashing of the
   spikes and the shake after a crush are left out while the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.gaps0..2 (highest score) and gapsl (the last choice) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.host.cv || !G.kit || !C || !C.gaps || !DC) return;
  var GP = C.gaps, K = G.kit, CV = G.host.cv;

  var LV = ['سهل', 'متوسط', 'صعب'];
  var COL = {
    field: '#181C24', dot: '#2E3544', dot2: '#3A4254', edge: '#3A4254', barL: '#B8C0D0', barM: '#7A8499', barD: '#566075', cap: '#E8EAF0',
    ball: '#B39DFF', ballL: '#E4DAFF', ballD: '#7C64D6', tooth: '#FF8A7A', toothD: '#C95F52'
  };
  var TONES = {
    land: [[196, 0.02]], pass: [[784, 0.015]], life: [[523, 0.07], [659, 0.07], [784, 0.12]], crush: [[220, 0.1], [165, 0.1], [110, 0.22]],
    over: [[330, 0.14], [262, 0.14], [196, 0.16], [147, 0.3]], rec: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]]
  };
  var RANK = ['land', 'pass', 'life', 'crush', 'over'];
  var BALL = {
    rows: ['..cccc..', '.chhccc.', 'chhccccd', 'chcccccd', 'cccccddd', 'cccddddd', '.cddddd.', '..dddd..'],
    pal: { c: COL.ball, h: COL.ballL, d: COL.ballD }
  };
  var NEAR = 28;

  function bestKey(l) { return 'gaps' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }
  function clock(t) { var m = Math.floor(t / 60), sec = Math.floor(t % 60); return m + ':' + (sec < 10 ? '0' : '') + sec; }

  function preview() {
    var s = '<rect width="64" height="48" fill="' + COL.field + '"/>', i;
    function bar(y, a, b) {
      return '<rect x="0" y="' + y + '" width="' + a + '" height="4" fill="' + COL.barM + '"/><rect x="0" y="' + y + '" width="' + a + '" height="1" fill="' + COL.barL + '"/><rect x="0" y="' + (y + 3) + '" width="' + a + '" height="1" fill="' + COL.barD + '"/>' +
        '<rect x="' + b + '" y="' + y + '" width="' + (64 - b) + '" height="4" fill="' + COL.barM + '"/><rect x="' + b + '" y="' + y + '" width="' + (64 - b) + '" height="1" fill="' + COL.barL + '"/><rect x="' + b + '" y="' + (y + 3) + '" width="' + (64 - b) + '" height="1" fill="' + COL.barD + '"/>' +
        '<rect x="' + (a - 1) + '" y="' + y + '" width="1" height="4" fill="' + COL.cap + '"/><rect x="' + b + '" y="' + y + '" width="1" height="4" fill="' + COL.cap + '"/>';
    }
    for (i = 0; i < 6; i++) s += '<rect x="' + ((i * 23) % 61 + 1) + '" y="' + ((i * 17) % 40 + 4) + '" width="1" height="2" fill="' + COL.dot + '"/>';
    s += bar(16, 38, 54) + bar(28, 10, 26) + bar(40, 24, 42);
    for (i = 0; i < 8; i++) s += '<path d="M' + (i * 8 + 1) + ' 0h6l-3 3z" fill="' + COL.tooth + '"/>';
    s += '<rect x="42" y="6" width="8" height="8" rx="3" fill="' + COL.ball + '"/><rect x="43" y="7" width="3" height="2" fill="' + COL.ballL + '"/><rect x="44" y="12" width="5" height="2" fill="' + COL.ballD + '" opacity=".7"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function controls() {
    return '<button type="button" class="gmv-k gmv-hl" data-gmv-a="mv" data-gmv-h="-1" aria-label="يسار">' + K.svg(K.PATH.l, 30) + '</button>' +
      '<div class="gmv-strip" aria-hidden="true"><i class="gmv-thumb gmd-th"></i></div>' +
      '<button type="button" class="gmv-k gmv-hr" data-gmv-a="mv" data-gmv-h="1" aria-label="يمين">' + K.svg(K.PATH.r, 30) + '</button>';
  }
  function hud() { return [{ k: 's', label: 'العمق' }, { k: 'l', label: 'الأرواح' }, { k: 'b', label: 'الأفضل' }]; }

  /* the dots that stream up past the ball: fixed places (no random), three depths */
  var DOTS = (function () {
    var out = [], i, a = 7;
    for (i = 0; i < 22; i++) { a = (a * 73 + 41) % 997; out.push({ x: a % GP.W, y: (a * 7) % GP.H, k: i % 3 === 0 ? 0.3 : i % 3 === 1 ? 0.5 : 0.8, n: i % 3 === 2 ? 3 : 2, c: i % 3 === 2 ? COL.dot2 : COL.dot }); }
    return out;
  })();

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), level = sel.level === 0 || sel.level === 2 ? sel.level : 1, s = GP.create(seed, level), c = CV.make(h, cv, GP.W, GP.H, COL.field);
    var best0 = h.best(bestKey(level)), endIn = 0, scroll = 0, shake = 0, lastLives = s.lives, push = { d: 0, t: 0 }, ballSpr = c.sprite(BALL.rows, BALL.pal), sl;
    /* a click that came from a key on an arrow button is a short push, so that the rules (the opening that holds the ball) still apply */
    sl = CV.slide(h, c, { get: function () { return s.x; }, nudge: function (d) { push.d = d; push.t = 0.12; } });

    function showHud() {
      h.setHud('s', s.score);
      h.setHud('l', s.lives, s.lives !== lastLives);
      lastLives = s.lives;
      h.setHud('b', Math.max(best0, s.score));
    }
    function bar(x, w, y) {
      if (w <= 0) return;
      c.rect(x, y, w, 1, COL.barL); c.rect(x, y + 1, w, 2, COL.barM); c.rect(x, y + 3, w, 1, COL.barD);
    }
    function paint() {
      var g = c.g, i, b, y, lx, rx, near, a, x, dx = 0;
      if (!g) return;
      c.clear();
      if (shake > 0 && !h.rm()) dx = shake > 0.12 ? 1 : -1;
      for (i = 0; i < DOTS.length; i++) {
        y = h.rm() ? DOTS[i].y : (((DOTS[i].y - scroll * DOTS[i].k) % GP.H) + GP.H) % GP.H;
        c.rect(DOTS[i].x, y, 1, DOTS[i].n, DOTS[i].c);
      }
      c.rect(0, GP.H - 1, GP.W, 1, COL.edge);
      for (i = 0; i < s.bars.length; i++) {
        b = s.bars[i];
        if (b.y > GP.H || b.y < -GP.T) continue;
        lx = Math.round(b.gx - b.gw / 2); rx = Math.round(b.gx + b.gw / 2);
        bar(0, lx, b.y); bar(rx, GP.W - rx, b.y);
        c.rect(lx - 1, b.y, 1, GP.T, COL.cap); c.rect(rx, b.y, 1, GP.T, COL.cap);
      }
      /* the spikes of the top edge get brighter, and blink, as a carried ball gets close to them */
      near = s.on && !s.over ? Math.max(0, 1 - Math.max(0, s.y - GP.R) / NEAR) : 0;
      a = 0.55 + 0.45 * near;
      if (near > 0.5 && !h.rm() && Math.floor(s.t * 8) % 2) a = 0.35;
      for (x = 0; x < GP.W; x += 8) {
        c.rect(x + 3 + dx, 0, 2, 1, COL.tooth, a); c.rect(x + 2 + dx, 1, 4, 1, COL.tooth, a); c.rect(x + 1 + dx, 2, 6, 1, COL.toothD, a);
      }
      if (!s.over) c.draw(ballSpr, Math.round(s.x) - GP.R + dx, Math.round(s.y) - GP.R);
      c.paintFx();
      sl.thumb(s.x);
    }

    function events(px) {
      var ev = s.ev.splice(0, s.ev.length), i, tone = '';
      for (i = 0; i < ev.length; i++) {
        if (RANK.indexOf(ev[i]) > RANK.indexOf(tone)) tone = ev[i];
        if (ev[i] === 'land') c.burst(s.x, s.y + GP.R, 4, COL.barL, 26, 0.2);
        else if (ev[i] === 'life') c.burst(s.x, s.y, 10, COL.ballL, 50, 0.5);
        else if (ev[i] === 'crush') {
          c.burst(px, 5, 12, COL.tooth, 70, 0.45); c.burst(px, 5, 8, COL.ball, 55, 0.4);
          if (!h.rm()) shake = 0.2;
        }
      }
      if (s.over && !endIn) endIn = h.rm() ? 0.3 : 0.6;
      if (tone) h.tone(TONES[tone]);
    }
    function done() {
      var rec = s.score > 0 && h.setBest(bestKey(level), s.score);
      paint(); showHud();
      if (rec) h.tone(TONES.rec);
      h.finish({ title: 'انتهت اللعبة', rows: [['العمق', s.score], ['المدة', clock(s.t)], ['الأفضل', Math.max(best0, s.score)]], note: rec ? 'رقم قياسي جديد' : '', say: 'انتهت اللعبة. العمق ' + s.score + (rec ? '. رقم قياسي جديد' : '') });
    }
    function update(dt) {
      var a, d, px;
      if (endIn > 0) { endIn -= dt; c.fx(dt); if (endIn <= 0) done(); return; }
      a = sl.aim(); d = sl.dir();
      if (!d && push.t > 0) d = push.d;
      if (push.t > 0) push.t -= dt;
      px = s.x;
      GP.step(s, dt, { aim: a, dir: d });
      if (!h.rm()) scroll += s.u * dt;
      if (shake > 0) shake -= dt;
      events(px);
      c.fx(dt); showHud();
    }
    function fit() { c.fit(); }

    showHud();
    return {
      update: update, paint: paint, fit: fit, pointer: sl.pointer, key: sl.key, act: sl.act,
      stop: function () { sl.stop(); }, state: function () { return s; }
    };
  }

  G.host.add({
    id: 'gaps', name: 'الفجوات',
    blurb: 'كرة تسقط بين أعمدة تصعد من أسفل الشاشة، وفي كل عمود فتحة واحدة. تحريك الكرة يميناً ويساراً يوصلها إلى الفتحة، وكل عمود تنزل تحته نقطة. العمود الذي يحملها إلى الحافة العليا يكلّفها روحاً.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أعمق نزول ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'الفجوات ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'الفجوات جاهزة',
      how: 'الكرة تسقط وحدها، وتقف على كل عمود لا تتسع لها فتحته فتصعد معه. السحب على الشاشة أو الأزرار أو مفاتيح الأسهم يحرّك الكرة يميناً ويساراً حتى تصير فوق الفتحة فتنزل منها. العمود الذي يحمل الكرة إلى الحافة العليا المسنّنة يكلّفها روحاً، وتعود تحت العمود نفسه عند فتحة العمود التالي. كل عمود تنزل الكرة تحته نقطة، وكل ٥٠ عموداً يضيف روحاً حتى خمس أرواح.',
      picks: [{ k: 'level', pref: 'gapsl', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }] }]
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
