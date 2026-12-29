/* looks.sheet.js: draws characters x moods in one look on a plain page and screenshots it, for looking at the new looks without the app.
   usage: node looks.sheet.js <look letters, e.g. t> <size px> <chars, comma> <moods, comma> <out png> [lite] [still]
   (a look can be several letters: they are drawn one after the other, side by side) */
const { chromium } = require('playwright');
const path = require('path');
const WWW = '/home/claude/fayyad-app/work/assets/www/';
(async () => {
  const [looks, size, chars, moods, out, ...flags] = process.argv.slice(2);
  const lite = flags.includes('lite'), still = flags.includes('still');
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.setContent('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#ECE7F7"></body>');
  for (const f of ['pet-art.js', 'pet-ch.js', 'pet-px.js', 'pet-dual.js', 'pet-looks.js', 'pet-looks2.js']) await pg.addScriptTag({ path: WWW + f });
  await pg.evaluate(({ looks, size, chars, moods, lite, still }) => {
    const css = document.createElement('style'); css.textContent = PET.css + PET.pxcss + PET.lkcss + '.c{display:inline-block;margin:4px;vertical-align:top;text-align:center;font:10px sans-serif;color:#333}.c .pt{display:block;width:' + size + 'px;height:' + size + 'px}' + (still ? '.pt,.pt *{animation:none!important}' : '');
    document.head.appendChild(css);
    const ids = chars === 'all' ? PET.chars().map(c => c.id) : chars.split(','), ms = moods.split(',').map(Number);
    let h = '';
    for (const ch of ids) { h += '<div style="white-space:nowrap">'; for (const L of looks.split('')) for (const m of ms) h += '<span class="c">' + PET.paint(L, m, { ch, uid: 's' + L + ch, lite }) + '</span>'; h += '</div>'; }
    document.body.innerHTML = h;
  }, { looks, size: +size, chars, moods, lite, still });
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: out, fullPage: true });
  console.log('wrote', out, errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors');
  await b.close();
})();
