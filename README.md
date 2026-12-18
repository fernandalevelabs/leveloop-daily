# Leveloop Daily

Prototipo interno de Leveloop para gestionar pendientes por marca, responsable, estatus, fecha y hora local de entrega. Permite registrar marcas y copiar un avance diario para Slack.

Los datos de ejemplo y los cambios en el navegador se guardan localmente. La aplicación aún no incluye autenticación, sincronización con Supabase ni envío directo a Slack. Usa solo datos de prueba.

## Desarrollo

Con Node.js 24 y npm, ejecuta `npm ci` y luego `npm run dev`.

## Compilación

Ejecuta `npm run build` para generar el sitio estático en `dist/`. El proyecto incluye el logotipo de Leveloop y utiliza Montserrat como fuente de respaldo.
