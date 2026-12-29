/* skin.js (1.18.0): "المظهر" = the look the whole page wears.
   classic  = the look the app always had (nothing changes);
   drawn    = «مرسوم»: paper page, thick navy outlines, hard shadows and the band of the chosen region (skin.css);
   glass    = «زجاج»: frosted panels over a soft colour wash (skin-glass.css);
   console  = «كونسول» (1.21.0): flat colour, thick outlines, hard shadows, pixel letters and four stripes, with a small pixel camel (skin-console.css);
   arcade   = «أركيد» (1.21.0): dark screens with a thin neon frame, lit dots for numbers and a short «power on» (skin-arcade.css).
   One word in D.skin ('drawn' | 'glass' | 'console' | 'arcade'). Missing, damaged or from a newer version = classic. It is written to <html data-skin>; every rule in the
   style sheets is scoped to that attribute, so without them (or without this file) the page is exactly as before. No data is read or changed except D.skin.
   Choosing console or arcade also puts the class skn-go on <html> for two and a half seconds: the style sheets use it for the one opening moment of each look.
   Every entry point is wrapped. */
(function (W) {
  'use strict';
  var OPT = [
    ['classic', 'كلاسيك', 'الشكل المعتاد للتطبيق.'],
    ['drawn', 'مرسوم', 'حدود غامقة وظلال صلبة وزخارف من نجد وعسير وجيزان.'],
    ['glass', 'زجاج', 'ألواح شفافة بضبابية ناعمة فوق ألوان هادئة.'],
    ['console', 'كونسول', 'ألوان مسطحة وحدود سميكة وحروف بكسلية وأربعة خطوط ملونة، وجمل صغير يمشي في الترويسة عند الاختيار.'],
    ['arcade', 'أركيد', 'شاشات داكنة بإطار نيون ونقاط مضيئة للأرقام ولمبات تومض بالترويسة، مع تشغيل قصير عند الاختيار.']
  ];
  function ok(v) { return v === 'drawn' || v === 'glass' || v === 'console' || v === 'arcade'; }
  function cur() { try { var v = typeof D === 'object' && D ? D.skin : null; return ok(v) ? v : 'classic'; } catch (e) { return 'classic'; } }
  function apply() {
    try {
      var r = document.documentElement, v = cur();
      if (r.getAttribute('data-skin') !== v) r.setAttribute('data-skin', v);
    } catch (e) { }
  }
  /* the opening moment of the pixel looks: the class is on the page for 2.5 s, long enough for the one animation each look plays */
  var goTimer = 0;
  function intro() {
    try {
      var r = document.documentElement;
      r.classList.remove('skn-go');
      void r.offsetWidth;
      r.classList.add('skn-go');
      if (goTimer) clearTimeout(goTimer);
      goTimer = setTimeout(function () { try { r.classList.remove('skn-go'); } catch (e) { } goTimer = 0; }, 2500);
    } catch (e) { }
  }
  function set(v) {
    if (v !== 'classic' && !ok(v)) return;
    try { if (v === 'classic') delete D.skin; else D.skin = v; save(); } catch (e) { }
    apply();
    if (v === 'console' || v === 'arcade') intro();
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
      '<rect x="6.5" y="66.5" width="47" height="9" rx="4.5" fill="#fff" fill-opacity=".45" stroke="#fff" stroke-opacity=".95"/><rect x="13" y="68.5" width="13" height="5" rx="2.5" fill="#4B2F86"/></svg>',
    console: '<svg viewBox="0 0 60 80" focusable="false" shape-rendering="crispEdges"><rect width="60" height="80" fill="#E4E7F1"/><rect width="60" height="27" fill="#16182E"/>' +
      '<rect y="19" width="60" height="2" fill="#FF8A1F"/><rect y="21" width="60" height="2" fill="#E23D4B"/><rect y="23" width="60" height="2" fill="#8A2F9C"/><rect y="25" width="60" height="2" fill="#2A2F7A"/>' +
      '<rect x="9" y="9" width="24" height="5" fill="#FF8A1F"/><rect x="7" y="7" width="24" height="5" fill="#fff"/><g transform="translate(37 9.4) scale(.56)"><path fill="#E8B25C" d="M2 3h4v1h-4zM1 4h2v1h-2zM4 4h2v1h-2zM1 5h6v1h-6zM13 5h3v1h-3zM4 6h4v1h-4zM12 6h5v1h-5zM5 7h4v1h-4zM6 8h14v1h-14zM8 9h13v1h-13zM8 10h12v1h-12zM21 10h1v1h-1zM9 12h1v1h-1zM16 12h1v1h-1zM9 13h1v1h-1zM16 13h1v1h-1zM9 14h1v1h-1zM16 14h1v1h-1zM9 15h1v1h-1zM16 15h1v1h-1z"/><path fill="#1E1432" d="M3 4h1v1h-1z"/><path fill="#2A1B3D" d="M2 2h4v1h-4zM1 3h1v1h-1zM6 3h1v1h-1zM0 4h1v1h-1zM6 4h1v1h-1zM13 4h3v1h-3zM0 5h1v1h-1zM7 5h1v1h-1zM12 5h1v1h-1zM16 5h1v1h-1zM1 6h3v1h-3zM8 6h1v1h-1zM11 6h1v1h-1zM17 6h1v1h-1zM4 7h1v1h-1zM9 7h3v1h-3zM17 7h3v1h-3zM5 8h1v1h-1zM20 8h1v1h-1zM6 9h2v1h-2zM21 9h1v1h-1zM7 10h1v1h-1zM20 10h1v1h-1zM22 10h1v1h-1zM7 11h1v1h-1zM20 11h2v1h-2zM8 12h1v1h-1zM10 12h2v1h-2zM13 12h3v1h-3zM17 12h2v1h-2zM20 12h1v1h-1zM8 13h1v1h-1zM10 13h2v1h-2zM13 13h1v1h-1zM15 13h1v1h-1zM17 13h2v1h-2zM20 13h1v1h-1zM8 14h1v1h-1zM10 14h2v1h-2zM13 14h1v1h-1zM15 14h1v1h-1zM17 14h2v1h-2zM20 14h1v1h-1zM8 15h1v1h-1zM10 15h2v1h-2zM13 15h1v1h-1zM15 15h1v1h-1zM17 15h2v1h-2zM20 15h1v1h-1zM9 16h1v1h-1zM12 16h1v1h-1zM16 16h1v1h-1zM19 16h1v1h-1z"/><path fill="#C4843A" d="M12 7h5v1h-5zM8 11h12v1h-12zM12 12h1v1h-1zM19 12h1v1h-1zM12 13h1v1h-1zM19 13h1v1h-1zM12 14h1v1h-1zM19 14h1v1h-1zM12 15h1v1h-1zM19 15h1v1h-1z"/></g>' +
      '<rect x="8" y="35" width="46" height="20" fill="#16182E"/><rect x="5" y="32" width="46" height="20" fill="#fff" stroke="#16182E" stroke-width="2"/>' +
      '<rect x="10" y="37" width="18" height="4" fill="#16182E"/><rect x="10" y="44" width="28" height="3" fill="#9AA0C8"/>' +
      '<rect x="6" y="58" width="7" height="5" fill="#FF8A1F"/><rect x="15" y="58" width="7" height="5" fill="#FF8A1F"/><rect x="24" y="58" width="7" height="5" fill="#FF8A1F"/><rect x="33" y="58" width="7" height="5" fill="#D6D9EA"/><rect x="42" y="58" width="7" height="5" fill="#D6D9EA"/>' +
      '<rect x="5" y="68" width="50" height="10" fill="#16182E"/><rect x="8" y="70" width="17" height="6" fill="#FF8A1F"/></svg>',
    arcade: '<svg viewBox="0 0 60 80" focusable="false"><rect width="60" height="80" fill="#0B0720"/><rect width="60" height="27" fill="#0F0A2B"/>' +
      '<rect y="19" width="60" height="1.6" fill="#FF4FA3"/><rect y="22.5" width="60" height="1.6" fill="#34E5F2"/>' +
      '<rect x="6" y="6" width="26" height="7" rx="2" fill="#FF4FA3" opacity=".35"/><rect x="8" y="8" width="22" height="3" rx="1.5" fill="#FFE3F1"/>' +
      '<rect x="5" y="31" width="50" height="21" rx="6" fill="#FF4FA3" opacity=".22"/><rect x="5.8" y="31.8" width="48.4" height="19.4" rx="5" fill="#150F33" stroke="#FF4FA3" stroke-width="1.4"/>' +
      '<circle cx="12" cy="38" r="1.6" fill="#FFB938"/><circle cx="17" cy="38" r="1.6" fill="#FFB938"/><circle cx="22" cy="38" r="1.6" fill="#FFB938"/><circle cx="27" cy="38" r="1.6" fill="#FFB938" opacity=".55"/>' +
      '<rect x="11" y="44" width="28" height="2.4" rx="1.2" fill="#BBB1EE" opacity=".7"/>' +
      '<rect x="6" y="57" width="7" height="5" rx="1" fill="#34E5F2"/><rect x="15" y="57" width="7" height="5" rx="1" fill="#34E5F2"/><rect x="24" y="57" width="7" height="5" rx="1" fill="#59F29D"/><rect x="33" y="57" width="7" height="5" rx="1" fill="#0F0A2B" stroke="#34E5F2" stroke-opacity=".35"/><rect x="42" y="57" width="7" height="5" rx="1" fill="#0F0A2B" stroke="#34E5F2" stroke-opacity=".35"/>' +
      '<rect x="5.8" y="67.8" width="48.4" height="10.4" rx="4" fill="#0F0A2B" stroke="#FF4FA3" stroke-width="1.2"/><rect x="9" y="70" width="17" height="6" rx="2.5" fill="#34E5F2"/>' +
      '<path d="M0 3h60M0 7h60M0 11h60M0 15h60M0 19h60M0 23h60M0 27h60M0 31h60M0 35h60M0 39h60M0 43h60M0 47h60M0 51h60M0 55h60M0 59h60M0 63h60M0 67h60M0 71h60M0 75h60M0 79h60" stroke="#fff" stroke-opacity=".05" stroke-width="1"/></svg>'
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
