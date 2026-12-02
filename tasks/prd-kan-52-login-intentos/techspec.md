# Tech Spec · KAN-52 · Iniciar sesión y código de verificación

## Executive Summary

Se agregan tres piezas compartidas:

- un **limitador en la base** (`ContadorIntentos`) para el login;
- un **acceso firmado al registro pendiente** (cookie o sesión), que reemplaza al
  correo en claro;
- un **módulo del código de verificación**: reenvío, espera escalonada e intentos fallidos.

La web (`src/actions/auth.ts`, registro, páginas) y la app (`/api/v1/auth/*`) usan las mismas piezas, así
que las reglas no se duplican. Hay una migración: la tabla nueva y la columna
`User.intentos_otp_fallidos`.

## System Architecture

### Component Overview

| Módulo | Qué hace |
|---|---|
| `src/lib/rutaInterna.ts` (puro) | `esRutaInterna`, `destinoInterno(ruta, porDefecto)` (RN-CTA-09) |
| `src/lib/auth/claves.ts` | `derivarClave(uso)`: HMAC-SHA256 de `SESSION_SECRET` con una etiqueta por uso |
| `src/lib/auth/limiteIntentos.ts` | Reglas de los dos niveles, consulta y registro atómico de fallos, limpieza (RN-CTA-18) |
| `src/lib/auth/conexion.ts` | IP de la petición (`x-forwarded-for`, `x-real-ip`) |
| `src/lib/auth/credenciales.ts` | `comprobarCredenciales`: limitador, bcrypt con hash de relleno, correo al dueño |
| `src/lib/registro/accesoPendiente.ts` | Firma y lectura de la cookie y del token de la app; `obtenerRegistroPendiente()` |
| `src/lib/registro/codigoVerificacion.ts` | Espera de reenvío, generar y reenviar el código, reservar un intento |
| `prisma/schema.prisma` | `ContadorIntentos` y `User.intentos_otp_fallidos` |
| `src/lib/tareaDiaria/contadoresVencidos.ts` | Trabajo diario que borra los contadores vencidos |

`src/lib/registro/registroPendiente.ts` sigue siendo puro (lo importa el middleware).

### Flujo de datos

```
login ─► comprobarCredenciales ─► consultarBloqueo ─► bcrypt ─► registrarFallo | limpiarConexion
            │ ok y sin verificar
            └─► establecerAccesoPendiente(cookie firmada) ─► /verificar-correo
/verificar-correo ─► obtenerRegistroPendiente(cookie | sesión) ─► OTPClient
OTPClient ─► verificarOTPAction(código) / reenviarOTPAction() / prepararModificacionCorreoAction()
correo ─► /login?aviso=verificar ─► (contraseña, o la cookie del registro vía middleware) ─► /verificar-correo
```

## Implementation Design

### Core Interfaces

```ts
// limiteIntentos.ts
export const NIVEL_CONEXION = { intentos: 10, ventanaMs: 15 * MIN, bloqueoMs: 15 * MIN };
export const NIVEL_CUENTA = { intentos: 30, ventanaMs: 60 * MIN, bloqueoMs: 60 * MIN };
export type Bloqueo = { nivel: "conexion" | "cuenta"; hasta: Date };
export function consultarBloqueoLogin(correo: string, ip: string, ahora?: Date): Promise<Bloqueo | null>;
export function reservarIntentoLogin(correo: string, ip: string, ahora?: Date): Promise<{ conexion: number; cuenta: number }>;
export function nivelExcedido(reserva): "conexion" | "cuenta" | null;
export function registrarFalloLogin(correo: string, ip: string, reserva, ahora?: Date): Promise<{ cuentaRecienBloqueada: boolean }>;
export function devolverIntentoLogin(correo: string, ip: string): Promise<void>;
export function quitarBloqueosLogin(correo: string): PrismaPromise; // va en la transacción del cambio de contraseña

// credenciales.ts
export type ResultadoCredenciales =
  | { ok: true; usuario: UsuarioConPerfiles }
  | { ok: false; motivo: "credenciales" | "bloqueo"; error: string };
export function comprobarCredenciales(correo: string, password: string, ip: string): Promise<ResultadoCredenciales>;

// accesoPendiente.ts
export function establecerAccesoPendiente(usuario: { id: number; correo: string }): Promise<void>;
export function leerAcceso(token: string, uso: "cookie" | "app"): Promise<{ id: number; huella: string } | null>;
export function crearTokenApp(usuario): Promise<string>;
export function obtenerRegistroPendiente(): Promise<User | null>;

// codigoVerificacion.ts
export const MAX_INTENTOS_CODIGO = 5;
export function esperaDeReenvioMs(intentosReenvio: number): number; // tras el cuarto reenvío, 24 h (DEC-078)
export function enlaceVerificacion(usuario: { rol }): string;         // botón del correo: /login (DEC-079)
export function reenviarCodigo(usuario: User, origen: string): Promise<ResultadoReenvio>;
export function reservarIntentoCodigo(usuarioId: number): Promise<boolean>;
export function codigoUtilizable(usuario: Pick<User, "otpCode" | "otpExpiresAt" | "intentos_otp_fallidos">): boolean;
```

### Data Models

```prisma
model ContadorIntentos {
  clave          String    @id      // "login:cuenta:<correo>" o "login:conexion:<correo>:<hmac ip>"
  correo         String?            // para quitar los bloqueos al restablecer la contraseña
  intentos       Int
  ventanaInicio  DateTime
  bloqueadoHasta DateTime?
  vence          DateTime           // la tarea diaria borra las filas vencidas
  @@index([correo])
  @@index([vence])
}
// User
intentos_otp_fallidos Int @default(0)
```

**El intento se cuenta antes de comparar.** Con un bloqueo vigente se responde sin contar. Si no hay
bloqueo, cada nivel suma 1 con una sola sentencia `INSERT … ON CONFLICT ("clave") DO UPDATE`: suma si la
ventana sigue abierta o reinicia en 1 si ya pasó, y devuelve `intentos`.
- Si un nivel pasó de su límite, se responde bloqueo sin llamar a bcrypt. Así, aunque lleguen muchas
  peticiones a la vez, nunca se comparan más de 10 por conexión ni 30 por cuenta en cada ventana. La
  revisión de KAN-52 lo encontró con una ráfaga en paralelo.
- Si la contraseña falla, o el intento pasó del límite, los niveles que llegaron a su límite se bloquean
  con `UPDATE … WHERE "bloqueadoHasta" IS NULL OR "bloqueadoHasta" <= ahora`. Esa condición también
  decide quién envía el correo del nivel 2: solo la petición que puso el bloqueo. El correo sale con
  `after()`, después de responder, así que el tiempo de respuesta no revela si la cuenta existe.
- Si la contraseña es correcta, se borra la fila de la conexión y la cuenta recupera el intento
  (`GREATEST("intentos" - 1, 0)`).
- `vence` es `ahora + ventana + bloqueo`.
- Las fechas del SQL directo van como texto ISO con `::timestamp`, en UTC como las de Prisma, sin
  depender de la zona de la sesión de PostgreSQL.

**Intento del código.** `updateMany({ where: { id, verifiedAt: null, intentos_otp_fallidos: { lt: 5 } },
data: { intentos_otp_fallidos: { increment: 1 } } })` reserva el intento antes de comparar. PostgreSQL
vuelve a evaluar el `WHERE` al tomar el candado de la fila, así que nunca pasan más de 5. El código se
borra al acertar. Cada código nuevo (registro o reenvío) pone el contador en 0.

### Endpoints

| Endpoint | Cambio |
|---|---|
| `loginAction` | Valida `tipo`, usa `comprobarCredenciales`, ya no reinicia el código, pone el acceso firmado y redirige a `/verificar-correo` sin `email` |
| `verificarOTPAction(codigo)` | Sin parámetro de correo. Sin acceso: `{ error, sinAcceso: true }` |
| `reenviarOTPAction()` | Sin parámetro de correo, usa `reenviarCodigo` |
| `prepararModificacionCorreoAction()` | Sin parámetro; el rol sale del acceso |
| `establecerCookieRegistroPendienteAction` | Se borra |
| `reactivarCuentaAction` | Normaliza el correo y usa `comprobarCredenciales` |
| `registrarEstudiante` / `registrarEmpresa` | Con un pendiente, `llevarAPantallaDeCodigo(pendiente, password, ip)` |
| `verificarCorreoDisponibleRegistro(correo, password)` | Igual, en el paso 1 de la empresa |
| `POST /api/v1/auth/login` | Igual que la web; si falta verificar, devuelve `tokenVerificacion` (429 si hay bloqueo) |
| `POST /api/v1/auth/verify-otp` | Pide `tokenVerificacion` y `otp` |
| `POST /api/v1/auth/verify-otp/reenviar` | Pide `tokenVerificacion` |
| `resetPasswordAction`, `POST /api/v1/auth/reset-password` | Llaman a `quitarBloqueosLogin(correo)` |

### Tokens firmados

Son JWT HS256 con `jose`, con `sub` (id), `uso` (`aud`) y una huella HMAC del correo (`h`). El token va
firmado, no cifrado, así que no lleva el correo. Cada uso tiene su propia clave derivada, así
que un token de un uso no sirve para otro ni como sesión:

- **cookie:** 15 minutos, como la cookie de hoy;
- **app:** 24 horas, para que la app pueda esperar la escalera de reenvío sin volver a pedir la contraseña.

Al leer un token se comprueba que la cuenta exista, que tenga el mismo correo y que siga sin verificar.
Así un token viejo no sirve si la cuenta cambió de correo.

**Botón del correo (DEC-079, HZ-97).** Se quitó el enlace firmado que abría la pantalla del código
(`/verificar-correo/abrir`). El botón lleva a `/login?aviso=verificar` (o `?tipo=empresa&aviso=verificar`):
para verificar hacen falta el código y la contraseña o el navegador del registro. Los correos con el
código llevan `SI_NO_FUISTE_TU`.

### Middleware

- Se quita el bloque que ponía la cookie con cualquier `?email=` (HZ-95).
- Con la cookie, `/`, `/login` y `/registro` van a `/verificar-correo?desde=…`, sin el correo.
- El middleware no valida la firma: corre en Edge y la página ya revisa la cookie. Si no sirve,
  `/verificar-correo/limpiar` la borra.
- El matcher deja de incluir `/verificar-correo`.

## Integration Points

- **Resend (`sendEmail`):**
  - el correo del nivel 2;
  - el reenvío del código, con el botón al login (`enlaceVerificacion`).
- El registro de estudiante usa `sendEmail` con ese botón. El HTML propio del registro de empresa también;
  su manejo de errores queda para KAN-29.
- **Tarea diaria:** trabajo `contadoresVencidos`, antes de `registrosSinVerificar`.

## Testing Approach

### Unit Tests

- `rutaInterna.test.ts`: RN-CTA-09 con `https://`, `//`, `/\`, tabuladores y rutas válidas.
- `limiteIntentos.test.ts`:
  - claves y reglas;
  - qué sentencias se envían, con Prisma simulado;
  - bloqueo con fecha.
- `credenciales.test.ts`:
  - RN-CTA-18: correo inexistente o contraseña incorrecta dan el mismo mensaje;
  - el hash de relleno;
  - el bloqueo con la contraseña correcta;
  - el correo al dueño una sola vez;
  - limpiar la conexión al acertar.
- `codigoVerificacion.test.ts`: RN-CTA-04, la escalera de espera, el reenvío reinicia los intentos.
- `accesoPendiente.test.ts`:
  - firma y lectura;
  - usos que no se mezclan;
  - token vencido;
  - cuenta verificada o con otro correo;
  - sesión de una cuenta sin verificar.
- `auth.test.ts`:
  - RN-CTA-08: `tipo` desconocido, aviso solo con la contraseña correcta;
  - RN-CTA-18: bloqueo;
  - RN-CTA-04: 5 intentos, sin reinicio al entrar;
  - RN-CTA-06: acciones sin acceso, sin `rol` revelado, sin acción de cookie.
- `registro.test.ts` y `registroEmpresa.test.ts`: RN-CTA-06, volver a registrarse con la misma o con
  otra contraseña.
- Middleware, `/verificar-correo`, `OTPClient` y las rutas de `/api/v1`.

### Integration Tests

`limiteIntentos.integration.test.ts` (con `JOBY_TEST_DATABASE_URL`, como
`concurrencia.integration.test.ts`):

- 20 fallos en paralelo cuentan 20 y bloquean una sola vez;
- la ventana se reinicia;
- 10 intentos de código en paralelo reservan solo 5.

### E2E Tests

Con `npm run dev` y una base temporal:

- los pasos de "Cómo comprobarlo";
- `?email=` desde otro navegador;
- el botón del correo.

## Development Sequencing

### Build Order

1. Esquema y migración.
2. Funciones puras (`rutaInterna`, reglas del limitador, espera de reenvío).
3. Limitador, claves, credenciales, acceso pendiente y código de verificación.
4. Acciones de `auth.ts` y del registro.
5. Páginas, middleware y `OTPClient`.
6. `/api/v1`.
7. Tarea diaria.
8. Pruebas, verificación y spec.

### Technical Dependencies

- KAN-26: migraciones ordenadas (ya en `develop`).

## Monitoring and Observability

- `console.warn` cuando se pone un bloqueo de nivel 2, con el correo enmascarado.
- La tarea diaria informa cuántos contadores borró.

## Technical Considerations

### Key Decisions

- **Contar por correo escrito, exista o no:** el bloqueo no revela qué cuentas existen. Las filas de
  correos inventados se borran a la hora y media como máximo.
- **Un login correcto borra solo el contador de su conexión.** El de la cuenta vence solo, así que
  alguien que prueba desde muchas redes no se beneficia de que el dueño entre.
- **Claves derivadas de `SESSION_SECRET` en vez de una variable nueva:** el PM no tiene que agregar nada
  en Vercel. Cada uso tiene su etiqueta, así que un token de un uso no sirve para otro. Las firmas solo
  se validan en el servidor de Node, no en el middleware de Edge.
- **El paso 1 de la empresa recibe la contraseña** para no cambiarle al dueño lo que ya ve hoy.
- **Registrarse con un correo que ya existe siempre revisa la contraseña**, también si la cuenta está
  verificada. Con otra contraseña dice "Este correo ya está registrado en Joby.", igual que una cuenta
  verificada. Así el registro no revela qué correos están pendientes, ni por el mensaje, ni por el
  tiempo, ni por el límite.
- **Tras el cuarto reenvío se esperan 24 horas (DEC-078).** Pasado ese tiempo, el reenvío pone
  `intentos_reenvio` en 0, así que la escalera vuelve a empezar en 1 minuto. La pantalla muestra la
  espera en segundos, minutos u horas (`describirEspera`).

### Known Risks

- **Sin `x-forwarded-for`** (por ejemplo en local), todos comparten la conexión "desconocida". Solo
  afecta al nivel 1, nunca bloquea una conexión entera y en Vercel el encabezado siempre existe.
- **Enlaces viejos con `?email=`:** ya no abren la pantalla. No hay usuarios reales.
- **Cambia el contrato de `/api/v1/auth/verify-otp*`:** ningún cliente del repositorio lo usa (HZ-25).

### Standards Compliance

- Server Actions sin confiar en datos del cliente (`services.md`, `auth.md`).
- La migración con `prisma migrate dev`, sin `db push`.
- Pruebas con el ID de la regla (`spec.md`).
- Textos en español, sin librería de i18n.

### Relevant and dependent files

`src/actions/auth.ts`, `src/actions/_registroPendiente.ts`, `src/actions/registro.ts`,
`src/actions/registroEmpresa.ts`, `src/actions/recovery.ts`, `src/middleware.ts`,
`src/app/verificar-correo/*`, `src/app/login/page.tsx`, `src/app/(mobile)/m/(public)/login/page.tsx`,
`src/app/registro/page.tsx`, `src/app/api/v1/auth/*`, los `redirect` a `/verificar-correo` de
`src/app/empresa/**` y de `src/app/perfil-estudiante-snapshot/[id]/page.tsx`, `src/lib/tareaDiaria/`,
`prisma/schema.prisma`.
