/* debts.js: money you borrowed or lent ("الديون والسلف") moves the remaining of the pay period it belongs to.
   Until 1.13.0 the debts were only a list of who owes whom: a loan she took never reached the month, so the remaining did not grow.
   Now a debt can be COUNTED. The counting is a small snapshot kept on the debt, so it is one number in one place:
     d.cn = { k: 'YYYY-B', a: amount }   the pay period it sits in (B = pay-period number, the same key the savings boxes use) and the money it moves:
                                          + for a loan she took (the money came in), - for a loan she gave (the money went out)
     p.cn = { k, a }                      the same on a payment she RECEIVED on a loan she gave (the money came back in)
   flow(D, y, m) is the sum of the snapshots that sit in a period, and the page adds it to the remaining of that period (tot() in index.html).
   Payments she MAKES on a loan she took still become an ordinary expense row of the current period when she says so (as before).
   A period that is over never changes: a debt can only be counted in a period that is not over, and a counting that already sits in a closed period
   is frozen (editing the debt later does not touch it; deleting the debt leaves it behind as an ordinary entry of that period, see settle()).
   In a period that is still open the counting follows the debt: change the amount, the date or the direction and it moves with it; turn the switch off
   or delete the debt and it goes away.
   DB (first half) is numbers only and runs in node tests; the debts card, the loan sheet and the payment sheet (second half) are the page. */
(function (W) {
  'use strict';

  /* ---------- the counting, as numbers ---------- */
  var DATE = /^(\d{4})-(\d{2})-(\d{2})$/, KEY = /^\d{4}-(?:[1-9]|1[0-2])$/;
  var FALLBACK_PAY_DAY = 26;   // the page's DEFAULT_PAY_DAY; this file also loads alone (its node test), so it keeps its own copy for a missing or junk pay day
  function num(v) { v = +v; return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function key(y, m) { return (y | 0) + '-' + (m | 0); }
  function parts(k) { var p = String(k).split('-'); return { y: +p[0], m: +p[1] }; }
  function valid(c) { return !!c && typeof c === 'object' && KEY.test(String(c.k)) && isFinite(+c.a) && +c.a !== 0; }
  function closed(y, m) { return typeof W.fxLocked === 'function' && !!W.fxLocked(y, m); }

  /* the pay period a date belongs to: the same rule as curBlock() of the page (a salary covers the days from its pay day on); null for a date that is not usable */
  function blockOf(date, pay, nx) {
    var a = DATE.exec(String(date || '')), p = (+pay) > 0 ? (+pay) | 0 : FALLBACK_PAY_DAY, y, m, k = (+nx) > 0 ? (+nx) | 0 : 0;
    if (!a) return null;
    y = +a[1]; m = +a[2];
    if (m < 1 || m > 12 || +a[3] < 1 || +a[3] > 31) return null;
    if (+a[3] < p) { m--; if (m < 1) { m = 12; y--; } }
    m += k; while (m > 12) { m -= 12; y++; }   /* 1.20.0: nx = how many pay periods after the one of the date it counts in */
    return { y: y, m: m };
  }
  /* what a debt moves: the money she borrowed comes in (+), the money she lent goes out (-) */
  function sign(d) { return d && d.dir === 'owed' ? -1 : 1; }
  function stamp(d, pay) {
    var b = blockOf(d && d.date, pay, d && d.nx), a = num(d && d.amt);
    return b && a ? { k: key(b.y, b.m), a: r2(sign(d) * a) } : null;
  }
  function counted(d) { return valid(d && d.cn) ? d.cn : null; }
  /* a counting that sits in a period that is over: it stays as it is */
  function frozen(d) { var c = counted(d), q; if (!c) return false; q = parts(c.k); return closed(q.y, q.m); }

  /* the money of a pay period that comes from debts: the sum of the snapshots that sit in it */
  function flow(D, y, m) {
    var k = key(y, m), t = 0, ds = D && D.debts;
    if (!Array.isArray(ds)) return 0;
    ds.forEach(function (d) {
      if (!d || typeof d !== 'object') return;
      if (valid(d.cn) && d.cn.k === k) t += +d.cn.a;
      if (Array.isArray(d.pays)) d.pays.forEach(function (p) { if (p && valid(p.cn) && p.cn.k === k) t += +p.cn.a; });
    });
    return r2(t);
  }
  /* count a debt in the period of its date. 'on' = counted, 'closed' = that period is over (nothing changed), 'date' = no usable date (nothing changed) */
  function count(d, pay) {
    var c = stamp(d, pay), q;
    if (!c) return 'date';
    q = parts(c.k);
    if (closed(q.y, q.m)) return 'closed';
    d.cn = c; return 'on';
  }
  function uncount(d) { if (d && d.cn) delete d.cn; }
  /* what the sheet does when she saves: a frozen counting is left alone, otherwise the switch decides. Returns 'on', 'off', 'frozen', 'closed' or 'date' */
  function apply(d, want, pay) {
    if (frozen(d)) return 'frozen';
    if (!want) { uncount(d); return 'off'; }
    uncount(d);
    return count(d, pay);
  }
  /* the one-time step of 1.14.0: the loans she TOOK (dir 'owe') whose period is not over start to count, because that is what a loan she takes is for.
     The loans she gave are left for her to count (it takes money out of the remaining); loans in a period that is over cannot be counted. Returns how many started to count. */
  function migrate(D, pay) {
    var n = 0, ds;
    if (!D || D.dbv) return 0;
    D.dbv = 1;
    ds = D.debts;
    if (!Array.isArray(ds)) return 0;
    ds.forEach(function (d) { if (d && typeof d === 'object' && d.dir === 'owe' && !d.cn && count(d, pay || D.pay) === 'on') n++; });
    return n;
  }
  /* a debt that is deleted: what it counted in a period that is over stays there as an ordinary entry (a closed period never changes);
     what it counted in a period that is still open goes away with it. Returns how many entries were left behind. */
  function settle(D, d) {
    var cs = [], n = 0, who = String((d && d.who) || '').slice(0, 60);
    if (!d || typeof d !== 'object') return 0;
    if (valid(d.cn)) cs.push({ c: d.cn, own: 1 });
    if (Array.isArray(d.pays)) d.pays.forEach(function (p) { if (p && valid(p.cn)) cs.push({ c: p.cn, own: 0 }); });
    cs.forEach(function (x) {
      var q = parts(x.c.k), Y, M;
      if (!closed(q.y, q.m)) return;
      Y = D.yrs && D.yrs[q.y]; M = Y && Y.m && Y.m[q.m];
      if (!M) return;
      if (+x.c.a > 0) { M.inc = Array.isArray(M.inc) ? M.inc : []; M.inc.push([(x.own ? 'سلفة: ' : 'استلام سلفة: ') + who, r2(x.c.a)]); }
      else { M.x = Array.isArray(M.x) ? M.x : []; M.x.push(['سلفة: ' + who, r2(-x.c.a), 1, 0, String((d && d.what) || ''), '', '', '', 'debt', 0]); }
      n++;
    });
    return n;
  }
  function owedLeft(d) { var t = num(d && d.amt), p = d && d.pays, i; if (Array.isArray(p)) for (i = 0; i < p.length; i++) t -= num(p[i] && p[i].a); return r2(t); }

  var DB = { num: num, key: key, parts: parts, valid: valid, blockOf: blockOf, sign: sign, stamp: stamp, counted: counted, frozen: frozen, flow: flow,
    count: count, uncount: uncount, apply: apply, migrate: migrate, settle: settle, left: owedLeft };
  W.DB = DB;
  if (typeof document === 'undefined') return;

  /* ---------- the page ---------- */
  function per(k) { var q = parts(k); return covName(q.m) + ' ' + covYear(q.y, q.m); }
  function sg(a) { return (a > 0 ? '+' : '') + fm(a); }
  function tell(c) {
    try { if (typeof fxToast === 'function') fxToast(c.a > 0 ? 'انضاف ' + fm(c.a) + ' لمتبقي ' + per(c.k) : 'انخصم ' + fm(-c.a) + ' من متبقي ' + per(c.k), 'check'); } catch (e) { }
  }
  function cantTell() { try { if (typeof fxToast === 'function') fxToast('فترة هذا التاريخ مقفلة: ما يتغير شي فيها.', 'lock'); } catch (e) { } }
  function today() { return typeof isoToday === 'function' ? isoToday() : new Date().toISOString().slice(0, 10); }

  /* the list: the summary card, then one card per debt (the same cards as before, plus the line that says whether it is counted in the remaining) */
  W.debtsHtml = function () {
    var ds = Array.isArray(D.debts) ? D.debts : [], owe = 0, owed = 0;
    function t(v) { return v == null ? '' : v; }
    ds.forEach(function (d) { if (!d || typeof d !== 'object') return; if (d.dir === 'owe') owe += owedLeft(d); else if (d.dir === 'owed') owed += owedLeft(d); });
    return '<div class="card"><h3>' + ic('swap') + ' الديون والسلف</h3><div class="ln"><span>عليّ</span><b class="' + (owe ? 'neg' : '') + '">' + fm(owe) + '</b></div>' +
      '<div class="ln"><span>لي عند الناس</span><b>' + fm(owed) + '</b></div><div class="rw"><button class="bt" data-dn="1">+ دين / سلفة</button></div></div>' +
      ds.map(function (d, i) {
        if (!d || typeof d !== 'object') return '';
        var amt = num(d.amt), r = owedLeft(d), pd = amt - r, c = counted(d), st = '', b;
        if (c) st = '<div class="mut" style="margin-top:4px">' + ic('check', 's') + ' محسوب في متبقي ' + esc(per(c.k)) + ' (' + sg(c.a) + ')</div>';
        else if ((b = blockOf(d.date, D.pay, d.nx)) && !closed(b.y, b.m)) st = '<div class="rw" style="margin-top:6px"><button class="bt g" data-dc="' + i + '">تسجيله في متبقي ' + esc(covName(b.m)) + '</button></div>';
        return '<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><div style="min-width:0"><b>' + esc(t(d.who)) + ' • ' + esc(t(d.what)) + '</b>' +
          '<div class="mut">' + (d.dir === 'owe' ? 'عليّ' : 'لي') + ' • ' + esc(t(d.date)) + (d.why ? ' • السبب: ' + esc(d.why) : '') + '</div></div><b>' + fm(amt) + '</b></div>' +
          '<div class="bar"><i data-w="' + (amt ? pd / amt * 100 : 0) + '"></i></div>' +
          '<div class="mut" style="margin-top:6px">' + (r > 0 ? (d.dir === 'owe' ? 'سددتي' : 'استلمتي') + ' ' + fm(pd) + ' • باقي ' + fm(r) : 'خلص ' + ic('check', 's')) + '</div>' + st +
          '<div class="rw">' + (r > 0 ? '<button class="bt" data-dp="' + i + '">' + (d.dir === 'owe' ? 'سدّدت دفعة' : 'استلمت دفعة') + '</button>' : '') + '<button class="bt g" data-de="' + i + '">تعديل</button></div></div>';
      }).join('');
  };

  /* the loan sheet: the old fields and a switch that says whether the money moves the remaining of the period of the date */
  W.dsheet = function (i) {
    var e = i != null, d = e ? D.debts[i] : { dir: 'owe', who: '', what: '', why: '', amt: '', date: today(), pays: [] };
    var cur = e ? counted(d) : null, fz = e && frozen(d), want = e ? (cur ? '1' : '0') : '1';
    $('shb').innerHTML = '<h3>' + (e ? 'تعديل الدين' : 'دين / سلفة') + '</h3><label>النوع</label><select id="d1"><option value="owe" ' + (d.dir == 'owe' ? 'selected' : '') + '>عليّ (تسلفت / أدين)</option>' +
      '<option value="owed" ' + (d.dir == 'owed' ? 'selected' : '') + '>لي (سلّفت أحد)</option></select><label>مع من؟</label><input id="d2" value="' + esc(d.who) + '">' +
      '<label>ايش هو؟</label><input id="d3" value="' + esc(d.what) + '"><label>ليش؟</label><input id="d4" value="' + esc(d.why) + '"><label>المبلغ</label>' +
      '<input id="d5" type="number" inputmode="decimal" value="' + (d.amt || '') + '"><label>التاريخ</label><input id="d6" type="date" value="' + esc(d.date || '') + '">' +
      '<label id="d7l" for="d7"></label><select id="d7"><option value="1">نعم</option><option value="0">لا</option></select><div class="mut" id="d7n" aria-live="polite" style="margin-top:4px"></div>' +
      '<div class="rw"><button class="bt" id="ds">حفظ</button>' + (e ? '<button class="bt d" id="dd">حذف</button>' : '') + '<button class="bt g" id="dc">إلغاء</button></div>' +
      '<div class="mut" id="ddn" aria-live="polite" style="margin-top:6px"></div>';
    openSh(); $('dc').onclick = closeSh;
    var sel = $('d7');
    function sync() {
      var dir = $('d1').value, a = num($('d5').value), b = blockOf($('d6').value || today(), D.pay, d.nx), op = !!b && !closed(b.y, b.m), n = $('d7n'), where = b ? per(key(b.y, b.m)) : '';
      $('d7l').textContent = dir === 'owed' ? 'ينخصم من متبقي الفترة؟' : 'يضاف لمتبقي الفترة؟';
      if (fz) { sel.value = '1'; sel.disabled = true; n.textContent = 'انحسب في ' + per(cur.k) + ' (فترة مقفلة) وما يتغير.'; return; }
      sel.disabled = !op; sel.value = op ? want : '0';
      if (!b) n.textContent = '';
      else if (!op) n.textContent = 'فترة هذا التاريخ (' + where + ') مقفلة: ما يتغير شي فيها.';
      else if (sel.value === '1') n.textContent = a ? (dir === 'owed' ? 'المتبقي ينقص ' : 'المتبقي يزيد ') + fm(a) + ' في ' + where + '.' : 'يتحسب في ' + where + '.';
      else n.textContent = 'ما يتغير متبقي ' + where + '.';
    }
    sel.onchange = function () { want = sel.value; sync(); };
    ['d1', 'd5', 'd6'].forEach(function (id) { $(id).oninput = sync; $(id).onchange = sync; });
    sync();
    $('ds').onclick = function () {
      var a = +$('d5').value || 0; if (a <= 0) return;
      var o = Object.assign({}, d, { id: d.id || 'd' + Date.now(), dir: $('d1').value, who: $('d2').value.trim() || '—', what: $('d3').value.trim() || 'سلفة', why: $('d4').value.trim(), amt: a, date: $('d6').value || today(), pays: Array.isArray(d.pays) ? d.pays : [] });
      var before = d.cn ? d.cn.k + '|' + d.cn.a : '', r = DB.apply(o, !sel.disabled && sel.value === '1', D.pay);
      D.debts = D.debts || []; if (e) D.debts[i] = o; else D.debts.push(o);
      save(); closeSh(); render();
      if (r === 'on' && before !== o.cn.k + '|' + o.cn.a) tell(o.cn);   // only a counting that is new or changed gets the toast
    };
    if (e) $('dd').onclick = function () {
      var all = [], note = $('ddn'), fzn = false, opn = false;
      if (counted(d)) all.push(d.cn);
      (d.pays || []).forEach(function (p) { if (p && valid(p.cn)) all.push(p.cn); });
      if (!this.dataset.s) {
        this.dataset.s = 1; this.textContent = 'تأكيد الحذف';
        all.forEach(function (c) { var q = parts(c.k); if (closed(q.y, q.m)) fzn = true; else opn = true; });
        note.textContent = (opn ? 'حذف الدين يلغي حسابه في متبقي الفترة. ' : '') + (fzn ? 'وحسابه في الفترات المقفلة يبقى كبند عادي فيها.' : '');
        return;
      }
      DB.settle(D, d); D.debts.splice(i, 1); save(); closeSh(); render();
    };
  };

  /* a payment: on a loan she took it is an expense of the current period (as before); on a loan she gave it is money that comes back into the current period */
  W.dpsheet = function (i) {
    var d = D.debts[i], r = owedLeft(d), owe = d.dir === 'owe';
    if (!Array.isArray(d.pays)) d.pays = [];
    $('shb').innerHTML = '<h3>' + (owe ? 'سداد دفعة' : 'استلام دفعة') + ' — ' + esc(d.who) + '</h3><p class="mut">المتبقي ' + fm(r) + '</p><label>المبلغ</label>' +
      '<input id="z1" type="number" inputmode="decimal" value="' + r + '"><label>' + (owe ? 'تسجيلها كمصروف في الفترة الحالية؟' : 'تسجيلها كدخل في الفترة الحالية؟') + '</label>' +
      '<select id="z2"><option value="1">نعم</option><option value="0">لا</option></select><div class="rw"><button class="bt" id="zs">حفظ</button><button class="bt g" id="zc">إلغاء</button></div>';
    openSh(); $('zc').onclick = closeSh;
    $('zs').onclick = function () {
      var a = Math.min(r, +$('z1').value || 0); if (a <= 0) return;
      var p = { d: today(), a: a }, cb = curBlock(), yes = $('z2').value === '1';
      d.pays.push(p);
      if (owe && yes) { newYear(cb.y); D.yrs[cb.y].m[cb.m].x.push(['سداد دين: ' + d.who, a, 1, 0, d.what, '', '', '', 'debt', 0]); }
      if (!owe && yes) p.cn = { k: key(cb.y, cb.m), a: r2(a) };
      save(); closeSh(); render(); burst(innerWidth / 2, innerHeight / 2, 18);
      if (p.cn) tell(p.cn);
    };
  };

  /* the buttons: "count it" on a card, and the loans line of the Month card (it opens this page) */
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-dc],[data-dbgo]') : null, d, r;
    if (!b) return;
    if (b.dataset.dbgo) { if (typeof go === 'function') go('p'); return; }
    d = D.debts && D.debts[+b.dataset.dc]; if (!d) return;
    r = DB.count(d, D.pay);
    if (r === 'on') { save(); render(); tell(d.cn); } else if (r === 'closed') cantTell();
  });
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
