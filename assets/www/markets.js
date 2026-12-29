/* markets.js: gold and silver in riyals (kept live while the screen is open), a plain reading of the price against its recent
   range, a shop-price calculator, and a news list. Android build only; it opens from the gold button in the header (view 'k').

   Where the numbers come from (the phone does the requests, see Bridge.httpGet / HttpPolicy; the page never talks to the network):
   - live price: gold-api.com /price/XAU and /price/XAG, spot in US dollars per troy ounce, the source refreshes every 30 seconds
     and asks callers not to poll faster, so this page asks every 30 s at most (more slowly after failures);
   - history for the small chart and the reading: Yahoo Finance daily candles of the COMEX gold / silver futures (3 months). Futures
     trade a little above spot, so the series is scaled to sit on the live spot price (see rebase());
   - news: Google News RSS (Arabic, Saudi edition). Google allows that feed for personal, non-commercial use only.
   Riyal figures: the riyal is pegged to the dollar at 3.75, so  SAR per gram = USD per ounce x 3.75 / 31.1034768 x purity.
   These are market (spot) prices like the ones Saudi news sites quote for karat 21; a shop adds making charge, VAT and margin,
   which the calculator lets her add on top.

   Everything that comes from outside is shown with textContent / escaping only; news links open through NAT.open and only when
   they are https://news.google.com/ links. The market cache lives under its own key (mk1), apart from her budget data and backups.
   The reading is information drawn from price movement, not investment advice; the page says so next to it. */
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : this;

  /* ---------- constants ---------- */
  var PEG = 3.75;            // riyals per US dollar (official peg)
  var OZ = 31.1034768;       // grams in a troy ounce
  var LIM = { XAU: [200, 60000], XAG: [2, 3000] };   // a spot price outside these is treated as bad data
  var POLL = 30000;          // ms between price requests while the screen is open
  var HIST_TTL = 6 * 3600000;
  var METALS = [
    { id: 'gold', sym: 'XAU', yh: 'GC=F', n: 'الذهب', icon: 'gold', vol: 1.8,
      pur: [{ id: 'g21', l: 'عيار 21', d: '', f: 21 / 24 }] },
    { id: 'silver', sym: 'XAG', yh: 'SI=F', n: 'الفضة', icon: 'silver', vol: 3.0,
      pur: [{ id: 's999', l: '999', d: 'خالصة', f: 0.999 }, { id: 's958', l: '958', d: 'بريتانيا', f: 0.958 }, { id: 's925', l: '925', d: 'استرليني', f: 0.925 },
            { id: 's900', l: '900', d: 'عملات', f: 0.9 }, { id: 's875', l: '875', d: '', f: 0.875 }, { id: 's835', l: '835', d: '', f: 0.835 },
            { id: 's800', l: '800', d: '', f: 0.8 }, { id: 's750', l: '750', d: '', f: 0.75 }] }
  ];
  var ALLP = [];
  METALS.forEach(function (m) { m.pur.forEach(function (p) { ALLP.push({ id: p.id, metal: m.n, l: p.l, f: p.f, sym: m.sym }); }); });
  var NCATS = [['gold', 'الذهب والفضة', 'أسعار الذهب والفضة'], ['eco', 'الاقتصاد السعودي', 'الاقتصاد السعودي'], ['stk', 'الأسهم', 'سوق الأسهم السعودي'],
               ['sav', 'المال والادخار', 'الادخار والمال الشخصي'], ['off', 'العروض', 'عروض وتخفيضات']];

  /* ---------- small helpers (pure) ---------- */
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; }
  function std(a) { if (a.length < 2) return 0; var m = mean(a), s = 0; for (var i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return Math.sqrt(s / (a.length - 1)); }
  function pct(a, b) { return b ? (a / b - 1) * 100 : 0; }
  function E(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n2(x) { return (Math.round(x * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function sgn(x) { return x > 0 ? '+' : x < 0 ? '−' : ''; }
  function pcs(x) { return sgn(x) + Math.abs(x).toFixed(2) + '%'; }
  function perGram(usdOz, purity) { return usdOz * PEG / OZ * purity; }

  var UN = { s: ['ثانية', 'ثانيتين', 'ثوانٍ', 'ثانية'], m: ['دقيقة', 'دقيقتين', 'دقائق', 'دقيقة'], h: ['ساعة', 'ساعتين', 'ساعات', 'ساعة'], d: ['يوم', 'يومين', 'أيام', 'يومًا'] };
  function unit(n, k) { var f = UN[k]; return n === 1 ? f[0] : n === 2 ? f[1] : n <= 10 ? n + ' ' + f[2] : n + ' ' + f[3]; }
  /* "قبل 12 ثانية" */
  function ago(ms, now) {
    var s = Math.max(0, Math.round((now - ms) / 1000));
    if (s < 5) return 'الآن';
    if (s < 60) return 'قبل ' + unit(s, 's');
    var m = Math.floor(s / 60); if (m < 60) return 'قبل ' + unit(m, 'm');
    var h = Math.floor(m / 60); if (h < 24) return 'قبل ' + unit(h, 'h');
    return 'قبل ' + unit(Math.floor(h / 24), 'd');
  }
  /* the world metals market is shut from Friday evening to Sunday evening (New York); the window here is the part that holds in both winter and summer time */
  function marketClosed(ms) {
    var d = new Date(ms), wd = d.getUTCDay(), h = d.getUTCHours();
    return wd === 6 || (wd === 5 && h >= 22) || (wd === 0 && h < 22);
  }

  /* ---------- parsing what comes back ---------- */
  function parseSpot(text, sym) {
    var j; try { j = JSON.parse(text); } catch (e) { return null; }
    if (!j || j.symbol !== sym || !isNum(j.price)) return null;
    var lim = LIM[sym]; if (!lim || j.price < lim[0] || j.price > lim[1]) return null;
    var ts = Date.parse(j.updatedAt); if (!isFinite(ts)) ts = 0;
    return { usd: j.price, ts: ts };
  }
  /* Yahoo chart answer -> daily closes [seconds, close] (oldest first) and the live futures price */
  function parseHist(text) {
    var j; try { j = JSON.parse(text); } catch (e) { return null; }
    var r = j && j.chart && j.chart.result && j.chart.result[0];
    if (!r || !r.timestamp || !r.indicators || !r.indicators.quote || !r.indicators.quote[0]) return null;
    var ts = r.timestamp, cl = r.indicators.quote[0].close, pts = [];
    if (!ts || !cl || ts.length !== cl.length) return null;
    for (var i = 0; i < ts.length; i++) { if (isNum(ts[i]) && isNum(cl[i]) && cl[i] > 0) pts.push([ts[i], cl[i]]); }
    if (pts.length < 8) return null;
    pts.sort(function (a, b) { return a[0] - b[0]; });
    var m = r.meta || {}, n = pts.length, lastT = pts[n - 1][0], liveT = isNum(m.regularMarketTime) ? m.regularMarketTime : 0;
    /* the previous close is the candle before the one the live price belongs to. Yahoo normally ends the list with that
       (still open, or last traded) session; when its last candle is clearly an older day, that candle is the previous close */
    var same = !liveT || Math.abs(liveT - lastT) < 86400;
    return { pts: pts, live: isNum(m.regularMarketPrice) && m.regularMarketPrice > 0 ? m.regularMarketPrice : pts[n - 1][1], prev: pts[same ? n - 2 : n - 1][1] };
  }
  /* futures sit a little above spot: scale the whole series by spot / futures-now so the chart ends where the live price is */
  function rebase(h, spot) {
    var r = spot / h.live;
    if (!isFinite(r) || r < 0.9 || r > 1.1) return null;
    var pts = [], n = h.pts.length > 130 ? h.pts.slice(-130) : h.pts;
    for (var i = 0; i < n.length; i++) pts.push([n[i][0], Math.round(n[i][1] * r * 1000) / 1000]);
    return { r: r, pts: pts, prev: Math.round(h.prev * r * 1000) / 1000 };
  }

  /* ---------- change and reading ---------- */
  function mkChg(usd, ref, basis, age) { return { pct: pct(usd, ref), abs: usd - ref, basis: basis, ref: ref, age: age || 0 }; }
  /* change against the previous close (fresh history) or, without it, against the app's own oldest reading from the last day.
     A change measured over less than half an hour is not shown: it would only be noise. */
  function chgFrom(q, h, samples, idx, now) {
    if (!q) return null;
    if (h && isNum(h.prev) && h.prev > 0 && now - h.at < HIST_TTL) return mkChg(q.usd, h.prev, 'prev');
    var ns = now / 1000;
    for (var i = 0; i < samples.length; i++) {
      var age = ns - samples[i][0];
      if (age <= 86400 && age >= 1800) return mkChg(q.usd, samples[i][idx], 'own', age);
      if (age < 1800) break;
    }
    return null;
  }
  function stats(a) {
    var n = a.length; if (n < 15) return null;
    var p = a[n - 1], ma = mean(a.slice(Math.max(0, n - 22))), hi = Math.max.apply(null, a), lo = Math.min.apply(null, a), rets = [];
    for (var i = Math.max(1, n - 20); i < n; i++) rets.push(a[i] / a[i - 1] - 1);
    return { n: n, p: p, ma: ma, dev: pct(p, ma), hi: hi, lo: lo, pos: hi > lo ? (p - lo) / (hi - lo) : 0.5, vol: std(rets) * 100, ch22: pct(p, a[n > 22 ? n - 23 : 0]) };
  }
  function read(st, volLim) {
    if (!st) return null;
    var k, tone;
    if (st.pos >= 0.85) { k = 'peak'; tone = 'warn'; }
    else if (st.pos <= 0.15) { k = 'dip'; tone = 'good'; }
    else if (st.dev >= 1.5) { k = 'above'; tone = 'warn'; }
    else if (st.dev <= -1.5) { k = 'below'; tone = 'good'; }
    else { k = 'near'; tone = 'neutral'; }
    return { k: k, tone: tone, volHigh: st.vol >= volLim };
  }
  var COPY = {
    dip: ['قريب من أدنى مستوى في 3 شهور', 'ما أحد يعرف إذا بينزل أكثر أو يرتد، فالشراء على دفعات أسلم من دفعة وحدة.'],
    below: ['أقل من متوسط الشهر', 'وضع مريح نسبيًا لو ناوية تشترين على دفعات صغيرة.'],
    near: ['قريب من متوسط الشهر', 'ما فيه استعجال. دفعة صغيرة منتظمة أفضل من محاولة توقّع أدنى سعر.'],
    above: ['أعلى من متوسط الشهر', 'ممكن تنتظرين لين يهدأ السعر، أو تشترين مبلغ صغير بس.'],
    peak: ['قريب من أعلى مستوى في 3 شهور', 'الشراء عند القمم يزيد خطر إنك تشترين بسعر غالي. قسّمي المبلغ على أسابيع.']
  };
  var VOLTXT = 'التذبذب عالي هالأيام (السعر يتحرك بقوة خلال اليوم)، فتقسيم الشراء أهم.';

  /* shop price: metal + making charge, then VAT on the lot */
  function calc(o) {
    var metal = o.pg * o.w, making = o.m * o.w, base = metal + making, tax = base * o.vat / 100;
    return { metal: metal, making: making, tax: tax, total: base + tax };
  }

  /* ---------- news ---------- */
  function newsUrl(q) {
    return 'https://news.google.com/rss/search?q=' + encodeURIComponent(q).replace(/[!'()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); }) + '&hl=ar&gl=SA&ceid=SA:ar';
  }
  function clean(s, max) {
    s = String(s == null ? '' : s).replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  }
  function tagText(el, name) { var x = el.getElementsByTagName(name)[0]; return x ? x.textContent : ''; }
  function parseRss(text, now) {
    var doc;
    try { doc = new DOMParser().parseFromString(String(text), 'text/xml'); } catch (e) { return []; }
    if (!doc || doc.getElementsByTagName('parsererror').length) return [];
    var its = doc.getElementsByTagName('item'), out = [], seen = {};
    for (var i = 0; i < its.length && out.length < 40; i++) {
      var it = its[i], link = clean(tagText(it, 'link'), 1600), src = clean(tagText(it, 'source'), 60), t = clean(tagText(it, 'title'), 400);
      if (!/^https:\/\/news\.google\.com\/[^\s"'<>]+$/.test(link)) continue;
      if (src && t.length > src.length + 3 && t.slice(-(src.length + 3)) === ' - ' + src) t = t.slice(0, -(src.length + 3));
      t = clean(t, 170);
      if (!t || seen[t]) continue;
      seen[t] = 1;
      var d = Date.parse(tagText(it, 'pubDate')); if (!isFinite(d) || d > now + 3600000) d = 0;
      if (d && now - d > 45 * 86400000) continue;
      out.push({ t: t, u: link, s: src, d: d });
    }
    out.sort(function (a, b) { return b.d - a.d; });
    return out.slice(0, 25);
  }

  /* ---------- state ---------- */
  var S = { q: {}, h: {}, s: [], calc: { k: 'g21', w: '', m: '', v: '15' }, rng: 'm1', tab: 'p', news: { cat: 'gold', q: '', c: {} } };
  var RT = { loaded: false, busy: false, fail: 0, lastTry: 0, flash: {}, timer: 0, hTry: {}, nBusy: false, nErr: '', ambAt: 0, saveT: 0 };

  function okPts(a, w) { return Object.prototype.toString.call(a) === '[object Array]' && a.length >= w; }
  function unpack(o) {
    if (!o || o.v !== 1) return;
    ['XAU', 'XAG'].forEach(function (k) {
      var q = o.q && o.q[k];
      if (q && isNum(q.usd) && isNum(q.at) && isNum(q.ts) && q.usd >= LIM[k][0] && q.usd <= LIM[k][1]) S.q[k] = { usd: q.usd, ts: q.ts, at: q.at };
      var h = o.h && o.h[k];
      if (h && isNum(h.at) && isNum(h.r) && okPts(h.pts, 3)) {
        var pts = [];
        for (var i = 0; i < h.pts.length && i < 130; i++) { var p = h.pts[i]; if (okPts(p, 2) && isNum(p[0]) && isNum(p[1]) && p[1] > 0) pts.push([p[0], p[1]]); }
        if (pts.length >= 3) S.h[k] = { at: h.at, r: h.r, pts: pts, prev: isNum(h.prev) && h.prev > 0 ? h.prev : pts[pts.length - 2][1] };
      }
    });
    if (o.used === 1) S.used = 1;
    if (okPts(o.s, 0)) {
      var s = [];
      for (var j = 0; j < o.s.length && s.length < 800; j++) { var x = o.s[j]; if (okPts(x, 3) && isNum(x[0]) && isNum(x[1]) && isNum(x[2])) s.push([x[0], x[1], x[2]]); }
      S.s = s;
    }
    var c = o.calc;
    if (c) {
      var ok = ALLP.some(function (p) { return p.id === c.k; });
      if (ok) S.calc.k = c.k;
      ['w', 'm', 'v'].forEach(function (f) { if (typeof c[f] === 'string' && /^\d{0,9}\.?\d{0,4}$/.test(c[f])) S.calc[f] = c[f]; });
    }
    if (o.rng === 'live' || o.rng === 'm1' || o.rng === 'm3') S.rng = o.rng;
    var nw = o.news;
    if (nw) {
      if (nw.cat === 'q' || NCATS.some(function (x) { return x[0] === nw.cat; })) S.news.cat = nw.cat;
      if (typeof nw.q === 'string') S.news.q = clean(nw.q, 60);
      if (nw.c) Object.keys(nw.c).forEach(function (k) {
        var e = nw.c[k];
        if (!(k === 'q' || NCATS.some(function (x) { return x[0] === k; })) || !e || !isNum(e.at) || typeof e.q !== 'string' || !okPts(e.items, 0)) return;
        var items = [];
        for (var i = 0; i < e.items.length && i < 25; i++) {
          var it = e.items[i];
          if (it && typeof it.t === 'string' && typeof it.u === 'string' && /^https:\/\/news\.google\.com\/[^\s"'<>]+$/.test(it.u) && typeof it.s === 'string' && isNum(it.d)) items.push({ t: clean(it.t, 170), u: it.u, s: clean(it.s, 60), d: it.d });
        }
        S.news.c[k] = { at: e.at, q: clean(e.q, 60), items: items };
      });
    }
  }
  function pack() { return { v: 1, used: S.used ? 1 : 0, q: S.q, h: S.h, s: S.s, calc: S.calc, rng: S.rng, news: { cat: S.news.cat, q: S.news.q, c: S.news.c } }; }
  function load() {
    if (RT.loaded) return;
    RT.loaded = true;
    try { var raw = STO.get('mk1'); if (raw) unpack(JSON.parse(raw)); } catch (e) { /* a damaged cache is just ignored */ }
  }
  function persistNow() {
    clearTimeout(RT.saveT); RT.saveT = 0;
    if (!RT.loaded) return;
    try { STO.set('mk1', JSON.stringify(pack())); } catch (e) { /* the cache is optional */ }
  }
  function persistSoon() { if (!RT.saveT) RT.saveT = setTimeout(persistNow, 2000); }

  /* ---------- live price loop ---------- */
  function spotUrl(sym) { return 'https://api.gold-api.com/price/' + sym; }
  function histUrl(yh) { return 'https://query1.finance.yahoo.com/v8/finance/chart/' + yh + '?range=3mo&interval=1d'; }
  function onView() { return typeof V !== 'undefined' && V === 'k'; }
  function chg(sym, now) { return chgFrom(S.q[sym], S.h[sym], S.s, sym === 'XAU' ? 1 : 2, now); }

  function applySpot(m, r, now) {
    var prev = S.q[m.sym], f = m.pur[0].f;
    if (prev && n2(perGram(prev.usd, f)) !== n2(perGram(r.usd, f))) RT.flash[m.sym] = { dir: r.usd > prev.usd ? 1 : -1, at: now };
    S.q[m.sym] = { usd: r.usd, ts: r.ts || now, at: now };
  }
  function sample(now) {
    var a = S.q.XAU, b = S.q.XAG; if (!a || !b) return;
    var t = Math.round(now / 1000), last = S.s[S.s.length - 1];
    if (!last || t - last[0] >= 25) S.s.push([t, a.usd, b.usd]);       // one reading per poll at most
    var cut = t - 86400, i = 0; while (i < S.s.length && S.s[i][0] < cut) i++;
    if (i) S.s.splice(0, i);
    if (S.s.length > 700) {                                            // keep the newest 350 whole, every other one of the older
      var keep = [], from = S.s.length - 350;
      for (var k = 0; k < S.s.length; k++) if (k >= from || k % 2 === 0) keep.push(S.s[k]);
      S.s = keep;
    }
  }
  function refresh(force) {
    if (RT.busy || !W.NAT || !NAT.ok) return false;
    var now = Date.now();
    if (now - RT.lastTry < (force ? 5000 : 8000)) return false;      // the source asks callers not to hammer it (it caches for 30 s)
    RT.busy = true; RT.lastTry = now;
    var left = METALS.length, got = 0;
    METALS.forEach(function (m) {
      NAT.http(spotUrl(m.sym), function (st, text) {
        var r = st === 200 ? parseSpot(text, m.sym) : null;
        if (r) { got++; applySpot(m, r, Date.now()); }
        if (--left === 0) afterSpot(got);
      });
    });
    paintClock(now);
    return true;
  }
  function afterSpot(got) {
    var now = Date.now();
    RT.busy = false;
    if (got) { RT.fail = 0; sample(now); persistSoon(); } else RT.fail++;
    paintAll(); hdr();
    if (got && onView()) ensureHist();
  }
  function ensureHist() {
    var now = Date.now();
    METALS.forEach(function (m) {
      var h = S.h[m.sym], q = S.q[m.sym];
      if (!q || (h && now - h.at < HIST_TTL) || now - (RT.hTry[m.sym] || 0) < 600000) return;
      RT.hTry[m.sym] = now;
      NAT.http(histUrl(m.yh), function (st, text) {
        var p = st === 200 ? parseHist(text) : null, cur = S.q[m.sym], rb = p && cur ? rebase(p, cur.usd) : null;
        if (rb) { S.h[m.sym] = { at: Date.now(), r: rb.r, pts: rb.pts, prev: rb.prev }; persistSoon(); paintAll(); hdr(); }
      });
    });
  }
  function ticker() {
    if (!onView() || (typeof document !== 'undefined' && document.hidden)) { stopTicker(); persistNow(); return; }
    var now = Date.now(), wait = RT.fail ? Math.min(240000, POLL * Math.pow(2, Math.min(RT.fail, 3))) : POLL;
    paintClock(now);
    if (!RT.busy && now - RT.lastTry >= wait) refresh(false);
    if (S.tab === 'p' && !RT.busy) ensureHist();
  }
  function startTicker() { if (!RT.timer) RT.timer = setInterval(ticker, 1000); ticker(); }
  function stopTicker() { if (RT.timer) { clearInterval(RT.timer); RT.timer = 0; } }

  /* a light refresh when the app opens, so the arrow on the header button is not a day old. It starts only after the gold
     screen has been opened once (nothing goes out before that) and stops with the switch in settings (D.mkAuto = 0). */
  function ambient() {
    try {
      if (!W.NAT || !NAT.ok || typeof D === 'undefined' || D.mkAuto === 0) return;
      load();
      if (!S.used) return;
      var now = Date.now(), q = S.q.XAU;
      if (onView() || RT.busy || now - RT.ambAt < 300000 || (q && now - q.at < 300000)) return;
      RT.ambAt = now;
      refresh(true);
    } catch (e) { /* never block the app for this */ }
  }

  /* ---------- drawing ---------- */
  function byId(id) { return typeof document === 'undefined' ? null : document.getElementById(id); }
  /* what the little badge says: live (a price from the last two and a half minutes), updating, offline, delayed at the source, or the weekend shut */
  function status(now) {
    var q = S.q.XAU;
    if (!q) return RT.busy || !RT.fail ? 'loading' : 'offline';
    if (now - q.at > 150000) return RT.busy ? 'loading' : 'offline';
    if (marketClosed(now)) return 'closed';
    if (q.ts && now - q.ts > 15 * 60000) return 'stale';
    return 'live';
  }
  var STT = {
    live: 'مباشر', loading: 'جاري التحديث…', offline: 'بدون اتصال', stale: 'متأخر', closed: 'السوق مغلق'
  };
  function paintClock(now) {
    if (!byId('mkpill')) return;
    var st = status(now), q = S.q.XAU, sub;
    if (st === 'loading') sub = 'نجيب آخر الأسعار…';
    else if (st === 'offline') sub = q ? 'آخر سعر محفوظ ' + ago(q.at, now) : 'تأكدي من الاتصال وجربي التحديث.';
    else if (st === 'closed') sub = 'عطلة نهاية الأسبوع العالمية. هذي آخر أسعار الإغلاق.';
    else if (st === 'stale') sub = 'المصدر ما حدّث السعر ' + ago(q.ts, now).replace('قبل ', 'من ');
    else sub = 'آخر تحديث ' + ago(q.at, now);
    var pill = byId('mkpill'), s2 = byId('mksub'), bar = byId('mkbar');
    if (pill) { pill.className = 'mk-live' + (st === 'live' ? ' on' : ''); pill.lastChild.textContent = STT[st]; }
    if (s2) s2.textContent = sub;
    if (bar) { var f = st === 'live' && !RT.busy ? Math.min(1, (now - RT.lastTry) / POLL) : 0; bar.style.transform = 'scaleX(' + f.toFixed(3) + ')'; }
  }
  function isOld(q, now) { return !q || now - q.at > 600000; }
  /* "آخر 3 ساعات", "آخر 40 دقيقة": how long the app's own comparison reaches back */
  function spanLabel(sec) {
    var m = Math.round(sec / 60);
    if (m < 60) return 'آخر ' + unit(Math.max(m, 1), 'm');
    var h = Math.round(m / 60);
    return h >= 23 ? 'آخر 24 ساعة' : 'آخر ' + unit(h, 'h');
  }

  function chgChip(c, f) {
    if (!c) return '<div class="mk-chw"><span class="mk-ch fl">—</span></div>';
    var up = c.pct > 0.004, dn = c.pct < -0.004, cls = up ? 'up' : dn ? 'dn' : 'fl', abs = perGram(c.abs, f);
    var lab = c.basis === 'prev' ? 'عن الإغلاق السابق' : 'خلال ' + spanLabel(c.age);
    return '<div class="mk-chw"><span class="mk-ch ' + cls + '">' + (up ? ic('caret-up') : dn ? ic('caret-down') : '') +
      '<span class="n">' + (cls === 'fl' ? '0.00%' : pcs(c.pct)) + '</span><span class="mk-ab">' + (cls === 'fl' ? '' : '<span class="n">' + sgn(abs) + n2(Math.abs(abs)) + '</span> ر.س') + '</span></span><small class="mut">' + lab + '</small></div>';
  }
  function paintPrice(m, now) {
    var el = byId('mkpr-' + m.id); if (!el) return;
    var q = S.q[m.sym], f = m.pur[0];
    if (!q) {
      el.innerHTML = '<div class="mk-pr"><b class="n mk-ph">—</b><span class="u">ر.س / جرام</span></div><div class="mut">' + (RT.fail ? 'ما وصل السعر. اضغطي تحديث وجربي مرة ثانية.' : 'جاري جلب السعر…') + '</div>';
      return;
    }
    var pg = perGram(q.usd, f.f), c = chg(m.sym, now), fl = RT.flash[m.sym];
    var cls = fl && now - fl.at < 1500 ? (fl.dir > 0 ? ' up' : ' dn') : '';
    el.innerHTML = '<div class="mk-pr' + cls + (isOld(q, now) ? ' mk-old' : '') + '" role="group" aria-label="' + E('سعر ' + m.n + ' ' + (m.id === 'gold' ? f.l : 'نقاء ' + f.l) + ': ' + n2(pg) + ' ريال للجرام') + '">' +
      '<b class="n">' + n2(pg) + '</b><span class="u">ر.س / جرام</span></div>' + chgChip(c, f.f) +
      '<div class="mut mk-sub">السعر العالمي <span class="n">$' + n2(q.usd) + '</span> للأونصة</div>';
  }
  function paintRows(m) {
    var el = byId('mkrw-' + m.id), q = S.q[m.sym]; if (!el) return;
    if (!q) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="mk-rows">' + m.pur.map(function (p) {
      return '<div class="mk-r"><span><b class="n">' + p.l + '</b>' + (p.d ? '<small>' + p.d + '</small>' : '') + '</span><b class="n">' + n2(perGram(q.usd, p.f)) + '</b></div>';
    }).join('') + '</div><div class="mut mk-un">الأسعار بالريال للجرام حسب النقاء</div>';
  }

  /* chart: [{t?, v}] in riyals per gram of the tile's main purity; x by time for the live range, by order for the daily ranges */
  function chartData(m, now) {
    var q = S.q[m.sym], h = S.h[m.sym], k = PEG / OZ * m.pur[0].f, vals = [], ts = null;
    if (S.rng === 'live') {
      var idx = m.sym === 'XAU' ? 1 : 2, from = now / 1000 - 3600;
      ts = [];
      for (var i = 0; i < S.s.length; i++) if (S.s[i][0] >= from) { ts.push(S.s[i][0]); vals.push(S.s[i][idx] * k); }
      if (q && (!ts.length || q.at / 1000 > ts[ts.length - 1] + 1)) { ts.push(Math.max(q.at / 1000, ts.length ? ts[ts.length - 1] + 1 : 0)); vals.push(q.usd * k); }
      if (vals.length < 3 || ts[ts.length - 1] - ts[0] < 50) return { empty: 'live' };
    } else {
      if (!h || h.pts.length < 5 || now - h.at > 3 * 86400000) return { empty: 'hist' };
      for (var j = 0; j < h.pts.length; j++) vals.push(h.pts[j][1] * k);
      if (q) vals[vals.length - 1] = q.usd * k;
      if (S.rng === 'm1') vals = vals.slice(-22);
    }
    return { vals: vals, ts: ts };
  }
  function chartHtml(m, now) {
    var d = chartData(m, now), W0 = 300, H0 = 96, pad = 7;
    if (d.empty) {
      return '<div class="mk-cv mk-cve"><p class="mut">' + (d.empty === 'live' ? 'الرسم المباشر يبدأ بعد دقيقة من فتح الشاشة.' : 'رسم الأيام يظهر أول ما يوصل تاريخ الأسعار (يحتاج اتصال).') + '</p></div>';
    }
    var v = d.vals, n = v.length, lo = Math.min.apply(null, v), hi = Math.max.apply(null, v), span = hi - lo || Math.max(hi * 0.002, 0.01);
    var ymin = lo - span * 0.08, ymax = hi + span * 0.08, t0 = d.ts ? d.ts[0] : 0, t1 = d.ts ? d.ts[n - 1] : 1;
    function X(i) { return d.ts ? (d.ts[i] - t0) / (t1 - t0) * W0 : i / (n - 1) * W0; }
    function Y(x) { return H0 - pad - (x - ymin) / (ymax - ymin) * (H0 - 2 * pad); }
    var line = '', i2;
    for (i2 = 0; i2 < n; i2++) line += (i2 ? 'L' : 'M') + X(i2).toFixed(1) + ' ' + Y(v[i2]).toFixed(1);
    var up = v[n - 1] >= v[0], cls = up ? 'up' : 'dn', ay = Y(mean(v)).toFixed(1), ex = X(n - 1), ey = Y(v[n - 1]);
    return '<div class="mk-cv"><svg viewBox="0 0 ' + W0 + ' ' + H0 + '" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="mkg-' + m.id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="mk-s0 ' + cls + '"/><stop offset="1" class="mk-s1 ' + cls + '"/></linearGradient></defs>' +
      '<path class="mk-av" d="M0 ' + ay + 'L' + W0 + ' ' + ay + '"/><path class="mk-ar" fill="url(#mkg-' + m.id + ')" d="' + line + 'L' + W0 + ' ' + H0 + 'L0 ' + H0 + 'Z"/>' +
      '<path class="mk-ln ' + cls + '" d="' + line + '"/></svg><i class="mk-dot ' + cls + (status(now) === 'live' ? ' on' : '') + '" style="left:' + (ex / W0 * 100).toFixed(2) + '%;top:' + ey.toFixed(1) + 'px"></i></div>' +
      '<div class="mk-cap mut"><span>الأدنى <span class="n">' + n2(lo) + '</span></span>' + periodHtml(v, d.ts, cls) + '<span>الأعلى <span class="n">' + n2(hi) + '</span></span></div>';
  }
  /* how far the price moved over the stretch the chart shows ("خلال الشهر"), in the colour of the line */
  function periodHtml(v, ts, cls) {
    var c = pct(v[v.length - 1], v[0]), lab = ts ? spanLabel(ts[ts.length - 1] - ts[0]) : S.rng === 'm3' ? 'خلال 3 شهور' : 'خلال الشهر';
    var up = c > 0.004, dn = c < -0.004;
    return '<span class="mk-pc ' + (up ? 'up' : dn ? 'dn' : 'fl') + '">' + (up ? ic('caret-up') : dn ? ic('caret-down') : '') + '<span class="n">' + (up || dn ? pcs(c) : '0.00%') + '</span> ' + lab + '</span>';
  }
  function segHtml() {
    return '<div class="mk-seg" role="group" aria-label="مدة الرسم">' + [['live', 'مباشر'], ['m1', 'شهر'], ['m3', '3 شهور']].map(function (r) {
      return '<button type="button" data-mk-rng="' + r[0] + '" aria-pressed="' + (S.rng === r[0]) + '">' + r[1] + '</button>';
    }).join('') + '</div>';
  }
  function paintChart(m, now) {
    var el = byId('mkch-' + m.id); if (!el) return;
    el.innerHTML = segHtml() + chartHtml(m, now);
  }

  function readingOf(m, now) {
    var q = S.q[m.sym], h = S.h[m.sym];
    if (!q || !h || h.pts.length < 15 || now - h.at > 3 * 86400000) return null;
    var a = []; for (var i = 0; i < h.pts.length; i++) a.push(h.pts[i][1]);
    a[a.length - 1] = q.usd;
    var st = stats(a), r = read(st, m.vol);
    return r ? { r: r, st: st } : null;
  }
  function paintReading(m, now) {
    var el = byId('mksg-' + m.id); if (!el) return;
    var x = readingOf(m, now), k = PEG / OZ * m.pur[0].f;
    if (!x) { el.innerHTML = '<div class="mk-sg neutral"><b>' + ic('bulb') + ' قراءة السعر</b><p>تحتاج مقارنة بأسعار الأيام اللي فاتت. تظهر هنا أول ما يوصل التاريخ.</p></div>'; return; }
    var c = COPY[x.r.k], st = x.st;
    el.innerHTML = '<div class="mk-sg ' + x.r.tone + '"><b>' + ic('bulb') + ' ' + c[0] + '</b><p>' + c[1] + (x.r.volHigh ? ' ' + VOLTXT : '') + '</p>' +
      '<small class="mut">متوسط الشهر <span class="n">' + n2(st.ma * k) + '</span> · الأدنى <span class="n">' + n2(st.lo * k) + '</span> · الأعلى <span class="n">' + n2(st.hi * k) + '</span> (ر.س/جرام، آخر 3 شهور)</small></div>';
  }
  function paintTile(m, now) { paintPrice(m, now); paintChart(m, now); paintRows(m); paintReading(m, now); }
  function paintAll() {
    if (typeof document === 'undefined' || !onView()) return;
    var now = Date.now();
    if (S.tab === 'p') { METALS.forEach(function (m) { paintTile(m, now); }); paintCalc(); }
    paintClock(now);
  }

  /* the arrow on the header button */
  function hdr() {
    if (typeof document === 'undefined') return;
    var b = byId('mk'); if (!b) return;
    load();
    var c = chg('XAU', Date.now()), arrow = '', lab = 'الذهب والفضة';
    if (c && Math.abs(c.pct) >= 0.005) {
      var up = c.pct > 0;
      arrow = '<i class="mkb ' + (up ? 'up' : 'dn') + '">' + ic(up ? 'caret-up' : 'caret-down') + '</i>';
      lab += ' — الذهب ' + (up ? 'مرتفع ' : 'منخفض ') + Math.abs(c.pct).toFixed(1) + '٪';
    }
    b.innerHTML = ic('gold') + arrow;
    b.setAttribute('aria-label', lab);
  }

  /* ---------- the page ---------- */
  function topHtml() {
    var tabs = '<div class="mk-tabs" role="group" aria-label="القسم">' + [['p', 'الأسعار'], ['n', 'الأخبار']].map(function (t) {
      return '<button type="button" data-mk-tab="' + t[0] + '" aria-pressed="' + (S.tab === t[0]) + '">' + t[1] + '</button>';
    }).join('') + '</div>';
    if (S.tab !== 'p') return '<div class="card mk-top">' + tabs + '</div>';
    return '<div class="card mk-top">' + tabs + '<div class="mk-bar"><span id="mkpill" class="mk-live"><i></i><span>' + STT.loading + '</span></span><span id="mksub" class="mut"></span>' +
      '<button type="button" class="mk-rf" data-mk-rf="1" aria-label="تحديث الأسعار الآن">' + ic('refresh') + '</button></div><div class="mk-pb" aria-hidden="true"><i id="mkbar"></i></div></div>';
  }
  function tileHtml(m) {
    return '<div class="card mk-t mk-' + m.id + '" id="mkt-' + m.id + '"><div class="mk-th"><b>' + ic(m.icon) + ' ' + m.n + ' · ' + (m.id === 'gold' ? 'عيار 21' : 'حسب النقاء') + '</b></div>' +
      '<div id="mkpr-' + m.id + '"></div><div id="mkch-' + m.id + '"></div>' + (m.pur.length > 1 ? '<div id="mkrw-' + m.id + '"></div>' : '') + '<div id="mksg-' + m.id + '"></div></div>';
  }
  var TIPS = [
    'اشتري على دفعات: مبلغ ثابت كل أسبوعين أو كل شهر أنسب من دفعة وحدة.',
    'السبائك والعملات مصنعيتها أقل من المصوغات، والمصنعية غالبًا تنخصم لما تبيعين.',
    'قارني بين أكثر من محل: الفرق في المصنعية بين محل ومحل يبان على السعر.',
    'الفضة أكثر تذبذبًا من الذهب، فخصصي لها مبلغ أصغر.',
    'اربطي الشراء بهدف ومبلغ وتاريخ، وما تشترين لأن السعر طلع بسرعة أو نزل بسرعة.'
  ];
  function tipsHtml() {
    return '<div class="card"><h3>' + ic('shield') + ' قبل ما تشترين</h3><ul class="mk-tp">' + TIPS.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' +
      '<p class="mut mk-ds">القراءة والنصائح معلومات عامة من حركة الأسعار، مو نصيحة استثمارية. القرار لك وأنتِ أعرف بوضعك.</p></div>';
  }
  function calcHtml() {
    var c = S.calc, opts = ALLP.map(function (p) { return '<option value="' + p.id + '"' + (p.id === c.k ? ' selected' : '') + '>' + E(p.metal + ' ' + (p.sym === 'XAU' ? p.l : 'نقاء ' + p.l)) + '</option>'; }).join('');
    function inp(id, lab, val, extra) { return '<label for="' + id + '">' + lab + '</label><input id="' + id + '" type="number" inputmode="decimal" min="0" step="any" value="' + E(val) + '"' + (extra || '') + '>'; }
    return '<div class="card" id="mkcalc"><h3>' + ic('calc') + ' حاسبة سعر المحل</h3><label for="mkck">النوع</label><select id="mkck">' + opts + '</select>' +
      '<div class="row2"><div>' + inp('mkcw', 'الوزن (جرام)', c.w) + '</div><div>' + inp('mkcm', 'المصنعية (ر.س للجرام)', c.m) + '</div></div>' +
      inp('mkcv', 'الضريبة (%)', c.v) + '<div id="mkcr" aria-live="polite"></div>' +
      '<p class="mut mk-ds">تقدير على السعر العالمي الحالي. سعر المحل الفعلي يختلف حسب مصنعيته وهامشه، والضريبة تختلف حسب نوع المنتج، فتأكدي من فاتورة المحل.</p></div>';
  }
  function num(s) { var x = parseFloat(s); return isFinite(x) && x > 0 ? x : 0; }
  function paintCalc() {
    var el = byId('mkcr'); if (!el) return;
    var c = S.calc, p = ALLP.filter(function (x) { return x.id === c.k; })[0] || ALLP[0], q = S.q[p.sym], w = Math.min(num(c.w), 100000), m = Math.min(num(c.m), 10000), v = Math.min(num(c.v), 100);
    if (!q) { el.innerHTML = '<div class="pv">ننتظر السعر الحالي عشان نحسب.</div>'; return; }
    if (!w) { el.innerHTML = '<div class="pv">اكتبي الوزن عشان نحسب. السعر الحالي للجرام <span class="n">' + n2(perGram(q.usd, p.f)) + '</span> ر.س.</div>'; return; }
    var r = calc({ pg: perGram(q.usd, p.f), w: w, m: m, vat: v });
    function ln(a, b, cls) { return '<div class="ln' + (cls ? ' ' + cls : '') + '"><span>' + a + '</span><b class="n">' + n2(b) + ' ر.س</b></div>'; }
    el.innerHTML = '<div class="mk-cr">' + ln('قيمة المعدن (' + n2(perGram(q.usd, p.f)) + ' للجرام)', r.metal) + ln('المصنعية', r.making) + ln('الضريبة (' + v + '%)', r.tax) + ln('الإجمالي التقديري', r.total, 'mk-tot') + '</div>';
  }
  function calcBind() {
    var map = { mkcw: 'w', mkcm: 'm', mkcv: 'v' };
    Object.keys(map).forEach(function (id) {
      var el = byId(id); if (!el) return;
      el.oninput = function () { var s = el.value; if (/^\d{0,9}\.?\d{0,4}$/.test(s)) S.calc[map[id]] = s; paintCalc(); persistSoon(); };
    });
    var sel = byId('mkck');
    if (sel) sel.onchange = function () { S.calc.k = sel.value; paintCalc(); persistSoon(); };
  }

  /* news */
  function nQuery() {
    if (S.news.cat === 'q') return S.news.q;
    var c = NCATS.filter(function (x) { return x[0] === S.news.cat; })[0];
    return c ? c[2] : NCATS[0][2];
  }
  function nHtml() {
    var chips = NCATS.map(function (c) { return '<button type="button" data-mk-cat="' + c[0] + '" aria-pressed="' + (S.news.cat === c[0]) + '">' + c[1] + '</button>'; }).join('');
    return '<div class="card mk-nc"><h3>' + ic('news') + ' آخر الأخبار</h3><div class="mk-chips" role="group" aria-label="الموضوع">' + chips + '</div>' +
      '<div class="mk-sq"><input id="mknq" type="search" enterkeyhint="search" maxlength="60" placeholder="ابحثي عن موضوع" aria-label="ابحثي عن موضوع" value="' + E(S.news.cat === 'q' ? S.news.q : '') + '"><button type="button" class="bt" data-mk-nq="1">بحث</button></div>' +
      '<div id="mkns" class="mut mk-nst" aria-live="polite"></div><div id="mknl"></div></div>' +
      '<p class="mut mk-ds">الأخبار من أخبار Google (للاستخدام الشخصي). اللي يروح لهم كلمة الموضوع بس، وبياناتك المالية ما تطلع من جوالك. اضغطي على الخبر لفتحه في المتصفح.</p>';
  }
  function nKey() { return S.news.cat === 'q' ? 'q' : S.news.cat; }
  function paintNews() {
    var list = byId('mknl'), st = byId('mkns'); if (!list || !st) return;
    var c = S.news.c[nKey()], now = Date.now(), items = c && c.q === nQuery() ? c.items : [];
    if (RT.nBusy) st.textContent = items.length ? 'نحدّث الأخبار…' : 'نجيب الأخبار…';
    else if (RT.nErr && items.length) st.textContent = 'ما قدرنا نحدّث. هذي آخر أخبار محفوظة (' + ago(c.at, now) + ').';
    else if (RT.nErr) st.textContent = '';
    else st.textContent = c ? 'آخر تحديث ' + ago(c.at, now) : '';
    if (!items.length) {
      list.innerHTML = RT.nBusy ? '' : '<div class="pv">' + (RT.nErr === 'empty' ? 'ما لقينا أخبار لهذا الموضوع. جربي كلمات ثانية.' : RT.nErr ? 'ما قدرنا نجيب الأخبار. تأكدي من الاتصال وجربي مرة ثانية.' : 'اختاري موضوع أو ابحثي عن شي.') +
        '</div><div class="rw"><button type="button" class="bt g" data-mk-nr="1">' + ic('refresh') + ' حاولي مرة ثانية</button></div>';
      return;
    }
    list.innerHTML = items.map(function (it, i) {
      return '<button type="button" class="mk-nw" data-mk-open="' + i + '"><b>' + E(it.t) + '</b><small class="mut">' + E(it.s) + (it.s && it.d ? ' · ' : '') + (it.d ? ago(it.d, now) : '') + '</small></button>';
    }).join('') + '<div class="rw"><button type="button" class="bt g" data-mk-nr="1">' + ic('refresh') + ' تحديث</button></div>';
  }
  function newsLoad(force) {
    var key = nKey(), c = S.news.c[key], now = Date.now(), q = nQuery();
    if (!q) { paintNews(); return; }
    if (!force && c && c.q === q && now - c.at < 600000) { paintNews(); return; }
    if (RT.nBusy || !W.NAT || !NAT.ok) { paintNews(); return; }
    RT.nBusy = true; RT.nErr = ''; paintNews();
    NAT.http(newsUrl(q), function (st, text) {
      RT.nBusy = false;
      var items = st === 200 ? parseRss(text, Date.now()) : null;
      if (items && items.length) { S.news.c[key] = { at: Date.now(), q: q, items: items }; RT.nErr = ''; persistSoon(); }
      else RT.nErr = st === 200 ? 'empty' : 'fail';
      if (S.tab === 'n' && onView() && nQuery() === q) paintNews();
    });
  }
  function nSearch() {
    var el = byId('mknq'); if (!el) return;
    var q = clean(el.value, 60);
    if (!q) { el.focus(); return; }
    S.news.cat = 'q'; S.news.q = q; RT.nErr = '';
    redraw(); newsLoad(false);
  }
  function nBind() {
    var el = byId('mknq');
    if (el) el.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); nSearch(); } };
  }

  /* headlines for the assistant: [{cat, label, at, items:[{t, s, d}]}] in the order asked (at most 4 topics, 8 headlines each).
     A saved list under 10 minutes old is used as it is, otherwise a fresh one is requested; if that request fails an older saved list
     stands in. Only the title, the source and the date are handed out, never the link. cb(digest, failedCount) is always called, never
     before this function returns. */
  function digest(cats, cb, force) {
    load();
    var ids = cats && cats.length ? cats : ['gold', 'eco', 'stk'], want = [], i, k;
    for (i = 0; i < ids.length && want.length < 4; i++)
      for (k = 0; k < NCATS.length; k++) if (NCATS[k][0] === ids[i] && want.indexOf(NCATS[k]) < 0) want.push(NCATS[k]);
    var res = [], left = want.length, bad = 0, ended = false;
    function end() {
      if (ended) return;
      ended = true;
      var out = res.filter(function (r) { return r && r.items.length; });
      try { cb(out, bad); } catch (e) { setTimeout(function () { throw e; }, 0); }
    }
    function put(x, c, j) {
      res[j] = { cat: x[0], label: x[1], at: c ? c.at : 0, items: c ? c.items.slice(0, 8).map(function (it) { return { t: it.t, s: it.s, d: it.d }; }) : [] };
    }
    if (!want.length) { setTimeout(end, 0); return; }
    want.forEach(function (x, j) {
      var c = S.news.c[x[0]], now = Date.now();
      if (c && c.q !== x[2]) c = null;
      if (!force && c && now - c.at < 600000) { put(x, c, j); if (!--left) setTimeout(end, 0); return; }
      if (!W.NAT || !NAT.ok) { bad++; put(x, c, j); if (!--left) setTimeout(end, 0); return; }
      NAT.http(newsUrl(x[2]), function (st, text) {
        var items = st === 200 ? parseRss(text, Date.now()) : null;
        if (items && items.length) { c = S.news.c[x[0]] = { at: Date.now(), q: x[2], items: items }; persistSoon(); }
        else bad++;
        put(x, c, j);
        if (!--left) end();
      });
    });
  }

  function noticeHtml() {
    return '<div class="card mk-top"><h3>' + ic('gold') + ' الذهب والفضة</h3><p class="mut">الأسعار المباشرة والأخبار تشتغل داخل تطبيق الجوال.</p></div>';
  }
  function pageHtml() {
    if (!W.NAT || !NAT.ok) return noticeHtml();
    var foot = '<p class="mut mk-ds">الأسعار العالمية الفورية من gold-api.com، ومحوّلة للريال بسعر الصرف الثابت 3.75. رسم الأيام من عقود COMEX الآجلة (Yahoo Finance) ومعدّل ليطابق السعر الفوري. التطبيق يطلب الأسعار بس، وما يرسل شي من بياناتك.</p>';
    return S.tab === 'n' ? topHtml() + nHtml() : topHtml() + METALS.map(tileHtml).join('') + tipsHtml() + calcHtml() + foot;
  }
  function mkPage() {
    load();
    if (!S.used && W.NAT && NAT.ok) { S.used = 1; persistSoon(); }     // from now on the app refreshes the header arrow when it opens
    var a = byId('app'); a.classList.remove('noan');
    a.innerHTML = pageHtml();
    calcBind(); nBind();
    if (W.NAT && NAT.ok) {
      if (S.tab === 'p') { paintAll(); startTicker(); } else { stopTicker(); paintNews(); newsLoad(false); }
    }
    hdr();
  }
  function redraw() {
    var a = byId('app'), y = W.scrollY;
    a.classList.add('noan');
    a.innerHTML = pageHtml();
    calcBind(); nBind();
    if (S.tab === 'p') { paintAll(); startTicker(); } else { stopTicker(); paintNews(); }
    W.scrollTo(0, y);
  }

  /* ---------- events ---------- */
  /* the page is redrawn from scratch, so put the keyboard / TalkBack focus back on the button that was used */
  function refocus(sel) { try { var el = document.querySelector(sel); if (el) el.focus({ preventScroll: true }); } catch (e) { /* focus is a courtesy */ } }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b || b.disabled || !onView()) return;
    var d = b.dataset;
    if (d.mkTab) { S.tab = d.mkTab === 'n' ? 'n' : 'p'; redraw(); refocus('[data-mk-tab="' + S.tab + '"]'); if (S.tab === 'n') newsLoad(false); }
    else if (d.mkRng) {
      if (d.mkRng !== 'live' && d.mkRng !== 'm1' && d.mkRng !== 'm3') return;
      var tile = b.closest('.mk-t'), tid = tile ? tile.id : '';
      S.rng = d.mkRng; persistSoon(); paintAll();
      if (tid) refocus('#' + tid + ' [data-mk-rng="' + S.rng + '"]');
    }
    else if (d.mkRf) { if (!refresh(true)) paintClock(Date.now()); }
    else if (d.mkCat) {
      if (!NCATS.some(function (x) { return x[0] === d.mkCat; })) return;
      S.news.cat = d.mkCat; RT.nErr = ''; redraw(); refocus('[data-mk-cat="' + S.news.cat + '"]'); newsLoad(false);
    }
    else if (d.mkNq) nSearch();
    else if (d.mkNr) newsLoad(true);
    else if (d.mkOpen !== undefined) {
      var c = S.news.c[nKey()], it = c && c.items[+d.mkOpen];
      if (it && /^https:\/\/news\.google\.com\//.test(it.u)) NAT.open(it.u);
    }
  }

  /* ---------- styles ---------- */
  var CSS = [
    ':root{--mkup:var(--ok);--mkdn:var(--bad);--mkupb:rgba(14,107,66,.12);--mkdnb:rgba(180,35,58,.1);--mkwarn:#B9801A}',
    '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--mkupb:rgba(98,209,154,.16);--mkdnb:rgba(255,138,138,.16);--mkwarn:#E0B050}}',
    ':root[data-theme="dark"]{--mkupb:rgba(98,209,154,.16);--mkdnb:rgba(255,138,138,.16);--mkwarn:#E0B050}',
    '.n{unicode-bidi:isolate;direction:ltr;display:inline-block}',
    '#mk{position:relative}',
    '.mkb{position:absolute;top:-3px;inset-inline-start:-3px;width:15px;height:15px;border-radius:50%;display:grid;place-items:center;font-style:normal;box-shadow:0 0 0 2px #2A1A4D}',
    '.mkb.up{background:#16A06A;color:#fff}.mkb.dn{background:#D6455C;color:#fff}.mkb .ic{width:9px;height:9px}',
    '.mk-top{padding:10px 12px 8px}',
    '.mk-tabs{display:flex;gap:4px;padding:4px;border-radius:99px;background:var(--bg)}',
    '.mk-tabs button{flex:1;min-height:44px;border:0;border-radius:99px;background:none;color:var(--mut);font:inherit;font-weight:700;transition:background-color .25s,color .25s}',
    '.mk-tabs button[aria-pressed=true]{background:linear-gradient(135deg,#5B3CA3,#3A2370);color:#fff}',
    '.mk-bar{display:flex;align-items:center;gap:10px;margin-top:8px;min-height:44px}',
    '.mk-bar #mksub{flex:1;min-width:0;font-size:12px;line-height:1.5}',
    '.mk-live{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:800;color:var(--mut);flex:none}',
    '.mk-live i{width:9px;height:9px;border-radius:50%;background:var(--mut)}',
    '.mk-live.on{color:var(--ok)}.mk-live.on i{background:var(--ok);animation:mkp 1.8s ease-out infinite}',
    '@keyframes mkp{0%{box-shadow:0 0 0 0 rgba(22,160,106,.55)}70%,100%{box-shadow:0 0 0 8px rgba(22,160,106,0)}}',
    '.mk-rf{flex:none;width:44px;height:44px;border-radius:50%;border:0;background:var(--okb);color:var(--ink);display:grid;place-items:center}',
    '.mk-rf .ic{width:20px;height:20px}',
    '.mk-pb{height:3px;border-radius:3px;background:var(--ln);overflow:hidden}.mk-pb i{display:block;height:100%;background:var(--ac2);transform:scaleX(0);transform-origin:100% 50%;transition:transform 1s linear}',
    '.mk-t{position:relative;overflow:hidden;padding-top:18px}',
    '.mk-t::before{content:"";position:absolute;inset-inline:0;top:0;height:5px;background:linear-gradient(90deg,#B98F2E,#D8B66A,#F3E0A8,#D8B66A,#B98F2E)}',
    '.mk-silver::before{background:linear-gradient(90deg,#7F8AA0,#C9D0DD,#F1F3F8,#C9D0DD,#7F8AA0)}',
    '.mk-th b{font-family:"Readex Pro","IBM Plex Sans Arabic",Tahoma,sans-serif;font-size:16px}',
    '.mk-pr{display:flex;align-items:baseline;gap:8px;margin:8px -6px 2px;padding:2px 6px;border-radius:10px}',
    '.mk-pr b{font-family:"Readex Pro","IBM Plex Sans Arabic",Tahoma,sans-serif;font-size:42px;font-weight:800;letter-spacing:-1.5px;line-height:1.15}',
    '.mk-pr .u{font-size:13px;color:var(--mut);font-weight:600}.mk-ph{opacity:.4}.mk-old b{opacity:.6}',
    '.mk-pr.up{animation:mku 1.2s ease-out}.mk-pr.dn{animation:mkd 1.2s ease-out}',
    '@keyframes mku{from{background:var(--mkupb);color:var(--mkup)}}@keyframes mkd{from{background:var(--mkdnb);color:var(--mkdn)}}',
    '.mk-chw{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
    '.mk-ch{display:inline-flex;align-items:center;gap:6px;padding:3px 11px;border-radius:99px;font-weight:800;font-size:14px;min-height:28px}',
    '.mk-ch.up{background:var(--mkupb);color:var(--mkup)}.mk-ch.dn{background:var(--mkdnb);color:var(--mkdn)}.mk-ch.fl{background:var(--ln);color:var(--mut)}',
    '.mk-ch .ic{width:13px;height:13px}.mk-ab{font-weight:600;opacity:.85}.mk-chw small{font-size:12px}',
    '.mk-sub{margin-top:6px;font-size:12px}',
    '.mk-seg{display:flex;gap:6px;margin-top:12px}',
    '.mk-seg button{flex:1;min-height:40px;border:0;border-radius:99px;background:var(--bg);color:var(--mut);font:inherit;font-weight:700;font-size:13px}',
    '.mk-seg button[aria-pressed=true]{background:var(--ac);color:#fff}',
    '.mk-cv{position:relative;direction:ltr;margin:8px 0 2px;height:96px}.mk-cv svg{display:block;width:100%;height:96px;overflow:visible}',
    '.mk-cve{display:grid;place-items:center;direction:rtl;border-radius:10px;background:var(--bg);padding:8px 14px;text-align:center}.mk-cve p{margin:0;font-size:12px;line-height:1.7}',
    '.mk-cv path{vector-effect:non-scaling-stroke}',
    '.mk-ln{fill:none;stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}.mk-ln.up{stroke:var(--mkup)}.mk-ln.dn{stroke:var(--mkdn)}',
    '.mk-s0.up{stop-color:var(--mkup);stop-opacity:.26}.mk-s0.dn{stop-color:var(--mkdn);stop-opacity:.26}.mk-s1{stop-opacity:0}.mk-s1.up{stop-color:var(--mkup)}.mk-s1.dn{stop-color:var(--mkdn)}',
    '.mk-ar{stroke:none}.mk-av{fill:none;stroke:var(--ac2);stroke-width:1.2;stroke-dasharray:3 4}',
    '.mk-dot{position:absolute;width:11px;height:11px;margin:-5.5px 0 0 -5.5px;border-radius:50%;box-shadow:0 0 0 3px var(--card)}',
    '.mk-dot.up{background:var(--mkup);--c:var(--mkup)}.mk-dot.dn{background:var(--mkdn);--c:var(--mkdn)}',
    '.mk-dot.on::after{content:"";position:absolute;inset:-7px;border-radius:50%;border:2px solid var(--c);opacity:0;animation:mkr 1.8s ease-out infinite}',
    '@keyframes mkr{0%{transform:scale(.4);opacity:.75}100%{transform:scale(1.25);opacity:0}}',
    '.mk-cap{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11px;margin-top:4px;direction:rtl}',
    '.mk-pc{display:inline-flex;align-items:center;gap:4px;font-weight:700;font-size:12px}.mk-pc .ic{width:10px;height:10px}.mk-pc.up{color:var(--mkup)}.mk-pc.dn{color:var(--mkdn)}',
    '.mk-rows{margin-top:12px;border-top:1px solid var(--ln)}.mk-r{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 2px;border-bottom:1px solid var(--ln);font-size:14px}',
    '.mk-r span{display:flex;align-items:baseline;gap:8px}.mk-r small{color:var(--mut);font-size:12px}.mk-r>b{font-size:15px}.mk-un{font-size:11px;margin-top:6px}',
    '.mk-sg{margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--bg);border-inline-start:4px solid var(--mut);font-size:13px;line-height:1.75}',
    '.mk-sg.good{border-color:var(--ok)}.mk-sg.warn{border-color:var(--mkwarn)}.mk-sg.neutral{border-color:var(--ac)}',
    '.mk-sg b{display:block;font-size:14px}.mk-sg p{margin:4px 0}.mk-sg small{display:block;font-size:11px;line-height:1.7}',
    '.mk-tp{margin:0;padding:0;list-style:none}.mk-tp li{position:relative;padding:7px 22px 7px 0;font-size:14px;line-height:1.75;border-bottom:1px solid var(--ln)}.mk-tp li:last-child{border-bottom:0}',
    '.mk-tp li::before{content:"";position:absolute;inset-inline-start:0;top:15px;width:8px;height:8px;background:var(--ac2);transform:rotate(45deg);border-radius:1px}',
    '.mk-ds{font-size:12px;line-height:1.8;margin:10px 2px 0}',
    '.mk-cr{margin-top:12px}.mk-tot{font-weight:800;font-size:16px;border-bottom:0}',
    '.mk-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:none}',
    '.mk-chips button{flex:none;min-height:40px;padding:0 14px;border:0;border-radius:99px;background:var(--bg);color:var(--mut);font:inherit;font-weight:700;font-size:13px}',
    '.mk-chips button[aria-pressed=true]{background:var(--ac);color:#fff}',
    '.mk-sq{display:flex;gap:8px;margin-top:6px}.mk-sq input{flex:1;min-width:0}.mk-sq .bt{flex:none;padding:0 18px}',
    '.mk-nst{font-size:12px;margin:8px 2px 2px;min-height:18px}',
    '.mk-nw{display:block;width:100%;text-align:start;background:none;border:0;border-bottom:1px solid var(--ln);padding:12px 2px;color:var(--ink);font:inherit;min-height:44px}',
    '.mk-nw b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px;line-height:1.7}.mk-nw small{display:block;margin-top:3px;font-size:12px}',
    '.mk-nw:active{background:var(--bg)}',
    '@media (prefers-reduced-motion:reduce){.mk-live.on i,.mk-dot.on::after{animation:none}}',
    ':root[data-theme="dark"] .mk-tabs button[aria-pressed=true],:root[data-theme="dark"] .mk-seg button[aria-pressed=true],:root[data-theme="dark"] .mk-chips button[aria-pressed=true]{background:linear-gradient(135deg,#B9A2F0,#8D70D4);color:#1E1536}',
    '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .mk-tabs button[aria-pressed=true],:root:not([data-theme="light"]) .mk-seg button[aria-pressed=true],:root:not([data-theme="light"]) .mk-chips button[aria-pressed=true]{background:linear-gradient(135deg,#B9A2F0,#8D70D4);color:#1E1536}}'
  ].join('\n');

  /* the switch in settings: whether the app refreshes the header arrow when it opens. Called after sets() has drawn the page. */
  function mkWireSettings() {
    try {
      var a = byId('app');
      if (!a || !W.NAT || !NAT.ok || byId('mka') || typeof D === 'undefined') return;
      var on = D.mkAuto !== 0, card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = '<h3>' + ic('gold') + ' الذهب والفضة</h3><div class="swr"><span><b id="mkal">تحديث الأسعار عند فتح التطبيق</b><small class="mut">يجيب سعر الذهب من الإنترنت لما تفتحين فيّاض، عشان السهم فوق يكون محدّث. يشتغل بعد ما تفتحين شاشة الذهب أول مرة.</small></span>' +
        '<button class="ink" id="mka" type="button" role="switch" aria-checked="' + on + '" aria-labelledby="mkal"><span class="ink-fill"></span><span class="ink-knob"></span></button></div>';
      var first = a.firstElementChild;
      if (first && first.nextSibling) a.insertBefore(card, first.nextSibling); else a.appendChild(card);
      byId('mka').onclick = function () {
        var was = D.mkAuto !== 0;
        D.mkAuto = was ? 0 : 1; save(); render();
        if (typeof swPlay === 'function') swPlay('mka', was);
      };
    } catch (e) { /* settings still work without this row */ }
  }

  /* ---------- wiring ---------- */
  W.mkPage = mkPage;
  W.mkHdr = hdr;
  W.mkWireSettings = mkWireSettings;
  W.MK = {
    PEG: PEG, OZ: OZ, METALS: METALS, ALLP: ALLP, NCATS: NCATS, perGram: perGram, n2: n2, pcs: pcs, ago: ago, closed: marketClosed,
    parseSpot: parseSpot, parseHist: parseHist, rebase: rebase, chgFrom: chgFrom, stats: stats, read: read, calc: calc,
    parseRss: parseRss, newsUrl: newsUrl, spotUrl: spotUrl, histUrl: histUrl, clean: clean, digest: digest,
    state: function () { return S; }, rt: function () { return RT; }, load: load, persist: persistNow, refresh: refresh, tick: ticker, ambient: ambient
  };
  if (typeof document !== 'undefined') {
    try {
      var st = document.createElement('style'); st.id = 'mkcss'; st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    } catch (e) { /* styles are cosmetic */ }
    document.addEventListener('click', onClick);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { persistNow(); return; }
      if (onView() && S.tab === 'p') startTicker();
    });
    W.addEventListener('load', function () { setTimeout(function () { load(); hdr(); ambient(); }, 1200); });
    var prevRes = W.__resumed;
    W.__resumed = function () {
      if (prevRes) prevRes.apply(this, arguments);
      try { if (onView()) { if (S.tab === 'p') startTicker(); } else ambient(); } catch (e) { /* keep resuming */ }
    };
  }
})();
