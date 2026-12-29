/* pet-px.js: the pixel look of the companion. Each character is drawn on a 32 x 32 grid from a few shapes (ellipses, polygons, lines), lit from the upper left in three tones,
   outlined, then given a hand-made pixel face and props; the grid is built when asked and cached. Needs pet-art.js first (the colours and the twelve moods). String-only: no images, no canvas. */
/* pet-px.js: the pixel look. Every character is drawn on a 32 x 32 grid from a few shapes (ellipses, polygons, lines), lit from the upper left in three tones,
   outlined, then given a hand-made pixel face and props. Nothing is stored: the grid is built when asked and cached. String-only, no images, no canvas. */
(function (W) {
  'use strict';
  var PET = W.PET = W.PET || {}, N = 32, OL = '#3A2A52', DK = '#2D1E55', LX = -.62, LY = -.78;
  var CH = Object.create(null), CACHE = Object.create(null);   /* no prototype, see pet-art.js */
  function M(k) { var t = PET.MAT || {}; return t[k] || t.sand || ['#FFEBC9', '#F3CF93', '#D3A268']; }
  function ext(a, b) { var k, o = {}; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
  var TRIM = { n: ['gold'], j: ['red', 'blue', 'leaf', 'gold'], m: ['gold', 'red', 'gold', 'blue', 'gold', 'leaf'] };
  /* ---------- the grid ---------- */
  function grid() { var a = [], i; for (i = 0; i < N * N; i++) a.push(null); return a; }
  function ctx(pat, m) { return { c: grid(), pat: TRIM[pat] ? pat : 'm', m: m, A: {} }; }
  function put(g, x, y, col) { x = Math.round(x); y = Math.round(y); if (col && x >= 0 && x < N && y >= 0 && y < N) g.c[y * N + x] = col; }
  function has(g, x, y) { return x >= 0 && x < N && y >= 0 && y < N && !!g.c[y * N + x]; }
  function dm(g, i) { var s = TRIM[g.pat]; return M(s[((i | 0) % s.length + s.length) % s.length])[1]; }
  function pick(mat, b, o) {
    if (mat.charAt(0) === '#') return mat;
    var m = M(mat); if (o && o.flat) return m[1];
    return b > (o && o.hi != null ? o.hi : .42) ? m[0] : b < (o && o.lo != null ? o.lo : -.4) ? m[2] : m[1];
  }
  var D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  /* pix = [[x, y, light]]; o.ol = a ring of the outline colour round the part (true = the dark one) */
  function paint(g, pix, mat, o) {
    o = o || {}; var i, j, set = {};
    if (o.ol) {
      for (i = 0; i < pix.length; i++) set[pix[i][0] + ',' + pix[i][1]] = 1;
      var oc = o.ol === true ? OL : o.ol;
      for (i = 0; i < pix.length; i++) for (j = 0; j < 4; j++) { var qx = pix[i][0] + D4[j][0], qy = pix[i][1] + D4[j][1]; if (!set[qx + ',' + qy]) put(g, qx, qy, oc); }
    }
    for (i = 0; i < pix.length; i++) put(g, pix[i][0], pix[i][1], pick(mat, pix[i][2], o));
  }
  function ell(g, cx, cy, rx, ry, mat, o) {
    var pix = [], x, y, dx, dy;
    for (y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      dx = (x + .5 - cx) / rx; dy = (y + .5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) pix.push([x, y, dx * LX + dy * LY]);
    }
    paint(g, pix, mat, o);
  }
  function poly(g, pts, mat, o) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i, j, x, y, pix = [];
    for (i = 0; i < pts.length; i++) { x0 = Math.min(x0, pts[i][0]); x1 = Math.max(x1, pts[i][0]); y0 = Math.min(y0, pts[i][1]); y1 = Math.max(y1, pts[i][1]); }
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2 || 1, ry = (y1 - y0) / 2 || 1;
    for (y = Math.floor(y0); y < Math.ceil(y1); y++) for (x = Math.floor(x0); x < Math.ceil(x1); x++) {
      var px = x + .5, py = y + .5, ins = false;
      for (i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
        if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) ins = !ins;
      }
      if (ins) pix.push([x, y, (px - cx) / rx * LX + (py - cy) / ry * LY]);
    }
    paint(g, pix, mat, o);
  }
  function rect(g, x, y, w, h, mat, o) {
    var pix = [], i, j;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) pix.push([x + i, y + j, (i === 0 || j === 0 ? .5 : 0) - (i === w - 1 || j === h - 1 ? .5 : 0) * (w > 2 && h > 2 ? 1 : 0)]);
    paint(g, pix, mat, o);
  }
  function line(g, x0, y0, x1, y1, col, th, o) {
    th = th || 1; var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1, i, a, b, pix = [];
    for (i = 0; i <= n; i++) {
      var x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      for (a = 0; a < th; a++) for (b = 0; b < th; b++) pix.push([Math.round(x - th / 2 + .5) + a, Math.round(y - th / 2 + .5) + b, 0]);
    }
    paint(g, pix, col, ext({ flat: 1 }, o));
  }
  /* the dark line round the whole drawing */
  function outline(g) {
    var add = [], x, y;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) if (!g.c[y * N + x] && (has(g, x + 1, y) || has(g, x - 1, y) || has(g, x, y + 1) || has(g, x, y - 1))) add.push(y * N + x);
    for (var i = 0; i < add.length; i++) g.c[add[i]] = OL;
  }
  /* a hand-made bitmap: rows of letters, '.' is empty; pal maps a letter to a colour */
  var PAL = { D: DK, W: '#FFFFFF', G: '#F3C44F', g: '#BB8624', L: '#FFF0B8', P: '#FF8FA3', R: '#5B1F3C', B: '#80CDF5', b: '#3F9AD6', K: '#E5484D', k: '#B02A32', V: '#A482EA', v: '#6F49BE', S: '#F4A0B0', Y: '#F7E26B', Z: '#7351C6', E: '#58B86D', e: '#2E8052' };
  function bmp(g, rows, x, y, pal) {
    var i, j, c; for (j = 0; j < rows.length; j++) for (i = 0; i < rows[j].length; i++) { c = rows[j].charAt(i); if (c !== '.' && c !== ' ') put(g, x + i, y + j, (pal && pal[c]) || PAL[c]); }
  }
  PET.pxK = { N: N, OL: OL, ctx: ctx, put: put, has: has, ell: ell, poly: poly, rect: rect, line: line, outline: outline, bmp: bmp, dm: dm, M: M, ext: ext, PAL: PAL, grid: grid, CH: CH, CACHE: CACHE, DK: DK };
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
(function (W) {
  'use strict';
  var PET = W.PET = W.PET || {}, K = PET.pxK, N = K.N, put = K.put, bmp = K.bmp, ext = K.ext;
  var STAGE = { 1: ['#FFF4D2', '#F5D687'], 2: ['#FFEDF3', '#F7CBE0'], 3: ['#F8E9FF', '#DDC8F8'], 4: ['#F0E9FB', '#D9CCF1'], 5: ['#EEEBF5', '#DAD5E8'], 6: ['#EAE7F2', '#D5CFE3'], 7: ['#E6E3F0', '#D0CBDF'], 8: ['#E2DEEC', '#C9C3DA'], 9: ['#DED9E8', '#BFB7D2'], 10: ['#D5D6E6', '#B4BAD6'], 11: ['#CBD0E2', '#A9B2D0'], 12: ['#C5E5F6', '#8EC6EA'] };
  function hx(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function mix(a, b, t) { var x = hx(a), y = hx(b), i, o = '#'; for (i = 0; i < 3; i++) { var v = Math.round(x[i] + (y[i] - x[i]) * t).toString(16); o += v.length < 2 ? '0' + v : v; } return o.toUpperCase(); }
  /* ---------- the faces: the same twelve moods for every character ---------- */
  var EYE = {
    round: { r: ['WD', 'DD', 'DD'], w: 2, h: 3, lash: 1, shut: ['DD'] },
    cry: { r: ['WD', 'DD', 'DD'], w: 2, h: 3, lash: 1, shut: ['DD'], tear: 1 },
    coin: { r: ['gGg', 'GWG', 'gGg'], w: 3, h: 3, lash: 1, shut: ['GGG'] },
    arc: { r: ['.D.', 'D.D'], w: 3, h: 2 },
    calm: { r: ['D.D', '.D.'], w: 3, h: 2 },
    look: { r: ['WWW', 'DDW', 'DDW'], w: 3, h: 3, lash: 1, shut: ['DDD'] },
    spiral: { r: ['D.D', '.D.', 'D.D'], w: 3, h: 3, alt: ['.D.', 'DDD', '.D.'] }
  };
  var MOUTH = {
    grin: ['DDDDD', '.DPD.'], open: ['DDD', '.D.'], smile: ['D.D', '.D.'], flat: ['DDD'], wave: ['.D.D.', 'D.D.D'],
    oh: ['DD', 'DD'], frown: ['.D.', 'D.D'], shock: ['DDD', 'DPD', 'DDD']
  };
  var MOUTHS = { grin: ['DDD', '.D.'], wave: ['D.D'] };   // narrower ones for a small face
  var BROW = { worry: [['.DD'], ['DD.']], sad: [['..D', 'DD.'], ['D..', '.DD']] };
  var BLUSH = '#FF9FB5';
  /* A = { x, y, ex, my, sm, lash }: x, y = the middle between the eyes; ex = the distance between the eyes; my = rows from the eyes down to the mouth */
  function face(m, A) {
    var f = K.ctx('m', m), fo = K.ctx('m', m), ec = K.ctx('m', m), tr = K.ctx('m', m), sp = K.ctx('m', m);
    var e = EYE[m.eyes], ex = A.ex || 5, fx = A.x, fy = A.y, i, side, x0, y0, rows;
    for (side = -1; side <= 1; side += 2) {
      x0 = Math.round(fx + side * ex / 2 - e.w / 2); y0 = Math.round(fy - e.h / 2);
      bmp(m.eyes === 'spiral' ? sp : fo, e.r, x0, y0);
      if (e.alt) bmp(tr, e.alt, x0, y0);
      if (e.shut) bmp(ec, e.shut, x0, y0 + Math.floor(e.h / 2));
      if (A.lash && e.lash) put(f, side < 0 ? x0 - 1 : x0 + e.w, y0, K.DK);
      if (e.tear) put(tr, side < 0 ? x0 : x0 + 1, y0 + e.h + 1, '#8FD6FF');
      if (m.brows) bmp(f, BROW[m.brows][side < 0 ? 0 : 1], x0 - (side < 0 ? 0 : 1), y0 - BROW[m.brows][0].length - 1);
      if (m.blush > .25) { var bx = side < 0 ? x0 - 2 : x0 + e.w + 1; put(f, bx, y0 + e.h + 1, BLUSH); if (m.blush > .6) put(f, bx + (side < 0 ? 1 : -1) * 0 + (side < 0 ? -1 : 1), y0 + e.h + 1, BLUSH); }
    }
    rows = (A.sm && MOUTHS[m.mouth]) || MOUTH[m.mouth];
    if (!A.nm) bmp(f, rows, Math.round(fx - rows[0].length / 2), Math.round(fy + (A.my == null ? 4 : A.my)));   // A.nm: no mouth (a bird: its beak is drawn by the character)
    return { f: f, o: fo, c: ec, t: tr, s: sp };
  }
  PET.pxFace = face;
  /* ---------- props ---------- */
  var CROWN = ['G..K..G', 'GG.G.GG', 'GGGGGGG', 'ggGLGgg'];
  var GARL = ['.Y.W.S.Y.', 'EEEEEEEEE', '.e.EeE.e.'];
  var COIN = ['gGg', 'GWG', 'gGg'];
  var SPARK = ['.W.', 'WWW', '.W.'];
  var HEART = ['.S.S.', 'SSSSS', '.SSS.', '..S..'];
  var CUP = ['WWWWWW.', 'WRRRRWW', '.WWWWW.', '..WWW..'];
  var DROP = ['.B', 'BB', 'BB'];
  var CLOUD = ['..WWW.....', '.WWWWWW...', 'WWWWWWWWW.', '.WWWWWWWW.'];
  var DATE = ['.D.', 'DDD'];
  var PURSE = ['.fff.', 'fffff', 'fFFFf', 'fffff'];
  var BALLOON = ['.KKK.', 'KWKKK', 'KWKKK', 'KKKKk', 'KKKkk', '.KKk.', '..k..', '..D..', '.D...', '..D..', '.D...'];
  var COIN4 = ['.gg.', 'gGWg', 'gGGg', '.gg.'];
  function layer(cls, rows, x, y, pal, style) { var g = K.ctx('m', {}); bmp(g, rows, x, y, pal); return { cls: cls, c: g.c, style: style }; }
  function props(n, A, pat) {
    var L = [], h = A.hat || { x: 15, y: 5 }, hy = Math.max(h.y, 3), i, t = A.top == null ? 4 : A.top;
    if (n === 1) {
      L.push(pat === 'j' ? layer('px-hat', GARL, Math.round(h.x - 4), hy - 2) : layer('px-hat', CROWN, Math.round(h.x - 3), hy - 3));
      L.push(layer('px-fall', COIN, 24, 5, null, 'animation-delay:0s'), layer('px-fall', COIN, 28, 11, null, 'animation-delay:.6s'), layer('px-fall', COIN, 21, 1, null, 'animation-delay:1.1s'), layer('px-fall', COIN, 1, 17, null, 'animation-delay:.3s'));
      L.push(layer('px-tw', SPARK, 27, 6, null, 'animation-delay:.2s'), layer('px-tw', SPARK, 1, 21, null, 'animation-delay:.8s'));
    } else if (n === 2) {
      L.push(layer('px-bob', BALLOON, 26, 1, { D: '#7A6AA8' }), layer('px-tw', SPARK, 21, 3, { W: '#F3C44F' }), layer('px-tw', SPARK, 3, 14, { W: '#F3C44F' }, 'animation-delay:.9s'), layer('px-tw', SPARK, 1, 6, { W: '#A482EA' }, 'animation-delay:.5s'));
    } else if (n === 3) {
      L.push(layer('px-tw', SPARK, 24, 6, { W: '#F3C44F' }), layer('px-tw', SPARK, 28, 12, { W: '#A482EA' }, 'animation-delay:.5s'), layer('px-tw', SPARK, 3, 14, { W: '#F3C44F' }, 'animation-delay:.9s'));
      L.push(layer('px-hr', HEART, 20, 2, null, 'animation-delay:.2s'), layer('px-hr', HEART, 27, 5, null, 'animation-delay:.9s'));
    } else if (n === 4) {
      L.push(layer('px-cup', CUP, 1, 24), layer('px-st', ['D', ' ', 'D'], 3, 20, { D: '#B7A4E8' }), layer('px-st', ['D', ' ', 'D'], 5, 20, { D: '#B7A4E8' }, 'animation-delay:.9s'), layer('px-tw', SPARK, 27, 9, { W: '#F3C44F' }));
    } else if (n === 6) {
      L.push(layer('px-bob', COIN4, 3, 23), layer('px-tw', SPARK, 8, 21, { W: '#FFFFFF' }, 'animation-delay:.4s'));
    } else if (n === 7) {
      var s = A.sweat || { x: 20, y: 8 };
      L.push(layer('px-drip', DROP, s.x, s.y));
    } else if (n === 8) {
      var s2 = A.sweat || { x: 20, y: 8 };
      L.push(layer('px-drip', DROP, s2.x, s2.y), layer('px-drip', DROP, s2.x + 4, s2.y + 4, null, 'animation-delay:.9s'));
    } else if (n === 9) {
      var b = A.belly || { x: 16, y: 20 };
      L.push(layer('px-gr', ['.D.D.', 'D.D.D'], b.x - 2, b.y, { D: '#7A6AA8' }), layer('px-cup', DATE, 2, 26, { D: '#8A4F2E' }));
    } else if (n === 10) {
      var c0 = Math.round(A.cx || 16), y0 = Math.max(0, Math.round(t) - 8);
      L.push(layer('px-cloud', CLOUD, c0 - 5, y0, { W: '#E1E5F4' }), layer('px-cup', PURSE, 1, 24, { f: '#6F4428', F: '#A06E48' }));
    } else if (n === 11) {
      var cx = Math.round(A.cx || 16), cy = Math.max(0, Math.round(t) - 9);
      L.push(layer('px-cloud', CLOUD, cx - 5, cy, { W: '#CDD3EA' }));
      for (i = 0; i < 3; i++) L.push(layer('px-rain', ['B', 'B'], cx - 3 + i * 3, cy + 5, null, 'animation-delay:' + (i * .5) + 's'));
      L.push(layer('px-cup', PURSE, 1, 24, { f: '#6F4428', F: '#A06E48' }));
    }
    return L;
  }
  PET.pxProps = props;
  /* ---------- the stage, the shadow, the water, the ring ---------- */
  var TILE = 'M2 0h28v1h1v1h1v28h-1v1h-1v1H2v-1H1v-1H0V2h1V1h1z';
  function stage(n, uid) {
    var s = STAGE[n], a = s[0], b = s[1], id = uid + 'kt';
    return '<clipPath id="' + id + '"><path d="' + TILE + '"/></clipPath><g clip-path="url(#' + id + ')">' +
      '<rect width="32" height="10" fill="' + a + '"/><rect y="10" width="32" height="9" fill="' + mix(a, b, .3) + '"/><rect y="19" width="32" height="9" fill="' + mix(a, b, .62) + '"/><rect y="28" width="32" height="4" fill="' + b + '"/></g>';
  }
  function shadow(A) { var x = Math.round(A.fx || 16), w = Math.round((A.fw || 9)); return '<path fill="#2A1B4E" opacity=".2" d="M' + (x - w) + ' 28h' + 2 * w + 'v1h-' + 2 * w + 'zM' + (x - w + 2) + ' 29h' + (2 * w - 4) + 'v1h-' + (2 * w - 4) + 'z"/>'; }
  function water(uid) {
    var d1 = '', d2 = '', x, id = 'wc' + (uid || '');
    for (x = -8; x < 40; x += 8) { d1 += 'M' + x + ' 25h4v1h-4zM' + (x + 4) + ' 26h4v1h-4z'; d2 += 'M' + x + ' 26h4v1h-4zM' + (x + 4) + ' 25h4v1h-4z'; }
    /* the waves are drawn wider than the picture so they can slide in whole pixels; the clip keeps them inside it (the svg lets props spill out on purpose) */
    return '<clipPath id="' + id + '"><path d="M0 0h32v32H0z"/></clipPath><g clip-path="url(#' + id + ')"><g class="px-wv"><path fill="#8ED2F6" d="' + d1 + '"/><path fill="#5BA9E0" d="' + d2 + '"/></g><path fill="#5BA9E0" d="M0 27h32v5H0z"/><path fill="#3E86C8" d="M0 29h32v3H0z"/><path fill="#8ED2F6" opacity=".7" d="M5 28h2v1H5zM17 30h3v1h-3zM26 28h2v1h-2z"/></g>';
  }
  function ring(R) {
    var g = K.ctx('m', {}), cx = R.x, cy = R.y, rx = R.rx, ry = R.ry, x, y, dx, dy, k = 0;
    for (y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 2); y++) for (x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
      dx = (x + .5 - cx) / (rx + 1); dy = (y + .5 - cy) / (ry + 1);
      var q = dx * dx + dy * dy, dx2 = (x + .5 - cx) / (rx - 1), dy2 = (y + .5 - cy) / (ry - 1);
      if (q <= 1 && dx2 * dx2 + dy2 * dy2 >= 1 && (y + .5 >= cy - .5 || Math.abs(x + .5 - cx) > rx - 1)) put(g, x, y, ((Math.floor(Math.atan2(y + .5 - cy, x + .5 - cx) / .7) % 2 + 2) % 2) ? '#FFFFFF' : '#E5484D');
    }
    return g;
  }
  PET.pxStage = stage; PET.pxShadow = shadow; PET.pxWater = water; PET.pxRing = ring; PET.pxMix = mix;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
(function (W) {
  'use strict';
  var PET = W.PET = W.PET || {}, K = PET.pxK, N = K.N, CH = K.CH, CACHE = K.CACHE, ell = K.ell, poly = K.poly, rect = K.rect, line = K.line, put = K.put, dm = K.dm;
  /* ---------- the characters ---------- */
  PET.pxAdd = function (c) { CH[c.id] = c; };
  var AN = { 'pt-hop': 'px-hop', 'pt-bob': 'px-bob', 'pt-shiver': 'px-shiver', 'pt-float': 'px-float' };
  function emit(c) {
    var by = {}, x, y, i, k, o = '';
    for (y = 0; y < N; y++) {
      x = 0;
      while (x < N) {
        k = c[y * N + x]; if (!k) { x++; continue; }
        i = x; while (x < N && c[y * N + x] === k) x++;
        (by[k] = by[k] || []).push('M' + i + ' ' + y + 'h' + (x - i) + 'v1h-' + (x - i) + 'z');
      }
    }
    for (k in by) o += '<path fill="' + k + '" d="' + by[k].join('') + '"/>';
    return o;
  }
  function empty(c) { for (var i = 0; i < c.length; i++) if (c[i]) return false; return true; }
  function grp(cls, c, style) { return empty(c) ? '' : '<g' + (cls ? ' class="' + cls + '"' : '') + (style ? ' style="' + style + '"' : '') + '>' + emit(c) + '</g>'; }
  function build(id, n, pat) {
    var m = PET.MOOD[n], g = K.ctx(pat, m), ch = CH[id];
    g.post = []; ch.draw(g, m); K.outline(g); for (var q = 0; q < g.post.length; q++) g.post[q]();
    var A = g.A;
    return { g: g, A: A, fc: PET.pxFace(m, A.face), pr: PET.pxProps(n, A, pat), rg: m.ring && A.ring ? PET.pxRing(A.ring) : null };
  }
  /* opt = { ch, uid, stage, label, attrs, pat } -> an svg string, like PET.svg */
  PET.pix = function (n, opt) {
    opt = opt || {}; n = Math.max(1, Math.min(12, n | 0));
    var id = CH[opt.ch] ? opt.ch : (CH.camel ? 'camel' : Object.keys(CH)[0]), pat = opt.pat === 'n' || opt.pat === 'j' ? opt.pat : 'm', key = id + n + pat;
    var s = CACHE[key] || (CACHE[key] = build(id, n, pat)), m = PET.MOOD[n], uid = 'x' + n + (opt.uid || ''), st = opt.stage !== false, i, o;
    o = '<svg class="pt px pt-s' + n + ' pt-c-' + id + '" viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg"' + (opt.label ? ' role="img" aria-label="' + opt.label + '"' : ' aria-hidden="true"') + (opt.attrs || '') + '>';
    if (st) o += '<defs></defs>' + PET.pxStage(n, uid);
    o += PET.pxShadow(s.A);
    o += '<g class="px-b ' + (AN[m.anim] || 'px-bob') + '">' + emit(s.g.c) + grp('', s.fc.f.c) + (s.rg ? grp('', s.rg.c) : '');
    if (m.eyes === 'spiral') o += grp('px-s1', s.fc.s.c) + grp('px-s2', s.fc.t.c);
    else { o += grp('px-eo', s.fc.o.c) + grp('px-ec', s.fc.c.c) + grp('px-tear', s.fc.t.c); }
    o += '</g>';
    for (i = 0; i < s.pr.length; i++) o += grp(s.pr[i].cls, s.pr[i].c, s.pr[i].style);
    if (n === 12) o += PET.pxWater(uid);
    return o + '</svg>';
  };
  PET.pxHas = function (k) { return !!CH[k]; };
  PET.pxChars = function () { return Object.keys(CH); };
  /* the motion: everything moves in whole pixels, in steps */
  PET.pxcss = '.px{image-rendering:pixelated}' +
    '.px-bob{animation:px-bob 1.6s steps(1) infinite}@keyframes px-bob{0%{transform:translateY(0)}50%{transform:translateY(-1px)}}' +
    '.px-hop{animation:px-hop 1.2s steps(1) infinite}@keyframes px-hop{0%{transform:translateY(0)}25%{transform:translateY(-2px)}45%{transform:translateY(0)}60%{transform:translateY(-1px)}75%{transform:translateY(0)}}' +
    '.px-shiver{animation:px-shiver .5s steps(1) infinite}@keyframes px-shiver{0%{transform:translateX(0)}25%{transform:translateX(-1px)}75%{transform:translateX(1px)}}' +
    '.px-float{animation:px-float 2.4s steps(1) infinite}@keyframes px-float{0%{transform:translateY(0)}50%{transform:translateY(1px)}}' +
    '.px-eo{animation:px-bl 4.6s steps(1) infinite}@keyframes px-bl{0%{opacity:1}93%{opacity:0}96%{opacity:1}}' +
    '.px-ec{opacity:0;animation:px-bc 4.6s steps(1) infinite}@keyframes px-bc{0%{opacity:0}93%{opacity:1}96%{opacity:0}}' +
    '.px-s2{opacity:0}.px-s1{animation:px-sp .8s steps(1) infinite}.px-s2{animation:px-sq .8s steps(1) infinite}@keyframes px-sp{0%{opacity:1}50%{opacity:0}}@keyframes px-sq{0%{opacity:0}50%{opacity:1}}' +
    '.px-tw{animation:px-tw 1.6s steps(1) infinite}@keyframes px-tw{0%{opacity:1}50%{opacity:.2}}' +
    '.px-fall{animation:px-fall 2.4s steps(1) infinite}@keyframes px-fall{0%{opacity:0;transform:translateY(-4px)}12%{opacity:1;transform:translateY(-2px)}35%{transform:translateY(1px)}60%{transform:translateY(4px)}85%{opacity:0;transform:translateY(7px)}}' +
    '.px-hr{animation:px-hr 2s steps(1) infinite}@keyframes px-hr{0%{transform:translateY(0);opacity:1}35%{transform:translateY(-1px)}70%{transform:translateY(-2px);opacity:.6}}' +
    '.px-drip{animation:px-drip 1.8s steps(1) infinite}@keyframes px-drip{0%{transform:translateY(0);opacity:1}40%{transform:translateY(3px)}70%{transform:translateY(6px);opacity:.6}90%{opacity:0}}' +
    '.px-tear{animation:px-tr 1.8s steps(1) infinite}@keyframes px-tr{0%{transform:translateY(0);opacity:1}40%{transform:translateY(1px)}70%{transform:translateY(2px);opacity:.5}90%{opacity:0}}' +
    '.px-rain{animation:px-rain 1.2s steps(1) infinite}@keyframes px-rain{0%{transform:translateY(0);opacity:1}25%{transform:translateY(5px)}50%{transform:translateY(10px)}75%{transform:translateY(15px);opacity:.5}}' +
    '.px-st{animation:px-st 2.4s steps(1) infinite}@keyframes px-st{0%{transform:translateY(0);opacity:1}35%{transform:translateY(-1px)}70%{transform:translateY(-2px);opacity:.5}}' +
    '.px-gr{animation:px-gr 1.4s steps(1) infinite}@keyframes px-gr{0%{opacity:.3}50%{opacity:1}}' +
    '.px-wv{animation:px-wv 2s steps(1) infinite}@keyframes px-wv{0%{transform:translateX(0)}50%{transform:translateX(-4px)}}' +
    '.px.pt-poke{animation:px-poke .4s steps(1)}@keyframes px-poke{0%{transform:scale(1)}25%{transform:scale(1.06,.94)}50%{transform:scale(.96,1.06)}75%{transform:scale(1.02,.98)}}' +
    '@media (prefers-reduced-motion:reduce){.px,.px *{animation:none!important}.px-ec{opacity:0}}body.nomo .px,body.nomo .px *{animation:none!important}';
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
(function (W) {
  'use strict';
  var PET = W.PET, K = PET.pxK, ell = K.ell, poly = K.poly, rect = K.rect, line = K.line, put = K.put, dm = K.dm, OL = K.OL, DK = K.DK;
  function legs(g, xs, y0, y1, mat, hoof) { for (var i = 0; i < xs.length; i++) { rect(g, xs[i], y0, 2, y1 - y0 + 1, Array.isArray(mat) ? mat[i] : mat, { ol: true, flat: 1 }); rect(g, xs[i], y1 - 1, 2, 2, hoof, { flat: 1 }); } }
  /* the template of the hoofed ones: a big round head with a muzzle on a neck, a body, four legs; faces left */
  function quad(g, m, o) {
    var f = m.fat, d = m.droop || 0, p = m.perk, hd = Math.round(d * 2), by = 17.8 - (f - .22) * .4, brx = o.brx + 1.4 * f, bry = o.bry + 1.3 * f;
    legs(g, o.lx, 20, 26, o.lm, o.hoof);
    if (o.legm) o.legm(g);
    o.tail(g, by, d);
    ell(g, 19, by, brx, bry, o.body, { ol: true }); ell(g, 18, by + bry - 1.3, brx * .55, 1.3, o.belly, { flat: 1 });
    if (o.back) o.back(g, by, brx, bry, p);
    poly(g, [[6.4, by + 1.5], [12, by + 1.5], [10.8, 11.5 + hd], [5.8, 11.5 + hd]], o.body, { ol: true, flat: 1 });
    if (o.neck) o.neck(g, hd, by);
    ell(g, 8, 8 + hd, o.hrx, o.hry, o.body, { ol: true });
    ell(g, 8, 11 + hd, o.mrx, o.mry, o.muzzle, { flat: 1 }); put(g, 6.6, 10.6 + hd, o.nose || DK); put(g, 8.4, 10.6 + hd, o.nose || DK);
    o.ears(g, hd, d);
    if (o.post) g.post.push(function () { o.post(g, hd, d); });
    g.A = { face: { x: 8, y: 8 + hd, ex: o.ex, my: 3, lash: 1 }, hat: { x: 8, y: o.hat + hd }, sweat: { x: 14, y: 5 + hd }, top: o.top + hd, cx: 10, belly: { x: 18, y: Math.round(by) }, fx: 16, fw: 12, ring: { x: 19, y: by + 2, rx: 9.6, ry: 4.4 } };
  }
  PET.pxQuad = quad;
  /* ===== camel: the hump under a Sadu blanket ===== */
  PET.pxAdd({ id: 'camel', draw: function (g, m) {
    quad(g, m, { brx: 8.2, bry: 3.9, lx: [9, 12, 21, 24], lm: ['sand', 'sandd', 'sandd', 'sand'], hoof: 'pad', body: 'sand', belly: 'cream', hrx: 5.6, hry: 4.6, mrx: 3.7, mry: 2.1, muzzle: 'cream', ex: 6, hat: 3, top: 3,
      tail: function (g, by, d) { line(g, 28.6, by - 3, 29.6, by + 1 + d * 2, '#D3A268', 1); ell(g, 29.6, by + 2.4 + d * 2, 1.2, 1.7, 'brown', { ol: true, flat: 1 }); },
      back: function (g, by, brx, bry, p) {
        var hr = 2.6 + 2.2 * p, hy = by - bry - hr * .45, i;
        poly(g, [[14.5, hy + hr * .8], [26.5, hy + hr * .8], [27.4, by + 2.8], [13.6, by + 2.8]], 'lav', { ol: true, flat: 1 });
        ell(g, 20.5, hy + hr * .35, 4.8 + .6 * p, hr, 'lav', { ol: true });
        for (i = 0; i < 5; i++) put(g, 16 + i * 2, by - .5, dm(g, i));
        for (i = 0; i < 7; i++) put(g, 14 + i * 2, by + 1.8, dm(g, i + 1));
      },
      ears: function (g, hd, d) { ell(g, 3.4, 4.3 + hd + d, 1.3, 1.8, 'sandd', { ol: true, flat: 1 }); ell(g, 12.6, 4.3 + hd + d, 1.3, 1.8, 'sandd', { ol: true, flat: 1 }); rect(g, 7, 2 + hd, 3, 1, 'brown', { flat: 1 }); put(g, 8, 1 + hd, '#6F4428'); } });
  } });
  /* ===== oryx: white, long horns, a dark mask ===== */
  PET.pxAdd({ id: 'oryx', reg: 'n', draw: function (g, m) {
    quad(g, m, { brx: 8, bry: 3.7, lx: [9, 12, 21, 24], lm: ['white', 'grey', 'grey', 'white'], hoof: 'dark', body: 'white', belly: 'grey', hrx: 5.2, hry: 4.3, mrx: 3.4, mry: 2, muzzle: 'tan', ex: 5.5, hat: 4, top: 1,
      legm: function (g) { var xs = [9, 12, 21, 24]; for (var i = 0; i < 4; i++) rect(g, xs[i], 23, 2, 1, 'tan', { flat: 1 }); },
      tail: function (g, by, d) { line(g, 28.6, by - 3, 29.4, by + 2 + d * 2, '#41375F', 1); ell(g, 29.4, by + 3.4 + d * 2, 1.2, 1.5, 'dark', { flat: 1 }); },
      neck: function (g, hd, by) { rect(g, 6, 16 + hd, 6, 2, 'lav', { flat: 1 }); put(g, 8, 18 + hd, '#F3C44F'); },
      ears: function (g, hd, d) { ell(g, 2.2, 7 + hd + d, 2, 1, 'white', { ol: true, flat: 1 }); ell(g, 13.8, 7 + hd + d, 2, 1, 'white', { ol: true, flat: 1 }); put(g, 1.5, 7 + hd + d, '#F58FB0'); put(g, 14.5, 7 + hd + d, '#F58FB0'); put(g, 4, 9 + hd, '#6F4428'); put(g, 4, 10 + hd, '#6F4428'); put(g, 12, 9 + hd, '#6F4428'); put(g, 12, 10 + hd, '#6F4428'); },
      post: function (g, hd) { line(g, 5, 4 + hd, 14, 0 + hd, '#41375F', 1); line(g, 8, 4 + hd, 17, 0 + hd, '#41375F', 1); put(g, 9, 2 + hd, '#8F86AA'); put(g, 12, 2 + hd, '#8F86AA'); } });
  } });
  /* ===== the idmi gazelle of Farasan: slim, lyre horns, a dark stripe along the side ===== */
  PET.pxAdd({ id: 'gazelle', reg: 'j', draw: function (g, m) {
    quad(g, m, { brx: 7.4, bry: 3.4, lx: [9, 12, 21, 24], lm: ['tan', 'tan', 'tan', 'tan'], hoof: 'fbd', body: 'tan', belly: 'cream', hrx: 4.8, hry: 4, mrx: 3, mry: 1.9, muzzle: 'cream', ex: 4.8, hat: 4, top: 0,
      legm: function (g) { var xs = [9, 12, 21, 24]; for (var i = 0; i < 4; i++) rect(g, xs[i], 21, 1, 3, 'cream', { flat: 1 }); },
      tail: function (g, by, d) { ell(g, 28.2, by - 1.4 + d, 1.4, 1.8, 'cream', { ol: true, flat: 1 }); },
      back: function (g, by, brx, bry) { line(g, 13, by - .4, 25, by - .4, '#8A5E3F', 1); },
      neck: function (g, hd) { rect(g, 6, 16 + hd, 6, 2, 'lav', { flat: 1 }); put(g, 8, 18 + hd, '#F3C44F'); },
      ears: function (g, hd, d) { ell(g, 2.6, 6.6 + hd + d, 2.3, 1.1, 'tan', { ol: true, flat: 1 }); ell(g, 13.4, 6.6 + hd + d, 2.3, 1.1, 'tan', { ol: true, flat: 1 }); put(g, 4, 9 + hd, '#59381F'); put(g, 4, 10 + hd, '#59381F'); put(g, 12, 9 + hd, '#59381F'); put(g, 12, 10 + hd, '#59381F'); },
      post: function (g, hd) { var c = '#59381F'; line(g, 6, 4 + hd, 4, 2 + hd, c, 1); line(g, 4, 2 + hd, 4, 0 + hd, c, 1); put(g, 5, 0 + hd, c); line(g, 10, 4 + hd, 12, 2 + hd, c, 1); line(g, 12, 2 + hd, 12, 0 + hd, c, 1); put(g, 11, 0 + hd, c); put(g, 4, 2 + hd, '#D8C7A8'); put(g, 12, 2 + hd, '#D8C7A8'); } });
  } });
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
(function (W) {
  'use strict';
  var PET = W.PET, K = PET.pxK, ell = K.ell, poly = K.poly, rect = K.rect, line = K.line, put = K.put, dm = K.dm, OL = K.OL, DK = K.DK;
  function sitter(g, m, o) {
    var f = m.fat, d = m.droop || 0, hd = Math.round(d * 1.5), tl = Math.round(d * 3), i;
    line(g, 22, 25, 27, 24, o.tail, 2, { ol: true }); line(g, 27, 24, 27, 19 + tl, o.tail, 2, { ol: true }); rect(g, 27, 19 + tl, 2, 2, o.tip, { flat: 1 });
    ell(g, 16, 22.5, o.bw + 1.6 * f, 4.6 + 1.2 * f, o.body, { ol: true }); ell(g, 16, 23.5, 3, 3.4 + .4 * f, o.chest, { flat: 1 });
    ell(g, 12.5, 26.4, 2.2, 1.3, o.paw, { ol: true, flat: 1 }); ell(g, 19.5, 26.4, 2.2, 1.3, o.paw, { ol: true, flat: 1 });
    rect(g, 11, 17 + hd, 10, 2, 'lav', { ol: true, flat: 1 }); ell(g, 16, 19.6 + hd, 1.2, 1.2, 'gold', { flat: 1 });
    ell(g, 16, 11.8 + hd, 8, 6, o.body, { ol: true });
    o.ears(g, hd);
    ell(g, 16, 14.6 + hd, 3, 1.9, o.muzzle, { flat: 1 }); put(g, 16, 13 + hd, '#DC7384');
    if (o.mark) o.mark(g, hd);
    g.A = { face: { x: 16, y: 11 + hd, ex: 6, my: 3, lash: 1 }, hat: { x: 16, y: o.hat + hd }, sweat: { x: 24, y: 6 + hd }, top: o.hat + hd, cx: 16, belly: { x: 16, y: 21 }, fx: 16, fw: 9, ring: { x: 16, y: 22, rx: 9, ry: 4.4 } };
  }
  PET.pxSit = sitter;
  PET.pxAdd({ id: 'cat', draw: function (g, m) {
    sitter(g, m, { tail: '#F2994A', tip: 'gingerd', bw: 6, body: 'ginger', chest: 'cream', paw: 'cream', muzzle: 'cream', hat: 3,
      ears: function (g, hd) { poly(g, [[8.5, 9 + hd], [9, 3 + hd], [14, 6.5 + hd]], 'ginger', { ol: true, flat: 1 }); poly(g, [[23.5, 9 + hd], [23, 3 + hd], [18, 6.5 + hd]], 'ginger', { ol: true, flat: 1 }); poly(g, [[10, 7.5 + hd], [10, 5 + hd], [12, 6.8 + hd]], 'pink', { flat: 1 }); poly(g, [[22, 7.5 + hd], [22, 5 + hd], [20, 6.8 + hd]], 'pink', { flat: 1 }); },
      mark: function (g, hd) { put(g, 16, 7 + hd, '#C26A22'); put(g, 14, 8 + hd, '#C26A22'); put(g, 18, 8 + hd, '#C26A22'); } });
  } });
  PET.pxAdd({ id: 'fennec', reg: 'n', draw: function (g, m) {
    sitter(g, m, { tail: '#E2B27A', tip: 'cream', bw: 5.2, body: 'tan', chest: 'cream', paw: 'cream', muzzle: 'cream', hat: 1,
      ears: function (g, hd) { poly(g, [[8, 10 + hd], [4, 0 + hd], [13.5, 7.5 + hd]], 'tan', { ol: true, flat: 1 }); poly(g, [[24, 10 + hd], [28, 0 + hd], [18.5, 7.5 + hd]], 'tan', { ol: true, flat: 1 }); poly(g, [[8.6, 8 + hd], [6, 2.6 + hd], [11.6, 7 + hd]], 'pink', { flat: 1 }); poly(g, [[23.4, 8 + hd], [26, 2.6 + hd], [20.4, 7 + hd]], 'pink', { flat: 1 }); },
      mark: function (g, hd) { ell(g, 16, 12.6 + hd, 5.6, 3.6, 'cream', { flat: 1 }); } });
  } });
  PET.pxAdd({ id: 'leopard', reg: 's', draw: function (g, m) {
    var sp = '#4A3428';
    sitter(g, m, { tail: '#E2B27A', tip: 'spot', bw: 6, body: 'tan', chest: 'cream', paw: 'cream', muzzle: 'cream', hat: 4,
      ears: function (g, hd) { ell(g, 9.6, 6 + hd, 2.4, 2.4, 'tan', { ol: true, flat: 1 }); ell(g, 22.4, 6 + hd, 2.4, 2.4, 'tan', { ol: true, flat: 1 }); put(g, 9, 6 + hd, '#F58FB0'); put(g, 23, 6 + hd, '#F58FB0'); },
      mark: function (g, hd) {
        var P = [[12, 8], [20, 8], [16, 7], [10, 12], [22, 12], [11, 17], [21, 17]], i;
        for (i = 0; i < P.length; i++) put(g, P[i][0], P[i][1] + (P[i][1] < 16 ? hd : 0), sp);
        var Q = [[12, 22], [14, 25], [19, 22], [21, 25], [16, 20], [24, 24], [26, 21]]; for (i = 0; i < Q.length; i++) put(g, Q[i][0], Q[i][1], sp);
      } });
  } });
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
(function (W) {
  'use strict';
  var PET = W.PET, K = PET.pxK, ell = K.ell, poly = K.poly, rect = K.rect, line = K.line, put = K.put, dm = K.dm, OL = K.OL, DK = K.DK;
  /* a pot with a face: the same pot for every plant */
  function pot(g, m) {
    var i; poly(g, [[10, 19], [22, 19], [21, 27], [11, 27]], 'terra', { ol: true });
    rect(g, 9, 17, 14, 2, 'lav', { ol: true, flat: 1 });
    for (i = 0; i < 7; i++) put(g, 10 + i * 2, 17 + (i % 2), dm(g, i));
    g.A = { face: { x: 16, y: 22.4, ex: 5, my: 2.6, lash: 1, sm: 1 }, hat: { x: 16, y: 5 }, sweat: { x: 22, y: 11 }, top: 5, cx: 16, belly: { x: 16, y: 22 }, fx: 16, fw: 8, ring: { x: 16, y: 23, rx: 8, ry: 3.6 } };
  }
  PET.pxPot = pot;
  function sag(m) { return Math.round((1 - m.perk) * 3); }
  function fl(m) { return .8 + .2 * m.fat; }
  PET.pxAdd({ id: 'lavender', reg: 'n', draw: function (g, m) {
    var s = sag(m), i, tops = [[10, 8], [16, 5], [22, 8]];
    for (i = 0; i < 3; i++) { var t = tops[i], tx = t[0] + (i === 1 ? 0 : (i === 0 ? -1 : 1)) * Math.round(s * .7), ty = t[1] + s; line(g, 16, 17, tx, ty + 3, '#58B86D', 1, { flat: 1 }); ell(g, tx, ty + 1, 1.7 * fl(m), 3.4 * fl(m), 'violet', { ol: true }); }
    ell(g, 11.5, 15.6, 2.8, 1.2, 'frond', { flat: 1 }); ell(g, 20.5, 15.6, 2.8, 1.2, 'frond', { flat: 1 });
    pot(g, m);
  } });
  PET.pxAdd({ id: 'rose', reg: 'h', draw: function (g, m) {
    var s = sag(m);
    line(g, 16, 17, 16, 9 + s, '#2E8052', 1, { flat: 1 }); line(g, 16, 14, 21, 11 + s, '#2E8052', 1, { flat: 1 });
    ell(g, 11.5, 14.6, 3, 1.3, 'leaf', { ol: true, flat: 1 }); ell(g, 20.6, 15.4, 3, 1.3, 'leaf', { ol: true, flat: 1 });
    ell(g, 21, 9.6 + s, 2.4 * fl(m), 2.2 * fl(m), 'petald', { ol: true }); ell(g, 16, 6.4 + s, 3.8 * fl(m), 3.4 * fl(m), 'petal', { ol: true });
    g.post.push(function () { put(g, 16, 6 + s, '#B73F67'); put(g, 17, 6 + s, '#B73F67'); put(g, 17, 7 + s, '#B73F67'); put(g, 15, 7 + s, '#B73F67'); put(g, 15, 5 + s, '#E27197'); put(g, 21, 9 + s, '#B73F67'); });
    pot(g, m);
  } });
  PET.pxAdd({ id: 'palm', reg: 'n', draw: function (g, m) {
    var s = sag(m), i;
    line(g, 16, 17, 16, 8 + s, '#8A5E3F', 2, { flat: 1 });
    for (i = 0; i < 4; i++) put(g, 16 + (i % 2), 10 + s + i * 2, '#59381F');
    var F = [[16, 8 + s, 7, 5 + s], [16, 8 + s, 9, 1 + s * 2], [16, 8 + s, 16, 1 + s], [16, 8 + s, 23, 1 + s * 2], [16, 8 + s, 25, 5 + s]];
    for (i = 0; i < 5; i++) line(g, F[i][0], F[i][1], F[i][2], F[i][3], i === 2 ? '#58B86D' : '#4FAF6E', 2, { ol: true, flat: 1 });
    ell(g, 16, 10 + s, 2, 1.4, 'date', { ol: true, flat: 1 });
    pot(g, m);
  } });
  PET.pxAdd({ id: 'cactus', reg: '', draw: function (g, m) {
    var s = sag(m);
    ell(g, 10.5, 12 + s, 1.7, 3, 'leaf', { ol: true, flat: 1 }); rect(g, 10, 14 + s, 4, 2, 'leaf', { ol: true, flat: 1 });
    ell(g, 22, 10 + s, 1.7, 3, 'leaf', { ol: true, flat: 1 }); rect(g, 18, 12 + s, 5, 2, 'leaf', { ol: true, flat: 1 });
    ell(g, 16, 11 + s, 4, 6.2, 'leaf', { ol: true }); ell(g, 16, 4.6 + s, 1.9, 1.4, 'petal', { ol: true, flat: 1 });
    g.post.push(function () { var P = [[14, 8], [18, 10], [14, 13], [18, 15], [16, 6], [10, 11], [22, 9]], i; for (i = 0; i < P.length; i++) put(g, P[i][0], P[i][1] + s, '#EAF9E1'); });
    pot(g, m);
  } });
  PET.pxAdd({ id: 'kadi', reg: 'j', draw: function (g, m) {
    var s = sag(m), i, L = [[7, 7], [10, 2], [16, 1], [22, 2], [25, 7]];
    for (i = 0; i < 5; i++) line(g, 16, 16, L[i][0], L[i][1] + s * (i === 2 ? 1 : 2), i % 2 ? '#4FAF6E' : '#58B86D', 2, { ol: true, flat: 1 });
    ell(g, 16, 10 + s, 3.2, 5.4 * fl(m), 'bract', { ol: true }); ell(g, 16, 9.6 + s, 1.2, 3, 'gold', { flat: 1 });
    pot(g, m);
  } });
  PET.pxAdd({ id: 'basil', reg: 'j', draw: function (g, m) {
    var s = sag(m), i, P = [[10, 12], [22, 12], [13, 8], [19, 8], [16, 5], [8, 15], [24, 15]];
    line(g, 16, 17, 16, 8 + s, '#2E8052', 1, { flat: 1 });
    for (i = 0; i < P.length; i++) ell(g, P[i][0], P[i][1] + s, 3 * fl(m), 1.9 * fl(m), i % 2 ? 'leafd' : 'leaf', { ol: true, flat: 1 });
    g.post.push(function () { put(g, 16, 3 + s, '#FFFFFF'); put(g, 15, 4 + s, '#FFFFFF'); put(g, 17, 4 + s, '#F9B7CC'); put(g, 12, 6 + s, '#FFFFFF'); put(g, 20, 6 + s, '#FFFFFF'); });
    pot(g, m);
  } });
  PET.pxAdd({ id: 'coffee', reg: 'j', draw: function (g, m) {
    var s = sag(m), i, P = [[10, 12, 'glossy'], [22, 12, 'glossy'], [12, 7, 'leafd'], [20, 7, 'leafd'], [16, 4, 'glossy'], [16, 12, 'leafd']];
    line(g, 16, 17, 16, 6 + s, '#59381F', 1, { flat: 1 });
    for (i = 0; i < P.length; i++) ell(g, P[i][0], P[i][1] + s, 3.4 * fl(m), 2.2 * fl(m), P[i][2], { ol: true, flat: 1 });
    g.post.push(function () { var C = [[12, 11], [20, 10], [16, 8], [13, 14], [19, 14]], j; for (j = 0; j < C.length; j++) { put(g, C[j][0], C[j][1] + s, '#D8343C'); put(g, C[j][0] + 1, C[j][1] + s, '#D8343C'); put(g, C[j][0], C[j][1] + s - 1, '#FF8F8F'); } });
    pot(g, m);
  } });
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
