# 0014. Confirmación de turnos por WhatsApp

- Estado: aceptada
- Fecha: 2026-12-03

## Contexto

Cuando un cliente reserva desde la web pública, tiene que recibir la confirmación por WhatsApp, que es el canal que usan
los negocios y sus clientes. Hay que decidir con qué servicio se envía, desde qué número, en qué momento del request y
qué pasa si el envío falla.

## Decisión

- **API oficial de Meta (WhatsApp Cloud API)**. Se descartan las librerías que automatizan un WhatsApp personal
  (WhatsApp Web): van contra los términos de WhatsApp y el número se puede bloquear.
- **Módulo `Notifications`**, sin tablas ni endpoints. Expone `IBookingNotifier` en `Contracts`; `Booking` lo llama.
- **El envío nunca afecta la reserva**: `IBookingNotifier` encola en memoria (`Channel`) y un `BackgroundService` envía.
  Los errores se registran en el log y no se reintentan.
- **Se encola cuando la respuesta ya salió** (`Response.OnCompleted`, solo si fue `201`): en ese punto la transacción
  ya hizo commit. Si el commit falla, la respuesta es un error y no se manda nada.
- **Texto libre o plantilla**: sin `WhatsApp__TemplateName` se manda texto libre. WhatsApp solo lo entrega si el
  cliente le escribió a ese número en las últimas 24 horas, y eso alcanza para una demo. En producción se usa una
  plantilla aprobada de categoría *utility* con 5 parámetros.
- **Teléfonos**: se normalizan a formato internacional sin `+`. Un número local se toma como de Argentina (`54`) y
  como celular (`549` + área + número, sin el `15`). Una opción de configuración quita el `9` en los entornos que lo
  piden.
- **Apagado por defecto** (`WhatsApp__Enabled=false`): en desarrollo y en tests el mensaje solo se escribe en el log.
  El log muestra solo los últimos 4 dígitos del teléfono.

## Consecuencias

- Un mensaje encolado se pierde si la API se reinicia antes de enviarlo. Cuando las notificaciones sean críticas
  (recordatorios, cobros), conviene pasar a un *outbox* persistente: una tabla con `business_id`, RLS y su test de
  aislamiento.
- Hoy hay un solo número emisor para toda la plataforma, configurado por variables de entorno. Para que cada negocio
  envíe desde su propio número hace falta guardar por negocio el `phone_number_id` y el token (Embedded Signup de Meta).
- Responder al mensaje le escribe al número emisor, no al negocio. Mientras el emisor sea de la plataforma, el texto no
  invita a responder.
