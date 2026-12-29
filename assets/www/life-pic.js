/* life-pic.js (1.25.0): choosing one picture for the dream board of «لوحتي».
   Inside the Android app the phone's own picker is used (SPNative.pickPicture): the phone reads the picture, turns it upright, shrinks it and writes a small JPEG,
   then calls window.__picPicked(status, data). In a normal browser (the iPhone edition, a computer) a hidden file chooser is used and the same shrinking is done
   here on a canvas. Either way the page gets the same thing: status 'ok' with a JPEG as a data address of at most LIMITS.img characters, or 'cancel', 'bad' (not a picture,
   or it cannot be opened) or 'big' (too big to shrink into the limit). The page checks what it gets again (LIFEC.okPic) before it uses it.
   The numbers (the long side, the order of the tries) are the same as PicMath.java; tests/pic-java.test.js checks that they agree.
   Plain ES5 on purpose. It makes no network request, keeps nothing, and writes the picture nowhere but into the data the page already keeps. */
(function (W) {
  'use strict';

  var P = {};
  P.SIDE = 512;                                            /* the longest side kept, in pixels */
  P.MAXCHARS = 64000;                                      /* the biggest data address; the same number as LIFEC.LIMITS.img */
  P.MAXPIXELS = 100000000;                                 /* a picture of more pixels than this is refused */
  P.MAXFILE = 60 * 1024 * 1024;                            /* a file of more bytes than this is not even opened (browser path) */
  P.PREFIX = 'data:image/jpeg;base64,';
  /* the tries, in order: [JPEG quality 0..1, size in percent of SIDE]; each is smaller than the one before, so the first that fits is the best that fits */
  P.TRIES = [[0.78, 100], [0.70, 100], [0.62, 100], [0.54, 100], [0.46, 100], [0.62, 85], [0.54, 85], [0.46, 85], [0.54, 70], [0.46, 70]];

  /* the size to keep: the long side at most SIDE * pct / 100, the same shape, never bigger than it was, each side at least 1 (the same rounding as PicMath.fit) */
  P.fit = function (w, h, pct) {
    var ww = Math.max(Math.floor(w) || 0, 1), hh = Math.max(Math.floor(h) || 0, 1);
    var side = Math.max(1, Math.floor(P.SIDE * Math.max(Math.floor(pct) || 0, 1) / 100));
    var longest = Math.max(ww, hh), half = Math.floor(longest / 2);
    if (longest <= side) return [ww, hh];
    return [Math.max(Math.floor((ww * side + half) / longest), 1), Math.max(Math.floor((hh * side + half) / longest), 1)];
  };

  /* true when this is a JPEG data address of an allowed length (the page does the full check in LIFEC.okPic) */
  P.okData = function (s) {
    return typeof s === 'string' && s.length <= P.MAXCHARS && s.indexOf(P.PREFIX + '/9j/') === 0;
  };

  var STATES = { ok: 1, cancel: 1, bad: 1, big: 1 };
  var pending = null;        /* the function waiting for the answer */
  var lastAt = 0;            /* when the picker was last opened, to ignore a double tap */

  function native() {
    var n = W.SPNative;
    return n && typeof n.pickPicture === 'function' ? n : null;
  }
  P.native = function () { return !!native(); };

  function finish(status, data) {
    var f = pending;
    pending = null;
    if (!f) return;
    if (!STATES[status]) { status = 'bad'; data = ''; }
    if (status !== 'ok' || !P.okData(data)) data = '';
    if (status === 'ok' && !data) status = 'bad';
    try { f(status, data); } catch (e) { /* the page's own handler failed; nothing more to do here */ }
  }

  /* the phone calls this when the person has chosen, or has not */
  W.__picPicked = function (status, data) { finish(String(status), typeof data === 'string' ? data : ''); };

  /* ---------- the browser path ---------- */
  function scaleStep(src, sw, sh, tw, th) {
    /* shrink in halves while the picture is more than twice the target, so a big photo does not come out jagged */
    var cv, g, cw = sw, ch = sh, cur = src;
    while (cw / 2 >= tw && ch / 2 >= th) {
      var nw = Math.max(Math.floor(cw / 2), 1), nh = Math.max(Math.floor(ch / 2), 1);
      cv = document.createElement('canvas');
      cv.width = nw; cv.height = nh;
      g = cv.getContext('2d');
      if (!g) return null;
      g.fillStyle = '#fff'; g.fillRect(0, 0, nw, nh);
      g.imageSmoothingEnabled = true;
      try { g.imageSmoothingQuality = 'high'; } catch (e) { /* an older browser: the default quality */ }
      g.drawImage(cur, 0, 0, cw, ch, 0, 0, nw, nh);
      cur = cv; cw = nw; ch = nh;
    }
    cv = document.createElement('canvas');
    cv.width = tw; cv.height = th;
    g = cv.getContext('2d');
    if (!g) return null;
    g.fillStyle = '#fff'; g.fillRect(0, 0, tw, th);          /* see-through parts go on white: a JPEG has no transparency */
    g.imageSmoothingEnabled = true;
    try { g.imageSmoothingQuality = 'high'; } catch (e2) { /* the default quality */ }
    g.drawImage(cur, 0, 0, cw, ch, 0, 0, tw, th);
    return cv;
  }

  function shrink(img) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (!(w > 0 && h > 0)) return { status: 'bad', data: '' };
    if (w * h > P.MAXPIXELS) return { status: 'big', data: '' };
    var base = P.fit(w, h, 100);
    var upright = scaleStep(img, w, h, base[0], base[1]);
    if (!upright) return { status: 'bad', data: '' };
    var n, f, cv, url;
    for (n = 0; n < P.TRIES.length; n++) {
      f = P.fit(base[0], base[1], P.TRIES[n][1]);
      cv = (f[0] === base[0] && f[1] === base[1]) ? upright : scaleStep(upright, base[0], base[1], f[0], f[1]);
      if (!cv) return { status: 'bad', data: '' };
      try { url = cv.toDataURL('image/jpeg', P.TRIES[n][0]); } catch (e) { return { status: 'bad', data: '' }; }
      if (url.indexOf(P.PREFIX) !== 0) return { status: 'bad', data: '' };       /* this browser cannot write a JPEG */
      if (P.okData(url)) return { status: 'ok', data: url };
    }
    return { status: 'big', data: '' };
  }
  P.shrink = shrink;

  function pickWeb() {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.setAttribute('aria-hidden', 'true');
    inp.tabIndex = -1;
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    var gone = false;
    function drop() {
      if (gone) return;
      gone = true;
      try { if (inp.parentNode) inp.parentNode.removeChild(inp); } catch (e) { /* already gone */ }
    }
    inp.addEventListener('cancel', function () { drop(); finish('cancel', ''); });
    inp.addEventListener('change', function () {
      var file = inp.files && inp.files[0];
      drop();
      if (!file) { finish('cancel', ''); return; }
      if (file.size > P.MAXFILE) { finish('big', ''); return; }
      var rd = new FileReader();
      rd.onerror = function () { finish('bad', ''); };
      rd.onload = function () {
        var src = String(rd.result || '');
        if (src.indexOf('data:image/') !== 0) { finish('bad', ''); return; }
        var img = new Image();
        img.onerror = function () { finish('bad', ''); };
        img.onload = function () {
          var r;
          try { r = shrink(img); } catch (e) { r = { status: 'bad', data: '' }; }
          finish(r.status, r.data);
        };
        img.src = src;
      };
      try { rd.readAsDataURL(file); } catch (e2) { finish('bad', ''); }
    });
    document.body.appendChild(inp);
    inp.click();
  }

  /* opens the picker; cb(status, data) is called once when the person has chosen or has not. A second tap within a moment is ignored. */
  P.pick = function (cb) {
    var now = Date.now();
    if (pending && now - lastAt < 1500) return false;
    lastAt = now;
    pending = typeof cb === 'function' ? cb : null;
    var n = native();
    if (n) {
      try { n.pickPicture(); } catch (e) { finish('bad', ''); }
      return true;
    }
    try { pickWeb(); } catch (e2) { finish('bad', ''); }
    return true;
  };

  W.LIFEPIC = P;
  if (typeof module !== 'undefined' && module.exports) module.exports = P;
})(typeof window !== 'undefined' ? window : this);
