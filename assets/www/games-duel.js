/* games-duel.js (1.23.0): «مضربان», the paddle duel, on the shared screen of games-host.js (plain look). The rules are in games-duel-core.js (GAMEC.duel).
   A court of 128 x 176 chunky pixels on a canvas: your bar at the bottom, the computer's bar (or a second person's) at the top, one square ball. The first to 7 wins.
   Touch: a finger dragging on the field moves the bar without jumping (the bar goes as far as the finger goes); in the two-person mode the top half of the field is the top bar and the
   bottom half the bottom bar, so two fingers can play at once. The strip under the field moves your bar to the spot you touch and the two arrow keys move it while held.
   Keys: the arrows (and A, D for the top bar in the two-person mode). Three levels against the computer; the longest run of wins in a row against it is kept, per level.
   Reads and changes nothing of the budget; keeps only D.gm.b.duel0..2 (best runs) and duelm, duell (the last choices) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.kit || !C || !C.duel || !DC) return;
  var DU = C.duel, K = G.kit;

  var LV = ['سهل', 'متوسط', 'صعب'];
  var COL = { field: '#181C24', line: '#262C38', you: '#4DD0E1', cpu: '#7A8499', two: '#FFB74D', ball: '#FFFFFF' };
  var TONES = {
    serve: [[440, 0.03]], wall: [[196, 0.03]], hit: [[330, 0.04]],
    win: [[523, 0.07], [784, 0.1]], lose: [[262, 0.12], [196, 0.16]],
    over: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]], lost: [[392, 0.14], [330, 0.14], [262, 0.16], [196, 0.3]]
  };
  /* the streak of wins against the computer lives while the screen is open (and while the choice stays the same) */
  var mem = { root: null, key: '', streak: 0 };

  function bestKey(l) { return 'duel' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }

  function preview() {
    var s = '<rect width="64" height="48" fill="' + COL.field + '"/>', x;
    for (x = 2; x < 64; x += 8) s += '<rect x="' + x + '" y="23" width="4" height="2" fill="' + COL.line + '"/>';
    s += '<rect x="20" y="5" width="18" height="3" fill="' + COL.cpu + '"/><rect x="30" y="40" width="18" height="3" fill="' + COL.you + '"/>' +
      '<rect x="41" y="13" width="3" height="3" fill="#FFFFFF" opacity=".16"/><rect x="39" y="18" width="3" height="3" fill="#FFFFFF" opacity=".3"/><rect x="36" y="22" width="4" height="4" fill="#FFFFFF"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function controls() {
    return '<button type="button" class="gmv-k gmv-hl" data-gmv-a="mv" data-gmv-h="-1" aria-label="يسار">' + K.svg(K.PATH.l, 30) + '</button>' +
      '<div class="gmv-strip" aria-hidden="true"><i class="gmv-thumb gmd-th"></i></div>' +
      '<button type="button" class="gmv-k gmv-hr" data-gmv-a="mv" data-gmv-h="1" aria-label="يمين">' + K.svg(K.PATH.r, 30) + '</button>';
  }
  function hud(sel) {
    return sel.mode === 1 ? [{ k: 'b', label: 'فوق' }, { k: 'a', label: 'تحت' }] : [{ k: 'b', label: 'الجهاز' }, { k: 'a', label: 'أنت' }, { k: 'st', label: 'سلسلة الفوز' }];
  }

  /* the pixels of a ring (so that it is drawn in chunky squares like everything else) */
  function ringPixels(cx, cy, r) {
    var seen = {}, out = [], a, x, y, k;
    for (a = 0; a < 6.2832; a += 0.02) {
      x = Math.round(cx + Math.cos(a) * r); y = Math.round(cy + Math.sin(a) * r); k = x + ':' + y;
      if (!seen[k]) { seen[k] = 1; out.push([x, y]); }
    }
    return out;
  }
  function bakeBg(ps) {
    var cv = DC.createElement('canvas'), g, i, p;
    cv.width = DU.W * ps; cv.height = DU.H * ps; g = cv.getContext('2d');
    g.fillStyle = COL.field; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = COL.line;
    for (i = 2; i < DU.W; i += 8) g.fillRect(i * ps, (DU.H / 2 - 1) * ps, 4 * ps, 2 * ps);
    p = ringPixels(DU.W / 2, DU.H / 2, 14);
    for (i = 0; i < p.length; i++) g.fillRect(p[i][0] * ps, p[i][1] * ps, ps, ps);
    return cv;
  }

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), fld = h.fld, strip = h.root.querySelector('.gmv-strip'), thumb = h.root.querySelector('.gmd-th');
    var mode = sel.mode === 1 ? 'two' : 'cpu', level = sel.level === 0 || sel.level === 2 ? sel.level : 1;
    var s = DU.create(seed, mode, level), inp = { aimA: null, dirA: 0, aimB: null, dirB: 0 };
    var cx = null, ps = 0, bg = null, drags = {}, btnDir = 0, kL = 0, kR = 0, kL2 = 0, kR2 = 0, trail = [], parts = [], px = DU.W / 2, py = DU.H / 2, t = 0;
    var mkey = mode + ':' + level;
    if (mem.root !== h.root || mem.key !== mkey) { mem.root = h.root; mem.key = mkey; mem.streak = 0; }

    function showHud() {
      h.setHud('a', s.pa, true); h.setHud('b', s.pb, true);
      if (mode === 'cpu') h.setHud('st', mem.streak);
    }
    function fit() {
      var dpr = W.devicePixelRatio || 1, w = fld.clientWidth - 16, hh = fld.clientHeight - 16, k;
      k = Math.floor(Math.min(w * dpr / DU.W, hh * dpr / DU.H));
      k = Math.max(1, Math.min(10, k || 1));
      if (k !== ps || !bg) {
        ps = k; cv.width = DU.W * ps; cv.height = DU.H * ps;
        cx = cv.getContext('2d'); cx.imageSmoothingEnabled = false;
        bg = bakeBg(ps);
      }
      cv.style.width = (DU.W * ps / dpr) + 'px'; cv.style.height = (DU.H * ps / dpr) + 'px';
    }
    function bar(g, p, col) { g.fillStyle = col; g.fillRect(Math.round(p.x) * ps, Math.round(p.y) * ps, p.w * ps, p.h * ps); }
    function paint() {
      if (!cx || !bg) return;
      var g = cx, b = s.ball, i, q, r = Math.round(b.r * 2);
      g.globalAlpha = 1; g.drawImage(bg, 0, 0);
      bar(g, s.b, mode === 'two' ? COL.two : COL.cpu);
      bar(g, s.a, COL.you);
      g.fillStyle = COL.ball;
      for (i = 0; i < trail.length; i++) {
        g.globalAlpha = 0.07 + 0.07 * i;
        g.fillRect(Math.round(trail[i][0] - b.r) * ps, Math.round(trail[i][1] - b.r) * ps, r * ps, r * ps);
      }
      g.globalAlpha = s.serve.t > 0 && !h.rm() ? 0.55 : 1;
      g.fillRect(Math.round(b.x - b.r) * ps, Math.round(b.y - b.r) * ps, r * ps, r * ps);
      for (i = 0; i < parts.length; i++) {
        q = parts[i]; g.globalAlpha = Math.max(0, 1 - q.t / q.life); g.fillStyle = q.c;
        g.fillRect(Math.round(q.x) * ps, Math.round(q.y) * ps, 2 * ps, 2 * ps);
      }
      g.globalAlpha = 1;
      if (thumb) thumb.style.left = ((s.a.x + s.a.w / 2) / DU.W * 100) + '%';
    }
    function burst(x, y, n, col) {
      if (h.rm()) return;
      var i, a;
      for (i = 0; i < n && parts.length < 60; i++) {
        a = Math.random() * 6.2832;
        parts.push({ x: x, y: y, vx: Math.cos(a) * 40 * (0.4 + Math.random() * 0.6), vy: Math.sin(a) * 40 * (0.4 + Math.random() * 0.6), t: 0, life: 0.3 + Math.random() * 0.25, c: col });
      }
    }
    function fx(dt) {
      var i, q;
      for (i = parts.length - 1; i >= 0; i--) {
        q = parts[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.t >= q.life) parts.splice(i, 1);
      }
      if (!h.rm()) { trail.push([s.ball.x, s.ball.y]); if (trail.length > 5) trail.shift(); } else trail = [];
    }
    function events() {
      var e = s.ev.splice(0, s.ev.length), i, k, b = s.ball;
      for (i = 0; i < e.length; i++) {
        k = e[i];
        if (k === 'hit') { h.tone(TONES.hit); burst(b.x, b.y, 4, b.y > DU.H / 2 ? COL.you : (mode === 'two' ? COL.two : COL.cpu)); }
        else if (k === 'wall') h.tone(TONES.wall);
        else if (k === 'serve') h.tone(TONES.serve);
        else if (k === 'point') {
          burst(px, py, 10, s.last === 'a' ? COL.you : (mode === 'two' ? COL.two : COL.cpu));
          if (mode === 'cpu') h.tone(s.last === 'a' ? TONES.win : TONES.lose);
          else h.tone(TONES.win);
          h.say(mode === 'cpu' ? 'أنت ' + s.pa + '، الجهاز ' + s.pb : 'فوق ' + s.pb + '، تحت ' + s.pa);
          trail = [];
        }
      }
    }
    function done() {
      var win = s.over === 'a', rec = false, res;
      parts = [];
      if (mode === 'cpu') {
        if (win) { mem.streak++; rec = h.setBest(bestKey(level), mem.streak); } else mem.streak = 0;
        h.tone(win ? TONES.over : TONES.lost);
        res = {
          title: win ? 'فوز' : 'خسارة', rows: [['أنت', s.pa], ['الجهاز', s.pb], ['سلسلة الفوز', mem.streak]], note: rec ? 'رقم قياسي جديد' : '',
          say: (win ? 'فوز. ' : 'خسارة. ') + s.pa + ' مقابل ' + s.pb + (rec ? '. رقم قياسي جديد' : '')
        };
      } else {
        h.tone(TONES.over);
        res = { title: win ? 'فوز السفلي' : 'فوز العلوي', rows: [['فوق', s.pb], ['تحت', s.pa]], note: '', say: (win ? 'فوز السفلي. ' : 'فوز العلوي. ') + 'فوق ' + s.pb + '، تحت ' + s.pa };
      }
      paint(); showHud();
      h.finish(res);
    }
    function update(dt) {
      inp.dirA = btnDir || (kR - kL); inp.dirB = kR2 - kL2;
      px = s.ball.x; py = s.ball.y;
      DU.step(s, dt, inp);
      t += dt;
      events(); fx(dt); showHud();
      if (s.over) done();
    }
    function gx(e) { var r = cv.getBoundingClientRect(); return r.width ? (e.clientX - r.left) * DU.W / r.width : DU.W / 2; }
    function gy(e) { var r = cv.getBoundingClientRect(); return r.height ? (e.clientY - r.top) * DU.H / r.height : DU.H / 2; }
    function stripX(e) { var r = strip.getBoundingClientRect(); return r.width ? (e.clientX - r.left) * DU.W / r.width : DU.W / 2; }
    function pointer(type, e) {
      var tg = e.target, el, d, side;
      if (type === 'down') {
        el = tg && tg.closest ? tg.closest('[data-gmv-h]') : null;
        if (el) { btnDir = +el.getAttribute('data-gmv-h'); try { el.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); return; }
        if (tg && tg.closest && tg.closest('.gmv-strip')) {
          inp.aimA = stripX(e); drags[e.pointerId] = { strip: true };
          try { strip.setPointerCapture(e.pointerId); } catch (x) { }
          e.preventDefault(); return;
        }
        if (tg && tg.closest && tg.closest('.gmv-fld')) {
          side = mode === 'two' && gy(e) < DU.H / 2 ? 'b' : 'a';
          drags[e.pointerId] = { side: side, x0: gx(e), p0: (side === 'a' ? s.a : s.b).x + DU.PADW / 2 };
          try { fld.setPointerCapture(e.pointerId); } catch (x) { }
          e.preventDefault();
        }
      } else if (type === 'move') {
        d = drags[e.pointerId];
        if (!d) return;
        if (d.strip) inp.aimA = stripX(e);
        else if (d.side === 'a') inp.aimA = d.p0 + (gx(e) - d.x0);
        else inp.aimB = d.p0 + (gx(e) - d.x0);
      } else {
        btnDir = 0;
        d = drags[e.pointerId];
        if (d) { if (d.strip || d.side === 'a') inp.aimA = null; else inp.aimB = null; delete drags[e.pointerId]; }
      }
    }
    var KEYS = { ArrowLeft: 'l', ArrowRight: 'r', KeyA: 'l2', KeyD: 'r2' };
    function key(e, down) {
      var k = KEYS[e.code || e.key], v = down ? 1 : 0;
      if (!k) return false;
      if (mode === 'two') { if (k === 'l') kL = v; else if (k === 'r') kR = v; else if (k === 'l2') kL2 = v; else kR2 = v; }
      else if (k === 'l' || k === 'l2') kL = v; else kR = v;
      return true;
    }
    /* a click on an arrow that came from a key on the button (a touch has already acted on pointerdown) */
    function act(a, el, e) {
      if (a !== 'mv' || e.detail !== 0) return;
      s.a.x = Math.max(0, Math.min(DU.W - s.a.w, s.a.x + (+el.getAttribute('data-gmv-h')) * 8));
    }
    function stop() { drags = {}; inp.aimA = null; inp.aimB = null; btnDir = 0; kL = kR = kL2 = kR2 = 0; }

    showHud();
    return { update: update, paint: paint, fit: fit, pointer: pointer, key: key, act: act, stop: stop, state: function () { return s; }, input: inp };
  }

  G.host.add({
    id: 'duel', name: 'مضربان',
    blurb: 'مضرب أمام مضرب: ضربة تنقل الكرة إلى نصف الخصم، وأول من يصل إلى 7 نقاط يفوز. ضد الجهاز بثلاثة مستويات أو بين لاعبين على شاشة واحدة.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أطول سلسلة فوز ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'مضربان سلسلة ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'مضربان جاهز',
      how: function (sel) {
        return sel.mode === 1
          ? 'النصف العلوي من الشاشة للمضرب العلوي والنصف السفلي للمضرب السفلي، بالسحب. أول من يصل إلى 7 نقاط يفوز.'
          : 'السحب على الشاشة أو الأزرار أو مفاتيح الأسهم يحرّك المضرب السفلي. أول من يصل إلى 7 نقاط يفوز.';
      },
      picks: [
        { k: 'mode', pref: 'duelm', label: 'الخصم', def: 0, opts: [{ v: 0, t: 'الجهاز' }, { v: 1, t: 'لاعب ثان' }] },
        { k: 'level', pref: 'duell', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }], when: function (sel) { return sel.mode !== 1; } }
      ]
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
