# Techspec · KAN-47 · Admins, superadmin y registro de acciones de los admins

Ver el [PRD](prd.md). Respuestas del PM del 2026-11-22.

## Base de datos (`kan47_admins_bitacora`)

| Cambio | Para qué |
|---|---|
| `Empresa.solicitudEnviadaAt DateTime?` | RN-ADM-10. A las empresas en revisión se les llena con `updatedAt`, la mejor aproximación que hay |
| `BitacoraAdmin.actorNombre String?` | El nombre del admin en la fecha. Se llena con el nombre de hoy |
| `HistorialComunicacion.adminNombre String?` | Lo mismo para los mensajes a la empresa |
| enum `ActorEvento` (ESTUDIANTE, EMPRESA, ADMIN, SISTEMA) para `PostulacionEvento.actorRol` | DEC-050: lo automático, como «Sistema». Se cambia el tipo con `USING "actorRol"::text::"ActorEvento"`; nada lee la columna, así que no hay que tocar código de lectura |
| `User.verifiedAt = createdAt` para los admins activos sin fecha | Desde ahora, un admin sin `verifiedAt` es uno que todavía no crea su contraseña. Los scripts la ponen al crear el primer superadmin |

La migración va entre `BEGIN` y `COMMIT` y se aplica en el 28. No borra datos.

## Bitácora (`src/lib/cuentas/bitacora.ts`)

- `registrarEnBitacora(tx, entrada)`:
  - `actor` es `{ tipo: "ADMIN", adminId, nombre? }`, `{ tipo: "SISTEMA" }` o `{ tipo: "EMPRESA" }`;
  - si el actor es un admin y no trae nombre, lo lee (`nombre apellidoPaterno`);
  - lo usan todos los que escriben en la bitácora, también los de KAN-35, KAN-38 y KAN-46.
- Objetivos nuevos:
  - `ADMIN` → `Admin.id`;
  - `REPORTE` → `Reporte.id`;
  - `PUBLICACION` → `Publicacion.id`; `PUBLICACION_GRUPO` → `PublicacionGrupoCarrera.id`;
  - `CUENTA` → `User.id`, cuando la cuenta ya no existe y no era de un estudiante.
- Acciones nuevas:

| Acción | Dónde | Actor y objetivo |
|---|---|---|
| `SOLICITUD_ENVIADA` | `enviarSolicitudVerificacion` (`perfilEmpresa.ts`), en una transacción con la fecha | EMPRESA · EMPRESA |
| `EMPRESA_APROBADA`, `EMPRESA_RECHAZADA`, `EMPRESA_CORRECCIONES_PEDIDAS`, `EMPRESA_SUSPENDIDA`, `EMPRESA_REACTIVADA` | `adminEmpresas.ts`; antes y después llevan `estatus` | ADMIN · EMPRESA |
| `CSF_REVISADA` (ya existía) | Si no coincide, antes y después llevan también el estado de la empresa | ADMIN · EMPRESA |
| `CUENTA_DESACTIVADA`, `CUENTA_REACTIVADA` | `desactivacion.ts` | ADMIN · ESTUDIANTE o EMPRESA |
| `ADMIN_CREADO`, `ADMIN_DESACTIVADO`, `ADMIN_REACTIVADO` | `src/lib/admins/personal.ts` | ADMIN · ADMIN |
| `REPORTE_RESUELTO` | `resolverReporteAction`; antes y después, el estatus del reporte; el detalle sigue en `ReporteEvento` | ADMIN · REPORTE |
| `VACANTE_VENCIDA` | `vacantesVencidas.ts` y `sincronizarVacantesVencidas` | SISTEMA · VACANTE |
| `VACANTE_CERRADA_POR_SUSPENSION` | `suspensionesVencidas.ts` | SISTEMA · VACANTE |
| `CUENTA_BORRADA` | `cuentasProgramadas.ts` (la baja de 15 días); sin datos personales | SISTEMA · ESTUDIANTE (CUENTA si no era de un estudiante) |
| `ADMIN_DATOS_CAMBIADOS` | `completarPerfilAdmin`, cuando el superadmin cambia su nombre (revisión) | ADMIN · ADMIN |
| `PUBLICACION_RETIRADA`, `PUBLICACION_GRUPO_ELIMINADA` | Lo que un admin quita de la comunidad fuera de la bandeja de moderación (revisión) | ADMIN · PUBLICACION o PUBLICACION_GRUPO |

- `PostulacionEvento` con `actorRol: SISTEMA`:
  - el cierre a los 30 días sin respuesta (`candidatosSinRespuesta.ts`);
  - el cierre por una suspensión de 30 días (`cierreVacante.ts`, causa `CAUSA_EMPRESA_SUSPENDIDA`).
  - El retiro y la desactivación siguen como ADMIN: los pidió la escuela.
- `historialEmpresa.ts`:
  - suma las acciones de empresa y de cuenta, con el estado antes y después en el detalle;
  - el nombre sale de `actorNombre`;
  - para los registros anteriores sin nombre, del admin de hoy.

## Admins (`src/lib/admins/personal.ts` y `src/actions/adminPersonal.ts`)

- **Crear** (`admin.configuracion.admin.crear`):
  - valida con zod: correo normalizado que termina en `@utchetumal.edu.mx`, nombre y apellido paterno obligatorios,
    materno opcional (máximo 80 caracteres) y `esSuperAdmin` booleano;
  - en una transacción crea `User` (rol ADMIN, estado PENDIENTE, `password_hash` de 32 bytes al azar que nadie
    conoce), `Admin` y la bitácora;
  - un correo ya usado: «Ese correo ya tiene una cuenta en Joby.»;
  - fuera de la transacción manda el enlace, como KAN-38: al momento y sin pasar por la cola, porque lleva un
    secreto.
- **Enlace:**
  - `PasswordResetToken` con vigencia de 24 horas (`VIGENCIA_ENLACE_ADMIN_HORAS`) y un solo uso;
  - la pantalla es la de recuperar la contraseña;
  - «Reenviar enlace» solo sirve si sigue pendiente, y no tiene espera entre envíos (revisión).
- **Crear la contraseña** (`src/lib/auth/restablecerContrasena.ts`):
  - la web (`resetPasswordAction`) y la app (`/api/v1/auth/reset-password`) usan la misma función;
  - si la cuenta es de un admin pendiente, queda ACTIVA con `verifiedAt`;
  - devuelve el rol, y la pantalla manda al admin a `/admin/login`.
- **Login:** un admin pendiente no entra, ni por la web ni por la app: «Primero crea tu contraseña con el enlace que te
  enviamos por correo.» `/admin/login` tiene «¿Olvidaste tu contraseña?».
- **Desactivar** (`admin.configuracion.admin.editar`):
  - motivo obligatorio, de hasta 500 caracteres;
  - bloquea las filas de superadmins (`FOR UPDATE`) para que dos superadmins no se desactiven a la vez;
  - no deja desactivarse a uno mismo ni al último superadmin activo;
  - sube `sesionVersion`, guarda `estadoCuentaMotivo` y `estadoCuentaPorId`, borra su enlace pendiente y deja
    registro en la bitácora.
- **Reactivar** (propuesta):
  - motivo obligatorio;
  - vuelve a ACTIVA si ya había creado su contraseña (`verifiedAt`) y a PENDIENTE si no.

## Pantallas

- `/admin/configuracion`:
  - `exigirPermisoAdmin("admin.configuracion.ver")`;
  - la lista solo lleva nombre, correo, rol, estado, motivo y fecha del último cambio;
  - `AdminsConfiguracion.tsx` (cliente) tiene los diálogos de agregar, desactivar y reactivar, y el botón de
    reenviar.
- Dashboard:
  - tarjeta «Sin enviar»;
  - «Configurar sistema» solo con `admin.configuracion.ver`.
- `/admin/empresas`:
  - pestañas en una lista blanca, con «Sin enviar»;
  - 20 por página, `page` en la URL, como `/admin/estudiantes`;
  - en «Pendientes», orden por `solicitudEnviadaAt` ascendente y columna «Enviada» con los días de Chetumal
    (`diasEntre`);
  - en las demás pestañas sigue «Fecha Act.».
- Ficha de la empresa: los mensajes seleccionan `adminNombre` y ya no `admin: true`.
- Panel de la empresa: «Enviada el <fecha>» en el aviso de revisión.
- Expediente: `lectorDePostulacion` ya no da acceso al admin; la página y el CV de la postulación responden «no
  encontrado».
- `revalidatePath("/admin/dashboard")` → `/admin`, `/admin/empresas` y la ficha.

## Pruebas

- **Unitarias:**
  - permisos de la configuración y del Dashboard;
  - `registrarEnBitacora`;
  - cada acción nueva escribe su registro;
  - `historialEmpresa`;
  - crear, desactivar y reactivar admins (validación, último superadmin, uno mismo);
  - `restablecerContrasena` (admin pendiente queda activo);
  - lista de empresas (pestaña desconocida, «Sin enviar», paginación, orden);
  - el expediente sin admin.
- **Integración (PostgreSQL):**
  - crear un admin, crear la contraseña con el enlace, entrar y desactivarlo (la sesión deja de servir);
  - el último superadmin no se desactiva, ni con dos peticiones a la vez;
  - aprobar, suspender y reactivar dejan su registro con el nombre del admin;
  - el envío de la solicitud guarda la fecha y el registro;
  - el cierre sin respuesta queda como SISTEMA.
- **Migración:** en una base desechable con datos anteriores.
