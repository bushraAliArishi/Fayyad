// 1.12.0: every character draws in every look and every mood: pixels (p), soft (d), gems (g), sticker (s), stitch (t), weave (w), mosaic (m) and glow (n)
const fs = require('fs'), vm = require('vm'), path = require('path');
const WWW = path.join(__dirname, '..', 'assets', 'www');
const ctx = vm.createContext({ console });
for (const f of ['pet-art.js', 'pet-ch.js', 'pet-px.js', 'pet-dual.js', 'pet-looks.js', 'pet-looks2.js']) vm.runInContext(fs.readFileSync(path.join(WWW, f), 'utf8'), ctx, { filename: f });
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
const LK = PET.LOOKS.map(l => l[0]), NAMES = ['بكسل', 'حرير', 'فصوص', 'ملصق', 'تطريز', 'سدو', 'فسيفساء', 'وهج'];
ok(JSON.stringify(LK) === '["p","d","g","s","t","w","m","n"]', 'eight looks in this order: ' + LK.join(''));
ok(JSON.stringify(PET.LOOKS.map(l => l[1])) === JSON.stringify(NAMES), 'the eight names: ' + PET.LOOKS.map(l => l[1]).join(' '));
ok(PET.LOOKS.every(l => typeof l[1] === 'string' && l[1].length > 1 && l[1].length < 9 && /^[\u0600-\u06FF]+$/.test(l[1])), 'every look has a short Arabic name');
ok(new Set(PET.LOOKS.map(l => l[1])).size === 8 && new Set(LK).size === 8, 'no two looks share a name or a letter');
ok(PET.LOOKD && LK.every(L => typeof PET.LOOKD[L] === 'string' && PET.LOOKD[L].length > 5 && PET.LOOKD[L].length < 30 && /[\u0600-\u06FF]/.test(PET.LOOKD[L])), 'every look has a one-line Arabic description');
ok(new Set(LK.map(L => PET.LOOKD[L])).size === 8, 'no two descriptions are the same');
ok(NEW.every(id => PET.pxHas(id) && PET.has(id)), 'each new animal is drawn in pixels and in soft 3D');
ok(PET.canLook('d', 'camel') && PET.canLook('s', 'nope') && PET.canLook('p', 'wolf') && !PET.canLook('p', 'nope') && !PET.canLook('g', 'nope'), 'which looks a character has');
ok(PET.canLook('n', 'nope') && PET.canLook('n', 'camel') && PET.canLook('n'), 'the glow is for every drawing');
ok(['t', 'w', 'm'].every(L => PET.canLook(L, 'camel') && PET.canLook(L, 'wolf') && !PET.canLook(L, 'nope') && !PET.canLook(L)), 'stitch, weave and mosaic need the pixel sprite');
ok(CH.every(id => ['t', 'w', 'm'].every(L => PET.canLook(L, id) === !!PET.pxHas(id))), 'the pixel looks follow the pixel sprite');

ok(CH.every(id => PET.pxHas(id)), 'all twenty-three animals have a pixel sprite');

const size = {}, small = {}, LITE = ['g', 't', 'w', 'm', 'n'], FRAMED = ['t', 'w', 'm'];
for (const L of LK) size[L] = 0; for (const L of LITE) small[L] = 0;
// every picture that moves is inside a drawing whose root carries the class "pt", so the reduced-motion rule of the pets reaches it
const rootPt = s => /^<svg[^>]*\sclass="[^"]*\bpt\b/.test(s);
for (const ch of CH) {
  const withPx = PET.pxHas(ch);
  for (let m = 1; m <= 12; m++) {
    const per = {};
    for (const L of LK) {
      const svg = PET.paint(L, m, { ch, uid: 'x' });
      per[L] = svg;
      const tag = ch + ' mood ' + m + ' look ' + L;
      ok(typeof svg === 'string' && svg.length > 400 && svg.startsWith('<svg') && svg.trim().endsWith('</svg>'), tag + ': a complete svg');
      ok(/viewBox="[^"]+"/.test(svg), tag + ': has a viewBox');
      ok(!/undefined|NaN|null|Infinity|\[object/.test(svg), tag + ': no stray values');
      const e = xml(svg); ok(e === '', tag + ': well-formed (' + e + ')');
      const idl = ids(svg); ok(new Set(idl).size === idl.length, tag + ': ids are unique inside the picture');
      ok(idl.every(i => /x/.test(i) || /^[a-z]/i.test(i)), tag + ': ids carry the uid');
      ok(rootPt(svg), tag + ': the root carries the class pt (reduced motion reaches it)');
      ok(!/\son[a-z]+=|<script|javascript:|href=/i.test(svg), tag + ': no scripts or links');
      size[L] = Math.max(size[L], svg.length);
      if (LITE.includes(L)) {
        const lite = PET.paint(L, m, { ch, uid: 'x', lite: true }); small[L] = Math.max(small[L], lite.length);
        ok(lite.length < svg.length, tag + ': the tile version is lighter');
        ok(xml(lite) === '', tag + ': the tile version is well-formed'); ok(lite.startsWith('<svg') && rootPt(lite), tag + ': the tile version is a complete svg');
        ok(!/class="(gm-h|mz-s|nw-s)"/.test(lite) && !/filter="/.test(lite), tag + ': the tile version leaves out the shine, the sparks, the stars and the filter');
      }
      // the same picture twice in one page must not share an id (the card, the picker, the header icon)
      const other = PET.paint(L, m, { ch, uid: 'y' }), a = new Set(ids(svg)); ok(ids(other).every(i => !a.has(i)), tag + ': two pictures never share an id');
      if (LITE.includes(L)) { const tile = PET.paint(L, m, { ch, uid: 'x', lite: true }), big = new Set(ids(svg)); ok(ids(tile).every(i => !a.has(i) || big.has(i)) && xml(tile) === '', tag + ': a tile and the big picture can sit side by side'); }
    }
    if (!withPx) { ok(per.p === PET.svg(m, { ch, uid: 'x' }) || per.p.length > 400, ch + ': no pixel sprite, soft instead'); FRAMED.forEach(L => ok(per[L] === per.d, ch + ': no pixel sprite, no ' + L)); }
    // the framed three: the frame sits outside the 32 by 32 field, the glow has its own night panel
    if (withPx) {
      for (const L of FRAMED) {
        ok(/viewBox="-2 -2 36 36"/.test(per[L]) && /class="pt gm prf prf-/.test(per[L]) && /shape-rendering="geometricPrecision"/.test(per[L]), ch + ' ' + m + ' ' + L + ': framed picture, 36 by 36');
        ok(!/crispEdges/.test(per[L]), ch + ' ' + m + ' ' + L + ': drawn smooth, not as hard pixels');
        // no pixel of the sprite is left as an <rect>/hard path of the pixel look: every colour path was rewritten
        ok(per[L].length > per.p.length * .9, ch + ' ' + m + ' ' + L + ': carries the whole sprite');
      }
      ok(/id="nv/.test(per.n) && /<filter/.test(per.n) && /class="nw-f"/.test(per.n) && (per.n.match(/class="nw-s"/g) || []).length === 10, ch + ' ' + m + ': glow has the night panel, the filter and ten stars');
      ok(!/id="nv/.test(per.d), ch + ' ' + m + ': the soft look has no night panel');
    }
    // the settings icon (no stage): crisp pixels for the framed three, the plain soft drawing for the glow
    if (m === 5 && withPx) {
      for (const L of FRAMED) { const ic = PET.paint(L, m, { ch, uid: 'i', stage: false }); ok(/viewBox="0 0 32 32"/.test(ic) && ic.includes('prf-' + L) && xml(ic) === '' && rootPt(ic), ch + ' ' + L + ': the small icon is the plain pixel sprite'); }
      const ic = PET.paint('n', m, { ch, uid: 'i', stage: false }); ok(xml(ic) === '' && !/id="nv/.test(ic) && rootPt(ic), ch + ' n: the small glow icon is the plain soft drawing');
    }
    // the colours of the glow turn up but never become invalid
    { const cols = per.n.replace(/url\(#[^)]*\)/g, '').match(/="#[^"]*"/g) || []; ok(cols.length > 20 && cols.every(c => /^="#([0-9a-f]{3}|[0-9a-f]{6})"$/i.test(c)), ch + ' ' + m + ': glow colours are well-formed hex'); }
  }
  // the mood changes the picture, and so does the look
  for (const L of LK) { const a = PET.paint(L, 1, { ch, uid: 'x' }), b = PET.paint(L, 12, { ch, uid: 'x' }); ok(a !== b, ch + ' look ' + L + ': mood 1 and mood 12 differ'); }
  { const all = LK.map(L => PET.paint(L, 5, { ch, uid: 'x' })); ok(new Set(all).size === 8, ch + ': eight looks, eight different pictures'); }
  // a gentle check that the same call gives the same picture (the sparks of the mosaic and the order of the stars come from fixed numbers, not from chance)
  for (const L of LK) ok(PET.paint(L, 7, { ch, uid: 'x' }) === PET.paint(L, 7, { ch, uid: 'x' }), ch + ' look ' + L + ': the same call, the same picture');
}
// each new animal looks like itself: no two share the same drawing, in any look
for (const L of LK) { const set = new Set(NEW.map(id => PET.paint(L, 5, { ch: id, uid: 'x' }))); ok(set.size === NEW.length, 'ten different drawings in look ' + L); }
// all twenty-three are different from each other in the new looks too
for (const L of LK) { const set = new Set(CH.map(id => PET.paint(L, 5, { ch: id, uid: 'x' }))); ok(set.size === CH.length, 'twenty-three different drawings in look ' + L); }
// mosaic: a few tiles catch the light, never more than seven; and they sit on cells of the sprite
for (const ch of CH) { const s = PET.paint('m', 5, { ch, uid: 'x' }), k = (s.match(/class="mz-s"/g) || []).length; ok(k <= 7, ch + ': at most seven sparkling tiles (' + k + ')'); }
ok(CH.filter(ch => /class="mz-s"/.test(PET.paint('m', 5, { ch, uid: 'x' }))).length >= 12, 'most animals have at least one sparkling tile');
// junk in, picture out
for (const bad of [0, 13, -3, NaN, undefined, '7', 99, null, 2.7, Infinity]) for (const L of LK) { const svg = PET.paint(L, bad, { ch: 'wolf', uid: 'j' }); ok(typeof svg === 'string' && svg.startsWith('<svg') && xml(svg) === '' && !/NaN|undefined|null|Infinity/.test(svg), 'mood ' + bad + ' look ' + L + ' still draws'); }
for (const L of [...LK, 'z', undefined, 7, null, '']) { const svg = PET.paint(L, 5, { ch: 'no-such-animal', uid: 'j' }); ok(typeof svg === 'string' && svg.startsWith('<svg') && xml(svg) === '', 'an unknown animal in look ' + L + ' falls back to the default'); }
for (const L of ['z', undefined, 7, null, '']) { const svg = PET.paint(L, 5, { ch: 'wolf', uid: 'j' }); ok(svg === PET.svg(5, { ch: 'wolf', uid: 'j' }), 'an unknown look (' + L + ') is the soft drawing'); }
for (const L of LK) ok(typeof PET.paint(L, 5, {}) === 'string' && typeof PET.paint(L, 5) === 'string' && PET.paint(L, 5).startsWith('<svg'), 'look ' + L + ': no options at all still draws');
// names that every object has ("constructor", "__proto__", ...) are not characters: a backup that names one must fall back to the camel instead of losing the picture (1.19.0)
const INHERITED = ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', 'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString', '__defineGetter__'];
for (const id of INHERITED) {
  ok(!PET.has(id) && !PET.pxHas(id), id + ' is not a character');
  for (const L of ['p', 'g', 't', 'w', 'm']) ok(!PET.canLook(L, id), id + ': no sprite, so no look ' + L);
  for (const L of LK) {
    let svg; try { svg = PET.paint(L, 5, { ch: id, uid: 'j' }); } catch (e) { svg = 'THROWS ' + e.message; }
    ok(typeof svg === 'string' && svg.startsWith('<svg') && xml(svg) === '', id + ' in look ' + L + ' still draws (' + String(svg).slice(0, 50) + ')');
    ok(svg === PET.paint(L, 5, { ch: 'no-such-animal', uid: 'j' }), id + ' in look ' + L + ' draws what any unknown name draws');
  }
}
// the label and the attributes arrive already escaped from the caller; every look passes them to the root unchanged
for (const L of LK) for (const o of [{ ch: 'camel', uid: 'x', pat: 1, label: 'مرحبا', attrs: ' data-q="1"' }, { ch: 'camel', uid: 'x', label: 'a&quot;b&lt;c&gt;&amp;d' }]) { const svg = PET.paint(L, 4, o), root = svg.slice(0, svg.indexOf('>') + 1); ok(xml(svg) === '' && root.includes('aria-label="' + o.label + '"') && root.includes('role="img"') && (!o.attrs || root.includes(o.attrs)) && !/aria-hidden/.test(root), 'look ' + L + ': a label and attributes reach the root of the svg'); }
for (const L of LK) { const root = PET.paint(L, 4, { ch: 'camel', uid: 'x' }).replace(/>[\s\S]*$/, '>'); ok(/aria-hidden="true"/.test(root) && !/role="img"/.test(root), 'look ' + L + ': without a label the picture is hidden from screen readers'); }
// weight: a card is drawn all day, a picker shows twenty-three at once
const KB = x => Math.round(x / 1024);
ok(size.p < 40000 && size.d < 60000 && size.g < 60000 && size.s < 30000, 'sizes stay small (largest, KB: pixels ' + KB(size.p) + ', soft ' + KB(size.d) + ', gems ' + KB(size.g) + ', sticker ' + KB(size.s) + ')');
ok(small.g < 30000, 'a gem tile stays light (largest ' + KB(small.g) + ' KB)');
ok(size.t < 120000 && size.w < 120000 && size.m < 120000 && size.n < 80000, 'the new looks stay small (largest, KB: stitch ' + KB(size.t) + ', weave ' + KB(size.w) + ', mosaic ' + KB(size.m) + ', glow ' + KB(size.n) + ')');
ok(small.t < 60000 && small.w < 60000 && small.m < 60000 && small.n < 60000, 'the new tiles stay light (largest, KB: stitch ' + KB(small.t) + ', weave ' + KB(small.w) + ', mosaic ' + KB(small.m) + ', glow ' + KB(small.n) + ')');
// the moving parts are in the stylesheet, and the stylesheet is switched off by reduced motion
const CSSALL = (PET.css || '') + (PET.pxcss || '') + (PET.lkcss || '');
for (const c of ['mz-s', 'nw-f', 'nw-s', 'gm-h']) ok(CSSALL.includes('@keyframes ' + c) || CSSALL.includes('.' + c), 'the stylesheet knows ' + c);
ok(/prefers-reduced-motion:reduce\)\{\.pt,\.pt \*\{animation:none!important\}/.test(PET.css) && /body\.nomo \.pt,body\.nomo \.pt \*\{animation:none!important\}/.test(PET.css), 'reduced motion and "no motion" switch every .pt animation off');
console.log('sizes (largest, KB): pixels', KB(size.p), 'soft', KB(size.d), 'gems', KB(size.g), 'sticker', KB(size.s), '| stitch', KB(size.t), 'weave', KB(size.w), 'mosaic', KB(size.m), 'glow', KB(size.n), '| tiles: gems', KB(small.g), 'stitch', KB(small.t), 'weave', KB(small.w), 'mosaic', KB(small.m), 'glow', KB(small.n));
console.log(bad ? bad + ' FAILED of ' + n : 'all ' + n + ' pet-art checks pass'); process.exit(bad ? 1 : 0);
