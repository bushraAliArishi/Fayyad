/* the words that look like a feminine "you" (an ending in ي, or تـ…ين) and are not: reviewed one by one.
   Shared by tests/gender.test.js (the source files) and the page test (what is on screen in the masculine). */
const SAFE = new Set(('أبقيه أبني أبنيه أسئلتي أساسي أسبوعي ألغيه إجمالي إضافي اختياري ادخاري استرليني التنبيه الكافيه باقي بحوالي بمفتاحي بنفسي بوكيه تابي تعيين تفصيلي ' +
  'تقريبي تنبيه تنتهي ثواني جاري جنوبي جيزاني حسابي حوالي راتبي رخصتي رسمي رمادي سحابي سعودي سكري شهري صرفي ضروري طريقتي عادي عالي عندي غالي فاضي فرايداي فلوسي ' +
  'كافيه لنفسي لهذي ماشي متبقي مصروفي مقاضي مناسباتي موبايلي ميزانيتي نادي نجدي نخلي نسوي نقدي نوفي هجري وإجمالي واختياري واقتصادي والباقي وبالي وبتعدي ونمشي ' +
  'ونمشيها يسري يغطي يغني يكفي يلغي ينتهي ' +
  /* 1.11.0, pet-voice.js: the new animals speak about themselves (my eye, my pocket, my home, I protect, we walk) and about a third person; none of these is a "you" */
  'تغري عيني هادي وعيني صاحي شوكي مغري يعني نشتري وأحمي وشوكي أخليه بنمشي إصبعي قلبي نفسي عيشتي يغيرني جحري وجيبي نمشي وهذي علمتني يمشي لجحري مهلي تهمني بيتي ظهري نخطيها برأسي رأسي قوقعتي عشوائي يفوتني راسي مصادري وراسي دافي لأني أمشي وتمشي ينحني نحمي صافي للضروري ' +
  /* the wolf: he hides the extra for tomorrow (يخبّي) and I howl (أعوي) */
  'يخبي أعوي ' +
  /* 1.12.0, goals.js: "and it is fine if it goes past the price" (وعادي) */
  'وعادي ' +
  /* 1.14.0, debts.js: "added to the remaining of ..." (لمتبقي: ل + متبقي, the remaining) */
  'لمتبقي ' +
  /* 1.15.1, sms.js: "on my own" (the app speaks about itself) and "automatic" */
  'لحالي تلقائي ' +
  /* 1.16.0, sms.js: "my accounts" (what the bank prints), "(the loan) is enough", "and the one that", "I do it", "and N remain" */
  'حساباتي تكفي واللي أسويها وبقي ' +
  /* 1.16.1, sms.js: "the message amount equals the sum of two instalments" (يساوي, he / it equals) */
  'يساوي ' +
  /* 1.16.2, sms.js: "and the item's own amount becomes ..." (والأساسي: و + the own amount of the item, a noun; the app speaks about the item, not to her) */
  'والأساسي ' +
  /* 1.17.0, ai-core.js and ai.js: "another" (ثاني), "it gives" (يعطي: a Claude or ChatGPT subscription gives no credit), "to improve" (لتحسين: Google may use the free tier to improve its products) */
  'ثاني يعطي لتحسين ' +
  /* 1.17.1, sms.js: "my transfers to myself" in the heading of the list of her other accounts (a noun with "my", not a "you") */
  'تحويلاتي ' +
  /* 1.18.0, identity.js: the Asiri look (عسيري, an adjective like نجدي and جيزاني: the app speaks about the look, not to her) */
  'عسيري ' +
  /* 1.19.0, pet-loop.js: "Kadi" (the plant's name), "Khawlani" (the coffee beans are named after their origin) and "cartoon-like" (كرتوني, the adjective of the new look). All three are names or adjectives of things, not a "you" */
  'كاذي خولاني كرتوني ' +
  /* 1.19.0, splash.js: the label of the film's skip button, «تخطي» ("skipping", the plain noun on a button, the same word on every Arabic player and slideshow); it is not a command to "you" */
  'تخطي ' +
  /* 1.18.0, more.js: "turned off" (مطفي, a participle that describes the gold-price switch in the settings list; the app speaks about the switch, not to her) */
  'مطفي ' +
  /* 1.22.0, games.js: "record" (قياسي, an adjective of the noun رقم, «رقم قياسي جديد» on the end card of a game); it is not a command to "you" */
  'قياسي ' +
  /* 1.23.0, games-pairs.js: "hexagonal" (سداسي, the name of one of the twelve card pictures, an adjective for a six-sided shape like مربع and مثلث); the app names the picture, it does not speak to her */
  'سداسي ' +
  /* 1.24.0, life.js and the page title: «لوحتي» (the name of the screen, "my board") and «عاداتي» (the heading of the habits card, "my habits"): a noun with "my", not a "you" */
  'لوحتي عاداتي').split(/\s+/));
const PRE = '(?:وب|ول|فب|فل|[وفلبك])?';
const LOOKS = [
  new RegExp('^' + PRE + '(?!ال)[\\u0621-\\u064A]{3,}ي$'),
  new RegExp('^' + PRE + '[\\u0621-\\u064A]{3,}ي(?:ه|ها|هم|ني)$'),
  new RegExp('^' + PRE + 'ت[\\u0621-\\u064A]{2,}ين(?:ه|ها|هم|ني|نا)?$')
];

module.exports = { SAFE, LOOKS };
