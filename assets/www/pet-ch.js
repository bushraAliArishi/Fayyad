/* pet-ch.js: the pet's characters. Each one draws itself with the engine in pet-art.js (soft 3D: smooth shapes, light and shadow) and tells the
   engine where its head, hat, belly and top are (g.A) so the faces and the props of the eight moods fit every character. */
(function (W) {
  'use strict';
  var PET = (typeof require === 'function' && typeof module !== 'undefined' && module.exports) ? require('./pet-art.js') : W.PET;
  function f(x) { return Math.round(x * 10) / 10; }

  /* ---------- the camel: one soft body from the head to the tail, a Sadu blanket over the hump, short round legs ---------- */
  function leg(g, cx, far, y0) {
    var d = 'M' + (cx - 9) + ' ' + y0 + ' C' + (cx - 8.6) + ' ' + (y0 + 12) + ' ' + (cx - 6.8) + ' 158 ' + (cx - 7.2) + ' 163 Q' + (cx - 7.6) + ' 171.4 ' + cx + ' 171.4 Q' + (cx + 7.6) + ' 171.4 ' + (cx + 7.2) + ' 163 C' + (cx + 6.8) + ' 158 ' + (cx + 8.6) + ' ' + (y0 + 12) + ' ' + (cx + 9) + ' ' + y0 + 'Z';
    return g.part('l' + cx, d, far ? 'sandd' : 'sand', { hx: cx - 3, hy: 150, hrx: 3.4, hry: 9, hrot: 8, ha: far ? .35 : .6 }) +
      g.e(cx, 168.6, 7.6, 3.4, 'pad');
  }
  function earPath(g, name, x, y, rot, droop) {
    var r = rot + droop;
    return '<g class="pt-ear" style="animation-delay:' + (x > 60 ? 0 : 1.4) + 's"><g transform="rotate(' + f(r) + ' ' + x + ' ' + (y + 8) + ')">' +
      g.part(name, 'M' + (x - 7.5) + ' ' + (y + 7) + ' C' + (x - 11) + ' ' + (y - 2) + ' ' + (x - 6) + ' ' + (y - 11) + ' ' + x + ' ' + (y - 11) + ' C' + (x + 6) + ' ' + (y - 11) + ' ' + (x + 11) + ' ' + (y - 2) + ' ' + (x + 7.5) + ' ' + (y + 7) + 'Z', 'sand',
        { hx: x - 3, hy: y - 4, hrx: 3, hry: 6, ha: .5 }) +
      g.e(x, y - .5, 3.8, 6.2, 'pink', ' opacity=".85"') + '</g></g>';
  }
  PET.add({ id: 'camel', name: 'جمل', cat: 'animal', reg: 'n', lash: true, draw: function (g, m) {
    var fat = m.fat, drp = m.droop || 0, hy = 98 - 40 * fat, o = '', k = .94 + .08 * fat, hr = -drp * 8;
    g.A = { hat: { x: 58, y: 45, s: .95 }, sweat: { x: 90, y: 54 }, top: hy, cx: 140, belly: { x: 92, y: 141 }, fx: 112, fw: 68, ring: { cx: 118, cy: 144, rx: 52, ry: 12 } };
    /* tail */
    o += '<g class="pt-tail"><path d="M176 122 C186 126 190 134 188 144" fill="none" stroke="' + g.url('mbrown') + '" stroke-width="5" stroke-linecap="round"/>' + g.e(188, 148, 5.6, 8, 'brown', ' transform="rotate(-8 188 148)"') + '</g>';
    /* legs: far pair, then near pair (the body overlaps their tops) */
    o += leg(g, 104, 1, 134) + leg(g, 160, 1, 130) + leg(g, 86, 0, 136) + leg(g, 140, 0, 134);
    o += g.ao(112, 152, 34, 7, 0, .5) + g.ao(150, 150, 28, 6, 0, .45);
    o += g.half('b');
    /* body + neck in one piece */
    var bd = 'M43 96 C43 112 51 125 61 133 C66 146 80 153 108 153 C142 154 171 150 180 134 C188 120 182 103 164 99 C148 95 128 96 112 100 C104 102 98 99 94 92 L60 88Z';
    o += '<g transform="translate(120 153) scale(' + f(k) + ') translate(-120 -153)">';
    o += g.part('bd', bd, 'sand', { hx: 70, hy: 108, hrx: 16, hry: 7, hrot: -40, ha: .7,
      inner: g.cf(114, 152, 40, 11, .9) + g.ao(60, 100, 16, 8, 0, .35) + g.sp(150, 108, 24, 6, -8, .35) });
    /* the blanket over the hump (its top is the hump: higher = more savings) */
    var bl = 'M102 130 C97 ' + f(hy + 28) + ' 108 ' + f(hy + 1) + ' 133 ' + f(hy + 1) + ' C158 ' + f(hy + 1) + ' 169 ' + f(hy + 28) + ' 164 130 L156 139 L150 130 L144 139 L138 130 L132 139 L126 130 L120 139 L114 130 L108 139Z';
    o += '<g transform="rotate(' + f(drp * 5) + ' 134 110)">' + g.part('bl', bl, 'lav', { hx: 122, hy: hy + 14, hrx: 9, hry: 14, hrot: -18, ha: .45, bounce: false,
      inner:  '<path d="M102 130 L164 130" stroke="#F3C44F" stroke-width="3.6" stroke-linecap="round"/><path d="M108 124 L158 124" stroke="#FFF0B8" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>' + [0, 1, 2, 3, 4].map(function (i) { return '<path d="M' + (111 + i * 11) + ' 117 l3 3.4 l-3 3.4 l-3 -3.4Z" fill="' + g.url('m' + g.dm(i)) + '"/>'; }).join('') }) +
      '<path d="M133 ' + f(hy + 16) + ' l6 7 l-6 7 l-6 -7Z" fill="' + g.url('mgold') + '"/></g>';
    o += '</g>';
    o += g.half('f');
    /* head (with its ears, forelock, muzzle and face), tilted when she is down */
    o += '<g transform="rotate(' + f(hr) + ' 66 104)">';
    o += earPath(g, 'e1', 37, 55, -24, drp * -38) + earPath(g, 'e2', 79, 53, 22, drp * 38);
    var hd = 'M27 78 C25 56 42 43 60 43 C80 43 92 58 90 78 C88 97 76 107 58 107 C40 107 29 97 27 78Z';
    o += g.part('hd', hd, 'sand', { hx: 42, hy: 56, hrx: 11, hry: 6, hrot: -35, ha: .75, inner: g.ao(82, 96, 18, 9, 0, .3) });
    o += g.part('mz', 'M30 92 C30 82 42 78 52 79 C64 80 72 86 70 96 C68 106 54 109 44 106 C34 103 30 99 30 92Z', 'cream', { hx: 42, hy: 86, hrx: 7, hry: 3.4, ha: .8 });
    o += '<ellipse cx="38" cy="90" rx="1.6" ry="1.2" fill="#8F6A58" opacity=".8"/><ellipse cx="48" cy="88.6" rx="1.5" ry="1.1" fill="#8F6A58" opacity=".8"/>';
    o += '<path d="M54 46 C47 36 59 31 60 40 C64 33 74 38 67 46Z" fill="' + g.url('mbrown') + '"/>';
    o += g.face({ x: 58, y: 70, s: 1, t: -.4, lash: true, my: 20 });
    o += '</g>';
    return o;
  } });

  /* ---------- the Arabian oryx (المها): white, with dark horns, a tan muzzle and tan socks, a lavender Sadu collar ---------- */
  function oleg(g, cx, far, y0) {
    var d = 'M' + (cx - 9) + ' ' + y0 + ' C' + (cx - 8.6) + ' ' + (y0 + 12) + ' ' + (cx - 6.8) + ' 158 ' + (cx - 7.2) + ' 163 Q' + (cx - 7.6) + ' 171.4 ' + cx + ' 171.4 Q' + (cx + 7.6) + ' 171.4 ' + (cx + 7.2) + ' 163 C' + (cx + 6.8) + ' 158 ' + (cx + 8.6) + ' ' + (y0 + 12) + ' ' + (cx + 9) + ' ' + y0 + 'Z';
    return g.part('o' + cx, d, far ? 'tan' : 'tan', { hx: cx - 3, hy: 150, hrx: 3.4, hry: 9, hrot: 8, ha: far ? .3 : .5, inner: g.cf(cx, 138, 14, 10, far ? .55 : .9) }) + g.e(cx, 168.6, 7.6, 3.4, 'dark');
  }
  function horn(g, name, d, tipx, tipy) {
    return g.part(name, d, 'charcoal', { hx: tipx - 4, hy: tipy + 14, hrx: 1.8, hry: 9, hrot: 22, ha: .4 });
  }
  PET.add({ id: 'oryx', name: 'مها', cat: 'animal', reg: 'n', lash: true, draw: function (g, m) {
    var fat = m.fat, drp = m.droop || 0, o = '', k = .94 + .08 * fat, hr = -drp * 8;
    g.A = { hat: { x: 58, y: 46, s: .95 }, sweat: { x: 90, y: 54 }, top: 22, cx: 128, belly: { x: 92, y: 141 }, fx: 112, fw: 68, ring: { cx: 118, cy: 144, rx: 52, ry: 12 } };
    o += '<g class="pt-tail"><path d="M176 122 C186 126 190 134 188 144" fill="none" stroke="' + g.url('mmist') + '" stroke-width="5" stroke-linecap="round"/>' + g.e(188, 148, 5.6, 8, 'dark', ' transform="rotate(-8 188 148)"') + '</g>';
    o += oleg(g, 104, 1, 134) + oleg(g, 160, 1, 130) + oleg(g, 86, 0, 136) + oleg(g, 140, 0, 134);
    o += g.ao(112, 152, 34, 7, 0, .45) + g.ao(150, 150, 28, 6, 0, .4);
    o += g.half('b');
    var bd = 'M43 96 C43 112 51 125 61 133 C66 146 80 153 108 153 C142 154 171 150 180 134 C188 120 182 103 164 99 C148 95 128 96 112 100 C104 102 98 99 94 92 L60 88Z';
    o += '<g transform="translate(120 153) scale(' + f(k) + ') translate(-120 -153)">';
    o += g.part('bd', bd, 'mist', { hx: 70, hy: 108, hrx: 16, hry: 7, hrot: -40, ha: .8,
      inner: g.cf(114, 152, 40, 10, .5) + g.ao(60, 100, 16, 8, 0, .3) + g.sp(150, 108, 24, 6, -8, .4) +
        g.tf(70, 128, 24, 20, .9) });
    o += '</g>';
    /* the Sadu collar round her neck */
    o += '<g transform="rotate(' + f(-drp * 3) + ' 70 120)">' + g.part('co', 'M45 112 C54 124 72 130 92 124 L94 134 C74 140 52 134 43 122Z', 'lav', { hx: 58, hy: 122, hrx: 8, hry: 3, hrot: 20, ha: .4, bounce: false }) +
      '<path d="M47 118 C57 128 74 132 91 128" fill="none" stroke="#F3C44F" stroke-width="2.4" stroke-linecap="round"/>' + g.e(70, 134, 4.4, 4.4, 'gold') + '</g>';
    o += g.half('f');
    o += '<g transform="rotate(' + f(hr) + ' 66 104)">';
    /* horns (behind the head) and ears */
    o += horn(g, 'h1', 'M47 56 C49 42 57 28 69 14 C66 28 62 42 57 58Z', 69, 14) + horn(g, 'h2', 'M70 52 C74 40 84 27 98 16 C92 28 86 40 80 54Z', 98, 16);
    o += earPath(g, 'e1', 28, 70, -70, drp * -30) + earPath(g, 'e2', 92, 66, 70, drp * 30);
    var hd = 'M27 78 C25 56 42 43 60 43 C80 43 92 58 90 78 C88 97 76 107 58 107 C40 107 29 97 27 78Z';
    o += g.part('hd', hd, 'mist', { hx: 42, hy: 56, hrx: 11, hry: 6, hrot: -35, ha: .9, inner: g.ao(82, 96, 18, 9, 0, .25) });
    o += '<path d="M56 46 C52 54 53 62 58 68 C63 62 64 54 60 46Z" fill="#8A5A3A" opacity=".75"/>';
    o += g.part('mz', 'M30 92 C30 82 42 78 52 79 C64 80 72 86 70 96 C68 106 54 109 44 106 C34 103 30 99 30 92Z', 'tan', { hx: 42, hy: 86, hrx: 7, hry: 3.4, ha: .6 });
    o += '<ellipse cx="37" cy="90" rx="2" ry="1.4" fill="#3A2A33"/><ellipse cx="48" cy="88.6" rx="1.8" ry="1.3" fill="#3A2A33"/>';
    o += g.face({ x: 58, y: 70, s: 1, t: -.4, lash: true, my: 20 });
    o += '</g>';
    return o;
  } });

  /* ---------- the sitting characters: the cat (بسّة) and the fennec fox (فنك), seen from the front ---------- */
  function sitter(o) {
    return { id: o.id, name: o.name, cat: 'animal', reg: o.reg || '', lash: true, draw: function (g, m) {
      var fat = m.fat, drp = m.droop || 0, k = .93 + .1 * fat, out = '', pk = m.perk;
      g.A = { hat: { x: 100, y: o.hatY, s: .95 }, sweat: { x: 136, y: 58 }, top: o.top, cx: 128, belly: { x: 90, y: 150 }, fx: 100, fw: 50, ring: { cx: 100, cy: 152, rx: 46, ry: 11 } };
      out += o.tail(g, drp);
      out += g.ao(100, 168, 40, 6, 0, .5) + g.half('b');
      var bd = 'M63 152 C57 128 71 104 100 104 C129 104 143 128 137 152 C133 164 117 169 100 169 C83 169 67 164 63 152Z';
      out += '<g transform="translate(100 169) scale(' + f(k) + ') translate(-100 -169)">';
      out += g.part('bd', bd, o.fur, { hx: 80, hy: 122, hrx: 11, hry: 6, hrot: -40, ha: .55,
        inner: g.cf(100, 144, 22, 24, .95) + g.ao(138, 140, 10, 26, 0, .3) + (o.stripes ? o.stripes : '') });
      out += g.e(82, 166, 11, 6.4, 'cream') + g.e(118, 166, 11, 6.4, 'cream');
      out += g.sp(77, 164, 4, 1.8, 0, .7) + g.sp(113, 164, 4, 1.8, 0, .7);
      out += '</g>' + g.half('f');
      out += o.neck(g);
      out += '<g transform="rotate(' + f(drp * -6) + ' 100 104)">';
      out += o.ears(g, drp, pk);
      var hd = 'M61 76 C61 52 80 41 100 41 C120 41 139 52 139 76 C139 98 121 108 100 108 C79 108 61 98 61 76Z';
      out += g.part('hd', hd, o.fur, { hx: 78, hy: 56, hrx: 12, hry: 6, hrot: -35, ha: .65, inner: g.ao(134, 92, 12, 18, 0, .28) + (o.mark ? o.mark : '') });
      out += g.e(88, 94, 15, 11, 'cream') + g.e(112, 94, 15, 11, 'cream') + g.sp(84, 90, 5, 2.4, -20, .55);
      out += '<path d="M95.6 80 L104.4 80 L100 86.4Z" fill="' + g.url('mpink') + '" stroke="' + g.url('mpink') + '" stroke-width="2" stroke-linejoin="round"/>';
      out += '<g stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".7" fill="none"><path d="M70 88 L52 85 M70 93 L53 94 M72 98 L56 103"/><path d="M130 88 L148 85 M130 93 L147 94 M128 98 L144 103"/></g>';
      out += g.face({ x: 100, y: 68, s: 1, t: 0, lash: true, my: 20, ex: 15 });
      out += '</g>';
      return out;
    } };
  }
  function catEars(g, drp, pk) {
    var o = '';
    o += '<g class="pt-ear"><g transform="rotate(' + f(-drp * 34) + ' 76 52)">' + g.part('e1', 'M63 62 C59 44 62 30 70 25 C82 30 92 38 96 50Z', 'ginger', { hx: 70, hy: 38, hrx: 4, hry: 8, hrot: 20, ha: .5 }) + '<path d="M68 55 C66 44 68 36 72 33 C79 37 85 42 88 50Z" fill="' + g.url('mpink') + '" opacity=".85"/></g></g>';
    o += '<g class="pt-ear" style="animation-delay:1.4s"><g transform="rotate(' + f(drp * 34) + ' 124 52)">' + g.part('e2', 'M137 62 C141 44 138 30 130 25 C118 30 108 38 104 50Z', 'ginger', { hx: 132, hy: 38, hrx: 3, hry: 7, hrot: -20, ha: .35 }) + '<path d="M132 55 C134 44 132 36 128 33 C121 37 115 42 112 50Z" fill="' + g.url('mpink') + '" opacity=".85"/></g></g>';
    return o;
  }
  function fennecEars(g, drp, pk) {
    var o = '', l = 'M60 70 C46 52 46 22 56 10 C70 22 86 44 92 58Z', r = 'M140 70 C154 52 154 22 144 10 C130 22 114 44 108 58Z';
    o += '<g class="pt-ear"><g transform="rotate(' + f(-drp * 40) + ' 76 60)">' + g.part('e1', l, 'tan', { hx: 56, hy: 30, hrx: 4, hry: 12, hrot: 14, ha: .5 }) + '<path d="M60 62 C52 48 52 28 57 19 C66 30 76 46 80 56Z" fill="' + g.url('mpink') + '" opacity=".8"/></g></g>';
    o += '<g class="pt-ear" style="animation-delay:1.4s"><g transform="rotate(' + f(drp * 40) + ' 124 60)">' + g.part('e2', r, 'tan', { hx: 150, hy: 30, hrx: 3, hry: 10, hrot: -14, ha: .3 }) + '<path d="M140 62 C148 48 148 28 143 19 C134 30 124 46 120 56Z" fill="' + g.url('mpink') + '" opacity=".8"/></g></g>';
    return o;
  }
  function catTail(g, drp) {
    var d = drp > .5 ? 'M132 156 C150 160 160 152 158 140 C156 150 146 150 138 146Z' : 'M132 158 C158 160 166 138 156 118 C154 112 150 112 150 118 C156 134 150 148 134 148Z';
    return '<g class="pt-tail">' + g.part('tl', d, 'ginger', { hx: 156, hy: 128, hrx: 3, hry: 9, ha: .5, inner: '<path d="M150 124 L162 126 M154 136 L164 138" stroke="#C26A22" stroke-width="3" stroke-linecap="round" opacity=".6"/>' }) + '</g>';
  }
  function fennecTail(g, drp) {
    var d = 'M130 158 C160 164 176 148 170 128 C168 142 150 146 134 144Z';
    return '<g class="pt-tail">' + g.part('tl', d, 'tan', { hx: 160, hy: 146, hrx: 5, hry: 9, hrot: 20, ha: .45, inner: g.e(171, 134, 8, 12, 'charcoal') }) + '</g>';
  }
  function band(g, mat, coin) {
    var o = g.part('nk', 'M72 108 C86 116 114 116 128 108 L130 118 C114 126 86 126 70 118Z', mat, { hx: 84, hy: 114, hrx: 8, hry: 2.6, ha: .4, bounce: false });
    o += '<path d="M74 112 C88 120 112 120 126 112" fill="none" stroke="#F3C44F" stroke-width="2" stroke-linecap="round" opacity=".9"/>';
    if (coin) o += g.e(100, 126, 5.6, 5.6, 'gold') + '<circle cx="100" cy="126" r="3.4" fill="none" stroke="#B98424" stroke-width="1.1" opacity=".7"/>' + g.sp(98, 124, 2, 1.4, 0, .9);
    return o;
  }
  PET.add(sitter({ id: 'cat', name: 'بسّة', fur: 'ginger', hatY: 44, top: 26, ears: catEars, tail: catTail, neck: function (g) { return band(g, 'lav', true); },
    stripes: '<path d="M68 134 C74 132 78 134 80 138 M66 146 C72 144 76 146 78 150 M132 134 C126 132 122 134 120 138 M134 146 C128 144 124 146 122 150" stroke="#C26A22" stroke-width="3.4" stroke-linecap="round" fill="none" opacity=".55"/>',
    mark: '<g fill="#C26A22" opacity=".6"><path d="M100 44 L98 56 L102 56Z"/><path d="M90 46 L89 55 L93 54Z"/><path d="M110 46 L111 55 L107 54Z"/></g>' }));
  PET.add(sitter({ id: 'fennec', name: 'فنك', reg: 'n', fur: 'tan', hatY: 40, top: 12, ears: fennecEars, tail: fennecTail, neck: function (g) { return band(g, 'lav', false); } }));

  /* ---------- potted plants: lavender (خزامى), Taif rose (ورد طائفي), date palm (نخلة), cactus (صبّار). The face is on the pot; the plant above shows
     the mood: it blooms and stands tall when she is rich and wilts when she is not ---------- */
  function qpt(p0, p1, p2, t) { var u = 1 - t; return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]; }
  function stem(g, p0, p1, p2, w) { return '<path d="M' + f(p0[0]) + ' ' + f(p0[1]) + ' Q' + f(p1[0]) + ' ' + f(p1[1]) + ' ' + f(p2[0]) + ' ' + f(p2[1]) + '" fill="none" stroke="#4FAF6E" stroke-width="' + (w || 2.6) + '" stroke-linecap="round"/>'; }
  function leafAt(g, x, y, len, ang, mat) {
    var w = len * .26;
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + f(ang) + ')">' + g.p('M0 0 C' + f(len * .3) + ' ' + f(-w) + ' ' + f(len * .7) + ' ' + f(-w) + ' ' + f(len) + ' 0 C' + f(len * .7) + ' ' + f(w) + ' ' + f(len * .3) + ' ' + f(w) + ' 0 0Z', mat || 'leaf') + '</g>';
  }
  function lavender(g, m) {
    var o = '', fat = m.fat, dr = 1 - m.perk, n = 3 + Math.round(fat * 4), AN = [0, -15, 15, -30, 30, -7, 7], i, tips = [];
    for (i = 6; i >= 0; i--) {   /* the outer ones first, the middle one last (in front) */
      if (i >= n) continue;
      var a = AN[i], side = a === 0 ? 1 : (a < 0 ? -1 : 1), len = (42 + 24 * fat) * (i === 0 ? 1 : 1 - Math.abs(a) / 120) * (1 - dr * .2);
      var aa = (a + side * dr * 48) * Math.PI / 180, p0 = [100 + a * .5, 105], p2 = [p0[0] + Math.sin(aa) * len, p0[1] - Math.cos(aa) * len], p1 = [p0[0] + a * .15, p0[1] - len * .7];
      o += leafAt(g, p0[0], 106, 26 + 8 * fat, -90 + a * 1.6 - side * 18, 'leaf');
      o += stem(g, p0, p1, p2, 2.4);
      var bw = 1;
      for (var j = 0; j < 7; j++) {
        var t = .6 + j * .068, q = qpt(p0, p1, p2, t), q2 = qpt(p0, p1, p2, Math.min(1, t + .03)), ang = Math.atan2(q2[1] - q[1], q2[0] - q[0]) * 180 / Math.PI, s = j % 2 ? 1 : -1, sz = 1 - j * .06;
        o += '<g transform="translate(' + f(q[0]) + ' ' + f(q[1]) + ') rotate(' + f(ang + 90 + s * 22) + ')">' + g.e(s * 2.2, 0, 3.4 * sz, 5.6 * sz, 'bud') + '</g>';
      }
      o += g.e(p2[0], p2[1], 2.6, 4.4, 'bud');
      if (i === 0) tips = p2;
    }
    g.A.hat = { x: tips[0] || 100, y: (tips[1] || 50) - 10, s: .8 }; g.A.top = (tips[1] || 50) - 14;
    return o;
  }
  function rosette(g, x, y, r, dr) {
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + f(dr * 18) + ')">' + g.e(0, 0, r, r * .92, 'petald') + g.e(0, -r * .04, r * .8, r * .74, 'petal') +
      '<path d="M0 0 m' + f(-r * .26) + ' 0 a' + f(r * .26) + ' ' + f(r * .26) + ' 0 1 1 ' + f(r * .52) + ' 0 a' + f(r * .42) + ' ' + f(r * .42) + ' 0 1 1 ' + f(-r * .84) + ' 0 a' + f(r * .58) + ' ' + f(r * .58) + ' 0 1 1 ' + f(r * 1.16) + ' 0" fill="none" stroke="#C0486F" stroke-width="1.3" stroke-linecap="round" opacity=".6"/>' +
      g.sp(-r * .35, -r * .4, r * .32, r * .2, -35, .8) + '</g>';
  }
  function rose(g, m) {
    var o = '', fat = m.fat, dr = 1 - m.perk, n = fat > .85 ? 3 : (fat > .45 ? 2 : 1), cfg = [[0, 1], [-1, .78], [1, .7]], i, tops = [];
    for (i = 2; i >= 0; i--) {
      if (i >= n) continue;
      var sd = cfg[i][0], sz = cfg[i][1], len = (38 + 20 * fat) * (i === 0 ? 1 : .8) * (1 - dr * .25), a = (sd * 22 + sd * dr * 50 + (sd === 0 ? dr * 40 : 0)) * Math.PI / 180;
      var p0 = [100 + sd * 6, 105], p2 = [p0[0] + Math.sin(a) * len, p0[1] - Math.cos(a) * len], p1 = [p0[0] + sd * 3, p0[1] - len * .7];
      o += stem(g, p0, p1, p2, 2.6);
      var q = qpt(p0, p1, p2, .5);
      o += leafAt(g, q[0], q[1], 17, sd * 40 - 40 + (sd === 0 ? 40 : 0), 'leaf') + leafAt(g, q[0], q[1] + 2, 15, 180 + sd * 30 - 10, 'leafd');
      o += rosette(g, p2[0], p2[1], (6.5 + 8.5 * fat) * sz, dr * (sd || 1));
      if (i === 0) tops = [p2[0], p2[1] - (6.5 + 8.5 * fat)];
    }
    g.A.hat = { x: tops[0] || 100, y: (tops[1] || 50) - 4, s: .8 }; g.A.top = (tops[1] || 50) - 8;
    return o;
  }
  function palm(g, m) {
    var o = '', fat = m.fat, dr = 1 - m.perk, i, trunk = 'M93 106 C92 92 94 78 98 64 L102 64 C106 78 108 92 107 106Z';
    var cr = { x: 100, y: 64 }, AN = [-90, -58, -30, -6], n = 3 + Math.round(fat * 1);   /* the right half; the left half is its mirror image */
    for (i = 3; i >= 0; i--) {
      if (i >= n + (i === 0 ? 1 : 0) && i > 0 && i >= n) continue;
      var a = AN[i], L = 54 - Math.abs(a + 90) * .14, ar = a + dr * (i === 0 ? 24 : 78) * (i === 0 ? 1 : 1);
      var d = 'M0 0 C' + f(L * .3) + ' ' + f(-L * .36) + ' ' + f(L * .72) + ' ' + f(-L * .32) + ' ' + f(L) + ' ' + f(L * .12) + ' C' + f(L * .74) + ' ' + f(-L * .02) + ' ' + f(L * .3) + ' ' + f(L * .06) + ' 0 7Z';
      var vein = '<path d="M2 0 C' + f(L * .3) + ' ' + f(-L * .2) + ' ' + f(L * .66) + ' ' + f(-L * .14) + ' ' + f(L * .92) + ' ' + f(L * .08) + '" fill="none" stroke="#2E8052" stroke-width="1.2" opacity=".45"/>';
      if (i === 0) { o += '<g transform="translate(' + cr.x + ' ' + cr.y + ') rotate(' + f(ar) + ')">' + g.p(d, 'leaf') + vein + '</g>'; continue; }
      o += '<g transform="translate(' + cr.x + ' ' + cr.y + ') rotate(' + f(ar) + ')">' + g.p(d, i % 2 ? 'frond' : 'leaf') + vein + '</g>';
      o += '<g transform="translate(' + cr.x + ' ' + cr.y + ') scale(-1 1) rotate(' + f(ar) + ')">' + g.p(d, i % 2 ? 'frond' : 'leaf') + vein + '</g>';
    }
    o += g.part('tr', trunk, 'wood', { hx: 97, hy: 84, hrx: 1.6, hry: 12, ha: .5 }) + '<path d="M93.4 76 Q100 80 106.4 76 M93 88 Q100 92 107 88 M92.8 99 Q100 103 107 99" fill="none" stroke="#6E4529" stroke-width="1.4" opacity=".5"/>';
    var nd = 2 + Math.round(fat * 4), DX = [-6, 4, -1, 8, -9, 1];
    for (i = 0; i < nd; i++) o += g.e(100 + DX[i], 70 + (i % 3) * 5 + (i > 2 ? 6 : 0), 3.6, 5, 'date') + g.sp(98.6 + DX[i], 68.4 + (i % 3) * 5 + (i > 2 ? 6 : 0), 1, 1.8, 0, .7);
    g.A.hat = { x: 100, y: 40 + dr * 10, s: .8 }; g.A.top = 30;
    return o;
  }
  function cactus(g, m) {
    var o = '', fat = m.fat, dr = 1 - m.perk, w = 15 + fat * 5, lean = dr * 7;
    var armL = 'M' + (100 - w + 3) + ' 100 C' + (100 - w - 12) + ' 100 ' + (100 - w - 16) + ' 96 ' + (100 - w - 16) + ' 82 C' + (100 - w - 16) + ' 74 ' + (100 - w - 7) + ' 74 ' + (100 - w - 7) + ' 82 C' + (100 - w - 7) + ' 89 ' + (100 - w - 3) + ' 91 ' + (100 - w + 3) + ' 91Z';
    var armR = 'M' + (100 + w - 3) + ' 96 C' + (100 + w + 12) + ' 96 ' + (100 + w + 15) + ' 92 ' + (100 + w + 15) + ' 78 C' + (100 + w + 15) + ' 70 ' + (100 + w + 6) + ' 70 ' + (100 + w + 6) + ' 78 C' + (100 + w + 6) + ' 85 ' + (100 + w + 3) + ' 87 ' + (100 + w - 3) + ' 87Z';
    var bd = 'M' + (100 - w) + ' 106 C' + (100 - w - 2) + ' 76 ' + (100 - w + 4) + ' 50 100 50 C' + (100 + w - 4) + ' 50 ' + (100 + w + 2) + ' 76 ' + (100 + w) + ' 106Z';
    o += '<g transform="rotate(' + f(lean) + ' 100 106)">';
    o += '<g transform="rotate(' + f(dr * 26) + ' ' + (100 - w) + ' 96)">' + g.part('al', armL, 'leafd', { hx: 100 - w - 11, hy: 80, hrx: 1.6, hry: 6, ha: .5 }) + '</g>';
    o += '<g transform="rotate(' + f(-dr * 26) + ' ' + (100 + w) + ' 92)">' + g.part('ar', armR, 'leafd', { hx: 100 + w + 8, hy: 76, hrx: 1.6, hry: 5, ha: .45 }) + '</g>';
    o += g.part('cb', bd, 'leaf', { hx: 100 - w * .45, hy: 68, hrx: 3, hry: 14, hrot: 6, ha: .6,
      inner: '<path d="M' + (100 - w * .55) + ' 56 C' + (100 - w * .75) + ' 78 ' + (100 - w * .7) + ' 96 ' + (100 - w * .5) + ' 106 M100 50 L100 106 M' + (100 + w * .55) + ' 56 C' + (100 + w * .75) + ' 78 ' + (100 + w * .7) + ' 96 ' + (100 + w * .5) + ' 106" fill="none" stroke="#2C7A4D" stroke-width="1.6" opacity=".28"/>' });
    var sp = [[92, 66], [108, 62], [94, 84], [106, 88], [100, 74], [95, 98], [105, 100]];
    for (var i = 0; i < sp.length; i++) o += '<path d="M' + (sp[i][0] - 1.6) + ' ' + (sp[i][1] - 1.6) + ' l3.2 3.2 M' + (sp[i][0] + 1.6) + ' ' + (sp[i][1] - 1.6) + ' l-3.2 3.2" stroke="#FFF8D8" stroke-width="1.1" stroke-linecap="round" opacity=".9"/>';
    if (fat > .5) o += '<g transform="translate(100 50)">' + g.e(0, -2, 6.5, 6.5, 'petal') + g.e(-5, -5, 4.4, 4.4, 'petald') + g.e(5, -5, 4.4, 4.4, 'petald') + g.e(0, -7, 4.2, 4.2, 'petal') + g.e(0, -4, 2.4, 2.4, 'gold') + '</g>';
    else o += g.e(100, 49, 3.6, 4.4, 'petald');
    o += '</g>';
    g.A.hat = { x: 100 + lean, y: (fat > .5 ? 36 : 40), s: .8 }; g.A.top = 34;
    return o;
  }
  function potted(id, name, plant, cat, reg) {
    return { id: id, name: name, cat: cat || 'plant', reg: reg || '', lash: true, draw: function (g, m) {
      var fat = m.fat, drp = m.droop || 0, k = .95 + .06 * fat, o = '';
      g.A = { hat: { x: 100, y: 44, s: .85 }, sweat: { x: 134, y: 112 }, top: 40, cx: 124, belly: { x: 94, y: 160 }, fx: 100, fw: 46, ring: { cx: 100, cy: 152, rx: 44, ry: 10 } };
      o += g.ao(100, 168, 40, 6, 0, .5) + g.half('b');
      o += '<g transform="translate(100 169) scale(' + f(k) + ') translate(-100 -169)">';
      o += g.part('pb', 'M58 112 C54 140 62 164 78 169 L122 169 C138 164 146 140 142 112Z', 'terra', { hx: 72, hy: 136, hrx: 6, hry: 18, hrot: 8, ha: .55, inner: g.ao(142, 140, 10, 30, 0, .3) });
      o += '<ellipse cx="100" cy="102" rx="41" ry="7" fill="' + g.url('mdark') + '"/>';
      o += '</g>';
      o += plant(g, m);
      o += g.half('f');
      o += '<g transform="translate(100 169) scale(' + f(k) + ') translate(-100 -169)">';
      var rim = 'M52 104 C52 99 62 97 100 97 C138 97 148 99 148 104 L146 116 C146 120 138 122 100 122 C62 122 54 120 54 116Z';
      o += g.part('pr', rim, 'lav', { hx: 70, hy: 103, hrx: 12, hry: 2.6, ha: .5, bounce: false });
      for (var i = 0; i < 6; i++) o += '<path d="M' + (70 + i * 12) + ' 106.4 l3.4 3.6 l-3.4 3.6 l-3.4 -3.6Z" fill="' + g.url('m' + g.dm(i)) + '"/>';
      o += '</g>';
      var fy = 141 - drp * 0;
      o += g.face({ x: 100, y: fy, s: .78, t: 0, lash: true, my: 17, ex: 14 });
      return o;
    } };
  }
  PET.add(potted('lavender', 'خزامى', lavender, 'flower', 'n'));
  PET.add(potted('rose', 'وردة طائفية', rose, 'flower', 'h'));
  PET.add(potted('palm', 'نخلة', palm, 'plant', 'n'));
  PET.add(potted('cactus', 'صبّار', cactus, 'plant', ''));
  PET.potted = potted;   /* the southern plants (c6.js) are made the same way */

  /* ---------- the southern plants: الكاذي (kadi: long blades and a creamy, scented bract), ريحان (basil), بن (Khawlani coffee: glossy leaves, red cherries) ---------- */
  function dirv(a) { var r = a * Math.PI / 180; return [Math.sin(r), -Math.cos(r)]; }
  /* a strap leaf: a pointed blade that leaves (x, y) at ang degrees from straight up (+ = right) and bends by `bend` more degrees towards its tip */
  function strap(g, x, y, len, ang, bend, w, mat) {
    var d0 = dirv(ang), d1 = dirv(ang + bend), c = [x + d0[0] * len * .62, y + d0[1] * len * .62], t = [x + d1[0] * len, y + d1[1] * len];
    var nx = -(t[1] - y), ny = t[0] - x, nl = Math.sqrt(nx * nx + ny * ny) || 1; nx /= nl; ny /= nl;
    var c1 = [c[0] + nx * w * 1.6, c[1] + ny * w * 1.6], c2 = [c[0] - nx * w * 1.6, c[1] - ny * w * 1.6];
    return g.p('M' + f(x) + ' ' + f(y) + ' Q' + f(c1[0]) + ' ' + f(c1[1]) + ' ' + f(t[0]) + ' ' + f(t[1]) + ' Q' + f(c2[0]) + ' ' + f(c2[1]) + ' ' + f(x) + ' ' + f(y) + 'Z', mat) +
      (g.flat ? '' : '<path d="M' + f(x) + ' ' + f(y) + ' Q' + f(c[0]) + ' ' + f(c[1]) + ' ' + f(t[0]) + ' ' + f(t[1]) + '" fill="none" stroke="#fff" stroke-opacity=".26" stroke-width="1.1" stroke-linecap="round"/>');
  }
  function kadi(g, m) {
    var o = '', fat = m.fat, dr = 1 - m.perk, AN = [-80, 80, -54, 54, -30, 30, 0], N = 4 + Math.round(fat * 3), L = 48 + 20 * fat, i;
    for (i = 0; i < 7; i++) {
      if (i >= N) continue;
      var a = AN[i], side = a === 0 ? 1 : (a < 0 ? -1 : 1), len = L * (1 - Math.abs(a) / 300);
      o += strap(g, 100 + a * .1, 107, len, a * .55, side * (a === 0 ? 14 : Math.abs(a) * .5) + side * dr * 64, 6.4, Math.abs(a) > 40 ? 'leafd' : 'leaf');
    }
    var tilt = dr * 40, Lb = 30 + 24 * fat, bx = 100, by = 106;
    var bract = function (len, w) {
      return 'M' + (bx - w) + ' ' + by + ' C' + (bx - w - 3) + ' ' + f(by - len * .45) + ' ' + (bx - 4) + ' ' + f(by - len * .82) + ' ' + bx + ' ' + f(by - len) + ' C' + (bx + 4) + ' ' + f(by - len * .82) + ' ' + (bx + w + 3) + ' ' + f(by - len * .45) + ' ' + (bx + w) + ' ' + by + 'Z';
    };
    if (fat > .5) o += '<g transform="rotate(' + f(tilt - 24) + ' ' + bx + ' ' + by + ')">' + g.p(bract(Lb * .78, 6.4), 'bractd') + '</g>';
    o += '<g transform="rotate(' + f(tilt) + ' ' + bx + ' ' + by + ')">' + g.part('kb', bract(Lb, 8), 'bract', { hx: bx - 3, hy: by - Lb * .5, hrx: 2.6, hry: Lb * .3, hrot: 4, ha: .65, bounce: false,
      inner: '<path d="M' + bx + ' ' + by + ' L' + bx + ' ' + f(by - Lb * .96) + '" stroke="#C9AE5C" stroke-width="1.5" stroke-linecap="round" opacity=".55"/><path d="M' + (bx - 5) + ' ' + f(by - Lb * .4) + ' Q' + (bx - 2) + ' ' + f(by - Lb * .52) + ' ' + bx + ' ' + f(by - Lb * .5) + ' M' + (bx + 5) + ' ' + f(by - Lb * .4) + ' Q' + (bx + 2) + ' ' + f(by - Lb * .52) + ' ' + bx + ' ' + f(by - Lb * .5) + '" fill="none" stroke="#C9AE5C" stroke-width="1.1" stroke-linecap="round" opacity=".5"/>' }) + '</g>';
    var ts = Math.sin(tilt * Math.PI / 180), tc = Math.cos(tilt * Math.PI / 180), tx = bx + ts * Lb, ty = by - tc * Lb;
    g.A.hat = { x: tx, y: ty - 6, s: .8 }; g.A.top = ty - 12;
    return o;
  }
  /* a broad, pointed leaf with its midrib; ang is in degrees from +x (up = -90), like leafAt */
  function broad(g, x, y, len, ang, mat) {
    var w = len * .44;
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + f(ang) + ')">' + g.p('M0 0 C' + f(len * .12) + ' ' + f(-w * 1.15) + ' ' + f(len * .62) + ' ' + f(-w * .95) + ' ' + f(len) + ' 0 C' + f(len * .62) + ' ' + f(w * .95) + ' ' + f(len * .12) + ' ' + f(w * 1.15) + ' 0 0Z', mat) +
      (g.flat ? '' : '<path d="M' + f(len * .06) + ' 0 L' + f(len * .9) + ' 0" stroke="#fff" stroke-opacity=".3" stroke-width="1.1" stroke-linecap="round"/>') + '</g>';
  }
  function basil(g, m) {
    var o = '', fat = m.fat, dr = 1 - m.perk, cfg = [[-1, 20], [1, 20], [0, 0]], i, j, tip = null;
    for (i = 0; i < 3; i++) {
      var sd = cfg[i][0], sa = cfg[i][1] * (sd || 1), len = (30 + 28 * fat) * (sd === 0 ? 1 : .8) * (1 - dr * .18), a = (sa + (sd || 1) * dr * 52) * Math.PI / 180;
      var p0 = [100 + sd * 5, 107], p2 = [p0[0] + Math.sin(a) * len, p0[1] - Math.cos(a) * len], p1 = [p0[0] + sd * 2, p0[1] - len * .66];
      o += stem(g, p0, p1, p2, 2.6);
      for (j = 0; j < 3; j++) {
        var t = .3 + j * .26, q = qpt(p0, p1, p2, t), q2 = qpt(p0, p1, p2, Math.min(1, t + .03)), ang = Math.atan2(q2[1] - q[1], q2[0] - q[0]) * 180 / Math.PI, ll = (17 + 7 * fat) * (1 - j * .16);
        o += broad(g, q[0], q[1], ll, ang - 52 + dr * 44, j % 2 ? 'leaf' : 'frond') + broad(g, q[0], q[1], ll, ang + 52 - dr * 44, j % 2 ? 'frond' : 'leafd');
      }
      var te = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]) * 180 / Math.PI;
      o += broad(g, p2[0], p2[1], 11 + 4 * fat, te - 34, 'frond') + broad(g, p2[0], p2[1], 11 + 4 * fat, te + 34, 'leaf');
      if (fat > .5) for (j = 0; j < 4; j++) o += g.e(p2[0] + Math.cos(te * Math.PI / 180) * (3 + j * 3.4), p2[1] + Math.sin(te * Math.PI / 180) * (3 + j * 3.4), 2.7 - j * .25, 3.1 - j * .25, j % 2 ? 'mist' : 'bud');
      if (sd === 0) tip = [p2[0] + Math.cos(te * Math.PI / 180) * 12, p2[1] + Math.sin(te * Math.PI / 180) * 12];
    }
    g.A.hat = { x: tip[0], y: tip[1] - 6, s: .8 }; g.A.top = tip[1] - 10;
    return o;
  }
  function coffee(g, m) {
    var o = '', fat = m.fat, dr = 1 - m.perk, i, s, j, ncher = Math.round(fat * 10), slots = [], used = 0;
    var tiers = [{ y: 98, L: 33, a: 26 }, { y: 84, L: 31, a: 34 }, { y: 70, L: 27, a: 42 }];
    o += g.part('tk', 'M96 108 C96 94 98 80 98 64 L102 64 C102 80 104 94 104 108Z', 'wood', { hx: 98.6, hy: 86, hrx: 1.2, hry: 12, ha: .45 });
    for (i = 0; i < 3; i++) for (s = -1; s <= 1; s += 2) for (j = 0; j < 3; j++) slots.push([i, s, j]);
    slots.sort(function (p, q) { return (p[2] - q[2]) || (p[0] - q[0]) || (p[1] - q[1]); });
    for (i = 0; i < 3; i++) {
      var T = tiers[i], ae = T.a - dr * (T.a + 36);
      for (s = -1; s <= 1; s += 2) {
        o += broad(g, 100 + s * 3, T.y, T.L * (1 - dr * .1), s < 0 ? 180 + ae : -ae, i % 2 ? 'glossy' : 'leafd');
      }
    }
    for (i = 0; i < slots.length && used < ncher; i++, used++) {
      var sl = slots[i], T2 = tiers[sl[0]], cx = 100 + sl[1] * (8 + sl[2] * 6), cy = T2.y + 7 + (sl[2] % 2) * 5 + dr * 5 * sl[2];
      o += '<path d="M' + (100 + sl[1] * 3) + ' ' + T2.y + ' Q' + f(cx) + ' ' + f(cy - 5) + ' ' + f(cx) + ' ' + f(cy - 2) + '" fill="none" stroke="#4FAF6E" stroke-width="1.4" stroke-linecap="round"/>' +
        g.e(cx, cy, 3.9, 4.2, (used % 4 === 3 && fat < .75) ? 'frond' : 'cherry') + (g.flat ? '' : g.sp(cx - 1.3, cy - 1.5, 1.2, 1.5, -20, .9));
    }
    var cr = [-90, -62, -118];
    for (i = 0; i < 3; i++) o += broad(g, 100, 64, 23 * (1 - dr * .12) * (i ? .86 : 1), cr[i] + (i === 1 ? 1 : i === 2 ? -1 : 0) * dr * 48, i === 0 ? 'glossy' : 'leaf');
    g.A.hat = { x: 100, y: 38 + dr * 12, s: .8 }; g.A.top = 24 + dr * 12;
    return o;
  }
  PET.add(PET.potted('kadi', 'كاذي', kadi, 'flower', 'j'));
  PET.add(PET.potted('basil', 'ريحان', basil, 'plant', 'j'));
  PET.add(PET.potted('coffee', 'بن خولاني', coffee, 'plant', 'j'));

  /* ---------- the Arabian leopard (النمر العربي) of the Sarawat mountains, as a cub: sand-gold with dark rosettes ---------- */
  function leoEars(g, drp, pk) {
    var o = '';
    o += '<g class="pt-ear"><g transform="rotate(' + f(-drp * 30) + ' 76 54)">' + g.part('e1', 'M62 64 C56 46 62 31 76 31 C90 31 96 44 94 56Z', 'tan', { hx: 70, hy: 40, hrx: 4, hry: 7, hrot: 20, ha: .5 }) + '<ellipse cx="76" cy="46" rx="8" ry="9.5" fill="' + g.url('mpink') + '" opacity=".78"/></g></g>';
    o += '<g class="pt-ear" style="animation-delay:1.4s"><g transform="rotate(' + f(drp * 30) + ' 124 54)">' + g.part('e2', 'M138 64 C144 46 138 31 124 31 C110 31 104 44 106 56Z', 'tan', { hx: 130, hy: 40, hrx: 3, hry: 6, hrot: -20, ha: .35 }) + '<ellipse cx="124" cy="46" rx="8" ry="9.5" fill="' + g.url('mpink') + '" opacity=".78"/></g></g>';
    return o;
  }
  function leoTail(g, drp) {
    var d = drp > .5 ? 'M132 158 C152 162 164 156 164 146 C160 152 148 152 138 148Z' : 'M132 158 C160 164 178 150 176 126 C175 112 168 108 164 114 C166 130 160 146 134 148Z';
    return '<g class="pt-tail">' + g.part('tl', d, 'tan', { hx: 160, hy: 138, hrx: 3, hry: 10, ha: .5,
      inner: drp > .5 ? '' : '<path d="M156 146 l4 8 M166 139 l8 5 M170 127 l9 2" stroke="#4A3428" stroke-width="3.2" stroke-linecap="round" opacity=".75"/><ellipse cx="166" cy="113" rx="4.6" ry="5.4" fill="#4A3428"/>' }) + '</g>';
  }
  function spotRing(x, y, r) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + r + '" ry="' + f(r * .82) + '" fill="#4A3428" opacity=".82"/><ellipse cx="' + x + '" cy="' + y + '" rx="' + f(r * .42) + '" ry="' + f(r * .34) + '" fill="#E8BF86"/>'; }
  PET.add(sitter({ id: 'leopard', name: 'نمر', reg: 's', fur: 'tan', hatY: 44, top: 26, ears: leoEars, tail: leoTail, neck: function (g) { return band(g, 'lav', false); },
    stripes: spotRing(72, 130, 4.6) + spotRing(79, 148, 4.4) + spotRing(70, 160, 3.6) + spotRing(128, 130, 4.6) + spotRing(121, 148, 4.4) + spotRing(130, 160, 3.6),
    mark: '<g fill="#4A3428" opacity=".85"><circle cx="86" cy="56" r="2.6"/><circle cx="96" cy="50" r="2.3"/><circle cx="104" cy="50" r="2.3"/><circle cx="114" cy="56" r="2.6"/><circle cx="70" cy="84" r="1.9"/><circle cx="68" cy="92" r="1.7"/><circle cx="130" cy="84" r="1.9"/><circle cx="132" cy="92" r="1.7"/></g>' }));

  /* ---------- the Farasan gazelle (ظبي فرسان, the idmi gazelle of the islands off Jazan): sand coat, white belly and muzzle, small lyre horns, big ears ---------- */
  function gleg(g, cx, far, y0) {
    var d = 'M' + (cx - 7) + ' ' + y0 + ' C' + (cx - 6.6) + ' ' + (y0 + 12) + ' ' + (cx - 5.4) + ' 158 ' + (cx - 5.6) + ' 163 Q' + (cx - 6) + ' 171 ' + cx + ' 171 Q' + (cx + 6) + ' 171 ' + (cx + 5.6) + ' 163 C' + (cx + 5.4) + ' 158 ' + (cx + 6.6) + ' ' + (y0 + 12) + ' ' + (cx + 7) + ' ' + y0 + 'Z';
    return g.part('g' + cx, d, 'tan', { hx: cx - 2.4, hy: 150, hrx: 2.6, hry: 9, hrot: 8, ha: far ? .25 : .5, inner: g.cf(cx, 150, 9, 22, far ? .5 : .85) }) + g.e(cx, 168.6, 6.2, 3, 'dark');
  }
  function gEar(g, name, x, y, rot, droop) {
    var r = rot + droop;
    return '<g class="pt-ear" style="animation-delay:' + (x > 60 ? 0 : 1.4) + 's"><g transform="rotate(' + f(r) + ' ' + x + ' ' + (y + 8) + ')">' +
      g.part(name, 'M' + (x - 6.5) + ' ' + (y + 8) + ' C' + (x - 12) + ' ' + (y - 6) + ' ' + (x - 6) + ' ' + (y - 22) + ' ' + x + ' ' + (y - 28) + ' C' + (x + 6) + ' ' + (y - 22) + ' ' + (x + 12) + ' ' + (y - 6) + ' ' + (x + 6.5) + ' ' + (y + 8) + 'Z', 'tan',
        { hx: x - 3, hy: y - 10, hrx: 2.6, hry: 9, ha: .5 }) +
      g.e(x, y - 6, 3.4, 11, 'pink', ' opacity=".85"') + '</g></g>';
  }
  function lyre(g, name, d, tx, ty, marks) {
    return g.part(name, d, 'charcoal', { hx: tx - 3, hy: ty + 10, hrx: 1.4, hry: 7, hrot: 18, ha: .4,
      inner: '<path d="' + marks + '" fill="none" stroke="#9A90B2" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>' });
  }
  PET.add({ id: 'gazelle', name: 'ظبي فرسان', cat: 'animal', reg: 'j', lash: true, draw: function (g, m) {
    var fat = m.fat, drp = m.droop || 0, o = '', k = .94 + .08 * fat, hr = -drp * 8;
    g.A = { hat: { x: 58, y: 40, s: .95 }, sweat: { x: 92, y: 54 }, top: 18, cx: 128, belly: { x: 92, y: 141 }, fx: 112, fw: 68, ring: { cx: 118, cy: 144, rx: 52, ry: 12 } };
    o += '<g class="pt-tail"><path d="M178 120 C186 122 191 128 190 136" fill="none" stroke="' + g.url('mtan') + '" stroke-width="5" stroke-linecap="round"/>' + g.e(190, 138, 4, 6, 'charcoal', ' transform="rotate(-8 190 138)"') + '</g>';
    o += gleg(g, 104, 1, 134) + gleg(g, 160, 1, 130) + gleg(g, 86, 0, 136) + gleg(g, 140, 0, 134);
    o += g.ao(112, 152, 34, 7, 0, .45) + g.ao(150, 150, 28, 6, 0, .4);
    o += g.half('b');
    var bd = 'M43 96 C43 112 51 125 61 133 C66 146 80 153 108 153 C142 154 171 150 180 134 C188 120 182 103 164 99 C148 95 128 96 112 100 C104 102 98 99 94 92 L60 88Z';
    o += '<g transform="translate(120 153) scale(' + f(k) + ') translate(-120 -153)">';
    o += g.part('bd', bd, 'tan', { hx: 70, hy: 108, hrx: 16, hry: 7, hrot: -40, ha: .7,
      inner: g.cf(112, 156, 44, 16, 1) + g.ao(60, 100, 16, 8, 0, .3) + g.sp(150, 108, 24, 6, -8, .35) +
        g.cf(176, 124, 11, 16, .95) + '<path d="M70 140 C96 148 140 148 170 138" fill="none" stroke="#8A5E3F" stroke-width="3" stroke-linecap="round" opacity=".28"/>' });
    o += '</g>';
    /* a collar of small flowers (Jazani) round her neck */
    o += '<g transform="rotate(' + f(-drp * 3) + ' 70 120)">' + g.part('co', 'M45 112 C54 124 72 130 92 124 L94 134 C74 140 52 134 43 122Z', 'lav', { hx: 58, hy: 122, hrx: 8, hry: 3, hrot: 20, ha: .4, bounce: false }) +
      '<path d="M47 118 C57 128 74 132 91 128" fill="none" stroke="#F3C44F" stroke-width="2.4" stroke-linecap="round"/>' + g.e(70, 134, 4.4, 4.4, 'gold') + '</g>';
    o += g.half('f');
    o += '<g transform="rotate(' + f(hr) + ' 66 104)">';
    o += lyre(g, 'h1', 'M48 54 C42 42 46 28 56 22 C52 32 52 42 58 56Z', 56, 22, 'M46.6 47 l8.6 -1.4 M46 40 l7.8 -1.4 M48 33 l6.4 -1.2') + lyre(g, 'h2', 'M72 52 C72 40 80 28 90 24 C86 32 84 42 82 54Z', 90, 24, 'M71.6 46 l9.4 -.4 M73 39 l8 -1.6 M77 32 l6.2 -2');
    o += gEar(g, 'e1', 32, 70, -44, drp * -18) + gEar(g, 'e2', 88, 64, 40, drp * 30);
    var hd = 'M27 78 C25 56 42 43 60 43 C80 43 92 58 90 78 C88 97 76 107 58 107 C40 107 29 97 27 78Z';
    o += g.part('hd', hd, 'tan', { hx: 42, hy: 56, hrx: 11, hry: 6, hrot: -35, ha: .8, inner: g.ao(82, 96, 18, 9, 0, .25) +
      '<path d="M54 46 C50 56 52 64 57 70 C62 64 63 56 60 46Z" fill="#8A5E3F" opacity=".35"/>' });
    o += g.part('mz', 'M30 92 C30 82 42 78 52 79 C64 80 72 86 70 96 C68 106 54 109 44 106 C34 103 30 99 30 92Z', 'mist', { hx: 42, hy: 86, hrx: 7, hry: 3.4, ha: .6 });
    o += '<ellipse cx="37" cy="90" rx="2.2" ry="1.5" fill="#3A2A33"/><ellipse cx="48" cy="88.6" rx="2" ry="1.4" fill="#3A2A33"/>';
    o += '<path d="M32 78 C32 86 34 92 38 98 M64 76 C66 84 66 92 62 98" fill="none" stroke="#6A4630" stroke-width="2.2" stroke-linecap="round" opacity=".5"/>';
    o += g.face({ x: 58, y: 70, s: 1, t: -.4, lash: true, my: 20 });
    o += '</g>';
    return o;
  } });
})(typeof window !== 'undefined' ? window : this);
