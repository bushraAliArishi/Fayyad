/* pet.js: the little companion on the Month page, her picker and her settings.
   Mood = what she may spend per day (after the commitments) against her own poverty line; the drawing is pet-art.js + pet-ch.js (soft 3D) or pet-px.js
   (pixels), the rule is pet-core.js. It reads the page's own globals at call time (D, M, S, save, fm, esc, inPeriod, pend, sod, DAY, msal, isW, render, swPlay)
   and never writes anything except D.pet = { on, name, line, three, ch, st }. Every entry point is wrapped so a mistake here can never break the Month page. */
var petTaps = 0, petCat = 'all', petPv = 0;

var PET_CARD_CSS =
  '.pet{display:flex;gap:12px;align-items:center;padding:12px;border-radius:22px}' +
  '.pet-art{flex:none;width:112px;height:112px;padding:0;border:0;background:none;border-radius:28px;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
  '.pet-art .pt{width:100%;height:100%;display:block}' +
  '.pet.px .pet-art{width:96px;height:96px;border-radius:12px}' +
  '.pet-art:focus-visible{outline:3px solid var(--ac);outline-offset:3px}' +
  '.pet-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}' +
  '.pet-hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap}' +
  ".pet-nm{font-family:'Readex Pro','IBM Plex Sans Arabic',Tahoma,sans-serif;font-size:17px;font-weight:700}" +
  '.pet-chip{padding:3px 10px;border-radius:999px;background:rgba(91,60,168,.14);color:var(--ac);font-size:13px;font-weight:700}' +
  '.pet-say{margin:0;padding:8px 12px;border-radius:16px;background:rgba(91,60,168,.09);color:var(--ink);font-size:14px;line-height:1.55}' +
  '.pet-bars{display:flex;gap:4px}.pet-bars i{flex:1;height:7px;border-radius:4px;background:var(--ln)}.pet-bars i.on{background:var(--ac)}' +
  '.pet-al{color:var(--mut);font-size:13px}' +
  '.pet-hico{display:inline-block;width:26px;height:26px;vertical-align:-7px;margin-inline-end:6px}.pet-hico.px{width:32px;height:32px;vertical-align:-10px}.pet-hico .pt{width:100%;height:100%;display:block}' +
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
  '.pet-prev>button:focus-visible,.pet-tile:focus-visible,.pet-chips button:focus-visible,.pet-seg button:focus-visible{outline:3px solid var(--ac);outline-offset:2px}' +
  '.pet-prev.px>button{width:96px;height:96px;border-radius:12px}.pet-prev .pt{width:100%;height:100%;display:block}' +
  '.pet-prev p{margin:0;color:var(--mut);font-size:13px;line-height:1.6}.pet-prev b{display:block;color:var(--ink);font-size:16px;margin-bottom:2px}' +
  '.pet-chips{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 10px}' +
  '.pet-chips button,.pet-seg button{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid var(--ln);background:var(--card);color:var(--ink);font:inherit;font-size:14px;cursor:pointer}' +
  '.pet-chips button[aria-pressed=true],.pet-seg button[aria-checked=true]{background:var(--ac);border-color:var(--ac);color:#fff;font-weight:700}' +
  '.pet-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}' +
  '.pet-tile{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 4px 10px;border-radius:18px;border:2px solid var(--ln);background:var(--bg);color:var(--ink);font:inherit;min-width:0;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
  '.pet-tile[aria-pressed=true]{border-color:var(--ac);background:var(--okb)}' +
  '.pet-tile .pa{width:76px;height:76px}.pet-tile .pa.px{width:64px;height:64px;margin:6px 0}.pet-tile .pa .pt{width:100%;height:100%;display:block}.pet-tile .pt *{animation:none!important}' +
  '.pet-tile b{font-size:14px}.pet-tile i{font-style:normal;font-size:12px;color:var(--mut);min-height:16px}' +
  '.pet-seg{display:flex;width:max-content;max-width:100%;border:1px solid var(--ln);border-radius:999px;overflow:hidden}' +
  '.pet-seg button{border:0;border-radius:0}' +
  '.pet-lb{display:block;margin:12px 0 6px;font-weight:700;font-size:14px}' +
  '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .pet-chips button[aria-pressed=true],:root:not([data-theme="light"]) .pet-seg button[aria-checked=true]{color:#1E1536}}' +
  ':root[data-theme="dark"] .pet-chips button[aria-pressed=true],:root[data-theme="dark"] .pet-seg button[aria-checked=true]{color:#1E1536}';

/* her choices, always complete and valid (damaged or missing values fall back to the defaults) */
function petNorm(p) {
  p = (p && typeof p === 'object') ? p : {};
  var line = Math.round(+p.line);
  if (!(line >= 5 && line <= 1000)) line = 50;
  var name = (typeof p.name === 'string' ? p.name : '').replace(/\s+/g, ' ').trim().slice(0, 14);
  var ch = (typeof p.ch === 'string' && PET.has(p.ch)) ? p.ch : 'camel';
  var st = (p.st !== 'd' && PET.pix && PET.pxHas && PET.pxHas(ch)) ? 'p' : 'd';   // pixels unless she chose the soft look
  return { on: p.on !== 0, name: name || 'وفرة', line: line, three: p.three === 1, ch: ch, st: st };
}
function petCfg() { return petNorm(typeof D === 'object' && D ? D.pet : null); }
function petSave(patch) {
  var c = petCfg(), p = { on: c.on ? 1 : 0, name: c.name, line: c.line, three: c.three ? 1 : 0, ch: c.ch, st: c.st };
  for (var k in patch) p[k] = patch[k];
  var n = petNorm(p);
  D.pet = { on: n.on ? 1 : 0, name: n.name, line: n.line, three: n.three ? 1 : 0, ch: n.ch, st: n.st };
  save();
}
/* the identity (نجدي / جنوبي / مزيج) only colours the trims; identity.js may not be there */
function petPat() { try { return window.IDN && IDN.pat ? IDN.pat() : 'm'; } catch (e) { return 'm'; } }
function petArt(n, c, o) {
  o = o || {};
  if (c.st === 'p' && PET.pix && PET.pxHas(c.ch)) return PET.pix(n, { ch: c.ch, uid: o.uid, stage: o.stage, pat: petPat() });
  return PET.svg(n, { ch: c.ch, uid: o.uid, stage: o.stage, pat: petPat() });
}
/* the same arithmetic as liveCards(): money still free after the unpaid commitments and savings, and the days left in this pay period */
function petCtx(t, rem) {
  if (!inPeriod(D.cur, M) || !(msal(M) > 0)) return null;
  var res = t.r.filter(function (o) { return !o.p && !isW(o) && o.a > 0 && (o.c == 0 || o.c == 2); }).reduce(function (q, o) { return q + o.a; }, 0);
  var e = pend(D.cur, M)[1], today = sod(new Date());
  return { free: rem - res, left: Math.max(1, Math.round((sod(e) - today) / DAY) + 1) };
}
function petK() { return Math.floor(Date.now() / 864e5) + petTaps; }   // a different line each day, and a new one on every tap

function petCard(t, rem) {
  try {
    var c = petCfg(); if (!c.on) return '';
    var x = petCtx(t, rem); if (!x) return '';
    var m = PET.mood({ free: x.free, left: x.left, line: c.line }); if (!m) return '';
    var n = c.three ? PET.to3(m.n) : m.n, idx = c.three ? PET.THREE.indexOf(n) : n, cnt = c.three ? 3 : 8, bars = '';
    for (var i = 1; i <= cnt; i++) bars += '<i' + (i === idx ? ' class="on"' : '') + '></i>';
    var al = x.free < 0 ? 'ينقصك ' + fm(-x.free) + ' ريال للالتزامات' : 'المسموح اليوم ' + fm(x.free / x.left) + ' ريال';
    var nm = esc(c.name);
    return '<div class="card pet' + (c.st === 'p' ? ' px' : '') + '" data-n="' + n + '">' +
      '<button type="button" class="pet-art" data-pet="1" aria-label="اضغطي على ' + nm + ' ليسولف">' + petArt(n, c, { uid: 'c' }) + '</button>' +
      '<div class="pet-body"><div class="pet-hd"><b class="pet-nm">' + nm + '</b><span class="pet-chip">' + PET.name(n, c.three) + '</span></div>' +
      '<p class="pet-say" aria-live="polite">' + esc(PET.line(n, petK())) + '</p>' +
      '<div class="pet-bars" aria-hidden="true">' + bars + '</div><div class="pet-al">' + al + '</div></div></div>';
  } catch (e) { return ''; }
}

/* tap: a new line, a little squash and a tick (the squash is skipped by the Motion switch and by reduced motion through the CSS) */
function petPoke(b) {
  try {
    var card = b.closest ? b.closest('.pet') : null; if (!card) return;
    petTaps++;
    var n = +card.getAttribute('data-n') || 3, say = card.querySelector('.pet-say');
    if (say) say.textContent = PET.line(n, petK());
    var sv = b.querySelector('svg');
    if (sv) { sv.classList.remove('pt-poke'); void sv.getBoundingClientRect(); sv.classList.add('pt-poke'); }
    try { NAT.haptic(0); } catch (e) { }
  } catch (e) { }
}

/* the table people read: what the daily allowance has to be for each mood, for her line */
function petBandsHtml(c) {
  var f = function (v) { return Math.round(v).toLocaleString('en-US'); }, b = PET.bands(c.line), rows;
  if (c.three) {
    var cut = b[4].from;
    rows = [[PET.NAMES3[1], f(cut) + ' ريال في اليوم فأكثر'], [PET.NAMES3[2], 'أقل من ' + f(cut) + ' ريال في اليوم'], [PET.NAMES3[3], 'الالتزامات أكبر من المتبقي']];
  } else {
    rows = [[PET.NAMES[1], f(b[1].from) + ' فأكثر'], [PET.NAMES[2], 'من ' + f(b[2].from) + ' إلى ' + f(b[2].to)], [PET.NAMES[3], 'من ' + f(b[3].from) + ' إلى ' + f(b[3].to)],
      [PET.NAMES[4], 'من ' + f(b[4].from) + ' إلى ' + f(b[4].to)], [PET.NAMES[5], 'من ' + f(b[5].from) + ' إلى ' + f(b[5].to)], [PET.NAMES[6], 'أقل من ' + f(b[6].to)],
      [PET.NAMES[7], 'ينقصك أقل من ' + f(b[7].debt[1]) + ' ريال'], [PET.NAMES[8], 'ينقصك ' + f(b[8].debt[0]) + ' ريال فأكثر']];
    rows = rows.map(function (r, i) { return i < 6 ? [r[0], r[1] + ' ريال في اليوم'] : r; });
  }
  return rows.map(function (r) { return '<div class="ln"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'; }).join('');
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
  h += '<div class="pet-prev' + (c.st === 'p' ? ' px' : '') + '"><button type="button" id="ptpv" aria-label="شوفي مزاجها: اضغطي لتتغير">' + petArt(n, c, { uid: 'v' }) + '</button>' +
    '<p><b id="ptpvn">' + PET.name(n, false) + '</b>اضغطي عليها وشوفي كيف تتغير حالتها من ثريّة إلى غرقانة.</p></div>';
  h += '<div class="pet-chips" role="group" aria-label="التصنيف">' + PET_CATS.map(function (k) { return '<button type="button" data-cat="' + k[0] + '" aria-pressed="' + (petCat === k[0]) + '">' + k[1] + '</button>'; }).join('') + '</div>';
  h += '<div class="pet-grid" id="ptgrid">' + chars.filter(function (x) { return petCat === 'all' || x.cat === petCat; }).map(function (x) {
    var sel = x.id === c.ch;
    return '<button type="button" class="pet-tile" data-ch="' + x.id + '" aria-pressed="' + sel + '" aria-label="' + x.name + (PET_REG[x.reg] ? ' من ' + PET_REG[x.reg] : '') + '"><span class="pa' + (c.st === 'p' ? ' px' : '') + '">' + petArt(3, { ch: x.id, st: c.st }, { uid: 't' + x.id }) + '</span><b>' + x.name + '</b><i>' + (PET_REG[x.reg] || '') + '</i></button>';
  }).join('') + '</div>';
  var px = PET.pix && PET.pxHas && PET.pxHas(c.ch);
  h += '<span class="pet-lb" id="ptstl">الشكل</span><div class="pet-seg" role="radiogroup" aria-labelledby="ptstl">' +
    (px ? '<button type="button" role="radio" data-st="p" aria-checked="' + (c.st === 'p') + '">بكسل</button>' : '') + '<button type="button" role="radio" data-st="d" aria-checked="' + (c.st === 'd') + '">ناعم</button></div>';
  return h;
}
function petPickFill(focus) {
  try {
    var box = $('ptpk'); if (!box) return;
    box.innerHTML = petPickHtml();
    var cur = $('ptcur'); if (cur) cur.textContent = petCurName(petCfg());
    var ico = document.querySelector('.pet-hico'); if (ico) { var cc = petCfg(); ico.className = 'pet-hico' + (cc.st === 'p' ? ' px' : ''); ico.innerHTML = petArt(4, cc, { stage: false, uid: 'h' }); }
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
        petPv = (petPv || 3) % 8 + 1; var c = petCfg(), nb = $('ptpvn');
        b.innerHTML = petArt(petPv, c, { uid: 'v' }); if (nb) nb.textContent = PET.name(petPv, false);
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
    var c = petCfg();
    return '<h3 style="margin-top:14px"><span class="pet-hico' + (c.st === 'p' ? ' px' : '') + '" aria-hidden="true">' + petArt(4, c, { stage: false, uid: 'h' }) + '</span>الرفيقة الصغيرة</h3>' +
      '<div class="swr"><span><b id="ptl">أظهري الرفيقة</b><small class="mut">كارد صغير في صفحة الشهر يتغيّر مزاجها حسب المتبقي</small></span>' +
      '<button class="ink" id="pton" type="button" role="switch" aria-checked="' + c.on + '" aria-labelledby="ptl"><span class="ink-fill"></span><span class="ink-knob"></span></button></div>' +
      '<label for="ptn">اسمها</label><input id="ptn" maxlength="14" value="' + esc(c.name) + '">' +
      '<details class="pet-pick" id="ptpick"><summary>الشخصية والشكل<span class="pet-cur" id="ptcur">' + esc(petCurName(c)) + '</span></summary><div class="pet-pk" id="ptpk"></div></details>' +
      '<label for="ptline">حدّ الفقر اليومي (ريال في اليوم)</label><input id="ptline" type="number" inputmode="numeric" min="5" max="1000" value="' + c.line + '">' +
      '<label for="ptmode">عدد الحالات</label><select id="ptmode"><option value="8"' + (c.three ? '' : ' selected') + '>8 حالات</option><option value="3"' + (c.three ? ' selected' : '') + '>3 حالات: مبسوطة، على خط الفقر، مديونة</option></select>' +
      '<p class="mut">حدّ الفقر هو أقل مبلغ تحتاجينه في اليوم للأساسيات. كل ما اقترب المسموح لك يوميًا منه تقلق رفيقتك، ولو دخلتِ في دين تغرق. هذا تقدير يخصّك وما هو رقم رسمي.</p>' +
      '<details class="pet-bands"><summary>كيف يتحدد مزاجها؟</summary><div id="ptb">' + petBandsHtml(c) + '</div></details>';
  } catch (e) { return ''; }
}
function petWireSettings() {
  try {
    var on = $('pton'); if (!on) return;
    on.onclick = function () { var was = petCfg().on; petSave({ on: was ? 0 : 1 }); render(); swPlay('pton', was); };
    var bands = function () { var b = $('ptb'); if (b) b.innerHTML = petBandsHtml(petCfg()); };
    $('ptn').onchange = function () { petSave({ name: this.value }); this.value = petCfg().name; };
    $('ptline').onchange = function () { var v = Math.round(+this.value); petSave({ line: v >= 5 && v <= 1000 ? v : 50 }); this.value = petCfg().line; bands(); };
    $('ptmode').onchange = function () { petSave({ three: this.value === '3' ? 1 : 0 }); bands(); };
    petPickWire();
  } catch (e) { }
}

function petInit() {
  if (document.getElementById('pet-css')) return;
  var s = document.createElement('style'); s.id = 'pet-css'; s.textContent = PET.css + (PET.pxcss || '') + PET_CARD_CSS;
  document.head.appendChild(s);
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest ? e.target.closest('[data-pet]') : null; if (b) petPoke(b); });
}
petInit();
