/* games-soccer.js (1.23.0): «كرة قدم», a small football match seen from above, on the shared screen of games-host.js (plain look). The rules are in games-soccer-core.js (GAMEC.soccer).
   A pitch of 96 x 128 chunky pixels on a canvas: the person's round blue player at the bottom (it defends the lower goal), the computer's yellow one at the top and a ball. A finger lands anywhere on the pitch and drags:
   how far it goes from where it landed says which way and how fast the player runs (a floating stick; the arrow keys and W A S D do the same). The big button «ركلة» (or the keys Space and Enter) sends the ball away when it is
   within reach, and running into the ball pushes it too. A ball that goes over a goal line between the posts is a goal. Three levels for the computer's player and three lengths of match (60, 90 or 120 seconds); with the
   same number of goals at the end the next goal wins (up to 30 seconds more, then it is a draw). The sparks, the pulse of a kick and the blinking corner marks are left out while the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.soccer0..2 (the biggest win, in goals, for each level) and soccerl, soccert (the last choices) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.host.cv || !G.kit || !C || !C.soccer || !DC) return;
  var SC = C.soccer, K = G.kit, CV = G.host.cv, CW = SC.W, CH = SC.H;

  var LV = ['سهل', 'متوسط', 'صعب'], LEN = ['دقيقة', 'دقيقة ونصف', 'دقيقتان'];
  var COL = {
    out: '#11141A', grassA: '#1C222D', grassB: '#202734', line: '#3A4254', wall: '#4A5366', net: '#0E1218', netLine: '#262C38', post: '#E8EAF0', muted: '#8E98AA', shadow: '#0E1218',
    me: '#4DD0E1', meL: '#B2EBF2', meD: '#2A8F9C', foe: '#FFB74D', foeL: '#FFE0B2', foeD: '#B87C1E', ball: '#E8EAF0', ballD: '#B8C0D0', spot: '#5A6478'
  };
  var BALL = ['..ww..', '.wwww.', 'wwssww', 'wwssdw', '.wddd.', '..dd..'];
  var TONES = {
    go: [[523, 0.06], [784, 0.1]], kick: [[440, 0.04]], hit: [[262, 0.03]], wall: [[196, 0.03]], reset: [[330, 0.08]],
    goalMe: [[659, 0.08], [784, 0.08], [988, 0.16]], goalFoe: [[247, 0.12], [196, 0.22]], time: [[392, 0.12], [392, 0.12], [523, 0.3]], golden: [[587, 0.1], [784, 0.1], [587, 0.1], [784, 0.16]],
    win: [[523, 0.08], [659, 0.08], [784, 0.16]], lose: [[330, 0.14], [262, 0.14], [196, 0.3]], draw: [[392, 0.12], [330, 0.2]], rec: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]]
  };
  /* when several things happen in one frame only the strongest sound is played */
  var RANK = { wall: 1, hit: 2, kick: 3, reset: 4, go: 5, golden: 6, goal: 7, time: 8 };
  var REACH = SC.PR + SC.BR + SC.KREACH;

  function bestKey(l) { return 'soccer' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }
  function near(t, sel) { return !!(t && t.closest && t.closest(sel)); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function clock(s) { var t = Math.max(0, Math.ceil(s.left - 1e-9)); return Math.floor(t / 60) + ':' + pad(t % 60); }

  function preview() {
    var s = '<rect width="64" height="48" fill="' + COL.out + '"/>' +
      '<rect x="16" y="6" width="32" height="36" fill="' + COL.grassA + '"/><rect x="16" y="15" width="32" height="9" fill="' + COL.grassB + '"/><rect x="16" y="33" width="32" height="9" fill="' + COL.grassB + '"/>' +
      '<rect x="26" y="2" width="12" height="4" fill="' + COL.net + '"/><rect x="26" y="42" width="12" height="4" fill="' + COL.net + '"/>' +
      '<path d="M16 6H26V2M38 2V6H48M16 42H26V46M38 46V42H48" fill="none" stroke="' + COL.wall + '" stroke-width="1"/>' +
      '<path d="M16 24H48" fill="none" stroke="' + COL.line + '" stroke-width="1"/><circle cx="32" cy="24" r="5" fill="none" stroke="' + COL.line + '" stroke-width="1"/>' +
      '<circle cx="26" cy="13" r="3.4" fill="' + COL.foeD + '"/><circle cx="26" cy="13" r="2.7" fill="' + COL.foe + '"/><circle cx="25" cy="12" r="1.2" fill="' + COL.foeL + '"/>' +
      '<circle cx="33" cy="34" r="3.4" fill="' + COL.meD + '"/><circle cx="33" cy="34" r="2.7" fill="' + COL.me + '"/><circle cx="32" cy="33" r="1.2" fill="' + COL.meL + '"/>' +
      '<circle cx="37" cy="26" r="1.8" fill="' + COL.ball + '"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function controls() { return '<button type="button" class="gmv-wide" data-gmv-a="kick">ركلة</button>'; }
  function hud() { return [{ k: 'a', label: 'أنت' }, { k: 'b', label: 'الجهاز' }, { k: 't', label: 'الوقت' }]; }

  /* the pitch, drawn once for each size: the grass in stripes, the lines, the two nets and the walls the ball bounces off (the posts are where the rules put them) */
  function pitch(g, ps, w, hh) {
    var i, t, x, y, G0 = SC.GX0, G1 = SC.GX1, Y0 = SC.Y0, Y1 = SC.Y1;
    function R(x0, y0, w0, h0, col) { g.fillStyle = col; g.fillRect(x0 * ps, y0 * ps, w0 * ps, h0 * ps); }
    R(0, 0, w, hh, COL.out);
    for (i = 0; i < 8; i++) R(0, Y0 + i * 14, w, 14, i % 2 ? COL.grassB : COL.grassA);
    R(0, 64, w, 1, COL.line);
    for (i = 0; i < 96; i++) { t = i / 96 * 6.2832; R(Math.round(48 + Math.cos(t) * 12), Math.round(64 + Math.sin(t) * 12), 1, 1, COL.line); }
    R(47, 63, 2, 2, COL.line);
    R(24, Y0, 1, 16, COL.line); R(71, Y0, 1, 16, COL.line); R(24, Y0 + 16, 48, 1, COL.line);
    R(24, Y1 - 16, 1, 16, COL.line); R(71, Y1 - 16, 1, 16, COL.line); R(24, Y1 - 17, 48, 1, COL.line);
    R(G0, 0, G1 - G0, Y0, COL.net); R(G0, Y1, G1 - G0, hh - Y1, COL.net);
    for (x = G0 + 2; x < G1; x += 4) { R(x, 0, 1, Y0, COL.netLine); R(x, Y1, 1, hh - Y1, COL.netLine); }
    for (y = 2; y < Y0; y += 3) { R(G0, y, G1 - G0, 1, COL.netLine); R(G0, Y1 + y, G1 - G0, 1, COL.netLine); }
    R(0, Y0, 1, Y1 - Y0, COL.wall); R(w - 1, Y0, 1, Y1 - Y0, COL.wall);
    R(0, Y0 - 2, G0, 2, COL.wall); R(G1, Y0 - 2, w - G1, 2, COL.wall); R(0, Y1, G0, 2, COL.wall); R(G1, Y1, w - G1, 2, COL.wall);
    R(G0 - 2, 0, 2, Y0, COL.wall); R(G1, 0, 2, Y0, COL.wall); R(G0, 0, G1 - G0, 1, COL.wall);
    R(G0 - 2, Y1, 2, hh - Y1, COL.wall); R(G1, Y1, 2, hh - Y1, COL.wall); R(G0, hh - 1, G1 - G0, 1, COL.wall);
    R(G0 + 1, Y0, G1 - G0 - 1, 1, COL.muted); R(G0 + 1, Y1 - 1, G1 - G0 - 1, 1, COL.muted);
    R(G0 - 1, Y0 - 1, 3, 3, COL.post); R(G1 - 1, Y0 - 1, 3, 3, COL.post); R(G0 - 1, Y1 - 1, 3, 3, COL.post); R(G1 - 1, Y1 - 1, 3, 3, COL.post);
  }

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), level = sel.level === 0 || sel.level === 2 ? sel.level : 1, secs = SC.TIMES[sel.time] || 90;
    var s = SC.create(seed, level, secs), c = CV.make(h, cv, CW, CH, pitch), jy = CV.joy(h, { reach: 48 });
    var best0 = h.best(bestKey(level)), endIn = 0, kickNext = false, flash = 0, fin = false;
    var ballSpr = c.sprite(BALL, { w: COL.ball, d: COL.ballD, s: COL.spot }), ballSh = c.sprite(BALL, { w: COL.shadow, d: COL.shadow, s: COL.shadow });

    function showHud() { h.setHud('a', s.goals[0], true); h.setHud('b', s.goals[1], true); h.setHud('t', s.golden && !s.over ? 'حاسم' : clock(s)); }
    function ring(x, y, r, col, a) {
      var i, n = Math.max(24, Math.round(r * 6)), t;
      for (i = 0; i < n; i++) { t = i / n * 6.2832; c.rect(x + Math.cos(t) * r, y + Math.sin(t) * r, 1, 1, col, a); }
    }
    function body(p, col, lite, dark, lit) {
      var x = Math.round(p.x), y = Math.round(p.y);
      c.disc(x + 1, y + 2, SC.PR, COL.shadow, 0.45);
      if (lit) c.disc(x, y, SC.PR + 1, lite);
      c.disc(x, y, SC.PR, dark);
      c.disc(x, y, SC.PR - 1, col);
      c.disc(x - 1, y - 1, 2, lite);
    }
    function mark(x, y, sx, sy) { c.rect(sx > 0 ? x : x - 5, y, 6, 1, COL.foe); c.rect(x, sy > 0 ? y : y - 5, 1, 6, COL.foe); }
    /* the score for a moment after a goal: the computer's number at the top, the person's at the bottom, each on its own half */
    function board() {
      var a = s.goals[0], b = s.goals[1], wa = c.numW(a, 3), wb = c.numW(b, 3);
      c.rect(48 - wb / 2 - 4, 36, wb + 8, 23, COL.out, 0.75); c.num(b, 48 - wb / 2, 40, COL.foe, 3);
      c.rect(48 - wa / 2 - 4, 73, wa + 8, 23, COL.out, 0.75); c.num(a, 48 - wa / 2, 77, COL.me, 3);
    }
    /* where the finger landed and where it is now, in pitch pixels */
    function stick() {
      var st = jy.stick(), v, bx, by;
      if (!st) return;
      v = jy.vec(); bx = c.x({ clientX: st.x0 }); by = c.y({ clientY: st.y0 });
      ring(bx, by, 8, COL.ball, 0.35);
      c.disc(bx + v.dx * 8, by + v.dy * 8, 3, COL.me, 0.7);
    }
    function paint() {
      var g = c.g, b = s.b, k, p, dx, dy, lit, bx, by;
      if (!g) return;
      c.clear();
      if (s.golden && (h.rm() || Math.floor(s.t * 3) % 2 === 0)) { mark(1, SC.Y0 + 1, 1, 1); mark(CW - 2, SC.Y0 + 1, -1, 1); mark(1, SC.Y1 - 2, 1, -1); mark(CW - 2, SC.Y1 - 2, -1, -1); }
      if (!h.rm()) for (k = 0; k < 2; k++) if (s.p[k].kd > 0) ring(s.p[k].x, s.p[k].y, REACH, k ? COL.foe : COL.me, Math.min(0.5, s.p[k].kd * 1.2));
      p = s.p[0]; dx = b.x - p.x; dy = b.y - p.y;
      lit = s.phase === 'play' && p.kd <= 0 && dx * dx + dy * dy <= REACH * REACH;
      body(s.p[1], COL.foe, COL.foeL, COL.foeD, false);
      body(p, COL.me, COL.meL, COL.meD, lit);
      bx = Math.round(b.x); by = Math.round(b.y);
      c.draw(ballSh, bx - 2, by - 2, 0.5);
      c.draw(ballSpr, bx - 3, by - 3);
      c.paintFx();
      if (flash > 0) board();
      stick();
    }

    function events() {
      var ev = s.ev.splice(0, s.ev.length), i, e, top = '', side = s.last;
      for (i = 0; i < ev.length; i++) {
        e = ev[i];
        if (e === 'kick') c.burst(s.b.x, s.b.y, 5, COL.ball, 45, 0.22);
        else if (e === 'hit') c.burst(s.b.x, s.b.y, 2, COL.muted, 30, 0.18);
        else if (e === 'wall') c.burst(s.b.x, s.b.y, 2, COL.wall, 30, 0.18);
        else if (e === 'goal') {
          flash = 1.15;
          c.burst(CW / 2, side === 0 ? 5 : CH - 5, 22, side === 0 ? COL.me : COL.foe, 70, 0.6);
          h.say((side === 0 ? 'هدف لك' : 'هدف للجهاز') + '. أنت ' + s.goals[0] + ' والجهاز ' + s.goals[1]);
        } else if (e === 'golden') h.say('تعادل. أول هدف يحسم المباراة');
        else if (e === 'time') h.say('انتهى الوقت');
        if ((RANK[e] || 0) > (RANK[top] || 0)) top = e;
      }
      if (top === 'goal') top = side === 0 ? 'goalMe' : 'goalFoe';
      if (top) h.tone(TONES[top]);
    }
    function done() {
      var res = SC.result(s), margin = SC.score(s), rec, top, rows, title;
      if (fin) return;
      fin = true;
      rec = margin > 0 && h.setBest(bestKey(level), margin);
      top = Math.max(best0, margin);
      title = res === 'win' ? 'فوز' : res === 'lose' ? 'خسارة' : 'تعادل';
      rows = [['أنت', s.goals[0]], ['الجهاز', s.goals[1]]];
      if (res === 'win') rows.push(['الفارق', margin]);
      if (top > 0) rows.push(['أكبر فوز', top]);
      paint(); showHud();
      h.tone(rec ? TONES.rec : TONES[res]);
      h.finish({ title: title, rows: rows, note: rec ? 'رقم قياسي جديد' : '', say: 'انتهت المباراة. ' + title + '. أنت ' + s.goals[0] + ' والجهاز ' + s.goals[1] + (rec ? '. رقم قياسي جديد' : '') });
    }
    function update(dt) {
      var v;
      if (fin) return;
      flash = Math.max(0, flash - dt);
      if (endIn > 0) { endIn -= dt; c.fx(dt); if (endIn <= 0) done(); return; }
      v = jy.vec();
      SC.step(s, dt, { dx: v.dx, dy: v.dy, kick: kickNext });
      kickNext = false;
      events();
      c.fx(dt); showHud();
      if (s.over && !endIn) endIn = h.rm() ? 0.3 : 1.1;
    }
    function fit() { c.fit(); }

    /* the big button and the finger on the pitch: a press on the button kicks at once; the rest of the touches belong to the stick */
    function pointer(type, e) {
      var el = type === 'down' && e.target && e.target.closest ? e.target.closest('[data-gmv-a="kick"]') : null;
      if (el) { kickNext = true; try { el.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); return; }
      jy.pointer(type, e);
    }
    function key(e, down) {
      var k = e.code || e.key;
      if (k === 'Space' || k === 'Enter' || k === 'KeyX' || k === 'KeyJ') {
        /* Space and Enter on a button are that button's own click */
        if ((k === 'Space' || k === 'Enter') && near(e.target, 'button')) return false;
        if (down && !e.repeat) kickNext = true;
        return true;
      }
      return jy.key(e, down);
    }
    /* a click that came from a key on the big button (a touch has already kicked on pointerdown) */
    function act(a, el, e) { if (a === 'kick' && e && e.detail === 0) kickNext = true; }

    showHud();
    return {
      update: update, paint: paint, fit: fit, pointer: pointer, key: key, act: act,
      stop: function () { jy.stop(); kickNext = false; },
      state: function () { return s; },
      view: function () { return { a: s.goals[0], b: s.goals[1], left: s.left, phase: s.phase, golden: s.golden, over: s.over, flash: flash, kick: kickNext, level: level, secs: secs }; }
    };
  }

  G.host.add({
    id: 'soccer', name: 'كرة قدم',
    blurb: 'مباراة كرة قدم صغيرة تُرى من الأعلى: لاعب أزرق ضد لاعب أصفر يحركه الجهاز. السحب يحرك اللاعب وزر الركلة يرسل الكرة. ثلاثة مستويات وثلاث مدد.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أكبر فوز بفارق ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'كرة قدم ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'المباراة جاهزة',
      how: 'سحب الإصبع على الملعب يحرك اللاعب الأزرق، وزر الركلة يرسل الكرة بقوة. التسجيل في المرمى الأعلى والدفاع عن الأسفل. الأكثر أهدافاً عند انتهاء الوقت يفوز، وعند التعادل يحسم أول هدف.',
      picks: [
        { k: 'level', pref: 'soccerl', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }] },
        { k: 'time', pref: 'soccert', label: 'مدة المباراة', def: 1, opts: [{ v: 0, t: LEN[0] }, { v: 1, t: LEN[1] }, { v: 2, t: LEN[2] }] }
      ]
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
