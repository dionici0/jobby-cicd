# Revisión · KAN-27 · Todas las fechas en hora de Chetumal

Rama `feat/kan-27-fechas-chetumal`, desde `origin/develop` @ `9fd1523`.

## Qué se hizo

- **Un solo módulo de fechas** (`src/lib/fechasChetumal.ts`, `America/Cancun`). Ya tenía lo de KAN-28 y
  ahora también da:
  - mañana y el año en Chetumal, y el fin del día de una fecha (23:59:59.999);
  - la validación de "AAAA-MM-DD";
  - la regla de RN-VAC-04 (`fechaLimiteVigente`) y su corte para Prisma (`corteFechaLimiteVigente`);
  - el formato de fechas de calendario (`formatearFechaGuardada`) y de instantes (`formatearInstante`).
- **Una regla de fecha límite.** El catálogo, el inicio del estudiante, `GET /api/vacantes`, el perfil
  público, la pantalla TV y los indicadores públicos filtran con `filtroFechaLimiteVigente()`. La
  intención de postular, la acción de postular, reactivar, la cascada de cuentas y el vencimiento al
  abrir `/empresa/vacantes` usan la regla del módulo. La tarea diaria (KAN-28) no cambió y usa el mismo
  corte.
- **Botón "Postular".** Recibe `recibePostulaciones`, que el perfil público calcula con
  `esVisibleParaEstudiantes`, la misma comprobación que la acción. Si es falso, el botón dice "Esta
  vacante ya no recibe postulaciones" y no abre el formulario ni el inicio de sesión.
- **"Como mínimo mañana"** es la fecha de mañana en Chetumal, en el formulario, en "Extender
  convocatoria" y en el servidor.
- **Cómo se guarda la fecha límite:** sin migración. Se escribe a las 00:00:00.000Z de la fecha elegida
  y se lee con los getters UTC, así que las filas con 00:00Z y con 05:00Z se leen como la misma fecha.
  El formulario de edición ya no muestra la fecha un día antes en el navegador.
- **Aviso de la hora oficial:** "Recibe postulaciones hasta el 10 de noviembre, 23:59 (hora de
  Chetumal)". Aparece en el formulario de vacante (crear y editar), en "Extender convocatoria" y en el
  detalle de la vacante que ve el estudiante.
- **Pantallas y correos:**
  - 18 formatos de fechas de calendario y 4 lecturas de inputs pasan por el módulo (antes, con el
    navegador en UTC−5, el 1 de septiembre se mostraba como agosto);
  - 39 formatos de instantes salen en hora de Chetumal, incluidos los correos de eliminación de cuenta
    y de reserva de plaza;
  - "hoy" y el año en curso (10 usos) también salen de Chetumal.
- **Spec:**
  - RN-GEN-04 ✅ y RN-VAC-04 ✅, con la precisión del 2026-11-03, que también se agregó a DEC-061;
  - se actualizó "cómo funciona hoy" en `03-vacante.md` y `08-transversal.md`, y la definición de
    `VENCIDA` en `00-glosario.md`;
  - HZ-12 está resuelto: "KAN-27 ✅" en la tabla y una línea "Resuelto" en su detalle;
  - `tickets.md` no se tocó.

### Usos de fechas encontrados y arreglados (inventario completo en `techspec.md`)

| Categoría | Arreglados | Nota |
|---|---|---|
| Regla de la fecha límite | 12 directos + 7 que la heredan | 6 filtros de consulta, intención, reactivar, cascada, vencimiento al abrir, botón; postular (×3), `api/vacantes/[id]` y `esEditableCompleta` (×3) heredan la regla |
| Mínimo mañana y almacenamiento | 11 + 3 avisos | `vacanteFechaLimite` (4), `vacanteForm` (1), `actions/vacantes` (2), formulario (2), extender (2) |
| Fechas de calendario mostradas | 22 | 18 formatos + 4 inputs |
| Instantes mostrados | 39 | 7 en servidor y correos (acciones, `lib` y páginas de servidor), 32 en componentes de cliente |
| "Hoy" y año | 10 | modales de perfil, importar CV, educación, pies de correo y portada |
| **Total** | **94 directos** | Revisados y fuera de alcance: 6 (sección F del techspec) |

## Evidencia de verificación

| Comando | Resultado |
|---|---|
| `TZ=UTC npx vitest run` (base en `develop`) | 81 archivos pasan, 1 omitido; 1383 pruebas pasan, 45 omitidas |
| `TZ=UTC npx vitest run` | 83 archivos pasan, 1 omitido; **1451 pruebas pasan, 45 omitidas** |
| `TZ=America/Cancun npx vitest run` | 83 archivos pasan, 1 omitido; **1451 pruebas pasan, 45 omitidas** |
| `npm run lint` (base) | `✖ 462 problems (264 errors, 198 warnings)` |
| `npm run lint` | `✖ 462 problems (264 errors, 198 warnings)`; comparado por archivo y regla, sin diferencias (solo se corrió una línea en `PostulacionCard.tsx`) |
| `npx tsc --noEmit -p .` | sin errores |
| `RESEND_API_KEY=re_dummy_local node run-with-env.mjs <.env> npm run build` | sale con 0; `✓ Compiled successfully`, `Running TypeScript`, 36/36 páginas |
| `grep -rnE "toLocaleDateString\|toLocaleTimeString\|toLocaleString\(\|getTimezoneOffset" src` | solo quedan `toLocaleString()` de sueldos (números) |
| `grep -rnE "setHours\|getDate\(\)\|getFullYear\(" src` | solo `api/perfil/importar-ia/route.ts:65-66`, dentro de código comentado |

Las pruebas de KAN-28 (`src/lib/tareaDiaria/*`) pasan sin cambios en las dos zonas. Hay 68 pruebas nuevas;
70 nombres llevan "RN-GEN-04" o "RN-VAC-04". Los relojes que fijan son:

- 19:00 de Chetumal del día anterior (`2026-11-10T00:00Z`);
- 23:59 (`2026-11-11T04:59Z`) y 23:59:59.999 del día límite;
- 00:00 del día siguiente (`2026-11-11T05:00Z`);
- 20:00 de Chetumal para "mínimo mañana" (`2026-11-04T01:00Z`).

Cada momento se prueba con la fecha guardada a las 00:00Z y a las 05:00Z.

## Desviaciones

- **El botón usa la comprobación completa de la acción**, no solo la fecha. También se desactiva si la
  vacante está pausada o cerrada, o si la empresa no está aprobada. Antes el perfil público mostraba
  "Postular" en esos casos y la acción lo rechazaba después.
- **Cambian algunos textos.** El catálogo de formatos (`larga`, `corta`, `numerica`, `diaMes`,
  `mesAnio`, `hora`…) unifica:
  - el día "03" pasa a "3";
  - las horas pasan a 24 horas (antes, "02:05 p.m." según el navegador);
  - las páginas que formateaban con el idioma del servidor (`undefined`, `[]`; inglés en Vercel) pasan
    a español de México;
  - el CV en PDF pasa de `es-ES` ("sept") a `es-MX` ("sep").
- **El aviso no lleva año**, como el ejemplo del PM. También se agregó a "Extender convocatoria", que
  fija la fecha límite igual que el formulario.
- **Modales de experiencia y proyecto:** "no puede ser en el futuro" ahora compara la fecha elegida con
  hoy en Chetumal. Se agregó "Selecciona una fecha válida" para un texto mal formado.
- **Cambios de nombre:**
  - `fechaLimiteVigente` pasó de `vacanteEstatus.ts` al módulo y se quitó `inicioDeHoyLocal`;
  - `formatFechaToLocalString` ahora es `fechaLimiteParaFormulario`;
  - `parseFechaLimiteVacanteToLocalDate` ahora es `fechaLimiteParaGuardar`;
  - `esFechaCalendarioReal` ahora es `esFechaCalendario`, en el módulo.
- **Pruebas de caracterización:** las que fijaban la hora local (`new Date(2026, 5, 15)`) se reescribieron
  con instantes UTC para que no dependan de `TZ`.
- **No se usó base de datos.** No hubo cambio de esquema y las pruebas simulan Prisma, así que no se creó
  una base temporal.
- **No se hizo una prueba manual** en el navegador con `TZ=UTC npm run dev`.

## Preguntas abiertas para el PM

1. **El aviso de la hora oficial:** ¿se confirma el texto "Recibe postulaciones hasta el 10 de noviembre,
   23:59 (hora de Chetumal)", sin año, y que solo aparezca en el formulario y en el detalle? El catálogo
   sigue mostrando "Cierra 10 nov 2026" sin hora.
2. **Reserva de plaza:** el aviso y el correo dicen "Tu plaza está reservada hasta el 5 nov 2026", pero la
   reserva vence a una hora exacta. ¿Se agrega la hora y "(hora de Chetumal)"?
3. **Eliminación de cuenta:** el correo dice "Tienes hasta el X para reactivar". La tarea diaria borra la
   cuenta en la corrida del día X (1:00 a 2:00 a. m.), así que en la práctica el plazo termina el día
   anterior. ¿Se cambia el texto o se borra en la corrida del día siguiente? Lo decide el PM (DEC-010,
   DEC-061; el borrado es de KAN-34).
4. **Acortar la fecha límite al editar:** el formulario no deja elegir una fecha anterior a la original
   (ver hallazgos). ¿Debe poder acortarse?

## Hallazgos nuevos (sin número; para registrar)

- **El formulario de edición no deja acortar la fecha límite** (`FormularioVacante.tsx:412-417`, `min` =
  la fecha original si es posterior a mañana), mientras que el servidor acepta cualquier fecha desde
  mañana (`actions/vacantes.ts`). Servidor y formulario no coinciden. Verificado en código.
- **El texto del plazo de reactivación no coincide con el borrado** (`actions/perfil/cuenta.ts:233-256`,
  `actions/auth.ts:46-56`, `lib/tareaDiaria/cuentasProgramadas.ts:12-14`): se borra en la corrida del
  día que dice el correo. Verificado en código.
- **La reserva de plaza solo muestra la fecha** (`lib/postulaciones/seleccionarCandidato.ts:214`), aunque
  vence a una hora exacta; "Mis postulaciones" sí muestra la hora. Verificado en código.
- **La acreditación de experiencias compara fechas de calendario con instantes**
  (`actions/experiencias/acreditaciones.ts:151-152, 263-264`), con 30 y 45 días en milisegundos. Una
  `fechaFin` guardada a las 00:00Z deja de estar "en curso" a las 19:00 de Chetumal del día anterior. No
  es un plazo de DEC-061. Verificado en código.
- **Las respuestas JSON entregan la fecha límite como instante ISO** (`api/vacantes/route.ts:136`,
  `api/vacantes/[id]/route.ts:79`, `api/v1/postulaciones/route.ts:89`). Un cliente que la convierta a su
  hora local la mostrará un día antes. Las pantallas del repositorio no la muestran. Es una sospecha
  sobre clientes externos.
- Ya registrado: las recomendaciones no filtran por fecha ni por empresa (HZ-50, KAN-37). KAN-37 puede
  usar `filtroFechaLimiteVigente()`.

## Pendiente

- Prueba manual en el navegador con `TZ=UTC npm run dev` (crear después de las 19:00 con fecha de mañana;
  ver el catálogo a las 23:59 y a las 00:00).
- Confirmar con el PM las preguntas 1 a 4.
