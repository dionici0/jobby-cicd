# Registro de decisiones

Cada decisión de producto o de proceso queda aquí: qué se decidió, quién, cuándo y por qué. Las
decisiones no se borran; si cambian, se agrega una nueva que reemplaza a la anterior.

## Formato

```md
### DEC-NNN · Título
- **Fecha:** AAAA-MM-DD · **Decidió:** <rol> · **Estado:** Vigente | Reemplazada por DEC-NNN
- **Pregunta:** P-… (si aplica)
- **Decisión:** <qué se eligió>
- **Motivo:** <por qué>
- **Alternativas descartadas:** <cuáles y por qué>
- **Reglas afectadas:** RN-…
```

## Decisiones vigentes

### DEC-001 · Pausar el refactor de Fase 2 hasta completar el producto
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Decisión:** el refactor de Fase 2 (trío CV pendiente) se pausa hasta que el producto esté
  completo. La prioridad es terminar las tareas principales con el mínimo de bugs.
- **Motivo:** el MVP necesita estabilidad antes que mejoras internas.
- **Referencia:** `ESTADO-REFACTOR.md`.

### DEC-002 · Adoptar Spec-Driven Development ligero con `docs/spec/` como fuente de verdad
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Decisión:** las reglas de negocio viven en `docs/spec/` con IDs (`RN-…`, `P-…`, `HZ-…`). Cada
  ticket y cada MR referencian el ID que implementan. No se usa el flujo completo PRD → tech spec →
  tareas por feature.
- **Motivo:** avanzar rápido con el equipo sin perder el control de las reglas.
- **Alternativas descartadas:** flujo completo de `.claude/commands` (create-prd, create-techspec,
  create-tasks) por ser lento para el volumen de cambios.

### DEC-003 · Los tickets se gestionan en Jira, proyecto KAN
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Decisión:** los tickets derivados del spec se crean en `bolsa-trabajo.atlassian.net`, proyecto
  **KAN**. La estructura de épicas queda pendiente (P-GEN-01). **Resuelto (2026-10-21):** tickets por
  sección, sin épicas por ahora (DEC-062). **Desde el 2026-10-29:** un ticket por funcionalidad
  completa (DEC-077).

### DEC-004 · Estudiantes y egresados se registran con el correo institucional
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-CTA-01 (ratifica D-02)
- **Decisión:** estudiantes y egresados usan `@utchetumal.edu.mx`; no se acepta correo personal.
- **Motivo:** el correo institucional es la prueba de que la persona pertenece a la UT; validar
  egresados a mano agrega trabajo a la escuela.
- **Alternativas descartadas:** correo personal para egresados validado por la escuela.
- **Pendiente:** confirmar con Vinculación si la UT desactiva los correos de egresados.
- **Reglas afectadas:** RN-CTA-01.

### DEC-005 · Las empresas se registran con correo de cualquier dominio
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-CTA-02
- **Decisión:** se acepta cualquier correo válido, incluidos Gmail y Hotmail.
- **Motivo:** muchos negocios de Chetumal no tienen dominio propio; la verificación real la da la
  CSF que revisa el admin antes de aprobar.
- **Alternativas descartadas:** solo dominios corporativos (deja fuera a negocios pequeños).
- **Reglas afectadas:** RN-CTA-02, RN-EMP-02. Corrige HZ-01.

### DEC-006 · Los registros sin verificar se eliminan a los 7 días
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-CTA-03
- **Decisión:** una cuenta que no verificó su correo se elimina 7 días después.
- **Motivo:** no guardar datos personales de quien no terminó el registro.
- **Alternativas descartadas:** 30 días; no eliminar nunca.
- **Detalle (2026-10-20):** el plazo se cuenta desde el último código enviado. Requiere la tarea
  automática diaria (HZ-02).
- **Reglas afectadas:** RN-CTA-05. Corrige HZ-38.

### DEC-007 · Política de sesión e intentos
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-CTA-07
- **Decisión:** la sesión dura 7 días; el código de verificación admite 5 intentos fallidos (después
  hay que pedir otro); 10 intentos fallidos de login en 15 minutos bloquean el login 15 minutos;
  cambiar o restablecer la contraseña cierra la sesión en todos los dispositivos.
- **Motivo:** impedir que se adivinen códigos o contraseñas y poder sacar a quien tenga una sesión
  robada u olvidada.
- **Alternativas descartadas:** sesión de 24 horas (obliga a entrar a diario); dejarlo como hoy.
- **Detalle (2026-10-20):** el bloqueo de login tiene dos niveles, según la práctica de NIST y OWASP:
  cuenta + conexión (10 fallos en 15 min → espera de 15 min) y cuenta desde cualquier conexión
  (30 fallos en 1 hora → bloqueo de 1 hora y correo al dueño; restablecer la contraseña lo quita). No
  se bloquea una conexión completa porque en el campus muchos alumnos comparten la misma IP.
- **Reglas afectadas:** RN-CTA-04, RN-CTA-14, RN-CTA-17, RN-CTA-18, RN-CTA-10. Corrige HZ-06, HZ-11 y la parte
  de sesiones de HZ-32.

### DEC-008 · Quien se registra para postularse completa primero su perfil
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-CTA-09 (ratifica D-01 en lo relativo al retorno)
- **Decisión:** después de verificar su cuenta, el estudiante va a completar su perfil con un aviso
  de la vacante que eligió; al terminar, la app lo regresa a esa vacante.
- **Motivo:** es el camino más corto y no pierde la vacante.
- **Alternativas descartadas:** vacante primero; dejarlo como hoy (se pierde la vacante).
- **Reglas afectadas:** RN-CTA-16. Corrige HZ-39.

### DEC-009 · La baja del estudiante cancela y conserva sus postulaciones; al borrado se anonimizan
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-024: sin plazas, "si tenía plaza" pasa a "si estaba seleccionado, se avisa a la empresa")
- **Pregunta:** P-CTA-05
- **Decisión:** al darse de baja, sus postulaciones en proceso pasan a CANCELADA con el motivo "el
  estudiante se dio de baja" y la empresa conserva el historial. Si tenía una plaza, se libera y se
  avisa a la empresa (como hoy). Al borrado definitivo (día 15) las postulaciones se conservan sin
  datos personales ("Estudiante dado de baja", sin nombre ni CV).
- **Motivo:** la empresa no pierde el registro de candidatos que evaluó; el estudiante puede
  arrepentirse durante el plazo; al final se cumple la eliminación de sus datos.
- **Alternativas descartadas:** anonimizar desde el primer día (no se puede deshacer al reactivar);
  borrarlas (hoy).
- **Reglas afectadas:** RN-CTA-12. Corrige HZ-31; relacionado con HZ-37 y HZ-41.

### DEC-010 · No se reactivan cuentas después de los 15 días
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-CTA-10
- **Decisión:** el estudiante puede reactivar su cuenta durante 15 días; el día 15 se borra
  definitivamente (perfil, CV, fotos) y para volver debe registrarse de nuevo.
- **Motivo:** es lo que la pantalla ya promete y evita guardar datos de quien pidió irse.
- **Alternativas descartadas:** suspensión indefinida.
- **Reglas afectadas:** RN-CTA-19. Requiere la tarea automática diaria (HZ-02) y que el borrado no
  falle por relaciones (HZ-37).

### DEC-011 · La escuela puede desactivar cuentas, y desactivar es completo
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-024: sin plazas; precisada para empresas por DEC-026; ajustada por DEC-069: dónde deja de verse)
- **Pregunta:** P-CTA-04
- **Decisión:** la escuela puede desactivar cuentas de estudiantes y empresas. Una cuenta desactivada
  no puede entrar, sus sesiones se cortan al instante, su perfil deja de verse y sus procesos se
  cierran con aviso (estudiante: postulaciones en proceso a CANCELADA y plazas liberadas con aviso;
  empresa: vacantes cerradas y postulantes con respuesta). La escuela puede reactivarla; lo cancelado
  sigue cancelado.
- **Motivo:** la escuela necesita poder sacar a alguien (fraude, acoso, matrícula usurpada) sin dejar
  procesos sin respuesta.
- **Alternativas descartadas:** solo bloquear el login (deja postulaciones y vacantes en el limbo); no
  desactivar en el MVP.
- **Detalle (2026-10-20):** si la cuenta estaba dada de baja, la desactivación manda y el borrado del
  día 15 se cancela.
- **Pendiente:** cómo se responde a los postulantes de una empresa desactivada (P-EMP-03) y desde qué
  pantalla lo hace la escuela (P-ADM-01). **Resuelto (2026-10-21):** la sección de Estudiantes y la
  ficha de la empresa del panel (DEC-045).
- **Reglas afectadas:** RN-CTA-10, RN-CTA-11, RN-ADM-05. Corrige HZ-32.

### DEC-012 · En el MVP la empresa no puede darse de baja sola
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-CTA-06
- **Decisión:** no hay botón de baja para empresas; si una empresa quiere irse, lo pide a la escuela y
  la escuela la desactiva (DEC-011). El botón se evalúa después del MVP.
- **Motivo:** un flujo menos que construir y probar; la escuela se entera de qué empresas se van.
- **Alternativas descartadas:** botón de baja con el mismo efecto que la desactivación.
- **Reglas afectadas:** RN-CTA-13.

### DEC-013 · Matrícula, estatus académico y eliminación de `INACTIVO`
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-CTA-08
- **Decisión:**
  - **Matrícula:** el estudiante no puede cambiarla (como hoy); solo la escuela la corrige desde su
    panel, para errores de captura y usurpaciones. El registro pide confirmarla antes de crear la
    cuenta.
  - **Estatus (Activo/Egresado) y cuatrimestre:** los actualiza el propio estudiante en
    Configuración.
  - **`INACTIVO`:** se elimina del estatus académico. Nadie llega a él y bloquearía postulaciones
    contra D-03; para sacar a alguien está la desactivación (DEC-011).
- **Motivo:** la matrícula es un dato institucional; el estatus cambia con el tiempo y solo el
  estudiante sabe cuándo se graduó.
- **Alternativas descartadas:** que el estudiante edite su matrícula; que nadie la corrija (hoy);
  que solo la escuela actualice el estatus; mantener `INACTIVO`.
- **Pendiente:** la pantalla de la escuela para corregir matrículas (P-ADM-01). **Resuelto
  (2026-10-21):** la sección de Estudiantes del panel (DEC-045). No hay usuarios en producción
  (2026-10-20), así que quitar `INACTIVO` no requiere migrar datos.
- **Reglas afectadas:** RN-CTA-20, RN-CTA-21, RN-POS-01 (estatus). Corrige HZ-40 en cuanto al estatus.

### DEC-014 · El estado de la cuenta se guarda en una sola columna
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Decisión:** la tabla `User` tendrá una columna `estadoCuenta` (enum) con `PENDIENTE`, `ACTIVA`,
  `BAJA_SOLICITADA` y `DESACTIVADA`, más las fechas y el motivo de cada cambio. Reemplaza deducir el
  estado de `verifiedAt`, `deletedAt` y `activo` combinados. Cada cuenta está en un solo estado.
- **Motivo:** evita combinaciones contradictorias (p. ej. dada de baja y desactivada a la vez), se
  lee igual que el spec y cada transición se prueba con su regla. La desactivación (DEC-011) y el
  corte de sesiones (DEC-007) ya obligan a tocar los mismos archivos (~25).
- **Alternativas descartadas:** seguir con campos sueltos y usar `activo` para la desactivación.
- **Riesgo y mitigación:** toca el login y requiere una migración (no hay usuarios en producción al
  2026-10-20, así que no hay datos reales que convertir). Se hace en un
  solo ticket junto con HZ-32, se prueba primero en una base de pruebas, con tests por regla y
  recorriendo a mano los estados antes de pasar a `main`.
- **Reglas afectadas:** `01-cuentas.md` §2.2, RN-CTA-10, RN-CTA-11, RN-CTA-19.

### DEC-015 · Requisitos para enviar la solicitud y para publicar
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Reemplazada por DEC-028
- **Pregunta:** P-EMP-01
- **Decisión:** para enviar la solicitud de revisión se exigen solo los datos de verificación: razón
  social, RFC, estado y municipio elegidos por la empresa (no los valores por defecto), contacto
  autorizado y CSF. Logo y descripción son obligatorios antes de publicar la primera vacante. Las
  fotos son opcionales.
- **Motivo:** agiliza la aprobación y coincide con D-04, con la ayuda pública y con lo que ya exige
  aprobar; el estudiante siempre ve quién es la empresa antes de postularse.
- **Alternativas descartadas:** solo datos de verificación sin exigir logo ni descripción; 100 % como
  hoy.
- **Pendiente:** qué pasa si después quita el logo o la descripción (P-EMP-02). **Resuelto
  (2026-10-20):** no los puede quitar (DEC-017, DEC-070).
- **Reglas afectadas:** RN-EMP-03, RN-EMP-15.

### DEC-016 · La empresa no edita su perfil mientras está en revisión
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-EMP-07
- **Decisión:** en PENDIENTE la empresa no puede editar su perfil ni reemplazar la CSF. Si necesita
  cambiar algo, el admin la regresa a REQUIERE_CAMBIOS.
- **Motivo:** el admin aprueba exactamente lo que revisó; elimina el caso en que se valida una CSF
  reemplazada que el admin no abrió.
- **Consecuencia:** la reactivación de una empresa no puede dejarla en PENDIENTE, porque ahí no podría
  subir la nueva CSF (ver P-EMP-05).
- **Alternativas descartadas:** editar la saca de revisión; dejarlo como hoy.
- **Implementada (KAN-36):** en PENDIENTE la empresa no edita su perfil ni reemplaza la CSF, en pantalla ni en
  el servidor; su panel le dice que se comunique con Vinculación si necesita cambiar algo.
- **Precisión (PM, 2026-11-19, revisión de KAN-36):** en PENDIENTE la empresa tampoco cambia el correo de su
  cuenta (con él cambia su responsable); lo cambia el admin desde la ficha (DEC-018).
- **Reglas afectadas:** RN-EMP-13, RN-EMP-10, RN-EMP-04.

### DEC-017 · La empresa aprobada edita sus datos públicos; logo y descripción no se quitan
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-070: tampoco se quita la última foto)
- **Pregunta:** P-EMP-02
- **Decisión:** una empresa APROBADA puede editar descripción, logo, banner, fotos, sitio web, redes y
  teléfono sin volver a revisión. Logo y descripción se pueden reemplazar, pero no quitar (no puede
  guardar la descripción vacía ni eliminar el logo). Los datos de verificación (razón social, RFC,
  estado, municipio, contacto autorizado) solo cambian regresando a REQUIERE_CAMBIOS (P-EMP-04).
- **Motivo:** sin edición, una empresa aprobada sin logo nunca podría publicar (DEC-015); impedir quitar
  logo y descripción evita que quede incompleta después de aprobada.
- **Detalle (2026-10-21, DEC-070):** tampoco puede borrar su última foto.
- **Confirmada (2026-10-23):** el PM la revisó frente a dejarla como hoy y la mantiene: hoy la empresa
  aprobada no tiene un camino dentro de Joby para pedir la revisión (no hay botón y el Centro de ayuda
  no le llega a nadie, HZ-68), y regresarla a correcciones pausa sus vacantes.
- **Precisión (PM, 2026-11-18, KAN-38):** para cambiar razón social, RFC, estado o municipio, la empresa
  aprobada lee «comunícate con Vinculación de la UT Chetumal» y el admin usa «Pedir cambios»; no hay flujo
  nuevo. El nombre y el cargo del responsable cambian junto con el correo de la cuenta (DEC-018).
- **Implementada (KAN-38):** la aprobada entra a «Editar perfil»: el Paso 3 completo, el teléfono y los datos
  de verificación en solo lectura. El servidor rechaza la descripción vacía y quitar el logo.
- **Alternativas descartadas:** permitir quitarlos y bloquear vacantes nuevas; todo bloqueado (hoy).
- **Reglas afectadas:** RN-EMP-11, RN-EMP-15.

### DEC-018 · Cambio de responsable (correo) y de nombre comercial de la empresa
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-EMP-10
- **Decisión:**
  - **Cambio planeado:** la empresa cambia el correo de su cuenta desde su panel con su contraseña
    actual, un código enviado al correo nuevo y un aviso al correo anterior. La persona nueva vuelve a
    declarar que está autorizada. Queda en el historial y el admin lo ve.
  - **Acceso perdido:** el admin cambia el correo después de confirmar con la empresa por otro medio.
  - **Nombre comercial:** solo lo cambia el admin.
  - Al cambiar el correo se cierran las sesiones de la persona anterior (DEC-007) y se redirigen o
    cancelan los correos pendientes y los enlaces de recuperación del correo anterior.
- **Motivo:** solo-admin alarga el riesgo (la persona que se fue conserva el acceso mientras espera) y
  crea un cuello de botella; el autoservicio con contraseña, código y aviso es la práctica común. El
  nombre comercial se presta a suplantación.
- **Precisiones (PM, 2026-11-18, KAN-38):**
  - el código funciona igual que el del registro: 6 dígitos, 15 minutos, 5 intentos y la misma espera
    para pedir otro (DEC-007, DEC-078);
  - al confirmar el código, la persona nueva escribe su nombre, apellidos y cargo en el mismo formulario,
    ya llenos con los actuales; la empresa sigue aprobada;
  - cuando lo cambia el admin: escribe el correo nuevo, los datos del responsable y un motivo, y marca que
    confirmó con la empresa por otro medio (eso cuenta como la declaración). Se cierran las sesiones, la
    contraseña anterior deja de servir y al correo nuevo le llega un enlace para crear su contraseña.
- **Precisión (PM, 2026-11-18, revisión de KAN-38):** también cuando la empresa hace el cambio, la contraseña
  anterior deja de servir, se cierran todas las sesiones (también la de quien confirmó) y al correo nuevo le
  llega el enlace para crear la contraseña. Si no, la persona que se va podía hacer el cambio con el código que
  le dicta la nueva y seguir entrando con su contraseña.
- **Implementada (KAN-38):** los correos pendientes pasan al correo nuevo y el enlace de recuperación del
  anterior se borra. El historial vive en la bitácora (DEC-050) y la ficha de la empresa lo muestra.
- **Alternativas descartadas:** solo el admin; solo la empresa; nadie (hoy).
- **Reglas afectadas:** RN-EMP-16.

### DEC-019 · Regresar a correcciones a una empresa aprobada pausa sus vacantes; puede ver y rechazar
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-EMP-04
- **Decisión:** al pasar de APROBADA a REQUIERE_CAMBIOS, sus vacantes ABIERTA pasan a PAUSADA. La
  empresa puede ver a sus candidatos y rechazarlos, pero no aceptar ni elegir candidatos. El
  estudiante ve en su postulación un mensaje neutro ("La empresa está actualizando su información con
  la UT. Por ahora la vacante no recibe postulaciones; tu postulación sigue activa"), nunca el motivo
  del admin. Al reaprobarla, la empresa reabre sus vacantes a mano.
- **Motivo:** patrón de modo restringido: ver sí, comprometer plazas no; rechazar cierra procesos y
  evita que el estudiante quede esperando.
- **Detalle (2026-10-20):** en REQUIERE_CAMBIOS también puede marcar candidatos como EN_REVISION y
  escribir por chat (no comprometen nada).
- **Detalle (2026-10-20, ampliado):** también puede usar "Concluir selección" (rechaza en bloque, con
  aviso, a los que siguen en proceso). Se ratifica que no puede seleccionar: "Seleccionada" es
  definitiva y el estudiante quedaría elegido por una empresa que la escuela podría rechazar. Mientras
  tanto sigue el proceso por chat y selecciona cuando la reaprueben. Si reenvía su solicitud, aplica
  DEC-029.
- **Requiere:** guardar que la empresa ya había sido aprobada (hoy aprobar no deja registro, HZ-36).
- **Precisión (PM, 2026-11-19):** en correcciones, abrir el expediente marca la postulación como «Vista», igual que
  una aprobada; en revisión tras reenviar, no (DEC-029).
- **Implementada (KAN-37):** `permisosEmpresa` (`src/lib/empresas/permisosEmpresa.ts`); pedir cambios a una aprobada
  pausa sus vacantes abiertas en la misma operación.
- **Alternativas descartadas:** solo ver; operar normal; dejar las vacantes abiertas (hoy).
- **Reglas afectadas:** RN-EMP-01, RN-EMP-07, RN-EMP-08, RN-EMP-17, RN-POS-06, RN-EMP-04, RN-EMP-09, RN-POS-10. Corrige HZ-29.

### DEC-020 · Una CSF que no coincide regresa la empresa a correcciones en un solo paso
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-EMP-08
- **Decisión:** al registrar una discrepancia, el admin escribe qué no coincide (obligatorio); la empresa
  pasa automáticamente a REQUIERE_CAMBIOS, ve el motivo y recibe aviso.
- **Motivo:** con la edición bloqueada en revisión (DEC-016), un segundo paso olvidado dejaría a la
  empresa atorada sin saberlo; además queda escrito qué faltó.
- **Alternativas descartadas:** dos pasos obligatorios en pantalla.
- **Implementada (KAN-36):** «Registrar discrepancia» abre un diálogo con el motivo obligatorio; en la misma
  transacción la CSF queda como «no coincide», la empresa pasa a REQUIERE_CAMBIOS y se crean el historial, el
  correo y el registro en la bitácora.
- **Reglas afectadas:** RN-EMP-18, RN-EMP-04. Corrige HZ-35 (parte del dictamen).

### DEC-021 · La CSF se mantiene como requisito y se cumple lo que promete el aviso de privacidad
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-EMP-09 (ratifica D-04)
- **Decisión:** la CSF sigue siendo obligatoria para verificar a la empresa. Además:
  - las CSF subidas que nunca se enviaron a revisión se borran a los 30 días;
  - cada revisión queda en un historial (quién, cuándo, resultado, sin el archivo) que no se
    sobrescribe;
  - se registra qué admin descarga cada CSF;
  - Vinculación valida el aviso de privacidad y los términos.
  - No se pide renovarla periódicamente en el MVP; solo cuando el admin la pide o cambian RFC o razón
    social.
- **Motivo:** la CSF es la verificación real de la empresa (DEC-005); hoy el sistema no cumple lo que
  el aviso de privacidad promete (retención sin plazo, resultado sobrescrito).
- **Modificada por DEC-092 (2026-11-29):** la última constancia validada ya no se borra: se conserva mientras exista la
  cuenta, con su huella en la bitácora.
- **Implementada (KAN-38):** el historial de revisiones y descargas vive en la bitácora (`BitacoraAdmin`,
  DEC-050) en lugar de una tabla propia; el borrado a los 30 días va en la tarea diaria y también queda en la
  bitácora, como «Sistema». El aviso de privacidad sigue esperando la revisión con Vinculación (DEC-076).
- **Alternativas descartadas:** mantenerla como hoy; dejar de pedirla; renovación anual.
- **Precisión (PM, 2026-11-19, KAN-36):** «Solicitar nuevos cambios» a una empresa aprobada pide otra CSF solo si
  el admin marca «Pedir también una CSF nueva»; si no, la validada se conserva.
- **Reglas afectadas:** RN-EMP-12. Corrige HZ-36 (parte de la CSF).

### DEC-022 · Levantar una suspensión regresa a APROBADA; reabrir un rechazo, a correcciones
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-063: vuelve al estado de origen)
- **Pregunta:** P-EMP-05
- **Decisión:** al levantar una suspensión, la empresa vuelve directo a APROBADA sin pedir otra CSF y sus
  procesos congelados continúan. Al reabrir un rechazo, vuelve a REQUIERE_CAMBIOS: ve el motivo, sube
  una CSF nueva y reenvía su solicitud. Ninguna reactivación la deja en PENDIENTE (DEC-016). Las
  vacantes pausadas las reabre la empresa a mano.
- **Motivo:** la suspensión es temporal y su verificación seguía vigente (suspender no borra una CSF
  validada); si hay dudas sobre los datos, el admin usa "Solicitar nuevos cambios".
- **Alternativas descartadas:** ambas a REQUIERE_CAMBIOS con nueva CSF; volver a PENDIENTE (hoy).
- **Precisión (PM, 2026-11-19, KAN-36):** si una empresa en correcciones subió una CSF que aún no se revisa y la
  suspenden, esa CSF se borra; al volver a correcciones la sube de nuevo. Una CSF validada no se borra.
- **Implementada (KAN-36):** «Activar de Nuevo» regresa a la suspendida a su estado de origen (DEC-063) sin
  tocar la CSF, y manda a la rechazada a REQUIERE_CAMBIOS con la CSF reiniciada.
- **Reglas afectadas:** RN-EMP-10, RN-EMP-04.

### DEC-023 · El rechazo es definitivo salvo que la escuela lo reabra
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-084: solo se rechaza a una empresa
  que nunca fue aprobada, así que no tiene candidatos que cerrar)
- **Pregunta:** P-EMP-11
- **Decisión:** una empresa rechazada no puede reenviar su solicitud; solo la escuela la reabre (DEC-022).
  El modal deja de decir "veredicto final" sin matices, el panel de la empresa rechazada enlaza al
  Centro de ayuda y, si la empresa tenía candidatos en proceso, se cierran con un mensaje neutro y aviso
  al estudiante.
- **Motivo:** evita reintentos sin control y no deja candidatos sin respuesta.
- **Alternativas descartadas:** permitir volver a solicitar tras N días.
- **Reglas afectadas:** RN-EMP-19, RN-EMP-04, RN-EMP-07, RN-EMP-09, RN-POS-10.

### DEC-024 · Se retira el sistema de plazas: "Seleccionada" es el final dentro de Joby
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (implementada en KAN-41, 2026-11-09)
- **Pregunta:** P-POS-01
- **Decisión:** se retira la reserva de plazas (RESERVADA → CONFIRMADA / DECLINADA / VENCIDA, 3 días
  para confirmar). Cuando la empresa acepta a un candidato, la postulación queda **ACEPTADA
  ("Seleccionada")** como estado final dentro de Joby; la empresa contacta al estudiante por correo o
  teléfono para la contratación. Cuando termina, "Concluir selección" cierra la vacante y los demás
  pendientes pasan a RECHAZADA ("No seleccionada") con aviso. Si el seleccionado se arrepiente, se
  resuelve fuera de la app; mientras no concluya, la empresa puede seleccionar a otro.
- **Motivo:** las bolsas de trabajo y plataformas universitarias siguen la postulación hasta
  seleccionado/no seleccionado y dejan la oferta y la contratación fuera; confirmar/declinar ofertas es
  propio de sistemas internos de RH (ATS). El flujo actual es opaco para ambos lados (HZ-33), la app
  móvil no lo soporta y agrega estados, vencimientos y tareas automáticas al núcleo.
- **Ajusta:** DEC-009 y DEC-011 ("si tenía plaza, se libera" → "si estaba seleccionado, se avisa a la
  empresa"); elimina el conflicto de reservas en la suspensión (DEC-026).
- **Implementación (KAN-41):** seleccionar ya no crea reservas, la vacante ya no tiene número de plazas y nadie
  llama a confirmar, declinar, vencer reservas ni liberar plazas. El refactor está pausado (DEC-001): el código
  se deja de usar, no se borra. No hay usuarios en producción (2026-10-20), así que no hay datos que migrar.
  La funcionalidad retirada queda descrita en `04-postulacion.md` §1.4.
- **Origen:** introducida en el commit `9aae903` (2026-09-22) junto con el chat consentido.
- **Alternativas descartadas:** mantener las plazas mostrándolas a ambos lados.
- **Reglas afectadas:** RN-POS-08, RN-POS-09, RN-VAC-10, RN-CTA-11, RN-CTA-12. Resuelve HZ-33.

### DEC-025 · Se quita el número de plazas de la vacante
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-VAC-05
- **Decisión:** la vacante ya no indica cuántas plazas busca (hoy 1–99) y no se cierra sola por cupo.
  La empresa cierra con "Concluir selección". Si necesita indicar varias plazas, lo escribe en la
  descripción.
- **Motivo:** sin el sistema de plazas (DEC-024) el número no controla nada.
- **Alternativas descartadas:** número informativo con recordatorio; cierre automático al seleccionar N.
- **Reglas afectadas:** RN-VAC-10 (retirada).

### DEC-026 · Suspender a una empresa congela sus procesos por 30 días
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-063 y DEC-064)
- **Pregunta:** P-EMP-03 (resuelve también P-ADM-03)
- **Decisión:** suspender es **temporal** (desactivar es lo definitivo, DEC-011):
  - sus vacantes ABIERTA pasan a PAUSADA;
  - la empresa puede entrar y ver su aviso y el motivo, pero no ve CVs ni expedientes, no edita
    vacantes y el chat queda de solo lectura para ambos lados;
  - **todos** sus candidatos en proceso (ENVIADA, VISTA, EN_REVISION), de cualquier vacante (abierta,
    pausada, vencida o con la recepción cerrada), quedan congelados; el estudiante ve un aviso neutro
    ("La empresa no está disponible por ahora. Si no se resuelve en 30 días, tu postulación se cerrará
    y te avisaremos");
  - si la suspensión se levanta antes de 30 días, todo continúa (DEC-022); si no, esas postulaciones
    pasan a RECHAZADA con un mensaje neutro y aviso al estudiante.
- **Conflictos resueltos:**
  1. Si además se desactiva la cuenta, la desactivación manda: se cierra todo y se cancela el plazo.
  2. Se puede suspender también a una empresa en REQUIERE_CAMBIOS (todavía tiene candidatos); el resto
     de estados de origen lo define DEC-047. Al levantarla vuelve al estado de origen (DEC-063).
  3. El congelamiento y el cierre aplican a todos sus candidatos en proceso, no solo a los de vacantes
     abiertas.
  4. (Con DEC-033 "Cerrar vacante" resuelve en el momento, así que ya no hay cierres en curso.)
  5. (Reservas de plaza: ya no aplica, DEC-024.)
  6. El chat queda de solo lectura para ambos.
  7. La empresa no puede comentar ni dar "me gusta" en comunidad.
  8. Cada suspensión cuenta su propio plazo de 30 días; hay que guardar su fecha de inicio.
- **Requiere:** la tarea automática diaria (HZ-02).
- **Precisión (PM, 2026-11-19):** al día 30 también se cierran sus vacantes, como al desactivarla: el mensaje «Esta
  vacante se cerró…» es cierto y, si después se levanta la suspensión, la empresa no reabre una vacante cuyos
  candidatos ya recibieron respuesta. Los candidatos reciben el mensaje neutro de la desactivación.
- **Implementada (KAN-37):** `Empresa.suspendidaAt` guarda el inicio; la tarea diaria (`suspensionesVencidas`) cierra
  en la corrida del día 30 de Chetumal cada vacante sin concluir (causa `EMPRESA_SUSPENDIDA`) y, en la misma
  transacción, responde a sus pendientes con el mensaje neutro, aviso en la campana y correo.
- **Aclaración (2026-10-20):** la suspensión no vence sola; dura hasta que el admin la levanta con
  "Activar de Nuevo" o desactiva la cuenta. Los 30 días solo cierran los procesos de los estudiantes (y, desde la
  precisión de 2026-11-19, sus vacantes). Si se levanta después del día 30, la empresa vuelve a su estado de origen,
  pero las postulaciones y vacantes ya cerradas siguen cerradas.
- **Motivo:** suspender y desactivar tienen sentidos distintos; ningún estudiante espera más de 30 días.
- **Alternativas descartadas:** cerrar todo de inmediato; que el admin elija cada vez.
- **Reglas afectadas:** RN-EMP-07, RN-EMP-08, RN-EMP-09, RN-EMP-17, RN-ADM-04, RN-EMP-04, RN-POS-10. Corrige HZ-27 y HZ-28.

### DEC-027 · El perfil público solo se muestra si la empresa está aprobada
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-EMP-06
- **Decisión:** `/perfil-publico-empresa/[id]` (y los enlaces `/e/…`, `/v/…` que llevan a él) solo muestra
  el perfil si la empresa está APROBADA. En cualquier otro estado muestra una página "Esta empresa no
  está disponible por ahora" (no el 404 genérico). La propia empresa y los admins lo ven como vista
  previa. Además, en cualquier caso:
  1. la insignia "Empresa Verificada" (y "Validada" en sus publicaciones) solo aparece si la empresa
     está aprobada;
  2. la vacante destacada por enlace o QR muestra "Postular" solo si está abierta; si no, "Esta vacante
     ya no recibe postulaciones";
  3. abrir el perfil deja de crear registros en la base.
- **Motivo:** hoy cualquier cuenta, incluso sin correo verificado, tiene un perfil con "Empresa
  Verificada" y un QR para compartir; con A, recorrer IDs solo revela empresas aprobadas.
- **Alternativas descartadas:** visible con aviso; como hoy.
- **Pendiente:** ocultar o desactivar los enlaces internos (muro, tarjetas de logro) a empresas no
  aprobadas. **Ya se cumple (KAN-45):** en el muro solo aparecen publicaciones de empresas que se muestran, y en una
  tarjeta de logro la empresa que no se muestra sale como «Usuario no disponible», sin logo ni enlace.
- **Implementada (KAN-39):** página «Esta empresa no está disponible por ahora» y vista previa para la propia
  empresa y los admins; «Empresa Verificada» y «Validada» con el estado real; el perfil de comunidad se crea al
  aprobar a la empresa, no al abrir su perfil. La vacante destacada ya cumplía el punto 2 (RN-VAC-04).
- **Precisión (KAN-39, provisional, en espera del PM):** en el perfil de la empresa solo se listan las experiencias
  confirmadas que los estudiantes compartieron en el muro. Las ve todas la comunidad de Joby (un estudiante o un admin
  activos, o una empresa aprobada y activa); los demás, solo las de quien activó «Compartir mi Perfil» (HZ-63).
- **Reglas afectadas:** RN-EMP-14. Corrige HZ-30 y los hallazgos de perfil público (HZ-46 a HZ-48).

### DEC-028 · Perfil completo para enviar y para aprobar (como hoy, afinado)
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (reemplaza DEC-015)
- **Pregunta:** P-EMP-01 (revisada)
- **Decisión:** se mantiene lo que hoy exige enviar la solicitud: datos de verificación (razón social,
  RFC, estado, municipio, contacto autorizado, CSF) más logo, descripción y al menos una foto. Se afina:
  - la ubicación debe elegirla la empresa (hoy cuenta por los valores por defecto, HZ-51);
  - aprobar también exige el perfil completo (hoy solo revisa los datos legales y la CSF);
  - la ayuda pública ("¿Qué necesito para validar mi empresa?") enumera todos los requisitos.
  Como en PENDIENTE no se edita (DEC-016) y logo y descripción no se pueden quitar (DEC-017), el perfil
  que el admin aprueba es el que ven los estudiantes.
- **Motivo:** el admin revisa el perfil completo en una sola vuelta; logo, descripción y fotos no
  prueban que la empresa exista, pero son una señal más (que la descripción corresponda a la actividad de
  la CSF, que las fotos muestren un lugar real). La verificación real sigue siendo la CSF.
- **Se aparta de D-04**, que consideraba esos datos solo públicos; pendiente de confirmar con
  Vinculación (P-GEN-04).
- **Alternativas descartadas:** solo datos de verificación para aprobar (DEC-015); lista de comprobación
  contra empresas fantasma (CSF validada con su QR en el SAT, RFC fuera de la lista 69-B, contacto
  confirmado): no por ahora.
- **Implementada (KAN-36):** aprobar revisa el perfil completo con la misma cuenta que enviar y la CSF validada;
  la ubicación ya no tiene valor por defecto (HZ-51).
- **Reglas afectadas:** RN-EMP-03, RN-EMP-15 (retirada), RN-EMP-04.

### DEC-029 · Una empresa que estuvo aprobada y reenvió sus correcciones solo ve a sus candidatos
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-084: en revisión ya no se la puede
  rechazar)
- **Pregunta:** surgió al revisar DEC-019 (el tramo PENDIENTE no estaba cubierto).
- **Decisión:** si una empresa estuvo aprobada, la regresaron a correcciones y ya reenvió su solicitud
  (PENDIENTE), mientras la escuela la revisa puede ver a sus candidatos, sus expedientes y CVs, pero no
  cambia estados, no rechaza, no concluye ni escribe por chat. Sus vacantes siguen pausadas (DEC-019)
  y el estudiante sigue viendo el aviso neutro de correcciones. Si la aprueban, recupera todo; si la
  regresan a correcciones, vuelve a DEC-019; si la rechazan, sus candidatos se cierran (DEC-023).
- **Motivo:** la revisión de la escuela es corta; la empresa no pierde la información de sus
  candidatos, pero no avanza procesos mientras la escuela revisa.
- **Alternativas descartadas:** lo mismo que en correcciones (ver, EN_REVISION, rechazar y chat);
  nada, como en la suspensión.
- **Requiere:** saber que la empresa ya había sido aprobada (HZ-36), igual que DEC-019.
- **Reglas afectadas:** RN-EMP-01, RN-EMP-07, RN-EMP-17, RN-POS-06.

### DEC-030 · "Seleccionada" significa que la empresa quiere continuar con el estudiante fuera de Joby
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-POS-05 y parte de P-POS-04; surgió al revisar procesos con varias etapas
  (entrevistas, pruebas).
- **Decisión:**
  - Se mantienen los estados que el estudiante ve hoy (Enviada, Vista, En revisión, Seleccionada, No
    seleccionada). No se agregan estados para entrevistas ni pruebas.
  - "Seleccionada" (ACEPTADA) significa que la empresa quiere continuar con el estudiante. Entrevistas,
    pruebas, oferta y contratación pasan fuera de Joby (DEC-024); si al final no lo contrata, nada
    cambia en Joby.
  - Joby muestra un texto genérico: "La empresa quiere continuar contigo y te contactará para los
    siguientes pasos" (hoy: "¡Felicidades! Has sido seleccionado/a", `postulaciones.ts:649`).
  - Al seleccionar, el mensaje de la empresa al estudiante es obligatorio y el formulario lo marca así;
    ahí la empresa explica si es entrevista u oferta.
  - El modal de la empresa advierte: "Selecciona a quien quieras contactar para seguir el proceso fuera
    de Joby. Es definitivo."
  - Seleccionar ya no crea una experiencia laboral en el perfil del estudiante (hoy la crea, HZ-61).
    Cómo se registra una experiencia real se decide con HZ-59 y P-GEN-02 (DEC-058: las experiencias se
    quedan como están y se definen después).
- **Motivo:** Joby conecta y registra el resultado; no administra la contratación. Evita que el
  estudiante crea que ya tiene el puesto cuando faltan etapas. Es el patrón de plataformas
  universitarias como Handshake (un estado final y contacto directo con la empresa); Indeed separa
  entrevistas, oferta y contratación en estados distintos, que aquí agregarían trabajo.
- **Alternativas descartadas:** un estado nuevo "Entrevista"; "En proceso" con actualizaciones sin
  cambiar de estado; dos textos fijos que la empresa elige ("Continuar el proceso" / "Ofrecer el
  puesto"), que no es un patrón usado y agrega un dato nuevo, avisos y cambios en la app móvil.
- **Reglas afectadas:** RN-POS-08, RN-POS-11. Crea HZ-61.

### DEC-031 · Los candidatos pendientes se cierran 30 días después de la fecha límite
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (precisada por DEC-071)
- **Pregunta:** P-VAC-02
- **Decisión:** cuando pasa la fecha límite de una vacante (abierta o pausada) y la empresa no decidió:
  - a los 15 días y 3 días antes del cierre, la empresa recibe un recordatorio ("Tienes N candidatos
    sin respuesta en «vacante»"); por correo (DEC-053);
  - al día 30, las postulaciones que sigan ENVIADA, VISTA o EN_REVISION pasan a RECHAZADA ("No
    seleccionada") con un mensaje **de Joby**, no de la empresa: "La convocatoria terminó sin una
    respuesta de la empresa. Te invitamos a seguir postulando", y el estudiante recibe aviso;
  - la vacante sigue VENCIDA; si la empresa la extiende antes del día 30, el plazo se reinicia con la
    nueva fecha; si la extiende después, las postulaciones ya cerradas siguen cerradas;
  - si la empresa está suspendida aplica también DEC-026; se cumple el primer plazo que llegue.
- **Motivo:** ningún estudiante espera indefinidamente (RN-POS-10); mismo plazo que la suspensión
  (DEC-026). LinkedIn cierra sola una vacante gratuita a los 30 días; Indeed marca "respuesta poco
  probable" tras 2 semanas sin actividad; Handshake deja las postulaciones como estaban.
- **Requiere:**
  - la tarea automática diaria (HZ-02), que además marque las vacantes vencidas (hoy solo se marcan al
    abrir la empresa su lista, HZ-12);
  - que el cierre lo firme Joby (hoy el sistema publica sus mensajes como "Mensaje de la empresa" con
    actor EMPRESA, `procesarCierreVacante.ts:152-164`);
  - procesar todas las vacantes pendientes en cada corrida (hoy el trabajo de cierre atiende 25
    postulaciones de una sola vacante por corrida, `procesarCierreVacante.ts:246`).
- **Alternativas descartadas:** solo recordatorios; etiqueta "respuesta poco probable" sin cerrar.
- **Reglas afectadas:** RN-VAC-07, RN-POS-10, RN-EMP-09. Corrige HZ-27.

### DEC-032 · La fecha límite de una vacante es como máximo 90 días
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-VAC-02 (derivada)
- **Decisión:** al crear, editar o extender una vacante, la fecha límite va de mañana a 90 días desde
  ese día. Hoy no hay máximo (`vacanteForm.ts:41-46`).
- **Motivo:** sin máximo, el plazo de 30 días de DEC-031 podría empezar dentro de años; 90 días es un
  cuatrimestre. La empresa puede extenderla otra vez si sigue buscando.
- **Alternativas descartadas:** 120 días; sin máximo.
- **Precisión (PM, 2026-11-09):** al editar, la empresa también puede acortar la fecha límite (HZ-88); el
  rango es el mismo al crear, editar y extender.
- **Reglas afectadas:** RN-VAC-11.

### DEC-033 · Dos acciones: "Pausar" y "Cerrar vacante"
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-067: la gracia se resuelve al cerrar)
- **Pregunta:** P-VAC-01
- **Decisión:**
  - **Pausar** (como hoy): deja de recibir postulaciones, la empresa sigue evaluando y la puede
    reabrir.
  - **Cerrar vacante** (sustituye a "Concluir selección"): cierra la vacante y, **en la misma
    operación**, pasa a RECHAZADA ("No seleccionada") a los pendientes con mensaje y aviso. No depende
    de la tarea automática. La confirmación explica que es definitivo y que los pendientes recibirán
    "No seleccionada".
  - **Se retira "Cerrar recepción"**: hacía lo mismo que pausar, pero sin poder deshacerse.
  - CERRADA significa una sola cosa: la vacante terminó y todos sus candidatos tienen respuesta.
  - Donde otras decisiones dicen "Concluir selección" (DEC-019, DEC-024, DEC-026) se entiende
    "Cerrar vacante".
- **Motivo:** dos botones casi iguales confundían a la empresa, y el estudiante y la lista de la
  empresa no distinguían "recepción cerrada" de "concluida". Una vacante pausada y olvidada no queda
  en el limbo, porque vence en su fecha límite (DEC-031, DEC-032).
- **Ventana de gracia:** como se mantiene (DEC-038), las postulaciones que estén dentro de sus 5
  minutos al cerrar se resuelven al terminar su gracia, como hace hoy el trabajo de cierre.
  **Ajustado por DEC-067:** se resuelven en el mismo momento del cierre.
- **Alternativas descartadas:** mantener las tres acciones con mejores textos.
- **Reglas afectadas:** RN-VAC-05, RN-VAC-06, RN-POS-08, RN-EMP-07, RN-EMP-09, RN-POS-10.

### DEC-034 · Con postulantes no cambian las condiciones de la vacante
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-VAC-03
- **Decisión:**
  - Editar exige empresa APROBADA, igual que crear, reabrir y extender.
  - Si la vacante tiene postulaciones (sin contar las canceladas), no se pueden cambiar sueldo,
    modalidad, estado y municipio, horario ni tipo de contrato. Se pueden cambiar título, descripción,
    requisitos (habilidades e idiomas) y fecha límite, esta dentro del máximo de DEC-032.
  - Para cambiar condiciones, la empresa cierra la vacante y publica otra.
  - No hay avisos de edición: como las condiciones no cambian, lo que el estudiante ve en "Detalles"
    (la vacante actual) coincide con lo que aceptó al postular.
- **Motivo:** la industria permite editar casi todo (LinkedIn, Get on Board), pero recomienda cerrar y
  publicar otra ante cambios grandes; bloquear es lo más simple y evita que un estudiante vea, sin
  aviso, un sueldo o una modalidad distintos (HZ-62).
- **Alternativas descartadas:** editar todo y avisar mostrando las condiciones originales; como hoy.
- **Confirmada (2026-10-23):** el PM la revisó frente a dejarla como hoy y la mantiene: el bloqueo del
  tipo de contrato ya existe y extenderlo a las demás condiciones es poco trabajo.
- **Reglas afectadas:** RN-VAC-01, RN-VAC-09. Corrige HZ-42 y HZ-62.

### DEC-035 · Una vacante se elimina solo si no tiene historial
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-VAC-04
- **Decisión:** se mantiene la regla de hoy (sin postulaciones, chats, publicaciones ni avisos
  relacionados; si no, se cierra). Además, el botón "Eliminar Vacante" solo aparece cuando de verdad
  se puede borrar (hoy aparece con publicaciones o chats y falla) y eliminar exige empresa APROBADA.
- **Motivo:** el historial de postulaciones no se pierde; borrar una vacante sin uso no daña a nadie.
- **Alternativas descartadas:** no permitir eliminar nunca.
- **Reglas afectadas:** RN-VAC-01, RN-VAC-08.

### DEC-036 · Las vacantes son públicas, pero no se indexan en buscadores
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (ampliada por DEC-072)
- **Pregunta:** P-VAC-06
- **Decisión:** el catálogo `/vacantes` y el detalle (perfil público de la empresa con la vacante) se
  siguen viendo sin cuenta; postular exige sesión (D-01). Esas páginas piden a los buscadores no
  indexarlas (`noindex`); la portada sí se indexa.
- **Motivo:** el estudiante explora antes de registrarse y las empresas ven cómo se publica; pero solo
  la comunidad UT puede postular (DEC-004), así que llegar desde Google no le sirve a nadie de fuera.
  Hoy no hay `robots`, sitemap ni `noindex`.
- **Alternativas descartadas:** públicas e indexables (como hoy); solo con cuenta.
- **Precisión (PM, 2026-11-09):** la cartelera `/tv` también lleva `noindex`.
- **Reglas afectadas:** RN-VAC-03.

### DEC-037 · Al seleccionar, la empresa ve el correo y el teléfono del estudiante; no se abre chat
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (precisada por DEC-069 y el 2026-11-12)
- **Pregunta:** P-POS-07
- **Decisión:**
  - Al seleccionar a un candidato, su expediente muestra a la empresa el correo de la cuenta del
    estudiante y, si lo registró, su teléfono. Antes de seleccionar no los ve.
  - Se agrega al perfil del estudiante un campo opcional "Teléfono de contacto".
  - El modal de postular avisa: "Si la empresa te selecciona, verá tu correo y tu teléfono".
  - Seleccionar no crea invitación de chat ni perfiles de comunidad, y no depende de ellos: si
    algo de chat o comunidad falla, la selección no se revierte.
  - Si el chat sigue existiendo por separado ("Invitar a Conversar") se decide en P-GEN-02 (DEC-058:
    se queda como hoy y se define después).
- **Motivo:** "Seleccionada" significa continuar fuera de Joby (DEC-030), y hoy la empresa no tiene
  ningún dato para hacerlo: el expediente no trae correo ni teléfono y el ícono de sobre muestra la
  matrícula (HZ-64). Indeed comparte el teléfono del CV y un correo intermedio al postular; aquí se
  comparte solo al seleccionar. El teléfono cubre el caso de egresados cuyo correo UT se desactive
  (pendiente con Vinculación).
- **Precisión (PM, 2026-11-09):** el teléfono va en el paso 1 de «Editar perfil», en una sección «Contacto».
  El formato es abierto porque hay alumnos de Belice: un `+` opcional y de 7 a 15 dígitos, con espacios,
  guiones o paréntesis. El título del aviso de selección en la campana es provisional.
- **Alternativas descartadas:** solo correo; mantener la invitación de chat automática (el estudiante
  debe aceptarla, el chat no tiene moderación y su falla revierte la selección).
- **Precisión (PM, 2026-11-12, HZ-103):** la empresa ve el CV completo desde que el estudiante postula, con los
  datos que traiga, como en LinkedIn, Indeed u OCC. Joby no modifica el CV, tampoco el que genera, que lleva el
  correo de la cuenta. Lo que espera a la selección es el contacto que agrega Joby: el correo de la cuenta y el
  teléfono del perfil. El modal de postular lo dice: «Si la empresa te selecciona, verá tu correo y tu teléfono.
  Tu CV lo ve desde que te postulas, con los datos que incluya.» (la segunda frase, provisional, KAN-42).
- **Reglas afectadas:** RN-POS-13, RN-POS-15. Corrige HZ-23 y HZ-64.
- **Detalle (2026-10-21):** al borrarse la cuenta (DEC-010), la copia de la postulación tampoco
  conserva el correo ni el teléfono, igual que el nombre y el CV (DEC-009). Con la cuenta dada de baja o
  desactivada, la empresa deja de verlos (DEC-069).

### DEC-038 · El estudiante solo puede editar o cancelar su postulación durante 5 minutos
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-POS-02
- **Decisión:** se mantiene como hoy (D-06): durante 5 minutos después de postular puede editarla,
  cancelarla o reactivarla y la empresa todavía no la ve; después no puede retirarse ni volver a
  postular a esa vacante.
- **Motivo:** decisión del PM; el mecanismo ya funciona y tiene pruebas.
- **Alternativas descartadas:** mantener la gracia y además permitir retirarse mientras esté en
  proceso; quitar la gracia y permitir retirarse mientras esté en proceso.
- **Corregido (2026-11-05, KAN-54):** tras cancelar dentro de la gracia, la vacante mostraba "Solicitud
  Enviada con Éxito" aunque podía volver a postular (HZ-66). Ahora deja postular, y pasada la gracia dice
  «Postulación cancelada» (texto provisional).
- **Reglas afectadas:** RN-POS-03, RN-POS-04. HZ-43 se cierra sin cambio.

### DEC-039 · Para postular se pide ubicación, biografía, una habilidad y un CV
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-POS-03
- **Decisión:** para postular, el perfil **actual** del estudiante debe tener estado y municipio
  elegidos, biografía, al menos una habilidad y un CV. No se exigen foto ni experiencia o proyectos, y no
  hay bloqueo por estatus académico (DEC-013). Se revisa en cada postulación: haber llegado al 100 %
  alguna vez (`perfil_completado_at`) ya no basta. Si falta algo, el aviso enumera solo lo que le
  falta a ese estudiante.
- **Motivo:** la foto no sirve para evaluar; muchos estudiantes no tienen experiencia; y hoy la
  experiencia que se agrega en `/perfil` ni siquiera cuenta (HZ-09). Revisar el perfil actual evita
  postular con el CV borrado.
- **Alternativas descartadas:** solo datos y CV; 100 % como hoy.
- **Reglas afectadas:** RN-POS-01, RN-POS-02. Corrige HZ-40; HZ-09 deja de bloquear la postulación.

### DEC-040 · El mensaje es opcional en "En revisión" y al rechazar, con texto predeterminado
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-POS-04 (completa la parte que DEC-030 dejó abierta)
- **Decisión:**
  - **En revisión:** mensaje opcional; si no escribe, Joby envía "La empresa está revisando tu
    postulación".
  - **Rechazar:** mensaje opcional; si no escribe, Joby envía "Gracias por tu interés. En esta ocasión
    la empresa decidió continuar con otros candidatos".
  - **Seleccionar:** obligatorio (DEC-030).
  - Máximo 1000 caracteres (D-06). El formulario muestra cuál es obligatorio y cuál opcional.
- **Motivo:** menos fricción para la empresa sin dejar al estudiante sin una respuesta respetuosa.
- **Alternativas descartadas:** obligatorio al rechazar; obligatorio siempre (lo que hoy exige el
  servidor sin que el formulario lo indique, HZ-13).
- **Reglas afectadas:** RN-POS-11. Corrige HZ-13.

### DEC-041 · Las postulaciones terminadas salen de "Todas" a los 30 días, pero siguen en su pestaña
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (modifica D-06)
- **Pregunta:** P-POS-06
- **Decisión:** en "Mis postulaciones", las "No seleccionadas" y "Canceladas" dejan de aparecer en la
  pestaña "Todas" a los 30 días de terminar, pero siguen visibles en sus pestañas "No seleccionadas" y
  "Canceladas". El filtro se aplica en la consulta, para que los conteos y "Cargar más" coincidan con lo
  que se muestra. La empresa sigue viendo todas.
- **Motivo:** la vista principal queda limpia y el estudiante conserva su historial; hoy desaparecen por
  completo, los conteos incluyen las ocultas y una página puede salir vacía (HZ-15).
- **Alternativas descartadas:** no ocultar nada; ocultarlas por completo como hoy.
- **Reglas afectadas:** RN-POS-14. Corrige HZ-15.

### DEC-042 · Se mantiene la copia del perfil y del CV; cada CV se guarda una sola vez
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente (precisada por DEC-059 y el 2026-11-12); implementada en KAN-42
- **Pregunta:** P-POS-08
- **Decisión:**
  - Cada postulación conserva la copia del perfil y del CV con que se envió (D-06); la empresa ve eso
    aunque el estudiante cambie su perfil después.
  - Cada archivo de CV se guarda **una sola vez** en la base de datos actual y las postulaciones lo
    referencian, en vez de copiar el PDF en cada una.
  - Las listas (candidatos de la empresa y "Mis postulaciones") no envían el CV al navegador; el PDF se
    abre por una dirección que revisa que quien lo pide sea la empresa de esa postulación, el propio
    estudiante o un admin.
  - Sin servicio de archivos externo por ahora; se puede migrar después sin cambiar esta regla.
- **Motivo:** costo cero para el MVP. Vercel Blob gratuito incluye 1 GB, pero al pasarse se bloquea
  30 días; el plan gratuito de Neon (que sugiere la configuración del repo, sin confirmar en
  producción) da de 0.5 a 1 GB, y hoy un estudiante que postula a 10 vacantes guarda su CV 10 veces.
- **Alternativas descartadas:** servicio de archivos; como hoy; sin copia (perfil actual).
- **Precisión (PM, 2026-11-12, KAN-42):**
  - El CV del perfil también es un archivo; el mismo PDF del mismo estudiante se guarda una vez.
  - El archivo que ya nada usa, ni el perfil ni ninguna postulación, se borra en la misma operación que lo dejó
    sin uso (opción A): al cambiar o quitar el CV del perfil, o al editar la postulación con otro CV. Nadie podía
    abrirlo y ocupa espacio. Nunca se quita la referencia de una postulación.
- **Reglas afectadas:** RN-POS-05. Corrige HZ-16 y HZ-58.

### DEC-043 · No hay límite de postulaciones por estudiante
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-POS-09
- **Decisión:** sin límite de postulaciones activas ni por día en el MVP (como hoy).
- **Motivo:** pocos estudiantes y pocas vacantes; un tope solo agregaría reglas.
- **Alternativas descartadas:** un máximo de postulaciones activas.

### DEC-044 · Se mantiene el aviso de estadía antes de postular
- **Fecha:** 2026-10-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-POS-10
- **Decisión:** en vacantes de estadía, el modal de postular sigue mostrando el aviso de trámites en
  Vinculación Académica con la casilla "Entiendo que…" (D-03). Se corrige el texto de "Acerca de" que dice
  "Los alumnos de los últimos cuatrimestres aplican…" (`AcercaDeClient.tsx:160`), que contradice D-03.
- **Motivo:** informa sin bloquear por estatus académico.
- **Alternativas descartadas:** quitar el aviso.
- **Reglas afectadas:** RN-POS-16.

### DEC-045 · La escuela administra estudiantes y empresas desde su panel; no ve postulaciones
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-ADM-01 (estudiantes, empresas y postulaciones)
- **Decisión:**
  - **Estudiantes** (sección nueva): buscar por nombre, matrícula o correo; ver su ficha (datos de
    cuenta, estatus académico y estado de la cuenta); corregir la matrícula con motivo (DEC-013);
    desactivar y reactivar (DEC-011). No ve sus postulaciones.
  - **Empresas** (la ficha actual): se agregan desactivar y reactivar (DEC-011, DEC-012), cambiar el
    correo de una empresa que perdió el acceso y el nombre comercial (DEC-018), y la lista de sus
    vacantes (DEC-046).
  - **Postulaciones:** la escuela no las ve ni las cierra a mano. Todos los cierres son automáticos:
    desactivación (DEC-011), rechazo (DEC-023), suspensión (DEC-026), vencimiento (DEC-031), "Cerrar
    vacante" (DEC-033) y retiro de una vacante por la escuela (DEC-046).
- **Motivo:** es lo mínimo que exigen decisiones ya tomadas (DEC-011, DEC-012, DEC-013, DEC-018); ver
  las postulaciones de un estudiante se puede agregar después.
- **Alternativas descartadas:** la ficha del estudiante con sus postulaciones (solo lectura); no tener
  sección de estudiantes (obligaba a corregir en la base de datos y a replantear DEC-011 y DEC-013).
- **Reglas afectadas:** RN-ADM-05, RN-ADM-09, RN-CTA-11, RN-CTA-20, RN-EMP-16. Corrige HZ-44 (parte de
  estudiantes) y resuelve la pantalla pendiente de DEC-011 y DEC-013.
- **Precisión (PM, 2026-11-22, KAN-47):** el admin tampoco abre el expediente ni el CV de una postulación escribiendo
  su dirección (`/perfil-estudiante-snapshot/…`, `/api/cv/postulacion/…`): recibe «no encontrado».

### DEC-046 · La escuela ve todas las vacantes y puede retirar una
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-067: la gracia se resuelve al retirar)
- **Pregunta:** P-ADM-01 (vacantes)
- **Decisión:**
  - Lista de todas las vacantes con filtro por empresa y estado; la ficha de la empresa muestra sus
    vacantes. La tarjeta "Vacantes Activas" del Dashboard lleva a esa lista y cuenta lo mismo que ve
    el estudiante.
  - **Retirar vacante:** el admin escribe el motivo (obligatorio). La vacante queda CERRADA y, en la
    misma operación, sus candidatos en proceso (ENVIADA, VISTA, EN_REVISION) pasan a RECHAZADA con el
    mensaje "La vacante ya no está disponible. Te invitamos a seguir postulando" y aviso al
    estudiante; los seleccionados no cambian. La empresa recibe aviso con el motivo y no puede
    reabrirla. Las postulaciones que estén en su ventana de gracia se resuelven en ese mismo momento
    (DEC-067).
  - Las vacantes se siguen publicando sin revisión previa de la escuela.
- **Motivo:** quita una vacante problemática sin suspender a toda la empresa ni dejar candidatos
  esperando, y reutiliza el cierre de DEC-033. Handshake aprueba cada vacante antes de publicarla, pero
  eso agrega trabajo diario a Vinculación y hace esperar a las empresas.
- **Alternativas descartadas:** aprobar cada vacante antes de publicarla; solo ver; nada (hoy);
  bloquear la vacante hasta que la empresa la corrija y la escuela la revise de nuevo.
- **Requiere:** guardar que la vacante la retiró la escuela y su motivo, para mostrárselo a la empresa
  e impedir que la reabra.
- **Precisión (PM, 2026-11-17, KAN-46):** se retira cualquier vacante que todavía no esté concluida: Abierta,
  Pausada o Vencida, y también una que se cerró con el antiguo «Cerrar recepción» y dejó candidatos sin
  respuesta. Es la misma regla de «Cerrar vacante» (DEC-033). Una vacante concluida ya tiene a todos sus
  candidatos respondidos y no se retira.
- **Implementada (KAN-46):** la causa del cierre es `RETIRADA_ESCUELA`; quién, cuándo y el motivo quedan en la
  bitácora (`BitacoraAdmin`, DEC-050), de donde lo lee la empresa. Sin cambio de base.
- **Reglas afectadas:** RN-ADM-06, RN-VAC-12, RN-POS-10. Corrige HZ-44 (parte de vacantes).

### DEC-047 · El admin rechaza solo en revisión y suspende a empresas aprobadas o en correcciones
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-063)
- **Pregunta:** P-ADM-02 (cierra el ❓ de D-05 sobre otros orígenes)
- **Decisión:**
  - **Rechazar:** solo desde PENDIENTE (como hoy).
  - **Suspender:** desde APROBADA y desde REQUIERE_CAMBIOS (DEC-026). En correcciones, solo si la
    empresa ya había sido aprobada: levantar una suspensión la regresa a APROBADA (DEC-022), así que
    suspender a una que nunca fue aprobada la dejaría aprobada sin revisión.
  - **Pedir correcciones:** desde PENDIENTE y APROBADA (como hoy).
  - **Para todo lo demás** (una empresa sin enviar, una en correcciones que nunca corrige, sacar
    definitivamente a una aprobada): Desactivar (DEC-011).
  - La pantalla solo muestra los botones que el servidor acepta en cada estado: se quitan "Prevenir /
    Regresar" y "Rechazar" en SIN_ENVIAR y REQUIERE_CAMBIOS.
  - Una empresa en PENDIENTE que ya había sido aprobada (DEC-029) no se suspende directo: si hace falta
    congelar a sus candidatos, el admin la regresa a correcciones y después la suspende.
- **Motivo:** cambia lo mínimo; Desactivar ya cubre sacar a una empresa desde cualquier estado.
- **Alternativas descartadas:** rechazar también en correcciones y suspender también en revisión;
  ambos botones desde cualquier estado.
- **Requiere:** guardar que la empresa ya había sido aprobada (DEC-019, DEC-050).
- **Implementada (KAN-36):** se guarda `Empresa.primeraAprobacionAt`; la ficha y la lista solo muestran los
  botones que el servidor acepta.
- **Reglas afectadas:** RN-ADM-03, RN-EMP-04. Corrige HZ-34.

### DEC-048 · El superadmin crea y desactiva a los admins desde el panel
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-ADM-04 (ratifica D-09)
- **Decisión:**
  - Hay dos roles: ADMIN y SUPERADMIN (D-09).
  - El superadmin crea admins desde "Personal y Config": correo `@utchetumal.edu.mx`, nombre y si es
    superadmin. El sistema le envía a la persona un enlace para crear su contraseña.
  - No hay contraseñas por defecto: se quitan de `src/scripts/seed-admin.ts` y `prisma/seed.ts`. El
    script solo queda para crear el primer superadmin.
  - El superadmin puede desactivar a un admin: pierde el acceso y sus sesiones, y su historial se
    conserva. No se puede desactivar al último superadmin.
  - Un admin normal no entra a "Personal y Config" ni ve la lista de admins.
- **Motivo:** el personal de Vinculación cambia; hoy no hay forma de quitarle el acceso a quien se va,
  y todos los admins se crean como superadmin con una contraseña conocida.
- **Alternativas descartadas:** seguir creándolos por script sin contraseña fija; roles con permisos
  finos (como Handshake).
- **Reglas afectadas:** RN-ADM-02, RN-CTA-03 (el enlace para crear la contraseña verifica el correo del
  admin). Corrige HZ-19.
- **Precisión (PM, 2026-11-22, KAN-47):**
  - el enlace para crear la contraseña dura 24 horas y sirve una vez; mientras el admin no la cree, el superadmin lo
    puede reenviar;
  - «Mis Datos de Administrador» se queda en «Personal y Config», así que solo el superadmin edita sus datos; un admin
    normal solo completa su perfil la primera vez;
  - propuesta del implementador, en espera del PM: el superadmin también reactiva a un admin desactivado, y nadie se
    desactiva a sí mismo.

### DEC-049 · La moderación de comunidad se documenta como está y se resuelve después
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-ADM-05
- **Decisión:** por ahora no se cambia. Su estado actual queda documentado
  ([`05-administracion.md`](05-administracion.md) §1.5, HZ-26 y HZ-69) y se retoma más adelante,
  junto con lo que se decida de la comunidad (P-GEN-02).
- **Motivo:** el PM prefiere arreglarla después.
- **Riesgo aceptado:** mientras tanto la comunidad sigue abierta para estudiantes y empresas, el admin
  no se entera de los reportes y solo "Ocultar contenido" tiene efecto.
- **Alternativas consideradas:** moderación mínima atada a P-GEN-02; moderación completa; sacarla del
  MVP.
- **Reglas afectadas:** ninguna.

### DEC-050 · Toda acción administrativa queda en una bitácora
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-ADM-06
- **Decisión:**
  - Cada acción de un admin (sobre empresas, estudiantes, vacantes, admins y moderación) guarda quién,
    cuándo, qué acción, sobre quién o qué, el motivo y el estado antes y después.
  - También se registran el envío de la solicitud de la empresa y las acciones automáticas, como
    "Sistema" (hoy los cambios automáticos de una postulación aparecen como "ADMIN" sin nombre).
  - Incluye lo ya decidido: quién aprobó (DEC-019), las revisiones y descargas de la CSF (DEC-021) y el
    cambio de responsable (DEC-018).
  - Los registros no se editan ni se borran, y se conservan aunque la cuenta se borre, sin datos
    personales.
  - Solo la ven los admins. La empresa sigue viendo el motivo, no el nombre del admin.
- **Motivo:** la guía de registros de OWASP pide registrar todas las acciones de administradores y de
  gestión de usuarios (cuándo, quién, qué); hoy la aprobación y las descargas de la CSF no dejan rastro.
- **Alternativas descartadas:** completar solo el historial de empresas; dejarlo como hoy.
- **Reglas afectadas:** RN-ADM-07, RN-EMP-12. Corrige HZ-36.
- **Precisión (PM, 2026-11-22, KAN-47):** sin pantalla de toda la bitácora, solo lo necesario: las acciones se guardan
  y las de una empresa se ven en el «Historial de la cuenta» de su ficha; el «Historial de Ping-Pong» sigue igual.
  Lo automático que queda como «Sistema» (propuesta del implementador): vencer una vacante, cerrarla a los 30 días de
  una suspensión, borrar una cuenta con la baja programada y borrar una CSF que no se envió. La limpieza (registros sin
  verificar, contadores de intentos, cambios de correo vencidos) no se registra. Los cierres automáticos de una
  postulación quedan como SISTEMA en su propio historial (`PostulacionEvento`), no en la bitácora.

### DEC-051 · No se promete un plazo de revisión; se mide la espera
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-ADM-07
- **Decisión:** no se promete un plazo. Se guarda la fecha en que la empresa envía su solicitud: la
  empresa ve "Enviada el <fecha>" en su panel y el admin ve cuántos días lleva cada solicitud, con la
  lista ordenada de la más antigua a la más reciente. Con datos reales se decide si se publica un
  plazo.
- **Motivo:** no hay datos para comprometer un plazo; según Handshake, la mayoría de las escuelas
  decide en 1 a 5 días hábiles.
- **Nota:** la app ya no promete "24–48 horas hábiles"; la frase se quitó el 2026-09-27 (commit
  `59604ad`).
- **Alternativas descartadas:** publicar "hasta 5 días hábiles"; no prometer ni medir (hoy).
- **Reglas afectadas:** RN-ADM-10.
- **Cómo quedó (KAN-47):** `Empresa.solicitudEnviadaAt` se guarda en cada envío o reenvío; los días de espera se
  cuentan en fechas de Chetumal (DEC-061) y se ven en la pestaña «Pendientes».

### DEC-052 · Los correos salen al momento; una tarea diaria hace lo programado
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-067 y DEC-068)
- **Pregunta:** P-NOT-02
- **Decisión:**
  - Cada correo se manda justo después de la acción que lo causa (con `after()` de Next.js), sin hacer
    esperar al usuario. Si falla, queda en la cola (`OutboxEvento`) y la tarea diaria lo reintenta.
  - Una **tarea diaria** (Vercel Cron, una vez al día) hace lo que ninguna acción de una persona
    dispara: purga de registros sin verificar (DEC-006), borrado de cuentas dadas de baja (DEC-010),
    borrado de CSF nunca enviadas (DEC-021), cierre de procesos de empresas suspendidas (DEC-026),
    vacantes vencidas con sus recordatorios y su cierre (DEC-031), el resumen diario a las empresas
    (DEC-053) y los reintentos. Cada corrida procesa todo lo pendiente, no 25 elementos.
  - Nada que el usuario espera ver al momento depende de la tarea: los avisos en la app y los cierres
    que hace una persona ("Cerrar vacante", retirar una vacante) ocurren en la misma operación.
  - Las postulaciones que estaban en su ventana de gracia cuando se cerró la vacante (DEC-033, DEC-046)
    se resuelven en la siguiente corrida diaria.
- **Motivo:** el plan gratuito de Vercel solo permite tareas diarias (con hora aproximada dentro de la
  hora indicada); con el diseño de hoy, una corrida diaria mandaría 25 correos al día y los avisos
  llegarían hasta un día tarde. `after()` ya existe en la versión de Next.js de Joby.
- **Alternativas descartadas:** cola con tarea frecuente (requiere Vercel Pro o un programador
  externo); cola con tarea diaria (hoy).
- **Pendiente:** la hora de la corrida depende de la zona horaria (P-GEN-03). **Resuelto
  (2026-10-21):** entre la 1:00 y las 2:00 a.m. de Chetumal (DEC-061).
- **Reglas afectadas:** RN-NOT-01, RN-NOT-02, RN-NOT-09. Corrige HZ-02.

### DEC-053 · Qué va por correo y qué solo en la app
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente (ajustada por DEC-068)
- **Pregunta:** P-NOT-01
- **Decisión:**
  - **Estudiante:**
    - su cuenta (código, recuperación, cambios de seguridad, baja, reactivación): correo, como hoy;
    - "Seleccionada" y "No seleccionada", por cualquier causa: campana y correo;
    - "En revisión": solo campana.
  - **Empresa:** se agrega una campana a su panel, donde ve todos sus avisos.
    - Postulaciones nuevas: campana al terminar la gracia y **un correo al día** con el total, solo si
      hubo (lo manda la tarea diaria).
    - Por correo: los cambios de su cuenta (aprobada, correcciones, rechazada, suspendida, reactivada,
      desactivada), la vacante retirada por la escuela (DEC-046) y los recordatorios de candidatos sin
      respuesta (DEC-031).
  - **Chat:** como hoy, un correo por mensaje si el destinatario no lo leyó en el último minuto (si el
    chat sigue; se define en P-GEN-05).
  - **Admins:** DEC-055 y DEC-056.
- **Motivo:** el estudiante recibe por correo lo que cambia su situación; la empresa no recibe un
  correo por cada postulación, lo que cuida la cuota de Resend (plan gratuito: 100 al día y 3,000 al
  mes, compartidos con los códigos de registro).
- **Riesgo aceptado:** los correos de chat no tienen límite y pueden agotar la cuota diaria (HZ-70).
- **Alternativas descartadas:** todo cambio de estado por correo; ningún correo del flujo; un correo
  por postulación a la empresa; postulaciones nuevas sin correo; un correo de chat por conversación al
  día; sin correos de chat.
- **Precisión (PM, 2026-11-22, KAN-43):**
  - el resumen diario es sin IA, un conteo con la plantilla de correo de Joby; cuenta las postulaciones que
    terminaron su gracia desde el resumen anterior y siguen sin abrir, y si no hubo no se manda;
  - tiene su propio interruptor, `INTERRUPTOR_RESUMEN_POSTULACIONES`, que viene encendido, para apagarlo si la
    universidad no lo quiere;
  - el recordatorio de acreditación a la empresa y la insignia al estudiante van solo a la campana, sin correo
    (la acreditación de experiencias se queda, DEC-058).
- **Reglas afectadas:** RN-NOT-02, RN-NOT-03, RN-NOT-06, RN-NOT-08, RN-NOT-11, RN-EMP-06. Corrige HZ-72
  (empresa).

### DEC-054 · Pausas, vencimientos, correcciones y suspensiones solo se ven en la postulación
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-NOT-03
- **Decisión:** cuando la vacante se pausa o vence, o la empresa queda en correcciones (DEC-019) o
  suspendida (DEC-026), el estudiante lo ve como etiqueta o mensaje neutro en su postulación, sin aviso
  en la campana ni correo. Recibe aviso (campana y correo) cuando su postulación se cierra (DEC-053).
- **Motivo:** el estudiante no tiene nada que hacer en esos casos; avisarle solo genera ruido y
  preguntas a la escuela.
- **Alternativas descartadas:** aviso en la campana en correcciones y suspensión; campana y correo para
  todo.
- **Reglas afectadas:** RN-NOT-04, RN-VAC-05.

### DEC-055 · Cada solicitud de empresa avisa por correo a todos los admins
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-NOT-04
- **Decisión:** cuando una empresa envía o reenvía su solicitud, todos los admins reciben un correo en
  ese momento y un aviso en una campana nueva del panel admin.
- **Motivo:** la escuela se entera sin tener que entrar al panel; las solicitudes son pocas.
- **Alternativas descartadas:** campana y un correo diario solo si hay pendientes; solo campana.
- **Precisión (PM, 2026-11-22, KAN-43):** «todos los admins» son los activos; no los desactivados ni los que todavía
  no crean su contraseña.
- **Reglas afectadas:** RN-NOT-05, RN-NOT-08, RN-ADM-08. Corrige HZ-72 (admin).

### DEC-056 · Las consultas del Centro de ayuda llegan a una bandeja del panel admin
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (hallazgo HZ-68; acuerdo D-08)
- **Decisión:** las consultas aparecen en una bandeja del panel admin con el correo de quien escribió,
  para responderle desde el correo, y se pueden marcar como atendidas. Igual que las solicitudes de
  empresa (DEC-055), cada consulta manda un correo a todos los admins y un aviso a su campana.
- **Motivo:** el formulario promete "Recibirás respuesta al correo que indiques" y hoy nadie lo lee;
  DEC-023 manda ahí a las empresas rechazadas.
- **Alternativas descartadas:** solo correo a una dirección de Vinculación; ambas; solo campana y
  bandeja sin correo.
- **Reglas afectadas:** RN-NOT-10. Corrige HZ-68.
- **Precisión (PM, 2026-11-23, KAN-44):**
  - **Límite:** 3 consultas por correo en 24 horas y 10 por conexión por hora. La conexión es más holgada porque en
    la red de la UT muchos alumnos salen por la misma IP.
  - **Tope diario:** solo las primeras 20 consultas del día mandan correo; las demás llegan a la bandeja y a la
    campana. Así, aunque alguien llene el formulario desde muchas redes, no gasta la cuota que usan los códigos de
    registro (DEC-066).
  - **Bitácora:** marcar como atendida queda en la bitácora (DEC-050), y la consulta dice quién y cuándo.
  - **Archivo:** no se borra nada. «Atendidas» funciona como archivo y una consulta se puede regresar a
    «Pendientes». Cuánto tiempo se conservan se decide con Vinculación y el aviso de privacidad.
  - **Avisos:** solo a los admins activos, como las solicitudes (precisión de DEC-055).

### DEC-057 · Se quitan los interruptores de alertas hasta que existan
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-NOT-05
- **Decisión:** se quitan del registro los interruptores "Alertas inteligentes de vacantes afines"
  (estudiante) y "Avisos sobre candidatos altamente calificados" (empresa), que vienen activados y no
  hacen nada. Con Vinculación se quita también la promesa del aviso de privacidad. En el MVP no hay
  preferencias de correo: los de cuenta y los de la postulación siempre se envían. El código de alertas
  queda sin usar hasta que se decida activarlas.
- **Motivo:** no prometer algo que no existe; un interruptor activado por defecto y sin forma de
  cambiarlo no es una preferencia real.
- **Alternativas descartadas:** activar las alertas con opción para desactivarlas; dejarlo como está.
- **Reglas afectadas:** RN-NOT-07. Corrige HZ-73.

### DEC-058 · Funciones extra: cuáles siguen, cuáles se congelan y cuáles se definen después
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente (precisada por DEC-064, DEC-065, el
  PM el 2026-11-03: interruptores encendidos por defecto, y DEC-085: los testimonios se apagan con un interruptor
  que viene apagado)
- **Pregunta:** P-GEN-02
- **Decisión:**
  - **Activas en el MVP:** perfil público del estudiante `/p` (con DEC-059), generador de CV sin IA
    ("Magic Resume"), app móvil con `/api/v1` y pantalla TV (`/tv`; `/test-slide` se retira, HZ-17). El
    CV con IA también entra, entre lo último (DEC-060).
  - **Se congelan con interruptor:** reloj (sección de Configuración, `/reloj` y `/api/smartwatch/*`) y
    suscripciones (hoy ya apagadas).
  - **Se quedan como están y se definen después:** comunidad, chat, testimonios, experiencias e
    insignias, y recomendaciones de vacantes. Siguen funcionando; su estado y sus defectos quedan
    documentados ([`08-transversal.md`](08-transversal.md) y `hallazgos.md`). DEC-037 sigue vigente: al
    seleccionar no se abre chat; "Invitar a Conversar" se queda como hoy.
  - **Cómo se congela:** un interruptor por función (variable de entorno), apagado para las
    congeladas. Oculta menús y botones, sus páginas responden "no encontrado" y sus acciones y APIs se
    niegan. El código se conserva (DEC-001) y se reactiva una por una.
- **Motivo:** el PM prefiere definir después las funciones sociales y de trayectoria; el reloj no
  funciona hoy y expone APIs públicas.
- **Alternativas descartadas:** congelar todo lo que no sea núcleo (recomendación original); solo
  ocultar menús (las páginas y APIs seguirían respondiendo).
- **Precisión (2026-11-03):** los interruptores vienen **encendidos**, también los del reloj y las
  suscripciones (cambia "apagado para las congeladas"). Si su variable no existe o tiene otro valor, la
  función sigue como hoy; solo la apaga un valor explícito: `false`, `0`, `off`, `no` o `apagado`, sin
  distinguir mayúsculas. Para congelar el reloj y las suscripciones hay que poner `INTERRUPTOR_RELOJ` e
  `INTERRUPTOR_SUSCRIPCIONES` en apagado en cada entorno (Vercel). Las variables están en el
  `README.md` y se leen en `src/lib/interruptores.ts` (KAN-30).
- **Precisión (PM, 2026-11-24):** el chat y la comunidad, que estaban «como están, se definen después», se apagan con
  su interruptor hasta que se definan, para no lanzar con sus defectos conocidos: un documento revocado sigue llegando
  (HZ-74), cada mensaje manda un correo (HZ-70) y el tiempo real no funciona en Vercel (HZ-24). Sus interruptores
  vienen **apagados**, como los testimonios (DEC-085), y se encienden con `true`. Las experiencias e insignias y las
  recomendaciones siguen visibles. Detalle en RN-GEN-01.
- **Reglas afectadas:** RN-GEN-01, RN-POS-13, RN-NOT-11. Relacionado: HZ-22 a HZ-26, HZ-59 a HZ-61, HZ-69, HZ-70,
  HZ-74 a HZ-83.

### DEC-059 · El perfil público muestra el CV solo si el estudiante lo elige; nunca la matrícula
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente (precisada: el CV se sirve con permiso)
- **Pregunta:** — (hallazgo HZ-75, al mantener `/p` en DEC-058)
- **Decisión:** el perfil público `/p` nunca muestra la matrícula. El CV solo aparece si el estudiante
  activa un interruptor nuevo, "Compartir mi CV", apagado por defecto. Se corrige el texto de
  Configuración que dice "matrícula y CV nunca se exponen".
- **Motivo:** hoy publica ambos aunque Configuración promete lo contrario; la matrícula es un dato
  institucional (DEC-013) y el CV tiene datos personales.
- **Alternativas descartadas:** nunca mostrar el CV; seguir mostrando ambos y cambiar el texto.
- **Reglas afectadas:** RN-GEN-03. Corrige HZ-75.
- **Detalle (2026-10-21):** el CV del perfil público se sirve por la misma ruta con permiso de DEC-042
  (el permiso es "Compartir mi CV" activado y la cuenta ACTIVA, DEC-069), no incrustado en la página.
  `/p` no se indexa (DEC-072).
- **Precisión (PM, 2026-11-20, KAN-39):** lo público del estudiante lo decide un solo interruptor, «Compartir mi
  Perfil». «Visibilidad Pública en Internet», en Configuración, sobraba y se quita (la columna
  `PerfilComunidad.mostrarEnInternet` queda sin uso).
- **Implementada (KAN-39):** `/p` usa un enlace firmado, no muestra la matrícula y abre el CV en
  `/api/cv/publico/<enlace>` con «Compartir mi CV» (apagado) y la cuenta activa.

### DEC-060 · El CV con IA entra al MVP entre lo último y necesita un interruptor
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (al mantenerlo en DEC-058)
- **Decisión:** el CV con IA (importar CV, asistente y "optimizar") se intentará sacar en el MVP, entre
  las últimas tareas. Por ahora se documenta como está y se crea un interruptor (variable de entorno)
  para apagarlo. El límite de uso y la corrección de sus defectos se deciden cuando se trabaje
  (HZ-77).
- **Motivo:** decisión del PM; el interruptor permite cortar el costo o un problema sin desplegar
  código.
- **Precisión (2026-10-28):** el interruptor (encendido/apagado) entra al MVP desde el principio; hoy
  no existe y el CV con IA está siempre encendido. Corregir el CV con IA es de lo último del MVP, con la
  meta de lanzarlo **encendido**; si no da tiempo, se lanza **apagado**. Antes de encenderlo se valoran
  su costo, lo pesado que es para el servidor y los datos del estudiante que envía al proveedor de IA, y
  se corrigen los defectos de HZ-77 (sin límite de uso, sin control de rol, vacía la biografía y las
  habilidades).
- **Precisión (2026-11-03):** si `INTERRUPTOR_CV_IA` no existe, el CV con IA queda **encendido**, como
  hoy; se apaga con un valor explícito (`false`, `0`, `off`, `no` o `apagado`, como en DEC-058). Cómo se
  lanza sigue igual: encendido si KAN-48 termina a tiempo; si no, se pone la variable en apagado.
  Apagado oculta "Importar datos desde mi CV con IA", "Importar datos desde CV" y "Asistente", y
  niega `/api/cv-upload`, `/api/cv-assistant`, `/api/cv-optimize` y `/api/perfil/importar-ia` (KAN-30).
- **Precisión (PM, 2026-11-23; KAN-48):**
  - **Límite provisional:** 3 análisis de CV al mes y 4 mensajes al asistente al día por estudiante, «si es la versión
    gratis; después evaluaremos». Cada uso guarda sus tokens en `AIUsageLog`, para evaluarlo.
  - **Importar:** reemplaza con un aviso claro. La biografía y las habilidades nunca quedan vacías; por propuesta del
    implementador, tampoco otra sección que llegue vacía.
  - **`cv-optimize`:** se quitó porque nada lo usaba.
  - **Aviso de privacidad:** queda pendiente, «dado que no estamos totalmente seguros que IA se usará». Mientras no se
    decida, en producción va `INTERRUPTOR_CV_IA=apagado` (ticket 28).
- **Pendiente para cuando se encienda:** mencionar al proveedor de IA en el aviso de privacidad (con Vinculación,
  DEC-076).
- **Hecho (DEC-093, 2026-11-30):** con el interruptor encendido, el aviso nombra al proveedor (MiniMax) y los términos
  dicen que las sugerencias son orientativas; apagado, no lo mencionan.
- **Alternativas consideradas:** límite mensual (3 importaciones al mes y 20 mensajes del asistente al
  día); sin límite midiendo el consumo; como hoy.
- **Reglas afectadas:** RN-GEN-02. Relacionado: HZ-77.

### DEC-061 · Zona horaria de Chetumal; la fecha límite incluye el día completo
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-GEN-03
- **Decisión:**
  - La zona oficial es `America/Cancun` (Chetumal, UTC−5 todo el año) para todo: catálogo, postular,
    vencimiento, fechas en pantallas y correos, el "mínimo mañana" al crear una vacante y la tarea
    diaria.
  - Una vacante recibe postulaciones hasta las 23:59:59 de su fecha límite, hora de Chetumal.
  - La tarea diaria (DEC-052) corre entre la 1:00 y las 2:00 a.m. de Chetumal (06:00 UTC; Vercel
    garantiza la hora, no el minuto).
- **Motivo:** hoy el código usa la hora del servidor (UTC en Vercel): el catálogo oculta la vacante el
  día anterior a las 19:00 de Chetumal y postular acepta hasta las 18:59 del día límite; son dos reglas
  distintas (HZ-12).
- **Alternativas descartadas:** hora del servidor (hoy).
- **Convención (2026-10-21, verificación):** los plazos en días (DEC-006, DEC-010, DEC-021, DEC-026,
  DEC-031) se cuentan en fechas de Chetumal y se cumplen en la primera corrida diaria cuya fecha sea
  igual o posterior a la de inicio más N días; hasta esa corrida siguen valiendo la reactivación y el
  levantamiento de la suspensión.
- **Precisión (2026-11-03):** una sola hora oficial aunque la empresa o el estudiante estén en otra
  ciudad; junto a la fecha límite se indica «hora de Chetumal» (por confirmar con el PM).
- **Reglas afectadas:** RN-VAC-04, RN-NOT-09, RN-GEN-04. Corrige HZ-12.

### DEC-062 · Tickets por sección, pocos y detallados; sin épicas por ahora
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Reemplazada por DEC-077
- **Pregunta:** P-GEN-01
- **Decisión:** la meta es terminar en alrededor de un mes. Los tickets se agrupan por sección o
  función: cada uno puede abarcar varias reglas y hallazgos relacionados, con una guía aproximada de
  3 a 4 tickets por función (no es regla). Cada ticket explica con más detalle cómo proceder, en vez de
  subdividirlo. No se usan épicas por ahora. Los tickets se crean cuando el PM lo pida.
- **Motivo:** iterar rápido; las épicas y la subdivisión fina se sienten lentas para el plazo.
- **Alternativas descartadas:** épicas por etapa con etiquetas de dominio; solo épicas por etapa;
  épicas por dominio.
- **Reglas afectadas:** proceso (plantilla de ticket en `README.md`).

### DEC-063 · Levantar una suspensión regresa al estado desde el que se suspendió
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia: DEC-047 contra DEC-022)
- **Decisión:** al suspender se guarda el estado de origen. Al levantar la suspensión, una empresa que
  venía de APROBADA vuelve a APROBADA (DEC-022) y una que venía de REQUIERE_CAMBIOS vuelve a
  REQUIERE_CAMBIOS, donde termina de corregir y reenvía. En ambos casos sus procesos congelados
  continúan.
- **Motivo:** con DEC-022 tal como estaba, una empresa suspendida en correcciones volvía aprobada sin
  haber corregido nada.
- **Alternativas descartadas:** volver siempre a APROBADA; no permitir suspender en correcciones.
- **Implementada (KAN-36):** se guarda `Empresa.estatusAntesDeSuspension` al suspender.
- **Reglas afectadas:** RN-EMP-04, RN-EMP-10, RN-ADM-03. Ajusta DEC-022, DEC-026 (punto 2) y DEC-047.

### DEC-064 · Las restricciones por estado también aplican a chat y comunidad, en web y en la app
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia: DEC-058 contra DEC-019, DEC-026 y DEC-029)
- **Decisión:** que chat y comunidad se queden "como están" (DEC-058) significa sin funciones nuevas.
  Las restricciones por estado de la empresa y de la cuenta sí se implementan en ellos: en
  correcciones la empresa puede escribir por chat (DEC-019); en revisión tras haber estado aprobada no
  chatea (DEC-029); suspendida, el chat es de solo lectura y no comenta ni da "me gusta" (DEC-026); una
  cuenta desactivada no aparece (DEC-011, DEC-069). Aplican en la web y en la app (`/api/v1`), donde
  rigen las mismas reglas del núcleo que en la web (sesión e intentos, DEC-007; estado de la cuenta,
  DEC-011 y DEC-014; aviso de estadía, DEC-044).
- **Motivo:** sin esto, las decisiones sobre empresas no aprobadas no se cumplirían en las funciones
  que siguen abiertas.
- **Alternativas descartadas:** diferir esas restricciones hasta definir chat y comunidad.
- **Precisión (2026-10-28):** la parte del chat queda en pausa hasta P-GEN-05 (el chat se define al
  completar el MVP); la de comunidad sigue.
- **Reglas afectadas:** RN-EMP-07, RN-EMP-08, RN-EMP-17, RN-CTA-10, RN-CTA-11, RN-CTA-18. Relacionado:
  HZ-25, HZ-28, HZ-60.

### DEC-065 · Joby no crea ni acredita experiencias por su cuenta
- **Fecha:** 2026-10-21 (decidida el 2026-10-28) · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia: DEC-030 contra DEC-058)
- **Decisión (2026-10-28):** se elimina la creación automática de experiencias.
  - Seleccionar a un candidato solo deja registro de que fue seleccionado (el estado de la postulación
    y su historial). El proceso en Joby termina ahí (DEC-030); Joby no maneja los pasos que siguen.
  - La experiencia la crea el estudiante si quiere, y puede pedirle a la empresa que la confirme
    (`solicitarConfirmacionEmpresaAction`, como hoy).
  - Nada se acredita solo: sin la confirmación de la empresa o de la escuela, una experiencia no recibe
    insignia.
  - Se quita la creación al abrir "Acreditaciones" de la empresa (`confirmacion.ts:213-258`), la
    creación al abrir `/perfil` (`acreditaciones.ts:116-139`) y la acreditación automática tras 3
    recordatorios (`acreditaciones.ts:158-170`), que hoy solo aplica a esas experiencias. El modelo
    `ExperienciaEstudiante` se conserva: también es la trayectoria del CV y la copia al postular.
- **Antes (2026-10-21):** se dejó como estaba para decidir al final; el PM anotó que debería eliminarse.
  La función ya estaba en el código (desde 2026-09-22) y no se había aprobado.
- **Motivo:** "Seleccionada" no significa contratado. Un seleccionado al que no contrataron acababa con
  una experiencia "actual" en esa empresa y, hacia el día 34, acreditada sin que nadie la confirmara.
- **Alternativas descartadas:** dejarlo como hoy hasta redefinir experiencias.
- **Reglas afectadas:** RN-POS-08, RN-POS-11 (completa DEC-030). Corrige HZ-61; precisa HZ-79.

### DEC-066 · Los correos se envían con ZeptoMail, de pago por uso
- **Fecha:** 2026-10-21 (decidida el 2026-10-28) · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia: DEC-053 y DEC-056 contra la cuota de Resend)
- **Decisión (2026-10-28):** Joby deja Resend y envía sus correos con ZeptoMail (Zoho).
  - Pago por uso, sin mensualidad: un crédito son 10,000 correos y dura 6 meses. Sitios de terceros lo
    listan en unos US$2.50; el precio se confirma al comprar.
  - Al crear la cuenta da un crédito gratis válido 1 mes, con tope de 100 correos al día. Para seguir
    enviando y comprar créditos, Zoho revisa la cuenta (formulario de validación; según su comunidad,
    unos 2 días hábiles). La revisión y la compra del primer crédito se hacen antes del lanzamiento.
  - Hay que verificar el dominio `jobychetumal.online` en ZeptoMail (registros DNS) y cambiar el envío
    en `src/lib/mail.ts` y en `src/actions/registroEmpresa.ts:181`, que llama a Resend directo.
  - Cada destinatario cuenta como un correo: un aviso a 3 admins gasta 3.
- **Antes (2026-10-21):** se documentó el riesgo de la cuota y se dejó para después.
- **Motivo:** el proyecto tiene un presupuesto de unos US$20 al mes para todos sus servicios. El plan
  gratuito de Resend (100 al día, compartidos con los códigos de registro) no alcanza para un día con
  muchos registros, y Resend Pro cuesta US$20 al mes por sí solo.
- **Después de la revisión (2026-10-28):** según la ayuda de Zoho, no hay tope por hora ni por día
  (solo se restringe si se violan sus términos). Cada agente de envío acepta un tope diario propio
  ("Sending limits"), útil para no gastar de más si algo falla.
- **Durante el desarrollo (2026-10-29):** se sigue con Resend. Todo correo nuevo usa `sendEmail` de
  `src/lib/mail.ts`, para que el cambio a ZeptoMail (ticket 4 de [`tickets.md`](tickets.md)) solo toque
  ese archivo y el envío directo de `registroEmpresa.ts:181`. El cambio se hace antes de que haya
  usuarios reales.
- **Tope diario (2026-10-30):** el agente de envío de ZeptoMail tiene un tope de 1,000 correos al día
  ("Sending limits"); en el peor caso son unos US$7.50 al mes.
- **Implementado (2026-11-23, KAN-29):** Joby envía con el API de ZeptoMail, que desde septiembre de 2026 se llama
  Zoho CPaaS (`https://cpaas.zoho.com/v1.1/email`, configurable con `ZEPTOMAIL_API_URL`). Se quitaron Resend y su
  variable; después se dejó Resend de respaldo (ver abajo). Respuestas del PM:
  - **Respuestas a los correos:** se pierden (`no-reply@` no tiene buzón); las dudas van al Centro de ayuda.
  - **Remitente:** «Joby» en todos los correos.
  - **Resend:** «no importa, nada de esto está en producción real»; se quitó como pedía el ticket. ZeptoMail deja
    enviar antes de validar la cuenta, con un tope diario, y eso alcanza para la presentación.
- **Resend de respaldo (PM, 2026-11-23):** al dar de alta la cuenta, Zoho no dejó agregar `jobychetumal.online`
  (`TM_3601 / DE_150`, «Antispam validation failed for your domain»). Es un bloqueo que solo libera su soporte, y se le
  escribió ese mismo día. Para seguir probando los correos mientras tanto, el PM pidió no dejar Joby sin envío:
  - `sendEmail` usa ZeptoMail si hay `ZEPTOMAIL_TOKEN`; si no, Resend si hay `RESEND_API_KEY`, por su API y sin el
    paquete `resend`;
  - el resto no cambia (plantilla, envío al momento, clave antiduplicados);
  - cuando ZeptoMail funcione, basta poner su clave, que tiene prioridad; después se quitan `RESEND_API_KEY` y el
    respaldo (`src/lib/correo/resend.ts` y `proveedor.ts`);
  - con Resend sigue el tope de su plan gratis: 100 correos al día.
- **Pasos del PM en ZeptoMail:**
  1. crear la cuenta;
  2. verificar `jobychetumal.online` con su TXT de DKIM y su CNAME de rebotes en el DNS de Hostinger;
  3. crear el Agent con el remitente `no-reply@`;
  4. poner su clave en `ZEPTOMAIL_TOKEN`;
  5. llenar el formulario de validación;
  6. poner el tope de 1,000 al día;
  7. comprar el primer crédito antes del lanzamiento.

  No depende de dónde se aloje Joby (P-GEN-06).
- **Pendiente:** confirmar el precio del crédito al comprarlo. El límite de envíos del Centro de ayuda
  quedó en KAN-44 (precisión de DEC-056, 2026-11-23).
- **Alternativas descartadas:** Resend Pro (US$20 al mes); seguir en el plan gratuito de Resend; Brevo
  gratuito (300 al día, sigue con tope diario); Amazon SES (más configuración).
- **Reglas afectadas:** ninguna (cambia el proveedor, no qué se envía). Relacionado: HZ-68, HZ-70; el
  chat se define en P-GEN-05.

### DEC-067 · Las postulaciones en gracia se resuelven al cerrar o retirar la vacante
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia: DEC-033 contra DEC-052)
- **Decisión:** al presionar "Cerrar vacante" (DEC-033) o al retirarla la escuela (DEC-046), también las
  postulaciones que siguen en sus 5 minutos de gracia pasan a RECHAZADA en ese momento, con el mismo
  mensaje y aviso. La vacante queda CERRADA con todos sus candidatos respondidos; ya no esperan a la
  tarea diaria.
- **Motivo:** CERRADA significa que todos tienen respuesta (DEC-033); con la tarea diaria quedaban hasta
  24 horas pendientes.
- **Alternativas descartadas:** resolverlas en la siguiente corrida diaria (DEC-052).
- **Reglas afectadas:** RN-VAC-06, RN-VAC-12, RN-NOT-09, RN-ADM-06.

### DEC-068 · La campana de la empresa cuenta las postulaciones al abrirla
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia: DEC-053 sin mecanismo a los 5 minutos)
- **Decisión:** el aviso de "postulación nueva" no se crea con una tarea: al abrir su panel, la campana
  de la empresa hace una consulta simple y cuenta las postulaciones cuya gracia ya terminó y que no ha
  visto. Una postulación cancelada dentro de la gracia nunca aparece. El resumen diario por correo sigue
  igual (DEC-053).
- **Motivo:** nada se ejecuta al minuto 5; avisar al postular mostraría postulaciones que el estudiante
  todavía puede cancelar y que la empresa no puede ver (DEC-038).
- **Alternativas descartadas:** aviso al postular; aviso con la tarea diaria (DEC-052).
- **Precisión (PM, 2026-11-22, KAN-43):** «no ha visto» es que la postulación sigue en «Enviada»: la empresa todavía
  no abre a ese candidato. El número baja al abrir cada expediente, no con «Marcar todas como leídas», y la campana
  muestra una fila por vacante.
- **Reglas afectadas:** RN-NOT-02, RN-NOT-08.

### DEC-069 · Una cuenta desactivada o dada de baja no se muestra en ninguna pantalla
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia: DEC-011 contra `/p`, comunidad, testimonios y chat)
- **Decisión:** solo se muestra una cuenta ACTIVA (y, si es empresa, APROBADA) en cualquier pantalla:
  perfil público del estudiante, perfil público de la empresa, comunidad, testimonios y chat. Donde haya
  historial (conversaciones, comentarios, postulaciones) aparece como "Usuario no disponible".
- **Motivo:** DEC-011 dice que su perfil deja de verse, pero esas pantallas no revisan el estado de la
  cuenta.
- **Alternativas descartadas:** ocultarla solo en las pantallas del núcleo.
- **Relacionado:** DEC-037 (la empresa deja de ver correo y teléfono de una cuenta dada de baja o
  desactivada).
- **Reglas afectadas:** RN-CTA-11, RN-GEN-03, RN-GEN-05. Corrige HZ-41.

### DEC-070 · La empresa aprobada no puede borrar su última foto
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia: DEC-028 contra DEC-017)
- **Decisión:** igual que el logo y la descripción (DEC-017), una empresa aprobada puede cambiar sus
  fotos, pero siempre conserva al menos una; para reemplazar la última, primero sube la nueva.
- **Motivo:** la foto se exige para aprobar (DEC-028) como señal de confianza; si pudiera borrarse
  después, solo existiría el día de la aprobación.
- **Implementada (KAN-38):** el servidor rechaza borrar la única foto de una empresa aprobada; la pantalla
  oculta la X de la última foto y explica que primero se sube la nueva.
- **Alternativas descartadas:** permitir quitarlas y exigirla solo para aprobar.
- **Reglas afectadas:** RN-EMP-03, RN-EMP-11.

### DEC-071 · Una vacante vencida tiene un solo plazo de 30 días, aunque la empresa esté en revisión
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia: DEC-031 contra DEC-029)
- **Decisión:** el plazo de 30 días después de la fecha límite (DEC-031) no se detiene si la empresa
  está en revisión de la escuela (DEC-029): al cumplirse, sus postulaciones pendientes se cierran como
  en cualquier vacante vencida. Recordatorios y mensaje, sin cambios.
- **Motivo:** el estudiante no espera de más por un trámite entre la empresa y la escuela.
- **Alternativas descartadas:** pausar el plazo durante la revisión; quitar los recordatorios y usar un
  mensaje neutro (no se eligió).
- **Reglas afectadas:** RN-VAC-07, RN-EMP-09.

### DEC-072 · El perfil público del estudiante y el de la empresa no se indexan
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia: DEC-036 contra DEC-058 y DEC-059)
- **Decisión:** `/p` y todo el perfil público de la empresa piden a los buscadores no indexarlos
  (`noindex`), igual que las vacantes (DEC-036). Se comparten por enlace o QR.
- **Motivo:** son datos de estudiantes y de empresas que solo interesan a la comunidad UT.
- **Alternativas descartadas:** permitir que aparezcan en Google.
- **Implementada (KAN-39):** `/p`, el perfil público de la empresa y el CV compartido (`X-Robots-Tag`) piden no
  indexarlos; la portada sí se indexa.
- **Reglas afectadas:** RN-VAC-03, RN-GEN-03.

### DEC-073 · Se ratifican las reglas que estaban por ratificar
- **Fecha:** 2026-10-21 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (verificación de consistencia)
- **Decisión:** pasan de 🟡 a 🟢 las reglas que describen el comportamiento esperado y nunca se
  preguntaron de forma explícita: RN-CTA-03, RN-CTA-06, RN-CTA-07, RN-CTA-08, RN-CTA-09, RN-CTA-14
  (enlace), RN-CTA-15, RN-EMP-01, RN-EMP-05, RN-VAC-02, RN-POS-07, RN-POS-09, RN-POS-12 y RN-ADM-01.
- **Motivo:** son de seguridad (validar en el servidor, no redirigir fuera, secretos obligatorios, no
  mostrar notas internas) o de funcionamiento ya decidido en otras reglas (estados finales, solo la
  empresa aprobada decide, motivo visible).
- **Reglas afectadas:** las listadas.

### DEC-074 · Un registro pendiente con el código vencido libera su matrícula o RFC
- **Fecha:** 2026-10-23 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (aclaración de RN-CTA-06, que venía de la ratificación DEC-073 sin pregunta)
- **Decisión:**
  - Nadie más que el dueño del correo cambia la contraseña o los datos de un registro sin verificar,
    ni lo cancela. Hoy se puede volviendo a registrarse con el mismo correo o cancelando con solo
    saber el correo (HZ-07).
  - Se conserva, como hoy, una excepción: si el código del registro pendiente ya venció, registrarse
    con su misma matrícula (estudiante) o RFC (empresa) borra ese registro y deja continuar al nuevo
    (`registro.ts:139-145`, `registroEmpresa.ts:119-124`).
  - Mientras el código no vence, el nuevo registro no continúa.
- **Motivo:** una matrícula o un RFC mal escritos no deben bloquear al dueño real hasta la purga de
  7 días (DEC-006). Quien pierde un registro sin terminar solo vuelve a registrarse.
- **Alternativas descartadas:** bloquear la matrícula o el RFC hasta la purga o hasta que la escuela lo
  corrija.
- **Reglas afectadas:** RN-CTA-06. Precisa HZ-07.

### DEC-075 · El aviso de acceso equivocado solo se muestra con la contraseña correcta
- **Fecha:** 2026-10-23 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (aclaración de RN-CTA-18: la línea "el mensaje no revela si el correo existe" venía
  de HZ-11, no de DEC-007)
- **Decisión:** el login revisa la contraseña antes que el acceso elegido.
  - Con un correo inexistente o una contraseña incorrecta, el mensaje es siempre "Credenciales
    incorrectas".
  - Con la contraseña correcta en el acceso equivocado se muestra, como hoy, el aviso "Este correo no
    está registrado como empresa. ¿Intentaste iniciar sesión como estudiante?" (o al revés), y en el
    acceso de admin, "Este correo no tiene permisos de administrador".
- **Motivo:** conserva la ayuda para quien se equivoca de pestaña sin que alguien pueda averiguar, con
  contraseñas inventadas, qué correos usan Joby.
- **Alternativas descartadas:** quitar el aviso siempre; dejarlo como hoy (sale aunque la contraseña
  sea incorrecta).
- **Reglas afectadas:** RN-CTA-08, RN-CTA-18. Precisa HZ-11.

### DEC-076 · La validación con Vinculación se pospone; el PM decide y se avanza con el núcleo
- **Fecha:** 2026-10-28 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-GEN-04
- **Decisión:** por ahora no se valida con Vinculación. Las reglas que decidió el PM rigen la
  implementación del núcleo, y los temas institucionales listados en P-GEN-04 se revisan con
  Vinculación más adelante. El mecanismo de esa revisión sigue por determinarse.
- **Consecuencia:** los textos que dependen de Vinculación (aviso de privacidad y términos, aviso de
  estadías) se quedan como hoy hasta esa revisión, aunque hoy el aviso de privacidad promete cosas que
  Joby no hace (alertas de vacantes, HZ-73; borrado de la CSF, HZ-53).
- **Motivo:** no frenar la implementación por una validación que no tiene fecha.
- **Alternativas descartadas:** que Vinculación apruebe cada dominio antes de implementarlo.
- **Reglas afectadas:** todas las 🟢 cuyo tema está en P-GEN-04. Relacionado: DEC-004, DEC-021,
  DEC-028, DEC-044, DEC-046, DEC-048, DEC-051, DEC-055 a DEC-057, DEC-060.

### DEC-077 · Un ticket por funcionalidad completa, en lenguaje sencillo y sin fecha límite
- **Fecha:** 2026-10-29 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** P-GEN-01 (reemplaza DEC-062)
- **Decisión:**
  - Cada ticket encierra una funcionalidad completa, con todas las reglas y hallazgos que la implican.
    Por ejemplo, cerrar una vacante incluye la respuesta a sus candidatos. Son pocos: 27 para el MVP, en
    [`tickets.md`](tickets.md).
  - Se escriben en lenguaje sencillo: qué queremos, por qué, cómo reproducirlo en la pantalla de cada
    rol, cómo debe quedar, cómo comprobarlo, dónde está el código y con qué otros tickets se cruza.
  - En Jira son tickets normales (Historia o Tarea), sin subtareas.
  - No hay fecha límite ni plan obligatorio. El plan por etapas del `README.md` queda como referencia.
  - Se trabaja en paralelo por sección: una persona por sección, con las reglas de `tickets.md` para no
    chocar (por ejemplo, nadie cambia la estructura de la base hasta ordenar las migraciones).
  - Los tickets anteriores de KAN (KAN-1 a KAN-25) se descartan.
  - Los tickets se crean cuando el PM lo pida.
- **Motivo:** quien toma un ticket no conoce todo el sistema. Un ticket por funcionalidad evita que dos
  personas toquen lo mismo y hace directa la implementación.
- **Alternativas descartadas:** 3 a 4 tickets por función (DEC-062); una meta de un mes.
- **Reglas afectadas:** proceso (`tickets.md` y la plantilla de ticket del `README.md`).

### DEC-078 · Tras el cuarto reenvío del código se esperan 24 horas y la espera vuelve a empezar
- **Fecha:** 2026-11-04 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (fila 27 de "Detalles por definir" en `tickets.md`, KAN-52)
- **Decisión:** la espera entre reenvíos sigue siendo 1 min → 5 min → 15 min → 1 h. Después del cuarto
  reenvío hay que esperar 24 horas. Pasado ese tiempo, el siguiente código abre una espera nueva que
  empieza en 1 minuto.
- **Motivo:** desde KAN-52 iniciar sesión ya no reinicia la espera (HZ-06). Sin una salida, quien pedía
  4 reenvíos se quedaba sin código hasta la limpieza de los 7 días, que es demasiado. Con 24 horas son
  como mucho 25 intentos al día (5 códigos × 5 intentos), y adivinar un código de 6 dígitos así es
  prácticamente imposible.
- **Alternativas descartadas:** dejarlo bloqueado hasta la limpieza de los 7 días; esperas de 1 o 2 horas
  (permitirían cientos de intentos al día).
- **Reglas afectadas:** RN-CTA-04.

### DEC-079 · El botón del correo lleva a iniciar sesión, y el correo dice "si no fuiste tú, ignóralo"
- **Fecha:** 2026-11-04 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (HZ-97, revisión de KAN-52)
- **Decisión:**
  - El botón de los correos con el código ya no abre la pantalla del código: lleva a iniciar sesión, con
    la pestaña de empresa si es una empresa. En el navegador donde se registró sigue entrando directo,
    porque la cookie del registro lo manda a la pantalla del código.
  - Para verificar hacen falta el código, que llega al correo, y la contraseña o el navegador del
    registro.
  - Todos los correos con el código dicen: «Si no fuiste tú, ignora este correo. Sin este código nadie
    puede activar la cuenta.»
- **Motivo:** si alguien registra el correo de otra persona con su propia contraseña, el dueño del correo
  ya no puede verificarlo por error desde el botón. Así la cuenta nunca queda verificada con la contraseña
  y los datos de otro. A quien se registró casi no le cambia nada: en otra computadora inicia sesión.
- **Alternativas descartadas:**
  - pedir una contraseña nueva al verificar desde el correo: el dueño se quedaría con los datos que puso
    el otro;
  - dejar el enlace firmado que abría la pantalla del código.

  El enlace "No fui yo", que borraría el registro al momento, queda para después.
- **Reglas afectadas:** RN-CTA-06. Resuelve HZ-97.

### DEC-080 · Al borrar la cuenta de un estudiante, su historial se conserva sin su nombre
- **Fecha:** 2026-11-05 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (fila 9 de «Detalles por definir», KAN-34)
- **Decisión:** al borrarse la cuenta a los 15 días de la baja (DEC-010) se borran la cuenta, el perfil,
  el CV, las fotos y los documentos que compartió en el chat. Todo lo demás se conserva sin autor y se
  muestra como «Estudiante dado de baja»:
  - sus postulaciones, sin copia del perfil ni CV (DEC-009);
  - sus conversaciones con empresas y sus mensajes, con su texto; ya no se le puede escribir;
  - sus invitaciones de chat;
  - sus publicaciones (en el muro y en los grupos de carrera), que ya no se muestran a nadie desde la
    baja, y sus comentarios;
  - los reportes que hizo o que le hicieron, para el historial de moderación, con la evidencia sin su
    nombre.

  Al implementarlo (KAN-34) se resolvió además, como antes del cambio: sus testimonios, sus
  experiencias acreditadas, sus reacciones, compartidos, seguimientos y conexiones se borran con la
  cuenta. Los contadores de las publicaciones bajan y los reportes sobre sus testimonios se conservan.
  También se borran sus correos en cola y su enlace de recuperación, y el texto de sus invitaciones queda
  sin su nombre. Por confirmar con el PM: si sus testimonios se conservan sin autor, y si los avisos ya
  enviados a otros usuarios que lo nombran se reescriben (fila 20 de «Detalles por definir», punto 8).
- **Motivo:** las empresas y la escuela conservan el historial completo; con saber que el autor se dio de
  baja basta.
- **Alternativas descartadas:** borrar todo lo que escribió; borrar sus publicaciones (se recomendó
  porque nadie las vuelve a ver, pero se prefirió conservar todo).
- **Reglas afectadas:** RN-CTA-12, RN-CTA-19. Resuelve HZ-37 y HZ-65 (las relaciones que impedían el
  borrado ahora dejan el registro sin autor).

### DEC-081 · La cuenta dada de baja se borra al terminar el último día que promete el aviso
- **Fecha:** 2026-11-05 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (HZ-89)
- **Decisión:** el aviso de la baja dice «tienes hasta el día X»; la cuenta se borra en la corrida de la
  tarea diaria del día siguiente, así que el estudiante puede reactivarla durante todo el día X, en hora
  de Chetumal (DEC-061).
- **Motivo:** el aviso se cumple tal como está escrito; es un cambio de una línea.
- **Alternativas descartadas:** cambiar el texto para que diga el día anterior.
- **Reglas afectadas:** RN-CTA-19. Resuelve HZ-89.

### DEC-082 · La matrícula se escribe dos veces al registrarse, y un egresado puede volver a Activo
- **Fecha:** 2026-11-05 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (fila 10 de «Detalles por definir», KAN-35)
- **Decisión:**
  - En el paso 2 del registro, la matrícula se escribe dos veces, sin poder pegarla en la confirmación.
    Si no coinciden, no avanza.
  - En Configuración, un egresado puede volver a «Estudiante activo» y elegir su cuatrimestre.
- **Motivo:** escribirla dos veces atrapa los errores de dedo, que después solo la escuela puede
  corregir. En la UT es común terminar el TSU y seguir con la ingeniería.
- **Alternativas descartadas:** un aviso que muestra la matrícula para confirmarla (es fácil aceptarlo
  sin leer); que egresar sea definitivo.
- **Reglas afectadas:** RN-CTA-20, RN-CTA-21.

### DEC-083 · La tarjeta del estudiante separa el «Mensaje de la empresa» del «Aviso de Joby»
- **Fecha:** 2026-11-12 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (fila 17 de «Detalles por definir», KAN-42; HZ-67)
- **Decisión:**
  - «Mensaje de la empresa» solo cuando la empresa escribió el mensaje.
  - Los textos automáticos llevan «Aviso de Joby»: los cierres, el vencimiento a los 30 días y el texto
    predeterminado cuando la empresa decide sin escribir (RN-POS-11).
  - Lo que hizo el propio estudiante (enviar, editar, cancelar, reactivar) y el «Vista» no se muestran como
    mensaje: ya lo dice el estado de la tarjeta.
  - El historial guarda quién escribió cada mensaje (`PostulacionEvento.autorMensaje`).
- **Motivo:** es el patrón de LinkedIn, Indeed y Handshake: el estado lo pone la plataforma y los mensajes de una
  persona llevan su autor. Si el predeterminado dijera «de la empresa», el estudiante creería que alguien le
  escribió personalmente; el cierre a los 30 días se contradecía («Mensaje de la empresa» encima de «terminó sin
  una respuesta de la empresa»).
- **Alternativas descartadas:** el predeterminado como «Mensaje de la empresa»; distinguir comparando los textos
  (cambian y algunos llevan el título de la vacante).
- **Reglas afectadas:** RN-POS-11, RN-POS-12. Completa DEC-031 (el cierre lo firma Joby) y corrige HZ-67.

### DEC-084 · Solo se rechaza a una empresa que nunca fue aprobada
- **Fecha:** 2026-11-19 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (fila 12 de «Detalles por definir», KAN-37: qué ve una empresa rechazada que tenía candidatos y qué
  pasa con sus vacantes)
- **Decisión:** el rechazo es para la solicitud de registro. A una empresa que ya fue aprobada no se la rechaza,
  aunque esté en revisión tras reenviar sus correcciones: se la regresa a correcciones y se la suspende, o se
  desactiva su cuenta. Por eso una empresa rechazada nunca tiene vacantes ni candidatos.
- **Motivo:** una empresa registrada que dejó de cumplir ya tiene vacantes y candidatos, y para eso están la
  suspensión (temporal, con sus 30 días, DEC-026) y la desactivación (definitiva, DEC-011). Así no hacen falta reglas
  para los candidatos y las vacantes de una rechazada.
- **Alternativas descartadas:** rechazar también a una que ya fue aprobada, cerrando sus postulaciones y sus vacantes
  (lo que decía DEC-023).
- **Implementada (KAN-37):** `accionesAdminEmpresa` solo ofrece «Rechazar» si `primeraAprobacionAt` está vacío; el
  servidor lo revisa y, si ya fue aprobada, dice qué hacer. La ficha lo explica.
- **Reglas afectadas:** RN-EMP-04, RN-EMP-07, RN-EMP-09, RN-EMP-19, RN-ADM-03. Ajusta DEC-023 y DEC-029.

### DEC-085 · Los testimonios se apagan con un interruptor que viene apagado
- **Fecha:** 2026-11-20 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (fila 14 de «Detalles por definir», KAN-39: qué se muestra del testimonio de un estudiante que no
  compartió su perfil)
- **Decisión:** los testimonios de empresas se apagan con `INTERRUPTOR_TESTIMONIOS`. A diferencia de los otros
  interruptores (DEC-058), este viene **apagado** aunque la variable no exista; se enciende con un valor explícito.
  Apagado, no se muestran en el perfil público de la empresa, el estudiante no ve «Evaluar Empresa» y el servidor no
  acepta testimonios nuevos. El código se conserva.
- **Motivo:** al lanzar casi nadie tiene una experiencia confirmada, así que la sección saldría vacía durante meses;
  una calificación pública puede espantar a una empresa que la escuela acaba de sumar y alguien tendría que
  moderarla; el catálogo de frases puede estar vacío (HZ-83). Apagado por defecto, no salen por olvidar la variable
  en Vercel.
- **Alternativas descartadas:** dejarlos como están y mostrar como anónimo el testimonio de quien no compartió su
  perfil; encendido por defecto, como los demás interruptores.
- **Implementada (KAN-39):** `APAGADOS_SI_NO_EXISTEN` en `src/lib/interruptores.ts`; las acciones de testimonios y
  el reporte de un testimonio se niegan sin consultar la base.
- **Antes de encenderlos:** los testimonios que no son anónimos muestran el nombre y la carrera también sin sesión;
  hay que aplicarles la misma regla que a las experiencias compartidas (HZ-63) y resolver HZ-83.
- **Reglas afectadas:** RN-GEN-01, RN-EMP-14. Precisa DEC-058 y D-07.

### DEC-086 · La portada solo dice lo que Joby hace y no muestra cifras
- **Fecha:** 2026-11-25 y 2026-11-26 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (D-07, HZ-82)
- **Decisión:**
  - Joby se presenta como la plataforma oficial de vinculación de la UT Chetumal: es un producto que responde a la
    universidad. «Oficial» se queda en la portada.
  - La portada no tiene fila de indicadores. Primero se cambiaron los conteos por datos generales (+4 carreras, 3 tipos
    de vacante, 3 modalidades, 100 % de empresas revisadas); el 2026-11-26 el PM quitó la tarjeta completa porque no
    añadía valor. Los conteos reales (`obtenerIndicadoresPublicos`) los sigue usando «Acerca de».
  - Se quitan las frases sin respaldo: «Más de 1,200 estudiantes», «Convenio institucional», «Estadía garantizada»,
    «el programa más grande del estado», el «servicio social» (no es un tipo de vacante), las insignias,
    «cumple con la Ley Federal de Protección de Datos» y «expediente oficial verificado». Las insignias no se
    anuncian: la UT no emite ninguna y hoy el estudiante tampoco puede pedirle una a la empresa (HZ-114; se definen
    después, DEC-058). Su tarjeta cuenta el perfil: experiencias, proyectos y habilidades, el CV en PDF y el perfil
    público con enlace y QR. La privacidad se cuenta con lo que el estudiante controla (RN-GEN-03, RN-POS-15) y
    enlaza al aviso.
  - «Carreras populares» y las 8 carreras de la portada se quedan como están. Las vacantes no tienen carrera, así que
    cada botón busca una palabra que sí aparece en ellas (Software, Gastronomía, Mecatrónica, Mercadotecnia).
- **Motivo:** D-07 (solo cifras verificables). Al lanzar, los contadores reales saldrían en cero, y los datos generales
  eran demasiado simples para ocupar una tarjeta.
- **Alternativas descartadas:** mostrar los conteos reales desde el lanzamiento; datos generales animados (se probaron
  y se quitaron).
- **Pendiente:** confirmar con Vinculación la dirección del pie (ver «Pendientes» en `tickets.md`).
- **Reglas afectadas:** D-07. Resuelve HZ-82.

### DEC-087 · Para la presentación: correo por Resend, IA y reloj encendidos, y `/tv` con interruptor
- **Fecha:** 2026-11-29 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (ticket 28, HZ-77, HZ-78)
- **Decisión:**
  - La puesta en producción del ticket 28 es para la presentación, todavía sin usuarios reales.
  - Los correos salen por Resend (`RESEND_API_KEY`, sin `ZEPTOMAIL_TOKEN`); ZeptoMail se configura después (DEC-066).
  - El CV con IA y el reloj se quedan encendidos para la presentación; probablemente se apagan después con sus
    interruptores.
  - La cartelera `/tv` tiene su propio interruptor, `INTERRUPTOR_TV`, encendido por defecto, para apagarla si no hace
    falta.
  - Llevar las imágenes y los PDF a un servicio de archivos se queda en «Pendientes» de `tickets.md`, después de la
    presentación.
- **Motivo:** mostrar todas las funciones en la presentación sin bloquearse por el dominio de ZeptoMail.
- **Reglas afectadas:** RN-GEN-01 (interruptor de `/tv`), ticket 28.
- **Modificada por DEC-088:** el reloj y la cartelera `/tv` ya no se quedan encendidos.

### DEC-088 · El reloj y la cartelera `/tv` se apagan
- **Fecha:** 2026-11-29 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (DEC-087, HZ-78)
- **Decisión:** el reloj inteligente y la cartelera pública `/tv` se apagan con sus interruptores
  (`INTERRUPTOR_RELOJ=apagado`, `INTERRUPTOR_TV=apagado`) en producción, en Preview y en la demo local. El código se
  conserva y se puede volver a encender con la variable (RN-GEN-01). El CV con IA sigue encendido (DEC-087).
- **Motivo:** el reloj no funciona y sus APIs públicas permiten probar códigos (HZ-78); la cartelera no hace falta.
- **Reglas afectadas:** RN-GEN-01, ticket 28.

### DEC-089 · Etiquetas de habilidades normalizadas y recomendaciones por habilidades en común
- **Fecha:** 2026-11-29 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (HZ-123, HZ-117, revisión del PM)
- **Decisión:**
  - **Etiquetas:** las habilidades siguen siendo texto libre con sugerencias, en tres capas:
    - se comparan por una clave sin mayúsculas, acentos, espacios ni signos, y siempre igual contra igual, nunca «una
      contiene a la otra»;
    - un catálogo con la forma correcta de cada habilidad y sus variantes («reactjs» es «React»);
    - lo que coincide con el catálogo se guarda con su forma correcta; lo demás, como se escribió.
  - **Sugerencias:** el catálogo más las habilidades de fuera que ya usan al menos 2 perfiles o vacantes distintos, con
    su forma más usada. Máximo 5 a la vez.
  - **Límites:** 40 caracteres por habilidad y 15 por perfil o por vacante, también en la app.
  - **Recomendaciones (opción B):** se recomienda una vacante si pide al menos una habilidad del perfil. Se ordenan por
    cuántas coinciden y luego por la más reciente, y se muestra «X de Y habilidades» con cuáles tiene y cuáles le faltan,
    sin porcentaje. Los
    idiomas, la carrera y el tipo de contrato no cuentan. No usa IA.
- **Motivo:** la comparación anterior daba falsos positivos («Java» coincidía con «JavaScript»), perdía mayúsculas
  («TypeScript» quedaba «Typescript», HZ-123) y el porcentaje prometía una precisión que no tenía; además tomaba 30
  vacantes cualesquiera, así que las nuevas no se recomendaban.
- **Alternativas descartadas:** arreglar el porcentaje con los mismos pesos; quitar las recomendaciones; un catálogo
  cerrado sin texto libre.
- **Pendiente para después:** si «Excel avanzado» debe contar como «Excel», si el nivel de un idioma debe compararse y
  si el catálogo pasa a ser una tabla que edite el admin.
- **Reglas afectadas:** RN-GEN-06 (nueva), RN-POS-02 (la habilidad mínima se cuenta ya normalizada) y las recomendaciones de vacantes (`08-transversal.md` §2.3).

### DEC-090 · Las acreditaciones e insignias se apagan con un interruptor, y el chat apagado no deja rastro
- **Fecha:** 2026-11-29 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (P-GEN-02, P-GEN-05, HZ-114; revisión del PM)
- **Decisión:**
  - **Acreditaciones e insignias:** se apagan con un interruptor nuevo, `INTERRUPTOR_ACREDITACIONES`, que viene apagado
    como los testimonios y se enciende con `true`. Apagado no queda rastro: sin el menú «Acreditaciones» de la empresa,
    sin «Insignias y Estadías Verificadas», su contador y la etiqueta «Declarada» en `/perfil`, y sin las experiencias
    compartidas del perfil público de la empresa. El código se conserva. La trayectoria laboral del perfil sigue igual:
    usa el mismo modelo (`ExperienciaEstudiante`).
  - **Lo que falta definir** para encenderlas queda en P-GEN-07.
  - **Chat apagado, sin rastro:** el aviso de privacidad, los términos y la app ya no mencionan el chat, la mensajería
    ni la moderación de la comunidad mientras esas funciones están apagadas; tampoco las acreditaciones.
- **Motivo:** la bandeja de la empresa nunca recibe nada (HZ-114) y anunciar insignias es prometer algo que no pasa,
  como en DEC-086.
- **Alternativas descartadas:** quitar el código; dejarla visible sin flujo.
- **Reglas afectadas:** RN-GEN-01; los testimonios (DEC-085) necesitan las acreditaciones para evaluar una estadía.

### DEC-091 · El admin de empresas: sin «Salud», con el «!» de lo que falta y las sanciones en un solo lugar
- **Fecha:** 2026-11-29 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (revisión del PM del panel de empresas)
- **Decisión:**
  - **Se quita la columna «Salud»** de la lista. Para aprobar ya se exigen descripción, logo y una foto, así que en una
    empresa aprobada con el flujo siempre decía «Óptima».
  - **«!» de lo que falta:** junto al nombre, en la lista y en la ficha, solo si a la empresa le falta algo de lo que se
    exige para enviar y aprobar su solicitud (la misma función, `calcularProgresoEmpresa`; sin la constancia, que tiene
    su revisión). Al pasar el mouse dice qué. En una aprobada no debería salir nunca.
  - **Tarjeta «Sanciones»** en la ficha, con «Suspender» (temporal) y «Desactivar cuenta» (definitivo), una línea que
    explica cada uno, y sus contrarios: «Levantar suspensión» (antes «Activar de Nuevo») y «Reactivar cuenta».
    «Suspender» sale del menú de la lista y de «Dictaminar». La rechazada se reabre en «Dictaminar» con «Reabrir
    solicitud». Las reglas no cambian. Con la cuenta desactivada, la pantalla no ofrece suspender, levantar la
    suspensión ni reabrir la solicitud: primero se reactiva la cuenta (el servidor sigue aceptándolo).
  - **Desactivadas visibles:** la fila dice «Desactivada» y tienen su pestaña. Ya no salen en las pestañas de su estado
    de verificación ni en sus contadores del panel, que tiene la tarjeta «Cuentas Desactivadas».
  - **El seed** deja completas a sus empresas aprobadas, como si hubieran pasado por el flujo.
- **Motivo:** «Salud» no podía detectar nada; «Suspender» estaba en dos lugares y «Desactivar» en otro; una empresa
  desactivada parecía aprobada y activa, y «Empresas Activas» la contaba.
- **Alternativas descartadas:** una «salud» operativa (candidatos sin respuesta, vacantes vencidas), que requiere
  definir criterios; dejar «Suspender» también en la lista.
- **Reglas afectadas:** RN-ADM-03, RN-ADM-04 y RN-ADM-05 (dónde están los botones); RN-EMP-10 (el nombre del botón).

### DEC-092 · Se conserva la constancia validada; el admin corrige ubicación y contacto; los cambios del perfil público quedan registrados
- **Fecha:** 2026-11-29 · **Decidió:** PM · **Estado:** Vigente (modifica DEC-021)
- **Pregunta:** — (revisión del PM: «este documento no debería poder borrarse»)
- **Decisión:**
  - **Constancia fiscal:** se conserva la última validada mientras exista la cuenta, también si está desactivada. Se
    reemplaza solo cuando se valida otra: la que espera revisión va aparte, y la que no coincide se borra como antes.
    La huella del PDF (SHA-256) queda en la bitácora con cada revisión. En la ficha se ven sus fechas (subida y
    validada). No se borra cada cierto tiempo ni cambia el estado sola: pedir otra sigue siendo manual, con «Solicitar
    nuevos cambios» y «Pedir también una constancia fiscal nueva», cuando de verdad se necesite. La descarga sigue
    siendo solo de admins y queda registrada.
  - **Sin aviso de renovación (PM, 2026-11-30):** el aviso a los 3 meses de subida que se agregó el 2026-11-29 se
    quita. Renovar la constancia es un requisito que dependería de la escuela y nadie lo ha pedido; quien la revisa es
    el admin. Sigue la regla de antes: al subirla, la constancia debe tener máximo 3 meses de emitida (lo revisa el
    admin a mano).
  - **Aviso de privacidad:** cambia con un texto provisional que dice que se conserva la última validada; lo revisa
    Vinculación (DEC-076).
  - **Corrección directa del admin:** la ubicación (estado y municipio) y el contacto (nombre, apellidos, cargo y
    teléfono), con un motivo, sin pausar las vacantes. Solo cuando la empresa no puede corregirlo sola: en revisión,
    aprobada o suspendida. Si cambia la persona de contacto, el admin confirma que lo habló con la empresa por otro
    medio, como al cambiar el correo, y la autorización para gestionar vacantes queda registrada con su fecha. Queda
    en la bitácora y la empresa recibe correo y aviso en su campana. Lo pueden hacer todos los admins. El RFC y la
    razón social siguen por «Solicitar nuevos cambios», con constancia nueva.
  - **Registro de cambios del perfil público:** desde la primera aprobación, aunque después esté en correcciones o
    suspendida, cada cambio de la empresa a su perfil público queda en su historial: en los textos, cómo estaba y cómo
    quedó; en las imágenes, solo su huella. La lista del panel dice «Editó su perfil hace N días · Ver cambios»
    durante 7 días, y el editor de la empresa avisa que sus cambios quedan registrados.
- **Motivo:** sin el archivo, la escuela no tenía prueba de qué documento revisó; para algo chico, como un municipio
  mal puesto, «Solicitar nuevos cambios» pausaba las vacantes; y lo que una aprobada cambiaba de su perfil no quedaba
  en ningún lado.
- **Precisiones (revisión del lote 6):** una empresa no puede borrar su cuenta, así que «mientras exista la cuenta»
  significa, hoy, sin plazo. La corrección del admin guarda lo que escribe (solo sin espacios de más) y no se aplica si
  la empresa cambió después de abrir la ficha. Si la empresa cambió su RFC o razón social, la última validada es la del
  dato anterior.
- **Alternativas descartadas:** borrar la constancia cada cierto tiempo o pasar a la empresa a «Requiere cambios» sola;
  que el admin corrija también el RFC y la razón social; guardar las imágenes anteriores.
- **Reglas afectadas:** RN-EMP-12 (ya no se borra la validada), RN-EMP-11 (registro de cambios), RN-EMP-16 (corrección
  directa del admin), RN-ADM-07 (lo que queda en la bitácora).

### DEC-093 · El perfil público nace con todo apagado, el aviso y los términos dicen solo lo que Joby hace, y la vacante guardada solo vuelve desde la vacante
- **Fecha:** 2026-11-30 · **Decidió:** PM · **Estado:** Vigente (precisa DEC-076 y RN-CTA-16)
- **Pregunta:** — (revisión del PM antes de la presentación)
- **Decisión:**
  - **Secciones del perfil público:** las cinco que estaban encendidas por defecto (trayectoria, proyectos,
    habilidades, idiomas y educación) vienen apagadas, como el CV. El estudiante activa las que quiera, para no
    compartir nada sin su consentimiento. Solo cambia el valor por defecto: lo que cada estudiante ya eligió se queda.
  - **Aviso de privacidad y términos:** el PM pidió confirmar que no digan nada que no aplique, sin esperar la revisión
    con Vinculación (que sigue pendiente, DEC-076). Se quita lo que Joby no hace: alertas por compatibilidad (HZ-73),
    servicio social, ferias de empleo, «directorio de talento» y «TLS 1.3 de punta a punta». Se corrige el domicilio
    (era el del Instituto Tecnológico de Chetumal; ahora es el que publica la UT en sus avisos). Se agrega lo que
    faltaba: teléfono, biografía y preferencias del estudiante; qué recibe la empresa al postularse (perfil con
    matrícula y CV con los datos que traiga; el correo y el teléfono de la cuenta solo al seleccionarlo, HZ-103);
    qué muestra siempre el perfil público (nombre, foto, carrera, ubicación y biografía); una huella cifrada de la
    conexión para limitar intentos; conservación (baja a 15 días, registros sin verificar a 7)
    y cookies (solo las necesarias). Con el CV con IA encendido, el aviso nombra al proveedor (MiniMax, DEC-060), y con
    los testimonios encendidos, que se publican con nombre y carrera, o solo con la carrera si son anónimos. Los términos pasan a ser generales: aceptación,
    cuentas y seguridad, conducta, moderación, notificaciones, contenido, alcance y legislación. Siguen siendo
    provisionales.
  - **Vacante guardada (HZ-134):** con una cuenta activa, solo la retoma el inicio de sesión que viene de la vacante
    («Iniciar Sesión para Postularte», o el login o el registro con su `redirect`), como ya hacía el registro. Entrar
    desde la portada o el menú la descarta. La cuenta sin verificar conserva la vacante de su registro, porque el
    acceso a la pantalla del código dura 15 minutos y el correo del código lleva al login sin el `redirect`.
- **Motivo:** el perfil compartía cinco secciones sin que el estudiante lo pidiera; los textos legales prometían
  funciones que no existen; y quien cerraba el aviso de postular sin entrar volvía a esa vacante al iniciar sesión
  después desde otro lado.
- **Pendiente con Vinculación:** quién es el responsable de los datos (lo decidió el PM el mismo día: la UT, DEC-094). Si es la UT (organismo público), el fundamento
  sería la ley estatal de Quintana Roo para sujetos obligados y las solicitudes ARCO irían a su Unidad de
  Transparencia; el aviso hoy cita la ley federal para particulares. También si existe el buzón
  `privacidad@jobychetumal.online`. La UT no publica términos de uso propios.
- **Alternativas descartadas:** dejar los textos como estaban hasta la revisión con Vinculación; copiar los avisos de
  la UT, que citan una ley estatal abrogada en 2025.
- **Reglas afectadas:** RN-GEN-03 (secciones apagadas), RN-CTA-16 (vacante guardada), RN-GEN-01 (textos según los
  interruptores).

### DEC-094 · La UT Chetumal es la responsable de los datos y el CV con IA puede usar Gemini
- **Fecha:** 2026-11-30 · **Decidió:** PM · **Estado:** Vigente (resuelve lo pendiente de DEC-093)
- **Pregunta:** — (revisión del PM antes de la presentación)
- **Decisión:**
  - **Responsable:** la Universidad Tecnológica de Chetumal; el equipo le entrega el software. El aviso de privacidad
    cita la Ley General de Protección de Datos Personales en Posesión de Sujetos Obligados (DOF 2025) y la ley estatal
    para sujetos obligados de Quintana Roo (POE, 25 de noviembre de 2025); las solicitudes ARCO (y de portabilidad) van
    a la Unidad de Transparencia de la UT, y el recurso, a la autoridad garante estatal. Deja de citar la ley federal
    para particulares y el buzón `privacidad@jobychetumal.online`. Los términos dicen que la universidad administra la
    plataforma.
  - **Proveedor del CV con IA:** se elige con `IA_PROVEEDOR`. Sin ella sigue MiniMax; con `gemini`, Gemini de Google con
    `GEMINI_API_KEY` y el modelo `gemini-flash-latest` (cambiable con `GEMINI_MODELO`). Para la presentación se usa la
    versión gratuita. El aviso nombra al proveedor elegido; el registro de uso guarda su modelo y sus tokens (con el
    razonamiento); `produccion:revisar` revisa su clave, dice cuál usará y avisa si `IA_PROVEEDOR` trae otro valor.
    MiniMax ya no toma `GEMINI_API_KEY` como respaldo, para que la clave de Google nunca llegue a otra empresa. A Gemini
    no se le manda la temperatura de la ruta (Google recomienda la del modelo) y la conversación del asistente se
    acomoda a lo que acepta: sin turnos vacíos, sin dos seguidos del mismo rol y empezando por el estudiante.
- **Motivo:** la UT es la dueña del servicio; y para la presentación basta la versión gratuita de Gemini.
- **Cuidado:** en la versión gratuita, Google puede usar lo que se le manda para mejorar sus productos, y personas
  pueden revisarlo. Por eso el aviso dice «conforme a sus propios términos». Solo sirve con datos de prueba: antes de
  usuarios reales, MiniMax o Gemini de pago.
- **Alternativas descartadas:** cambiar MiniMax por Gemini en el código (se pierde volver a MiniMax sin desplegar
  otro código); usar el SDK `@google/genai` (la API REST basta y evita otra dependencia en las rutas).
- **Reglas afectadas:** RN-GEN-02 (CV con IA), RN-GEN-01 (textos según los interruptores).

### DEC-095 · La app deja ver vacantes y postularse, con las reglas de la web; de la rama de Leonel entra solo la parte móvil
- **Fecha:** 2026-12-01 · **Decidió:** PM · **Estado:** Vigente (avanza el ticket 24, KAN-49)
- **Pregunta:** — (la app es lo que se muestra en la presentación; sin chat ni comunidad quedaba casi vacía)
- **Decisión:**
  - **La app (`/m`) deja ver el catálogo y postularse.** Antes la postulación quedaba en la web
    (`src/app/(mobile)/README.md`). Pantallas nuevas: `/m/vacantes`, `/m/vacantes/[id]`, `/m/postulaciones`,
    `/m/postulaciones/[id]` y `/m/postulaciones/enviada`. La app abre en Vacantes. La barra muestra Vacantes,
    Postulaciones, Perfil y Config, más Comunidad y Chat solo si están encendidos (RN-GEN-01).
  - **Mismas reglas que la web:**
    - el catálogo usa la misma visibilidad y los mismos filtros que `/vacantes` (`src/lib/vacantes/catalogo.ts`);
    - el detalle solo se ve si la vacante recibe postulaciones o si el estudiante ya se postuló;
    - postular usa el mismo modal y la misma acción de la web, con la casilla de estadía (RN-POS-16), el tope de 4 MB
      (HZ-113) y los requisitos del perfil (RN-POS-02), que la app avisa antes de abrir el modal;
    - «Mis postulaciones» parte de `aTarjetaPostulacion`, con sus pestañas y conteos (RN-POS-14), el aviso neutro
      (RN-EMP-17), la empresa no disponible (RN-GEN-05), el mensaje de la empresa (HZ-67) y el CV enviado (RN-POS-05);
    - la gracia de 5 minutos muestra la cuenta regresiva y permite cancelar y reactivar con las acciones de la web
      (RN-POS-04, RN-POS-03).
  - **Diseño:** las tarjetas, el buscador, el panel de filtros, la cuenta regresiva y la paginación de 10 en 10 vienen
    de la rama `feat/movil` de Leonel (commit `9b71141`), reescritos sobre los datos y las reglas de develop.
- **Motivo:** la app es lo que se presenta, y sin chat ni comunidad (DEC-058) no tenía qué mostrar. Reusar las
  acciones y los datos de la web evita una segunda versión de las reglas.
- **Lo que no entra de `feat/movil`, y por qué (revisión del 2026-12-01):**
  - **Su modal de postulación:** no pide la casilla de estadía, así que toda postulación a una estadía fallaría
    (RN-POS-16); deja subir 5 MB cuando Vercel acepta hasta 4.5 MB (HZ-113); y muestra un mensaje que el servidor ignora.
  - **Sus consultas:**
    - filtran a mano la visibilidad, sin la cuenta activa (RN-GEN-05) y cortando el último día de la fecha límite
      (RN-VAC-04);
    - aceptan ids sin ofuscar y abren el detalle de cualquier vacante;
    - leen `cv_url`, que ya no existe (KAN-42);
    - meten los logos en base64 dentro del HTML (HZ-133);
    - formatean las fechas sin la hora de Chetumal (RN-GEN-04).
  - **Su middleware**, que deja entrar a `/m` solo desde la app nativa: se escribió sobre la versión anterior y
    devolvería que `?email=` ponga la cookie del registro (HZ-95) y la cookie sin firmar (HZ-14). Si se quiere ese
    aislamiento, se agrega aparte sobre el middleware actual.
  - **Sus sanitizadores (`cleanName`, `cleanPeriodo`):** limpiaban datos que llegaban mal de la API de Flutter. Las
    páginas leen Prisma directo y no los necesitan.
  - **Lo demás de la rama** (sanciones y apelaciones, contenido editable, rediseño del admin y sus 3 migraciones):
    contradice DEC-011, DEC-014, DEC-026, DEC-050, DEC-086, DEC-091 y KAN-26, o repite lo que develop ya tiene. Lo único
    que queda como opción es poner los enlaces a redes sociales del pie como constantes, cuando Vinculación confirme
    las direcciones.
- **Reglas afectadas:** RN-POS-02, RN-POS-03, RN-POS-04, RN-POS-14, RN-POS-16, RN-VAC-02, RN-VAC-04, RN-GEN-01,
  RN-GEN-05; HZ-135.

### DEC-096 · La comunidad se enciende en beta, con moderación que tiene efecto; el chat sigue apagado
- **Fecha:** 2026-12-02 · **Decidió:** PM · **Estado:** Vigente (precisa DEC-058 y DEC-049; resuelve en parte HZ-26)
- **Pregunta:** — (la app de la materia se diseñó alrededor de la comunidad y su APK abre en `/m/comunidad`)
- **Decisión:**
  - **La comunidad se enciende como beta:**
    - es un adicional fuera del núcleo de la versión web institucional;
    - lleva la etiqueta «Beta» en los menús de estudiante y empresa, en la pestaña de la app y en los muros, con una
      línea que dice que se está probando;
    - se enciende con `INTERRUPTOR_COMUNIDAD=true` en cada entorno; el valor por defecto sigue apagado (DEC-090);
    - el chat sigue apagado (P-GEN-05 sigue abierta).
  - **La administración es solo web.** Cada reporte nuevo deja un aviso en la campana de los admins activos, con el
    enlace al caso (RN-NOT-05), sin correo para no gastar la cuota (DEC-066). «Moderación» aparece en el menú del
    admin con los reportes pendientes.
  - **Cuatro medidas, todas con efecto:**

| Medida | Efecto |
|---|---|
| Descartar | Cierra el reporte sin medida |
| Ocultar contenido | La publicación o el comentario dejan de verse. Solo aplica a publicaciones del muro y comentarios |
| Enviar advertencia | Al autor le llega un aviso en la campana y un correo, con el motivo que escribió el admin |
| Suspender cuenta | La misma acción de la ficha del autor en el panel, con sus reglas, permisos, bitácora y correo. A una **empresa** se le aplica «Suspender empresa» (RN-ADM-03, DEC-026): sus vacantes se pausan y no interactúa en la comunidad. A un **estudiante**, que no tiene suspensión, «Desactivar cuenta» (RN-CTA-11): no puede entrar y sus postulaciones en proceso se cancelan |

  - **Si la cuenta del autor ya está suspendida o desactivada,** «Suspender cuenta» no la vuelve a suspender: solo
    registra la medida en el reporte. Si otro admin cierra el reporte mientras se aplica la suspensión, el aviso lo
    dice.
  - **Solo un admin revierte la suspensión o la desactivación,** desde la ficha del autor. Una cuenta desactivada no
    se reactiva sola. Lo único que alguien reactiva por su cuenta es su propia baja voluntaria (DEC-011).
  - **Nada se suspende solo.** Siempre lo decide un admin, para que un grupo no pueda reportar en masa a alguien
    hasta suspenderlo.
  - **Reincidencia:** el caso muestra quién es el autor, el estado de su cuenta, su ficha y cuántos reportes más
    tiene, y cuántos de esos terminaron con medida. La escalada sugerida:
    - para una empresa: ocultar → advertir → suspender → desactivar desde su ficha;
    - para un estudiante: ocultar → advertir → desactivar.
  - **«Restringir publicaciones» deja de ofrecerse.** No tenía efecto, y una restricción solo de la comunidad («no
    publica por N días») necesita reglas y un cambio de base que quedan para después. Queda en el enum solo por el
    historial.
- **Motivo:**
  - la app es lo que se presenta en la materia y sin comunidad quedaba casi vacía;
  - la beta deja mostrarla sin prometerla como parte del núcleo;
  - reutilizar las acciones del panel evita una segunda versión de las reglas de suspensión, como pasaba con las
    sanciones de la rama `feat/movil` (DEC-095).
- **Pendiente (fuera de la beta):**
  - avisar a quien reportó del resultado;
  - la restricción solo de la comunidad, deshacer «Ocultar» y apelaciones;
  - reportar perfiles de estudiante y publicaciones de grupos de carrera;
  - la pantalla de «Bloquear» (HZ-69);
  - la pantalla de avisos en la app (la advertencia también llega por correo);
  - el contador de comentarios no baja al ocultar un comentario.
- **Reglas afectadas:** RN-GEN-01, RN-NOT-05, RN-ADM-03, RN-ADM-07, RN-CTA-11; HZ-26, HZ-69, HZ-136 a HZ-139.

### DEC-097 · La comunidad es un muro general: sin seguir, solicitudes ni conexiones
- **Fecha:** 2026-12-02 · **Decidió:** PM · **Estado:** Vigente (precisa DEC-096)
- **Pregunta:** — (un compañero mandó una «solicitud de amistad» en la beta; esa función no estaba prevista)
- **Decisión:** la comunidad son las publicaciones de todos, en un solo muro. Se quita:
  - **Seguir y las solicitudes:**
    - «Enviar solicitud», «Pendiente» y «Quiere seguirte» en el perfil público del estudiante (`/p`);
    - «Seguir» en el de la empresa;
    - los contadores de seguidores y «siguiendo».
  - **Conexiones («Mi Red»):** el botón de la web, el ícono de la app y sus páginas, que ahora responden «no
    encontrado». Se va también el chat entre estudiantes por conexión, que dependía de ellas (el chat sigue apagado).
  - **«Bloquear»:** existía en el servidor, pero ninguna pantalla lo usaba (HZ-69).
  - **Las pestañas del muro «Siguiendo» y «Empresas»:** queda una sola lista, igual en la web del estudiante, en la de
    la empresa y en la app.
  - **Los avisos de solicitudes de seguimiento:** los ya guardados no se muestran ni se cuentan, y el historial ya no
    tiene el filtro «Solicitudes».
  - **El botón «Ver vacante seleccionada»** del perfil de la empresa: solo bajaba a la tarjeta, que ya está ahí.
- **Se queda:** publicar, comentar, «me gusta», compartir, reportar, «Mi carrera» y la moderación del admin (DEC-096).
- **Perfil público del estudiante:** quien tiene sesión ve también sus publicaciones de «Comunidad Joby», como en el
  muro; sin sesión, solo las públicas. Antes eso dependía de seguirlo.
- **Base de datos:** no se toca y no hay migración. Las tablas de seguimientos, solicitudes, conexiones y bloqueos
  quedan sin usarse; los bloqueos guardados siguen ocultando lo que ocultaban.
- **Motivo:** la beta debe mostrar solo lo que se definió (DEC-058). Una red social entre estudiantes necesita reglas
  y moderación que no están.
- **Reglas afectadas:** RN-GEN-01, RN-GEN-05; HZ-69, HZ-106, HZ-130.

### DEC-098 · La presentación se hace con una siembra de demostración, sin correos
- **Fecha:** 2026-12-03 · **Decidió:** PM · **Estado:** Vigente
- **Pregunta:** — (la base de producción se reinicia para la presentación y quedaría vacía)
- **Decisión:** antes de la presentación se siembran datos ficticios y realistas que respetan las reglas del spec:
  - **Empresas:** unas 20 inventadas, con fotos libres de su giro, en todos los estados de revisión. Dos quedan
    pendientes para aprobarlas en vivo.
  - **Vacantes, estudiantes, postulaciones y comunidad:** en estados coherentes con la historia de cada empresa, como
    los dejaría la app (bitácora, avisos, snapshots, CV).
  - **Cinco cuentas para exponer:** dos estudiantes, dos empresas y una persona de la escuela.
  - **El registro con código por correo se muestra en vivo** con correos de verdad del equipo; no se siembra.
- **Precisiones del lote 14** (implementación, `docs/siembra-demo.md`):
  - Los correos inventados son de dominios `.invalid` (RFC 2606): no existen, así que nada llega a una persona real.
  - La siembra no deja correos en la cola y evita lo que dispararía uno en la tarea diaria.
  - La constancia fiscal sembrada dice que es un documento de demostración.
  - Crea la universidad y las 8 carreras si faltan; sin ellas nadie puede registrarse en una base nueva.
  - Va en una sola transacción y solo toca una base remota con `--produccion --confirmar <base>`.
  - Con `--reemplazar` borra solo lo suyo y siembra de nuevo con fechas al día.
- **Motivo:** una base vacía no deja ver cómo trabaja Joby. Sembrar por la interfaz tardaría y mandaría correos.
- **Alternativas descartadas:**
  - Nombres o logos de empresas reales: se haría pasar por ellas.
  - Correos con dominios reales inventados: alguno podría existir y recibir avisos.
- **Reglas afectadas:** ninguna cambia; la siembra las sigue (RN-EMP, RN-VAC, RN-POS, RN-NOT, RN-GEN-05).

Acuerdos registrados por el equipo antes de este spec, en `LINEA_BASE_UX.md` y `LINEA_BASE_EMPRESA.md`
("Confirmado por quien solicita la mejora"), más el diseño de cupos de
`ANALISIS_FLUJO_POSTULACION_CHAT_VACANTES.md`. El PM los confirma, modifica o retira en las sesiones de
decisión; mientras tanto, las reglas que se basan en ellos están en 🟡 Por ratificar.

Resultado: ✅ ratificado · ✏️ modificado · ⚫ retirado · ❓ pendiente · ⚪ fuera del núcleo (no se decidió).

| Acuerdo | Qué decía | Resultado |
|---|---|---|
| D-01 | Catálogo público; sesión para postular; tras verificar, perfil y luego regreso a la vacante | ✅ Retorno ratificado (DEC-008; el código no lo cumplía) · ✅ catálogo público ratificado, sin indexar en buscadores (DEC-036) |
| D-02 | Estudiantes y egresados con correo `@utchetumal.edu.mx` y matrícula | ✅ Ratificado (DEC-004) |
| D-03 | Sin bloqueo por estatus académico; aviso de trámites en estadías | ✅ Sin bloqueo por estatus (DEC-013; se elimina `INACTIVO`) · ✅ aviso ratificado (DEC-044) · perfil mínimo definido: ubicación, biografía, una habilidad y CV (DEC-039) |
| D-04 | Verificación con razón social, RFC, ubicación, contacto autorizado y CSF; logo, descripción y fotos son "información pública, no de verificación"; CSF privada y temporal | ✏️ **Modificado:** logo, descripción y una foto pasan a ser requisito para enviar y aprobar (DEC-028) · ✅ CSF ratificada y ampliada con retención y bitácora (DEC-021) |
| D-05 | Matriz de estados; editar en SIN_ENVIAR, PENDIENTE y REQUIERE_CAMBIOS; APROBADA bloqueada; reactivar → PENDIENTE | ✏️ **Modificado:** no se edita en PENDIENTE (DEC-016); la aprobada edita sus datos públicos (DEC-017); reactivar → estado de origen de la suspensión (DEC-063) o REQUIERE_CAMBIOS (rechazada) (DEC-022); se puede suspender desde REQUIERE_CAMBIOS (DEC-026) · ✅ orígenes de rechazar y suspender definidos (DEC-047) |
| D-06 | Gracia de 5 min; mensajes de 1000 caracteres; ocultar terminadas a 30 días; snapshot | ✅ gracia ratificada (DEC-038) · ✅ 1000 caracteres (DEC-040) · ✏️ **Modificado:** a los 30 días salen de "Todas" pero siguen en su pestaña (DEC-041) · ✅ snapshot ratificado, con el CV guardado una sola vez (DEC-042) |
| D-07 | Solo cifras verificables en portada; testimonios diferidos | ✅ Ratificado: la portada no muestra cifras ni conteos (DEC-086; resuelve HZ-82) · los testimonios se apagan con un interruptor que viene apagado (DEC-085) |
| D-08 | Formulario de ayuda conectado a notificaciones de admin | ✏️ **Modificado:** las consultas llegan a una bandeja del panel admin, con campana y correo a los admins (DEC-056); hoy no le llegan a nadie (HZ-68) |
| D-09 | Roles ADMIN y SUPERADMIN | ✅ Ratificado; el superadmin crea y desactiva admins desde el panel (DEC-048) |
| Fase 3 (2026-10-05) | Solo la empresa aprobada evalúa candidatos y concluye la selección; PAUSADA y VENCIDA solo bloquean postulaciones nuevas; "Cerrar recepción" y "Concluir selección" separados; reservas confirmables hasta su plazo tras concluir o suspender; suspender no altera vacantes cerradas o vencidas | ✏️ **Mayormente reemplazado:** se retiran las reservas (DEC-024); la suspensión congela todos los procesos y los cierra a los 30 días (DEC-026); en correcciones la empresa marca EN_REVISION, rechaza y concluye, pero no selecciona (DEC-019), y tras reenviar solo ve (DEC-029); se retira "Cerrar recepción" y "Concluir selección" pasa a ser "Cerrar vacante", que resuelve a los pendientes en el momento (DEC-033) · ✅ PAUSADA y VENCIDA siguen bloqueando solo postulaciones nuevas, con cierre de pendientes a 30 días de la fecha límite (DEC-031) |
| Diseño de cupos (análisis del equipo; commit `9aae903`, 2026-09-22) | Número de plazas por vacante, cierre automático al cubrirlas, chat abierto al aceptar | ⚫ **Retirado:** plazas y cierre por cupo (DEC-024, DEC-025) y chat automático al seleccionar; la empresa ve correo y teléfono (DEC-037) |
| Baja del estudiante (implementada sin acuerdo; la pantalla lo decía explícitamente) | Borrar sus postulaciones al suspender su cuenta | ✏️ **Modificado:** se cancelan y conservan; se anonimizan al borrado (DEC-009) |
