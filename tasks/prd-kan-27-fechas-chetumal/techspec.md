# Tech Spec · KAN-27 · Todas las fechas en hora de Chetumal

## Executive Summary

Se extiende `src/lib/fechasChetumal.ts` (creado por KAN-28) para que sea el único módulo de fechas de
Joby, en `America/Cancun`. El módulo distingue dos tipos de valor:

- **Fecha de calendario** (sin hora): `Vacante.fecha_limite` y `fechaInicio`/`fechaFin` de experiencias
  y proyectos. Se guarda como un instante y se lee con los getters UTC (`fechaGuardadaComoCalendario`);
  se muestra desde esa fecha, nunca convertida a Chetumal.
- **Instante**: `createdAt`, `updatedAt`, `expiraAt`, `scheduledDeletionAt`, etc. Se muestra en
  `America/Cancun`.

Toda decisión de fecha pasa por el módulo: la regla de RN-VAC-04 (`fechaLimiteVigente`, y su forma de
consulta `filtroFechaLimiteVigente`), "como mínimo mañana" (`mananaEnChetumal`), los plazos de la tarea
diaria (ya lo usaba) y el formato (`formatearFechaGuardada`, `formatearInstante`). No cambia el esquema.
Los componentes de cliente usan las mismas funciones con la zona explícita, así que el servidor y el
navegador producen el mismo texto.

## System Architecture

### Component Overview

- **`src/lib/fechasChetumal.ts`** (modificado): fecha de hoy, mañana y año en Chetumal; fin del día de
  una fecha; validación de "AAAA-MM-DD"; regla de la fecha límite y su corte para Prisma; formato de
  fechas de calendario y de instantes. Sin dependencias de servidor: se usa en servidor y cliente.
- **`src/lib/vacanteFechaLimite.ts`** (modificado): reglas de vacante sobre el módulo: mínimo mañana,
  validación, cómo se guarda la fecha elegida y el texto "Recibe postulaciones hasta…".
- **`src/lib/vacanteEstatus.ts`** (modificado): `esVisibleParaEstudiantes` y `esEditableCompleta` usan la
  regla del módulo; se agrega `filtroFechaLimiteVigente()` (`Prisma.VacanteWhereInput`); se quitan
  `inicioDeHoyLocal` y `fechaLimiteVigente` locales.
- **`src/lib/vacanteEstatus.server.ts`** (modificado): el vencimiento al abrir `/empresa/vacantes` usa el
  mismo corte que la tarea diaria.
- **`src/lib/vacanteForm.ts`** (modificado): `fechaLimiteParaFormulario` reemplaza
  `formatFechaToLocalString` (leía con getters locales y corría la fecha un día en el navegador).
- **Server Components** que filtran vacantes vigentes: `vacantes/page.tsx`, `(dashboard)/inicio/page.tsx`,
  `perfil-publico-empresa/[id]/page.tsx`, `tv/page.tsx` y `lib/indicadoresPublicos.ts`.
- **Route Handler** `GET /api/vacantes`: mismo filtro.
- **Server Actions**: `actions/vacantes.ts` (crear, editar, extender, reactivar), `actions/intentPostulacion.ts`,
  `actions/postulaciones.ts` (vía `esVisibleParaEstudiantes`), `actions/auth.ts`, `actions/perfil/cuenta.ts`,
  `actions/experiencias/publicacion.ts`, `actions/registroEmpresa.ts`.
- **Client Components**: `PostularButton` (nueva prop `recibePostulaciones`), `FormularioVacante` y
  `ExtenderVacanteModal` (aviso de la hora oficial), y los ~25 componentes que formatean fechas.

Flujo: el Server Component lee Prisma con `filtroFechaLimiteVigente()` → pasa `fecha_limite` (Date) al
cliente → el cliente formatea con `formatearFechaGuardada` → la acción vuelve a validar con
`fechaLimiteVigente` dentro de la transacción.

## Implementation Design

### Core Interfaces

```ts
// src/lib/fechasChetumal.ts (nuevo, además de lo de KAN-28)
export type EntradaFecha = Date | string | number;
export function mananaEnChetumal(ahora?: Date): FechaCalendario;
export function anioEnChetumal(ahora?: Date): number;
export function finDelDiaEnChetumal(fecha: FechaCalendario): Date;   // 23:59:59.999 Chetumal
export function esFechaCalendario(texto: string): boolean;          // "AAAA-MM-DD" real
/** RN-VAC-04: recibe postulaciones hasta las 23:59:59.999 de su fecha, hora de Chetumal. */
export function fechaLimiteVigente(fechaLimite: EntradaFecha | null | undefined, ahora?: Date): boolean;
/** `fecha_limite >= corte` ⟺ `fechaLimiteVigente`. */
export function corteFechaLimiteVigente(ahora?: Date): Date;
export function formatearFechaCalendario(fecha: FechaCalendario, formato?: FormatoFecha): string;
export function formatearFechaGuardada(fecha: EntradaFecha, formato?: FormatoFecha): string;
export function formatearInstante(instante: EntradaFecha, formato?: FormatoInstante): string;
```

Formatos (es-MX, 24 h): `larga` "3 de noviembre de 2026", `corta` "3 nov 2026", `numerica` "3/11/2026",
`diaMes` "3 nov", `diaMesLargo` "3 de noviembre", `mesAnio` "nov 2026"; solo para instantes: `hora`
"14:05", `diaMesHora` "3 nov, 14:05", `fechaHora` "3 nov 2026, 14:05". Una entrada inválida devuelve
`""` (antes, "Invalid Date").

```ts
// src/lib/vacanteFechaLimite.ts
export function getMinimaFechaCierreVacanteString(ahora?: Date): FechaCalendario; // mañana en Chetumal
export function esFechaCierreVacanteValida(fecha: string, ahora?: Date): boolean;
export function fechaLimiteParaGuardar(fecha: FechaCalendario): Date;             // 00:00:00.000Z
export function textoCierrePostulaciones(fecha: FechaCalendario): string;
// "Recibe postulaciones hasta el 10 de noviembre, 23:59 (hora de Chetumal)"
```

### Data Models

Sin cambios en `prisma/schema.prisma` ni migraciones.

**Decisión de almacenamiento (fecha límite):** se conserva la columna `DateTime?` (`timestamp(3)`).
- Escritura: siempre a las 00:00:00.000Z de la fecha elegida (`fechaLimiteParaGuardar`).
- Lectura: la fecha de calendario se lee con los getters UTC (`fechaGuardadaComoCalendario`).
- Filas existentes: las guardadas en Vercel (00:00Z) y en un equipo en UTC−5 (05:00Z) caen en la misma
  fecha UTC, así que se leen igual; también las de UTC−6 (06:00Z). No hace falta migrar datos.
- Consultas: `fecha_limite >= 00:00Z de hoy en Chetumal` es vigente y `< ese corte` es vencida, para
  las dos variantes; es el mismo corte que ya usa la tarea diaria (`instanteDeFechaGuardada`).
- Se descartó `@db.Date`: pide migración (coordinada con KAN-26), Prisma la sigue entregando como `Date`
  a las 00:00Z (misma lectura UTC) y no cambia ninguna regla. Queda como mejora posible.

Experiencias y proyectos ya se guardan como fecha de calendario (`T12:00:00Z` en `perfil/*`,
`new Date("AAAA-MM-DD")` = 00:00Z en `experiencias/gestion.ts`); solo cambia cómo se leen y muestran.

### API Endpoints

- `GET /api/vacantes` usa `filtroFechaLimiteVigente()`; la respuesta no cambia (`fecha_limite` en ISO,
  fecha de calendario a las 00:00Z).
- Sin Route Handlers nuevos.

## Integration Points

- **Resend** (`sendEmail`, outbox): los textos con fecha usan `formatearInstante` o
  `formatearFechaCalendario`; el año del pie (`mail.ts`) sale de `anioEnChetumal()`.
- **Vercel**: corre en UTC; nada depende de `TZ`.

## Inventario de fechas en `src`

`develop` @ `9fd1523`. Calendario = fecha sin hora (se lee en UTC); instante = se muestra en Chetumal.

### A. Regla de la fecha límite (RN-VAC-04)

| Archivo:línea | Tipo | Hoy | Arreglo |
|---|---|---|---|
| `lib/vacanteEstatus.ts:9-21` | calendario | `inicioDeHoyLocal`, día del servidor | `fechaLimiteVigente` del módulo |
| `lib/vacanteEstatus.server.ts:14` | calendario | medianoche del servidor | `corteFechaLimiteVigente()` |
| `app/vacantes/page.tsx:71` | calendario | `gte: new Date()` | `filtroFechaLimiteVigente()` |
| `app/(dashboard)/inicio/page.tsx:77` | calendario | `gte: new Date()` | ídem |
| `app/api/vacantes/route.ts:54` | calendario | `gte: new Date()` | ídem |
| `app/perfil-publico-empresa/[id]/page.tsx:109` | calendario | `gte: new Date()` | ídem |
| `app/tv/page.tsx:22` | calendario | `gte: new Date()` | ídem |
| `lib/indicadoresPublicos.ts:18` | calendario | `gte: new Date()` | ídem |
| `actions/intentPostulacion.ts:39` | calendario | `< new Date()` | `fechaLimiteVigente` |
| `actions/vacantes.ts:9,300` (reactivar) | calendario | `fechaLimiteVigente` local | módulo |
| `lib/postulaciones/cascadasCuenta.ts:2,98` | calendario | ídem | módulo |
| `actions/postulaciones.ts:73,136,384`, `api/vacantes/[id]/route.ts:42` | calendario | `esVisibleParaEstudiantes` | por la regla nueva |
| `components/empresa/VacantesClient.tsx:175,187,250` | calendario | `esEditableCompleta` (cliente) | por la regla nueva |
| `components/PostularButton.tsx`, `perfil-publico-empresa/[id]/page.tsx:551` | calendario | el botón ignora la fecha | prop `recibePostulaciones` con `esVisibleParaEstudiantes` |

### B. "Como mínimo mañana" y cómo se guarda

| Archivo:línea | Tipo | Hoy | Arreglo |
|---|---|---|---|
| `lib/vacanteFechaLimite.ts:2-10` | calendario | mañana del servidor | `mananaEnChetumal` |
| `lib/vacanteFechaLimite.ts:12-15` | calendario | medianoche local del servidor | `fechaLimiteParaGuardar` (00:00Z) |
| `lib/vacanteFechaLimite.ts:18-28` | calendario | `new Date(y, m, d)` local | `esFechaCalendario` (UTC) |
| `lib/vacanteFechaLimite.ts:31-39` | calendario | comparación local | Chetumal |
| `lib/vacanteForm.ts:72-81` | calendario | getters locales (un día antes en el navegador) | `fechaLimiteParaFormulario` |
| `actions/vacantes.ts:58,110-117` | calendario | medianoche y getters locales | módulo |
| `components/empresa/FormularioVacante.tsx:81,403-418` | calendario | ídem + sin aviso | módulo + aviso de hora oficial |
| `components/empresa/ExtenderVacanteModal.tsx:23,74,77` | calendario | mañana del navegador | módulo + aviso |

### C. Fechas de calendario que se muestran → `formatearFechaGuardada`

| Archivo:línea | Campo | Formato |
|---|---|---|
| `app/vacantes/page.tsx:47` | `fecha_limite` | `corta` |
| `components/empresa/DetalleVacanteModal.tsx:347` | `fecha_limite` | `numerica` |
| `components/empresa/VacantesClient.tsx:218` | `fecha_limite` | `numerica` |
| `app/p/[id]/page.tsx:355 (×2), 400 (×2)` | inicio/fin | `mesAnio` |
| `app/perfil-estudiante-snapshot/[id]/page.tsx:315 (×2), 359 (×2)` | inicio/fin | `mesAnio` |
| `app/perfil/components/ListaExperiencias.tsx:69`, `ListaProyectos.tsx:68` | inicio/fin | `mesAnio` |
| `components/comunidad/TarjetaLogroPublicacion.tsx:56,59` | inicio/fin | `mesAnio` |
| `actions/experiencias/publicacion.ts:44,47` | inicio/fin | `mesAnio` |
| `lib/pdf/PlantillaCV.tsx:302` | inicio/fin | `mesAnio` |
| `app/perfil/components/ModalExperiencia.tsx:29`, `ModalProyecto.tsx:29`, `components/perfil/ModalExperiencia.tsx:66-67` | valor del input | `fechaGuardadaComoCalendario` (ya leían en UTC) |

### D. Instantes que se muestran → `formatearInstante`

| Archivo:línea | Campo | Formato |
|---|---|---|
| `actions/auth.ts:47` | `scheduledDeletionAt` | `larga` |
| `actions/perfil/cuenta.ts:246` (correo) | `scheduledDeletionAt` | `larga` |
| `lib/configuracionEstudiante.ts:22-28` | fin del periodo de espera | `larga` |
| `lib/postulaciones/seleccionarCandidato.ts:214` (aviso y correo) | `expiraAt` | `corta` |
| `app/(dashboard)/mis-postulaciones/PostulacionCard.tsx:308, 406` | `expiraAt`, `createdAt` | `fechaHora`, `numerica` |
| `app/admin/(dashboard)/empresas/[id]/RevisionWizardClient.tsx:279, 288, 347, 474` | fechas de revisión, comentario | `numerica`, `diaMes` |
| `app/admin/(dashboard)/empresas/page.tsx:161` | `updatedAt` | `corta` |
| `app/empresa/(dashboard)/candidatos/[vacanteHashId]/page.tsx:80` | `createdAt` | `numerica` |
| `app/empresa/(dashboard)/inicio/TimelineComunicaciones.tsx:28, 55` | `createdAt` | `diaMesHora`, `diaMes` |
| `app/empresa/perfil-empresa/editar/paso-1/FormPaso1Empresa.tsx:174` | `subidaAt` | `numerica` |
| `app/perfil-estudiante-snapshot/[id]/page.tsx:184` | `createdAt` | `larga` |
| `components/admin/ModeracionCasosClient.tsx:175, 214, 300` | reportes y evidencia | `numerica`, `fechaHora` |
| `components/chat/BandejaMensajesClient.tsx:36-41, 722, 848` | mensajes | `diaMes`, `hora` |
| `components/chat/FloatingMessagingDock.tsx:38-53, 546` | mensajes ("hoy" en Chetumal) | `hora`, `diaMes` |
| `components/comunidad/GrupoCarreraClient.tsx:296` | `createdAt` | `diaMesHora` |
| `components/comunidad/PublicacionCard.tsx:173` | `createdAt` | `corta` |
| `components/comunidad/RedEstudiantilClient.tsx:430, 507` | `createdAt` | `diaMes` |
| `components/comunidad/SeccionComentarios.tsx:354, 434` | `createdAt` | `diaMesHora` |
| `components/comunidad/TarjetaLogroPublicacion.tsx:62` | `acreditadaAt` | `corta` |
| `components/empresa/DetalleVacanteModal.tsx:337, 352` | `createdAt`, `cerrada_en` | `numerica` |
| `components/empresa/SeccionTestimoniosEmpresa.tsx:163` | `createdAt` | `mesAnio` |
| `components/empresa/TablaCandidatosClient.tsx:185` | `createdAt` | `numerica` |
| `components/ModalDetalleSnapshot.tsx:57` | `createdAt` | `fechaHora` |
| `components/ModalDetalleVacante.tsx:153` | `createdAt` | `numerica` |
| `components/notificaciones/CampanaNotificaciones.tsx:187` | `createdAt` | `diaMesHora` |
| `components/notificaciones/NotificacionesCliente.tsx:169` | `createdAt` | `fechaHora` |

### E. "Hoy" y año

| Archivo:línea | Hoy | Arreglo |
|---|---|---|
| `app/perfil/components/ModalExperiencia.tsx:30-34, 81-95` | hoy del navegador | `hoyEnChetumal` + `compararFechas` |
| `app/perfil/components/ModalProyecto.tsx:30-34, 78-92` | ídem | ídem |
| `app/perfil/components/ImportarCVModal.tsx:249, 312` | hoy UTC; año local | `hoyEnChetumal`, `anioEnChetumal` |
| `app/perfil/components/ModalEducacion.tsx:34` | año local | `anioEnChetumal` |
| `lib/mail.ts:78`, `actions/registroEmpresa.ts:234`, `app/page-components/LandingClient.tsx:569` | año local | `anioEnChetumal` |

### F. Revisados y fuera de alcance

- `actions/experiencias/acreditaciones.ts:151-152, 263-264`: 30 y 45 días en milisegundos sobre
  fechas de calendario; no son plazos de DEC-061. Se reporta.
- `app/api/perfil/importar-ia/route.ts:65-66`: código comentado.
- `app/(dashboard)/inicio/page.tsx:27-39` ("Hace N días"): diferencia de instantes, no depende de la zona.
- `toISOString()` en JSON (`api/vacantes/route.ts:136`, `api/vacantes/[id]/route.ts:79`,
  `api/v1/postulaciones/route.ts:89`): contrato sin cambios.
- Comparaciones de instantes contra `new Date()` (`expiraAt`, `editableHasta`, `otpExpiresAt`,
  `expiresAt`): instantes, no cambian.
- `toLocaleString()` de sueldos: números.
- `actions/vacantes/recomendaciones.ts:52`: sin filtro de fecha ni de empresa (HZ-50, KAN-37); KAN-37
  puede usar `filtroFechaLimiteVigente()`.
- `lib/tareaDiaria/*`: ya usa el módulo; sin cambios.

## Testing Approach

### Unit Tests

Vitest, reloj fijo con `vi.setSystemTime`, sin base de datos. Momentos de prueba con fecha límite el
10 de noviembre de 2026: 19:00 de Chetumal del día anterior (`2026-11-10T00:00Z`), 23:59 del día límite
(`2026-11-11T04:59Z`) y 00:00 del día siguiente (`2026-11-11T05:00Z`), cada uno con la fecha guardada a
las 00:00Z y a las 05:00Z.

- `fechasChetumal.test.ts`: `RN-GEN-04` mínimo mañana a las 20:00; `RN-VAC-04` vigencia en los tres
  momentos y las dos variantes; el corte de Prisma coincide con la regla; `finDelDiaEnChetumal`; fecha
  de calendario frente a instante (00:00Z se muestra como el 10 si es calendario y como el 9, 19:00, si
  es instante); formatos; entrada inválida.
- `vacanteFechaLimite.test.ts`: mínimo mañana a las 20:00 de Chetumal; se guarda a las 00:00Z; texto del
  aviso.
- `vacanteEstatus.test.ts`: `esVisibleParaEstudiantes` y `esEditableCompleta` en los tres momentos;
  `filtroFechaLimiteVigente`.
- `vacanteForm.test.ts`: `fechaLimiteParaFormulario` con 00:00Z y 05:00Z; el esquema acepta mañana a las
  20:00.
- `actions/vacantes.test.ts`: crear a las 20:00 acepta mañana y guarda 00:00Z; el vencimiento al abrir
  `/empresa/vacantes` usa el corte de Chetumal.
- `actions/intentPostulacion.test.ts` (nuevo) y `actions/postulaciones.test.ts`: aceptan a las 23:59 y
  rechazan a las 00:00.
- `components/PostularButton.test.tsx` (nuevo, jsdom): sin `recibePostulaciones` el botón no abre el
  formulario.
- `configuracionEstudiante.test.ts`: el fin del periodo de espera se muestra en Chetumal.

Toda la suite corre dos veces: `TZ=UTC npx vitest run` y `TZ=America/Cancun npx vitest run`.

### Integration Tests

No aplica: la regla vive en funciones puras y en filtros que se prueban sin base de datos.

### E2E Tests

No aplica (no hay Playwright). Revisión manual opcional con `TZ=UTC npm run dev`.

## Development Sequencing

### Build Order

1. Módulo `fechasChetumal.ts` y sus pruebas (todo depende de él).
2. Regla de la fecha límite: `vacanteEstatus`, filtros, intención, postular, vencimiento, botón.
3. Mínimo mañana y almacenamiento: `vacanteFechaLimite`, `vacanteForm`, `actions/vacantes`, formularios
   y aviso de la hora oficial.
4. Formato de fechas en pantallas y correos (inventario C, D y E).
5. Spec y hallazgos.

### Technical Dependencies

Ninguna: sin migraciones ni variables de entorno.

## Monitoring and Observability

No aplica: no hay registros nuevos. Los errores de las acciones siguen como están.

## Technical Considerations

### Key Decisions

- **Un módulo, dos lecturas:** cada fecha se declara de calendario o instante en el punto de uso
  (`formatearFechaGuardada` frente a `formatearInstante`). Alternativa descartada: una sola función que
  "adivine", porque 00:00Z no distingue una fecha de un instante real.
- **Sin migración** (ver Data Models).
- **La regla como instante:** `fechaLimiteVigente` compara `ahora <= finDelDiaEnChetumal(fecha)`, que es
  literal a RN-VAC-04; para Prisma, el corte equivalente sobre la fecha guardada.
- **`Intl` con `timeZone` explícita**, sin librerías nuevas; formateadores en caché.
- **Formatos en un catálogo cerrado** (`larga`, `corta`…): textos iguales en toda la app. Algunos textos
  cambian un poco: el día "03" pasa a "3", la hora pasa a 24 horas y las páginas que usaban el idioma del
  servidor (`undefined`) pasan a español.
- **Aviso sin año**, como el ejemplo del PM ("hasta el 10 de noviembre, 23:59"); la fecha límite es a
  menos de 90 días (KAN-40).

### Known Risks

- **Hidratación:** el servidor (Node) y el navegador pueden tener ICU distintos (por ejemplo, "sep" frente a
  "sept"). Ya pasaba antes con el idioma del navegador; ahora idioma y zona son explícitos, así que el
  riesgo baja. Los textos que dependen de "ahora" pueden diferir justo a medianoche; es tolerable.
- **Filas de un equipo al este de UTC** (medianoche local antes de las 00:00Z) se leerían un día antes. No
  se espera ninguna (Vercel en UTC y equipo en México; sin usuarios en producción).
- **Pruebas de caracterización** que fijaban la hora local (`new Date(2026, 5, 15)`) se reescriben con
  instantes UTC para no depender de `TZ`.

### Standards Compliance

- `architecture.md`, `services.md`: Server Components leen Prisma; las acciones validan con zod y se
  revalidan como hoy.
- `react.md`: `PostularButton` sigue de cliente; el aviso es texto en el componente existente.
- `code-standards.md`: nombres en español con verbo; ≤ 3 parámetros; constantes en mayúsculas.
- `i18n.md`: textos en español; formato es-MX (ahora con zona explícita).
- `tests.md`, `spec.md`: los nombres de las pruebas llevan RN-GEN-04 y RN-VAC-04.
- `git.md`: commits por unidad lógica, sin atribución.

### Relevant and dependent files

`src/lib/fechasChetumal.ts`, `src/lib/vacanteFechaLimite.ts`, `src/lib/vacanteEstatus.ts`,
`src/lib/vacanteEstatus.server.ts`, `src/lib/vacanteForm.ts`, `src/actions/vacantes.ts`,
`src/actions/intentPostulacion.ts`, `src/actions/postulaciones.ts`, `src/components/PostularButton.tsx`,
`src/components/empresa/FormularioVacante.tsx`, `src/components/empresa/ExtenderVacanteModal.tsx`,
`src/app/perfil-publico-empresa/[id]/page.tsx`, `src/lib/tareaDiaria/*` (sin cambios) y los archivos de
las tablas C, D y E.
