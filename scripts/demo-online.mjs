#!/usr/bin/env node
// Pone la demo en internet: frontend en Vercel y la API de esta PC expuesta con un túnel (localhost.run, por SSH).
//
//   node scripts/demo-online.mjs        (o, para levantar TODO de una: node scripts/demo-up.mjs)
//
// Antes: Docker (Postgres) y la API corriendo, y `vercel login` hecho una vez.
//   1. Compila el frontend.
//   2. Abre un túnel gratis (sin cuenta) de localhost.run hacia http://localhost:5080.
//   3. Publica en Vercel con /api redirigido al túnel.
//   4. Vigila el túnel: si se corta o deja de responder, abre otro y vuelve a publicar (~1 minuto).
// La demo funciona mientras este proceso siga corriendo. Ctrl+C lo corta.
// (Se probó primero el túnel rápido de Cloudflare, trycloudflare.com: devolvía 429 y direcciones sin DNS.)

import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FRONTEND = path.join(ROOT, "frontend");
const DEPLOY = path.join(FRONTEND, ".deploy"); // carpeta vinculada al proyecto de Vercel (gitignored)
const PROJECT = process.env.VERCEL_PROJECT ?? "turnero-demo";
export const API = "http://localhost:5080";
export const isWindows = process.platform === "win32";
const TUNNEL_URL = /https:\/\/[a-z0-9]+\.app\.lhr\.life/;
const CHECK_EVERY_MS = 60_000;
const FAILED_CHECKS_TO_RESTART = 3;

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const log = (text) => console.log(`[${new Date().toLocaleTimeString("es-AR")}] ${text}`);
const run = (cmd, args, cwd) =>
  execFileSync(cmd, args, { cwd, stdio: ["ignore", "pipe", "inherit"], shell: isWindows, encoding: "utf8" });

export async function isHealthy(base, timeoutMs = 10_000) {
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Opens the localhost.run tunnel. Resolves with { url, child } once it reports its https address.
 * `onNewUrl` is called if the same connection later announces a different address.
 */
async function startTunnel(onNewUrl) {
  for (let attempt = 1; ; attempt++) {
    const child = spawn(
      "ssh",
      [
        "-o", "StrictHostKeyChecking=accept-new",
        "-o", "ServerAliveInterval=30",
        "-o", "ServerAliveCountMax=3",
        "-o", "ExitOnForwardFailure=yes",
        "-R", "80:localhost:5080",
        "nokey@localhost.run",
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    const result = await new Promise((resolve) => {
      let output = "";
      let current = null;
      const onData = (chunk) => {
        output += chunk.toString();
        const found = [...output.matchAll(new RegExp(TUNNEL_URL, "g"))].pop()?.[0];
        if (!found || found === current) return;
        if (current) onNewUrl?.(found);
        else resolve({ url: found });
        current = found;
      };
      child.stdout.on("data", onData);
      child.stderr.on("data", onData);
      child.on("exit", () => resolve({ error: output.trim().split("\n").slice(-2).join(" ") }));
      setTimeout(() => resolve({ error: "no respondió en 45 s" }), 45_000);
    });
    if (result.url) return { url: result.url, child };
    child.kill();
    const wait = Math.min(10 * attempt, 60);
    log(`El túnel no arrancó (${result.error || "error"}). Reintento en ${wait} s…`);
    await sleep(wait * 1000);
  }
}

async function waitForTunnel(url) {
  for (let i = 0; i < 20; i++) {
    if (await isHealthy(url)) return true;
    await sleep(3000);
  }
  return false;
}

/** Compiles the frontend into the folder that is published (keeps the Vercel link between runs). */
export function buildSite() {
  log("Compilando el frontend…");
  run("pnpm", ["build"], FRONTEND);
  mkdirSync(DEPLOY, { recursive: true });
  for (const entry of readdirSync(DEPLOY)) if (entry !== ".vercel") rmSync(path.join(DEPLOY, entry), { recursive: true });
  cpSync(path.join(FRONTEND, "dist"), DEPLOY, { recursive: true });
  // Only the built site goes up: never local env files Vercel may create here.
  writeFileSync(path.join(DEPLOY, ".vercelignore"), ".env*\n.gitignore\n");
}

/** Points /api to `tunnelUrl` (the tunnel or the hosted API) and publishes to Vercel. Returns the public address. */
export function deploy(tunnelUrl) {
  writeFileSync(
    path.join(DEPLOY, "vercel.json"),
    JSON.stringify(
      {
        rewrites: [
          { source: "/api/:path*", destination: `${tunnelUrl}/api/:path*` },
          { source: "/health", destination: `${tunnelUrl}/health` },
          // SPA: /app/... and /r/... are routes of the React app (real files are served before rewrites).
          { source: "/(.*)", destination: "/index.html" },
        ],
        headers: [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }],
      },
      null,
      2,
    ),
  );

  if (!existsSync(path.join(DEPLOY, ".vercel"))) {
    log(`Vinculando con el proyecto de Vercel "${PROJECT}"…`);
    run("vercel", ["link", "--yes", "--project", PROJECT], DEPLOY);
    // `vercel link` connects the GitHub repo it finds: this project is deployed only from here.
    run("vercel", ["git", "disconnect", "--yes"], DEPLOY);
  }

  log("Publicando en Vercel…");
  const result = spawnSync("vercel", ["deploy", "--prod", "--yes"], { cwd: DEPLOY, shell: isWindows, encoding: "utf8" });
  rmSync(path.join(DEPLOY, ".env.local"), { force: true });
  const output = `${result.stdout}\n${result.stderr}`;
  if (result.status !== 0) throw new Error(`Vercel falló:\n${output}`);
  // The deployment's own URL is behind Vercel's login; "Aliased" is the public production domain.
  return (
    output.match(/Aliased:?\s+(https:\/\/[a-z0-9-]+\.vercel\.app)/)?.[1] ??
    output.match(/https:\/\/[a-z0-9-]+\.vercel\.app/)?.[0]
  );
}

/**
 * Keeps the demo online until the process ends: tunnel up, Vercel pointing to it, and a new tunnel (plus a
 * new publish) whenever the current one drops or stops answering.
 */
export async function keepOnline() {
  buildSite();
  let site = null;

  for (;;) {
    log("Abriendo el túnel…");
    let redeployTo = null;
    const { url, child } = await startTunnel((newUrl) => {
      redeployTo = newUrl;
    });
    const exited = new Promise((resolve) => child.on("exit", resolve));
    const stop = () => {
      child.kill();
      process.exit(0);
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    log(`Túnel: ${url}`);

    if (!(await waitForTunnel(url))) {
      log("La API no responde por el túnel. Abro otro…");
      child.kill();
      continue;
    }

    try {
      site = deploy(url);
    } catch (err) {
      log(`No se pudo publicar: ${err.message.split("\n").slice(0, 3).join(" ")}. Reintento en 30 s…`);
      child.kill();
      await sleep(30_000);
      continue;
    }

    console.log("");
    log("✅ Demo online");
    console.log(`     Reservas:  ${site}/r/panny-barber`);
    console.log(`     Panel:     ${site}/app/login`);
    console.log("     Dejá esta ventana abierta mientras dure la demo (Ctrl+C la corta).\n");

    // Watch: tunnel process ends, address changes, or health checks keep failing.
    let failures = 0;
    let alive = true;
    exited.then(() => {
      alive = false;
    });
    while (alive) {
      await Promise.race([sleep(CHECK_EVERY_MS), exited]);
      if (!alive) {
        log("⚠️  El túnel se cortó. Abro uno nuevo…");
        break;
      }
      if (redeployTo) {
        log(`El túnel cambió de dirección (${redeployTo}). Vuelvo a publicar…`);
        try {
          deploy(redeployTo);
          log("✅ Publicado de nuevo.");
        } catch (err) {
          log(`No se pudo publicar: ${err.message.split("\n")[0]}`);
        }
        redeployTo = null;
        continue;
      }
      if (!(await isHealthy(API))) continue; // the API itself is down: demo-up restarts it, the tunnel is fine
      failures = (await isHealthy(`${site}`, 20_000)) ? 0 : failures + 1;
      if (failures >= FAILED_CHECKS_TO_RESTART) {
        log("⚠️  La demo no responde desde internet. Abro un túnel nuevo…");
        child.kill();
        break;
      }
    }
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}

// Run directly: `node scripts/demo-online.mjs`.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!(await isHealthy(API))) {
    console.error(`❌ La API no responde en ${API}. Usá node scripts/demo-up.mjs, que levanta todo.`);
    process.exit(1);
  }
  keepOnline().catch((err) => {
    console.error(`\n❌ ${err.message}`);
    process.exit(1);
  });
}
