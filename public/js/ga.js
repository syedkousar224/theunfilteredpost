// Starts Google Analytics. The measurement ID comes from Settings in the admin panel.
(function () {
  var tag = document.currentScript;
  var id = tag && tag.getAttribute('data-id');
  if (!id) return;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag('js', new Date());
  gtag('config', id);
})();
