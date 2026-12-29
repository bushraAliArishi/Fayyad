/* games-host.js (1.23.0): the screen that the newer games share (the games of 1.23.0 on: «مضربان», «أزواج»), in the plain look.
   A game is a small module (games-duel.js, games-pairs.js ...) that hands this file its words, its field and a make() function; this file gives it everything around
   the field: the full-screen page with the top bar (exit, title, tones, pause) and the numbers, the cards (ready with its choices, pause, end), the loop, the keys,
   the phone's back key (first press pauses, the next one leaves), the automatic pause when the page is hidden, the focus, and the best scores through GAMES.kit.
   The plain look is fixed here: the page and the cards carry the class gmp, whose colours do not depend on the app's looks (games-plain.css).
   What this file does not do: read or change anything of the budget, reach the network, or run any text. The only thing written (by GAMES.kit) is D.gm.b.
   A module is { id, name, blurb, preview(), bestText(g), score(g), sum(g) (optional: the short line in the settings list), ready: { title, how, picks: [{ k, pref, label, def, opts: [{ v, t }], when(sel) }] },
   hud(sel) -> [{ k, label }], field(sel) -> html, controls(sel) -> html, make(h, sel, seed) -> { update(dt), paint(), fit(), pointer(type, e), key(e, down), act(a, el, e), stop() } }
   (ready.how may be a function of the choices). update(dt) runs only while the game is being played.
   Without games.js (and its GAMES.kit) this file does nothing. */
(function (W) {
  'use strict';
  var G = W.GAMES;
  var DC = W.document;
  if (!G || !G.kit || typeof G.define !== 'function' || !DC) return;
  var K = G.kit;
  var H = null;   /* the game that is open, or null */

  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function seed() { return (Math.floor(Math.random() * 4294967296) >>> 0) || 1; }
  function say(t) { try { if (H && H.sr) H.sr.textContent = t; } catch (e) { } }

  /* ---------- the page ---------- */
  function hudHtml(list) {
    var out = '', i;
    for (i = 0; i < list.length; i++) out += '<div class="gmv-s"><i>' + esc(list[i].label) + '</i><b data-gmv-k="' + esc(list[i].k) + '">0</b></div>';
    return out;
  }
  function shell(m, sel) {
    var ctl = m.controls ? m.controls(sel) : '';
    return '<div class="gmv-in">' +
      '<div class="gmv-top"><button type="button" class="gmv-ib" data-gmv-a="exit" aria-label="خروج">' + K.svg(K.PATH.x) + '</button>' +
      '<h2 class="gmv-t" id="gmv-t">' + m.name + '</h2>' +
      '<button type="button" class="gmv-ib" data-gmv-a="snd" aria-label="الأصوات" aria-pressed="false">' + K.svg(K.PATH.on) + '</button>' +
      '<button type="button" class="gmv-ib" data-gmv-a="pause" aria-label="إيقاف مؤقت">' + K.svg(K.PATH.pause) + '</button></div>' +
      '<div class="gmv-hud">' + hudHtml(m.hud(sel)) + '</div>' +
      '<div class="gmv-fld"><div class="gmv-stg gmh-stg">' + m.field(sel) + '<div class="gmv-msg" hidden></div></div></div>' +
      '<div class="gmv-ctl gmv-c-p"' + (ctl ? '' : ' hidden') + '>' + ctl + '</div>' +
      '<p class="gmv-sr" aria-live="polite"></p></div>';
  }
  function sndBtn() {
    try { var b = H.root.querySelector('[data-gmv-a="snd"]'), on = K.gm().snd === 1; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.innerHTML = K.svg(on ? K.PATH.on : K.PATH.off); } catch (e) { }
  }
  /* what the game may use while it runs */
  function helper() {
    return {
      root: H.root, fld: H.fld, stg: H.stg,
      rm: function () { return !!(H && H.rm); },
      setHud: setH, say: say, finish: finish, pause: pause,
      tone: function (q) { K.tone(q); },
      best: function (k) { return K.gm().b[k] || 0; },
      setBest: K.setBest
    };
  }
  function setH(k, v, pop) {
    try {
      if (!H || H.hv[k] === v) return;
      var el = H.root.querySelector('[data-gmv-k="' + k + '"]');
      H.hv[k] = v;
      if (!el) return;
      el.textContent = String(v);
      if (pop && !H.rm) { el.classList.remove('gmv-pop'); void el.offsetWidth; el.classList.add('gmv-pop'); }
    } catch (e) { }
  }

  /* ---------- the cards over the field ---------- */
  function picksHtml(m, sel) {
    var out = '', i, j, p, o, picks = m.ready.picks || [];
    for (i = 0; i < picks.length; i++) {
      p = picks[i];
      if (p.when && !p.when(sel)) continue;
      out += '<div class="gmp-pk" role="group" aria-labelledby="gmp-pl-' + p.k + '"><span class="gmp-pl" id="gmp-pl-' + p.k + '">' + p.label + '</span><div class="gmp-opts">';
      for (j = 0; j < p.opts.length; j++) {
        o = p.opts[j];
        out += '<button type="button" class="gmp-op" data-gmv-p="' + p.k + '" data-v="' + o.v + '" aria-pressed="' + (sel[p.k] === o.v ? 'true' : 'false') + '">' + o.t + '</button>';
      }
      out += '</div></div>';
    }
    return out;
  }
  function showMsg(kind, d, keep) {
    var h = '', b, m = H.mod, i;
    if (kind === 'ready') {
      h = '<h3 id="gmv-mt">' + m.ready.title + '</h3><p>' + (typeof m.ready.how === 'function' ? m.ready.how(H.sel) : m.ready.how) + '</p>' + picksHtml(m, H.sel) +
        '<div class="gmv-bts"><button type="button" class="gmp-bt" data-gmv-a="start">بدء</button><button type="button" class="gmp-bt gmp-g" data-gmv-a="exit">خروج</button></div>';
    } else if (kind === 'pause') {
      h = '<h3 id="gmv-mt">إيقاف مؤقت</h3><div class="gmv-bts gmv-col"><button type="button" class="gmp-bt" data-gmv-a="resume">استئناف</button><button type="button" class="gmp-bt gmp-g" data-gmv-a="again">إعادة</button><button type="button" class="gmp-bt gmp-g" data-gmv-a="exit">خروج</button></div>';
    } else {
      h = '<h3 id="gmv-mt">' + esc(d.title) + '</h3><div class="gmv-res">';
      for (i = 0; i < d.rows.length; i++) h += '<span><i>' + esc(d.rows[i][0]) + '</i><b>' + esc(d.rows[i][1]) + '</b></span>';
      h += '</div>' + (d.note ? '<p class="gmv-rec">' + esc(d.note) + '</p>' : '') +
        '<div class="gmv-bts"><button type="button" class="gmp-bt" data-gmv-a="again">إعادة</button><button type="button" class="gmp-bt gmp-g" data-gmv-a="exit">خروج</button></div>';
    }
    H.msg.innerHTML = '<div class="gmv-card" role="group" aria-labelledby="gmv-mt">' + h + '</div>';
    H.msg.hidden = false;
    b = keep ? H.msg.querySelector('[data-gmv-p="' + keep.k + '"][data-v="' + keep.v + '"]') : null;
    if (!b) b = H.msg.querySelector('[data-gmv-a]');
    if (b) { try { b.focus({ preventScroll: true }); } catch (e) { } }
  }
  function hideMsg() { H.msg.hidden = true; H.msg.innerHTML = ''; try { H.root.focus({ preventScroll: true }); } catch (e) { } }

  /* ---------- a fresh game on the same screen (a new seed, or another choice on the ready card) ---------- */
  function remake() {
    var m = H.mod, ctl = H.root.querySelector('.gmv-ctl'), html;
    if (H.inst && H.inst.stop) { try { H.inst.stop(); } catch (e) { } }
    H.stg.innerHTML = m.field(H.sel) + '<div class="gmv-msg" hidden></div>';
    H.msg = H.stg.querySelector('.gmv-msg');
    html = m.controls ? m.controls(H.sel) : '';
    ctl.innerHTML = html; ctl.hidden = !html;
    H.hudEl.innerHTML = hudHtml(m.hud(H.sel)); H.hv = {};
    H.inst = m.make(helper(), H.sel, H.seed);
    fit();
  }
  function paintNow() { try { if (H && H.inst && H.inst.paint) H.inst.paint(0); } catch (e) { } }
  function fit() { try { if (H && H.inst) { if (H.inst.fit) H.inst.fit(); paintNow(); } } catch (e) { } }
  function onSize() { if (H) { H.rm = K.reduced(); fit(); } }

  /* ---------- the states: ready, play, pause, over ---------- */
  function start() {
    if (!H || H.st === 'play') return;
    H.st = 'play'; H.last = 0; hideMsg(); if (K.gm().snd === 1) K.audio(); run();
  }
  function pause() {
    if (!H || H.st !== 'play') return;
    H.st = 'pause'; if (H.inst.stop) H.inst.stop();
    showMsg('pause'); paintNow(); say('إيقاف مؤقت');
  }
  function resume() {
    if (!H || H.st !== 'pause') return;
    H.st = 'play'; H.last = 0; hideMsg(); run();
  }
  function again() {
    if (!H) return;
    H.seed = seed(); remake();
    H.st = 'play'; H.last = 0; hideMsg(); run();
  }
  /* the game says it is over: res = { title, rows: [[label, value], ...], note, say } */
  function finish(res) {
    if (!H || H.st === 'over') return;
    H.st = 'over'; if (H.inst.stop) H.inst.stop();
    paintNow(); showMsg('over', res); say(res.say || res.title); K.refresh();
  }

  /* ---------- the loop ---------- */
  function run() { if (H && !H.raf) H.raf = W.requestAnimationFrame(frame); }
  function frame(ts) {
    if (!H) return;
    H.raf = 0;
    var dt = H.last ? Math.min(0.05, Math.max(0, (ts - H.last) / 1000)) : 1 / 60;
    H.last = ts;
    try { step(dt); } catch (e) { }
    if (H && H.st === 'play') run(); else if (H) H.last = 0;
  }
  function step(dt) {
    if (H.st === 'play' && H.inst.update) H.inst.update(dt);
    if (H && H.inst && H.inst.paint) H.inst.paint(dt);
  }
  /* for the tests and for nobody else: move the clock of the open game on by some milliseconds */
  function advance(ms) {
    if (!H) return;
    var left = Math.max(0, ms) / 1000, d;
    while (left > 1e-9 && H) { d = Math.min(0.05, left); step(d); left -= d; }
  }

  /* ---------- input ---------- */
  function pick(t) {
    var m = H.mod, k = t.getAttribute('data-gmv-p'), v = +t.getAttribute('data-v'), i, p;
    for (i = 0; i < (m.ready.picks || []).length; i++) if (m.ready.picks[i].k === k) p = m.ready.picks[i];
    if (!p || H.st !== 'ready') return;
    H.sel[k] = v;
    if (p.pref) K.setPref(p.pref, v);
    remake();
    showMsg('ready', null, { k: k, v: v });
  }
  function onClick(e) {
    if (!H) return;
    /* the page behind has handlers on every button that read data-* words of their own; a click inside the game never goes further than the game */
    e.stopPropagation();
    var t = e.target, a;
    t = t && t.closest ? t.closest('[data-gmv-a],[data-gmv-p]') : null;
    if (!t) return;
    if (t.hasAttribute('data-gmv-p')) { pick(t); return; }
    a = t.getAttribute('data-gmv-a');
    if (a === 'exit') { close(); return; }
    if (a === 'start') { start(); return; }
    if (a === 'resume') { resume(); return; }
    if (a === 'again') { again(); return; }
    if (a === 'pause') { if (H.st === 'play') pause(); else if (H.st === 'pause') resume(); return; }
    if (a === 'snd') { var s = K.gm(); K.put({ snd: s.snd ? 0 : 1 }); sndBtn(); if (!s.snd) { K.audio(); K.tone([[660, 0.06], [880, 0.08]]); } return; }
    if (H.st === 'play' && H.inst.act) { try { H.inst.act(a, t, e); } catch (x) { } }
  }
  function onPointer(type) {
    return function (e) {
      if (!H || !H.inst || !H.inst.pointer) return;
      var t = e.target;
      if (type === 'down' && (H.st !== 'play' || (t && t.closest && t.closest('.gmv-msg')))) return;
      if (type === 'move' && H.st !== 'play') return;
      try { H.inst.pointer(type, e); } catch (x) { }
    };
  }
  function onKey(e) {
    if (!H || e.ctrlKey || e.metaKey || e.altKey) return;
    var c = e.code || e.key, t = e.target, onBtn = t && t.tagName === 'BUTTON';
    if (e.key === 'Tab') { trap(e); return; }
    if (c === 'Escape') { e.preventDefault(); e.stopPropagation(); if (H.st === 'play') pause(); else if (H.st === 'pause') resume(); else close(); return; }
    if (c === 'KeyP') { e.preventDefault(); e.stopPropagation(); if (H.st === 'play') pause(); else if (H.st === 'pause') resume(); return; }
    if ((c === 'Space' || c === 'Enter') && !onBtn && H.st !== 'play') {
      e.preventDefault(); e.stopPropagation();
      if (H.st === 'ready') start(); else if (H.st === 'pause') resume(); else if (H.st === 'over') again();
      return;
    }
    if (H.st === 'play' && H.inst.key) { try { if (H.inst.key(e, true)) { e.preventDefault(); e.stopPropagation(); } } catch (x) { } }
  }
  function onKeyUp(e) { try { if (H && H.inst && H.inst.key) H.inst.key(e, false); } catch (x) { } }
  function trap(e) {
    var f = H.root.querySelectorAll('button:not([disabled])'), vis = [], i, first, last, a = DC.activeElement;
    for (i = 0; i < f.length; i++) if (f[i].offsetParent !== null && f[i].tabIndex >= 0) vis.push(f[i]);
    if (H.msg && !H.msg.hidden) vis = Array.prototype.slice.call(H.msg.querySelectorAll('button'));
    if (!vis.length) return;
    first = vis[0]; last = vis[vis.length - 1];
    if (!H.root.contains(a) || (H.msg && !H.msg.hidden && !H.msg.contains(a))) { e.preventDefault(); first.focus(); return; }
    if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }
  /* the page goes out of sight or loses the focus: the game waits */
  function onVis() { try { if (H && H.st === 'play' && (DC.hidden || DC.visibilityState === 'hidden')) pause(); } catch (e) { } }
  function onBlur() { try { if (H && H.st === 'play') pause(); } catch (e) { } }

  /* ---------- opening and closing ---------- */
  function readSel(m, force) {
    var sel = {}, picks = m.ready.picks || [], i, p, v, j, okv;
    for (i = 0; i < picks.length; i++) {
      p = picks[i];
      v = force && typeof force[p.k] === 'number' ? force[p.k] : (p.pref ? K.getPref(p.pref, p.def) : p.def);
      okv = false;
      for (j = 0; j < p.opts.length; j++) if (p.opts[j].v === v) okv = true;
      sel[p.k] = okv ? v : p.def;
    }
    return sel;
  }
  function open(m, opts) {
    close(true);
    opts = opts || {};
    var root = DC.createElement('div'), sel = readSel(m, opts.sel);
    root.className = 'gmv gmp gmv-' + m.id; root.id = 'gmv'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'gmv-t'); root.tabIndex = -1;
    root.innerHTML = shell(m, sel);
    DC.body.appendChild(root);
    H = {
      id: m.id, mod: m, root: root, fld: root.querySelector('.gmv-fld'), stg: root.querySelector('.gmv-stg'), msg: root.querySelector('.gmv-msg'),
      hudEl: root.querySelector('.gmv-hud'), sr: root.querySelector('.gmv-sr'), hv: {}, sel: sel, st: 'ready', inst: null, last: 0, raf: 0,
      opener: DC.activeElement, seed: opts.seed != null ? opts.seed >>> 0 : seed(), rm: K.reduced()
    };
    H.on = { click: onClick, down: onPointer('down'), move: onPointer('move'), up: onPointer('up'), key: onKey, keyup: onKeyUp, vis: onVis, blur: onBlur, size: onSize };
    root.addEventListener('click', H.on.click);
    root.addEventListener('pointerdown', H.on.down);
    root.addEventListener('pointermove', H.on.move);
    root.addEventListener('pointerup', H.on.up);
    root.addEventListener('pointercancel', H.on.up);
    DC.addEventListener('keydown', H.on.key, true);
    DC.addEventListener('keyup', H.on.keyup, true);
    DC.addEventListener('visibilitychange', H.on.vis);
    W.addEventListener('blur', H.on.blur);
    W.addEventListener('resize', H.on.size);
    W.addEventListener('orientationchange', H.on.size);
    sndBtn();
    remake();
    showMsg('ready');
    return H;
  }
  function close(quiet) {
    if (!H) return;
    var v = H;
    H = null;
    try {
      if (v.raf) W.cancelAnimationFrame(v.raf);
      if (v.inst && v.inst.stop) v.inst.stop();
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
    K.refresh();
    /* the focus goes back to the tile that opened the game; if the page was drawn again meanwhile, to the new tile of the same game */
    if (!quiet) {
      try {
        var o = v.opener;
        if (!(o && DC.body.contains(o))) o = DC.querySelector('[data-gm="' + v.id + '"]');
        if (o && o.focus) o.focus({ preventScroll: true });
      } catch (e) { }
    }
  }

  /* the phone's back key: the first press pauses, the next one leaves; the lock screen keeps its own handling */
  var prevBack = W.spBack;
  W.spBack = function () {
    try {
      var lk = DC.getElementById('lk');
      if (H && !(lk && lk.style.display === 'flex')) { if (H.st === 'play') pause(); else close(); return true; }
    } catch (e) { }
    return typeof prevBack === 'function' ? prevBack.apply(this, arguments) : false;
  };

  /* ---------- a game joins the list ---------- */
  var IDRE = /^[a-z][a-z0-9]{0,11}$/;
  function add(m) {
    try {
      if (!m || !IDRE.test(m.id) || typeof m.make !== 'function' || typeof m.field !== 'function' || typeof m.hud !== 'function' || !m.ready || typeof m.ready.title !== 'string') return false;
      if (typeof m.ready.how !== 'string' && typeof m.ready.how !== 'function') return false;
      if (/[<>&"]/.test(m.name + m.blurb + m.ready.title + (typeof m.ready.how === 'string' ? m.ready.how : ''))) return false;
      return G.define({
        id: m.id, name: m.name, blurb: m.blurb, look: 'plain',
        preview: m.preview, bestText: m.bestText, score: m.score, sum: m.sum,
        open: function (o) { return open(m, o); },
        close: function (q) { if (H && H.id === m.id) close(q); },
        live: function () { return H && H.id === m.id ? H : null; },
        advance: advance, start: start, pause: pause, resume: resume
      });
    } catch (e) { return false; }
  }

  G.host = { add: add };
})(typeof window !== 'undefined' ? window : this);
