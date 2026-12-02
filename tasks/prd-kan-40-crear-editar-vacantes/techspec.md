# Tech Spec · KAN-40 · Crear, editar y eliminar vacantes con sus límites

## Executive Summary

Tres reglas pasan a vivir en un solo lugar cada una, y las usan la pantalla y el servidor:

| Regla | Módulo |
|---|---|
| Rango de la fecha límite | `vacanteFechaLimite.ts` |
| Condiciones que se fijan con postulantes | `vacanteCondiciones.ts` (nuevo) |
| Si una vacante se puede eliminar | `vacanteEliminacion.ts` (nuevo) |

Además:
- editar y eliminar exigen empresa aprobada, con un mensaje común para todas las acciones;
- `/vacantes` y `/tv` llevan `noindex`.

Sin cambios en la base.

## System Architecture

### Component Overview

| Módulo | Cambio |
|---|---|
| `src/lib/vacanteFechaLimite.ts` | `DIAS_MAXIMOS_FECHA_LIMITE` (90), `getMaximaFechaCierreVacanteString`, `MENSAJE_FECHA_CIERRE_FUERA_DE_RANGO`, `textoRangoFechaCierre`; `esFechaCierreVacanteValida` revisa también el máximo |
| `src/lib/vacanteCondiciones.ts` (nuevo, también en el cliente) | `CAMPOS_CONDICIONES`, `POSTULACIONES_QUE_FIJAN_CONDICIONES` (todas menos CANCELADA), `condicionesDe`, `condicionesCambiadas`, mensajes |
| `src/lib/vacanteEliminacion.ts` (nuevo, servidor) | `estadoPermiteEliminar` (sin cierre ni conclusión), `historialQueImpideEliminar(db, vacantes)` (en una tanda, con el motivo de cada vacante) y `vacantesEliminables(db, vacantes)` |
| `src/lib/vacanteEmpresa.ts` | El DTO deja `_count` y lleva `postulantes` (sin canceladas) y `eliminable`; `aVacanteEmpresaDTO` lo arma |
| `src/actions/vacantes.ts` | `exigirEmpresaAprobada(empresa, accion)` en crear, reactivar, extender, editar y eliminar. Editar cuenta postulantes con la Empresa bloqueada; si hay, rechaza cualquier cambio de condiciones y guarda solo lo demás. Eliminar usa `vacanteEliminacion`. Sin la excepción de la fecha original |
| `src/app/empresa/(dashboard)/vacantes/page.tsx` | Calcula `eliminable` con `vacantesEliminables` (solo si la empresa está aprobada) y arma el DTO |
| `src/actions/postulaciones.ts` | Reactivar una cancelada se rechaza si las condiciones de la vacante ya no coinciden con su copia (cambio de la revisión) |
| `src/lib/vacanteForm.ts` | `vacanteFormSchemaCondicionesFijas`: con postulantes, el formulario no valida las condiciones bloqueadas (cambio de la revisión) |
| `src/components/empresa/FormularioVacante.tsx` | Fecha con mínimo y máximo, y su texto de ayuda. Con postulantes: aviso nuevo, condiciones bloqueadas y enviadas tal como están guardadas |
| `src/components/SelectorEstadoMunicipio.tsx` | Prop `disabled` |
| `src/components/empresa/ExtenderVacanteModal.tsx` | Mínimo, máximo y texto de ayuda |
| `src/components/empresa/VacantesClient.tsx` | Lápiz y «Extender convocatoria» solo para empresa aprobada; pasa `puedeGestionarVacante` |
| `src/components/empresa/DetalleVacanteModal.tsx` | Prop `puedeGestionarVacante`. «Eliminar Vacante» depende de `eliminable`; «Reactivar» y «Extender» solo con permiso |
| `src/app/vacantes/page.tsx`, `src/app/tv/page.tsx` | `metadata.robots = { index: false }` |

### Editar una vacante

```
conEmpresa: bloquea la cuenta y la Empresa → exige APROBADA
  └─ bloquea la Vacante propia → solo ABIERTA o PAUSADA sin concluir
     └─ cuenta postulantes (estatus ≠ CANCELADA)
        ├─ con postulantes: condicionesCambiadas(datos, guardada) ≠ [] → error, sin escribir
        │                   valida título, descripción, requisitos, plazas y fecha → guarda solo eso
        └─ sin postulantes: valida todo → guarda todo
```

**Por qué el conteo no cambia antes de guardar:** postular, cancelar y reactivar bloquean primero la misma
Empresa (`bloquearVacante`). Con la Empresa bloqueada, no puede entrar ni salir un postulante entre contar y
guardar.

**Por qué las condiciones no se validan si están bloqueadas:** una vacante antigua puede tener un horario en
otro formato («Lunes a Viernes de 9:00 AM a 6:00 PM», el del seed). Validarlo impediría editar el título, y la
empresa no puede corregir ese horario. Por eso las condiciones bloqueadas solo se comparan con las guardadas.

## Implementation Design

### Core Interfaces

```ts
// src/lib/vacanteFechaLimite.ts
export const DIAS_MAXIMOS_FECHA_LIMITE = 90;
export function getMaximaFechaCierreVacanteString(ahora?: Date): FechaCalendario; // hoy + 90 en Chetumal
export function esFechaCierreVacanteValida(fecha: string, ahora?: Date): boolean; // mañana ≤ fecha ≤ hoy + 90
export function textoRangoFechaCierre(ahora?: Date): string; // «De mañana a 90 días (hasta el 7 de febrero).»

// src/lib/vacanteCondiciones.ts
export const CAMPOS_CONDICIONES = ["tipo_contrato", "modalidad", "estado", "municipio", "horario", "sueldo_min", "sueldo_max"] as const;
export const POSTULACIONES_QUE_FIJAN_CONDICIONES: Prisma.PostulacionWhereInput; // { estatus: { not: CANCELADA } }
export function condicionesDe(vacante: CondicionesVacante): CondicionesVacante;
export function condicionesCambiadas(datos: unknown, guardadas: CondicionesVacante): CampoCondicion[];

// src/lib/vacanteEliminacion.ts
export function estadoPermiteEliminar(v: EstadoVacanteParaEliminar): boolean;
export async function historialQueImpideEliminar(db, vacantes: { id: number; empresaId: number }[]): Promise<Map<number, string>>;
export async function vacantesEliminables(db, vacantes: EstadoVacanteParaEliminar[]): Promise<Set<number>>;
```

- **`condicionesCambiadas`:** normaliza vacío, `null` y `undefined` como lo mismo y recorta los textos. Un
  campo que no llega cuenta como cambio, para no aceptar a medias una petición alterada.
- **`historialQueImpideEliminar`:** tres consultas para cualquier número de vacantes:
  1. una consulta con `EXISTS` por vacante sobre postulaciones, plazas, trabajos de cierre, publicaciones,
     solicitudes y conversaciones: usa los índices por vacante y se detiene en la primera fila (cambio de la
     revisión; `_count` de Prisma contaba las tablas completas);
  2. y 3. para las que quedan sin relaciones, los correos (`OutboxEvento.enlace`) y las notificaciones
     (`enlace`, o `datos.vacanteId`) que apuntan a ellas.

  Los enlaces son los de hoy: candidatos, `/vacantes/:id` y los dos públicos, relativos y con el origen de
  `urlDeLaApp`.

### Mensajes

Todos son provisionales. Están en `vacanteFechaLimite.ts`, en `vacanteCondiciones.ts` y, para «Solo las
empresas verificadas pueden … vacantes.», en `vacantes.ts`.

## Testing Approach

### Unit Tests

- `vacanteFechaLimite.test.ts` (RN-VAC-11):
  - mañana y el día 90 sí; hoy y el día 91 no;
  - a las 20:00 de Chetumal el día 90 sigue siendo el de Chetumal;
  - texto del rango.
- `vacanteCondiciones.test.ts` (RN-VAC-09): cada campo, vacío igual a `null`, recortes, campo que falta.
- `vacanteEliminacion.test.ts` (RN-VAC-08):
  - estados con historial;
  - cada relación;
  - correos y notificaciones por enlace y por `datos.vacanteId`;
  - varias vacantes en tres consultas;
  - sin candidatas no consulta.
- `vacantes.test.ts`:
  - RN-VAC-01: editar y eliminar exigen empresa aprobada, sin escribir;
  - RN-VAC-09: con postulantes rechaza cada condición, guarda título, descripción, requisitos y fecha, cuenta
    sin canceladas y ignora el formato del horario guardado;
  - RN-VAC-11: crear, editar (también para acortar) y extender aceptan el día 90 y rechazan el 91;
  - RN-VAC-08: eliminar usa la revisión compartida con la vacante bloqueada.
- `postulaciones.test.ts` y `api/v1/postulaciones/route.test.ts` (RN-VAC-02): postular a una vacante pausada,
  vencida, cerrada o de empresa no aprobada se rechaza; la app recibe el mismo rechazo con 400.
- **Componentes:**
  - `FormularioVacante.test.tsx`: condiciones bloqueadas y enviadas tal cual, aviso, rango del calendario;
  - `ExtenderVacanteModal.test.tsx`: rango del calendario y texto;
  - `DetalleVacanteModal.test.tsx` y `VacantesClient.test.tsx`: sin lápiz, «Eliminar», «Reactivar» ni
    «Extender» para una empresa no aprobada; «Eliminar» solo con `eliminable`.
- `src/app/vacantes/page.test.tsx`, `src/app/tv/page.test.tsx` y `src/app/page.test.tsx`: `/vacantes` y `/tv`
  llevan `noindex`; la portada y el layout raíz no.

### Integration Tests

En `concurrencia.integration.test.ts`, contra PostgreSQL:

- **RN-VAC-09:**
  - con un postulante, cambiar el sueldo se rechaza y nada cambia; título y fecha sí se guardan;
  - si el postulante cancela, se edita todo;
  - postular y cambiar condiciones al mismo tiempo: la copia de condiciones de la postulación siempre coincide
    con la vacante.
- **RN-VAC-01:** una empresa en correcciones o suspendida no edita ni elimina.
- **RN-VAC-08:** una vacante adjunta a una publicación no es eliminable ni se borra; una sin historial sí.
- **RN-VAC-02:** postular a una vacante pausada, vencida, cerrada o de empresa no aprobada se rechaza.

### E2E Tests

Revisión manual en `npm run dev` con una base temporal:

- el calendario al crear y al extender;
- el formulario con un postulante;
- una empresa suspendida sin lápiz ni «Eliminar»;
- una vacante adjunta al muro sin «Eliminar»;
- el código fuente de `/vacantes` y de `/tv` con `noindex` y el de la portada sin él.

## Technical Considerations

### Key Decisions

- **Se puede acortar la fecha** (PM, 2026-11-09): mismo rango al crear, editar y extender.
- **Sin la excepción de la fecha original:** solo cubría fechas de más de 90 días.
- **Reactivar y extender también se ocultan** a una empresa no aprobada: el servidor ya los rechaza, y RN-VAC-01
  los nombra.
- **El cálculo de `eliminable` va en la página:** así la pantalla y el servidor usan la misma función, sin pedir
  datos desde el navegador.

### Known Risks

- Una empresa en correcciones ya no puede editar. Puede pausar y, hasta el ticket 12, no puede cerrar.
- Una vacante creada antes de este cambio con fecha a más de 90 días obliga a elegir otra fecha al editarla. No
  hay usuarios en producción.

### Standards Compliance

- `services.md`: escrituras en acciones del servidor con su transacción; reglas en `src/lib`.
- `spec.md`: pruebas con el ID de la regla; spec actualizado en el mismo MR.
- `git.md`: Conventional Commits, sin atribución.
