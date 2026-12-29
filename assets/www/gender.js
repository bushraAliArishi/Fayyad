/* gender.js: "طريقة الكلام" = how the app talks to you, in the feminine (the default) or the masculine.
   The whole page is written in the feminine. When D.gen is 'm' this file turns every feminine "you" into the masculine
   in whatever the page puts on screen: the text of the page, the placeholders, the aria-labels and titles, and every
   string that leaves the page for the phone (toasts, reminders) through GEN.t(). Nothing else changes: not a number, not a name.

   How a word is found: a closed dictionary of the feminine forms the app uses (commands such as اضغطي, "you" verbs such as تقدرين,
   past verbs such as حفظتي, and the few words that name you). A word is looked up whole, then without one prefix letter
   (و ف ل ب ك) and without one object ending (ه ها هم ني). A word that is also an everyday word of its own
   (علّمي against علمي = scientific, غيّري against غيري = other than me) is stored with its shadda and is only taken with it.
   A list entry is "feminine" (the final ي goes) or "feminine>masculine" when the masculine is not simply that.
   tests/gender.test.js reads every source file and fails when a feminine form turns up that is neither in this list nor
   in its reviewed list of look-alikes, so a new sentence cannot slip through unconverted.

   Where a sentence cannot be built from a word list (the companion's voice, the assistant's instructions) the code gives both
   forms: GT(f, m) here, petT in pet.js, "g" in the assistant's request. Text that must stay feminine in both modes (the example under
   the "مؤنث" choice) carries data-gen-skip. Every entry point is wrapped: without this file the app speaks as before. */
(function (W) {
  'use strict';

  var LIST = [
    /* commands (you, feminine) */
    'أجيبي>أجب', 'أرسلي', 'أضيفي>أضف', 'ضيفيه>ضفه', 'ضيفيها>ضفها', 'أظهري', 'أخفي>أخفِ', 'أوقفي', 'أنشئي',
    'ابحثي', 'ابدئي>ابدأ', 'ابدأي', 'احذفي', 'احفظي', 'اختاري>اختر', 'اختبري', 'اربطي', 'ارجعي', 'اسألي',
    'استخدمي', 'استرجعي', 'استمري', 'استوردي', 'اشتري>اشترِ', 'اضغطي', 'اعرفي', 'افتحي', 'افحصي', 'افصلي', 'اقرئي>اقرأ',
    'امسحي', 'انتظري', 'انسخي', 'اكتبي', 'الصقي', 'تأكدي', 'تابعي', 'تجاهلي', 'تخترعي', 'تذكري',
    'حاولي', 'حطي', 'حللي', 'خصصي', 'جربي', 'حددي', 'قارني', 'كملي', 'لخصي', 'نظفي',
    'راجعي', 'شوفي', 'شيلي', 'قولي>قل', 'أعطيني>أعطني', 'تراجعي>تراجع', 'زيدي>زد',
    /* commands that are also an ordinary word without the shadda: only the marked spelling is taken */
    'علّمي', 'غيّري', 'فكّري', 'قسّمي', 'خلّي', 'رجّعي', 'وقّفي', 'رتّبي', 'سجّلي', 'رحّلي', 'ذكّري', 'حوّلي', 'فعّلي',
    'تعلّمي', 'حدّثي', 'سوّي>سوِّ', 'تعلّمين', 'تفعّلين', 'طبّقي', 'فكّي', 'عدّلي', 'ضمّي', 'قدّمي', 'أخّري', 'ترتّبين',
    /* "you" in the present (تـ…ين) */
    'تبدين>تبدأ', 'تبيعين', 'تتوقعين', 'تجهزين', 'تحتاجين', 'تحددين', 'تحذفين', 'تحطين', 'تدخلين', 'تسكرين', 'تشترين>تشتري',
    'تصرفين', 'تضيفين', 'تعدلين', 'تغيرين', 'تفتحين', 'تقدرين', 'تقررين', 'تلصقين', 'تنتبهين', 'تنتظرين', 'توافقين',
    'توصلين', 'توفرين', 'تبين>تبي', 'تتابعين', 'تتجاهلين', 'تحفظين', 'تسجلين', 'تشاركين', 'تشوفين', 'تصيغين', 'تعرفين',
    'تلغين>تلغي', 'تجمعين', 'تتراجعين', 'تعيدين', 'تضغطين',
    /* "you" in the past (…تي) */
    'ألغيتي', 'اخترتي', 'ادخرتي', 'استلمتي', 'اشتريتي', 'تابعتي', 'تخليتي', 'تسلفتي', 'حذفتي', 'حطيتي', 'سددتي',
    'صرفتي', 'عبيتي', 'قللتي', 'أوقفتي', 'علمتي', 'عدلتي', 'نسختيه>نسخته', 'وفّرتي', 'شغّلتي', 'ربطتي', 'دفعتي', 'فتحتي',
    'أنشأتي', 'أضفتي', 'فعّلتي',
    /* words that name you */
    'ناوية>ناوي', 'أنتِ>أنتَ', 'أضفتِ>أضفتَ', 'أوقفتِ>أوقفتَ'
  ];
  var PREFIXES = ['وب', 'ول', 'فب', 'فل', 'و', 'ف', 'ل', 'ب', 'ك'];
  var ENDINGS = ['', 'هم', 'ها', 'ني', 'ه'];                      // the whole word first, then without an object ending
  var SHADDA = 'ّ', KASRA = 'ِ';

  /* a "unit" is one letter with the marks written on it; its key keeps only the shadda and the kasra (the marks that tell words apart) */
  function units(s) { return s.match(/[ء-يٱ][ً-ْ]*/g) || []; }
  function ukey(u) { return u.charAt(0) + (u.indexOf(SHADDA) > 0 ? SHADDA : '') + (u.indexOf(KASRA) > 0 ? KASRA : ''); }
  function keyOf(us, a, b) { var o = '', i; for (i = a; i < b; i++) o += ukey(us[i]); return o; }
  function plain(k) { return k.replace(/[ِّ]/g, ''); }

  var PL = Object.create(null), SH = Object.create(null);        // plain spelling / marked spelling -> masculine (null = drop the final ي or ين)
  (function () {
    var i, e, at, k, v, us, key;
    for (i = 0; i < LIST.length; i++) {
      e = LIST[i]; at = e.indexOf('>');
      k = at < 0 ? e : e.slice(0, at); v = at < 0 ? null : e.slice(at + 1);
      us = units(k); key = keyOf(us, 0, us.length);
      if (/[ِّ]/.test(key)) SH[key] = v; else PL[key] = v;
    }
  })();

  function entry(key) {                                            // undefined = not in the list
    if (key in SH) return { v: SH[key], k: key };
    var p = plain(key);
    if (p in PL) return { v: PL[p], k: p };
    return undefined;
  }
  function masc(stemRaw, hit) {                                    // the masculine of a stem as it was written (its marks stay)
    if (hit.v !== null) return hit.v;
    return stemRaw.replace(/ين$/.test(hit.k) ? /ين[ً-ْ]*$/ : /ي[ً-ْ]*$/, '');
  }
  function stemmed(us) {                                           // the whole word, or the word without an object ending; null when not in the list
    var n = us.length, j, m, hit;
    for (j = 0; j < ENDINGS.length; j++) {
      m = ENDINGS[j].length;
      if (n - m < 3) continue;
      if (m && keyOf(us, n - m, n) !== ENDINGS[j]) continue;
      hit = entry(keyOf(us, 0, n - m));
      if (hit) return masc(us.slice(0, n - m).join(''), hit) + us.slice(n - m).join('');
    }
    return null;
  }
  var cache = Object.create(null);
  function word(raw) {
    var hit = cache[raw], us, r, i, p, cut;
    if (hit !== undefined) return hit;
    us = units(raw);
    if (us.length < 3 || us.length !== raw.replace(/[ً-ْ]/g, '').length) { cache[raw] = raw; return raw; }
    r = stemmed(us);
    for (i = 0; r === null && i < PREFIXES.length; i++) {
      p = PREFIXES[i]; cut = p.length;
      if (us.length - cut >= 3 && keyOf(us, 0, cut) === p) {
        r = stemmed(us.slice(cut));
        if (r !== null) r = us.slice(0, cut).join('') + r;
      }
    }
    cache[raw] = r === null ? raw : r;
    return cache[raw];
  }
  var HAS = /[ء-ي]/, RUN = /[ء-ْٱ]+/g;
  function text(s) {
    s = s == null ? '' : String(s);
    return HAS.test(s) ? s.replace(RUN, word) : s;
  }

  function g() { try { return typeof D !== 'undefined' && D && D.gen === 'm' ? 'm' : 'f'; } catch (e) { return 'f'; } }
  function male() { return g() === 'm'; }
  /* a sentence in both forms: GT('اختاري', 'اختر') */
  function GT(f, m) { return male() ? m : f; }
  /* text that leaves the page for the phone (a toast, a reminder) */
  function t(s) { return male() ? text(s) : (s == null ? '' : String(s)); }

  /* ---- the page ---- */
  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  var NOTEXT = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1 };
  function skipped(el) { return !!(el && el.closest && el.closest('[data-gen-skip]')); }
  function fixText(n) {
    var s = n.nodeValue, r;
    if (!s || !HAS.test(s)) return;
    var p = n.parentNode;
    if (p && NOTEXT[p.nodeName] === 1) return;
    if (skipped(p)) return;
    r = text(s);
    if (r !== s) n.nodeValue = r;
  }
  function fixAttr(el, a) {
    var s = el.getAttribute(a), r;
    if (!s || !HAS.test(s) || skipped(el)) return;
    r = text(s);
    if (r !== s) el.setAttribute(a, r);
  }
  function fixAttrs(el) { var i; for (i = 0; i < ATTRS.length; i++) if (el.hasAttribute(ATTRS[i])) fixAttr(el, ATTRS[i]); }
  function scan(root) {
    var w, n;
    if (!root) return;
    if (root.nodeType === 3) { fixText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (skipped(root)) return; fixAttrs(root); }
    w = document.createTreeWalker(root, 5, { acceptNode: function (x) { return x.nodeType === 1 && x.hasAttribute('data-gen-skip') ? 2 : 1; } });
    while ((n = w.nextNode())) { if (n.nodeType === 3) fixText(n); else fixAttrs(n); }
  }

  var obs = null;
  function watch() {
    if (obs || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
    obs = new MutationObserver(function (recs) {
      var i, j, r;
      if (!male()) return;
      for (i = 0; i < recs.length; i++) {
        r = recs[i];
        if (r.type === 'childList') { for (j = 0; j < r.addedNodes.length; j++) scan(r.addedNodes[j]); }
        else if (r.type === 'characterData') fixText(r.target);
        else if (r.type === 'attributes') fixAttr(r.target, r.attributeName);
      }
      obs.takeRecords();                                           // what we just wrote is not news
    });
    obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function start() {
    try { if (male()) { scan(document.body); document.title = text(document.title); } } catch (e) { }
  }

  /* ---- the choice in Settings ---- */
  var CK = '<span class="ck" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  function opt(c, v, title, ex) {
    return '<button type="button" data-gnd="' + v + '" aria-pressed="' + (c === v) + '"><b>' + title + CK + '</b><small data-gen-skip>' + ex + '</small></button>';
  }
  function html() {
    var c = g();
    return '<div class="card" id="gcard"><h3>' + (typeof ic === 'function' ? ic('chat') : '') + ' طريقة الكلام</h3>' +
      '<p class="mut" style="margin:0 0 4px">الصيغة اللي يكلمك فيها التطبيق والمساعد و' + (c === 'm' ? 'الرفيق الصغير' : 'الرفيقة الصغيرة') + '.</p>' +
      '<div class="idn" id="gnd" role="group" aria-label="طريقة الكلام">' +
      opt(c, 'f', 'مؤنث', 'اضغطي، اختاري، تقدرين') + opt(c, 'm', 'مذكر', 'اضغط، اختر، تقدر') + '</div></div>';
  }
  /* the choice is kept with her data, then the page starts again so that every word, sheet and label is drawn in the new form */
  function set(v) {
    v = v === 'm' ? 'm' : 'f';
    try { D.gen = v; save(); } catch (e) { return false; }
    try { NAT.haptic(0); } catch (e) { }
    setTimeout(function () { try { location.reload(); } catch (e) { } }, 80);
    return true;
  }
  function wire() {
    var box = document.getElementById('gnd');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-gnd]') : null, v, all, i;
      if (!b) return;
      v = b.getAttribute('data-gnd');
      if (v === g()) return;
      all = box.querySelectorAll('button');
      for (i = 0; i < all.length; i++) all[i].setAttribute('aria-pressed', all[i] === b ? 'true' : 'false');
      set(v);
    });
  }

  var api = {
    g: g, male: male, t: t, text: text, word: word, set: set, scan: scan, start: start,
    settingsHtml: function () { try { return html(); } catch (e) { return ''; } },
    wire: function () { try { wire(); } catch (e) { } },
    LIST: LIST
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  W.GEN = api;
  W.GT = GT;
  try {
    watch();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  } catch (e) { }
})(typeof window !== 'undefined' ? window : this);
