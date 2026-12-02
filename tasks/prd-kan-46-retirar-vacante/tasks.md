# Resumen de tareas · KAN-46 · La escuela ve todas las vacantes y puede retirar una

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin errores nuevos (línea base de `develop`);
- al final, `npx tsc --noEmit`, `npm run build` y `npm run test:integracion`.

## Tasks

- [x] 1.0 Retiro (RN-VAC-12, DEC-067)
  - [x] 1.1 Permisos `admin.vacantes.ver` y `admin.vacantes.retirar`
  - [x] 1.2 Causa `RETIRADA_ESCUELA` y sus textos en `cierreVacante.ts`
  - [x] 1.3 `vacanteRetiro.ts` y `retirarVacanteAction`, con pruebas
- [x] 2.0 Lista de vacantes del panel (RN-ADM-06)
  - [x] 2.1 `vacantesAdmin.ts` (filtros) y `/admin/vacantes`
  - [x] 2.2 Tabla y confirmación «Retirar vacante»
  - [x] 2.3 Tarjeta del Dashboard y menú
  - [x] 2.4 Sección «Vacantes» de la ficha de la empresa
  - [x] 2.5 Pruebas
- [x] 3.0 Lo que ve la empresa: el detalle con el motivo, con pruebas
- [x] 4.0 Integración con PostgreSQL: retiro, concurrencia con «Cerrar vacante» y vacante concluida
- [x] 5.0 Spec: RN-ADM-06, RN-VAC-12, HZ-44, tickets

## Execution Order

1.0 → 2.0 → 3.0 → 4.0 → 5.0.
