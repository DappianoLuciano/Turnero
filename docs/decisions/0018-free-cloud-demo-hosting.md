# 0018. Hosting gratis de la demo: Render + Neon + Vercel

- Estado: aceptada
- Fecha: 2026-12-20

## Contexto

La demo online corría en la PC del desarrollador: la API y Postgres en local, un túnel de localhost.run hacia la API y
Vercel con `/api` redirigido al túnel. Se caía cuando la PC se apagaba o se cortaba el túnel, y cada túnel nuevo
obligaba a volver a publicar. Hace falta que esté siempre disponible, sin túnel y sin costo.

## Decisión

- **API en Render (plan Free)**, como imagen Docker (`backend/Dockerfile`) definida en `render.yaml`. Se publica sola
  con cada push. Al arrancar aplica las migraciones con `app_migrator`, igual que en desarrollo.
- **Postgres en Neon (plan Free)**. Neon permite crear roles con SQL, así que se mantienen `app_migrator` y
  `app_runtime` sin `BYPASSRLS` (ADR 0003 y 0004). `infra/neon/setup.sql` cumple la función de
  `infra/postgres/init/01-roles.sh` sin necesitar superusuario.
- **Frontend en Vercel** con un `vercel.json` cuyo `/api` apunta a la dirección fija de Render
  (`scripts/publish-site.mjs`). El navegador solo habla con Vercel, así que no hace falta CORS y la cookie del refresh
  token sigue siendo del mismo sitio.
- **`/health/live`**: liveness sin chequear la base. La usan Render y un monitor externo gratis (UptimeRobot, cada
  5 minutos) que evita que Render apague el servicio por inactividad. Como no consulta la base, Neon puede dormirse y
  no consume sus horas gratis. `/health` sigue chequeando la base.
- Se descartaron:
  - **Render Postgres Free**: vence a los 30 días.
  - **Railway y Fly.io**: no tienen plan gratis permanente.
  - **Oracle Cloud Always Free**: requiere tarjeta y mantener un servidor propio.
  - **Render sin monitor**: la primera visita tarda cerca de un minuto.

## Consecuencias

- La demo depende de tres planes gratis que pueden cambiar sus condiciones. Si cambian, mudarla es barato porque la
  API es una imagen Docker estándar y la base es Postgres estándar.
- Render da 750 horas por mes por cuenta: alcanza para un único servicio gratis prendido todo el mes.
- Neon da 100 horas de cómputo y 1 GB por mes. Alcanza para una demo, no para producción con negocios reales. Para
  producción, pasar a planes pagos sin cambiar la arquitectura.
- El seed de desarrollo se corre desde una PC conectada a Neon (`scripts/seed-cloud.mjs`). La API en producción
  sigue negándose a correr `DevSeed`.
- `scripts/demo-up.mjs` y `scripts/demo-online.mjs` quedan para mostrar la versión local. Si se corren, vuelven a
  apuntar Vercel al túnel.
