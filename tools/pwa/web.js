/* web.js (the iPhone / web edition only; it is in neither Android build): what the page needs when there is no Android app around it.
   Loaded after native.js and onboard.js, before the page's own script. It uses the page's globals (NAT, STO, GEN, ONB, applyState, D) at call time,
   and every entry point is wrapped: if anything here fails the app simply runs as the plain page does in a browser.

   1. Safari without the Home Screen icon (iPhone, iPad): the app is covered by a screen that explains how to add it, and nothing is stored.
      Safari keeps a site's data in a different place from the Home Screen app, and deletes it after 7 days without a visit,
      so a budget typed into the Safari tab would be lost or would not be there when the icon is opened.
   2. NAT.toast shows a message inside the page (the Android app shows it natively).
   3. NAT.exportBackup opens the iOS share sheet with the file (a download link would open the file inside the app, with no way back).
   4. NAT.pick puts its file input into the page (iOS ignores one that is not).
   5. A backup made by the owner's build has no "welcome finished" mark; importing it must not bring the welcome back over the data.
   6. The service worker (sw.js) keeps the app on the phone so it opens without a connection; a new version waits for the next launch.
   7. The page is told when it comes back to the front (the Android app does that natively). */
(function (W) {
  'use strict';
  var DOC = W.document, NV = W.navigator, UA = NV.userAgent || '';

  /* the app is served over HTTPS only (the host should also redirect and send HSTS, see HOSTING.md); if it was opened over plain http,
     go to the https address at once. A computer testing on localhost is left alone. */
  try {
    if (W.location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(W.location.hostname)) {
      W.location.replace('https:' + W.location.href.slice(5));
      return;
    }
  } catch (e) { }

  var IOS = /iPad|iPhone|iPod/.test(UA) || (/Macintosh/.test(UA) && NV.maxTouchPoints > 1);
  function standalone() {
    try { return NV.standalone === true || (W.matchMedia && W.matchMedia('(display-mode: standalone)').matches); } catch (e) { return false; }
  }
  /* #nogate (or ?nogate) opens the app inside Safari for testing; it is not in the instructions that friends get */
  var BYPASS = /nogate/.test(String(W.location.hash || '') + String(W.location.search || ''));
  var GATE = IOS && !standalone() && !BYPASS;

  try {
    var root = DOC.documentElement;
    root.classList.add('w-web');
    if (IOS) root.classList.add('w-ios');
    if (standalone()) root.classList.add('w-standalone');
  } catch (e) { }

  /* ---------- 2. messages ---------- */
  var tEl = null, tTm = 0;
  function toastEl() {
    if (tEl) return tEl;
    try {
      tEl = DOC.createElement('div');
      tEl.id = 'wtoast';
      tEl.setAttribute('role', 'status');
      tEl.setAttribute('aria-live', 'polite');
      DOC.body.appendChild(tEl);
    } catch (e) { tEl = null; }
    return tEl;
  }
  function toast(s) {
    try {
      var el = toastEl(), t = String(s == null ? '' : s);
      if (!el || !t) return;
      try { if (W.GEN && typeof GEN.t === 'function') t = GEN.t(t); } catch (e) { }
      clearTimeout(tTm);
      el.classList.remove('on');
      el.textContent = t;
      void el.offsetWidth;               // so the same message twice in a row shows again
      el.classList.add('on');
      tTm = setTimeout(function () { el.classList.remove('on'); }, 2800);
    } catch (e) { }
  }

  /* ---------- 3 and 4. backup out and in ---------- */
  var origExport = W.NAT && NAT.exportBackup, sharing = false;
  function exportBackup(name, json) {
    var f = null,
        /* In the Home Screen app on iPhone a download link opens the file inside the app with no way back (WebKit bugs 236943, 290847),
           so there a share that fails is reported and never turned into a download. A computer, an Android browser and Safari (#nogate) still download. */
        noDl = IOS && standalone();
    try {
      if (IOS && W.File && NV.share && NV.canShare) {
        f = new W.File([json], name, { type: 'application/json' });
        if (!NV.canShare({ files: [f] })) f = null;
      }
    } catch (e) { f = null; }
    if (!f) return noDl ? 'ما تتوفر المشاركة في هالإصدار من iOS. المطلوب iOS 16.4 أو أحدث.' : (origExport ? origExport(name, json) : 'تعذر حفظ النسخة');
    /* a second tap while the share sheet is opening is refused by Safari (NotAllowedError); ignore it instead of reporting an error */
    if (sharing) return '';
    sharing = true;
    var p;
    try { p = NV.share({ files: [f] }); } catch (e) { p = W.Promise.reject(e); }
    return p.then(
      function () { sharing = false; return 'تم تجهيز النسخة الاحتياطية'; },
      function (e) {
        sharing = false;
        if (e && e.name === 'AbortError') return '';
        return noDl || !origExport ? 'ما انفتحت المشاركة. المحاولة مرة ثانية غالباً تنجح.' : origExport(name, json);
      }
    );
  }
  function pick(cb) {
    var i = DOC.createElement('input'), done = false;
    function fin(t) {
      if (done) return;
      done = true;
      try { i.parentNode && i.parentNode.removeChild(i); } catch (e) { }
      try { cb(t); } catch (e) { setTimeout(function () { throw e; }, 0); }
    }
    i.type = 'file';
    i.accept = '.json,application/json';
    i.setAttribute('aria-hidden', 'true');
    i.tabIndex = -1;
    i.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
    i.addEventListener('change', function () {
      var f = i.files && i.files[0], r;
      if (!f) { fin(null); return; }
      r = new W.FileReader();
      r.onload = function () { fin(String(r.result)); };
      r.onerror = function () { fin(null); };
      r.readAsText(f);
    });
    i.addEventListener('cancel', function () { fin(null); });
    DOC.body.appendChild(i);
    i.click();
  }

  /* ---------- 5. importing a backup of the owner's build ---------- */
  function wrapApply() {
    try {
      if (typeof W.applyState !== 'function' || W.applyState.__web) return;
      var o = W.applyState;
      W.applyState = function (s) {
        try { if (s && typeof s === 'object' && !s.onb) s.onb = 1; } catch (e) { }
        return o.apply(this, arguments);
      };
      W.applyState.__web = 1;
    } catch (e) { }
  }

  /* ---------- 6. offline ---------- */
  function worker() {
    if (!('serviceWorker' in NV) || !/^https?:$/.test(W.location.protocol)) return;
    W.addEventListener('load', function () {
      NV.serviceWorker.register('sw.js').then(function (reg) {
        if (!reg) return;
        DOC.addEventListener('visibilitychange', function () { if (!DOC.hidden) { try { reg.update(); } catch (e) { } } });
        reg.addEventListener('updatefound', function () {
          var w = reg.installing;
          if (!w) return;
          w.addEventListener('statechange', function () {
            if (w.state === 'installed' && NV.serviceWorker.controller) toast('فيه تحديث جديد. يتفعّل عند الفتح الجاي.');
          });
        });
      }).then(null, function () { });
    });
  }

  /* ---------- 1. the screen that asks for the Home Screen icon ---------- */
  var SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 15V3.5M8.2 7.1L12 3.3l3.8 3.8M8 10H7a2.5 2.5 0 0 0-2.5 2.5v6A2.5 2.5 0 0 0 7 21h10a2.5 2.5 0 0 0 2.5-2.5v-6A2.5 2.5 0 0 0 17 10h-1"/></svg>';
  var PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>';
  function gate() {
    var g = DOC.createElement('div');
    g.id = 'wgate';
    g.setAttribute('role', 'dialog');
    g.setAttribute('aria-modal', 'true');
    g.setAttribute('aria-labelledby', 'wgt');
    g.setAttribute('lang', 'ar');
    g.setAttribute('dir', 'rtl');
    /* neutral wording only: this is shown before the person has chosen how the app talks to them */
    g.innerHTML =
      '<div class="wgc">' +
      '<img class="wgi" src="icon-192.png" alt="" width="64" height="64">' +
      '<h1 id="wgt" tabindex="-1">فيّاض على الآيفون</h1>' +
      '<p>عشان تشتغل بدون إنترنت وتنحفظ بياناتك، لازم تنضاف أولاً إلى الشاشة الرئيسية:</p>' +
      '<ol>' +
      '<li><span class="wgs">' + SHARE + '</span><span>زر المشاركة (أسفل Safari أو داخل قائمة النقاط الثلاث)</span></li>' +
      '<li><span class="wgs">' + PLUS + '</span><span>«إضافة إلى الشاشة الرئيسية»</span></li>' +
      '<li><span class="wgs"><img src="icon-192.png" alt=""></span><span>فتح «فيّاض» من الأيقونة الجديدة</span></li>' +
      '</ol>' +
      '<p class="wgn">لو انفتح الرابط داخل واتساب أو أي تطبيق ثاني، يلزم فتحه من Safari نفسه.</p>' +
      '</div>';
    /* a child of <html>, not of <body>: the welcome screen makes every child of <body> inert */
    DOC.documentElement.appendChild(g);
    try { DOC.body.inert = true; } catch (e) { }
    try { DOC.body.setAttribute('aria-hidden', 'true'); } catch (e) { }
    try { DOC.getElementById('wgt').focus({ preventScroll: true }); } catch (e) { }
  }

  /* ---------- start ---------- */
  var api = { ios: IOS, gated: GATE, standalone: standalone(), toast: toast, exportBackup: exportBackup, pick: pick };
  W.WEB = api;

  try {
    if (W.NAT) {
      NAT.toast = toast;
      NAT.exportBackup = exportBackup;
      NAT.pick = pick;
    }
    toastEl();
  } catch (e) { }

  if (GATE) {
    try {
      if (W.STO) { STO.get = function () { return null; }; STO.set = function () { return true; }; }
      if (W.ONB) ONB.start = function () { };
      gate();
    } catch (e) { }
  } else {
    try {
      if (W.ONB && typeof ONB.start === 'function') {
        var s0 = ONB.start;
        ONB.start = function () { wrapApply(); return s0.apply(this, arguments); };
      }
    } catch (e) { }
    try { if (standalone() && NV.storage && NV.storage.persist) NV.storage.persist().then(null, function () { }); } catch (e) { }
    DOC.addEventListener('visibilitychange', function () {
      try { if (!DOC.hidden && typeof W.__resumed === 'function') W.__resumed(); } catch (e) { }
    });
  }
  worker();
})(window);
