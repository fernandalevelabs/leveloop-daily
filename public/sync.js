// Guarda los pendientes y marcas en el servidor (Supabase) en lugar de solo en este navegador.
(function () {
  var KEYS = ["leveloop-brands-v1", "leveloop-demo-v1"];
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
  Storage.prototype.setItem = function (k, v) {
    orig.call(this, k, v);
    if (this === localStorage && KEYS.indexOf(k) !== -1) {
      fetch("/api/state/" + encodeURIComponent(k), {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: v
      }).catch(function (e) { console.warn("No se pudo guardar", e); });
    }
  };
})();
