# Techspec · Interruptores del chat y de la comunidad

Ver el [PRD](prd.md). Decisión del PM del 2026-11-24. Sin cambios en la base.

## Interruptores (`src/lib/interruptores.ts`)

- `chat` (`INTERRUPTOR_CHAT`) y `comunidad` (`INTERRUPTOR_COMUNIDAD`) en `VARIABLES_INTERRUPTOR`, y los dos en
  `APAGADOS_SI_NO_EXISTEN`.
- **Vienen apagados:** sin variable, o con ella vacía, quedan apagados. Se encienden con cualquier valor que no sea de
  apagado.

## Acciones

- **Las 47 acciones del chat y de la comunidad** revisan su interruptor en la primera línea, antes de leer la sesión,
  y devuelven su forma vacía o `{ error: MENSAJE_FUNCION_APAGADA }`. Las guardas se insertaron con el analizador de
  TypeScript, para no equivocarse de lugar.
  - **Chat:** `chat/documentos.ts`, `mensajes.ts` y `solicitudes.ts`.
  - **Comunidad:** `comunidad/comentarios.ts`, `conexiones.ts`, `gruposCarrera.ts`, `perfil.ts`, `publicaciones.ts`,
    `publicacionesEstudiante.ts`, `seguimientos.ts` y `solicitudesSeguimiento.ts`, más
    `experiencias/publicacion.ts`, que publica y retira la tarjeta de logro del muro.
  - `chat/chatEstudiante.ts`, que abre un chat desde una conexión, pide los dos.
- **`crearReporteAction`:** antes de tocar la base revisa el interruptor según el tipo: `testimonios` para
  `TESTIMONIO_EMPRESA` y `comunidad` para lo demás.
- **No se protegen**, porque sirven a otras funciones o al admin:
  - `retirarPublicacionAction` y `eliminarPublicacionGrupoAction`, que quitan lo ya publicado;
  - `obtenerReportesAdminAction` y `resolverReporteAction`, la moderación;
  - `verificarSesionModeracionAction`;
  - el ayudante `obtenerOCrearPerfilComunidad`, que usan las experiencias, importar con IA y aprobar empresas.

## Páginas y APIs

- **Responden `notFound()` con su interruptor apagado:**
  - chat: `/mensajes`, `/empresa/mensajes`, `/m/chat` y `/m/chat/[id]`;
  - comunidad: `/comunidad`, `/comunidad/red`, `/comunidad/carrera`, `/empresa/comunidad`, `/m/comunidad`,
    `/m/comunidad/red` y `/m/comunidad/carrera`.
- `/api/chat/stream` y `/api/chat/documentos/[id]/descargar` responden `responderFuncionApagada()` (404).

## Pantallas (los servidores pasan los interruptores como props)

- **Panel del estudiante (`(dashboard)/layout.tsx`):** con el chat apagado no crea el perfil de comunidad ni arma
  `chatInicial`, y pasa `funciones` a `DashboardShell`. Este solo monta el chat flotante con el chat encendido, y
  `Sidebar` oculta «Comunidad» y «Mensajes» (HZ-22).
- **Panel de la empresa:** `DashboardShellEmpresa` → `SidebarEmpresa` oculta «Comunidad» y «Mensajes».
- **App:**
  - el layout protegido pasa los interruptores a `MobileShell` → `MobileBottomNav`, que filtra sus pestañas;
  - el login lleva a `/m/perfil` con la comunidad apagada.
- **Chat:**
  - el expediente ofrece «Invitar a Conversar» solo con el chat encendido;
  - en «Mis postulaciones», `aTarjetaPostulacion` anuncia la invitación solo con el chat encendido;
  - `RedEstudiantilClient` muestra «Mensaje» solo con `chatDisponible`.
- **Comunidad:**
  - en `SeccionExperiencias`, «Presumir en Muro», «Retirar del Muro» y su modal dependen de `comunidadDisponible`;
  - en Configuración (web y app), la sección de comunidad y su consulta dependen del interruptor;
  - en `/p/[id]` y `perfil-publico-empresa/[id]`, sin comunidad no se consultan el perfil de comunidad, los
    seguidores ni las publicaciones, y no aparecen seguir, contadores, «Reportar» ni publicaciones.
- **Campana:** `filtroAvisosVisibles()` (`src/lib/notificaciones/avisosVisibles.ts`) deja fuera los tipos de la
  comunidad, todos salvo `GENERAL`, con la comunidad apagada. Se aplica en la bandeja, el conteo de no leídas
  (`version`), el historial, `leerNotificaciones`, `obtenerNotificacionesUsuarioAction` y «Marcar todas como leídas», que no toca los ocultos.

## Configuración y spec

- **`vitest.config.ts`:** `INTERRUPTOR_CHAT` e `INTERRUPTOR_COMUNIDAD` en `true` para las pruebas que ya existían.
- **`.env.example` y README:** las dos variables.
- **Spec:**
  - RN-GEN-01 con el detalle;
  - P-GEN-05 con la respuesta parcial y DEC-058 con su precisión;
  - HZ-22 resuelto en parte, y RN-NOT-11 sin correos con el chat apagado;
  - el ticket 30, y una nota en el 28.

## Pruebas

- **Las 47 acciones apagadas** se niegan sin sesión ni base: un Proxy de Prisma registra cualquier acceso.
- **Abrir un chat desde una conexión** con la comunidad apagada, y el reporte según su tipo.
- **Las 11 páginas** responden «no encontrado», y las 2 APIs responden 404.
- **Componentes y pantallas:**
  - el layout del estudiante, apagado y encendido;
  - las tres barras de navegación;
  - Configuración;
  - los dos perfiles públicos;
  - «Invitar a Conversar»;
  - la invitación en la tarjeta.
- **Campana:** el filtro de avisos y la bandeja.
