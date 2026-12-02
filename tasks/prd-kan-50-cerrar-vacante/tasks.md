# Resumen de tareas · KAN-50 · Cerrar una vacante le da respuesta a todos sus candidatos

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin errores nuevos (línea base de `develop`);
- al final, `npx tsc --noEmit`, `npm run build` y `npm run test:integracion`.

## Tasks

- [x] 1.0 Respuesta compartida
  - [x] 1.1 `src/lib/postulaciones/cierreVacante.ts`: causas, textos, una candidatura y todas las pendientes
  - [x] 1.2 El trabajo de cierre la usa sin cambiar lo que hace
  - [x] 1.3 Pruebas
- [x] 2.0 «Cerrar vacante» (RN-VAC-06, DEC-033, DEC-067)
  - [x] 2.1 `cerrarVacanteAction` responde en la misma transacción; se quitan la anterior y `concluirSeleccionVacanteAction`
  - [x] 2.2 Pruebas de la acción
- [x] 3.0 Pantalla de la empresa
  - [x] 3.1 Sin «Cerrar recepción»; «Cerrar vacante» con confirmación; `puedeCerrarVacante`
  - [x] 3.2 Pruebas del modal
- [x] 4.0 Integración con PostgreSQL
  - [x] 4.1 Pruebas de concurrencia del cierre reescritas; se quitan las de «Cerrar recepción»
- [x] 5.0 Verificación y spec
  - [x] 5.1 `npx vitest run`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:integracion`
  - [x] 5.2 Revisión en `npm run dev` con una base temporal
  - [x] 5.3 `03-vacante.md`, `04-postulacion.md`, `02-empresa.md`, `06-notificaciones.md`, `07-matriz-eventos.md`, `00-glosario.md`, `hallazgos.md`, `tickets.md`
  - [x] 5.4 Revisión independiente y `review.md`
- [x] 6.0 Cambios de la revisión
  - [x] 6.1 Cierre en bloque con las mismas filas que el trabajo; `logger.error` y validación del `id`
  - [x] 6.2 La cola no anuncia como nueva una candidatura que ya es RECHAZADA, con prueba de integración
  - [x] 6.3 Causa desconocida = error; `puedeCerrarVacante` en `false` por omisión; textos del modal
  - [x] 6.4 Spec: `02-empresa.md`, `03-vacante.md`, `06-notificaciones.md`, `07-matriz-eventos.md`

## Execution Order

- step 1: [1]
- step 2: [2, 3]
- step 3: [4, 5]
