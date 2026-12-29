/* tests/games-kit.js (1.23.0): what the tests of the game rules share (not a test itself; node tests/games-<name>.test.js uses it).
   suite(file, key): loads assets/www/games-core.js and the rules file next to it into a fresh sandbox, counts the checks, runs a battery on the real file and then on a copy with one
   deliberate breakage at a time (every breakage must be noticed), and checks the file itself: plain ES5, no page, no storage, no network, no clock, no unseeded random.
   FAYYAD_ROOT=<dir> points at another copy of the work folder (used by nobody but a mutation run). */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.FAYYAD_ROOT || path.join(__dirname, '..');
const WWW = path.join(ROOT, 'assets', 'www');
const CORE = fs.readFileSync(path.join(WWW, 'games-core.js'), 'utf8');

function once(src, part) { const i = src.indexOf(part); return i >= 0 && src.indexOf(part, i + part.length) < 0; }

exports.suite = function (file, key) {
  const SRC = fs.readFileSync(path.join(WWW, file), 'utf8');
  const S = { SRC, ROOT, WWW, pass: 0, fail: 0, file, key };
  S.ok = (c, m) => { if (c) S.pass++; else { S.fail++; console.log('FAIL: ' + m); } };
  S.counter = () => { const c = { n: 0, f: [] }; c.ok = (cond, m) => { c.n++; if (!cond) c.f.push(m); }; c.near = (a, b, e) => Math.abs(a - b) <= (e === undefined ? 1e-6 : e); return c; };
  S.load = (source, withCore) => {
    const ctx = vm.createContext({});
    if (withCore !== false) vm.runInContext(CORE, ctx, { filename: 'games-core.js' });
    vm.runInContext(source, ctx, { filename: file });
    return { G: vm.runInContext('typeof GAMEC === "undefined" ? undefined : GAMEC', ctx), ctx };
  };
  S.mk = () => S.load(SRC).G[key];
  /* battery(L, deep) -> the counter c (c.n checks, c.f the failures). `min` is the least number of checks the real file has to make.
     The real file gets deep = true; a breakage gets deep = true only when it has a fourth entry 'deep' (the slow checks run for those alone). */
  S.run = (battery, breaks, min) => {
    const real = battery(S.load(SRC), true);
    real.f.forEach(m => console.log('FAIL: ' + m));
    S.fail += real.f.length; S.pass += real.n - real.f.length;
    S.ok(real.n >= (min || 80), 'the battery has at least ' + (min || 80) + ' checks (it has ' + real.n + ')');
    let caught = 0;
    breaks.forEach(b => {
      const name = b[0], old = b[1], rep = b[2];
      if (!once(SRC, old)) { S.ok(false, 'the breakage "' + name + '" does not match the file exactly once, so it tests nothing'); return; }
      let found = 0;
      try { found = battery(S.load(SRC.split(old).join(rep)), b[3] === 'deep').f.length; } catch (e) { found = 1; }
      if (found) caught++;
      S.ok(found > 0, 'the breakage "' + name + '" is noticed');
    });
    S.ok(caught === breaks.length, 'every deliberate breakage is caught (' + caught + ' of ' + breaks.length + ')');
    return real.n;
  };
  S.purity = () => {
    const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '');
    S.ok(!/=>|`|\bconst\b|\blet\b|\.\.\.|\bclass\s+\w|\basync\b|\bawait\b|\byield\b|\bimport\b|\bexport\b/.test(code), 'plain ES5 (no arrows, template strings, const, let, spread, classes)');
    S.ok(!/\beval\s*\(|\bFunction\s*\(|setTimeout|setInterval|requestAnimationFrame|\bdocument\b|\bwindow\.|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|\binnerHTML\b|\bAndroid\b|\bDate\b|Math\.random|performance\./.test(code),
      'it runs no text, touches no page, storage, network or clock and uses no unseeded random');
    S.ok(/^\/\*[\s\S]*?\*\/\s*\(function \(W\) \{\s*'use strict';/.test(SRC), 'one closed block in strict mode');
    let acorn = null;
    for (const t of ['acorn', '/opt/npm-tools/node_modules/acorn', '/opt/node-tools/node_modules/acorn']) { try { acorn = require(t); break; } catch (e) { /* next */ } }
    if (acorn) { let parsed = true; try { acorn.parse(SRC, { ecmaVersion: 5 }); } catch (e) { parsed = false; console.log(String(e)); } S.ok(parsed, 'the file parses as ES5'); }
    const L = S.load(SRC), G = L.G;
    S.ok(G && G[key] && typeof G.rng === 'function', 'the file adds ' + key + ' to GAMEC next to the random of games-core.js');
    S.ok(S.load(SRC, false).G === undefined, 'without games-core.js loaded the file does nothing and does not fail');
    S.ok(S.load(SRC).G[key] !== S.load(SRC).G[key], 'two loads do not share state');
    const core = S.load('');
    S.ok(G.rng(5)() === core.G.rng(5)(), 'the random of games-core.js is not changed by this file');
  };
  S.end = () => {
    console.log(S.fail ? ('FAILED: ' + S.fail + ' of ' + (S.pass + S.fail)) : ('all ' + S.pass + ' checks passed'));
    process.exit(S.fail ? 1 : 0);
  };
  return S;
};
