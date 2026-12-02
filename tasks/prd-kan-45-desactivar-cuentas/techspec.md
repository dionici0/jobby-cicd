# Tech Spec · KAN-45 · Desactivar cuentas y cerrar sus sesiones (primer MR)

## Executive Summary

- **Una columna para el estado.** `User.estadoCuenta` reemplaza a `activo`, y todas las revisiones de
  estado la leen.
- **Sesiones que se pueden cortar.** Una versión de sesión por cuenta (`User.sesionVersion`), que viaja en
  el JWT.
- **Una sola puerta para desactivar.** `src/lib/cuentas/desactivacion.ts` desactiva y reactiva en una
  transacción, con los bloqueos y el cierre por lotes que ya existen.
- **El panel.** La sección Estudiantes y la tarjeta Estado de la cuenta usan esas acciones.

## System Architecture

| Módulo | Qué hace |
|---|---|
| `prisma/schema.prisma` | `enum EstadoCuenta`; `User.estadoCuenta`, `estadoCuentaAt`, `estadoCuentaMotivo`, `estadoCuentaPorId`, `sesionVersion`; quita `activo` |
| `prisma/migrations/20261105001024_kan45_estado_cuenta` | Crea las columnas, pasa los datos y borra `activo` |
| `src/lib/auth/estadoCuenta.ts` | `cuentaUtilizable`, avisos, `avisoDeSesionCortada`, `CUENTA_VISIBLE`, `USUARIO_NO_DISPONIBLE` (los dos últimos, para el segundo MR) |
| `src/lib/auth/etiquetasEstadoCuenta.ts` | Etiquetas y colores para pantallas (sin `@prisma/client`) |
| `src/lib/session.ts` | JWT `{ userId, sv }`; `getSession()` revisa estado y versión (con `cache` por petición); `motivoSesionInvalida()` |
| `src/lib/cuentas/desactivacion.ts` | `desactivarCuenta`, `reactivarCuenta`, `procesarCierresDesactivacion` |
| `src/lib/trabajos/procesarCierreVacante.ts` | Causa nueva `EMPRESA_DESACTIVADA` con el mensaje neutro; actor `ADMIN` |
| `src/actions/adminCuentas.ts` | Acciones con permiso (`admin.cuentas.desactivar` y `admin.cuentas.reactivar`) y `after()` para los cierres |
| `src/app/admin/(dashboard)/estudiantes/*` | Búsqueda paginada y ficha |
| `src/components/admin/EstadoCuentaAdmin.tsx` | Tarjeta con desactivar y reactivar |
| `src/app/login/page.tsx`, `src/app/(mobile)/m/(public)/login/page.tsx` | Envuelven al cliente y pasan el aviso de la sesión cortada |
| `src/lib/auth/irAlLogin.ts`, `src/components/VigiaSesion.tsx` | Una pestaña abierta con la sesión cortada va al login: la campana del estudiante y el panel de la empresa |
| `src/lib/auth/exigirPermisoAdmin.ts` | Cada página del panel revisa sesión, rol y permiso, sin fiarse solo del layout |

### Revisión de la sesión

```
token { userId, sv } ─► verifySessionToken (firma, sv entero)
                     ─► revisarSesionEnLaBase(userId, sv)  [cache por petición]
                          DESACTIVADA      → null ("desactivada")
                          sv ≠ versión     → null ("cerrada")
                          si no            → { userId }
```

Un token sin `sv`, es decir anterior a KAN-45, deja de servir: hay que entrar otra vez.

### Desactivar (una transacción)

1. Bloquea al admin (`bloquearCuentaActor`) y la cuenta con sus cascadas (`bloquearCuentaCascada`,
   `bloquearCascadasCuenta`).
2. Valida el rol (estudiante o empresa) y el estado (activa o baja solicitada).
3. Hace un `updateMany` condicionado por estado y `updatedAt`:
   - `DESACTIVADA`, con motivo, fecha y admin;
   - `sesionVersion + 1`;
   - `deletedAt` y `scheduledDeletionAt` en `null`.
4. **Estudiante:**
   - omite su cola de correos;
   - las postulaciones Enviada, Vista y En revisión pasan a CANCELADA (`CUENTA_DESACTIVADA`), con su
     evento, y se expiran las invitaciones de chat;
   - Aceptada se conserva, y la empresa recibe una notificación y un correo.
5. **Empresa:**
   - cada vacante no concluida pasa a CERRADA, con `causaConclusion = EMPRESA_DESACTIVADA`;
   - se crea un `TrabajoCierre` si tiene pendientes;
   - la acción procesa esos trabajos con `after()`, por lotes de 25.
6. Encola el correo de la persona.

## Testing Approach

- **Unitarias:**
  - `session.test.ts`;
  - `estadoCuenta.test.ts`;
  - `desactivacion.test.ts`;
  - `adminCuentas.test.ts`;
  - el caso nuevo de `procesarCierreVacante.test.ts`;
  - las de `auth.test.ts`, `recovery.test.ts`, `perfil/index.test.ts` y `SeccionSeguridad.test.tsx`.
  - Los datos de prueba de cuentas usan `estadoCuenta`.
- **Integración contra PostgreSQL:** `desactivacion.integration.test.ts`, con `JOBY_TEST_DATABASE_URL`.
  - un estudiante desactivado: postulación cancelada, sesión con otra versión, correo encolado y
    reactivación;
  - una empresa desactivada: vacante cerrada, candidatos rechazados con el mensaje neutro y el trabajo
    completado.
- **Punta a punta:** `next dev` con una base temporal y llamadas reales a las Server Actions.
  - Ana entra en dos dispositivos, el admin la desactiva y las dos sesiones redirigen al login.
  - El login dice por qué, y el login con la contraseña correcta da el aviso.
  - El admin la reactiva: ella entra, pero las sesiones viejas siguen cortadas.
  - Al cambiar la contraseña se cortan dos sesiones y se entra con la nueva.
  - Un estudiante no puede usar las acciones del admin.

## Technical Considerations

- **`getSession()` hace una lectura a la base por petición.** Es el precio de cortar sesiones sin tocar
  las 41 llamadas. La consulta es por la llave primaria y la cachea `react.cache`.
- **Cambiar la contraseña cierra también la sesión actual**, como dice RN-CTA-17. Configuración lleva al
  login.
- **Datos de la tarjeta:** guarda solo el último cambio (motivo, fecha y admin). El historial completo
  será de la bitácora (KAN-47).
- **Una cuenta `PENDIENTE` no se desactiva:** se borra sola a los 7 días.
- **Pendiente, segundo MR:** RN-GEN-05 en unas 35 consultas. El barrido de pantallas se hizo con un
  agente.

## Segundo MR · RN-GEN-05

**Un solo criterio.** `src/lib/cuentas/visibilidad.ts` define qué cuenta se muestra a los demás: cuenta
`ACTIVA` y, si es empresa, `APROBADA`.

- **Filtros para el `where`:** `ESTUDIANTE_VISIBLE`, `EMPRESA_VISIBLE` y `PERFIL_VISIBLE`.
- **Para el historial:** los `SELECT_VISIBILIDAD_*` y los predicados `estudianteVisible`, `empresaVisible`
  y `perfilVisible`.
- **Textos:** `USUARIO_NO_DISPONIBLE` y `AVISO_CUENTA_NO_DISPONIBLE`.

| Área | No aparece | "Usuario no disponible" | Acción rechazada |
|---|---|---|---|
| Público | `/p/[id]` (acceso restringido), `/perfil-publico-empresa/[id]` (404), experiencias del muro, testimonios | — | crear testimonio |
| Vacantes | `filtroVacanteVisibleParaEstudiantes()` en catálogo, inicio, TV, recomendaciones, `/api/vacantes` | — | postular (ya lo cerraba la transacción) |
| Comunidad | publicaciones (muro y grupos), conexiones, sugerencias, solicitudes de seguimiento; conteos | comentarios, empresa de una tarjeta de logro | seguir, conectar, comentar, reaccionar, compartir |
| Chat | invitaciones recibidas y enviadas | contraparte, remitente, empresa con acceso a un documento | escribir, invitar, abrir chat, compartir o descargar documento |
| Notificaciones | — | quien la generó (`src/lib/notificaciones/actorNotificacion.ts`) | — |
| Empresa y estudiante | selector de empresas en el perfil | candidatos, expediente, experiencias por confirmar; empresa en mis postulaciones, estadías y `/api/v1/postulaciones` (`empresaEnHistorial.ts`) | pedir confirmación |

**Alcance y límites:**

- **Quién la ve:** la regla nunca se aplica a la propia cuenta. El admin la ve en su panel y en el
  expediente, y en los perfiles públicos igual que cualquiera.
- **Caché del chat:** dura 5 y 10 s, y se invalida al desactivar.
- **Documentos del chat (HZ-99):** los mensajes ya no traen el archivo, solo sus datos. Se baja por
  `/api/chat/documentos/[id]/descargar`, que revisa el permiso y que la cuenta se muestre.
- **Postular:** la revisión dentro de la transacción depende de que desactivar cierre las vacantes
  (`procesoConcluidoAt`). `bloquearVacante` no lee la cuenta de la empresa; la lectura previa sí.
- **Textos ya guardados:** las notificaciones, los mensajes automáticos y las publicaciones de logro
  pueden nombrar a la cuenta. Solo se enmascara quién generó la notificación; queda para el PM.
