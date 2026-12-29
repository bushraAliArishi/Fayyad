/* onboard.js (the friends' edition only; it is not part of the owner's build): what a new person sees the first time.
   Step 1 asks how the app should talk to them (feminine or masculine). Nothing else, and not one gendered word in it.
   Step 2 asks for the salary and the day it arrives, which is all the app needs to start; "later" skips it.
   The place in the story is kept in the database: D.gen set = step 1 is done, D.onb = 1 = finished (or skipped).
   Loaded after gender.js. It uses the page's own globals (D, S, M, save, go, fxBoot, fxK, NAT, GEN) at call time,
   and every entry point is wrapped: if anything here fails the app simply opens without the welcome. */
(function (W) {
  'use strict';

  /* ---------- reading what was typed (pure, tested in node) ---------- */
  var AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
  function normNum(s) {
    var o = '', i, c, k;
    s = String(s == null ? '' : s).replace(/(\d)[,٬](?=\d{3}(?!\d))/g, '$1');
    for (i = 0; i < s.length; i++) {
      c = s.charAt(i);
      if ((k = AR.indexOf(c)) >= 0 || (k = FA.indexOf(c)) >= 0) o += k;
      else if (c === '٫' || c === ',') o += '.';
      else if (c === '٬' || c === '،' || c === ' ' || c === ' ' || c === '‏' || c === '‎') continue;
      else o += c;
    }
    return o;
  }
  var MSG = {
    empty: 'الراتب مطلوب بالأرقام، مثل 8000.',
    shape: 'الراتب أرقام بس، مثل 8000 أو 8000.50.',
    zero: 'الراتب لازم يكون أكبر من صفر. وإذا ما تبين تحطينه الحين اضغطي «أضبطها بعدين».',
    big: 'الرقم كبير مرة، تأكدي من الراتب.',
    day: 'يوم الراتب رقم من 1 إلى 31.'
  };
  function parseSalary(raw) {
    var t = normNum(raw), v;
    if (t === '') return { ok: false, err: MSG.empty, field: 's' };
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return { ok: false, err: MSG.shape, field: 's' };
    v = +t;
    if (!(v > 0)) return { ok: false, err: MSG.zero, field: 's' };
    if (v > 10000000) return { ok: false, err: MSG.big, field: 's' };
    return { ok: true, v: Math.round(v * 100) / 100 };
  }
  function parseDay(raw) {
    var t = normNum(raw), v;
    if (!/^\d{1,2}$/.test(t)) return { ok: false, err: MSG.day, field: 'd' };
    v = +t;
    if (v < 1 || v > 31) return { ok: false, err: MSG.day, field: 'd' };
    return { ok: true, v: v };
  }
  /* both fields; the first wrong one is reported */
  function parseForm(rawSalary, rawDay) {
    var s = parseSalary(rawSalary), d;
    if (!s.ok) return s;
    d = parseDay(rawDay);
    if (!d.ok) return d;
    return { ok: true, salary: s.v, day: d.v };
  }

  var api = { normNum: normNum, parseSalary: parseSalary, parseDay: parseDay, parseForm: parseForm, MSG: MSG };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  /* ---------- the screens ---------- */
  var root = null, held = [];

  function db() { try { return typeof D !== 'undefined' && D && typeof D === 'object' ? D : null; } catch (e) { return null; } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function step() {
    var d = db();
    if (!d || d.onb) return 0;
    return d.gen === 'f' || d.gen === 'm' ? 2 : 1;
  }

  var CSS =
    '.onb{position:fixed;inset:0;z-index:290;display:flex;overflow:auto;-webkit-overflow-scrolling:touch;' +
    'padding:max(16px,env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) max(16px,env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px));' +
    'background:var(--latk,none) 0 0/32px 32px,linear-gradient(160deg,#1E1536,#4B2F86)}' +
    '.onbc{margin:auto;width:min(420px,100%);box-sizing:border-box;background:var(--card);color:var(--ink);border-radius:18px;padding:22px 18px 18px;box-shadow:0 18px 50px rgba(0,0,0,.38)}' +
    '.onbc h2{margin:0 0 6px;font-size:21px;line-height:1.5}' +
    '.onbc h2:focus{outline:none}' +
    '.onbc p{margin:0 0 10px;line-height:1.8}' +
    '.onbk{margin:0 0 2px!important;font-size:14px;font-weight:700;color:var(--ac)}' +
    '.onbe{min-height:22px;margin:8px 0 0!important;color:var(--bad);font-size:13px}' +
    '.onbc .idn{margin-top:14px}' +
    '.onbc h3{margin:16px 2px 4px}' +
    '@media (prefers-reduced-motion:no-preference){.onbc{animation:onbin .5s cubic-bezier(.2,.8,.2,1) both}}' +
    '@keyframes onbin{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}';

  var CK = '<span class="ck" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  function opt(v, title, ex) {
    return '<button type="button" data-gnd="' + v + '" aria-pressed="false"><b>' + title + CK + '</b><small data-gen-skip>' + ex + '</small></button>';
  }

  function hold() {
    var i, c, kids = document.body.children;
    held = [];
    for (i = 0; i < kids.length; i++) {
      c = kids[i];
      if (c === root || c.tagName === 'SCRIPT' || c.tagName === 'STYLE' || c.hasAttribute('inert')) continue;
      try { c.inert = true; held.push(c); } catch (e) { }
    }
  }
  function release() {
    var i;
    for (i = 0; i < held.length; i++) { try { held[i].inert = false; } catch (e) { } }
    held = [];
  }
  function drop() {
    release();
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
    try { document.body.classList.remove('onb-on'); } catch (e) { }
  }
  function open(inner, focusId) {
    var st = document.getElementById('onb-css'), el;
    if (!st) { st = document.createElement('style'); st.id = 'onb-css'; st.textContent = CSS; document.head.appendChild(st); }
    release();
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = document.createElement('div');
    root.className = 'onb';
    root.id = 'onb';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'onbt');
    root.innerHTML = '<div class="onbc">' + inner + '</div>';
    document.body.appendChild(root);
    document.body.classList.add('onb-on');
    hold();
    el = document.getElementById(focusId);
    if (el) { try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { } } }
  }

  /* step 1: how the app talks */
  function show1() {
    open(
      '<p class="onbk">فيّاض</p>' +
      '<h2 id="onbt" tabindex="-1">أهلاً فيك</h2>' +
      '<p class="mut">ميزانيتك الشخصية. بياناتك تبقى على جوالك بس، وما تطلع لأحد.</p>' +
      '<h3>طريقة الكلام</h3>' +
      '<p class="mut" style="margin:0">جمل التطبيق تنكتب بالمؤنث أو بالمذكر. الاختيار يتغير بعدين من الإعدادات.</p>' +
      '<div class="idn" id="gnd" role="group" aria-label="طريقة الكلام">' +
      opt('f', 'مؤنث', 'اضغطي، اختاري، تقدرين') + opt('m', 'مذكر', 'اضغط، اختر، تقدر') + '</div>',
      'onbt');
    var box = document.getElementById('gnd');
    box.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-gnd]') : null, all, i;
      if (!b || box.getAttribute('data-done')) return;
      box.setAttribute('data-done', '1');
      all = box.querySelectorAll('button');
      for (i = 0; i < all.length; i++) all[i].setAttribute('aria-pressed', all[i] === b ? 'true' : 'false');
      choose(b.getAttribute('data-gnd'));
    });
  }
  function choose(v) {
    var d = db();
    if (!d) return;
    if (v === 'm' && W.GEN && typeof GEN.set === 'function') { GEN.set('m'); return; }   // the page starts again in the masculine and lands on step 2
    d.gen = v === 'm' ? 'm' : 'f';
    try { save(); } catch (e) { }
    try { NAT.haptic(0); } catch (e) { }
    show2();
  }

  /* step 2: the salary and its day */
  function show2() {
    var d = db(), day = d && d.pay && d.pay !== 26 ? d.pay : 27;
    open(
      '<p class="onbk">فيّاض</p>' +
      '<h2 id="onbt" tabindex="-1">راتبك ويوم نزوله</h2>' +
      '<p class="mut">من هنا يبدأ كل الحساب. وتقدرين تغيّرينهم بعدين.</p>' +
      '<label for="onb-s">راتبك الشهري بالريال</label>' +
      '<input id="onb-s" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" placeholder="مثلاً 8000" aria-describedby="onb-e">' +
      '<label for="onb-d">يوم نزول الراتب من الشهر</label>' +
      '<input id="onb-d" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" maxlength="2" value="' + esc(day) + '" aria-describedby="onb-e">' +
      '<p class="mut" style="margin:6px 0 0">غالباً بين 25 و27.</p>' +
      '<p class="onbe" id="onb-e" role="alert" aria-live="assertive"></p>' +
      '<div class="rw"><button class="bt" id="onb-go" type="button">بدء الاستخدام</button></div>' +
      '<div class="rw"><button class="bt g" id="onb-skip" type="button">أضبطها بعدين</button></div>',
      'onb-s');
    document.getElementById('onb-go').addEventListener('click', function () { finish(false); });
    document.getElementById('onb-skip').addEventListener('click', function () { finish(true); });
    document.getElementById('onb-s').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('onb-d').focus(); } });
    document.getElementById('onb-d').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); finish(false); } });
  }
  function fail(r) {
    var e = document.getElementById('onb-e'), f = document.getElementById(r.field === 'd' ? 'onb-d' : 'onb-s');
    if (e) e.textContent = r.err;
    if (f) { try { f.setAttribute('aria-invalid', 'true'); f.focus(); } catch (x) { } }
  }
  function finish(skip) {
    var d = db(), r, y, cb;
    if (!d) return;
    if (!skip) {
      r = parseForm(document.getElementById('onb-s').value, document.getElementById('onb-d').value);
      if (!r.ok) { fail(r); return; }
      d.pay = r.day;
      y = d.cur;
      d.fxs = [{ f: typeof fxK === 'function' ? fxK(y, 1) : y * 12, a: r.salary }];
      if (d.yrs && d.yrs[y]) d.yrs[y].s = r.salary;
    }
    d.onb = 1;
    try { save(); } catch (e) { }
    try { cb = fxBoot(); M = cb.m; save(); } catch (e) { }
    drop();
    try { go('m', M); } catch (e) { }
    try { NAT.toast(skip ? 'تقدرين تحطين راتبك من صفحة الثوابت.' : 'تم حفظ راتبك.'); } catch (e) { }
  }

  function start() {
    try {
      var s = step();
      if (s === 1) show1(); else if (s === 2) show2(); else drop();
    } catch (e) { try { drop(); } catch (e2) { } }
  }

  W.ONB = { start: start, step: step, parseForm: parseForm };
})(typeof window !== 'undefined' ? window : this);
