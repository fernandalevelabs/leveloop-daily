// Servidor de Leveloop Daily: sirve la app y guarda los datos en Supabase.
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const SB_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const TABLE = "app_state";
const ALLOWED = new Set(["leveloop-brands-v1", "leveloop-demo-v1", "leveloop-team-v1", "leveloop-content-v1", "leveloop-brandinfo-v1"]);
const memory = {}; // respaldo si no hay Supabase configurado (solo para pruebas)

const sb = (p, opts = {}) =>
  fetch(`${SB_URL}/rest/v1/${p}`, {
    ...opts,
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", ...(opts.headers || {}) },
  });

async function readAll() {
  if (!SB_URL) return memory;
  const r = await sb(`${TABLE}?select=key,value`);
  if (!r.ok) throw new Error(await r.text());
  const out = {};
  for (const row of await r.json()) out[row.key] = row.value;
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

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };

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
    if (url.pathname === "/health") { res.writeHead(200); return res.end("ok"); }
    const file = url.pathname === "/" ? "index.html" : path.basename(url.pathname);
    const fp = path.join(__dirname, "public", file);
    if (!fs.existsSync(fp)) { res.writeHead(404); return res.end("No encontrado"); }
    res.writeHead(200, { "Content-Type": types[path.extname(fp)] || "application/octet-stream" });
    fs.createReadStream(fp).pipe(res);
  } catch (e) {
    console.error(e);
    res.writeHead(500); res.end("Error del servidor");
  }
}).listen(PORT, () => console.log(`Leveloop Daily en el puerto ${PORT}`));
