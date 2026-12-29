/* games-seeds.js (1.23.0): «المنقلة», the seed board game, on the shared screen of games-host.js (plain look). The rules are in games-seeds-core.js (GAMEC.seeds).
   Two rows of five pits with a store at each end; a touch on one of your pits sows its seeds one by one toward your store, and the seeds drop with a short pause so the move
   can be followed (at once when the app's motion is off). Against the computer in three levels, or two people on one screen.
   On a phone held upright the board stands on its end (two columns, yours on the left, your store at the bottom) so the pits are as big as the screen allows; held on its side
   it lies down (two rows). The same board turned a quarter turn: the sowing always goes the same way round.
   The pits are real buttons (Tab, Enter and the arrow keys work; the keys 1 to 5 play the pit in that place of your side), each one has a name with its seeds for a screen reader,
   and a pit that cannot be played says so. The biggest lead of a win over the computer is kept, per level.
   Reads and changes nothing of the budget; keeps only D.gm.b.seeds0..2 (biggest lead) and seedsm, seedsl, seedsk (the last choices) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.kit || !C || !C.seeds || !DC) return;
  var SD = C.seeds, K = G.kit;

  var LV = ['سهل', 'متوسط', 'صعب'];
  var TONES = {
    pick: [[330, 0.03]], drop: [[440, 0.02]], store: [[660, 0.05]], extra: [[784, 0.06], [988, 0.08]], cap: [[392, 0.06], [523, 0.07], [659, 0.1]],
    win: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]], lose: [[392, 0.14], [330, 0.14], [262, 0.16], [196, 0.3]]
  };
  var STEP = 0.15, POST = 0.4, CAP = 100;

  function bestKey(l) { return 'seeds' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }
  function many(n) { return n + (n >= 3 && n <= 10 ? ' بذور' : ' بذرة'); }
  function slotAt(who, col) { return who === 'a' ? col : 10 - col; }
  function colOf(slot) { return slot < 5 ? slot : 10 - slot; }
  /* the place of a slot in the grid: [row, column], lying down (two rows) or standing (two columns) */
  function cell(slot, stand) {
    if (slot === 5) return stand ? ['7', '1 / 3'] : ['1 / 3', '7'];
    if (slot === 11) return stand ? ['1', '1 / 3'] : ['1 / 3', '1'];
    if (slot < 5) return stand ? [String(slot + 2), '1'] : ['2', String(slot + 2)];
    return stand ? [String(12 - slot), '2'] : ['1', String(12 - slot)];
  }

  function preview() {
    var s = '<rect width="64" height="48" fill="#181C24"/>', i, x;
    s += '<rect x="3" y="10" width="7" height="28" rx="3.5" fill="#222836" stroke="#2E3544" stroke-width="1"/><rect x="54" y="10" width="7" height="28" rx="3.5" fill="#222836" stroke="#2E3544" stroke-width="1"/>';
    for (i = 0; i < 5; i++) {
      x = 15.2 + i * 8.4;
      s += '<circle cx="' + x + '" cy="18" r="3.7" fill="#1F2530" stroke="#2E3544" stroke-width="1"/><circle cx="' + x + '" cy="30" r="3.7" fill="#1F2530" stroke="' + (i === 2 ? '#4DD0E1' : '#2E3544') + '" stroke-width="1"/>';
    }
    s += '<circle cx="15.2" cy="18" r="1.5" fill="#FFB74D"/><circle cx="23.6" cy="18" r="1.5" fill="#FFB74D"/><circle cx="40.4" cy="18" r="1.5" fill="#FFB74D"/>' +
      '<circle cx="32" cy="30" r="1.5" fill="#4DD0E1"/><circle cx="23.6" cy="30" r="1.5" fill="#4DD0E1"/><circle cx="48.8" cy="30" r="1.5" fill="#4DD0E1"/>' +
      '<circle cx="57.5" cy="20" r="1.5" fill="#4DD0E1"/><circle cx="57.5" cy="25" r="1.5" fill="#4DD0E1"/><circle cx="57.5" cy="30" r="1.5" fill="#4DD0E1"/><circle cx="6.5" cy="24" r="1.5" fill="#FFB74D"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function pitHtml(slot) {
    return '<button type="button" class="gsd-pit" data-gmv-a="pit" data-s="' + slot + '" data-w="' + (slot < 5 ? 'a' : 'b') + '" aria-disabled="true" tabindex="-1"><b>0</b></button>';
  }
  function field() {
    var h = '<div class="gsd-wrap"><p class="gsd-turn" aria-hidden="true"></p><div class="gsd-board" dir="ltr" data-o="h">', i;
    h += '<div class="gsd-st" data-s="11" data-w="b" role="img"><b>0</b></div>';
    for (i = 10; i >= 6; i--) h += pitHtml(i);
    for (i = 0; i < 5; i++) h += pitHtml(i);
    h += '<div class="gsd-st" data-s="5" data-w="a" role="img"><b>0</b></div></div></div>';
    return h;
  }
  function hud(sel) { return sel.mode === 1 ? [{ k: 'b', label: 'فوق' }, { k: 'a', label: 'تحت' }] : [{ k: 'b', label: 'الجهاز' }, { k: 'a', label: 'أنت' }]; }

  function make(h, sel, seed) {
    var mode = sel.mode === 1 ? 'two' : 'cpu', level = sel.level === 0 || sel.level === 2 ? sel.level : 1, seeds = sel.seeds === 3 ? 3 : 4;
    var s = SD.create(seed, seeds, mode, level), wrap = h.stg.querySelector('.gsd-wrap'), board = wrap.querySelector('.gsd-board'), turnEl = wrap.querySelector('.gsd-turn');
    var els = [], disp = s.pits.slice(), anim = null, wait = 0, endIn = 0, hl = -1, flash = {}, stand = false, i, nodes = wrap.querySelectorAll('[data-s]');
    for (i = 0; i < nodes.length; i++) els[+nodes[i].getAttribute('data-s')] = nodes[i];

    function place() {
      var k, c;
      board.setAttribute('data-o', stand ? 'v' : 'h');
      for (k = 0; k < 12; k++) { c = cell(k, stand); els[k].style.gridRow = c[0]; els[k].style.gridColumn = c[1]; }
    }
    function turnText() {
      if (s.over) return '';
      var again = s.last && s.last.extra && s.last.who === s.turn;
      if (mode === 'two') return (s.turn === 'a' ? 'دور السفلي' : 'دور العلوي') + (again ? ' مرة ثانية' : '');
      return s.turn === 'a' ? (again ? 'دورك مرة ثانية' : 'دورك') : (again ? 'الجهاز يلعب مرة ثانية' : 'دور الجهاز');
    }
    function human(w) { return mode === 'two' || w === 'a'; }
    function playable(slot) {
      var w = slot < 5 ? 'a' : 'b';
      return !s.over && !anim && endIn <= 0 && wait <= 0 && w === s.turn && human(w) && disp[slot] > 0;
    }
    function label(slot) {
      var w = slot < 5 ? 'a' : 'b', n = disp[slot], side = mode === 'two' ? (w === 'a' ? 'سفلية ' : 'علوية ') : '', cpu = mode === 'two' || w === 'a' ? '' : ' للجهاز';
      return 'حفرة ' + side + (colOf(slot) + 1) + ' من 5' + cpu + '، ' + (n ? many(n) : 'فارغة');
    }
    function render() {
      var k, el, on;
      for (k = 0; k < 12; k++) {
        el = els[k];
        if (!el) continue;
        el.querySelector('b').textContent = String(disp[k]);
        el.setAttribute('data-hl', hl === k ? '1' : '0'); el.setAttribute('data-cap', flash[k] ? '1' : '0');
        if (k === 5 || k === 11) {
          el.setAttribute('aria-label', (k === 5 ? (mode === 'two' ? 'مخزن السفلي' : 'مخزنك') : (mode === 'two' ? 'مخزن العلوي' : 'مخزن الجهاز')) + '، ' + many(disp[k]));
          el.setAttribute('data-big', disp[k] > 9 ? '1' : '0');
        } else {
          on = playable(k);
          el.setAttribute('aria-label', label(k));
          el.setAttribute('aria-disabled', on ? 'false' : 'true');
          el.tabIndex = on ? 0 : -1;
          el.setAttribute('data-mv', on ? '1' : '0'); el.setAttribute('data-n', disp[k] ? '1' : '0');
        }
      }
      h.setHud('a', disp[5], true); h.setHud('b', disp[11], true);
      if (!anim) turnEl.textContent = turnText();
    }
    /* the biggest pits that fit, lying down or standing, whichever gives the bigger ones */
    function fit() {
      var fw = h.fld.clientWidth - 2, fh = h.fld.clientHeight - 8 - 30, gap = 2, pad = 3, bd = 2, t0, swh, tH, swv, tV, big;
      t0 = Math.floor((fw - bd - 2 * pad - 6 * gap - 2 * 26) / 5);
      swh = Math.max(26, Math.min(44, Math.round(t0 * 0.6)));
      tH = Math.min(Math.floor((fw - bd - 2 * pad - 6 * gap - 2 * swh) / 5), Math.floor((fh - bd - 2 * pad - gap) / 2), CAP);
      t0 = Math.min(Math.floor((fw - bd - 2 * pad - gap) / 2), CAP);
      swv = Math.max(34, Math.min(56, Math.round(t0 * 0.5)));
      tV = Math.min(Math.floor((fw - bd - 2 * pad - gap) / 2), Math.floor((fh - bd - 2 * pad - 6 * gap - 2 * swv) / 5), CAP);
      stand = tV > tH;
      place();
      big = Math.max(34, stand ? tV : tH);
      board.style.setProperty('--t', big + 'px'); board.style.setProperty('--sw', (stand ? swv : swh) + 'px');
      board.style.fontSize = Math.max(16, Math.round(big * 0.5)) + 'px';
    }
    function focusFirst() {
      var a = DC.activeElement, k, col;
      if (a && a !== DC.body && a !== h.root && !(a.getAttribute && a.getAttribute('aria-disabled') === 'true' && board.contains(a))) return;
      if (s.over || !human(s.turn)) return;
      for (col = 0; col < 5; col++) { k = slotAt(s.turn, col); if (playable(k)) { try { els[k].focus({ preventScroll: true }); } catch (e) { } return; } }
    }
    function afterMove() {
      var l = s.last, say;
      flash = {};
      if (s.over) { endIn = h.rm() ? 0.2 : 0.9; render(); return; }
      say = turnText();
      if (l && l.cap) say = 'أخذ ' + many(l.cap) + '. ' + say;
      h.say(say);
      wait = (mode === 'cpu' && s.turn === 'b') ? (h.rm() ? 0.2 : 0.75) : 0;
      render();
      if (!wait) focusFirst();
    }
    function finalize() {
      var l = s.last, ev = s.ev.splice(0, s.ev.length);
      disp = s.pits.slice(); hl = -1; anim = null;
      if (l.cap) h.tone(TONES.cap); else if (ev.indexOf('extra') >= 0) h.tone(TONES.extra);
      afterMove();
      if (l.cap && !s.over) { flash = {}; flash[l.capPit] = 1; flash[l.who === 'a' ? 5 : 11] = 1; render(); }
    }
    function move(slot) {
      if (!SD.sow(s, slot)) return;
      if (h.rm()) { finalize(); return; }
      anim = { path: s.last.path, i: 0, t: 0, post: -1 };
      disp[slot] = 0; hl = slot; flash = {}; h.tone(TONES.pick);
      render();
    }
    function done() {
      var win = s.over === 'a', draw = s.over === 'draw', sa = s.pits[5], sb = s.pits[11], lead = Math.abs(sa - sb), rec = false, res, rows;
      disp = s.pits.slice(); hl = -1; flash = {}; render();
      if (mode === 'cpu') {
        if (win) rec = h.setBest(bestKey(level), lead);
        h.tone(win ? TONES.win : draw ? TONES.extra : TONES.lose);
        rows = [['أنت', sa], ['الجهاز', sb], ['الفارق', lead]];
        res = { title: win ? 'فوز' : draw ? 'تعادل' : 'خسارة', rows: rows, note: rec ? 'رقم قياسي جديد' : '', say: (win ? 'فوز. ' : draw ? 'تعادل. ' : 'خسارة. ') + sa + ' مقابل ' + sb + (rec ? '. رقم قياسي جديد' : '') };
      } else {
        h.tone(TONES.win);
        rows = [['فوق', sb], ['تحت', sa], ['الفارق', lead]];
        res = { title: draw ? 'تعادل' : win ? 'فوز السفلي' : 'فوز العلوي', rows: rows, note: '', say: (draw ? 'تعادل. ' : win ? 'فوز السفلي. ' : 'فوز العلوي. ') + 'فوق ' + sb + '، تحت ' + sa };
      }
      h.finish(res);
    }
    function update(dt) {
      var l, sl, pk;
      if (endIn > 0) { endIn -= dt; if (endIn <= 0) done(); return; }
      if (anim) {
        anim.t += dt;
        while (anim && anim.post < 0 && anim.t >= STEP && anim.i < anim.path.length) {
          anim.t -= STEP; sl = anim.path[anim.i++]; disp[sl]++; hl = sl;
          h.tone(sl === 5 || sl === 11 ? TONES.store : TONES.drop);
          render();
          if (anim.i >= anim.path.length) { l = s.last; anim.post = (l.cap || s.over || l.extra) ? POST : 0.12; anim.t = 0; }
        }
        if (anim && anim.post >= 0 && anim.t >= anim.post) finalize();
        return;
      }
      if (wait > 0) { wait -= dt; if (wait <= 0) { wait = 0; pk = SD.pick(s); if (pk >= 0) move(pk); } }
    }
    function act(a, el) {
      if (a !== 'pit') return;
      var slot = +el.getAttribute('data-s');
      if (playable(slot)) move(slot);
      else if (!s.over && !anim && wait <= 0 && endIn <= 0 && human(s.turn) && (slot < 5 ? 'a' : 'b') === s.turn && !disp[slot]) h.say('حفرة فارغة');
    }
    /* the arrow keys go to the nearest playable pit on the screen in that direction (the first one when the focus is elsewhere) */
    function arrow(dx, dy) {
      var a = DC.activeElement, from = a && a.getAttribute && board.contains(a) && a.hasAttribute('data-mv') ? a.getBoundingClientRect() : null, k, r, best = null, bd = 1e9, ax, ay, cx, cy, d;
      for (k = 0; k < 12; k++) {
        if (k === 5 || k === 11 || !playable(k) || els[k] === a) continue;
        if (!from) { if (colOf(k) < bd) { bd = colOf(k); best = els[k]; } continue; }
        r = els[k].getBoundingClientRect();
        ax = (r.left + r.right) / 2 - (from.left + from.right) / 2; ay = (r.top + r.bottom) / 2 - (from.top + from.bottom) / 2;
        cx = ax * dx + ay * dy; cy = Math.abs(ax * dy) + Math.abs(ay * dx);
        if (cx < 1) continue;
        d = cx + 2 * cy;
        if (d < bd) { bd = d; best = els[k]; }
      }
      if (best) { try { best.focus({ preventScroll: true }); } catch (e) { } }
    }
    function key(e, down) {
      if (!down) return false;
      var c = e.code || e.key, k;
      if (/^(Digit|Numpad)[1-5]$/.test(c)) {
        k = slotAt(s.turn, +c.charAt(c.length - 1) - 1);
        if (playable(k)) move(k);
        return true;
      }
      if (c === 'ArrowLeft') { arrow(-1, 0); return true; }
      if (c === 'ArrowRight') { arrow(1, 0); return true; }
      if (c === 'ArrowUp') { arrow(0, -1); return true; }
      if (c === 'ArrowDown') { arrow(0, 1); return true; }
      return false;
    }
    function stop() { }

    place(); render();
    return { update: update, paint: function () { }, fit: fit, pointer: null, key: key, act: act, stop: stop, state: function () { return s; } };
  }

  G.host.add({
    id: 'seeds', name: 'المنقلة',
    blurb: 'بذور في حفر: تُوزَّع بذور حفرة واحدة بواحدة، وآخر بذرة في المخزن تمنح دورًا إضافيًا، وفي حفرة فارغة تأخذ ما يقابلها. أكبر مخزن يفوز.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أكبر فارق ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'المنقلة فارق ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'المنقلة جاهزة',
      how: function (sel) {
        return sel.mode === 1
          ? 'اللاعب الأول يلمس حفرة من الصف السفلي، واللاعب الثاني من الصف العلوي. آخر بذرة في المخزن تمنح دورًا إضافيًا، وفي حفرة فارغة تأخذ ما يقابلها.'
          : 'لمسة على حفرة من حفراتك توزّع بذورها واحدة واحدة نحو مخزنك. آخر بذرة في المخزن تمنح دورًا إضافيًا، وفي حفرة فارغة عندك تأخذ ما يقابلها.';
      },
      picks: [
        { k: 'mode', pref: 'seedsm', label: 'الخصم', def: 0, opts: [{ v: 0, t: 'الجهاز' }, { v: 1, t: 'لاعب ثان' }] },
        { k: 'level', pref: 'seedsl', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }], when: function (sel) { return sel.mode !== 1; } },
        { k: 'seeds', pref: 'seedsk', label: 'البذور في كل حفرة', def: 4, opts: [{ v: 3, t: '3' }, { v: 4, t: '4' }] }
      ]
    },
    hud: hud, field: field, make: make
  });
})(typeof window !== 'undefined' ? window : this);
