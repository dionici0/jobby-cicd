# Tech Spec · KAN-32 · Registro: correo de empresa, validaciones y registros pendientes

## Executive Summary

Las reglas del formulario de registro pasan a un módulo puro, `src/lib/registro/esquemas.ts`, que usan
el formulario (`"use client"`) y las acciones de servidor. Cada acción valida con `safeParse` antes de
leer la base: si algo falla, devuelve `{ success: false, error }` y no crea nada. El correo se normaliza
(sin espacios, minúsculas) en el esquema y en cada búsqueda.

Para proteger los registros pendientes (RN-CTA-06):

- se quitan las dos formas de borrar por correo (`correoAnterior` y `cancelarRegistroPendienteAction`);
- registrarse con un correo pendiente ya no actualiza nada;
- una matrícula o un RFC con el código vigente devuelve un aviso neutro.

`eliminarCuentaNoVerificada` exige la expiración que se leyó, así que solo borra un registro cuyo código
sigue vencido. El bucle de HZ-14 se corta con un Route Handler que borra la cookie y regresa a la página
de origen.

## System Architecture

### Component Overview

**Nuevos**

| Archivo | Qué hace |
|---|---|
| `src/lib/registro/esquemas.ts` | Esquemas zod de estudiante y empresa, `normalizarCorreo`, `describirErroresRegistro`. Sin dependencias de servidor: lo importa el cliente |
| `src/lib/registro/registroPendiente.ts` | Funciones puras: `codigoVencido`, `destinoTrasLimpiarCookie`, avisos de matrícula y RFC (texto provisional) |
| `src/lib/registro/cacheRegistro.ts` | Prepara y lee el borrador del formulario en `sessionStorage`, siempre sin contraseñas (HZ-20) |
| `src/actions/_registroPendiente.ts` | Utilidades de servidor sin `"use server"` (patrón de `perfil/_shared.ts`): `establecerCookieRegistroPendiente` y `llevarAPantallaDeCodigo` |
| `src/app/verificar-correo/limpiar/route.ts` | `GET`: borra `registro_pendiente` y redirige a `desde` (solo `/`, `/login` o `/registro`) o a `/login` |

**Modificados**

| Archivo | Cambio |
|---|---|
| `src/actions/registro.ts` | `registrarEstudiante` y `verificarCorreoDisponibleRegistro` |
| `src/actions/registroEmpresa.ts` | `registrarEmpresa`. El bloque de envío con Resend queda igual |
| `src/actions/auth.ts` | `loginAction` (minúsculas). OTP y cookie: normalizan el correo. Se borra `cancelarRegistroPendienteAction` |
| `src/app/api/v1/auth/login/route.ts`, `verify-otp/route.ts` | El esquema hace `trim().toLowerCase()` antes de `.email()` |
| `src/lib/postulaciones/cascadasCuenta.ts` | `eliminarCuentaNoVerificada(usuarioId, otpExpiradoEsperado: Date \| null)` ahora exige la expiración esperada |
| `src/middleware.ts` | Al redirigir a `/verificar-correo`, agrega `desde=<ruta original>` |
| `src/app/verificar-correo/page.tsx` | Si el correo no existe o ya está verificado, redirige a `/verificar-correo/limpiar?desde=…` en vez de `/login` |
| `src/app/registro/page.tsx` | Usa los esquemas compartidos, quita el campo oculto `correoAnterior` y guarda el borrador sin contraseña |
| `src/app/verificar-correo/OTPClient.tsx` | "Modificar correo" ya no escribe `correoAnterior`; se quita el import de la acción borrada |
| `src/lib/correoInstitucional.ts` | Exporta el mensaje de correo no institucional para reutilizarlo |

### Flujo de datos

```
Formulario (cliente) ── zod (mismo esquema + confirmPassword) ──▶ acción de servidor
  acción: safeParse ─▶ busca el correo ─▶ pendiente: pantalla del código, sin cambios
                                        ├▶ verificado: "Este correo ya está registrado en Joby."
                                        └▶ libre: matrícula o RFC ─▶ verificado: error
                                                                    ├▶ pendiente con código vigente: aviso neutro
                                                                    └▶ pendiente con código vencido: lo borra y crea el nuevo
```

## Implementation Design

### Core Interfaces

```ts
// src/lib/registro/esquemas.ts
export const correoSchema = z.string({ error: "Ingresa tu correo." }).trim().toLowerCase()
  .email("Correo inválido");
export const camposRegistroEstudiante = z.object({ correo: correoInstitucionalSchema, password, nombre,
  apellidoPaterno, apellidoMaterno, matricula, carreraId, estatus_academico, periodo_academico,
  aceptaTerminos, aceptaNotificacionesEmpleo });
export const registroEstudianteSchema = camposRegistroEstudiante.superRefine(validarPeriodoAcademico);
export const registroEmpresaSchema = z.object({ correo: correoSchema, password, nombre_comercial, rfc,
  nombre, apellidoPaterno, apellidoMaterno, cargo_contacto, aceptaTerminos, aceptaNotificacionesEmpleo });
export function normalizarCorreo(correo: string): string;              // trim + toLowerCase
export function describirErroresRegistro(error: z.ZodError): string;   // "Revisa los datos del registro: …"
```

```ts
// src/lib/registro/registroPendiente.ts
export function codigoVencido(otpExpiresAt: Date | null, ahora?: Date): boolean; // null cuenta como vencido
export function destinoTrasLimpiarCookie(desde: string | null, base: string): string;
export const AVISO_MATRICULA_PENDIENTE: string; // texto provisional, por confirmar con el PM
export const AVISO_RFC_PENDIENTE: string;       // texto provisional, por confirmar con el PM
```

El formulario extiende los campos compartidos con `confirmPassword` y su `superRefine` (coincidencia
de contraseñas + `validarPeriodoAcademico`). Así las reglas viven en un solo lugar.

### Data Models

No cambia `prisma/schema.prisma`. Reglas de cada campo (RN-CTA-07):

| Campo | Regla | Mensaje |
|---|---|---|
| `correo` (estudiante) | sin espacios, minúsculas, correo válido, termina en `@utchetumal.edu.mx` (RN-CTA-01) | "Correo inválido" / "Debes usar tu correo institucional @utchetumal.edu.mx." |
| `correo` (empresa) | sin espacios, minúsculas, correo válido, cualquier dominio | "Correo inválido" |
| `password` | 8 caracteres o más | "La contraseña debe tener al menos 8 caracteres" |
| `nombre`, `apellidoPaterno` | `trim`, 2 caracteres o más | los del formulario |
| `matricula` | exactamente 10 dígitos | "La matrícula debe tener exactamente 10 números" |
| `carreraId` | entero positivo (hasta 9 cifras); la acción revisa que exista | "Selecciona tu carrera" / "Selecciona una carrera válida." |
| `estatus_academico` | `ACTIVO` o `EGRESADO` (`INACTIVO` se rechaza) | "Selecciona un estatus académico válido" |
| `periodo_academico` | con `ACTIVO`, entero de 1 a 11 (las opciones del formulario); con `EGRESADO` se guarda `null` | "Selecciona en qué cuatrimestre estás" |
| `rfc` | vacío, o `^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$` tras `trim().toUpperCase()` | "RFC inválido (Ej: XAXX010101000)" |
| `nombre_comercial`, `nombre`, `apellidoPaterno`, `cargo_contacto` (empresa) | `trim`, 2 caracteres o más | los del formulario |
| `aceptaTerminos` | `true` | los del formulario |

Las claves desconocidas (por ejemplo `correoAnterior`) se descartan al validar.

### API Endpoints

**Server Actions**

- `registrarEstudiante(datos, redirectTarget?)`: valida y luego sigue el flujo de arriba.
  - Correo pendiente: va a `llevarAPantallaDeCodigo`.
    - Con el código vigente, renueva la cookie y redirige con `status=already_sent`.
    - Si no, llama a `reenviarOTPAction`.
    - En ningún caso hace `user.update`.
  - Matrícula pendiente:
    - con el código vigente, `{ success: false, error: AVISO_MATRICULA_PENDIENTE }`;
    - vencido o `null`, `eliminarCuentaNoVerificada(id, otpExpiresAt)` y continúa.
- `registrarEmpresa(entrada)`: igual, con el RFC. Se valida en `entrada` y el resultado se llama `datos`,
  así el bloque de envío con Resend no cambia.
- `verificarCorreoDisponibleRegistro(correo)`: valida con `correoSchema` (cualquier dominio). Lo demás no
  cambia. Solo lo usa el paso 1 de la empresa.
- `loginAction(formData)`: `normalizarCorreo` antes de `findUnique`.
- `verificarOTPAction`, `reenviarOTPAction`, `establecerCookieRegistroPendienteAction` y
  `prepararModificacionCorreoAction` normalizan el correo que reciben. No hay otros cambios.
- `cancelarRegistroPendienteAction`: se borra. Ninguna pantalla la usa y era un endpoint público que
  borraba con solo el correo.

**Route Handlers**

- `POST /api/v1/auth/login` y `POST /api/v1/auth/verify-otp`: correo con `trim().toLowerCase()`.
- `GET /verificar-correo/limpiar?desde=/ruta`: borra `registro_pendiente` y responde 307 a `desde`. Solo
  acepta `/`, `/login` o `/registro` del mismo origen, con su query; con cualquier otro valor va a `/login`.

### Arreglo de la cookie (HZ-14)

Hoy el bucle es así:

1. El middleware manda `/`, `/login` y `/registro` a `/verificar-correo?email=X` mientras exista la cookie.
2. La página redirige a `/login` si `X` no existe o ya está verificado, pero no puede borrar la cookie.

Un Server Component no puede modificar cookies y el middleware no consulta la base, por eso:

1. El middleware agrega `desde=<pathname+search>` a su redirección.
2. La página, si el correo no existe o ya está verificado, redirige a `/verificar-correo/limpiar?desde=…`.
3. El Route Handler borra la cookie en la misma respuesta 307 hacia `desde`. La siguiente petición ya no
   trae cookie y la página carga normal.

`/verificar-correo/limpiar` no entra en el `matcher` del middleware: es exacto para `/verificar-correo`.

### Borrado protegido (`eliminarCuentaNoVerificada`)

Ahora la expiración esperada es obligatoria (`Date | null`). Solo borra si se cumplen las tres:

- la cuenta sigue sin verificar;
- `otpExpiresAt` es exactamente la que se leyó (`null` incluido);
- el código sigue vencido.

El `deleteMany` repite esa condición, como ya lo hacía con una fecha. Desaparece el modo "borra cualquier
pendiente por id" que usaban `correoAnterior` y la cancelación.

## Integration Points

- `sendEmail` (`@/lib/mail`) se sigue usando como hoy en el registro de estudiante y en
  `reenviarOTPAction`. No hay correos nuevos.
- Resend directo en `registroEmpresa.ts`: no se toca (KAN-29).
- El registro no usa sesión: las acciones son públicas por diseño. Por eso validan todo y no confían en
  el formulario.

## Testing Approach

### Unit Tests

Vitest, con Prisma, `sendEmail`, `next/headers`, `resend` y `bcryptjs` simulados. Cada nombre lleva el ID
de la regla.

- `src/lib/registro/esquemas.test.ts`: RN-CTA-07 (cada campo y la normalización del correo), RN-CTA-01
  (estudiante con Gmail rechazado), RN-CTA-02 (empresa con cualquier dominio).
- `src/lib/registro/registroPendiente.test.ts`: `codigoVencido` (RN-CTA-06) y `destinoTrasLimpiarCookie`
  (HZ-14).
- `src/lib/registro/cacheRegistro.test.ts`: el borrador no lleva contraseñas (HZ-20).
- `src/actions/registro.test.ts` y `src/actions/registroEmpresa.test.ts`: los puntos 1 a 3 de "Cómo
  comprobarlo".
  - Gmail en el paso 1 de la empresa.
  - Registro repetido sin `user.update`.
  - Matrícula o RFC vigente: sin correo y sin la otra dirección. Vencido: borra y crea.
  - `correoAnterior` ignorado.
  - Datos alterados: no se crea nada.
  - Correo en minúsculas.
- `src/actions/auth.test.ts`: login con mayúsculas (web) y que `cancelarRegistroPendienteAction` ya no
  existe (RN-CTA-06).
- `src/app/api/v1/auth/login/route.test.ts`: login con mayúsculas (app).
- `src/middleware.test.ts`, `src/app/verificar-correo/page.test.ts` y `limpiar/route.test.ts`: punto 5
  (HZ-14).
- `src/lib/postulaciones/cascadasCuenta`: se ajustan las pruebas de `cuenta.atomicidad.test.ts` (quedan
  las de cancelación y `correoAnterior` reemplazadas) y se agrega el caso `null`.

### Integration Tests

- `src/app/registro/page.test.tsx` (jsdom + Testing Library), en el flujo de empresa:
  - `negocio@gmail.com` avanza al paso 2;
  - un correo sin `@` no avanza;
  - al terminar, el borrador en `sessionStorage` no tiene la contraseña;
  - un borrador viejo con contraseña se limpia al cargar.
- `src/app/verificar-correo/OTPClient.test.tsx`: "Modificar correo" no escribe `correoAnterior` y no
  llama a ninguna acción de borrado.

### E2E Tests

No aplica (no hay Playwright). Revisión opcional con `npm run dev -- -p 3202` contra una base temporal.

## Development Sequencing

### Build Order

1. Esquemas y funciones puras (`src/lib/registro/*`), con sus pruebas. Todo lo demás depende de ellos.
2. Acciones de registro, el borrado protegido y la eliminación de `cancelarRegistroPendienteAction`
   (RN-CTA-02, RN-CTA-06, RN-CTA-07), con sus pruebas.
3. Login y búsquedas en minúsculas (web y app).
4. Cookie sin rebote (middleware, página y Route Handler).
5. Cliente: formulario y `OTPClient` (HZ-20, `correoAnterior`).
6. Spec y hallazgos.

### Technical Dependencies

Ninguna: no hay migraciones ni variables nuevas. Para `npm run build`, `RESEND_API_KEY` debe tener
algún valor (HZ-87).

## Monitoring and Observability

- Sin cambios: las acciones registran con `console.error` los errores inesperados (logs de Vercel).
- Los errores de validación no se registran: son respuestas esperadas.

## Technical Considerations

### Key Decisions

- **Esquemas en `src/lib`, no en el archivo de la acción.** Todo lo que exporta un archivo `"use server"`
  es un endpoint, y el cliente no puede importar de él.
- **Se borra `cancelarRegistroPendienteAction` en vez de protegerla.** La cookie `registro_pendiente` no
  sirve de prueba de propiedad: el middleware la pone con cualquier `?email=`. La única prueba real es el
  código, y quien lo tiene ya puede verificar.
- **Un `otpExpiresAt` en `null` cuenta como código vencido.** El login y `verificarOTPAction` lo borran
  cuando el código vence. Tratarlo como vigente bloquearía la matrícula hasta la limpieza de 7 días, que
  es lo que DEC-074 quiere evitar. Hoy ese caso reenviaba el código al otro correo.
- **El rebote se corta con un Route Handler y `desde`.** Se descartó consultar la base desde el
  middleware (runtime edge, Prisma). También se descartó mandar siempre a `/login`, porque el ticket
  pide que `/`, `/login` y `/registro` carguen normal.
- **Errores de validación.** Se devuelven todos los mensajes distintos en una sola cadena: el ticket pide
  que la respuesta diga qué falta. Los campos obligatorios tienen mensaje propio en español, para que zod
  no responda en inglés cuando falta una clave.
- **Rango de cuatrimestre de 1 a 11.** Son las opciones del formulario (`CUATRIMESTRE_MAXIMO`). El
  formulario y el servidor usan la misma constante.

### Known Risks

- **Conflictos con KAN-52, KAN-35 y KAN-45.** Los cambios en `loginAction`, `verificarOTPAction` y en
  el formulario son de una línea o están aislados. Quien fusione después conserva el correo en
  minúsculas.
- **El dueño que escribió mal su contraseña ya no la cambia registrándose otra vez.** Es lo que pide
  RN-CTA-06. Puede entrar con la contraseña original o recuperarla después de verificar.
- **"Modificar correo" con la misma matrícula espera a que venza el código anterior.** Pueden ser hasta
  15 minutos, o más si el otro registro reenvía códigos. Queda abierta la fila 7 de "Detalles por
  definir".
- **Correos con mayúsculas ya guardados.** No hay usuarios reales en producción (2026-10-20), así que no
  se migran.

### Standards Compliance

- `services.md`: validar con zod (`safeParse`), devolver objetos simples (`{ success, error, redirect }`),
  `try/catch` con `console.error` y nunca `new PrismaClient()`.
- `auth.md`: se sigue usando `verifiedAt`, y la cookie `registro_pendiente` solo la maneja el flujo de
  registro. El middleware sigue siendo angosto.
- `architecture.md` y `react.md`:
  - el cliente no importa nada de servidor;
  - las utilidades de servidor que no son endpoints van sin `"use server"`;
  - el Route Handler va bajo `src/app`.
- `code-standards.md` e `i18n.md`: nombres y textos en español, funciones con verbo y retornos tempranos.
- `tests.md` y `spec.md`: pruebas Vitest con el ID de la regla en el nombre; el spec y los hallazgos se
  actualizan en el mismo MR.
- `git.md`: Conventional Commits en español, por partes lógicas.

### Relevant and dependent files

- `src/actions/registro.ts`, `src/actions/registroEmpresa.ts`, `src/actions/auth.ts`,
  `src/actions/_registroPendiente.ts`
- `src/lib/registro/esquemas.ts`, `src/lib/registro/registroPendiente.ts`,
  `src/lib/registro/cacheRegistro.ts`, `src/lib/correoInstitucional.ts`,
  `src/lib/postulaciones/cascadasCuenta.ts`
- `src/app/registro/page.tsx`, `src/app/verificar-correo/page.tsx`,
  `src/app/verificar-correo/OTPClient.tsx`, `src/app/verificar-correo/limpiar/route.ts`,
  `src/middleware.ts`
- `src/app/api/v1/auth/login/route.ts`, `src/app/api/v1/auth/verify-otp/route.ts`
- `src/actions/perfil/cuenta.atomicidad.test.ts`
- `docs/spec/01-cuentas.md`, `docs/spec/02-empresa.md`, `docs/spec/hallazgos.md`
