// Leveloop Daily: guarda el tablero en el servidor (/api/state, tabla app_state en Supabase) y lo comparte
// con todo el equipo. La primera vez pasa los datos de la versión anterior (leveloop-data-v2 y demás claves)
// al formato nuevo sin borrarlos: las claves viejas se quedan como respaldo.
"use strict";
const KEY_V3 = "leveloop-daily-v3";
const OLD = { data: "leveloop-data-v2", team: "leveloop-team-v1", info: "leveloop-brandinfo-v1", brands: "leveloop-brands-v1", content: "leveloop-content-v1" };
const DEMO_BRANDS = ["Flora", "Órbita", "Norte", "Marea", "Solana"];
const DEMO_TEAM = ["Fernanda", "Andrés", "Valeria", "Diego", "Mariana"];
const DEMO_TASKS = ["Diseñar carrusel de lanzamiento", "Revisar pauta de Meta Ads", "Enviar propuesta de contenido", "Editar reel de producto", "Programar historias de Instagram", "Ajustar calendario editorial", "Entregar reporte de métricas", "Validar guion de campaña", "Preparar artes para stories", "Actualizar enlaces de campaña", "Redactar copies para anuncios", "Coordinar sesión de fotos", "Preparar brief de video"];
const COL_GENTE = [["#AF398F", "#FCFAF9"], ["#481C7E", "#FCFAF9"], ["#DA7738", "#1A1A1A"], ["#CD5C66", "#1A1A1A"], ["#1A1A1A", "#FCFAF9"], ["#E6D3F3", "#481C7E"]];
const YO = { id: "", nombre: "", email: "" };
let enLinea = true, pendiente = false, tGuarda = 0, ultimo = "", canal = { listo: false, on: false, hour: 18 };

// ---------- utilidades ----------
const clave = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
const mismo = (a, b) => { const x = clave(a), y = clave(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x)))); };
const slug = (n) => ({ fernanda: "fer", fer: "fer" }[clave(n)] || clave(n) || "p" + Date.now().toString(36));
const fotoOk = (u) => typeof u === "string" && (/^data:image\//.test(u) || /^https:\/\/\S+$/.test(u)) && !/["()\\]/.test(u);

function ponGente() {
  GENTE = {};
  (D.gente || []).forEach((g) => { GENTE[g.id] = { n: g.n, i: g.i, c: g.c, ct: g.ct }; });
}
function personaId(nombre, gente) {
  const n = String(nombre || "").trim();
  if (!n) return "";
  let g = gente.find((p) => mismo(p.n, n) || p.id === slug(n));
  if (!g) {
    const k = COL_GENTE[gente.length % COL_GENTE.length];
    let id = slug(n); while (gente.some((p) => p.id === id)) id += "2";
    g = { id, n, i: inicial(n).slice(0, 1).toUpperCase(), c: k[0], ct: k[1] };
    gente.push(g);
  }
  return g.id;
}

// Rellena lo que falte para que el tablero no se rompa con datos viejos o a medias.
function normaliza(d) {
  d.clientes = Array.isArray(d.clientes) ? d.clientes : [];
  d.estrategias = Array.isArray(d.estrategias) ? d.estrategias : [];
  d.actividades = Array.isArray(d.actividades) ? d.actividades : [];
  d.contenidos = Array.isArray(d.contenidos) ? d.contenidos : [];
  d.gente = Array.isArray(d.gente) && d.gente.length ? d.gente : Object.entries(GENTE0).map(([id, g]) => ({ id, ...g }));
  d.clientes.forEach((c) => { c.ficha ||= {}; c.metricas ||= []; c.cuentas = []; c.foto = fotoOk(c.foto) ? c.foto : ""; c.fase ||= "Activa"; c.i ||= inicial(c.n || "M"); c.c ||= "#481C7E"; c.ct ||= "#FCFAF9"; });
  delete d.boveda;
  d.estrategias.forEach((e) => { e.metricas ||= []; e.meta ||= []; e.areas ||= []; e.s ||= "hacer"; });
  d.actividades.forEach((x) => { x.metricas ||= []; x.ent ||= []; x.area ||= []; x.s ||= "hacer"; ["que", "por", "cond", "evi", "mot", "f", "r", "e"].forEach((k) => { if (x[k] == null) x[k] = ""; }); });
  d.contenidos.forEach((x) => { x.redes ||= []; x.s ||= "grabar"; ["tipo", "gan", "guion", "copy", "g", "mat", "evi", "f", "hora", "r", "e"].forEach((k) => { if (x[k] == null) x[k] = ""; }); });
  return d;
}

// ---------- paso de la versión anterior ----------
function deVersionAnterior(raw) {
  const out = { version: 3, clientes: [], estrategias: [], actividades: [], contenidos: [], gente: Object.entries(GENTE0).map(([id, g]) => ({ id, ...g })) };
  const v2 = raw[OLD.data] && Array.isArray(raw[OLD.data].brands) ? raw[OLD.data] : { brands: [], strategies: [], activities: [] };
  const info = raw[OLD.info] && typeof raw[OLD.info] === "object" ? raw[OLD.info] : {};
  const EST_A = ["hacer", "progreso", "revision", "hecho"], EST_E = ["hacer", "progreso", "revision", "hecho"];
  if (Array.isArray(raw[OLD.team])) raw[OLD.team].forEach((n) => personaId(n, out.gente));

  const stratOf = (id) => v2.strategies.find((s) => s.id === id);
  const actsOfBrand = (bid) => v2.activities.filter((a) => { const s = stratOf(a.strategyId); return s && s.brandId === bid; });
  v2.brands.forEach((b, i) => {
    const acts = actsOfBrand(b.id);
    // Las marcas de ejemplo de la versión anterior (Flora, Órbita…) no se pasan si siguen con sus pendientes de ejemplo.
    if (DEMO_BRANDS.includes(b.name) && acts.every((a) => DEMO_TASKS.includes(a.name))) return;
    if (b.name === "Sin marca" && !acts.length) return;
    const inf = info[String(b.name || "").trim().replace(/\s+/g, " ").normalize("NFC")] || {};
    const k = COLORES[out.clientes.length % COLORES.length];
    out.clientes.push({ id: b.id, n: b.name, i: inicial(b.name), c: k[0], ct: k[1], ficha: { vende: inf.desc || "", links: inf.kit || "" }, cuentas: [], foto: fotoOk(inf.logo) ? inf.logo : "", metricas: [], fase: "Activa" });
  });
  const vivo = (bid) => out.clientes.some((c) => c.id === bid);
  v2.strategies.forEach((s) => {
    if (!vivo(s.brandId)) return;
    if (s.name === "General" && !s.goal) return; // lo que estaba en "General" queda como extrapuntual
    out.estrategias.push({ id: s.id, n: s.name, c: s.brandId, r: "", s: EST_E[s.s] || "progreso", f: "", obj: s.goal || "", periodo: s.period || "", meta: [], pub: "", msj: "", pres: "", areas: [], metricas: [] });
  });
  v2.activities.forEach((a) => {
    const s = stratOf(a.strategyId);
    if (!s || !vivo(s.brandId)) return;
    const e = out.estrategias.some((x) => x.id === s.id) ? s.id : "";
    out.actividades.push({ id: a.id, n: a.name || "Sin nombre", c: s.brandId, e, r: personaId(a.p, out.gente), s: EST_A[a.s] || "hacer", f: a.d || "", hora: a.time || "", done: a.done || "", que: "", por: "", cond: "", evi: "", mot: "", area: [], ent: [], metricas: [] });
  });

  // Contenidos de la página anterior (se guardaban con el número de marca y de persona).
  const viejos = Array.isArray(raw[OLD.content]) ? raw[OLD.content] : [];
  const bList = Array.isArray(raw[OLD.brands]) ? raw[OLD.brands] : DEMO_BRANDS, tList = Array.isArray(raw[OLD.team]) ? raw[OLD.team] : DEMO_TEAM;
  const ESTC_V = ["grabar", "grabado", "edicion", "publicado"], FORM = ["Reel", "Historia", "Carrusel", "Publicación", "Video largo", "Vlog", "En vivo"];
  viejos.forEach((x) => {
    const bn = bList[x.brand];
    if (!x.title || !bn) return;
    let c = out.clientes.find((q) => mismo(q.n, bn));
    if (!c) {
      if (DEMO_BRANDS.includes(bn)) return;
      const k = COLORES[out.clientes.length % COLORES.length];
      c = { id: "c" + clave(bn), n: bn, i: inicial(bn), c: k[0], ct: k[1], ficha: {}, cuentas: [], foto: "", metricas: [], fase: "Activa" };
      out.clientes.push(c);
    }
    out.contenidos.push(ct("v_" + x.id, x.title, c.id, "", personaId(tList[x.person], out.gente), ESTC_V[x.status] || "grabar", x.date || "", x.time || "", { tipo: FORM[x.format] || "", guion: x.notes || "" }));
  });
  return out;
}

// Suma las marcas, estrategias, actividades y contenidos de la propuesta de Alma que no estén ya.
function sumaPropuesta(d) {
  const S = SEMILLA(), ids = {};
  S.clientes.forEach((c) => {
    const ya = d.clientes.find((q) => mismo(q.n, c.n));
    if (ya) {
      ids[c.id] = ya.id;
      for (const k in c.ficha) if (!ya.ficha[k]) ya.ficha[k] = c.ficha[k];
      if (!ya.metricas.length) ya.metricas = c.metricas;
    } else {
      let id = c.id; while (d.clientes.some((q) => q.id === id)) id += "_";
      ids[c.id] = id; d.clientes.push({ ...c, id });
    }
  });
  const eid = {};
  S.estrategias.forEach((e) => {
    const c = ids[e.c], ya = d.estrategias.find((q) => q.c === c && mismo(q.n, e.n));
    if (ya) { eid[e.id] = ya.id; return; }
    let id = "p" + e.id; while (d.estrategias.some((q) => q.id === id)) id += "_";
    eid[e.id] = id; d.estrategias.push({ ...e, id, c, metricas: e.metricas || [] });
  });
  S.actividades.forEach((x) => {
    const c = ids[x.c];
    if (d.actividades.some((q) => q.c === c && clave(q.n) === clave(x.n))) return;
    d.actividades.push({ ...x, id: "p" + x.id, c, e: x.e ? eid[x.e] || "" : "", metricas: [] });
  });
  S.contenidos.forEach((x) => {
    const c = ids[x.c];
    if (d.contenidos.some((q) => q.c === c && clave(q.n) === clave(x.n))) return;
    d.contenidos.push({ ...x, id: "p" + x.id, c, e: x.e ? eid[x.e] || "" : "" });
  });
  return d;
}

// ---------- guardar ----------
function aLogin() { location.href = "/login?next=" + encodeURIComponent(location.pathname + location.hash); }
function guardar() {
  const body = JSON.stringify(D);
  try { localStorage.setItem(KEY_V3, body); } catch (e) {}
  if (!enLinea) return;
  pendiente = true;
  clearTimeout(tGuarda);
  tGuarda = setTimeout(sube, 500);
}
function sube(keep) {
  clearTimeout(tGuarda);
  if (!pendiente) return Promise.resolve();
  const body = JSON.stringify(D);
  pendiente = false;
  return fetch("/api/state/" + KEY_V3, { method: "PUT", headers: { "Content-Type": "application/json" }, body, keepalive: !!keep && body.length < 60000 })
    .then((r) => { if (r.status === 401) return aLogin(); if (!r.ok) throw new Error(r.status); ultimo = body; })
    .catch(() => { pendiente = true; avisa("No se pudo guardar el cambio. Revisa tu conexión; lo intento otra vez.", "Reintentar", () => sube()); });
}
addEventListener("pagehide", () => { if (pendiente) sube(true); });

// Trae lo que cambiaron los demás, si no estás a media edición.
function ocupado() {
  const a = document.activeElement;
  return pendiente || G || $$("dialog").some((x) => x.open) || (a && /INPUT|TEXTAREA/.test(a.tagName) && a.id !== "q");
}
function refresca() {
  if (!enLinea || document.visibilityState !== "visible" || ocupado()) return;
  fetch("/api/state", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((raw) => {
    const v = raw && raw[KEY_V3];
    if (!v || ocupado()) return;
    const txt = JSON.stringify(v);
    if (txt === ultimo) return;
    ultimo = txt; D = normaliza(v); ponGente(); pinta();
  }).catch(() => {});
}
document.addEventListener("visibilitychange", refresca);
setInterval(refresca, 45000);

// ---------- personas (filtro del tablero y equipo) ----------
function pintaGente() {
  ponGente();
  $("#gente").innerHTML = Object.keys(GENTE).map((k) => `<button class="per" data-p="${k}" aria-pressed="false">${av(k, 1)}${esc(GENTE[k].n)}</button>`).join("") +
    `<button class="per equipo" id="equipo" title="Agregar o quitar personas">${ic("mas", 18)}Equipo</button>`;
}
function abreEquipo() {
  const dc = $("#chico");
  const fila = (g) => `<div class="item" data-g="${esc(g.id)}">${av(g.id, 1)}<input class="inp" value="${esc(g.n)}" aria-label="Nombre de ${esc(g.n)}"><button type="button" class="quita" data-quita="${esc(g.id)}" aria-label="Quitar a ${esc(g.n)}">${I.x}</button></div>`;
  const pinta2 = () => {
    ponGente();
    dc.innerHTML = `<div class="franja"></div><form class="chico"><h2>Equipo</h2><p class="gris">Quienes aparecen para asignar actividades, estrategias y contenidos.</p><div>${D.gente.map(fila).join("")}</div><label><span class="lb">Agregar persona</span><input class="inp" id="nuevaP" placeholder="Nombre y presiona Enter"></label><div class="fin2"><button type="button" class="btn" id="eNo">Cerrar</button><button class="btn pri">Guardar</button></div></form>`;
  };
  pinta2();
  dc.onclick = (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.id === "eNo") return dc.close();
    if (b.dataset.quita) {
      const g = D.gente.find((p) => p.id === b.dataset.quita);
      const n = D.actividades.filter((x) => x.r === g.id).length + D.estrategias.filter((x) => x.r === g.id).length + D.contenidos.filter((x) => x.r === g.id).length;
      if (n && !confirm(`${g.n} tiene ${n} ${n === 1 ? "pendiente asignado" : "pendientes asignados"}. Si la quitas, quedan sin asignar. ¿Quitarla?`)) return;
      [...D.actividades, ...D.estrategias, ...D.contenidos].forEach((x) => { if (x.r === g.id) x.r = ""; });
      D.gente = D.gente.filter((p) => p !== g); guardar(); pinta2(); pinta();
    }
  };
  const agrega = () => { const i = $("#nuevaP", dc), v = i.value.trim(); if (!v) return false; if (D.gente.some((p) => mismo(p.n, v))) { avisa("Esa persona ya está en el equipo."); return false; } personaId(v, D.gente); guardar(); pinta2(); pinta(); $("#nuevaP", dc).focus(); return true; };
  dc.onkeydown = (ev) => { if (ev.target.id === "nuevaP" && ev.key === "Enter") { ev.preventDefault(); agrega(); } };
  dc.onsubmit = (ev) => {
    ev.preventDefault(); agrega();
    $$(".item[data-g]", dc).forEach((r) => { const g = D.gente.find((p) => p.id === r.dataset.g), v = $("input", r).value.trim(); if (g && v) { g.n = v; g.i = g.id === "alma" ? "" : inicial(v).slice(0, 1).toUpperCase(); } });
    guardar(); dc.close(); pinta(); avisa("Equipo guardado");
  };
  dc.onclose = () => { dc.innerHTML = ""; };
  dc.showModal();
}

// ---------- avance para Slack ----------
function abreAvance(t) {
  const dc = $("#chico"), horas = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  const hTxt = (h) => `${h % 12 || 12}:00 ${h < 12 ? "am" : "pm"}`;
  dc.innerHTML = `<div class="franja"></div><form class="chico"><h2>Avance para Slack</h2><p class="gris">Puedes editarlo antes de copiarlo o mandarlo.</p><textarea class="inp avance-txt" aria-label="Avance">${esc(t)}</textarea>
  ${canal.listo ? `<label class="item"><input type="checkbox" id="diario" ${canal.on ? "checked" : ""}><span>Mandarlo solo a #leveloop-agency de lunes a viernes a las <select id="hora" aria-label="Hora del envío diario">${horas.map((h) => `<option value="${h}" ${h === canal.hour ? "selected" : ""}>${hTxt(h)}</option>`).join("")}</select></span></label><p class="gris" id="dMsg"></p>` : ""}
  <div class="fin2"><button type="button" class="btn" id="aNo">Cerrar</button>${canal.listo ? '<button type="button" class="btn" id="aCanal">Enviar a #leveloop-agency</button>' : ""}<button class="btn pri" id="aCopia">Copiar avance</button></div></form>`;
  const txt = () => $(".avance-txt", dc).value;
  dc.onclick = (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.id === "aNo") dc.close();
    if (b.id === "aCanal") {
      if (!confirm("¿Mandar este avance a #leveloop-agency? Lo verá todo el canal.")) return;
      b.disabled = true;
      fetch("/api/slack/canal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: txt() }) })
        .then((r) => r.json().then((d) => { if (!r.ok) throw new Error(d.error || r.status); avisa("Avance enviado a #leveloop-agency"); dc.close(); }))
        .catch((e) => { b.disabled = false; avisa("No se pudo enviar: " + e.message); });
    }
  };
  const guardaDiario = () => {
    const on = $("#diario", dc).checked, hour = +$("#hora", dc).value, m = $("#dMsg", dc);
    fetch("/api/slack/canal", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on, hour }) })
      .then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { canal = d; m.textContent = d.on ? `Listo: sale solo de lunes a viernes a las ${hTxt(d.hour)}.` : "Envío diario apagado."; })
      .catch(() => { m.textContent = "No se pudo guardar el envío diario."; });
  };
  if (canal.listo) { $("#diario", dc).onchange = guardaDiario; $("#hora", dc).onchange = () => { if ($("#diario", dc).checked) guardaDiario(); }; }
  dc.onsubmit = (ev) => {
    ev.preventDefault();
    const t2 = txt(), viejo = () => { const a = document.createElement("textarea"); a.value = t2; document.body.append(a); a.select(); const r = document.execCommand("copy"); a.remove(); return r; };
    const bien = () => avisa("Avance copiado. Pégalo en Slack.");
    (navigator.clipboard?.writeText(t2) || Promise.reject()).then(bien, () => (viejo() ? bien() : avisa("No se pudo copiar. Revisa los permisos del navegador.")));
  };
  dc.onclose = () => { dc.innerHTML = ""; };
  dc.showModal();
}

// ---------- sesión ----------
function salir() { if (confirm("¿Cerrar sesión" + (YO.email ? " de " + YO.email : "") + "?")) location.href = "/auth/logout"; }
function quienSoy() {
  return fetch("/api/me", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((me) => {
    if (!me || !me.email) return;
    const nom = (me.name || "").trim() || me.email.split("@")[0].split(/[._\-+0-9]+/).filter(Boolean)[0] || me.email.split("@")[0];
    let pila = nom.split(/[\s._\-+0-9]+/).filter(Boolean)[0] || nom;
    pila = pila.charAt(0).toUpperCase() + pila.slice(1);
    YO.nombre = pila; YO.email = me.email;
    const b = $("#yo");
    b.textContent = nom.split(/\s+/).map((w) => w.charAt(0)).join("").slice(0, 2).toUpperCase();
    b.title = me.email + " · Cerrar sesión";
    b.setAttribute("aria-label", "Cerrar sesión de " + me.email);
  }).catch(() => {});
}

// ---------- arranque ----------
function arranca() {
  YO.nombre = "equipo";
  const vista = location.hash.slice(1);
  if (["actividades", "estrategias", "contenidos", "clientes"].includes(vista)) V.vista = vista;
  Promise.all([
    quienSoy(),
    fetch("/api/state", { cache: "no-store" })
      .then((r) => { if (r.status === 401) { aLogin(); throw new Error("401"); } if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch((e) => {
        if (e && e.message === "401") return new Promise(() => {});
        enLinea = false;
        avisa("No se pudo conectar con el servidor. Muestro lo guardado en este navegador; los cambios no se van a compartir.");
        let v = null; try { v = JSON.parse(localStorage.getItem(KEY_V3)); } catch (err) {}
        return v ? { [KEY_V3]: v } : {};
      }),
  ]).then(([, raw]) => {
    const v = raw[KEY_V3];
    if (v && Array.isArray(v.clientes)) { D = normaliza(v); ultimo = JSON.stringify(v); }
    else {
      D = normaliza(sumaPropuesta(normaliza(deVersionAnterior(raw))));
      if (enLinea) guardar(); // las claves anteriores quedan intactas como respaldo
    }
    ponGente();
    const yo = D.gente.find((g) => mismo(g.n, YO.nombre));
    YO.id = yo ? yo.id : "";
    pinta();
  });
  fetch("/api/slack/canal", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((c) => { if (c) canal = c; }).catch(() => {});
}
arranca();
