// Slack: conectar la cuenta de cada persona y mandar el avance desde su perfil.
(function () {
  var estado = { configurado: false, conectados: {} }, cargado = false;
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function cargar() {
    return fetch("/api/slack/status", { cache: "no-store" }).then(function (r) { return r.json(); })
      .then(function (s) { estado = s; cargado = true; pintar(); }).catch(function () {});
  }
  var css = document.createElement("style");
  css.textContent =
    ".lv-slack{margin-left:8px;padding:4px 10px;border-radius:999px;font-size:12px;border:1px solid #d6cdea;background:#fff;color:#4a154b;cursor:pointer;flex:none;white-space:nowrap}" +
    ".lv-slack.on{background:#ecfdf3;border-color:#b7ebcc;color:#1b7565}" +
    ".lv-send{display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap}" +
    ".lv-send select{flex:1;min-width:140px;padding:9px;border-radius:10px;border:1px solid #e7e5ed;font:inherit}" +
    ".lv-send button{padding:9px 14px;border-radius:999px;border:0;background:#4a154b;color:#fff;font:inherit;cursor:pointer}" +
    ".lv-send small{width:100%;color:#666375}";
  document.head.appendChild(css);

  function view() {
    var b = document.querySelectorAll("nav button");
    for (var k = 0; k < b.length; k++) if (b[k].classList.contains("active")) return k;
    return -1;
  }
  function nombreDe(gr) {
    var t = gr.cloneNode(true);
    t.querySelectorAll("small,svg,.avatar,.lv-del,.lv-slack,.lv-sel,.lv-ficha-btn").forEach(function (x) { x.remove(); });
    return t.textContent.trim();
  }

  function pintar() {
    if (!cargado) return;
    // Botón Conectar Slack en el Equipo.
    if (view() === 3 && estado.configurado) {
      document.querySelectorAll("#results .group").forEach(function (gr) {
        if (gr.querySelector(".lv-slack")) return;
        var nombre = nombreDe(gr);
        var con = estado.conectados[nombre];
        var b = document.createElement("span");
        b.className = "lv-slack" + (con ? " on" : "");
        b.setAttribute("role", "button"); b.setAttribute("tabindex", "0");
        b.textContent = con ? "Slack conectado ✓" : "Conectar Slack";
        b.title = con ? "Conectado como " + (con.slackUser || nombre) + ". Toca para desconectar." : "Conectar la cuenta de Slack de " + nombre;
        var go = function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          if (con) {
            if (!confirm("¿Desconectar el Slack de " + nombre + "?")) return;
            fetch("/api/slack/disconnect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ persona: nombre }) })
              .then(function () { location.reload(); });
          } else {
            location.href = "/slack/login?persona=" + encodeURIComponent(nombre);
          }
        };
        b.addEventListener("click", go);
        b.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") go(ev); });
        var del = gr.querySelector(".lv-del");
        del ? gr.insertBefore(b, del) : gr.appendChild(b);
      });
    }
    // Enviar a Slack desde el diálogo del avance.
    var dlg = document.querySelector("dialog");
    if (dlg && dlg.open && estado.configurado) {
      var copy = dlg.querySelector("#copy"), ta = dlg.querySelector("textarea");
      if (copy && ta && !dlg.querySelector(".lv-send")) {
        var nombres = Object.keys(estado.conectados);
        var box = document.createElement("div");
        box.className = "lv-send";
        if (!nombres.length) {
          box.innerHTML = "<small>Para mandarlo a Slack desde tu perfil, conecta tu cuenta en Equipo → Conectar Slack.</small>";
        } else {
          box.innerHTML = '<select aria-label="Enviar como">' + nombres.map(function (n) { return "<option>" + esc(n) + "</option>"; }).join("") +
            '</select><button type="button">Enviar a Slack</button><small class="msg"></small>';
          box.querySelector("button").onclick = function () {
            var who = box.querySelector("select").value, btn = this, msg = box.querySelector(".msg");
            if (!confirm("¿Mandar este avance a Slack como " + who + "?")) return;
            btn.disabled = true; msg.textContent = "Enviando...";
            fetch("/api/slack/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ persona: who, text: ta.value }) })
              .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
              .then(function (x) { msg.textContent = x.ok ? "Enviado a Slack ✓" : (x.d.error || "No se pudo enviar."); btn.disabled = x.ok; })
              .catch(function () { msg.textContent = "No se pudo enviar. Revisa tu conexión."; btn.disabled = false; });
          };
        }
        copy.parentNode.insertBefore(box, copy.nextSibling);
      }
    }
  }
  new MutationObserver(pintar).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
  cargar();
})();
