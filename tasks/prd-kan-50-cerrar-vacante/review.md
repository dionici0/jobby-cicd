# Revisión · KAN-50 · Cerrar una vacante le da respuesta a todos sus candidatos

**Rama:** `feat/kan-50-cerrar-vacante` contra `develop`

**Commits revisados:**
- `5019cf1` docs(spec): registra en develop el ticket 26 (solo alinea KAN-51)
- `934f88e` feat(vacantes): cerrar una vacante le da respuesta a todos sus candidatos
- `a00e679` docs(spec): registra KAN-50 con su PRD y marca RN-VAC-06

**Después de la revisión:** el commit de código y el de documentos de esta revisión.

**Estado de la revisión:** APROBADA CON OBSERVACIONES. **Después de las correcciones:** los dos problemas de
severidad media quedaron resueltos con su prueba; de los de severidad baja, los que cambian el
comportamiento se corrigieron y los demás quedan anotados (columna «Cómo quedó»).

## Resumen de la revisión

El cierre era atómico, no dejaba postulaciones pendientes y no respondía dos veces a nadie:

- **Orden de bloqueos:** cuenta → Empresa → Vacante → Postulaciones, en orden de id. Todos los demás que
  escriben (selección, decisiones, marcar vista, postular, editar, cancelar y reactivar, suspensión,
  desactivación, la cola de correos, la regla de 30 días y el trabajo de cierre) toman primero la misma
  Empresa, así que se forman en fila y luego releen el estado.
- **El trabajo de cierre refactorizado** hace lo mismo que antes, consulta por consulta, y sus 44 pruebas pasan
  sin cambios.
- **Nada más usaba** las acciones quitadas; `/api/v1` no tiene rutas de vacantes.
- Las pruebas de integración de dos cierres a la vez y de cierre contra selección fallarían con los botones
  anteriores.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | La empresa recibía «¡Tienes una nueva postulación!» de un candidato al que el cierre ya había respondido: el aviso de la cola, programado para el fin de la gracia, seguía pendiente y la cola solo lo descartaba si la postulación estaba CANCELADA. Por DEC-067 le pasaría a cada candidato en su gracia. | La cola tampoco anuncia una candidatura que ya es RECHAZADA (`outboxProcessor.ts`); también cubre el cupo cubierto y la empresa desactivada. Prueba unitaria y prueba de integración: postular → cerrar → procesar la cola → el aviso queda OMITIDO y la empresa no recibe nada. |
| 2 | Media | Cada candidato eran unas 7 consultas dentro de una transacción de 20 s: con muchos pendientes la vacante dejaría de poder cerrarse para siempre y el fallo no quedaba en el log. | El cierre escribe en bloque: unas 8 consultas sin importar cuántos candidatos haya (prueba con 300). Las filas se arman con las mismas funciones que usa el trabajo. Los errores inesperados se registran con `logger.error`. |
| 3 | Baja | Las bandejas de la campana se bloqueaban en orden de postulación, no de usuario: dos cierres con estudiantes en común podían cruzarse (se reintentan solos). | Una sola sentencia para todas las bandejas, en orden de usuario. |
| 4 | Baja | En una vacante cerrada con el botón anterior, una empresa no aprobada leía «Ciérrala…» sin tener el botón. Esas vacantes quedan fuera de la regla de 30 días. | El texto depende de si puede cerrar. No hay usuarios en producción; si quedara alguna vacante así, una empresa aprobada la cierra con «Cerrar vacante». |
| 5 | Baja | «Todos sus candidatos tienen respuesta» salía en cualquier vacante concluida, también por cupo cubierto con el trabajo pendiente. | El texto dice «Vacante cerrada: ya no recibe postulaciones ni se puede reabrir.» |
| 6 | Baja | `resolucionDeCierre` usaba los textos de cupo cubierto con una causa desconocida; el ticket 21 podría recibir textos equivocados. | `armarResolucionCierre` lanza un error con una causa que no conoce. Prueba. |
| 7 | Baja | La acción no validaba el `id` ni registraba errores (`services.md`). | Valida con zod antes de abrir la transacción y registra los errores inesperados. Prueba. |
| 8 | Baja | Faltaban pruebas de postular → cerrar y de que la vacante cerrada no recibe postulaciones. | Prueba de integración nueva (la del punto 1). El cierre contra cancelar, reactivar y desactivar queda cubierto por el orden de bloqueos revisado, sin prueba propia. |
| 9 | Baja | `02-empresa.md` (tabla «hoy»), `03-vacante.md` y `07-matriz-eventos.md` aún hablaban de «cerrar recepción» y de «igual que concluir». | Corregidos. |
| 10 | Baja | El modal usa `useState` en vez de `useTransition` y colores fijos; `puedeCerrarVacante` era `true` por omisión. | `puedeCerrarVacante` es `false` por omisión, con prueba. Lo demás viene del código anterior y se deja. |
| 11 | Baja | El correo al estudiante sale con la tarea diaria, no justo al cerrar. | Es del ticket 4; se avisa en el MR, junto con que una empresa en correcciones ya no puede cerrar (ticket 12). |
| 12 | Baja | Simplificaciones: la segunda lectura tras el bloqueo, la lista de estados pendientes en tres archivos, nombres sin verbo. | `armarResolucionCierre` y `armarMensajeCierre`. La segunda lectura se queda (defensiva y barata) y la lista repetida queda para otro cambio. |

## Verificación

- `npx vitest run`: 2168 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 77 en verde. Se reescribieron las de concurrencia del
  cierre y se quitaron las dos de «Cerrar recepción».
- `npx tsc --noEmit`: sin errores. `npm run lint`: 458 problemas, los mismos de `develop`. `npm run build`:
  compila.
- En Chrome, con `npm run dev` y una base temporal: la empresa ve «Pausar» y «Cerrar vacante» y la
  confirmación; al cerrar, la postulación de un estudiante en su gracia pasó al momento a «No seleccionada»
  con aviso y correo en la cola, sin `TrabajoCierre`; el estudiante la ve con el mensaje y la vacante salió
  del catálogo. (Esa prueba fue antes de pasar a escritura en bloque; la escritura en bloque se comprobó con
  las pruebas de integración contra PostgreSQL.)
