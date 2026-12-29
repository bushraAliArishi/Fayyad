/* events.js: المناسبات (تقويم + تنبيهات + مناسبات شخصية متكررة)
   Loaded before the main script. Only function declarations and var tables at load time;
   everything that touches the app state (D, S, render ...) runs later, on call. */

/* ---------- dates (all ISO 'YYYY-MM-DD', calendar math in UTC so no timezone surprises) ---------- */
var EVD = 864e5;
var EVWD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
var EVHM = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
function evP(n) { return (n < 10 ? '0' : '') + n; }
function evISO(y, m, d) { return y + '-' + evP(m) + '-' + evP(d); }
function evUTC(s) { var a = s.split('-'); return Date.UTC(+a[0], +a[1] - 1, +a[2]); }
function evFromUTC(ms) { var d = new Date(ms); return evISO(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
function evAdd(s, n) { return evFromUTC(evUTC(s) + n * EVD); }
function evDiff(a, b) { return Math.round((evUTC(b) - evUTC(a)) / EVD); }
function evToday() { var t = new Date(); return evISO(t.getFullYear(), t.getMonth() + 1, t.getDate()); }
function evDow(s) { return new Date(evUTC(s)).getUTCDay(); }
function evDim(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
function evLocalMs(s) { var a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]).getTime(); }
function evStartYear() { var t = new Date(), y = t.getFullYear(); if (t.getMonth() === 0 && t.getDate() < DEFAULT_PAY_DAY) y--; return y; }

/* ---------- Hijri (Umm al-Qura through Intl; the same numbering Google Calendar shows) ---------- */
var EVF = null;
try {
  EVF = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
  if (!/^\d/.test(EVF.format(new Date(Date.UTC(2026, 11, 3))))) EVF = null;
} catch (e) { EVF = null; }
var EVHC = {}, EVGC = {};
function evHj(s) {
  if (!EVF) return null;
  if (EVHC[s]) return EVHC[s];
  var o = {};
  EVF.formatToParts(new Date(evUTC(s))).forEach(function (p) { if (p.type !== 'literal') o[p.type] = +p.value; });
  return (EVHC[s] = (o.year && o.month && o.day) ? [o.year, o.month, o.day] : null);
}
function evHtxt(s) { var h = evHj(s); return h ? h[2] + ' ' + EVHM[h[1] - 1] + ' ' + h[0] : ''; }
function evHo(o) {
  var m = evMeta(o.key);
  if (m && m.sp && m.sp.t === 'h' && o.src !== 'man') {
    var h = evHj(o.cid), sp = m.sp;
    if (h) return (sp.span ? (sp.span === 'm' ? 1 : sp.span[0]) : sp.d) + ' ' + EVHM[sp.m - 1] + ' ' + (sp.m < h[1] ? h[0] + 1 : h[0]);
  }
  return evHtxt(o.date);
}
function evH2Gest(hy, hm, hd) {
  var b = new Date(0); b.setUTCFullYear(622, 6, 16);
  return Math.round(b.getTime() / EVD + (hy - 1) * 354.36707 + (hm - 1) * 29.530589 + (hd - 1));
}
function evH2G(hy, hm, hd) {
  var k = hy + '-' + hm + '-' + hd;
  if (EVGC[k] !== undefined) return EVGC[k];
  var est = evH2Gest(hy, hm, hd), r = null;
  if (EVF) {
    for (var i = 0; i <= 25 && !r; i++) {
      var offs = i === 0 ? [0] : [i, -i];
      for (var j = 0; j < offs.length && !r; j++) {
        var iso = evFromUTC((est + offs[j]) * EVD), h = evHj(iso);
        if (h && h[0] === hy && h[1] === hm && h[2] === hd) r = iso;
      }
    }
  } else r = evFromUTC(est * EVD);
  return (EVGC[k] = r);
}
function evHRange(from, to) {
  var a = evHj(from), b = evHj(to);
  if (a && b) return [a[0] - 1, b[0] + 1];
  var est = function (y) { return Math.floor((y - 621.6) * 1.030684); };
  return [est(+from.slice(0, 4)) - 1, est(+to.slice(0, 4)) + 2];
}

/* ---------- catalogue ----------
   [id, name, icon, category, rule, note, search words]
   rule: h = Hijri date (m,d | span), g = fixed Gregorian date, r = computed rule, l = dated list
   fx = key used to match the Google holiday calendars */
var EVCAT = [['all', 'الكل'], ['isl', 'إسلامية'], ['mon', 'أشهر هجرية'], ['nat', 'وطنية'], ['shop', 'تسوق وعروض'], ['fair', 'معارض ومواسم'], ['me', 'مناسباتي']];
var EVCOL = { isl: '#2F8F83', mon: '#7C8FD0', nat: '#6AA84F', shop: '#E08A2E', fair: '#9B6BC3', me: '#D8B66A' };
var EVC = [
  ['muharram', 'رأس السنة الهجرية', 'crescent', 'isl', { t: 'h', m: 1, d: 1, fx: 'muharram' }, '1 محرم', 'muharram new year هجري'],
  ['ashura', 'عاشوراء', 'dua', 'isl', { t: 'h', m: 1, d: 10, fx: 'ashura' }, '10 محرم', 'ashura'],
  ['mawlid', 'المولد النبوي', 'book', 'isl', { t: 'h', m: 3, d: 12, fx: 'mawlid' }, '12 ربيع الأول', 'mawlid prophet birthday'],
  ['isra', 'الإسراء والمعراج', 'mosque', 'isl', { t: 'h', m: 7, d: 27, fx: 'isra' }, 'ليلة 27 رجب', 'isra miraj mi\'raj'],
  ['ramadan', 'بداية رمضان', 'crescent', 'isl', { t: 'h', m: 9, d: 1, fx: 'ramadan' }, '1 رمضان، وتتأكد مع رؤية الهلال', 'ramadan'],
  ['qadr', 'ليلة القدر', 'sparkle', 'isl', { t: 'h', m: 9, d: 26, fx: 'qadr' }, 'تبدأ مغرب هذا اليوم (ليلة 27 رمضان)', 'qadr laylat lailat'],
  ['fitr', 'عيد الفطر', 'party', 'isl', { t: 'h', m: 10, d: 1, fx: 'fitr' }, '1 شوال، ويتأكد مع رؤية الهلال', 'eid fitr'],
  ['arafah', 'يوم عرفة', 'mountain', 'isl', { t: 'h', m: 12, d: 9, fx: 'arafah' }, '9 ذو الحجة', 'arafat arafah'],
  ['adha', 'عيد الأضحى', 'sheep', 'isl', { t: 'h', m: 12, d: 10, fx: 'adha' }, '10 ذو الحجة، ويتأكد مع رؤية الهلال', 'eid adha'],
  ['m_rajab', 'شهر رجب', 'calendar', 'mon', { t: 'h', m: 7, span: 'm' }, 'من 1 رجب إلى نهايته', 'rajab'],
  ['m_shaban', 'شهر شعبان', 'calendar', 'mon', { t: 'h', m: 8, span: 'm' }, 'من 1 شعبان إلى نهايته، وبعده رمضان', 'shaban shaaban'],
  ['m_ramadan', 'شهر رمضان', 'crescent', 'mon', { t: 'h', m: 9, span: 'm', fx: 'ramadan' }, 'الشهر كامل، ويتأكد مع رؤية الهلال', 'ramadan month'],
  ['m_hajj', 'العشر الأوائل من ذي الحجة', 'kaaba', 'mon', { t: 'h', m: 12, span: [1, 10] }, 'من 1 إلى 10 ذو الحجة', 'hajj dhul hijjah'],
  ['m_muharram', 'شهر محرم', 'calendar', 'mon', { t: 'h', m: 1, span: 'm', fx: 'muharram' }, 'من 1 محرم إلى نهايته', 'muharram month'],
  ['founding', 'يوم التأسيس', 'fort', 'nat', { t: 'g', m: 2, d: 22 }, '22 فبراير', 'founding day'],
  ['flag', 'يوم العلم', 'flag', 'nat', { t: 'g', m: 3, d: 11 }, '11 مارس', 'flag day'],
  ['national', 'اليوم الوطني', 'flag', 'nat', { t: 'g', m: 9, d: 23 }, '23 سبتمبر', 'national day saudi'],
  ['blackfriday', 'الجمعة البيضاء', 'shop', 'shop', { t: 'r', r: 'bf' }, 'الجمعة بعد الخميس الرابع من نوفمبر', 'black friday white friday بلاك فرايداي'],
  ['cyber', 'الاثنين السيبراني', 'laptop', 'shop', { t: 'r', r: 'cm' }, 'الاثنين اللي بعد الجمعة البيضاء', 'cyber monday'],
  ['n1111', 'عروض 11.11', 'tag', 'shop', { t: 'g', m: 11, d: 11 }, '11 نوفمبر', 'singles day 11.11 11 11'],
  ['bookfair', 'معرض الرياض الدولي للكتاب', 'books', 'fair', { t: 'l', list: [{ s: '2026-12-10', e: '2026-12-19' }], q: 'معرض الرياض الدولي للكتاب' }, 'المواعيد تنعلن قبل المعرض بفترة قصيرة', 'book fair riyadh international كتاب'],
  ['riyadhseason', 'موسم الرياض', 'ferris', 'fair', { t: 'l', list: [{ s: '2026-10-21' }], q: 'موسم الرياض' }, 'تاريخ البداية فقط، والنهاية تتغير كل سنة', 'riyadh season موسم']
];
var EVCI = {};
EVC.forEach(function (a) { EVCI[a[0]] = { key: a[0], id: a[0], n: a[1], ic: a[2], cat: a[3], sp: a[4], note: a[5] || '', al: a[6] || '' }; });
var EVBASIC = ['ramadan', 'fitr', 'adha', 'founding', 'national', 'blackfriday', 'bookfair'];
var EVICONS = ['cake', 'gift', 'ring', 'grad', 'baby', 'plane', 'home', 'calendar'];
var EVICN = { cake: 'ميلاد', gift: 'هدية', ring: 'زواج أو خطوبة', grad: 'تخرّج', baby: 'مولود', plane: 'سفر', home: 'بيت', calendar: 'عام' };
var EVLEADS = [[60, 'شهرين'], [30, 'شهر'], [14, 'أسبوعين'], [7, 'أسبوع'], [3, '3 أيام'], [1, 'يوم'], [0, 'نفس اليوم']];

/* snapshot of Google's public holiday calendars (taken 3 Dec 2026): [key, date, tentative] */
var EVFX0 = /*FX0*/[['isra','2026-01-16',0],['ramadan','2026-02-18',0],['qadr','2026-03-15',0],['fitr','2026-03-20',0],['arafah','2026-05-26',0],['adha','2026-05-27',0],['muharram','2026-06-16',0],['ashura','2026-06-25',0],['mawlid','2026-08-25',0],['isra','2027-01-06',1],['ramadan','2027-02-08',1],['qadr','2027-03-05',0],['fitr','2027-03-10',1],['arafah','2027-05-15',1],['adha','2027-05-16',1],['adha','2027-05-17',1],['muharram','2027-06-06',1],['ashura','2027-06-15',1],['mawlid','2027-08-15',1],['isra','2027-12-26',1],['ramadan','2028-01-28',1],['qadr','2028-02-22',0],['fitr','2028-02-27',1],['arafah','2028-05-04',1],['adha','2028-05-05',1],['muharram','2028-05-25',1],['ashura','2028-06-03',1],['mawlid','2028-08-03',1],['isra','2028-12-14',1]];

/* Black Friday = Friday after the 4th Thursday of November; Cyber Monday = 3 days later */
var EVR = {
  bf: function (y) { var c = 0, d = 1; for (; ; d++) { if (new Date(Date.UTC(y, 10, d)).getUTCDay() === 4 && ++c === 4) break; } return evISO(y, 11, d + 1); },
  cm: function (y) { return evAdd(EVR.bf(y), 3); }
};

/* ---------- state ---------- */
var EVS = { y: 0, m: 0, sel: null, cat: 'all', q: '' };
var EVN = 'na';
var EVU = { busy: false, res: {}, before: null, silent: false, msg: '' };
var EVURL = {
  sa: 'https://calendar.google.com/calendar/ical/ar.saudiarabian%23holiday%40group.v.calendar.google.com/public/basic.ics',
  mu: 'https://calendar.google.com/calendar/ical/en.islamic%23holiday%40group.v.calendar.google.com/public/basic.ics'
};
var EVK = [
  [/ramadan\s+(starts|begins)/i, 'ramadan'], [/lailat|laylat/i, 'qadr'], [/eid al-?fitr/i, 'fitr'], [/arafat|arafah/i, 'arafah'],
  [/eid al-?adha/i, 'adha'], [/muharram|islamic new year|muslim new year/i, 'muharram'], [/ashura/i, 'ashura'],
  [/prophet.{0,3}s birthday|mawlid/i, 'mawlid'], [/isra/i, 'isra']
];

function EV() {
  var e = D.ev || (D.ev = {});
  e.f = e.f || {}; e.c = e.c || []; e.fx = e.fx || [];
  if (e.hr == null) e.hr = 9;
  return e;
}
function evInitView() { var t = evToday(); EVS.y = +t.slice(0, 4); EVS.m = +t.slice(5, 7); EVS.sel = null; }

/* ---------- occurrences ---------- */
function evFeedFor(key, calc) {
  var best = null, bd = 99;
  EV().fx.concat(EVFX0).forEach(function (f) {
    if (f[0] !== key) return;
    var d = Math.abs(evDiff(calc, f[1]));
    if (d <= 6 && d < bd) { bd = d; best = f; }
  });
  return best;
}

function evOccCat(it, from, to) {
  var id = it.id, sp = it.sp, f = EV().f[id] || {}, ov = f.ov || {}, out = [];
  var fy = +from.slice(0, 4), ty = +to.slice(0, 4);
  function push(s, e, tent, src, cid) {
    var o = { id: id, key: id, cid: cid, date: s, end: e || s, tent: !!tent, src: src };
    if (ov[cid]) {
      var len = evDiff(o.date, o.end);
      o.date = ov[cid]; o.end = evAdd(o.date, len); o.tent = false; o.src = 'man'; o.over = 1;
    }
    if (o.end >= from && o.date <= to) out.push(o);
  }
  if (sp.t === 'g') {
    for (var y = fy; y <= ty; y++) push(evISO(y, sp.m, sp.d), null, false, 'fixed', evISO(y, sp.m, sp.d));
  } else if (sp.t === 'r') {
    for (var y2 = fy; y2 <= ty; y2++) { var s2 = EVR[sp.r](y2); push(s2, null, false, 'fixed', s2); }
  } else if (sp.t === 'l') {
    var seen = {};
    sp.list.concat((f.add || []).map(function (a) { return { s: a.s, e: a.e, man: 1 }; })).forEach(function (a) {
      if (seen[a.s]) return; seen[a.s] = 1;
      var o = { id: id, key: id, cid: a.s, date: a.s, end: a.e || a.s, tent: !!a.tent, src: a.man ? 'man' : 'fixed' };
      if (a.man) o.over = 1;
      if (o.end >= from && o.date <= to) out.push(o);
    });
  } else if (sp.t === 'h') {
    var r = evHRange(from, to);
    for (var hy = r[0]; hy <= r[1]; hy++) {
      var s, e;
      if (sp.span === 'm') {
        s = evH2G(hy, sp.m, 1);
        var nx = evH2G(sp.m === 12 ? hy + 1 : hy, sp.m === 12 ? 1 : sp.m + 1, 1);
        e = nx ? evAdd(nx, -1) : null;
      } else if (sp.span) {
        s = evH2G(hy, sp.m, sp.span[0]); e = evH2G(hy, sp.m, sp.span[1]);
      } else { s = evH2G(hy, sp.m, sp.d); e = s; }
      if (!s || !e) continue;
      var cid = s, ds = s, de = e, tent = true, src = 'calc';
      if (sp.fx) {
        var fd = evFeedFor(sp.fx, s);
        if (fd) { var sh = evDiff(s, fd[1]); ds = fd[1]; de = evAdd(e, sh); tent = !!fd[2]; src = 'feed'; }
      }
      push(ds, de, tent, src, cid);
    }
  }
  return out;
}

function evOccCus(c, from, to) {
  var out = [], d0 = c.d;
  if (!d0) return out;
  function push(s) { if (s >= from && s <= to) out.push({ id: c.id, key: 'c:' + c.id, cid: s, date: s, end: s, tent: false, src: 'me', custom: 1 }); }
  var p = d0.split('-').map(Number);
  if (c.rep === 'w') {
    var s = d0;
    if (s < from) s = evAdd(d0, Math.ceil(evDiff(d0, from) / 7) * 7);
    for (; s <= to; s = evAdd(s, 7)) push(s);
  } else if (c.rep === 'm') {
    var t0 = Math.max(0, (+from.slice(0, 4) - p[0]) * 12 + (+from.slice(5, 7) - p[1]) - 1);
    for (var t = t0; t < t0 + 400; t++) {
      var mm = p[1] - 1 + t, y = p[0] + Math.floor(mm / 12), m = mm % 12 + 1;
      var s3 = evISO(y, m, Math.min(p[2], evDim(y, m)));
      if (s3 > to) break;
      if (s3 >= d0) push(s3);
    }
  } else if (c.rep === 'y') {
    for (var yy = Math.max(p[0], +from.slice(0, 4) - 1); yy <= +to.slice(0, 4); yy++) {
      var s4 = evISO(yy, p[1], Math.min(p[2], evDim(yy, p[1])));
      if (s4 >= d0) push(s4);
    }
  } else push(d0);
  return out;
}

function evMeta(key) {
  if (key.slice(0, 2) === 'c:') {
    var c = EV().c.filter(function (x) { return 'c:' + x.id === key; })[0];
    return c ? { key: key, id: c.id, n: c.n, ic: icFrom(c.ic), cat: 'me', custom: 1, c: c } : null;
  }
  return EVCI[key] || null;
}
function evKeys() { return EVC.map(function (a) { return a[0]; }).concat(EV().c.map(function (c) { return 'c:' + c.id; })); }
function evOccFor(key, from, to) {
  var m = evMeta(key);
  if (!m) return [];
  var r = m.custom ? evOccCus(m.c, from, to) : evOccCat(m, from, to);
  return r.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
}
function evOccAll(from, to) {
  var out = [];
  evKeys().forEach(function (k) { out = out.concat(evOccFor(k, from, to)); });
  return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (evMeta(a.key).n < evMeta(b.key).n ? -1 : 1); });
}
function evNext(key) {
  var t = evToday();
  return evOccFor(key, t, evAdd(t, 900))[0] || null;
}

/* ---------- following and alerts ---------- */
function evFol(key) {
  var m = evMeta(key);
  if (!m) return { on: 0, lead: [], t: 0 };
  if (m.custom) return { on: 1, lead: m.c.lead || [], t: m.c.t || 0 };
  var f = EV().f[key];
  return f && f.on ? { on: 1, lead: f.lead || [], t: f.t || 0 } : { on: 0, lead: (f && f.lead && f.lead.length) ? f.lead : [30], t: (f && f.t) || 0 };
}
function evLeadAt(n) { return n === 0 ? 'اليوم' : n === 1 ? 'بكرة' : n === 7 ? 'بعد أسبوع' : n === 14 ? 'بعد أسبوعين' : n === 30 ? 'بعد شهر' : n === 60 ? 'بعد شهرين' : n === 3 ? 'بعد 3 أيام' : 'بعد ' + n + ' يوم'; }
function evLeadName(n) { var r = EVLEADS.filter(function (x) { return x[0] === n; })[0]; return r ? r[1] : n + ' يوم'; }
function evLeadSum(l) { if (!l.length) return 'بدون تنبيه'; return 'ينبّه ' + l.slice().sort(function (a, b) { return b - a; }).map(function (n) { return n === 0 ? 'نفس اليوم' : 'قبلها بـ' + evLeadName(n); }).join('، '); }
function evDT(s, yr) { var d = new Date(evUTC(s)); return EVWD[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + AM[d.getUTCMonth()] + (yr ? ' ' + d.getUTCFullYear() : ''); }
function evDatesTxt(o) {
  var t = evDT(o.date, true);
  if (o.end > o.date) t += ' ← ' + evDT(o.end, true);
  return t;
}
function evWhen(o) {
  var t = evToday();
  if (o.end > o.date && t >= o.date && t <= o.end) return 'جارية الحين';
  var d = evDiff(t, o.date);
  if (d === 0) return 'اليوم';
  if (d === 1) return 'بكرة';
  if (d === 2) return 'بعد يومين';
  if (d > 2 && d <= 10) return 'بعد ' + d + ' أيام';
  if (d > 10 && d <= 60) return 'بعد ' + d + ' يوم';
  if (d > 60) return 'بعد ' + Math.round(d / 30.4) + ' شهر';
  if (d === -1) return 'أمس';
  return 'قبل ' + (-d) + ' يوم';
}
function evTag(o) {
  if (o.src === 'man') return '<span class="tag">تعديلك</span>';
  if (o.src === 'feed' && !o.tent) return '<span class="tag t0">مؤكد</span>';
  if (o.tent) return '<span class="tag t1">متوقع</span>';
  return '';
}
function evNum(n) { return (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function evReminderText(o, lead) {
  var m = evMeta(o.key), f = evFol(o.key), title = m.n + ' ' + evLeadAt(lead);
  var body = evDatesTxt(o), h = evHo(o);
  if (h) body += ' • ' + h;
  if (o.tent) body += ' (الموعد متوقع ويتأكد قريباً)';
  if (f.t > 0) body += ' • هدف الادخار ' + evNum(f.t) + ' ريال';
  return { title: title, body: body };
}
function evReminders() {
  var now = Date.now(), today = evToday(), to = evAdd(today, 400), hr = EV().hr, out = [];
  evOccAll(today, to).forEach(function (o) {
    var f = evFol(o.key);
    if (!f.on) return;
    f.lead.forEach(function (L) {
      var t = evLocalMs(evAdd(o.date, -L)) + hr * 36e5;
      if (t > now) { var x = evReminderText(o, L); out.push({ id: o.key + '|' + o.date + '|' + L, t: t, title: x.title, body: x.body }); }
    });
  });
  out.sort(function (a, b) { return a.t - b.t; });
  return out.slice(0, 1200);
}
function evSync() { if (!NAT.ok) return; try { NAT.sched(JSON.stringify(evReminders())); } catch (e) {} }
function evNextAlert(o) {
  var f = evFol(o.key), now = Date.now(), hr = EV().hr, best = null;
  f.lead.forEach(function (L) {
    var t = evLocalMs(evAdd(o.date, -L)) + hr * 36e5;
    if (t > now && (!best || t < best.t)) best = { t: t, L: L, day: evAdd(o.date, -L) };
  });
  return best;
}

/* ---------- savings for an event (spread over the pay periods before it) ---------- */
function evBlockOf(iso) {
  var p = payD(), a = iso.split('-').map(Number), by = a[0], bm = a[1];
  if (a[2] < p) { bm--; if (bm < 1) { bm = 12; by--; } }
  return [by, bm];
}
function evSavePlan(target, dateISO) {
  var cb = curBlock(), eb = evBlockOf(dateISO), n = (eb[0] - cb.y) * 12 + (eb[1] - cb.m) + 1;
  if (n < 1) n = 1;
  if (n > 36) n = 36;
  return { n: n, monthly: Math.ceil(target / n) };
}
function evAddSaving(key, name, target, dateISO) {
  var pl = evSavePlan(target, dateISO), cb = curBlock(), id = 'ev_' + key.replace(/[^a-z0-9_]/gi, '_');
  for (var i = 0; i < pl.n; i++) {
    var b = blk(cb.y, cb.m, i), y = b[0], m = b[1];
    newYear(y);
    var Y = D.yrs[y];
    if (!Y.items.some(function (t) { return t.id == id; })) Y.items.push({ id: id, n: 'ادخار: ' + name, c: 2, g: 'save' });
    var old = Y.m[m].v[id];
    Y.m[m].v[id] = [pl.monthly, old ? old[1] || 0 : 0];
  }
  return pl;
}

/* ---------- the occasion's box: money she puts aside for it, month by month, with no limit ----------
   The box itself (the numbers, the month chips, the amount editor, the lines it adds to the months) is in goals.js; it lives in D.ev.b[key]. */
function evBox(key) { var b = D.ev && D.ev.b; return b && typeof b === 'object' && Object.prototype.hasOwnProperty.call(b, key) ? b[key] : null; }
function evBoxBal(key) { return window.GB ? GB.bal(evBox(key)) : 0; }
/* the amount the occasion already asks for ("how much do you want to put aside"): shown beside the box, never a limit */
function evBoxTarget(key) { var m = evMeta(key); return m ? (m.custom ? (+m.c.t || 0) : (+(EV().f[key] || {}).t || 0)) : 0; }
function evBoxTag(key) { var b = evBoxBal(key); return b > 0 ? ' • ' + ic('box', 's') + ' ' + fm(b) : ''; }
function evBoxSection(key) { return window.gbBox ? '<label>صندوق تجميع (بدون حد)</label>' + gbBox('e:' + key) : ''; }
/* the card of the Occasions page: what is in all the boxes (only when some box holds money); a tap opens that occasion */
function evBoxCard() {
  var L = window.GB ? GB.occList(D).filter(function (x) { return evMeta(x.key); }) : [], t = 0;
  if (!L.length) return '';
  L.forEach(function (x) { t += x.bal; });
  return '<div class="card"><div class="mut">' + ic('box', 's') + ' في صناديق مناسباتك</div><div class="big">' + fm(t) + ' <small class="mut">ريال</small></div>' +
    L.slice(0, 5).map(function (x) {
      var m = evMeta(x.key);
      return '<button class="gb" data-ev-open="' + esc(x.key + '|') + '" style="text-align:start;display:block;padding:8px 0;border-bottom:1px solid var(--ln)"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>' + icx(m.ic, 's') + ' ' + esc(m.n) + '</b><b>' + fm(x.bal) + '</b></div></button>';
    }).join('') + (L.length > 5 ? '<div class="mut" style="margin-top:6px">و ' + (L.length - 5) + ' صناديق ثانية</div>' : '') + '</div>';
}

/* ---------- online update from Google's public holiday calendars ---------- */
function evFeedKey(n) {
  if (/holiday|day off/i.test(n)) return null;
  for (var i = 0; i < EVK.length; i++) if (EVK[i][0].test(n)) return EVK[i][1];
  return null;
}
function evParseIcs(t) {
  var out = [], parts = t.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT');
  parts.shift();
  parts.forEach(function (p) {
    var s = /SUMMARY[^:\n]*:(.*)/.exec(p), d = /DTSTART[^:\n]*:(\d{4})(\d{2})(\d{2})/.exec(p);
    if (!s || !d) return;
    var name = s[1].trim(), k = evFeedKey(name);
    if (!k) return;
    out.push([k, d[1] + '-' + d[2] + '-' + d[3], /tentative/i.test(name) ? 1 : 0]);
  });
  return out;
}
function evSnap() {
  var t = evToday(), r = {};
  evOccAll(t, evAdd(t, 800)).forEach(function (o) { if (!o.custom) r[o.key + '|' + o.cid] = o.date + (o.tent ? 't' : ''); });
  return r;
}
function evUpdate(silent) {
  if (!NAT.ok) { if (!silent) { EVU.msg = 'التحديث من الإنترنت يشتغل داخل تطبيق الأندرويد.'; evRedraw(); } return; }
  if (EVU.busy) return;
  EVU = { busy: true, res: {}, before: evSnap(), silent: !!silent, msg: '' };
  if (!silent) evRedraw();
  NAT.fetchText('sa', EVURL.sa);
  NAT.fetchText('mu', EVURL.mu);
  EVU.timer = setTimeout(evUpdDone, 40000);
}
window.__fetchDone = function (id, ok, text) {
  if (!EVU.busy) return;
  EVU.res[id] = ok ? text : null;
  if ('sa' in EVU.res && 'mu' in EVU.res) evUpdDone();
};
function evUpdDone() {
  if (!EVU.busy) return;
  clearTimeout(EVU.timer);
  var ents = [], okc = 0, seen = {}, floor = evAdd(evToday(), -400);
  Object.keys(EVU.res).forEach(function (k) {
    if (!EVU.res[k]) return;
    okc++;
    evParseIcs(EVU.res[k]).forEach(function (x) {
      var id = x.join('|');
      if (x[1] >= floor && !seen[id]) { seen[id] = 1; ents.push(x); }
    });
  });
  var silent = EVU.silent, before = EVU.before;
  EVU.busy = false; EVU.res = {};
  if (okc && ents.length) {
    var e = EV();
    e.fx = ents; e.fxts = Date.now();
    var after = evSnap(), ch = 0;
    Object.keys(after).forEach(function (k) { if (before[k] !== after[k]) ch++; });
    EVU.msg = ch ? 'تم التحديث، وتغيّر موعد ' + ch + ' ' + (ch > 2 && ch < 11 ? 'مناسبات' : 'مناسبة') + '.' : 'تم التحديث، والمواعيد نفسها بدون تغيير.';
    save(); evSync();
  } else if (!silent) {
    EVU.msg = 'تعذر الاتصال. تأكدي من الإنترنت وجربي مرة ثانية.';
  }
  if (typeof V !== 'undefined' && V === 'e') evRedraw();
}
function evAutoUpdate() {
  if (!NAT.ok) return;
  if (Date.now() - (EV().fxts || 0) < 7 * EVD) return;
  setTimeout(function () { evUpdate(true); }, 2500);
}

/* ---------- search ---------- */
function evNorm(s) {
  return String(s).toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
}
function evWebQ(q) { NAT.open('https://www.google.com/search?q=' + encodeURIComponent(q)); }
function evSearchQ(m) {
  if (m.sp && m.sp.q) {
    var last = m.sp.list.reduce(function (a, b) { return (b.e || b.s) > a ? (b.e || b.s) : a; }, '');
    var y = +evToday().slice(0, 4);
    if (last && last < evToday()) y = +last.slice(0, 4) + 1;
    return m.sp.q + ' ' + y + ' موعد';
  }
  return m.n + ' ' + evToday().slice(0, 4);
}

/* ---------- rendering ---------- */
function evHex(h, a) { var n = parseInt(h.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
function evChev(left) { return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (left ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7') + '"/></svg>'; }
function evHourTxt(h) { return h < 12 ? h + ' ص' : h === 12 ? '12 ظ' : (h - 12) + ' م'; }

function evNotifCard() {
  EVN = NAT.notif();
  if (!NAT.ok) return '<div class="card"><b>التنبيهات تشتغل داخل تطبيق الأندرويد</b><p class="mut">هنا تقدرين تجهزين المناسبات وتشوفينها.</p></div>';
  if (EVN === 'granted') return '';
  return '<div class="card" style="border-inline-start:4px solid #f5a623"><b><i class="ico">' + ic('bell') + '</i>فعّلي الإشعارات</b><p class="mut">بدونها ما يوصلك أي تنبيه قبل المناسبات.</p><div class="rw"><button class="bt" data-ev-perm="1">فعّلي الإشعارات</button></div></div>';
}

function evNextCard() {
  var t = evToday(), occ = evOccAll(t, evAdd(t, 400)).filter(function (o) { return evFol(o.key).on; });
  var seen = {}, list = [];
  occ.forEach(function (o) { if (!seen[o.key]) { seen[o.key] = 1; list.push(o); } });
  list = list.slice(0, 4);
  var h = '<div class="card"><h3>القادم عليك</h3>';
  if (!list.length) {
    h += '<p class="mut">ما تابعتي أي مناسبة بعد. اضغطي ' + ic('bell', 's') + ' جنب أي مناسبة تحت وراح ينبهك قبلها بشهر، وتقدرين تغيّرين المدة من داخلها.</p><div class="rw"><button class="bt" data-ev-basic="1">تابعي المناسبات الأساسية</button></div><p class="mut" style="margin-top:8px">الأساسية: رمضان، العيدين، يوم التأسيس، اليوم الوطني، الجمعة البيضاء، معرض الكتاب.</p>';
  } else {
    h += list.map(function (o) {
      var m = evMeta(o.key), na = evNextAlert(o);
      return '<button class="gb" data-ev-open="' + esc(o.key + '|' + o.cid) + '" style="text-align:start;display:block;padding:8px 0;border-bottom:1px solid var(--ln)"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>' + icx(m.ic, 's') + ' ' + esc(m.n) + '</b><b>' + evWhen(o) + '</b></div><div class="mut">' + evDT(o.date, false) + (evHo(o) ? ' • ' + evHo(o) : '') + ' ' + evTag(o) + '</div><div class="mut">' + (na ? 'أقرب تنبيه: ' + evDT(na.day, false) + ' (' + (na.L === 0 ? 'نفس اليوم' : 'قبلها بـ' + evLeadName(na.L)) + ')' : 'ما بقي تنبيه قبل هذا الموعد') + '</div></button>';
    }).join('');
  }
  return h + '</div>';
}

function evDayOcc(all, iso) { return all.filter(function (o) { return o.date <= iso && o.end >= iso; }); }

function evCalCard() {
  var y = EVS.y, m = EVS.m, first = evISO(y, m, 1), dim = evDim(y, m), lead = evDow(first);
  var gs = evAdd(first, -lead), cells = Math.ceil((lead + dim) / 7) * 7, ge = evAdd(gs, cells - 1);
  var all = evOccAll(gs, ge), today = evToday();
  var hs = evHj(first), he = evHj(evISO(y, m, dim));
  var hsub = hs && he ? (hs[1] === he[1] ? EVHM[hs[1] - 1] : EVHM[hs[1] - 1] + ' – ' + EVHM[he[1] - 1]) + ' ' + he[0] : '';
  var h = '<div class="card"><div class="evh"><button class="evn" data-ev-nav="-1" aria-label="الشهر السابق">' + evChev(false) + '</button><div style="flex:1;text-align:center"><b>' + AM[m - 1] + ' ' + y + '</b><small>' + hsub + '</small></div><button class="evn" data-ev-nav="1" aria-label="الشهر التالي">' + evChev(true) + '</button></div>';
  h += '<div class="evw" aria-hidden="true">' + ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div><div class="evg">';
  for (var i = 0; i < cells; i++) {
    var iso = evAdd(gs, i), p = iso.split('-'), hj = evHj(iso), os = evDayOcc(all, iso), other = +p[1] !== m;
    var span = os.filter(function (o) { return o.end > o.date; })[0];
    var dots = os.slice(0, 3).map(function (o) { return '<u class="' + (evFol(o.key).on ? 'f' : '') + '" style="--c:' + EVCOL[evMeta(o.key).cat] + '"></u>'; }).join('');
    var lab = +p[2] + ' ' + AM[+p[1] - 1] + (hj ? '، ' + hj[2] + ' ' + EVHM[hj[1] - 1] : '') + (os.length ? '، ' + os.length + ' مناسبة' : '');
    h += '<button class="evd' + (other ? ' ot' : '') + (iso === today ? ' td' : '') + (iso === EVS.sel ? ' sl' : '') + '" data-ev-day="' + iso + '" aria-label="' + esc(lab) + '"' + (span && iso !== EVS.sel ? ' style="background:' + evHex(EVCOL[evMeta(span.key).cat], 0.18) + '"' : '') + '><b>' + (+p[2]) + '</b><i>' + (hj ? hj[2] : '') + '</i><span class="ds">' + dots + '</span></button>';
  }
  h += '</div><div class="mut" style="margin-top:8px;display:flex;gap:12px;flex-wrap:wrap;align-items:center"><span><u class="lg"></u> مناسبة</span><span><u class="lg f"></u> تتابعينها</span><button class="gb" data-ev-nav="0" style="width:auto;margin-inline-start:auto;font-weight:700;color:var(--ac);min-height:36px">رجوع لليوم</button></div></div>';
  return h;
}

function evRow(o) {
  var m = evMeta(o.key), f = evFol(o.key), hj = evHo(o);
  var sub = evDT(o.date, false) + (o.end > o.date ? ' ← ' + evDT(o.end, false) : '') + (hj ? ' • ' + hj : '') + ' • ' + evWhen(o);
  var act = m.custom
    ? '<span class="evk" aria-hidden="true" style="display:grid;place-items:center;border-color:transparent">' + ((m.c.rep && m.c.rep !== '0') ? ic('repeat', 's') : '') + '</span>'
    : '<button class="evk' + (f.on ? ' on' : '') + '" data-ev-bell="' + esc(o.key) + '" aria-pressed="' + (f.on ? 'true' : 'false') + '" aria-label="' + (f.on ? 'إلغاء متابعة ' : 'متابعة ') + esc(m.n) + '">' + ic(f.on ? 'bell' : 'bell-off') + '</button>';
  return '<div class="evr"><button class="evb" data-ev-open="' + esc(o.key + '|' + o.cid) + '"><i class="evi" style="--c:' + EVCOL[m.cat] + '">' + icx(m.ic) + '</i><span style="min-width:0"><b>' + esc(m.n) + '</b><span class="mut" style="display:block">' + sub + ' ' + evTag(o) + evBoxTag(o.key) + '</span>' + (f.on ? '<span class="mut" style="display:block;color:var(--ac)">' + evLeadSum(f.lead) + '</span>' : '') + '</span></button>' + act + '</div>';
}

function evListCard() {
  var y = EVS.y, m = EVS.m, first = evISO(y, m, 1), last = evISO(y, m, evDim(y, m)), h, rows;
  if (EVS.sel) {
    rows = evOccAll(EVS.sel, EVS.sel);
    h = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3 style="margin:0">' + evDT(EVS.sel, true) + '</h3><button class="bt g" data-ev-clear="1" style="flex:none;padding:6px 12px;min-height:36px">كل الشهر</button></div>' + (evHtxt(EVS.sel) ? '<div class="mut" style="margin:2px 2px 8px">' + evHtxt(EVS.sel) + '</div>' : '');
  } else {
    rows = evOccAll(first, last);
    h = '<div class="card"><h3>مناسبات ' + AM[m - 1] + '</h3>';
  }
  h += rows.map(evRow).join('') || '<div class="mut">ما فيه مناسبات ' + (EVS.sel ? 'في هذا اليوم' : 'هذا الشهر') + '.</div>';
  if (EVS.sel) h += '<div class="rw"><button class="bt" data-ev-new="' + EVS.sel + '">+ أضيفي مناسبة في هذا اليوم</button></div>';
  return h + '</div>';
}

function evCatList() {
  var q = evNorm(EVS.q.trim()), items = evKeys().map(evMeta).filter(function (m) { return m; });
  if (EVS.cat !== 'all') items = items.filter(function (m) { return m.cat === EVS.cat; });
  if (q) items = items.filter(function (m) { return evNorm(m.n + ' ' + (m.al || '') + ' ' + (m.note || '')).indexOf(q) >= 0; });
  var h = '';
  if (EVS.cat !== 'all' && EVS.cat !== 'me' && items.length && !q) {
    var allOn = items.every(function (m) { return evFol(m.key).on; });
    if (!allOn) h += '<div class="rw" style="margin:0 0 10px"><button class="bt g" data-ev-all="' + EVS.cat + '">تابعي كل مناسبات هذا القسم</button></div>';
  }
  h += items.map(function (m) {
    var o = evNext(m.key), f = evFol(m.key);
    var sub = o ? evDT(o.date, true) + (o.end > o.date ? ' ← ' + evDT(o.end, false) : '') + ' • ' + evWhen(o) + ' ' + evTag(o) : 'الموعد القادم غير معلن بعد';
    var act = m.custom
      ? '<span class="evk" aria-hidden="true" style="display:grid;place-items:center;border-color:transparent">' + ((m.c.rep && m.c.rep !== '0') ? ic('repeat', 's') : '') + '</span>'
      : '<button class="evk' + (f.on ? ' on' : '') + '" data-ev-bell="' + esc(m.key) + '" aria-pressed="' + (f.on ? 'true' : 'false') + '" aria-label="' + (f.on ? 'إلغاء متابعة ' : 'متابعة ') + esc(m.n) + '">' + ic(f.on ? 'bell' : 'bell-off') + '</button>';
    return '<div class="evr"><button class="evb" data-ev-open="' + esc(m.key + '|' + (o ? o.cid : '')) + '"><i class="evi" style="--c:' + EVCOL[m.cat] + '">' + icx(m.ic) + '</i><span style="min-width:0"><b>' + esc(m.n) + '</b><span class="mut" style="display:block">' + sub + evBoxTag(m.key) + '</span>' + (f.on ? '<span class="mut" style="display:block;color:var(--ac)">' + evLeadSum(f.lead) + '</span>' : '') + '</span></button>' + act + '</div>';
  }).join('');
  if (!items.length) {
    h += '<div class="mut" style="margin-bottom:8px">' + (q ? 'ما لقيت «' + esc(EVS.q.trim()) + '» في القائمة.' : 'ما فيه مناسبات في هذا القسم بعد.') + '</div><div class="rw">' + (q ? '<button class="bt g" data-ev-web="' + esc(EVS.q.trim()) + '">ابحثي عنها في الإنترنت</button><button class="bt" data-ev-new="" data-ev-name="' + esc(EVS.q.trim()) + '">أضيفيها بنفسك</button>' : '<button class="bt" data-ev-new="">+ أضيفي مناسبة</button>') + '</div>';
  }
  return h;
}

function evCatalogCard() {
  return '<div class="card"><h3>اختاري المناسبات اللي تبين تنبيه لها</h3><input id="evq" type="search" placeholder="ابحثي: رمضان، الجمعة البيضاء، معرض…" value="' + esc(EVS.q) + '" aria-label="بحث في المناسبات" autocomplete="off"><div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">' + EVCAT.map(function (c) { return '<button class="bt evc ' + (EVS.cat === c[0] ? '' : 'g') + '" data-ev-cat="' + c[0] + '" aria-pressed="' + (EVS.cat === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div><div id="evcl">' + evCatList() + '</div></div>';
}

function evUpdateCard() {
  var e = EV(), last = e.fxts ? new Date(e.fxts).toLocaleDateString('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return '<div class="card"><h3>' + ic('refresh') + ' تحديث المواعيد</h3><p class="mut">رمضان والأعياد وعرفة والإسراء والمعراج تتحدث من تقويم قوقل للمناسبات الإسلامية والسعودية، نفس اللي تشوفينه في تقويمك. تظهر «متوقع» لين يتأكد الموعد بعد رؤية الهلال.</p>' +
    '<div class="ln"><span>آخر تحديث</span><b>' + (last || 'ما تم بعد') + '</b></div>' +
    (EVU.msg ? '<div class="pv">' + esc(EVU.msg) + '</div>' : '') +
    '<div class="rw"><button class="bt" data-ev-upd="1"' + (EVU.busy ? ' disabled style="opacity:.55"' : '') + '>' + (EVU.busy ? 'جاري التحديث…' : 'حدّثي المواعيد الحين') + '</button></div>' +
    '<p class="mut" style="margin-top:10px">معرض الكتاب وموسم الرياض ما لهم مصدر رسمي يتحدث لحاله: المواعيد الحالية من الإعلانات، ولما ينعلن موعد جديد افتحي المناسبة وحطي التاريخ أو اضغطي «ابحثي عن الموعد».</p></div>';
}

function evPage() {
  var a = $('app');
  a.classList.remove('noan');
  if (!EVS.y) evInitView();
  a.innerHTML = evNotifCard() + evNextCard() + evBoxCard() + evCalCard() + evListCard() + evCatalogCard() + evUpdateCard();
  evBindSearch();
}
function evRedraw() {
  var a = $('app'), y = window.scrollY;
  a.classList.add('noan');
  if (!EVS.y) evInitView();
  a.innerHTML = evNotifCard() + evNextCard() + evBoxCard() + evCalCard() + evListCard() + evCatalogCard() + evUpdateCard();
  evBindSearch();
  window.scrollTo(0, y);
}
function evBindSearch() {
  var q = $('evq');
  if (q) q.oninput = function () { EVS.q = q.value; $('evcl').innerHTML = evCatList(); };
}

/* ---------- sheets ---------- */
function evChips(sel) {
  return '<div style="display:flex;flex-wrap:wrap;gap:6px" id="evlc">' + EVLEADS.map(function (l) { var on = sel.indexOf(l[0]) >= 0; return '<button class="bt evc ' + (on ? '' : 'g') + '" data-ev-lead="' + l[0] + '" aria-pressed="' + on + '">' + (l[0] === 0 ? 'نفس اليوم' : 'قبلها بـ' + l[1]) + '</button>'; }).join('') + '</div>';
}
function evBindChips(sel) {
  var box = $('evlc');
  if (!box) return;
  box.querySelectorAll('[data-ev-lead]').forEach(function (b) {
    b.onclick = function (e) {
      e.stopPropagation();
      var n = +b.dataset.evLead, i = sel.indexOf(n);
      if (i >= 0) sel.splice(i, 1); else sel.push(n);
      b.classList.toggle('g', sel.indexOf(n) < 0);
      b.setAttribute('aria-pressed', sel.indexOf(n) >= 0);
      var w = $('evlw');
      if (w) w.textContent = evPassedNote(sel, $('evsh').dataset.d);
    };
  });
}
function evPassedNote(sel, date) {
  if (!date) return '';
  var t = evToday(), gone = sel.filter(function (L) { return evAdd(date, -L) < t; });
  if (!gone.length) return '';
  return 'الموعد أقرب من ' + gone.map(function (L) { return L === 0 ? 'نفس اليوم' : evLeadName(L); }).join(' و') + '، فهذا التنبيه ما بيوصلك هالمرة وبيشتغل مع الموعد اللي بعده.';
}

function evSheet(key, cid) {
  var m = evMeta(key);
  if (!m) return;
  if (m.custom) { evCustomSheet(m.c.id); return; }
  var f0 = EV().f[key] || {}, o = null;
  var t = evToday();
  if (cid) o = evOccFor(key, evAdd(t, -400), evAdd(t, 900)).filter(function (x) { return x.cid === cid; })[0] || null;
  if (!o) o = evNext(key);
  var st = { on: !!f0.on, lead: (f0.lead && f0.lead.length ? f0.lead : [30]).slice(), t: f0.t || 0 };
  var isList = m.sp.t === 'l', cat = EVCAT.filter(function (c) { return c[0] === m.cat; })[0][1];
  var hj = o ? evHo(o) : '';
  var dateBlock = o
    ? '<div class="pv"><b>' + evDatesTxt(o) + '</b><br>' + (hj ? hj + ' • ' : '') + evWhen(o) + ' ' + evTag(o) + (m.note ? '<br><span class="mut">' + esc(m.note) + '</span>' : '') + '</div>'
    : '<div class="pv bad">الموعد القادم غير معلن بعد.' + (m.note ? '<br><span class="mut">' + esc(m.note) + '</span>' : '') + '</div>';
  var dateInput = isList
    ? '<label>حطي موعد جديد (من)</label><input id="evd1" type="date" value="' + esc((f0.add && f0.add[0] && f0.add[0].s) || '') + '"><label>إلى (اختياري)</label><input id="evd2" type="date" value="' + esc((f0.add && f0.add[0] && f0.add[0].e) || '') + '">'
    : (o ? '<label>تغيير الموعد (لو يختلف عن اللي تعرفينه)</label><input id="evd1" type="date" value="' + o.date + '">' + (o.over ? '<div class="rw" style="margin-top:6px"><button class="bt g" id="evrs">رجّعي الموعد التلقائي</button></div>' : '') : '');
  $('shb').innerHTML = '<h3>' + icx(m.ic) + ' ' + esc(m.n) + '</h3><div class="mut">' + cat + '</div>' + dateBlock +
    '<div class="rw"><button class="bt ' + (st.on ? '' : 'g') + '" id="evf" aria-pressed="' + st.on + '">' + (st.on ? ic('bell') + ' أتابعها' : ic('bell-off') + ' ما أتابعها') + '</button></div>' +
    '<label>ذكّريني</label>' + evChips(st.lead) + '<div class="mut" id="evlw" style="margin-top:6px"></div>' + dateInput +
    '<label>أبي أدخر لها (ريال، اختياري)</label><input id="evt" type="number" inputmode="decimal" min="0" value="' + (st.t || '') + '"><div class="pv" id="evpv" style="display:none"></div><div class="rw" id="evsvw" style="display:none"><button class="bt g" id="evsv">ضيفيه كبند ادخار في الميزانية</button></div>' +
    evBoxSection(key) +
    (isList || m.cat === 'fair' ? '<div class="rw"><button class="bt g" id="evsr">ابحثي عن الموعد في الإنترنت</button></div>' : '') +
    '<div class="rw"><button class="bt" id="evok">حفظ</button><button class="bt g" id="evcl2">إغلاق</button></div><div id="evsh" data-d="' + (o ? o.date : '') + '" hidden></div>';
  openSh();
  evBindChips(st.lead);
  $('evlw').textContent = evPassedNote(st.lead, o ? o.date : '');
  var date = o ? o.date : '';
  function pv() {
    var tg = +$('evt').value || 0, box = $('evpv'), w = $('evsvw');
    if (tg > 0 && date && date >= evToday()) {
      var pl = evSavePlan(tg, date);
      box.style.display = 'block'; w.style.display = 'flex';
      box.textContent = 'لو ادخرتي ' + fm(pl.monthly) + ' ريال كل شهر لمدة ' + pl.n + (pl.n > 10 ? ' شهر' : pl.n === 1 ? ' شهر' : ' أشهر') + ' توصلين ' + fm(tg) + ' ريال قبل الموعد.' + (f0.sv ? ' (مضاف للميزانية: ' + fm(f0.sv.monthly) + ' شهرياً)' : '');
    } else { box.style.display = 'none'; w.style.display = 'none'; }
  }
  $('evt').oninput = pv; pv();
  $('evf').onclick = function () {
    st.on = !st.on;
    this.classList.toggle('g', !st.on);
    this.setAttribute('aria-pressed', st.on);
    this.innerHTML = st.on ? ic('bell') + ' أتابعها' : ic('bell-off') + ' ما أتابعها';
    if (st.on && !st.lead.length) { st.lead.push(30); evBindChips(st.lead); $('evlc').querySelector('[data-ev-lead="30"]').classList.remove('g'); }
  };
  function commit() {
    var e = EV(), f = e.f[key] || (e.f[key] = {});
    f.on = st.on ? 1 : 0; f.lead = st.lead.slice().sort(function (a, b) { return b - a; }); f.t = +$('evt').value || 0;
    if (isList) {
      var s1 = $('evd1').value, s2 = $('evd2').value;
      if (s1) { f.add = [{ s: s1, e: (s2 && s2 > s1) ? s2 : '' }]; }
    } else if (o && $('evd1') && $('evd1').value && $('evd1').value !== o.date) {
      f.ov = f.ov || {}; f.ov[o.cid] = $('evd1').value;
    }
    return f;
  }
  $('evok').onclick = function () { commit(); save(); evSync(); closeSh(); evRedraw(); };
  $('evcl2').onclick = closeSh;
  if ($('evrs')) $('evrs').onclick = function () { var f = EV().f[key]; if (f && f.ov) delete f.ov[o.cid]; save(); evSync(); closeSh(); evRedraw(); };
  if ($('evsr')) $('evsr').onclick = function () { evWebQ(evSearchQ(m)); };
  $('evsv').onclick = function () {
    var f = commit(), tg = f.t, dt = $('evd1') && !isList && $('evd1').value ? $('evd1').value : date;
    if (!(tg > 0) || !dt || dt < evToday()) return;
    var pl = evAddSaving(key, m.n, tg, dt);
    f.sv = { id: 'ev_' + key, monthly: pl.monthly, n: pl.n };
    save(); evSync(); closeSh(); render(); NAT.toast('انضاف بند ادخار ' + pl.monthly + ' ريال شهرياً');
  };
}

function evCustomSheet(id, pre) {
  var e = EV(), c = id ? e.c.filter(function (x) { return x.id === id; })[0] : null, add = !c;
  pre = pre || {};
  var st = c ? { lead: (c.lead || []).slice() } : { lead: [7, 0] }, icn = c ? icFrom(c.ic) : 'cake';
  var d0 = c ? c.d : (pre.date || evToday()), rep = c ? (c.rep || '0') : 'y';
  var nx = c ? evNext('c:' + c.id) : null;
  $('shb').innerHTML = '<h3>' + (add ? 'مناسبة جديدة' : 'تعديل المناسبة') + '</h3>' +
    '<label>الاسم</label><input id="evn" value="' + esc(c ? c.n : (pre.name || '')) + '" placeholder="مثلاً: ميلاد سارة">' +
    '<label>التاريخ</label><input id="evdt" type="date" value="' + esc(d0) + '">' +
    '<label>تتكرر؟</label><select id="evrp"><option value="0"' + (rep === '0' ? ' selected' : '') + '>لا، مرة وحدة</option><option value="w"' + (rep === 'w' ? ' selected' : '') + '>كل أسبوع</option><option value="m"' + (rep === 'm' ? ' selected' : '') + '>كل شهر</option><option value="y"' + (rep === 'y' ? ' selected' : '') + '>كل سنة</option></select>' +
    '<div class="mut" id="evrn" style="margin-top:4px"></div>' +
    '<label>ذكّريني</label>' + evChips(st.lead) + '<div class="mut" id="evlw" style="margin-top:6px"></div>' +
    '<label>الرمز</label><div style="display:flex;flex-wrap:wrap;gap:6px" id="evic">' + EVICONS.map(function (x) { return '<button class="bt evc ' + (x === icn ? '' : 'g') + '" data-ev-ic="' + x + '" aria-pressed="' + (x === icn) + '" aria-label="' + EVICN[x] + '" style="font-size:18px">' + ic(x) + '</button>'; }).join('') + '</div>' +
    '<label>مبلغ الهدية أو المصروف (ريال، اختياري)</label><input id="evt" type="number" inputmode="decimal" min="0" value="' + ((c && c.t) || '') + '">' +
    '<div class="pv" id="evpv" style="display:none"></div><div class="rw" id="evsvw" style="display:none"><button class="bt g" id="evsv">ضيفيه كبند ادخار في الميزانية</button></div>' +
    (add ? '<div class="mut" style="margin-top:10px">' + ic('box', 's') + ' بعد ما تحفظين المناسبة تقدرين تجمعين لها في صندوق بدون حد.</div>' : evBoxSection('c:' + c.id)) +
    '<label>ملاحظة (اختياري)</label><input id="evnt" value="' + esc((c && c.note) || '') + '">' +
    '<div class="rw"><button class="bt" id="evok">حفظ</button>' + (add ? '' : '<button class="bt d" id="evdel">حذف</button>') + '<button class="bt g" id="evcl2">إلغاء</button></div><div class="mut" id="evdn" style="margin-top:6px" aria-live="polite"></div><div id="evsh" data-d="' + esc(nx ? nx.date : d0) + '" hidden></div>';
  openSh();
  evBindChips(st.lead);
  $('evic').querySelectorAll('[data-ev-ic]').forEach(function (b) {
    b.onclick = function (ev) {
      ev.stopPropagation(); icn = b.dataset.evIc;
      $('evic').querySelectorAll('[data-ev-ic]').forEach(function (x) { x.classList.toggle('g', x !== b); x.setAttribute('aria-pressed', x === b); });
    };
  });
  function nextDate() {
    var tmp = { id: 'tmp', d: $('evdt').value, rep: $('evrp').value }, t = evToday();
    if (!tmp.d) return '';
    var r = evOccCus(tmp, t, evAdd(t, 800))[0];
    return r ? r.date : '';
  }
  function info() {
    var d = $('evdt').value, rp = $('evrp').value, n = nextDate(), rn = $('evrn');
    var rtxt = { '0': '', w: 'تتكرر كل أسبوع في نفس اليوم.', m: 'تتكرر كل شهر في نفس اليوم من الشهر.', y: 'تتكرر كل سنة في نفس التاريخ.' }[rp];
    rn.textContent = (rtxt || '') + (n ? ' القادمة: ' + evDT(n, true) + '.' : (d ? ' ما بقي موعد قادم.' : ''));
    $('evsh').dataset.d = n || d;
    $('evlw').textContent = evPassedNote(st.lead, n || '');
    var tg = +$('evt').value || 0, box = $('evpv'), w = $('evsvw');
    if (tg > 0 && n) {
      var pl = evSavePlan(tg, n);
      box.style.display = 'block'; w.style.display = 'flex';
      box.textContent = 'لو ادخرتي ' + fm(pl.monthly) + ' ريال كل شهر لمدة ' + pl.n + (pl.n > 10 || pl.n === 1 ? ' شهر' : ' أشهر') + ' توصلين ' + fm(tg) + ' ريال قبل القادمة.';
    } else { box.style.display = 'none'; w.style.display = 'none'; }
  }
  ['evdt', 'evrp', 'evt'].forEach(function (k) { $(k).oninput = info; $(k).onchange = info; });
  info();
  function read() {
    var d = $('evdt').value;
    if (!d) { $('evrn').textContent = 'اختاري التاريخ أول.'; $('evdt').focus(); return null; }
    return { id: c ? c.id : 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n: $('evn').value.trim() || 'مناسبة', d: d, rep: $('evrp').value, lead: st.lead.slice().sort(function (a, b) { return b - a; }), ic: icn, t: +$('evt').value || 0, note: $('evnt').value.trim(), sv: c ? c.sv : undefined };
  }
  $('evok').onclick = function () {
    var o = read(); if (!o) return;
    if (c) e.c[e.c.indexOf(c)] = o; else e.c.push(o);
    if (add) { EVS.y = +o.d.slice(0, 4); EVS.m = +o.d.slice(5, 7); EVS.sel = null; }
    save(); evSync(); closeSh(); if (V === 'e') evRedraw(); else render();
  };
  $('evcl2').onclick = closeSh;
  if (!add) $('evdel').onclick = function () {
    if (!this.dataset.s) {
      this.dataset.s = 1; this.textContent = 'تأكيد الحذف';
      if (evBoxBal('c:' + c.id) > 0) $('evdn').textContent = 'المبالغ اللي دخلت صندوقها تبقى في أشهرها كبنود عادية، وما يتغير شي في ميزانية أي شهر.';
      return;
    }
    if (window.GB) { GB.settle(D, 'e:c:' + c.id); if (D.ev && D.ev.b) delete D.ev.b['c:' + c.id]; }
    e.c.splice(e.c.indexOf(c), 1); save(); evSync(); closeSh(); evRedraw();
  };
  $('evsv').onclick = function () {
    var o = read(), n = nextDate(); if (!o || !(o.t > 0) || !n) return;
    if (c) e.c[e.c.indexOf(c)] = o; else { e.c.push(o); c = o; add = false; }
    var pl = evAddSaving('c:' + o.id, o.n, o.t, n);
    o.sv = { id: 'ev_c_' + o.id, monthly: pl.monthly, n: pl.n };
    save(); evSync(); closeSh(); render(); NAT.toast('انضاف بند ادخار ' + pl.monthly + ' ريال شهرياً');
  };
}
function evNewSheet(date, name) { evCustomSheet(null, { date: date || EVS.sel || evToday(), name: name || '' }); }

/* ---------- settings block + backup import ---------- */
function evSettingsHtml() {
  var e = EV(), st = NAT.notif(), hrs = '';
  for (var h = 6; h <= 22; h++) hrs += '<option value="' + h + '"' + (h === e.hr ? ' selected' : '') + '>' + evHourTxt(h) + '</option>';
  var stTxt = !NAT.ok ? 'التنبيهات تشتغل داخل تطبيق الأندرويد.' : st === 'granted' ? 'الإشعارات شغّالة ' + ic('check', 's') : 'الإشعارات مقفلة، فعّليها عشان توصلك التنبيهات.';
  return '<h3 style="margin-top:14px">' + ic('bell') + ' تنبيهات المناسبات</h3><label>وقت وصول التنبيه</label><select id="evhr">' + hrs + '</select><div class="mut" id="evns" style="margin-top:6px">' + stTxt + '</div><div class="rw"><button class="bt g" id="evtst">اختبري التنبيه الحين</button>' + (NAT.ok && st !== 'granted' ? '<button class="bt g" id="evperm">فعّلي الإشعارات</button>' : '') + '</div><p class="mut">لو ما وصلك التنبيه: افتحي إعدادات الجوال وخلّي «فيّاض» بدون قيود على البطارية، لأن بعض الجوالات توقف التنبيهات عن التطبيقات المقفلة.</p>';
}
function evWireSettings() {
  var hr = $('evhr');
  if (hr) hr.onchange = function () { EV().hr = +hr.value; save(); evSync(); };
  var t = $('evtst');
  if (t) t.onclick = function () { if (!NAT.ok) { $('evns').textContent = 'الاختبار يشتغل داخل التطبيق.'; return; } NAT.test(); };
  var p = $('evperm');
  if (p) p.onclick = function () { NAT.askNotif(); };
}
var EVPEND = null;
function evImportPick() {
  var st = $('cst');
  NAT.pick(function (t) {
    if (t == null) { st.textContent = 'ما انقرى الملف.'; return; }
    try {
      var chk = SAFE.parseBackup(t);   // safety.js: no prototype keys, the shape the page relies on, size limits, saved links cleaned
      if (!chk.ok) throw 0;
      var o = chk.state;
      EVPEND = o;
      st.textContent = 'النسخة جاهزة. الاستيراد يستبدل كل بياناتك الحالية.';
      $('cokw').innerHTML = '<button class="bt d" id="cok">تأكيد الاستيراد</button><button class="bt g" id="cno">إلغاء</button>';
      $('cok').onclick = function () { applyState(EVPEND); EVPEND = null; CS = 'تم استيراد النسخة'; evSync(); render(); };
      $('cno').onclick = function () { EVPEND = null; $('cokw').innerHTML = ''; st.textContent = ''; };
    } catch (e) { st.textContent = 'الملف ما هو نسخة صالحة من التطبيق.'; }
  });
}

/* ---------- clicks ---------- */
document.addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b || b.disabled) return;
  var d = b.dataset;
  if (d.evNav !== undefined) {
    var n = +d.evNav;
    if (n === 0) { evInitView(); }
    else { EVS.m += n; if (EVS.m < 1) { EVS.m = 12; EVS.y--; } if (EVS.m > 12) { EVS.m = 1; EVS.y++; } EVS.sel = null; }
    evRedraw();
  } else if (d.evDay) {
    EVS.sel = EVS.sel === d.evDay ? null : d.evDay;
    var p = d.evDay.split('-'); EVS.y = +p[0]; EVS.m = +p[1];
    evRedraw();
  } else if (d.evClear !== undefined) { EVS.sel = null; evRedraw(); }
  else if (d.evOpen) { var q = d.evOpen.split('|'); evSheet(q[0], q[1]); }
  else if (d.evBell) {
    var k = d.evBell, f = EV().f[k] || (EV().f[k] = {});
    f.on = f.on ? 0 : 1;
    if (f.on && !(f.lead && f.lead.length)) f.lead = [30];
    save(); evSync(); evRedraw();
    if (f.on) { var o = evNext(k); NAT.toast((evMeta(k).n) + ': ' + evLeadSum(f.lead)); if (o && evNextAlert(o) === null) NAT.toast('الموعد أقرب من التنبيه، افتحي المناسبة وغيّري المدة'); }
  } else if (d.evCat) { EVS.cat = d.evCat; evRedraw(); }
  else if (d.evAll) {
    EVC.forEach(function (a) { if (a[3] === d.evAll) { var f = EV().f[a[0]] || (EV().f[a[0]] = {}); if (!f.on) { f.on = 1; if (!(f.lead && f.lead.length)) f.lead = [30]; } } });
    save(); evSync(); evRedraw();
  } else if (d.evBasic !== undefined) {
    EVBASIC.forEach(function (k) { var f = EV().f[k] || (EV().f[k] = {}); f.on = 1; if (!(f.lead && f.lead.length)) f.lead = [30]; });
    save(); evSync(); evRedraw();
  } else if (d.evNew !== undefined) { evNewSheet(d.evNew, d.evName); }
  else if (d.evWeb) { evWebQ(d.evWeb + ' موعد'); }
  else if (d.evUpd !== undefined) { evUpdate(false); }
  else if (d.evPerm !== undefined) { NAT.askNotif(); }
});

/* ---------- app hooks ---------- */
window.__notifChanged = function () { EVN = NAT.notif(); if (typeof V !== 'undefined' && (V === 'e' || V === 'g')) render(); };
window.__resumed = function () {
  if (typeof D === 'undefined') return;
  if (typeof fxResumed === 'function') fxResumed();
  evSync(); evAutoUpdate();
  if (typeof V !== 'undefined' && V === 'e' && !$('sh').classList.contains('on')) evRedraw();
};
window.spBack = function () {
  if ($('lk') && $('lk').style.display === 'flex') return false;
  if ($('sh').classList.contains('on')) { closeSh(); return true; }
  if (V !== 'm') { go('m', curBlock().m); return true; }
  return false;
};
function evInit() { EV(); evInitView(); evSync(); evAutoUpdate(); }

/* first-run guidance shown on the month page while the database is still empty */
function evEmptyHtml() {
  return '<div class="card"><h3>' + ic('sparkle') + ' ابدئي من الصفر</h3><p class="mut">كل شي فاضي ومحفوظ على جوالك بس. السنة تبدأ لحالها، وراتبك وثوابتك ينضافون لكل شهر تلقائياً.</p><div class="rw"><button class="bt" data-go="f">1. حطي راتبك وثوابتك</button></div><div class="rw"><button class="bt g" data-add="1">2. أضيفي بند لهذا الشهر</button></div></div>';
}
