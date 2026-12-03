#!/usr/bin/env node
// Levanta TODA la demo y la mantiene viva (o doble clic en "Levantar demo.cmd"):
//
//   node scripts/demo-up.mjs
//
//   1. Docker Desktop (lo abre si está cerrado) y Postgres (docker compose).
//   2. La API (.NET) en http://localhost:5080, si no estaba corriendo. Si se cae, la vuelve a levantar.
//      Su salida queda en .logs/api.log.
//   3. El túnel + Vercel (scripts/demo-online.mjs), que también se reabre solo si se corta.
//
// Requisitos (una sola vez): Docker Desktop, .NET 10, Node 22, pnpm, `vercel login` y el .env de la raíz.
// Ctrl+C (o cerrar la ventana) corta la API que levantó este script y el túnel. Docker queda abierto.

import { execFileSync, spawn } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import path from "node:path";
import { API, ROOT, isHealthy, isWindows, keepOnline, log, sleep } from "./demo-online.mjs";

const BACKEND = path.join(ROOT, "backend");
const LOGS = path.join(ROOT, ".logs");
const DOCKER_DESKTOP = "C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe";

const quiet = (cmd, args, options = {}) =>
  execFileSync(cmd, args, { cwd: ROOT, stdio: "pipe", encoding: "utf8", shell: isWindows, ...options });

function dockerReady() {
  try {
    quiet("docker", ["info"]);
    return true;
  } catch {
    return false;
  }
}

async function ensureDocker() {
  if (dockerReady()) return;
  log("Abriendo Docker Desktop…");
  if (isWindows) spawn(DOCKER_DESKTOP, [], { detached: true, stdio: "ignore" }).unref();
  for (let i = 0; i < 60; i++) {
    await sleep(3000);
    if (dockerReady()) return;
  }
  throw new Error("Docker no arrancó en 3 minutos. Abrilo a mano y volvé a correr el script.");
}

function startDatabase() {
  log("Levantando Postgres…");
  quiet("docker", ["compose", "up", "-d", "--wait"], { timeout: 180_000 });
}

/** Kills a process and its children (dotnet run starts Api.exe as a child). */
function killTree(child) {
  if (!child?.pid || child.exitCode !== null) return;
  if (isWindows) {
    try {
      quiet("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
    } catch {
      // already gone
    }
  } else {
    child.kill();
  }
}

let api = null;
let stopping = false;

/** Starts the API and restarts it whenever it stops (unless we are shutting down). */
async function superviseApi() {
  if (await isHealthy(API)) {
    log("La API ya estaba corriendo: uso esa (si se cae, no la puedo reiniciar yo).");
    return;
  }
  mkdirSync(LOGS, { recursive: true });
  const out = createWriteStream(path.join(LOGS, "api.log"), { flags: "a" });

  const start = async () => {
    log("Levantando la API (la primera vez compila, puede tardar un minuto)…");
    api = spawn("dotnet", ["run", "--project", "src/Api"], { cwd: BACKEND, stdio: ["ignore", "pipe", "pipe"] });
    api.stdout.pipe(out, { end: false });
    api.stderr.pipe(out, { end: false });
    api.on("exit", async (code) => {
      if (stopping) return;
      log(`⚠️  La API se detuvo (código ${code}). La vuelvo a levantar en 5 s… (detalle en .logs/api.log)`);
      await sleep(5000);
      if (!stopping) void start();
    });
  };

  await start();
  for (let i = 0; i < 90; i++) {
    if (await isHealthy(API, 3000)) {
      log("API lista en http://localhost:5080");
      return;
    }
    await sleep(2000);
  }
  throw new Error("La API no respondió en 3 minutos. Mirá .logs/api.log.");
}

function shutdown() {
  if (stopping) return;
  stopping = true;
  log("Cortando la demo…");
  killTree(api);
  process.exit(0);
}

async function main() {
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  process.on("SIGHUP", shutdown); // closing the console window on Windows

  await ensureDocker();
  startDatabase();
  await superviseApi();
  await keepOnline();
}

main().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  killTree(api);
  process.exit(1);
});
