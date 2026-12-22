// Modo claro / oscuro. Sigue el modo del sistema hasta que la persona elige con el botón;
// esa elección se guarda en este navegador (clave lv-theme) y no se sube al servidor.
(function () {
  var KEY = "lv-theme", root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var MOON = SVG + '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg>';
  var SUN = SVG + '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';

  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function current() {
    var s = saved();
    return s === "dark" || s === "light" ? s : (mq && mq.matches ? "dark" : "light");
  }
  function apply() {
    var dark = current() === "dark";
    root.setAttribute("data-theme", dark ? "dark" : "light");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#17141f" : "#ffffff");
    var label = dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
    Array.prototype.forEach.call(document.querySelectorAll("[data-theme-toggle]"), function (b) {
      b.innerHTML = dark ? SUN : MOON;
      b.setAttribute("aria-label", label);
      b.title = label;
    });
  }

  apply();
  if (mq) { if (mq.addEventListener) mq.addEventListener("change", apply); else if (mq.addListener) mq.addListener(apply); }
  document.addEventListener("DOMContentLoaded", apply);
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-theme-toggle]");
    if (!b) return;
    try { localStorage.setItem(KEY, current() === "dark" ? "light" : "dark"); } catch (err) {}
    apply();
  });
  // Si se cambia en otra pestaña, esta también cambia.
  window.addEventListener("storage", function (e) { if (e.key === KEY) apply(); });
})();
