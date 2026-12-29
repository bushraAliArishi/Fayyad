/* games-channel-core.js (1.23.0): the rules of «المجرى», a small ship that flies through a winding channel (GAMEC.channel). No screen, no clock, no browser: only numbers, so that the node tests can play whole games.
   The channel scrolls by itself, faster and faster; the ship hangs in it at a fixed place across and is pulled down all the time. While the player holds (a finger, a key), it is pushed up instead. Touching a wall ends the game.
   The channel is a row of nodes (BN.SEG apart): at each one the middle of the channel moves a little (a walk with some memory, turned back at the borders) and the gap narrows as the distance grows; the wall between two nodes is a straight line.
   Pods (small gems) hang inside the channel here and there; one that the ship touches is taken once and is worth CH.PODPTS points. The score is the distance (one point for each CH.DPT units) and the pods.
   Time runs in fixed ticks of 1/60 s inside CH.step, so a game plays the same whatever the size of the steps it is given. s.ev lists what happened (pod, over); whoever reads it empties it. Three levels: CH.LEVELS. */
(function (W) {
  'use strict';
  var G = W.GAMEC;
  if (!G || typeof G.rng !== 'function') return;
  var STEP = 1 / 60;
  var CH = G.channel = {
    W: 128, H: 128, SHIPX: 32, HW: 3, HH: 1.5, SEG: 8, MARGIN: 6, START: 12, EXTRA: 16,
    GRAV: 150, UP: 210, VMAX: 55, PODR: 3, PODM: 7, PODGAP: 6, PODPTS: 5, DPT: 8,
    LEVELS: [
      { v0: 45, vmax: 80, ramp: 1.2, gap0: 64, gapMin: 48, far: 3000, curve: 1, smax: 2, keep: 0.9, pods: 0.16 },
      { v0: 55, vmax: 100, ramp: 1.6, gap0: 58, gapMin: 40, far: 3000, curve: 1.3, smax: 2.5, keep: 0.9, pods: 0.15 },
      { v0: 65, vmax: 120, ramp: 2, gap0: 52, gapMin: 34, far: 2800, curve: 1.6, smax: 3, keep: 0.9, pods: 0.14 }
    ]
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, f) { return a + (b - a) * f; }

  /* one more node at the right end; it always takes the same three random numbers, whatever it turns out to be (the first CH.START nodes are a straight start and use none of them) */
  function node(s) {
    var L = CH.LEVELS[s.level], r1 = s.rnd(), r2 = s.rnd(), r3 = s.rnd(), n = s.made, x = n * CH.SEG, last = s.nodes[s.nodes.length - 1], g, c, lo, hi, nd;
    if (n < CH.START) { g = L.gap0 + CH.EXTRA * (1 - n / CH.START); c = CH.H / 2; s.slope = 0; }
    else {
      g = lerp(L.gap0, L.gapMin, Math.min(1, x / L.far));
      s.slope = clamp(s.slope * L.keep + (r1 - 0.5) * 2 * L.curve, -L.smax, L.smax);
      c = last.c + s.slope;
      lo = CH.MARGIN + g / 2; hi = CH.H - CH.MARGIN - g / 2;
      if (c < lo) { c = lo; s.slope = Math.abs(s.slope); } else if (c > hi) { c = hi; s.slope = -Math.abs(s.slope); }
    }
    nd = { x: x, c: c, g: g, pod: null };
    if (n >= CH.START + 2 && r2 < L.pods && n - s.lastPod >= CH.PODGAP) { nd.pod = { y: c + (r3 - 0.5) * (g - 2 * CH.PODM), taken: false }; s.lastPod = n; }
    s.nodes.push(nd);
    s.made++;
  }
  function fill(s) { while (s.nodes[s.nodes.length - 1].x < s.dist + CH.W + CH.SEG) node(s); }

  CH.create = function (seed, level) {
    var lv = level === 0 || level === 2 ? level : 1, s = {
      seed: seed, level: lv, rnd: G.rng(seed), acc: 0, t: 0, v: CH.LEVELS[lv].v0, y: CH.H / 2, vy: 0, dist: 0, pods: 0, score: 0,
      nodes: [], made: 0, slope: 0, lastPod: -100, ev: [], over: false, got: null
    };
    node(s);
    fill(s);
    return s;
  };

  /* the top and the bottom of the channel at a place x of the world (the walls are straight between two nodes) */
  CH.edges = function (s, x) {
    var n = s.nodes, i = Math.floor((x - n[0].x) / CH.SEG), a, b, f;
    if (i < 0) i = 0;
    if (i > n.length - 2) i = n.length - 2;
    a = n[i]; b = n[i + 1];
    f = clamp((x - a.x) / CH.SEG, 0, 1);
    return { top: lerp(a.c - a.g / 2, b.c - b.g / 2, f), bot: lerp(a.c + a.g / 2, b.c + b.g / 2, f) };
  };

  /* does the ship touch a wall? (the highest top and the lowest bottom under the ship: at its two ends and at every node between them) */
  function blocked(s) {
    var x0 = s.dist + CH.SHIPX - CH.HW, x1 = x0 + 2 * CH.HW, e = CH.edges(s, x0), top = e.top, bot = e.bot, i, nd;
    e = CH.edges(s, x1);
    if (e.top > top) top = e.top;
    if (e.bot < bot) bot = e.bot;
    for (i = 0; i < s.nodes.length; i++) {
      nd = s.nodes[i];
      if (nd.x > x0 && nd.x < x1) { if (nd.c - nd.g / 2 > top) top = nd.c - nd.g / 2; if (nd.c + nd.g / 2 < bot) bot = nd.c + nd.g / 2; }
    }
    return s.y - CH.HH < top || s.y + CH.HH > bot;
  }

  function tick(s, h, inp) {
    var L = CH.LEVELS[s.level], i, nd, sx;
    s.t += h;
    s.v = Math.min(L.vmax, L.v0 + L.ramp * s.t);
    s.vy = clamp(s.vy + (inp && inp.hold ? -CH.UP : CH.GRAV) * h, -CH.VMAX, CH.VMAX);
    s.y += s.vy * h;
    s.dist += s.v * h;
    sx = s.dist + CH.SHIPX;
    fill(s);
    while (s.nodes.length > 2 && s.nodes[1].x <= s.dist) s.nodes.shift();
    for (i = 0; i < s.nodes.length; i++) {
      nd = s.nodes[i];
      if (nd.pod && !nd.pod.taken && Math.abs(nd.x - sx) <= CH.HW + CH.PODR && Math.abs(nd.pod.y - s.y) <= CH.HH + CH.PODR) {
        nd.pod.taken = true; s.pods++; s.got = { x: nd.x, y: nd.pod.y }; s.ev.push('pod');
      }
    }
    s.score = Math.floor(s.dist / CH.DPT) + CH.PODPTS * s.pods;
    if (blocked(s)) { s.over = true; s.ev.push('over'); }
  }

  /* inp: { hold: true while the ship is pushed up } */
  CH.step = function (s, dt, inp) {
    if (s.over || typeof dt !== 'number' || !(dt > 0)) return;
    if (dt > 1) dt = 1;
    s.acc += dt;
    while (s.acc >= STEP - 1e-9 && !s.over) { s.acc -= STEP; tick(s, STEP, inp); }
  };

  CH.result = function (s) { return s.over ? 'over' : ''; };
  CH.score = function (s) { return s.score; };
})(typeof window !== 'undefined' ? window : this);
