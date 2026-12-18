// Servidor de Leveloop Daily: sirve la app y guarda los datos en Supabase.
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const SB_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const TABLE = "app_state";
// leveloop-data-v2 guarda Marca → Estrategias → Actividades. Las claves v1 de marcas y pendientes quedan como respaldo.
const ALLOWED = new Set(["leveloop-data-v2", "leveloop-brands-v1", "leveloop-demo-v1", "leveloop-team-v1", "leveloop-content-v1", "leveloop-brandinfo-v1"]);
const memory = {}; // respaldo si no hay Supabase configurado (solo para pruebas)

const sb = (p, opts = {}) =>
  fetch(`${SB_URL}/rest/v1/${p}`, {
    ...opts,
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", ...(opts.headers || {}) },
  });

async function readAll() {
  if (!SB_URL) { const o = {}; for (const k of Object.keys(memory)) if (ALLOWED.has(k)) o[k] = memory[k]; return o; }
  const r = await sb(`${TABLE}?select=key,value`);
  if (!r.ok) throw new Error(await r.text());
  const out = {};
  for (const row of await r.json()) if (ALLOWED.has(row.key)) out[row.key] = row.value;
  return out;
}

async function write(key, value) {
  if (!SB_URL) { memory[key] = value; return; }
  const r = await sb(`${TABLE}?on_conflict=key`, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(await r.text());
}


// ---- Slack: cada persona conecta su cuenta y los avances salen desde su perfil ----
const SLACK_ID = process.env.SLACK_CLIENT_ID || "";
const SLACK_SECRET = process.env.SLACK_CLIENT_SECRET || "";
const SLACK_CHANNEL = process.env.SLACK_CHANNEL_ID || "";
const BASE_URL = (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "");
const TOKENS_KEY = "slack-tokens"; // nunca se manda al navegador
const pendientes = new Map(); // state -> nombre de la persona

async function readKey(key) {
  if (!SB_URL) return memory[key];
  const r = await sb(`${TABLE}?select=value&key=eq.${encodeURIComponent(key)}`);
  if (!r.ok) throw new Error(await r.text());
  const rows = await r.json();
  return rows[0] ? rows[0].value : undefined;
}
async function readBody(req) {
  let body = "";
  for await (const c of req) { body += c; if (body.length > 2e6) throw new Error("muy grande"); }
  return body;
}
function json(res, code, obj) { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); }
function page(res, msg) {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:system-ui;padding:40px;text-align:center"><p>${msg}</p><p><a href="/">Volver a Leveloop Daily</a></p></body>`);
}
const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2",
};

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/api/state" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return res.end(JSON.stringify(await readAll()));
    }
    if (url.pathname.startsWith("/api/state/") && req.method === "PUT") {
      const key = decodeURIComponent(url.pathname.slice(11));
      if (!ALLOWED.has(key)) { res.writeHead(400); return res.end("clave no válida"); }
      let body = "";
      for await (const c of req) { body += c; if (body.length > 2e6) throw new Error("muy grande"); }
      await write(key, JSON.parse(body));
      res.writeHead(204); return res.end();
    }
    if (url.pathname === "/api/slack/status" && req.method === "GET") {
      const t = (await readKey(TOKENS_KEY)) || {};
      const conectados = {};
      for (const k of Object.keys(t)) conectados[k] = { slackUser: t[k].name || "" };
      return json(res, 200, { configurado: !!(SLACK_ID && SLACK_SECRET && SLACK_CHANNEL && BASE_URL), conectados });
    }
    if (url.pathname === "/slack/login" && req.method === "GET") {
      if (!SLACK_ID || !BASE_URL) return page(res, "Falta configurar la app de Slack en Render (SLACK_CLIENT_ID).");
      const persona = (url.searchParams.get("persona") || "").slice(0, 80);
      if (!persona) return page(res, "Falta la persona.");
      const state = require("crypto").randomBytes(16).toString("hex");
      pendientes.set(state, { persona, t: Date.now() });
      const q = new URLSearchParams({ client_id: SLACK_ID, user_scope: "chat:write", redirect_uri: BASE_URL + "/slack/callback", state });
      res.writeHead(302, { Location: "https://slack.com/oauth/v2/authorize?" + q });
      return res.end();
    }
    if (url.pathname === "/slack/callback" && req.method === "GET") {
      const st = pendientes.get(url.searchParams.get("state") || "");
      pendientes.delete(url.searchParams.get("state") || "");
      if (!st || Date.now() - st.t > 15 * 60 * 1000) return page(res, "El enlace venció. Vuelve a darle Conectar Slack.");
      if (url.searchParams.get("error")) return page(res, "No se conectó Slack.");
      const r = await fetch("https://slack.com/api/oauth.v2.access", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: SLACK_ID, client_secret: SLACK_SECRET, code: url.searchParams.get("code") || "", redirect_uri: BASE_URL + "/slack/callback" }),
      });
      const d = await r.json();
      if (!d.ok || !d.authed_user || !d.authed_user.access_token) { console.error("slack oauth", d.error); return page(res, "Slack no aceptó la conexión (" + escHtml(d.error || "error") + ")."); }
      let nombre = "";
      try {
        const u = await (await fetch("https://slack.com/api/users.info?user=" + d.authed_user.id, { headers: { Authorization: "Bearer " + d.authed_user.access_token } })).json();
        nombre = (u.user && (u.user.real_name || u.user.name)) || "";
      } catch (e) {}
      const t = (await readKey(TOKENS_KEY)) || {};
      t[st.persona] = { token: d.authed_user.access_token, user: d.authed_user.id, name: nombre };
      await write(TOKENS_KEY, t);
      return page(res, "Listo, " + escHtml(st.persona) + " quedó conectada a Slack" + (nombre ? " como " + escHtml(nombre) : "") + ".");
    }
    if (url.pathname === "/api/slack/disconnect" && req.method === "POST") {
      const { persona } = JSON.parse(await readBody(req) || "{}");
      const t = (await readKey(TOKENS_KEY)) || {};
      delete t[persona]; await write(TOKENS_KEY, t);
      return json(res, 200, { ok: true });
    }
    if (url.pathname === "/api/slack/send" && req.method === "POST") {
      const { persona, text } = JSON.parse(await readBody(req) || "{}");
      if (!SLACK_CHANNEL) return json(res, 400, { error: "Falta SLACK_CHANNEL_ID en Render." });
      const t = (await readKey(TOKENS_KEY)) || {};
      const who = t[persona];
      if (!who) return json(res, 400, { error: persona + " no ha conectado Slack." });
      if (!text || !String(text).trim()) return json(res, 400, { error: "El avance está vacío." });
      const r = await fetch("https://slack.com/api/chat.postMessage", {
        method: "POST", headers: { "Content-Type": "application/json; charset=utf-8", Authorization: "Bearer " + who.token },
        body: JSON.stringify({ channel: SLACK_CHANNEL, text: String(text).slice(0, 39000) }),
      });
      const d = await r.json();
      if (!d.ok) return json(res, 400, { error: "Slack respondió: " + d.error });
      return json(res, 200, { ok: true });
    }
    if (url.pathname === "/health") { res.writeHead(200); return res.end("ok"); }
    const file = url.pathname === "/" ? "index.html" : path.basename(url.pathname);
    const fp = path.join(__dirname, "public", file);
    if (!fs.existsSync(fp)) { res.writeHead(404); return res.end("No encontrado"); }
    const ext = path.extname(fp);
    res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream", "Cache-Control": ext === ".woff2" || ext === ".png" ? "public, max-age=604800" : "no-cache" });
    fs.createReadStream(fp).pipe(res);
  } catch (e) {
    console.error(e);
    res.writeHead(500); res.end("Error del servidor");
  }
}).listen(PORT, () => console.log(`Leveloop Daily en el puerto ${PORT}`));
