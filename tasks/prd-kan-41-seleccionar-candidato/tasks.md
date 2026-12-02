# Resumen de tareas · KAN-41 · Seleccionar a un candidato: sin reservas, sin chat y sin experiencias automáticas

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin errores nuevos (línea base de `develop`);
- al final, `npx tsc --noEmit`, `npm run build` y `npm run test:integracion`.

## Tasks

- [x] 1.0 Base y reglas compartidas
  - [x] 1.1 `Estudiante.telefono` con la migración `kan41_telefono_estudiante` y `prisma generate`
  - [x] 1.2 `telefonoContacto.ts`, `textosDecision.ts` y `contactoSeleccionado.ts`, con pruebas
- [x] 2.0 Seleccionar y decidir (RN-POS-08, 09, 11, 13)
  - [x] 2.1 `seleccionarCandidatoService` sin cupo, reserva, chat ni comunidad
  - [x] 2.2 `cambiarEstatusPostulacionAction`: mensaje opcional, predeterminados y sin nombres internos
  - [x] 2.3 Modal de decisión; la barra del expediente y la tabla de candidatos con etiquetas
  - [x] 2.4 Pruebas
- [x] 3.0 Dejar de usar las plazas (DEC-024, DEC-025, RN-VAC-10)
  - [x] 3.1 Vacantes: formulario, acciones, DTO, detalle, inicio y API sin `numPosiciones`
  - [x] 3.2 Sin confirmar, declinar ni vencer reservas; la baja no libera plazas
  - [x] 3.3 «Mis postulaciones» sin reserva
  - [x] 3.4 Pruebas
- [x] 4.0 Sin experiencias automáticas (DEC-065), con pruebas
- [x] 5.0 Contacto (RN-POS-15)
  - [x] 5.1 Teléfono en el paso 1 del perfil, validado en el servidor
  - [x] 5.2 Expediente: correo y teléfono del seleccionado, sin matrícula
  - [x] 5.3 Aviso en el modal de postular
  - [x] 5.4 Pruebas
- [x] 6.0 Integración con PostgreSQL: pruebas nuevas y retiro de las del flujo de reservas
- [x] 7.0 Verificación y spec
  - [x] 7.1 `npx vitest run`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:integracion`
  - [x] 7.2 Revisión en `npm run dev` con una base temporal
  - [x] 7.3 `04-postulacion.md`, `03-vacante.md`, `06-notificaciones.md`, `07-matriz-eventos.md`, `01-cuentas.md`, `hallazgos.md`, `decisiones.md`, `tickets.md`
  - [x] 7.4 Revisión independiente y `review.md`
- [x] 8.0 Cambios de la revisión
  - [x] 8.1 El contacto solo lo ve una empresa aprobada (DEC-026)
  - [x] 8.2 Textos de los paneles de experiencias sin la promesa automática
  - [x] 8.3 Avisos de decisión con la vacante; la baja y la desactivación sin leer plazas; «Mi Perfil» solo lee
  - [x] 8.4 Mensaje y teléfono que no son texto se rechazan
  - [x] 8.5 HZ-103, DEC-024, techspec y tickets

## Execution Order

- step 1: [1]
- step 2: [2, 3, 4, 5]
- step 3: [6, 7]
- step 4: [8]
