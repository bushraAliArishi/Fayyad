/* pet-looks2.js: four more ways to see the same companion. Like pet-looks.js, each is made from a drawing that already exists, so every character has them
   and nothing is drawn twice:
     تطريز (t, stitch):  the pixel sprite, every pixel an X of two threads on linen, inside a wooden hoop
     سدو (w, weave):     the pixel sprite, every pixel a little woven square (over, then under) on a rug with a Sadu border
     فسيفساء (m, mosaic): the pixel sprite, every pixel a glazed tile with grout between, inside a border of bigger tiles
     وهج (n, glow):      the soft flat drawing with its colours turned up, a bright rim and a halo, on a night panel
   They take the options of PET.svg ({ ch, uid, stage, pat, label, attrs }) and return an svg string; opt.lite (the small tiles of the picker) leaves the finest detail
   out. PET.paint(look, n, opt) picks them by their letter. The framed three draw their frame outside the 32 by 32 field (the sprites use the whole field), so the
   view box is 36 by 36. With stage:false (the little icon in the settings) the three draw the plain pixel sprite, which is the only thing that is readable at 32px. */
(function (W) {
  'use strict';
  var PET = W.PET;
  if (!PET || !PET.pix || !PET.svg || !PET.paint || !PET.LOOKS || !PET.canLook) return;
  var basePaint = PET.paint, baseCan = PET.canLook;

  function clampN(n) { return Math.max(1, Math.min(12, n | 0)); }
  function f2(v) { return String(+v.toFixed(2)); }
  function rgb(c) { var h = String(c).slice(1); if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2); return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0]; }
  function hx(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
  function hex(a) { return '#' + hx(a[0]) + hx(a[1]) + hx(a[2]); }
  function mul(c, k) { var a = rgb(c); return hex([a[0] * k, a[1] * k, a[2] * k]); }
  function lift(c, t) { var a = rgb(c); return hex([a[0] + (255 - a[0]) * t, a[1] + (255 - a[1]) * t, a[2] + (255 - a[2]) * t]); }
  function mix(c1, c2, t) { var a = rgb(c1), b = rgb(c2); return hex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
  function luma(c) { var a = rgb(c); return .299 * a[0] + .587 * a[1] + .114 * a[2]; }
  /* the colour at mood n on a ramp of [mood, colour] stops */
  function ramp(n, S) { var i = 0, a, b; while (i < S.length - 2 && n > S[i + 1][0]) i++; a = S[i]; b = S[i + 1]; return mix(a[1], b[1], Math.max(0, Math.min(1, (n - a[0]) / (b[0] - a[0])))); }
  /* a rounded rectangle as path data */
  function rr(x0, y0, x1, y1, r) {
    var A = 'A' + r + ' ' + r + ' 0 0 1 ';
    return 'M' + f2(x0 + r) + ' ' + f2(y0) + 'H' + f2(x1 - r) + A + f2(x1) + ' ' + f2(y0 + r) + 'V' + f2(y1 - r) + A + f2(x1 - r) + ' ' + f2(y1) + 'H' + f2(x0 + r) + A + f2(x0) + ' ' + f2(y1 - r) + 'V' + f2(y0 + r) + A + f2(x0 + r) + ' ' + f2(y0) + 'z';
  }
  /* a pen that writes many short strokes as one path, each start relative to where the last one ended (every number has at most two decimals, so nothing drifts) */
  function pen() {
    var d = '', px = 0, py = 0, first = true;
    return {
      add: function (x, y, dx, dy) { d += (first ? 'M' + f2(x) + ' ' + f2(y) : 'm' + f2(x - px) + ' ' + f2(y - py)) + 'l' + f2(dx) + ' ' + f2(dy); px = x + dx; py = y + dy; first = false; },
      get: function () { return d; }, any: function () { return !first; }
    };
  }
  var CAP = ' fill="none" stroke-linecap="round"';

  /* ---------- reading the pixel sprite ---------- */
  var PATH = /<path fill="(#[0-9A-Fa-f]{3,8})"((?: [a-z-]+="[^"]*")*) d="([^"]*)"\/>/g;
  var RECT = /M(-?\d+) (-?\d+)h(\d+)v(\d+)(?:h-\d+|H-?\d+)z/g;
  /* the runs of a path as rows: [x, y, width] */
  function rows(d) { var o = [], m, b; RECT.lastIndex = 0; while ((m = RECT.exec(d))) for (b = 0; b < +m[4]; b++) o.push([+m[1], +m[2] + b, +m[3]]); return o; }
  function sprite(n, opt, tag) {
    var ch = PET.pxHas && PET.pxHas(opt.ch) ? opt.ch : 'camel';
    var s = PET.pix(n, { ch: ch, uid: tag + (opt.uid || ''), stage: false, pat: opt.pat, label: opt.label, attrs: opt.attrs }), i = s.indexOf('>') + 1;
    return { head: s.slice(0, i), body: s.slice(i, s.lastIndexOf('</svg>')) };
  }
  function root(h, cls, vb) { return h.replace('class="pt px ', 'class="pt gm ' + cls + ' ').replace(' shape-rendering="crispEdges"', ' shape-rendering="geometricPrecision"').replace('viewBox="0 0 32 32"', 'viewBox="' + vb + '"'); }
  /* every painted path of the sprite goes through fn(colour, attributes, rows); the pixel ground shadow is dropped (each look has its own ground) */
  function conv(body, fn) {
    return body.replace(PATH, function (all, col, at, d) {
      if (col.toUpperCase() === '#2A1B4E' && /opacity/.test(at)) return '';
      var r = rows(d); return r.length ? fn(col, at, r) : all;
    });
  }
  var VB = '-2 -2 36 36', FIELD = rr(-.3, -.3, 32.3, 32.3, .9);

  /* ---------- تطريز: cross-stitch in a hoop ---------- */
  function stitchBody(body, lite) {
    var k = 0;
    return conv(body, function (col, at, r) {
      var back = pen(), front = pen(), hi = lite ? null : pen(), i, j, x, y;
      for (i = 0; i < r.length; i++) for (j = 0; j < r[i][2]; j++) {
        x = r[i][0] + j; y = r[i][1];
        back.add(x + .15, y + .15, .7, .7); front.add(x + .85, y + .15, -.7, .7);
        if (hi) hi.add(x + .74, y + .24, -.4, .4);
      }
      k++;
      return '<path' + CAP + ' stroke="' + mul(col, .66) + '" stroke-width=".62"' + at + ' d="' + back.get() + '"/><path' + CAP + ' stroke="' + col + '" stroke-width=".66"' + at + ' d="' + front.get() + '"/>' +
        (hi ? '<path class="gm-h" style="animation-delay:-' + f2((k * .53) % 3.6) + 's"' + CAP + ' stroke="' + lift(col, .55) + '" stroke-opacity=".75" stroke-width=".15" d="' + hi.get() + '"/>' : '');
    });
  }
  var CLOTH_T = [[1, '#FFF7DE'], [3, '#F8F0FF'], [6, '#EFEBF7'], [10, '#DFE4F1'], [12, '#D7EFFA']], CLOTH_B = [[1, '#F5E4B5'], [3, '#E7DAF6'], [6, '#DCD6EA'], [10, '#C2CAE2'], [12, '#AAD6EF']];
  var GRID = (function () { var d = '', i; for (i = 1; i < 32; i++) d += 'M' + i + ' -.3V32.3M-.3 ' + i + 'H32.3'; return d; })();
  var HOOP_O = rr(-2, -2, 34, 34, 3.6), HOOP_I = rr(-.3, -.3, 32.3, 32.3, 1.5);
  function stitchStage(n, u) {
    return '<defs><linearGradient id="ta' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + ramp(n, CLOTH_T) + '"/><stop offset="1" stop-color="' + ramp(n, CLOTH_B) + '"/></linearGradient>' +
      '<linearGradient id="tb' + u + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E9C990"/><stop offset=".55" stop-color="#C79A5E"/><stop offset="1" stop-color="#A57842"/></linearGradient></defs>' +
      '<path fill="url(#tb' + u + ')" fill-rule="evenodd" d="' + HOOP_O + HOOP_I + '"/>' +
      '<path fill="url(#ta' + u + ')" d="' + HOOP_I + '"/><path fill="none" stroke="#7B6A4A" stroke-opacity=".2" stroke-width=".06" d="' + GRID + '"/>' +
      '<path fill="none" stroke="#5A3B17" stroke-opacity=".3" stroke-width=".4" d="' + rr(-.1, -.1, 32.1, 32.1, 1.4) + '"/>' +
      '<path fill="none" stroke="#FFF" stroke-opacity=".5" stroke-width=".28" d="' + rr(-1.75, -1.75, 33.75, 33.75, 3.4) + '"/>' +
      '<rect x="13.9" y="-2" width="4.2" height="1.9" rx=".5" fill="#A9AAB8"/><path d="M14.4 -1.2h3.2" stroke="#6B6C7C" stroke-width=".3" stroke-linecap="round"/><rect x="14.4" y="-1.9" width="3.2" height=".5" rx=".25" fill="#E4E5EE"/>';
  }

  /* ---------- سدو: woven squares on a rug ---------- */
  function weaveBody(body, lite) {
    var k = 0;
    return conv(body, function (col, at, r) {
      var base = '', bars = pen(), hi = lite ? null : pen(), i, j, x, y, h;
      for (i = 0; i < r.length; i++) {
        base += 'M' + r[i][0] + ' ' + r[i][1] + 'h' + r[i][2] + 'v1h-' + r[i][2] + 'z';
        for (j = 0; j < r[i][2]; j++) {
          x = r[i][0] + j; y = r[i][1]; h = ((x + y) & 1) === 0;
          if (h) { bars.add(x + .3, y + .5, .4, 0); if (hi) hi.add(x + .3, y + .34, .4, 0); } else { bars.add(x + .5, y + .3, 0, .4); if (hi) hi.add(x + .34, y + .3, 0, .4); }
        }
      }
      k++;
      return '<path fill="' + mul(col, .5) + '"' + at + ' d="' + base + '"/><path' + CAP + ' stroke="' + col + '" stroke-width=".66"' + at + ' d="' + bars.get() + '"/>' +
        (hi ? '<path class="gm-h" style="animation-delay:-' + f2((k * .61) % 3.6) + 's"' + CAP + ' stroke="' + lift(col, .5) + '" stroke-opacity=".7" stroke-width=".15" d="' + hi.get() + '"/>' : '');
    });
  }
  var WARP = (function () { var d = '', i; for (i = 1; i < 32; i++) d += 'M' + i + ' -.3V32.3'; return d; })();
  var WOOL_T = [[1, '#EFDDB0'], [3, '#E8D8C4'], [6, '#DDD2C3'], [10, '#CCD0DC'], [12, '#BBD5E8']], WOOL_B = [[1, '#D9C08A'], [3, '#D0BEA6'], [6, '#C2B5A4'], [10, '#ADB5C8'], [12, '#93B8D4']];
  /* the thin coloured lines of a Sadu band, running the long way */
  var PIN = '<path fill="#B4442F" fill-opacity=".55" d="M2.35 -.3h.3v32.6h-.3zM29.35 -.3h.3v32.6h-.3z"/><path fill="#1B1233" fill-opacity=".35" d="M3.1 -.3h.12v32.6h-.12zM28.78 -.3h.12v32.6h-.12z"/>';
  var DIA = function (x, y) { return 'M' + f2(x) + ' ' + f2(y - .46) + 'l.46 .46l-.46 .46l-.46 -.46z'; };
  function weaveStage(n, u) {
    var a = ramp(n, WOOL_T), b = ramp(n, WOOL_B);
    return '<defs><linearGradient id="wa' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient></defs>' +
      '<path fill="#F1E7D0" d="' + rr(-2, -2, 34, 34, 2.4) + '"/><path fill="#B4442F" d="' + rr(-1.5, -1.5, 33.5, 33.5, 1.9) + '"/><path fill="#1B1233" d="' + rr(-.95, -.95, 32.95, 32.95, 1.5) + '"/><path fill="#D8B66A" d="' + rr(-.6, -.6, 32.6, 32.6, 1.2) + '"/>' +
      '<path fill="url(#wa' + u + ')" d="' + FIELD + '"/><path fill="none" stroke="#5A4630" stroke-opacity=".13" stroke-width=".09" d="' + WARP + '"/>' + PIN +
      '<path fill="#F1E7D0" d="' + DIA(-1.25, -1.25) + DIA(33.25, -1.25) + DIA(-1.25, 33.25) + DIA(33.25, 33.25) + '"/>';
  }

  /* ---------- فسيفساء: glazed tiles ---------- */
  /* a run of cells is one dashed line: a dash is a tile, a gap is the grout (every run starts at the left of its first tile, so the dashes fall on the cells) */
  var DASH = ' stroke-dasharray=".86 .14"';
  function mosaicBody(body, lite, sparks) {
    var k = 0;
    return conv(body, function (col, at, r) {
      var d = '', dh = '', i, x, y, w, j;
      for (i = 0; i < r.length; i++) {
        x = r[i][0]; y = r[i][1]; w = r[i][2];
        d += 'M' + f2(x + .07) + ' ' + f2(y + .5) + 'h' + f2(w - .14);
        if (!lite) dh += 'M' + f2(x + .12) + ' ' + f2(y + .22) + 'h' + f2(w - .14);   // a glint at the top left of each tile: a dash of .3 every 1 cell
        if (sparks && sparks.pick) for (j = 0; j < w; j++) if (sparks.pick(x + j, y)) sparks.list.push([x + j, y]);
      }
      k++;
      return '<path fill="none" stroke="' + col + '" stroke-width=".86"' + DASH + at + ' d="' + d + '"/>' +
        (lite ? '' : '<path fill="none" stroke="' + lift(col, luma(col) < 90 ? .3 : .5) + '" stroke-opacity="' + (luma(col) < 90 ? '.55' : '.85') + '" stroke-width=".17" stroke-dasharray=".3 .7"' + at + ' d="' + dh + '"/>');
    });
  }
  /* the same number from the same cell, always: tiles that sparkle are chosen by a hash of their place */
  function hash(x, y) { var h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function mosaicStage(n, u) {
    var side = function (c, off) {   // one colour of the tiles along the four sides: a dashed line along each side, every other tile
      var s = off, e = 32.7 - off;
      return '<path fill="none" stroke="' + c + '" stroke-width="1.5" stroke-dasharray="1.7 2.1" d="M' + f2(-.35 + off) + ' -1.15h' + f2(32.7 - off) + 'M' + f2(-.35 + off) + ' 33.15h' + f2(32.7 - off) + 'M-1.15 ' + f2(-.35 + off) + 'v' + f2(32.7 - off) + 'M33.15 ' + f2(-.35 + off) + 'v' + f2(32.7 - off) + '"/>';
    };
    var c1 = '#F4ECDA', c2 = ramp(n, [[1, '#2F4F8F'], [6, '#2B4A86'], [12, '#1F7FA8']]);
    return '<defs><pattern id="mp' + u + '" width="2" height="2" patternUnits="userSpaceOnUse"><path fill="#E3C572" d="M.04 .04h.92v.92h-.92z"/><path fill="#DBB962" d="M1.04 .04h.92v.92h-.92z"/><path fill="#D6B25A" d="M.04 1.04h.92v.92h-.92z"/><path fill="#E8CB7C" d="M1.04 1.04h.92v.92h-.92z"/></pattern></defs>' +
      '<path fill="#0E0A20" d="' + rr(-2, -2, 34, 34, 2.4) + '"/>' + side(c1, 0) + side(c2, 1.9) +
      '<path fill="#D8B66A" d="M-1.9 -1.9h1.5v1.5h-1.5zM32.4 -1.9h1.5v1.5h-1.5zM-1.9 32.4h1.5v1.5h-1.5zM32.4 32.4h1.5v1.5h-1.5z"/>' +
      '<path fill="#8F6B27" d="' + FIELD + '"/><path fill="url(#mp' + u + ')" d="' + FIELD + '"/>';
  }

  /* ---------- the three framed looks ---------- */
  function framed(st, n, opt) {
    n = clampN(n);
    var tag = 'k' + st, u = tag + n + (opt.uid || '');
    if (opt.stage === false) {   // the settings icon: the plain pixel sprite, which is crisp at 32px
      var p = PET.pix(n, { ch: PET.pxHas && PET.pxHas(opt.ch) ? opt.ch : 'camel', uid: tag + (opt.uid || ''), stage: false, pat: opt.pat, label: opt.label, attrs: opt.attrs });
      return p.replace('class="pt px ', 'class="pt px prf-' + st + ' ');
    }
    var sp = sprite(n, opt, tag), lite = !!opt.lite, head = root(sp.head, 'prf prf-' + st, VB), body, stage, sparks = null, g = '';
    if (st === 't') { body = stitchBody(sp.body, lite); stage = stitchStage(n, u); }
    else if (st === 'w') { body = weaveBody(sp.body, lite); stage = weaveStage(n, u); }
    else {
      sparks = lite ? null : { list: [], pick: function (x, y) { return sparks.list.length < 7 && hash(x, y) < .03; } };
      body = mosaicBody(sp.body, lite, sparks); stage = mosaicStage(n, u);
      if (sparks && sparks.list.length) { g = '<g class="mz-g">'; sparks.list.forEach(function (c, i) { g += '<path class="mz-s" style="animation-delay:-' + f2((i * .83) % 3.2) + 's" fill="#fff" fill-opacity=".6" d="M' + (c[0] + .07) + ' ' + (c[1] + .07) + 'h.86v.86h-.86z"/>'; }); g += '</g>'; }
    }
    /* the water of mood 12 stays inside the field */
    body = body.replace('<path d="M0 0h32v32H0z"/>', '<path d="' + FIELD + '"/>');
    return head + stage + body + g + '</svg>';
  }

  /* ---------- وهج: the soft drawing, lit from inside ---------- */
  function hsl(c) {
    var a = rgb(c), r = a[0] / 255, g = a[1] / 255, b = a[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d > 0) { s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    return [h, s, l];
  }
  function unhsl(h, s, l) {
    var q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, t = function (v) { v = (v + 1) % 1; return v < 1 / 6 ? p + (q - p) * 6 * v : v < .5 ? q : v < 2 / 3 ? p + (q - p) * (2 / 3 - v) * 6 : p; };
    return hex([t(h + 1 / 3) * 255, t(h) * 255, t(h - 1 / 3) * 255]);
  }
  /* the colours turned up: more colour, and the middle tones lighter, while the darks (outlines, pupils) stay dark so the face still reads */
  var vcache = {};
  function vivid(c) {
    var k = c.toLowerCase(), a, s, l;
    if (vcache[k]) return vcache[k];
    a = hsl(c); l = a[2]; s = a[1];
    if (l >= .25) { s = Math.min(1, s * 1.25 + (s > .06 ? .12 : 0)); l = l < .6 ? l + (.62 - l) * .32 : l; }
    return (vcache[k] = unhsl(a[0], s, l));
  }
  var HALO = ['', '#FFD45C', '#FFA8D2', '#B48CFF', '#8FA4FF', '#6FC3FF', '#5FD8E8', '#7ADFC0', '#B6D86B', '#FFC857', '#FF9A6B', '#FF6F8E', '#4DD0FF'];
  var STARS = [[24, 30, 1.6, 0], [170, 22, 1.2, .7], [36, 118, 1.1, 1.4], [184, 96, 1.5, .3], [150, 52, 1, 1.1], [18, 70, 1.3, 1.9], [176, 150, 1.1, 2.2], [60, 20, 1, .5], [112, 14, 1.4, 1.6], [190, 60, 1, 2.5]];
  function glow(n, opt) {
    opt = opt || {}; n = clampN(n);
    if (opt.stage === false) return PET.svg(n, { ch: opt.ch, uid: 'w' + (opt.uid || ''), stage: false, pat: opt.pat, label: opt.label, attrs: opt.attrs });
    var u = 'n' + n + (opt.uid || ''), lite = !!opt.lite, hc = HALO[n] || HALO[3];
    var s = PET.svg(n, { ch: opt.ch, uid: 'w' + (opt.uid || ''), flat: true, bare: n === 12, pat: opt.pat, label: opt.label, attrs: opt.attrs });
    var a = s.indexOf('</defs>'), b = s.lastIndexOf('</svg>'); if (a < 0 || b < 0) return s;
    var head = s.slice(0, a).replace('class="pt ', 'class="pt prf-n '), inner = s.slice(a + 7, b).replace(/(fill|stroke)="(#[0-9A-Fa-f]{3,6})"/g, function (all, k, c) { return k + '="' + vivid(c) + '"'; });
    var defs = '<linearGradient id="nv' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + mix('#1C1442', hc, .1) + '"/><stop offset="1" stop-color="#0B0820"/></linearGradient>' +
      '<radialGradient id="np' + u + '" cx=".5" cy=".84" r=".5"><stop offset="0" stop-color="' + hc + '" stop-opacity=".5"/><stop offset="1" stop-color="' + hc + '" stop-opacity="0"/></radialGradient>' +
      '<clipPath id="nc' + u + '"><rect x="4" y="4" width="192" height="192" rx="44"/></clipPath>' +
      '<filter id="nf' + u + '" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="1.7" result="d"/>' +
      '<feFlood flood-color="#FFFFFF" flood-opacity=".95"/><feComposite in2="d" operator="in" result="rim"/>' +
      '<feGaussianBlur in="d" stdDeviation="5" result="hb"/><feFlood flood-color="' + hc + '" flood-opacity=".95"/><feComposite in2="hb" operator="in" result="h1"/>' +
      '<feGaussianBlur in="d" stdDeviation="13" result="hb2"/><feFlood flood-color="' + hc + '" flood-opacity=".6"/><feComposite in2="hb2" operator="in" result="h2"/>' +
      '<feMerge><feMergeNode in="h2"/><feMergeNode in="h1"/><feMergeNode in="rim"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
    var stars = '', i;
    if (!lite) for (i = 0; i < STARS.length; i++) stars += '<circle class="nw-s" style="animation-delay:-' + STARS[i][3] + 's" cx="' + STARS[i][0] + '" cy="' + STARS[i][1] + '" r="' + STARS[i][2] + '" fill="#fff"/>';
    return head + defs + '</defs>' +
      '<rect x="4" y="4" width="192" height="192" rx="44" fill="url(#nv' + u + ')"/><rect x="4" y="4" width="192" height="192" rx="44" fill="url(#np' + u + ')"/>' +
      '<g clip-path="url(#nc' + u + ')">' + stars + '<g class="nw-f"><g' + (lite ? '' : ' filter="url(#nf' + u + ')"') + '>' + inner + '</g></g></g></svg>';
  }

  /* ---------- registering ---------- */
  function can(st, ch) { return st === 'n' ? true : (st === 't' || st === 'w' || st === 'm') ? !!(PET.pxHas && PET.pxHas(ch)) : baseCan(st, ch); }
  function paint(st, n, opt) {
    opt = opt || {};
    if ((st === 't' || st === 'w' || st === 'm') && can(st, opt.ch)) return framed(st, n, opt);
    if (st === 'n') return glow(n, opt);
    return basePaint(st, n, opt);
  }
  PET.LOOKS.push(['t', 'تطريز'], ['w', 'سدو'], ['m', 'فسيفساء'], ['n', 'وهج']);
  PET.LOOKD = PET.LOOKD || {};
  PET.LOOKD.t = 'غرز تطريز على قماش'; PET.LOOKD.w = 'خيوط سدو منسوجة'; PET.LOOKD.m = 'بلاط فسيفساء صغير'; PET.LOOKD.n = 'وهج مضيء بالليل';
  PET.stitch = function (n, o) { return framed('t', n, o || {}); }; PET.weave = function (n, o) { return framed('w', n, o || {}); }; PET.mosaic = function (n, o) { return framed('m', n, o || {}); }; PET.glow = glow;
  PET.paint = paint; PET.canLook = can;

  /* the motion: the highlights twinkle (gm-h, from pet-looks.js), the tiles that catch the light, the night panel breathes and its stars blink */
  PET.lkcss = (PET.lkcss || '') +
    '.mz-s{opacity:0;animation:mz-s 3.2s ease-in-out infinite}@keyframes mz-s{0%,100%{opacity:0}45%,55%{opacity:.6}}' +
    '.nw-f{animation:nw-f 3.4s ease-in-out infinite}@keyframes nw-f{0%,100%{opacity:1}50%{opacity:.84}}' +
    '.nw-s{animation:nw-s 2.6s ease-in-out infinite}@keyframes nw-s{0%,100%{opacity:.2}50%{opacity:.95}}';
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
