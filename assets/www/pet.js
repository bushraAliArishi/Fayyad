/* pet.js: the little companion on the Month page, her picker and her settings.
   Mood = what she may spend per day (after the commitments) as a percent of her daily pay, in twelve states; the drawing is pet-art.js + pet-ch.js (soft 3D) or
   pet-px.js (pixels), the rule is pet-core.js. She speaks in the gender chosen in settings (D.gen, 'f' or 'm'). It reads the page's own globals at call time
   (D, M, S, save, fm, esc, inPeriod, pend, sod, DAY, msal, isW, isReserved, render, swPlay) and never writes anything except D.pet = { on, name, three, ch, st } and, once she has picked a look herself, v: 1
   (st = the look: l cartoon, p pixels, d soft, g gems, s sticker, t stitch, w weave, m mosaic, n glow; see pet-loop.js, pet-looks.js and pet-looks2.js).
   Until she picks a look herself (no v), a stored p (the look every earlier version started with) is shown as l for the characters that have it. What is stored is her last
   choice, even when the character she looks at now cannot be drawn in it; what is shown is the nearest look that can.
   Every entry point is wrapped so a mistake here can never break the Month page. */
var petTaps = 0, petCat = 'all', petPv = 0;

var PET_CARD_CSS =
  '.pet{display:flex;gap:12px;align-items:center;padding:12px;border-radius:22px}' +
  '.pet-art{flex:none;width:112px;height:112px;padding:0;border:0;background:none;border-radius:28px;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
  '.pet-art .pt{width:100%;height:100%;display:block}' +
  '.pet.px .pet-art,.pet.gm .pet-art{width:96px;height:96px;border-radius:12px}.pet.prf .pet-art{width:108px;height:108px;border-radius:14px}.pet.lp .pet-art{border-radius:12px}' +
  '.pet-art:focus-visible{outline:3px solid var(--ac);outline-offset:3px}' +
  '.pet-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}' +
  '.pet-hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap}' +
  ".pet-nm{font-family:'Readex Pro','IBM Plex Sans Arabic',Tahoma,sans-serif;font-size:17px;font-weight:700}" +
  '.pet-say{margin:0;padding:8px 12px;border-radius:16px;background:rgba(91,60,168,.09);color:var(--ink);font-size:14px;line-height:1.55}' +
  '.pet-bars{display:flex;gap:4px}.pet-bars i{flex:1;height:7px;border-radius:4px;background:var(--ln)}.pet-bars i.on{background:var(--ac)}' +
  '.pet-al{color:var(--mut);font-size:13px}' +
  '.pet-hico{display:inline-block;width:26px;height:26px;vertical-align:-7px;margin-inline-end:6px}.pet-hico.px,.pet-hico.gm,.pet-hico.prf,.pet-hico.lp{width:32px;height:32px;vertical-align:-10px}.pet-hico.lp{border-radius:9px;overflow:hidden}.pet-hico .pt{width:100%;height:100%;display:block}' +
  '.pet-bands{margin:6px 0 2px}.pet-bands summary{cursor:pointer;font-weight:700;font-size:13px;padding:6px 0}' +
  /* the picker */
  '.pet-pick{margin:12px 0 6px;border:1px solid var(--ln);border-radius:16px;padding:0 12px;background:var(--card)}' +
  '.pet-pick>summary{cursor:pointer;display:flex;align-items:center;gap:8px;min-height:52px;font-weight:700;font-size:15px;list-style:none}' +
  '.pet-pick>summary::-webkit-details-marker{display:none}' +
  '.pet-pick>summary::after{content:"";margin-inline-start:auto;width:9px;height:9px;border:solid var(--mut);border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .2s}' +
  '.pet-pick[open]>summary::after{transform:rotate(-135deg)}' +
  '.pet-cur{font-weight:400;color:var(--mut);font-size:14px}' +
  '.pet-pk{padding:2px 0 14px}' +
  '.pet-prev{display:flex;gap:12px;align-items:center;margin:2px 0 12px}' +
  '.pet-prev>button{flex:none;width:112px;height:112px;padding:0;border:0;background:none;border-radius:28px;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
  '.pet-prev>button:focus-visible,.pet-tile:focus-visible,.pet-chips button:focus-visible,.pet-lk:focus-visible{outline:3px solid var(--ac);outline-offset:2px}' +
  '.pet-prev.px>button,.pet-prev.gm>button{width:96px;height:96px;border-radius:12px}.pet-prev.prf>button{width:108px;height:108px;border-radius:14px}.pet-prev.lp>button{border-radius:12px}.pet-prev .pt{width:100%;height:100%;display:block}' +
  '.pet-prev p{margin:0;min-width:0;color:var(--mut);font-size:13px;line-height:1.6}.pet-prev b{display:block;color:var(--ink);font-size:16px;margin-bottom:2px}' +
  '.pet-tr{display:block;margin-bottom:6px}.pet-prev q{display:block;quotes:none;padding:8px 12px;border-radius:14px;background:rgba(91,60,168,.09);color:var(--ink);font-size:14px;line-height:1.55}' +
  '.pet-chips{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 10px}' +
  '.pet-chips button{min-height:44px;padding:0 14px;border-radius:999px;border:1px solid var(--ln);background:var(--card);color:var(--ink);font:inherit;font-size:14px;cursor:pointer}' +
  '.pet-chips button[aria-pressed=true]{background:var(--ac);border-color:var(--ac);color:#fff;font-weight:700}' +
  '.pet-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}' +
  '.pet-tile{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 4px 10px;border-radius:18px;border:2px solid var(--ln);background:var(--bg);color:var(--ink);font:inherit;min-width:0;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
  '.pet-tile[aria-pressed=true]{border-color:var(--ac);background:var(--okb)}' +
  '.pet-tile .pa{width:76px;height:76px}.pet-tile .pa.px,.pet-tile .pa.gm{width:64px;height:64px;margin:6px 0}.pet-tile .pa.prf{width:68px;height:68px;margin:4px 0}.pet-tile .pa .pt{width:100%;height:100%;display:block}.pet-tile .pt *{animation:none!important}' +
  '.pet-tile b{font-size:14px}.pet-tile i{font-style:normal;font-size:12px;color:var(--mut);min-height:16px}' +
  /* the look: eight small previews of the same character, her current mood, one line under them about the chosen look */
  '.pet-looks{display:grid;grid-template-columns:repeat(auto-fill,minmax(66px,1fr));gap:8px}.pet-looks.c3{grid-template-columns:repeat(3,1fr)}' +
  '.pet-lk{display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 2px 8px;border-radius:16px;border:2px solid var(--ln);background:var(--bg);color:var(--ink);font:inherit;min-width:0;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
  '.pet-lk[aria-checked=true]{border-color:var(--ac);background:var(--okb)}' +
  '.pet-lk .pa{width:56px;height:56px;display:block}.pet-lk .pa .pt{width:100%;height:100%;display:block}.pet-lk .pt *{animation:none!important}.pet-lk b{font-size:13px}' +
  '.pet-lkd{margin:8px 0 0;color:var(--mut);font-size:13px;line-height:1.6}' +
  '.pet-lb{display:block;margin:12px 0 6px;font-weight:700;font-size:14px}' +
  '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .pet-chips button[aria-pressed=true]{color:#1E1536}}' +
  ':root[data-theme="dark"] .pet-chips button[aria-pressed=true]{color:#1E1536}';

/* The companion's default name is the character's own: the app's name in the gender she chose for the camel and the older ones (فيّاضة, the default, or فيّاض, so the name
   agrees with the mood words next to it), and the name of the persona for each of the ten new animals (pet-voice.js). The names the app itself has used (these and «وفرة»,
   the default before 1.10.0) are not names she typed, so they always show as the default of the character and gender she has now; any other name she typed stays exactly as typed. */
var PET_OWN = ['فيّاض', 'فيّاضة', 'وفرة'].concat(PET.vnames ? PET.vnames() : []);
function petDef(ch) { return PET.vhas && PET.vhas(ch) ? PET.vname(ch, petG()) : petT('فيّاضة', 'فيّاض'); }
/* the nine looks (pet-loop.js, pet-looks.js and pet-looks2.js list the ones that are installed in PET.LOOKS, as [letter, name]): l cartoon (كرتون), p pixels (بكسل), d soft (حرير),
   g gems (فصوص), s sticker (ملصق), t stitch (تطريز), w weave (سدو), m mosaic (فسيفساء), n glow (وهج). The gems, sticker, stitch, weave and mosaic are drawn from the pixel sprite, so they
   need one for the character; the cartoon has its own drawing and only the thirteen characters of the design (PET.loopHas) have it.
   The class names size the box: px and gm are the 32 by 32 sprites, prf adds the frame of the stitch, weave and mosaic, sk and nw are the soft drawing, lp the cartoon panel. */
var PET_CLS = { l: ' lp', p: ' px', g: ' gm', s: ' sk', t: ' gm prf', w: ' gm prf', m: ' gm prf', n: ' nw' };
function petCls(st) { return PET_CLS[st] || ''; }
function petPx(ch) { return !!(PET.pix && PET.pxHas && PET.pxHas(ch)); }
function petLooks() { return PET.LOOKS || [['p', 'بكسل'], ['d', 'حرير']]; }
/* can this character be drawn in this look (and is the look installed at all) */
function petCan(st, ch) {
  var l = petLooks(), i, ok = false; for (i = 0; i < l.length; i++) if (l[i][0] === st) ok = true;
  if (!ok) return false;
  return PET.canLook ? PET.canLook(st, ch) : (st === 'd' || (st === 'p' && petPx(ch)));
}
/* is this letter one of the looks that are installed */
function petKnown(st) { var l = petLooks(), i; for (i = 0; i < l.length; i++) if (l[i][0] === st) return true; return false; }
/* the look that is shown for a character: the stored one when the character can be drawn in it, else the newest default (the cartoon) for the characters that have it, else pixels
   (soft when the character has no pixels). A stored p without v is the look every earlier version started with, not a choice she made, so it shows as the cartoon where there is one. */
function petShown(st, ch, v) {
  if (typeof st === 'string' && petCan(st, ch) && !(st === 'p' && !v && petCan('l', ch))) return st;
  return petCan('l', ch) ? 'l' : (petCan('p', ch) ? 'p' : 'd');
}
/* her choices, always complete and valid (damaged or missing values fall back to the defaults); v is 1 once she has picked a look herself */
function petNorm(p) {
  p = (p && typeof p === 'object') ? p : {};
  var ch = (typeof p.ch === 'string' && PET.has(p.ch)) ? p.ch : 'camel';
  var name = (typeof p.name === 'string' ? p.name : '').replace(/\s+/g, ' ').trim().slice(0, 14);
  if (!name || PET_OWN.indexOf(name) >= 0) name = petDef(ch);
  var v = p.v === 1 ? 1 : 0;
  return { on: p.on !== 0, name: name, three: p.three === 1, ch: ch, st: petShown(p.st, ch, v), v: v };
}
function petCfg() { return petNorm(typeof D === 'object' && D ? D.pet : null); }
/* the gender she chose in settings: 'f' (the default) or 'm'; petT picks the wording */
function petG() { try { return typeof D === 'object' && D && D.gen === 'm' ? 'm' : 'f'; } catch (e) { return 'f'; } }
function petT(f, m) { return petG() === 'm' ? m : f; }
/* what is stored for the look is her last choice (or the old default she never changed), not what is shown for the character in front of her: a look that one character cannot be drawn in
   must not be forgotten by looking at that character */
function petSave(patch) {
  var c = petCfg(), old = (typeof D === 'object' && D && D.pet && typeof D.pet === 'object') ? D.pet : {};
  var p = { on: c.on ? 1 : 0, name: c.name, three: c.three ? 1 : 0, ch: c.ch, st: typeof old.st === 'string' ? old.st : c.st, v: c.v };
  for (var k in patch) p[k] = patch[k];
  if (patch && typeof patch.st === 'string') p.v = 1;
  var n = petNorm(p);
  D.pet = { on: n.on ? 1 : 0, name: n.name, three: n.three ? 1 : 0, ch: n.ch, st: petKnown(p.st) ? p.st : n.st };
  if (n.v) D.pet.v = 1;
  save();
}
/* the identity (نجدي / جنوبي / مزيج) only colours the trims; identity.js may not be there */
function petPat() { try { return window.IDN && IDN.pat ? IDN.pat() : 'm'; } catch (e) { return 'm'; } }
function petArt(n, c, o) {
  o = o || {};
  var opt = { ch: c.ch, uid: o.uid, stage: o.stage, lite: o.lite, pat: petPat() };
  return PET.paint ? PET.paint(c.st, n, opt) : (c.st === 'p' && petPx(c.ch) ? PET.pix(n, opt) : PET.svg(n, opt));
}
/* what she says: the character's own voice when it has one (pet-voice.js), the shared lines otherwise */
function petLine(ch, n, k, g) { return PET.vline ? PET.vline(ch, n, k, g) : PET.line(n, k, g); }
/* the pay of the live pay period and its length in days (the base salary and 30 days when the page is showing another period) */
function petInc() {
  try {
    if (inPeriod(D.cur, M) && msal(M) > 0) { var pe = pend(D.cur, M); return { inc: msal(M), days: Math.max(1, Math.round((sod(pe[1]) - sod(pe[0])) / DAY) + 1), live: true }; }
    var b = +S.s; return { inc: b > 0 ? b : 0, days: 30, live: false };
  } catch (e) { return { inc: 0, days: 30, live: false }; }
}
/* the same arithmetic as liveCards(): money still free after the unpaid commitments and savings, the days left in this pay period, and the pay and length of the period */
function petCtx(t, rem) {
  if (!inPeriod(D.cur, M) || !(msal(M) > 0)) return null;
  var res = t.r.filter(isReserved).reduce(function (q, o) { return q + o.a; }, 0);
  var e = pend(D.cur, M)[1], today = sod(new Date()), pi = petInc();
  return { free: rem - res, left: Math.max(1, Math.round((sod(e) - today) / DAY) + 1), inc: pi.inc, days: pi.days };
}
function petK() { return Math.floor(Date.now() / DAY) + petTaps; }   // a different line each day, and a new one on every tap

function petCard(t, rem) {
  try {
    var c = petCfg(); if (!c.on) return '';
    var x = petCtx(t, rem); if (!x) return '';
    var m = PET.mood({ free: x.free, left: x.left, inc: x.inc, days: x.days }); if (!m) return '';
    var g = petG(), n = c.three ? PET.to3(m.n) : m.n, idx = c.three ? PET.THREE.indexOf(n) : n, cnt = c.three ? 3 : PET.COUNT, bars = '';
    for (var i = 1; i <= cnt; i++) bars += '<i' + (i === idx ? ' class="on"' : '') + '></i>';
    var al = x.free < 0 ? 'ينقصك ' + fm(-x.free) + ' ريال للالتزامات' : 'المسموح اليوم ' + fm(x.free / x.left) + ' ريال';
    var nm = esc(c.name);
    return '<div class="card pet' + petCls(c.st) + '" data-n="' + n + '" data-ch="' + c.ch + '">' +
      '<button type="button" class="pet-art" data-pet="1" aria-label="الضغط على ' + nm + ' ليسولف">' + petArt(n, c, { uid: 'c' }) + '</button>' +
      '<div class="pet-body"><div class="pet-hd"><b class="pet-nm">' + nm + '</b></div>' +
      '<p class="pet-say" aria-live="polite">' + esc(petLine(c.ch, n, petK(), g)) + '</p>' +
      '<div class="pet-bars" aria-hidden="true">' + bars + '</div><div class="pet-al">' + al + '</div></div></div>';
  } catch (e) { return ''; }
}

/* tap: a new line, a little squash and a tick (the squash is skipped by the Motion switch and by reduced motion through the CSS) */
function petPoke(b) {
  try {
    var card = b.closest ? b.closest('.pet') : null; if (!card) return;
    petTaps++;
    var n = +card.getAttribute('data-n') || 3, say = card.querySelector('.pet-say');
    if (say) say.textContent = petLine(card.getAttribute('data-ch') || 'camel', n, petK(), petG());
    var sv = b.querySelector('svg');
    if (sv) { sv.classList.remove('pt-poke'); void sv.getBoundingClientRect(); sv.classList.add('pt-poke'); }
    try { NAT.haptic(0); } catch (e) { }
  } catch (e) { }
}

/* the table people read: what the daily allowance has to be, as a percent of the daily pay, for each mood (with the money that is for the pay of this period) */
function petBandsHtml(c) {
  var pi = petInc(), b = PET.bands(pi.inc, pi.days), g = petG(), has = pi.inc > 0;
  var mo = function (v) { return fm(Math.round(v)); };
  var row = function (nm, a, t) { return '<div class="ln"><span>' + nm + '</span><b>' + a + (has && t ? '<small class="mut" style="display:block;font-weight:400">' + t + '</small>' : '') + '</b></div>'; };
  var rows = [], i, x;
  if (c.three) {
    x = b[6];
    rows = [row(PET.name(3, true, g), x.pFrom + '% فأكثر', 'من ' + mo(x.from) + ' ريال في اليوم'), row(PET.name(9, true, g), 'أقل من ' + x.pFrom + '%', 'أقل من ' + mo(x.from) + ' ريال في اليوم'), row(PET.name(11, true, g), 'الالتزامات أكبر من المتبقي', '')];
  } else {
    for (i = 1; i <= 12; i++) {
      x = b[i];
      if (i === 1) rows.push(row(PET.name(i, false, g), x.pFrom + '% فأكثر', 'من ' + mo(x.from) + ' ريال في اليوم'));
      else if (i < 9) rows.push(row(PET.name(i, false, g), 'من ' + x.pFrom + '% إلى ' + x.pTo + '%', 'من ' + mo(x.from) + ' إلى ' + mo(x.to) + ' ريال في اليوم'));
      else if (i === 9) rows.push(row(PET.name(i, false, g), 'أقل من ' + x.pTo + '%', 'أقل من ' + mo(x.to) + ' ريال في اليوم'));
      else if (i === 10) rows.push(row(PET.name(i, false, g), 'ينقصك أقل من ' + x.pTo + '% من راتبك', 'أقل من ' + mo(x.to) + ' ريال'));
      else if (i === 11) rows.push(row(PET.name(i, false, g), 'ينقصك من ' + x.pFrom + '% إلى ' + x.pTo + '% من راتبك', 'من ' + mo(x.from) + ' إلى ' + mo(x.to) + ' ريال'));
      else rows.push(row(PET.name(i, false, g), 'ينقصك ' + x.pFrom + '% فأكثر من راتبك', 'من ' + mo(x.from) + ' ريال فأكثر'));
    }
  }
  return rows.join('');
}

/* ---------- the picker: a big preview (tap it to see her eight moods), the categories, the characters, and the look (soft or pixels) ---------- */
var PET_REG = { n: 'نجد', j: 'جيزان', s: 'الجنوب', h: 'الطائف' }, PET_CATS = [['all', 'الكل'], ['animal', 'حيوانات'], ['flower', 'ورد'], ['plant', 'نباتات']];
function petChars() {
  var l = PET.chars(), pref = '';
  try { pref = window.IDN && IDN.pref ? IDN.pref() : ''; } catch (e) { }
  /* her identity decides who comes first (Najdi: Najd first; Jazani: Jazan first, then the rest of the south; both: the original order) */
  return pref ? l.map(function (c, i) { return { c: c, k: (c.reg === pref ? 0 : (pref === 'j' && c.reg === 's') ? 1 : 2) * 100 + i }; }).sort(function (a, b) { return a.k - b.k; }).map(function (o) { return o.c; }) : l;
}
function petCurName(c) { var l = PET.chars(); for (var i = 0; i < l.length; i++) if (l[i].id === c.ch) return l[i].name; return ''; }
function petPickHtml() {
  var c = petCfg(), n = petPv || 3, chars = petChars(), h = '';
  var g = petG(), vh = PET.vhas && PET.vhas(c.ch);
  h += '<div class="pet-prev' + petCls(c.st) + '"><button type="button" id="ptpv" title="' + petT('تغيير حالتها بالضغط', 'تغيير حالته بالضغط') + '" aria-label="' + petT('معاينة مزاجها، والضغط يغيّر الحالة', 'معاينة مزاجه، والضغط يغيّر الحالة') + '">' + petArt(n, c, { uid: 'v' }) + '</button>' +
    '<p><b id="ptpvn">' + esc(c.name) + '</b>' + (vh ? '<span class="pet-tr" id="ptpvt">' + esc(PET.vtrait(c.ch, g)) + '</span>' : '') + '<q id="ptpvq" aria-live="polite">' + esc(petLine(c.ch, n, petK(), g)) + '</q></p></div>';
  h += '<div class="pet-chips" role="group" aria-label="التصنيف">' + PET_CATS.map(function (k) { return '<button type="button" data-cat="' + k[0] + '" aria-pressed="' + (petCat === k[0]) + '">' + k[1] + '</button>'; }).join('') + '</div>';
  h += '<div class="pet-grid" id="ptgrid">' + chars.filter(function (x) { return petCat === 'all' || x.cat === petCat; }).map(function (x) {
    var sel = x.id === c.ch, vh = PET.vhas && PET.vhas(x.id), pn = vh ? PET.vname(x.id, g) : '', ts = petShown(c.st, x.id, 1);   // a character that cannot be drawn in her look shows as it will once she picks it
    return '<button type="button" class="pet-tile" data-ch="' + x.id + '" aria-pressed="' + sel + '" aria-label="' + (vh ? pn + '، ' + x.name : x.name) + (PET_REG[x.reg] ? ' من ' + PET_REG[x.reg] : '') + '"><span class="pa' + petCls(ts) + '">' + petArt(3, { ch: x.id, st: ts }, { uid: 't' + x.id, lite: true }) + '</span><b>' + (vh ? pn : x.name) + '</b><i>' + (vh ? x.name : (PET_REG[x.reg] || '')) + '</i></button>';
  }).join('') + '</div>';
  var lk = petLooks().filter(function (k) { return petCan(k[0], c.ch); });
  /* nine buttons (a character with the cartoon) fill three rows of three; eight (one without it) fill two rows of four */
  h += '<span class="pet-lb" id="ptstl">الشكل</span><div class="pet-looks' + (lk.length === 9 ? ' c3' : '') + '" role="radiogroup" aria-labelledby="ptstl">' + lk.map(function (k) {
    return '<button type="button" class="pet-lk" role="radio" data-st="' + k[0] + '" aria-checked="' + (c.st === k[0]) + '"><span class="pa' + petCls(k[0]) + '">' + petArt(n, { ch: c.ch, st: k[0] }, { uid: 'l' + k[0] }) + '</span><b>' + k[1] + '</b></button>';
  }).join('') + '</div><p class="pet-lkd" id="ptlkd" aria-live="polite">' + esc(petLookDesc(c.st)) + '</p>';
  return h;
}
/* the line under the looks: the name of the chosen look and what it is like */
function petLookDesc(st) {
  var l = petLooks(), i; for (i = 0; i < l.length; i++) if (l[i][0] === st) return l[i][1] + (PET.LOOKD && PET.LOOKD[st] ? ': ' + PET.LOOKD[st] : '');
  return '';
}
/* redraw the little previews of the looks in the mood she is looking at (the big preview changed mood) */
function petLookArts() {
  var c = petCfg(), n = petPv || 3;
  Array.prototype.forEach.call(document.querySelectorAll('#ptpk .pet-lk'), function (b) { var pa = b.querySelector('.pa'); if (pa) pa.innerHTML = petArt(n, { ch: c.ch, st: b.getAttribute('data-st') }, { uid: 'l' + b.getAttribute('data-st') }); });
}
function petPickFill(focus) {
  try {
    var box = $('ptpk'); if (!box) return;
    box.innerHTML = petPickHtml();
    var cur = $('ptcur'); if (cur) cur.textContent = petCurName(petCfg());
    var ico = document.querySelector('.pet-hico'); if (ico) { var cc = petCfg(); ico.className = 'pet-hico' + petCls(cc.st); ico.innerHTML = petArt(4, cc, { stage: false, uid: 'h' }); }
    if (focus) { var e = box.querySelector(focus); if (e) e.focus(); }
  } catch (e) { }
}
function petPickWire() {
  var det = $('ptpick'); if (!det) return;
  det.addEventListener('toggle', function () { if (det.open) petPickFill(); });
  det.addEventListener('click', function (e) {
    try {
      var b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b || !det.contains(b)) return;
      if (b.id === 'ptpv') {
        petPv = (petPv || 3) % PET.COUNT + 1; petTaps++; var c = petCfg(), qb = $('ptpvq');
        b.innerHTML = petArt(petPv, c, { uid: 'v' }); if (qb) qb.textContent = petLine(c.ch, petPv, petK(), petG());
        petLookArts();
        try { NAT.haptic(0); } catch (x) { }
      } else if (b.dataset.cat) { petCat = b.dataset.cat; petPickFill('[data-cat="' + petCat + '"]'); }
      else if (b.dataset.ch) { petSave({ ch: b.dataset.ch }); petPickFill('[data-ch="' + b.dataset.ch + '"]'); }
      else if (b.dataset.st) { petSave({ st: b.dataset.st }); petPickFill('[data-st="' + b.dataset.st + '"]'); }
    } catch (x) { }
  });
}
/* the identity changed: redraw what shows the trims */
function petRefresh() { try { var det = $('ptpick'); if (det && det.open) petPickFill(); } catch (e) { } }

function petSettingsHtml() {
  try {
    var c = petCfg(), g = petG(), n3 = [PET.name(3, true, g), PET.name(9, true, g), PET.name(11, true, g)].join('، ');
    return '<h3 style="margin-top:14px"><span class="pet-hico' + petCls(c.st) + '" aria-hidden="true">' + petArt(4, c, { stage: false, uid: 'h' }) + '</span>' + petT('الرفيقة الصغيرة', 'الرفيق الصغير') + '</h3>' +
      '<div class="swr"><span><b id="ptl">' + petT('إظهار الرفيقة', 'إظهار الرفيق') + '</b><small class="mut">كارد صغير في صفحة الشهر يتغيّر ' + petT('مزاجها', 'مزاجه') + ' حسب المتبقي</small></span>' +
      '<button class="ink" id="pton" type="button" role="switch" aria-checked="' + c.on + '" aria-labelledby="ptl"><span class="ink-fill"></span><span class="ink-knob"></span></button></div>' +
      '<label for="ptn">' + petT('اسمها', 'اسمه') + '</label><input id="ptn" maxlength="14" value="' + esc(c.name) + '">' +
      '<details class="pet-pick" id="ptpick"><summary>الشخصية والشكل<span class="pet-cur" id="ptcur">' + esc(petCurName(c)) + '</span></summary><div class="pet-pk" id="ptpk"></div></details>' +
      '<label for="ptmode">عدد الحالات</label><select id="ptmode"><option value="12"' + (c.three ? '' : ' selected') + '>' + PET.COUNT + ' حالة</option><option value="3"' + (c.three ? ' selected' : '') + '>3 حالات: ' + n3 + '</option></select>' +
      '<p class="mut">' + petT('مزاجها', 'مزاجه') + ' يتغيّر حسب المسموح لك صرفه كل يوم بعد الالتزامات، كنسبة من راتبك اليومي (الراتب مقسوم على أيام الدورة). لو الالتزامات أكبر من المتبقي تدخل في دين، وكل ما كبر النقص نزلت درجة. هذا تقدير يخصّك وما هو رقم رسمي.</p>' +
      '<details class="pet-bands"><summary>' + petT('كيف يتحدد مزاجها؟', 'كيف يتحدد مزاجه؟') + '</summary><div id="ptb">' + petBandsHtml(c) + '</div></details>';
  } catch (e) { return ''; }
}
function petWireSettings() {
  try {
    var on = $('pton'); if (!on) return;
    on.onclick = function () { var was = petCfg().on; petSave({ on: was ? 0 : 1 }); render(); swPlay('pton', was); };
    var bands = function () { var b = $('ptb'); if (b) b.innerHTML = petBandsHtml(petCfg()); };
    $('ptn').onchange = function () { petSave({ name: this.value }); this.value = petCfg().name; };
    $('ptmode').onchange = function () { petSave({ three: this.value === '3' ? 1 : 0 }); bands(); };
    petPickWire();
  } catch (e) { }
}

function petInit() {
  if (document.getElementById('pet-css')) return;
  var s = document.createElement('style'); s.id = 'pet-css'; s.textContent = PET.css + (PET.pxcss || '') + (PET.lkcss || '') + PET_CARD_CSS;
  document.head.appendChild(s);
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest ? e.target.closest('[data-pet]') : null; if (b) petPoke(b); });
}
petInit();
