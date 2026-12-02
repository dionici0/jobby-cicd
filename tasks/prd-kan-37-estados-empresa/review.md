# Revisión · KAN-37 · Qué puede hacer una empresa según su estado y qué ven sus candidatos

**Rama:** `feat/kan-37-estados-empresa` contra `develop`

**Commits revisados:**
- `af07bf2` feat(empresa): lo que puede hacer una empresa depende de su estado y sus candidatos reciben respuesta
- `5ef75d3` docs(spec): registra KAN-37 con su PRD, DEC-084 y marca RN-EMP-01, 07, 08, 09, 17, 19, RN-POS-06 y RN-ADM-04

El commit `c2cf174` solo marca el ticket 11 en `tickets.md`.

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES.
- No hubo problemas de severidad alta.
- El de severidad media era una pregunta para el PM, que ya respondió.
- Los de severidad baja se corrigieron, salvo uno que se acepta (el 5).

## Resumen de la revisión

La revisión confirmó que:

- ningún uso de `estatus_verificacion` para candidatos queda fuera de `permisosEmpresa`, salvo el chat, que está en
  pausa (P-GEN-05);
- la suspendida recibe 404 en el expediente y en el CV; en correcciones abrir el expediente marca «Vista» y en
  revisión no;
- la tarea diaria, levantar la suspensión, la desactivación (KAN-45) y el cierre a 30 días de la fecha límite
  bloquean en el mismo orden (Empresa → Vacante → Postulación) y vuelven a revisar todo con los bloqueos tomados;
- `corteSuspension`, `suspensionVencida` y `plazoSuspension` siguen DEC-061;
- el aviso al estudiante nunca lleva el motivo del admin.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | **Pregunta para el PM:** al día 30 las vacantes quedaban pausadas y reabribles, pero el estudiante leía «Esta vacante se cerró». Si la empresa la reabría, ese estudiante no podía volver a postularse. | **Decisión del PM (2026-11-19):** al día 30 también se cierran las vacantes, como al desactivar. La tarea concluye cada vacante (causa `EMPRESA_SUSPENDIDA`) y responde a sus pendientes en la misma transacción, como el retiro por la escuela. Precisión en DEC-026. |
| 2 | Baja | **Al detalle de la app (`GET /api/v1/postulaciones/[id]`) le faltaba el aviso neutro.** | Lo trae, con su prueba. |
| 3 | Baja | **La tarjeta del estudiante recibía `motivoResolucion`**, que delataba la suspensión (`EMPRESA_SUSPENDIDA`) aunque el mensaje fuera neutro. | La tarjeta recibe solo `canceladaConLaCuenta`, calculado en el servidor. |
| 4 | Baja | **La migración guardaba `NOW()` en una columna sin zona.** En una base que no esté en UTC la fecha quedaba 5 horas antes. | `NOW() AT TIME ZONE 'UTC'`. Probado con la sesión en hora de Chetumal. |
| 5 | Baja | **Una suspendida sin fecha nunca se cerraría.** Pasaría si el código anterior suspende entre la migración y el despliegue. | **Se acepta:** no hay usuarios y la migración se aplica junto con el despliegue (ticket 28). El panel muestra el plazo genérico. |
| 6 | Baja | **Datos anteriores:** empresas no aprobadas con vacantes todavía abiertas (HZ-29). | La migración las pausa. Rechazadas con candidatos no hay: no hay usuarios en producción. |
| 7 | Baja | **A una empresa suspendida le llegaba «¡Tienes una nueva postulación!»** si la suspendían durante la gracia del estudiante. | El procesador de la cola lo omite si la empresa no puede ver a sus candidatos. |
| 8 | Baja | **Dos pruebas que no podían fallar:** buscaban un motivo que el fixture no tenía. | El fixture lleva el motivo y la prueba comprueba que no aparece. |
| 9 | Baja | **Spec desactualizado:** la precisión de DEC-026 partía su lista; la fila «Admin reaprueba» de la matriz; «el servidor vuelve a revisar con la empresa bloqueada» no aplica a comunidad; una función que no existe en el techspec. | Corregidos. |
| 10 | Baja | **«Mis Vacantes» de la suspendida no cambiaba tras el día 30.** | Usa `plazoSuspension`, como el panel. Ahora dice «no reciben postulaciones», que es cierto antes y después del cierre. |

## Verificación

- `npx vitest run`: 2603 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 104 en verde, corrida dos veces. Cinco son de este ticket:
  - pedir cambios pausa las vacantes;
  - en correcciones rechaza y cierra, sin seleccionar;
  - en revisión no decide;
  - el día 29 no se cierra nada y el día 30 se cierran las vacantes y se responde a los candidatos;
  - levantar la suspensión antes del día 30.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 450 problemas, igual que `develop`.
- `npm run build`: compila.
- **Migración:** probada en una base desechable, con la sesión en hora de Chetumal.
- **En Chrome**, con el build de producción y una base temporal:
  - **Suspendida:**
    - el panel dice «Tu cuenta está suspendida» con el día del cierre y, pasado, que se cierran;
    - «Mis Vacantes» explica su estado y no tiene «Candidatos»;
    - la página de candidatos lo explica; el expediente y el CV dan 404;
    - comunidad lo avisa.
  - **En correcciones:**
    - el modal no ofrece «Seleccionar» y lo explica; rechazar funciona;
    - abrir el expediente lo marca «Vista», sin «Invitar a Conversar».
  - **En revisión:** solo consulta, en la tabla y en el expediente.
  - **Admin:**
    - en revisión, si ya fue aprobada, no hay «Rechazar» y la ficha dice por qué;
    - pedir cambios pausó la vacante en la misma operación;
    - el modal de suspender dice lo que pasa;
    - el Dashboard ya no dice «Penalizadas sin acceso»;
    - rechazar a una que nunca fue aprobada lleva a su panel con «Ir al Centro de ayuda».
  - **Estudiante:** ve el aviso neutro en cada postulación.
  - **Tarea diaria** (`/api/cron/diaria`): cerró la vacante de la suspendida y respondió a su candidata. El correo
    quedó en la cola porque la clave de Resend es de prueba.
