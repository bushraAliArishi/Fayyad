// Shared setup for the assistant tests: the same fake phone as the other tests, plus a fake of the phone's AI bridge
// (key store + streaming client). The fake obeys the real contract: ids, 'd' pieces, exactly one 'x' or 'e', nothing after a cancel.
const H = require('./pet.harness.js');

function fakeAi() {
  // The fake obeys the real phone contract (AiKeyBook, AiRouter, Bridge): one key per service, an answer to a key of another service,
  // the services asked in the page's order, a switch event when one fails before any text, one 'x' or 'e' at the end, nothing after a cancel.
  var K = '__fakeai';
  var IDS = ['anthropic', 'openai', 'gemini'];
  var SHAPE = {
    anthropic: /^sk-ant-[A-Za-z0-9_-]{16,400}$/,
    openai: /^sk-(?!ant-)(?!or-)[A-Za-z0-9_-]{20,400}$/,
    gemini: /^(AIza[0-9A-Za-z_-]{30,60}|AQ\.[0-9A-Za-z._-]{20,300})$/
  };
  var MODEL = { anthropic: ['claude-haiku-5-5', 'claude-sonnet-5-5'], openai: ['gpt-6-luna', 'gpt-6.2-sol'], gemini: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'] };
  function st() { try { return JSON.parse(sessionStorage.getItem(K) || '{}'); } catch (e) { return {}; } }
  function put(o) { sessionStorage.setItem(K, JSON.stringify(o)); }
  function keys() { return st().keys || {}; }
  var live = {};
  window.__aiReqs = [];
  window.__aiLive = function () { return Object.keys(live).length; };
  var N = window.SPNative;
  var TEXT = {
    chat: ['حسب أرقامك، المتبقي **1,2', '00** ريال لين نهاية الفترة.\n\n- أول ملاحظة', ' عن الصرف\n- ثاني ملاحظة\n\n', '#### اقتراح\nقلّلي البنود المتغيرة شوي.'],
    learn: ['#### صندوق الطوارئ\n', 'هو مبلغ تحطينه جنب لوقت الحاجة.\n\n1. ابدئي بمبلغ صغير\n', '2. زيديه كل شهر\n\nمعلومات عامة وليست نصيحة استثمارية.'],
    analysis: ['ملخص: صرفك هذي الفترة **متوازن**.\n\n', '- أكبر بند الأقساط\n- فيه مساحة للادخار\n\n', 'اقتراح: خصّصي مبلغ ثابت للادخار أول ما ينزل الراتب.'],
    xss: ['<img src=x onerror="window.__xss=1">', '<script>window.__xss=2</script> ', '[لينك](javascript:window.__xss=3) و [آخر](https://example.com)\n', '`كود` **عريض**'],
    news: ['#### الذهب\n- ارتفاع طفيف في الأونصة.\n\n', '#### الاقتصاد السعودي\n- نمو في القطاع غير النفطي.\n\n', 'هذي معلومات عامة وليست نصيحة استثمارية.']
  };
  // the same sorting of failures as AiProviders.kind on the phone
  function kindOf(status, type, message) {
    var t = String(type || '').toLowerCase(), m = String(message || '').toLowerCase();
    if (status === 402 || t === 'billing_error' || t === 'insufficient_quota' || m.indexOf('credit balance is too low') >= 0) return 'credit';
    if (m.indexOf('free tier is not available') >= 0 || m.indexOf('territory not supported') >= 0 || (m.indexOf('country') >= 0 && (m.indexOf('not supported') >= 0 || m.indexOf('not available') >= 0))) return 'region';
    if (status === 401 || status === 403 || t === 'authentication_error' || t === 'permission_error' || t === 'permission_denied' || t === 'unauthenticated' ||
        m.indexOf('api key not valid') >= 0 || m.indexOf('api key expired') >= 0 || m.indexOf('invalid api key') >= 0 || m.indexOf('incorrect api key') >= 0) return 'key';
    if (status === 404 || (status === 400 && m.indexOf('model') >= 0 && (m.indexOf('not found') >= 0 || m.indexOf('does not exist') >= 0))) return 'model';
    if (status === 429 || t === 'rate_limit_error' || t === 'rate_limit_exceeded') return 'limit';
    if (status >= 500 || t === 'overloaded_error' || t === 'unavailable' || t === 'deadline_exceeded' || t === 'server_error' || t === 'timeout_error') return 'busy';
    if (status === 400 || status === 413 || status === 422) return 'request';
    if (t === 'network' || t === 'timeout' || t === 'stream_cut' || t === 'bad_response' || t === 'redirect') return 'net';
    if (t === 'refusal') return 'refusal';
    if (t === 'blocked') return 'blocked';
    return 'other';
  }
  N.aiStatus = function () {
    var k = keys(), pv = {}, top = null;
    IDS.forEach(function (id) {
      var has = !!k[id];
      pv[id] = { has: has, hint: has ? k[id].slice(-4) : '', store: has ? 'secure' : 'none' };
      if (has && !top) top = id;
    });
    return JSON.stringify({ has: !!top, hint: top ? pv[top].hint : '', store: top ? 'secure' : 'none', pv: pv });
  };
  N.aiSetKeyFor = function (pv, raw) {
    pv = String(pv); raw = String(raw);
    if (sessionStorage.getItem('__aiSetFail')) return 'failed';
    if (IDS.indexOf(pv) < 0) return 'failed';
    if (!SHAPE[pv].test(raw)) {
      for (var i = 0; i < IDS.length; i++) if (IDS[i] !== pv && SHAPE[IDS[i]].test(raw)) return 'other:' + IDS[i];
      return 'bad_format';
    }
    var s = st(); s.keys = s.keys || {}; s.keys[pv] = raw; put(s); return 'ok';
  };
  N.aiClearKeyFor = function (pv) {
    var s = st(); if (s.keys) delete s.keys[String(pv)]; put(s);
    Object.keys(live).forEach(function (id) { live[id].cancelled = true; });
    live = {};
  };
  N.aiCancel = function (id) { if (live[id]) { live[id].cancelled = true; delete live[id]; } };
  N.aiAsk = function (id, json) {
    var req = JSON.parse(json), ping = req.mode === 'ping';
    window.__aiReqs.push({ id: id, req: req });
    var rec = { cancelled: false };
    function emit(kind, p) {
      if (rec.cancelled) return;
      if (kind === 'x' || kind === 'e') delete live[id];
      window.__aiEvt(id, kind, typeof p === 'string' ? p : JSON.stringify(p));
    }
    var delay = +(sessionStorage.getItem('__aiDelay') || 25);
    var k = keys();
    var order = (Array.isArray(req.prov) && req.prov.length ? req.prov : ['anthropic']).filter(function (p, i, a) { return IDS.indexOf(p) >= 0 && k[p] && a.indexOf(p) === i; });
    if (!order.length) { setTimeout(function () { emit('e', { status: 0, type: 'no_key', message: '', rid: null, kind: 'other', pv: '', tried: [] }); }, 5); return; }
    live[id] = rec;
    function modeFor(pv) {
      var map = {};
      try { map = JSON.parse(sessionStorage.getItem(ping ? '__aiPvPing' : '__aiPvMode') || '{}'); } catch (e) { }
      return map[pv] || (ping ? (sessionStorage.getItem('__aiPing') || 'ok') : (sessionStorage.getItem('__aiMode') || 'ok'));
    }
    var ERR = {
      e401: { status: 401, type: 'authentication_error', message: 'invalid x-api-key', rid: 'req_01ABC' },
      e402: { status: 402, type: 'billing_error', message: 'Your credit balance is too low', rid: null },
      e403: { status: 403, type: 'permission_error', message: 'not allowed', rid: null },
      e429: { status: 429, type: 'rate_limit_error', message: 'rate limited', rid: 'req_01RATE' },
      e529: { status: 529, type: 'overloaded_error', message: 'Overloaded', rid: null },
      net: { status: 0, type: 'network', message: '', rid: null },
      e413: { status: 413, type: 'request_too_large', message: 'too big', rid: null },
      e400key: { status: 400, type: 'invalid_argument', message: 'API key not valid. Please pass a valid API key.', rid: null },
      region: { status: 400, type: 'failed_precondition', message: 'The free tier is not available in your country. Please enable billing on your project.', rid: null },
      e404: { status: 404, type: 'not_found_error', message: 'model: nope', rid: null }
    };
    var fell = [];
    function pump(pieces, i, end) {
      if (rec.cancelled) return;
      if (i >= pieces.length) { end(); return; }
      setTimeout(function () { emit('d', pieces[i]); pump(pieces, i + 1, end); }, delay);
    }
    function failRec(pv, e) { return { pv: pv, kind: kindOf(e.status, e.type, e.message), status: e.status, type: e.type, message: e.message }; }
    // this service failed before any text: ask the next one, or report that nothing could answer
    function failed(i, e, text) {
      var pv = order[i], f = failRec(pv, e);
      if (i + 1 < order.length) {
        emit('s', { from: pv, to: order[i + 1], kind: f.kind, status: f.status, type: f.type, message: f.message });
        fell.push(f);
        setTimeout(function () { runOne(i + 1); }, delay);
        return;
      }
      emit('e', { status: e.status, type: e.type, message: e.message, rid: e.rid || null, kind: f.kind, pv: pv, tried: fell.concat([f]) });
    }
    function runOne(i) {
      if (rec.cancelled) return;
      var pv = order[i], mode = modeFor(pv), tier = req.model === 'smart' ? 1 : 0;
      function done(stop, tin, tout) { emit('x', { stop: stop || 'end_turn', in: tin == null ? 1500 : tin, out: tout == null ? 400 : tout, pv: pv, md: MODEL[pv][tier], fell: fell.slice() }); }
      if (ERR[mode]) { setTimeout(function () { failed(i, ERR[mode]); }, delay); return; }
      if (ping) { setTimeout(function () { done('end_turn', 8, 1); }, delay); return; }
      if (mode === 'empty') { setTimeout(function () { done(); }, delay); return; }
      if (mode === 'refusal') {
        setTimeout(function () { if (i + 1 < order.length) failed(i, { status: 0, type: 'refusal', message: '', rid: null }); else done('refusal'); }, delay);
        return;
      }
      if (mode === 'cut') {
        pump(['بداية الرد ', 'وانقطع '], 0, function () {
          var e = { status: 0, type: 'stream_cut', message: '', rid: null }, f = failRec(pv, e);
          emit('e', { status: 0, type: 'stream_cut', message: '', rid: null, kind: f.kind, pv: pv, tried: fell.concat([f]) });
        });
        return;
      }
      if (mode === 'slow') {
        var many = []; for (var j = 0; j < 150; j++) many.push('كلمة' + j + ' ');
        pump(many, 0, function () { done(); }); return;
      }
      if (mode === 'xss') { pump(TEXT.xss, 0, function () { done(); }); return; }
      if (mode === 'maxtok') { pump(TEXT.chat, 0, function () { done('max_tokens'); }); return; }
      pump(TEXT[req.mode] || TEXT.chat, 0, function () { done(); });
    }
    runOne(0);
  };
}

module.exports = Object.assign({}, H, { fakeAi: fakeAi });
