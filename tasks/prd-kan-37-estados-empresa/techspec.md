# Techspec · KAN-37 · Qué puede hacer una empresa según su estado

PRD: `prd.md`.

## Base de datos (`kan37_suspension_empresa`)

```prisma
model Empresa {
  // RN-EMP-09 (DEC-026): desde cuándo está suspendida; a los 30 días de Chetumal se cierran sus postulaciones
  suspendidaAt DateTime?
}
```

La migración, en un solo `BEGIN … COMMIT`:

- agrega la columna y pone `suspendidaAt = NOW() AT TIME ZONE 'UTC'` en las que ya están SUSPENDIDA (la columna no
  tiene zona y Prisma la lee como UTC);
- pausa las vacantes que seguían abiertas en empresas no aprobadas (HZ-29, revisión).

## `src/lib/empresas/permisosEmpresa.ts` (sin dependencias)

- **`permisosEmpresa({ estatus_verificacion, primeraAprobacionAt })`** devuelve:
  `{ gestionarVacantes, verCandidatos, avanzarCandidatos, cerrarVacante, seleccionar, interactuarEnComunidad }`.
  - **`yaAprobada`:** APROBADA, o `primeraAprobacionAt` con valor.
  - **`gestionarVacantes`** y **`seleccionar`:** APROBADA.
  - **`verCandidatos`:** APROBADA, o REQUIERE_CAMBIOS o PENDIENTE con `yaAprobada`.
  - **`avanzarCandidatos`** («Vista», «En revisión», rechazar) y **`cerrarVacante`:** APROBADA, o REQUIERE_CAMBIOS con
    `yaAprobada`.
  - **`interactuarEnComunidad`:** todo menos SUSPENDIDA.
- **`motivoSinPermiso(empresa, accion)`:** el error del servidor para cada caso (provisional).
- **`avisoEstadoEmpresa({ estatusEmpresa, cuentaActiva, estatusPostulacion })`:** el aviso neutro de RN-EMP-17, o
  `null`. Solo si la postulación está en proceso y la cuenta de la empresa sigue activa (la desactivación manda).
- **`avisoVacantesEmpresa(empresa, ahora)`:** título y texto del aviso de «Mis Vacantes» según el estado
  (provisional); en la suspendida usa `plazoSuspension`.
- **`DIAS_CIERRE_SUSPENSION = 30`** y **`plazoSuspension(suspendidaAt, ahora)`:** el texto del plazo según el día.

## Acciones

- **`postulaciones.ts`:**
  - `marcarPostulacionVistaAction` exige `avanzarCandidatos`;
  - `cambiarEstatusPostulacionAction` exige `avanzarCandidatos` (y `seleccionar` para ACEPTADA).

  Se revisa antes y dentro de la transacción, con la empresa bloqueada.
- **`seleccionarCandidato.ts`:** exige `seleccionar`.
- **`vacantes.ts`:** `cerrarVacanteAction` exige `cerrarVacante`. Lo demás sigue exigiendo empresa aprobada.
- **`accesoPostulacion.ts`:** `lectorDePostulacion` devuelve `null` a una empresa sin `verCandidatos`. Así el
  expediente y la dirección del CV dan 404.
- **`contactoSeleccionado.ts`:** el contacto del seleccionado lo ve la empresa con `verCandidatos`. Ya lo
  seleccionó y lo contacta fuera de Joby.
- **Comunidad:** `crearComentarioAction` y `establecerReaccionAction` (al dar «me gusta») exigen
  `interactuarEnComunidad`. Quitar un «me gusta» sigue permitido.

## `src/actions/adminEmpresas.ts`

- **`pausarVacantesAbiertas(tx, empresaId)`:** se extrae de `suspenderEmpresa`. Lo usan `suspenderEmpresa` y
  `enviarCambioDesdeAprobada`.
- **`suspenderEmpresa`** guarda `suspendidaAt`.
- **`reactivarEmpresa`** limpia `suspendidaAt`.
- **`accionesAdminEmpresa().rechazar`:** PENDIENTE y `primeraAprobacionAt` nulo (DEC-084). El error para una que ya
  fue aprobada dice qué hacer.

## Tarea diaria

- **`src/lib/tareaDiaria/suspensionesVencidas.ts`, `cerrarVacantesDeSuspendidas`** (PM, 2026-11-19: al día 30 también
  se cierran las vacantes):
  - **Lotes:** vacantes sin concluir de empresas SUSPENDIDA con `suspendidaAt < inicioDelDiaEnChetumal(hoy - 29)`.
  - **Cada una, en su transacción:**
    - `bloquearVacante` (Empresa → Vacante);
    - vuelve a revisar el estado, la fecha y que no esté concluida;
    - la deja CERRADA y concluida con la causa `EMPRESA_SUSPENDIDA`;
    - `responderPendientesAlCerrar`, como el retiro por la escuela.
  - **Clave del correo:** `rechazo-empresa-suspendida:<id>:<versión>`.
  - **Orden:** va antes de `recordatoriosSinRespuesta`.
- **`cierreVacante.ts`:**
  - `armarResolucionCierre` acepta la causa de la suspensión, con los textos de la desactivación;
  - el evento lo firma la escuela.
- **`candidatosSinRespuesta.ts`:** el recordatorio se omite si la empresa está suspendida.
- **`outboxProcessor.ts`:** el aviso de postulación nueva se omite si la empresa no puede ver a sus candidatos
  (revisión).

## Pantallas

- **Candidatos (`candidatos/[vacanteHashId]/page.tsx`):**
  - sin `verCandidatos`, un aviso en lugar de la tabla;
  - la tabla recibe `puedeDecidir` (`avanzarCandidatos`) y `puedeSeleccionar`.
- **`TablaCandidatosClient`, `ExpedienteDecisionBar` y `ModalCambiarEstatusCandidato`** reciben `puedeSeleccionar`.
  Sin él, el modal no ofrece «Seleccionar».
- **Expediente:** la barra de decisión sale con `avanzarCandidatos`, que también decide si se registra «Vista».
- **«Mis Vacantes»:**
  - el aviso sale de `avisoVacantesEmpresa`;
  - «Cerrar vacante» con `cerrarVacante`;
  - el enlace a candidatos con `verCandidatos`.
- **Panel de la empresa:**
  - **suspendida:** «Tu cuenta está suspendida», qué implica y la fecha del cierre;
  - **rechazada:** enlace a `/centro-de-ayuda`.
- **Estudiante:**
  - `aTarjetaPostulacion` y `GET /api/v1/postulaciones` agregan `avisoEmpresa`;
  - la tarjeta lo muestra.
- **Admin:**
  - el Dashboard («Sin ver candidatos; vacantes pausadas»);
  - los modales de suspender, pedir cambios y levantar la suspensión;
  - en revisión, si ya fue aprobada, una nota de por qué no hay «Rechazar».

## Pruebas

- **Unitarias:**
  - `permisosEmpresa` y los avisos;
  - acciones de candidatos y de cierre por estado;
  - acceso al expediente;
  - comunidad;
  - acciones del admin (pausa, fecha, rechazo);
  - la tarea diaria;
  - las pantallas (tabla, modal, barra, «Mis Vacantes», panel, tarjeta).
- **Integración con PostgreSQL:**
  - pedir cambios pausa las vacantes;
  - cierre a los 30 días: sí el día 30, no el 29, y no si se levantó;
  - la empresa en correcciones rechaza y cierra, pero no selecciona.
