# PRD · KAN-38 · Editar el perfil de una empresa aprobada, su correo y su constancia fiscal

## Overview

Hoy una empresa aprobada no puede cambiar nada:

- **El perfil queda congelado al aprobarse.** Ni el logo ni la descripción se pueden cambiar. La única salida es
  que la escuela la regrese a correcciones, y eso pausa sus vacantes (DEC-019).
- **Nadie puede cambiar el correo de la cuenta ni el nombre comercial (HZ-52).** Si el reclutador deja la
  empresa, conserva el acceso a los CV. La empresa tampoco puede abrir otra cuenta, porque su RFC ya está
  registrado.
- **La constancia fiscal (CSF) no cumple lo que promete el aviso de privacidad (HZ-53).**
  - Una CSF subida y nunca enviada se queda guardada para siempre.
  - El resultado de cada revisión se sobrescribe en el siguiente ciclo.
  - No queda registro de qué admin la descargó.

Fuente: ticket KAN-38 (ticket 13 de `docs/spec/tickets.md`).
- **Reglas:** RN-EMP-11, RN-EMP-12 y RN-EMP-16.
- **Decisiones:** DEC-017, DEC-018, DEC-021, DEC-045, DEC-050 y DEC-070.

**Respuestas del PM (2026-11-18), fila 13 de «Detalles por definir»:**

1. **El código del cambio de correo** funciona igual que el del registro:
   - 6 dígitos; vence a los 15 minutos y deja de servir al quinto error;
   - para pedir otro se espera 1, 5, 15 y 60 minutos, y después 24 horas (RN-CTA-04, DEC-078).
2. **Cuando el admin cambia el correo:**
   - escribe el correo nuevo y un motivo, y marca que confirmó con la empresa que la persona nueva está autorizada;
   - se cierran las sesiones y la contraseña anterior deja de servir;
   - al correo nuevo le llega un enlace para crear su contraseña.
3. **El nombre, los apellidos y el cargo del responsable** se escriben en el mismo formulario del cambio de
   correo, ya llenos con los actuales:
   - la persona nueva los escribe al confirmar el código;
   - si el cambio lo hace el admin, los escribe él.

   El cambio queda en el historial y la empresa sigue aprobada.
4. **Para cambiar razón social, RFC, estado o municipio**, la empresa aprobada lee «comunícate con Vinculación de
   la UT Chetumal». El admin usa «Pedir cambios», que ya existe. No hay flujo nuevo.

**El historial de la CSF va en la bitácora** (`BitacoraAdmin`, creada en KAN-35): DEC-050 ya incluye ahí las
revisiones y descargas de la CSF.

## Objectives

- **La empresa aprobada edita su perfil público sin volver a revisión (RN-EMP-11).**
  - Puede cambiar descripción, logo, banner, fotos, sitio web, redes y teléfono.
  - No puede quitar el logo, dejar la descripción vacía ni borrar su última foto. Lo revisa el servidor.
  - Razón social, RFC, estado, municipio y contacto se ven, pero no se editan.
- **Cambio de correo por la empresa (RN-EMP-16).** Desde «Cuenta», con su contraseña y un código enviado al correo
  nuevo. Al confirmar:
  - la persona nueva declara que está autorizada y escribe su nombre y su cargo;
  - el correo cambia y se avisa al correo anterior;
  - la contraseña anterior deja de servir, se cierran todas las sesiones y al correo nuevo le llega el enlace
    para crear la contraseña (PM, 2026-11-18, tras la revisión);
  - los correos pendientes de la cola pasan al correo nuevo;
  - el enlace de recuperación del correo anterior se cancela.
- **Cambio de correo y de nombre comercial por el admin (DEC-045),** desde la ficha de la empresa, con un motivo.
- **Historial de la cuenta en la ficha:** cambios de correo y de nombre comercial, y revisiones, descargas y
  borrados de la CSF, con quién y cuándo.
- **CSF (RN-EMP-12):**
  - cada descarga y cada revisión quedan en la bitácora;
  - la CSF que no se envió a revisión se borra a los 30 días, en la tarea diaria.
- **Medida de éxito:** cada punto de «Cómo comprobarlo» del ticket tiene una prueba con el ID de su regla. El
  cambio de correo y el borrado de la CSF también se prueban contra PostgreSQL.

## User Stories

- Como **empresa aprobada**, quiero actualizar mi logo, mis fotos y mi descripción sin perder mi verificación ni
  pausar mis vacantes.
- Como **empresa**, quiero cambiar el correo de la cuenta cuando cambia la persona responsable, para que la
  anterior deje de entrar.
- Como **escuela**, quiero cambiar el correo de una empresa que perdió el acceso y corregir su nombre comercial,
  con un registro de quién lo hizo y por qué.
- Como **escuela**, quiero saber quién descargó y revisó cada CSF, y que las que nunca se enviaron no se guarden
  para siempre.

## Core Features

1. **Edición de la aprobada.**
   - `empresaEditaPerfilPublico` (en `transicionesEmpresa.ts`) deja entrar a la aprobada a los pasos del perfil.
   - En la aprobada:
     - el Paso 1 es solo lectura;
     - el Paso 2 solo edita el teléfono, con `guardarTelefonoEmpresa`;
     - el Paso 3 edita todo, con los mínimos de DEC-017 y DEC-070.
   - El logo y el banner del encabezado se pueden cambiar; el logo no se puede quitar.
2. **Página «Cuenta» de la empresa** (`/empresa/cuenta`):
   - el correo actual;
   - el cambio en dos pasos: pedir el código y confirmarlo con los datos del responsable;
   - reenviar y cancelar.
3. **Ficha de la empresa en el panel:**
   - sección «Cuenta de la empresa», con «Cambiar correo» y «Cambiar nombre comercial»;
   - sección «Historial de la cuenta».
4. **CSF:** registro de descargas y revisiones en la bitácora; trabajo `constanciasSinEnviar` en la tarea diaria.
5. **Textos** que hoy dicen que el perfil está bloqueado, ajustados.

## User Experience

- **Empresa aprobada, en «Perfil Empresarial»:** el botón dice «Editar perfil» y abre el Paso 3.
  - **Paso 1:** muestra los datos legales y «Para cambiarlos, comunícate con Vinculación de la UT Chetumal».
  - **Paso 2:** muestra el contacto y edita el teléfono. Explica que, si cambió la persona responsable, se cambia
    el correo en «Cuenta».
  - **Paso 3:** la descripción es obligatoria. El logo no tiene «Eliminar». La última foto no tiene la X: primero
    se sube la nueva.
- **Empresa, en «Cuenta»:**
  - escribe el correo nuevo y su contraseña, y pulsa «Enviar código»;
  - después escribe el código, revisa su nombre, apellidos y cargo, marca la declaración y confirma;
  - ve que el correo cambió y la pantalla lo lleva a iniciar sesión: entra con la contraseña que crea con el
    enlace que llegó al correo nuevo.
- **Admin, en la ficha:**
  - **«Cambiar correo»** abre un diálogo con:
    - el correo nuevo;
    - el nombre, los apellidos y el cargo, ya llenos con los actuales;
    - el motivo;
    - la casilla «Confirmé con la empresa…».

    Explica que se cierran las sesiones, que la contraseña deja de servir y que al correo nuevo le llega un
    enlace.
  - **«Cambiar nombre comercial»** pide el nombre y un motivo.
  - **«Historial de la cuenta»** lista cada cambio, con fecha, quién y motivo.

Todos los textos nuevos son provisionales y se listan en la fila 13 de «Detalles por definir».

## High-Level Technical Constraints

- **Hay una migración: `kan38_cambio_correo`,** con la tabla `CambioCorreoPendiente`: el correo nuevo, el código
  cifrado, la vigencia, los intentos y los reenvíos. Se agrega a los pasos de producción del ticket 28.
- **No se crea otra tabla de historial:** los cambios de la empresa van en `BitacoraAdmin` con
  `actorTipo = EMPRESA`, como prevé su comentario.
- **Orden de bloqueo**, igual que la desactivación: cuenta del admin, luego cuenta de la empresa, luego Empresa.
- **Los correos:**
  - el código y el enlace para crear la contraseña salen al momento con `sendEmail`: llevan un secreto y no se
    guardan en la cola;
  - los avisos van por la cola, como los demás (KAN-29 hará que salgan al momento).
- **Fechas:** los 30 días de la CSF se cuentan en fechas de Chetumal (KAN-27).

## Out of Scope

- El aviso de privacidad (DEC-076): se revisa con Vinculación.
- Quitar la edición durante la revisión y cambiar «Registrar discrepancia»: es KAN-36.
- La pantalla de la bitácora completa, con todas las acciones: es KAN-47. Aquí solo el historial de la empresa.
- Cambiar la contraseña desde el panel de la empresa (hoy usa «¿Olvidaste tu contraseña?»).
- La campana de la empresa (KAN-43).
