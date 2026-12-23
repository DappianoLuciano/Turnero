# Demo online permanente (gratis)

La demo queda en internet las 24 horas, sin túnel y con la PC apagada:

| Pieza | Dónde | Plan |
|---|---|---|
| Frontend (panel y reservas) | Vercel, proyecto `turnero-demo` | Hobby (gratis) |
| API (.NET, imagen Docker) | Render, servicio `turnero-api` | Free |
| Base (Postgres 17 con RLS) | Neon, proyecto `turnero` | Free |
| "Despertador" | UptimeRobot, visita `/health/live` cada 5 minutos | Free |

Render apaga los servicios gratis que pasan 15 minutos sin visitas, y después tardan cerca de un minuto en responder.
El despertador lo evita. Visita `/health/live`, que no consulta la base, así Neon igual puede dormirse cuando nadie usa
la demo y no se gastan sus horas gratis. La decisión está en el [ADR 0018](decisions/0018-free-cloud-demo-hosting.md).

Todo se hace una sola vez. Se tarda unos 30 minutos.

## 0. Requisitos

- La rama subida a GitHub (`git push`): Render construye la API desde el repo.
- Docker Desktop abierto (el paso 3 lo usa) y `vercel login` hecho (como para la demo con túnel).
- Dos contraseñas largas y aleatorias, una para cada rol de la base. Generalas con:

  ```bash
  node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
  ```

## 1. Base de datos en Neon

> **Ya está hecho** (2026-12-20). El proyecto es `Turnero` (`rough-mountain-71276567`), en la región AWS São Paulo,
> con Postgres 18. Ya tiene los roles y la base `turnero`. El repo está vinculado con `neon init` (archivo `.neon`), y
> el host y las contraseñas están en `.env.cloud`. Lo que sigue queda como referencia, por si hay que rehacerlo.

1. Entrá a [neon.com](https://neon.com) y creá una cuenta (con GitHub, sin tarjeta).
2. **New project**: nombre `turnero`, Postgres **17**, región **AWS US East (N. Virginia)**.
3. Abrí el **SQL Editor** con la base `neondb`. Pegá [infra/neon/setup.sql](../infra/neon/setup.sql), reemplazá
   `CHANGE-ME-MIGRATOR` y `CHANGE-ME-RUNTIME` por tus dos contraseñas y ejecutalo.
4. En el selector de base del SQL Editor elegí `turnero` y ejecutá:

   ```sql
   REVOKE ALL ON SCHEMA public FROM PUBLIC;
   ```

5. En **Connect**, desactivá *Connection pooling* y anotá:
   - el **host** (`ep-….us-east-1.aws.neon.tech`, sin `-pooler`);
   - la cadena completa de `neondb_owner` (`postgresql://neondb_owner:…`), que se usa en el paso 3.

## 2. API en Render

1. Entrá a [render.com](https://render.com) y creá una cuenta con GitHub (sin tarjeta).
2. **New → Blueprint**, elegí el repo `Turnero` y la rama a publicar. Render lee [render.yaml](../render.yaml).
3. Te pide dos valores (reemplazá el host y las contraseñas):

   ```text
   ConnectionStrings__App
   Host=ep-xxxx.us-east-1.aws.neon.tech;Database=turnero;Username=app_runtime;Password=<runtime>;SSL Mode=Require

   ConnectionStrings__Migrations
   Host=ep-xxxx.us-east-1.aws.neon.tech;Database=turnero;Username=app_migrator;Password=<migrator>;SSL Mode=Require
   ```

   La clave de los JWT (`Jwt__SigningKey`) la genera Render.
4. **Apply**. El primer deploy tarda entre 5 y 10 minutos. Al arrancar, la API aplica las migraciones.
5. Abrí `https://<tu-servicio>.onrender.com/health`. Tiene que decir `"status":"Healthy"`. La dirección exacta
   figura arriba en la página del servicio. Si el nombre `turnero-api` estaba tomado, Render le agrega un sufijo.

## 3. Datos de la demo

1. Copiá [infra/cloud.env.example](../infra/cloud.env.example) a `.env.cloud`, en la raíz del repo. Ese archivo está
   en `.gitignore`, así que no se sube. Completalo con la dirección de Render, el host de Neon, las dos contraseñas y
   la cadena de `neondb_owner`.
2. Corré:

   ```bash
   node scripts/seed-cloud.mjs
   ```

   Crea Barbería Demo y Panny Barber con sus usuarios, y después carga servicios, horarios, clientes, turnos y cobros
   por la API de Render. Si lo corrés de nuevo, no duplica nada.

## 4. Frontend en Vercel

```bash
node scripts/publish-site.mjs https://<tu-servicio>.onrender.com
```

Publica en el mismo proyecto de Vercel que usaba la demo con túnel, así que los links no cambian. Al terminar los
imprime.

> **No vuelvas a usar `Levantar demo.cmd` ni `scripts/demo-online.mjs`.** Esos scripts vuelven a apuntar Vercel a un
> túnel de esta PC. Si los corriste sin querer, repetí este paso.

## 5. Despertador en UptimeRobot

1. Entrá a [uptimerobot.com](https://uptimerobot.com) y creá una cuenta gratis.
2. **New monitor**: tipo *HTTP(s)*, URL `https://<tu-servicio>.onrender.com/health/live`, intervalo **5 minutes**.
3. Si querés que te avise cuando la API se cae, configurá tu mail en las alertas.

## Mantenimiento

- **Cambios en la API**: cada push a la rama elegida en Render dispara un deploy nuevo. Las migraciones se aplican
  solas.
- **Cambios en el frontend**: volvé a correr el paso 4.
- **Logs de la API**: en Render, servicio `turnero-api` → *Logs*.
- **Regenerar los turnos con fechas nuevas**: en Neon, borrá la base `turnero` y repetí desde el paso 1.3 (los roles
  ya existen, así que salteá los `CREATE ROLE`). Después reiniciá el servicio en Render (*Manual Deploy*) y corré el
  paso 3.

## Límites de los planes gratis

Los planes gratis cambian. Si algo deja de andar, revisá primero la página de precios de cada servicio.

- **Render**: 750 horas por mes de servicios gratis por cuenta, que alcanzan para uno prendido todo el mes. No agregues
  un segundo servicio gratis, porque se reparten esas horas. Al reiniciarse se pierde el disco local, pero la API no
  guarda nada en disco.
- **Neon**: 1 GB de datos y 100 horas de cómputo (CU-hora) por mes. Se duerme a los 5 minutos sin consultas y despierta
  en menos de un segundo, así que solo consume horas mientras alguien usa la demo.
- **WhatsApp** está apagado en Render (`WhatsApp__Enabled=false`). Para prenderlo, cargá en Render las variables de
  [docs/whatsapp.md](whatsapp.md).
