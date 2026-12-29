/* ai-core.js: the pure parts of the assistant. No page globals, no network, no storage, so all of it is tested on its own.
   - norm      her saved choices, always complete and valid (which services she added, in which order, and which ones she agreed to)
   - PROVIDERS Claude, ChatGPT and Gemini: names, key pages, model names and what each one needs; activeOrder, orderText, modelName
   - data      what may leave the phone about her items: control and direction characters dropped, things that look like
               account numbers, IBANs, emails or links replaced
   - build     the budget text the assistant sees, for each level (none / summary / detailed)
   - md        safe mini-markdown for the answers: everything is escaped first, only a few fixed tags are added afterwards
   - maskNums  the same idea as the page's hide mode, for text that is not made by fm()
   - errText   one plain Arabic sentence (and a next step) for every error the phone can report, worded for the service it came from;
               switchText the short note shown when one service failed and the next one is being asked
   - newsText  the headlines block, payloadMsgs the conversation to send, costText a rough price, starters and topics */
(function (W) {
  'use strict';

  var LEVELS = ['none', 'summary', 'detailed'];
  var PRICE = { fast: [0.10, 0.50], smart: [2, 10] };   // Claude (Haiku 5.5, Sonnet 5.5): US dollars per million tokens (input, output), as published
  /* ChatGPT's two sizes (GPT-6 Luna, GPT-6.2 Sol) are published at the very same rates. Gemini has a free tier and its paid rates change
     on January 1, so no price is guessed for it: the cost line is left out. */
  var PRICES = { anthropic: PRICE, openai: PRICE, gemini: null };
  var SAR = 3.75;                                        // the riyal is pegged to the dollar

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  /* ---------- the services she can add ---------- */
  var PROVIDERS = [
    { id: 'anthropic', name: 'Claude', co: 'Anthropic', url: 'https://platform.claude.com/keys/api-keys', ph: 'sk-ant-…', start: 'sk-ant-',
      model: { fast: 'Haiku 5.5', smart: 'Sonnet 5.5' }, free: 0,
      pay: 'يشتغل برصيد تشترينه مسبقاً من صفحة الفوترة في حساب المطوّرين. اشتراك Claude (Pro أو Max) شي ثاني وما يعطي رصيد للمفتاح.',
      steps: ['سجّلي دخول في حسابك عند Anthropic (أو سوّي حساب).', 'أضيفي رصيد صغير من صفحة الفوترة. الاستخدام العادي يكلّف هللات.',
        'من صفحة المفاتيح اضغطي «Create key»، وانسخي المفتاح. يظهر لك مرة وحدة.', 'ارجعي هنا والصقيه.'] },
    { id: 'openai', name: 'ChatGPT', co: 'OpenAI', url: 'https://platform.openai.com/api-keys', ph: 'sk-…', start: 'sk-',
      model: { fast: 'GPT-6 Luna', smart: 'GPT-6.2 Sol' }, free: 0,
      pay: 'يشتغل برصيد تشترينه مسبقاً من صفحة الفوترة في حساب OpenAI للمطوّرين. اشتراك ChatGPT (Plus أو Pro) شي ثاني وما يعطي رصيد للمفتاح.',
      steps: ['سجّلي دخول في حسابك عند OpenAI (أو سوّي حساب). اشتراك ChatGPT شي ثاني وما يكفي للمفتاح.', 'أضيفي رصيد صغير من صفحة الفوترة (Billing). الاستخدام العادي يكلّف هللات.',
        'من صفحة المفاتيح اضغطي «Create new secret key»، وانسخي المفتاح. يظهر لك مرة وحدة.', 'ارجعي هنا والصقيه.'] },
    { id: 'gemini', name: 'Gemini', co: 'Google', url: 'https://aistudio.google.com/apikey', ph: 'AQ.…', start: 'AQ. أو AIza',
      model: { fast: 'Gemini 3.5 Flash-Lite', smart: 'Gemini 3.8 Flash' }, free: 1,
      pay: 'فيه باقة مجانية بحدود، وقد لا تتوفر في بعض الدول. حسب شروط Google، ما يُرسل عبر الباقة المجانية قد يُستخدم لتحسين منتجاتها.',
      steps: ['سجّلي دخول بحساب Google في Google AI Studio.', 'من صفحة المفاتيح اضغطي «Create API key»، وانسخي المفتاح.',
        'المفاتيح الجديدة تبدأ بـ AQ. وقد تحتاج دقيقة تقريباً قبل ما تشتغل.', 'ارجعي هنا والصقيه.'] }
  ];
  function prov(id) {
    var i;
    for (i = 0; i < PROVIDERS.length; i++) if (PROVIDERS[i].id === id) return PROVIDERS[i];
    return null;
  }
  /* a list of service ids as she may have saved it: known ones only, no repeats, in her order */
  function provIds(a) {
    var out = [], i;
    if (!Array.isArray(a)) return out;
    for (i = 0; i < a.length && i < 100 && out.length < PROVIDERS.length; i++) if (prov(a[i]) && out.indexOf(a[i]) < 0) out.push(a[i]);
    return out;
  }
  function modelName(id, tier) {
    var p = prov(id);
    return p ? (tier === 'smart' ? p.model.smart : p.model.fast) : '';
  }
  function orderText(ids) {
    var out = [], i, p;
    for (i = 0; Array.isArray(ids) && i < ids.length; i++) { p = prov(ids[i]); if (p) out.push(p.name); }
    return out.join(' ثم ');
  }

  /* ---------- her choices ---------- */
  /* pv: the services she added, in the order she wants them asked. okp: the ones whose terms she read and agreed to (a service
     she agreed to is always in the list). A save from before there were several services has only ok:1, which meant Claude. */
  function norm(a) {
    a = (a && typeof a === 'object') ? a : {};
    var okp = Array.isArray(a.okp) ? provIds(a.okp) : (a.ok === 1 ? ['anthropic'] : []), pv = provIds(a.pv), i;
    for (i = 0; i < okp.length; i++) if (pv.indexOf(okp[i]) < 0) pv.push(okp[i]);
    return {
      m: a.m === 'smart' ? 'smart' : 'fast',
      c: a.c === 'none' || a.c === 'detailed' ? a.c : 'summary',
      ok: okp.length ? 1 : 0,        // she has read what is sent and agreed (to at least one service)
      card: a.card === 0 ? 0 : 1,    // the card on the Month page
      pv: pv,
      okp: okp
    };
  }
  /* the services a question goes to: her order, only those she agreed to and that really have a key on this phone */
  function activeOrder(cfg, keys) {
    var c = norm(cfg), out = [], i;
    if (!keys || typeof keys !== 'object') return out;
    for (i = 0; i < c.pv.length; i++) if (c.okp.indexOf(c.pv[i]) >= 0 && keys[c.pv[i]] === true) out.push(c.pv[i]);
    return out;
  }

  /* ---------- text that leaves the phone ---------- */
  function stripChars(s) {
    var out = '', c, i;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c < 32 || (c >= 0x7f && c <= 0x9f) || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e) ||
          (c >= 0x2060 && c <= 0x2069) || c === 0xfeff) out += ' ';
      else out += s.charAt(i);
    }
    return out;
  }
  function redact(s) {
    return s
      .replace(/https?:\/\/\S+|www\.\S+/gi, '[رابط]')
      .replace(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g, '[بريد]')
      .replace(/\bSA\s?[0-9]{2}(?:[ \-]?[0-9A-Za-z]){18,22}\b/gi, '[آيبان]')
      .replace(/[0-9٠-٩](?:[ \-]?[0-9٠-٩]){8,}/g, '[رقم]');
  }
  /* only words and numbers can be data: an object, a function or a boolean never turns into "[object Object]" or "true".
     The first 4000 characters are enough (the result is cut to `max` anyway) and keep the patterns above fast.
     Angle brackets become the look-alike single quotes: the snapshot and the headlines travel inside <budget_snapshot> and
     <news_headlines>, and a headline must never be able to write "</news_headlines>" and speak as the app (the native
     layer does the same again, so neither side has to trust the other). */
  function data(s, max) {
    if (typeof s === 'number') s = isFinite(s) ? String(s) : '';
    else if (typeof s !== 'string') s = '';
    s = redact(stripChars(s.slice(0, 4000))).replace(/[<>]/g, function (c) { return c === '<' ? '‹' : '›'; })
      .replace(/\s+/g, ' ').replace(/^ | $/g, '');
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  }

  /* ---------- numbers ---------- */
  var BIG = 1e12;   // far above any budget; keeps "1e+21" out of the text
  function num(x) { x = +x; return isFinite(x) ? Math.round(Math.max(-BIG, Math.min(BIG, x)) * 100) / 100 : 0; }
  function n2(x) { return String(num(x)); }
  function int(x) { x = Math.round(+x); return isFinite(x) ? Math.max(-BIG, Math.min(BIG, x)) : 0; }
  /* the plain objects of a list (anything else in it is skipped), at most `max` of them */
  function list(a, max) {
    var out = [], i;
    if (!Array.isArray(a)) return out;
    for (i = 0; i < a.length && out.length < max; i++) if (a[i] && typeof a[i] === 'object' && !Array.isArray(a[i])) out.push(a[i]);
    return out;
  }

  /* hide mode: numbers of two digits or more become dots (single digits stay: "3 tips" is not money) */
  function maskNums(s) {
    return String(s).replace(/[0-9٠-٩][0-9٠-٩.,٫٬،]*/g, function (m) {
      return m.replace(/[^0-9٠-٩]/g, '').length >= 2 ? '••••' : m;
    });
  }

  /* ---------- the budget text ---------- */
  function line(L, s) { if (s) L.push(s); }
  function build(s, level) {
    if (level !== 'summary' && level !== 'detailed') return '';
    if (!s || typeof s !== 'object') return '';
    var det = level === 'detailed', L = [], i, left = int(s.left), pd = int(s.payDay);
    L.push('Currency: SAR. Detail shared: ' + level + '.');
    L.push('Period shown in the app: ' + (data(s.label, 40) || 'unknown') +
      (s.live ? ' (the current pay period; days left including today: ' + left + ')' : ' (not the current pay period)') +
      (pd > 0 ? '; salary day: ' + pd : ''));
    L.push('Income this period: ' + n2(s.income));
    L.push('Planned total of all items: ' + n2(s.planned));
    L.push('Paid so far: ' + n2(s.paid));
    L.push('Remaining now (income minus paid, with any carry-over): ' + n2(s.rem));
    if (num(s.carry)) L.push('Carried over from the previous period: ' + n2(s.carry));
    if (num(s.loans)) L.push('Loans and debts counted in this period (money borrowed in, minus money lent out; already inside the remaining): ' + n2(s.loans));
    if (s.live) {
      L.push('Still to pay in commitments and savings: ' + n2(s.unpaid));
      L.push('Free after those: ' + n2(s.free));
      if (left > 0) L.push('Daily allowance for the days left: ' + n2(num(s.free) / left));
    }
    var cats = list(s.cats, 8), cs = [], c;
    for (i = 0; i < cats.length; i++) {
      c = cats[i];
      if (num(c.paid) || num(c.plan)) cs.push(data(c.n, 20) + ' ' + n2(c.paid) + '/' + n2(c.plan));
    }
    if (cs.length) L.push('By category (paid/planned): ' + cs.join('; '));
    if (s.save && typeof s.save === 'object') {
      L.push('Savings available (all years, after withdrawals): ' + n2(s.save.total) + (num(s.save.goal) ? '. Yearly savings goal: ' + n2(s.save.goal) : ''));
    }
    var plans = list(s.plans, 40);
    if (plans.length) {
      var act = 0, mo = 0, rest = 0, p;
      for (i = 0; i < plans.length; i++) {
        p = plans[i];
        if (num(p.remain) > 0) { act++; mo += num(p.amt); rest += num(p.remain); }
      }
      L.push('Installment plans: ' + act + ' active; monthly total ' + n2(mo) + '; remaining total ' + n2(rest));
    }
    if (s.year && typeof s.year === 'object') {
      L.push('Year ' + int(s.year.y) + (int(s.year.n) > 0 ? ' (first ' + int(s.year.n) + ' pay periods)' : '') + ': income ' + n2(s.year.income) + ', spent ' + n2(s.year.spent) + ', periods ending below zero ' + int(s.year.neg) +
        ', average leftover per period ' + n2(s.year.avg));
    }
    if (det) {
      /* only items that have a name and an amount are worth a line; the biggest 60 of them are kept */
      var its = list(s.items, 2000).filter(function (o) { return num(o.a) && data(o.n, 60); })
        .sort(function (a, b) { return Math.abs(num(b.a)) - Math.abs(num(a.a)); }).slice(0, 60);
      if (its.length) {
        L.push('Items this period (name [category] amount status):');
        for (i = 0; i < its.length; i++) {
          var o = its[i], g = data(o.g, 24);
          L.push('- ' + data(o.n, 60) + ' [' + data(o.c, 20) + ']' + (g ? ' {' + g + '}' : '') + ' ' + n2(o.a) + ' ' + (o.w ? 'withdrawal from savings' : o.p ? 'paid' : 'unpaid'));
        }
      }
      var caps = list(s.caps, 12);
      if (caps.length) {
        var cp = [];
        for (i = 0; i < caps.length; i++) cp.push(data(caps[i].g, 24) + ' ' + n2(caps[i].spent) + ' of ' + n2(caps[i].cap));
        L.push('Monthly caps (spent of cap): ' + cp.join('; '));
      }
      if (plans.length) {
        L.push('Installment plans in detail:');
        for (i = 0; i < plans.length && i < 20; i++) {
          var q = plans[i], what = data(q.what, 40);
          L.push('- ' + data(q.prov, 24) + (what ? ': ' + what : '') + ' ' + n2(q.amt) + ' per month, ' + int(q.paid) + ' of ' + int(q.n) + ' paid, ' + n2(q.remain) + ' remaining');
        }
      }
      var goals = list(s.goals, 15);
      if (goals.length) {
        var gl = [];
        for (i = 0; i < goals.length; i++) gl.push(data(goals[i].n, 40) + ' ' + n2(goals[i].p) + (goals[i].done ? ' (bought)' : ' (not bought yet)'));
        L.push('Wishlist: ' + gl.join('; '));
      }
      var prev = list(s.prev, 3);
      if (prev.length) {
        var pv = [];
        for (i = 0; i < prev.length; i++) pv.push(data(prev[i].label, 20) + ': income ' + n2(prev[i].income) + ', paid ' + n2(prev[i].paid) + ', remaining ' + n2(prev[i].rem));
        L.push('Earlier periods: ' + pv.join('; '));
      }
    }
    var out = L.join('\n');
    if (out.length > 9000) { out = out.slice(0, 9000); out = out.slice(0, out.lastIndexOf('\n') > 0 ? out.lastIndexOf('\n') : 9000); }
    return out;
  }

  /* ---------- answers on screen ---------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inline(s, mask) {
    if (mask) s = maskNums(s);
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    return s;
  }
  /* paragraphs, bullet and numbered lists, short headings, bold and code. No links, no images, no raw HTML. */
  function md(src, mask) {
    var lines = String(src == null ? '' : src).replace(/\r\n?/g, '\n').split('\n'), out = [], list = '', para = [], m, i, t;
    function flushPara() { if (para.length) { out.push('<p>' + inline(para.join(' '), mask) + '</p>'); para = []; } }
    function closeList() { if (list) { out.push('</' + list + '>'); list = ''; } }
    function open(kind) { if (list !== kind) { closeList(); out.push('<' + kind + '>'); list = kind; } }
    for (i = 0; i < lines.length; i++) {
      t = lines[i].trim();   // not a regex: "\s+$" is slow on a long run of spaces, and an answer is untrusted text
      if (!t) { flushPara(); closeList(); continue; }
      if ((m = /^#{1,4}\s+(.*)$/.exec(t))) { flushPara(); closeList(); out.push('<h4>' + inline(m[1], mask) + '</h4>'); continue; }
      if ((m = /^[-*•]\s+(.*)$/.exec(t))) { flushPara(); open('ul'); out.push('<li>' + inline(m[1], mask) + '</li>'); continue; }
      if ((m = /^(?:[0-9]{1,2}|[٠-٩]{1,2})[.)\-]\s+(.*)$/.exec(t))) { flushPara(); open('ol'); out.push('<li>' + inline(m[1], mask) + '</li>'); continue; }
      closeList();
      para.push(t);
    }
    flushPara(); closeList();
    return out.join('');
  }

  /* ---------- errors, in words she can act on ---------- */
  /* a few words on why a service did not answer: for one line of a list and for the note that the next one is being asked */
  var SHORT = {
    credit: 'الرصيد خلص أو ما انضاف', region: 'غير متاح في منطقتك', key: 'المفتاح مرفوض', model: 'النموذج غير متاح',
    limit: 'وصل حدّ الطلبات', busy: 'مشغول الحين', request: 'رفض الطلب', net: 'تعذر الاتصال', blocked: 'تعذر إرسال الطلب', other: 'تعذر الرد'
  };
  var SHORT_REFUSAL = 'ما جاوب على السؤال';
  function shortWhy(kind) { return kind === 'refusal' ? SHORT_REFUSAL : has(SHORT, kind) ? SHORT[kind] : SHORT.other; }
  function switchText(s) {
    var a = prov(s && s.from), b = prov(s && s.to), k;
    if (!a || !b || a === b) return '';
    k = String(s.kind || '');
    return a.name + ' ' + (k === 'refusal' ? SHORT_REFUSAL : 'ما رد (' + shortWhy(k) + ')') + '. جرّبت ' + b.name + '.';
  }

  var TXT = {
    timeout: { t: 'طوّل الرد وانقطع. تأكدي من النت وجرّبي مرة ثانية.', a: 'retry' },
    network: { t: 'تعذر الاتصال. تأكدي من الإنترنت وجرّبي مرة ثانية.', a: 'retry' },
    cut: { t: 'انقطع الرد في النص.', a: 'retry' },
    odd: { t: 'وصل رد غير متوقع من الخدمة. جرّبي مرة ثانية.', a: 'retry' },
    big: { t: 'المحادثة صارت طويلة. امسحيها وابدئي من جديد.', a: 'clear' },
    fault: { t: 'صار خلل مؤقت عند الخدمة. جرّبي مرة ثانية بعد شوي.', a: 'retry' },
    refused: { t: 'الخدمة رفضت الطلب. ممكن رصيد المفتاح أو حدّ الصرف خلص.', a: 'settings', w: 1 },
    local: { t: 'تعذر إرسال الطلب. جرّبي مرة ثانية، ولو تكرر امسحي المحادثة.', a: 'retry' },
    plain: { t: 'تعذر الرد الحين. جرّبي مرة ثانية.', a: 'retry' }
  };

  /* the reason the phone gave (credit, region, key, model, limit, busy, request, net, refusal, blocked), worded for that service.
     Null for "other" and for anything unknown: those are worded from the type and status below. */
  function byKind(kind, p, ty, st) {
    var co = p.co, nm = p.name;
    switch (kind) {
      case 'credit':
        if (p.id === 'gemini') return { t: 'مفتاح Gemini يحتاج فوترة مفعّلة في Google AI Studio، أو باقة مجانية متاحة لحسابك. راجعي صفحة الفوترة في AI Studio.', a: null, w: 1 };
        return { t: 'الرصيد خلص أو ما انضاف في حسابك في ' + co + '. اشتراك ' + (p.id === 'openai' ? 'ChatGPT (Plus أو Pro)' : 'Claude (Pro أو Max)') +
          ' ما يعطي رصيد للمفتاح: الرصيد يُشترى من صفحة الفوترة في حساب المطوّرين.', a: null, w: 1 };
      case 'region':
        if (p.id === 'gemini') return { t: 'الباقة المجانية في Gemini غير متاحة في منطقتك. فعّلي الفوترة في Google AI Studio، أو استخدمي مزوّد ثاني.', a: 'settings', w: 1 };
        return { t: 'خدمة ' + nm + ' غير متاحة في منطقتك. شيلي مفتاحها واستخدمي مزوّد ثاني.', a: 'settings', w: 1 };
      case 'key':
        if (ty === 'permission_error' || ty === 'permission_denied' || st === 403) return { t: 'المفتاح ما عنده صلاحية لهذا الطلب، أو النموذج غير متاح لحسابك في ' + co + '.', a: 'settings', w: 1 };
        return { t: 'المفتاح غير صحيح أو انتهت صلاحيته. تأكدي منه في حسابك في ' + co + ' وحدّثيه.' +
          (p.id === 'gemini' ? ' ولو أنشأتيه قبل شوي، انتظري دقيقة وجرّبي مرة ثانية.' : ''), a: 'settings' };
      case 'model': return { t: 'النموذج غير متاح الحين لحسابك عند ' + co + '. جرّبي الخيار الثاني من الإعدادات.', a: 'settings', w: 1 };
      case 'limit':
        if (p.id === 'gemini') return { t: 'وصل مفتاحك حدّ الطلبات عند Google (الباقة المجانية حدودها أقل). انتظري شوي، أو راجعي حدودك في AI Studio.', a: null, w: 1 };
        return { t: 'وصل مفتاحك حدّ الطلبات أو حدّ الصرف. انتظري شوي، أو راجعي حدودك في ' + co + '.', a: null, w: 1 };
      case 'busy':
        if (ty === 'timeout_error' || ty === 'deadline_exceeded' || ty === 'timeout' || st === 504) return TXT.timeout;
        if (ty === 'api_error' || st === 500 || st === 502) return TXT.fault;
        return { t: 'خدمة ' + nm + ' مشغولة الحين. جرّبي بعد شوي.', a: 'retry' };
      case 'request': return ty === 'request_too_large' || st === 413 ? TXT.big : TXT.refused;
      case 'net':
        if (ty === 'timeout') return TXT.timeout;
        if (ty === 'stream_cut') return TXT.cut;
        if (ty === 'bad_response' || ty === 'redirect') return TXT.odd;
        return TXT.network;
      case 'refusal': return { t: 'ما جاوب ' + nm + ' على هذا السؤال. جرّبي تصيغينه بطريقة ثانية.', a: null };
      case 'blocked': return TXT.local;
    }
    return null;
  }

  /* the older wording, by the type and status of the error; the company is the one the error came from (Claude's, when it is not known) */
  function byType(ty, st, p) {
    var co = p.co;
    if (ty === 'no_key') return { t: 'ما فيه مفتاح محفوظ. أضيفيه من إعدادات المساعد.', a: 'settings' };
    if (ty === 'authentication_error' || st === 401) return { t: 'المفتاح غير صحيح أو انتهت صلاحيته. تأكدي منه في حسابك في ' + co + ' وحدّثيه.', a: 'settings' };
    if (ty === 'billing_error' || ty === 'insufficient_quota' || st === 402) return { t: 'فيه مشكلة في الرصيد أو الدفع بحسابك في ' + co + '. راجعي صفحة الفوترة هناك.', a: null, w: 1 };
    if (ty === 'permission_error' || st === 403) return { t: 'المفتاح ما عنده صلاحية لهذا الطلب، أو النموذج غير متاح لحسابك.', a: 'settings', w: 1 };
    if (ty === 'not_found_error' || st === 404) return { t: 'النموذج غير متاح الحين لحسابك. جرّبي الخيار الثاني من الإعدادات.', a: 'settings', w: 1 };
    if (ty === 'request_too_large' || st === 413) return TXT.big;
    if (ty === 'rate_limit_error' || st === 429) return { t: 'وصل مفتاحك حدّ الطلبات أو حدّ الصرف. انتظري شوي، أو راجعي حدودك في ' + co + '.', a: null, w: 1 };
    if (ty === 'overloaded_error' || st === 529) return { t: 'الخدمة مشغولة الحين. جرّبي بعد شوي.', a: 'retry' };
    if (ty === 'timeout_error' || st === 504 || ty === 'timeout') return TXT.timeout;
    if (ty === 'invalid_request_error' || st === 400) return TXT.refused;
    if (ty === 'network') return TXT.network;
    if (ty === 'stream_cut') return TXT.cut;
    if (ty === 'bad_response' || ty === 'redirect') return TXT.odd;
    if (ty === 'busy') return { t: 'فيه طلبين شغّالين الحين. انتظري ثواني وجرّبي مرة ثانية.', a: 'retry' };
    if (ty === 'bad_request' || ty === 'blocked') return TXT.local;
    if (ty === 'api_error' || st >= 500) return TXT.fault;
    return TXT.plain;
  }

  /* which services failed, in the order they were asked: each of the known ones once, at most three */
  function triedList(a) {
    var out = [], seen = {}, i, x, p;
    if (!Array.isArray(a)) return out;
    for (i = 0; i < a.length && i < 20 && out.length < PROVIDERS.length; i++) {
      x = a[i];
      p = x && typeof x === 'object' ? prov(x.pv) : null;
      if (p && !seen[p.id]) { seen[p.id] = 1; out.push({ p: p, kind: String(x.kind || '') }); }
    }
    return out;
  }

  function errText(e) {
    e = (e && typeof e === 'object') ? e : {};
    var ty = String(e.type || ''), st = e.status | 0, why = data(e.message, 160), kind = String(e.kind || ''),
        p = prov(e.pv) || PROVIDERS[0], tried = triedList(e.tried), r, list = [], i, fix = false,
        rid = /^[A-Za-z0-9_-]{1,80}$/.test(String(e.rid || '')) ? String(e.rid) : '';
    if (tried.length >= 2) {
      /* every service she added was asked and none answered: one sentence, then a line for each */
      for (i = 0; i < tried.length; i++) {
        list.push(tried[i].p.name + ': ' + shortWhy(tried[i].kind));
        if (tried[i].kind === 'key' || tried[i].kind === 'credit' || tried[i].kind === 'region' || tried[i].kind === 'model') fix = true;
      }
      return { t: 'ما رد أي من المزوّدين اللي أضفتيهم.', a: fix ? 'settings' : 'retry', d: '', rid: rid, list: list };
    }
    r = byKind(kind, p, ty, st) || byType(ty, st, p);
    return { t: r.t, a: r.a, d: r.w ? why : '', rid: rid, list: list };
  }

  /* ---------- what a reply cost (a rough guide: the real bill is on her account with the service) ---------- */
  function priceOf(model, pv) {
    var t = has(PRICES, pv) ? PRICES[pv] : PRICES.anthropic;   // a service nobody knows is priced like Claude
    if (!t) return null;
    return has(t, model) ? t[model] : t.fast;
  }
  function costSar(model, tin, tout, pv) {
    var p = priceOf(model, pv);
    return p ? ((tin | 0) * p[0] + (tout | 0) * p[1]) / 1e6 * SAR : 0;
  }
  function costText(model, tin, tout, pv) {
    if (!priceOf(model, pv)) return '';
    var h = costSar(model, tin, tout, pv) * 100;
    if (!(h >= 0) || !((tin | 0) + (tout | 0))) return '';
    if (h < 0.1) return 'أقل من 0.1 هللة';
    if (h < 100) return '≈ ' + (Math.round(h * 10) / 10) + ' هللة';
    return '≈ ' + (Math.round(h) / 100).toFixed(2) + ' ريال';
  }

  /* ---------- the news block ---------- */
  function day(ms) { return ms > 0 ? new Date(ms + 3 * 3600000).toISOString().slice(0, 10) : ''; }
  function newsText(digest) {
    var out = [], any = false, i, j;
    for (i = 0; digest && i < digest.length && i < 4; i++) {
      var g = digest[i], items = (g && g.items) || [], rows = [];
      for (j = 0; j < items.length && rows.length < 8; j++) {
        var it = items[j], t = data(it && it.t, 170);
        if (!t) continue;
        var s = data(it.s, 40), d = day(+it.d);
        rows.push('- ' + t + (s || d ? ' (' + s + (s && d ? ', ' : '') + d + ')' : ''));
      }
      if (rows.length) { any = true; out.push('## ' + data(g.label, 40), rows.join('\n')); }
    }
    var text = out.join('\n');
    if (text.length > 8500) { text = text.slice(0, 8500); text = text.slice(0, text.lastIndexOf('\n') > 0 ? text.lastIndexOf('\n') : 8500); }
    return any ? text : '';
  }

  /* ---------- the conversation to send: complete pairs only, then the new question ---------- */
  function payloadMsgs(pairs, question, maxPairs, maxChars) {
    var keep = [], q = String(question == null ? '' : question).slice(0, 5900), total = q.length, i;
    for (i = (pairs ? pairs.length : 0) - 1; i >= 0 && keep.length < (maxPairs || 10); i--) {
      var p = pairs[i];
      if (!p || !p.a || !p.u) continue;                    // an unanswered question is never sent again
      var u = String(p.u).slice(0, 5900), a = String(p.a).slice(0, 11000);
      if (total + u.length + a.length > (maxChars || 30000)) break;
      total += u.length + a.length;
      keep.unshift({ u: u, a: a });
    }
    var out = [];
    for (i = 0; i < keep.length; i++) out.push({ r: 'u', t: keep[i].u }, { r: 'a', t: keep[i].a });
    out.push({ r: 'u', t: q });
    return out;
  }

  /* ---------- starters and lessons ---------- */
  var STARTERS = [
    { t: 'كم أقدر أصرف اليوم؟', q: 'كم أقدر أصرف اليوم بدون ما أخرّب ميزانيتي؟' },
    { t: 'وين تروح فلوسي؟', q: 'وين تروح أغلب فلوسي هذي الفترة؟' },
    { t: 'وش أقدر أقلّل؟', q: 'وش البنود اللي أقدر أقلّلها بدون ما أتأثر كثير؟' },
    { t: 'رتّبي لي أولويات الدفع', q: 'رتّبي لي أولويات الدفع هذي الفترة.' },
    { t: 'هل أقدر أدّخر أكثر؟', q: 'هل أقدر أدّخر أكثر هذا الشهر؟ وكم تقريبًا؟' }
  ];
  var STARTERS_GENERAL = [
    { t: 'كيف أبدأ ميزانية؟', q: 'كيف أبدأ ميزانية شهرية بسيطة؟' },
    { t: 'كيف أقلّل المصاريف الصغيرة؟', q: 'كيف أقلّل المصاريف الصغيرة اللي تروح بدون ما أحس؟' },
    { t: 'كيف أبني صندوق طوارئ؟', q: 'كيف أبني صندوق طوارئ وأنا راتبي محدود؟' }
  ];
  var TOPICS = [
    { id: 'emg', t: 'صندوق الطوارئ', s: 'كم يكفي وكيف تبدين', q: 'علّميني: ما هو صندوق الطوارئ، وكم يكفي منه، وكيف أبدأ أبنيه خطوة خطوة؟' },
    { id: 'rule', t: 'قاعدة 50/30/20', s: 'طريقة بسيطة لتوزيع الراتب', q: 'علّميني قاعدة 50/30/20 لتوزيع الراتب، وكيف أعدّلها لو التزاماتي عالية؟' },
    { id: 'inst', t: 'التقسيط والدين', s: 'متى يكلّفك أكثر مما تتوقعين', q: 'علّميني الفرق بين الشراء بالتقسيط (مثل تابي وتمارا) والتمويل البنكي، ومتى يصير الدين مكلّف؟' },
    { id: 'debt', t: 'سداد الديون', s: 'كرة الثلج أو الانهيار الجليدي', q: 'علّميني طريقتي سداد الديون: كرة الثلج والانهيار الجليدي، ومتى تناسب كل وحدة؟' },
    { id: 'infl', t: 'التضخم', s: 'ليش فلوسك تخسر قيمتها', q: 'علّميني ما هو التضخم، وكيف يأثر على ادّخاري وعلى مصروفي؟' },
    { id: 'gold', t: 'الذهب كادّخار', s: 'مميزاته وعيوبه بشكل عام', q: 'علّميني كيف يستخدم الناس الذهب كوسيلة ادّخار، وما مميزاته وعيوبه، بدون توصية شراء أو بيع.' },
    { id: 'zero', t: 'الميزانية الصفرية', s: 'كل ريال له مكان', q: 'علّميني الميزانية الصفرية وكيف أطبّقها على راتبي.' },
    { id: 'need', t: 'حاجة أو رغبة', s: 'سؤال قبل أي شراء', q: 'علّميني كيف أفرّق بين الحاجة والرغبة قبل الشراء، وأعطيني أسئلة بسيطة أسألها لنفسي.' }
  ];
  var LEVEL_INFO = {
    none: { t: 'بدون بياناتك', s: 'ما يُرسل شي من ميزانيتك، بس أسئلتك. الأجوبة تكون عامة.' },
    summary: { t: 'ملخص', s: 'أرقام الفترة: الدخل، المدفوع، المتبقي، الأيام الباقية، الادخار، وإجمالي الأقساط. بدون أسماء بنودك.' },
    detailed: { t: 'تفصيلي', s: 'يزيد عليها أسماء البنود ومبالغها، والأقساط والأهداف وآخر 3 فترات. أرقام الحسابات والآيبان والإيميلات والروابط تنحذف قبل الإرسال.' }
  };
  var MODEL_INFO = {
    /* s: the numbers for Claude and ChatGPT (their prices are the same). g: used when Gemini is among the services, whose prices differ and which has a free tier */
    fast: { t: 'سريع واقتصادي', s: 'الأرخص (حوالي 1 هللة لكل عشر رسائل)، يكفي لأغلب الأسئلة.', g: 'الأرخص عند كل خدمة، يكفي لأغلب الأسئلة.' },
    smart: { t: 'أذكى وأدق', s: 'أغلى بحوالي 20 ضعف (حوالي 2 هللة للرسالة)، للتحليل الأعمق.', g: 'أغلى وأدق، للتحليل الأعمق. الفرق في السعر يختلف من خدمة لخدمة.' }
  };

  var api = {
    LEVELS: LEVELS, PRICE: PRICE, STARTERS: STARTERS, STARTERS_GENERAL: STARTERS_GENERAL, TOPICS: TOPICS, LEVEL_INFO: LEVEL_INFO, MODEL_INFO: MODEL_INFO,
    ANALYZE_Q: 'حلّلي صرفي هذي الفترة وقولي لي ملاحظاتك واقتراحاتك.',
    PROVIDERS: PROVIDERS, PRICES: PRICES, prov: prov, activeOrder: activeOrder, orderText: orderText, modelName: modelName, switchText: switchText,
    norm: norm, data: data, build: build, md: md, maskNums: maskNums, errText: errText, costSar: costSar, costText: costText,
    newsText: newsText, payloadMsgs: payloadMsgs, esc: esc, n2: n2
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else W.AIC = api;
})(typeof window !== 'undefined' ? window : this);
