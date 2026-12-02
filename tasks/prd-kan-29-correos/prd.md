# PRD · KAN-29 · Correos: que salgan al momento, con ZeptoMail y sin código HTML inseguro

## Overview

Hoy los correos de Joby tienen cuatro problemas:

- **La mayoría no sale al momento.** Los avisos de una postulación, de la cuenta de una empresa o de una consulta se
  guardan en la cola (`OutboxEvento`), y la cola solo sale con la tarea diaria, a la 1:00 de Chetumal. Solo el código
  de verificación, la recuperación de contraseña y otros pocos salen al momento (HZ-02).
- **Resend no alcanza:** el plan gratis da 100 correos al día, y un día de registros los rebasa. Resend Pro cuesta
  US$20 al mes (DEC-066).
- **Textos sin escapar:** el correo mete tal cual el mensaje de la empresa, su nombre comercial o el título de la
  vacante. Una empresa podría poner un enlace falso en un correo con el remitente de Joby (HZ-71).
- **El registro de empresa** manda su código con una plantilla propia y llamando a Resend directo. Si el envío falla,
  la cuenta ya quedó creada y la empresa ve un error. El estudiante, en el mismo caso, no se entera de que el código no
  salió (HZ-96).
- **Sin la clave de Resend** no compila `npm run build` y la tarea diaria no corre (HZ-87).

Fuente: ticket KAN-29 (ticket 4 de `docs/spec/tickets.md`).
- **Regla:** RN-NOT-01.
- **Decisiones:** DEC-052 y DEC-066.
- **Hallazgos:** HZ-71, HZ-87, HZ-96 y la parte de HZ-02 que toca el envío al momento.

**Respuestas del PM (2026-11-23):**

1. **Respuestas a los correos:** se pierden, como hoy. Los correos salen de `no-reply@`, que no tiene buzón; las dudas
   van al Centro de ayuda (KAN-44).
2. **Remitente:** «Joby» en todos los correos. El registro de empresa decía «Joby Chetumal».
3. **Resend:** «no importa, nada de esto está en producción real». Se sigue el ticket: se quita Resend. ZeptoMail deja
   enviar antes de validar la cuenta, con un tope diario, y eso alcanza para la presentación.
4. **Si el código del registro no sale:** no se crea la cuenta, ni de estudiante ni de empresa. El formulario dice «No
   pudimos enviar el código a tu correo. Revisa que esté bien escrito e inténtalo de nuevo.» y se puede reintentar al
   momento.

**Actualización (PM, 2026-11-23, después de la revisión):** Zoho no dejó agregar el dominio (`DE_150`, un bloqueo
antispam que solo libera su soporte). Para no dejar Joby sin correos mientras tanto, Resend queda de respaldo: si no hay
`ZEPTOMAIL_TOKEN` y sí `RESEND_API_KEY`, los correos salen por Resend, con la misma plantilla y el mismo envío al
momento. Cuando ZeptoMail funcione basta poner su clave; después se quita el respaldo.

El alta de la cuenta de ZeptoMail (hoy Zoho CPaaS) la hace el PM: cuenta, dominio, Agent, formulario de validación,
tope de 1,000 al día y crédito. El código no depende de dónde se aloje Joby (P-GEN-06).

## Objectives

### Un solo camino (RN-NOT-01)

- Todo correo pasa por `sendEmail` y sale con la misma plantilla, también el código del registro de empresa.
- Se borran las instancias de Resend de `registro.ts` y `registroEmpresa.ts` y el paquete `resend`. Resend solo queda
  como respaldo temporal dentro de `sendEmail`, por su API (actualización del PM).

### Al momento (RN-NOT-01, DEC-052)

- Cuando una acción guarda un correo en la cola, el correo sale justo después de responderle al usuario (`after()` de
  Next.js), sin hacerlo esperar.
- Si falla, queda en la cola con su error y la tarea diaria lo reintenta; al momento cada correo se intenta una sola
  vez (revisión). Los correos con fecha futura los toma la tarea diaria.
- Una acción que encola muchos correos (por ejemplo, cerrar una vacante con 30 candidatos) los manda todos, no solo un
  lote.

### Textos seguros (HZ-71)

- El título, el mensaje y el texto del botón se escapan antes de entrar al HTML. Los saltos de línea se conservan.
- El botón solo lleva a direcciones de Joby: si la dirección es de otro sitio, el correo sale sin botón.

### ZeptoMail (DEC-066)

- `sendEmail` envía con el API de ZeptoMail. La clave va en `ZEPTOMAIL_TOKEN`.
- Remitente único: `Joby <no-reply@jobychetumal.online>`.
- **Duplicados:** la cola sigue sin repetir correos (`claveDeduplicacion`). Además, cada correo de la cola lleva su
  clave antiduplicados de ZeptoMail (`idempotency_key`, 24 horas), por si un correo salió y Joby no alcanzó a
  marcarlo como enviado.
- **Sin la clave** compila y arranca (HZ-87):
  - en local, el correo se muestra en la terminal en lugar de enviarse;
  - en producción, el servidor avisa al arrancar y cada envío directo falla con un error claro;
  - la cola no se procesa: sus correos esperan, sin gastar intentos, hasta que haya clave (revisión).

### Registro sin código enviado (HZ-96)

- Si el código no sale, el registro se deshace: no queda cuenta, el correo y la matrícula o el RFC quedan libres, y el
  formulario lo dice. Vale para estudiante y empresa.

### Propuestas del implementador

- **El código, en un recuadro grande** en los correos del registro y del reenvío del código, como lo tenía la
  plantilla de empresa. La plantilla común acepta un código opcional.
- **Versión en texto plano** de cada correo, junto al HTML: mejora la entrega y se lee en cualquier cliente.
- **Sin rastreo** de aperturas ni de clics: no hace falta y cambiaría los enlaces.
- **El nombre comercial vuelve al cuerpo** del correo a los admins por cada solicitud de empresa, ahora que se escapa
  (lo anotó la revisión de KAN-43 en HZ-71).
- **Las direcciones de los correos** salen de `urlDeLaApp()`: el chat y las vacantes recomendadas tenían escrito
  `https://jobychetumal.online` como respaldo.
- **El remitente se puede cambiar** con `CORREO_REMITENTE`, por si la escuela aloja Joby con su propio dominio
  (P-GEN-06). Si no se define, es `no-reply@jobychetumal.online`.

## User Stories

- Como estudiante, quiero enterarme por correo en cuanto una empresa responde a mi postulación.
- Como empresa, quiero recibir mi código con la misma presentación que el resto de los correos de Joby.
- Como escuela, quiero que ninguna empresa pueda meter enlaces o formato engañoso en un correo de Joby.
- Como persona que se registra, quiero saber si mi código no salió para corregir mi correo o reintentar.
- Como equipo, quiero compilar Joby sin tener la clave del proveedor de correo.

## Core Features

1. `sendEmail` con plantilla escapada, versión en texto y envío por ZeptoMail.
2. Envío al momento de la cola después de cada acción que encola correos.
3. Registro de estudiante y de empresa con la plantilla común; si el código no sale, se deshace el registro.
4. Sin Resend: paquete, variables y documentación.

## Out of scope

- **Qué avisos van por correo:** lo decidió KAN-43; aquí solo cambia cómo salen.
- **El alta y la configuración de ZeptoMail** (dominio, Agent, validación, tope diario y créditos): la hace el PM.
- **Los registros DNS de Resend:** el PM los puede borrar en Hostinger cuando ZeptoMail funcione.
- **Dónde se aloja Joby** (P-GEN-06) y la app móvil (KAN-49, en pausa).
- **El correo del chat:** sigue saliendo como hoy, ya escapado; el chat espera P-GEN-05.

## Success Metrics

- Al marcar una postulación como «No seleccionada», el correo sale en menos de un minuto, sin correr la tarea diaria.
- Un mensaje con `<a href="…">` llega como texto, sin enlace.
- El código del registro de empresa llega con la plantilla común.
- Con una clave inválida, el correo queda en la cola con el error y la tarea diaria lo reintenta.
- Si el código del registro no sale, no queda cuenta y el formulario lo dice.
- `grep -rn 'from "resend"' src` no encuentra nada y `npm run build` compila sin claves de correo.
