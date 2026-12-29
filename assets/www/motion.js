/* motion.js: the motion pack (v1.5.0).
   Small, specific feedback for what she does most. Every effect is skipped when the Motion switch in settings is off (body.nomo).
   The effects are re-written for this app after the originals in "UI Moments" by Guanmo (MIT licence, https://github.com/guanmo-ai/ui-moments):
   Stroke Checklist, Like Burst, Odometer Stepper, Hold to Confirm, Leaf Tabs. (Tide progress, the toast stack and the Ink/Bloom switches
   live next to the code they belong to: the month ring in the page, fxToast in fixed.js, the switches in the settings page.)

   1. Paying an item: the check mark is drawn, the row sweeps green. Finishing a group rings its icon; finishing the month rains confetti.
   2. Numbers roll like an odometer: window.odoRoll(el, from, to), called by cnt() in the page. On a redraw of the same page the number
      rolls from what it showed before (MEM in the page), on a page change from zero.
   3. Hold to confirm: a button with class "hold" (see holdBtn in tools.js) has to be pressed and held; a tap only explains. When the hold
      is complete this file clicks the button, so the page's own handlers run unchanged. A click that is not from a finger or a key
      (a screen reader's double tap, a script) is taken as deliberate and goes straight through.
   4. The nav indicator is a leaf that turns as it slides to the new tab.
   Uses page globals: D, V, M, fm, covName, burst, fxToast, NAT. */
(function () {
  'use strict';
  var doc = document;
  function nomo() { return !!(doc.body && doc.body.classList.contains('nomo')); }
  function q(s, r) { return (r || doc).querySelector(s); }
  function qa(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function now() { return performance.now(); } /* monotonic: these are all short intervals, a clock change must not matter */
  function haptic(k) { try { NAT.haptic(k); } catch (e) { } }

  /* ---------- styles ---------- */
  var css = [
    /* 1. the check mark and the row */
    '.tk path{stroke-dasharray:24;stroke-dashoffset:0}',
    '.ck.drw{animation:mo-ckp .55s cubic-bezier(.3,1.7,.5,1)}',
    '.ck.drw .tk path{animation:mo-tkd .38s .08s cubic-bezier(.45,.1,.2,1) both}',
    '@keyframes mo-ckp{0%{transform:scale(.7)}55%{transform:scale(1.22)}100%{transform:scale(1)}}',
    '@keyframes mo-tkd{from{stroke-dashoffset:24}to{stroke-dashoffset:0}}',
    '.it.pd{animation:none!important;position:relative;overflow:hidden}',
    '.it.pd::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(100deg,transparent 0,rgba(46,155,103,.3) 45%,transparent 90%);transform:translateX(100%);animation:mo-swp .75s .05s ease-out both}',
    '@keyframes mo-swp{from{transform:translateX(100%)}to{transform:translateX(-100%)}}',
    /* like burst: a ring and short sparks */
    '.spk{position:fixed;width:0;height:0;z-index:99;pointer-events:none}',
    '.spk .sr{position:absolute;left:-16px;top:-16px;width:32px;height:32px;border-radius:50%;border:2px solid var(--ac2);opacity:0;animation:mo-sring .6s ease-out both}',
    '.spk .ss{position:absolute;left:-2px;top:-5px;width:4px;height:10px;border-radius:3px;background:var(--ac2);opacity:0;animation:mo-ssp .65s cubic-bezier(.2,.7,.3,1) both}',
    '.spk .ss:nth-child(3n){background:var(--ac)}.spk .ss:nth-child(3n+1){background:#2E9B67}',
    '@keyframes mo-sring{0%{opacity:.95;transform:scale(.3)}100%{opacity:0;transform:scale(2.6)}}',
    '@keyframes mo-ssp{0%{opacity:1;transform:rotate(var(--a)) translateY(-12px)}100%{opacity:0;transform:rotate(var(--a)) translateY(calc(var(--d) * -1px)) scaleY(.4)}}',
    '.gh.gdn .ico{animation:mo-icp .7s cubic-bezier(.3,1.7,.5,1)}',
    '@keyframes mo-icp{40%{transform:scale(1.4) rotate(-12deg)}}',
    /* 2. odometer: every digit is a window onto a strip 0-9; the digit itself stays real text, so the number reads and copies normally */
    '.odm{direction:ltr;unicode-bidi:isolate}',
    '.od{display:inline-block;position:relative;clip-path:inset(0 -1px);line-height:1.2;font-style:normal}',
    '.od::before{content:"0\\A 1\\A 2\\A 3\\A 4\\A 5\\A 6\\A 7\\A 8\\A 9";display:none;position:absolute;left:0;right:0;top:0;white-space:pre;text-align:center;line-height:1.2}',
    '.odoing .od.r{-webkit-mask-image:linear-gradient(transparent,#000 16%,#000 84%,transparent);mask-image:linear-gradient(transparent,#000 16%,#000 84%,transparent)}',
    '.odoing .od.r>span{visibility:hidden}',
    '.odoing .od.r::before{display:block;animation:mo-odr var(--t,700ms) var(--dl,0ms) cubic-bezier(.2,.8,.2,1) both}',
    '@keyframes mo-odr{from{transform:translateY(calc(var(--a) * -1.2em))}to{transform:translateY(calc(var(--b) * -1.2em))}}',
    /* 3. hold to confirm */
    '.hold{position:relative;overflow:hidden;isolation:isolate;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation;transition:transform .25s cubic-bezier(.3,1.4,.5,1)}',
    '.hold .hf{position:absolute;inset:0;z-index:0;background:rgba(255,255,255,.3);transform:scaleX(0);transform-origin:100% 50%;pointer-events:none}',
    '.hold .hl{position:relative;z-index:1;display:block;transition:opacity .2s,filter .2s}',
    '.hold .hl small{display:block;font-size:11px;font-weight:500;opacity:.85;margin-top:1px}',
    '.hold[data-holding]{transform:scale(.97)}',
    '.hold[data-done] .hl{opacity:0;filter:blur(3px)}',
    '.hold .hk{position:absolute;left:50%;top:50%;width:24px;height:24px;margin:-12px 0 0 -12px;z-index:1;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:24;stroke-dashoffset:24;transition:stroke-dashoffset .35s .1s}',
    '.hold[data-done] .hk{stroke-dashoffset:0}',
    '.hold.hn{animation:mo-hn .4s}',
    '@keyframes mo-hn{20%{transform:translateX(-4px)}45%{transform:translateX(4px)}70%{transform:translateX(-2px)}}',
    /* 4. the nav leaf turns while it slides */
    '.ind.lf{animation:mo-leaf .65s cubic-bezier(.3,1.2,.5,1)}',
    '@keyframes mo-leaf{0%{rotate:y 0deg;scale:1 1}35%{rotate:y calc(var(--ld,1) * 30deg);scale:1.04 1.06}100%{rotate:y 0deg;scale:1 1}}'
  ].join('\n');
  var st = doc.createElement('style');
  st.textContent = css;
  doc.head.appendChild(st);

  /* ---------- 1. paying an item ---------- */
  /* the page redraws on every tap, so the tap is remembered (what each check and each group looked like) and compared with the redraw */
  var snap = null;
  function readState() {
    var app = q('#app');
    if (!app) return null;
    var ck = {}, gw = {}, g = null, mw = 0, mp = 0;
    Array.prototype.forEach.call(app.children, function (el) {
      if (el.classList.contains('gh')) { g = el.getAttribute('data-cap') || ''; gw[g] = { w: 0, p: 0 }; return; }
      if (el.classList.contains('wkc2')) { /* a week strip: its chips count like rows (a lapsed week is not waiting for anything) */
        qa('.wk', el).forEach(function (c) {
          ck[c.getAttribute('data-t')] = c.getAttribute('aria-pressed') === 'true';
          if (g === null) return;
          if (c.classList.contains('p')) { gw[g].p++; mp++; } else if (!c.classList.contains('lp')) { gw[g].w++; mw++; }
        });
        return;
      }
      if (!el.classList.contains('it')) return;
      var b = q('.ck', el);
      if (b) ck[b.getAttribute('data-t')] = b.getAttribute('aria-pressed') === 'true';
      if (g === null) return;
      if (el.classList.contains('w')) { gw[g].w++; mw++; } else if (el.classList.contains('p')) { gw[g].p++; mp++; }
    });
    return { ck: ck, gw: gw, mw: mw, mp: mp };
  }
  window.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('.ck,.wk')) snap = { t: now(), s: readState() };
  }, true);

  function sparks(x, y, n) {
    if (nomo()) return;
    var h = doc.createElement('div'), html = '<i class="sr"></i>', i;
    h.className = 'spk'; h.style.left = x + 'px'; h.style.top = y + 'px';
    for (i = 0; i < n; i++) html += '<i class="ss" style="--a:' + Math.round(i * 360 / n + Math.random() * 14 - 7) + 'deg;--d:' + (26 + Math.round(Math.random() * 14)) + '"></i>';
    h.innerHTML = html;
    doc.body.appendChild(h);
    setTimeout(function () { if (h.parentNode) h.parentNode.removeChild(h); }, 850);
  }
  function groupDone(g) {
    var gh = q('#app .gh[data-cap="' + g + '"]');
    if (!gh) return;
    var ic = q('.ico', gh), nameEl = gh.firstElementChild, nm = nameEl ? nameEl.textContent : '';
    if (ic) nm = nm.replace(ic.textContent, '');
    nm = nm.replace(/^\s+|\s+$/g, '');
    if (!nomo()) {
      gh.classList.add('gdn');
      var r = (ic || gh).getBoundingClientRect();
      sparks(r.left + r.width / 2, r.top + r.height / 2, 10);
      haptic(0);
    }
    if (typeof fxToast === 'function') fxToast('انسددت كل بنود ' + nm, 'check');
  }
  function monthDone() {
    if (!nomo()) {
      try { if (typeof burst === 'function') burst(innerWidth / 2, 150, 40); } catch (e) { }
      sparks(innerWidth / 2, 150, 14);
      haptic(2);
    }
    if (typeof fxToast === 'function') fxToast('انسددت كل بنود ' + (typeof covName === 'function' ? covName(M) : 'الشهر'), 'party');
  }
  function onApp() {
    if (!snap) return;
    var sn = snap, cur;
    snap = null;
    if (now() - sn.t > 1500 || !sn.s) return;
    cur = readState();
    if (!cur) return;
    var fresh = Object.keys(cur.ck).filter(function (k) { return cur.ck[k] && sn.s.ck[k] === false; });
    if (!fresh.length) return;
    if (!nomo()) {
      fresh.forEach(function (k) {
        var b = q('#app .ck[data-t="' + k + '"],#app .wk[data-t="' + k + '"]'), row = b && b.closest('.it');
        if (b) b.classList.add('drw');
        if (row) row.classList.add('pd');
      });
    }
    if (sn.s.mw > 0 && cur.mw === 0 && cur.mp > 0) monthDone();
    else Object.keys(cur.gw).forEach(function (g) {
      var a = sn.s.gw[g], c = cur.gw[g];
      if (a && a.w > 0 && c.w === 0 && c.p > 0) groupDone(g);
    });
  }

  /* ---------- 2. odometer ---------- */
  var odoSeq = 0;
  function split(s) {
    var m = /^-?([\d,]*)(?:\.(\d+))?$/.exec(s);
    return m ? { ip: m[1].replace(/,/g, ''), fp: m[2] || '' } : null;
  }
  window.odoRoll = function (el, from, to) {
    if (!el || !el.isConnected) return;
    var ts = fm(to), a, b;
    var plain = function () { el._o = 0; el.classList.remove('odm', 'odoing'); el.textContent = ts; };
    if (D.hide || nomo() || from === to) { plain(); return; }
    a = split(fm(from)); b = split(ts);
    if (!a || !b) { plain(); return; }
    var id = ++odoSeq, cols = [], frag = doc.createDocumentFragment(), inFrac = false, i;
    el._o = id;
    for (i = 0; i < ts.length; i++) {
      var c = ts.charAt(i);
      if (c === '.') inFrac = true;
      if (!/\d/.test(c)) { frag.appendChild(doc.createTextNode(c)); continue; }
      var col = doc.createElement('i'), sp = doc.createElement('span');
      col.className = 'od'; sp.textContent = c; col.appendChild(sp);
      cols.push({ c: c, f: '0', inFrac: inFrac, el: col });
      frag.appendChild(col);
    }
    /* from-digits: the whole part lined up on the right, the decimals on the left */
    var ints = cols.filter(function (x) { return !x.inFrac; });
    ints.forEach(function (x, j) {
      var r = ints.length - 1 - j;
      x.f = a.ip.length > r ? a.ip.charAt(a.ip.length - 1 - r) : '0';
    });
    cols.filter(function (x) { return x.inFrac; }).forEach(function (x, j) { x.f = a.fp.charAt(j) || '0'; });
    var rolling = cols.filter(function (x) { return x.f !== x.c; }), end = 0;
    rolling.forEach(function (x, j) {
      var rank = Math.min(rolling.length - 1 - j, 5), t = Math.min(900, 480 + 45 * Math.abs(+x.c - +x.f)), dl = rank * 40;
      x.el.className = 'od r';
      x.el.style.cssText = '--a:' + x.f + ';--b:' + x.c + ';--t:' + t + 'ms;--dl:' + dl + 'ms';
      end = Math.max(end, t + dl);
    });
    el.textContent = '';
    el.appendChild(frag);
    el.classList.add('odm');
    if (!rolling.length) return;
    el.classList.add('odoing');
    setTimeout(function () { if (el._o === id) el.classList.remove('odoing'); }, end + 90);
  };

  /* ---------- 3. hold to confirm ---------- */
  var H = null, swallowUntil = 0, doneByPointer = false, lastKey = -1e9, lastPtr = -1e9;
  function holdOf(t) { return t && t.closest ? t.closest('button.hold') : null; }
  function kit(b) {
    var f = q('.hf', b);
    if (!f) { f = doc.createElement('i'); f.className = 'hf'; b.insertBefore(f, b.firstChild); }
    if (!q('.hk', b)) {
      var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('class', 'hk'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
      s.innerHTML = '<path d="M5.5 12.8l4.4 4.4 8.6-9.4"/>';
      b.appendChild(s);
    }
    return f;
  }
  function holdStart(b) {
    if (H || b.disabled || b.hasAttribute('data-done')) return false;
    var f = kit(b);
    f.style.transition = 'none'; f.style.transform = 'scaleX(0)';
    H = { b: b, f: f, t0: performance.now(), d: +b.getAttribute('data-hold') || 900, raf: 0, pid: null };
    b.setAttribute('data-holding', '');
    haptic(0);
    holdTick();
    return true;
  }
  function holdTick() {
    if (!H) return;
    if (!H.b.isConnected) { H = null; return; }
    var p = Math.min(1, (performance.now() - H.t0) / H.d);
    H.f.style.transform = 'scaleX(' + p + ')';
    if (p >= 1) { holdDone(); return; }
    H.raf = requestAnimationFrame(holdTick);
  }
  function holdCancel() {
    if (!H) return;
    var h = H;
    H = null;
    cancelAnimationFrame(h.raf);
    h.b.removeAttribute('data-holding');
    h.f.style.transition = 'transform .3s cubic-bezier(.3,1,.4,1)';
    h.f.style.transform = 'scaleX(0)';
  }
  function holdDone() {
    var h = H;
    H = null;
    cancelAnimationFrame(h.raf);
    h.b.removeAttribute('data-holding');
    h.b.setAttribute('data-done', '');
    doneByPointer = h.pid !== null;
    haptic(2);
    /* a moment for the check to show, then the page's own handler runs (the click is let through by __holdOk) */
    setTimeout(function () {
      if (h.b.isConnected) { h.b.__holdOk = true; try { h.b.click(); } finally { h.b.__holdOk = false; } }
      setTimeout(function () {
        if (!h.b.isConnected) return;
        h.b.removeAttribute('data-done');
        h.f.style.transition = 'transform .3s'; h.f.style.transform = 'scaleX(0)';
      }, 900);
    }, 300);
  }
  window.addEventListener('pointerdown', function (e) {
    lastPtr = now();
    var b = holdOf(e.target);
    if (!b || (e.button || 0) > 0) return;
    if (holdStart(b)) { H.pid = e.pointerId; H.x = e.clientX; H.y = e.clientY; }
  }, true);
  window.addEventListener('pointermove', function (e) {
    if (H && H.pid === e.pointerId && Math.abs(e.clientX - H.x) + Math.abs(e.clientY - H.y) > 24) holdCancel();
  }, true);
  ['pointerup', 'pointercancel'].forEach(function (t) {
    window.addEventListener(t, function (e) {
      if (H && H.pid === e.pointerId) holdCancel();
      /* the click that follows the finger lifting after a completed hold must not hit whatever the page now shows under it */
      if (doneByPointer) { swallowUntil = now() + 700; doneByPointer = false; }
    }, true);
  });
  window.addEventListener('click', function (e) {
    var b = holdOf(e.target);
    if (!b || b.__holdOk) return;
    if (now() < swallowUntil) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.detail === 0 && now() - lastKey > 1000 && now() - lastPtr > 1000) return;
    e.preventDefault(); e.stopPropagation();
    /* a tap is not enough: say so on the button itself (the shake is skipped when motion is off, the words are not) */
    b.classList.remove('hn'); void b.offsetWidth; b.classList.add('hn');
    var sm = q('small', b);
    if (sm) {
      if (!sm._t) sm._w = sm.textContent;
      sm.textContent = 'استمرار الضغط لين يمتلئ الزر';
      clearTimeout(sm._t);
      sm._t = setTimeout(function () { sm.textContent = sm._w; sm._t = 0; }, 1600);
    }
  }, true);
  window.addEventListener('keydown', function (e) {
    var b = holdOf(e.target);
    if (!b || (e.key !== ' ' && e.key !== 'Enter')) return;
    lastKey = now();
    e.preventDefault();
    if (!e.repeat) holdStart(b);
  }, true);
  window.addEventListener('keyup', function (e) {
    var b = holdOf(e.target);
    if (!b || (e.key !== ' ' && e.key !== 'Enter')) return;
    e.preventDefault();
    if (H && H.b === b && H.pid === null) holdCancel();
  }, true);
  doc.addEventListener('focusout', function (e) { if (H && H.pid === null && H.b === holdOf(e.target)) holdCancel(); });
  doc.addEventListener('contextmenu', function (e) { if (holdOf(e.target)) e.preventDefault(); }, true);

  /* ---------- 4. the nav leaf ---------- */
  function navWatch() {
    var nav = q('nav');
    if (!nav || typeof MutationObserver === 'undefined') return;
    function idx() {
      var bs = qa('button', nav), i;
      for (i = 0; i < bs.length; i++) if (bs[i].classList.contains('on')) return i;
      return -1;
    }
    var cur = idx();
    new MutationObserver(function () {
      var i = idx();
      if (i < 0 || i === cur) return;
      var dir = i > cur ? 1 : -1, ind = q('.ind', nav);
      cur = i;
      if (!ind || nomo()) return;
      ind.style.setProperty('--ld', String(getComputedStyle(nav).direction === 'rtl' ? -dir : dir));
      ind.classList.remove('lf'); void ind.offsetWidth; ind.classList.add('lf');
      setTimeout(function () { ind.classList.remove('lf'); }, 700);
    }).observe(nav, { attributes: true, attributeFilter: ['class'], subtree: true });
  }

  function attach() {
    var app = q('#app');
    if (app && typeof MutationObserver !== 'undefined') new MutationObserver(onApp).observe(app, { childList: true });
    navWatch();
  }
  if (q('#app')) attach(); else doc.addEventListener('DOMContentLoaded', attach);
})();
