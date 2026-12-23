# Turnero

SaaS de gestión para locales que trabajan con turnos (barberías, peluquerías, centros de uñas, estética):
panel del negocio y web pública de reservas, multi-negocio.

> Estado: **etapa 0 (bases)**. Hay estructura, multi-tenant con RLS, autenticación y documentación.
> Todavía no hay funcionalidad de negocio.

- Arquitectura: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Decisiones (ADRs): [docs/decisions/](docs/decisions/)
- Guía para sesiones con Claude: [CLAUDE.md](CLAUDE.md)
- Deploy: [docs/DEPLOY.md](docs/DEPLOY.md)

## Requisitos

| Herramienta | Versión | Notas |
|-------------|---------|-------|
| [.NET SDK](https://dotnet.microsoft.com/download) | 10.0.x | fijado en `backend/global.json` |
| [Node.js](https://nodejs.org) | 22 LTS | |
| [pnpm](https://pnpm.io) | 10.x | `corepack enable` o `npm i -g pnpm@10` |
| [Docker](https://www.docker.com/products/docker-desktop/) | Desktop o Engine | en Windows con WSL2 (`wsl --install`) |
| Git | | |

## Levantar todo desde cero

```bash
# 1. Clonar y configurar variables
git clone https://github.com/DappianoLuciano/Turnero.git
cd Turnero
cp .env.example .env          # y cambiá las contraseñas y Jwt__SigningKey

# 2. Base de datos (crea los roles app_migrator / app_runtime la primera vez)
docker compose up -d

# 3. Backend: herramientas, migraciones y datos de prueba
cd backend
dotnet tool restore
dotnet run --project src/Api -- seed      # aplica migraciones y crea negocio demo + dueño
# Registrar un pago de suscripción (suma 30 días; ver ADR 0014):
# dotnet run --project src/Api -- activate <slug> [días]
dotnet run --project src/Api              # API en http://localhost:5080  (docs: /docs, health: /health)

# 4. Frontend (en otra terminal)
cd frontend
pnpm install
pnpm dev                                  # http://localhost:5173  → /app/login
```

Usuario de prueba: **owner@demo.local** / **Demo1234!**

> En `Development`, la API lee el `.env` de la raíz y aplica las migraciones al arrancar
> (`Database__ApplyMigrationsOnStartup=true`). Para aplicarlas a mano:
> `dotnet ef database update --project src/Api` (usa `ConnectionStrings__Migrations`, el rol `app_migrator`).

> Si cambiás las contraseñas del `.env` después de crear el volumen, recreá la base:
> `docker compose down -v && docker compose up -d`.

## Demo comercial: Panny Barber

Barbería de ejemplo con Agustín como barbero, servicios, horarios, clientes, ~3 semanas de turnos y cobros:

```bash
cd backend && dotnet run --project src/Api -- seed   # crea el negocio y el usuario de Agustín
dotnet run --project src/Api                         # con la API corriendo:
node ../scripts/seed-panny-demo.mjs                  # carga los datos (si ya hay, no hace nada)
```

- Panel: http://localhost:5173/app/login → **agustin@pannybarber.local** / **Panny1234!**
- Reservas: http://localhost:5173/r/panny-barber

### Online permanente (gratis, sin túnel)

La API en Render, la base en Neon y el frontend en Vercel: anda las 24 horas con la PC apagada. Se configura una sola
vez siguiendo [docs/deploy-demo.md](docs/deploy-demo.md).

### Mostrarla online desde esta PC (Vercel + túnel)

> Si ya está la versión permanente, no uses esto: vuelve a apuntar Vercel al túnel.


Con `vercel login` hecho una vez, doble clic en **`Levantar demo.cmd`** (o `node scripts/demo-up.mjs`). Abre Docker
Desktop si está cerrado, levanta Postgres y la API (y la reinicia si se cae; log en `.logs/api.log`), y deja la demo
online. Si la API ya está corriendo, alcanza con `node scripts/demo-online.mjs`.

Abre un túnel gratis (localhost.run, por SSH) hacia la API local, compila el frontend y lo publica en Vercel con
`/api` redirigido al túnel. Al terminar imprime los links de reservas y panel. Funciona **mientras la PC, la API y esa
ventana sigan abiertas**. Cada pedido tarda 2 o 3 segundos porque pasa por el túnel. Para algo permanente, la API y la
base tienen que vivir en un servidor: ver [docs/deploy-demo.md](docs/deploy-demo.md).

Para que la confirmación de la reserva llegue por WhatsApp, seguí [docs/whatsapp.md](docs/whatsapp.md).

Los turnos se generan alrededor de la fecha en que corre el script. Para regenerarlos con fechas nuevas:
`docker compose down -v && docker compose up -d`, y volver a correr el seed y el script.

## Tests, lint y formato

```bash
# Backend
cd backend
dotnet test                                                   # todo, incluidos los de integración (requiere Docker)
dotnet test -- --filter-not-trait "Category=Integration"      # solo unitarios y de arquitectura
dotnet format --verify-no-changes

# Frontend
cd frontend
pnpm test
pnpm lint
pnpm typecheck
pnpm format:check
pnpm build
```

CI (GitHub Actions) corre todo esto en cada push y en cada PR: [.github/workflows/ci.yml](.github/workflows/ci.yml).

## Variables de entorno

Todas están documentadas en [.env.example](.env.example). No hay secretos en el repo: en producción se definen como
variables de entorno (`ConnectionStrings__App`, `ConnectionStrings__Migrations`, `Jwt__SigningKey`, …).

## Cambiar el nombre del producto

Editar [product.json](product.json): el nombre se toma de ahí en el título de la API, el manifest de la PWA y la UI.

## Notas para Windows

- Conviene clonar el repo **fuera de OneDrive** (por ejemplo, `C:\dev\turnero`): la sincronización de `node_modules`,
  `bin/` y `obj/` bloquea archivos y vuelve lento el build.
- Docker Desktop necesita WSL2: `wsl --install` como administrador y reiniciar.
