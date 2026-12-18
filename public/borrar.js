// Botones para borrar marcas, personas del equipo y pendientes.
(function () {
  var BRANDS = "leveloop-brands-v1", TASKS = "leveloop-demo-v1", TEAM = "leveloop-team-v1";
  var css = document.createElement("style");
  css.textContent =
    ".lv-del{margin-left:8px;padding:4px 10px;border-radius:999px;font-size:12px;color:#c0262d;border:1px solid #f1c4c6;background:#fff5f5;cursor:pointer;flex:none}" +
    ".lv-del:hover{background:#ffe3e4}" +
    ".lv-del-task{width:100%;margin-top:10px;padding:10px;border-radius:12px;border:1px solid #f1c4c6;background:#fff5f5;color:#c0262d;font:inherit;cursor:pointer}";
  document.head.appendChild(css);

  function view() {
    var btns = document.querySelectorAll("nav button");
    for (var k = 0; k < btns.length; k++) if (btns[k].classList.contains("active")) return k;
    return -1;
  }
  function done(saves) {
    Promise.all(saves).then(function () { location.reload(); })
      .catch(function () { alert("No se pudo guardar el cambio. Revisa tu conexión e inténtalo otra vez."); });
  }

  function borrarMarca(i) {
    var u = window.__lv.u().slice(), g = window.__lv.g();
    var n = g.filter(function (t) { return t.b === i; }).length;
    var msg = "¿Borrar la marca «" + u[i] + "»?" + (n ? "\nTambién se borrarán sus " + n + " pendientes." : "") + "\nNo se puede deshacer.";
    if (!confirm(msg)) return;
    u.splice(i, 1);
    var tareas = g.filter(function (t) { return t.b !== i; })
      .map(function (t) { var c = Object.assign({}, t); if (c.b > i) c.b--; return c; });
    done([window.__lvSave(BRANDS, u), window.__lvSave(TASKS, tareas)]);
  }

  function borrarPersona(i) {
    var d = window.__lv.d().slice(), g = window.__lv.g();
    if (d.length <= 1) { alert("El equipo necesita al menos una persona."); return; }
    var n = g.filter(function (t) { return t.p === i; }).length;
    var otra = d[i === 0 ? 1 : 0];
    var msg = "¿Borrar a «" + d[i] + "» del equipo?" + (n ? "\nSus " + n + " pendientes pasarán a " + otra + "." : "") + "\nNo se puede deshacer.";
    if (!confirm(msg)) return;
    d.splice(i, 1);
    var tareas = g.map(function (t) {
      var c = Object.assign({}, t);
      if (c.p === i) c.p = 0; else if (c.p > i) c.p--;
      return c;
    });
    done([window.__lvSave(TEAM, d), window.__lvSave(TASKS, tareas)]);
  }

  function ponerBotonesGrupo() {
    var v = view();
    if (v !== 2 && v !== 3) return;
    var grupos = document.querySelectorAll("#results .group");
    grupos.forEach(function (gr, idx) {
      if (gr.querySelector(".lv-del")) return;
      var b = document.createElement("span");
      b.className = "lv-del";
      b.setAttribute("role", "button");
      b.setAttribute("tabindex", "0");
      b.textContent = "Borrar";
      b.title = v === 2 ? "Borrar marca" : "Borrar persona";
      var go = function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        if (v === 2) borrarMarca(idx); else borrarPersona(idx);
      };
      b.addEventListener("click", go);
      b.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") go(ev); });
      gr.appendChild(b);
    });
  }

  var original = null;
  function ponerBotonPendiente() {
    var dlg = document.querySelector("dialog");
    if (!dlg || !dlg.open) { original = null; return; }
    var h = dlg.querySelector("h2");
    var form = dlg.querySelector("form");
    if (!h || h.textContent.trim() !== "Editar pendiente" || !form) return;
    if (form.querySelector(".lv-del-task")) return;
    var f = form.elements;
    original = { name: f.name && f.name.value, b: f.b && +f.b.value, p: f.p && +f.p.value, d: f.d && f.d.value };
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lv-del-task";
    btn.textContent = "Eliminar pendiente";
    btn.addEventListener("click", function () {
      if (!original) return;
      if (!confirm("¿Eliminar el pendiente «" + original.name + "»?\nNo se puede deshacer.")) return;
      var g = window.__lv.g(), quitado = false;
      var tareas = g.filter(function (t) {
        if (!quitado && t.name === original.name && t.b === original.b && t.p === original.p && t.d === original.d) { quitado = true; return false; }
        return true;
      });
      if (!quitado) { alert("No encontré ese pendiente. Recarga la página e inténtalo otra vez."); return; }
      done([window.__lvSave(TASKS, tareas)]);
    });
    form.appendChild(btn);
  }

  function revisar() {
    if (!window.__lv) return;
    ponerBotonesGrupo();
    ponerBotonPendiente();
  }
  new MutationObserver(revisar).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
  revisar();
})();
// Enlace a la tabla de contenidos de la semana.
(function () {
  function poner() {
    var nav = document.querySelector("nav");
    if (!nav || nav.querySelector(".lv-contenidos")) return;
    var a = document.createElement("a");
    a.href = "/contenidos.html";
    a.className = "lv-contenidos";
    a.textContent = "🎬 Contenidos";
    a.style.cssText = "display:flex;align-items:center;gap:6px;padding:0 10px;color:var(--muted);text-decoration:none;font-weight:600";
    nav.appendChild(a);
  }
  new MutationObserver(poner).observe(document.body, { childList: true, subtree: true });
  poner();
})();
