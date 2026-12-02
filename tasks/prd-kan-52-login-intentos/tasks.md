# Resumen de tareas · KAN-52 · Iniciar sesión y código de verificación

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin errores nuevos (línea base de `develop`);
- al final, `npm run build`.

## Tasks

- [x] 1.0 Esquema y migración
  - [x] 1.1 `ContadorIntentos` y `User.intentos_otp_fallidos` en `prisma/schema.prisma`
  - [x] 1.2 `npx prisma migrate dev --name kan52_limite_intentos` contra una base temporal
- [x] 2.0 Piezas compartidas
  - [x] 2.1 `src/lib/rutaInterna.ts` (RN-CTA-09)
  - [x] 2.2 `src/lib/auth/claves.ts` y `src/lib/auth/conexion.ts`
  - [x] 2.3 `src/lib/auth/limiteIntentos.ts` (RN-CTA-18, HZ-45)
  - [x] 2.4 `src/lib/auth/credenciales.ts` (RN-CTA-18, DEC-075)
  - [x] 2.5 `src/lib/registro/accesoPendiente.ts` (HZ-93, HZ-95)
  - [x] 2.6 `src/lib/registro/codigoVerificacion.ts` (RN-CTA-04)
  - [x] 2.7 Pruebas unitarias y de integración con base temporal
- [x] 3.0 Acciones
  - [x] 3.1 `loginAction`, `reactivarCuentaAction` (RN-CTA-08, RN-CTA-18, HZ-84)
  - [x] 3.2 `verificarOTPAction`, `reenviarOTPAction`, `prepararModificacionCorreoAction`; borrar
        `establecerCookieRegistroPendienteAction` (RN-CTA-04, HZ-93, HZ-94)
  - [x] 3.3 `_registroPendiente.ts`, `registrarEstudiante`, `registrarEmpresa`,
        `verificarCorreoDisponibleRegistro` (RN-CTA-06)
  - [x] 3.4 `resetPasswordAction` quita los bloqueos
  - [x] 3.5 Pruebas de las acciones
- [x] 4.0 Pantallas y middleware
  - [x] 4.1 Middleware sin `?email=` (HZ-95)
  - [x] 4.2 `/verificar-correo` con acceso y `redirect` validado (`GET /verificar-correo/abrir` se quitó después, DEC-079)
  - [x] 4.3 `OTPClient` con las acciones nuevas
  - [x] 4.4 `/login`, `/m/login`: redirección interna y aviso "Inicia sesión para terminar…"
  - [x] 4.5 Paso 1 de la empresa manda la contraseña; los `redirect` a `/verificar-correo` sin correo
  - [x] 4.6 Pruebas de páginas, middleware y componentes
- [x] 5.0 App (`/api/v1`)
  - [x] 5.1 `login`, `verify-otp`, `verify-otp/reenviar`, `reset-password`
  - [x] 5.2 Pruebas de las rutas
- [x] 6.0 Tarea diaria
  - [x] 6.1 Trabajo `contadoresVencidos` y su prueba
- [x] 7.0 Verificación y spec
  - [x] 7.1 `npx vitest run` (UTC y `America/Cancun`), `npx tsc --noEmit`, `npm run lint`,
        `npm run build`, `prisma migrate status`
  - [x] 7.2 Revisión en `npm run dev` con una base temporal
  - [x] 7.3 `01-cuentas.md`, `hallazgos.md`, `tickets.md`
  - [x] 7.4 `review.md`
- [x] 8.0 Decisiones del PM tras la revisión
  - [x] 8.1 DEC-078: tras el cuarto reenvío se esperan 24 horas y la espera vuelve a empezar
  - [x] 8.2 DEC-079 (HZ-97): el botón del correo lleva a iniciar sesión, se quita `/verificar-correo/abrir`
        y los correos dicen «Si no fuiste tú, ignora este correo»
  - [x] 8.3 Pruebas, spec (`decisiones.md`, `01-cuentas.md`, `hallazgos.md`, `tickets.md`) y verificación

## Execution Order

- step 1: [1, 2.1]
- step 2: [2]
- step 3: [3, 5, 6]
- step 4: [4]
- step 5: [7]
