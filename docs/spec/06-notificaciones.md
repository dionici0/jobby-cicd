# 06 · Notificaciones y procesos automáticos

Avisos dentro de la app, correos y tareas programadas (cron).

## Resumen

- Hay **dos canales**: aviso en la app (la campana) y correo, que sale por ZeptoMail desde KAN-29 (DEC-066).
- Los correos de **cuenta** (código de verificación, recuperación, baja) y los de **chat** se envían
  directo y funcionan.
- Los correos del **flujo** (decisión, estado de la empresa, solicitudes, consultas) van a una cola y salen justo
  después de la acción (KAN-29, RN-NOT-01). Si fallan, la tarea diaria los reintenta; el resumen diario sale con ella.
- El estudiante, la empresa y el admin tienen campana desde KAN-43 (HZ-72). La de la empresa cuenta también sus
  postulaciones sin abrir, y la tarea diaria le manda un resumen de las nuevas.
- **Decidido (2026-10-21):** los correos salen al momento y una tarea diaria hace lo programado
  (DEC-052); qué va por correo (DEC-053); los eventos intermedios solo se ven en la postulación
  (DEC-054); cada solicitud de empresa y cada consulta de soporte avisan a los admins (DEC-055,
  DEC-056); se quitan los interruptores de alertas (DEC-057); la campana de la empresa cuenta las
  postulaciones nuevas al abrirla (DEC-068) y las postulaciones en gracia se resuelven al cerrar la
  vacante, sin esperar a la tarea diaria (DEC-067).

## 1. Cómo funciona hoy

### 1.1 Canales

| Canal | Mecanismo | ¿Funciona hoy? |
|---|---|---|
| Correo directo | `sendEmail` (`src/lib/mail.ts`), al momento, fuera de transacciones, por el API de ZeptoMail | ✅ Con `ZEPTOMAIL_TOKEN`. Sin ella compila y arranca: en local el correo se muestra en la terminal y en producción falla con un error claro (KAN-29, HZ-87) |
| Aviso en la app | Tabla `Notificacion`, creada en la misma operación (`avisarEnCampana`) | ✅ El estudiante, la empresa y el admin lo ven en su campana (KAN-43) |
| Correo por cola | Tabla `OutboxEvento` → `enviarCorreosAlMomento` después de responder (`after()`); la tarea diaria (`/api/cron/diaria`) reintenta | ✅ Al momento desde KAN-29 (RN-NOT-01). Cada correo se intenta una vez al momento; si falla, lo reintenta la tarea diaria, hasta 4 intentos (después queda en `ERROR`). Sin clave de correo (`ZEPTOMAIL_TOKEN`, o `RESEND_API_KEY` de respaldo mientras ZeptoMail no esté listo, DEC-066) la cola no se procesa y los correos esperan |

- Remitente único: `Joby <no-reply@jobychetumal.online>` (o `CORREO_REMITENTE`); las respuestas se pierden (PM,
  2026-11-23). Todos los correos, también el código del registro de empresa, usan la misma plantilla
  (`src/lib/correo/plantilla.ts`).
- Desde KAN-29 la plantilla escapa el título, el mensaje, el botón y el código (HZ-71), lleva versión en texto plano y
  el botón solo lleva a Joby. No hay enlace para darse de baja: son correos transaccionales.
- ZeptoMail es de pago por uso (DEC-066): cada destinatario gasta un correo del crédito. El tope de 1,000 al día lo
  pone el PM en su consola.

### 1.2 Dónde ve cada rol sus avisos

| Rol | Hoy |
|---|---|
| Estudiante | Campana con contador (últimos 10, consulta cada 30 s, `CampanaNotificaciones.tsx`) y página `/notificaciones` (20 por página; sus filtros solo cubren comunidad) |
| Empresa | Desde KAN-43: campana en celular y en computadora (`DashboardShellEmpresa.tsx`) y página `/empresa/notificaciones`. Arriba, una fila por vacante con sus postulaciones sin abrir (siguen en «Enviada» con la gracia terminada); el contador las suma y bajan al abrir cada expediente. Si abre `/notificaciones`, va a su panel |
| Admin | Desde KAN-43: campana (`DashboardShellAdmin.tsx`) y página `/admin/notificaciones`. Desde KAN-44, el aviso de cada consulta del Centro de ayuda abre su página en la sección **Consultas** (`/admin/consultas`); los avisos de consultas anteriores (enlace `mailto:`) se siguen abriendo con el navegador |
| App móvil | ❌ Sin campana; push "Próximamente" |

Los avisos nunca se borran, salvo al borrar al usuario.

### 1.3 Mapa de avisos

| Evento | Destinatario | En la app | Correo |
|---|---|---|---|
| Registro / reenvío de código | Quien se registra | — | Directo ✅ |
| Recuperar contraseña | Usuario | — | Directo ✅ |
| Cambio de contraseña, nombre o carrera; baja; reactivación | Estudiante | — | Directo ✅ |
| Estudiante seleccionado se da de baja | Empresa | ✅ «Una persona seleccionada ya no está disponible» (KAN-34) | — (RN-NOT-03) |
| Empresa envía o reenvía su solicitud | Admins activos | ✅ «Solicitud de empresa por revisar», con enlace a su revisión (KAN-43) | Cola, al momento, a cada admin activo (KAN-43, KAN-29) |
| Admin aprueba, rechaza, pide cambios, suspende, reactiva | Empresa | ✅ Con el título y el mensaje del correo (KAN-43) | Cola |
| Admin cambia el nombre comercial | Empresa | ✅ (KAN-43) | Cola |
| Estudiante postula | Empresa | ✅ La campana cuenta las que siguen sin abrir al terminar su gracia, sin tarea programada (KAN-43) | Resumen diario, solo si hubo (KAN-43); ya no hay correo por postulación |
| Empresa abre el expediente | Estudiante | ⬜ (solo cambia el estado) | ⬜ |
| Empresa pone en revisión, selecciona o rechaza | Estudiante | ✅ Con el mensaje de la empresa o, en revisión y rechazo, el predeterminado (KAN-41) | Seleccionar y rechazar: cola, sin nombres internos de estados (KAN-41). «En revisión» ya no lleva correo (KAN-43). Al seleccionar: «Una empresa quiere continuar contigo» (provisional) con «La empresa quiere continuar contigo y te contactará para los siguientes pasos.» y el mensaje de la empresa |
| ~~Estudiante confirma o declina la plaza~~ · ~~Reserva vence~~ | — | ⚫ Retirado (DEC-024, KAN-41) | — |
| Empresa cierra la vacante ("Cerrar vacante") | Estudiantes pendientes, también en su gracia | ✅ Al momento (KAN-50) | Cola: sale con la tarea diaria hasta el ticket 4 |
| Cupo cubierto | Estudiantes no seleccionados | ⚫ Retirado (KAN-41); solo los trabajos encolados antes | Cola |
| Vacante pausada o vencida | Postulantes | ⬜ | ⬜ |
| Empresa suspendida o devuelta a correcciones | Sus postulantes | ⬜ | ⬜ |
| Mensaje de chat | Otro participante | Solo aviso en tiempo real | Directo, **uno por mensaje** si no lo leyó en el último minuto (`chat/mensajes.ts:203-249`, HZ-70) |
| Comunidad (reacción, comentario, respuesta, compartido) | Autor | ✅ (la empresa, en su campana desde KAN-43). Las solicitudes de seguimiento se quitaron (DEC-097): las guardadas no se muestran | ⬜ |
| Experiencias (recordatorio de acreditación, insignia) | Empresa / estudiante | ✅ | — Se quitaron (PM, 2026-11-22, KAN-43) |
| Recordatorio de candidatos sin respuesta (días 15 y 27) | Empresa | ✅ (KAN-43) | Cola |
| Consulta del Centro de ayuda | Admins activos | ✅ Con enlace a la consulta en la bandeja (KAN-44) | Cola, las primeras 20 del día (KAN-44, DEC-066) |
| Reporte nuevo en la comunidad | Admins activos | ✅ «Reporte nuevo en la comunidad», con enlace al caso en Moderación (DEC-096) | — Sin correo (DEC-066) |
| Advertencia de moderación | Autor de lo reportado (estudiante o empresa) | ✅ Con el motivo del admin (DEC-096) | Cola, con el motivo (DEC-096) |
| Suspensión o desactivación desde Moderación | Autor de lo reportado | La de la acción del panel (RN-ADM-03 para la empresa) | La de la acción del panel (RN-ADM-03, RN-CTA-11) |
| Vacante nueva afín | Estudiante | Código sin usar (HZ-73) | Código sin usar |

### 1.4 Procesos automáticos (cron)

| Ruta | Qué hace | Protegida con | ¿Programada? |
|---|---|---|---|
| `/api/cron/diaria` | La tarea diaria (RN-NOT-09, KAN-28): corre sus trabajos en orden, cada uno por lotes y sin tope, y responde cuántos procesó y cuántos fallaron | `GET` con `Authorization: Bearer CRON_SECRET` (lo envía Vercel Cron) | ✅ `vercel.json`: `0 6 * * *` (06:00 UTC, 1:00 de Chetumal; en el plan Hobby, dentro de esa hora) |

Sustituye a `/api/cron/process-outbox` (25 correos, 25 postulaciones de **una** vacante y 25 reservas por
corrida) y a `/api/cron/cleanup-users` (el primer error cortaba el lote), que nunca se programaron.

| Orden | Trabajo | Qué toca |
|---|---|---|
| 1 | `registrosSinVerificar` | Borra `User` (y su `Estudiante` o `Empresa`) sin verificar 7 días después del último código (RN-CTA-05) |
| 2 | `cuentasProgramadas` | Borra las cuentas cuyo último día para reactivar ya pasó: la baja programada cae antes de hoy (DEC-010, DEC-081). Lo que se conserva queda sin autor (DEC-080, KAN-34) |
| 3 | `vacantesVencidas` | `Vacante` ABIERTA o PAUSADA con fecha límite anterior a hoy → VENCIDA (RN-VAC-04) |
| 4 | `cierresPorLotes` | Termina cada `TrabajoCierre` pendiente (cupo cubierto y empresa desactivada); "Cerrar vacante" ya no encola nada (KAN-50) |
| — | ~~`reservasVencidas`~~ | Se quitó con KAN-41: ya no hay reservas de plaza (DEC-024) |
| 5 | `recordatoriosSinRespuesta` | Encola el correo a la empresa los días 15 y 27 después de la fecha límite (RN-VAC-07) |
| 6 | `cierresSinRespuesta` | El día 30, `Postulacion` pendiente → RECHAZADA con mensaje de Joby, aviso y correo (RN-VAC-07) |
| 7 | `resumenPostulaciones` | A cada empresa, un correo con sus postulaciones nuevas por vacante: las que terminaron su gracia desde el resumen anterior (`Empresa.resumenPostulacionesHasta`) y siguen sin abrir; solo si hubo. Se apaga con `INTERRUPTOR_RESUMEN_POSTULACIONES` (KAN-43) |
| 8 | `correos` | Envía la cola `OutboxEvento` con `sendEmail`, incluido lo que encolaron los trabajos anteriores |

- Cada trabajo procesa todo lo pendiente por lotes de 100; si un elemento falla, lo anota en los logs y
  sigue; si un trabajo falla, los demás corren igual. Puede correr dos veces seguidas sin duplicar nada.
- La corrida tiene 50 segundos; los trabajos se detienen a los 40 para dejar 10 a los correos. Si
  se agota, la respuesta (`completa: false`) y los logs lo dicen, y la siguiente corrida sigue.
- La cola espera 3, 9 y 27 minutos entre intentos y al cuarto fallo marca `ERROR`
  (`outboxProcessor.ts`); con una corrida al día, cada corrida reintenta una vez lo que falló. Los correos que ya no
  se mandan y quedaron en la cola (postulación nueva, «En revisión», «Vista» y los de la acreditación) se descartan
  (KAN-43).
- Procesos que todavía dependen de una acción de usuario: vencer invitaciones de chat (al intentar
  aceptarlas).
- No hay manejo de zona horaria: todo depende de la del servidor (decidido: hora de Chetumal, DEC-061).

❓ Puede existir un programador externo fuera del repositorio; hay que confirmarlo con el equipo.

### 1.5 Preferencias

Desde KAN-43 el registro ya no muestra los interruptores "Alertas inteligentes de vacantes afines" (estudiante) y
"Avisos sobre candidatos altamente calificados" (empresa), y no guarda `User.aceptaNotificacionesEmpleo`, que queda en
su valor por defecto (`false`). La columna y el código de alertas (`matchingNotificaciones.ts`) se quedan sin usar
(DEC-057). Desde DEC-093 el aviso de privacidad y los términos ya no prometen alertas; Vinculación los revisa
después (DEC-076).

## 2. Reglas

### RN-NOT-01 · Nada que el usuario espera al momento depende de la tarea diaria
Decisión: 🟢 Aprobada (DEC-052) · Código: ✅ Cumple (KAN-29)
- Los correos se envían justo después de la acción; si fallan, la tarea diaria los reintenta.
  - Cada punto que guarda un correo en la cola llama a `enviarCorreosAlMomento` (`envioAlMomento.ts`), que lo manda con
    `after()` cuando ya se respondió. Una sola vuelta por instancia, por lotes de 10, hasta vaciar la cola o pasar 20
    segundos.
  - Al momento solo salen los correos que nunca se intentaron: los reintentos son de la tarea diaria, así una falla de
    ZeptoMail de unos minutos no los agota.
  - Un trabajo que ya corre en `after()` (los cierres de una empresa desactivada) va envuelto en
    `enviarCorreosAlTerminar`, que manda la cola cuando sus lotes ya se confirmaron.
  - Una prueba de guardia falla si un archivo encola correos sin llamarlo, salvo la tarea diaria, que manda al final lo
    que encola.
  - Cada correo de la cola lleva una clave antiduplicados de ZeptoMail (24 horas), por si salió y no alcanzó a marcarse.
- Los avisos en la app y los cierres que hace una persona ocurren en la misma operación.
- **Registro (HZ-96, PM 2026-11-23):** si el código no sale, no se crea la cuenta (estudiante ni empresa): el registro
  se deshace y el formulario dice «No pudimos enviar el código a tu correo. Revisa que esté bien escrito e inténtalo de
  nuevo.».

### RN-NOT-02 · Los avisos dentro de la app se crean en el momento del evento
Decisión: 🟢 Aprobada (DEC-052, DEC-053, DEC-068) · Código: ✅ Cumple (KAN-43)
El aviso de una postulación nueva no lo crea ninguna tarea programada: cada vez que consulta, la campana de
la empresa cuenta las postulaciones cuya ventana de gracia ya terminó (DEC-038) y que no ha visto (DEC-068):
las que siguen en «Enviada» (PM, 2026-11-22). Muestra hasta 5 vacantes y dice cuántas más hay; la página «Ver todas»
las lista todas. Una postulación cancelada dentro de la gracia nunca aparece. Tampoco
una que ya recibió «No seleccionada», por ejemplo porque la empresa cerró la vacante durante esa gracia, ni las de una
empresa suspendida, que no ve a sus candidatos (`postulacionesNuevas.ts`, `/api/notificaciones/bandeja`). La cola ya
no crea ese aviso: descarta los correos de «nueva postulación» que quedaron en ella (`outboxProcessor.ts`). Los demás
avisos de la empresa y del admin se crean en la misma operación del evento (`avisarEnCampana`).

### RN-NOT-03 · Qué avisos van por correo
Decisión: 🟢 Aprobada (DEC-053) · Código: ✅ Cumple (KAN-43; los cierres, en KAN-50, KAN-46, KAN-45, KAN-37 y KAN-28; el correo de cada consulta del Centro de ayuda, en KAN-44, con tope diario, RN-NOT-10). Los correos de la cola salen al momento desde KAN-29 (RN-NOT-01)

| Destinatario | Por correo | Solo en la campana |
|---|---|---|
| Estudiante | Cuenta; "Seleccionada"; "No seleccionada" por cualquier causa | "En revisión" |
| Empresa | Cambios de su cuenta; vacante retirada por la escuela; recordatorios de candidatos sin respuesta; resumen diario de postulaciones nuevas (solo si hubo) | Todo lo demás |
| Admins | Cada solicitud de empresa y cada consulta del Centro de ayuda (DEC-055, DEC-056) | — |

- **Resumen diario (PM, 2026-11-22):** sin IA, es un conteo con la plantilla de correo de Joby. Cuenta las
  postulaciones que terminaron su gracia desde el resumen anterior y siguen sin abrir; cada una sale en un solo
  resumen y, si no hubo, no se manda. Se apaga con `INTERRUPTOR_RESUMEN_POSTULACIONES`, que viene encendido; si se
  apaga y se vuelve a encender, el primer resumen junta lo que siga sin abrir desde el último.
- **Propuesta del implementador (revisión de KAN-43):** la campana y el resumen solo cuentan mientras abrir el
  expediente marque la postulación como «Vista» (empresa aprobada o en correcciones). A la empresa en revisión tras
  sus correcciones (que ve a sus candidatos pero no cambia su estado) no se le cuentan; cuando vuelve a poder, lo que
  siga sin abrir aparece en su campana y en su siguiente resumen.
- **Acreditación de experiencias (PM, 2026-11-22):** el recordatorio a la empresa y la insignia al estudiante van solo
  a la campana, sin correo.
- **Admins:** solo los activos; no los desactivados ni los que todavía no crean su contraseña (PM, 2026-11-22).
- **Propuesta del implementador (KAN-43):** la campana de la empresa tiene también los avisos que le llegan por
  correo: recordatorios de candidatos sin respuesta y cambio de su nombre comercial.

### RN-NOT-04 · El estudiante recibe aviso cuando su postulación se cierra; lo demás se ve en la postulación
Decisión: 🟢 Aprobada (DEC-054) · Código: ✅ Cumple (cada cierre lo avisa desde su ticket: KAN-50, KAN-46, KAN-45, KAN-37 y KAN-28; pausa, vencimiento, correcciones y suspensión no avisan)
Pausa, vencimiento, correcciones y suspensión se muestran como etiqueta o mensaje neutro en su
postulación, sin aviso.

### RN-NOT-05 · Cada solicitud de empresa avisa por correo a todos los admins
Decisión: 🟢 Aprobada (DEC-055) · Código: ✅ Cumple (KAN-43; el correo sale al momento desde KAN-29)
Se envía al enviar o reenviar la solicitud, junto con un aviso en la campana del panel admin, en la misma operación
(`solicitudEmpresa.ts`). Solo a los admins activos (PM, 2026-11-22). Desde KAN-29 el correo vuelve a llevar el nombre
comercial en el cuerpo, porque la plantilla lo escapa (HZ-71).

### RN-NOT-06 · Los correos de cuenta (verificación, recuperación) se envían al momento
Decisión: 🟢 Aprobada (DEC-053) · Código: ✅ Cumple

### RN-NOT-07 · En el MVP no hay preferencias de correo ni interruptores de alertas
Decisión: 🟢 Aprobada (DEC-057) · Código: ✅ Cumple (KAN-43: el registro ya no los muestra ni guarda la preferencia)
Los correos de cuenta y de la postulación siempre se envían.

### RN-NOT-08 · La empresa y el admin tienen campana en su panel
Decisión: 🟢 Aprobada (DEC-053, DEC-055, DEC-068) · Código: ✅ Cumple (KAN-43)
La campana de la empresa cuenta las postulaciones nuevas al abrirla (consulta al abrir, sin tarea
programada; RN-NOT-02, DEC-068).
- Como el número suma los avisos sin leer y las postulaciones sin abrir, al pasar el mouse dice qué cuenta («1 aviso
  sin leer · 1 postulación sin abrir»), y con postulaciones sin abrir avisa que se quitan al abrir cada expediente,
  no con «Marcar todas como leídas» (PM, 2026-11-29).
- Cuando la página de notificaciones marca avisos como leídos, la campana se actualiza en ese momento; con la pestaña
  oculta deja de consultar y al volver se pone al día (`CampanaNotificaciones.tsx`, `campana.ts`).

### RN-NOT-09 · Una tarea diaria hace lo que ninguna persona dispara
Decisión: 🟢 Aprobada (DEC-052, DEC-061, DEC-067) · Código: ✅ Cumple (la tarea, su programación y sus primeros trabajos existen desde KAN-28; KAN-38, KAN-37 y KAN-43 agregaron los suyos)
- Corre una vez al día y procesa todo lo pendiente.
- Hace: purga de registros sin verificar (DEC-006), borrado de cuentas dadas de baja (DEC-010), borrado
  de CSF nunca enviadas (DEC-021), cierre de procesos de empresas suspendidas (DEC-026), vacantes
  vencidas con recordatorios y cierre (DEC-031), resumen diario a las empresas (DEC-053) y reintento de
  correos fallidos.
- No resuelve las postulaciones en gracia de una vacante cerrada o retirada: se resuelven en el momento
  del cierre (DEC-067).
- Corre entre la 1:00 y las 2:00 a.m. de Chetumal; un plazo de N días se cumple en la primera corrida
  cuya fecha sea igual o posterior a la de inicio más N días (DEC-061, RN-GEN-04).
- **Implementado (KAN-28):** `/api/cron/diaria` y `vercel.json`, con la purga de registros sin
  verificar, el borrado de cuentas dadas de baja, las vacantes vencidas con recordatorios y cierre, los
  cierres por lotes y el envío y reintento de la cola (tabla de la sección 1.4). Las reservas vencidas se
  quitaron con KAN-41.
- **Implementado (KAN-38):** el borrado de las CSF nunca enviadas a los 30 días (`constanciasSinEnviar`,
  RN-EMP-12) y el de los cambios de correo sin confirmar a las 48 horas (`cambiosCorreoVencidos`, RN-EMP-16).
- **Implementado (KAN-37):** el cierre de procesos de empresas suspendidas a los 30 días (`suspensionesVencidas`).
- **Implementado (KAN-43):** el resumen diario a las empresas (`resumenPostulaciones`), con su interruptor.

### RN-NOT-10 · Las consultas del Centro de ayuda llegan a una bandeja del panel admin
Decisión: 🟢 Aprobada (DEC-056) · Código: ✅ Cumple (KAN-44)
Con el correo de quien escribió, para responderle; se pueden marcar como atendidas. Cada consulta
avisa por correo y en la campana a todos los admins.
- **Cómo quedó (KAN-44, PM 2026-11-23):**
  - **Tabla y bandeja:** cada consulta se guarda en `ConsultaSoporte`, aunque no haya admins activos. La sección
    **Consultas** del panel (`/admin/consultas`) tiene:
    - «Pendientes», de la más antigua a la más reciente;
    - «Atendidas», que es el archivo: no se borra nada; cuánto se conservan se decide con Vinculación;
    - la página de cada consulta (`/admin/consultas/<id>`), a la que llevan el aviso y el correo.
  - **Qué muestra cada consulta:** quién escribió, su perfil, la fecha, el mensaje, «Responder por correo» y «Marcar
    como atendida». Una atendida dice quién y cuándo, y se puede «Regresar a pendientes».
  - **Bitácora:** las dos acciones quedan en la bitácora (DEC-050), sin datos de quien escribió.
  - **Avisos:**
    - van solo a los admins activos, como las solicitudes;
    - el correo no lleva el texto de la persona (HZ-71), solo su perfil y el enlace;
    - solo las primeras 20 consultas del día (de Chetumal) mandan correo; las demás, bandeja y campana (DEC-066).
  - **Límite:** 3 consultas por correo en 24 horas y 10 por conexión por hora, contadas en `ContadorIntentos` en la
    misma transacción que la guarda. Cuenta consultas guardadas: un envío rechazado no gasta ningún contador. La
    ventana empieza en la primera consulta, como en el login. Al pasarlo, el formulario dice cuánto falta.
  - **Propuestas del implementador:**
    - un campo oculto que, si llega lleno, responde como enviado sin guardar ni contar;
    - no hay correo de confirmación a quien escribió;
    - el correo de una consulta que ya se atendió antes de que saliera la cola no se manda (revisión).

### RN-NOT-11 · Cada mensaje de chat no leído en el último minuto manda un correo
Decisión: ❓ Abierta (P-GEN-05: el chat se define al completar el MVP; antes DEC-053) · Código: 🟠 Parcial (compartir un documento crea un mensaje sin correo, `src/actions/chat/documentos.ts:259`; el envío corre sin esperar el resultado, `src/actions/chat/mensajes.ts:203`, y no está verificado que termine en Vercel)
Riesgo aceptado mientras exista: no tiene límite y, con ZeptoMail (DEC-066), cada correo se paga (HZ-70).
Con el chat apagado, como viene desde el 2026-11-24 (RN-GEN-01), no sale ningún correo de chat.

## 3. Preguntas abiertas de este dominio

P-NOT-01 a P-NOT-05 en [`preguntas-abiertas.md`](preguntas-abiertas.md#notificaciones): todas
respondidas (2026-10-21).

## 4. Hallazgos relacionados

HZ-02, HZ-12, HZ-38, HZ-68, HZ-70, HZ-71, HZ-72, HZ-73 y HZ-112 en [`hallazgos.md`](hallazgos.md).
