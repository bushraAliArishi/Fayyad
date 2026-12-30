/* games-five.js (1.26.0): «خمسة في صف», five in a row on a board of 9 x 9, on the shared screen of games-host.js (plain look). The rules and the computer are in games-five-core.js (GAMEC.five).
   Two sides put one stone each in turn on an empty cell; five or more in a straight line (across, down or on a slant) win, a full board is a draw. The first side has full discs, the second side
   has rings, so the sides never depend on colour alone. Against the computer (three levels) the person plays the discs and moves first; with two people the sides take turns on the same screen.
   The computer waits a moment before it answers, and a tap while it waits is ignored. The fewest moves of a win against the computer is the best, kept per level.
   The cells are real buttons (touch, Tab and Enter work; the arrow keys move between cells, and only one cell is a tab stop), every cell has a name for a screen reader, the last stone is marked,
   the winning line is outlined, and a new stone grows into place unless the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.five0..2 (fewest moves), fivem (the last way of playing) and fivel (the last level) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.kit || !C || !C.five || !DC) return;
  var FV = C.five, K = G.kit, N = FV.N;

  var LV = ['سهل', 'متوسط', 'صعب'];
  var TONES = {
    a: [[520, 0.03]], b: [[392, 0.03]], win: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]],
    lose: [[330, 0.14], [262, 0.14], [196, 0.2]], draw: [[392, 0.1], [330, 0.1], [392, 0.1]]
  };
  var ARROW = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
  var MID = (N * N - 1) / 2;

  function bestKey(l) { return 'five' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }
  function levelOf(sel) { return sel.level === 0 || sel.level === 2 ? sel.level : 1; }
  function modeOf(sel) { return sel.mode === 1 ? 1 : 0; }
  function moves(n) { return n + (n >= 3 && n <= 10 ? ' حركات' : ' حركة'); }

  function preview() {
    var s = '<rect width="64" height="48" fill="#181C24"/><rect x="5" y="3" width="54" height="42" rx="3" fill="#1B2029" stroke="#262C38"/>', i, x, y;
    for (i = 0; i < 7; i++) s += '<path d="M' + (11 + i * 7) + ' 8V40" stroke="#2E3544" stroke-width="1"/>';
    for (i = 0; i < 5; i++) s += '<path d="M11 ' + (8 + i * 8) + 'H53" stroke="#2E3544" stroke-width="1"/>';
    s += '<path d="M18 40L46 8" stroke="#7BE0A1" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>';
    for (i = 0; i < 5; i++) { x = 18 + i * 7; y = 40 - i * 8; s += '<circle cx="' + x + '" cy="' + y + '" r="3.2" fill="#4DD0E1"/>'; }
    [[32, 32], [39, 32], [25, 16], [46, 24]].forEach(function (p) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.6" fill="none" stroke="#FFB74D" stroke-width="1.5"/>'; });
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() {
    var h = '', i;
    for (i = 0; i < N * N; i++) {
      h += '<button type="button" class="gfv-c" data-gmv-a="put" data-i="' + i + '" data-p="0" tabindex="' + (i === MID ? 0 : -1) + '" aria-label="صف ' + (Math.floor(i / N) + 1) + ' عمود ' + (i % N + 1) + '، فارغ"></button>';
    }
    return '<div class="gfv-grid" role="group" aria-label="اللوحة">' + h + '</div>';
  }
  function hud(sel) {
    var l = [{ k: 't', label: 'الدور' }, { k: 'mv', label: 'حركات' }];
    if (modeOf(sel) === 0) l.push({ k: 'bs', label: 'الأفضل' });
    return l;
  }

  function make(h, sel, seed) {
    var mode = modeOf(sel), level = levelOf(sel), s = FV.create(seed, level), grid = h.stg.querySelector('.gfv-grid'), cells = grid.querySelectorAll('.gfv-c');
    var wait = 0, endIn = 0, rov = MID;

    function name(p) { return p === 1 ? 'حجر ممتلئ' : 'حلقة'; }
    function label(i) {
      var p = s.cells[i];
      return 'صف ' + (Math.floor(i / N) + 1) + ' عمود ' + (i % N + 1) + '، ' + (p ? name(p) : 'فارغ') + (s.line.indexOf(i) >= 0 ? '، من الصف الرابح' : '');
    }
    function whose() {
      if (s.over) return '-';
      if (mode === 0) return s.turn === 1 ? 'دورك' : 'الحاسوب';
      return s.turn === 1 ? 'الممتلئ' : 'الحلقة';
    }
    function showHud() {
      h.setHud('t', whose(), true);
      h.setHud('mv', mode === 0 ? s.mv[1] : s.moves, true);
      if (mode === 0) h.setHud('bs', h.best(bestKey(level)) || '-');
    }
    function render() {
      var i, p, el;
      for (i = 0; i < cells.length; i++) {
        p = s.cells[i]; el = cells[i];
        el.setAttribute('data-p', p);
        el.setAttribute('aria-label', label(i));
        if (p) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
        if (i === s.last) el.setAttribute('data-last', '1'); else el.removeAttribute('data-last');
        if (s.line.indexOf(i) >= 0) el.setAttribute('data-win', '1'); else el.removeAttribute('data-win');
      }
    }
    /* the cell size comes from the room the field has; the board is drawn left to right whatever the page direction */
    function fit() {
      var f = h.fld, room = Math.min(f.clientWidth, f.clientHeight) - 8, t = Math.floor((room - 30) / N);
      t = Math.max(24, Math.min(64, t || 24));
      grid.style.setProperty('--t', t + 'px');
    }
    function setRov(i) { cells[rov].tabIndex = -1; rov = i; cells[rov].tabIndex = 0; }

    function place(i) {
      var p = s.turn;
      if (!FV.play(s, i)) return false;
      s.ev.length = 0;
      render();
      h.tone(p === 1 ? TONES.a : TONES.b);
      h.say(name(p) + ' في صف ' + (Math.floor(i / N) + 1) + ' عمود ' + (i % N + 1));
      if (s.over) endIn = h.rm() ? 0.35 : 0.9;
      else if (mode === 0 && s.turn === 2) wait = h.rm() ? 0.15 : 0.5;
      showHud();
      return true;
    }
    function done() {
      var w = s.winner, rec = false, title, rows, say;
      if (mode === 0) {
        if (w === 1) {
          rec = h.setBest(bestKey(level), FV.score(s), true);
          title = 'فوز'; rows = [['حركات', s.mv[1]], ['الأفضل', h.best(bestKey(level))]];
          say = 'فوز في ' + moves(s.mv[1]) + (rec ? '. رقم قياسي جديد' : '');
          h.tone(TONES.win);
        } else if (w === 2) {
          title = 'فوز الحاسوب'; rows = [['حركات', s.mv[1]]]; say = 'فوز الحاسوب'; h.tone(TONES.lose);
        } else {
          title = 'تعادل'; rows = [['حركات', s.mv[1]]]; say = 'تعادل'; h.tone(TONES.draw);
        }
      } else if (w) {
        title = w === 1 ? 'فوز الحجر الممتلئ' : 'فوز الحلقة'; rows = [['حركات', s.moves]]; say = title; h.tone(TONES.win);
      } else {
        title = 'تعادل'; rows = [['حركات', s.moves]]; say = 'تعادل'; h.tone(TONES.draw);
      }
      showHud();
      h.finish({ title: title, rows: rows, note: rec ? 'رقم قياسي جديد' : '', say: say });
    }
    function act(a, el) {
      if (a !== 'put' || s.over || endIn > 0 || wait > 0) return;
      if (mode === 0 && s.turn !== 1) return;
      place(+el.getAttribute('data-i'));
    }
    /* the computer answers after a short wait (the clock runs only while the game is played, so a pause holds it); after the last stone the end card waits a moment so the line can be seen */
    function update(dt) {
      var i;
      if (endIn > 0) { endIn -= dt; if (endIn <= 0) done(); return; }
      if (wait > 0) {
        wait -= dt;
        if (wait <= 0) { i = FV.ai(s, level); if (i >= 0) place(i); }
      }
    }
    function key(e, down) {
      if (!down) return false;
      var k = e.code || e.key, d, a = DC.activeElement, at, r, c;
      if (!Object.prototype.hasOwnProperty.call(ARROW, k)) return false;
      d = ARROW[k]; at = a && grid.contains(a) ? +a.getAttribute('data-i') : -1;
      if (at < 0) { cells[rov].focus(); return true; }
      r = Math.floor(at / N) + d[0]; c = at % N + d[1];
      if (r >= 0 && r < N && c >= 0 && c < N) { setRov(r * N + c); cells[rov].focus(); }
      return true;
    }
    grid.addEventListener('focusin', function (e) {
      var i = e.target && e.target.getAttribute ? e.target.getAttribute('data-i') : null;
      if (i !== null && +i !== rov) setRov(+i);
    });

    render(); showHud();
    return { update: update, paint: function () { }, fit: fit, pointer: null, key: key, act: act, stop: function () { }, state: function () { return s; } };
  }

  G.host.add({
    id: 'five', name: 'خمسة في صف',
    blurb: 'لوحة من تسع في تسع. يضع كل لاعب حجراً بدوره، ومن يكمل خمسة أحجار في صف واحد، أفقياً أو عمودياً أو مائلاً، يفوز. ضد الحاسوب بثلاثة مستويات، أو بين شخصين على الشاشة نفسها.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أقل حركات ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'خمسة في صف ' + moves(l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'خمسة في صف جاهزة',
      how: function (sel) {
        return (modeOf(sel) === 0 ? 'لمسة على خانة فارغة تضع حجراً ممتلئاً، ثم يلعب الحاسوب بالحلقات. ' : 'لمسة على خانة فارغة تضع حجراً، والدور بين اللاعبين: الحجر الممتلئ أولاً ثم الحلقة. ') +
          'من يكمل خمسة في صف، أفقياً أو عمودياً أو مائلاً، يفوز.' + (modeOf(sel) === 0 ? ' الأفضل فوز بأقل عدد من الحركات.' : '');
      },
      picks: [
        { k: 'mode', pref: 'fivem', label: 'اللعب', def: 0, opts: [{ v: 0, t: 'ضد الحاسوب' }, { v: 1, t: 'شخصان' }] },
        { k: 'level', pref: 'fivel', label: 'المستوى', def: 1, when: function (sel) { return modeOf(sel) === 0; }, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }] }
      ]
    },
    hud: hud, field: field, make: make
  });
})(typeof window !== 'undefined' ? window : this);
