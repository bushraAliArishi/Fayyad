/* games.js (1.23.0): the small games behind الإعدادات → ألعاب. This file holds the page of the games in the settings, the list the games register in,
   and the two first games, drawn on a canvas in chunky pixels:
   «القافلة»      a camel leads a line of camels over a 16 x 22 field and collects dates (rules in games-core.js: GAMEC.snake)
   «صناديق التمر»  a woven mat bounces a date up at rows of crates, three tries, a new pattern every level (GAMEC.crates)
   Both are our own games: own names, own rules, own pictures drawn from the app's colours and its pixel camel. Since 1.23.0 a switch («شكل اللعب») lets them
   wear the plain look the newer games have (flat, quiet colours that ignore the app's looks).
   Newer games add themselves with GAMES.define({...}) (games-host.js holds the screen they share). What this file does: the page of the games in the settings,
   the full-screen game with its buttons, swipe and keys, the loop, a few effects and optional short tones (off until switched on). What it does not do: read or
   change anything of the budget, reach the network, or run any text.
   The only thing written is D.gm = { s: best of the first game, c: best of the second, snd: 1 when the tones are on,
   b: { small numbers kept by the newer games: bests and last choices }, lk: 1 when the old games wear the plain look }. b and lk are left out while they are empty or 0,
   so the value looks as before until they are used. A missing or damaged value counts as 0; keys of b that are not a short lower-case word are dropped.
   While a game is open the phone's back key stops it (first press pauses, the next one leaves), and the game pauses by itself when the page is hidden.
   Every entry point is wrapped; without this file (or without games-core.js) the settings simply have no «ألعاب» row. */
(function (W) {
  'use strict';
  var C = W.GAMEC;
  var DC = W.document;
  if (!C || !DC) return;
  var SN = C.snake, CR = C.crates;

  /* ---------- the words ---------- */
  var NAME = { snake: 'القافلة', crates: 'صناديق التمر' };
  var BLURB = {
    snake: 'جمل يقود القافلة ويجمع التمر. كل تمرة تطوّل الصف، وتمرة ذهبية بعد كل أربع تمرات.',
    crates: 'حصير يرد التمرة لتكسر الصناديق. ثلاث محاولات، وكل مستوى أسرع من اللي قبله.'
  };
  var READY = { snake: 'القافلة جاهزة', crates: 'الصناديق جاهزة' };
  var HOW = {
    snake: 'السحب على الشاشة أو الأزرار أو مفاتيح الأسهم يوجّه الجمل.',
    crates: 'السحب على الشريط أو الأزرار أو مفاتيح الأسهم يحرّك الحصير، ولمسة على الشاشة تطلق التمرة.'
  };

  /* ---------- small helpers ---------- */
  function reduced() {
    try { return !!(DC.body && DC.body.classList.contains('nomo')) || !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function icon(n) { try { return typeof W.ic === 'function' ? W.ic(n) : ''; } catch (e) { return ''; } }
  function svg(d, w) { return '<svg viewBox="0 0 24 24" width="' + (w || 24) + '" height="' + (w || 24) + '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>'; }
  var PATH = {
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
    on: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11"/>',
    off: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    u: '<path d="M6 15l6-6 6 6"/>', d: '<path d="M6 9l6 6 6-6"/>', l: '<path d="M15 6l-6 6 6 6"/>', r: '<path d="M9 6l6 6-6 6"/>'
  };

  /* ---------- what is kept: D.gm ---------- */
  var MAXV = 999999;
  var BKEY = /^[a-z][a-z0-9]{0,15}$/, BMAX = 96;
  function num(v) { v = Math.floor(Number(v)); return v > 0 ? Math.min(v, MAXV) : 0; }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  /* b: a fresh plain object holding only short lower-case keys with whole numbers; anything else (a list, text, a key such as __proto__) is dropped */
  function cleanB(b) {
    var out = {}, k, n = 0, v;
    if (!b || typeof b !== 'object' || Array.isArray(b)) return out;
    for (k in b) {
      if (!own(b, k) || !BKEY.test(k) || n >= BMAX) continue;
      v = num(b[k]);
      if (v > 0) { out[k] = v; n++; }
    }
    return out;
  }
  function gm() {
    var g = null;
    try { g = typeof D === 'object' && D && D.gm && typeof D.gm === 'object' ? D.gm : null; } catch (e) { g = null; }
    return { s: num(g && g.s), c: num(g && g.c), snd: g && g.snd === 1 ? 1 : 0, b: cleanB(g && g.b), lk: g && g.lk === 1 ? 1 : 0 };
  }
  /* put({...}) changes only the fields it names (s, c, snd, b, lk); the others stay as they are. The saved value leaves out an empty b and a zero lk. */
  function put(o) {
    try {
      var cur = gm(), n = { s: cur.s, c: cur.c, snd: cur.snd, b: cur.b, lk: cur.lk }, k, out;
      for (k in o) if (own(o, k) && own(n, k)) n[k] = o[k];
      out = { s: num(n.s), c: num(n.c), snd: n.snd === 1 ? 1 : 0 };
      n.b = cleanB(n.b);
      if (Object.keys(n.b).length) out.b = n.b;
      if (n.lk === 1) out.lk = 1;
      D.gm = out;
      if (typeof save === 'function') save();
    } catch (e) { }
  }
  /* a small number kept by a newer game: its best (low = fewer is better) or its last choice */
  function setBest(key, v, low) {
    try {
      if (!BKEY.test(key)) return false;
      var cur = gm(), old = cur.b[key] || 0, nv = num(v), b, ok;
      if (!nv) return false;
      ok = low ? (!old || nv < old) : nv > old;
      if (ok) { b = cur.b; b[key] = nv; put({ b: b }); }
      return ok;
    } catch (e) { return false; }
  }
  /* a last choice (0, 1, 2 ...) is kept one higher than it is, so that a choice of 0 can be told from a choice never made */
  function setPref(key, v) {
    try {
      if (!BKEY.test(key)) return false;
      var b = gm().b;
      b[key] = num(num(v) + 1);
      put({ b: b });
      return true;
    } catch (e) { return false; }
  }
  function getPref(key, def) {
    try { var v = BKEY.test(key) ? gm().b[key] : 0; return v ? v - 1 : def; } catch (e) { return def; }
  }

  /* ---------- the pictures: 8 x 8 pixel sprites written as rows of letters ---------- */
  function rot(rows) {   /* a quarter turn clockwise */
    var n = rows.length, m = rows[0].length, out = [], r, c, s;
    for (c = 0; c < m; c++) { s = ''; for (r = n - 1; r >= 0; r--) s += rows[r].charAt(c); out.push(s); }
    return out;
  }
  function mix(a, b, t) {   /* a colour (#RRGGBB) moved toward another */
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), o = '#', i, p, q, v;
    for (i = 16; i >= 0; i -= 8) { p = (x >> i) & 255; q = (y >> i) & 255; v = Math.round(p + (q - p) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  var HEAD = ['..nnnn..', '.nnDDnn.', '.RRRRRR.', '.SDSSDS.', 'SSSSSSSS', 'DDSssSDD', '..SssS..', '...ss...'];
    var BEAD = ['..SSSS..', '.SSSSSS.', 'SSBBBBSS', 'SSBAABSS', 'SSBAABSS', 'SSBBBBSS', '.SSSSSS.', '..SSSS..'];
  var LONG = ['..FFFF..', '.SBBBBS.', 'SSBBBBSS', 'SSBAABSS', 'SSBAABSS', 'sSBBBBSs', '.sBBBBs.', '..FFFF..'];
  var DATE = ['...kk...', '..dDDd..', '.dDhDDd.', '.dDhDDd.', '.dDDDDd.', '.dDDDDd.', '..dDDd..', '...dd...'];
  var GOLD = [
    ['w..kk..w', '..dDDd..', '.dDhDDd.', '.dDhDDd.', '.dDDDDd.', '.dDDDDd.', '..dDDd..', '...dd...'],
    ['...kk...', '.wdDDd.w', '.dDhDDd.', '.dDhDDd.', '.dDDDDd.', '.dDDDDd.', 'w.dDDd.w', '...dd...']
  ];
  var BALL = ['.WW.', 'WYYy', 'YYyy', '.yy.'];
  var CRATE = ['KKKKKKKKKKKK', 'KLLLLLLLLLLK', 'KBnBBBBBBnBK', 'KBBBBBBBBBBK', 'KddddddddddK', 'KKKKKKKKKKKK'];
  var HARD = ['XXXXXXXXXXXX', 'XGMMMMMMMMGX', 'XMmmmmmmmmMX', 'XMmmmmmmmmMX', 'XGddddddddGX', 'XXXXXXXXXXXX'];
  var HARDC = ['XXXXXXXXXXXX', 'XGMMMMcMMMGX', 'XMmmmcmmmmMX', 'XMmmmmcmmmMX', 'XGdddcdddddX', 'XXXXXXXXXXXX'];
  var SAND = '#EBCB8B';
  var PAL = {
    head: { S: SAND, s: '#C99B55', n: '#C28F4F', D: '#2A1740', R: '#F2B33D' },
    blanket: [['#F2B33D', '#FFE29A'], ['#E5568B', '#FFB3CD'], ['#2FC4B2', '#A5F0E5'], ['#8E6CF0', '#CDBDFF']],
    date: { D: '#C2602E', h: '#F0A25C', d: '#8F3F1C', k: '#5A3014' },
    gold: { D: '#FFD25E', h: '#FFF6C9', d: '#E09A1B', k: '#B87412', w: '#FFFFFF' },
    ball: { W: '#FFFFFF', Y: '#FFE08A', y: '#F2A93B' },
    row: ['#E5568B', '#F2B33D', '#7BD88F', '#2FC4B2', '#8E6CF0', '#EBCB8B'],
    hard: { X: '#150C33', G: '#F2B33D', M: '#A89BE8', m: '#7C6BCB', d: '#5A4AA3', c: '#150C33' },
    mat: { T: '#F7E3B5', F: '#8A5A2B', d: '#8A5A2B', P: '#E5568B', A: '#F2B33D', Q: '#2FC4B2' }
  };
  /* the plain look (1.23.0): the same pictures in flat, quiet colours that belong to no look of the app (no sand, gold or indigo) */
  var PPAL = {
    head: { S: '#E8EAF0', s: '#B6BDCB', n: '#B6BDCB', D: '#181C24', R: '#4DD0E1' },
    blanket: [['#4DD0E1', '#B3EEF5'], ['#FFB74D', '#FFE0B2'], ['#7BE0A1', '#CDF5DC'], ['#8E98AA', '#D5DAE3']],
    date: { D: '#FFB74D', h: '#FFE0B2', d: '#C98A2E', k: '#7A5418' },
    gold: { D: '#7BE0A1', h: '#E1F9EA', d: '#3FA66E', k: '#2B7A4F', w: '#FFFFFF' },
    ball: { W: '#FFFFFF', Y: '#E8EAF0', y: '#B6BDCB' },
    row: ['#4DD0E1', '#7BE0A1', '#FFB74D', '#FF8A80', '#8E98AA', '#E8EAF0'],
    hard: { X: '#0B0D11', G: '#E8EAF0', M: '#8E98AA', m: '#6B7588', d: '#4A5366', c: '#0B0D11' },
    mat: { T: '#E8EAF0', F: '#6B7588', d: '#6B7588', P: '#4DD0E1', A: '#FFB74D', Q: '#7BE0A1' }
  };
  function bodyPal(k, pl) {
    var b = (pl ? PPAL : PAL).blanket[k % 4];
    return { S: pl ? PPAL.head.S : SAND, s: pl ? PPAL.head.s : '#C99B55', B: b[0], A: b[1], F: mix(b[0], '#000000', 0.25) };
  }
  function cratePal(r, pl) { var b = (pl ? PPAL : PAL).row[r % 6]; return { K: mix(b, '#000000', 0.5), L: mix(b, '#FFFFFF', 0.4), B: b, n: mix(b, '#000000', 0.35), d: mix(b, '#000000', 0.2) }; }
  function matRows() {
    var a = '..', b = 'F', c = 'F', x, k = 'PAQ';
    for (x = 0; x < 22; x++) a += 'T';
    a += '..';
    for (x = 0; x < 24; x++) { b += k.charAt(Math.floor(x / 2) % 3); c += k.charAt(Math.floor((x + 2) / 2) % 3); }
    b += 'F'; c += 'F';
    var e = '.F';
    for (x = 0; x < 22; x++) e += 'd';
    return [a, b, c, e + 'F.'];
  }
  var MAT = matRows();
  /* the picture behind a name: { rows, pal }; pl = true gives the plain look */
  function def(name, a, b, pl) {
    var P = pl ? PPAL : PAL;
    switch (name) {
      case 'head': { var r = HEAD, i; for (i = 0; i < a; i++) r = rot(r); return { rows: r, pal: P.head }; }
      case 'body': return { rows: b === 1 ? LONG : b === 2 ? rot(LONG) : BEAD, pal: bodyPal(a, pl) };
      case 'date': return { rows: DATE, pal: P.date };
      case 'gold': return { rows: GOLD[a ? 1 : 0], pal: P.gold };
      case 'ball': return { rows: BALL, pal: P.ball };
      case 'mat': return { rows: MAT, pal: P.mat };
      case 'crate': return a ? { rows: b ? HARDC : HARD, pal: P.hard } : { rows: CRATE, pal: cratePal(b, pl) };
    }
    return { rows: ['.'], pal: {} };
  }
  /* the same picture as SVG rectangles (the page of the games and the lives) */
  function rects(rows, pal, ox, oy) {
    var out = '', y, x, c, run, col;
    for (y = 0; y < rows.length; y++) {
      x = 0;
      while (x < rows[y].length) {
        c = rows[y].charAt(x); col = pal[c];
        if (!col) { x++; continue; }
        run = 1;
        while (x + run < rows[y].length && rows[y].charAt(x + run) === c) run++;
        out += '<rect x="' + (ox + x) + '" y="' + (oy + y) + '" width="' + run + '" height="1" fill="' + col + '"/>';
        x += run;
      }
    }
    return out;
  }
  function pic(name, a, b, ox, oy, pl) { var d = def(name, a, b, pl); return rects(d.rows, d.pal, ox || 0, oy || 0); }
  function svgBox(w, h, inner, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 ' + w + ' ' + h + '" shape-rendering="crispEdges" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  /* the small scenes on the tiles of the settings page */
  function preview(id, pl) {
    var s = '<rect width="64" height="48" fill="' + (pl ? '#181C24' : '#1D1245') + '"/>', i, x, y;
    if (id === 'snake') {
      for (y = 0; y < 6; y++) for (x = 0; x < 8; x++) if ((x + y) % 2) s += '<rect x="' + x * 8 + '" y="' + y * 8 + '" width="8" height="8" fill="' + (pl ? '#1B202A' : '#22164F') + '"/>';
      s += pic('date', 0, 0, 56, 24, pl) + pic('body', 0, 1, 8, 32, pl) + pic('body', 1, 1, 16, 32, pl) + pic('body', 2, 0, 24, 32, pl) + pic('body', 3, 2, 24, 24, pl) + pic('body', 0, 0, 24, 16, pl) + pic('body', 1, 1, 32, 16, pl) + pic('head', 1, 0, 40, 16, pl) + pic('gold', 0, 0, 40, 4, pl);
    } else {
      for (i = 0; i < 4; i++) { s += pic('crate', 0, 0, 4 + i * 15, 5, pl) + pic('crate', 0, 1, 4 + i * 15, 13, pl) + pic('crate', 0, 3, 4 + i * 15, 21, pl); }
      s += pic('crate', 1, 0, 19, 5, pl) + pic('ball', 0, 0, 36, 31, pl) + pic('mat', 0, 0, 22, 40, pl);
    }
    return svgBox(64, 48, s, 'gm-svg');
  }

  /* ---------- the list of games: every game registers here (the two old ones at the end of this file, newer ones with GAMES.define) ---------- */
  var REG = [];
  var IDRE = /^[a-z][a-z0-9]{0,11}$/;
  var HOOKS = ['close', 'live', 'advance', 'start', 'pause', 'resume'];
  function find(id) { var i; for (i = 0; i < REG.length; i++) if (REG[i].id === id) return REG[i]; return null; }
  /* look: 'plain' = always the plain look (the newer games); anything else follows the switch «شكل اللعب» */
  function plainOf(d, g) { return d.look === 'plain' || g.lk === 1; }
  function define(d) {
    try {
      if (!d || typeof d !== 'object' || !IDRE.test(d.id) || typeof d.open !== 'function' || typeof d.preview !== 'function') return false;
      if (typeof d.name !== 'string' || typeof d.blurb !== 'string' || !d.name || /[<>&"]/.test(d.name + d.blurb)) return false;
      var o = {
        id: d.id, name: d.name, blurb: d.blurb, look: d.look === 'plain' ? 'plain' : 'opt', preview: d.preview, open: d.open,
        bestText: typeof d.bestText === 'function' ? d.bestText : function () { return ''; },
        score: typeof d.score === 'function' ? d.score : function () { return 0; },
        sum: typeof d.sum === 'function' ? d.sum : null
      }, i, k;
      for (i = 0; i < HOOKS.length; i++) { k = HOOKS[i]; if (typeof d[k] === 'function') o[k] = d[k]; }
      for (i = 0; i < REG.length; i++) if (REG[i].id === o.id) { REG[i] = o; return true; }
      REG.push(o);
      return true;
    } catch (e) { return false; }
  }

  /* ---------- the page of the games in the settings ---------- */
  function tile(d, g) {
    var pl = plainOf(d, g);
    return '<button type="button" class="gm-tile" data-gm="' + d.id + '"><span class="gm-pv' + (pl ? ' gmp' : '') + '" data-pl="' + (pl ? 1 : 0) + '" aria-hidden="true">' + d.preview(pl) + '</span>' +
      '<span class="gm-tx"><b>' + d.name + '</b><small>' + d.blurb + '</small><em data-gmb="' + d.id + '">' + d.bestText(g) + '</em></span>' +
      '<span class="bt gm-go" aria-hidden="true">بدء</span></button>';
  }
  function bestTxt(v) { return v > 0 ? 'أعلى نتيجة ' + v : 'لم تُلعب بعد'; }
  function settingsHtml() {
    var s = gm(), h = '', i;
    for (i = 0; i < REG.length; i++) h += tile(REG[i], s);
    return '<p class="mut gm-in">ألعاب صغيرة تشتغل بدون إنترنت.</p>' +
      '<div class="gm-list">' + h + '</div>' +
      '<div class="swr"><span><b id="gmll">شكل اللعب</b><small class="mut">تشغيله يعطي القافلة وصناديق التمر الشكل البسيط نفسه: ألوان هادئة وخلفية سادة.</small></span>' +
      '<button class="ink" id="gmlk" type="button" role="switch" aria-checked="' + (s.lk === 1) + '" aria-labelledby="gmll"><span class="ink-fill"></span><span class="ink-knob"></span></button></div>' +
      '<div class="swr"><span><b id="gmsl">الأصوات</b><small class="mut">نغمات قصيرة أثناء اللعب. مطفية في البداية.</small></span>' +
      '<button class="ink" id="gmsnd" type="button" role="switch" aria-checked="' + (s.snd === 1) + '" aria-labelledby="gmsl"><span class="ink-fill"></span><span class="ink-knob"></span></button></div>';
  }
  function refresh() {
    try {
      var s = gm(), i, d, el, pv, pl, sw;
      for (i = 0; i < REG.length; i++) {
        d = REG[i];
        el = DC.querySelector('[data-gmb="' + d.id + '"]');
        if (el) el.textContent = d.bestText(s);
        pv = DC.querySelector('[data-gm="' + d.id + '"] .gm-pv');
        pl = plainOf(d, s);
        if (pv && pv.getAttribute('data-pl') !== (pl ? '1' : '0')) {
          pv.innerHTML = d.preview(pl); pv.setAttribute('data-pl', pl ? '1' : '0');
          if (pl) pv.classList.add('gmp'); else pv.classList.remove('gmp');
        }
      }
      sw = DC.getElementById('gmsnd'); if (sw) sw.setAttribute('aria-checked', s.snd === 1 ? 'true' : 'false');
      sw = DC.getElementById('gmlk'); if (sw) sw.setAttribute('aria-checked', s.lk === 1 ? 'true' : 'false');
    } catch (e) { }
  }
  function wire() {
    try {
      var root = DC.getElementById('sg-games'); if (!root) return;
      Array.prototype.forEach.call(root.querySelectorAll('[data-gm]'), function (t) {
        t.onclick = function () { try { open(t.getAttribute('data-gm')); } catch (e) { } };
      });
      var sw = DC.getElementById('gmsnd'), lk = DC.getElementById('gmlk');
      if (sw) sw.onclick = function () { var s = gm(); put({ snd: s.snd ? 0 : 1 }); refresh(); if (V) sndBtn(); if (!s.snd) { audio(); sfx('eat'); } };
      if (lk) lk.onclick = function () { put({ lk: gm().lk ? 0 : 1 }); refresh(); };
    } catch (e) { }
  }
  /* the line under «ألعاب» in the settings list: the best of the first two games that have one */
  function summary() {
    try {
      var s = gm(), p = [], i, d, v;
      for (i = 0; i < REG.length && p.length < 2; i++) { d = REG[i]; v = d.score(s); if (v) p.push(d.sum ? d.sum(s) : d.name + ' ' + v); }
      return p.length ? p.join(' · ') : 'ألعاب صغيرة بدون إنترنت';
    } catch (e) { return ''; }
  }

  /* ---------- tones (off until switched on) ---------- */
  var AU = null;
  function audio() {
    if (AU) { try { if (AU.state === 'suspended') AU.resume(); } catch (e) { } return AU; }
    try { var A = W.AudioContext || W.webkitAudioContext; if (A) { AU = new A(); if (AU.state === 'suspended') AU.resume(); } } catch (e) { AU = null; }
    return AU;
  }
  var SFX = {
    eat: [[660, 0.06], [880, 0.08]], bonus: [[784, 0.07], [988, 0.07], [1319, 0.12]], bonusnew: [[1319, 0.05]],
    level: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]], over: [[392, 0.14], [330, 0.14], [262, 0.16], [196, 0.3]],
    launch: [[440, 0.06]], wall: [[196, 0.04]], paddle: [[330, 0.05]], tough: [[150, 0.07]], life: [[392, 0.1], [262, 0.2]]
  };
  function tone(seq) {
    try {
      if (!gm().snd) return;
      var a = audio(), t, i, o, g, f;
      if (!a) return;
      t = a.currentTime + 0.005;
      for (i = 0; i < seq.length; i++) {
        f = seq[i];
        o = a.createOscillator(); g = a.createGain();
        o.type = 'square'; o.frequency.value = f[0];
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + f[1]);
        o.connect(g); g.connect(a.destination);
        o.start(t); o.stop(t + f[1] + 0.02);
        t += f[1];
      }
    } catch (e) { }
  }
  function sfx(k, extra) { var q = k === 'brick' ? [[440 + 55 * ((extra || 0) % 8), 0.06]] : SFX[k]; if (q) tone(q); }

  /* ---------- the open game ---------- */
  var V = null;

  function bake(rows, pal, ps) {
    var cv = DC.createElement('canvas'), g, x, y, col;
    cv.width = rows[0].length * ps; cv.height = rows.length * ps;
    g = cv.getContext('2d');
    for (y = 0; y < rows.length; y++) for (x = 0; x < rows[y].length; x++) { col = pal[rows[y].charAt(x)]; if (col) { g.fillStyle = col; g.fillRect(x * ps, y * ps, ps, ps); } }
    return cv;
  }
  function spr(name, a, b) {
    var k = name + ':' + a + ':' + b, c = V.sp[k], d;
    if (!c) { d = def(name, a, b, V.pl); c = V.sp[k] = bake(d.rows, d.pal, V.ps); }
    return c;
  }
  function bakeBg() {
    var ps = V.ps, cv = DC.createElement('canvas'), g, x, y, r;
    cv.width = 128 * ps; cv.height = 176 * ps; g = cv.getContext('2d');
    if (V.pl) {
      /* the plain look: a flat field (the snake field a little chequered), a few quiet dots */
      for (y = 0; y < 22; y++) for (x = 0; x < 16; x++) { g.fillStyle = V.id === 'snake' && (x + y) % 2 ? '#1B202A' : '#181C24'; g.fillRect(x * 8 * ps, y * 8 * ps, 8 * ps, 8 * ps); }
      if (V.id !== 'snake') {
        r = C.rng(99); g.fillStyle = '#262C38';
        for (x = 0; x < 26; x++) g.fillRect(Math.floor(r() * 126) * ps, (66 + Math.floor(r() * 80)) * ps, ps, ps);
      }
    } else if (V.id === 'snake') {
      for (y = 0; y < 22; y++) for (x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#22164F' : '#1D1245'; g.fillRect(x * 8 * ps, y * 8 * ps, 8 * ps, 8 * ps); }
    } else {
      for (y = 0; y < 22; y++) { g.fillStyle = mix('#150C38', '#2B1B68', y / 21); g.fillRect(0, y * 8 * ps, 128 * ps, 8 * ps); }
      r = C.rng(99);
      for (x = 0; x < 26; x++) { g.fillStyle = r() < 0.5 ? '#6F5CC4' : '#9E8CF0'; g.fillRect(Math.floor(r() * 126) * ps, (66 + Math.floor(r() * 80)) * ps, ps, ps); }
      g.fillStyle = '#34207C';
      for (x = 0; x < 128; x++) { y = 164 + Math.round(3 * Math.sin(x / 9) + 2 * Math.sin(x / 4.3)); g.fillRect(x * ps, y * ps, ps, (176 - y) * ps); }
    }
    return cv;
  }

  /* the screen: the page of the game */
  function stat(k, label) { return '<div class="gmv-s"><i>' + label + '</i><b data-gmv-k="' + k + '">0</b></div>'; }
  function shell(id, pl) {
    var isS = id === 'snake', i, lives = '', ctl;
    if (!isS) { for (i = 0; i < 3; i++) lives += '<i class="on">' + svgBox(8, 8, pic('gold', 0, 0, 0, 0, pl), 'gmv-di') + '</i>'; }
    if (isS) {
      ctl = '<div class="gmv-dp"><button type="button" class="gmv-k gmv-ku" data-gmv-t="u" aria-label="أعلى">' + svg(PATH.u, 30) + '</button>' +
        '<button type="button" class="gmv-k gmv-kl" data-gmv-t="l" aria-label="يسار">' + svg(PATH.l, 30) + '</button>' +
        '<button type="button" class="gmv-k gmv-kd" data-gmv-t="d" aria-label="أسفل">' + svg(PATH.d, 30) + '</button>' +
        '<button type="button" class="gmv-k gmv-kr" data-gmv-t="r" aria-label="يمين">' + svg(PATH.r, 30) + '</button></div>';
    } else {
      ctl = '<button type="button" class="gmv-k gmv-hl" data-gmv-h="-1" aria-label="يسار">' + svg(PATH.l, 30) + '</button>' +
        '<div class="gmv-strip" aria-hidden="true"><i class="gmv-thumb">' + svgBox(26, 4, pic('mat', 0, 0, 0, 0, pl), 'gmv-mt') + '</i></div>' +
        '<button type="button" class="gmv-k gmv-hr" data-gmv-h="1" aria-label="يمين">' + svg(PATH.r, 30) + '</button>';
    }
    return '<div class="gmv-in">' +
      '<div class="gmv-top"><button type="button" class="gmv-ib" data-gmv-a="exit" aria-label="خروج">' + svg(PATH.x) + '</button>' +
      '<h2 class="gmv-t" id="gmv-t">' + NAME[id] + '</h2>' +
      '<button type="button" class="gmv-ib" data-gmv-a="snd" aria-label="الأصوات" aria-pressed="false">' + svg(PATH.on) + '</button>' +
      '<button type="button" class="gmv-ib" data-gmv-a="pause" aria-label="إيقاف مؤقت">' + svg(PATH.pause) + '</button></div>' +
      '<div class="gmv-hud">' + stat('score', 'النتيجة') + stat('best', 'أعلى نتيجة') + stat('lv', 'المستوى') +
      (isS ? '' : '<div class="gmv-s gmv-lvs"><i>المحاولات</i><span class="gmv-lv" role="img" aria-label="المحاولات 3">' + lives + '</span></div>') + '</div>' +
      '<div class="gmv-fld"><div class="gmv-stg"><canvas class="gmv-cv" aria-hidden="true"></canvas><div class="gmv-ban" aria-live="polite"></div><div class="gmv-hint" hidden>لمسة للإطلاق</div><div class="gmv-msg" hidden></div></div></div>' +
      '<div class="gmv-ctl gmv-c-' + (isS ? 's' : 'c') + '">' + ctl + '</div>' +
      '<p class="gmv-sr" aria-live="polite"></p></div>';
  }

  /* the two old games: open the full-screen game (pl: the plain look, from the switch «شكل اللعب») */
  function openOld(id, opts) {
    if (id !== 'snake' && id !== 'crates') return null;
    if (V) closeOld(true);
    opts = opts || {};
    var s = gm(), pl = s.lk === 1, root = DC.createElement('div');
    root.className = 'gmv gmv-' + id + (pl ? ' gmp' : ''); root.id = 'gmv'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'gmv-t'); root.tabIndex = -1;
    root.innerHTML = shell(id, pl);
    DC.body.appendChild(root);
    V = {
      pl: pl,
      id: id, root: root, fld: root.querySelector('.gmv-fld'), cv: root.querySelector('.gmv-cv'), msg: root.querySelector('.gmv-msg'), ban: root.querySelector('.gmv-ban'), hint: root.querySelector('.gmv-hint'),
      sr: root.querySelector('.gmv-sr'), thumb: root.querySelector('.gmv-thumb'), strip: root.querySelector('.gmv-strip'),
      best: id === 'snake' ? s.s : s.c, st: 'ready', g: null, ps: 0, sp: {}, bg: null, cx: null, pt: [], h: {}, hl: -1, acc: 0, last: 0, raf: 0,
      keyDir: 0, btnDir: 0, aim: null, drag: null, swipe: null, sq: 0, shake: 0, flash: 0, banT: 0, rec: false, opener: DC.activeElement, seed: 0, t: 0, rm: reduced()
    };
    V.seed = opts.seed != null ? opts.seed >>> 0 : (Math.floor(Math.random() * 4294967296) >>> 0) || 1;
    V.on = {
      click: onClick, down: onDown, move: onMove, up: onUp, key: onKey, keyup: onKeyUp, vis: onVis, blur: onBlur, size: onSize
    };
    root.addEventListener('click', V.on.click);
    root.addEventListener('pointerdown', V.on.down);
    root.addEventListener('pointermove', V.on.move);
    root.addEventListener('pointerup', V.on.up);
    root.addEventListener('pointercancel', V.on.up);
    DC.addEventListener('keydown', V.on.key, true);
    DC.addEventListener('keyup', V.on.keyup, true);
    DC.addEventListener('visibilitychange', V.on.vis);
    W.addEventListener('blur', V.on.blur);
    W.addEventListener('resize', V.on.size);
    W.addEventListener('orientationchange', V.on.size);
    sndBtn();
    newGame(V.seed);
    fit();
    showMsg('ready');
    return V;
  }

  function closeOld(quiet) {
    if (!V) return;
    var v = V;
    V = null;
    try {
      if (v.raf) W.cancelAnimationFrame(v.raf);
      v.root.removeEventListener('click', v.on.click);
      v.root.removeEventListener('pointerdown', v.on.down);
      v.root.removeEventListener('pointermove', v.on.move);
      v.root.removeEventListener('pointerup', v.on.up);
      v.root.removeEventListener('pointercancel', v.on.up);
      DC.removeEventListener('keydown', v.on.key, true);
      DC.removeEventListener('keyup', v.on.keyup, true);
      DC.removeEventListener('visibilitychange', v.on.vis);
      W.removeEventListener('blur', v.on.blur);
      W.removeEventListener('resize', v.on.size);
      W.removeEventListener('orientationchange', v.on.size);
      if (v.root.parentNode) v.root.parentNode.removeChild(v.root);
    } catch (e) { }
    refresh();
    /* the focus goes back to the tile that opened the game; if the page was drawn again meanwhile, to the new tile of the same game */
    if (!quiet) {
      try {
        var o = v.opener;
        if (!(o && DC.body.contains(o))) o = DC.querySelector('[data-gm="' + v.id + '"]');
        if (o && o.focus) o.focus({ preventScroll: true });
      } catch (e) { }
    }
  }

  function newGame(seed) {
    V.seed = seed >>> 0;
    V.g = V.id === 'snake' ? SN.create(V.seed) : CR.create(V.seed, 1);
    V.acc = 0; V.pt = []; V.keyDir = 0; V.btnDir = 0; V.aim = null; V.drag = null; V.swipe = null; V.rec = false; V.sq = 0; V.shake = 0; V.flash = 0; V.hl = -1; V.h = {};
    var s = gm(); V.best = V.id === 'snake' ? s.s : s.c;
    hud(true);
    paint();
  }

  /* ---------- fitting the picture to the screen: a whole number of device pixels per game pixel ---------- */
  function fit() {
    if (!V) return;
    try {
      var f = V.fld, dpr = W.devicePixelRatio || 1;
      var w = f.clientWidth - 16, h = f.clientHeight - 16;
      var ps = Math.floor(Math.min(w * dpr / 128, h * dpr / 176));
      ps = Math.max(1, Math.min(10, ps || 1));
      if (ps !== V.ps || !V.bg) {
        V.ps = ps; V.sp = {};
        V.cv.width = 128 * ps; V.cv.height = 176 * ps;
        V.cx = V.cv.getContext('2d'); V.cx.imageSmoothingEnabled = false;
        V.bg = bakeBg();
      }
      V.cv.style.width = (128 * ps / dpr) + 'px'; V.cv.style.height = (176 * ps / dpr) + 'px';
      paint();
    } catch (e) { }
  }
  function onSize() { if (V) { V.rm = reduced(); fit(); } }

  /* ---------- drawing ---------- */
  function paint() {
    if (!V || !V.cx || !V.g) return;
    try {
      var g = V.cx, ps = V.ps;
      g.globalAlpha = 1;
      g.drawImage(V.bg, 0, 0);
      if (V.id === 'snake') paintSnake(g, ps); else paintCrates(g, ps);
      paintFx(g, ps);
      if (V.flash > 0) { g.globalAlpha = Math.min(0.35, V.flash); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 128 * ps, 176 * ps); g.globalAlpha = 1; }
    } catch (e) { }
  }
  /* how a piece of the line lies: 1 along the row, 2 along the column, 0 a corner (round) */
  function lie(sn, i) {
    var a = sn[i - 1], b = sn[i + 1] || sn[i];
    if (a.y === sn[i].y && b.y === sn[i].y) return 1;
    if (a.x === sn[i].x && b.x === sn[i].x) return 2;
    if (i === sn.length - 1) return a.y === sn[i].y ? 1 : 2;
    return 0;
  }
  function paintSnake(g, ps) {
    var s = V.g, i, c, cell = 8 * ps, d, n = s.snake.length, dirI;
    if (s.food) g.drawImage(spr('date', 0, 0), s.food.x * cell, s.food.y * cell);
    if (s.bonus) {
      /* the golden date blinks faster as its time runs out */
      if (s.bonus.ttl > 14 || Math.floor(V.t * 6) % 2 === 0) g.drawImage(spr('gold', Math.floor(V.t * 4) % 2, 0), s.bonus.x * cell, s.bonus.y * cell);
    }
    for (i = n - 1; i >= 1; i--) { c = s.snake[i]; g.drawImage(spr('body', (n - i) % 4, lie(s.snake, i)), c.x * cell, c.y * cell); }
    d = s.dir; dirI = d.y < 0 ? 0 : d.x > 0 ? 1 : d.y > 0 ? 2 : 3;
    c = s.snake[0];
    g.drawImage(spr('head', dirI, 0), c.x * cell, c.y * cell);
  }
  function paintCrates(g, ps) {
    var s = V.g, i, b, p = s.pad, ball = s.ball, k, sq = V.sq > 0 ? 1 : 0;
    for (i = 0; i < s.bricks.length; i++) {
      b = s.bricks[i];
      g.drawImage(b.k0 === 2 ? spr('crate', 1, b.k === 1 ? 1 : 0) : spr('crate', 0, b.r), b.x * ps, b.y * ps);
    }
    g.drawImage(spr('mat', 0, 0), Math.round(p.x) * ps, (Math.round(p.y) + sq) * ps);
    if (!s.stuck && !V.rm) {
      /* two faint ghosts behind the date */
      g.globalAlpha = 0.28; k = Math.max(Math.abs(ball.vx), Math.abs(ball.vy)) || 1;
      g.drawImage(spr('ball', 0, 0), Math.round(ball.x - ball.r - ball.vx / k * 3) * ps, Math.round(ball.y - ball.r - ball.vy / k * 3) * ps);
      g.globalAlpha = 0.14;
      g.drawImage(spr('ball', 0, 0), Math.round(ball.x - ball.r - ball.vx / k * 6) * ps, Math.round(ball.y - ball.r - ball.vy / k * 6) * ps);
      g.globalAlpha = 1;
    }
    g.drawImage(spr('ball', 0, 0), Math.round(ball.x - ball.r) * ps, Math.round(ball.y - ball.r) * ps);
    if (V.thumb) V.thumb.style.left = ((p.x + p.w / 2) / 128 * 100) + '%';
  }
  function paintFx(g, ps) {
    var i, q;
    for (i = 0; i < V.pt.length; i++) {
      q = V.pt[i];
      g.globalAlpha = Math.max(0, Math.min(1, 1 - q.t / q.life));
      g.fillStyle = q.c;
      g.fillRect(Math.round(q.x) * ps, Math.round(q.y) * ps, 2 * ps, 2 * ps);
    }
    g.globalAlpha = 1;
  }
  function burst(x, y, n, cols, sp) {
    if (V.rm) return;
    var i, a;
    for (i = 0; i < n && V.pt.length < 90; i++) {
      a = Math.random() * 6.2832;
      V.pt.push({ x: x, y: y, vx: Math.cos(a) * sp * (0.4 + Math.random() * 0.6), vy: Math.sin(a) * sp * (0.4 + Math.random() * 0.6) - sp * 0.3, t: 0, life: 0.35 + Math.random() * 0.3, c: cols[i % cols.length] });
    }
  }
  function fx(dt) {
    var i, q;
    V.t = (V.t || 0) + dt;
    for (i = V.pt.length - 1; i >= 0; i--) {
      q = V.pt[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 90 * dt;
      if (q.t >= q.life) V.pt.splice(i, 1);
    }
    if (V.sq > 0) V.sq -= dt;
    if (V.flash > 0) V.flash -= dt * 1.6;
    if (V.shake > 0) {
      V.shake -= dt;
      V.cv.style.transform = V.shake > 0 ? 'translate(' + (Math.round(Math.random() * 4 - 2)) + 'px,' + (Math.round(Math.random() * 4 - 2)) + 'px)' : '';
    }
    if (V.banT > 0) { V.banT -= dt; if (V.banT <= 0) V.ban.classList.remove('on'); }
  }

  /* ---------- the numbers on top ---------- */
  function setH(k, v, force) {
    if (!force && V.h[k] === v) return;
    var el = V.root.querySelector('[data-gmv-k="' + k + '"]');
    V.h[k] = v;
    if (!el) return;
    el.textContent = String(v);
    if (!force && k === 'score' && !V.rm) { el.classList.remove('gmv-pop'); void el.offsetWidth; el.classList.add('gmv-pop'); }
  }
  function hud(force) {
    var g = V.g, isS = V.id === 'snake', sc = g.score, lv = isS ? g.lv : g.level, lives, dots, i, box;
    setH('score', sc, force); setH('best', Math.max(V.best, sc), force); setH('lv', lv, force);
    if (!isS) {
      lives = g.lives;
      if (force || V.hl !== lives) {
        V.hl = lives;
        box = V.root.querySelector('.gmv-lv');
        if (box) { dots = box.querySelectorAll('i'); for (i = 0; i < dots.length; i++) dots[i].classList.toggle('on', i < lives); box.setAttribute('aria-label', 'المحاولات ' + lives); }
      }
    }
  }
  /* «لمسة للإطلاق» sits over the field while the date waits on the mat */
  function hint() { var on = V.st === 'play' && V.id === 'crates' && !!V.g.stuck; if (V.hint && V.hint.hidden === on) V.hint.hidden = !on; }
  function say(t) { try { if (V && V.sr) V.sr.textContent = t; } catch (e) { } }
  function banner(t) {
    if (!V || !V.ban) return;
    V.ban.textContent = t; V.ban.classList.remove('on'); void V.ban.offsetWidth; V.ban.classList.add('on'); V.banT = 1.4;
  }

  /* ---------- messages over the field ---------- */
  function showMsg(kind, d) {
    var h = '', b, b1 = V.pl ? 'gmp-bt' : 'bt', b2 = V.pl ? 'gmp-bt gmp-g' : 'bt g';
    if (kind === 'ready') {
      h = '<h3 id="gmv-mt">' + READY[V.id] + '</h3><p>' + HOW[V.id] + '</p><div class="gmv-bts"><button type="button" class="' + b1 + '" data-gmv-a="start">بدء</button><button type="button" class="' + b2 + '" data-gmv-a="exit">خروج</button></div>';
    } else if (kind === 'pause') {
      h = '<h3 id="gmv-mt">إيقاف مؤقت</h3><div class="gmv-bts gmv-col"><button type="button" class="' + b1 + '" data-gmv-a="resume">استئناف</button><button type="button" class="' + b2 + '" data-gmv-a="again">إعادة</button><button type="button" class="' + b2 + '" data-gmv-a="exit">خروج</button></div>';
    } else {
      h = '<h3 id="gmv-mt">' + (d.why === 'win' ? 'اكتمل الحقل' : 'انتهت الجولة') + '</h3>' +
        '<div class="gmv-res"><span><i>النتيجة</i><b>' + d.score + '</b></span><span><i>أعلى نتيجة</i><b>' + d.best + '</b></span></div>' +
        (d.rec ? '<p class="gmv-rec">رقم قياسي جديد</p>' : '') +
        '<div class="gmv-bts"><button type="button" class="' + b1 + '" data-gmv-a="again">إعادة</button><button type="button" class="' + b2 + '" data-gmv-a="exit">خروج</button></div>';
    }
    V.msg.innerHTML = '<div class="gmv-card" role="group" aria-labelledby="gmv-mt">' + h + '</div>';
    V.msg.hidden = false;
    b = V.msg.querySelector('button');
    if (b) { try { b.focus({ preventScroll: true }); } catch (e) { } }
  }
  function hideMsg() { V.msg.hidden = true; V.msg.innerHTML = ''; try { V.root.focus({ preventScroll: true }); } catch (e) { } }

  /* ---------- the states: ready, play, pause, over ---------- */
  function start() {
    if (!V || V.st === 'play') return;
    V.st = 'play'; V.last = 0; hideMsg(); if (gm().snd === 1) audio(); hint(); run();
  }
  function pause() {
    if (!V || V.st !== 'play') return;
    V.st = 'pause'; V.keyDir = 0; V.btnDir = 0; V.aim = null; V.drag = null; V.swipe = null;
    showMsg('pause'); hint(); paint(); say('إيقاف مؤقت');
  }
  function resume() {
    if (!V || V.st !== 'pause') return;
    V.st = 'play'; V.last = 0; V.acc = 0; hideMsg(); hint(); run();
  }
  function again() {
    if (!V) return;
    newGame((Math.floor(Math.random() * 4294967296) >>> 0) || 1);
    V.st = 'play'; V.last = 0; hideMsg(); hint(); run();
  }
  function finish(why) {
    if (V.st === 'over') return;
    V.st = 'over'; V.keyDir = 0; V.btnDir = 0; V.aim = null; V.drag = null; V.swipe = null;
    var g = V.g, sc = g.score, s = gm(), rec = false, key = V.id === 'snake' ? 's' : 'c', best = V.best;
    if (sc > best) { rec = true; best = sc; s[key] = sc; put(s); V.best = sc; }
    V.rec = rec;
    hud(false); hint();
    sfx('over');
    if (!V.rm) V.shake = 0.25;
    showMsg('over', { score: sc, best: best, rec: rec, why: why });
    say('انتهت الجولة. النتيجة ' + sc + (rec ? '. رقم قياسي جديد' : ''));
    refresh();
  }

  /* ---------- the loop ---------- */
  function run() { if (V && !V.raf) V.raf = W.requestAnimationFrame(frame); }
  function frame(ts) {
    if (!V) return;
    V.raf = 0;
    var dt = V.last ? Math.min(0.05, Math.max(0, (ts - V.last) / 1000)) : 1 / 60;
    V.last = ts;
    try { step(dt); } catch (e) { }
    if (V && (V.st === 'play' || V.pt.length || V.shake > 0 || V.flash > 0)) run(); else if (V) V.last = 0;
  }
  function step(dt) {
    if (V.st === 'play') update(dt);
    fx(dt);
    paint();
  }
  function update(dt) {
    var g = V.g, n = 0, iv, inp;
    if (V.id === 'snake') {
      V.acc += dt * 1000;
      iv = SN.interval(g);
      while (V.acc >= iv && !g.over && n < 4) { SN.step(g); V.acc -= iv; n++; iv = SN.interval(g); evSnake(); }
      if (n >= 4) V.acc = 0;
    } else {
      inp = { dir: V.keyDir || V.btnDir };
      if (V.aim != null) inp.aim = V.aim;
      CR.step(g, dt, inp);
      evCrates();
    }
    hud(false);
    if (g.over && V && V.st === 'play') finish(g.over);
    else if (V && V.id === 'crates') hint();
  }
  function evSnake() {
    var g = V.g, e = g.ev.splice(0, g.ev.length), i, h = g.snake[0], k;
    for (i = 0; i < e.length; i++) {
      k = e[i];
      if (k === 'eat') { burst(h.x * 8 + 4, h.y * 8 + 4, 7, V.pl ? ['#FFB74D', '#E8EAF0', '#7BE0A1'] : ['#F0A25C', '#EBCB8B', '#5BD08A'], 46); sfx('eat'); }
      else if (k === 'bonus') { burst(h.x * 8 + 4, h.y * 8 + 4, 14, V.pl ? ['#7BE0A1', '#E1F9EA', '#FFFFFF'] : ['#FFD25E', '#FFF6C9', '#FFFFFF'], 70); V.flash = 0.2; sfx('bonus'); }
      else if (k === 'bonusnew') sfx('bonusnew');
      else if (k === 'level') { banner('المستوى ' + g.lv); sfx('level'); }
    }
  }
  function evCrates() {
    var g = V.g, e = g.ev.splice(0, g.ev.length), i, b = g.ball, k;
    for (i = 0; i < e.length; i++) {
      k = e[i];
      if (k === 'brick') { burst(b.x, b.y, 8, V.pl ? ['#E8EAF0', '#4DD0E1', '#FFB74D', '#FFFFFF'] : ['#FFE08A', '#E5568B', '#2FC4B2', '#FFFFFF'], 52); sfx('brick', g.broke); }
      else if (k === 'tough') { burst(b.x, b.y, 4, V.pl ? ['#8E98AA', '#FFFFFF'] : ['#A89BE8', '#FFFFFF'], 30); sfx('tough'); }
      else if (k === 'paddle') { V.sq = 0.09; sfx('paddle'); }
      else if (k === 'wall') sfx('wall');
      else if (k === 'launch') sfx('launch');
      else if (k === 'life') { if (!V.rm) V.shake = 0.3; sfx('life'); say('المحاولات ' + g.lives); }
      else if (k === 'level') { banner('المستوى ' + g.level); V.flash = 0.25; sfx('level'); }
    }
  }
  /* for the tests and for nobody else: move the clock of the open game on by some milliseconds */
  function advance(ms) {
    if (!V) return;
    var left = Math.max(0, ms) / 1000, d;
    while (left > 1e-9 && V) { d = Math.min(0.05, left); step(d); left -= d; }
  }

  /* ---------- input ---------- */
  function turn(dx, dy) { if (V && V.st === 'play' && V.id === 'snake') SN.turn(V.g, dx, dy); }
  function launch() { if (V && V.st === 'play' && V.id === 'crates') { CR.launch(V.g); hint(); } }
  var TURN = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
  function sndBtn() {
    try { var b = V.root.querySelector('[data-gmv-a="snd"]'), on = gm().snd === 1; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.innerHTML = svg(on ? PATH.on : PATH.off); } catch (e) { }
  }
  function onClick(e) {
    if (!V) return;
    /* the page behind has handlers on every button that read data-* words of their own; a click inside the game never goes further than the game */
    e.stopPropagation();
    var t = e.target, a, h;
    t = t && t.closest ? t.closest('[data-gmv-a],[data-gmv-t],[data-gmv-h]') : null;
    if (!t) return;
    a = t.getAttribute('data-gmv-a');
    if (a === 'exit') { closeOld(); return; }
    if (a === 'start') { start(); return; }
    if (a === 'resume') { resume(); return; }
    if (a === 'again') { again(); return; }
    if (a === 'pause') { if (V.st === 'play') pause(); else if (V.st === 'pause') resume(); return; }
    if (a === 'snd') { var s = gm(); put({ snd: s.snd ? 0 : 1 }); sndBtn(); if (!s.snd) { audio(); sfx('eat'); } return; }
    /* the arrow buttons: a touch has already acted on pointerdown, a click with no pointer (a key on the button) acts here */
    if (e.detail === 0) {
      if (t.hasAttribute('data-gmv-t')) turn(TURN[t.getAttribute('data-gmv-t')][0], TURN[t.getAttribute('data-gmv-t')][1]);
      else if (t.hasAttribute('data-gmv-h') && V.id === 'crates' && V.st === 'play') { h = +t.getAttribute('data-gmv-h'); CR.aim(V.g, V.g.pad.x + V.g.pad.w / 2 + h * 8); }
    }
  }
  function cssX(e, el) { var r = el.getBoundingClientRect(); return r.width ? (e.clientX - r.left) * 128 / r.width : 64; }
  function onDown(e) {
    if (!V || V.st !== 'play') return;
    var t = e.target, el;
    if (t && t.closest && t.closest('.gmv-msg')) return;
    if (t && t.closest) {
      el = t.closest('[data-gmv-t]');
      if (el) { var d = TURN[el.getAttribute('data-gmv-t')]; turn(d[0], d[1]); e.preventDefault(); return; }
      el = t.closest('[data-gmv-h]');
      if (el) { V.btnDir = +el.getAttribute('data-gmv-h'); try { el.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); return; }
      if (t.closest('.gmv-strip')) {
        V.aim = cssX(e, V.strip); V.drag = { id: e.pointerId, strip: true, x0: e.clientX, t0: Date.now(), moved: false };
        try { V.strip.setPointerCapture(e.pointerId); } catch (x) { }
        e.preventDefault(); return;
      }
      if (t.closest('.gmv-fld')) {
        V.drag = { id: e.pointerId, strip: false, x0: e.clientX, y0: e.clientY, t0: Date.now(), p0: V.g.pad ? V.g.pad.x : 0, moved: false };
        V.swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
        try { V.fld.setPointerCapture(e.pointerId); } catch (x) { }
        e.preventDefault();
      }
    }
  }
  function onMove(e) {
    if (!V || V.st !== 'play') return;
    var dr = V.drag, sw = V.swipe, dx, dy;
    if (dr && dr.id === e.pointerId) {
      if (Math.abs(e.clientX - dr.x0) > 6) dr.moved = true;
      if (V.id === 'crates') {
        if (dr.strip) V.aim = cssX(e, V.strip);
        else { var w = V.cv.getBoundingClientRect().width || 1; V.aim = dr.p0 + V.g.pad.w / 2 + (e.clientX - dr.x0) * 128 / w; }
      }
    }
    if (sw && sw.id === e.pointerId && V.id === 'snake') {
      dx = e.clientX - sw.x; dy = e.clientY - sw.y;
      if (Math.abs(dx) >= 20 || Math.abs(dy) >= 20) {
        if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0); else turn(0, dy > 0 ? 1 : -1);
        sw.x = e.clientX; sw.y = e.clientY;
      }
    }
  }
  function onUp(e) {
    if (!V) return;
    var dr = V.drag;
    V.btnDir = 0;
    if (dr && dr.id === e.pointerId) {
      /* a short touch that did not travel is a tap: it launches the date */
      if (V.st === 'play' && !dr.strip && !dr.moved && Date.now() - dr.t0 < 450) launch();
      V.drag = null; V.aim = null;
    }
    if (V.swipe && V.swipe.id === e.pointerId) V.swipe = null;
  }
  var KEY = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', KeyW: 'u', KeyS: 'd', KeyA: 'l', KeyD: 'r' };
  function onKey(e) {
    if (!V || e.ctrlKey || e.metaKey || e.altKey) return;
    var c = e.code || e.key, k = KEY[c], t = e.target, onBtn = t && t.tagName === 'BUTTON';
    if (e.key === 'Tab') { trap(e); return; }
    if (c === 'Escape') { e.preventDefault(); e.stopPropagation(); if (V.st === 'play') pause(); else if (V.st === 'pause') resume(); else closeOld(); return; }
    if (k) {
      e.preventDefault(); e.stopPropagation();
      if (V.st !== 'play') return;
      if (V.id === 'snake') turn(TURN[k][0], TURN[k][1]);
      else if (k === 'l') V.keyDir = -1; else if (k === 'r') V.keyDir = 1;
      return;
    }
    if (c === 'KeyP') { e.preventDefault(); e.stopPropagation(); if (V.st === 'play') pause(); else if (V.st === 'pause') resume(); return; }
    if ((c === 'Space' || c === 'Enter') && !onBtn) {
      e.preventDefault(); e.stopPropagation();
      if (V.st === 'play') { if (V.id === 'crates') launch(); else if (c === 'Space') pause(); }
      else if (V.st === 'ready') start();
      else if (V.st === 'pause') resume();
      else if (V.st === 'over') again();
    }
  }
  function onKeyUp(e) {
    if (!V) return;
    var k = KEY[e.code || e.key];
    if (k === 'l' && V.keyDir === -1) V.keyDir = 0;
    else if (k === 'r' && V.keyDir === 1) V.keyDir = 0;
  }
  function trap(e) {
    var f = V.root.querySelectorAll('button:not([disabled])'), vis = [], i, first, last, a = DC.activeElement;
    for (i = 0; i < f.length; i++) if (f[i].offsetParent !== null) vis.push(f[i]);
    if (V.msg && !V.msg.hidden) vis = Array.prototype.slice.call(V.msg.querySelectorAll('button'));
    if (!vis.length) return;
    first = vis[0]; last = vis[vis.length - 1];
    if (!V.root.contains(a) || (V.msg && !V.msg.hidden && !V.msg.contains(a))) { e.preventDefault(); first.focus(); return; }
    if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }
  /* the page goes out of sight or loses the focus: the game waits */
  function onVis() { try { if (V && V.st === 'play' && (DC.hidden || DC.visibilityState === 'hidden')) pause(); } catch (e) { } }
  function onBlur() { try { if (V && V.st === 'play') pause(); } catch (e) { } }

  /* the phone's back key: the first press pauses, the next one leaves; the lock screen keeps its own handling */
  var prevBack = W.spBack;
  W.spBack = function () {
    try {
      var lk = DC.getElementById('lk');
      if (V && !(lk && lk.style.display === 'flex')) { if (V.st === 'play') pause(); else closeOld(); return true; }
    } catch (e) { }
    return typeof prevBack === 'function' ? prevBack.apply(this, arguments) : false;
  };

  /* ---------- opening and closing any game of the list ---------- */
  function closeAll(quiet) {
    var i;
    closeOld(quiet);
    for (i = 0; i < REG.length; i++) if (typeof REG[i].close === 'function') { try { REG[i].close(quiet); } catch (e) { } }
  }
  /* the game that is open is closed first; an unknown id opens nothing */
  function open(id, opts) {
    var d = find(id);
    if (!d) return null;
    closeAll(true);
    return d.open(opts || {});
  }
  /* what is open now (the two old games keep it in V, a newer game answers through its live hook) */
  function live() {
    var i, l;
    if (V) return V;
    for (i = 0; i < REG.length; i++) if (typeof REG[i].live === 'function') { l = REG[i].live(); if (l) return l; }
    return null;
  }
  function viaLive(name) {
    var i, d;
    for (i = 0; i < REG.length; i++) { d = REG[i]; if (typeof d.live === 'function' && typeof d[name] === 'function' && d.live()) return d[name]; }
    return null;
  }

  define({
    id: 'snake', name: NAME.snake, blurb: BLURB.snake,
    preview: function (pl) { return preview('snake', pl); },
    bestText: function (g) { return bestTxt(g.s); },
    score: function (g) { return g.s; },
    open: function (o) { return openOld('snake', o); }
  });
  define({
    id: 'crates', name: NAME.crates, blurb: BLURB.crates,
    preview: function (pl) { return preview('crates', pl); },
    bestText: function (g) { return bestTxt(g.c); },
    score: function (g) { return g.c; },
    open: function (o) { return openOld('crates', o); }
  });

  /* what the newer games use from this file (their screen is in games-host.js) */
  var KIT = Object.freeze({
    gm: gm, put: put, setBest: setBest, setPref: setPref, getPref: getPref, num: num,
    reduced: reduced, svg: svg, svgBox: svgBox, PATH: PATH, tone: tone, audio: audio, refresh: refresh
  });

  W.GAMES = {
    settingsHtml: settingsHtml, wire: wire, summary: summary, refresh: refresh, open: open, close: function (q) { closeAll(q); },
    live: live, best: gm, define: define, kit: KIT,
    advance: function (ms) { var f; if (V) advance(ms); else { f = viaLive('advance'); if (f) f(ms); } },
    start: function () { var f; if (V) start(); else { f = viaLive('start'); if (f) f(); } },
    pause: function () { var f; if (V) pause(); else { f = viaLive('pause'); if (f) f(); } },
    resume: function () { var f; if (V) resume(); else { f = viaLive('resume'); if (f) f(); } },
    art: { head: HEAD, body: BEAD, long: LONG, date: DATE, gold: GOLD, ball: BALL, crate: CRATE, hard: HARD, hardc: HARDC, mat: MAT, pal: PAL, plain: PPAL, rot: rot, mix: mix }
  };
})(typeof window !== 'undefined' ? window : this);
