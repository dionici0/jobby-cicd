# Techspec · KAN-29 · Correos: que salgan al momento, con ZeptoMail y sin código HTML inseguro

Ver el [PRD](prd.md). Respuestas del PM del 2026-11-23. Sin cambios en la base.

## Plantilla (`src/lib/correo/plantilla.ts`)

- `escaparHtml(texto)`: reemplaza `& < > " '`.
- `armarCorreo(opciones)` devuelve `{ html, texto }`:
  - escapa el título, el mensaje, el texto del botón y el código; el mensaje conserva sus saltos de línea con
    `white-space: pre-line`, como hoy;
  - el código opcional (`codigo`) va en un recuadro grande, como la plantilla de empresa;
  - colores por `type` y pie con el año de Chetumal, como hoy;
  - `texto`: el título, el mensaje, el código, «Texto del botón: dirección» y el pie, sin HTML.
- `enlaceDeJoby(url)`:
  - una ruta relativa se arma con `urlDeLaApp()` y se revisa igual que una dirección completa (revisión: el parser trata
    `\` como `/` y quita tabuladores y saltos de línea, así que `/\otro.com` llevaría a otro sitio);
  - una dirección completa solo vale si su origen es el de Joby: `NEXT_PUBLIC_APP_URL`,
    `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_URL` o, si no hay ninguna, `http://localhost:3000`;
  - si no vale, devuelve `null`, el correo sale sin botón y queda un aviso en el registro del servidor.

## Envío (`src/lib/correo/zeptomail.ts`)

- `POST` a `ZEPTOMAIL_API_URL`, o `https://cpaas.zoho.com/v1.1/email` si no se define.
  - Encabezados: `Authorization: Zoho-enczapikey <ZEPTOMAIL_TOKEN>`, `Content-Type` y `Accept: application/json`.
  - Si la clave ya trae el prefijo `Zoho-enczapikey`, se usa tal cual: la consola de Zoho la muestra así en sus
    ejemplos.
- **Cuerpo:**
  - `from` (`CORREO_REMITENTE` o `no-reply@jobychetumal.online`, nombre «Joby»);
  - `to: [{ email_address: { address } }]`;
  - `subject`, `htmlbody` y `textbody`;
  - `track_opens` y `track_clicks` en `false`;
  - `idempotency_key` si se pasa.
- **La clave antiduplicados** de Zoho admite hasta 100 caracteres y recomienda un UUID. La cola manda uno derivado del
  SHA-256 de su `claveDeduplicacion`, con forma de UUID versión 5: el mismo correo siempre lleva la misma.
  - Si Zoho responde «Duplicate idempotency key» (`SM_158`), el correo ya salió y se toma como enviado.
- **Respuesta:**
  - 2xx: `{ success: true, id: request_id }`;
  - otra cosa: `{ success: false, error }` con el estado HTTP y el mensaje de Zoho. Zoho usa tres formas de error
    (`error.details[]`, `data.message` y `details[]`), y se leen las tres.
- **Espera máxima:** 10 segundos (`AbortSignal.timeout`).
- La clave nunca se escribe en el registro del servidor ni en los errores. Una clave con espacios de más, saltos de línea
  u otros caracteres de control se rechaza antes de `fetch`, que la copiaría en su error. Si algún error la nombra, se
  tapa con `[clave]` (revisión).
- **La clave antiduplicados de la cola** sale de `claveDeduplicacion` y del destinatario: si la empresa cambió su correo,
  el aviso al correo nuevo no cuenta como duplicado (revisión).

## Respaldo de Resend (`src/lib/correo/resend.ts`, actualización del PM)

Zoho no dejó agregar el dominio (`DE_150`), así que Resend queda de respaldo mientras tanto:

- `proveedorDeCorreo()` (`src/lib/correo/proveedor.ts`): ZeptoMail si hay `ZEPTOMAIL_TOKEN`; si no, Resend si hay
  `RESEND_API_KEY`; si no, ninguno. Lo usan `sendEmail`, la cola y el aviso al arrancar.
- `enviarConResend`: `POST https://api.resend.com/emails` con `Authorization: Bearer`, sin el paquete `resend`.
  - Cuerpo: `from` «Joby <remitente>», `to`, `subject`, `html` y `text`.
  - La clave antiduplicados va en el encabezado `Idempotency-Key` (24 horas, hasta 256 caracteres).
  - `409 invalid_idempotent_request` (la misma clave con otro contenido) se toma como enviado; cualquier otro error
    devuelve el estado, el `name` y el `message` de Resend.
  - Espera máxima de 10 segundos; la clave se valida antes de `fetch` y se tapa en los errores, como en ZeptoMail.
- Cuando ZeptoMail funcione se pone su clave, que tiene prioridad, y después se borran `resend.ts`, `proveedor.ts` y
  `RESEND_API_KEY`.

## `sendEmail` (`src/lib/mail.ts`)

- Misma firma que hoy, más `codigo?`. Arma el correo con la plantilla y lo envía con ZeptoMail.
- **Sin `ZEPTOMAIL_TOKEN`:**
  - fuera de producción, escribe en la terminal el destinatario, el asunto y el texto, y responde `success`, así en
    local se ve el código;
  - en producción, responde `{ success: false, error: "Falta ZEPTOMAIL_TOKEN: …" }`. El correo de la cola queda
    pendiente con ese error.
- El asunto queda en una sola línea: puede llevar el nombre comercial o el título de una vacante (revisión).
- Ningún cliente se crea al cargar el módulo, así que el build no necesita claves (HZ-87).
- **Sin clave, la cola no se procesa** (`procesarOutboxEventos` responde sin tocarla): los correos esperan en PENDIENTE,
  sin gastar intentos, hasta que haya clave. Así un `next dev` sin clave contra una base compartida tampoco marca como
  enviado lo que no salió (revisión).
- `src/instrumentation-node.ts`: en producción, si falta `ZEPTOMAIL_TOKEN`, avisa en el registro al arrancar. No
  detiene el servidor: sin correo, Joby sigue funcionando.

## Al momento (`src/lib/notificaciones/envioAlMomento.ts`)

- `enviarCorreosEnCola(presupuestoMs = 20 s)`: pide lotes de 10 a `procesarOutboxEventos(10, { soloNuevos: true })`
  hasta que un lote sale incompleto o se acaba el tiempo, que se revisa entre lotes.
  - **Solo los que nunca se intentaron** (`intentos = 0`, revisión): cada correo se intenta una vez al momento. Si falla,
    sus reintentos (cuatro intentos en total) los hace la tarea diaria. Antes de la revisión, cada acción reintentaba
    todo, y una falla de ZeptoMail de unos 40 minutos (crédito agotado, tope diario, caída) dejaba los correos en
    `ERROR` para siempre.
  - Lo que no alcance lo manda la siguiente acción o la tarea diaria.
- `vaciarColaUnaVez()`: una vuelta a la vez por instancia. Quien llega mientras corre pide otra vuelta y espera la
  misma; las vueltas extra tienen tope (3).
- `enviarCorreosAlMomento()`: registra `vaciarColaUnaVez` con `after()`.
  - Fuera de una petición (scripts o pruebas), `after()` lanza; se ignora y la tarea diaria lo manda.
  - Se llama junto a cada `outboxEvento.create`/`createMany` fuera de la tarea diaria. `after()` corre después de la
    respuesta, cuando la transacción de la acción ya terminó. Si la transacción se deshizo, no hay nada que mandar.
- **Dentro de un trabajo que ya corre en `after()`** (revisión): Next arranca un `after()` nuevo de inmediato, antes del
  commit de la transacción que lo pidió.
  - Ese trabajo va envuelto en `enviarCorreosAlTerminar(trabajo)`, que guarda una marca con `AsyncLocalStorage`.
    Dentro, `enviarCorreosAlMomento` solo la anota, y al terminar el trabajo (también si falla) se manda la cola una
    vez.
  - Hoy el único caso es la desactivación de una empresa (`adminCuentas.ts`, `procesarCierresDesactivacion`).
- **Puntos que encolan:**
  - postulaciones (estatus, selección, oferta de plaza y cierre de vacante);
  - decisiones del admin sobre empresas;
  - solicitud de empresa;
  - retiro de vacante;
  - consultas del Centro de ayuda;
  - matrícula;
  - cambio de correo y de nombre comercial;
  - desactivación.
- **La tarea diaria** (`src/lib/tareaDiaria/*`) ya manda al final lo que encola (`reintentarCorreos`, que reintenta
  todo), así que no lo llama. Lo hace de forma indirecta por `cierreVacante` y `expirarReservas`, sin daño.
- **Prueba de guardia:**
  - recorre `src`, sin comentarios, y falla si un archivo que encola correos no llama a `enviarCorreosAlMomento` tantas
    veces como encola;
  - cuenta `create`, `createMany`, `createManyAndReturn`, `upsert` y `INSERT INTO "OutboxEvento"`;
  - se salta la tarea diaria.
- `outboxProcessor.ts` arma las rutas relativas con `urlDeLaApp()` y pasa la clave antiduplicados ya con forma de UUID.

## Registro (HZ-96)

- `cascadasCuenta.ts` gana `deshacerRegistroSinCodigo(usuarioId, otpExpiresAt)`:
  - el mismo borrado que `eliminarCuentaNoVerificada`, pero sin exigir que el código haya vencido;
  - solo borra si la cuenta sigue `PENDIENTE` y con el mismo `otpExpiresAt`, es decir, si nadie la tocó.
- **`registrarEstudiante` y `registrarEmpresa`:**
  1. crean la cuenta;
  2. mandan el código con `sendEmail` (código en recuadro, botón «Ir a verificar mi cuenta»);
  3. si el envío falla, deshacen el registro (`deshacerRegistroSinCodigoEnviado`) y responden `NO_SE_ENVIO_CODIGO`.
     Si no se puede borrar (la cuenta cambió o la base falló), el código que nunca salió queda vencido y sin espera de
     reenvío: con la misma contraseña se manda uno nuevo al momento, y con otros datos el registro se libera como
     cualquier pendiente vencido (revisión);
  4. solo con el código enviado ponen la cookie del registro pendiente y llevan a la pantalla del código.
- El estudiante ya no va a la pantalla con `warning=mail_failed`.
- Se quitan las instancias de Resend de los dos archivos.
- `reenviarCodigo` también manda el código en recuadro.

## Otros

- **`solicitudEmpresa.ts`:** el nombre comercial vuelve al cuerpo del correo a los admins.
- **`matchingNotificaciones.ts` y `chat/mensajes.ts`:** la dirección sale de `urlDeLaApp()`, sin
  `https://jobychetumal.online` escrito.
- **Paquete y variables:**
  - `npm uninstall resend`;
  - `.env.example` cambia `RESEND_API_KEY` por `ZEPTOMAIL_TOKEN`, `ZEPTOMAIL_API_URL` y `CORREO_REMITENTE`;
  - se actualizan el README, `CLAUDE.md` y las reglas que nombran Resend.
- **Producción (ticket 28):** poner `ZEPTOMAIL_TOKEN` en Vercel cuando Zoho deje verificar el dominio, y quitar
  `RESEND_API_KEY` cuando ZeptoMail ya envíe.

## Textos (provisionales)

- **Registro, error:** «No pudimos enviar el código a tu correo. Revisa que esté bien escrito e inténtalo de nuevo.»
  (aprobado por el PM en la pregunta).
- **Código de empresa:**
  - título «Verifica tu cuenta de empresa»;
  - el mensaje de la plantilla anterior, con «Este código expira automáticamente en 15 minutos.».
- **Correo a los admins por solicitud:** «La empresa «Nombre» envió su solicitud de verificación. Revísala en el panel
  de administración de Joby.»

## Pruebas

- **Unitarias:**
  - plantilla: escapado de cada texto (RN-NOT-01, HZ-71), saltos de línea, código en recuadro, texto plano y colores;
  - `enlaceDeJoby`: relativa, mismo origen, otro origen, `javascript:` y `mailto:`;
  - ZeptoMail: cuerpo y encabezados, prefijo de la clave, clave antiduplicados, éxito, errores de Zoho en sus tres
    formas, duplicado tomado como enviado, red caída y tiempo agotado;
  - Resend (respaldo): cuerpo y encabezados, `Idempotency-Key`, éxito, errores con su nombre, la misma clave con otro
    contenido tomada como enviada, red caída, tiempo agotado y la clave nunca en un error;
  - `sendEmail` elige ZeptoMail si hay su clave, Resend si solo está `RESEND_API_KEY`, y ninguno sin claves;
  - `sendEmail` sin clave en local y en producción, sin que aparezca la clave en ningún mensaje;
  - `enviarCorreosAlMomento` dentro y fuera de una petición, `enviarCorreosEnCola` por lotes de correos nuevos y con
    presupuesto, el tope de vueltas y `enviarCorreosAlTerminar` (manda una vez al terminar, también si el trabajo falla);
  - la cola sin clave no se toca, y `soloNuevos` deja los reintentos para la tarea diaria;
  - prueba de guardia de los puntos que encolan;
  - registros:
    - con el código enviado, cookie y pantalla del código;
    - con el envío fallido, registro deshecho y sin cookie;
  - `reenviarCodigo` con código en recuadro;
  - correo a los admins con el nombre.
- **Integración (PostgreSQL):**
  - al cerrar una vacante con 30 candidatos, `enviarCorreosEnCola` manda los 30 correos, no un lote de 25;
  - un correo que falla queda pendiente con su error; el envío al momento no lo reintenta y la tarea diaria sí;
  - al desactivar una empresa, los correos de sus cierres salen al terminar los lotes, sin un `after()` anidado;
  - `deshacerRegistroSinCodigo` borra el registro recién creado y libera el correo y la matrícula; si la cuenta ya
    cambió, no borra.
