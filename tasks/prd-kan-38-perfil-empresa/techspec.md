# Techspec · KAN-38 · Editar el perfil de una empresa aprobada, su correo y su constancia fiscal

PRD: `prd.md`. Reglas: RN-EMP-11, RN-EMP-12, RN-EMP-16.

## Resumen

Son tres partes independientes, en el mismo MR:

1. **Edición de la aprobada.**
   - Nueva capacidad `empresaEditaPerfilPublico` en `transicionesEmpresa.ts`, usada por las acciones del perfil
     público y por las pantallas.
   - Mínimos de DEC-017 y DEC-070 revisados en el servidor.
2. **Cambio de correo y de nombre comercial.**
   - Tabla nueva `CambioCorreoPendiente` para el código.
   - Módulo `src/lib/empresas/cambioCorreo.ts` (empresa y admin) y `src/lib/empresas/nombreComercial.ts`.
   - Acciones en `src/actions/cuentaEmpresa.ts` (empresa) y `src/actions/adminCuentaEmpresa.ts` (admin).
   - Constantes sin dependencias en `src/lib/empresas/cuentaLimites.ts` y `accionesBitacora.ts`, para que los
     componentes de cliente y el historial no arrastren el correo ni Prisma.
   - Página `/empresa/cuenta` y componentes del panel.
3. **CSF.**
   - Bitácora en la descarga y en la revisión.
   - Trabajo diario `constanciasSinEnviar`.
   - Historial en la ficha (`src/lib/empresas/historialEmpresa.ts`).

## Base de datos

Migración `kan38_cambio_correo`:

```prisma
// RN-EMP-16 (DEC-018): cambio de correo pedido por la empresa. Un renglón por cuenta; guarda la escalera de
// reenvíos aunque se cancele o cambie el correo nuevo. Se borra al confirmar, o en la tarea diaria cuando
// pasaron más de 48 horas del último envío.
model CambioCorreoPendiente {
  usuarioId        Int      @id
  correoNuevo      String
  codigoHash       String   // HMAC del código (clave derivada de SESSION_SECRET), nunca el código
  expiraAt         DateTime
  intentosFallidos Int      @default(0)
  reenvios         Int      @default(0)
  ultimoEnvioAt    DateTime
  createdAt        DateTime @default(now())

  usuario User @relation(fields: [usuarioId], references: [id], onDelete: Cascade)

  @@index([ultimoEnvioAt])
}
```

- `User` agrega la relación `cambioCorreoPendiente CambioCorreoPendiente?`.
- La migración se escribe con `prisma migrate diff`, dentro de un solo `BEGIN … COMMIT`.
- **Bitácora** (`BitacoraAdmin`, sin cambios en la base):

  | accion | actorTipo | objetivo | antes / despues |
  |---|---|---|---|
  | `EMPRESA_CORREO_CAMBIADO` | EMPRESA o ADMIN | EMPRESA (`Empresa.id`) | `{ correo, contacto: { nombre, apellidoPaterno, apellidoMaterno, cargo } }` |
  | `EMPRESA_NOMBRE_COMERCIAL_CAMBIADO` | ADMIN | EMPRESA | `{ nombreComercial }` |
  | `CSF_REVISADA` | ADMIN | EMPRESA | `despues: { resultado }` |
  | `CSF_DESCARGADA` | ADMIN | EMPRESA | — |
  | `CSF_BORRADA_SIN_ENVIAR` | SISTEMA | EMPRESA | `antes: { subidaAt }` |

  `bitacora.ts` agrega `ACTOR_EMPRESA` y `OBJETIVO_EMPRESA`. Las cuentas de empresa no se borran (RN-CTA-13); el
  único borrado posible es el de un registro sin verificar, que no puede tener estas filas.

## Parte 1 · Edición de la aprobada (RN-EMP-11)

`src/lib/transicionesEmpresa.ts`:

```ts
/** RN-EMP-11: la aprobada también edita su perfil público (descripción, logo, banner, fotos, web, redes, teléfono). */
export const empresaEditaPerfilPublico = (estatus) => empresaEditable(estatus) || estatus === "APROBADA";
/** DEC-017, DEC-070: la aprobada no deja vacía la descripción ni quita el logo ni su última foto. */
export const exigePerfilPublicoCompleto = (estatus) => estatus === "APROBADA";
```

`src/actions/perfilEmpresa.ts`:

- **Siguen con `empresaEditable`:** `guardarPaso1Empresa`, `guardarConstanciaFiscal` y `guardarPaso2Empresa`.
- **Nueva `guardarTelefonoEmpresa(data)`:**
  - acepta `{ telefono_contacto }` (10 dígitos o vacío);
  - en cualquier estado que edite el perfil público, actualiza solo el teléfono, con la misma condición
    optimista.
- **Pasan a `empresaEditaPerfilPublico`:**
  - `guardarPaso3Empresa`, `actualizarLogoEmpresa`, `actualizarBannerEmpresa`;
  - `eliminarBannerEmpresa`, `agregarFotoEmpresa`, `eliminarFotoEmpresa`, `eliminarLogoEmpresa`.
- **Con `exigePerfilPublicoCompleto`:**
  - `guardarPaso3Empresa` rechaza la descripción vacía («Tu empresa está verificada: la descripción no puede
    quedar vacía.»);
  - `eliminarLogoEmpresa` rechaza («…puedes cambiar el logo, pero no quitarlo.»);
  - `eliminarFotoEmpresa` rechaza si es la única («…debe quedar al menos una foto. Sube la nueva antes de quitar
    la última.»).
  - La condición `fotos_empresa: { equals }` ya impide que dos borrados en paralelo dejen cero fotos.

**Pantallas:**

- **`editar/layout.tsx`:** entra con `empresaEditaPerfilPublico`. En la aprobada, el título es «Editar perfil».
- **`paso-1/page.tsx`:**
  - en la aprobada, `FormPaso1Empresa` recibe `soloLectura`: datos en texto, sin CSF, con el aviso de Vinculación
    y el botón «Siguiente»;
  - en los estados editables se agrega, junto a la CSF, el aviso de los 30 días.
- **`paso-2/page.tsx`:** en la aprobada, `FormPaso2Empresa` recibe `soloTelefono`. El contacto se ve en texto, con
  el aviso de «Cuenta», y solo se guarda el teléfono.
- **`paso-3`:** en la aprobada, `FormPaso3Empresa` recibe `perfilCompleto`:
  - la descripción es obligatoria en el esquema del cliente;
  - `AvatarEmpresa` recibe `puedeQuitar={false}`;
  - sin X en la última foto.
- **`perfil-empresa/page.tsx`:**
  - en la aprobada, el botón es «Editar perfil» y lleva a `paso-3`;
  - los enlaces «+ Añadir …» del perfil público usan `empresaEditaPerfilPublico`.
- **`ProfileHeaderEditor`:** `editable` sigue la nueva capacidad, y `puedeQuitarLogo` sigue la contraria a
  `exigePerfilPublicoCompleto`.
- **`AlertsInterceptor` y `inicio/page.tsx`:** textos nuevos. El aviso de la aprobada a la que le falta algo
  enlaza a «Editar perfil».

## Parte 2 · Cambio de correo y nombre comercial (RN-EMP-16)

### `src/lib/empresas/cambioCorreo.ts`

**Constantes y textos.** Usa `MINUTOS_CODIGO`, `MAX_INTENTOS_CODIGO`, `esperaDeReenvioMs`, `reenviosAgotados` y
`segundosParaReenviar` de `codigoVerificacion.ts`. Los textos:

- `correoCodigoCambio(nombreComercial, codigo)`;
- `avisoCorreoAnterior(nombreComercial, fecha, porEscuela)`;
- `correoCrearContrasena(nombre, nombreComercial)`.

**`solicitarCambioCorreo(usuarioId, { correoNuevo, password }, ahora)`:**

1. Valida el correo con `correoSchema`.
2. Revisa la contraseña con un límite de intentos. Usa `reservarIntento("cambio-correo:<usuarioId>",
   NIVEL_CONEXION)`, la regla del login: 10 fallos en 15 minutos dan 15 minutos de espera. La contraseña se
   compara con `bcrypt`.
3. Rechaza:
   - el mismo correo;
   - un correo en uso en cualquier `User` («Ese correo ya está en uso en Joby.»);
   - la espera de reenvío vigente: la escalera vive en el renglón aunque cambie el correo o se cancele.
4. **Upsert condicionado.** Si el renglón existe, `updateMany` con
   `where { usuarioId, reenvios, ultimoEnvioAt }`, igual que `reenviarCodigo`, para que la espera valga en
   paralelo. Si no existe, `create`; un P2002 responde «Ya te enviamos un código».
   - Datos: `codigoHash = huella("cambio-correo:codigo", codigo)`, `expiraAt = ahora + 15 min`,
     `intentosFallidos = 0`, y `reenvios` + 1, o 0 si se agotó la escalera y pasaron las 24 horas.
5. Envía el código con `sendEmail` al correo nuevo. Si falla, responde error; el renglón queda y la espera corre,
   como en el registro.

**`reenviarCodigoCambio(usuarioId, ahora)`:** el mismo camino, con el correo nuevo guardado y sin pedir otra vez
la contraseña. Exige un renglón vigente o recién vencido.

**`cancelarCambioCorreo(usuarioId)`:** `expiraAt = now` (conserva la escalera).

**`confirmarCambioCorreo(usuarioId, { codigo, nombre, apellidoPaterno, apellidoMaterno, cargo, autorizado }, ahora)`:**

1. Valida los datos del contacto con el esquema del Paso 2 y exige `autorizado === true`.
2. **El intento se cuenta antes de comparar,** como RN-CTA-04: `updateMany` con
   `where { usuarioId, intentosFallidos < 5, expiraAt > ahora }` y `increment`. Si `count = 0`, se lee el renglón
   para decir «vencido», «agotado» o «no hay cambio pendiente».
3. Compara con `timingSafeEqual` sobre los HMAC. Si no coincide: «El código no es correcto. Te quedan N
   intentos.».
4. **Transacción** con `ejecutarTransaccionSeleccion`:
   - **cuenta:** `User FOR UPDATE`; debe ser EMPRESA y ACTIVA;
   - **Empresa:** `FOR UPDATE`;
   - **el renglón:** `FOR UPDATE`; debe tener el mismo `codigoHash` y seguir vigente, si no «El código ya se usó o
     venció»;
   - `aplicarCambioCorreo(tx, { usuario, empresa, correoNuevo, contacto, actor: EMPRESA })`.
5. Fuera de la transacción: `enviarEnlaceCrearContrasena(correoNuevo, …)`. La contraseña ya se reemplazó con una
   al azar y la sesión actual también quedó cerrada (PM, 2026-11-18, tras la revisión); la pantalla lleva a
   iniciar sesión.

**`aplicarCambioCorreo(tx, …)`** (compartida con el admin):

- `user.update`: `correo`, `sesionVersion` + 1 y un `password_hash` nuevo al azar, calculado fuera de la
  transacción (los dos caminos). Un P2002 responde «Ese correo ya está en uso en Joby.».
- `empresa.update`: nombre, apellidos y cargo (`toTitleCase`), `contactoAutorizado = true`,
  `contactoAutorizadoAt = ahora`.
- `outboxEvento.updateMany`: las filas `PENDIENTE` del correo anterior pasan al correo nuevo.
- `passwordResetToken.deleteMany` del correo anterior.
- `cambioCorreoPendiente.deleteMany` de la cuenta.
- `bitacoraAdmin.create`: `EMPRESA_CORREO_CAMBIADO`, con antes y después.
- `outboxEvento.create`: aviso al correo anterior, con clave `correo-cambiado:<registro.id>`.

**`cambiarCorreoPorAdmin(adminUsuarioId, empresaId, datos)`:**

- **Datos:** correo nuevo, contacto, motivo (obligatorio, hasta 500), y `confirmado === true`.
- **Transacción:**
  - admin `FOR SHARE` (`bloquearCuentaActor`), con el permiso `admin.empresas.correo.cambiar`;
  - cuenta de la empresa `FOR UPDATE`; debe ser ACTIVA;
  - Empresa `FOR UPDATE`;
  - `aplicarCambioCorreo` con actor ADMIN y el motivo.
- **Después de confirmar:** `enviarEnlaceCrearContrasena(correoNuevo)` hace el upsert del `PasswordResetToken`
  (15 minutos, RN-CTA-14) y llama a `sendEmail`. Si falla, la acción lo dice: «El correo cambió, pero no se pudo
  enviar el enlace. La empresa puede usar «¿Olvidaste tu contraseña?».».

### `src/lib/empresas/nombreComercial.ts`

**`cambiarNombreComercial(adminUsuarioId, empresaId, nombre, motivo)`:**

- **Datos:** nombre de 2 a 120 caracteres, distinto del actual; motivo obligatorio.
- **Transacción:**
  - admin `FOR SHARE`, con el permiso `admin.empresas.nombre.cambiar`;
  - Empresa `FOR UPDATE`; `updateMany` optimista;
  - bitácora;
  - aviso a la empresa por la cola (`nombre-comercial:<registro.id>`).

### Acciones

- **`src/actions/cuentaEmpresa.ts`:** `solicitarCambioCorreoAction`, `reenviarCodigoCambioAction`,
  `cancelarCambioCorreoAction` y `confirmarCambioCorreoAction`. Cada una:
  - lee la sesión con `getUsuarioAutenticado({ rolesPermitidos: [EMPRESA] })`;
  - devuelve `{ ok, mensaje }` o `{ error }`;
  - revalida `/empresa`.
- **`src/actions/adminCuentaEmpresa.ts`:** `cambiarCorreoEmpresaAction` y `cambiarNombreComercialAction`.
  - Mensajes de error con `mensajeError`.
  - Revalidan `/admin/empresas/<id>`, `/empresa` (layout), el perfil público, `/vacantes` y `/inicio`.

### Pantallas

- **`/empresa/(dashboard)/cuenta/page.tsx`** (server): el correo, el contacto y el cambio pendiente vigente, si lo
  hay. Rinde `CambioCorreoEmpresa`.
- **`CambioCorreoEmpresa.tsx`** (cliente): los pasos «Enviar código» y «Confirmar cambio», con «Reenviar código» y
  «Cancelar». Usa `useTransition`, `toast` y `router.refresh()`.
- **`SidebarEmpresa`:** enlace «Cuenta» con el ícono `UserCog`.
- **Panel, `src/components/admin/CuentaEmpresaAdmin.tsx`** (cliente): datos de la cuenta y los diálogos
  «Cambiar correo» y «Cambiar nombre comercial». Se muestra según los permisos que calcula la página.
- **Panel, `src/components/admin/HistorialEmpresaAdmin.tsx`** (server): las filas de
  `historialEmpresa(empresaId)`.

## Parte 3 · CSF (RN-EMP-12)

- **Descarga (`constancia-fiscal/route.ts`):**
  - antes de responder el PDF, `bitacoraAdmin.create` con `CSF_DESCARGADA`, el admin y la empresa;
  - si falla, responde 500 sin el PDF.
- **Revisión (`revisarConstanciaFiscal`):** en la misma transacción, `CSF_REVISADA` con el resultado.
- **`src/lib/tareaDiaria/constanciasSinEnviar.ts`:**
  - **corte:** `inicioDelDiaEnChetumal(sumarDias(hoy, 1 - 30))`;
  - **lote:** `documentoVerificacionEmpresa.findMany` con archivo, resultado PENDIENTE, `archivoSubidoAt < corte`
    y empresa en SIN_ENVIAR o REQUIERE_CAMBIOS;
  - **por documento,** en una transacción:
    - Empresa `FOR UPDATE`; se vuelve a leer el documento y el estado;
    - si sigue igual, se borran `archivoBase64` y `archivoSubidoAt`;
    - se registra `CSF_BORRADA_SIN_ENVIAR` como SISTEMA.
  - Va después de `registrosSinVerificar` en `TRABAJOS`.
- **`src/lib/tareaDiaria/cambiosCorreoVencidos.ts`:** borra los renglones de `CambioCorreoPendiente` cuyo último
  envío pasó hace más de 48 horas. Pasadas las 24 horas, la escalera ya vuelve a empezar.

## Historial (`src/lib/empresas/historialEmpresa.ts`)

`historialEmpresa(empresaId)`:

- lee las filas de la bitácora con objetivo EMPRESA y esas cinco acciones, de la más nueva a la más vieja (hasta
  50);
- las convierte en `{ id, fecha, quien, titulo, detalle, motivo }`;
- `quien` es el nombre del admin, «La empresa» o «Sistema».

## Pruebas

- **Unitarias con mocks de Prisma:**
  - `transicionesEmpresa`;
  - las acciones de `perfilEmpresa`: aprobada, mínimos y teléfono;
  - `cambioCorreo`: solicitud, espera, contraseña, código y confirmación;
  - `nombreComercial`, `historialEmpresa` y `constanciasSinEnviar`;
  - la ruta de descarga y `revisarConstanciaFiscal`;
  - las acciones de cuenta y del admin.
- **Componentes:** `CambioCorreoEmpresa`, `CuentaEmpresaAdmin`, `HistorialEmpresaAdmin`, `FormPaso1Empresa` (solo
  lectura), `FormPaso2Empresa` (solo teléfono), `FormPaso3Empresa` (mínimos), las páginas del perfil y de
  «Cuenta», y `layout.test.tsx`.
- **Integración con PostgreSQL** (`src/lib/empresas/cambioCorreo.integration.test.ts`):
  - el cambio completo por la empresa: correo, sesión, cola, token y bitácora;
  - el código equivocado y los 5 intentos en paralelo;
  - el correo ya en uso;
  - el cambio por el admin: contraseña nueva y token creado;
  - el cambio cruzado con una desactivación;
  - el borrado de la CSF a los 30 días;
  - la descarga y las dos revisiones en el historial.

## Riesgos

- **Los avisos por la cola salen en la siguiente corrida diaria** hasta que llegue KAN-29. El código y el enlace
  no esperan.
- **El cambio de correo por la empresa no revisa si el correo nuevo es institucional:** las empresas se registran
  con cualquier correo (RN-CTA-02).
