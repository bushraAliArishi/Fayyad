// Test-only guard for the fake phone database (not shipped, not part of the app).
// Chromium (headless, file:// pages) sometimes drops what a page script wrote to sessionStorage when the page reloads
// (probe in /home/claude/scratch/dbg/probe: about 1 run in 4, with no app code involved), so the fake database comes back one or two saves behind.
// The phone's real database is native and does not do this. This keeps a copy of the fake database plus a write counter in window.name,
// which survives a reload, and puts it back when the reloaded page starts with fewer writes than the copy has.
// Reads and writes still go to the same fake as before; the app's code is not touched.
module.exports = function dbguard() {
  var KEY = '__fakedb', NKEY = '__fakedb_n', N = window.SPNative;
  if (!N || !N.dbSet || N.__guarded) return;
  N.__guarded = 1;
  var n = 0, m = null;
  try { n = +sessionStorage.getItem(NKEY) || 0; } catch (e) { }
  try { m = JSON.parse(window.name || 'null'); } catch (e) { m = null; }
  if (m && typeof m === 'object' && typeof m.db === 'string' && m.n > n) {
    try { sessionStorage.setItem(KEY, m.db); sessionStorage.setItem(NKEY, String(m.n)); n = m.n; } catch (e) { }
  }
  var set = N.dbSet;
  N.dbSet = function (k, v) {
    var r = set.call(N, k, v);
    try { n++; sessionStorage.setItem(NKEY, String(n)); window.name = JSON.stringify({ n: n, db: sessionStorage.getItem(KEY) }); } catch (e) { }
    return r;
  };
};
