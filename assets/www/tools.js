/* tools.js: two helpers for the month pages.
   1. Weekly expenses (petrol and the like): a rule {id, n, a, dow, f, c, gr, hw} puts one dated entry per week into the pay period
      the date falls in. Entries are normal month entries (extras) tagged q[12] = rule id and q[13] = yyyy-mm-dd, so they count in the
      month like any other and the Fixed page can add them up per month. hw (high-water mark) is the last date already written, so a
      week she deleted by hand is never written again and the list only grows forward (up to the end of the last year the app has).
      Weeks that fall in a closed month are saved as paid (a closed month can't be ticked afterwards).
   2. "Clean the month" (current month only): deletes the ordinary entries; fixed items, installments and weekly entries stay.
      Items are deleted the way the item sheet deletes them (fxDelItem: gone from this month on, closed months keep their figures);
      one-off entries of the month are removed.
   Loaded after fixed.js; uses its globals (D, S, M, $, esc, fm, save, render, openSh, closeSh, CATS, GR, covName, payD, curBlock, fxLocked,
   fxLockedM, fxNow, fxK, fxSY, fxId, fxTl, fxStop, fxClearFrom, fxLabel, fxToast). */

var WK_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function wkRules() { return D.wk || (D.wk = []); }
function wkFind(id) { return wkRules().filter(function (r) { return r.id === id; })[0]; }
function wkIso(d) { var m = d.getMonth() + 1, x = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (x < 10 ? '0' : '') + x; }
function wkParse(s) { var a = String(s).split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
function wkFmt(iso) { var a = iso.split('-'); return a[2] + '/' + a[1] + '/' + a[0]; }
function wkBlock(d) { var p = payD(), y = d.getFullYear(), m = d.getMonth() + 1; if (d.getDate() < p) { m--; if (m < 1) { m = 12; y--; } } return { y: y, m: m }; }
function wkFirstDay() { var ys = Object.keys(D.yrs).map(Number); return wkIso(new Date(Math.min.apply(null, ys), 0, payD())); }
function wkLastDay() { var ys = Object.keys(D.yrs).map(Number); return wkIso(new Date(Math.max.apply(null, ys) + 1, 0, (payD()) - 1)); }
/* how many dates with this weekday the pay period (y, m) holds from date f on */
function wkWeeks(dow, f, y, m) {
  var p = payD(), d = new Date(y, m - 1, p), end = new Date(y, m, p), n = 0;
  for (; d < end; d.setDate(d.getDate() + 1)) { if (d.getDay() === dow && wkIso(d) >= f) n++; }
  return n;
}

/* write the weeks that are not written yet; returns true when something was added */
function wkApply() {
  var any = false, lim = wkLastDay(), first = wkFirstDay();
  wkRules().forEach(function (r) {
    var d = wkParse(r.f < first ? first : r.f), last = r.hw || '';
    while (d.getDay() !== r.dow) d.setDate(d.getDate() + 1);
    var done = last;
    for (; ; d.setDate(d.getDate() + 7)) {
      var iso = wkIso(d);
      if (iso > lim) break;
      done = iso > done ? iso : done;
      if (iso <= last) continue;
      var b = wkBlock(d), Y = D.yrs[b.y];
      if (!Y) continue;
      var q = [r.n, r.a, fxLocked(b.y, b.m) ? 1 : 0, r.c || 0, 'أسبوعي • ' + WK_DAYS[r.dow] + ' ' + wkFmt(iso).slice(0, 5), '', '', '', r.gr || 'car', d.getDate(), '', 0];
      q[12] = r.id; q[13] = iso;
      Y.m[b.m].x.push(q);
      any = true;
    }
    if (done !== last) { r.hw = done; any = true; }
  });
  return any;
}
/* every entry of a rule, as [year, block, entry] */
function wkEntries(r) {
  var out = [];
  Object.keys(D.yrs).forEach(function (ys) {
    var y = +ys;
    for (var b = 1; b <= 12; b++) D.yrs[y].m[b].x.forEach(function (q) { if (q[12] === r.id) out.push([y, b, q]); });
  });
  return out;
}
function wkTotals(r) {
  var by = {};
  wkEntries(r).forEach(function (e) {
    var k = fxK(e[0], e[1]), t = by[k] || (by[k] = { k: k, n: 0, paid: 0, all: 0, lap: 0 });
    t.n++; if (wkLapsed(e[2])) t.lap++; else t.all += e[2][1];   /* "all" is the plan of the month: a lapsed week is not part of it */
    if (e[2][2]) t.paid += e[2][1];
  });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.k - b.k; });
}
function wkEach(r, fn) { wkEntries(r).forEach(function (e) { fn(e[0], e[1], e[2]); }); }

/* ---------- the card on the Fixed page ---------- */
function wkCardHtml() {
  var rs = wkRules(), now = fxNow(), h = '<div class="card"><h3>' + ic('fuel') + ' المصروف الأسبوعي</h3><p class="mut">مبلغ يتكرر كل أسبوع، مثل البنزين. ينضاف لحاله في اليوم اللي تحددينه، وتشوفين تحت كم صرفتي في كل شهر. الأسابيع الجاية محجوزة من راتبك، والأسبوع اللي يفوت بدون ما تعلّمينه مدفوع ينتهي: ما ينحسب وما ينتقل للشهر اللي بعده.</p>';
  if (!rs.length) h += '<div class="mut">ما فيه مصروف أسبوعي بعد.</div>';
  rs.forEach(function (r) {
    var t = wkTotals(r).filter(function (x) { return x.k <= now; }), sum = 0;
    h += '<div class="evr"><button class="evb" data-wk-open="' + esc(r.id) + '"><i class="evi" style="--c:var(--ac)">' + ic('fuel') + '</i><span style="min-width:0"><b>' + esc(r.n) + '</b><span class="mut" style="display:block">كل ' + WK_DAYS[r.dow] + ' • من ' + wkFmt(r.f) + '</span></span></button><b>' + fm(r.a) + '</b></div>';
    if (t.length) {
      h += '<div style="margin:4px 0 12px">' + t.map(function (x) {
        sum += x.paid;
        return '<div class="ln"><span>' + fxLabel(x.k) + ' <span class="mut">• ' + x.n + (x.n === 1 ? ' أسبوع' : x.n === 2 ? ' أسبوعين' : x.n < 11 ? ' أسابيع' : ' أسبوع') + '</span></span><span><b>' + fm(x.paid) + '</b>' + (x.paid !== x.all ? ' <span class="mut">من ' + fm(x.all) + '</span>' : '') + (x.lap ? ' <span class="mut">• ' + (x.lap === 1 ? 'أسبوع فات' : x.lap === 2 ? 'أسبوعين فاتوا' : x.lap + (x.lap < 11 ? ' أسابيع فاتت' : ' أسبوع فات')) + '</span>' : '') + '</span></div>';
      }).join('') + '<div class="ln"><span>المجموع المدفوع</span><b>' + fm(sum) + '</b></div></div>';
    }
  });
  return h + '<div class="rw"><button class="bt" data-wk-new="1">+ إضافة مصروف أسبوعي</button></div></div>';
}

/* ---------- lapse: a week that passes without being ticked ----------
   An unpaid weekly entry whose date is already behind us has lapsed: it is not money set aside any more, it is not part of the plan of the
   month, and it never moves to the next month. Nothing is deleted: the entry stays in the month, drawn muted, and a tick (she paid late)
   brings it back as an ordinary paid entry. Entries of a closed month follow the same rule, so a closed month keeps what was paid. */
function wkLapsed(q) { return q[12] && q[13] && !q[2] && String(q[13]) < wkIso(new Date()) ? 1 : 0; }
/* the money an entry sets aside from what is still free: unpaid, not a withdrawal from savings, a positive amount, not a lapsed week, and either a commitment (c 0),
   a saving (c 2) or a week of a weekly rule. The Month card, the pet and the assistant all ask this one function, so they can never disagree about what is free. */
function isReserved(o) { return !o.p && !isW(o) && o.a > 0 && !o.lp && (o.c == 0 || o.c == 2 || !!o.wr); }

/* ---------- the week strip on the month page ----------
   The weeks of one rule in one group of the month are drawn as ONE card: the name, what was paid out of what is planned, and one chip per week
   (paid / reserved / today / lapsed). A chip ticks the week. The header opens the rule; a small button unfolds the ordinary rows of the weeks
   (to change one amount, or to select and delete one week). WKX remembers which strips are unfolded. */
var WKX = {};
function wkChipState(o, today) { return o.p ? 'p' : o.lp ? 'lp' : o.wd === today ? 'td' : 'up'; }
function wkChipWord(st) { return st === 'p' ? 'مدفوع' : st === 'lp' ? 'فاتت' : st === 'td' ? 'اليوم' : 'محجوز'; }
function wkStripsHtml(list, all, nx) {
  var today = wkIso(new Date()), by = {}, order = [], out = '';
  list.forEach(function (o) { if (!by[o.wr]) { by[o.wr] = []; order.push(o.wr); } by[o.wr].push(o); });
  order.forEach(function (rid) {
    var es = by[rid].slice().sort(function (a, b) { return a.wd < b.wd ? -1 : a.wd > b.wd ? 1 : 0; }), r = wkFind(rid), open = !!WKX[rid],
      paid = 0, plan = 0, held = 0, lapsed = 0;
    es.forEach(function (o) {
      if (o.p) { paid += o.a; plan += o.a; } else if (o.lp) lapsed++; else { plan += o.a; held += o.a; }
    });
    var dow = r ? WK_DAYS[r.dow] : WK_DAYS[wkParse(es[0].wd).getDay()],
      chips = es.map(function (o) {
        var st = wkChipState(o, today), dd = o.wd.slice(8, 10), diff = r && o.a !== r.a;
        return '<button class="wk ' + st + '" aria-pressed="' + (o.p ? 'true' : 'false') + '" data-t="1|' + o.k + '" aria-label="' + esc(o.n) + ' ' + dow + ' ' + o.wd.slice(8, 10) + '/' + o.wd.slice(5, 7) + ': ' + (o.p ? 'مدفوع' : o.lp ? 'فاتت بدون دفع' : 'لم يُدفع بعد، محجوز') + '">' +
          '<b>' + dd + '</b><small>' + (diff ? fm(o.a) : wkChipWord(st)) + '</small>' + (o.p ? '<i class="wkc">' + TK + '</i>' : '') + '</button>';
      }).join(''),
      foot = (held ? '<span class="wkh">' + ic('shield', 's') + ' محجوز ' + fm(held) + '</span>' : '') +
        (lapsed ? '<span class="wkl">' + (lapsed === 1 ? 'أسبوع فات وما انحسب' : lapsed === 2 ? 'أسبوعين فاتوا وما انحسبوا' : lapsed + (lapsed < 11 ? ' أسابيع فاتت وما انحسبت' : ' أسبوع فاتوا وما انحسبوا')) + '</span>' : '') +
        (!held && !lapsed ? '<span class="wkh">' + ic('check', 's') + ' كل الأسابيع انحسبت</span>' : ''),
      head = '<div class="wkt"><button class="wkn" ' + (r ? 'data-wk-open="' + esc(rid) + '"' : 'disabled') + '><i class="wki">' + ic('fuel') + '</i>' +
        '<span><b>' + esc(es[0].n) + '</b><span class="mut" style="display:block">أسبوعي • ' + dow + ' • ' + es.length + (es.length === 1 ? ' أسبوع' : ' أسابيع') + '</span></span></button>' +
        '<span class="wks"><b>' + fm(paid) + '</b><span class="mut">من ' + fm(plan) + '</span></span>' +
        '<button class="wkx" data-wkx="' + esc(rid) + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="' + (open ? 'إخفاء الأسابيع' : 'عرض الأسابيع واحد واحد') + '">' + (open ? '▴' : '▾') + '</button></div>';
    out += '<div class="wkc2' + (open ? ' open' : '') + '">' + head + '<div class="wkw">' + chips + '</div><div class="wkf mut">' + foot + '</div>' +
      (open ? '<div class="wkr">' + es.map(function (o) { return row(o, nx(), all); }).join('') + '</div>' : '') + '</div>';
  });
  return out;
}

/* ---------- add / edit sheet ---------- */
function wkSheet(id) {
  var r = id ? wkFind(id) : null;
  if (id && !r) return;
  var td = new Date(), dow = r ? r.dow : td.getDay(), f = r ? r.f : wkIso(td), first = wkFirstDay();
  var dayOpts = WK_DAYS.map(function (n, i) { return '<option value="' + i + '"' + (dow === i ? ' selected' : '') + '>' + n + '</option>'; }).join('');
  var catOpts = CATS.map(function (c, i) { return '<option value="' + i + '"' + ((r ? r.c : 0) === i ? ' selected' : '') + '>' + c + '</option>'; }).join('');
  var grOpts = GR.map(function (g) { return '<option value="' + g[0] + '"' + ((r ? r.gr : 'car') === g[0] ? ' selected' : '') + '>' + g[1] + '</option>'; }).join('');
  var repOpts = '<option value="">لا</option>' + S.items.filter(function (i) { return i.rt == null; }).map(function (i) { return '<option value="' + esc(i.id) + '">' + esc(i.n) + '</option>'; }).join('');
  $('shb').innerHTML = '<h3>' + (r ? 'تعديل المصروف الأسبوعي' : 'مصروف أسبوعي جديد') + '</h3>' +
    '<label>الاسم</label><input id="w1" value="' + esc(r ? r.n : 'بنزين') + '">' +
    '<label>المبلغ كل أسبوع (ريال)</label><input id="w2" type="number" inputmode="decimal" min="0" value="' + (r ? r.a : '') + '">' +
    '<label>اليوم</label><select id="w3">' + dayOpts + '</select>' +
    '<label>يبدأ من تاريخ</label><input id="w4" type="date" value="' + f + '" min="' + first + '"' + (r ? ' disabled' : '') + '>' +
    '<label>النوع</label><select id="w5">' + catOpts + '</select>' +
    '<label>المجموعة</label><select id="w6">' + grOpts + '</select>' +
    (r ? '<p class="mut">لتغيير تاريخ البداية احذفي المصروف وأنشئيه من جديد. التعديل يغيّر الأسابيع اللي ما انقفلت بس.</p>' :
      '<label>يحل محل بند شهري؟</label><select id="w7">' + repOpts + '</select><div class="mut">لو عندك بند شهري للبنزين (مثل «وقود السيارة») اختاريه عشان ما ينحسب مرتين. ينوقف من الشهر الحالي وما بعده.</div>') +
    '<div class="pv" id="w9"></div>' +
    '<div class="rw"><button class="bt" id="ws">حفظ</button>' + (r ? '<button class="bt d" id="wd">حذف</button>' : '') + '<button class="bt g" id="wc">إلغاء</button></div>';
  openSh(); $('wc').onclick = closeSh;
  var pv = function () {
    var a = +$('w2').value || 0, d = +$('w3').value, st = $('w4').value || f, cb = curBlock(), n = wkWeeks(d, st, cb.y, cb.m), b = $('w9');
    b.className = 'pv';
    b.textContent = a ? 'هذي الفترة (' + covName(cb.m) + '): ' + n + (n === 1 ? ' أسبوع' : ' أسابيع') + ' × ' + fm(a) + ' = ' + fm(a * n) + ' ريال. عدد الأسابيع يتغير بين 4 و5 حسب الشهر.' : 'اكتبي المبلغ لتشوفين المجموع المتوقع للشهر.';
  };
  ['w2', 'w3', 'w4'].forEach(function (k) { $(k).oninput = pv; $(k).onchange = pv; });
  pv();
  $('ws').onclick = function () {
    var a = Math.round((+$('w2').value || 0) * 100) / 100, nm = $('w1').value.trim() || 'مصروف أسبوعي';
    if (a <= 0) { $('w2').focus(); return; }
    var d = +$('w3').value, c = +$('w5').value, gr = $('w6').value;
    if (r) {
      var today = wkIso(new Date());
      r.n = nm; r.a = a; r.c = c; r.gr = gr;
      wkEach(r, function (y, b, q) {
        if (fxLocked(y, b) || q[2]) return;
        q[0] = nm; q[1] = a; q[3] = c; q[8] = gr;
      });
      if (d !== r.dow) {
        Object.keys(D.yrs).forEach(function (ys) {
          for (var b = 1; b <= 12; b++) {
            if (fxLocked(+ys, b)) continue;
            D.yrs[ys].m[b].x = D.yrs[ys].m[b].x.filter(function (q) { return !(q[12] === r.id && !q[2] && q[13] > today); });
          }
        });
        r.dow = d; r.hw = r.f > today ? '' : today;
        wkApply();
      }
    } else {
      var st = $('w4').value || wkIso(new Date()), rep = $('w7').value;
      if (st < wkFirstDay()) st = wkFirstDay();
      wkRules().push({ id: fxId('w'), n: nm, a: a, dow: d, f: st, c: c, gr: gr, hw: '' });
      if (rep) { if (fxTl()[rep]) fxStop(rep, fxNow()); else fxClearFrom(rep, fxNow()); }
      wkApply();
    }
    save(); closeSh(); render();
  };
  if (r) $('wd').onclick = function () {
    if (!this.dataset.s) { this.dataset.s = 1; this.textContent = 'تأكيد الحذف (المدفوع والمقفل يبقى)'; return; }
    Object.keys(D.yrs).forEach(function (ys) {
      for (var b = 1; b <= 12; b++) {
        if (fxLocked(+ys, b)) continue;
        D.yrs[ys].m[b].x = D.yrs[ys].m[b].x.filter(function (q) { return !(q[12] === r.id && !q[2]); });
      }
    });
    D.wk = wkRules().filter(function (x) { return x !== r; });
    save(); closeSh(); render();
  };
}

/* ---------- clean the month ---------- */
function clCollect() {
  var d = S.m[M], out = { it: [], x: [] };
  S.items.forEach(function (i) {
    if (i.rt != null || i.fx || i.g === 'inst' || (D.fxt && D.fxt[i.id])) return;
    var c = d.v[i.id];
    if (!c || (!c[0] && !c[1])) return;
    out.it.push(i);
  });
  d.x.forEach(function (q, ix) {
    if (q[6] || q[12] || q[8] === 'inst') return;
    out.x.push(ix);
  });
  return out;
}
/* a destructive button that needs a full press-and-hold (motion.js fills it and then clicks it; a plain tap only explains).
   Without motion.js it is an ordinary red button. */
function holdBtn(attrs, label) {
  return '<button class="bt d hold" data-hold="900" ' + attrs + '><i class="hf"></i><span class="hl">' + label + '<small>ضغطة مطوّلة للتأكيد</small></span></button>';
}
function clCardHtml() {
  if (typeof V === 'undefined' || V !== 'm' || fxK(fxSY(), M) !== fxNow()) return '';
  var c = clCollect(), n = c.it.length + c.x.length;
  return '<div class="card" id="clbox"><h3>' + ic('broom') + ' تنظيف الشهر</h3><p class="mut">يحذف من ' + covName(M) + ' كل البنود العادية بضغطة. الثوابت والأقساط والمصروف الأسبوعي تبقى.<br>وتقدرين تحددين كذا بند وتحذفينهم: اضغطي مطوّلاً على أي بند في الصفحة.</p>' +
    '<div class="rw"><button class="bt g" data-cl-go="1"' + (n ? '' : ' disabled') + '>' + (n ? 'تنظيف ' + covName(M) + ' (' + n + ' بند)' : 'ما فيه بنود عادية') + '</button></div>' +
    /* 1.19.1: where the app reads the bank messages, the way back to the month's spending is one tap from here too (the same sheet as in Settings) */
    (typeof smsRebuildAsk === 'function' && typeof smsCanRead === 'function' && smsCanRead() ? '<div class="rw" style="margin-top:8px"><button class="bt g" data-cl-sms="1">إرجاع مصاريف ' + covName(M) + ' من الرسائل</button></div>' : '') + '</div>';
}
/* 1.18.1: where the app reads the bank messages, the cleanup can bring the month's spending back from them (sms.js smsRebuild). Ticked when she lets the app add by itself. */
function clRebuildTick() {
  if (typeof smsRebuild !== 'function' || typeof smsCanRead !== 'function' || !smsCanRead()) return '';
  return '<label style="display:flex;gap:8px;align-items:center;margin:8px 0;color:var(--ink);font-size:14px"><input type="checkbox" id="clre"' + (smsD().auto ? ' checked' : '') +
    ' style="width:22px;height:22px;min-height:22px;padding:0;margin:0;flex:none;accent-color:var(--ac)"> <span>إرجاع مصاريف الشهر من رسائل البنك بعد الحذف</span></label>';
}
function clAsk() {
  var box = $('clbox'), c = clCollect(), d = S.m[M], names = c.it.map(function (i) { return i.n; }).concat(c.x.map(function (ix) { return d.x[ix][0]; })), n = names.length;
  if (!box || !n) return;
  var paid = c.it.filter(function (i) { return d.v[i.id][1]; }).length + c.x.filter(function (ix) { return d.x[ix][2]; }).length;
  box.innerHTML = '<h3>تأكيد تنظيف ' + covName(M) + '</h3><p>يتحذف <b>' + n + '</b> بند' + (paid ? ' (منها ' + paid + ' مدفوع)' : '') + ': <span class="mut">' + names.slice(0, 12).map(esc).join('، ') + (n > 12 ? ' وغيرها' : '') + '</span></p>' +
    '<p class="mut">البنود تنحذف من ' + covName(M) + ' وما بعده، والشهور اللي فاتت تحتفظ بأرقامها. الثوابت والأقساط والمصروف الأسبوعي ما تنحذف. الحذف ما يرجع.</p>' +
    clRebuildTick() +
    '<div class="rw">' + holdBtn('data-cl-yes="1"', 'حذف ' + n + ' بند') + '<button class="bt g" data-cl-no="1">إلغاء</button></div>';
}
function clDo() {
  if (fxK(fxSY(), M) !== fxNow()) return;
  var c = clCollect(), d = S.m[M], n = c.it.length + c.x.length, drop = {}, ids = c.it.map(function (i) { return i.id; }), back = !!($('clre') && $('clre').checked), r = null;   /* the tick is read before the page is drawn again */
  c.x.forEach(function (ix) { drop[ix] = 1; });
  d.x = d.x.filter(function (q, ix) { return !drop[ix]; });
  ids.forEach(function (id) { fxDelItem(id); });
  if (back && typeof smsRebuild === 'function') r = smsRebuild();
  save(); render();
  fxToast('تم حذف ' + n + ' بند من ' + covName(M) + (r ? '. ' + smsRebuildText(r) : ''));
}

document.addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b || b.disabled) return;
  var d = b.dataset;
  if (d.wkNew !== undefined) wkSheet();
  else if (d.wkOpen) wkSheet(d.wkOpen);
  else if (d.wkx) { WKX[d.wkx] = !WKX[d.wkx]; render(); }
  else if (d.clGo !== undefined) clAsk();
  else if (d.clSms !== undefined) { if (typeof smsRebuildAsk === 'function') smsRebuildAsk(); }
  else if (d.clYes !== undefined) clDo();
  else if (d.clNo !== undefined) render();
});

/* ---------- 3. long press on an entry of the month page: select several and delete them ----------
   Only open months. A tap while selecting toggles the entry (it never ticks or opens it). Items are deleted the way the item sheet
   deletes them (fxDelItem: gone from this month on, closed months keep their figures); extras of the month are removed. */
var selOn = false, selM = 0, selKeys = {}, selConfirm = false, selSwallow = false, selTm = null, selP = null;
(function () {
  var s = document.createElement('style');
  s.textContent = '#app .it{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
    '#app .it.sel{box-shadow:inset 0 0 0 2px var(--ac2);background-image:linear-gradient(rgba(216,182,106,.24),rgba(216,182,106,.24))}' +
    '#selbar{position:fixed;top:0;left:0;right:0;z-index:40;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 8px) 10px 8px;background:var(--card);color:var(--ink);border-bottom:1px solid var(--ln);box-shadow:0 8px 24px rgba(0,0,0,.28)}' +
    '#selbar .sbn{flex:1 1 90px;min-width:0;font-weight:700}' +
    '#selbar .bt{flex:none;width:auto;margin:0;padding:9px 12px}';
  document.head.appendChild(s);
})();
function selRows() { return Array.prototype.slice.call(document.querySelectorAll('#app .it')); }
/* a line that is drawn from a savings box (its key starts with 'b|') is not an entry of the month, so it is never selected or deleted here */
function selKey(row) { var n = row.querySelector('.nm'); return n && n.dataset.e && n.dataset.e.slice(0, 2) !== 'b|' ? n.dataset.e : ''; }
function selCount() { return Object.keys(selKeys).length; }
function selMark() {
  var have = {};
  selRows().forEach(function (r) { var k = selKey(r); if (k) have[k] = 1; r.classList.toggle('sel', !!(k && selKeys[k])); });
  Object.keys(selKeys).forEach(function (k) { if (!have[k]) delete selKeys[k]; });
  if (!selCount()) { selExit(); return; }
  selBar();
}
function selBar() {
  var bar = document.getElementById('selbar'), n = selCount();
  if (!selOn) { if (bar) bar.parentNode.removeChild(bar); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'selbar'; document.body.appendChild(bar); }
  if (selConfirm) {
    var fx = 0, paid = 0, d = S.m[M];
    Object.keys(selKeys).forEach(function (k) {
      var p = k.split('|');
      if (+p[0]) { if (d.x[+p[1]] && d.x[+p[1]][2]) paid++; }
      else { var c = d.v[p[1]]; if (c && c[1]) paid++; if (D.fxt && D.fxt[p[1]]) fx++; }
    });
    bar.innerHTML = '<span class="sbn">حذف ' + n + ' بند؟' + (paid ? ' (منها ' + paid + ' مدفوع)' : '') + (fx ? '<span class="mut" style="display:block;font-weight:400">فيها ' + fx + ' ثابت: يتوقف من هذا الشهر.</span>' : '') + '</span>' +
      holdBtn('data-sel="yes"', 'تأكيد الحذف') + '<button class="bt g" data-sel="no">إلغاء</button>';
  } else {
    bar.innerHTML = '<button class="bt g" data-sel="x" aria-label="إنهاء التحديد">' + ic('close') + '</button><span class="sbn">' + n + ' محدد</span>' +
      '<button class="bt g" data-sel="all">تحديد الكل</button><button class="bt d" data-sel="del">حذف</button>';
  }
}
function selExit() {
  selOn = false; selKeys = {}; selConfirm = false;
  selRows().forEach(function (r) { r.classList.remove('sel'); });
  selBar();
}
function selStart(row) {
  var k = selKey(row);
  selTm = null;
  if (!k || selOn || V !== 'm') return;
  if (fxLockedM()) { fxToast(FXMSG, 'lock'); return; }
  selOn = true; selM = M; selKeys = {}; selKeys[k] = 1; selConfirm = false; selSwallow = true;
  selMark();
  try { NAT.haptic(1); } catch (e) { }
}
function selDelete() {
  if (typeof fxLockedM === 'function' && fxLockedM()) { selExit(); return; }
  var d = S.m[M], xs = [], its = [], n = selCount();
  Object.keys(selKeys).forEach(function (k) { var p = k.split('|'); if (+p[0]) xs.push(+p[1]); else its.push(p[1]); });
  xs.sort(function (a, b) { return b - a; }).forEach(function (i) { if (i < d.x.length) d.x.splice(i, 1); });
  its.forEach(function (id) { fxDelItem(id); });
  selExit(); save(); render();
  fxToast('تم حذف ' + n + ' بند');
}
function selAct(a) {
  if (a === 'x') selExit();
  else if (a === 'all') { selRows().forEach(function (r) { var k = selKey(r); if (k) selKeys[k] = 1; }); selConfirm = false; selMark(); }
  else if (a === 'del') { if (selCount()) { selConfirm = true; selBar(); } }
  else if (a === 'no') { selConfirm = false; selBar(); }
  else if (a === 'yes') selDelete();
}
document.addEventListener('pointerdown', function (e) {
  selSwallow = false;
  clearTimeout(selTm); selTm = null; selP = null;
  if (selOn || (e.button || 0) > 0 || typeof V === 'undefined' || V !== 'm' || !e.target.closest) return;
  var row = e.target.closest('#app .it');
  if (!row) return;
  selP = { x: e.clientX, y: e.clientY };
  selTm = setTimeout(function () { selStart(row); }, 480);
}, true);
document.addEventListener('pointermove', function (e) {
  if (selP && Math.abs(e.clientX - selP.x) + Math.abs(e.clientY - selP.y) > 12) { clearTimeout(selTm); selTm = null; selP = null; }
}, true);
['pointerup', 'pointercancel'].forEach(function (t) {
  document.addEventListener(t, function () { clearTimeout(selTm); selTm = null; selP = null; }, true);
});
document.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('#app .it')) e.preventDefault(); }, true);
document.addEventListener('click', function (e) {
  if (!selOn) return;
  /* the click that ends the long press (it can land on the bar that has just appeared over the pressed row) */
  if (selSwallow) { selSwallow = false; e.preventDefault(); e.stopPropagation(); return; }
  var bt = e.target.closest('#selbar button');
  if (bt) { e.preventDefault(); e.stopPropagation(); selAct(bt.dataset.sel); return; }
  var row = e.target.closest('#app .it');
  if (row) {
    e.preventDefault(); e.stopPropagation();
    var k = selKey(row);
    if (!k) return;
    if (selKeys[k]) delete selKeys[k]; else selKeys[k] = 1;
    selConfirm = false;
    selMark();
    return;
  }
  selExit();
}, true);
(function () {
  var prev = window.spBack;
  window.spBack = function () { if (selOn) { selExit(); return true; } return prev ? prev() : false; };
  /* a redraw of the page (a message arrived, an event synced) keeps the selection; leaving the month ends it */
  var attach = function () {
    var a = document.getElementById('app');
    if (!a || typeof MutationObserver === 'undefined') return;
    new MutationObserver(function () {
      if (!selOn) return;
      if (V !== 'm' || M !== selM) { selExit(); return; }
      selMark();
    }).observe(a, { childList: true });
  };
  if (document.getElementById('app')) attach(); else document.addEventListener('DOMContentLoaded', attach);
})();
