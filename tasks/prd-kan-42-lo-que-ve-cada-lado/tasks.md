# Resumen de tareas · KAN-42 · Lo que ve cada lado de una postulación

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin errores nuevos (línea base de `develop`);
- al final, `npx tsc --noEmit`, `npm run build` y `npm run test:integracion`.

## Tasks

- [x] 1.0 Base
  - [x] 1.1 `ArchivoCV`, `AutorMensaje` y las referencias, con la migración `kan42_cv_una_sola_vez` (mueve los datos) y `prisma generate`
  - [x] 1.2 `archivoCV.ts` y `accesoPostulacion.ts`, con pruebas
- [x] 2.0 El CV se guarda una sola vez (RN-POS-05, DEC-042)
  - [x] 2.1 Subir, generar y borrar el CV del perfil; el Magic Resume se valida (HZ-81)
  - [x] 2.2 Postular guarda o reutiliza el archivo y borra el que queda sin uso
  - [x] 2.3 Lecturas: perfil, paso 3, `perfilEstudiante.ts`, perfil público de empresa, `/p`, `/api/v1/cv`, limpieza de cuentas
  - [x] 2.4 Pruebas
- [x] 3.0 Direcciones del CV con permiso (RN-POS-05)
  - [x] 3.1 `/api/cv/postulacion/[id]` y `/api/cv/perfil`
  - [x] 3.2 Expediente con `accesoPostulacion` y la dirección
  - [x] 3.3 Pruebas
- [x] 4.0 Listas sin datos de más (RN-POS-05, RN-POS-12)
  - [x] 4.1 «Candidatos»: resumen de la copia en el servidor
  - [x] 4.2 «Mis postulaciones»: objeto de tarjeta; «Ver mi envío» con la dirección
  - [x] 4.3 Pruebas
- [x] 5.0 Pestañas de «Mis postulaciones» (RN-POS-14), con pruebas
- [x] 6.0 Quién escribió cada mensaje (HZ-67)
  - [x] 6.1 `autorMensaje` en cada evento
  - [x] 6.2 La tarjeta con «Mensaje de la empresa» o «Aviso de Joby»
  - [x] 6.3 Pruebas
- [x] 7.0 Aviso del modal de postular (HZ-103)
- [x] 8.0 Integración con PostgreSQL: almacenamiento, migración, concurrencia y limpieza de cuentas

## Execution Order

1.0 → 2.0 → 3.0 → 4.0 → 5.0 → 6.0 → 7.0 → 8.0. La 4.0 y la 6.0 tocan la tarjeta: van seguidas.
