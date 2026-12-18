# Leveloop Daily

Seguimiento de pendientes de la agencia, organizado por **Marca → Estrategias → Actividades**. Corre en Render y guarda los datos en Supabase.

Variables de entorno en Render: `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (y las de Slack si se usa el envío del avance).
Comandos: Build `npm install`, Start `npm start`. Sin Supabase, `node server.js` guarda en memoria (solo para pruebas).

## Archivos

- `server.js`: sirve `public/`, guarda claves JSON en la tabla `app_state` (`/api/state`) y conecta Slack.
- `public/index.html`, `public/app.css`, `public/app.js`, `public/icons.js`: la app (sin build ni dependencias).
- `public/contenidos.html`: tabla de contenidos por grabar en la semana.

## Datos

- `leveloop-data-v2`: `{ brands: [{id, name}], strategies: [{id, brandId, name, goal, period, s}], activities: [{id, strategyId, name, p, d, time, s, done}] }`.
- `leveloop-team-v1`: nombres del equipo. `leveloop-brandinfo-v1`: logo, descripción y kit por nombre de marca.
- `leveloop-brands-v1` y `leveloop-demo-v1`: versión anterior. Al abrir la app por primera vez se pasan a `leveloop-data-v2` (cada pendiente queda en la estrategia "General" de su marca) y no se borran.
