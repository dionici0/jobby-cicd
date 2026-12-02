# Correcciones del modulo Empresa

## Fase 0: referencia inicial (2026-10-03)

Inspeccion sobre el worktree, no sobre HEAD. Cambios locales previos conservados:

- `prisma/schema.prisma`: valor MENTORIA en TipoContextoConversacion. No se modifica ni se regenera el cliente.
- `src/actions/perfilEmpresa.ts`: comprobacion de rol en guardarPaso3Empresa.
- `src/actions/vacantes.ts`: campos compartidos, entradas unknown, tipos exportados y autenticacion empresarial.
- `src/app/empresa/(dashboard)/candidatos/[vacanteHashId]/page.tsx`: filtro de canceladas y periodo de gracia sin as any.
- `src/app/empresa/(dashboard)/inicio/page.tsx`: estatus ABIERTA.
- `src/app/empresa/(dashboard)/vacantes/page.tsx`: estados tipados, estatus inicial null y banner oculto durante carga.
- `src/app/layout.tsx` y `src/app/page-components/LandingClient.tsx`: cambios ajenos al alcance, intactos.

### Comprobaciones ejecutadas antes de editar

| Comando | Resultado inicial |
| --- | --- |
| `npm run test` | 26 archivos, 164 pruebas: 163 pasan y 1 falla. El fixture valido de vacanteForm.test.ts omite numPosiciones. |
| `npx tsc --noEmit` | 12 errores, todos en scratch/run_phase5_acceptance_tests.ts: referencias a modelos/campos que no existen en Prisma. |
| `npm run build` | Compilacion Turbopack correcta; falla TypeScript por perfilMentor en el script experimental. |
| `npm run lint` | Primera ejecucion agotada a 120 s; segunda ejecucion: 380 errores y 245 advertencias heredados. |

Build ejecutado con DATABASE_URL reemplazada solo en el proceso por un destino local sin servidor (127.0.0.1:1). No se consulto ni modifico una base de datos. Las pruebas iniciales usan helpers puros o fronteras mockeadas. No se ejecutaron scripts scratch, seeds, migraciones, correos ni despliegues.

### Alcance y hallazgos confirmados

- D-05: editable SIN_ENVIAR, REQUIERE_CAMBIOS y PENDIENTE; bloqueado APROBADA, RECHAZADA y SUSPENDIDA. Paso 2 contradice esta matriz; marketing/medios carecen de guard uniforme.
- requireUser ya verifica activo, deletedAt, verifiedAt y roles, pero sus relaciones estan tipadas como any. Perfil Empresa y layouts omiten parte de estas comprobaciones.
- Decisiones empresariales y seleccion no exigen realmente APROBADA. Se preservara la lectura historica existente hasta decidir su politica.
- Existen version en Postulacion/AsignacionPlaza, TrabajoCierre y OutboxEvento. No se requiere inventar estados ni modificar schema para la investigacion.
- Los escritores concurrentes no comparten aun un protocolo completo. Mocks no demostraran atomicidad; se requiere PostgreSQL aislado para esa aceptacion.
- No hay instancia PostgreSQL aislada verificada. No se conectara a la DATABASE_URL existente para probar concurrencia.

### Reparacion experimental separada

`scratch/` esta ignorado por Git, pero incluido en TypeScript. Su script de fase 5 contiene mentorias/ferias retiradas del modelo y limpieza global de conversaciones. La reparacion local elimina referencias obsoletas, registra omisiones explicitamente, limita fixtures/limpieza y exige un destino de pruebas aislado. No se excluye el archivo de TypeScript ni se restaura el modelo. No se ejecuta la suite de DB.

### Decisiones no asumidas

- PAUSADA/VENCIDA: recepcion frente a evaluacion.
- Cierre definitivo: conclusion y destino de reservas.
- Consulta de CV historicos y confirmacion de reservas tras suspension.
- America/Cancun como zona de negocio y tratamiento de fechas historicas.
- Excepcion de marketing para APROBADA.

Los cambios independientes se verifican por bloques. La matriz D-05 vigente se aplica sin introducir la excepcion de marketing.

## Fase 2: atomicidad (2026-10-04)

### Protocolo y alcance

- `src/lib/postulaciones/transaccion.ts`: transacciones READ COMMITTED con cuenta del actor bloqueada, despues Empresa -> Vacante -> Postulacion -> AsignacionPlaza. Rutas preliminares solo identifican recursos; las autorizaciones y condiciones se releen dentro de la transaccion. La cuenta usa FOR SHARE en decisiones y FOR UPDATE en cascadas.
- Reintentos acotados a tres intentos para P2034 y abortos SQL 40P01/40001. Un conflicto de version/estado es error de negocio y no se reintenta automaticamente. Los callbacks solo tienen efectos de DB.
- `src/actions/postulaciones.ts`: creacion/edicion, cancelacion, reactivacion, primera vista y evaluacion usan estados/versiones condicionados y cuentan filas afectadas. La primera vista y su evento ya son atomicos; su repeticion no duplica el evento. El plazo original de gracia se conserva.
- `src/lib/postulaciones/seleccionarCandidato.ts` y `responderOfertaPlaza.ts`: reserva, confirmacion, declinacion y expiracion oportunista coordinadas bajo los mismos bloqueos. Confirmacion/declinacion avanzan tambien la version de la candidatura. El limite de reserva es exclusivo: expiraAt <= ahora vence; la ocupacion cuenta expiraAt > ahora.
- `src/actions/vacantes.ts`: capacidad y seleccion usan el mismo conteo bloqueado de CONFIRMADA + RESERVADA vigente. Capacidad omitida en edicion conserva el valor actual. Crear, pausar, extender, cerrar y borrar coordinan sus escrituras con el protocolo; Vacante no tiene version, por lo que se condiciona con updatedAt, propietario, estatus y conclusion.
- `src/actions/adminEmpresas.ts`: permisos administrativos y datos actuales dentro de la transaccion; cambios, documentos, historial y notificacion outbox atomicos. El aviso administrativo ahora se entrega por el procesador de outbox existente, no por un envio directo fire-and-forget.
- `src/lib/trabajos/procesarCierreVacante.ts`: lote acotado, candidaturas y progreso del trabajo en una transaccion. Dos workers se serializan; la finalizacion cuenta todos los pendientes para no perder candidatos que cruzan la gracia detras del cursor.
- `src/lib/vacanteEstatus.server.ts`: sincronizacion del vencimiento bajo el mismo orden de bloqueos, manteniendo el dia local vigente.
- Dependencias necesarias: `src/lib/postulaciones/cascadasCuenta.ts`, autosuspension estudiantil, cron cleanup-users (desde KAN-28, trabajo `cuentasProgramadas` de `/api/cron/diaria`) y los borrados de registros no verificados en auth/registro/registroEmpresa. Solo se coordinan las cascadas, se omiten outboxes pendientes relacionados y se repiten predicados de elegibilidad; no cambian los 15 dias ni la politica existente de borrado.

### Pruebas PostgreSQL aisladas

Se utilizo PostgreSQL 18.1 ya instalado, en un cluster nuevo bajo el directorio temporal autorizado. Puerto 55432 y bind exclusivo a 127.0.0.1; el servicio normal en 5432 y la DATABASE_URL normal no se usaron. Se preparo exclusivamente el esquema de la DB temporal mediante db push --skip-generate; no hubo migraciones del proyecto, seeds ni regeneracion del cliente.

Suite: `src/lib/postulaciones/concurrencia.integration.test.ts`. Exige JOBY_TEST_DATABASE_URL, verifica host/puerto/nombre reales antes de escribir y solo limpia IDs/filas de fixtures propios. Sin la variable, omite la suite y no construye un cliente Prisma. Las operaciones de negocio, bloqueos y transacciones son reales; solo autenticacion de peticion, Next/cache y fronteras de correo/red estan simulados. No se prueban consultas contra datos personales.

```powershell
$env:JOBY_TEST_DATABASE_URL = 'postgresql://joby_test@127.0.0.1:55432/joby_test_phase2?schema=public'
npm run test -- src/lib/postulaciones/concurrencia.integration.test.ts
```

La variable se establecio solo en el proceso de verificacion. No se modificaron archivos de entorno. Para reproducir, proporcionar otra DB local dedicada con prefijo joby_test_ y puerto de pruebas no 5432, preparar su esquema y usar su URL explicita. No ejecutar los scripts scratch de aceptacion antiguos: no estan aislados.

La suite cubre ultima plaza, seleccion contra rechazo, confirmacion contra declinacion/vencimiento, primera vista repetida, reduccion de capacidad concurrente, postulaciones simultaneas, gracia original, suspension contra decisiones, cascadas de autosuspension, cierre/borrado concurrentes, workers simultaneos, candidatos diferidos, rollback real por unicidad del outbox y deadlock real recuperable. Los mocks unitarios adicionales cubren CAS fallidos, permisos frescos y que un conflicto empresarial nunca se reintente.

### Limites deliberados

- No se redefinen PAUSADA/VENCIDA/CERRADA como conclusion del proceso ni se revocan reservas por suspension. Se mantiene la confirmacion de ofertas previas mientras se decide esa politica.
- La suspension conserva el comportamiento previo de poner las vacantes en PAUSADA, sin borrar procesoConcluidoAt. Preservar estatus terminales es trabajo pendiente de Fase 3, no una garantia de esta entrega.
- El borrado fisico de vacantes/cuentas conserva su comportamiento previo. La restriccion de borrado con historial pertenece a Fase 3.
- No se agrega cron de expiracion de reservas: se atomiza el escritor oportunista existente. Las reservas vencidas no cuentan en la ocupacion aunque aun no se haya persistido VENCIDA.
- La reclamacion/reintentos de entrega del outbox sigue pendiente de Fase 3; encolar atomicamente no promete entrega externa exactamente una vez.
- No se modifican schema/migraciones ni se agregan restricciones DB globales. Las garantias probadas corresponden a los escritores runtime coordinados; los seeds y scripts SQL operativos no deben ejecutarse concurrentemente contra datos del producto.
- No se cambian zonas horarias, formularios, listados ni marketing. No se ejecutan Fases 3 a 6.

### Verificacion final de Fase 2

| Comprobacion | Resultado ejecutado |
| --- | --- |
| `npm run test` | 47 archivos aprobados: 862 pruebas pasan. La suite DB (21 pruebas) se omite deliberadamente sin URL explicita. |
| Suite PostgreSQL con URL explicita | 21/21 pasan; 21 barreras con espera real de bloqueo observadas en pg_stat_activity. Deadlock real recuperado con un segundo intento y sin escrituras duplicadas. Rollbacks reales verificados por fallo de unicidad del outbox. |
| `npx tsc --noEmit` | Sin errores. |
| `npm run build` | Aprobado, incluidas generacion estatica y optimizacion final. DATABASE_URL apuntada solo en ese proceso a 127.0.0.1:1 para no consultar la DB normal. |
| Lint dirigido del protocolo, acciones principales, workers y pruebas nuevos | Sin errores ni advertencias. |
| Lint dirigido de dependencias de cuentas/registro | 4 errores any y 5 advertencias heredados en regiones fuera del cambio atomico. |
| `npm run lint` global | Sigue fallando: 321 errores y 229 advertencias. No se relajan reglas ni se modifica configuracion. |
| `git diff --check` de los archivos intervenidos en Fase 2 | Sin errores de whitespace. Cambios previos de schema, layout global y landing conservados. |

Una verificacion simultanea con el build provoco timeouts de 5 s en pruebas UI existentes; la repeticion final sin competir con el build aprobo las 862. La nueva prueba de cursor/gracia tambien revelo fragilidad por depender de 300 ms de reloj de pared: se corrigio controlando exclusivamente Date para avanzar el plazo. Sus conexiones, bloqueos y transacciones siguen siendo PostgreSQL real. No se aumentaron timeouts de las pruebas UI ni se editaron esas pruebas.

Advertencias de build conservadas: convencion middleware deprecada y SESSION_SECRET/POSTULAR_INTENT_SECRET ausentes en el entorno local. No se cambian secretos ni configuracion incidentalmente. No es una validacion de configuracion de despliegue.

La instancia temporal se detuvo al finalizar y los fixtures propios se limpiaron. Se conserva el cluster temporal para reproducir sin instalar herramientas; el servicio PostgreSQL normal sigue intacto. No se realizaron commits, pushes ni despliegues.

## Fase 3: bloque independiente (2026-10-05)

Fase iniciada, NO cerrada: las politicas pendientes de evaluacion, cierre y reservas no se convierten en reglas por defecto.

### Cambios implementados

- `src/actions/adminEmpresas.ts`: suspension solo pausa ABIERTA sin conclusion. CERRADA, VENCIDA, PAUSADA y marcas formales quedan intactas. La reactivacion no reabre vacantes. Las transiciones administrativas utilizan la matriz D-05; devolver una APROBADA a correcciones invalida la constancia igual que la accion dedicada.
- `src/actions/vacantes.ts`: conclusion impide edicion incluso con estatus historico inconsistente. Borrado fisico prohibido con cierre/conclusion, cualquier candidatura/reserva/trabajo/publicacion/invitacion/conversacion relacionada o referencias estructuradas conocidas en notificaciones/outbox. Vacantes CERRADA se conservan sin inventar archivado. No se amplian estos guards a la politica global de eliminacion de cuentas.
- `src/components/empresa/DetalleVacanteModal.tsx`: contrato tipado; controles de reapertura/extension y borrado alineados con conclusion e historial conocido por sus props. Los historiales adicionales siguen protegidos en servidor.
- `src/lib/trabajos/procesarCierreVacante.ts`: escaneo acotado y rotacion por updatedAt; Empresa/Vacante SKIP LOCKED permite atender otro trabajo. Jobs inconsistentes se registran como ERROR sin bloquear los validos. Fallos transaccionales dejan diagnostico y progreso protegido para reintentos. Se conserva idempotencia y el recorrido de diferidos por gracia.
- `src/lib/notificaciones/outboxProcessor.ts`: reclamacion atomica SKIP LOCKED, lease con fencing por bloqueadoHasta, renovacion y CAS de confirmacion/fallo/omision. Gracia efectiva aplaza el envio. Notificacion interna y revision se deduplican bajo lock mediante datos.outboxId y se guardan juntas.
- `src/lib/mail.ts`: clave idempotente opcional transmitida al SDK Resend existente. El outbox usa una clave estable derivada de su claveDeduplicacion. No hay red dentro de transacciones.
- `src/app/api/cron/process-outbox/route.ts`: un fallo de cierre no impide intentar la otra cola; errores internos no se exponen en la respuesta. (Desde KAN-28 la reemplaza `/api/cron/diaria`, que conserva ambas garantías.)

### Entrega y limites

Un lease evita doble procesamiento mientras es valido y protege contra actualizaciones de un propietario antiguo. Una peticion externa ya en vuelo no se puede deshacer; la deduplicacion del proveedor tiene una ventana finita. No se promete entrega externa exactamente una vez. Se mantienen cuatro fallos maximos y los aplazamientos existentes de 3/9/27 minutos antes del estado ERROR. No se ejecutaron correos reales ni se verifico la entrega con Resend real.

La prueba PostgreSQL inicialmente forzaba UTC en la conexion. Se quito ese supuesto y se reprodujo un fallo real con TimeZone America/Cancun en el cluster aislado: SQL raw comparaba timestamp sin zona con parametros timestamptz. La consulta ahora convierte explicitamente el parametro al timestamp UTC que persiste Prisma. El caso fallo antes y paso despues; las 29 pruebas pasan sin forzar zona de conexion. No se modifican fechas de calendario, datos historicos ni zona de negocio.

### Verificacion ejecutada

- Suite completa final: 1001 pruebas pasan, 29 DB se omiten sin URL explicita.
- PostgreSQL aislado final: 29/29 pasan, incluidos processors simultaneos, retries, fencing de lease perdido, marker/revision unicos, suspension terminal, historial preservado y trabajos ocupados/inconsistentes. Solo fixtures propios; cluster temporal detenido despues de comprobar.
- `npx tsc --noEmit`: paso. Lint dirigido de todos los archivos de este bloque: limpio.
- `npm run lint`: no aprobado, 316 errores y 229 advertencias heredados restantes.
- `npm run build`: NO aprobado al terminar el bloque. Hubo un build anterior exitoso y una repeticion con prerender de /admin/configuracion consultando la conexion offline. Otra encontro validator.ts con /api/v1 inexistentes, reparados mediante next typegen sin modificar fuentes/configuracion. La ultima compilo, paso TypeScript y genero paginas, pero fallo por _ssgManifest.js faltante en .next. No se mataron procesos ajenos ni se borraron caches/fuentes para ocultarlo.
- Diff de archivos intervenidos revisado; cambios anteriores de schema, layout global y landing conservados. Sin dependencias, schema/migraciones, secretos, commits ni despliegues.

### Decisiones bloqueantes para el siguiente bloque

1. PAUSADA y VENCIDA: solo bloquean nuevas postulaciones o tambien revisar/seleccionar candidaturas existentes (especificar si difieren).
2. Cerrar convocatoria: cierra recepcion o concluye toda la seleccion; alternativamente, separar ambas operaciones.
3. Si se concluye formalmente: reservas vigentes siguen confirmables hasta expiraAt o se bloquea su confirmacion manteniendo plazo e historial.
4. Empresa SUSPENDIDA: estudiante puede o no confirmar una reserva emitida previamente.

Las asignaciones no tienen un estado de revocacion. Una terminacion inmediata de reservas no se representara mediante DECLINADA/VENCIDA por conveniencia; cualquier cambio de modelo exige autorizacion separada. Mensajes de conclusion empresarial, nuevos trabajos de cierre y reglas de confirmacion dependientes de estas decisiones quedan pendientes. No se inician Fases 4 a 6.

## Fase 3: politicas confirmadas e implementacion final

Las cuatro decisiones anteriores fueron contestadas explicitamente por quien solicita la mejora el 2026-10-05: solo bloquear nuevas postulaciones en PAUSADA/VENCIDA; separar las dos operaciones de cierre; conservar las reservas confirmables hasta el plazo original despues de concluir; permitir la confirmacion de ofertas previas durante la suspension. Quedaron documentadas tambien en LINEA_BASE_UX.md. Ya no son propuestas pendientes.

- `cerrarVacanteAction`: solo cerrar recepcion, sin concluir seleccion ni alterar ofertas. Repetirlo no sobrescribe fechas ni marcas formales, tampoco en filas historicas inconsistentes.
- `concluirSeleccionVacanteAction`: empresa aprobada y propietaria, permisos frescos bajo bloqueo, marca CANCELADA_EMPRESA y TrabajoCierre atomicos. Repeticiones conservan causa y fechas y no duplican trabajos. Se revalidan las vistas de vacantes, candidatos, expedientes y seguimiento afectadas.
- El worker resuelve solamente ENVIADA/VISTA/EN_REVISION, despues de su gracia, con mensajes y claves de outbox diferentes para CANCELADA_EMPRESA y CUPO_CUBIERTO. No toca reservas, aceptadas ni confirmadas.
- Las nuevas decisiones y postulaciones se bloquean por procesoConcluidoAt aunque el estatus historico sea inconsistente. CERRADA sin marca formal significa solo recepcion cerrada y permite evaluar existentes; no se reinterpreta automaticamente el historial anterior.
- UI con Cerrar recepcion y Concluir seleccion separados, confirmacion mediante AlertDialog existente y controles retirados al concluir. Candidatos y snapshot verifican permisos y reflejan la conclusion, sin usarla para revocar el acceso historico existente.
- `src/lib/postulaciones/expirarReservas.ts`: expiracion automatica por lotes invocada por el cron autenticado. Comparte la misma escritura transaccional con la expiracion manual; ambas incrementan versiones y guardan auditoria, revision y outbox. Actor de expiracion automatica ADMIN con actorId null y mensaje explicito, no una identidad personal inventada.
- Los tres trabajos del cron se intentan independientemente. Una reserva expirada no cuenta en ocupacion; una confirmada nunca se expira. Las filas inconsistentes se diagnostican/omiten sin cambiar estados historicos para simular reparaciones.

### Cierre de Fase 3 (2026-10-06)

Fase 3 cerrada. Verificacion final ejecutada tras los bordes de conclusion y revalidacion:

- `npm run test`: 54 archivos, 1127 pruebas pasan; 45 DB omitidas sin URL explicita.
- Suite PostgreSQL aislado con URL explicita: 45/45 pasan, con contencion real observada (34 barreras), deadlock recuperado y rollbacks verificados. Solo fixtures propios; correos simulados.
- `npx tsc --noEmit`: sin errores.
- `npm run build`: verde, con las rutas /api/v1 ya presentes en el arbol. DATABASE_URL apuntada solo en ese proceso a 127.0.0.1:1.
- Lint dirigido del bloque Fase 3: 0 errores, 1 advertencia preexistente (`<img>` en snapshot page).
- `npm run lint` global: sigue sin aprobar por deuda heredada fuera del alcance.
- `git diff --check` del bloque: sin errores de whitespace.

Los cambios concurrentes en session.ts y nuevas rutas /api/v1 y /api/vacantes/[id] no fueron hechos ni revertidos por esta fase. No se instalaron dependencias, no se modificaron schema/migraciones ni archivos de entorno, no se alteraron fechas historicas y no se enviaron correos reales. Sin commits, pushes ni despliegues. No se inician Fases 4 a 6.

## Fase 4: validacion (2026-10-06)

Solo formulario, servidor y persistencia de vacantes. Sin cambios de negocio, zona horaria ni estados.

- `src/lib/vacanteFechaLimite.ts`: `esFechaCalendarioReal` verifica round-trip año/mes/día; `2026-02-30` o mes 13 ya no pasan. `esFechaCierreVacanteValida` la exige antes del mínimo de mañana.
- `src/actions/vacantes.ts`: textos con `.trim()` en servidor; items de habilidades/idiomas no vacíos; sueldos enteros, no negativos, con coherencia min<=max; `schemaFechaCierre` compartido por creación, edición y extensión (`extenderVacanteAction` usa `safeParse` con mensajes vacío/inválido diferenciados). Editar solo conserva la fecha original si sigue vigente; una original vencida obliga a fecha nueva.
- `src/lib/vacanteForm.ts`: sueldos distinguen vacío (válido, sin sueldo) de inválido (no dígitos); coherencia min<=max con path en sueldo_max. `parseSueldo` intacto.
- `src/components/empresa/FormularioVacante.tsx`: sueldos con `min={0} step={1}`; `min` de fecha en edición = max(original, mañana).
- La interpretación de día local se conserva; America/Cancun sigue pendiente de decisión. Sin migración de fechas históricas.

Verificación: 1149 pruebas pasan (107 en los 3 archivos del bloque); `tsc` limpio; lint dirigido limpio salvo 3 `any` preexistentes en regiones no tocadas del formulario (Fase 6); `diff --check` limpio. Sin commits ni despliegues. No se inicia Fase 5.

## Fase 5: lecturas (2026-10-06)

Solo lecturas del módulo Empresa; sin cambios de negocio, autorización ni protocolo transaccional.

- `vacantes/page.tsx` es Server Component: auth, `searchParams.tab` validado (`activas` por defecto ante valor inválido), lectura Prisma directa con DTO explícito (`VacanteEmpresaDTO`, sin `updatedAt`) y filtro por estatus en la consulta. La sincronización de vencidas corre con `after()`, fuera del render. Se eliminaron `obtenerVacantesEmpresa` y `getEstatusEmpresaAction` (sin otros consumidores ni tests propios); el alias `VacanteItemConPostulaciones` se conserva apuntando al DTO.
- Nuevo `VacantesClient.tsx`: solo estado UI (IDs seleccionados, modales), tabs por `Link` con `searchParams`, `router.refresh()` tras mutar, props como fuente de verdad. Sin copiar registros a estado y sin fetch en efectos.
- `inicio/page.tsx`: agregado real de postulaciones no canceladas en vez del `0` fijo; `select` mínimos en vacantes y comunicaciones.
- `candidatos/page.tsx`: `select` mínimos (sin perfiles completos) y helper compartido `esCandidaturaVisibleParaEmpresa` con el tipo real no nulo de `editableHasta`.
- Nuevo `error.tsx` del grupo empresa (carga: `loading.tsx` existente; ausencia: estados vacíos; error: reintento).

## Fase 6: limpieza (2026-10-06)

Solo contratos intervenidos en Fases 1-5 y sus dependencias necesarias. Fuera de alcance: `any` de comunidad, chat, CV, registro público y notificaciones (no intervenidos).

- `FormularioVacante`: `vacanteAEditar` tipado con el DTO, sin `as any`.
- `TablaCandidatosClient`: props sin uso eliminadas; nombre solo del snapshot (`"Candidato"` sin identidad guardada, sin sustituir por el perfil actual).
- `TimelineComunicaciones` y página de experiencias: tipos reales, sin `as any`.
- `registro.ts` (`DatosRegistroEstudiante`), `registroEmpresa.ts` y `cuenta.ts`: `catch unknown`, sin mensajes internos de Prisma al cliente y `updateData` con `Prisma.EstudianteUpdateInput`. Hallazgo: el cliente generado no admite `carreraId` directo en updates verificados, así que el cambio de carrera ahora usa `carrera: { connect }` (antes fallaba en producción; los mocks lo ocultaban).
- Nuevo `transicionesPostulacion.ts` compartido por la acción y el modal, que solo ofrece transiciones permitidas.
- Sueldos parciales como `Desde`/`Hasta`; correo de selección alineado con la notificación in-app.
- Retirados comentarios de prototipo e imports sin uso de los archivos tocados.

Verificación final: 1183 pruebas pasan (45 DB omitidas sin URL); PostgreSQL aislado 45/45 con contención real; `tsc` limpio; `npm run build` verde; lint dirigido 0 errores (6 advertencias preexistentes en regiones no tocadas); `diff --check` limpio. Lint global sigue con deuda heredada fuera del módulo. Sin commits, pushes ni despliegues.
