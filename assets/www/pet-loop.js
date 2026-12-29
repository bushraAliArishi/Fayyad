/* pet-loop.js: the ninth look, «كرتون» (l, cartoon): the companion drawn the way the Loop sketches drew it.
   One thick even navy outline around the whole silhouette, flat fills, solid blue limbs, capsule eyes and a small smile, on a softly tinted rounded panel
   (the tint follows the mood: yellow for the crowned one, sky blue for the one that is under water). All thirteen characters have it in all twelve moods,
   and the twelve moods are the app's own (1 ملكة الوفرة to 12 غرقانة), so nothing is mapped.
   Unlike the other looks it is not made from an existing drawing: sections 1 and 2 are the drawing code of the design sketches (kit.js and chars.js) lowered to
   plain ES5 and put side by side, and they draw exactly what the sketches drew (a test compares every character in every mood with a stored fingerprint of the drawing that was checked against the sketches).
   Everything is a pure function of (character, mood), so the same code can draw a still today and a frame of a film tomorrow (splash.js uses it).
   Section 3 is the part that belongs to the app: it adds the look to PET.LOOKS, wraps PET.paint and PET.canLook the way pet-looks2.js does, and draws the svg shell
   (class pt lp, the same options as PET.svg: { ch, uid, stage, pat, label, attrs }). With stage:false (the little icon in the settings) it draws the head only.
   Loads after pet-looks2.js. Nothing here evaluates text as code, reads the page or touches the network. */
(function (W) {
  'use strict';
  var PET = W.PET;
  if (!PET || !PET.paint || !PET.LOOKS || !PET.canLook) return;
  var G = {};

  /* ---------- 1. the drawing kit: outline, faces, props, effects (from the design sketch kit.js) ---------- */
  /* Fayyad drawing kit, "Loop" mascot style:
     one thick even outline around the whole silhouette, flat fills, solid blue limbs,
     capsule eyes and a small smile. Everything is a pure function of (character, state, options)
     so the same code draws stills and motion frames. 200 x 200 box, ground line y = 186. */
  (function (g) {
    'use strict';
    var P = {
      paper: '#FFF7E0', paper2: '#FFFDF3', cream: '#FDF0CC', cream2: '#F4DFA9',
      ink: '#2C3E6B', ink2: '#43578F', inkSoft: '#6B7BA6', inkDark: '#172044',
      sky: '#C6DCF4', sky2: '#9CC3EC', gold: '#EDBB4B', goldDeep: '#C98F1E',
      coral: '#E2553F', leaf: '#3E9A68', leaf2: '#7CC08A', turq: '#2BAFA6',
      clay: '#C98A5B', clayDeep: '#A96B40', sand: '#EBCB93', rose: '#F29BB0',
      white: '#FFFFFF', brown: '#A9744A', grey: '#C9D2E6', water: '#86C5F2', water2: '#4A93D6',
      drop: '#A9DAF7', night: '#1A2347'
    };
    var f = function (n) { return Math.round(n * 100) / 100; };
    var _uid = 0;
    var uid = function (p) { return 'lp' + (p || 'u') + (++_uid); };
    /* ---------- small helpers ---------- */
    var S = function (w, c) { return "fill=\"none\" stroke=\"".concat(c || P.inkDark, "\" stroke-width=\"").concat(w, "\" stroke-linecap=\"round\" stroke-linejoin=\"round\""); };
    var ell = function (cx, cy, rx, ry, x) { return "<ellipse cx=\"".concat(f(cx), "\" cy=\"").concat(f(cy), "\" rx=\"").concat(f(rx), "\" ry=\"").concat(f(ry), "\" ").concat(x || '', "/>"); };
    var circ = function (cx, cy, r, x) { return "<circle cx=\"".concat(f(cx), "\" cy=\"").concat(f(cy), "\" r=\"").concat(f(r), "\" ").concat(x || '', "/>"); };
    var rect = function (x, y, w, h, r, x2) { return "<rect x=\"".concat(f(x), "\" y=\"").concat(f(y), "\" width=\"").concat(f(w), "\" height=\"").concat(f(h), "\" rx=\"").concat(f(r || 0), "\" ").concat(x2 || '', "/>"); };
    var path = function (d, x) { return "<path d=\"".concat(d, "\" ").concat(x || '', "/>"); };
    var grp = function (inner, t, x) { return "<g ".concat(t ? "transform=\"".concat(t, "\"") : '', " ").concat(x || '', ">").concat(inner, "</g>"); };
    /* union outline: draw every shape fat in ink, then again in fill: only the outer rim stays */
    function sil(items, o) {
      o = o || {};
      var w = o.w == null ? 6.5 : o.w, fill = o.fill || P.cream, ink = o.ink || P.ink;
      var a = '', b = '';
      for (var _i = 0, items_1 = items; _i < items_1.length; _i++) {
        var it = items_1[_i];
        if (typeof it === 'string') {
          a += it;
          b += it;
        }
        else if (it.tube) {
          a += "<path d=\"".concat(it.tube, "\" fill=\"none\" stroke=\"").concat(ink, "\" stroke-width=\"").concat(f(it.w + 2 * w), "\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>");
          b += "<path d=\"".concat(it.tube, "\" fill=\"none\" stroke=\"").concat(fill, "\" stroke-width=\"").concat(f(it.w), "\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>");
        }
      }
      return "<g stroke-linejoin=\"round\" stroke-linecap=\"round\"><g fill=\"".concat(ink, "\" stroke=\"").concat(ink, "\" stroke-width=\"").concat(f(2 * w), "\">").concat(a, "</g><g fill=\"").concat(fill, "\" stroke=\"none\">").concat(b, "</g></g>");
    }
    /* ---------- faces (local coordinates: 0,0 between the eyes and the mouth) ---------- */
    var E = P.inkDark;
    var cap = function (x, y, w, h) { return rect(x - w / 2, y - h / 2, w, h, w / 2, "fill=\"".concat(E, "\"")); };
    var shine = function (x, y, r) { return circ(x, y, r || 2.2, 'fill="#fff"'); };
    var _bx = 25;
    var blush = function (a, r) { return ell(-_bx, 8, 6.6 * (r || 1), 4.2 * (r || 1), "fill=\"".concat(P.rose, "\" opacity=\"").concat(a, "\"")) + ell(_bx, 8, 6.6 * (r || 1), 4.2 * (r || 1), "fill=\"".concat(P.rose, "\" opacity=\"").concat(a, "\"")); };
    var arcU = function (x0, x1, y, h, w) { return path("M".concat(x0, ",").concat(y, " Q").concat((x0 + x1) / 2, ",").concat(y - h, " ").concat(x1, ",").concat(y), S(w || 4.6)); };
    var arcD = function (x0, x1, y, h, w) { return path("M".concat(x0, ",").concat(y, " Q").concat((x0 + x1) / 2, ",").concat(y + h, " ").concat(x1, ",").concat(y), S(w || 4.2)); };
    var tear = function (x, y) { return path("M".concat(x - 3.2, ",").concat(y, " q-3.4,13 -1.4,24 h9.2 q2,-11 -1.4,-24 Z"), "fill=\"".concat(P.drop, "\" stroke=\"").concat(E, "\" stroke-width=\"2\" stroke-linejoin=\"round\"")); };
    var FACES = {
      1: function () { return arcU(-26, -9, 0, 12, 4.8) + arcU(9, 26, 0, 12, 4.8) +
        path('M-11,8 Q0,28 11,8 Z', "fill=\"".concat(E, "\"")) + ell(0, 15.2, 5.2, 3.2, "fill=\"".concat(P.coral, "\"")) + blush(0.75, 1.15); },
      2: function () { return cap(-17, -3, 9.5, 18) + cap(17, -3, 9.5, 18) + shine(-15, -7.5, 2.8) + shine(19, -7.5, 2.8) + shine(-18.5, 0, 1.4) + shine(15.5, 0, 1.4) +
        path('M-9.5,9 Q0,24 9.5,9 Z', "fill=\"".concat(E, "\"")) + ell(0, 15.5, 4.6, 2.8, "fill=\"".concat(P.coral, "\"")) + blush(0.65); },
      3: function () { return arcU(-24, -10, 0, 9, 4.4) + arcU(10, 24, 0, 9, 4.4) +
        path('M-8,9 Q0,19 8,9', S(3.8)) + blush(0.7); },
      4: function () { return arcD(-24, -10, -3, 8, 4.4) + arcD(10, 24, -3, 8, 4.4) +
        path('M-6,11 Q0,16 6,11', S(3.6)) + blush(0.5); },
      5: function () { return cap(-17, -3, 8, 14) + cap(17, -3, 8, 14) + path('M-6.5,13 Q0,11.5 6.5,13', S(3.8)) + blush(0.3); },
      6: function () { return cap(-15, -4, 8, 14) + cap(19, -4, 8, 14) + path('M-27,-16 Q-18,-24 -9,-17', S(3.4)) + path('M10,-14 L26,-14', S(3.4)) +
        path('M-7,13 Q2,16 10,8', S(3.8)) + blush(0.35); },
      7: function () { return cap(-17, -2, 8, 15) + cap(17, -2, 8, 15) + path('M-27,-11 L-10,-19', S(3.6)) + path('M10,-19 L27,-11', S(3.6)) +
        path('M-10,14 Q-5,9 0,14 T10,14', S(3.6)) + blush(0.25); },
      8: function () { return circ(-17, -3, 9, "fill=\"#fff\" stroke=\"".concat(E, "\" stroke-width=\"3\"")) + circ(17, -3, 9, "fill=\"#fff\" stroke=\"".concat(E, "\" stroke-width=\"3\"")) +
        circ(-16, -2, 3.6, "fill=\"".concat(E, "\"")) + circ(16, -2, 3.6, "fill=\"".concat(E, "\"")) +
        path('M-28,-16 L-9,-23', S(3.6)) + path('M9,-23 L28,-16', S(3.6)) + path('M-10,15 l4,-5 l4,5 l4,-5 l4,5 l4,-5', S(3.4)); },
      9: function () { return path('M-25,-4 A7.5,7.5 0 0 0 -9.5,-4 Z', "fill=\"".concat(E, "\"")) + path('M9.5,-4 A7.5,7.5 0 0 0 25,-4 Z', "fill=\"".concat(E, "\"")) +
        path('M-25,5 Q-17,8.5 -9,5', S(2.2, P.inkSoft)) + path('M9,5 Q17,8.5 25,5', S(2.2, P.inkSoft)) + path('M-7,15 Q0,12 7,15', S(3.6)); },
      10: function () { return cap(-17, 0, 8, 14) + cap(17, 0, 8, 14) + path('M-28,-9 L-10,-20', S(3.8)) + path('M10,-20 L28,-9', S(3.8)) +
        path('M-9,17 Q0,9 9,17', S(3.8)); },
      11: function () { return arcU(-26, -9, 1, 9, 4.8) + arcU(9, 26, 1, 9, 4.8) + tear(-17, 4) + tear(17, 4) +
        path('M-28,-9 L-12,-17', S(3.4)) + path('M12,-17 L28,-9', S(3.4)) + path('M-11,19 Q0,4 11,19 Z', "fill=\"".concat(E, "\"")); },
      12: function () { return circ(-17, -3, 9.5, "fill=\"#fff\" stroke=\"".concat(E, "\" stroke-width=\"3\"")) + circ(17, -3, 9.5, "fill=\"#fff\" stroke=\"".concat(E, "\" stroke-width=\"3\"")) +
        circ(-17, -6, 4, "fill=\"".concat(E, "\"")) + circ(17, -6, 4, "fill=\"".concat(E, "\"")) +
        path('M-28,-17 L-9,-25', S(3.6)) + path('M9,-25 L28,-17', S(3.6)) + ell(0, 15, 5.6, 7.6, "fill=\"".concat(E, "\"")); }
    };
    function face(st, a, o) {
      o = o || {};
      _bx = a.bl || 25;
      var inner = FACES[st] ? FACES[st]() : FACES[5]();
      if (o.blink)
        inner = cap(-17, -1, 9, 3) + cap(17, -1, 9, 3) + FACES[5]().replace(/<rect[^>]*>/g, '').replace(/<circle[^>]*>/g, '');
      return "<g transform=\"translate(".concat(f(a.fx), " ").concat(f(a.fy), ") scale(").concat(a.fk, ")\">").concat(inner, "</g>");
    }
    /* ---------- props ---------- */
    function sparkle(x, y, s, c) {
      return "<path transform=\"translate(".concat(f(x), " ").concat(f(y), ") scale(").concat(s / 10, ")\" d=\"M0,-10 Q1.6,-1.6 10,0 Q1.6,1.6 0,10 Q-1.6,1.6 -10,0 Q-1.6,-1.6 0,-10 Z\" fill=\"").concat(c || P.gold, "\" stroke=\"").concat(P.ink, "\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/>");
    }
    function heart(x, y, s, c) {
      return "<path transform=\"translate(".concat(f(x), " ").concat(f(y), ") scale(").concat(s / 10, ")\" d=\"M0,9 C-12,0 -11,-11 -4.5,-11 C-1.5,-11 0,-8.5 0,-7.5 C0,-8.5 1.5,-11 4.5,-11 C11,-11 12,0 0,9 Z\" fill=\"").concat(c || P.coral, "\" stroke=\"").concat(P.ink, "\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/>");
    }
    function crown(x, y, s, rot) {
      return "<g transform=\"translate(".concat(f(x), " ").concat(f(y), ") rotate(").concat(rot || -5, ") scale(").concat((s || 1), ")\" stroke=\"").concat(P.ink, "\" stroke-width=\"3.2\" stroke-linejoin=\"round\" stroke-linecap=\"round\">") +
        "<path d=\"M-18,0 L-20,-27 L-9,-15 L0,-32 L9,-15 L20,-27 L18,0 Z\" fill=\"".concat(P.gold, "\"/>") +
        rect(-19, -8, 38, 9, 3, "fill=\"".concat(P.goldDeep, "\"")) +
        circ(-20, -29, 3.6, "fill=\"".concat(P.gold, "\"")) + circ(0, -34, 3.8, "fill=\"".concat(P.gold, "\"")) + circ(20, -29, 3.6, "fill=\"".concat(P.gold, "\"")) +
        circ(-9, -3.6, 2.5, "fill=\"".concat(P.coral, "\" stroke-width=\"1.6\"")) + circ(0, -3.6, 2.5, "fill=\"".concat(P.turq, "\" stroke-width=\"1.6\"")) + circ(9, -3.6, 2.5, "fill=\"".concat(P.coral, "\" stroke-width=\"1.6\"")) +
        "</g>";
    }
    function balloon(x, y, tx, ty, c) {
      return "<path d=\"M".concat(f(x), ",").concat(f(y + 20), " Q").concat(f(x - 12), ",").concat(f((y + ty) / 2 + 6), " ").concat(f(tx), ",").concat(f(ty), "\" ").concat(S(2.4, P.ink), "/>") +
        "<g stroke=\"".concat(P.ink, "\" stroke-width=\"3.2\" stroke-linejoin=\"round\">") +
        ell(x, y, 16, 20, "fill=\"".concat(c || P.coral, "\"")) + path("M".concat(f(x - 3.4), ",").concat(f(y + 19), " L").concat(f(x), ",").concat(f(y + 24), " L").concat(f(x + 3.4), ",").concat(f(y + 19), " Z"), "fill=\"".concat(c || P.coral, "\"")) + "</g>" +
        ell(x - 6, y - 7, 3.4, 6, "fill=\"#fff\" opacity=\".75\" transform=\"rotate(25 ".concat(f(x - 6), " ").concat(f(y - 7), ")\""));
    }
    function steam(x, y) {
      return path("M".concat(x - 5, ",").concat(y, " q-5,-6 0,-11 t0,-11"), S(2.8, P.inkSoft)) + path("M".concat(x + 5, ",").concat(y + 2, " q5,-6 0,-11 t0,-9"), S(2.8, P.inkSoft));
    }
    function finjan(x, y, s) {
      s = s || 1;
      return "<g transform=\"translate(".concat(f(x), " ").concat(f(y), ") scale(").concat(s, ")\" stroke=\"").concat(P.ink, "\" stroke-width=\"3\" stroke-linejoin=\"round\" stroke-linecap=\"round\">") +
        ell(0, 9, 19, 5, "fill=\"".concat(P.sky, "\"")) +
        path('M-13,-12 L13,-12 L10,5 Q0,10 -10,5 Z', "fill=\"".concat(P.paper2, "\"")) +
        path('M-12,-6 H12', "stroke-width=\"2.4\" stroke=\"".concat(P.coral, "\"")) +
        path('M-9,-1 l3,-3 l3,3 l3,-3 l3,3 l3,-3 l3,3', "stroke-width=\"1.8\" stroke=\"".concat(P.turq, "\"")) +
        ell(0, -12, 13, 3, "fill=\"".concat(P.clayDeep, "\"")) +
        "</g>" + steam(x, y - 18 * s);
    }
    function coin(x, y, r) {
      r = r || 11;
      return circ(x, y, r, "fill=\"".concat(P.gold, "\" stroke=\"").concat(P.ink, "\" stroke-width=\"3\"")) + circ(x, y, r - 4.4, "fill=\"none\" stroke=\"".concat(P.goldDeep, "\" stroke-width=\"1.8\"")) +
        path("M".concat(f(x - 3), ",").concat(f(y - 3), " q3,-3 6,0"), S(1.8, '#fff'));
    }
    function sweat(x, y, s) {
      return "<path transform=\"translate(".concat(f(x), " ").concat(f(y), ") scale(").concat(s || 1, ")\" d=\"M0,-11 C6,-3 8.5,2 8.5,5.5 C8.5,10 4.5,12.5 0,12.5 C-4.5,12.5 -8.5,10 -8.5,5.5 C-8.5,2 -6,-3 0,-11 Z\" fill=\"").concat(P.drop, "\" stroke=\"").concat(P.ink, "\" stroke-width=\"2.6\" stroke-linejoin=\"round\"/>") +
        ell(x - 2.6 * (s || 1), y + 5 * (s || 1), 1.6 * (s || 1), 2.8 * (s || 1), 'fill="#fff" opacity=".8"');
    }
    function bag(x, y, s) {
      s = s || 1;
      return "<g transform=\"translate(".concat(f(x), " ").concat(f(y), ") scale(").concat(s, ")\" stroke=\"").concat(P.ink, "\" stroke-width=\"3.2\" stroke-linejoin=\"round\" stroke-linecap=\"round\">") +
        path('M-17,12 C-26,-2 -12,-14 -7,-17 L7,-17 C12,-14 26,-2 17,12 Q0,17 -17,12 Z', "fill=\"".concat(P.brown, "\"")) +
        path('M-9,-17 Q0,-12 9,-17 L11,-23 Q0,-19 -11,-23 Z', "fill=\"".concat(P.clay, "\"")) +
        path('M-10,-13 Q0,-9 10,-13', "fill=\"none\" stroke-width=\"2.6\"") +
        path('M-6,2 q6,-5 12,0', "fill=\"none\" stroke-width=\"2\" stroke=\"".concat(P.clayDeep, "\"")) +
        "</g>";
    }
    function cloud(x, y, s, c) {
      var it = [ell(-16, 4, 13, 10), ell(0, -3, 16, 13), ell(16, 4, 13, 10), rect(-16, 2, 32, 12, 6)];
      return "<g transform=\"translate(".concat(f(x), " ").concat(f(y), ") scale(").concat(s || 1, ")\">").concat(sil(it, { w: 3.2, fill: c || P.grey }), "</g>");
    }
    function dust(x, y) {
      return circ(x, y, 5, "fill=\"".concat(P.paper2, "\" stroke=\"").concat(P.inkSoft, "\" stroke-width=\"2.2\"")) + circ(x + 10, y - 5, 3.6, "fill=\"".concat(P.paper2, "\" stroke=\"").concat(P.inkSoft, "\" stroke-width=\"2.2\"")) + circ(x + 17, y + 1, 2.6, "fill=\"".concat(P.paper2, "\" stroke=\"").concat(P.inkSoft, "\" stroke-width=\"2.2\""));
    }
    function bubbles(list) {
      return list.map(function (b) { return circ(b[0], b[1], b[2], "fill=\"#fff\" fill-opacity=\".55\" stroke=\"".concat(P.ink, "\" stroke-width=\"2.2\"")); }).join('');
    }
    function waves(y0, t) {
      t = t || 0;
      var seg = function (n) { return 't30,0 '.repeat(n); };
      var back = "M-260,".concat(f(y0 - 8), " q15,-8 30,0 ").concat(seg(22), " V420 H-260 Z");
      var front = "M-290,".concat(f(y0), " q15,-9 30,0 ").concat(seg(22), " V420 H-290 Z");
      return "<g transform=\"translate(".concat(f(18 * Math.sin(t * 6.2832)), " 0)\">").concat(path(back, "fill=\"".concat(P.water, "\" stroke=\"").concat(P.ink, "\" stroke-width=\"3.2\" stroke-linejoin=\"round\"")), "</g>") +
        "<g transform=\"translate(".concat(f(-14 * Math.sin(t * 6.2832)), " 0)\">").concat(path(front, "fill=\"".concat(P.water2, "\" stroke=\"").concat(P.ink, "\" stroke-width=\"3.4\" stroke-linejoin=\"round\""))) +
        path("M20,".concat(f(y0 + 12), " q8,-5 16,0 M92,").concat(f(y0 + 16), " q8,-5 16,0 M148,").concat(f(y0 + 10), " q8,-5 16,0"), S(2.4, '#CFE8FB')) + "</g>";
    }
    function ring(cx, cy, rx, ry, half) {
      var id = uid('rg');
      var y0 = half === 'back' || half === 'full' ? cy - ry - 40 : cy, h = half === 'back' ? ry + 40 : half === 'full' ? 2 * ry + 90 : ry + 50;
      return "<clipPath id=\"".concat(id, "\"><rect x=\"").concat(f(cx - rx - 40), "\" y=\"").concat(f(y0), "\" width=\"").concat(f(2 * rx + 80), "\" height=\"").concat(f(h), "\"/></clipPath><g clip-path=\"url(#").concat(id, ")\">") +
        ell(cx, cy, rx, ry, "fill=\"none\" stroke=\"".concat(P.ink, "\" stroke-width=\"19\"")) +
        ell(cx, cy, rx, ry, "fill=\"none\" stroke=\"".concat(P.coral, "\" stroke-width=\"13\"")) +
        ell(cx, cy, rx, ry, "fill=\"none\" stroke=\"#fff\" stroke-width=\"13\" stroke-dasharray=\"16 32\" stroke-dashoffset=\"8\"") + "</g>";
    }
    /* ---------- the camel (فيّاضة) ---------- */
    var CAMEL_A = { fx: 58, fy: 71, fk: 0.84, tx: 58, ty: 45, sx: 90, sy: 52, ax: 58, ay: 16, bx: 128, by: 84, gx: 34, gy: 176 };
    function camel(st, o) {
      o = o || {};
      var W = 6.5, ink = P.ink, fill = o.fill || P.cream;
      var walk = !!o.walk, s1 = walk ? Math.sin((o.ph || 0) * 6.2832) : 0;
      var lift = (st === 2 ? 12 : 0) + (o.lift || 0) + (walk ? -Math.abs(s1) * 2.4 : 0);
      var drop = (st === 12 ? 22 : st === 9 ? 4 : st === 11 || st === 10 ? 2 : 0) + (o.dy || 0);
      var dy = drop - lift;
      var legs = [[94, true, 1], [146, true, -1], [116, false, -1], [168, false, 1]];
      var leg = function (_a) {
        var x = _a[0], far = _a[1], sg = _a[2];
        var ang = walk ? 19 * s1 * sg : 0, up = walk ? -6 * Math.max(0, s1 * sg) : 0;
        if (st === 2)
          ang = x < 130 ? 28 : -28;
        return "<g transform=\"translate(0 ".concat(f(dy + up), ") rotate(").concat(f(ang), " ").concat(x, " 142)\">").concat(rect(x - 11, 132, 22, 52, 11, "fill=\"".concat(far ? P.ink2 : ink, "\"")), "</g>");
      };
      var items = [
        ell(122, 124, 56, 34), ell(128, 92, 21, 24), ell(128, 105, 31, 17),
        { tube: 'M88,122 L64,90', w: 36 },
        ell(58, 67, 28, 25), ell(57, 83, 17, 12),
        "<ellipse cx=\"34\" cy=\"47\" rx=\"8.5\" ry=\"13\" transform=\"rotate(-28 34 47)\"/>",
        "<ellipse cx=\"82\" cy=\"47\" rx=\"8.5\" ry=\"13\" transform=\"rotate(28 82 47)\"/>",
        { tube: 'M174,118 Q190,122 192,138', w: 9 }
      ];
      var cid = uid('cl');
      var blanket = "<clipPath id=\"".concat(cid, "\">").concat(rect(101, 103, 58, 37, 9), "</clipPath>") +
        "<g clip-path=\"url(#".concat(cid, ")\">") + rect(101, 103, 58, 13, 0, "fill=\"".concat(P.coral, "\"")) + rect(101, 116, 58, 12, 0, "fill=\"".concat(P.gold, "\"")) + rect(101, 128, 58, 12, 0, "fill=\"".concat(P.turq, "\"")) +
        path('M101,122 l7,-6 l7,6 l7,-6 l7,6 l7,-6 l7,6 l7,-6 l7,6', S(2.4, P.ink)) + "</g>" +
        rect(101, 103, 58, 37, 9, "fill=\"none\" stroke=\"".concat(P.ink, "\" stroke-width=\"3.2\"")) +
        [0, 1, 2, 3, 4, 5].map(function (i) { return ell(108 + i * 8.8, 143, 2.6, 3.8, "fill=\"".concat(P.ink, "\"")); }).join('');
      var upper = sil(items, { w: W, fill: fill }) +
        ell(192, 145, 7, 10, "fill=\"".concat(ink, "\"")) +
        ell(57, 84, 15, 10.5, "fill=\"".concat(P.cream2, "\"")) +
        "<ellipse cx=\"34\" cy=\"48\" rx=\"4\" ry=\"7.5\" transform=\"rotate(-28 34 48)\" fill=\"".concat(P.rose, "\"/><ellipse cx=\"82\" cy=\"48\" rx=\"4\" ry=\"7.5\" transform=\"rotate(28 82 48)\" fill=\"").concat(P.rose, "\"/>") +
        blanket + face(st, CAMEL_A, o);
      var before = '', after = '', under = '';
      under += ell(122, 188, 62 - lift * 0.9, 6, "fill=\"".concat(P.ink, "\" opacity=\"").concat(st === 12 ? 0 : 0.14, "\""));
      var body = grp(legs.map(leg).join('') + upper, "translate(0 ".concat(f(dy), ")"));
      // keep legs separate from the body shift (legs carry their own dy), so draw them outside the shifted group
      var bodyOnly = grp(upper, "translate(0 ".concat(f(dy), ")"));
      var legsSvg = legs.map(leg).join('');
      var props = '';
      var A = CAMEL_A, T = "translate(0 ".concat(f(dy), ")");
      var at = function (s) { return grp(s, T); };
      switch (st) {
        case 1:
          props = at(crown(A.tx, A.ty + 2, 1.05, -6)) + sparkle(24, 34, 9) + sparkle(98, 18, 11) + sparkle(168, 44, 8) + sparkle(176, 96, 6) + circ(14, 70, 2.6, "fill=\"".concat(P.gold, "\"")) + circ(110, 40, 2.4, "fill=\"".concat(P.gold, "\""));
          break;
        case 2:
          props = balloon(160, 34, A.bx, A.by + dy, P.coral) + at(heart(20, 40, 9, P.coral) + heart(94, 30, 7, P.rose));
          break;
        case 3:
          props = at(heart(40, 22, 9, P.coral) + heart(64, 12, 7, P.rose) + heart(86, 26, 6, P.coral));
          break;
        case 4:
          props = finjan(30, 168, 1.05);
          break;
        case 6:
          props = at(coin(20, 38, 11) + sparkle(36, 22, 8) + sparkle(8, 52, 5));
          break;
        case 7:
          props = at(sweat(92, 54, 1));
          break;
        case 8:
          props = at(sweat(92, 52, 1) + sweat(100, 72, 0.8));
          break;
        case 9:
          props = bag(30, 168, 0.9) + dust(52, 178) + dust(150, 184);
          break;
        case 10:
          props = bag(30, 168, 0.9) + at(cloud(56, 10, 1));
          break;
        case 11:
          props = bag(30, 168, 0.9);
          break;
        case 12: {
          var wy = 150, t = o.wt || 0;
          props = '';
          after = ring(118, wy - 6 + (o.rb || 0), 46, 14) + waves(wy, t) + bubbles([[28, 58, 5], [20, 44, 3.4], [100, 66, 4], [108, 52, 2.8]]);
          break;
        }
      }
      return under + legsSvg + bodyOnly + props + after;
    }
    /* ---------- dispatcher ---------- */
    var STATES = [
      null,
      { n: 1, ar: 'ملكة الوفرة', band: '٨٠٪ فأكثر من المصروف اليومي' },
      { n: 2, ar: 'طايرة من الفرح', band: '٦٠ – ٨٠٪' },
      { n: 3, ar: 'مبسوطة', band: '٤٥ – ٦٠٪' },
      { n: 4, ar: 'رايقة', band: '٣٢ – ٤٥٪' },
      { n: 5, ar: 'ماشي حالها', band: '٢٢ – ٣٢٪' },
      { n: 6, ar: 'حاسبة حسابها', band: '١٥ – ٢٢٪' },
      { n: 7, ar: 'قلقانة', band: '١٠ – ١٥٪' },
      { n: 8, ar: 'مضيّقة', band: '٦ – ١٠٪' },
      { n: 9, ar: 'على الحديدة', band: 'أقل من ٦٪' },
      { n: 10, ar: 'عليها دين', band: 'عجز أقل من ٤٪ من الراتب' },
      { n: 11, ar: 'مديونة', band: 'عجز ٤ – ١٥٪' },
      { n: 12, ar: 'غرقانة', band: 'عجز ١٥٪ فأكثر' }
    ];
    var CHARS = { camel: { draw: camel, anchors: CAMEL_A } };
    function pet(id, st, o) { return (CHARS[id] || CHARS.camel).draw(st, o); }
    function svg(id, st, o, size) {
      return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 200 200\" width=\"".concat(size || 200, "\" height=\"").concat(size || 200, "\" role=\"img\">").concat(pet(id, st, o), "</svg>");
    }
    g.FK = { P: P, S: S, f: f, uid: uid, ell: ell, circ: circ, rect: rect, path: path, grp: grp, sil: sil, face: face, FACES: FACES, sparkle: sparkle, heart: heart, crown: crown, balloon: balloon, finjan: finjan, coin: coin, sweat: sweat, bag: bag, cloud: cloud, dust: dust, bubbles: bubbles, waves: waves, ring: ring, steam: steam, CHARS: CHARS, STATES: STATES, pet: pet, svg: svg };
  })(G);

  /* ---------- 2. the thirteen characters on shared anchors, so every mood works on every body (from the design sketch chars.js) ---------- */
  /* Characters on shared anchors, so every one of the 12 states works on every body.
     Loads after kit.js and registers into FK.CHARS. */
  (function (g) {
    'use strict';
    var K = g.FK;
    var P = K.P, S = K.S, f = K.f, uid = K.uid, ell = K.ell, circ = K.circ, rect = K.rect, path = K.path, grp = K.grp, sil = K.sil, face = K.face, sparkle = K.sparkle, heart = K.heart, crown = K.crown, balloon = K.balloon, finjan = K.finjan, coin = K.coin, sweat = K.sweat, bag = K.bag, cloud = K.cloud, dust = K.dust, bubbles = K.bubbles, waves = K.waves, ring = K.ring;
    var INK = P.ink;
    var rot = function (s, a, x, y) { return "<g transform=\"rotate(".concat(a, " ").concat(x, " ").concat(y, ")\">").concat(s, "</g>"); };
    /* ---------- state effects shared by all characters ---------- */
    function fx(st, A, o) {
      o = o || {};
      var lift = (st === 2 ? 12 : 0) + (o.lift || 0);
      var sink = st === 12 ? (A.sink == null ? 22 : A.sink) : st === 9 ? 4 : (st === 10 || st === 11) ? 2 : 0;
      var dy = sink + (o.dy || 0) - lift;
      var T = function (s) { return grp(s, "translate(0 ".concat(f(dy), ")")); };
      var tx = A.tx, ty = A.ty;
      var props = '', after = '', pre = '';
      var sh = A.sh || [100, 188, 58];
      var shadow = ell(sh[0], sh[1], sh[2] - lift * 0.9, 6, "fill=\"".concat(INK, "\" opacity=\"").concat(st === 12 ? 0 : 0.14, "\""));
      switch (st) {
        case 1:
          props = T(crown(tx, ty + 2, A.cs || 1.05, -6)) + sparkle(tx - 46, ty - 12, 9) + sparkle(tx + 46, ty - 26, 11) + sparkle(tx + 92, ty + 12, 8) + sparkle(tx - 62, ty + 36, 6) +
            circ(tx - 70, ty + 8, 2.6, "fill=\"".concat(P.gold, "\"")) + circ(tx + 60, ty - 8, 2.4, "fill=\"".concat(P.gold, "\""));
          break;
        case 2:
          props = balloon(Math.min(176, A.bx + 36), A.by - 64, A.bx, A.by + dy, P.coral) + T(heart(tx - 36, ty - 6, 9, P.coral) + heart(tx + 38, ty - 14, 7, P.rose));
          break;
        case 3:
          props = T((A.hearts || [[A.ax - 20, A.ay + 6, 9, P.coral], [A.ax + 6, A.ay - 4, 7, P.rose], [A.ax + 28, A.ay + 10, 6, P.coral]]).map(function (h) { return heart(h[0], h[1], h[2], h[3]); }).join(''));
          break;
        case 4:
          props = finjan(A.gx, A.gy, 1.05);
          break;
        case 6:
          props = T(coin(tx - 40, ty - 4, 11) + sparkle(tx - 24, ty - 20, 8) + sparkle(tx - 52, ty + 12, 5));
          break;
        case 7:
          props = T(sweat(A.sx, A.sy, 1));
          break;
        case 8:
          props = T(sweat(A.sx, A.sy - 2, 1) + sweat(A.sx + 8, A.sy + 20, 0.8));
          break;
        case 9:
          props = bag(A.gx, A.gy, 0.9) + dust(A.gx + 22, 178) + dust(150, 184);
          break;
        case 10:
          props = bag(A.gx, A.gy, 0.9) + T(cloud((A.cloudAt || [A.ax, A.ay + 6])[0], (A.cloudAt || [A.ax, A.ay + 6])[1], 1));
          break;
        case 11:
          props = bag(A.gx, A.gy, 0.9);
          break;
        case 12: {
          var wy = A.wy == null ? 150 : A.wy, t = o.wt || 0, R = A.ring || [100, wy - 6, 48, 14];
          pre = ring(R[0], R[1] + (o.rb || 0), R[2], R[3], 'back');
          after = ring(R[0], R[1] + (o.rb || 0), R[2], R[3], 'front') + (o.noWater ? '' : waves(wy, t)) + bubbles([[A.fx - 30, A.fy - 12, 5], [A.fx - 38, A.fy - 28, 3.4], [A.fx + 40, A.fy - 6, 4], [A.fx + 48, A.fy - 20, 2.8]]);
          break;
        }
      }
      return { dy: dy, T: T, props: props, after: after, pre: pre, shadow: shadow };
    }
    function pack(A, parts) {
      return function (st, o) {
        o = o || {};
        var X = fx(st, A, o);
        var p = parts(o, X, st);
        return X.shadow + X.pre + (p.pre || '') + X.T((p.behind || '') + p.body + face(st, A, o)) + X.props + X.after;
      };
    }
    var stub = function (x, y, w, h, c) { return rect(x - w / 2, y, w, h, w / 2, "fill=\"".concat(c || INK, "\"")); };
    var arms = function (xl, xr, y, a) { return rot(ell(xl, y, 9, 15, "fill=\"".concat(INK, "\"")), a, xl, y) + rot(ell(xr, y, 9, 15, "fill=\"".concat(INK, "\"")), -a, xr, y); };
    /* ---------- camel ---------- */
    var CA = { fx: 55, fy: 67, fk: 0.84, bl: 21, tx: 57, ty: 40, sx: 90, sy: 56, ax: 56, ay: 12, bx: 128, by: 86, gx: 30, gy: 170, sink: 22, wy: 150, ring: [116, 142, 48, 14], sh: [122, 188, 62] };
    function camel(st, o) {
      o = o || {};
      var W = 6.5, fill = o.fill || P.cream;
      var X = fx(st, CA, o);
      var walk = !!o.walk, s1 = walk ? Math.sin((o.ph || 0) * 6.2832) : 0;
      var dy = X.dy + (walk ? -Math.abs(s1) * 2.4 : 0);
      var legs = [[94, true, 1], [146, true, -1], [116, false, -1], [168, false, 1]];
      var leg = function (_a) {
        var x = _a[0], far = _a[1], sg = _a[2];
        var ang = walk ? 19 * s1 * sg : 0, up = walk ? -6 * Math.max(0, s1 * sg) : 0;
        if (st === 2)
          ang = x < 130 ? 28 : -28;
        return "<g transform=\"translate(0 ".concat(f(dy + up), ") rotate(").concat(f(ang), " ").concat(x, " 142)\">").concat(rect(x - 11, 132, 22, 52, 11, "fill=\"".concat(far ? P.ink2 : INK, "\"")), "</g>");
      };
      var items = [
        ell(122, 124, 56, 33), ell(130, 90, 20, 27), ell(129, 105, 31, 17),
        { tube: 'M92,126 Q88,102 68,88', w: 34 },
        ell(57, 63, 27, 24), ell(50, 81, 19, 12),
        "<ellipse cx=\"31\" cy=\"47\" rx=\"7.2\" ry=\"10\" transform=\"rotate(-38 31 47)\"/>",
        "<ellipse cx=\"84\" cy=\"46\" rx=\"7.2\" ry=\"10\" transform=\"rotate(38 84 46)\"/>",
        "<ellipse cx=\"52\" cy=\"37\" rx=\"3.6\" ry=\"7\" transform=\"rotate(-18 52 37)\"/>",
        "<ellipse cx=\"60\" cy=\"36\" rx=\"3.6\" ry=\"7\" transform=\"rotate(14 60 36)\"/>",
        { tube: 'M174,118 Q190,122 192,138', w: 9 }
      ];
      var cid = uid('cl');
      var blanket = "<clipPath id=\"".concat(cid, "\">").concat(rect(101, 103, 58, 37, 9), "</clipPath><g clip-path=\"url(#").concat(cid, ")\">") +
        rect(101, 103, 58, 13, 0, "fill=\"".concat(P.coral, "\"")) + rect(101, 116, 58, 12, 0, "fill=\"".concat(P.gold, "\"")) + rect(101, 128, 58, 12, 0, "fill=\"".concat(P.turq, "\"")) +
        path('M101,122 l7,-6 l7,6 l7,-6 l7,6 l7,-6 l7,6 l7,-6 l7,6', S(2.4, INK)) + "</g>" +
        rect(101, 103, 58, 37, 9, "fill=\"none\" stroke=\"".concat(INK, "\" stroke-width=\"3.2\"")) +
        [0, 1, 2, 3, 4, 5].map(function (i) { return ell(108 + i * 8.8, 143, 2.6, 3.8, "fill=\"".concat(INK, "\"")); }).join('');
      var upper = sil(items, { w: W, fill: fill }) + ell(192, 144, 7, 10, "fill=\"".concat(INK, "\"")) +
        ell(50, 82, 16, 10.5, "fill=\"".concat(P.cream2, "\"")) +
        "<ellipse cx=\"31\" cy=\"48\" rx=\"3.4\" ry=\"5.6\" transform=\"rotate(-38 31 48)\" fill=\"".concat(P.rose, "\"/><ellipse cx=\"84\" cy=\"47\" rx=\"3.4\" ry=\"5.6\" transform=\"rotate(38 84 47)\" fill=\"").concat(P.rose, "\"/>") +
        blanket + face(st, CA, o);
      return X.shadow + X.pre + legs.map(leg).join('') + grp(upper, "translate(0 ".concat(f(dy), ")")) + X.props + X.after;
    }
    /* ---------- cat (بسّة) ---------- */
    var CAT_A = { fx: 100, fy: 113, fk: 0.95, bl: 25, tx: 100, ty: 58, sx: 152, sy: 84, ax: 100, ay: 18, bx: 138, by: 98, gx: 24, gy: 172, sink: 20, wy: 156, ring: [100, 152, 56, 16], sh: [100, 189, 56] };
    var cat = pack(CAT_A, function (o) {
      var fill = o.fill || '#F7B96E', dk = '#D4893F';
      var items = [ell(100, 122, 56, 52),
        path('M54,98 Q48,56 62,46 Q68,43 74,49 L94,72 Z'), path('M146,98 Q152,56 138,46 Q132,43 126,49 L106,72 Z'),
        { tube: 'M150,160 Q190,170 184,130 Q182,112 194,100', w: 13 }];
      return {
        behind: arms(44, 156, 144, 14) + stub(76, 172, 24, 18) + stub(124, 172, 24, 18),
        body: sil(items, { fill: fill }) + circ(194, 100, 7.4, "fill=\"".concat(INK, "\"")) +
          path('M60,88 Q57,60 64,54 L82,72 Z', "fill=\"".concat(P.rose, "\"")) + path('M140,88 Q143,60 136,54 L118,72 Z', "fill=\"".concat(P.rose, "\"")) +
          ell(100, 134, 23, 15, "fill=\"#FFF1D6\"") +
          path('M93,77 V88 M100,75 V90 M107,77 V88', S(5, dk)) + path('M52,120 h12 M50,132 h12 M148,120 h-12 M150,132 h-12', S(4.4, dk)) +
          path('M70,136 L44,129 M70,142 L42,143 M70,148 L46,157 M130,136 L156,129 M130,142 L158,143 M130,148 L154,157', S(2.2, P.inkSoft)) +
          path('M96,119.5 h8 l-4,4.5 Z', "fill=\"".concat(P.rose, "\" stroke=\"").concat(INK, "\" stroke-width=\"1.8\" stroke-linejoin=\"round\""))
      };
    });
    /* ---------- fennec (فنك) ---------- */
    var FEN_A = { fx: 100, fy: 120, fk: 0.95, bl: 25, tx: 100, ty: 66, sx: 152, sy: 96, ax: 100, ay: 18, bx: 140, by: 104, gx: 24, gy: 172, sink: 20, wy: 158, ring: [100, 154, 54, 15], sh: [100, 189, 54] };
    var fennec = pack(FEN_A, function (o) {
      var fill = o.fill || '#F3D3A0';
      var items = [ell(100, 126, 52, 48), path('M48,92 Q34,40 54,6 Q80,38 86,84 Z'), path('M152,92 Q166,40 146,6 Q120,38 114,84 Z'), rot(ell(165, 152, 17, 28), 28, 165, 152)];
      return {
        behind: arms(48, 152, 146, 14) + stub(78, 172, 24, 18) + stub(122, 172, 24, 18),
        body: sil(items, { fill: fill }) + rot(ell(174, 170, 10, 11, "fill=\"".concat(INK, "\"")), 28, 174, 170) +
          path('M54,84 Q46,46 56,22 Q72,44 76,78 Z', "fill=\"".concat(P.rose, "\"")) + path('M146,84 Q154,46 144,22 Q128,44 124,78 Z', "fill=\"".concat(P.rose, "\"")) + path('M86,114 Q83,126 90,134 M114,114 Q117,126 110,134', S(3, '#7A5538')) +
          ell(100, 140, 25, 15, "fill=\"#FFF6DE\"") + ell(100, 122.5, 4.8, 3.2, "fill=\"".concat(P.inkDark, "\""))
      };
    });
    /* ---------- oryx (مها) ---------- */
    var ORY_A = { fx: 100, fy: 112, fk: 0.95, bl: 26, tx: 100, ty: 58, sx: 152, sy: 84, ax: 100, ay: 16, bx: 140, by: 100, gx: 24, gy: 172, sink: 20, wy: 156, ring: [100, 152, 54, 15], sh: [100, 189, 54] };
    var oryx = pack(ORY_A, function (o) {
      var fill = o.fill || '#FFF9EC';
      var horn = "<g>".concat(sil([{ tube: 'M84,78 Q70,40 58,8', w: 9 }, { tube: 'M116,78 Q130,40 142,8', w: 9 }], { w: 5, fill: '#8B5E3C' })) +
        path('M70,52 q6,-3 11,2 M64,34 q6,-3 11,2 M130,52 q-6,-3 -11,2 M136,34 q-6,-3 -11,2', S(2.4, INK)) + "</g>";
      var items = [ell(100, 124, 50, 52), rot(ell(54, 86, 9, 15), -48, 54, 86), rot(ell(146, 86, 9, 15), 48, 146, 86)];
      return {
        pre: horn,
        behind: arms(48, 152, 146, 14) + stub(80, 172, 24, 18) + stub(120, 172, 24, 18),
        body: sil(items, { fill: fill }) +
          rot(ell(54, 88, 4.4, 9, "fill=\"#B9855A\""), -48, 54, 88) + rot(ell(146, 88, 4.4, 9, "fill=\"#B9855A\""), 48, 146, 88) +
          path('M76,86 Q100,70 124,86 Q122,98 100,98 Q78,98 76,86 Z', "fill=\"#C99A6B\"") +
          ell(100, 140, 20, 13, "fill=\"#FFFFFF\"") + ell(100, 148, 8, 5, "fill=\"#6B4B3A\"") +
          path('M100,96 L100,120', S(5, '#C99A6B'))
      };
    });
    /* ---------- leopard (نمر) ---------- */
    var LEO_A = { fx: 100, fy: 115, fk: 0.95, bl: 25, tx: 100, ty: 58, sx: 152, sy: 84, ax: 100, ay: 18, bx: 138, by: 100, gx: 24, gy: 172, sink: 20, wy: 156, ring: [100, 152, 56, 16], sh: [100, 189, 56] };
    var spot = function (x, y, r) { return circ(x, y, r || 6, "fill=\"#E2A64A\" stroke=\"#7A4A2A\" stroke-width=\"3\"") + circ(x, y, (r || 6) * 0.3, "fill=\"#7A4A2A\""); };
    var leopard = pack(LEO_A, function (o) {
      var fill = o.fill || '#F4CB74';
      var items = [ell(100, 124, 56, 52), circ(60, 70, 16), circ(140, 70, 16), { tube: 'M152,160 Q194,170 188,130 Q186,110 198,98', w: 14 }];
      return {
        behind: arms(44, 156, 146, 14) + stub(76, 172, 24, 18) + stub(124, 172, 24, 18),
        body: sil(items, { fill: fill }) + circ(198, 98, 7.8, "fill=\"".concat(INK, "\"")) + circ(60, 71, 8.5, "fill=\"#7A4A2A\"") + circ(140, 71, 8.5, "fill=\"#7A4A2A\"") +
          ell(100, 138, 26, 17, "fill=\"#FFF4D8\"") + ell(100, 121.5, 5, 3.4, "fill=\"".concat(P.inkDark, "\"")) +
          spot(66, 128, 6) + spot(72, 154, 5.5) + spot(134, 128, 6) + spot(128, 154, 5.5) + spot(86, 84, 4.4) + spot(114, 84, 4.4) + spot(100, 76, 4) + spot(182, 156, 4.4) + spot(189, 113, 3.8)
      };
    });
    /* ---------- Farasan gazelle (ظبي فرسان) ---------- */
    var GAZ_A = { fx: 100, fy: 108, fk: 0.93, bl: 25, tx: 100, ty: 62, sx: 150, sy: 80, ax: 100, ay: 16, bx: 138, by: 100, gx: 24, gy: 172, sink: 20, wy: 156, ring: [100, 150, 52, 15], sh: [100, 189, 52] };
    var gazelle = pack(GAZ_A, function (o) {
      var fill = o.fill || '#E0AE72';
      var horns = sil([{ tube: 'M86,76 Q78,58 86,40', w: 6 }, { tube: 'M114,76 Q122,58 114,40', w: 6 }], { w: 4.5, fill: '#6A5038' });
      var items = [ell(100, 126, 46, 50), ell(100, 100, 32, 30), rot(ell(56, 88, 8.5, 20), -62, 56, 88), rot(ell(144, 88, 8.5, 20), 62, 144, 88)];
      return {
        pre: horns,
        behind: arms(50, 150, 148, 14) + stub(82, 172, 22, 18) + stub(118, 172, 22, 18),
        body: sil(items, { fill: fill }) +
          rot(ell(56, 89, 4, 13, "fill=\"#F6D6C4\""), -62, 56, 89) + rot(ell(144, 89, 4, 13, "fill=\"#F6D6C4\""), 62, 144, 89) +
          ell(100, 152, 28, 25, "fill=\"#FFF4DE\"") + ell(100, 104, 24, 24, "fill=\"#F0CD9A\"") +
          path('M82,80 Q80,98 88,116 M118,80 Q120,98 112,116', S(4.8, '#fff')) + ell(100, 126, 9, 6, "fill=\"".concat(P.inkDark, "\""))
      };
    });
    /* ---------- plants in pots: the pot is the body, the face sits on it ---------- */
    var PA = function (top, extra) { return Object.assign({ fx: 100, fy: 148, fk: 0.78, bl: 21, tx: 100, ty: top, sx: 146, sy: top + 16, ax: 100, ay: Math.max(14, top - 30), bx: 134, by: 128, gx: 24, gy: 172, sink: 4, wy: 170, ring: [100, 168, 52, 9], sh: [100, 189, 54], hearts: [[34, 44, 9, P.coral], [168, 56, 7, P.rose], [160, 26, 6, P.coral]], cloudAt: [160, 30] }, extra || {}); };
    function potSvg(fillPot, pat) {
      var items = [path('M64,126 H136 L127,177 Q126,182 120,182 H80 Q74,182 73,177 Z'), rect(56, 114, 88, 18, 7)];
      var s = sil(items, { w: 6, fill: fillPot });
      if (pat === 'najdi')
        s += [0, 1, 2, 3, 4, 5, 6].map(function (i) { return path("M".concat(64 + i * 12, ",132 l5.5,-12 l5.5,12 Z"), "fill=\"".concat(P.paper, "\" stroke=\"").concat(INK, "\" stroke-width=\"1.8\" stroke-linejoin=\"round\"")); }).join('');
      if (pat === 'asiri')
        s += [0, 1, 2, 3, 4, 5, 6].map(function (i) { return path("M".concat(63 + i * 12, ",131 l6,-12 l6,12 Z"), "fill=\"".concat([P.coral, P.gold, P.leaf, P.sky2][i % 4], "\" stroke=\"").concat(INK, "\" stroke-width=\"1.8\" stroke-linejoin=\"round\"")); }).join('');
      if (pat === 'dots')
        s += [0, 1, 2, 3, 4, 5, 6].map(function (i) { return circ(66 + i * 11.3, 123, 2.8, "fill=\"".concat(P.ink2, "\"")); }).join('');
      if (pat === 'wave')
        s += path('M62,123 q6,-7 12,0 t12,0 t12,0 t12,0 t12,0 t12,0 t12,0', S(2.8, P.ink2));
      if (pat === 'scallop')
        s += [0, 1, 2, 3, 4, 5, 6].map(function (i) { return path("M".concat(62 + i * 12, ",118 q6,12 12,0"), S(2.6, P.paper2)); }).join('');
      if (pat === 'sadu')
        s += rect(59, 117.5, 82, 5, 0, "fill=\"".concat(P.coral, "\"")) + rect(59, 122.5, 82, 4.5, 0, "fill=\"".concat(P.gold, "\"")) + rect(59, 127, 82, 4, 0, "fill=\"".concat(P.turq, "\"")) + rect(56, 114, 88, 18, 7, "fill=\"none\" stroke=\"".concat(INK, "\" stroke-width=\"2.6\""));
      return s;
    }
    var plantFeet = stub(80, 170, 24, 20) + stub(120, 170, 24, 20);
    var plantArms = arms(50, 150, 150, 16);
    var leafP = function (x, y, a, L, wd, c) { return "<path transform=\"translate(".concat(x, " ").concat(y, ") rotate(").concat(a, ")\" d=\"M0,0 Q").concat(wd, ",").concat(-L * 0.5, " 0,").concat(-L, " Q").concat(-wd, ",").concat(-L * 0.5, " 0,0 Z\" fill=\"").concat(c, "\"/>"); };
    var LAV_A = PA(48);
    var lavender = pack(LAV_A, function (o) {
      var stems = ['M100,116 Q90,82 74,56', 'M100,116 Q96,78 90,44', 'M100,116 Q104,72 110,40', 'M100,116 Q112,82 126,54', 'M100,116 Q122,98 142,78', 'M100,116 Q80,98 60,80'];
      var ends = [[74, 56, -38], [90, 44, -10], [110, 40, 8], [126, 54, 36], [142, 78, 52], [60, 80, -50]];
      var spikes = ends.map(function (_a) {
        var x = _a[0], y = _a[1], a = _a[2];
        return sil([rot(ell(x, y + 7, 6.4, 9), a, x, y), rot(ell(x, y - 6, 6.2, 8.6), a, x, y), rot(ell(x, y - 18, 5.6, 8), a, x, y)], { w: 3.2, fill: '#A78BE0' });
      }).join('');
      return { behind: plantFeet + plantArms, body: sil(stems.map(function (d) { return ({ tube: d, w: 4.4 }); }), { w: 3.2, fill: P.leaf }) + spikes + potSvg('#EADFF8', 'dots') };
    });
    var PAL_A = PA(46, { ty: 52 });
    var palm = pack(PAL_A, function (o) {
      var trunk = sil([{ tube: 'M100,118 Q93,92 100,66', w: 15 }], { w: 4.2, fill: '#B88150' }) + [0, 1, 2, 3].map(function (i) { return path("M".concat(93 - i * 0.4, ",").concat(108 - i * 11, " q7,3 14,0"), S(2.2, INK)); }).join('');
      var fronds = sil(['M100,62 Q78,26 44,38', 'M100,62 Q90,22 72,12', 'M100,62 Q100,16 100,8', 'M100,62 Q110,22 128,12', 'M100,62 Q122,26 156,38', 'M100,64 Q70,50 46,76', 'M100,64 Q130,50 154,76'].map(function (d) { return ({ tube: d, w: 10 }); }), { w: 3.6, fill: P.leaf });
      var dates = [[94, 78], [103, 80], [99, 88]].map(function (_a) {
        var x = _a[0], y = _a[1];
        return ell(x, y, 5, 7, "fill=\"#C8452F\" stroke=\"".concat(INK, "\" stroke-width=\"2.2\""));
      }).join('');
      return { behind: plantFeet + plantArms, body: trunk + fronds + dates + potSvg('#DB9460', 'najdi') };
    });
    var CAC_A = PA(44);
    var cactus = pack(CAC_A, function (o) {
      var body = sil([{ tube: 'M100,122 L100,64', w: 34 }, { tube: 'M92,106 Q68,106 68,82', w: 15 }, { tube: 'M108,94 Q132,94 132,68', w: 15 }], { w: 4.6, fill: '#62B67E' });
      var ribs = path('M92,70 V112 M108,70 V112', S(2.2, '#3E8A5B')) + [[88, 80], [112, 90], [92, 100], [108, 74], [68, 80], [132, 66]].map(function (_a) {
        var x = _a[0], y = _a[1];
        return path("M".concat(x - 3, ",").concat(y, " h6 M").concat(x, ",").concat(y - 3, " v6"), S(1.8, INK));
      }).join('');
      var flower = [0, 72, 144, 216, 288].map(function (a) { return rot(ell(100, 38, 5.4, 8, "fill=\"".concat(P.rose, "\" stroke=\"").concat(INK, "\" stroke-width=\"2\"")), a, 100, 46); }).join('') + circ(100, 46, 4, "fill=\"".concat(P.gold, "\" stroke=\"").concat(INK, "\" stroke-width=\"2\""));
      return { behind: plantFeet + plantArms, body: body + ribs + flower + potSvg('#F1D9A1', 'asiri') };
    });
    var KAD_A = PA(38, { ty: 44 });
    var kadi = pack(KAD_A, function (o) {
      var L = [[-74, 70], [-50, 82], [-26, 90], [0, 84], [26, 90], [50, 82], [74, 70]].map(function (_a) {
        var a = _a[0], l = _a[1];
        return "<path transform=\"translate(100 118) rotate(".concat(a, ")\" d=\"M0,0 Q13,").concat(-l * 0.5, " 2,").concat(-l, " Q-9,").concat(-l * 0.5, " 0,0 Z\"/>");
      });
      var leaves = sil(L, { w: 3.6, fill: '#4DAA6B' });
      var veins = [[-74, 70], [-50, 82], [-26, 90], [0, 84], [26, 90], [50, 82], [74, 70]].map(function (_a) {
        var a = _a[0], l = _a[1];
        return "<path transform=\"translate(100 118) rotate(".concat(a, ")\" d=\"M1,-6 Q5,").concat(-l * 0.5, " 1,").concat(-l + 8, "\" ").concat(S(1.8, '#2E7D4F'), "/>");
      }).join('');
      var bloom = sil([path('M100,108 Q76,70 100,34 Q124,70 100,108 Z')], { w: 3.6, fill: '#FFF6DC' }) + path('M100,100 Q90,70 100,48 Q110,70 100,100', S(2.2, '#E0C070')) + ell(100, 78, 4.4, 22, "fill=\"#E8C860\" stroke=\"".concat(INK, "\" stroke-width=\"2.2\""));
      return { behind: plantFeet + plantArms, body: leaves + veins + bloom + potSvg('#DCEBFA', 'wave') };
    });
    var BAS_A = PA(52);
    var basil = pack(BAS_A, function (o) {
      var cs = [[78, 98, 16], [122, 98, 16], [100, 90, 19], [86, 70, 15], [114, 72, 15], [100, 56, 13], [66, 112, 12], [134, 112, 12]];
      var mound = sil(cs.map(function (_a) {
        var x = _a[0], y = _a[1], r = _a[2];
        return circ(x, y, r);
      }), { w: 4.4, fill: '#5DB36F' });
      var veins = cs.map(function (_a) {
        var x = _a[0], y = _a[1], r = _a[2];
        return path("M".concat(x - r * 0.45, ",").concat(y + r * 0.35, " Q").concat(x, ",").concat(y - r * 0.1, " ").concat(x + r * 0.45, ",").concat(y - r * 0.4), S(2, '#2E7D4F'));
      }).join('');
      var fl = [[100, 48], [88, 60], [114, 62]].map(function (_a) {
        var x = _a[0], y = _a[1];
        return circ(x, y, 3.6, "fill=\"#fff\" stroke=\"".concat(INK, "\" stroke-width=\"2\""));
      }).join('');
      return { behind: plantFeet + plantArms, body: mound + veins + fl + potSvg('#DA8A5C', 'dots') };
    });
    var ROS_A = PA(40, { ty: 46 });
    var rose = pack(ROS_A, function (o) {
      var stem = sil([{ tube: 'M100,118 Q106,90 100,66', w: 7 }], { w: 3.2, fill: P.leaf }) +
        sil([rot(ell(80, 96, 16, 7.5), -24, 80, 96), rot(ell(120, 88, 16, 7.5), 24, 120, 88)], { w: 3.2, fill: '#4DAA6B' });
      var petals = [0, 60, 120, 180, 240, 300].map(function (a) { return circ(100 + 20 * Math.cos(a * Math.PI / 180), 52 + 20 * Math.sin(a * Math.PI / 180), 12); });
      var bloom = sil([circ(100, 52, 22)].concat(petals), { w: 3.6, fill: '#F27A9B' }) +
        path('M82,50 Q100,34 118,50 M86,62 Q100,72 114,62', S(2.8, INK)) + path('M95,50 Q100,43 106,50 Q104,58 96,57', S(2.8, INK)) +
        sil([circ(131, 76, 10)], { w: 3.2, fill: '#F7A0B8' }) + path('M124,76 Q131,70 138,76', S(2.2, INK));
      return { behind: plantFeet + plantArms, body: stem + bloom + potSvg('#FBDDE0', 'scallop') };
    });
    var COF_A = PA(48);
    var coffee = pack(COF_A, function (o) {
      var stem = sil([{ tube: 'M100,118 L100,62', w: 7 }], { w: 3.2, fill: '#8A6A44' });
      var lv = [[100, 98, -40], [100, 98, 40], [100, 82, -48], [100, 82, 48], [100, 66, -56], [100, 66, 56]].map(function (_a) {
        var x = _a[0], y = _a[1], a = _a[2];
        return rot(ell(x + (a < 0 ? -18 : 18), y - 6, 18, 8.5), a < 0 ? a + 90 - 90 : a, x, y);
      });
      var leaves = sil(lv, { w: 3.4, fill: '#2F8A5B' }) + [[-18, 92], [18, 92], [-18, 76], [18, 76], [-17, 60], [17, 60]].map(function (_a) {
        var dx = _a[0], y = _a[1];
        return path("M".concat(100 + dx * 0.4, ",").concat(y + 4, " L").concat(100 + dx * 1.6, ",").concat(y - 4), S(1.8, '#8FD1A8'));
      }).join('');
      var cher = [[82, 96], [118, 82], [84, 70], [116, 62], [90, 104]].map(function (_a) {
        var x = _a[0], y = _a[1];
        return circ(x, y, 5.6, "fill=\"".concat(P.coral, "\" stroke=\"").concat(INK, "\" stroke-width=\"2.2\"")) + circ(x - 1.8, y - 1.8, 1.4, 'fill="#fff" opacity=".8"');
      }).join('');
      return { behind: plantFeet + plantArms, body: stem + leaves + cher + potSvg('#B98258', 'sadu') };
    });
    K.CHARS = {
      camel: { draw: camel, anchors: CA, ar: 'جمل', def: 'فيّاضة' },
      oryx: { draw: oryx, anchors: ORY_A, ar: 'مها' },
      cat: { draw: cat, anchors: CAT_A, ar: 'بسّة' },
      fennec: { draw: fennec, anchors: FEN_A, ar: 'فنك' },
      lavender: { draw: lavender, anchors: LAV_A, ar: 'خزامى' },
      palm: { draw: palm, anchors: PAL_A, ar: 'نخلة' },
      cactus: { draw: cactus, anchors: CAC_A, ar: 'صبّار' },
      kadi: { draw: kadi, anchors: KAD_A, ar: 'كاذي' },
      basil: { draw: basil, anchors: BAS_A, ar: 'ريحان' },
      rose: { draw: rose, anchors: ROS_A, ar: 'وردة طائفية' },
      coffee: { draw: coffee, anchors: COF_A, ar: 'بن خولاني' },
      leopard: { draw: leopard, anchors: LEO_A, ar: 'نمر' },
      gazelle: { draw: gazelle, anchors: GAZ_A, ar: 'ظبي فرسان' }
    };
    K.ORDER = ['camel', 'oryx', 'cat', 'fennec', 'leopard', 'gazelle', 'lavender', 'palm', 'cactus', 'kadi', 'basil', 'rose', 'coffee'];
    K.fx = fx;
    K.sinkOf = function (st, A) { return st === 12 ? (A.sink == null ? 22 : A.sink) : st === 9 ? 4 : (st === 10 || st === 11) ? 2 : 0; };
    K.pet = function (id, st, o) { return (K.CHARS[id] || K.CHARS.camel).draw(st, o); };
    K.svg = function (id, st, o, size) { return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"6 -16 206 208\" width=\"".concat(size || 200, "\" height=\"").concat(size ? size * 208 / 206 : 202, "\" style=\"overflow:visible\" role=\"img\">").concat(K.pet(id, st, o), "</svg>"); };
  })(G);

  /* ---------- 3. the look ---------- */
  var FK = G.FK, CH = FK.CHARS;
  /* the panel of every mood: the tints of the design boards, light and calm for the good moods, cooler and deeper as the money runs out */
  var TINT = ['#FFE7A0', '#FFE3B4', '#FFE6D2', '#EAF2C9', '#E7EFF9', '#E1EBF7', '#DAE5F4', '#D4DFF0', '#CED9EA', '#C9D4E6', '#C0CFE4', '#B2CFEE'];
  function clampN(n) { return Math.max(1, Math.min(12, n | 0)); }
  function has(ch) { return Object.prototype.hasOwnProperty.call(CH, ch); }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }

  /* the whole drawing on its panel; the panel is 226 units wide around the 200 by 200 box of the drawing, and clips what sticks out (the water of the last mood, the
     sparkle of the first). The icon (stage:false) is a 96 unit window on the face of the character, on the same kind of panel. */
  function loop(n, opt) {
    opt = opt || {}; n = clampN(n);
    var ch = has(opt.ch) ? opt.ch : 'camel', A = CH[ch].anchors || {}, icon = opt.stage === false;
    var x = icon ? num(A.fx, 100) - 48 : -4, y = icon ? num(A.fy, 100) - 52 : -25, w = icon ? 96 : 226, r = icon ? 24 : 24;
    var cid = FK.uid('c'), box = 'x="' + x + '" y="' + y + '" width="' + w + '" height="' + w + '" rx="' + r + '"';
    return '<svg class="pt lp pt-s' + n + ' pt-c-' + ch + '" viewBox="' + x + ' ' + y + ' ' + w + ' ' + w + '" xmlns="http://www.w3.org/2000/svg"' +
      (opt.label ? ' role="img" aria-label="' + opt.label + '"' : ' aria-hidden="true"') + (opt.attrs || '') + '>' +
      '<defs><clipPath id="' + cid + '"><rect ' + box + '/></clipPath></defs>' +
      '<rect ' + box + ' fill="' + TINT[n - 1] + '"/>' +
      '<g clip-path="url(#' + cid + ')"><g class="' + (n === 12 ? 'lp-w' : 'pt-breathe') + '">' + FK.pet(ch, n) + '</g></g></svg>';
  }

  /* ---------- registering ---------- */
  var basePaint = PET.paint, baseCan = PET.canLook;
  function can(st, ch) { return st === 'l' ? has(ch) : baseCan(st, ch); }
  function paint(st, n, opt) { return st === 'l' && has((opt || {}).ch || 'camel') ? loop(n, opt) : basePaint(st, n, opt); }
  PET.LOOKS.unshift(['l', 'كرتون']);
  PET.LOOKD = PET.LOOKD || {};
  PET.LOOKD.l = 'رسم كرتوني بحدّ سميك وألوان مسطّحة وأطراف زرقاء';
  /* the last mood floats on a slow swell. Its water reaches far below the panel, so a small lift never shows an edge; reduced motion and the "no motion" setting
     switch it off with the shared rule of the pets (the root carries the class pt) */
  PET.lkcss = (PET.lkcss || '') + '.lp .lp-w{animation:pt-bob 3.6s ease-in-out infinite}';
  PET.loop = loop; PET.loopHas = has; PET.loopKit = FK; PET.loopTint = TINT;
  PET.paint = paint; PET.canLook = can;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
