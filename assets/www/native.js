/* native.js: the page's link to the phone (database, reminders, backup).
   Inside the Android app it talks to window.SPNative. In a normal browser it falls back to
   localStorage so the same page can be opened and tested on a computer. */
(function () {
  var N = window.SPNative || null;

  function dl(name, text) {
    try {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); }, 500);
      return 'تم تجهيز النسخة الاحتياطية';
    } catch (e) { return 'تعذر حفظ النسخة'; }
  }

  window.STO = {
    get: function (k) {
      if (N) { try { return N.dbGet(k); } catch (e) { return null; } }
      try { return localStorage.getItem(k); } catch (e) { return null; }
    },
    set: function (k, v) {
      if (N) { try { return !!N.dbSet(k, v); } catch (e) { return false; } }
      try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
    }
  };

  var pickCb = null;
  window.__backupPicked = function (t) { var f = pickCb; pickCb = null; if (f) f(t); };

  /* web reads for prices and news: the phone does the request (only a short list of addresses is allowed there)
     and answers with the HTTP status (0 = refused or failed) and the text */
  var httpCbs = {}, httpN = 0;
  window.__httpDone = function (id, status, text) {
    var f = httpCbs[id]; delete httpCbs[id];
    if (f) { try { f(status | 0, text == null ? '' : String(text)); } catch (e) { setTimeout(function () { throw e; }, 0); } }
  };
  function httpGet(url, cb) {
    var id = 'h' + (++httpN) + '_' + Math.floor(Math.random() * 1e6).toString(36);
    httpCbs[id] = cb;
    function fail() { var f = httpCbs[id]; delete httpCbs[id]; if (f) f(0, ''); }
    if (!N || !N.httpGet) { setTimeout(fail, 0); return id; }
    try { N.httpGet(id, String(url)); } catch (e) { setTimeout(fail, 0); return id; }
    setTimeout(fail, 35000);   // the phone gives up after 25 s; this only frees the callback if the answer never comes
    return id;
  }

  /* the assistant: the phone sends the question to Anthropic with her own key (kept encrypted on the phone) and hands the answer back
     piece by piece. Each call gets an id; events come to the callback as ('d', text piece), then exactly one ('x', {stop,in,out} as JSON)
     or ('e', {status,type,message,rid} as JSON). After aiCancel nothing more arrives. The key itself never reaches the page. */
  var aiCbs = {}, aiN = 0;
  var AI_IDLE = 100000;   // no event for this long (the phone gives up much sooner): free the screen
  function aiDrop(id) { var c = aiCbs[id]; delete aiCbs[id]; if (c) clearTimeout(c.t); return c; }
  function aiArm(id) {
    var c = aiCbs[id]; if (!c) return;
    clearTimeout(c.t);
    c.t = setTimeout(function () {
      var f = aiDrop(id);
      if (N && N.aiCancel) { try { N.aiCancel(id); } catch (e) {} }
      if (f) f.f('e', JSON.stringify({ status: 0, type: 'timeout', message: '', rid: null }));
    }, AI_IDLE);
  }
  window.__aiEvt = function (id, kind, payload) {
    var c = aiCbs[id]; if (!c) return;
    kind = String(kind); payload = payload == null ? '' : String(payload);
    if (kind === 'x' || kind === 'e') aiDrop(id); else aiArm(id);
    try { c.f(kind, payload); } catch (e) { setTimeout(function () { throw e; }, 0); }
  };
  /* the assistant answers in the form chosen in Settings: the page says which with "g" (absent = feminine) */
  function withG(req) {
    try {
      if (window.GEN && GEN.male() && req && typeof req === 'object' && !req.g) {
        var o = {}, k;
        for (k in req) if (Object.prototype.hasOwnProperty.call(req, k)) o[k] = req[k];
        o.g = 'm';
        return o;
      }
    } catch (e) {}
    return req;
  }
  /* reminders are written by the page and shown by the phone, so they are put in the chosen form here */
  function remindersG(json) {
    try {
      if (!(window.GEN && GEN.male())) return json;
      var a = JSON.parse(json), i;
      if (!Array.isArray(a)) return json;
      for (i = 0; i < a.length; i++) if (a[i] && typeof a[i] === 'object') {
        if (typeof a[i].title === 'string') a[i].title = GEN.t(a[i].title);
        if (typeof a[i].body === 'string') a[i].body = GEN.t(a[i].body);
      }
      return JSON.stringify(a);
    } catch (e) { return json; }
  }
  function aiAsk(req, cb) {
    var id = 'a' + (++aiN) + '_' + Math.floor(Math.random() * 1e6).toString(36);
    aiCbs[id] = { f: cb, t: 0 };
    function fail(type) {
      setTimeout(function () { var f = aiDrop(id); if (f) f.f('e', JSON.stringify({ status: 0, type: type, message: '', rid: null })); }, 0);
    }
    if (!N || !N.aiAsk) { fail('network'); return id; }
    aiArm(id);
    try { N.aiAsk(id, JSON.stringify(withG(req))); } catch (e) { fail('network'); }
    return id;
  }
  function aiCancel(id) {
    if (!aiDrop(id)) return;
    if (N && N.aiCancel) { try { N.aiCancel(id); } catch (e) {} }
  }

  window.NAT = {
    ok: !!N,
    /* { has, hint (last 4 characters), store: 'secure' | 'session' | 'none', na: true outside the app } */
    aiStatus: function () {
      var d = { has: false, hint: '', store: 'none', na: !N || !N.aiStatus };
      if (d.na) return d;
      try {
        var j = JSON.parse(N.aiStatus());
        d.has = j.has === true; d.hint = d.has ? String(j.hint || '').slice(0, 8) : '';
        d.store = j.store === 'secure' || j.store === 'session' ? j.store : 'none';
      } catch (e) {}
      return d;
    },
    /* 'ok', 'bad_format' (not a key of the expected shape) or 'failed' */
    aiSetKey: function (raw) { if (!N || !N.aiSetKey) return 'failed'; try { return String(N.aiSetKey(String(raw))); } catch (e) { return 'failed'; } },
    aiClearKey: function () { if (N && N.aiClearKey) { try { N.aiClearKey(); } catch (e) {} } for (var k in aiCbs) if (aiCbs.hasOwnProperty(k)) aiDrop(k); },
    aiAsk: aiAsk,
    aiCancel: aiCancel,
    sched: function (json) { if (N) { try { N.scheduleReminders(remindersG(json)); } catch (e) {} } },
    notif: function () { if (!N) return 'na'; try { return N.notifStatus(); } catch (e) { return 'na'; } },
    askNotif: function () { if (N) { try { N.requestNotifPermission(); } catch (e) {} } },
    test: function () { if (N) { try { N.testNotification(); } catch (e) {} } },
    http: httpGet,
    fetchText: function (id, url) { if (N) { try { N.fetchText(id, url); } catch (e) { if (window.__fetchDone) window.__fetchDone(id, false, ''); } } },
    open: function (url) { if (N) { try { N.openUrl(url); } catch (e) {} } else { try { window.open(url, '_blank', 'noopener'); } catch (e) {} } },
    exportBackup: function (name, json) { if (N) { try { return N.exportBackup(name, json); } catch (e) { return 'تعذر حفظ النسخة'; } } return dl(name, json); },
    pick: function (cb) {
      pickCb = cb;
      if (N) { try { N.pickBackup(); } catch (e) { window.__backupPicked(null); } return; }
      var i = document.createElement('input');
      i.type = 'file';
      i.accept = '.json,application/json';
      i.onchange = function () {
        var f = i.files && i.files[0];
        if (!f) { window.__backupPicked(null); return; }
        var r = new FileReader();
        r.onload = function () { window.__backupPicked(String(r.result)); };
        r.onerror = function () { window.__backupPicked(null); };
        r.readAsText(f);
      };
      i.click();
    },
    toast: function (s) { if (N) { try { N.toast(window.GEN ? GEN.t(s) : String(s)); } catch (e) {} } },
    haptic: function (kind) { if (N) { try { N.haptic(kind | 0); } catch (e) {} } else { try { if (navigator.vibrate) navigator.vibrate(kind === 1 ? 24 : kind === 2 ? [14, 40, 22] : 8); } catch (e) {} } },
    version: function () { if (!N) return ''; try { return N.version(); } catch (e) { return ''; } },
    openSettings: function () { if (N) { try { N.openAppSettings(); } catch (e) {} } },
    sms: function () { if (!N) return 'na'; try { return N.smsStatus(); } catch (e) { return 'na'; } },
    askSms: function () { if (N) { try { N.requestSms(); } catch (e) {} } },
    shared: function () { if (!N) return ''; try { return N.takeShared() || ''; } catch (e) { return ''; } },
    openInfo: function () { if (N) { try { N.openAppInfo(); } catch (e) {} } },
    readSms: function (since, senders, max) {
      if (!N) return [];
      try { return JSON.parse(N.readSms(String(since || 0), senders && senders.length ? JSON.stringify(senders) : '', String(max || 600)) || '[]'); } catch (e) { return []; }
    }
  };

  // follow the phone's light/dark setting
  function setDark(d) { document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light'); }
  window.__setDark = setDark;
  if (N) { try { setDark(N.isDark()); } catch (e) {} }
})();
