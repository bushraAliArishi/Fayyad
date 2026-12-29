/* identity.js: "الطابع" = which side of the Kingdom the look leans to: Najdi (نجدي), Jazani (جيزاني) or both (مزيج, the default).
   It is one letter in D.idn ('n' | 'j' | 'm'), written to <html data-id> (the header sprigs, the band, the footer divider and the lock screen follow it through the page CSS),
   and it tells the companion which trims to wear (IDN.pat) and who comes first in her picker (IDN.pref). Every entry point is wrapped; without this file the app looks as it did. */
(function (W) {
  'use strict';
  var OPT = [['m', 'مزيج', 'من نجد ومن جيزان'], ['n', 'نجدي', 'مثلثات النجد وخزامى الصحراء'], ['j', 'جيزاني', 'عصابة الورد وريحان وورد جيزان']];
  function cur() { try { var v = typeof D === 'object' && D ? D.idn : null; return v === 'n' || v === 'j' ? v : 'm'; } catch (e) { return 'm'; } }
  function apply() { try { document.documentElement.setAttribute('data-id', cur()); } catch (e) { } }
  function set(v) {
    if (v !== 'n' && v !== 'j' && v !== 'm') return;
    try { D.idn = v; save(); } catch (e) { }
    apply();
    try { if (typeof petRefresh === 'function') petRefresh(); } catch (e) { }
    try { if (document.querySelector('.pet') && typeof render === 'function') render(); } catch (e) { }   /* the companion card is on screen: redraw it with the new trims */
  }
  function html() {
    var c = cur();
    return '<h3 style="margin-top:14px">' + (typeof ic === 'function' ? ic('fort') : '') + ' الطابع</h3>' +
      '<p class="mut" style="margin:0 0 4px">يغيّر زخارف الهيدر وشاشة القفل والفاصل، وألوان زخرفة رفيقتك، ويقدّم شخصياتك في الاختيار.</p>' +
      '<div class="idn" id="idn" role="group" aria-label="الطابع">' + OPT.map(function (o) {
        return '<button type="button" data-idn="' + o[0] + '" aria-pressed="' + (c === o[0]) + '"><b>' + o[1] + '<span class="ck" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span></b><small>' + o[2] + '</small><i class="idn-pv ' + o[0] + '" aria-hidden="true"></i></button>';
      }).join('') + '</div>';
  }
  function wire() {
    var g = document.getElementById('idn'); if (!g) return;
    g.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-idn]') : null; if (!b) return;
      set(b.getAttribute('data-idn'));
      var all = g.querySelectorAll('button'), i;
      for (i = 0; i < all.length; i++) all[i].setAttribute('aria-pressed', all[i] === b ? 'true' : 'false');
      try { NAT.haptic(0); } catch (x) { }
    });
  }
  W.IDN = {
    get: cur, pat: cur,
    pref: function () { var v = cur(); return v === 'n' || v === 'j' ? v : ''; },
    set: set, apply: apply,
    settingsHtml: function () { try { return html(); } catch (e) { return ''; } },
    wire: function () { try { wire(); } catch (e) { } }
  };
  apply();
})(window);
