/* sms.js: bank messages -> suggestions -> one tap into the right month.

   How it works
   - On Android the app can read the inbox (READ_SMS): by default every sender whose name has letters (banks, apps) or is a short number of 3 to 6 digits (the phone company writes from «900»), never a long phone number, or only the ones she picked. The page parses them here.
   - Every transaction becomes a "suggestion" (D.sms.pend). Nothing is added to a month until she confirms it, except what she has allowed to be added by itself (see "the switch" below).
   - Pasted messages go through the same parser, so the paste box in Settings doubles as a tester.
   - A date is mapped to a pay period the same way curBlock() does it (day D.pay or later belongs to that month's period).
   - Closed months stay closed: a purchase that falls in one can only be added as a new paid entry, never linked to an existing item or plan payment, and never deleted.
   - Older months: the range setting reads further back; each message goes to the period of its own date; a preview per month precedes any bulk add.
   - Only amount, merchant, card digits, date and a short copy of the text are kept, and only until the suggestion is handled.

   Data added to D:  D.sms = { v:3, mode:'all'|'pick', senders:[] (pick mode), skip:[] (senders left out in all mode), known:[] (senders seen with transactions),
     since:ms, rng:'blk'|'30'|'90'|'180'|'yr'|'all', seen:{hash:ms}, pend:[...], map:{merchantKey:{t:'i',id}|{t:'x',c,g}}, links:[...] }
   The switch (off until she turns it on in Settings): D.sms.auto = 1, D.sms.autoFrom = the moment she turned it on, D.sms.alog = the last 60 things it did by itself (SMS_AUTO_KEEP)
     [{t: what it did ('new' a new expense, 'item', 'inc', 'loan', 'pay', 'sal', 'skip'; none = 'new', as 1.15.1 wrote them), p: the suggestion as it was, y, m: its month,
      n: name, a: amount, k: the note written on the entry, r: what undo needs to put things back, at: when, u: 1 once she has seen it}].
     A message is looked at once, when it first arrives (p.chk). It is added by itself only if it came after autoFrom, was read from the inbox (not pasted or shared), is a plain
     purchase in riyals under SMS_AUTO_MAX with a merchant name, falls in a month that exists and is open, and does not look like something already recorded, an installment or an existing item.
     Everything else waits in the review list as before. "Undo" removes the entry and puts the suggestion back in the review list for good (p.noauto).
     A restored backup always comes back with the switch off (applyState), so an old backup can never replay messages.
   Links (1.16.0), D.sms.links = up to 60 of {id, k:'in'|'out', src: the sender (lower case, digits as Latin), sub: the kind of message, w: a word of the name the bank prints (or none = every message
     of that kind from that sender), a: what to do ('skip' ignore, 'sal' the usual salary, 'inc' extra income, 'loan' a loan she took, 'item' mark an item paid, 'new' a new expense, 'pay' pay back a loan),
     who/nm/it/itn/c/g: the person, the name, the item, the type and the group to use, ask: 1 = ask me each time, at}. She makes one from the review sheet («ربط كل رسالة مثل هذي»).
     A message a link covers is handled the way the link says, with the same conditions as the switch plus its own (smsLinkPlan: an amount that is not the usual salary, an item that is paid or smaller
     than the payment, a loan she does not owe, a closed month, a second sender, a sum over SMS_AUTO_MAX: each of them waits for her and says why). A move between her own accounts is always ignored.
     Nothing acts by itself unless the switch is on; the button «تطبيق الروابط» applies the links to what is waiting, and every link can be deleted from the list in Settings.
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

/* a move between her own accounts is neither spending nor income ("حوالة بين حساباتك"); an installment line starts with the word (Al Rajhi: "قسط شركة تمويلية") */
var SMS_OWN = /(بين\s*حساباتك|بين\s*حساباتي|between\s+(?:your|my)\s+(?:own\s+)?accounts)/i;
var SMS_INST = /(?:^|\n)\s*(?:(?:قسط|أقساط|اقساط)(?=\s|$|[:：])|(?:loan\s+)?installments?\b)/i;
/* a shop or an installment company confirming a payment SHE made ("We've received your payment of SAR 94.55", Tabby): the money left, it did not come in */
var SMS_PAID = /(?:received|got)\s+your\s+(?:payment|installment|instalment)|(?:تم\s+)?استلام(?:نا)?\s+(?:دفعتك|سدادك|قسطك|الدفعة)|استلمنا\s+(?:دفعتك|سدادك|قسطك)/i;
/* returns [direction, kind] or null.  direction: 'out' (money left), 'in' (money came in) or 'own' (between her own accounts) */
function smsKind(t) {
  var u = t.replace(/credit\s*card|بطاقة\s*(?:ال)?ائتمان\w*|credit\s*limit|الحد\s*الائتماني/gi, ' ');
  if (SMS_OWN.test(u)) return ['own', 'own'];
  if (SMS_PAID.test(u)) return ['out', 'inst'];
  if (/(refund|reversal|reversed|استرداد|استرجاع|إرجاع|ارجاع|عكس\s*عملية|إلغاء\s*عملية)/i.test(u)) return ['in', 'refund'];
  if (/(راتب|رواتب|salary|payroll)/i.test(u)) return ['in', 'salary'];
  if (/((?:حوالة|تحويل|transfer)\s*(?:ال)?واردة?|incoming|وارد|deposit|إيداع|ايداع|credited|received|استلام|تم\s*إضافة|إضافة\s*مبلغ)/i.test(u)) return ['in', 'deposit'];
  if (/(سحب|withdraw|\batm\b|صراف|cash\s*advance)/i.test(u)) return ['out', 'atm'];
  if (/(سداد|sadad|فاتورة|bill\s*pay)/i.test(u)) return ['out', 'bill'];
  if (SMS_INST.test(u)) return ['out', 'inst'];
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
/* Al Rajhi transfers write the other side as the last digits of its account, a semicolon, then the name: «من0978;First Imami Co Business Services» */
var SMS_ACCNAME = /(?:^|\n)\s*(?:من|الى|إلى|لـ|ل|from|to)\s*[:：]?\s*\d{3,6}\s*[;؛]\s*([^\n]+)/i;
/* the shop / person on the other side of the transaction; kind decides which words can introduce it */
function smsMerchant(t, kind) {
  var m = t.match(SMS_ACCNAME), n;
  if (m && (n = smsCleanName(m[1]))) return n;
  m = t.match(new RegExp('(?:^|\\n)\\s*(?:' + SMS_KEYS + ')\\s*[:：]\\s*([^\\n]+)', 'i'));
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
/* a date written inside the message; null when there is none or it is a Hijri date.
   Saudi banks write day/month/year (card messages: «22/11/26») but also year/month/day (transfer messages: «26/11/3» is 3 November 2026).
   When both readings are possible the one closest to now wins, and a date in the future loses (a message cannot come from tomorrow). */
function smsDate(t, now) {
  now = now || Date.now();
  var m = t.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?/), y, mo, d, h = 0, mi = 0;
  function mk(yy, mm, dd) {
    if (yy < 1900 || yy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31 || h > 23 || mi > 59) return null;
    var dt = new Date(yy, mm - 1, dd, h, mi);
    return isNaN(dt.getTime()) || dt.getDate() !== dd ? null : dt.getTime();
  }
  if (m && +m[1] >= 1900 && +m[1] <= 2100) { y = +m[1]; mo = +m[2]; d = +m[3]; h = +(m[4] || 0); mi = +(m[5] || 0); return mk(y, mo, d); }
  m = t.match(/(?:^|[^\d])(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{1,4})(?!\d)(?:[ T]+(\d{1,2}):(\d{2}))?/);   /* the first number must not be the tail of a longer one (a Hijri year such as 1448/06/15) */
  if (!m) return null;
  h = +(m[4] || 0); mi = +(m[5] || 0);
  var a = +m[1], b = +m[2], c = +m[3], cands = [];
  if (m[3].length === 2 || m[3].length === 4) {
    y = m[3].length === 2 ? 2000 + c : c;
    if (b > 12 && a <= 12) cands.push(mk(y, a, b)); else cands.push(mk(y, b, a));   /* day/month/year (month first only when the middle number cannot be a month) */
  }
  if (m[1].length === 2 && m[3].length <= 2) cands.push(mk(2000 + a, b, c));        /* year/month/day */
  cands = cands.filter(function (x) { return x != null; });
  if (!cands.length) return null;
  var past = cands.filter(function (x) { return x <= now + 36 * 36e5; });
  if (past.length) cands = past;
  cands.sort(function (p, q) { return Math.abs(p - now) - Math.abs(q - now); });
  return cands[0];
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
  var when = ts || smsDate(t, now) || now;
  if (when > now + 36 * 36e5) when = now;
  var mer = smsMerchant(t, k[0]);
  if (!mer && k[1] === 'inst') mer = smsCleanName(t.split('\n')[0]);   /* an installment line has no shop: its first line («قسط شركة تمويلية») is the best name */
  return { kind: k[0], sub: k[1], amt: a.v, cur: a.cur, mer: mer, card: smsCard(t), ts: when };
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
/* a sender, written the same way every time: lower case, one kind of digits (a short number can come as 900 or ٩٠٠) */
function smsSrcKey(a) { return smsNorm(a).toLowerCase(); }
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
var SMS_LABEL = { purchase: 'شراء', atm: 'سحب نقدي', transfer: 'حوالة', bill: 'سداد فاتورة', inst: 'قسط', refund: 'استرداد', salary: 'راتب', deposit: 'إيداع', own: 'تحويل بين حساباتك' };

/* ---- the switch: the rule that decides whether one message may be added by itself (pure, no DOM; the page gathers ctx) ---- */
var SMS_AUTO_MAX = 3000;   /* riyals: a bigger purchase is always looked at by her */
var SMS_AUTO_KEEP = 60;    /* how many things done by itself stay in the list */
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
/* the noun for messages: 1 رسالة, 2-10 رسائل, 11 and more رسالة */
function smsMsgWord(n) { return n === 1 || n >= 11 ? 'رسالة' : 'رسائل'; }
/* what she was told it did: «أضفت 2 عمليات وتجاهلت 1 رسالة» */
function smsDoneParts(add, ign) {
  var a = [];
  if (add) a.push('أضفت ' + add + ' ' + smsOpsWord(add));
  if (ign) a.push('تجاهلت ' + ign + ' ' + smsMsgWord(ign));
  return a.join(' و');
}
/* one entry of D.sms.alog must be something the page can show and undo safely (a backup file or an older version can carry anything).
   e.t = what the entry did: 'new' (a new expense, also every entry of 1.15.1 that has no t), 'item' (marked an item paid), 'inc' (added income), 'loan' (made a loan),
   'pay' (paid back a loan), 'sal' (the salary deposit: ignored, or set the month's salary), 'skip' (ignored). e.r = what undo needs for the types that touch more than one place. */
var SMS_ALOG_T = { 'new': 'out', item: 'out', inc: 'in', loan: 'in', pay: 'out', sal: 'in', skip: '', fold: 'out' };   /* type -> direction of the message ('' = any) */
function smsArr(v) { return Array.isArray(v) && v.length >= 2 && v.length <= 3 && v.every(smsNum); }
function smsCellOk(c) {
  return !!c && typeof c === 'object' && smsNum(c.y) && smsNum(c.m) && c.m >= 1 && c.m <= 12 && (typeof c.id === 'string' || smsNum(c.id)) &&
    (c.was === null || smsArr(c.was)) && smsArr(c.now) && (c.au === 0 || c.au === 1);
}
/* 1.16.3: a line the tidy-up took out of a month and what undo needs to put it back in its place (the whole row, as it was) */
function smsFoldLineOk(q) {
  return !!q && typeof q === 'object' && smsNum(q.ix) && q.ix >= 0 && q.ix < 5000 && Array.isArray(q.row) && q.row.length >= 3 && q.row.length <= 14 &&
    q.row.every(function (c) { return typeof c === 'string' ? c.length <= 300 : smsNum(c); });
}
/* 1.16.2: a line of the month that was ticked together with an item (the undo finds it again by its name, amount and item) */
function smsXsOk(q) {
  return !!q && typeof q === 'object' && smsNum(q.y) && smsNum(q.m) && q.m >= 1 && q.m <= 12 && typeof q.n === 'string' && q.n.length <= 200 && smsNum(q.a) &&
    ((typeof q.p === 'string' && q.p.length <= 60) || smsNum(q.p));
}
function smsAutoOk(e) {
  if (!e || typeof e !== 'object' || typeof e.n !== 'string' || typeof e.k !== 'string' || !smsNum(e.y) || !smsNum(e.m) || e.m < 1 || e.m > 12 || !smsNum(e.a)) return false;
  if (!e.p || typeof e.p !== 'object' || typeof e.p.h !== 'string' || !smsNum(e.p.ts) || !smsNum(e.p.amt)) return false;
  var t = e.t === undefined ? 'new' : e.t, kd = e.p.kind, r = e.r;
  if (typeof t !== 'string' || !Object.prototype.hasOwnProperty.call(SMS_ALOG_T, t)) return false;
  if (SMS_ALOG_T[t] ? kd !== SMS_ALOG_T[t] : (kd !== 'out' && kd !== 'in' && kd !== 'own')) return false;
  /* 1.17.1: a message read as one of her other accounts is 'own' and keeps what it was (undo needs it); the mark on any other message is damaged data */
  if (e.p.mine !== undefined && !(kd === 'own' && smsMineOk(e.p.mine))) return false;
  /* 1.16.3: 'fold' = lines made from bank messages were put into the open item with their name (r.cells = [the item], r.lines = the lines taken out, in their places, r.setl = the mark) */
  if (t === 'fold') return !!r && typeof r === 'object' && Array.isArray(r.cells) && r.cells.length === 1 && smsCellOk(r.cells[0]) && Array.isArray(r.lines) && r.lines.length >= 1 && r.lines.length <= SMS_FOLD_MAX &&
    r.lines.every(smsFoldLineOk) && (r.setl === undefined || smsSetlRefOk(r.setl));
  if (t === 'item') return !!r && typeof r === 'object' && Array.isArray(r.cells) && r.cells.length >= 1 && r.cells.length <= 8 && r.cells.every(smsCellOk) && (r.setl === undefined || smsSetlRefOk(r.setl)) &&
    (r.kids === undefined || (Array.isArray(r.kids) && r.kids.length <= SMS_KID_MAX && r.kids.every(smsCellOk))) &&
    (r.xs === undefined || (Array.isArray(r.xs) && r.xs.length <= SMS_KID_MAX && r.xs.every(smsXsOk)));
  if (t === 'loan') return !!r && typeof r === 'object' && typeof r.did === 'string' && r.did.length > 0 && r.did.length <= 60;
  if (t === 'pay') return !!r && typeof r === 'object' && Array.isArray(r.pays) && r.pays.length >= 1 && r.pays.length <= 20 &&
    r.pays.every(function (q) { return !!q && typeof q === 'object' && typeof q.did === 'string' && q.did.length > 0 && q.did.length <= 60 && smsNum(q.a) && typeof q.d === 'string' && q.d.length <= 12; });
  if (t === 'sal' && r !== undefined) return !!r && typeof r === 'object' && r.set === true && smsNum(r.now) && (r.was === null || smsNum(r.was));
  return true;
}

/* ---- links: a rule she makes from the review sheet («ربط كل رسالة مثل هذي») ----
   Messages from one sender that carry one word (a person's name, a biller) always get the same treatment.
   L = { id, k:'in'|'out', src: the sender in lower case, w: the word or name ('' = every message of that kind from that sender), sub: the kind of message,
         a: what to do (skip, sal = the salary deposit, inc, loan, item, new, pay),
         nm: name of an added income or expense, who: the person of a loan or of its repayment, it / itn: the item (id and name), c / g: type and group of a new expense,
         ask: 1 = never by itself: it is suggested to her each time, at: when it was made } */
var SMS_LINK_MAX = 60;
var SMS_LINK_ACT = { skip: '', sal: 'in', inc: 'in', loan: 'in', item: 'out', 'new': 'out', pay: 'out' };   /* action -> the direction it belongs to ('' = both) */
function smsStr(v, max) { return typeof v === 'string' && v.length <= max; }
/* a word or a name, written the same way on both sides of a comparison: no marks, one spelling of hamza / ya / ta marbuta, letters and digits only */
function smsWn(s) {
  return smsNorm(s).toLowerCase().replace(/[ً-ٰٟ]/g, '').replace(/ـ/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^a-z0-9ء-ي]+/g, ' ').replace(/\s+/g, ' ').trim();
}
/* is the word (a whole word or a whole phrase) inside the text? An empty word is inside everything. */
function smsWordIn(w, hay) {
  w = smsWn(w);
  return !w || (' ' + smsWn(hay) + ' ').indexOf(' ' + w + ' ') >= 0;
}
/* the biller of a bill message that does not name a shop */
var SMS_BILLERS = /(?:^|[^a-z])(stc|mobily|zain|salam|virgin|electricity|water)(?![a-z])|(موبايلي|زين|سلام|فيرجن|الكهرباء|المياه|الغاز)/i;
function smsBillWord(t) { var m = String(t || '').match(SMS_BILLERS); return m ? smsWn(m[1] || m[2]) : ''; }
/* the groups the senders she follows belong to (only a first guess she can change): charity, installment companies, the phone company's short number */
var SMS_SENDER_GROUP = [['give', /^(?:ehsan|احسان|إحسان)/i], ['inst', /^(?:tabby|tamara|تابي|تمارا)/i], ['bills', /^(?:900|stc)$/i]];
function smsSenderGroup(src) {
  var s = smsNorm(src).trim();
  for (var i = 0; i < SMS_SENDER_GROUP.length; i++) if (SMS_SENDER_GROUP[i][1].test(s)) return SMS_SENDER_GROUP[i][0];
  return '';
}
function smsLinkOk(L) {
  if (!L || typeof L !== 'object' || !smsStr(L.id, 40) || !L.id) return false;
  if (L.k !== 'in' && L.k !== 'out') return false;
  if (!smsStr(L.src, 60) || !L.src) return false;
  if (L.w !== undefined && !smsStr(L.w, 80)) return false;
  if (L.sub !== undefined && !smsStr(L.sub, 20)) return false;
  if (!L.w && !L.sub) return false;
  if (!Object.prototype.hasOwnProperty.call(SMS_LINK_ACT, L.a)) return false;
  if (SMS_LINK_ACT[L.a] && SMS_LINK_ACT[L.a] !== L.k) return false;
  if (L.ask !== undefined && L.ask !== 0 && L.ask !== 1) return false;
  if (L.at !== undefined && !smsNum(L.at)) return false;
  if (L.nx !== undefined && !(L.nx === 1 && (L.a === 'loan' || L.a === 'inc'))) return false;   /* 1.20.0: count it in the pay period after the message's */
  if (L.nm !== undefined && !smsStr(L.nm, 60)) return false;
  if (L.who !== undefined && !smsStr(L.who, 60)) return false;
  if (L.itn !== undefined && !smsStr(L.itn, 60)) return false;
  if (L.g !== undefined && !(typeof L.g === 'string' && /^[a-z]{2,12}$/.test(L.g))) return false;
  if (L.c !== undefined && !(smsNum(L.c) && L.c >= 0 && L.c <= 4 && L.c % 1 === 0)) return false;
  if (L.a === 'item' && !((typeof L.it === 'string' && L.it.length > 0 && L.it.length <= 60) || smsNum(L.it))) return false;
  if ((L.a === 'loan' || L.a === 'pay') && !(typeof L.who === 'string' && L.who.trim())) return false;
  /* 1.17.0: only a link that adds a new line can remember the item the line goes under (pa = its id, pan = its name for the list of links) */
  if (L.pa !== undefined && !(L.a === 'new' && ((typeof L.pa === 'string' && L.pa.length > 0 && L.pa.length <= 60) || smsNum(L.pa)))) return false;
  if (L.pan !== undefined && !(L.pa !== undefined && smsStr(L.pan, 60))) return false;
  return true;
}
/* does the link cover this message? Text she pasted or shared (no sender) is never covered. */
function smsLinkHit(L, p) {
  if (!L || !p || typeof p.src !== 'string' || !p.src) return false;
  if (L.k !== p.kind || smsSrcKey(p.src) !== smsSrcKey(L.src)) return false;
  if (L.w) return smsWordIn(L.w, (p.mer || '') + ' ' + (p.raw || ''));
  return !!L.sub && L.sub === p.sub;
}
/* the link that covers a message; when several do, the one with the longest word (the most specific) wins, then the newest */
function smsLinkFor(links, p) {
  var best = null, bs = -1;
  (links || []).forEach(function (L) {
    if (!smsLinkHit(L, p)) return;
    var s = smsWn(L.w).length;
    if (!best || s > bs || (s === bs && (L.at || 0) > (best.at || 0))) { best = L; bs = s; }
  });
  return best;
}
/* What a link would do with one message. env = the facts the page gathers about her months:
   { year: the year exists, locked: the month is closed, dup: the name of an equal payment already in the month or '', sal: the month's salary,
     item: { found, paid, amt, open } of the linked item (open = what is still unpaid of the items and lines linked under it, 1.16.2), owe: what she still owes the linked person }.
   Returns { t: the action, ok: it may be done without asking her, why: the reason it waits ('' when ok), same / set: for the salary }.
   Nothing here decides whether the switch is on: smsLinkAutoWhy does. */
function smsLinkPlan(L, p, env) {
  env = env || {};
  var r = { t: L.a, ok: false, why: '' }, adds = L.a !== 'skip', same;
  if (L.a === 'sal') {
    same = smsNum(env.sal) && smsNum(p.amt) && Math.abs(p.amt - env.sal) < 1;
    r.same = same; r.set = !same;
    adds = !same;
  }
  if (adds) {
    if (!smsNum(p.amt) || !(p.amt > 0)) r.why = 'amt';
    else if (p.cur !== 'SAR') r.why = 'cur';
    else if (!env.year) r.why = 'noyr';
    else if (env.locked) r.why = 'lock';
    else if (L.a === 'sal') r.why = 'diff';
    else if ((L.a === 'inc' || L.a === 'loan' || L.a === 'new' || L.a === 'item') && p.amt > SMS_AUTO_MAX) r.why = 'amt';
    else if (p.dp) r.why = 'dp';
    else if (L.a === 'item') {
      var iown = env.item ? +env.item.amt || 0 : 0, iopen = env.item ? +env.item.open || 0 : 0;
      if (!env.item || !env.item.found) r.why = 'noitem';
      else if (env.item.paid) r.why = 'paid';
      else if (iopen > 0.004) {   /* 1.16.2: items are linked under it: the message is the item alone or the item with what is open under it, nothing in between */
        if (Math.abs(p.amt - iown) >= 0.01 && Math.abs(p.amt - iown - iopen) >= 0.01) r.why = p.amt > iown + iopen + 0.01 ? 'over' : 'kids';
      } else if (p.amt > iown + 0.01) r.why = 'over';
    } else if (L.a === 'new') {
      if (env.dup) r.why = 'dup';
      else if (L.pa !== undefined && !(env.parent && env.parent.found)) r.why = 'noparent';   /* 1.17.0: the item the line goes under is gone */
    }
    else if (L.a === 'pay') {   /* the repayment may already be in the month: the loan is smaller because of it, so that reason comes first */
      if (env.dup) r.why = 'dup'; else if (!(smsNum(env.owe) && env.owe >= p.amt - 0.01)) r.why = 'owe';
    }
  }
  if (!r.why && L.ask) r.why = 'ask';
  r.ok = !r.why;
  return r;
}
/* a move between her own accounts needs no link: it is always ignored */
function smsOwnPlan() { return { t: 'skip', ok: true, why: '', own: true }; }

/* ============================== 1.17.1: her other accounts («حساباتي الثانية») ==============================
   A transfer from one of her accounts to another of hers (at another bank) reads as money out in one message and as money in, or as spending again, in the next.
   She lists her own accounts: a name as the messages write it, or the last digits of an account (4 or more). A transfer or a deposit whose OTHER side is one of them
   (the account or the name after «إلى» / «to» for money out, after «من» / «from» for money in) is handled like a move between her own accounts: ignored by itself,
   written to the list she can undo from (undo puts it back as the plain transfer it was).
   Only the other side counts: the digits of the account a message is about (they are in every message of it) never match, so her main account can never hide her salary,
   and a message with no "other side" in it is never touched. */
var SMS_MINE_MAX = 20;
/* one entry as she typed it -> { ok: true, t: 'd' (digits) | 'w' (words), d / w: what is looked for, e: the entry cleaned } or { ok: false, why: 'empty' | 'short' | 'long' | 'one' } */
function smsMineParse(raw) {
  var t, dg, w, ws;
  if (typeof raw !== 'string') return { ok: false, why: 'empty' };
  t = smsNorm(raw).replace(/\s+/g, ' ').trim();
  if (!t) return { ok: false, why: 'empty' };
  if (t.length > 40) return { ok: false, why: 'long' };
  dg = t.replace(/[\s*•·\-_.]/g, '');
  if (/^[0-9]+$/.test(dg)) {
    if (dg.length < 4) return { ok: false, why: 'short' };
    if (dg.length > 24) return { ok: false, why: 'long' };
    return { ok: true, t: 'd', d: dg, e: t };
  }
  w = smsWn(t); ws = w ? w.split(' ') : [];
  if (!ws.length) return { ok: false, why: 'empty' };
  /* one word alone could be a shop or somebody with the same first name; only an IBAN (two letters, two digits, then 11 to 30 letters or digits) may stand alone */
  if (ws.length < 2 && !/^[a-z]{2}[0-9]{2}[a-z0-9]{11,30}$/.test(w)) return { ok: false, why: 'one' };
  if (ws.some(function (x) { return x.length < 2; })) return { ok: false, why: 'short' };
  return { ok: true, t: 'w', w: w, e: t };
}
/* what makes two entries the same: the same digits, or the same words in any order (the match does not care about the order either) */
function smsMineKey(p) { return p.t === 'd' ? 'd:' + p.d : 'w:' + p.w.split(' ').sort().join(' '); }
/* the list as it is kept: well-formed entries only, none twice, the newest SMS_MINE_MAX */
function smsMineClean(a) {
  var out = [], seen = {};
  if (!Array.isArray(a)) return out;
  a.forEach(function (x) {
    if (typeof x !== 'string') return;
    var p = smsMineParse(x), k;
    if (!p.ok) return;
    k = smsMineKey(p);
    if (seen[k]) return;
    seen[k] = 1; out.push(p.e);
  });
  return out.slice(-SMS_MINE_MAX);
}
/* where the other side ends when a bank writes the whole message on one line: the next part of the message starts (the amount, her own account, a date, a card, another «إلى / من») */
var SMS_MINE_CUT = /\s+(?:by|on|using|via|with|date|card|ending|at|to|from|in|your|amount|balance|remaining|available|sar|sr|في|بـ|بواسطة|بتاريخ|بطاقة|بالبطاقة|ببطاقة|باستخدام|إلى|الى|لحساب|لحسابك|حسابك|بمبلغ|مبلغ|الرصيد|رصيد|ريال)(?=[\s:]|$)|\s+\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}/i;
/* the part of a message that says who or what is on the OTHER side of its transfer: what follows «إلى / الى / لـ / to / المستفيد» (money out) or «من / from / المرسل» (money in), up to the end of that line or the next part of the message */
function smsMineSide(raw, isOut) {
  var L = 'a-z\\u0621-\\u064a', re = new RegExp('(?:^|[^' + L + '])(?:' + (isOut ? 'الى|إلى|لـ|لحساب|المستفيد|المستلم|to|beneficiary|recipient|payee' : 'من|from|المرسل|sender') + ')(?![' + L + '])\\s*[:：]?\\s*([^\\n]*)', 'gim'), m, out = [], c;
  raw = smsNorm(raw);
  while ((m = re.exec(raw))) {
    c = SMS_MINE_CUT.exec(m[1]);
    out.push(c ? m[1].slice(0, c.index) : m[1]);
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  return out.join('\n').trim();
}
/* the digits stand alone in the text (not inside a longer number) */
function smsMineDigits(d, text) { return new RegExp('(?:^|[^0-9])' + d + '(?![0-9])').test(String(text || '')); }
/* every word of the entry is a whole word of the text, in any order */
function smsMineWords(w, text) {
  var h = ' ' + smsWn(text) + ' ';
  return w.split(' ').every(function (x) { return h.indexOf(' ' + x + ' ') >= 0; });
}
/* the entry of her list that this message names on the other side of its transfer, or '' (only a transfer out or a deposit in can be one) */
function smsMineHit(list, p) {
  if (!Array.isArray(list) || !list.length || !p || typeof p.raw !== 'string' || !p.raw) return '';
  var isOut = p.kind === 'out' && p.sub === 'transfer', isIn = p.kind === 'in' && p.sub === 'deposit', side, i, e;
  if (!isOut && !isIn) return '';
  side = smsMineSide(p.raw, isOut);
  if (!side) return '';
  for (i = 0; i < list.length; i++) {
    e = smsMineParse(list[i]);
    if (!e.ok) continue;
    if (e.t === 'd' ? smsMineDigits(e.d, side) : smsMineWords(e.w, side)) return list[i];
  }
  return '';
}
/* what a message was before it was read as her own account: only these two pairs are ever tagged (a transfer out, a deposit in); anything else saved there is damaged data */
function smsMineOk(m) { return Array.isArray(m) && m.length === 2 && ((m[0] === 'out' && m[1] === 'transfer') || (m[0] === 'in' && m[1] === 'deposit')); }
/* read as her own account: it is a move between her own accounts from now on, and remembers what it was (undo gives that back) */
function smsMineTag(p) { p.mine = [p.kind, p.sub]; p.kind = 'own'; p.sub = 'own'; }
function smsMineUntag(p) { if (smsMineOk(p.mine)) { p.kind = p.mine[0]; p.sub = p.mine[1]; } delete p.mine; }
/* the reason a message is not handled by itself, or '' when it may be: the switch, the message, and the plan of its link */
function smsLinkAutoWhy(p, plan, ctx) {
  if (!ctx || !ctx.on) return 'off';
  if (p.chk) return 'seen';
  if (p.noauto) return 'undone';
  if (typeof p.src !== 'string' || !p.src) return 'pasted';
  if (!smsNum(ctx.from) || !(ctx.from > 0) || !smsNum(p.ts) || p.ts < ctx.from) return 'old';
  if (!plan) return 'nolink';
  if (plan.why) return plan.why;
  if (plan.t !== 'skip' && !(plan.t === 'sal' && plan.same) && ctx.full) return 'batch';
  return '';
}
/* the instruction smsApply takes, built from a link and a message */
/* 1.20.0: a link that counts in the next pay period tells smsApply so */
function smsNx(o, L) { if (L && L.nx) o.nx = 1; return o; }
function smsLinkOpts(L, p, plan) {
  switch (L.a) {
    case 'skip': return { v: 'skip' };
    case 'sal': return { v: 'sal', amt: p.amt, setSal: !(plan && plan.same) };
    case 'inc': return smsNx({ v: 'inc', name: L.nm || p.mer || 'دخل إضافي', amt: p.amt }, L);
    case 'loan': return smsNx({ v: 'loan', who: L.who, name: L.who, amt: p.amt }, L);
    case 'item': return { v: 'i:' + L.it, amt: p.amt, learn: false };
    case 'new':
      var o = { v: 'new', name: L.nm || p.mer || SMS_LABEL[p.sub] || 'عملية', amt: p.amt, c: L.c == null ? 1 : L.c, g: L.g || 'other', learn: false };
      if (L.pa !== undefined) o.pa = String(L.pa);   /* 1.17.0: put the line under this item */
      return o;
    case 'pay': return { v: 'pay', who: L.who, name: L.who, amt: p.amt };
  }
  return { v: 'skip' };
}
/* a person's name with no spaces: the bank prints a compound name joined («عبدالله»), her loan may say «عبد الله» */
function smsWho(s) { return smsWn(s).replace(/ /g, ''); }
/* the same person written two ways (1.16.1): the same letters with other spaces, or the first name(s) of the longer name (her loan says «عبد الله», the bank prints
   «عبدالله القحطاني»). Only the beginning of a name can stand for it, and only whole words: «علي» is not the start of «عليان». */
function smsSameWho(a, b) {
  var x = smsWn(a), y = smsWn(b), lo, hi, ws, acc = '', i;
  if (!x || !y) return false;
  if (x.replace(/ /g, '') === y.replace(/ /g, '')) return true;
  lo = x.length <= y.length ? x : y; hi = lo === x ? y : x;
  lo = lo.replace(/ /g, '');
  ws = hi.split(' ');
  for (i = 0; i < ws.length - 1; i++) { acc += ws[i]; if (acc === lo) return true; }
  return false;
}
/* the person she owes whom an outgoing transfer probably pays back: the loan has the same name as the one the bank prints (spaces and a missing family name do not matter, see
   smsSameWho), or the loan came through a link whose word is that name (the loan is called by a short family name, the bank prints the full name). The loan that carries the
   most of the printed name wins. debtors = [{who, left}], links = the saved links; null when nobody fits. */
function smsDebtorFor(p, debtors, links) {
  var w = smsWn(p && p.mer), hay = (p && p.mer ? p.mer : '') + ' ' + (p && p.raw ? p.raw : ''), hit = null, best = -1;
  if (!w || !Array.isArray(debtors)) return null;
  debtors.forEach(function (x) { if (x && smsSameWho(x.who, w) && smsWho(x.who).length > best) { hit = x; best = smsWho(x.who).length; } });
  if (hit) return hit;
  (Array.isArray(links) ? links : []).forEach(function (L) {
    if (hit || !L || L.k !== 'in' || L.a !== 'loan' || !L.w || !L.who || !smsWordIn(L.w, hay)) return;
    debtors.forEach(function (x) { if (!hit && x && smsWho(x.who) === smsWho(L.who)) hit = x; });
  });
  return hit;
}
/* ---- one message, several payments (1.16.1): an installment company charges several instalments at once and the bank sends ONE message with the total ---- */
var SMS_PICK_ROWS = 30, SMS_PICK_COUNT = 8, SMS_PICK_STEPS = 200000;
/* the rows ({a: amount}, in the order they should be preferred) whose amounts add up to the target exactly: the fewest rows first (at least `min`), then the earliest ones.
   Returns the indexes of the rows, or null. Only the first 30 usable rows are searched, at most 8 of them are used, and the search stops after a fixed number of steps. */
function smsPickSum(rows, target, min) {
  var t = Math.round(+target * 100), v = [], idx = [], suf, m, k, steps = 0, found = null, i, n, lo = Math.max(1, (min | 0) || 1);
  if (!(t > 0) || !isFinite(t) || !Array.isArray(rows)) return null;
  for (i = 0; i < rows.length && v.length < SMS_PICK_ROWS; i++) {
    n = rows[i] && typeof rows[i] === 'object' ? Math.round(+rows[i].a * 100) : 0;
    if (n > 0 && isFinite(n)) { v.push(n); idx.push(i); }
  }
  m = v.length;
  suf = new Array(m + 1); suf[m] = 0;
  for (i = m - 1; i >= 0; i--) suf[i] = suf[i + 1] + v[i];
  function dfs(from, left, cnt, got) {
    var j;
    if (cnt === 0) { if (left === 0) found = got.slice(); return; }
    for (j = from; j <= m - cnt; j++) {
      if (++steps > SMS_PICK_STEPS) return;
      if (suf[j] < left) return;
      if (v[j] > left) continue;
      got.push(idx[j]); dfs(j + 1, left - v[j], cnt - 1, got); got.pop();
      if (found || steps > SMS_PICK_STEPS) return;
    }
  }
  for (k = lo; k <= Math.min(m, SMS_PICK_COUNT) && !found && steps <= SMS_PICK_STEPS; k++) dfs(0, t, k, []);
  return found;
}
/* the total of the ticked rows against the amount of the message: k = 'none' (nothing ticked), 'ok' (equal to the halala), 'less', 'more' (diff = by how much), 'bad' (the message has no amount) */
function smsMultiCheck(sum, amt) {
  var s = Math.round((+sum || 0) * 100), t = Math.round(+amt * 100);
  if (!(t > 0) || !isFinite(t)) return { k: 'bad', diff: 0 };
  if (!(s > 0)) return { k: 'none', diff: t / 100 };
  if (s === t) return { k: 'ok', diff: 0 };
  return s < t ? { k: 'less', diff: (t - s) / 100 } : { k: 'more', diff: (s - t) / 100 };
}
/* the noun after a count: 1 قسط, 2 قسطين, 3-10 أقساط, 11 and more قسط (and the same for بند) */
function smsInstWord(n) { return n === 2 ? 'قسطين' : n >= 3 && n <= 10 ? 'أقساط' : 'قسط'; }
function smsRowWord(n) { return n === 2 ? 'بندين' : n >= 3 && n <= 10 ? 'بنود' : 'بند'; }
/* a count with its noun: «قسطين» for 2 (the noun already says it), «3 أقساط» for the rest */
function smsCountOf(n, word) { return n === 2 ? word(2) : n + ' ' + word(n); }
/* ---- an item with items linked under it (1.16.2) ----
   A monthly transfer is ONE bank message (4000), but in the app it can be one item (1500) with an instalment (2500) linked under it («مرتبط»).
   The month shows the item as «أساسي 1500 + مرتبط 2500», and ticking the item ticks what is linked under it. So a message has to be read against the item together with what is
   linked under it, not against the item's own amount alone. Everything here is pure: the page passes in the month (d), the items and the month of the message (b). */
var SMS_KID_MAX = 20;   /* the most items and lines looked at under one item */
/* what is linked under the item with this id in a month: first the items (their amount in the month, not a retired item, not an empty amount), then the one-month lines (q[10] = the item).
   One entry: { k: 'i' (item, ref = its id) | 'x' (line, ref = its place in the month's lines), n: name, a: amount, paid: 0|1, via: 0|1 (ticked together with the item) } */
function smsKidsIn(d, items, id, b) {
  var out = [], sid = id == null ? '' : String(id), cells;
  if (!d || typeof d !== 'object' || !Array.isArray(items) || !sid) return out;
  cells = d.v && typeof d.v === 'object' ? d.v : {};
  items.forEach(function (z) {
    var e;
    if (!z || z.pa == null || String(z.pa) !== sid || String(z.id) === sid) return;
    if (b && z.rt != null && b.y * 12 + b.m - 1 >= z.rt) return;
    e = cells[z.id];
    if (Array.isArray(e) && +e[0] > 0) out.push({ k: 'i', ref: z.id, n: z.n, a: +e[0], paid: e[1] ? 1 : 0, via: e[2] ? 1 : 0 });
  });
  (Array.isArray(d.x) ? d.x : []).forEach(function (q, ix) {
    if (Array.isArray(q) && q[10] != null && String(q[10]) === sid && +q[1] > 0) out.push({ k: 'x', ref: ix, n: q[0], a: +q[1], paid: q[2] ? 1 : 0, via: q[11] ? 1 : 0 });
  });
  return out.slice(0, SMS_KID_MAX);
}
function smsKidsOf(b, Y, id) { return Y && Y.m && Y.m[b.m] ? smsKidsIn(Y.m[b.m], Y.items, id, b) : []; }
/* what an item stands for: own = its own amount, open = what is still unpaid under it, left = what is still to send (nothing when the item is paid),
   sent = its own amount with what was paid together with it, all = its own amount with everything linked under it (the total the month shows) */
function smsItemSum(own, kids, paid) {
  var o = +own || 0, open = 0, sent = 0, all = 0;
  (kids || []).forEach(function (k) {
    all += k.a;
    if (!k.paid) open += k.a; else if (k.via) sent += k.a;
  });
  return { own: smsRound(o), open: smsRound(open), left: paid ? 0 : smsRound(o + open), sent: smsRound(o + sent), all: smsRound(o + all) };
}
/* what a message of this amount pays when it is put on the item: 'with' = the item and everything open under it (the item gets the rest), 'only' = the item alone, what is
   linked under it stays as it is. The whole is meant when the amount reaches what is open under the item, unless it is exactly the item's own amount. */
function smsKidsMode(own, open, amt) {
  if (!(open > 0.004) || Math.abs(amt - own) < 0.01) return 'only';
  return amt >= open - 0.005 ? 'with' : 'only';
}
/* the amounts a paid item could have been sent as: its own amount, the amount with what was paid together with it, and the total the month shows (an amount that is twice is listed once) */
function smsPaidAmts(d, items, it, b) {
  var e = d && d.v && it ? d.v[it.id] : null, out = [], s;
  if (!e || !e[1]) return out;
  out.push(Math.abs(+e[0]));
  s = smsItemSum(Math.abs(+e[0]), smsKidsIn(d, items, it.id, b), true);
  [s.sent, s.all].forEach(function (a) { if (out.every(function (x) { return Math.abs(x - a) >= 0.005; })) out.push(a); });
  return out;
}
/* the paid entries of a month with this amount (the lines she added, then the items): what a bank message of that amount could be the same as.
   Same rule as smsDupOf, but all of them, and what the sheet needs to name and link each one: k 'x' (a line, ref = its place in the month's lines) or 'i' (an item, ref = its id);
   debt = the line is a repayment of a loan («سداد دين: …» in the debts group). An item with items linked under it also counts with them (smsPaidAmts): b = the month of the message. */
function smsPaidMatches(d, items, amt, b) {
  var out = [];
  if (!d || typeof d !== 'object' || !smsNum(amt) || !(amt > 0)) return out;
  (Array.isArray(d.x) ? d.x : []).forEach(function (q, ix) {
    if (Array.isArray(q) && q[2] && Math.abs(Math.abs(+q[1]) - amt) < 0.01) out.push({ k: 'x', ref: ix, n: q[0], a: +q[1], debt: q[8] === 'debt' && String(q[0]).indexOf(SMS_PAY_PFX) === 0 });
  });
  (Array.isArray(items) ? items : []).forEach(function (it) {
    var e = it && d.v ? d.v[it.id] : null, hit = null;
    if (!e || !e[1]) return;
    smsPaidAmts(d, items, it, b).forEach(function (a) { if (hit === null && Math.abs(a - amt) < 0.01) hit = a; });
    if (hit !== null) out.push({ k: 'i', ref: it.id, n: it.n, a: Math.abs(Math.abs(+e[0]) - amt) < 0.01 ? +e[0] : hit });
  });
  return out;
}

/* ---- a message and the item that has the same name (1.16.3) ----
   Her STC bill is an item («STC», 700) that stays open while the two bank messages of the month (644 and 59.94) were added as two more paid lines: the same bill counted twice.
   A message whose merchant is the name of one item, or a whole word of its name, is about that item. Everything here is pure: the page passes in the month (d), the items and
   the month of the message (b; without it no item counts as stopped). */
var SMS_FOLD_MAX = 40;   /* the most lines of one item that the tidy-up looks at */
/* an item a message can be about: a real item (not an occasion, not one that was stopped in this month or before) */
function smsItemOk(it, b) {
  if (!it || typeof it !== 'object' || typeof it.n !== 'string' || (typeof it.id !== 'string' && !smsNum(it.id))) return false;
  if (String(it.id).indexOf('ev_') === 0) return false;
  if (b && it.rt != null && b.y * 12 + b.m - 1 >= it.rt) return false;
  return true;
}
/* the item a name stands for: the item whose whole name it is; else the item that has it as a whole word (a word of three letters or more); and only when it is exactly one item.
   Returns { id, n, paid: 0|1, a: what the cell holds } or null. */
function smsNameFind(word, d, items, b) {
  var w = smsWn(word), ex = [], pa = [], hit, cells, e;
  if (!d || typeof d !== 'object' || !Array.isArray(items) || w.length < 2) return null;
  items.forEach(function (it) {
    var n;
    if (!smsItemOk(it, b)) return;
    n = smsWn(it.n);
    if (!n) return;
    if (n === w) ex.push(it); else if (w.length >= 3 && smsWordIn(w, it.n)) pa.push(it);
  });
  hit = ex.length ? (ex.length === 1 ? ex[0] : null) : (pa.length === 1 ? pa[0] : null);
  if (!hit) return null;
  cells = d.v && typeof d.v === 'object' ? d.v : {};
  e = cells[hit.id];
  return { id: hit.id, n: hit.n, paid: Array.isArray(e) && e[1] ? 1 : 0, a: Array.isArray(e) ? +e[0] || 0 : 0 };
}
/* the item of the month a bank message is about because the names are the same (a bill without a shop name is read by its biller) */
function smsNameItem(p, d, items, b) {
  if (!p || typeof p !== 'object' || p.kind !== 'out') return null;
  return smsNameFind(smsLinkWord(p), d, items, b);
}
/* what the messages made of a paid item is remembered in D.sms.setl: «year:month:item» = the amount the item had when the last message was put on it. An item is «made by messages»
   only while it is still paid with exactly that amount: an amount she typed herself is hers. */
function smsSetlKey(b, id) { return b.y + ':' + b.m + ':' + id; }
function smsSetlOk(setl, b, id, cell) {
  var v;
  if (!setl || typeof setl !== 'object' || !b || !Array.isArray(cell) || !cell[1]) return false;
  v = Object.prototype.hasOwnProperty.call(setl, smsSetlKey(b, id)) ? setl[smsSetlKey(b, id)] : null;
  return smsNum(v) && smsNum(+cell[0]) && Math.abs(v - +cell[0]) < 0.005;
}
/* what a paid item becomes when one more message is put on it: added to what the messages made it (add), else the amount of the bank (the item was ticked by hand) */
function smsPaidTarget(cell, add, amt) {
  var old = Array.isArray(cell) ? +cell[0] || 0 : 0;
  return smsRound(add ? old + amt : amt);
}
/* the paid items of a month a message can be put on: paid on their own (not ticked together with another item), with an amount */
function smsPaidItems(d, items, b) {
  var out = [], cells;
  if (!d || typeof d !== 'object' || !Array.isArray(items)) return out;
  cells = d.v && typeof d.v === 'object' ? d.v : {};
  items.forEach(function (it) {
    var e;
    if (!smsItemOk(it, b)) return;
    e = cells[it.id];
    if (Array.isArray(e) && e[1] && !e[2] && +e[0] > 0) out.push({ id: it.id, n: it.n, a: +e[0] });
  });
  return out;
}
/* the lines of a month that bank messages made and that have an open item with their name: the same bill counted twice. One group per item (in the order of the items):
   { id, n, own: the item's amount, sum: the lines together, lines: [{ ix: place in the month's lines, n, a }] }. Only lines the app made from a message («رسالة بنك…»), paid, not a payment
   of an instalment plan, not linked under an item, not the repayment of a loan; and only an item that is open and has nothing open linked under it. */
function smsFoldFind(d, items, b) {
  var by = {}, out = [];
  if (!d || typeof d !== 'object' || !Array.isArray(d.x) || !Array.isArray(items)) return out;
  d.x.forEach(function (q, ix) {
    var hit, g;
    if (!Array.isArray(q) || !q[2] || !(+q[1] > 0) || typeof q[4] !== 'string' || q[4].indexOf('رسالة بنك') !== 0) return;
    if ((q[6] != null && q[6] !== '') || (q[10] != null && q[10] !== '') || q[8] === 'debt') return;
    if (!smsFoldLineOk({ ix: ix, row: q })) return;   /* what undo cannot put back is not folded */
    hit = smsNameFind(q[0], d, items, b);
    if (!hit || hit.paid) return;
    g = by[String(hit.id)];
    if (!g) {
      if (smsKidsIn(d, items, hit.id, b).some(function (k) { return !k.paid; })) { by[String(hit.id)] = { skip: 1 }; return; }
      g = by[String(hit.id)] = { id: hit.id, n: hit.n, own: hit.a, sum: 0, lines: [] };
    }
    if (g.skip || g.lines.length >= SMS_FOLD_MAX) return;
    g.lines.push({ ix: ix, n: String(q[0]), a: +q[1] });
  });
  items.forEach(function (it) {
    var g = it && by[String(it.id)];
    if (g && !g.skip && g.lines.length) {
      g.sum = smsRound(g.lines.reduce(function (t, l) { return t + l.a; }, 0));
      out.push(g);
      by[String(it.id)] = { skip: 1 };
    }
  });
  return out;
}

/* ---- a new line under an item (1.17.0) ----
   Her monthly transfer is one item; the other transfers of the month are lines that belong under it (the item sheet's «يدخل ضمن بند»). The month then shows «أساسي + مرتبط» and the
   total of the item grows with them. These are the items a bank message that becomes a NEW line can be put under: the same rule the item sheet has (an item that already sits under
   another item is never a parent), without the occasions and without an item that was stopped in this month or before. Everything here is pure. */
var SMS_PARENT_MAX = 200;   /* the most items offered */
/* [{ id, n, a: what the month holds for it, paid: 0|1 }] in the order of the items */
function smsParents(d, items, b) {
  var out = [], cells;
  if (!d || typeof d !== 'object' || !Array.isArray(items)) return out;
  cells = d.v && typeof d.v === 'object' ? d.v : {};
  items.forEach(function (it) {
    var e;
    if (!smsItemOk(it, b) || it.pa || out.length >= SMS_PARENT_MAX) return;
    e = cells[it.id];
    out.push({ id: it.id, n: it.n, a: Array.isArray(e) ? +e[0] || 0 : 0, paid: Array.isArray(e) && e[1] ? 1 : 0 });
  });
  return out;
}
/* the offered item with this id (its id as text or as a number), or null: a choice she made earlier may not be offered any more */
function smsParentOf(d, items, b, id) {
  var sid, hit = null;
  if (typeof id !== 'string' && !smsNum(id)) return null;
  sid = String(id);
  if (!sid) return null;
  smsParents(d, items, b).forEach(function (x) { if (!hit && String(x.id) === sid) hit = x; });
  return hit;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { smsParse: smsParse, smsWn: smsWn, smsWordIn: smsWordIn, smsBillWord: smsBillWord, smsSenderGroup: smsSenderGroup, smsLinkOk: smsLinkOk, smsLinkHit: smsLinkHit, smsLinkFor: smsLinkFor, smsLinkPlan: smsLinkPlan, smsOwnPlan: smsOwnPlan, smsLinkAutoWhy: smsLinkAutoWhy, smsLinkOpts: smsLinkOpts, smsDebtorFor: smsDebtorFor, smsWho: smsWho, smsSameWho: smsSameWho, smsPickSum: smsPickSum, smsMultiCheck: smsMultiCheck, smsInstWord: smsInstWord, smsRowWord: smsRowWord, smsCountOf: smsCountOf, smsMultiPick: smsMultiPick, smsPaidMatches: smsPaidMatches, smsKidsIn: smsKidsIn, smsItemSum: smsItemSum, smsKidsMode: smsKidsMode, smsPaidAmts: smsPaidAmts, SMS_KID_MAX: SMS_KID_MAX, smsSrcKey: smsSrcKey, SMS_LINK_MAX: SMS_LINK_MAX, smsSplit: smsSplit, smsKey: smsKey, smsDate: smsDate, smsNorm: smsNorm, smsGroupGuess: smsGroupGuess, smsHash: smsHash, smsAutoWhy: smsAutoWhy, smsAutoOk: smsAutoOk, smsOpsWord: smsOpsWord, SMS_AUTO_MAX: SMS_AUTO_MAX, SMS_AUTO_BATCH: SMS_AUTO_BATCH, SMS_AUTO_KEEP: SMS_AUTO_KEEP, smsNameItem: smsNameItem, smsNameFind: smsNameFind, smsSetlKey: smsSetlKey, smsSetlOk: smsSetlOk, smsPaidTarget: smsPaidTarget, smsPaidItems: smsPaidItems, smsFoldFind: smsFoldFind, SMS_FOLD_MAX: SMS_FOLD_MAX, smsParents: smsParents, smsParentOf: smsParentOf, SMS_PARENT_MAX: SMS_PARENT_MAX, smsLinkLabel: smsLinkLabel, smsMineParse: smsMineParse, smsMineClean: smsMineClean, smsMineSide: smsMineSide, smsMineHit: smsMineHit, smsMineDigits: smsMineDigits, smsMineWords: smsMineWords, smsMineOk: smsMineOk, smsMineTag: smsMineTag, smsMineUntag: smsMineUntag, SMS_MINE_MAX: SMS_MINE_MAX, smsRebuildTake: smsRebuildTake, smsRebuildCut: smsRebuildCut, smsRebuildText: smsRebuildText, smsAlogStale: smsAlogStale };
}

/* ============================== data and scanning ============================== */
function smsD() {
  if (!D.sms) D.sms = { v: 3, mode: 'all', senders: [], skip: [], known: [], since: 0, rng: 'blk', seen: {}, pend: [], map: {} };
  var s = D.sms;
  s.senders = s.senders || []; s.skip = s.skip || []; s.known = s.known || []; s.seen = s.seen || {}; s.pend = s.pend || []; s.map = s.map || {}; s.rng = s.rng || 'blk';
  /* data saved by v1.2.0: from now on every bank is followed; the range is read once more and handled messages are skipped by their hash */
  if (!s.v) { s.v = 2; s.mode = 'all'; s.since = 0; }
  if (!s.mode) s.mode = 'all';
  /* 1.16.0: the reader knows more kinds of messages (a move between her own accounts, installments, the name after the account digits, a payment confirmed by Tabby).
     The range is read once more, and the messages that wait for review are read again with the new reader. */
  if (!(s.v >= 3)) { s.v = 3; s.since = 0; smsReread(s); }
  /* the switch's own keys, only when they exist: anything else is dropped */
  if (s.alog !== undefined) s.alog = Array.isArray(s.alog) ? s.alog.filter(smsAutoOk).slice(-SMS_AUTO_KEEP) : [];
  if (s.links !== undefined) s.links = Array.isArray(s.links) ? s.links.filter(smsLinkOk).slice(-SMS_LINK_MAX) : [];
  if (s.auto !== undefined) s.auto = s.auto ? 1 : 0;
  if (s.autoFrom !== undefined && !(smsNum(s.autoFrom) && s.autoFrom > 0)) s.autoFrom = 0;
  if (s.setl !== undefined) s.setl = smsSetlClean(s.setl);
  if (s.mine !== undefined) s.mine = smsMineClean(s.mine);   /* 1.17.1: her other accounts */
  return s;
}
/* 1.16.3: D.sms.setl remembers what the messages made of a paid item («year:month:item» = its amount, see smsSetlOk). Only keys and numbers that make sense, the newest 150. */
var SMS_SETL_MAX = 150;
function smsSetlClean(o) {
  var ks, i, k;
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
  ks = Object.keys(o);
  for (i = 0; i < ks.length; i++) { k = ks[i]; if (!(/^\d{4}:\d{1,2}:.{1,60}$/.test(k) && smsNum(o[k]) && o[k] > 0)) delete o[k]; }
  ks = Object.keys(o);
  for (i = 0; i < ks.length - SMS_SETL_MAX; i++) delete o[ks[i]];
  return o;
}
function smsSetl() { var s = smsD(); if (!s.setl) s.setl = {}; return s.setl; }
/* writes the amount of an item that messages made paid; returns what undo needs: { k, was, now } */
function smsSetlSet(b, id, val) {
  var o = smsSetl(), k = smsSetlKey(b, id), was = Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null;
  delete o[k]; o[k] = val;
  smsSetlClean(o);
  return { k: k, was: was, now: val };
}
/* undo takes the memory back only while it still says what this write said */
function smsSetlUndo(u) {
  var o = smsSetl();
  if (!u || typeof u.k !== 'string' || !Object.prototype.hasOwnProperty.call(o, u.k) || Math.abs(o[u.k] - u.now) > 0.005) return;
  if (u.was === null) delete o[u.k]; else o[u.k] = u.was;
}
function smsSetlRefOk(u) { return !!u && typeof u === 'object' && typeof u.k === 'string' && u.k.length <= 80 && (u.was === null || smsNum(u.was)) && smsNum(u.now); }
/* the waiting messages, read again with the current reader: only the kind, the sub-kind and a missing name change (the amount, the time and her edits stay) */
function smsReread(s) {
  var now = Date.now();
  (s.pend || []).forEach(function (q) {
    if (!q || typeof q !== 'object' || typeof q.src !== 'string' || !q.src || typeof q.raw !== 'string') return;
    var np = smsParse(q.raw, smsNum(q.ts) ? q.ts : 0, now);
    if (!np) return;
    q.kind = np.kind; q.sub = np.sub;
    if (!q.mer && np.mer) q.mer = np.mer;
  });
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
/* the hash that tells the app it has seen a message: the sender, the time and the text (pasted text has neither sender nor time) */
function smsMsgHash(m, paste) { return smsHash((paste ? 'paste' : m.a + '|' + m.d) + '|' + smsNorm(m.b)); }
/* messages [{a, b, d}] -> new suggestions {n, noyr}. paste=true: no sender and no received time.
   A message dated in a year the app does not have is dropped (counted in noyr); pasted ones stay so the review can explain. */
function smsIngest(list, paste) {
  var s = smsD(), r = { n: 0, noyr: 0 };
  list.forEach(function (m) {
    var h = smsMsgHash(m, paste);
    if (s.seen[h] || s.pend.some(function (q) { return q.h === h; })) return;
    var p = smsParse(m.b, paste ? 0 : m.d, Date.now());
    if (!p) return;
    p.h = h; p.src = paste ? '' : m.a; p.raw = smsNorm(m.b).slice(0, 240);
    if (smsMineHit(s.mine, p)) smsMineTag(p);   /* 1.17.1: a transfer to or from one of her other accounts is a move between her own accounts */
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
var SMSLAST = { n: 0, noyr: 0, trunc: false, auto: 0, ign: 0 };
/* the phone's messages since a moment (the newest max of them), oldest first, without the senders she told the app to ignore: { list, newest, trunc }.
   newest and trunc describe what the phone gave, before the ignored senders are taken out. */
function smsInbox(since, max) {
  var s = smsD(), list = NAT.readSms(since, s.mode === 'pick' ? s.senders : null, max), newest, trunc;
  list.sort(function (a, b) { return a.d - b.d; });
  newest = list.length ? list[list.length - 1].d : 0;
  trunc = list.length >= max;
  if (s.mode !== 'pick' && s.skip.length) list = list.filter(function (m) { return s.skip.indexOf(String(m.a).toLowerCase()) < 0; });
  return { list: list, newest: newest, trunc: trunc };
}
function smsScan() {
  var s = smsD(), r = SMSLAST = { n: 0, noyr: 0, trunc: false, auto: 0, ign: 0 };
  if (!NAT.ok || NAT.sms() !== 'granted') return 0;
  if (s.mode === 'pick' && !s.senders.length) return 0;
  var max = (s.rng === 'yr' || s.rng === 'all') ? 3000 : 800;
  var inb = smsInbox(s.since || smsRangeStart(s.rng), max), list = inb.list, newest = inb.newest;
  r.trunc = inb.trunc;
  var g = smsIngest(list, false), mi = smsMineSweep(), ar = smsAutoRun();   /* 1.17.1: mi = what her list of other accounts ignored */
  r.auto = ar.add; r.ign = ar.ign + mi;
  r.n = Math.max(0, g.n - ar.add - ar.ign - mi); r.noyr = g.noyr;
  if (newest) s.since = Math.max(s.since || 0, newest);
  if (r.n || r.auto || r.ign || newest) {
    save();
    if ((r.n || r.auto || r.ign) && typeof V !== 'undefined' && V === 'm' && !$('sh').classList.contains('on')) render();
  }
  if ((r.auto || r.ign) && typeof fxToast === 'function') fxToast(r.ign ? 'سوّيت بنفسي: ' + smsDoneParts(r.auto, r.ign) + ' ✓' : 'أضفت ' + r.auto + (' ' + smsOpsWord(r.auto)) + ' من رسائل البنك بنفسي ✓');
  return r.n;
}
function smsReport() {
  var r = SMSLAST, a = [];
  if (r.auto) a.push('أضفت ' + r.auto + (' ' + smsOpsWord(r.auto)) + ' بنفسي ✓');
  if (r.ign) a.push('تجاهلت ' + r.ign + ' ' + smsMsgWord(r.ign) + ' بنفسي ✓');
  a.push(r.n ? 'لقيت ' + r.n + (' ' + smsOpsWord(r.n) + ' جديدة') + ' ✓' : (r.auto || r.ign ? '' : 'ما فيه عمليات جديدة.'));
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
function smsInit() { smsD(); setTimeout(function () { smsTakeShared(); smsScan(); smsWatchPush(); }, 500); }
/* ============================== 1.20.0: a message reaches the app the moment it arrives ==============================
   The SMS edition has a receiver (SmsReceiver.java) that reads the SENDER of an arriving message. When the sender is one she follows it calls window.__smsArrived in the page, if the page is alive.
   The page then does the ordinary scan: the same parser, links and switch, the same dedup. The phone may store the message a moment after it arrives, so the inbox is read again a few times.
   When the app is closed nothing runs in the page: the receiver shows a quiet notice, and the next time the app opens it reads the inbox as it always did. */
var SMS_WATCH_LAST = '', SMS_LIVE_T = [];
/* tell the phone which senders she follows (a sender that never gave a bank message gets no notice) */
function smsWatchPush() {
  var s, o, j, lv;
  if (!NAT.ok) return;
  lv = NAT.live();
  if (lv !== 'on' && lv !== 'off' && lv !== 'need') return;
  s = smsD(); o = { m: s.mode === 'pick' ? 'pick' : 'all', s: s.senders || [], x: s.skip || [], k: s.known || [] }; j = JSON.stringify(o);
  if (j === SMS_WATCH_LAST) return;
  SMS_WATCH_LAST = j; NAT.watch(o);
}
/* what the quiet notice says when the scan did something while the app was in the background: counts only, never an amount or a name */
function smsLiveText(r) {
  var a = [];
  if (r.auto) a.push('انضافت ' + r.auto + ' ' + smsOpsWord(r.auto));
  if (r.ign) a.push('تجاهلت ' + r.ign + ' ' + smsMsgWord(r.ign));
  if (r.n) a.push(r.n + ' ' + smsOpsWord(r.n) + ' تنتظر المراجعة');
  return a.join('، ');
}
function smsLiveRun() {
  var r, bg = typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden');
  smsScan();
  r = SMSLAST;
  smsWatchPush();
  if (!(r.n || r.auto || r.ign)) return false;   /* not in the inbox yet, or not a bank message: the next round looks again */
  SMS_LIVE_T.forEach(clearTimeout); SMS_LIVE_T = [];
  if (bg) NAT.note('رسائل البنك', smsLiveText(r));
  else if (r.n && !r.auto && typeof fxToast === 'function') fxToast('وصلت ' + (r.n === 1 ? 'عملية وحدة' : r.n + ' ' + smsOpsWord(r.n)) + ' من البنك وتنتظر مراجعتك ✓');
  return true;
}
function smsArrived() {
  if (typeof D === 'undefined' || !NAT.ok || NAT.sms() !== 'granted') return false;
  SMS_LIVE_T.forEach(clearTimeout); SMS_LIVE_T = [];
  [1200, 5000, 20000].forEach(function (ms) { SMS_LIVE_T.push(setTimeout(smsLiveRun, ms)); });
  return true;
}
if (typeof window !== 'undefined') {
  (function () {
    var prev = window.__resumed;
    window.__resumed = function () { if (prev) prev(); if (typeof D !== 'undefined') { smsTakeShared(); smsScan(); smsWatchPush(); } };
  })();
  /* leaving the app: the phone gets her latest choices (senders, the ones she ignores, the ones that already gave a bank message), so the quiet notice matches them */
  window.__paused = function () { if (typeof D !== 'undefined') smsWatchPush(); };
  window.__smsArrived = smsArrived;
  window.__smsChanged = function () {
    if (typeof D === 'undefined') return;
    var s = smsD(), granted = NAT.sms() === 'granted';
    if (granted && s.mode === 'pick' && !s.senders.length) { smsPickSheet(false); return; }
    var n = smsScan();
    smsWatchPush();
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
/* ---- the facts a link needs about her months ---- */
/* the salary a month starts from: her own change of that month, else the salary history, else the year's default */
function smsSalDef(b, Y) {
  var t = typeof fxSalAt === 'function' ? fxSalAt(fxK(b.y, b.m)) : null;
  return t == null ? (+Y.s || 0) : t;
}
function smsSalOf(b, Y) { var d = Y.m[b.m]; return d.sal != null ? d.sal : smsSalDef(b, Y); }
function smsItemEnv(b, Y, id) {
  var it = Y.items.filter(function (z) { return String(z.id) === String(id); })[0];
  if (!it || (it.rt != null && fxK(b.y, b.m) >= it.rt)) return { found: false };
  var cell = Y.m[b.m].v[it.id];
  return { found: true, name: it.n, paid: !!(cell && cell[1]), amt: cell ? +cell[0] || 0 : 0, open: smsItemSum(0, smsKidsOf(b, Y, it.id), false).open };
}
/* the open loans she took from one person (matched by name) */
function smsOweOf(who) {
  var w = smsWho(who);
  if (!w || typeof DB === 'undefined') return [];
  return (D.debts || []).filter(function (x) { return x && typeof x === 'object' && x.dir === 'owe' && smsWho(x.who) === w && DB.left(x) > 0.004; })
    .sort(function (a, c) { return String(a.date).localeCompare(String(c.date)); });
}
function smsOweLeft(who) { return smsOweOf(who).reduce(function (t, x) { return t + DB.left(x); }, 0); }
function smsLinkEnv(L, p) {
  var b = smsBlock(p.ts), Y = D.yrs[b.y], env = { year: !!Y, locked: false, dup: '', sal: null, item: null, owe: 0 }, tb = L.nx ? smsShift(b, 1) : b;
  if (!Y) return env;
  if (tb !== b && !D.yrs[tb.y]) { env.year = false; return env; }   /* 1.20.0: the next period is in a year the app does not have */
  env.locked = fxLocked(tb.y, tb.m);
  env.sal = smsSalOf(b, Y);
  if (L.a === 'new' || L.a === 'pay') env.dup = smsDupOf(p, b, Y) || '';
  if (L.a === 'item') env.item = smsItemEnv(b, Y, L.it);
  if (L.a === 'pay') env.owe = smsOweLeft(L.who);
  if (L.a === 'new' && L.pa !== undefined) env.parent = { found: !!smsParentOf(Y.m[b.m], Y.items, b, L.pa) };   /* 1.17.0 */
  return env;
}
/* the link that covers a message (or the built-in rule for a move between her own accounts) and what it would do */
function smsLinkOf(p) {
  if (p.kind === 'own') return { L: null, plan: smsOwnPlan() };
  var L = smsLinkFor(smsD().links, p);
  return L ? { L: L, plan: smsLinkPlan(L, p, smsLinkEnv(L, p)) } : null;
}
/* what one handled message leaves in the list she can undo from */
function smsLogEntry(p, b, o, r, seen) {
  var bb = r.b || b, e = { p: p, y: bb.y, m: bb.m, n: r.n || o.name || SMS_LABEL[p.sub] || 'عملية', a: p.amt, k: smsNote(p, !!o.auto), at: Date.now(), u: seen ? 1 : 0, t: r.t || 'new' };
  if (r.r) e.r = r.r;
  return e;
}
/* 1.17.1: every waiting message that names one of her other accounts on the other side of its transfer is ignored now, and written to the list she can undo from.
   Never one she took back (p.noauto), never one pasted or shared (no sender). Runs whatever the switch says: she wrote the list herself. Returns how many. */
function smsMineSweep() {
  var s = smsD(), added = [];
  if (!(s.mine && s.mine.length)) return 0;
  s.pend.slice().forEach(function (p) {
    var b, o, r;
    if (p.noauto || typeof p.src !== 'string' || !p.src) return;
    if (!(p.kind === 'own' && smsMineOk(p.mine))) {   /* not read as hers yet: it waited before she wrote the list */
      if (!smsMineHit(s.mine, p)) return;
      smsMineTag(p);
    }
    b = smsBlock(p.ts); o = { v: 'skip', auto: true, learn: false }; r = smsApply(p, o);
    if (!r.ok) return;
    r.n = SMS_LABEL.own;
    s.pend.splice(s.pend.indexOf(p), 1);
    added.push(smsLogEntry(p, b, o, r));
  });
  if (added.length) s.alog = (s.alog || []).concat(added).slice(-SMS_AUTO_KEEP);
  return added.length;
}
/* looks at every message that has not been looked at yet; returns { add, ign }: how many it added to her months and how many it ignored.
   A message that waits is marked (p.chk) and is never reconsidered later. A message covered by a link (or a move between her own accounts) is handled as the link says;
   any other message only when it is a clear purchase. */
function smsAutoRun() {
  var s = smsD(), res = { add: 0, ign: 0 };
  if (!s.auto || !(s.autoFrom > 0)) return res;
  var added = [];
  s.pend.slice().forEach(function (p) {
    if (p.chk) return;
    var ctx = smsAutoCtx(p), lk = smsLinkOf(p), b = smsBlock(p.ts), why, o, r;
    ctx.full = added.length >= SMS_AUTO_BATCH;
    if (lk) {
      why = smsLinkAutoWhy(p, lk.plan, ctx);
      p.chk = 1;
      if (why) return;
      o = lk.L ? smsLinkOpts(lk.L, p, lk.plan) : { v: 'skip' };
      o.auto = true; o.learn = false;
      r = smsApply(p, o);
      if (!r.ok) return;
      s.pend.splice(s.pend.indexOf(p), 1);
      added.push(smsLogEntry(p, b, o, r));
      return;
    }
    why = smsAutoWhy(p, ctx);
    p.chk = 1;
    if (why) return;
    o = { v: 'new', auto: true, learn: false, amt: p.amt, name: ctx.sug.name || p.mer, c: ctx.sug.c == null ? 1 : ctx.sug.c, g: ctx.sug.g || 'other' };
    r = smsApply(p, o);
    if (!r.ok) return;
    s.pend.splice(s.pend.indexOf(p), 1);
    added.push(smsLogEntry(p, b, o, r));
  });
  if (added.length) s.alog = (s.alog || []).concat(added).slice(-SMS_AUTO_KEEP);
  added.forEach(function (e) { if (smsIgnored(e)) res.ign++; else res.add++; });
  return res;
}
/* an entry that only ignored a message (nothing was written into her months) */
function smsIgnored(e) { return e.t === 'skip' || (e.t === 'sal' && !e.r); }
/* can the app read the phone's messages right now: the permission is given, and (when she follows chosen banks only) at least one bank is chosen. Same test as the scan makes. */
function smsCanRead() {
  var s = smsD();
  return !!(NAT.ok && NAT.sms() === 'granted' && !(s.mode === 'pick' && !s.senders.length));
}
/* ============================== 1.18.1: bring the period's spending back from the inbox ============================== */
/* «تنظيف الشهر» takes every ordinary line out of the month, but the app has already seen the messages (D.sms.seen), so no scan adds them again.
   smsRebuild reads the messages of the current period once more and handles them by the rules of the switch: a plain riyal purchase under SMS_AUTO_MAX is added, a message covered by
   a link is handled as the link says, everything else waits in review. It does not ask the switch: pressing the button, or ticking the box in the cleanup, is the ask.
   Only what the cleanup could have taken out comes back, which is money going out. Left alone: money in, her own accounts, a link that repays a loan (the loan keeps its payment) or
   ignores the message, a message already waiting in review, and anything the month already holds with the same amount (so a second press does nothing). */
function smsRebuildTake(p, L) {
  if (!p || p.kind !== 'out') return false;
  return !(L && (L.a === 'pay' || L.a === 'skip'));
}
/* the first `cap` messages that may be added stay; the later ones wait ('batch'), so every addition fits the undo list. whys = what each one waits for ('' = may be added) */
function smsRebuildCut(whys, cap) {
  var n = 0;
  return whys.map(function (w) { if (w) return w; if (n >= cap) return 'batch'; n++; return ''; });
}
/* what she is told: {add, wait, dup, trunc} -> one sentence */
function smsRebuildText(r) {
  var a = [], c = function (v) { return smsNum(v) && v > 0 ? v : 0; }, add, wait, dup, t;
  r = r || {};
  add = c(r.add); wait = c(r.wait); dup = c(r.dup);
  if (add) a.push('أضفت ' + add + ' ' + smsOpsWord(add) + ' من رسائل البنك');
  if (wait) a.push(wait + ' ' + smsOpsWord(wait) + ' تنتظر مراجعتك');
  if (dup) a.push(dup + ' ' + smsOpsWord(dup) + ' موجودة أصلاً في الشهر');
  t = a.length ? a.join('، و') : 'ما لقيت في رسائل البنك عمليات ترجع للشهر';
  if (r.trunc) t += '. فيه رسائل أقدم ما قريتها';
  return t + (add ? ' ✓' : '');
}
/* an entry of the undo list that added a plain line of the current period, when that line is gone (the cleanup took it out): undo can never work for it, and the purchase is about
   to be listed again. e = the entry, cb = {y, m} of the current period, xs = the lines of that month. */
function smsAlogStale(e, cb, xs) {
  if (!e || (e.t && e.t !== 'new') || !cb || e.y !== cb.y || e.m !== cb.m) return false;
  return !(Array.isArray(xs) ? xs : []).some(function (q) { return Array.isArray(q) && q[0] === e.n && q[4] === e.k; });
}
/* the messages of the current period that are left to bring back (nothing is changed): { list: [{ m: the message as the phone gave it, h: its hash }], dup: how many were left
   out because the month already holds a payment of the same amount (the rule behind «مسجّلة أصلاً») } */
function smsRebuildPick(list) {
  var s = smsD(), out = [], dup = 0;
  list.forEach(function (m) {
    var h = smsMsgHash(m, false), p = smsParse(m.b, m.d, Date.now()), b, Y;
    if (!p) return;
    p.h = h; p.src = m.a; p.raw = smsNorm(m.b).slice(0, 240);
    b = smsBlock(p.ts); Y = D.yrs[b.y];
    if (!Y || s.pend.some(function (q) { return q.h === h; }) || smsMineHit(s.mine, p)) return;
    if (!smsRebuildTake(p, smsLinkFor(s.links, p))) return;
    if (smsDupOf(p, b, Y)) { dup++; return; }
    out.push({ m: m, h: h });
  });
  return { list: out, dup: dup };
}
/* the rebuild. Returns { n, add, wait, dup, trunc } (n = how many messages were taken up), or null when the inbox cannot be read (no permission, or no banks picked). */
function smsRebuild() {
  var s = smsD(), cb = curBlock(), Y, inb, pk, hs = {}, ents, pre, whys, added = [], res;
  if (!smsCanRead()) return null;
  inb = smsInbox(smsRangeStart('blk'), 3000);
  pk = smsRebuildPick(inb.list);
  res = { n: pk.list.length, add: 0, wait: 0, dup: pk.dup, trunc: inb.trunc };
  Y = D.yrs[cb.y];
  s.alog = (s.alog || []).filter(function (e) { return !smsAlogStale(e, cb, Y && Y.m[cb.m] ? Y.m[cb.m].x : []); });
  pk.list.forEach(function (c) { hs[c.h] = 1; delete s.seen[c.h]; });
  smsIngest(pk.list.map(function (c) { return c.m; }), false);
  ents = s.pend.filter(function (q) { return hs[q.h]; });
  /* every message is judged on her months as they are now: two purchases of the same amount are two purchases, not one and its duplicate */
  pre = ents.map(function (p) { var ctx = smsAutoCtx(p); ctx.on = true; ctx.from = 1; return { p: p, ctx: ctx, lk: smsLinkOf(p), b: smsBlock(p.ts) }; });
  whys = smsRebuildCut(pre.map(function (e) { return e.lk ? smsLinkAutoWhy(e.p, e.lk.plan, e.ctx) : smsAutoWhy(e.p, e.ctx); }), SMS_AUTO_KEEP);
  pre.forEach(function (e, i) {
    var p = e.p, o, r;
    p.chk = 1;
    if (whys[i]) return;
    o = e.lk ? (e.lk.L ? smsLinkOpts(e.lk.L, p, e.lk.plan) : { v: 'skip' })
      : { v: 'new', amt: p.amt, name: e.ctx.sug.name || p.mer, c: e.ctx.sug.c == null ? 1 : e.ctx.sug.c, g: e.ctx.sug.g || 'other' };
    o.auto = true; o.learn = false;
    r = smsApply(p, o);
    if (!r.ok) return;
    s.pend.splice(s.pend.indexOf(p), 1);
    added.push(smsLogEntry(p, e.b, o, r));
  });
  added.forEach(function (e) { if (!smsIgnored(e)) res.add++; });
  if (added.length) s.alog = (s.alog || []).concat(added).slice(-SMS_AUTO_KEEP);
  res.wait = ents.filter(function (q) { return s.pend.indexOf(q) >= 0; }).length;
  save();
  return res;
}
/* the sheet that asks first: what it will do, how many messages come back, and the button */
function smsRebuildAsk() {
  var inb, n, st;
  if (!smsCanRead()) return;
  inb = smsInbox(smsRangeStart('blk'), 3000);
  n = smsRebuildPick(inb.list).list.length;
  st = smsFmtDate(smsRangeStart('blk')).slice(0, 10);
  $('shb').innerHTML = '<h3>' + ic('chat') + ' إرجاع مصاريف الفترة</h3>' +
    '<p>أقرا رسائل البنك من <b>' + st + '</b> لين اليوم، وأرجع منها العمليات اللي مو موجودة في الشهر. الشراء الواضح بالريال (أقل من ' + fm(SMS_AUTO_MAX) + ' ريال) ينضاف بنفسه، والباقي ينتظر مراجعتك.</p>' +
    '<p class="mut">اللي ينضاف تقدرين تتراجعين عنه من «اللي أضفته بنفسي». ما أرجّع الدخل ولا التحويل بين حساباتك ولا سداد السلف، وأي عملية موجودة أصلاً في الشهر أو تنتظر مراجعتك أتركها.</p>' +
    (n ? '<p><b>' + n + '</b> ' + smsOpsWord(n) + ' ترجع.</p>' : '<p>ما فيه رسائل ترجع: كل رسائل الفترة موجودة في الشهر أو تنتظر مراجعتك.</p>') +
    '<div class="rw">' + (n ? '<button class="bt" id="smrby">إرجاع ' + n + ' ' + smsOpsWord(n) + '</button>' : '') + '<button class="bt g" id="smrbn">' + (n ? 'إلغاء' : 'تمام') + '</button></div>';
  openSh();
  $('smrbn').onclick = closeSh;
  if ($('smrby')) $('smrby').onclick = function () {
    var r = smsRebuild();
    closeSh(); render();
    if (typeof fxToast === 'function') fxToast(r ? smsRebuildText(r) : 'ما قدرت أقرا الرسائل');
  };
}
/* the entry an addition made (the same name, amount and note, still paid); -1 when she changed or deleted it */
function smsAutoFind(e) {
  var Y = D.yrs[e.y], x = Y && Y.m[e.m] ? Y.m[e.m].x : [];
  for (var i = x.length - 1; i >= 0; i--) if (x[i][0] === e.n && x[i][1] === e.a && x[i][2] === 1 && x[i][4] === e.k) return i;
  return -1;
}
function smsUndoMsg(m) { return { ok: false, msg: m }; }
/* undo: whatever the entry did leaves her months (only when nothing was changed since), and the message goes back to the review list, where the switch and the links will not touch it again */
function smsAutoUndo(i) {
  var s = smsD(), e = (s.alog || [])[i], t, d, k, j, cds = [], pr = [];
  if (!smsAutoOk(e)) return smsUndoMsg('ما لقيتها في القائمة');
  t = e.t || 'new';
  if (t !== 'skip' && !(t === 'sal' && !e.r) && t !== 'loan') {
    if (!D.yrs[e.y] || !D.yrs[e.y].m[e.m]) return smsUndoMsg('هذا الشهر ما عاد موجود في التطبيق');
    if (fxLocked(e.y, e.m)) return smsUndoMsg('هذا الشهر انقفل، ما أقدر أتراجع. احذفيها من الشهر لو تبين.');
  }
  d = D.yrs[e.y] && D.yrs[e.y].m[e.m];
  var gone = smsUndoMsg('تغيّرت بعد ما انضافت أو انحذفت، فما أقدر أتراجع عنها لحالي.');
  if (t === 'new') {
    k = smsAutoFind(e);
    if (k < 0) return gone;
    d.x.splice(k, 1);
  } else if (t === 'inc') {
    k = -1;
    (d.inc || []).forEach(function (q, ix) { if (q && q[0] === e.n && q[1] === e.a) k = ix; });
    if (k < 0) return gone;
    d.inc.splice(k, 1);
  } else if (t === 'item') {
    var kc = Array.isArray(e.r.kids) ? e.r.kids : [], xs = Array.isArray(e.r.xs) ? e.r.xs : [], kds = [], xhit = [], xused = {};
    for (j = 0; j < e.r.cells.length; j++) {
      var c = e.r.cells[j], cy = D.yrs[c.y], cd = cy && cy.m[c.m];
      if (!cd || fxLocked(c.y, c.m) || JSON.stringify(cd.v[c.id]) !== JSON.stringify(c.now)) return gone;
      cds.push(cd);
    }
    /* 1.16.2: what was ticked together with the item (items linked under it, and lines) must still be as it was left; one change anywhere and nothing is undone */
    for (j = 0; j < kc.length; j++) {
      var k2 = kc[j], ky = D.yrs[k2.y], kd = ky && ky.m[k2.m];
      if (!kd || fxLocked(k2.y, k2.m) || JSON.stringify(kd.v[k2.id]) !== JSON.stringify(k2.now)) return gone;
      kds.push(kd);
    }
    for (j = 0; j < xs.length; j++) {
      var xq = xs[j], xy = D.yrs[xq.y], xd = xy && xy.m[xq.m], xi = -1;
      if (!xd || fxLocked(xq.y, xq.m)) return gone;
      for (var i4 = 0; i4 < xd.x.length && xi < 0; i4++) {
        var q4 = xd.x[i4];
        if (!xused[xq.y + ':' + xq.m + ':' + i4] && q4[0] === xq.n && +q4[1] === xq.a && q4[2] === 1 && q4[11] === 1 && String(q4[10]) === String(xq.p)) xi = i4;
      }
      if (xi < 0) return gone;
      xused[xq.y + ':' + xq.m + ':' + xi] = 1;
      xhit.push(xd.x[xi]);
    }
    e.r.cells.forEach(function (c2, ix) {
      var cd2 = cds[ix];
      if (c2.was) cd2.v[c2.id] = c2.was.slice(); else delete cd2.v[c2.id];
      if (c2.au) { cd2.au = cd2.au || {}; cd2.au[c2.id] = 1; }
    });
    kc.forEach(function (k3, ix) {
      var kd3 = kds[ix];
      if (k3.was) kd3.v[k3.id] = k3.was.slice(); else delete kd3.v[k3.id];
      if (k3.au) { kd3.au = kd3.au || {}; kd3.au[k3.id] = 1; }
    });
    xhit.forEach(function (q5) { q5[2] = 0; q5[11] = 0; });
    if (e.r.setl) smsSetlUndo(e.r.setl);
  } else if (t === 'fold') {
    /* 1.16.3: the item and the lines go back as they were (only when the item still is what the tidy-up left); there is no message to put back in the review */
    var fc = e.r.cells[0], fy = D.yrs[fc.y], fdd = fy && fy.m[fc.m];
    if (!fdd || fxLocked(fc.y, fc.m) || JSON.stringify(fdd.v[fc.id]) !== JSON.stringify(fc.now)) return gone;
    e.r.lines.slice().sort(function (a1, a2) { return a1.ix - a2.ix; }).forEach(function (l) { fdd.x.splice(Math.min(l.ix, fdd.x.length), 0, l.row.slice()); });
    if (fc.was) fdd.v[fc.id] = fc.was.slice(); else delete fdd.v[fc.id];
    if (fc.au) { fdd.au = fdd.au || {}; fdd.au[fc.id] = 1; }
    if (e.r.setl) smsSetlUndo(e.r.setl);
    s.alog.splice(i, 1);
    save();
    return { ok: true, msg: 'رجّعت البند والعمليات زي ما كانوا ✓' };
  } else if (t === 'loan') {
    k = -1;
    (D.debts || []).forEach(function (x, ix) { if (x && String(x.id) === e.r.did) k = ix; });
    if (k < 0) return smsUndoMsg('ما لقيت السلفة في الديون والسلف');
    var debt = D.debts[k];
    if (Array.isArray(debt.pays) && debt.pays.length) return smsUndoMsg('عليها دفعات مسجّلة، احذفيها من الديون والسلف لو تبين.');
    if (DB.frozen(debt)) return smsUndoMsg('انحسبت في فترة مقفلة، ما أقدر أتراجع.');
    D.debts.splice(k, 1);   /* its counting (debt.cn) goes with it: the month adds up what sits in D.debts */
  } else if (t === 'pay') {
    k = smsAutoFind(e);
    if (k < 0) return gone;
    for (j = 0; j < e.r.pays.length; j++) {
      var q = e.r.pays[j], dx = (D.debts || []).filter(function (x) { return x && String(x.id) === q.did; })[0], ix2 = -1;
      if (!dx) return gone;
      (dx.pays || []).forEach(function (y2, i3) { if (y2 && y2.d === q.d && Math.abs((+y2.a || 0) - q.a) < 0.005) ix2 = i3; });
      if (ix2 < 0) return gone;
      pr.push([dx, ix2]);
    }
    pr.forEach(function (z) { z[0].pays.splice(z[1], 1); });
    d.x.splice(k, 1);
  } else if (t === 'sal' && e.r) {
    var cur = d.sal != null ? d.sal : smsSalDef({ y: e.y, m: e.m }, D.yrs[e.y]);
    if (Math.abs(cur - e.r.now) > 0.005) return gone;
    if (e.r.was === null) delete d.sal; else d.sal = e.r.was;
  }
  e.p.chk = 1; e.p.noauto = 1;
  smsMineUntag(e.p);   /* 1.17.1: a message read as her other account goes back as the plain transfer it was */
  if (!s.pend.some(function (q2) { return q2.h === e.p.h; })) s.pend.push(e.p);
  s.alog.splice(i, 1);
  save();
  return { ok: true, msg: 'رجّعتها لقائمة المراجعة ✓' };
}
function smsAutoUnseen() { return (smsD().alog || []).filter(function (e) { return !e.u; }); }
var SMS_ALOG_LABEL = { 'new': 'مصروف جديد', item: 'علّمتها مدفوع', inc: 'دخل', loan: 'سلفة', pay: 'سداد سلفة', sal: 'راتب', skip: 'تجاهلتها', fold: 'ضممتها في البند' };
function smsAutoSheet() {
  var s = smsD(), al = s.alog || [], rows = '';
  for (var i = al.length - 1; i >= 0; i--) {
    var e = al[i], tt = e.t || 'new';
    rows += '<div class="ln"><span><b>' + esc(e.n) + '</b><br><span class="mut">' + (tt === 'new' ? '' : esc(SMS_ALOG_LABEL[tt] || '') + ' • ') + smsFmtDate(e.p.ts) + ' • ' + smsCover({ y: e.y, m: e.m }) + '</span></span><b>' + (smsIgnored(e) ? '' : fm(e.a)) + '</b></div>' +
      '<div class="rw" style="margin:0 0 10px"><button class="bt g" data-sms-undo="' + i + '">تراجع</button></div>';
  }
  al.forEach(function (e) { e.u = 1; });
  save();
  $('shb').innerHTML = '<h3>' + ic('chat') + ' اللي أضفته بنفسي</h3>' +
    (rows ? '<p class="mut">«تراجع» تشيل العملية من الشهر وترجعها لقائمة المراجعة.</p>' + (al.some(function (x) { return x.t === 'fold'; }) ? '<p class="mut">واللي ضممتها في بند: «تراجع» ترجّع البند والعمليات زي ما كانوا.</p>' : '') + rows : '<p class="mut">ما أضفت شي بنفسي لين الحين.</p>') +
    '<div class="rw"><button class="bt g" id="smalx">تمام</button></div>';
  openSh();
  $('smalx').onclick = function () { closeSh(); render(); };
}

/* ============================== month banner ============================== */
function smsBanner(h) {
  var n = smsPend().length, u = smsAutoUnseen(), top = '', mid = '';
  if (u.length) {
    var ad = u.filter(function (e) { return !smsIgnored(e); }), ig = u.length - ad.length;
    var plain = !ig && ad.every(function (e) { return !e.t || e.t === 'new' || e.t === 'item'; });
    var title = plain ? 'أضفت ' + (ad.length === 1 ? 'عملية وحدة' : ad.length + ' ' + smsOpsWord(ad.length)) + ' من رسائل البنك بنفسي' : 'سوّيت بنفسي: ' + smsDoneParts(ad.length, ig);
    var sub = plain ? 'المجموع ' + fm(u.reduce(function (t, e) { return t + e.a; }, 0)) + '. تقدرين تتراجعين عن أي وحدة وترجع لقائمة المراجعة.' : 'تقدرين تتراجعين عن أي وحدة وترجع لقائمة المراجعة.';
    top = '<div class="card" style="border-inline-start:4px solid var(--ac)"><b>' + ic('chat') + ' ' + title + '</b><div class="mut" style="margin-top:4px">' + sub + '</div><div class="rw"><button class="bt" data-sms-al="open">عرضها</button><button class="bt g" data-sms-al="ok">تمام</button></div></div>';
  }
  if (n) {
    mid = '<div class="card" style="border-inline-start:4px solid var(--ac2)"><b>' + ic('chat') + ' ' + (n === 1 ? 'عملية وحدة' : n + ' ' + smsOpsWord(n)) + ' من رسائل البنك تنتظر مراجعتك</b><div class="mut" style="margin-top:4px">ما تنضاف لأي شهر إلا بعد ما توافقين عليها.</div><div class="rw"><button class="bt" data-sms-rev="1">مراجعتها</button></div></div>';
  }
  return top + mid + smsFoldCard() + h;
}

/* ---- the same bill counted twice (1.16.3) ----
   Before 1.16.3 a bank message with the name of an open item («STC») was added as one more paid line next to it. The month then counted the item (open) and the lines (paid).
   On the month she looks at (an open month), the lines made from messages that have an open item with their name are offered for folding into it: the item becomes
   paid with their sum and the lines go. The entry is in the list she can undo from. */
function smsFoldView() {
  var y = fxSY(), Y = D.yrs[y], d = Y && Y.m[M];
  if (!Y || !d || fxLocked(y, M)) return [];
  return smsFoldFind(d, Y.items, { y: y, m: M });
}
function smsFoldCard() {
  var g = smsFoldView(), one = g.length === 1;
  if (!g.length) return '';
  return '<div class="card" id="smfoldc" style="border-inline-start:4px solid var(--ac2)"><b>' + ic('warn') + ' ' +
    (one ? '«' + esc(g[0].n) + '» ينحسب مرتين: مرة كبند مفتوح ومرة كعمليات من رسائل البنك' : g.length + ' بنود تنحسب مرتين: مرة كبنود مفتوحة ومرة كعمليات من رسائل البنك') + '</b>' +
    '<div class="mut" style="margin-top:4px">' + (one ? 'ضمّها في البند ينحسب مرة وحدة (' + fm(g[0].sum) + ').' : 'ضمّها في البنود ينحسب كل بند مرة وحدة.') + '</div>' +
    '<div class="rw"><button class="bt" data-sms-fold="1">' + (one ? 'ضمّها في البند' : 'ضمّها في البنود') + '</button></div></div>';
}
function smsFoldSheet() {
  var g = smsFoldView(), snap, rows;
  if (!g.length) { closeSh(); render(); return; }
  snap = JSON.parse(JSON.stringify(g));
  rows = g.map(function (x) {
    return '<div class="ln"><span><b>' + esc(x.n) + '</b> <span class="mut">' + x.lines.map(function (l) { return fm(l.a); }).join(' + ') + ' (بدل ' + fm(x.own) + ')</span></span><b>' + fm(x.sum) + '</b></div>';
  }).join('');
  $('shb').innerHTML = '<h3>' + ic('link') + ' ضمّ العمليات في ' + (g.length === 1 ? 'البند' : 'البنود') + '</h3>' +
    '<p class="mut">هذي العمليات جات من رسائل البنك، وهي نفس الدفعة اللي في ' + (g.length === 1 ? 'البند' : 'البنود') + ' المفتوح. الضمّ يعلّم ' + (g.length === 1 ? 'البند' : 'كل بند') + ' مدفوع بمجموع عملياته ويشيلها من الشهر، فتنحسب مرة وحدة. وتقدرين تتراجعين من «اللي أضفته بنفسي» في الإعدادات.</p>' + rows +
    '<div class="rw"><button class="bt" id="smfgo">ضمّها</button><button class="bt g" id="smfno">رجوع</button></div>';
  openSh();
  $('smfno').onclick = closeSh;
  $('smfgo').onclick = function () {
    var r = smsFoldDo(snap);
    if (r.ok) save();
    closeSh(); render();
    fxToast(r.msg);
  };
}
/* snap = what the sheet showed her. Nothing is changed unless the month still holds exactly those lines and those items (one change anywhere and nothing is folded). */
function smsFoldDo(snap) {
  var y = fxSY(), Y = D.yrs[y], b = { y: y, m: M }, d = Y && Y.m[M], now, s = smsD(), entries = [], nl = 0;
  if (!d || fxLocked(y, M)) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أضم فيه.' };
  now = smsFoldFind(d, Y.items, b);
  if (!snap.length || snap.some(function (g) {
    var h = now.filter(function (z) { return String(z.id) === String(g.id); })[0];
    return !h || h.own !== g.own || h.lines.length !== g.lines.length || h.lines.some(function (l, i) { return l.ix !== g.lines[i].ix || l.n !== g.lines[i].n || l.a !== g.lines[i].a; });
  })) return { ok: false, msg: 'تغيّرت العمليات بعد ما فتحتي الشاشة. افتحيها من جديد.' };
  snap.forEach(function (g) {
    var old = Array.isArray(d.v[g.id]) ? d.v[g.id].slice() : null, au = d.au && d.au[g.id] ? 1 : 0, rows = g.lines.map(function (l) { return { ix: l.ix, row: d.x[l.ix].slice() }; }), cell = [g.sum, 1, old ? old[2] || 0 : 0], e;
    d.v[g.id] = cell;
    if (d.au) delete d.au[g.id];
    g.lines.slice().sort(function (a, c) { return c.ix - a.ix; }).forEach(function (l) { d.x.splice(l.ix, 1); });
    e = { p: { h: 'fold' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now(), amt: g.sum, kind: 'out', sub: 'bill' }, y: y, m: M, n: g.n, a: g.sum, k: 'ضم عمليات', at: Date.now(), u: 1, t: 'fold',
      r: { cells: [{ y: y, m: M, id: g.id, was: old, au: au, now: cell.slice() }], lines: rows, setl: smsSetlSet(b, g.id, g.sum) } };
    entries.push(e);
    nl += g.lines.length;
  });
  s.alog = (s.alog || []).concat(entries).slice(-SMS_AUTO_KEEP);
  return { ok: true, msg: 'ضممت ' + nl + ' ' + smsOpsWord(nl) + ' في ' + (snap.length === 1 ? '«' + snap[0].n + '» (' + fm(snap[0].sum) + ')' : smsCountOf(snap.length, smsRowWord)) + ' ✓' };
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
  return '<label>ربطه برسائل البنك (اختياري)</label><input id="p9" list="p9l" value="' + esc(p.sn || '') + '" placeholder="اسم المرسل مثل Tamara أو اسم بنكك" autocomplete="off"><datalist id="p9l">' +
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
/* ---- one message, several payments (1.16.1): what a message could cover when it pays more than one thing at once ---- */
var SMS_MULTI_MAX = 60;
var SMS_PAY_PFX = 'سداد دين: ';   /* the name of the line a repayment of a loan adds to the month */
/* the unpaid instalments of the plans the message matches (open months only, from 3 months back to 2 years ahead, one per plan per month, oldest first), then the unpaid items
   of the message's month that have an amount. A row: { key: 'p:<y>:<m>:<planId>' or 'i:<id>', t: 'p' | 'i', a: the amount, g: the provider ('' for an item), n: its name, y, m }. */
function smsMultiRows(p, b, links) {
  var out = [], items = [];
  if (!b || !p || p.kind !== 'out') return out;
  if (!D.yrs[b.y] || fxLocked(b.y, b.m)) return out;   /* a message of a closed month adds a new paid expense, is marked as recorded, or is ignored; it never ticks instalments of other months */
  (D.plans || []).forEach(function (pl) {
    if (!smsPlanHit(pl, p)) return;
    for (var k = -3; k <= 24; k++) {
      var sb = smsShift(b, k), Y = D.yrs[sb.y];
      if (!Y || fxLocked(sb.y, sb.m)) continue;
      Y.m[sb.m].x.some(function (q) {
        if (q[6] != pl.id || q[2]) return false;
        if (smsNum(+q[1]) && +q[1] > 0) out.push({ key: 'p:' + sb.y + ':' + sb.m + ':' + pl.id, t: 'p', a: +q[1], g: String(pl.prov || ''), n: pl.what + (q[7] ? ' ' + q[7] : ''), y: sb.y, m: sb.m });
        return true;
      });
    }
  });
  out.sort(function (x, z) { return (x.y * 12 + x.m) - (z.y * 12 + z.m); });
  (links || []).forEach(function (l) { if (+l.a > 0) items.push({ key: 'i:' + l.id, t: 'i', a: +l.a, g: '', n: l.n, y: b.y, m: b.m }); });
  return out.concat(items).slice(0, SMS_MULTI_MAX);
}
/* when no single instalment has the amount of the message but two or more of them add up to it: those rows (the fewest, then the earliest), else null */
function smsMultiPick(p, cands, rows) {
  if (!Array.isArray(rows) || !smsNum(p.amt) || !(p.amt > 0)) return null;
  if (p.cur !== 'SAR') return null;   /* the rows are riyals, the amount of a message in another currency cannot be compared with them */
  if ((cands || []).some(function (c) { return Math.abs(c.a - p.amt) < 0.01; })) return null;
  var ins = rows.filter(function (r) { return r.t === 'p'; }), at = smsPickSum(ins, p.amt, 2);
  return at ? at.map(function (k) { return ins[k]; }) : null;
}
/* is there already a paid entry with this amount in that period? (her own sheet data may include the same purchase) */
function smsDupOf(p, b, Y) {
  if (!Y || !(p.amt > 0) || p.cur !== 'SAR' || p.kind !== 'out') return null;
  var d = Y.m[b.m], r = null, a = p.amt;
  d.x.forEach(function (q) { if (!r && q[2] && Math.abs(Math.abs(q[1]) - a) < 0.01) r = q[0]; });
  Y.items.forEach(function (it) {
    var e = d.v[it.id];
    if (!r && e && e[1] && smsPaidAmts(d, Y.items, it, b).some(function (x) { return Math.abs(x - a) < 0.01; })) r = it.n;   /* 1.16.2: the item alone, or with what is linked under it */
  });
  return r;
}

/* ============================== review sheet ============================== */
function smsLinkable(b, Y) {
  var d = Y.m[b.m], out = [];
  Y.items.forEach(function (it) {
    if (String(it.id).indexOf('ev_') === 0) return;
    if (it.rt != null && fxK(b.y, b.m) >= it.rt) return;
    var e = d.v[it.id] || [0, 0], row, sm;
    if (e[1]) return;
    row = { id: it.id, n: it.n, a: e[0] || 0 };
    sm = smsItemSum(row.a, smsKidsIn(d, Y.items, it.id, b), false);
    if (sm.open > 0.004) { row.open = sm.open; row.t = sm.left; }   /* 1.16.2: items and lines are linked under it: t = the item with what is open under it, the total the month shows */
    out.push(row);
  });
  return out;
}
/* 1.16.3: the item with the name of the message is the choice. Open: tick it. Paid with this amount: it is the same payment. Paid with another amount: the message goes on top of it (when
   messages made it paid) or sets it (when she ticked it herself): t 'a', add = which one. Never in a closed month. */
function smsNameSug(p, links, b) {
  var Y = D.yrs[b.y], d = Y && Y.m[b.m], nm, f, cell, why;
  if (!d || fxLocked(b.y, b.m)) return null;
  nm = smsNameItem(p, d, Y.items, b);
  if (!nm) return null;
  why = 'نفس اسم بند «' + nm.n + '»';
  if (!nm.paid) {
    f = links.filter(function (l) { return String(l.id) === String(nm.id); })[0];
    return f ? { t: 'i', id: f.id, why: why } : null;
  }
  cell = d.v[nm.id];
  if (p.cur !== 'SAR' || !(p.amt > 0) || !Array.isArray(cell) || cell[2] || !(+cell[0] > 0)) return null;
  if (smsPaidAmts(d, Y.items, { id: nm.id }, b).some(function (a) { return Math.abs(a - p.amt) < 0.01; })) return { t: 'd', id: nm.id, why: why + ' وبنفس المبلغ المسجّل: غالباً هذي نفس العملية' };
  return { t: 'a', id: nm.id, add: smsSetlOk(smsD().setl, b, nm.id, cell), why: why };
}
function smsSuggest(p, links, b, cands, mrows) {
  cands = cands || [];
  var mk = smsMultiPick(p, cands, mrows);
  if (mk) {
    var pv = [];
    mk.forEach(function (r) { if (r.g && pv.indexOf(r.g) < 0) pv.push(r.g); });
    return { t: 'm', keys: mk.map(function (r) { return r.key; }), why: 'مبلغ الرسالة يساوي مجموع ' + smsCountOf(mk.length, smsInstWord) + (pv.length ? ' (' + pv.join(' و') + ')' : '') };
  }
  if (cands.length) {
    var pk = cands.filter(function (c) { return Math.abs(c.a - p.amt) < 0.01; })[0] || cands[0];
    return { t: 'p', key: pk.key, why: 'يشبه قسط «' + pk.pl.what + '» (' + pk.pl.prov + ') ' + pk.n + (pk.same ? '' : ' من ' + smsCover(pk)) + (Math.abs(pk.a - p.amt) < 0.01 ? '' : ' • المبلغ يختلف عن القسط (' + fm(pk.a) + ')') };
  }
  var hits = (D.plans || []).filter(function (pl) { return smsPlanHit(pl, p); });
  if (hits.length) return { t: 'x', c: 0, g: 'inst', name: hits[0].prov + ': ' + hits[0].what, why: 'يشبه قسط «' + hits[0].what + '» بس ما لقيت دفعة غير مدفوعة قريبة من هالتاريخ، فتنسجل كمصروف جديد' };
  var mp = smsD().map[smsKey(p.mer)];
  if (mp && mp.t === 'i') { var f = links.filter(function (l) { return l.id == mp.id; })[0]; if (f) return { t: 'i', id: f.id, why: 'نفس اختيارك السابق لهذا التاجر' }; }
  var nsg = smsNameSug(p, links, b);
  if (nsg) return nsg;
  if (mp && mp.t === 'x') return { t: 'x', c: mp.c, g: mp.g, why: 'نفس تصنيفك السابق لهذا التاجر' };
  var am = links.filter(function (l) { return (l.a > 0 && Math.abs(l.a - p.amt) < 0.01) || (l.t > 0 && Math.abs(l.t - p.amt) < 0.01); });
  if (am.length === 1) return { t: 'i', id: am[0].id, why: 'نفس مبلغ بند «' + am[0].n + '»' + (am[0].a > 0 && Math.abs(am[0].a - p.amt) < 0.01 ? '' : ' مع المرتبط تحته') };
  var g = smsGroupGuess(p.mer, p.sub), sgp = g[1] === 'other' ? smsSenderGroup(p.src) : '';
  if (sgp) g = [sgp === 'give' ? 1 : 0, sgp];
  return { t: 'x', c: g[0], g: g[1], why: sgp ? 'حسب المرسل «' + p.src + '»' : '' };
}
/* the one place that writes a confirmed suggestion into a month.
   o = {v:'new'|'i:<id>'|'p:<y>:<m>:<planId>'|'inc'|'loan'|'pay'|'sal'|'skip', name, amt, c, g, learn, auto, who, carry, setSal}.
   Returns {ok, msg, t, n, r}: t = what it did, n = the name to show, r = what undo needs (only for the types that need it). */
function smsNote(p, auto) { return 'رسالة بنك ' + smsFmtDate(p.ts).slice(0, 10) + (p.card ? ' • ' + p.card : '') + (auto ? ' • تلقائي' : ''); }
function smsRound(v) { return Math.round(v * 100) / 100; }
/* what was ticked together with an item, for a message: one or two by name, more by their number («3 بنود») */
function smsKidNames(names) { return names.length <= 2 ? names.map(function (n) { return '«' + n + '»'; }).join(' و') : smsCountOf(names.length, smsRowWord); }
function smsApply(p, o) {
  var b = smsBlock(p.ts), Y = D.yrs[b.y];
  if (!Y) return { ok: false, msg: 'هذي السنة مو في التطبيق، تجاهليها.' };
  var lockd = fxLocked(b.y, b.m), d = Y.m[b.m], key = smsKey(p.mer), mp = smsD().map, v = o.v || 'new', learn = o.learn !== false;
  var note = smsNote(p, o.auto);
  if (v === 'skip') return { ok: true, msg: 'تم التجاهل', t: 'skip', n: SMS_LABEL[p.sub] || 'رسالة' };
  if (v === 'sal') {
    if (!o.setSal) return { ok: true, msg: 'تم التجاهل: الراتب موجود أصلاً', t: 'sal', n: 'راتب' };
    if (lockd) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أغيّر راتبه.' };
    if (!(o.amt > 0)) return { ok: false, msg: 'المبلغ بالريال مطلوب' };
    var was = d.sal != null ? d.sal : null;
    if (Math.abs(o.amt - smsSalDef(b, Y)) < 0.005) delete d.sal; else d.sal = o.amt;
    return { ok: true, msg: 'غيّرت راتب ' + covName(b.m) + ' إلى ' + fm(o.amt) + ' ✓', t: 'sal', n: 'راتب', r: { set: true, was: was, now: o.amt } };
  }
  if (v === 'loan') {
    if (!(o.amt > 0)) return { ok: false, msg: 'المبلغ بالريال مطلوب' };
    if (typeof DB === 'undefined') return { ok: false, msg: 'صفحة الديون ما اشتغلت، جرّبي بعد ما تعيدين فتح التطبيق' };
    var who = String(o.who || o.name || p.mer || '').trim().slice(0, 60) || '—';
    var debt = { id: 'd' + Date.now() + Math.floor(Math.random() * 1000), dir: 'owe', who: who, what: 'سلفة', why: '', amt: o.amt, date: smsIso(p.ts), pays: [] };
    if (o.nx) debt.nx = 1;   /* 1.20.0: counts in the pay period after its date */
    D.debts = Array.isArray(D.debts) ? D.debts : [];
    D.debts.push(debt);
    var cn = DB.apply(debt, true, D.pay);
    return { ok: true, msg: 'سجّلت سلفة من ' + who + (cn === 'on' ? ' وانحسبت في متبقي ' + smsCover(o.nx ? smsShift(b, 1) : b) : ' (فترتها مقفلة فما تنحسب في المتبقي)') + ' ✓', t: 'loan', n: who, r: { did: debt.id } };
  }
  if (v === 'pay') {
    if (!(o.amt > 0)) return { ok: false, msg: 'المبلغ بالريال مطلوب' };
    var who2 = String(o.who || o.name || '').trim(), ds = smsOweOf(who2), tot = smsRound(ds.reduce(function (t, x) { return t + DB.left(x); }, 0));
    if (!ds.length) return { ok: false, msg: 'ما لقيت سلفة مفتوحة باسم «' + who2 + '» في الديون والسلف' };
    if (o.amt > tot + 0.01) return { ok: false, msg: 'المبلغ أكبر من المتبقي من سلفة «' + who2 + '» (' + fm(tot) + ')' };
    var left = o.amt, applied = [];
    ds.forEach(function (x) {
      if (left < 0.005) return;
      var a = smsRound(Math.min(DB.left(x), left));
      if (!(a > 0)) return;
      if (!x.id) x.id = 'd' + Date.now() + Math.floor(Math.random() * 1000);
      x.pays = Array.isArray(x.pays) ? x.pays : [];
      x.pays.push({ d: smsIso(p.ts), a: a });
      applied.push({ did: String(x.id), a: a, d: smsIso(p.ts) });
      left = smsRound(left - a);
    });
    var rn = 'سداد دين: ' + ds[0].who;
    d.x.push([rn, o.amt, 1, 0, note, '', '', '', 'debt', 0, '', 0]);
    return { ok: true, msg: 'سجّلت سداد ' + fm(o.amt) + ' لـ' + ds[0].who + ' ✓', t: 'pay', n: rn, r: { pays: applied } };
  }
  if (p.kind !== 'out') {
    if (v === 'inc' && o.nx) {   /* 1.20.0: extra income that counts in the next pay period */
      var nb = smsShift(b, 1), NY = D.yrs[nb.y], nd = NY && NY.m[nb.m];
      if (!nd) return { ok: false, msg: 'الفترة اللي بعدها (' + smsCover(nb) + ') مو في التطبيق.' };
      if (fxLocked(nb.y, nb.m)) return { ok: false, msg: 'الفترة اللي بعدها (' + smsCover(nb) + ') مقفلة.' };
      nd.inc = nd.inc || []; nd.inc.push([o.name, o.amt]);
      return { ok: true, msg: 'انضاف الدخل لـ' + smsCover(nb) + ' ✓', t: 'inc', n: o.name, b: nb };
    }
    if (v === 'inc' && !lockd) { d.inc = d.inc || []; d.inc.push([o.name, o.amt]); return { ok: true, msg: 'انضاف الدخل ✓', t: 'inc', n: o.name }; }
    return { ok: true, msg: 'تم التجاهل', t: 'skip', n: SMS_LABEL[p.sub] || 'رسالة' };
  }
  /* 1.16.1: «مسجّلة أصلاً»: the message is the same payment as a line or an item that is already paid in the month. Nothing changes; the message just stops waiting. */
  if (v.indexOf('d:') === 0) {
    var dw = v.slice(2, 4), dr = v.slice(4), dn = null, de, dit;
    if (dw === 'x:' && /^\d+$/.test(dr)) { de = d.x[+dr]; if (Array.isArray(de) && de[2] && Math.abs(Math.abs(+de[1]) - o.amt) < 0.01) dn = String(de[0]); }
    else if (dw === 'i:') { dit = Y.items.filter(function (z) { return String(z.id) === dr; })[0]; de = dit ? d.v[dit.id] : null; if (de && de[1] && smsPaidAmts(d, Y.items, dit, b).some(function (x) { return Math.abs(x - o.amt) < 0.01; })) dn = String(dit.n); }
    if (dn === null) return { ok: false, msg: 'العملية المسجّلة ما عادت موجودة أو تغيّر مبلغها' };
    return { ok: true, msg: 'ربطتها بـ«' + dn + '» (مسجّلة أصلاً، ما انحسبت مرة ثانية) ✓', t: 'same', n: dn };
  }
  /* 1.16.1: one message that pays several instalments / items at once. o.parts = the keys of the rows (smsMultiRows); their amounts must add up to the message to the halala.
     Everything is checked before anything is changed. */
  if (v === 'multi') {
    var ks = Array.isArray(o.parts) ? o.parts : [], seenK = {}, prs = [], bad = '', sum2, picked = {};
    if (lockd) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أعلّم أقساط أو بنود برسالة منه.' };
    if (!ks.length || ks.length > SMS_MULTI_MAX) return { ok: false, msg: 'يلزم اختيار قسط أو بند واحد على الأقل' };
    ks.forEach(function (k) {
      if (bad) return;
      if (typeof k !== 'string' || seenK[k]) { bad = 'نفس الدفعة انحطت مرتين'; return; }
      seenK[k] = 1;
      var sq = k.split(':');
      if (sq[0] === 'p') {
        var yy = +sq[1], mm = +sq[2], pid2 = sq.slice(3).join(':'), YY2 = D.yrs[yy];
        var qq = YY2 && mm >= 1 && mm <= 12 && !fxLocked(yy, mm) ? YY2.m[mm].x.filter(function (e) { return e[6] == pid2 && !e[2]; })[0] : null;
        if (!qq || !(+qq[1] > 0)) { bad = 'دفعة قسط ما عادت موجودة أو شهرها مقفل'; return; }
        prs.push({ q: qq, a: +qq[1], n: String(qq[0]) });
      } else if (sq[0] === 'i') {
        var iid = k.slice(2), ln = smsLinkable(b, Y).filter(function (l) { return String(l.id) === iid; })[0], itz = Y.items.filter(function (z) { return String(z.id) === iid; })[0];
        if (!ln || !(+ln.a > 0)) { bad = 'بند ما عاد موجود أو صار مدفوع'; return; }
        prs.push({ id: ln.id, a: +ln.a, n: String(ln.n), pa: itz && itz.pa != null ? String(itz.pa) : '' });
      } else bad = 'ما فهمت وحدة من الدفعات';
    });
    if (bad) return { ok: false, msg: bad };
    sum2 = smsRound(prs.reduce(function (t, r) { return t + r.a; }, 0));
    if (Math.abs(sum2 - o.amt) > 0.01) return { ok: false, msg: 'مجموع المحدد (' + fm(sum2) + ') ما يطابق مبلغ الرسالة (' + fm(o.amt) + ')' };
    prs.forEach(function (r) { if (!r.q) picked[String(r.id)] = 1; });
    prs.forEach(function (r) {
      if (r.q) { r.q[2] = 1; r.q[4] = r.q[4] ? r.q[4] + ' • ' + note : note; }
      else { var oc = d.v[r.id] || [0, 0]; d.v[r.id] = [r.a, 1, oc[2] || ((r.pa && picked[r.pa]) ? 1 : 0)]; if (d.au) delete d.au[r.id]; }
    });
    var allP = prs.every(function (r) { return !!r.q; }), w2 = allP ? smsInstWord : smsRowWord, nn = prs.length;
    return { ok: true, msg: 'علّمت ' + smsCountOf(nn, w2) + (nn === 2 ? ' مدفوعين' : ' مدفوعة') + ' (المجموع ' + fm(sum2) + ') ✓', t: 'multi', n: prs[0].n };
  }
  if (v.indexOf('p:') === 0) {
    var seg = v.split(':'), py = +seg[1], pm = +seg[2], pid = seg.slice(3).join(':');
    var PY = D.yrs[py], q = PY && !fxLocked(py, pm) ? PY.m[pm].x.filter(function (e) { return e[6] == pid && !e[2]; })[0] : null;
    if (!q) return { ok: false, msg: 'دفعة القسط ما عادت موجودة أو شهرها مقفل' };
    q[2] = 1; q[1] = o.amt; q[4] = q[4] ? q[4] + ' • ' + note : note;
    return { ok: true, msg: 'تم تعليم قسط «' + q[0] + '» مدفوع ✓', t: 'plan', n: q[0] };
  }
  /* 1.16.3: one more message on an item that is already paid: added to what the messages made it, or (she ticked it herself) set to what the bank took */
  if (v.indexOf('a:') === 0) {
    var aid = v.slice(2), ait = Y.items.filter(function (z) { return String(z.id) === aid; })[0], aold = ait ? d.v[ait.id] : null;
    if (lockd) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أغيّر مبلغ بند فيه.' };
    if (!ait || !smsItemOk(ait, b)) return { ok: false, msg: 'البند ما عاد موجود' };
    if (!Array.isArray(aold) || !aold[1] || aold[2] || !(+aold[0] > 0)) return { ok: false, msg: 'البند ما عاد مدفوع بنفسه، افتحي الرسالة من جديد' };
    if (!(o.amt > 0)) return { ok: false, msg: 'المبلغ بالريال مطلوب' };
    var aadd = smsSetlOk(smsSetl(), b, ait.id, aold), anew = smsPaidTarget(aold, aadd, o.amt);
    var acell = { y: b.y, m: b.m, id: ait.id, was: aold.slice(), au: d.au && d.au[ait.id] ? 1 : 0 };
    d.v[ait.id] = [anew, 1, aold[2] || 0];
    if (d.au) delete d.au[ait.id];
    acell.now = d.v[ait.id].slice();
    return { ok: true, msg: aadd ? 'زدت ' + fm(o.amt) + ' على «' + ait.n + '» (صار ' + fm(anew) + ') ✓' : 'عدّلت «' + ait.n + '» إلى ' + fm(anew) + ' (كان ' + fm(aold[0]) + ') ✓', t: 'adj', n: ait.n, r: { cells: [acell], setl: smsSetlSet(b, ait.id, anew) } };
  }
  if (v.indexOf('i:') === 0 && lockd) return { ok: false, msg: 'هذا الشهر مقفل، ما أقدر أعلّم بنداً فيه مدفوع.' };
  if (v.indexOf('i:') === 0) {
    var id = v.slice(2), it = Y.items.filter(function (z) { return String(z.id) === id; })[0];
    if (!it) return { ok: false, msg: 'البند ما عاد موجود' };
    var old = d.v[id] || [0, 0];
    var cells = [{ y: b.y, m: b.m, id: it.id, was: d.v[id] ? d.v[id].slice() : null, au: d.au && d.au[id] ? 1 : 0 }];
    /* 1.16.2: items and lines linked under it. When the message reaches what is open under the item (smsKidsMode) it pays the whole: the item gets what is left of the amount and what is
       open under it is ticked together with it, exactly as when she ticks the item in the month. Otherwise the item is paid alone and what is linked under it stays as it is. */
    var kopen = old[1] ? [] : smsKidsIn(d, Y.items, it.id, b).filter(function (k) { return !k.paid; }), ksum = smsItemSum(0, kopen, false).open, own = o.amt, kcells = [], kxs = [], knames = [];
    if (kopen.length && smsKidsMode(+old[0] || 0, ksum, o.amt) === 'with') {
      own = Math.max(0, smsRound(o.amt - ksum));
      kopen.forEach(function (k) {
        if (k.k === 'i') {
          var kc0 = d.v[k.ref], kw = { y: b.y, m: b.m, id: k.ref, was: kc0.slice(), au: d.au && d.au[k.ref] ? 1 : 0 };
          d.v[k.ref] = [kc0[0], 1, 1];
          kw.now = d.v[k.ref].slice();
          kcells.push(kw);
        } else {
          var kq = d.x[k.ref];
          kq[2] = 1; kq[11] = 1;
          kxs.push({ y: b.y, m: b.m, n: String(kq[0]), a: +kq[1], p: String(kq[10]) });
        }
        knames.push(String(k.n));
      });
    }
    d.v[id] = [own, 1, old[2] || 0];
    if (d.au) delete d.au[id];
    cells[0].now = d.v[id].slice();
    /* an overpayment she chose to carry: the same item of the next months (unpaid, in open months) is reduced by it */
    var rest = o.carry > 0 ? smsRound(o.carry) : 0, cur = b, moved = 0;
    for (var n = 0; n < 6 && rest > 0.004; n++) {
      cur = smsShift(cur, 1);
      var YY = D.yrs[cur.y];
      if (!YY || fxLocked(cur.y, cur.m)) break;
      var dd = YY.m[cur.m], cell = dd.v[id];
      if (!cell || cell[1]) break;
      var cut = smsRound(Math.min(+cell[0] || 0, rest));
      if (!(cut > 0)) continue;
      cells.push({ y: cur.y, m: cur.m, id: it.id, was: cell.slice(), au: dd.au && dd.au[id] ? 1 : 0 });
      dd.v[id] = [smsRound((+cell[0] || 0) - cut), 0, cell[2] || 0];
      if (dd.au) delete dd.au[id];
      cells[cells.length - 1].now = dd.v[id].slice();
      rest = smsRound(rest - cut); moved = smsRound(moved + cut);
    }
    if (learn && key) mp[key] = { t: 'i', id: it.id };
    var rr = { cells: cells };
    if (d.v[id][0] > 0) rr.setl = smsSetlSet(b, it.id, d.v[id][0]);   /* 1.16.3: the amount messages made this item (a next message goes on top of it) */
    if (kcells.length) rr.kids = kcells;
    if (kxs.length) rr.xs = kxs;
    return { ok: true, msg: 'تم تعليم «' + it.n + '» مدفوع ✓' + (knames.length ? ' وعلّمت معه ' + smsKidNames(knames) : '') + (moved ? ' وانقص ' + fm(moved) + ' من الأشهر الجاية' : ''), t: 'item', n: it.n, r: rr };
  }
  /* 1.17.0: a new line can go under an item («يدخل ضمن بند»): the month shows it with the item and the item's total grows by it. The item is looked up again here: a month that is
     closed, or an item that is gone or already sits under another item, never gets a line under it. */
  var pn = null;
  if (!lockd && o.pa != null && o.pa !== '') {
    pn = smsParentOf(d, Y.items, b, o.pa);
    if (!pn) return { ok: false, msg: 'البند اللي اخترتي ما عاد موجود، اختاري غيره أو «بدون»' };
  }
  d.x.push([o.name, o.amt, 1, o.c, note, '', '', '', o.g, 0, pn ? String(pn.id) : '', 0]);
  if (learn && key) mp[key] = { t: 'x', c: o.c, g: o.g };
  return { ok: true, msg: 'انضاف «' + o.name + '» كمصروف مدفوع' + (pn ? ' تحت «' + pn.n + '»' : '') + ' ✓', t: 'new', n: o.name };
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
/* ============================== links: make, change, and apply to the messages that already wait ============================== */
var SMS_WHY = {
  ask: 'اخترتي إني أسألك كل مرة',
  diff: 'المبلغ يختلف عن راتب هذا الشهر في التطبيق',
  over: 'المبلغ أكبر من مبلغ البند، والزيادة تنتظر قرارك (تنقص من الشهر الجاي أو لا)',
  kids: 'المبلغ ما يطابق البند لحاله ولا مع البنود المرتبطة تحته',
  paid: 'البند مدفوع أصلاً هذا الشهر',
  noitem: 'البند ما عاد موجود أو ما له مبلغ في هذا الشهر',
  noparent: 'البند اللي ربطتي الرسالة تحته ما عاد موجود في هذا الشهر',
  owe: 'ما فيه سلفة مفتوحة بهالاسم تكفي المبلغ',
  lock: 'الشهر مقفل',
  dup: 'نفس المبلغ مدفوع قبل في هذا الشهر',
  dp: 'وصلت من مرسلين، ممكن تكون نفس العملية',
  cur: 'العملة مو ريال',
  noyr: 'السنة هذي مو في التطبيق'
};
/* the reason a linked message waits, in words */
function smsWhy(code) { return code === 'amt' ? 'المبلغ أكبر من ' + fm(SMS_AUTO_MAX) + ' ريال أو غير صحيح' : (SMS_WHY[code] || code); }
var SMS_ACT_LABEL = { skip: 'تجاهل', sal: 'راتب (ما ينضاف)', inc: 'دخل إضافي', loan: 'سلفة', item: 'بند', 'new': 'مصروف', pay: 'سداد سلفة' };
/* what a link does, in words */
function smsLinkLabel(L) {
  var a = SMS_ACT_LABEL[L.a] || L.a;
  if (L.a === 'item') a = 'يعلّم «' + (L.itn || '') + '» مدفوع';
  else if (L.a === 'loan' || L.a === 'pay') a += ' ' + (L.who || '');
  else if ((L.a === 'inc' || L.a === 'new') && L.nm) a += ': ' + L.nm;
  if (L.nx) a += ' (تنحسب في الفترة اللي بعدها)';
  if (L.a === 'new' && L.pa !== undefined) a += L.pan ? ' ضمن «' + L.pan + '»' : ' ضمن بند';   /* 1.17.0 */
  return a;
}
function smsLinkWhat(L) { return (L.w ? L.w : (SMS_LABEL[L.sub] || L.sub)) + ' • ' + L.src; }
/* the word that tells one kind of message from the others: the name of the shop or the person; a bill without a name falls back to the biller (STC) */
function smsLinkWord(p) {
  var w = smsWn(p.mer);
  if (w) return w;
  return p.sub === 'bill' ? smsBillWord(p.raw) : '';
}
function smsLinkId() { return 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
/* spec = { a, nm, who, it, itn, c, g, ask, w }: the link a choice in the review sheet makes; null when it cannot be saved */
function smsLinkMake(p, spec) {
  var s = smsD(), L = { id: smsLinkId(), k: p.kind, src: smsSrcKey(p.src), sub: p.sub, w: smsWn(spec.w).slice(0, 80), a: spec.a, at: Date.now() };
  if (spec.ask) L.ask = 1;
  if (spec.nx && (spec.a === 'loan' || spec.a === 'inc')) L.nx = 1;
  if (spec.nm) L.nm = String(spec.nm).slice(0, 60);
  if (spec.who) L.who = String(spec.who).slice(0, 60);
  if (spec.it != null && spec.it !== '') { L.it = spec.it; L.itn = String(spec.itn || '').slice(0, 60); }
  if (spec.c != null) L.c = spec.c;
  if (spec.g) L.g = spec.g;
  if (spec.a === 'new' && spec.pa != null && spec.pa !== '') { L.pa = String(spec.pa).slice(0, 60); L.pan = String(spec.pan || '').slice(0, 60); }   /* 1.17.0: the item the line goes under */
  if (!smsLinkOk(L)) return null;
  s.links = (Array.isArray(s.links) ? s.links : []).filter(function (x) { return !(x.k === L.k && x.src === L.src && x.w === L.w && (x.w || x.sub === L.sub)); });
  s.links.push(L);
  if (s.links.length > SMS_LINK_MAX) s.links = s.links.slice(-SMS_LINK_MAX);
  return L;
}
/* change what an existing link does (the same messages, another treatment) */
function smsLinkSet(L, spec) {
  var s = smsD(), at = (s.links || []).indexOf(L), N;
  if (at < 0) return false;
  N = { id: L.id, k: L.k, src: L.src, sub: L.sub, w: L.w, at: L.at, a: spec.a };
  if (L.ask) N.ask = 1;
  if (spec.nx && (spec.a === 'loan' || spec.a === 'inc')) N.nx = 1;
  if (spec.nm) N.nm = String(spec.nm).slice(0, 60);
  if (spec.who) N.who = String(spec.who).slice(0, 60);
  if (spec.it != null && spec.it !== '') { N.it = spec.it; N.itn = String(spec.itn || '').slice(0, 60); }
  if (spec.c != null) N.c = spec.c;
  if (spec.g) N.g = spec.g;
  if (spec.a === 'new' && spec.pa != null && spec.pa !== '') { N.pa = String(spec.pa).slice(0, 60); N.pan = String(spec.pan || '').slice(0, 60); }
  if (!smsLinkOk(N)) return false;
  s.links[at] = N;
  return true;
}
function smsLinkDel(id) {
  var s = smsD(), n0 = (s.links || []).length;
  s.links = (s.links || []).filter(function (x) { return x.id !== id; });
  return n0 - s.links.length;
}
/* how many of the waiting messages (not counting the one open now) a link would cover */
function smsLinkCount(draft, exceptHash) {
  return smsPend().filter(function (q) { return q.h !== exceptHash && smsLinkHit(draft, q); }).length;
}
/* a link is applied to the messages that already wait: the ones it may handle without asking are done (oldest first, each one can be undone), the others stay.
   mine = true: she pressed the button herself, so it is not limited by the switch or by when the switch was turned on. */
function smsLinkSweep(L, exceptHash) {
  var s = smsD(), res = { done: 0, held: 0, ign: 0 }, added = [];
  s.pend.filter(function (q) { return q.h !== exceptHash && smsLinkHit(L, q); }).sort(function (a, c) { return a.ts - c.ts; }).forEach(function (q) {
    var plan = smsLinkPlan(L, q, smsLinkEnv(L, q));
    if (!plan.ok) { res.held++; return; }
    var o = smsLinkOpts(L, q, plan), r;
    o.learn = false;
    r = smsApply(q, o);
    if (!r.ok) { res.held++; return; }
    s.pend.splice(s.pend.indexOf(q), 1);
    added.push(smsLogEntry(q, smsBlock(q.ts), o, r, true));
    if (smsIgnored(added[added.length - 1])) res.ign++; else res.done++;
  });
  if (added.length) s.alog = (s.alog || []).concat(added).slice(-SMS_AUTO_KEEP);
  return res;
}
/* every link applied to every message that waits (one tap, for when the switch is off) */
function smsLinksApplyAll() {
  var s = smsD(), res = { done: 0, held: 0, ign: 0 };
  (s.links || []).slice().forEach(function (L) {
    var r = smsLinkSweep(L, '');
    res.done += r.done; res.held += r.held; res.ign += r.ign;
  });
  return res;
}
function smsSkipOwn() {
  var s = smsD(), n0 = s.pend.length;
  s.pend = s.pend.filter(function (q) { return q.kind !== 'own'; });
  return n0 - s.pend.length;
}
function smsLinksSheet() {
  var s = smsD(), ls = s.links || [], rows = '';
  ls.forEach(function (L) {
    rows += '<div class="ln"><span><b>' + esc(smsLinkWhat(L)) + '</b><br><span class="mut">' + esc(smsLinkLabel(L)) + (L.ask ? ' • أسألك كل مرة' : '') + '</span></span><span></span></div>' +
      '<div class="rw" style="margin:0 0 10px"><button class="bt g" data-sms-ldel="' + esc(L.id) + '">فك الربط</button></div>';
  });
  $('shb').innerHTML = '<h3>' + ic('link') + ' روابط الرسائل</h3>' +
    (rows ? '<p class="mut">كل ربط يحدد وش يصير للرسائل اللي توصل مثل رسالته. فكّ الربط ما يغيّر شي مسجّل أصلاً.</p>' + rows : '<p class="mut">ما عندك روابط. من شاشة مراجعة الرسالة علّمي «ربط كل رسالة مثل هذي».</p>') +
    '<div class="rw"><button class="bt g" id="smlx">تمام</button></div>';
  openSh();
  $('smlx').onclick = function () { closeSh(); render(); };
}
/* the people she still owes (one line per person) */
function smsDebtors() {
  var by = {}, out = [];
  (D.debts || []).forEach(function (x) {
    if (!x || typeof x !== 'object' || x.dir !== 'owe' || typeof DB === 'undefined') return;
    var r = DB.left(x), k = smsWho(x.who);
    if (!(r > 0.004) || !k) return;
    if (!by[k]) { by[k] = { who: String(x.who), left: 0 }; out.push(by[k]); }
    by[k].left = smsRound(by[k].left + r);
  });
  return out;
}
function smsReview(i) {
  var P = smsPend();
  if (!P.length) { closeSh(); render(); return; }
  i = Math.max(0, Math.min(i || 0, P.length - 1));
  var stale = document.getElementById('fxt'); if (stale) stale.remove();
  var p = P[i], b = smsBlock(p.ts), Y = D.yrs[b.y], noYear = !Y, lockd = noYear || fxLocked(b.y, b.m);
  var isOwn = p.kind === 'own', isOut = p.kind === 'out';
  var lk = isOwn ? null : smsLinkOf(p), L = lk ? lk.L : null, plan = lk ? lk.plan : null;
  var dupName = isOut && !noYear ? smsDupOf(p, b, Y) : null;
  var paid = isOut && !noYear && p.cur === 'SAR' ? smsPaidMatches(Y.m[b.m], Y.items, p.amt, b) : [], paidBy = {};
  paid.forEach(function (m) { m.v = 'd:' + m.k + ':' + m.ref; paidBy[m.v] = m; });
  var head = '<h3>' + ic('chat') + ' ' + (isOwn ? 'تحويل بين حساباتك' : isOut ? 'عملية من البنك' : 'إيداع من البنك') + ' <small class="mut">(' + (i + 1) + ' من ' + P.length + ')</small></h3>' +
    '<div class="mut" style="line-height:1.8">' + ic('calendar', 's') + ' ' + smsFmtDate(p.ts) + (p.card ? ' • بطاقة ' + esc(p.card) : '') + (p.src ? ' • ' + esc(p.src) : '') + (isOwn ? '' : '<br>تنحسب في <b>' + (noYear ? 'سنة ' + b.y + ' (غير موجودة في التطبيق)' : covName(b.m) + (covYear(b.y, b.m) !== b.y ? ' ' + covYear(b.y, b.m) : '') + ' (راتب ' + payName(b.m) + ')') + '</b>') + '</div>' +
    (lockd && !noYear && !isOwn ? '<div class="mut" style="margin-top:6px">' + ic('lock', 's') + ' هذا الشهر مقفل: ' + (isOut ? 'تنضاف كمصروف مدفوع جديد' + (paid.length ? '' : ' بس') + '، وما تنربط ببند موجود. وما تقدرين تحذفينها بعدين.' + (paid.length ? ' ولو هي مسجّلة عندك اختاري «مسجّلة أصلاً» تحت.' : '') : 'ما ينضاف له دخل. تقدرين تسجّلينها سلفة أو تتجاهلينها.') + '</div>' : '') +
    (noYear ? '<div class="mut" style="margin-top:6px">ما أقدر أضيفها لأن السنة هذي مو في التطبيق. تقدرين تتجاهلينها.</div>' : '') +
    (dupName ? '<div class="mut" style="margin-top:6px">' + ic('warn', 's') + ' عندك «' + esc(dupName) + '» مدفوع بنفس المبلغ في هذا الشهر. لو هي نفس العملية اختاري «مسجّلة أصلاً» تحت، وإلا خلّيها مصروف جديد.</div>' : '') +
    (p.dp ? '<div class="mut" style="margin-top:6px">' + ic('warn', 's') + ' نفس المبلغ ونفس الوقت تقريباً وصلت من «' + esc(p.dp) + '». ممكن هي نفس العملية.</div>' : '') +
    (p.src ? '' : '<label>تاريخ العملية (تعديله لو الرسالة قديمة)</label><input id="sm6" type="date" value="' + smsIso(p.ts) + '" max="' + smsIso(Date.now()) + '">') +
    '<details style="margin-top:8px"><summary class="mut">نص الرسالة</summary><div class="mut" style="white-space:pre-wrap;unicode-bidi:plaintext;margin-top:4px">' + esc(p.raw || '') + '</div></details>';
  var foreign = p.cur !== 'SAR' ? '<div class="mut" style="margin-top:4px">' + ic('warn', 's') + ' العملة ' + esc(p.cur) + ' (' + p.amt + '). اكتبي المبلغ بالريال حسب خصم البنك.</div>' : '';
  var amtVal = p.cur !== 'SAR' ? (p.sa || '') : p.amt;
  var body, nameVal = p.mer || SMS_LABEL[p.sub] || '', links = [], cands = [], mrows = [], mrowBy = {}, sg = null, debtors = smsDebtors(), carryBy = {}, paidIts = [], paidItBy = {}, parents = [], parPre = '';
  if (isOwn) {
    body = '<div class="mut" style="margin-top:8px;line-height:1.8">هذا تحويل بين حساباتك (' + fm(p.amt) + ' ' + esc(p.cur) + '). ما يغيّر فلوسك، فما ينضاف لأي شهر.</div>';
  } else if (isOut) {
    links = lockd ? [] : smsLinkable(b, Y); cands = noYear ? [] : smsPlanCands(p, b);
    paidIts = lockd ? [] : smsPaidItems(Y.m[b.m], Y.items, b);   /* 1.16.3: the items that are paid on their own: one more message can go on top of them */
    paidIts.forEach(function (x) { paidItBy[String(x.id)] = x; });
    parents = lockd ? [] : smsParents(Y.m[b.m], Y.items, b);   /* 1.17.0: the items a new line can go under */
    mrows = noYear ? [] : smsMultiRows(p, b, links); sg = smsSuggest(p, links, b, cands, mrows);
    mrows.forEach(function (r) { mrowBy[r.key] = r; });
    var why = sg.why ? 'اقتراح: ' + sg.why : '';
    if (sg.name) nameVal = sg.name;
    var pre = sg.t === 'p' ? sg.key : sg.t === 'i' ? 'i:' + sg.id : sg.t === 'm' ? 'multi' : sg.t === 'd' && paidBy['d:i:' + sg.id] ? 'd:i:' + sg.id : sg.t === 'a' && paidItBy[String(sg.id)] ? 'a:' + sg.id : 'new', payWho = '';
    if (L && L.a === 'new') { if (L.nm) nameVal = L.nm; if (L.c != null) sg.c = L.c; if (L.g) sg.g = L.g; if (L.pa !== undefined && parents.some(function (x) { return String(x.id) === String(L.pa); })) parPre = String(L.pa); }
    if (p.nm) nameVal = p.nm;
    if (L) {
      if (L.a === 'item' && links.some(function (l) { return String(l.id) === String(L.it); })) pre = 'i:' + L.it;
      else if (L.a === 'item' && paidBy['d:i:' + L.it]) { pre = 'd:i:' + L.it; why = 'مسجّل عندك «' + paidBy[pre].n + '» بنفس المبلغ في هذا الشهر: غالباً هذي نفس العملية'; }
      else if (L.a === 'item' && paidItBy[String(L.it)]) pre = 'a:' + L.it;   /* 1.16.3: the linked item is paid with another amount: this message goes on it */
      else if (L.a === 'pay' && debtors.some(function (x) { return smsWho(x.who) === smsWho(L.who); })) { pre = 'pay'; payWho = L.who; }
      else if (L.a === 'skip') pre = 'skip';
      else if (L.a === 'new') pre = 'new';
    } else if (sg.t !== 'p' && sg.t !== 'm') {
      var dm = smsDebtorFor(p, debtors, smsD().links);
      if (dm && !noYear) { pre = 'pay'; payWho = dm.who; why = 'عليك سلفة لـ«' + dm.who + '» (المتبقي ' + fm(dm.left) + '): غالباً هذا سدادها'; }
    }
    /* the repayment of that person is already in the month with this amount (she entered it from the debts page): the message is most likely the same payment */
    var sameDebt = paid.filter(function (m) { return m.debt && smsSameWho(String(m.n).slice(SMS_PAY_PFX.length), p.mer); })[0];
    if (sameDebt && sg.t !== 'p' && sg.t !== 'm' && (!L || L.a === 'pay')) { pre = sameDebt.v; why = 'مسجّل عندك «' + sameDebt.n + '» بنفس المبلغ في هذا الشهر: غالباً هذي نفس العملية'; }
    links.forEach(function (l) { carryBy[String(l.id)] = l.a; });
    var opts = '<option value="new"' + (pre === 'new' ? ' selected' : '') + '>مصروف جديد (يتسجّل مدفوع)</option>' +
      (cands.length ? '<optgroup label="على قسط (يتعلّم مدفوع)">' + cands.map(function (c) { return '<option value="' + esc(c.key) + '"' + (pre === c.key ? ' selected' : '') + '>' + esc(c.pl.prov + ': ' + c.pl.what) + ' ' + esc(c.n) + (c.same ? '' : ' — ' + smsCover(c)) + ' — ' + fm(c.a) + '</option>'; }).join('') + '</optgroup>' : '') +
      (links.length ? '<optgroup label="على بند موجود (يتعلّم مدفوع)">' + links.map(function (l) { return '<option value="i:' + esc(l.id) + '"' + (pre === 'i:' + l.id ? ' selected' : '') + '>' + esc(l.n) + (l.t > 0 ? ' — ' + fm(l.t) + ' (' + (l.a > 0 ? 'أساسي ' + fm(l.a) + ' + ' : '') + 'مرتبط ' + fm(l.open) + ')' : l.a ? ' — ' + fm(l.a) : '') + '</option>'; }).join('') + '</optgroup>' : '') +
      (paidIts.length ? '<optgroup label="على بند مدفوع (يتغيّر مبلغه)">' + paidIts.map(function (x) { return '<option value="a:' + esc(x.id) + '"' + (pre === 'a:' + x.id ? ' selected' : '') + '>' + esc(x.n) + ' — ' + fm(x.a) + '</option>'; }).join('') + '</optgroup>' : '') +
      (mrows.length >= 2 ? '<option value="multi"' + (pre === 'multi' ? ' selected' : '') + '>أكثر من بند أو قسط (دفعة وحدة)</option>' : '') +
      (paid.length ? '<optgroup label="مسجّلة أصلاً بنفس المبلغ (ما تنحسب مرة ثانية)">' + paid.map(function (m) { return '<option value="' + esc(m.v) + '"' + (pre === m.v ? ' selected' : '') + '>' + esc(m.n) + ' — ' + fm(m.a) + '</option>'; }).join('') + '</optgroup>' : '') +
      (debtors.length ? '<option value="pay"' + (pre === 'pay' ? ' selected' : '') + '>سداد سلفة عليّ (من الديون والسلف)</option>' : '') +
      '<option value="skip"' + (pre === 'skip' ? ' selected' : '') + '>تجاهل (ما تنحسب)</option>';
    body = '<label>الاسم</label><input id="sm1" value="' + esc(nameVal) + '">' +
      '<label>المبلغ (ريال)</label><input id="sm2" type="number" inputmode="decimal" value="' + amtVal + '">' + foreign +
      '<label>تنحسب</label><select id="sm3"' + (noYear ? ' disabled' : '') + '>' + opts + '</select>' +
      '<div id="smpw" style="display:none"><label>سداد لمين؟</label><select id="smwho">' + debtors.map(function (x) { return '<option value="' + esc(x.who) + '"' + (smsWho(x.who) === smsWho(payWho) ? ' selected' : '') + '>' + esc(x.who) + ' — المتبقي ' + fm(x.left) + '</option>'; }).join('') + '</select></div>' +
      '<div id="smcarry" style="display:none;margin-top:8px"><label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" id="smcarryc" style="width:22px;height:22px;min-height:22px;padding:0;margin:0;flex:none;accent-color:var(--ac)"> <span id="smcarryt"></span></label></div>' +
      '<div class="mut" id="smkids" style="display:none;margin-top:6px"></div>' +
      '<div id="smmulti" style="display:none"><div class="mut" id="smmt" style="margin:8px 0 2px"></div>' +
      '<div id="smml" style="max-height:46vh;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch">' + multiHtml() + '</div></div>' +
      '<div id="smnew"><label>النوع</label><select id="sm4">' + CATS.map(function (c, k) { return '<option value="' + k + '"' + (k === (sg.c == null ? 1 : sg.c) ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select>' +
      '<label>المجموعة</label><select id="sm5">' + GR.map(function (g) { return '<option value="' + g[0] + '"' + (g[0] === (sg.g || 'other') ? ' selected' : '') + '>' + g[1] + '</option>'; }).join('') + '</select>' +
      (parents.length ? '<label>يدخل ضمن بند (يُحسب مع تحويله)</label><select id="sm7"><option value="">بدون</option>' + parents.map(function (x) { return '<option value="' + esc(x.id) + '"' + (parPre === String(x.id) ? ' selected' : '') + '>' + esc(x.n) + (x.a > 0 ? ' — ' + fm(x.a) : '') + '</option>'; }).join('') + '</select><div class="mut" id="smpah" style="display:none;margin-top:6px"></div>' : '') + '</div>' +
      '<div class="mut" id="smwhy" style="margin-top:6px">' + esc(why) + '</div>';
  } else {
    var base = noYear ? null : smsSalOf(b, Y), sameSal = base != null && smsNum(p.amt) && Math.abs(p.amt - base) < 1;
    var wantSal = p.sub === 'salary' || sameSal || (!!L && L.a === 'sal'), nearSal = base > 0 && p.amt >= base * 0.5 && p.amt <= base * 2;
    var inPre = L ? (L.a === 'sal' ? (sameSal ? 'sal' : 'salset') : L.a === 'inc' ? (L.nx ? 'incnx' : 'inc') : L.a === 'loan' ? (L.nx ? 'loannx' : 'loan') : 'skip') : (lockd ? 'skip' : wantSal ? 'sal' : 'inc');
    if (lockd && inPre !== 'loan' && inPre !== 'loannx' && inPre !== 'incnx') inPre = 'skip';
    if (L && (L.a === 'loan') && L.who) nameVal = L.who; else if (L && L.a === 'inc' && L.nm) nameVal = L.nm;
    if (p.nm) nameVal = p.nm;
    var io = [];
    if (!lockd) io.push(['inc', 'دخل إضافي لهذي الفترة'], ['sale', 'بيع أصل (دخل إضافي)'], ['incit', 'دخل لبند معين']);
    io.push(['loan', 'سلفة من شخص (تنحسب عليّ)']);
    if (!noYear) io.push(['loannx', 'سلفة من شخص: تنحسب في الفترة اللي بعدها'], ['incnx', 'دخل إضافي للفترة اللي بعدها']);   /* 1.20.0 */
    if (!lockd && (sameSal || p.sub === 'salary' || (L && L.a === 'sal'))) io.push(['sal', 'راتب: موجود أصلاً، ما ينضاف']);
    if (!lockd && !sameSal && (p.sub === 'salary' || (L && L.a === 'sal') || nearSal)) io.push(['salset', 'راتب نزل مختلف: تغيير راتب هذا الشهر']);
    io.push(['skip', 'تجاهل']);
    var itemOpts = noYear ? '' : Y.items.filter(function (z) { return String(z.id).indexOf('ev_') !== 0; }).map(function (z) { return '<option value="' + esc(z.id) + '">' + esc(z.n) + '</option>'; }).join('');
    body = '<label id="sm1l">الوصف</label><input id="sm1" value="' + esc(nameVal) + '" list="smwl" autocomplete="off"><datalist id="smwl">' + debtors.map(function (x) { return '<option value="' + esc(x.who) + '">'; }).join('') + '</datalist>' +
      '<label>المبلغ (ريال)</label><input id="sm2" type="number" inputmode="decimal" value="' + amtVal + '">' + foreign +
      '<label>وش نسوي فيه</label><select id="sm3"' + (noYear ? ' disabled' : '') + '>' + io.map(function (o2) { return '<option value="' + o2[0] + '"' + (o2[0] === inPre ? ' selected' : '') + '>' + o2[1] + '</option>'; }).join('') + '</select>' +
      '<div id="smitw" style="display:none"><label>لأي بند؟</label><select id="smit">' + itemOpts + '</select></div>' +
      '<div class="mut" id="smwhy" style="margin-top:6px">' + (base != null && (wantSal || nearSal) ? 'راتب هذا الشهر في التطبيق ' + fm(base) + (sameSal ? '، ونفس المبلغ اللي نزل.' : '، واللي نزل ' + fm(p.amt) + '.') : '') + '</div>';
  }
  /* the link box: «ربط كل رسالة مثل هذي» */
  var lkBox = '';
  if (!isOwn) {
    if (!p.src) lkBox = '<div class="mut" style="margin-top:10px">الربط يشتغل على الرسائل اللي توصل من الجوال بس، مو على نص ملصوق.</div>';
    else if (L) lkBox = '<div class="card" style="margin:10px 0 0">' + ic('link', 's') + ' مربوطة: <b>' + esc(smsLinkWhat(L)) + '</b> ← ' + esc(smsLinkLabel(L)) + (L.ask ? ' (أسألك كل مرة)' : '') +
      '<div class="mut" style="margin-top:4px">' + (plan.ok ? 'تنطبق بنفسها لما توصل رسالة مثلها (لو شغّلتي «أضيفها بنفسي» في الإعدادات).' : 'ما تنطبق بنفسها هنا لأن: ' + esc(smsWhy(plan.why)) + '.') + '</div>' +
      (L.ask ? '<div class="mut">أتذكّر اختيارك الأخير لهذا الربط.</div>' : '<label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="smlkup" style="width:22px;height:22px;min-height:22px;padding:0;margin:0;flex:none;accent-color:var(--ac)"> <span>تحديث الربط على اختيارك الحالي</span></label>') +
      '<div class="rw"><button class="bt g" id="smlkdel">فك الربط</button></div></div>';
    else lkBox = '<div class="card" id="smlkc" style="margin:10px 0 0"><label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" id="smlkon" style="width:22px;height:22px;min-height:22px;padding:0;margin:0;flex:none;accent-color:var(--ac)"> <b>ربط كل رسالة مثل هذي</b></label>' +
      '<div id="smlkb" style="display:none"><label>الكلمة اللي تميّز الرسالة (اسم الشخص أو الشركة)</label><input id="smlkw" value="' + esc(smsLinkWord(p)) + '" autocomplete="off">' +
      '<label>لما توصل رسالة مثلها</label><select id="smlkm"><option value="auto">أسوّيها بنفسي (لو شغّلتي «أضيفها بنفسي»)</option><option value="ask">أسألك وأقترح اختيارك</option></select>' +
      '<div class="mut" id="smlkn" style="margin-top:6px"></div></div></div>';
  }
  var nOwn = isOwn ? P.filter(function (q) { return q.kind === 'own'; }).length : 0;
  $('shb').innerHTML = head + body + lkBox + '<div class="rw"><button class="bt" id="smok">' + (isOwn ? 'تجاهل' : isOut ? 'حفظ' : 'تأكيد') + '</button>' + (isOwn ? '' : '<button class="bt g" id="smskip">تجاهل</button>') + '<button class="bt g" id="smcl">لاحقاً</button></div>' +
    (nOwn > 1 ? '<div class="rw"><button class="bt g" id="smown">تجاهل كل التحويلات بين حساباتك (' + nOwn + ')</button></div>' : '') +
    '<div class="rw">' + (p.src ? '<button class="bt g" id="smns">إيقاف متابعة «' + esc(p.src) + '»</button>' : '') + (P.length > 2 ? '<button class="bt g" id="smbulk">إضافة الكل دفعة وحدة…</button>' : '') + '</div>';
  openSh();
  if ($('sm6')) $('sm6').onchange = function () {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(this.value);
    if (!m) return;
    var o = new Date(p.ts), d = new Date(+m[1], +m[2] - 1, +m[3], o.getHours(), o.getMinutes());
    if (isNaN(d.getTime()) || d.getTime() > Date.now() + DAY) return;
    var nm = $('sm1') ? $('sm1').value.trim() : '', am = $('sm2') ? +$('sm2').value : 0;
    if (nm) p.nm = nm;
    if (am > 0) { if (p.cur === 'SAR') p.amt = am; else p.sa = am; }
    p.ts = d.getTime(); save();
    smsReview(i);
  };
  var sel = $('sm3'), touched = false, modeTouched = false;
  function itemOf(v) { return links.filter(function (l) { return 'i:' + l.id === v; })[0]; }
  function parentBy(id) { return id ? parents.filter(function (x) { return String(x.id) === String(id); })[0] || null : null; }   /* 1.17.0 */
  /* what the item stands for at this amount: its own amount, or (1.16.2) with what is open under it when the message pays the whole */
  function cellAmt(v, am) { var x = itemOf(v); return x ? (x.open > 0.004 && smsKidsMode(+x.a || 0, x.open, am) === 'with' ? x.t : +x.a || 0) : 0; }
  /* 1.16.2: what choosing this item does to the items and lines linked under it */
  function kidsLine(v, am) {
    var x = itemOf(v), ko, nm, newOwn;
    if (!x || !(x.open > 0.004)) return '';
    ko = smsKidsOf(b, Y, x.id).filter(function (k) { return !k.paid; });
    nm = ko.length <= 2 ? ko.map(function (k) { return k.n + ' (' + fm(k.a) + ')'; }).join(' و') : smsCountOf(ko.length, smsRowWord) + ' (' + fm(x.open) + ')';
    if (smsKidsMode(+x.a || 0, x.open, am) !== 'with') return 'يعلّم «' + x.n + '» مدفوع لحاله. المرتبط ما ينلمس: ' + nm + '.';
    newOwn = Math.max(0, smsRound(am - x.open));
    return 'يعلّم «' + x.n + '» مدفوع ومعه: ' + nm + '.' + (Math.abs(newOwn - (+x.a || 0)) > 0.004 ? ' والأساسي يصير ' + fm(newOwn) + '.' : '');
  }
  /* 1.16.3: a paid item takes this message. When messages made it paid (D.sms.setl) the amount goes on top of it; when she ticked it herself it becomes what the bank took. */
  function paidOf(v) { return paidItBy[String(v).slice(2)] || null; }
  function paidAdds(x) { var c = x ? Y.m[b.m].v[x.id] : null; return !!c && smsSetlOk(smsD().setl, b, x.id, c); }
  function paidLine(v, am) {
    var x = paidOf(v);
    if (!x || !(am > 0)) return '';
    return paidAdds(x) ? '«' + x.n + '» مدفوع من رسائل البنك (' + fm(x.a) + '). تنزاد ' + fm(am) + ' فيصير ' + fm(smsPaidTarget([x.a, 1, 0], true, am)) + '.'
      : '«' + x.n + '» مدفوع عندك (' + fm(x.a) + '). مبلغه يصير ' + fm(am) + ' حسب البنك.';
  }
  /* the checklist of «أكثر من بند أو قسط»: one group per provider (instalments) and one for the month's items; the rows the suggestion found are ticked */
  function multiHtml() {
    var groups = [], gi = {}, pk = sg && sg.t === 'm' ? sg.keys : [];
    mrows.forEach(function (r) {
      var g = r.t === 'p' ? (r.g || 'أقساط') : '';
      if (!Object.prototype.hasOwnProperty.call(gi, g)) { gi[g] = groups.length; groups.push({ g: g, rows: [] }); }
      groups[gi[g]].rows.push(r);
    });
    return groups.map(function (G) {
      var n = G.rows.length, tot = smsRound(G.rows.reduce(function (t, r) { return t + r.a; }, 0));
      return '<div class="ln" style="margin-top:10px"><b>' + esc(G.g || 'بنود هذا الشهر') + '</b><span class="mut">' + smsCountOf(n, G.g ? smsInstWord : smsRowWord) + ' • ' + fm(tot) + '</span></div>' +
        G.rows.map(function (r) {
          return '<label class="ln" style="margin:0;font-size:14px;color:var(--ink);gap:10px;align-items:center"><span style="display:flex;gap:10px;align-items:center"><input type="checkbox" class="smmk" data-k="' + esc(r.key) + '"' + (pk.indexOf(r.key) >= 0 ? ' checked' : '') +
            ' style="width:22px;height:22px;min-height:22px;padding:0;margin:0;flex:none;accent-color:var(--ac)"><span>' + esc(r.n) + (r.t === 'p' ? ' <span class="mut">' + esc(smsCover(r)) + '</span>' : '') + '</span></span><b>' + fm(r.a) + '</b></label>';
        }).join('');
    }).join('');
  }
  /* what is ticked and how it compares with the message; also writes the line under the checklist */
  function multiState() {
    var ks = [], sum = 0, am = +$('sm2').value || 0, c, tx;
    Array.prototype.forEach.call(document.querySelectorAll('#smmulti input.smmk'), function (x) {
      var k = x.getAttribute('data-k');
      if (x.checked && mrowBy[k]) { ks.push(k); sum += mrowBy[k].a; }
    });
    sum = smsRound(sum); c = smsMultiCheck(sum, am);
    tx = c.k === 'bad' ? 'مبلغ الرسالة مطلوب في الحقل فوق.' : c.k === 'none' ? 'اختاري الأقساط والبنود اللي دفعتيها. مبلغ الرسالة ' + fm(am) + '.' :
      c.k === 'ok' ? 'المجموع ' + fm(sum) + ' يطابق مبلغ الرسالة ✓' : 'المجموع ' + fm(sum) + ' من ' + fm(am) + ': ' + (c.k === 'less' ? 'ناقص ' : 'زايد ') + fm(c.diff);
    $('smmt').textContent = tx;
    return { keys: ks, n: ks.length, ok: c.k === 'ok' && ks.length > 0 };
  }
  /* the link a choice makes (null: a payment of an installment plan has its own link in the installments page) */
  function specOf(v, name) {
    if (v === 'skip') return { a: 'skip' };
    if (!isOut) {
      if (v === 'sal' || v === 'salset') return { a: 'sal' };
      if (v === 'loan') return { a: 'loan', who: name };
      if (v === 'loannx') return { a: 'loan', who: name, nx: 1 };
      if (v === 'incnx') return { a: 'inc', nm: name, nx: 1 };
      return { a: 'inc', nm: name };
    }
    if (v === 'new') {
      var sn = { a: 'new', nm: name, c: +$('sm4').value, g: $('sm5').value }, sq = $('sm7') ? parentBy($('sm7').value) : null;
      if (sq) { sn.pa = String(sq.id); sn.pan = sq.n; }   /* 1.17.0 */
      return sn;
    }
    if (v === 'pay') return { a: 'pay', who: $('smwho').value };
    if (v.indexOf('d:') === 0) {   /* already recorded: a paid item links like an item, the repayment of a loan like a repayment, any other line has no link */
      var m0 = paidBy[v];
      if (!m0) return null;
      if (m0.k === 'i') return { a: 'item', it: m0.ref, itn: m0.n };
      return m0.debt ? { a: 'pay', who: String(m0.n).slice(SMS_PAY_PFX.length) } : null;
    }
    if (v.indexOf('a:') === 0) { var xa = paidOf(v); return xa ? { a: 'item', it: xa.id, itn: xa.n } : null; }
    if (v.indexOf('i:') === 0) { var l = links.filter(function (z) { return 'i:' + z.id === v; })[0]; return l ? { a: 'item', it: l.id, itn: l.n } : null; }
    return null;
  }
  function upd() {
    if (isOwn || !sel) return;
    var v = sel.value;
    if (isOut) {
      var isI = v.indexOf('i:') === 0, isA = v.indexOf('a:') === 0, isP = v.indexOf('p:') === 0, isM = v === 'multi', isD = v.indexOf('d:') === 0, ms = isM ? multiState() : null;
      $('smnew').style.display = v === 'new' ? 'block' : 'none';
      $('smpw').style.display = v === 'pay' ? 'block' : 'none';
      $('smmulti').style.display = isM ? 'block' : 'none';
      if ($('smwhy')) $('smwhy').style.display = isM && pre !== 'multi' ? 'none' : '';   /* the reason belongs to the choice that was made for her */
      $('smok').textContent = isM ? 'تعليمها مدفوعة (' + ms.n + ')' : isD ? 'تعليمها مسجّلة' : isA ? (paidAdds(paidOf(v)) ? 'زيادتها على البند' : 'تعديل مبلغ البند') : isI || isP ? 'تعليمه مدفوع' : v === 'pay' ? 'تسجيل السداد' : v === 'skip' ? 'تجاهل' : 'حفظ';
      $('smok').disabled = isM && !ms.ok;
      var am = +$('sm2').value || 0, cell = isI ? cellAmt(v, am) : 0, ex = smsRound(am - cell), kl = isI ? kidsLine(v, am) : isA ? paidLine(v, am) : '';
      $('smcarry').style.display = isI && cell > 0 && ex > 0.01 ? 'block' : 'none';
      if ($('smcarryt')) $('smcarryt').textContent = 'الزيادة ' + fm(ex > 0 ? ex : 0) + ' تنقص من مبلغ هذا البند في الشهر الجاي';
      $('smkids').textContent = kl; $('smkids').style.display = kl ? 'block' : 'none';
      /* 1.17.0: the item a new line goes under, and what the total of that item becomes with it */
      var par = $('sm7') ? parentBy($('sm7').value) : null, pt = v === 'new' && par && am > 0 ? 'ينضاف تحت «' + par.n + '»: إجماله يصير ' + fm(smsRound(smsItemSum(par.a, smsKidsOf(b, Y, par.id), par.paid).all + am)) + '، و«' + par.n + '» نفسه ما يتغيّر.' : '';
      if ($('smpah')) { $('smpah').textContent = pt; $('smpah').style.display = pt ? 'block' : 'none'; }
    } else {
      $('smitw').style.display = v === 'incit' ? 'block' : 'none';
      $('sm1l').textContent = v === 'loan' || v === 'loannx' ? 'اسم الشخص' : 'الوصف';
      var wy = $('smwhy');
      if (wy) {   /* 1.20.0: say which period the money lands in */
        if (wy.getAttribute('data-w0') === null) wy.setAttribute('data-w0', wy.textContent);
        var nb2 = smsShift(b, 1);
        wy.textContent = v === 'loannx' || v === 'incnx' ? 'تنحسب في متبقي ' + smsCover(nb2) + (D.yrs[nb2.y] ? '.' : ' (هذي السنة مو في التطبيق).') : wy.getAttribute('data-w0');
      }
      if (!touched) {
        var nm = v === 'sale' ? 'بيع أصل' : v === 'incit' ? 'دخل لبند: ' + ($('smit').selectedOptions[0] ? $('smit').selectedOptions[0].textContent : '') : v === 'loan' || v === 'loannx' ? ((L && (L.who || L.nm)) || p.mer || '') : nameVal;
        if (v === 'inc' || v === 'sale' || v === 'incit' || v === 'loan' || v === 'loannx' || v === 'incnx') $('sm1').value = nm;
      }
      $('smok').textContent = v === 'skip' ? 'تجاهل' : v === 'loan' || v === 'loannx' ? 'تسجيل السلفة' : 'تأكيد';
    }
    var on = $('smlkon');
    if ($('smlkc')) $('smlkc').style.display = isOut && v === 'multi' ? 'none' : '';
    if (on) {
      var sp = specOf(v, ($('sm1') && $('sm1').value.trim()) || '');
      on.disabled = !sp;
      if (!sp) on.checked = false;
      if (!modeTouched && $('smlkm')) $('smlkm').value = (!isOut && (v === 'inc' || v === 'sale' || v === 'incit' || v === 'incnx')) ? 'ask' : 'auto';
      on.onchange(); 
    }
  }
  function linkNote() {
    var n = $('smlkn'), w = $('smlkw');
    if (!n || !w) return;
    var draft = { k: p.kind, src: smsSrcKey(p.src), sub: p.sub, w: smsWn(w.value) }, c = smsLinkCount(draft, p.h);
    n.textContent = (draft.w ? '' : 'بدون كلمة: تنطبق على كل رسائل «' + (SMS_LABEL[p.sub] || p.sub) + '» من هذا المرسل. ') + (c ? c + ' ' + smsMsgWord(c) + ' ثانية مثلها تنتظر، وتنطبق عليها بعد الحفظ، واللي ما تنطبق عليها تبقى في المراجعة.' : 'ما فيه رسائل ثانية مثلها تنتظر الحين.');
  }
  if ($('smlkon')) {
    $('smlkon').onchange = function () { $('smlkb').style.display = this.checked ? 'block' : 'none'; linkNote(); };
    $('smlkw').oninput = linkNote;
    $('smlkm').onchange = function () { modeTouched = true; };
  }
  if ($('sm1') && !isOwn) $('sm1').oninput = function () { touched = true; };
  if ($('smit')) $('smit').onchange = function () { touched = false; upd(); };
  if ($('sm2') && isOut) $('sm2').oninput = upd;
  if ($('sm7')) $('sm7').onchange = upd;
  Array.prototype.forEach.call(document.querySelectorAll('#smmulti input.smmk'), function (x) { x.onchange = upd; });
  if (sel) sel.onchange = upd;
  upd();
  $('smcl').onclick = closeSh;
  if ($('smns')) $('smns').onclick = function () { smsStopSender(p.src); };
  if ($('smbulk')) $('smbulk').onclick = smsBulk;
  if ($('smown')) $('smown').onclick = function () {
    var n = smsSkipOwn(); save();
    if (smsPend().length) smsReview(0); else { closeSh(); render(); }
    fxToast('تجاهلت ' + n + ' تحويل بين حساباتك');
  };
  if ($('smlkdel')) $('smlkdel').onclick = function () { smsLinkDel(L.id); save(); smsReview(i); fxToast('فكيت الربط'); };
  /* after her choice is applied: make, change or keep the link, and apply it to the messages that already wait */
  function afterLink(v, name, msg) {
    var spec = specOf(v, name), extra = '', nl, sw;
    if (spec && p.src) {
      if (L) {
        if (L.ask || ($('smlkup') && $('smlkup').checked)) { if (smsLinkSet(L, spec) && !L.ask) extra = ' • حدّثت الربط'; }
      } else if ($('smlkon') && $('smlkon').checked) {
        spec.w = $('smlkw').value; spec.ask = $('smlkm').value === 'ask';
        nl = smsLinkMake(p, spec);
        if (!nl) extra = ' • ما قدرت أحفظ الربط';
        else {
          sw = smsLinkSweep(nl, p.h);
          extra = ' • ربطت الرسائل اللي تشبهها' + (sw.done + sw.ign ? ' وطبّقته على ' + (sw.done + sw.ign) + ' منها' : '') + (sw.held ? ' (' + sw.held + ' تنتظر قرارك)' : '');
        }
      }
    }
    smsDone(i, msg + extra);
  }
  if ($('smskip')) $('smskip').onclick = function () {
    P.splice(i, 1);
    afterLink('skip', '', 'تم التجاهل');
  };
  $('smok').onclick = function () {
    if (isOwn) { P.splice(i, 1); smsDone(i, 'تم التجاهل'); return; }
    var name = ($('sm1').value || '').trim() || SMS_LABEL[p.sub] || 'عملية', amt = +$('sm2').value, v = sel.value;
    if (noYear) { fxToast('هذي السنة مو في التطبيق، تجاهليها.'); return; }
    if (!(amt > 0) && v !== 'skip') { fxToast('المبلغ بالريال مطلوب'); return; }
    var o = { v: v, name: name, amt: amt, c: isOut && $('sm4') ? +$('sm4').value : 1, g: isOut && $('sm5') ? $('sm5').value : 'other' };
    if (!isOut) {
      if (v === 'sale' || v === 'incit') o.v = 'inc';
      else if (v === 'sal') { o.v = 'sal'; o.setSal = false; }
      else if (v === 'salset') { o.v = 'sal'; o.setSal = true; }
      else if (v === 'loan') o.who = name;
      else if (v === 'loannx') { o.v = 'loan'; o.who = name; o.nx = 1; }   /* 1.20.0 */
      else if (v === 'incnx') { o.v = 'inc'; o.nx = 1; }
    } else {
      if (v === 'pay') o.who = $('smwho').value;
      if (v === 'new' && $('sm7') && $('sm7').value) o.pa = $('sm7').value;   /* 1.17.0 */
      if (v === 'multi') o.parts = multiState().keys;
      if (v.indexOf('i:') === 0 && $('smcarryc') && $('smcarryc').checked) o.carry = smsRound(amt - cellAmt(v, amt));
    }
    var r = smsApply(p, o);
    if (!r.ok) { fxToast(r.msg); return; }
    P.splice(i, 1);
    afterLink(v, name, r.msg);
  };
}

/* ============================== add many at once, with a preview per month ============================== */
function smsBulk() {
  var P = smsPend(), by = {}, sk = { fx: 0, inc: 0, dup: 0, noyr: 0, own: 0, lk: 0, multi: 0, name: 0 }, ok = [];
  P.forEach(function (p) {
    var b = smsBlock(p.ts), Y = D.yrs[b.y];
    if (p.kind === 'own') { sk.own++; return; }
    if (smsLinkOf(p)) { sk.lk++; return; }
    if (p.kind !== 'out') { sk.inc++; return; }
    if (p.cur !== 'SAR') { sk.fx++; return; }
    if (!Y) { sk.noyr++; return; }
    if (p.dp || smsDupOf(p, b, Y)) { sk.dup++; return; }
    if (smsMultiPick(p, smsPlanCands(p, b), smsMultiRows(p, b, []))) { sk.multi++; return; }
    var ns = smsSuggest(p, fxLocked(b.y, b.m) ? [] : smsLinkable(b, Y), b, smsPlanCands(p, b));   /* 1.16.3: a paid item with the name of the message: she decides */
    if (ns.t === 'd' || (ns.t === 'a' && !ns.add)) { sk.name++; return; }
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
  if (sk.own) skipLines.push(sk.own + ' تحويل بين حساباتك');
  if (sk.lk) skipLines.push(sk.lk + ' مربوطة برابط (زر «تطبيق الروابط» تحت يطبّقها)');
  if (sk.name) skipLines.push(sk.name + ' ' + smsMsgWord(sk.name) + ' باسم بند مدفوع عندك، وتحتاج اختيارك');
  if (sk.multi) skipLines.push(sk.multi + ' ' + smsMsgWord(sk.multi) + ' تدفع أكثر من قسط مرة وحدة، وتحتاج اختيارك');
  $('shb').innerHTML = '<h3>' + ic('chat') + ' إضافة دفعة وحدة</h3>' +
    (ok.length ? '<p class="mut">كل عملية تنوزع على شهرها حسب تاريخ الرسالة، وتتسجل مدفوعة بالاقتراح اللي ظاهر في المراجعة (قسط، بند موجود، أو مصروف جديد).</p>' + rows + '<div class="ln" style="margin-top:6px"><span><b>المجموع</b></span><b>' + fm(ok.reduce(function (t, p) { return t + p.amt; }, 0)) + '</b></div>'
      : '<p class="mut">ما فيه عمليات تنفع للإضافة الجماعية. راجعيها وحدة وحدة.</p>') +
    (skipLines.length ? '<p class="mut" style="margin-top:10px">بتبقى في المراجعة عشان تشوفينها بنفسك:<br>• ' + skipLines.join('<br>• ') + '</p>' : '') +
    (anyLock ? '<p class="mut">' + ic('lock', 's') + ' الأشهر المقفلة تنضاف لها مصروفات جديدة بس، ولا تقدرين تحذفينها بعدين.</p>' : '') +
    '<div class="rw">' + (ok.length ? '<button class="bt" id="smbgo">إضافة ' + ok.length + (' ' + smsOpsWord(ok.length)) + '</button>' : '') + (sk.lk ? '<button class="bt' + (ok.length ? ' g' : '') + '" id="smblk">تطبيق الروابط (' + sk.lk + ')</button>' : '') + '<button class="bt g" id="smbno">رجوع للمراجعة</button></div>';
  openSh();
  $('smbno').onclick = function () { smsReview(0); };
  if ($('smblk')) $('smblk').onclick = function () {
    var r = smsLinksApplyAll(), n = r.done + r.ign;
    save();
    if (smsPend().length) smsReview(0); else { closeSh(); render(); }
    fxToast(n ? 'طبّقت الروابط على ' + n + (r.ign ? ' (منها ' + r.ign + ' تجاهلتها)' : '') + (r.held ? ' وبقي ' + r.held + ' تنتظر قرارك' : '') + ' ✓' : 'ما قدرت أطبّق أي رابط بنفسي (كلها تحتاج قرارك)');
  };
  if ($('smbgo')) $('smbgo').onclick = function () {
    if (anyLock && !this.dataset.s) { this.dataset.s = 1; this.textContent = 'تأكيد: الأشهر المقفلة ما تنحذف بعدين'; return; }
    var okh = {}, s = smsD(), done = 0, rest = [];
    ok.forEach(function (p) { okh[p.h] = 1; });
    ok.slice().sort(function (a, c) { return a.ts - c.ts; }).forEach(function (p) {
      var b = smsBlock(p.ts), Y = D.yrs[b.y], lockd = fxLocked(b.y, b.m);
      var links = lockd ? [] : smsLinkable(b, Y), sg = smsSuggest(p, links, b, smsPlanCands(p, b));
      if (sg.t === 'd' || (sg.t === 'a' && !sg.add)) { rest.push(p); return; }   /* the first message of the same name made the item paid: this one is hers to decide */
      var o = { amt: p.amt, learn: false, name: sg.name || p.mer || SMS_LABEL[p.sub] || 'عملية', c: sg.c == null ? 1 : sg.c, g: sg.g || 'other', v: 'new' };
      if (sg.t === 'p') o.v = sg.key; else if (sg.t === 'i') o.v = 'i:' + sg.id; else if (sg.t === 'a') o.v = 'a:' + sg.id;
      var r = smsApply(p, o);
      if (r.ok) done++; else rest.push(p);
    });
    s.pend = s.pend.filter(function (p) { return !okh[p.h]; }).concat(rest);
    save(); closeSh(); render();
    var held = sk.name + rest.length;
    fxToast('انضافت ' + done + (' ' + smsOpsWord(done)) + ' على أشهرها' + (held ? ' وبقي ' + held + ' تنتظر قرارك' : '') + ' ✓');
  };
}

/* ============================== settings ============================== */
var SMSTMP = [];
/* 1.17.1: «حساباتي الثانية», the list of her own accounts (see smsMineParse) */
function smsMineWhy(r, text) {
  var digits = /^[0-9\s*•·\-_.]+$/.test(smsNorm(text));
  if (r.why === 'empty') return 'الخانة فاضية: المطلوب اسمك أو آخر أرقام الحساب.';
  if (r.why === 'one') return 'الاسم لازم يكون اسمين على الأقل زي ما يطلع في الرسالة، عشان ما يتجاهل التطبيق تحويل لشخص يشبه اسمه اسمك.';
  if (r.why === 'short') return digits ? 'الأرقام لازم تكون 4 على الأقل.' : 'كل كلمة لازم تكون حرفين على الأقل.';
  return digits ? 'الأرقام كثيرة: المطلوب آخر الأرقام بس.' : 'النص طويل (الحد 40 حرف).';
}
/* adds one entry to the list; { ok, msg }. The caller saves and draws. */
function smsMineAdd(text) {
  var s = smsD(), p = smsMineParse(text), list = s.mine || [], k;
  if (!p.ok) return { ok: false, msg: smsMineWhy(p, text) };
  k = smsMineKey(p);
  if (list.some(function (x) { var q = smsMineParse(x); return q.ok && smsMineKey(q) === k; })) return { ok: false, msg: 'هذا مسجّل من قبل.' };
  if (list.length >= SMS_MINE_MAX) return { ok: false, msg: 'وصل العدد للحد الأعلى (' + SMS_MINE_MAX + '). حذف واحد يفتح مكان للإضافة.' };
  s.mine = list.concat([p.e]);
  return { ok: true, msg: 'تمت الإضافة ✓ من الحين أي تحويل يطابق «' + p.e + '» يتجاهله التطبيق بنفسه.', e: p.e };
}
function smsMineHtml(s) {
  var m = s.mine || [], rows = m.map(function (x, i) {
    return '<div class="ln" style="align-items:center;gap:10px"><span dir="auto" style="min-width:0;overflow-wrap:anywhere"><b>' + esc(x) + '</b></span><button class="bt g" data-smmd="' + i + '" style="flex:none;min-height:40px;padding:6px 18px">حذف</button></div>';
  }).join('');
  return '<label for="smmi" style="font-size:15px;font-weight:700;color:var(--ink);margin:12px 2px 4px">حساباتي الثانية (تحويلاتي لنفسي)</label>' +
    '<p class="mut">اسمك زي ما يطلع في رسالة التحويل (اسمين على الأقل)، أو آخر أرقام حسابك الثاني (4 أرقام أو أكثر). أي حوالة تطابق واحد منهم يتجاهلها التطبيق بنفسه، ويمكن التراجع عنها من «اللي أضفته بنفسي».</p>' +
    '<div class="rw"><input id="smmi" type="text" maxlength="40" autocomplete="off" placeholder="الاسم أو آخر أرقام الحساب" style="flex:1;min-width:0"><button class="bt g" id="smmia" style="flex:none;padding-inline:22px">إضافة</button></div>' +
    '<div class="mut" id="smmin" role="status"></div>' + (rows ? '<div id="smmil">' + rows + '</div>' : '');
}
/* 1.19.1: the page reads in the order it is used: (1) the panel: where things stand and the buttons to press, (2) how the reader works, (3) her own accounts,
   (4) the manual way (share or paste), (5) what the app keeps. Every id of the earlier page is still here (the wiring below and the page tests look them up by id).
   The owner's build that cannot read messages draws the two reading buttons switched off (own ids, disabled) with the reason, so she sees where they are and why they do nothing.
   window.ONB exists only in the friends' edition, which never reads messages, so it does not draw them; the web page does not either. */
function smsDot(c) {
  return '<i aria-hidden="true" style="flex:none;width:10px;height:10px;border-radius:50%;margin-top:9px;background:' + c + '"></i>';
}
function smsSecHtml(icn, title, body) {
  return '<div style="border-top:1px solid var(--ln);margin-top:18px;padding-top:2px"><h3 style="margin:12px 2px 2px">' + ic(icn) + ' ' + title + '</h3>' + body + '</div>';
}
/* 1.20.0: the line and the button for receiving a message the moment it arrives (SMS edition; nothing is drawn in the other builds) */
function smsLiveRow(lv) {
  if (lv !== 'on' && lv !== 'off' && lv !== 'need') return '';
  var t = lv === 'on' ? '<b>الاستقبال اللحظي شغّال.</b> أول ما توصل رسالة من البنك يقراها التطبيق. ولو كان مقفول يوصلك إشعار هادي بدون مبلغ ولا اسم.'
    : lv === 'off' ? '<b>الاستقبال اللحظي موقوف.</b> التطبيق يقرا الرسائل لما يُفتح أو لما تضغطين «فحص الحين».'
    : '<b>الاستقبال اللحظي يحتاج إذن.</b> بدونه يقرا التطبيق الرسائل لما يُفتح بس.';
  return '<p class="mut" id="smlv" style="margin:10px 0 4px">' + t + '</p><div class="rw"><button class="bt g" id="' + (lv === 'on' ? 'smlv0' : lv === 'off' ? 'smlv1' : 'smlv2') + '">' +
    (lv === 'on' ? 'إيقاف الاستقبال اللحظي' : lv === 'off' ? 'تشغيل الاستقبال اللحظي' : 'تفعيل الاستقبال اللحظي') + '</button></div>';
}
function smsSettingsHtml() {
  var s = smsD(), st = NAT.sms(), n = s.pend.length, pick = s.mode === 'pick';
  var noPerm = NAT.ok && st === 'unavailable', on = NAT.ok && st === 'granted', ask = NAT.ok && !on && !noPerm, off = noPerm && !window.ONB;
  var perm = noPerm ? '<b>هذي النسخة ما تقرا الرسائل لحالها</b>: أندرويد (Play Protect) يمنع تثبيت أي تطبيق من ملف لو طلب صلاحية الرسائل. تقدرين تدخلين رسالة البنك بطريقتين بدون أي صلاحية.' : !NAT.ok ? '<b>قراءة الرسائل تلقائياً تشتغل داخل تطبيق الأندرويد فقط.</b> هنا تقدرين تلصقين رسائل البنك بنفسك.'
    : st === 'granted' ? (pick ? (s.senders.length ? '<b>مفعّلة ✓</b> تتابع: ' + s.senders.map(esc).join('، ') : '<b>الإذن شغّال.</b> اختاري البنوك اللي تبينها.')
      : '<b>مفعّلة ✓</b> تتابع كل البنوك والتطبيقات اللي ترسل عمليات مالية' + (s.skip.length ? '، ما عدا: ' + s.skip.map(esc).join('، ') : ''))
      : '<b>ما فيه إذن لقراءة الرسائل.</b>';
  var keeps = noPerm ? 'يوصل التطبيق رسائل البنك لما تشاركينها له أو تلصقينها، ويحتفظ بس بالعمليات المالية: المبلغ والتاجر والتاريخ.' : 'يقرا التطبيق رسائل المرسلين اللي أسماءهم حروف (البنوك والتطبيقات) أو أرقامهم القصيرة (3 إلى 6 أرقام مثل 900 حق STC)، على جوالك، ويحتفظ بس بالعمليات المالية: المبلغ والتاجر والتاريخ. رسائل أرقام الجوالات العادية ما تنقرا أبداً.';
  var intro = '<p class="mut">' + keeps + ' ما يرسل شي لأي مكان، وكل عملية تنتظر موافقتك قبل ما تنضاف لشهرها' + (on && s.auto ? '، إلا الواضحة اللي اخترتي إضافتها بنفسي (الخيار في «ضبط القراءة»).' : '.') + '</p>';
  var dot = on ? 'var(--ok)' : (ask || off) ? 'var(--ac2)' : 'var(--mut)';
  var acts = '', lists = '', setH = '', mineH = '', manual, paste;
  /* what waits for her comes first */
  if (n) acts += '<div class="rw"><button class="bt" id="smrev">' + n + ' ' + smsOpsWord(n) + ' تنتظر المراجعة ←</button></div>';
  if (on) {
    acts += '<div class="rw"><button class="' + (n ? 'bt g' : 'bt') + '" id="smgo">فحص الحين</button></div>';
    acts += smsLiveRow(NAT.live());
    if (smsCanRead()) acts += '<div class="rw"><button class="bt g" id="smrb">إرجاع مصاريف الفترة من الرسائل</button></div><p class="mut">بعد ما تحذفين بنود الشهر (مثل «تنظيف الشهر») يقرا هذا الزر رسائل الفترة ويرجّع العمليات اللي مو موجودة في الشهر.</p>';
    if ((s.links || []).length) lists += '<button class="bt g" id="smlk" style="flex:1 1 150px">روابط الرسائل (' + s.links.length + ') ←</button>';
    if ((s.alog || []).length) lists += '<button class="bt g" id="smal" style="flex:1 1 150px">اللي أضفته بنفسي (' + s.alog.length + ') ←</button>';
    if (lists) acts += '<div class="rw" style="flex-wrap:wrap">' + lists + '</div>';
  } else if (ask) {
    acts += intro + '<div class="rw"><button class="bt" id="smask">تفعيل قراءة الرسائل</button></div>' +
      '<p class="mut">لو ما ظهرت نافذة الإذن أو كان الخيار رمادي: أندرويد يمنع التطبيقات اللي تنزل من خارج المتجر. افتحي «معلومات التطبيق» ← النقاط الثلاث ⋮ ← «السماح بالإعدادات المقيّدة»، وبعدها فعّلي الإذن من «الأذونات ← الرسائل».</p><div class="rw"><button class="bt g" id="smopen">فتح معلومات التطبيق</button></div>';
  } else if (off) {
    acts += '<div class="rw"><button class="bt g" id="smgo0" disabled aria-describedby="smoff" style="opacity:.5">فحص الحين</button></div>' +
      '<div class="rw"><button class="bt g" id="smrb0" disabled aria-describedby="smoff" style="opacity:.5">إرجاع مصاريف الفترة من الرسائل</button></div>' +
      '<p class="mut" id="smoff">هذي الأزرار تشتغل في نسخة القراءة (ملف <span dir="ltr" style="white-space:nowrap">Fayyad-SMS</span>). في هذي النسخة تدخل الرسائل بالمشاركة أو اللصق، تحت.</p>';
  }
  if (on) {
    setH = smsSecHtml('gear', 'ضبط القراءة',
      '<label for="smmode">وش أتابع؟</label><select id="smmode"><option value="all"' + (pick ? '' : ' selected') + '>كل البنوك (أسهل: يتابع كل مرسل ترسل عمليات مالية)</option><option value="pick"' + (pick ? ' selected' : '') + '>بنوك أختارها بنفسي</option></select>' +
      (pick ? '<div class="rw"><button class="bt g" id="smpick">اختيار البنوك</button></div>' : s.skip.length ? '<div class="rw"><button class="bt g" id="smunskip">إرجاع المستبعدين</button></div>' : '') +
      '<label for="smrng">الفحص يبدأ من (مدة أطول للأشهر السابقة)</label><select id="smrng">' + SMS_RNG.map(function (r) { return '<option value="' + r[0] + '"' + (s.rng === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select>' +
      '<label for="smauto">العمليات الواضحة</label><select id="smauto"><option value="0"' + (s.auto ? '' : ' selected') + '>أنتظر موافقتك على كل وحدة</option><option value="1"' + (s.auto ? ' selected' : '') + '>أضيفها بنفسي (وتقدرين تتراجعين)</option></select>' +
      '<p class="mut">الواضحة: شراء بالريال من متجر له اسم، ما يتعدّى ' + fm(SMS_AUTO_MAX) + ' ريال، في شهر مفتوح، وما يشبه شي مسجّل ولا قسط ولا بند.</p>' +
      '<details><summary style="cursor:pointer;padding:10px 2px;font-size:13px;font-weight:700;color:var(--ac)">باقي التفاصيل</summary><p class="mut">وأي رسالة ربطتيها برابط («ربط كل رسالة مثل هذي» في المراجعة) تنعامل حسب رابطها: راتب، سلفة، سداد، دخل أو بند، بشرط يكون المبلغ بالريال والشهر مفتوح. وأي تحويل بين حساباتك يتجاهله التطبيق. تنطبق على الرسائل اللي توصل بعد ما تفعّلينها فقط. غيرها، وكل اللي قبلها، ينتظر مراجعتك.</p></details>');
    mineH = '<div style="border-top:1px solid var(--ln);margin-top:18px;padding-top:2px">' + smsMineHtml(s) + '</div>';   /* 1.17.1: only where the phone's messages are read: the list is for what the reader ignores by itself */
  }
  paste = '<label for="smpt">لصق رسالة بنك (تجربة أو إضافة يدوية). بين الرسائل سطر فاضي</label><textarea id="smpt" rows="4" style="width:100%;padding:10px;border-radius:12px;border:1px solid var(--ln);background:var(--bg);color:var(--ink)"></textarea>' +
    '<div class="rw"><button class="bt g" id="smpa">تحليل</button></div><div id="smout"></div>';
  manual = noPerm ? smsSecHtml('pen', 'إدخال رسالة البنك', '<ol class="mut" style="line-height:1.9;padding-inline-start:20px;margin:8px 0"><li>في تطبيق الرسائل: اضغطي على رسالة البنك مطوّلاً ← «مشاركة» ← «فيّاض». أو حدّدي نص الرسالة وافتحي ⋮ ← «فيّاض».</li><li>أو انسخي الرسالة والصقيها في الخانة تحت.</li></ol><p class="mut">تطلع لك العملية في المراجعة، وتقدرين تعدّلين تاريخها لو الرسالة ما فيها تاريخ.</p>' + paste)
    : smsSecHtml('pen', NAT.ok ? 'لصق رسالة يدويًا' : 'إدخال رسالة البنك', paste);
  return '<div style="background:var(--bg);border:1px solid var(--ln);border-radius:14px;padding:12px 12px 14px;margin:4px 0 0"><div style="display:flex;gap:9px;align-items:flex-start">' + smsDot(dot) +
    '<div id="smst" role="status" style="min-width:0;font-size:14px;line-height:1.75;color:var(--ink)">' + perm + '</div></div>' + acts + '</div>' +
    setH + mineH + manual + (ask ? '' : smsSecHtml('shield', 'الخصوصية', intro));
}
function smsWireSettings() {
  var q = function (id) { return $(id); };
  function report() { var st = $('smst'); if (st) st.textContent = smsReport(); }
  if (q('smask')) q('smask').onclick = function () { NAT.askSms(); };
  if (q('smlv0')) q('smlv0').onclick = function () { NAT.liveSet(false); render(); };
  if (q('smlv1')) q('smlv1').onclick = function () { NAT.liveSet(true); render(); };
  if (q('smlv2')) q('smlv2').onclick = function () { NAT.askLive(); };
  smsWatchPush();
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
  if (q('smrb')) q('smrb').onclick = smsRebuildAsk;
  if (q('smmia')) {
    q('smmia').onclick = function () {
      var r = smsMineAdd(q('smmi').value), msg = q('smmin'), k;
      if (!r.ok) { if (msg) msg.textContent = r.msg; return; }
      k = smsMineSweep();
      save(); render();
      fxToast(r.msg + (k ? ' وتم تجاهل ' + k + ' ' + smsMsgWord(k) + ' كانت تنتظر المراجعة.' : ''));
    };
    q('smmi').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); q('smmia').onclick(); } };
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-smmd]'), function (b) {
    b.onclick = function () {
      var s = smsD(), i = +b.getAttribute('data-smmd'), was = (s.mine || [])[i];
      if (was === undefined) return;
      s.mine.splice(i, 1); save(); render();
      fxToast('تم حذف «' + was + '» من حساباتك الثانية');
    };
  });
  if (q('smlk')) q('smlk').onclick = smsLinksSheet;
  if (q('smrev')) q('smrev').onclick = function () { smsReview(0); };
  if (q('smpa')) q('smpa').onclick = smsAnalyze;
}
function smsAnalyze() {
  var out = $('smout'), msgs = smsSplit($('smpt').value);
  if (!msgs.length) { out.innerHTML = '<div class="mut">الرسالة مطلوبة.</div>'; return; }
  SMSTMP = [];
  var h = msgs.map(function (m) {
    var p = smsParse(m, 0, Date.now());
    if (!p) return '<div class="ln"><span class="mut">✗ ما فهمتها: ' + esc(smsNorm(m).replace(/\s+/g, ' ').slice(0, 70)) + '</span></div>';
    SMSTMP.push(m);
    var b = smsBlock(p.ts);
    return '<div class="ln"><span>✓ ' + (p.kind === 'out' ? '↓ ' : '↑ ') + SMS_LABEL[p.sub] + (p.mer ? ' • ' + esc(p.mer) : '') + (p.card ? ' • بطاقة ' + esc(p.card) : '') + '<br><span class="mut">' + smsFmtDate(p.ts) + ' • تنحسب في ' + smsCover(b) + '</span></span><b>' + fm(p.amt) + ' ' + esc(p.cur) + '</b></div>';
  }).join('');
  if (SMSTMP.length) h += '<div class="rw"><button class="bt" id="smadd">إضافة ' + SMSTMP.length + (SMSTMP.length === 1 ? ' للمراجعة' : ' للمراجعة') + '</button></div>';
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
    return '<label style="display:flex;gap:10px;align-items:center;margin:0;padding:10px 0;border-bottom:1px solid var(--ln)"><input type="checkbox" data-smn="' + i + '" ' + (on ? 'checked' : '') + ' style="width:22px;height:22px;min-height:22px;padding:0;margin:0;flex:none;accent-color:var(--ac)"><span style="flex:1"><b>' + esc(k) + '</b><br><span class="mut">' + g[k].tx + ' عملية مالية من ' + g[k].n + ' رسالة</span></span></label>';
  }).join('');
  $('shb').innerHTML = '<h3>' + ic('chat') + ' أي بنوك أتابع؟</h3><p class="mut">هذي المرسلين اللي لقيتهم في آخر 90 يوم. اختاري بنوكك بس. رسائل الأشخاص ما أقراها أبداً.</p>' +
    (rows || '<div class="mut" style="padding:8px 0">ما لقيت رسائل بنكية بآخر 90 يوم. لو بنكك يرسل من رقم مو اسم، الصقي رسائله في خانة اللصق في الإعدادات.</div>') +
    '<div class="rw">' + (rows ? '<button class="bt" id="smsv">حفظ وبدء الفحص</button>' : '') + (all ? '' : '<button class="bt g" id="small">عرض كل المرسلين</button>') + '<button class="bt g" id="smcl">إلغاء</button></div>';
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
    if (b.dataset.smsFold !== undefined) smsFoldSheet();
    if (b.dataset.smsAl === 'ok') { smsAutoUnseen().forEach(function (x) { x.u = 1; }); save(); render(); }
    if (b.dataset.smsLdel !== undefined) { smsLinkDel(b.dataset.smsLdel); save(); smsLinksSheet(); fxToast('فكيت الربط'); }
    if (b.dataset.smsUndo !== undefined) {
      var r = smsAutoUndo(+b.dataset.smsUndo);
      render(); smsAutoSheet(); fxToast(r.msg);
    }
  });
}
