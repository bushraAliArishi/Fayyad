/* pet-core.js: how is the companion feeling? Pure functions, no DOM, no storage.
   Her mood follows the money left for the rest of the pay period after the commitments, measured against her own pay:
     allowance per day = free / days left, as a percent of the average daily pay (income / days in the period).
   Twelve states. 1..9 come from that percent (richest .. on the line); when the commitments are bigger than what is left (free < 0)
   it is 10..12, by the shortfall as a percent of the period's pay. Names and lines come in both genders ('f' / 'm'). */
(function (W) {
  var COUNT = 12;
  /* the percent of the daily pay at which states 1..9 begin (index = state; 9 is the floor and begins at 0) */
  var CUT = [0, 80, 60, 45, 32, 22, 15, 10, 6, 0];
  /* the shortfall, as a percent of the period's pay, at which states 11 and 12 begin (below the first one it is state 10) */
  var DCUT = [4, 15];
  var THREE = [0, 3, 9, 11];                    // the 3-state mode reuses art 3, 9 and 11
  var NAMES = {
    f: ['', 'ملكة الوفرة', 'طايرة من الفرح', 'مبسوطة', 'رايقة', 'ماشي حالها', 'حاسبة حسابها', 'قلقانة', 'مضيّقة', 'على الحديدة', 'عليها دين', 'مديونة', 'غرقانة'],
    m: ['', 'ملك الوفرة', 'طاير من الفرح', 'مبسوط', 'رايق', 'ماشي حاله', 'حاسب حسابه', 'قلقان', 'مضيّق', 'على الحديدة', 'عليه دين', 'مديون', 'غرقان']
  };
  var NAMES3 = { f: ['', 'مبسوطة', 'على الحديدة', 'مديونة'], m: ['', 'مبسوط', 'على الحديدة', 'مديون'] };
  /* each line is a string, or [feminine, masculine] when she speaks about herself; no digits in any (the numbers-hidden mode shows them as they are) */
  var LINES = {
    1: ['جيبنا عامر! نحوّش منه شوية؟', ['أحس إني ملكة، والتاج يثبت', 'أحس إني ملك، والتاج يثبت'], 'فلوس زايدة؟ خلّنا نحط جزء في الوفرة', 'الله يديمها نعمة، ولا ننسى الحمد'],
    2: [['طايرة من الفرح، والشهر كله حلو', 'طاير من الفرح، والشهر كله حلو'], 'الله لا يغيّر علينا، الوضع فل', 'كمّلنا على كذا ونوصل بسلام', 'الحمد لله، ما نبغى إلا الستر والعافية'],
    3: [['مبسوطة، والتمر والقهوة جاهزين', 'مبسوط، والتمر والقهوة جاهزين'], 'ماشين صح، ولا يهمك', 'الأمور طيبة، لا همّ ولا غمّ', 'ميزانيتنا ماشية على الطريق الصح'],
    4: [['رايقة وبالي مرتاح، وش بعد؟', 'رايق وبالي مرتاح، وش بعد؟'], 'هدوء وقهوة، ما نبغى أكثر', 'الوضع تمام، والمصروف على قدّه', 'خلّنا نستمتع بالهدوء ونكمّل'],
    5: ['نص نص، ولا يهمك', 'يوم عادي ومصروف عادي', 'ماشين، بس نخلّي عيوننا مفتوحة', 'الأمور عادية، ولا شي يخوّف'],
    6: [['حاسبة حسابي من الحين، وكل ريال له مكان', 'حاسب حسابي من الحين، وكل ريال له مكان'], 'خلّنا نعدّ الريالات قبل ما نصرفها', 'شوي شوي، الشهر طويل', 'مصروف اليوم نحسبه بالمسطرة'],
    7: ['أحس الأيام صارت أطول من الفلوس', 'خلّنا نخفّف مشاوير الكافيه شوي', ['قلقانة شوي، بس نعدّلها مع بعض', 'قلقان شوي، بس نعدّلها مع بعض'], 'نأجّل اللي ما هو ضروري ونرتاح'],
    8: ['الجيب بدا يضيق، خلّنا نركّز على الضروري', ['متضايقة شوي، بس نقدر نتدبّر', 'متضايق شوي، بس نقدر نتدبّر'], 'الله يفتحها، ونقنّن المصروف', 'نصرف على قدّ الحاجة بس، والباقي بعد الراتب'],
    9: ['آخر تمرة عندي… أطالعها بحب', 'على الحديدة، بس ما نيأس', 'الأساسيات بس، والباقي بعد الراتب', 'الصبر مفتاح الفرج، ونمشّيها بحكمة'],
    10: ['نقصنا شوية، وما هي كارثة', 'غيمة خفيفة وبتعدّي، نسدّد أول بأول', 'خلّنا نرجّع الميزان قبل ما يكبر الفرق', 'ما عليك، نرتّبها ونمشي'],
    11: ['الدنيا مطرت علينا، بس المطر ما يدوم', 'ندفع دين دين وبنوصل', 'لا هم ولا زعل، نرتّب الأولويات', 'نمسك الصرف الحين، ونسدّد على هدوء'],
    12: ['نجدة! أبغى طوق نجاة', 'نبدأ بأصغر دين ونطلع من الموج', 'خلّنا نعيد الخطة من جديد', 'مو لوحدك، نطلع منها خطوة خطوة']
  };

  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function gnd(g) { return g === 'm' ? 'm' : 'f'; }

  /* mood({free, left, inc, days}) -> {n: 1..12, p}
     free = money still free after the unpaid commitments; left = days left in the period (today included); inc = the period's pay; days = days in the period.
     p is the daily allowance as a percent of the daily pay (n 1..9), or minus the shortfall as a percent of the period's pay (n 10..12).
     No pay (inc <= 0) or no money figure: no mood (null). */
  function mood(o) {
    o = o || {};
    if (o.free == null || o.free === '') return null;
    var free = +o.free; if (!isFinite(free)) return null;
    var inc = +o.inc; if (!(inc > 0) || !isFinite(inc)) return null;
    var days = Math.floor(num(o.days, 30)); if (!(days >= 1)) days = 30;
    var left = Math.floor(num(o.left, 1)); if (!(left >= 1)) left = 1;
    if (free < 0) { var d = -free * 100 / inc; return { n: d >= DCUT[1] ? 12 : d >= DCUT[0] ? 11 : 10, p: -d }; }
    var p = free * 100 * days / (left * inc), n = 9;
    for (var i = 1; i <= 8; i++) if (p >= CUT[i]) { n = i; break; }
    return { n: n, p: p };
  }
  /* which of the three arts (3, 9, 11) the simple mode shows for state n */
  function to3(n) { return n <= 6 ? 3 : n <= 9 ? 9 : 11; }
  function name(n, three, g) { var s = gnd(g); return three ? NAMES3[s][THREE.indexOf(n)] || '' : NAMES[s][n] || ''; }
  function line(n, k, g) {
    var a = LINES[n] || LINES[5], e; k = Math.abs(k | 0); e = a[k % a.length];
    return typeof e === 'string' ? e : e[gnd(g) === 'm' ? 1 : 0];
  }
  /* the money bands for the table people read, for this period's pay and length: per day for 1..9, in total for the shortfall 10..12 (money is null without a pay) */
  function bands(inc, days) {
    inc = num(inc, 0); days = Math.floor(num(days, 30)); if (!(days >= 1)) days = 30;
    var daily = inc > 0 ? inc / days : 0, pd = function (pc) { return daily > 0 ? Math.round(pc * daily / 100) : null; }, pt = function (pc) { return inc > 0 ? Math.round(pc * inc / 100) : null; }, out = [null], i;
    for (i = 1; i <= 9; i++) out.push({ n: i, pFrom: CUT[i], pTo: i === 1 ? null : CUT[i - 1], from: pd(CUT[i]), to: i === 1 ? null : pd(CUT[i - 1]) });
    out.push({ n: 10, pFrom: 0, pTo: DCUT[0], from: 0, to: pt(DCUT[0]) });
    out.push({ n: 11, pFrom: DCUT[0], pTo: DCUT[1], from: pt(DCUT[0]), to: pt(DCUT[1]) });
    out.push({ n: 12, pFrom: DCUT[1], pTo: null, from: pt(DCUT[1]), to: null });
    return out;
  }
  var api = { mood: mood, to3: to3, name: name, line: line, bands: bands, NAMES: NAMES, NAMES3: NAMES3, THREE: THREE, LINES: LINES, CUT: CUT, DCUT: DCUT, COUNT: COUNT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { W.PET = W.PET || {}; for (var k in api) W.PET[k] = api[k]; }
})(typeof window !== 'undefined' ? window : this);
