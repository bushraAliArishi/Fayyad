/* skin.js (1.18.0): "المظهر" = the look the whole page wears.
   classic  = the look the app always had (nothing changes);
   drawn    = «مرسوم»: paper page, thick navy outlines, hard shadows and the band of the chosen region (skin.css);
   glass    = «زجاج»: frosted panels over a soft colour wash (skin-glass.css).
   One word in D.skin ('drawn' | 'glass'). Missing, damaged or from a newer version = classic. It is written to <html data-skin>; every rule in the two style
   sheets is scoped to that attribute, so without them (or without this file) the page is exactly as before. No data is read or changed except D.skin.
   Every entry point is wrapped. */
(function (W) {
  'use strict';
  var OPT = [
    ['classic', 'كلاسيك', 'الشكل المعتاد للتطبيق.'],
    ['drawn', 'مرسوم', 'حدود غامقة وظلال صلبة وزخارف من نجد وعسير وجيزان.'],
    ['glass', 'زجاج', 'ألواح شفافة بضبابية ناعمة فوق ألوان هادئة.']
  ];
  function ok(v) { return v === 'drawn' || v === 'glass'; }
  function cur() { try { var v = typeof D === 'object' && D ? D.skin : null; return ok(v) ? v : 'classic'; } catch (e) { return 'classic'; } }
  function apply() {
    try {
      var r = document.documentElement, v = cur();
      if (r.getAttribute('data-skin') !== v) r.setAttribute('data-skin', v);
    } catch (e) { }
  }
  function set(v) {
    if (v !== 'classic' && !ok(v)) return;
    try { if (v === 'classic') delete D.skin; else D.skin = v; save(); } catch (e) { }
    apply();
    /* the bottom bar places its moving mark from the buttons' size, and the looks size them differently */
    try { W.dispatchEvent(new Event('resize')); } catch (e) { }
  }
  /* a tiny picture of each look; the drawn one wears the band colours of the chosen identity through CSS variables (skin.css) */
  var PV = {
    classic: '<svg viewBox="0 0 60 80" focusable="false"><rect width="60" height="80" fill="#F4F0FB"/><path d="M0 0h60v31H0z" fill="#4B2F86"/>' +
      '<rect x="7" y="8" width="22" height="5" rx="2.5" fill="#D8B66A"/><rect x="7" y="18" width="11" height="5" rx="2.5" fill="#fff" opacity=".6"/><rect x="20" y="18" width="11" height="5" rx="2.5" fill="#fff" opacity=".35"/>' +
      '<rect x="5.5" y="26.5" width="49" height="22" rx="6" fill="#fff" stroke="#E4DBF6"/><rect x="11" y="32" width="20" height="4" rx="2" fill="#4B2F86"/><rect x="11" y="39" width="30" height="3" rx="1.5" fill="#BBA9E6"/>' +
      '<rect x="5.5" y="52.5" width="49" height="8" rx="4" fill="#fff" stroke="#E4DBF6"/><rect x="5.5" y="63.5" width="49" height="8" rx="4" fill="#fff" stroke="#E4DBF6"/>' +
      '<rect x="12" y="73" width="36" height="5" rx="2.5" fill="#4B2F86"/></svg>',
    drawn: '<svg viewBox="0 0 60 80" focusable="false"><rect width="60" height="80" fill="#FFF7E0"/><rect width="60" height="27" fill="var(--pv-band)"/>' +
      '<rect y="21" width="60" height="3" fill="var(--pv-band2)"/><rect y="24" width="60" height="3" fill="#172044" opacity=".85"/><rect x="7" y="8" width="24" height="6" rx="3" fill="#172044"/>' +
      '<rect x="8.5" y="33.5" width="47" height="21" rx="7" fill="var(--pv-band2)"/><rect x="5" y="31" width="47" height="21" rx="7" fill="#FFFDF3" stroke="#2C3E6B" stroke-width="2"/>' +
      '<rect x="11" y="37" width="18" height="4" rx="2" fill="#2C3E6B"/><rect x="11" y="44" width="28" height="3" rx="1.5" fill="#8DA0D0"/>' +
      '<rect x="6" y="57" width="26" height="8" rx="4" fill="#EDBB4B" stroke="#172044" stroke-width="1.8"/><rect x="7" y="69" width="46" height="8" rx="4" fill="#172044"/><rect x="11" y="70.6" width="14" height="4.8" rx="2.4" fill="#FFF7E0"/></svg>',
    glass: '<svg viewBox="0 0 60 80" focusable="false"><defs><linearGradient id="sknG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A58BEA"/><stop offset=".55" stop-color="#F3DA94"/><stop offset="1" stop-color="#9ADBEA"/></linearGradient></defs>' +
      '<rect width="60" height="80" fill="url(#sknG)"/><rect x="5.5" y="6.5" width="49" height="22" rx="8" fill="#fff" fill-opacity=".5" stroke="#fff" stroke-opacity=".95"/>' +
      '<rect x="11" y="12" width="20" height="4" rx="2" fill="#1E1536" opacity=".8"/><rect x="11" y="19" width="30" height="3" rx="1.5" fill="#1E1536" opacity=".35"/>' +
      '<rect x="5.5" y="33.5" width="49" height="16" rx="7" fill="#fff" fill-opacity=".62" stroke="#fff" stroke-opacity=".95"/><rect x="5.5" y="53.5" width="49" height="9" rx="4.5" fill="#fff" fill-opacity=".62" stroke="#fff" stroke-opacity=".95"/>' +
      '<rect x="6.5" y="66.5" width="47" height="9" rx="4.5" fill="#fff" fill-opacity=".45" stroke="#fff" stroke-opacity=".95"/><rect x="13" y="68.5" width="13" height="5" rx="2.5" fill="#4B2F86"/></svg>'
  };
  var CK = '<span class="ck" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  function desc(k) { for (var i = 0; i < OPT.length; i++) if (OPT[i][0] === k) return OPT[i][2]; return ''; }
  function html() {
    var c = cur();
    return '<p class="mut" style="margin:0 0 4px">شكل التطبيق كله: الألوان والحدود والأزرار. بياناتك ما تتغيّر.</p>' +
      '<div class="skn" id="skn" role="group" aria-label="المظهر">' + OPT.map(function (o) {
        return '<button type="button" data-skn="' + o[0] + '" aria-pressed="' + (c === o[0]) + '"><i class="skn-pv ' + o[0] + '" aria-hidden="true">' + PV[o[0]] + '</i><b>' + o[1] + CK + '</b></button>';
      }).join('') + '</div><p class="mut" id="sknd" style="margin:6px 0 0">' + desc(c) + '</p>';
  }
  function wire() {
    var g = document.getElementById('skn'); if (!g) return;
    g.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-skn]') : null; if (!b) return;
      var k = b.getAttribute('data-skn');
      set(k);
      var all = g.querySelectorAll('button'), i;
      for (i = 0; i < all.length; i++) all[i].setAttribute('aria-pressed', all[i] === b ? 'true' : 'false');
      var d = document.getElementById('sknd'); if (d) d.textContent = desc(k);
      try { NAT.haptic(0); } catch (x) { }
    });
  }
  function label() { var c = cur(); for (var i = 0; i < OPT.length; i++) if (OPT[i][0] === c) return OPT[i][1]; return ''; }
  W.SKIN = {
    get: cur, set: set, apply: apply, label: label,
    settingsHtml: function () { try { return html(); } catch (e) { return ''; } },
    wire: function () { try { wire(); } catch (e) { } }
  };
  apply();
})(window);
