// Guarda los pendientes y marcas en el servidor (Supabase) en lugar de solo en este navegador.
(function () {
  var KEYS = ["leveloop-brands-v1", "leveloop-demo-v1", "leveloop-team-v1", "leveloop-brandinfo-v1"];
  try {
    var x = new XMLHttpRequest();
    x.open("GET", "/api/state", false);
    x.send();
    if (x.status === 200) {
      var data = JSON.parse(x.responseText || "{}");
      KEYS.forEach(function (k) {
        if (data[k] != null) Storage.prototype.setItem.call(localStorage, k, JSON.stringify(data[k]));
        else Storage.prototype.removeItem.call(localStorage, k);
      });
    }
  } catch (e) { console.warn("No se pudo cargar del servidor", e); }
  var orig = Storage.prototype.setItem;
  var patched;
  Storage.prototype.setItem = patched = function (k, v) {
    orig.call(this, k, v);
    if (this === localStorage && KEYS.indexOf(k) !== -1) {
      fetch("/api/state/" + encodeURIComponent(k), {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: v
      }).catch(function (e) { console.warn("No se pudo guardar", e); });
    }
  };
  patched.__orig = orig;
})();
// Guarda una clave en el servidor y espera a que termine (para borrar y recargar).
window.__lvSave = function (k, v) {
  var s = JSON.stringify(v);
  Storage.prototype.setItem.__orig
    ? Storage.prototype.setItem.__orig.call(localStorage, k, s)
    : null;
  return fetch("/api/state/" + encodeURIComponent(k), {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: s
  }).then(function (r) { if (!r.ok) throw new Error("No se pudo guardar"); });
};
