/* shots_previews.js: the picture sheets that go into Fayyad-<version>-previews/ (the looks, drawn from the real modules; the goals and picker pictures come from the real app)
   usage: node shots_previews.js <out folder>   (the folder must exist; it writes 5-eight-looks.png ... 11-twelve-moods-wolf-stitch.png) */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const WWW = '/home/claude/fayyad-app/work/assets/www/';
const OUT = process.argv[2];
if (!OUT || !fs.existsSync(OUT)) { console.log('usage: node shots_previews.js <existing out folder>'); process.exit(2); }
const f64 = n => fs.readFileSync(WWW + 'fonts/' + n).toString('base64');
const FONTS = '@font-face{font-family:"PX";font-weight:600;src:url(data:font/woff2;base64,' + f64('ibm-plex-sans-arabic-arabic-600-normal.woff2') + ')}' +
  '@font-face{font-family:"PX";font-weight:700;src:url(data:font/woff2;base64,' + f64('ibm-plex-sans-arabic-arabic-700-normal.woff2') + ')}' +
  '@font-face{font-family:"PXL";font-weight:600;src:url(data:font/woff2;base64,' + f64('ibm-plex-sans-arabic-latin-600-normal.woff2') + ')}';
const BASE = FONTS + 'body{margin:0;background:#F6F2FB;color:#1E1536;font-family:"PX","PXL",sans-serif;font-weight:600}' +
  'h1{margin:0 0 4px;font-size:30px;font-weight:700}h1 small{display:block;font-size:15px;color:#4B2F86;margin-top:4px;direction:ltr;font-family:"PXL",sans-serif}' +
  '.w{padding:28px 30px 30px;display:inline-block}.n{font-size:17px;text-align:center;margin-top:6px;line-height:1.3}.n small{display:block;font-size:12px;color:#4B2F86;font-family:"PXL",sans-serif;direction:ltr}' +
  '.c .pt{display:block}.g{display:grid;gap:14px 12px;margin-top:20px;direction:rtl}.c{text-align:center}';

const SHEETS = [
  // [file, look letters, kind]
  { file: '5-eight-looks.png', kind: 'eight' },
  { file: '6-stitch-all-animals.png', kind: 'all', look: 't', ar: 'تطريز', en: 'Embroidery (cross-stitch in a hoop)' },
  { file: '7-weave-all-animals.png', kind: 'all', look: 'w', ar: 'سدو', en: 'Sadu weaving (a woven rug)' },
  { file: '8-mosaic-all-animals.png', kind: 'all', look: 'm', ar: 'فسيفساء', en: 'Mosaic (glazed tiles)' },
  { file: '9-glow-all-animals.png', kind: 'all', look: 'n', ar: 'وهج', en: 'Glow (lit from inside, at night)' },
  { file: '10-twelve-moods-camel-glow.png', kind: 'moods', look: 'n', ch: 'camel', ar: 'الجمل · وهج', en: 'The camel in Glow, twelve moods (the halo follows the mood)' },
  { file: '11-twelve-moods-wolf-stitch.png', kind: 'moods', look: 't', ch: 'wolf', ar: 'الذيبة · تطريز', en: 'The wolf in Embroidery, twelve moods (the cloth follows the mood)' }
];

(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const sh of SHEETS) {
    const pg = await b.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2 });
    pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.setContent('<!doctype html><meta charset="utf-8"><body></body>');
    for (const f of ['pet-art.js', 'pet-ch.js', 'pet-px.js', 'pet-dual.js', 'pet-looks.js', 'pet-looks2.js']) await pg.addScriptTag({ path: WWW + f });
    await pg.evaluate(({ sh, BASE }) => {
      const css = document.createElement('style'); css.textContent = PET.css + PET.pxcss + PET.lkcss + BASE; document.head.appendChild(css);
      const LK = { p: ['بكسل', 'Pixel'], d: ['حرير', 'Silk'], g: ['فصوص', 'Gems'], s: ['ملصق', 'Sticker'], t: ['تطريز', 'Embroidery'], w: ['سدو', 'Sadu weave'], m: ['فسيفساء', 'Mosaic'], n: ['وهج', 'Glow'] };
      const cell = (L, m, ch, size, u) => '<div class="c" style="width:' + size + 'px"><div style="width:' + size + 'px;height:' + size + 'px">' + PET.paint(L, m, { ch, uid: u }).replace('<svg ', '<svg style="width:100%;height:100%" ') + '</div>';
      let h = '<div class="w">';
      if (sh.kind === 'eight') {
        const rows = ['camel', 'wolf', 'ostrich', 'falcon'], names = { camel: 'جمل', wolf: 'ذيب', ostrich: 'نعامة', falcon: 'صقر' };
        h += '<h1>ثمانية أشكال لكل حيوان<small>Eight looks for every animal</small></h1><div class="g" style="grid-template-columns:repeat(8,150px)">';
        for (const L of 'pdgstwmn') h += '<div class="n" style="margin:0">' + LK[L][0] + '<small>' + LK[L][1] + '</small></div>';
        for (const ch of rows) for (const L of 'pdgstwmn') h += cell(L, 3, ch, 150, 'e' + L + ch) + '</div>';
        h += '</div>';
      } else if (sh.kind === 'all') {
        const ids = PET.chars();
        h += '<h1>' + sh.ar + ' · كل الحيوانات الـ 23<small>' + sh.en + ' · all 23 characters</small></h1><div class="g" style="grid-template-columns:repeat(6,190px)">';
        for (const c of ids) h += cell(sh.look, 3, c.id, 190, 'a' + c.id) + '<div class="n">' + c.name + '</div></div>';
        h += '</div>';
      } else {
        h += '<h1>' + sh.ar + '<small>' + sh.en + '</small></h1><div class="g" style="grid-template-columns:repeat(6,200px)">';
        for (let m = 1; m <= 12; m++) h += cell(sh.look, m, sh.ch, 200, 'm' + m) + '</div>';
        h += '</div>';
      }
      document.body.innerHTML = h + '</div>';
    }, { sh, BASE });
    await pg.waitForTimeout(700);
    await pg.locator('.w').screenshot({ path: path.join(OUT, sh.file) });
    await pg.close();
    console.log('wrote', sh.file);
  }
  console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors');
  await b.close();
})();
