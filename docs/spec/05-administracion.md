# 05 · Administración (la escuela)

Qué puede controlar Vinculación desde el panel de administración y qué le falta.

## Resumen

- La escuela administra empresas (revisión, aprobación, rechazo, correcciones, suspensión, reactivación),
  estudiantes y cuentas (KAN-35, KAN-45) y vacantes (KAN-46).
- **Desde KAN-47** el superadmin crea, desactiva y reactiva admins desde «Personal y Config», que un admin normal no
  ve; toda acción de un admin, el envío de la solicitud de la empresa y lo automático quedan en la bitácora; y se
  guarda desde cuándo espera cada solicitud.
- **Decidido (2026-10-21):** sección de Estudiantes (DEC-045), lista de vacantes con "Retirar vacante"
  (DEC-046), estados desde los que se rechaza o suspende (DEC-047), alta y baja de admins (DEC-048),
  bitácora de toda acción (DEC-050) y medición del tiempo de revisión sin prometer plazo (DEC-051). La
  moderación de comunidad se documenta como está y se resuelve después (DEC-049).
- Las postulaciones abiertas ya no dependen de la escuela: todos los cierres son automáticos (DEC-011,
  DEC-026, DEC-031, DEC-033, DEC-046).

## 1. Cómo funciona hoy

### 1.1 Entrada y menú — `src/app/admin`

- **Entrada:** `/admin/login` (`src/app/admin/login/page.tsx`). Ninguna página pública enlaza ahí. El
  login rechaza a quien no sea ADMIN (`src/actions/auth.ts:31-33`) y no pide verificar el correo
  (`:61`).
- **Layout** (`admin/(dashboard)/layout.tsx:11-35`): sin sesión → `/admin/login`; si no es ADMIN →
  `/inicio`; si el admin no tiene nombre, muestra "Completar perfil". No revisa si la cuenta está
  activa (HZ-32).
- **Menú** (`src/components/SidebarAdmin.tsx`): Dashboard (`/admin`) · Gestión de Empresas
  (`/admin/empresas`) · Vacantes (`/admin/vacantes`) · Estudiantes (`/admin/estudiantes`) · Consultas
  (`/admin/consultas`, la bandeja del Centro de ayuda desde KAN-44, RN-NOT-10) · Personal y Config
  (`/admin/configuracion`, solo en el menú del superadmin) · Cerrar sesión.
- **Fuera del menú:** `/admin/moderacion` (solo escribiendo la dirección). Desde KAN-47, `/admin/configuracion`
  revisa en el servidor que sea superadmin (`exigirPermisoAdmin("admin.configuracion.ver")`): un admin normal vuelve
  al Dashboard, y el botón "Configurar sistema" solo lo ve el superadmin.
- Desde KAN-43 el panel tiene campana de avisos (RN-NOT-08).

### 1.2 Dashboard — `admin/(dashboard)/page.tsx`

| Tarjeta | Qué cuenta | Lleva a |
|---|---|---|
| Empresas Pendientes | PENDIENTE | `/admin/empresas?tab=PENDIENTE` |
| Esperando Corrección | REQUIERE_CAMBIOS | su pestaña |
| Empresas Activas | APROBADA | su pestaña |
| Cuentas Suspendidas | SUSPENDIDA | su pestaña |
| Cuentas Rechazadas | RECHAZADA | su pestaña |
| Cuentas Desactivadas | Cuentas desactivadas, en cualquier estado (DEC-091) | su pestaña |
| Sin Enviar | SIN_ENVIAR: registradas que no han enviado su solicitud (KAN-47) | su pestaña |
| Vacantes Activas | Lo que ve el estudiante en el catálogo (`filtroVacanteVisibleParaEstudiantes`, KAN-46) | `/admin/vacantes?estado=CATALOGO`, con el mismo filtro (KAN-46) |
| Consultas Pendientes | Consultas del Centro de ayuda sin atender (KAN-44) | `/admin/consultas` |

Las tarjetas de empresas cuentan lo mismo que la pestaña a la que llevan (`filtroPestanaEmpresas`): las desactivadas
solo en la suya, así que «Empresas Activas» ya no las cuenta (DEC-091).

### 1.3 Empresas — `admin/(dashboard)/empresas`

- **Lista** (KAN-47, `src/lib/empresas/listaEmpresasAdmin.ts`):
  - pestañas Todas, Sin enviar, Pendientes, Requiere Cambios, Aprobadas, Rechazadas, Suspendidas y Desactivadas; una
    pestaña desconocida muestra «Todas». Las desactivadas solo salen en «Todas» y en la suya (DEC-091);
  - el «!» junto al nombre dice lo que le falta del expediente (`faltantesDelExpediente`) y la fila dice si la cuenta
    no está activa (por ejemplo, «Desactivada»). Ya no hay columna «Salud» (DEC-091);
  - cada fila lleva a la ficha con «Ver ficha»; suspender ya no está en la lista;
  - búsqueda por nombre comercial, RFC y razón social;
  - 20 por página;
  - en «Pendientes», la columna «Enviada» trae la fecha de envío y los días que lleva, de la más antigua a la más
    reciente (RN-ADM-10); en las demás, «Fecha Act.» es la última edición.
- **Ficha** (`[id]/RevisionWizardClient.tsx`):
  - la tarjeta «Sanciones» (`src/components/admin/SancionesEmpresaAdmin.tsx`, DEC-091): «Suspender» y «Levantar
    suspensión» (temporal), «Desactivar cuenta» y «Reactivar cuenta» (definitivo), cada uno con una línea que dice qué
    hace; con la cuenta desactivada no ofrece suspender, levantar la suspensión ni reabrir la solicitud (primero se
    reactiva la cuenta);
  - el «!» junto al nombre, como en la lista;
  - «Ubicación y contacto», que el admin corrige directo con motivo (DEC-092, RN-EMP-16);
  - pestañas Info General, Docs Legales (con la CSF) y Reclutador, y «Dictaminar» con el dictamen de la solicitud;
  - el "Historial de Ping-Pong" (los mensajes enviados a la empresa) muestra el nombre del admin en la fecha y no
    manda al navegador nada más de su registro (KAN-47);
  - el "Historial de la cuenta" (la bitácora de esa empresa) y sus vacantes (KAN-46). No muestra a sus candidatos.
- **Transiciones que acepta el servidor** (`TRANSICIONES_PERMITIDAS` y `accionesAdminEmpresa` en
  `src/lib/transicionesEmpresa.ts`, desde KAN-36): las de RN-EMP-04.

| Origen | Destino | Actor |
|---|---|---|
| SIN_ENVIAR / REQUIERE_CAMBIOS | PENDIENTE | Empresa |
| PENDIENTE | REQUIERE_CAMBIOS, APROBADA, RECHAZADA (solo si nunca fue aprobada, DEC-084) | Admin |
| APROBADA | REQUIERE_CAMBIOS, SUSPENDIDA | Admin |
| REQUIERE_CAMBIOS | SUSPENDIDA, si ya fue aprobada | Admin |
| SUSPENDIDA | el estado desde el que se la suspendió (APROBADA o REQUIERE_CAMBIOS) | Admin |
| RECHAZADA | REQUIERE_CAMBIOS | Admin |

- **Botones por estado:** la ficha solo muestra lo que el servidor acepta (RN-ADM-03, KAN-36). En «Dictaminar»:
  en revisión «Prevenir / Regresar», «Rechazar» (solo si nunca fue aprobada, DEC-084; si no, la ficha dice por qué)
  y «Aprobar» (deshabilitado con la lista de lo que falta); aprobada «Solicitar nuevos cambios»; rechazada «Reabrir
  solicitud»; en los demás estados dice por qué no hay nada que dictaminar. En «Sanciones» (DEC-091): «Suspender» si
  está aprobada, o en correcciones y ya fue aprobada; «Levantar suspensión» si está suspendida.
- Cada acción, salvo aprobar, pide motivo y deja historial (`HistorialComunicacion`). Ver §1.6.

### 1.4 Lo que no existe

| Acción | Hoy | Decidido |
|---|---|---|
| Buscar y ver estudiantes | ✅ Sección Estudiantes (KAN-45). Desde KAN-47 el admin ya no abre el expediente ni el CV de una postulación escribiendo su dirección (PM, 2026-11-22) | DEC-045 |
| Corregir matrícula | ✅ Desde la ficha del estudiante, con motivo y registro en la bitácora (KAN-35, RN-CTA-20) | DEC-045 |
| Desactivar o reactivar cuentas | ✅ Desde la ficha del estudiante y de la empresa (KAN-45); desde KAN-47, en la bitácora | DEC-045 (DEC-011) |
| Cambiar correo o nombre comercial de una empresa | ✅ KAN-38: desde la ficha, con motivo; queda en «Historial de la cuenta» | DEC-045 (DEC-018) |
| Corregir la ubicación o el contacto de una empresa | ✅ Lote 6: desde la ficha, con motivo, sin pausar sus vacantes; queda en «Historial de la cuenta» | DEC-092 |
| Ver todas las vacantes o retirar una | ✅ `/admin/vacantes` y la ficha de la empresa, con «Retirar» (KAN-46) | DEC-046 |
| Ver o cerrar postulaciones | ❌ (desde KAN-47, tampoco su expediente ni su CV) | No se necesita (DEC-045) |
| Crear o desactivar admins | ✅ KAN-47: el superadmin, en «Personal y Config» | DEC-048 |
| Enterarse de que una empresa envió su solicitud | ❌ Solo el contador del Dashboard | DEC-055 |

### 1.5 Moderación de comunidad (DEC-049, DEC-096)

- **Comunidad para usuarios:** en beta (DEC-096). Se enciende con `INTERRUPTOR_COMUNIDAD=true` (RN-GEN-01); el chat
  sigue apagado. Se llega con «Comunidad · Beta» en el menú del estudiante (`Sidebar.tsx`), de la empresa
  (`SidebarEmpresa.tsx`) y en la pestaña de la app (`MobileBottomNav.tsx`). Incluye un muro general, comentarios, «me
  gusta», compartir y grupos por carrera, sin imágenes. Sin seguir, solicitudes ni conexiones (DEC-097). Para publicar y comentar, el estudiante activa
  «Presencia Social en Joby» en Configuración; el muro se lo avisa.
- **Reportes:** botón «Reportar» en publicaciones, comentarios y el perfil público de la empresa (`ModalReportar.tsx`),
  en la web y en la app; no en lo propio. Lo usan estudiantes y empresas. Motivos: spam, acoso, suplantación, fraude o
  cobro, contenido inapropiado, exposición de datos y otro. Se guarda una copia del contenido (`ReporteEvidencia`). Una
  persona tiene a lo más un reporte en revisión por cosa, y hasta 5 por minuto.
- **Aviso al admin:** cada reporte nuevo deja un aviso en la campana de los admins activos, con el enlace al caso
  (RN-NOT-05). Sin correo (DEC-066).
- **Panel:** «Moderación» en el menú del admin (ADMIN y SUPERADMIN), con los reportes pendientes, mientras la
  comunidad o los testimonios estén encendidos. La bandeja muestra:
  - lo que se reportó, como estaba, y lo que escribió quien reportó;
  - el autor (estudiante o empresa), el estado de su cuenta y un enlace a su ficha;
  - cuántos reportes más tiene el autor y cuántos terminaron con medida;
  - la decisión, con su motivo y el admin que la tomó.
- **Medidas** (`src/actions/comunidad/moderacion.ts`, `src/lib/comunidad/medidasModeracion.ts`): todas piden un
  motivo de 5 a 500 caracteres y quedan en `ReporteEvento` y en la bitácora de la escuela (RN-ADM-07). Solo se
  ofrecen las que aplican al reporte, y un reporte ya resuelto no se resuelve otra vez.

| Medida | Efecto |
|---|---|
| Descartar | Cierra el reporte sin medida |
| Ocultar contenido | Oculta la publicación o el comentario. Solo publicaciones del muro y comentarios; no se puede deshacer |
| Enviar advertencia | Aviso en la campana y correo al autor, con el motivo |
| Suspender cuenta | La acción de la ficha del autor: a la empresa, «Suspender empresa» (RN-ADM-03); al estudiante, «Desactivar cuenta» (RN-CTA-11). Si la cuenta ya está suspendida o desactivada, solo se registra la medida. Si la acción falla, el reporte sigue pendiente. Solo un admin la revierte, desde la ficha |

- «Restringir publicaciones» ya no se ofrece; las decisiones anteriores con esa medida se muestran como «ya no se usa».
- **Pendiente** (DEC-096):
  - avisar a quien reportó;
  - una restricción solo de la comunidad;
  - deshacer «Ocultar» y apelaciones;
  - reportar perfiles de estudiante y publicaciones de grupos.
- **Acoplamiento:** chat, experiencias, CV con IA y «seleccionar candidato» usan el perfil de comunidad
  (`PerfilComunidad`).

### 1.6 Qué queda registrado

Desde KAN-47 todo queda en la bitácora (`BitacoraAdmin`, RN-ADM-07), con el nombre del admin en la fecha:

| Acción | Dónde |
|---|---|
| Aprobar, rechazar, pedir correcciones, suspender y reactivar una empresa | Bitácora, con el estado antes y después; los mensajes a la empresa, en `HistorialComunicacion` |
| Revisar y descargar la CSF | Bitácora (KAN-38) |
| Cambiar el correo o el nombre comercial | Bitácora (KAN-38) |
| La empresa envía su solicitud | Bitácora, como de la empresa, y `Empresa.solicitudEnviadaAt` |
| Corregir la matrícula, desactivar y reactivar cuentas | Bitácora (KAN-35, KAN-47) |
| Retirar una vacante | Bitácora (KAN-46) |
| Crear, desactivar y reactivar admins | Bitácora |
| Moderación | Bitácora y el detalle en `ReporteEvento` |
| Un admin retira la publicación de una empresa o borra una publicación de grupo de otra persona | Bitácora |
| El superadmin cambia su nombre en «Mis Datos de Administrador» | Bitácora, con el nombre anterior y el nuevo |
| Lo automático: vencer una vacante, cerrarla a los 30 días de una suspensión, borrar una cuenta con la baja programada, borrar una CSF que no se envió | Bitácora, como «Sistema» |
| Cambios de una postulación | `PostulacionEvento`; los cierres automáticos, como SISTEMA (antes, ADMIN sin id) |

La empresa ve los motivos, nunca el nombre del admin. La bitácora no depende de la cuenta: si se borra la de una
empresa, lo registrado se conserva (el historial de mensajes sí se borra con ella). No hay pantalla de toda la
bitácora (PM, 2026-11-22): lo de una empresa se ve en el «Historial de la cuenta» de su ficha.

### 1.7 Roles — `src/lib/permisosAdmin.ts` (acuerdo D-09)

| Permiso | ADMIN | SUPERADMIN |
|---|---|---|
| Dashboard, empresas, CSF, moderación | ✅ | ✅ |
| Configuración y gestión de admins | ❌ | ✅ «Personal y Config» (KAN-47) |

- Desde KAN-47, `/admin/configuracion` revisa el permiso en el servidor y la lista solo trae nombre, correo, rol,
  estado y el motivo del último cambio.
- «Mis Datos de Administrador» sigue en «Personal y Config», así que solo el superadmin edita sus datos; un admin
  normal solo completa su perfil la primera vez (PM, 2026-11-22). Al crearlo, el superadmin ya escribe su nombre.
- El script (`src/scripts/seed-admin.ts`) queda solo para crear el primer superadmin, verificado y con el correo en
  minúsculas (HZ-111). No hay contraseña por defecto (KAN-31).

### 1.8 Plazo de revisión

La app no promete plazo: la frase "24–48 horas hábiles" se quitó el 2026-09-27 (`59604ad`). El Centro
de ayuda dice "no prometemos plazos automáticos" (`centro-de-ayuda/page.tsx:103`).

## 2. Reglas

### RN-ADM-01 · Solo los admins revisan y cambian el estado de las empresas
Decisión: 🟢 Aprobada (DEC-073) · Código: ✅ Cumple

### RN-ADM-02 · El superadmin crea y desactiva admins; un admin normal no ve la configuración
Decisión: 🟢 Aprobada (DEC-048; ratifica D-09) · Código: ✅ Cumple (KAN-47: `src/lib/admins/personal.ts`, «Personal y Config»)
- **Dado** un superadmin en "Personal y Config"
- **Cuando** crea un admin con correo `@utchetumal.edu.mx`, nombre y rol
- **Entonces** la persona recibe un enlace para crear su contraseña; no existe contraseña por defecto
- **Cuando** desactiva a un admin
- **Entonces** pierde el acceso y sus sesiones, y su historial se conserva
- No se puede desactivar al último superadmin.
- Un admin normal no entra a "Personal y Config" ni ve la lista de admins.
- **Cómo quedó (KAN-47):**
  - el admin nuevo nace pendiente, con una contraseña al azar que nadie conoce, y no entra hasta crear la suya;
  - el enlace dura 24 horas y sirve una vez; mientras no la cree, el superadmin ve «Sin crear su contraseña» y puede
    reenviarlo (PM, 2026-11-22), sin espera entre envíos. También sirve «¿Olvidaste tu contraseña?», que está en el
    acceso de administradores;
  - crear la contraseña verifica su correo y activa la cuenta (`restablecerConEnlace`, web y app); después lo manda
    al acceso de administradores. Un admin pendiente no entra ni por la web ni por la app;
  - desactivar pide motivo, sube `sesionVersion` (sus sesiones dejan de servir) y borra el enlace que no usó;
  - un superadmin no se desactiva a sí mismo, y dos que se desactivan uno al otro a la vez se forman: solo uno lo
    logra;
  - **propuesta del implementador:** el superadmin reactiva a un admin desactivado con motivo; vuelve a entrar con su
    contraseña o, si nunca la creó, se le reenvía el enlace;
  - textos provisionales (fila 22 de «Detalles por definir»).

### RN-ADM-03 · El admin rechaza solo en revisión y suspende a empresas aprobadas o en correcciones
Decisión: 🟢 Aprobada (DEC-047, DEC-063, DEC-084) · Código: ✅ Cumple (KAN-36: `accionesAdminEmpresa` en `src/lib/transicionesEmpresa.ts`, usado por las acciones y la ficha; desde DEC-091 la lista ya no suspende)
- Rechazar: solo desde PENDIENTE y si la empresa nunca fue aprobada (DEC-084, KAN-37).
- Suspender: desde APROBADA y desde REQUIERE_CAMBIOS si la empresa ya había sido aprobada. Se guarda el
  estado de origen; al levantar la suspensión, la empresa vuelve a él (DEC-063, RN-EMP-10).
- Pedir correcciones: desde PENDIENTE y APROBADA.
- Lo demás se resuelve con Desactivar (RN-ADM-05).
- La pantalla solo muestra los botones válidos en cada estado. Suspender y levantar la suspensión están en la tarjeta
  «Sanciones» de la ficha (DEC-091).

### RN-ADM-04 · Al suspender una empresa, sus postulaciones abiertas se resuelven según una regla definida
Decisión: 🟢 Aprobada (DEC-026; regla completa en RN-EMP-09) · Código: ✅ Cumple (KAN-37)
Quedan congeladas con aviso; si la suspensión no se levanta en 30 días, el sistema las cierra con
mensaje neutro. El admin no tiene que resolverlas a mano.
- La tarea diaria (`suspensionesVencidas`) las cierra en la corrida del día 30 de Chetumal, junto con sus vacantes
  (PM, 2026-11-19).
- El diálogo de suspender dice que la empresa no verá a sus candidatos y lo de los 30 días; el de levantarla, que las
  vacantes ya cerradas siguen cerradas (textos provisionales). Los dos están en «Sanciones» (DEC-091).
- La tarjeta «Cuentas Suspendidas» del Dashboard dice «Sin candidatos y con vacantes pausadas» (HZ-54).

### RN-ADM-05 · La escuela puede desactivar cuentas de estudiantes y empresas
Decisión: 🟢 Aprobada (DEC-011; qué significa en RN-CTA-11; pantalla: DEC-045) · Código: ✅ Cumple (KAN-45)
Desde la ficha del estudiante (RN-ADM-09) y la ficha de la empresa.
- Las dos fichas muestran el estado de la cuenta, el último cambio y, si está desactivada, el motivo: la del estudiante
  en `src/components/admin/EstadoCuentaAdmin.tsx` y la de la empresa en «Sanciones», junto a suspender (DEC-091). Antes
  de confirmar, la escuela ve qué va a pasar (`DialogoEstadoCuenta.tsx`).
- En la lista de empresas, la fila de una cuenta desactivada lo dice y hay pestaña «Desactivadas» (DEC-091).
- Lo pueden hacer todos los admins (`admin.cuentas.desactivar` y `admin.cuentas.reactivar` en
  `src/lib/permisosAdmin.ts`). Los permisos del superadmin (KAN-47) son para «Personal y Config».

### RN-ADM-06 · La escuela ve todas las vacantes y puede retirar una
Decisión: 🟢 Aprobada (DEC-046, DEC-067) · Código: ✅ Cumple (KAN-46: `/admin/vacantes`, `VacantesEmpresaAdmin.tsx`, `vacanteRetiro.ts`)
- **Dado** un admin en la lista de vacantes (con filtro por empresa y estado, y búsqueda por título o empresa) o en la
  ficha de una empresa
- **Cuando** retira una vacante con un motivo
- **Entonces** la vacante queda CERRADA y la empresa no puede reabrirla
- **Y** sus candidatos en proceso pasan a RECHAZADA con el mensaje "La vacante ya no está disponible.
  Te invitamos a seguir postulando" y aviso; los seleccionados no cambian
- **Y** las postulaciones que siguen en su ventana de gracia también pasan a RECHAZADA en ese momento
  (DEC-067)
- **Y** la empresa recibe aviso con el motivo
- La tarjeta "Vacantes Activas" del Dashboard lleva a esa lista y cuenta lo mismo que ve el estudiante
  (DEC-046). Usa la misma función del catálogo (`filtroVacanteVisibleParaEstudiantes`) y abre la lista con el
  filtro «Visibles en el catálogo», que usa esa misma función.
- La búsqueda (PM, 2026-11-29) no distingue mayúsculas, busca en el título y en el nombre comercial, se combina con
  los dos filtros, se conserva al cambiar de página y toma hasta 100 caracteres, como la de empresas
  (`filtroVacantesAdmin` en `src/lib/vacantesAdmin.ts`).
- Se retira lo que todavía no está concluido: Abierta, Pausada, Vencida o cerrada con el antiguo «Cerrar
  recepción» (PM, 2026-11-17). Puede retirar cualquier admin, no solo el superadmin.
- Quién, cuándo y el motivo quedan en la bitácora (RN-ADM-07).
- Las vacantes se siguen publicando sin revisión previa de la escuela (DEC-046).
- Regla de la vacante: RN-VAC-12.

### RN-ADM-07 · Toda acción administrativa queda en una bitácora
Decisión: 🟢 Aprobada (DEC-050) · Código: ✅ Cumple (KAN-47: `registrarEnBitacora` en `src/lib/cuentas/bitacora.ts`; ver §1.6)
- Guarda quién, cuándo, qué, sobre quién o qué, motivo y estado antes y después.
- La tabla es `BitacoraAdmin` (KAN-35). KAN-47 le agrega las demás acciones y el nombre del admin en la fecha
  (`actorNombre`); no tiene pantalla propia (PM, 2026-11-22). Quién hizo
  la acción va en `actorTipo` (ADMIN, SISTEMA o EMPRESA) y qué id usa cada `objetivoTipo` está en
  `src/lib/cuentas/bitacora.ts`. Al borrarse la cuenta de un estudiante, por cualquiera de los tres
  borrados, su antes y después se vacían; el `motivo` se conserva y no debe llevar datos personales.
- Incluye el envío de la solicitud de la empresa y las acciones automáticas como "Sistema".
- Desde DEC-092 también la huella de cada constancia revisada, la descarga de la validada (con su huella), las
  correcciones de ubicación y contacto del admin y los cambios que la empresa aprobada hace a su perfil público (actor
  EMPRESA). Estos registros guardan datos del contacto (nombre y teléfono anteriores): hoy ninguna cuenta de empresa se
  borra, pero si algún día se borran, hay que vaciar su antes y después como con los estudiantes.
- No se edita ni se borra; se conserva aunque la cuenta se borre, sin datos personales.
- Solo la ven los admins.

### RN-ADM-08 · Los admins se enteran de las empresas pendientes de revisión
Decisión: 🟢 Aprobada (DEC-055; regla completa en RN-NOT-05) · Código: ✅ Cumple (KAN-43)
Cada solicitud manda un correo a todos los admins y un aviso a la campana del panel. Solo a los admins activos (PM,
2026-11-22). El correo sale de la cola con la tarea diaria hasta KAN-29.

### RN-ADM-09 · La escuela busca estudiantes, corrige su matrícula y desactiva su cuenta
Decisión: 🟢 Aprobada (DEC-045) · Código: ✅ Cumple (la corrección de la matrícula, desde KAN-35)
- Desde KAN-45 existe la sección **Estudiantes** (`/admin/estudiantes`). Busca por nombre, apellidos,
  matrícula o correo, con 20 por página. La ficha (`/admin/estudiantes/[id]`) muestra los datos de la
  cuenta, el estatus académico y el estado de la cuenta, y permite desactivarla o reactivarla. No
  muestra postulaciones.
- Busca por nombre, matrícula o correo.
- La ficha muestra datos de cuenta, estatus académico y estado de la cuenta; no muestra postulaciones.
- Corrige la matrícula con motivo (RN-CTA-20) y desactiva o reactiva la cuenta (RN-CTA-11).

### RN-ADM-10 · No se promete plazo de revisión; se mide cuánto espera cada solicitud
Decisión: 🟢 Aprobada (DEC-051) · Código: ✅ Cumple (KAN-47: `Empresa.solicitudEnviadaAt`)
- La empresa ve "Enviada el <fecha>" en su panel.
- El admin ve cuántos días lleva cada solicitud, ordenadas de la más antigua a la más reciente.
- **Cómo quedó (KAN-47):** la fecha se guarda en cada envío o reenvío y editar la empresa no la cambia; la empresa ve
  «Enviada el <fecha>» en el aviso de revisión de su panel; en la pestaña «Pendientes», «Enviada» trae la fecha y
  «Lleva N días» en días de Chetumal (DEC-061). A las empresas que ya estaban en revisión, la migración les pone su
  última edición. Textos provisionales (fila 22).

## 3. Preguntas abiertas de este dominio

P-ADM-01 a P-ADM-07 en [`preguntas-abiertas.md`](preguntas-abiertas.md#administración): todas
respondidas (2026-10-20 y 2026-10-21). El aviso a los admins se decidió en P-NOT-04 (DEC-055).

## 4. Hallazgos relacionados

HZ-18, HZ-19, HZ-26, HZ-27, HZ-32, HZ-34, HZ-36, HZ-44, HZ-68, HZ-69 en [`hallazgos.md`](hallazgos.md).
