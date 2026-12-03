# 00 · Glosario

Términos del dominio tal como se usan en el código (`prisma/schema.prisma`) y su significado actual.
Donde el significado no está claro se marca ❓.

## Actores

| Término | Significado | En el código |
|---|---|---|
| **Estudiante** | Alumno activo o egresado de la UT Chetumal con correo `@utchetumal.edu.mx` | `RolUsuario.ESTUDIANTE`, modelo `Estudiante` |
| **Empresa** | Organización que publica vacantes. La representa una persona de contacto autorizada | `RolUsuario.EMPRESA`, modelo `Empresa` |
| **Administrador (admin)** | Personal de la escuela (Vinculación) que verifica empresas y modera | `RolUsuario.ADMIN`, modelo `Admin` |
| **Superadmin** | Admin con permisos extra (configuración, gestión de admins). Crea y desactiva admins desde el panel (DEC-048) | `Admin.esSuperAdmin` (`src/lib/permisosAdmin.ts`) |
| **Visitante** | Persona sin sesión; puede ver vacantes públicas | — |

## Cuenta

| Término | Significado actual |
|---|---|
| **Cuenta verificada** | El correo se confirmó con el código OTP (`User.verifiedAt` con fecha) |
| **Registro pendiente** | Cuenta creada sin verificar el correo (`verifiedAt` vacío) |
| **Cuenta dada de baja (estudiante)** | El estudiante pidió darse de baja: tiene `deletedAt` y una fecha de borrado definitivo a 15 días (`scheduledDeletionAt`). Puede reactivarla antes; el día 15 se borra (DEC-010). En pantalla se llama "Suspender mi cuenta" |
| **Cuenta desactivada** | La escuela le quitó el acceso (DEC-011). Decidido: se guarda como `estadoCuenta = DESACTIVADA` (DEC-014), no con `User.activo`; hoy existe `User.activo`, pero **nada** lo pone en `false`. No confundir con el estatus académico |
| **Estado de la cuenta** | Aprobado (DEC-014), aún no existe en el código: una columna `estadoCuenta` con `PENDIENTE`, `ACTIVA`, `BAJA_SOLICITADA` o `DESACTIVADA`. Ver `01-cuentas.md` §2.2 |
| **Estatus académico** | Situación escolar: `ACTIVO` (estudiando) o `EGRESADO`. `INACTIVO` se eliminó (DEC-013, KAN-35). Lo actualiza el estudiante |
| **Matrícula** | Identificador escolar de 10 dígitos; único por estudiante. No se coteja con un padrón. Solo la escuela la corrige (DEC-013) |
| **CSF** | Constancia de Situación Fiscal (PDF) que la empresa sube para verificarse |

## Empresa — estado de verificación (`EstatusEmpresa`)

| Estado | Significado actual |
|---|---|
| `SIN_ENVIAR` | Recién registrada; perfil incompleto o no enviado a revisión |
| `PENDIENTE` | Envió su expediente; espera revisión del admin |
| `REQUIERE_CAMBIOS` | El admin pidió correcciones; la empresa debe corregir y reenviar |
| `APROBADA` | Verificada; puede publicar vacantes y decidir candidatos |
| `RECHAZADA` | El admin rechazó su solicitud |
| `SUSPENDIDA` | El admin la suspendió (incumplimiento). Es temporal: congela sus procesos y los cierra a los 30 días (DEC-026). Se suspende desde APROBADA o desde REQUIERE_CAMBIOS si ya fue aprobada (DEC-047); al levantarla vuelve a su estado de origen (DEC-063) |

## Vacante (`EstatusVacante`)

| Estado / campo | Significado actual |
|---|---|
| `ABIERTA` | Recibe postulaciones (si la empresa está aprobada y no venció la fecha límite) |
| `PAUSADA` | No recibe postulaciones nuevas; las existentes se pueden seguir evaluando |
| `VENCIDA` | Terminó el día de su fecha límite, hora de Chetumal (RN-VAC-04). La marca la tarea diaria la noche siguiente (KAN-28) y también la empresa al abrir su panel. A los 30 días se cierran sus pendientes (DEC-031) |
| `CERRADA` | Hoy tiene dos sentidos: "recepción cerrada" (las existentes siguen evaluables) o concluida. **Decidido (DEC-033):** solo "Cerrar vacante": terminó y todos sus candidatos tienen respuesta. También queda CERRADA cuando la escuela la retira (DEC-046) |
| **Proceso concluido** | `procesoConcluidoAt` con fecha: la selección terminó. Causa: `CANCELADA_EMPRESA` (la empresa usó "Cerrar vacante", DEC-033), `RETIRADA_ESCUELA` (la retiró la escuela, DEC-046, KAN-46), `EMPRESA_DESACTIVADA` (la escuela desactivó a la empresa, KAN-45) o `CUPO_CUBIERTO` (se llenaron las plazas; se retira, DEC-024) |
| **Plazas** (`numPosiciones`) | Cuántas personas buscaba la vacante (1–99). ⚫ Se dejó de usar (DEC-025, KAN-41): la columna se queda sin usarse |
| **Fecha límite** | Último día para postularse. Mínimo: mañana; máximo: 90 días (DEC-032) |

"Cerrar recepción" se retira y "Concluir selección" pasa a llamarse "Cerrar vacante" (DEC-033); así quedó
desde KAN-50. **CERRADA** significa que la vacante terminó y todos sus candidatos tienen respuesta.

## Postulación (`EstatusPostulacion`)

| Estado | Significado actual | ¿Final? |
|---|---|---|
| `ENVIADA` | El estudiante aplicó | No |
| `VISTA` | La empresa abrió el expediente (automático) | No |
| `EN_REVISION` | La empresa la marcó en revisión | No |
| `ACEPTADA` | La empresa seleccionó al estudiante ("Seleccionada"): quiere continuar con él. Es el estado final dentro de Joby; entrevistas, oferta y contratación se coordinan fuera de la app y no significa que ya lo contrataron (DEC-024, DEC-030). Hoy todavía crea una reserva de plaza y una experiencia laboral (HZ-61) | Sí |
| `RECHAZADA` | La empresa lo descartó, o el cierre automático lo rechazó | Sí |
| `CANCELADA` | El estudiante la retiró (solo dentro de los 5 min de gracia). También al darse de baja (DEC-009) o al desactivarse su cuenta (DEC-011) | Sí |

| Término | Significado actual |
|---|---|
| **Ventana de gracia** | 5 minutos después de postular en los que el estudiante puede editar o cancelar, y la empresa todavía no ve la postulación (`editableHasta`). Ratificada (DEC-038). Al cerrar o retirar la vacante, las postulaciones en gracia se resuelven en ese momento (DEC-067) |
| **Snapshot** | Copia del perfil, CV y condiciones de la vacante en el momento de postular. La empresa ve el snapshot, no el perfil actual. Decidido: cada CV se guarda una sola vez y las postulaciones lo referencian (DEC-042, desde KAN-42 en `ArchivoCV`) |
| **Mensaje público** | Texto que la empresa envía al estudiante al cambiar el estado (máx. 1000 caracteres). Obligatorio al seleccionar (DEC-030); opcional en "En revisión" y al rechazar, con texto predeterminado (DEC-040). Los cierres automáticos llevan un mensaje de Joby, no de la empresa (DEC-031, DEC-046) |
| **Nota interna** | Texto que la empresa guarda solo para sí. ⚠️ Hoy le llega al navegador del estudiante (HZ-04) |
| **Oculta a 30 días** | Las postulaciones `RECHAZADA` y `CANCELADA` dejan de mostrarse al estudiante 30 días después de resolverse. Decidido (DEC-041): salen de "Todas", pero siguen en sus pestañas "No seleccionadas" y "Canceladas" |

## Asignación de plaza (`EstatusAsignacionPlaza`)

| Estado | Significado actual |
|---|---|
| `RESERVADA` | La empresa aceptó al estudiante; la plaza se le guarda 3 días para que confirme |
| `CONFIRMADA` | El estudiante confirmó; ocupa la plaza |
| `DECLINADA` | El estudiante rechazó la oferta (la postulación sigue en `ACEPTADA`) |
| `VENCIDA` | El estudiante no respondió a tiempo (la postulación sigue en `ACEPTADA`) |

⚫ **Se dejó de usar (DEC-024, KAN-41).** Seleccionar ya no crea asignaciones; la tabla y los servicios se quedan
sin usarse (DEC-001). Se conserva aquí como documentación.

## Notificaciones y procesos

| Término | Significado actual |
|---|---|
| **Notificación (in-app)** | Aviso dentro de la plataforma (campana). Modelo `Notificacion` |
| **Outbox / cola de correos** | Tabla `OutboxEvento` donde se encolan correos para enviarse después. Decidido (DEC-052): los correos salen al momento y la cola queda para reintentos |
| **Cron** | Proceso automático programado. `/api/cron/diaria` corre la **Tarea diaria** con Vercel Cron (`vercel.json`, 06:00 UTC); sustituye a `/api/cron/process-outbox` y `/api/cron/cleanup-users`, que nunca se programaron (HZ-02). Vencer reservas sigue en la tarea hasta que se retire (DEC-024, KAN-41) |
| **Tarea diaria** | Decidida (DEC-052): un proceso que corre una vez al día, a la 1:00 de Chetumal, y hace lo que ninguna persona dispara (borrados, cierres a 30 días, recordatorios, resumen a empresas, reintentos). Existe desde KAN-28 en `/api/cron/diaria`; el resumen a empresas y otros trabajos llegan con sus tickets. Ver RN-NOT-09 |
| **Campana** | Lista de avisos dentro de la app, con contador de no leídos. Hoy solo la tiene el estudiante; se agrega a empresa y admin (DEC-053, DEC-055) |
| **Trabajo de cierre** | `TrabajoCierre`: tarea que rechaza por lotes a los pendientes de una vacante concluida. Depende del cron. Decidido: "Cerrar vacante" resuelve a los pendientes, incluidos los que están en gracia, en la misma operación, sin depender de una tarea (DEC-033, DEC-067) |
| **Bitácora** | Registro de cada acción administrativa y automática (quién, cuándo, qué, motivo). Decidida (DEC-050); hoy solo existe en parte (`HistorialComunicacion`, `ReporteEvento`, `PostulacionEvento`) |

## Fuera del núcleo (extras)

Comunidad (muro general, comentarios, «me gusta» y grupos por carrera; sin seguir ni conexiones, DEC-097), chat con
documentos, experiencias acreditadas e insignias, testimonios de empresa, app móvil (`/m`,
`/api/v1`), reloj/smartwatch, CV con IA, suscripciones. Decidido (DEC-058): activas el perfil público,
el generador de CV, la app móvil, la pantalla TV y el CV con IA; se congelan el reloj y las
suscripciones; el resto se queda como está y se define después. Ver [`08-transversal.md`](08-transversal.md).

| Término | Significado |
|---|---|
| **Congelar** | Ocultar una función con un interruptor (variable de entorno) sin borrar su código: sin menús ni botones, sus páginas responden "no encontrado" y sus acciones se niegan (RN-GEN-01) |
| **Hora oficial** | `America/Cancun` (Chetumal, UTC−5 todo el año), para todas las fechas (DEC-061) |
