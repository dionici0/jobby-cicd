# Revisión · KAN-32 · Registro: correo de empresa, validaciones y registros pendientes

Rama `fix/kan-32-registro`, creada desde `origin/develop` @ `9fd1523`. No hay cambios en
`prisma/schema.prisma` ni migraciones.

## Qué se hizo

| Regla / hallazgo | Cambio |
|---|---|
| RN-CTA-02, RN-EMP-02 (HZ-01) | `verificarCorreoDisponibleRegistro` valida con `correoSchema` (cualquier dominio) y `registrarEmpresa` guarda el correo sin espacios y en minúsculas. Los estudiantes siguen necesitando `@utchetumal.edu.mx` (RN-CTA-01) |
| RN-CTA-07 (HZ-10) | Ver el detalle abajo |
| RN-CTA-06, DEC-074 (HZ-07) | Ver el detalle abajo |
| HZ-10 (login) | `loginAction` y `POST /api/v1/auth/login` buscan el correo en minúsculas. Solo eso: el resto del login es de KAN-52 |
| HZ-14 | El middleware agrega `desde` y la página manda a `GET /verificar-correo/limpiar`. Ese Route Handler borra la cookie y regresa a `/`, `/login` o `/registro`, con su query |
| HZ-20 | El borrador del formulario (`src/lib/registro/cacheRegistro.ts`) no guarda contraseñas, y al cargar se limpia el que dejó una versión anterior |

**RN-CTA-07 (HZ-10)**

- Los esquemas zod viven en `src/lib/registro/esquemas.ts` y los comparten el formulario y las dos
  acciones.
- Si algo falla, no se crea nada y la respuesta junta todos los mensajes ("Revisa los datos del
  registro: …").
- La carrera debe existir.
- Un `EGRESADO` se guarda sin cuatrimestre.

**RN-CTA-06, DEC-074 (HZ-07)**

- Registrarse con el correo de un pendiente ya no hace `user.update`: solo lleva a la pantalla del
  código.
- Se quitaron el campo `correoAnterior` y `cancelarRegistroPendienteAction`.
- Con el código vigente, la matrícula o el RFC de otro registro dan un aviso neutro, sin reenviar el
  código ni mostrar el otro correo.
- Con el código vencido, o ya borrado, se libera.
- `eliminarCuentaNoVerificada` ahora exige la expiración que se leyó.
- "Modificar correo" no borra nada.

**Commits**

1. `69ca8f5` `docs(registro): agrega prd, techspec y tareas de KAN-32`
2. `613661e` `feat(registro): agrega esquemas zod y reglas del registro pendiente`
3. `426c1b4` `fix(registro): valida en el servidor y protege los registros pendientes`
4. `6c83fb8` `fix(auth): busca el correo del login en minúsculas en la web y la app`
5. `a94ecf2` `fix(registro): borra la cookie de registro pendiente cuando ya no aplica`
6. `20d8fec` `fix(registro): usa los esquemas compartidos y no guarda la contraseña`
7. `dcc73e7` `docs(spec): marca cumplidas las reglas del registro de KAN-32`
8. `docs(registro): agrega la revisión de KAN-32 y marca las tareas`: este archivo y las casillas de
   `tasks.md`.

## Cómo estaba (reproducido antes del cambio)

Se escribió una prueba temporal con Prisma, `sendEmail`, cookies y Resend simulados, contra `develop`.
No se versionó.

| Paso del ticket | Resultado observado |
|---|---|
| 1. Correo de empresa | `verificarCorreoDisponibleRegistro("rh@acme.com")` → `{"disponible":false,"error":"Debes usar tu correo institucional @utchetumal.edu.mx."}` |
| 2. Registro repetido | Con el correo de un pendiente con código vigente: `user.update` con `password_hash, aceptaTerminos, terminosAceptadosAt, aceptaNotificacionesEmpleo, estudiante` y redirect `…&status=already_sent` |
| 3. Matrícula de otro (estudiante) | Matrícula de un pendiente vigente: `{"success":true,"redirect":"/verificar-correo?email=duena%40utchetumal.edu.mx"}` y código reenviado a `duena@…` |
| 3. RFC de otro (empresa) | Con el RFC pasó lo mismo, con `otra@empresa.com` |
| 4. `correoAnterior` | `deleteMany {"where":{"id":9,"verifiedAt":null}}` sobre el registro de otra persona |
| 4. Cancelación | `cancelarRegistroPendienteAction("duena@…")` → `{"success":true}` con el mismo `deleteMany` |
| 5. Datos alterados (estudiante) | Contraseña `"a"`, matrícula `"123"` y estatus `INACTIVO`: se llamó a `user.create` y se guardó `INACTIVO` |
| 5. Datos alterados (empresa) | Se guardó el correo `" RH@Acme.com "`, tal cual, con espacios y mayúsculas |
| 6. Mayúsculas en el login | `loginAction` con `Ana@utchetumal.edu.mx` → `"Credenciales incorrectas."` (buscó `Ana@…`) |
| 7. Rebote | El middleware mandaba `/` y `/login` a `/verificar-correo?email=…` (307). La página, con un usuario verificado o inexistente, redirigía a `/login` sin borrar la cookie: bucle |
| 8. Contraseña en el navegador | Por lectura: `page.tsx:274` y `:309` guardaban `JSON.stringify(data)` con `password` |

## Evidencia de verificación

**Línea base en `develop`**

| Comando | Resultado |
|---|---|
| `npx vitest run` | `Tests 1383 passed \| 45 skipped (1428)` |
| `npm run lint` | `✖ 462 problems (264 errors, 198 warnings)` |

**Al final**

| Comando | Resultado |
|---|---|
| `npx vitest run` | `Test Files 93 passed \| 1 skipped (94)` · `Tests 1503 passed \| 45 skipped (1548)` |
| `npm run lint` | `✖ 461 problems (264 errors, 197 warnings)` |
| Comparación de errores de lint (archivo + regla) contra la línea base | `nuevos: {}` · `quitados: {}`. Se quitó una advertencia: el import de la acción borrada |
| `npx tsc --noEmit -p .` | Sin errores |
| `RESEND_API_KEY=re_dummy_local … npm run build` | `✓ Compiled successfully`, `Running TypeScript`, `✓ Generating static pages (36/36)`, `exit 0`. Rutas nuevas: `ƒ /verificar-correo/limpiar` |

El build usó un wrapper derivado de `run-with-env.mjs` que cambia solo el nombre de la base en
`DATABASE_URL`, para no tocar `jobby_db`. Apuntó a la base temporal `joby_kan32_prueba`, creada con
`npx prisma migrate deploy` y borrada al terminar (quedan 0 bases con ese nombre).

**Revisión en ejecución**

`next dev -p 3202` contra `joby_kan32_prueba`, con `curl` y un archivo de cookies:

- Con la cookie de un correo inexistente, cada página termina en sí misma con 200 tras 3 redirecciones
  y la cookie queda borrada:
  - `/` → `/verificar-correo?…&desde=%2F` → `/verificar-correo/limpiar?desde=%2F` → `/`, con
    `set-cookie: registro_pendiente=; Path=/; Expires=Thu, 01 Jan 1970`;
  - `/login` y `/registro?tipo=empresa` siguen el mismo camino.
- Con un usuario verificado insertado en la base temporal, el resultado es el mismo.
- `/verificar-correo?email=noexiste@…` sin cookie termina en `/login` (200) y la cookie que puso el
  middleware queda borrada.
- El servidor se detuvo y el puerto 3202 quedó libre.

**Cobertura de "Cómo comprobarlo"**

| Punto | Pruebas |
|---|---|
| 1 | `registroEmpresa.test.ts`: empresa con Gmail → código → `verificarOTPAction` verifica. `registro.test.ts` y `page.test.tsx`: Gmail avanza, un correo sin `@` no, y `ana@gmail.com` como estudiante se rechaza |
| 2 | `registro.test.ts` y `registroEmpresa.test.ts`: <ul><li>registro repetido sin `user.update`;</li><li>matrícula o RFC vigente sin correo ni dirección; vencido o `null`, se libera;</li><li>`correoAnterior` ignorado.</li></ul> `auth.test.ts`: la acción de cancelar ya no existe. `OTPClient.test.tsx`: "Modificar correo" no borra |
| 3 | `esquemas.test.ts`, `registro.test.ts` y `registroEmpresa.test.ts`: datos alterados no crean nada; el correo se guarda en minúsculas |
| 4 | `auth.test.ts` (web) y `api/v1/auth/login/route.test.ts` (app) |
| 5 | `middleware.test.ts`, `verificar-correo/page.test.ts` (incluye el recorrido completo de `/`, `/login` y `/registro`) y `limpiar/route.test.ts` |
| 6 | `cacheRegistro.test.ts` y `page.test.tsx` (al terminar y al cargar un borrador viejo) |

## Desviaciones y decisiones de implementación

- **Más búsquedas en minúsculas que el login.** También normalizan el correo:
  - `verificarOTPAction`, `reenviarOTPAction`, `establecerCookieRegistroPendienteAction` y
    `prepararModificacionCorreoAction`;
  - la página `/verificar-correo`;
  - `POST /api/v1/auth/verify-otp`.

  Es una línea en cada uno, por "las búsquedas también" (RN-CTA-07). KAN-52 toca `verificarOTPAction`:
  quien fusione después conserva la línea.
- **Un código en `null` cuenta como vencido.** El login y la verificación borran `otpExpiresAt` cuando
  el código vence. Tratarlo como vigente bloquearía la matrícula hasta la limpieza de 7 días, lo
  contrario de DEC-074. Antes, ese caso reenviaba el código al otro correo.
- **`cancelarRegistroPendienteAction` se borró en vez de protegerla.**
  - Ninguna pantalla la usaba.
  - La cookie `registro_pendiente` no prueba que el correo sea de quien la trae: el middleware la pone
    con cualquier `?email=`.
- **`eliminarCuentaNoVerificada(usuarioId, otpExpiradoEsperado: Date | null)` exige la expiración
  esperada.** Desaparece el modo "borra cualquier pendiente por id".
- **Cambios nuevos en el registro:**
  - se revisa que la carrera exista ("Selecciona una carrera válida.");
  - un `EGRESADO` se guarda con `periodo_academico = null` (RN-CTA-21);
  - el cuatrimestre se valida de 1 a 11 en el servidor, las mismas opciones que ofrece el formulario.
- **Texto que cambia en el formulario.** El error de correo no institucional ahora dice "Debes usar tu
  correo institucional @utchetumal.edu.mx." (antes "Obligatorio: Usa tu correo institucional"). Es el
  mismo mensaje del servidor.
- **`verificarCorreoDisponibleRegistro` conserva su nombre.** Solo lo usa el paso 1 de la empresa; se
  documentó en su comentario.
- **Pruebas que se quitaron de `cuenta.atomicidad.test.ts`.** Eran 3 de cancelación y 2 de
  `correoAnterior`, porque ese código ya no existe. Se reemplazaron por pruebas del borrado protegido
  (`null`, renovación concurrente, conteo cero) y por las de `registro.test.ts` y
  `registroEmpresa.test.ts`.
- **El envío del código de la empresa con Resend no se tocó (KAN-29).** `git diff` no tiene cambios en
  ese bloque.

## Textos provisionales (por confirmar con el PM)

- `AVISO_MATRICULA_PENDIENTE`: "Esta matrícula tiene un registro pendiente de verificación. Si es tuya,
  termínalo con el código que enviamos al correo de ese registro, o vuelve a intentarlo en unos minutos."
- `AVISO_RFC_PENDIENTE`: "Este RFC tiene un registro pendiente de verificación. Si es de tu empresa,
  termínalo con el código que enviamos al correo de ese registro, o vuelve a intentarlo en unos minutos."

Ambos están en `src/lib/registro/registroPendiente.ts` y no revelan el otro correo.

## Preguntas abiertas para el PM

1. El texto de los dos avisos de arriba (fila 7 de "Detalles por definir").
2. Sigue abierta la otra parte de la fila 7: ¿"Modificar correo" puede borrar el registro anterior si lo
   hace el mismo navegador que lo creó? Se implementó lo que dice el ticket: no lo borra. Quien cambia
   de correo con la misma matrícula espera a que venza el código anterior.
3. Confirmar que un registro cuyo código ya se borró al vencer (`otpExpiresAt = null`) libera su
   matrícula o RFC, como uno con el código vencido.
4. Confirmar el rango de cuatrimestre de 1 a 11, el que ofrece el formulario.

## Hallazgos nuevos (sin número HZ; para que se registren aparte)

1. **Cualquiera puede gastar los reenvíos de un registro pendiente.** Verificado leyendo el código:
   `reenviarOTPAction` en `src/actions/auth.ts`.
   - Es una acción pública que recibe solo el correo. También la disparan
     `verificarCorreoDisponibleRegistro` y registrarse con un correo pendiente cuyo código venció.
   - Quien conoce el correo puede reemplazar el código del dueño, gastar sus 4 reenvíos hasta el
     bloqueo y alargar `otpExpiresAt`. Eso retiene la matrícula o el RFC más de 15 minutos.
   - Sus respuestas distinguen "Usuario no encontrado" de "Usuario ya está verificado": revelan qué
     correos tienen cuenta.
   - Se relaciona con HZ-06, HZ-11 y KAN-52.
2. **Otras acciones revelan datos de una cuenta a partir de su correo.** Verificado leyendo el código.
   - `prepararModificacionCorreoAction(correo)` devuelve el rol (`EMPRESA`, o `ESTUDIANTE` por
     defecto), así que revela si un correo es de empresa.
   - `establecerCookieRegistroPendienteAction` revela si un correo tiene un registro pendiente.
   - Severidad baja.
3. **El middleware pone `registro_pendiente` con cualquier `?email=`** (`src/middleware.ts:10-21`).
   - Un enlace armado deja a quien lo abre en la pantalla del código de otro correo hasta que presiona
     "Volver".
   - Desde KAN-32, si ese correo no existe o ya está verificado, la cookie se borra sola.
   - Severidad baja.
4. **`registrarEmpresa` responde con error aunque la cuenta ya existe** cuando falla el envío con
   Resend: el usuario y la cookie se crean antes del envío. Es del envío (KAN-29). Con KAN-32, volver a
   registrarse lleva a la pantalla del código.
5. **El paso 1 del estudiante no revisa si el correo ya está registrado.** Solo lo hace el de la
   empresa, así que el estudiante se entera al final del paso 3. Es UX y ya pasaba antes.
6. **Next 16 avisa al arrancar:** "The 'middleware' file convention is deprecated. Please use 'proxy'
   instead." Es informativo.

## Pendiente

- No se probó en un navegador real el envío de un formulario completo de registro: las acciones de
  servidor se probaron con Prisma simulado, y el formulario con jsdom.
- No se hizo push ni MR.
