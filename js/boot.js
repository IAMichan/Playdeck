/* Runs in <head> before the first paint (a plain script, no defer): theme and start view.
   Not inline in index.html, so the Content-Security-Policy can forbid inline scripts. */
// Plain http (an old link or a typed address) goes to https; the host doesn't redirect itself. Local stays http.
// Only the protocol changes (a fixed value): same host, path and hash, so no URL from outside is followed.
if (location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) location.protocol = 'https:';
(function () {
  try {
    var t = JSON.parse(localStorage.getItem('playdeck:theme') || localStorage.getItem('speelkamer:theme') || '"auto"');
    if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
  } catch (e) { document.documentElement.dataset.theme = 'light'; }
  // Language, so the English welcome HTML stays hidden until js/shell/welcome.js has made it Dutch (css/welcome.css).
  // A ?lang= link (the static game pages) wins; js/core/i18n.js saves it and removes it from the address.
  var l = 'en';
  try {
    l = JSON.parse(localStorage.getItem('playdeck:lang') || localStorage.getItem('speelkamer:lang') || '"en"');
  } catch (e) { /* English */ }
  var q = /[?&]lang=(en|nl)(?:&|$)/.exec(location.search);
  if (q) l = q[1];
  if (l === 'nl') document.documentElement.dataset.lang = 'nl';
  // New visitors (and search engines) see the welcome page first; anyone who already plays or has
  // installed the app goes straight to the home screen. See js/shell/welcome.js.
  // Theme and language alone don't count: they can be set on the welcome page itself.
  var view = 'app';
  try {
    var h = location.hash.replace(/^#\/?/, '');
    var standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    var known = false;
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      // 'speelkamer:' is the prefix from before the rename (js/core/legacy.js migrates it after this script)
      var m = k && /^(?:playdeck|speelkamer):(.*)$/.exec(k);
      if (m && m[1] !== 'theme' && m[1] !== 'lang' && m[1] !== 'migrated') { known = true; break; }
    }
    if (h === 'welcome' || h === 'welkom' || (h === '' && !standalone && !known)) view = 'welcome';
  } catch (e) { /* no storage: welcome page only via #/welcome */ }
  document.documentElement.dataset.view = view;
})();

// Clicking quickly two or three times must not zoom in or select text (a word or the whole line).
// Text fields keep their own double and triple click. iOS Safari ignores user-scalable=no, so pinch is stopped here too.
(function () {
  function editable(t) { return t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'); }
  document.addEventListener('mousedown', function (e) { if (e.detail > 1 && !editable(e.target)) e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { if (!editable(e.target)) e.preventDefault(); }, { passive: false });
  ['gesturestart', 'gesturechange'].forEach(function (n) { document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false }); });
})();
