/* pinlock.js: the 4-digit lock of the app (Settings > Privacy). It is a screen lock, not encryption: it keeps someone who picks up the phone out of the app.
   It does three things the first version did not:
     1. The code is kept as a salted PBKDF2-HMAC-SHA-256 record  { v:2, s:<salt, hex>, i:<rounds>, h:<hash, hex> }  (the old one was a 32-bit sum of the
        code with a fixed prefix, which anyone could undo in a moment). WebCrypto does the work when the browser has it; if not, the same maths runs in
        plain JavaScript below and gives the same bytes, so a phone without WebCrypto still opens.
     2. Wrong codes are counted and the lock waits between tries: PINLOCK.remaining(D.pinf, now) is how many seconds are left (the count is saved with the
        data, so closing the app does not reset it).
     3. A code saved by an older version (a plain string) still opens the app once; the page then replaces it with the new record (PINLOCK.check says so).
   The record never goes into a backup file and a restored backup never replaces the lock of the phone (the page does this in exportData / applyState).
   Only function declarations and tables at load time; D, save and the screen are the page's (showLock in index.html). Runs in node tests too (no page needed). */
var PINLOCK = (function (W) {
  'use strict';

  var ROUNDS = 100000;                        // PBKDF2 rounds for a new record
  var MAX_ROUNDS = 1000000;                   // a record asking for more is refused (it can only come from damaged data)
  var SALT_BYTES = 16;
  var HASH_BYTES = 32;
  var FREE_TRIES = 5;                         // wrong codes in a row before the first wait
  var WAITS = [30, 60, 120, 300, 900];        // seconds of waiting after the 5th, 6th, 7th... wrong code; the last one repeats
  var PIN_FORMAT = /^\d{4}$/;
  var HEX = /^[0-9a-f]+$/;

  /* ---------- SHA-256 and PBKDF2 in plain JavaScript (the same bytes as WebCrypto; used only when WebCrypto is missing, and as its test reference) ---------- */
  var K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);
  var IV = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  var SCHEDULE = new Uint32Array(64);

  function ror(x, n) { return (x >>> n) | (x << (32 - n)); }

  /* one SHA-256 step: the 16 words of a block are in SCHEDULE[0..15]; h (8 words) is updated in place */
  function compress(h) {
    var w = SCHEDULE, i, s0, s1, S0, S1, ch, maj, t1, t2;
    var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (i = 16; i < 64; i++) {
      s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    for (i = 0; i < 64; i++) {
      S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);
      ch = (e & f) ^ (~e & g);
      t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
      S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22);
      maj = (a & b) ^ (a & c) ^ (b & c);
      t2 = (S0 + maj) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
  }

  /* SHA-256 of any bytes (Uint8Array) -> Uint8Array(32) */
  function sha256(bytes) {
    var h = new Uint32Array(IV), len = bytes.length, total = ((len + 9 + 63) >> 6) << 6;
    var buf = new Uint8Array(total), view, off, i;
    buf.set(bytes); buf[len] = 0x80;
    view = new DataView(buf.buffer);
    view.setUint32(total - 8, Math.floor(len / 0x20000000), false);
    view.setUint32(total - 4, (len << 3) >>> 0, false);
    for (off = 0; off < total; off += 64) {
      for (i = 0; i < 16; i++) SCHEDULE[i] = view.getUint32(off + i * 4, false);
      compress(h);
    }
    return wordsToBytes(h);
  }

  function wordsToBytes(h) {
    var out = new Uint8Array(HASH_BYTES), v = new DataView(out.buffer), i;
    for (i = 0; i < 8; i++) v.setUint32(i * 4, h[i], false);
    return out;
  }

  /* HMAC-SHA-256 of a message; the key is used as is when it is up to 64 bytes and hashed first when it is longer */
  function hmac(key, msg) {
    var k = key.length > 64 ? sha256(key) : key, ipad = new Uint8Array(64 + msg.length), opad = new Uint8Array(64 + HASH_BYTES), i;
    for (i = 0; i < 64; i++) { ipad[i] = (k[i] || 0) ^ 0x36; opad[i] = (k[i] || 0) ^ 0x5c; }
    ipad.set(msg, 64);
    opad.set(sha256(ipad), 64);
    return sha256(opad);
  }

  /* PBKDF2-HMAC-SHA-256, first 32 bytes of output (one block). After the first round every HMAC is two compressions, because the key blocks are done once. */
  function pbkdf2Plain(pin, salt, rounds) {
    var key = pin.length > 64 ? sha256(pin) : pin, ipadBlock = new Uint8Array(64), opadBlock = new Uint8Array(64), i, r;
    var first = new Uint8Array(salt.length + 4), u, innerState = new Uint32Array(IV), outerState = new Uint32Array(IV), inner = new Uint32Array(8), outer = new Uint32Array(8);
    var acc = new Uint32Array(8), uv, view;
    for (i = 0; i < 64; i++) { ipadBlock[i] = (key[i] || 0) ^ 0x36; opadBlock[i] = (key[i] || 0) ^ 0x5c; }
    view = new DataView(ipadBlock.buffer); for (i = 0; i < 16; i++) SCHEDULE[i] = view.getUint32(i * 4, false); compress(innerState);
    view = new DataView(opadBlock.buffer); for (i = 0; i < 16; i++) SCHEDULE[i] = view.getUint32(i * 4, false); compress(outerState);
    first.set(salt); first[salt.length + 3] = 1;                       // salt || INT(1)
    u = hmac(key, first);
    uv = new DataView(u.buffer, u.byteOffset, HASH_BYTES);
    for (i = 0; i < 8; i++) { acc[i] = uv.getUint32(i * 4, false); inner[i] = acc[i]; }
    for (r = 1; r < rounds; r++) {
      for (i = 0; i < 8; i++) SCHEDULE[i] = inner[i];                  // inner hash: (key ^ ipad) block already done, then U (32 bytes) + padding (total 96 bytes)
      SCHEDULE[8] = 0x80000000; for (i = 9; i < 15; i++) SCHEDULE[i] = 0; SCHEDULE[15] = 768;
      inner.set(innerState); compress(inner);
      for (i = 0; i < 8; i++) SCHEDULE[i] = inner[i];                  // outer hash: (key ^ opad) block already done, then the inner digest + padding
      SCHEDULE[8] = 0x80000000; for (i = 9; i < 15; i++) SCHEDULE[i] = 0; SCHEDULE[15] = 768;
      outer.set(outerState); compress(outer);
      for (i = 0; i < 8; i++) { inner[i] = outer[i]; acc[i] ^= outer[i]; }
    }
    return wordsToBytes(acc);
  }

  /* ---------- text, hex and the record ---------- */
  function utf8(text) {
    if (typeof W.TextEncoder === 'function') return new W.TextEncoder().encode(text);
    var s = unescape(encodeURIComponent(text)), out = new Uint8Array(s.length), i;
    for (i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function toHex(bytes) {
    var out = '', i;
    for (i = 0; i < bytes.length; i++) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return out;
  }
  function fromHex(hex) {
    var out = new Uint8Array(hex.length / 2), i;
    for (i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  function randomBytes(n) {
    var out = new Uint8Array(n), i;
    if (W.crypto && typeof W.crypto.getRandomValues === 'function') { W.crypto.getRandomValues(out); return out; }
    throw new Error('no secure random source');                      // never fall back to Math.random for a salt
  }
  /* equal text in the same time whatever the first difference is */
  function sameText(a, b) {
    var d = a.length ^ b.length, i;
    for (i = 0; i < a.length && i < b.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }
  function valid(pin) { return typeof pin === 'string' && PIN_FORMAT.test(pin); }
  /* what was typed in the code box, as 4 plain digits when it can be: Arabic-Indic and Persian digits become 0-9, spaces at the ends go */
  function normalize(text) {
    if (typeof text !== 'string') return '';
    return text.trim().replace(/[\u0660-\u0669\u06f0-\u06f9]/g, function (c) { var n = c.charCodeAt(0); return String(n >= 0x06f0 ? n - 0x06f0 : n - 0x0660); });
  }

  /* the hash bytes of a code with a salt: WebCrypto when it is there (and works), else the plain JavaScript above (a short pause first, so the screen can show
     the dots). A WebCrypto that fails never turns a right code into a wrong one: the plain JavaScript gives the same bytes. */
  function derive(pin, salt, rounds) {
    var subtle = W.crypto && W.crypto.subtle;
    function plain() {
      return new Promise(function (resolve) { setTimeout(function () { resolve(pbkdf2Plain(utf8(pin), salt, rounds)); }, 20); });
    }
    if (!subtle || typeof subtle.importKey !== 'function' || typeof subtle.deriveBits !== 'function') return plain();
    try {
      return subtle.importKey('raw', utf8(pin), 'PBKDF2', false, ['deriveBits']).then(function (k) {
        return subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: rounds }, k, HASH_BYTES * 8);
      }).then(function (bits) { return new Uint8Array(bits); }).then(null, plain);
    } catch (e) { return plain(); }
  }

  /* a new record for a code (Promise); a code that is not 4 digits is refused */
  function create(pin) {
    if (!valid(pin)) return Promise.reject(new Error('the code must be 4 digits'));
    var salt;
    try { salt = randomBytes(SALT_BYTES); } catch (e) { return Promise.reject(e); }
    return derive(pin, salt, ROUNDS).then(function (bits) { return { v: 2, s: toHex(salt), i: ROUNDS, h: toHex(bits) }; });
  }

  /* is this a record this file can check? (a damaged one is never trusted and never throws) */
  function isRecord(r) {
    return !!r && typeof r === 'object' && r.v === 2 && typeof r.s === 'string' && typeof r.h === 'string' && typeof r.i === 'number' &&
      r.s.length === SALT_BYTES * 2 && HEX.test(r.s) && r.h.length === HASH_BYTES * 2 && HEX.test(r.h) && r.i >= 1 && r.i <= MAX_ROUNDS && Math.floor(r.i) === r.i;
  }

  /* the sum the first version kept (only used to open a code saved by that version once; the page then saves a new record) */
  function legacyHash(pin) {
    var h = 5381, text = 'bp1:' + pin, i;
    for (i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return String(h);
  }

  /* does the code open what is saved?  Promise of { ok, upgrade }:  upgrade is a new record when the saved value was an old one and the code is right */
  function check(pin, saved) {
    if (!valid(pin) || !saved) return Promise.resolve({ ok: false, upgrade: null });
    if (typeof saved === 'string') {
      if (!sameText(legacyHash(pin), saved)) return Promise.resolve({ ok: false, upgrade: null });
      return create(pin).then(function (rec) { return { ok: true, upgrade: rec }; }, function () { return { ok: true, upgrade: null }; });
    }
    if (!isRecord(saved)) return Promise.resolve({ ok: false, upgrade: null });
    return derive(pin, fromHex(saved.s), saved.i).then(function (bits) { return { ok: sameText(toHex(bits), saved.h), upgrade: null }; },
      function () { return { ok: false, upgrade: null }; });
  }

  /* ---------- the waiting between wrong codes: pinf = { n: wrong codes in a row, t: when the last one was (ms) } ---------- */
  function waitFor(n) {
    if (!(n >= FREE_TRIES)) return 0;
    return WAITS[Math.min(n - FREE_TRIES, WAITS.length - 1)];
  }
  /* seconds still to wait (0 = a try is allowed now). A clock set back counts as no time passed. */
  function remaining(pinf, now) {
    if (!pinf || typeof pinf !== 'object') return 0;
    var n = +pinf.n, t = +pinf.t, w, left;
    if (!isFinite(n) || !isFinite(t) || n < FREE_TRIES) return 0;
    w = waitFor(n);
    left = Math.ceil((t + w * 1000 - Math.max(now, t)) / 1000);
    return left > 0 ? Math.min(left, w) : 0;
  }
  /* the count after one more wrong code */
  function failed(pinf, now) {
    var n = pinf && isFinite(+pinf.n) && +pinf.n > 0 ? Math.min(Math.floor(+pinf.n), 1000) : 0;
    return { n: n + 1, t: now };
  }

  return {
    ROUNDS: ROUNDS, FREE_TRIES: FREE_TRIES, WAITS: WAITS,
    valid: valid, normalize: normalize, create: create, check: check, isRecord: isRecord, legacyHash: legacyHash,
    remaining: remaining, failed: failed, waitFor: waitFor,
    plain: { sha256: sha256, hmac: hmac, pbkdf2: pbkdf2Plain, derive: derive }   // for the node test: the plain JavaScript versions next to the real ones
  };
})(typeof window !== 'undefined' ? window : globalThis);
