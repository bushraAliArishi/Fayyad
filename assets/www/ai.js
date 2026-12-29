/* ai.js: the assistant: a card on the Month page, a full-screen panel (chat, lessons, news, setup) and a section in settings.
   It reads the page's own globals at call time (D, S, M, tot, msal, CATS, gOf, gname, covName, payName, payD, planStat, savings, inPeriod, pend, sod, DAY,
   isW, curBlock, save, render, go, $) plus ai-core.js (AIC), native.js (NAT) and markets.js (MK). The only thing it writes is D.ai = {m, c, ok, card, pv, okp}
   (pv: the services she added, in her order; okp: the ones she agreed to). A key passes through here once, from the input box straight to
   NAT.aiSetKeyFor, and is never kept. The chat lives in memory only.
   Every entry point is wrapped, so a mistake here can never break the page. */
(function (W) {
  'use strict';
  var AIC = W.AIC;
  if (!AIC) return;
  var DOC = document;

  function byId(i) { return DOC.getElementById(i); }
  function E(s) { return AIC.esc(s); }
  function hidden() { try { return !!D.hide; } catch (e) { return false; } }
  function icon(n, c) { try { return typeof ic === 'function' ? ic(n, c) : ''; } catch (e) { return ''; } }

  /* ---------- her choices ---------- */
  function cfg() { return AIC.norm(typeof D === 'object' && D ? D.ai : null); }
  function setCfg(p) {
    var c = cfg(), o = { m: c.m, c: c.c, card: c.card, pv: c.pv.slice(), okp: c.okp.slice() }, k;
    for (k in p) o[k] = p[k];
    D.ai = AIC.norm(o);
    save();
  }
  function status() { return NAT.aiStatus(); }
  function hasKey(s, id) { return !!(s && s.pv && s.pv[id] && s.pv[id].has === true); }
  function haveKeys(s) { var k = {}; AIC.PROVIDERS.forEach(function (p) { k[p.id] = hasKey(s, p.id); }); return k; }
  /* the services a question goes to, in her order: added, agreed to, and with a key on this phone */
  function active(s) { return AIC.activeOrder(cfg(), haveKeys(s || status())); }
  function ready() { return active().length > 0; }

  /* ---------- what the assistant may see: numbers of the period on screen, read from the page's own data ----------
     At the summary level not even the names exist in the object (only the detailed level carries items, caps, wishlist and earlier periods). */
  function snapshot(level) {
    var t = tot(M), d = S.m[M], cr = +d.cr || 0, rem = t.rem + cr, live = inPeriod(D.cur, M), det = level === 'detailed', m;
    var o = {
      label: 'راتب ' + payName(M) + ' ' + D.cur + ' (يغطي ' + covName(M) + (covYear(D.cur, M) !== D.cur ? ' ' + covYear(D.cur, M) : '') + ')',
      live: live, payDay: payD(), income: msal(M), planned: t.plan, paid: t.paid, rem: rem, carry: cr, loans: t.fl || 0
    };
    if (live) {
      var res = 0, e = pend(D.cur, M)[1];
      t.r.forEach(function (x) { if (isReserved(x)) res += x.a; });
      o.left = Math.max(1, Math.round((sod(e) - sod(new Date())) / DAY) + 1);
      o.unpaid = res; o.free = rem - res;
    }
    var pc = [0, 0, 0, 0, 0], pl = [0, 0, 0, 0, 0];
    t.r.forEach(function (x) { var c = x.c | 0; if (c >= 0 && c <= 4 && !isW(x) && !x.lp) { pl[c] += x.a; if (x.p) pc[c] += x.a; } });
    o.cats = CATS.map(function (n, k) { return { n: n, paid: pc[k], plan: pl[k] }; });
    o.save = { total: savings(), goal: +S.goal || 0 };
    o.plans = (D.plans || []).map(function (q) {
      var s = planStat(q), r = { amt: q.amt, n: q.n, paid: s.paid, remain: s.remain };
      if (det) { r.prov = q.prov; r.what = q.what; }
      return r;
    });
    var cb = curBlock(), last = D.cur < cb.y ? 12 : D.cur > cb.y ? 0 : cb.m, inc = 0, sp = 0, neg = 0, lo = 0;
    for (m = 1; m <= last; m++) {
      var tm = tot(m), r2 = tm.rem + (+S.m[m].cr || 0);
      inc += msal(m); sp += tm.paid; lo += r2; if (r2 < 0) neg++;
    }
    o.year = { y: D.cur, n: last, income: inc, spent: sp, neg: neg, avg: last ? lo / last : 0 };
    if (!det) return o;
    o.items = t.r.map(function (x) { return { n: x.n, c: CATS[x.c] || '', g: gname(gOf(x, t.r)), a: x.a, p: x.p ? 1 : 0, w: isW(x) ? 1 : 0 }; });
    var caps = D.caps || {};
    o.caps = Object.keys(caps).filter(function (k) { return caps[k] > 0; }).map(function (k) {
      var spent = 0;
      t.r.forEach(function (x) { if (gOf(x, t.r) === k && x.p && !isW(x)) spent += x.a; });
      return { g: gname(k), spent: spent, cap: caps[k] };
    });
    o.goals = (D.goals || []).map(function (g) { return { n: g.n, p: g.p, done: g.done ? 1 : 0 }; });
    o.prev = [];
    for (m = M - 1; m >= 1 && m >= M - 3; m--) {
      var tp = tot(m);
      o.prev.push({ label: payName(m), income: msal(m), paid: tp.paid, rem: tp.rem + (+S.m[m].cr || 0) });
    }
    return o;
  }
  /* the budget text for this request; ok:false when the page could not be read (the answer then knows nothing about the budget) */
  function context() {
    var c = cfg();
    if (c.c === 'none') return { text: '', ok: true };
    try { return { text: AIC.build(snapshot(c.c), c.c), ok: true }; } catch (e) { return { text: '', ok: false }; }
  }

  /* a question the page wrote for her (a suggestion, a lesson, the analysis, the news) goes out in the form chosen in Settings; what she types goes out as typed */
  function gt(s) { try { return window.GEN ? GEN.t(s) : s; } catch (e) { return s; } }

  /* ---------- state (memory only) ---------- */
  var ST = {
    open: false, view: 'chat', from: 'chat', opener: null, mode: 'chat',
    convo: [],            // [{u, a, mode, done, stopped, err, cost, stop, ctxFail}]
    busy: null,           // {kind: 'chat' | 'news' | 'ping', id}
    news: { status: 'idle', text: '', at: 0, err: null, n: 0, failed: 0, cost: '' },
    setup: { msg: '', bad: false, checking: false, change: '', add: false, enable: '', sel: '', reveal: false, tick: false },
    stick: true, paintQ: 0
  };

  /* ---------- styles ---------- */
  var HEAD = "'Readex Pro','IBM Plex Sans Arabic',Tahoma,sans-serif";
  var DARKSEL = ':root[data-theme="dark"] ', DARKMQ = ':root:not([data-theme="light"]) ';
  var CSS = [
    '.ai-p{position:fixed;inset:0;z-index:120;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);padding-top:env(safe-area-inset-top,0px)}',
    '.ai-p[hidden]{display:none}',
    '.ai-h{flex:none;display:flex;align-items:center;gap:10px;padding:12px;color:#fff;border-radius:0 0 16px 16px;background:linear-gradient(120deg,#1E1536,#34205F,#4B2F86)}',
    '.ai-ht{flex:1;min-width:0}.ai-ht b{display:block;font-family:' + HEAD + ';font-size:17px}.ai-ht small{display:block;opacity:.9;font-size:12px;margin-top:2px}',
    '.ai-hb{flex:none;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:rgba(255,255,255,.2);color:#fff;display:grid;place-items:center}',
    '.ai-hb .ic{width:22px;height:22px;vertical-align:baseline}',
    '.ai-tabs{flex:none;display:flex;gap:6px;padding:10px 12px 2px}',
    '.ai-tabs button{flex:1;min-height:44px;border:0;border-radius:99px;background:var(--card);color:var(--mut);font:inherit;font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px;box-shadow:0 1px 2px rgba(60,40,140,.1);transition:background-color .25s,color .25s}',
    '.ai-tabs button[aria-selected=true],.ai-sd,.ai-u{background:linear-gradient(135deg,#5B3CA3,#3A2370);color:#fff}',
    '.ai-b{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:12px 12px 16px;-webkit-overflow-scrolling:touch}',
    '.ai-b:focus{outline:0}',
    '.ai-f{flex:none;padding:8px 12px calc(10px + env(safe-area-inset-bottom,0px));background:var(--card);border-top:1px solid var(--ln)}',
    '.ai-m{display:flex;flex-direction:column;gap:12px}',
    '.ai-u,.ai-a{padding:10px 14px;border-radius:18px;font-size:15px;line-height:1.8;overflow-wrap:anywhere;animation:ai-in .38s cubic-bezier(.3,1.3,.5,1) both}',
    '.ai-u{align-self:flex-start;max-width:92%;border-end-start-radius:6px;white-space:pre-wrap}',
    '.ai-a{align-self:stretch;background:var(--card);border:1px solid var(--ln);border-end-end-radius:6px}',
    '@keyframes ai-in{from{opacity:0;transform:translateY(14px) scale(.97)}}',
    '.ai-a p{margin:0 0 .6em}.ai-a>:last-child{margin-bottom:0}.ai-a ul,.ai-a ol{margin:.2em 0 .6em;padding-inline-start:1.4em}.ai-a li{margin:.25em 0}',
    '.ai-a h4{margin:.9em 0 .3em;font-size:15px;color:var(--ac)}.ai-a code{font-family:ui-monospace,monospace;background:var(--bg);padding:0 .3em;border-radius:6px;direction:ltr;unicode-bidi:isolate}',
    '.ai-dots{display:inline-flex;gap:5px;padding:4px 2px}.ai-dots i{width:8px;height:8px;border-radius:50%;background:var(--ac);animation:ai-b 1.1s ease-in-out infinite}',
    '.ai-dots i:nth-child(2){animation-delay:.18s}.ai-dots i:nth-child(3){animation-delay:.36s}',
    '@keyframes ai-b{0%,70%,100%{transform:translateY(0);opacity:.45}35%{transform:translateY(-5px);opacity:1}}',
    '.ai-mt{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin-top:8px;font-size:12px;color:var(--mut)}',
    '.ai-er{margin-top:8px;padding:10px 12px;border-radius:12px;background:var(--pend);border-inline-start:4px solid var(--bad);font-size:14px;line-height:1.75;color:var(--ink)}',
    '.ai-er .rw{margin-top:8px}.ai-er .bt{min-height:44px}.ai-er small{display:block;margin-top:4px;color:var(--mut);direction:ltr;text-align:end;unicode-bidi:isolate}',
    '.ai-ch{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
    '.ai-ch button{min-height:44px;padding:8px 14px;border-radius:99px;border:1px solid var(--ln);background:var(--card);color:var(--ink);font:inherit;font-weight:600;animation:ai-in .4s both;animation-delay:calc(var(--i,0)*60ms)}',
    '.ai-ch button:active{transform:scale(.96)}',
    '.ai-hi{padding:16px 8px 6px;text-align:center}.ai-hi .ai-bd{margin:0 auto 10px}.ai-hi h3{margin:0 0 6px;font-size:18px}.ai-hi p{margin:0 auto;max-width:34em;color:var(--mut);font-size:14px;line-height:1.8}',
    '.ai-bd{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:var(--okb);box-shadow:0 0 0 3px var(--card),0 0 0 4px var(--ln)}',
    '.ai-bd .ic{width:34px;height:34px;vertical-align:baseline}.ai-tw .ic{animation:ai-tw 3.2s ease-in-out infinite}',
    '@keyframes ai-tw{0%,100%{transform:scale(1) rotate(0)}50%{transform:scale(1.14) rotate(8deg)}}',
    '.ai-c{display:flex;gap:8px;align-items:flex-end}',
    '.ai-c textarea{flex:1;min-width:0;height:46px;min-height:46px;max-height:132px;resize:none;padding:11px 16px;border-radius:23px;border:1px solid var(--ln);background:var(--bg);color:var(--ink);font:inherit;font-size:16px;line-height:1.5}',
    '.ai-sd{flex:none;width:48px;height:48px;padding:0;border:0;border-radius:50%;display:grid;place-items:center;transition:transform .2s}',
    '.ai-sd .ic{width:22px;height:22px;vertical-align:baseline;transform:scaleX(-1)}.ai-sd:disabled{opacity:.45}.ai-sd:active{transform:scale(.92)}',
    '.ai-sd i{width:16px;height:16px;border-radius:4px;background:currentColor}',
    '.ai-fn{margin:6px 4px 0;font-size:11px;color:var(--mut);text-align:center}',
    '.ai-g{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.ai-t{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:12px;border-radius:14px;border:1px solid var(--ln);background:var(--card);color:var(--ink);font:inherit;text-align:start;min-height:112px;animation:ai-in .4s both;animation-delay:calc(var(--i,0)*45ms)}',
    '.ai-t b{font-size:14px;line-height:1.5}.ai-t small{font-size:12px;color:var(--mut);line-height:1.6}.ai-t:active{transform:scale(.97)}',
    '.ai-t .ic{width:26px;height:26px;vertical-align:baseline}',
    '.ai-o{display:flex;gap:10px;align-items:flex-start;width:100%;margin-top:8px;padding:12px;border-radius:14px;border:2px solid var(--ln);background:var(--card);color:var(--ink);font:inherit;text-align:start}',
    '.ai-o[aria-checked=true]{border-color:var(--ac);box-shadow:0 0 0 3px rgba(75,47,134,.12)}',
    '.ai-o i{flex:none;width:22px;height:22px;margin-top:2px;border-radius:50%;border:2px solid var(--ln);display:grid;place-items:center}',
    '.ai-o[aria-checked=true] i{border-color:var(--ac)}.ai-o[aria-checked=true] i::after{content:"";width:10px;height:10px;border-radius:50%;background:var(--ac)}',
    '.ai-o b{display:block;font-size:14px}.ai-o small{display:block;margin-top:2px;font-size:12px;color:var(--mut);line-height:1.7}',
    '.ai-ok{display:flex;gap:10px;align-items:flex-start;margin-top:12px;padding:12px;border-radius:12px;background:var(--bg);font-size:14px;line-height:1.7}',
    '.ai-ok input{flex:none;width:24px;height:24px;min-height:24px;margin:2px 0 0;accent-color:var(--ac)}',
    '.ai-kr{display:flex;gap:8px}.ai-kr input{flex:1;min-width:0;direction:ltr;text-align:left}.ai-kr button{flex:none;width:48px;min-height:44px;border:1px solid var(--ln);border-radius:12px;background:var(--card);color:var(--ink)}',
    '.ai-ms{margin-top:8px;font-size:13px;line-height:1.7;scroll-margin:28px 0}.ai-ms:empty{margin:0}.ai-ms.bad{color:var(--bad)}',
    '.ai-mdl{display:flex;flex-wrap:wrap;gap:0 14px}.ai-mdl bdi{white-space:nowrap}',
    '.ai-bk{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 6px;border:0;background:none;color:var(--ac);font:inherit;font-weight:700}',
    '.ai-cd{display:flex;gap:12px;align-items:center}.ai-cd .ai-bd{width:48px;height:48px;flex:none}.ai-cd .ai-bd .ic{width:26px;height:26px}',
    '.ai-cd p{margin:2px 0 0;font-size:13px;line-height:1.7;color:var(--mut)}.ai-cd h3{margin:0}',
    '.ai-nw{white-space:normal}.ai-src{margin-top:10px;font-size:12px;color:var(--mut);line-height:1.7}',
    '.ai-ul{margin:8px 0 0;padding-inline-start:1.3em;font-size:13px;line-height:1.8;color:var(--mut)}.ai-ul li{margin:.3em 0}',
    '.ai-hl{margin-top:10px}.ai-hl h4{margin:.6em 0 .2em;font-size:15px;color:var(--ac)}.ai-hl ul{margin:.2em 0;padding-inline-start:1.3em}.ai-hl li{margin:.35em 0;font-size:14px;line-height:1.7}.ai-hl small{color:var(--mut);font-size:12px}',
    '.ai-p details{margin-top:10px}.ai-p summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:700;font-size:14px}',
    '.ai-svc{display:flex;flex-direction:column;gap:10px;margin:8px 0}',
    '.ai-row{padding:10px 12px;border:1px solid var(--ln);border-radius:14px;background:var(--bg)}',
    '.ai-rh{display:flex;align-items:center;gap:8px}.ai-rh b{font-size:15px}',
    '.ai-pos{min-width:22px;height:22px;padding:0 6px;border-radius:99px;border:1px solid var(--ln);background:var(--card);color:var(--ink);font-size:12px;font-weight:700;display:inline-grid;place-items:center}',
    '.ai-pill{margin-inline-start:auto;padding:2px 10px;border-radius:99px;font-size:12px;font-weight:700;background:var(--pend);color:var(--ink)}.ai-pill.on{background:var(--okb);color:var(--ok)}',
    '.ai-rm{margin:4px 0 0;font-size:13px;line-height:1.7;color:var(--mut)}',
    '.ai-ra{margin-top:8px;gap:8px;flex-wrap:wrap;align-items:stretch}.ai-ra .bt{min-height:44px;flex:1 1 92px;min-width:92px}',
    /* the red delete button hides what overflows it, so it must never shrink below its words; with arrows the first line is arrows + "try it" (its width is what the arrows leave), the second line the other two */
    '.ai-ra .ai-mv+.ai-mv+.bt{flex-basis:calc(100% - 104px)}',
    '.ai-mv{flex:none;width:44px;min-height:44px;padding:0;border:1px solid var(--ln);border-radius:12px;background:var(--card);color:var(--ink);display:grid;place-items:center}',
    '.ai-mv .ic{width:18px;height:18px;vertical-align:baseline}.ai-mv:disabled{opacity:.4}',
    '.ai-pay{margin:8px 0 0;font-size:13px;line-height:1.8;color:var(--ink)}',
    '.ai-sw{margin:0 0 8px;padding:6px 10px;border-radius:10px;background:var(--pend);color:var(--ink);font-size:12px;line-height:1.7}',
    '@media (prefers-reduced-motion:reduce){.ai-u,.ai-a,.ai-ch button,.ai-t,.ai-dots i,.ai-tw .ic{animation:none!important}}',
    /* a slightly lighter end than the app's own purple, so the dark text keeps 4.5:1 at the darkest corner of a bubble or a button */
    DARKSEL + '.ai-tabs button[aria-selected=true],' + DARKSEL + '.ai-sd,' + DARKSEL + '.ai-u,' + DARKSEL + '#ai-p .bt:not(.g):not(.d){background:linear-gradient(135deg,#B9A2F0,#9A7EE0);color:#1E1536}',
    DARKMQ + '.ai-tabs button[aria-selected=true],' + DARKMQ + '.ai-sd,' + DARKMQ + '.ai-u,' + DARKMQ + '#ai-p .bt:not(.g):not(.d){background:linear-gradient(135deg,#B9A2F0,#9A7EE0);color:#1E1536}'
  ].join('\n');

  /* ---------- pieces of HTML ---------- */
  var TOPIC_IC = { emg: 'shield', rule: 'chart', inst: 'card', debt: 'swap', infl: 'trend-up', gold: 'gold', zero: 'calc', need: 'bulb' };
  var STORE_TXT = { secure: 'مشفّر داخل جوالك', session: 'مؤقت: يضيع لما تسكرين التطبيق', none: '' };

  function btn(attrs, label, cls) { return '<button type="button" class="bt' + (cls ? ' ' + cls : '') + '" ' + attrs + '>' + label + '</button>'; }
  function subtitle() {
    var c = cfg(), a = active(), t = 'يشوف: ' + AIC.LEVEL_INFO[c.c].t + ' · ' + AIC.MODEL_INFO[c.m].t;
    return a.length > 1 ? t + ' · ' + AIC.orderText(a) : t;
  }
  function errHtml(er, retry) {
    var b = '';
    if (er.a === 'retry') { if (retry) b = btn('data-ax="' + retry + '"', icon('refresh') + ' إعادة المحاولة', 'g'); }
    else if (er.a === 'settings') b = btn('data-ax="setup"', icon('key') + ' فتح إعدادات المساعد', 'g');
    else if (er.a === 'clear') b = btn('data-ax="clear"', 'مسح المحادثة', 'g');
    return '<div class="ai-er" role="alert"><div>' + E(er.t) + '</div>' +
      (er.list && er.list.length ? '<ul class="ai-ul">' + er.list.map(function (x) { return '<li>' + E(x) + '</li>'; }).join('') + '</ul>' : '') +
      (er.d ? '<small>' + E(er.d) + '</small>' : '') +
      (er.rid ? '<small>' + E(er.rid) + '</small>' : '') + (b ? '<div class="rw">' + b + '</div>' : '') + '</div>';
  }
  /* "Claude did not answer, so ChatGPT was asked": one line per switch, above the answer */
  function swHtml(list) {
    return list && list.length ? '<div class="ai-sw" role="status">' + list.map(E).join('<br>') + '</div>' : '';
  }
  function coOf(id) { var p = AIC.prov(id); return p ? p.co : 'Anthropic'; }
  function answerHtml(t, live, last) {
    var h = '', meta = [];
    if (!t.err) h += swHtml(t.sw);
    if (t.a) h += AIC.md(t.a, hidden());
    else if (live) h += '<span class="ai-dots" role="status" aria-label="فيّاض يكتب"><i></i><i></i><i></i></span>';
    if (t.err) h += errHtml(t.err, last ? 'retry' : '');
    if (t.done && !t.err && t.pv && t.np > 1) meta.push('<span>الرد من ' + E(pname(t.pv)) + '</span>');
    if (t.done && t.cost) meta.push('<span title="تقدير تقريبي. الفاتورة الفعلية في حسابك في ' + E(coOf(t.pv)) + '">' + E(t.cost) + '</span>');
    if (t.stop === 'max_tokens') meta.push('<span>الرد انقطع لأنه طويل. اكتبي «كمّلي» لو تبين البقية.</span>');
    if (t.stop === 'refusal') meta.push('<span>الخدمة ما جاوبت على هذا السؤال. جرّبي تصيغينه بطريقة ثانية.</span>');
    if (t.stopped) meta.push('<span>أوقفتِ الرد</span>');
    if (t.ctxFail) meta.push('<span>ما قدرنا نجهّز أرقام ميزانيتك لهذا السؤال، فالرد عام.</span>');
    return h + (meta.length ? '<div class="ai-mt">' + meta.join('') + '</div>' : '');
  }
  function isLive(i) { return !!(ST.busy && ST.busy.kind === 'chat' && i === ST.convo.length - 1 && !ST.convo[i].done && !ST.convo[i].err); }
  function turnHtml(t, i) {
    var live = isLive(i);
    return '<div class="ai-u" data-gen-skip>' + E(t.u) + '</div><div class="ai-a" id="ai-a' + i + '"' + (live ? ' aria-busy="true"' : '') + '>' + answerHtml(t, live, i === ST.convo.length - 1) + '</div>';
  }
  function starters() { return cfg().c === 'none' ? AIC.STARTERS_GENERAL : AIC.STARTERS; }
  function startersHtml(n) {
    return starters().slice(0, n).map(function (s, i) { return '<button type="button" style="--i:' + i + '" data-ax="ask" data-axi="' + i + '">' + E(s.t) + '</button>'; }).join('');
  }
  function chatHtml() {
    if (!ST.convo.length) {
      var gen = cfg().c === 'none';
      return '<div class="ai-hi"><div class="ai-bd ai-tw">' + icon('sparkle') + '</div><h3>سؤال فيّاض</h3><p>' +
        (gen ? 'أسئلة عامة عن الميزانية والادخار. ما أشوف أرقامك لأن مشاركة بياناتك مقفلة من الإعدادات.' : 'أشوف أرقام الفترة اللي قدامك وأجاوبك عليها. اسألي بالطريقة اللي تعجبك.') +
        '</p></div><div class="ai-ch">' + startersHtml(5) + '</div>';
    }
    return '<div class="ai-m" role="log">' + ST.convo.map(turnHtml).join('') + '</div>' +
      '<div class="rw" style="justify-content:center">' + btn('data-ax="clear"', 'محادثة جديدة', 'g') + '</div>';
  }
  function learnHtml() {
    return '<div class="ai-hi"><div class="ai-bd">' + icon('learn') + '</div><h3>التعلّم بالأمثلة</h3><p>اختاري درس وأشرحه لك خطوة خطوة، بأمثلة بالريال. معلومات عامة للتعليم وليست نصيحة استثمارية.</p></div>' +
      '<div class="ai-g">' + AIC.TOPICS.map(function (t, i) {
        return '<button type="button" class="ai-t" style="--i:' + i + '" data-ax="topic" data-axi="' + i + '">' + icon(TOPIC_IC[t.id] || 'learn') + '<b>' + E(t.t) + '</b><small>' + E(t.s) + '</small></button>';
      }).join('') + '</div>';
  }
  function newsBody() {
    var n = ST.news, h = '';
    if (!n.err) h += swHtml(n.sw);
    if (n.text) h += AIC.md(n.text, hidden());
    else if (n.status === 'streaming') h += '<span class="ai-dots" role="status" aria-label="فيّاض يكتب"><i></i><i></i><i></i></span>';
    if (n.err) h += errHtml(n.err, 'news');
    return h;
  }
  function newsHtml() {
    var n = ST.news, h = '<div class="ai-hi"><div class="ai-bd">' + icon('news') + '</div><h3>أخبار اليوم باختصار</h3><p>أجيب عناوين الذهب والفضة والاقتصاد السعودي والأسهم من أخبار Google، وأختصرها لك. معلومات عامة وليست نصيحة استثمارية.</p></div>';
    if (n.status === 'idle') return h + '<div class="rw">' + btn('data-ax="news"', icon('news') + ' تلخيص الأخبار') + '</div>';
    if (n.status === 'fetching') return h + '<div class="ai-ms" role="status" aria-live="polite" style="text-align:center">نجيب الأخبار…</div>';
    h += '<div class="ai-a ai-nw" id="ai-nw"' + (n.status === 'streaming' ? ' aria-busy="true"' : '') + '>' + newsBody() + '</div>';
    if (n.status === 'done' || n.status === 'error') {
      var src = [];
      if (n.n) src.push(n.n + ' عنوان من أخبار Google');
      if (n.failed) src.push('بعض المواضيع ما انجلبت');
      if (n.pv && n.np > 1 && n.status === 'done') src.push('الرد من ' + E(pname(n.pv)));
      if (n.cost) src.push(E(n.cost));
      h += (src.length ? '<div class="ai-src">' + src.join(' · ') + '</div>' : '') + (n.hl ? headlinesHtml(n.digest) : '') +
        '<div class="rw">' + btn('data-ax="news"', icon('refresh') + ' تحديث', 'g') + (n.digest && n.digest.length ? btn('data-ax="headlines"', icon('news') + (n.hl ? ' إخفاء العناوين' : ' قراءة العناوين'), 'g') : '') + '</div>';
    }
    return h;
  }
  function isChatBusy() { return !!(ST.busy && ST.busy.kind === 'chat'); }
  function sendBtnHtml() {
    return isChatBusy() ? '<button type="button" class="ai-sd" data-ax="stop" aria-label="إيقاف الرد"><i></i></button>'
      : '<button type="button" class="ai-sd" data-ax="send" aria-label="إرسال">' + icon('send') + '</button>';
  }
  function composerHtml() {
    return '<div class="ai-c"><textarea id="ai-in" rows="1" maxlength="2000" aria-label="السؤال" placeholder="سؤالك هنا…" enterkeyhint="send"></textarea>' + sendBtnHtml() +
      '</div><div class="ai-fn">المحادثة تنمسح لما تسكرين التطبيق. الردود معلومات عامة وليست استشارة مالية.</div>';
  }
  function headlinesHtml(dg) {
    var h = '';
    (dg || []).forEach(function (g) {
      h += '<h4>' + E(g.label) + '</h4><ul>' + (g.items || []).map(function (it) {
        var meta = [];
        if (it.s) meta.push(it.s);
        return '<li>' + E(it.t) + (meta.length ? ' <small>' + E(meta.join(' · ')) + '</small>' : '') + '</li>';
      }).join('') + '</ul>';
    });
    return h ? '<div class="ai-a ai-hl" id="ai-hl">' + h + '</div>' : '';
  }

  function radio(group, val, cur, title, sub, extra) {
    return '<button type="button" class="ai-o" role="radio" aria-checked="' + (val === cur) + '" data-ax="' + group + '" data-axi="' + val + '"><i></i><span><b>' + E(title) + '</b><small>' + E(sub) + '</small>' + (extra ? '<small>' + extra + '</small>' : '') + '</span></button>';
  }
  function holdDel(attrs, label) {
    return typeof holdBtn === 'function' ? holdBtn(attrs, label) : btn(attrs, label, 'd');
  }

  /* ---------- the services she added (Claude, ChatGPT, Gemini), in her order ---------- */
  var POS = ['الأول', 'الثاني', 'الثالث'];
  function pname(id) { var p = AIC.prov(id); return p ? p.name : ''; }
  function consented(c, id) { return c.okp.indexOf(id) >= 0; }
  /* the services that have a key on this phone: her order first, then any the phone holds that her list does not know yet */
  function rowIds(s, c) {
    var out = [];
    c.pv.forEach(function (id) { if (hasKey(s, id)) out.push(id); });
    AIC.PROVIDERS.forEach(function (p) { if (hasKey(s, p.id) && out.indexOf(p.id) < 0) out.push(p.id); });
    return out;
  }
  /* which key form is on screen: nothing, or {id, kind}: 'new' (nothing added yet), 'add' (one more service), 'change' (a new key for one)
     or 'enable' (a key is saved but she has not agreed yet). ids = the services the form can still be switched between. */
  function formFor(s, c, rows) {
    var u = ST.setup, all = AIC.PROVIDERS.map(function (p) { return p.id; }), free, i;
    if (u.change && rows.indexOf(u.change) >= 0) return { id: u.change, kind: 'change' };
    if (u.add && rows.length < all.length) {
      free = all.filter(function (id) { return rows.indexOf(id) < 0; });
      return { id: free.indexOf(u.sel) >= 0 ? u.sel : free[0], kind: 'add', ids: free };
    }
    if (u.enable && rows.indexOf(u.enable) >= 0 && !consented(c, u.enable)) return { id: u.enable, kind: 'enable' };
    if (!rows.length) return { id: AIC.prov(u.sel) ? u.sel : 'anthropic', kind: 'new', ids: all };
    if (!AIC.activeOrder(c, haveKeys(s)).length) {
      for (i = 0; i < rows.length; i++) if (!consented(c, rows[i])) return { id: rows[i], kind: 'enable' };
    }
    return null;
  }
  function moveBtn(dir, id, off) {
    var nm = pname(id);
    return '<button type="button" class="ai-mv" data-ax="' + dir + '" data-axi="' + id + '" aria-label="' + E((dir === 'up' ? 'تقديم ' : 'تأخير ') + nm) + '"' + (off ? ' disabled' : '') + '>' + icon(dir === 'up' ? 'caret-up' : 'caret-down') + '</button>';
  }
  function rowHtml(id, k, rows, c, s) {
    var p = AIC.prov(id), info = s.pv[id], on = consented(c, id), multi = rows.length > 1;
    return '<div class="ai-row" role="group" aria-label="' + E(p.name + (multi ? '، ' + POS[k] + ' في الترتيب' : '')) + '">' +
      '<div class="ai-rh"><b>' + E(p.name) + '</b>' + (multi ? '<span class="ai-pos" aria-hidden="true">' + (k + 1) + '</span>' : '') +
      '<span class="ai-pill' + (on ? ' on' : '') + '">' + (on ? 'شغّال' : 'غير مفعّل') + '</span></div>' +
      '<p class="ai-rm">' + E(p.co) + ' · <b dir="ltr">••••' + E(info.hint) + '</b>' + (STORE_TXT[info.store] ? ' · ' + E(STORE_TXT[info.store]) : '') + (on ? '' : '<br>محفوظ بس ما فعّلتيه بعد.') + '</p>' +
      '<div class="rw ai-ra">' + (multi ? moveBtn('up', id, k === 0) + moveBtn('down', id, k === rows.length - 1) : '') +
      (on ? btn('data-ax="test" data-axi="' + id + '"', 'تجربته', 'g') : btn('data-ax="enable" data-axi="' + id + '"', 'تفعيله', 'g')) +
      btn('data-ax="change" data-axi="' + id + '"', 'تغيير المفتاح', 'g') + holdDel('data-ax="delkey" data-axi="' + id + '"', 'حذف المفتاح') + '</div></div>';
  }
  /* the key box: which service, where to get a key, what it costs, and the box itself (the consent and the save button come lower, after the choices they refer to) */
  function keyFormHtml(fm) {
    var p = AIC.prov(fm.id), u = ST.setup, h = '';
    if (fm.ids && fm.ids.length > 1) {
      h += '<div role="radiogroup" aria-label="الخدمة">' + fm.ids.map(function (id) {
        var q = AIC.prov(id);
        return radio('pvsel', id, fm.id, q.name, q.co + (q.free ? ' · فيه باقة مجانية' : ''));
      }).join('') + '</div>';
    }
    if (fm.kind === 'enable') return h;
    return h + '<label for="ai-key" style="display:block;margin-top:12px">' + E(fm.kind === 'change' ? 'لصق مفتاح ' + p.name + ' الجديد هنا' : 'لصق مفتاح ' + p.name + ' هنا') + '</label>' +
      '<div class="ai-kr"><input id="ai-key" type="' + (u.reveal ? 'text' : 'password') + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="' + E(p.ph) + '" aria-describedby="ai-ms">' +
      '<button type="button" data-ax="reveal" aria-label="' + (u.reveal ? 'إخفاء المفتاح' : 'إظهار المفتاح') + '">' + icon(u.reveal ? 'eye-off' : 'eye') + '</button></div>' +
      '<div class="rw">' + btn('data-ax="getkey" data-axi="' + p.id + '"', icon('key') + ' فتح صفحة المفاتيح عند ' + E(p.co), 'g') + (fm.kind === 'new' ? '' : btn('data-ax="cancel"', 'إلغاء', 'g')) + '</div>' +
      '<p class="ai-pay">' + E(p.pay) + '</p>' +
      '<details><summary>كيف أحصل على مفتاح؟</summary><ol class="ai-ul">' + p.steps.map(function (t) { return '<li>' + E(t) + '</li>'; }).join('') + '</ol></details>';
  }
  function consentHtml(fm, c) {
    var p = AIC.prov(fm.id), u = ST.setup, on = consented(c, fm.id) || u.tick,
      txt = 'فهمت اللي يُرسل وأوافق أن أسئلتي (وأرقام ميزانيتي حسب اختياري فوق) تروح إلى ' + p.co + ' بمفتاحي.' +
        (p.free ? ' وأفهم أن ما يُرسل عبر الباقة المجانية قد تستخدمه ' + p.co + ' لتحسين منتجاتها.' : '');
    return '<div class="card"><label class="ai-ok" for="ai-ok"><input id="ai-ok" type="checkbox"' + (on ? ' checked' : '') + '><span>' + E(txt) + '</span></label>' +
      '<div class="rw">' + btn('data-ax="save" id="ai-save"' + (u.checking ? ' disabled' : ''),
        fm.kind === 'enable' ? 'تفعيل المساعد' : fm.kind === 'add' ? 'حفظ وإضافة' : fm.kind === 'change' ? 'حفظ المفتاح' : 'حفظ وبدء') + '</div></div>';
  }
  function modelRadio(tier, c, ids) {
    var one = ids.length === 1, extra = '';
    if (!one) {
      extra = '<span class="ai-mdl">' + ids.map(function (id) {
        var n = pname(id), m = AIC.modelName(id, tier);
        return '<bdi dir="ltr">' + E(m.indexOf(n) === 0 ? m : n + ': ' + m) + '</bdi>';
      }).join('') + '</span>';
    }
    return radio('mdl', tier, c.m, AIC.MODEL_INFO[tier].t + (one ? ' · ' + AIC.modelName(ids[0], tier) : ''), ids.indexOf('gemini') >= 0 ? AIC.MODEL_INFO[tier].g : AIC.MODEL_INFO[tier].s, extra);
  }
  function setupHtml() {
    var s = status(), c = cfg(), u = ST.setup, rows = rowIds(s, c), act = AIC.activeOrder(c, haveKeys(s)), fm = formFor(s, c, rows);
    var h = act.length ? '<button type="button" class="ai-bk" data-ax="back">رجوع</button>' : '';
    if (s.na) return h + '<div class="card"><h3>' + icon('sparkle') + ' مساعد فيّاض</h3><p>المساعد يشتغل داخل تطبيق الجوال بس.</p></div>';
    h += '<div class="card"><h3>' + icon('sparkle') + ' مساعد فيّاض</h3>' +
      '<p>المساعد يستخدم الذكاء الاصطناعي من خدمة تضيفينها بمفتاحك الخاص: Claude من Anthropic، أو ChatGPT من OpenAI، أو Gemini من Google. فيّاض ما يأخذ منك شي ولا فيه سيرفر بيننا: الأسئلة تروح من جوالك إلى الخدمة مباشرة، والفاتورة تنزل على حسابك عندها حسب الاستخدام.</p>' +
      '<ul class="ai-ul"><li>تقدرين تضيفين أكثر من خدمة وترتّبينها من الأفضل للأقل. لو الأولى ما ردت (خلص الرصيد، رفضت المفتاح، أو كانت مشغولة) يجرّب فيّاض اللي بعدها لحاله.</li>' +
      '<li>اللي يُرسل: سؤالك، وحسب اختيارك تحت: أرقام الفترة اللي قدامك. أرقام الحسابات والآيبان والإيميلات والروابط تنحذف من أسماء البنود قبل الإرسال.</li>' +
      '<li>الأجوبة ممكن تخطئ. هي معلومات عامة وليست استشارة مالية أو نصيحة استثمار.</li>' +
      '<li>المحادثة تنمسح لما تسكرين التطبيق.</li></ul></div>';
    h += '<div class="card"><h3>' + icon('key') + (rows.length ? ' الخدمات' : ' المفتاح') + '</h3>';
    var msgBox = '<div class="ai-ms' + (u.bad ? ' bad' : '') + '" id="ai-ms" role="status" aria-live="polite">' + E(u.msg) + '</div>';
    if (rows.length) {
      h += '<div class="ai-svc">' + rows.map(function (id, k) { return rowHtml(id, k, rows, c, s); }).join('') + '</div>';
      if (act.length > 1) h += '<p class="ai-pay">الترتيب الحالي: ' + E(AIC.orderText(act)) + '. يسأل فيّاض الأولى، ولو ما ردت يجرّب اللي بعدها.</p>';
    }
    if (fm) h += keyFormHtml(fm);
    else {
      h += msgBox;                       // no key box open: what she just did (try, move, delete) is answered right under the list
      if (rows.length < AIC.PROVIDERS.length) h += '<div class="rw">' + btn('data-ax="add"', icon('plus') + ' إضافة خدمة', 'g') + '</div>';
    }
    var mids = rows.length ? rows : [fm ? fm.id : 'anthropic'];
    h += '</div><div class="card"><h3>' + icon('lock') + ' وش يشوف المساعد؟</h3><div role="radiogroup" aria-label="وش يشوف المساعد">' +
      AIC.LEVELS.map(function (k) { return radio('lvl', k, c.c, AIC.LEVEL_INFO[k].t, AIC.LEVEL_INFO[k].s); }).join('') + '</div>' +
      '<h3 style="margin-top:16px">' + icon('sparkle') + ' النموذج</h3><div role="radiogroup" aria-label="النموذج">' +
      modelRadio('fast', c, mids) + modelRadio('smart', c, mids) + '</div>' +
      (mids.indexOf('gemini') >= 0 ? '<p class="ai-pay">Gemini: ما نعرض تكلفته تحت الرد. راجعي استخدامك في Google AI Studio.</p>' : '') + '</div>';
    if (fm) h += consentHtml(fm, c) + msgBox;
    return h +
      (u.checking ? '' : '<div class="ai-fn">لو حذفتي المفتاح من هنا يُمسح من جوالك، وتقدرين تلغينه من حسابك عند الخدمة بأي وقت.</div>');
  }

  /* ---------- the card on the Month page, and the row in settings ---------- */
  function card() {
    try {
      var c = cfg(), s = status();
      if (!c.card || s.na) return '';
      var rd = ready();
      return '<div class="card"><div class="ai-cd"><div class="ai-bd ai-tw">' + icon('sparkle') + '</div><div><h3>سؤال فيّاض</h3><p>' +
        (rd ? 'اسألي عن صرفك، تعلّمي، أو اعرفي أخبار اليوم.' : 'مساعد ذكي يشرح لك صرفك ويعلّمك ويلخّص الأخبار. يشتغل بمفتاحك أنتِ من Claude أو ChatGPT أو Gemini.') + '</p></div></div>' +
        (rd ? '<div class="ai-ch">' + startersHtml(3) + '</div><div class="rw">' + btn('data-ax="open"', icon('chat') + ' فتح المحادثة', 'g') + '</div>'
            : '<div class="rw">' + btn('data-ax="open"', 'تجربة المساعد') + '</div>') + '</div>';
    } catch (e) { return ''; }
  }
  function settingsHtml() {
    try {
      var s = status(), c = cfg();
      if (s.na) return '';
      var rd = ready(), act = active(s), sub;
      if (act.length > 1) sub = 'الخدمات: ' + E(AIC.orderText(act)) + ' · ' + E(AIC.LEVEL_INFO[c.c].t);
      else if (s.has) sub = 'المفتاح محفوظ ••••' + E(s.hint) + ' · ' + E(AIC.LEVEL_INFO[c.c].t);
      else sub = 'يحتاج مفتاح من Claude أو ChatGPT أو Gemini';
      return '<h3 style="margin-top:14px">' + icon('sparkle') + ' المساعد الذكي</h3>' +
        '<div class="swr"><span><b>' + (rd ? 'شغّال' : 'مو مفعّل') + '</b><small class="mut">' + sub + '</small></span></div>' +
        '<div class="rw" style="margin-top:8px">' + (rd ? btn('data-ax="open"', 'فتح المساعد') : '') + btn('data-ax="setup"', 'إعدادات المساعد', 'g') + '</div>' +
        '<div class="swr"><span><b id="aicl">كارد المساعد في صفحة الشهر</b><small class="mut">سؤال بضغطة من صفحة الشهر</small></span>' +
        '<button class="ink" id="aicard" type="button" role="switch" aria-checked="' + (c.card === 1) + '" aria-labelledby="aicl"><span class="ink-fill"></span><span class="ink-knob"></span></button></div>';
    } catch (e) { return ''; }
  }
  function wireSettings() {
    try {
      var sw = byId('aicard');
      if (!sw) return;
      sw.onclick = function () { var was = cfg().card === 1; setCfg({ card: was ? 0 : 1 }); render(); if (typeof swPlay === 'function') swPlay('aicard', was); };
    } catch (e) { }
  }

  /* ---------- the panel: one full-screen dialog on <body>, so the page's own redraws never touch it ---------- */
  var PANEL = null, INERT = [], hintT = 0;
  var TABS = [['chat', 'محادثة', 'chat'], ['learn', 'التعلّم', 'learn'], ['news', 'الأخبار', 'news']];
  var SETUP_SUB = 'المفتاح والخصوصية والنموذج';

  /* the card on the Month page needs the styles before the panel ever opens */
  function injectCss() {
    if (byId('ai-css')) return;
    var st = DOC.createElement('style'); st.id = 'ai-css'; st.textContent = CSS; DOC.head.appendChild(st);
  }
  function ensurePanel() {
    if (PANEL && PANEL.isConnected) return PANEL;
    injectCss();
    var p = DOC.createElement('div');
    p.id = 'ai-p'; p.className = 'ai-p'; p.hidden = true;
    p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); p.setAttribute('aria-labelledby', 'ai-tt');
    p.innerHTML = '<div class="ai-h"><button type="button" class="ai-hb" data-ax="close" aria-label="سكّري المساعد">' + icon('close') + '</button>' +
      '<div class="ai-ht"><b id="ai-tt"></b><small id="ai-st" role="status"></small></div>' +
      '<button type="button" class="ai-hb" id="ai-gr" data-ax="setup" aria-label="إعدادات المساعد">' + icon('gear') + '</button></div>' +
      '<div class="ai-tabs" id="ai-tb" role="tablist" aria-label="أقسام المساعد"></div>' +
      '<div class="ai-b" id="ai-bd" tabindex="-1"></div><div class="ai-f" id="ai-ft" hidden></div>';
    DOC.body.appendChild(p);
    p.addEventListener('input', onInput);
    p.addEventListener('change', onChange);
    p.addEventListener('keydown', onKey);
    p.addEventListener('scroll', onScroll, true);
    PANEL = p;
    return p;
  }

  /* ---------- painting ---------- */
  function paintHead() {
    var tt = byId('ai-tt'), st = byId('ai-st');
    if (!tt || !st) return;
    var s = ST.view === 'setup';
    tt.textContent = s ? 'إعدادات المساعد' : 'مساعد فيّاض';
    st.textContent = s ? SETUP_SUB : subtitle();
    var gr = byId('ai-gr'); if (gr) gr.style.visibility = s ? 'hidden' : '';
  }
  function hint(msg) {
    var st = byId('ai-st'); if (!st) return;
    st.textContent = msg;
    clearTimeout(hintT);
    hintT = setTimeout(paintHead, 3500);
  }
  function paintTabs() {
    var tb = byId('ai-tb'); if (!tb) return;
    tb.hidden = ST.view === 'setup';
    if (tb.hidden) { tb.innerHTML = ''; return; }
    tb.innerHTML = TABS.map(function (t) {
      var on = ST.view === t[0];
      return '<button type="button" role="tab" id="ai-tab-' + t[0] + '" aria-selected="' + on + '" aria-controls="ai-bd" tabindex="' + (on ? 0 : -1) + '" data-ax="tab" data-axi="' + t[0] + '">' + icon(t[2]) + E(t[1]) + '</button>';
    }).join('');
  }
  function paintBody() {
    var bd = byId('ai-bd'); if (!bd) return;
    var v = ST.view;
    bd.innerHTML = v === 'chat' ? chatHtml() : v === 'learn' ? learnHtml() : v === 'news' ? newsHtml() : setupHtml();
    if (v === 'setup') { bd.setAttribute('role', 'region'); bd.setAttribute('aria-label', 'إعدادات المساعد'); bd.removeAttribute('aria-labelledby'); }
    else { bd.setAttribute('role', 'tabpanel'); bd.setAttribute('aria-labelledby', 'ai-tab-' + v); bd.removeAttribute('aria-label'); }
    if (v === 'chat') { ST.stick = true; bd.scrollTop = bd.scrollHeight; } else bd.scrollTop = 0;
  }
  function growBox(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.max(46, Math.min(ta.scrollHeight, 132)) + 'px';
  }
  /* the text box stays put (what she is typing, the keyboard); only the send / stop button changes */
  function syncComposer() {
    var ft = byId('ai-ft'); if (!ft) return;
    var on = ST.view === 'chat' && ready();
    ft.hidden = !on;
    if (!on) { ft.innerHTML = ''; return; }
    var ta = byId('ai-in');
    if (!ta) { ft.innerHTML = composerHtml(); return; }
    var b = ft.querySelector('.ai-sd'), want = isChatBusy() ? 'stop' : 'send';
    if (b && b.getAttribute('data-ax') !== want) {
      var had = DOC.activeElement === b, d = DOC.createElement('div');
      d.innerHTML = sendBtnHtml();
      b.parentNode.replaceChild(d.firstChild, b);
      if (had) { try { ta.focus({ preventScroll: true }); } catch (e) { } }
    }
  }
  function paintAll() { paintHead(); paintTabs(); paintBody(); syncComposer(); }

  /* ---------- open, close, back ---------- */
  function show(view) {
    if (view !== 'setup' && !ready()) view = 'setup';
    if (view === 'setup' && ST.view !== 'setup') ST.from = ST.view;
    ST.view = view;
    if (ST.open) paintAll();
  }
  function open(view, opener) {
    try {
      var p = ensurePanel();
      if (!ST.open) {
        ST.opener = opener || DOC.activeElement || null;
        ST.open = true; p.hidden = false; INERT = [];
        Array.prototype.forEach.call(DOC.body.children, function (c) {
          if (c === p || /^(SCRIPT|STYLE|LINK)$/.test(c.tagName) || c.inert) return;
          try { c.inert = true; INERT.push(c); } catch (e) { }
        });
      }
      var want = view || (ST.view === 'setup' ? ST.from : ST.view) || 'chat';
      if (!ready()) want = 'setup';
      if (want === 'setup' && ST.view !== 'setup') ST.from = ST.view;
      ST.view = want;
      paintAll();
      var bd = byId('ai-bd'); if (bd) bd.focus({ preventScroll: true });
    } catch (e) { }
  }
  function close() {
    if (!ST.open) return;
    ST.open = false;
    if (PANEL) PANEL.hidden = true;
    INERT.forEach(function (c) { try { c.inert = false; } catch (e) { } });
    INERT = [];
    var o = ST.opener; ST.opener = null;
    try { if (o && o.isConnected && typeof o.focus === 'function') o.focus({ preventScroll: true }); } catch (e) { }
  }
  function back() {
    if (!ST.open) return false;
    if (ST.view === 'setup' && ready()) show(ST.from && ST.from !== 'setup' ? ST.from : 'chat');
    else close();
    return true;
  }
  var prevBack = W.spBack;
  W.spBack = function () { if (ST.open) return back(); return typeof prevBack === 'function' ? prevBack.apply(this, arguments) : false; };

  /* ---------- keyboard ---------- */
  function focusables() {
    return Array.prototype.filter.call(PANEL.querySelectorAll('button,input,textarea,select,summary,[tabindex]'), function (x) {
      return !x.disabled && x.tabIndex >= 0 && x.offsetParent !== null;
    });
  }
  function trapTab(e) {
    var f = focusables(); if (!f.length) return;
    var i = f.indexOf(DOC.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && (i < 0 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
  }
  function tabArrow(e, t) {
    var rtl = W.getComputedStyle(DOC.documentElement).direction === 'rtl', ix = 0, i;
    var step = (e.key === 'ArrowLeft') === rtl ? 1 : -1;
    for (i = 0; i < TABS.length; i++) if (TABS[i][0] === t.getAttribute('data-axi')) ix = i;
    var nx = TABS[(ix + step + TABS.length) % TABS.length][0];
    e.preventDefault(); show(nx);
    var nb = byId('ai-tab-' + nx); if (nb) nb.focus();
  }
  function onKey(e) {
    var t = e.target, k = e.key;
    if (k === 'Escape') { e.preventDefault(); back(); return; }
    if (k === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && t && t.id === 'ai-in') { e.preventDefault(); submit(); return; }
    if (k === 'Tab') trapTab(e);
    else if ((k === 'ArrowLeft' || k === 'ArrowRight') && t && t.getAttribute && t.getAttribute('role') === 'tab') tabArrow(e, t);
  }
  function onInput(e) { if (e.target && e.target.id === 'ai-in') growBox(e.target); }
  /* the agreement box keeps its state across redraws of the setup screen */
  function onChange(e) { if (e.target && e.target.id === 'ai-ok') ST.setup.tick = !!e.target.checked; }
  function onScroll(e) {
    var b = e.target;
    if (b && b.id === 'ai-bd') ST.stick = b.scrollHeight - b.scrollTop - b.clientHeight < 90;
  }

  /* ---------- the conversation ---------- */
  var NEWS_Q = 'لخّصي لي أخبار اليوم باختصار.';
  ST.after = null;                       // a question to send once the setup finishes (the analysis button used before the key exists)

  function parse(s) { try { var o = JSON.parse(s); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function stopPaint() { if (ST.paintQ) { W.cancelAnimationFrame(ST.paintQ); ST.paintQ = 0; } }
  function scrollEnd() { var bd = byId('ai-bd'); if (bd && ST.stick) bd.scrollTop = bd.scrollHeight; }
  function paintTurn(i) {
    ST.paintQ = 0;
    if (!ST.open || ST.view !== 'chat') return;
    var el = byId('ai-a' + i), t = ST.convo[i];
    if (!el || !t) return;
    var live = isLive(i);
    el.innerHTML = answerHtml(t, live, i === ST.convo.length - 1);
    if (live) el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy');
    scrollEnd();
  }
  function queuePaint(i) {               // at most one repaint a frame while the text streams in
    if (ST.paintQ) return;
    ST.paintQ = W.requestAnimationFrame(function () { paintTurn(i); });
  }
  function finishChat(turn, i) {
    if (ST.busy && ST.busy.turn === turn) ST.busy = null;
    stopPaint();
    paintTurn(i);
    syncComposer();
  }
  function onChat(turn, kind, payload) {
    var i = ST.convo.indexOf(turn);
    if (i < 0) return;
    if (kind === 'd') { turn.a += payload; queuePaint(i); return; }
    var o = parse(payload), w;
    if (kind === 's') {                  // a service did not answer and the next one was asked
      w = AIC.switchText(o);
      if (w && turn.sw.length < 3) turn.sw.push(w);
      queuePaint(i);
      return;
    }
    if (kind === 'x') {
      turn.done = true; turn.stop = String(o.stop || '');
      turn.pv = AIC.prov(o.pv) ? o.pv : '';
      turn.cost = AIC.costText(turn.model, o.in, o.out, o.pv);
      if (!turn.a && turn.stop !== 'refusal') { turn.done = false; turn.err = AIC.errText({ type: 'bad_response', pv: o.pv }); }
    } else turn.err = AIC.errText(o);
    finishChat(turn, i);
  }
  function send(q, mode) {
    q = String(q == null ? '' : q).trim();
    if (!q || ST.busy || !ready()) return false;
    mode = mode || ST.mode;
    var model = cfg().m, ctx = context(), act = active();
    var pairs = ST.convo.filter(function (t) { return t.done && !t.err && t.a; }).map(function (t) { return { u: t.u, a: t.a }; });
    var turn = { u: q, a: '', mode: mode, model: model, done: false, stopped: false, err: null, cost: '', stop: '', ctxFail: !ctx.ok, sw: [], np: act.length, pv: '' };
    var req = { mode: mode, model: model, msgs: AIC.payloadMsgs(pairs, q, 10, 30000), ctx: ctx.text, prov: act };
    ST.convo.push(turn);
    if (mode === 'analysis') ST.mode = 'chat';
    ST.busy = { kind: 'chat', id: null, turn: turn };
    ST.stick = true;
    if (ST.open) { ST.view = 'chat'; paintAll(); }
    ST.busy.id = NAT.aiAsk(req, function (kind, payload) { onChat(turn, kind, payload); });
    return true;
  }
  function submit() {
    var ta = byId('ai-in'); if (!ta) return;
    var q = ta.value.trim(); if (!q) return;
    if (ST.busy) { hint('انتظري الرد الحالي يخلص أو أوقفيه.'); return; }
    if (send(q)) { ta.value = ''; growBox(ta); }
  }
  function stop() {
    var b = ST.busy;
    if (!b || b.kind !== 'chat') return;
    NAT.aiCancel(b.id);
    var t = b.turn, i = ST.convo.indexOf(t);
    ST.busy = null; stopPaint();
    if (i < 0) { syncComposer(); return; }
    if (!t.a) {                          // nothing had arrived yet: give the question back
      ST.convo.splice(i, 1);
      paintBody(); syncComposer();
      var ta = byId('ai-in');
      if (ta) { ta.value = t.u; growBox(ta); ta.focus(); }
      return;
    }
    t.stopped = true; t.done = true;
    paintTurn(i); syncComposer();
  }
  function retry() {
    var i = ST.convo.length - 1, t = ST.convo[i];
    if (ST.busy || !t || !t.err) return;
    if (!ready()) { show('setup'); return; }
    ST.convo.splice(i, 1);
    send(t.u, t.mode);
  }
  function clearChat() {
    var b = ST.busy;
    if (b && b.kind === 'chat') { NAT.aiCancel(b.id); ST.busy = null; }
    stopPaint();
    ST.convo = []; ST.mode = 'chat'; ST.view = 'chat';
    if (ST.open) paintAll();
  }
  function ask(ix, el) {
    var s = starters()[ix | 0];
    if (!s) return;
    if (!ST.open) open('chat', el);
    if (ST.view !== 'chat') show('chat');
    if (ST.busy) { hint('انتظري الرد الحالي يخلص أو أوقفيه.'); return; }
    send(gt(s.q));
  }
  function topic(ix) {
    var tp = AIC.TOPICS[ix | 0];
    if (!tp) return;
    if (ST.busy) { hint('انتظري الرد الحالي يخلص أو أوقفيه.'); return; }
    ST.convo = []; ST.mode = 'learn';
    send(gt(tp.q), 'learn');
  }

  /* ---------- the news summary ---------- */
  function freshNews() { return { status: 'idle', text: '', at: 0, err: null, n: 0, failed: 0, cost: '', digest: null, hl: false, model: 'fast', sw: [], np: 0, pv: '' }; }
  function paintNews() {
    if (!ST.open || ST.view !== 'news') return;
    var bd = byId('ai-bd'), y = bd ? bd.scrollTop : 0;
    paintBody();
    if (bd) bd.scrollTop = y;
  }
  function paintNewsText() {
    ST.paintQ = 0;
    if (!ST.open || ST.view !== 'news') return;
    var el = byId('ai-nw');
    if (el) el.innerHTML = newsBody(); else paintNews();
  }
  function newsFail(n, er) {
    n.status = 'error'; n.err = er;
    if (er.a === 'clear') er.a = 'retry';
    ST.busy = null; stopPaint(); paintNews();
  }
  function onNews(token, n, kind, payload) {
    if (ST.news !== n) return;
    if (kind === 'd') { n.text += payload; if (!ST.paintQ) ST.paintQ = W.requestAnimationFrame(paintNewsText); return; }
    var o = parse(payload), w;
    if (kind === 's') {
      w = AIC.switchText(o);
      if (w && n.sw.length < 3) n.sw.push(w);
      if (!ST.paintQ) ST.paintQ = W.requestAnimationFrame(paintNewsText);
      return;
    }
    if (kind === 'x') {
      n.status = 'done'; n.pv = AIC.prov(o.pv) ? o.pv : ''; n.cost = AIC.costText(n.model, o.in, o.out, o.pv);
      if (!n.text) return newsFail(n, AIC.errText({ type: 'bad_response', pv: o.pv }));
    } else return newsFail(n, AIC.errText(o));
    if (ST.busy === token) ST.busy = null;
    stopPaint(); paintNews();
  }
  function loadNews(force) {
    if (!ready()) { show('setup'); return; }
    if (ST.busy) { hint('فيه طلب شغّال الحين. انتظري ثواني.'); return; }
    var n = ST.news = freshNews(), token = { kind: 'news', id: null };
    n.status = 'fetching'; n.model = cfg().m; n.np = active().length; ST.busy = token;
    paintNews();
    var NOW = { t: 'ما قدرنا نجيب الأخبار الحين. تأكدي من الإنترنت وجرّبي مرة ثانية.', a: 'retry', d: '', rid: '' };
    try {
      if (!(W.MK && W.MK.digest)) { newsFail(n, NOW); return; }
      W.MK.digest(null, function (dg, failed) {
        if (ST.busy !== token || ST.news !== n) return;
        dg = dg || [];
        n.digest = dg; n.failed = failed | 0;
        n.n = dg.reduce(function (a, g) { return a + g.items.length; }, 0);
        var txt = AIC.newsText(dg);
        if (!txt) { newsFail(n, NOW); return; }
        var act = active();
        if (!act.length) { newsFail(n, AIC.errText({ type: 'no_key' })); return; }
        n.np = act.length;
        n.status = 'streaming'; n.at = Date.now(); paintNews();
        token.id = NAT.aiAsk({ mode: 'news', model: n.model, msgs: [{ r: 'u', t: gt(NEWS_Q) }], ctx: '', news: txt, prov: act }, function (kind, payload) { onNews(token, n, kind, payload); });
      }, !!force);
    } catch (e) { newsFail(n, NOW); }
  }

  /* ---------- the keys: one per service, saved once, checked with a tiny request, never shown again ---------- */
  function freshSetup() { return { msg: '', bad: false, checking: false, change: '', add: false, enable: '', sel: '', reveal: false, tick: false, show: false }; }
  function setMsg(msg, bad, checking) {
    var u = ST.setup; u.msg = msg || ''; u.bad = !!bad; u.checking = !!checking; u.show = !!u.msg;
    var m = byId('ai-ms'); if (m) { m.textContent = u.msg; m.className = 'ai-ms' + (u.bad ? ' bad' : ''); }
    var b = byId('ai-save'); if (b) b.disabled = !!checking;
  }
  /* a message that was just set: if it is outside the visible part of the screen, scroll just enough to show it (and no more).
     The cards slide up by 18px while they appear, so the line counts as visible only with a 24px margin at both edges; it stays whole once they settle */
  function showMsg() {
    var u = ST.setup, m = byId('ai-ms'), bd = byId('ai-bd'), r, q;
    if (!u.show) return;
    u.show = false;
    if (!m || !bd || !u.msg || !ST.open || ST.view !== 'setup') return;
    r = m.getBoundingClientRect(); q = bd.getBoundingClientRect();
    if (r.bottom > q.bottom - 24 || r.top < q.top + 24) { try { m.scrollIntoView({ block: 'nearest' }); } catch (e) { } }
  }
  function refreshPage() { try { if (typeof render === 'function') render(); } catch (e) { } }
  /* repaint the setup screen where she is: same scroll place, same control focused, and whatever she typed in the key box stays in the box */
  function paintSetup(focusSel) {
    if (!ST.open || ST.view !== 'setup') return;
    var bd = byId('ai-bd'), y = bd ? bd.scrollTop : 0, el;
    paintBody();
    if (bd) bd.scrollTop = y;
    if (focusSel) { el = PANEL.querySelector(focusSel); if (el && !el.disabled) { try { el.focus({ preventScroll: true }); } catch (e) { } } }
    showMsg();
  }
  function focusForm() {
    var el = byId('ai-key') || byId('ai-ok');
    if (el) { try { el.focus(); if (el.scrollIntoView) el.scrollIntoView({ block: 'center' }); } catch (e) { } }
  }
  function afterEnable() {
    ST.setup = freshSetup(); ST.view = 'chat'; ST.from = 'chat';
    if (ST.open) paintAll();
    refreshPage();
    var a = ST.after; ST.after = null;
    if (a) { ST.convo = []; ST.mode = 'chat'; send(gt(a.q), a.mode); }
  }
  function addTo(list, id) { return list.indexOf(id) < 0 ? list.concat([id]) : list; }
  function without(list, id) { return list.filter(function (x) { return x !== id; }); }
  /* the key is gone from the phone: so are her agreement for that service and its place in the order */
  function forget(id) { var c = cfg(); setCfg({ pv: without(c.pv, id), okp: without(c.okp, id) }); }
  /* did the service refuse the key itself? (not a missing balance, a busy service or a lost connection) */
  function rejected(o) {
    var st = o.status | 0, ty = String(o.type || '');
    if (st === 401 || ty === 'authentication_error' || ty === 'unauthenticated') return true;
    return o.kind === 'key' && st !== 403 && ty !== 'permission_error' && ty !== 'permission_denied';
  }
  function onPing(token, kind, payload) {
    if (kind === 'd' || kind === 's' || ST.busy !== token) return;
    ST.busy = null;
    var id = token.pv, p = AIC.prov(id), u = ST.setup, c, pos;
    if (!p) { setMsg('', false, false); return; }
    if (kind === 'x') {
      if (token.test) { setMsg(p.name + ' شغّال ورد على التجربة.', false, false); showMsg(); return; }
      c = cfg(); setCfg({ pv: addTo(c.pv, id), okp: addTo(c.okp, id) });
      if (token.stay) {                  // another service was already working: she stays here and sees where the new one stands
        pos = rowIds(status(), cfg()).indexOf(id);
        u.add = false; u.change = ''; u.enable = ''; u.tick = false; u.sel = '';
        setMsg(p.name + ' جاهز. ترتيبه الحين ' + (POS[pos] || '') + '، وتقدرين تغيّرينه بالأسهم.', false, false);
        paintSetup(); refreshPage();
        return;
      }
      afterEnable();
      return;
    }
    var o = parse(payload), er = AIC.errText(o);
    if (rejected(o)) {
      NAT.aiClearKeyFor(id); forget(id);
      u.change = ''; u.enable = ''; u.sel = id; u.tick = false;
      u.add = rowIds(status(), cfg()).length > 0;
      setMsg('رفضت ' + p.co + ' هذا المفتاح. تأكدي إنك نسختيه كامل وإنه ما انحذف أو انتهى، وجرّبي مفتاح جديد.', true, false);
      paintSetup(); refreshPage();
      return;
    }
    setMsg(er.t + (er.d ? ' ' + er.d : ''), true, false); showMsg();
  }
  /* she pasted another service's key: say which one it is and, if that service is not added yet, switch the box to it with what she pasted still in it */
  function wrongBox(fm, other) {
    var u = ST.setup, a = AIC.prov(fm.id), b = AIC.prov(other), rows = rowIds(status(), cfg()), inp, raw;
    if (fm.kind === 'change') { setMsg('هذا مفتاح ' + b.name + ' مو ' + a.name + '. الصقي مفتاح ' + a.name + ' الجديد.', true, false); showMsg(); return; }
    if (rows.indexOf(other) >= 0) { setMsg('هذا مفتاح ' + b.name + ' وهو مضاف عندك. لو تبين تغيّرينه اضغطي «تغيير المفتاح» عند ' + b.name + '.', true, false); showMsg(); return; }
    inp = byId('ai-key'); raw = inp ? inp.value : '';
    u.sel = other; u.tick = false;
    setMsg('هذا مفتاح ' + b.name + ' مو ' + a.name + '. حوّلنا الخيار لـ ' + b.name + '. اقرئي الموافقة تحت وعلّمي عليها وكمّلي.', true, false);
    paintSetup('#ai-ok');
    inp = byId('ai-key'); if (inp && raw) inp.value = raw;
    raw = '';
  }
  function saveSetup() {
    var u = ST.setup;
    if (u.checking) return;
    if (ST.busy) { setMsg('فيه طلب شغّال الحين. انتظري ثواني وجرّبي مرة ثانية.', true, false); showMsg(); return; }
    var s = status(), c = cfg(), fm = formFor(s, c, rowIds(s, c));
    if (!fm) return;
    var p = AIC.prov(fm.id), ok = byId('ai-ok'), was = ready();
    if (ok && !ok.checked) { setMsg('علّمي على الموافقة فوق عشان نكمّل.', true, false); ok.focus(); showMsg(); return; }
    u.tick = true;
    if (fm.kind !== 'enable') {
      var inp = byId('ai-key'), raw = inp ? inp.value.trim() : '';
      if (!raw) { setMsg('الصقي المفتاح أولًا.', true, false); if (inp) inp.focus(); showMsg(); return; }
      var r = String(NAT.aiSetKeyFor(fm.id, raw));
      raw = '';
      if (r === 'bad_format') { setMsg('هذا ما يشبه مفتاح ' + p.name + '. المفتاح يبدأ بـ ' + p.start + ' وما فيه مسافات. انسخيه كامل من صفحة المفاتيح.', true, false); showMsg(); return; }
      if (r.slice(0, 6) === 'other:' && AIC.prov(r.slice(6)) && r.slice(6) !== fm.id) { wrongBox(fm, r.slice(6)); return; }
      if (r !== 'ok') { setMsg('ما قدرنا نحفظ المفتاح في جوالك. جرّبي مرة ثانية.', true, false); showMsg(); return; }
      if (inp) inp.value = '';
      setCfg({ pv: addTo(cfg().pv, fm.id) });
      u.change = ''; u.add = false; u.sel = ''; u.enable = fm.id;
      setMsg('نتأكد من المفتاح…', false, true);
      paintSetup();                      // the box gives way to "key saved", whatever the check says
    }
    setMsg('نتأكد من المفتاح…', false, true);
    var token = { kind: 'ping', id: null, pv: fm.id, stay: was && fm.kind !== 'change' };
    ST.busy = token;
    token.id = NAT.aiAsk({ mode: 'ping', model: 'fast', msgs: [], ctx: '', prov: [fm.id] }, function (k, payload) { onPing(token, k, payload); });
  }
  /* the "try it" button on a service: the same tiny request, to that service only */
  function testKey(id) {
    var u = ST.setup, p = AIC.prov(id);
    if (!p || u.checking) return;
    if (ST.busy) { setMsg('فيه طلب شغّال الحين. انتظري ثواني وجرّبي مرة ثانية.', true, false); showMsg(); return; }
    setMsg('نجرّب ' + p.name + '…', false, true); showMsg();
    var token = { kind: 'ping', id: null, pv: id, test: true };
    ST.busy = token;
    token.id = NAT.aiAsk({ mode: 'ping', model: 'fast', msgs: [], ctx: '', prov: [id] }, function (k, payload) { onPing(token, k, payload); });
  }
  function moveRow(id, d) {
    var s = status(), c = cfg(), rows = rowIds(s, c), i = rows.indexOf(id), j = i + d, b;
    if (i < 0 || j < 0 || j >= rows.length) return;
    rows.splice(i, 1); rows.splice(j, 0, id);
    setCfg({ pv: rows });
    setMsg(pname(id) + ' صار ' + POS[j] + ' في الترتيب.', false, false);
    paintSetup();
    b = PANEL.querySelector('[data-ax="' + (d < 0 ? 'up' : 'down') + '"][data-axi="' + id + '"]');
    if (!b || b.disabled) b = PANEL.querySelector('[data-ax="' + (d < 0 ? 'down' : 'up') + '"][data-axi="' + id + '"]');
    if (b) { try { b.focus({ preventScroll: true }); } catch (e) { } }
    refreshPage();
  }
  function pickService(id) {
    var u = ST.setup, inp = byId('ai-key'), raw = inp ? inp.value : '', n;
    if (!AIC.prov(id)) return;
    u.sel = id; u.tick = false;
    paintSetup('[data-ax="pvsel"][data-axi="' + id + '"]');
    n = byId('ai-key'); if (n && raw) n.value = raw;
    raw = '';
  }
  /* a call the phone cancelled when a key went away: keep what already arrived, or hand the question back */
  function settleCancelled(b) {
    if (!b) return;
    if (b.kind === 'news') { ST.news = freshNews(); return; }
    if (b.kind !== 'chat') return;
    var t = b.turn, i = ST.convo.indexOf(t);
    if (i < 0) return;
    if (!t.a) ST.convo.splice(i, 1); else { t.stopped = true; t.done = true; }
  }
  function deleteKey(id) {
    var p = AIC.prov(id), b = ST.busy;
    if (!p) return;
    ST.busy = null; stopPaint();
    NAT.aiClearKeyFor(id);               // also cancels every call still running
    forget(id);
    if (ready()) settleCancelled(b);     // another service still works: the chat stays, the cancelled answer is closed
    else { ST.convo = []; ST.mode = 'chat'; ST.news = freshNews(); ST.after = null; }
    ST.setup = freshSetup(); ST.setup.msg = 'انحذف المفتاح من جوالك (' + p.name + ').'; ST.setup.show = true;
    ST.view = 'setup'; ST.from = 'chat';
    if (ST.open) { paintAll(); showMsg(); }
    refreshPage();
  }
  function setRadio(group, val) {
    if (group === 'lvl') { if (AIC.LEVELS.indexOf(val) < 0) return; setCfg({ c: val }); }
    else { if (val !== 'fast' && val !== 'smart') return; setCfg({ m: val }); }
    var c = cfg(), cur = group === 'lvl' ? c.c : c.m;
    Array.prototype.forEach.call(PANEL.querySelectorAll('[data-ax="' + group + '"]'), function (r) { r.setAttribute('aria-checked', r.getAttribute('data-axi') === cur ? 'true' : 'false'); });
    refreshPage();
  }
  function toggleReveal() {
    var u = ST.setup; u.reveal = !u.reveal;
    var inp = byId('ai-key'); if (inp) inp.type = u.reveal ? 'text' : 'password';
    var b = PANEL.querySelector('[data-ax="reveal"]');
    if (b) { b.setAttribute('aria-label', u.reveal ? 'إخفاء المفتاح' : 'إظهار المفتاح'); b.innerHTML = icon(u.reveal ? 'eye-off' : 'eye'); }
  }

  /* ---------- one click listener for every [data-ax] on the page and in the panel ---------- */
  var VIEWS = ['chat', 'learn', 'news'];
  function onDocClick(e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-ax]') : null;
    if (!el) return;
    var a = el.getAttribute('data-ax'), ix = el.getAttribute('data-axi'), gp, u;
    try {
      switch (a) {
        case 'open': open('chat', el); break;
        case 'ask': ask(ix, el); break;
        case 'tab':
          if (VIEWS.indexOf(ix) >= 0) { show(ix); var tb = byId('ai-tab-' + ix); if (tb) tb.focus(); }
          break;
        case 'close': close(); break;
        case 'back': back(); break;
        case 'setup':
          if (!ST.open || ST.view !== 'setup') ST.setup = freshSetup();
          open('setup', el);
          break;
        case 'send': submit(); break;
        case 'stop': stop(); break;
        case 'retry': retry(); break;
        case 'clear': clearChat(); break;
        case 'topic': topic(ix); break;
        case 'news': loadNews(ST.news.status !== 'idle'); break;
        case 'headlines': ST.news.hl = !ST.news.hl; paintNews(); break;
        case 'change': u = ST.setup; u.change = ix || ''; u.add = false; u.enable = ''; paintSetup(); focusForm(); break;
        case 'add': u = ST.setup; u.add = true; u.change = ''; u.enable = ''; u.sel = ''; u.tick = false; paintSetup(); focusForm(); break;
        case 'enable': u = ST.setup; u.enable = ix || ''; u.add = false; u.change = ''; paintSetup(); focusForm(); break;
        case 'cancel': u = ST.setup; u.add = false; u.change = ''; u.enable = ''; paintSetup(); break;
        case 'pvsel': pickService(ix); break;
        case 'up': moveRow(ix, -1); break;
        case 'down': moveRow(ix, 1); break;
        case 'test': testKey(ix); break;
        case 'reveal': toggleReveal(); break;
        case 'getkey': gp = AIC.prov(ix); if (gp) NAT.open(gp.url); break;
        case 'lvl': case 'mdl': setRadio(a, ix); break;
        case 'save': saveSetup(); break;
        case 'delkey': deleteKey(ix); break;
      }
    } catch (err) { setTimeout(function () { throw err; }, 0); }
  }

  /* ---------- the analysis page's button hands over to the assistant ---------- */
  function analyze(el) {
    try {
      if (status().na) return false;
      if (!ready()) { ST.after = { q: AIC.ANALYZE_Q, mode: 'analysis' }; ST.setup = freshSetup(); open('setup', el); return true; }
      open('chat', el);
      if (ST.busy) { hint('انتظري الرد الحالي يخلص أو أوقفيه.'); return true; }
      ST.convo = []; ST.mode = 'chat';
      send(gt(AIC.ANALYZE_Q), 'analysis');
      return true;
    } catch (e) { return false; }
  }
  /* after every redraw of the page: wire the settings switch, and show the analysis button inside the app */
  function rendered() {
    try {
      wireSettings();
      var b = byId('aib');
      if (b) b.hidden = !!status().na;
    } catch (e) { }
  }

  injectCss();
  ST.news = freshNews();
  ST.setup = freshSetup();
  /* one word for the settings list: null when this build has no assistant, otherwise whether it is ready (the key itself never leaves this file) */
  function summary() { try { var s = status(); if (s.na) return null; return ready() ? 'شغّال' : 'مو مفعّل'; } catch (e) { return null; } }
  W.AI = {
    card: card, settingsHtml: settingsHtml, rendered: rendered, analyze: analyze, summary: summary,
    open: function (v) { open(v || 'chat'); }, close: close, snapshot: snapshot, _state: ST
  };
  DOC.addEventListener('click', onDocClick);
})(window);
