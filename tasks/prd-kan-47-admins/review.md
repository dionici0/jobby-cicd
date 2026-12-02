# Revisión · KAN-47 · Admins, superadmin y registro de acciones de los admins

**Rama:** `feat/kan-47-admins` contra `develop`

**Commits revisados:**
- `82bd71c` feat(admin): el superadmin administra a los admins y toda acción queda en la bitácora
- `f62cd54` docs(spec): registra KAN-47 con su PRD y marca RN-ADM-02, RN-ADM-07 y RN-ADM-10

El commit `b0fd41c` solo marca el ticket 14 en `tickets.md`.

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES.
- No hubo problemas de severidad alta.
- Los dos de severidad media se corrigieron.
- Los de severidad baja se corrigieron, salvo uno que se acepta (B6, escenario 1).
- Las preguntas para el PM quedaron en la fila 22 de «Detalles por definir».

## Resumen de la revisión

La revisión confirmó que:

- **los permisos:** cada acción nueva revisa el permiso de superadmin dentro de la transacción, con la cuenta
  bloqueada; `/admin/configuracion` lo revisa en el servidor antes de leer la lista, que no lleva teléfonos;
- **el último superadmin:** bloquear primero a los superadmins y después la cuenta de quien actúa forma en fila a dos
  que se desactivan a la vez; solo uno lo logra, y los pendientes no cuentan como activos;
- **desactivar contra crear la contraseña:** el borrado del enlace va en la misma transacción que la contraseña; si
  desactivan al admin a mitad, todo se deshace;
- **las sesiones:** desactivar sube `sesionVersion` y `getSession` rechaza las cuentas desactivadas;
- **la migración** es segura con datos anteriores y coincide con el esquema;
- **la bitácora:** todo lo que escribe en ella pasa por `registrarEnBitacora`, y la empresa sigue viendo los motivos sin
  el nombre del admin;
- **el expediente:** el admin ya no abre el expediente ni el CV de una postulación;
- **el panel:** no quedan `revalidatePath("/admin/dashboard")`; las pestañas se validan y la lista se pagina.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| M1 | Media | **El correo del admin nuevo remite a «¿Olvidaste tu contraseña?» en el acceso de administradores, que no lo tenía.** | `/admin/login` tiene el enlace a `/recuperar-contrasena`. |
| M2 | Media | **El código y una prueba decían que el superadmin edita los datos de un admin normal**, pero no hay forma de hacerlo. | Comentario, prueba y mensaje dicen lo que pasa: «Ya completaste tus datos; no se pueden cambiar desde tu cuenta.» (provisional). Quién corrige el nombre de otro admin queda como pregunta para el PM. |
| B1 | Baja | **Un admin pendiente entraba por la app**, y uno desactivado que creaba su contraseña volvía pendiente al reactivarlo. | El login de la app bloquea al admin pendiente igual que la web. Crear la contraseña verifica al admin aunque esté desactivado (sigue desactivado), así que al reactivarlo vuelve activo. |
| B2 | Baja | **El Dashboard podía redirigirse a sí mismo** sin una sesión válida. | `exigirPermisoAdmin` manda a `/admin/login` sin sesión de admin y a `/admin` sin el permiso. |
| B3 | Baja | **No dejaban registro:** lo que un admin quita de la comunidad fuera de la bandeja de moderación y el cambio de nombre del superadmin. | Los dos quedan en la bitácora (`PUBLICACION_RETIRADA`, `PUBLICACION_GRUPO_ELIMINADA`, `ADMIN_DATOS_CAMBIADOS`). |
| B4 | Baja | **La moderación mandaba al navegador el registro completo del admin**, con su teléfono (ya pasaba antes). | Solo manda su nombre. |
| B5 | Baja | **`CUENTA_BORRADA` se guardaba distinto de lo que decía la techspec.** | Techspec y `bitacora.ts` dicen lo que hace el código: objetivo ESTUDIANTE. |
| B6 | Baja | **El enlace del admin y el de «¿Olvidaste tu contraseña?» comparten registro:** (1) cualquiera que pida recuperar con el correo de un admin pendiente reemplaza su enlace de 24 horas por uno de 15 minutos; (2) si el correo de alta fallaba, «Reenviar enlace» pedía esperar 2 minutos. | (2) Se quitó la espera: era mía, no del PM. (1) Se acepta: el admin recibe los dos correos y le sirve el último. |
| B7 | Baja | **Documentación desactualizada:** los 2 minutos atribuidos al PM, `02-empresa.md`, la fila de desactivar cuentas en `05-administracion.md` y `tasks.md`. | Corregidos. |
| B8 | Baja | **Huecos en las pruebas.** | Pruebas nuevas: desactivar antes de usar el enlace (integración), el registro de `sincronizarVacantesVencidas`, la pantalla de confirmar manda al admin a `/admin/login`, el login de la app con un admin pendiente, el nombre en la moderación y lo que un admin quita de la comunidad. Las pruebas de reenviar y de la lista llevan RN-ADM-02. |

## Preguntas para el PM

En la fila 22 de «Detalles por definir»:

1. ¿Se aprueba que el superadmin reactive admins y que nadie se desactive a sí mismo? (propuesta del implementador)
2. Si el superadmin escribe mal el nombre de un admin al crearlo, nadie lo puede corregir desde el panel, ni el
   teléfono. ¿El superadmin edita los datos de los demás admins, o se pide el teléfono al crearlo?
3. ¿Al admin desactivado o reactivado le llega un correo, como a estudiantes y empresas?
4. ¿Se aprueba la lista de acciones automáticas que quedan como «Sistema», y que la limpieza no se registre?
   (propuesta del implementador)

La revisión también preguntó si los días de espera cuentan desde el primer envío o desde el último reenvío. El ticket
y DEC-051 hablan de «la fecha en que la empresa envía o reenvía su solicitud», así que cuentan desde el último.

## Verificación

- `npx vitest run`: 2772 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 115 en verde. Entre ellas:
  - crear un admin, que cree su contraseña con el enlace y el enlace ya no sirva;
  - desactivarlo corta sus sesiones y conserva lo que hizo;
  - desactivarlo antes de que use su enlace;
  - dos superadmins que se desactivan uno al otro a la vez;
  - el envío de la solicitud guarda su fecha y su registro, y aprobar deja el nombre que tenía el admin ese día;
  - suspender y reactivar quedan en la bitácora y en los mensajes con el nombre del admin;
  - el cierre a los 30 días de una suspensión queda como SISTEMA.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 446 problemas, menos que los 448 de `develop`.
- `npm run build`: compila.
- **Migración:** probada en una base desechable con datos anteriores. Marca como verificados a los admins que ya
  entraban, pone la fecha de envío a la empresa en revisión, llena los nombres (vacío si el admin no tenía) y cambia el
  tipo del actor de los eventos de postulación sin perder los valores.
- **En Chrome**, con el build de producción y una base temporal:
  - un admin normal que abre `/admin/configuracion` vuelve al Dashboard, no ve «Configurar sistema» y sí la tarjeta
    «Sin Enviar»;
  - en «Pendientes» se ven la fecha de envío y «Lleva 3 días», de la más antigua a la más reciente; una pestaña
    inválida muestra «Todas» y la lista se pagina de 20 en 20;
  - el superadmin agrega una admin: con un correo que no es institucional se rechaza y el formulario conserva lo
    escrito (se corrigió en la revisión visual); con el institucional queda «Sin crear su contraseña»;
  - con el enlace, ella crea su contraseña, la pantalla la manda al acceso de administradores y entra como admin
    normal;
  - el superadmin la desactiva con motivo: su sesión abierta deja de servir y la bitácora guarda el alta y la baja con
    el nombre de quien lo hizo;
  - suspender y reactivar una empresa aparecen en su «Historial de la cuenta» y en el «Historial de Ping-Pong» con el
    nombre del admin;
  - la empresa en revisión ve «Enviada el 19 de noviembre de 2026» en su panel.
- Después de la revisión: `/admin/login` muestra «¿Olvidaste tu contraseña?» y `/admin` sin sesión manda a
  `/admin/login`.
