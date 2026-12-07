/* Blocking, tiny, CSP-safe: applies theme and language before the first paint. */
(function () {
  var root = document.documentElement;
  try {
    var theme = localStorage.getItem('krokos.theme');
    var dark =
      theme === 'dark' ||
      (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    var locale = localStorage.getItem('krokos.locale');
    if (locale === 'tr' || locale === 'en' || locale === 'el') {
      root.setAttribute('lang', locale);
    }
  } catch {
    // Storage blocked (private mode, policy): keep the light default.
  }
})();
