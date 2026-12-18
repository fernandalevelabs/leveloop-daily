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
// Selección múltiple para borrar varios a la vez.
(function () {
  var BRANDS = "leveloop-brands-v1", TASKS = "leveloop-demo-v1", TEAM = "leveloop-team-v1";
  var modo = false, sel = new Set(), vistaSel = -1;
  var css = document.createElement("style");
  css.textContent =
    ".lv-multi{position:fixed;right:18px;bottom:84px;z-index:20;padding:10px 16px;border-radius:999px;border:1px solid #e7e5ed;background:#fff;box-shadow:0 4px 14px #1d1a2920;font:inherit;font-weight:600;cursor:pointer}" +
    ".lv-bar{position:fixed;left:50%;transform:translateX(-50%);bottom:84px;z-index:21;display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:16px;background:#1d1a29;color:#fff;box-shadow:0 6px 20px #1d1a2950;font-size:14px}" +
    ".lv-bar button{font:inherit;border:0;border-radius:999px;padding:7px 14px;cursor:pointer}" +
    ".lv-bar .x{background:#3a3550;color:#fff}.lv-bar .b{background:#e5484d;color:#fff}.lv-bar .b:disabled{opacity:.5;cursor:default}.lv-bar .t{background:#3a3550;color:#fff}" +
    ".lv-sel{width:18px;height:18px;margin-right:8px;accent-color:#e5484d;flex:none;cursor:pointer}" +
    ".lv-picked{background:#fff0f0 !important}";
  document.head.appendChild(css);

  function view() {
    var b = document.querySelectorAll("nav button");
    for (var k = 0; k < b.length; k++) if (b[k].classList.contains("active")) return k;
    return -1;
  }
  function items() {
    var v = view();
    if (v === 2 || v === 3) return Array.prototype.map.call(document.querySelectorAll("#results .group"), function (el, i) { return { el: el, key: String(i) }; });
    return Array.prototype.map.call(document.querySelectorAll("#results .row[data-id]"), function (el) { return { el: el, key: el.getAttribute("data-id") }; });
  }
  function salir() { modo = false; sel.clear(); pintar(); }

  var boton = document.createElement("button");
  boton.className = "lv-multi"; boton.type = "button"; boton.textContent = "☑ Seleccionar varios";
  boton.onclick = function () { modo = true; sel.clear(); vistaSel = view(); pintar(); };
  var barra = document.createElement("div");
  barra.className = "lv-bar";
  barra.innerHTML = '<span class="n"></span><button type="button" class="t">Todos</button><button type="button" class="b">Borrar</button><button type="button" class="x">Cancelar</button>';
  barra.querySelector(".x").onclick = salir;
  barra.querySelector(".t").onclick = function () {
    var its = items(), todos = its.every(function (o) { return sel.has(o.key); });
    its.forEach(function (o) { todos ? sel.delete(o.key) : sel.add(o.key); });
    pintar();
  };
  barra.querySelector(".b").onclick = borrar;

  function pintar() {
    var v = view();
    if (modo && v !== vistaSel) { modo = false; sel.clear(); }
    var permitido = v >= 0 && v <= 3;
    if (!boton.isConnected) document.body.appendChild(boton);
    if (!barra.isConnected) document.body.appendChild(barra);
    boton.style.display = permitido && !modo ? "" : "none";
    barra.style.display = modo ? "flex" : "none";
    var its = items();
    its.forEach(function (o) {
      var cb = o.el.querySelector(".lv-sel");
      if (modo && !cb) {
        cb = document.createElement("input");
        cb.type = "checkbox"; cb.className = "lv-sel"; cb.setAttribute("aria-label", "Seleccionar");
        cb.addEventListener("click", function (ev) { ev.stopPropagation(); });
        cb.addEventListener("change", function () { cb.checked ? sel.add(o.key) : sel.delete(o.key); pintar(); });
        var host = o.el.querySelector(".title") || o.el;
        host.insertBefore(cb, host.firstChild);
      }
      if (!modo && cb) cb.remove();
      if (cb) cb.checked = sel.has(o.key);
      o.el.classList.toggle("lv-picked", modo && sel.has(o.key));
    });
    var palabra = v === 2 ? "marcas" : v === 3 ? "personas" : "pendientes";
    var txt = sel.size + " " + palabra + " seleccionados", nEl = barra.querySelector(".n"); if (nEl.textContent !== txt) nEl.textContent = txt;
    barra.querySelector(".b").disabled = sel.size === 0;
  }

  // En modo selección, un clic en una marca o persona la selecciona en vez de abrirla.
  document.addEventListener("click", function (ev) {
    if (!modo) return;
    var gr = ev.target.closest && ev.target.closest("#results .group");
    if (!gr || ev.target.classList.contains("lv-sel")) return;
    ev.preventDefault(); ev.stopPropagation();
    var idx = String(Array.prototype.indexOf.call(document.querySelectorAll("#results .group"), gr));
    sel.has(idx) ? sel.delete(idx) : sel.add(idx);
    pintar();
  }, true);

  function guardar(saves) {
    Promise.all(saves).then(function () { location.reload(); })
      .catch(function () { alert("No se pudo guardar el cambio. Revisa tu conexión e inténtalo otra vez."); });
  }

  function borrar() {
    if (!sel.size) return;
    var v = view(), g = window.__lv.g();
    if (v === 2) {
      var u = window.__lv.u(), quitar = Array.from(sel).map(Number);
      var nombres = quitar.map(function (i) { return u[i]; }).join(", ");
      var n = g.filter(function (t) { return quitar.indexOf(t.b) !== -1; }).length;
      if (!confirm("¿Borrar " + quitar.length + " marcas (" + nombres + ")?" + (n ? "\nTambién se borrarán sus " + n + " pendientes." : "") + "\nNo se puede deshacer.")) return;
      var mapa = {}, nuevas = [];
      u.forEach(function (x, i) { if (quitar.indexOf(i) === -1) { mapa[i] = nuevas.length; nuevas.push(x); } });
      var tareas = g.filter(function (t) { return mapa[t.b] !== undefined; }).map(function (t) { var c = Object.assign({}, t); c.b = mapa[t.b]; return c; });
      return guardar([window.__lvSave(BRANDS, nuevas), window.__lvSave(TASKS, tareas)]);
    }
    if (v === 3) {
      var d = window.__lv.d(), fuera = Array.from(sel).map(Number);
      if (fuera.length >= d.length) { alert("El equipo necesita al menos una persona. Deja a alguien sin seleccionar."); return; }
      var mapa2 = {}, quedan = [];
      d.forEach(function (x, i) { if (fuera.indexOf(i) === -1) { mapa2[i] = quedan.length; quedan.push(x); } });
      var n2 = g.filter(function (t) { return fuera.indexOf(t.p) !== -1; }).length;
      if (!confirm("¿Borrar a " + fuera.map(function (i) { return d[i]; }).join(", ") + " del equipo?" + (n2 ? "\nSus " + n2 + " pendientes pasarán a " + quedan[0] + "." : "") + "\nNo se puede deshacer.")) return;
      var tareas2 = g.map(function (t) { var c = Object.assign({}, t); c.p = mapa2[t.p] !== undefined ? mapa2[t.p] : 0; return c; });
      return guardar([window.__lvSave(TEAM, quedan), window.__lvSave(TASKS, tareas2)]);
    }
    var ids = sel;
    if (!confirm("¿Borrar " + ids.size + " pendientes?\nNo se puede deshacer.")) return;
    var resto = g.filter(function (t) { return !ids.has(String(t.id)); });
    guardar([window.__lvSave(TASKS, resto)]);
  }

  new MutationObserver(function () { if (window.__lv) pintar(); }).observe(document.body, { childList: true, subtree: true });
  if (window.__lv) pintar();
})();
