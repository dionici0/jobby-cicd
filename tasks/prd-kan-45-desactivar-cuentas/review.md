# Revisión · KAN-45 · Desactivar cuentas y cerrar sus sesiones (primer MR)

Rama `feat/kan-45-desactivar-cuentas` contra `develop`. Commits revisados:

1. `4cc6309` `feat(cuentas): guarda el estado de la cuenta en una columna y corta las sesiones`
2. `e064d6e` `feat(admin): desactiva y reactiva cuentas con sus cierres y agrega la sección Estudiantes`
3. `0d2c7b5` `docs(spec): documenta el primer MR de KAN-45`

83 archivos y una migración (`20261105001024_kan45_estado_cuenta`). El segundo MR (RN-GEN-05, ocultar las
cuentas desactivadas en todas las pantallas) queda fuera de esta revisión.

**Estado: CAMBIOS SOLICITADOS.** Hay dos problemas altos:

- **Problema 1.** Con la base de prueba, la suite de concurrencia contra PostgreSQL falla: 37 de 45
  pruebas.
- **Problema 2.** Una vacante de una empresa desactivada se reabre cuando un estudiante seleccionado se
  da de baja. Lo reproduje contra PostgreSQL.

Los demás problemas son medios o bajos.

## Resumen

El corte de sesiones quedó bien centralizado:

- `getSession()` revisa en la base el estado y la versión, y cubre la cookie y el `Bearer`.
- En `src/` nadie más lee el token: `verifySessionToken` solo se usa en `session.ts`, y `signSessionToken`
  en `session.ts` y en las dos rutas de `/api/v1/auth`.
- Un token sin `sv` deja de servir.
- La versión sube al desactivar, al cambiar la contraseña en Configuración y al restablecerla en la web y
  en la app.
- La versión no baja al reactivar, así que las sesiones viejas siguen cortadas.
- Las acciones de la escuela exigen el permiso (`adminConPermiso`). Además, dentro de la transacción se
  vuelve a bloquear y revisar al admin (`bloquearCuentaActor`).

La desactivación es una sola transacción:

- respeta el orden de bloqueos del protocolo: cuenta → Empresa → Vacante → Postulación → Asignación;
- las escrituras llevan condiciones optimistas;
- los correos van por la cola, con clave nueva en cada reintento.

Las tareas diarias y el registro leen ya `estadoCuenta`.

**Los dos fallos de fondo:**

- **Los fixtures de la suite de concurrencia.** Se arregló su simulación de `getUsuarioAutenticado`, pero
  sus cuentas se siguen creando sin `estadoCuenta`, así que nacen `PENDIENTE`. Es justo lo que
  `auth.md` dice que hay que evitar.
- **`liberarPlazasPorSuspensionEstudiante`.** Reabre vacantes cerradas por cupo sin mirar si la empresa
  sigue activa. La desactivación deja esas vacantes con su causa original.

## Qué verifiqué

| Comando / prueba | Resultado |
|---|---|
| `npx vitest run` | `Test Files 106 passed \| 3 skipped (109)` · `Tests 1754 passed \| 56 skipped (1810)` |
| `TZ=America/Cancun npx vitest run` en las suites tocadas (`lib/cuentas`, `session`, `lib/auth`, `adminCuentas`, `auth`, `recovery`, `perfil`, `lib/trabajos`, `tareaDiaria`, `lib/registro`) | `25 passed \| 2 skipped` · `607 passed \| 11 skipped` |
| `JOBY_TEST_DATABASE_URL=…/joby_test_kan52 npx vitest run` en las 3 suites `*.integration.test.ts` | `desactivacion` 3/3 y `limiteIntentos` pasan. **`concurrencia.integration.test.ts`: 37 failed \| 8 passed (45)** |
| La misma suite, copiada al scratchpad con `estadoCuenta: "ACTIVA"` en sus 3 fixtures (sin tocar el código) | `44 passed \| 1 failed`. La que falla es una fuga de limpieza que parece venir de antes (ver problema 1) |
| Prueba desechable contra `joby_test_kan52`: empresa desactivada + baja de un estudiante con plaza confirmada | Reproduce el problema 2 |
| `npx tsc --noEmit -p .` | Sin errores |
| `npx eslint` en los archivos modificados, contra `git show develop:<archivo> \| npx eslint --stdin` | Ningún problema nuevo. Los 15 de `login/page.tsx` y el de `m/login/page.tsx` se mudaron tal cual a `LoginClient.tsx` (5 errores `no-explicit-any` y 10 advertencias) y a `MobileLoginClient.tsx` (1 advertencia) |
| `npm run build` y `next dev` | **No se corrieron.** No estaban permitidos en esta revisión |
| Barrido de lecturas de sesión | `grep` de `verifySessionToken`, `jwtVerify`, `cookies().get("session")` y `authorization`: solo `session.ts`. Revisé las 27 rutas de `src/app/api`. Las 10 que no usan `getSession` son públicas o de login: `qr`, `smartwatch/*`, `vacantes`, `v1/auth/*` |
| Base de prueba al terminar | Sin filas de esta revisión. Borré una fila `AVISO_EMPRESA` que dejó la copia de la suite de concurrencia. Las pruebas desechables viven en el scratchpad de la sesión y no se versionaron. Cambié un momento el `DEFAULT` de `estadoCuenta` para una prueba y lo regresé: la columna sigue con `'PENDIENTE'` |

## Problemas confirmados

### 1. 🟠 Alto · La suite de concurrencia contra PostgreSQL falla: 37 de 45 pruebas

Confirmado al correrla.

**Dónde:** `src/lib/postulaciones/concurrencia.integration.test.ts:198-199` (empresa), `:213-214`
(estudiantes) y `:228` (admin). Los fixtures crean las cuentas con `verifiedAt: new Date()` y sin
`estadoCuenta`, así que quedan `PENDIENTE`. Después las rechazan dos cosas:

- la simulación de `getUsuarioAutenticado` (`:74-76`), que esta rama ya cambió para leer `estadoCuenta`;
- `bloquearCuentaActor`, que es real.

**Escenario.** La selección, las decisiones, postular, cancelar y suspender responden "No autorizado…".
Las pruebas de candados nunca ven a los dos escritores esperando ("Did not observe 2 simultaneous
PostgreSQL Lock waiters").

Es la suite que prueba los candados, el CAS y la cola de correos que esta rama reutiliza
(`bloquearCuentaCascada`, `bloquearCascadasCuenta`, `procesarCierreVacante`). Tal como está, no protege
contra regresiones. Además, la tarea 6.1 de `tasks.md` dice "vitest en verde", y eso solo es cierto sin
`JOBY_TEST_DATABASE_URL`.

**Evidencia:**

```
Tests  37 failed | 8 passed (45)
  12 × Error: Did not observe 2 simultaneous PostgreSQL Lock waiters.
  16 × AssertionError: expected false to be true          (select(f).success)
   1 × "error": "No autorizado: Debes ser el estudiante titular de la postulación."
   1 × "error": "Acceso denegado: Solo empresas aprobadas pueden calificar candidatos."
```

Con una cuenta creada como en el fixture, `seleccionarCandidatoService` responde
`{"success":false,"error":"No autorizado: Solo empresas aprobadas…"}`. Con `estadoCuenta: "ACTIVA"`
responde `success: true`.

La copia con los 3 fixtures corregidos da `44 passed | 1 failed`. La que falla es «a standalone
admin-produced company event…»: espera `procesados: 1` y procesa 2. Recibe además el `AVISO_EMPRESA`
(`postulacionId: null`) que deja «student self-suspension versus selection», porque `cleanup()` no lo
borra (`:144-148`). Ese camino es igual en `develop`, así que parece previo. No pude compararlo: la base de
prueba ya tiene la migración de KAN-45.

**Arreglo:**

1. Agregar `estadoCuenta: "ACTIVA"` en los tres `prisma.user.create` del fixture.
2. Agregar a `cleanup()` el borrado de los `OutboxEvento` con `postulacionId: null` dirigidos a
   `companyEmails`, de cualquier `tipo`.
3. Volver a correr la suite con la base, en UTC y en `America/Cancun`.

### 2. 🟠 Alto · Una vacante de una empresa desactivada se reabre cuando un estudiante seleccionado se da de baja (RN-CTA-11, DEC-011)

Confirmado al correr una prueba desechable contra la base de prueba.

**Dónde:**

- `src/lib/cuentas/desactivacion.ts:136-139`: `cerrarVacantesEmpresa` deja intactas las vacantes ya
  concluidas por otra causa, como `CUPO_CUBIERTO`.
- `src/lib/postulaciones/cascadasCuenta.ts:91-110`: `liberarPlazasPorSuspensionEstudiante` reabre toda
  vacante `CERRADA` con causa `CUPO_CUBIERTO` al liberar una plaza confirmada. Solo mira
  `estatus_verificacion`, no el estado de la cuenta de la empresa.

**Escenario:**

1. Una empresa cubrió su única plaza: la vacante queda `CERRADA` / `CUPO_CUBIERTO`, con el estudiante en
   `ACEPTADA` y la plaza `CONFIRMADA`.
2. La escuela desactiva a la empresa, por ejemplo por fraude. La vacante conserva `CUPO_CUBIERTO`.
3. El estudiante se da de baja en Configuración.
4. La vacante vuelve a `ABIERTA`, con `procesoConcluidoAt` y `causaConclusion` en `null`. Se cancela su
   `TrabajoCierre` y la empresa desactivada recibe «Plaza liberada: vacante reabierta».

Como la empresa sigue `APROBADA`:

- `esVisibleParaEstudiantes` muestra esa vacante a los estudiantes;
- `postularVacanteAction` acepta postulaciones a una empresa que no puede entrar y no va a responder.

Esto contradice «sus vacantes se cierran» y «lo cerrado sigue cerrado». El segundo MR ocultará la
vacante, pero la vacante seguiría abierta en la base.

**Evidencia:**

```
TRAS DESACTIVAR {"estatus":"CERRADA","causaConclusion":"CUPO_CUBIERTO","procesoConcluidoAt":"2026-11-05T00:56:02.807Z"}
BAJA {"success":true}
TRAS BAJA {"estatus":"ABIERTA","causaConclusion":null,"procesoConcluidoAt":null} EMPRESA DESACTIVADA
```

**Arreglo.** En `liberarPlazasPorSuspensionEstudiante`, leer el estado de la cuenta de la empresa y no
reabrir ni avisar si no está activa:

```ts
vacante: { include: { empresa: { select: {
    nombre_comercial: true, estatus_verificacion: true,
    usuario: { select: { id: true, correo: true, estadoCuenta: true } },
} } } },
// ...
const empresaActiva = empresa.usuario.estadoCuenta === EstadoCuenta.ACTIVA;
if (!empresaActiva) continue; // la plaza se borra con la postulación; la vacante sigue cerrada
if (asignacion.estatus === "CONFIRMADA" && vacante.estatus === EstatusVacante.CERRADA && ...) { ... }
```

Falta la prueba de integración
`RN-CTA-11 la baja de un seleccionado no reabre la vacante de una empresa desactivada`.

Hay que revisar también cualquier otro camino que reabra o despause vacantes; hoy no encontré otro.

### 3. 🟡 Medio · La sección Estudiantes solo la protege el layout; `admin.estudiantes.ver` no se revisa (RN-ADM-09, DEC-045)

Confirmado al leer el código; no se pudo correr `next dev`.

**Dónde:**

- `src/app/admin/(dashboard)/estudiantes/page.tsx:12-43` y `estudiantes/[id]/page.tsx:16-34` consultan
  Prisma sin sesión ni permiso propios.
- `src/lib/permisosAdmin.ts:14,39` define `admin.estudiantes.ver`, pero ningún archivo lo usa.
- En cambio, `moderacion/page.tsx:17-30` sí revisa sesión, rol y permiso en la página.

**Escenario.** Con el renderizado parcial del App Router, en una navegación el servidor solo renderiza los
segmentos que cambian. El encabezado `Next-Router-State-Tree` dice cuáles tiene el cliente. Una petición
RSC que diga que ya tiene el layout `(dashboard)` puede recibir solo la página, sin pasar por el
`redirect`.

La página nueva trae nombre, matrícula y correo de todos los estudiantes. La ficha trae también el motivo
de la desactivación. La documentación de Next lo advierte: «be cautious when doing checks in Layouts…».

`/admin/empresas` ya tenía el mismo patrón; esta rama solo lo repite en una sección con más datos
personales.

**Arreglo.** Revisar sesión, rol y `puedeAcceder(…, "admin.estudiantes.ver")` en las dos páginas, como en
moderación, con un helper compartido (por ejemplo `exigirPermisoAdmin(accion)` que hace `redirect`).
Conviene hacer lo mismo en `/admin/empresas`, que ahora muestra el motivo de la desactivación.

### 4. 🟡 Medio · Con la sesión cortada, una pestaña abierta no lleva al login (RN-CTA-10)

Confirmado al leer el código.

**Dónde:**

- Las Server Actions sin sesión responden `{ error: "No autorizado" }` (por ejemplo
  `src/actions/perfil/cuenta.ts:21,144,194`) o «Tu cuenta ya no tiene permiso…» (`bloquearCuentaActor`).
- La consulta periódica de la campana se detiene en silencio con 401/403
  (`src/hooks/useNotificacionesLigeras.ts:83-85`, `return; // Sesión no activa`).

**Escenario.** RN-CTA-10 dice: «la siguiente acción que intente la manda al login con un mensaje claro».
Con esta rama solo pasa al **navegar**, porque los layouts redirigen y `/login` muestra el aviso.

Una empresa desactivada con el panel abierto que presiona "Rechazar" ve un toast «No autorizado» y se
queda en la pantalla. La prueba de punta a punta del techspec («las dos sesiones redirigen al login») solo
cubre la navegación.

**Arreglo (barato):** en `useNotificacionesLigeras`, con 401/403 hacer `window.location.assign("/login")`.
Las páginas del admin deben ir a `/admin/login` y las de la app a `/m/login`. Así cualquier pestaña del
panel llega al login con el motivo en unos 30 s. Si se prefiere no tocar el cliente, hay que ajustar el
texto de RN-CTA-10 a «la siguiente pantalla que abra».

### 5. ⚪ Bajo · El login firma con la versión de sesión leída después de comparar la contraseña

Confirmado al leer el código.

**Dónde:**

- `src/lib/auth/credenciales.ts:44-57` lee la cuenta y compara con bcrypt.
- Después, `src/actions/auth.ts:83` (`createSession`) llama a `signSessionToken`, que vuelve a leer
  `sesionVersion` (`src/lib/session.ts:20-23`).
- Lo mismo pasa en `src/app/api/v1/auth/login/route.ts:92`.

**Escenario.** Alguien con la contraseña vieja inicia sesión justo cuando el dueño la restablece:

1. `comprobarCredenciales` valida el hash viejo.
2. El restablecimiento confirma `sesionVersion + 1`.
3. `signSessionToken` lee la versión nueva.

El token resultante sigue sirviendo después del restablecimiento, que es justo lo que RN-CTA-17 quiere
impedir. La ventana dura lo que tarda bcrypt más un par de consultas, y el límite de intentos la acota.

**Arreglo:** firmar con la versión de la misma fila cuyo hash se comparó, por ejemplo
`createSession(user.id, user.sesionVersion)`, con un parámetro `sv` en `signSessionToken`. Si hubo un
restablecimiento en medio, el token nace ya cortado.

### 6. ⚪ Bajo · Todavía hay revisiones de estado con `verifiedAt`, y reactivar no revisa el rol (DEC-014)

Confirmado al leer el código.

**Dónde:** `src/app/empresa/(dashboard)/layout.tsx:18`, `empresa/(dashboard)/inicio/page.tsx:21`,
`perfil-empresa/page.tsx:17`, `empresa/perfil-empresa/editar/layout.tsx:17`, `paso-1/page.tsx:14`,
`paso-2/page.tsx:15`, `paso-3/page.tsx:15` y `perfil-estudiante-snapshot/[id]/page.tsx:40`.
`auth.md` y el techspec dicen que el estado se lee solo de `estadoCuenta`.

**Escenario.** Hoy coinciden, con una excepción que deja la migración:

1. `activo = false` y sin verificar pasa a `DESACTIVADA` con `verifiedAt = null`.
2. Si la escuela la reactiva, queda `ACTIVA` sin `verifiedAt`.
3. El layout de la empresa la manda a `/verificar-correo`, que exige `PENDIENTE`: queda en un bucle.

Además, `reactivarCuenta` (`src/lib/cuentas/desactivacion.ts:207-209`) no revisa el rol. Un admin que la
migración dejó `DESACTIVADA` se puede reactivar llamando a la acción con su id. No hay usuarios reales, así
que el riesgo es bajo.

**Arreglo:**

- Cambiar esos `!usuario.verifiedAt` por `usuario.estadoCuenta === "PENDIENTE"`.
- En `reactivarCuenta`, exigir rol de estudiante o empresa, igual que al desactivar.

### 7. ⚪ Bajo · "De inmediato" puede esperar hasta la tarea diaria

Confirmado al leer el código.

**Dónde:** `src/lib/cuentas/desactivacion.ts:230-236` y `:136-139`.

**Escenario:**

- **Vacante ocupada.** Si otra transacción tiene tomada la `Empresa`, por ejemplo un estudiante que
  postula en ese momento, `procesarLoteCierreVacante` responde `busy` (`SKIP LOCKED`) y el ciclo se
  detiene. Esos candidatos esperan la siguiente corrida diaria, hasta 24 h.
- **Vacante ya concluida.** Las vacantes ya concluidas por `CANCELADA_EMPRESA` con un trabajo de cierre
  pendiente no entran en `trabajosCierre`. Sus candidatos también esperan a la tarea diaria.

**Arreglo:**

- Ante `busy`, reintentar 2 o 3 veces con una espera corta.
- Agregar a `trabajosCierre` los trabajos activos de las vacantes que se saltan.

### 8. ⚪ Bajo · Avisos que faltan o sobran al desactivar

Confirmado al leer el código.

- **La campana de la empresa.** El aviso a la empresa por un seleccionado no disponible
  (`desactivacion.ts:85-88`) no sube `BandejaEstado.revision`. `NotificacionesListener` no se entera hasta
  otro cambio. `liberarPlazasPorSuspensionEstudiante` y el cierre por lotes sí la suben.
- **Correos a la empresa desactivada.** Al desactivar a una empresa no se omiten los
  `POSTULACION_DISPONIBLE` pendientes, dirigidos a la empresa. Al terminar la gracia, la cola le avisa
  «nueva postulación» de candidatos que el cierre ya rechazó. El procesador solo los omite si la
  postulación está `CANCELADA`.

### 9. ⚪ Bajo · Las acciones de la escuela no validan sus datos con zod (`services.md`)

Confirmado al leer el código.

**Dónde:** `src/actions/adminCuentas.ts:41-43` y `:56-60` usan `Number(usuarioId)` y `String(motivo)`.
Un id no numérico llega como `NaN` a `SELECT … WHERE id = NaN`. Prisma falla y el usuario ve el mensaje
genérico.

**Arreglo:**

```ts
z.object({ usuarioId: z.number().int().positive(), motivo: z.string().max(500) }).safeParse(...)
```

### 10. ⚪ Bajo · Código muerto y un estado del spec que quedó viejo

Confirmado al leer el código.

- **`sesionPermitida`** (`src/lib/auth/estadoCuenta.ts:14-16`) tiene su prueba, pero `session.ts` no la
  usa: revisa `EstadoCuenta.DESACTIVADA` por su cuenta. La prueba no prueba la sesión. Hay que usarla en
  `revisarSesionEnLaBase` o quitarla.
- **Un `useEffect` vacío** en `src/app/login/LoginClient.tsx:59-60`: `useEffect(() => {}, [aviso])`.
- **El estado de RN-CTA-14.** `docs/spec/01-cuentas.md:361` sigue diciendo «Código: 🟠 Parcial (el enlace
  cumple; no cierra las demás sesiones)», aunque esta rama ya lo hace.
- **Colores fijos.** `ETIQUETA/COLOR_ESTADO_CUENTA` (`etiquetasEstadoCuenta.ts:12-17`), las páginas de
  Estudiantes y `EstadoCuentaAdmin` usan colores fijos (`bg-white`, `text-gray-*`, `bg-red-50`…) en vez de
  tokens, y no tienen modo oscuro. Es igual que el resto del panel; queda anotado por `design-system.md`.

## Notas y observaciones (no son defectos de esta rama o son decisiones del PM)

- **Reactivar a quien había pedido su baja.** Si la escuela desactiva a alguien con `BAJA_SOLICITADA`, el
  borrado se cancela (DEC-011). Al reactivarla queda `ACTIVA` y nunca se borra, aunque había pedido irse.
  Conviene preguntarle al PM si debe volver a `BAJA_SOLICITADA` o pedírselo de nuevo.
- **El motivo de la desactivación se pierde al reactivar.** `estadoCuentaMotivo` se sobrescribe con el
  motivo opcional de la reactivación, o con `null` (`desactivacion.ts:217`). La escuela deja de ver por qué
  se desactivó. Es lo que dice el techspec mientras llega la bitácora (KAN-47).
- **La migración quita `activo` en el mismo paso.** El código de `develop` lee `activo`, así que entre
  `prisma migrate deploy` y el despliegue nuevo el login falla. Sin usuarios reales es aceptable; el PM
  debe aplicar la migración junto con el despliegue (KAN-26).
- **`estadoCuentaPorId` no tiene llave foránea**, y `estadoCuentaAt` de las cuentas existentes queda con la
  hora de la migración. La ficha muestra «Último cambio: <fecha de la migración>».
- **Una cuenta borrada da «Tu sesión se cerró. Si cambiaste tu contraseña…»** en `/login`, porque
  `revisarSesionEnLaBase` responde `"cerrada"` cuando la cuenta no existe. No engaña, pero no es exacto.
- **`/admin/login` no muestra el motivo de una sesión cortada**, por ejemplo tras restablecer la
  contraseña. Los admins no se desactivan, así que es menor.
- **Las acciones que no bloquean la cuenta del actor** (perfil, comunidad, chat) tienen una ventana de
  milisegundos: si pasaron `getSession()` justo antes de que se confirmara la desactivación, pueden
  terminar después. Las que importan para las cascadas (vacantes, postulaciones, selección, ofertas) sí
  bloquean con `bloquearCuentaActor`, así que se ordenan con la desactivación.

## Pruebas

**Qué está bien:**

- Casi todas las pruebas nuevas llevan el ID de la regla.
- `desactivacion.integration.test.ts` corre contra PostgreSQL de verdad:
  - estudiante: postulación cancelada, correo en la cola y reactivación sin reabrir;
  - empresa: vacante cerrada, candidatos rechazados con el mensaje neutro y el trabajo `COMPLETADO`.
- La prueba de `procesarCierreVacante` revisa que el mensaje neutro no diga «desactiv», «suspend» ni el
  nombre de la empresa.
- `session.test.ts` cubre la versión distinta, la cuenta desactivada, el token sin `sv` y el `Bearer`.

**Lo que falta, por importancia:**

1. **Arreglar los fixtures de `concurrencia.integration.test.ts`** (problema 1). Hoy esa suite no protege
   nada.
2. **`RN-CTA-11` la baja de un seleccionado no reabre la vacante de una empresa desactivada**, contra
   PostgreSQL (problema 2).
3. **Concurrencia de la desactivación**, con el patrón `overlap`/`waitLocks` de la suite: desactivar
   mientras la empresa selecciona o el estudiante postula. Ninguno de los dos debe quedar a medias ni
   dejar una postulación viva.
4. **`getSession()` real contra la base.** La integración solo compara `sv` con `sesionVersion`. Falta
   probar que:
   - el token firmado antes de desactivar da `null`;
   - sigue dando `null` tras reactivar;
   - un login nuevo sí sirve.
5. **Integración del estudiante seleccionado:** aviso y correo a la empresa, sin tocar la postulación.
6. **Integración de `BAJA_SOLICITADA` → desactivar:** se limpian `deletedAt` y `scheduledDeletionAt`, y
   `borrarCuentasProgramadas` ya no la borra.
7. **Candidatos en su gracia de 5 minutos:** el cierre los deja y la tarea diaria los rechaza con el mismo
   mensaje.
8. **El paso de datos de la migración.** Hoy solo se probó a mano. Falta un caso por rama del `CASE`:
   `activo=false`, `deletedAt`, admin sin verificar, verificada y pendiente.
9. **La sección Estudiantes:** que un no admin no la vea (problema 3), y la búsqueda por varias palabras.

## Qué está bien hecho

- **Una sola puerta.** `desactivarCuenta` y `reactivarCuenta` hacen todo en una transacción, con los
  bloqueos y el cierre por lotes que ya existían, en el orden del protocolo y sin ciclos con las demás
  transacciones que revisé.
- **`getSession()`.** Revisa en la base sin tocar sus 41 llamadas, y `react.cache` evita consultas repetidas
  en una misma petición. El `try` no envuelve `cookies()` ni `headers()`, como pide el comentario del
  build.
- **El aviso de cuenta desactivada** solo sale con la contraseña correcta y antes del aviso de acceso
  equivocado, así que no revela qué correos existen. "Reactivar cuenta" no reactiva lo que desactivó la
  escuela.
- **El paso de datos de la migración** respeta la prioridad correcta: desactivada, luego baja, luego
  activa. Los admins quedan activos (RN-CTA-03).
- **Las tareas diarias.** La purga de registros pendientes y el borrado programado filtran por
  `estadoCuenta`, también dentro de la transacción. Así una cuenta desactivada no se borra.
- **El panel.** Usa `useTransition`, el diálogo no se cierra mientras trabaja y el motivo es obligatorio.
  Muestra las consecuencias antes de confirmar y las acciones devuelven errores en español sin lanzar.
- **Sin regresiones** en:
  - el login por rol y `/m/login`: el cliente se mudó idéntico, salvo el aviso;
  - la baja y la reactivación del estudiante, con un `updateMany` condicionado;
  - el registro y la verificación de KAN-52;
  - `/api/v1`;
  - las semillas y `seed-admin`, que crean cuentas `ACTIVA`.
- **Lint.** No hay problemas nuevos frente a `develop`.

## Siguiente paso

1. Corregir los fixtures de la suite de concurrencia y su limpieza (problema 1). Correrla con la base.
2. Corregir la reapertura (problema 2) con su prueba de integración.
3. Revisar el permiso en las páginas de Estudiantes (problema 3), y decidir con el PM cómo se cumple
   «la siguiente acción la manda al login» (problema 4).
4. Los problemas bajos se pueden resolver en esta rama o anotarse como hallazgos.
5. Correr `npm run build` con una base temporal antes de marcar la tarea 6.3.

## Correcciones (2026-11-04)

Todos los problemas quedaron resueltos en la rama, salvo los colores del punto 10, que siguen el estilo
del resto del panel.

| # | Corrección | Prueba |
|---|---|---|
| 1 | Los tres fixtures de `concurrencia.integration.test.ts` crean cuentas `ACTIVA`, y `cleanup()` borra los `OutboxEvento` del `runKey`, incluidos los que tienen `postulacionId: null` | La suite pasa 45/45 contra PostgreSQL |
| 2 | `liberarPlazasPorSuspensionEstudiante` solo reabre una vacante si la cuenta de la empresa está `ACTIVA` | `RN-CTA-11 la baja de un seleccionado no reabre la vacante de una empresa desactivada` en `desactivacion.integration.test.ts`, que falla sin el arreglo |
| 3 | `exigirPermisoAdmin(accion)` (`src/lib/auth/exigirPermisoAdmin.ts`) en `/admin/estudiantes`, su ficha, `/admin/empresas` y su ficha | `exigirPermisoAdmin.test.ts` |
| 4 | Con 401/403, el sondeo de la campana del estudiante y el nuevo `<VigiaSesion>` del panel de la empresa llaman a `irAlLogin()`; `/login` dice por qué se cortó la sesión | `VigiaSesion.test.tsx` |
| 5 | El login (web y app) firma con la `sesionVersion` de la misma fila cuyo hash comparó | `auth.test.ts` (`createSession(3, 2)`) |
| 6 | Las 8 revisiones con `!verifiedAt` leen `estadoCuenta === "PENDIENTE"`; `reactivarCuenta` exige rol de estudiante o empresa | `desactivacion.test.ts` («una cuenta de admin no se reactiva por aquí») y las pruebas de las páginas de la empresa |
| 7 | Ante `busy`, el cierre inmediato reintenta 3 veces con espera creciente; las vacantes ya concluidas por otra causa suman su trabajo de cierre activo | Tres casos nuevos en `desactivacion.test.ts` |
| 8 | El aviso a la empresa por un seleccionado sube `BandejaEstado.revision`; al desactivar se omiten los correos `PENDIENTE` o `ERROR` dirigidos a la cuenta | `desactivacion.test.ts` |
| 9 | `adminCuentas.ts` valida con zod (`usuarioId` entero positivo, `motivo` de hasta 500) | `adminCuentas.test.ts` |
| 10 | Se quitó `sesionPermitida` y el `useEffect` vacío; RN-CTA-14 queda ✅ | — |

**Lo que queda fuera de esta rama:**

- **Para el PM:** si reactivar a quien había pedido su baja la devuelve a `BAJA_SOLICITADA`. El spec dice
  `ACTIVA`.
- **Pruebas de la sección «Lo que falta»:** quedan pendientes las de concurrencia de la desactivación,
  `getSession()` contra la base y el paso de datos de la migración. Las cubren hoy la prueba de punta a
  punta y la prueba manual de la migración.

**Verificación después de las correcciones:**

- `vitest` en UTC y `America/Cancun`;
- las tres suites `*.integration.test.ts` contra la base temporal;
- `tsc`, lint (458, igual que `develop`) y `npm run build`;
- `prisma migrate status`.
