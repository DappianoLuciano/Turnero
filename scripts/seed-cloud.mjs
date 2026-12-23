#!/usr/bin/env node
// Carga los datos de la demo (Barbería Demo y Panny Barber) en la base de la nube (Neon), una sola vez.
//
//   node scripts/seed-cloud.mjs          (lee .env.cloud; plantilla en infra/cloud.env.example)
//
// 1. Corre el seed de la API desde esta PC, conectado a Neon (crea negocios y usuarios).
// 2. Corre scripts/seed-panny-demo.mjs contra la API de Render (servicios, horarios, clientes, turnos, cobros).
// Las dos partes son idempotentes. Paso a paso: docs/deploy-demo.md

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILE = path.join(ROOT, ".env.cloud");
const isWindows = process.platform === "win32";

if (!existsSync(FILE)) {
  console.error("❌ Falta .env.cloud: copiá infra/cloud.env.example a .env.cloud y completalo.");
  process.exit(1);
}
const cfg = Object.fromEntries(
  readFileSync(FILE, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => [line.slice(0, line.indexOf("=")).trim(), line.slice(line.indexOf("=") + 1).trim()]),
);
for (const key of ["API_URL", "NEON_HOST", "APP_RUNTIME_PASSWORD", "APP_MIGRATOR_PASSWORD", "DATABASE_ADMIN_URL"]) {
  if (!cfg[key]) {
    console.error(`❌ Falta ${key} en .env.cloud.`);
    process.exit(1);
  }
}

const connection = (user, password) =>
  `Host=${cfg.NEON_HOST};Database=turnero;Username=${user};Password=${password};SSL Mode=Require`;

console.log("1/2 Negocios y usuarios (seed de la API, conectado a Neon)…");
execFileSync("dotnet", ["run", "--project", "src/Api", "--", "seed"], {
  cwd: path.join(ROOT, "backend"),
  stdio: "inherit",
  shell: isWindows,
  env: {
    ...process.env,
    // The seed is a Development command; real variables win over the local .env.
    ASPNETCORE_ENVIRONMENT: "Development",
    ConnectionStrings__App: connection("app_runtime", cfg.APP_RUNTIME_PASSWORD),
    ConnectionStrings__Migrations: connection("app_migrator", cfg.APP_MIGRATOR_PASSWORD),
    Database__ApplyMigrationsOnStartup: "true",
    WhatsApp__Enabled: "false",
  },
});

console.log("\n2/2 Datos de Panny Barber (por la API de Render)…");
execFileSync("node", [path.join(ROOT, "scripts", "seed-panny-demo.mjs")], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, API_URL: cfg.API_URL.replace(/\/+$/, ""), DATABASE_ADMIN_URL: cfg.DATABASE_ADMIN_URL },
});

console.log("\n✅ Datos cargados. Panel: agustin@pannybarber.local / Panny1234!");
