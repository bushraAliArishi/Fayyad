// Pure-logic tests for assets/www/markets.js (no browser): riyal maths, parsing, change/reading rules, polling, caching, hostile data.
// The module runs inside a fresh vm context per scenario, with fake timers, a fake clock and a fake phone bridge.
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'assets', 'www', 'markets.js'), 'utf8');
const FX = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');
let fails = 0, passes = 0;
function ok(c, m, extra) { if (c) { passes++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }
const near = (a, b, e) => Math.abs(a - b) <= (e === undefined ? 0.005 : e);

// the Java HttpPolicy rules, as regexes: whatever the page asks the phone for must pass them
const POLICY = [
  /^https:\/\/api\.gold-api\.com\/price\/(XAU|XAG)$/,
  /^https:\/\/query[12]\.finance\.yahoo\.com\/v8\/finance\/chart\/(GC=F|SI=F)\?range=(5d|1mo|3mo)&interval=1d$/,
  /^https:\/\/news\.google\.com\/rss\/search\?q=[A-Za-z0-9%._~+-]{1,450}&hl=ar&gl=SA&ceid=SA:ar$/
];
const allowed = u => POLICY.some(r => r.test(u));

function make(opts) {
  opts = opts || {};
  const clock = { t: Date.UTC(2026, 11, 3, 7, 0, 0) };           // Thu 3 Dec 2026, 07:00 UTC (10:00 Riyadh)
  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(clock.t); }
    static now() { return clock.t; }
  }
  const timers = [];
  const sent = [];             // every URL the module asked the phone for
  const store = {};            // the phone's key-value storage
  const sb = {
    Date: FakeDate, JSON, Math, Object, Array, String, Number, isFinite, parseFloat, encodeURIComponent, RegExp,
    setTimeout: (f, ms) => { timers.push({ f, ms, at: clock.t + (ms || 0) }); return timers.length; },
    clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
    NAT: { ok: opts.nat !== false, http: (url, cb) => { sent.push(url); sb.__pending.push({ url, cb }); }, open: u => { sb.__opened = u; } },
    STO: { get: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null), set: (k, v) => { store[k] = v; return true; } },
    D: opts.D || {}, V: opts.V === undefined ? 'k' : opts.V, __pending: []
  };
  if (opts.DOMParser) sb.DOMParser = opts.DOMParser;
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(SRC, sb);
  const answer = (n, fn) => {                                  // answer the oldest n pending requests
    const batch = sb.__pending.splice(0, n === undefined ? sb.__pending.length : n);
    batch.forEach(p => { const r = fn(p.url); p.cb(r[0], r[1]); });
    return batch.map(p => p.url);
  };
  return { sb, MK: sb.MK, clock, timers, sent, store, answer, adv: ms => { clock.t += ms; } };
}

const spotBody = (sym, price, ageMs, clock) => JSON.stringify({ currency: 'USD', name: sym, price, symbol: sym, updatedAt: new Date(clock.t - (ageMs || 20000)).toISOString() });

// ---------- 1. riyal maths ----------
{
  const { MK } = make();
  ok(MK.PEG === 3.75 && near(MK.OZ, 31.1034768, 1e-9), 'constants: 3.75 riyals per dollar, 31.1034768 g per troy ounce');
  ok(near(MK.perGram(4215.40, 21 / 24), 444.70), '21K gram price at $4,215.40/oz is 444.70 SAR', MK.perGram(4215.40, 21 / 24));
  ok(near(MK.perGram(4215.40, 1), 508.23), '24K gram price is 508.23 SAR', MK.perGram(4215.40, 1));
  ok(near(MK.perGram(58.72, 0.999), 7.07) && near(MK.perGram(58.72, 0.925), 6.55) && near(MK.perGram(58.72, 0.75), 5.31), 'silver 999 / 925 / 750 gram prices', [MK.perGram(58.72, 0.999), MK.perGram(58.72, 0.925), MK.perGram(58.72, 0.75)]);
  const gold = MK.METALS.find(m => m.id === 'gold'), silver = MK.METALS.find(m => m.id === 'silver');
  ok(gold.pur.length === 1 && gold.pur[0].l === 'عيار 21' && near(gold.pur[0].f, 0.875, 1e-12), 'gold has exactly one purity: karat 21 (=0.875)');
  ok(silver.pur.map(p => p.l).join() === '999,958,925,900,875,835,800,750' && silver.pur.every(p => near(p.f, +p.l / 1000, 1e-12)), 'silver lists all purities, fineness = label/1000', silver.pur.map(p => p.l).join());
  const rows = MK.ALLP.map(p => p.id);
  ok(new Set(rows).size === rows.length && rows.length === 9, 'calculator list: 9 unique choices (1 gold + 8 silver)');
  ok(MK.n2(1234.5) === '1,234.50' && MK.n2(0.005) === '0.01' && MK.n2(7.0725) === '7.07' && MK.n2(1000000) === '1,000,000.00', 'n2 formats with Latin digits and 2 decimals');
  ok(MK.pcs(1.234) === '+1.23%' && MK.pcs(-0.456) === '−0.46%' && MK.pcs(0) === '0.00%', 'pcs: signed percent with a real minus sign');
  const c = MK.calc({ pg: 444.7021, w: 10, m: 15, vat: 15 });
  ok(near(c.metal, 4447.02) && c.making === 150 && near(c.tax, 689.55) && near(c.total, 5286.57), 'shop calculator: metal + making, VAT on the sum', c);
  const z = MK.calc({ pg: 100, w: 0, m: 0, vat: 15 });
  ok(z.total === 0, 'zero weight gives zero');
  const nv = MK.calc({ pg: 100, w: 2, m: 10, vat: 0 });
  ok(nv.total === 220 && nv.tax === 0, 'no VAT: 2 g x (100 + 10) = 220');
}

// ---------- 2. relative time, weekend ----------
{
  const { MK } = make(), t0 = Date.UTC(2026, 11, 3, 7, 0, 0);
  const a = (s) => MK.ago(t0 - s * 1000, t0);
  ok(a(0) === 'الآن' && a(4) === 'الآن', 'under 5 s is "now"');
  ok(a(12) === 'قبل 12 ثانية' && a(59) === 'قبل 59 ثانية', 'seconds: ' + a(12), [a(12), a(59)]);
  ok(a(60) === 'قبل دقيقة' && a(120) === 'قبل دقيقتين' && a(300) === 'قبل 5 دقائق' && a(11 * 60) === 'قبل 11 دقيقة', 'minutes use correct Arabic forms', [a(60), a(120), a(300), a(660)]);
  ok(a(3600) === 'قبل ساعة' && a(7200) === 'قبل ساعتين' && a(3 * 3600) === 'قبل 3 ساعات' && a(12 * 3600) === 'قبل 12 ساعة', 'hours use correct Arabic forms', [a(3600), a(7200), a(10800), a(43200)]);
  ok(a(86400) === 'قبل يوم' && a(2 * 86400) === 'قبل يومين' && a(5 * 86400) === 'قبل 5 أيام' && a(11 * 86400) === 'قبل 11 يومًا', 'days use correct Arabic forms', [a(86400), a(172800), a(432000), a(950400)]);
  ok(MK.ago(t0 + 5000, t0) === 'الآن', 'a time slightly in the future (clock skew) is "now"');
  const U = (y, m, d, h, mi) => Date.UTC(y, m - 1, d, h, mi || 0);
  ok(!MK.closed(U(2026, 12, 2, 12)), 'Wednesday noon: open');
  ok(!MK.closed(U(2026, 12, 4, 21, 59)) && MK.closed(U(2026, 12, 4, 22, 0)), 'Friday: shuts at 22:00 UTC');
  ok(MK.closed(U(2026, 12, 5, 9)) && MK.closed(U(2026, 12, 6, 21, 59)) && !MK.closed(U(2026, 12, 6, 22, 0)), 'Saturday and Sunday day: shut; Sunday 22:00 UTC: open again');
}

// ---------- 3. parsing the live price ----------
{
  const { MK, clock } = make();
  const g = MK.parseSpot(FX('gold-spot.json'), 'XAU');
  ok(g && g.usd === 4215.4 && g.ts === Date.parse('2026-12-03T06:59:30Z'), 'gold fixture parses (price and source time)', g);
  ok(MK.parseSpot(FX('silver-spot.json'), 'XAG').usd === 58.72, 'silver fixture parses');
  ok(MK.parseSpot(FX('gold-spot.json'), 'XAG') === null, 'a gold answer is refused for silver (symbol check)');
  const bad = [
    ['not json', 'oops'], ['null', 'null'], ['empty object', '{}'], ['price as text', '{"symbol":"XAU","price":"4215.4"}'],
    ['price zero', '{"symbol":"XAU","price":0}'], ['price negative', '{"symbol":"XAU","price":-5}'], ['price NaN-ish', '{"symbol":"XAU","price":null}'],
    ['gold at $20', '{"symbol":"XAU","price":20}'], ['gold at $900000', '{"symbol":"XAU","price":900000}'],
    ['silver at $9000', '{"symbol":"XAG","price":9000}'], ['wrong symbol', '{"symbol":"BTC","price":4215}'], ['html error page', '<html>Too many requests</html>']
  ];
  bad.forEach(([n, b]) => ok(MK.parseSpot(b, b.indexOf('XAG') > 0 ? 'XAG' : 'XAU') === null, 'refuses bad price answer: ' + n));
  const noTime = MK.parseSpot('{"symbol":"XAU","price":4215.4}', 'XAU');
  ok(noTime && noTime.ts === 0, 'a missing source time is kept as 0 (the page then uses its own receive time)');
}

// ---------- 4. parsing history, scaling it to spot ----------
{
  const { MK } = make();
  const h = MK.parseHist(FX('yahoo-gc.json'));
  ok(h && h.pts.length === 62, 'gold history: 64 candles minus 2 empty ones = 62', h && h.pts.length);
  ok(h.pts.every((p, i) => p[1] > 0 && (i === 0 || p[0] > h.pts[i - 1][0])), 'candles are positive and in time order');
  ok(near(h.live, 4247.02, 0.01), 'live futures price is read from the meta', h.live);
  ok(near(h.prev, h.pts[h.pts.length - 2][1], 1e-9), 'previous close = the candle before today\'s', [h.prev, h.pts[h.pts.length - 2][1]]);
  ok(near(h.live / h.prev - 1, 0.0122, 0.0002), 'fixture futures day move is +1.22%', h.live / h.prev - 1);
  const rb = MK.rebase(h, 4215.40);
  ok(rb && near(rb.pts[rb.pts.length - 1][1], 4215.40, 0.01), 'rebased series ends exactly on the spot price', rb && rb.pts[rb.pts.length - 1]);
  ok(rb && near(rb.r, 4215.40 / h.live, 1e-9) && rb.r < 1, 'futures premium removed: ratio below 1 (' + (rb && rb.r.toFixed(5)) + ')');
  ok(near(4215.40 / rb.prev - 1, 0.0122, 0.0003), 'day change survives the scaling (+1.22%)', 4215.40 / rb.prev - 1);
  ok(MK.rebase(h, h.live * 1.2) === null && MK.rebase(h, h.live * 0.8) === null, 'a spot price 20% away from the futures price is refused (wrong series or bad data)');
  const s = MK.parseHist(FX('yahoo-si.json'));
  ok(s && s.pts.length === 62 && near(s.live / s.prev - 1, -0.0094, 0.0003), 'silver history parses; futures day move is -0.94%', s && s.live / s.prev - 1);

  // same answer shape, built by hand, for the edge rules
  const mk = (ts, cl, meta) => JSON.stringify({ chart: { result: [{ meta: meta || {}, timestamp: ts, indicators: { quote: [{ close: cl }] } }] } });
  const T = Array.from({ length: 10 }, (_, i) => 1764000000 + i * 86400), C = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
  ok(MK.parseHist(mk(T, C.slice(0, 9))) === null, 'timestamp / close length mismatch is refused');
  ok(MK.parseHist(mk(T.slice(0, 7), C.slice(0, 7))) === null, 'fewer than 8 candles is refused');
  ok(MK.parseHist('{"chart":{"result":null,"error":{"code":"Not Found"}}}') === null && MK.parseHist('x') === null && MK.parseHist('{}') === null, 'error answers are refused');
  const T12 = Array.from({ length: 12 }, (_, i) => 1764000000 + i * 86400);
  const neg = MK.parseHist(mk(T12, [10, 11, -1, 13, 0, 15, null, 17, 18, 19, 20, 21]));
  ok(neg && neg.pts.length === 9 && neg.pts.every(p => p[1] > 0), 'zero, negative and null closes are dropped, not drawn as zeros', neg && neg.pts.length);
  const sameDay = MK.parseHist(mk(T, C, { regularMarketPrice: 19.5, regularMarketTime: T[9] + 7200 }));
  ok(sameDay.prev === 18 && sameDay.live === 19.5, 'live price inside the last candle\'s day: previous close is the candle before it');
  const nextDay = MK.parseHist(mk(T, C, { regularMarketPrice: 19.5, regularMarketTime: T[9] + 86400 * 2 }));
  ok(nextDay.prev === 19, 'last candle is older than the live price by 2 days: that candle is the previous close');
  const eveningSession = MK.parseHist(mk(T, C, { regularMarketPrice: 19.5, regularMarketTime: T[9] - 5 * 3600 }));
  ok(eveningSession.prev === 18, 'a candle dated just after the live time (evening session) still counts as the same session');
  const noMeta = MK.parseHist(mk(T, C));
  ok(noMeta.live === 19 && noMeta.prev === 18, 'no meta: live = last close, previous = the one before');
  const unsorted = MK.parseHist(mk(T.slice().reverse(), C.slice().reverse()));
  ok(unsorted.pts[0][1] === 10 && unsorted.pts[9][1] === 19, 'unsorted candles are put in time order');
}

// ---------- 5. change against previous close / own readings ----------
{
  const { MK } = make();
  const now = Date.UTC(2026, 12 - 1, 3, 7, 0, 0), q = { usd: 4215.4, ts: now - 30000, at: now - 20000 };
  const H = (age, prev) => ({ at: now - age, r: 1, pts: [[1, 1], [2, 2], [3, 3]], prev: prev });
  let c = MK.chgFrom(q, H(3600 * 1000, 4164.6), [], 1, now);
  ok(c && c.basis === 'prev' && near(c.pct, 1.22, 0.01) && near(c.abs, 50.8, 0.01), 'fresh history: change vs previous close', c);
  c = MK.chgFrom({ usd: 4000, ts: 0, at: now }, H(1000, 4100), [], 1, now);
  ok(c.basis === 'prev' && near(c.pct, -2.439, 0.001) && c.abs === -100, 'falling price gives a negative change');
  ok(MK.chgFrom(null, H(1000, 4100), [], 1, now) === null, 'no price, no change');
  // history older than 6 h is not trusted for "previous close"; fall back to the app's own readings
  const own = [[now / 1000 - 5 * 3600, 4100, 55], [now / 1000 - 3600, 4180, 58], [now / 1000 - 120, 4214, 58.7]];
  c = MK.chgFrom(q, H(7 * 3600 * 1000, 4164.6), own, 1, now);
  ok(c && c.basis === 'own' && near(c.pct, (4215.4 / 4100 - 1) * 100, 1e-6) && Math.round(c.age / 3600) === 5, 'stale history: uses the oldest own reading from the last day (5 h ago)', c);
  c = MK.chgFrom(q, null, own, 2, now);
  ok(c && c.basis === 'own' && near(c.ref, 55, 1e-9), 'silver reads its own column');
  ok(MK.chgFrom(q, null, [[now / 1000 - 600, 4200, 58]], 1, now) === null, 'readings younger than 30 minutes are not enough for a change (noise)');
  ok(MK.chgFrom(q, null, [[now / 1000 - 90000, 4200, 58]], 1, now) === null, 'readings older than 24 hours are ignored');
  ok(MK.chgFrom(q, null, [], 1, now) === null, 'nothing to compare with: no change shown (not 0%)');
  c = MK.chgFrom(q, H(1000, 0), [[now / 1000 - 7200, 4000, 58]], 1, now);
  ok(c.basis === 'own', 'a zero previous close in the cache is ignored');
}

// ---------- 6. the reading of the price ----------
{
  const { MK } = make();
  const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
  ok(MK.stats(lin(100, 110, 14)) === null, 'fewer than 15 prices: no reading');
  let st = MK.stats(lin(100, 110, 63));
  ok(st && st.pos === 1 && st.hi === 110 && st.lo === 100 && st.p === 110, 'steady rise: price is at the top of its range', st);
  ok(MK.read(st, 1.8).k === 'peak' && MK.read(st, 1.8).tone === 'warn', 'top of range -> "peak" (amber)');
  st = MK.stats(lin(110, 100, 63));
  ok(MK.read(st, 1.8).k === 'dip' && MK.read(st, 1.8).tone === 'good', 'bottom of range -> "dip" (green)');
  const wave = Array.from({ length: 63 }, (_, i) => 100 + (i % 2 ? 0.4 : -0.4)); wave[62] = 100.2;
  st = MK.stats(wave);
  ok(MK.read(st, 1.8).k === 'near' && MK.read(st, 1.8).tone === 'neutral' && Math.abs(st.dev) < 0.5, 'hovering at its average -> "near"', st);
  const up = Array(30).fill(100).concat(Array(10).fill(130), lin(100, 106, 22));
  st = MK.stats(up);
  const ru = MK.read(st, 1.8);
  ok(st.dev >= 1.5 && st.pos > 0.15 && st.pos < 0.85 && ru.k === 'above', 'above its month average but far from the high -> "above"', { dev: st.dev, pos: st.pos, k: ru.k });
  const dn = Array(30).fill(130).concat(Array(10).fill(100), lin(130, 124, 22));
  st = MK.stats(dn);
  const rd = MK.read(st, 1.8);
  ok(st.dev <= -1.5 && st.pos > 0.15 && st.pos < 0.85 && rd.k === 'below', 'below its month average but far from the low -> "below"', { dev: st.dev, pos: st.pos, k: rd.k });
  const wild = Array.from({ length: 63 }, (_, i) => 100 * (i % 2 ? 1.04 : 0.96));
  ok(MK.read(MK.stats(wild), 1.8).volHigh === true && MK.read(MK.stats(wild), 3.0).volHigh === true, 'daily swings of ~8% flag high volatility for gold and silver');
  ok(MK.read(MK.stats(lin(100, 101, 63)), 1.8).volHigh === false, 'a calm market does not');
  ok(MK.read(null, 1) === null, 'no stats, no reading');
  // the wording must never promise anything
  const all = fs.readFileSync(path.join(__dirname, '..', 'assets', 'www', 'markets.js'), 'utf8');
  const copyBlock = all.slice(all.indexOf('var COPY'), all.indexOf('var VOLTXT'));
  ok(!/(ممتاز|أكيد|مضمون|اشتري الحين|بيرتفع|بينزل بكرة|فرصة العمر|لازم تشترين)/.test(copyBlock), 'the reading copy makes no promises or commands');
}

// ---------- 7. news address and text cleaning ----------
{
  const { MK } = make();
  MK.NCATS.forEach(c => { const u = MK.newsUrl(c[2]); ok(allowed(u), 'news address for "' + c[1] + '" passes the phone\'s rules', u); });
  const worst = MK.newsUrl('ذ'.repeat(60));
  ok(allowed(worst), 'the longest search (60 Arabic letters) still passes (' + worst.length + ' chars)');
  const tricky = MK.newsUrl("a b!'()*_~.-+&=?#/\\\"<>");
  ok(allowed(tricky) && !/[!'()*]/.test(tricky.split('q=')[1].split('&hl')[0]), 'punctuation in a search is escaped', tricky);
  ok(allowed(MK.spotUrl('XAU')) && allowed(MK.spotUrl('XAG')), 'price addresses pass');
  ok(allowed(MK.histUrl('GC=F')) && allowed(MK.histUrl('SI=F')), 'history addresses pass');
  ok(!allowed('https://api.gold-api.com/price/XAU?x=1') && !allowed('http://api.gold-api.com/price/XAU') && !allowed('https://api.gold-api.com/history'), 'the policy mirror refuses look-alikes (sanity check of the test itself)');
  ok(MK.clean('  a\u0000b\u0007c‮def g \n\n h  ', 99) === 'a b c def g h', 'clean: control and direction characters become spaces, spaces collapse', MK.clean('  a\u0000b\u0007c‮def g \n\n h  ', 99));
  ok(MK.clean('x'.repeat(50), 10) === 'xxxxxxxxx…' && MK.clean(null, 5) === '' && MK.clean(undefined, 5) === '' && MK.clean(12345, 9) === '12345', 'clean: truncates with an ellipsis, accepts null and numbers');
}

// ---------- 8. polling, back-off, history ----------
{
  const m = make(), { MK, sb, clock } = m;
  const respond = (xau, xag, hist) => u => /gold-api/.test(u) ? [200, spotBody(/XAU$/.test(u) ? 'XAU' : 'XAG', /XAU$/.test(u) ? xau : xag, 20000, clock)]
    : /GC=F/.test(u) ? (hist === 'fail' ? [0, ''] : [200, FX('yahoo-gc.json')]) : /SI=F/.test(u) ? (hist === 'fail' ? [0, ''] : [200, FX('yahoo-si.json')]) : [0, ''];
  const settle = (xau, xag, hist) => { let n = 0; while (sb.__pending.length && n++ < 10) m.answer(undefined, respond(xau, xag, hist)); };
  const S = MK.state(), RT = MK.rt();

  ok(MK.refresh(false) === true, 'first refresh starts');
  ok(m.sent.length === 2 && m.sent[0] === 'https://api.gold-api.com/price/XAU' && m.sent[1] === 'https://api.gold-api.com/price/XAG', 'it asks for gold and silver, nothing else', m.sent);
  ok(MK.refresh(true) === false && m.sent.length === 2, 'a second refresh while one is running is ignored');
  m.answer(2, respond(4215.4, 58.72));
  ok(S.q.XAU.usd === 4215.4 && S.q.XAG.usd === 58.72 && RT.busy === false && RT.fail === 0, 'both prices stored; not busy; no failures');
  ok(S.s.length === 1 && S.s[0][1] === 4215.4 && S.s[0][2] === 58.72, 'one own reading is kept for the "no history" fallback');
  ok(m.sent.length === 4 && /GC=F\?range=3mo&interval=1d$/.test(m.sent[2]) && /SI=F\?range=3mo&interval=1d$/.test(m.sent[3]), 'right after the first prices it asks for the two daily histories', m.sent.slice(2));
  m.answer(2, respond(4215.4, 58.72));
  ok(S.h.XAU && S.h.XAU.pts.length === 62 && near(S.h.XAU.pts[61][1], 4215.4, 0.01) && S.h.XAU.prev > 0, 'gold history stored, scaled to the live spot, with its previous close', S.h.XAU && S.h.XAU.pts[61]);
  ok(S.h.XAG && near(S.h.XAG.pts[61][1], 58.72, 0.01), 'silver history stored too');
  let c = MK.chgFrom(S.q.XAU, S.h.XAU, S.s, 1, clock.t);
  ok(c.basis === 'prev' && near(c.pct, 1.22, 0.05), 'the change is measured against the previous close (+1.22%)', c);
  c = MK.chgFrom(S.q.XAG, S.h.XAG, S.s, 2, clock.t);
  ok(c.basis === 'prev' && near(c.pct, -0.94, 0.05), 'silver: -0.94%', c);

  m.adv(3000);
  ok(MK.refresh(true) === false, 'manual refresh within 5 s of the last one is ignored (the source asks not to be hammered)');
  m.adv(3000);
  ok(MK.refresh(true) === true, '...and allowed after 5 s');
  m.answer(2, respond(4220.9, 58.8));
  ok(S.q.XAU.usd === 4220.9 && RT.flash.XAU && RT.flash.XAU.dir === 1, 'a higher gold price marks an up-flash');
  ok(S.s.length === 1, 'readings are kept at most one per 25 s (6 s later: not added)', S.s.length);
  m.adv(40000);
  MK.refresh(false); m.answer(2, respond(4210.2, 58.8));
  ok(RT.flash.XAU.dir === -1, 'a lower gold price marks a down-flash');
  ok(S.s.length === 2, 'a reading is added once 25 s have passed', S.s.length);
  ok(m.sent.length === 4 + 2 + 2, 'no history request while the cached one is fresh', m.sent.length);

  // the ticker: while on the page it polls every 30 s
  const n0 = m.sent.length;
  m.adv(20000); MK.tick();
  ok(m.sent.length === n0, 'ticker: 20 s after the last poll nothing is sent');
  m.adv(11000); MK.tick();
  ok(m.sent.length === n0 + 2, 'ticker: 31 s after the last poll it polls again');
  m.answer(2, respond(4211, 58.9));
  // history older than 6 h is fetched again, but only when the page is open
  m.adv(6 * 3600 * 1000 + 1000); sb.V = 'm'; const n1 = m.sent.length; MK.tick();
  ok(m.sent.length === n1, 'off the gold page the ticker sends nothing, even with an old history');
  sb.V = 'k'; MK.tick();
  ok(m.sent.length === n1 + 2 && /gold-api/.test(m.sent[n1]), 'back on the page: price first');
  settle(4212, 58.9);
  ok(m.sent.length === n1 + 4 && /GC=F/.test(m.sent[n1 + 2]), 'then the 6-hour-old history is fetched again', m.sent.slice(n1));

  // failures: back-off 60, 120, 240, 240 ...
  m.adv(35000); MK.tick(); m.answer(undefined, () => [0, '']);
  ok(RT.fail === 1 && !RT.busy, 'a failed poll counts one failure, nothing crashes');
  ok(S.q.XAU.usd === 4212, 'the last good price is kept');
  const waits = [];
  for (let k = 0; k < 5; k++) {
    const n = m.sent.length; let gap = 0;
    while (m.sent.length === n && gap < 400) { m.adv(1000); gap++; MK.tick(); }
    waits.push(gap); m.answer(undefined, () => [0, '']);
  }
  ok(waits.join() === '60,120,240,240,240', 'after failures it backs off: 60, 120, 240, 240 s (not hammering a dead link)', waits);
  ok(RT.fail === 6, 'failures are counted', RT.fail);
  m.adv(300000); MK.tick(); settle(4211, 58.9);
  ok(RT.fail === 0, 'one good answer resets the back-off');
  // one metal failing does not lose the other
  m.adv(40000); MK.tick();
  m.answer(undefined, u => /XAU$/.test(u) ? [200, spotBody('XAU', 4230, 20000, clock)] : [500, 'oops']);
  ok(S.q.XAU.usd === 4230 && S.q.XAG.usd === 58.9 && RT.fail === 0, 'gold updates even if silver failed; silver keeps its last price');
  // answers that are garbage never change the price
  m.adv(40000); MK.tick();
  m.answer(undefined, u => [200, '{"symbol":"' + (/XAU$/.test(u) ? 'XAU' : 'XAG') + '","price":"free money"}']);
  ok(S.q.XAU.usd === 4230 && RT.fail === 1, 'garbage answers are treated as failures');
}
{
  // a failing history is retried no sooner than 10 minutes later, and never blocks the live price
  const m = make(), { MK, sb, clock } = m, S = MK.state();
  const respond = hist => u => /gold-api/.test(u) ? [200, spotBody(/XAU$/.test(u) ? 'XAU' : 'XAG', /XAU$/.test(u) ? 4215.4 : 58.72, 20000, clock)] : (hist ? [200, FX(/GC=F/.test(u) ? 'yahoo-gc.json' : 'yahoo-si.json')] : [0, '']);
  const settle = hist => { let n = 0; while (sb.__pending.length && n++ < 10) m.answer(undefined, respond(hist)); };
  MK.refresh(false); settle(false);
  ok(S.q.XAU.usd === 4215.4 && !S.h.XAU && m.sent.length === 4, 'history failed: the price is still shown, no history yet');
  const c = MK.chgFrom(S.q.XAU, S.h.XAU, S.s, 1, clock.t);
  ok(c === null, 'with no history and no earlier readings there is no change figure (not a made-up 0%)');
  m.adv(35000); MK.tick(); settle(false);
  ok(m.sent.length === 6, 'a poll 35 s later does not retry the history yet', m.sent.length);
  m.adv(600000); MK.tick(); settle(true);
  ok(S.h.XAU && S.h.XAG, 'after 10 minutes the history is retried and now arrives');
}

// ---------- 9. the ambient refresh at app start ----------
{
  const spot = (m) => m.answer(undefined, u => [200, spotBody(/XAU$/.test(u) ? 'XAU' : 'XAG', /XAU$/.test(u) ? 4215.4 : 58.72, 20000, m.clock)]);
  // never opened the gold page: nothing leaves the phone
  let m = make({ V: 'm', D: {} });
  m.MK.ambient();
  ok(m.sent.length === 0, 'before the gold page was ever opened, starting the app sends nothing');
  // opened once (the flag is stored with the cache), then the app starts later
  const seed = { v: 1, used: 1, q: { XAU: { usd: 4200, ts: 1, at: Date.UTC(2026, 11, 3, 3, 0, 0) } }, h: {}, s: [], calc: {}, rng: 'm1', news: { cat: 'gold', q: '', c: {} } };
  m = make({ V: 'm', D: {} }); m.store.mk1 = JSON.stringify(seed);
  m.MK.ambient();
  ok(m.sent.length === 2 && /gold-api/.test(m.sent[0]), 'after first use, starting the app refreshes the price once');
  spot(m);
  m.adv(1000); m.MK.ambient();
  ok(m.sent.length === 2, 'and not again within 5 minutes');
  m.adv(301000); m.MK.ambient();
  ok(m.sent.length === 4, 'but again after 5 minutes');
  // switched off in settings
  m = make({ V: 'm', D: { mkAuto: 0 } }); m.store.mk1 = JSON.stringify(seed);
  m.MK.ambient();
  ok(m.sent.length === 0, 'the settings switch (D.mkAuto = 0) stops it');
  m = make({ V: 'k', D: {} }); m.store.mk1 = JSON.stringify(seed);
  m.MK.ambient();
  ok(m.sent.length === 0, 'on the gold page the ticker is in charge, ambient does nothing');
  m = make({ V: 'm', D: {}, nat: false }); m.store.mk1 = JSON.stringify(seed);
  m.MK.ambient();
  ok(m.sent.length === 0, 'in a plain browser (no phone bridge) nothing is requested');
  m = make({ V: 'm', D: {} }); m.store.mk1 = JSON.stringify(Object.assign({}, seed, { q: { XAU: { usd: 4200, ts: 1, at: Date.UTC(2026, 11, 3, 6, 58, 0) } } }));
  m.MK.ambient();
  ok(m.sent.length === 0, 'a price from the last 5 minutes is fresh enough');
}

// ---------- 10. what is stored and what is read back ----------
{
  let m = make({ V: 'm' });
  m.MK.load();
  const S = m.MK.state();
  S.used = 1; S.q.XAU = { usd: 4215.4, ts: 5, at: 6 };
  m.MK.persist();
  const raw = m.store.mk1;
  ok(typeof raw === 'string' && raw.length < 200000 && JSON.parse(raw).v === 1 && JSON.parse(raw).used === 1, 'the cache is saved under key mk1 as small JSON', raw && raw.length);
  ok(/^[a-z0-9_.-]{1,40}$/.test('mk1'), 'the key is allowed by the phone');
  // read it back in a fresh module
  const m2 = make({ V: 'm' }); m2.store.mk1 = raw; m2.MK.load();
  ok(m2.MK.state().q.XAU.usd === 4215.4 && m2.MK.state().used === 1, 'a saved cache is read back');
  // damaged / hostile caches
  const hostile = {
    v: 1, used: 1,
    q: { XAU: { usd: 'free', ts: 1, at: 2 }, XAG: { usd: 1e9, ts: 1, at: 2 } },
    h: { XAU: { at: 1, r: 1, pts: [[1, 'x'], [2, -4], 'bad'] }, XAG: 5 },
    s: [[1, 2], 'x', [1, 2, 'y'], [1, 4000, 50]],
    calc: { k: '<img onerror=alert(1)>', w: '1e999', m: '<b>', v: '15' }, rng: 'weekly',
    news: { cat: '../../etc', q: '<script>alert(1)</script>'.repeat(10), c: {
      gold: { at: 1, q: 'x', items: [
        { t: 'ok', u: 'https://news.google.com/rss/articles/A', s: 's', d: 1 },
        { t: 'js', u: 'javascript:alert(1)', s: 's', d: 1 },
        { t: 'other', u: 'https://evil.example/', s: 's', d: 1 },
        { t: 5, u: 'https://news.google.com/x', s: 's', d: 1 },
        { t: 'space', u: 'https://news.google.com/a b', s: 's', d: 1 }] },
      evil: { at: 1, q: 'x', items: [] }, __proto__: { at: 1, q: 'x', items: [] } } }
  };
  const m3 = make({ V: 'm' }); m3.store.mk1 = JSON.stringify(hostile); m3.MK.load();
  const s3 = m3.MK.state();
  ok(s3.q.XAU === undefined && s3.q.XAG === undefined, 'prices that are text or absurd are dropped');
  ok(!s3.h.XAU && !s3.h.XAG, 'a history without enough valid candles is dropped');
  ok(s3.s.length === 1 && s3.s[0][1] === 4000, 'only well-formed own readings survive', s3.s);
  ok(s3.calc.k === 'g21' && s3.calc.w === '' && s3.calc.m === '' && s3.calc.v === '15', 'calculator fields: unknown choice and non-numeric text are ignored', s3.calc);
  ok(s3.rng === 'm1', 'unknown range is ignored');
  ok(s3.news.cat === 'gold' && s3.news.q.indexOf('<') < 0 === (s3.news.q.indexOf('<') < 0) && s3.news.q.length <= 60, 'news topic falls back to the default and the stored search text is capped', s3.news);
  const items = (s3.news.c.gold || {}).items || [];
  ok(items.length === 1 && items[0].u === 'https://news.google.com/rss/articles/A', 'cached news keeps only well-formed https://news.google.com/ links', items);
  ok(!s3.news.c.evil, 'unknown news groups are dropped');
  const m4 = make({ V: 'm' }); m4.store.mk1 = '{not json'; m4.MK.load();
  ok(m4.MK.state().q.XAU === undefined, 'a corrupt cache is ignored, not fatal');
  const m5 = make({ V: 'm' }); m5.store.mk1 = JSON.stringify({ v: 2, q: { XAU: { usd: 4000, ts: 1, at: 2 } } }); m5.MK.load();
  ok(m5.MK.state().q.XAU === undefined, 'an unknown cache version is ignored');
}

// ---------- 11. no bridge ----------
{
  const m = make({ nat: false, V: 'k' });
  ok(m.MK.refresh(true) === false && m.sent.length === 0, 'without the phone bridge refresh does nothing');
}

// ---------- 12. the news digest the assistant reads ----------
{
  // a small stand-in for the browser's XML parser: enough for <item> lists with title / link / pubDate / source
  const FakeDOMParser = class {
    parseFromString(text) {
      const items = [...String(text).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => ({
        getElementsByTagName: n => { const r = new RegExp('<' + n + '(?: [^>]*)?>([\\s\\S]*?)</' + n + '>').exec(m[1]); return r ? [{ textContent: r[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') }] : []; }
      }));
      const bad = !/<rss/.test(text);
      return { getElementsByTagName: n => n === 'item' ? items : n === 'parsererror' ? (bad ? [{}] : []) : [] };
    }
  };
  const run = m => { let n = 0; while (m.timers.length && n++ < 50) { const t = m.timers.shift(); try { t.f(); } catch (e) { /* a late error stays late */ } } };
  const seed = (m, cat, q, at, n) => {
    const items = []; for (let i = 0; i < n; i++) items.push({ t: 'خبر ' + cat + ' ' + i, u: 'https://news.google.com/rss/articles/' + cat + i, s: 'مصدر', d: at - i * 60000 });
    const o = m.store.mk1 ? JSON.parse(m.store.mk1) : { v: 1, q: {}, h: {}, s: [], news: { cat: 'gold', q: '', c: {} } };
    o.news.c[cat] = { at, q, items }; m.store.mk1 = JSON.stringify(o);
  };
  const GQ = 'أسعار الذهب والفضة', EQ = 'الاقتصاد السعودي', SQ = 'سوق الأسهم السعودي';

  // a fresh saved list: no request at all, and only title / source / date go out
  {
    const m = make({ V: 'm', DOMParser: FakeDOMParser }); seed(m, 'gold', GQ, m.clock.t - 60000, 25);
    let got = null, sync = true, calledSync = false; m.MK.digest(['gold'], (d, bad) => { got = { d, bad }; calledSync = sync; }); sync = false;
    ok(got === null, 'digest: the answer never arrives before the call has returned');
    run(m);
    ok(got && got.d.length === 1 && got.bad === 0 && m.sent.length === 0, 'digest: a saved list under 10 minutes old is used with no request', { sent: m.sent, got });
    ok(got.d[0].cat === 'gold' && got.d[0].label === 'الذهب والفضة' && got.d[0].items.length === 8, 'digest: label comes from the topic list and 8 headlines are kept of 25', got.d[0].items.length);
    ok(got.d[0].items.every(it => Object.keys(it).sort().join() === 'd,s,t'), 'digest: a headline has only title, source and date (no link)');
    ok(JSON.stringify(got.d).indexOf('news.google.com') < 0, 'digest: no link appears anywhere in the result');
  }
  // an old saved list and a working network: fresh request, saved, handed out
  {
    const m = make({ V: 'm', DOMParser: FakeDOMParser }); seed(m, 'gold', GQ, m.clock.t - 11 * 60000, 3);
    let got = null; m.MK.digest(['gold', 'eco'], (d, bad) => { got = { d, bad }; });
    ok(m.sent.length === 2 && m.sent.every(allowed), 'digest: two topics, two requests, both addresses pass the phone\'s policy', m.sent);
    ok(m.sent[0].indexOf(encodeURIComponent(GQ)) > 0 && m.sent[1].indexOf(encodeURIComponent(EQ)) > 0, 'digest: the topics are asked for by their fixed search words');
    m.answer(1, () => [200, FX('news-gold.xml')]); run(m);
    ok(got === null, 'digest: it waits for every topic');
    m.answer(1, () => [200, FX('news-gold.xml')]); run(m);
    ok(got && got.d.length === 2 && got.bad === 0 && got.d[0].items.length >= 1 && got.d[1].items.length >= 1, 'digest: both topics come back', got);
    ok(got.d[0].at === m.clock.t && m.MK.state().news.c.gold.at === m.clock.t, 'digest: the new list is saved with the time it arrived');
    ok(m.timers.length >= 0 && m.MK.state().news.c.eco && m.MK.state().news.c.eco.q === EQ, 'digest: the other topic is saved too');
  }
  // one request fails: an older list stands in; with none, the topic is left out and counted
  {
    const m = make({ V: 'm', DOMParser: FakeDOMParser }); seed(m, 'gold', GQ, m.clock.t - 3 * 3600000, 4);
    let got = null; m.MK.digest(['gold', 'eco', 'stk'], (d, bad) => { got = { d, bad }; });
    m.answer(1, () => [0, '']); m.answer(1, () => [200, FX('news-gold.xml')]); m.answer(1, () => [200, FX('news-empty.xml')]); run(m);
    ok(got && got.bad === 2, 'digest: a failed request and an answer with no stories are both counted', got && got.bad);
    ok(got.d.length === 2 && got.d[0].cat === 'gold' && got.d[0].items.length === 4 && got.d[1].cat === 'eco', 'digest: the older gold list stands in, the failed topic with nothing saved is left out, order is kept', got.d.map(x => x.cat));
    ok(got.d[0].at === m.clock.t - 3 * 3600000, 'digest: the stand-in keeps its own (old) time');
  }
  // the saved list belongs to a different search: not used
  {
    const m = make({ V: 'm', DOMParser: FakeDOMParser }); seed(m, 'gold', 'something else', m.clock.t - 1000, 5);
    let got = null; m.MK.digest(['gold'], (d, bad) => { got = { d, bad }; });
    ok(m.sent.length === 1, 'digest: a saved list for another search is not trusted');
    m.answer(1, () => [500, '']); run(m);
    ok(got && got.d.length === 0 && got.bad === 1, 'digest: and when the request fails there is nothing to show', got);
  }
  // force, unknown and repeated topics, the default set, the limit of four
  {
    const m = make({ V: 'm', DOMParser: FakeDOMParser }); seed(m, 'gold', GQ, m.clock.t - 1000, 5);
    let n = 0; m.MK.digest(['gold'], () => n++, true); ok(m.sent.length === 1, 'digest: force skips even a fresh saved list');
    m.answer(undefined, () => [200, FX('news-gold.xml')]); run(m);
    const m2 = make({ V: 'm', DOMParser: FakeDOMParser });
    m2.MK.digest(['nope', 'gold', 'gold', '__proto__', 'eco'], () => {}); ok(m2.sent.length === 2, 'digest: unknown and repeated topics are ignored', m2.sent);
    const m3 = make({ V: 'm', DOMParser: FakeDOMParser }); m3.MK.digest(null, () => {});
    ok(m3.sent.length === 3 && m3.sent[0].indexOf(encodeURIComponent(GQ)) > 0 && m3.sent[1].indexOf(encodeURIComponent(EQ)) > 0 && m3.sent[2].indexOf(encodeURIComponent(SQ)) > 0, 'digest: with no topics it reads gold and silver, the Saudi economy and shares');
    const m4 = make({ V: 'm', DOMParser: FakeDOMParser }); m4.MK.digest(['gold', 'eco', 'stk', 'sav', 'off'], () => {});
    ok(m4.sent.length === 4, 'digest: at most four topics', m4.sent.length);
    const m5 = make({ V: 'm', DOMParser: FakeDOMParser }); let c5 = 0; m5.MK.digest([], () => c5++); m5.MK.digest(['q'], () => c5++); run(m5);
    ok(c5 === 1 && m5.sent.length === 3, 'digest: a custom-search topic is not one the assistant reads (nothing asked for it, and the callback still fires once)', { c5, sent: m5.sent.length });
  }
  // no phone bridge
  {
    const m = make({ nat: false, V: 'm' }); let got = null; m.MK.digest(['gold', 'eco'], (d, bad) => { got = { d, bad }; }); run(m);
    ok(got && got.d.length === 0 && got.bad === 2 && m.sent.length === 0, 'digest: without the phone bridge it answers with nothing and counts the topics as failed', got);
  }
  // a callback that throws does not break the module
  {
    const m = make({ V: 'm', DOMParser: FakeDOMParser }); seed(m, 'gold', GQ, m.clock.t - 1000, 2);
    m.MK.digest(['gold'], () => { throw new Error('boom'); }); run(m);
    ok(m.MK.state().news.c.gold.items.length === 2, 'digest: a callback that throws leaves the saved news alone');
  }
}

console.log('\n' + passes + ' passed, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
