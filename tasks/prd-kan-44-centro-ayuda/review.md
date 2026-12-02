# Revisión · KAN-44 · Centro de ayuda: las consultas llegan a una bandeja del admin

**Rama:** `feat/kan-44-centro-ayuda` contra `develop`

**Commits revisados:**
- `6185bec` feat(soporte): bandeja de consultas del Centro de ayuda con límite de envíos
- `4e12011` docs(spec): registra KAN-44 con su PRD y marca RN-NOT-10 y HZ-68

El commit `a356808` solo marca el ticket 18 en `tickets.md`.

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES.
- El problema de severidad media se corrigió.
- Los de severidad baja se corrigieron, salvo la IP y la ventana fija, que se quedan como en el login.
- Dos dudas se dejaron para el PM en la fila 19 de «Detalles por definir».

## Resumen de la revisión

La revisión confirmó que:

- **la autorización** está en las páginas y en las acciones, y `getSession` ya rechaza a los admins desactivados;
- **el correo a los admins** no lleva nada de lo que escribió la persona; el `mailto:` va codificado;
- **la bitácora** no guarda datos de quien escribió;
- **marcar como atendida** es condicional: con dos admins a la vez queda un solo cambio y un solo registro;
- **el tope diario** cuenta por día de Chetumal, dentro de la transacción;
- **los avisos y correos** van solo a los admins activos;
- **la migración** coincide con el esquema;
- **las claves de los contadores** no llevan el correo ni la IP en claro.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| M1 | Media | **Un envío rechazado por un contador gastaba el otro, y un error al guardar también contaba.** Los dos contadores se sumaban antes de guardar y fuera de la transacción. Un alumno en la red de la UT, con la conexión llena, gastaba sus 3 consultas sin guardar ninguna y luego veía «Ya recibimos 3 consultas de este correo». | Los contadores se reservan dentro de la transacción que guarda la consulta, siempre correo y luego conexión. Si alguno pasa su límite, se deshace todo: el límite cuenta consultas guardadas. Prueba nueva contra PostgreSQL: con la conexión llena, los 3 intentos rechazados no gastan el correo. |
| B1 | Baja | El límite por conexión confía en el primer valor de `x-forwarded-for`; con IPv6, cada dirección cuenta aparte. | Se queda igual, como el login (`conexion.ts` ya documenta que confía en Vercel). Dónde se aloja Joby sigue abierto (P-GEN-06). |
| B2 | Baja | Un id que no cabe en la columna (`/admin/consultas/99999999999`) daba error en lugar de 404. | La página y la acción aceptan solo ids hasta 2,147,483,647. Comprobado en Chrome: 404. |
| B3 | Baja | Mientras la cola sale una vez al día, el correo de una consulta que un admin ya atendió desde la campana salía igual. | Propuesta: la cola lo marca OMITIDO. Queda en la fila 19 para el PM. |
| B4 | Baja | El correo decía «respóndele desde el panel de administración», pero el admin responde desde su correo (DEC-056). | «Revísala en el panel de administración y respóndele por correo.» |
| B5 | Baja | El campo trampa se llamaba `sitioWeb`: el autollenado del navegador podía llenarlo y la consulta se perdía sin rastro. | Se llama `campo_extra_x` y, si llega lleno, queda un aviso en el registro del servidor. |
| B6 | Baja | La ventana de 24 horas empieza en la primera consulta y se reinicia completa: se pueden mandar 3 justo antes y 3 justo después. | Se queda como el login. Anotado en RN-NOT-10 y en la fila 19 para el PM. |
| B7 | Baja | La prueba de integración aceptaba cualquier espera en el mensaje del límite. | Exige «24 horas». |
| B8 | Baja | La página de cada consulta no tenía `h1`. | `h1` oculto a la vista, «Consulta de <nombre>». |
| B9 | Baja | «Otro admin ya la marcó como atendida.» salía también si era el mismo admin en otra pestaña; la techspec no coincidía con el Dashboard. | «Esta consulta ya estaba marcada como atendida.»; techspec alineada. |

## Dudas de la revisión para el PM

- **Tope de consultas guardadas:** no lo hay. Si llega spam desde muchas redes, llena la bandeja y la campana, pero no
  gasta correos. ¿Hace falta un tope o un captcha más adelante? (fila 19)
- **Cuánto se conservan las consultas:** cuando se decida con Vinculación, hay que contar con que el nombre de quien
  escribió también queda en el aviso de la campana de cada admin. Anotado en los temas pendientes con Vinculación.

## Verificación

- `npx vitest run`: 2896 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 132 en verde. Entre ellas:
  - la consulta queda en la bandeja con aviso y correo para cada admin activo, ninguno al desactivado ni al pendiente;
  - con 22 consultas en paralelo, 20 encolan correo y todas quedan en la bandeja; al día siguiente vuelve a mandar;
  - seis envíos a la vez del mismo correo guardan tres; doce desde la misma conexión, diez;
  - un envío rechazado por la conexión no gasta el límite del correo;
  - desde el formulario, la cuarta del mismo correo dice «Podrás enviar otra en 24 horas.»; el campo trampa no guarda
    ni cuenta;
  - dos admins que marcan a la vez dejan un cambio y un registro; regresar a pendientes y volver a atender;
  - si se borra el admin que la atendió, la consulta conserva su nombre.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 446 problemas, los mismos que en `develop`.
- `npm run build`: compila.
- **Migración:** aplicada en una base temporal con las migraciones anteriores; solo crea la tabla y el tipo, y
  `prisma migrate diff` no encuentra diferencias con el esquema.
- **En Chrome**, con el build de producción y una base temporal:
  - el formulario guarda la consulta; Laura y Beto (activos) reciben el aviso y el correo en cola, Caro (desactivada)
    no;
  - Beto ve «Consultas Pendientes: 1» en el Dashboard y «Consultas» en el menú; el aviso de la campana abre la
    página de la consulta;
  - «Responder por correo» abre `mailto:` con el asunto «Tu consulta en Joby»;
  - «Marcar como atendida» muestra «Atendida por Beto Ruiz el …», pasa la consulta a «Atendidas» y deja su registro
    en la bitácora; «Regresar a pendientes» la devuelve;
  - con el contador del correo lleno, el formulario dice «Ya recibimos 3 consultas de este correo. Podrás enviar otra
    en 24 horas.» y no guarda nada (antes del arreglo de M1; después, contra PostgreSQL);
  - después de la revisión: el formulario guarda con el campo trampa renombrado, el correo lleva el texto nuevo, la
    página de la consulta tiene su `h1` y un id fuera de rango da 404.
  - La vista de celular no se revisó en pantalla (en KAN-43 no se pudo achicar la ventana de Chrome): los botones de
    la tarjeta ocupan todo el ancho (`w-full sm:w-auto`), comprobado en el código.
