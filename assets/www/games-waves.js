/* games-waves.js (1.23.0): «الموجات», the wave shooter, on the shared screen of games-host.js (plain look). The rules are in games-waves-core.js (GAMEC.waves).
   A field of 128 x 176 chunky pixels on a canvas: your ship at the bottom fires by itself, shapes come down in waves, and every 5th wave is a boss with a bar of health.
   Touch: a finger dragging on the field moves the ship without a jump (it goes as far as the finger goes); the strip under the field moves it to the spot you touch and the two arrow
   buttons move it while held. Keys: the arrows (or A and D). Three levels; the highest score is kept, per level. Sparks, the scrolling stars and the blinking of the ship are left out
   while the app's motion is off.
   Reads and changes nothing of the budget; keeps only D.gm.b.waves0..2 (highest score) and wavesl (the last choice) through GAMES.kit. */
(function (W) {
  'use strict';
  var G = W.GAMES, C = W.GAMEC, DC = W.document;
  if (!G || !G.host || !G.host.cv || !G.kit || !C || !C.waves || !DC) return;
  var WV = C.waves, K = G.kit, CV = G.host.cv;

  var LV = ['سهل', 'متوسط', 'صعب'];
  var COL = { field: '#181C24', star: '#2E3544', you: '#4DD0E1', white: '#E8EAF0', shot: '#E8EAF0', eshot: '#FF8A80', amber: '#FFB74D', green: '#7BE0A1', red: '#FF8A80', blue: '#7FB2FF', grey: '#7A8499', dark: '#0E1218', line: '#262C38' };
  var TONES = {
    kill: [[620, 0.03]], hurt: [[240, 0.02]], hit: [[220, 0.1], [165, 0.14]], pick: [[523, 0.05], [784, 0.08]],
    wave: [[392, 0.06], [523, 0.08]], boss: [[131, 0.18], [98, 0.24]], clear: [[523, 0.06], [659, 0.06], [784, 0.1]], bosskill: [[392, 0.08], [523, 0.08], [784, 0.08], [1047, 0.16]],
    over: [[330, 0.14], [262, 0.14], [196, 0.16], [147, 0.3]], rec: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.14]]
  };
  var SPRITES = {
    ship: { rows: ['....c....', '...ccc...', '..ccwcc..', '.ccccccc.', 'ccccccccc', 'c..ccc..c'], pal: { c: '#4DD0E1', w: '#E8EAF0' } },
    drifter: { rows: ['..g.g..', '.ggggg.', 'ggdgdgg', 'ggggggg', '.ggggg.', '..g.g..', '.g...g.'], pal: { g: '#7BE0A1', d: '#0E1218' } },
    diver: { rows: ['rrrrrrr', '.rrrrr.', '.rdrdr.', '..rrr..', '..rrr..', '...r...', '...r...'], pal: { r: '#FF8A80', d: '#0E1218' } },
    shield: { rows: ['.fffffff.', 'fbbbbbbbf', 'fbbdbdbbf', 'fbbbbbbbf', 'fbbbbbbbf', 'fbbdddbbf', '.fbbbbbf.', '..fffff..'], pal: { f: '#7A8499', b: '#7FB2FF', d: '#0E1218' } },
    boss: { rows: ['.....aaaaaaaaaaaaaa.....', '...aaaaaaaaaaaaaaaaaa...', '.aaaaaaaaaaaaaaaaaaaaaa.', 'aaaadddaaaaaaaaaadddaaaa', 'aaaadddaaaaaaaaaadddaaaa', 'aaaaaaaaaaaaaaaaaaaaaaaa', 'aaaaaaaadddddddaaaaaaaaa', '.aaaaaaaaaaaaaaaaaaaaaa.', '..aaaa..aaaaaaaa..aaaa..', '..aa....aaaaaaaa....aa..', '........aaaaaaaa........', '.........aaaaaa.........'], pal: { a: '#FFB74D', d: '#0E1218' } },
    pick: { rows: ['ggggggg', 'gdddddg', 'gdgdgdg', 'gdgdgdg', 'gdgdgdg', 'gdddddg', 'ggggggg'], pal: { g: '#7BE0A1', d: '#0E1218' } }
  };

  function bestKey(l) { return 'waves' + l; }
  function topLevel(g) { var l; for (l = 2; l >= 0; l--) if (g.b[bestKey(l)]) return l; return -1; }

  function preview() {
    var s = '<rect width="64" height="48" fill="' + COL.field + '"/>', i;
    for (i = 0; i < 9; i++) s += '<rect x="' + ((i * 23) % 61 + 1) + '" y="' + ((i * 17) % 40 + 1) + '" width="1" height="1" fill="' + COL.star + '"/>';
    s += '<rect x="14" y="6" width="7" height="7" fill="' + COL.green + '"/><rect x="29" y="4" width="7" height="7" fill="' + COL.red + '"/><rect x="43" y="8" width="9" height="8" fill="' + COL.blue + '"/>' +
      '<rect x="31" y="14" width="2" height="4" fill="' + COL.eshot + '"/><rect x="31" y="22" width="2" height="4" fill="' + COL.shot + '"/><rect x="31" y="30" width="2" height="4" fill="' + COL.shot + '"/>' +
      '<rect x="31" y="35" width="2" height="3" fill="' + COL.you + '"/><rect x="29" y="38" width="6" height="3" fill="' + COL.you + '"/><rect x="26" y="41" width="12" height="3" fill="' + COL.you + '"/>';
    return K.svgBox(64, 48, s, 'gm-svg');
  }

  function field() { return '<canvas class="gmv-cv" aria-hidden="true"></canvas>'; }
  function controls() {
    return '<button type="button" class="gmv-k gmv-hl" data-gmv-a="mv" data-gmv-h="-1" aria-label="يسار">' + K.svg(K.PATH.l, 30) + '</button>' +
      '<div class="gmv-strip" aria-hidden="true"><i class="gmv-thumb gmd-th"></i></div>' +
      '<button type="button" class="gmv-k gmv-hr" data-gmv-a="mv" data-gmv-h="1" aria-label="يمين">' + K.svg(K.PATH.r, 30) + '</button>';
  }
  function hud() { return [{ k: 's', label: 'النقاط' }, { k: 'w', label: 'الموجة' }, { k: 'l', label: 'الأرواح' }]; }

  /* the stars of the field: fixed places (no random), three speeds */
  var STARS = (function () {
    var out = [], i, a = 7;
    for (i = 0; i < 26; i++) { a = (a * 73 + 41) % 997; out.push({ x: a % WV.W, y: (a * 7) % WV.H, v: 5 + (i % 3) * 7, c: i % 3 === 2 ? '#3A4254' : COL.star }); }
    return out;
  })();

  function make(h, sel, seed) {
    var cv = h.stg.querySelector('.gmv-cv'), level = sel.level === 0 || sel.level === 2 ? sel.level : 1, s = WV.create(seed, level), c = CV.make(h, cv, WV.W, WV.H, COL.field);
    var best0 = h.best(bestKey(level)), t = 0, endIn = 0, banner = null, spr = {}, k, sl;
    for (k in SPRITES) if (SPRITES.hasOwnProperty(k)) spr[k] = c.sprite(SPRITES[k].rows, SPRITES[k].pal);
    sl = CV.slide(h, c, { get: function () { return s.ship.x + s.ship.w / 2; }, nudge: function (d) { s.ship.x = CV.clamp(s.ship.x + d * 8, 0, WV.W - s.ship.w); } });

    function showHud() { h.setHud('s', s.score, true); h.setHud('w', s.wave); h.setHud('l', s.lives); }
    function paint() {
      var g = c.g, i, f, b, p, boss = null, blink;
      if (!g) return;
      c.clear();
      for (i = 0; i < STARS.length; i++) c.rect(STARS[i].x, h.rm() ? STARS[i].y : (STARS[i].y + t * STARS[i].v) % WV.H, 1, 1, STARS[i].c);
      for (i = 0; i < s.picks.length; i++) { p = s.picks[i]; c.draw(spr.pick, p.x, p.y); }
      for (i = 0; i < s.foes.length; i++) {
        f = s.foes[i];
        c.draw(spr[f.k], f.x, f.y);
        if (f.flash > 0) c.rect(f.x, f.y, f.w, f.h, '#FFFFFF', 0.55);
        if (f.k === 'shield') for (b = 0; b < f.hp; b++) c.rect(f.x + 1 + b * 3, f.y - 3, 2, 1, COL.white);
        if (f.k === 'boss') boss = f;
      }
      for (i = 0; i < s.shots.length; i++) c.rect(s.shots[i].x, s.shots[i].y, 2, 4, COL.shot);
      for (i = 0; i < s.eshots.length; i++) c.rect(s.eshots[i].x, s.eshots[i].y, 2, 4, COL.eshot);
      if (!s.over) {
        blink = s.ship.inv > 0 ? (h.rm() ? 0.5 : (Math.floor(s.ship.inv * 10) % 2 ? 0.25 : 1)) : 1;
        c.draw(spr.ship, s.ship.x, s.ship.y, blink);
        if (s.ship.dbl > 0) { c.rect(s.ship.x - 1, s.ship.y + 4, 1, 2, COL.green); c.rect(s.ship.x + s.ship.w, s.ship.y + 4, 1, 2, COL.green); }
      }
      if (boss) { c.rect(14, 2, 100, 3, COL.line); c.rect(14, 2, Math.max(1, Math.round(100 * boss.hp / boss.max)), 3, COL.amber); }
      c.paintFx();
      if (banner) {
        i = c.numW(banner.n, 4); p = banner.boss ? COL.amber : COL.you;
        c.num(banner.n, Math.round((WV.W - i) / 2), 70, p, 4, Math.min(1, banner.t * 2));
        if (banner.boss) { c.rect(40, 62, 48, 2, COL.amber, Math.min(1, banner.t * 2)); c.rect(40, 94, 48, 2, COL.amber, Math.min(1, banner.t * 2)); }
      }
      sl.thumb(s.ship.x + s.ship.w / 2);
    }

    function events(gone) {
      var ev = s.ev.splice(0, s.ev.length), i, f, tone = '', rank = ['hurt', 'kill', 'pick', 'clear', 'wave', 'boss', 'bosskill', 'hit', 'over'], r;
      for (i = 0; i < ev.length; i++) {
        r = rank.indexOf(ev[i]);
        if (r >= 0 && (tone === '' || r > rank.indexOf(tone))) tone = ev[i];
        if (ev[i] === 'wave') banner = { n: s.wave, boss: false, t: 1.3 };
        if (ev[i] === 'boss' && banner) banner.boss = true;
        if (ev[i] === 'hit') c.burst(s.ship.x + s.ship.w / 2, s.ship.y + 3, 14, COL.you, 60, 0.6);
      }
      for (i = 0; i < gone.length; i++) {
        f = gone[i];
        if (f.y >= WV.H) continue;
        c.burst(f.x + f.w / 2, f.y + f.h / 2, f.k === 'boss' ? 36 : 8, f.k === 'drifter' ? COL.green : f.k === 'diver' ? COL.red : f.k === 'shield' ? COL.blue : COL.amber, f.k === 'boss' ? 90 : 50, f.k === 'boss' ? 0.9 : 0.4);
      }
      if (tone) h.tone(TONES[tone]);
      if (s.over && !endIn) endIn = h.rm() ? 0.3 : 0.9;
    }
    function done() {
      var rec = s.score > 0 && h.setBest(bestKey(level), s.score);
      paint(); showHud();
      h.tone(rec ? TONES.rec : TONES.over);
      h.finish({ title: 'انتهت اللعبة', rows: [['النقاط', s.score], ['الموجة', s.wave], ['الأفضل', Math.max(best0, s.score)]], note: rec ? 'رقم قياسي جديد' : '', say: 'انتهت اللعبة. النقاط ' + s.score + '، الموجة ' + s.wave + (rec ? '. رقم قياسي جديد' : '') });
    }
    function update(dt) {
      var before, gone = [], i;
      t += dt;
      if (endIn > 0) { endIn -= dt; c.fx(dt); if (endIn <= 0) { done(); return; } return; }
      before = s.foes.slice();
      WV.step(s, dt, { aim: sl.aim(), dir: sl.dir() });
      for (i = 0; i < before.length; i++) if (s.foes.indexOf(before[i]) < 0) gone.push(before[i]);
      events(gone);
      c.fx(dt); showHud();
      if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    }
    function fit() { c.fit(); }

    showHud();
    return {
      update: update, paint: paint, fit: fit, pointer: sl.pointer, key: sl.key, act: sl.act,
      stop: function () { sl.stop(); }, state: function () { return s; }
    };
  }

  G.host.add({
    id: 'waves', name: 'الموجات',
    blurb: 'مركبة صغيرة تطلق النار وحدها، وموجات من الأشكال تنزل من الأعلى. الابتعاد عن الطلقات وإسقاط الأشكال يجمعان النقاط، وكل خمس موجات يظهر زعيم له شريط صحة.',
    preview: preview,
    bestText: function (g) { var l = topLevel(g); return l < 0 ? 'لم تُلعب بعد' : 'أعلى نقاط ' + g.b[bestKey(l)] + ' · ' + LV[l]; },
    score: function (g) { var l = topLevel(g); return l < 0 ? 0 : g.b[bestKey(l)]; },
    sum: function (g) { var l = topLevel(g); return 'الموجات ' + (l < 0 ? 0 : g.b[bestKey(l)]); },
    ready: {
      title: 'الموجات جاهزة',
      how: 'السحب على الشاشة أو الأزرار أو مفاتيح الأسهم يحرّك المركبة، وهي تطلق النار وحدها. كل شكل تصيبه الطلقات يسقط، ويظهر زعيم كل خمس موجات. المربع الأخضر الذي ينزل يمنح طلقة مزدوجة.',
      picks: [{ k: 'level', pref: 'wavesl', label: 'المستوى', def: 1, opts: [{ v: 0, t: LV[0] }, { v: 1, t: LV[1] }, { v: 2, t: LV[2] }] }]
    },
    hud: hud, field: field, controls: controls, make: make
  });
})(typeof window !== 'undefined' ? window : this);
