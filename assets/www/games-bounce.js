/* games-bounce.js (1.23.0): «الكرة القافزة», the climbing ball, on the shared screen of games-host.js (plain look). The rules are in games-bounce-core.js (GAMEC.bounce).
   A field of 96 x 144 chunky pixels on a canvas: a ball jumps by itself each time it comes down on a platform, and only its way sideways is steered; going out at one edge brings it back in at the other.
   Touch: a finger dragging on the field moves the ball without a jump (it goes as far as the finger goes); the strip under the field sends it to the spot that is touched (the short way round) and the two
   arrow buttons move it while held. Keys: the arrows (or A and D). Green platforms stay, blue ones slide, amber ones (with a coil under them) throw the ball high, and grey ones give way after one bounce.
   Faint lines mark every 100 points and a dashed amber line marks the best height so far. Three levels; the highest score is kept, per level. The trail of the ball, the sparks and the sliding of the stars
   are left out while the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.bounce0..2 (highest score) and bouncel (the last choice) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.host.cv || !G.kit || !C || !C.bounce || !DC) return;
  var BN = C.bounce, K = G.kit, CV = G.host.cv;

  var LV = ['سهل', 'متوسط', 'صعب'];
  var COL = { field: '#181C24', star: '#2E3544', star2: '#3A4254', line: '#262C38', ball: '#4DD0E1', hi: '#B2EBF2', green: '#7BE0A1', blue: '#7FB2FF', amber: '#FFB74D', grey: '#7A8499', ground: '#262C38', ground2: '#3A4254', coil: '#C98625' };
  var TONES = {
    bounce: [[330, 0.025]], spring: [[392, 0.04], [587, 0.05], [880, 0.09]], crumble: [[196, 0.05], [147, 0.09]],
    over: [[330, 0.14], [262, 0.14], [196, 0.16], [147, 0.3]], rec: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]]
  };
  var PAL = {
    solid: { L: '#B5F0CC', M: '#7BE0A1', D: '#4C9E6E' },
    move: { L: '#BBD6FF', M: '#7FB2FF', D: '#4D7CC4' },
    spring: { L: '#FFE0A8', M: '#FFB74D', D: '#C98625' },
    crumble: { L: '#B8C0D0', M: '#7A8499', D: '#566075' }
  };
  var SPRITES = {
    solid: { rows: ['LLLLLLLLLLLLLLLLLL', 'MMMMMMMMMMMMMMMMMM', 'DDDDDDDDDDDDDDDDDD'], pal: PAL.solid },
    move: { rows: ['LLLLLLLLLLLLLLLLLL', 'MMDMMMDMMMDMMMDMMM', 'DDDDDDDDDDDDDDDDDD'], pal: PAL.move },
    spring: { rows: ['LLLLLLLLLLLLLLLLLL', 'MMMMMMMMMMMMMMMMMM', 'DDDDDDDDDDDDDDDDDD', '.....MMMMMMM......', '......DDDDDDD.....', '.....MMMMMMM......', '......DDDDDDD.....'], pal: PAL.spring },
    crumble: { rows: ['LLLLLLLLLLLLLLLLLL', 'MMMMMM.MMMMM.MMMMM', 'DDDDD.DDDDDDDD.DDD'], pal: PAL.crumble }
  };
  var BALL = { rows: ['..ccc..', '.hhccc.', 'chccccc', 'ccccccd', 'cccccdd', '.ccddd.', '..ddd..'], pal: { c: '#4DD0E1', h: '#B2EBF2', d: '#2FA3B4' } };
  var PUFF = { solid: [COL.green, 4, 30, 0.22], move: [COL.blue, 4, 30, 0.22], spring: [COL.amber, 10, 60, 0.35], crumble: [COL.grey, 9, 45, 0.35], floor: [COL.ground2, 4, 30, 0.22] };

  function bestKey(l) { return 'bounce' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }

  function preview() {
    var s = '<rect width="64" height="48" fill="' + COL.field + '"/>', i;
    for (i = 0; i < 8; i++) s += '<rect x="' + ((i * 19) % 61 + 1) + '" y="' + ((i * 13) % 42 + 1) + '" width="1" height="1" fill="' + COL.star + '"/>';
    s += '<rect x="4" y="40" width="18" height="3" fill="' + COL.green + '"/>' +
      '<rect x="42" y="31" width="18" height="3" fill="' + COL.blue + '"/>' +
      '<rect x="40" y="12" width="18" height="3" fill="' + COL.grey + '" opacity=".7"/>' +
      '<rect x="14" y="22" width="18" height="3" fill="' + COL.amber + '"/><rect x="19" y="25" width="7" height="1" fill="' + COL.amber + '"/><rect x="20" y="26" width="7" height="1" fill="' + COL.coil + '"/><rect x="19" y="27" width="7" height="1" fill="' + COL.amber + '"/><rect x="20" y="28" width="7" height="1" fill="' + COL.coil + '"/>' +
      '<circle cx="23" cy="5" r="1.5" fill="' + COL.ball + '" opacity=".2"/><circle cx="23" cy="10" r="2.5" fill="' + COL.ball + '" opacity=".4"/>' +
      '<circle cx="23" cy="17" r="4" fill="' + COL.ball + '"/><rect x="20" y="14" width="2" height="1" fill="' + COL.hi + '"/><rect x="20" y="15" width="1" height="1" fill="' + COL.hi + '"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function controls() {
    return '<button type="button" class="gmv-k gmv-hl" data-gmv-a="mv" data-gmv-h="-1" aria-label="يسار">' + K.svg(K.PATH.l, 30) + '</button>' +
      '<div class="gmv-strip" aria-hidden="true"><i class="gmv-thumb gmd-th"></i></div>' +
      '<button type="button" class="gmv-k gmv-hr" data-gmv-a="mv" data-gmv-h="1" aria-label="يمين">' + K.svg(K.PATH.r, 30) + '</button>';
  }
  function hud() { return [{ k: 's', label: 'الارتفاع' }, { k: 'b', label: 'الأفضل' }]; }

  /* the stars of the field: fixed places (no random), three depths; they slide down slowly as the view climbs */
  var STARS = (function () {
    var out = [], i, a = 11;
    for (i = 0; i < 24; i++) { a = (a * 73 + 41) % 997; out.push({ x: a % BN.W, y: (a * 7) % BN.H, k: i % 3 === 0 ? 0.12 : i % 3 === 1 ? 0.2 : 0.3, c: i % 3 === 2 ? COL.star2 : COL.star }); }
    return out;
  })();
  var BASE = BN.FLOOR + BN.R, MARK = 100 * BN.PTS;

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), level = sel.level === 0 || sel.level === 2 ? sel.level : 1, s = BN.create(seed, level), c = CV.make(h, cv, BN.W, BN.H, COL.field);
    var best0 = h.best(bestKey(level)), endIn = 0, trail = [], spr = {}, ballSpr, k, sl;
    for (k in SPRITES) if (SPRITES.hasOwnProperty(k)) spr[k] = c.sprite(SPRITES[k].rows, SPRITES[k].pal);
    ballSpr = c.sprite(BALL.rows, BALL.pal);
    sl = CV.slide(h, c, { get: function () { return s.x; }, nudge: function (d) { s.x = (s.x + d * 8 + BN.W) % BN.W; } });

    function sy(y) { return BN.H - (y - s.cam); }
    function showHud() { h.setHud('s', s.score); h.setHud('b', Math.max(best0, s.score)); }
    function dashes(y, col, a) { var x; for (x = 0; x < BN.W; x += 6) c.rect(x, y, 3, 1, col, a); }
    function ball(x, y) { c.draw(ballSpr, Math.round(x) - 3, Math.round(y) - 4); }
    function paint() {
      var g = c.g, i, p, y, d, a, n, bx, by, q;
      if (!g) return;
      c.clear();
      for (i = 0; i < STARS.length; i++) c.rect(STARS[i].x, h.rm() ? STARS[i].y : (STARS[i].y + s.cam * STARS[i].k) % BN.H, 1, 1, STARS[i].c);
      /* a faint line at every 100 points, and the best so far */
      for (n = Math.max(1, Math.ceil((s.cam - BASE) / MARK)); BASE + n * MARK < s.cam + BN.H + 8; n++) {
        y = sy(BASE + n * MARK);
        dashes(y, COL.line, 1);
        c.num(n * 100, 2, y - 6, COL.star2, 1);
      }
      if (best0 > 0) {
        y = sy(BASE + best0 * BN.PTS);
        if (y > -8 && y < BN.H + 2) { dashes(y, COL.amber, 0.7); c.num(best0, 2, y - 6, COL.amber, 1, 0.85); }
      }
      for (i = 0; i < s.plats.length; i++) {
        p = s.plats[i];
        y = sy(p.y);
        if (y > BN.H + 8 || y < -10) continue;
        if (p.k === 'floor') { c.rect(0, y, BN.W, BN.H - y + 2, COL.ground); c.rect(0, y, BN.W, 1, COL.ground2); continue; }
        if (p.broken) {
          d = Math.min(6, -p.vy * 0.05); a = Math.max(0, 1 + p.vy / 160);
          c.rect(p.x - p.w / 2 - d, y, 8, 3, COL.grey, a); c.rect(p.x + 1 + d, y, 8, 3, COL.grey, a);
          continue;
        }
        c.draw(spr[p.k], p.x - p.w / 2, y);
      }
      if (!h.rm()) for (i = 0; i < trail.length; i++) { q = trail[i]; c.rect(q.x - 1, sy(q.y) - 2, 3, 3, COL.ball, 0.1 + i * 0.06); }
      bx = s.x; by = sy(s.y);
      ball(bx, by);
      if (bx < 4) ball(bx + BN.W, by);
      else if (bx > BN.W - 4) ball(bx - BN.W, by);
      c.paintFx();
      sl.thumb(s.x);
    }

    function events() {
      var ev = s.ev.splice(0, s.ev.length), i, tone = '', rank = ['bounce', 'crumble', 'spring', 'over'], r, land = false, pf;
      for (i = 0; i < ev.length; i++) {
        r = rank.indexOf(ev[i]);
        if (r >= 0 && (tone === '' || r > rank.indexOf(tone))) tone = ev[i];
        if (ev[i] === 'bounce' || ev[i] === 'spring') land = true;
      }
      if (land && s.hit) {
        pf = PUFF[s.hit.k] || PUFF.solid;
        c.burst(s.hit.x, sy(s.hit.y), pf[1], pf[0], pf[2], pf[3]);
      }
      if (tone) h.tone(TONES[tone]);
      if (s.over && !endIn) endIn = h.rm() ? 0.3 : 0.6;
    }
    function done() {
      var rec = s.score > 0 && h.setBest(bestKey(level), s.score);
      paint(); showHud();
      if (rec) h.tone(TONES.rec);
      h.finish({ title: 'انتهت اللعبة', rows: [['الارتفاع', s.score], ['الأفضل', Math.max(best0, s.score)]], note: rec ? 'رقم قياسي جديد' : '', say: 'انتهت اللعبة. الارتفاع ' + s.score + (rec ? '. رقم قياسي جديد' : '') });
    }
    function update(dt) {
      var a;
      if (endIn > 0) { endIn -= dt; c.fx(dt); if (endIn <= 0) done(); return; }
      a = sl.aim();
      /* a place to go to is taken the short way round, so that a finger dragged past an edge brings the ball in at the other side */
      if (a !== null && a === a) a = s.x + BN.wrapd(a - s.x);
      BN.step(s, dt, { aim: a, dir: sl.dir() });
      if (!h.rm()) { trail.push({ x: s.x, y: s.y }); if (trail.length > 4) trail.shift(); }
      events();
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
    id: 'bounce', name: 'الكرة القافزة',
    blurb: 'كرة تقفز وحدها من منصة إلى أخرى نحو الأعلى، والتحريك يميناً ويساراً فقط. الكرة التي تخرج من جانب تعود من الجانب الآخر، وكل ارتفاع جديد يضيف نقاطاً.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أعلى ارتفاع ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'الكرة القافزة ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'الكرة القافزة جاهزة',
      how: 'السحب على الشاشة أو الأزرار أو مفاتيح الأسهم يحرّك الكرة يميناً ويساراً، وهي تقفز وحدها عند كل منصة. الخروج من جانب يعيد الكرة من الجانب الآخر. الخضراء ثابتة والزرقاء متحركة، والصفراء نابض يرفع عالياً، والرمادية تنكسر بعد قفزة واحدة. السقوط خارج أسفل الشاشة نهاية اللعبة.',
      picks: [{ k: 'level', pref: 'bouncel', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }] }]
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
