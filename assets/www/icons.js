/* icons.js: the Fayyad icon set. Hand-drawn on a 24 grid: a soft outline in the text colour, a lavender wash behind it (.t),
   and one small gold detail (.a / .as) in almost every icon. The shapes borrow from Najdi buildings (the triangle
   crenellations of the house and the fort), Sadu weaving (diamonds, zigzag) and Islamic geometry (the eight-point star).
   Not emoji, not a library: ic('home') returns an inline <svg>. Old saved emoji are mapped to these names by icFrom().
   Everything here is drawn by us, so it is ours to ship (no licence to carry). */
(function () {
  var P = {};
  var STAR = 'M12.00 2.00 L14.93 4.93 L19.07 4.93 L19.07 9.07 L22.00 12.00 L19.07 14.93 L19.07 19.07 L14.93 19.07 L12.00 22.00 L9.07 19.07 L4.93 19.07 L4.93 14.93 L2.00 12.00 L4.93 9.07 L4.93 4.93 L9.07 4.93z';
  var T = function (d) { return '<path class="t" d="' + d + '"/><path d="' + d + '"/>'; };
  var ZIG = 'M4 10l2-3.5 2 3.5 2-3.5 2 3.5 2-3.5 2 3.5 2-3.5 2 3.5';

  /* ---- groups of the month page ---- */
  P.home = '<path class="t" d="' + ZIG + 'v11H4z"/><path d="' + ZIG + '"/><path d="M4 10v11M20 10v11M2.5 21h19"/>' +
    '<path class="a" d="M10.2 21v-4.3a1.8 1.8 0 0 1 3.6 0V21z"/><path class="a" d="M7 13l1.2 1.2L7 15.4l-1.2-1.2zM17 13l1.2 1.2-1.2 1.2-1.2-1.2z"/>';
  P.receipt = T('M6 3.5h12V21l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z') + '<path d="M9.5 8h5M9.5 11.5h5"/><path class="as" d="M9.5 15h2.6"/>';
  P.repeat = '<path d="M4.5 12a7.5 7.5 0 0 1 12.8-5.3l2.2 2"/><path d="M19.5 4v4.7h-4.7"/><path d="M19.5 12a7.5 7.5 0 0 1-12.8 5.3l-2.2-2"/><path d="M4.5 20v-4.7h4.7"/>' +
    '<path class="a" d="M12 9.6l2.4 2.4-2.4 2.4-2.4-2.4z"/>';
  P.car = T('M3 12.8A2 2 0 0 1 5 11h14a2 2 0 0 1 2 2v3.2a.8.8 0 0 1-.8.8H3.8a.8.8 0 0 1-.8-.8z') +
    '<path d="M6.5 11l1.7-3.7a1.6 1.6 0 0 1 1.5-1h4.6a1.6 1.6 0 0 1 1.5 1L17.5 11"/><path class="a" d="M9.4 8.2l-.9 2.2h6.9l-.9-2.2z"/>' +
    '<circle class="f" cx="7.5" cy="17.4" r="2.2"/><circle class="f" cx="16.5" cy="17.4" r="2.2"/><path class="a" d="M18.6 13.1h1.5v1.5h-1.5z"/>';
  P.card = '<rect class="t" x="3" y="5.5" width="18" height="13" rx="2.8"/><rect x="3" y="5.5" width="18" height="13" rx="2.8"/><path d="M3 10.2h18"/>' +
    '<path class="as" d="M6.5 14.8h2M10.2 14.8h2M13.9 14.8h2"/>';
  P.swap = '<path d="M16.5 4.5L20 8l-3.5 3.5M20 8H8"/><path d="M7.5 12.5L4 16l3.5 3.5M4 16h12"/><circle class="a" cx="5.2" cy="8" r="1.5"/><circle class="a" cx="18.8" cy="16" r="1.5"/>';
  P.food = T('M4.5 17.5a7.5 7.5 0 0 1 15 0z') + '<path d="M2.8 17.5h18.4M7 20.5h10M12 10V8.6"/><circle class="a" cx="12" cy="7.6" r="1.3"/><path class="as" d="M8.3 13.4a4.6 4.6 0 0 1 2.3-2.2"/>';
  P.care = T('M12 20.5C6.3 16.9 3.5 13.6 3.5 10a4.4 4.4 0 0 1 8.5-1.7A4.4 4.4 0 0 1 20.5 10c0 3.6-2.8 6.9-8.5 10.5z') + '<path class="as" d="M12 9.8v4.4M9.8 12h4.4"/>';
  P.shop = T('M5.8 8.2h12.4l1.1 12.3H4.7z') + '<path d="M9 8.2V7a3 3 0 0 1 6 0v1.2"/><path class="a" d="M12 12.2l1.9 1.9-1.9 1.9-1.9-1.9z"/>';
  P.save = '<path class="t" d="M5 14.6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v5.2c0 1.5-3.1 2.7-7 2.7s-7-1.2-7-2.7z"/><ellipse cx="12" cy="14.6" rx="7" ry="2.8"/>' +
    '<path d="M5 14.6v5.2c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7v-5.2M5 17.2c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7M12 11.8V6.4"/><path class="a" d="M12 9.2c0-2.6 1.7-4.4 4.6-4.6 0 2.7-1.8 4.6-4.6 4.6zM12 11c0-2-1.4-3.4-3.8-3.6 0 2 1.4 3.6 3.8 3.6z"/>';
  P.balloon = T('M12 3.5c3.3 0 5.7 2.5 5.7 5.8 0 3.5-2.6 6.2-5.7 7.5-3.1-1.3-5.7-4-5.7-7.5C6.3 6 8.7 3.5 12 3.5z') +
    '<path d="M10.8 17.4h2.4L12 16.8zM12 17.4c-.9 1.2-.9 2.4.3 3.6"/><path class="as" d="M9 7.8a3.2 3.2 0 0 1 1.7-1.7"/>';
  P.give = '<path class="t" d="M3.5 14.5c1.3 3.4 4.6 5.5 8.5 5.5s7.2-2.1 8.5-5.5z"/><path d="M3.5 14.5c1.3 3.4 4.6 5.5 8.5 5.5s7.2-2.1 8.5-5.5"/>' +
    '<path class="a" d="M12 11.6c-2.9-1.7-4.6-3.2-4.6-5a2.4 2.4 0 0 1 4.6-1 2.4 2.4 0 0 1 4.6 1c0 1.8-1.7 3.3-4.6 5z"/>';
  P.gift = '<rect class="t" x="4" y="10.5" width="16" height="10" rx="1.6"/><rect x="4" y="10.5" width="16" height="10" rx="1.6"/><rect x="3" y="7.2" width="18" height="3.3" rx="1.2"/>' +
    '<path class="as" d="M12 7.2v13.3"/><path d="M12 7.2C10.6 4.4 7.4 4.6 7.9 6.4c.4 1.2 2.5 1 4.1.8M12 7.2c1.4-2.8 4.6-2.6 4.1-.8-.4 1.2-2.5 1-4.1.8"/>';
  P.box = '<path class="t" d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2z"/><path class="a" style="opacity:.5" d="M4 7.2L12 3l8 4.2-8 4.3z"/><path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2zM4 7.2l8 4.3 8-4.3M12 11.5V21"/>';

  /* ---- the app itself ---- */
  P.gear = '<path class="t" d="' + STAR + '"/><path d="' + STAR + '"/><circle class="a" cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="3"/>';
  P.eye = T('M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12z') + '<circle class="a" cx="12" cy="12" r="2.8"/>';
  P['eye-off'] = T('M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12z') + '<circle class="a" cx="12" cy="12" r="2.8"/><path d="M4.5 4.5l15 15"/>';
  P.lock = '<rect class="t" x="5" y="10.5" width="14" height="10" rx="2.6"/><rect x="5" y="10.5" width="14" height="10" rx="2.6"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/><path class="a" d="M12 13.9l1.5 1.5-1.5 1.5-1.5-1.5z"/>';
  P.bell = T('M6 17.5v-6a6 6 0 0 1 12 0v6l1.6 1.6H4.4z') + '<path d="M10 21.5a2 2 0 0 0 4 0"/><circle class="a" cx="12" cy="3.6" r="1.2"/>';
  P['bell-off'] = T('M6 17.5v-6a6 6 0 0 1 12 0v6l1.6 1.6H4.4z') + '<path d="M10 21.5a2 2 0 0 0 4 0"/><path d="M4.5 4.5l15 15"/>';
  P.calendar = '<rect class="t" x="3.5" y="5" width="17" height="15.5" rx="3"/><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v3.6M16 3v3.6"/><path class="a" d="M12 12.8l1.8 1.8-1.8 1.8-1.8-1.8z"/>';
  P.alarm = '<circle class="t" cx="12" cy="13" r="8"/><circle cx="12" cy="13" r="8"/><path d="M12 8.6V13l3 1.8M4.6 4.4l-2 2M19.4 4.4l2 2"/><circle class="a" cx="12" cy="13" r="1.3"/>';
  P.hourglass = T('M7.5 3.5h9c0 4-2.6 5.6-4.5 8.5 1.9 2.9 4.5 4.5 4.5 8.5h-9c0-4 2.6-5.6 4.5-8.5C10.1 9.1 7.5 7.5 7.5 3.5z') + '<path d="M6 3.5h12M6 20.5h12"/><path class="a" d="M9.7 19.2h4.6L12 16.4z"/>';
  P.pin = T('M8.8 3.5h6.4l-.9 5.4 3 3.3H6.7l3-3.3z') + '<path d="M12 12.2v8.3"/><circle class="a" cx="12" cy="6.2" r="1.1"/>';
  P.chat = T('M5 4.5h14a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-7.2L7 20.5V17H5a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z') + '<path class="as" style="stroke-width:2.6" d="M8 10.8h.01M12 10.8h.01M16 10.8h.01"/>';
  P.link = '<path class="as" d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>';
  P.warn = T('M12 3.6l9.4 16.4H2.6z') + '<path class="as" d="M12 9.8v4.6"/><circle class="a" cx="12" cy="17.2" r="1.2"/>';
  P.game = T('M7.2 7.5h9.6a4.6 4.6 0 0 1 4.5 5.6l-.9 4a2.7 2.7 0 0 1-4.5 1.3l-2.1-2.2H10.2l-2.1 2.2a2.7 2.7 0 0 1-4.5-1.3l-.9-4a4.6 4.6 0 0 1 4.5-5.6z') + '<path d="M8 10.5v3.4M6.3 12.2h3.4"/><circle class="a" cx="15.4" cy="11.2" r="1"/><circle class="a" cx="17.6" cy="13.4" r="1"/>';
  P.sparkle = T('M10.5 3.5c.6 4.6 2.6 6.6 7.2 7.2-4.6.6-6.6 2.6-7.2 7.2-.6-4.6-2.6-6.6-7.2-7.2 4.6-.6 6.6-2.6 7.2-7.2z') +
    '<path class="a" d="M18.5 15.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3z"/>';
  P.calc = '<rect class="t" x="5" y="3" width="14" height="18" rx="2.8"/><rect x="5" y="3" width="14" height="18" rx="2.8"/><rect class="a" x="8" y="6" width="8" height="3.6" rx="1"/>' +
    '<path style="stroke-width:2.4" d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01"/>';
  P.banknote = '<rect class="t" x="2.5" y="6" width="19" height="12" rx="2.6"/><rect x="2.5" y="6" width="19" height="12" rx="2.6"/><circle class="a" cx="12" cy="12" r="2.8"/><path style="stroke-width:2.4" d="M6 10h.01M18 14h.01"/>';
  P.broom = '<path class="t" d="M10.44 8.04l4.52 4.52-4.81 6.49-6.22-6.2z"/><path d="M10.44 8.04l4.52 4.52-4.81 6.49-6.22-6.2zM19.5 3.5l-6.3 6.3M9.6 13.4l-2.2 2.2M12 15.2l-2 2.6"/><path class="as" style="stroke-width:2.6" d="M10.44 8.04l4.52 4.52"/>';
  P.fuel = '<rect class="t" x="4.5" y="3.5" width="9.5" height="17" rx="2.2"/><rect x="4.5" y="3.5" width="9.5" height="17" rx="2.2"/><rect class="a" x="7" y="6.2" width="4.5" height="3.2" rx=".8"/>' +
    '<path d="M14 9.5h1.8a2 2 0 0 1 2 2v5a1.6 1.6 0 0 0 3.2 0V9l-2.6-2.6M3 20.5h12.5"/>';
  P.backup = '<path class="t" d="M3.5 15.5h17v3a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M3.5 15.5v3a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-3"/><path class="as" d="M12 3.5v10.5M7.8 10l4.2 4.2 4.2-4.2"/>';
  P.refresh = '<path d="M20 11a8 8 0 1 0-2.4 5.7"/><path d="M20 4.5V11h-6.5"/><path class="a" d="M12 9.7l2.3 2.3-2.3 2.3L9.7 12z"/>';
  P.party = '<path class="t" d="M3.5 20.5l4-12 8.5 8z"/><path d="M3.5 20.5l4-12 8.5 8z"/><path class="as" d="M6.4 14.4l4.9 4.9"/><path d="M12.5 4v2M18 7l-1.4 1.4M20.5 12.5h-2"/><circle class="a" cx="15.6" cy="4.8" r="1.1"/><circle class="a" cx="19.6" cy="9.2" r="1"/>';
  P.check = '<path d="M5 12.8l4.4 4.4L19 7"/>';
  P.target = '<circle class="t" cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.4"/><circle class="a" cx="12" cy="12" r="1.5"/>';
  P.chart = '<path d="M3.5 20.5h17"/><rect class="t" x="5" y="12" width="3.6" height="8.5" rx="1"/><rect x="5" y="12" width="3.6" height="8.5" rx="1"/><rect class="t" x="10.2" y="6.5" width="3.6" height="14" rx="1"/><rect x="10.2" y="6.5" width="3.6" height="14" rx="1"/>' +
    '<rect class="a" x="15.4" y="9.5" width="3.6" height="11" rx="1"/>';

  /* ---- occasions and events ---- */
  P.crescent = T('M20 14.6A8.5 8.5 0 1 1 9.4 4a7 7 0 0 0 10.6 10.6z') + '<path class="a" d="M17.2 3.4l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z"/>';
  P.dua = '<circle class="k" cx="8.01" cy="14.15" r="1.25"/><circle class="k" cx="5.89" cy="10.48" r="1.25"/><circle class="k" cx="6.63" cy="6.30" r="1.25"/><circle class="k" cx="9.88" cy="3.57" r="1.25"/><circle class="k" cx="14.12" cy="3.57" r="1.25"/><circle class="k" cx="17.37" cy="6.30" r="1.25"/><circle class="k" cx="18.11" cy="10.48" r="1.25"/><circle class="k" cx="15.99" cy="14.15" r="1.25"/><circle class="t" cx="12" cy="15.7" r="1.9"/><circle cx="12" cy="15.7" r="1.9"/><path class="a" d="M10.5 22.2l1.5-4.2 1.5 4.2z"/><path class="a" d="M12 6.9l.9 1.5 1.5.9-1.5.9-.9 1.5-.9-1.5-1.5-.9 1.5-.9z"/>';
  P.book = T('M12 6.8C9.8 5 6.5 4.6 3.5 5.3V18c3-.7 6.3-.3 8.5 1.5 2.2-1.8 5.5-2.2 8.5-1.5V5.3c-3-.7-6.3-.3-8.5 1.5z') + '<path d="M12 6.8v12.7"/><path class="a" d="M16 5.2v4.6l1.5-1.1L19 9.8V5.1z"/>';
  P.mosque = '<path class="t" d="M5.5 13.5h13V21h-13z"/><path d="M7 13.5a5 5 0 0 1 10 0M5.5 13.5V21M18.5 13.5V21M2.5 21h19M12 8.5V6.2"/>' +
    '<path d="M3 21v-8.6l1.1-1.9 1.1 1.9V21M18.8 21v-8.6l1.1-1.9 1.1 1.9V21"/><path class="a" d="M12 2.9a1.7 1.7 0 1 0 1.7 2.4 1.4 1.4 0 0 1-1.7-2.4z"/><path class="a" d="M10.6 21v-2.8a1.4 1.4 0 0 1 2.8 0V21z"/>';
  P.mountain = T('M2.8 19.5l6.2-10.2 3.4 5.4 2.4-3.4 6.4 8.2z') + '<path class="a" d="M17.4 4.6l1.2 1.2-1.2 1.2-1.2-1.2z"/>';
  P.sheep = '<path class="t" d="M5.6 12.2a3.2 3.2 0 0 1 4.4-3 3.3 3.3 0 0 1 5.6 1.2 3 3 0 0 1 1.1 5.6H7a3 3 0 0 1-1.4-3.8z"/><path d="M5.6 12.2a3.2 3.2 0 0 1 4.4-3 3.3 3.3 0 0 1 5.6 1.2 3 3 0 0 1 1.1 5.6H7a3 3 0 0 1-1.4-3.8z"/><path d="M8.4 16.2v3.8M14 16.2v3.8"/>' +
    '<path class="k" d="M16.6 9.6c1.9-.7 3.9.4 3.9 2.3 0 1.6-1 2.8-2.4 3.1l-1.5.2z"/><path class="k" d="M17 10.3l-1.4-1.5 2.3-.1z"/><circle class="a" cx="18.9" cy="11.7" r=".75"/>';
  P.kaaba = '<rect class="kb" x="5" y="5" width="14" height="15.5" rx="1.5"/><rect x="5" y="5" width="14" height="15.5" rx="1.5"/>' +
    '<path class="as" style="stroke-width:2.2;stroke-linecap:butt" d="M5 10h14"/><path class="a" d="M12.6 20.5v-5.6h2.8v5.6z"/>';
  P.fort = '<path class="t" d="M3 21V12.5h5V8l2-2.5L12 8l2-2.5L16 8v4.5h5V21z"/><path d="M3 21V12.5h5V8l2-2.5L12 8l2-2.5L16 8v4.5h5V21zM2 21h20"/><path class="a" d="M10.6 21v-3.2a1.4 1.4 0 0 1 2.8 0V21z"/><path class="a" d="M12 11.2l1.1 1.1-1.1 1.1-1.1-1.1z"/>';
  P.flag = '<path d="M5.5 21V3.5"/>' + T('M5.5 4.5h14v10h-14z') + '<path class="as" d="M8.8 11.4h7.6"/><path class="a" d="M8.2 9.8h1.5v3.2H8.2z"/>';
  P.tag = T('M3.5 12.6V4.6a1 1 0 0 1 1-1h8l8 8a1.4 1.4 0 0 1 0 2l-6.6 6.6a1.4 1.4 0 0 1-2 0z') + '<circle class="a" cx="8" cy="8" r="1.5"/>';
  P.laptop = '<rect class="t" x="5" y="5" width="14" height="10" rx="1.6"/><rect x="5" y="5" width="14" height="10" rx="1.6"/><path d="M2.5 18.5h19"/><path class="as" d="M8.6 9.8h6.8"/>';
  P.books = '<rect class="t" x="4" y="4.5" width="4.2" height="16" rx="1"/><rect x="4" y="4.5" width="4.2" height="16" rx="1"/><rect class="t" x="9.8" y="7" width="4.2" height="13.5" rx="1"/><rect x="9.8" y="7" width="4.2" height="13.5" rx="1"/>' +
    '<path class="as" d="M9.8 11.4H14"/><g transform="rotate(-16 18.5 20)"><rect class="t" x="16.4" y="5.5" width="4.2" height="15" rx="1"/><rect x="16.4" y="5.5" width="4.2" height="15" rx="1"/></g>';
  P.ferris = '<circle class="t" cx="12" cy="10.5" r="7.2"/><circle cx="12" cy="10.5" r="7.2"/><path d="M12 3.3v14.4M4.8 10.5h14.4M6.9 5.4l10.2 10.2M17.1 5.4L6.9 15.6M12 10.5L7.4 21M12 10.5l4.6 10.5M5.5 21h13"/>' +
    '<circle class="a" cx="12" cy="10.5" r="1.6"/><circle class="a" cx="12" cy="3.3" r="1.1"/><circle class="a" cx="19.2" cy="10.5" r="1.1"/><circle class="a" cx="12" cy="17.7" r="1.1"/><circle class="a" cx="4.8" cy="10.5" r="1.1"/>';
  P.cake = '<path class="t" d="M5.5 20.5V14a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5v6.5z"/><path d="M3.5 20.5h17M5.5 20.5V14a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5v6.5M5.5 16.3c1.2 1.3 2.4 1.3 3.5 0s2.3-1.3 3.5 0 2.3 1.3 3.5 0 2.4-1.3 2.5 0M9 12.5V9.8M12 12.5V9.3M15 12.5V9.8"/>' +
    '<path class="a" d="M9 6.2c.9.8.9 1.7 0 2.4-.9-.7-.9-1.6 0-2.4zM12 5.7c.9.8.9 1.7 0 2.4-.9-.7-.9-1.6 0-2.4zM15 6.2c.9.8.9 1.7 0 2.4-.9-.7-.9-1.6 0-2.4z"/>';
  P.ring = '<circle class="t" cx="12" cy="14.6" r="6"/><circle cx="12" cy="14.6" r="6"/><path class="a" d="M12 2.8l2.6 3.2L12 9.2 9.4 6z"/><path d="M12 2.8l2.6 3.2L12 9.2 9.4 6z"/>';
  P.grad = T('M2.5 9.5L12 5l9.5 4.5L12 14z') + '<path d="M6.5 11.8V16c1.5 1.6 3.4 2.6 5.5 2.6s4-1 5.5-2.6v-4.2"/><path class="as" d="M21.5 9.5v5.2"/><circle class="a" cx="21.5" cy="15.8" r="1.2"/>';
  P.baby = '<rect class="t" x="7.8" y="9" width="8.4" height="12" rx="2.6"/><rect x="7.8" y="9" width="8.4" height="12" rx="2.6"/><path d="M9.2 9l.6-2.2h4.4l.6 2.2"/><path class="a" d="M10.4 6.8V5a1.6 1.6 0 0 1 3.2 0v1.8z"/><path class="as" d="M7.8 13h3M7.8 16h3"/>';
  P.plane = '<g transform="translate(12 12) rotate(45) scale(.82) translate(-12 -12)" style="stroke-width:2.05"><path class="t" d="M12 2.4c1.05 0 1.9 1.1 1.9 2.6v4.3l7.6 4.5V16l-7.6-2.3v3.6l2.3 1.6v1.9L12 19.6l-4.2 1.2v-1.9l2.3-1.6v-3.6L2.5 16v-2.2l7.6-4.5V5c0-1.5.85-2.6 1.9-2.6z"/><path d="M12 2.4c1.05 0 1.9 1.1 1.9 2.6v4.3l7.6 4.5V16l-7.6-2.3v3.6l2.3 1.6v1.9L12 19.6l-4.2 1.2v-1.9l2.3-1.6v-3.6L2.5 16v-2.2l7.6-4.5V5c0-1.5.85-2.6 1.9-2.6z"/><path class="as" d="M12 5.8v2.6"/></g>';

  /* ---- markets, news, learning ---- */
  P.gold = '<path class="t" style="fill:rgba(216,182,106,.4)" d="M3 18.5l2.3-7h13.4l2.3 7z"/><path d="M3 18.5l2.3-7h13.4l2.3 7zM5.3 11.5l1.4-3.8h10.6l1.4 3.8"/><path class="a" d="M12 13.1l1.5 1.5-1.5 1.5-1.5-1.5z"/>';
  P.silver = '<circle class="t" cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5.3" style="stroke-dasharray:1.1 2.1"/><path style="fill:#9BA6BA" class="a" d="M12 8.8l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z"/>';
  P['trend-up'] = '<path d="M3.5 17l5.5-6 3.8 3.8L20.5 6.5"/><path class="as" d="M15 6.5h5.5V12"/>';
  P['trend-down'] = '<path d="M3.5 7l5.5 6 3.8-3.8 7.7 7.3"/><path class="as" d="M15 17.5h5.5V12"/>';
  P['caret-up'] = '<path class="k" d="M12 6.5l6.5 10h-13z"/>';
  P['caret-down'] = '<path class="k" d="M12 17.5l-6.5-10h13z"/>';
  P.news = '<rect class="t" x="3.5" y="4.5" width="17" height="15" rx="2.6"/><rect x="3.5" y="4.5" width="17" height="15" rx="2.6"/><rect class="a" x="6.5" y="7.5" width="5" height="4" rx=".8"/><path d="M13.5 8h4M13.5 11h4M6.5 14.5h11M6.5 17h7"/>';
  P.bulb = T('M12 3.2a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.1v1h5v-1c0-.8.4-1.5 1.1-2.1A6 6 0 0 0 12 3.2z') + '<path d="M9.8 20.4h4.4M10.6 18.6h2.8"/><path class="as" d="M12 7.6v3.8"/>';
  P.shield = T('M12 3l7.5 3v5.4c0 4.4-3.1 8.1-7.5 9.6-4.4-1.5-7.5-5.2-7.5-9.6V6z') + '<path class="a" d="M12 8.6l2.2 2.2-2.2 2.2-2.2-2.2z"/>';
  P.key = '<circle class="t" cx="8" cy="14.5" r="4.2"/><circle cx="8" cy="14.5" r="4.2"/><circle class="a" cx="8" cy="14.5" r="1.3"/><path d="M11.2 11.6L20 3.5M16.6 7l2.6 2.6M14 9.4l1.9 1.9"/>';
  P.send = T('M21 3.5L3 10.8l7 2.9 2.9 7z') + '<path class="as" d="M10 13.7L21 3.5"/>';
  P.learn = P.book;
  P.plus = '<path d="M12 5v14M5 12h14"/>';
  P.close = '<path d="M6 6l12 12M18 6L6 18"/>';
  P.yarn = '<circle class="t" cx="11.2" cy="11.2" r="7.7"/><circle cx="11.2" cy="11.2" r="7.7"/>' +
    '<path d="M3.50 11.34Q9.36 8.58 13.97 4.01M4.89 15.62Q12.00 12.35 17.51 6.78M8.43 18.39Q14.30 15.62 18.90 11.06"/>' +
    '<path class="as" d="M16.4 17.4c2.2.2 3.6 1.4 4 3.3-1.6-.8-3-.4-3.9.9"/>';
  P.pen = T('M4.6 19.4l.9-4.2L16 4.7a1.9 1.9 0 0 1 2.7 0l.6.6a1.9 1.9 0 0 1 0 2.7L8.8 18.5z') + '<path d="M14.2 6.5l3.3 3.3"/><path class="a" d="M4.6 19.4l.9-4.2 3.3 3.3z"/>';
  P.backspace = T('M9.2 6h9.3a1.7 1.7 0 0 1 1.7 1.7v8.6a1.7 1.7 0 0 1-1.7 1.7H9.2L3.6 12z') + '<path class="as" d="M12.6 9.6l4.8 4.8M17.4 9.6l-4.8 4.8"/>';

  /* ---- old emoji (saved by earlier versions in custom events) -> icon names ---- */
  var EMO2IC = {
    '\u{1F382}': 'cake', '\u{1F381}': 'gift', '\u{1F48D}': 'ring', '\u{1F393}': 'grad', '\u{1F476}': 'baby', '✈': 'plane',
    '\u{1F3E0}': 'home', '\u{1F4C5}': 'calendar', '\u{1F319}': 'crescent', '\u{1F932}': 'dua', '\u{1F4D6}': 'book', '\u{1F54C}': 'mosque',
    '✨': 'sparkle', '\u{1F389}': 'party', '⛰': 'mountain', '\u{1F411}': 'sheep', '\u{1F54B}': 'kaaba', '\u{1F3F0}': 'fort',
    '\u{1F1F8}\u{1F1E6}': 'flag', '\u{1F6CD}': 'shop', '\u{1F4BB}': 'laptop', '\u{1F3F7}': 'tag', '\u{1F4DA}': 'books', '\u{1F3A1}': 'ferris',
    '\u{1F514}': 'bell', '\u{1F515}': 'bell-off', '\u{1F501}': 'repeat', '\u{1F504}': 'refresh', '\u{1F512}': 'lock', '\u{1F4CC}': 'pin',
    '\u{1F4B5}': 'banknote', '⛽': 'fuel', '\u{1F9F9}': 'broom', '\u{1F4B0}': 'save', '\u{1F388}': 'balloon', '\u{1F9FE}': 'receipt',
    '\u{1F697}': 'car', '\u{1F4B3}': 'card', '\u{1F91D}': 'swap', '\u{1F37D}': 'food', '\u{1F486}': 'care', '\u{1F9F6}': 'yarn', '\u{1F4E6}': 'box'
  };
  /* name or old emoji (with or without the emoji variation selector) -> icon name; anything unknown becomes 'calendar' */
  window.icFrom = function (x) {
    if (x == null) return 'calendar';
    x = String(x);
    if (Object.prototype.hasOwnProperty.call(P, x)) return x;
    var k = x.replace(/️/g, '');
    return Object.prototype.hasOwnProperty.call(EMO2IC, k) ? EMO2IC[k] : 'calendar';
  };

  window.IC = P;
  /* ic('home') or ic('home', 's') -> inline svg; extra class names go on the svg. An unknown name gives '' (no throw). */
  window.ic = function (n, c) {
    var b = Object.prototype.hasOwnProperty.call(P, n) ? P[n] : '';
    return b ? '<svg class="ic' + (c ? ' ' + String(c).replace(/[^\w -]/g, '') : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + b + '</svg>' : '';
  };
  /* the same, from an old emoji or a name */
  window.icx = function (x, c) { return window.ic(window.icFrom(x), c); };

  /* styles: the wash colour follows the theme; --ac2 is the gold the page already defines */
  var css = ':root{--ict:rgba(75,47,134,.13)}' +
    '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--ict:rgba(185,162,240,.2)}}' +
    ':root[data-theme="dark"]{--ict:rgba(185,162,240,.2)}' +
    '.ic{width:1.2em;height:1.2em;flex:none;vertical-align:-.26em;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;overflow:visible}' +
    '.ic.s{width:1em;height:1em;vertical-align:-.16em}.ic.l{width:1.6em;height:1.6em;vertical-align:-.4em}' +
    '.ic .t{fill:var(--ict);stroke:none}.ic .a{fill:var(--ac2,#D8B66A);stroke:none}.ic .as{stroke:var(--ac2,#D8B66A)}' +
    '.ic .f{fill:var(--card,#fff)}.ic .k{fill:currentColor}.ic .kb{fill:#1a1030}' +
    /* where icons sit: the bottom navigation (icon over label), card titles, buttons, toasts, round badges, header buttons, PIN pad */
    'nav button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;line-height:1.15;padding:6px 2px}' +
    'nav button .ic{width:22px;height:22px;vertical-align:baseline}' +
    '.ico .ic{width:16px;height:16px;vertical-align:baseline}.evi .ic{width:22px;height:22px;vertical-align:baseline}' +
    'h2 .ic,h3 .ic{vertical-align:-.28em;margin-inline-end:2px}.bt .ic{margin-inline-end:6px;vertical-align:-.28em}' +
    '.fxm .ic{margin-inline-end:8px;vertical-align:-.26em}#eye .ic,#gear .ic,#mk .ic{width:20px;height:20px;vertical-align:middle}' +
    '.kp button .ic{width:26px;height:26px;vertical-align:middle}';
  try {
    var st = document.createElement('style'); st.id = 'icss'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  } catch (e) {}

  /* bottom navigation: the page ships plain text buttons; put one icon over each label (once) */
  var NAVIC = { m: 'calendar', f: 'receipt', p: 'card', o: 'target', e: 'crescent', s: 'chart', g: 'gear', k: 'gold' };
  function navIcons() {
    try {
      var bs = document.querySelectorAll('nav button[data-v]');
      for (var i = 0; i < bs.length; i++) {
        var b = bs[i], n = NAVIC[b.getAttribute('data-v')];
        if (!n || b.querySelector('.ic')) continue;
        var lab = b.textContent;
        b.innerHTML = window.ic(n) + '<span></span>';
        b.lastChild.textContent = lab;
      }
    } catch (e) {}
  }
  window.navIcons = navIcons;
  navIcons();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', navIcons);
})();
