# WhatsApp: confirmación de turnos

Cuando un cliente reserva en la web pública (`/r/:slug`), la API le manda por WhatsApp la confirmación con el día, la
hora, el servicio, el profesional y el precio. El envío se hace con la API oficial de Meta (WhatsApp Cloud API). La
decisión y sus límites están en el [ADR 0014](decisions/0014-whatsapp-notifications.md).

Mensaje que llega:

```
¡Hola Ana! Tu turno en *Panny Barber* quedó confirmado ✂️

📅 Jueves 10 de diciembre, 10:00
💈 Corte con Agustín
💵 $ 14.000

El pago se hace en el local. ¡Te esperamos!
```

Además, la pantalla de confirmación de la web tiene el botón **"Guardar mi turno en WhatsApp"**. No depende de Meta:
abre WhatsApp (`wa.me`) en el chat del propio cliente con el mismo mensaje ya escrito, y el cliente toca Enviar. Sirve
mientras el envío automático no esté configurado, y como copia para el cliente cuando sí lo está.

Mientras `WhatsApp__Enabled=false`, el envío automático no manda nada: el mensaje aparece en el log de la API (`WhatsApp disabled.
Would send to …`).

## Configurarlo para una demo (número de prueba de Meta, gratis)

1. Entrá a <https://developers.facebook.com>, iniciá sesión con tu cuenta de Facebook y tocá **Mis apps → Crear app**.
   Elegí el caso de uso **Conectar con clientes por WhatsApp** (o tipo *Business*) y creala.
2. En la app, abrí **WhatsApp → API Setup** (Configuración de la API). Meta te asigna un **número de prueba**.
3. En **To** (Para), agregá **tu número de celular** y confirmalo con el código que te llega por WhatsApp. El número de
   prueba solo puede escribirle a números agregados así (hasta 5).
4. Copiá el **Phone number ID** y el **token de acceso temporal** (dura 24 horas). Pegalos en el `.env` de la raíz:

   ```
   WhatsApp__Enabled=true
   WhatsApp__PhoneNumberId=123456789012345
   WhatsApp__AccessToken=EAAG...
   ```

5. **Desde tu celular, mandale un mensaje cualquiera ("hola") al número de prueba.** Eso abre la ventana de 24 horas
   en la que WhatsApp acepta mensajes de texto libre. Sin ese paso, el mensaje solo puede salir con una plantilla
   aprobada (ver más abajo).
6. Reiniciá la API (`dotnet run --project src/Api`), reservá en `http://localhost:5173/r/panny-barber` con **tu número**
   y la confirmación te llega por WhatsApp.

### Si no llega

En la consola de la API aparece `WhatsApp booking confirmation failed` con la respuesta de Meta:

| Error de Meta | Qué hacer |
|---|---|
| `131030 Recipient phone number not in allowed list` | Agregá tu número en *API Setup → To*. Si ya está, poné `WhatsApp__DropArgentineMobileNine=true` y reiniciá la API (algunos números argentinos se registran sin el 9). |
| `131047 Re-engagement message` / más de 24 horas | Volvé a escribirle "hola" al número de prueba desde tu celular, o usá una plantilla. |
| `190 Invalid OAuth access token` / token vencido | El token temporal dura 24 horas: generá otro en *API Setup*. |

## Producción: plantilla y número propio

- **Plantilla**: en *WhatsApp Manager → Plantillas de mensajes*, creá una de categoría **Utility**, en idioma **Spanish
  (ARG)**, con este cuerpo:

  ```
  ¡Hola {{1}}! Tu turno en {{2}} quedó confirmado ✂️
  📅 {{3}}
  💈 {{4}}
  💵 {{5}}
  El pago se hace en el local. ¡Te esperamos!
  ```

  Cuando Meta la apruebe, poné su nombre en `WhatsApp__TemplateName`. Con plantilla, el mensaje llega aunque el
  cliente nunca le haya escrito al número.
- **Número**: registrá un número propio en la cuenta de WhatsApp Business. Ese número deja de poder usarse en la app
  común de WhatsApp.
- **Token permanente**: creá un *usuario del sistema* en el Business Manager y generá un token sin vencimiento.
