/* node tests/gender.test.js: the feminine -> masculine converter (assets/www/gender.js) and a read of every source file.
   1) what each feminine form becomes (commands, "you" verbs, past verbs, endings, prefixes), 2) what must stay as it is (ordinary words
   that look alike), 3) the dictionary is consistent (an answer is never converted again), 4) every source file: any word that looks like a
   feminine "you" is either converted or is in the reviewed look-alike list below, so a new sentence cannot slip through,
   5) the companion's masculine names and lines are left alone (the ten new animals' too, since 1.11.0). */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const G = require(path.join(ROOT, 'assets', 'www', 'gender.js'));
const PET = require(path.join(ROOT, 'assets', 'www', 'pet-core.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const eq = (a, b, m) => ok(a === b, m + '  [got "' + a + '", wanted "' + b + '"]');

/* ---------- 1) what a feminine form becomes ---------- */
const TO_M = [
  // commands
  ['اضغطي', 'اضغط'], ['افتحي', 'افتح'], ['اكتبي', 'اكتب'], ['اختاري', 'اختر'], ['أضيفي', 'أضف'], ['أجيبي', 'أجب'],
  ['ابدئي', 'ابدأ'], ['ابدأي', 'ابدأ'], ['اقرئي', 'اقرأ'], ['اشتري', 'اشترِ'], ['أخفي', 'أخفِ'], ['قولي', 'قل'], ['أنشئي', 'أنشئ'],
  ['ارجعي', 'ارجع'], ['الصقي', 'الصق'], ['احفظي', 'احفظ'], ['احذفي', 'احذف'], ['انتظري', 'انتظر'], ['اسألي', 'اسأل'],
  ['تأكدي', 'تأكد'], ['حطي', 'حط'], ['شوفي', 'شوف'], ['راجعي', 'راجع'], ['قارني', 'قارن'], ['حاولي', 'حاول'], ['تذكري', 'تذكر'],
  ['لا تخترعي', 'لا تخترع'], ['استمري', 'استمر'], ['استخدمي', 'استخدم'], ['استرجعي', 'استرجع'], ['استوردي', 'استورد'],
  // commands with a mark that tells them from another word
  ['جرّبي', 'جرّب'], ['جربي', 'جرب'], ['علّمي', 'علّم'], ['غيّري', 'غيّر'], ['فكّري', 'فكّر'], ['قسّمي', 'قسّم'], ['سجّلي', 'سجّل'],
  ['رتّبي', 'رتّب'], ['رجّعي', 'رجّع'], ['وقّفي', 'وقّف'], ['رحّلي', 'رحّل'], ['ذكّري', 'ذكّر'], ['حوّلي', 'حوّل'], ['فعّلي', 'فعّل'],
  ['تراجعي', 'تراجع'], ['تفعّلينها', 'تفعّلها'], ['تعلّمي', 'تعلّم'], ['حدّثي', 'حدّث'], ['سوّي', 'سوِّ'], ['خلّي', 'خلّ'], ['حلّلي', 'حلّل'], ['كمّلي', 'كمّل'], ['لخّصي', 'لخّص'], ['نظّفي', 'نظّف'],
  // with an object ending
  ['أضيفيه', 'أضفه'], ['أضيفيها', 'أضفها'], ['ضيفيه', 'ضفه'], ['ضيفيها', 'ضفها'], ['اختاريه', 'اختره'], ['علّميني', 'علّمني'], ['ذكّريني', 'ذكّرني'],
  ['امسحيها', 'امسحها'], ['غيّريه', 'غيّره'], ['حوّليه', 'حوّله'], ['فعّليها', 'فعّلها'], ['سجّليها', 'سجّلها'], ['أنشئيها', 'أنشئها'], ['أنشئيه', 'أنشئه'],
  ['اشتريه', 'اشترِه'], ['أعطيني', 'أعطني'], ['تجاهليها', 'تجاهلها'], ['الصقيها', 'الصقها'], ['انسخيه', 'انسخه'], ['اربطيه', 'اربطه'], ['راجعيها', 'راجعها'],
  ['أوقفيه', 'أوقفه'], ['علّميه', 'علّمه'], ['جرّبيه', 'جرّبه'],
  // with a prefix letter
  ['وافتحي', 'وافتح'], ['وجرّبي', 'وجرّب'], ['وشوفي', 'وشوف'], ['فتأكدي', 'فتأكد'], ['فخصّصي', 'فخصّص'], ['وخلّي', 'وخلّ'], ['وقولي', 'وقل'],
  ['وأضيفي', 'وأضف'], ['وغيّري', 'وغيّر'], ['وحدّثيه', 'وحدّثه'], ['والصقيه', 'والصقه'], ['وأعطيني', 'وأعطني'], ['وانسخي', 'وانسخ'], ['وأجيبي', 'وأجب'],
  ['وابدئي', 'وابدأ'], ['وحددي', 'وحدد'], ['وحطي', 'وحط'],
  // "you" in the present
  ['تقدرين', 'تقدر'], ['تضيفين', 'تضيف'], ['تشترين', 'تشتري'], ['تبين', 'تبي'], ['تبدين', 'تبدأ'], ['تلغين', 'تلغي'], ['تحتاجين', 'تحتاج'],
  ['تغيّرين', 'تغيّر'], ['توفّرين', 'توفّر'], ['وتقدرين', 'وتقدر'], ['لتشوفين', 'لتشوف'], ['وتشوفين', 'وتشوف'], ['تحذفينهم', 'تحذفهم'],
  ['وتحذفينهم', 'وتحذفهم'], ['تبينها', 'تبيها'], ['تشترينها', 'تشتريها'], ['تشترينه', 'تشتريه'], ['تلغينه', 'تلغيه'], ['تتابعينها', 'تتابعها'],
  ['تشوفينه', 'تشوفه'], ['تحددينه', 'تحدده'], ['تصيغينه', 'تصيغه'], ['تعرفينه', 'تعرفه'], ['تلصقينها', 'تلصقها'], ['تتجاهلينه', 'تتجاهله'],
  ['تتراجعين', 'تتراجع'], ['تقدرين تتراجعين عن أي وحدة', 'تقدر تتراجع عن أي وحدة'],
  // "you" in the past
  ['اخترتي', 'اخترت'], ['ألغيتي', 'ألغيت'], ['ووفّرتي', 'ووفّرت'], ['عدّلتيها', 'عدّلتها'], ['علّمتيها', 'علّمتها'], ['أوقفتيها', 'أوقفتها'],
  ['نسختيه', 'نسخته'], ['اشتريتيه', 'اشتريته'], ['ادخرتيه', 'ادخرته'], ['حذفتي', 'حذفت'], ['حطيتي', 'حطيت'], ['صرفتي', 'صرفت'], ['سددتي', 'سددت'],
  ['استلمتي', 'استلمت'], ['اشتريتي', 'اشتريت'], ['تابعتي', 'تابعت'], ['تخلّيتي', 'تخلّيت'], ['تسلفتي', 'تسلفت'], ['عبّيتي', 'عبّيت'], ['قلّلتي', 'قلّلت'],
  // words that name you
  ['ناوية', 'ناوي'], ['أنتِ', 'أنتَ'], ['وأنتِ', 'وأنتَ'], ['أضفتِ', 'أضفتَ'], ['أوقفتِ', 'أوقفتَ'],
  // whole sentences keep what is around the word
  ['تنطبق على الرسائل اللي توصل بعد ما تفعّلينها فقط', 'تنطبق على الرسائل اللي توصل بعد ما تفعّلها فقط'], ['اللي اخترتي إضافتها بنفسي', 'اللي اخترت إضافتها بنفسي'],
  ['اضغطي على الزر', 'اضغط على الزر'], ['تقدرين تضيفين بند جديد بزر +', 'تقدر تضيف بند جديد بزر +'],
  ['وضع مريح نسبيًا لو ناوية تشترين على دفعات صغيرة.', 'وضع مريح نسبيًا لو ناوي تشتري على دفعات صغيرة.'],
  ['القرار لك وأنتِ أعرف بوضعك.', 'القرار لك وأنتَ أعرف بوضعك.'],
  ['<b>اضغطي</b> 3 مرات', '<b>اضغط</b> 3 مرات'], ['اللي تبينها: اختاري واحد', 'اللي تبيها: اختر واحد'],
  ['لو حذفتي المفتاح من هنا يُمسح من جوالك', 'لو حذفت المفتاح من هنا يُمسح من جوالك'],
  ['ما حطيتي راتبك بعد. حطيه ومن أي شهر يبدأ', 'ما حطيت راتبك بعد. حطه ومن أي شهر يبدأ'],
  // 1.17.0, the assistant with several services
  ['شيلي مفتاحها واستخدمي مزوّد ثاني', 'شيل مفتاحها واستخدم مزوّد ثاني'], ['ولو أنشأتيه قبل شوي', 'ولو أنشأته قبل شوي'],
  ['ما رد أي من المزوّدين اللي أضفتيهم', 'ما رد أي من المزوّدين اللي أضفتهم'], ['محفوظ بس ما فعّلتيه بعد', 'محفوظ بس ما فعّلته بعد'],
  ['تضيفين أكثر من خدمة وترتّبينها من الأفضل للأقل', 'تضيف أكثر من خدمة وترتّبها من الأفضل للأقل'], ['قدّمي', 'قدّم'], ['أخّري', 'أخّر']
];
TO_M.forEach(([f, m]) => eq(G.text(f), m, 'feminine -> masculine: ' + f));

/* ---------- 2) what must stay as it is ---------- */
const STAY = [
  // everyday words that are the same letters as a command without its shadda
  'علمي', 'غيري', 'فكري', 'قسمي', 'سجلي', 'رتبي', 'وقفي', 'رجعي', 'خلي', 'فعلي', 'تعلمي', 'حدثي', 'رحلي', 'سوي', 'ذكري', 'حولي', 'وفرتي', 'نسختي',
  // a first-person word that is the same letters as a command with another hamza
  'أشتري', 'أعطي', 'أبقيه', 'ألغيه', 'أبنيه', 'أبني', 'نخلي', 'نسوي', 'ونمشيها',
  // words that merely end the same way
  'تعيين', 'تنبيه', 'التنبيه', 'تقدرون', 'يقدر', 'تقدر', 'اللي', 'عليها', 'علينا', 'راتبي', 'صرفي', 'حسابي', 'ميزانيتي', 'مناسباتي', 'طريقتي', 'أسئلتي',
  'الشهري', 'اختياري', 'جيزاني', 'نجدي', 'سعودي', 'يغطي', 'يكفي', 'تنتهي', 'ينتهي', 'ماشي', 'باقي', 'متبقي', 'إجمالي', 'عندي', 'لنفسي', 'بنفسي', 'حوالي',
  'تابي', 'رخصتي', 'نوفي', 'نادي', 'وبتعدي', 'ليش', 'الله', 'وفرة', 'فيّاض', 'فيّاضة', 'ملكة', 'مبسوط', 'اضغط', 'اختر', 'جرّب', 'علّم', 'تقدر'
];
STAY.forEach(w => eq(G.text(w), w, 'left alone: ' + w));
eq(G.text(''), '', 'an empty text stays empty');
eq(G.text(null), '', 'null is an empty text');
eq(G.text('123 ريال • 45%'), '123 ريال • 45%', 'numbers and signs are not touched');
eq(G.text('Fayyad budget app'), 'Fayyad budget app', 'Latin text is not touched');
eq(G.t('اضغطي'), 'اضغطي', 'GEN.t keeps the feminine when the page is feminine');

/* ---------- 3) the dictionary is consistent ---------- */
let entries = 0;
G.LIST.forEach(e => {
  const at = e.indexOf('>'), key = at < 0 ? e : e.slice(0, at);
  entries++;
  const m = G.text(key);
  ok(m !== key, 'every dictionary entry converts: ' + key);
  eq(G.text(m), m, 'an answer is not converted again: ' + key + ' -> ' + m);
});
ok(entries >= 120, 'the dictionary has its entries (' + entries + ')');
const seen = {}; G.LIST.forEach(e => { const k = e.split('>')[0]; ok(!seen[k], 'no entry twice: ' + k); seen[k] = 1; });

/* ---------- 4) every source file: a word that looks like a feminine "you" is converted or reviewed ---------- */
const { SAFE, LOOKS } = require('./gender.safe.js');
function sources() {
  const out = ['tools/save-plan-app.html', 'tools/patch_app.py', 'tools/identity_art.py', 'AndroidManifest.xml', 'tools/share/onboard.js', 'tools/share_patch.py'].filter(f => fs.existsSync(path.join(ROOT, f))).map(f => path.join(ROOT, f));
  const walk = (d, ext) => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, ext); else if (ext.test(e.name)) out.push(p); });
  walk(path.join(ROOT, 'assets', 'www'), /\.js$/); walk(path.join(ROOT, 'src'), /\.java$/); walk(path.join(ROOT, 'res'), /\.xml$/);
  return out.filter(f => fs.existsSync(f) && !/pet-px\.js$|pet-ch\.js$|pet-art\.js$|gender\.js$/.test(f));
}
let files = 0, converted = 0, unknown = {};
sources().forEach(f => {
  files++;
  const s = fs.readFileSync(f, 'utf8'), re = /[ء-ْٱ]+/g;
  let m;
  while ((m = re.exec(s))) {
    const raw = m[0], pl = raw.replace(/[ً-ْـ]/g, '');
    const looks = LOOKS.some(r => r.test(pl)) || /ِ/.test(raw) || /ّي$/.test(raw);   /* 1.16.0: a two-letter stem with a shadda (فكّي) is too short for LOOKS */
    if (!looks) continue;
    if (G.word(raw) !== raw) { converted++; continue; }
    if (!SAFE.has(pl)) unknown[pl] = (unknown[pl] || path.relative(ROOT, f));
  }
});
ok(files > 25, 'the read covers the source files (' + files + ')');
ok(converted > 150, 'a good many feminine words are found and converted in the sources (' + converted + ')');
const un = Object.keys(unknown);
ok(un.length === 0, 'every word that looks like a feminine "you" is converted or in the reviewed list; add the new one to gender.js or to SAFE here: ' + un.map(w => w + ' (' + unknown[w] + ')').join(', '));

/* ---------- 5) the companion's masculine names and lines are left alone ---------- */
for (let n = 1; n <= PET.COUNT; n++) {
  eq(G.text(PET.name(n, false, 'm')), PET.name(n, false, 'm'), 'masculine name of state ' + n + ' is left alone');
  for (let k = 0; k < 4; k++) { const l = PET.line(n, k, 'm'); eq(G.text(l), l, 'masculine line ' + k + ' of state ' + n + ' is left alone'); }
}
[1, 2, 3].forEach(i => { const t = PET.THREE[i]; const nm = PET.name(t, true, 'm'); eq(G.text(nm), nm, 'masculine name in the 3-state mode (' + t + ') is left alone'); });

/* 1.11.0: the ten new animals speak in the user's gender; the masculine name, character and every masculine line come through the converter untouched */
const V = require(path.join(ROOT, 'assets', 'www', 'pet-voice.js'));
Object.keys(V.voice).forEach(id => {
  eq(G.text(V.vname(id, 'm')), V.vname(id, 'm'), id + ': the masculine name is left alone');
  eq(G.text(V.vtrait(id, 'm')), V.vtrait(id, 'm'), id + ': the masculine character is left alone');
  for (let n = 1; n <= 12; n++) for (let k = 0; k < 3; k++) { const l = V.vline(id, n, k, 'm'); eq(G.text(l), l, id + ': masculine line ' + k + ' of state ' + n + ' is left alone'); }
});

/* ---------- 6) the app's name (v1.10.0): فيّاض is a masculine noun, it must come through the converter untouched ---------- */
eq(G.text('فيّاض'), 'فيّاض', 'the name alone is left alone');
eq(G.text('فيّاضة'), 'فيّاضة', 'the companion\'s feminine default name is left alone');
eq(G.text('اسألي فيّاض'), 'اسأل فيّاض', 'the command next to the name is converted, the name is not');
eq(G.text('مساعد فيّاض'), 'مساعد فيّاض', 'the assistant\'s title is left alone');
eq(G.text('فيّاض يكتب'), 'فيّاض يكتب', 'the writing label is already the same for both');
eq(G.text('فيّاض ما يأخذ منك شي ولا فيه سيرفر بيننا'), 'فيّاض ما يأخذ منك شي ولا فيه سيرفر بيننا', 'the sentence about the key is the same for both');
eq(G.text('لما تفتحين فيّاض'), 'لما تفتح فيّاض', '"when you open" next to the name is converted');
eq(G.text('افتحي إعدادات الجوال وخلّي «فيّاض» بدون قيود'), 'افتح إعدادات الجوال وخلّ «فيّاض» بدون قيود', 'the battery sentence keeps the name in its brackets');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
console.log('all gender checks pass');
