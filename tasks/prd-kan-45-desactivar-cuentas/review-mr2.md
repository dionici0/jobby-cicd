# Revisión · KAN-45 · Ocultar las cuentas que no se muestran (segundo MR, RN-GEN-05)

Rama `feat/kan-45-ocultar-cuentas`, commits `e0d026c..HEAD`. La base `e0d026c` es el primer MR (!25), que
ya tiene su propia revisión (`review.md`) y no se revisa aquí.

1. `fae561b` `feat(cuentas): define qué cuentas se muestran a los demás (RN-GEN-05)`
2. `46b20af` `feat(publico): oculta perfiles, vacantes y testimonios de cuentas que no se muestran`
3. `b2e40ce` `feat(comunidad): oculta publicaciones y enmascara comentarios de cuentas que no se muestran`
4. `53ea1f1` `feat(chat): muestra como "Usuario no disponible" a las cuentas ocultas en chat y avisos`
5. `5acf86d` `feat(postulaciones): enmascara candidatos y empresas que ya no se muestran`
6. `49be677` `docs(spec): RN-GEN-05 cumple y registra HZ-99`

92 archivos: 86 de código y pruebas (36 nuevos) y 6 de documentación. No hay migración.

**Estado: CAMBIOS SOLICITADOS.** No hay problemas críticos ni altos, pero hay tres medios. Cada uno
muestra a otros, por un camino que el MR no cubrió, el nombre o un archivo de una cuenta oculta. Eso
contradice el «✅ Cumple» que el MR pone en RN-GEN-05:

- **Problema 1.** La tarjeta de logro escribe en el muro el nombre real de una empresa oculta.
- **Problema 2.** El correo de «nuevo mensaje» lleva el nombre real de una empresa oculta.
- **Problema 3.** Un mensaje enmascarado sigue mandando al navegador el documento completo (HZ-99).

Los tres se confirmaron con pruebas desechables y se arreglan en pocas líneas. Los demás problemas son
bajos.

## Resumen

El diseño es bueno:

- **Un solo criterio.** `src/lib/cuentas/visibilidad.ts` define qué cuenta se muestra a los demás:
  - filtros para el `where` (`ESTUDIANTE_VISIBLE`, `EMPRESA_VISIBLE` y `PERFIL_VISIBLE`);
  - selecciones mínimas (`SELECT_VISIBILIDAD_*`);
  - predicados para el historial (`estudianteVisible`, `empresaVisible` y `perfilVisible`).
- **Ayudantes de cada área.** `empresaEnHistorial`, `actorNotificacion`, `contraparte` y los de
  comunidad en `helpers.ts`.
- **Sin romper consultas.** Los filtros nuevos van dentro de un `AND`, o como filtro de relación.
  Ninguno pisa un `OR` existente. El muro, los comentarios, los conteos de seguidores y las conexiones se
  comportan bien contra PostgreSQL.
- **La propia cuenta nunca se filtra.** Lo revisé en el muro, los comentarios, el chat, los dos perfiles
  públicos y `generateMetadata`.

Lo que falta está en los bordes:

- textos que el sistema arma con el nombre real (la tarjeta de logro, el correo del chat y el texto de
  las notificaciones);
- datos que viajan al navegador aunque la pantalla no los muestre (el documento en los mensajes y
  `vacante_snapshot` en Mis postulaciones);
- la documentación, que da la regla por cumplida.

## Qué verifiqué

| Comando / prueba | Resultado |
|---|---|
| `npx vitest run` (UTC) | `Test Files 140 passed \| 3 skipped (143)` · `Tests 1941 passed \| 57 skipped (1998)` |
| `TZ=America/Cancun npx vitest run` | Igual: 140 archivos y 1941 pruebas, sin fallas |
| `npx tsc --noEmit -p .` | Sin errores |
| `npx eslint -f json` en los 86 `.ts`/`.tsx` agregados o modificados, contra `git show e0d026c:<archivo> \| npx eslint --stdin` | Ningún problema nuevo: 147 antes y 147 después, ningún archivo sube y los 36 nuevos tienen 0 |
| Suites `*.integration.test.ts` con `JOBY_TEST_DATABASE_URL=…/joby_test_kan52`, cada una por separado | `desactivacion` 4/4, `limiteIntentos` 8/8 y `concurrencia` 45/45. Corridas juntas en un solo `vitest run`, `concurrencia` se niega a empezar, porque ve el `TrabajoCierre` que crea `desactivacion` en paralelo. Ese choque es del primer MR, no de este |
| Prueba desechable de integración (scratchpad, no versionada) contra `joby_test_kan52` | 5/5. Con un estudiante activo, uno desactivado, uno con la baja solicitada, una empresa suspendida y una aprobada: el muro solo trae autores visibles y lo propio (también para la empresa suspendida), los comentarios ocultos salen como no disponibles salvo los propios, `seguidor: PERFIL_VISIBLE` cuenta 1 de 3 y las conexiones solo traen contrapartes visibles |
| 4 pruebas unitarias desechables (scratchpad) | Confirman los problemas 1, 2, 3 y 4 |
| `npm run build` y `next dev` | **No se corrieron.** No estaban permitidos en esta revisión |
| Barrido de pantallas sin cambios | `grep` de `nombre_comercial`, `foto_perfil_url`, `apellidoPaterno`, `perfil_snapshot` y `actorPerfil` en `src/app`, `src/actions` y `src/lib`. Las pantallas `/m/...` usan las mismas acciones que la web. `/e/[id]` y `/v/[id]` redirigen a `/perfil-publico-empresa`. No hay `sitemap` y ningún componente consulta Prisma. En `/api/v1` solo hay postulaciones, CV y auth |
| Base de prueba al terminar | Sin filas de esta revisión: `User`, `Publicacion`, `PerfilComunidad`, `OutboxEvento` y `TrabajoCierre` en 0. Las dos `Carrera` y las dos `Universidad` que quedan (`KAN-45` y `e2e45`) ya estaban antes |

## Problemas confirmados

### 1. 🟡 Medio · La tarjeta de logro escribe en el muro el nombre real de una empresa oculta

Confirmado con una prueba desechable: el `contenido` creado contiene «Empresa Desactivada SA».

**Dónde:**

- `src/actions/experiencias/publicacion.ts:38`: lee `empresa: true`, sin el estado de la cuenta.
- `:44`: `nombreEmpresa = exp.empresa?.nombre_comercial`.
- `:54`: arma el texto «…concluí mi estadía como X en {nombreEmpresa}…» y lo guarda en
  `Publicacion.contenido`.
- `src/components/perfil/SeccionExperiencias.tsx:509-523`: el botón «Presumir en Muro» sale para toda
  estadía confirmada. Solo «Evaluar Empresa» mira `estadia.empresa.disponible`.

**Escenario:**

1. Un estudiante terminó su estadía en una empresa que después se desactiva o se suspende.
2. En `/perfil` ve la empresa como "Usuario no disponible" y pulsa «Presumir en Muro».
3. El muro muestra a toda la comunidad «…concluí mi estadía como Becario en Empresa Desactivada SA…».

La tarjeta de logro de esa misma publicación sí sale enmascarada (`formatearLogro`). El texto, no.

Pasa lo mismo con las publicaciones de logro creadas antes de que la empresa se ocultara: su `contenido`
ya guarda el nombre.

**Arreglo:**

1. Leer `empresa: { include: { usuario: { select: { estadoCuenta: true } } } }`.
2. Si `!empresaVisible(exp.empresa)`, rechazar con `AVISO_CUENTA_NO_DISPONIBLE` o usar un texto sin
   nombre («…en una empresa…»).
3. Esconder el botón con `estadia.empresa.disponible`.
4. Para las publicaciones viejas, anotar en RN-GEN-05 que su texto no se reescribe, o decidirlo con el
   PM.

### 2. 🟡 Medio · El correo de «nuevo mensaje» lleva el nombre real de una empresa oculta

Confirmado con una prueba desechable: `sendEmail` sale a `ana@x` con el asunto «Tienes un nuevo mensaje
de Empresa Suspendida SA en Joby».

**Dónde:** `src/actions/chat/mensajes.ts:238-252`. `emisorNombre` sale de
`usuario.empresa.nombre_comercial` sin mirar si quien escribe se muestra. La revisión de RN-GEN-05
(`:105-109`) solo mira a la contraparte.

**Escenario:**

1. Una empresa `SUSPENDIDA` o `REQUIERE_CAMBIOS`, con la cuenta activa, sigue entrando a
   `/empresa/mensajes`, porque el panel no exige `APROBADA`.
2. La empresa escribe a un estudiante.
3. El estudiante ve en el chat a "Usuario no disponible", no puede responderle y recibe un correo con el
   nombre y el texto del mensaje.

Es el caso (2) de «Para el PM» en `tickets.md`, que dice «los demás la ven como "Usuario no disponible"».
El correo lo contradice. Además, la conversación queda en un solo sentido: ella escribe y nadie le puede
contestar.

**Arreglo:**

- Hoy: si `!perfilVisible` del emisor, usar `USUARIO_NO_DISPONIBLE` en el asunto y en el cuerpo, o no
  mandar el correo.
- De fondo: que el PM resuelva la pregunta (2). Si una empresa oculta no puede participar, el rechazo
  va en `enviarMensajeAction`, `crearComentarioAction` y `establecerReaccionAction`, para quien actúa.

### 3. 🟡 Medio · Un mensaje enmascarado sigue mandando al navegador el documento completo (HZ-99)

Confirmado con una prueba desechable: el mensaje de un estudiante desactivado llega con
`emisorPerfil: { estudiante: null, disponible: false }`, pero también con
`documentoPermiso.documento.archivoNombre = "CV_Ana_Perez.pdf"` y el `archivoUrl` en base64.

**Dónde:**

- `src/actions/chat/mensajes.ts:356-358`: el delta incluye `documento: true`.
- `:420-422`: el enmascarado solo reemplaza `emisorPerfil`.
- Pasa lo mismo en la respuesta de `enviarMensajeAction` (`:164`, `:281`) y en la idempotencia (`:63`).

**Escenario:** el estudiante compartió su CV en el chat y después lo desactivan. Al abrir la
conversación, la empresa ya no ve su nombre y la ruta de descarga la rechaza. Pero el archivo entero, con
su título y su nombre, viaja en la respuesta de `consultarMensajesDeltaAction` y se puede sacar desde las
herramientas del navegador.

El MR lo registró como HZ-99, y está bien que lo hiciera. Aun así:

- `08-transversal.md:131` marca RN-GEN-05 como «✅ Cumple»;
- el caso (3) de «Para el PM» dice «la empresa ya no descarga documentos de un estudiante oculto».

**Arreglo:** arreglar HZ-99 aquí, que es pequeño: en los cuatro `include`, elegir solo `id`, `titulo`,
`archivoMime` y `archivoPesoBytes` del documento. En el enmascarado, quitar además `titulo` y
`documentoPermiso`. Si se deja para después, RN-GEN-05 queda en «🟠 Parcial (HZ-99)».

### 4. ⚪ Bajo · Mis postulaciones manda al navegador el nombre real de la empresa oculta en `vacante_snapshot`

Confirmado con una prueba desechable: `PostulacionCard` recibe `vacante.empresa.nombre_comercial =
"Usuario no disponible"` y, en la misma postulación, `vacante_snapshot.empresaNombre = "Empresa Real"`.

**Dónde:**

- `src/app/(dashboard)/mis-postulaciones/page.tsx:62-74`: `include` trae todos los campos de la
  postulación, entre ellos `vacante_snapshot` y su `empresaNombre` (`src/lib/postulaciones/snapshot.ts:182`).
- `:116-120`: solo enmascara `vacante.empresa`.
- `:259`: pasa el objeto entero a un componente de cliente.

`/perfil-estudiante-snapshot/[id]` sí enmascara ese mismo campo para el estudiante (`page.tsx:188`).

**Arreglo:** no pasar `vacante_snapshot` a la tarjeta, que no lo usa, o borrarlo cuando
`disponible === false`.

### 5. ⚪ Bajo · Mis postulaciones avisa de una invitación de chat que la bandeja ya no muestra

**Dónde:**

- `src/app/(dashboard)/mis-postulaciones/page.tsx:67-69` trae `solicitudesContacto` `PENDIENTE` sin
  filtro de visibilidad.
- `PostulacionCard.tsx:361-368` muestra «La empresa te ha enviado una invitación para conversar por
  chat» con un enlace a `/mensajes`.
- `src/actions/chat/solicitudes.ts:414` filtra esa invitación de la bandeja (`emisorPerfil:
  PERFIL_VISIBLE`).

**Escenario:** una empresa invita a un estudiante y después la suspenden. El estudiante ve el aviso,
entra a `/mensajes` y no encuentra la invitación.

Relacionado: `ModalDetalleVacante` sigue ofreciendo el enlace y el QR de la vacante de una empresa
oculta, que llevan a un 404.

**Arreglo:** agregar `emisorPerfil: PERFIL_VISIBLE` al `where` de `solicitudesContacto`, y no ofrecer
compartir la vacante si `!empresa.disponible`.

### 6. ⚪ Bajo · La empresa sigue viendo la evidencia y el detalle de la experiencia de un estudiante oculto

**Dónde:**

- `src/actions/experiencias/confirmacion.ts:273-306`: `include` trae todos los campos de
  `ExperienciaEstudiante`: `archivoEvidenciaUrl`, `actividades`, `aportacionLogro` y las
  confirmaciones. Solo se enmascara `estudiante`.
- `src/components/empresa/BandejaConfirmacionesExperiencias.tsx:335-338`: enlaza la evidencia.

**Escenario:** el estudiante pidió la confirmación con su constancia (que suele llevar su nombre) y
después lo desactivan. La empresa lo ve como "Usuario no disponible", pero puede abrir la constancia.

El caso (5) de «Para el PM» deja que la empresa siga decidiendo la insignia, así que puede necesitar ver
la experiencia. El caso (3) dice que ya no ve sus documentos. Las dos cosas no encajan.

**Arreglo:** decidirlo con el PM junto con (3) y (5). Si no debe verla, quitar `archivoEvidenciaUrl`
cuando el estudiante no se muestra.

### 7. ⚪ Bajo · Las notificaciones y los mensajes automáticos guardan el nombre en el texto

**Dónde:** solo se enmascara `actor` (`src/lib/notificaciones/actorNotificacion.ts:28`). El `titulo` y el
`mensaje` se guardan con nombres en:

- `src/lib/postulaciones/responderOfertaPlaza.ts:97-101`: «{nombre del estudiante}: …» para la
  empresa;
- `src/actions/experiencias/acreditaciones.ts:264-270` (recordatorio a la empresa) y `:399-406`
  (insignia otorgada al estudiante);
- `src/lib/postulaciones/seleccionarCandidato.ts:221` y `src/actions/postulaciones.ts:665`: «La empresa
  {nombre}…» para el estudiante;
- `seleccionarCandidato.ts:302`: el primer mensaje del chat, «Hola {nombre}…».

**Escenario:** Ana confirma su plaza y la empresa recibe «Ana Pérez: confirmó…». Después desactivan a
Ana, y la empresa sigue viendo «Ana Pérez» en `/notificaciones`, aunque el avatar diga "Usuario no
disponible".

**Arreglo:** es historial en texto, como el cuerpo de un mensaje. Lo más simple es anotarlo en RN-GEN-05
como excepción y preguntarlo al PM. Si se quiere cumplir del todo, las notificaciones nuevas pueden usar
`actorPerfilId` con un texto sin nombre.

### 8. ⚪ Bajo · La documentación no coincide con el código en varios puntos

- `docs/spec/08-transversal.md:131` marca RN-GEN-05 «✅ Cumple», con los problemas 1 a 3 y HZ-99
  abiertos. Lo mismo `01-cuentas.md` con RN-CTA-11. Corresponde «🟠 Parcial» hasta arreglarlos.
- «El admin ve todo» (`08-transversal.md:148`, `techspec.md:116`) no es exacto:
  - en `/p/[id]` el admin ve «Acceso restringido»;
  - en `/perfil-publico-empresa/[id]` recibe un 404 (la excepción es solo para el dueño);
  - en `/comunidad/carrera` no ve las publicaciones ocultas.

  Solo lo ve todo en el panel y en el expediente (`perfil-estudiante-snapshot`). Conviene decir «el
  admin ve todo en su panel».
- «En una conversación así no se puede escribir» (`08-transversal.md:144`) vale para quien mira, pero
  la empresa oculta sí sigue escribiendo (problema 2).
- La evidencia de HZ-99 (`hallazgos.md:686`) cita `mensajes.ts:121`. Esa lectura solo valida el
  permiso en el servidor y no viaja al navegador. Faltan `:63` y `:281`.
- `tickets.md:439`: los casos (2) y (3) de «Para el PM» describen un comportamiento que hoy no se
  cumple del todo (problemas 2 y 3).

**Arreglo:** ajustar los textos al cerrar los problemas 1 a 3, o dejar RN-GEN-05 en 🟠 con las
excepciones listadas.

### 9. ⚪ Bajo · `esVisibleParaEstudiantes` solo decide por la cuenta si alguien la leyó

**Dónde:**

- `src/lib/vacanteEstatus.ts:40-42`: si `empresa.usuario.estadoCuenta` no viene, no decide por la
  cuenta. La prueba «un usuario leído sin estadoCuenta no decide» lo fija a propósito.
- `src/lib/postulaciones/transaccion.ts:54`: `bloquearVacante` lee `empresa: true` sin `usuario`, así
  que la segunda revisión, dentro de la transacción de postular y de reactivar
  (`postulaciones.ts:136`, `:384`), no mira la cuenta.

**Hoy no se explota:** la revisión previa sí lee la cuenta (`postulaciones.ts:63`). Además, desactivar
cierra las vacantes bajo los mismos candados, y el primer MR corrigió la reapertura.

**El riesgo:** si un camino futuro deja `ABIERTA` la vacante de una empresa desactivada, la transacción
la aceptaría.

**Arreglo:** incluir `usuario: { select: { estadoCuenta: true } }` en `bloquearVacante` y volver
obligatorio el campo en `VacanteConEmpresaMin`, para que el compilador avise.

### Observaciones sin severidad

- `obtenerMiGrupoCarreraAction` (`gruposCarrera.ts:57`) no exceptúa las publicaciones propias, como sí
  hace el muro. Hoy no se nota, porque en los grupos solo publican estudiantes activos, pero conviene
  usar el mismo patrón.
- `establecerReaccionAction` rechaza también quitar una reacción de una publicación oculta, a diferencia
  de «dejar de seguir sí se puede». No se llega desde la pantalla.
- Las cachés del chat se invalidan al desactivar (`adminCuentas.ts:49-50`), pero no al suspender una
  empresa en `adminEmpresas.ts`. Con 5 y 10 s de vida, no importa.

## «Para el PM» (fila 20 de «Detalles por definir»)

| # | Lo que dice | ¿El código hace eso? |
|---|---|---|
| 1 | Los testimonios de un estudiante oculto se ocultan, también si eran anónimos, y salen de los promedios | Sí. `obtenerTestimoniosEmpresaAction` filtra `estudiante: ESTUDIANTE_VISIBLE` antes de calcular los promedios, y es el único lugar que los calcula |
| 2 | Una empresa suspendida o con cambios pedidos todavía comenta y escribe, y los demás la ven como "Usuario no disponible" | **A medias.** Comenta, reacciona y escribe, y sí la ven enmascarada en las pantallas. Pero el correo del chat da su nombre (problema 2), y nadie le puede contestar |
| 3 | La empresa ya no descarga documentos de un estudiante oculto | **A medias.** La ruta y `validarDescargaDocumentoAction` lo rechazan, pero el archivo viaja en los mensajes (problema 3) y la evidencia de la experiencia sigue abierta (problema 6) |
| 4 | Los recordatorios de acreditación a una empresa oculta siguen saliendo | Sí. `recordarAcreditacionEmpresaAction` no la filtra |
| 5 | La empresa puede otorgar o rechazar la insignia de un estudiante oculto, que ve como "Usuario no disponible" | Sí. `otorgarInsigniaEmpresaAction` y `responderConfirmacionEmpresaAction` no lo filtran, y el mensaje y la bandeja lo enmascaran. Ver problema 6 |
| 6 | Las invitaciones enviadas a un estudiante oculto desaparecen de la lista de la empresa | Sí (`solicitudes.ts:443`) |
| 7 | Reactivar a quien pidió su baja: hoy queda activa | Es del primer MR; no cambia aquí |

Falta una pregunta en la lista: qué pasa con el texto de las publicaciones y notificaciones que ya
guardan el nombre (problemas 1 y 7).

## Pruebas faltantes

1. **`publicarTarjetaLogroAction`** con una empresa oculta (problema 1). No tiene prueba.
2. **El correo de `enviarMensajeAction`** cuando quien escribe no se muestra (problema 2).
3. **El delta con documento.** La prueba de `mensajes.test.ts:131-135` usa `documentoPermiso: null`, así
   que no prueba que el enmascarado quite el documento (problema 3).
4. **Mis postulaciones.** El dato de prueba de `mis-postulaciones/page.test.tsx` no trae
   `vacante_snapshot` ni `solicitudesContacto`, así que no puede ver los problemas 4 y 5.
5. **RN-GEN-05 contra PostgreSQL.** Casi todas las pruebas nuevas comparan el `where` con la constante,
   no el resultado. La prueba desechable de esta revisión (muro, comentarios, conteos y conexiones) pasó,
   y conviene versionarla junto a `desactivacion.integration.test.ts`. Faltan también
   `obtenerSolicitudesContactoAction` y `obtenerTestimoniosEmpresaAction`.
6. **Las suites de integración en una sola corrida.** Hoy chocan (ver «Qué verifiqué»). Es del primer
   MR, pero conviene arreglarlo antes de usarlas como puerta.

## Qué está bien hecho

- **Un criterio, muchos usos.** El MR reemplaza más de 20 revisiones sueltas de
  `estatus_verificacion: "APROBADA"` por el mismo módulo, que tiene pruebas con la regla en el nombre.
  Las vacantes usan un solo filtro: `filtroVacanteVisibleParaEstudiantes` en el catálogo, inicio, TV,
  recomendaciones, los indicadores y `/api/vacantes`. Recomendaciones además deja de ofrecer vacantes
  vencidas o de empresas sin aprobar.
- **Los datos que viajan, recortados:**
  - los comentarios quitan el estado de la cuenta y los datos del perfil;
  - a un candidato oculto se le quitan `perfil_snapshot` y `cv_url_snapshot` en el servidor, no solo en
    la tabla;
  - el expediente no lee el perfil vivo;
  - `obtenerSolicitudesValidacionEmpresaAction` ya no manda `perfil_snapshot` a la empresa, una fuga
    anterior que se cerró de paso;
  - `/api/vacantes/[id]` no expone la cuenta;
  - `/api/v1/postulaciones` manda `disponible: false` para que la app no enlace.
- **Los rechazos donde deben y no más:**
  - seguir, conectar, invitar, escribir, comentar, responder, reaccionar, compartir, pedir confirmación
    y evaluar devuelven «Esta cuenta ya no está disponible.»;
  - dejar de seguir, rechazar solicitudes, revocar permisos y bloquear siguen funcionando;
  - lo propio nunca se bloquea.
- **La propia cuenta, siempre visible.** Una empresa suspendida ve sus publicaciones, sus comentarios y
  sus mensajes (comprobado en PostgreSQL). Los dueños ven sus perfiles públicos, y `generateMetadata` no
  filtra el nombre.
- **Las pantallas, sin datos ocultos:**
  - el chat esconde el «en línea» de la contraparte oculta y desactiva el campo de texto y el clip;
  - la pantalla dice por qué no se puede escribir;
  - `/p/[id]` responde igual que un perfil privado, así que no revela si la cuenta existe.
- **Las cachés del chat** se invalidan al desactivar.
- **Lint y tipos:** sin problemas nuevos frente a la base, y `tsc` limpio.

## Siguiente paso

1. Arreglar los problemas 1, 2 y 3, cada uno con su prueba (pruebas faltantes 1 a 3).
2. Recortar `vacante_snapshot` y filtrar las invitaciones en Mis postulaciones (problemas 4 y 5).
3. Llevar al PM los casos (2), (3) y (5) con los problemas 2 y 6, y la pregunta sobre los textos que ya
   guardan nombres (problemas 1 y 7).
4. Ajustar `08-transversal.md`, `01-cuentas.md`, `hallazgos.md` (HZ-99) y `tickets.md` (problema 8).
5. Correr `npm run build` con una base temporal y marcar la tarea 8.0.

## Correcciones (2026-11-05)

| # | Corrección | Prueba |
|---|---|---|
| 1 | `publicarTarjetaLogroAction` rechaza un logro con una empresa oculta, y «Presumir en Muro» no aparece | `publicacion.test.ts` (nuevo) |
| 2 | El correo de «nuevo mensaje» no sale si quien escribe ya no se muestra | `mensajes.test.ts` («correo de mensaje nuevo») |
| 3 | HZ-99: los mensajes traen solo título, nombre, tipo y tamaño del documento (`SELECT_DOCUMENTO_EN_MENSAJE`). El mensaje de una cuenta oculta llega sin documento, y el chat flotante descarga por la ruta que revisa el permiso | `mensajes.test.ts` («HZ-99 RN-GEN-05 …») |
| 4 | Mis postulaciones no lee `vacante_snapshot` (`omit`) | `mis-postulaciones/page.test.tsx` |
| 5 | Mis postulaciones no anuncia la invitación de una empresa oculta | `mis-postulaciones/page.test.tsx` |
| 6 | La empresa ya no abre la evidencia de un estudiante oculto | `confirmacion.test.ts` |
| 7 | Sin cambio de código: los textos ya guardados quedan como pregunta 8 del ticket 20 | — |
| 8 | El spec ya no dice «el admin ve todo» ni «no se puede escribir». HZ-99 queda resuelto con evidencia correcta, y los límites conocidos están en el techspec | — |
| 9 | Sin cambio de código: anotado en el techspec. La lectura previa al postular ya lee `estadoCuenta`, y la transacción depende de que desactivar cierre las vacantes | — |

**Observaciones atendidas:**

- Los grupos de carrera nunca ocultan las publicaciones propias.
- Quitar una reacción siempre se puede.

**Pruebas faltantes atendidas:**

- Las cuatro primeras de la lista.
- La quinta: `src/lib/cuentas/visibilidad.integration.test.ts` versiona la prueba contra PostgreSQL (muro, comentarios, seguidores y conexiones).
- La sexta: `npm run test:integracion` corre las suites una tras otra. Queda documentado en `tests.md`.
