/* splash.js (1.19.0): the opening film.
   A camel walks from the Jizan coast through the Asir mountains and the Najd to a palm farm and passes all twelve moods on the way (drowning
   at the start, queen of savings at the end). The scenery is drawn once into a few wide strips that slide at different speeds (parallax);
   only the camel, the water and the falling dates are drawn again every frame. The film is a pure function of time, so the tests can step it.
   Plain ES5, no eval, no network. The only thing it stores is the choice of "every time / once a day / never" (two small keys). */
(function (WIN) {
    'use strict';
    var D0 = WIN.document, PET = WIN.PET || {}, K = PET.loopKit, host = D0.getElementById('spl');
    var KEY = 'sp26spl', KEYD = 'sp26spl.d', ATTR = 'data-spl';
    /* the same rule as the page's own storage (native.js): inside the phone app the WebView has no browser storage, so the two small keys live in the app's database through the bridge;
       in a browser (the iPhone site, a computer) they live in localStorage */
    function lsGet(k) { try { var N = WIN.SPNative; if (N) { var v = N.dbGet(k); return v == null ? null : String(v); } return WIN.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { var N = WIN.SPNative; if (N) { N.dbSet(k, String(v)); return; } WIN.localStorage.setItem(k, v); } catch (e) { } }
    function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
    /* 'a' every time (the default), 'd' once a day, 'o' never */
    function getMode() { var m = lsGet(KEY); return m === 'o' || m === 'd' ? m : 'a'; }
    function setMode(m) { m = m === 'o' || m === 'd' ? m : 'a'; lsSet(KEY, m); return m; }
    function reduced() { try { return !!(WIN.matchMedia && WIN.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
    function drop() { if (host && host.parentNode) host.parentNode.removeChild(host); host = null; D0.documentElement.removeAttribute(ATTR); }
    var SPL = WIN.SPL = { mode: getMode, setMode: setMode };
    /* ---- the control in Settings, «شاشة الافتتاح»: three rows (every time / once a day / never) and a button that plays the film once.
       It is defined before anything can fail, so Settings shows it even on a page where the film itself cannot run. ---- */
    var ROWS = [['a', 'كل مرة', 'يشتغل كل ما انفتح التطبيق.'], ['d', 'مرة باليوم', 'يشتغل أول مرة ينفتح فيها التطبيق كل يوم.'], ['o', 'بدون', 'التطبيق ينفتح مباشرة.']];
    var CKM = '<span class="ck" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
    function settingsHtml() {
        var c = getMode(), i, h = '';
        for (i = 0; i < ROWS.length; i++)
            h += '<button type="button" data-spl-m="' + ROWS[i][0] + '" aria-pressed="' + (c === ROWS[i][0]) + '"><b>' + ROWS[i][1] + CKM + '</b><small>' + ROWS[i][2] + '</small></button>';
        return '<h3 style="margin-top:14px">' + (typeof ic === 'function' ? ic('mountain') : '') + ' شاشة الافتتاح</h3>' +
            '<p class="mut" style="margin:0 0 4px">فيلم قصير يمشي فيه الجمل من ساحل جيزان لين مزرعة النخل. لمسة على الشاشة تتخطّاه.</p>' +
            '<div class="idn" id="spln" role="group" aria-label="شاشة الافتتاح">' + h + '</div>' +
            '<div class="rw"><button class="bt g" id="splt" type="button">تجربته</button></div>' +
            '<p class="mut" style="margin:6px 0 0">الفيلم ما يشتغل لما تكون «الحركات» مطفية أو الجوال على تقليل الحركة.</p>';
    }
    function wire() {
        var g = D0.getElementById('spln'), t = D0.getElementById('splt');
        if (g) g.addEventListener('click', function (e) {
            var b = e.target && e.target.closest ? e.target.closest('button[data-spl-m]') : null, all, i;
            if (!b) return;
            setMode(b.getAttribute('data-spl-m'));
            all = g.querySelectorAll('button');
            for (i = 0; i < all.length; i++) all[i].setAttribute('aria-pressed', all[i] === b ? 'true' : 'false');
            try { WIN.NAT.haptic(0); } catch (x) { }
        });
        if (t) t.addEventListener('click', function () { try { SPL.play(); } catch (x) { } });
    }
    SPL.settingsHtml = function () { try { return settingsHtml(); } catch (e) { return ''; } };
    SPL.wire = function () { try { wire(); } catch (e) { } };
    if (!K) { drop(); SPL.play = function () { return false; }; return; }
    var P = K.P, f = K.f, circ = K.circ;
    var INK = P.ink, TAU = Math.PI * 2;
    /* the look of the film: 1 = anime (painted sky and clouds, soft light, thin coloured lines on the scenery), 0 = the flat cartoon look of the app's characters */
    var ANIME = 1;
    var SK = ANIME ? '#2E3B7C' : INK, LW = ANIME ? 0.5 : 1;
    var W = 390, H = 844, X0 = 223, GY = 668, CS = 1.28, CTX = 78.3, CTY = GY - 186 * CS, GTOP = 598;
    var lerp = function (a, b, t) { return a + (b - a) * t; }, clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    var sm = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    var rnd = function (i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    var hex = function (c) { return [1, 3, 5].map(function (i) { return parseInt(c.slice(i, i + 2), 16); }); };
    var mix = function (a, b, t) { var A = hex(a), B = hex(b); return '#' + A.map(function (v, i) { return ('0' + Math.round(lerp(v, B[i], t)).toString(16)).slice(-2); }).join(''); };
    var C = {
        skyJ: '#BDE6EA', skyA: '#DAD4F1', skyN: '#FBDFAE', skyF: '#E0F4DF',
        sunJ: '#F8D26B', sunN: '#F4A64C', sunF: '#F7C94F',
        sandJ: '#F3DFAE', sandJ2: '#E5CB8E', stoneG: '#D3C3A8', stoneG2: '#BDAA88',
        sandN: '#EFC98C', sandN2: '#DFAF64', grass: '#A1D69C', grass2: '#82C186', soil: '#E0BA85', soil2: '#CCA06A',
        adobe: '#DCA96E', adobe2: '#C48A52', lime: '#FFF1D6', stone: '#CFA880', stone2: '#B58B64',
        thatch: '#E3B14E', thatch2: '#B8821F', trunk: '#BE8654', trunk2: '#8F6036',
        frond: '#3F9B69', frond2: '#2B7A51', frond3: '#74C08A', d1: '#C9402B', d2: '#E5762F', d3: '#EDB23D',
        mtn1: '#C3CDEE', mtn2: '#A3B1E0', mtn3: '#8A9BD2', juniper: '#4E9A6B', acacia: '#86AB62', acacia2: '#648B49',
        water: '#8CCBF4', water2: '#5FA9E0', sea: '#74BAE8', sea2: '#58A3DB'
    };
    var B = [560, 1180, 1800], UEND = 2300;
    var STARTS = [0, 175, 350, 560, 715, 870, 1025, 1180, 1335, 1490, 1645, 1800];
    var stateAt = function (u) { var i = 0; for (var j = 0; j < STARTS.length; j++)
        if (u >= STARTS[j])
            i = j; return 12 - i; };
    var region = function (u) { return u < B[0] ? 0 : u < B[1] ? 1 : u < B[2] ? 2 : 3; };
    var lineOf = function (c) { return ANIME && /^#[0-9a-fA-F]{6}$/.test(c) ? mix(c, '#1E2B6B', 0.58) : SK; };
    var lw = function (w) { return ANIME ? Math.max(0.7, w * LW) : w; };
    var skOf = function (stroke, fill) { return !stroke || stroke === INK ? lineOf(fill) : stroke; };
    /* ---------- tiny drawing helpers ---------- */
    var sh = function (d, fill, w, stroke) { return "<path d=\"".concat(d, "\" fill=\"").concat(fill, "\" stroke=\"").concat(skOf(stroke, fill), "\" stroke-width=\"").concat(f(lw(w == null ? 3 : w)), "\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/>"); };
    var ln = function (d, c, w) { var ink = !c || c === INK; return "<path d=\"".concat(d, "\" fill=\"none\" stroke=\"").concat(ink ? SK : c, "\" stroke-width=\"").concat(f(ANIME ? (w || 2.4) * (ink ? LW : 0.8) : (w || 2.4)), "\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"); };
    var eo = function (cx, cy, rx, ry, fill, w, rot) { return "<ellipse cx=\"".concat(f(cx), "\" cy=\"").concat(f(cy), "\" rx=\"").concat(f(rx), "\" ry=\"").concat(f(ry), "\" fill=\"").concat(fill, "\" stroke=\"").concat(lineOf(fill), "\" stroke-width=\"").concat(f(lw(w == null ? 2.6 : w)), "\"").concat(rot ? " transform=\"rotate(".concat(rot, " ").concat(f(cx), " ").concat(f(cy), ")\"") : '', "/>"); };
    var rc = function (x, y, w, h, r, fill, sw, stroke) { return "<rect x=\"".concat(f(x), "\" y=\"").concat(f(y), "\" width=\"").concat(f(w), "\" height=\"").concat(f(h), "\" rx=\"").concat(f(r || 0), "\" fill=\"").concat(fill, "\" stroke=\"").concat(skOf(stroke, fill), "\" stroke-width=\"").concat(f(lw(sw == null ? 2.6 : sw)), "\" stroke-linejoin=\"round\"/>"); };
    var G = function (x, y, s, inner, rot) { return "<g transform=\"translate(".concat(f(x), " ").concat(f(y), ") scale(").concat(f(s), ")").concat(rot ? " rotate(".concat(rot, ")") : '', "\">").concat(inner, "</g>"); };
    var poly = function (pts) { return 'M' + pts.map(function (p) { return f(p[0]) + ',' + f(p[1]); }).join(' L'); };
    /* ---------- palms and dates ---------- */
    function frond(cx, cy, ang, len, droop, wd, fill, vein) {
        var a = ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        var x1 = cx + c * len * 0.55, y1 = cy + s * len * 0.55 - droop * 0.5, x2 = cx + c * len, y2 = cy + s * len + droop;
        var N = 8, Lp = [], Rp = [], md = [];
        for (var i = 0; i <= N; i++) {
            var t = i / N, u = 1 - t;
            var px = u * u * cx + 2 * u * t * x1 + t * t * x2, py = u * u * cy + 2 * u * t * y1 + t * t * y2;
            var tx = 2 * u * (x1 - cx) + 2 * t * (x2 - x1), ty = 2 * u * (y1 - cy) + 2 * t * (y2 - y1), n = Math.sqrt(tx * tx + ty * ty) || 1;
            var w = wd * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.035)), 0.75) * (1 - 0.12 * t) + 0.7;
            Lp.push([px - ty / n * w, py + tx / n * w]);
            Rp.push([px + ty / n * w, py - tx / n * w]);
            md.push([px, py]);
        }
        return sh(poly(Lp.concat(Rp.reverse())) + ' Z', fill, 2.4) + ln(poly(md), vein, 1.7);
    }
    function dateCluster(cx, cy, s, seed) {
        var o = ln("M".concat(f(cx), ",").concat(f(cy), " q").concat(f(3 * s), ",").concat(f(9 * s), " 0,").concat(f(17 * s)), C.trunk2, 3.6 * s);
        [3, 4, 5, 4, 3, 2].forEach(function (m, r) {
            for (var j = 0; j < m; j++) {
                var x = cx + (j - (m - 1) / 2) * 7 * s + (rnd(seed + r * 9 + j) - 0.5) * 2.2, y = cy + 13 * s + r * 7.6 * s + (rnd(seed + r * 5 + j * 3) - 0.5) * 2;
                var c = [C.d1, C.d2, C.d3][Math.floor(rnd(seed + r * 13 + j * 7) * 3)];
                o += "<ellipse cx=\"".concat(f(x), "\" cy=\"").concat(f(y), "\" rx=\"").concat(f(3.7 * s), "\" ry=\"").concat(f(5.1 * s), "\" fill=\"").concat(c, "\" stroke=\"").concat(lineOf(c), "\" stroke-width=\"").concat(f(lw(1.5)), "\"/><circle cx=\"").concat(f(x - 1.2 * s), "\" cy=\"").concat(f(y - 1.8 * s), "\" r=\"").concat(f(0.9 * s), "\" fill=\"#fff\" opacity=\".75\"/>");
            }
        });
        return o;
    }
    function palm(x, y, s, o) {
        o = o || {};
        var Hh = o.h || 150, lean = o.lean || 0, tx = lean + (o.sway || 0), ty = -Hh, seed = o.seed || 1, ph = o.ph || 0, fs = o.fs || 1;
        var cx1 = lean * 0.1, cy1 = -Hh * 0.55, td = "M0,0 Q".concat(f(cx1), ",").concat(f(cy1), " ").concat(f(tx), ",").concat(f(ty));
        var tw = o.tw || 15;
        var out = "<path d=\"".concat(td, "\" fill=\"none\" stroke=\"").concat(lineOf(C.trunk2), "\" stroke-width=\"").concat(f(tw + (ANIME ? 2.6 : 6)), "\" stroke-linecap=\"round\"/><path d=\"").concat(td, "\" fill=\"none\" stroke=\"").concat(C.trunk, "\" stroke-width=\"").concat(tw, "\" stroke-linecap=\"round\"/>");
        var rings = Math.max(4, Math.floor(Hh / 16));
        for (var i = 1; i <= rings; i++) {
            var t = i / (rings + 1), u = 1 - t, px = 2 * u * t * cx1 + t * t * tx, py = 2 * u * t * cy1 + t * t * ty;
            out += ln("M".concat(f(px - tw * 0.4), ",").concat(f(py + 1), " q").concat(f(tw * 0.4), ",4.5 ").concat(f(tw * 0.8), ",0"), C.trunk2, 1.8);
        }
        var fr = [[-190, 46, 32], [-168, 58, 24], [-142, 68, 14], [-116, 72, 6], [-90, 70, 2], [-64, 72, 6], [-38, 68, 14], [-12, 58, 24], [10, 46, 32]];
        fr.forEach(function (q, i) { out += frond(tx, ty, q[0] + Math.sin(ph * 1.7 + i * 1.3) * 2.6, q[1] * fs, q[2], 11.5 * fs, i % 2 ? C.frond : C.frond2, i % 2 ? C.frond3 : C.frond); });
        out += "<circle cx=\"".concat(f(tx), "\" cy=\"").concat(f(ty + 2), "\" r=\"").concat(f(tw * 0.55), "\" fill=\"").concat(C.trunk2, "\" stroke=\"").concat(lineOf(C.trunk2), "\" stroke-width=\"").concat(f(lw(2.4)), "\"/>");
        if (o.dates)
            [[-15, 8, 1.05], [13, 10, 1.15], [0, 12, 0.95]].forEach(function (d, i) { out += dateCluster(tx + d[0] * fs, ty + d[1], d[2] * (o.ds || 1), seed + i * 7); });
        return G(x, y, s, out);
    }
    /* ---------- Jizan ---------- */
    function hut(x, y, s) {
        var o = rc(-34, -46, 68, 46, 6, C.sandJ, 3);
        o += "<g>" + rc(-34, -14, 68, 5, 0, P.turq, 0) + rc(-34, -9, 68, 5, 0, P.coral, 0) + rc(-34, -4, 68, 4, 0, P.gold, 0) + "</g>" + ln('M-34,-14 H34', INK, 2);
        o += sh('M-10,0 V-24 a10,10 0 0 1 20,0 V0 Z', C.trunk2, 2.8) + circ(5, -12, 1.6, "fill=\"".concat(P.gold, "\""));
        o += eo(-22, -28, 5, 5, P.sky, 2.4) + ln('M-22,-33 V-23 M-27,-28 H-17', INK, 1.4);
        o += sh('M-48,-42 L0,-108 L48,-42 Q0,-33 -48,-42 Z', C.thatch, 3);
        for (var i = -3; i <= 3; i++)
            o += ln("M".concat(i * 3, ",-100 Q").concat(i * 9, ",-72 ").concat(i * 13.5, ",-44"), C.thatch2, 1.7);
        for (var i = -4; i <= 4; i++)
            o += ln("M".concat(i * 11, ",-40 q2.5,5 5.5,0"), C.thatch2, 1.6);
        o += ln('M0,-108 V-118', INK, 3) + circ(0, -120, 3.4, "fill=\"".concat(P.coral, "\" stroke=\"").concat(SK, "\" stroke-width=\"").concat(f(lw(2)), "\""));
        return G(x, y, s, o);
    }
    function dhow(x, y, s, bob) {
        var o = sh('M-36,-4 Q-30,13 0,13 Q28,13 42,-9 L32,-7 L-36,-7 Z', C.trunk, 2.8) + ln('M-34,2 Q0,9 36,-3', P.turq, 3);
        o += ln('M2,-6 V-58', INK, 2.6);
        o += sh('M5,-56 L40,-12 L5,-12 Z', '#FFFFFF', 2.6) + ln('M5,-34 L26,-34', P.coral, 3.4);
        o += sh('M-1,-46 L-26,-12 L-1,-12 Z', P.cream, 2.6);
        return G(x, y + (bob || 0), s, o);
    }
    /* ---------- Asir ---------- */
    function tower(x, y, s, o) {
        o = o || {};
        var h = o.h || 120, w0 = 58, w1 = 46, st = Math.max(2, Math.round(h / 40)), hs = h / st;
        var out = sh("M".concat(-w0 / 2, ",0 L").concat(-w1 / 2, ",").concat(-h, " L").concat(w1 / 2, ",").concat(-h, " L").concat(w0 / 2, ",0 Z"), C.stone, 3);
        for (var i = 1; i < h / 10; i++) {
            var yy = -i * 10, ww = lerp(w0, w1, i * 10 / h) / 2;
            out += ln("M".concat(f(-ww + 5), ",").concat(yy, " H").concat(f(ww - 5)), C.stone2, 1.2);
        }
        var cols = [P.coral, P.gold, P.leaf, P.ink2, '#fff'];
        var _loop_1 = function (k) {
            var cy = -(k - 0.5) * hs, ww = lerp(w0, w1, (k - 0.5) * hs / h) / 2;
            [-10, 10].forEach(function (dx) { out += ANIME ? rc(dx - 4.5, cy - 7, 9, 14, 2, '#3A4680', 1.4, SK) + rc(dx - 3, cy - 5.4, 6, 10.8, 1, '#FFD98A', 0, '#FFD98A') : rc(dx - 4.5, cy - 7, 9, 14, 2, '#34416F', 4.6, INK) + rc(dx - 4.5, cy - 7, 9, 14, 2, '#34416F', 2.6, '#fff'); });
            var by = -k * hs - 2, bw = lerp(w0, w1, k * hs / h) / 2;
            var n = Math.max(4, Math.floor(bw * 2 / 6.2));
            for (var j = 0; j < n; j++)
                out += "<rect x=\"".concat(f(-bw + 1.5 + j * (2 * bw - 3) / n), "\" y=\"").concat(f(by), "\" width=\"").concat(f((2 * bw - 3) / n + 0.4), "\" height=\"7\" fill=\"").concat(cols[j % 5], "\"/>");
            out += ln("M".concat(f(-bw + 1), ",").concat(f(by), " H").concat(f(bw - 1), " M").concat(f(-bw + 1), ",").concat(f(by + 7), " H").concat(f(bw - 1)), INK, 1.4);
        };
        for (var k = 1; k <= st; k++) {
            _loop_1(k);
        }
        for (var j = 0; j < 5; j++)
            out += sh("M".concat(f(-w1 / 2 + 1 + j * 8.8), ",").concat(-h, " l4.4,-8 l4.4,8 Z"), C.lime, 1.8);
        out += sh('M-6,0 V-13 a6,6 0 0 1 12,0 V0 Z', C.trunk2, 2.2);
        return G(x, y, s, out);
    }
    function juniper(x, y, s) {
        var trunk = ln('M0,0 Q-3,-14 2,-26', C.trunk2, 6) + ln('M0,0 Q-3,-14 2,-26', INK, 1.2);
        var o = trunk + K.sil([K.circ(-12, -34, 15), K.circ(10, -38, 17), K.circ(0, -48, 15), K.circ(-2, -30, 17)], { w: lw(3), fill: C.juniper, ink: lineOf(C.juniper) });
        o += ln('M-10,-34 q3,-5 7,-1 M6,-44 q3,-5 7,-1', '#8CCAA0', 2);
        return G(x, y, s, o);
    }
    /* a ridge of hills in strip coordinates: x runs from the left edge of the strip, u = hi - x / k is the place in the world, the shape depends on u only */
    function ridge(u0, u1, hi, k, w, base, amp, seed, fill, line, sc, terraces) {
        var pts = [], xL = (hi - u1) * k, xR = (hi - u0) * k;
        var xa = Math.max(-20, xL), xb = Math.min(w + 20, xR);
        if (xb <= xa)
            return '';
        for (var x = xa; x <= xb + 0.1; x += 8) {
            var u = hi - x / k, e = sm((u - u0) / 150) * sm((u1 - u) / 150), v = u * k * (sc || 1);
            var sv = clamp(Math.sin(v / 83 + seed) * 0.6 + Math.sin(v / 41 + seed * 2.1) * 0.3 + Math.sin(v / 19 + seed * 3.7) * 0.1, -1, 1);
            var hh = amp * (0.22 + 0.78 * Math.pow(1 - Math.abs(sv), 1.25)) * e;
            pts.push([x, base - hh]);
        }
        var terr = '';
        if (terraces) {
            var _loop_2 = function (j) {
                terr += ln(poly(pts.map(function (p) { return [p[0], p[1] + j * 24]; })), '#6FB58A', 3).replace('/>', ' opacity=".55"/>');
            };
            for (var j = 1; j <= 3; j++) {
                _loop_2(j);
            }
        }
        return "<path d=\"".concat(poly([[pts[0][0], base + 20]].concat(pts, [[pts[pts.length - 1][0], base + 20]])), " Z\" fill=\"").concat(fill, "\"/>") + terr + ln(poly(pts), line, 2);
    }
    /* ---------- Najd ---------- */
    function najdi(x, y, s) {
        var o = rc(-62, -70, 124, 70, 3, C.adobe, 3) + rc(-42, -112, 84, 42, 3, C.adobe, 3);
        for (var i = 1; i < 7; i++)
            o += ln("M-58,".concat(-i * 10, " H58"), C.adobe2, 1.2);
        for (var j = 0; j < 4; j++)
            o += sh("M".concat(-62 + j * 10.4, ",-70 l5.2,-9 l5.2,9 Z"), C.lime, 2) + sh("M".concat(22 + j * 10.2, ",-70 l5.2,-9 l5.2,9 Z"), C.lime, 2);
        for (var j = 0; j < 8; j++)
            o += sh("M".concat(-42 + j * 10.5, ",-112 l5.25,-10 l5.25,10 Z"), C.lime, 2);
        [-40, -14, 14, 40].forEach(function (wx) { o += sh("M".concat(wx - 5, ",-10 V-30 L").concat(wx, ",-37 L").concat(wx + 5, ",-30 V-10 Z"), '#3B3558', 2.2); });
        [-18, 18].forEach(function (wx) { o += sh("M".concat(wx - 5, ",-80 V-98 L").concat(wx, ",-105 L").concat(wx + 5, ",-98 V-80 Z"), '#3B3558', 2.2); });
        o += sh('M-10,0 V-26 a10,10 0 0 1 20,0 V0 Z', C.trunk2, 2.8) + circ(-4, -12, 1.5, "fill=\"".concat(P.gold, "\"")) + circ(4, -12, 1.5, "fill=\"".concat(P.gold, "\""));
        return G(x, y, s, o);
    }
    function acacia(x, y, s) {
        var tube = function (d) { return ln(d, ANIME ? lineOf(C.trunk2) : INK, ANIME ? 10 : 13) + ln(d, C.trunk2, 8); };
        var o = tube('M-3,0 Q-9,-30 -2,-52 Q6,-70 -16,-84') + tube('M-2,-52 Q14,-64 30,-80');
        o += K.sil(["<ellipse cx=\"-20\" cy=\"-92\" rx=\"44\" ry=\"15\"/>", "<ellipse cx=\"18\" cy=\"-98\" rx=\"42\" ry=\"14\"/>", "<ellipse cx=\"-2\" cy=\"-108\" rx=\"38\" ry=\"12\"/>"], { w: lw(3), fill: C.acacia, ink: lineOf(C.acacia) });
        o += ln('M-44,-92 q8,-5 16,0 M2,-100 q8,-5 16,0 M-18,-110 q7,-4 14,0 M20,-92 q8,-4 14,0', C.acacia2, 2.4);
        return G(x, y, s, o);
    }
    /* ---------- farm ---------- */
    function basketIn(grow) {
        var o = sh('M-46,-46 L-38,0 L38,0 L46,-46 Z', '#DCA55E', 3);
        for (var i = 1; i < 4; i++)
            o += ln("M".concat(-45 + i * 2.2, ",").concat(-46 + i * 11.5, " Q0,").concat(-40 + i * 11.5, " ").concat(45 - i * 2.2, ",").concat(-46 + i * 11.5), '#B87A32', 1.8);
        for (var i = -3; i <= 3; i++)
            o += ln("M".concat(i * 12, ",-44 L").concat(i * 11.2, ",-2"), '#B87A32', 1.2);
        o += "<ellipse cx=\"0\" cy=\"-46\" rx=\"47\" ry=\"9\" fill=\"#C58A43\" stroke=\"".concat(lineOf('#C58A43'), "\" stroke-width=\"").concat(f(lw(3)), "\"/>");
        var rows = [[-52, 5], [-60, 4], [-67, 3], [-73, 2]];
        rows.forEach(function (rw, r) { for (var j = 0; j < rw[1]; j++) {
            var dx = (j - (rw[1] - 1) / 2) * 15 + (rnd(r * 11 + j) - 0.5) * 4, dy = rw[0] - (grow || 0) * 0.5 + (rnd(r * 7 + j * 3) - 0.5) * 3, c = [C.d1, C.d2, C.d3][Math.floor(rnd(r * 5 + j * 13) * 3)];
            o += "<ellipse cx=\"".concat(f(dx), "\" cy=\"").concat(f(dy), "\" rx=\"7.6\" ry=\"9.6\" fill=\"").concat(c, "\" stroke=\"").concat(lineOf(c), "\" stroke-width=\"").concat(f(lw(2.2)), "\" transform=\"rotate(").concat(f((rnd(r + j) - 0.5) * 50), " ").concat(f(dx), " ").concat(f(dy), ")\"/><circle cx=\"").concat(f(dx - 2.4), "\" cy=\"").concat(f(dy - 3.4), "\" r=\"1.7\" fill=\"#fff\" opacity=\".7\"/>");
        } });
        o += "<path d=\"M-47,-46 Q0,-36 47,-46\" fill=\"none\" stroke=\"".concat(lineOf('#C58A43'), "\" stroke-width=\"").concat(f(lw(3)), "\" stroke-linecap=\"round\"/>");
        [[-56, 4, 0.2], [58, 6, 0.8], [-66, 2, 0.5]].forEach(function (d, i) { o += "<ellipse cx=\"".concat(d[0], "\" cy=\"").concat(d[1] - 5, "\" rx=\"6.2\" ry=\"8\" fill=\"").concat([C.d1, C.d3, C.d2][i], "\" stroke=\"").concat(lineOf([C.d1, C.d3, C.d2][i]), "\" stroke-width=\"").concat(f(lw(2)), "\" transform=\"rotate(").concat(i * 40 - 30, " ").concat(d[0], " ").concat(d[1] - 5, ")\"/>"); });
        return o;
    }
    function tuft(x, y, s, c1, c2) {
        var o = '';
        [[-9, -20, -14], [-3, -30, -6], [3, -34, 4], [9, -24, 12], [0, -16, 0]].forEach(function (b, i) { o += sh("M".concat(b[0] - 3.5, ",0 Q").concat(b[0] + b[2] * 0.4, ",").concat(b[1] * 0.5, " ").concat(b[0] + b[2], ",").concat(b[1], " Q").concat(b[0] + b[2] * 0.4 + 2, ",").concat(b[1] * 0.4, " ").concat(b[0] + 3.5, ",0 Z"), i % 2 ? c2 : c1, 2.2); });
        return G(x, y, s, o);
    }
    /* anime clouds: a shadow body in a tint of the sky, white lit puffs on top of it, a thin warm rim of light under the flat base */
    function cloudDefs(pre, shades, lits) {
        var o = '<defs>', i;
        for (i = 0; i < shades.length; i++)
            o += '<linearGradient id="' + pre + i + '" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stop-color="' + lits[i] + '"/><stop offset=".5" stop-color="' + lits[i] + '"/><stop offset="1" stop-color="' + mix(lits[i], shades[i], 0.62) + '"/></linearGradient>';
        return o + '</defs>';
    }
    var CLOUD_BIG = [[-52, 4, 15], [-30, -9, 22], [-4, -20, 29], [24, -11, 23], [48, -1, 17], [64, 6, 11]];
    var CLOUD_SMALL = [[-26, 3, 11], [-8, -7, 16], [12, -9, 17], [31, 0, 12]];
    function cloudA(x, y, s, sh, lit, big, gid) {
        var B = big ? CLOUD_BIG : CLOUD_SMALL, hw = big ? 66 : 37, o = '', i, b, c = function (cx, cy, r, fill) { return '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '" fill="' + fill + '"/>'; };
        for (i = 0; i < B.length; i++)
            o += c(B[i][0], B[i][1], B[i][2], sh);
        o += '<rect x="' + (-hw) + '" y="1" width="' + (hw * 2) + '" height="15" rx="7.5" fill="' + sh + '"/>';
        for (i = 0; i < B.length; i++) {
            b = B[i];
            o += c(b[0] - 1.6, b[1] - 3, b[2] - 3.2, gid ? 'url(#' + gid + ')' : lit);
        }
        o += '<rect x="' + (-hw + 5) + '" y="2" width="' + ((hw - 5) * 2) + '" height="8" rx="4" fill="' + lit + '" opacity=".85"/>';
        o += '<path d="M' + (-hw + 7) + ',16.2 Q0,19.4 ' + (hw - 7) + ',16.2" fill="none" stroke="#FFE2C2" stroke-width="1.6" stroke-linecap="round" opacity=".75"/>';
        return G(x, y, s, o);
    }
    function cloudP(x, y, s, fill) {
        return G(x, y, s, K.sil([K.circ(-24, 0, 16), K.circ(-4, -10, 22), K.circ(22, -2, 17), "<rect x=\"-38\" y=\"-2\" width=\"76\" height=\"16\" rx=\"8\"/>"], { w: lw(2.6), fill: fill || '#fff', ink: ANIME ? '#C5CCEC' : P.inkSoft }));
    }

    /* ---------- the timeline: the camel walks 2300 units in about 11 s, a mood every 175 units (a little less than a second), then a pause on the farm ---------- */
    var V = 225, RIN = 0.5, ROUT = 1.1, T0 = 0.35, DIN = V * RIN / 2, DOUT = V * ROUT / 2, TMID = (UEND - DIN - DOUT) / V;
    var T_END = T0 + RIN + TMID + ROUT, DUR = T_END + 2.6, FALL0 = 9.5;
    function camAt(t) {
        var s = t - T0;
        if (s <= 0)
            return 0;
        if (s < RIN)
            return V * s * s / (2 * RIN);
        s -= RIN;
        if (s < TMID)
            return DIN + V * s;
        s -= TMID;
        if (s < ROUT)
            return DIN + V * TMID + V * s - V * s * s / (2 * ROUT);
        return UEND;
    }
    function idxAt(u) { var i = 0; for (var j = 0; j < STARTS.length; j++)
        if (u >= STARTS[j])
            i = j; return i; }
    /* the sky changes from the Jizan blue over lilac and gold to the green of the farm */
    function skyAt(cam) {
        var c = C.skyJ, cols = [C.skyA, C.skyN, C.skyF];
        for (var i = 0; i < 3; i++)
            c = mix(c, cols[i], sm((cam - (B[i] - 170)) / 340));
        return c;
    }
    /* the share of each region in the sky colour at this place (the same mixing as skyAt) */
    function skyShares(cam) {
        var t0 = sm((cam - (B[0] - 170)) / 340), t1 = sm((cam - (B[1] - 170)) / 340), t2 = sm((cam - (B[2] - 170)) / 340);
        return [(1 - t0) * (1 - t1) * (1 - t2), t0 * (1 - t1) * (1 - t2), t1 * (1 - t2), t2];
    }
    var SUNKF = [[0, 300, 200, 34, C.sunJ], [1180, 285, 232, 46, C.sunN], [1800, 262, 292, 58, C.sunN], [2300, 195, 352, 92, C.sunF]];
    function sunAt(cam) {
        var a = SUNKF[0];
        for (var i = 0; i < SUNKF.length - 1; i++) {
            var p = SUNKF[i], q = SUNKF[i + 1];
            if (cam >= p[0]) {
                var e = sm((cam - p[0]) / (q[0] - p[0]));
                a = [0, lerp(p[1], q[1], e), lerp(p[2], q[2], e), lerp(p[3], q[3], e), mix(p[4], q[4], e)];
            }
        }
        return { x: a[1], y: a[2], r: a[3], c: a[4] };
    }
    function raysPath() {
        var r = '';
        for (var i = 0; i < 14; i++) {
            var an = i / 14 * TAU, a1 = an - 0.085, a2 = an + 0.085, R = 520;
            r += 'M0,0 L' + f(Math.cos(a1) * R) + ',' + f(Math.sin(a1) * R) + ' L' + f(Math.cos(a2) * R) + ',' + f(Math.sin(a2) * R) + ' Z ';
        }
        return r;
    }
    /* ---------- the strips: drawn once, moved every frame ---------- */
    var MARGIN = 140, LAY = {};
    /* a strip is a wide picture of the world seen at depth k (1 = the ground the camel stands on, less = farther away, so it slides slower).
       x in the strip = (hi - u) * k for the place u in the world, so the strip is placed at x0 + (cam - hi) * k on the stage */
    function layer(id, k, y0, h, range, inner, o) {
        o = o || {};
        var hi = range ? range[1] : UEND + (X0 + MARGIN) / k, lo = range ? range[0] : -(W + MARGIN - X0) / k;
        var w = Math.ceil((hi - lo) * k), X = function (u) { return (hi - u) * k; };
        LAY[id] = { id: id, k: k, hi: hi, lo: lo, w: w, y0: y0, h: h, ox: o.ox || 0, px: null, el: null };
        return '<svg class="spl-l" id="' + id + '" xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 ' + y0 + ' ' + w + ' ' + h + '" style="top:' + (o.top == null ? y0 : o.top) + 'px">' + inner(X, lo, hi, w) + '</svg>';
    }
    var CLOUD_SHADE = ['#BCD3F1', '#C3BBE9', '#F0C4B1', '#C6E5D8'], CLOUD_LIT = ['#FFFFFF', '#FFFFFF', '#FFF4E6', '#FFFFFF'];
    var CLOUD_DEFS = function (pre) { return cloudDefs(pre, CLOUD_SHADE, CLOUD_LIT); };
    function cloudsIn(X, lo, hi, w) {
        var o = ANIME ? CLOUD_DEFS('spl-cu') : '', fc = '';
        for (var i = -2; i < 12; i++) {
            var u = i * 430 + rnd(i + 5) * 140, x = X(u);
            if (x < -120 || x > w + 120)
                continue;
            var r = region(u + 300), y = 165 + rnd(i + 31) * 110, s = (r === 1 ? 1.05 : r === 3 ? 0.62 : 0.8) * (0.8 + rnd(i + 9) * 0.45);
            var c = ANIME ? cloudA(x, y, s * (i % 3 === 0 ? 0.9 : 1.25), CLOUD_SHADE[r], CLOUD_LIT[r], i % 3 === 0, 'spl-cu' + r) : cloudP(x, y, s, r === 1 ? '#FFFFFF' : '#FFFDF6');
            if (r === 3)
                fc += c;
            else
                o += c;
        }
        if (ANIME) {
            var st = '';
            for (i = -2; i < 9; i++) {
                var su = i * 520 + rnd(i + 71) * 260, sx = X(su);
                if (sx < -160 || sx > w + 160)
                    continue;
                var sr = region(su + 300), sy = 226 + rnd(i + 83) * 80, srx = 70 + rnd(i + 91) * 90;
                st += '<ellipse cx="' + f(sx) + '" cy="' + f(sy) + '" rx="' + f(srx) + '" ry="' + f(3.2 + rnd(i + 97) * 3) + '" fill="' + CLOUD_LIT[sr] + '" opacity=".42"/><ellipse cx="' + f(sx + srx * 0.35) + '" cy="' + f(sy + 9) + '" rx="' + f(srx * 0.55) + '" ry="2.6" fill="' + CLOUD_LIT[sr] + '" opacity=".3"/>';
            }
            o = st + o;
        }
        return o + '<g id="spl-fc">' + fc + '</g>';
    }
    var HAZE = ['#E4F5FA', '#EAE4FA', '#FFE6C8', '#E8F8E2'];
    function hazeDefs(X, w, y0, h) {
        var st = '', us = [[B[2] + 170, 3], [B[2] - 170, 2], [B[1] + 170, 2], [B[1] - 170, 1], [B[0] + 170, 1], [B[0] - 170, 0]], i;
        for (i = 0; i < us.length; i++)
            st += '<stop offset="' + f(clamp(X(us[i][0]) / w, 0, 1)) + '" stop-color="' + HAZE[us[i][1]] + '"/>';
        return '<defs><linearGradient id="spl-hx" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + w + '" y2="0"><stop offset="0" stop-color="' + HAZE[3] + '"/>' + st + '<stop offset="1" stop-color="' + HAZE[0] + '"/></linearGradient>' +
            '<linearGradient id="spl-hv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".42" stop-color="#444"/><stop offset=".8" stop-color="#bbb"/><stop offset="1" stop-color="#bbb"/></linearGradient>' +
            '<mask id="spl-hm" maskUnits="userSpaceOnUse" x="0" y="' + y0 + '" width="' + w + '" height="' + h + '"><rect x="0" y="' + y0 + '" width="' + w + '" height="' + h + '" fill="url(#spl-hv)"/></mask></defs>';
    }
    /* big evening-sky cumulus piled on the horizon, partly hidden behind the hills (none over the farm, where the sun must stay clear) */
    function bankIn(X, lo, hi, w) {
        var o = CLOUD_DEFS('spl-cb'), i, u, x, r;
        for (i = -1; i < 9; i++) {
            u = i * 430 + rnd(i + 111) * 150;
            x = X(u);
            if (x < -240 || x > w + 240)
                continue;
            r = region(u + 200);
            if (r === 3)
                continue;
            o += cloudA(x, 408 + rnd(i + 131) * 40, 1.6 + rnd(i + 121) * 1.2, CLOUD_SHADE[r], CLOUD_LIT[r], true, 'spl-cb' + r);
        }
        return o;
    }
    /* what floats in the light: motes, four birds, and at the end a lens flare with a leak of light */
    var NPT = 18, PTS = [], NBD = 4, BDS = [];
    (function () {
        var i;
        for (i = 0; i < NPT; i++)
            PTS.push({ x: rnd(i + 201) * 670, y: rnd(i + 211) * 640, s: 5 + rnd(i + 221) * 9, sp: 4 + rnd(i + 231) * 8, wob: 4 + rnd(i + 241) * 10, ph: rnd(i + 251) * TAU, kp: 0.35 + rnd(i + 261) * 0.9, a: 0.4 + rnd(i + 271) * 0.5 });
        for (i = 0; i < NBD; i++)
            BDS.push({ x: rnd(i + 301) * 760, y: 128 + rnd(i + 311) * 120, s: 0.8 + rnd(i + 321) * 0.6, v: 22 + rnd(i + 331) * 16, ph: rnd(i + 341) * TAU, fq: 7 + rnd(i + 351) * 3 });
    })();
    function lifeIn() {
        var o = '', i;
        for (i = 0; i < NPT; i++)
            o += '<i class="spl-pt" id="spl-pt' + i + '" style="width:' + f(PTS[i].s) + 'px;height:' + f(PTS[i].s) + 'px;margin:' + f(-PTS[i].s / 2) + 'px 0 0 ' + f(-PTS[i].s / 2) + 'px"></i>';
        return o + '<div class="spl-lk" id="spl-lk"></div><i class="spl-ak" id="spl-ak"></i>';
    }
    function birdsIn() {
        var o = '', i;
        for (i = 0; i < NBD; i++)
            o += '<svg class="spl-bd" id="spl-bd' + i + '" xmlns="http://www.w3.org/2000/svg" width="26" height="14" viewBox="-13 -7 26 14"><path id="spl-bp' + i + '" d="M-11,0 Q-5.5,-5 0,0 Q5.5,-5 11,0" fill="none" stroke="#3A4A92" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        return o;
    }
    function animeLife(t, cam, sn) {
        var E = S.el, i, p, x, y, e, a, bo = 1 - sm((cam - 1550) / 320), lk = sm((cam - 2000) / 300);
        if (S.lite)
            return;
        for (i = 0; i < NPT; i++) {
            p = PTS[i];
            x = (((p.x + cam * p.kp - t * 5) % 670) + 670) % 670 - MARGIN + Math.sin(t * 0.9 + p.ph) * p.wob;
            y = 90 + (((p.y - t * p.sp) % 640) + 640) % 640 + Math.cos(t * 0.7 + p.ph) * p.wob * 0.5;
            e = Math.min(y - 90, 730 - y) / 70;
            a = p.a * (0.55 + 0.45 * Math.sin(t * 1.7 + p.ph * 2)) * clamp(e, 0, 1);
            E.pt[i].style.transform = 'translate3d(' + f(x) + 'px,' + f(y) + 'px,0)';
            E.pt[i].style.opacity = f(a);
        }
        if (bo > 0.01) {
            for (i = 0; i < NBD; i++) {
                p = BDS[i];
                x = (((p.x - t * p.v + cam * 0.16) % 760) + 760) % 760 - 190;
                y = p.y + Math.sin(t * 0.8 + p.ph) * 7 + (x - 195) * 0.02;
                E.bd[i].style.display = '';
                E.bd[i].style.opacity = f(bo * 0.85);
                E.bd[i].style.transform = 'translate3d(' + f(x - 13) + 'px,' + f(y - 7) + 'px,0) scale(' + f(p.s) + ')';
                E.bp[i].setAttribute('d', 'M-11,0 Q-5.5,' + f(-6 * Math.sin(t * p.fq + p.ph) - 1) + ' 0,0 Q5.5,' + f(-6 * Math.sin(t * p.fq + p.ph) - 1) + ' 11,0');
            }
            S.bdOn = true;
        }
        else if (S.bdOn) {
            for (i = 0; i < NBD; i++)
                E.bd[i].style.display = 'none';
            S.bdOn = false;
        }
        if (lk > 0.01) {
            E.lk.style.opacity = f(lk);
            E.ak.style.opacity = f(lk * 0.5);
            E.ak.style.transform = 'translate3d(' + f(sn.x - 335) + 'px,' + f(sn.y - 2.5) + 'px,0)';
            S.lkOn = true;
        }
        else if (S.lkOn) {
            E.lk.style.opacity = '0';
            E.ak.style.opacity = '0';
            S.lkOn = false;
        }
    }
    function farIn(X, lo, hi, w) {
        var k = 0.45, o = ANIME ? hazeDefs(X, w, 330, GTOP - 326) : '', xs = X(470);
        if (xs < w + 30) {
            var x1 = Math.max(xs, -30), xe = w + 30;
            o += '<path d="M' + f(x1) + ',470 H' + xe + ' V' + (GTOP + 4) + ' H' + f(x1) + ' Z" fill="' + C.sea + '"/>' + ln('M' + f(x1) + ',470 H' + xe, INK, 2.2);
            o += '<path d="M' + f(x1) + ',' + (GTOP - 38) + ' H' + xe + ' V' + (GTOP + 4) + ' H' + f(x1) + ' Z" fill="' + C.sea2 + '"/>';
            for (var i = 0, n = Math.floor((w - x1) / 62); i < n; i++) {
                var wx = x1 + 24 + i * 62 + (rnd(i) - 0.5) * 26, wy = 486 + rnd(i + 3) * 100;
                o += ln('M' + f(wx) + ',' + f(wy) + ' q8,-5 16,0 q8,5 16,0', '#fff', 2.4);
            }
            [[150, 0.62], [340, 0.5]].forEach(function (d, j) { o += dhow(X(d[0]), 520 + j * 10, d[1], 0); });
        }
        o += ridge(330, 1340, hi, k, w, GTOP + 4, 270, 1.2, C.mtn1, P.inkSoft, 1.0);
        o += ridge(420, 1300, hi, k, w, GTOP + 4, 190, 3.7, C.mtn2, P.inkSoft, 1.15, true);
        o += ridge(1120, 1990, hi, k, w, GTOP + 4, 120, 2.2, C.sandN2, '#B98334', 0.9);
        o += ridge(1150, 1940, hi, k, w, GTOP + 4, 86, 5.1, C.sandN, '#B98334', 1.3);
        if (ANIME)
            o += '<rect x="0" y="330" width="' + w + '" height="' + (GTOP - 326) + '" fill="url(#spl-hx)" mask="url(#spl-hm)" opacity=".74"/>';
        var gl = Math.max(-20, X(4200)), gr = Math.min(w + 20, X(1780));
        if (gr > gl)
            o += '<path d="M' + f(gl) + ',' + (GTOP + 6) + ' V' + (GTOP - 40) + ' Q' + f((gl + gr) / 2) + ',' + (GTOP - 62) + ' ' + f(gr) + ',' + (GTOP - 40) + ' V' + (GTOP + 6) + ' Z" fill="#CBE8CF"/>';
        for (var j = 0; j < 40; j++) {
            var px = X(1800 + j * 62);
            if (px < -60 || px > w + 60)
                continue;
            o += palm(px, GTOP + 4, 0.34, { h: 120 + rnd(j) * 40, lean: (rnd(j + 3) - 0.5) * 14, fs: 1, ph: j }).replace(/stroke="#2C3E6B"/g, 'stroke="' + P.inkSoft + '"');
        }
        return o;
    }
    var MIDITEMS = [
        [40, 'palm', { h: 150, lean: -12, seed: 1 }, 1], [210, 'palm', { h: 170, lean: 16, seed: 2 }, 1.05], [330, 'hut', 1.0], [450, 'hut', 0.82], [520, 'palm', { h: 140, lean: -8, seed: 3 }, 0.95],
        [600, 'juniper', 1.1], [650, 'tower', { h: 112 }, 1.0], [735, 'tower', { h: 150 }, 1.05], [815, 'tower', { h: 96 }, 0.95], [890, 'juniper', 1.2], [960, 'tower', { h: 134 }, 1.05], [1050, 'tower', { h: 108 }, 1.0], [1120, 'juniper', 1.1], [1175, 'tower', { h: 124 }, 1.0],
        [1235, 'palm', { h: 160, lean: 10, seed: 4 }, 1.0], [1290, 'najdi', 1.0], [1400, 'acacia', 1.0], [1520, 'najdi', 0.88], [1610, 'palm', { h: 150, lean: -10, seed: 5 }, 1.0], [1690, 'acacia', 0.9], [1770, 'najdi', 0.8]
    ];
    function midIn(X, lo, hi, w) {
        var o = '', y = GTOP + 14;
        MIDITEMS.forEach(function (it, n) {
            var x = X(it[0]), kind = it[1];
            if (kind === 'palm') {
                var po = { ph: n }, q;
                for (q in it[2])
                    po[q] = it[2][q];
                o += palm(x, y, it[3], po);
            }
            else if (kind === 'hut')
                o += hut(x, y, it[2]);
            else if (kind === 'tower')
                o += tower(x, y, it[3], it[2]);
            else if (kind === 'juniper')
                o += juniper(x, y, it[2]);
            else if (kind === 'najdi')
                o += najdi(x, y, it[2]);
            else if (kind === 'acacia')
                o += acacia(x, y, it[2]);
        });
        /* the farm: its wall and the palms heavy with dates (the water channel in front of the wall lies behind the ground and is never seen) */
        var xa = Math.max(-20, X(2900)), xb = Math.min(w + 40, X(1790));
        if (xb > xa) {
            o += '<path d="M' + f(xa) + ',' + (GTOP - 14) + ' H' + f(xb) + ' V' + (GTOP + 18) + ' H' + f(xa) + ' Z" fill="' + C.adobe + '" stroke="' + lineOf(C.adobe) + '" stroke-width="' + f(lw(3)) + '" stroke-linejoin="round"/>';
            for (var j = 0, n2 = Math.ceil((xb - xa) / 14); j <= n2; j++) {
                var mx = xa + j * 14;
                if (mx < xb - 4)
                    o += sh('M' + f(mx) + ',' + (GTOP - 14) + ' l5,-8 l5,8 Z', C.lime, 2);
            }
        }
        [1890, 2008, 2126, 2548, 2668, 2788].forEach(function (u, i) {
            o += palm(X(u), y, 0.86, { h: 196 + rnd(i) * 40, lean: (rnd(i + 4) - 0.5) * 20, dates: true, ds: 0.95, seed: i * 3 + 1, ph: i });
        });
        return o;
    }
    var SETS = [[C.sandJ, C.sandJ2], [C.stoneG, C.stoneG2], [C.sandN, C.sandN2], [C.grass, C.soil]];
    function groundIn(X, lo, hi, w) {
        var o = '', cuts = [-6000].concat(B, [9000]), r, xr, xl, sl, sr;
        for (r = 0; r < 4; r++) {
            xr = clamp(X(cuts[r]), -80, w + 80);
            xl = clamp(X(cuts[r + 1]), -80, w + 80);
            if (xr <= xl)
                continue;
            sl = r === 3 ? 0 : 26;
            sr = r === 0 ? 0 : 26;
            o += '<path d="M' + f(xl) + ',' + GTOP + ' H' + f(xr) + ' L' + f(xr - sr) + ',' + H + ' H' + f(xl - sl) + ' Z" fill="' + SETS[r][0] + '"/>';
        }
        for (r = 0; r < 4; r++) {
            xr = clamp(X(cuts[r]), -80, w + 80);
            xl = clamp(X(cuts[r + 1]), -80, w + 80);
            if (xr <= xl)
                continue;
            sl = r === 3 ? 0 : 26;
            sr = r === 0 ? 0 : 26;
            var fr = function (yy) { return (yy - GTOP) / (H - GTOP); }, y1 = GY - 26, y2 = GY + 34;
            o += '<path d="M' + f(xl - sl * fr(y1)) + ',' + y1 + ' Q' + f((xl + xr) / 2) + ',' + (y1 - 5) + ' ' + f(xr - sr * fr(y1)) + ',' + y1 + ' L' + f(xr - sr * fr(y2)) + ',' + y2 + ' Q' + f((xl + xr) / 2) + ',' + (y2 + 6) + ' ' + f(xl - sl * fr(y2)) + ',' + y2 + ' Z" fill="' + SETS[r][1] + '" opacity=".65"/>';
        }
        o += ANIME ? ln('M-10,' + (GTOP + 1) + ' H' + (w + 10), '#FFF6D8', 1.6).replace('<path ', '<path opacity=".55" ') : ln('M-10,' + GTOP + ' H' + (w + 10), INK, 3);
        var i, u, x, rg, y, q;
        for (i = Math.floor(lo / 140) - 1; i <= Math.ceil(hi / 140) + 1; i++) {
            u = i * 140 + rnd(i + 51) * 60;
            x = X(u);
            if (x < -120 || x > w + 120)
                continue;
            rg = region(u);
            y = lerp(GY + 44, H - 40, rnd(i + 63));
            o += '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(42 + rnd(i + 7) * 46) + '" ry="' + f(11 + rnd(i + 8) * 9) + '" fill="' + SETS[rg][1] + '" opacity=".42"/>';
        }
        for (i = Math.floor(lo / 34) - 1; i <= Math.ceil(hi / 34) + 1; i++) {
            u = i * 34 + rnd(i) * 20;
            x = X(u);
            if (x < -30 || x > w + 30)
                continue;
            rg = region(u);
            y = lerp(GTOP + 20, H - 22, rnd(i + 77));
            q = rnd(i + 19);
            if (rg === 0) {
                if (q < 0.4)
                    o += '<path d="M' + f(x - 5) + ',' + f(y) + ' a5,5 0 0 1 10,0 q-5,3 -10,0 Z" fill="#fff" stroke="' + lineOf('#C9D3E6') + '" stroke-width="' + f(lw(1.8)) + '"/>';
                else if (q < 0.75)
                    o += ln('M' + f(x) + ',' + f(y) + ' q7,-4 14,0', C.sandJ2, 2.4);
                else
                    o += '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="4" ry="2.8" fill="' + C.sandJ2 + '" stroke="' + lineOf(C.sandJ2) + '" stroke-width="' + f(lw(1.6)) + '"/>';
            }
            else if (rg === 1) {
                if (q < 0.5)
                    o += '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(5 + q * 8) + '" ry="' + f(3.4 + q * 3) + '" fill="#C9BCA3" stroke="' + lineOf('#C9BCA3') + '" stroke-width="' + f(lw(2)) + '"/>';
                else
                    o += tuft(x, y, 0.5, C.frond, C.frond3);
            }
            else if (rg === 2) {
                if (q < 0.55)
                    o += ln('M' + f(x) + ',' + f(y) + ' q8,-5 16,0 q8,5 16,0', C.sandN2, 2.4);
                else
                    o += tuft(x, y, 0.45, '#C9A15A', '#B8883C');
            }
            else {
                if (q < 0.5)
                    o += tuft(x, y, 0.55, C.frond3, C.frond);
                else {
                    var fc = [P.coral, '#fff', P.gold][((i % 3) + 3) % 3];
                    o += circ(x, y, 3.6, 'fill="' + fc + '" stroke="' + lineOf(fc) + '" stroke-width="' + f(lw(1.6)) + '"') + ln('M' + f(x) + ',' + f(y + 3) + ' v6', C.frond2, 2);
                }
            }
        }
        return o;
    }
    /* the footprints the camel leaves, one pair every 46 units; a mask on their frame fades them out behind her */
    function printsIn(X) {
        var o = '';
        for (var m = 6; m <= 50; m++) {
            var u = 46 * m + 8, x = X(u), yy = GY + (m % 2 ? 5 : 13);
            o += '<g fill="' + SETS[region(u)][1] + '" stroke="' + lineOf(SETS[region(u)][1]) + '" stroke-width="' + f(lw(1.6)) + '"><ellipse cx="' + f(x - 3) + '" cy="' + yy + '" rx="3" ry="4.6"/><ellipse cx="' + f(x + 3.4) + '" cy="' + yy + '" rx="3" ry="4.6"/></g>';
        }
        return o;
    }
    /* the two big palms of the farm: where they stand, which one, how tall, how far they lean; then the room each needs to the right and to the left of its foot on the screen (measured, plus a margin of 12) */
    var NEAR = [[2175, 1, 330, -16, 72, 108], [2425, 2, 320, 14, 105, 77]], NY0 = 206, NH = 484;
    function nearIn(n) {
        return function (X) {
            var p = NEAR[n];
            return palm(X(p[0]), GY - 6, 1.06, { h: p[2], lean: p[3], dates: true, ds: 1.25, fs: 1.25, tw: 19, seed: p[1] * 11, ph: p[1] });
        };
    }
    /* a slow sway of a palm round its foot, in degrees; 0 while it is out of sight */
    function swayOf(L, cam, t) {
        if (cam < 1850)
            return 0;
        var a = L.amp * Math.sin(TAU * t / L.per + L.ph) * Math.min(1, (cam - 1850) / 200);
        return Math.round(a * 50) / 50;
    }
    function fgIn(X, lo, hi, w) {
        var o = '';
        for (var i = Math.floor(lo / 170) - 1; i <= Math.ceil(hi / 170) + 1; i++) {
            var u = i * 170 + rnd(i + 2) * 70, x = X(u), r = region(u);
            if (x < -60 || x > w + 60 || (u > 2080 && u < 2480))
                continue;
            var y = 800 + rnd(i + 8) * 30;
            if (r === 3)
                o += tuft(x, y, 1.3, C.frond3, C.frond);
            else if (r === 0)
                o += tuft(x, y, 1.0, '#E7CE8A', '#D0B068');
            else if (r === 1)
                o += tuft(x, y, 1.1, C.frond, C.frond3);
            else
                o += tuft(x, y, 1.1, '#C9A15A', '#B8883C');
        }
        return o;
    }
    function basketsIn(X) {
        return '<g id="spl-b0" transform="translate(' + f(X(2212)) + ' 812)">' + basketIn(0) + '</g><g id="spl-b1" transform="translate(' + f(X(2388)) + ' 812)">' + basketIn(0) + '</g>';
    }
    function sparklesIn() {
        var o = '';
        for (var i = 0; i < 9; i++) {
            var sx = 40 + rnd(i + 11) * 310, sy = 250 + rnd(i + 21) * 260, s = 5 + rnd(i) * 5;
            o += '<g id="spl-sp' + i + '" opacity="0">' + K.sparkle(sx, sy, s) + '</g>';
        }
        return o;
    }
    function titleIn() {
        var txt = function (dx, dy, fill, stroke, sw, po) { return '<text x="' + dx + '" y="' + dy + '" text-anchor="middle" direction="rtl" font-family="Marhey" font-weight="700" font-size="104" fill="' + fill + '" stroke="' + (stroke || 'none') + '" stroke-width="' + (sw || 0) + '" stroke-linejoin="round"' + (po ? ' paint-order="stroke"' : '') + '>فيّاض</text>'; };
        return '<defs><radialGradient id="spl-tgl"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
            '<g id="spl-tg" transform="translate(195 222) scale(.92)" opacity="0" style="display:none"><ellipse cx="0" cy="-34" rx="210" ry="96" fill="url(#spl-tgl)"/>' +
            txt(5, 7, P.ink2, INK, 16, true) + txt(0, 0, P.gold, INK, 16, true) + txt(0, -2, '#FFE79A', 'none', 0, false) + '</g>';
    }
    /* what is in the strips, from the back to the front */
    var PLACED = ['spl-cl'].concat(ANIME ? ['spl-hc'] : [], ['spl-fr', 'spl-md', 'spl-gr', 'spl-pr', 'spl-n0', 'spl-n1', 'spl-fg', 'spl-bk']);
    function sunIn() {
        if (ANIME)
            return '<defs><radialGradient id="spl-sw" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset=".55" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><circle id="spl-s3" r="0"/><circle id="spl-s4" r="0" fill="url(#spl-sw)"/>';
        return '<circle id="spl-s1" r="0"/><circle id="spl-s2" r="0"/><circle id="spl-s3" r="0" stroke="' + INK + '" stroke-width="3"/><circle id="spl-s4" r="0" fill="#fff" opacity=".35"/>';
    }
    /* the parts that are drawn again every frame sit in small pictures of their own, so that as little as possible has to be painted again */
    var CBX = { x: 30, y: 376, w: 344, h: 340 };
    function liveSvg(id, x, y, w, h) {
        return '<svg class="spl-s" id="' + id + '" xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="' + x + ' ' + y + ' ' + w + ' ' + h + '" style="left:' + x + 'px;top:' + y + 'px"></svg>';
    }
    function buildHTML() {
        LAY = {};
        var o = '<div class="spl-sky"></div>' + (ANIME ? '<div class="spl-zen spl-zj" id="spl-zj"></div><div class="spl-zen spl-za" id="spl-za"></div><div class="spl-zen spl-zn" id="spl-zn"></div><div class="spl-zen spl-zf" id="spl-zf"></div>' : '') + layer('spl-cl', 0.2, 100, 230, null, cloudsIn);
        LAY['spl-cl'].drift = -4;
        o += '<svg class="spl-l" id="spl-ry" xmlns="http://www.w3.org/2000/svg" width="1040" height="1040" viewBox="-520 -520 1040 1040" style="top:0;display:none">' + (ANIME ? '<defs><radialGradient id="spl-rg" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="520"><stop offset="0" stop-color="#fff6c9" stop-opacity=".95"/><stop offset=".45" stop-color="#fff2bd" stop-opacity=".4"/><stop offset="1" stop-color="#fff2bd" stop-opacity="0"/></radialGradient></defs>' : '') + '<path d="' + raysPath() + '" fill="' + (ANIME ? 'url(#spl-rg)' : '#fff6c9') + '"/></svg>';
        if (ANIME)
            o += '<div class="spl-l spl-bloom" id="spl-bl"></div>';
        o += '<svg class="spl-l" id="spl-sun" xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="-150 -150 300 300" style="top:0">' + sunIn() + '</svg>';
        if (ANIME)
            o += layer('spl-hc', 0.3, 150, 380, null, bankIn) + birdsIn();
        o += layer('spl-fr', 0.45, 316, 300, null, farIn) + '<div class="spl-haze"></div>';
        o += layer('spl-md', 0.75, 296, 360, null, midIn) + (ANIME ? '<div class="spl-mist"></div>' : '');
        o += layer('spl-gr', 1, 588, 256, null, groundIn) + (ANIME ? '<div class="spl-gsh"></div>' : '');
        o += '<div class="spl-pw" style="left:330px;top:660px;width:100px;height:30px">' + layer('spl-pr', 1, 660, 30, [280, 2310], printsIn, { top: 0, ox: 330 }) + '</div>';
        for (var ni = 0; ni < NEAR.length; ni++) {
            var np = NEAR[ni];
            o += layer('spl-n' + ni, 1, NY0, NH, [np[0] - np[4], np[0] + np[5]], nearIn(ni));
            LAY['spl-n' + ni].sway = true;
            LAY['spl-n' + ni].org = np[5] + 'px ' + (GY - 6 - NY0) + 'px';
            LAY['spl-n' + ni].amp = 0.7;
            LAY['spl-n' + ni].per = 3.3 + ni * 0.7;
            LAY['spl-n' + ni].ph = ni * 2.1;
        }
        if (ANIME)
            o += '<div class="spl-cg"></div>';
        o += liveSvg('spl-wb', -MARGIN, 600, W + 2 * MARGIN, 244) + liveSvg('spl-dt', -MARGIN, 380, W + 2 * MARGIN, 400) + liveSvg('spl-cm', CBX.x, CBX.y, CBX.w, CBX.h) + liveSvg('spl-wf', -MARGIN, 600, W + 2 * MARGIN, 244);
        o += layer('spl-fg', 1.25, 740, 104, null, fgIn);
        o += layer('spl-bk', 1.25, 690, 150, [2112, 2488], basketsIn) + '<div class="spl-vig"></div><div class="spl-dim"></div>' + (ANIME ? lifeIn() : '');
        o += '<svg class="spl-s" id="spl-sp" xmlns="http://www.w3.org/2000/svg" width="390" height="300" viewBox="0 230 390 300" style="top:230px">' + sparklesIn() + '</svg>';
        o += '<svg class="spl-s" id="spl-tt" xmlns="http://www.w3.org/2000/svg" width="390" height="230" viewBox="0 90 390 230" style="top:90px">' + titleIn() + '</svg>';
        return o;
    }
    /* ---------- what is redrawn every frame: the camel, the water, the dates ---------- */
    var XFU = 70;
    function sinkFor(st, cam) { return st >= 11 ? lerp(22, 2, sm((cam - 157) / 187)) : K.sinkOf(st, K.CHARS.camel.anchors); }
    function camState(cam, t) {
        var st = stateAt(cam), idx = 12 - st;
        return { st: st, idx: idx, sink: sinkFor(st, cam), moving: cam < UEND - 0.5 && t > T0 };
    }
    function drawCamel(st, cam, t, moving) {
        var dy = st >= 11 ? sinkFor(st, cam) - K.sinkOf(st, K.CHARS.camel.anchors) : 0;
        return K.pet('camel', st, { walk: moving, ph: cam / 165, wt: t, noWater: true, dy: dy });
    }
    /* at the border of two moods the old drawing melts away over the new one (the new one is under it, so nothing is ever see-through) */
    function camelSvg(cs, cam, t) {
        var body = drawCamel(cs.st, cam, t, cs.moving);
        var e = cs.idx > 0 ? clamp((cam - STARTS[cs.idx]) / XFU, 0, 1) : 1;
        if (e < 1)
            body += '<g opacity="' + f(1 - sm(e)) + '">' + drawCamel(cs.st + 1, cam, t, cs.moving) + '</g>';
        return '<g transform="translate(' + CTX + ' ' + f(CTY) + ') scale(' + CS + ')">' + body + '</g>';
    }
    /* the sea behind and in front of her in the first mood; the water is gone from the picture once she has left the coast */
    function waterBack(cam, t, sink) {
        var xs = X0 + (cam - 250);
        if (xs > W + MARGIN)
            return '';
        var x1 = Math.max(xs, -MARGIN), wy = lerp(661, 622, clamp((sink - 2) / 20, 0, 1)), yt = GTOP + 22, yb = wy + 16;
        var sl = 38, sb = sl * (yb - yt) / (H - yt);
        var o = '<path d="M' + f(x1) + ',' + yt + ' H' + (W + MARGIN) + ' V' + f(yb) + ' H' + f(x1 - sb) + ' Z" fill="' + C.sea2 + '"/>' + ln('M' + f(x1) + ',' + yt + ' H' + (W + MARGIN), INK, 2.6);
        if (xs > -MARGIN)
            o += '<path d="M' + f(xs) + ',' + yt + ' L' + f(xs - sb) + ',' + f(yb) + '" fill="none" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/>';
        for (var i = 0; i < 10; i++) {
            var bx = X0 + (cam - (i * 83 + 10)) * 0.9 + Math.sin(t * 1.3 + i) * 4;
            if (bx > x1 + 8 && bx < W + MARGIN)
                o += ln('M' + f(bx) + ',' + f(yt + 10 + (i % 3) * 8) + ' q6,-4 12,0 q6,4 12,0', '#fff', 2.2);
        }
        return o;
    }
    function waterFront(cam, t, sink) {
        var xs = X0 + (cam - 250);
        if (xs > W + MARGIN)
            return '';
        var x1 = Math.max(xs, -MARGIN), wy = lerp(661, 622, clamp((sink - 2) / 20, 0, 1)), ph = t * 2.3;
        var top = 'M' + f(x1) + ',' + f(wy);
        for (var x = x1; x < W + MARGIN + 26; x += 26)
            top += ' q6.5,' + f(-6 + Math.sin(ph + x * 0.05) * 2.6) + ' 13,0 t13,0';
        var sl = 38, sx = function (y) { return sl * (y - GTOP - 22) / (H - GTOP - 22); };
        var o = '<path d="' + top + ' V' + H + ' H' + f(x1 - sx(H) + sx(wy)) + ' Z" fill="' + C.water + '"/>';
        if (ANIME)
            o += '<defs><linearGradient id="spl-wgr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".45" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#0E2C72" stop-opacity=".3"/></linearGradient></defs><path d="' + top + ' V' + H + ' H' + f(x1 - sx(H) + sx(wy)) + ' Z" fill="url(#spl-wgr)"/>';
        var band = 'M' + f(x1 - sx(wy + 34) + sx(wy)) + ',' + f(wy + 34) + ' q13,-6 26,0';
        for (var x2 = x1; x2 < W + MARGIN + 60; x2 += 26)
            band += ' t26,0';
        o += '<path d="' + band + ' V' + H + ' H' + f(x1 - sx(H) + sx(wy)) + ' Z" fill="' + C.water2 + '" opacity=".85"/>';
        o += '<path d="' + top + '" fill="none" stroke="' + lineOf(C.water) + '" stroke-width="' + f(lw(3)) + '" stroke-linecap="round"/><path d="' + top + '" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="14 18" transform="translate(0 6)" opacity=".9"/>';
        if (xs > -MARGIN)
            o += '<path d="M' + f(xs) + ',' + f(wy) + ' L' + f(xs - sx(H) + sx(wy)) + ',' + H + '" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".9"/>';
        for (var i = 0; i < 9; i++) {
            var bx = X0 + (cam - (i * 77 + 20)) + Math.sin(t * 1.4 + i) * 5;
            if (bx > x1 + 6 && bx < W + MARGIN)
                o += ln('M' + f(bx) + ',' + f(wy + 60 + rnd(i) * 110) + ' q10,-6 20,0', '#fff', 3);
        }
        return o;
    }
    /* the dates that fall from the palms into the two baskets, one every fifth of a second once the camel is at the farm */
    function datesAt(cam, t) {
        var landed = 0, fall = [];
        if (cam > 2000)
            for (var i = 0; i < 16; i++) {
                var a = t - (FALL0 + i * 0.21);
                if (a < 0)
                    continue;
                var y0 = 392 + rnd(i) * 40, gy = 752, dur = Math.sqrt(2 * (gy - y0) / 900);
                if (a > dur) {
                    landed++;
                    continue;
                }
                fall.push({ b: i % 2, dx: (rnd(i + 40) - 0.5) * 60, y: y0 + 450 * a * a, r: a * 200, c: [C.d1, C.d2, C.d3][i % 3] });
            }
        return { landed: landed, fall: fall };
    }
    function fallingDates(cam, dates) {
        var o = '', bk = [2212, 2388];
        dates.fall.forEach(function (d) {
            var bx = X0 + (cam - bk[d.b]) * 1.25 + d.dx;
            o += '<ellipse cx="' + f(bx) + '" cy="' + f(d.y) + '" rx="6.4" ry="8.2" fill="' + d.c + '" stroke="' + lineOf(d.c) + '" stroke-width="' + f(lw(2)) + '" transform="rotate(' + f(d.r) + ' ' + f(bx) + ' ' + f(d.y) + ')"/><circle cx="' + f(bx - 2) + '" cy="' + f(d.y - 3) + '" r="1.5" fill="#fff" opacity=".75"/>';
        });
        return o;
    }
    /* the life ring that flies off the camel when she climbs out of the water */
    function ringMarkup(cam) {
        if (!(cam > 175 && cam < 290))
            return '';
        var p = (cam - 175) / 115, rx = 227 + 52 * p, ry = 612 - 170 * sm(p) + Math.sin(p * 3) * 6;
        return '<g transform="rotate(' + f(p * 300) + ' ' + f(rx) + ' ' + f(ry) + ')" opacity="' + f(1 - p * p) + '">' + K.ring(rx, ry, 26, 26, 'full') + '</g>';
    }
    /* ---------- the player ---------- */
    var S = { on: false, hold: false, starting: false, t: 0, last: 0, raf: 0, wd: 0, ema: 16, frames: 0, lite: false, liveGap: 0, lvl: 0, liveT: -9, sky: '', q: 1, s: 1, landed: -1, el: {}, ok: 0, err: 0, cam: 0, st: 12, idx: 0 };
    function place(L, cam, t) {
        var x = X0 + (cam - L.hi) * L.k - L.ox + (L.drift ? L.drift * t : 0), a = L.sway ? swayOf(L, cam, t) : 0;
        x = Math.round(x * S.q) / S.q;
        if (x !== L.px || a !== L.pa) {
            L.px = x;
            L.pa = a;
            L.el.style.transform = 'translate3d(' + x + 'px,0,0)' + (a ? ' rotate(' + a + 'deg)' : '');
        }
    }
    function setAt(el, a, v) { if (el) el.setAttribute(a, v); }
    function render(t, force) {
        var E = S.el, cam = camAt(t), cs = camState(cam, t), i;
        var sky = skyAt(cam);
        if (sky !== S.sky) {
            S.sky = sky;
            host.style.backgroundColor = sky;
        }
        if (ANIME) {
            var zs = skyShares(cam), zk = '';
            for (i = 0; i < 4; i++)
                zk += f(zs[i] * 100) + ',';
            if (zk !== S.zk) {
                S.zk = zk;
                for (i = 0; i < 4; i++)
                    E.zen[i].style.opacity = f(zs[i]);
            }
        }
        for (i = 0; i < PLACED.length; i++)
            place(LAY[PLACED[i]], cam, t);
        /* the sun, its rays, the farm clouds that give way to them */
        var sn = sunAt(cam), rays = sm((cam - 1900) / 380);
        E.sun.style.transform = 'translate3d(' + f(sn.x - 150) + 'px,' + f(sn.y - 150) + 'px,0)';
        if (ANIME) {
            E.bl.style.transform = 'translate3d(' + f(sn.x - 380) + 'px,' + f(sn.y - 380) + 'px,0) scale(' + f(sn.r * 7.6 / 760) + ')';
            setAt(E.s3, 'r', f(sn.r));
            setAt(E.s3, 'fill', sn.c);
            setAt(E.s4, 'r', f(sn.r));
        }
        else {
            setAt(E.s1, 'r', f(sn.r * 1.42));
            setAt(E.s1, 'fill', sn.c);
            setAt(E.s1, 'opacity', '.22');
            setAt(E.s2, 'r', f(sn.r * 1.2));
            setAt(E.s2, 'fill', sn.c);
            setAt(E.s2, 'opacity', '.3');
            setAt(E.s3, 'r', f(sn.r));
            setAt(E.s3, 'fill', sn.c);
            setAt(E.s4, 'cx', f(-sn.r * 0.28));
            setAt(E.s4, 'cy', f(-sn.r * 0.3));
            setAt(E.s4, 'r', f(sn.r * 0.34));
        }
        if (rays > 0.02) {
            E.ry.style.display = 'block';
            E.ry.style.opacity = f(0.55 * rays);
            E.ry.style.transform = 'translate3d(' + f(sn.x - 520) + 'px,' + f(sn.y - 520) + 'px,0) rotate(' + f(t * 0.12 * 180 / Math.PI) + 'deg)';
        }
        else
            E.ry.style.display = 'none';
        if (ANIME)
            animeLife(t, cam, sn);
        var fo = f(clamp(1 - rays / 0.1, 0, 1));
        if (fo !== S.fo) {
            S.fo = fo;
            E.fc.style.opacity = fo;
        }
        /* the camel, the water and the dates */
        var dates = datesAt(cam, t);
        if (force || t - S.liveT >= S.liveGap || t < S.liveT) {
            S.liveT = t;
            E.cm.innerHTML = camelSvg(cs, cam, t) + ringMarkup(cam);
            if (cam < 420) {
                E.wb.innerHTML = waterBack(cam, t, cs.sink);
                E.wf.innerHTML = waterFront(cam, t, cs.sink);
                S.wet = true;
            }
            else if (S.wet || force) {
                E.wb.innerHTML = '';
                E.wf.innerHTML = '';
                S.wet = false;
            }
            if (dates.fall.length || S.fell || force) {
                E.dt.innerHTML = fallingDates(cam, dates);
                S.fell = dates.fall.length > 0;
            }
        }
        if (dates.landed !== S.landed) {
            S.landed = dates.landed;
            var bi = basketIn(dates.landed * 0.9);
            E.b0.innerHTML = bi;
            E.b1.innerHTML = bi;
        }
        /* the title of the app, from a little before the camel stops: it rises into its place and fades in */
        var s0 = T_END - 1.4, p = clamp((t - s0) / 0.9, 0, 1);
        if (p > 0) {
            var e3 = 1 - Math.pow(1 - p, 3);
            E.tg.style.display = '';
            E.tg.setAttribute('opacity', f(sm(clamp(p * 1.4, 0, 1))));
            E.tg.setAttribute('transform', 'translate(195 ' + f(222 + (1 - e3) * 16) + ') scale(' + f(0.92 + 0.08 * e3) + ')');
        }
        else
            E.tg.style.display = 'none';
        if (cam > 2200) {
            var fade = sm((cam - 2200) / 100);
            for (i = 0; i < 9; i++)
                setAt(E.sp[i], 'opacity', f((0.5 + 0.5 * Math.sin(t * 2 + i * 1.7)) * fade));
            S.spOn = true;
        }
        else if (S.spOn) {
            for (i = 0; i < 9; i++)
                setAt(E.sp[i], 'opacity', '0');
            S.spOn = false;
        }
        E.st.style.opacity = t < 0.5 ? f(sm(t / 0.5)) : '1';
        S.cam = cam;
        S.st = cs.st;
        S.idx = cs.idx;
    }
    function bind() {
        var E = S.el = {}, i;
        E.st = D0.getElementById('spl-st');
        E.sun = D0.getElementById('spl-sun');
        E.ry = D0.getElementById('spl-ry');
        E.zen = ANIME ? [D0.getElementById('spl-zj'), D0.getElementById('spl-za'), D0.getElementById('spl-zn'), D0.getElementById('spl-zf')] : null;
        E.bl = D0.getElementById('spl-bl');
        if (ANIME) {
            E.pt = [];
            E.bd = [];
            E.bp = [];
            E.lk = D0.getElementById('spl-lk');
            E.ak = D0.getElementById('spl-ak');
            for (i = 0; i < NPT; i++)
                E.pt.push(D0.getElementById('spl-pt' + i));
            for (i = 0; i < NBD; i++) {
                E.bd.push(D0.getElementById('spl-bd' + i));
                E.bp.push(D0.getElementById('spl-bp' + i));
            }
        }
        E.s1 = D0.getElementById('spl-s1');
        E.s2 = D0.getElementById('spl-s2');
        E.s3 = D0.getElementById('spl-s3');
        E.s4 = D0.getElementById('spl-s4');
        E.fc = D0.getElementById('spl-fc');
        E.wb = D0.getElementById('spl-wb');
        E.dt = D0.getElementById('spl-dt');
        E.cm = D0.getElementById('spl-cm');
        E.wf = D0.getElementById('spl-wf');
        E.b0 = D0.getElementById('spl-b0');
        E.b1 = D0.getElementById('spl-b1');
        E.tg = D0.getElementById('spl-tg');
        E.sp = [];
        for (i = 0; i < 9; i++)
            E.sp.push(D0.getElementById('spl-sp' + i));
        for (var id in LAY) {
            LAY[id].el = D0.getElementById(id);
            if (LAY[id].org && LAY[id].el)
                LAY[id].el.style.transformOrigin = LAY[id].org;
        }
    }
    function layout() {
        var vw = WIN.innerWidth || D0.documentElement.clientWidth, vh = WIN.innerHeight || D0.documentElement.clientHeight;
        S.vw = vw;
        S.vh = vh;
        S.s = Math.min(vw / W, vh / H);
        S.q = S.s * (WIN.devicePixelRatio || 1);
        if (S.el.st)
            S.el.st.style.transform = 'translateX(-50%) scale(' + S.s.toFixed(5) + ')';
        for (var id in LAY)
            LAY[id].px = null;
    }
    function fits() {
        var vw = WIN.innerWidth || D0.documentElement.clientWidth, vh = WIN.innerHeight || D0.documentElement.clientHeight, s = Math.min(vw / W, vh / H);
        return vw <= vh && vw / s <= W + 2 * MARGIN;
    }
    function tick(ts) {
        if (!S.on)
            return;
        S.raf = WIN.requestAnimationFrame(tick);
        if (S.hold)
            return;
        if (!S.last)
            S.last = ts;
        var dt = ts - S.last;
        S.last = ts;
        if (dt < 0)
            dt = 0;
        if (dt > 100)
            dt = 100;
        if (D0.hidden)
            return;
        S.frames++;
        if (S.frames > 12)
            S.ema += (dt - S.ema) * 0.1;
        if (S.frames > 42) {
            if (S.ema > 45 && S.lvl < 2) {
                S.lvl = 2;
                S.lite = true;
                S.liveGap = 0.1;
            }
            else if (S.ema > 28 && S.lvl < 1) {
                S.lvl = 1;
                S.lite = true;
                S.liveGap = 0.05;
            }
            if (S.lite && host && !S.liteSet) {
                S.liteSet = true;
                host.classList.add('spl-lite');
            }
        }
        S.t += dt / 1000;
        if (S.t > DUR + 0.2) {
            end(false);
            return;
        }
        try {
            render(S.t, false);
        }
        catch (e) {
            S.err++;
            end(true);
        }
    }
    function arm() {
        if (S.wd)
            WIN.clearTimeout(S.wd);
        S.wd = WIN.setTimeout(function () { end(false); }, (DUR + 8) * 1000);
    }
    function disarm() {
        if (S.wd)
            WIN.clearTimeout(S.wd);
        S.wd = 0;
    }
    function begin(o) {
        if (S.on || !host)
            return;
        S.starting = false;
        S.on = true;
        S.hold = !!o.hold;
        S.t = 0;
        S.last = 0;
        S.frames = 0;
        S.landed = -1;
        S.liveT = -9;
        S.wet = false;
        S.fell = false;
        S.sky = '';
        S.fo = null;
        S.spOn = false;
        S.zk = '';
        S.bdOn = false;
        S.lkOn = false;
        S.liteSet = false;
        if (S.lite && host) {
            host.classList.add('spl-lite');
            S.liteSet = true;
        }
        try {
            render(0, true);
        }
        catch (e) {
            S.err++;
            end(true);
            return;
        }
        if (!S.hold)
            arm();
        S.raf = WIN.requestAnimationFrame(tick);
    }
    function onKey(e) { if (e && (e.key === 'Escape' || e.keyCode === 27))
        end(false); }
    /* the phone's back key asks the page (window.spBack, wrapped by several modules, each handing on to the one before); while the film plays the key ends the film and nothing else */
    var prevBack, backOn = false;
    function filmBack() {
        if (S.on || S.starting) {
            end(false);
            return true;
        }
        return typeof prevBack === 'function' ? prevBack.apply(this, arguments) : false;
    }
    function onTap() { if (S.t > 0.7 || !S.on)
        end(false); }
    function end(quick) {
        if (!S.on && !S.starting)
            return false;
        var h = host;
        S.on = false;
        S.starting = false;
        if (backOn && WIN.spBack === filmBack) {
            if (prevBack === undefined)
                delete WIN.spBack;
            else
                WIN.spBack = prevBack;
        }
        backOn = false;
        if (S.raf)
            WIN.cancelAnimationFrame(S.raf);
        if (S.wd)
            WIN.clearTimeout(S.wd);
        S.raf = 0;
        S.wd = 0;
        WIN.removeEventListener('resize', layout);
        D0.removeEventListener('keydown', onKey, true);
        host = null;
        if (!h) {
            D0.documentElement.removeAttribute(ATTR);
            return true;
        }
        if (quick || reduced()) {
            if (h.parentNode)
                h.parentNode.removeChild(h);
            D0.documentElement.removeAttribute(ATTR);
        }
        else {
            h.className = 'spl-out';
            WIN.setTimeout(function () {
                if (h.parentNode)
                    h.parentNode.removeChild(h);
                if (!host)
                    D0.documentElement.removeAttribute(ATTR);
            }, 520);
        }
        return true;
    }
    function start(o) {
        o = o || {};
        if (S.on || S.starting)
            return false;
        if (!o.force) {
            var nomo = false;
            try {
                nomo = D0.body.classList.contains('nomo') || (typeof D === 'object' && D && D.mo === 0);
            }
            catch (e) { }
            if (nomo || reduced() || !fits() || (WIN.WEB && WIN.WEB.gated === true)) {
                drop();
                return false;
            }
        }
        if (!host) {
            host = D0.createElement('div');
            host.id = 'spl';
            host.setAttribute('role', 'presentation');
            D0.body.insertBefore(host, D0.body.firstChild);
        }
        D0.documentElement.setAttribute(ATTR, '1');
        host.setAttribute('data-ok', '1');
        host.className = ANIME ? 'spl-an' : '';
        host.innerHTML = '<div class="spl-st" id="spl-st" aria-hidden="true">' + buildHTML() + '</div><button class="spl-skip" type="button" aria-label="تخطي الافتتاح">تخطي</button>';
        host.addEventListener('click', onTap);
        D0.addEventListener('keydown', onKey, true);
        WIN.addEventListener('resize', layout);
        prevBack = WIN.spBack;
        WIN.spBack = filmBack;
        backOn = true;
        bind();
        layout();
        if (!o.force && getMode() === 'd')
            lsSet(KEYD, today());
        S.starting = true;
        /* the face of the title is only needed at the end of the film; asking for it now means it is there in time */
        try {
            if (D0.fonts && D0.fonts.load)
                D0.fonts.load('700 104px Marhey', 'فيّاض');
        }
        catch (e) { }
        begin(o);
        return true;
    }
    function state() { return { on: S.on, starting: S.starting, t: S.t, cam: S.cam, st: S.st, idx: S.idx, lite: S.lite, err: S.err, hold: S.hold, mode: getMode(), ema: S.ema, frames: S.frames }; }
    SPL.play = function (o) { o = o || {}; return start({ force: true, hold: !!o.hold }); };
    SPL.skip = function () { return end(false); };
    SPL.at = function (t) { if (!S.on)
        return false; S.hold = true; disarm(); S.t = t; render(t, true); return true; };
    SPL.hold = function (v) { S.hold = v !== false; if (S.hold)
        disarm();
    else {
        S.last = 0;
        if (S.on)
            arm();
    } return S.hold; };
    SPL.state = state;
    SPL.DUR = DUR;
    SPL.T_END = T_END;
    SPL.t = { camAt: camAt, stateAt: stateAt, idxAt: idxAt, STARTS: STARTS, UEND: UEND, V: V, T0: T0, FALL0: FALL0, W: W, H: H, X0: X0, MARGIN: MARGIN, skyAt: skyAt, sunAt: sunAt, datesAt: datesAt, html: buildHTML, lay: function () { return LAY; }, camel: camelSvg, ring: ringMarkup, waterB: waterBack, waterF: waterFront, fall: fallingDates, camState: camState, fits: fits, props: { palm: palm, hut: hut, tower: tower, najdi: najdi, acacia: acacia, juniper: juniper, dhow: dhow, basketIn: basketIn, tuft: tuft, cloudP: cloudP, dateCluster: dateCluster, ridge: ridge, mix: mix, sm: sm, rnd: rnd } };
    /* the film starts when the page has built itself (the head script has already hidden the app behind the static sky and sand if the film is wanted) */
    if (host) {
        if (!D0.documentElement.hasAttribute(ATTR))
            drop();
        else {
            host.setAttribute('data-ok', '1');
            if (D0.readyState === 'loading')
                D0.addEventListener('DOMContentLoaded', function () { start({}); });
            else
                start({});
        }
    }
})(typeof window !== 'undefined' ? window : globalThis);
