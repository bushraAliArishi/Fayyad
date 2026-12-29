/* pet-looks.js: two more ways to see the same companion, made from the drawings that already exist, so every character has them
   and nothing is drawn twice:
     gems   (فصوص): the pixel sprite, every pixel turned into a round polished stone on a dark velvet board with a gold edge
     sticker (ملصق): the flat soft drawing with a white die-cut border, an ink outline and a little lift, on a bright card
   PET.gem(n, opt) and PET.stk(n, opt) take the same options as PET.svg ({ ch, uid, stage, pat, label, attrs }) and return an svg string;
   opt.lite (gems only) leaves the shine out, for the small tiles of the picker. PET.paint(look, n, opt) picks the look by its letter:
   p pixels (بكسل), d soft (حرير), g gems (فصوص), s sticker (ملصق); pet-looks2.js adds four more (a look that cannot be drawn for that character falls back to the soft one). */
(function (W) {
  'use strict';
  var PET = W.PET;
  if (!PET || !PET.pix || !PET.svg) return;

  function clampN(n) { return Math.max(1, Math.min(12, n | 0)); }
  function f2(v) { return String(+v.toFixed(2)); }
  function rgb(c) { var h = String(c).slice(1); if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2); return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0]; }
  function hx(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
  function mul(c, k) { var a = rgb(c); return '#' + hx(a[0] * k) + hx(a[1] * k) + hx(a[2] * k); }
  function lift(c, t) { var a = rgb(c); return '#' + hx(a[0] + (255 - a[0]) * t) + hx(a[1] + (255 - a[1]) * t) + hx(a[2] + (255 - a[2]) * t); }
  function luma(c) { var a = rgb(c); return .299 * a[0] + .587 * a[1] + .114 * a[2]; }

  /* ---------- gems ---------- */
  /* the velvet of the board, top and bottom, by mood: royal violet when she is rich, down to deep sea blue when she is under water */
  var GB = { 1: ['#4B3487', '#1F1638'], 2: ['#43357F', '#1D1840'], 3: ['#3A3677', '#1B1A45'], 4: ['#323C75', '#191F40'], 5: ['#33405F', '#1A2138'], 6: ['#37405A', '#1E2234'], 7: ['#3E3A57', '#221C36'], 8: ['#453759', '#271A35'], 9: ['#4F3454', '#2C1833'], 10: ['#4E3646', '#2D1B28'], 11: ['#3F3E50', '#232131'], 12: ['#21557F', '#12324F'] };
  var BOARD = 'M3.2 .5h25.6a2.7 2.7 0 0 1 2.7 2.7v25.6a2.7 2.7 0 0 1-2.7 2.7H3.2a2.7 2.7 0 0 1-2.7-2.7V3.2A2.7 2.7 0 0 1 3.2 .5z';
  var RECT = /M(-?\d+) (-?\d+)h(\d+)v(\d+)(?:h-\d+|H-?\d+)z/g;
  /* a stone is a dot: a zero-length stroke with round ends. A whole colour is one path of dots (m = move by whole cells), so a sprite is a few kilobytes */
  function dots() {
    var d = '', px = null, py = 0;
    return { add: function (x, y) { d += px === null ? 'M' + f2(x) + ' ' + f2(y) + 'h0' : 'm' + f2(x - px) + ' ' + f2(y - py) + 'h0'; px = x; py = y; }, get: function () { return d; }, any: function () { return px !== null; } };
  }
  var CAP = ' fill="none" stroke-linecap="round"';

  function gem(n, opt) {
    opt = opt || {}; n = clampN(n);
    var id = PET.pxHas && PET.pxHas(opt.ch) ? opt.ch : 'camel', st = opt.stage !== false, u = 'g' + n + (opt.uid || ''), k = 0, sh = null;
    var src = PET.pix(n, { ch: id, uid: 'g' + (opt.uid || ''), stage: false, pat: opt.pat, label: opt.label, attrs: opt.attrs });
    var i = src.indexOf('>') + 1, head = src.slice(0, i).replace('class="pt px ', 'class="pt gm ').replace(' shape-rendering="crispEdges"', ' shape-rendering="geometricPrecision"'), body = src.slice(i, src.lastIndexOf('</svg>'));
    /* every painted run of pixels becomes a row of round stones: a darker rim dot under a colour dot, and a small glint on the light ones */
    body = body.replace(/<path fill="(#[0-9A-Fa-f]{3,8})"((?: [a-z-]+="[^"]*")*) d="([^"]*)"\/>/g, function (all, col, attrs, d) {
      var cells = dots(), lights = opt.lite ? null : dots(), mm, x, y, w, h, a, b, dark = luma(col) < 70, rim = dark ? lift(col, .5) : mul(col, .62);
      if (col.toUpperCase() === '#2A1B4E' && /opacity/.test(attrs)) { mm = /M(-?\d+) 28h(\d+)/.exec(d); if (mm) sh = { x: +mm[1] + mm[2] / 2, w: +mm[2] / 2 }; return ''; }   /* the pixel ground shadow: the board draws its own */
      RECT.lastIndex = 0;
      while ((mm = RECT.exec(d))) {
        x = +mm[1]; y = +mm[2]; w = +mm[3]; h = +mm[4];
        for (b = 0; b < h; b++) for (a = 0; a < w; a++) { cells.add(x + a + .5, y + b + .5); if (lights && !dark) lights.add(x + a + .36, y + b + .33); }
      }
      if (!cells.any()) return '';
      k++;
      return '<path' + CAP + ' stroke="' + rim + '" stroke-width=".95"' + attrs + ' d="' + cells.get() + '"/><path' + CAP + ' stroke="' + col + '" stroke-width=".78"' + attrs + ' d="' + cells.get() + '"/>' +
        (lights && lights.any() ? '<path class="gm-h" style="animation-delay:-' + f2((k * .47) % 3.6) + 's"' + CAP + ' stroke="#fff" stroke-opacity=".6" stroke-width=".26" d="' + lights.get() + '"/>' : '');
    });
    /* the water of state 12 is clipped to the board's rounded corners */
    body = body.replace('<path d="M0 0h32v32H0z"/>', '<path d="' + BOARD + '"/>');
    if (!st) return head + body + '</svg>';
    var g0 = GB[n] || GB[3];
    return head + '<defs><linearGradient id="gs' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + g0[0] + '"/><stop offset="1" stop-color="' + g0[1] + '"/></linearGradient>' +
      '<radialGradient id="gl' + u + '" cx=".5" cy=".26" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<pattern id="gp' + u + '" width="1" height="1" patternUnits="userSpaceOnUse"><circle cx=".5" cy=".5" r=".4" fill="#000" fill-opacity=".3"/></pattern></defs>' +
      '<path d="' + BOARD + '" fill="url(#gs' + u + ')"/><path d="' + BOARD + '" fill="url(#gp' + u + ')"/><path d="' + BOARD + '" fill="url(#gl' + u + ')" stroke="#D8B66A" stroke-opacity=".6" stroke-width=".36"/>' +
      (sh ? '<ellipse cx="' + f2(sh.x) + '" cy="29" rx="' + f2(sh.w) + '" ry="1.2" fill="#000" fill-opacity=".36"/>' : '') + body + '</svg>';
  }

  /* ---------- sticker ---------- */
  var SK = [null, '#FFE29A', '#FFC9DD', '#DCCBFF', '#CFC4F4', '#CED3EE', '#C6CDEA', '#BFC8E6', '#B8C1E0', '#C3B7DD', '#B7C3E5', '#AEBAE0', '#B5E0F5'];
  function stk(n, opt) {
    opt = opt || {}; n = clampN(n);
    var u = 'k' + n + (opt.uid || ''), st = opt.stage !== false;
    var s = PET.svg(n, { ch: opt.ch, uid: 'f' + (opt.uid || ''), flat: true, bare: n === 12, pat: opt.pat, label: opt.label, attrs: opt.attrs });
    var a = s.indexOf('</defs>'), b = s.lastIndexOf('</svg>'); if (a < 0 || b < 0) return s;
    var head = s.slice(0, a).replace('class="pt ', 'class="pt sk '), inner = s.slice(a + 7, b).replace(/<g stroke="#fff"(?:(?!<\/g>)[^])*<\/g>/g, '');   /* the see-through white whiskers: a die-cut border cannot follow them */
    /* the die-cut: the drawing grown by 5 units is the white border, grown by 1.6 more is the ink outline, and a blurred copy of that is the lift under it */
    var defs = '<filter id="sf' + u + '" x="-14%" y="-14%" width="128%" height="134%" color-interpolation-filters="sRGB">' +
      '<feMorphology in="SourceAlpha" operator="dilate" radius="5" result="h"/><feMorphology in="h" operator="dilate" radius="1.6" result="k"/>' +
      '<feFlood flood-color="#1E1536"/><feComposite in2="k" operator="in" result="kl"/><feFlood flood-color="#FFFFFF"/><feComposite in2="h" operator="in" result="hl"/>' +
      '<feGaussianBlur in="k" stdDeviation="3" result="sb"/><feOffset in="sb" dy="4" result="so"/><feFlood flood-color="#1E1536" flood-opacity=".3"/><feComposite in2="so" operator="in" result="sh"/>' +
      '<feMerge><feMergeNode in="sh"/><feMergeNode in="kl"/><feMergeNode in="hl"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
    if (!st) return head + defs + '</defs><g class="sk-t"><g filter="url(#sf' + u + ')">' + inner + '</g></g></svg>';
    defs += '<pattern id="sd' + u + '" width="15" height="15" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="7.5" cy="7.5" r="2.2" fill="#fff" fill-opacity=".42"/></pattern>' +
      '<clipPath id="sc' + u + '"><rect x="4" y="4" width="192" height="192" rx="44"/></clipPath>';
    return head + defs + '</defs><rect x="4" y="4" width="192" height="192" rx="44" fill="' + SK[n] + '"/><rect x="4" y="4" width="192" height="192" rx="44" fill="url(#sd' + u + ')"/>' +
      '<g clip-path="url(#sc' + u + ')"><g class="sk-t"><g filter="url(#sf' + u + ')">' + inner + '</g></g></g></svg>';
  }

  /* ---------- the four looks ---------- */
  var LOOKS = [['p', 'بكسل'], ['d', 'حرير'], ['g', 'فصوص'], ['s', 'ملصق']];
  /* one line under the name in the picker: what the look is like */
  var LOOKD = { p: 'مثل ألعاب زمان', d: 'ناعم ومجسّم', g: 'أحجار صغيرة لامعة', s: 'ملصق بحواف بيضاء' };
  function can(st, ch) { return st === 'd' || st === 's' ? true : !!(PET.pxHas && PET.pxHas(ch)); }
  function paint(st, n, opt) {
    opt = opt || {};
    if (st === 'p' && can('p', opt.ch)) return PET.pix(n, opt);
    if (st === 'g' && can('g', opt.ch)) return gem(n, opt);
    if (st === 's') return stk(n, opt);
    return PET.svg(n, opt);
  }
  PET.gem = gem; PET.stk = stk; PET.paint = paint; PET.LOOKS = LOOKS; PET.LOOKD = LOOKD; PET.canLook = can;

  /* the motion of the new looks, and the tempo of the characters (a jerboa hops fast, a turtle takes its time) */
  var T = { jerboa: .55, hoopoe: .8, wolf: 1.15, dhab: 1.35, turtle: 1.7 }, tempo = '', c;
  for (c in T) tempo += '.pt-c-' + c + ' .pt-bob,.pt-c-' + c + ' .pt-hop{animation-duration:' + f2(2.8 * T[c]) + 's}.pt-c-' + c + ' .px-bob{animation-duration:' + f2(1.6 * T[c]) + 's}';
  PET.lkcss = '.gm .px-bob,.gm .px-hop,.gm .px-shiver,.gm .px-float,.gm .px-hr,.gm .px-st,.gm .px-fall,.gm .px-drip,.gm .px-rain,.gm .px-wv,.gm .px-tear,.gm .px-tw{animation-timing-function:ease-in-out}' +
    '.gm-h{opacity:.7;animation:gm-h 3.6s ease-in-out infinite}@keyframes gm-h{0%,100%{opacity:.4}50%{opacity:1}}' +
    '.sk-t{transform-box:fill-box;transform-origin:50% 88%;animation:sk-sw 4.2s ease-in-out infinite}@keyframes sk-sw{0%,100%{transform:rotate(-1.4deg)}50%{transform:rotate(1.4deg)}}' +
    tempo;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
