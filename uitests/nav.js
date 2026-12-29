// 1.18.0: the bar has five places (الشهر، الالتزامات، الخطة، التحليل، الإعدادات). The screens that share a place (ثوابت/أقساط, أهداف/مناسبات)
// and the pages of Settings are opened by route; goTab('g', '#some-id') opens the Settings page that holds #some-id (every page is in the DOM, only one is shown).
module.exports = function makeGoTab(page, settle) {
  const T = settle == null ? 150 : settle;
  return async function goTab(v, sel) {
    if (v === 'g') {
      await page.evaluate(() => go('g'));
      await page.waitForSelector('#mh', { state: 'attached' });
      if (sel) {
        const id = await page.evaluate(q => { const e = document.querySelector(q); const s = e && e.closest('[data-sgs]'); return s ? s.dataset.sgs : ''; }, sel);
        if (id) { await page.evaluate(i => go('g-' + i), id); await page.waitForSelector('#sgb', { state: 'attached' }); }
      }
    } else if (v === 'p' || v === 'e' || v === 'k') {
      await page.evaluate(r => go(r), v);
    } else {
      await page.click('nav button[data-v="' + v + '"]');
    }
    await page.waitForTimeout(T);
  };
};
