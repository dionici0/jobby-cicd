# Resumen de tareas · KAN-40 · Crear, editar y eliminar vacantes con sus límites

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin errores nuevos (línea base de `develop`);
- al final, `npx tsc --noEmit`, `npm run build` y `npm run test:integracion`.

## Tasks

- [x] 1.0 Reglas compartidas
  - [x] 1.1 `vacanteFechaLimite.ts`: de mañana a 90 días (RN-VAC-11)
  - [x] 1.2 `vacanteCondiciones.ts`: condiciones y postulantes (RN-VAC-09)
  - [x] 1.3 `vacanteEliminacion.ts`: estado e historial en una tanda (RN-VAC-08)
  - [x] 1.4 Pruebas
- [x] 2.0 Acciones del servidor
  - [x] 2.1 Empresa aprobada en editar y eliminar, mensaje común (RN-VAC-01)
  - [x] 2.2 Editar con condiciones fijas y sin la excepción de la fecha (RN-VAC-09, RN-VAC-11)
  - [x] 2.3 Eliminar con la revisión compartida (RN-VAC-08)
  - [x] 2.4 Pruebas, también de postular a vacantes que no reciben (RN-VAC-02)
- [x] 3.0 Pantallas de la empresa
  - [x] 3.1 DTO con `postulantes` y `eliminable`; la página calcula `eliminable`
  - [x] 3.2 Formulario: rango de fechas, aviso y condiciones bloqueadas
  - [x] 3.3 Extender: rango de fechas
  - [x] 3.4 Lista y detalle: acciones solo para empresa aprobada; «Eliminar» con `eliminable`; el texto de una vencida no invita a extender sin permiso
  - [x] 3.5 Pruebas de componentes
- [x] 4.0 Buscadores: `noindex` en `/vacantes` y `/tv`, con prueba (RN-VAC-03)
- [x] 5.0 Integración con PostgreSQL (RN-VAC-01, 02, 08, 09)
- [x] 6.0 Verificación y spec
  - [x] 6.1 `npx vitest run`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:integracion`
  - [x] 6.2 Revisión en `npm run dev` con una base temporal
  - [x] 6.3 `03-vacante.md`, `hallazgos.md` (HZ-42, HZ-88), `decisiones.md`, `tickets.md`
  - [x] 6.4 Revisión independiente y `review.md`
- [x] 7.0 Cambios de la revisión
  - [x] 7.1 Reactivar una cancelada exige que las condiciones coincidan con su copia (RN-VAC-09, RN-POS-16)
  - [x] 7.2 El formulario no valida las condiciones bloqueadas (vacantes antiguas o del seed)
  - [x] 7.3 La revisión de «Eliminar» usa `EXISTS` y no corre para empresas no aprobadas
  - [x] 7.4 Spec y techspec corregidos

## Execution Order

- step 1: [1]
- step 2: [2, 3, 4]
- step 3: [5, 6]
- step 4: [7]
