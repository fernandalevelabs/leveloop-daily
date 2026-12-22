// Leveloop Daily: pendientes de la agencia organizados por Marca → Estrategias → Actividades.
// Sin dependencias: los datos viven en el servidor (/api/state, tabla app_state en Supabase).
"use strict";
(function () {
  // ---------- Claves guardadas en el servidor ----------
  var KEY_DATA = "leveloop-data-v2";        // { version, brands, strategies, activities }
  var KEY_TEAM = "leveloop-team-v1";        // ["Fernanda", "Divany", ...]
  var KEY_INFO = "leveloop-brandinfo-v1";   // { "Nombre de marca": { logo, desc, kit } }
  var OLD_BRANDS = "leveloop-brands-v1";    // versión anterior (solo se lee para migrar)
  var OLD_TASKS = "leveloop-demo-v1";       // versión anterior (solo se lee para migrar)

  var ESTATUS = ["Por hacer", "En proceso", "En revisión", "Completado"];
  var ESTATUS_EST = ["Planeada", "Activa", "En revisión", "Terminada"];
  var VISTAS = [["Dashboard", "LayoutDashboard"], ["Pendientes", "ListChecks"], ["Marcas", "Layers"], ["Equipo", "Users"]];
  var TABS = ["Todos", "Hoy", "Atrasados", "Completados"];
  var BRAND_ICONS = ["Flower", "Orbit", "Mountain", "Waves", "Sun"];
  var DEMO_BRANDS = ["Flora", "Órbita", "Norte", "Marea", "Solana"];
  var DEMO_TEAM = ["Fernanda", "Andrés", "Valeria", "Diego", "Mariana"];
  var SLACK_SVG = '<svg width="18" height="18" viewBox="0 0 32 32" aria-hidden="true"><defs><g id="arm"><rect x="1" y="9" width="14" height="6" rx="3"/><path d="M15 7h-3a3 3 0 1 1 3-3Z"/></g></defs><use href="#arm" fill="#36C5F0"/><use href="#arm" transform="rotate(90 16 16)" fill="#2EB67D"/><use href="#arm" transform="rotate(180 16 16)" fill="#ECB22E"/><use href="#arm" transform="rotate(270 16 16)" fill="#E01E5A"/></svg>';

  // ---------- Utilidades ----------
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var icon = function (n) { return window.lvIcon(n); };
  var norm = function (s) { return String(s || "").trim().replace(/\s+/g, " ").normalize("NFC"); };
  var linkOk = function (u) { return /^https?:\/\/\S+$/i.test(u || ""); };
  var seq = 0;
  var uid = function (p) { return p + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5); };
  var plural = function (n, uno, varios) { return n + " " + (n === 1 ? uno : varios); };

  function dayStr(offset) {
    var t = new Date();
    t.setDate(t.getDate() + (offset || 0));
    return [t.getFullYear(), String(t.getMonth() + 1).padStart(2, "0"), String(t.getDate()).padStart(2, "0")].join("-");
  }
  var today = dayStr(0);
  var fmt = function (d, opts) { return new Date(d + "T12:00").toLocaleDateString("es-MX", opts); };
  function relDay(d) {
    if (!d) return "Sin fecha";
    if (d === today) return "Hoy";
    if (d === dayStr(1)) return "Mañana";
    if (d === dayStr(-1)) return "Ayer";
    return fmt(d, { day: "numeric", month: "short" });
  }
  function isLate(a) {
    if (a.s === 3 || !a.d) return false;
    return a.d < today || (a.d === today && !!a.time && Date.now() >= new Date(a.d + "T" + a.time).getTime());
  }
  var lateSig = function () { return db.activities.filter(isLate).map(function (a) { return a.id; }).join(","); };

  var toastTimer;
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 4000);
  }

  // ---------- Datos ----------
  var db = { version: 2, brands: [], strategies: [], activities: [] };
  var team = [];
  var info = {};
  var slack = { configurado: false, conectados: {} };
  var canal = { listo: false, on: false, hour: 18 };
  var online = true; // false si no se pudo leer el servidor al abrir

  function readLocal() {
    var out = {};
    [KEY_DATA, KEY_TEAM, KEY_INFO, OLD_BRANDS, OLD_TASKS].forEach(function (k) {
      try { var v = JSON.parse(localStorage.getItem(k)); if (v != null) out[k] = v; } catch (e) {}
    });
    return out;
  }

  // Si la sesión venció, de vuelta a la pantalla de entrar.
  function toLogin() { location.href = "/login?next=" + encodeURIComponent(location.pathname); }

  function putKey(key, value) {
    var body = JSON.stringify(value);
    try { localStorage.setItem(key, body); } catch (e) {}
    if (!online) { toast("Sin conexión con el servidor: el cambio solo quedó en este navegador."); return Promise.resolve(false); }
    return fetch("/api/state/" + encodeURIComponent(key), { method: "PUT", headers: { "Content-Type": "application/json" }, body: body })
      .then(function (r) { if (r.status === 401) { toLogin(); return false; } if (!r.ok) throw new Error(r.status); return true; })
      .catch(function () { toast("No se pudo guardar el cambio. Revisa tu conexión e inténtalo otra vez."); return false; });
  }
  var saveDb = function () { return putKey(KEY_DATA, db); };
  var saveTeam = function () { return putKey(KEY_TEAM, team); };
  var saveInfo = function () { return putKey(KEY_INFO, info); };

  // Los pendientes de ejemplo que mostraba la versión anterior cuando no había nada guardado.
  function demoTasks() {
    var rows = [["Diseñar carrusel de lanzamiento", 0, 2, 0, 1], ["Revisar pauta de Meta Ads", 1, 1, 0, 2], ["Enviar propuesta de contenido", 2, 0, -1, 0], ["Editar reel de producto", 3, 3, 0, 1], ["Programar historias de Instagram", 4, 4, 0, 3], ["Ajustar calendario editorial", 1, 0, 0, 0], ["Entregar reporte de métricas", 2, 1, 0, 3], ["Validar guion de campaña", 4, 0, 0, 2], ["Preparar artes para stories", 3, 2, 0, 3], ["Actualizar enlaces de campaña", 0, 3, 0, 3], ["Redactar copies para anuncios", 1, 4, 0, 3], ["Coordinar sesión de fotos", 0, 0, 1, 0], ["Preparar brief de video", 2, 3, 2, 0]];
    var hrs = ["10:30", "12:00", "17:00", "15:30", "09:00", "18:00"];
    return rows.map(function (r, i) { return { name: r[0], b: r[1], p: r[2], d: dayStr(r[3]), time: hrs[i] || "", s: r[4], id: i, done: r[4] === 3 ? today : "" }; });
  }

  // Pasa los pendientes de la versión anterior a una estrategia "General" de su marca.
  function migrate(raw) {
    var oldBrands = Array.isArray(raw[OLD_BRANDS]) ? raw[OLD_BRANDS] : DEMO_BRANDS;
    var oldTasks = Array.isArray(raw[OLD_TASKS]) ? raw[OLD_TASKS] : demoTasks();
    var out = { version: 2, brands: [], strategies: [], activities: [] };
    var stamp = Date.now().toString(36);
    oldBrands.forEach(function (name, i) { out.brands.push({ id: "b" + i + "_" + stamp, name: norm(name) || "Marca " + (i + 1) }); });
    var general = {}, usados = {};
    oldTasks.forEach(function (t, i) {
      var br = out.brands[t.b];
      if (!br) {
        br = out.brands.find(function (b) { return b.name === "Sin marca"; });
        if (!br) { br = { id: "b_sin_" + stamp, name: "Sin marca" }; out.brands.push(br); }
      }
      var st = general[br.id];
      if (!st) { st = { id: "s_" + br.id, brandId: br.id, name: "General", goal: "", period: "", s: 1 }; general[br.id] = st; out.strategies.push(st); }
      var id = "a" + (t.id != null ? t.id : i);
      if (usados[id]) id += "_" + i;
      usados[id] = true;
      var s = [0, 1, 2, 3].indexOf(+t.s) !== -1 ? +t.s : 0;
      out.activities.push({ id: id, strategyId: st.id, name: String(t.name || "Sin nombre"), p: team[t.p] != null ? team[t.p] : (team[0] || ""), d: t.d || today, time: t.time || "", s: s, done: s === 3 ? (t.done || today) : "" });
    });
    return out;
  }

  function applyRaw(raw, allowMigrate) {
    team = Array.isArray(raw[KEY_TEAM]) && raw[KEY_TEAM].length ? raw[KEY_TEAM].map(String) : DEMO_TEAM.slice();
    info = raw[KEY_INFO] && typeof raw[KEY_INFO] === "object" && !Array.isArray(raw[KEY_INFO]) ? raw[KEY_INFO] : {};
    var d = raw[KEY_DATA];
    if (d && Array.isArray(d.brands) && Array.isArray(d.strategies) && Array.isArray(d.activities)) {
      db = d;
    } else {
      db = migrate(raw);
      if (allowMigrate && online) saveDb(); // las claves viejas se quedan como respaldo
    }
  }

  // ---------- Búsquedas en los datos ----------
  var brandById = function (id) { return db.brands.find(function (b) { return b.id === id; }); };
  var stratById = function (id) { return db.strategies.find(function (s) { return s.id === id; }); };
  var brandIndex = function (id) { return db.brands.findIndex(function (b) { return b.id === id; }); };
  var stratsOf = function (brandId) { return db.strategies.filter(function (s) { return s.brandId === brandId; }); };
  var actsOfStrat = function (sid) { return db.activities.filter(function (a) { return a.strategyId === sid; }); };
  function actsOfBrand(brandId) {
    var ids = stratsOf(brandId).map(function (s) { return s.id; });
    return db.activities.filter(function (a) { return ids.indexOf(a.strategyId) !== -1; });
  }
  function brandOfAct(a) { var s = stratById(a.strategyId); return s ? brandById(s.brandId) : null; }
  var doneCount = function (list) { return list.filter(function (a) { return a.s === 3; }).length; };

  // ---------- Piezas de interfaz ----------
  function brandBadge(b, withLabel) {
    var i = brandIndex(b.id), logo = (info[norm(b.name)] || {}).logo;
    var inner = logo ? '<img alt="" src="' + esc(logo) + '">' : BRAND_ICONS[i] ? icon(BRAND_ICONS[i]) : esc((Array.from(b.name)[0] || "?").toUpperCase());
    return '<span aria-hidden="true" class="brand b' + (i % 5) + (logo ? " has-logo" : "") + '">' + inner + "</span>" +
      (withLabel === false ? "" : '<span class="brand-label">' + esc(b.name) + "</span>");
  }
  function personBadge(name) {
    var i = Math.max(0, team.indexOf(name));
    return '<span class="avatar a' + (i % 5) + '">' + esc(Array.from(name || "?").slice(0, 2).join("").toUpperCase()) + "</span>" + esc(name || "Sin asignar");
  }
  var pill = function (s, labels, chevron) { return '<span class="pill s' + s + '">' + (labels || ESTATUS)[s] + (chevron === false ? "" : icon("ChevronDown")) + "</span>"; };
  var selBox = function (key) { return state.selecting ? '<input type="checkbox" class="sel" aria-label="Seleccionar" data-key="' + esc(key) + '"' + (state.selected.has(key) ? " checked" : "") + ">" : ""; };

  // ---------- Estado de la pantalla ----------
  var state = { view: 0, tab: 0, filters: {}, query: "", brandId: null, selecting: false, selected: new Set(), selCtx: "", keys: [] };
  var lastLate = "";

  function go(view, opts) {
    state.view = view;
    state.tab = 0;
    state.filters = (opts && opts.filters) || {};
    state.brandId = (opts && opts.brandId) || null;
    state.query = "";
    $("#query").value = "";
    render();
    window.scrollTo(0, 0);
  }

  function render() {
    today = dayStr(0);
    lastLate = lateSig();
    var v = state.view;
    var detail = v === 2 && state.brandId ? brandById(state.brandId) : null;
    if (v === 2 && state.brandId && !detail) state.brandId = null;
    var ctx = v + ":" + (state.brandId || "");
    if (state.selecting && ctx !== state.selCtx) { state.selecting = false; state.selected.clear(); }

    $("nav").innerHTML = VISTAS.map(function (x, i) {
      return '<button type="button" data-view="' + i + '" class="' + (v === i ? "active" : "") + '">' + icon(x[1]) + x[0] + "</button>";
    }).join("") + '<a href="/contenidos.html">' + icon("Clapperboard") + "Contenidos</a>";

    $("#hero").hidden = v !== 0;
    $("#toolbar").hidden = v > 1;
    renderHero();

    $("#title").innerHTML = v < 2 ? "Pendientes" : detail
      ? '<button type="button" class="back" data-act="back" aria-label="Volver a Marcas">' + icon("ArrowLeft") + "</button>" + esc(detail.name)
      : VISTAS[v][0];

    var slackBtn = '<button type="button" data-act="avance">' + SLACK_SVG + "Avance para Slack</button>";
    $("#actions").innerHTML = v < 2 ? slackBtn + '<button type="button" class="primary" data-act="new-act">' + icon("Plus") + "Nueva actividad</button>"
      : detail ? '<button type="button" class="primary" data-act="new-strat">' + icon("Plus") + "Nueva estrategia</button>"
      : v === 2 ? '<button type="button" class="primary" data-act="new-brand">' + icon("Plus") + "Nueva marca</button>"
      : slackBtn + '<button type="button" class="primary" data-act="new-person">' + icon("Plus") + "Nueva persona</button>";

    var res = $("#results");
    res.classList.toggle("plain", !!detail);
    if (v < 2) renderActivities(res);
    else if (detail) renderBrandDetail(res, detail);
    else if (v === 2) renderBrands(res);
    else renderTeam(res);
    renderSelectBar();
  }

  function renderHero() {
    var hoy = db.activities.filter(function (a) { return a.d === today; });
    var hechos = doneCount(hoy), pct = Math.round(100 * hechos / (hoy.length || 1));
    $("#date").innerHTML = icon("CalendarDays") + fmt(today, { weekday: "long", day: "numeric", month: "long" }).replace(/^./, function (c) { return c.toUpperCase(); });
    $("#progress").innerHTML = "<div><strong>Progreso de hoy</strong><b>" + pct + '%</b></div><div class="track"><div style="width:' + pct + '%"></div></div>' +
      hechos + " de " + hoy.length + " actividades completadas";
  }

  // ----- Pendientes (todas las actividades) -----
  var TAB_FN = [function () { return true; }, function (a) { return a.d === today; }, isLate, function (a) { return a.s === 3; }];

  function matches(a) {
    var f = state.filters;
    if (f.b && (brandOfAct(a) || {}).id !== f.b) return false;
    if (f.st && a.strategyId !== f.st) return false;
    if (f.p && a.p !== f.p) return false;
    if (f.d && a.d !== f.d) return false;
    if (f.s && String(a.s) !== f.s) return false;
    var q = state.query.toLowerCase().trim();
    if (!q) return true;
    var st = stratById(a.strategyId), br = brandOfAct(a);
    return [a.name, st && st.name, br && br.name, a.p].join(" ").toLowerCase().indexOf(q) !== -1;
  }

  function rowHtml(a, showBrand) {
    var st = stratById(a.strategyId), br = st && brandById(st.brandId);
    return '<div class="row' + (a.s === 3 ? " complete" : "") + (showBrand ? "" : " in-strategy") + (state.selected.has(a.id) ? " picked" : "") + '" data-id="' + esc(a.id) + '">' +
      '<div class="title">' + selBox(a.id) + '<input type="checkbox" class="done" aria-label="Completar ' + esc(a.name) + '"' + (a.s === 3 ? " checked" : "") + ">" +
      '<button type="button" data-act="edit-act"><span>' + esc(a.name) + "</span>" + (showBrand && st ? "<small>" + esc(st.name) + "</small>" : "") + "</button></div>" +
      (showBrand ? "<div>" + (br ? brandBadge(br) : "") + "</div>" : "") +
      "<div>" + personBadge(a.p) + "</div>" +
      '<div class="due' + (isLate(a) ? " late" : "") + '" title="' + esc(a.d) + '">' + icon("CalendarDays") + "<span>" + relDay(a.d) + (a.time ? "<time>" + esc(a.time) + "</time>" : "") + "</span></div>" +
      '<button type="button" class="state" data-act="act-status">' + pill(a.s) + "</button>" +
      '<button type="button" class="more" data-act="edit-act" aria-label="Editar actividad">' + icon("Ellipsis") + "</button></div>";
  }

  function renderActivities(res) {
    var base = db.activities.filter(matches);
    var n = Object.keys(state.filters).length;
    $("#filter").innerHTML = icon("SlidersHorizontal") + "Filtros" + (n ? " (" + n + ")" : "");
    $(".i-search").innerHTML = icon("Search");
    $("#tabs").innerHTML = TABS.map(function (t, i) {
      return '<button type="button" data-tab="' + i + '" class="' + (state.tab === i ? "selected" : "") + '">' + t + " <span>" + base.filter(TAB_FN[i]).length + "</span></button>";
    }).join("");
    var list = base.filter(TAB_FN[state.tab]);
    state.keys = list.map(function (a) { return a.id; });
    res.innerHTML = '<div class="row head"><span>Actividad</span><span>Marca</span><span>Responsable</span><span>Entrega</span><span>Estatus</span></div>' +
      list.map(function (a) { return rowHtml(a, true); }).join("") +
      (list.length ? "" : db.brands.length ? "<p>Sin actividades para esta selección.</p>" : "<p>Primero crea una marca en Marcas, luego sus estrategias y actividades.</p>");
  }

  // ----- Marcas -----
  function renderBrands(res) {
    state.keys = db.brands.map(function (b) { return b.id; });
    res.innerHTML = db.brands.map(function (b) {
      var acts = actsOfBrand(b.id), n = stratsOf(b.id).length;
      return '<div class="group' + (state.selected.has(b.id) ? " picked" : "") + '" role="button" tabindex="0" data-act="open-brand" data-id="' + esc(b.id) + '">' +
        selBox(b.id) + brandBadge(b) +
        "<small>" + plural(n, "estrategia", "estrategias") + " · " + doneCount(acts) + " de " + acts.length + " completadas</small>" +
        '<button type="button" class="chip ficha" data-act="ficha" data-id="' + esc(b.id) + '">Ficha</button>' +
        '<button type="button" class="chip del" data-act="del-brand" data-id="' + esc(b.id) + '">Borrar</button>' + icon("ArrowRight") + "</div>";
    }).join("") || "<p>Aún no hay marcas. Crea la primera con «Nueva marca».</p>";
  }

  function strategyHtml(s) {
    var acts = actsOfStrat(s.id), hechos = doneCount(acts), pct = Math.round(100 * hechos / (acts.length || 1));
    return '<section class="strategy" data-id="' + esc(s.id) + '">' +
      '<div class="strategy-head"><div>' +
      "<h3>" + icon("Target") + esc(s.name) + "</h3>" +
      (s.goal ? '<p class="goal">' + esc(s.goal) + "</p>" : "") +
      '<div class="meta">' + (s.period ? "<span>" + icon("CalendarDays") + esc(s.period) + "</span>" : "") +
      '<button type="button" class="state" data-act="strat-status" data-id="' + esc(s.id) + '" aria-label="Cambiar estatus de la estrategia">' + pill(s.s, ESTATUS_EST) + "</button>" +
      '<span><span class="mini-track"><span style="width:' + pct + '%"></span></span>' + hechos + " de " + plural(acts.length, "actividad", "actividades") + "</span></div></div>" +
      '<div class="strategy-actions">' +
      '<button type="button" class="primary" data-act="add-act" data-id="' + esc(s.id) + '">' + icon("Plus") + "Actividad</button>" +
      '<button type="button" data-act="edit-strat" data-id="' + esc(s.id) + '" aria-label="Editar estrategia" title="Editar estrategia">' + icon("Pencil") + "</button>" +
      '<button type="button" class="danger" data-act="del-strat" data-id="' + esc(s.id) + '" aria-label="Borrar estrategia" title="Borrar estrategia">' + icon("Trash2") + "</button>" +
      "</div></div>" +
      '<div class="strategy-body">' + (acts.map(function (a) { return rowHtml(a, false); }).join("") || '<p class="empty">Sin actividades todavía.</p>') + "</div></section>";
  }

  function renderBrandDetail(res, b) {
    var inf = info[norm(b.name)] || {}, sts = stratsOf(b.id), acts = actsOfBrand(b.id);
    state.keys = acts.map(function (a) { return a.id; });
    res.innerHTML = '<div class="brand-card">' + brandBadge(b, false) + '<div class="info">' +
      (inf.desc ? "<p>" + esc(inf.desc) + "</p>" : "<small>Sin descripción. Puedes agregarla en la ficha.</small>") +
      (linkOk(inf.kit) ? '<a href="' + esc(inf.kit) + '" target="_blank" rel="noopener">Abrir kit de marca ↗</a>' : "") +
      "<small>" + plural(sts.length, "estrategia", "estrategias") + " · " + doneCount(acts) + " de " + plural(acts.length, "actividad completada", "actividades completadas") + "</small></div>" +
      '<div class="card-actions"><button type="button" data-act="ficha" data-id="' + esc(b.id) + '">' + icon("Pencil") + "Ficha</button>" +
      '<button type="button" class="danger" data-act="del-brand" data-id="' + esc(b.id) + '">' + icon("Trash2") + "Borrar marca</button></div></div>" +
      (sts.length ? sts.map(strategyHtml).join("")
        : '<div class="empty-card"><p>Esta marca todavía no tiene estrategias. Crea una y dentro agrega sus actividades.</p><button type="button" class="primary" data-act="new-strat">' + icon("Plus") + "Crear estrategia</button></div>");
  }

  // ----- Equipo -----
  function renderTeam(res) {
    state.keys = team.slice();
    res.innerHTML = team.map(function (name, i) {
      var acts = db.activities.filter(function (a) { return a.p === name; }), con = slack.conectados[name];
      return '<div class="group' + (state.selected.has(name) ? " picked" : "") + '" role="button" tabindex="0" data-act="open-person" data-i="' + i + '">' +
        selBox(name) + personBadge(name) + "<small>" + doneCount(acts) + " de " + acts.length + " completados</small>" +
        (slack.configurado ? '<button type="button" class="chip slack' + (con ? " on" : "") + '" data-act="slack-person" data-i="' + i + '" title="' +
          esc(con ? "Conectado como " + (con.slackUser || name) + ". Toca para desconectar." : "Conectar la cuenta de Slack de " + name) + '">' + (con ? "Slack conectado ✓" : "Conectar Slack") + "</button>" : "") +
        '<button type="button" class="chip del" data-act="del-person" data-i="' + i + '">Borrar</button>' + icon("ArrowRight") + "</div>";
    }).join("");
  }

  // ---------- Ventanas (dialog) ----------
  function openDialog(title, body, onSubmit, nested) {
    var d = $(nested ? "#sub" : "#dlg"), f = d.querySelector("form");
    f.innerHTML = '<div class="heading"><h2>' + esc(title) + '</h2><button type="button" class="close" aria-label="Cerrar">' + icon("X") + "</button></div>" + body;
    f.querySelector(".close").onclick = function () { d.close(); };
    f.oninput = function (e) { if (e.target.setCustomValidity) e.target.setCustomValidity(""); };
    f.onsubmit = function (e) { e.preventDefault(); if (onSubmit) onSubmit(Object.fromEntries(new FormData(f)), f, d); };
    if (!d.open) d.showModal();
    return f;
  }
  function closeDialogs() { $$("dialog").forEach(function (d) { if (d.open) d.close(); }); }
  var options = function (list, sel) {
    return list.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(sel) ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("");
  };
  var brandOptions = function (sel) { return options(db.brands.map(function (b) { return [b.id, b.name]; }), sel); };
  function invalid(input, msg) { input.setCustomValidity(msg); input.reportValidity(); }

  function chooseStatus(title, name, labels, current, onPick) {
    var f = openDialog(title, "<p>" + esc(name) + "</p>" + labels.map(function (l, i) {
      return '<button type="button" class="choice" data-i="' + i + '">' + pill(i, labels, false) + (current === i ? icon("Check") : "") + "</button>";
    }).join(""));
    $$(".choice", f).forEach(function (b) { b.onclick = function () { onPick(+b.dataset.i); closeDialogs(); render(); }; });
  }

  function setStatus(a, s) {
    a.s = s;
    a.done = s === 3 ? (a.done || dayStr(0)) : "";
    saveDb();
  }

  // ----- Actividad -----
  function activityForm(a, preset) {
    preset = preset || {};
    if (!db.brands.length) { toast("Primero crea una marca."); openBrandForm(null, false); return; }
    var cur = a ? Object.assign({}, a, { b: (brandOfAct(a) || db.brands[0]).id })
      : { name: "", b: preset.b || state.filters.b || state.brandId || db.brands[0].id, strategyId: preset.st || state.filters.st || "", p: state.filters.p || team[0], d: dayStr(0), time: "", s: 0 };
    var people = team.slice();
    if (cur.p && people.indexOf(cur.p) === -1) people.push(cur.p);
    var f = openDialog(a ? "Editar actividad" : "Nueva actividad",
      '<label>Actividad<input name="name" maxlength="150" required pattern=".*\\S.*" placeholder="¿Qué hay que hacer?" value="' + esc(cur.name) + '"></label>' +
      '<label>Marca<select name="b">' + brandOptions(cur.b) + "</select></label>" +
      '<button type="button" class="inline-add" data-add="brand">' + icon("Plus") + "Nueva marca</button>" +
      '<label>Estrategia<select name="st"></select></label>' +
      '<button type="button" class="inline-add" data-add="strat">' + icon("Plus") + "Nueva estrategia</button>" +
      '<label>Responsable<select name="p">' + options(people.map(function (n) { return [n, n]; }), cur.p) + "</select></label>" +
      '<div class="deadline"><label>Fecha de entrega<input type="date" name="d" required value="' + esc(cur.d) + '"></label>' +
      '<label>Hora de entrega<input type="time" name="time" value="' + esc(cur.time) + '"></label></div>' +
      '<small class="hint">Hora local. Si la dejas en blanco, tienes hasta el final del día.</small>' +
      '<label>Estatus<select name="s">' + options(ESTATUS.map(function (l, i) { return [i, l]; }), cur.s) + "</select></label>" +
      '<button class="primary">Guardar actividad</button>' +
      (a ? '<button type="button" class="danger-wide" data-add="del">' + icon("Trash2") + "Eliminar actividad</button>" : ""),
      function (data) {
        var sid = data.st;
        if (!stratById(sid)) {
          var nueva = { id: uid("s"), brandId: data.b, name: "General", goal: "", period: "", s: 1 };
          db.strategies.push(nueva);
          sid = nueva.id;
        }
        var obj = a || { id: uid("a"), done: "" };
        obj.strategyId = sid;
        obj.name = data.name.trim();
        obj.p = data.p;
        obj.d = data.d;
        obj.time = data.time;
        if (!a) db.activities.unshift(obj);
        setStatus(obj, +data.s);
        closeDialogs();
        render();
      });
    var selB = f.elements.namedItem("b"), selS = f.elements.namedItem("st");
    function fillStrats(sel) {
      var sts = stratsOf(selB.value);
      selS.innerHTML = sts.length ? options(sts.map(function (s) { return [s.id, s.name]; }), sel)
        : '<option value="">General (se crea al guardar)</option>';
    }
    fillStrats(cur.strategyId);
    selB.onchange = function () { fillStrats(""); };
    f.querySelector('[data-add="brand"]').onclick = function () {
      openBrandForm(null, true, function (b) { selB.innerHTML = brandOptions(b.id); fillStrats(""); });
    };
    f.querySelector('[data-add="strat"]').onclick = function () {
      openStrategyForm(null, selB.value, true, function (s) { fillStrats(s.id); });
    };
    var del = f.querySelector('[data-add="del"]');
    if (del) del.onclick = function () {
      if (!confirm("¿Eliminar la actividad «" + a.name + "»?\nNo se puede deshacer.")) return;
      db.activities = db.activities.filter(function (x) { return x !== a; });
      saveDb(); closeDialogs(); render();
    };
  }

  // ----- Marca (nueva o ficha) -----
  function readLogo(file) {
    return new Promise(function (ok, fail) {
      if (!file) return ok(null);
      var r = new FileReader();
      r.onload = function () {
        var img = new Image();
        img.onload = function () {
          var max = 160, k = Math.min(max / img.width, max / img.height, 1), c = document.createElement("canvas");
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          var ctx = c.getContext("2d");
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          ok(c.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = function () { fail(new Error("imagen")); };
        img.src = r.result;
      };
      r.onerror = fail;
      r.readAsDataURL(file);
    });
  }

  function openBrandForm(b, nested, after) {
    var inf = b ? (info[norm(b.name)] || {}) : {}, logo = inf.logo || "";
    var f = openDialog(b ? "Ficha de la marca" : "Nueva marca",
      '<div class="logo-row"><div class="logo-preview">' + (logo ? '<img alt="" src="' + esc(logo) + '">' : "Sin logo") + "</div>" +
      "<label>" + (b ? "Cambiar logo" : "Logo (opcional)") + '<input type="file" accept="image/*" name="logofile"></label></div>' +
      '<label>Nombre de la marca<input name="bname" maxlength="60" required placeholder="Ej. Casa Luna" value="' + esc(b ? b.name : "") + '"></label>' +
      "<label>¿De qué trata la marca? (opcional)<textarea name=\"desc\" rows=\"3\" maxlength=\"500\" placeholder=\"Ej. Estética de uñas en Tuxtla, público joven\">" + esc(inf.desc || "") + "</textarea></label>" +
      '<label>Link a su kit de marca (opcional)<input name="kit" type="url" placeholder="https://..." value="' + esc(inf.kit || "") + '"></label>' +
      (linkOk(inf.kit) ? '<a class="kit-link" href="' + esc(inf.kit) + '" target="_blank" rel="noopener">Abrir kit de marca ↗</a>' : "") +
      '<button class="primary">Guardar marca</button>',
      function (data, form, dialog) {
        var nameInput = form.elements.namedItem("bname"), kitInput = form.elements.namedItem("kit");
        var name = norm(data.bname);
        var dup = db.brands.some(function (x) { return x !== b && norm(x.name).toLowerCase() === name.toLowerCase(); });
        if (!name || dup) return invalid(nameInput, dup ? "Esta marca ya existe." : "Escribe el nombre de la marca.");
        var kit = String(data.kit || "").trim();
        if (kit && !linkOk(kit)) return invalid(kitInput, "El link debe empezar con https://");
        var isNew = !b;
        if (b) {
          var old = norm(b.name);
          if (old !== name) { delete info[old]; b.name = name; }
        } else {
          b = { id: uid("b"), name: name };
          db.brands.push(b);
        }
        var desc = String(data.desc || "").trim();
        if (logo || desc || kit) info[name] = { logo: logo, desc: desc, kit: kit };
        else delete info[name];
        saveDb(); saveInfo();
        dialog.close();
        if (after) { render(); after(b); }
        else if (isNew) go(2, { brandId: b.id });
        else render();
      }, nested);
    f.elements.namedItem("logofile").onchange = function (e) {
      readLogo(e.target.files[0]).then(function (d) {
        if (!d) return;
        logo = d;
        f.querySelector(".logo-preview").innerHTML = '<img alt="" src="' + d + '">';
      }).catch(function () { alert("No pude leer esa imagen. Prueba con otra."); e.target.value = ""; });
    };
  }

  // ----- Estrategia -----
  function openStrategyForm(s, brandId, nested, after) {
    var br = brandById(s ? s.brandId : brandId);
    openDialog(s ? "Editar estrategia" : "Nueva estrategia",
      (br ? '<small class="hint" style="margin:0">Marca: ' + esc(br.name) + "</small>" : "") +
      '<label>Nombre de la estrategia<input name="sname" maxlength="100" required pattern=".*\\S.*" placeholder="Ej. Lanzamiento de temporada" value="' + esc(s ? s.name : "") + '"></label>' +
      '<label>Objetivo (opcional)<input name="goal" maxlength="200" placeholder="Ej. Vender más polos en diciembre" value="' + esc(s ? s.goal : "") + '"></label>' +
      '<label>Mes o periodo (opcional)<input name="period" maxlength="40" placeholder="Ej. Diciembre 2026" value="' + esc(s ? s.period : "") + '"></label>' +
      '<label>Estatus<select name="ss">' + options(ESTATUS_EST.map(function (l, i) { return [i, l]; }), s ? s.s : 1) + "</select></label>" +
      '<button class="primary">Guardar estrategia</button>',
      function (data, form, dialog) {
        var obj = s || { id: uid("s"), brandId: brandId };
        obj.name = data.sname.trim();
        obj.goal = String(data.goal || "").trim();
        obj.period = String(data.period || "").trim();
        obj.s = +data.ss;
        if (!s) db.strategies.push(obj);
        saveDb();
        dialog.close();
        render();
        if (after) after(obj);
      }, nested);
  }

  // ----- Persona -----
  function personForm() {
    openDialog("Nueva persona", '<label>Nombre<input name="pname" maxlength="40" required placeholder="Ej. Divany"></label><button class="primary">Guardar persona</button>',
      function (data, form, dialog) {
        var name = norm(data.pname), input = form.elements.namedItem("pname");
        if (!name) return invalid(input, "Escribe el nombre.");
        if (team.some(function (n) { return n.toLowerCase() === name.toLowerCase(); })) return invalid(input, "Esta persona ya está en el equipo.");
        team.push(name);
        saveTeam(); dialog.close(); render();
      });
  }

  // ---------- Borrar ----------
  function deleteBrands(ids) {
    var brands = db.brands.filter(function (b) { return ids.indexOf(b.id) !== -1; });
    if (!brands.length) return;
    var sids = db.strategies.filter(function (s) { return ids.indexOf(s.brandId) !== -1; }).map(function (s) { return s.id; });
    var nActs = db.activities.filter(function (a) { return sids.indexOf(a.strategyId) !== -1; }).length;
    var nombres = brands.map(function (b) { return b.name; }).join(", ");
    var msg = (brands.length === 1 ? "¿Borrar la marca «" + nombres + "»?" : "¿Borrar " + brands.length + " marcas (" + nombres + ")?") +
      (sids.length ? "\nTambién se borrarán " + plural(sids.length, "estrategia", "estrategias") + " y " + plural(nActs, "actividad", "actividades") + "." : "") + "\nNo se puede deshacer.";
    if (!confirm(msg)) return false;
    db.brands = db.brands.filter(function (b) { return ids.indexOf(b.id) === -1; });
    db.strategies = db.strategies.filter(function (s) { return sids.indexOf(s.id) === -1; });
    db.activities = db.activities.filter(function (a) { return sids.indexOf(a.strategyId) === -1; });
    brands.forEach(function (b) { delete info[norm(b.name)]; });
    if (ids.indexOf(state.brandId) !== -1) state.brandId = null;
    saveDb(); saveInfo();
    return true;
  }

  function deleteStrategy(id) {
    var s = stratById(id);
    if (!s) return;
    var n = actsOfStrat(id).length;
    if (!confirm("¿Borrar la estrategia «" + s.name + "»?" + (n ? "\nTambién se borrarán sus " + plural(n, "actividad", "actividades") + "." : "") + "\nNo se puede deshacer.")) return;
    db.strategies = db.strategies.filter(function (x) { return x.id !== id; });
    db.activities = db.activities.filter(function (a) { return a.strategyId !== id; });
    saveDb(); render();
  }

  function deletePeople(names) {
    if (names.length >= team.length) { alert("El equipo necesita al menos una persona. Deja a alguien sin seleccionar."); return false; }
    var quedan = team.filter(function (n) { return names.indexOf(n) === -1; });
    var n = db.activities.filter(function (a) { return names.indexOf(a.p) !== -1; }).length;
    if (!confirm("¿Borrar a " + names.join(", ") + " del equipo?" + (n ? "\nSus " + plural(n, "actividad pasará", "actividades pasarán") + " a " + quedan[0] + "." : "") + "\nNo se puede deshacer.")) return false;
    team = quedan;
    db.activities.forEach(function (a) { if (names.indexOf(a.p) !== -1) a.p = quedan[0]; });
    saveTeam(); saveDb();
    return true;
  }

  // ---------- Seleccionar varios ----------
  function renderSelectBar() {
    var multi = $("#multi"), bar = $("#selbar");
    multi.hidden = state.selecting || !state.keys.length;
    bar.hidden = !state.selecting;
    if (!state.selecting) return;
    var palabra = state.view === 2 && !state.brandId ? "marcas" : state.view === 3 ? "personas" : "actividades";
    bar.querySelector(".n").textContent = state.selected.size + " " + palabra + " seleccionadas";
    bar.querySelector(".b").disabled = state.selected.size === 0;
  }
  function toggleSel(key) {
    if (state.selected.has(key)) state.selected.delete(key); else state.selected.add(key);
    render();
  }
  function stopSelecting() { state.selecting = false; state.selected.clear(); render(); }
  function bulkDelete() {
    var keys = Array.from(state.selected);
    if (!keys.length) return;
    var ok;
    if (state.view === 2 && !state.brandId) ok = deleteBrands(keys);
    else if (state.view === 3) ok = deletePeople(keys);
    else {
      ok = confirm("¿Borrar " + plural(keys.length, "actividad", "actividades") + "?\nNo se puede deshacer.");
      if (ok) { db.activities = db.activities.filter(function (a) { return keys.indexOf(a.id) === -1; }); saveDb(); }
    }
    if (ok) stopSelecting();
  }

  // ---------- Avance para Slack ----------
  function avanceText() {
    var lines = ["*Avance diario · " + fmt(today, { day: "numeric", month: "long" }) + "*"];
    [["Completados", function (a) { return a.done === today; }],
     ["Para hoy", function (a) { return a.d === today && a.s !== 3 && !isLate(a); }],
     ["Atrasados", isLate]].forEach(function (g) {
      var list = db.activities.filter(g[1]);
      lines.push("", "*" + g[0] + " (" + list.length + ")*");
      list.forEach(function (a) {
        var st = stratById(a.strategyId), br = st && brandById(st.brandId);
        lines.push("• " + (br ? br.name : "Sin marca") + " · " + (st ? st.name + " · " : "") + a.name + " — " + a.p +
          (a.time ? " · Entrega " + (a.d === today ? "" : fmt(a.d, { day: "numeric", month: "short" }) + " ") + a.time : "") +
          (a.s === 3 ? "" : " · " + ESTATUS[a.s]));
      });
    });
    return lines.join("\n");
  }

  function openAvance() {
    render();
    var nombres = Object.keys(slack.conectados).filter(function (n) { return slack.conectados[n].mine; });
    var send = !slack.configurado ? ""
      : !nombres.length ? '<div class="send"><small>Para mandarlo a Slack desde tu perfil, conecta tu cuenta en Equipo → Conectar Slack.</small></div>'
      : '<div class="send"><select aria-label="Enviar como">' + options(nombres.map(function (n) { return [n, n]; })) + '</select><button type="button" class="send-btn">Enviar a Slack</button><small class="msg"></small></div>';
    var horas = []; for (var h = 8; h <= 22; h++) horas.push([String(h), (h % 12 || 12) + (h < 12 ? " am" : " pm")]);
    var canalHtml = !canal.listo ? '<div class="send"><small>Para mandarlo a #leveloop-agency falta conectar Slack en Render.</small></div>'
      : '<div class="send canal"><button type="button" class="send-btn canal-btn">Enviar a #leveloop-agency</button><small class="msg canal-msg"></small></div>' +
        '<div class="send"><label><input type="checkbox" class="canal-on"' + (canal.on ? " checked" : "") + '> Mandarlo automático de lunes a viernes a las</label> <select class="canal-hour" aria-label="Hora del envío diario">' + options(horas) + '</select><small class="msg canal-cfg-msg"></small></div>';
    var f = openDialog("Avance para Slack", '<textarea class="avance" aria-label="Avance editable"></textarea><button type="button" class="primary copy">' + icon("Copy") + "Copiar avance</button>" + canalHtml + send);
    if (canal.listo) {
      f.querySelector(".canal-hour").value = String(canal.hour || 18);
      var cb = f.querySelector(".canal-btn"), cm = f.querySelector(".canal-msg");
      cb.onclick = function () {
        if (!confirm("¿Mandar este avance a #leveloop-agency? Lo verá todo el canal.")) return;
        cb.disabled = true; cm.textContent = "Enviando...";
        fetch("/api/slack/canal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: ta.value }) })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
          .then(function (x) { cm.textContent = x.ok ? "Enviado a #leveloop-agency ✓" : (x.d.error || "No se pudo enviar."); cb.disabled = x.ok; })
          .catch(function () { cm.textContent = "No se pudo enviar. Revisa tu conexión."; cb.disabled = false; });
      };
      var saveCanal = function () {
        var on = f.querySelector(".canal-on").checked, hour = +f.querySelector(".canal-hour").value, m = f.querySelector(".canal-cfg-msg");
        fetch("/api/slack/canal", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on: on, hour: hour }) })
          .then(function (r) { return r.json(); })
          .then(function (d) { canal = d; m.textContent = d.on ? "Listo: sale automático de lunes a viernes a las " + horas[d.hour - 8][1] + "." : "Envío diario apagado."; })
          .catch(function () { m.textContent = "No se guardó. Revisa tu conexión."; });
      };
      f.querySelector(".canal-on").onchange = saveCanal;
      f.querySelector(".canal-hour").onchange = function () { if (f.querySelector(".canal-on").checked) saveCanal(); };
    }
    var ta = f.querySelector("textarea");
    ta.value = avanceText();
    f.querySelector(".copy").onclick = function () {
      var btn = this;
      navigator.clipboard.writeText(ta.value).then(function () { btn.textContent = "¡Copiado!"; })
        .catch(function () { ta.select(); btn.textContent = "Copia el texto seleccionado"; });
    };
    var sb = f.querySelector(".send-btn");
    if (sb) sb.onclick = function () {
      var who = f.querySelector(".send select").value, msg = f.querySelector(".send .msg");
      if (!confirm("¿Mandar este avance a Slack como " + who + "?")) return;
      sb.disabled = true; msg.textContent = "Enviando...";
      fetch("/api/slack/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ persona: who, text: ta.value }) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (x) { msg.textContent = x.ok ? "Enviado a Slack ✓" : (x.d.error || "No se pudo enviar."); sb.disabled = x.ok; })
        .catch(function () { msg.textContent = "No se pudo enviar. Revisa tu conexión."; sb.disabled = false; });
    };
  }

  function slackPerson(name) {
    var con = slack.conectados[name];
    if (con) {
      if (con.owned && !con.mine) return alert("Este Slack lo conectó otra persona. Solo ella puede desconectarlo.");
      if (!confirm("¿Desconectar el Slack de " + name + "?")) return;
      fetch("/api/slack/disconnect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ persona: name }) })
        .then(loadSlack);
    } else {
      location.href = "/slack/login?persona=" + encodeURIComponent(name);
    }
  }
  function loadSlack() {
    return fetch("/api/slack/status", { cache: "no-store" }).then(function (r) { return r.json(); })
      .then(function (s) { slack = { configurado: !!s.configurado, conectados: s.conectados || {} }; render(); }).catch(function () {});
    fetch("/api/slack/canal", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (c) { if (c) canal = c; }).catch(function () {});
  }

  // ---------- Filtros ----------
  function openFilters() {
    var f = state.filters;
    openDialog("Filtros",
      '<label>Marca<select name="b"><option value="">Cualquiera</option>' + brandOptions(f.b) + "</select></label>" +
      '<label>Estrategia<select name="st"><option value="">Cualquiera</option>' + options(db.strategies.map(function (s) {
        var br = brandById(s.brandId);
        return [s.id, (br ? br.name + " · " : "") + s.name];
      }), f.st) + "</select></label>" +
      '<label>Responsable<select name="p"><option value="">Cualquiera</option>' + options(team.map(function (n) { return [n, n]; }), f.p) + "</select></label>" +
      '<label>Fecha de entrega<input type="date" name="d" value="' + esc(f.d || "") + '"></label>' +
      '<label>Estatus<select name="s"><option value="">Cualquiera</option>' + options(ESTATUS.map(function (l, i) { return [i, l]; }), f.s) + "</select></label>" +
      '<div class="actions"><button type="button" class="clear">Limpiar</button><button class="primary">Aplicar filtros</button></div>',
      function (data) {
        state.filters = {};
        Object.keys(data).forEach(function (k) { if (data[k] !== "") state.filters[k] = data[k]; });
        closeDialogs(); render();
      });
    $("#dlg .clear").onclick = function () { state.filters = {}; closeDialogs(); render(); };
  }

  // ---------- Eventos ----------
  function onClick(e) {
    var t = e.target.closest("[data-act],[data-view],[data-tab]");
    if (!t) return;
    if (t.dataset.view != null) return go(+t.dataset.view);
    if (t.dataset.tab != null) { state.tab = +t.dataset.tab; return render(); }
    var act = t.dataset.act, id = t.dataset.id, row = t.closest(".row[data-id]");
    var a = row ? db.activities.find(function (x) { return x.id === row.dataset.id; }) : null;

    // En modo selección, tocar una marca o persona la selecciona.
    if (state.selecting && (act === "open-brand" || act === "open-person")) {
      return toggleSel(act === "open-brand" ? id : team[+t.dataset.i]);
    }
    switch (act) {
      case "back": return go(2);
      case "avance": return openAvance();
      case "new-act": return activityForm(null);
      case "new-brand": return openBrandForm(null, false);
      case "new-strat": return openStrategyForm(null, state.brandId, false);
      case "new-person": return personForm();
      case "open-brand": return go(2, { brandId: id });
      case "open-person": return go(1, { filters: { p: team[+t.dataset.i] } });
      case "ficha": return openBrandForm(brandById(id), false);
      case "del-brand": if (deleteBrands([id])) render(); return;
      case "del-person": if (deletePeople([team[+t.dataset.i]])) render(); return;
      case "slack-person": return slackPerson(team[+t.dataset.i]);
      case "add-act": var s = stratById(id); return activityForm(null, { b: s && s.brandId, st: id });
      case "edit-strat": return openStrategyForm(stratById(id), null, false);
      case "del-strat": return deleteStrategy(id);
      case "strat-status":
        var st = stratById(id);
        return chooseStatus("Estatus de la estrategia", st.name, ESTATUS_EST, st.s, function (n) { st.s = n; saveDb(); });
      case "edit-act": return a && activityForm(a);
      case "act-status": return a && chooseStatus("Cambiar estatus", a.name, ESTATUS, a.s, function (n) { setStatus(a, n); });
    }
  }

  function onChange(e) {
    var el = e.target;
    if (el.classList.contains("sel")) return toggleSel(el.dataset.key);
    if (el.classList.contains("done")) {
      var row = el.closest(".row[data-id]");
      var a = row && db.activities.find(function (x) { return x.id === row.dataset.id; });
      if (a) { setStatus(a, el.checked ? 3 : 0); render(); }
    }
  }

  function bind() {
    document.addEventListener("click", function (e) {
      if (e.target.classList && e.target.classList.contains("sel")) return; // lo maneja onChange
      if (e.target.closest("main, nav")) onClick(e);
    });
    document.addEventListener("change", function (e) { if (e.target.closest("#results")) onChange(e); });
    $("#results").addEventListener("keydown", function (e) {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches(".group[role=button]")) { e.preventDefault(); e.target.click(); }
    });
    $("#query").addEventListener("input", function (e) { state.query = e.target.value; render(); });
    $("#filter").addEventListener("click", openFilters);
    $("#multi").addEventListener("click", function () { state.selecting = true; state.selected.clear(); state.selCtx = state.view + ":" + (state.brandId || ""); render(); });
    $("#selbar .x").addEventListener("click", stopSelecting);
    $("#selbar .b").addEventListener("click", bulkDelete);
    $("#selbar .t").addEventListener("click", function () {
      var todos = state.keys.every(function (k) { return state.selected.has(k); });
      state.keys.forEach(function (k) { if (todos) state.selected.delete(k); else state.selected.add(k); });
      render();
    });
    // Cambio de día o una actividad que se vuelve atrasada.
    setInterval(function () { if (dayStr(0) !== today || lateSig() !== lastLate) render(); }, 15000);
    // Al volver a la pestaña, trae lo que hayan cambiado los demás.
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "visible" || !online) return;
      if ($$("dialog").some(function (d) { return d.open; }) || state.selecting) return;
      fetch("/api/state", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (raw) { if (raw && raw[KEY_DATA]) { applyRaw(raw, false); render(); } }).catch(function () {});
    });
  }

  // Quién inició sesión: saludo, iniciales y botón para salir.
  function loadMe() {
    fetch("/api/me", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (me) {
      if (!me || !me.email) return;
      // Nombre de pila: el de la cuenta de Google; si no viene, la primera parte del correo (fernanda.leveloop -> Fernanda).
      var name = (me.name || "").trim() || me.email.split("@")[0].split(/[._\-+0-9]+/).filter(Boolean)[0] || me.email.split("@")[0];
      var first = name.split(/[\s._\-+0-9]+/).filter(Boolean)[0] || name;
      first = first.charAt(0).toUpperCase() + first.slice(1);
      var nm = $("#hero h1 .name");
      if (nm) nm.textContent = first;
      var el = $(".me");
      if (!el) return;
      el.textContent = name.split(/\s+/).map(function (w) { return w.charAt(0); }).join("").slice(0, 2).toUpperCase();
      el.title = me.email + " · Toca para cerrar sesión";
      el.style.cursor = "pointer";
      el.setAttribute("role", "button");
      el.tabIndex = 0;
      var salir = function () { if (confirm("¿Cerrar sesión de " + me.email + "?")) location.href = "/auth/logout"; };
      el.onclick = salir;
      el.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); salir(); } };
    }).catch(function () {});
  }

  // ---------- Arranque ----------
  function start() {
    bind();
    loadMe();
    fetch("/api/state", { cache: "no-store" })
      .then(function (r) { if (r.status === 401) { toLogin(); throw new Error("401"); } if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function (e) {
        if (e && e.message === "401") return new Promise(function () {}); // ya va a la pantalla de entrar
        online = false;
        toast("No se pudo conectar con el servidor. Mostrando lo guardado en este navegador.");
        return readLocal();
      })
      .then(function (raw) {
        applyRaw(raw, true);
        render();
        loadSlack();
      });
  }
  start();
})();
