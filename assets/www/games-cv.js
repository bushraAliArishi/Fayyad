/* games-cv.js (1.23.0): small helpers that the canvas games share on the screen of games-host.js (it loads after the host and before the games).
   make(h, cv, CW, CH, bg): a canvas of CW x CH chunky pixels that fills the field and is drawn at a whole number of device pixels per game pixel (fit), with still sprites written as rows
      of letters (the same way the older games do it), flat rectangles, a few sparks and the finger's place in game pixels. The sparks are left out while the app's motion is off.
   slide(h, c, o): the control that moves something sideways: a finger dragging on the field (it goes as far as the finger goes), the strip under the field, the two arrow buttons and the arrow keys.
   hold(h): a press that lasts: a finger anywhere on the field (or on the big button), or the keys Space, Up and W, for as long as it is down.
   tap(h, cb): one action for each press: a finger on the field (or on the big button), or the keys Space, Enter and Down.
   dpad(h, cb, o): one step for each swipe of a finger on the field (a short touch counts as a step up), each press on one of the four keys and each press of an arrow key (or W A S D);
      cb gets 'u', 'd', 'l' or 'r'.
   joy(h, o): a floating stick: a finger lands anywhere on the field and how far it is dragged from there says which way and how fast (o.reach CSS pixels is full speed; the arrow keys and W A S D
      do the same); vec() is { dx, dy } between -1 and 1, stick() is where the finger started and where it is, in CSS pixels, or null.
   Nothing here reads or changes anything of the budget, touches the network or runs any text. */
(function (W) {
  'use strict';
  var G = W.GAMES, DC = W.document;
  if (!G || !G.host || !G.kit || !DC) return;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
  function near(t, sel) { return !!(t && t.closest && t.closest(sel)); }

  function make(h, cv, CW, CH, bg) {
    var c = { cv: cv, g: null, ps: 0, dpr: 1, W: CW, H: CH, spr: [], parts: [] }, back = null;
    function bakeSprite(s) {
      var k = DC.createElement('canvas'), g, x, y, ch, ps = c.ps;
      k.width = s.w * ps; k.height = s.h * ps; g = k.getContext('2d');
      for (y = 0; y < s.h; y++) for (x = 0; x < s.w; x++) {
        ch = s.rows[y].charAt(x);
        if (ch !== '.' && ch !== ' ' && s.pal[ch]) { g.fillStyle = s.pal[ch]; g.fillRect(x * ps, y * ps, ps, ps); }
      }
      s.img = k;
    }
    c.fit = function () {
      var dpr = W.devicePixelRatio || 1, w = h.fld.clientWidth - 16, hh = h.fld.clientHeight - 16, k, i;
      k = clamp(Math.floor(Math.min(w * dpr / CW, hh * dpr / CH)) || 1, 1, 10);
      if (k !== c.ps || !c.g) {
        c.ps = k; cv.width = CW * k; cv.height = CH * k;
        c.g = cv.getContext('2d'); c.g.imageSmoothingEnabled = false;
        back = null;
        for (i = 0; i < c.spr.length; i++) bakeSprite(c.spr[i]);
      }
      c.dpr = dpr;
      cv.style.width = (CW * c.ps / dpr) + 'px'; cv.style.height = (CH * c.ps / dpr) + 'px';
    };
    /* bg: a colour, or a function (g, ps, CW, CH) that draws the still background once for each size */
    c.clear = function () {
      var g = c.g;
      if (!g) return;
      g.globalAlpha = 1;
      if (typeof bg === 'function') {
        if (!back) { back = DC.createElement('canvas'); back.width = CW * c.ps; back.height = CH * c.ps; bg(back.getContext('2d'), c.ps, CW, CH); }
        g.drawImage(back, 0, 0);
      } else { g.fillStyle = bg || '#181C24'; g.fillRect(0, 0, CW * c.ps, CH * c.ps); }
    };
    c.rect = function (x, y, w, hh, col, a) {
      var g = c.g, ps = c.ps;
      if (!g) return;
      g.globalAlpha = a === undefined ? 1 : a; g.fillStyle = col;
      g.fillRect(Math.round(x) * ps, Math.round(y) * ps, Math.max(1, Math.round(w)) * ps, Math.max(1, Math.round(hh)) * ps);
      g.globalAlpha = 1;
    };
    /* a filled disc made of chunky pixels (the middle at x, y; the radius r in game pixels) */
    c.disc = function (x, y, r, col, a) {
      var g = c.g, ps = c.ps, yy, w, ri = Math.max(1, Math.round(r)), cx = Math.round(x), cy = Math.round(y);
      if (!g) return;
      g.globalAlpha = a === undefined ? 1 : a; g.fillStyle = col;
      for (yy = -ri; yy <= ri; yy++) { w = Math.round(Math.sqrt(Math.max(0, ri * ri + ri * 0.6 - yy * yy))); if (w > 0) g.fillRect((cx - w) * ps, (cy + yy) * ps, w * 2 * ps, ps); }
      g.globalAlpha = 1;
    };
    c.sprite = function (rows, pal) {
      var s = { w: rows[0].length, h: rows.length, rows: rows, pal: pal, img: null };
      c.spr.push(s);
      if (c.g) bakeSprite(s);
      return s;
    };
    c.draw = function (s, x, y, a) {
      var g = c.g, ps = c.ps;
      if (!g || !s.img) return;
      if (a !== undefined && a < 1) g.globalAlpha = a;
      g.drawImage(s.img, Math.round(x) * ps, Math.round(y) * ps);
      g.globalAlpha = 1;
    };
    /* a number in chunky pixel digits (3 x 5 pixels, each pixel sc game pixels); numW is how wide it is */
    c.num = function (n, x, y, col, sc, a) {
      var str = String(n), i, k, d, w = 4 * sc;
      for (i = 0; i < str.length; i++) {
        d = DIGITS[+str.charAt(i)] || '';
        for (k = 0; k < 15; k++) if (d.charAt(k) === '1') c.rect(x + i * w + (k % 3) * sc, y + Math.floor(k / 3) * sc, sc, sc, col, a);
      }
    };
    c.numW = function (n, sc) { return String(n).length * 4 * sc - sc; };
    c.x = function (e) { var r = cv.getBoundingClientRect(); return r.width ? (e.clientX - r.left) * CW / r.width : CW / 2; };
    c.y = function (e) { var r = cv.getBoundingClientRect(); return r.height ? (e.clientY - r.top) * CH / r.height : CH / 2; };
    c.burst = function (x, y, n, col, sp, life) {
      if (h.rm()) return;
      var i, a, v;
      for (i = 0; i < n && c.parts.length < 80; i++) {
        a = Math.random() * 6.2832; v = (sp || 40) * (0.4 + Math.random() * 0.6);
        c.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: (life || 0.4) * (0.7 + Math.random() * 0.6), c: col });
      }
    };
    c.fx = function (dt) {
      var i, q;
      for (i = c.parts.length - 1; i >= 0; i--) {
        q = c.parts[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.t >= q.life) c.parts.splice(i, 1);
      }
    };
    c.paintFx = function () {
      var i, q;
      for (i = 0; i < c.parts.length; i++) { q = c.parts[i]; c.rect(q.x, q.y, 2, 2, q.c, Math.max(0, 1 - q.t / q.life)); }
    };
    return c;
  }

  /* ---------- sideways: a finger on the field, the strip, the two arrow buttons, the arrow keys ---------- */
  function slide(h, c, o) {
    var fld = h.fld, strip = h.root.querySelector('.gmv-strip'), thumb = h.root.querySelector('.gmd-th'), drags = {}, btn = 0, kl = 0, kr = 0, aim = null;
    function sx(e) { var r = strip.getBoundingClientRect(); return r.width ? (e.clientX - r.left) * c.W / r.width : c.W / 2; }
    return {
      aim: function () { return aim; },
      dir: function () { return btn || (kr - kl); },
      thumb: function (x) { if (thumb) thumb.style.left = (x / c.W * 100) + '%'; },
      pointer: function (type, e) {
        var tg = e.target, el, d;
        if (type === 'down') {
          el = tg && tg.closest ? tg.closest('[data-gmv-h]') : null;
          if (el) { btn = +el.getAttribute('data-gmv-h'); try { el.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); return; }
          if (strip && near(tg, '.gmv-strip')) { aim = sx(e); drags[e.pointerId] = { strip: true }; try { strip.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); return; }
          if (near(tg, '.gmv-fld')) { drags[e.pointerId] = { x0: c.x(e), p0: o.get() }; try { fld.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); }
        } else if (type === 'move') {
          d = drags[e.pointerId];
          if (d) aim = d.strip ? sx(e) : d.p0 + (c.x(e) - d.x0);
        } else {
          btn = 0; d = drags[e.pointerId];
          if (d) { aim = null; delete drags[e.pointerId]; }
        }
      },
      key: function (e, down) {
        var k = e.code || e.key, v = down ? 1 : 0;
        if (k === 'ArrowLeft' || k === 'KeyA') { kl = v; return true; }
        if (k === 'ArrowRight' || k === 'KeyD') { kr = v; return true; }
        return false;
      },
      /* a click that came from a key on an arrow button (a touch has already acted on pointerdown) */
      act: function (a, el, e) { if (a === 'mv' && e.detail === 0 && o.nudge) o.nudge(+el.getAttribute('data-gmv-h')); },
      stop: function () { drags = {}; aim = null; btn = 0; kl = kr = 0; }
    };
  }

  /* ---------- a press that lasts ---------- */
  function hold(h) {
    var pts = {}, kk = 0;
    function n() { var k, m = 0; for (k in pts) if (pts.hasOwnProperty(k)) m++; return m; }
    return {
      on: function () { return n() > 0 || kk === 1; },
      pointer: function (type, e) {
        if (type === 'down') {
          if (near(e.target, '.gmv-fld') || near(e.target, '[data-gmv-hold]')) { pts[e.pointerId] = 1; try { e.target.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); }
        } else if (type === 'up') delete pts[e.pointerId];
      },
      key: function (e, down) {
        var k = e.code || e.key;
        if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW') { kk = down ? 1 : 0; return true; }
        return false;
      },
      act: function () { },
      stop: function () { pts = {}; kk = 0; }
    };
  }

  /* ---------- one action for each press ---------- */
  function tap(h, cb) {
    return {
      pointer: function (type, e) {
        if (type === 'down' && (near(e.target, '.gmv-fld') || near(e.target, '[data-gmv-tap]'))) { e.preventDefault(); cb(); }
      },
      key: function (e, down) {
        var k = e.code || e.key;
        /* Space and Enter on a button are that button's own click (the big button, pause, sound): the key does nothing more */
        if ((k === 'Space' || k === 'Enter') && e.target && e.target.tagName === 'BUTTON') return false;
        if (k === 'Space' || k === 'Enter' || k === 'ArrowDown' || k === 'KeyS') { if (down && !e.repeat) cb(); return true; }
        return false;
      },
      /* a click that came from a key on the big button (a touch has already acted on pointerdown) */
      act: function (a, el, e) { if (a === 'tap' && e.detail === 0) cb(); },
      stop: function () { }
    };
  }

  /* ---------- one step in one of four ways ---------- */
  function dpad(h, cb, o) {
    var drags = {}, min = o && o.min ? o.min : 22, KEYS = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    function way(dx, dy) { return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'l' : 'r') : (dy < 0 ? 'u' : 'd'); }
    return {
      pointer: function (type, e) {
        var tg = e.target, el, d, dx, dy;
        if (type === 'down') {
          el = tg && tg.closest ? tg.closest('[data-gmv-d]') : null;
          if (el) { cb(el.getAttribute('data-gmv-d')); e.preventDefault(); return; }
          if (near(tg, '.gmv-fld')) { drags[e.pointerId] = { x: e.clientX, y: e.clientY, hit: false }; try { h.fld.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); }
        } else if (type === 'move') {
          d = drags[e.pointerId];
          if (d && !d.hit) { dx = e.clientX - d.x; dy = e.clientY - d.y; if (Math.abs(dx) >= min || Math.abs(dy) >= min) { d.hit = true; cb(way(dx, dy)); } }
        } else {
          d = drags[e.pointerId];
          if (d) { if (!d.hit && e.type !== 'pointercancel') cb('u'); delete drags[e.pointerId]; }
        }
      },
      key: function (e, down) {
        var d = KEYS[e.code || e.key];
        if (!d) return false;
        if (down && !e.repeat) cb(d);
        return true;
      },
      /* a click that came from a key on one of the four keys (a touch has already acted on pointerdown) */
      act: function (a, el, e) { if (a === 'hop' && e.detail === 0) cb(el.getAttribute('data-gmv-d')); },
      stop: function () { drags = {}; }
    };
  }

  /* ---------- a floating stick ---------- */
  function joy(h, o) {
    var reach = o && o.reach ? o.reach : 44, dead = 0.1, id = null, ax = 0, ay = 0, fx = 0, fy = 0, kk = { l: 0, r: 0, u: 0, d: 0 };
    var KEYS = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    return {
      vec: function () {
        var dx = kk.r - kk.l, dy = kk.d - kk.u, m;
        if (dx || dy) return { dx: dx, dy: dy };
        if (id === null) return { dx: 0, dy: 0 };
        dx = clamp((fx - ax) / reach, -1, 1); dy = clamp((fy - ay) / reach, -1, 1);
        m = Math.sqrt(dx * dx + dy * dy);
        return m < dead ? { dx: 0, dy: 0 } : { dx: dx, dy: dy };
      },
      stick: function () { return id === null ? null : { x0: ax, y0: ay, x1: fx, y1: fy }; },
      pointer: function (type, e) {
        if (type === 'down') {
          if (id === null && near(e.target, '.gmv-fld')) { id = e.pointerId; ax = fx = e.clientX; ay = fy = e.clientY; try { h.fld.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); }
        } else if (type === 'move') {
          if (e.pointerId === id) { fx = e.clientX; fy = e.clientY; }
        } else if (e.pointerId === id) id = null;
      },
      key: function (e, down) {
        var d = KEYS[e.code || e.key];
        if (!d) return false;
        kk[d] = down ? 1 : 0;
        return true;
      },
      act: function () { },
      stop: function () { id = null; kk = { l: 0, r: 0, u: 0, d: 0 }; }
    };
  }

  G.host.cv = { make: make, slide: slide, hold: hold, tap: tap, dpad: dpad, joy: joy, clamp: clamp };
})(typeof window !== 'undefined' ? window : this);
