# Tech Spec · KAN-46 · La escuela ve todas las vacantes y puede retirar una

## Executive Summary

**Qué cambia:**
- Una causa de cierre nueva, `RETIRADA_ESCUELA`, en el módulo de cierre que ya comparten «Cerrar vacante» y la
  desactivación (`cierreVacante.ts`), con los textos del retiro.
- `retirarVacante` en `src/lib/vacanteRetiro.ts`: cierra la vacante, responde a los pendientes en la misma
  transacción (`responderPendientesAlCerrar`), registra la bitácora y avisa a la empresa.
- Una lista de vacantes en el panel, una sección en la ficha de la empresa, la tarjeta del Dashboard y el menú.
- El detalle de la vacante para la empresa lee el motivo de la bitácora.
- Sin migración.

## System Architecture

### Component Overview

| Módulo | Cambio |
|---|---|
| `src/lib/permisosAdmin.ts` | `admin.vacantes.ver` y `admin.vacantes.retirar`, para todos los admins |
| `src/lib/postulaciones/cierreVacante.ts` | `CAUSA_RETIRO_ESCUELA`, `MENSAJE_VACANTE_RETIRADA` y su rama en `armarResolucionCierre`; el evento lo firma la escuela |
| `src/lib/vacanteRetiro.ts` (nuevo) | `retirarVacante`, textos del aviso a la empresa, `motivosDeRetiro` |
| `src/lib/vacantesAdmin.ts` (nuevo) | Filtro de la lista por empresa y estado, `SELECT_FILA_VACANTE_ADMIN` |
| `src/lib/cuentas/bitacora.ts` | `OBJETIVO_VACANTE` |
| `src/actions/adminVacantes.ts` (nuevo) | `retirarVacanteAction` |
| `src/app/admin/(dashboard)/vacantes/page.tsx` (nuevo) | Lista con filtros y paginación |
| `src/components/admin/TablaVacantesAdmin.tsx`, `RetirarVacanteBoton.tsx` (nuevos) | Tabla y confirmación con motivo |
| `src/components/admin/VacantesEmpresaAdmin.tsx` (nuevo) | Sección «Vacantes» de la ficha de la empresa |
| `src/app/admin/(dashboard)/page.tsx` | Conteo con `filtroVacanteVisibleParaEstudiantes` y enlace a la lista |
| `src/components/SidebarAdmin.tsx` | «Vacantes» |
| `src/app/admin/(dashboard)/empresas/[id]/page.tsx` | Monta `VacantesEmpresaAdmin` |
| `src/lib/vacanteEmpresa.ts`, `empresa/(dashboard)/vacantes/page.tsx` | El DTO lleva `retiro: { motivo } \| null` |
| `src/components/empresa/DetalleVacanteModal.tsx` | «La escuela retiró esta vacante» con el motivo |

### Retirar una vacante

```
retirarVacanteAction(vacanteId, motivo)
  sesión → motivo (1 a 500 caracteres)
  transacción (Read Committed, reintentos):
    cuenta del admin FOR SHARE + permiso admin.vacantes.retirar
    └─ cuenta de la empresa FOR SHARE (antes que su Empresa, como la desactivación y la baja)
       └─ Empresa FOR UPDATE → Vacante FOR UPDATE (bloquearVacante)
          ├─ ya concluida → error «Esta vacante ya está concluida…»
          ├─ vacante: CERRADA, procesoConcluidoAt, causaConclusion RETIRADA_ESCUELA, cerrada_en
          ├─ responderPendientesAlCerrar → Postulaciones FOR UPDATE, RECHAZADA + evento + campana + correo
          ├─ BitacoraAdmin VACANTE_RETIRADA (admin, motivo, antes/después)
          └─ correo a la empresa con el motivo, y su aviso guardado para la campana (KAN-43)
```

## Implementation Design

### Core Interfaces

```ts
// src/lib/postulaciones/cierreVacante.ts
export const CAUSA_RETIRO_ESCUELA = "RETIRADA_ESCUELA";
export const MENSAJE_VACANTE_RETIRADA = "La vacante ya no está disponible. Te invitamos a seguir postulando.";

// src/lib/vacanteRetiro.ts
export const ACCION_VACANTE_RETIRADA = "VACANTE_RETIRADA";
export async function retirarVacante(adminUsuarioId: number, vacanteId: number, motivo: string): Promise<{ respondidas: number }>;
export async function motivosDeRetiro(db: Prisma.TransactionClient | PrismaClient, vacanteIds: number[]): Promise<Map<number, string>>;

// src/lib/vacantesAdmin.ts
export type EstadoFiltroAdmin = "CATALOGO" | EstatusVacante;
export function filtroVacantesAdmin(filtro: { empresaId?: number; estado?: EstadoFiltroAdmin }, ahora?: Date): Prisma.VacanteWhereInput;
```

### Decisiones de diseño

- **Sin migración.** DEC-046 pide guardar que la retiró la escuela y su motivo:
  - «la retiró la escuela» es la causa del cierre (`causaConclusion`, texto libre);
  - quién, cuándo y por qué van en `BitacoraAdmin`, que ya existe (KAN-35) y admite `VACANTE` como objetivo. Es
    el registro que pide RN-ADM-07 y no se duplica en la vacante.
  - El detalle de la empresa busca el motivo ahí con una sola consulta para todas sus vacantes retiradas.
- **Qué se puede retirar:** lo que no esté concluido (`procesoConcluidoAt` nulo), la misma regla de «Cerrar
  vacante» (PM, 2026-11-17).
- **Reutiliza el cierre de KAN-50** (`responderPendientesAlCerrar`): escritura en bloque, también las que están
  en gracia, sin `TrabajoCierre`. El evento lo firma la escuela (`actorRol` ADMIN), como el de la desactivación,
  y su mensaje es de Joby (DEC-083).
- **Lo que no cambia:** una desactivación posterior de la empresa no toca una vacante ya concluida, y la reapertura
  por cupo solo aplica a `CUPO_CUBIERTO`. Reactivar, extender y editar ya rechazan una vacante cerrada o
  concluida, y eliminar exige que no tenga causa de cierre.
- **Tarjeta del Dashboard:** usa `filtroVacanteVisibleParaEstudiantes`, la misma función del catálogo, y enlaza a
  la lista con el filtro «Visibles en el catálogo», que usa la misma función.
- **El correo a la empresa** lleva el motivo que escribió la escuela. El escape de HTML de los correos es de
  KAN-29 (HZ-71); hoy ningún correo lo escapa.

## Testing Approach

### Unit Tests

- `cierreVacante.test.ts` (RN-VAC-12): textos del retiro, el evento lo firma la escuela y es «Aviso de Joby».
- `vacanteRetiro.test.ts` (RN-VAC-12, RN-ADM-06):
  - motivo obligatorio y con tope;
  - sin permiso o sin cuenta de admin, error;
  - vacante concluida, error y sin escrituras;
  - orden de bloqueos;
  - cierra, responde, registra la bitácora y avisa a la empresa con el motivo.
- `adminVacantes.test.ts`: la acción devuelve el mensaje y revalida.
- `vacantesAdmin.test.ts` (RN-ADM-06): filtro por empresa y estado; «Visibles en el catálogo» usa el filtro del
  catálogo.
- `permisosAdmin.test.ts`: los dos permisos nuevos para admins y superadmins.
- Página de la lista, Dashboard, ficha de la empresa, tabla, confirmación y `DetalleVacanteModal`.

### Integration Tests

Contra PostgreSQL (`vacanteRetiro.integration.test.ts`):
- RN-VAC-12: una vacante con Enviada, En revisión, Seleccionada y una en gracia. Las tres pendientes pasan a
  RECHAZADA con su evento, campana y correo; la seleccionada no cambia. La vacante queda Cerrada y concluida; hay
  bitácora y aviso a la empresa.
- Retirar y «Cerrar vacante» a la vez: solo una concluye y cada candidato recibe una sola respuesta.
- Una vacante concluida no se retira.

### E2E Tests

Revisión manual con el build de producción y una base temporal:
- la tarjeta coincide con `/vacantes` y lleva a la lista;
- los filtros;
- retirar sin motivo no deja confirmar;
- lo que ven los estudiantes y la empresa;
- la ficha de la empresa muestra la vacante retirada.

## Technical Considerations

### Known Risks

- El motivo se lee de la bitácora. Si KAN-47 cambia su forma, debe conservar `objetivoTipo`, `objetivoId`,
  `accion` y `motivo` de estos registros.

### Standards Compliance

- `services.md`: la escritura en una acción del servidor con su transacción; la regla en `src/lib`.
- `auth.md`: cada página del panel revisa su permiso (`exigirPermisoAdmin`), y la acción también.
- `spec.md`: pruebas con el ID de cada regla; spec actualizado en el mismo MR.
- `git.md`: Conventional Commits, sin atribución.
