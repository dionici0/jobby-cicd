# Resumen de tareas · KAN-38 · Editar el perfil de una empresa aprobada, su correo y su constancia fiscal

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin errores nuevos (línea base de `develop`);
- al final, `npx tsc --noEmit`, `npm run build` y `npm run test:integracion`.

## Tasks

- [x] 1.0 Edición de la aprobada (RN-EMP-11, DEC-017, DEC-070)
  - [x] 1.1 `empresaEditaPerfilPublico` y `exigePerfilPublicoCompleto`
  - [x] 1.2 Acciones del perfil: aprobada, mínimos y `guardarTelefonoEmpresa`
  - [x] 1.3 Pantallas: layout, pasos 1, 2 y 3, perfil, encabezado, textos de inicio
  - [x] 1.4 Pruebas
- [x] 2.0 Cambio de correo por la empresa (RN-EMP-16, DEC-018)
  - [x] 2.1 Migración `kan38_cambio_correo` y relación en `User`
  - [x] 2.2 `cambioCorreo.ts`: solicitar, reenviar, cancelar, confirmar y `aplicarCambioCorreo`
  - [x] 2.3 Acciones de `cuentaEmpresa.ts` y página `/empresa/cuenta` con su enlace
  - [x] 2.4 Pruebas
- [x] 3.0 Cambios por el admin (DEC-045)
  - [x] 3.1 Permisos `admin.empresas.correo.cambiar` y `admin.empresas.nombre.cambiar`
  - [x] 3.2 `cambiarCorreoPorAdmin`, enlace para crear la contraseña y `cambiarNombreComercial`
  - [x] 3.3 Acciones del admin y `CuentaEmpresaAdmin` en la ficha
  - [x] 3.4 Pruebas
- [x] 4.0 CSF e historial (RN-EMP-12, DEC-021, DEC-050)
  - [x] 4.1 Bitácora en la descarga y la revisión
  - [x] 4.2 Trabajos diarios `constanciasSinEnviar` y `cambiosCorreoVencidos`
  - [x] 4.3 `historialEmpresa` y `HistorialEmpresaAdmin`
  - [x] 4.4 Pruebas
- [x] 5.0 Integración con PostgreSQL
- [x] 6.0 Spec: RN-EMP-11, RN-EMP-12, RN-EMP-16, HZ-52, HZ-53, tickets (fila 13 y el 28)

## Execution Order

1.0 → 2.0 → 3.0 → 4.0 → 5.0 → 6.0.
