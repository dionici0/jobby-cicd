# 01 · Cuentas

Registro, verificación por correo, inicio de sesión, sesión, recuperación de contraseña y baja de
cuentas para los tres roles.

## Resumen

- El registro de estudiante y el de empresa funcionan; desde KAN-32 la empresa vuelve a registrarse con
  cualquier correo válido (HZ-01) y el servidor valida todos los datos (HZ-10).
- Desde KAN-52 el login y el código de verificación tienen límite de intentos, no revelan qué correos
  existen y solo redirigen dentro de Joby (HZ-06, HZ-08, HZ-11, HZ-84). La pantalla del código solo la
  usa el dueño del registro (HZ-93, HZ-94, HZ-95). HZ-05 se resolvió en KAN-31,
  y HZ-07 y HZ-10 en KAN-32.
- Desde KAN-45 la escuela desactiva y reactiva cuentas de estudiantes y empresas desde su panel, y las
  sesiones se cortan al desactivar o al cambiar la contraseña (HZ-32). El estado de la cuenta vive en
  una sola columna (DEC-014). Una cuenta desactivada o dada de baja no se muestra en ninguna pantalla, y
  donde hay historial aparece como "Usuario no disponible" (RN-GEN-05).
- Darse de baja como estudiante **borra sus postulaciones** (HZ-31).
- No existe la baja de empresa ni de admin.

**Decisiones (2026-10-20):** las 10 preguntas de este dominio están respondidas (DEC-004 a DEC-014).
Las reglas pasaron a 🟢 (las que estaban por ratificar, con DEC-073). El 2026-10-23 se aclararon
RN-CTA-06 (DEC-074) y el aviso de acceso equivocado (DEC-075). Queda por confirmar con
Vinculación si la UT desactiva los correos de egresados (DEC-004, P-GEN-04).

## 1. Cómo funciona hoy

### 1.1 Registro de estudiante — `src/actions/registro.ts`, `src/app/registro/page.tsx`
1. Captura nombre, apellidos, correo, matrícula, carrera, estatus académico (`ACTIVO` o `EGRESADO`),
   periodo (solo `ACTIVO`), contraseña y aceptación de términos.
2. El formulario y el servidor validan con los mismos esquemas zod (`src/lib/registro/esquemas.ts`):
   - correo institucional, sin espacios y en minúsculas;
   - contraseña de 8 caracteres o más;
   - matrícula de 10 dígitos, escrita dos veces: la confirmación no acepta pegar ni soltar texto y no se
     guarda en el borrador (RN-CTA-20, DEC-082);
   - estatus `ACTIVO` (con cuatrimestre del 1 al 11) o `EGRESADO`;
   - nombre, apellido y una carrera que exista.

   Si algo falla, no se crea nada y la respuesta dice qué falta (RN-CTA-07, KAN-32).
3. Crea `User` + `Estudiante` y genera un OTP de 6 dígitos válido 15 minutos; deja una cookie
   `registro_pendiente` firmada y envía el correo directamente (sin cola). El botón del correo lleva a
   iniciar sesión, no a la pantalla del código, y el correo dice «Si no fuiste tú, ignora este correo.»
   (DEC-079, KAN-52).
4. Si el correo ya existe **sin verificar**, no cambia nada (RN-CTA-06, KAN-52):
   - con la misma contraseña, lleva a la pantalla del código; si el código ya no sirve, pide uno nuevo
     con la espera de reenvío vigente;
   - con otra contraseña dice "Este correo ya está registrado en Joby.", como con una cuenta
     verificada. No reenvía nada ni da acceso a la pantalla del código.

   Con una cuenta verificada también se revisa la contraseña, y siempre dice lo mismo. Así un registro
   pendiente y una cuenta verificada tardan lo mismo y cuentan igual en el límite del login
   (RN-CTA-18); el registro no revela cuál es cuál.
5. Si la matrícula es de otro registro sin verificar (RN-CTA-06, DEC-074):
   - con el código vencido, o ya borrado al vencer, borra esa cuenta y continúa;
   - con el código vigente, no continúa y muestra un aviso que no revela el otro correo.
6. El borrador del formulario en `sessionStorage` no guarda la contraseña (HZ-20).
7. "Modificar correo" regresa al formulario sin borrar el registro anterior.
8. «Continuar» solo pasa al siguiente paso; la cuenta se crea únicamente con «Finalizar y Crear Cuenta»,
   en el último. Antes, al volver al paso 2 con el paso 3 ya lleno, un clic en «Continuar» la creaba, y en
   los dos registros también un doble clic (HZ-100, resuelto en KAN-54). Un clic en los 600 ms después de
   llegar al último paso se ignora, y el foco pasa al título del paso.

### 1.2 Registro de empresa — `src/actions/registroEmpresa.ts`
1. Captura nombre comercial, contacto (nombre, cargo), correo, contraseña; RFC opcional.
2. En el paso 1, `verificarCorreoDisponibleRegistro` acepta cualquier correo válido y revisa que no esté
   registrado (RN-CTA-02, KAN-32). Con el correo de un registro pendiente, recibe también la contraseña y
   hace lo mismo que el punto 4 del registro de estudiante (KAN-52).
3. La empresa nace en `SIN_ENVIAR`.
   - El servidor valida con zod la contraseña, el nombre comercial, el contacto, el cargo y el RFC (con
     formato válido si se escribe).
   - Guarda el correo sin espacios y en minúsculas.
   - Con el RFC de otro registro sin verificar pasa lo mismo que con la matrícula (RN-CTA-06).

### 1.3 Verificación de correo (OTP) — `src/lib/registro/codigoVerificacion.ts`
- Código de 6 dígitos, 15 minutos. Reenvío con espera escalonada: 1 min → 5 min → 15 min → 1 h → 24
  horas. Pasadas las 24 horas, la espera vuelve a empezar desde 1 minuto (DEC-078).
- El código deja de servir al quinto intento fallido; un código nuevo vuelve a dar 5 (RN-CTA-04, KAN-52).
  El login ya no reinicia el código ni la espera de reenvío (HZ-06).
- **Quién llega a la pantalla del código (KAN-52, HZ-93, HZ-95).** Solo quien demuestra que el registro
  es suyo, de una de estas formas (`src/lib/registro/accesoPendiente.ts`):
  - la cookie `registro_pendiente` firmada, que dura 15 minutos y la ponen el registro, el login con la
    contraseña correcta y el reenvío;
  - una sesión abierta de esa cuenta sin verificar.

  El botón del correo lleva a `/login` (con la pestaña de empresa si es una empresa). En el navegador
  donde se registró, el middleware lo manda directo a la pantalla del código; en otro, hay que iniciar
  sesión. Para verificar hacen falta el código y la contraseña a la vez, así que quien solo tiene el
  correo no puede verificar un registro que hizo otra persona (DEC-079, HZ-97).

  `?email=` ya no sirve. Sin acceso, Joby manda a `/login` con el aviso "Inicia sesión para terminar de
  verificar tu correo." (texto provisional). Verificar, reenviar y "Modificar correo" toman el correo del
  acceso, no del navegador, y no revelan el rol ni si un correo tiene un registro pendiente (HZ-94).
- Si la cookie `registro_pendiente` no sirve, porque su correo no existe, ya está verificado o la cookie
  es vieja, `/verificar-correo/limpiar` la borra y regresa a `/`, `/login` o `/registro` (HZ-14, KAN-32).
- En la app (`/api/v1`), el login de una cuenta sin verificar devuelve `tokenVerificacion`, y
  `verify-otp` y `verify-otp/reenviar` lo piden en lugar del correo.

### 1.4 Inicio de sesión — `src/actions/auth.ts`, `src/lib/auth/credenciales.ts`
Orden de comprobaciones (KAN-52):
1. Campos completos.
2. Acceso válido: `estudiante`, `empresa` o `admin`; si falta, `estudiante` (HZ-84).
3. Límite de intentos (RN-CTA-18).
4. Contraseña. Con un correo inexistente también se compara contra un hash de relleno.
5. **Rol del acceso**: el aviso de acceso equivocado solo sale con la contraseña correcta (DEC-075).
6. `deletedAt`: ofrece reactivar.
7. `verifiedAt`: manda a verificar con la cookie firmada.

**No revisa `activo` ni el estado de la empresa.** Busca el correo sin espacios y en minúsculas, en la
web y en la app (KAN-32). "Reactivar cuenta" y `/api/v1/auth/login` usan las mismas comprobaciones.

Después: el estudiante vuelve a la vacante que quería si había intención de postularse (D-01). Si no,
sigue `?redirect` solo si es una ruta interna; si no lo es, va a su panel por rol (RN-CTA-09,
`src/lib/rutaInterna.ts`).

### 1.5 Sesión — `src/lib/session.ts`
- JWT `{ userId, sv }` de 7 días en cookie httpOnly (también acepta `Authorization: Bearer` para móvil).
  `sv` es la versión de sesión de la cuenta (`User.sesionVersion`).
- **Se puede cortar (KAN-45):** `getSession()` revisa en la base, una vez por petición, que la cuenta no
  esté desactivada y que `sv` siga siendo su versión. La versión sube al desactivar la cuenta y al
  cambiar o restablecer la contraseña, así que todas las sesiones abiertas dejan de servir en la web y
  en la app (RN-CTA-10, RN-CTA-17). Cerrar sesión solo borra la cookie del navegador actual.
- Si este navegador trae una sesión cortada, `/login` y `/m/login` dicen por qué: «Tu cuenta está
  desactivada…» o «Tu sesión se cerró. Si cambiaste tu contraseña, entra con la nueva.»
- `getUsuarioAutenticado` (`src/lib/auth/requireUser.ts`) y `bloquearCuentaActor` revisan
  `estadoCuenta` y el rol.
- La firma usa `SESSION_SECRET`, sin clave de respaldo: sin ella la app no compila ni arranca
  (RN-CTA-15, KAN-31).

### 1.6 Recuperación de contraseña — `src/actions/recovery.ts`
Token aleatorio guardado como hash, válido 15 minutos, un solo uso, espera de 2 minutos entre
solicitudes. Desde KAN-45 cierra todas las sesiones abiertas (RN-CTA-17).

### 1.7 Baja y ciclo de vida
| Quién | Qué existe hoy |
|---|---|
| Estudiante | Puede **suspender** su cuenta con su contraseña (`suspenderCuentaEstudiante`): cancela sus postulaciones en proceso sin borrarlas, avisa a las empresas en su campana y programa el borrado definitivo a 15 días. Puede reactivar antes (KAN-34, RN-CTA-12) |
| Empresa | ⬜ No puede darse de baja |
| Admin | ⬜ No hay baja. Los admins se crean solo con `src/scripts/seed-admin.ts`, que exige `ADMIN_EMAIL` y `ADMIN_PASSWORD`: no hay contraseña por defecto y no la muestra en pantalla (KAN-31) |
| La escuela sobre otros | Desactiva y reactiva cuentas de estudiantes y empresas desde la sección Estudiantes y la ficha de la empresa (KAN-45, RN-CTA-11). No da de baja a nadie |

El borrado definitivo lo hace la tarea diaria (`/api/cron/diaria`, RN-NOT-09) en la primera corrida
cuya fecha de Chetumal es la de la baja programada; cada cuenta se borra por separado, así que una que
falla no detiene a las demás (KAN-28). Probablemente falla para estudiantes con relaciones que impiden
borrar (HZ-37, KAN-34).

## 2. Estados de una cuenta

### 2.1 Antes de KAN-45

| Estado | Cómo se llega | Puede iniciar sesión | Qué puede hacer |
|---|---|---|---|
| Registro pendiente | Se registró y no verificó | Lo manda a verificar | Reenviar código. Se borra a los 7 días del último código (RN-CTA-05). Nadie más lo modifica ni lo cancela; con el código vencido, un registro nuevo con su matrícula o RFC lo reemplaza (RN-CTA-06) |
| Verificada y activa | Verificó el OTP | Sí | Todo lo de su rol |
| Estudiante suspendido | Se dio de baja | Ofrece reactivar | Con una sesión ya abierta aún navega su panel; no puede postular ni usar chat |
| Borrado | Tarea diaria, el día 15 | — | Desde KAN-28; puede fallar por relaciones (HZ-37) |
| `activo = false` | ⬜ Nada lo asigna | ⚠️ Sí entra | Comportamiento inconsistente por pantalla (HZ-32) |

No existía una columna de estado: se deducía de `verifiedAt`, `deletedAt`, `scheduledDeletionAt` y
`activo` combinados.

### 2.2 Desde KAN-45 (DEC-014)

Una sola columna `estadoCuenta` en `User`; cada cuenta está en un solo estado. "Borrada" no es un
estado: el registro deja de existir.

| `estadoCuenta` | Cómo se llega | ¿Puede entrar? | Siguiente estado posible |
|---|---|---|---|
| `PENDIENTE` | Se registra | No; lo manda a verificar | `ACTIVA` (escribe el código) · borrada a los 7 días (RN-CTA-05) |
| `ACTIVA` | Verifica su correo, reactiva o la escuela la reactiva | Sí | `BAJA_SOLICITADA` · `DESACTIVADA` |
| `BAJA_SOLICITADA` | El estudiante se da de baja | Solo para reactivar (15 días) | `ACTIVA` · borrada el día 15 (RN-CTA-19) · `DESACTIVADA` (cancela el borrado) |
| `DESACTIVADA` | La escuela la desactiva con motivo | No | `ACTIVA` (la escuela la reactiva) |

Junto a la columna se guardan la fecha del último cambio (`estadoCuentaAt`) y, si lo hizo la escuela,
el motivo y el admin (`estadoCuentaMotivo`, `estadoCuentaPorId`). El historial completo de cambios
administrativos queda en la bitácora (RN-ADM-07): desde KAN-47, desactivar y reactivar también. `verifiedAt`, `deletedAt` y
`scheduledDeletionAt` quedan como fechas; el estado se lee solo de `estadoCuenta`. La migración
`20261105001024_kan45_estado_cuenta` pasó las cuentas existentes y quitó `activo`. Si la escuela desactiva una cuenta que estaba en `BAJA_SOLICITADA`, la desactivación
manda: el borrado del día 15 se cancela y la escuela decide después (DEC-011).

## 3. Reglas

### RN-CTA-01 · Estudiantes y egresados solo se registran con correo institucional
Decisión: 🟢 Aprobada (DEC-004) · Código: ✅ Cumple
- **Dado** un registro de estudiante o egresado con correo que no termina en `@utchetumal.edu.mx`
- **Entonces** se rechaza con un mensaje claro
Evidencia: `src/lib/correoInstitucional.ts`, `correoInstitucionalSchema` en `src/lib/registro/esquemas.ts`,
pruebas en `src/actions/registro.test.ts` y `src/lib/registro/esquemas.test.ts`

### RN-CTA-02 · Las empresas se registran con cualquier correo válido
Decisión: 🟢 Aprobada (DEC-005) · Código: ✅ Cumple (KAN-32)
- **Dado** una empresa con correo `rh@acme.com` o `negocio@gmail.com`
- **Cuando** completa el paso 1 del registro
- **Entonces** puede continuar y recibe su código de verificación
Evidencia: `correoSchema` en `src/lib/registro/esquemas.ts`, `verificarCorreoDisponibleRegistro` en
`src/actions/registro.ts`. Pruebas:

- `src/actions/registro.test.ts`
- `src/actions/registroEmpresa.test.ts`
- `src/app/registro/page.test.tsx`

### RN-CTA-03 · Toda cuenta debe verificar su correo antes de usar la plataforma
Decisión: 🟢 Aprobada (DEC-073) · Código: ✅ Cumple (login redirige a verificar; desde KAN-47, un admin verifica su correo al crear su contraseña con el enlace que le manda el superadmin, RN-ADM-02, DEC-048; el primer superadmin, el del script, nace verificado)

### RN-CTA-04 · El código de verificación vence a los 15 minutos y admite 5 intentos fallidos
Decisión: 🟢 Aprobada (DEC-007, DEC-078) · Código: ✅ Cumple (KAN-52)
- **Dado** un código de verificación vigente
- **Cuando** se escribe mal 5 veces
- **Entonces** el código deja de servir y hay que pedir uno nuevo (con la espera de reenvío vigente)
- Cada intento se cuenta antes de comparar, así que ni con intentos en paralelo pasan más de 5
  (`User.intentos_otp_fallidos`). Un código nuevo, del registro o de un reenvío, vuelve a dar 5.
- Iniciar sesión con el código vencido ya no reinicia el código ni la espera de reenvío (HZ-06).
- Después del cuarto reenvío hay que esperar 24 horas; pasado ese tiempo la espera vuelve a empezar
  desde 1 minuto (DEC-078). Son como mucho 25 intentos de código al día.
- Igual en la app (`/api/v1/auth/verify-otp`).

Evidencia: `src/lib/registro/codigoVerificacion.ts`; pruebas en `codigoVerificacion.test.ts`,
`src/actions/auth.test.ts`, `src/app/api/v1/auth/verify-otp/route.test.ts` y
`src/lib/auth/limiteIntentos.integration.test.ts` (10 intentos en paralelo contra PostgreSQL).

### RN-CTA-05 · Los registros sin verificar se eliminan a los 7 días
Decisión: 🟢 Aprobada (DEC-006) · Código: ✅ Cumple (tarea diaria, KAN-28)
- **Dado** una cuenta de estudiante o empresa que no verificó su correo
- **Cuando** pasan 7 días desde el último código enviado
- **Entonces** la cuenta y sus datos se eliminan, y el correo y la matrícula quedan libres
- El último código es `ultimo_reenvio_at` (lo guardan el registro y cada reenvío). Si el login lo borró
  al vencer el código, se usa el último cambio de la cuenta, que nunca es anterior: así nadie se borra
  antes de tiempo. Las cuentas admin nunca entran (RN-CTA-03).
Evidencia: `src/lib/tareaDiaria/registrosSinVerificar.ts` (borra `User` con su `Estudiante` o `Empresa`
en cascada y el token de recuperación de ese correo), pruebas en `registrosSinVerificar.test.ts`

### RN-CTA-06 · Un registro pendiente no puede ser modificado ni borrado por otra persona
Decisión: 🟢 Aprobada (DEC-073, DEC-074) · Código: ✅ Cumple (KAN-32)
- Nadie más que el dueño del correo cambia la contraseña o los datos de un registro sin verificar, ni
  lo cancela.
- **Excepción, como hoy (DEC-074):** si el código de un registro pendiente ya venció, registrarse con
  su misma matrícula o RFC borra ese registro y deja continuar al nuevo. Mientras el código no vence,
  el nuevo registro no continúa.
- Un código que el login o la verificación borraron al vencer también cuenta como vencido.
- Mientras el código no vence, el aviso no reenvía el código ni muestra el otro correo. Su texto es
  provisional, por confirmar con el PM (`AVISO_MATRICULA_PENDIENTE` y `AVISO_RFC_PENDIENTE` en
  `src/lib/registro/registroPendiente.ts`).
- "Modificar correo" regresa al formulario sin borrar el registro anterior. Sigue abierto si puede
  borrarlo cuando lo creó el mismo navegador (fila 7 de "Detalles por definir" en `tickets.md`).
- **Desde KAN-52 (HZ-93):** tampoco se gastan sus reenvíos ni se usa su pantalla del código con solo
  saber el correo (ver 1.3). Volver a registrarse con su correo lleva a la pantalla del código solo con
  su misma contraseña.
- **DEC-079 (HZ-97):** un registro hecho con el correo de otra persona nunca se verifica. Quien se
  registró no recibe el código, y el dueño del correo no tiene la contraseña: el botón del correo lleva
  a iniciar sesión. Ese registro se borra solo a los 7 días (RN-CTA-05).

Evidencia:

- `src/actions/registro.ts`, `src/actions/registroEmpresa.ts` y `src/actions/_registroPendiente.ts`;
- `eliminarCuentaNoVerificada` en `src/lib/postulaciones/cascadasCuenta.ts`, que solo borra si el código
  sigue vencido;
- se quitaron `correoAnterior` y `cancelarRegistroPendienteAction`;
- pruebas en `registro.test.ts`, `registroEmpresa.test.ts`, `auth.test.ts`, `OTPClient.test.tsx` y
  `cuenta.atomicidad.test.ts`.

### RN-CTA-07 · El servidor valida todos los datos del registro
Decisión: 🟢 Aprobada (DEC-073) · Código: ✅ Cumple (KAN-32)
Contraseña mínima de 8 caracteres, matrícula de 10 dígitos, estatus permitido, correo en minúsculas.

- El formulario y el servidor usan los mismos esquemas (`src/lib/registro/esquemas.ts`).
- Si algo falla, no se crea nada y la respuesta dice qué falta.
- El correo se busca en minúsculas también al iniciar sesión, en la web y en `/api/v1`, y en la
  pantalla del código.

Evidencia: pruebas en `src/lib/registro/esquemas.test.ts`, `src/actions/registro.test.ts`,
`src/actions/registroEmpresa.test.ts`, `src/actions/auth.test.ts` y
`src/app/api/v1/auth/login/route.test.ts`.

### RN-CTA-08 · Cada rol inicia sesión en su propio acceso
Decisión: 🟢 Aprobada (DEC-073, DEC-075) · Código: 🟠 Parcial (`/api/v1` da sesión a empresas y admins, HZ-25, KAN-49)
Un correo de empresa no entra por el acceso de estudiante y viceversa; el admin tiene `/admin/login`.
El aviso de acceso equivocado solo se muestra si la contraseña es correcta (DEC-075, RN-CTA-18).
- Un tipo de acceso desconocido se rechaza con "Acceso no válido.", en la web y en la app. Si falta, es
  `estudiante`, como hoy (HZ-84, KAN-52).

Evidencia: `src/actions/auth.ts`, `src/app/api/v1/auth/login/route.ts`; pruebas en `auth.test.ts` y
`login/route.test.ts`.

### RN-CTA-09 · Después de iniciar sesión solo se redirige a rutas internas
Decisión: 🟢 Aprobada (DEC-073) · Código: ✅ Cumple (KAN-52)
- `/login` y la pantalla del código solo siguen una ruta que empieza con una sola "/" y no sale de Joby.
  Rechazan `//sitio`, `/\sitio` y los caracteres de control. Cualquier otra lleva al inicio del rol.
- Los demás destinos los arma el servidor y siempre son internos: la vacante guardada, la pantalla del
  código y `/m/login`.

Evidencia: `src/lib/rutaInterna.ts`, `src/app/login/page.tsx`, `src/app/verificar-correo/page.tsx` y
`OTPClient.tsx`; pruebas en `rutaInterna.test.ts`, `verificar-correo/page.test.ts` y `OTPClient.test.tsx`.

### RN-CTA-10 · Una cuenta desactivada pierde el acceso de inmediato
Decisión: 🟢 Aprobada (DEC-007, DEC-011, DEC-014) · Código: ✅ Cumple (KAN-45)
Incluye las sesiones ya abiertas en otros dispositivos: la siguiente acción que intente la manda al
login con un mensaje claro.
Una empresa suspendida no pierde el acceso: puede entrar para ver su aviso y el motivo, con las
restricciones de RN-EMP-07 (DEC-026).
- Aplica igual en la app (`/api/v1`) (DEC-064).
- **Cómo quedó (KAN-45):**
  - Desactivar sube `User.sesionVersion`, y `getSession()` rechaza las sesiones de una cuenta
    desactivada o con otra versión.
  - Con la contraseña correcta, el login dice «Tu cuenta está desactivada. Si crees que es un error,
    comunícate con Vinculación de la UT Chetumal.» (PM, 2026-11-04). Así no revela qué correos existen.
  - Una sesión cortada muestra ese mismo mensaje al llegar a `/login`.

Evidencia: `src/lib/session.ts`, `src/lib/auth/estadoCuenta.ts`, `src/actions/auth.ts`,
`src/app/login/page.tsx`. Pruebas en `session.test.ts`, `auth.test.ts` y
`desactivacion.integration.test.ts`.

### RN-CTA-11 · La escuela puede desactivar y reactivar cuentas de estudiantes y empresas
Decisión: 🟢 Aprobada (DEC-011, DEC-014, DEC-069; pantalla: DEC-045, RN-ADM-09) · Código: ✅ Cumple (KAN-45)
- **Dado** una cuenta activa de estudiante o empresa
- **Cuando** la escuela la desactiva con un motivo
- **Entonces** no puede iniciar sesión, sus sesiones abiertas dejan de servir y no se muestra en
  ninguna pantalla; donde haya historial aparece como "Usuario no disponible" (DEC-069, RN-GEN-05)
- **Y si** es estudiante, sus postulaciones en proceso pasan a CANCELADA y, si estaba seleccionado,
  se avisa a la empresa (DEC-024: ya no hay plazas)
- **Y si** es empresa, sus vacantes se cierran y sus postulantes en proceso pasan a RECHAZADA con
  mensaje neutro y aviso, de inmediato; si estaba suspendida, la desactivación manda (RN-EMP-09, DEC-026)
- **Cuando** la escuela la reactiva
- **Entonces** puede volver a entrar; lo cancelado o cerrado sigue así
Ver también RN-ADM-05.
- Aplica igual en la app (`/api/v1`) (DEC-064).
- **Cómo quedó (KAN-45, `src/lib/cuentas/desactivacion.ts`):** todo pasa en una transacción, con la
  cuenta y sus postulaciones bloqueadas.
  - Solo se desactiva una cuenta `ACTIVA` o `BAJA_SOLICITADA` de estudiante o empresa, con un motivo
    obligatorio que solo ve la escuela.
  - **Estudiante:** sus postulaciones Enviada, Vista y En revisión pasan a CANCELADA. Si estaba
    seleccionado, la selección se conserva y la empresa recibe «La persona que seleccionaste para «…» ya
    no está disponible en Joby.» (texto provisional). Sus correos pendientes ya no salen.
  - **Empresa:** sus vacantes se cierran con la causa `EMPRESA_DESACTIVADA`. Sus candidatos en proceso
    pasan a RECHAZADA con «Esta vacante se cerró y tu postulación ya no continuará. Gracias por tu
    interés; sigue explorando otras vacantes en Joby.» (PM, 2026-11-04), que no dice por qué. Lo hace
    el cierre por lotes en cuanto termina la desactivación; lo que esté en sus 5 minutos de gracia lo
    termina la tarea diaria.
  - Si tenía la baja solicitada, se cancela el borrado de los 15 días (DEC-011).
  - La persona recibe un correo al desactivar y al reactivar, sin el motivo (PM, 2026-11-04).
  - **No se muestra en ninguna pantalla** y, donde hay historial, aparece como "Usuario no disponible"
    (RN-GEN-05, DEC-069, `src/lib/cuentas/visibilidad.ts`).

Evidencia: `src/lib/cuentas/desactivacion.ts`, `src/actions/adminCuentas.ts`,
`src/lib/trabajos/procesarCierreVacante.ts`. Pruebas en `desactivacion.test.ts`,
`desactivacion.integration.test.ts` (contra PostgreSQL), `adminCuentas.test.ts` y
`procesarCierreVacante.test.ts`.

### RN-CTA-12 · La baja del estudiante no borra el historial de postulaciones de las empresas
Decisión: 🟢 Aprobada (DEC-009, DEC-080) · Código: ✅ Cumple (KAN-34)
- **Dado** un estudiante con postulaciones en proceso y terminadas
- **Cuando** se da de baja
- **Entonces** las que estaban en proceso pasan a CANCELADA con el motivo "el estudiante se dio de
  baja", las terminadas se conservan y la empresa sigue viéndolas, con el estudiante como "Usuario no
  disponible" (DEC-069)
- **Y si** tenía postulaciones en "Seleccionada", se conservan y se avisa a la empresa (DEC-024: ya
  no hay plazas que liberar)
- **Y cuando** la cuenta se borra definitivamente (RN-CTA-19), sus postulaciones se conservan sin
  datos personales y se muestran como "Estudiante dado de baja"
El texto de `/configuracion` y el correo de baja describen este comportamiento.

**Cómo se cumple (KAN-34):**
- La baja (`suspenderCuentaEstudiante`) pasa las postulaciones Enviada, Vista y En revisión a CANCELADA
  con el motivo `BAJA_ESTUDIANTE` (`cerrarProcesosEstudiante`, la misma que usa la desactivación). Las
  invitaciones de chat pendientes de esas postulaciones vencen.
- Una postulación Seleccionada se conserva y la empresa recibe en su campana «La persona que seleccionaste
  para «…» ya no está disponible en Joby.», sin correo (RN-NOT-03). Desde KAN-41 no hay plazas que liberar
  (DEC-024): la baja y la desactivación ya no leen ni borran asignaciones ni reabren vacantes; las
  asignaciones antiguas se quedan como historial.
- En «Candidatos», la empresa ve las canceladas por la baja que ya tenía, con «El estudiante se dio de
  baja», y al estudiante como «Usuario no disponible». La que estaba en sus 5 minutos de gracia nunca le
  aparece.
- Al borrarse la cuenta, las postulaciones quedan sin estudiante, sin copia del perfil y sin CV, y se ven
  como «Estudiante dado de baja» (DEC-080).
- Los textos de Configuración, el aviso al iniciar sesión y los correos de baja y de reactivación ya lo
  describen.

### RN-CTA-13 · En el MVP la empresa no se da de baja sola: lo pide a la escuela
Decisión: 🟢 Aprobada (DEC-012) · Código: ✅ Cumple (no existe la baja de empresa)
La escuela la desactiva (RN-CTA-11). Nadie debe borrar una empresa directamente en la base: el borrado
arrastra vacantes y postulaciones (HZ-37).
- **Si algún día existe la baja o el borrado de empresas (HZ-105):** debe vaciar `antes` y `despues` de la bitácora con
  objetivo EMPRESA, que guardan correos, nombres y cargos de sus responsables por los cambios de correo, y borrar la
  cola de correos por cada correo que aparezca ahí, no solo por el actual (DEC-050).

### RN-CTA-14 · Recuperar la contraseña usa un enlace de un solo uso que vence a los 15 minutos
Decisión: 🟢 Aprobada (enlace: DEC-073) · 🟢 cierre de sesiones (DEC-007) · Código: ✅ Cumple (el cierre de sesiones, desde KAN-45; el mensaje, desde KAN-33)
Al restablecer la contraseña se cierran todas las sesiones abiertas, en la web y en la app (ver
RN-CTA-17). Pedir el enlace responde siempre lo mismo, exista o no el correo (HZ-11).

### RN-CTA-15 · Los secretos de la aplicación son obligatorios
Decisión: 🟢 Aprobada (DEC-073; el PM la extendió a todos los entornos el 2026-11-03, KAN-31) · Código: ✅ Cumple
Sin `SESSION_SECRET`, `ENCRYPTION_KEY` o `POSTULAR_INTENT_SECRET` la aplicación no debe arrancar.
- Vale siempre, no solo en producción: `npm run dev`, `npm run build` y `npm run start` (y Vercel) se
  detienen con un error que nombra la variable que falta. Solo las pruebas usan valores ficticios.
- No hay claves de respaldo en el código y cada clave sirve solo para lo suyo:
  `POSTULAR_INTENT_SECRET` no toma el valor de `SESSION_SECRET`.
- `ENCRYPTION_KEY` debe tener exactamente 32 caracteres, con su propio error. Desde KAN-39 firma el enlace del
  perfil público (`/p`, HMAC-SHA256); cambiarla deja sin servir los enlaces y QR de perfiles ya compartidos.
- Se revisa al cargar `next.config.ts`, al iniciar el servidor (`src/instrumentation.ts`) y en cada uso
  (`src/lib/env.ts`).

### RN-CTA-16 · La intención de postularse sobrevive al login, registro, verificación y perfil
Decisión: 🟢 Aprobada (DEC-008, DEC-093) · Código: ✅ Cumple (KAN-33; HZ-134, lote 10)
- **Dado** un visitante que presionó "Postular" en una vacante y eligió registrarse
- **Cuando** verifica su cuenta
- **Entonces** va a completar su perfil con un aviso que nombra la vacante
- **Y cuando** su perfil cumple el mínimo para postular (RN-POS-02, DEC-039)
- **Entonces** la app lo regresa a esa vacante
Un usuario que ya tenía cuenta e inicia sesión desde la vacante vuelve directo a ella. Si cierra el aviso sin entrar e
inicia sesión después desde la portada o el menú, va a su inicio y la vacante guardada se descarta (DEC-093, HZ-134).

**Cómo se cumple (KAN-33):**
- "Iniciar Sesión para Postularte", "Regístrate aquí" y "Completar mi Perfil" guardan la vacante en una
  cookie firmada que dura 24 horas desde que se guarda (PM, 2026-11-05); cambiarla no reinicia el plazo.
- La vacante queda ligada a la cuenta al entrar o al verificar; otra cuenta en el mismo navegador la
  ignora, cerrar sesión la borra y quien se registra sin pasar por una vacante no la hereda.
- **Solo desde la vacante (DEC-093, HZ-134):** el registro y el login de una cuenta activa usan la vacante guardada
  solo si traen el `redirect` de una vacante (la ventana de la vacante, `/login?redirect=` o `/registro?redirect=`);
  si no, la descartan. La cuenta sin verificar conserva la de su registro aunque entre sin `redirect` (el acceso a la
  pantalla del código dura 15 minutos y el correo del código lleva al login sin él). «Iniciar sesión» del registro y
  «Regístrate» del login se pasan ese `redirect`.
- Al verificar la cuenta, `destinoTrasVerificar` lo manda a `/perfil` si su perfil no tiene lo necesario
  y marca que hay que regresarlo; "Completar mi Perfil" también lo marca. Entrar a su perfil por su
  cuenta no marca nada.
- El aviso del perfil y de los pasos de "Completa tu Perfil" nombra la vacante y dice qué falta. Con la
  marca, en cuanto el perfil cumple el mínimo (`perfilListoParaPostular`), `/perfil` lo lleva de regreso
  una sola vez; en los pasos solo ofrece "Ir a la vacante", para no sacarlo a mitad de uno. Sin la marca,
  con el perfil listo, ofrece "Ir a la vacante".
- El aviso no aparece si la vacante ya no recibe postulaciones o si ya se postuló a ella.
- «Tener lo necesario» es el mínimo de RN-POS-02 (estado y municipio, biografía, una habilidad y un CV),
  de la misma lista que revisa la acción de postular (`REQUISITOS_PARA_POSTULAR`, KAN-51). El aviso dice
  qué falta de esa lista.

### RN-CTA-17 · La sesión dura 7 días y cambiar la contraseña la cierra en todos los dispositivos
Decisión: 🟢 Aprobada (DEC-007) · Código: ✅ Cumple (KAN-45)
- **Dado** un usuario con sesiones abiertas en dos dispositivos
- **Cuando** cambia o restablece su contraseña
- **Entonces** ambas sesiones dejan de servir y debe volver a entrar
- Cambiar la contraseña en Configuración, o restablecerla en la web o en la app, sube
  `User.sesionVersion`. Configuración lleva a `/login`, donde se lee «Tu sesión se cerró. Si cambiaste
  tu contraseña, entra con la nueva.».
- Cambiar el correo de una empresa también sube la versión y reemplaza la contraseña (RN-EMP-16, KAN-38): se
  cierran todas las sesiones, aunque el cambio lo haga la propia empresa, y se entra con la contraseña que se
  crea con el enlace enviado al correo nuevo.

Evidencia: `src/actions/perfil/cuenta.ts`, `src/actions/recovery.ts`,
`src/app/api/v1/auth/reset-password/route.ts`. Pruebas en `session.test.ts`, `perfil/index.test.ts`,
`recovery.test.ts` y `SeccionSeguridad.test.tsx`.

### RN-CTA-18 · El login limita los intentos fallidos en dos niveles
Decisión: 🟢 Aprobada (DEC-007, DEC-075) · Código: ✅ Cumple (KAN-52)
- **Nivel 1, cuenta + conexión (IP):** 10 intentos fallidos en 15 minutos desde la misma conexión
  hacen esperar 15 minutos para intentar esa cuenta desde esa conexión.
- **Nivel 2, cuenta desde cualquier conexión:** 30 intentos fallidos en 1 hora bloquean la cuenta
  1 hora y se envía un correo al dueño ("alguien intentó entrar; si no fuiste tú, cambia tu
  contraseña"). Restablecer la contraseña quita el bloqueo, así nadie puede dejar fuera al dueño a
  propósito.
- No se bloquea una conexión completa: en el campus muchos alumnos comparten la misma IP.
- El mensaje de error no revela si el correo existe: la contraseña se revisa antes que el acceso
  elegido, y con un correo inexistente o una contraseña incorrecta siempre dice "Credenciales
  incorrectas". El aviso de acceso equivocado ("¿Intentaste iniciar sesión como estudiante?") solo se
  muestra con la contraseña correcta (DEC-075).
- Los contadores se guardan en la base de datos, no en memoria (HZ-45).
- Aplica igual en la app (`/api/v1`) (DEC-064).
- Las acciones que piden la contraseña actual (cambiar la contraseña, darse de baja y el cambio de correo de la
  empresa) cuentan con el mismo límite que el nivel 1: 10 fallos en 15 minutos dan 15 minutos de espera (HZ-98,
  2026-11-30).
- **Cómo quedó (KAN-52):**
  - Se cuenta por el correo escrito, exista o no, así que el bloqueo tampoco revela cuentas.
  - El intento se cuenta antes de comparar la contraseña. Si rebasa el límite, se responde bloqueo sin
    compararla, así que ni con peticiones en paralelo se prueban más contraseñas de las permitidas.
  - Mientras dura el bloqueo, ni la contraseña correcta entra.
  - Un login correcto borra el contador de su conexión y devuelve su intento a la cuenta; los demás
    fallos de la cuenta vencen solos.
  - El correo al dueño sale después de responder, así que el tiempo de respuesta no revela si la cuenta
    existe.
  - Restablecer la contraseña quita los bloqueos en la misma transacción que la cambia.
  - La IP sale de `x-forwarded-for`, que en Vercel no se puede falsificar, y se guarda como HMAC.
  - Cuentan igual el login de la web y de la app, "Reactivar cuenta" y registrarse con un correo que ya
    existe, porque los cuatro revisan una contraseña. Cambiar la contraseña y darse de baja piden sesión
    y todavía no cuentan (HZ-98).
  - Los mensajes de espera y el correo al dueño son provisionales, por confirmar con el PM (fila 27 de
    "Detalles por definir" en `tickets.md`).
  - La tarea diaria borra los contadores vencidos (`contadoresVencidos`).

Evidencia: `src/lib/auth/limiteIntentos.ts` (tabla `ContadorIntentos`), `src/lib/auth/credenciales.ts`,
`resetPasswordAction` y `POST /api/v1/auth/reset-password`. Pruebas en `limiteIntentos.test.ts`,
`credenciales.test.ts`, `recovery.test.ts`, `auth.test.ts`, `login/route.test.ts` y
`limiteIntentos.integration.test.ts`, con fallos en paralelo contra PostgreSQL.

### RN-CTA-19 · La baja del estudiante se puede revertir durante 15 días; después es definitiva
Decisión: 🟢 Aprobada (DEC-010, DEC-014, DEC-080, DEC-081) · Código: ✅ Cumple (KAN-34)
- **Dado** un estudiante que se dio de baja
- **Cuando** inicia sesión antes de 15 días
- **Entonces** puede reactivar su cuenta (sus postulaciones canceladas siguen canceladas)
- **Cuando** pasan 15 días
- **Entonces** la cuenta, su perfil, CV y fotos se borran; para volver debe registrarse de nuevo

**Cómo se cumple (KAN-34):** la tarea diaria (`borrarCuentasProgramadas`) borra la cuenta en la corrida
del día siguiente al último día que promete el aviso (DEC-081). Antes (`conservarSinAutor`):
- deja sin autor, en instrucciones aparte, lo que se conserva: mensajes, invitaciones de chat,
  publicaciones, comentarios y reportes (DEC-080);
- quita su nombre de la evidencia de moderación y del texto de sus invitaciones;
- borra sus documentos compartidos, sus correos en cola y su enlace de recuperación;
- desliga de su testimonio los reportes que se le hicieron, porque el testimonio se borra con la cuenta;
- descuenta sus reacciones y compartidos de las publicaciones de otros.

Si una cuenta falla, las demás siguen. Al reactivar, lo que se canceló con la baja sigue cancelado
(RN-POS-03).

### RN-CTA-20 · Solo la escuela corrige la matrícula; el registro pide confirmarla
Decisión: 🟢 Aprobada (DEC-013, DEC-082; pantalla: DEC-045, RN-ADM-09) · Código: ✅ Cumple (KAN-35)
- **Dado** un estudiante en `/configuracion`
- **Entonces** ve su matrícula bloqueada ("Dato institucional bloqueado por seguridad")
- **Dado** una matrícula mal capturada o usurpada
- **Cuando** la escuela la corrige con un motivo
- **Entonces** queda registrado quién la cambió (RN-ADM-07)
- **Dado** un estudiante en el paso 2 del registro
- **Cuando** escribe su matrícula
- **Entonces** se le pide confirmarla antes de crear la cuenta

**Cómo se cumple (KAN-35):**
- En el registro, la matrícula se escribe dos veces, sin poder pegarla en la confirmación (DEC-082). El
  formulario y el servidor revisan que coincidan (`validarConfirmacionMatricula`).
- En Configuración se ve bloqueada, y la acción que guarda ya no la recibe ni la revisa (HZ-21).
- La escuela la corrige desde la ficha del estudiante (`/admin/estudiantes/[id]`), con un motivo
  obligatorio; el botón solo aparece a quien tiene el permiso `admin.estudiantes.matricula.corregir`.
  Pide 10 números y que no la use otra cuenta, también con dos correcciones a la vez
  (`src/lib/cuentas/matricula.ts`). Si la tiene un registro sin verificar, lo dice. No se corrige la de una
  cuenta dada de baja.
- Queda en la bitácora (`BitacoraAdmin`): quién, cuándo, el motivo y la matrícula de antes y de después,
  y la ficha muestra las correcciones. Al borrarse la cuenta (baja, registro sin verificar o registro
  vencido que se libera), el registro se conserva sin la matrícula.
- El estudiante recibe un correo con la nueva matrícula, sin el motivo, desde la cola de correos, como
  la desactivación (RN-NOT-03).

### RN-CTA-21 · El estudiante actualiza su estatus académico y su cuatrimestre
Decisión: 🟢 Aprobada (DEC-013, DEC-082) · Código: ✅ Cumple (KAN-35)
- Los valores posibles son `ACTIVO` (con cuatrimestre) y `EGRESADO`. `INACTIVO` se eliminó de la base
  (migración `kan35_matricula_estatus`).
- Un egresado puede volver a `ACTIVO`, por ejemplo al seguir con la ingeniería (DEC-082).
- **Dado** un estudiante `ACTIVO`
- **Cuando** en Configuración cambia su estatus a `EGRESADO`
- **Entonces** se guarda y deja de pedirse el cuatrimestre
- El estatus no bloquea postulaciones (RN-POS-01).

**Cómo se cumple (KAN-35):** en Configuración → «Datos Personales y Academia», el estudiante elige
«Estudiante activo» o «Egresado». Si es activo, elige su cuatrimestre (del 1 al 11); si es egresado, ya
no se le pide y se guarda vacío. La acción revisa lo mismo (`estatusAcademicoSchema`).

## 4. Preguntas abiertas de este dominio

P-CTA-01 a P-CTA-10 en [`preguntas-abiertas.md`](preguntas-abiertas.md#cuentas).

## 5. Hallazgos relacionados

HZ-01, HZ-05, HZ-06, HZ-07, HZ-08, HZ-10, HZ-11, HZ-14, HZ-20, HZ-21, HZ-31, HZ-32, HZ-37, HZ-38,
HZ-39, HZ-41, HZ-45, HZ-84, HZ-93, HZ-94, HZ-95, HZ-97, HZ-98, HZ-100, HZ-102 en [`hallazgos.md`](hallazgos.md).
