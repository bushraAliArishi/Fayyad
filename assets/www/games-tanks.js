/* games-tanks.js (1.23.0): «الدبابتان», the duel of two small tanks on hilly ground, on the shared screen of games-host.js (plain look). The rules are in games-tanks-core.js (GAMEC.tanks).
   A field of 160 x 128 chunky pixels: a tank on each side of the hills, one shot at a time. The player sets the barrel by dragging a finger on the field (the angle follows where the finger is, the power
   how far from the tank), or with the four small keys (a press that lasts repeats) or the arrow keys, and fires with the big key (Space or Enter). A shell flies under gravity and the wind, bites a round
   piece out of the ground where it bursts and hurts the tanks near it. Against the computer (three levels) the best result is the fewest shots in a win; two people can also play on the same screen.
   Sparks, the blinking of a hit tank and the bobbing arrow over the tank that is aiming are left out while the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.tanks0..2 (fewest shots in a win), tanksl and tanksm (the last choices) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.host.cv || !G.kit || !C || !C.tanks || !DC) return;
  var TK = C.tanks, K = G.kit, CV = G.host.cv;

  var CW = TK.W, CH = TK.H;      /* 160 x 128 */
  var REACH = 70;                /* how far from the tank a finger is (in game pixels) for full power */
  var LV = ['سهل', 'متوسط', 'صعب'];
  var COL = {
    field: '#181C24', star: '#262C38', ground: '#2E3544', crust: '#4A5366', rim: '#7A8499',
    you: '#4DD0E1', youHi: '#B2EBF2', youLo: '#2A8F9C', foe: '#FFB74D', foeHi: '#FFE0B2', foeLo: '#B87C1E',
    track: '#11141A', wreck: '#4A5366', shell: '#E8EAF0', fire: '#FFB74D', hot: '#FFF1C9', red: '#FF8A80', wind: '#7FB2FF', bar: '#262C38', white: '#E8EAF0'
  };
  var TONES = {
    turn: [[392, 0.03]], gone: [[330, 0.05], [247, 0.08]], fire: [[196, 0.04], [147, 0.1]], boom: [[110, 0.06], [82, 0.16]], hit: [[165, 0.06], [220, 0.06], [110, 0.18]],
    win: [[523, 0.08], [659, 0.08], [784, 0.16]], lose: [[330, 0.14], [262, 0.14], [196, 0.3]], draw: [[392, 0.12], [330, 0.2]], rec: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]]
  };
  var RANK = ['turn', 'gone', 'fire', 'boom', 'hit'];
  var KEYS = { ArrowUp: 'a+', KeyW: 'a+', ArrowDown: 'a-', KeyS: 'a-', ArrowRight: 'p+', KeyD: 'p+', ArrowLeft: 'p-', KeyA: 'p-' };

  function bestKey(l) { return 'tanks' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }
  function near(t, sel) { return !!(t && t.closest && t.closest(sel)); }
  function shotsText(n) { return n === 1 ? 'طلقة واحدة' : n === 2 ? 'طلقتان' : n + (n >= 3 && n <= 10 ? ' طلقات' : ' طلقة'); }

  function preview() {
    var s = '<rect width="64" height="48" fill="' + COL.field + '"/>' +
      '<polygon points="0,34 8,32 14,30 22,31 30,37 36,41 42,37 50,31 58,30 64,32 64,48 0,48" fill="' + COL.ground + '"/>' +
      '<polyline points="0,34 8,32 14,30 22,31 30,37 36,41 42,37 50,31 58,30 64,32" fill="none" stroke="' + COL.rim + '" stroke-width="1"/>' +
      '<rect x="7" y="28" width="9" height="2" fill="' + COL.track + '"/><rect x="8" y="25" width="7" height="3" fill="' + COL.you + '"/><rect x="10" y="23" width="3" height="2" fill="' + COL.you + '"/>' +
      '<line x1="12" y1="24" x2="18" y2="19" stroke="' + COL.youHi + '" stroke-width="1.4"/>' +
      '<rect x="48" y="28" width="9" height="2" fill="' + COL.track + '"/><rect x="49" y="25" width="7" height="3" fill="' + COL.foe + '"/><rect x="51" y="23" width="3" height="2" fill="' + COL.foe + '"/>' +
      '<line x1="52" y1="24" x2="46" y2="19" stroke="' + COL.foeHi + '" stroke-width="1.4"/>' +
      '<circle cx="23" cy="14" r="1" fill="' + COL.white + '" opacity=".7"/><circle cx="29" cy="11.5" r="1" fill="' + COL.white + '" opacity=".7"/><circle cx="35" cy="11.5" r="1" fill="' + COL.white + '" opacity=".7"/><circle cx="41" cy="14" r="1" fill="' + COL.white + '" opacity=".7"/>' +
      '<circle cx="46" cy="21" r="4" fill="' + COL.fire + '" opacity=".35"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function hud() { return [{ k: 't', label: 'الدور' }, { k: 'a', label: 'الزاوية' }, { k: 'p', label: 'القوة' }, { k: 'w', label: 'الريح' }]; }

  function stepKey(id, label, path, cap) {
    return '<button type="button" class="gmv-k gmv-tk" data-gmv-a="tk" data-gmv-s="' + id + '" aria-label="' + label + '">' + K.svg(path, 22) + '<span class="gmv-tkc">' + cap + '</span></button>';
  }
  function controls() {
    var minus = '<path d="M6 12h12"/>', plus = '<path d="M6 12h12M12 6v12"/>';
    return '<div class="gmv-tkp">' +
      stepKey('a-', 'تقليل الزاوية', minus, 'زاوية') + stepKey('a+', 'زيادة الزاوية', plus, 'زاوية') + stepKey('p-', 'تقليل القوة', minus, 'قوة') + stepKey('p+', 'زيادة القوة', plus, 'قوة') +
      '<button type="button" class="gmv-wide" data-gmv-a="fire">إطلاق</button></div>';
  }

  /* the still part of the picture: the dark sky with a few faint stars (drawn once for each size) */
  function sky(g, ps, w, hh) {
    var i, x, y;
    g.fillStyle = COL.field; g.fillRect(0, 0, w * ps, hh * ps);
    for (i = 0; i < 28; i++) {
      x = (i * 47 + 11) % w; y = 12 + (i * 29 + 7) % 46;
      g.fillStyle = COL.star; g.fillRect(x * ps, y * ps, ps, ps);
    }
  }

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), level = sel.level === 0 || sel.level === 2 ? sel.level : 1, two = sel.mode === 1;
    var s = TK.create(seed, level, two ? 'two' : 'cpu'), c = CV.make(h, cv, CW, CH, sky);
    var best0 = h.best(bestKey(level)), t = 0, endIn = 0, drag = null, held = null, trail = [], last = [null, null], tc = null, tps = 0, dirty = true, btns = h.root.querySelectorAll('.gmv-tkp button'), lastCan = null;

    function me() { return s.tanks[s.turn]; }
    function human() { return !s.over && s.phase === 'aim' && (two || s.turn === 0); }
    function turnText() { return two ? String(s.turn + 1) : s.turn === 0 ? 'لك' : 'للجهاز'; }
    function turnSay() { return two ? 'دور اللاعب ' + (s.turn + 1) : s.turn === 0 ? 'الدور لك' : 'الدور للجهاز'; }
    function windSay() { return s.wind === 0 ? 'لا ريح' : 'الريح ' + (s.wind > 0 ? 'يمين ' : 'يسار ') + Math.abs(s.wind); }

    function showHud() {
      var tk = me();
      h.setHud('t', turnText());
      h.setHud('a', Math.round(tk.ang));
      h.setHud('p', Math.round(tk.pow));
      h.setHud('w', Math.abs(s.wind));
    }
    /* the keys are only live while the player can use them */
    function sync() {
      var can = human(), i;
      if (can === lastCan) return;
      lastCan = can;
      for (i = 0; i < btns.length; i++) btns[i].disabled = !can;
    }

    function stepBy(id, n) {
      var tk = me(), d = (id.charAt(1) === '+' ? 1 : -1) * (n || 1);
      if (id.charAt(0) === 'a') TK.aim(s, s.turn, Math.round(tk.ang) + d);
      else TK.aim(s, s.turn, undefined, Math.round(tk.pow) + d);
    }
    function aimAt(x, y) {
      var tk = me(), dr = TK.dir(s.turn), ox = tk.x, oy = TK.surface(s, tk.x) - TK.TH + 1, dx = dr * (x - ox), dy = oy - y, len = Math.sqrt(dx * dx + dy * dy);
      if (len < 3) return;
      TK.aim(s, s.turn, Math.round(Math.atan2(dy, dx) * 180 / Math.PI), Math.round(len / REACH * TK.PMAX));
    }
    function fire() {
      if (!human()) return;
      if (TK.fire(s, s.turn)) { held = null; drag = null; }
    }
    function repeat(dt) {
      if (!held) return;
      if (!human()) { held = null; return; }
      held.t += dt;
      if (held.t < 0.35) return;
      held.r += dt;
      while (held.r >= 0.06) { held.r -= 0.06; stepBy(held.id, held.t > 1.8 ? 3 : 1); }
    }

    function line(x0, y0, x1, y1, col, a, every) {
      var n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), i;
      for (i = 0; i <= n; i++) if (!every || i % every === 0) c.rect(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, 1, 1, col, a);
    }

    /* the ground is drawn into its own picture and only drawn again when a burst has changed it */
    function bakeGround() {
      var ps = c.ps, x, y, tg;
      if (!tc) tc = DC.createElement('canvas');
      tc.width = CW * ps; tc.height = CH * ps; tg = tc.getContext('2d');
      for (x = 0; x < CW; x++) {
        y = s.g[x];
        tg.fillStyle = COL.ground; tg.fillRect(x * ps, y * ps, ps, (CH - y) * ps);
        tg.fillStyle = COL.crust; tg.fillRect(x * ps, y * ps, ps, 2 * ps);
        tg.fillStyle = COL.rim; tg.fillRect(x * ps, y * ps, ps, ps);
      }
      tps = ps; dirty = false;
    }
    function drawTank(k) {
      var tk = s.tanks[k], x = tk.x, gy = TK.surface(s, x), dead = tk.hp <= 0, m = TK.muzzle(s, k), body = k === 0 ? COL.you : COL.foe, hi = k === 0 ? COL.youHi : COL.foeHi, lo = k === 0 ? COL.youLo : COL.foeLo;
      if (dead) { body = COL.wreck; hi = COL.rim; lo = COL.track; }
      else if (s.phase === 'boom' && s.hurt[k] > 0 && !h.rm() && Math.floor(t * 12) % 2) { body = COL.white; hi = COL.white; }
      line(x, gy - 4, m.x, m.y, hi);
      c.rect(x - 4, gy - 2, 9, 2, COL.track);
      c.rect(x - 3, gy - 2, 1, 1, lo); c.rect(x - 1, gy - 2, 1, 1, lo); c.rect(x + 1, gy - 2, 1, 1, lo); c.rect(x + 3, gy - 2, 1, 1, lo);
      c.rect(x - 3, gy - 4, 7, 2, body); c.rect(x - 3, gy - 4, 7, 1, hi);
      c.rect(x - 1, gy - 5, 3, 1, body);
    }
    function drawBars() {
      var k, hp, w, col, x;
      for (k = 0; k < 2; k++) {
        hp = s.tanks[k].hp; w = Math.round(hp * 0.56); col = k === 0 ? COL.you : COL.foe;
        x = k === 0 ? 4 : CW - 4 - 56;
        c.rect(x, 3, 56, 3, COL.bar);
        if (w > 0) c.rect(k === 0 ? x : x + 56 - w, 3, w, 3, col);
        c.num(hp, k === 0 ? 4 : CW - 4 - c.numW(hp, 1), 8, col, 1);
      }
    }
    function drawWind() {
      var w = s.wind, len, dr, x0, x1, i;
      if (w === 0) { c.rect(CW / 2 - 1, 5, 3, 2, COL.wind, 0.5); return; }
      dr = w > 0 ? 1 : -1; len = Math.round(Math.abs(w) * 2.2) + 6; x0 = Math.round(CW / 2 - dr * len / 2); x1 = x0 + dr * len;
      c.rect(Math.min(x0, x1), 5, len, 2, COL.wind);
      for (i = 0; i < 4; i++) c.rect(dr > 0 ? x1 - 1 - i : x1 + i, 5 - i, 1, 2 + 2 * i, COL.wind);
    }
    function paint() {
      var g = c.g, k, tk, gy, b, p, r, a, bob;
      if (!g) return;
      c.clear();
      if (!tc || tps !== c.ps || dirty) bakeGround();
      g.drawImage(tc, 0, 0);
      for (k = 0; k < 2; k++) if (last[k]) {
        c.rect(last[k].x - 1, last[k].y, 3, 1, k === 0 ? COL.you : COL.foe, 0.55); c.rect(last[k].x, last[k].y - 1, 1, 3, k === 0 ? COL.you : COL.foe, 0.55);
      }
      drawTank(0); drawTank(1);
      if (s.phase === 'aim' && !s.over) {
        tk = me(); gy = TK.surface(s, tk.x); bob = h.rm() ? 0 : Math.round(Math.sin(t * 5));
        for (k = 0; k < 3; k++) c.rect(tk.x - 2 + k, gy - 14 + bob + k, 5 - 2 * k, 1, s.turn === 0 ? COL.you : COL.foe);
      }
      for (k = 0; k < trail.length; k++) c.rect(trail[k].x, trail[k].y, 1, 1, COL.shell, 0.12 + 0.5 * k / trail.length);
      if (s.shot) c.rect(s.shot.x - 1, s.shot.y - 1, 2, 2, COL.shell);
      b = s.boom;
      if (b) {
        p = Math.min(1, b.t / 0.3); a = 1 - b.t / TK.BOOM; r = TK.CRATER * (0.35 + 0.75 * p);
        c.disc(b.x, b.y, r, COL.fire, 0.55 * a); c.disc(b.x, b.y, r * 0.55, COL.hot, 0.8 * a);
        for (k = 0; k < 2; k++) if (s.hurt[k] > 0) {
          tk = s.tanks[k]; p = c.numW(s.hurt[k], 1);
          c.num(s.hurt[k], tk.x - Math.round(p / 2), TK.surface(s, tk.x) - 16 - Math.round(b.t * 14), COL.red, 1, Math.max(0.2, a));
        }
      }
      drawWind(); drawBars();
      c.paintFx();
      if (drag && human()) {
        tk = me(); gy = TK.surface(s, tk.x) - TK.TH + 1;
        line(tk.x, gy, drag.x, drag.y, COL.white, 0.3, 2);
        c.disc(drag.x, drag.y, 3, COL.white, 0.2);
      }
    }

    function events() {
      var ev = s.ev.splice(0, s.ev.length), i, k, tone = '', r, b = s.boom, m, dead;
      for (i = 0; i < ev.length; i++) {
        r = RANK.indexOf(ev[i]);
        if (r >= 0 && (tone === '' || r > RANK.indexOf(tone))) tone = ev[i];
        if (ev[i] === 'fire') { m = TK.muzzle(s, s.turn); c.burst(m.x, m.y, 5, COL.hot, 30, 0.2); }
        else if (ev[i] === 'boom' && b) {
          dirty = true; last[s.turn] = { x: b.x, y: b.y };
          c.burst(b.x, b.y, 14, COL.fire, 60, 0.5);
        } else if (ev[i] === 'hit') {
          for (k = 0; k < 2; k++) if (s.hurt[k] > 0) c.burst(s.tanks[k].x, TK.surface(s, s.tanks[k].x) - 3, 10, COL.red, 50, 0.5);
          h.say('إصابة. ' + (two ? 'صحة اللاعب 1 ' + s.tanks[0].hp + ' وصحة اللاعب 2 ' + s.tanks[1].hp : 'صحتك ' + s.tanks[0].hp + ' وصحة الجهاز ' + s.tanks[1].hp));
        } else if (ev[i] === 'gone') h.say('سقطت القذيفة خارج الميدان');
        else if (ev[i] === 'turn') h.say(turnSay() + '. ' + windSay());
        else if (ev[i] === 'over') {
          for (k = 0; k < 2; k++) if (s.tanks[k].hp <= 0) { dead = s.tanks[k]; c.burst(dead.x, TK.surface(s, dead.x) - 3, 24, COL.fire, 80, 0.8); }
        }
      }
      if (tone) h.tone(TONES[tone]);
    }

    function done() {
      var res = TK.result(s), shots = s.count[0], rec = false, title, rows, say;
      if (two) {
        title = res === 'win' ? 'فوز اللاعب 1' : res === 'lose' ? 'فوز اللاعب 2' : 'تعادل';
        rows = [['طلقات اللاعب 1', s.count[0]], ['طلقات اللاعب 2', s.count[1]]];
      } else {
        if (res === 'win') rec = h.setBest(bestKey(level), shots, true);
        title = res === 'win' ? 'فوز' : res === 'lose' ? 'خسارة' : 'تعادل';
        rows = [['الطلقات', shots], ['الصحة المتبقية', s.tanks[0].hp], ['الأفضل', (rec ? shots : best0) || '-']];
      }
      paint(); showHud();
      h.tone(rec ? TONES.rec : TONES[res === 'win' ? 'win' : res === 'lose' ? 'lose' : 'draw']);
      h.finish({ title: title, rows: rows, note: rec ? 'رقم قياسي جديد' : '', say: 'انتهت اللعبة. ' + title + '. ' + rows[0][0] + ' ' + rows[0][1] });
    }

    function update(dt) {
      t += dt;
      if (endIn > 0) { endIn -= dt; c.fx(dt); if (endIn <= 0) done(); return; }
      repeat(dt);
      TK.step(s, dt);
      if (s.shot) { trail.push({ x: s.shot.x, y: s.shot.y }); if (trail.length > 10) trail.shift(); } else if (trail.length) trail.length = 0;
      events();
      c.fx(dt); showHud(); sync();
      if (s.over && !endIn) endIn = h.rm() ? 0.3 : 0.9;
    }
    function fit() { c.fit(); }

    function pointer(type, e) {
      var el;
      if (type === 'down') {
        el = e.target && e.target.closest ? e.target.closest('[data-gmv-s]') : null;
        if (el) {
          if (human()) { held = { id: el.getAttribute('data-gmv-s'), pid: e.pointerId, t: 0, r: 0 }; stepBy(held.id, 1); }
          try { el.setPointerCapture(e.pointerId); } catch (x) { }
          e.preventDefault(); return;
        }
        if (near(e.target, '.gmv-fld') && human()) {
          drag = { pid: e.pointerId, x: c.x(e), y: c.y(e) }; aimAt(drag.x, drag.y);
          try { h.fld.setPointerCapture(e.pointerId); } catch (x) { }
          e.preventDefault();
        }
      } else if (type === 'move') {
        if (drag && drag.pid === e.pointerId) { drag.x = c.x(e); drag.y = c.y(e); if (human()) aimAt(drag.x, drag.y); }
      } else {
        if (held && held.pid === e.pointerId) held = null;
        if (drag && drag.pid === e.pointerId) drag = null;
      }
    }
    function key(e, down) {
      var k = e.code || e.key, id;
      /* Space and Enter on a button are that button's own click (the big key, pause, sound): the key does nothing more */
      if (k === 'Space' || k === 'Enter') {
        if (e.target && e.target.tagName === 'BUTTON') return false;
        if (down && !e.repeat) fire();
        return true;
      }
      id = KEYS[k];
      if (!id) return false;
      if (down && human()) stepBy(id, 1);
      return true;
    }
    /* a click on a key (a touch has already stepped on pointerdown; only a click that came from a key of the keyboard steps here) and the big key */
    function act(a, el, e) {
      if (a === 'fire') fire();
      else if (a === 'tk' && e.detail === 0 && human()) stepBy(el.getAttribute('data-gmv-s'), 1);
    }

    showHud(); sync();
    return {
      update: update, paint: paint, fit: fit, pointer: pointer, key: key, act: act,
      stop: function () { drag = null; held = null; }, state: function () { return s; }, view: function () { return { drag: drag, held: held, last: last, two: two, level: level }; }
    };
  }

  G.host.add({
    id: 'tanks', name: 'الدبابتان',
    blurb: 'مدفعان على أرض من تلال، لكل طلقة زاوية وقوة وللريح اتجاه يتغير بين الأدوار. القذيفة تحفر الأرض وتصيب ما حولها، واللعب ضد الجهاز أو بين شخصين.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أقل طلقات ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g), n = l < 0 ? 0 : g.b[bestKey(l)]; return 'دبابتان ' + shotsText(n); },
    ready: {
      title: 'الدبابتان جاهزتان',
      how: function (sel) {
        return (sel.mode === 1 ? 'اللاعبان بالتناوب على الشاشة نفسها. ' : '') + 'السحب على الميدان يحدد الزاوية والقوة، وزر الإطلاق يرسل القذيفة. الريح تدفعها، والفائز من تسقط دبابة خصمه.';
      },
      picks: [
        { k: 'mode', pref: 'tanksm', label: 'اللعب', def: 0, opts: [{ v: 0, t: 'ضد الجهاز' }, { v: 1, t: 'شخصان' }] },
        { k: 'level', pref: 'tanksl', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }], when: function (sel) { return sel.mode !== 1; } }
      ]
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
