# PRD · KAN-47 · Admins, superadmin y registro de acciones de los admins

## Overview

El panel de la escuela no controla quién lo usa ni deja rastro de lo que se hace en él.

- **Los admins solo se crean por script, y siempre como superadmin** (HZ-19). No hay forma de quitarle el acceso a
  quien deja Vinculación.
- **Cualquier admin entra a «Personal y Config»** con el botón «Configurar sistema» del Dashboard y ve la lista de
  admins con sus correos. La página no revisa el permiso.
- **La bitácora (`BitacoraAdmin`) está incompleta** (HZ-36):
  - aprobar, rechazar, pedir correcciones, suspender y reactivar una empresa no dejan quién lo hizo en la bitácora;
  - desactivar o reactivar una cuenta y moderar un reporte tampoco;
  - el envío de la solicitud de la empresa no deja fecha ni registro;
  - los cambios automáticos de una postulación se guardan como «ADMIN» sin nombre.
- **El historial de la ficha de la empresa** manda al navegador el registro completo del admin, con su teléfono, y
  muestra su nombre de hoy, no el de la fecha.
- **No se sabe desde cuándo espera cada solicitud** (RN-ADM-10): la lista ordena por la última edición.
- **Detalles del panel** (HZ-18, HZ-57):
  - las acciones refrescan `/admin/dashboard`, que no existe;
  - una pestaña desconocida en `/admin/empresas` rompe la página;
  - la lista no se pagina ni tiene pestaña «Sin enviar».
- **Un admin abre el expediente de cualquier postulación** escribiendo su dirección, aunque la escuela no ve
  postulaciones (DEC-045).

Fuente: ticket KAN-47 (ticket 22 de `docs/spec/tickets.md`).
- **Reglas:** RN-ADM-02, RN-ADM-07 y RN-ADM-10.
- **Decisiones:** DEC-045, DEC-048, DEC-050 y DEC-051.
- **Hallazgos:** HZ-18, HZ-19 (permisos de superadmin), HZ-36 y HZ-57.

**Respuestas del PM (2026-11-22):**

1. **Bitácora:** sin pantalla nueva y solo con lo necesario. El «Historial de Ping-Pong» (los mensajes a la empresa)
   se queda como está. Las acciones se guardan en la bitácora y las de una empresa se ven en el «Historial de la
   cuenta» de su ficha, que ya existe desde KAN-38.
2. **Datos del admin:** como hoy. «Mis Datos de Administrador» sigue en «Personal y Config», que es solo del
   superadmin; un admin normal no edita sus datos. Su nombre lo escribe el superadmin al crearlo.
3. **Enlace para crear la contraseña:** dura 24 horas, sirve una vez y el superadmin lo puede reenviar mientras el
   admin no la haya creado.
4. **Expediente:** se le quita al admin el acceso al expediente y al CV de una postulación (DEC-045).

## Objectives

### Admins y superadmin (RN-ADM-02, DEC-048)

- Un admin normal no entra a «Personal y Config»: el servidor lo revisa con `puedeAcceder`. El botón «Configurar
  sistema» solo lo ve el superadmin.
- El superadmin crea admins con correo `@utchetumal.edu.mx`, nombre, apellidos y si es superadmin. Joby le manda a
  la persona un enlace para crear su contraseña. Al crearla, su correo queda verificado y su cuenta, activa.
- El superadmin desactiva a un admin con un motivo: pierde el acceso y sus sesiones, y lo que hizo se conserva. No se
  puede desactivar al último superadmin activo ni a uno mismo.
- **Propuesta del implementador:** el superadmin reactiva a un admin desactivado, con motivo. Sin esto, devolverle el
  acceso exigiría tocar la base, porque el correo ya está usado.

### Bitácora (RN-ADM-07, DEC-050)

- Cada acción de un admin guarda quién, cuándo, qué, sobre quién o qué, el motivo y el estado antes y después:
  - empresas: aprobar, rechazar, pedir correcciones, pedir cambios a una aprobada, suspender, reactivar; ya estaban
    la CSF y los cambios de correo y nombre comercial;
  - cuentas: desactivar y reactivar;
  - admins: crear, desactivar y reactivar;
  - moderación: resolver un reporte;
  - ya estaban la matrícula y el retiro de una vacante.
- La empresa queda registrada al enviar o reenviar su solicitud.
- Las acciones automáticas quedan como «Sistema»: el vencimiento de una vacante, el cierre a los 30 días de una
  suspensión, el borrado de una cuenta con la baja programada y la CSF que nunca se envió (esta ya estaba).
- Los cambios automáticos de una postulación (el cierre a los 30 días sin respuesta y el de una suspensión) se
  guardan como «Sistema» en su historial (`PostulacionEvento`), no como «ADMIN».
- Se guarda el nombre que tenía el admin en la fecha, en la bitácora y en el historial de mensajes a la empresa.
- Las acciones sobre una empresa se ven en el «Historial de la cuenta» de su ficha. La empresa sigue viendo los
  motivos, nunca el nombre del admin.

### Plazo de revisión (RN-ADM-10, DEC-051)

- Se guarda cuándo la empresa envió o reenvió su solicitud. Editar la empresa no cambia esa fecha.
- La empresa ve «Enviada el <fecha>» en su panel mientras su solicitud está en revisión.
- En la pestaña «Pendientes», el admin ve la fecha de envío y los días que lleva, de la más antigua a la más reciente.
  No se promete plazo.

### Panel (HZ-18, HZ-57)

- Las acciones refrescan las rutas reales: `/admin`, `/admin/empresas` y la ficha.
- Una pestaña desconocida muestra «Todas». Hay pestaña «Sin enviar» y su tarjeta en el Dashboard. La lista se pagina
  de 20 en 20.
- El historial de la ficha no manda al navegador el registro del admin.
- El admin ya no abre expedientes ni CV de postulaciones; el «Volver» para admins desaparece.

## User Stories

- Como superadmin, quiero dar de alta a una persona nueva de Vinculación sin inventarle una contraseña.
- Como superadmin, quiero quitarle el acceso a quien deja Vinculación, sin perder lo que hizo.
- Como admin normal, no debo ver la lista de admins ni sus correos.
- Como escuela, quiero saber quién aprobó, suspendió o reactivó a una empresa, y cuándo.
- Como empresa, quiero saber desde cuándo espera mi solicitud.
- Como admin, quiero atender primero las solicitudes que llevan más tiempo esperando.

## Core Features

1. **«Personal y Config»** (solo superadmin):
   - «Mis Datos de Administrador», como hoy;
   - la lista de admins con su rol y su estado (activo, pendiente de crear su contraseña o desactivado, con el
     motivo);
   - «Agregar admin»;
   - «Desactivar», «Reactivar» y «Reenviar enlace».
2. **Crear la contraseña:** el enlace usa la pantalla de recuperar la contraseña. Al terminar, el admin va al acceso
   de administradores.
3. **Bitácora:** un solo ayudante, `registrarEnBitacora`, que guarda también el nombre del admin, y las acciones que
   faltan.
4. **Historial de la cuenta** de la empresa: muestra también la solicitud enviada, la aprobación, las correcciones, el
   rechazo, la suspensión, la reactivación y la desactivación o reactivación de su cuenta.
5. **Fecha de envío** (`Empresa.solicitudEnviadaAt`): en el panel de la empresa y en la pestaña «Pendientes».
6. **Lista de empresas:** pestañas validadas, «Sin enviar», paginación y la tarjeta del Dashboard.

## Preguntas para el PM (revisión)

1. Si el superadmin escribe mal el nombre de un admin al crearlo, nadie lo puede corregir desde el panel (ni el
   teléfono). ¿El superadmin edita los datos de los demás admins, o se pide el teléfono al crearlo?
2. ¿Al admin desactivado o reactivado le llega un correo, como a estudiantes y empresas?

## Out of scope

- Una pantalla general de la bitácora (PM, 2026-11-22: no hace falta por ahora).
- Que un admin normal edite sus datos (PM, 2026-11-22).
- Cambiar el rol de un admin (de admin a superadmin o al revés).
- El aviso a los admins cuando una empresa envía su solicitud: es de KAN-43.
- Registrar en la bitácora la limpieza de registros sin verificar, de contadores de intentos y de cambios de correo
  vencidos: es limpieza, no cambia nada que la escuela revise.
- El vencimiento de reservas de plaza (`expirarReservas.ts`): desde KAN-41 nada lo llama.

## Success Metrics

- Un admin normal que abre `/admin/configuracion` vuelve al Dashboard.
- Un admin nuevo entra con la contraseña que él mismo creó; uno desactivado no entra y su sesión abierta deja de
  servir.
- Cada acción de la lista deja un registro con quién, cuándo, motivo y estados; las automáticas, como «Sistema».
- La pestaña «Pendientes» se ordena por fecha de envío y no cambia cuando la empresa edita algo.
