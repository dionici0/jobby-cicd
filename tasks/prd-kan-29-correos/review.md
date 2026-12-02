# Revisión · KAN-29 · Correos: que salgan al momento, con ZeptoMail y sin código HTML inseguro

**Rama:** `feat/kan-29-correos` contra `develop`

**Commits revisados:**
- `8243e4d` feat(correos): envía con ZeptoMail al momento y escapa los textos
- `381c452` docs(spec): registra KAN-29 con su PRD y marca RN-NOT-01, HZ-71, HZ-87 y HZ-96

El commit `475511b` solo marca el ticket 19 en `tickets.md`.

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES.
- El problema de severidad alta y los dos de severidad media se corrigieron.
- De los de severidad baja, cuatro se corrigieron y dos se quedan, anotados abajo.
- Las dudas se dejaron para el PM.

## Resumen de la revisión

La revisión confirmó que:

- **los que llaman a `sendEmail`** con direcciones completas las arman con las mismas variables que acepta el candado
  del botón, así que en Vercel no pierden su botón;
- **la refactorización de `eliminarCuentaNoVerificada`** se comporta igual que antes, condición por condición;
- **los 13 archivos que encolan correos** fuera de la tarea diaria llaman al envío al momento;
- **los leases de la cola y la clave antiduplicados** evitan correos repetidos, aunque dos vueltas coincidan.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| A1 | Alta | **Una falla de ZeptoMail de unos 40 minutos perdía los correos.** Cada acción reintentaba toda la cola, también lo que ya había fallado. Con esperas de 3, 9 y 27 minutos, al cuarto fallo el correo quedaba en `ERROR` y ya nadie lo tomaba. Pasaría con el crédito agotado, el tope diario, una caída o un despliegue sin clave. | Al momento solo salen los correos que nunca se intentaron (`soloNuevos`, `intentos = 0`). Los reintentos son de la tarea diaria, uno por corrida. Además, **sin `ZEPTOMAIL_TOKEN` la cola no se procesa**: los correos esperan sin gastar intentos. Pruebas unitarias y de integración: un correo fallido no se reintenta al momento ni pasada su espera, y la tarea diaria sí lo reenvía. |
| M1 | Media | **El candado del botón se brincaba con `\`, tabulador o salto de línea.** `/\otro.com` terminaba en `https://otro.com/`. Nadie lo podía aprovechar todavía, porque el código arma todos los enlaces. | La ruta relativa se resuelve y se revisa su origen igual que una dirección completa. Pruebas con `/\`, `/\t/` y `/\n/`. |
| M2 | Media | **Al desactivar una empresa, los correos de sus cierres esperaban a la tarea diaria.** Los cierres corren dentro de `after()`, y Next arranca un `after()` anidado de inmediato, antes del commit. La vuelta no veía los correos, y además podía esperar el candado de la empresa y contar una falla. | `enviarCorreosAlTerminar(trabajo)` con `AsyncLocalStorage`: dentro, `enviarCorreosAlMomento` solo anota, y al terminar el trabajo se manda la cola una vez, también si falló. Lo usa `desactivarCuentaAction`. Prueba de integración: desactivar una empresa con candidatos manda sus correos sin ningún `after()` anidado. |
| B1 | Baja | Una clave pegada con salto de línea hacía que `fetch` la escribiera en su error, que va al registro y a `OutboxEvento.ultimoError`. | La clave se revisa antes de `fetch`, y si algún error la nombra se tapa con `[clave]`. Dos pruebas. |
| B2 | Baja | El presupuesto de 20 s solo se revisaba entre lotes de 25, y las vueltas extra no tenían fin. | Lotes de 10, espera máxima de ZeptoMail de 10 s y tope de 3 vueltas extra. Al escribir la prueba del tope apareció una reentrada: la vuelta se marcaba en curso después de arrancar. Ahora la promesa existe antes de empezar. |
| B3 | Baja | Si el registro no se podía deshacer, quedaba una cuenta pendiente con un código que nunca salió; al reintentar decía «ya te enviamos un código». | `deshacerRegistroSinCodigoEnviado`: si no puede borrar, vence ese código y quita la espera de reenvío. Con la misma contraseña se manda uno nuevo al momento; con otros datos se libera como cualquier pendiente vencido. Prueba. |
| B4 | Baja | Si la empresa cambiaba su correo dentro de las 24 horas, la clave antiduplicados era la misma y Zoho tomaría el aviso al correo nuevo como duplicado. | La clave lleva también el destinatario. |
| B5 | Baja | El asunto lleva el nombre comercial o el título de la vacante sin quitar saltos de línea. | `sendEmail` lo deja en una sola línea. Prueba. |
| B6 | Baja | Si una segunda pestaña entra con la misma contraseña durante los segundos del envío, recibe acceso a una cuenta que después se borra. | Se queda: es raro y solo lleva a una pantalla del código que dice que el registro no existe. |
| B7 | Baja | La prueba de guardia contaba texto, también en comentarios, y no veía `upsert` ni SQL directo. | Ignora comentarios y cuenta también `createManyAndReturn`, `upsert` e `INSERT INTO "OutboxEvento"`. Sigue sin ver dónde está la llamada; la revisión manual confirmó los 13 archivos. |

## Dudas de la revisión para el PM

- **Clave también en Preview:** Vercel corre Preview como producción, así que sin `ZEPTOMAIL_TOKEN` nadie puede
  registrarse ahí. Si usan Preview, conviene poner la clave también en ese entorno (anotado para el 28).
- **Duplicado tomado como enviado:** si Zoho guardara la clave antiduplicados también cuando la petición falló, un
  reintento marcaría como enviado un correo que no salió. La documentación de Zoho no lo dice; se revisa con el primer
  envío real.
- **Enlaces escritos como texto:** el mensaje libre de una empresa va escapado, pero Gmail y otros convierten en enlace
  una dirección escrita como texto. ¿Se acepta, o se quitan las direcciones de ese mensaje?
- **La app móvil** (en pausa): si se corre sin `NEXT_PUBLIC_APP_URL`, el correo de recuperación desde la app sale sin
  botón cuando el origen de la petición no es el de Joby. Hay que definir esa variable.

## Verificación

- `npx vitest run`: 2952 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 138 en verde. Entre ellas:
  - al cerrar una vacante con 30 candidatos, los 30 correos salen después de responder, no un lote de 25;
  - un correo que falla queda pendiente con su error; el envío al momento no lo reintenta y la tarea diaria sí;
  - la clave antiduplicados es la misma en cada reintento;
  - al desactivar una empresa, sus correos salen al terminar los lotes, sin `after()` anidado;
  - si el código no sale, el estudiante y la empresa pueden registrarse de nuevo al momento con el mismo correo, RFC y
    matrícula.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 444 problemas, dos menos que en `develop`.
- `npm run build`: compila sin ninguna clave de correo.
- **En Chrome**, con el build de producción, una base temporal y un ZeptoMail falso local:
  - la empresa rechazó a una candidata con el mensaje `<a href="https://ejemplo.com">Confirma tus datos aquí</a>`: el
    correo salió 0.04 s después de guardarse, el HTML se ve como texto y el botón lleva a `/mis-postulaciones` de Joby;
  - con el ZeptoMail falso respondiendo 500, el registro de empresa dijo «No pudimos enviar el código a tu correo…» y no
    quedó cuenta;
  - con el envío de vuelta, el mismo correo se registró: el código llegó en la plantilla común, en su recuadro y con su
    nota, y la empresa verificó su cuenta con él;
  - después de la revisión, otro rechazo salió en 0.04 s con su clave antiduplicados.

## Después de la revisión: Resend de respaldo (PM, 2026-11-23)

Zoho no dejó agregar `jobychetumal.online` (`TM_3601 / DE_150`, bloqueo antispam que solo libera su soporte). El PM pidió
que se pudiera seguir probando los correos mientras tanto:

- **Cómo elige:** `proveedorDeCorreo()` usa ZeptoMail si hay `ZEPTOMAIL_TOKEN`, Resend si solo está `RESEND_API_KEY`, y
  ninguno sin claves. Lo usan `sendEmail`, la cola y el aviso al arrancar.
- **Resend:** `enviarConResend` llama a su API con `fetch`, sin volver a instalar el paquete `resend`. Tiene las mismas
  protecciones que ZeptoMail:
  - clave validada antes de enviar y tapada en los errores;
  - espera máxima de 10 s;
  - clave antiduplicados en `Idempotency-Key`.
- **Lo demás no cambia:** plantilla escapada, botón solo a Joby, envío al momento y registro sin cuenta si el código no
  sale.
- **Verificación:**
  - 2,965 pruebas unitarias y 138 de integración en verde;
  - `tsc` sin errores;
  - lint en 444;
  - el build compila sin claves de correo;
  - contra el API real de Resend, con una clave falsa, el error se lee bien: «Resend respondió 401 (validation_error):
    API key is invalid». No salió ningún correo.
