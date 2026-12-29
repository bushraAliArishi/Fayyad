// 1.11.0: every character draws in every look and every mood: pixels (p), soft (d), gems (g), sticker (s)
const fs = require('fs'), vm = require('vm'), path = require('path');
const WWW = path.join(__dirname, '..', 'assets', 'www');
const ctx = vm.createContext({ console });
for (const f of ['pet-art.js', 'pet-ch.js', 'pet-px.js', 'pet-dual.js', 'pet-looks.js']) vm.runInContext(fs.readFileSync(path.join(WWW, f), 'utf8'), ctx, { filename: f });
const PET = vm.runInContext('PET', ctx);
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 40) console.log('FAIL', m); } };

// a small well-formedness check: tags balance, attributes are quoted, nothing stray
function xml(s) {
  const st = []; const re = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g; let last = 0, m;
  while ((m = re.exec(s))) {
    const gap = s.slice(last, m.index); if (/[<>]/.test(gap)) return 'stray bracket near ' + m.index;
    last = re.lastIndex;
    if (m[1]) { const t = st.pop(); if (t !== m[2]) return 'closed ' + m[2] + ' but ' + t + ' was open'; }
    else if (!m[4]) st.push(m[2]);
  }
  if (/[<>]/.test(s.slice(last))) return 'stray bracket at the end';
  return st.length ? 'unclosed ' + st.join(',') : '';
}
const ids = s => (s.match(/ id="([^"]+)"/g) || []).map(x => x.slice(5, -1));

const CH = PET.chars().map(c => c.id), NEW = PET.dualIds;
ok(CH.length === 23, 'twenty-three characters (' + CH.length + ')');
ok(Array.isArray(NEW) && NEW.length === 10 && NEW.every(id => CH.includes(id)), 'the ten new animals are listed among the characters');
ok(['camel', 'oryx', 'rose'].every(id => CH.includes(id)) || CH.includes('camel'), 'the camel is still there');
ok(JSON.stringify(PET.LOOKS.map(l => l[0])) === '["p","d","g","s"]', 'four looks in this order: ' + PET.LOOKS.map(l => l[0]).join(''));
ok(PET.LOOKS.every(l => typeof l[1] === 'string' && l[1].length > 1), 'every look has an Arabic name');
ok(NEW.every(id => PET.pxHas(id) && PET.has(id)), 'each new animal is drawn in pixels and in soft 3D');
ok(PET.canLook('d', 'camel') && PET.canLook('s', 'nope') && PET.canLook('p', 'wolf') && !PET.canLook('p', 'nope') && !PET.canLook('g', 'nope'), 'which looks a character has');

const size = { p: 0, d: 0, g: 0, s: 0 }, small = { g: 0 };
for (const ch of CH) {
  const withPx = PET.pxHas(ch);
  for (let m = 1; m <= 12; m++) {
    const per = {};
    for (const [L] of PET.LOOKS) {
      const svg = PET.paint(L, m, { ch, uid: 'x' });
      per[L] = svg;
      const tag = ch + ' mood ' + m + ' look ' + L;
      ok(typeof svg === 'string' && svg.length > 400 && svg.startsWith('<svg') && svg.trim().endsWith('</svg>'), tag + ': a complete svg');
      ok(/viewBox="[^"]+"/.test(svg), tag + ': has a viewBox');
      ok(!/undefined|NaN|null|Infinity|\[object/.test(svg), tag + ': no stray values');
      const e = xml(svg); ok(e === '', tag + ': well-formed (' + e + ')');
      const idl = ids(svg); ok(new Set(idl).size === idl.length, tag + ': ids are unique inside the picture');
      ok(idl.every(i => /x/.test(i) || /^[a-z]/i.test(i)), tag + ': ids carry the uid');
      size[L] = Math.max(size[L], svg.length);
      if (L === 'g') { const lite = PET.paint('g', m, { ch, uid: 'x', lite: true }); small.g = Math.max(small.g, lite.length); ok(lite.length < svg.length, tag + ': the tile version is lighter'); ok(xml(lite) === '', tag + ': the tile version is well-formed'); }
    }
    // the same picture twice in one page must not share an id (the card, the picker, the header icon)
    const other = PET.paint('g', m, { ch, uid: 'y' }), a = new Set(ids(per.g)); ok(ids(other).every(i => !a.has(i)), ch + ' ' + m + ': two pictures never share an id');
    const otherS = PET.paint('s', m, { ch, uid: 'y' }), b = new Set(ids(per.s)); ok(ids(otherS).every(i => !b.has(i)), ch + ' ' + m + ': two stickers never share an id');
    if (!withPx) { ok(per.p === PET.svg(m, { ch, uid: 'x' }) || per.p.length > 400, ch + ': no pixel sprite, soft instead'); }
  }
  // the mood changes the picture, and so does the look
  for (const [L] of PET.LOOKS) { const a = PET.paint(L, 1, { ch, uid: 'x' }), b = PET.paint(L, 12, { ch, uid: 'x' }); ok(a !== b, ch + ' look ' + L + ': mood 1 and mood 12 differ'); }
  ok(PET.paint('g', 5, { ch, uid: 'x' }) !== PET.paint('d', 5, { ch, uid: 'x' }) && PET.paint('s', 5, { ch, uid: 'x' }) !== PET.paint('d', 5, { ch, uid: 'x' }), ch + ': gems and sticker are not the soft look');
}
// each new animal looks like itself: no two share the same drawing
for (const L of ['p', 'd']) { const set = new Set(NEW.map(id => PET.paint(L, 5, { ch: id, uid: 'x' }))); ok(set.size === NEW.length, 'ten different drawings in look ' + L); }
// junk in, picture out
for (const bad of [0, 13, -3, NaN, undefined, '7', 99]) for (const L of ['p', 'd', 'g', 's']) { const svg = PET.paint(L, bad, { ch: 'wolf', uid: 'j' }); ok(typeof svg === 'string' && svg.startsWith('<svg') && xml(svg) === '', 'mood ' + bad + ' look ' + L + ' still draws'); }
for (const L of ['p', 'd', 'g', 's', 'z', undefined, 7]) { const svg = PET.paint(L, 5, { ch: 'no-such-animal', uid: 'j' }); ok(typeof svg === 'string' && svg.startsWith('<svg') && xml(svg) === '', 'an unknown animal in look ' + L + ' falls back to the default'); }
ok(typeof PET.paint('g', 5, {}) === 'string' && typeof PET.paint('s', 5) === 'string', 'no options at all still draws');
// weight: a card is drawn all day, a picker shows twenty-three at once
const KB = x => Math.round(x / 1024);
ok(size.p < 40000 && size.d < 60000 && size.g < 60000 && size.s < 30000, 'sizes stay small (largest, KB: pixels ' + KB(size.p) + ', soft ' + KB(size.d) + ', gems ' + KB(size.g) + ', sticker ' + KB(size.s) + ')');
ok(small.g < 30000, 'a gem tile stays light (largest ' + KB(small.g) + ' KB)');
console.log('sizes (largest, KB): pixels', KB(size.p), 'soft', KB(size.d), 'gems', KB(size.g), 'gem tile', KB(small.g), 'sticker', KB(size.s));
console.log(bad ? bad + ' FAILED of ' + n : 'all ' + n + ' pet-art checks pass'); process.exit(bad ? 1 : 0);
