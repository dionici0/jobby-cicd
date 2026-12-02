# PRD · KAN-52 · Iniciar sesión y código de verificación: cada quien por su acceso y con límite de intentos

## Overview

Entrar a Joby tiene seis huecos de seguridad (HZ-06, HZ-08, HZ-11, HZ-45, HZ-84, HZ-93, HZ-94, HZ-95):

- El login dice si un correo existe y con qué rol, aunque la contraseña sea inventada.
- No hay límite de intentos al iniciar sesión ni al escribir el código de verificación. Además, iniciar
  sesión con un código vencido reinicia la espera de reenvío.
- Si alguien altera el formulario, cualquier rol entra por cualquier acceso.
- Un enlace de login preparado puede mandar fuera de Joby justo después de entrar.
- La pantalla del código se abre con solo saber el correo. Desde ahí cualquiera gasta los reenvíos de
  otra persona, y dos acciones revelan si un correo es de empresa o tiene un registro pendiente.

Afecta a estudiantes, empresas y admins al entrar, en la web y en la app (`/m` y `/api/v1`). Fuente:
ticket KAN-52 (ticket 27 de `docs/spec/tickets.md`) y las reglas de `docs/spec/01-cuentas.md`.

**Decisiones del PM (2026-11-04):**
- Para la pantalla del código se eligió la opción 1: solo llega quien demuestra que el registro es suyo,
  desde el navegador donde se registró o inició sesión, o con su contraseña. Con solo el correo, Joby
  pide iniciar sesión.
- Tras la revisión, el botón del correo también lleva a iniciar sesión, y los correos dicen «Si no fuiste
  tú, ignora este correo» (DEC-079, HZ-97).
- Tras el cuarto reenvío se esperan 24 horas y la espera vuelve a empezar (DEC-078).

## Objectives

- Con un correo inexistente o una contraseña incorrecta, el login siempre dice "Credenciales
  incorrectas." (RN-CTA-18, DEC-075).
- El aviso de acceso equivocado solo sale con la contraseña correcta; un `tipo` desconocido se rechaza
  (RN-CTA-08, HZ-84).
- Login en dos niveles: 10 fallos en 15 minutos por cuenta y conexión; 30 fallos en 1 hora por cuenta,
  con correo al dueño. Restablecer la contraseña quita el bloqueo. Contadores en la base (RN-CTA-18,
  HZ-45).
- El código deja de servir tras 5 intentos fallidos, y el login ya no reinicia la espera de reenvío
  (RN-CTA-04, HZ-06).
- Después de entrar o verificar, solo se redirige a rutas internas (RN-CTA-09, HZ-08).
- Nadie usa la pantalla del código de otra persona con solo su correo (RN-CTA-06, HZ-93, HZ-94, HZ-95).
- Medida de éxito: cada punto de "Cómo comprobarlo" del ticket tiene una prueba con el ID de la regla en
  su nombre.

## User Stories

- Como **estudiante o empresa**, quiero que nadie pueda averiguar con contraseñas inventadas si mi correo
  usa Joby.
- Como **dueño de una cuenta**, quiero que nadie pruebe contraseñas sin fin, y enterarme si alguien lo
  intenta muchas veces.
- Como **estudiante en el campus**, no quiero quedarme sin poder entrar porque otro alumno de la misma
  red se equivocó muchas veces.
- Como **estudiante que se registró**, quiero que nadie adivine mi código ni gaste mis reenvíos con solo
  saber mi correo.
- Como **estudiante que se registró en otra computadora**, quiero terminar mi verificación iniciando
  sesión o con el botón del correo.
- Como **usuario**, quiero que un enlace de login nunca me lleve a un sitio falso.

## Core Features

1. **Login sin revelar cuentas.** La contraseña se revisa antes que el acceso elegido. Para un correo
   inexistente también se compara contra un hash de relleno, así la respuesta tarda lo mismo.
2. **Tipo de acceso validado.** `estudiante`, `empresa` o `admin`; si falta, `estudiante`, como hoy.
   Cualquier otro valor se rechaza.
3. **Límite de intentos del login (RN-CTA-18).**
   - Nivel 1, cuenta y conexión: al décimo fallo en 15 minutos, esa cuenta desde esa conexión espera 15
     minutos. Un login correcto desde esa conexión borra su contador.
   - Nivel 2, cuenta: al fallo 30 en 1 hora, la cuenta se bloquea 1 hora y el dueño recibe un correo.
     Restablecer la contraseña quita los dos niveles.
   - Mientras dura el bloqueo, ni la contraseña correcta entra.
   - Se cuenta por correo escrito, exista o no, para que el bloqueo tampoco revele cuentas.
   - Vale igual en "Reactivar cuenta", en `/api/v1/auth/login` y al volver a registrarse con el correo de
     un registro pendiente, porque los tres revisan una contraseña.
4. **Código con 5 intentos (RN-CTA-04).** Cada intento se cuenta antes de comparar, así que ni con
   intentos en paralelo pasan más de 5. Al quinto fallo el código deja de servir y hay que pedir otro, con
   la espera de reenvío de siempre. Un código nuevo vuelve a dar 5 intentos. El login ya no toca el
   código ni la espera. Tras el cuarto reenvío se esperan 24 horas y la espera vuelve a empezar desde 1
   minuto (DEC-078).
5. **Redirecciones internas (RN-CTA-09).** `/login`, `/m/login` y la pantalla del código solo siguen
   rutas que empiezan con una sola "/". Cualquier otra lleva al inicio del rol.
6. **Acceso a la pantalla del código (opción 1).**
   - La cookie `registro_pendiente` va firmada y solo la ponen el registro, el login con la contraseña
     correcta y el reenvío.
   - El botón del correo lleva a iniciar sesión (DEC-079). En el navegador del registro entra directo a
     la pantalla del código.
   - Una sesión abierta de una cuenta sin verificar también sirve.
   - `?email=` ya no sirve de nada. Sin acceso, Joby manda a `/login` con el aviso "Inicia sesión para
     terminar de verificar tu correo." (texto provisional).
   - Verificar, reenviar y "Modificar correo" toman el correo del acceso, no de lo que mande el
     navegador. Se borra `establecerCookieRegistroPendienteAction`.
   - Volver a registrarse con el correo de un registro pendiente, o escribirlo en el paso 1 de la
     empresa, lleva a su pantalla del código solo con la misma contraseña. Si no, dice "Este correo ya
     está registrado en Joby.", como con una cuenta verificada.
7. **App (`/api/v1`).**
   - El login de una cuenta sin verificar devuelve `tokenVerificacion`.
   - `verify-otp` y `verify-otp/reenviar` piden ese token en vez del correo.
   - Ningún cliente del repositorio usa esos endpoints: la app Android abre las páginas `/m`.

## User Experience

- **Login:** con datos incorrectos siempre dice "Credenciales incorrectas.". Al intento 11 dice
  "Demasiados intentos fallidos. Espera N minutos para volver a intentarlo." En el nivel 2 dice "Esta
  cuenta está bloqueada por 1 hora por demasiados intentos fallidos. Si es tuya, restablece tu
  contraseña para entrar." Los dos textos son provisionales.
- **Correo al dueño (nivel 2):** "Alguien intentó entrar a tu cuenta de Joby muchas veces con una
  contraseña incorrecta. Bloqueamos el acceso por 1 hora. Si no fuiste tú, cambia tu contraseña." Lleva
  un botón a `/recuperar-contrasena`. Texto provisional.
- **Código:** al quinto fallo dice "El código dejó de servir después de 5 intentos. Pide uno nuevo.".
- **Pantalla del código sin acceso:** manda a `/login` con el aviso de arriba.
- **Ana en otra computadora:** inicia sesión con su contraseña y llega a su pantalla del código. El botón
  del correo la lleva a ese mismo login.
- **Reenvíos agotados:** «Ya pediste varios códigos seguidos. Podrás pedir otro en N horas.» (provisional).
- **Correos con el código:** «Si no fuiste tú, ignora este correo. Sin este código nadie puede activar la
  cuenta.»

## High-Level Technical Constraints

- **Contadores en PostgreSQL**, en una tabla nueva con su migración (KAN-26), no en memoria (HZ-45).
  Las filas vencidas las borra la tarea diaria.
- **La conexión es la IP** que manda Vercel en `x-forwarded-for`. Vercel reemplaza ese encabezado, así
  que el cliente no lo puede falsificar. Se guarda como HMAC, no la IP en claro.
- **Firmas** con claves derivadas de `SESSION_SECRET`, una por uso: no hace falta una variable nueva en
  Vercel (RN-CTA-15).
- **Sin usuarios reales en producción:** las cookies viejas con el correo en claro dejan de servir y se
  borran solas (`/verificar-correo/limpiar`).

## Out of Scope

- **Comunidad:** sigue con su limitador en memoria (`src/lib/rateLimit.ts`), porque se define después
  (DEC-058). HZ-45 queda resuelto para el login.
- **Mensaje de recuperación de contraseña:** es de KAN-33 (ticket 8).
- **Cortar sesiones al cambiar la contraseña** (RN-CTA-17): es de KAN-45 (ticket 20).
- **Limitar la app a estudiantes** (HZ-25): es de KAN-49 (ticket 24).
- **El correo que no se envía al registrar una empresa** (HZ-96): es de KAN-29.
- **"Modificar correo" que borra el registro anterior:** sigue abierto (fila 7 de "Detalles por
  definir").
