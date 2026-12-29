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

  window.NAT = {
    ok: !!N,
    sched: function (json) { if (N) { try { N.scheduleReminders(json); } catch (e) {} } },
    notif: function () { if (!N) return 'na'; try { return N.notifStatus(); } catch (e) { return 'na'; } },
    askNotif: function () { if (N) { try { N.requestNotifPermission(); } catch (e) {} } },
    test: function () { if (N) { try { N.testNotification(); } catch (e) {} } },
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
    toast: function (s) { if (N) { try { N.toast(String(s)); } catch (e) {} } },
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
