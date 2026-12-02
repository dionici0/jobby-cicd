# Revisión · KAN-35 · Matrícula y estatus académico del estudiante

**Rama:** `feat/kan-35-matricula-estatus`, encima de `feat/kan-34-baja-sin-borrar-historial`

**Commits revisados:**
- `116ef49` feat(cuentas): confirmar la matrícula, corregirla desde el panel y elegir el estatus académico
- `1ae3457` docs(spec): marca KAN-35 como hecho y registra DEC-082

**Estado de la revisión:** CAMBIOS SOLICITADOS. **Después de las correcciones:** los 11 puntos quedaron
atendidos. Dos decisiones quedan para el PM en la fila 10 de «Detalles por definir».

## Resumen de la revisión

Los seis puntos del ticket estaban hechos y el camino principal funcionaba:
- `INACTIVO` ya no aparece en el código, los seeds ni los scripts;
- la app móvil solo lee la matrícula y el estatus;
- Configuración ignora la matrícula aunque se meta en la petición;
- la corrección valida y bloquea, y el índice único protege la unicidad.

La revisión probó aparte el formulario del registro: con matrículas distintas no avanza, y pegar está
bloqueado.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | La bitácora conservaba la matrícula cuando se borraba una cuenta sin verificar: solo la limpiaba la baja programada. | `anonimizarBitacoraDeCuenta` / `anonimizarBitacoraDeEstudiante` (`src/lib/cuentas/bitacora.ts`) se llaman en los tres borrados: la baja, la limpieza de los 7 días y el registro vencido que se libera. La prueba de integración cubre los dos nuevos y falla sin la corrección (se comprobó). Si se puede corregir la matrícula de un registro sin verificar queda para el PM. |
| 2 | Baja | Una corrección y una baja a la vez podían dejar la matrícula en la bitácora (no bloqueaba la cuenta del estudiante). | La corrección bloquea primero la fila `User` del estudiante, como el borrado, y rechaza una cuenta dada de baja. |
| 3 | Baja | Un registro pendiente con el código vencido impedía la corrección con un mensaje que no lo explicaba. | Mensaje propio: «Esa matrícula la tiene un registro sin verificar. Se libera cuando venza su código o a los 7 días.». Si se libera al momento queda para el PM. |
| 4 | Baja | La migración no se aplicaba como una unidad ni se podía repetir. | Todo el archivo va en un solo `BEGIN … COMMIT`, sin el `BEGIN`/`COMMIT` interno, y el `UPDATE` compara como texto. Se volvió a aplicar desde cero en la base de prueba. |
| 5 | Baja | `BitacoraAdmin` no distinguía quién hizo la acción ni a qué tabla apunta `objetivoId`. | Campo `actorTipo` (ADMIN, SISTEMA o EMPRESA); el historial distingue «Sistema» de un admin ya borrado. El esquema y `bitacora.ts` dicen qué id usa cada `objetivoTipo` y que el motivo no debe llevar datos personales. |
| 6 | Baja | El correo de la corrección no dejaba rastro si fallaba. | Se pone en la cola `OutboxEvento` dentro de la transacción, como la desactivación. |
| 7 | Baja | La ficha mostraba «Corregir matrícula» sin revisar el permiso. | La página calcula `puedeCorregir` con `puedeAcceder` y el componente oculta el botón. |
| 8 | Baja | La confirmación se podía llenar arrastrando texto, y el borrador la guardaba. | `onDrop` cancelado y `matriculaConfirmacion` excluida del borrador, con su prueba. |
| 9 | Baja | Faltaban pruebas y algunas eran débiles. | Prueba del paso 2 del registro (`registroEstudiante.test.tsx`), unitaria del `P2002`, del componente `CorregirMatriculaAdmin`, mensajes exactos en la integración, la fecha de la bitácora, el registro pendiente, la cuenta en baja y la limpieza en los otros borrados. |
| 10 | Baja | `docs/spec` no coincidía. | `05-administracion.md` (tabla y RN-ADM-07), la sección 1.1 y RN-CTA-20 de `01-cuentas.md`, y la fila 10. `LINEA_BASE_UX.md` y `ANALISIS_FLUJO_POSTULACION_CHAT_VACANTES.md` son documentos históricos y no se tocaron. |
| 11 | Baja | Colores fijos, controles sueltos y constantes repetidas en el componente; «1°» contra «1º». | El componente usa tokens (`bg-card`, `border-border`, `text-muted-foreground`), `Input` y `Label`, y toma `MATRICULA_REGEX` y `MAX_CARACTERES_MOTIVO_MATRICULA` de `esquemas.ts`. Configuración usa «1º». |
