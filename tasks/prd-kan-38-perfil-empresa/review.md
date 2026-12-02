# Revisión · KAN-38 · Editar el perfil de una empresa aprobada, su correo y su constancia fiscal

**Rama:** `feat/kan-38-perfil-empresa` contra `develop`

**Commits revisados:**
- `c9a437a` feat(empresa): perfil editable para la aprobada, cambio de correo y nombre comercial, y bitácora de la CSF
- `8d1d887` docs(spec): registra KAN-38 con su PRD y marca RN-EMP-11, RN-EMP-12 y RN-EMP-16

El commit `4975280` solo marca el ticket 21 en `tickets.md`.

**Después de la revisión:** un commit de código (`c25d81e`) y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES.
- Hubo un problema de severidad alta, que era una decisión de producto. El PM la tomó y quedó resuelto.
- De los de severidad baja, se corrigieron los que introduce este ticket. Lo que viene de antes o está latente
  quedó registrado (HZ-104, HZ-105).
- Quedan tres preguntas para el PM.

## Resumen de la revisión

- **Lo que está bien:**
  - «Ese correo ya está en uso» solo aparece con la contraseña correcta.
  - El código cuenta cada intento antes de comparar, compara en tiempo constante y respeta la espera para pedir
    otro aunque lleguen peticiones en paralelo.
  - La contraseña tiene el mismo límite que el login.
  - El orden de bloqueo es el de la desactivación: admin, luego cuenta, luego Empresa.
  - Ningún componente de cliente importa Prisma ni el correo.
  - La descarga de la CSF queda registrada antes de entregar el archivo.
  - El borrado a los 30 días filtra bien por estado.
- **Spec:** coincide con el código, salvo lo que se corrigió abajo (punto 8).

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Alta | **Con el cambio que hace la propia empresa, la persona que se va podía quedarse con el acceso.** Si el reclutador que se va hacía el cambio con el código que le dictaba la persona nueva, su sesión seguía abierta y su contraseña seguía sirviendo. Chocaba con DEC-018. | **Decisión del PM (2026-11-18): se hace igual que el admin.** La contraseña anterior deja de servir, se cierran todas las sesiones (también la de quien confirmó) y al correo nuevo le llega el enlace para crear la contraseña. La pantalla lleva a iniciar sesión, que explica cómo entrar. Pruebas unitarias, de pantalla y contra PostgreSQL. |
| 2 | Baja | **Interbloqueo entre el cambio de correo y la cola de correos.** La cola bloquea la Empresa y después crea la notificación de la empresa, que toma su cuenta. El mismo cruce ya existía con la desactivación. | Viene de antes. Se agregó a **HZ-104**. La cola lo trata como un intento fallido y lo vuelve a intentar más tarde. |
| 3 | Baja | **Un correo de la cola que ya se estaba enviando podía salir al correo anterior.** | La cola revisa que el destinatario siga siendo el mismo antes de enviar y al registrar el resultado. Si cambió, el aviso se queda para la siguiente corrida, ya con el correo nuevo. Con prueba. |
| 4 | Baja | **Si algún día se borra una empresa,** su bitácora y su cola conservarían los correos y nombres de sus responsables. Hoy no pasa: las empresas no se dan de baja. | Latente. Registrado como **HZ-105**. |
| 5 | Baja | **El diálogo del admin conservaba los datos del cambio anterior,** con la casilla «Confirmé con la empresa…» marcada. | Cada diálogo se abre con los datos de hoy, sin motivo y sin la confirmación marcada. La comprobación en Chrome encontró que el nombre comercial reaparecía con el valor anterior; también quedó corregido. Con pruebas. |
| 6 | Baja | **Una prueba de «Cuenta» dependía del tiempo.** | Espera a que termine el reenvío antes de pulsar «Cancelar». |
| 7 | Baja | **El nombre comercial encolaba el aviso a una cuenta desactivada.** | Sin aviso si la cuenta no está activa; el cambio y la bitácora sí quedan. Con prueba. |
| 8 | Baja | **Textos:** el spec decía que el código se guarda «cifrado» (solo se guarda su huella HMAC). El aviso de Inicio ofrecía completar en «Editar perfil» también los datos legales. El historial de 50 movimientos podía llenarse de descargas. | Spec corregido. El aviso de Inicio separa el perfil público de los datos legales («comunícate con Vinculación»). El historial muestra hasta 100. |
| 9 | Baja | **Huecos de pruebas** de los cruces de la confirmación con otras acciones. | La confirmación toma la cuenta `FOR UPDATE` antes que la Empresa, igual que el cambio por el admin, que tiene su prueba de cruce con la desactivación. El cruce con la cola queda en HZ-104. |

## Para el PM

Están en la fila 13 de «Detalles por definir»:
1. El enlace para crear la contraseña dura 15 minutos, como el de recuperación (si vence, se usa «¿Olvidaste tu
   contraseña?»). ¿Basta?
2. La empresa ve en su correo el motivo del cambio de nombre comercial. ¿Está bien?
3. Los avisos al correo anterior y del nombre comercial salen por la cola, en la siguiente corrida diaria, hasta
   que el ticket 4 (KAN-29) haga que la cola salga al momento. El código y el enlace sí salen al momento.

## Verificación

- `npx vitest run`: 2492 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 93 en verde. Ocho son de este ticket:
  - el cambio completo por la empresa, con la contraseña anterior ya inservible y el enlace creado;
  - 8 intentos del código en paralelo;
  - el correo nuevo tomado por otra cuenta mientras tanto;
  - el cambio por el admin y su cruce con una desactivación;
  - el nombre comercial;
  - el borrado de la CSF a los 30 días;
  - la descarga y las dos revisiones de la CSF en el historial.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 450 problemas, igual que `develop`.
- `npm run build`: compila.
- **En Chrome**, con el build de producción y una base temporal, antes y después de las correcciones:
  - **Empresa aprobada:**
    - ve «Editar perfil»; el logo solo tiene «Cambiar»;
    - su única foto no tiene la X; la descripción vacía no se guarda;
    - los cambios de descripción, sitio web y teléfono se guardan y sigue aprobada con su vacante abierta;
    - los pasos 1 y 2 son de solo lectura, con el aviso de Vinculación y el enlace a «Cuenta».
  - **Cambio de correo por la empresa:**
    - la contraseña equivocada no envía nada; pedir otro código respeta la espera;
    - el código equivocado dice cuántos intentos quedan;
    - el correcto cambia el correo y al responsable.
    - Tras la corrección: lleva a iniciar sesión con el aviso de cómo entrar, la contraseña anterior ya no sirve y
      el enlace quedó creado.
    - Otra sesión con la versión anterior deja de servir (comprobado con `curl`).
  - **Admin:**
    - cambia el nombre comercial y el correo, con motivo;
    - el historial muestra los tres cambios con quién y por qué;
    - la descarga de la CSF (por `curl`) y su revisión aparecen en el historial;
    - al reabrir un diálogo, trae los datos de hoy.
  - En el entorno de prueba no hay servicio de correo: el código no llega, y para seguir se puso en la base un
    código conocido. El enlace tampoco sale, y la pantalla lo avisa.
