/* sms.js: bank messages -> suggestions -> one tap into the right month.

   How it works
   - On Android the app can read the inbox (READ_SMS): by default every sender whose name has letters (banks, apps; never phone numbers), or only the ones she picked. The page parses them here.
   - Every transaction becomes a "suggestion" (D.sms.pend). Nothing is added to a month until she confirms it, except what she has allowed to be added by itself (see "the switch" below).
   - Pasted messages go through the same parser, so the paste box in Settings doubles as a tester.
   - A date is mapped to a pay period the same way curBlock() does it (day D.pay or later belongs to that month's period).
   - Closed months stay closed: a purchase that falls in one can only be added as a new paid entry, never linked to an existing item or plan payment, and never deleted.
   - Older months: the range setting reads further back; each message goes to the period of its own date; a preview per month precedes any bulk add.
   - Only amount, merchant, card digits, date and a short copy of the text are kept, and only until the suggestion is handled.

   Data added to D:  D.sms = { v:2, mode:'all'|'pick', senders:[] (pick mode), skip:[] (senders left out in all mode), known:[] (senders seen with transactions),
     since:ms, rng:'blk'|'30'|'90'|'180'|'yr'|'all', seen:{hash:ms}, pend:[...], map:{merchantKey:{t:'i',id}|{t:'x',c,g}} }
   The switch (off until she turns it on in Settings): D.sms.auto = 1, D.sms.autoFrom = the moment she turned it on, D.sms.alog = the last 40 additions made by itself
     [{p: the suggestion as it was, y, m: its month, n: name, a: amount, k: the note written on the entry, at: when, u: 1 once she has seen it}].
     A message is looked at once, when it first arrives (p.chk). It is added by itself only if it came after autoFrom, was read from the inbox (not pasted or shared), is a plain
     purchase in riyals under SMS_AUTO_MAX with a merchant name, falls in a month that exists and is open, and does not look like something already recorded, an installment or an existing item.
     Everything else waits in the review list as before. "Undo" removes the entry and puts the suggestion back in the review list for good (p.noauto).
     A restored backup always comes back with the switch off (applyState), so an old backup can never replay messages.
   Installment plans (D.plans) may carry sn (sender) and kw (words): a matching message marks that plan's payment paid.
   The parser at the top is pure (no DOM) so it is unit-tested in Node. */

/* ============================== parser ============================== */
var SMS_AD = '٠١٢٣٤٥٦٧٨٩', SMS_PD = '۰۱۲۳۴۵۶۷۸۹';
function smsNorm(t) {
  return String(t == null ? '' : t)
    .replace(/[٠-٩]/g, function (c) { return SMS_AD.indexOf(c); })
    .replace(/[۰-۹]/g, function (c) { return SMS_PD.indexOf(c); })
    .replace(/٫/g, '.').replace(/٬/g, ',')
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\r/g, '').replace(/[ \t ]+/g, ' ').replace(/\n[ \t]+/g, '\n').trim();
}

var SMS_NO = /(otp|one[- ]?time|verification|passcode|رمز\s*(?:التحقق|الدخول|السري|التفعيل|التأكيد|لمرة)|كلمة\s*(?:المرور|السر)|لا\s*تشارك|do not share)/i;
var SMS_FAIL = /(declined|rejected|unsuccessful|failed|not\s+approved|insufficient|رفض|مرفوض|فشل|لم\s*تتم|غير\s*ناجح|غير\s*كاف|تعذر)/i;
var SMS_PROMO = /(عرض|offer|promo|cashback|كاش\s*باك|استمتع|اربح|\d\s*%|%\s*\d)/i;
var SMS_STRONG = /(شراء|purchase|\bpos\b|سحب|withdraw|سداد|sadad|حوالة|transfer|debited|تم\s*خصم|إيداع|ايداع|deposit|credited|راتب|salary)/i;

/* returns [direction, kind] or null.  direction: 'out' (money left) or 'in' (money came in) */
function smsKind(t) {
  var u = t.replace(/credit\s*card|بطاقة\s*(?:ال)?ائتمان\w*|credit\s*limit|الحد\s*الائتماني/gi, ' ');
  if (/(refund|reversal|reversed|استرداد|استرجاع|إرجاع|ارجاع|عكس\s*عملية|إلغاء\s*عملية)/i.test(u)) return ['in', 'refund'];
  if (/(راتب|رواتب|salary|payroll)/i.test(u)) return ['in', 'salary'];
  if (/((?:حوالة|تحويل|transfer)\s*(?:ال)?واردة?|incoming|وارد|deposit|إيداع|ايداع|credited|received|استلام|تم\s*إضافة|إضافة\s*مبلغ)/i.test(u)) return ['in', 'deposit'];
  if (/(سحب|withdraw|\batm\b|صراف|cash\s*advance)/i.test(u)) return ['out', 'atm'];
  if (/(سداد|sadad|فاتورة|bill\s*pay)/i.test(u)) return ['out', 'bill'];
  if (/(شراء|مشتريات|purchase|\bpos\b|نقاط\s*البيع|apple\s*pay|google\s*pay|mada\s*pay|online\s*payment|\bpayment\b|دفع|تم\s*خصم|debited|\bspent\b|مدفوعات)/i.test(u)) return ['out', 'purchase'];
  if (/(حوالة|تحويل|transfer)/i.test(u)) return ['out', 'transfer'];
  return null;
}

var SMS_CUR = '(?:SAR|SR|S\\.R\\.?|ر\\.?\\s?س\\.?|ريال(?:ات)?(?:\\s*سعودي)?|USD|EUR|GBP|AED|KWD|BHD|QAR|OMR|EGP|JOD|TRY|INR|PKR|\\$|€|£)';
var SMS_NUM = '(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?';
var SMS_BAL = /(balance|avail|remaining|limit|رصيد|الرصيد|المتاح|المتبقي|الحد\s|fee|رسوم|عمولة|\bvat\b|ضريبة|المستحق)/i;
function smsCurCode(c) {
  c = String(c || '').trim();
  if (!c || /^(SAR|SR|S\.R\.?)$/i.test(c) || /^ر/.test(c)) return 'SAR';
  if (c === '$') return 'USD'; if (c === '€') return 'EUR'; if (c === '£') return 'GBP';
  return c.toUpperCase();
}
/* first real amount of the message: skips balances, limits and fees */
function smsAmount(t) {
  var c = [], m, r;
  r = new RegExp('(^|[^A-Za-z0-9])(' + SMS_CUR + ')\\s*[:\\-]?\\s*(' + SMS_NUM + ')(?![\\d])', 'gi');
  while ((m = r.exec(t))) c.push({ i: m.index + m[1].length + m[0].slice(m[1].length).search(/\d/), v: m[3], cur: m[2] });
  r = new RegExp('(^|[^\\d.,])(' + SMS_NUM + ')\\s*(' + SMS_CUR + ')(?![A-Za-z])', 'gi');
  while ((m = r.exec(t))) c.push({ i: m.index + m[1].length, v: m[2], cur: m[3] });
  r = new RegExp('(?:amount|المبلغ|مبلغ|بمبلغ|قيمة|value)\\s*[:：]?\\s*(' + SMS_NUM + ')(?:\\s*(' + SMS_CUR + ')(?![A-Za-z]))?', 'gi');
  while ((m = r.exec(t))) {
    var cu = m[2];
    if (!cu) { var near = t.slice(m.index + m[0].length, m.index + m[0].length + 8).match(new RegExp('^\\s*(' + SMS_CUR + ')', 'i')); cu = near ? near[1] : ''; }
    c.push({ i: m.index + m[0].indexOf(m[1]), v: m[1], cur: cu });
  }
  c.sort(function (a, b) { return a.i - b.i; });
  for (var k = 0; k < c.length; k++) {
    var ls = t.lastIndexOf('\n', c[k].i) + 1, back = t.slice(Math.max(ls, c[k].i - 30), c[k].i);
    if (SMS_BAL.test(back)) continue;
    var v = parseFloat(c[k].v.replace(/,/g, ''));
    if (!(v > 0)) continue;
    return { v: Math.round(v * 100) / 100, cur: smsCurCode(c[k].cur) };
  }
  return null;
}

var SMS_STOP = '(?=\\s+(?:by|on|using|via|with|date|card|ending|to|from|at|في|بـ|بواسطة|بتاريخ|بطاقة|بالبطاقة|ببطاقة|باستخدام|إلى|الى|لدى|عند|من|remaining|available|balance|الرصيد|رصيد)(?=[\\s:]|$)|\\s+\\d{1,4}[\\/\\-]\\d{1,2}[\\/\\-]\\d{1,4}|[\\n;]|\\.\\s|\\.$|$)';
var SMS_KEYS = 'merchant|store|beneficiary|payee|sender|at|to|from|من|لدى|عند|المتجر|متجر|التاجر|الجهة|اسم\\s*التاجر|المستفيد|المرسل|إلى|الى';
function smsCleanName(s) {
  s = String(s || '').replace(/[*•]{2,}\s*\d*/g, ' ').replace(/^(?:متجر|المتجر)\s+/, '').replace(/[\s.,:;\-_]+$/, '').replace(/^[\s.,:;\-_]+/, '').replace(/\s+/g, ' ').trim();
  if (s.length > 40) s = s.slice(0, 40).trim();
  if (!/[A-Za-z؀-ۿ]/.test(s)) return '';
  if (/^(?:\d|your\b|account\b|acc\b|card\b|حساب|حسابك|بطاقة|بطاقتك)/i.test(s)) return '';
  if (/\d[\d,.]*\s*(?:SAR|SR|ريال)|(?:SAR|SR|ريال)\s*\d/i.test(s)) return '';
  return s;
}
/* the shop / person on the other side of the transaction; kind decides which words can introduce it */
function smsMerchant(t, kind) {
  var m = t.match(new RegExp('(?:^|\\n)\\s*(?:' + SMS_KEYS + ')\\s*[:：]\\s*([^\\n]+)', 'i')), n;
  if (m && (n = smsCleanName(m[1]))) return n;
  var r = new RegExp('(?:^|[\\s,;])(?:' + SMS_KEYS + ')\\s*[:：]\\s*([^\\n]+?)' + SMS_STOP, 'gi'), x;
  while ((x = r.exec(t))) { if ((n = smsCleanName(x[1]))) return n; }
  m = t.match(/(?:^|\n)\s*من\s+([^\n:]+)(?=\n|$)/);
  if (m && (n = smsCleanName(m[1]))) return n;
  var lead = kind === 'in' ? '(?:\\bfrom\\b|من\\s+(?!حساب|محفظ|بطاق|رصيد))' : '(?:\\bat\\b|\\bto\\b|لدى|عند|إلى|الى|من\\s+(?=[A-Za-z]))';
  r = new RegExp(lead + '\\s*([^\\n]+?)' + SMS_STOP, 'gi');
  while ((x = r.exec(t))) { if ((n = smsCleanName(x[1]))) return n; }
  return '';
}
function smsCard(t) {
  var m = t.match(/(?:card|بطاقة|البطاقة|ending|ends(?:\s*with)?|منتهية\s*ب|تنتهي\s*ب|مدى)\s*[:#]?\s*(?:\*+|x+|\.{2,}|•+|…)?\s*(\d{4})(?!\d)/i) ||
    t.match(/(?:\*{2,}|x{2,}|•{2,}|\.{3,}|…)\s*(\d{4})(?!\d)/i);
  return m ? m[1] : '';
}
/* a date written inside the message (day first, as Saudi banks write it); null when there is none or it is a Hijri date */
function smsDate(t) {
  var m = t.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?/), y, mo, d, h = 0, mi = 0;
  if (m && +m[1] >= 1900 && +m[1] <= 2100) { y = +m[1]; mo = +m[2]; d = +m[3]; h = +(m[4] || 0); mi = +(m[5] || 0); }
  else {
    m = t.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})(?:[ T]+(\d{1,2}):(\d{2}))?/);
    if (!m) return null;
    d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000;
    if (y < 1900 || y > 2100) return null;
    if (mo > 12 && d <= 12) { var tmp = d; d = mo; mo = tmp; }
    h = +(m[4] || 0); mi = +(m[5] || 0);
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  var dt = new Date(y, mo - 1, d, h, mi);
  return isNaN(dt.getTime()) ? null : dt.getTime();
}
/* one message -> {kind:'out'|'in', sub, amt, cur, mer, card, ts} or null when it is not a money transaction */
function smsParse(body, ts, now) {
  var t = smsNorm(body);
  if (t.length < 8) return null;
  if (SMS_NO.test(t) || SMS_FAIL.test(t)) return null;
  var k = smsKind(t);
  if (!k) return null;
  if (SMS_PROMO.test(t) && !SMS_STRONG.test(t)) return null;
  var a = smsAmount(t);
  if (!a) return null;
  now = now || Date.now();
  var when = ts || smsDate(t) || now;
  if (when > now + 36 * 36e5) when = now;
  return { kind: k[0], sub: k[1], amt: a.v, cur: a.cur, mer: smsMerchant(t, k[0]), card: smsCard(t), ts: when };
}
/* pasted text -> list of message strings: blank line between messages; or one message per line when every line stands alone */
function smsSplit(text) {
  var out = [], chunks = smsNorm(text).split(/\n\s*\n+/);
  chunks.forEach(function (c) {
    c = c.trim(); if (!c) return;
    var lines = c.split('\n').filter(function (l) { return l.trim(); });
    if (lines.length > 1 && lines.filter(function (l) { return !!smsParse(l, 1, 2); }).length > 1) lines.forEach(function (l) { out.push(l.trim()); });
    else out.push(c);
  });
  return out;
}
function smsKey(m) { return String(m || '').toLowerCase().replace(/[^a-z0-9؀-ۿ]/g, '').slice(0, 20); }
function smsHash(s) {
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57, c, i;
  for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
/* a first guess of the group from the merchant name; she can change it and the app then remembers her choice */
var SMS_GROUPS = [
  ['bills', /(stc\b|mobily|zain|موبايلي|زين|electric|كهرباء|water|مياه|sadad|فاتورة|salam|virgin)/i],
  ['subs', /(netflix|spotify|apple\.com|itunes|icloud|youtube|google\s*(?:one|play|storage)|shahid|anghami|osn|disney|openai|chatgpt|adobe|microsoft)/i],
  ['car', /(petrol|fuel|بنزين|aldrees|الدريس|sasco|ساسكو|uber|careem|كريم|bolt|parking|موقف|salik|مواقف)/i],
  ['care', /(pharmacy|صيدلية|nahdi|النهدي|dawaa|الدواء|clinic|عيادة|salon|صالون|hospital|مستشفى|spa)/i],
  ['give', /(ehsan|إحسان|احسان|charit|جمعية خيرية|تبرع|donat|صدقة|صدقه|زكاة|zakat|وقف)/i],
  ['gift', /(gift|هدية|هدايا|بوكيه|flower)/i],
  ['food', /(restaurant|مطعم|cafe|coffee|كافيه|قهوة|starbucks|البيك|albaik|mcdonald|kfc|burger|pizza|بيتزا|hungerstation|jahez|جاهز|ninja|toyou|panda|بنده|tamimi|التميمي|danube|الدانوب|carrefour|كارفور|lulu|لولو|bakery|مخبز|market|سوبر|mart)/i],
  ['shop', /(amazon|noon|jarir|جرير|extra|اكسترا|ikea|shein|namshi|zara|h&m|centrepoint|max\b|sephora|mall|مول|store|متجر)/i]
];
function smsGroupGuess(name, sub) {
  if (sub === 'bill') return [0, 'bills'];
  for (var i = 0; i < SMS_GROUPS.length; i++) if (SMS_GROUPS[i][1].test(name || '')) return [SMS_GROUPS[i][0] === 'bills' ? 0 : 1, SMS_GROUPS[i][0]];
  return [1, 'other'];
}
var SMS_LABEL = { purchase: 'شراء', atm: 'سحب نقدي', transfer: 'حوالة', bill: 'سداد فاتورة', refund: 'استرداد', salary: 'راتب', deposit: 'إيداع' };

/* ---- the switch: the rule that decides whether one message may be added by itself (pure, no DOM; the page gathers ctx) ---- */
var SMS_AUTO_MAX = 3000;   /* riyals: a bigger purchase is always looked at by her */
var SMS_AUTO_KEEP = 40;    /* how many additions made by itself stay in the list */
var SMS_AUTO_BATCH = 20;   /* the most it adds in one look at the inbox; the rest wait for her (a flood of fake messages cannot fill a month) */
/* p = a suggestion from smsIngest, ctx = { on, from, year, locked, dup, plan, link, full }. Returns '' when it may be added by itself, otherwise the reason it waits. */
function smsAutoWhy(p, ctx) {
  if (!ctx || !ctx.on) return 'off';
  if (p.chk) return 'seen';
  if (p.noauto) return 'undone';
  if (typeof p.src !== 'string' || !p.src) return 'pasted';
  if (!smsNum(ctx.from) || !(ctx.from > 0) || !smsNum(p.ts) || p.ts < ctx.from) return 'old';
  if (p.kind !== 'out' || p.sub !== 'purchase') return 'kind';
  if (p.cur !== 'SAR') return 'cur';
  if (!smsNum(p.amt) || !(p.amt > 0) || p.amt > SMS_AUTO_MAX) return 'amt';
  if (typeof p.mer !== 'string' || p.mer.trim().length < 2) return 'mer';
  if (p.dp) return 'dp';
  if (!ctx.year) return 'noyr';
  if (ctx.locked) return 'lock';
  if (ctx.dup) return 'dup';
  if (ctx.plan) return 'plan';
  if (ctx.link) return 'link';
  if (ctx.full) return 'batch';
  return '';
}
function smsNum(v) { return typeof v === 'number' && isFinite(v); }
/* the noun after a count: 1 عملية, 2-10 عمليات, 11 and more عملية */
function smsOpsWord(n) { return n === 1 || n >= 11 ? 'عملية' : 'عمليات'; }
/* one entry of D.sms.alog must be something the page can show and undo safely (a backup file or an older version can carry anything) */
function smsAutoOk(e) {
  return !!e && typeof e === 'object' && typeof e.n === 'string' && typeof e.k === 'string' && smsNum(e.y) && smsNum(e.m) && e.m >= 1 && e.m <= 12 && smsNum(e.a) &&
    !!e.p && typeof e.p === 'object' && typeof e.p.h === 'string' && smsNum(e.p.ts) && e.p.kind === 'out' && smsNum(e.p.amt);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { smsParse: smsParse, smsSplit: smsSplit, smsKey: smsKey, smsDate: smsDate, smsNorm: smsNorm, smsGroupGuess: smsGroupGuess, smsHash: smsHash, smsAutoWhy: smsAutoWhy, smsAutoOk: smsAutoOk, smsOpsWord: smsOpsWord, SMS_AUTO_MAX: SMS_AUTO_MAX, SMS_AUTO_BATCH: SMS_AUTO_BATCH, SMS_AUTO_KEEP: SMS_AUTO_KEEP };
}

/* ============================== data and scanning ============================== */
function smsD() {
  if (!D.sms) D.sms = { v: 2, mode: 'all', senders: [], skip: [], known: [], since: 0, rng: 'blk', seen: {}, pend: [], map: {} };
  var s = D.sms;
  s.senders = s.senders || []; s.skip = s.skip || []; s.known = s.known || []; s.seen = s.seen || {}; s.pend = s.pend || []; s.map = s.map || {}; s.rng = s.rng || 'blk';
  /* data saved by v1.2.0: from now on every bank is followed; the range is read once more and handled messages are skipped by their hash */
  if (!s.v) { s.v = 2; s.mode = 'all'; s.since = 0; }
  if (!s.mode) s.mode = 'all';
  /* the switch's own keys, only when they exist: anything else is dropped */
  if (s.alog !== undefined) s.alog = Array.isArray(s.alog) ? s.alog.filter(smsAutoOk).slice(-SMS_AUTO_KEEP) : [];
  if (s.auto !== undefined) s.auto = s.auto ? 1 : 0;
  if (s.autoFrom !== undefined && !(smsNum(s.autoFrom) && s.autoFrom > 0)) s.autoFrom = 0;
  return s;
}
function smsPend() { return smsD().pend; }
function smsBlock(ts) {
  var d = new Date(ts), p = payD(), y = d.getFullYear(), m = d.getMonth() + 1;
  if (d.getDate() < p) { m--; if (m < 1) { m = 12; y--; } }
  return { y: y, m: m };
}
function smsShift(b, k) { var t = b.y * 12 + b.m - 1 + k; return { y: Math.floor(t / 12), m: t % 12 + 1 }; }
function smsCover(b) { return covName(b.m) + ' ' + covYear(b.y, b.m); }
var SMS_RNG = [['blk', 'بداية الفترة الحالية'], ['30', 'آخر 30 يوم'], ['90', 'آخر 90 يوم'], ['180', 'آخر 6 أشهر'], ['yr', 'من بداية السنة'], ['all', 'كل الرسائل اللي على الجوال']];
function smsRangeStart(rng) {
  var now = Date.now();
  if (rng === '30') return now - 30 * DAY;
  if (rng === '90') return now - 90 * DAY;
  if (rng === '180') return now - 180 * DAY;
  if (rng === 'yr') return new Date(D.cur, 0, payD()).getTime();
  if (rng === 'all') return 1;
  var cb = curBlock();
  return new Date(cb.y, cb.m - 1, payD()).getTime();
}
function smsIso(ts) { var d = new Date(ts); function z(n) { return (n < 10 ? '0' : '') + n; } return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
function smsFmtDate(ts) {
  var d = new Date(ts); function z(n) { return (n < 10 ? '0' : '') + n; }
  return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
}
function smsPrune(s) {
  var ks = Object.keys(s.seen);
  if (ks.length <= 3000) return;
  ks.sort(function (a, b) { return s.seen[a] - s.seen[b]; });
  ks.slice(0, ks.length - 2400).forEach(function (k) { delete s.seen[k]; });
}
/* messages [{a, b, d}] -> new suggestions {n, noyr}. paste=true: no sender and no received time.
   A message dated in a year the app does not have is dropped (counted in noyr); pasted ones stay so the review can explain. */
function smsIngest(list, paste) {
  var s = smsD(), r = { n: 0, noyr: 0 };
  list.forEach(function (m) {
    var h = smsHash((paste ? 'paste' : m.a + '|' + m.d) + '|' + smsNorm(m.b));
    if (s.seen[h] || s.pend.some(function (q) { return q.h === h; })) return;
    var p = smsParse(m.b, paste ? 0 : m.d, Date.now());
    if (!p) return;
    p.h = h; p.src = paste ? '' : m.a; p.raw = smsNorm(m.b).slice(0, 240);
    if (!paste) {
      if (!D.yrs[smsBlock(p.ts).y]) { s.seen[h] = p.ts; r.noyr++; return; }
      if (m.a && s.known.indexOf(m.a) < 0) { s.known.push(m.a); if (s.known.length > 40) s.known.shift(); }
      if (p.kind === 'out') {
        var o = s.pend.filter(function (q) { return q.kind === 'out' && q.src && q.src !== p.src && Math.abs(q.amt - p.amt) < 0.01 && Math.abs(q.ts - p.ts) < 30 * 60e3; })[0];
        if (o) p.dp = o.src;
      }
    }
    s.pend.push(p); s.seen[h] = p.ts; r.n++;
  });
  if (s.pend.length > 600) s.pend = s.pend.slice(-600);
  smsPrune(s);
  return r;
}
var SMSLAST = { n: 0, noyr: 0, trunc: false, auto: 0 };
function smsScan() {
  var s = smsD(), r = SMSLAST = { n: 0, noyr: 0, trunc: false, auto: 0 };
  if (!NAT.ok || NAT.sms() !== 'granted') return 0;
  if (s.mode === 'pick' && !s.senders.length) return 0;
  var max = (s.rng === 'yr' || s.rng === 'all') ? 3000 : 800;
  var list = NAT.readSms(s.since || smsRangeStart(s.rng), s.mode === 'pick' ? s.senders : null, max);
  list.sort(function (a, b) { return a.d - b.d; });
  var newest = list.length ? list[list.length - 1].d : 0;
  r.trunc = list.length >= max;
  if (s.mode !== 'pick' && s.skip.length) list = list.filter(function (m) { return s.skip.indexOf(String(m.a).toLowerCase()) < 0; });
  var g = smsIngest(list, false);
  r.auto = smsAutoRun();
  r.n = Math.max(0, g.n - r.auto); r.noyr = g.noyr;
  if (newest) s.since = Math.max(s.since || 0, newest);
  if (r.n || r.auto || newest) {
    save();
    if ((r.n || r.auto) && typeof V !== 'undefined' && V === 'm' && !$('sh').classList.contains('on')) render();
  }
  if (r.auto && typeof fxToast === 'function') fxToast('أضفت ' + r.auto + (' ' + smsOpsWord(r.auto)) + ' من رسائل البنك بنفسي ✓');
  return r.n;
}
function smsReport() {
  var r = SMSLAST, a = [];
  if (r.auto) a.push('أضفت ' + r.auto + (' ' + smsOpsWord(r.auto)) + ' بنفسي ✓');
  a.push(r.n ? 'لقيت ' + r.n + (' ' + smsOpsWord(r.n) + ' جديدة') + ' ✓' : (r.auto ? '' : 'ما فيه عمليات جديدة.'));
  if (r.noyr) a.push(r.noyr + ' أقدم من سنوات التطبيق فتجاهلتها.');
  if (r.trunc) a.push('فيه رسائل أقدم ما قريتها (الحد 3000)، اختاري مدة أقصر.');
  return a.filter(Boolean).join(' ');
}
/* text shared from the Messages app (Share, or "process text" on a selected message): same path as the paste box */
function smsTakeShared() {
  var t = NAT.shared();
  if (!t) return 0;
  var msgs = smsSplit(t), known = msgs.filter(function (m) { return smsParse(m, 0, Date.now()); });
  var r = smsIngest(msgs.map(function (m) { return { a: '', b: m, d: 0 }; }), true);
  save();
  if (r.n) {
    if (typeof closeSh === 'function') closeSh();
    smsReview(smsPend().length - r.n);
  } else if (typeof fxToast === 'function') {
    fxToast(known.length ? 'هذي الرسالة موجودة أصلاً في المراجعة' : 'ما فهمت الرسالة. الصقيها في الإعدادات (رسائل البنك) وأقول لك ليش');
  }
  return r.n;
}
function smsInit() { smsD(); setTimeout(function () { smsTakeShared(); smsScan(); }, 500); }
if (typeof window !== 'undefined') {
  (function () {
    var prev = window.__resumed;
    window.__resumed = function () { if (prev) prev(); if (typeof D !== 'undefined') { smsTakeShared(); smsScan(); } };
  })();
  window.__smsChanged = function () {
    if (typeof D === 'undefined') return;
    var s = smsD(), granted = NAT.sms() === 'granted';
    if (granted && s.mode === 'pick' && !s.senders.length) { smsPickSheet(false); return; }
    var n = smsScan();
    if (typeof V !== 'undefined' && V === 'g' && !$('sh').classList.contains('on')) render();
    if (granted && n && typeof fxToast === 'function') fxToast('لقيت ' + n + (' ' + smsOpsWord(n)) + ' تنتظر مراجعتك ✓');
  };
}

/* ============================== the switch: add the clear ones by itself ============================== */
/* what the rule needs to know about one message and her months */
function smsAutoCtx(p) {
  var s = smsD(), b = smsBlock(p.ts), Y = D.yrs[b.y];
  var ctx = { on: !!s.auto, from: s.autoFrom, year: !!Y, locked: false, dup: false, plan: false, link: false, sug: null };
  if (!Y) return ctx;
  ctx.locked = fxLocked(b.y, b.m);
  ctx.dup = !!smsDupOf(p, b, Y);
  ctx.plan = (D.plans || []).some(function (pl) { return smsPlanHit(pl, p); });
  ctx.sug = smsSuggest(p, smsLinkable(b, Y), b, []);
  ctx.link = ctx.sug.t !== 'x';
  return ctx;
}
/* looks at every message that has not been looked at yet; returns how many it added. A message that waits is marked (p.chk) and is never reconsidered later. */
function smsAutoRun() {
  var s = smsD();
  if (!s.auto || !(s.autoFrom > 0)) return 0;
  var added = [];
  s.pend.slice().forEach(function (p) {
    if (p.chk) return;
    var ctx = smsAutoCtx(p);
    ctx.full = added.length >= SMS_AUTO_BATCH;
    var why = smsAutoWhy(p, ctx);
    p.chk = 1;
    if (why) return;
    var b = smsBlock(p.ts), o = { v: 'new', auto: true, learn: false, amt: p.amt, name: ctx.sug.name || p.mer, c: ctx.sug.c == null ? 1 : ctx.sug.c, g: ctx.sug.g || 'other' };
    if (!smsApply(p, o).ok) return;
    s.pend.splice(s.pend.indexOf(p), 1);
    added.push({ p: p, y: b.y, m: b.m, n: o.name, a: p.amt, k: smsNote(p, true), at: Date.now(), u: 0 });
  });
  if (added.length) s.alog = (s.alog || []).concat(added).slice(-SMS_AUTO_KEEP);
  return added.length;
}
/* the entry an addition made (the same name, amount and note, still paid); -1 when she changed or deleted it */
function smsAutoFind(e) {
  var Y = D.yrs[e.y], x = Y && Y.m[e.m] ? Y.m[e.m].x : [];
  for (var i = x.length - 1; i >= 0; i--) if (x[i][0] === e.n && x[i][1] === e.a && x[i][2] === 1 && x[i][4] === e.k) return i;
  return -1;
}
/* undo: the entry leaves the month and the suggestion goes back to the review list, where the switch will not touch it again */
function smsAutoUndo(i) {
  var s = smsD(), e = (s.alog || [])[i];
  if (!smsAutoOk(e)) return { ok: false, msg: 'ما لقيتها في القائمة' };
  if (!D.yrs[e.y] || !D.yrs[e.y].m[e.m]) return { ok: false, msg: 'هذا الشهر ما عاد موجود في التطبيق' };
  if (fxLocked(e.y, e.m)) return { ok: false, msg: 'هذا الشهر انقفل، ما أقدر أتراجع. احذفيها من الشهر لو تبين.' };
  var k = smsAutoFind(e);
  if (k < 0) return { ok: false, msg: 'تغيّرت بعد ما انضافت أو انحذفت، فما أقدر أتراجع عنها لحالي.' };
  D.yrs[e.y].m[e.m].x.splice(k, 1);
  e.p.chk = 1; e.p.noauto = 1;
  if (!s.pend.some(function (q) { return q.h === e.p.h; })) s.pend.push(e.p);
  s.alog.splice(i, 1);
  save();
  return { ok: true, msg: 'رجّعتها لقائمة المراجعة ✓' };
}
function smsAutoUnseen() { return (smsD().alog || []).filter(function (e) { return !e.u; }); }
function smsAutoSheet() {
  var s = smsD(), al = s.alog || [], rows = '';
  for (var i = al.length - 1; i >= 0 && i >= al.length - 20; i--) {
    var e = al[i];
    rows += '<div class="ln"><span><b>' + esc(e.n) + '</b><br><span class="mut">' + smsFmtDate(e.p.ts) + ' • ' + smsCover({ y: e.y, m: e.m }) + '</span></span><b>' + fm(e.a) + '</b></div>' +
      '<div class="rw" style="margin:0 0 10px"><button class="bt g" data-sms-undo="' + i + '">تراجعي</button></div>';
  }
  al.forEach(function (e) { e.u = 1; });
  save();
  $('shb').innerHTML = '<h3>' + ic('chat') + ' اللي أضفته بنفسي</h3>' +
    (rows ? '<p class="mut">«تراجعي» تشيل العملية من الشهر وترجعها لقائمة المراجعة.</p>' + rows : '<p class="mut">ما أضفت شي بنفسي لين الحين.</p>') +
    '<div class="rw"><button class="bt g" id="smalx">تمام</button></div>';
  openSh();
  $('smalx').onclick = function () { closeSh(); render(); };
}

/* ============================== month banner ============================== */
function smsBanner(h) {
  var n = smsPend().length, u = smsAutoUnseen(), top = '', mid = '';
  if (u.length) {
    top = '<div class="card" style="border-inline-start:4px solid var(--ac)"><b>' + ic('chat') + ' أضفت ' + (u.length === 1 ? 'عملية وحدة' : u.length + ' ' + smsOpsWord(u.length)) + ' من رسائل البنك بنفسي</b><div class="mut" style="margin-top:4px">المجموع ' + fm(u.reduce(function (t, e) { return t + e.a; }, 0)) + '. تقدرين تتراجعين عن أي وحدة وترجع لقائمة المراجعة.</div><div class="rw"><button class="bt" data-sms-al="open">شوفيها</button><button class="bt g" data-sms-al="ok">تمام</button></div></div>';
  }
  if (n) {
    mid = '<div class="card" style="border-inline-start:4px solid var(--ac2)"><b>' + ic('chat') + ' ' + (n === 1 ? 'عملية وحدة' : n + ' ' + smsOpsWord(n)) + ' من رسائل البنك تنتظر مراجعتك</b><div class="mut" style="margin-top:4px">ما تنضاف لأي شهر إلا بعد ما توافقين عليها.</div><div class="rw"><button class="bt" data-sms-rev="1">راجعيها</button></div></div>';
  }
  return top + mid + h;
}

/* ============================== installments: link a plan to a sender / keyword ============================== */
/* plan.sn = sender name (exact, any letter case), plan.kw = words separated by | or comma (any one matches).
   Both filled: both must match. Tabby / Tamara plans match by their own name when nothing is written. */
function smsPlanWords(pl) {
  var kw = String(pl.kw || '').trim();
  if (!kw) { if (pl.prov === 'تابي') kw = 'tabby|تابي'; else if (pl.prov === 'تمارا') kw = 'tamara|تمارا'; }
  return kw.split(/[|,،]/).map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
}
function smsPlanHit(pl, p) {
  if (p.kind !== 'out') return false;
  var sn = String(pl.sn || '').trim().toLowerCase(), words = smsPlanWords(pl), src = String(p.src || '').toLowerCase();
  if (!sn && !words.length) return false;
  if (sn && src && src !== sn) return false;
  if (sn && !src && !words.length) return false;
  if (words.length) {
    var hay = (src + ' ' + (p.mer || '') + ' ' + (p.raw || '')).toLowerCase();
    if (!words.some(function (w) { return hay.indexOf(w) >= 0; })) return false;
  }
  return true;
}
function smsPlanTag(pl) {
  var words = smsPlanWords(pl), sn = String(pl.sn || '').trim();
  if (!sn && !words.length) return '';
  return '<div class="mut">' + ic('link', 's') + ' يتعلّم مدفوع من رسائل: ' + esc([sn, words.join(' / ')].filter(Boolean).join(' + ')) + '</div>';
}
/* the two extra inputs of the installment sheet (ids p9, p10) */
function smsPlanFields(p) {
  var auto = smsPlanWords({ prov: p.prov, kw: '' }).join('|');
  return '<label>اربطيه برسائل البنك (اختياري)</label><input id="p9" list="p9l" value="' + esc(p.sn || '') + '" placeholder="اسم المرسل مثل Tamara أو اسم بنكك" autocomplete="off"><datalist id="p9l">' +
    smsD().known.map(function (k) { return '<option value="' + esc(k) + '">'; }).join('') + '</datalist>' +
    '<label>كلمة تظهر في رسالة القسط</label><input id="p10" value="' + esc(p.kw || '') + '" placeholder="' + esc(auto || 'مثل: تمويل|سيارة') + '">' +
    '<p class="mut">لو عبّيتي الخانتين لازم يتطابقان. تابي وتمارا ينربطون لحالهم باسمهم. لقسط بنك اكتبي اسم البنك مع كلمة من رسالة القسط. أول ما توصل الرسالة، القسط يتعلّم مدفوع بعد موافقتك.</p>';
}
/* unpaid payments of matching plans in the message's period or the one before / after it (open periods only, never a closed one) */
function smsPlanCands(p, b) {
  var out = [];
  if (!b || p.kind !== 'out') return out;
  (D.plans || []).forEach(function (pl) {
    if (!smsPlanHit(pl, p)) return;
    [0, -1, 1].forEach(function (k) {
      var sb = smsShift(b, k), Y = D.yrs[sb.y];
      if (!Y || fxLocked(sb.y, sb.m)) return;
      Y.m[sb.m].x.some(function (q) {
        if (q[6] != pl.id || q[2]) return false;
        out.push({ pl: pl, y: sb.y, m: sb.m, n: q[7] || '', a: q[1], same: k === 0, k: Math.abs(k), key: 'p:' + sb.y + ':' + sb.m + ':' + pl.id });
        return true;
      });
    });
  });
  out.sort(function (a, c) {
    var ea = Math.abs(a.a - p.amt) < 0.01 ? 0 : 1, ec = Math.abs(c.a - p.amt) < 0.01 ? 0 : 1;
    return a.k - c.k || ea - ec;
  });
  return out;
}
/* is there already a paid entry with this amount in that period? (her own sheet data may include the same purchase) */
function smsDupOf(p, b, Y) {
  if (!Y || !(p.amt > 0) || p.cur !== 'SAR' || p.kind !== 'out') return null;
  var d = Y.m[b.m], r = null, a = p.amt;
  d.x.forEach(function (q) { if (!r && q[2] && Math.abs(Math.abs(q[1]) - a) < 0.01) r = q[0]; });
  Y.items.forEach(function (it) { var e = d.v[it.id]; if (!r && e && e[1] && Math.abs(Math.abs(e[0]) - a) < 0.01) r = it.n; });
  return r;
}

/* ============================== review sheet ============================== */
function smsLinkable(b, Y) {
  var d = Y.m[b.m], out = [];
  Y.items.forEach(function (it) {
    if (String(it.id).indexOf('ev_') === 0) return;
    if (it.rt != null && fxK(b.y, b.m) >= it.rt) return;
    var e = d.v[it.id] || [0, 0];
    if (e[1]) return;
    out.push({ id: it.id, n: it.n, a: e[0] || 0 });
  });
  return out;
}
function smsSuggest(p, links, b, cands) {
  cands = cands || [];
  if (cands.length) {
    var pk = cands.filter(function (c) { return Math.abs(c.a - p.amt) < 0.01; })[0] || cands[0];
    return { t: 'p', key: pk.key, why: 'يشبه قسط «' + pk.pl.what + '» (' + pk.pl.prov + ') ' + pk.n + (pk.same ? '' : ' من ' + smsCover(pk)) + (Math.abs(pk.a - p.amt) < 0.01 ? '' : ' • المبلغ يختلف عن القسط (' + fm(pk.a) + ')') };
  }
  var hits = (D.plans || []).filter(function (pl) { return smsPlanHit(pl, p); });
  if (hits.length) return { t: 'x', c: 0, g: 'inst', name: hits[0].prov + ': ' + hits[0].what, why: 'يشبه قسط «' + hits[0].what + '» بس ما لقيت دفعة غير مدفوعة قريبة من هالتاريخ، فتنسجل كمصروف جديد' };
  var mp = smsD().map[smsKey(p.mer)];
  if (mp && mp.t === 'i') { var f = links.filter(function (l) { return l.id == mp.id; })[0]; if (f) return { t: 'i', id: f.id, why: 'نفس اختيارك السابق لهذا التاجر' }; }
  if (mp && mp.t === 'x') return { t: 'x', c: mp.c, g: mp.g, why: 'نفس تصنيفك السابق لهذا التاجر' };
  var am = links.filter(function (l) { return l.a > 0 && Math.abs(l.a - p.amt) < 0.01; });
  if (am.length === 1) return { t: 'i', id: am[0].id, why: 'نفس مبلغ بند «' + am[0].n + '»' };
  var g = smsGroupGuess(p.mer, p.sub);
  return { t: 'x', c: g[0], g: g[1], why: '' };
}
/* the one place that writes a confirmed suggestion into a month.
   o = {v:'new'|'i:<id>'|'p:<y>:<m>:<planId>'|'inc'|'skip', name, amt, c, g, learn}. Returns {ok, msg}. */
function smsNote(p, auto) { return 'رسالة بنك ' + smsFmtDate(p.ts).slice(0, 10) + (p.card ? ' • ' + p.card : '') + (auto ? ' • تلقائي' : ''); }
function smsApply(p, o) {
  var b = smsBlock(p.ts), Y = D.yrs[b.y];
  if (!Y) return { ok: false, msg: 'هذي السنة مو في التطبيق، تجاهليها.' };
  var lockd = fxLocked(b.y, b.m), d = Y.m[b.m], key = smsKey(p.mer), mp = smsD().map, v = o.v || 'new', learn = o.learn !== false;
  var note = smsNote(p, o.auto);
  if (p.kind !== 'out') {
    if (v === 'inc' && !lockd) { d.inc = d.inc || []; d.inc.push([o.name, o.amt]); return { ok: true, msg: 'انضاف الدخل ✓' }; }
    return { ok: true, msg: 'تم التجاهل' };
  }
  if (v.indexOf('p:') === 0) {
    var seg = v.split(':'), py = +seg[1], pm = +seg[2], pid = seg.slice(3).join(':');
    var PY = D.yrs[py], q = PY && !fxLocked(py, pm) ? PY.m[pm].x.filter(function (e) { return e[6] == pid && !e[2]; })[0] : null;
    if (!q) return { ok: false, msg: 'دفعة القسط ما عادت موجودة أو شهرها مقفل' };
    q[2] = 1; q[1] = o.amt; q[4] = q[4] ? q[4] + ' • ' + note : note;
    return { ok: true, msg: 'تم تعليم قسط «' + q[0] + '» مدفوع ✓' };
  }
  if (v.indexOf('i:') === 0 && !lockd) {
    var id = v.slice(2), it = Y.items.filter(function (z) { return String(z.id) === id; })[0];
    if (!it) return { ok: false, msg: 'البند ما عاد موجود' };
    var old = d.v[id] || [0, 0];
    d.v[id] = [o.amt, 1, old[2] || 0];
    if (d.au) delete d.au[id];
    if (learn && key) mp[key] = { t: 'i', id: it.id };
    return { ok: true, msg: 'تم تعليم «' + it.n + '» مدفوع ✓' };
  }
  d.x.push([o.name, o.amt, 1, o.c, note, '', '', '', o.g, 0, '', 0]);
  if (learn && key) mp[key] = { t: 'x', c: o.c, g: o.g };
  return { ok: true, msg: 'انضاف «' + o.name + '» كمصروف مدفوع ✓' };
}
function smsDone(i, msg) {
  save();
  var left = smsPend().length;
  if (left) smsReview(Math.min(i, left - 1)); else { closeSh(); render(); }
  if (msg) fxToast(msg);
}
function smsStopSender(a) {
  var s = smsD(), la = String(a).toLowerCase(), n0 = s.pend.length;
  if (s.mode === 'pick') s.senders = s.senders.filter(function (x) { return String(x).toLowerCase() !== la; });
  else if (s.skip.indexOf(la) < 0) s.skip.push(la);
  s.pend = s.pend.filter(function (q) { return String(q.src).toLowerCase() !== la; });
  s.known = s.known.filter(function (x) { return String(x).toLowerCase() !== la; });
  var gone = n0 - s.pend.length;
  save();
  if (s.pend.length) smsReview(0); else { closeSh(); render(); }
  fxToast('وقفت متابعة «' + a + '»' + (gone ? ' وشلت ' + gone + ' من المراجعة' : ''));
}
function smsReview(i) {
  var P = smsPend();
  if (!P.length) { closeSh(); render(); return; }
  i = Math.max(0, Math.min(i || 0, P.length - 1));
  var stale = document.getElementById('fxt'); if (stale) stale.remove();
  var p = P[i], b = smsBlock(p.ts), Y = D.yrs[b.y], noYear = !Y, lockd = noYear || fxLocked(b.y, b.m), isOut = p.kind === 'out';
  var dupName = isOut && !noYear ? smsDupOf(p, b, Y) : null;
  var head = '<h3>' + ic('chat') + ' ' + (isOut ? 'عملية من البنك' : 'إيداع من البنك') + ' <small class="mut">(' + (i + 1) + ' من ' + P.length + ')</small></h3>' +
    '<div class="mut" style="line-height:1.8">' + ic('calendar', 's') + ' ' + smsFmtDate(p.ts) + (p.card ? ' • بطاقة ' + esc(p.card) : '') + (p.src ? ' • ' + esc(p.src) : '') + '<br>تنحسب في <b>' + (noYear ? 'سنة ' + b.y + ' (غير موجودة في التطبيق)' : covName(b.m) + (covYear(b.y, b.m) !== b.y ? ' ' + covYear(b.y, b.m) : '') + ' (راتب ' + payName(b.m) + ')') + '</b></div>' +
    (lockd && !noYear ? '<div class="mut" style="margin-top:6px">' + ic('lock', 's') + ' هذا الشهر مقفل: ' + (isOut ? 'تنضاف كمصروف مدفوع جديد بس، وما تنربط ببند موجود. وما تقدرين تحذفينها بعدين.' : 'ما ينضاف له دخل، تقدرين تتجاهلينها.') + '</div>' : '') +
    (noYear ? '<div class="mut" style="margin-top:6px">ما أقدر أضيفها لأن السنة هذي مو في التطبيق. تقدرين تتجاهلينها.</div>' : '') +
    (dupName ? '<div class="mut" style="margin-top:6px">' + ic('warn', 's') + ' عندك «' + esc(dupName) + '» مدفوع بنفس المبلغ في هذا الشهر. تأكدي إنها مو مسجلة قبل.</div>' : '') +
    (p.dp ? '<div class="mut" style="margin-top:6px">' + ic('warn', 's') + ' نفس المبلغ ونفس الوقت تقريباً وصلت من «' + esc(p.dp) + '». ممكن هي نفس العملية.</div>' : '') +
    (p.src ? '' : '<label>تاريخ العملية (غيّريه لو الرسالة قديمة)</label><input id="sm6" type="date" value="' + smsIso(p.ts) + '" max="' + smsIso(Date.now()) + '">') +
    '<details style="margin-top:8px"><summary class="mut">نص الرسالة</summary><div class="mut" style="white-space:pre-wrap;unicode-bidi:plaintext;margin-top:4px">' + esc(p.raw || '') + '</div></details>';
  var foreign = p.cur !== 'SAR' ? '<div class="mut" style="margin-top:4px">' + ic('warn', 's') + ' العملة ' + esc(p.cur) + ' (' + p.amt + '). اكتبي المبلغ بالريال حسب خصم البنك.</div>' : '';
  var amtVal = p.cur !== 'SAR' ? (p.sa || '') : p.amt;
  var body, nameVal = p.mer || SMS_LABEL[p.sub] || '';
  if (isOut) {
    var links = lockd ? [] : smsLinkable(b, Y), cands = noYear ? [] : smsPlanCands(p, b), sg = smsSuggest(p, links, b, cands);
    if (sg.name) nameVal = sg.name;
    if (p.nm) nameVal = p.nm;
    var opts = '<option value="new"' + (sg.t === 'x' ? ' selected' : '') + '>مصروف جديد (يتسجّل مدفوع)</option>' +
      (cands.length ? '<optgroup label="على قسط (يتعلّم مدفوع)">' + cands.map(function (c) { return '<option value="' + esc(c.key) + '"' + (sg.t === 'p' && sg.key === c.key ? ' selected' : '') + '>' + esc(c.pl.prov + ': ' + c.pl.what) + ' ' + esc(c.n) + (c.same ? '' : ' — ' + smsCover(c)) + ' — ' + fm(c.a) + '</option>'; }).join('') + '</optgroup>' : '') +
      (links.length ? '<optgroup label="على بند موجود (يتعلّم مدفوع)">' + links.map(function (l) { return '<option value="i:' + esc(l.id) + '"' + (sg.t === 'i' && sg.id == l.id ? ' selected' : '') + '>' + esc(l.n) + (l.a ? ' — ' + fm(l.a) : '') + '</option>'; }).join('') + '</optgroup>' : '');
    body = '<label>الاسم</label><input id="sm1" value="' + esc(nameVal) + '">' +
      '<label>المبلغ (ريال)</label><input id="sm2" type="number" inputmode="decimal" value="' + amtVal + '">' + foreign +
      '<label>تنحسب</label><select id="sm3"' + (noYear ? ' disabled' : '') + '>' + opts + '</select>' +
      '<div id="smnew"><label>النوع</label><select id="sm4">' + CATS.map(function (c, k) { return '<option value="' + k + '"' + (k === (sg.c == null ? 1 : sg.c) ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select>' +
      '<label>المجموعة</label><select id="sm5">' + GR.map(function (g) { return '<option value="' + g[0] + '"' + (g[0] === (sg.g || 'other') ? ' selected' : '') + '>' + g[2] + ' ' + g[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="mut" id="smwhy" style="margin-top:6px">' + (sg.why ? 'اقتراح: ' + esc(sg.why) : '') + '</div>';
  } else {
    var isSal = p.sub === 'salary';
    if (p.nm) nameVal = p.nm;
    body = '<label>الوصف</label><input id="sm1" value="' + esc(nameVal) + '">' +
      '<label>المبلغ (ريال)</label><input id="sm2" type="number" inputmode="decimal" value="' + amtVal + '">' + foreign +
      '<label>وش نسوي فيه</label><select id="sm3"' + (lockd ? ' disabled' : '') + '><option value="inc"' + (!isSal && !lockd ? ' selected' : '') + '>دخل إضافي لهذي الفترة</option><option value="skip"' + (isSal || lockd ? ' selected' : '') + '>تجاهل</option></select>' +
      (isSal ? '<div class="mut" style="margin-top:6px">الراتب موجود أصلاً في صفحة الثوابت، فالأفضل تتجاهلينه.</div>' : '');
  }
  $('shb').innerHTML = head + body + '<div class="rw"><button class="bt" id="smok">' + (isOut ? 'حفظ' : 'تأكيد') + '</button><button class="bt g" id="smskip">تجاهل</button><button class="bt g" id="smcl">لاحقاً</button></div>' +
    '<div class="rw">' + (p.src ? '<button class="bt g" id="smns">وقّفي متابعة «' + esc(p.src) + '»</button>' : '') + (P.length > 2 ? '<button class="bt g" id="smbulk">إضافة الكل دفعة وحدة…</button>' : '') + '</div>';
  openSh();
  if ($('sm6')) $('sm6').onchange = function () {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(this.value);
    if (!m) return;
    var o = new Date(p.ts), d = new Date(+m[1], +m[2] - 1, +m[3], o.getHours(), o.getMinutes());
    if (isNaN(d.getTime()) || d.getTime() > Date.now() + DAY) return;
    var nm = $('sm1').value.trim(), am = +$('sm2').value;
    if (nm) p.nm = nm;
    if (am > 0) { if (p.cur === 'SAR') p.amt = am; else p.sa = am; }
    p.ts = d.getTime(); save();
    smsReview(i);
  };
  var sel = $('sm3');
  function upd() {
    if (!isOut) return;
    var link = sel.value.indexOf('i:') === 0 || sel.value.indexOf('p:') === 0;
    $('smnew').style.display = link ? 'none' : 'block';
    $('smok').textContent = link ? 'علّميه مدفوع' : 'حفظ';
  }
  sel.onchange = upd; upd();
  $('smcl').onclick = closeSh;
  $('smskip').onclick = function () { P.splice(i, 1); smsDone(i, 'تم التجاهل'); };
  if ($('smns')) $('smns').onclick = function () { smsStopSender(p.src); };
  if ($('smbulk')) $('smbulk').onclick = smsBulk;
  $('smok').onclick = function () {
    var name = $('sm1').value.trim() || SMS_LABEL[p.sub] || 'عملية', amt = +$('sm2').value, v = sel.value;
    if (noYear) { fxToast('هذي السنة مو في التطبيق، تجاهليها.'); return; }
    if (!(amt > 0) && v !== 'skip') { fxToast('اكتبي المبلغ بالريال'); return; }
    var r = smsApply(p, { v: v, name: name, amt: amt, c: isOut && $('sm4') ? +$('sm4').value : 1, g: isOut && $('sm5') ? $('sm5').value : 'other' });
    if (!r.ok) { fxToast(r.msg); return; }
    P.splice(i, 1);
    smsDone(i, r.msg);
  };
}

/* ============================== add many at once, with a preview per month ============================== */
function smsBulk() {
  var P = smsPend(), by = {}, sk = { fx: 0, inc: 0, dup: 0, noyr: 0 }, ok = [];
  P.forEach(function (p) {
    var b = smsBlock(p.ts), Y = D.yrs[b.y];
    if (p.kind !== 'out') { sk.inc++; return; }
    if (p.cur !== 'SAR') { sk.fx++; return; }
    if (!Y) { sk.noyr++; return; }
    if (p.dp || smsDupOf(p, b, Y)) { sk.dup++; return; }
    ok.push(p);
    var k = b.y * 100 + b.m, o = by[k] || (by[k] = { b: b, n: 0, t: 0, lk: fxLocked(b.y, b.m) });
    o.n++; o.t += p.amt;
  });
  var keys = Object.keys(by).map(Number).sort(function (a, c) { return a - c; }), anyLock = keys.some(function (k) { return by[k].lk; });
  var rows = keys.map(function (k) { var o = by[k]; return '<div class="ln"><span>' + (o.lk ? ic('lock', 's') + ' ' : '') + smsCover(o.b) + '<br><span class="mut">' + o.n + (' ' + smsOpsWord(o.n)) + '</span></span><b>' + fm(o.t) + '</b></div>'; }).join('');
  var skipLines = [];
  if (sk.dup) skipLines.push(sk.dup + ' ممكن تكون مسجلة أصلاً (نفس المبلغ بنفس الشهر أو وصلت من مرسلين)');
  if (sk.fx) skipLines.push(sk.fx + ' بعملة غير الريال');
  if (sk.inc) skipLines.push(sk.inc + ' إيداع أو استرداد');
  if (sk.noyr) skipLines.push(sk.noyr + ' من سنة مو في التطبيق');
  $('shb').innerHTML = '<h3>' + ic('chat') + ' إضافة دفعة وحدة</h3>' +
    (ok.length ? '<p class="mut">كل عملية تنوزع على شهرها حسب تاريخ الرسالة، وتتسجل مدفوعة بالاقتراح اللي ظاهر في المراجعة (قسط، بند موجود، أو مصروف جديد).</p>' + rows + '<div class="ln" style="margin-top:6px"><span><b>المجموع</b></span><b>' + fm(ok.reduce(function (t, p) { return t + p.amt; }, 0)) + '</b></div>'
      : '<p class="mut">ما فيه عمليات تنفع للإضافة الجماعية. راجعيها وحدة وحدة.</p>') +
    (skipLines.length ? '<p class="mut" style="margin-top:10px">بتبقى في المراجعة عشان تشوفينها بنفسك:<br>• ' + skipLines.join('<br>• ') + '</p>' : '') +
    (anyLock ? '<p class="mut">' + ic('lock', 's') + ' الأشهر المقفلة تنضاف لها مصروفات جديدة بس، ولا تقدرين تحذفينها بعدين.</p>' : '') +
    '<div class="rw">' + (ok.length ? '<button class="bt" id="smbgo">أضيفي ' + ok.length + (' ' + smsOpsWord(ok.length)) + '</button>' : '') + '<button class="bt g" id="smbno">رجوع للمراجعة</button></div>';
  openSh();
  $('smbno').onclick = function () { smsReview(0); };
  if ($('smbgo')) $('smbgo').onclick = function () {
    if (anyLock && !this.dataset.s) { this.dataset.s = 1; this.textContent = 'تأكيد: الأشهر المقفلة ما تنحذف بعدين'; return; }
    var okh = {}, s = smsD(), done = 0, rest = [];
    ok.forEach(function (p) { okh[p.h] = 1; });
    ok.slice().sort(function (a, c) { return a.ts - c.ts; }).forEach(function (p) {
      var b = smsBlock(p.ts), Y = D.yrs[b.y], lockd = fxLocked(b.y, b.m);
      var links = lockd ? [] : smsLinkable(b, Y), sg = smsSuggest(p, links, b, smsPlanCands(p, b));
      var o = { amt: p.amt, learn: false, name: sg.name || p.mer || SMS_LABEL[p.sub] || 'عملية', c: sg.c == null ? 1 : sg.c, g: sg.g || 'other', v: 'new' };
      if (sg.t === 'p') o.v = sg.key; else if (sg.t === 'i') o.v = 'i:' + sg.id;
      var r = smsApply(p, o);
      if (r.ok) done++; else rest.push(p);
    });
    s.pend = s.pend.filter(function (p) { return !okh[p.h]; }).concat(rest);
    save(); closeSh(); render();
    fxToast('انضافت ' + done + (' ' + smsOpsWord(done)) + ' على أشهرها ✓');
  };
}

/* ============================== settings ============================== */
var SMSTMP = [];
function smsSettingsHtml() {
  var s = smsD(), st = NAT.sms(), n = s.pend.length, pick = s.mode === 'pick';
  var noPerm = NAT.ok && st === 'unavailable';
  var perm = noPerm ? 'هذي النسخة ما تقرا الرسائل لحالها: أندرويد (Play Protect) يمنع تثبيت أي تطبيق من ملف لو طلب صلاحية الرسائل. تقدرين تدخلين رسالة البنك بطريقتين بدون أي صلاحية.' : !NAT.ok ? 'قراءة الرسائل تلقائياً تشتغل داخل تطبيق الأندرويد فقط. هنا تقدرين تلصقين رسائل البنك بنفسك.'
    : st === 'granted' ? (pick ? (s.senders.length ? 'مفعّلة ✓ تتابع: ' + s.senders.map(esc).join('، ') : 'الإذن شغّال. اختاري البنوك اللي تبينها.')
      : 'مفعّلة ✓ تتابع كل البنوك والتطبيقات اللي ترسل عمليات مالية' + (s.skip.length ? '، ما عدا: ' + s.skip.map(esc).join('، ') : ''))
      : 'ما فيه إذن لقراءة الرسائل.';
  var btns = '';
  if (NAT.ok && st !== 'granted' && !noPerm) btns = '<div class="rw"><button class="bt" id="smask">فعّلي قراءة الرسائل</button></div>';
  if (NAT.ok && st === 'granted') btns = '<label>وش أتابع؟</label><select id="smmode"><option value="all"' + (pick ? '' : ' selected') + '>كل البنوك (أسهل: يتابع كل مرسل ترسل عمليات مالية)</option><option value="pick"' + (pick ? ' selected' : '') + '>بنوك أختارها بنفسي</option></select>' +
    '<div class="rw">' + (pick ? '<button class="bt g" id="smpick">اختاري البنوك</button>' : '') + (!pick && s.skip.length ? '<button class="bt g" id="smunskip">رجّعي المستبعدين</button>' : '') + '<button class="bt g" id="smgo">افحصي الحين</button></div>' +
    '<label>الفحص يبدأ من (للأشهر السابقة اختاري مدة أطول)</label><select id="smrng">' + SMS_RNG.map(function (r) { return '<option value="' + r[0] + '"' + (s.rng === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select>' +
      '<label>العمليات الواضحة</label><select id="smauto"><option value="0"' + (s.auto ? '' : ' selected') + '>أنتظر موافقتك على كل وحدة</option><option value="1"' + (s.auto ? ' selected' : '') + '>أضيفها بنفسي (وتقدرين تتراجعين)</option></select>' +
      '<p class="mut">الواضحة: شراء بالريال من متجر له اسم، ما يتعدّى ' + fm(SMS_AUTO_MAX) + ' ريال، في شهر مفتوح، وما يشبه شي مسجّل ولا قسط ولا بند. تنطبق على الرسائل اللي توصل بعد ما تفعّلينها فقط. غيرها، وكل اللي قبلها، ينتظر مراجعتك.</p>' +
      ((s.alog || []).length ? '<div class="rw"><button class="bt g" id="smal">اللي أضفته بنفسي (' + s.alog.length + ') ←</button></div>' : '');
  var help = noPerm ? '<ol class="mut" style="line-height:1.9;padding-inline-start:20px;margin:8px 0"><li>في تطبيق الرسائل: اضغطي على رسالة البنك مطوّلاً ← «مشاركة» ← «فيّاض». أو حدّدي نص الرسالة وافتحي ⋮ ← «فيّاض».</li><li>أو انسخي الرسالة والصقيها في الخانة تحت.</li></ol><p class="mut">تطلع لك العملية في المراجعة، وتقدرين تعدّلين تاريخها لو الرسالة ما فيها تاريخ.</p>' : NAT.ok && st !== 'granted' ? '<p class="mut">لو ما ظهرت نافذة الإذن أو كان الخيار رمادي: أندرويد يمنع التطبيقات اللي تنزل من خارج المتجر. افتحي «معلومات التطبيق» ← النقاط الثلاث ⋮ ← «السماح بالإعدادات المقيّدة»، وبعدها فعّلي الإذن من «الأذونات ← الرسائل».</p><div class="rw"><button class="bt g" id="smopen">افتحي معلومات التطبيق</button></div>' : '';
  return '<h3 style="margin-top:14px">' + ic('chat') + ' رسائل البنك</h3><p class="mut">' + (noPerm ? 'يوصل التطبيق رسائل البنك لما تشاركينها له أو تلصقينها، ويحتفظ بس بالعمليات المالية: المبلغ والتاجر والتاريخ.' : 'يقرا التطبيق رسائل المرسلين اللي أسماءهم حروف (البنوك والتطبيقات)، على جوالك، ويحتفظ بس بالعمليات المالية: المبلغ والتاجر والتاريخ. رسائل أرقام الجوالات ما تنقرا أبداً.') + ' ما يرسل شي لأي مكان، وكل عملية تنتظر موافقتك قبل ما تنضاف لشهرها' + (s.auto ? '، إلا الواضحة اللي اخترتي إضافتها بنفسي (الخيار تحت).' : '.') + '</p>' +
    '<div class="mut" id="smst">' + perm + '</div>' + btns + help +
    (n ? '<div class="rw"><button class="bt" id="smrev">' + n + ' ' + smsOpsWord(n) + ' تنتظر المراجعة ←</button></div>' : '') +
    '<label>الصقي رسالة بنك (تجربة أو إضافة يدوية). افصلي بين الرسائل بسطر فاضي</label><textarea id="smpt" rows="4" style="width:100%;padding:10px;border-radius:12px;border:1px solid var(--ln);background:var(--bg);color:var(--ink)"></textarea>' +
    '<div class="rw"><button class="bt g" id="smpa">حلّلي</button></div><div id="smout"></div>';
}
function smsWireSettings() {
  var q = function (id) { return $(id); };
  function report() { var st = $('smst'); if (st) st.textContent = smsReport(); }
  if (q('smask')) q('smask').onclick = function () { NAT.askSms(); };
  if (q('smopen')) q('smopen').onclick = function () { NAT.openInfo(); };
  if (q('smpick')) q('smpick').onclick = function () { smsPickSheet(false); };
  if (q('smgo')) q('smgo').onclick = function () { smsScan(); render(); report(); };
  if (q('smmode')) q('smmode').onchange = function () {
    var s = smsD(); s.mode = q('smmode').value === 'pick' ? 'pick' : 'all'; s.since = 0; save();
    if (s.mode === 'pick' && !s.senders.length) { render(); smsPickSheet(false); return; }
    smsScan(); render(); report();
  };
  if (q('smunskip')) q('smunskip').onclick = function () { var s = smsD(); s.skip = []; s.since = 0; save(); smsScan(); render(); report(); };
  if (q('smrng')) q('smrng').onchange = function () { var s = smsD(); s.rng = q('smrng').value; s.since = 0; save(); smsScan(); render(); report(); };
  if (q('smauto')) q('smauto').onchange = function () {
    var s = smsD(), on = q('smauto').value === '1';
    if (on && !s.auto) s.autoFrom = Date.now();
    s.auto = on ? 1 : 0; save(); render(); report();
    fxToast(on ? 'تمام، من الحين أضيف العمليات الواضحة بنفسي ✓' : 'رجعت أنتظر موافقتك على كل وحدة');
  };
  if (q('smal')) q('smal').onclick = smsAutoSheet;
  if (q('smrev')) q('smrev').onclick = function () { smsReview(0); };
  if (q('smpa')) q('smpa').onclick = smsAnalyze;
}
function smsAnalyze() {
  var out = $('smout'), msgs = smsSplit($('smpt').value);
  if (!msgs.length) { out.innerHTML = '<div class="mut">الصقي الرسالة أول.</div>'; return; }
  SMSTMP = [];
  var h = msgs.map(function (m) {
    var p = smsParse(m, 0, Date.now());
    if (!p) return '<div class="ln"><span class="mut">✗ ما فهمتها: ' + esc(smsNorm(m).replace(/\s+/g, ' ').slice(0, 70)) + '</span></div>';
    SMSTMP.push(m);
    var b = smsBlock(p.ts);
    return '<div class="ln"><span>✓ ' + (p.kind === 'out' ? '↓ ' : '↑ ') + SMS_LABEL[p.sub] + (p.mer ? ' • ' + esc(p.mer) : '') + (p.card ? ' • بطاقة ' + esc(p.card) : '') + '<br><span class="mut">' + smsFmtDate(p.ts) + ' • تنحسب في ' + smsCover(b) + '</span></span><b>' + fm(p.amt) + ' ' + esc(p.cur) + '</b></div>';
  }).join('');
  if (SMSTMP.length) h += '<div class="rw"><button class="bt" id="smadd">أضيفي ' + SMSTMP.length + (SMSTMP.length === 1 ? ' للمراجعة' : ' للمراجعة') + '</button></div>';
  out.innerHTML = h;
  if ($('smadd')) $('smadd').onclick = function () {
    var n = smsIngest(SMSTMP.map(function (m) { return { a: '', b: m, d: 0 }; }), true).n;
    save(); SMSTMP = [];
    if (n) smsReview(smsPend().length - n); else { $('smout').innerHTML = '<div class="mut">هذي الرسايل موجودة أصلاً في المراجعة.</div>'; }
  };
}
/* choose which senders to follow ("pick" mode): the ones whose last 90 days of messages contain money transactions come first */
function smsPickSheet(all) {
  var s = smsD(), list = NAT.readSms(Date.now() - 90 * DAY, null, 1200), g = {};
  list.forEach(function (m) {
    var o = g[m.a] || (g[m.a] = { n: 0, tx: 0 });
    o.n++; if (smsParse(m.b, m.d, Date.now())) o.tx++;
  });
  var names = Object.keys(g).filter(function (k) { return all || g[k].tx > 0 || s.senders.indexOf(k) >= 0; }).sort(function (a, b) { return g[b].tx - g[a].tx || g[b].n - g[a].n; });
  var rows = names.map(function (k, i) {
    var on = s.senders.length ? s.senders.indexOf(k) >= 0 : g[k].tx > 0;
    return '<label style="display:flex;gap:10px;align-items:center;margin:0;padding:10px 0;border-bottom:1px solid var(--ln)"><input type="checkbox" data-smn="' + i + '" ' + (on ? 'checked' : '') + ' style="width:22px;height:22px;flex:none"><span style="flex:1"><b>' + esc(k) + '</b><br><span class="mut">' + g[k].tx + ' عملية مالية من ' + g[k].n + ' رسالة</span></span></label>';
  }).join('');
  $('shb').innerHTML = '<h3>' + ic('chat') + ' أي بنوك أتابع؟</h3><p class="mut">هذي المرسلين اللي لقيتهم في آخر 90 يوم. اختاري بنوكك بس. رسائل الأشخاص ما أقراها أبداً.</p>' +
    (rows || '<div class="mut" style="padding:8px 0">ما لقيت رسائل بنكية بآخر 90 يوم. لو بنكك يرسل من رقم مو اسم، الصقي رسائله في خانة اللصق في الإعدادات.</div>') +
    '<div class="rw">' + (rows ? '<button class="bt" id="smsv">حفظ وابدأي الفحص</button>' : '') + (all ? '' : '<button class="bt g" id="small">عرض كل المرسلين</button>') + '<button class="bt g" id="smcl">إلغاء</button></div>';
  openSh();
  $('smcl').onclick = closeSh;
  if ($('small')) $('small').onclick = function () { smsPickSheet(true); };
  if ($('smsv')) $('smsv').onclick = function () {
    var chosen = [];
    $('shb').querySelectorAll('[data-smn]').forEach(function (c) { if (c.checked) chosen.push(names[+c.dataset.smn]); });
    s.mode = 'pick'; s.senders = chosen; s.since = 0;
    var n = smsScan();
    save(); closeSh(); render();
    fxToast(chosen.length ? (n ? 'لقيت ' + n + (' ' + smsOpsWord(n)) + ' تنتظر مراجعتك ✓' : 'تمام، بتابع ' + chosen.length + (chosen.length === 1 ? ' بنك' : ' بنوك') + ' ✓') : 'ما اخترتي أي بنك');
  };
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.smsRev !== undefined) smsReview(0);
    if (b.dataset.smsAl === 'open') smsAutoSheet();
    if (b.dataset.smsAl === 'ok') { smsAutoUnseen().forEach(function (x) { x.u = 1; }); save(); render(); }
    if (b.dataset.smsUndo !== undefined) {
      var r = smsAutoUndo(+b.dataset.smsUndo);
      render(); smsAutoSheet(); fxToast(r.msg);
    }
  });
}
