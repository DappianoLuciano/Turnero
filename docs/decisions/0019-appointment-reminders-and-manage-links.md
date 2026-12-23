# 0019. Recordatorios por WhatsApp y link para cancelar el turno

- Estado: aceptada
- Fecha: 2026-12-20

## Contexto

Los clientes se olvidan de los turnos. Queremos mandar un WhatsApp el día anterior y otro un rato antes, y que el
mensaje traiga un link para cancelar o cambiar el turno sin llamar al negocio. Esto choca con dos reglas: los turnos
solo se leen dentro de un tenant (ADR 0003) y el cliente no tiene cuenta.

## Decisión

### Recordatorios

- **Dos avisos por turno**: "día anterior" (el turno empieza entre 3 y 24 horas después) y "en un rato" (empieza en las
  próximas 2 horas). Solo turnos `Scheduled`. No se manda el aviso si el turno se sacó después de ese momento: quien
  reserva a las 18 para mañana a las 10 no recibe el del día anterior, y quien reserva con una hora de aviso no recibe
  ninguno.
- **Se registran en el turno** (`appointments.day_before_reminder_at`, `soon_reminder_at`), así cada aviso sale una vez
  aunque la API se reinicie. Si el envío falla, se registra igual: no se reintenta cada 5 minutos a la misma persona.
- **`ReminderWorker`** (módulo `Notifications`) corre cada `Reminders:IntervalMinutes` (5). Para cada negocio abre un
  `TenantScope` y usa contratos: `IAppointmentReminders`, `ICustomerDirectory`, `IServiceCatalog`,
  `IProfessionalDirectory`. Mientras `WhatsApp:Enabled` sea `false`, el texto se escribe en el log.
- **Listar los negocios** es lo único que se hace fuera de un tenant. Se agrega la política `system_scan` sobre
  `businesses`: permite `SELECT` de todas las filas solo si `app.system_scan = 'on'`. Esa variable la pone únicamente
  `BusinessRegistry`, con `set_config(..., true)` (vale solo para su transacción), y solo lee los ids. Ninguna otra
  tabla tiene la política. Se eligió esto frente a conectarse con otro rol con `BYPASSRLS`, que sería un segundo
  connection string con acceso a todo.
- En Render free el proceso se duerme sin tráfico; UptimeRobot (ADR 0018) lo mantiene despierto, así el timer corre.

### Link para el cliente

- **Link firmado, sin guardar nada**: `/r/{slug}/turno/{id}?t={token}`, con `token = HMAC-SHA256(Jwt:SigningKey,
  "manage-booking:" + id)` truncado a 16 bytes en base64url (`SignedLinks`). Se devuelve al reservar y va en los
  recordatorios y en el evento de calendario. El link completo usa `PublicSite:Url` (la web pública).
- El evento de calendario (`.ics`) lo sirve la API (`GET /api/public/{slug}/appointments/{id}/calendar.ics?token=`)
  con `Content-Type: text/calendar`: Safari en iPhone no abre un `.ics` armado en el navegador (`data:`), pero sí uno
  servido así, y ofrece agregarlo al calendario.
- Con el link, la web pública puede ver ese turno y cancelarlo hasta 2 horas antes (`BookingRules.CancelHoursBefore`).
  "Cambiar" es reservar de nuevo y cancelar el anterior. Un token inválido da `404`, igual que un turno que no existe.
- Rotar `Jwt:SigningKey` invalida todos los links (y las sesiones). Se acepta: los links viven lo que dura un turno.

## Consecuencias

- El cliente se entera y puede liberar el horario solo; el negocio pierde menos turnos.
- Hay una política RLS más para revisar; `BusinessesEndpointsTests` y `ReminderRunnerTests` cubren el flujo.
- Cuando se active la WhatsApp Cloud API hace falta una plantilla aprobada (`WhatsApp:ReminderTemplateName`) con los
  parámetros nombre, negocio, cuándo, qué y link.

## Nota: unificación con la rama de `main`

`main` había implementado en paralelo recordatorios manuales y autogestión del turno (columnas `reminder_sent_at`,
`businesses.phone` y `customer_change_notice_hours`, migración `AddCustomerSelfService`). Al unir las ramas quedó este
diseño (recordatorios automáticos, `SignedLinks`, perfil del negocio) y se descartó el otro. La migración
`DropLegacyCustomerSelfService` elimina esas tres columnas. Se conservan de `main`: suscripciones, alta de negocios,
IP real detrás del proxy, límite de turnos futuros por teléfono y los Dockerfiles de producción.
