/* pet-core.js: how is Wafra (the baby camel) feeling? Pure functions, no DOM, no storage.
   Her mood follows the money left for the rest of the pay period after the fixed commitments:
     allowance per day = free / days left, compared with the "poverty line" (the least she needs per day).
   x >= 6 rich ... x < 1 on the line; free < 0 in debt (a week of the line or more = drowning). */
(function (W) {
  var NAMES = ['', 'ثريّة', 'مبسوطة', 'مرتاحة', 'ماشي الحال', 'قلقانة', 'على خط الفقر', 'مديونة', 'غرقانة'];
  var CUT = [0, 6, 4, 2.5, 1.5, 1, 0];          // allowance / line at which states 1..6 begin (index = state; 6 is the floor)
  var THREE = [0, 2, 6, 7];                     // the 3-state mode reuses art 2, 6 and 7
  var NAMES3 = ['', 'مبسوطة', 'على خط الفقر', 'مديونة'];
  var LINES = {
    1: ['جيبنا عامر اليوم! نحوّش شوية منه؟', 'أحس إني ملكة، والتاج يثبت', 'فلوس زايدة؟ خلّنا نحط جزء في الوفرة'],
    2: ['الله لا يغيّر علينا، الشهر ماشي حلو', 'أنا فرحانة، والتمر والقهوة جاهزين', 'كمّلنا على كذا ونوصل بسلام'],
    3: ['هدوء وقهوة، وش بعد؟', 'الأمور طيبة، لا همّ ولا غمّ', 'ماشين صح، وأنا مرتاحة'],
    4: ['ماشين، بس نخلّي عيوننا مفتوحة', 'نص نص، ولا يهمك', 'يوم عادي ومصروف عادي'],
    5: ['حاسّة الأيام صارت أطول من الفلوس', 'خلّنا نخفّف مشاوير الكافيه شوي', 'ما عليه، نعدّلها مع بعض'],
    6: ['آخر تمرة عندي… أطالعها بحب', 'على الحد بالضبط، نمشّيها بحكمة', 'حاسّة إن الجيب بدأ يضيق، خلّنا نركّز على الضروري'],
    7: ['الدنيا مطرت علينا، بس المطر ما يدوم', 'ندفع دين دين وبنوصل', 'لا هم ولا زعل، نرتّب الأولويات'],
    8: ['نجدة! أبغى طوق نجاة', 'نبدأ بأصغر دين ونطلع من الموج', 'خلّنا نعيد الخطة من جديد']
  };

  function num(v, d) { v = +v; return isFinite(v) ? v : d; }

  /* mood({free, left, line}) -> {n: 1..8, x}  (x = allowance per day / line, or the debt in weeks of the line, negative) */
  function mood(o) {
    o = o || {};
    var free = +o.free; if (!isFinite(free)) return null;
    var line = num(o.line, 50); if (!(line > 0)) line = 50;
    var left = Math.floor(num(o.left, 1)); if (!(left >= 1)) left = 1;
    if (free < 0) return { n: -free >= line * 7 ? 8 : 7, x: free / (line * 7) };
    var x = free / left / line, n = 6;
    for (var i = 1; i <= 5; i++) if (x >= CUT[i]) { n = i; break; }
    return { n: n, x: x };
  }
  /* which of the three arts (2, 6, 7) the simple mode shows for state n */
  function to3(n) { return n <= 4 ? 2 : n <= 6 ? 6 : 7; }
  function name(n, three) { return three ? NAMES3[THREE.indexOf(n)] || '' : NAMES[n] || ''; }
  function line(n, k) { var a = LINES[n] || LINES[4]; k = Math.abs(k | 0); return a[k % a.length]; }
  /* the money bands for a given daily line, for the table people read */
  function bands(l) {
    l = num(l, 50); if (!(l > 0)) l = 50;
    var m = function (v) { return Math.round(v * l); };
    return [null,
      { n: 1, from: m(6), to: null }, { n: 2, from: m(4), to: m(6) }, { n: 3, from: m(2.5), to: m(4) }, { n: 4, from: m(1.5), to: m(2.5) },
      { n: 5, from: m(1), to: m(1.5) }, { n: 6, from: 0, to: m(1) },
      { n: 7, debt: [0, l * 7] }, { n: 8, debt: [l * 7, null] }];
  }
  var api = { mood: mood, to3: to3, name: name, line: line, bands: bands, NAMES: NAMES, NAMES3: NAMES3, THREE: THREE, LINES: LINES, CUT: CUT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { W.PET = W.PET || {}; for (var k in api) W.PET[k] = api[k]; }
})(typeof window !== 'undefined' ? window : this);
