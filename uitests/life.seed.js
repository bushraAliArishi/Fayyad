// Test helper (1.24.0, not shipped): fills D.lf of the page with a fortnight of believable data, the same for the page test, the contrast pass and the pictures.
// It runs inside the page (page.evaluate), so it is one self-contained function: it uses the app's own rules file (LIFEC) and its own save().
// T is the day the page believes it is (YYYY-MM-DD). Returns the ids of the five habits and the four goals.
// 1.25.0: the argument may also be [T, pictures]: then four dreams are put on the dream board too (pictures = four JPEG data addresses): one with no words, one that came true.
module.exports = function seedLife(arg) {
  const T = Array.isArray(arg) ? arg[0] : arg, DR = Array.isArray(arg) ? arg[1] : null;
  const C = LIFEC, S = C.empty(), A = C.add(T, -14), y = +T.slice(0, 4);
  const w = C.addHabit(S, { n: 'شرب الماء', k: 'c', t: 8, u: 'كوب' }, A);
  const rd = C.addHabit(S, { n: 'القراءة', k: 'c', t: 10, u: 'صفحة' }, A);
  const sp = C.addHabit(S, { n: 'الرياضة', k: 'k', d: [6, 1, 3] }, A);
  const az = C.addHabit(S, { n: 'الأذكار', k: 'k' }, A);
  const rv = C.addHabit(S, { n: 'مراجعة المصروف', k: 'k' }, A);
  for (let i = 6; i >= 0; i--) {
    const d = C.add(T, -i), k = 6 - i;
    C.setValue(S, d, w, i === 0 ? 5 : 8, T);
    C.setValue(S, d, rd, k % 3 === 0 ? 10 : 4, T);
    C.setDone(S, d, az, true, T);
    if (i !== 4 && i !== 0) C.setDone(S, d, rv, true, T);
    if (i > 0) { C.setMood(S, d, (k % 6) + 1, k === 3 ? 'يوم هادئ مع العائلة' : '', T); C.setSleep(S, d, 6 + (k % 4) * 0.5, T); }
  }
  C.setDone(S, C.add(T, -2), sp, true, T);
  C.setMood(S, T, 1, 'خلصت شغلة مهمة', T); C.setSleep(S, T, 7.5, T);
  const g1 = C.addGoal(S, { n: 'قراءة 24 كتاب', y, k: 'c', t: 24, u: 'كتاب' }, T); C.setGoalCount(S, g1, 17, T);
  const g2 = C.addGoal(S, { n: 'تعلّم لغة جديدة', y, k: 'k' }, T);
  const g3 = C.addGoal(S, { n: 'إنهاء الدورة', y, k: 'k' }, T); C.setGoalDone(S, g3, true, T);
  const g4 = C.addGoal(S, { n: 'المشي 500 كم', y, k: 'c', t: 500, u: 'كم' }, T); C.setGoalCount(S, g4, 480, T);
  if (DR) {
    C.addDream(S, { n: 'بيت صغير', img: DR[0] }, A);
    C.addDream(S, { n: 'رحلة مع العائلة', img: DR[1] }, A);
    C.addDream(S, { n: '', img: DR[2] }, A);
    const d4 = C.addDream(S, { n: 'دراسة', img: DR[3] }, A);
    C.editDream(S, d4, { n: 'دراسة', done: true }, C.add(T, -3));
  }
  C.sync(S, T); D.lf = S; save();
  return { h: { w, rd, sp, az, rv }, g: { g1, g2, g3, g4 } };
};
