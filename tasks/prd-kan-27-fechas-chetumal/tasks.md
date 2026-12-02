# Resumen de tareas de implementación · KAN-27 · Todas las fechas en hora de Chetumal

Cada tarea termina con `npm run lint` sin errores nuevos (base: 462 problemas, 264 errores, 198
advertencias) y con la suite en `TZ=UTC` y en `TZ=America/Cancun`. `npm run build` se corre al final.

## Tareas

- [x] 1.0 Módulo de fechas (`src/lib/fechasChetumal.ts`)
  - [x] 1.1 `mananaEnChetumal`, `anioEnChetumal`, `finDelDiaEnChetumal`, `esFechaCalendario`
  - [x] 1.2 `fechaLimiteVigente` y `corteFechaLimiteVigente` (RN-VAC-04)
  - [x] 1.3 `formatearFechaCalendario` con formato, `formatearFechaGuardada`, `formatearInstante`
  - [x] 1.4 `fechaGuardadaComoCalendario` acepta `Date | string | number`
  - [x] 1.5 Pruebas RN-GEN-04 y RN-VAC-04 con reloj fijo (19:00 del día anterior, 23:59, 00:00 y 20:00;
        00:00Z y 05:00Z; calendario frente a instante)
- [x] 2.0 Una sola regla de fecha límite
  - [x] 2.1 `vacanteEstatus.ts`: usa el módulo; agrega `filtroFechaLimiteVigente`; quita `inicioDeHoyLocal`
  - [x] 2.2 Filtros de catálogo, inicio, `GET /api/vacantes`, perfil público, TV e indicadores
  - [x] 2.3 `actions/intentPostulacion.ts`, `actions/vacantes.ts` (reactivar), `cascadasCuenta.ts`
  - [x] 2.4 `vacanteEstatus.server.ts` con el corte de Chetumal
  - [x] 2.5 `PostularButton` con `recibePostulaciones` y el perfil público que lo calcula
  - [x] 2.6 Pruebas: `vacanteEstatus`, intención, postular, vencimiento al abrir, botón
- [x] 3.0 "Como mínimo mañana" y cómo se guarda la fecha límite
  - [x] 3.1 `vacanteFechaLimite.ts` sobre el módulo; `fechaLimiteParaGuardar` (00:00Z)
  - [x] 3.2 `vacanteForm.ts`: `fechaLimiteParaFormulario`
  - [x] 3.3 `actions/vacantes.ts`: guardar y leer con el módulo
  - [x] 3.4 Aviso "Recibe postulaciones hasta el …, 23:59 (hora de Chetumal)" en `FormularioVacante`,
        `ExtenderVacanteModal` y el detalle del estudiante
  - [x] 3.5 Pruebas: mínimo mañana a las 20:00, guardado a las 00:00Z, texto del aviso
- [x] 4.0 Fechas en pantallas y correos
  - [x] 4.1 Fechas de calendario (inventario C)
  - [x] 4.2 Instantes en servidor y correos (inventario D: acciones y `lib`)
  - [x] 4.3 Instantes en componentes de cliente (inventario D)
  - [x] 4.4 "Hoy" y año (inventario E)
  - [x] 4.5 Pruebas: `configuracionEstudiante` y una búsqueda sin formatos sin zona en `src`
- [x] 5.0 Spec, hallazgos y cierre
  - [x] 5.1 RN-GEN-04 ✅ y RN-VAC-04 ✅ con la precisión de 2026-11-03; precisión en DEC-061
  - [x] 5.2 "Cómo funciona hoy" en `03-vacante.md` y `08-transversal.md`
  - [x] 5.3 HZ-12 resuelto (tabla y detalle)
  - [x] 5.4 Suite dos veces, lint, build; `review.md`

## Execution Order

- step 1: [1]
- step 2: [2, 3]
- step 3: [4]
- step 4: [5]
