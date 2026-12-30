/* games-code.js (1.26.0): «الشفرة», a secret code to guess, on the shared screen of games-host.js (plain look). The rules are in games-code-core.js (GAMEC.code).
   The computer picks four shapes (six shapes to choose from, a shape may come up twice). The player fills a row of four from the six keys under the board, confirms it, and gets two kinds of mark for
   the row: a full dot for every shape in its right place and a ring for every right shape in another place. Ten rows. The code is shown in the top row when the game ends.
   Every shape has its own outline as well as its own colour, so the colour is never the only way to tell them apart; the marks differ by shape too (full or ring).
   A touch on a key puts its shape in the first free place, a touch on a filled place of the open row empties it, «مسح» empties the last filled place, «تأكيد» sends the row. Keys 1 to 6, Backspace and Enter do the same.
   Reads and changes nothing of the budget; keeps only D.gm.b.code (fewest rows of a win) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.kit || !C || !C.code || !DC) return;
  var CD = C.code, K = G.kit, P = CD.PEGS, NS = CD.SYMS, T = CD.TRIES;

  var STAR = 'M12.0 1.6 L14.7 8.3 L21.9 8.8 L16.4 13.4 L18.1 20.4 L12.0 16.6 L5.9 20.4 L7.6 13.4 L2.1 8.8 L9.3 8.3Z';
  /* the six shapes: a name for a screen reader, a colour and the drawing (24 x 24) */
  var SYM = [
    { n: 'دائرة', c: '#4DD0E1', d: '<circle cx="12" cy="12" r="9"/>' },
    { n: 'مربع', c: '#FFB74D', d: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/>' },
    { n: 'مثلث', c: '#7BE0A1', d: '<path d="M12 3L21.5 20H2.5Z"/>' },
    { n: 'معين', c: '#FF8FA3', d: '<path d="M12 2L22 12L12 22L2 12Z"/>' },
    { n: 'نجمة', c: '#B79CFF', d: '<path d="' + STAR + '"/>' },
    { n: 'هلال', c: '#E8EAF0', d: '<path d="M15.2 3.4A9.2 9.2 0 1 0 15.2 20.6A10 10 0 0 1 15.2 3.4Z"/>' }
  ];
  var TONES = {
    pick: [[480, 0.02]], del: [[330, 0.02]], no: [[220, 0.06]], row: [[392, 0.04]],
    win: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]], lose: [[330, 0.14], [262, 0.14], [196, 0.2]]
  };
  var KEY = /^(?:Digit|Numpad)([1-6])$/;

  function tries(n) { return n + (n >= 3 && n <= 10 ? ' محاولات' : ' محاولة'); }
  function names(list) { var i, out = []; for (i = 0; i < list.length; i++) out.push(SYM[list[i]].n); return out.join('، '); }
  function sym(k) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="' + SYM[k].c + '" stroke="' + SYM[k].c + '" stroke-width="1" stroke-linejoin="round">' + SYM[k].d + '</svg>';
  }

  function preview() {
    var s = '<rect width="64" height="48" fill="#181C24"/>', rows = [[[0, 1, 2, 3], 1, 1], [[0, 2, 4, 5], 2, 0], [[4, 2, 1, 3], 4, 0]], r, j, x, y, sc = 0.36, q, m;
    for (r = 0; r < rows.length; r++) {
      y = 11 + r * 13;
      for (j = 0; j < P; j++) {
        x = 12 + j * 10;
        q = SYM[rows[r][0][j]];
        s += '<g transform="translate(' + (x - 12 * sc) + ' ' + (y - 12 * sc) + ') scale(' + sc + ')" fill="' + q.c + '" stroke="' + q.c + '" stroke-width="1" stroke-linejoin="round">' + q.d + '</g>';
      }
      for (j = 0; j < P; j++) {
        x = 54 + (j % 2) * 5; m = y - 2.5 + Math.floor(j / 2) * 5;
        if (j < rows[r][1]) s += '<circle cx="' + x + '" cy="' + m + '" r="1.6" fill="#E8EAF0"/>';
        else if (j < rows[r][1] + rows[r][2]) s += '<circle cx="' + x + '" cy="' + m + '" r="1.4" fill="none" stroke="#E8EAF0" stroke-width="1"/>';
        else s += '<circle cx="' + x + '" cy="' + m + '" r="1.4" fill="#2E3544"/>';
      }
    }
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<div class="gcd-board" role="group" aria-label="المحاولات"></div>'; }
  function controls() {
    var h = '', k;
    for (k = 0; k < NS; k++) h += '<button type="button" class="gmv-k gcd-k" data-gmv-a="pick" data-s="' + k + '" aria-label="' + SYM[k].n + '">' + sym(k) + '</button>';
    return '<div class="gcd-pad">' + h + '<button type="button" class="gmv-k gcd-del" data-gmv-a="del">مسح</button>' +
      '<button type="button" class="gmv-wide gcd-ok" data-gmv-a="ok" aria-disabled="true">تأكيد</button></div>';
  }
  function hud() { return [{ k: 'tr', label: 'المحاولة' }, { k: 'bs', label: 'الأفضل' }]; }

  function make(h, sel, seed) {
    var s = CD.create(seed), board = h.stg.querySelector('.gcd-board'), okBtn = h.root.querySelector('.gcd-ok');
    var cur = [], endIn = 0, fresh = -1, i;
    for (i = 0; i < P; i++) cur.push(-1);

    function at() { var j; for (j = 0; j < P; j++) if (cur[j] < 0) return j; return -1; }
    function full() { return at() < 0; }

    function rowHtml(r, fr) {
      var row = s.rows[r], mode = row ? 'done' : (r === s.tries && !s.over ? 'cur' : 'todo'), pegs = '', marks = '', j, here = at(), lbl, k;
      for (j = 0; j < P; j++) {
        if (mode === 'done') pegs += '<span class="gcd-p" data-s="' + row.g[j] + '">' + sym(row.g[j]) + '</span>';
        else if (mode === 'cur') {
          k = cur[j];
          pegs += '<button type="button" class="gcd-p" data-gmv-a="slot" data-i="' + j + '" data-s="' + k + '"' + (j === here ? ' data-at="1"' : '') + (j === fr ? ' data-new="1"' : '') +
            ' aria-label="المكان ' + (j + 1) + '، ' + (k >= 0 ? SYM[k].n : 'فارغ') + '">' + (k >= 0 ? sym(k) : '') + '</button>';
        } else pegs += '<span class="gcd-p" data-s="-1"></span>';
        marks += '<i data-k="' + (mode === 'done' ? (j < row.exact ? 'x' : j < row.exact + row.near ? 'n' : 'e') : 'e') + '"></i>';
      }
      if (mode === 'done') lbl = ' role="group" aria-label="المحاولة ' + (r + 1) + '، ' + names(row.g) + '، ' + row.exact + ' في مكانها، ' + row.near + ' في مكان آخر"';
      else if (mode === 'cur') lbl = ' role="group" aria-label="المحاولة ' + (r + 1) + '، الحالية"';
      else lbl = ' aria-hidden="true"';
      return '<div class="gcd-row" data-m="' + mode + '"' + lbl + '><span class="gcd-n" aria-hidden="true">' + (r + 1) + '</span><span class="gcd-pegs"' + (mode === 'done' ? ' aria-hidden="true"' : '') + '>' + pegs + '</span><span class="gcd-marks" aria-hidden="true">' + marks + '</span></div>';
    }
    function secretHtml() {
      var pegs = '', j, shown = s.over;
      for (j = 0; j < P; j++) pegs += '<span class="gcd-p" data-s="' + (shown ? s.secret[j] : -2) + '">' + (shown ? sym(s.secret[j]) : '<b>?</b>') + '</span>';
      return '<div class="gcd-row gcd-secret" data-m="secret" role="group" aria-label="' + (shown ? 'الرمز السري: ' + names(s.secret) : 'الرمز السري، غير ظاهر') +
        '"><span class="gcd-n" aria-hidden="true"></span><span class="gcd-pegs" aria-hidden="true">' + pegs + '</span><span class="gcd-marks" aria-hidden="true"></span></div>';
    }
    /* the whole board is drawn again at every change (it is a few dozen small parts); the focus stays on the same place of the open row */
    function render() {
      var out = secretHtml(), r, a = DC.activeElement, keep = a && board.contains(a) && a.getAttribute ? a.getAttribute('data-i') : null, f, fr = fresh;
      fresh = -1;
      for (r = 0; r < T; r++) out += rowHtml(r, fr);
      board.innerHTML = out;
      if (keep !== null) { f = board.querySelector('.gcd-p[data-i="' + keep + '"]'); if (f) f.focus(); }
      if (okBtn) okBtn.setAttribute('aria-disabled', full() ? 'false' : 'true');
    }
    function showHud() {
      h.setHud('tr', (s.over ? s.tries : s.tries + 1) + '/' + T, true);
      h.setHud('bs', h.best('code') || '-');
    }
    /* the size of one row comes from the room the field has: eleven rows (the code and ten tries) and the width of a row */
    function fit() {
      var f = h.fld, p = Math.floor(Math.min((f.clientHeight - 12) / 12.96, (f.clientWidth - 12) / 7.44));
      p = Math.max(20, Math.min(44, p || 20));
      board.style.setProperty('--p', p + 'px');
    }

    function pick(k) {
      var j = at();
      if (s.over || endIn > 0 || !(k >= 0 && k < NS)) return;
      if (j < 0) { h.tone(TONES.no); return; }
      cur[j] = k; fresh = j;
      h.tone(TONES.pick);
      render();
    }
    function slot(j) {
      if (s.over || endIn > 0 || !(j >= 0 && j < P) || cur[j] < 0) return;
      cur[j] = -1;
      h.tone(TONES.del);
      render();
    }
    function del() {
      var j;
      if (s.over || endIn > 0) return;
      for (j = P - 1; j >= 0; j--) if (cur[j] >= 0) { cur[j] = -1; h.tone(TONES.del); render(); return; }
    }
    function confirm() {
      var row, j;
      if (s.over || endIn > 0) return;
      if (!full()) { h.tone(TONES.no); h.say('الأشكال الأربعة غير مكتملة'); return; }
      row = CD.guess(s, cur.slice());
      if (!row) return;
      for (j = 0; j < P; j++) cur[j] = -1;
      s.ev.length = 0;
      h.tone(TONES.row);
      h.say('المحاولة ' + s.tries + '، ' + names(row.g) + '. ' + row.exact + ' في مكانها، ' + row.near + ' في مكان آخر');
      if (s.over) endIn = h.rm() ? 0.5 : 1.1;
      render(); showHud();
    }
    function done() {
      var rec = false, title, rows, note = '', say;
      if (s.won) {
        rec = h.setBest('code', CD.score(s), true);
        title = 'فك الشفرة'; rows = [['المحاولات', s.tries], ['الأفضل', h.best('code')]]; note = rec ? 'رقم قياسي جديد' : '';
        say = 'فك الشفرة في ' + tries(s.tries) + (rec ? '. رقم قياسي جديد' : '');
        h.tone(TONES.win);
      } else {
        title = 'نفدت المحاولات'; rows = [['المحاولات', T]]; note = 'الرمز: ' + names(s.secret);
        say = 'نفدت المحاولات. الرمز: ' + names(s.secret);
        h.tone(TONES.lose);
      }
      showHud();
      h.finish({ title: title, rows: rows, note: note, say: say });
    }
    function act(a, el) {
      if (s.over || endIn > 0) return;
      if (a === 'pick') pick(+el.getAttribute('data-s'));
      else if (a === 'slot') slot(+el.getAttribute('data-i'));
      else if (a === 'del') del();
      else if (a === 'ok') confirm();
    }
    function update(dt) {
      if (endIn > 0) { endIn -= dt; if (endIn <= 0) done(); }
    }
    function key(e, down) {
      var k = e.code || e.key, m, a = DC.activeElement;
      if (!down || e.ctrlKey || e.metaKey || e.altKey) return false;
      m = KEY.exec(k);
      if (m) { pick(+m[1] - 1); return true; }
      if (k === 'Backspace' || k === 'Delete') { del(); return true; }
      if (k === 'Enter' || k === 'NumpadEnter') {
        if (a && a.tagName === 'BUTTON') return false;
        confirm(); return true;
      }
      return false;
    }

    render(); showHud();
    return { update: update, paint: function () { }, fit: fit, pointer: null, key: key, act: act, stop: function () { }, state: function () { return s; } };
  }

  G.host.add({
    id: 'code', name: 'الشفرة',
    blurb: 'رمز سري من أربعة أشكال ملونة، يختارها الحاسوب من ستة أشكال، وقد يتكرر الشكل. بعد كل محاولة نقطة ممتلئة لكل شكل في مكانه الصحيح وحلقة لكل شكل صحيح في مكان آخر. عشر محاولات لفك الشفرة.',
    preview: preview,
    bestText: function (g) { var n = g.b.code; return n ? 'أقل محاولات ' + n : 'لم تُلعب بعد'; },
    score: function (g) { return g.b.code || 0; },
    sum: function (g) { return 'الشفرة ' + tries(g.b.code || 0); },
    ready: {
      title: 'الشفرة جاهزة',
      how: 'يختار الحاسوب رمزاً سرياً من أربعة أشكال، وقد يتكرر الشكل. كل محاولة أربعة أشكال ثم تأكيد. النقطة الممتلئة لشكل في مكانه الصحيح، والحلقة لشكل صحيح في مكان آخر. عشر محاولات، والأفضل أقل عدد منها.'
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
