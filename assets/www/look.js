/* look.js (1.15.0): the + button shrinks and fades while the page is being scrolled down and comes back when she scrolls up or stops;
   the button of an empty page (data-empty-add) taps it for her.
   It never stops taking taps (a tap on a hidden button would land on the row under it).
   Everything else of the new look is CSS (look.css). Nothing here touches data. */
(function () {
  'use strict';
  var fab = document.getElementById('fab');
  if (!fab) return;
  var last = window.pageYOffset || 0, tm = 0;
  function show() { fab.classList.remove('away'); }
  window.addEventListener('scroll', function () {
    var y = window.pageYOffset || 0;
    if (y > last + 6 && y > 140) fab.classList.add('away');
    else if (y < last - 6 || y <= 140) show();
    last = y;
    clearTimeout(tm);
    tm = setTimeout(show, 1000);
  }, { passive: true });
  /* a new page always starts with the button in sight */
  window.addEventListener('hashchange', show);
  /* the button inside an empty page is the + button's twin: one tap, the same add sheet */
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-empty-add]') : null;
    if (b) fab.click();
  });
})();
