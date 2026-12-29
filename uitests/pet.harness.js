// Shared setup for the pet tests: the same fake phone bridge and fixtures as ui.test.js, read from that file so they never drift apart.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'ui.test.js'), 'utf8');
const m = src.match(/function fakeBridge\(fx\) \{[\s\S]*?\n\}\n/);
if (!m) throw new Error('fakeBridge not found in ui.test.js');
const fakeBridge = new Function('return ' + m[0])();
const rd = f => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
const MKFX = {};
for (const [k, f] of [['gold', 'gold-spot.json'], ['silver', 'silver-spot.json'], ['gc', 'yahoo-gc.json'], ['si', 'yahoo-si.json'],
  ['news-gold', 'news-gold.xml'], ['news-evil', 'news-evil.xml'], ['news-empty', 'news-empty.xml'], ['news-broken', 'news-broken.xml']]) MKFX[k] = rd(f);
const FX = { saudi: rd('saudi.ics'), muslim: rd('muslim.ics'), mk: MKFX };
module.exports = { fakeBridge, FX, PAGE: process.env.FAYYAD_PAGE || 'file:///home/claude/fayyad-app/work/assets/www/index.html', NOW: '2026-12-03T10:00:00+03:00', SHOTS: path.join(__dirname, 'shots') };
