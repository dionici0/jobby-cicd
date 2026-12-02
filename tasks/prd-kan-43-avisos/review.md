# Revisión · KAN-43 · Campana para la empresa y el admin, y qué avisos van por correo

**Rama:** `feat/kan-43-avisos` contra `develop`

**Commits revisados:**
- `27a5f9f` feat(avisos): campana para la empresa y el admin, resumen diario y correos según RN-NOT-03
- `45ed332` docs(spec): registra KAN-43 con su PRD y marca RN-NOT-02 a RN-NOT-08, RN-EMP-06 y RN-ADM-08

El commit `cdc2078` solo marca el ticket 22 en `tickets.md`.

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES.
- El problema de severidad alta y los dos de severidad media se corrigieron.
- Los de severidad baja se corrigieron, salvo los textos de la campana que copian el correo, que siguen provisionales.
- Dos dudas de la revisión se resolvieron como propuestas del implementador (P1 y P2) y quedaron en la fila 18 de
  «Detalles por definir».

## Resumen de la revisión

La revisión confirmó que:

- **la marca del resumen:** se escribe con SQL directo (`::timestamptz AT TIME ZONE 'UTC'`, como `outboxProcessor`),
  no depende de la zona de la sesión y no mueve `updatedAt`;
- **la migración** es segura con datos anteriores y coincide con el esquema; las empresas nuevas quedan sin marca y su
  primer resumen cuenta lo que siga sin abrir;
- **el resumen es idempotente:** una clave por empresa y día; la marca solo se mueve si se encoló el correo o si no
  hubo nada; cada postulación cae en una sola ventana porque `editableHasta` no cambia;
- **la empresa suspendida** no ve sus postulaciones en la campana, en «Ver todas» ni en el resumen;
- **las páginas y la API nuevas** solo leen los avisos de la sesión;
- **ya no queda** correo por postulación, ni de «En revisión», ni de la acreditación; el registro ya no guarda la
  preferencia de alertas.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| A1 | Alta | **El nombre comercial entraba sin escapar al cuerpo del correo que reciben todos los admins** (HZ-71): una empresa que todavía nadie revisa podía meter un enlace falso. | El nombre va solo en el asunto (texto plano) y en la campana (React lo escapa); el cuerpo dice «Una empresa envió su solicitud…». Anotado en HZ-71. |
| M1 | Media | **Orden de bloqueos invertido:** el aviso de la campana apunta a la cuenta de la empresa y se creaba con la Empresa ya bloqueada; la desactivación y la baja bloquean al revés. Aprobar mientras otro admin desactiva la cuenta podía terminar en un *deadlock*. | `conEmpresaAdmin`, `cambiarNombreComercial` y el recordatorio de candidatos sin respuesta bloquean primero la cuenta (`FOR SHARE`), como `retirarVacante`. Prueba de concurrencia nueva, que sin el arreglo falla con «Error al suspender empresa». |
| M2 | Media | **Un admin desactivado seguía recibiendo los correos de solicitud ya encolados.** | `desactivarAdmin` descarta los correos pendientes hacia él, como la desactivación de cuentas. |
| B1 | Baja | La marca del resumen podía retroceder con dos corridas solapadas. | `GREATEST(...)`: nunca retrocede. |
| B2 | Baja | La cola seguía mandando los correos viejos de «En revisión», «Vista» y la acreditación ya encolados. | `correoRetirado` los descarta, igual que los de postulación nueva. |
| B3 | Baja | `cambiarEstatusPostulacionAction` con «Vista» dejaba aviso al estudiante, contra RN-NOT-04; la prueba lo fijaba. | «Vista» solo cambia el estado, como abrir el expediente; la prueba dice eso. |
| B4 | Baja | `esRutaInterna` aceptaba `/\otro-sitio` y cualquier `https://` se abría. | Se rechazan; un enlace absoluto solo se abre si es de Joby mismo. |
| B5 | Baja | Líneas viejas en `06-notificaciones.md` (campana solo del estudiante, «Ningún cron está programado», líneas citadas) y RN-NOT-03 sin la excepción del Centro de ayuda. | Corregidas; RN-NOT-03 dice que el correo de cada consulta es KAN-44. |
| B6 | Baja | Comillas rectas en el aviso del recordatorio; los avisos de la campana copian el texto del correo («Por favor, ingresa a tu panel…»). | Comillas «». Los textos de la campana siguen iguales a los del correo y quedan como provisionales. |
| B7 | Baja | Faltaban pruebas y algunos nombres no llevaban la regla. | Pruebas nuevas: la marca no retrocede, segunda corrida del mismo día y empresa en revisión contra PostgreSQL, más de 5 vacantes en la campana, correos del admin desactivado, enlaces a otro sitio, correos viejos descartados, nombre con HTML. Los nombres llevan su regla. |

## Dudas de la revisión resueltas como propuestas

- **P1 · Empresa en revisión tras sus correcciones:** ve a sus candidatos, pero abrir el expediente no lo marca
  «Vista» (PM, 2026-11-19), así que su contador nunca bajaría. La campana, «Ver todas» y el resumen cuentan solo
  mientras abrirlo lo marque «Vista» (aprobada o en correcciones). Cuando vuelve a poder, lo que siga sin abrir
  aparece y sale en su siguiente resumen.
- **P2 · Más de 5 vacantes:** la campana muestra 5 y una fila «y N vacantes más con postulaciones sin abrir» que lleva
  a «Ver todas», que las lista todas.
- **P3 · Apagar y volver a encender el interruptor:** el primer resumen junta lo que siga sin abrir desde el último.
  Queda documentado en RN-NOT-03; no se cambia.
- **P4 · Cambio de correo por la escuela:** no deja aviso en la campana. La empresa recibe el aviso en su correo
  anterior y el enlace en el nuevo, y tiene que volver a entrar (KAN-38). No se cambia.

## Verificación

- `npx vitest run`: 2838 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 122 en verde. Entre ellas:
  - la campana cuenta una postulación al terminar su gracia y la deja de contar al abrirla; la cancelada nunca;
  - el resumen cuenta cada postulación una vez, solo si hubo, no mueve `updatedAt`, no le llega a la suspendida ni a
    la que está en revisión, y una segunda corrida del mismo día no manda otro;
  - la solicitud avisa a cada admin activo y a ninguno desactivado o sin contraseña; aprobar deja el aviso en la
    campana de la empresa;
  - desactivar a un admin descarta sus correos en cola;
  - suspender mientras una cascada tiene la cuenta de la empresa espera en lugar de cruzarse.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 446 problemas, los mismos que en `develop`.
- `npm run build`: compila.
- **Migración:** probada en una copia de la base con datos de KAN-47; las 25 empresas quedan con la marca en la hora
  de la migración y sin cambiar `updatedAt`.
- **En Chrome**, con el build de producción y una base temporal (antes de la revisión):
  - la empresa ve en su campana «Diseñador gráfico: 3 postulaciones nuevas sin abrir» y «Recepcionista: 1»; no
    cuenta la que sigue en su gracia ni la ya vista;
  - la fila abre los candidatos de esa vacante; al abrir un expediente, el contador baja de 4 a 3;
  - «Ver todas» lleva a `/empresa/notificaciones`, con las postulaciones sin abrir arriba;
  - «Nueva Tienda» envía su solicitud: Laura y Beto (activos) reciben el aviso y el correo en cola; Caro
    (desactivada) y Dani (sin contraseña), no; el aviso abre la revisión de la empresa;
  - el admin aprueba y la empresa ve «¡Tu empresa ha sido verificada!» en su campana;
  - una empresa que abre `/notificaciones` va a `/empresa/inicio`;
  - «En revisión» deja el aviso en la campana del estudiante y no prepara correo;
  - `/admin/notificaciones` lista los avisos del admin.
  - No se pudo achicar la ventana de Chrome: en celular se comprobó en la página que la barra de celular tiene la
    campana junto al menú, no en pantalla.
- La etiqueta del diálogo de decisión se corrigió durante la revisión en Chrome y la fila «y N vacantes más», después
  de la revisión: las dos se comprobaron con pruebas de componente y con el build, no en pantalla.
