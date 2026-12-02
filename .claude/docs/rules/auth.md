# Authentication (cookie session: jose + bcryptjs)

> Scope: how auth works in bolsa-trabajo. Sessions are a **custom HS256 JWT** (`jose`) stored in an
> httpOnly **`session`** cookie holding `{ userId }`; passwords are hashed with **`bcryptjs`**. It is
> **NOT NextAuth, NOT Supabase Auth, NOT Firebase.** Cross-refs: `services.md`, `state-management.md`.

## Big picture

```
Browser
  cookie: session (httpOnly JWT { userId, sv }, 7d)  + registro_pendiente (signed pre-verification JWT, 15m)
        │
Server Components / Layouts / Server Actions / Route Handlers
  getSession() -> verifies the JWT, then checks the account in the DB (not DESACTIVADA, same sesionVersion) -> { userId } | null
  prisma.user.findUnique(...) -> role + entity (estudiante / empresa / admin)
  middleware.ts -> only gates the registro_pendiente flow
```

## Session helpers — `src/lib/session.ts`

```ts
// createSession is called after a successful login/verification
await createSession(user.id);          // signs { userId } with HS256, sets httpOnly `session` cookie (7d)

// getSession is called wherever you need the current user
const session = await getSession();     // -> { userId: number } | null
if (!session) redirect("/login");
```

- The signing key is `process.env.SESSION_SECRET`, read through `getSecreto` from `@/lib/env`. It is
  **required and has no fallback** (RN-CTA-15), like `ENCRYPTION_KEY` (exactly 32 chars) and
  `POSTULAR_INTENT_SECRET`: without any of them `next dev`, `next build` and `next start` stop
  (`next.config.ts` + `src/instrumentation.ts`). Copy `.env.example` to `.env`. Tests get dummy values
  from `vitest.config.ts`.
- The cookie is `httpOnly`, `sameSite: "lax"`, `secure` in production, `path: "/"`.
- **Sessions can be cut (RN-CTA-10, RN-CTA-17).** The JWT carries `sv` = `User.sesionVersion`. To end every
  open session of an account (deactivation, password change or reset), increment `sesionVersion`; never
  try to delete cookies elsewhere. `getSession()` does one cached DB read per request for this.
  Sign a new session with the `sesionVersion` of the same row whose password you compared
  (`createSession(user.id, user.sesionVersion)`). An open tab finds out through polling: the student
  panel through `useNotificacionesLigeras`, the company panel through `<VigiaSesion>`. Both call
  `irAlLogin()`, and `/login` says why the session ended. A new panel without the bell should mount
  `<VigiaSesion>`. A panel page must call `exigirPermisoAdmin(accion)`; the layout check alone does not
  protect it.
- **Account state (DEC-014).** Read the state only from `User.estadoCuenta` (`PENDIENTE`, `ACTIVA`,
  `BAJA_SOLICITADA`, `DESACTIVADA`) with the helpers in `@/lib/auth/estadoCuenta`; `verifiedAt`,
  `deletedAt` and `scheduledDeletionAt` are dates only. Any code that creates an admin or a verified
  account must set `estadoCuenta: "ACTIVA"` (the default is `PENDIENTE`). Deactivate or reactivate only
  through `@/lib/cuentas/desactivacion`.
- `getSession()` returns only `{ userId }`. To get the role or profile, query Prisma:
  `prisma.user.findUnique({ where: { id: session.userId }, include: { estudiante: true, empresa: true } })`.

## Passwords — `bcryptjs`

```ts
import bcrypt from "bcryptjs";
const hash = await bcrypt.hash(password, 10);          // on registration
const ok = await bcrypt.compare(password, user.password_hash);  // on login
```

Never store or log a plaintext password. The hash column is `user.password_hash`.

## Roles & authorization

`user.rol` is the `RolUsuario` enum: `ESTUDIANTE`, `EMPRESA`, `ADMIN`. Authorization is checked
**server-side** in the layout/page/action for each area:

- Student area: `src/app/(dashboard)/*` — requires a session; entity in `user.estudiante`.
- Company area: `src/app/empresa/(dashboard)/*` — `rol === "EMPRESA"`; entity in `user.empresa`.
- Admin area: `src/app/admin/(dashboard)/*` — `rol === "ADMIN"`.

Every password check without a session goes through `comprobarCredenciales` (`@/lib/auth/credenciales`):
web and app login, "Reactivar cuenta" and registering with an existing email. Changing the password and
deleting the account still compare directly (HZ-98). It applies the two-level attempt limit stored in the
`ContadorIntentos` table (`@/lib/auth/limiteIntentos`, RN-CTA-18). It counts the attempt **before** the
bcrypt compare, so parallel requests cannot test more passwords than the limit. It also compares against
a dummy hash for unknown emails and always answers "Credenciales incorrectas." for unknown email or wrong
password. Never compare a password with `bcrypt.compare` directly in a new endpoint.

Login (`loginAction`) rejects an unknown `tipo`. After a correct password, it enforces that the selected
login type matches `user.rol` and returns a friendly
Spanish error otherwise. Always re-check the role in the action/layout that performs the sensitive
work — never trust the client to have restricted the UI.

## Account states to respect

The `User` model carries several lifecycle flags — handle them the way `loginAction` already does:

- `estadoCuenta: "PENDIENTE"` — email not verified yet ⇒ send the user through the **OTP** flow
  (`/verificar-correo`) after giving this browser access with `establecerAccesoPendiente(user)`
  (`@/lib/registro/accesoPendiente`). The code screen and its actions take the email from that access:
  the signed cookie or a session of the unverified account. They never take it from `?email=` or a
  client argument (HZ-93, HZ-95). The email button only leads to `/login` (`enlaceVerificacion`,
  DEC-079): to verify, the person needs both the code and the password or the registering browser.
- `estadoCuenta: "BAJA_SOLICITADA"` (dates in `deletedAt` / `scheduledDeletionAt`) — the student asked to
  leave ⇒ offer reactivation, don't log in.
- `estadoCuenta: "DESACTIVADA"` — the school deactivated it ⇒ no login (`AVISO_CUENTA_DESACTIVADA`), no session.
- OTP fields (`otpCode`, `otpExpiresAt`, `intentos_reenvio`, `ultimo_reenvio_at`,
  `intentos_otp_fallidos`) — 6-digit code, 15-min expiry, 5 failed attempts, progressive resend
  cooldown (1 min → 5 min → 15 min → 1 h → 24 h, then it starts over; DEC-078). Generate, resend and check codes only through `@/lib/registro/codigoVerificacion`
  (`nuevoCodigo`, `reenviarCodigo`, `comprobarCodigo`; RN-CTA-04). Login must not reset them.
- After login or verification, follow a `redirect` only through `esRutaInterna` / `destinoInterno`
  (`@/lib/rutaInterna`, RN-CTA-09).

## Middleware — `src/middleware.ts`

Middleware is **narrow**: it only redirects `/`, `/login` and `/registro` to `/verificar-correo?desde=…`
while the `registro_pendiente` cookie exists. It does not verify the signature, because it runs on Edge;
the page does that. It never sets the cookie from `?email=`. Its `matcher` is `["/", "/login", "/registro"]`.
**Route protection for dashboards is done in layouts via `getSession()`, not in middleware** — keep
it that way unless you deliberately expand the middleware matcher.

## Public / obfuscated URLs

Public pages (`/e/[id]`, `/p/[id]`, `perfil-publico-empresa/[id]`, snapshots) use **obfuscated ids**
from `@/lib/hash` (`encodeId` / `decodeId`) so raw DB ids aren't exposed or enumerable. Decode at the
page boundary and 404 on an invalid hash.

## Password recovery

`/recuperar-contrasena` uses the `PasswordResetToken` model + emailed link (`recovery.ts` action).
Tokens are single-use and time-limited — validate and consume them server-side.

See also: services.md (actions/route handlers), state-management.md, architecture.md.
