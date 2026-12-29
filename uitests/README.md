# Page tests

Browser tests (Playwright, Chromium) that drive the real page `assets/www/index.html`, and the scripts that break the app on purpose to prove the tests notice (`mutate_*.py`, engine in `mutlib.py`).

They are not part of the source zips and they were written for the sandbox layout:

- Default page: `file:///home/claude/fayyad-app/work/assets/www/index.html`. Several suites read `FAYYAD_PAGE` to override it, but 28 of the `.js` files still mention an absolute `/home/claude/...` path. The simplest setup is to clone this repository to `/home/claude/fayyad-app/work` and copy this folder to `/home/claude/fayyad-app/uitests`.
- Run one suite from inside this folder: `NODE_PATH=<global node_modules with playwright> PLAYWRIGHT_BROWSERS_PATH=<browsers folder> node <name>.ui.test.js`. Run suites one after the other, never two browsers at once.
- Screenshots go to `shots/` and logs to `logs/`; both are ignored by git.
- `fixtures/` holds sample inputs for the feeds the app reads (news, calendars, prices) and test pictures (`fixtures/make-pics.py` rebuilds the pictures).
- Three AI suites (`ai.ui.p.js`, `ai.ui.test.js`, `share.ui.test.js`) contain made-up key-shaped strings (they spell `test`, `abc`, `1234`) to prove that a typed key never leaks. `tools/secret_scan.py` flags them by shape; they are not real keys.
