#!/usr/bin/env node
// Publica el frontend en Vercel apuntando a la API alojada en Render (sin túnel, sin depender de esta PC).
//
//   node scripts/publish-site.mjs https://turnero-api.onrender.com
//
// Solo hace falta correrlo de nuevo cuando cambia el frontend o la dirección de la API: la API se actualiza sola
// en Render con cada push a la rama configurada. Paso a paso: docs/deploy-demo.md

import { buildSite, deploy, isHealthy, log } from "./demo-online.mjs";

const apiUrl = (process.argv[2] ?? process.env.API_URL ?? "").replace(/\/+$/, "");
if (!/^https:\/\/\S+$/.test(apiUrl)) {
  console.error("Uso: node scripts/publish-site.mjs https://<tu-api>.onrender.com");
  process.exit(1);
}

log(`Verificando la API en ${apiUrl} (si estaba dormida, puede tardar un minuto)…`);
if (!(await isHealthy(apiUrl, 90_000))) {
  console.error(`❌ La API no responde en ${apiUrl}/health. Mirá los logs del servicio en Render.`);
  process.exit(1);
}

try {
  buildSite();
  const site = deploy(apiUrl);
  console.log("");
  log("✅ Demo publicada (no hace falta dejar nada abierto)");
  console.log(`     Reservas:  ${site}/r/panny-barber`);
  console.log(`     Panel:     ${site}/app/login`);
} catch (err) {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
}
