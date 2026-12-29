/* goals.js: the goals are savings boxes (صناديق), and every occasion can have a box too.
   A box collects money month by month. On a goal's card (and in an occasion's sheet) there is a row of month chips: a month she ticks puts that
   month's amount into the box AND shows in that month's items on the Month page as a paid line. The line is drawn from the box, it is not a second
   copy: change or remove the tick and the line follows. A goal's box may go past the price (nothing is capped); an occasion's box has no limit at all.
   A box is held by a goal (D.goals[i]) or by an occasion (D.ev.b[key]). It keeps these fields, all optional, so data saved by older versions opens as an empty box:
     mo   the amount that goes in when she ticks a month in one tap (a goal: set in its sheet; an occasion: the last amount she typed)
     o    money that was already in the box when she made it (goals only; it is not a line in any month)
     k    { 'YYYY-B': amount }  the months she ticked; B is the pay-period number, the same one the chips of the Month page use
   The balance of a box is o + the sum of k. The lines of a goal count as savings; the lines of an occasion do not (the rule the planned occasion savings already follow).
   Months are locked once they are over (fixed.js): a tick can still be ADDED to a closed month (it is recorded as paid, like any new entry), but a tick
   that is already there is not changed or removed. A "ref" names a box: 'g:<index of the goal>' or 'e:<key of the occasion>'.
   GB (first half) is numbers only and runs in node tests; the chips, the amount sheet and the goals page (second half) are the page. */
(function (W) {
  'use strict';

  /* ---------- the box, as numbers ---------- */
  var KEY = /^\d{4}-(?:[1-9]|1[0-2])$/;
  function num(v) { v = +v; return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function key(y, m) { return (y | 0) + '-' + (m | 0); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  /* the ticks, cleaned: a damaged key or amount (from an old backup, say) is simply left out */
  function ticks(g) {
    var k = g && g.k, out = {}, s, v;
    if (!k || typeof k !== 'object' || Array.isArray(k)) return out;
    for (s in k) if (KEY.test(s) && (v = num(k[s]))) out[s] = v;
    return out;
  }
  function bal(g) { var t = num(g && g.o), k = ticks(g), s; for (s in k) t += k[s]; return r2(t); }
  function price(g) { return num(g && g.p); }
  function mo(g) { return num(g && g.mo); }
  function over(g) { var p = price(g); return p ? Math.max(0, r2(bal(g) - p)) : 0; }
  function left(g) { return Math.max(0, r2(price(g) - bal(g))); }
  function pct(g) { var p = price(g); return p ? bal(g) / p * 100 : 0; }
  function ready(g) { var p = price(g); return p > 0 && bal(g) >= p; }
  /* whole months still needed at the monthly amount (0 when it is full, or there is no price or no monthly amount) */
  function months(g) { var m = mo(g); return ready(g) || !m || !price(g) ? 0 : Math.ceil(left(g) / m - 1e-9); }
  /* a count of months the way it is said: شهر، شهرين، 3 أشهر … 10 أشهر، 11 شهراً */
  function monthsText(n) { n = Math.max(0, Math.round(n)); return n === 1 ? 'شهر' : n === 2 ? 'شهرين' : n >= 3 && n <= 10 ? n + ' أشهر' : n + ' شهراً'; }
  function sum(list) { var t = 0, i; for (i = 0; list && i < list.length; i++) if (list[i] && !list[i].done) t += bal(list[i]); return r2(t); }
  /* one month's tick, read straight from the map (the month page asks for it many times a second, so no cleaning of the whole map here) */
  function tick(g, y, m) { var k = g && g.k, s = key(y, m); return k && typeof k === 'object' && !Array.isArray(k) && KEY.test(s) ? num(k[s]) : 0; }
  function on(g, y, m) { return tick(g, y, m) > 0; }
  /* amount > 0 ticks the month with that amount, anything else takes the tick off; returns true when the month is ticked */
  function set(g, y, m, a) {
    var k = ticks(g), s = key(y, m); a = num(a);
    if (a) k[s] = a; else delete k[s];
    g.k = k; return !!a;
  }

  /* ---------- who holds a box ---------- */
  /* the holder of a ref, or null; with make an occasion's holder is created when it is not there yet */
  function boxOf(D, ref, make) {
    var s = String(ref), id = s.slice(2), g, B;
    if (!D || s.charAt(1) !== ':' || !id) return null;
    if (s.charAt(0) === 'g') { g = D.goals && D.goals[+id]; return g && typeof g === 'object' ? g : null; }
    if (s.charAt(0) !== 'e') return null;
    B = D.ev && D.ev.b;
    if (!B || typeof B !== 'object' || Array.isArray(B)) { if (!make) return null; D.ev = D.ev || {}; B = D.ev.b = {}; }
    if (has(B, id) && B[id] && typeof B[id] === 'object') return B[id];
    return make ? (B[id] = {}) : null;
  }
  /* what a box is called: the goal's name, or the occasion's (the live name when the occasions code is there, else the name saved with the box) */
  function nameOf(D, ref) {
    var s = String(ref), h = boxOf(D, ref), id = s.slice(2), mt;
    if (s.charAt(0) === 'e') { mt = typeof W.evMeta === 'function' ? W.evMeta(id) : null; return (mt && mt.n) || (h && h.n) || id; }
    return (h && h.n) || 'هدف';
  }
  /* the occasion boxes that hold money, biggest first */
  function occList(D) {
    var B = D && D.ev && D.ev.b, out = [], id, b;
    if (!B || typeof B !== 'object' || Array.isArray(B)) return out;
    for (id in B) if (has(B, id) && B[id] && typeof B[id] === 'object' && (b = bal(B[id])) > 0) out.push({ key: id, bal: b });
    return out.sort(function (a, c) { return c.bal - a.bal; });
  }
  function occSum(D) { var t = 0; occList(D).forEach(function (x) { t += x.bal; }); return r2(t); }

  /* ---------- the lines a month shows ---------- */
  /* rows() of the page asks for these: one paid saving line for every box that has a tick in this month (year y, pay-period block m).
     bx is the ref of the box, k is a key that cannot clash with an item or an extra; occasion lines start with 'ev_', so the savings total skips them */
  function lineRow(k, n, a, ro, ref) { return { k: k, n: n, a: a, p: 1, c: 2, g: 'save', dd: 0, ro: ro, pa: '', via: 0, x: 0, fx: 0, bx: ref }; }
  function lines(D, y, m) {
    var out = [], s = key(y, m), L = D && D.goals, B = D && D.ev && D.ev.b, i, a, id, j = 0, h;
    for (i = 0; L && i < L.length; i++) {
      h = L[i]; a = h && h.k && typeof h.k === 'object' && !Array.isArray(h.k) && KEY.test(s) ? num(h.k[s]) : 0;
      if (a) out.push(lineRow('gl_' + i, 'هدف: ' + nameOf(D, 'g:' + i), a, 300 + i, 'g:' + i));
    }
    if (B && typeof B === 'object' && !Array.isArray(B)) for (id in B) if (has(B, id)) {
      h = B[id]; a = h && h.k && typeof h.k === 'object' && !Array.isArray(h.k) && KEY.test(s) ? num(h.k[s]) : 0;
      if (a) out.push(lineRow('ev_b_' + id.replace(/[^a-z0-9_]/gi, '_'), 'مناسبة: ' + nameOf(D, 'e:' + id), a, 400 + j, 'e:' + id));
      j++;
    }
    return out;
  }
  /* the holder is about to be deleted: every tick that sits in a year the app has becomes an ordinary paid line of that month, so no month changes.
     A goal's ticks become saving lines (the savings total stays the same); an occasion's become extra lines (it never counted as savings). Returns how many. */
  function settle(D, ref) {
    var h = boxOf(D, ref), t = ticks(h), s, p, Y, b, n = 0, goal = String(ref).charAt(0) === 'g', nm = nameOf(D, ref);
    for (s in t) {
      p = s.split('-'); Y = D.yrs && D.yrs[+p[0]]; b = +p[1];
      if (!Y || !Y.m || !Y.m[b]) continue;
      if (!Y.m[b].x) Y.m[b].x = [];
      Y.m[b].x.push([(goal ? 'ادخار: ' : 'مناسبة: ') + nm, t[s], 1, goal ? 2 : 4, '', '', '', '', goal ? 'save' : 'gift']);
      n++;
    }
    return n;
  }

  var GB = { num: num, key: key, ticks: ticks, bal: bal, price: price, mo: mo, over: over, left: left, pct: pct, ready: ready, months: months, monthsText: monthsText, sum: sum, tick: tick, on: on, set: set,
    boxOf: boxOf, nameOf: nameOf, occList: occList, occSum: occSum, lines: lines, settle: settle };
  W.GB = GB;
  if (typeof document === 'undefined') return;

  /* ---------- the page ---------- */
  var GY = {}, GBL = '';   // the year each box shows (kept only while the page lives) and the chip she just ticked (so only it pops)
  var LOCKED = 'هذا الشهر مقفل: المبلغ اللي دخل الصندوق فيه ما يتعدل ولا ينشال.';
  var CSS = '.gb-yr{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:12px}.gb-yr b{min-width:56px;text-align:center;font-size:14px}' +
    '.gb-pg{width:44px;height:44px;border-radius:50%;border:1px solid var(--ln);background:var(--card);color:var(--ink);display:grid;place-items:center;cursor:pointer;padding:0}' +
    '.gb-pg svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}.gb-pg[disabled]{opacity:.35;cursor:default}' +
    '.gb-ms{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px}' +
    '.gb-m{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:50px;padding:6px 4px;border-radius:12px;border:1.5px solid var(--ln);background:var(--card);color:var(--ink);font:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:transform .2s,background .3s,border-color .3s}' +
    '.gb-m small{font-size:11px;font-weight:700;min-height:14px;line-height:14px}.gb-m.cur{border-color:var(--ac2)}.gb-m.cur b::after{content:" \\25CF";color:var(--ac2);font-size:9px}' +
    '.gb-m.on{background:linear-gradient(135deg,#EBD49A,#D8B66A);border-color:#D8B66A;color:#1E1536}.gb-m.on.cur b::after{color:#4B2F86}' +
    '.gb-m.on.new{animation:gb-pop .55s cubic-bezier(.3,1.5,.5,1)}@keyframes gb-pop{0%{transform:scale(.8)}60%{transform:scale(1.14)}100%{transform:scale(1)}}' +
    '.gb-m:active{transform:scale(.94)}.gb-h{margin-top:8px}.bar.gold i{background:linear-gradient(90deg,#B8913F,#D8B66A,#EBD49A)}' +
    '.gb-top{display:flex;justify-content:space-between;gap:8px}.gb-pr{text-align:end;flex:none}.gb-pr .tag{display:block;margin-top:4px}' +
    '.gb-sg{margin-top:6px}.gb-w{margin-top:2px}.gb-bal{display:flex;align-items:center;gap:6px;font-size:14px}.gb-bal b{font-size:16px}' +
    '.gb-ed{margin-top:10px;padding:10px 12px 12px;border-radius:14px;border:1px solid var(--ln);background:var(--bg)}.gb-ed label{margin-top:0}';
  function css() {
    if (document.getElementById('gb-css')) return;
    var s = document.createElement('style'); s.id = 'gb-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s);
  }
  var ARW = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6"/></svg>', ARL = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 6l-6 6 6 6"/></svg>';

  function isEv(ref) { return String(ref).charAt(0) === 'e'; }
  function closed(y, m) { return typeof fxLocked === 'function' && fxLocked(y, m); }
  function yearOf(ref, cbk) { return GY[ref] != null ? GY[ref] : cbk.y; }
  function yearBounds(cbk) { var ys = Object.keys(D.yrs).map(Number).filter(isFinite); return [Math.min.apply(null, ys.concat([cbk.y])), cbk.y + 3]; }
  /* the target an occasion already has (the "how much do you want to put aside" field of its sheet), shown beside the box, never a limit */
  function targetOf(ref) { return isEv(ref) && typeof W.evBoxTarget === 'function' ? GB.num(W.evBoxTarget(String(ref).slice(2))) : 0; }

  /* the month chips of one box: the year she is looking at, twelve chips, a ticked one shows what went in */
  function chipsHtml(h, ref, cbk) {
    var y = yearOf(ref, cbk), b = yearBounds(cbk), out, m, a, on, cur, k, e = esc(ref), any = Object.keys(GB.ticks(h)).length > 0, hint;
    out = '<div class="gb-yr"><button type="button" class="gb-pg" data-gy="' + e + '|-1" aria-label="السنة السابقة"' + (y <= b[0] ? ' disabled' : '') + '>' + ARW + '</button><b>' + y + '</b>' +
      '<button type="button" class="gb-pg" data-gy="' + e + '|1" aria-label="السنة التالية"' + (y >= b[1] ? ' disabled' : '') + '>' + ARL + '</button></div><div class="gb-ms">';
    for (m = 1; m <= 12; m++) {
      a = GB.tick(h, y, m); on = a > 0; cur = cbk.y === y && cbk.m === m; k = ref + '|' + y + '|' + m;
      out += '<button type="button" class="gb-m' + (on ? ' on' : '') + (cur ? ' cur' : '') + (GBL === k ? ' new' : '') + '" data-gk="' + esc(k) + '" aria-pressed="' + on + '" title="راتب ' + payName(m) + '" aria-label="' +
        covName(m) + ' ' + covYear(y, m) + (on ? '، دخل ' + fm(a) : '، ما دخل شي') + '"><b>' + covName(m) + '</b><small>' + (on ? fm(a) : '') + '</small></button>';
    }
    hint = isEv(ref)
      ? (any ? 'اضغطي على شهر معلّم لتعديل مبلغه أو إزالته. المبلغ يظهر في بنود الشهر نفسه.' : 'اضغطي على الشهر اللي حطيتي فيه مبلغ للمناسبة، وينضاف في بنود ذاك الشهر. الصندوق ما له حد.')
      : (any ? 'اضغطي على شهر معلّم لتعديل مبلغه أو إزالة التشك. المبلغ يظهر في بنود الشهر نفسه.' : 'اضغطي على الشهر اللي دخل فيه المبلغ: ينضاف كبند ادخار في بنود ذاك الشهر ويزيد الصندوق. وعادي لو تعدّى المطلوب.');
    return out + '</div><div class="mut gb-h">' + hint + '</div>';
  }

  function cardHtml(g, i, cbk, sv, emg) {
    var done = !!g.done, p = GB.price(g), b = GB.bal(g), ok = !done && GB.ready(g), ov = GB.over(g), m = GB.mo(g), mo0 = S.goal / 12, st, ex = '';
    var pc = done ? 100 : p ? Math.min(100, b / p * 100) : 0;
    if (done) st = 'تم شراؤه ' + ic('check', 's');
    else if (!p) st = 'السعر غير محدد، حدّديه من «تعديل» عشان يحسب الصندوق';
    else if (ok) st = 'اكتمل الصندوق ' + ic('check', 's') + ' فيه ' + fm(b) + (ov > 0 ? ' • زاد عن المطلوب بـ ' + fm(ov) : ' • تقدرين تشترينه الحين');
    else st = 'في الصندوق ' + fm(b) + ' من ' + fm(p) + ' (' + Math.floor(GB.pct(g)) + '%) • باقي ' + fm(p - b) + (m ? ' • حوالي ' + monthsText(GB.months(g)) + ' بمبلغ ' + fm(m) + ' شهرياً' : ' • المبلغ الشهري غير محدد');
    if (!done && p) {
      if (ok) {
        ex = sv >= p ? 'بعد الشراء يبقى ادخارك ' + fm(sv - p) + (sv - p < emg ? ' ' + ic('warn', 's') + ' أقل من صندوق الطوارئ (' + fm(emg) + ' = 3 أشهر التزامات)' : '')
          : ic('warn', 's') + ' ادخارك المسجّل (' + fm(sv) + ') أقل من سعره، راجعي تشك بنود الادخار في الأشهر';
      } else if (g.td && /^\d{4}-\d{1,2}$/.test(g.td)) {
        var t = g.td.split('-').map(Number), nw = new Date(), ml = Math.max(1, (t[0] - nw.getFullYear()) * 12 + (t[1] - 1 - nw.getMonth())), nd = (p - b) / ml, cmp = m || mo0;
        ex = 'للوصول بـ' + AM[t[1] - 1] + ' ' + t[0] + ' تحتاجين ' + fm(nd) + ' شهرياً ' +
          (nd <= cmp ? ic('check', 's') + ' ضمن ' + (m ? 'مبلغ صندوقك الشهري' : 'معدل ادخارك') : ic('warn', 's') + ' أعلى من ' + (m ? 'مبلغ صندوقك الشهري (' : 'معدل ادخارك (') + fm(cmp) + ')');
      }
    }
    return '<div class="card' + (ok ? ' gl' : '') + '"><div class="gb-top"><div style="min-width:0"><b>' + esc(g.n) + '</b><div class="mut">' + esc(g.b || 'بدون براند') +
      (SAFE.link(g.u) ? ' • ' + SAFE.anchor(g.u, 'الرابط') : '') + '</div></div><div class="gb-pr"><b>' + fm(p) + '</b>' +
      (ov > 0 && !done ? '<span class="tag t1">زيادة ' + fm(ov) + '</span>' : '') + '</div></div>' +
      '<div class="bar' + (ok || done ? ' gold' : '') + '"><i data-w="' + pc + '"></i></div><div class="mut gb-sg">' + st + '</div>' + (ex ? '<div class="mut" style="margin-top:4px">' + ex + '</div>' : '') +
      (done ? '' : chipsHtml(g, 'g:' + i, cbk)) +
      '<div class="rw">' + (done ? '' : '<button class="bt" data-gb="' + i + '"' + (ok ? '' : ' disabled style="opacity:.45"') + '>اشتريته</button>') + '<button class="bt g" data-ge="' + i + '">تعديل</button></div></div>';
  }

  function goalsPg() {
    css();
    var cbk = curBlock(), sv = savings(), bx = GB.sum(D.goals), v = 0, emg, h, k;
    if (D.yrs[cbk.y]) { k = S; S = D.yrs[cbk.y]; v = rows(cbk.m).filter(function (o) { return o.c == 0 && !isW(o) && !o.lp; }).reduce(function (q, o) { return q + o.a; }, 0); S = k; }
    emg = 3 * v;
    h = '<div class="card"><div class="mut">' + ic('box', 's') + ' في صناديق أهدافك</div><div class="big"><span data-c="' + bx + '">0</span> <small class="mut">ريال</small></div>' +
      (D.goals.length ? '<div class="mut">ادخارك المسجّل ' + fm(sv) + (bx > sv ? ' • ' + ic('warn', 's') + ' صناديقك أكثر منه بـ ' + fm(bx - sv) : ' • غير موزّع على صناديق ' + fm(sv - bx)) + '</div>' : '') +
      '<div class="mut" style="margin-top:4px">كل شهر تعلّمينه ينضاف كبند ادخار في بنود ذاك الشهر، ويزيد الصندوق.</div></div>';
    h += D.goals.map(function (g, i) { return cardHtml(g, i, cbk, sv, emg); }).join('') || '<div class="card empty"><i class="eic">' + ic('target') + '</i><b>ما فيه أهداف بعد</b><p class="mut">لكل هدف صندوق تجمعين فيه شهرياً.</p><button class="bt" data-empty-add="1">+ إضافة هدفك الأول</button></div>';
    h += waitHtml(); $('app').innerHTML = h; GBL = '';
  }

  /* the goal's sheet: what it is, its price and the box (monthly amount, money already in it) */
  function gsheet(i) {
    var g = i == null ? { n: '', b: '', p: '', u: '' } : D.goals[i], tk = Object.keys(GB.ticks(g)).length;
    css();
    $('shb').innerHTML = '<h3>' + (i == null ? 'هدف جديد' : 'تعديل الهدف') + '</h3><label>الاسم</label><input id="g1" value="' + esc(g.n) + '"><label>البراند</label><input id="g2" value="' + esc(g.b) + '">' +
      '<label>السعر</label><input id="g3" type="number" inputmode="decimal" value="' + (g.p || '') + '"><label>المبلغ الشهري للصندوق</label><input id="g6" type="number" inputmode="decimal" value="' + (GB.mo(g) || '') + '">' +
      '<label>موجود في الصندوق من قبل (اختياري)</label><input id="g7" type="number" inputmode="decimal" value="' + (GB.num(g.o) || '') + '">' +
      '<label>تاريخ مستهدف (اختياري)</label><input id="g5" type="month" value="' + esc(g.td || '') + '"><div class="mut" id="g8" style="margin-top:6px" aria-live="polite"></div>' +
      '<label>الرابط</label><input id="g4" type="url" value="' + esc(g.u) + '" placeholder="https://…"><div class="rw"><button class="bt" id="gs">حفظ</button>' + (i == null ? '' : '<button class="bt d" id="gd">حذف</button>') + '<button class="bt g" id="gc">إلغاء</button></div>' +
      '<div class="mut" id="g9" style="margin-top:6px" aria-live="polite"></div>';
    openSh(); $('gc').onclick = closeSh;
    /* a hint that follows what she types: how long the box takes at that amount, or what the target month needs */
    function hint() {
      var p = +$('g3').value || 0, m = +$('g6').value || 0, o = +$('g7').value || 0, td = $('g5').value, left = Math.max(0, p - o - (i == null ? 0 : GB.bal(Object.assign({}, g, { o: 0 }))));
      var t = '';
      if (p > 0 && left > 0 && /^\d{4}-\d{1,2}$/.test(td)) {
        var a = td.split('-').map(Number), nw = new Date(), ml = Math.max(1, (a[0] - nw.getFullYear()) * 12 + (a[1] - 1 - nw.getMonth()));
        t = 'للوصول بـ' + AM[a[1] - 1] + ' ' + a[0] + ' يلزم ' + fm(left / ml) + ' شهرياً';
      } else if (p > 0 && left > 0 && m > 0) t = 'يكتمل الصندوق بعد حوالي ' + monthsText(Math.ceil(left / m - 1e-9));
      $('g8').textContent = t;
    }
    ['g3', 'g5', 'g6', 'g7'].forEach(function (id) { $(id).addEventListener('input', hint); }); hint();
    $('gs').onclick = function () {
      var u = $('g4').value.trim(); if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
      var o = Object.assign({}, g, { n: $('g1').value.trim() || 'هدف', b: $('g2').value.trim(), p: +$('g3').value || 0, u: u, td: $('g5').value || '', mo: GB.num($('g6').value), o: GB.num($('g7').value), done: g.done || 0 });
      if (i == null) D.goals.push(o); else D.goals[i] = o;
      save(); closeSh(); render();
    };
    if (i != null) $('gd').onclick = function () {
      if (!this.dataset.s) {
        this.dataset.s = 1; this.textContent = 'تأكيد الحذف';
        if (tk) $('g9').textContent = 'المبالغ اللي دخلت هذا الصندوق تبقى في أشهرها كبنود ادخار عادية، وما يتغير شي في ميزانية أي شهر.';
        return;
      }
      GB.settle(D, 'g:' + i); D.goals.splice(i, 1); GY = {}; save(); closeSh(); render();
    };
  }

  /* writes one month of a box (an amount > 0 ticks it, anything else takes the tick off); returns whether the box was already full before.
     The first amount of a goal's box becomes its monthly amount; an occasion's box remembers the last amount she typed. */
  function put(ref, y, m, a) {
    var h = GB.boxOf(D, ref, true), was;
    if (!h) return false;
    was = GB.ready(h);
    if (a > 0) {
      if (isEv(ref)) { h.mo = GB.num(a); if (!h.n) h.n = GB.nameOf(D, ref); }
      else if (!GB.mo(h)) h.mo = GB.num(a);
    }
    GB.set(h, y, m, a); save();
    return was;
  }
  function tell(a, m) {
    try { if (typeof fxToast === 'function') fxToast(a > 0 ? 'انضاف ' + fm(a) + ' لبنود ' + covName(m) : 'انشال المبلغ من بنود ' + covName(m), a > 0 ? 'check' : ''); } catch (e) { }
  }

  /* one month of one box, in the bottom sheet: change what went in, or take the tick off (the Month page opens this for a line, a goal's chip opens it for a closed month) */
  function ksheet(ref, y, m) {
    var h = GB.boxOf(D, ref) || {}, on = GB.on(h, y, m), cur = GB.tick(h, y, m) || GB.mo(h) || '', lock = closed(y, m), ev = isEv(ref);
    css();
    $('shb').innerHTML = '<h3>' + esc(GB.nameOf(D, ref)) + ' • ' + covName(m) + ' ' + covYear(y, m) + '</h3><label>المبلغ اللي دخل الصندوق هذا الشهر</label><input id="f1" type="number" inputmode="decimal" value="' + cur + '">' +
      '<div class="mut" style="margin-top:6px">' + (lock ? ic('lock', 's') + ' الشهر مقفل: يتسجّل المبلغ فيه كمدفوع، وبعدها ما يتعدل ولا ينشال.' : 'يظهر في بنود ' + covName(m) + (ev ? '.' : ' كبند ادخار.')) + '</div>' +
      '<div class="rw"><button class="bt" id="gks">حفظ</button>' + (on ? '<button class="bt d" id="gkr">إزالة التشك</button>' : '') + '<button class="bt g" id="gkc">إلغاء</button></div>';
    openSh(); $('gkc').onclick = closeSh;
    function go(a) {
      var was = put(ref, y, m, a);
      closeSh(); GBL = a > 0 ? ref + '|' + y + '|' + m : ''; render(); tell(a, m);
      if (!ev) after(GB.boxOf(D, ref), was);
    }
    $('gks').onclick = function () { go(+$('f1').value || 0); };
    $('f1').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(+$('f1').value || 0); } });
    if (on) $('gkr').onclick = function () { go(0); };
  }

  /* a box inside another sheet (an occasion's): its own total and chips, and an amount editor that opens in place so what she typed in the sheet is not lost */
  function wrapInner(ref) {
    var h = GB.boxOf(D, ref) || {}, t = targetOf(ref);
    return '<div class="gb-bal">' + ic('box', 's') + ' <span>في الصندوق <b>' + fm(GB.bal(h)) + '</b> ريال' + (t > 0 ? ' • المستهدف ' + fm(t) : '') + '</span></div>' + chipsHtml(h, ref, curBlock()) + '<div class="gb-ex"></div>';
  }
  function gbBox(ref) { css(); return '<div class="gb-w" data-ref="' + esc(ref) + '">' + wrapInner(ref) + '</div>'; }
  function redrawW(w) { w.innerHTML = wrapInner(w.dataset.ref); GBL = ''; }
  function behind() { try { if (typeof V !== 'undefined' && V === 'e' && typeof evRedraw === 'function') evRedraw(); } catch (e) { } }
  function edit(w, ref, y, m) {
    var h = GB.boxOf(D, ref) || {}, on = GB.on(h, y, m), cur = GB.tick(h, y, m) || GB.mo(h) || '', lock = closed(y, m), ex = w.querySelector('.gb-ex'), k = esc(ref + '|' + y + '|' + m), inp;
    ex.innerHTML = '<div class="gb-ed"><label for="bxn">المبلغ اللي دخل الصندوق في ' + covName(m) + ' ' + covYear(y, m) + '</label><input id="bxn" type="number" inputmode="decimal" value="' + cur + '">' +
      '<div class="mut" style="margin-top:6px">' + (lock ? ic('lock', 's') + ' الشهر مقفل: يتسجّل المبلغ فيه كمدفوع، وبعدها ما يتعدل ولا ينشال.' : 'يظهر في بنود ' + covName(m) + '.') + '</div>' +
      '<div class="rw"><button type="button" class="bt" data-bx-ok="' + k + '">حفظ</button>' + (on ? '<button type="button" class="bt d" data-bx-rm="' + k + '">إزالة</button>' : '') + '<button type="button" class="bt g" data-bx-no="1">إلغاء</button></div></div>';
    inp = ex.querySelector('#bxn');
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var ok = ex.querySelector('[data-bx-ok]'); if (ok) ok.click(); } });
    try { inp.focus(); inp.select(); } catch (e) { }
  }

  /* when a tick fills the box for the first time */
  function after(g, was) {
    if (!g || was || !GB.ready(g)) return;
    try { burst(innerWidth / 2, innerHeight / 2, 44); } catch (e) { }
    try { if (typeof fxToast === 'function') fxToast('اكتمل صندوق «' + g.n + '»', 'party'); } catch (e) { }
  }

  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button') : null, d, a, ref, y, m, h, was, R, w, ny, lim, cbk, v, ex;
    if (!b || typeof D !== 'object' || !D || !D.goals) return;
    d = b.dataset;
    if (d.gy) {
      a = d.gy.split('|'); ref = a[0]; if (!isEv(ref) && !GB.boxOf(D, ref)) return;
      cbk = curBlock(); lim = yearBounds(cbk); ny = yearOf(ref, cbk) + (+a[1] || 0);
      if (ny < lim[0] || ny > lim[1]) return;
      GY[ref] = ny; w = b.closest('.gb-w');
      if (w) redrawW(w); else render();
    } else if (d.gk) {
      a = d.gk.split('|'); ref = a[0]; y = +a[1]; m = +a[2]; h = GB.boxOf(D, ref); w = b.closest('.gb-w');
      if (!isEv(ref) && (!h || h.done)) return;
      if (GB.on(h, y, m) && closed(y, m)) { try { fxToast(LOCKED, 'lock'); } catch (x) { } return; }   // a tick of a closed month stays as it is
      if (w) { edit(w, ref, y, m); return; }
      if (GB.on(h, y, m) || closed(y, m) || !GB.mo(h)) { ksheet(ref, y, m); return; }   // a ticked month, a closed one, or a box with no monthly amount yet asks for the amount
      R = b.getBoundingClientRect(); v = GB.mo(h);
      was = put(ref, y, m, v); GBL = d.gk; render();
      try { burst(R.left + R.width / 2, R.top + R.height / 2, 12); } catch (x) { }
      try { NAT.haptic(0); } catch (x) { }
      tell(v, m); after(h, was);
    } else if (d.bxOk !== undefined || d.bxRm !== undefined) {
      a = (d.bxOk !== undefined ? d.bxOk : d.bxRm).split('|'); ref = a[0]; y = +a[1]; m = +a[2]; w = b.closest('.gb-w'); if (!w) return;
      h = GB.boxOf(D, ref); ex = w.querySelector('.gb-ex');
      v = d.bxOk !== undefined ? (+(w.querySelector('#bxn') || {}).value || 0) : 0;
      if (h && GB.on(h, y, m) && closed(y, m)) { try { fxToast(LOCKED, 'lock'); } catch (x) { } return; }
      if (!v && !(h && GB.on(h, y, m))) { if (ex) ex.innerHTML = ''; return; }   // nothing typed for a month that has nothing: just close the editor
      put(ref, y, m, v); GBL = v > 0 ? ref + '|' + y + '|' + m : ''; redrawW(w); tell(v, m); behind();
    } else if (d.bxNo !== undefined) {
      w = b.closest('.gb-w'); ex = w && w.querySelector('.gb-ex'); if (ex) ex.innerHTML = '';
    }
  });

  W.goalsPg = goalsPg; W.gsheet = gsheet; W.gbBox = gbBox; W.gbOpen = ksheet;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
