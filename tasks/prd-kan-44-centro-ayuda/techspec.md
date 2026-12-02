# Techspec · KAN-44 · Centro de ayuda: las consultas llegan a una bandeja del admin

Ver el [PRD](prd.md). Respuestas del PM del 2026-11-23.

## Base de datos (`kan44_consultas_soporte`)

| Cambio | Para qué |
|---|---|
| `enum PerfilConsulta` (ESTUDIANTE, EMPRESA, ADMINISTRATIVO, OTRO) | Las mismas opciones que ya tiene el formulario |
| `ConsultaSoporte` (`nombre`, `correo`, `perfil`, `mensaje`, `createdAt`) | La consulta, con lo que escribió la persona |
| `ConsultaSoporte.atendidaAt`, `atendidaPorAdminId` (FK a `Admin`, `SetNull`) y `atendidaPorNombre` | Quién la atendió y cuándo. El nombre es el del admin en esa fecha, como la bitácora (KAN-47) |
| Índice `(atendidaAt, createdAt)` | Las dos pestañas de la bandeja |

La migración va entre `BEGIN` y `COMMIT` y se aplica en el 28. Solo crea; no toca datos.

## Límite de envíos (`src/lib/soporte/limiteConsultas.ts`)

- Usa `ContadorIntentos` (KAN-52) con una sola sentencia atómica por contador:
  - `limiteIntentos.ts` gana `reservarEnVentana(cliente, clave, correo, regla, ahora)`, que devuelve los intentos y
    el inicio de la ventana y acepta el cliente de una transacción;
  - `reservarIntento` la usa sin cambiar lo que devuelve.
- **Por correo:** `soporte:correo:<huella del correo en minúsculas>`, 3 en 24 horas.
- **Por conexión:** `soporte:conexion:<huella de la IP>`, 10 por hora.
- La huella es un HMAC con una clave propia (`limite-envios:soporte`), así que ni el correo ni la IP quedan en claro
  en el contador. La columna `correo` del contador queda vacía: solo la usa el login para quitar sus bloqueos.
- Los dos contadores se reservan **dentro** de la transacción que guarda la consulta, siempre correo y luego conexión.
  Si alguno pasó su límite, la transacción se deshace: no se guarda ni cuenta nada, así que el límite cuenta consultas
  guardadas y un envío rechazado por un contador no gasta el otro (revisión). Se devuelve la espera más larga de los
  dos (lo que falta para que termine su ventana, que empieza en la primera consulta, como en el login), en minutos o en
  horas.
- **Tope diario de correos:** `soporte:correos-del-dia:<fecha de Chetumal>`, que se reserva **dentro** de la
  transacción que guarda la consulta. Si la transacción falla, el lugar no se gasta. Dentro de 20, se encolan los
  correos; después, solo la campana.
- La tarea diaria ya borra los contadores vencidos (`borrarContadoresVencidos`).

## Guardar una consulta (`src/lib/soporte/consultas.ts`)

- `enviarConsultaSoporteAction` (`src/actions/soporte.ts`):
  - valida con zod;
  - si llega lleno el campo trampa (`sitioWeb`), responde `ok` sin guardar ni reservar (propuesta);
  - guarda con `registrarConsulta`, con la IP de la petición (`ipDeLaPeticion`).
- `registrarConsulta(datos, ip, ahora)`, en una transacción:
  1. reserva los dos límites; si pasa alguno, deshace la transacción y devuelve el límite;
  2. crea la `ConsultaSoporte` con el correo en minúsculas;
  3. busca los admins activos (`adminsQueRecibenAvisos`). Si no hay ninguno, la consulta queda guardada sin avisos;
  4. deja el aviso en la campana de cada uno (`avisarEnCampana`), con enlace a `/admin/consultas/<id>`;
  5. reserva un lugar del tope diario y, si alcanzó, encola un correo por admin (`CONSULTA_SOPORTE`, clave
     `consulta-soporte:<consulta>:<usuario del admin>`).
- **El correo no lleva el texto de la persona** (HZ-71: `sendEmail` no escapa el HTML). Solo dice que llegó una
  consulta, con el perfil, que es un texto fijo. La campana sí muestra el nombre, porque React lo escapa.
- Desactivar a un admin ya descarta sus correos pendientes (KAN-43), también estos.
- **Propuesta (revisión):** la cola (`outboxProcessor.ts`) no manda el correo de una consulta que ya se atendió: lo
  marca OMITIDO. Mientras la cola salga una vez al día (hasta KAN-29), así no se gasta cuota en avisos viejos.
- El campo trampa se llama `campo_extra_x`, un nombre que el autollenado del navegador no busca; si llega lleno, queda
  un aviso en el registro del servidor para medir si le pasa a alguien de verdad (revisión).

## Bandeja (`/admin/consultas`)

- **Permisos nuevos** para admin y superadmin: `admin.consultas.ver` y `admin.consultas.atender`.
- **`page.tsx`:**
  - pestañas «Pendientes» (de la más antigua a la más reciente) y «Atendidas» (de la última atendida a la
    primera), cada una con su número;
  - 20 por página con `?estado=atendidas&page=N`, como las demás listas del panel.
- **`[id]/page.tsx`:** la consulta sola, con «Volver a la bandeja». El aviso y el correo llevan aquí; si no existe,
  404.
- **`TarjetaConsulta`** (servidor), la usan las dos páginas:
  - nombre, perfil, correo, «Recibida el <fecha y hora de Chetumal>» y el mensaje completo;
  - «Responder por correo»: `mailto:` con el asunto «Tu consulta en Joby»;
  - si está atendida, «Atendida por <admin> el <fecha>».
- **`AccionesConsulta`** (cliente): «Marcar como atendida» o «Regresar a pendientes», con `useTransition`, aviso
  con `sonner` y `router.refresh()`.
- **`SidebarAdmin`:** enlace «Consultas».
- **Dashboard:** tarjeta «Consultas pendientes» que lleva a la bandeja.

## Marcar como atendida (`src/actions/adminConsultas.ts`, `src/lib/soporte/atenderConsulta.ts`)

- `marcarConsultaAtendidaAction(id)` y `regresarConsultaAPendientesAction(id)`, con el permiso
  `admin.consultas.atender`.
- Cambio condicional en una transacción, sin bloqueos explícitos: `updateMany` con `atendidaAt: null` o con
  `atendidaAt` lleno, según la acción. Si dos admins la marcan a la vez, solo uno la cambia. El otro recibe «Otro
  admin ya la marcó como atendida.» y su lista se pone al día.
- En la misma transacción, la bitácora:
  - `CONSULTA_ATENDIDA` o `CONSULTA_REGRESADA_A_PENDIENTES`;
  - objetivo `CONSULTA` (`ConsultaSoporte.id`);
  - antes y después solo con el estado; sin motivo ni datos de quien escribió.

## Avisos anteriores

Los avisos de consultas que ya existen (con enlace `mailto:`) se siguen abriendo con el navegador
(`abrirEnlaceNotificacion`). Solo se actualiza su comentario.

## Textos (provisionales)

- **Formulario:**
  - «Ya recibimos 3 consultas de este correo. Podrás enviar otra en N horas.»
  - «Se enviaron muchas consultas desde esta conexión. Podrás enviar otra en N minutos.»
- **Campana:** «Consulta nueva en el Centro de ayuda» con ««Nombre» (Estudiante o egresado) escribió al Centro de
  ayuda.»
- **Correo:**
  - asunto: «Consulta nueva en el Centro de ayuda de Joby»;
  - título: «Llegó una consulta nueva»;
  - cuerpo: «Alguien escribió al Centro de ayuda de Joby (perfil: Estudiante o egresado). Revísala en el panel de
    administración y
    respóndele por correo.»;
  - botón: «Ver consulta».
- **Bandeja:**
  - «Consultas»;
  - «Las preguntas que llegan desde el Centro de ayuda. Responde desde tu correo y márcalas como atendidas.»;
  - las pestañas;
  - «No hay consultas pendientes.» y «Todavía no hay consultas atendidas.»;
  - los botones;
  - «Esta consulta ya estaba marcada como atendida.» y «Esta consulta ya está en pendientes.»
- **Dashboard:** «Consultas Pendientes» (con mayúsculas, como las otras tarjetas) y «Preguntas del Centro de ayuda sin
  atender».

## Pruebas

- **Unitarias:**
  - huellas de los contadores (sin el correo ni la IP en claro) y texto de la espera;
  - el formulario: validación, campo trampa, cada límite, el más largo de los dos y la consulta guardada;
  - `registrarConsulta`: aviso por admin activo, correo dentro del tope, sin correo después y sin admins;
  - acciones de la bandeja: permisos, cambio, ya atendida, no existe y bitácora;
  - permisos nuevos;
  - páginas de la bandeja (pestañas, paginación, 404), tarjeta y botones;
  - Dashboard y menú.
- **Integración (PostgreSQL):**
  - seis envíos a la vez del mismo correo guardan tres;
  - un envío rechazado por la conexión no gasta el límite del correo (revisión);
  - con 22 consultas, 20 encolan correo y 2 no, también en paralelo;
  - avisos solo a los admins activos;
  - dos admins que marcan a la vez dejan un solo cambio y un solo registro en la bitácora;
  - regresar a pendientes.
- **Migración:** en una base desechable con datos anteriores.
