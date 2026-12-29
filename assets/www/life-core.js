/* life-core.js (1.24.0): the rules of «لوحتي» (habits on a strip of days, mood and sleep, goals of the year, points and achievements).
   Plain logic only: no page, no storage, no clock (the page hands in today as 'YYYY-MM-DD'), no random numbers. Tested in Node (tests/life.test.js).
   What is kept is one value, D.lf:
     { v: 1,
       h: [{ id: 'h1', n: name, k: 'k' (a tick) | 'c' (a count), t: daily target (counts), u: unit (counts), d: weekdays 0..6, 0 = Sunday (left out = every day),
             a: first day, x: 1 and xd: the day it was stopped (left out while it runs) }],
       r: { 'YYYY-MM-DD': { c: { h1: 1, h2: 5 }, m: mood 1..6, mn: a short note, s: hours slept } },   (a day with nothing in it is left out)
       g: [{ id: 'g1', n: name, y: year, k: 'k' | 'c', t: target (counts), u: unit (counts), c: so far (counts), d: the day it was reached, '' while open }],
       a: { achievementId: 'YYYY-MM-DD' },                                                              (the day each achievement was first earned)
       dr: [{ id: 'd1', n: a few words, t: the day it was added, d: the day it came true ('' while open), img: 'data:image/jpeg;base64,...' }] }   (1.25.0: the dream board, at most 10 small pictures)
   Points are always counted from these records and never stored, so they cannot drift; only the achievements keep the day they were earned
   (an achievement stays earned even when the records behind it change later). Dates are worked out with whole day numbers (no Date object), so the
   result does not depend on the phone's time zone. clean() takes anything (a damaged value, an old backup) and returns a safe copy with the limits applied. */
(function (W) {
  'use strict';

  var L = {};

  /* ---------- limits ---------- */
  var MAXH = 60, MAXG = 120, MAXDAYS = 4000, MAXV = 99999, NAMEMAX = 40, UNITMAX = 12, NOTEMAX = 80, WALK = 1100, MAXSLEEP = 16;
  /* the dream board (1.25.0): how many pictures, the words under one, the biggest picture (the characters of its data address), and the biggest the whole saved data may be once a picture is added */
  var MAXDR = 10, CAPMAX = 40, IMGMAX = 64000, ROOMMAX = 1000000;
  L.LIMITS = { habits: MAXH, goals: MAXG, days: MAXDAYS, value: MAXV, name: NAMEMAX, unit: UNITMAX, note: NOTEMAX, walk: WALK, sleep: MAXSLEEP, dreams: MAXDR, cap: CAPMAX, img: IMGMAX, room: ROOMMAX };

  /* ---------- the words ---------- */
  L.DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];       /* index = weekday, 0 = Sunday */
  L.DAYS1 = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
  L.MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  L.MOODS = [{ id: 1, n: 'فرح' }, { id: 2, n: 'رضا' }, { id: 3, n: 'هدوء' }, { id: 4, n: 'تعب' }, { id: 5, n: 'توتر' }, { id: 6, n: 'حزن' }];
  /* habits offered while the list is empty (a tick or a count with its daily target) */
  L.PRESETS = [
    { n: 'شرب الماء', k: 'c', t: 8, u: 'كوب' },
    { n: 'المشي', k: 'c', t: 8000, u: 'خطوة' },
    { n: 'القراءة', k: 'c', t: 10, u: 'صفحة' },
    { n: 'الرياضة', k: 'k' },
    { n: 'النوم المبكر', k: 'k' },
    { n: 'الأذكار', k: 'k' },
    { n: 'مراجعة المصروف', k: 'k' }
  ];

  /* ---------- dates: 'YYYY-MM-DD' <-> whole day numbers (days since 1970-01-01, the civil calendar) ---------- */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function dfc(y, m, d) {
    var era, yoe, doy, doe;
    y -= m <= 2 ? 1 : 0;
    era = Math.floor(y / 400); yoe = y - era * 400;
    doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
    doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
  }
  function cfd(z) {
    var era, doe, yoe, y, doy, mp, d, m;
    z += 719468;
    era = Math.floor(z / 146097); doe = z - era * 146097;
    yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
    y = yoe + era * 400; doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
    mp = Math.floor((5 * doy + 2) / 153); d = doy - Math.floor((153 * mp + 2) / 5) + 1; m = mp + (mp < 10 ? 3 : -9);
    return [y + (m <= 2 ? 1 : 0), m, d];
  }
  var RXD = /^(\d{4})-(\d{2})-(\d{2})$/;
  /* the day number of a date text, or null when it is not a real day of 2000..2099 */
  L.num = function (s) {
    var m = typeof s === 'string' ? RXD.exec(s) : null, y, mo, d, z, c;
    if (!m) return null;
    y = +m[1]; mo = +m[2]; d = +m[3];
    if (y < 2000 || y > 2099 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    z = dfc(y, mo, d); c = cfd(z);
    return c[0] === y && c[1] === mo && c[2] === d ? z : null;
  };
  L.fmt = function (z) { var c = cfd(z); return c[0] + '-' + p2(c[1]) + '-' + p2(c[2]); };
  L.valid = function (s) { return L.num(s) !== null; };
  L.add = function (s, n) { var z = L.num(s); return z === null ? null : L.fmt(z + n); };
  L.diff = function (a, b) { var x = L.num(a), y = L.num(b); return x === null || y === null ? null : y - x; };
  /* 0 = Sunday ... 6 = Saturday (1970-01-01 was a Thursday) */
  L.dow = function (s) { var z = L.num(s); return z === null ? null : (((z + 4) % 7) + 7) % 7; };
  /* the week the page shows starts on Saturday */
  L.weekStart = function (s) { var w = L.dow(s); return w === null ? null : L.add(s, -((w + 1) % 7)); };
  L.week = function (s) { var a = L.weekStart(s), out = [], i; if (a === null) return out; for (i = 0; i < 7; i++) out.push(L.add(a, i)); return out; };
  L.year = function (s) { return L.valid(s) ? +s.slice(0, 4) : null; };
  /* 'الاثنين 28 ديسمبر' (and the year when it is not the year of ref) */
  L.label = function (s, ref) {
    var z = L.num(s), c, t;
    if (z === null) return '';
    c = cfd(z); t = L.DAYS[L.dow(s)] + ' ' + c[2] + ' ' + L.MONTHS[c[1] - 1];
    if (ref && L.valid(ref) && L.year(ref) !== c[0]) t += ' ' + c[0];
    return t;
  };

  /* ---------- small helpers ---------- */
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function text(v, max) {
    var s = typeof v === 'string' ? v : '';
    s = s.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').replace(/^ | $/g, '');
    if (s.length > max) { s = s.slice(0, max); if (/[\ud800-\udbff]$/.test(s)) s = s.slice(0, -1); s = s.replace(/ $/, ''); }
    return s;
  }
  function int(v, lo, hi, def) {
    var n = typeof v === 'number' ? v : (typeof v === 'string' && /^-?\d{1,9}$/.test(v) ? +v : NaN);
    if (!isFinite(n)) return def;
    n = Math.floor(n);
    return n < lo ? lo : n > hi ? hi : n;
  }
  function byId(list, id) { var i; for (i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function nextId(list, p) {
    var m = 0, i, n;
    for (i = 0; i < list.length; i++) { n = +list[i].id.slice(1); if (n > m) m = n; }
    return p + (m + 1);
  }
  var RXH = /^h[1-9]\d{0,5}$/, RXG = /^g[1-9]\d{0,5}$/, RXR = /^d[1-9]\d{0,5}$/;
  function halves(v) {   /* hours slept, in steps of half an hour, 0.5 .. MAXSLEEP; 0 = not set */
    var n = typeof v === 'number' ? v : NaN;
    if (!isFinite(n) || n <= 0) return 0;
    n = Math.round(n * 2) / 2;
    return n < 0.5 ? 0.5 : n > MAXSLEEP ? MAXSLEEP : n;
  }
  function days(list) {   /* a weekday list: sorted, 0..6 once each; null = every day */
    var seen = {}, out = [], i, n;
    if (!Array.isArray(list)) return null;
    for (i = 0; i < list.length; i++) { n = int(list[i], -1, 99, -1); if (n >= 0 && n <= 6 && !seen[n]) { seen[n] = 1; out.push(n); } }
    out.sort(function (a, b) { return a - b; });
    return out.length === 0 || out.length === 7 ? null : out;
  }

  function moodVal(v) { var n = int(v, -1, 99, 0); return n >= 1 && n <= 6 ? n : 0; }

  L.empty = function () { return { v: 1, h: [], r: {}, g: [], a: {}, dr: [] }; };

  /* ---------- habits ---------- */
  function normHabit(spec, keep) {
    var s = isObj(spec) ? spec : {}, n = text(s.n, NAMEMAX), h, d;
    if (!n) return null;
    h = { id: keep ? keep.id : '', n: n, k: s.k === 'c' ? 'c' : 'k' };
    if (h.k === 'c') { h.t = int(s.t, 1, MAXV, 1); h.u = text(s.u, UNITMAX); }
    d = days(s.d); if (d) h.d = d;
    h.a = keep ? keep.a : '';
    if (keep && keep.x) { h.x = 1; h.xd = keep.xd; }
    return h;
  }
  /* is the habit due on that day (it had started, it was not stopped, and its weekdays include the day) */
  L.applies = function (h, date) {
    if (date < h.a) return false;
    if (h.x && date >= h.xd) return false;
    if (h.d && h.d.indexOf(L.dow(date)) < 0) return false;
    return true;
  };
  L.due = function (S, date) { var out = [], i; for (i = 0; i < S.h.length; i++) if (L.applies(S.h[i], date)) out.push(S.h[i]); return out; };
  L.habit = function (S, id) { return byId(S.h, id); };
  L.val = function (S, date, id) { var r = own(S.r, date) ? S.r[date] : null; return r && r.c && own(r.c, id) ? r.c[id] : 0; };
  L.isDone = function (h, v) { return h.k === 'c' ? v >= h.t : v >= 1; };
  /* the size of a + or - on a count */
  L.step = function (h) { var t = h.t || 1; return t >= 5000 ? 500 : t >= 1000 ? 100 : t >= 200 ? 25 : t >= 60 ? 5 : 1; };

  L.dayStats = function (S, date) {
    var hs = L.due(S, date), items = [], done = 0, i, v, d, r = own(S.r, date) ? S.r[date] : null;
    for (i = 0; i < hs.length; i++) {
      v = L.val(S, date, hs[i].id); d = L.isDone(hs[i], v);
      if (d) done++;
      items.push({ h: hs[i], v: v, done: d });
    }
    return {
      date: date, n: hs.length, done: done, pct: hs.length ? Math.floor(done * 100 / hs.length) : 0, full: hs.length > 0 && done === hs.length,
      items: items, mood: r && r.m ? r.m : 0, note: r && r.mn ? r.mn : '', sleep: r && r.s ? r.s : 0
    };
  };

  /* ---------- streaks ---------- */
  L.minDate = function (S) { var m = '', i; for (i = 0; i < S.h.length; i++) if (!m || S.h[i].a < m) m = S.h[i].a; return m; };
  /* full days in a row up to today (a day with nothing due neither counts nor breaks; today still open does not break it) */
  L.streak = function (S, today) {
    var m = L.minDate(S), d = today, n = 0, i, st;
    if (!m || !L.valid(today)) return 0;
    if (!L.dayStats(S, d).full) d = L.add(d, -1);
    for (i = 0; i < WALK && d >= m; i++, d = L.add(d, -1)) {
      st = L.dayStats(S, d);
      if (st.n === 0) continue;
      if (!st.full) break;
      n++;
    }
    return n;
  };
  L.bestStreak = function (S, today) {
    var m = L.minDate(S), d, best = 0, run = 0, st;
    if (!m || !L.valid(today)) return 0;
    d = L.diff(m, today) > WALK ? L.add(today, -WALK) : m;
    for (; d <= today; d = L.add(d, 1)) {
      st = L.dayStats(S, d);
      if (st.n === 0) continue;
      if (st.full) { run++; if (run > best) best = run; } else run = 0;
    }
    return best;
  };
  L.habitStreak = function (S, id, today) {
    var h = byId(S.h, id), d = today, n = 0, i;
    if (!h || !L.valid(today)) return 0;
    if (L.applies(h, d) && !L.isDone(h, L.val(S, d, id))) d = L.add(d, -1);
    for (i = 0; i < WALK && d >= h.a; i++, d = L.add(d, -1)) {
      if (!L.applies(h, d)) continue;
      if (!L.isDone(h, L.val(S, d, id))) break;
      n++;
    }
    return n;
  };

  /* ---------- counts over the records ---------- */
  function recDays(S) { return Object.keys(S.r).sort(); }
  L.completions = function (S) {
    var n = 0, ds = recDays(S), i, c, id, h;
    for (i = 0; i < ds.length; i++) {
      c = S.r[ds[i]].c; if (!c) continue;
      for (id in c) if (own(c, id)) { h = byId(S.h, id); if (h && L.isDone(h, c[id])) n++; }
    }
    return n;
  };
  L.fullDays = function (S) { var n = 0, ds = recDays(S), i; for (i = 0; i < ds.length; i++) if (L.dayStats(S, ds[i]).full) n++; return n; };
  function moodDays(S) { var n = 0, ds = recDays(S), i; for (i = 0; i < ds.length; i++) if (S.r[ds[i]].m) n++; return n; }
  function sleepDays(S, min) { var n = 0, ds = recDays(S), i; for (i = 0; i < ds.length; i++) if (S.r[ds[i]].s && S.r[ds[i]].s >= min) n++; return n; }
  function counterHit(S) {
    var ds = recDays(S), i, c, id, h;
    for (i = 0; i < ds.length; i++) {
      c = S.r[ds[i]].c; if (!c) continue;
      for (id in c) if (own(c, id)) { h = byId(S.h, id); if (h && h.k === 'c' && c[id] >= h.t) return true; }
    }
    return false;
  }
  /* a count goal is done when it reaches its target, a tick goal when it has a day */
  L.goalDone = function (g) { return g.k === 'c' ? g.c >= g.t : !!g.d; };
  function goalsDone(S) { var n = 0, i; for (i = 0; i < S.g.length; i++) if (L.goalDone(S.g[i])) n++; return n; }

  /* ---------- achievements ---------- */
  L.ACH = [
    { id: 'first', n: 'أول خطوة', d: 'أول عادة تُنجز', p: 10, t: function (c) { return c.comp >= 1; } },
    { id: 'day1', n: 'يوم كامل', d: 'كل عادات اليوم منجزة', p: 20, t: function (c) { return c.full >= 1; } },
    { id: 's3', n: 'ثلاثة أيام متتالية', d: 'ثلاثة أيام كاملة بلا انقطاع', p: 30, t: function (c) { return c.best >= 3; } },
    { id: 's7', n: 'أسبوع متواصل', d: 'سبعة أيام كاملة بلا انقطاع', p: 70, t: function (c) { return c.best >= 7; } },
    { id: 's30', n: 'شهر متواصل', d: 'ثلاثون يومًا كاملة بلا انقطاع', p: 300, t: function (c) { return c.best >= 30; } },
    { id: 'c25', n: '25 إنجازًا', d: 'خمس وعشرون عادة منجزة في مجموعها', p: 30, t: function (c) { return c.comp >= 25; } },
    { id: 'c100', n: '100 إنجاز', d: 'مئة عادة منجزة في مجموعها', p: 100, t: function (c) { return c.comp >= 100; } },
    { id: 'c500', n: '500 إنجاز', d: 'خمسمئة عادة منجزة في مجموعها', p: 400, t: function (c) { return c.comp >= 500; } },
    { id: 'ctr', n: 'هدف العدّاد', d: 'عدّاد يوصل إلى هدفه اليومي', p: 15, t: function (c) { return c.ctr; } },
    { id: 'mood7', n: 'مزاج أسبوع', d: 'مزاج مسجّل في سبعة أيام', p: 25, t: function (c) { return c.mood >= 7; } },
    { id: 'sleep7', n: 'نوم كافٍ', d: 'سبع ساعات نوم أو أكثر في سبعة أيام', p: 40, t: function (c) { return c.sleep >= 7; } },
    { id: 'goal1', n: 'أول هدف', d: 'أول هدف من أهداف السنة يكتمل', p: 50, t: function (c) { return c.goals >= 1; } },
    { id: 'goal3', n: 'ثلاثة أهداف', d: 'ثلاثة أهداف من أهداف السنة تكتمل', p: 100, t: function (c) { return c.goals >= 3; } }
  ];
  function achCtx(S, today) {
    return {
      comp: L.completions(S), full: L.fullDays(S), best: Math.max(L.bestStreak(S, today), L.streak(S, today)),
      ctr: counterHit(S), mood: moodDays(S), sleep: sleepDays(S, 7), goals: goalsDone(S)
    };
  }
  L.achById = function (id) { var i; for (i = 0; i < L.ACH.length; i++) if (L.ACH[i].id === id) return L.ACH[i]; return null; };
  /* earns what the records now show and returns the ids earned just now (each keeps the day it was first earned) */
  L.sync = function (S, today) {
    var c, out = [], i, a;
    if (!L.valid(today)) return out;
    c = achCtx(S, today);
    for (i = 0; i < L.ACH.length; i++) {
      a = L.ACH[i];
      if (!own(S.a, a.id) && a.t(c)) { S.a[a.id] = today; out.push(a.id); }
    }
    return out;
  };

  /* ---------- points and levels ---------- */
  L.P = { habit: 10, full: 20, mood: 5, sleep: 5, goal: 100, step: 50 };
  L.points = function (S) {
    var o = { habits: 0, full: 0, mood: 0, sleep: 0, goals: 0, ach: 0, total: 0 }, ds = recDays(S), i, r, g, a;
    o.habits = L.completions(S) * L.P.habit;
    o.full = L.fullDays(S) * L.P.full;
    for (i = 0; i < ds.length; i++) { r = S.r[ds[i]]; if (r.m) o.mood += L.P.mood; if (r.s) o.sleep += L.P.sleep; }
    for (i = 0; i < S.g.length; i++) {
      g = S.g[i];
      if (L.goalDone(g)) o.goals += L.P.goal;
      if (g.k === 'c') o.goals += Math.floor(Math.min(g.c, g.t) * L.P.step / g.t);
    }
    for (i = 0; i < L.ACH.length; i++) if (own(S.a, L.ACH[i].id)) o.ach += L.ACH[i].p;
    o.total = o.habits + o.full + o.mood + o.sleep + o.goals + o.ach;
    return o;
  };
  var LEVELS = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200, 4000], LSTEP = 900, LMAX = 99;
  L.LEVELS = LEVELS;
  function levelAt(n) { return n <= LEVELS.length ? LEVELS[n - 1] : LEVELS[LEVELS.length - 1] + (n - LEVELS.length) * LSTEP; }
  L.levelAt = levelAt;
  L.level = function (total) {
    var n = 1, at, next;
    total = total > 0 ? Math.floor(total) : 0;
    while (n < LMAX && total >= levelAt(n + 1)) n++;
    at = levelAt(n); next = n >= LMAX ? at : levelAt(n + 1);
    return { n: n, at: at, next: next, pct: next > at ? Math.floor((total - at) * 100 / (next - at)) : 100 };
  };

  /* ---------- cleaning (anything in, a safe copy out) ---------- */
  L.clean = function (raw, today) {
    var fd = L.valid(today) ? today : '2026-01-01', S = L.empty(), r = isObj(raw) ? raw : {}, seen = {}, i, h, g, k, d, src, rec, o, id, v, n, hs;
    if (Array.isArray(r.h)) {
      for (i = 0; i < r.h.length && S.h.length < MAXH; i++) {
        src = r.h[i];
        if (!isObj(src) || typeof src.id !== 'string' || !RXH.test(src.id) || seen[src.id]) continue;
        h = normHabit(src, { id: src.id, a: L.valid(src.a) ? src.a : '2000-01-01' });
        if (!h) continue;
        if (src.x === 1) { h.x = 1; h.xd = L.valid(src.xd) && src.xd >= h.a ? src.xd : h.a; }
        seen[h.id] = 1; S.h.push(h);
      }
    }
    if (isObj(r.r)) {
      k = Object.keys(r.r).filter(function (x) { return L.valid(x); }).sort();
      if (k.length > MAXDAYS) k = k.slice(k.length - MAXDAYS);
      for (i = 0; i < k.length; i++) {
        src = r.r[k[i]]; if (!isObj(src)) continue;
        rec = {};
        if (isObj(src.c)) {
          o = {}; n = 0;
          for (id in src.c) if (own(src.c, id)) {
            hs = RXH.test(id) ? byId(S.h, id) : null;
            if (!hs) continue;
            v = int(src.c[id], 0, hs.k === 'c' ? MAXV : 1, 0);
            if (v > 0) { o[id] = v; n++; }
          }
          if (n) rec.c = o;
        }
        v = moodVal(src.m); if (v) rec.m = v;
        d = text(src.mn, NOTEMAX); if (d && v) rec.mn = d;
        v = halves(src.s); if (v) rec.s = v;
        if (rec.c || rec.m || rec.s) S.r[k[i]] = rec;
      }
    }
    seen = {};
    if (Array.isArray(r.g)) {
      for (i = 0; i < r.g.length && S.g.length < MAXG; i++) {
        src = r.g[i];
        if (!isObj(src) || typeof src.id !== 'string' || !RXG.test(src.id) || seen[src.id]) continue;
        g = normGoal(src, { id: src.id }, L.year(fd));
        if (!g) continue;
        if (g.k === 'c') g.c = int(src.c, 0, MAXV, 0);
        g.d = g.k === 'c' && g.c < g.t ? '' : (L.valid(src.d) ? src.d : (g.k === 'c' ? fd : ''));
        seen[g.id] = 1; S.g.push(g);
      }
    }
    if (isObj(r.a)) for (i = 0; i < L.ACH.length; i++) if (own(r.a, L.ACH[i].id) && L.valid(r.a[L.ACH[i].id])) S.a[L.ACH[i].id] = r.a[L.ACH[i].id];
    seen = {};
    if (Array.isArray(r.dr)) {
      for (i = 0; i < r.dr.length && S.dr.length < MAXDR; i++) {
        src = r.dr[i];
        if (!isObj(src) || typeof src.id !== 'string' || !RXR.test(src.id) || seen[src.id] || !L.okPic(src.img)) continue;
        seen[src.id] = 1;
        S.dr.push({ id: src.id, n: text(src.n, CAPMAX), t: L.valid(src.t) ? src.t : fd, d: L.valid(src.d) ? src.d : '', img: src.img });
      }
    }
    return S;
  };

  /* ---------- goals ---------- */
  function normGoal(spec, keep, year) {
    var s = isObj(spec) ? spec : {}, n = text(s.n, NAMEMAX + 20), g;
    if (!n) return null;
    g = { id: keep.id, n: n, y: int(s.y, 2000, 2099, year), k: s.k === 'c' ? 'c' : 'k' };
    if (g.k === 'c') { g.t = int(s.t, 1, MAXV, 1); g.u = text(s.u, UNITMAX); g.c = 0; }
    g.d = '';
    return g;
  }

  /* ---------- changes (each returns what it made, or false/null when it refuses) ---------- */
  L.addHabit = function (S, spec, today) {
    var h;
    if (S.h.length >= MAXH || !L.valid(today)) return null;
    h = normHabit(spec, { id: nextId(S.h, 'h'), a: today });
    if (!h) return null;
    S.h.push(h);
    return h.id;
  };
  L.editHabit = function (S, id, spec) {
    var old = byId(S.h, id), h, i;
    if (!old) return false;
    h = normHabit(spec, old);
    if (!h) return false;
    for (i = 0; i < S.h.length; i++) if (S.h[i] === old) S.h[i] = h;
    return true;
  };
  /* stops a habit from today on: its past days and points stay */
  L.stopHabit = function (S, id, today) {
    var h = byId(S.h, id);
    if (!h || h.x || !L.valid(today)) return false;
    h.x = 1; h.xd = today > h.a ? today : h.a;
    return true;
  };
  /* takes the habit away together with everything recorded for it */
  L.removeHabit = function (S, id) {
    var i, ds, c;
    if (!byId(S.h, id)) return false;
    for (i = 0; i < S.h.length; i++) if (S.h[i].id === id) { S.h.splice(i, 1); break; }
    ds = Object.keys(S.r);
    for (i = 0; i < ds.length; i++) {
      c = S.r[ds[i]].c;
      if (c && own(c, id)) { delete c[id]; if (!Object.keys(c).length) delete S.r[ds[i]].c; }
      tidy(S, ds[i]);
    }
    return true;
  };
  function tidy(S, date) { var r = own(S.r, date) ? S.r[date] : null; if (r && !r.c && !r.m && !r.s) delete S.r[date]; }
  function rec(S, date) { if (!own(S.r, date)) S.r[date] = {}; return S.r[date]; }
  function okDay(date, today) { return L.valid(date) && L.valid(today) && date <= today; }
  /* sets a habit's value for a day: a tick is 0 or 1, a count any whole number up to the limit */
  L.setValue = function (S, date, id, v, today) {
    var h = byId(S.h, id), r;
    if (!h || !okDay(date, today)) return false;
    v = int(v, 0, h.k === 'c' ? MAXV : 1, 0);
    if (v) { r = rec(S, date); if (!r.c) r.c = {}; r.c[id] = v; }
    else if (own(S.r, date) && S.r[date].c) { delete S.r[date].c[id]; if (!Object.keys(S.r[date].c).length) delete S.r[date].c; tidy(S, date); }
    return true;
  };
  /* done = a tick, or a count at its target; undone = 0 */
  L.setDone = function (S, date, id, on, today) {
    var h = byId(S.h, id), cur;
    if (!h) return false;
    cur = L.val(S, date, id);
    return L.setValue(S, date, id, on ? (h.k === 'c' ? Math.max(h.t, cur) : 1) : 0, today);
  };
  L.bump = function (S, date, id, delta, today) {
    var h = byId(S.h, id);
    if (!h || h.k !== 'c') return false;
    return L.setValue(S, date, id, L.val(S, date, id) + delta, today);
  };
  L.setMood = function (S, date, mood, note, today) {
    var m = moodVal(mood), r, n;
    if (!okDay(date, today)) return false;
    if (!m) {
      if (own(S.r, date)) { delete S.r[date].m; delete S.r[date].mn; tidy(S, date); }
      return true;
    }
    r = rec(S, date); r.m = m; n = text(note, NOTEMAX);
    if (n) r.mn = n; else delete r.mn;
    return true;
  };
  L.setSleep = function (S, date, hours, today) {
    var s = halves(hours), r;
    if (!okDay(date, today)) return false;
    if (!s) { if (own(S.r, date)) { delete S.r[date].s; tidy(S, date); } return true; }
    r = rec(S, date); r.s = s;
    return true;
  };

  L.addGoal = function (S, spec, today) {
    var g;
    if (S.g.length >= MAXG || !L.valid(today)) return null;
    g = normGoal(spec, { id: nextId(S.g, 'g') }, L.year(today));
    if (!g) return null;
    if (g.k === 'k') delete g.c;
    S.g.push(g);
    return g.id;
  };
  L.editGoal = function (S, id, spec, today) {
    var old = byId(S.g, id), g, i;
    if (!old) return false;
    g = normGoal(spec, old, old.y);
    if (!g) return false;
    if (g.k === 'c') { g.c = old.k === 'c' ? Math.min(old.c, MAXV) : 0; g.d = g.c >= g.t ? (old.d || today) : ''; }
    else { delete g.c; g.d = old.k === 'k' ? old.d : ''; }
    for (i = 0; i < S.g.length; i++) if (S.g[i] === old) S.g[i] = g;
    return true;
  };
  L.removeGoal = function (S, id) {
    var i;
    for (i = 0; i < S.g.length; i++) if (S.g[i].id === id) { S.g.splice(i, 1); return true; }
    return false;
  };
  /* a count goal: more or less progress; reaching the target marks the day, going back under it opens the goal again */
  L.stepGoal = function (S, id, delta, today) {
    var g = byId(S.g, id);
    if (!g || g.k !== 'c' || !L.valid(today)) return false;
    return L.setGoalCount(S, id, g.c + delta, today);
  };
  L.setGoalCount = function (S, id, v, today) {
    var g = byId(S.g, id);
    if (!g || g.k !== 'c' || !L.valid(today)) return false;
    g.c = int(v, 0, MAXV, 0);
    g.d = g.c >= g.t ? (g.d || today) : '';
    return true;
  };
  /* a tick goal: done on that day, or open again */
  L.setGoalDone = function (S, id, on, today) {
    var g = byId(S.g, id);
    if (!g || g.k !== 'k' || !L.valid(today)) return false;
    g.d = on ? today : '';
    return true;
  };
  L.goal = function (S, id) { return byId(S.g, id); };
  L.goalsOf = function (S, year) { var out = [], i; for (i = 0; i < S.g.length; i++) if (S.g[i].y === year) out.push(S.g[i]); return out; };
  L.goalPct = function (g) { return L.goalDone(g) ? 100 : g.k === 'c' ? Math.floor(g.c * 100 / g.t) : 0; };

  /* ---------- the dream board (1.25.0): small pictures with a few words, each one open until it comes true ---------- */
  /* a picture is kept as the text of its address, and only one kind is accepted: a JPEG ('/9j/' is how the first bytes of every JPEG file read in base64), in valid base64, up to IMGMAX characters */
  var PICPRE = 'data:image/jpeg;base64,', RXP = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+\/]+={0,2}$/;
  L.okPic = function (s) { return typeof s === 'string' && s.length >= 100 && s.length <= IMGMAX && (s.length - PICPRE.length) % 4 === 0 && RXP.test(s); };
  L.dream = function (S, id) { return byId(S.dr, id); };
  L.dreamDone = function (d) { return !!d.d; };
  L.dreamsDone = function (S) { var n = 0, i; for (i = 0; i < S.dr.length; i++) if (S.dr[i].d) n++; return n; };
  /* spec: { n: the words, img: the picture } */
  L.addDream = function (S, spec, today) {
    var s = isObj(spec) ? spec : {};
    if (S.dr.length >= MAXDR || !L.valid(today) || !L.okPic(s.img)) return null;
    var d = { id: nextId(S.dr, 'd'), n: text(s.n, CAPMAX), t: today, d: '', img: s.img };
    S.dr.push(d);
    return d.id;
  };
  /* spec: { n: the words, done: true when it came true }; the picture stays, and the day it came true is kept while it stays done */
  L.editDream = function (S, id, spec, today) {
    var d = byId(S.dr, id), s = isObj(spec) ? spec : {};
    if (!d || !L.valid(today)) return false;
    d.n = text(s.n, CAPMAX);
    d.d = s.done ? (d.d || today) : '';
    return true;
  };
  L.removeDream = function (S, id) {
    var i;
    for (i = 0; i < S.dr.length; i++) if (S.dr[i].id === id) { S.dr.splice(i, 1); return true; }
    return false;
  };

  /* what the top of the page shows: points, level, streaks and how today stands */
  L.summary = function (S, today) {
    var p = L.points(S), st = L.dayStats(S, today);
    return { points: p, level: L.level(p.total), streak: L.streak(S, today), best: L.bestStreak(S, today), today: st, earned: Object.keys(S.a).length };
  };

  W.LIFEC = L;
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : this);
