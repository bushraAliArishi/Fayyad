/* splash-gate.js (1.19.0): runs in the head, before the first picture is drawn.
   When the opening film is wanted it marks the page (data-spl on the root element). The style sheet then keeps the app out of sight behind the film's first picture,
   so nothing of the app flashes before the film. When the film is not wanted the page stays untouched and splash.js only removes the empty frame.
   The rules are the same as in splash.js: reduced motion off, the choice "every time / once a day / never" (default every time), the app's own motion switch on,
   and a portrait screen of phone or tablet size. Plain ES5.
   It reads the page's data the way native.js does: inside the phone app the WebView has no browser storage (DOM storage is off), so the keys are asked from the app's database
   through the bridge (window.SPNative.dbGet); in a browser they come from localStorage. A read that fails counts as "no choice made", which is the default (the film plays). */
(function (G) {
    'use strict';
    try {
        var d = G.document, N = G.SPNative || null, t = new Date();
        var rd = function (k) {
            try {
                if (N) {
                    var v = N.dbGet(k);
                    return v == null ? null : String(v);
                }
                return G.localStorage.getItem(k);
            }
            catch (e) {
                return null;
            }
        };
        var mode = rd('sp26spl');
        var day = t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate();
        var want = mode !== 'o' && !(mode === 'd' && rd('sp26spl.d') === day);
        if (want && G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches)
            want = false;
        if (want) {
            var vw = G.innerWidth, vh = G.innerHeight;
            if (vw && vh) {
                var s = Math.min(vw / 390, vh / 844);
                if (!(vw <= vh && vw / s <= 670))
                    want = false;
            }
        }
        if (want) {
            var raw = rd('sp26v2');
            if (raw && raw.indexOf('"mo":0') > -1) {
                var o = JSON.parse(raw);
                if (o && o.mo === 0)
                    want = false;
            }
        }
        if (want)
            d.documentElement.setAttribute('data-spl', '1');
    }
    catch (e) { }
})(window);
