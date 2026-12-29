// Servidor de Leveloop Daily: sirve la app y guarda los datos en Supabase.
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const SB_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const TABLE = "app_state";
// leveloop-daily-v3 guarda el tablero (marcas, estrategias, actividades, contenidos y equipo).
// leveloop-data-v2 guardaba Marca → Estrategias → Actividades; Las claves v1 de marcas y pendientes quedan como respaldo.
const ALLOWED = new Set(["leveloop-daily-v3", "leveloop-data-v2", "leveloop-brands-v1", "leveloop-demo-v1", "leveloop-team-v1", "leveloop-content-v1", "leveloop-brandinfo-v1"]);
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


// ---- Avance diario al canal de Slack (Incoming Webhook) ----
// SLACK_WEBHOOK_URL apunta a #leveloop-agency. Nada sale al canal hasta que alguien lo manda desde la app
// o enciende el envío diario. /cron/avance-diario lo llama un cron de Supabase; manda como máximo una vez al día.
const WEBHOOK = process.env.SLACK_WEBHOOK_URL || "";
const DAILY_KEY = "slack-daily"; // { on, hour, lastSent } (no se puede escribir desde /api/state)
const MX_TZ = "America/Mexico_City";
const ESTATUS = ["Por hacer", "En proceso", "En revisión", "Completado"];
function mxNow() {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-CA", { timeZone: MX_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(new Date())) p[x.type] = x.value;
  return { day: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}`, hour: +p.hour, weekday: p.weekday };
}
const fmtDia = (d, opts) => new Date(d + "T12:00:00Z").toLocaleDateString("es-MX", { ...opts, timeZone: "UTC" });
function avanceDelDia(db) {
  const { day: hoy, hm } = mxNow();
  const acts = (db && db.activities) || [], strats = (db && db.strategies) || [], brands = (db && db.brands) || [];
  const late = (a) => a.s !== 3 && !!a.d && (a.d < hoy || (a.d === hoy && !!a.time && a.time <= hm));
  const lines = ["*Avance diario · " + fmtDia(hoy, { day: "numeric", month: "long" }) + "*"];
  [["Completados", (a) => a.done === hoy], ["Para hoy", (a) => a.d === hoy && a.s !== 3 && !late(a)], ["Atrasados", late]].forEach(([titulo, f]) => {
    const list = acts.filter(f);
    lines.push("", "*" + titulo + " (" + list.length + ")*");
    for (const a of list) {
      const st = strats.find((x) => x.id === a.strategyId), br = st && brands.find((x) => x.id === st.brandId);
      lines.push("• " + (br ? br.name : "Sin marca") + " · " + (st ? st.name + " · " : "") + a.name + " — " + (a.p || "Sin responsable") +
        (a.time ? " · Entrega " + (a.d === hoy ? "" : fmtDia(a.d, { day: "numeric", month: "short" }) + " ") + a.time : "") +
        (a.s === 3 ? "" : " · " + (ESTATUS[a.s] || "")));
    }
  });
  return lines.join("\n");
}
// Mismo avance, con el formato del tablero nuevo (leveloop-daily-v3).
const ESTADOS_V3 = { hacer: "Por hacer", progreso: "En progreso", bloqueo: "Bloqueo", revision: "Revisión", hecho: "Hecho" };
function avanceDelDiaV3(d) {
  const { day: hoy, hm } = mxNow();
  const acts = (d && d.actividades) || [], strats = (d && d.estrategias) || [], marcas = (d && d.clientes) || [], gente = (d && d.gente) || [];
  const late = (a) => a.s !== "hecho" && !!a.f && (a.f < hoy || (a.f === hoy && !!a.hora && a.hora <= hm));
  const lines = ["*Avance diario · " + fmtDia(hoy, { day: "numeric", month: "long" }) + "*"];
  [["Completados", (a) => a.s === "hecho" && a.done === hoy], ["Para hoy", (a) => a.f === hoy && a.s !== "hecho" && !late(a)], ["Atrasados", late], ["Bloqueados", (a) => a.s === "bloqueo"]].forEach(([titulo, f]) => {
    const list = acts.filter(f);
    lines.push("", "*" + titulo + " (" + list.length + ")*");
    for (const a of list) {
      const st = strats.find((x) => x.id === a.e), br = marcas.find((x) => x.id === a.c), p = gente.find((x) => x.id === a.r);
      lines.push("• " + (br ? br.n : "Sin marca") + " · " + (st ? st.n + " · " : "") + a.n + " — " + (p ? p.n : "Sin responsable") +
        (a.hora ? " · Entrega " + (a.f === hoy ? "" : fmtDia(a.f, { day: "numeric", month: "short" }) + " ") + a.hora : "") +
        (a.s === "hecho" ? "" : " · " + (ESTADOS_V3[a.s] || "")) + (a.s === "bloqueo" && a.mot ? " (" + a.mot + ")" : ""));
    }
  });
  return lines.join("\n");
}
async function alCanal(text) {
  const r = await fetch(WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ text: String(text).slice(0, 39000) }) });
  const body = await r.text();
  if (!r.ok) throw new Error(body || "HTTP " + r.status);
}
const dailyCfg = async () => ({ on: false, hour: 18, lastSent: "", ...((await readKey(DAILY_KEY)) || {}) });
let enviandoDiario = false;
async function cronAvance() {
  if (!WEBHOOK) return "sin webhook";
  const cfg = await dailyCfg(), now = mxNow();
  if (!cfg.on) return "apagado";
  if (now.weekday === "Sat" || now.weekday === "Sun") return "fin de semana";
  if (now.hour < cfg.hour) return "todavía no es la hora";
  if (cfg.lastSent === now.day || enviandoDiario) return "ya se mandó hoy";
  enviandoDiario = true;
  try {
    const v3 = await readKey("leveloop-daily-v3");
    await alCanal(v3 ? avanceDelDiaV3(v3) : avanceDelDia(await readKey("leveloop-data-v2")));
    await write(DAILY_KEY, { ...cfg, lastSent: now.day });
    return "enviado";
  } finally { enviandoDiario = false; }
}

// ---- Inicio de sesión con Google (Supabase Auth) ----
// Entra cualquier cuenta de Google. Si ALLOWED_EMAILS tiene correos (separados por coma), solo entran esos.
const crypto = require("crypto");
const ALLOWED_EMAILS = new Set((process.env.ALLOWED_EMAILS || "").split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean));
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.createHash("sha256").update("leveloop-session:" + SB_KEY).digest("hex");
const SESSION_DAYS = 30;
const SECURE = /^https:/.test(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "");
const ANY_GOOGLE = !ALLOWED_EMAILS.size || ALLOWED_EMAILS.has("*");
const canEnter = (email) => ANY_GOOGLE || ALLOWED_EMAILS.has(email);
const authReady = () => !!(SB_URL && SB_KEY && BASE_URL);
const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sign = (data) => b64u(crypto.createHmac("sha256", SESSION_SECRET).update(data).digest());

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function cookie(name, value, maxAge, p = "/") {
  return `${name}=${encodeURIComponent(value)}; Path=${p}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${SECURE ? "; Secure" : ""}`;
}
function getUser(req) {
  const raw = cookies(req).lv_sess || "";
  const [data, sig] = raw.split(".");
  if (!data || !sig) return null;
  const good = sign(data);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try {
    const u = JSON.parse(Buffer.from(data, "base64").toString("utf8"));
    if (!u.e || !u.x || Date.now() > u.x) return null;
    if (!canEnter(String(u.e).toLowerCase())) return null; // si la quitan de la lista, deja de entrar
    return { email: String(u.e).toLowerCase(), name: u.n || "" };
  } catch (e) { return null; }
}
function sessionCookie(email, name) {
  const data = b64u(JSON.stringify({ e: email, n: name, x: Date.now() + SESSION_DAYS * 864e5 }));
  return cookie("lv_sess", data + "." + sign(data), SESSION_DAYS * 86400);
}
const safeNext = (n) => (typeof n === "string" && /^\/(?!\/)[\w\-./?=&%]*$/.test(n) && !n.startsWith("/auth") && !n.startsWith("/login") ? n : "/");

function redirect(res, to, extraHeaders = {}) {
  res.writeHead(302, { Location: to, "Cache-Control": "no-store", ...extraHeaders });
  res.end();
}

function loginPage(res, req, url) {
  const e = url.searchParams.get("e") || "";
  const next = safeNext(url.searchParams.get("next") || "/");
  const correo = escHtml((url.searchParams.get("email") || "").slice(0, 120));
  const msgs = {
    noauth: `El correo <b>${correo}</b> no tiene acceso. Pide que lo agreguen a la lista del equipo.`,
    fail: "No se pudo entrar con Google. Inténtalo otra vez.",
    expired: "El inicio de sesión tardó demasiado. Inténtalo otra vez.",
    out: "Cerraste sesión.",
  };
  const msg = !authReady() ? "Falta configurar el acceso en Render (la conexión con Supabase)." : msgs[e] || "";
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  res.end(`<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Entrar · Leveloop Daily</title>
<script src="/theme.js"></script><link rel="stylesheet" href="/marca.css">
<style>@font-face{font-family:M;src:url(/montserrat.woff2) format("woff2");font-weight:100 900}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:M,system-ui,sans-serif;background:linear-gradient(135deg,#fff7ee,#f1eaff);color:#1d1530;padding:20px}
.card{background:#fff;border-radius:24px;padding:40px 32px;max-width:380px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(74,12,218,.12)}
.top{margin-bottom:24px}.lv-logo{--w:200px}.theme-toggle{position:fixed;top:16px;right:16px}
[data-theme=dark]{color-scheme:dark}[data-theme=dark] body{background:linear-gradient(135deg,#1f1726,#17132a);color:#ece9f4}[data-theme=dark] .card{background:#1b1825;box-shadow:0 20px 60px rgba(0,0,0,.4)}[data-theme=dark] p{color:#c3bed2}[data-theme=dark] a.g{color:#ece9f4;border-color:#3a3450}[data-theme=dark] a.g:hover{background:#241f33}[data-theme=dark] .msg{background:#3a2611;color:#ffc999}
h1{font-size:22px;margin:0 0 8px}p{color:#5d566b;font-size:14px;line-height:1.5;margin:0 0 24px}
a.g{display:flex;align-items:center;justify-content:center;gap:10px;border:1px solid #ddd6ec;border-radius:999px;padding:12px 18px;color:#1d1530;text-decoration:none;font-weight:600}
a.g:hover{background:#f7f3ff}.msg{background:#fff3e8;color:#8a3d00;border-radius:12px;padding:12px;font-size:14px;margin-bottom:20px}</style></head>
<body><button type="button" class="theme-toggle" data-theme-toggle aria-label="Cambiar a modo oscuro"></button><main class="card"><div class="top"><span class="lv-logo" role="img" aria-label="Leveloop Daily"></span></div>
<h1>Hola de nuevo</h1><p>Entra con la cuenta de Google de tu trabajo.</p>
${msg ? `<div class="msg">${msg}</div>` : ""}
${authReady() ? `<a class="g" href="/auth/google?next=${encodeURIComponent(next)}"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Entrar con Google</a>` : ""}
<p style="margin:24px 0 0;font-size:12px"><a href="/privacidad.html" style="color:#7a7390">Aviso de privacidad</a></p>
</main></body></html>`);
}

async function handleAuth(req, res, url) {
  if (url.pathname === "/login") { loginPage(res, req, url); return true; }
  if (url.pathname === "/auth/logout") { redirect(res, "/login?e=out", { "Set-Cookie": cookie("lv_sess", "", 0) }); return true; }
  if (url.pathname === "/auth/google") {
    if (!authReady()) { redirect(res, "/login"); return true; }
    const verifier = b64u(crypto.randomBytes(32));
    const challenge = b64u(crypto.createHash("sha256").update(verifier).digest());
    const next = safeNext(url.searchParams.get("next") || "/");
    const q = new URLSearchParams({ provider: "google", redirect_to: BASE_URL + "/auth/callback", code_challenge: challenge, code_challenge_method: "s256" });
    redirect(res, `${SB_URL}/auth/v1/authorize?${q}`, { "Set-Cookie": cookie("lv_pkce", verifier + "|" + next, 600, "/auth") });
    return true;
  }
  if (url.pathname === "/auth/callback") {
    const clear = cookie("lv_pkce", "", 0, "/auth");
    const [verifier, next] = (cookies(req).lv_pkce || "").split("|");
    const code = url.searchParams.get("code");
    if (url.searchParams.get("error")) { console.error("google login", url.searchParams.get("error_description") || url.searchParams.get("error")); redirect(res, "/login?e=fail", { "Set-Cookie": clear }); return true; }
    if (!verifier || !code) { redirect(res, "/login?e=expired", { "Set-Cookie": clear }); return true; }
    const r = await fetch(`${SB_URL}/auth/v1/token?grant_type=pkce`, {
      method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    });
    const d = await r.json().catch(() => ({}));
    const u = d.user || {};
    const prov = (u.app_metadata && (u.app_metadata.providers || [u.app_metadata.provider])) || [];
    const email = String(u.email || "").toLowerCase();
    if (!r.ok || !email || !prov.includes("google")) { console.error("google login", r.status, d.error_code || d.msg || d.error || ""); redirect(res, "/login?e=fail", { "Set-Cookie": clear }); return true; }
    if (!canEnter(email)) { console.warn("acceso negado a", email); redirect(res, "/login?e=noauth&email=" + encodeURIComponent(email), { "Set-Cookie": clear }); return true; }
    const meta = u.user_metadata || {};
    res.writeHead(302, { Location: safeNext(next), "Cache-Control": "no-store", "Set-Cookie": [clear, sessionCookie(email, String(meta.full_name || meta.name || "").slice(0, 80))] });
    res.end();
    return true;
  }
  return false;
}
// Archivos que la pantalla de entrada necesita sin sesión.
const PUBLIC_FILES = new Set(["/logo.png", "/logo.svg", "/logo-leveloop.svg", "/logo-daily.svg", "/theme.js", "/marca.css", "/montserrat.woff2", "/health", "/favicon.ico", "/privacidad.html"]);

const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2",
};

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (await handleAuth(req, res, url)) return;
    if (url.pathname === "/cron/avance-diario") {
      const r = await cronAvance().catch((e) => { console.error("avance diario", e.message); return "error"; });
      res.writeHead(r === "error" ? 500 : 200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(r);
    }
    const user = getUser(req);
    if (!user && !PUBLIC_FILES.has(url.pathname)) {
      if (url.pathname.startsWith("/api/")) return json(res, 401, { error: "Inicia sesión para continuar." });
      return redirect(res, "/login" + (url.pathname === "/" ? "" : "?next=" + encodeURIComponent(url.pathname)));
    }
    if (url.pathname === "/api/me" && req.method === "GET") return json(res, 200, user);
    if (url.pathname === "/api/state" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return res.end(JSON.stringify(await readAll()));
    }
    if (url.pathname.startsWith("/api/state/") && req.method === "PUT") {
      const key = decodeURIComponent(url.pathname.slice(11));
      if (!ALLOWED.has(key)) { res.writeHead(400); return res.end("clave no válida"); }
      let body = "";
      for await (const c of req) { body += c; if (body.length > 8e6) throw new Error("muy grande"); }
      await write(key, JSON.parse(body));
      res.writeHead(204); return res.end();
    }
    if (url.pathname === "/api/slack/status" && req.method === "GET") {
      const t = (await readKey(TOKENS_KEY)) || {};
      const conectados = {};
      for (const k of Object.keys(t)) conectados[k] = { slackUser: t[k].name || "", mine: t[k].owner === user.email, owned: !!t[k].owner };
      return json(res, 200, { configurado: !!(SLACK_ID && SLACK_SECRET && SLACK_CHANNEL && BASE_URL), conectados });
    }
    if (url.pathname === "/slack/login" && req.method === "GET") {
      if (!SLACK_ID || !BASE_URL) return page(res, "Falta configurar la app de Slack en Render (SLACK_CLIENT_ID).");
      const persona = (url.searchParams.get("persona") || "").slice(0, 80);
      if (!persona) return page(res, "Falta la persona.");
      const state = require("crypto").randomBytes(16).toString("hex");
      pendientes.set(state, { persona, owner: user.email, t: Date.now() });
      const q = new URLSearchParams({ client_id: SLACK_ID, user_scope: "chat:write", redirect_uri: BASE_URL + "/slack/callback", state });
      res.writeHead(302, { Location: "https://slack.com/oauth/v2/authorize?" + q });
      return res.end();
    }
    if (url.pathname === "/slack/callback" && req.method === "GET") {
      const st = pendientes.get(url.searchParams.get("state") || "");
      pendientes.delete(url.searchParams.get("state") || "");
      if (!st || st.owner !== user.email || Date.now() - st.t > 15 * 60 * 1000) return page(res, "El enlace venció. Vuelve a darle Conectar Slack.");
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
      t[st.persona] = { token: d.authed_user.access_token, user: d.authed_user.id, name: nombre, owner: user.email };
      await write(TOKENS_KEY, t);
      return page(res, "Listo, " + escHtml(st.persona) + " quedó conectada a Slack" + (nombre ? " como " + escHtml(nombre) : "") + ".");
    }
    if (url.pathname === "/api/slack/disconnect" && req.method === "POST") {
      const { persona } = JSON.parse(await readBody(req) || "{}");
      const t = (await readKey(TOKENS_KEY)) || {};
      if (t[persona] && t[persona].owner && t[persona].owner !== user.email) return json(res, 403, { error: "Solo quien conectó este Slack puede desconectarlo." });
      delete t[persona]; await write(TOKENS_KEY, t);
      return json(res, 200, { ok: true });
    }
    if (url.pathname === "/api/slack/send" && req.method === "POST") {
      const { persona, text } = JSON.parse(await readBody(req) || "{}");
      if (!SLACK_CHANNEL) return json(res, 400, { error: "Falta SLACK_CHANNEL_ID en Render." });
      const t = (await readKey(TOKENS_KEY)) || {};
      const who = t[persona];
      if (!who) return json(res, 400, { error: persona + " no ha conectado Slack." });
      if (who.owner !== user.email) return json(res, 403, { error: "Solo puedes mandar el avance desde el Slack que tú conectaste." });
      if (!text || !String(text).trim()) return json(res, 400, { error: "El avance está vacío." });
      const r = await fetch("https://slack.com/api/chat.postMessage", {
        method: "POST", headers: { "Content-Type": "application/json; charset=utf-8", Authorization: "Bearer " + who.token },
        body: JSON.stringify({ channel: SLACK_CHANNEL, text: String(text).slice(0, 39000) }),
      });
      const d = await r.json();
      if (!d.ok) return json(res, 400, { error: "Slack respondió: " + d.error });
      return json(res, 200, { ok: true });
    }
    if (url.pathname === "/api/slack/canal" && req.method === "GET") {
      const cfg = await dailyCfg();
      return json(res, 200, { listo: !!WEBHOOK, on: !!cfg.on, hour: cfg.hour, lastSent: cfg.lastSent });
    }
    if (url.pathname === "/api/slack/canal" && req.method === "PUT") {
      const b = JSON.parse(await readBody(req) || "{}"), cfg = await dailyCfg();
      const hour = Math.min(22, Math.max(8, parseInt(b.hour, 10) || cfg.hour));
      const next = { ...cfg, on: !!b.on, hour, by: user.email };
      // Si lo encienden después de la hora, no lo manda hasta mañana.
      if (next.on && !cfg.on && mxNow().hour >= hour) next.lastSent = mxNow().day;
      await write(DAILY_KEY, next);
      return json(res, 200, { listo: !!WEBHOOK, on: next.on, hour: next.hour, lastSent: next.lastSent });
    }
    if (url.pathname === "/api/slack/canal" && req.method === "POST") {
      if (!WEBHOOK) return json(res, 400, { error: "Falta SLACK_WEBHOOK_URL en Render." });
      const { text } = JSON.parse(await readBody(req) || "{}");
      if (!text || !String(text).trim()) return json(res, 400, { error: "El avance está vacío." });
      try { await alCanal(text); } catch (e) { console.error("slack canal", e.message); return json(res, 400, { error: "Slack respondió: " + e.message.slice(0, 120) }); }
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
