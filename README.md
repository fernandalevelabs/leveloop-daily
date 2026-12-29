# Leveloop Daily

Tablero de la agencia con el diseño de la propuesta de Alma: **Actividades** (tablero arrastrable por estatus, persona o marca), **Estrategias**, **Contenidos** (semana, mes o etapa) y **Marcas** (ficha, métricas y contenidos). Corre en Render y guarda los datos en Supabase.

Variables de entorno en Render: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y, opcional, `ALLOWED_EMAILS` (si tiene correos separados por coma, solo entran esos; si falta, entra cualquier cuenta de Google), y las de Slack si se usa el envío del avance.
Comandos: Build `npm install`, Start `npm start`. Sin Supabase, `node server.js` guarda en memoria (solo para pruebas).

## Archivos

- `server.js`: sirve `public/`, guarda claves JSON en la tabla `app_state` (`/api/state`) y conecta Slack.
- `public/index.html`, `public/daily.css`, `public/daily.js`: la pantalla (diseño de Alma, sin build ni dependencias).
- `public/sync.js`: guarda en el servidor, trae los cambios del equipo, pasa los datos anteriores al formato nuevo, equipo y avance para Slack.
- `public/contenidos.html`: redirige a la vista Contenidos del tablero.
- No hay bóveda de contraseñas: cualquier cuenta de Google puede entrar, así que no es un lugar seguro para accesos.

## Datos

- `leveloop-daily-v3` (actual): `{ clientes, estrategias, actividades, contenidos, gente }`. La primera vez se arma con las claves de abajo (que no se borran) y suma las marcas, estrategias, actividades y contenidos de la propuesta de Alma que no estaban.
- `leveloop-data-v2`: `{ brands: [{id, name}], strategies: [{id, brandId, name, goal, period, s}], activities: [{id, strategyId, name, p, d, time, s, done}] }`.
- `leveloop-team-v1`: nombres del equipo. `leveloop-brandinfo-v1`: logo, descripción y kit por nombre de marca.
- `leveloop-brands-v1` y `leveloop-demo-v1`: versión anterior. Al abrir la app por primera vez se pasan a `leveloop-data-v2` (cada pendiente queda en la estrategia "General" de su marca) y no se borran.

## Acceso

- Se entra con Google por Supabase Auth (flujo PKCE en el servidor, sin llaves en el navegador). Entra cualquier cuenta de Google; si `ALLOWED_EMAILS` tiene correos, solo pasan esos.
- La sesión es una cookie firmada de 30 días. Quitar un correo de la lista lo saca en su siguiente visita. `SESSION_SECRET` es opcional (si falta, se deriva de la llave de Supabase).
- Todo pide sesión salvo `/login`, `/auth/*`, `/health`, `logo.png` y la fuente. Las rutas `/api/*` responden 401.
- Slack: cada conexión guarda el correo de quien la hizo; solo esa persona puede mandar avances con ella o desconectarla.
- Configuración: cliente OAuth web en Google Cloud con la URL de retorno `https://<proyecto>.supabase.co/auth/v1/callback`; en Supabase, proveedor Google activado, Site URL `https://leveloop-daily.onrender.com` y Redirect URL `https://leveloop-daily.onrender.com/auth/callback`.

## Avance diario a #leveloop-agency

- `SLACK_WEBHOOK_URL` en Render: el Incoming Webhook de la app de Slack, apuntando a #leveloop-agency.
- En la app, "Avance para Slack" tiene "Enviar a #leveloop-agency" y la casilla para mandarlo automático de lunes a viernes a una hora (hora de México, 6 pm por omisión). Viene apagado.
- El envío automático lo dispara un cron de Supabase (Integrations → Cron) que hace GET a `https://leveloop-daily.onrender.com/cron/avance-diario` cada 15 minutos entre 18:00 y 03:59 UTC (`*/15 18-23,0-3 * * *`). La ruta manda como máximo una vez al día, solo si está encendido y ya pasó la hora, así que aguanta que Render tarde en despertar.
