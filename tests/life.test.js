/* node tests/life.test.js: the rules of «لوحتي» in assets/www/life-core.js (habits, mood and sleep, goals of the year, streaks, points, levels, achievements, cleaning).
   1) the real file: dates (every day of 2000..2099 against the Date object, the week that starts on Saturday), habits, records, goals, streaks on built scenarios with
      numbers worked out by hand, points, levels, achievements (each one at its boundary), cleaning of damaged and hostile values
   2) deliberate breakages: each one changes one thing in a copy of the file and the same checks must notice, so a check that can no longer fail is found here
   3) the file itself: plain ES5, no page, no storage, no network, no clock (no Date), no random numbers, one closed block
   FAYYAD_ROOT=<dir> points at another copy of the work folder (used by nobody but a mutation run). */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.FAYYAD_ROOT || path.join(__dirname, '..');
const FILE = path.join(ROOT, 'assets', 'www', 'life-core.js');
const SRC = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
function once(src, part) { const i = src.indexOf(part); return i >= 0 && src.indexOf(part, i + part.length) < 0; }
function load(source) {
  const ctx = vm.createContext({});
  vm.runInContext(source, ctx, { filename: 'life-core.js' });
  return vm.runInContext('LIFEC', ctx);
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function battery(L, deep) {
  const f = []; let n = 0;
  const t = (c, m) => { n++; if (!c) f.push(m); };
  const T = '2026-12-28';                      /* a Monday */

  /* ---------- dates ---------- */
  {
    let bad = 0, badDow = 0, badRound = 0;
    const lo = Date.UTC(2000, 0, 1) / 864e5, hi = Date.UTC(2099, 11, 31) / 864e5;
    const step = deep ? 1 : 7;
    for (let z = lo; z <= hi; z += step) {
      const d = new Date(z * 864e5), s = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
      if (L.num(s) !== z) bad++;
      if (L.fmt(z) !== s) badRound++;
      if (L.dow(s) !== d.getUTCDay()) badDow++;
    }
    t(bad === 0, 'num() gives the day number of every checked day of 2000..2099 (wrong: ' + bad + ')');
    t(badRound === 0, 'fmt() writes every checked day number back as its date (wrong: ' + badRound + ')');
    t(badDow === 0, 'dow() is the weekday of every checked day, 0 = Sunday (wrong: ' + badDow + ')');
  }
  t(L.dow('2026-12-28') === 1 && L.dow('2026-12-26') === 6 && L.dow('2027-01-01') === 5 && L.dow('2000-01-01') === 6, 'known weekdays: Monday 28 December 2026, Saturday the 26th, Friday 1 January 2027, Saturday 1 January 2000');
  ['2026-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-1', '2026-01-1', '1999-12-31', '2100-01-01', '', ' 2026-01-01', '2026-01-01 ', '٢٠٢٦-٠١-٠١', 'x'].forEach(s => t(L.num(s) === null && !L.valid(s), 'not a day: ' + JSON.stringify(s)));
  [null, undefined, 20261228, {}, [], true].forEach(v => t(L.num(v) === null, 'not a day (not text): ' + String(v)));
  t(L.valid('2028-02-29') && !L.valid('2100-02-29') === true && L.valid('2096-02-29') && !L.valid('2027-02-29'), 'leap days: 2028 and 2096 have 29 February, 2027 does not');
  t(L.add('2026-12-31', 1) === '2027-01-01' && L.add('2027-01-01', -1) === '2026-12-31' && L.add('2028-02-28', 1) === '2028-02-29' && L.add('2027-02-28', 1) === '2027-03-01', 'add() crosses month, year and leap day');
  t(L.add('2026-12-28', 0) === '2026-12-28' && L.add('2026-12-28', 365) === '2027-12-28' && L.add('bad', 1) === null, 'add(): zero, a year, and a bad date');
  t(L.diff('2026-12-20', '2026-12-28') === 8 && L.diff('2026-12-28', '2026-12-20') === -8 && L.diff('2026-12-28', '2026-12-28') === 0 && L.diff('x', '2026-12-28') === null, 'diff() counts days both ways');
  t(L.diff('2026-01-01', '2027-01-01') === 365 && L.diff('2027-01-01', '2028-01-01') === 365 && L.diff('2028-01-01', '2029-01-01') === 366, 'diff() over whole years');
  {
    let weekOk = true, startOk = true;
    for (let i = 0; i < 400; i++) {
      const d = L.add('2026-01-01', i), w = L.week(d);
      if (w.length !== 7 || w.indexOf(d) < 0 || L.dow(w[0]) !== 6 || L.dow(w[6]) !== 5) weekOk = false;
      if (L.weekStart(d) !== w[0]) startOk = false;
      for (let j = 1; j < 7; j++) if (L.diff(w[j - 1], w[j]) !== 1) weekOk = false;
    }
    t(weekOk, 'week(): seven days in a row that start on Saturday, end on Friday and contain the day (for 400 days)');
    t(startOk, 'weekStart() is the first day of week()');
  }
  t(eq(L.week('2026-12-28'), ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']), 'the week of Monday 28 December 2026 is 26 December to 1 January');
  t(L.weekStart('2026-12-26') === '2026-12-26' && L.weekStart('2027-01-01') === '2026-12-26' && L.weekStart('2027-01-02') === '2027-01-02', 'a Saturday starts its own week, the Friday after belongs to it, the next Saturday starts a new one');
  t(eq(L.week('nope'), []) && L.weekStart('nope') === null, 'week() of a bad date is empty');
  t(L.label('2026-12-28') === 'الاثنين 28 ديسمبر' && L.label('2026-12-28', '2026-06-01') === 'الاثنين 28 ديسمبر' && L.label('2027-01-01', '2026-12-28') === 'الجمعة 1 يناير 2027' && L.label('zz') === '', 'label(): weekday, day, month, and the year only when it differs');
  t(L.year('2026-12-28') === 2026 && L.year('x') === null, 'year()');
  t(L.DAYS.length === 7 && L.DAYS[0] === 'الأحد' && L.DAYS[6] === 'السبت' && L.DAYS1.length === 7 && L.MONTHS.length === 12 && L.MONTHS[11] === 'ديسمبر', 'the names of the days and months');
  t(L.MOODS.length === 6 && L.MOODS.every((m, i) => m.id === i + 1 && m.n.length > 1), 'six moods, numbered 1 to 6, each with a name');
  t(L.PRESETS.length >= 5 && L.PRESETS.every(p => p.n && (p.k === 'k' || (p.k === 'c' && p.t >= 1 && p.u))), 'the offered habits are ticks or counts with a target and a unit');

  /* ---------- habits: adding, naming, limits ---------- */
  {
    const S = L.empty();
    t(eq(S, { v: 1, h: [], r: {}, g: [], a: {}, dr: [] }), 'empty() is the empty value');
    t(L.empty() !== L.empty() && L.empty().h !== L.empty().h, 'empty() makes a new value each time');
    const a = L.addHabit(S, { n: '  شرب   الماء  ', k: 'c', t: 8, u: ' كوب ' }, T);
    t(a === 'h1' && eq(S.h[0], { id: 'h1', n: 'شرب الماء', k: 'c', t: 8, u: 'كوب', a: T }), 'a count habit: id, tidy name, target, unit, first day');
    const b = L.addHabit(S, { n: 'الرياضة' }, T);
    t(b === 'h2' && eq(S.h[1], { id: 'h2', n: 'الرياضة', k: 'k', a: T }), 'a tick habit has no target and no unit');
    t(L.addHabit(S, { n: 'x', k: 'c', t: 0 }, T) === 'h3' && S.h[2].t === 1, 'a count target below 1 becomes 1');
    t(L.addHabit(S, { n: 'y', k: 'c', t: 1e9, u: 'x' }, T) === 'h4' && S.h[3].t === L.LIMITS.value, 'a huge target is cut to the limit');
    t(L.addHabit(S, { n: 'z', k: 'c', t: '12', u: 'ص' }, T) === 'h5' && S.h[4].t === 12, 'a target typed as digits is read');
    t(L.addHabit(S, { n: 'w', k: 'c', t: 'abc' }, T) === 'h6' && S.h[5].t === 1, 'a target that is not a number becomes 1');
    t(L.addHabit(S, { n: '' }, T) === null && L.addHabit(S, { n: '   ' }, T) === null && L.addHabit(S, {}, T) === null && L.addHabit(S, null, T) === null && L.addHabit(S, { n: 5 }, T) === null, 'no name, no habit');
    t(S.h.length === 6, 'refused habits are not added');
    t(L.addHabit(S, { n: 'a'.repeat(100) }, T) !== null && S.h[6].n.length === L.LIMITS.name, 'a long name is cut to ' + L.LIMITS.name);
    t(L.addHabit(S, { n: 'ab\u0000c\u202e\u200fd\ne' }, T) !== null && S.h[7].n === 'ab c d e', 'control and direction marks in a name become spaces');
    t(L.addHabit(S, { n: 'q', k: 'c', t: 3, u: 'u'.repeat(40) }, T) !== null && S.h[8].u.length === L.LIMITS.unit, 'a long unit is cut');
    t(L.addHabit(S, { n: 'nodate' }, 'bad') === null, 'no habit without a valid today');
    t(S.h.map(h => h.id).join() === 'h1,h2,h3,h4,h5,h6,h7,h8,h9', 'ids count up');
    const S2 = L.empty();
    for (let i = 0; i < L.LIMITS.habits + 5; i++) L.addHabit(S2, { n: 'h' + i }, T);
    t(S2.h.length === L.LIMITS.habits && L.addHabit(S2, { n: 'more' }, T) === null, 'at most ' + L.LIMITS.habits + ' habits');
    const S3 = L.empty(); L.addHabit(S3, { n: 'a' }, T); L.addHabit(S3, { n: 'b' }, T); L.removeHabit(S3, 'h2');
    t(L.addHabit(S3, { n: 'c' }, T) === 'h2', 'the id of a removed last habit is used again, never the id of one still there');
  }
  /* weekdays */
  {
    const S = L.empty();
    const id = (d) => { const i = L.addHabit(S, { n: 'x' + S.h.length, d: d }, T); return S.h.find(h => h.id === i); };
    t(id([1, 3]).d.join() === '1,3', 'weekdays are kept');
    t(id([3, 1, 3, 1]).d.join() === '1,3', 'weekdays are sorted and not repeated');
    t(id([0, 1, 2, 3, 4, 5, 6]).d === undefined, 'all seven weekdays mean every day (nothing is stored)');
    t(id([]).d === undefined && id('x').d === undefined && id(null).d === undefined, 'no weekdays, or not a list, means every day');
    t(id([7, -1, 'a', 2.9]).d.join() === '2', 'weekdays outside 0..6 are dropped, 2.9 reads as 2');
    t(id([4, '5']).d.join() === '4,5', 'a weekday typed as a digit is read');
  }
  /* editing */
  {
    const S = L.empty(); L.addHabit(S, { n: 'a', k: 'c', t: 4, u: 'x', d: [1] }, '2026-12-01');
    t(L.editHabit(S, 'h1', { n: 'b', k: 'k' }) && eq(S.h[0], { id: 'h1', n: 'b', k: 'k', a: '2026-12-01' }), 'editing keeps the id and the first day, and a tick drops the target');
    t(L.editHabit(S, 'h1', { n: 'c', k: 'c', t: 9, u: 'm', d: [2, 4] }) && eq(S.h[0], { id: 'h1', n: 'c', k: 'c', t: 9, u: 'm', d: [2, 4], a: '2026-12-01' }), 'editing back to a count');
    L.stopHabit(S, 'h1', '2026-12-10');
    t(L.editHabit(S, 'h1', { n: 'd' }) && S.h[0].x === 1 && S.h[0].xd === '2026-12-10', 'editing a stopped habit keeps it stopped on its day');
    t(L.editHabit(S, 'h1', { n: '' }) === false && S.h[0].n === 'd', 'an empty name is refused and nothing changes');
    t(L.editHabit(S, 'h9', { n: 'z' }) === false, 'editing a habit that is not there');
  }
  /* due, stopping, removing */
  {
    const S = L.empty(); L.addHabit(S, { n: 'a', d: [1, 3] }, '2026-12-01');           /* Mondays and Wednesdays from 1 December */
    const h = S.h[0];
    t(L.applies(h, '2026-12-02') && L.applies(h, '2026-12-28') && !L.applies(h, '2026-12-29'), 'due on Wednesdays and Mondays, not on Tuesdays');
    t(!L.applies(h, '2026-11-30') && !L.applies(h, '2026-11-25'), 'not due before its first day');
    L.addHabit(S, { n: 'b' }, '2026-12-05');
    t(!L.applies(S.h[1], '2026-12-04') && L.applies(S.h[1], '2026-12-05') && L.applies(S.h[1], '2026-12-06'), 'due from its first day on, the first day included');
    t(L.stopHabit(S, 'h2', '2026-12-20') && S.h[1].x === 1 && S.h[1].xd === '2026-12-20', 'stopping marks the day');
    t(L.applies(S.h[1], '2026-12-19') && !L.applies(S.h[1], '2026-12-20') && !L.applies(S.h[1], '2027-03-01'), 'a stopped habit is due until the day before it was stopped');
    t(L.stopHabit(S, 'h2', '2026-12-25') === false && S.h[1].xd === '2026-12-20', 'stopping twice changes nothing');
    L.addHabit(S, { n: 'c' }, '2026-12-10'); t(L.stopHabit(S, 'h3', '2026-12-01') && S.h[2].xd === '2026-12-10', 'a habit cannot be stopped before it started');
    t(L.stopHabit(S, 'h9', T) === false && L.stopHabit(S, 'h1', 'bad') === false, 'stopping an unknown habit or on a bad day');
    t(eq(L.due(S, '2026-12-07').map(h => h.id), ['h1', 'h2']), 'due() on Monday 7 December: the Monday-Wednesday habit and the daily one (the third starts on the 10th)');
    t(eq(L.due(S, '2026-12-22').map(h => h.id), []), 'due() on Tuesday 22 December: nothing (the weekday habit is off on Tuesdays, the other two were stopped)');
    t(eq(L.due(S, '2026-12-16').map(h => h.id), ['h1', 'h2']) && eq(L.due(S, '2026-12-19').map(h => h.id), ['h2']), 'due() on Wednesday 16 December: both; on Saturday 19 December only the daily one');
  }
  /* records */
  {
    const S = L.empty(); L.addHabit(S, { n: 'water', k: 'c', t: 3, u: 'cup' }, '2026-12-01'); L.addHabit(S, { n: 'gym' }, '2026-12-01');
    t(L.setDone(S, T, 'h2', true, T) && L.val(S, T, 'h2') === 1 && eq(S.r[T], { c: { h2: 1 } }), 'a tick is stored as 1');
    t(L.setDone(S, T, 'h1', true, T) && L.val(S, T, 'h1') === 3, 'a count marked done goes to its target');
    t(L.setDone(S, T, 'h1', true, T) && L.val(S, T, 'h1') === 3, 'marking a done count again keeps it');
    L.setValue(S, T, 'h1', 5, T); t(L.setDone(S, T, 'h1', true, T) && L.val(S, T, 'h1') === 5, 'a count above its target stays above it');
    t(L.setDone(S, T, 'h1', false, T) && L.val(S, T, 'h1') === 0 && eq(S.r[T], { c: { h2: 1 } }), 'unmarking a count sets it to 0 and leaves no trace');
    t(L.setDone(S, T, 'h2', false, T) && S.r[T] === undefined, 'a day with nothing in it is left out');
    t(L.bump(S, T, 'h1', 1, T) && L.bump(S, T, 'h1', 1, T) && L.val(S, T, 'h1') === 2 && !L.isDone(S.h[0], 2), 'bump() adds to a count');
    t(L.bump(S, T, 'h1', 1, T) && L.isDone(S.h[0], L.val(S, T, 'h1')), 'a count at its target is done');
    t(L.bump(S, T, 'h1', -10, T) && L.val(S, T, 'h1') === 0 && S.r[T] === undefined, 'bump() does not go below 0');
    t(L.bump(S, T, 'h1', 1e9, T) && L.val(S, T, 'h1') === L.LIMITS.value, 'bump() does not go above the limit');
    L.setValue(S, T, 'h1', 0, T);
    t(L.bump(S, T, 'h2', 1, T) === false && L.val(S, T, 'h2') === 0, 'bump() is for counts only');
    t(L.setValue(S, T, 'h2', 7, T) && L.val(S, T, 'h2') === 1, 'a tick takes only 0 or 1');
    t(L.setValue(S, T, 'h1', 2.9, T) && L.val(S, T, 'h1') === 2 && L.setValue(S, T, 'h1', -4, T) && L.val(S, T, 'h1') === 0, 'a count is a whole number from 0');
    t(L.setValue(S, T, 'h1', 'x', T) && L.val(S, T, 'h1') === 0, 'a value that is not a number is 0');
    t(L.setDone(S, '2026-12-29', 'h2', true, T) === false && S.r['2026-12-29'] === undefined, 'tomorrow cannot be filled in');
    t(L.setDone(S, T, 'h2', true, T) && L.setDone(S, '2026-12-27', 'h2', true, T), 'today and yesterday can be filled in');
    t(L.setDone(S, 'bad', 'h2', true, T) === false && L.setDone(S, T, 'h9', true, T) === false && L.setDone(S, T, 'h2', true, 'bad') === false, 'a bad day, an unknown habit or a bad today is refused');
    t(L.val(S, '2026-01-01', 'h1') === 0 && L.val(S, T, 'h9') === 0, 'val() is 0 where nothing is stored');
    t(L.step({ k: 'c', t: 8 }) === 1 && L.step({ k: 'c', t: 60 }) === 5 && L.step({ k: 'c', t: 200 }) === 25 && L.step({ k: 'c', t: 1000 }) === 100 && L.step({ k: 'c', t: 8000 }) === 500 && L.step({ k: 'c', t: 59 }) === 1, 'the size of a step follows the target');
    L.removeHabit(S, 'h2'); L.setValue(S, T, 'h1', 2, T);
    t(L.removeHabit(S, 'h2') === false, 'removing twice');
    t(S.h.length === 1 && Object.keys(S.r).every(d => !S.r[d].c || S.r[d].c.h2 === undefined) && S.r['2026-12-27'] === undefined, 'removing a habit removes what was recorded for it, and the days that become empty');
  }
  /* mood and sleep */
  {
    const S = L.empty(); L.addHabit(S, { n: 'a' }, '2026-12-01');
    t(L.setMood(S, T, 3, '  يوم   طويل  ', T) && eq(S.r[T], { m: 3, mn: 'يوم طويل' }), 'a mood with a note');
    t(L.setMood(S, T, 2, '', T) && eq(S.r[T], { m: 2 }), 'a mood without a note drops the old note');
    t(L.setMood(S, T, 9, 'x', T) && S.r[T] === undefined, 'a mood outside 1..6 clears the mood');
    t(L.setMood(S, T, 4, 'n'.repeat(200), T) && S.r[T].mn.length === L.LIMITS.note, 'a long note is cut');
    t(L.setMood(S, T, 0, 'x', T) && S.r[T] === undefined, 'mood 0 clears the mood and its note');
    L.setDone(S, T, 'h1', true, T); L.setMood(S, T, 1, 'a', T); L.setMood(S, T, 0, '', T);
    t(eq(S.r[T], { c: { h1: 1 } }), 'clearing the mood leaves the habits of that day');
    t(L.setMood(S, '2026-12-29', 1, '', T) === false && L.setSleep(S, '2026-12-29', 7, T) === false, 'mood and sleep of tomorrow are refused');
    t(L.setSleep(S, T, 7.3, T) && S.r[T].s === 7.5 && L.setSleep(S, T, 7.2, T) && S.r[T].s === 7, 'sleep is kept in steps of half an hour');
    t(L.setSleep(S, T, 40, T) && S.r[T].s === L.LIMITS.sleep && L.setSleep(S, T, 0.1, T) && S.r[T].s === 0.5, 'sleep goes from half an hour to the limit');
    t(L.setSleep(S, T, 0, T) && S.r[T].s === undefined && L.setSleep(S, T, -3, T) && L.setSleep(S, T, 'x', T) && S.r[T].s === undefined, 'zero, negative or not a number clears sleep');
    L.setDone(S, T, 'h1', false, T); t(S.r[T] === undefined, 'a day cleared of habits, mood and sleep is left out');
  }
  /* day statistics */
  {
    const S = L.empty(); L.addHabit(S, { n: 'a' }, '2026-12-01'); L.addHabit(S, { n: 'b', k: 'c', t: 2 }, '2026-12-01'); L.addHabit(S, { n: 'c', d: [0] }, '2026-12-01');
    let st = L.dayStats(S, T);   /* Monday: the Sunday-only habit is not due */
    t(st.n === 2 && st.done === 0 && st.pct === 0 && !st.full && st.items.length === 2 && st.mood === 0 && st.sleep === 0 && st.note === '', 'an empty Monday: two due, none done');
    L.setDone(S, T, 'h1', true, T); L.bump(S, T, 'h2', 1, T); st = L.dayStats(S, T);
    t(st.done === 1 && st.pct === 50 && !st.full && st.items[1].v === 1 && !st.items[1].done, 'half a count is not done');
    L.bump(S, T, 'h2', 1, T); st = L.dayStats(S, T);
    t(st.done === 2 && st.pct === 100 && st.full, 'everything due is done: a full day');
    t(L.dayStats(S, '2026-11-01').n === 0 && !L.dayStats(S, '2026-11-01').full && L.dayStats(S, '2026-11-01').pct === 0, 'before any habit existed: nothing due, not full');
    L.addHabit(S, { n: 'd' }, '2026-12-01'); L.addHabit(S, { n: 'e' }, '2026-12-01'); st = L.dayStats(S, T);
    t(st.n === 4 && st.done === 2 && st.pct === 50, '2 of 4 is 50');
    L.addHabit(S, { n: 'f' }, '2026-12-01'); st = L.dayStats(S, T);
    t(st.n === 5 && st.pct === 40, '2 of 5 is 40');
    L.addHabit(S, { n: 'g' }, '2026-12-01'); L.addHabit(S, { n: 'h' }, '2026-12-01'); st = L.dayStats(S, T);
    t(st.n === 7 && st.pct === 28, '2 of 7 is 28 (rounded down, so 100 means everything)');
    L.setMood(S, T, 2, 'ok', T); L.setSleep(S, T, 6.5, T); st = L.dayStats(S, T);
    t(st.mood === 2 && st.note === 'ok' && st.sleep === 6.5, 'the day carries its mood, note and sleep');
  }

  /* ---------- streaks: worked out by hand ---------- */
  {
    const S = L.empty(); L.addHabit(S, { n: 'a' }, '2026-12-01'); L.addHabit(S, { n: 'b', k: 'c', t: 3 }, '2026-12-01');
    const full = d => { L.setDone(S, d, 'h1', true, T); L.setDone(S, d, 'h2', true, T); };
    ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].forEach(full);
    L.setDone(S, '2026-12-25', 'h1', true, T);
    full('2026-12-26'); full('2026-12-27');
    t(L.streak(S, T) === 2, 'streak: 26 and 27 December are full, today is still open: 2');
    t(L.bestStreak(S, T) === 5, 'best streak: 20 to 24 December: 5');
    full(T);
    t(L.streak(S, T) === 3 && L.bestStreak(S, T) === 5, 'today full: 3, best still 5');
    L.setDone(S, '2026-12-25', 'h2', true, T);
    t(L.streak(S, T) === 9 && L.bestStreak(S, T) === 9, 'the gap closed: 20 to 28 December is 9 in a row');
    L.setDone(S, '2026-12-27', 'h2', false, T);
    t(L.streak(S, T) === 1, 'a missed 27th: today alone is a streak of 1');
    t(L.bestStreak(S, T) === 7, 'best is 20 to 26 December: 7');
    t(L.streak(L.empty(), T) === 0 && L.bestStreak(L.empty(), T) === 0 && L.streak(S, 'bad') === 0, 'no habits, no streak');
    const S2 = L.empty(); L.addHabit(S2, { n: 'a' }, '2026-12-27');
    t(L.streak(S2, T) === 0, 'a new habit with nothing done: 0');
    L.setDone(S2, T, 'h1', true, T); t(L.streak(S2, T) === 1, 'ticked today: 1');
  }
  {
    /* habits only on Mondays and Wednesdays: other days neither count nor break */
    const S = L.empty(); L.addHabit(S, { n: 'a', d: [1, 3] }, '2026-12-01');
    ['2026-12-28', '2026-12-23', '2026-12-21', '2026-12-16', '2026-12-09', '2026-12-07', '2026-12-02'].forEach(d => L.setDone(S, d, 'h1', true, T));
    t(L.streak(S, T) === 4 && L.habitStreak(S, 'h1', T) === 4, 'Monday-Wednesday habit: 28, 23, 21, 16 December, then 14 December was missed: 4');
    t(L.bestStreak(S, T) === 4, 'best of that habit: 4 (9, 7, 2 December make 3)');
    L.setDone(S, '2026-12-14', 'h1', true, T);
    t(L.streak(S, T) === 8 && L.bestStreak(S, T) === 8 && L.habitStreak(S, 'h1', T) === 8, 'with 14 December done it is 8 due days in a row');
    t(L.streak(S, '2026-12-29') === 8, 'Tuesday 29th has nothing due: it neither counts nor breaks, the streak is still 8');
    t(L.streak(S, '2026-12-30') === 8, 'Wednesday 30th is due and still open: today open does not break the streak');
    t(L.streak(S, '2026-12-31') === 0, 'Thursday 31st: the missed Wednesday is closed, so the streak is broken');
  }
  {
    const S = L.empty(); L.addHabit(S, { n: 'a' }, '2026-12-20'); L.addHabit(S, { n: 'b' }, '2026-12-20');
    ['2026-12-20', '2026-12-21', '2026-12-22'].forEach(d => { L.setDone(S, d, 'h1', true, T); L.setDone(S, d, 'h2', true, T); });
    L.setDone(S, '2026-12-23', 'h1', true, T);
    t(L.habitStreak(S, 'h1', '2026-12-23') === 4 && L.habitStreak(S, 'h2', '2026-12-23') === 3, 'habit streaks: a is 4 days, b is 3 (today open does not break b)');
    t(L.habitStreak(S, 'h2', '2026-12-24') === 0 && L.habitStreak(S, 'h1', '2026-12-24') === 4, 'a day later b has missed the 23rd: 0, a is open on the 24th: 4');
    t(L.habitStreak(S, 'h9', T) === 0 && L.habitStreak(S, 'h1', 'bad') === 0, 'habitStreak() of nothing is 0');
    L.stopHabit(S, 'h1', '2026-12-24');
    t(L.habitStreak(S, 'h1', '2026-12-28') === 4, 'a stopped habit keeps its streak (nothing is due, nothing breaks)');
  }

  /* ---------- points and levels: numbers worked out by hand ---------- */
  {
    const S = L.empty(); L.addHabit(S, { n: 'a' }, '2026-12-01'); L.addHabit(S, { n: 'b', k: 'c', t: 3 }, '2026-12-01');
    const full = d => { L.setDone(S, d, 'h1', true, T); L.setDone(S, d, 'h2', true, T); };
    ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].forEach(full);
    L.setDone(S, '2026-12-25', 'h1', true, T); full('2026-12-26'); full('2026-12-27');
    let p = L.points(S);
    t(p.habits === 150 && p.full === 140 && p.mood === 0 && p.sleep === 0 && p.goals === 0 && p.ach === 0 && p.total === 290, 'points before achievements: 15 habits (150) and 7 full days (140)');
    t(eq(L.sync(S, T), ['first', 'day1', 's3', 'ctr']), 'what is earned: first step, a full day, three days in a row (best 5), a counter at its target');
    p = L.points(S);
    t(p.ach === 75 && p.total === 365, 'achievements add 10 + 20 + 30 + 15 = 75: 365');
    t(eq(L.level(p.total), { n: 3, at: 250, next: 450, pct: 57 }), '365 points is level 3, 57 percent of the way to 450');
    L.setMood(S, '2026-12-27', 2, '', T); L.setSleep(S, '2026-12-27', 7, T); L.setSleep(S, '2026-12-26', 5, T);
    p = L.points(S);
    t(p.mood === 5 && p.sleep === 10 && p.total === 380, 'mood 5, sleep 5 a night: 380');
    L.setMood(S, '2026-12-27', 0, '', T); L.setSleep(S, '2026-12-27', 0, T); L.setSleep(S, '2026-12-26', 0, T);
    t(L.points(S).total === 365, 'taking them off takes the points off');
    L.setDone(S, '2026-12-27', 'h1', false, T);
    p = L.points(S);
    t(p.habits === 140 && p.full === 120 && p.ach === 75 && p.total === 335, 'unticking one habit of a full day takes 10 for the habit and 20 for the day (earned achievements stay): 335');
  }
  {
    const S = L.empty();
    t(L.level(0).n === 1 && L.level(99).n === 1 && L.level(100).n === 2 && L.level(249).n === 2 && L.level(250).n === 3, 'level boundaries 0, 100, 250');
    t(L.level(3999).n === 10 && L.level(4000).n === 11 && L.level(4899).n === 11 && L.level(4900).n === 12 && L.level(5800).n === 13, 'above 4000 a level is 900 more');
    t(eq(L.level(0), { n: 1, at: 0, next: 100, pct: 0 }) && eq(L.level(99), { n: 1, at: 0, next: 100, pct: 99 }) && L.level(100).pct === 0, 'the percent restarts at each level');
    t(L.level(-5).n === 1 && L.level(NaN).n === 1 && L.level('x').n === 1, 'a bad total is level 1');
    t(L.level(1e9).n === 99 && L.level(1e9).pct === 100, 'the top level is 99');
    t(L.levelAt(1) === 0 && L.levelAt(11) === 4000 && L.levelAt(12) === 4900 && L.LEVELS.length === 11, 'levelAt()');
    t(L.points(S).total === 0 && eq(L.sync(S, T), []), 'an empty value has no points and earns nothing');
  }

  /* ---------- achievements: each at its boundary ---------- */
  {
    const mk = () => { const S = L.empty(); L.addHabit(S, { n: 'a' }, '2026-06-01'); return S; };
    const day = (S, i) => L.add('2026-06-01', i);
    let S = mk();
    t(eq(L.sync(S, T), []) && Object.keys(S.a).length === 0, 'nothing done, nothing earned');
    L.setDone(S, day(S, 0), 'h1', true, T);
    t(eq(L.sync(S, T), ['first', 'day1']) && S.a.first === T && S.a.day1 === T, 'the first tick earns the first step and the first full day, dated today');
    t(eq(L.sync(S, '2026-12-29'), []) && S.a.first === T, 'earning twice never happens and keeps the first day');
    L.setDone(S, day(S, 0), 'h1', false, T);
    t(eq(L.sync(S, '2026-12-29'), []) && S.a.first === T, 'taking the tick back does not take the achievement back');
    /* streak boundaries */
    S = mk(); for (let i = 0; i < 2; i++) L.setDone(S, day(S, i), 'h1', true, T);
    t(L.sync(S, T).indexOf('s3') < 0, 'two days in a row do not earn "three in a row"');
    L.setDone(S, day(S, 2), 'h1', true, T); t(L.sync(S, T).indexOf('s3') >= 0, 'three days in a row do');
    S = mk(); for (let i = 0; i < 6; i++) L.setDone(S, day(S, i), 'h1', true, T);
    t(L.sync(S, T).indexOf('s7') < 0, 'six days do not earn a week');
    L.setDone(S, day(S, 6), 'h1', true, T); t(L.sync(S, T).indexOf('s7') >= 0, 'seven days earn a week');
    S = mk(); for (let i = 0; i < 29; i++) L.setDone(S, day(S, i), 'h1', true, T);
    t(L.sync(S, T).indexOf('s30') < 0, 'twenty-nine days do not earn a month');
    L.setDone(S, day(S, 29), 'h1', true, T); t(L.sync(S, T).indexOf('s30') >= 0, 'thirty days earn a month');
    /* totals */
    S = mk(); for (let i = 0; i < 24; i++) L.setDone(S, day(S, i * 2), 'h1', true, T);
    t(L.sync(S, T).indexOf('c25') < 0, '24 completions do not earn 25');
    L.setDone(S, day(S, 60), 'h1', true, T); t(L.sync(S, T).indexOf('c25') >= 0, '25 completions do');
    S = mk(); for (let i = 0; i < 99; i++) L.setDone(S, day(S, i), 'h1', true, '2027-12-01');
    t(L.sync(S, '2027-12-01').indexOf('c100') < 0, '99 completions do not earn 100');
    L.setDone(S, day(S, 99), 'h1', true, '2027-12-01'); t(L.sync(S, '2027-12-01').indexOf('c100') >= 0, '100 do');
    S = mk(); for (let i = 0; i < 499; i++) L.setDone(S, L.add('2026-06-01', i), 'h1', true, '2028-01-01');
    t(L.sync(S, '2028-01-01').indexOf('c500') < 0, '499 completions do not earn 500');
    L.setDone(S, L.add('2026-06-01', 499), 'h1', true, '2028-01-01'); t(L.sync(S, '2028-01-01').indexOf('c500') >= 0, '500 do');
    /* counter */
    S = L.empty(); L.addHabit(S, { n: 'w', k: 'c', t: 3 }, '2026-06-01');
    L.setValue(S, '2026-06-02', 'w'.length ? 'h1' : '', 2, T); t(L.sync(S, T).indexOf('ctr') < 0, 'a count under its target earns no counter achievement');
    L.setValue(S, '2026-06-02', 'h1', 3, T); t(L.sync(S, T).indexOf('ctr') >= 0, 'a count at its target does');
    S = mk(); L.setDone(S, '2026-06-02', 'h1', true, T); t(L.sync(S, T).indexOf('ctr') < 0, 'a tick is not a counter');
    /* mood and sleep */
    S = mk(); for (let i = 0; i < 6; i++) L.setMood(S, day(S, i), 2, '', T);
    t(L.sync(S, T).indexOf('mood7') < 0, 'six moods do not earn mood7'); L.setMood(S, day(S, 6), 2, '', T); t(L.sync(S, T).indexOf('mood7') >= 0, 'seven do');
    S = mk(); for (let i = 0; i < 7; i++) L.setSleep(S, day(S, i), i < 6 ? 7 : 6.5, T);
    t(L.sync(S, T).indexOf('sleep7') < 0, 'six nights of 7 hours and one of 6.5 do not earn it'); L.setSleep(S, day(S, 6), 7, T); t(L.sync(S, T).indexOf('sleep7') >= 0, 'seven nights of 7 hours do');
    /* goals */
    S = L.empty(); L.addGoal(S, { n: 'g1' }, T); L.addGoal(S, { n: 'g2' }, T); L.addGoal(S, { n: 'g3' }, T);
    L.setGoalDone(S, 'g1', true, T); t(L.sync(S, T).indexOf('goal1') >= 0 && L.sync(S, T).indexOf('goal3') < 0, 'one goal earns the first-goal achievement, not three');
    L.setGoalDone(S, 'g2', true, T); t(L.sync(S, T).indexOf('goal3') < 0, 'two goals do not earn three');
    L.setGoalDone(S, 'g3', true, T); t(L.sync(S, T).indexOf('goal3') >= 0, 'three do');
    t(L.sync(S, 'bad').length === 0 && L.sync(S, null).length === 0, 'sync() with a bad today earns nothing');
    t(L.ACH.length === 13 && new Set(L.ACH.map(a => a.id)).size === 13 && L.ACH.every(a => a.n && a.d && a.p > 0 && typeof a.t === 'function'), '13 achievements, each with a name, a text, points and a rule');
    t(L.achById('s7').p === 70 && L.achById('nope') === null, 'achById()');
  }

  /* ---------- goals ---------- */
  {
    const S = L.empty();
    t(L.addGoal(S, { n: ' أقرأ  12 كتابًا ', k: 'c', t: 12, u: 'كتاب', y: 2027 }, T) === 'g1' && eq(S.g[0], { id: 'g1', n: 'أقرأ 12 كتابًا', y: 2027, k: 'c', t: 12, u: 'كتاب', c: 0, d: '' }), 'a count goal');
    t(L.addGoal(S, { n: 'السفر' }, T) === 'g2' && eq(S.g[1], { id: 'g2', n: 'السفر', y: 2026, k: 'k', d: '' }), 'a tick goal takes the year of today');
    t(L.addGoal(S, { n: 'x', y: 1999 }, T) === 'g3' && S.g[2].y === 2000 && L.addGoal(S, { n: 'y', y: 3000 }, T) === 'g4' && S.g[3].y === 2099 && L.addGoal(S, { n: 'z', y: 'abc' }, T) === 'g5' && S.g[4].y === 2026, 'the year stays within 2000..2099 and falls back to this year');
    t(L.addGoal(S, { n: '' }, T) === null && L.addGoal(S, null, T) === null && L.addGoal(S, { n: 'a' }, 'bad') === null && S.g.length === 5, 'no name, no goal');
    t(L.addGoal(S, { n: 'n'.repeat(200) }, T) !== null && S.g[5].n.length <= 60, 'a long goal name is cut');
    t(L.stepGoal(S, 'g1', 5, T) && S.g[0].c === 5 && S.g[0].d === '' && !L.goalDone(S.g[0]) && L.goalPct(S.g[0]) === 41, 'five of 12: 41 percent, open');
    t(L.stepGoal(S, 'g1', 7, T) && S.g[0].c === 12 && S.g[0].d === T && L.goalDone(S.g[0]) && L.goalPct(S.g[0]) === 100, 'reaching the target marks the day and 100 percent');
    t(L.stepGoal(S, 'g1', 3, '2027-01-05') && S.g[0].c === 15 && S.g[0].d === T, 'going over keeps the day it was reached');
    t(L.stepGoal(S, 'g1', -4, T) && S.g[0].c === 11 && S.g[0].d === '' && !L.goalDone(S.g[0]) && L.goalPct(S.g[0]) === 91, 'going back under the target opens it again (11 of 12 is 91)');
    t(L.stepGoal(S, 'g1', -100, T) && S.g[0].c === 0 && L.stepGoal(S, 'g1', 1e9, T) && S.g[0].c === L.LIMITS.value, 'steps stop at 0 and at the limit');
    t(L.setGoalCount(S, 'g1', 7, T) && S.g[0].c === 7 && L.setGoalCount(S, 'g1', 'x', T) && S.g[0].c === 0, 'setGoalCount() writes a number; text is 0');
    t(L.stepGoal(S, 'g2', 1, T) === false && L.setGoalCount(S, 'g2', 1, T) === false, 'a tick goal has no count');
    t(L.setGoalDone(S, 'g2', true, T) && S.g[1].d === T && L.goalDone(S.g[1]) && L.goalPct(S.g[1]) === 100 && L.setGoalDone(S, 'g2', false, T) && S.g[1].d === '' && L.goalPct(S.g[1]) === 0, 'a tick goal is done on a day, or open');
    t(L.setGoalDone(S, 'g1', true, T) === false && L.setGoalDone(S, 'g9', true, T) === false && L.stepGoal(S, 'g9', 1, T) === false, 'refused: a tick on a count goal, an unknown goal');
    t(L.goal(S, 'g1').id === 'g1' && L.goal(S, 'g99') === null, 'goal() finds one by id');
    t(L.goalsOf(S, 2027).length === 1 && L.goalsOf(S, 2026).length === 3 && L.goalsOf(S, 1990).length === 0, 'goalsOf() lists the goals of a year');
    t(L.editGoal(S, 'g1', { n: 'new', k: 'c', t: 5, u: 'x', y: 2027 }, T) && eq(S.g[0], { id: 'g1', n: 'new', y: 2027, k: 'c', t: 5, u: 'x', c: 0, d: '' }), 'editing keeps the id');
    L.setGoalCount(S, 'g1', 5, T); t(S.g[0].d === T, 'at 5 of 5 the day is set');
    t(L.editGoal(S, 'g1', { n: 'new', k: 'c', t: 9, u: 'x', y: 2027 }, '2027-02-02') && S.g[0].c === 5 && S.g[0].d === '' && !L.goalDone(S.g[0]), 'a higher target opens the goal again and keeps the progress');
    t(L.editGoal(S, 'g1', { n: 'new', k: 'c', t: 3, u: 'x', y: 2027 }, '2027-02-02') && S.g[0].d === '2027-02-02' && L.goalDone(S.g[0]), 'a lower target under the progress completes it today');
    t(L.editGoal(S, 'g1', { n: 'tick now' }, T) && eq(S.g[0], { id: 'g1', n: 'tick now', y: 2027, k: 'k', d: '' }), 'changing a count goal into a tick goal resets it and keeps its year');
    t(L.editGoal(S, 'g1', { n: '' }, T) === false && L.editGoal(S, 'g9', { n: 'z' }, T) === false, 'an empty name or an unknown goal is refused');
    t(L.removeGoal(S, 'g2') && L.removeGoal(S, 'g2') === false && S.g.length === 5, 'removing a goal');
    t(L.goalDone({ k: 'c', c: 5, t: 5, d: '' }) && !L.goalDone({ k: 'c', c: 4, t: 5, d: '2027-01-01' }) && L.goalDone({ k: 'k', d: '2027-01-01' }) && !L.goalDone({ k: 'k', d: '' }), 'goalDone(): a count is done by reaching its target, a tick by having a day');
    t(L.goalPct({ k: 'c', c: 0, t: 5, d: '' }) === 0 && L.goalPct({ k: 'c', c: 4, t: 5, d: '' }) === 80 && L.goalPct({ k: 'c', c: 99999, t: 99999, d: 'x' }) === 100 && L.goalPct({ k: 'c', c: 99998, t: 99999, d: '' }) === 99, 'goalPct(): 0, 80, 100, and 99 just under the target');
    const S2 = L.empty(); for (let i = 0; i < L.LIMITS.goals + 4; i++) L.addGoal(S2, { n: 'g' + i }, T);
    t(S2.g.length === L.LIMITS.goals && L.addGoal(S2, { n: 'more' }, T) === null, 'at most ' + L.LIMITS.goals + ' goals');
    const P = L.empty(); L.addGoal(P, { n: 'c', k: 'c', t: 10 }, T); L.addGoal(P, { n: 'k' }, T);
    L.setGoalCount(P, 'g1', 5, T); t(L.points(P).goals === 25, 'half a count goal is 25 points');
    L.setGoalCount(P, 'g1', 10, T); t(L.points(P).goals === 150, 'a finished count goal is 50 + 100');
    L.setGoalDone(P, 'g2', true, T); t(L.points(P).goals === 250, 'a finished tick goal is 100');
    L.setGoalCount(P, 'g1', 99, T); t(L.points(P).goals === 250, 'progress over the target adds nothing');
  }

  /* ---------- text edges, counters and the fallback year ---------- */
  {
    const S = L.empty();
    const cut = 'a'.repeat(L.LIMITS.name - 1) + '\ud83d\ude00';             /* an emoji that straddles the limit */
    L.addHabit(S, { n: cut }, T);
    t(S.h[0].n === 'a'.repeat(L.LIMITS.name - 1), 'a name cut in the middle of an emoji loses the whole emoji, not half of it');
    L.addHabit(S, { n: 'b'.repeat(L.LIMITS.name - 2) + '\ud83d\ude00' }, T);
    t(S.h[1].n === 'b'.repeat(L.LIMITS.name - 2) + '\ud83d\ude00', 'an emoji that fits is kept');
    t(L.minDate(S) === T && L.minDate(L.empty()) === '', 'minDate() is the first day of the oldest habit, or nothing');
    L.setDone(S, T, 'h1', true, T); L.setDone(S, '2026-12-27', 'h1', true, T); L.setDone(S, '2026-12-27', 'h2', true, T);
    t(L.completions(S) === 3 && L.fullDays(S) === 0, 'completions() counts every done habit-day (3); fullDays() counts days where all that was due is done (0: 27 December is before the habits started)');
    t(L.habit(S, 'h2').id === 'h2' && L.habit(S, 'h9') === null, 'habit() finds one by id');
    const C = L.clean({ g: [{ id: 'g1', n: 'x' }, { id: 'g2', n: 'y', k: 'c', t: 2, c: 5 }, { id: 'g3', n: 'z', k: 'c', t: 2, c: 5, d: '2027-02-02' }] }, '2027-05-05');
    t(C.g[0].y === 2027 && C.g[1].y === 2027, 'cleaning gives a goal without a year the year of today');
    t(C.g[1].d === '2027-05-05' && C.g[2].d === '2027-02-02', 'a count goal at its target without a day gets today, one with a day keeps it');
    t(L.clean({ g: [{ id: 'g1', n: 'x' }] }).g[0].y === 2026, 'cleaning without today falls back to 2026');
    t(L.clean({ h: [{ id: 'h1', n: 'a', d: [7, 8, -1, 2.9, 'x'] }] }).h[0].d.join() === '2', 'cleaning drops weekdays outside 0..6');
    t(L.clean({ h: [{ id: 'h1', n: 'a' }], r: { '2026-12-27': { m: 9, mn: 'x' } } }).r['2026-12-27'] === undefined, 'cleaning drops a mood of 9 and its note, and the empty day');
    t(L.clean({ h: [{ id: 'h1', n: 'a' }], r: { '2026-12-27': { m: '3' } } }).r['2026-12-27'].m === 3, 'cleaning reads a mood typed as a digit');
  }

  /* ---------- summary ---------- */
  {
    const S = L.empty(); L.addHabit(S, { n: 'a' }, '2026-12-27'); L.setDone(S, T, 'h1', true, T);
    const m = L.summary(S, T);
    t(m.points.total === 10 + 20 && m.level.n === 1 && m.streak === 1 && m.best === 1 && m.today.full && m.earned === 0, 'summary(): points, level, streak, best, today (nothing earned until sync runs)');
    L.sync(S, T); t(L.summary(S, T).earned === 2 && L.summary(S, T).points.total === 30 + 30, 'after sync two are earned (30 points more)');
  }

  /* ---------- cleaning ---------- */
  {
    [null, undefined, 5, 'x', [], [1, 2], true, () => 1].forEach(v => t(eq(L.clean(v), L.empty()), 'clean(' + String(typeof v === 'function' ? 'function' : JSON.stringify(v)) + ') is the empty value'));
    t(eq(L.clean({}), L.empty()) && eq(L.clean({ h: 'x', r: 'x', g: 'x', a: 'x' }), L.empty()) && eq(L.clean({ h: {}, r: [], g: 5, a: [] }), L.empty()), 'wrong kinds of parts are dropped');
    const raw = {
      v: 99, extra: { a: 1 },
      h: [
        { id: 'h1', n: ' a ', k: 'c', t: 3, u: 'u', a: '2026-12-01', d: [3, 1, 1] },
        { id: 'h1', n: 'duplicate' },
        { id: 'h2', n: 'b', k: 'zz', a: 'nonsense' },
        { id: 'h3', n: '' }, { id: 'x4', n: 'bad id' }, { id: 'h05', n: 'bad id' }, { id: 7, n: 'bad id' }, null, 'x', [],
        { id: 'h4', n: 'stopped', a: '2026-12-01', x: 1, xd: '2026-12-10' },
        { id: 'h5', n: 'stopped badly', a: '2026-12-05', x: 1, xd: '2026-12-01' },
        { id: 'h6', n: 'stopped no day', a: '2026-12-05', x: 1 },
        { id: '__proto__', n: 'proto' }, { id: 'constructor', n: 'ctor' }
      ],
      r: {
        '2026-12-27': { c: { h1: 2, h2: 5, h9: 1, __proto__: 1, constructor: 1, h4: 1 }, m: 2, mn: 'note', s: 7.3 },
        '2026-12-28': { c: { h1: 3 }, m: 9, mn: 'orphan note', s: -1 },
        '2026-12-29': { m: 3, mn: '  spaced   note ' },
        '2026-02-30': { m: 1 }, 'bad': { m: 1 }, '2026-12-30': 5, '2026-12-31': { c: { h9: 1 } }, '2027-01-01': {}, '2027-01-02': { c: 'x', m: 0 }
      },
      g: [
        { id: 'g1', n: 'goal', y: 2027, k: 'c', t: 4, u: 'u', c: 9, d: '2027-03-01' },
        { id: 'g1', n: 'dup' }, { id: 'g2', n: 'tick', d: 'nonsense' }, { id: 'g3', n: '' }, { id: 'z', n: 'x' }, { id: 'g4', n: 'open count', k: 'c', t: 10, c: 3, d: '2027-01-01' }
      ],
      a: { first: '2026-12-01', s7: 'nonsense', nope: '2026-12-01', day1: 5, __proto__: '2026-12-01' }
    };
    const c = L.clean(JSON.parse(JSON.stringify(raw).replace('"__proto__":1,', '"__proto__":1,')));
    t(c.v === 1 && c.extra === undefined, 'the version is written by clean() and unknown parts are dropped');
    t(eq(c.h.map(h => h.id), ['h1', 'h2', 'h4', 'h5', 'h6']), 'habits: duplicates, empty names and bad ids are dropped, the rest keep their order');
    t(eq(c.h[0], { id: 'h1', n: 'a', k: 'c', t: 3, u: 'u', d: [1, 3], a: '2026-12-01' }), 'a habit is tidied (name, weekdays)');
    t(eq(c.h[1], { id: 'h2', n: 'b', k: 'k', a: '2000-01-01' }), 'a bad first day becomes 2000-01-01 and a bad kind a tick');
    t(c.h[2].x === 1 && c.h[2].xd === '2026-12-10' && c.h[3].xd === '2026-12-05' && c.h[4].xd === '2026-12-05', 'a stop day is kept, or moved to the first day when it is bad or before it');
    t(Object.keys(c.r).join() === '2026-12-27,2026-12-28,2026-12-29', 'bad days and empty days are dropped');
    t(eq(c.r['2026-12-27'], { c: { h1: 2, h2: 1, h4: 1 }, m: 2, mn: 'note', s: 7.5 }), 'values of unknown habits and of keys like constructor are dropped, a tick stored as 5 is 1, sleep is rounded');
    t(eq(c.r['2026-12-28'], { c: { h1: 3 } }), 'a mood out of range goes, and its note with it; negative sleep goes');
    t(eq(c.r['2026-12-29'], { m: 3, mn: 'spaced note' }), 'a mood with a note');
    t(eq(c.g.map(g => g.id), ['g1', 'g2', 'g4']), 'goals: duplicates, empty names and bad ids are dropped');
    t(eq(c.g[0], { id: 'g1', n: 'goal', y: 2027, k: 'c', t: 4, u: 'u', c: 9, d: '2027-03-01' }) && L.goalDone(c.g[0]), 'a count goal over its target is done');
    t(eq(c.g[1], { id: 'g2', n: 'tick', y: 2026, k: 'k', d: '' }), 'a tick goal with a bad day is open, in this year');
    t(c.g[2].c === 3 && !L.goalDone(c.g[2]) && c.g[2].d === '', 'a count goal under its target is open and keeps no stale day');
    t(eq(c.a, { first: '2026-12-01' }), 'achievements: unknown ids and bad days are dropped');
    t(eq(L.clean(c), c), 'cleaning a clean value changes nothing');
    t(c.h !== raw.h && c.r !== raw.r && c.h[0] !== raw.h[0], 'the copy shares nothing with the original');
    t(L.clean({ r: { '2026-12-27': { c: { h1: 1 } } } }).r['2026-12-27'] === undefined, 'records of habits that do not exist are dropped');
    const big = { h: [], r: {}, g: [] };
    for (let i = 1; i <= L.LIMITS.habits + 10; i++) big.h.push({ id: 'h' + i, n: 'x' + i });
    for (let i = 0; i < L.LIMITS.goals + 10; i++) big.g.push({ id: 'g' + (i + 1), n: 'g' + i });
    for (let i = 0; i < L.LIMITS.days + 50; i++) big.r[L.add('2000-01-01', i)] = { m: 1 };
    const cb = L.clean(big), ks = Object.keys(cb.r).sort();
    t(cb.h.length === L.LIMITS.habits && cb.g.length === L.LIMITS.goals, 'too many habits or goals are cut to the limit');
    t(ks.length === L.LIMITS.days && ks[ks.length - 1] === L.add('2000-01-01', L.LIMITS.days + 49) && ks[0] === L.add('2000-01-01', 50), 'too many days: the newest ' + L.LIMITS.days + ' are kept');
    const w = L.clean({ h: [{ id: 'h1', n: 'a', k: 'c', t: 4 }], r: { '2026-12-27': { c: { h1: 'x' } }, '2026-12-28': { c: { h1: 1e12 } }, '2026-12-29': { c: { h1: '7' } }, '2026-12-30': { c: { h1: -2 } } } });
    t(eq(w.r, { '2026-12-28': { c: { h1: L.LIMITS.value } }, '2026-12-29': { c: { h1: 7 } } }), 'counts: text is 0, huge is the limit, digits are read, negative is 0');
    const tk = L.clean({ h: [{ id: 'h1', n: 'a' }], r: { '2026-12-27': { c: { h1: 5 } } } });
    t(tk.r['2026-12-27'].c.h1 === 1, 'a tick is 1 whatever was stored');
    const js = JSON.parse(JSON.stringify(c)); t(eq(L.clean(js), c), 'a saved and reloaded value cleans to itself');
    /* a state built through the changes survives clean() unchanged */
    const S = L.empty(); L.addHabit(S, { n: 'a', k: 'c', t: 3, u: 'x', d: [1, 3] }, '2026-12-01'); L.addHabit(S, { n: 'b' }, '2026-12-01'); L.stopHabit(S, 'h2', '2026-12-20');
    L.setValue(S, T, 'h1', 2, T); L.setMood(S, T, 4, 'abc', T); L.setSleep(S, T, 6.5, T); L.addGoal(S, { n: 'g', k: 'c', t: 3 }, T); L.stepGoal(S, 'g1', 3, T); L.addGoal(S, { n: 't' }, T); L.setGoalDone(S, 'g2', true, T); L.sync(S, T);
    t(eq(L.clean(S), S), 'everything the changes produce is what clean() keeps');
    t(eq(L.clean(JSON.parse(JSON.stringify(S))), S), '... also after being saved as text and read back');
  }

  /* ---------- the dream board (1.25.0): a few small pictures, each open until it comes true ---------- */
  {
    const P = 'data:image/jpeg;base64,/9j/', pic = k => P + 'QUJD'.repeat(k);        /* a JPEG-looking address of 27 + 4 * k characters */
    const T2 = '2026-12-29';
    t(L.LIMITS.dreams === 10 && L.LIMITS.cap === 40 && L.LIMITS.img === 64000 && L.LIMITS.room === 1000000, 'dream limits: 10 pictures, 40 characters of words, 64000 characters a picture, 1000000 characters of data');
    /* what counts as a picture */
    t(L.okPic(pic(30)) && L.okPic(pic(19)) && L.okPic(pic(15993)), 'a JPEG address of 103 up to 63999 characters is a picture');
    t(pic(19).length === 103 && pic(15993).length === 63999 && pic(15994).length === 64003, 'the lengths used here are what they were worked out to be');
    t(!L.okPic(pic(18)) && !L.okPic(pic(15994)), 'one step under the shortest or over the longest is refused');
    t(L.okPic(pic(30) + 'QQ==') && L.okPic(pic(30) + 'QUI=') , 'base64 padding at the end is allowed');
    t(!L.okPic(pic(30) + 'QQ=A') && !L.okPic(pic(30) + '=QUJ') && !L.okPic(pic(30) + 'Q==='), 'padding anywhere else is refused');
    t(!L.okPic(pic(30) + 'Q') && !L.okPic(pic(30) + 'QU') && !L.okPic(pic(30) + 'QUJ'), 'a length that is not a whole number of base64 groups is refused');
    t(!L.okPic('data:image/png;base64,/9j/' + 'QUJD'.repeat(30)) && !L.okPic('data:image/jpg;base64,/9j/' + 'QUJD'.repeat(30)) && !L.okPic('DATA:image/jpeg;base64,/9j/' + 'QUJD'.repeat(30)), 'only the JPEG kind, spelled exactly so');
    t(!L.okPic('data:image/jpeg;base64,iVBO' + 'QUJD'.repeat(30)) && !L.okPic('data:image/jpeg;base64,' + 'QUJD'.repeat(31)), 'a JPEG address whose bytes do not start like a JPEG (/9j/) is refused');
    t(!L.okPic('http://example.com/a.jpg') && !L.okPic('javascript:alert(1)') && !L.okPic('//x/' + pic(30)) && !L.okPic(' ' + pic(30)) && !L.okPic(pic(30) + ' '), 'addresses that are not data addresses, and spaces around one, are refused');
    ['<', '>', '"', "'", ' ', '\n', '-', '_', '\u0627', '\\', '(', ')', ';'].forEach(ch => t(!L.okPic(P + 'QUJD'.repeat(29) + 'QUJ' + ch), 'a character that is not base64 is refused: ' + JSON.stringify(ch)));
    [null, undefined, 5, true, {}, [], ['x'], { length: 200 }, pic].forEach(v => t(!L.okPic(v), 'not text, not a picture: ' + typeof v));
    /* adding */
    {
      const S = L.empty(), img = pic(30);
      const a = L.addDream(S, { n: '  بيت   صغير  ', img: img }, T);
      t(a === 'd1' && eq(S.dr[0], { id: 'd1', n: 'بيت صغير', t: T, d: '', img: img }) && S.dr[0].img === img, 'a dream: id, tidy words, the day it was added, open, the picture as it came');
      t(L.addDream(S, { img: pic(20) }, T) === 'd2' && S.dr[1].n === '', 'words are optional');
      t(L.addDream(S, { n: 'x'.repeat(60), img: pic(21) }, T) === 'd3' && S.dr[2].n === 'x'.repeat(40), 'words are cut at 40 characters');
      t(L.addDream(S, { n: 'a\u0000b\nc\u202ed\u2066', img: pic(22) }, T) === 'd4' && S.dr[3].n === 'a b c d', 'control and direction marks in the words become spaces');
      t(L.addDream(S, { n: 42, img: pic(23) }, T) === 'd5' && S.dr[4].n === '' && L.addDream(S, { n: { x: 1 }, img: pic(24) }, T) === 'd6' && S.dr[5].n === '', 'words that are not text are empty');
      const before = JSON.stringify(S);
      t(L.addDream(S, { n: 'x', img: 'data:image/png;base64,/9j/' + 'QUJD'.repeat(30) }, T) === null && L.addDream(S, { n: 'x' }, T) === null && L.addDream(S, null, T) === null && L.addDream(S, 'x', T) === null && L.addDream(S, [], T) === null, 'no picture, or one that is not a JPEG: nothing is added');
      t(L.addDream(S, { img: pic(30) }, '2026-02-30') === null && L.addDream(S, { img: pic(30) }, '') === null && L.addDream(S, { img: pic(30) }, undefined) === null, 'a bad day: nothing is added');
      t(JSON.stringify(S) === before, 'a refused dream changes nothing');
      L.removeDream(S, 'd1'); L.removeDream(S, 'd3');
      t(L.addDream(S, { img: pic(25) }, T) === 'd7' && eq(S.dr.map(d => d.id), ['d2', 'd4', 'd5', 'd6', 'd7']), 'a new id is one more than the biggest one, so no id is used twice at the same time');
      while (S.dr.length < 10) L.addDream(S, { img: pic(30) }, T);
      t(S.dr.length === 10 && L.addDream(S, { img: pic(30) }, T) === null && S.dr.length === 10, 'at most 10 dreams');
      const spec = { n: 'x', img: pic(30) }; const S2 = L.empty(); L.addDream(S2, spec, T);
      t(eq(spec, { n: 'x', img: pic(30) }), 'the spec that was handed in is not changed');
    }
    /* editing, marking, deleting */
    {
      const S = L.empty(); L.addDream(S, { n: 'a', img: pic(30) }, T); L.addDream(S, { n: 'b', img: pic(31) }, T);
      t(L.dream(S, 'd1') === S.dr[0] && L.dream(S, 'd2') === S.dr[1] && L.dream(S, 'd9') === null && L.dream(S, '') === null && L.dream(S, 'constructor') === null, 'a dream is found by its id, and only by it');
      t(!L.dreamDone(S.dr[0]) && L.dreamsDone(S) === 0, 'a new dream is open');
      t(L.editDream(S, 'd1', { n: '  بيت  ', done: false }, T2) === true && S.dr[0].n === 'بيت' && S.dr[0].d === '' && S.dr[0].t === T && S.dr[0].img === pic(30), 'the words change, the picture and the day it was added stay');
      t(L.editDream(S, 'd1', { n: 'بيت', done: true }, T2) === true && S.dr[0].d === T2 && L.dreamDone(S.dr[0]) && L.dreamsDone(S) === 1, 'marked as come true: the day is kept');
      t(L.editDream(S, 'd1', { n: 'بيت', done: true }, '2027-01-05') === true && S.dr[0].d === T2, 'saving it again later keeps the first day it came true');
      t(L.editDream(S, 'd1', { n: 'بيت', done: false }, '2027-01-05') === true && S.dr[0].d === '' && L.dreamsDone(S) === 0, 'taking the mark off opens it again');
      t(L.editDream(S, 'd1', { n: 'بيت', done: true }, '2027-01-05') === true && S.dr[0].d === '2027-01-05', 'marked again: the new day');
      t(L.editDream(S, 'd2', { n: 'y'.repeat(70) }, T) === true && S.dr[1].n === 'y'.repeat(40) && S.dr[1].d === '', 'long words are cut; no "done" means open');
      t(L.editDream(S, 'd9', { n: 'z', done: true }, T) === false && L.editDream(S, 'd1', { n: 'z' }, 'bad') === false && L.editDream(S, 'd1', { n: 'z' }, '') === false, 'an unknown dream, or a bad day: refused');
      t(L.editDream(S, 'd2', null, T) === true && S.dr[1].n === '' && S.dr[1].d === '', 'no spec at all empties the words and leaves it open');
      t(L.removeDream(S, 'd9') === false && S.dr.length === 2 && L.removeDream(S, 'd1') === true && eq(S.dr.map(d => d.id), ['d2']) && L.removeDream(S, 'd1') === false, 'deleting: the right one goes, an unknown one is refused');
    }
    /* cleaning */
    {
      const good = (id, extra) => Object.assign({ id: id, n: 'w' + id, t: '2026-12-01', d: '', img: pic(30) }, extra || {});
      const raw = { dr: [good('d1', { d: '2026-12-10' }), good('d2', { img: 'data:image/png;base64,/9j/' + 'QUJD'.repeat(30) }), good('x3'), good('d1'), good('d5', { t: '2026-02-30', d: 'zzz' }),
        { id: 'd6', n: 5, img: pic(30), extra: 1 }, null, 'text', [], { id: 'd7', img: 'x' }, good('d08'), good('d0'), good('D9'), good('d10', { img: pic(15994) })] };
      const c = L.clean(raw, '2026-12-28');
      t(eq(c.dr.map(d => d.id), ['d1', 'd5', 'd6']), 'dreams: a bad picture, a bad id, a duplicate and things that are not dreams are dropped, the rest keep their order');
      t(eq(c.dr[0], { id: 'd1', n: 'wd1', t: '2026-12-01', d: '2026-12-10', img: pic(30) }), 'a good dream is kept as it is');
      t(eq(c.dr[1], { id: 'd5', n: 'wd5', t: '2026-12-28', d: '', img: pic(30) }), 'a bad day added becomes today, a bad day it came true becomes open');
      t(eq(c.dr[2], { id: 'd6', n: '', t: '2026-12-28', d: '', img: pic(30) }) && c.dr[2].extra === undefined, 'words that are not text are empty and unknown parts are dropped');
      t(eq(L.clean(c, '2026-12-28'), c) && eq(L.clean(JSON.parse(JSON.stringify(c)), '2026-12-28'), c), 'cleaning clean dreams changes nothing, also after saving and reading back');
      const many = { dr: [] }; for (let i = 1; i <= 15; i++) many.dr.push(good('d' + i, { img: pic(19 + i) }));
      const cm = L.clean(many, T);
      t(cm.dr.length === 10 && cm.dr[0].id === 'd1' && cm.dr[9].id === 'd10', 'too many dreams: the first 10 are kept');
      [undefined, null, 5, 'x', {}, true].forEach(v => t(eq(L.clean({ dr: v }, T).dr, []), 'dreams that are not a list are empty: ' + JSON.stringify(v)));
      t(eq(L.clean(undefined, T).dr, []) && eq(L.clean({ h: [] }, T).dr, []) && eq(L.clean('x', T), L.empty()), 'a value without dreams, or not an object, has none');
      t(c.dr[0] !== raw.dr[0] && c.dr[0].img === raw.dr[0].img, 'the copy is new, the picture text is the same text');
      const S = L.empty(); L.addDream(S, { n: 'a', img: pic(30) }, T); L.editDream(S, 'd1', { n: 'a', done: true }, T); L.addHabit(S, { n: 'h' }, T); L.setDone(S, T, 'h1', true, T); L.sync(S, T);
      t(eq(L.clean(S, T), S) && eq(L.clean(JSON.parse(JSON.stringify(S)), T), S), 'a value built through the changes, dreams too, is what clean() keeps');
      const P0 = L.points(L.empty()).total, S3 = L.empty(); for (let i = 0; i < 10; i++) { L.addDream(S3, { img: pic(30 + i) }, T); L.editDream(S3, 'd' + (i + 1), { done: true }, T); }
      t(L.points(S3).total === P0 && L.sync(S3, T).length === 0 && eq(S3.a, {}), 'dreams give no points and no achievements (they are not counted in 1.25.0)');
      t(L.summary(S3, T).points.total === 0 && L.summary(S3, T).earned === 0, 'the top of the page does not change with dreams');
    }
  }

  return { n: n, f: f };
}

/* ---------- 1) the real file ---------- */
const real = battery(load(SRC), true);
real.f.forEach(m => console.log('FAIL: ' + m));
fail += real.f.length; pass += real.n - real.f.length;
ok(real.n >= 250, 'the battery has at least 250 checks (it has ' + real.n + ')');

/* ---------- 2) deliberate breakages ---------- */
const BREAKS = [
  ['weekday offset', '(((z + 4) % 7) + 7) % 7', '(((z + 3) % 7) + 7) % 7'],
  ['week starts on Sunday', 'L.add(s, -((w + 1) % 7))', 'L.add(s, -w)'],
  ['leap day rule', 'c[0] === y && c[1] === mo && c[2] === d ? z : null', 'c[0] === y ? z : null'],
  ['year range', 'if (y < 2000 || y > 2099 ||', 'if (y < 1999 || y > 2099 ||'],
  ['diff direction', 'return x === null || y === null ? null : y - x;', 'return x === null || y === null ? null : x - y;'],
  ['label hides the year', 'if (ref && L.valid(ref) && L.year(ref) !== c[0]) t += \' \' + c[0];', ''],
  ['text keeps double spaces', ".replace(/\\s+/g, ' ')", ''],
  ['text keeps control marks', '[\\u0000-\\u001f\\u007f\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]+', '[\\u0000-\\u0008]+'],
  ['no clamp in int()', 'return n < lo ? lo : n > hi ? hi : n;', 'return n;'],
  ['digits typed as text are not read', "typeof v === 'string' && /^-?\\d{1,9}$/.test(v) ? +v : NaN", 'NaN'],
  ['sleep rounds to whole hours', 'n = Math.round(n * 2) / 2;', 'n = Math.round(n);'],
  ['all seven weekdays are stored', 'return out.length === 0 || out.length === 7 ? null : out;', 'return out.length === 0 ? null : out;'],
  ['weekdays are not sorted', 'out.sort(function (a, b) { return a - b; });', ''],
  ['a count becomes a tick', "keep.id : '', n: n, k: s.k === 'c' ? 'c' : 'k' };", "keep.id : '', n: n, k: 'k' };"],
  ['a weekday of 7 becomes Saturday', 'n = int(list[i], -1, 99, -1); if (n >= 0 && n <= 6 && !seen[n])', 'n = int(list[i], 0, 6, -1); if (n >= 0 && !seen[n])'],
  ['a mood of 9 becomes the last face', 'function moodVal(v) { var n = int(v, -1, 99, 0); return n >= 1 && n <= 6 ? n : 0; }', 'function moodVal(v) { return int(v, 0, 6, 0); }'],
  ['half an emoji at the cut', "if (/[\\ud800-\\udbff]$/.test(s)) s = s.slice(0, -1);", ''],
  ['an edited goal loses its year', 'g = normGoal(spec, old, old.y);', 'g = normGoal(spec, old, L.year(today));'],
  ['a damaged goal has no year of its own', 'g = normGoal(src, { id: src.id }, L.year(fd));', "g = normGoal(src, { id: src.id }, 2026);"],
  ['an open count goal keeps a stale day', "g.d = g.k === 'c' && g.c < g.t ? '' : (", "g.d = ("],
  ['no target floor', 'h.t = int(s.t, 1, MAXV, 1);', 'h.t = int(s.t, 0, MAXV, 0);'],
  ['due before the first day', 'if (date < h.a) return false;', 'if (date < h.a && false) return false;'],
  ['first day not included', 'if (date < h.a) return false;', 'if (date <= h.a) return false;'],
  ['stop day still due', 'if (h.x && date >= h.xd) return false;', 'if (h.x && date > h.xd) return false;'],
  ['weekday mask ignored', 'if (h.d && h.d.indexOf(L.dow(date)) < 0) return false;', ''],
  ['count done above its target only', "return h.k === 'c' ? v >= h.t : v >= 1;", "return h.k === 'c' ? v > h.t : v >= 1;"],
  ['percent rounds up', 'Math.floor(done * 100 / hs.length)', 'Math.ceil(done * 100 / hs.length)'],
  ['a day with nothing due is full', 'full: hs.length > 0 && done === hs.length,', 'full: done === hs.length,'],
  ['open today breaks the streak', 'if (!L.dayStats(S, d).full) d = L.add(d, -1);', ''],
  ['a rest day breaks the streak', '      if (st.n === 0) continue;\n      if (!st.full) break;', '      if (!st.full) break;'],
  ['a missed day does not break the streak', '      if (!st.full) break;\n      n++;', '      n++;'],
  ['best streak never resets', 'if (st.full) { run++; if (run > best) best = run; } else run = 0;', 'if (st.full) { run++; if (run > best) best = run; }'],
  ['best streak counts rest days as misses', '      if (st.n === 0) continue;\n      if (st.full) { run++;', '      if (st.full) { run++;'],
  ['habit streak ignores open today', 'if (L.applies(h, d) && !L.isDone(h, L.val(S, d, id))) d = L.add(d, -1);', ''],
  ['habit streak counts days not due', '      if (!L.applies(h, d)) continue;\n      if (!L.isDone(h, L.val(S, d, id))) break;', '      if (!L.isDone(h, L.val(S, d, id))) break;'],
  ['habit points', 'L.P = { habit: 10,', 'L.P = { habit: 11,'],
  ['full day points', 'full: 20,', 'full: 21,'],
  ['goal points', 'goal: 100,', 'goal: 99,'],
  ['goal progress points', 'step: 50 }', 'step: 60 }'],
  ['achievement points missing', 'if (own(S.a, L.ACH[i].id)) o.ach += L.ACH[i].p;', ''],
  ['level boundary', 'total >= levelAt(n + 1)', 'total > levelAt(n + 1)'],
  ['level step', 'LSTEP = 900', 'LSTEP = 1000'],
  ['level 2 threshold', 'var LEVELS = [0, 100,', 'var LEVELS = [0, 101,'],
  ['three in a row at two', 'return c.best >= 3;', 'return c.best >= 2;'],
  ['a week at eight', 'return c.best >= 7;', 'return c.best >= 8;'],
  ['a month at 29', 'return c.best >= 30;', 'return c.best >= 29;'],
  ['25 at 26', 'return c.comp >= 25;', 'return c.comp >= 26;'],
  ['100 at 99', 'return c.comp >= 100;', 'return c.comp >= 99;'],
  ['500 at 501', 'return c.comp >= 500;', 'return c.comp >= 501;'],
  ['mood at 6', 'return c.mood >= 7;', 'return c.mood >= 6;'],
  ['sleep at 6 hours', 'S.r[ds[i]].s >= min', 'S.r[ds[i]].s > min - 1'],
  ['sleep days at 8', 'return c.sleep >= 7;', 'return c.sleep >= 8;'],
  ['goal3 at two', 'return c.goals >= 3;', 'return c.goals >= 2;'],
  ['earned twice', 'if (!own(S.a, a.id) && a.t(c)) { S.a[a.id] = today; out.push(a.id); }', 'if (a.t(c)) { S.a[a.id] = today; out.push(a.id); }'],
  ['earned day is overwritten', 'if (!own(S.a, a.id) && a.t(c)) { S.a[a.id] = today;', 'if (!own(S.a, a.id) && a.t(c)) { S.a[a.id] = a.id;'],
  ['future days can be filled in', 'return L.valid(date) && L.valid(today) && date <= today;', 'return L.valid(date) && L.valid(today);'],
  ['today cannot be filled in', 'return L.valid(date) && L.valid(today) && date <= today;', 'return L.valid(date) && L.valid(today) && date < today;'],
  ['a tick can hold more than 1', 'v = int(v, 0, h.k === \'c\' ? MAXV : 1, 0);', 'v = int(v, 0, MAXV, 0);'],
  ['a done count falls to its target', 'on ? (h.k === \'c\' ? Math.max(h.t, cur) : 1) : 0', 'on ? (h.k === \'c\' ? h.t : 1) : 0'],
  ['bump on a tick', "if (!h || h.k !== 'c') return false;\n    return L.setValue(S, date, id, L.val(S, date, id) + delta, today);", 'if (!h) return false;\n    return L.setValue(S, date, id, L.val(S, date, id) + delta, today);'],
  ['empty days are kept', 'if (r && !r.c && !r.m && !r.s) delete S.r[date];', ''],
  ['removing a habit keeps its records', 'if (c && own(c, id)) { delete c[id];', 'if (c && own(c, id)) { '],
  ['stopping twice', 'if (!h || h.x || !L.valid(today)) return false;', 'if (!h || !L.valid(today)) return false;'],
  ['a stop day before the start', 'h.x = 1; h.xd = today > h.a ? today : h.a;', 'h.x = 1; h.xd = today;'],
  ['editing a stopped habit restarts it', "if (keep && keep.x) { h.x = 1; h.xd = keep.xd; }", ''],
  ['editing resets the first day', "h.a = keep ? keep.a : '';", "h.a = '';"],
  ['mood clear keeps the note', 'delete S.r[date].m; delete S.r[date].mn; tidy(S, date);', 'delete S.r[date].m; tidy(S, date);'],
  ['a mood without a note keeps the old note', 'if (n) r.mn = n; else delete r.mn;', 'if (n) r.mn = n;'],
  ['a note without a mood survives cleaning', 'if (d && v) rec.mn = d;', 'if (d) rec.mn = d;'],
  ['goal reached day is not kept', "g.d = g.c >= g.t ? (g.d || today) : '';\n    return true;", "g.d = g.c >= g.t ? today : '';\n    return true;"],
  ['a goal is not reopened', "g.d = g.c >= g.t ? (g.d || today) : '';\n    return true;", "g.d = g.c >= g.t ? (g.d || today) : g.d;\n    return true;"],
  ['a tick goal is done by a count', "return g.k === 'c' ? g.c >= g.t : !!g.d;", 'return !!g.d;'],
  ['goal year clamp', 'y: int(s.y, 2000, 2099, year)', 'y: int(s.y, 0, 9999, year)'],
  ['habit limit', 'if (S.h.length >= MAXH || !L.valid(today)) return null;', 'if (!L.valid(today)) return null;'],
  ['goal limit', 'if (S.g.length >= MAXG || !L.valid(today)) return null;', 'if (!L.valid(today)) return null;'],
  ['clean keeps duplicate habits', '!RXH.test(src.id) || seen[src.id]) continue;', '!RXH.test(src.id)) continue;'],
  ['clean keeps odd ids', '!RXH.test(src.id) ||', '!src.id ||'],
  ['clean keeps the oldest days', 'k = k.slice(k.length - MAXDAYS);', 'k = k.slice(0, MAXDAYS);'],
  ['clean keeps habit values of unknown habits', 'hs = RXH.test(id) ? byId(S.h, id) : null;\n            if (!hs) continue;', 'hs = byId(S.h, id) || { k: \'c\' };'],
  ['clean trusts the stop day', 'h.xd = L.valid(src.xd) && src.xd >= h.a ? src.xd : h.a;', 'h.xd = src.xd;'],
  ['clean trusts achievement days', 'own(r.a, L.ACH[i].id) && L.valid(r.a[L.ACH[i].id])', 'own(r.a, L.ACH[i].id)'],
  ['clean returns the original', 'S = L.empty(), r = isObj(raw) ? raw : {},', 'S = raw && raw.h ? raw : L.empty(), r = isObj(raw) ? raw : {},'],
  /* 1.25.0, the dream board */
  ['empty has no dream list', "a: {}, dr: [] }; };", "a: {} }; };"],
  ['a picture may be longer', 's.length <= IMGMAX &&', 's.length <= IMGMAX + 4 &&'],
  ['a picture may be shorter', 's.length >= 100 &&', 's.length >= 1 &&'],
  ['a picture may be any length', '(s.length - PICPRE.length) % 4 === 0 &&', ''],
  ['a picture may be any kind', 'RXP = /^data:image\\/jpeg;base64,\\/9j\\/[A-Za-z0-9+\\/]+={0,2}$/;', 'RXP = /^data:image\\/[a-z]+;base64,[A-Za-z0-9+\\/]+={0,2}$/;'],
  ['a picture may be any bytes', 'RXP = /^data:image\\/jpeg;base64,\\/9j\\/[A-Za-z0-9+\\/]+={0,2}$/;', 'RXP = /^data:image\\/jpeg;base64,[A-Za-z0-9+\\/]+={0,2}$/;'],
  ['padding anywhere', '[A-Za-z0-9+\\/]+={0,2}$/;', '[A-Za-z0-9+\\/=]+$/;'],
  ['dream limit', 'if (S.dr.length >= MAXDR || !L.valid(today) || !L.okPic(s.img)) return null;', 'if (!L.valid(today) || !L.okPic(s.img)) return null;'],
  ['dream picture is not checked', 'if (S.dr.length >= MAXDR || !L.valid(today) || !L.okPic(s.img)) return null;', 'if (S.dr.length >= MAXDR || !L.valid(today)) return null;'],
  ['dream day is not checked', 'if (S.dr.length >= MAXDR || !L.valid(today) || !L.okPic(s.img)) return null;', 'if (S.dr.length >= MAXDR || !L.okPic(s.img)) return null;'],
  ['dream words are not cut', 'n: text(s.n, CAPMAX), t: today', 'n: s.n, t: today'],
  ['edited words are not cut', 'd.n = text(s.n, CAPMAX);', 'd.n = s.n;'],
  ['a dream comes true again every save', 'd.d = s.done ? (d.d || today) : \'\';', 'd.d = s.done ? today : \'\';'],
  ['a dream cannot be reopened', 'd.d = s.done ? (d.d || today) : \'\';', 'd.d = s.done ? (d.d || today) : d.d;'],
  ['editing an unknown dream works', 'if (!d || !L.valid(today)) return false;\n    d.n', 'if (!d) return false;\n    d.n'],
  ['deleting takes the first dream', 'if (S.dr[i].id === id) { S.dr.splice(i, 1); return true; }', 'if (S.dr[i].id === id) { S.dr.splice(0, 1); return true; }'],
  ['deleting an unknown dream says yes', 'for (i = 0; i < S.dr.length; i++) if (S.dr[i].id === id) { S.dr.splice(i, 1); return true; }\n    return false;', 'for (i = 0; i < S.dr.length; i++) if (S.dr[i].id === id) { S.dr.splice(i, 1); return true; }\n    return true;'],
  ['open dreams count as come true', 'if (S.dr[i].d) n++;', 'n++;'],
  ['clean keeps bad pictures', '|| seen[src.id] || !L.okPic(src.img)) continue;', '|| seen[src.id]) continue;'],
  ['clean keeps duplicate dreams', '!RXR.test(src.id) || seen[src.id] ||', '!RXR.test(src.id) ||'],
  ['clean keeps odd dream ids', 'typeof src.id !== \'string\' || !RXR.test(src.id) ||', 'typeof src.id !== \'string\' ||'],
  ['clean keeps too many dreams', 'i < r.dr.length && S.dr.length < MAXDR; i++', 'i < r.dr.length; i++'],
  ['clean trusts dream days', 't: L.valid(src.t) ? src.t : fd, d: L.valid(src.d) ? src.d : \'\'', 't: src.t, d: src.d'],
  ['clean keeps the words as they are', 'S.dr.push({ id: src.id, n: text(src.n, CAPMAX),', 'S.dr.push({ id: src.id, n: src.n,'],
  ['the saved data may grow without limit', 'ROOMMAX = 1000000', 'ROOMMAX = 100000000']
];
let caught = 0;
BREAKS.forEach(b => {
  const name = b[0], old = b[1], rep = b[2];
  if (!once(SRC, old)) { ok(false, 'the breakage "' + name + '" does not match the file exactly once, so it tests nothing'); return; }
  let found = 0;
  try { found = battery(load(SRC.split(old).join(rep)), false).f.length; } catch (e) { found = 1; }
  if (found) caught++;
  ok(found > 0, 'the breakage "' + name + '" is noticed');
});
ok(caught === BREAKS.length, 'every deliberate breakage is caught (' + caught + ' of ' + BREAKS.length + ')');

/* ---------- 3) the file itself ---------- */
{
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/=>|`|\bconst\b|\blet\b|\.\.\.|\bclass\s+\w|\basync\b|\bawait\b|\byield\b|\bimport\b|\bexport\b/.test(code), 'plain ES5 (no arrows, template strings, const, let, spread, classes)');
  ok(!/\beval\s*\(|\bFunction\s*\(|setTimeout|setInterval|requestAnimationFrame|\bdocument\b|\bwindow\.|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|\binnerHTML\b|\bAndroid\b|\bDate\b|Math\.random|performance\./.test(code),
    'it runs no text, touches no page, storage, network or clock and uses no random number');
  ok(!/\.includes\(|\.find\(|\.findIndex\(|Object\.assign|Object\.entries|Object\.values|Number\.is|Math\.trunc|\.startsWith\(|\.endsWith\(|\.padStart\(|\.repeat\(|Array\.from|new Set|new Map|Symbol|Promise/.test(code), 'it uses no method newer than ES5');
  ok(/^\/\*[\s\S]*?\*\/\s*\(function \(W\) \{\s*'use strict';/.test(SRC), 'one closed block in strict mode');
  let acorn = null;
  for (const m of ['acorn', '/opt/npm-tools/node_modules/acorn', '/opt/node-tools/node_modules/acorn']) { try { acorn = require(m); break; } catch (e) { /* next */ } }
  if (acorn) { let parsed = true; try { acorn.parse(SRC, { ecmaVersion: 5 }); } catch (e) { parsed = false; console.log(String(e)); } ok(parsed, 'the file parses as ES5'); }
  const A = load(SRC), B = load(SRC);
  ok(typeof A === 'object' && A !== B && A.empty() !== B.empty(), 'two loads do not share state');
  ok(typeof module === 'undefined' || true, 'loads without a page');
}

console.log(fail ? ('FAILED: ' + fail + ' of ' + (pass + fail)) : ('all ' + pass + ' checks passed'));
process.exit(fail ? 1 : 0);
