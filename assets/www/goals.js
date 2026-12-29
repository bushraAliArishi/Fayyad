/* goals.js: the goals are savings boxes (صناديق).
   Every goal has its own box that collects money month by month. On the goal's card there is a row of month chips: a month she ticks
   puts that month's amount into the box, and the box may go past the price (nothing is capped): the card then says by how much.
   A goal keeps these fields (all optional, so goals saved by older versions open as an empty box and nothing is lost):
     mo   the monthly amount that goes in when she ticks a month
     o    money that was already in the box when she made it
     k    { 'YYYY-B': amount }  the months she ticked; B is the pay-period number, the same one the chips of the Month page use
   The balance of a box is o + the sum of k. Ticking a month never touches the budget: it only shares her savings out between her goals.
   GB (first half) is numbers only and runs in node tests; goalsPg, gsheet and the month chips (second half) are the page. */
(function (W) {
  'use strict';

  /* ---------- the box, as numbers ---------- */
  var KEY = /^\d{4}-(?:[1-9]|1[0-2])$/;
  function num(v) { v = +v; return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function key(y, m) { return (y | 0) + '-' + (m | 0); }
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
  function tick(g, y, m) { return ticks(g)[key(y, m)] || 0; }
  function on(g, y, m) { return tick(g, y, m) > 0; }
  /* amount > 0 ticks the month with that amount, anything else takes the tick off; returns true when the month is ticked */
  function set(g, y, m, a) {
    var k = ticks(g), s = key(y, m); a = num(a);
    if (a) k[s] = a; else delete k[s];
    g.k = k; return !!a;
  }
  var GB = { num: num, key: key, ticks: ticks, bal: bal, price: price, mo: mo, over: over, left: left, pct: pct, ready: ready, months: months, monthsText: monthsText, sum: sum, tick: tick, on: on, set: set };
  W.GB = GB;
  if (typeof document === 'undefined') return;

  /* ---------- the page ---------- */
  var GY = {}, GBL = '';   // the year each card shows (kept only while the page lives) and the chip she just ticked (so only it pops)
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
    '.gb-sg{margin-top:6px}';
  function css() {
    if (document.getElementById('gb-css')) return;
    var s = document.createElement('style'); s.id = 'gb-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s);
  }
  var ARW = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6"/></svg>', ARL = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 6l-6 6 6 6"/></svg>';

  function yearOf(i, cbk) { return GY[i] != null ? GY[i] : cbk.y; }
  function yearBounds(cbk) { var ys = Object.keys(D.yrs).map(Number).filter(isFinite); return [Math.min.apply(null, ys.concat([cbk.y])), cbk.y + 3]; }

  /* the month chips of one box: the year she is looking at, twelve chips, a ticked one shows what went in */
  function chipsHtml(g, i, cbk) {
    var y = yearOf(i, cbk), b = yearBounds(cbk), h, m, a, on, cur, k;
    h = '<div class="gb-yr"><button type="button" class="gb-pg" data-gy="' + i + '|-1" aria-label="السنة السابقة"' + (y <= b[0] ? ' disabled' : '') + '>' + ARW + '</button><b>' + y + '</b>' +
      '<button type="button" class="gb-pg" data-gy="' + i + '|1" aria-label="السنة التالية"' + (y >= b[1] ? ' disabled' : '') + '>' + ARL + '</button></div><div class="gb-ms">';
    for (m = 1; m <= 12; m++) {
      a = GB.tick(g, y, m); on = a > 0; cur = cbk.y === y && cbk.m === m; k = i + '|' + y + '|' + m;
      h += '<button type="button" class="gb-m' + (on ? ' on' : '') + (cur ? ' cur' : '') + (GBL === k ? ' new' : '') + '" data-gk="' + k + '" aria-pressed="' + on + '" title="راتب ' + payName(m) + '" aria-label="' +
        covName(m) + ' ' + covYear(y, m) + (on ? '، دخل ' + fm(a) : '، ما دخل شي') + '"><b>' + covName(m) + '</b><small>' + (on ? fm(a) : '') + '</small></button>';
    }
    return h + '</div>' + '<div class="mut gb-h">' + (GB.bal(g) > 0 ? 'اضغطي على شهر معلّم لتعديل مبلغه أو إزالة التشك.' : 'اضغطي على الشهر اللي دخل فيه المبلغ، ويزيد الصندوق. وعادي لو تعدّى المطلوب.') + '</div>';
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
      (g.u ? ' • <a href="' + esc(g.u) + '" target="_blank" rel="noopener noreferrer">الرابط</a>' : '') + '</div></div><div class="gb-pr"><b>' + fm(p) + '</b>' +
      (ov > 0 && !done ? '<span class="tag t1">زيادة ' + fm(ov) + '</span>' : '') + '</div></div>' +
      '<div class="bar' + (ok || done ? ' gold' : '') + '"><i data-w="' + pc + '"></i></div><div class="mut gb-sg">' + st + '</div>' + (ex ? '<div class="mut" style="margin-top:4px">' + ex + '</div>' : '') +
      (done ? '' : chipsHtml(g, i, cbk)) +
      '<div class="rw">' + (done ? '' : '<button class="bt" data-gb="' + i + '"' + (ok ? '' : ' disabled style="opacity:.45"') + '>اشتريته</button>') + '<button class="bt g" data-ge="' + i + '">تعديل</button></div></div>';
  }

  function goalsPg() {
    css();
    var cbk = curBlock(), sv = savings(), bx = GB.sum(D.goals), v = 0, emg, h, k;
    if (D.yrs[cbk.y]) { k = S; S = D.yrs[cbk.y]; v = rows(cbk.m).filter(function (o) { return o.c == 0 && !isW(o); }).reduce(function (q, o) { return q + o.a; }, 0); S = k; }
    emg = 3 * v;
    h = '<div class="card"><div class="mut">' + ic('box', 's') + ' في صناديق أهدافك</div><div class="big"><span data-c="' + bx + '">0</span> <small class="mut">ريال</small></div>' +
      (D.goals.length ? '<div class="mut">ادخارك المسجّل ' + fm(sv) + (bx > sv ? ' • ' + ic('warn', 's') + ' صناديقك أكثر منه بـ ' + fm(bx - sv) : ' • غير موزّع على صناديق ' + fm(sv - bx)) + '</div>' : '') +
      '<div class="mut" style="margin-top:4px">التشك في الصندوق يوزّع ادخارك على أهدافك، وما يغيّر ميزانية الشهر.</div></div>';
    h += D.goals.map(function (g, i) { return cardHtml(g, i, cbk, sv, emg); }).join('') || '<div class="card mut">ما أضفتِ أهداف بعد. اضغطي + لإضافة أول هدف، وكل هدف له صندوق يتجمّع فيه شهرياً.</div>';
    h += waitHtml(); $('app').innerHTML = h; GBL = '';
  }

  /* the goal's sheet: what it is, its price and the box (monthly amount, money already in it) */
  function gsheet(i) {
    var g = i == null ? { n: '', b: '', p: '', u: '' } : D.goals[i];
    css();
    $('shb').innerHTML = '<h3>' + (i == null ? 'هدف جديد' : 'تعديل الهدف') + '</h3><label>الاسم</label><input id="g1" value="' + esc(g.n) + '"><label>البراند</label><input id="g2" value="' + esc(g.b) + '">' +
      '<label>السعر</label><input id="g3" type="number" inputmode="decimal" value="' + (g.p || '') + '"><label>المبلغ الشهري للصندوق</label><input id="g6" type="number" inputmode="decimal" value="' + (GB.mo(g) || '') + '">' +
      '<label>موجود في الصندوق من قبل (اختياري)</label><input id="g7" type="number" inputmode="decimal" value="' + (GB.num(g.o) || '') + '">' +
      '<label>تاريخ مستهدف (اختياري)</label><input id="g5" type="month" value="' + esc(g.td || '') + '"><div class="mut" id="g8" style="margin-top:6px" aria-live="polite"></div>' +
      '<label>الرابط</label><input id="g4" type="url" value="' + esc(g.u) + '" placeholder="https://…"><div class="rw"><button class="bt" id="gs">حفظ</button>' + (i == null ? '' : '<button class="bt d" id="gd">حذف</button>') + '<button class="bt g" id="gc">إلغاء</button></div>';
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
    if (i != null) $('gd').onclick = function () { if (!this.dataset.s) { this.dataset.s = 1; this.textContent = 'تأكيد الحذف'; return; } D.goals.splice(i, 1); GY = {}; save(); closeSh(); render(); };
  }

  /* one month of one box: change what went in, or take the tick off */
  function ksheet(i, y, m) {
    var g = D.goals[i], on = GB.on(g, y, m), cur = GB.tick(g, y, m) || GB.mo(g) || '';
    css();
    $('shb').innerHTML = '<h3>' + esc(g.n) + ' • ' + covName(m) + ' ' + covYear(y, m) + '</h3><label>المبلغ اللي دخل الصندوق هذا الشهر</label><input id="f1" type="number" inputmode="decimal" value="' + cur + '">' +
      '<div class="rw"><button class="bt" id="gks">حفظ</button>' + (on ? '<button class="bt d" id="gkr">إزالة التشك</button>' : '') + '<button class="bt g" id="gkc">إلغاء</button></div>';
    openSh(); $('gkc').onclick = closeSh;
    function put(a) { var was = GB.ready(g); if (a > 0 && !GB.mo(g)) g.mo = GB.num(a); GB.set(g, y, m, a); save(); closeSh(); GBL = a > 0 ? i + '|' + y + '|' + m : ''; render(); after(g, was); }
    $('gks').onclick = function () { put(+$('f1').value || 0); };
    $('f1').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); put(+$('f1').value || 0); } });
    if (on) $('gkr').onclick = function () { put(0); };
  }

  /* when a tick fills the box for the first time */
  function after(g, was) {
    if (was || !GB.ready(g)) return;
    try { burst(innerWidth / 2, innerHeight / 2, 44); } catch (e) { }
    try { if (typeof fxToast === 'function') fxToast('اكتمل صندوق «' + g.n + '»', 'party'); } catch (e) { }
  }

  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button') : null, a, i, y, m, g, was, R;
    if (!b || typeof D !== 'object' || !D || !D.goals) return;
    if (b.dataset.gy) {
      a = b.dataset.gy.split('|'); i = +a[0]; if (!D.goals[i]) return;
      var cbk = curBlock(), lim = yearBounds(cbk), ny = yearOf(i, cbk) + (+a[1] || 0);
      if (ny < lim[0] || ny > lim[1]) return;
      GY[i] = ny; render();
    } else if (b.dataset.gk) {
      a = b.dataset.gk.split('|'); i = +a[0]; y = +a[1]; m = +a[2]; g = D.goals[i]; if (!g || g.done) return;
      if (GB.on(g, y, m) || !GB.mo(g)) { ksheet(i, y, m); return; }   // a ticked month (or a box with no monthly amount yet) asks for the amount
      was = GB.ready(g); R = b.getBoundingClientRect();
      GB.set(g, y, m, GB.mo(g)); save(); GBL = b.dataset.gk; render();
      try { burst(R.left + R.width / 2, R.top + R.height / 2, 12); } catch (x) { }
      try { NAT.haptic(0); } catch (x) { }
      after(g, was);
    }
  });

  W.goalsPg = goalsPg; W.gsheet = gsheet;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
