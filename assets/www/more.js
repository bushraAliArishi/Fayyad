/* more.js (1.18.0): how the screens are arranged.
   The bottom bar has five places: الشهر، الالتزامات، الخطة، التحليل، الإعدادات.
   - الالتزامات holds two screens (الثوابت, الأقساط والديون) and الخطة holds three (الأهداف, المناسبات, لوحتي: 1.24.0). A switch at the top of the screen
     moves between them. Every screen keeps its own address (#f #p #o #e #l), so the back button, links and saved state work as before.
   - الإعدادات is the settings home: a short list of rows (icon, name, what is set now) that each open a page of their own (#g-look ...),
     the destructive row last. The pages themselves are the sections drawn by sets() in the page.
   Nothing is written here; D is only read for the one-line summaries. Every entry point is wrapped, so a failure falls back to a plain row. */
(function (W) {
  'use strict';

  /* which bar button is lit for each screen */
  var NAVG = { m: 'm', f: 'f', p: 'f', o: 'o', e: 'o', l: 'o', s: 's', y: 's', g: 'g', k: 'g' };
  var PAIR = { f: [['f', 'الثوابت'], ['p', 'الأقساط والديون']], o: [['o', 'الأهداف'], ['e', 'المناسبات'], ['l', 'لوحتي']] };
  PAIR.p = PAIR.f; PAIR.e = PAIR.o; PAIR.l = PAIR.o;
  var PNAME = { f: 'الالتزامات', p: 'الالتزامات', o: 'الخطة', e: 'الخطة', l: 'الخطة' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function icon(n, c) { try { return typeof W.ic === 'function' ? W.ic(n, c) : ''; } catch (e) { return ''; } }

  /* ---- the switch ---- */
  function seg(v) {
    try {
      var p = PAIR[v]; if (!p) return '';
      /* the iPhone edition offers no occasions screen (a reminder cannot fire there): its switch holds the goals and «لوحتي» only */
      if (W.WEB) p = p.filter(function (x) { return x[0] !== 'e'; });
      if (p.length < 2) return '';
      return '<div class="seg" role="tablist" aria-label="' + PNAME[v] + '">' + p.map(function (x) {
        var on = x[0] === v;
        return '<button type="button" role="tab" aria-selected="' + on + '" data-go="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div>';
    } catch (e) { return ''; }
  }

  /* ---- one-line summaries: what is set now ---- */
  function lab(o) { try { return o && o.label ? o.label() : ''; } catch (e) { return ''; } }
  var SUM = {
    pay: function () { return 'راتب ' + fm(msal(M)) + ' · ينزل يوم ' + payD(); },
    look: function () { return [lab(W.SKIN), lab(W.IDN)].filter(Boolean).join(' · '); },
    voice: function () { return D.gen === 'm' ? 'بصيغة المذكر' : 'بصيغة المؤنث'; },
    ev: function () {
      var e = EV(), on = NAT.ok && NAT.notif() === 'granted';
      return 'الساعة ' + evHourTxt(e.hr) + (NAT.ok ? (on ? ' · الإشعارات شغّالة' : ' · الإشعارات مقفلة') : '');
    },
    sms: function () {
      var st = NAT.sms(), s = smsD(), n = s.pend ? s.pend.length : 0;
      if (NAT.ok && st === 'granted') return 'القراءة التلقائية شغّالة' + (n ? ' · ' + n + ' بانتظار المراجعة' : '');
      return 'لصق رسالة البنك يدويًا' + (n ? ' · ' + n + ' بانتظار المراجعة' : '');
    },
    ai: function () { return W.AI && AI.summary ? AI.summary() || '' : ''; },
    mk: function () { return D.mkAuto !== 0 ? 'تحديث السعر عند الفتح شغّال' : 'تحديث السعر عند الفتح مطفي'; },
    games: function () { return W.GAMES && GAMES.summary ? GAMES.summary() : ''; },
    priv: function () { return (D.pin ? 'القفل شغّال' : 'بدون قفل') + (D.hide ? ' · الأرقام مخفية' : ''); },
    data: function () { return 'حفظ نسخة أو استيرادها'; },
    danger: function () { return 'حذف كل البيانات والبدء من جديد'; }
  };

  /* id, group, title, icon, is it offered in this build */
  var SEC = [
    { id: 'pay', g: 'bud', t: 'الراتب والتوفير', i: 'banknote', on: function () { return true; } },
    { id: 'look', g: 'app', t: 'المظهر والحركة', i: 'sparkle', on: function () { return true; } },
    { id: 'voice', g: 'app', t: 'طريقة الكلام', i: 'chat', on: function () { return !!W.GEN; } },
    { id: 'ev', g: 'app', t: 'تنبيهات المناسبات', i: 'bell', on: function () { return typeof evSettingsHtml === 'function' && evSettingsHtml().length > 0; } },   /* without the phone (iPhone edition, plain browser) the page has nothing to set */
    { id: 'sms', g: 'app', t: 'رسائل البنك', i: 'card', on: function () { return typeof smsSettingsHtml === 'function' && smsSettingsHtml().length > 0; } },
    { id: 'ai', g: 'app', t: 'المساعد الذكي', i: 'sparkle', on: function () { return !!(W.AI && AI.summary && AI.summary()); } },
    { id: 'mk', g: 'app', t: 'الذهب والفضة', i: 'gold', on: function () { return !!(W.NAT && NAT.ok && W.mkWireSettings); } },
    { id: 'games', g: 'app', t: 'ألعاب', i: 'game', on: function () { return !!(W.GAMES && GAMES.settingsHtml); } },
    { id: 'priv', g: 'safe', t: 'الخصوصية والقفل', i: 'lock', on: function () { return true; } },
    { id: 'data', g: 'safe', t: 'النسخ الاحتياطي والبيانات', i: 'backup', on: function () { return true; } },
    { id: 'danger', g: 'dz', t: 'مسح البيانات', i: 'warn', on: function () { return true; } }
  ];
  var GROUPS = [['bud', 'الميزانية'], ['app', 'التطبيق'], ['safe', 'الأمان والبيانات']];

  function offered(s) { try { return s.on(); } catch (e) { return false; } }
  function sum(s) { try { return SUM[s.id](); } catch (e) { return ''; } }
  function row(s) {
    var t = sum(s);
    return '<button type="button" class="mr' + (s.g === 'dz' ? ' dz' : '') + '" data-go="g-' + s.id + '"><i class="mi" aria-hidden="true">' + icon(s.i) + '</i>' +
      '<span class="mt"><b>' + esc(s.t) + '</b>' + (t ? '<small>' + esc(t) + '</small>' : '') + '</span><i class="mc" aria-hidden="true"></i></button>';
  }
  function title(id) { for (var i = 0; i < SEC.length; i++) if (SEC[i].id === id) return SEC[i].t; return ''; }
  function valid(id) { for (var i = 0; i < SEC.length; i++) if (SEC[i].id === id) return offered(SEC[i]); return false; }

  /* ---- the home of الإعدادات ---- */
  function hub() {
    try {
      var h = '<div class="mh" id="mh">';
      var first = true;
      GROUPS.forEach(function (g) {
        var rows = SEC.filter(function (s) { return s.g === g[0] && offered(s); });
        if (!rows.length) return;
        /* the first list starts on the lower edge of the header (like the first card of every other screen), so its heading is spoken but not drawn */
        h += '<section class="mg" aria-labelledby="mg-' + g[0] + '"><h2 class="mgh' + (first ? ' sr' : '') + '" id="mg-' + g[0] + '">' + g[1] + '</h2><div class="ml">' + rows.map(row).join('') + '</div></section>';
        first = false;
      });
      h += '<div class="ml dzl">' + SEC.filter(function (s) { return s.g === 'dz'; }).map(row).join('') + '</div>';
      var v = ''; try { v = NAT.version(); } catch (e) { }
      h += '<p class="mut mver">فيّاض' + (v ? ' · الإصدار ' + esc(v) : '') + '</p></div>';
      return h;
    } catch (e) { return '<div class="mh" id="mh"></div>'; }
  }

  /* the bar above a settings page: back to the list */
  function bar() {
    return '<div class="sgb" id="sgb"><button type="button" class="sgbk" data-go="g" aria-label="رجوع إلى الإعدادات"><i aria-hidden="true"></i><span>الإعدادات</span></button></div>';
  }

  /* ---------- Month: the groups fold ----------
     The page keeps its flat markup (the motion pack reads #app's children), so a folded group is its header and closing cap with the rows between them hidden by a class.
     Groups that are paid up start folded the first time a month is shown; one that stops being paid up (a new item, a tick taken off) opens by itself, so nothing hides. */
  var FOLD = { k: '', s: {}, u: {} };   /* k: the month on screen, s: folded groups, u: groups she folded or opened herself */
  function foldHost() { var h = document.querySelector('#app .gh[data-cap]'); return h ? h.parentNode : null; }
  function fold() {
    try {
      var host = foldHost(); if (!host) return;
      var heads = host.querySelectorAll('.gh[data-cap]'), key = D.cur + '|' + M;
      if (FOLD.k !== key) {
        FOLD.k = key; FOLD.s = {}; FOLD.u = {};
        Array.prototype.forEach.call(heads, function (h) { if (h.dataset.done === '1') FOLD.s[h.dataset.cap] = 1; });
      } else {
        Array.prototype.forEach.call(heads, function (h) { var id = h.dataset.cap; if (FOLD.s[id] && !FOLD.u[id] && h.dataset.done !== '1') delete FOLD.s[id]; });
      }
      paint(host);
    } catch (e) { }
  }
  function paint(host) {
    var kids = host.children, cur = null, open = true, n = 0, done = 0, shut = 0, i, el, t;
    for (i = 0; i < kids.length; i++) {
      el = kids[i];
      if (el.classList.contains('gh') && el.dataset.cap) {
        cur = el; open = !FOLD.s[el.dataset.cap]; n++;
        if (el.dataset.done === '1') done++;
        if (!open) shut++;
        el.classList.toggle('fold', !open);
        t = el.querySelector('.gt'); if (t) t.setAttribute('aria-expanded', open ? 'true' : 'false');
        continue;
      }
      if (!cur || el.classList.contains('gtb')) continue;
      if (el.classList.contains('ge')) { el.classList.toggle('fold', !open); cur = null; continue; }
      el.classList.toggle('gfh', !open);
    }
    bar2(host, n, done, shut);
  }
  /* one line above the groups: how many there are, how many are paid up, and one button to fold or open them all */
  function bar2(host, n, done, shut) {
    var old = host.querySelector('.gtb'), first = host.querySelector('.gh[data-cap]');
    if (old) old.parentNode.removeChild(old);
    if (n < 3 || !first) return;
    first.insertAdjacentHTML('beforebegin', '<div class="gtb"><span class="mut">' + n + (n > 10 ? ' مجموعة' : ' مجموعات') + (done ? ' · ' + done + ' مكتملة' : '') + '</span><button type="button" class="gta" data-gta="1">' + (shut ? 'توسيع الكل' : 'طي الكل') + '</button></div>');
  }
  function toggle(id) {
    if (FOLD.s[id]) delete FOLD.s[id]; else FOLD.s[id] = 1;
    FOLD.u[id] = 1;
    var host = foldHost(); if (host) paint(host);
  }
  function toggleAll() {
    var host = foldHost(); if (!host) return;
    var heads = host.querySelectorAll('.gh[data-cap]'), anyShut = false;
    Array.prototype.forEach.call(heads, function (h) { if (FOLD.s[h.dataset.cap]) anyShut = true; });
    Array.prototype.forEach.call(heads, function (h) { var id = h.dataset.cap; if (anyShut) delete FOLD.s[id]; else FOLD.s[id] = 1; FOLD.u[id] = 1; });
    paint(host);
  }
  function leave() { FOLD.k = ''; }

  W.MORE = { NAVG: NAVG, seg: seg, hub: hub, bar: bar, title: title, valid: valid, SEC: SEC, fold: fold, toggle: toggle, toggleAll: toggleAll, leave: leave };
  if (typeof module !== 'undefined' && module.exports) module.exports = W.MORE;
})(typeof window !== 'undefined' ? window : this);
