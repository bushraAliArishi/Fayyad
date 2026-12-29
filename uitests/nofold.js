// Test helper (1.18.0). The Month folds its paid-up groups the first time it is shown, which hides their rows; the older suites tap those rows,
// so they ask the page to keep every group open. more.ui.test.js sets window.__keepFold to see the real folding.
module.exports = function nofold() {
  var cur;
  Object.defineProperty(window, 'MORE', {
    configurable: true,
    get: function () { return cur; },
    set: function (v) {
      cur = v;
      try {
        var f = v && v.fold;
        if (typeof f === 'function') v.fold = function () {
          f.apply(this, arguments);
          if (window.__keepFold) return;
          if (document.querySelector('#app .gh.fold')) v.toggleAll();
        };
      } catch (e) { }
    }
  });
};
