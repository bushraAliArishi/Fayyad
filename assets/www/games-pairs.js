/* games-pairs.js (1.23.0): «أزواج», the pairs game, on the shared screen of games-host.js (plain look). The rules are in games-pairs-core.js (GAMEC.pairs).
   Face-down cards in a grid (three sizes), every plain shape twice; two cards are turned in a move, a pair that matches stays up, one that does not turns back after a short look,
   and a tap during the look turns it back at once. The fewest moves is the best, kept per size.
   The cards are real buttons (the page's own touch, Tab and Enter work; the arrow keys move between cards), every card has a name for a screen reader, and the turn is a flip that stands
   still when the app's motion is off. The twelve shapes are drawn here as small SVG pictures in flat colours; the shape tells the pictures apart, never the colour alone.
   Reads and changes nothing of the budget; keeps only D.gm.b.pairs0..2 (fewest moves) and pairsz (the last size) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.kit || !C || !C.pairs || !DC) return;
  var P = C.pairs, K = G.kit;

  var SIZES = ['صغيرة', 'متوسطة', 'كبيرة'];
  var NAMES = ['دائرة', 'مربع', 'مثلث', 'معين', 'علامة زائد', 'علامة ضرب', 'نجمة', 'سداسي', 'حلقة', 'هلال', 'شريط', 'سهم'];
  var COLS = ['#4DD0E1', '#FFB74D', '#7BE0A1', '#FF8A80', '#7FB2FF', '#E8EAF0', '#FFE082', '#4DD0E1', '#FFB74D', '#7BE0A1', '#FF8A80', '#7FB2FF'];
  var SHAPES = [
    '<circle cx="12" cy="12" r="7.5" fill="@"/>',
    '<rect x="5" y="5" width="14" height="14" rx="1.5" fill="@"/>',
    '<path d="M12 4.5L20 19H4z" fill="@"/>',
    '<path d="M12 3.5L20.5 12L12 20.5L3.5 12z" fill="@"/>',
    '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z" fill="@"/>',
    '<path d="M6 6l12 12M18 6L6 18" stroke="@" stroke-width="3.6" stroke-linecap="round" fill="none"/>',
    '<path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z" fill="@"/>',
    '<path d="M12 3.5l7.4 4.25v8.5L12 20.5l-7.4-4.25v-8.5z" fill="@"/>',
    '<circle cx="12" cy="12" r="6.5" fill="none" stroke="@" stroke-width="3.4"/>',
    '<path d="M15.5 4.5A8.5 8.5 0 1 0 19.5 15 6.8 6.8 0 0 1 15.5 4.5z" fill="@"/>',
    '<rect x="3.5" y="9.5" width="17" height="5" rx="2.5" fill="@"/>',
    '<path d="M12 3.5L20 12h-5v8.5H9V12H4z" fill="@"/>'
  ];
  var TONES = { flip: [[520, 0.03]], match: [[660, 0.06], [880, 0.08]], miss: [[196, 0.1]], win: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]] };

  function bestKey(z) { return 'pairs' + z; }
  function topSize(g) { var z; for (z = 2; z >= 0; z--) if (g.b[bestKey(z)]) return z; return -1; }
  function sym(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + SHAPES[k].replace(/@/g, COLS[k]) + '</svg>'; }
  function sizeOf(sel) { return sel.size === 1 || sel.size === 2 ? sel.size : 0; }

  function preview() {
    var s = '<rect width="64" height="48" fill="#181C24"/>', r, c, x, y, back = '#222836', edge = '#2E3544';
    for (r = 0; r < 3; r++) for (c = 0; c < 4; c++) {
      x = 3.5 + c * 15; y = 3 + r * 15;
      if (r === 0 && c === 1) s += '<rect x="' + x + '" y="' + y + '" width="12" height="12" rx="2" fill="#1F2530" stroke="#FFFFFF" stroke-width="1"/><circle cx="' + (x + 6) + '" cy="' + (y + 6) + '" r="3.4" fill="#4DD0E1"/>';
      else if (r === 1 && c === 2) s += '<rect x="' + x + '" y="' + y + '" width="12" height="12" rx="2" fill="#1F2530" stroke="#FFFFFF" stroke-width="1"/><rect x="' + (x + 2.6) + '" y="' + (y + 2.6) + '" width="6.8" height="6.8" fill="#FFB74D"/>';
      else if ((r === 2 && c === 0) || (r === 2 && c === 3)) s += '<rect x="' + x + '" y="' + y + '" width="12" height="12" rx="2" fill="#1F2530" stroke="#7BE0A1" stroke-width="1.2"/><circle cx="' + (x + 6) + '" cy="' + (y + 6) + '" r="3.4" fill="#4DD0E1"/>';
      else s += '<rect x="' + x + '" y="' + y + '" width="12" height="12" rx="2" fill="' + back + '" stroke="' + edge + '" stroke-width="1"/><rect x="' + (x + 5) + '" y="' + (y + 5) + '" width="2" height="2" fill="#3A4254"/>';
    }
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field(sel) {
    var z = P.SIZES[sizeOf(sel)], n = z.cols * z.rows, i, h = '';
    for (i = 0; i < n; i++) {
      h += '<button type="button" class="gpr-t" data-gmv-a="flip" data-i="' + i + '" data-up="0" data-done="0" aria-label="بطاقة ' + (i + 1) + ' من ' + n + '، مغطاة">' +
        '<span class="gpr-in"><span class="gpr-bk"></span><span class="gpr-fr"></span></span></button>';
    }
    return '<div class="gpr-grid" style="--c:' + z.cols + '">' + h + '</div>';
  }
  function hud() { return [{ k: 'mv', label: 'حركات' }, { k: 'fd', label: 'أزواج' }, { k: 'bs', label: 'أفضل' }]; }

  var ARROW = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' };

  function make(h, sel, seed) {
    var size = sizeOf(sel), z = P.SIZES[size], s = P.create(seed, size), grid = h.stg.querySelector('.gpr-grid'), tiles = grid.querySelectorAll('.gpr-t');
    var filled = [], look = 0, endIn = 0, i;
    for (i = 0; i < tiles.length; i++) filled.push(false);

    function label(i) {
      var c = s.cards[i], n = s.cards.length;
      if (!c.up) return 'بطاقة ' + (i + 1) + ' من ' + n + '، مغطاة';
      return NAMES[c.k] + (c.done ? '، متطابقة' : '');
    }
    function showHud() {
      h.setHud('mv', s.moves, true); h.setHud('fd', s.found + '/' + s.n, true);
      h.setHud('bs', h.best(bestKey(size)) || '-');
    }
    function render() {
      var i, c, el;
      for (i = 0; i < tiles.length; i++) {
        c = s.cards[i]; el = tiles[i];
        if (c.up && !filled[i]) { el.querySelector('.gpr-fr').innerHTML = sym(c.k); filled[i] = true; }
        el.setAttribute('data-up', c.up ? '1' : '0');
        el.setAttribute('data-done', c.done ? '1' : '0');
        el.setAttribute('aria-label', label(i));
        if (c.done) { el.setAttribute('aria-disabled', 'true'); el.tabIndex = -1; } else { el.removeAttribute('aria-disabled'); el.tabIndex = 0; }
      }
    }
    function fit() {
      var f = h.fld, gap = 8, pad = 18, w = f.clientWidth - pad, hh = f.clientHeight - pad, t;
      t = Math.floor(Math.min((w - gap * (z.cols - 1)) / z.cols, (hh - gap * (z.rows - 1)) / z.rows));
      t = Math.max(36, Math.min(112, t || 36));
      grid.style.setProperty('--t', t + 'px');
    }
    function events(i) {
      var e = s.ev.splice(0, s.ev.length), k, n;
      for (n = 0; n < e.length; n++) {
        k = e[n];
        if (k === 'flip') { h.tone(TONES.flip); h.say(NAMES[s.cards[i].k]); }
        else if (k === 'match') { h.tone(TONES.match); h.say('تطابق، ' + s.found + ' من ' + s.n); }
        else if (k === 'miss') { h.tone(TONES.miss); look = 0; h.say('لا تطابق'); }
      }
    }
    function done() {
      var rec = h.setBest(bestKey(size), s.moves, true);
      h.tone(TONES.win);
      showHud();
      h.finish({
        title: 'اكتملت الأزواج', rows: [['حركات', s.moves], ['أفضل', h.best(bestKey(size))]], note: rec ? 'رقم قياسي جديد' : '',
        say: 'اكتملت الأزواج في ' + s.moves + ' حركة' + (rec ? '. رقم قياسي جديد' : '')
      });
    }
    function act(a, el) {
      if (a !== 'flip' || endIn > 0) return;
      var i = +el.getAttribute('data-i');
      P.flip(s, i);
      events(i); render(); showHud();
      if (s.over) endIn = h.rm() ? 0.25 : 0.65;
    }
    /* the look at a wrong pair ends by itself (the clock runs only while the game is played, so a pause holds it); after the last pair the end card waits a moment */
    function update(dt) {
      if (s.miss) {
        look += dt;
        if (look >= P.LOOK) { P.resolve(s); s.ev.length = 0; render(); }
      }
      if (endIn > 0) { endIn -= dt; if (endIn <= 0) done(); }
    }
    function key(e, down) {
      if (!down) return false;
      var d = ARROW[e.code || e.key], a = DC.activeElement, i = a && a.getAttribute ? a.getAttribute('data-i') : null, j;
      if (!d) return false;
      if (i === null || !grid.contains(a)) { tiles[0].focus(); return true; }
      j = +i + (d === 'l' ? -1 : d === 'r' ? 1 : d === 'u' ? -z.cols : z.cols);
      if (j >= 0 && j < tiles.length) tiles[j].focus();
      return true;
    }
    function stop() { }

    render(); showHud();
    return { update: update, paint: function () { }, fit: fit, pointer: null, key: key, act: act, stop: stop, state: function () { return s; } };
  }

  G.host.add({
    id: 'pairs', name: 'أزواج',
    blurb: 'بطاقات مقلوبة، وكل صورة تظهر على بطاقتين. تُقلب بطاقتان في كل حركة، والأفضل إيجاد كل الأزواج بأقل عدد من الحركات.',
    preview: preview,
    bestText: function (g) { var z = topSize(g); return z < 0 ? 'لم تُلعب بعد' : 'أقل حركات ' + g.b[bestKey(z)] + ' · ' + SIZES[z]; },
    score: function (g) { var z = topSize(g); return z < 0 ? 0 : g.b[bestKey(z)]; },
    sum: function (g) { var z = topSize(g), n = z < 0 ? 0 : g.b[bestKey(z)]; return 'أزواج ' + n + (n >= 3 && n <= 10 ? ' حركات' : ' حركة'); },
    ready: {
      title: 'أزواج جاهزة',
      how: 'لمسة على بطاقة تقلبها، وكل صورة تظهر مرتين. أقل عدد من الحركات هو الأفضل.',
      picks: [{ k: 'size', pref: 'pairsz', label: 'الحجم', def: 1, opts: [{ v: 0, t: SIZES[0] }, { v: 1, t: SIZES[1] }, { v: 2, t: SIZES[2] }] }]
    },
    hud: hud, field: field, make: make
  });
})(typeof window !== 'undefined' ? window : this);
