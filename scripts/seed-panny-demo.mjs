#!/usr/bin/env node
// Demo comercial: carga Panny Barber (servicios, Agustín, horarios, clientes, turnos y cobros) usando la API.
//
// Requisitos: la API corriendo y el seed aplicado (crea el negocio y el usuario de Agustín):
//   cd backend && dotnet run --project src/Api -- seed
//   node scripts/seed-panny-demo.mjs            # API en http://localhost:5080
//   API_URL=http://otra:5080 node scripts/seed-panny-demo.mjs
//
// Idempotente: si el negocio ya tiene servicios cargados, no vuelve a cargarlos.
//
// La API registra cada cobro con la hora en que se hace (los pagos son inmutables), así que todos los
// cobros de turnos pasados quedarían "de hoy". Solo para esta demo, el último paso los reubica en la
// hora en que terminó su turno con psql como superusuario (docker compose). Nunca hacer esto con datos reales.
// Para empezar de cero: `docker compose down -v`, levantar la base, correr el seed y este script.
//
// Contra la base en la nube (Neon, ver docs/deploy-demo.md): API_URL con la API de Render y DATABASE_ADMIN_URL con la
// conexión del rol dueño de Neon; psql corre en un contenedor efímero (docker run postgres:17).

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB_NAME = process.env.APP_DB_NAME ?? "turnero";
const API = process.env.API_URL ?? "http://localhost:5080";
const ADMIN_URL = process.env.DATABASE_ADMIN_URL;
const EMAIL = "agustin@pannybarber.local";
const PASSWORD = "Panny1234!";
const UTC_OFFSET_HOURS = 3; // America/Argentina/Buenos_Aires (sin horario de verano)

let token = "";

async function call(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`${method} ${path} → ${res.status}: ${text}`);
  }
  return data;
}

// ---------- Datos ----------

const SERVICES = [
  {
    key: "corte",
    name: "Corte",
    description: "Corte a máquina y tijera, lavado y peinado.",
    durationMinutes: 45,
    price: 14000,
  },
  {
    key: "corteBarba",
    name: "Corte + barba",
    description: "Corte completo y perfilado de barba con toalla caliente.",
    durationMinutes: 60,
    price: 19000,
  },
  {
    key: "barba",
    name: "Barba",
    description: "Perfilado, rebaje y toalla caliente.",
    durationMinutes: 30,
    price: 9000,
  },
  {
    key: "fade",
    name: "Fade / degradé",
    description: "Degradé a navaja con terminación prolija.",
    durationMinutes: 45,
    price: 16000,
  },
  {
    key: "nino",
    name: "Corte niño",
    description: "Hasta 12 años.",
    durationMinutes: 30,
    price: 11000,
  },
  {
    key: "color",
    name: "Color / platinado",
    description: "Decoloración y matizado. Consultar antes.",
    durationMinutes: 120,
    price: 45000,
  },
];

// Lunes a viernes 10–13 y 15–20; sábado 10–18 corrido. Domingo cerrado.
const WEEK = {
  1: [
    [10, 13],
    [15, 20],
  ],
  2: [
    [10, 13],
    [15, 20],
  ],
  3: [
    [10, 13],
    [15, 20],
  ],
  4: [
    [10, 13],
    [15, 20],
  ],
  5: [
    [10, 13],
    [15, 20],
  ],
  6: [[10, 18]],
};

const CUSTOMERS = [
  {
    name: "Matías Fernández",
    phone: "11 5555-0101",
    notes: "Siempre fade bajo, número 1 a los costados.",
  },
  { name: "Lucas Romero", phone: "11 5555-0102" },
  {
    name: "Tomás Gómez",
    phone: "11 5555-0103",
    notes: "Prefiere los sábados a la mañana.",
  },
  { name: "Nicolás Díaz", phone: "11 5555-0104" },
  {
    name: "Joaquín Pereyra",
    phone: "11 5555-0105",
    notes: "Barba larga: solo emprolijar.",
  },
  { name: "Franco Sosa", phone: "11 5555-0106" },
  { name: "Bruno Álvarez", phone: "11 5555-0107" },
  {
    name: "Santiago Herrera",
    phone: "11 5555-0108",
    notes: "Viene con el hijo (corte niño).",
  },
  { name: "Facundo Ruiz", phone: "11 5555-0109" },
  { name: "Ezequiel Medina", phone: "11 5555-0110" },
  { name: "Ramiro Castro", phone: "11 5555-0111" },
  {
    name: "Gonzalo Molina",
    phone: "11 5555-0112",
    notes: "Platinado cada dos meses.",
  },
];

// Pesos de cada servicio en los turnos generados (los cortes son lo más pedido).
const SERVICE_MIX = [
  "corte",
  "corte",
  "corte",
  "fade",
  "fade",
  "corteBarba",
  "corteBarba",
  "barba",
  "nino",
];
const PAYMENT_MIX = [
  "Cash",
  "Cash",
  "Transfer",
  "Transfer",
  "Transfer",
  "Card",
];

// Generador determinístico: la demo sale igual cada vez que se carga.
let seed = 20261203;
function rand() {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}
const pick = (list) => list[Math.floor(rand() * list.length)];

// ---------- Fechas (hora de Buenos Aires) ----------

function todayLocal() {
  const now = new Date(Date.now() - UTC_OFFSET_HOURS * 3600_000);
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}
const addDays = (date, days) => new Date(date.getTime() + days * 86400_000);
const isoDate = (date) => date.toISOString().slice(0, 10);
/** Local wall time of a date → UTC instant. */
const atLocal = (date, minuteOfDay) =>
  new Date(date.getTime() + (minuteOfDay + UTC_OFFSET_HOURS * 60) * 60_000);

// ---------- Carga ----------

async function main() {
  const login = await call("POST", "/api/auth/login", {
    email: EMAIL,
    password: PASSWORD,
  }).catch((err) => {
    throw new Error(
      `No se pudo entrar como ${EMAIL}. ¿Corriste el seed? (${err.message})`,
    );
  });
  token = login.accessToken;

  const existing = await call("GET", "/api/services");
  if ((existing.items ?? existing).length > 0) {
    console.log(
      "Panny Barber ya tiene datos cargados: no se vuelven a cargar.",
    );
    backdatePayments();
    return;
  }

  console.log("Servicios…");
  const services = {};
  for (const { key, ...body } of SERVICES) {
    services[key] = {
      ...(await call("POST", "/api/services", body)),
      price: body.price,
      durationMinutes: body.durationMinutes,
    };
  }

  console.log("Agustín…");
  const agustin = await call("POST", "/api/professionals", {
    name: "Agustín",
    serviceIds: Object.values(services).map((s) => s.id),
  });

  console.log("Horarios…");
  const blocks = Object.entries(WEEK).flatMap(([day, ranges]) =>
    ranges.map(([from, to]) => ({
      dayOfWeek: Number(day),
      startMinute: from * 60,
      endMinute: to * 60,
    })),
  );
  await call("PUT", `/api/schedules/professionals/${agustin.id}`, { blocks });
  const year = todayLocal().getUTCFullYear();
  for (const [date, reason] of [
    [`${year}-12-25`, "Navidad"],
    [`${year + 1}-01-01`, "Año Nuevo"],
  ]) {
    await call("POST", "/api/schedules/exceptions", {
      date,
      professionalId: null,
      reason,
    });
  }

  console.log("Clientes…");
  const customers = [];
  for (const c of CUSTOMERS) {
    customers.push(
      await call("POST", "/api/customers", {
        ...c,
        email: null,
        notes: c.notes ?? null,
      }),
    );
  }

  console.log("Turnos y cobros…");
  const today = todayLocal();
  const nowUtc = new Date();
  let created = 0;
  let paid = 0;

  for (let offset = -10; offset <= 10; offset++) {
    const day = addDays(today, offset);
    const ranges = WEEK[day.getUTCDay()];
    if (!ranges) continue;
    // Días pasados y hoy: agenda bastante llena. Futuro: se va llenando de a poco.
    const fill = offset <= 0 ? 0.75 : Math.max(0.2, 0.6 - offset * 0.05);

    for (const [from, to] of ranges) {
      let minute = from * 60;
      while (true) {
        const key = pick(SERVICE_MIX);
        const service = services[key];
        if (minute + service.durationMinutes > to * 60) break;
        if (rand() < fill) {
          const startsAt = atLocal(day, minute);
          const customer = pick(customers);
          const appointment = await call("POST", "/api/appointments", {
            customerId: customer.id,
            professionalId: agustin.id,
            serviceId: service.id,
            startsAt: startsAt.toISOString(),
            notes: null,
          });
          created++;

          const endsAt = new Date(
            startsAt.getTime() + service.durationMinutes * 60_000,
          );
          if (endsAt < nowUtc) {
            const roll = rand();
            const status =
              roll < 0.06 ? "NoShow" : roll < 0.12 ? "Cancelled" : "Completed";
            await call("PUT", `/api/appointments/${appointment.id}/status`, {
              status,
            });
            if (status === "Completed") {
              await call("POST", "/api/payments", {
                appointmentId: appointment.id,
                amount: service.price,
                method: pick(PAYMENT_MIX),
              });
              paid++;
            }
          }
          minute += service.durationMinutes;
        } else {
          minute += 30;
        }
      }
    }
  }

  // Un platinado agendado para la semana que viene (turno largo, se luce en la agenda).
  for (let offset = 5; offset <= 12; offset++) {
    const day = addDays(today, offset);
    if (day.getUTCDay() !== 6) continue;
    await call("POST", "/api/appointments", {
      customerId: customers.find((c) => c.name.startsWith("Gonzalo")).id,
      professionalId: agustin.id,
      serviceId: services.color.id,
      startsAt: atLocal(day, 16 * 60).toISOString(),
      notes: "Platinado + matiz gris.",
    }).catch(() => {}); // si el horario ya quedó ocupado, no pasa nada
    break;
  }

  console.log("Caja…");
  await call("POST", "/api/cash-register/movements", {
    kind: "Income",
    amount: 20000,
    concept: "Fondo de caja (cambio)",
  });
  await call("POST", "/api/cash-register/movements", {
    kind: "Expense",
    amount: 6500,
    concept: "Cera y shampoo",
  });

  backdatePayments();

  console.log(
    `Listo: ${created} turnos (${paid} cobrados), ${customers.length} clientes.`,
  );
  console.log(
    `Panel:   http://localhost:5173/app/login  (${EMAIL} / ${PASSWORD})`,
  );
  console.log("Reservas: http://localhost:5173/r/panny-barber");
}

/** Demo only: each payment of Panny Barber gets the end time of its appointment as its date. */
function backdatePayments() {
  console.log("Fechas de los cobros…");
  const sql = `
    UPDATE payments p
       SET created_at = a.ends_at
      FROM appointments a, businesses b
     WHERE p.appointment_id = a.id
       AND b.id = p.business_id
       AND b.slug = 'panny-barber'
       AND p.reverses_id IS NULL
       AND p.created_at > a.ends_at;`;
  const psql = ["psql", "-v", "ON_ERROR_STOP=1", "-q", "-f", "-"];
  const args = ADMIN_URL
    ? ["run", "--rm", "-i", "postgres:17", ...psql, ADMIN_URL.replace(/\/[^/?]+(\?|$)/, `/${DB_NAME}$1`)]
    : ["compose", "exec", "-T", "postgres", ...psql, "-U", "postgres", "-d", DB_NAME];
  execFileSync("docker", args, { cwd: ROOT, input: sql, stdio: ["pipe", "inherit", "inherit"] });
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
