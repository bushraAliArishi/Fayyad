/* life.js: «لوحتي», the personal dashboard page (1.24.0). It lives in the plan group (الخطة ← لوحتي, #l) next to the goals and the occasions.
   What it shows, top to bottom: the ring of the day (habits done out of habits due) with the level, points and streaks; a week strip (Saturday first) where a
   day is picked to look at or fill in; the habits of that day (a tick, or a counter with a daily target such as water); mood and sleep for the day; the goals of a
   year (a tick or a counter); and the achievements. The rules and the numbers are in life-core.js (LIFEC, no page in it); this file only draws and listens.
   Where the data is kept: D.lf, one block inside the app's own data, so it is saved with everything else and travels in the backup file. D.lf is created by the
   first change she makes and never before (a missing or damaged value counts as empty); nothing else in D is touched. The block is cleaned once per object by
   LIFEC.clean and every change goes through mutate(): work on the cleaned copy, and only a change the rules accept is stored, saved and drawn.
   Plain ES5 (the page's CSP forbids evaluating code from text, and there is no build step). Every typed or stored text goes through esc() before it is joined into HTML.
   Buttons carry data-lf (the action), data-lfi (an id or an index), data-lfd (a date or an offset) and data-lfm (a mood): names no other part of the page uses.
   1.25.0, the dream board: up to ten small pictures with a few words each, a mark when one comes true. The picture is chosen with life-pic.js (the phone's picker, or a file chooser
   in a browser), kept inside D.lf (so the backup and «مسح كل البيانات» treat it like everything else) and checked again by LIFEC.okPic before it is shown. */
(function (W) {
  'use strict';
  var C = W.LIFEC;
  if (!C) return;                       /* without the rules file the page does not exist and the dispatcher falls back to the Month page */
  var LIM = C.LIMITS;
  var ST = { sel: '', gy: 0, stopped: false, t: 0 };   /* the day looked at ('' = today), the year of the goals looked at, the stopped list open, when the page was last drawn */
  var cache = { src: null, LS: null };                 /* the cleaned copy of D.lf and the object it came from */
  var wired = false;

  /* ---------- small helpers ---------- */
  function E(s) { return esc(s); }
  function icon(n, c) { try { return ic(n, c); } catch (e) { return ''; } }
  function nf(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function ptsWord(n) { return n >= 3 && n <= 10 ? 'نقاط' : 'نقطة'; }
  function daysText(n) { return n === 1 ? 'يوم' : n === 2 ? 'يومان' : n >= 3 && n <= 10 ? n + ' أيام' : n + ' يومًا'; }
  /* typed digits: Arabic-Indic and Persian digits become plain ones; commas and spaces go; only whole numbers between lo and hi pass */
  function parseNum(raw, lo, hi) {
    var s = String(raw).replace(/[\u0660-\u0669]/g, function (c) { return c.charCodeAt(0) - 1632; }).replace(/[\u06f0-\u06f9]/g, function (c) { return c.charCodeAt(0) - 1776; }).replace(/[\s,\u066c]/g, '');
    if (!/^\d{1,6}$/.test(s)) return null;
    s = +s;
    return s < lo || s > hi ? null : s;
  }
  /* 12 يناير (the year too when it is not the year of ref) */
  function short(s, ref) {
    var y, m, d;
    if (!C.valid(s)) return '';
    y = +s.slice(0, 4); m = +s.slice(5, 7); d = +s.slice(8, 10);
    return d + ' ' + C.MONTHS[m - 1] + (ref && C.year(ref) !== y ? ' ' + y : '');
  }
  function tell(msg, ic2) { try { fxToast(msg, ic2 || 'warn'); } catch (e) { } }
  function fail() { tell('تعذّر تنفيذ الطلب. بياناتك كما هي.'); }

  /* ---------- the stored block ---------- */
  var PIC = W.LIFEPIC || null;                          /* the picture chooser (life-pic.js); without it the board shows its pictures but cannot add one */
  function today0() { return isoToday(); }
  function selDate(today) {
    if (ST.sel && C.valid(ST.sel) && ST.sel < today) return ST.sel;
    ST.sel = '';
    return today;
  }
  function read(today) {
    var raw = (typeof D === 'object' && D) ? D.lf : null;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return C.empty();
    if (cache.src === raw && cache.LS) return cache.LS;
    cache.LS = C.clean(raw, today); cache.src = raw;
    return cache.LS;
  }
  /* one change: fn(copy, today) returns what it made, or false when the rules refuse (nothing is stored then) */
  function mutate(fn, quiet) {
    var today = today0(), LS = read(today), res, fresh;
    try { res = fn(LS, today); } catch (e) { cache.src = null; fail(); return false; }
    if (!res) return res;
    try { fresh = C.sync(LS, today); } catch (e2) { fresh = []; }
    D.lf = LS; cache.src = LS; cache.LS = LS;
    save();
    tellNew(fresh);
    if (!quiet) refresh();
    return res;
  }
  function sig(el) {
    var s = '', a = ['lf', 'lfi', 'lfd', 'lfm'], i, v;
    if (!el || !el.getAttribute || (!el.getAttribute('data-lf') && el.id !== 'lfn')) return '';
    if (el.id === 'lfn') return '#lfn';
    for (i = 0; i < a.length; i++) { v = el.getAttribute('data-' + a[i]); if (v !== null) s += '[data-' + a[i] + '="' + String(v).replace(/"/g, '') + '"]'; }
    return s;
  }
  /* draw again, and give the focus back to the same control (a keyboard user stays where she was) */
  function refresh() {
    var app = $('app'), ae = document.activeElement, fk = ae && app && app.contains(ae) ? sig(ae) : '', el;
    render();
    if (fk) {
      el = document.querySelector('#app ' + fk);
      if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
    }
  }
  function tellNew(ids) {
    var i, a;
    for (i = 0; i < ids.length; i++) {
      a = C.achById(ids[i]);
      if (a) tell('إنجاز جديد: ' + a.n + ' (' + a.p + ' ' + ptsWord(a.p) + ')', 'sparkle');
    }
    if (ids.length) { try { burst(innerWidth / 2, innerHeight / 3, 30); } catch (e) { } }
  }
  function celebrate() {
    var r = document.querySelector('#app .lf-ring'), b;
    if (!r) return;
    try { b = r.getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height / 2, 26); } catch (e) { }
    tell('اكتملت عادات هذا اليوم', 'check');
  }

  /* ---------- small drawings (ours: a 24 grid, the stroke is set in life.css) ---------- */
  var SV = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"';
  var G = {
    check: SV + ' class="lf-tk"><path d="M5.5 12.8l4.4 4.4 8.6-9.4"/></svg>',
    plus: SV + ' class="lf-gl"><path d="M12 5.5v13M5.5 12h13"/></svg>',
    minus: SV + ' class="lf-gl"><path d="M5.5 12h13"/></svg>',
    prev: SV + ' class="lf-gl"><path d="M9 6l6 6-6 6"/></svg>',
    next: SV + ' class="lf-gl"><path d="M15 6l-6 6 6 6"/></svg>',
    flame: SV + ' class="lf-fi"><path d="M12 2.8c.9 3.3 5.2 5.6 5.2 10.3a5.2 5.2 0 0 1-10.4 0c0-2.1 1-3.7 2.3-4.9.2 1.6.9 2.5 1.9 2.9C10.5 8.2 11 5.4 12 2.8z"/></svg>',
    star: SV + ' class="lf-si"><path d="M12 2l2.93 2.93h4.14v4.14L22 12l-2.93 2.93v4.14h-4.14L12 22l-2.93-2.93H4.93v-4.14L2 12l2.93-2.93V4.93h4.14z"/></svg>',
    lock: SV + ' class="lf-si"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>'
  };
  /* the six faces of the mood row (32 grid): the shape of the mouth and the brows tells them apart, not the colour */
  var FACES = {
    1: '<path d="M9.4 13.6q2.1-3.3 4.2 0M18.4 13.6q2.1-3.3 4.2 0"/><path d="M9.8 18.4q6.2 7 12.4 0"/>',
    2: '<circle class="lf-dot" cx="11.8" cy="14" r="1.5"/><circle class="lf-dot" cx="20.2" cy="14" r="1.5"/><path d="M11 19q5 4.4 10 0"/>',
    3: '<path d="M9.6 14.4q2 2 4 0M18.4 14.4q2 2 4 0"/><path d="M13 20.4q3 1.4 6 0"/>',
    4: '<path d="M9.6 14.6h4.2M18.2 14.6h4.2"/><path d="M10.4 17.6q1.6 1.2 3.2 0M18.4 17.6q1.6 1.2 3.2 0"/><path d="M12.4 22h7.2"/>',
    5: '<path d="M8.8 10.6l5.2 2.2M23.2 10.6L18 12.8"/><circle class="lf-dot" cx="11.8" cy="15.2" r="1.4"/><circle class="lf-dot" cx="20.2" cy="15.2" r="1.4"/><path d="M11 22l2.2-2.4 2.2 2.4 2.2-2.4 2.2 2.4"/>',
    6: '<path d="M9 12.2l4.6-1.8M23 12.2l-4.6-1.8"/><circle class="lf-dot" cx="11.8" cy="15.4" r="1.4"/><circle class="lf-dot" cx="20.2" cy="15.4" r="1.4"/><path d="M11.4 22.4q4.6-4.8 9.2 0"/><path class="lf-tr" d="M23.6 17.6q1.4 2.1 0 3.4q-1.4-1.3 0-3.4z"/>'
  };
  function faceSvg(id) {
    return '<svg class="lf-fs" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><circle class="lf-fc" cx="16" cy="16" r="13.6"/>' + (FACES[id] || '') + '</svg>';
  }
  function bar(pct, cls) {
    pct = Math.max(0, Math.min(100, pct | 0));
    return '<div class="lf-bar' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><i style="width:' + pct + '%"></i></div>';
  }
  /* the ring of the day: a track, and the part that is done (drawn from the top) */
  function ring(pct) {
    var c = Math.round(2 * Math.PI * 34 * 100) / 100, off = Math.round(c * (100 - Math.max(0, Math.min(100, pct))) ) / 100;
    return '<svg class="lf-rsvg" viewBox="0 0 80 80" aria-hidden="true" focusable="false"><circle class="lf-rt" cx="40" cy="40" r="34"/>' +
      (pct > 0 ? '<circle class="lf-rp" cx="40" cy="40" r="34" style="stroke-dasharray:' + c + ' ' + c + ';stroke-dashoffset:' + off + '"/>' : '') + '</svg>';
  }
  function pressed(on) { return on ? 'true' : 'false'; }

  /* ---------- the top: the ring of the day, the level, the points and the streaks ---------- */
  function heroHtml(LS, today, sel) {
    var sum = C.summary(LS, today), st = C.dayStats(LS, sel), lv = sum.level, p = sum.points.total, left = lv.next > lv.at ? lv.next - p : 0,
      who = sel === today ? 'اليوم' : C.label(sel, today);
    return '<div class="card lf-hero"><div class="lf-top">' +
      '<div class="lf-ring" role="img" aria-label="' + E('عادات ' + who + ': ' + (st.n ? st.done + ' من ' + st.n : 'لا عادات')) + '">' + ring(st.pct) +
      '<div class="lf-rc">' + (st.n ? '<b>' + st.done + '</b><small>من ' + st.n + '</small>' : '<b>—</b><small>لا عادات</small>') + '</div></div>' +
      '<div class="lf-sum"><div class="lf-k">عادات ' + E(who) + '</div><div class="lf-lv">المستوى <b>' + lv.n + '</b></div>' + bar(lv.pct) +
      '<div class="mut">' + (left > 0 ? nf(left) + ' ' + ptsWord(left) + ' للمستوى ' + (lv.n + 1) : 'أعلى مستوى') + '</div></div></div>' +
      '<div class="lf-stats"><div><b>' + nf(p) + '</b><span>النقاط</span></div><div><b>' + sum.streak + '</b><span>سلسلة الأيام</span></div>' +
      '<div><b>' + sum.best + '</b><span>أفضل سلسلة</span></div></div></div>';
  }

  /* ---------- the week strip ---------- */
  function weekTitle(wk) {
    var a = wk[0], b = wk[6], ya = +a.slice(0, 4), yb = +b.slice(0, 4), ma = +a.slice(5, 7), mb = +b.slice(5, 7), M = C.MONTHS;
    if (ma === mb) return M[ma - 1] + ' ' + ya;
    if (ya === yb) return M[ma - 1] + ' – ' + M[mb - 1] + ' ' + ya;
    return M[ma - 1] + ' ' + ya + ' – ' + M[mb - 1] + ' ' + yb;
  }
  function weekHtml(LS, today, sel) {
    var wk = C.week(sel), i, d, st, on, h = '', first = wk[0], canPrev = C.valid(C.add(first, -1)), canNext = C.add(first, 7) <= today, dn;
    for (i = 0; i < 7; i++) {
      d = wk[i]; st = C.dayStats(LS, d); on = d === sel; dn = +d.slice(8, 10);
      h += '<button type="button" class="lf-day' + (on ? ' on' : '') + (d === today ? ' today' : '') + (st.full ? ' full' : '') + '" data-lf="day" data-lfd="' + d + '" aria-pressed="' + pressed(on) + '"' +
        (d === today ? ' aria-current="date"' : '') + (d > today ? ' disabled' : '') + ' aria-label="' + E(C.label(d, today) + (st.n ? '، ' + st.done + ' من ' + st.n : '')) + '">' +
        '<span class="lf-dn" aria-hidden="true">' + C.DAYS1[C.dow(d)] + '</span><b class="lf-dd" aria-hidden="true">' + dn + '</b><span class="lf-dp" aria-hidden="true"><i style="width:' + st.pct + '%"></i></span></button>';
    }
    return '<div class="card lf-week"><div class="lf-wh"><button type="button" class="lf-nav" data-lf="wk" data-lfd="-7" aria-label="الأسبوع السابق"' + (canPrev ? '' : ' disabled') + '>' + G.prev + '</button>' +
      '<b>' + E(weekTitle(wk)) + '</b><button type="button" class="lf-nav" data-lf="wk" data-lfd="7" aria-label="الأسبوع التالي"' + (canNext ? '' : ' disabled') + '>' + G.next + '</button></div>' +
      '<div class="lf-days" role="group" aria-label="أيام الأسبوع">' + h + '</div>' +
      '<div class="lf-dl"><b>' + E(C.label(sel, today)) + '</b>' + (sel === today ? '<span class="tag lf-tg">اليوم</span>' : '<button type="button" class="lf-back" data-lf="today">العودة إلى اليوم</button>') + '</div></div>';
  }

  /* ---------- the habits ---------- */
  /* the rows carry data-gen-skip: what she typed (a name, a unit) is shown as she typed it, whatever the voice setting does to the app's own sentences */
  function ckBtn(name, id, on, label) {
    return '<button type="button" class="lf-ck" data-lf="' + name + '" data-lfi="' + E(id) + '" aria-pressed="' + pressed(on) + '" aria-label="' + E(label) + '"><span class="lf-cb">' + (on ? G.check : '') + '</span></button>';
  }
  function stepper(decAct, incAct, id, pct, nm, v) {
    return '<div class="lf-stp"><button type="button" class="lf-sb" data-lf="' + decAct + '" data-lfi="' + E(id) + '" aria-label="إنقاص ' + E(nm) + '"' + (v <= 0 ? ' aria-disabled="true"' : '') + '>' + G.minus + '</button>' + bar(pct) +
      '<button type="button" class="lf-sb" data-lf="' + incAct + '" data-lfi="' + E(id) + '" aria-label="زيادة ' + E(nm) + '"' + (v >= LIM.value ? ' aria-disabled="true"' : '') + '>' + G.plus + '</button></div>';
  }
  function countText(v, t, u) { return nf(v) + ' من ' + nf(t) + (u ? ' ' + u : ''); }
  function habitRow(LS, h, sel, today) {
    var v = C.val(LS, sel, h.id), done = C.isDone(h, v), cnt = h.k === 'c', sk = C.habitStreak(LS, h.id, today), sub = '', nm;
    if (h.d) sub = 'أيام محددة';
    if (sk >= 2) sub += (sub ? ' ' : '') + '<span class="lf-sk" aria-hidden="true">' + G.flame + '<b>' + sk + '</b></span>';
    nm = '<button type="button" class="lf-nm" data-lf="hedit" data-lfi="' + E(h.id) + '" aria-label="' + E('تعديل ' + h.n + (sk >= 2 ? '، سلسلة ' + daysText(sk) : '')) + '"><b>' + E(h.n) + '</b>' +
      (sub ? '<span class="lf-sub">' + sub + '</span>' : '') + '</button>';
    if (!cnt) return '<div data-gen-skip class="lf-row' + (done ? ' done' : '') + '">' + ckBtn('tick', h.id, done, 'إنجاز ' + h.n) + nm + '</div>';
    return '<div data-gen-skip class="lf-row lf-cn' + (done ? ' done' : '') + '">' + ckBtn('done', h.id, done, 'إنجاز ' + h.n) + nm +
      '<button type="button" class="lf-vl" data-lf="val" data-lfi="' + E(h.id) + '" aria-label="' + E('تعديل عدد ' + h.n + '، الحالي ' + nf(v)) + '">' + E(countText(v, h.t, h.u)) + '</button>' +
      stepper('dec', 'inc', h.id, Math.floor(v * 100 / h.t), h.n, v) + '</div>';
  }
  function daysList(h) { var o = [], i; for (i = 0; i < h.d.length; i++) o.push(C.DAYS[h.d[i]]); return o.join('، '); }
  function habitsHtml(LS, today, sel) {
    var due = C.due(LS, sel), other = [], stopped = [], i, h, rows = '', html, oth = '', stp = '';
    for (i = 0; i < LS.h.length; i++) {
      h = LS.h[i];
      if (h.x) stopped.push(h);
      else if (!C.applies(h, sel) && h.a <= sel) other.push(h);
    }
    for (i = 0; i < due.length; i++) rows += habitRow(LS, due[i], sel, today);
    if (!LS.h.length) {
      rows = '<div class="lf-empty"><p class="mut">ابدئي بعادة واحدة، أو اختاري من هذي الاقتراحات.</p><div class="lf-chips">';
      for (i = 0; i < C.PRESETS.length; i++) rows += '<button type="button" class="lf-chip" data-lf="preset" data-lfi="' + i + '">' + G.plus + E(C.PRESETS[i].n) + '</button>';
      rows += '</div></div>';
    } else if (!due.length) rows = '<p class="mut lf-none">ما فيه عادات في هذا اليوم.</p>';
    if (other.length) {
      oth = '<div class="lf-subh">ليست في هذا اليوم</div><div class="lf-oth">';
      for (i = 0; i < other.length; i++) oth += '<button type="button" data-gen-skip class="lf-ob" data-lf="hedit" data-lfi="' + E(other[i].id) + '"><b>' + E(other[i].n) + '</b><span class="mut">' + E(other[i].d ? daysList(other[i]) : '') + '</span></button>';
      oth += '</div>';
    }
    if (stopped.length) {
      stp = '<button type="button" class="lf-tgl" data-lf="stopped" aria-expanded="' + pressed(ST.stopped) + '">العادات الموقوفة (' + stopped.length + ')</button>';
      if (ST.stopped) {
        stp += '<div class="lf-stl">';
        for (i = 0; i < stopped.length; i++) {
          stp += '<div data-gen-skip class="lf-row lf-st"><button type="button" class="lf-nm" data-lf="hedit" data-lfi="' + E(stopped[i].id) + '" aria-label="' + E('عادة موقوفة: ' + stopped[i].n) + '"><b>' + E(stopped[i].n) + '</b><span class="lf-sub">موقوفة منذ ' + E(short(stopped[i].xd, today)) + '</span></button>' +
            '<button type="button" class="lf-rs" data-lf="hres" data-lfi="' + E(stopped[i].id) + '" aria-label="' + E('إعادة ' + stopped[i].n) + '">إعادة</button></div>';
        }
        stp += '</div>';
      }
    }
    html = '<div class="card lf-habs"><div class="lf-ch"><h2 class="lf-h">عاداتي</h2></div>' + rows + oth + stp +
      '<button type="button" class="bt g lf-addb" data-lf="hadd">' + G.plus + 'إضافة عادة</button></div>';
    return html;
  }

  /* ---------- mood and sleep ---------- */
  function moodHtml(LS, today, sel) {
    var st = C.dayStats(LS, sel), i, m, faces = '', sl = st.sleep, slv;
    for (i = 0; i < C.MOODS.length; i++) {
      m = C.MOODS[i];
      faces += '<button type="button" class="lf-face' + (st.mood === m.id ? ' on' : '') + '" data-lf="mood" data-lfm="' + m.id + '" aria-pressed="' + pressed(st.mood === m.id) + '">' + faceSvg(m.id) + '<span>' + m.n + '</span></button>';
    }
    slv = sl ? '<b class="lf-sv">' + sl + ' ساعة</b>' : '<b class="lf-sv mut">—</b>';
    return '<div class="card lf-mood"><div class="lf-ch"><h2 class="lf-h">المزاج والنوم</h2></div>' +
      '<div class="mut lf-q">' + (sel === today ? 'كيف مزاجك اليوم؟' : 'مزاجك يوم ' + E(C.label(sel, today))) + '</div><div class="lf-faces" role="group" aria-label="المزاج">' + faces + '</div>' +
      (st.mood ? '<input id="lfn" class="lf-note" maxlength="' + LIM.note + '" autocomplete="off" data-lfd="' + sel + '" placeholder="السبب (اختياري)" aria-label="سبب المزاج" value="' + E(st.note) + '">' : '') +
      '<div class="lf-sl"><b class="lf-slh">ساعات النوم</b><div class="lf-sst"><button type="button" class="lf-sb" data-lf="sdec" aria-label="إنقاص ساعات النوم">' + G.minus + '</button>' + slv +
      '<button type="button" class="lf-sb" data-lf="sinc" aria-label="زيادة ساعات النوم"' + (sl >= LIM.sleep ? ' aria-disabled="true"' : '') + '>' + G.plus + '</button>' +
      (sl ? '<button type="button" class="lf-clr" data-lf="sclr">مسح</button>' : '') + '</div></div></div>';
  }

  /* ---------- the goals of a year ---------- */
  function goalRow(g, today) {
    var done = C.goalDone(g), cnt = g.k === 'c', sub = done && g.d ? '<span class="lf-sub">اكتمل في ' + E(short(g.d, today)) + '</span>' : '';
    if (!cnt) {
      return '<div data-gen-skip class="lf-row lf-g' + (done ? ' done' : '') + '">' + ckBtn('gtick', g.id, done, 'إنجاز ' + g.n) +
        '<button type="button" class="lf-nm" data-lf="gedit" data-lfi="' + E(g.id) + '" aria-label="' + E('تعديل ' + g.n) + '"><b>' + E(g.n) + '</b>' + sub + '</button></div>';
    }
    return '<div data-gen-skip class="lf-row lf-g lf-cn' + (done ? ' done' : '') + '"><span class="lf-ck lf-dec" aria-hidden="true"><span class="lf-cb">' + (done ? G.check : '') + '</span></span>' +
      '<button type="button" class="lf-nm" data-lf="gedit" data-lfi="' + E(g.id) + '" aria-label="' + E('تعديل ' + g.n) + '"><b>' + E(g.n) + '</b>' + sub + '</button>' +
      '<button type="button" class="lf-vl" data-lf="gval" data-lfi="' + E(g.id) + '" aria-label="' + E('تعديل تقدّم ' + g.n + '، الحالي ' + nf(g.c)) + '">' + E(countText(g.c, g.t, g.u)) + '</button>' +
      stepper('gdec', 'ginc', g.id, C.goalPct(g), g.n, g.c) + '</div>';
  }
  function goalsHtml(LS, today) {
    var year = ST.gy || C.year(today), list = C.goalsOf(LS, year), i, done = 0, rows = '';
    for (i = 0; i < list.length; i++) { if (C.goalDone(list[i])) done++; rows += goalRow(list[i], today); }
    if (!list.length) rows = '<div class="lf-empty"><p class="mut">ما فيه أهداف لسنة ' + year + ' بعد.</p></div>';
    return '<div class="card lf-goals"><div class="lf-wh lf-gh"><button type="button" class="lf-nav" data-lf="gy" data-lfd="-1" aria-label="السنة السابقة"' + (year <= 2000 ? ' disabled' : '') + '>' + G.prev + '</button>' +
      '<h2 class="lf-h">أهداف ' + year + '</h2><button type="button" class="lf-nav" data-lf="gy" data-lfd="1" aria-label="السنة التالية"' + (year >= 2099 ? ' disabled' : '') + '>' + G.next + '</button></div>' +
      (list.length ? '<div class="mut lf-gs">' + done + ' من ' + list.length + ' مكتملة</div>' : '') + rows +
      '<button type="button" class="bt g lf-addb" data-lf="gadd">' + G.plus + 'إضافة هدف</button></div>';
  }

  /* ---------- the dream board (1.25.0) ---------- */
  /* The page is drawn again after every tap, so the picture elements already made are kept by dream id and put back: the same loaded element, no blink and no decoding again. */
  var IMGS = {};
  function imgFor(d) {
    var c = IMGS[d.id], el;
    if (!c || c.src !== d.img) {
      el = new Image();
      el.className = 'lf-im';
      el.alt = '';
      el.draggable = false;
      el.src = d.img;
      c = IMGS[d.id] = { src: d.img, el: el };
    }
    return c.el;
  }
  /* the pictures are put in after the page is drawn (set as a property, never joined into the HTML text) */
  function fillPics(LS) {
    var ph = document.querySelectorAll('#app [data-lfimg]'), i, d, keep = {}, k;
    for (i = 0; i < ph.length; i++) {
      d = C.dream(LS, ph[i].getAttribute('data-lfimg'));
      if (d && ph[i].parentNode) { ph[i].parentNode.replaceChild(imgFor(d), ph[i]); keep[d.id] = 1; }
    }
    for (k in IMGS) { if (has(IMGS, k) && !keep[k]) delete IMGS[k]; }
  }
  function dreamTile(d) {
    var done = C.dreamDone(d), cap = d.n;
    return '<button type="button" data-gen-skip class="lf-dt' + (done ? ' done' : '') + '" data-lf="dview" data-lfi="' + E(d.id) + '" aria-label="' + E('حلم' + (cap ? ': ' + cap : ' بدون وصف') + (done ? '، تحقق' : '')) + '">' +
      '<span class="lf-dimg"><span data-lfimg="' + E(d.id) + '"></span></span><span class="lf-dcap' + (cap ? '' : ' mut') + '">' + E(cap || 'بدون وصف') + '</span>' +
      (done ? '<span class="lf-dok">' + G.check + 'تحقق</span>' : '') + '</button>';
  }
  function dreamsHtml(LS) {
    var i, tiles = '', n = LS.dr.length, done = C.dreamsDone(LS), full = n >= LIM.dreams;
    for (i = 0; i < n; i++) tiles += dreamTile(LS.dr[i]);
    if (PIC && !full) tiles += '<button type="button" class="lf-dnew" data-lf="dadd">' + G.plus + 'إضافة حلم</button>';
    return '<div class="card lf-dr"><div class="lf-ch"><h2 class="lf-h">لوحة الأحلام</h2>' + (n ? '<span class="mut">' + done + ' من ' + n + ' محققة</span>' : '') + '</div>' +
      (n ? '' : '<p class="mut lf-dm">صورة لكل حلم، وعلامة عند تحقيقه.</p>') +
      '<div class="lf-drg' + (n ? '' : ' empty') + '" role="group" aria-label="لوحة الأحلام">' + tiles + '</div>' +
      (full ? '<p class="mut lf-dmax">وصلت إلى الحد الأقصى: ' + LIM.dreams + ' أحلام</p>' : '') + '</div>';
  }
  /* the saved data may not pass LIM.room characters once a picture is added: the phone refuses to keep a bigger value, and then nothing she does would be saved */
  function roomFor(len) {
    var n;
    try { n = JSON.stringify(D).length; } catch (e) { return false; }
    return n + len + 300 <= LIM.room;
  }
  var NOROOM = 'ما فيه مساحة كافية لصورة جديدة. حذف حلم يوفر مساحة.';

  /* ---------- the achievements ---------- */
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function achHtml(LS, today) {
    var i, a, got = 0, items = '', on, P = C.P;
    for (i = 0; i < C.ACH.length; i++) {
      a = C.ACH[i]; on = has(LS.a, a.id); if (on) got++;
      items += '<li class="lf-ach' + (on ? ' on' : '') + '"><span class="lf-ai">' + (on ? G.star : G.lock) + '</span><div><b>' + E(a.n) + '</b><span class="mut">' + E(a.d) + '</span>' +
        (on ? '<span class="lf-ad">تحقّق في ' + E(short(LS.a[a.id], today)) + ' • ' + a.p + ' ' + ptsWord(a.p) + '</span>' : '<span class="lf-ad">' + a.p + ' ' + ptsWord(a.p) + '</span>') +
        '<span class="lf-vh">' + (on ? 'محقّق' : 'لم يتحقّق بعد') + '</span></div></li>';
    }
    return '<div class="card lf-achs"><div class="lf-ch"><h2 class="lf-h">الإنجازات</h2><span class="mut">' + got + ' من ' + C.ACH.length + '</span></div><ul class="lf-al">' + items + '</ul>' +
      '<p class="mut lf-how">النقاط تُحسب تلقائيًا: ' + P.habit + ' لكل عادة منجزة، و' + P.full + ' لليوم الكامل، و' + P.mood + ' لتسجيل المزاج و' + P.sleep + ' للنوم، و' + P.goal + ' لكل هدف مكتمل، ولكل إنجاز نقاطه.</p></div>';
  }

  /* ---------- the page ---------- */
  function lfPage() {
    var today, LS, sel, h, now = Date.now();
    wire();                                         /* the listeners go on the page the first time the screen is drawn (once; see wire) */
    try {
      today = today0();
      if (now - ST.t > 300000) ST.sel = '';          /* back after a while: today, not the day she was looking at */
      ST.t = now;
      LS = read(today); sel = selDate(today);
      h = '<div class="lf">' + heroHtml(LS, today, sel) + weekHtml(LS, today, sel) + habitsHtml(LS, today, sel) + moodHtml(LS, today, sel) + goalsHtml(LS, today) + dreamsHtml(LS) + achHtml(LS, today) + '</div>';
    } catch (e) {
      h = '<div class="card empty"><i class="eic">' + icon('warn') + '</i><b>تعذّر عرض لوحتي</b><p class="mut">بياناتك محفوظة كما هي.</p><button type="button" class="bt" data-lf="retry">إعادة المحاولة</button></div>';
    }
    $('app').innerHTML = h;
    if (LS) { try { fillPics(LS); } catch (e2) { } }
  }

  /* ---------- sheets ---------- */
  function chipBtn(attr, val, label, on, radio) {
    return '<button type="button" class="lf-chip' + (on ? ' on' : '') + '" ' + attr + '="' + val + '" ' + (radio ? 'role="radio" aria-checked="' : 'aria-pressed="') + pressed(on) + '">' + E(label) + '</button>';
  }
  function bindEnter(id, btn) {
    var el = $(id);
    if (el) el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $(btn).click(); } });
  }
  var WEEK = [6, 0, 1, 2, 3, 4, 5];                 /* Saturday first, like the strip */
  function msg(t) { var m = $('lfm'); if (m) m.textContent = t || ''; }

  function habitSheet(id) {
    var today = today0(), LS = read(today), h = id ? C.habit(LS, id) : null, st, i, w = '', chips, ks;
    if (id && !h) return;
    if (!h && LS.h.length >= LIM.habits) { tell('وصلت إلى الحد الأقصى: ' + LIM.habits + ' عادة'); return; }
    st = { k: h ? h.k : 'k', d: h && h.d ? h.d.slice() : [] };
    for (i = 0; i < WEEK.length; i++) w += chipBtn('data-w', WEEK[i], C.DAYS[WEEK[i]], st.d.indexOf(WEEK[i]) >= 0, false);
    chips = chipBtn('data-k', 'k', 'علامة', st.k === 'k', true) + chipBtn('data-k', 'c', 'عدّاد', st.k === 'c', true);
    $('shb').innerHTML = '<h3>' + (h ? (h.x ? 'عادة موقوفة' : 'تعديل العادة') : 'عادة جديدة') + '</h3>' +
      '<label for="f1">الاسم</label><input id="f1" maxlength="' + LIM.name + '" autocomplete="off" value="' + E(h ? h.n : '') + '">' +
      '<label id="lfkl">النوع</label><div class="lf-chips" role="radiogroup" aria-labelledby="lfkl">' + chips + '</div><div class="mut" id="lfkh"></div>' +
      '<div id="lfcb"' + (st.k === 'c' ? '' : ' hidden') + '><label for="lft">الهدف اليومي</label><input id="lft" inputmode="numeric" autocomplete="off" value="' + (h && h.k === 'c' ? h.t : 8) + '">' +
      '<label for="lfu">الوحدة (اختياري)</label><input id="lfu" maxlength="' + LIM.unit + '" autocomplete="off" placeholder="كوب، صفحة، خطوة" value="' + E(h && h.u ? h.u : '') + '"></div>' +
      '<label id="lfwl">الأيام</label><div class="lf-chips" role="group" aria-labelledby="lfwl">' + w + '</div><div class="mut">بدون اختيار تُحسب كل الأيام.</div>' +
      '<div class="rw"><button type="button" class="bt" id="lfs">حفظ</button><button type="button" class="bt g" id="lfc">إلغاء</button></div>' +
      (h ? '<div class="rw">' + (h.x ? '<button type="button" class="bt g" id="lfr">إعادة</button>' : '<button type="button" class="bt g" id="lfx">إيقاف</button>') + '<button type="button" class="bt d" id="lfd">حذف</button></div>' +
        '<div class="mut lf-hint">' + (h.x ? 'الحذف يمسح سجل العادة وتُخصم نقاطها.' : 'الإيقاف يُبعد العادة عن الأيام القادمة ويحتفظ بسجلها ونقاطها. الحذف يمسح سجلها وتُخصم نقاطها.') + (h.x ? '' : ' تغيير الهدف أو النوع يؤثر على الأيام السابقة.') + '</div>' : '') +
      '<div class="mut" id="lfm" aria-live="polite"></div>';
    openSh();
    function hint() { var el = $('lfkh'); if (el) el.textContent = st.k === 'c' ? 'تُنجز عند بلوغ العدّاد هدفه اليومي.' : 'تُنجز بعلامة واحدة في اليوم.'; }
    hint();
    ks = document.querySelectorAll('#shb [data-k]');
    Array.prototype.forEach.call(ks, function (b) {
      b.onclick = function () {
        st.k = b.getAttribute('data-k');
        Array.prototype.forEach.call(ks, function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', pressed(on)); });
        $('lfcb').hidden = st.k !== 'c'; hint();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('#shb [data-w]'), function (b) {
      b.onclick = function () {
        var n = +b.getAttribute('data-w'), at = st.d.indexOf(n);
        if (at >= 0) st.d.splice(at, 1); else st.d.push(n);
        st.d.sort(function (p, q) { return p - q; });
        b.classList.toggle('on', at < 0); b.setAttribute('aria-pressed', pressed(at < 0));
      };
    });
    $('lfc').onclick = closeSh;
    $('lfs').onclick = function () {
      var name = $('f1').value.trim(), t = 1, spec, res;
      if (!name) { msg('الاسم مطلوب'); return; }
      if (st.k === 'c') { t = parseNum($('lft').value, 1, LIM.value); if (t === null) { msg('الهدف اليومي من 1 إلى ' + nf(LIM.value)); return; } }
      spec = { n: name, k: st.k, t: t, u: st.k === 'c' ? $('lfu').value : '', d: st.d };
      res = h ? mutate(function (LS2) { return C.editHabit(LS2, id, spec); }) : mutate(function (LS2, td) { return C.addHabit(LS2, spec, td); });
      if (res) closeSh(); else msg('تعذّر الحفظ');
    };
    bindEnter('f1', 'lfs');
    if (h) {
      if ($('lfx')) $('lfx').onclick = function () { if (mutate(function (LS2, td) { return C.stopHabit(LS2, id, td); })) closeSh(); };
      if ($('lfr')) $('lfr').onclick = function () { if (restart(id)) closeSh(); };
      $('lfd').onclick = function () {
        if (!this.dataset.s) { this.dataset.s = 1; this.textContent = 'تأكيد الحذف'; msg('يُمسح سجل العادة كله ولا يمكن الرجوع عنه.'); return; }
        if (mutate(function (LS2) { return C.removeHabit(LS2, id); })) closeSh();
      };
    }
  }
  /* a stopped habit comes back as a new habit from today (its old days stay with the old one) */
  function restart(id) {
    var LS = read(today0()), h = C.habit(LS, id), spec;
    if (!h) return false;
    if (LS.h.length >= LIM.habits) { tell('وصلت إلى الحد الأقصى: ' + LIM.habits + ' عادة'); return false; }
    spec = { n: h.n, k: h.k, t: h.t, u: h.u, d: h.d };
    return mutate(function (LS2, td) { return C.addHabit(LS2, spec, td); });
  }

  function goalSheet(id) {
    var today = today0(), LS = read(today), g = id ? C.goal(LS, id) : null, st, chips, year = g ? g.y : (ST.gy || C.year(today));
    if (id && !g) return;
    if (!g && LS.g.length >= LIM.goals) { tell('وصلت إلى الحد الأقصى: ' + LIM.goals + ' هدفًا'); return; }
    st = { k: g ? g.k : 'k' };
    chips = chipBtn('data-k', 'k', 'علامة', st.k === 'k', true) + chipBtn('data-k', 'c', 'عدّاد', st.k === 'c', true);
    $('shb').innerHTML = '<h3>' + (g ? 'تعديل الهدف' : 'هدف جديد') + '</h3>' +
      '<label for="f1">الاسم</label><input id="f1" maxlength="' + (LIM.name + 20) + '" autocomplete="off" value="' + E(g ? g.n : '') + '">' +
      '<label id="lfkl">النوع</label><div class="lf-chips" role="radiogroup" aria-labelledby="lfkl">' + chips + '</div><div class="mut" id="lfkh"></div>' +
      '<div id="lfcb"' + (st.k === 'c' ? '' : ' hidden') + '><label for="lft">الهدف</label><input id="lft" inputmode="numeric" autocomplete="off" value="' + (g && g.k === 'c' ? g.t : 10) + '">' +
      '<label for="lfu">الوحدة (اختياري)</label><input id="lfu" maxlength="' + LIM.unit + '" autocomplete="off" placeholder="كتاب، كيلو، دورة" value="' + E(g && g.u ? g.u : '') + '"></div>' +
      '<label for="lfy">السنة</label><input id="lfy" inputmode="numeric" autocomplete="off" value="' + year + '">' +
      '<div class="rw"><button type="button" class="bt" id="lfs">حفظ</button>' + (g ? '<button type="button" class="bt d" id="lfd">حذف</button>' : '') + '<button type="button" class="bt g" id="lfc">إلغاء</button></div>' +
      '<div class="mut" id="lfm" aria-live="polite"></div>';
    openSh();
    function hint() { var el = $('lfkh'); if (el) el.textContent = st.k === 'c' ? 'يكتمل عند بلوغ العدّاد هدفه.' : 'يكتمل بعلامة واحدة.'; }
    hint();
    var ks = document.querySelectorAll('#shb [data-k]');
    Array.prototype.forEach.call(ks, function (b) {
      b.onclick = function () {
        st.k = b.getAttribute('data-k');
        Array.prototype.forEach.call(ks, function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', pressed(on)); });
        $('lfcb').hidden = st.k !== 'c'; hint();
      };
    });
    $('lfc').onclick = closeSh;
    $('lfs').onclick = function () {
      var name = $('f1').value.trim(), t = 1, y = parseNum($('lfy').value, 2000, 2099), spec, res;
      if (!name) { msg('الاسم مطلوب'); return; }
      if (y === null) { msg('السنة من 2000 إلى 2099'); return; }
      if (st.k === 'c') { t = parseNum($('lft').value, 1, LIM.value); if (t === null) { msg('الهدف من 1 إلى ' + nf(LIM.value)); return; } }
      spec = { n: name, k: st.k, t: t, u: st.k === 'c' ? $('lfu').value : '', y: y };
      res = g ? mutate(function (LS2, td) { return C.editGoal(LS2, id, spec, td); }) : mutate(function (LS2, td) { return C.addGoal(LS2, spec, td); });
      if (res) { ST.gy = y; closeSh(); refresh(); } else msg('تعذّر الحفظ');
    };
    bindEnter('f1', 'lfs');
    if (g) $('lfd').onclick = function () {
      if (!this.dataset.s) { this.dataset.s = 1; this.textContent = 'تأكيد الحذف'; msg('يُحذف الهدف ولا يمكن الرجوع عنه.'); return; }
      if (mutate(function (LS2) { return C.removeGoal(LS2, id); })) closeSh();
    };
  }

  /* the exact number of a counter (a habit on the day looked at, or a goal) */
  function valueSheet(title, label, cur, onSave) {
    $('shb').innerHTML = '<h3>' + E(title) + '</h3><label for="f1">' + E(label) + '</label><input id="f1" inputmode="numeric" autocomplete="off" value="' + cur + '">' +
      '<div class="rw"><button type="button" class="bt" id="lfs">حفظ</button><button type="button" class="bt g" id="lfc">إلغاء</button></div><div class="mut" id="lfm" aria-live="polite"></div>';
    openSh();
    $('lfc').onclick = closeSh;
    $('lfs').onclick = function () {
      var n = parseNum($('f1').value, 0, LIM.value);
      if (n === null) { msg('العدد من 0 إلى ' + nf(LIM.value)); return; }
      if (onSave(n)) closeSh(); else msg('تعذّر الحفظ');
    };
    bindEnter('f1', 'lfs');
    try { $('f1').select(); } catch (e) { }
  }

  /* a dream: choose the picture, then its words (new), or look at it, change its words, mark it, delete it */
  function dreamCame() {
    tell('تحقق حلم', 'sparkle');
    try { burst(innerWidth / 2, innerHeight / 3, 30); } catch (e) { }
  }
  /* after a sheet is saved the page has been drawn again, so the tile that opened it is gone: the focus goes to the dream's new tile (or, with no such dream, to the add tile) */
  function focusDream(id) {
    var el = typeof id === 'string' && C.dream(read(today0()), id) ? document.querySelector('#app [data-lf="dview"][data-lfi="' + id + '"]') : null;
    if (!el) el = document.querySelector('#app [data-lf="dadd"]') || document.querySelector('#app .lf-dt');
    if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
  }
  function dreamAdd() {
    var LS = read(today0());
    if (!PIC) return;
    if (LS.dr.length >= LIM.dreams) { tell('وصلت إلى الحد الأقصى: ' + LIM.dreams + ' أحلام'); return; }
    if (!roomFor(4000)) { tell(NOROOM); return; }
    PIC.pick(function (status, data) {
      if (status === 'cancel') return;
      if (status === 'big') { tell('الصورة كبيرة جدًا'); return; }
      if (status !== 'ok' || !C.okPic(data)) { tell('تعذر فتح هذه الصورة'); return; }
      if (read(today0()).dr.length >= LIM.dreams) { tell('وصلت إلى الحد الأقصى: ' + LIM.dreams + ' أحلام'); return; }
      if (!roomFor(data.length)) { tell(NOROOM); return; }
      dreamAddSheet(data);
    });
  }
  function dreamAddSheet(data) {
    var pv;
    $('shb').innerHTML = '<h3>حلم جديد</h3><div class="lf-dview"><img id="lfpv" alt="الصورة المختارة"></div>' +
      '<label for="f1">الوصف (اختياري)</label><input id="f1" maxlength="' + LIM.cap + '" autocomplete="off" placeholder="وصف قصير">' +
      '<div class="rw"><button type="button" class="bt" id="lfs">حفظ</button><button type="button" class="bt g" id="lfc">إلغاء</button></div>' +
      '<div class="mut" id="lfm" aria-live="polite"></div>';
    pv = $('lfpv'); if (pv) pv.src = data;
    openSh();
    $('lfc').onclick = closeSh;
    $('lfs').onclick = function () {
      var res;
      if (!roomFor(data.length)) { msg(NOROOM); return; }
      res = mutate(function (LS2, td) { return C.addDream(LS2, { n: $('f1').value, img: data }, td); });
      if (res) { closeSh(); focusDream(res); try { NAT.haptic(0); } catch (e) { } } else msg('تعذر الحفظ');
    };
    bindEnter('f1', 'lfs');
  }
  function dreamSheet(id) {
    var today = today0(), LS = read(today), d = C.dream(LS, id), st, chips, ks, pv, was;
    if (!d) return;
    was = C.dreamDone(d);
    st = { done: was };
    chips = chipBtn('data-st', '0', 'لم يتحقق بعد', !st.done, true) + chipBtn('data-st', '1', 'تحقق', st.done, true);
    $('shb').innerHTML = '<h3>الحلم</h3><div class="lf-dview"><img id="lfpv" alt="صورة الحلم"></div>' +
      '<label for="f1">الوصف (اختياري)</label><input id="f1" maxlength="' + LIM.cap + '" autocomplete="off" placeholder="وصف قصير" value="' + E(d.n) + '">' +
      '<label id="lfsl">الحالة</label><div class="lf-chips" role="radiogroup" aria-labelledby="lfsl">' + chips + '</div>' +
      (was && d.d ? '<div class="mut">تحقق في ' + E(short(d.d, today)) + '</div>' : '') +
      '<div class="rw"><button type="button" class="bt" id="lfs">حفظ</button><button type="button" class="bt d" id="lfd">حذف</button><button type="button" class="bt g" id="lfc">إلغاء</button></div>' +
      '<div class="mut" id="lfm" aria-live="polite"></div>';
    pv = $('lfpv'); if (pv) pv.src = d.img;
    openSh();
    ks = document.querySelectorAll('#shb [data-st]');
    Array.prototype.forEach.call(ks, function (b) {
      b.onclick = function () {
        st.done = b.getAttribute('data-st') === '1';
        Array.prototype.forEach.call(ks, function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', pressed(on)); });
      };
    });
    $('lfc').onclick = closeSh;
    $('lfs').onclick = function () {
      var res = mutate(function (LS2, td) { return C.editDream(LS2, id, { n: $('f1').value, done: st.done }, td); });
      if (!res) { msg('تعذر الحفظ'); return; }
      closeSh();
      focusDream(id);
      if (st.done && !was) dreamCame();
    };
    $('lfd').onclick = function () {
      if (!this.dataset.s) { this.dataset.s = 1; this.textContent = 'تأكيد الحذف'; msg('يُحذف الحلم مع صورته ولا يمكن الرجوع عنه.'); return; }
      if (mutate(function (LS2) { return C.removeDream(LS2, id); })) { closeSh(); focusDream(''); }
    };
    bindEnter('f1', 'lfs');
  }

  /* ---------- what the buttons do ---------- */
  function dayWas(today, sel) { return C.dayStats(read(today), sel).full; }
  function act(a, id, d, b) {
    var today = today0(), sel = selDate(today), was, ok, LS, h, g, cur, n;
    switch (a) {
      case 'retry': render(); return;
      case 'day':
        if (d && C.valid(d) && d <= today) { ST.sel = d === today ? '' : d; refresh(); }
        return;
      case 'today': ST.sel = ''; refresh(); return;
      case 'wk':
        n = C.add(sel, +d);
        if (!n || !C.valid(n)) return;
        if (n > today) n = today;
        ST.sel = n === today ? '' : n; refresh(); return;
      case 'hadd': habitSheet(null); return;
      case 'hedit': habitSheet(id); return;
      case 'preset':
        h = C.PRESETS[+id];
        if (h) mutate(function (LS2, td) { return C.addHabit(LS2, h, td); });
        return;
      case 'stopped': ST.stopped = !ST.stopped; refresh(); return;
      case 'hres': restart(id); return;
      case 'tick': case 'done':
        was = dayWas(today, sel);
        if (mutate(function (LS2, td) { return C.setDone(LS2, sel, id, b.getAttribute('aria-pressed') !== 'true', td); })) { try { NAT.haptic(0); } catch (e) { } if (!was && dayWas(today, sel)) celebrate(); }
        return;
      case 'inc': case 'dec':
        LS = read(today); h = C.habit(LS, id); if (!h) return;
        cur = C.val(LS, sel, id);
        if ((a === 'dec' && cur === 0) || (a === 'inc' && cur >= LIM.value)) return;
        was = dayWas(today, sel);
        if (mutate(function (LS2, td) { return C.bump(LS2, sel, id, (a === 'inc' ? 1 : -1) * C.step(h), td); })) { if (!was && dayWas(today, sel)) celebrate(); }
        return;
      case 'val':
        LS = read(today); h = C.habit(LS, id); if (!h) return;
        valueSheet(h.n, 'العدد' + (h.u ? ' (' + h.u + ')' : '') + ' • ' + C.label(sel, today), C.val(LS, sel, id), function (v) {
          was = dayWas(today, sel);
          ok = mutate(function (LS2, td) { return C.setValue(LS2, sel, id, v, td); });
          if (ok && !was && dayWas(today, sel)) celebrate();
          return ok;
        });
        return;
      case 'mood':
        n = +b.getAttribute('data-lfm'); LS = read(today); cur = C.dayStats(LS, sel);
        mutate(function (LS2, td) { return C.setMood(LS2, sel, cur.mood === n ? 0 : n, cur.mood === n ? '' : cur.note, td); });
        return;
      case 'sinc': case 'sdec':
        cur = C.dayStats(read(today), sel).sleep;
        if (a === 'sinc' && cur >= LIM.sleep) return;
        n = cur ? cur + (a === 'sinc' ? 0.5 : -0.5) : 7;
        mutate(function (LS2, td) { return C.setSleep(LS2, sel, n, td); });
        return;
      case 'sclr': mutate(function (LS2, td) { return C.setSleep(LS2, sel, 0, td); }); return;
      case 'dadd': dreamAdd(); return;
      case 'dview': dreamSheet(id); return;
      case 'gadd': goalSheet(null); return;
      case 'gedit': goalSheet(id); return;
      case 'gy':
        n = (ST.gy || C.year(today)) + (+d);
        if (n >= 2000 && n <= 2099) { ST.gy = n; refresh(); }
        return;
      case 'gtick': mutate(function (LS2, td) { return C.setGoalDone(LS2, id, b.getAttribute('aria-pressed') !== 'true', td); }); return;
      case 'ginc': case 'gdec':
        LS = read(today); g = C.goal(LS, id); if (!g || g.k !== 'c') return;
        if ((a === 'gdec' && g.c === 0) || (a === 'ginc' && g.c >= LIM.value)) return;
        mutate(function (LS2, td) { return C.stepGoal(LS2, id, (a === 'ginc' ? 1 : -1) * C.step(g), td); });
        return;
      case 'gval':
        LS = read(today); g = C.goal(LS, id); if (!g || g.k !== 'c') return;
        valueSheet(g.n, 'التقدّم' + (g.u ? ' (' + g.u + ')' : ''), g.c, function (v) { return mutate(function (LS2, td) { return C.setGoalCount(LS2, id, v, td); }); });
        return;
    }
  }
  function onClick(e) {
    var b = e.target && e.target.closest ? e.target.closest('button[data-lf]') : null, app = $('app');
    if (!b || !app || !app.contains(b)) return;
    ST.t = Date.now();
    try { act(b.getAttribute('data-lf'), b.getAttribute('data-lfi'), b.getAttribute('data-lfd'), b); } catch (x) { cache.src = null; fail(); }
  }
  /* the note of the mood is saved when she leaves the field; it does not redraw (a redraw under her finger would swallow the next tap) */
  function onChange(e) {
    var el = e.target, date, text;
    if (!el || el.id !== 'lfn') return;
    ST.t = Date.now();
    date = el.getAttribute('data-lfd'); text = el.value;
    try {
      mutate(function (LS2, td) { var st = C.dayStats(LS2, date); return st.mood ? C.setMood(LS2, date, st.mood, text, td) : false; }, true);
    } catch (x) { cache.src = null; fail(); }
  }
  function wire() {
    var app = typeof $ === 'function' ? $('app') : null;
    if (wired || !app) return;
    wired = true;
    app.addEventListener('click', onClick);
    app.addEventListener('change', onChange);
  }

  W.lfPage = lfPage;
  W.LIFE = { wire: wire, page: lfPage };
})(typeof window !== 'undefined' ? window : this);
