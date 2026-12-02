# Revisión · KAN-52 · Iniciar sesión y código de verificación

Rama `fix/kan-52-login-codigo` contra `develop`. Commits revisados:

1. `4833f70` `docs(spec): completa el ticket 27 con la pantalla del código y agrega su PRD`
2. `a4f7c43` `feat(auth): guarda en la base el límite de intentos del login`
3. `ebd01ae` `fix(auth): protege la pantalla del código y valida el acceso y la redirección`
4. `abbb7ed` `docs(spec): marca las reglas y los hallazgos de KAN-52`

70 archivos, una migración (`ContadorIntentos` y `User.intentos_otp_fallidos`).

**Estado: CAMBIOS SOLICITADOS.** El problema 1 es alto y está en el control central del ticket: con
peticiones en paralelo, el límite del login no se cumple. Los demás problemas son bajos.

## Resumen

La pantalla del código quedó bien cerrada. Revisé todos los lugares que ponen la cookie, reenvían o
revisan un código, y todos exigen una prueba:

- la cookie firmada, que solo ponen el registro, el login con la contraseña correcta, el botón del correo y
  el reenvío;
- el enlace firmado;
- `tokenVerificacion`;
- o una sesión.

Ya no quedan enlaces `?email=` en `src/`. Las claves son una por uso y además se revisa `aud`, así que un
token de un uso no sirve para otro ni como sesión. Al leer un token se vuelve a buscar la cuenta.

Las redirecciones solo van a rutas internas. La reserva del intento del código funciona en paralelo
contra PostgreSQL.

El fallo está en el login: el bloqueo se consulta **antes** de bcrypt y el fallo se cuenta **después**.
Por eso una ráfaga de peticiones simultáneas prueba todas sus contraseñas, aunque pase del límite.

## Qué verifiqué

| Comando / prueba | Resultado |
|---|---|
| `npx vitest run` | `Test Files 104 passed \| 2 skipped (106)` · `Tests 1695 passed \| 51 skipped (1746)` |
| `JOBY_TEST_DATABASE_URL=…/joby_test_kan52 npx vitest run src/lib/auth/limiteIntentos.integration.test.ts` | `6 passed (6)` |
| `TZ=America/Cancun` + base de prueba, suites tocadas (`src/lib/auth`, `src/lib/registro`, acciones, `verificar-correo`, `api/v1/auth`, middleware, `rutaInterna`, `tareaDiaria`) | `27 passed` · `311 passed` |
| `npx tsc --noEmit -p .` | Sin errores |
| `npx eslint` en los archivos nuevos | 0 problemas |
| `npx eslint` en los archivos modificados, contra `git show develop:<archivo> \| npx eslint --stdin` | Ningún problema nuevo. Hay 3 menos: `registro.ts` y `registroEmpresa.ts` tienen una advertencia menos cada uno y `verificar-correo/page.tsx` un error menos (`react-hooks/purity`) |
| `npm run lint` | `✖ 458 problems (263 errors, 195 warnings)` |
| `npm run build` | **No se corrió.** En esta revisión solo se permitió tocar la base de prueba, y el build lee el `.env`. Queda pendiente |
| Conversión de fecha del SQL | Con `SET TIME ZONE 'America/Cancun'`, `'2026-11-04T21:49:21.123Z'::timestamp` da `2026-11-04 21:49:21.123`: se ignora la `Z` y queda la hora UTC. `sumarFallo` está bien en UTC |
| Hash de relleno | `$2b$10$…`, costo 10. `bcrypt.compare` tarda lo mismo que con un hash real (254 ms en 5 comparaciones, igual en los dos) |
| Dos pruebas desechables contra `joby_test_kan52` | Resultados en los problemas 1 y 2. Viven en el scratchpad de la sesión y no se versionaron. La base quedó con 0 filas en `ContadorIntentos` y en `User` |

## Problemas confirmados

### 1. 🟠 Alto · Una ráfaga en paralelo se salta el límite del login (RN-CTA-18)

**Dónde:** `src/lib/auth/credenciales.ts:32-45`:

- `consultarBloqueoLogin` (l. 32);
- `bcrypt.compare` (l. 39);
- `registrarFalloLogin` (l. 45), que llama a `sumarFallo` en `src/lib/auth/limiteIntentos.ts:59-78`.

**Escenario.** Un atacante manda 200 peticiones a la vez a `POST /api/v1/auth/login`, el blanco más fácil
porque es JSON.

1. Todas consultan el bloqueo antes de que se guarde el primer fallo, así que ninguna está bloqueada.
2. Todas comparan su contraseña.
3. El bloqueo llega después, cuando ya se probaron las 200.

Cada hora puede repetirlo. Afecta también a `loginAction`, "Reactivar cuenta" y volver a registrarse,
porque usan la misma función.

**Evidencia (ejecutada contra `joby_test_kan52`):**

```
60 contraseñas en paralelo desde UNA conexión (límite: 10)
RAFAGA-1 {"comparadas":60,"bloqueadas":0,"filas":[{"nivel":"conexion","intentos":60,"bloqueado":true},{"nivel":"cuenta","intentos":60,"bloqueado":true}]}

40 contraseñas incorrectas + la correcta, todas a la vez (límite de la cuenta: 30)
RAFAGA-2 {"comparadas":40,"entroLaCorrecta":true,"intentosCuenta":40,"cuentaBloqueada":true}
RAFAGA-2-DESPUES {"ok":false,"motivo":"bloqueo"}
```

La contraseña correcta entró como intento 41, aunque la regla dice que "mientras dura el bloqueo, ni la
contraseña correcta entra". La prueba de integración actual no lo detecta por dos razones:

- solo prueba que `sumarFallo` cuenta bien;
- `credenciales.test.ts` simula el limitador.

**Arreglo sugerido.** Reservar el intento antes de comparar, igual que ya hace `comprobarCodigo` con el
código (RN-CTA-04):

1. Una sentencia por nivel suma 1 en la misma sentencia y devuelve `intentos` y `bloqueadoHasta`. Si la
   cuenta ya está bloqueada, no suma.
2. Si algún nivel está bloqueado o pasó del límite (`intentos > regla.intentos`), se responde `bloqueo`
   sin llamar a bcrypt. Así, aunque lleguen muchas a la vez, nunca se comparan más de 10 por conexión ni
   30 por cuenta en cada ventana.
3. Si la contraseña falla y el contador llegó al límite, se pone el bloqueo con el `UPDATE` de hoy. El
   aviso al dueño sigue saliendo una sola vez.
4. Si la contraseña es correcta, se borra la fila de la conexión y se devuelve el intento a la cuenta:

   ```sql
   UPDATE "ContadorIntentos" SET "intentos" = GREATEST("intentos" - 1, 0) WHERE "clave" = ${claveCuenta(correo)}
   ```

Hay que agregar a `limiteIntentos.integration.test.ts` dos pruebas con `comprobarCredenciales` real:

- `RN-CTA-18 60 intentos en paralelo desde una conexión comparan como mucho 10`;
- `RN-CTA-18 40 fallos y la contraseña correcta en paralelo: como mucho 30 comparaciones`.

No conviene un candado por cuenta (`pg_advisory_xact_lock`): ocupa una conexión de la base durante cada
bcrypt, y un ataque a una sola cuenta agotaría las conexiones de toda la app.

### 2. ⚪ Bajo · El registro y el paso 1 de la empresa revelan qué correo tiene un registro pendiente (RN-CTA-06, HZ-94)

**Dónde:** `src/actions/registro.ts:44-50` (`registrarEstudiante`), `src/actions/registro.ts:178-192`
(`verificarCorreoDisponibleRegistro`), `src/actions/registroEmpresa.ts:33-38` y
`src/actions/_registroPendiente.ts:30-32`.

**Escenario.** Las dos ramas devuelven el mismo texto, pero solo la del pendiente revisa la contraseña:

- con una cuenta verificada, la acción responde "Este correo ya está registrado en Joby." de inmediato;
- con un registro pendiente, responde lo mismo, pero antes pasa por `comprobarCredenciales`.

Esa revisión tarda un bcrypt y suma un fallo al login. Por eso se distinguen de dos formas:

- **Por tiempo:** basta una sola consulta.
- **Por el contador:** 10 consultas al paso 1 y después un login con ese correo. Si es pendiente, el login
  dice "Demasiados intentos…"; si está verificada, dice "Credenciales incorrectas.".

Esto contradice una decisión del techspec: "Volver a registrarse con otra contraseña dice… como una
cuenta verificada, para no revelar qué registros están pendientes". También contradice el punto 1.3 de
`01-cuentas.md`.

**Evidencia (ejecutada contra `joby_test_kan52`):**

```
ORACULO {"respuestaPaso1": <igual en los dos: "Este correo ya está registrado en Joby.">,
         "msPorConsulta":{"…verificada…":0,"…pendiente…":53},
         "loginDespues":{"verificada":"credenciales","pendiente":"bloqueo"}}
```

**Arreglo sugerido.** Si el correo ya existe, verificado o no y de cualquier rol, pasar siempre por
`comprobarCredenciales`. Así todas las ramas tardan lo mismo y cuentan igual. Solo un pendiente con la
contraseña correcta va a la pantalla del código; todo lo demás responde `CORREO_YA_REGISTRADO`. Falta una
prueba con el ID: `RN-CTA-06 HZ-94 un correo verificado y uno pendiente responden y cuentan igual`.

Es bajo: solo revela que el registro está pendiente, y registrarse ya revela que el correo existe. Aun
así, es mejor que en `develop`, donde el pendiente llevaba directo a la pantalla del código.

### 3. ⚪ Bajo · El fallo que bloquea la cuenta tarda más si la cuenta existe

**Dónde:** `src/lib/auth/credenciales.ts:46`. `avisarBloqueoAlDueno` (Resend) se espera dentro de la
petición.

**Escenario.** En el fallo 30, una cuenta real tarda lo que tarda Resend, de 100 a 500 ms más, y un
correo inventado no. Con 30 intentos se sabe si el correo existe. Es ruidoso: bloquea la cuenta y avisa al
dueño. Lo confirmé leyendo el código.

**Arreglo:** mandar el aviso con `after(() => avisarBloqueoAlDueno(correo))` de `next/server`, que en
Next 16 funciona en acciones y en Route Handlers.

### 4. ⚪ Bajo · El enlace del correo y la cookie llevan el correo dentro del token

**Dónde:** `src/lib/registro/accesoPendiente.ts:36` (`new SignJWT({ correo })`). La prueba es
`accesoPendiente.test.ts:91-96`.

**Escenario.** Un JWT va firmado, no cifrado. Al decodificar un token con el mismo formato se obtiene
`{"correo":"ana@utchetumal.edu.mx","sub":"3","aud":"enlace"}`. La URL
`/verificar-correo/abrir?token=…` queda en los registros de acceso y pasa por el rastreo de clics del
correo, si está activado.

La prueba "HZ-95 el enlace del correo no lleva el correo en claro" pasa, pero solo porque busca
`encodeURIComponent(correo)` y no decodifica el token. HZ-95 dice que "ninguna dirección ni correo lleva
el correo en claro".

**Arreglo.**

- Quitar `correo` del token: basta `sub`, porque PostgreSQL no reutiliza los ids.
- Si se quiere atar el token al correo, guardar `huella(correo)` y compararla con la del usuario.
- Cambiar la prueba para que decodifique el token con `decodeJwt`.

### 5. ⚪ Bajo · `tokenVerificacion` dura 24 horas; el techspec dice 15 minutos

**Dónde:** `src/lib/registro/accesoPendiente.ts:19` (`HORAS_TOKEN_APP = 24`) frente a
`techspec.md:134` ("**app:** 15 minutos"). Ninguna prueba lo fija.

Hay que decidir uno de los dos valores y usarlo en el código, en el techspec y en `01-cuentas.md` 1.3. El
riesgo es bajo, porque el token solo sirve para la cuenta de su dueño.

### 6. ⚪ Bajo · Restablecer la contraseña puede decir que falló cuando sí la cambió

**Dónde:** `src/actions/recovery.ts:178` y `src/app/api/v1/auth/reset-password/route.ts:66`.
`quitarBloqueosLogin` corre después de la transacción.

**Escenario.** Si ese `deleteMany` falla, por ejemplo por un corte de la base:

1. el `catch` responde "Error al actualizar la contraseña…";
2. pero la contraseña ya cambió y el enlace ya se usó;
3. al reintentar, dice "El enlace es inválido".

**Arreglo:** meter el `prisma.contadorIntentos.deleteMany(...)` en el mismo `$transaction([...])`, o
envolverlo en su propio `try/catch` con `console.error`.

### 7. ⚪ Bajo · Todavía hay revisiones de contraseña fuera de `comprobarCredenciales`

**Dónde:** `src/actions/perfil/cuenta.ts:161` (cambiar contraseña) y `:207` (suspender cuenta). Hoy
afirman lo contrario:

- `credenciales.ts:8`: "toda revisión de contraseña pasa por aquí";
- `.claude/docs/rules/auth.md`: "Every password check goes through `comprobarCredenciales`".

**Escenario.** Alguien con una sesión robada prueba `passwordActual` sin límite y luego cambia la
contraseña. La sesión dura 7 días y no se puede cortar (RN-CTA-17 sigue sin cumplirse).

Está fuera del alcance del ticket. Hay dos opciones:

- corregir la frase de los dos documentos;
- o pasar esas dos revisiones por el limitador, con el correo de la sesión.

### 8. ⚪ Bajo · `verify-otp/reenviar` responde 502 cuando otro reenvío se adelantó

**Dónde:** `src/app/api/v1/auth/verify-otp/reenviar/route.ts:28-31`. El aviso "Ya te enviamos un código
nuevo" (`count !== 1` en `reenviarCodigo`) no trae `bloqueado` ni `tiempo_restante`, así que la ruta
responde 502, aunque nada falló.

**Arreglo:** responder 409, o 200 con el aviso.

En la web pasa algo parecido: `_registroPendiente.ts:41` devuelve ese mismo aviso como error y no pone la
cookie. El usuario tiene que volver a intentarlo.

## Notas y observaciones (no son defectos de esta rama)

- **Cualquiera puede bloquear cualquier cuenta por 1 hora**, incluso la de un admin, con 30 peticiones.
  Puede repetirlo justo después de que el dueño restablezca su contraseña. Es lo que decidió DEC-007;
  conviene que el PM lo sepa.
- **La espera de reenvíos agotada deja al usuario sin salida hasta 7 días.** Con 5 códigos de 5 intentos
  cada uno, ni el login ni restablecer la contraseña lo reinician. Ya está anotado como pregunta para el PM
  (fila 27 de "Detalles por definir"). Falta la respuesta.
- **Alguien puede registrarse con un correo ajeno y dejarle su contraseña** (de la familia de HZ-07).
  1. Un tercero registra el correo de otra persona con su propia contraseña.
  2. El dueño del correo abre el botón del correo, que sirve 7 días en cualquier navegador, y verifica.
  3. La cuenta queda verificada con la contraseña del tercero, y los dos pueden entrar.

  No es una regresión, porque el enlace `?email=` hacía lo mismo. Opciones para el PM: pedir una contraseña
  nueva al verificar desde el enlace, o agregar al correo "si no te registraste, ignora este correo".
- **Se puede dejar en otro navegador la cookie de un registro propio.** Quien manda a alguien el enlace
  `/verificar-correo/abrir` de su propio registro deja esa cookie en el navegador que lo abre. Durante 15
  minutos, `/`, `/login` y `/registro` llevan a esa pantalla del código, hasta que se presiona
  "Modificar correo". Antes pasaba con cualquier correo; ahora solo con un registro propio.
- **La tabla `ContadorIntentos` crece con correos inventados:** 2 filas por cada correo nuevo, y solo se
  borran una vez al día. Cada fila le cuesta al atacante un bcrypt en el servidor, así que por ahora está
  acotado.
- **La ventana es fija y empieza con el primer fallo.** Justo cuando la ventana se reinicia caben casi el
  doble de intentos seguidos; por ejemplo, 9 + 9 en el nivel 1. El promedio por hora sí respeta la regla.
- **Se pierde la vacante al verificar desde el botón del correo.** `OTPClient.tsx:144` usa el `redirect`
  de la dirección e ignora el que devuelve `verificarOTPAction` (la intención de postular).
  `/verificar-correo/abrir` no lleva `redirect`, así que tras verificar desde el correo el estudiante va a
  `/inicio` y no a la vacante. Ya pasaba antes.
- **Se pierde el aviso con una cookie inválida.** Con una cookie inválida y sin `desde`,
  `verificar-correo/page.tsx:28` manda a `/limpiar` sin destino, y de ahí a `/login` sin
  `aviso=verificar`.
- **Los textos difieren del PRD.** El mensaje del nivel 2 en `limiteIntentos.ts:113` no es el del PRD
  ("…bloqueada por 1 hora… Si es tuya, restablece tu contraseña…"). Los dos son provisionales; hay que
  alinearlos al confirmar con el PM.
- **Un navegador con la versión anterior suma un fallo.** Si llama a `verificarCorreoDisponibleRegistro`
  con un solo argumento, la contraseña llega vacía y cuenta un fallo para ese registro pendiente. Pasa
  poco.

## Pruebas

**Qué está bien:**

- casi todas las pruebas llevan el ID de la regla;
- la reserva del código está probada contra PostgreSQL con 10 intentos en paralelo;
- el SQL de los contadores está probado con la base real: ventana, bloqueo único, restablecer y tarea
  diaria;
- el middleware y la página prueban el camino de `?email=` desde otro navegador y la limpieza de HZ-14.

**Lo que falta, por importancia:**

1. **La ráfaga del login con `comprobarCredenciales` real** (problema 1). Es la prueba que habría
   detectado el fallo.
2. **Que un pendiente y un verificado respondan y cuenten igual** en el registro y en el paso 1
   (problema 2).
3. **Decodificar el token** en "HZ-95 el enlace del correo no lleva el correo en claro" (problema 4).
4. **Que la web y la app compartan los mismos contadores.** Hoy solo está probado con simulaciones; falta
   una prueba con la base de prueba.
5. **`/login` con `?redirect=https://google.com` lleva al inicio del rol.** Hoy solo se prueba
   `destinoInterno`, no la página.
6. **`llevarAPantallaDeCodigo` con el login bloqueado** responde `CORREO_YA_REGISTRADO`.
7. **`obtenerRegistroPendiente` con la cookie de una cuenta ya verificada y una sesión abierta:** debe
   tomar la sesión.

## Qué está bien hecho

- **Las claves.** `derivarClave` usa una clave por uso y además se revisa `aud`. El IP se guarda como
  HMAC.
- **La lectura de tokens.** `leerAcceso` no oculta la falta de `SESSION_SECRET`, porque esa revisión está
  fuera del `try`.
- **La cuenta del token.** `buscarPendiente` vuelve a revisar que la cuenta exista, que siga sin
  verificar, que tenga el mismo correo y que su rol sea de estudiante o empresa.
- **`sumarFallo`.** Es una sola sentencia `INSERT … ON CONFLICT`, con parámetros (sin inyección) y en
  UTC. El correo al dueño sale una sola vez, gracias a `WHERE "bloqueadoHasta" IS NULL OR …`.
- **`comprobarCodigo`.** Aprovecha que PostgreSQL vuelve a revisar el `WHERE` al tomar el candado de la
  fila, y compara con el código que está en la base.
- **El reenvío.** `reenviarCodigo` lo protege contra el doble clic con un `updateMany` condicionado.
- **El middleware.** Quedó más simple y sin bucles: probé con cookies viejas, de cuentas verificadas y de
  cuentas inexistentes.
- **`esRutaInterna`.** Rechaza `//`, `\` y los caracteres de control, y además resuelve la URL.
- **Sin regresiones** en el registro de estudiante y de empresa, el login de admin, `/m/login`, los
  paneles de empresa ni la intención de postular. `loginAction` conserva la misma prioridad de destinos que
  en `develop`.
- **Lint.** No hay problemas nuevos y hay 3 menos.

## Siguiente paso

1. Arreglar el problema 1 y agregar sus dos pruebas de integración.
2. Decidir los problemas 2, 4 y 5 (son pequeños) y anotar la respuesta en el spec.
3. Correr `npm run build` con una base temporal, como en KAN-32, antes de marcar la tarea 7.4.

## Correcciones (2026-11-04)

Los ocho problemas se corrigieron en esta misma rama.

| # | Corrección |
|---|---|
| 1 | El login reserva el intento en los dos niveles **antes** de comparar (`reservarIntentoLogin`). Si un nivel rebasa su límite, responde bloqueo sin llamar a bcrypt. Si la contraseña falla, bloquea los niveles que llegaron a su límite. Si acierta, borra la fila de la conexión y le devuelve a la cuenta su intento (`devolverIntentoLogin`). Hay tres pruebas de integración nuevas con `comprobarCredenciales` real: 60 contraseñas en paralelo desde una conexión comparan como mucho 10; 40 fallos y la correcta en paralelo comparan exactamente 30 y avisan una sola vez; un acierto devuelve su intento. Pasan con la base en UTC y en `America/Cancun`, y tres veces seguidas |
| 2 | Registrarse con un correo que ya existe siempre revisa la contraseña con `comprobarCredenciales`, también con una cuenta verificada o de admin (`responderCorreoRegistrado`). La respuesta, el tiempo y el conteo son iguales en los tres casos |
| 3 | El correo al dueño sale con `after()`, después de responder (el mismo patrón de DEC-052) |
| 4 | El token lleva una huella HMAC del correo (`h`), no el correo. Hay una prueba que decodifica el token del enlace |
| 5 | El techspec dice ahora 24 horas, que es lo que se usa: la app puede esperar la escalera de reenvío sin volver a pedir la contraseña |
| 6 | Quitar los bloqueos va dentro de la transacción del cambio de contraseña, en la web y en la app |
| 7 | Se registró HZ-98. El comentario de `credenciales.ts`, `auth.md` y `01-cuentas.md` dicen que el alcance son las revisiones sin sesión |
| 8 | `reenviarCodigo` devuelve `yaEnviado`; la app responde 409 y el registro lleva a la pantalla del código |

Se registró como HZ-97 la nota de registrar el correo de otra persona con su propia contraseña. Queda con
opciones para el PM.

**Estado tras las correcciones: APROBADO**, con la verificación de la tarea 7.1 repetida después de los
cambios, incluido `npm run build`.

## Cambios posteriores por decisión del PM (2026-11-04)

- **DEC-078:** tras el cuarto reenvío ya no queda bloqueado hasta la limpieza. Se esperan 24 horas y la
  escalera vuelve a empezar desde 1 minuto. La pantalla muestra «Podrás pedir otro en N horas».
- **DEC-079 (resuelve HZ-97):** el botón del correo lleva a iniciar sesión. Se quitaron
  `/verificar-correo/abrir` y el token "enlace". Todos los correos con el código dicen «Si no fuiste tú,
  ignora este correo. Sin este código nadie puede activar la cuenta.»
- Se volvió a correr la verificación completa de la tarea 7.1 después de estos cambios.
