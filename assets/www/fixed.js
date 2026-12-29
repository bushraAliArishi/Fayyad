/* fixed.js: years that start by themselves, salary and prices with a "from which month" history,
   and the Fixed (الثوابت) page. Loaded before the main script; everything here runs after the page's
   globals (D, S, M, AM, $, esc, fm, save, render, curBlock, openSh, closeSh, newYear, rows, CATS, GR) exist.

   Data added to the database object D:
     D.fxs = [{f, a}]            salary history, f = month key, a = amount, sorted by f
     D.fxt = {itemId: [{f, a}]}  amount history per item; a === null means "stopped from this month"
   A month key is year*12 + (block-1). A block is the app's "month": the salary paid on day D.pay opens it. Its name (covName) is the month it mostly
   covers: the next month when D.pay is 16 or later, the same month when D.pay is 1 to 15 (covYear gives the year of that name).
   Months filled from a history carry S.m[b].au[id] = 1. A month she edited herself has no mark and is never overwritten. */

function fxId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function fxK(y, b) { return y * 12 + b - 1; }
function fxYB(k) { return [Math.floor(k / 12), k % 12 + 1]; }
function fxLabel(k) { var a = fxYB(k); return covName(a[1]) + ' ' + covYear(a[0], a[1]); }
function fxLabelP(k) { var a = fxYB(k); return fxLabel(k) + ' (راتب ' + AM[a[1] - 1] + ')'; }
function fxNow() { var c = curBlock(); return fxK(c.y, c.m); }
function fxSY() { return (typeof S !== 'undefined' && S && S.y) || D.cur; }

/* ---------- closed months ----------
   Every month before the current pay period is closed: its entries can't be edited or deleted.
   A new entry can still be added to it (it is saved as paid, and is closed from then on). */
function fxLocked(y, b) { return fxK(y, b) < fxNow(); }
function fxLockedM() { return typeof V !== 'undefined' && V === 'm' && fxLocked(fxSY(), M); }
var FXMSG = 'هذا الشهر مقفل: ما يتعدل ولا ينحذف منه شي. تقدرين تضيفين بند جديد بزر +';
/* toasts stack: the newest sits in front, the ones before it peek out behind (at most three). #fxt is the stack, .fxm a message. */
function fxToast(t, icon) {
  var host = document.getElementById('fxt'), tp = document.getElementById('sh') && document.getElementById('sh').classList.contains('on');
  if (!host) { host = document.createElement('div'); host.id = 'fxt'; host.setAttribute('role', 'status'); document.body.appendChild(host); }
  host.className = 'fxt' + (tp ? ' tp' : '');
  var last = host.lastChild;
  if (last && last.textContent === t && !last.classList.contains('out')) {
    /* the same message again (a repeated tap): keep one and nudge it */
    clearTimeout(last._t); last.classList.remove('nd'); void last.offsetWidth; last.classList.add('nd');
    last._t = setTimeout(function () { fxGone(last); }, 3800);
    return;
  }
  var e = document.createElement('div');
  e.className = 'fxm';
  if (icon && typeof ic === 'function') e.innerHTML = ic(icon);
  var tx = document.createElement('span'); tx.textContent = t; e.appendChild(tx);
  host.appendChild(e);
  while (host.children.length > 3) host.removeChild(host.firstChild);
  fxStack(host);
  e._t = setTimeout(function () { fxGone(e); }, 3800);
}
function fxStack(host) {
  var n = host.children.length;
  Array.prototype.forEach.call(host.children, function (m, i) { m.style.setProperty('--n', n - 1 - i); });
}
function fxGone(e) {
  if (!e.parentNode) return;
  e.classList.add('out');
  setTimeout(function () {
    var h = e.parentNode;
    if (!h) return;
    h.removeChild(e);
    if (!h.children.length) h.remove(); else fxStack(h);
  }, 240);
}
/* returns true when the tap was on an edit control of a closed month (the tap is then swallowed) */
function fxGuard(b) {
  var d = b.dataset;
  if (!(d.t || d.e || d['in'] || d.cr || d.uc)) return false;
  if (!fxLockedM()) return false;
  fxToast(FXMSG, 'lock');
  return true;
}
function fxLockWrap(h) {
  var lk = fxLockedM();
  $('app').classList.toggle('lkm', lk);
  if (!lk) return h + (typeof clCardHtml === 'function' ? clCardHtml() : '');
  return '<div class="card" style="border-inline-start:4px solid var(--ac2)"><b>' + ic('lock') + ' ' + covName(M) + ' مقفل</b><div class="mut" style="margin-top:4px">ما تقدرين تعدلين أو تحذفين شي فيه. تقدرين تضيفين بند جديد بزر +، ويتسجّل كمدفوع.</div></div>' + h;
}
function fxModeHtml() {
  if (fxLockedM()) return '<label>يظهر في</label><select id="f4"><option value="0">هذا الشهر فقط</option></select><div class="mut" style="margin-top:4px">' + ic('lock', 's') + ' الشهر مقفل: يتسجّل البند فيه كمدفوع، وبعدها ما يتعدل ولا ينحذف.</div>';
  return '<label>يظهر في</label><select id="f4"><option value="1">كل شهر من هذا الشهر (ينضاف لحاله)</option><option value="2">ثابت شهري (يظهر في صفحة الثوابت)</option><option value="0">هذا الشهر فقط</option></select>';
}
function fxTl() { return D.fxt || (D.fxt = {}); }
function fxSl() { return D.fxs || (D.fxs = []); }
function fxAt(list, k) { var r = null; for (var i = 0; i < list.length; i++) { if (list[i].f <= k) r = list[i]; } return r; }
function fxAmt(id, k) { var h = fxTl()[id]; if (!h) return undefined; var e = fxAt(h, k); return e ? e.a : null; }
function fxSalAt(k) { var l = fxSl(); if (!l.length) return null; var e = fxAt(l, k); return e ? e.a : 0; }
function fxUpsert(list, f, a) {
  var e = null;
  for (var i = 0; i < list.length; i++) { if (list[i].f === f) e = list[i]; }
  if (e) e.a = a; else list.push({ f: f, a: a });
  list.sort(function (x, y) { return x.f - y.f; });
}
function salDef(m) { var t = fxSalAt(fxK(fxSY(), m)); return t == null ? S.s : t; }
function fxYS(y) { var t = fxSalAt(fxK(y, 12)); return t == null ? ((D.yrs[y] && D.yrs[y].s) || 0) : t; }

/* write each item's amount into the months it covers; skip months she changed or already paid */
function fxApply() {
  var tl = fxTl(), any = false, now = fxNow();
  if (!Object.keys(tl).length) return false;
  Object.keys(D.yrs).forEach(function (ys) {
    var y = +ys, Y = D.yrs[y];
    Y.items.forEach(function (it) {
      if (!tl[it.id]) return;
      for (var b = 1; b <= 12; b++) {
        if (fxK(y, b) < now) continue; /* closed months are never touched */
        var d = Y.m[b], a = fxAmt(it.id, fxK(y, b)), cell = d.v[it.id], auto = d.au && d.au[it.id];
        if (cell && !auto) continue;
        if (cell && cell[1]) continue;
        if (a == null) {
          if (cell) { delete d.v[it.id]; any = true; }
          if (d.au) delete d.au[it.id];
          continue;
        }
        if (!cell || cell[0] !== a) { d.v[it.id] = [a, 0]; any = true; }
        if (!d.au) d.au = {};
        if (!d.au[it.id]) { d.au[it.id] = 1; any = true; }
      }
    });
  });
  return any;
}

/* years: all years from the first one to the current one exist; next year appears from October */
function fxBoot() {
  D.fxt = D.fxt || {}; D.fxs = D.fxs || [];
  var ks = Object.keys(D.yrs).map(Number);
  ks.forEach(function (y) { D.yrs[y].y = y; });
  var cb = curBlock(), first = Math.min.apply(null, ks);
  var last = Math.max(Math.max.apply(null, ks), cb.y + (cb.m >= 10 ? 1 : 0));
  if (cb.y >= first) {
    for (var y = first; y <= last; y++) { if (!D.yrs[y]) newYear(y); }
    D.cur = cb.y; S = D.yrs[cb.y];
  }
  if (window.DB && typeof DB.migrate === 'function') DB.migrate(D, D.pay);   /* 1.14.0: the loans she took (in a period that is not over) start to count in the remaining, once */
  fxApply();
  if (typeof wkApply === 'function') wkApply();
  return cb;
}
var FXLAST = null;
function fxInit() { FXLAST = fxNow(); save(); }
function fxResumed() {
  var k = fxNow();
  if (FXLAST === null) { FXLAST = k; return; }
  if (k === FXLAST) return;
  FXLAST = k;
  var cb = fxBoot(); M = cb.m; save();
  if (!$('sh').classList.contains('on')) { chips(); render(); }
}

/* ---------- item changes made from the month sheet ---------- */
function fxEachYear(fn) { Object.keys(D.yrs).forEach(function (y) { fn(D.yrs[y], +y); }); }

function fxAddItem(mode, it, a, d) {
  var lk = fxLockedM();
  if (mode === '0' || lk) { d.x.push([it.n, a, lk ? 1 : 0, it.c, '', '', '', '', it.g, it.dd, it.pa, 0]); return; }
  var id = fxId(mode === '2' ? 'f' : 'n');
  fxEachYear(function (Y) { var c = { id: id, n: it.n, c: it.c, g: it.g, dd: it.dd, pa: it.pa }; if (mode === '2') c.fx = 1; Y.items.push(c); });
  fxUpsert(fxTl()[id] = [], fxK(fxSY(), M), a);
  fxApply();
}
function fxEditItem(k, p, a, d, scope) {
  fxEachYear(function (Y) {
    Y.items.forEach(function (it) { if (it.id == k) { it.n = p.n; it.c = p.c; it.g = p.g; it.dd = p.dd; it.pa = p.pa; } });
  });
  var old = d.v[k] || [0, 0], h = fxTl()[k];
  if (!h) { d.v[k] = [a, old[1]]; return; }
  if (a === old[0]) return;
  if (scope === '1') {
    fxUpsert(h, fxK(fxSY(), M), a);
    d.v[k] = [a, old[1]];
    if (!d.au) d.au = {};
    d.au[k] = 1;
    fxApply();
  } else {
    d.v[k] = [a, old[1]];
    if (d.au) delete d.au[k];
  }
}
function fxClearFrom(id, k) {
  var from = Math.max(k, fxNow());
  fxEachYear(function (Y, y) {
    for (var b = 1; b <= 12; b++) {
      if (fxK(y, b) < from) continue;
      var d = Y.m[b], c = d.v[id];
      if (c && !c[1]) { delete d.v[id]; if (d.au) delete d.au[id]; }
    }
  });
}
function fxStop(id, k) {
  k = Math.max(k, fxNow());
  fxUpsert(fxTl()[id] = fxTl()[id] || [], k, null);
  fxClearFrom(id, k);
  fxApply();
}
/* deleting an item removes it from this month and later. If closed months hold amounts for it,
   it stays in the list (hidden from now on, rt = first month it is gone) so those months keep showing it. */
function fxDelItem(k) {
  var now = fxNow(), past = false;
  fxEachYear(function (Y, y) {
    for (var b = 1; b <= 12; b++) {
      var c = Y.m[b].v[k];
      if (fxK(y, b) < now && c && c[0] !== 0) past = true;
    }
  });
  fxEachYear(function (Y, y) {
    if (past) Y.items.forEach(function (i) { if (i.id == k) i.rt = now; });
    else {
      Y.items = Y.items.filter(function (i) { return i.id != k; });
      Y.items.forEach(function (i) { if (i.pa == k) i.pa = ''; });
    }
    for (var b = 1; b <= 12; b++) {
      if (past && fxK(y, b) < now) continue;
      var d = Y.m[b];
      delete d.v[k];
      if (d.au) delete d.au[k];
      d.x.forEach(function (q) { if (q[10] == k) q[10] = ''; });
    }
  });
  delete fxTl()[k];
}
/* turn an ordinary item into a fixed one: it is added to every later month with this amount */
function fxPromote(k, a) {
  var key = fxK(fxSY(), M);
  fxEachYear(function (Y) { Y.items.forEach(function (i) { if (i.id == k) i.fx = 1; }); });
  fxUpsert(fxTl()[k] = [], key, a);
  fxEachYear(function (Y, y) {
    for (var b = 1; b <= 12; b++) {
      var kk = fxK(y, b);
      if (kk < key) continue;
      var d = Y.m[b], c = d.v[k];
      if (c && c[1]) continue; /* a paid month stays as it is */
      d.v[k] = [a, 0];
      if (!d.au) d.au = {};
      d.au[k] = 1;
    }
  });
}
function fxScopeHtml(x, k) {
  if (x) return '';
  if (!D.fxt || !D.fxt[k]) return '<div class="rw"><button class="bt g" id="f11">' + ic('pin') + ' حوّليه لثابت شهري</button></div><div class="mut" id="f11n">يضاف لكل شهر بعد هذا الشهر بنفس المبلغ، ويظهر في صفحة الثوابت. الأشهر اللي علّمتيها مدفوعة تبقى كما هي.</div>';
  return '<div id="f9w" style="display:none"><label>تطبيق المبلغ الجديد</label><select id="f9"><option value="0">هذا الشهر فقط</option><option value="1">من هذا الشهر وما بعده</option></select><div class="mut" style="margin-top:4px">الأشهر المدفوعة والأشهر اللي عدّلتيها بنفسك ما تتغير.</div></div><div class="rw"><button class="bt g" id="f10">إيقاف من هذا الشهر وما بعده</button></div>';
}
function fxSheetWire(add, x, k, o) {
  if (add || x) return;
  if (!D.fxt || !D.fxt[k]) {
    $('f11').onclick = function () {
      var a = +$('f2').value || 0, c = +$('f3').value;
      if (c === 2 && a > 0) a *= +$('f5').value;
      if (!a) { $('f11n').textContent = 'اكتبي المبلغ الشهري أول.'; $('f11n').style.color = 'var(--bad)'; $('f2').focus(); return; }
      var dd = Math.min(31, Math.max(0, Math.round(+$('f7').value || 0))), pa = $('f8').disabled ? (o.pa || '') : $('f8').value;
      fxEditItem(k, { n: $('f1').value.trim() || 'بند', c: c, g: $('f6').value, dd: dd, pa: pa }, a, S.m[M], '0');
      fxPromote(k, a);
      save(); closeSh(); render();
    };
    return;
  }
  var base = (o.c == 2 ? Math.abs(o.a) : o.a) || 0, f2 = $('f2'), w = $('f9w');
  f2.addEventListener('input', function () { w.style.display = ((+f2.value || 0) !== base) ? 'block' : 'none'; });
  $('f10').onclick = function () {
    if (!this.dataset.s) { this.dataset.s = 1; this.textContent = 'تأكيد الإيقاف (المدفوع يبقى)'; return; }
    fxStop(k, fxK(fxSY(), M)); save(); closeSh(); render();
  };
}

/* ---------- the Fixed page ---------- */
function fxMonthSel(id, sel, pay) {
  var now = fxNow(), h = '<select id="' + id + '">';
  for (var k = now; k <= now + 24; k++) h += '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + (pay ? fxLabelP(k) : fxLabel(k)) + (k === now ? ' • الحالي' : '') + '</option>';
  return h + '</select>';
}
function fxItems() { return S.items.filter(function (i) { return i.fx && i.rt == null; }); }
function fxNextChange(id, now) {
  var h = fxTl()[id] || [], r = null;
  for (var i = 0; i < h.length; i++) { if (h[i].f > now && !r) r = h[i]; }
  return r;
}
function fxPage() {
  var now = fxNow(), sl = fxSl(), cur = fxSalAt(now), h = '<div class="card"><h3>' + ic('banknote') + ' الراتب</h3>';
  if (!sl.length) {
    h += '<p class="mut">ما حطيتي راتبك بعد. حطيه ومن أي شهر يبدأ. لو تغيّر بعدين، أضيفي تحديث وحددي من أي شهر يسري، والأشهر السابقة تبقى كما هي.</p>';
  } else {
    h += '<div class="big"><span>' + fm(cur) + '</span> <small class="mut">ريال</small></div><div class="mut">راتبك في ' + fxLabelP(now) + '</div><div style="margin-top:10px">' +
      sl.map(function (e) { return '<div class="ln"><span>من ' + fxLabelP(e.f) + '</span><span><b>' + fm(e.a) + '</b> ' + (e.f < now ? '<span class="mut" aria-label="مقفل">' + ic('lock', 's') + '</span>' : '<button class="bt g" style="flex:none;padding:2px 10px;min-height:30px" data-fx-sd="' + e.f + '" aria-label="حذف راتب ' + fxLabelP(e.f) + '">حذف</button>') + '</span></div>'; }).join('') + '</div>';
  }
  h += '<div class="rw"><button class="bt" data-fx-sal="1">' + (sl.length ? 'تحديث الراتب' : 'حطي راتبك') + '</button></div></div>';

  var its = fxItems(), tot = 0;
  h += '<div class="card"><h3>' + ic('pin') + ' الثوابت الشهرية</h3><p class="mut">اللي يتكرر كل شهر: إيجار، اشتراكات، قسط. ينضاف لكل شهر لحاله، والسنة الجديدة تبدأ لحالها وتنقل معها كل شي. لو تغيّر سعر حددي من أي شهر يسري.</p>';
  if (!its.length) {
    h += '<div class="mut">ما فيه ثوابت بعد.</div>';
  } else {
    h += its.map(function (it) {
      var a = fxAmt(it.id, now), nx = fxNextChange(it.id, now), hs = fxTl()[it.id] || [], start = hs.length ? hs[0].f : now, sub;
      if (a != null) tot += Math.abs(a);
      sub = a == null ? (hs.length && hs[0].f > now ? 'يبدأ من ' + fxLabel(hs[0].f) : 'متوقف') : 'من ' + fxLabel(start);
      if (nx) sub += ' • ' + (nx.a == null ? 'يتوقف من ' + fxLabel(nx.f) : 'يصير ' + fm(Math.abs(nx.a)) + ' من ' + fxLabel(nx.f));
      return '<div class="evr"><button class="evb" data-fx-open="' + esc(it.id) + '"><i class="evi" style="--c:var(--ac)">' + ic('pin') + '</i><span style="min-width:0"><b>' + esc(it.n) + '</b><span class="mut" style="display:block">' + sub + '</span></span></button><b>' + (a == null ? '-' : fm(Math.abs(a))) + '</b></div>';
    }).join('');
    h += '<div class="ln"><span>مجموع الثوابت في ' + fxLabel(now) + '</span><b>' + fm(tot) + '</b></div>' + (cur > 0 ? '<div class="mut" style="margin-top:6px">' + Math.round(tot / cur * 100) + '% من راتبك</div>' : '');
  }
  h += '<div class="rw"><button class="bt" data-fx-new="1">+ أضيفي ثابت</button></div></div>';
  if (typeof wkCardHtml === 'function') h += wkCardHtml();
  $('app').innerHTML = h;
}

function fxSalSheet() {
  var now = fxNow(), sl = fxSl(), cur = fxSalAt(now);
  $('shb').innerHTML = '<h3>' + (sl.length ? 'تحديث الراتب' : 'راتبك') + '</h3>' +
    '<label>الراتب الشهري (ريال)</label><input id="f1" type="number" inputmode="decimal" min="0" value="' + (cur || '') + '">' +
    '<label>' + (sl.length ? 'الراتب الجديد يسري من شهر' : 'يبدأ من شهر') + '</label>' + fxMonthSel('fxf', sl.length ? now + 1 : now, true) +
    '<div class="mut" style="margin-top:6px">' + (sl.length ? 'الأشهر قبله تبقى براتبها السابق.' : 'الأشهر قبله تطلع بدون راتب.') + '</div><div class="mut" id="fxn" style="margin-top:6px;color:var(--bad)"></div>' +
    '<div class="rw"><button class="bt" id="fxs">حفظ</button><button class="bt g" id="fxx">إلغاء</button></div>';
  openSh();
  $('fxx').onclick = closeSh;
  $('fxs').onclick = function () {
    var a = +$('f1').value;
    if (!(a > 0)) { $('fxn').textContent = 'اكتبي مبلغ الراتب.'; $('f1').focus(); return; }
    fxUpsert(fxSl(), +$('fxf').value, a);
    save(); closeSh(); render();
  };
}

function fxFind(id) { return S.items.filter(function (i) { return i.id == id; })[0]; }
function fxItemSheet(id) {
  var it = id ? fxFind(id) : null, now = fxNow(), hs = id ? (fxTl()[id] || []) : [];
  if (id && !it) return;
  var cur = id ? fxAmt(id, now) : undefined, last = '';
  hs.forEach(function (e) { if (e.a != null) last = e.a; });
  var shown = cur != null ? Math.abs(cur) : (last !== '' ? Math.abs(last) : '');
  var catOpts = CATS.map(function (c, i) { return '<option value="' + i + '"' + ((it ? it.c : 0) == i ? ' selected' : '') + '>' + c + '</option>'; }).join('');
  var grOpts = GR.map(function (g) { return '<option value="' + g[0] + '"' + ((it ? it.g : 'bills') == g[0] ? ' selected' : '') + '>' + g[2] + ' ' + g[1] + '</option>'; }).join('');
  $('shb').innerHTML = '<h3>' + (it ? 'تعديل الثابت' : 'ثابت جديد') + '</h3>' +
    '<label>الاسم</label><input id="f1" value="' + esc(it ? it.n : '') + '" placeholder="مثلاً: إيجار">' +
    '<label>المبلغ الشهري (ريال)</label><input id="fxa" type="number" inputmode="decimal" min="0" value="' + shown + '">' +
    '<label>' + (it ? 'التغيير يسري من شهر' : 'يبدأ من شهر') + '</label>' + fxMonthSel('fxf', now) +
    '<div class="mut" style="margin-top:6px">' + (it ? 'الأشهر المدفوعة والأشهر اللي عدّلتيها بنفسك ما تتغير.' : 'ينضاف لكل شهر من هذا الشهر لحاله.') + '</div><div class="mut" id="fxn" style="margin-top:6px;color:var(--bad)"></div>' +
    '<label>النوع</label><select id="fxc">' + catOpts + '</select><label>المجموعة</label><select id="fxg">' + grOpts + '</select>' +
    '<label>يوم الاستحقاق من الشهر (اختياري)</label><input id="fxd" type="number" min="1" max="31" inputmode="numeric" value="' + ((it && it.dd) || '') + '">' +
    (hs.length ? '<h3 style="margin-top:14px">سجل المبلغ</h3>' + hs.map(function (e) { return '<div class="ln"><span>من ' + fxLabel(e.f) + '</span><span><b>' + (e.a == null ? 'متوقف' : fm(Math.abs(e.a))) + '</b>' + (e.f < now ? ' <span class="mut" aria-label="مقفل">' + ic('lock', 's') + '</span>' : (hs.length > 1 ? ' <button class="bt g" style="flex:none;padding:2px 10px;min-height:30px" data-fxh="' + e.f + '">حذف</button>' : '')) + '</span></div>'; }).join('') : '') +
    '<div class="rw"><button class="bt" id="fxs">حفظ</button><button class="bt g" id="fxx">إلغاء</button></div>' +
    (it ? '<div class="rw"><button class="bt g" id="fxst">إيقاف من الشهر المختار</button><button class="bt d" id="fxdl">حذف</button></div>' : '');
  openSh();
  $('fxx').onclick = closeSh;
  $('shb').querySelectorAll('[data-fxh]').forEach(function (b) {
    b.onclick = function () {
      if (!b.dataset.s) { b.dataset.s = 1; b.textContent = 'تأكيد'; return; }
      var h = fxTl()[id], f = +b.dataset.fxh;
      fxTl()[id] = h.filter(function (e) { return e.f !== f; });
      fxApply(); save(); render(); fxItemSheet(id);
    };
  });
  function props() { return { n: $('f1').value.trim() || 'ثابت', c: +$('fxc').value, g: $('fxg').value, dd: Math.min(31, Math.max(0, Math.round(+$('fxd').value || 0))) }; }
  $('fxs').onclick = function () {
    var p = props(), a = +$('fxa').value, f = +$('fxf').value;
    if (!it) {
      if (!(a > 0)) { $('fxn').textContent = 'اكتبي المبلغ الشهري.'; $('fxa').focus(); return; }
      var nid = fxId('f');
      fxEachYear(function (Y) { Y.items.push({ id: nid, n: p.n, c: p.c, g: p.g, dd: p.dd, pa: '', fx: 1 }); });
      fxUpsert(fxTl()[nid] = [], f, a);
    } else {
      fxEachYear(function (Y) { Y.items.forEach(function (i) { if (i.id == id) { i.n = p.n; i.c = p.c; i.g = p.g; i.dd = p.dd; } }); });
      if (a > 0 && a !== (cur == null ? -1 : Math.abs(cur))) fxUpsert(fxTl()[id] = fxTl()[id] || [], f, a);
    }
    fxApply(); save(); closeSh(); render();
  };
  if (it) {
    $('fxst').onclick = function () { fxStop(id, +$('fxf').value); save(); closeSh(); render(); };
    $('fxdl').onclick = function () {
      if (!this.dataset.s) { this.dataset.s = 1; this.textContent = 'تأكيد الحذف (من الشهر الحالي وما بعده)'; return; }
      fxDelItem(id); save(); closeSh(); render();
    };
  }
}

document.addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b || b.disabled) return;
  var d = b.dataset;
  if (d.fxSal !== undefined) fxSalSheet();
  else if (d.fxOpen) fxItemSheet(d.fxOpen);
  else if (d.fxNew !== undefined) fxItemSheet();
  else if (d.fxSd !== undefined) {
    if (!d.s) { d.s = 1; b.textContent = 'تأكيد'; return; }
    var f = +d.fxSd;
    if (f < fxNow()) return;
    D.fxs = fxSl().filter(function (x) { return x.f !== f; });
    save(); render();
  }
});
