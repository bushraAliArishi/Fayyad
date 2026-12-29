// pin-lock.js (the code lock): the real file in a sandbox, with node's own crypto as the reference, then deliberate mutants of the file that must each be caught.
//   node tests/pin-lock.test.js            (FAYYAD_PIN_SRC=<path> checks another copy of the file)
// 1. the plain-JavaScript SHA-256, HMAC and PBKDF2 give the same bytes as OpenSSL / WebCrypto (random inputs, odd lengths, the real 100000 rounds)
// 2. the record, the right and wrong codes, damaged records, the old saved value, the waiting between wrong codes
// 3. a phone whose WebCrypto is missing or fails still opens with the right code (the plain maths gives the same bytes)
// 4. each of 17 deliberate breakages of the file is noticed
const vm = require('vm'), fs = require('fs'), path = require('path'), nc = require('crypto');
const SRC = fs.readFileSync(process.env.FAYYAD_PIN_SRC || path.join(__dirname, '../assets/www/pin-lock.js'), 'utf8');

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = rng(20261221);
const bytes = n => { const b = Buffer.alloc(n); for (let i = 0; i < n; i++) b[i] = Math.floor(rnd() * 256); return b; };
const hex = u8 => Buffer.from(u8).toString('hex');

const getRandomValues = a => nc.webcrypto.getRandomValues(a);
const CRYPTO = {
  real: () => nc.webcrypto,
  none: () => ({ getRandomValues }),                                                                                   // no subtle at all
  rejects: () => ({ getRandomValues, subtle: { importKey: () => Promise.reject(new Error('no')), deriveBits: () => Promise.reject(new Error('no')) } }),
  throws: () => ({ getRandomValues, subtle: { importKey: () => { throw new Error('boom'); }, deriveBits: () => { throw new Error('boom'); } } }),
  failsLate: () => ({ getRandomValues, subtle: { importKey: (...a) => nc.webcrypto.subtle.importKey(...a), deriveBits: () => Promise.reject(new Error('late')) } }),
  noRandom: () => ({ subtle: nc.webcrypto.subtle })
};
function load(src, kind) {
  const W = { TextEncoder, setTimeout, Promise, Uint8Array, Uint32Array, DataView, ArrayBuffer, unescape, encodeURIComponent, Math, Date, Number, String, Object, Array, Error, isFinite, parseInt };
  W.crypto = CRYPTO[kind || 'real']();
  vm.createContext(W);
  vm.runInContext(src + '\n;this.__P = PINLOCK;', W, { filename: 'pin-lock.js' });
  return W.__P;
}

/* ---------- 2, 3: behaviour. Returns the list of broken expectations; the same battery runs on the real file and on each mutant ---------- */
let CHECKS = 0;                                                    // the expectations run on the real file (the mutants run the same battery again and are counted once each)
async function behaviour(src, count) {
  const bad = [], t = (c, m) => { if (count) CHECKS++; if (!c) bad.push(m); };
  const throwsNot = async (f, m) => { try { return await f(); } catch (e) { bad.push(m + ' (threw ' + e.message + ')'); return undefined; } };
  const P = load(src, 'real'), Pn = load(src, 'none'), Pr = load(src, 'rejects'), Pt = load(src, 'throws'), Pl = load(src, 'failsLate');

  // the record
  const rec = await P.create('4821');
  t(rec && rec.v === 2 && /^[0-9a-f]{32}$/.test(rec.s) && rec.i === 100000 && /^[0-9a-f]{64}$/.test(rec.h) && Object.keys(rec).sort().join() === 'h,i,s,v', 'a new record is { v:2, s:32 hex, i:100000, h:64 hex }');
  t(P.ROUNDS >= 100000, 'at least 100000 rounds');
  t(P.isRecord(rec), 'a new record is a record');
  const rec2 = await P.create('4821');
  t(rec2.s !== rec.s && rec2.h !== rec.h, 'the same code gets a new salt and so a new hash every time');
  t(!JSON.stringify(rec).includes('4821'), 'the code itself is not in the record');

  // right and wrong codes (WebCrypto, plain maths, a WebCrypto that fails in three ways: all the same answers, and the plain maths reads a record WebCrypto wrote)
  for (const [name, Q] of [['webcrypto', P], ['plain', Pn], ['webcrypto rejects', Pr], ['webcrypto throws', Pt], ['webcrypto fails late', Pl]]) {
    t((await throwsNot(() => Q.check('4821', rec), name + ': check'))?.ok === true, name + ': the right code opens a record');
    for (const w of ['4822', '0000', '1111', '4812', '9999']) t((await throwsNot(() => Q.check(w, rec), name + ': check wrong')).ok === false, name + ': ' + w + ' does not open it');
  }
  const recPlain = await Pn.create('0007');
  t((await P.check('0007', recPlain)).ok === true && (await P.check('0008', recPlain)).ok === false, 'a record written by the plain maths is read by WebCrypto, and the other way round');
  const recR = await Pr.create('2468');
  t((await P.check('2468', recR)).ok === true && (await P.check('2469', recR)).ok === false, 'a record made while WebCrypto fails opens with the right code once it works');

  // codes that are not 4 digits never become a record, and never open one
  for (const w of ['', '123', '12345', 'abcd', '12 4', ' 123', '١٢٣٤', '12.4', '-123', '1234\n', '\n1234', 1234, null, undefined, {}, [], true]) {
    let refused = false;
    try { await P.create(w); } catch (e) { refused = true; }
    t(refused, 'create refuses ' + JSON.stringify(w));
    t(P.valid(w) === false, 'valid() is false for ' + JSON.stringify(w));
    t((await P.check(w, rec)).ok === false, 'check does not open a record with ' + JSON.stringify(w));
  }
  t(['0000', '1234', '9999', '0420'].every(w => P.valid(w)), 'any 4 digits are a code');
  t((await P.create('0000')).v === 2, 'a code of zeros is fine');
  let noRandomRefuses = false;
  try { await load(src, 'noRandom').create('1234'); } catch (e) { noRandomRefuses = true; }
  t(noRandomRefuses, 'without a secure random source no record is made (never Math.random)');

  // damaged saved values: never open, never throw
  const good = { ...rec };
  const dmg = [null, undefined, 0, 1, '', {}, [], true, { v: 1, s: rec.s, i: 100000, h: rec.h }, { ...good, v: 3 }, { ...good, s: rec.s.slice(2) }, { ...good, s: 'z'.repeat(32) }, { ...good, h: rec.h.slice(2) },
    { ...good, h: rec.h.toUpperCase() }, { ...good, i: 0 }, { ...good, i: -5 }, { ...good, i: 1.5 }, { ...good, i: '100000' }, { ...good, i: NaN }, { ...good, i: Infinity }, { ...good, i: 100001 }, { v: 2 }, { ...good, s: 7 }, { ...good, h: null }];
  const huge = v => !!v && typeof v === 'object' && typeof v.i === 'number' && !(v.i <= 1000000);   // a record asking for more rounds than allowed is never run (it would not end)
  for (let k = 0; k < dmg.length; k++) {
    if (huge(dmg[k])) { t(!P.isRecord(dmg[k]), 'damaged value #' + k + ' (' + String(dmg[k].i) + ' rounds) is not a record'); continue; }
    const r = await throwsNot(() => P.check('4821', dmg[k]), 'damaged value #' + k);
    t(r && r.ok === false && r.upgrade === null, 'damaged value #' + k + ' (' + JSON.stringify(dmg[k]) + ') does not open');
  }
  t(P.isRecord({ ...good, i: 1000000 }) && !P.isRecord({ ...good, i: 1000001 }) && !P.isRecord({ ...good, i: 1e9 }), 'a record may ask for up to 1,000,000 rounds and no more');

  // the value an older version saved: opens once and offers the new record
  const oracle = pin => { let h = 5381; for (const c of 'bp1:' + pin) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h); };
  let sameLegacy = true;
  for (let i = 0; i < 10000; i++) { const w = String(i).padStart(4, '0'); if (P.legacyHash(w) !== oracle(w)) { sameLegacy = false; break; } }
  t(sameLegacy, 'the old sum is computed exactly as the first version did, for all 10000 codes');
  for (const w of ['0000', '1234', '4821', '9999']) {
    const r = await P.check(w, oracle(w));
    t(r.ok === true && P.isRecord(r.upgrade) && (await P.check(w, r.upgrade)).ok === true, 'old value: ' + w + ' opens and offers a record that opens with ' + w);
    const bad1 = await P.check(w === '1234' ? '1235' : '1234', oracle(w));
    t(bad1.ok === false && bad1.upgrade === null, 'old value: another code does not open it (' + w + ')');
  }
  for (const junk of ['x', 'abc', '0', ' ', '12345678901234567890']) t((await P.check('1234', junk)).ok === false, 'a saved string that is not an old value does not open: ' + JSON.stringify(junk));

  // the waiting between wrong codes
  const table = [[0, 0], [1, 0], [4, 0], [5, 30], [6, 60], [7, 120], [8, 300], [9, 900], [10, 900], [500, 900]];
  for (const [nn, w] of table) t(P.waitFor(nn) === w, 'after ' + nn + ' wrong codes the wait is ' + w + ' s');
  const T = 1700000000000;
  t(P.remaining({ n: 5, t: T }, T) === 30 && P.remaining({ n: 5, t: T }, T + 1) === 30 && P.remaining({ n: 5, t: T }, T + 29001) === 1 && P.remaining({ n: 5, t: T }, T + 30000) === 0 && P.remaining({ n: 5, t: T }, T + 99999) === 0, 'the 5th wrong code makes the lock wait 30 s, counted down to the second');
  t(P.remaining({ n: 4, t: T }, T) === 0 && P.remaining({ n: 0, t: T }, T) === 0, 'four wrong codes in a row still cost nothing');
  t(P.remaining({ n: 6, t: T }, T + 1000) === 59 && P.remaining({ n: 9, t: T }, T) === 900, 'later waits are longer (60 s, then 900 s at most)');
  t(P.remaining({ n: 5, t: T }, T - 3600000) === 30, 'a clock set back counts as no time passed (the full wait, never more)');
  t(P.remaining({ n: 5, t: T + 1e12 }, T) <= 30 && P.remaining({ n: 9, t: 9e15 }, T) <= 900, 'a count saved with a time far in the future never waits longer than the longest wait');
  for (const j of [null, undefined, 'x', 5, [], {}, { n: 'a', t: 1 }, { n: NaN, t: 1 }, { n: 5, t: 'x' }, { n: 5 }, { t: 5 }, { n: Infinity, t: 1 }])
    t(P.remaining(j, T) >= 0 && P.remaining(j, T) <= 900, 'a damaged count (' + JSON.stringify(j) + ') gives a sane wait');
  let c = undefined;
  for (let i = 1; i <= 7; i++) c = P.failed(c, T + i);
  t(c.n === 7 && c.t === T + 7, 'each wrong code adds one to the count and stamps the time');
  t(P.failed({ n: 1e9, t: 1 }, T).n <= 1001 && P.failed({ n: -4, t: 1 }, T).n === 1 && P.failed('x', T).n === 1 && P.failed(null, T).n === 1 && P.failed({ n: 'a' }, T).n === 1, 'the count is capped and a damaged count restarts at 1');

  // what was typed in the box
  t(P.normalize('١٢٣٤') === '1234' && P.normalize('۱۲۳۴') === '1234' && P.normalize(' 1234 ') === '1234' && P.normalize('١2٣4') === '1234' && P.normalize('12 34') === '12 34' && P.normalize(1234) === '' && P.normalize(null) === '', 'Arabic-Indic and Persian digits are turned into 0-9; other text is left for valid() to refuse');
  return bad;
}

/* ---------- 1: the plain maths against node's crypto ---------- */
async function reference(src, count) {
  const bad = [], t = (c, m) => { if (count) CHECKS++; if (!c) bad.push(m); };
  const P = load(src, 'real');
  const lengths = [...Array(131).keys(), 190, 191, 192, 193, 199, 200, 255, 256, 1000];
  for (const len of lengths) { const b = bytes(len); t(hex(P.plain.sha256(new Uint8Array(b))) === nc.createHash('sha256').update(b).digest('hex'), 'sha256 of ' + len + ' bytes'); }
  t(hex(P.plain.sha256(new Uint8Array(0))) === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'sha256 of nothing');
  t(hex(P.plain.sha256(new TextEncoder().encode('abc'))) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'sha256 of abc');
  for (const kl of [0, 1, 20, 32, 63, 64, 65, 100, 200]) for (const ml of [0, 1, 20, 32, 55, 56, 63, 64, 65, 120]) {
    const k = bytes(kl), m = bytes(ml);
    t(hex(P.plain.hmac(new Uint8Array(k), new Uint8Array(m))) === nc.createHmac('sha256', k).update(m).digest('hex'), 'hmac key ' + kl + ' message ' + ml);
  }
  const pins = ['0000', '1234', '4821', '9999', 'x', '', 'a'.repeat(63), 'a'.repeat(64), 'a'.repeat(65), 'é', '١٢٣٤', 'p'.repeat(200)];
  const saltLens = [0, 1, 16, 20, 55, 100];
  for (const pin of pins) for (const sl of saltLens) for (const rounds of [1, 2, 3, 17, 1000]) {
    const salt = bytes(sl), want = nc.pbkdf2Sync(pin, salt, rounds, 32, 'sha256').toString('hex');
    const got = hex(P.plain.pbkdf2(new TextEncoder().encode(pin), new Uint8Array(salt), rounds));
    t(got === want, 'pbkdf2 pin ' + JSON.stringify(pin.slice(0, 6)) + ' salt ' + sl + ' rounds ' + rounds);
  }
  for (let i = 0; i < 30; i++) {
    const pin = String(Math.floor(rnd() * 10000)).padStart(4, '0'), salt = bytes(16), rounds = 100000;
    const want = nc.pbkdf2Sync(pin, salt, rounds, 32, 'sha256').toString('hex');
    if (i < 3) t(hex(P.plain.pbkdf2(new TextEncoder().encode(pin), new Uint8Array(salt), rounds)) === want, 'plain pbkdf2, 100000 rounds, ' + pin);
    t(hex(await P.plain.derive(pin, new Uint8Array(salt), rounds)) === want, 'derive (WebCrypto) 100000 rounds equals node, ' + pin);
  }
  const none = load(src, 'none'), rej = load(src, 'rejects'), thr = load(src, 'throws');
  const salt = bytes(16), want = nc.pbkdf2Sync('1357', salt, 100000, 32, 'sha256').toString('hex');
  for (const [name, Q] of [['no subtle', none], ['rejecting subtle', rej], ['throwing subtle', thr]]) t(hex(await Q.plain.derive('1357', new Uint8Array(salt), 100000)) === want, name + ': derive gives the same bytes');
  return bad;
}

/* ---------- 4: the mutants ---------- */
const MUTANTS = [
  ['too few rounds', 'var ROUNDS = 100000;', 'var ROUNDS = 1;'],
  ['no salt', 'try { salt = randomBytes(SALT_BYTES); }', 'try { salt = new Uint8Array(SALT_BYTES); }'],
  ['a short salt', 'var SALT_BYTES = 16;', 'var SALT_BYTES = 1;'],
  ['any text equals any text', '    return d === 0;', '    return true;'],
  ['any string is a code', "return typeof pin === 'string' && PIN_FORMAT.test(pin);", "return typeof pin === 'string';"],
  ['no waiting', 'var FREE_TRIES = 5;', 'var FREE_TRIES = 5000;'],
  ['the last wait does not repeat', 'Math.min(n - FREE_TRIES, WAITS.length - 1)', 'n - FREE_TRIES'],
  ['a clock set back or a far time counts', 'left = Math.ceil((t + w * 1000 - Math.max(now, t)) / 1000);\n    return left > 0 ? Math.min(left, w) : 0;', 'left = Math.ceil((t + w * 1000 - now) / 1000);\n    return left > 0 ? left : 0;'],
  ['the count has no cap', 'Math.min(Math.floor(+pinf.n), 1000)', 'Math.floor(+pinf.n)'],
  ['an old value opens with any code', 'if (!sameText(legacyHash(pin), saved)) return', 'if (false) return'],
  ['an old value is not upgraded', 'return { ok: true, upgrade: rec }; }, function', 'return { ok: true, upgrade: null }; }, function'],
  ['a record opens with any code', 'return { ok: sameText(toHex(bits), saved.h), upgrade: null };', 'return { ok: true, upgrade: null };'],
  ['a failing WebCrypto is not rescued', '.then(null, plain);', '.then(null, function (e) { throw e; });'],
  ['a record may ask for any number of rounds', 'r.i >= 1 && r.i <= MAX_ROUNDS', 'r.i >= 1'],
  ['digits typed in Arabic are not turned', "return text.trim().replace(/[\\u0660-\\u0669\\u06f0-\\u06f9]/g,", "return text.trim().replace(/[\\u0660-\\u0661]/g,"],
  ['a mistake in the plain SHA-256', 'S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);', 'S1 = ror(e, 7) ^ ror(e, 11) ^ ror(e, 25);'],
  ['no secure random: Math.random instead', "throw new Error('no secure random source');", 'for (i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256); return out;']
];

(async () => {
  let total = 0, failed = 0;
  const report = (label, list) => { failed += list.length; list.slice(0, 12).forEach(m => console.log('FAIL', label + ':', m)); if (list.length > 12) console.log('FAIL', label + ': … and', list.length - 12, 'more'); };
  const t0 = Date.now();

  const ref = await reference(SRC, true);
  report('reference', ref);
  console.log((ref.length ? 'FAIL' : 'ok  '), 'the plain SHA-256 / HMAC / PBKDF2 equal node\'s crypto (' + (Date.now() - t0) + ' ms)');

  const t1 = Date.now();
  const beh = await behaviour(SRC, true);
  report('behaviour', beh);
  console.log((beh.length ? 'FAIL' : 'ok  '), 'record, codes, damaged values, old value, waiting, typing, failing WebCrypto (' + (Date.now() - t1) + ' ms)');

  let caught = 0;
  for (const [name, from, to] of MUTANTS) {
    const hits = SRC.split(from).length - 1;
    if (hits !== 1) { failed++; total++; console.log('FAIL mutant "' + name + '": the text to break was found ' + hits + ' times, not once'); continue; }
    const res = await behaviour(SRC.replace(from, to), false).catch(e => ['crashed: ' + e.message]);
    const refRes = res.length ? res : await reference(SRC.replace(from, to), false).catch(e => ['crashed: ' + e.message]);
    total++;
    if (refRes.length) { caught++; console.log('ok   caught: ' + name); } else { failed++; console.log('FAIL not caught: ' + name); }
  }
  total += CHECKS;
  console.log('\n' + (total - failed) + ' passed, ' + failed + ' failed  (' + caught + '/' + MUTANTS.length + ' deliberate breakages caught, ' + Math.round((Date.now() - t0) / 1000) + ' s)');
  process.exit(failed ? 1 : 0);
})();
