# PRD · KAN-32 · Registro: correo de empresa, validaciones y registros pendientes

## Overview

El registro de Joby tiene cinco problemas relacionados (HZ-01, HZ-07, HZ-10, HZ-14, HZ-20):

- Desde el 2026-09-27 ninguna empresa puede registrarse desde la web, porque el paso 1 le exige un
  correo `@utchetumal.edu.mx`.
- Cualquiera puede cambiar la contraseña de un registro pendiente, o borrarlo, con solo saber su correo.
- Si alguien escribe la matrícula o el RFC de otro registro pendiente, Joby le muestra el correo de ese
  registro y le reenvía el código.
- El servidor no valida los datos del registro, y el login rechaza un correo escrito con mayúsculas.
- La cookie del registro pendiente puede dejar el navegador rebotando entre páginas, y la contraseña
  queda guardada en `sessionStorage`.

Afecta a estudiantes (`ESTUDIANTE`) y empresas (`EMPRESA`) que se registran o inician sesión. Fuente:
ticket KAN-32 y las reglas de `docs/spec/01-cuentas.md` y `docs/spec/02-empresa.md`.

## Objectives

- Una empresa con cualquier correo válido completa el registro y recibe su código (RN-CTA-02, RN-EMP-02).
- Nadie modifica ni borra el registro pendiente de otra persona (RN-CTA-06, DEC-074).
- El servidor rechaza cualquier dato de registro que el formulario rechazaría (RN-CTA-07).
- El login funciona sin importar las mayúsculas del correo, en la web y en la app.
- Ninguna página entra en un bucle de redirecciones por la cookie `registro_pendiente`.
- La contraseña nunca se guarda en el almacenamiento del navegador.
- Medida de éxito: cada punto de "Cómo comprobarlo" del ticket tiene una prueba que pasa, con el ID de
  la regla en su nombre.

## User Stories

- Como **empresa** con correo de Gmail o de mi dominio, quiero registrarme para publicar vacantes.
- Como **estudiante** con un registro sin verificar, quiero que nadie cambie mi contraseña ni borre mi
  registro antes de que escriba mi código.
- Como **estudiante o empresa**, si alguien ya usó mi matrícula o mi RFC en un registro que nunca
  verificó, quiero poder registrarme cuando ese código venza.
- Como **dueño de un registro pendiente**, no quiero que un tercero vea mi correo solo por escribir mi
  matrícula o mi RFC.
- Como **usuario**, quiero entrar aunque escriba mi correo con una mayúscula.
- Como **usuario que verificó su correo desde otro dispositivo**, quiero que el primer navegador cargue
  normal.
- Caso límite: quien usa "Modificar correo" con la misma matrícula espera a que venza su código anterior
  (máximo 15 minutos).

## Core Features

1. **Correo de empresa libre.**
   - El paso 1 de la empresa revisa que el correo sea válido y que no esté registrado, sin exigir un
     dominio (RN-CTA-02, RN-EMP-02, DEC-005).
   - Los estudiantes siguen necesitando `@utchetumal.edu.mx` (RN-CTA-01).
2. **Registro pendiente protegido** (RN-CTA-06, DEC-074).
   - 2.1 Registrarse otra vez con el correo de un registro pendiente no cambia nada; solo lleva a la
     pantalla del código.
   - 2.2 No hay forma de borrar un registro pendiente sabiendo solo su correo: se quitan `correoAnterior`
     y `cancelarRegistroPendienteAction`.
   - 2.3 Excepción, como hoy: con el código vencido, la misma matrícula o RFC borra el registro anterior
     y deja continuar.
   - 2.4 Con el código vigente, el registro nuevo no continúa. Se muestra un aviso neutro, sin reenviar
     el código y sin mostrar el otro correo.
   - 2.5 "Modificar correo" regresa al formulario sin borrar el registro anterior.
3. **Validación en servidor** (RN-CTA-07).
   - 3.1 Los esquemas zod se comparten entre el formulario y el servidor.
   - 3.2 Si algo falla, no se crea nada y la respuesta dice qué falta.
   - 3.3 Todo correo se guarda y se busca sin espacios y en minúsculas.
4. **Login sin distinguir mayúsculas** (HZ-10): `loginAction` y `POST /api/v1/auth/login` pasan el
   correo a minúsculas antes de buscarlo.
5. **Cookie sin rebote** (HZ-14).
   - Si `registro_pendiente` apunta a un correo inexistente o ya verificado, la cookie se borra.
   - Después de borrarla, `/`, `/login` y `/registro` cargan normal.
6. **Contraseña fuera del navegador** (HZ-20).
   - El formulario no guarda la contraseña en `sessionStorage`; tras "Modificar correo" se vuelve a
     escribir.
   - Si quedó una contraseña de una versión anterior, se borra.

## User Experience

- El formulario se ve igual; no cambia su diseño.
- Cambian algunos textos:
  - errores de validación que ahora devuelve el servidor;
  - el aviso de matrícula o RFC en un registro pendiente (texto provisional);
  - tras "Modificar correo", la contraseña aparece vacía.
- Los mensajes siguen en español y se muestran como hasta ahora: bajo el campo o en un toast de
  `sonner`.
- Funciona igual en móvil; no cambia el diseño responsivo.

## High-Level Technical Constraints

- No cambia `prisma/schema.prisma` ni hace falta migración.
- Se sigue usando `verifiedAt` para el estado de la cuenta (KAN-45 lo cambia después).
- No se toca el envío del código de la empresa (`registroEmpresa.ts`, envío con Resend; es de KAN-29).
- No se agrega límite de intentos del código (es de KAN-52).
- Del login solo se cambia el paso del correo a minúsculas (KAN-52 reescribe el login).
- Seguridad: ninguna respuesta revela el correo de otro registro.

## Out of Scope

- Límite de intentos del código y validar el `redirect` de la pantalla del código (KAN-52, HZ-06, HZ-08).
- Envío de correos con ZeptoMail (KAN-29).
- Quitar `INACTIVO` de la base y pedir confirmar la matrícula (KAN-35, RN-CTA-20).
- Estado de cuenta en una sola columna (KAN-45, DEC-014).
- Limpieza de registros sin verificar a los 7 días (ya hecha en KAN-28, RN-CTA-05).
- Sigue sin decidirse si "Modificar correo" puede borrar el registro anterior cuando lo creó el mismo
  navegador (fila 7 de "Detalles por definir" en `docs/spec/tickets.md`). Este PRD implementa lo que
  dice el ticket: no lo borra.
