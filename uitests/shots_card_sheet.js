/* shots_card_sheet.js <existing out folder>: the month card in all eight looks (real app screenshots from shots_looks.js) -> 13-month-card-eight-looks.png */
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const WWW = '/home/claude/fayyad-app/work/assets/www/', SH = '/home/claude/fayyad-app/uitests/shots/looks/', OUT = process.argv[2];
if (!OUT || !fs.existsSync(OUT)) { console.log('usage: node shots_card_sheet.js <existing out folder>'); process.exit(2); }
const f64 = n => fs.readFileSync(WWW + 'fonts/' + n).toString('base64');
const CSS = '@font-face{font-family:"PX";font-weight:600;src:url(data:font/woff2;base64,' + f64('ibm-plex-sans-arabic-arabic-600-normal.woff2') + ')}' +
  '@font-face{font-family:"PX";font-weight:700;src:url(data:font/woff2;base64,' + f64('ibm-plex-sans-arabic-arabic-700-normal.woff2') + ')}' +
  '@font-face{font-family:"PXL";font-weight:600;src:url(data:font/woff2;base64,' + f64('ibm-plex-sans-arabic-latin-600-normal.woff2') + ')}' +
  'body{margin:0;background:#F6F2FB;color:#1E1536;font-family:"PX","PXL",sans-serif;font-weight:600}.w{display:inline-block;padding:28px 30px 30px}' +
  'h1{margin:0 0 4px;font-size:30px;font-weight:700}h1 small{display:block;font-size:15px;color:#4B2F86;margin-top:4px;direction:ltr;font-family:"PXL",sans-serif}' +
  '.g{display:grid;grid-template-columns:repeat(2,366px);gap:22px 18px;margin-top:20px;direction:rtl}.c img{display:block;width:366px;border-radius:14px}' +
  '.n{font-size:17px;margin-top:6px;text-align:center}.n small{font-size:12px;color:#4B2F86;font-family:"PXL",sans-serif;margin-inline-start:8px}';
const LK = [['p', 'بكسل', 'Pixel'], ['d', 'حرير', 'Silk'], ['g', 'فصوص', 'Gems'], ['s', 'ملصق', 'Sticker'], ['t', 'تطريز', 'Embroidery'], ['w', 'سدو', 'Sadu weave'], ['m', 'فسيفساء', 'Mosaic'], ['n', 'وهج', 'Glow']];
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 2 });
  let h = '<div class="w"><h1>بطاقة الشهر بالأشكال الثمانية<small>The month card in all eight looks</small></h1><div class="g">';
  for (const [k, ar, en] of LK) { const d = fs.readFileSync(SH + 'app-card-' + k + '.png').toString('base64'); h += '<div class="c"><img src="data:image/png;base64,' + d + '"><div class="n">' + ar + '<small>' + en + '</small></div></div>'; }
  h += '</div></div>';
  await pg.setContent('<!doctype html><meta charset="utf-8"><style>' + CSS + '</style><body>' + h + '</body>'); await pg.waitForTimeout(500);
  await pg.locator('.w').screenshot({ path: path.join(OUT, '13-month-card-eight-looks.png') }); await b.close(); console.log('ok');
})();
