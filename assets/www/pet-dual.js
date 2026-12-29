/* pet-dual.js: ten more animals (1.11.0). Each one is drawn ONCE, on the 32 x 32 grid of the pixel look, with a few shapes (ellipses, polygons, lines),
   and the same drawing is shown in both looks: the pixel engine (pet-px.js) paints it on its grid, the soft engine (pet-art.js) draws the same
   shapes as smooth lit SVG parts. The faces and the props of the twelve moods are the engines' own, so every animal has all of them.
   Needs pet-art.js, pet-ch.js and pet-px.js first. String-only: no images, no canvas. */
(function (W) {
  'use strict';
  var PET = W.PET;
  if (!PET || !PET.add || !PET.pxAdd || !PET.pxK) return;
  var SC = 5.4, MAT = PET.MAT, IDS = [];
  function f(x) { return Math.round(x * 10) / 10; }
  /* grid -> the 200 x 200 soft picture (the floor row 27.5 lands on y = 172, where the soft engine puts its floor shadow) */
  function X(x) { return 100 + (x - 16) * SC; }
  function Y(y) { return 172 + (y - 27.5) * SC; }
  function R(r) { return r * SC; }
  function isHex(c) { return typeof c === 'string' && c.charAt(0) === '#'; }
  function hexOf(c) { return isHex(c) ? c : (MAT[c] || MAT.sand)[1]; }
  var OPEN = { grin: 1, open: 1, oh: 1, shock: 1 };

  /* ---------- the pixel canvas: the shapes go straight to the pixel engine ---------- */
  function pixCanvas(g, m) {
    var P = PET.pxK, S = { m: m, soft: false, a: {} };
    S.e = function (cx, cy, rx, ry, mat, op) { P.ell(g, cx, cy, rx, ry, mat, op); };
    S.p = function (pts, mat, op) { P.poly(g, pts, mat, op); };
    S.r = function (x, y, w, h, mat, op) { P.rect(g, x, y, w, h, mat, op); };
    S.l = function (x0, y0, x1, y1, col, th, op) { P.line(g, x0, y0, x1, y1, col, th, op); };
    S.q = function (x0, y0, cx, cy, x1, y1, col, th, op) {   /* a curved line */
      var i, n = 10, px = x0, py = y0, t, u, x, y;
      for (i = 1; i <= n; i++) { t = i / n; u = 1 - t; x = u * u * x0 + 2 * u * t * cx + t * t * x1; y = u * u * y0 + 2 * u * t * cy + t * t * y1; P.line(g, px, py, x, y, col, th, op); px = x; py = y; }
    };
    S.dot = function (x, y, col) { P.put(g, x, y, hexOf(col)); };
    S.anchors = function (a) { for (var k in a) S.a[k] = a[k]; g.A = S.a; };
    S.face = function (a) { S.a.face = a; g.A = S.a; };
    S.back = S.front = function () {};
    return S;
  }

  /* ---------- the soft canvas: the same calls become smooth lit SVG parts ---------- */
  function ellD(cx, cy, rx, ry) { var a = X(cx - rx), b = Y(cy), w = R(rx), h = R(ry); return 'M' + f(a) + ' ' + f(b) + ' a' + f(w) + ' ' + f(h) + ' 0 1 0 ' + f(2 * w) + ' 0 a' + f(w) + ' ' + f(h) + ' 0 1 0 -' + f(2 * w) + ' 0Z'; }
  function polyD(pts) { var d = '', i; for (i = 0; i < pts.length; i++) d += (i ? ' L' : 'M') + f(X(pts[i][0])) + ' ' + f(Y(pts[i][1])); return d + 'Z'; }
  /* a closed Catmull-Rom curve through the points: the smooth body parts */
  function smoothD(pts) {
    var n = pts.length, d = 'M' + f(X(pts[0][0])) + ' ' + f(Y(pts[0][1])), i, p0, p1, p2, p3;
    for (i = 0; i < n; i++) {
      p0 = pts[(i + n - 1) % n]; p1 = pts[i]; p2 = pts[(i + 1) % n]; p3 = pts[(i + 2) % n];
      d += ' C' + f(X(p1[0] + (p2[0] - p0[0]) / 6)) + ' ' + f(Y(p1[1] + (p2[1] - p0[1]) / 6)) + ' ' + f(X(p2[0] - (p3[0] - p1[0]) / 6)) + ' ' + f(Y(p2[1] - (p3[1] - p1[1]) / 6)) + ' ' + f(X(p2[0])) + ' ' + f(Y(p2[1]));
    }
    return d + 'Z';
  }
  function roundD(x, y, w, h) {
    var a = X(x), b = Y(y), c = X(x + w), d2 = Y(y + h), r = Math.min(c - a, d2 - b) * .42;
    return 'M' + f(a + r) + ' ' + f(b) + ' H' + f(c - r) + ' Q' + f(c) + ' ' + f(b) + ' ' + f(c) + ' ' + f(b + r) + ' V' + f(d2 - r) + ' Q' + f(c) + ' ' + f(d2) + ' ' + f(c - r) + ' ' + f(d2) + ' H' + f(a + r) +
      ' Q' + f(a) + ' ' + f(d2) + ' ' + f(a) + ' ' + f(d2 - r) + ' V' + f(b + r) + ' Q' + f(a) + ' ' + f(b) + ' ' + f(a + r) + ' ' + f(b) + 'Z';
  }
  function softCanvas(g, m) {
    var S = { m: m, soft: true, o: '', a: {}, k: 0 };
    function fill(mat) { return isHex(mat) ? mat : g.url('m' + mat); }
    function solid(d, mat, extra) { return '<path d="' + d + '" fill="' + fill(mat) + '"' + (extra || '') + '/>'; }
    /* a part with its light (a soft highlight at the upper left and a bounce at the lower right), or a plain flat shape for the small details */
    function lit(d, mat, bb, op, extra) {
      if ((op && op.flat) || isHex(mat)) return solid(d, mat, extra);
      var w = bb[2] - bb[0], h = bb[3] - bb[1];
      return g.part('d' + (S.k++), d, mat, { hx: bb[0] + .3 * w, hy: bb[1] + .27 * h, hrx: Math.max(2, .2 * w), hry: Math.max(1.4, .1 * h), hrot: -30, ha: .6, extra: extra });
    }
    S.e = function (cx, cy, rx, ry, mat, op) { S.o += lit(ellD(cx, cy, rx, ry), mat, [X(cx - rx), Y(cy - ry), X(cx + rx), Y(cy + ry)], op); };
    S.p = function (pts, mat, op) {
      var i, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, d, ex = '';
      for (i = 0; i < pts.length; i++) { x0 = Math.min(x0, X(pts[i][0])); x1 = Math.max(x1, X(pts[i][0])); y0 = Math.min(y0, Y(pts[i][1])); y1 = Math.max(y1, Y(pts[i][1])); }
      if (op && op.sm) d = smoothD(pts); else { d = polyD(pts); ex = ' stroke="' + hexOf(mat) + '" stroke-width="' + f(SC * .5) + '" stroke-linejoin="round"'; }
      S.o += lit(d, mat, [x0, y0, x1, y1], op, ex);
    };
    S.r = function (x, y, w, h, mat, op) { S.o += lit(roundD(x, y, w, h), mat, [X(x), Y(y), X(x + w), Y(y + h)], op); };
    S.l = function (x0, y0, x1, y1, col, th) { S.o += '<path d="M' + f(X(x0)) + ' ' + f(Y(y0)) + ' L' + f(X(x1)) + ' ' + f(Y(y1)) + '" fill="none" stroke="' + hexOf(col) + '" stroke-width="' + f(R(th || 1)) + '" stroke-linecap="round"/>'; };
    S.q = function (x0, y0, cx, cy, x1, y1, col, th) { S.o += '<path d="M' + f(X(x0)) + ' ' + f(Y(y0)) + ' Q' + f(X(cx)) + ' ' + f(Y(cy)) + ' ' + f(X(x1)) + ' ' + f(Y(y1)) + '" fill="none" stroke="' + hexOf(col) + '" stroke-width="' + f(R(th || 1)) + '" stroke-linecap="round"/>'; };
    S.dot = function (x, y, col) { S.o += '<circle cx="' + f(X(x + .5)) + '" cy="' + f(Y(y + .5)) + '" r="' + f(R(.55)) + '" fill="' + hexOf(col) + '"/>'; };
    S.anchors = function (a) {
      for (var k in a) S.a[k] = a[k];
      var A = S.a, o = {};
      if (A.hat) o.hat = { x: X(A.hat.x), y: Y(A.hat.y) - 4, s: A.hat.s || .95 };
      if (A.sweat) o.sweat = { x: X(A.sweat.x), y: Y(A.sweat.y) };
      if (A.top != null) o.top = Y(A.top);
      if (A.cx != null) o.cx = X(A.cx);
      if (A.belly) o.belly = { x: X(A.belly.x), y: Y(A.belly.y) };
      if (A.fx != null) o.fx = X(A.fx);
      if (A.fw != null) o.fw = R(A.fw);
      if (A.ring) o.ring = { cx: X(A.ring.x), cy: Y(A.ring.y), rx: R(A.ring.rx), ry: R(A.ring.ry) };
      g.A = o;
    };
    S.face = function (a) {
      var s = (a.ex || 5) * SC / 26;
      S.o += g.face({ x: X(a.x), y: Y(a.y), s: f(s), t: 0, lash: !!a.lash, ex: 13, my: f((a.my == null ? 4 : a.my) * SC / s), nm: !!a.nm });
    };
    S.back = function () { S.o += g.half('b'); };
    S.front = function () { S.o += g.half('f'); };
    return S;
  }

  /* register: one drawing function, two looks */
  function add(id, name, cat, reg, draw) {
    IDS.push(id);
    PET.pxAdd({ id: id, reg: reg, draw: function (g, m) { var S = pixCanvas(g, m); draw(S, m); g.A = S.a; } });
    PET.add({ id: id, name: name, cat: cat, reg: reg, lash: true, draw: function (g, m) { var S = softCanvas(g, m); draw(S, m); return S.o; } });
  }
  /* the Sadu collar every animal wears: a lavender band with a gold coin */
  function collar(S, x, y, w) { S.r(x, y, w, 2, 'lav', { ol: true, flat: 1 }); S.e(x + w / 2, y + 2.6, 1.2, 1.2, 'gold', { flat: 1 }); }
  /* the template of the hoofed ones, facing left (the same as the pixel engine's): a round head on a neck, a body, four legs */
  function quad(S, m, o) {
    var f2 = m.fat, d = m.droop || 0, hd = Math.round(d * 2), by = 17.8 - (f2 - .22) * .4, brx = o.brx + 1.4 * f2, bry = o.bry + 1.3 * f2, i;
    S.anchors({ hat: { x: 8, y: o.hat + hd }, sweat: { x: 14, y: 5 + hd }, top: o.top + hd, cx: 10, belly: { x: 18, y: Math.round(by) }, fx: 16, fw: 12, ring: { x: 19, y: by + 2, rx: 9.6, ry: 4.2 } });
    for (i = 0; i < 4; i++) { S.r(o.lx[i], 20, 2, 7, o.lm[i], { ol: true, flat: 1 }); S.r(o.lx[i], 25, 2, 2, o.hoof, { flat: 1 }); }
    if (o.legm) o.legm(S);
    o.tail(S, by, d);
    S.back();
    S.e(19, by, brx, bry, o.body, { ol: true }); S.e(18, by + bry - 1.3, brx * .55, 1.3, o.belly, { flat: 1 });
    if (o.back) o.back(S, by, brx, bry);
    S.front();
    S.p([[6.4, by + 1.5], [12, by + 1.5], [10.8, 11.5 + hd], [5.8, 11.5 + hd]], o.body, { ol: true, flat: 1, sm: 1 });
    collar(S, 6, 15.6 + hd, 6);
    if (o.mane) o.mane(S, hd, d);
    S.e(8, 8 + hd, o.hrx, o.hry, o.body, { ol: true });
    S.e(8, 11 + hd, o.mrx, o.mry, o.muzzle, { flat: 1 }); S.dot(6, 10.6 + hd, '#2D1E55'); S.dot(8, 10.6 + hd, '#2D1E55');
    o.ears(S, hd, d);
    if (o.top2) o.top2(S, hd, d);
    S.face({ x: 8, y: 8 + hd, ex: o.ex, my: 3, lash: 1 });
  }

  /* ===== الذيب: the Arabian wolf. Grey, tall ears, a white muzzle, a bushy tail ===== */
  add('wolf', 'ذيب', 'animal', 'n', function (S, m) {
    var f2 = m.fat, d = m.droop || 0, hd = Math.round(d * 1.5), tl = Math.round(d * 3);
    S.anchors({ hat: { x: 16, y: 3 + hd }, sweat: { x: 24, y: 6 + hd }, top: 3 + hd, cx: 16, belly: { x: 16, y: 21 }, fx: 16, fw: 10, ring: { x: 16, y: 22, rx: 9, ry: 4.2 } });
    S.p([[21.5, 26.4], [26.5, 26.8], [29.8, 22.6], [29.6, 16.6 + tl], [26.8, 19.6 + tl], [25.2, 22.6], [22, 23.6]], 'wolfd', { ol: true, sm: 1 });
    S.e(29, 17.8 + tl, 1.5, 1.9, 'cream', { flat: 1 });
    S.back();
    S.e(16, 22.5, 6.4 + 1.6 * f2, 4.8 + 1.2 * f2, 'wolf', { ol: true }); S.e(16, 23.6, 3.1, 3.4 + .4 * f2, 'cream', { flat: 1 });
    S.e(12.5, 26.4, 2.3, 1.3, 'cream', { ol: true, flat: 1 }); S.e(19.5, 26.4, 2.3, 1.3, 'cream', { ol: true, flat: 1 });
    S.front();
    collar(S, 11, 17 + hd, 10);
    S.p([[8.6, 9.6 + hd], [8.2, 1.4 + hd + d * 2], [13.8, 6.6 + hd]], 'wolfd', { ol: true, flat: 1 });
    S.p([[23.4, 9.6 + hd], [23.8, 1.4 + hd + d * 2], [18.2, 6.6 + hd]], 'wolfd', { ol: true, flat: 1 });
    S.p([[9.8, 7.8 + hd], [9.6, 4.2 + hd + d], [12, 6.6 + hd]], 'pink', { flat: 1 }); S.p([[22.2, 7.8 + hd], [22.4, 4.2 + hd + d], [20, 6.6 + hd]], 'pink', { flat: 1 });
    S.e(16, 11.8 + hd, 8, 6, 'wolf', { ol: true });
    S.p([[8.2, 12 + hd], [6.2, 14.8 + hd], [10.4, 14.4 + hd]], 'cream', { flat: 1 }); S.p([[23.8, 12 + hd], [25.8, 14.8 + hd], [21.6, 14.4 + hd]], 'cream', { flat: 1 });
    S.e(16, 14.8 + hd, 3.6, 2.2, 'cream', { flat: 1 }); S.e(16, 13.3 + hd, 1.3, .8, 'coal', { flat: 1 });
    S.face({ x: 16, y: 11 + hd, ex: 6, my: 3, lash: 1 });
  });

  /* ===== القنفذ: the hedgehog. A dark mass of spikes, a round cream face, tiny feet ===== */
  add('hedgehog', 'قنفذ', 'animal', '', function (S, m) {
    var f2 = m.fat, d = m.droop || 0, hd = Math.round(d * 1.2), i, a, k, T = [[4, 14], [3, 18], [28, 14], [29, 18], [6, 9], [26, 9], [10, 5.6], [22, 5.6], [5, 21], [27, 21]];
    S.anchors({ hat: { x: 16, y: 1 + hd }, sweat: { x: 26, y: 7 + hd }, top: 2 + hd, cx: 16, belly: { x: 16, y: 22 }, fx: 16, fw: 11, ring: { x: 16, y: 22, rx: 10.4, ry: 4.4 } });
    S.e(16, 16.6, 12.4 - d * .8, 10.4 - d * .8, 'fbd', { ol: true });
    for (i = 0; i < 15; i++) {
      a = (190 + i * 10.7) * Math.PI / 180; k = .085;
      S.p([[16 + Math.cos(a - k) * 11.6, 16.6 + Math.sin(a - k) * 9.8], [16 + Math.cos(a + k) * 11.6, 16.6 + Math.sin(a + k) * 9.8], [16 + Math.cos(a) * 15.2, 16.6 + Math.sin(a) * 12.8 + d * 1.6]], 'fbd', { ol: true, flat: 1 });
    }
    for (i = 0; i < T.length; i++) S.dot(T[i][0], T[i][1], '#8A5E3F');
    S.back();
    S.e(16, 22.4, 7.6 + 1.3 * f2, 4.8 + f2, 'tan', { ol: true }); S.e(16, 23.6, 4, 3, 'cream', { flat: 1 });
    S.e(12, 26.6, 2.3, 1.2, 'tan', { ol: true, flat: 1 }); S.e(20, 26.6, 2.3, 1.2, 'tan', { ol: true, flat: 1 });
    S.front();
    S.e(9.8, 10.6 + hd, 1.9, 1.9, 'tan', { ol: true, flat: 1 }); S.e(22.2, 10.6 + hd, 1.9, 1.9, 'tan', { ol: true, flat: 1 });
    S.e(16, 14 + hd, 7.4, 5.8, 'tan', { ol: true });
    S.e(16, 16 + hd, 5.2, 3.8, 'cream', { flat: 1 });
    S.e(16, 17.4 + hd, 2.4, 1.5, 'tan', { flat: 1 }); S.e(16, 16.7 + hd, 1.2, .8, 'coal', { flat: 1 });
    S.face({ x: 16, y: 13.4 + hd, ex: 6.2, my: 3.4, lash: 1 });
  });

  /* ===== الجربوع: the jerboa. Round ears, a big head on a small body, long legs and a tail with a dark tuft ===== */
  add('jerboa', 'جربوع', 'animal', 'n', function (S, m) {
    var f2 = m.fat, d = m.droop || 0, hd = Math.round(d * 1.4), tt = Math.round(d * 3);
    S.anchors({ hat: { x: 16, y: 5 + hd }, sweat: { x: 23, y: 8 + hd }, top: 2 + hd, cx: 16, belly: { x: 16, y: 22 }, fx: 16, fw: 9, ring: { x: 16, y: 22.5, rx: 8, ry: 4 } });
    S.q(20.6, 25.4, 30, 27.6, 29, 16.6 + tt, '#D3A268', 1.2, { ol: true });
    S.e(29, 15.2 + tt, 1.8, 2.5, 'coal', { ol: true, flat: 1 }); S.e(29, 13.8 + tt, .9, 1, 'white', { flat: 1 });
    S.back();
    S.e(16, 22.4, 5.6 + 1.3 * f2, 4.4 + f2, 'sand', { ol: true }); S.e(16, 23.4, 3.2, 3.1, 'cream', { flat: 1 });
    S.e(10.8, 24.6, 2.4, 2.6, 'sand', { ol: true, flat: 1 }); S.e(21.2, 24.6, 2.4, 2.6, 'sand', { ol: true, flat: 1 });
    S.e(10.6, 27, 3.3, 1, 'cream', { ol: true, flat: 1 }); S.e(21.4, 27, 3.3, 1, 'cream', { ol: true, flat: 1 });
    S.front();
    collar(S, 12, 17.8 + hd, 8);
    S.e(9.2, 6.4 + hd + d * 2, 2.9, 3.7, 'sand', { ol: true, flat: 1 }); S.e(22.8, 6.4 + hd + d * 2, 2.9, 3.7, 'sand', { ol: true, flat: 1 });
    S.e(9.2, 6.8 + hd + d * 2, 1.5, 2.3, 'pink', { flat: 1 }); S.e(22.8, 6.8 + hd + d * 2, 1.5, 2.3, 'pink', { flat: 1 });
    S.e(16, 12.2 + hd, 7.4, 5.7, 'sand', { ol: true });
    S.e(16, 14.8 + hd, 2.4, 1.5, 'cream', { flat: 1 }); S.e(16, 13.8 + hd, 1, .7, 'pink', { flat: 1 });
    S.face({ x: 16, y: 11.2 + hd, ex: 6.6, my: 3, lash: 1 });
  });

  /* ===== الضبّ: the spiny-tailed lizard. Calm, wide, a spiky tail, eyes on top of a flat head ===== */
  add('dhab', 'ضبّ', 'animal', 'n', function (S, m) {
    var f2 = m.fat, d = m.droop || 0, hd = Math.round(d * 1.4), i;
    S.anchors({ hat: { x: 16, y: 5 + hd }, sweat: { x: 24, y: 8 + hd }, top: 6 + hd, cx: 16, belly: { x: 16, y: 22 }, fx: 16, fw: 11, ring: { x: 16, y: 22.6, rx: 10.4, ry: 4.4 } });
    S.p([[22, 25], [27.4, 27], [30.8, 24.2], [30.8, 19.4], [28, 16.6], [26.8, 21.2], [24.6, 22.6]], 'olive', { ol: true, sm: 1 });
    for (i = 0; i < 4; i++) S.p([[30.2 - (i % 2) * .6, 19.6 + i * 1.7], [32 - (i % 2) * .6, 20.4 + i * 1.7], [30.2 - (i % 2) * .6, 21.4 + i * 1.7]], 'brown', { flat: 1 });
    S.back();
    S.e(16, 22.4, 8.6 + f2, 4.7 + .8 * f2, 'olive', { ol: true }); S.e(16, 24, 4.6, 2.6, 'cream', { flat: 1 });
    S.e(8.4, 24.2, 1.9, 2.4, 'olive', { ol: true, flat: 1 }); S.e(23.6, 24.2, 1.9, 2.4, 'olive', { ol: true, flat: 1 });
    S.e(11.8, 26.8, 2.5, 1.1, 'olive', { ol: true, flat: 1 }); S.e(20.2, 26.8, 2.5, 1.1, 'olive', { ol: true, flat: 1 });
    S.front();
    collar(S, 10.5, 17.6 + hd, 11);
    S.e(16, 12.2 + hd, 8.2, 5.4, 'olive', { ol: true });
    S.e(10.4, 8.2 + hd, 2.4, 1.7, 'olive', { ol: true, flat: 1 }); S.e(21.6, 8.2 + hd, 2.4, 1.7, 'olive', { ol: true, flat: 1 });
    S.e(16, 15.2 + hd, 3.8, 1.6, 'cream', { flat: 1 }); S.dot(15, 13.8 + hd, '#59381F'); S.dot(17, 13.8 + hd, '#59381F');
    S.face({ x: 16, y: 10.6 + hd, ex: 7.4, my: 3.4, lash: 0 });
  });

  /* ===== السلحفاة: the sea turtle. A glossy green shell behind a round head, flippers at the sides ===== */
  add('turtle', 'سلحفاة', 'animal', 'j', function (S, m) {
    var f2 = m.fat, d = m.droop || 0, hd = Math.round(d * 1.4);
    S.anchors({ hat: { x: 16, y: 5 + hd }, sweat: { x: 24, y: 8 + hd }, top: 5 + hd, cx: 16, belly: { x: 16, y: 22 }, fx: 16, fw: 11, ring: { x: 16, y: 22.4, rx: 10.2, ry: 4.4 } });
    S.e(16, 15.4 + hd * .6, 10.6, 9.4 - d, 'glossy', { ol: true });
    S.p([[16, 7.6], [19.4, 9.4], [19.4, 12.8], [16, 14.4], [12.6, 12.8], [12.6, 9.4]], 'leaf', { flat: 1 });
    S.e(8.6, 14.6, 1.9, 2.2, 'leaf', { flat: 1 }); S.e(23.4, 14.6, 1.9, 2.2, 'leaf', { flat: 1 }); S.e(11, 8.4, 1.5, 1.2, 'leaf', { flat: 1 }); S.e(21, 8.4, 1.5, 1.2, 'leaf', { flat: 1 });
    S.back();
    S.e(6.4, 21.4, 3.4, 1.9, 'frond', { ol: true, flat: 1 }); S.e(25.6, 21.4, 3.4, 1.9, 'frond', { ol: true, flat: 1 });
    S.e(16, 22.4, 6.4 + f2, 4.2 + .6 * f2, 'frond', { ol: true }); S.e(16, 24, 4, 2.2, 'cream', { flat: 1 });
    S.e(11.6, 26.6, 2.5, 1.2, 'frond', { ol: true, flat: 1 }); S.e(20.4, 26.6, 2.5, 1.2, 'frond', { ol: true, flat: 1 });
    S.front();
    S.e(16, 16.8 + hd, 6.9, 5.4, 'frond', { ol: true });
    S.e(16, 19 + hd, 2.6, 1.1, 'cream', { flat: 1 });
    S.face({ x: 16, y: 15.6 + hd, ex: 6, my: 3, lash: 1 });
  });

  /* ===== الصقر: the falcon. A brown cap, a cream face, a hooked beak and the dark stripes under the eyes ===== */
  add('falcon', 'صقر', 'animal', 'n', function (S, m) {
    var f2 = m.fat, d = m.droop || 0, hd = Math.round(d * 1.4), op = !!OPEN[m.mouth], i;
    S.anchors({ hat: { x: 16, y: 4 + hd }, sweat: { x: 23, y: 7 + hd }, top: 4 + hd, cx: 16, belly: { x: 16, y: 21 }, fx: 16, fw: 9, ring: { x: 16, y: 22, rx: 8.6, ry: 4.2 } });
    S.p([[12.6, 24.6], [19.4, 24.6], [20.2, 29], [11.8, 29]], 'fbd', { ol: true, flat: 1 });
    S.back();
    S.e(9.4, 20.2, 2.9, 6.4, 'fbd', { ol: true }); S.e(22.6, 20.2, 2.9, 6.4, 'fbd', { ol: true });
    S.e(16, 20.6, 6 + f2, 6.6 + .6 * f2, 'fbr', { ol: true }); S.e(16, 21.8, 4.1, 5.2, 'feather', { flat: 1 });
    for (i = 0; i < 4; i++) S.l(14.2, 19.6 + i * 2, 17.8, 19.6 + i * 2, '#8A5E3F', 1, { flat: 1 });
    S.r(12.4, 26, 2, 1.8, 'gold', { ol: true, flat: 1 }); S.r(17.6, 26, 2, 1.8, 'gold', { ol: true, flat: 1 });
    S.front();
    collar(S, 11.4, 16.4 + hd, 9.2);
    S.e(16, 10.4 + hd, 6.4, 5.6, 'fbr', { ol: true });
    S.e(16, 11.7 + hd, 4.9, 4, 'feather', { flat: 1 });
    S.l(12.8, 12 + hd, 12.6, 15.4 + hd, '#3A2A52', 1, { flat: 1 }); S.l(19.2, 12 + hd, 19.4, 15.4 + hd, '#3A2A52', 1, { flat: 1 });
    S.p([[14.6, 12.8 + hd], [17.4, 12.8 + hd], [16, (op ? 15 : 16) + hd]], 'gold', { ol: true, flat: 1 });
    if (op) { S.p([[15.2, 16 + hd], [16.8, 16 + hd], [16, 17.4 + hd]], 'gold', { ol: true, flat: 1 }); S.dot(15.6, 15.4 + hd, '#5B1F3C'); S.dot(16.4, 15.4 + hd, '#5B1F3C'); }
    S.face({ x: 16, y: 10 + hd, ex: 5.6, my: 3, lash: 0, nm: 1 });
  });

  /* ===== الهدهد: the hoopoe. A fan of a crest with dark tips, black and white wings, a long thin beak ===== */
  add('hoopoe', 'هدهد', 'animal', '', function (S, m) {
    var f2 = m.fat, d = m.droop || 0, hd = Math.round(d * 1.4), op = !!OPEN[m.mouth], i, c = Math.round(d * 2);
    S.anchors({ hat: { x: 16, y: 7 + hd }, sweat: { x: 23, y: 9 + hd }, top: 1 + hd, cx: 16, belly: { x: 16, y: 21 }, fx: 16, fw: 9, ring: { x: 16, y: 22, rx: 8.4, ry: 4.2 } });
    S.p([[12.8, 24.4], [19.2, 24.4], [19.8, 28.8], [12.2, 28.8]], 'coal', { ol: true, flat: 1 }); S.l(12.6, 27, 19.4, 27, '#FFFFFF', 1, { flat: 1 });
    /* the crest: five feathers fanned out behind the head */
    S.p([[13.4, 9 + hd], [15, 8.4 + hd], [8.6 + c, 2.8 + hd + c]], 'hoop', { ol: true, flat: 1 }); S.p([[18.6, 9 + hd], [17, 8.4 + hd], [23.4 - c, 2.8 + hd + c]], 'hoop', { ol: true, flat: 1 });
    S.p([[14.6, 8.6 + hd], [16.2, 8 + hd], [12.2 + c * .6, 1.2 + hd + c]], 'hoop', { ol: true, flat: 1 }); S.p([[17.4, 8.6 + hd], [15.8, 8 + hd], [19.8 - c * .6, 1.2 + hd + c]], 'hoop', { ol: true, flat: 1 });
    S.p([[15, 8.4 + hd], [17, 8.4 + hd], [16, 0.4 + hd + c * 1.2]], 'hoop', { ol: true, flat: 1 });
    S.dot(8.6 + c, 2.8 + hd + c, '#2D1E55'); S.dot(23.4 - c, 2.8 + hd + c, '#2D1E55'); S.dot(12.2 + c * .6, 1.2 + hd + c, '#2D1E55'); S.dot(19.8 - c * .6, 1.2 + hd + c, '#2D1E55'); S.dot(16, 0.4 + hd + c * 1.2, '#2D1E55'); S.dot(16, 1.4 + hd + c * 1.2, '#2D1E55');
    S.back();
    S.e(9.2, 21, 2.9, 5.6, 'white', { ol: true }); S.e(22.8, 21, 2.9, 5.6, 'white', { ol: true });
    for (i = 0; i < 3; i++) { S.l(6.8, 18.6 + i * 2.2, 11.6, 18.6 + i * 2.2, '#2D1E55', 1, { flat: 1 }); S.l(20.4, 18.6 + i * 2.2, 25.2, 18.6 + i * 2.2, '#2D1E55', 1, { flat: 1 }); }
    S.e(16, 21, 6.2 + f2, 5.8 + .6 * f2, 'hoop', { ol: true }); S.e(16, 22.4, 3.8, 4, 'cream', { flat: 1 });
    S.r(12.6, 26.2, 2, 1.6, 'coal', { flat: 1 }); S.r(17.4, 26.2, 2, 1.6, 'coal', { flat: 1 });
    S.front();
    collar(S, 11.6, 16.2 + hd, 8.8);
    S.e(16, 12.4 + hd, 6, 5.2, 'hoop', { ol: true });
    S.p([[15.2, 13.6 + hd], [16.8, 13.6 + hd], [16.2, (op ? 17 : 17.8) + hd]], 'coal', { ol: true, flat: 1 });
    if (op) S.p([[15.4, 17.6 + hd], [16.6, 17.6 + hd], [16, 18.8 + hd]], 'coal', { ol: true, flat: 1 });
    S.face({ x: 16, y: 11.6 + hd, ex: 5.4, my: 3, lash: 1, nm: 1 });
  });

  /* ===== النعامة: the ostrich. A big black body, white wing puffs and a white tail plume, a long pink neck, a very small head ===== */
  add('ostrich', 'نعامة', 'animal', '', function (S, m) {
    var f2 = m.fat, d = m.droop || 0, hd = Math.round(d * 2), op = !!OPEN[m.mouth];
    S.anchors({ hat: { x: 16, y: 1 + hd }, sweat: { x: 22, y: 4 + hd }, top: 1 + hd, cx: 16, belly: { x: 16, y: 17.4 }, fx: 16, fw: 10, ring: { x: 16, y: 19, rx: 9.4, ry: 3.8 } });
    S.r(12.4, 21.6, 2, 6.2, 'ostn', { ol: true, flat: 1 }); S.r(17.8, 21.6, 2, 6.2, 'ostn', { ol: true, flat: 1 });
    S.e(12.6, 27.8, 2.6, .9, 'ostn', { ol: true, flat: 1 }); S.e(18.8, 27.8, 2.6, .9, 'ostn', { ol: true, flat: 1 });
    S.p([[21, 15], [25.2, 9.4], [28.8, 11], [29, 16.4], [25, 20.4]], 'white', { ol: true, flat: 1, sm: 1 });
    S.back();
    S.e(16, 17.6, 8.8 + 1.4 * f2, 5.6 + f2, 'coal', { ol: true });
    S.e(9.8, 20.6, 2.6, 2.2, 'white', { ol: true, flat: 1 }); S.e(22.2, 20.6, 2.6, 2.2, 'white', { ol: true, flat: 1 });
    S.front();
    S.r(15, 6 + hd, 2, 11.8 - hd, 'ostn', { ol: true, flat: 1 });
    collar(S, 14, 10.8 + hd, 4);
    S.e(16, 4.4 + hd, 4.6, 3.8, 'ostn', { ol: true });
    S.face({ x: 16, y: 3.6 + hd, ex: 5.6, my: 2.4, lash: 0, nm: 1 });
    S.p([[14.4, 4.6 + hd], [17.6, 4.6 + hd], [17, (op ? 8 : 7) + hd], [15, (op ? 8 : 7) + hd]], 'gold', { flat: 1 });
  });

  /* ===== الحصان العربي: the Arabian horse. Chestnut, a long mane, a high tail, a white blaze, white socks ===== */
  add('horse', 'حصان', 'animal', 'n', function (S, m) {
    quad(S, m, { brx: 7.8, bry: 3.7, lx: [9, 12, 21, 24], lm: ['chest', 'chest', 'chest', 'chest'], hoof: 'coal', body: 'chest', belly: 'hoop', hrx: 4.8, hry: 4.7, mrx: 3.4, mry: 2.3, muzzle: 'hoop', ex: 5, hat: 3, top: 2,
      legm: function (S) { var xs = [9, 12, 21, 24], i; for (i = 0; i < 4; i++) S.r(xs[i], 23, 2, 2, 'cream', { flat: 1 }); },
      tail: function (S, by, d) { S.p([[26.2, by - 3.4], [31, by - 1], [31.4, by + 7 + d * 2], [29, by + 3.4], [28, by + 1]], 'coal', { ol: true, sm: 1 }); },
      mane: function (S, hd) { S.p([[10.6, 6.6 + hd], [14, 9.6 + hd], [13.6, 16.4 + hd], [11, 15.4 + hd], [12, 11 + hd]], 'coal', { ol: true, flat: 1, sm: 1 }); },
      ears: function (S, hd, d) { S.p([[4.4, 5.2 + hd + d], [5.4, 1.2 + hd + d], [7.6, 4.6 + hd]], 'chest', { ol: true, flat: 1 }); S.p([[11.6, 5.2 + hd + d], [10.6, 1.2 + hd + d], [8.4, 4.6 + hd]], 'chest', { ol: true, flat: 1 }); S.r(7.2, 4 + hd, 1.6, 6.6, 'cream', { flat: 1 }); } });
  });

  /* ===== الوعل: the Nubian ibex. Sandy, a beard, big ridged horns swept back over the neck ===== */
  add('ibex', 'وعل', 'animal', 's', function (S, m) {
    quad(S, m, { brx: 8.2, bry: 3.9, lx: [9, 12, 21, 24], lm: ['fbr', 'fbd', 'fbd', 'fbr'], hoof: 'dark', body: 'tan', belly: 'cream', hrx: 5, hry: 4.4, mrx: 3.2, mry: 2, muzzle: 'cream', ex: 5.4, hat: 3, top: 0,
      tail: function (S, by, d) { S.p([[27.4, by - 2.6], [30, by - 1.6], [29.4, by + 1.8 + d * 2]], 'fbd', { ol: true, flat: 1 }); },
      back: function (S, by, brx, bry) { S.l(14, by - .4, 26, by - .4, '#8A5E3F', 1, { flat: 1 }); },
      ears: function (S, hd, d) { S.e(3.2, 7.4 + hd + d, 1.8, 1, 'tan', { ol: true, flat: 1 }); S.e(12.8, 7.4 + hd + d, 1.8, 1, 'tan', { ol: true, flat: 1 }); },
      top2: function (S, hd, d) {
        S.p([[5.6, 5.2 + hd], [5.6, 2.8 + hd], [7.4, 0.8 + hd], [10.4, 0.2 + hd], [13.2, 1.2 + hd], [14.8, 3.4 + hd], [15.2, 6.2 + hd], [13.9, 5.8 + hd], [13.4, 3.8 + hd], [11.8, 2.5 + hd], [9.6, 2.1 + hd], [8, 2.7 + hd], [7.2, 4 + hd], [7.2, 5.6 + hd]], 'horn', { ol: true, flat: 1, sm: 1 });
        S.l(9.2, 0.6 + hd, 9.4, 2.4 + hd, '#8C7852', 1, { flat: 1 }); S.l(12, 1.4 + hd, 12.9, 3.5 + hd, '#8C7852', 1, { flat: 1 });
        S.p([[6.4, 14.4 + hd], [9.6, 14.4 + hd], [8, 18 + hd]], 'fbd', { ol: true, flat: 1 });
      } });
  });

  PET.dualIds = IDS;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
