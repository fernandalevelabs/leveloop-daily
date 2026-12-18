// Ficha de cada marca: logo, de qué trata y link a su kit de marca.
(function () {
  var KEY = "leveloop-brandinfo-v1";
  function info() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function norm(s) { return String(s || "").trim().replace(/\s+/g, " ").normalize("NFC"); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function linkOk(u) { return /^https?:\/\/\S+$/i.test(u || ""); }
  function guardar(obj) { return window.__lvSave(KEY, obj); }

  var css = document.createElement("style");
  css.textContent =
    ".brand img.lv-logo{width:100%;height:100%;object-fit:cover;border-radius:inherit;background:#fff}" +
    ".brand.lv-has{background:#fff !important;padding:0;overflow:hidden;border:1px solid #e7e5ed}" +
    ".lv-ficha-btn{margin-left:8px;padding:4px 10px;border-radius:999px;font-size:12px;color:#6e29f8;border:1px solid #d9c9ff;background:#f6f1ff;cursor:pointer;flex:none}" +
    "#lv-ficha label{display:block;margin:10px 0;font-size:14px;color:#666375}" +
    "#lv-ficha input,#lv-ficha textarea{display:block;width:100%;margin-top:4px;padding:9px 10px;border:1px solid #e7e5ed;border-radius:10px;font:inherit}" +
    "#lv-ficha .top{display:flex;gap:14px;align-items:center}" +
    "#lv-ficha .logo{width:72px;height:72px;border-radius:16px;border:1px solid #e7e5ed;display:grid;place-items:center;overflow:hidden;color:#666375;font-size:12px;flex:none}" +
    "#lv-ficha .logo img{width:100%;height:100%;object-fit:cover}" +
    "#lv-ficha .acts{display:flex;gap:10px;justify-content:flex-end;margin-top:12px}" +
    "#lv-ficha .acts button{border-radius:999px;padding:8px 14px;border:1px solid #e7e5ed;background:#fff;font:inherit;cursor:pointer}" +
    "#lv-ficha .acts .ok{background:#6e29f8;color:#fff;border-color:transparent}";
  document.head.appendChild(css);

  // Convierte la imagen a un logo pequeño para guardarlo.
  function leerLogo(file) {
    return new Promise(function (res, rej) {
      if (!file) return res(null);
      var r = new FileReader();
      r.onload = function () {
        var img = new Image();
        img.onload = function () {
          var s = 160, c = document.createElement("canvas"), k = Math.min(s / img.width, s / img.height, 1);
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = function () { rej(new Error("imagen")); };
        img.src = r.result;
      };
      r.onerror = rej;
      r.readAsDataURL(file);
    });
  }

  // Nueva marca: guarda logo, descripción y kit junto con el nombre.
  var pendienteLogo = null;
  var modal = document.getElementById("brand-modal");
  if (modal) {
    var fLogo = document.getElementById("brand-logo"), fDesc = document.getElementById("brand-desc"), fKit = document.getElementById("brand-kit");
    fLogo.addEventListener("change", function () {
      pendienteLogo = null;
      leerLogo(fLogo.files[0]).then(function (d) { pendienteLogo = d; }).catch(function () { alert("No pude leer esa imagen. Prueba con otra."); fLogo.value = ""; });
    });
    new MutationObserver(function () {
      if (modal.open && !modal.dataset.lvReset) { modal.dataset.lvReset = "1"; fLogo.value = ""; fDesc.value = ""; fKit.value = ""; pendienteLogo = null; }
      if (!modal.open) delete modal.dataset.lvReset;
    }).observe(modal, { attributes: true, attributeFilter: ["open"] });
    modal.querySelector("form").addEventListener("submit", function () {
      var nombre = norm(document.getElementById("brand-name").value);
      if (!nombre) return;
      var ya = (window.__lv ? window.__lv.u() : []).some(function (b) { return norm(b).toLowerCase() === nombre.toLowerCase(); });
      if (ya) return;
      var kit = fKit.value.trim();
      if (kit && !linkOk(kit)) kit = "";
      var desc = fDesc.value.trim();
      if (!pendienteLogo && !desc && !kit) return;
      var all = info(); all[nombre] = { logo: pendienteLogo || "", desc: desc, kit: kit };
      guardar(all);
    }, true);
  }

  // Ficha de una marca existente.
  var dlg = document.createElement("dialog");
  dlg.id = "lv-ficha";
  dlg.innerHTML = '<form method="dialog"><h2 style="margin-top:0" class="t"></h2><div class="top"><div class="logo"></div><label style="flex:1">Cambiar logo<input type="file" accept="image/*" class="f"></label></div>' +
    '<label>¿De qué trata la marca?<textarea rows="3" maxlength="500" class="d"></textarea></label>' +
    '<label>Link a su kit de marca<input type="url" placeholder="https://..." class="k"></label><p class="abrir" style="margin:4px 0 0"></p>' +
    '<div class="acts"><button type="button" class="c">Cerrar</button><button class="ok">Guardar</button></div></form>';
  document.body.appendChild(dlg);
  var actual = null, logoNuevo = null;
  dlg.querySelector(".c").onclick = function () { dlg.close(); };
  dlg.querySelector(".f").addEventListener("change", function (e) {
    leerLogo(e.target.files[0]).then(function (d) { logoNuevo = d; if (d) dlg.querySelector(".logo").innerHTML = '<img alt="" src="' + d + '">'; })
      .catch(function () { alert("No pude leer esa imagen. Prueba con otra."); });
  });
  dlg.querySelector("form").addEventListener("submit", function (e) {
    e.preventDefault();
    var kit = dlg.querySelector(".k").value.trim();
    if (kit && !linkOk(kit)) { alert("El link del kit debe empezar con https://"); return; }
    var all = info(), prev = all[actual] || {};
    all[actual] = { logo: logoNuevo || prev.logo || "", desc: dlg.querySelector(".d").value.trim(), kit: kit };
    guardar(all).then(function () { dlg.close(); pintar(true); }).catch(function () { alert("No se pudo guardar. Revisa tu conexión."); });
  });
  function abrirFicha(nombre) {
    actual = nombre; logoNuevo = null;
    var x = info()[nombre] || {};
    dlg.querySelector(".t").textContent = nombre;
    dlg.querySelector(".logo").innerHTML = x.logo ? '<img alt="" src="' + esc(x.logo) + '">' : "Sin logo";
    dlg.querySelector(".f").value = "";
    dlg.querySelector(".d").value = x.desc || "";
    dlg.querySelector(".k").value = x.kit || "";
    dlg.querySelector(".abrir").innerHTML = linkOk(x.kit) ? '<a href="' + esc(x.kit) + '" target="_blank" rel="noopener">Abrir kit de marca ↗</a>' : "";
    dlg.showModal();
  }

  function view() {
    var b = document.querySelectorAll("nav button");
    for (var k = 0; k < b.length; k++) if (b[k].classList.contains("active")) return k;
    return -1;
  }
  function pintar(forzar) {
    var all = info();
    // Logos en lugar del iconito.
    document.querySelectorAll(".brand").forEach(function (b) {
      var lab = b.nextElementSibling;
      if (!lab || !lab.classList.contains("brand-label")) return;
      var x = all[norm(lab.textContent)];
      var src = x && x.logo;
      if (src && (forzar || b.dataset.lvLogo !== src.slice(-24))) {
        b.dataset.lvLogo = src.slice(-24);
        b.classList.add("lv-has");
        b.innerHTML = '<img class="lv-logo" alt="" src="' + esc(src) + '">';
      }
    });
    // Botón de ficha en la vista de Marcas.
    if (view() === 2) {
      document.querySelectorAll("#results .group").forEach(function (gr) {
        if (gr.querySelector(".lv-ficha-btn")) return;
        var lab = gr.querySelector(".brand-label");
        if (!lab) return;
        var b = document.createElement("span");
        b.className = "lv-ficha-btn"; b.setAttribute("role", "button"); b.setAttribute("tabindex", "0");
        b.textContent = "Ficha";
        var go = function (ev) { ev.preventDefault(); ev.stopPropagation(); abrirFicha(norm(lab.textContent)); };
        b.addEventListener("click", go);
        b.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") go(ev); });
        var del = gr.querySelector(".lv-del");
        del ? gr.insertBefore(b, del) : gr.appendChild(b);
      });
    }
  }
  new MutationObserver(function () { pintar(false); }).observe(document.body, { childList: true, subtree: true });
  pintar(false);
})();
