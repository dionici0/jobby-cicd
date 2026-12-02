# 07 · Matriz de eventos: ¿qué le pasa al estudiante?

La pregunta central del MVP: cuando ocurre algo con una empresa, una vacante o una cuenta, **¿qué
pasa con las postulaciones y qué se entera cada persona?**

Columnas:
- **Hoy:** comportamiento verificado en el código (`develop` @ `3b8c1da`).
- **Aviso:** si el estudiante se entera hoy.
- **Estado:** ✅ resuelto · 🟠 confuso o incompleto · 🔴 la postulación queda sin respuesta o el
  comportamiento no está definido.
- **Propuesta:** recomendación para decidir; ❓ con la pregunta que la resuelve. **No es una regla
  aprobada**, salvo cuando dice **Decidido (DEC-…)**.

## Eventos de la empresa

| Evento | Hoy | Aviso | Estado | Propuesta |
|---|---|---|---|---|
| Empresa **envía o reenvía** su solicitud | Desde KAN-47 se guarda la fecha y queda en la bitácora; desde KAN-43 cada admin activo recibe un aviso en su campana y un correo (de la cola; al momento con KAN-29) | Admins | ✅ | **Decidido (DEC-055):** todos los admins reciben un correo en el momento y un aviso en la campana nueva del panel admin · se guarda la fecha de envío (DEC-051) |
| Admin registra una **discrepancia** de la CSF | Desde KAN-36: con motivo obligatorio, la empresa pasa a REQUIERE_CAMBIOS, ve el motivo y recibe el correo en la misma operación | Correo por cola | ✅ | **Decidido (DEC-020):** el admin escribe qué no coincide (obligatorio); la empresa pasa sola a REQUIERE_CAMBIOS, ve el motivo y recibe aviso |
| Admin **aprueba** | Puede publicar y decidir; no queda registro de quién aprobó | Correo por cola | 🟠 | **Decidido (DEC-050):** se mantiene y queda en la bitácora quién aprobó |
| Admin **rechaza** (desde PENDIENTE) | Desde KAN-37 solo a una empresa que nunca fue aprobada, que no tiene vacantes ni candidatos; su panel enlaza al Centro de ayuda | — | ✅ | **Decidido (DEC-023, DEC-084):** definitivo salvo reapertura; a una que ya fue aprobada se la suspende o se la desactiva |
| Admin **pide cambios** a una empresa aprobada | Desde KAN-37: vacantes abiertas → pausadas en la misma operación; la empresa ve, abre (marca «Vista»), marca EN_REVISION, rechaza y cierra, pero no selecciona; el estudiante ve el aviso neutro en su postulación | Aviso en la postulación | ✅ | **Decidido (DEC-019):** vacantes pausadas; puede ver, marcar EN_REVISION, rechazar, chatear y usar "Cerrar vacante" (DEC-033), no aceptar; aviso neutro al estudiante · tras reenviar su solicitud solo ve (DEC-029) |
| Empresa **reenvía** sus correcciones habiendo estado aprobada | Desde KAN-36 y KAN-37: no edita; solo consulta a sus candidatos, expedientes y CV; sus vacantes siguen pausadas; el estudiante sigue viendo el aviso neutro. El chat sigue como estaba (P-GEN-05) | Aviso en la postulación | ✅ | **Decidido (DEC-029):** mientras la escuela revisa solo ve a sus candidatos, expedientes y CVs; no cambia estados, no rechaza, no cierra ni chatea; vacantes pausadas y el estudiante sigue viendo el aviso neutro de correcciones |
| Admin **reaprueba** tras correcciones | Desde KAN-37: recupera todo; sus vacantes siguen pausadas y las reabre a mano. Desde KAN-47 queda en la bitácora quién aprobó (HZ-36) | Correo por cola | ✅ | **Decidido (DEC-019):** recupera todo (DEC-029); sus vacantes siguen pausadas y la empresa las reabre a mano |
| Admin **suspende** | Desde KAN-37: vacantes abiertas → pausadas; la empresa no ve candidatos, expedientes ni CV, ni comenta o da «me gusta»; el estudiante ve el aviso neutro; en la corrida del día 30 la tarea diaria cierra sus vacantes y sus postulaciones en proceso con mensaje neutro, campana y correo. El chat sigue como estaba (P-GEN-05) | Sí, al día 30 | ✅ | **Decidido (DEC-026):** congela 30 días todos sus candidatos en proceso con aviso neutro; sin CVs; chat de solo lectura para ambos lados; al día 30 se cierran con mensaje neutro y aviso |
| Admin **reactiva** | Desde KAN-36: la suspendida vuelve a su estado de origen sin tocar la CSF; la rechazada pasa a REQUIERE_CAMBIOS con CSF nueva; la empresa ve el motivo. Vacantes siguen pausadas. Desde KAN-37 se borra la fecha de la suspensión: sus procesos continúan y las vacantes y postulaciones ya cerradas al día 30 siguen cerradas | Correo por cola | ✅ | **Decidido (DEC-022, DEC-063):** suspendida → vuelve al estado desde el que se suspendió (APROBADA o REQUIERE_CAMBIOS) y sus procesos congelados continúan; las postulaciones ya cerradas al día 30 siguen cerradas (DEC-026); rechazada → REQUIERE_CAMBIOS con nueva CSF |
| Empresa **se da de baja** | ⬜ No existe. Un borrado manual eliminaría en cascada vacantes y postulaciones | — | 🔴 | **Decidido (DEC-012):** no hay baja en el MVP; la empresa lo pide a la escuela, que la desactiva |
| Admin **desactiva** la empresa | ⬜ No existe | — | 🔴 | **Decidido (DEC-011):** no entra, sesiones cortadas, no se muestra en ninguna pantalla (DEC-069), vacantes cerradas y postulantes en proceso a RECHAZADA con mensaje neutro y aviso (manda sobre una suspensión, DEC-026) · desde la ficha de la empresa (DEC-045) |

## Eventos de la vacante

| Evento | Hoy | Aviso | Estado | Propuesta |
|---|---|---|---|---|
| Empresa **pausa** | Postulaciones siguen evaluables | No | 🟠 | **Decidido (DEC-033):** se mantiene como la forma de dejar de recibir y seguir evaluando · sin aviso; el estudiante ve la etiqueta en su postulación (DEC-054) |
| **Vence** la fecha límite | Desde KAN-28, la tarea diaria la marca VENCIDA, recuerda a la empresa los días 15 y 27 y al día 30 pasa los pendientes a RECHAZADA con mensaje de Joby, aviso y correo; la fecha límite va de mañana a 90 días (KAN-40) | Sí, al día 30 | 🟠 | **Decidido (DEC-031, DEC-032):** recordatorios a la empresa a los 15 días y 3 días antes; al día 30, RECHAZADA con mensaje de Joby y aviso; si la empresa la extiende antes del día 30, el plazo se reinicia con la nueva fecha, y después las ya cerradas siguen cerradas (DEC-031); un solo plazo de 30 días, también si la empresa está en revisión (DEC-071); fecha límite máxima de 90 días |
| Empresa **cierra recepción** | Ya no existe (KAN-50) | — | ✅ | **Decidido (DEC-033):** se retiró; para dejar de recibir y seguir evaluando se usa "Pausar" |
| Empresa **cierra la vacante** ("Cerrar vacante") | Pendientes → RECHAZADA en la misma operación, también los que siguen en su gracia, con mensaje, campana y correo (KAN-50) | Sí, al momento | ✅ | **Decidido (DEC-033, DEC-067)** |
| **Se cubren las plazas** | Pendientes → RECHAZADA con la tarea diaria, cuando termina su gracia; cuenta solo plazas confirmadas | Sí, en la tarea diaria | ⚫ | **Decidido (DEC-024, DEC-025):** se retiran las plazas y el número de plazas; la empresa cierra con "Cerrar vacante" (DEC-033) |
| Empresa **edita** la vacante | Con postulantes (sin contar las canceladas) no cambian sueldo, modalidad, ubicación, horario ni tipo de contrato; exige empresa aprobada (KAN-40) | No | ✅ | **Decidido (DEC-034)** |
| Empresa **elimina** la vacante | Solo una empresa aprobada y solo si no tiene historial; el botón solo aparece cuando se puede (KAN-40) | — | ✅ | **Decidido (DEC-035)** |
| Admin **retira** la vacante | ⬜ No existe; solo puede suspender a toda la empresa | — | 🔴 | **Decidido (DEC-046):** con motivo; la vacante queda CERRADA sin poder reabrirse; pendientes a RECHAZADA con "La vacante ya no está disponible. Te invitamos a seguir postulando" y aviso; seleccionados sin cambio; las postulaciones en su gracia también se resuelven en ese momento (DEC-067); la empresa ve el motivo |

## Eventos de la postulación

| Evento | Hoy | Aviso | Estado | Propuesta |
|---|---|---|---|---|
| Estudiante **postula** | La empresa la ve a los 5 min; desde KAN-43 su campana la cuenta mientras siga sin abrir y la tarea diaria le manda un resumen, sin correo por postulación | Confirmación en pantalla | ✅ | **Decidido (DEC-038):** se mantienen los 5 minutos de gracia · al abrir su panel, la campana de la empresa cuenta las postulaciones cuya gracia terminó (DEC-068) y recibe un resumen diario por correo (DEC-053) |
| Estudiante **se retira** | Solo dentro de 5 min | — | ✅ | **Decidido (DEC-038):** se mantiene: solo dentro de 5 min |
| Empresa **abre el expediente** | Pasa a VISTA | Visible en su historial | ✅ | **Decidido (DEC-030):** el estudiante sigue viendo "Vista" |
| Empresa marca **En revisión** | EN_REVISION; mensaje opcional, con el predeterminado si no escribe; sin nombres internos (KAN-41). Solo aviso en la campana, sin correo (KAN-43) | En la app | ✅ | **Decidido (DEC-040, DEC-053):** mensaje opcional; si no escribe, Joby envía "La empresa está revisando tu postulación"; aviso solo en la campana, sin correo |
| Empresa **acepta** | ACEPTADA sin reserva, chat ni experiencia; aviso y correo «La empresa quiere continuar contigo…» con el mensaje obligatorio; la empresa ve correo y teléfono en el expediente (KAN-41) | En la app | ✅ | **Decidido (DEC-024, DEC-030):** "Seleccionada" es el final y significa que la empresa quiere continuar; aviso genérico "La empresa quiere continuar contigo y te contactará para los siguientes pasos" + mensaje obligatorio de la empresa; no crea experiencia laboral; la empresa ve correo y teléfono, sin chat automático (DEC-037) |
| Estudiante **no confirma** la reserva | Ya no existe (KAN-41) | — | ⚫ | Desapareció al retirar las plazas (DEC-024) |
| Estudiante **declina** la plaza | Ya no existe (KAN-41) | — | ⚫ | Desapareció: si el seleccionado se arrepiente se resuelve fuera de la app (DEC-024) |
| Empresa **rechaza** | RECHAZADA; mensaje opcional, con el predeterminado si no escribe (KAN-41) | En la app | ✅ | **Decidido (DEC-040):** mensaje opcional; si no escribe, texto predeterminado respetuoso |

## Eventos de la cuenta del estudiante

| Evento | Hoy | Aviso | Estado | Propuesta |
|---|---|---|---|---|
| Estudiante **se da de baja** | Las que estaban en proceso pasan a CANCELADA y se conservan; si estaba seleccionado, la empresa recibe aviso en su campana (KAN-34; sin plazas desde KAN-41) | La empresa, si estaba seleccionado | ✅ | **Decidido (DEC-009):** las que estaban en proceso pasan a CANCELADA ("el estudiante se dio de baja") y se conservan; si estaba seleccionado se avisa a la empresa (DEC-024); la empresa lo ve como "Usuario no disponible" (DEC-069) |
| Estudiante **reactiva** su cuenta | Las postulaciones borradas no vuelven | — | 🟠 | **Decidido (DEC-010, DEC-009):** puede reactivar durante 15 días (DEC-010); las canceladas siguen canceladas (DEC-009) |
| Admin **desactiva** al estudiante | ⬜ No existe | — | 🔴 | **Decidido (DEC-011):** no entra, sesiones cortadas, no se muestra en ninguna pantalla (DEC-069); postulaciones en proceso a CANCELADA y aviso a la empresa si estaba seleccionado · desde la sección de Estudiantes (DEC-045) |
| Pasan 15 días de la baja | El borrado definitivo no ocurre (cron sin programar) | — | 🟠 | **Decidido (DEC-010):** la cuenta se borra; sus postulaciones se conservan como "Estudiante dado de baja" (DEC-009) |

## Conclusión

Hoy, **el único camino que da una respuesta clara al estudiante es que una empresa aprobada lo acepte
o lo rechace a mano.** Todos los 🔴 se resuelven con las mismas tres decisiones:

1. Qué significa "aceptada" (P-POS-01) → ✅ DEC-024, DEC-030.
2. Cómo se cierra una vacante y qué pasa con los pendientes (P-VAC-01, P-VAC-02) → ✅ DEC-031, DEC-033.
3. Qué pasa con los procesos de una empresa que deja de estar aprobada (P-EMP-03, P-ADM-03) → ✅ DEC-019,
   DEC-023, DEC-026, DEC-029.

Las tres están decididas (2026-10-20). La tarea automática diaria ya existe (KAN-28) y aplica DEC-031;
desde KAN-37 también cierra las postulaciones de una empresa con 30 días de suspensión (DEC-026).
