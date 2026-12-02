# Resumen de tareas · KAN-45 · Desactivar cuentas y cerrar sus sesiones

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin problemas nuevos frente a `develop`;
- `npm run build`.

## Primer MR

- [x] 1.0 Estado de la cuenta (DEC-014)
  - [x] 1.1 `enum EstadoCuenta` y columnas en `User`; migración con el paso de datos, probada en una base temporal
  - [x] 1.2 Revisiones con `estadoCuenta`: `requireUser`, `bloquearCuentaActor`, login (web y app),
        reactivar, registro y registros pendientes, código de verificación, tareas diarias, `/api/v1`
  - [x] 1.3 Transiciones: verificar → ACTIVA; baja → BAJA_SOLICITADA; reactivar baja → ACTIVA;
        admins y semillas → ACTIVA
- [x] 2.0 Corte de sesiones (RN-CTA-10, RN-CTA-17)
  - [x] 2.1 `sesionVersion` en el JWT; `getSession()` revisa estado y versión
  - [x] 2.2 Cambiar y restablecer la contraseña suben la versión (web y app)
  - [x] 2.3 `/login` y `/m/login` dicen por qué se cortó la sesión
- [x] 3.0 Desactivar y reactivar (RN-CTA-11)
  - [x] 3.1 `src/lib/cuentas/desactivacion.ts` con cascadas de estudiante y empresa
  - [x] 3.2 Causa `EMPRESA_DESACTIVADA` en el cierre por lotes, con el mensaje neutro
  - [x] 3.3 Correos de desactivación y reactivación, y aviso a la empresa de un seleccionado
- [x] 4.0 Panel de la escuela (RN-ADM-05, RN-ADM-09, DEC-045)
  - [x] 4.1 Permisos `admin.estudiantes.ver`, `admin.cuentas.desactivar` y `admin.cuentas.reactivar`
  - [x] 4.2 `/admin/estudiantes` (búsqueda paginada) y `/admin/estudiantes/[id]` (ficha)
  - [x] 4.3 Tarjeta «Estado de la cuenta» en la ficha del estudiante y de la empresa
- [x] 5.0 Pruebas
  - [x] 5.1 Unitarias con el ID de cada regla
  - [x] 5.2 Integración contra PostgreSQL (`desactivacion.integration.test.ts`)
  - [x] 5.3 Punta a punta con `next dev` y una base temporal
- [x] 6.0 Verificación y spec
  - [x] 6.1 `vitest` (UTC y `America/Cancun`), `tsc`, lint, build, `migrate status`
  - [x] 6.2 `01-cuentas.md`, `05-administracion.md`, `hallazgos.md`, `tickets.md` y `auth.md`
  - [x] 6.3 `review.md` (revisión independiente) y sus correcciones

## Segundo MR

- [x] 7.0 RN-GEN-05: una cuenta desactivada no se muestra en ninguna pantalla
  - [x] 7.1 Perfiles públicos de estudiante y empresa
  - [x] 7.2 Comunidad: publicaciones ocultas; comentarios como "Usuario no disponible"
  - [x] 7.3 Chat y notificaciones: "Usuario no disponible"
  - [x] 7.4 Testimonios
  - [x] 7.5 Vistas de candidatos de la empresa y de empresas del estudiante con historial
  - [x] 7.6 Acciones que interactúan con otra cuenta (seguir, conectar, invitar, comentar)
  - [x] 7.7 `src/lib/cuentas/visibilidad.ts`: un solo criterio (cuenta activa y, si es empresa, aprobada)
  - [x] 7.8 Vacantes, recomendaciones, landing y `/api/v1/postulaciones`
- [x] 8.0 Verificación del segundo MR: `vitest` (UTC y `America/Cancun`), `npm run test:integracion`,
  `tsc`, lint, build y revisión independiente (`review-mr2.md`, con sus correcciones)
