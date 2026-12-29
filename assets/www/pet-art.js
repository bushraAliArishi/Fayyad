/* pet-art.js: Fayyad's pet engine. PET.svg(n, opt) returns one inline <svg> (n = 1..12, best to worst); opt.ch picks the character (pet-ch.js).
   "Soft 3D": every body part is a smooth shape filled with a radial gradient lit from the upper left, then a soft highlight, a soft shadow
   where parts meet, a bounce of light on the lower right and a soft contact shadow on the floor. No outlines, no images, no filters, no network:
   it is only strings of SVG, so it runs (and is tested) without a browser. The faces and the props of the 12 moods are shared by every character. */
(function (W) {
  'use strict';
  var INK = '#2A1B4E';
  function f(x) { return Math.round(x * 10) / 10; }

  /* materials: [light, base, shade], used by radial gradients with the light at the upper left */
  var MAT = {
    sand:  ['#FFEBC9', '#F3CF93', '#D3A268'],
    sandd: ['#F2D2A0', '#E0B377', '#BC8851'],
    cream: ['#FFFBF2', '#FCEBCF', '#ECCFA6'],
    brown: ['#BC875C', '#9B6741', '#6F4428'],
    lav:   ['#A58AE8', '#7351C6', '#4E3194'],
    lavl:  ['#EADFFF', '#CDBBF5', '#A98ADB'],
    gold:  ['#FFF0B8', '#F3C44F', '#BB8624'],
    pink:  ['#FFDCE0', '#F7A8B5', '#DC7384'],
    pad:   ['#A58099', '#7E5876', '#593A58'],
    eye:   ['#7060AE', '#2D1E55', '#130A2B'],
    blue:  ['#E6F8FF', '#80CDF5', '#3F9AD6'],
    cloud: ['#F7F8FD', '#CDD3EA', '#9CA5CC'],
    white: ['#FFFFFF', '#F6F1FA', '#D9D0E6'],
    red:   ['#FF9A9D', '#E5484D', '#B02A32'],
    leaf:  ['#B7E8A9', '#6FC27E', '#3C8F5C'],
    leafd: ['#9ADBA0', '#4FAF6E', '#2C7A4D'],
    petal: ['#FFD3E0', '#F58FB0', '#D4557F'],
    petald:['#F9B7CC', '#E27197', '#B73F67'],
    violet:['#D9C6FF', '#A482EA', '#6F49BE'],
    wood:  ['#C99B72', '#A06E48', '#6E4529'],
    grey:  ['#F1EEF6', '#CFC8DD', '#9A90B2'],
    dark:  ['#6A5F86', '#41375F', '#231B3A'],
    orange:['#FFD9A8', '#F4A55E', '#C9722C'],
    fbr:   ['#BC9370', '#8A5E3F', '#59381F'],
    fbd:   ['#82614A', '#523829', '#2F1E15'],
    mist:  ['#FFFFFF', '#F4EEF8', '#D8CDE6'],
    tan:   ['#F6D9AC', '#E2B27A', '#B98450'],
    ginger:['#FFC58A', '#F2994A', '#C26A22'],
    gingerd:['#F0A765', '#DA7E32', '#A8561A'],
    charcoal:['#7C7390', '#4B4263', '#2A223F'],
    terra: ['#FBD2B4', '#E8A07A', '#B96B48'],
    date:  ['#C98A5E', '#8A4F2E', '#55301B'],
    frond: ['#B5EBA6', '#58B86D', '#2E8052'],
    bud:   ['#F5E9FF', '#BC9BEF', '#7F58CE']
  };
  MAT.bract = ['#FFFDF2', '#F4E4A8', '#CDB062'];
  MAT.bractd = ['#F6E9B4', '#E6CF84', '#B79A48'];
  MAT.cherry = ['#FF8F8F', '#D8343C', '#8E1B26'];
  MAT.glossy = ['#7FCB8F', '#2F8A55', '#175B38'];
  MAT.spot = ['#7A5B49', '#4A3428', '#2A1C15'];
  /* the ten animals of 1.11.0 (pet-dual.js) */
  MAT.wolf = ['#E6DFD3', '#B5AB9B', '#786F60'];
  MAT.wolfd = ['#B9AE9C', '#8A7F70', '#574E43'];
  MAT.olive = ['#E9E6B0', '#BDBA72', '#898743'];
  MAT.hoop = ['#FBDDBD', '#EBAE7E', '#C07F4E'];
  MAT.chest = ['#D98B55', '#B5632F', '#7C3F18'];
  MAT.coal = ['#6A6280', '#3A3252', '#1B1530'];
  MAT.horn = ['#EADFC4', '#C4B28A', '#8C7852'];
  MAT.feather = ['#FFF1DE', '#EBD2B0', '#C9A57C'];
  MAT.ostn = ['#F4D3CC', '#DDA79E', '#AA6F68'];
  var MATK = Object.keys(MAT);

  /* only the gradients a drawing really uses are written into it (the page may hold a dozen drawings at once) */
  function defsFor(uid, used, extra) {
    var o = '', i, k, c, id, has = function (x) { return used.indexOf('url(#' + uid + x + ')') >= 0; };
    for (i = 0; i < MATK.length; i++) {
      k = MATK[i]; c = MAT[k];
      if (!has('m' + k)) continue;
      o += '<radialGradient id="' + uid + 'm' + k + '" cx=".36" cy=".3" r=".82" fx=".3" fy=".22"><stop offset="0" stop-color="' + c[0] + '"/><stop offset=".55" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></radialGradient>';
    }
    var X = [
      ['sp', '<radialGradient id="' + uid + 'sp"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'],
      ['ao', '<radialGradient id="' + uid + 'ao"><stop offset="0" stop-color="#3A2465" stop-opacity=".62"/><stop offset="1" stop-color="#3A2465" stop-opacity="0"/></radialGradient>'],
      ['gs', '<radialGradient id="' + uid + 'gs"><stop offset="0" stop-color="#2A1B4E" stop-opacity=".4"/><stop offset=".6" stop-color="#2A1B4E" stop-opacity=".16"/><stop offset="1" stop-color="#2A1B4E" stop-opacity="0"/></radialGradient>'],
      ['ch', '<radialGradient id="' + uid + 'ch"><stop offset="0" stop-color="#FF7F9C" stop-opacity=".8"/><stop offset="1" stop-color="#FF7F9C" stop-opacity="0"/></radialGradient>'],
      ['cf', '<radialGradient id="' + uid + 'cf"><stop offset="0" stop-color="#FFF8E6" stop-opacity=".9"/><stop offset="1" stop-color="#FFF8E6" stop-opacity="0"/></radialGradient>'],
      ['tf', '<radialGradient id="' + uid + 'tf"><stop offset="0" stop-color="#C98F58" stop-opacity=".75"/><stop offset="1" stop-color="#C98F58" stop-opacity="0"/></radialGradient>'],
      ['bn', '<radialGradient id="' + uid + 'bn" cx=".8" cy=".92" r=".5"><stop offset="0" stop-color="#FFC98A" stop-opacity=".55"/><stop offset="1" stop-color="#FFC98A" stop-opacity="0"/></radialGradient>']
    ];
    for (i = 0; i < X.length; i++) if (has(X[i][0])) o += X[i][1];
    return o + (extra || '');
  }

  /* one drawing context per svg: gradients are named with the uid so several pets can live on one page */
  /* the trim colours of the pot rims and the camel's blanket follow her identity: n = Najdi (Sadu gold), j = Jazani / southern (bright colours), m = both */
  var PAT = { n: ['gold'], j: ['red', 'blue', 'leaf', 'gold'], m: ['gold', 'red', 'gold', 'blue', 'gold', 'leaf'] };
  function ctx(uid, m, flat, pat) {
    var g = { u: uid, m: m, A: {}, clips: '', flat: !!flat, pat: PAT[pat] ? pat : 'm' };
    g.dm = function (i) { var s = PAT[g.pat]; return s[((i | 0) % s.length + s.length) % s.length]; };
    /* flat mode (used once, offline, to bake the pixel sprites): every material is its plain base colour and soft light and shadow are left out */
    g.url = function (k) {
      if (!flat) return 'url(#' + uid + k + ')';
      return k.charAt(0) === 'm' && MAT[k.slice(1)] ? MAT[k.slice(1)][1] : 'none';
    };
    g.sw = function (w) { return flat ? w * 1.7 : w; };
    g.p = function (d, mat, extra) { return '<path d="' + d + '" fill="' + g.url('m' + mat) + '"' + (extra || '') + '/>'; };
    g.e = function (cx, cy, rx, ry, mat, extra) { return '<ellipse cx="' + f(cx) + '" cy="' + f(cy) + '" rx="' + f(rx) + '" ry="' + f(ry) + '" fill="' + g.url('m' + mat) + '"' + (extra || '') + '/>'; };
    /* a soft highlight (a) or a soft shadow (ao): a radial fade inside an ellipse, rotated by rot degrees */
    function soft(id, cx, cy, rx, ry, rot, a) {
      if (flat) return id === 'ch' && a > .3 ? '<ellipse cx="' + f(cx) + '" cy="' + f(cy) + '" rx="' + f(rx * .5) + '" ry="' + f(ry * .42) + '" fill="#F7A8B5"/>' : '';
      return '<ellipse cx="' + f(cx) + '" cy="' + f(cy) + '" rx="' + f(rx) + '" ry="' + f(ry) + '" fill="' + g.url(id) + '"' + (a < 1 ? ' opacity="' + a + '"' : '') + (rot ? ' transform="rotate(' + rot + ' ' + f(cx) + ' ' + f(cy) + ')"' : '') + '/>';
    }
    g.sp = function (cx, cy, rx, ry, rot, a) { return soft('sp', cx, cy, rx, ry, rot, a == null ? .8 : a); };
    g.ao = function (cx, cy, rx, ry, rot, a) { return soft('ao', cx, cy, rx, ry, rot, a == null ? .5 : a); };
    g.bn = function (cx, cy, rx, ry, rot, a) { return soft('bn', cx, cy, rx, ry, rot, a == null ? 1 : a); };
    g.cf = function (cx, cy, rx, ry, a) { return soft('cf', cx, cy, rx, ry, 0, a == null ? 1 : a); };
    g.tf = function (cx, cy, rx, ry, a) { return soft('tf', cx, cy, rx, ry, 0, a == null ? 1 : a); };
    g.cheek = function (cx, cy, rx, ry, a) { return soft('ch', cx, cy, rx, ry, 0, a); };
    /* a clip path from a shape: returns the attribute to put on the group that must stay inside it */
    g.clip = function (name, d) { g.clips += '<clipPath id="' + uid + 'k' + name + '"><path d="' + d + '"/></clipPath>'; return ' clip-path="url(#' + uid + 'k' + name + ')"'; };
    /* a part with its light: the shape, a soft highlight at the upper left, a soft bounce at the lower right (both stay inside the shape) */
    g.part = function (name, d, mat, o) {
      o = o || {};
      var s = g.p(d, mat, o.extra), inner = '';
      if (o.hl !== false && o.hx != null) inner += g.sp(o.hx, o.hy, o.hrx, o.hry, o.hrot || -25, o.ha);
      if (o.bounce !== false && !flat) inner += '<path d="' + d + '" fill="' + g.url('bn') + '"/>';
      if (o.inner) inner += o.inner;
      return s + (inner ? '<g' + g.clip(name, d) + '>' + inner + '</g>' : '');
    };
    return g;
  }

  /* ---------- faces: the same twelve moods for every animal ---------- */
  var DK = '#2D1E55';
  function lashes(side) {
    var o = '<g stroke="' + DK + '" stroke-width="1.7" stroke-linecap="round" fill="none">';
    o += '<path d="M' + (side * 6.4) + ' -6.4 L' + (side * 10.6) + ' -9.4"/><path d="M' + (side * 7.8) + ' -3 L' + (side * 12.4) + ' -4.4"/>';
    return o + '</g>';
  }
  function eye(g, kind, side, lash) {
    var o = '', blink = true;
    if (kind === 'round' || kind === 'cry') {
      o = g.e(0, 0, 7.2, 8.4, 'eye') + '<ellipse cx="-2.4" cy="-3.3" rx="2.7" ry="3.1" fill="#fff" opacity=".96"/><circle cx="2.8" cy="3.4" r="1.3" fill="#fff" opacity=".7"/>';
      if (kind === 'cry') o += '<ellipse cx="0" cy="5.6" rx="6" ry="2.8" fill="#8FD6FF" opacity=".5"/>' +
        '<g class="pt-tear"><path d="M' + (side * .6) + ' 8 C' + (side * 2.2) + ' 12 ' + (side * 3) + ' 14 ' + (side * 1.8) + ' 17 C' + (side * .2) + ' 19.4 -2.2 18 -2 15.4 C-1.8 12.6 -.8 11 ' + (side * .6) + ' 8Z" fill="' + g.url('mblue') + '"/></g>';
    } else if (kind === 'coin') {
      o = g.e(0, 0, 8.8, 8.8, 'gold') + '<circle r="5.6" fill="none" stroke="#B98424" stroke-width="1.5" opacity=".75"/>' + g.sp(-3, -3.4, 3.6, 2.6, -30, .95) +
        '<g class="pt-tw"><path d="M3.4 1.2 L4.4 3.8 L7 4.8 L4.4 5.8 L3.4 8.4 L2.4 5.8 L-.2 4.8 L2.4 3.8Z" fill="#fff" opacity=".9" transform="translate(-1.5 -3.4) scale(.55)"/></g>';
    } else if (kind === 'arc') {
      blink = false; o = '<path d="M-7.6 2.6 Q0 -8.2 7.6 2.6" fill="none" stroke="' + DK + '" stroke-width="' + g.sw(3.6) + '" stroke-linecap="round"/>';
    } else if (kind === 'calm') {
      blink = false; o = '<path d="M-7.4 -1.2 Q0 7.6 7.4 -1.2" fill="none" stroke="' + DK + '" stroke-width="' + g.sw(3.4) + '" stroke-linecap="round"/>';
    } else if (kind === 'look') {
      o = g.e(0, 0, 8.4, 9.4, 'white') + '<ellipse cx="-2.6" cy="2.6" rx="4.4" ry="5" fill="' + g.url('meye') + '"/><circle cx="-4" cy="0.6" r="1.5" fill="#fff" opacity=".92"/>';
    } else if (kind === 'spiral') {
      blink = false; o = '<g class="pt-spin"><path d="M0 0 m-1 0 a1 1 0 1 1 2 0 a2.4 2.4 0 1 1 -4.8 0 a4 4 0 1 1 8 0 a5.6 5.6 0 1 1 -11.2 0 a7.2 7.2 0 1 1 14.4 0" fill="none" stroke="' + DK + '" stroke-width="2" stroke-linecap="round"/></g>';
    }
    if (lash && kind !== 'arc' && kind !== 'calm' && kind !== 'spiral') o += lashes(side);
    return blink ? '<g class="pt-blink">' + o + '</g>' : '<g>' + o + '</g>';
  }
  var MOUTH = '#5B1F3C';
  function mouth(g, kind) {
    var st = ' fill="none" stroke="' + MOUTH + '" stroke-width="' + g.sw(2.8) + '" stroke-linecap="round" stroke-linejoin="round"';
    switch (kind) {
      case 'grin': return '<path d="M-9.5 -1 Q0 15 9.5 -1 Q0 2.6 -9.5 -1Z" fill="' + MOUTH + '"/><path d="M-5 5.6 Q0 2.4 5 5.6 Q0 11.4 -5 5.6Z" fill="#FF8FA3"/>';
      case 'open': return '<path d="M-7 -.6 Q0 12.6 7 -.6 Q0 2 -7 -.6Z" fill="' + MOUTH + '"/><path d="M-3.4 4.6 Q0 2.6 3.4 4.6 Q0 8.4 -3.4 4.6Z" fill="#FF8FA3"/>';
      case 'smile': return '<path d="M-6 .6 Q0 7.6 6 .6"' + st + '/>';
      case 'flat': return '<path d="M-4.6 3 H4.6"' + st + '/>';
      case 'wave': return '<path d="M-7.4 3.6 Q-3.7 -.8 0 3.6 T7.4 3.6"' + st + '/>';
      case 'oh': return '<ellipse cx="0" cy="3.4" rx="3.2" ry="4" fill="' + MOUTH + '"/><ellipse cx="0" cy="5" rx="1.8" ry="1.6" fill="#FF8FA3"/>';
      case 'frown': return '<path d="M-6.6 6 Q0 -1.4 6.6 6"' + st + '/>';
      case 'shock': return '<ellipse cx="0" cy="4" rx="4.6" ry="6" fill="' + MOUTH + '"/><ellipse cx="0" cy="7" rx="2.6" ry="2.2" fill="#FF8FA3"/>';
    }
    return '';
  }
  function brows(g, kind) {
    if (!kind) return '';
    var up = kind === 'sad' ? 17.4 : 15.2, st = ' fill="none" stroke="#4B3A6E" stroke-width="' + g.sw(2.5) + '" stroke-linecap="round" opacity=".85"';
    return '<path d="M-10.8 -10.4 Q-6.4 -12 -2.4 -' + up + '"' + st + '/><path d="M10.8 -10.4 Q6.4 -12 2.4 -' + up + '"' + st + '/>';
  }
  /* a = {x, y} face centre, s scale, r tilt in degrees, t turn -1 (looking left) .. 1, lash, ex eye spacing, my mouth height */
  function face(g, a) {
    var m = g.m, s = a.s || 1, ex = a.ex || 13, my = a.my == null ? 15 : a.my, t = a.t || 0, tl = 1, tr = 1;
    if (t < 0) tl = 1 + t * .16; else tr = 1 - t * .16;
    var o = '<g transform="translate(' + f(a.x) + ' ' + f(a.y) + ') rotate(' + (a.r || 0) + ') scale(' + s + ')">';
    o += g.cheek(-ex - 8 + t * 3, 10, 10.5, 7, m.blush) + g.cheek(ex + 8 + t * 3, 10, 10.5, 7, m.blush);
    o += '<g transform="translate(' + f(-ex + t * 3.4) + ' 0) scale(' + f(tl) + ' 1)">' + eye(g, m.eyes, -1, a.lash) + '</g>';
    o += '<g transform="translate(' + f(ex + t * 3.4) + ' 0) scale(' + f(tr) + ' 1)">' + eye(g, m.eyes, 1, a.lash) + '</g>';
    o += '<g transform="translate(' + f(t * 3.4) + ' 0)">' + brows(g, m.brows) + '</g>';
    if (!a.nm) o += '<g transform="translate(' + f(t * 4.4) + ' ' + my + ')">' + mouth(g, m.mouth) + '</g>';
    return o + '</g>';
  }

  /* ---------- the twelve moods (n = 1 richest .. 9 on the line, 10..12 in debt, 12 drowning) ---------- */
  var MOOD = {
    1:  { fat: 1,   perk: 1,   eyes: 'coin',   mouth: 'grin',  blush: .85, anim: 'pt-hop' },
    2:  { fat: .96, perk: 1,   eyes: 'arc',    mouth: 'grin',  blush: .85, anim: 'pt-hop' },
    3:  { fat: .92, perk: 1,   eyes: 'arc',    mouth: 'open',  blush: .8,  anim: 'pt-hop' },
    4:  { fat: .84, perk: .9,  eyes: 'calm',   mouth: 'smile', blush: .65, anim: 'pt-bob' },
    5:  { fat: .74, perk: .8,  eyes: 'round',  mouth: 'flat',  blush: .4,  anim: 'pt-bob' },
    6:  { fat: .66, perk: .66, eyes: 'look',   mouth: 'flat',  blush: .34, anim: 'pt-bob' },
    7:  { fat: .6,  perk: .5,  eyes: 'round',  mouth: 'wave',  blush: .3,  anim: 'pt-bob', brows: 'worry' },
    8:  { fat: .5,  perk: .4,  eyes: 'round',  mouth: 'oh',    blush: .24, anim: 'pt-shiver', brows: 'worry', droop: .25 },
    9:  { fat: .4,  perk: .3,  eyes: 'look',   mouth: 'oh',    blush: .2,  anim: 'pt-shiver', brows: 'sad', droop: .5 },
    10: { fat: .34, perk: .12, eyes: 'look',   mouth: 'frown', blush: .15, anim: 'pt-bob', brows: 'sad', droop: .8 },
    11: { fat: .3,  perk: 0,   eyes: 'cry',    mouth: 'frown', blush: .12, anim: 'pt-bob', brows: 'sad', droop: 1 },
    12: { fat: .22, perk: 0,   eyes: 'spiral', mouth: 'shock', blush: .08, anim: 'pt-float', droop: 1, ring: 1 }
  };
  var STAGE = {
    1: ['#FFF4D2', '#F5D687'], 2: ['#FFEDF3', '#F7CBE0'], 3: ['#F8E9FF', '#DDC8F8'], 4: ['#F0E9FB', '#D9CCF1'], 5: ['#EEEBF5', '#DAD5E8'], 6: ['#EAE7F2', '#D5CFE3'],
    7: ['#E6E3F0', '#D0CBDF'], 8: ['#E2DEEC', '#C9C3DA'], 9: ['#DED9E8', '#BFB7D2'], 10: ['#D5D6E6', '#B4BAD6'], 11: ['#CBD0E2', '#A9B2D0'], 12: ['#C5E5F6', '#8EC6EA']
  };

  /* ---------- small soft things ---------- */
  function sparkle(g, x, y, s, mat, dly) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path class="pt-tw" style="animation-delay:' + (dly || 0) + 's" d="M0 -8 Q1.2 -1.2 8 0 Q1.2 1.2 0 8 Q-1.2 1.2 -8 0 Q-1.2 -1.2 0 -8Z" fill="' + g.url('m' + mat) + '"/></g>';
  }
  function coin(g, x, y, r, dly) {
    return '<g class="pt-fall" style="animation-delay:' + (dly || 0) + 's"><g transform="translate(' + x + ' ' + y + ')">' + g.e(0, 0, r, r, 'gold') +
      '<circle r="' + f(r * .62) + '" fill="none" stroke="#B98424" stroke-width="1.2" opacity=".7"/>' + g.sp(-r * .3, -r * .35, r * .42, r * .3, -30, .9) + '</g></g>';
  }
  function heart(g, x, y, s, dly) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><g class="pt-tw" style="animation-delay:' + (dly || 0) + 's">' +
      g.p('M0 6 C-9 -1 -7 -9 0 -5 C7 -9 9 -1 0 6Z', 'pink') + g.sp(-3, -3.4, 2.4, 1.6, -30, .85) + '</g></g>';
  }
  function drop(g, x, y, s, cls, dly) {
    return '<g class="' + cls + '" style="animation-delay:' + (dly || 0) + 's"><g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      g.p('M0 -8 C4 -2 6 1 6 4 A6 6 0 0 1 -6 4 C-6 1 -4 -2 0 -8Z', 'blue') + g.sp(-2, 1, 1.5, 2.4, 15, .9) + '</g></g>';
  }
  function crown(g, x, y, s) {
    var d = 'M-20 7 L-18 -11 L-9 0 L0 -16 L9 0 L18 -11 L20 7 Q0 11 -20 7Z';
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' + g.part('cr', d, 'gold', { hx: -8, hy: -6, hrx: 9, hry: 4, ha: .8 }) +
      g.e(-18, -11, 3.3, 3.3, 'lav') + g.e(0, -16, 3.8, 3.8, 'pink') + g.e(18, -11, 3.3, 3.3, 'lav') +
      '<path d="M-19 4.6 Q0 8.6 19 4.6" fill="none" stroke="#FFF3C4" stroke-width="1.6" stroke-linecap="round" opacity=".8"/></g>';
  }
  /* the Jazani crown: a garland of flowers and basil leaves, like the one the Flower Men of Fifa wear */
  function garland(g, x, y, s) {
    var o = '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">', i, cols = ['petal', 'mist', 'gold', 'violet', 'petal', 'mist', 'gold'];
    o += '<path d="M-24 4 Q0 14 24 4" fill="none" stroke="#2E8052" stroke-width="7" stroke-linecap="round"/><path d="M-24 3 Q0 13 24 3" fill="none" stroke="' + g.url('mleaf') + '" stroke-width="5.4" stroke-linecap="round"/>';
    o += g.p('M-26 4 C-34 -2 -34 -10 -28 -12 C-24 -6 -24 0 -26 4Z', 'frond') + g.p('M26 4 C34 -2 34 -10 28 -12 C24 -6 24 0 26 4Z', 'frond');
    o += g.p('M0 -2 C-6 -12 -4 -20 0 -24 C4 -20 6 -12 0 -2Z', 'leaf');
    for (i = 0; i < 7; i++) {
      var fx = -21 + i * 7, fy = 3 + Math.pow(fx / 24, 2) * 0 + (1 - Math.pow(fx / 24, 2)) * 5.4 - 3;
      o += g.e(fx, fy, 4.6, 4.6, cols[i]) + g.e(fx, fy, 1.7, 1.7, i % 2 ? 'petald' : 'gold');
    }
    return o + '</g>';
  }
  function finjan(g, x, y) {
    var cup = 'M4 8 H30 Q30 24 17 24 Q4 24 4 8Z';
    return '<g transform="translate(' + x + ' ' + y + ')"><ellipse cx="17" cy="25" rx="20" ry="4.2" fill="' + g.url('gs') + '"/>' + g.part('fj', cup, 'white', { hx: 10, hy: 12, hrx: 5, hry: 7, ha: .6 }) +
      '<path d="M4 8 H30" stroke="' + '#E9B946' + '" stroke-width="3.2" stroke-linecap="round"/><ellipse cx="17" cy="8.8" rx="12.6" ry="2.5" fill="#7B4A32"/><ellipse cx="14" cy="8.4" rx="4" ry="1" fill="#C98C62" opacity=".7"/></g>' +
      '<g fill="none" stroke="#9C84DE" stroke-width="2.6" stroke-linecap="round" opacity=".85"><path class="pt-steam" d="M' + (x + 12) + ' ' + (y - 2) + ' q-4 -6 0 -11 q4 -5 0 -10"/><path class="pt-steam" style="animation-delay:.8s" d="M' + (x + 21) + ' ' + (y - 2) + ' q-4 -6 0 -11 q4 -5 0 -10"/></g>';
  }
  function dateFruit(g, x, y) {
    return '<g transform="translate(' + x + ' ' + y + ')"><ellipse cx="14" cy="13.4" rx="16" ry="3.2" fill="' + g.url('gs') + '"/><g class="pt-bob">' +
      g.e(14, 6, 11, 7, 'brown', ' transform="rotate(-16 14 6)"') + g.sp(10, 3, 4.4, 2, -16, .85) + '<path d="M8 4 q5 -4 10 -1" stroke="#E2B08C" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".7"/></g></g>';
  }
  function cloudP(g, x, y, s) {
    var d = 'M20 22 C10 22 6 32 12 38 C4 41 6 53 18 53 L82 53 C95 53 98 41 88 37 C92 26 80 19 72 26 C68 14 44 12 40 24 C34 18 24 18 20 22Z';
    return '<g class="pt-bob"><g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' + g.part('cl', d, 'cloud', { hx: 38, hy: 26, hrx: 22, hry: 9, ha: .8 }) + '</g></g>';
  }
  function purse(g, x, y) {
    var d = 'M5 15 Q5 26 19 26 Q33 26 33 15 Q33 9 27 8 L11 8 Q5 9 5 15Z';
    return '<g transform="translate(' + x + ' ' + y + ')"><ellipse cx="19" cy="26" rx="19" ry="3.8" fill="' + g.url('gs') + '"/>' + g.part('pu', d, 'lav', { hx: 13, hy: 14, hrx: 6, hry: 8, ha: .6 }) +
      '<ellipse cx="19" cy="8" rx="9.5" ry="3.2" fill="' + DK + '"/><path d="M11 8 Q19 13 27 8" fill="none" stroke="#F3C44F" stroke-width="2.4" stroke-linecap="round"/></g>';
  }
  function moth(x, y) {
    return '<g transform="translate(' + x + ' ' + y + ')"><g class="pt-drift"><g class="pt-moth"><ellipse cx="-5" cy="0" rx="5.4" ry="3.6" transform="rotate(-22 -5 0)" fill="#fff" opacity=".95"/><ellipse cx="5" cy="0" rx="5.4" ry="3.6" transform="rotate(22 5 0)" fill="#fff" opacity=".95"/></g><circle r="1.6" fill="' + DK + '"/></g></g>';
  }
  /* the balloon of the overjoyed mood: a glossy red balloon on a string, drifting up and down */
  function balloon(g, x, y) {
    var d = 'M0 -22 C13 -22 18 -9 15 3 C12 14 5 19 0 21 C-5 19 -12 14 -15 3 C-18 -9 -13 -22 0 -22Z';
    return '<g class="pt-drift"><g transform="translate(' + x + ' ' + y + ')">' +
      '<path d="M0 25 C-5 33 5 39 0 47 C-4 53 2 57 0 63" fill="none" stroke="#7A6AA8" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>' +
      g.part('bal', d, 'red', { hx: -5, hy: -10, hrx: 5, hry: 8, hrot: -20, ha: .85 }) + g.p('M-3.6 22 L3.6 22 L0 27.5Z', 'red') + '</g></g>';
  }
  /* the last coin of the careful mood: one coin standing on the floor, bobbing a little */
  function loneCoin(g, x, y) {
    return '<g transform="translate(' + x + ' ' + y + ')"><ellipse cx="0" cy="14" rx="13" ry="3.4" fill="' + g.url('gs') + '"/><g class="pt-bob">' +
      g.e(0, 0, 13, 13, 'gold') + '<circle r="8" fill="none" stroke="#B98424" stroke-width="1.6" opacity=".7"/>' + g.sp(-4, -5, 5, 3.6, -30, .9) +
      '<path d="M-2.6 -4.4 H2.6 M0 -4.4 V5" stroke="#B98424" stroke-width="1.8" stroke-linecap="round" opacity=".6"/></g></g>';
  }
  function water(g) {
    var d = 'M-60 158 Q-45 150 -30 158 T0 158 T30 158 T60 158 T90 158 T120 158 T150 158 T180 158 T210 158 T240 158 L240 205 L-60 205Z';
    var d2 = 'M-60 167 Q-45 161 -30 167 T0 167 T30 167 T60 167 T90 167 T120 167 T150 167 T180 167 T210 167 T240 167 L240 205 L-60 205Z';
    return '<g><g class="pt-wave"><path d="' + d + '" fill="' + g.url('wa') + '" opacity=".96"/></g><g class="pt-wave" style="animation-duration:4.4s;animation-direction:reverse"><path d="' + d2 + '" fill="' + g.url('wb') + '" opacity=".95"/></g></g>';
  }
  /* the lifebuoy round her middle: the back half is drawn behind the body, the front half in front of it */
  function ring(g, half) {
    var a = g.A.ring || { cx: 112, cy: 143, rx: 52, ry: 13 }, d = half === 'b' ? 'M' + (a.cx - a.rx) + ' ' + a.cy + ' A' + a.rx + ' ' + a.ry + ' 0 0 1 ' + (a.cx + a.rx) + ' ' + a.cy : 'M' + (a.cx - a.rx) + ' ' + a.cy + ' A' + a.rx + ' ' + a.ry + ' 0 0 0 ' + (a.cx + a.rx) + ' ' + a.cy;
    return '<path d="' + d + '" fill="none" stroke="#B02A32" stroke-width="13" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="' + g.url('mred') + '" stroke-width="11" stroke-linecap="round"/>' +
      '<path d="' + d + '" fill="none" stroke="#fff" stroke-width="11" stroke-dasharray="13 24" stroke-dashoffset="' + (half === 'b' ? 6 : 14) + '"/>' +
      (half === 'f' ? '<path d="M' + (a.cx - a.rx * .6) + ' ' + (a.cy + a.ry * .78) + ' q' + (a.rx * .3) + ' 4 ' + (a.rx * .8) + ' 4.4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>' : '');
  }

  /* the props of each mood; they sit on the anchors the character gave (g.A): hat, sweat, top, cx, belly */
  function props(g, n) {
    var A = g.A, o = '', h = A.hat || { x: 62, y: 44, s: 1 }; h = { x: h.x, y: Math.max(h.y, 27), s: h.s }; var  tx = A.cx || 112, ty = A.top == null ? 20 : A.top;
    if (n === 1) {
      o += g.pat === 'j' ? garland(g, h.x, h.y + 4, h.s) : crown(g, h.x, h.y, h.s);
      o += coin(g, 150, 40, 7, 0) + coin(g, 178, 62, 6, .9) + coin(g, 124, 30, 5.5, 1.6) + coin(g, 26, 100, 6, .5);
      o += sparkle(g, 176, 36, .9, 'white', .3) + sparkle(g, 20, 62, .8, 'white', 1.2) + sparkle(g, 160, 100, .6, 'white', .7);
    } else if (n === 2) {
      o += balloon(g, 170, 48) + sparkle(g, 142, 24, .9, 'gold', 0) + sparkle(g, 24, 104, .8, 'gold', .4) + sparkle(g, 28, 56, .7, 'violet', .8);
    } else if (n === 3) {
      o += sparkle(g, 150, 44, 1, 'gold', 0) + sparkle(g, 176, 78, .7, 'violet', .8) + sparkle(g, 24, 104, .8, 'gold', .4) + heart(g, 130, 22, 1, .6) + heart(g, 180, 46, .7, 1.2);
    } else if (n === 4) {
      o += finjan(g, 14, 142) + sparkle(g, 166, 60, .7, 'gold', .2);
    } else if (n === 6) {
      o += loneCoin(g, 30, 150);
    } else if (n === 7) {
      var sw = A.sweat || { x: 100, y: 52 };
      o += drop(g, sw.x, sw.y, 1, 'pt-drip', 0);
    } else if (n === 8) {
      var sw2 = A.sweat || { x: 100, y: 52 };
      o += drop(g, sw2.x, sw2.y, 1, 'pt-drip', 0) + drop(g, sw2.x + 22, sw2.y + 8, .85, 'pt-drip', .9);
    } else if (n === 9) {
      if (A.belly) o += '<g fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round" opacity=".5"><path class="pt-growl" d="M' + (A.belly.x - 8) + ' ' + A.belly.y + ' q3 -3 6 0 t6 0 t6 0"/><path class="pt-growl" style="animation-delay:.5s" d="M' + (A.belly.x - 4) + ' ' + (A.belly.y + 6) + ' q3 -3 6 0 t6 0"/></g>';
      o += dateFruit(g, 14, 158) + sparkle(g, 14, 150, .7, 'white', 0);
    } else if (n === 10) {
      o += cloudP(g, tx - 6, Math.max(2, ty - 40), .5) + purse(g, 10, 146);
    } else if (n === 11) {
      o += cloudP(g, tx - 12, Math.max(2, ty - 52), .68);
      var cx0 = tx + 1, cy0 = Math.max(2, ty - 52) + 42;
      o += drop(g, cx0, cy0, .8, 'pt-rain', 0) + drop(g, cx0 + 16, cy0, .8, 'pt-rain', .7) + drop(g, cx0 + 32, cy0, .8, 'pt-rain', 1.4) + drop(g, cx0 + 8, cy0, .7, 'pt-rain', 2.1) + drop(g, cx0 + 24, cy0, .7, 'pt-rain', 2.8);
      o += purse(g, 10, 146) + moth(34, 126);
    }
    return o;
  }

  /* ---------- the characters register themselves here (pet-ch.js), each as { id, name, cat, lash, draw(g, m) } ---------- */
  /* no prototype: a character name that arrives from a saved backup ("constructor", "__proto__"...) must not find something every object has */
  var CH = Object.create(null), ORDER = [];
  function add(c) { CH[c.id] = c; ORDER.push(c.id); }

  function svg(n, opt) {
    opt = opt || {};
    n = Math.max(1, Math.min(12, n | 0));
    var m = MOOD[n], id = CH[opt.ch] ? opt.ch : (CH.camel ? 'camel' : ORDER[0]), uid = 'p' + n + (opt.uid || ''), ch = CH[id];
    var flat = !!opt.flat, g = ctx(uid, m, flat, opt.pat), st = STAGE[n], stage = opt.stage !== false && !flat, o = '', inner = '';
    g.ch = id; g.n = n; g.mark = !!opt.mark; g.face = function (a) { return face(g, a); }; g.half = function (h) { return m.ring ? ring(g, h) : ''; };
    var body = ch ? ch.draw(g, m) : '', pr = opt.bare ? '' : props(g, n);   /* both before the defs: their clip paths are collected while they draw */
    if (opt.out) opt.out.A = g.A;
    if (stage) inner += '<rect x="4" y="4" width="192" height="192" rx="44" fill="' + g.url('st') + '"/>';
    inner += '<g' + (stage ? ' clip-path="url(#' + uid + 'kt)"' : '') + '>';
    if (stage) inner += '<ellipse cx="100" cy="64" rx="96" ry="78" fill="' + g.url('gl') + '"/>' + (n === 11 ? '<rect x="4" y="4" width="192" height="192" fill="#6D7599" opacity=".3"/>' : n === 10 ? '<rect x="4" y="4" width="192" height="192" fill="#6D7599" opacity=".14"/>' : '');
    if (!flat) inner += '<ellipse cx="' + (g.A.fx || 108) + '" cy="172" rx="' + (g.A.fw || 66) + '" ry="9.5" fill="' + g.url('gs') + '"/>';
    inner += '<g class="' + (m.anim) + '">' + body + pr + '</g>';
    if (n === 12 && !opt.bare) {
      inner += water(g) + '<g fill="#fff" opacity=".85"><circle class="pt-fall" cx="40" cy="150" r="3"/><circle class="pt-fall" style="animation-delay:1.1s" cx="176" cy="146" r="2.6"/><circle class="pt-fall" style="animation-delay:1.8s" cx="26" cy="132" r="2.2"/></g>';
    }
    inner += '</g>';
    var extra = '<linearGradient id="' + uid + 'st" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + st[0] + '"/><stop offset="1" stop-color="' + st[1] + '"/></linearGradient>' +
      '<radialGradient id="' + uid + 'gl" cx=".5" cy=".28" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + uid + 'wa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ED2F6"/><stop offset="1" stop-color="#5BA9E0"/></linearGradient>' +
      '<linearGradient id="' + uid + 'wb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5FAEE6"/><stop offset="1" stop-color="#3E86C8"/></linearGradient>';
    var xs = '', k, ids = ['st', 'gl', 'wa', 'wb'];
    for (k = 0; k < ids.length; k++) { var q = extra.indexOf('<linearGradient id="' + uid + ids[k] + '"'); if (q < 0) q = extra.indexOf('<radialGradient id="' + uid + ids[k] + '"'); var e = extra.indexOf('</', q); e = extra.indexOf('>', e) + 1; if (inner.indexOf('url(#' + uid + ids[k] + ')') >= 0) xs += extra.slice(q, e); }
    o += '<svg class="pt pt-s' + n + ' pt-c-' + id + '" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"' + (opt.label ? ' role="img" aria-label="' + opt.label + '"' : ' aria-hidden="true"') + (opt.attrs || '') + '>';
    o += '<defs>' + defsFor(uid, inner + body, xs) + (stage ? '<clipPath id="' + uid + 'kt"><rect x="4" y="4" width="192" height="192" rx="44"/></clipPath>' : '') + g.clips + '</defs>';
    return o + inner + '</svg>';
  }

  var CSS = '.pt{display:block;overflow:visible}' +
    '.pt-bob{animation:pt-bob 2.8s ease-in-out infinite}@keyframes pt-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}' +
    '.pt-hop{animation:pt-hop 1.2s ease-in-out infinite}@keyframes pt-hop{0%,100%{transform:translateY(0)}30%{transform:translateY(-10px)}55%{transform:translateY(0)}70%{transform:translateY(-3px)}85%{transform:translateY(0)}}' +
    '.pt-float{animation:pt-float 2.8s ease-in-out infinite}@keyframes pt-float{0%,100%{transform:translateY(0) rotate(-1.2deg)}50%{transform:translateY(6px) rotate(1.2deg)}}' +
    '.pt-shiver{animation:pt-shiver .55s ease-in-out infinite}@keyframes pt-shiver{0%,100%{transform:translateX(0)}25%{transform:translateX(-1px)}75%{transform:translateX(1px)}}' +
    '.pt-blink{transform-box:fill-box;transform-origin:center;animation:pt-blink 4.6s infinite}@keyframes pt-blink{0%,93%,100%{transform:scaleY(1)}96%{transform:scaleY(.08)}}' +
    '.pt-ear{transform-box:fill-box;transform-origin:50% 90%;animation:pt-ear 3.4s ease-in-out infinite}@keyframes pt-ear{0%,86%,100%{transform:rotate(0)}92%{transform:rotate(9deg)}96%{transform:rotate(-5deg)}}' +
    '.pt-tail{transform-box:fill-box;transform-origin:left center;animation:pt-tail 1.7s ease-in-out infinite}@keyframes pt-tail{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(9deg)}}' +
    '.pt-sway{transform-box:fill-box;transform-origin:50% 100%;animation:pt-sway 3.6s ease-in-out infinite}@keyframes pt-sway{0%,100%{transform:rotate(-2.2deg)}50%{transform:rotate(2.2deg)}}' +
    '.pt-breathe{transform-box:fill-box;transform-origin:50% 100%;animation:pt-breathe 3.2s ease-in-out infinite}@keyframes pt-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.025,1.035)}}' +
    '.pt-tw{transform-box:fill-box;transform-origin:center;animation:pt-tw 1.9s ease-in-out infinite}@keyframes pt-tw{0%,100%{transform:scale(.55) rotate(0);opacity:.45}50%{transform:scale(1.1) rotate(18deg);opacity:1}}' +
    '.pt-fall{animation:pt-fall 2.4s linear infinite}@keyframes pt-fall{0%{transform:translateY(-12px);opacity:0}15%{opacity:1}85%{opacity:1}100%{transform:translateY(32px);opacity:0}}' +
    '.pt-rain{animation:pt-rain 1.6s ease-in infinite}@keyframes pt-rain{0%{transform:translateY(0);opacity:0}15%{opacity:1}85%{opacity:1}100%{transform:translateY(56px);opacity:0}}' +
    '.pt-drip{animation:pt-drip 1.9s ease-in infinite}@keyframes pt-drip{0%{transform:translateY(0);opacity:0}15%{opacity:1}100%{transform:translateY(24px);opacity:0}}' +
    '.pt-tear{animation:pt-tear 2.2s ease-in infinite}@keyframes pt-tear{0%{transform:translateY(-3px);opacity:.2}30%{opacity:1}100%{transform:translateY(8px);opacity:.15}}' +
    '.pt-steam{animation:pt-steam 2.6s ease-in-out infinite}@keyframes pt-steam{0%{transform:translateY(5px);opacity:0}30%{opacity:.85}100%{transform:translateY(-9px);opacity:0}}' +
    '.pt-wave{animation:pt-wave 3.2s linear infinite}@keyframes pt-wave{from{transform:translateX(0)}to{transform:translateX(-60px)}}' +
    '.pt-spin{transform-box:fill-box;transform-origin:center;animation:pt-spin 2.6s linear infinite}@keyframes pt-spin{to{transform:rotate(360deg)}}' +
    '.pt-growl{animation:pt-growl 1.4s ease-in-out infinite}@keyframes pt-growl{0%,100%{opacity:.25}50%{opacity:.8}}' +
    '.pt-moth{transform-box:fill-box;transform-origin:center;animation:pt-moth .32s ease-in-out infinite alternate}@keyframes pt-moth{from{transform:scaleX(1)}to{transform:scaleX(.5)}}' +
    '.pt-drift{animation:pt-drift 3.2s ease-in-out infinite}@keyframes pt-drift{0%,100%{transform:translate(0,0)}50%{transform:translate(6px,-7px)}}' +
    '.pt-poke{animation:pt-poke .6s cubic-bezier(.3,1.6,.5,1)}@keyframes pt-poke{0%{transform:scale(1)}30%{transform:scale(1.1,.9)}60%{transform:scale(.96,1.08)}100%{transform:scale(1)}}' +
    '@media (prefers-reduced-motion:reduce){.pt,.pt *{animation:none!important}}body.nomo .pt,body.nomo .pt *{animation:none!important}';

  var api = { svg: svg, css: CSS, count: 12, add: add, chars: function () { return ORDER.map(function (k) { return { id: k, name: CH[k].name, cat: CH[k].cat, reg: CH[k].reg || '' }; }); }, has: function (k) { return !!CH[k]; }, MOOD: MOOD, MAT: MAT, face: face };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else W.PET = api;
})(typeof window !== 'undefined' ? window : this);
