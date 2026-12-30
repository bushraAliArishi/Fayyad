/* games-order.js (1.26.0): «ترتيب الأرقام», a sliding number puzzle on the shared screen of games-host.js (plain look). The rules are in games-order-core.js (GAMEC.order).
   Eight numbers on a board of 3 x 3, or fifteen on 4 x 4, with one place empty. A number next to the empty place slides into it, by a touch on the number or by an arrow key (the number moves the way
   the arrow points). The aim is 1, 2, 3 ... row after row from the top left, with the empty place last. A number that stands in its own place has a blue outline. The fewest slides of a win is the best,
   kept for each size. The numbers are real buttons (touch, Tab and Enter work; only the ones that can slide are tab stops), every number says where it stands for a screen reader, and a slide is a short
   glide unless the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.order0 and order1 (fewest slides) and orderz (the last size) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.kit || !C || !C.order || !DC) return;
  var OR = C.order, K = G.kit;

  var SIZE = ['8 أرقام', '15 رقماً'];
  var TONES = { slide: [[330, 0.02]], no: [[200, 0.05]], win: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]] };
  var ARROW = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

  function sizeOf(sel) { return sel.size === 1 ? 1 : 0; }
  function bestKey(l) { return 'order' + l; }
  function topSize(g) { return g.b.order1 ? 1 : g.b.order0 ? 0 : -1; }
  function moves(n) { return n + (n >= 3 && n <= 10 ? ' حركات' : ' حركة'); }

  function preview() {
    var s = '<rect width="64" height="48" fill="#181C24"/>', cells = [1, 2, 3, 4, 5, 6, 7, 0, 8], i, x, y;
    for (i = 0; i < 9; i++) {
      x = 6 + (i % 3) * 18; y = 4 + Math.floor(i / 3) * 14;
      if (!cells[i]) { s += '<rect x="' + x + '" y="' + y + '" width="16" height="12" rx="2.5" fill="#1B2029"/>'; continue; }
      s += '<rect x="' + x + '" y="' + y + '" width="16" height="12" rx="2.5" fill="#1E232D" stroke="' + (cells[i] === i + 1 ? '#5AB0FF' : '#3A4254') + '" stroke-width="1"/>';
      s += '<text x="' + (x + 8) + '" y="' + (y + 9.4) + '" text-anchor="middle" font-size="9" font-weight="700" fill="#E8EAF0" font-family="Handjet,sans-serif">' + cells[i] + '</text>';
    }
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  /* the empty places of the grid first, then the numbers on top of them; make() puts every one where it belongs */
  function field(sel) {
    var n = OR.SIZES[sizeOf(sel)], h = '', i;
    for (i = 0; i < n * n; i++) h += '<span class="gor-s" aria-hidden="true"></span>';
    for (i = 1; i < n * n; i++) h += '<button type="button" class="gor-t" data-gmv-a="tile" data-n="' + i + '" aria-label="الرقم ' + i + '">' + i + '</button>';
    return '<div class="gor-board" role="group" aria-label="الأرقام">' + h + '</div>';
  }
  function hud() { return [{ k: 'mv', label: 'حركات' }, { k: 'pl', label: 'في مكانها' }, { k: 'bs', label: 'الأفضل' }]; }

  function make(h, sel, seed) {
    var lv = sizeOf(sel), s = OR.create(seed, lv), n = s.n, total = n * n - 1, board = h.stg.querySelector('.gor-board');
    var tiles = board.querySelectorAll('.gor-t'), slots = board.querySelectorAll('.gor-s'), byNum = [], endIn = 0, moved = false, i;
    for (i = 0; i < tiles.length; i++) byNum[+tiles[i].getAttribute('data-n')] = tiles[i];
    for (i = 0; i < slots.length; i++) { slots[i].style.setProperty('--x', String(i % n)); slots[i].style.setProperty('--y', String(Math.floor(i / n))); }
    board.style.setProperty('--n', String(n));

    function showHud() {
      h.setHud('mv', s.moves, true);
      h.setHud('pl', OR.placed(s) + '/' + total, true);
      h.setHud('bs', h.best(bestKey(lv)) || '-');
    }
    /* every number goes to its place by two custom properties (column and row); a tile that can slide is a tab stop, the others are not */
    function render() {
      var p, v, el, can;
      for (p = 0; p < s.cells.length; p++) {
        v = s.cells[p];
        if (!v) continue;
        el = byNum[v];
        can = !s.won && OR.legal(s, p);
        el.style.setProperty('--x', String(p % n));
        el.style.setProperty('--y', String(Math.floor(p / n)));
        el.setAttribute('aria-label', 'الرقم ' + v + '، صف ' + (Math.floor(p / n) + 1) + ' عمود ' + (p % n + 1) + (v === p + 1 ? '، في مكانه' : ''));
        if (can) { el.removeAttribute('aria-disabled'); el.tabIndex = 0; } else { el.setAttribute('aria-disabled', 'true'); el.tabIndex = -1; }
        if (v === p + 1) el.setAttribute('data-ok', '1'); else el.removeAttribute('data-ok');
        if (s.won) el.setAttribute('data-win', '1');
      }
    }
    /* the size of one tile comes from the room the field has; the gliding is off while the size changes, and until the first slide */
    function fit() {
      var f = h.fld, room = Math.min(f.clientWidth, f.clientHeight) - 12, g = 6, t = Math.floor((room - 2 - (n + 1) * g) / n);
      t = Math.max(40, Math.min(96, t || 40));
      board.removeAttribute('data-anim');
      board.style.setProperty('--t', t + 'px');
      board.style.setProperty('--g', g + 'px');
      void board.offsetWidth;
      if (moved) board.setAttribute('data-anim', '1');
    }

    function slide(p) {
      var v = s.cells[p], b = s.cells.indexOf(0);
      if (!OR.move(s, p)) { h.tone(TONES.no); return false; }
      s.ev.length = 0;
      moved = true;
      board.setAttribute('data-anim', '1');
      render(); showHud();
      h.tone(TONES.slide);
      h.say('الرقم ' + v + '، صف ' + (Math.floor(b / n) + 1) + ' عمود ' + (b % n + 1) + '. في مكانها ' + OR.placed(s) + ' من ' + total);
      if (s.won) endIn = h.rm() ? 0.35 : 0.8;
      return true;
    }
    function done() {
      var rec = h.setBest(bestKey(lv), OR.score(s), true);
      h.tone(TONES.win);
      showHud();
      h.finish({ title: 'اكتمل الترتيب', rows: [['حركات', s.moves], ['الأفضل', h.best(bestKey(lv))]], note: rec ? 'رقم قياسي جديد' : '', say: 'اكتمل الترتيب في ' + moves(s.moves) + (rec ? '. رقم قياسي جديد' : '') });
    }
    function act(a, el) {
      if (a !== 'tile' || s.won || endIn > 0) return;
      slide(s.cells.indexOf(+el.getAttribute('data-n')));
    }
    function update(dt) {
      if (endIn > 0) { endIn -= dt; if (endIn <= 0) done(); }
    }
    function key(e, down) {
      var k = e.code || e.key, d, p;
      if (!down || e.ctrlKey || e.metaKey || e.altKey || !Object.prototype.hasOwnProperty.call(ARROW, k)) return false;
      if (s.won || endIn > 0) return true;
      d = ARROW[k];
      p = OR.dirTile(s, d[0], d[1]);
      if (p >= 0) slide(p); else h.tone(TONES.no);
      return true;
    }

    render(); showHud();
    return { update: update, paint: function () { }, fit: fit, pointer: null, key: key, act: act, stop: function () { }, state: function () { return s; } };
  }

  G.host.add({
    id: 'order', name: 'ترتيب الأرقام',
    blurb: 'ثمانية أرقام على لوحة من تسع خانات، أو خمسة عشر رقماً على لوحة من ست عشرة. خانة واحدة فارغة، والرقم المجاور لها ينزلق إليها. المطلوب ترتيب الأرقام تصاعدياً بأقل عدد من الحركات.',
    preview: preview,
    bestText: function (g) {
      var a = g.b.order0, b = g.b.order1, p = [];
      if (a) p.push(a + ' (' + SIZE[0] + ')');
      if (b) p.push(b + ' (' + SIZE[1] + ')');
      return p.length ? 'أقل حركات ' + p.join(' · ') : 'لم تُلعب بعد';
    },
    score: function (g) { var l = topSize(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topSize(g); return 'ترتيب الأرقام ' + moves(l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'ترتيب الأرقام جاهز',
      how: 'لمسة على رقم بجوار الخانة الفارغة تنزلق به إليها. المطلوب ترتيب الأرقام من الأصغر إلى الأكبر، صفاً بعد صف من الأعلى ومن اليسار إلى اليمين، مع بقاء الخانة الفارغة في الزاوية السفلية. أسهم لوحة المفاتيح تحرك الرقم في اتجاه السهم. الأفضل أقل عدد من الحركات.',
      picks: [
        { k: 'size', pref: 'orderz', label: 'الحجم', def: 0, opts: [{ v: 0, t: SIZE[0] }, { v: 1, t: SIZE[1] }] }
      ]
    },
    hud: hud, field: field, make: make
  });
})(typeof window !== 'undefined' ? window : this);
