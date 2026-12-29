// 1.11.0: the ten new animals each have a name, a character and a voice of their own (assets/www/pet-voice.js)
const core = require('../assets/www/pet-core.js'), V = require('../assets/www/pet-voice.js');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const IDS = ['wolf', 'hedgehog', 'jerboa', 'dhab', 'turtle', 'falcon', 'hoopoe', 'ostrich', 'horse', 'ibex'];
ok(Object.keys(V.voice).sort().join() === IDS.slice().sort().join(), 'exactly the ten new animals have a voice: ' + Object.keys(V.voice));
const toks = t => t.replace(/[،.!؟…,:«»]/g, ' ').split(/\s+/).filter(Boolean);
// the words that only one gender uses about itself (a masculine line must not hold a feminine one and the other way round)
const FEM = ['ذيبة', 'شوكية', 'نطّوطة', 'صابرة', 'رويدة', 'شاهينة', 'نعيمة', 'أصيلة', 'شامخة', 'شبعانة', 'ومرتاحة', 'مرتاحة', 'واقفة', 'صاحية', 'متحفّزة', 'لطيفة', 'حسّابة', 'متكوّرة', 'نطّاطة', 'مبذّرة', 'طالعة', 'ماشية', 'مستعجلة', 'متمهّلة', 'جاهزة', 'متيقّظة', 'مبسوطة', 'مرفوعة', 'ثابتة', 'متمسّكة', 'حاملة', 'حادّة', 'سهرانة', 'زاهدة', 'هادية', 'بعيدة', 'متفائلة', 'نبيلة', 'كريمة', 'تتسلّق', 'تدفن', 'تتكوّر', 'تحسبها', 'تصرف', 'تعيش', 'وتدفن', 'وتصرف', 'وتصيب'];
const MASC = ['ذياب', 'شوكي', 'نطّوط', 'صابر', 'رويد', 'شاهين', 'نعيم', 'أصيل', 'شامخ', 'شبعان', 'ومرتاح', 'مرتاح', 'واقف', 'صاحي', 'متحفّز', 'لطيف', 'حسّاب', 'متكوّر', 'نطّاط', 'مبذّر', 'طالع', 'ماشي', 'مستعجل', 'متمهّل', 'جاهز', 'متيقّظ', 'مبسوط', 'مرفوع', 'ثابت', 'متمسّك', 'حامل', 'حادّ', 'سهران', 'زاهد', 'هادي', 'بعيد', 'متفائل', 'نبيل', 'كريم', 'يتسلّق', 'يدفن', 'يتكوّر', 'يحسبها', 'يصرف', 'يعيش', 'ويدفن', 'ويصرف', 'ويصيب'];
// lines a person reviewed by hand: the flagged word describes something else (the flock, the pocket, a step, God...), not the animal
const EXC = new Set(['الخزنة عامرة والقطيع مرتاح، وأنا أحرس', 'الجو هادي، وعيني على كل ريال', 'القطيع نايم مرتاح، وأنا صاحية أحرسه', 'أشم ريحة مصروف زايد من بعيد', 'حتى وأنا مرتاحة، شوكي جاهز لأي عرض', 'شوكي مرفوع والمصروف على قدّه', 'على الحديدة، بس شوكي قوي', 'جحري مرتّب وجيبي مرتاح، وش أبغى بعد؟', 'نمشي بخطوة ثابتة تحت الشمس', 'بيتي على ظهري وجيبي مرتاح', 'نرتفع من جديد، والخطة جاهزة', 'الله كريم! والفلوس عندنا اليوم', 'الحياة حلوة، وراسي مرفوع', 'اللي يصرف بحكمة، يبقى كريم', 'إطلالة حلوة، وجيبنا مرتاح', 'الطلعة تصعب، بس القدم ثابتة']);
const all = new Set(), names = new Set(); let pairs = 0, lines = 0; const pc = {};
const shared = new Set(Object.values(core.LINES).flat(2));
for (const id of IDS) {
  const v = V.voice[id];
  ok(V.vhas(id) && !V.vhas('camel') && !V.vhas('nope'), id + ': has a voice, the camel and junk do not');
  ok(Array.isArray(v.n) && v.n.length === 2 && v.n.every(s => typeof s === 'string' && s.length >= 3 && s.length <= 14), id + ': a name for each gender that fits the name field (14)');
  ok(Array.isArray(v.t) && v.t.length === 2 && v.t.every(s => typeof s === 'string' && s.length >= 8 && s.length <= 46) && v.t[0] !== v.t[1], id + ': a character in a few words, for each gender');
  ok(V.vname(id) === v.n[0] && V.vname(id, 'f') === v.n[0] && V.vname(id, 'm') === v.n[1] && V.vname(id, 'x') === v.n[0], id + ': the name follows the gender (feminine unless masculine)');
  ok(V.vtrait(id) === v.t[0] && V.vtrait(id, 'm') === v.t[1], id + ': the character follows the gender');
  ok(Array.isArray(v.L) && v.L.length === 6 && v.L.every(t => Array.isArray(t) && t.length === 3), id + ': six moods of three lines');
  for (const s of v.n) { ok(!names.has(s) || (s === 'يقين' && id === 'hoopoe'), id + ': the name ' + s + ' belongs to one animal'); names.add(s); }
  const mine = new Set();
  v.L.forEach((tier, ti) => tier.forEach((e, ei) => {
    lines++;
    const f = typeof e === 'string' ? e : e[0], m = typeof e === 'string' ? e : e[1];
    if (Array.isArray(e)) { pairs++; pc[id] = (pc[id] || 0) + 1; ok(e.length === 2 && e[0] !== e[1], id + ': a pair differs: ' + e[0]); }
    for (const [g, t] of [['f', f], ['m', m]]) {
      ok(typeof t === 'string' && t.length > 5 && t.length <= 60, id + ' ' + ti + '/' + ei + '/' + g + ' is a short sentence (' + (t || '').length + '): ' + t);
      ok(!/[٠-٩]|\d/.test(t), id + ': no digits (the numbers-hidden mode shows text as it is): ' + t);
      ok(!shared.has(t), id + ': not one of the shared lines: ' + t);
      ok(!/[a-zA-Z]/.test(t), id + ': Arabic only: ' + t);
    }
    ok(EXC.has(m) || !toks(m).some(w => FEM.includes(w)), id + ': masculine line has no feminine word: ' + m);
    ok(EXC.has(f) || !toks(f).some(w => MASC.includes(w)), id + ': feminine line has no masculine word: ' + f);
    mine.add(f); mine.add(m);
    for (const t of [f, m]) { ok(!all.has(t) || mine.has(t), 'no sentence is shared between two animals: ' + t); }
  }));
  // eighteen different lines for each animal (a pair counts once for each gender)
  const feminine = v.L.flat().map(e => typeof e === 'string' ? e : e[0]); ok(new Set(feminine).size === 18, id + ': eighteen different lines (' + new Set(feminine).size + ')');
  for (const t of mine) all.add(t);
}
ok(pairs >= 18 && IDS.every(id => id === 'hoopoe' || (pc[id] || 0) >= 1), 'the animals speak in their own gender (' + pairs + ' pairs)');
ok(lines === 180, 'ten animals x six moods x three lines = 180 (' + lines + ')');
// the six tiers: 1-2, 3-4, 5-6, 7-8, 9-10, 11-12
const T = [0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]; for (let s = 1; s <= 12; s++) ok(V.vtier(s) === T[s], 'state ' + s + ' is tier ' + T[s]);
ok(V.vtier(0) === 0 && V.vtier(13) === 5 && V.vtier(NaN) === 0 && V.vtier('7') === 3, 'junk states clamp into 1..12');
for (const id of IDS) for (let s = 1; s <= 12; s++) for (let k = 0; k < 7; k++) for (const g of ['f', 'm']) {
  const t = V.vline(id, s, k, g), tier = V.voice[id].L[T[s]].map(e => typeof e === 'string' ? e : e[g === 'm' ? 1 : 0]);
  ok(tier.includes(t), id + ' state ' + s + ' k ' + k + ' says one of its own lines for that mood: ' + t);
}
ok(V.vline('wolf', 3, 0) !== V.vline('wolf', 3, 1) && V.vline('wolf', 3, 3) === V.vline('wolf', 3, 0) && V.vline('wolf', 3, -1) === V.vline('wolf', 3, 1) && typeof V.vline('wolf', 3, NaN) === 'string' && typeof V.vline('wolf', 3, 'x') === 'string', 'the lines rotate, wrap and survive junk');
ok(V.vline('wolf', 3, 0, 'x') === V.vline('wolf', 3, 0, 'f') && V.vline('wolf', 3, 0, undefined) === V.vline('wolf', 3, 0, 'f'), 'an unknown gender is feminine');
// the others keep the shared voice, and a missing voice never leaves her silent
ok(V.vline('camel', 3, 0, 'f') === core.line(3, 0, 'f') && V.vline('oryx', 9, 2, 'm') === core.line(9, 2, 'm') && V.vline(undefined, 5, 1) === core.line(5, 1) && V.vline('rose', 12, 3, 'f') === core.line(12, 3, 'f'), 'a character without a voice speaks the shared lines');
ok(V.vname('camel') === '' && V.vtrait('camel') === '' && V.vname(undefined) === '', 'no persona, no name');
// every name the app gives itself, so a name the user typed can be told apart (pet.js: PET_OWN)
const nm = V.vnames(); ok(nm.length === 19 && IDS.every(id => V.voice[id].n.every(s => nm.includes(s))) && new Set(nm).size === nm.length, 'vnames lists each name once (' + nm.length + ')');
// each one sounds like itself: its own words show up across the six moods
const KEY = { wolf: /القطيع|الذيب|أحرس|نحرس|الباب|حارس|أعوي|الشتا|أثر|يخبّي|أشم|عيني|الليل/, hedgehog: /شوك|أتكوّر|نتكوّر|عرض|تخفيض|القنفذ|متكوّر/, jerboa: /نط|قفز|الليل|اشتري|الطلب/, dhab: /الضب|الجفاف|القليل|جحر|الرمل|الزهد|الشمس/, turtle: /رويدك|مهل|السلحفاة|بيتي|قوقعتي|الأرنب|البطء|أستعجل|نستعجل|يستعجل|الحمل|الموج|رأسي|الطريق|الخطوات/, falcon: /الصقر|الهدف|أرصد|رصدت|أحلّق|الارتفاع|ننقضّ|أنقضّ|جناحه|دقّة|نرتفع|نهبط|متيقّظ|الريح|مني/, hoopoe: /خبر|عاجل|نشرة|تحديث|تقرير|مصادري|تنبيه|الأخبار|الميزانية|الغيم|الحل/, ostrich: /راسي|الرمل|النعامة|فاتورة|أتفاءل|الله كريم|أبتسم|الابتسامة|بعين|الحياة|أشوف|حسبة/, horse: /الأصيل|الخيل|الأصايل|الميدان|الهيبة|كرم|الخيل|المعروف|السمعة|بخطوة|خطوته|يصرف|الحمل|الأهم|الأساسيات/, ibex: /القمة|الطلعة|الصخر|الوعل|الإطلالة|القدم|خطوة|نطلع|الحافة|ثبات|الحمل/ };
for (const id of IDS) { const l = V.voice[id].L.flat(), hit = l.filter(e => KEY[id].test(typeof e === 'string' ? e : e[0])).length; ok(hit >= 9, id + ': at least nine of its eighteen lines use its own words (' + hit + ')'); }
// and they are not alike: the opening of the richest mood differs and no two characters describe themselves the same way
ok(new Set(IDS.map(id => V.voice[id].t[0])).size === 10, 'ten different characters');
// names that every object has are not characters (1.19.0): they get the shared voice and no name of their own, and nothing throws
for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', 'isPrototypeOf']) {
  let r; try { r = [V.vhas(id), V.vname(id, 'f'), V.vname(id, 'm'), V.vtrait(id, 'f'), V.vtrait(id, 'm'), V.vline(id, 5, 0, 'f'), V.vline(id, 12, 2, 'm')]; } catch (e) { r = 'THROWS ' + e.message; }
  ok(Array.isArray(r) && r[0] === false && r[1] === '' && r[2] === '' && r[3] === '' && r[4] === '' && r[5] === core.line(5, 0, 'f') && r[6] === core.line(12, 2, 'm'), id + ': no voice of its own, the shared one speaks (' + (Array.isArray(r) ? r.join('|') : r) + ')');
}
console.log(bad ? bad + ' FAILED of ' + n : 'all ' + n + ' pet-voice checks pass'); process.exit(bad ? 1 : 0);
