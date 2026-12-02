# Tickets del MVP

Lista de tickets para terminar el MVP, sacada de las reglas aprobadas (`01` a `08`) y de
[`hallazgos.md`](hallazgos.md). Cada ticket encierra una funcionalidad completa, con todas sus reglas y
hallazgos (DEC-077). Se crearon en Jira (proyecto **KAN**) el 2026-10-30, de KAN-26 a KAN-52; el 28 y el
29, el 2026-11-05, como KAN-53 y KAN-54. La clave de cada uno está en la columna **Jira** de su sección y en la de
`hallazgos.md`.

- **Total:** 29 tickets. Los 27 primeros cubren las 84 reglas con trabajo pendiente y los hallazgos que
  ya tienen decisión; el 28 (2026-11-03) junta los pasos en producción de los que ya están en `develop`, y
  el 29 (2026-11-05), tres fallas de pantalla de la prueba visual de ese día.
  Lo que espera una pregunta abierta o se define después está en [Pendientes](#pendientes).
- **Números:** del 1 al 27, el ticket N es KAN-(25 + N); por ejemplo, el 1 es KAN-26 y el 27 es KAN-52. El 28
  es KAN-53 y el 29, KAN-54.
  No indican orden: el orden está en el [reparto](#reparto-por-sección).
- **Sin fechas:** no hay fecha límite ni plan obligatorio (DEC-077).
- **Estado (2026-11-23):** en `develop` están el 1 (MR !15), el 2 (!20), el 3 (!17), el 5 (!16), el 6 (!18),
  el 7 (!21), el 27 (!22 y !23), el 20 (!25, !26 y !27), el 8 (!29), el 9 (!30), el 10 (!31), el 29 (!33),
  el 26 (!34), el 25 (!35), el 15 (!36), el 16 (!37), el 17 (!38), el 21 (!39), el 13 (!40), el 11 (!41), el
  12 (!42), el 14 (!43), el 22 (!44), el 18 (!45), el 19 (!46), el 4 (!47 y !48) y el 23 (!49).
  Están marcados con ✅ en su fila y como Finalizado en Jira. Sus pasos en producción van en el 28 (KAN-53);
  el 29, el 26, el 25, el 15 y el 21 no cambiaron la base ni agregan pasos; el 16 agrega la migración
  `kan41_telefono_estudiante`, el 17, `kan42_cv_una_sola_vez`, el 13, `kan38_cambio_correo`, el 11,
  `kan36_revision_empresa`, el 12, `kan37_suspension_empresa`, el 14, `kan39_perfil_publico`, el 22,
  `kan47_admins_bitacora`, el 18, `kan43_resumen_postulaciones` y el 19, `kan44_consultas_soporte`. El 4 no cambia
  la base; agrega la clave de correo en Vercel. El 23 no cambia la base; pide `INTERRUPTOR_CV_IA=apagado` en Vercel.

## Cómo se escribe un ticket

En lenguaje sencillo y con el contexto necesario, sin exagerar: quien lo toma puede no conocer todo el
sistema. Los tickets 25, 26 y 27 están [redactados completos](#tickets-redactados-completos) como
ejemplo.

```text
Título:  [Sección] Lo que queda resuelto, dicho como lo vería el usuario
Tipo:    Historia (cambia lo que ve el usuario) o Tarea (seguridad, base, limpieza)

Qué queremos:          el resultado, en 1 a 3 líneas
Por qué:               qué falla hoy y a quién afecta
Cómo está hoy:         pasos en la pantalla del estudiante, la empresa o el admin para reproducirlo
Cómo debe quedar:      las reglas en lenguaje sencillo, numeradas
Cómo comprobarlo:      qué debe ver cada lado al probarlo
Dónde está el código:  archivos y líneas aproximadas
Con qué se cruza:      otros tickets y cómo no chocar con ellos
Reglas y hallazgos:    RN-… · DEC-… · HZ-…
Hecho cuando:
  - hay pruebas con el ID de cada regla en su nombre
  - npm run lint y npm run build no dan errores nuevos
  - el estado de las reglas está actualizado en docs/spec en el mismo MR
```

En Jira cada ticket es un ticket normal (Historia o Tarea), sin subtareas. KAN tiene dos tipos llamados
"Tarea"; se usa el de id `10003`.

## Cómo trabajar en paralelo sin chocar

1. **Una sección por persona.** Cada quien sigue el orden de su fila en el reparto. Una fila no se
   reparte entre dos personas, porque sus tickets tocan los mismos archivos.
2. **Cada cambio de `prisma/schema.prisma` va con su migración.** El ticket 1 ya está en `develop`
   (2026-11-03): las migraciones crean la base desde cero (`20261103000000_migracion_base`).
   - **Una vez, al traer `develop`:** alinea tu base local con `npx prisma migrate dev`. Si te pide
     reiniciarla, `npx prisma migrate reset` borra tus datos locales y vuelve a llenarla.
   - **En cada cambio:** `npx prisma migrate dev --name <cambio>` y la migración se sube en el mismo MR,
     como explica el `README.md`. Nunca `db push`.
   - **Dos MR con migración a la vez:** el segundo en fusionarse se actualiza con `develop` y corre
     `npx prisma migrate dev` antes de fusionar, para comprobar que las dos se aplican en orden.
   - Los que cambian la base ya se pueden hacer completos: 27 (tabla de intentos), 10 (quita el
     estatus "inactivo"), 16 (teléfono del estudiante), 17 (guarda el CV una sola vez), 19 (bandeja de
     consultas), 9 (conserva las postulaciones al borrar la cuenta) y 20 (estado de la cuenta y corte de
     sesiones). Probablemente también 21. Ya están en `develop` el 27, el 20, el 9 y el 10; el 8 no cambió la
     base.
3. **Todo correo nuevo usa `sendEmail` de `src/lib/mail.ts`;** nadie llama a Resend directo. Así el
   cambio de proveedor (ticket 4) solo toca `mail.ts` y el envío del código del registro de empresa
   (`src/actions/registroEmpresa.ts:181`), que hoy llama a Resend directo y le toca al 4.
4. **Mientras se desarrolla se sigue con Resend.** Su plan gratis da 100 correos al día, compartidos por
   todos los que prueban con la misma clave. ZeptoMail entra antes de que haya usuarios reales
   (DEC-066).
5. **Fechas:** el ticket 2 deja la forma de calcular en hora de Chetumal; el 15 la usa. El 3 ya dejó lo
   mínimo que necesitaba en `src/lib/fechasChetumal.ts`; el 2 lo amplía en vez de crear otro módulo.
6. **Permisos de la empresa:** el ticket 12 define qué puede hacer una empresa según su estado
   (`permisosEmpresa` en `src/lib/empresas/permisosEmpresa.ts`); «Cerrar vacante» (25) ya lo usa, y crear, editar
   y eliminar vacantes (15) siguen exigiendo empresa aprobada.

## Reparto por sección

| Fila | Empieza con | Sigue con | Después |
|---|---|---|---|
| Base y arquitectura (PM) | 1 ✅, 2 ✅ | 4 ✅, 5 ✅, 3 ✅, 28 (producción) | 18 ✅, 19 ✅, 30 ✅ y, al final, 23 ✅ |
| Cuentas | 6 ✅, 7 ✅ | 27 ✅, 20 ✅, 8 ✅, 9 ✅, 10 ✅, 29 ✅ | 24 |
| Empresa | 13 ✅, 11 ✅ | 12 ✅ | 14 ✅, 22 ✅ |
| Vacante y postulación | 25 ✅, 26 ✅ | 15 ✅, 16 ✅, 17 ✅ | 21 ✅ |

Si son tres personas, la fila de vacante y postulación la toma quien termine primero su primer bloque.

## Los tickets

### Base

| # | Ticket | Reglas y decisiones | Hallazgos | Notas | Jira |
|---|---|---|---|---|---|
| 1 | [Base] Ordenar las migraciones de la base de datos | — | HZ-03 | ✅ En `develop` (MR !15, 2026-11-03). Las migraciones de producción las aplica el PM, a mano; alinear la base de producción va en el 28 | KAN-26 |
| 2 | [Base] Todas las fechas en hora de Chetumal | RN-GEN-04, RN-VAC-04 · DEC-061 | HZ-12 | ✅ En `develop` (MR !20, 2026-11-03): una sola regla de fecha límite y `src/lib/fechasChetumal.ts`; aviso «hora de Chetumal» junto a la fecha límite. Lo usa el 15 | KAN-27 |
| 3 | [Base] Tarea diaria: vencimientos, cierres a 30 días, recordatorios y limpieza | RN-NOT-09, RN-VAC-07, RN-CTA-05 · DEC-006, DEC-031, DEC-052, DEC-061 | HZ-02, HZ-38, HZ-27 (parte) | ✅ En `develop` (MR !17, 2026-11-03): `/api/cron/diaria` con Vercel Cron a las 06:00 UTC (`vercel.json`). Si Joby se muda (P-GEN-06), otro programador llama a la misma ruta. Que corra en producción va en el 28 | KAN-28 |
| 4 | [Base] Correos: que salgan al momento, con ZeptoMail y sin código HTML inseguro | RN-NOT-01 · DEC-052, DEC-066 | HZ-71, HZ-02 (envío al momento), HZ-87, HZ-96 | ✅ En `develop` (MR !47, 2026-11-23): todo correo pasa por `sendEmail`, con una plantilla que escapa los textos y un botón que solo lleva a Joby, y sale por ZeptoMail; mientras Zoho no libere el dominio (DE_150), sale por Resend si solo está `RESEND_API_KEY`. Lo que se guarda en la cola sale justo después de responder (`enviarCorreosAlMomento`) y la tarea diaria reintenta lo que falla. Si el código del registro no sale, no se crea la cuenta. Sin la clave compila; en local los correos se muestran en la terminal. Sin cambios en la base; en el 28, `ZEPTOMAIL_TOKEN`, y `RESEND_API_KEY` se quita solo cuando ZeptoMail ya envíe. El alta de ZeptoMail la hace el PM (DEC-066) | KAN-29 |
| 5 | [Base] Interruptores para el reloj, las suscripciones y el CV con IA, y quitar las páginas de prueba | RN-GEN-01, RN-GEN-02 · DEC-058, DEC-060 | HZ-17, HZ-56, HZ-78 | ✅ En `develop` (MR !16, 2026-11-03). Los tres vienen encendidos (PM, 2026-11-03). El chat no se incluye (P-GEN-05) | KAN-30 |
| 6 | [Seguridad] Claves secretas obligatorias y sin contraseña de admin por defecto | RN-CTA-15 | HZ-05, HZ-19 (contraseña por defecto) | ✅ En `develop` (MR !18, 2026-11-03). Poner las claves en Vercel y cambiar la contraseña por defecto en producción va en el 28. Los permisos de superadmin de HZ-19 van en el 22 | KAN-31 |
| 30 | [Base] Interruptores del chat y la comunidad, apagados hasta definirlos | RN-GEN-01, RN-NOT-11 · DEC-058, P-GEN-05 | HZ-22 (en parte), HZ-70, HZ-74 (dejan de estar a la vista) | ✅ En `develop` (MR !51, 2026-11-24). Decisión del PM (2026-11-24): un interruptor para cada uno, que viene apagado. Apagados, sus menús, botones y páginas desaparecen, sus acciones y APIs se niegan sin tocar la base, no salen correos de chat y los avisos de la comunidad dejan de verse. El panel del estudiante ya no consulta el chat al cargar. Sin cambios en la base | — |
| 28 | [Producción] Poner en producción la base, las claves y la tarea diaria | RN-CTA-15, RN-NOT-09, RN-GEN-01 · DEC-087 | HZ-03, HZ-05, HZ-19 (contraseña en producción), HZ-02 (programar la tarea) | Lo hace el PM con el procedimiento de [`docs/produccion.md`](../produccion.md) (2026-11-29): un `.env.produccion` y los comandos `npm run produccion:revisar` (revisa variables, migraciones y superadmin sin cambiar nada), `produccion:migrar` (`prisma migrate deploy`, solo con `--confirmar <nombre de la base>`) y `produccion:admin` (primer superadmin). Para la presentación (DEC-087): si la base actual tiene tablas sin el historial de Prisma, una base nueva y vacía; las 17 migraciones; un superadmin nuevo con contraseña fuerte (HZ-19); en Vercel las claves de RN-CTA-15, `CRON_SECRET`, `RESEND_API_KEY` (sin `ZEPTOMAIL_TOKEN` hasta que ZeptoMail envíe) y `MINIMAX_API_KEY`, con `INTERRUPTOR_RELOJ` e `INTERRUPTOR_TV` en `apagado` (DEC-088) y los demás interruptores como vienen; y pasar `develop` a `main` con merge commit, sin aplastar. El commit `f502330`, que estaba solo en `main`, ya se integró a `develop` (PM, 2026-11-24). Qué hace cada migración está al final de `docs/produccion.md`. No decide dónde se aloja Joby (P-GEN-06). **Avance (PM, 2026-11-30):** todo lo hecho está fusionado en `develop` y se trabaja ahí, en local. Producción va después: este ticket sigue pendiente completo (base, migraciones, claves, DNS de ZeptoMail en Hostinger y pasar a `main`) | KAN-53 |

### Cuentas

| # | Ticket | Reglas y decisiones | Hallazgos | Notas | Jira |
|---|---|---|---|---|---|
| 7 | [Cuentas] Registro: correo de empresa, validaciones y registros pendientes | RN-CTA-02, RN-CTA-06, RN-CTA-07, RN-EMP-02 · DEC-005, DEC-074 | HZ-01, HZ-07, HZ-10, HZ-14, HZ-20 | ✅ En `develop` (MR !21, 2026-11-03). Dos textos provisionales esperan al PM (ver Detalles por definir). El límite de intentos del código quedó en el 27 (KAN-52) | KAN-32 |
| 8 | [Cuentas] Recuperar la contraseña y volver a la vacante después de entrar | RN-CTA-14, RN-CTA-16 · DEC-008 | HZ-39, HZ-11 (mensaje de recuperación) | ✅ En `develop` (MR !29, 2026-11-05): la vacante guardada dura 24 horas y la guardan los tres botones; al verificar, el estudiante va a completar su perfil y Joby lo regresa a la vacante en cuanto tiene lo necesario (`perfilListoParaPostular`, que el 26 ajusta al mínimo de RN-POS-02). La vacante guardada es de la cuenta que la usa y se borra al cerrar sesión. Pedir el enlace de recuperación responde siempre lo mismo y en el mismo tiempo, en la web y en la app. Desde el 26 (KAN-51), «lo necesario» es el mínimo de RN-POS-02 y la experiencia del perfil cuenta en la barra. Sin cambios en la base | KAN-33 |
| 9 | [Cuentas] Dar de baja al estudiante sin borrar su historial | RN-CTA-12, RN-CTA-19, RN-POS-03 · DEC-009, DEC-080, DEC-081 | HZ-31, HZ-37, HZ-41, HZ-65, HZ-89 | ✅ En `develop` (MR !30, 2026-11-05): la baja cancela lo que estaba en proceso y no borra nada; la empresa sigue viendo lo que ya tenía y recibe un aviso en su campana si el estudiante estaba seleccionado. Tras reactivar no se vuelve a enviar lo cancelado. A los 15 días se borran la cuenta, el perfil, el CV, las fotos y los documentos, y lo demás se conserva como «Estudiante dado de baja» (DEC-080); se borra al terminar el último día que promete el aviso (DEC-081). Su migración `kan34_baja_conserva_historial` se aplica en el 28 | KAN-34 |
| 10 | [Cuentas] Matrícula y estatus académico del estudiante | RN-CTA-20, RN-CTA-21 · DEC-013, DEC-082 | HZ-21 | ✅ En `develop` (MR !31, 2026-11-05): la matrícula se escribe dos veces al registrarse y la escuela la corrige desde la ficha del estudiante, con motivo y registro en la bitácora (`BitacoraAdmin`, que el 22 completa). El estudiante cambia su estatus y su cuatrimestre en Configuración, y un egresado puede volver a Activo. `INACTIVO` ya no existe. Su migración `kan35_matricula_estatus` se aplica en el 28 | KAN-35 |
| 27 | [Cuentas] Iniciar sesión y código de verificación: cada quien por su acceso y con límite de intentos | RN-CTA-04, RN-CTA-06, RN-CTA-08, RN-CTA-09, RN-CTA-18 · DEC-007, DEC-073, DEC-075, DEC-078, DEC-079 | HZ-06, HZ-08, HZ-11, HZ-45, HZ-84, HZ-93, HZ-94, HZ-95, HZ-97 | ✅ En `develop` (MR !22 y !23, 2026-11-04): límite de intentos en la tabla `ContadorIntentos`, 5 intentos del código, reenvíos a las 24 horas y pantalla del código solo para el dueño. Textos provisionales esperan al PM (ver Detalles por definir). Aplicar su migración en producción va en el 28. [Redactado completo](#tickets-redactados-completos) | KAN-52 |

### Empresa

| # | Ticket | Reglas y decisiones | Hallazgos | Notas | Jira |
|---|---|---|---|---|---|
| 11 | [Empresa] Revisión de la empresa: requisitos, cambios de estado y motivos | RN-EMP-03, RN-EMP-04, RN-EMP-05, RN-EMP-10, RN-EMP-13, RN-EMP-18, RN-ADM-03 | HZ-34, HZ-35, HZ-51, HZ-55, HZ-54 (texto de rechazo) | ✅ En `develop` (MR !41, 2026-11-19): la ficha y la lista solo muestran los botones que acepta el servidor; aprobar exige el perfil completo y la CSF validada; en revisión la empresa no edita ni cambia su correo; la discrepancia de la CSF regresa a correcciones con motivo; levantar una suspensión vuelve al estado de origen y reabrir un rechazo, a correcciones. Toca `src/actions/adminEmpresas.ts`, igual que el 12 y el 22. Agrega la migración `kan36_revision_empresa` (se aplica en el 28) | KAN-36 |
| 12 | [Empresa] Qué puede hacer una empresa según su estado y qué ven sus candidatos | RN-EMP-01, RN-EMP-07, RN-EMP-08, RN-EMP-09, RN-EMP-17, RN-EMP-19, RN-POS-06, RN-ADM-04 · DEC-084 | HZ-27 (parte), HZ-28, HZ-29, HZ-47, HZ-50, HZ-54 (textos de suspensión), HZ-60 (parte: la empresa suspendida en comunidad) | ✅ En `develop` (MR !42, 2026-11-19): una sola revisión de permisos según el estado; en correcciones la empresa ve a sus candidatos, los marca «En revisión», los rechaza y cierra la vacante, pero no selecciona, y sus vacantes se pausan; la suspendida no ve candidatos, expedientes ni CV ni comenta, y a los 30 días de Chetumal la tarea diaria cierra sus vacantes y responde a sus candidatos; el estudiante ve un aviso neutro en cada postulación en proceso. Define la revisión de permisos que usan el 15 y el 25 (`permisosEmpresa`). Solo se rechaza a una empresa que nunca fue aprobada (DEC-084). Agrega la migración `kan37_suspension_empresa` (se aplica en el 28) | KAN-37 |
| 13 | [Empresa] Editar el perfil de una empresa aprobada, su correo y su constancia fiscal | RN-EMP-11, RN-EMP-12, RN-EMP-16 · DEC-017, DEC-021 | HZ-52, HZ-53 | ✅ En `develop` (MR !40, 2026-11-18): la empresa aprobada edita su perfil público sin volver a revisión; la empresa cambia su correo con contraseña y código, y el admin, con motivo (en los dos casos la contraseña anterior deja de servir y llega un enlace para crearla); el admin cambia el nombre comercial; las descargas y revisiones de la CSF quedan en la bitácora y la CSF sin enviar se borra a los 30 días. Agrega la migración `kan38_cambio_correo` (se aplica en el 28). Los historiales de la CSF y de los cambios de correo y nombre comercial van en la bitácora (`BitacoraAdmin`) | KAN-38 |
| 14 | [Público] Qué se muestra en público: perfiles de estudiantes y empresas, y la portada | RN-EMP-14, RN-GEN-03 · DEC-059, DEC-069, DEC-072, DEC-085 | HZ-30, HZ-46, HZ-48, HZ-49, HZ-63, HZ-75, HZ-76 (HZ-82 salió: la portada se arregla después, PM 2026-11-19) | ✅ En `develop` (MR !43, 2026-11-21). El perfil de una empresa no aprobada dice «Esta empresa no está disponible por ahora» (vista previa para ella y los admins) y no escribe en la base; `/p` sin matrícula, con enlace firmado y el CV solo con «Compartir mi CV»; testimonios apagados con un interruptor (DEC-085). Agrega la migración `kan39_perfil_publico` (se aplica en el 28) | KAN-39 |

### Vacante y postulación

| # | Ticket | Reglas y decisiones | Hallazgos | Notas | Jira |
|---|---|---|---|---|---|
| 25 | [Vacante] Cerrar una vacante le da respuesta a todos sus candidatos | RN-VAC-06, RN-POS-10 · DEC-033, DEC-053, DEC-067 | HZ-27 (parte) | ✅ En `develop` (MR !35, 2026-11-06). [Redactado completo](#tickets-redactados-completos). «Cerrar vacante» responde a todos los pendientes en la misma transacción, también a los que siguen en su gracia. Sin cambios en la base; textos provisionales en Detalles por definir. Solo cierra una empresa aprobada hasta el 12 | KAN-50 |
| 26 | [Postulación] Para postular solo se pide lo necesario | RN-POS-01, RN-POS-02, RN-POS-16 · DEC-039, DEC-044 | HZ-09, HZ-40, HZ-85, HZ-54 (texto de "Acerca de"), HZ-102 | ✅ En `develop` (MR !34, 2026-11-05). [Redactado completo](#tickets-redactados-completos). Incluye HZ-102, porque contar la experiencia del perfil en la barra lo haría más frecuente. Sin cambios en la base; textos provisionales en Detalles por definir | KAN-51 |
| 15 | [Vacante] Crear, editar y eliminar vacantes con sus límites | RN-VAC-01, RN-VAC-02, RN-VAC-03, RN-VAC-08, RN-VAC-09, RN-VAC-11 | HZ-42, HZ-88 | ✅ En `develop` (MR !36, 2026-11-09): fecha de mañana a 90 días, condiciones fijas con postulantes, solo empresa aprobada y «Eliminar» solo cuando se puede; `noindex` en `/vacantes` y `/tv`. Sin cambios en la base; textos provisionales en Detalles por definir. Los permisos de los demás estados de la empresa son del 12 | KAN-40 |
| 16 | [Postulación] Seleccionar a un candidato: sin reservas, sin chat y sin experiencias automáticas | RN-POS-08, RN-POS-09, RN-POS-11, RN-POS-13, RN-POS-15, RN-VAC-10 (retirada: su código se deja de usar, DEC-024) · DEC-024, DEC-037, DEC-065 | HZ-13, HZ-23, HZ-33, HZ-59, HZ-61, HZ-64, HZ-79, HZ-54 (correo con "EN_REVISION"), HZ-90 | ✅ En `develop` (MR !37, 2026-11-09): «Seleccionada» es el final dentro de Joby, sin reservas, chat ni experiencias automáticas; mensaje opcional con texto predeterminado en «En revisión» y al rechazar; la empresa ve el correo y el teléfono del seleccionado. Las plazas se dejan de usar, sin borrar su código (DEC-024). Su migración `kan41_telefono_estudiante` se aplica en el 28; textos provisionales en Detalles por definir. Solo una empresa aprobada ve el contacto hasta el 12 | KAN-41 |
| 17 | [Postulación] Lo que ve cada lado de una postulación | RN-POS-05, RN-POS-12, RN-POS-14 · DEC-042, DEC-083 | HZ-04, HZ-15, HZ-16, HZ-58, HZ-62, HZ-67, HZ-81, HZ-103 | ✅ En `develop` (MR !38, 2026-11-15): el CV se guarda una sola vez y se abre por una dirección que revisa permisos; «Mis postulaciones» y «Candidatos» mandan solo lo que muestran; «Todas» deja fuera lo terminado hace más de 30 días, con conteos que coinciden; la tarjeta distingue «Mensaje de la empresa» de «Aviso de Joby»; el Magic Resume se valida como PDF. Su migración `kan42_cv_una_sola_vez` se aplica en el 28, junto con el despliegue; textos provisionales en Detalles por definir. HZ-66 pasó al 29 | KAN-42 |
| 21 | [Escuela] Ver todas las vacantes y retirar una | RN-ADM-06, RN-VAC-12 · DEC-046 | HZ-44 (vacantes) | ✅ En `develop` (MR !39, 2026-11-17): el panel lista todas las vacantes con filtros por empresa y estado, y retira cualquiera sin concluir con un motivo obligatorio; sus candidatos pendientes reciben «No seleccionada» como «Aviso de Joby» y la empresa, un aviso y un correo con el motivo. Reutiliza el cierre del 25; el motivo y el admin van en la bitácora (`BitacoraAdmin`): no cambia la base | KAN-46 |
| 29 | [Postulación] El registro no se envía solo, la vacante muestra el estado real de la postulación y el modal de estadía se puede enviar | RN-POS-03, RN-POS-04, RN-CTA-07 · DEC-038 | HZ-66, HZ-100, HZ-101 | ✅ En `develop` (MR !33, 2026-11-05). Sin cambios en la base. Dos textos provisionales esperan al PM (ver Detalles por definir) | KAN-54 |

### Avisos

| # | Ticket | Reglas y decisiones | Hallazgos | Notas | Jira |
|---|---|---|---|---|---|
| 18 | [Avisos] Campana para la empresa y el admin, y qué avisos van por correo | RN-NOT-02, RN-NOT-03, RN-NOT-04, RN-NOT-05, RN-NOT-07, RN-NOT-08, RN-EMP-06, RN-ADM-08 · DEC-053, DEC-055, DEC-057, DEC-068 | HZ-72, HZ-73, HZ-112 | ✅ En `develop` (MR !45, 2026-11-23): la empresa y el admin tienen campana y página «Ver todas»; la de la empresa cuenta sus postulaciones sin abrir por vacante; la tarea diaria manda el resumen de postulaciones nuevas (sin IA, solo si hubo, con `INTERRUPTOR_RESUMEN_POSTULACIONES`) en lugar del correo por postulación; cada cambio de la cuenta de la empresa le deja aviso; cada solicitud avisa por correo y campana a los admins activos; «En revisión» y la acreditación ya no mandan correo; el registro sin interruptores de alertas. Los correos salen de la cola hasta KAN-29. Agrega la migración `kan43_resumen_postulaciones` (se aplica en el 28) | KAN-43 |
| 19 | [Avisos] Centro de ayuda: las consultas llegan a una bandeja del admin | RN-NOT-10 · DEC-056 | HZ-68 | ✅ En `develop` (MR !46, 2026-11-23): la sección «Consultas» del panel guarda cada consulta, con «Pendientes» y «Atendidas» (el archivo: no se borra nada), «Responder por correo», «Marcar como atendida» y «Regresar a pendientes», que quedan en la bitácora; cada consulta avisa en la campana a los admins activos y, las primeras 20 del día, por correo; límite de 3 por correo en 24 horas y 10 por conexión por hora en `ContadorIntentos`. Los correos salen de la cola hasta KAN-29. Agrega la migración `kan44_consultas_soporte` (se aplica en el 28) | KAN-44 |

### Escuela

| # | Ticket | Reglas y decisiones | Hallazgos | Notas | Jira |
|---|---|---|---|---|---|
| 20 | [Escuela] Desactivar cuentas y cerrar sus sesiones | RN-CTA-10, RN-CTA-11, RN-CTA-17, RN-ADM-05, RN-ADM-09, RN-GEN-05 · DEC-014, DEC-045 | HZ-32, HZ-44 (estudiantes) | ✅ En `develop` (MR !25 y !26, 2026-11-05): estado de la cuenta en una sola columna (DEC-014), corte de sesiones al desactivar o al cambiar la contraseña, desactivar y reactivar con sus cierres y correos, la sección Estudiantes del panel, y una cuenta desactivada o dada de baja no se muestra en ninguna pantalla (RN-GEN-05; también cierra HZ-99). La forma de cortar sesiones que usa el 8 ya existe. Su migración `kan45_estado_cuenta` se aplica en el 28. Dudas para el PM en Detalles por definir | KAN-45 |
| 22 | [Escuela] Admins, superadmin y registro de acciones de los admins | RN-ADM-02, RN-ADM-07, RN-ADM-10 · DEC-045, DEC-048, DEC-050, DEC-051 | HZ-18, HZ-19 (permisos de superadmin), HZ-36, HZ-57, HZ-111 | ✅ En `develop` (MR !44, 2026-11-22). «Personal y Config» solo para el superadmin, que crea admins con un enlace de 24 horas para crear su contraseña y los desactiva; la bitácora guarda toda acción con el nombre del admin en la fecha, el envío de la solicitud y lo automático como «Sistema» (sin pantalla propia: lo de una empresa, en su ficha); fecha de envío y días de espera en «Pendientes»; la lista de empresas se pagina y tiene «Sin enviar»; el admin ya no abre expedientes. Agrega la migración `kan47_admins_bitacora` (se aplica en el 28) | KAN-47 |

### Al final y app

| # | Ticket | Reglas y decisiones | Hallazgos | Notas | Jira |
|---|---|---|---|---|---|
| 23 | [CV con IA] Corregir el CV con IA para poder encenderlo | RN-GEN-02 (límite de uso) · DEC-060 | HZ-77 | ✅ En `develop` (MR !49, 2026-11-23): límite de 3 análisis de CV al mes y 4 mensajes al asistente al día, atómico y con tokens guardados; solo estudiantes; importar reemplaza con un aviso claro sin dejar secciones vacías; sin `cv-optimize`. El aviso de privacidad queda pendiente: en producción va apagado (`INTERRUPTOR_CV_IA=apagado`, en el 28) | KAN-48 |
| 24 | [App móvil] La app solo para estudiantes y lista para compilar | DEC-058, DEC-064, DEC-095 | HZ-25, HZ-92, HZ-135 | Va después del 27, porque toca el mismo login. El commit `f502330` que estaba solo en `main` (`GET`/`PATCH /api/v1/perfil` y los datos académicos al entrar) ya está en `develop`, adaptado al esquema actual (PM, 2026-11-24). 🟠 **Avance (lote 11, 2026-12-01, DEC-095):** la app ya deja ver vacantes y postularse, y tiene «Mis postulaciones» con la gracia de 5 minutos; abre en Vacantes y la barra queda fija (HZ-135). Falta lo del ticket: `/api/v1` solo para estudiantes (HZ-25), las fechas de las APIs (HZ-92) y compilar el APK contra la dirección definitiva | KAN-49 |

## Tickets redactados completos

### 25 · [Vacante] Cerrar una vacante le da respuesta a todos sus candidatos
**Tipo:** Historia

**Qué queremos**
Cuando una empresa cierra una vacante, todos los estudiantes que seguían esperando reciben su respuesta
en ese momento: su postulación pasa a "No seleccionada", con un mensaje, un aviso en la campana y un
correo.

**Por qué**
Hoy la empresa tiene dos botones parecidos y ninguno les responde a los candidatos:
- **"Cerrar recepción"** cierra la vacante, pero los candidatos se quedan esperando para siempre, y no
  se puede deshacer.
- **"Concluir selección"** deja la respuesta a una tarea automática que no está programada, así que
  tampoco llega.

El estudiante ve su postulación "en proceso" aunque la vacante ya terminó.

**Cómo está hoy (para reproducirlo)**
1. Como estudiante: Vacantes → abre una vacante abierta → Postular. Espera 5 minutos, que es el tiempo
   en que todavía puede cancelar.
2. Como la empresa dueña: menú Mis Vacantes → abre esa vacante. Verás "Pausar", "Cerrar recepción" y
   "Concluir selección".
3. Presiona "Concluir selección" y confirma.
4. Como estudiante: Mis postulaciones → la postulación sigue igual, sin respuesta.

**Cómo debe quedar**
1. La empresa ve solo dos acciones: "Pausar" (igual que hoy) y "Cerrar vacante". "Cerrar recepción"
   desaparece.
2. Antes de cerrar, una confirmación explica que es definitivo y que los candidatos pendientes
   recibirán "No seleccionada".
3. Al confirmar, todo pasa en una sola operación: la vacante queda Cerrada y cada postulación Enviada,
   Vista o En revisión pasa a "No seleccionada". Si algo falla, no cambia nada.
4. Las postulaciones que siguen en sus 5 minutos también pasan a "No seleccionada" en ese momento.
5. Cada estudiante afectado ve en su postulación el mensaje «La empresa dio por concluido el proceso de
   selección. Tu candidatura no fue seleccionada.». También recibe un aviso en la campana y un correo.
6. Las postulaciones que ya estaban Seleccionadas o No seleccionadas no cambian.
7. Puede cerrar una empresa aprobada, o una en correcciones que ya había estado aprobada. Una en
   revisión o suspendida, no.

El texto del mensaje es el que Joby usa hoy; el spec no lo fija y el PM puede cambiarlo.

**Cómo comprobarlo**
1. Prepara una vacante con cuatro candidatos: uno Enviada, uno En revisión, uno Seleccionada y uno que
   se acaba de postular (dentro de sus 5 minutos).
2. Como empresa: Mis Vacantes → la vacante → Cerrar vacante → confirmar.
3. Como cada estudiante, en Mis postulaciones:
   - los tres pendientes dicen "No seleccionada" y muestran el mensaje;
   - el seleccionado sigue en "Seleccionada";
   - cada uno tiene el aviso en la campana y el correo.
4. Como empresa: la vacante aparece Cerrada y ya no existe "Cerrar recepción".
5. La vacante ya no aparece en el catálogo.

**Dónde está el código**
- Botones y confirmación: `src/components/empresa/DetalleVacanteModal.tsx` (líneas 470-495,
  aproximadamente).
- Acciones actuales: `cerrarVacanteAction` y `concluirSeleccionVacanteAction` en
  `src/actions/vacantes.ts` (líneas 373-442, aproximadamente).
- La lógica que hoy da la respuesta más tarde está en `src/lib/trabajos/procesarCierreVacante.ts`; se
  puede reutilizar para hacerlo al momento.

**Con qué se cruza**
- **16 · Seleccionar a un candidato:** ese ticket quita las plazas y las reservas; aquí no se tocan.
- **12 · Qué puede hacer una empresa según su estado:** define quién puede cerrar. Si todavía no está
  listo, deja la revisión de hoy (solo empresa aprobada) y avísalo en el MR.
- **4 · Correos con ZeptoMail:** el correo usa `sendEmail`, con el proveedor que haya en ese momento.
- **21 · La escuela retira una vacante:** reutiliza este cierre.

**Reglas y hallazgos:** RN-VAC-06, RN-POS-10 · DEC-033, DEC-053, DEC-067 · HZ-27 (parte)

**Hecho cuando:**
- hay pruebas con "RN-VAC-06" y "RN-POS-10" en su nombre;
- `npm run lint` y `npm run build` no dan errores nuevos;
- RN-VAC-06 está marcada ✅ en `docs/spec/03-vacante.md`.

### 26 · [Postulación] Para postular solo se pide lo necesario
**Tipo:** Historia

**Qué queremos**
Que un estudiante pueda postular si su perfil tiene lo básico: estado y municipio, biografía, al menos
una habilidad y un CV. La foto y la experiencia dejan de ser obligatorias.

**Por qué**
- Hoy se exige el perfil al 100 %, que incluye foto y experiencia o un proyecto. Muchos estudiantes
  buscan su primer trabajo y no tienen experiencia, así que no pueden postular.
- Hay dos errores más. La experiencia que se agrega en el perfil no cuenta para ese 100 %. Y quien llegó
  al 100 % una vez puede postular siempre, aunque después borre su CV.
- Se bloquea a los estudiantes con estatus académico "inactivo", aunque lo acordado es no bloquear por
  estatus.

**Cómo está hoy (para reproducirlo)**
1. Registra un estudiante y llena ubicación, biografía, una habilidad y un CV, sin foto ni experiencia.
2. Ve a Vacantes → abre una → Postular.
3. Aparece "Tu perfil debe estar completo al 100%. Te falta: …", y en la lista vienen la foto y la
   experiencia.

**Cómo debe quedar**
1. Al postular, Joby revisa el perfil tal como está en ese momento: estado y municipio, biografía, al
   menos una habilidad y un CV. Nada más.
2. Si falta algo, el aviso dice solo lo que falta. Por ejemplo: "Para postular te falta: biografía y
   CV."
3. Ya no importa si alguna vez llegó al 100 %: si borró su CV, no puede postular hasta subir otro.
4. El estatus académico no bloquea: cualquier estudiante verificado puede postular.
5. La barra de avance del perfil se queda como está y sigue sugiriendo foto y experiencia. Pero la
   experiencia agregada en el perfil sí debe contar en ella.
6. En vacantes de estadía hay un aviso sobre los trámites en Vinculación, con una casilla
   "Entiendo que…". Esa casilla la debe revisar también el servidor, y el aviso debe aparecer también al
   editar la postulación.
7. Todo esto aplica igual desde la app.
8. La lista de requisitos queda en un solo lugar del código, para poder cambiarla después sin buscarla
   en varios archivos.
9. El texto de "Acerca de" que dice que solo los alumnos de los últimos cuatrimestres postulan se
   corrige.
10. El aviso "Perfil Incompleto" que sale al presionar Postular muestra los mismos requisitos que revisa el
    servidor. Hoy pide "Foto de perfil actualizada" y "Al menos una Experiencia Laboral o Proyecto".

**Cómo comprobarlo**
1. Un estudiante sin foto ni experiencia, pero con lo básico, postula sin problema.
2. Borra su CV e intenta postular: el aviso dice "te falta: CV" y nada más.
3. Un estudiante con estatus "inactivo" puede postular.
4. En una vacante de estadía, si no marca la casilla, la postulación no se guarda, ni desde la web ni
   desde la app.
5. Al agregar una experiencia en el perfil, la barra de avance sube.

**Dónde está el código**
- La revisión de requisitos está repetida en dos lugares de `src/actions/postulaciones.ts` (líneas 40-50
  y 140-150, aproximadamente).
- El cálculo del avance: `calcularProgresoEstudiante` en `src/lib/perfilEstudiante.ts`.
- Postular y aviso de estadía: `src/components/ModalPostulacion.tsx`.
- Editar la postulación: `src/app/(dashboard)/mis-postulaciones/PostulacionCard.tsx`.
- App: `src/app/api/v1/postulaciones/route.ts`.
- Texto de "Acerca de": `src/app/acerca-de/AcercaDeClient.tsx:160`.
- Aviso "Perfil Incompleto": `src/components/ProfileWarningModal.tsx` (lista de requisitos en las líneas 38-61),
  que abre `src/components/PostularButton.tsx`.

**Con qué se cruza**
- **10 · Matrícula y estatus académico:** ese ticket elimina el estatus "inactivo"; aquí solo se quita
  el bloqueo.
- **9 · Dar de baja al estudiante:** ahí se corrige que, después de darse de baja, pueda volver a
  postular a la misma vacante.

**Reglas y hallazgos:** RN-POS-01, RN-POS-02, RN-POS-16 · DEC-039, DEC-044 · HZ-09, HZ-40, HZ-85,
HZ-54 (parte)

**Hecho cuando:**
- hay pruebas con el ID de cada regla en su nombre;
- `npm run lint` y `npm run build` no dan errores nuevos;
- las reglas están marcadas ✅ en `docs/spec/04-postulacion.md`.

### 27 · [Cuentas] Iniciar sesión y código de verificación: cada quien por su acceso y con límite de intentos
**Tipo:** Tarea (seguridad)

**Qué queremos**
Que entrar a Joby sea seguro:
- cada rol entra por su propio acceso;
- los intentos fallidos tienen límite, al iniciar sesión y al escribir el código de verificación;
- los errores no revelan qué correos están registrados;
- al entrar, Joby solo lleva a páginas propias;
- la pantalla del código de verificación solo la usa el dueño del registro.

**Por qué**
Hoy hay seis huecos:
- El error revela si un correo está registrado y con qué rol, aunque la contraseña sea inventada.
- No hay límite de intentos al iniciar sesión, así que se pueden probar contraseñas sin fin.
- El código de verificación de 6 dígitos tampoco tiene límite: alguien podría adivinarlo y saltarse la
  verificación del correo. Además, iniciar sesión con un código vencido reinicia la espera para pedir
  otro.
- Si alguien altera el formulario, cualquier rol puede entrar por cualquier acceso.
- Un enlace de inicio de sesión preparado puede mandar al usuario a un sitio falso justo después de
  entrar.
- La pantalla del código se abre con solo saber el correo, sin contraseña. Desde ahí cualquiera puede
  gastar los reenvíos de otra persona y dejarla sin código. Además, dos acciones de esa pantalla
  revelan si un correo es de empresa o tiene un registro pendiente.

**Cómo está hoy (para reproducirlo)**
1. Ve a `/login`, pestaña Empresa. Escribe el correo de un estudiante y una contraseña inventada.
   Aparece "Este correo no está registrado como empresa. ¿Intentaste iniciar sesión como estudiante?",
   lo que confirma que el correo existe.
2. Intenta 50 veces con una contraseña incorrecta: nunca se bloquea.
3. Regístrate y, en la pantalla del código, escribe un código incorrecto muchas veces: el código nunca
   deja de servir.
4. Abre `/login?redirect=https://google.com` y entra con datos correctos: te manda fuera de Joby.
5. Regístrate y no escribas el código. En otro navegador abre `/verificar-correo?email=` con ese
   correo: aparece su pantalla del código sin pedir contraseña, y "Reenviar código" gasta sus reenvíos.

**Cómo debe quedar**
1. Primero se revisa la contraseña. Si el correo no existe o la contraseña es incorrecta, el mensaje
   siempre es "Credenciales incorrectas."
2. Solo con la contraseña correcta, si eligió la pestaña equivocada, se muestra el aviso de hoy
   ("¿Intentaste iniciar sesión como estudiante?"). En el acceso de admin, el aviso es "Este correo no
   tiene permisos de administrador."
3. Estudiante y empresa entran por `/login`, según su pestaña; el admin, por `/admin/login`. Si llega un
   tipo de acceso desconocido, se rechaza.
4. Límite de intentos al iniciar sesión, en dos niveles:
   - **Misma cuenta, misma conexión:** 10 intentos fallidos en 15 minutos obligan a esperar 15 minutos
     para volver a intentar esa cuenta desde ahí.
   - **Misma cuenta, cualquier conexión:** 30 intentos fallidos en 1 hora bloquean la cuenta por 1
     hora, y el dueño recibe un correo: "alguien intentó entrar; si no fuiste tú, cambia tu
     contraseña". Restablecer la contraseña quita el bloqueo.
   - **Nunca se bloquea una conexión completa:** en el campus muchos alumnos comparten la misma red.
5. El código de verificación deja de servir después de 5 intentos fallidos y hay que pedir uno nuevo,
   con la espera de reenvío de siempre. Iniciar sesión con un código vencido ya no reinicia esa espera.
   Después del cuarto reenvío hay que esperar 24 horas; pasado ese tiempo, la espera vuelve a empezar
   desde 1 minuto (DEC-078).
6. Los contadores se guardan en la base de datos. El limitador que ya existe guarda todo en la memoria
   del servidor y no funciona bien en Vercel.
7. Después de entrar, solo se redirige a páginas de Joby (direcciones que empiezan con "/"). Cualquier
   otra dirección lleva al inicio de su rol. Lo mismo en la pantalla del código de verificación.
8. "Reactivar cuenta" tampoco revela si un correo existe.
9. A la pantalla del código solo llega quien demuestra que el registro es suyo:
   - desde el navegador donde se registró o inició sesión;
   - o iniciando sesión con su contraseña.

   Con solo el correo, Joby pide iniciar sesión. Lo mismo vale para reenviar el código. Volver a
   registrarse con el correo de un registro pendiente lleva a su pantalla del código solo con la misma
   contraseña; si no, dice que el correo ya está registrado.

   El botón del correo lleva a iniciar sesión; en el navegador donde se registró, entra directo a la
   pantalla del código. Así nadie verifica un registro con solo tener el correo: hacen falta el código y
   la contraseña a la vez. Todos los correos con el código dicen «Si no fuiste tú, ignora este correo.»
   (DEC-079, HZ-97).
10. Ninguna acción de esa pantalla revela el rol de un correo ni si tiene un registro pendiente.
11. Todo aplica igual en la app.

**Cómo comprobarlo**
1. Repite los pasos de "Cómo está hoy":
   - el paso 1 debe decir "Credenciales incorrectas.";
   - en el paso 2, al intento 11 pide esperar;
   - en el paso 3, al quinto código incorrecto pide uno nuevo;
   - en el paso 4, te deja dentro de Joby;
   - en el paso 5, Joby pide iniciar sesión y no se gasta ningún reenvío.
2. Con la contraseña correcta en la pestaña equivocada, sí aparece el aviso.
3. Tras 30 intentos fallidos a la misma cuenta, se bloquea y llega el correo al dueño. Después de
   restablecer la contraseña, puede entrar.

**Dónde está el código**
- `src/actions/auth.ts`: `loginAction` (los mensajes están en las líneas 28-42; el reinicio de la espera
  con un código vencido, en las 64-74), `verificarOTPAction` (línea 135) y `reactivarCuentaAction`
  (línea 306).
- Pantalla del código: `reenviarOTPAction`, `establecerCookieRegistroPendienteAction` y
  `prepararModificacionCorreoAction` (`src/actions/auth.ts`); la cookie que pone cualquier `?email=`,
  en `src/middleware.ts`; volver a registrarse con un correo pendiente, en
  `src/actions/_registroPendiente.ts` y `verificarCorreoDisponibleRegistro` (`src/actions/registro.ts`).
- Pantallas: `src/app/login/page.tsx` (la redirección está en las líneas 53-83),
  `src/app/admin/login/page.tsx` y `src/app/verificar-correo/OTPClient.tsx` (línea 157).
- App: `src/app/api/v1/auth/login/route.ts`, `src/app/api/v1/auth/verify-otp/route.ts` y
  `src/app/api/v1/auth/verify-otp/reenviar/route.ts`.
- Los contadores necesitan una tabla nueva en la base de datos.

**Con qué se cruza**
- **1 · Ordenar las migraciones:** la tabla nueva se agrega después de ese ticket.
- **4 · Correos con ZeptoMail:** el correo al dueño usa `sendEmail`.
- **7 · Registro:** ahí se envía el código; aquí solo se limitan sus intentos.
- **8 · Recuperar la contraseña:** ahí se corrige el mensaje de recuperación.
- **19 · Centro de ayuda:** puede usar estos mismos contadores para limitar envíos.
- **20 · Desactivar cuentas y cerrar sus sesiones:** ahí se hace que una sesión se pueda cortar; aquí no
  se toca la sesión.
- **24 · App móvil:** ahí se limita la app a estudiantes.

**Reglas y hallazgos:** RN-CTA-04, RN-CTA-06, RN-CTA-08, RN-CTA-09, RN-CTA-18 · DEC-007, DEC-073,
DEC-075 · HZ-06, HZ-08, HZ-11, HZ-45, HZ-84, HZ-93, HZ-94, HZ-95, HZ-97 · DEC-078, DEC-079

**Hecho cuando:**
- hay pruebas con el ID de cada regla en su nombre;
- `npm run lint` y `npm run build` no dan errores nuevos;
- las reglas están marcadas ✅ en `docs/spec/01-cuentas.md`.

## Detalles por definir

Al redactar los tickets aparecieron detalles que el spec no fija. No bloquean empezar: quien tome el
ticket los confirma con el PM antes de esa parte, y la respuesta se anota en el spec.

| # | Qué falta definir |
|---|---|
| 2 | Ya en `develop` (KAN-27); el PM confirma: el aviso «Recibe postulaciones hasta el 10 de noviembre, 23:59 (hora de Chetumal)» va sin año y solo en el formulario de la empresa, en «Extender convocatoria» y en el detalle de la vacante (el catálogo sigue con «Cierra 10 nov 2026»). ¿El mensaje de reserva de plaza agrega la hora y «(hora de Chetumal)» (HZ-90)? |
| 3 | Ya en `develop`; el PM confirma lo que se resolvió al implementarlo (KAN-28): "sin respuesta" son las postulaciones Enviada, Vista y En revisión (RN-VAC-07); los candidatos de una vacante cerrada con "Cerrar recepción" no reciben respuesta automática hasta el 25; si la tarea no corre un día, solo sale el recordatorio más reciente (15 o 27), no los dos; el cierre a los 30 días lo firma Joby como `ADMIN` sin usuario, como el vencimiento de reservas. |
| 4 | ¿A dónde van las respuestas a los correos? ¿Qué nombre de remitente? ¿Qué pasa con Resend mientras Zoho valida la cuenta? ¿Qué pasa si el código del registro no sale? **Respuestas (PM, 2026-11-23):** las respuestas se pierden (`no-reply@`, sin buzón); remitente «Joby» en todos; Resend «no importa, nada de esto está en producción real», así que se quita como pedía el ticket (después, como Zoho bloqueó el dominio, se dejó de respaldo mientras ZeptoMail no esté listo, DEC-066); si el código no sale, no se crea la cuenta, ni de estudiante ni de empresa. **Provisionales (KAN-29):** el título «Verifica tu cuenta de empresa» y el correo a los admins «La empresa «Nombre» envió su solicitud de verificación. Revísala en el panel de administración de Joby.». **Propuestas:** el código en un recuadro con una nota debajo (vencimiento y «Si no fuiste tú»), versión en texto plano, sin rastreo de aperturas ni clics y el remitente configurable con `CORREO_REMITENTE` |
| 5 | Si la variable del CV con IA no está definida, ¿queda encendido, como hoy, o apagado? ¿Se borra `opencode.json`? (Configura una herramienta del equipo; `skills-lock.json` no se borra.) **Respuesta (PM, 2026-11-03):** encendido, como hoy; también el reloj y las suscripciones vienen encendidos y se congelan poniendo su variable en apagado (DEC-058 y DEC-060, precisiones del 2026-11-03). `opencode.json` no se borra. |
| 6 | ¿Las claves obligatorias también se exigen con `npm run dev` y con `npm run build` sin `.env`? ¿Cómo se crea el primer superadmin sin contraseña por defecto? **Respuesta (PM, 2026-11-03):** se exigen siempre; solo las pruebas usan valores ficticios. El primer superadmin se crea con `npx tsx --env-file=.env src/scripts/seed-admin.ts`, que exige `ADMIN_EMAIL` y `ADMIN_PASSWORD` y no muestra la contraseña. |
| 7 | Mensaje cuando la matrícula o el RFC pertenecen a un registro pendiente con el código vigente. ¿"Modificar correo" puede borrar el registro anterior si lo hace el mismo navegador que lo creó (DEC-074)? **Avance (KAN-32, 2026-11-03):** se usa un texto provisional: «Esta matrícula tiene un registro pendiente de verificación. Si es tuya, termínalo con el código que enviamos al correo de ese registro, o vuelve a intentarlo en unos minutos.» (y el mismo para el RFC: «Este RFC…», «Si es de tu empresa…»). «Modificar correo» no borra el registro anterior, como dice el ticket; la pregunta sigue abierta. También por confirmar: que un `otpExpiresAt` vacío libere la matrícula o el RFC, y el cuatrimestre de 1 a 11. |
| 8 | ¿Cuánto dura la vacante guardada para volver a ella (hoy, 45 minutos)? ¿Qué responde Joby si el correo de recuperación no se puede enviar? **Respuesta (PM, 2026-11-05):** la vacante guardada dura 24 horas. Si el correo no sale, se responde lo mismo de siempre: «Si el correo está registrado, recibirás un enlace de recuperación. Si no te llega en unos minutos, revisa tu carpeta de spam o vuelve a intentarlo.», y la falla queda en el registro del servidor. **Provisionales (KAN-33):** el aviso del perfil («Completa tu perfil para postularte a «…»». «… Te falta: …. Cuando tu perfil tenga lo necesario, te llevamos de regreso a la vacante.»; con el perfil listo, «Tienes pendiente tu postulación a «…»» e «Ir a la vacante») y el aviso al regresar («Tu perfil ya tiene lo necesario. Te llevamos a la vacante para que envíes tu postulación.»). |
| 9 | Texto del aviso a la empresa cuando un seleccionado se da de baja. Qué pasa al borrado con chats, mensajes y publicaciones de comunidad. Durante los 15 días, ¿la empresa ve el CV y la copia del perfil? ¿Ve las postulaciones canceladas por la baja? **Respuesta (PM, 2026-11-05):** al borrar la cuenta se conserva todo sin su nombre, como «Estudiante dado de baja»: conversaciones y mensajes, publicaciones y comentarios, y los reportes que hizo o le hicieron; se borran la cuenta, el perfil, el CV, las fotos y sus documentos (DEC-080). La cuenta se borra al terminar el último día que promete el aviso (DEC-081, HZ-89). **Resuelto al implementarlo (KAN-34):** durante los 15 días, la empresa ve al estudiante como «Usuario no disponible», sin CV ni copia del perfil (RN-GEN-05), y sí ve las canceladas por la baja que ya tenía, con «El estudiante se dio de baja». **Provisionales (KAN-34):** el aviso a la empresa es el mismo de la desactivación («La persona que seleccionaste para «…» ya no está disponible en Joby.»); también los textos de «Suspender cuenta» en Configuración, el aviso al iniciar sesión («Tienes hasta el … para reactivarla; después se borra definitivamente. Tus postulaciones canceladas seguirán canceladas.»), los correos de baja y de reactivación, y la respuesta al intentar reenviar una postulación cancelada con la cuenta («Esta postulación se canceló cuando se cerró tu cuenta y ya no se puede volver a enviar.»). **Para el PM:** (1) las postulaciones que canceló la escuela al desactivar una cuenta (KAN-45) siguen ocultas para la empresa; ¿se muestran igual que las de la baja? (2) Al borrar la cuenta, sus testimonios se borran, como antes, y los reportes sobre ellos se conservan; ¿los testimonios también se conservan sin autor? (3) Los avisos que ya recibieron otros usuarios con su nombre (por ejemplo, «Ana Pérez declinó la oferta») se quedan como están; es el punto 8 de la fila 20. **Resuelto al revisarlo (KAN-34):** la plaza liberada se avisa solo en la campana y sin el nombre («La persona que tenía su plaza confirmada en «…» ya no está disponible en Joby, así que quedó liberada.»), como el aviso del seleccionado. |
| 10 | ¿Cómo se confirma la matrícula al registrarse? ¿Un egresado puede volver a Activo? **Respuesta (PM, 2026-11-05):** se escribe dos veces, sin pegar, y un egresado sí puede volver a Activo (DEC-082). **Provisionales (KAN-35):** «Las matrículas no coinciden. Revísala bien: después solo la escuela puede cambiarla.» y «Revísala bien: después solo la escuela puede cambiarla.» en el registro; el correo al estudiante cuando la escuela corrige su matrícula («Corregimos tu matrícula», con la nueva y sin el motivo), y en la ficha, «Esa matrícula ya la usa otra cuenta.», «Esa matrícula la tiene un registro sin verificar. Se libera cuando venza su código o a los 7 días.» y «La cuenta está dada de baja y se borrará al terminar su plazo: no se puede corregir su matrícula.». **Para el PM:** (1) la escuela puede corregir la matrícula de un registro sin verificar, por ejemplo para liberar una matrícula usurpada; ¿se deja así? (2) Si la matrícula que se quiere poner la tiene un registro sin verificar con el código ya vencido, hoy se espera a que se libere; ¿se libera al momento, como en el registro (DEC-074)? |
| 11 | Al pedir cambios a una empresa aprobada, ¿se exige siempre una CSF nueva? Si una empresa en correcciones subió una CSF sin enviarla y la suspenden, ¿se borra? Textos nuevos del rechazo y de la suspensión. **Respuesta (PM, 2026-11-19):** otra CSF solo si el admin marca «Pedir también una constancia fiscal nueva» (si no, la validada se conserva; si la empresa cambia RFC o razón social, se le pide de todos modos); la CSF subida y sin revisar se borra al suspender. **Provisionales (KAN-36):** el modal «Rechazar solicitud» («…La empresa verá el motivo en su panel y no podrá reenviarla. Si después cambia la situación, la escuela puede reabrirla con «Reabrir solicitud».») y su aviso «Empresa rechazada. La escuela puede reabrirla después con «Reabrir solicitud».»; el modal de suspensión («Sus vacantes abiertas se pausan y dejan de recibir postulaciones. La empresa verá el motivo en su panel. Al levantar la suspensión volverá a «…».»); «Levantar la suspensión» y «Reabrir la solicitud», con el estado al que vuelve; la casilla «Pedir también una constancia fiscal nueva»; «Registrar discrepancia» y «Registrar y regresar a correcciones»; «Para aprobar falta:» y «Todavía no envía su solicitud. Para sacarla de Joby, usa «Sanciones».» y los demás textos de «Dictaminar» sin nada que dictaminar (`SIN_DICTAMEN`»; los correos y asuntos del historial de rechazo («Tu solicitud no fue aprobada»), suspensión («Tu cuenta fue suspendida»), discrepancia («Tu constancia fiscal no coincide»), cambios a una aprobada y reactivación («Tu cuenta vuelve a estar activa», «Termina tus correcciones», «Puedes corregir tu solicitud»); en el panel de la empresa, «Mientras la revisamos no puedes editar tu perfil…», «Tu solicitud está en revisión: no puedes editar tu perfil hasta que la escuela responda…» y «La escuela levantó la suspensión de tu cuenta» (30 días); y la respuesta «¿Qué necesito para validar mi empresa en Joby?» del Centro de ayuda. **Respuesta (PM, 2026-11-19, revisión de KAN-36):** mientras la solicitud está en revisión, la empresa no cambia su correo; «Cuenta» le dice «Mientras tu solicitud está en revisión no puedes cambiar el correo. Si lo necesitas, pídeselo a Vinculación de la UT Chetumal.» (provisional) y el admin lo cambia desde la ficha. **Provisionales (DEC-091, 2026-11-29):** la tarjeta «Sanciones» («Para aclarar una queja, suspende; para sacarla de Joby, desactiva su cuenta.», la línea de «Suspender · temporal» y la de «Desactivar cuenta · definitivo», «Con la cuenta desactivada no se suspende ni se levanta la suspensión: primero reactiva la cuenta.»), la tarjeta «Cuentas Desactivadas» del panel («Ya no entran; sus vacantes se cerraron») y el «!» («Le falta: …»). |
| 12 | Tras un rechazo, ¿la empresa sigue viendo a sus candidatos y sus CV? ¿Sus vacantes pausadas pasan a Cerradas? En correcciones, ¿abrir un expediente lo marca "Vista"? **Respuesta (PM, 2026-11-19):** el rechazo es solo para la solicitud de registro: a una empresa que ya fue aprobada se la suspende o se la desactiva (DEC-084), así que una rechazada no tiene candidatos ni vacantes. En correcciones, abrir el expediente sí marca «Vista», igual que una aprobada; en revisión, no. El mensaje neutro al cerrar las postulaciones a los 30 días de suspensión es el de la desactivación, y ese día también se cierran sus vacantes (precisión de DEC-026). **Provisionales (KAN-37):** los errores por estado («Tu cuenta está suspendida: mientras tanto no puedes ver ni responder a tus candidatos.», «Mientras la escuela revisa tu solicitud solo puedes consultar a tus candidatos.», «Mientras corriges tu información puedes marcar «En revisión», rechazar o cerrar la vacante, pero no seleccionar. Podrás hacerlo cuando la escuela apruebe tu cuenta.» y «Tu cuenta está suspendida: mientras tanto no puedes comentar ni dar «me gusta».»); la nota del modal de decisión en correcciones; los avisos de «Mis Vacantes» por estado; el panel de la suspendida («Tu cuenta está suspendida», qué implica y el día del cierre) y el de la rechazada con «Ir al Centro de ayuda»; «No puedes ver a tus candidatos»; los correos de suspender y de pedir cambios; los modales del admin (suspender, pedir cambios, levantar la suspensión) y su nota de por qué no hay «Rechazar»; el error al rechazar a una que ya fue aprobada, y «Sin candidatos y con vacantes pausadas» en el Dashboard. Los avisos al estudiante son los del spec (RN-EMP-17). |
| 13 | Vigencia e intentos del código para cambiar el correo. Cuando el admin cambia el correo de una empresa: verificación, autorización y contraseña. Cómo pide una empresa aprobada cambiar sus datos de verificación. ¿El historial de la CSF va en una tabla propia o en la bitácora del 22? **Respuesta (PM, 2026-11-18):** el código, igual que el del registro (6 dígitos, 15 minutos, 5 intentos y la misma espera para pedir otro); cuando lo cambia el admin, escribe un motivo y marca que confirmó con la empresa por otro medio, la contraseña anterior deja de servir y al correo nuevo le llega un enlace para crearla; el nombre, los apellidos y el cargo del responsable se escriben en el mismo formulario del cambio de correo (ya llenos con los actuales); para cambiar razón social, RFC, estado o municipio, «comunícate con Vinculación de la UT Chetumal» y el admin usa «Pedir cambios». El historial de la CSF va en la bitácora, como dice DEC-050. **Respuesta (PM, 2026-11-18, revisión de KAN-38):** cuando la propia empresa cambia su correo, también se hace como el admin: la contraseña anterior deja de servir, se cierran todas las sesiones y al correo nuevo le llega el enlace para crear la contraseña. **Provisionales (KAN-38):** en el perfil de la aprobada, «Editar perfil» y «Tu empresa está verificada: los cambios en tu perfil público no vuelven a revisión.»; los avisos de solo lectura del Paso 1 («Tu empresa ya está verificada. Para cambiar la razón social, el RFC, el estado o el municipio, comunícate con Vinculación de la UT Chetumal.») y del Paso 2 («…Si cambió la persona responsable de la cuenta, cambia el correo en «Cuenta»…»); «Siempre debe quedar al menos una foto: sube la nueva antes de quitar la última.»; los errores «Tu empresa está verificada: la descripción no puede quedar vacía.», «…puedes cambiar el logo, pero no quitarlo.» y «…debe quedar al menos una foto. Sube la nueva antes de quitar la última.»; «Edición no disponible» y «Tu perfil no se puede editar en el estado actual de tu empresa. Si tienes dudas, comunícate con Vinculación de la UT Chetumal.»; en Inicio, «Puedes completarlos en Editar perfil; tu empresa sigue verificada.»; junto a la CSF, «Si no envías tu solicitud a revisión en 30 días, borramos la constancia y tendrás que subirla de nuevo.»; la página «Cuenta» y sus pasos («Te enviaremos un código de 6 dígitos al correo nuevo…», «Declaro que estoy autorizado(a) por la empresa para gestionar su cuenta y sus vacantes en Joby.», «Al confirmar, se cierran todas las sesiones de la cuenta, también esta, y la contraseña actual deja de servir. Te enviaremos a … un enlace para crear la nueva y avisaremos a ….», y, al llegar a iniciar sesión, «Tu correo cambió. Para entrar, crea tu contraseña con el enlace que enviamos a tu correo nuevo.» o, si el enlace no salió, «…Usa «¿Olvidaste tu contraseña?» con tu correo nuevo.»); el correo con el código («Tu código para cambiar el correo - Joby»); el aviso al correo anterior («Cambió el correo de tu cuenta - Joby», sin el correo nuevo); en el panel, los diálogos «Cambiar el correo de la cuenta» (con «Confirmé con la empresa, por un medio distinto de este correo, que esta persona está autorizada para gestionar su cuenta.») y «Cambiar el nombre comercial»; el correo «Crea tu contraseña de Joby» (con «Confirmaste este correo…» o «La UT Chetumal registró este correo…», según quién hizo el cambio); el aviso «Cambió el nombre comercial de tu empresa - Joby», con el motivo; y los títulos de «Historial de la cuenta». **Para el PM:** el enlace para crear la contraseña dura 15 minutos, como el de recuperación (si vence, la persona usa «¿Olvidaste tu contraseña?»); ¿basta? La empresa ve el motivo del cambio de nombre comercial en su correo; ¿está bien? Los avisos al correo anterior y del nombre comercial van por la cola: salen en la siguiente corrida diaria hasta que el 4 (KAN-29) haga que la cola salga al momento. **Provisionales (DEC-092, 2026-11-30):** el correo y aviso «Corregimos datos de tu empresa» (cada dato corregido y el motivo), «Ubicación y contacto» en la ficha con «Confirmé con la empresa, por otro medio, que esta persona está autorizada para gestionar sus vacantes.», «Última constancia validada · Subida el … · validada el …», «Editó su perfil hace N días · Ver cambios» en la lista, «Los cambios a tu perfil público quedan registrados para la escuela.» en el editor, y el párrafo «Revisión fiscal» del aviso de privacidad, que revisa Vinculación. |
| 14 | Ocultar los enlaces internos a empresas no aprobadas (muro, tarjetas de logro; DEC-027). HZ-49 solo se mitiga mientras `decodeId` acepte números. **Respuestas (PM, 2026-11-19 y 2026-11-20):** lo público del estudiante lo decide solo «Compartir mi Perfil»; «Visibilidad Pública en Internet» sobra y se quita de Configuración (precisión de DEC-059). Los testimonios se apagan con `INTERRUPTOR_TESTIMONIOS`, que viene apagado aunque la variable no exista (DEC-085). La portada no se toca en este ticket: sus cifras fijas se quitan después (HZ-82). Los enlaces internos a empresas no aprobadas ya se ocultan desde KAN-45. **Propuesta del implementador, en espera del PM (KAN-39):** el PM pidió que las empresas sí puedan ver al estudiante y que el enlace sea para el público en general; quedó así: en el perfil de una empresa solo se listan experiencias confirmadas; la comunidad de Joby (un estudiante o un admin activos, o una empresa aprobada y activa) ve todas las que se compartieron en el muro y los demás, también una empresa recién registrada, solo las de quien activó «Compartir mi Perfil»; `/p` sigue abriendo solo si el estudiante lo activó, para todos. **Para el PM (revisión de KAN-39):** (1) ¿«la comunidad de Joby» es como quedó? (2) Con HZ-107, `/p` nombra a la empresa de Joby también en experiencias que la empresa no ha confirmado o rechazó; ¿se muestran solo las confirmadas, o todas con su estado? (3) El enlace de `/p` siempre es el mismo: si se filtra, el estudiante apaga su perfil, pero al encenderlo el enlace viejo vuelve a servir; ¿se agrega «Generar enlace nuevo»? **Provisionales (KAN-39):** la página «Esta empresa no está disponible por ahora» («Mientras tanto, puedes explorar las vacantes de otras empresas en Joby.», «Ver vacantes»); los avisos de la vista previa («Vista previa: tu perfil todavía no es público. Solo tú y la escuela pueden verlo hasta que tu cuenta esté aprobada.» y «Vista previa de la escuela: este perfil no es público porque la empresa no está aprobada o su cuenta no está activa.»); en `/p`, «Perfil compartido por el estudiante», «Currículum en PDF», «Compartido por el estudiante» y «Ver CV»; en «Compartir mi Perfil», la descripción («Crea un enlace o código QR para compartir tu perfil con quien quieras, sin que tenga que iniciar sesión. No muestra tu matrícula ni tus datos de contacto, salvo los que vengan en tu CV si decides compartirlo.»), «Mi CV en PDF», «Quien tenga tu enlace podrá abrirlo», la nota al compartir el CV («Tu CV puede incluir tu correo u otros datos de contacto: quien tenga tu enlace podrá verlos.»), «Escanea para ver mi perfil» y «Tu perfil ahora es público: cualquiera con tu enlace puede verlo.». |
| 15 | Texto del error para una fecha fuera de "mañana a 90 días". ¿`/tv` también lleva `noindex`? **Respuesta (PM, 2026-11-09):** `/tv` también lleva `noindex`, y al editar se puede acortar la fecha límite (HZ-88). **Provisionales (KAN-40):** «La fecha de cierre debe estar entre mañana y 90 días», «De mañana a 90 días (hasta el …).», el aviso con postulantes «Esta vacante ya tiene N postulantes. Para respetar las condiciones con las que se postularon, no puedes cambiar el sueldo, la modalidad, la ubicación, el horario ni el tipo de contrato. Si necesitas cambiarlas, cierra esta vacante y publica otra.», «Bloqueado: ya hay postulantes.», el rechazo del servidor «Esta vacante ya tiene postulantes: no puedes cambiar sueldo, modalidad, ubicación, horario ni tipo de contrato. Si necesitas cambiarlos, cierra la vacante y publica otra.» «Solo las empresas verificadas pueden publicar \| reactivar \| extender \| editar \| eliminar \| cerrar vacantes.», que reemplaza a los «Acceso Denegado: …», y, al reactivar una postulación cuya vacante cambió de condiciones, «La empresa cambió las condiciones de la vacante después de que cancelaste. Para enviarla de nuevo, vuelve a postularte desde la vacante y revisa las condiciones nuevas.» |
| 16 | Dónde va el campo de teléfono del estudiante en su perfil y qué formato acepta. Título del aviso de selección en la campana. **Respuesta (PM, 2026-11-09):** en el paso 1 de «Editar perfil», sección «Contacto»; formato abierto (alumnos de Belice): un `+` opcional y de 7 a 15 dígitos; el título queda provisional. **Provisionales (KAN-41):** título «Una empresa quiere continuar contigo»; «Candidato seleccionado. En su expediente ya ves su correo y, si lo registró, su teléfono.»; «Candidatura actualizada: …»; «Si no escribes nada, Joby le enviará: «…».»; «(obligatorio)» y «(opcional)» del modal de decisión; «Solo lo verá una empresa que te seleccione, junto con tu correo.»; «Escribe un teléfono válido: de 7 a 15 dígitos; puedes empezar con + y usar espacios, guiones o paréntesis.»; «No registró teléfono»; «Seleccionaste a este candidato: contáctalo para seguir el proceso fuera de Joby.»; y los paneles de experiencias: «Registra tu estadía o empleo en tu experiencia y pide a la empresa que la confirme.» (estudiante) y «Cuando un estudiante registre una estadía o un empleo en tu empresa y te pida confirmarlo, aparecerá aquí.» (empresa). El contacto lo ve solo una empresa aprobada hasta el 12. Pregunta nueva: HZ-103 (correo en el CV que genera Joby) |
| 17 | Etiqueta de los mensajes de Joby en la tarjeta. ¿Se borran los CV que ya nadie usa? (El texto del botón para una postulación cancelada pasó al 29.) **Respuesta (PM, 2026-11-12):** «Mensaje de la empresa» solo cuando la empresa escribió; los textos automáticos, también el predeterminado, son «Aviso de Joby»; lo del propio estudiante y el «Vista» no se muestran (DEC-083). El archivo de CV que ya nada usa se borra (precisión de DEC-042). HZ-103: se acepta que la empresa vea el CV completo desde que el estudiante postula, con los datos que traiga (precisión de DEC-037). **Provisionales (KAN-42):** la segunda frase del aviso del modal de postular, «Tu CV lo ve desde que te postulas, con los datos que incluya.»; «Todas» cuando todo terminó hace más de 30 días, «No tienes postulaciones recientes» y «Las que terminaron hace más de 30 días siguen en «No seleccionadas» y «Canceladas».»; y el error del Magic Resume cuando el archivo no es válido, «El archivo generado no es un PDF válido.» (si el validador no da un motivo más preciso). |
| 18 | En la campana de la empresa, ¿"no ha visto" es "sigue en Enviada" o "no vista en la campana"? En el resumen diario, ¿"nueva" es la que terminó sus 5 minutos desde la corrida anterior? ¿Los correos de experiencias se quitan o se quedan (DEC-058)? ¿Un admin desactivado sigue recibiendo correos? **Respuestas (PM, 2026-11-22):** «no ha visto» es que sigue en «Enviada»: baja al abrir cada expediente, con una fila por vacante (precisión de DEC-068); el resumen diario se queda, sin IA, con las postulaciones que terminaron su gracia desde el resumen anterior y siguen sin abrir, solo si hubo, y con su interruptor `INTERRUPTOR_RESUMEN_POSTULACIONES` encendido (precisión de DEC-053); la acreditación de experiencias se queda, pero sus dos correos se quitan y sus avisos van solo a la campana; los avisos de las solicitudes llegan solo a los admins activos (precisión de DEC-055). **Propuestas del implementador, en espera del PM (KAN-43):** la campana de la empresa tiene también los avisos que le llegan por correo (recordatorios de candidatos sin respuesta y cambio de su nombre comercial); una empresa o un admin que abre `/notificaciones` va a su panel; la campana y el resumen solo cuentan mientras abrir el expediente lo marque «Vista», así que a una empresa en revisión tras sus correcciones no se le cuentan hasta que vuelve a poder (revisión); la campana muestra hasta 5 vacantes y dice cuántas más hay, y «Ver todas» las lista todas (revisión). **Provisionales (KAN-43):** «Te avisaremos aquí cuando haya algo nuevo.» y «Tus avisos nuevos aparecerán aquí.» (campana y lista vacías); «N postulaciones nuevas sin abrir», «Postulaciones sin abrir» y «y N vacantes más con postulaciones sin abrir»; el aviso a los admins «Solicitud de empresa por revisar» con ««Empresa» envió su solicitud de verificación.» o «… reenvió su solicitud de verificación con sus correcciones.»; su correo «Solicitud por revisar: Empresa» (el nombre solo en el asunto, HZ-71), «Una empresa espera tu revisión», «Una empresa envió su solicitud de verificación. Revísala en el panel de administración de Joby.» y «Revisar solicitud»; el resumen «Tienes N postulaciones nuevas en Joby», «Postulaciones nuevas», «Recibiste N postulaciones nuevas que todavía no abres: …», «y N vacantes más», «Entra a Joby para revisarlas.» y «Ver mis vacantes»; el aviso del recordatorio «Candidatos sin respuesta» con «… Si no les respondes, el <fecha> Joby cerrará esas postulaciones como «No seleccionada».»; en la decisión de la empresa, «(Visible en su portal)» para «En revisión» y «(Visible en su portal y por correo)» para seleccionar y rechazar. |
| 19 | Límite de envíos del Centro de ayuda: cuántos, en qué periodo, por correo o por conexión, y qué mensaje se muestra (DEC-066). ¿Marcar una consulta como atendida va a la bitácora del 22? **Respuestas (PM, 2026-11-23):** 3 consultas por correo en 24 horas y 10 por conexión por hora; al llegar al límite, el formulario dice cuánto falta. Solo las primeras 20 consultas del día (de Chetumal) mandan correo a los admins; las demás llegan a la bandeja y a la campana, para no gastar la cuota de los códigos de registro. Marcar como atendida va a la bitácora y la consulta dice quién y cuándo. No se borra nada: «Atendidas» es el archivo, una atendida se puede regresar a «Pendientes» y cuánto tiempo se conservan se decide con Vinculación (precisión de DEC-056). **Propuestas del implementador, en espera del PM (KAN-44):** un campo oculto en el formulario que, si llega lleno (lo llenan los bots), responde como enviado sin guardar ni contar; sin correo de confirmación a quien escribió, porque cualquiera podría mandar correos de Joby a direcciones ajenas; los avisos y correos van solo a los admins activos, como las solicitudes; «Pendientes» va de la más antigua a la más reciente; el correo de una consulta que un admin ya atendió antes de que saliera la cola no se manda (revisión). **Para el PM (revisión de KAN-44):** el límite cuenta consultas guardadas, con una ventana de 24 horas que empieza en la primera (como el login); no hay tope de consultas guardadas por día: si llega spam desde muchas redes, llena la bandeja y la campana, pero no gasta correos; ¿hace falta un tope o un captcha más adelante? **Provisionales (KAN-44):** «Ya recibimos 3 consultas de este correo. Podrás enviar otra en N horas.» y «Se enviaron muchas consultas desde esta conexión. Podrás enviar otra en N minutos.»; el aviso «Consulta nueva en el Centro de ayuda» con ««Nombre» (Estudiante o egresado) escribió al Centro de ayuda.»; el correo «Consulta nueva en el Centro de ayuda de Joby», «Llegó una consulta nueva», «Alguien escribió al Centro de ayuda de Joby (perfil: …). Revísala en el panel de administración y respóndele por correo.» y «Ver consulta»; la sección «Consultas» («Las preguntas que llegan desde el Centro de ayuda. Responde desde tu correo y márcalas como atendidas.», «Pendientes (N)», «Atendidas (N)», «No hay consultas pendientes.», «Todavía no hay consultas atendidas.», «Recibida el …», «Atendida por … el …», «Responder por correo» con el asunto «Tu consulta en Joby», «Marcar como atendida», «Regresar a pendientes», «Consulta marcada como atendida.», «La consulta regresó a pendientes.», «Esta consulta ya estaba marcada como atendida.» y «Esta consulta ya está en pendientes.»); en el Dashboard, «Consultas Pendientes» y «Preguntas del Centro de ayuda sin atender». |
| 20 | **Respuesta (PM, 2026-11-04):** al entrar o con la sesión cortada: «Tu cuenta está desactivada. Si crees que es un error, comunícate con Vinculación de la UT Chetumal.», sin mostrar el motivo. Candidatos de una empresa desactivada: «Esta vacante se cerró y tu postulación ya no continuará. Gracias por tu interés; sigue explorando otras vacantes en Joby.» (desactivar es lo definitivo; la suspensión temporal tiene su propio aviso, DEC-026). Correo al desactivar y al reactivar, sin el motivo. En comunidad, sus publicaciones se ocultan y sus comentarios en publicaciones de otros quedan como "Usuario no disponible". **Provisionales (KAN-45):** el texto de los dos correos, el aviso a la empresa de un seleccionado («La persona que seleccionaste para «…» ya no está disponible en Joby.») y «Tu sesión se cerró. Si cambiaste tu contraseña, entra con la nueva.». También es provisional «Esta cuenta ya no está disponible.», la respuesta al intentar seguir, conectar, invitar, escribir o comentar a una cuenta oculta (RN-GEN-05). **Para el PM (RN-GEN-05):** (1) los testimonios de un estudiante oculto se ocultan, también si eran anónimos, y salen de los promedios de la empresa; (2) una empresa suspendida o con cambios pedidos todavía comenta y escribe en sus conversaciones; los demás la ven como "Usuario no disponible", no le pueden contestar y no reciben correo de esos mensajes: ¿se le impide participar?; (3) la empresa ya no ve en el chat, ni descarga, los documentos de un estudiante oculto, ni abre la evidencia de sus experiencias; (4) los recordatorios de acreditación a una empresa oculta siguen saliendo, porque si se bloquean el estudiante pierde la acreditación automática; (5) la empresa todavía puede otorgar o rechazar la insignia pendiente de un estudiante oculto, que ve como "Usuario no disponible"; (6) las invitaciones de chat enviadas a un estudiante oculto desaparecen de la lista de la empresa; (7) ¿reactivar a quien había pedido su baja la devuelve a la baja? Hoy queda activa; (8) las notificaciones, los mensajes automáticos del chat y las publicaciones de logro guardan nombres en su texto: ¿se reescriben al ocultar la cuenta? Hoy solo se enmascara quién generó la notificación, y ya no se puede presumir un logro con una empresa oculta. |
| 21 | ¿Desde qué estados se puede retirar una vacante (abierta, pausada, vencida)? **Respuesta (PM, 2026-11-17):** cualquiera que no esté concluida: Abierta, Pausada, Vencida y la cerrada con el antiguo «Cerrar recepción» (precisión de DEC-046). **Provisionales (KAN-46):** la confirmación «Retirar vacante» («…Es definitivo: la vacante queda cerrada y la empresa no puede reabrirla.», «Sus N candidatos que esperan respuesta recibirán «No seleccionada», también los que se postularon hace menos de 5 minutos, con el mensaje «…», un aviso y un correo.», «Los candidatos que la empresa ya seleccionó no cambian.», «La empresa recibe un correo con el motivo y lo ve en el detalle de la vacante.», «Motivo (obligatorio, lo verá la empresa)»); el aviso «Vacante retirada. N candidatos recibieron «No seleccionada».»; el error «Esta vacante ya está concluida y no se puede retirar.»; la campana y el correo del estudiante («La vacante ya no está disponible», «La vacante "…" ya no está disponible y tu postulación no continuará. Te invitamos a seguir postulando.»); el aviso a la empresa («La escuela retiró tu vacante», con el motivo, y en el correo «Si tienes dudas, comunícate con Vinculación de la UT Chetumal.»); en el detalle de la vacante, «La escuela retiró esta vacante: ya no recibe postulaciones ni se puede reabrir.» y «Motivo: …»; y en el panel, «Las que ven hoy los estudiantes en el catálogo», «Visibles en el catálogo» y «Retirada por la escuela». El mensaje al estudiante es el del spec, con punto final. **Para el PM (revisión de KAN-46):** una vacante retirada sigue viéndose completa por su enlace o su QR (la vacante destacada del perfil público de la empresa), solo sin «Postular»; ¿se oculta su contenido? |
| 22 | En qué pantalla se ve la bitácora. Dónde edita sus datos un admin normal. Vigencia del enlace para que un admin nuevo cree su contraseña. ¿Se quita el acceso de los admins al expediente del estudiante (DEC-045)? **Respuestas (PM, 2026-11-22):** la bitácora no tiene pantalla nueva, solo lo necesario: lo de una empresa se ve en el «Historial de la cuenta» de su ficha y el «Historial de Ping-Pong» sigue igual (precisión de DEC-050); «Mis Datos de Administrador» se queda en «Personal y Config», así que solo el superadmin edita sus datos; el enlace dura 24 horas y el superadmin lo puede reenviar (precisión de DEC-048); el admin ya no abre el expediente ni el CV de una postulación (precisión de DEC-045). **Propuestas del implementador, en espera del PM (KAN-47):** el superadmin reactiva a un admin desactivado y nadie se desactiva a sí mismo; lo automático que queda como «Sistema» en la bitácora es vencer una vacante, cerrarla a los 30 días de una suspensión, borrar una cuenta con la baja programada y borrar una CSF sin enviar (la limpieza no se registra). **Para el PM (revisión de KAN-47):** (1) Si el superadmin escribe mal el nombre de un admin al crearlo, hoy nadie lo puede corregir desde el panel (ni el teléfono): ¿el superadmin edita los datos de los demás admins, o se pide el teléfono al crearlo? (2) ¿Al admin desactivado o reactivado le llega un correo, como a estudiantes y empresas? **Provisionales (KAN-47):** el correo del enlace («Tu acceso al panel de Joby», «Crea tu contraseña de administrador», «La UT Chetumal te dio acceso al panel de administración de Joby. Para entrar, crea tu contraseña con el botón de abajo. El enlace sirve una sola vez y vence en 24 horas. Si venció, pide que te lo reenvíen o usa «¿Olvidaste tu contraseña?» en el acceso de administradores.», «Crear mi contraseña»); en «Personal y Config», «Administradores», «Agregar admin», «Correo institucional», «Es superadmin: puede agregar, desactivar y reactivar admins.», «Agregar y enviar enlace», los estados «Activo», «Sin crear su contraseña» y «Desactivado», «Reenviar enlace», «Desactivar», «Reactivar», los avisos de los diálogos y de cada acción; al entrar sin haber creado la contraseña, «Primero crea tu contraseña con el enlace que te enviamos por correo.»; a un admin normal que quiere cambiar sus datos, «Ya completaste tus datos; no se pueden cambiar desde tu cuenta.»; «¿Olvidaste tu contraseña?» en el acceso de administradores; la tarjeta «Sin Enviar» («Registradas, sin enviar su solicitud»), la columna «Enviada» con «Enviada hoy» y «Lleva N días», «Enviada el <fecha>» en el panel de la empresa; en el «Historial de la cuenta», «Solicitud enviada a revisión», «Aprobación», «Correcciones pedidas», «Rechazo», «Suspensión», «Reactivación», «Cuenta desactivada», «Cuenta reactivada» y «Se pidió una constancia nueva». |
| 23 | Qué cuenta como un uso de la IA, cuántos y en qué periodo (RN-GEN-02). ¿Importar reemplaza o agrega experiencias y educación? ¿Se quita `cv-optimize`, que ninguna pantalla usa? **Respuestas (PM, 2026-11-23):** 3 análisis al mes y 4 mensajes al día, provisional («después evaluaremos»); importar reemplaza con un aviso claro, sin dejar vacías la biografía ni las habilidades; `cv-optimize` se quita porque nada lo usa; el aviso de privacidad queda pendiente porque no es seguro que se use la IA. **Propuestas:** un análisis es una sola llamada y cuenta en cuanto MiniMax responde (también «no es un CV» o una respuesta vacía); no cuenta si MiniMax no responde ni si el PDF pasa de 40,000 caracteres; ninguna sección vacía borra lo que había; las declaradas se borran con sus publicaciones; el importador y el asistente muestran cuántos usos quedan y la vista previa pide confirmar antes de descartar un análisis |
| 24 | Si alguien que no es estudiante verifica su código desde la app, ¿se verifica la cuenta sin darle sesión o se rechaza? ¿Se quiere versión iOS o publicar en tiendas? Sin chat ni comunidad, la app queda casi vacía. |
| 25 | El texto del mensaje al cerrar una vacante: se usa el de hoy salvo que el PM elija otro. **Avance (KAN-50):** se usa el de hoy («Convocatoria concluida: La empresa dio por concluido el proceso de selección. Tu candidatura no fue seleccionada.»). Provisionales: la confirmación «Cerrar la vacante es definitivo: deja de recibir postulaciones y no se puede reabrir. Los candidatos que siguen pendientes, también los que se postularon hace menos de 5 minutos, recibirán «No seleccionada» con un aviso y un correo. Los que ya seleccionaste no cambian.», el aviso «Vacante cerrada. N candidatos recibieron «No seleccionada».» y, en una vacante que se cerró con el botón anterior, «Esta vacante ya no recibe postulaciones. Ciérrala para dar respuesta a los candidatos pendientes.». Mientras no esté el 12, solo cierra una empresa aprobada: una en correcciones ya no puede cerrar (antes usaba «Cerrar recepción») y puede pausar. |
| 26 | La frase «Para postular te falta: biografía y CV.» es la del ticket. **Provisionales (KAN-51):** en «Perfil Incompleto», el subtítulo «Te falta lo básico para postularte», el texto «Para postularte a esta vacante, completa esto en tu perfil. La foto y la experiencia no son obligatorias.» y el título de la lista «Te falta:»; en «Acerca de», «Cualquier estudiante o egresado con su cuenta verificada se postula a las vacantes que le interesan, sin importar su cuatrimestre.»; en el Centro de ayuda, «…tener en tu perfil lo básico para postular: estado y municipio, biografía, al menos una habilidad y tu CV (la foto y la experiencia ayudan, pero no son obligatorias).» |
| 27 | **Avance (KAN-52, 2026-11-04):** se usan textos provisionales. Login bloqueado: «Demasiados intentos fallidos. Espera N minutos para volver a intentarlo.» y «Esta cuenta está bloqueada por demasiados intentos fallidos. Vuelve a intentarlo en N minutos o restablece tu contraseña para entrar.». Correo al dueño: «Bloqueamos el acceso a tu cuenta por 1 hora», con un botón a cambiar la contraseña. Código: «El código dejó de servir después de 5 intentos. Pide uno nuevo.» y «Te quedan N intentos.». Sin acceso a la pantalla del código: «Inicia sesión para terminar de verificar tu correo.». Tras el cuarto reenvío: «Ya pediste varios códigos seguidos. Podrás pedir otro en N horas.». Correos con el código: «Si no fuiste tú, ignora este correo. Sin este código nadie puede activar la cuenta.». **Respuesta (PM, 2026-11-04):** tras el cuarto reenvío se esperan 24 horas y la espera vuelve a empezar (DEC-078). El botón del correo lleva a iniciar sesión y los correos dicen «Si no fuiste tú, ignora este correo» (DEC-079, HZ-97). Siguen por confirmar los demás textos. |
| 29 | Texto del botón de la vacante para una postulación cancelada cuando ya pasaron sus 5 minutos (antes en el 17). **Provisionales (KAN-54):** el botón dice «Postulación cancelada» y debajo «Ya no puedes volver a postularte a esta vacante.». Para lo cancelado con la cuenta, el mismo botón y el aviso que ya da la acción: «Esta postulación se canceló cuando se cerró tu cuenta y ya no se puede volver a enviar.» |

## Pendientes

No son ticket todavía.

| Tema | Qué falta | Reglas y hallazgos |
|---|---|---|
| Chat | Decidir si entra en la versión final (P-GEN-05). Será un ticket: corregirlo o apagarlo con un interruptor | RN-NOT-11 · HZ-22, HZ-24, HZ-70, HZ-74, HZ-80 |
| Producción | Decidir dónde se aloja Joby (P-GEN-06). Será un ticket: sacar imágenes y PDFs de la base de datos, mover las claves y la tarea diaria al nuevo servidor, etc. Los pasos en Vercel de lo que ya está en `develop` van en el 28 | — |
| Comunidad, testimonios, experiencias e insignias | Se definen después (DEC-058). Las acreditaciones e insignias quedan apagadas con su interruptor (DEC-090), y lo que falta definir para encenderlas está en P-GEN-07. Lo que sí entra al MVP de HZ-59 y HZ-79 está en el 16, y lo de HZ-60 para empresas suspendidas, en el 12. Los testimonios quedan apagados con un interruptor (DEC-085, 14). La comunidad sigue apagada; el 2026-11-29 se corrigieron HZ-45, HZ-109, HZ-129, HZ-130, HZ-131 y parte de HZ-69 y HZ-106 | HZ-26, HZ-83, HZ-91, HZ-108, HZ-114; resto de HZ-59, HZ-60, HZ-69 («Bloquear»), HZ-79 y HZ-106 (contestar solicitudes de quien no compartió su perfil o de una empresa) |
| Imágenes y PDF fuera de la base | Hoy logos, banners, fotos y constancias se guardan en la base en base64 y los CV como bytes. Funciona en Vercel, pero la base gratis crece rápido y las páginas pesan: cada petición de una empresa carga su logo, banner y fotos (`src/lib/auth/requireUser.ts`), y los logos van dentro del HTML de cada tarjeta de `/vacantes` y `/inicio`. Mejora propuesta, después de la presentación (DEC-087): **1)** sin servicio nuevo, reducir las imágenes en el servidor con `sharp` (logo de unos 256 px, fotos de 1280 px como máximo) y dejar de cargar las imágenes de la empresa en cada petición; **2)** pasar los archivos a un servicio de archivos: Cloudflare R2 (10 GB gratis al mes, sin cobro por descarga, enlaces firmados para CV y constancias privados) o Vercel Blob (lo más fácil de conectar con Vercel; su nivel gratis es más chico). Será un ticket; si Joby se muda (P-GEN-06), va junto con la mudanza. Medido el 2026-11-30: `/vacantes` con 12 vacantes pesa 298 KB y 200 KB son los logos, cada uno dos veces (en el HTML y en los datos de React), y dos cargas no hidrataron (HZ-133). **Avance (2026-11-30):** las imágenes de la empresa ya van por su dirección en las vistas (HZ-133): `/vacantes` pesa 97 KB, y mudar esos archivos solo cambia la ruta que los sirve. Faltan las fotos de estudiantes, reducir el tamaño de las imágenes y sacarlas de la base | HZ-113, HZ-133 |
| Retirarse después de 5 minutos | No se corrige (DEC-038) | HZ-43 |
| Portada | Confirmar con Vinculación la dirección del pie (hoy «Acceso Universidad Tecnológica de Chetumal, 77040»; el aviso de privacidad usa la de los avisos de la UT, C.P. 77965, DEC-093). Las cifras inventadas ya se quitaron (DEC-086) | HZ-82 ✅ |
| Detalles de pantalla | Hechos: los nombres en vez de valores internos (HZ-117, 2026-11-29), «Publicada» con la hora de Chetumal (HZ-118) y los textos del panel de `/login` y de la postulación con el criterio de DEC-086 (HZ-119), los dos el 2026-11-30 | HZ-117 ✅, HZ-118 ✅, HZ-119 ✅ |
| Textos legales y perfil público | **Provisionales (DEC-093, 2026-11-30):** el aviso de privacidad y los términos alineados con lo que Joby hace (Vinculación los revisa, DEC-076: responsable de los datos, fundamento legal y buzón ARCO) y, en «Compartir mi Perfil», «Ninguna sección se muestra hasta que la actives: elige solo lo que quieras compartir.» | HZ-73 ✅, HZ-77 ✅ |

## Tickets anteriores

Los tickets KAN-1 a KAN-25, anteriores a este spec, se descartan (DEC-077).
