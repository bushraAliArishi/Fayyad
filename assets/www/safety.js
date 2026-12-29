/* safety.js: the rules for what comes into the page from outside (a backup file, a saved link). Loaded right after native.js; it needs nothing else.

   SAFE.link(u)         the address when it is an http or https link, otherwise '' (so a saved or imported value can never become a javascript: or data: link)
   SAFE.anchor(u, html) '<a href="..." target="_blank" rel="noopener noreferrer">' + html + '</a>' for a safe link, '' for anything else
                        (html is the page's own markup; the address is escaped here)
   SAFE.parseBackup(t)  { ok: true, state, cleaned } or { ok: false, why }. The text is parsed with the three keys that can change an object's
                        prototype left out, checked for the shape the page relies on (a wrong shape would stop the page from drawing, and the
                        restore screen with it), limited in size and depth, and its saved links are cleaned. A file that does not pass is never applied. */
(function (W) {
  'use strict';

  var MAX_CHARS = 5000000;        // the same limit as the phone applies when it reads the file
  var MAX_NODES = 1000000;
  var MAX_DEPTH = 14;
  var MAX_STRING = 200000;
  var MAX_LINK = 2000;
  var YEARS_MAX = 60;

  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function link(u) {
    u = String(u == null ? '' : u).trim();
    return u.length <= MAX_LINK && /^https?:\/\/[^\s]/i.test(u) && !/[\u0000-\u001f\u007f]/.test(u) ? u : '';
  }

  function escAttr(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function anchor(u, html) {
    var l = link(u);
    return l ? '<a href="' + escAttr(l) + '" target="_blank" rel="noopener noreferrer">' + html + '</a>' : '';
  }

  function no(why) { return { ok: false, why: why }; }

  /* the shape of one year: items (a list of objects), and twelve months that each have values (an object) and expenses (a list of lists) */
  function yearShapeOk(Y) {
    var i, m, k, x;
    if (!isObj(Y) || !Array.isArray(Y.items) || !isObj(Y.m)) return false;
    for (i = 0; i < Y.items.length; i++) if (!isObj(Y.items[i])) return false;
    for (m = 1; m <= 12; m++) {
      x = Y.m[m];
      if (!isObj(x) || !isObj(x.v) || !Array.isArray(x.x)) return false;
      for (k in x.v) if (own(x.v, k) && !Array.isArray(x.v[k])) return false;
      for (i = 0; i < x.x.length; i++) if (!Array.isArray(x.x[i])) return false;
    }
    return true;
  }

  var LISTS = ['goals', 'plans', 'wait', 'debts', 'wk', 'fxs'];   // each one a list of objects
  var NUMBERS = ['base', 'pay', 'ver'];

  function listOfObjects(v) {
    var i;
    if (!Array.isArray(v)) return false;
    for (i = 0; i < v.length; i++) if (!isObj(v[i])) return false;
    return true;
  }

  /* the optional blocks that the page reads without checking them first: the timelines of the fixed items, the events block, the salary split */
  function optionalBlocksOk(o) {
    var k;
    if (o.fxt != null) {
      if (!isObj(o.fxt)) return false;
      for (k in o.fxt) if (own(o.fxt, k) && !listOfObjects(o.fxt[k])) return false;
    }
    if (o.ev != null) {
      if (!isObj(o.ev)) return false;
      if (o.ev.f != null && !isObj(o.ev.f)) return false;
      if (o.ev.c != null && !listOfObjects(o.ev.c)) return false;
      if (o.ev.fx != null && !Array.isArray(o.ev.fx)) return false;
    }
    if (o.split != null && !(isObj(o.split) && Array.isArray(o.split.t) && o.split.t.length === 3 && o.split.t.every(isNum))) return false;
    return true;
  }

  function shapeOk(o) {
    var k, i, years;
    if (!isObj(o) || !isObj(o.yrs) || !(isNum(o.cur) || typeof o.cur === 'string')) return false;
    years = Object.keys(o.yrs);
    if (!years.length || years.length > YEARS_MAX) return false;
    for (i = 0; i < years.length; i++) if (!/^\d{4}$/.test(years[i]) || !yearShapeOk(o.yrs[years[i]])) return false;
    if (!own(o.yrs, String(o.cur))) return false;
    for (k = 0; k < LISTS.length; k++) if (o[LISTS[k]] != null && !listOfObjects(o[LISTS[k]])) return false;
    for (k = 0; k < NUMBERS.length; k++) if (o[NUMBERS[k]] != null && !isNum(o[NUMBERS[k]])) return false;
    return optionalBlocksOk(o);
  }

  /* '' when the whole tree is within the limits, otherwise the reason */
  function limitsWhy(o) {
    var nodes = 0, why = '';
    (function walk(v, depth) {
      var k;
      if (why) return;
      if (++nodes > MAX_NODES) { why = 'size'; return; }
      if (depth > MAX_DEPTH) { why = 'depth'; return; }
      if (typeof v === 'number') { if (!isFinite(v)) why = 'number'; return; }
      if (typeof v === 'string') { if (v.length > MAX_STRING) why = 'size'; return; }
      if (v && typeof v === 'object') for (k in v) if (own(v, k)) walk(v[k], depth + 1);
    })(o, 0);
    return why;
  }

  /* the saved links are the only values of the backup that the page turns into a link; anything that is not http(s) is dropped */
  function cleanLinks(o) {
    var n = 0, i, v;
    function one(rec, key) {
      if (!own(rec, key) || rec[key] === '' || rec[key] == null) return;
      v = link(rec[key]);
      if (v !== rec[key]) { n++; rec[key] = v; }
    }
    if (o.goals) for (i = 0; i < o.goals.length; i++) one(o.goals[i], 'u');
    if (o.wait) for (i = 0; i < o.wait.length; i++) one(o.wait[i], 'url');
    return n;
  }

  function parseBackup(text) {
    var o, why;
    if (typeof text !== 'string' || !text) return no('empty');
    if (text.length > MAX_CHARS) return no('size');
    try {
      o = JSON.parse(text, function (k, v) { return (k === '__proto__' || k === 'constructor' || k === 'prototype') ? undefined : v; });
    } catch (e) { return no('json'); }
    if (!shapeOk(o)) return no('shape');
    why = limitsWhy(o);
    if (why) return no(why);
    return { ok: true, state: o, cleaned: cleanLinks(o) };
  }

  W.SAFE = { link: link, anchor: anchor, parseBackup: parseBackup };
})(window);
