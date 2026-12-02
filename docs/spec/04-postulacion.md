# 04 · Postulación

Requisitos para postular, ventana de gracia, decisión de la empresa, contacto, copia del perfil y cierre.

## Resumen

- El camino feliz funciona: el estudiante postula, la empresa abre el expediente, decide, y el
  estudiante ve el resultado.
- **"Seleccionada" es el final dentro de Joby** y significa que la empresa quiere continuar con el
  estudiante fuera de la app (DEC-024, DEC-030). Desde KAN-41 no hay reservas, plazas, chat automático ni
  experiencias que Joby cree o acredite por su cuenta.
- **Al seleccionar, la empresa ve el correo y el teléfono** (opcional) del estudiante en su expediente
  (DEC-037, KAN-41).
- Pasados 5 minutos el estudiante no puede retirarse; se mantiene así (DEC-038).
- Desde KAN-51, para postular se piden estado y municipio, biografía, una habilidad y un CV en el perfil
  actual; la foto y la experiencia ya no (DEC-039). La barra de avance cuenta la experiencia nueva (HZ-09).
- Cada postulación copia el PDF completo del CV en la base y lo manda al navegador (HZ-16, HZ-58); se
  conserva la copia, pero cada CV se guarda una sola vez (DEC-042).

## 1. Cómo funciona hoy

Verificado el 2026-10-20 sobre `develop`.

### 1.1 Requisitos para postular — `src/actions/postulaciones.ts`
1. Cuenta de estudiante activa y con correo verificado.
2. ~~Estatus académico distinto de `INACTIVO`~~: desde KAN-35 el estatus no se revisa y `INACTIVO` ya no existe.
3. El perfil **actual** tiene estado y municipio, biografía, al menos una habilidad y un CV (RN-POS-02,
   KAN-51). La lista está en un solo lugar, `REQUISITOS_PARA_POSTULAR` (`src/lib/perfilEstudiante.ts`), y la
   usan la acción de postular (antes de la transacción y otra vez dentro, con la cuenta bloqueada), la app,
   el botón y el aviso «Perfil Incompleto» de la vacante, el aviso del perfil y el regreso a la vacante
   (RN-CTA-16). Si falta algo, la acción responde «Para postular te falta: biografía y CV.» y el aviso
   enumera solo eso. Haber llegado al 100 % alguna vez (`perfil_completado_at`) ya no cuenta.

La barra de avance del perfil ya no decide si puede postular. Sigue sugiriendo foto y experiencia, con los
mismos pesos; desde KAN-51 cuenta la experiencia agregada en el perfil y una biografía de solo espacios no
cuenta, igual que en los requisitos:

| Requisito | Peso |
|---|---|
| Base (cuenta creada) | 20 % |
| Ubicación y biografía | 20 % |
| Al menos una habilidad | 20 % |
| Foto de perfil | 15 % |
| CV (subido, generado con plantilla o Magic CV) | 15 % |
| Experiencia (la del perfil o la anterior) o proyecto | 10 % |

4. La vacante es visible (ver `03-vacante.md`) y su proceso no ha concluido.
5. Una sola postulación por estudiante y vacante (restricción única en la base). No hay límite de
   postulaciones activas ni por día.
6. Si es vacante de estadía, el modal muestra el aviso de trámites en Vinculación Académica con la
   casilla "Entiendo que…" (D-03, `src/lib/avisoEstadia.ts`), también al editar. Desde KAN-51 la revisa
   el servidor: sin `aceptaTramitesEstadia` la acción responde «Confirma que completarás los trámites de
   estadía antes de iniciar con la empresa.», al postular y al editar, también por `POST /api/v1/postulaciones`
   (HZ-85).

### 1.2 Envío y ventana de gracia
- Se guarda una copia del perfil, del CV y de las condiciones de la vacante (§1.7).
- Durante **5 minutos** el estudiante puede editarla, cancelarla o reactivarla desde "Mis postulaciones"
  (contador "EDITABLE: m:ss") y la empresa todavía no la ve.
- Pasado ese tiempo **no puede retirarse ni volver a postular** a esa vacante (HZ-43).
- Desde KAN-54, la vacante muestra lo que de verdad puede hacer (`estadoBotonPostular`, HZ-66):
  - sin postulación, o cancelada por él y todavía en la gracia: el botón para postular;
  - cancelada por él y fuera de la gracia: «Postulación cancelada» y «Ya no puedes volver a postularte a
    esta vacante.»;
  - cancelada con la baja o la desactivación de la cuenta: «Postulación cancelada» y el aviso de la cuenta;
  - «Postulación cancelada» y el texto de debajo son provisionales (ticket 29 en `tickets.md`);
  - en cualquier otro estado: «Solicitud Enviada con Éxito».
- El modal para postularse cabe en cualquier pantalla y se desplaza por dentro (HZ-101, KAN-54).
- El aviso a la empresa de una postulación nueva se crea solo cuando corre el cron (HZ-02).

### 1.3 Decisión de la empresa — `postulaciones.ts:436-700`, `src/lib/transicionesPostulacion.ts`

```mermaid
stateDiagram-v2
    [*] --> ENVIADA: estudiante postula
    ENVIADA --> CANCELADA: estudiante (solo 5 min)
    ENVIADA --> VISTA: empresa abre el expediente
    ENVIADA --> EN_REVISION
    VISTA --> EN_REVISION
    ENVIADA --> ACEPTADA
    VISTA --> ACEPTADA
    EN_REVISION --> ACEPTADA
    ENVIADA --> RECHAZADA
    VISTA --> RECHAZADA
    EN_REVISION --> RECHAZADA: empresa, o cierre automático (cron)
    ACEPTADA --> [*]
    RECHAZADA --> [*]
    CANCELADA --> [*]
```

- Botones de la empresa: "En Revisión", "Seleccionar" y "Rechazar"
  (`ModalCambiarEstatusCandidato.tsx:22-43`). Solo una empresa `APROBADA` cambia estados.
- **Mensaje al estudiante** (RN-POS-11, KAN-41): obligatorio al seleccionar (hasta 1000 caracteres); en
  "En Revisión" y "Rechazar" es opcional y, si la empresa no escribe, Joby envía el texto predeterminado. El
  modal marca «(obligatorio)» u «(opcional)» y dice qué enviará Joby.
- `ACEPTADA`, `RECHAZADA` y `CANCELADA` son finales.
- Cada decisión crea un evento de historial, una notificación en la app y un correo en la cola. Ningún aviso
  ni correo muestra el nombre interno de un estado (HZ-54); se usan las etiquetas («En revisión», «No
  seleccionada»).
- **Seleccionar** (`seleccionarCandidato.ts`, KAN-41): la postulación queda ACEPTADA, sin reserva ni
  vencimiento; el aviso y el correo dicen «La empresa quiere continuar contigo y te contactará para los
  siguientes pasos.» con el mensaje de la empresa (título provisional «Una empresa quiere continuar
  contigo»). No crea perfiles de comunidad ni invitación de chat. Se puede seleccionar a varios mientras la
  vacante no se cierre.

### 1.4 Reserva de plaza ⚫ Retirada (DEC-024, KAN-41) — `responderOfertaPlaza.ts`, `expirarReservas.ts`
> Funcionalidad introducida en `9aae903` (2026-09-22). Desde KAN-41 nadie la llama: seleccionar no crea
> reservas, la vacante no tiene número de plazas, no hay botones para confirmar o declinar, la tarea diaria
> no vence reservas y la baja no libera plazas. Las tablas (`AsignacionPlaza`, `Vacante.numPosiciones`) se quedan
> sin usarse (DEC-001); los servicios `responderOfertaPlaza.ts` y `expirarReservas.ts` se borraron el 2026-11-30
> (HZ-110). Se documenta como era, para referencia.

Cómo funcionaba (verificado 2026-10-20):
- La vacante tiene un número de plazas (1–99, `vacanteForm.ts:40`), que el estudiante ve como "N plazas
  disponibles" (`ModalDetalleVacante.tsx:106`).
- Una reserva vigente cuenta contra el cupo: si las reservas vigentes más las confirmadas llegan al
  total, la empresa no puede aceptar a nadie más ("Capacidad agotada", `seleccionarCandidato.ts:146-153`;
  `transaccion.ts:76-81`).
- La vacante **sigue abierta** mientras haya reservas; solo se cierra sola cuando las **confirmadas**
  llegan al total (`responderOfertaPlaza.ts:122-130`), y entonces el sistema rechaza al resto.
- Declinar o dejar vencer la reserva **libera la plaza** y avisa a la empresa; la postulación sigue
  `ACEPTADA` ("Seleccionada").
- Una vacante con postulaciones no se puede eliminar, solo cerrar (`vacanteEliminacion.ts`, RN-VAC-08).

Al pasar a `ACEPTADA`, en una sola transacción (`seleccionarCandidato.ts:47-318`):
1. Se crea una **reserva** (`RESERVADA`) que vence en **3 días**.
2. Se crean perfiles de comunidad del estudiante y la empresa (la empresa con perfil público) y una
   **invitación de chat** de 14 días. Si algo de esto falla, se revierte toda la selección (HZ-23).
3. El estudiante ve un banner para **confirmar** o **declinar**.

| Resultado | Reserva | Postulación | Qué ve cada lado |
|---|---|---|---|
| Confirma | `CONFIRMADA` | `ACEPTADA` | Plaza ocupada. Si se llenan todas, la vacante se cierra (cupo cubierto) |
| Declina | `DECLINADA` | **sigue `ACEPTADA`** | Estudiante: "Seleccionada" + "Oferta declinada". Empresa: solo una notificación |
| No responde | `VENCIDA` (cron o al intentar responder tarde) | **sigue `ACEPTADA`** | Sin aviso al estudiante |

⚠️ La tabla de candidatos de la empresa **no muestra** el estado de la reserva, y la app móvil no
permite confirmarla (HZ-33).

### 1.5 Lo que ve el estudiante — `src/app/(dashboard)/mis-postulaciones`
- Pestañas Todas, En Proceso, Seleccionadas, No seleccionadas y Canceladas; historial de eventos. Desde
  KAN-41 ya no hay banner de reserva ni botones de «Confirmar Plaza» o «Declinar».
- **Desde KAN-42** (RN-POS-14): «Todas» deja fuera las `RECHAZADA` y `CANCELADA` con más de 30 días de
  terminadas, que siguen en sus pestañas. El filtro va en la consulta (`misPostulaciones.ts`), así los conteos
  y «Cargar más postulaciones» coinciden con lo que se ve. La API móvil sigue devolviendo todo.
- **Desde KAN-42** (HZ-67): la tarjeta dice quién escribió el mensaje: «Mensaje de la empresa» o «Aviso de Joby»
  (DEC-083). Lo que hizo el propio estudiante y el «Vista» no se muestran como mensaje.
- **Desde KAN-42** (RN-POS-12, RN-POS-05): a cada tarjeta llega solo lo que muestra. Sin notas internas, sin
  datos privados de la empresa, sin el CV y sin la copia completa del perfil. «Ver mi envío» abre el CV por su
  dirección.

### 1.6 Contacto entre la empresa y el estudiante
- **Desde KAN-41** (RN-POS-15): del candidato seleccionado, el expediente muestra a la empresa una sección
  «Contacto» con el correo de su cuenta y su teléfono, o «No registró teléfono». Se leen de la cuenta viva
  (no van en la copia del perfil) solo si la postulación está ACEPTADA y la cuenta ACTIVA; antes de
  seleccionar, o con la cuenta dada de baja o desactivada, no aparecen. Junto al sobre ya no aparece la
  matrícula.
- El teléfono es un campo opcional del paso 1 de «Editar perfil» («Teléfono de contacto»), con formato
  abierto: un `+` opcional y de 7 a 15 dígitos, para alumnos de México y de Belice (PM, 2026-11-09). El modal
  de postular avisa «Si la empresa te selecciona, verá tu correo y tu teléfono. Tu CV lo ve desde que te
  postulas, con los datos que incluya.» (la segunda frase, desde KAN-42; HZ-103).
- La empresa ve el CV completo desde que el estudiante postula, con los datos que traiga; Joby no lo
  modifica, tampoco el que genera, que lleva el correo de la cuenta (HZ-103, PM 2026-11-12).
- El chat sigue aparte: "Invitar a Conversar" desde el expediente (`ExpedienteDecisionBar.tsx`), que el
  estudiante debe aceptar. Seleccionar ya no envía invitación. El chat no tiene moderación ni reportes, y
  sus documentos se guardan en la base.

### 1.7 Copia del perfil y del CV — `src/lib/postulaciones/snapshot.ts`, `src/lib/cv/archivoCV.ts`
- `perfil_snapshot` (JSON): identidad (nombre, matrícula, carrera, ubicación), biografía, habilidades,
  idiomas, experiencia, proyectos, educación y enlaces.
- **Desde KAN-42** (DEC-042): cada PDF de CV es una fila de `ArchivoCV`, una vez por estudiante y contenido
  (sha256). `Estudiante.cvArchivoId` es el CV del perfil y `Postulacion.cvArchivoId`, el que se envió. El
  archivo que ya nada usa se borra en la misma operación que lo dejó sin uso (PM, 2026-11-12). Sigue en la
  base; no hay servicio de archivos.
- El PDF se abre por `/api/cv/postulacion/[id]` (la empresa de la vacante con las reglas del expediente, el
  estudiante o un admin; para los demás, «no encontrado») y `/api/cv/perfil` (su dueño). La regla es la de
  `accesoPostulacion.ts`, la misma del expediente. El perfil público `/p` lo incrusta como antes, hasta KAN-39.
- `vacante_snapshot`: condiciones de la vacante; ninguna pantalla lo muestra. Desde KAN-40 las condiciones no
  cambian con postulantes, así que «Detalles» muestra lo que el estudiante aceptó (HZ-62).

## 2. Reglas

### RN-POS-01 · Cualquier estudiante verificado puede postular, sin importar su estatus académico (D-03)
Decisión: 🟢 Aprobada (DEC-013, DEC-039) · Código: ✅ Cumple (KAN-35 quitó `INACTIVO` y su bloqueo)

### RN-POS-02 · Para postular, el perfil actual tiene ubicación, biografía, una habilidad y un CV
Decisión: 🟢 Aprobada (DEC-039) · Código: ✅ Cumple (KAN-51: `REQUISITOS_PARA_POSTULAR`, ver §1.1)
- **Dado** un estudiante verificado
- **Cuando** postula
- **Entonces** su perfil actual debe tener estado y municipio elegidos, biografía, al menos una habilidad
  y un CV
- No se exigen foto ni experiencia o proyectos.
- Si falta algo, el aviso enumera solo lo que le falta.

### RN-POS-03 · Un estudiante postula una sola vez por vacante
Decisión: 🟢 Aprobada (DEC-038) · Código: ✅ Cumple (KAN-34)
Dentro de los 5 minutos de gracia puede cancelar y reactivar; después no puede volver a postular. Lo que
se canceló con la baja o la desactivación de la cuenta no se reactiva ni se vuelve a enviar, aunque
siguiera dentro de la gracia (`canceladaConLaCuenta`).
La vacante aplica la misma regla en su botón (`estadoBotonPostular`, KAN-54).
Desde KAN-40, si la empresa cambió las condiciones de la vacante mientras la postulación estaba cancelada,
reactivarla se rechaza y el estudiante vuelve a postularse desde la vacante (RN-VAC-09).

### RN-POS-04 · El estudiante puede editar o cancelar su postulación solo durante 5 minutos
Decisión: 🟢 Aprobada (DEC-038) · Código: ✅ Cumple (desde KAN-54 el botón de la vacante deja volver a postular dentro de la gracia, HZ-66)
Durante ese tiempo la empresa no la ve. Después no puede retirarse.

### RN-POS-05 · La empresa ve la postulación tal como se envió (copia del perfil y del CV)
Decisión: 🟢 Aprobada (D-06, DEC-042) · Código: ✅ Cumple (KAN-42: `ArchivoCV`, `/api/cv/postulacion/[id]`, listas sin el PDF ni la copia completa)
- Cada archivo de CV se guarda una sola vez en la base y las postulaciones lo referencian.
- El archivo que ya nada usa, ni el perfil ni ninguna postulación, se borra (PM, 2026-11-12).
- Las listas no envían el CV; se abre por una dirección que revisa permisos (empresa de esa postulación,
  el estudiante o un admin).

### RN-POS-06 · Solo una empresa aprobada selecciona; en correcciones también marca EN_REVISION, rechaza y cierra
Decisión: 🟢 Aprobada (DEC-019, DEC-029) · Código: ✅ Cumple (KAN-37)
- Seleccionar exige APROBADA.
- En REQUIERE_CAMBIOS, después de haber estado aprobada: EN_REVISION, rechazar y "Cerrar vacante" (DEC-033). Abrir el
  expediente la marca «Vista» (PM, 2026-11-19).
- En PENDIENTE tras reenviar sus correcciones: solo ve (DEC-029).
- Detalle por estado de la empresa en RN-EMP-07.
- **Cómo quedó (KAN-37):** `permisosEmpresa` en `marcarPostulacionVistaAction`, `cambiarEstatusPostulacionAction`,
  `seleccionarCandidatoService` y `cerrarVacanteAction`, antes y dentro de la transacción (con la empresa bloqueada).
  En correcciones, el modal de decisión no ofrece «Seleccionar» y dice por qué. Pruebas en `postulaciones.test.ts`,
  `seleccionarCandidato.test.ts`, `vacantes.test.ts`, `ModalCambiarEstatusCandidato.test.tsx` y
  `estadosEmpresa.integration.test.ts`.

### RN-POS-07 · ACEPTADA, RECHAZADA y CANCELADA son estados finales
Decisión: 🟢 Aprobada (DEC-073; regla "D09" de `ANALISIS_FLUJO_POSTULACION_CHAT_VACANTES.md`) · Código: ✅ Cumple
Excepción: una postulación CANCELADA dentro de su ventana de gracia se puede reactivar (DEC-038, RN-POS-04).

### RN-POS-08 · "Seleccionada" (ACEPTADA) es el estado final dentro de Joby: la empresa quiere continuar con el estudiante
Decisión: 🟢 Aprobada (DEC-024, DEC-030, DEC-033) · Código: ✅ Cumple (KAN-41: sin reserva, aviso y correo con el texto de Joby y el mensaje de la empresa, sin experiencia laboral automática)
- **Dado** una postulación en proceso
- **Cuando** la empresa la selecciona escribiendo su mensaje al estudiante (obligatorio)
- **Entonces** queda ACEPTADA ("Seleccionada") sin reserva, confirmación ni vencimiento
- **Y** el estudiante recibe el aviso "La empresa quiere continuar contigo y te contactará para los
  siguientes pasos" junto con el mensaje de la empresa (entrevista, pruebas u oferta)
- **Y** la empresa ve su correo y su teléfono (RN-POS-15)
- Entrevistas, pruebas, oferta y contratación se coordinan fuera de la app; si al final no lo contrata,
  nada cambia en Joby
- El modal de la empresa advierte: "Selecciona a quien quieras contactar para seguir el proceso fuera de
  Joby. Es definitivo."
- Seleccionar no crea una experiencia laboral en el perfil del estudiante
- Los estados visibles para el estudiante siguen siendo Enviada, Vista, En revisión, Seleccionada y No
  seleccionada (DEC-030)
- Mientras la empresa no cierre la vacante, puede seleccionar a más candidatos
- **Cuando** la empresa presiona "Cerrar vacante" (antes "Concluir selección", DEC-033)
- **Entonces** la vacante se cierra y los pendientes pasan a RECHAZADA ("No seleccionada") con aviso, en el momento

### RN-POS-09 · Ambos lados ven el mismo estado final de la postulación
Decisión: 🟢 Aprobada (DEC-073) · Código: ✅ Cumple (KAN-41: sin reservas, los dos lados ven el mismo estado; HZ-33 resuelto)

### RN-POS-10 · Toda postulación termina con una respuesta para el estudiante
Decisión: 🟢 Aprobada (empresa: DEC-019, DEC-023, DEC-026 · vacante cerrada o vencida: DEC-031, DEC-033 · retirada por la escuela: DEC-046) · Código: ✅ Cumple (la vacante vencida se resuelve a los 30 días, KAN-28; "Cerrar vacante" responde al momento, KAN-50, y el retiro por la escuela también, KAN-46; la empresa suspendida, a los 30 días, KAN-37; una rechazada no tiene candidatos, DEC-084; HZ-27)
Ningún evento (pausa, vencimiento, cierre, retiro por la escuela, suspensión de la empresa) deja una
postulación "en proceso" sin plazo.

### RN-POS-11 · El mensaje al estudiante es obligatorio al seleccionar y opcional en "En revisión" y al rechazar
Decisión: 🟢 Aprobada (DEC-030, DEC-040) · Código: ✅ Cumple (KAN-41: `textosDecision.ts`, en el servidor y en el modal)
- Si la empresa no escribe en "En revisión", Joby envía "La empresa está revisando tu postulación".
- Si no escribe al rechazar, Joby envía "Gracias por tu interés. En esta ocasión la empresa decidió
  continuar con otros candidatos".
- Máximo 1000 caracteres. El formulario marca cuándo es obligatorio.

### RN-POS-12 · El estudiante nunca ve las notas internas ni datos privados de la empresa
Decisión: 🟢 Aprobada (DEC-073) · Código: ✅ Cumple (KAN-42: «Mis postulaciones» lee solo lo que muestra cada tarjeta, `misPostulaciones.ts`; HZ-04)

### RN-POS-13 · Seleccionar a un candidato no depende del chat ni de la comunidad
Decisión: 🟢 Aprobada (DEC-037; el chat sigue aparte como hoy y se define después, DEC-058) · Código: ✅ Cumple (KAN-41)
Seleccionar no crea invitaciones de chat ni perfiles de comunidad; una falla de esas funciones no
revierte la selección.

### RN-POS-14 · Las postulaciones terminadas salen de "Todas" a los 30 días, pero siguen en su pestaña
Decisión: 🟢 Aprobada (DEC-041, modifica D-06) · Código: ✅ Cumple en web (KAN-42: filtro en la consulta, `filtroPestanaPostulaciones`; HZ-15). La API móvil devuelve todas
- "No seleccionadas" y "Canceladas" con más de 30 días no aparecen en "Todas", pero sí en sus pestañas.
- El filtro se aplica en la consulta, así los conteos y "Cargar más" coinciden.

### RN-POS-15 · Al seleccionar, la empresa ve el correo y el teléfono del estudiante
Decisión: 🟢 Aprobada (DEC-037) · Código: ✅ Cumple (KAN-41: `Estudiante.telefono`, `contactoSeleccionado.ts`, expediente y modal de postular. KAN-37: la ve la empresa que puede ver a sus candidatos, también en correcciones o en revisión; suspendida, no. KAN-42: aviso del modal por HZ-103)
- **Dado** un candidato seleccionado
- **Entonces** su expediente muestra a la empresa el correo de su cuenta y, si lo registró, su teléfono
- Antes de seleccionar no los ve.
- El teléfono es un campo opcional nuevo del perfil del estudiante: en el paso 1 de «Editar perfil», con formato
  abierto (un `+` opcional y de 7 a 15 dígitos; México y Belice, PM 2026-11-09).
- El modal de postular avisa: "Si la empresa te selecciona, verá tu correo y tu teléfono". Desde KAN-42 agrega
  «Tu CV lo ve desde que te postulas, con los datos que incluya.» (provisional).
- Si la cuenta del estudiante está dada de baja o desactivada, la empresa deja de verlos (DEC-037,
  DEC-069).
- El CV no cambia esta regla: la empresa lo ve completo desde que el estudiante postula, con los datos que
  traiga, y Joby no lo modifica, tampoco el que genera (HZ-103, precisión de DEC-037 del 2026-11-12).

### RN-POS-16 · En vacantes de estadía se avisa de los trámites en Vinculación antes de postular (D-03)
Decisión: 🟢 Aprobada (DEC-044) · Código: ✅ Cumple (KAN-51: lo revisan la acción y la app, el modal de edición lo muestra y «Acerca de» ya no contradice D-03)

## 3. Preguntas abiertas de este dominio

P-POS-01 a P-POS-10 en [`preguntas-abiertas.md`](preguntas-abiertas.md#postulación): todas respondidas
(2026-10-20).

## 4. Hallazgos relacionados

HZ-04, HZ-09, HZ-13, HZ-15, HZ-16, HZ-23, HZ-27, HZ-33, HZ-40, HZ-43, HZ-58, HZ-61, HZ-62, HZ-64, HZ-66,
HZ-67, HZ-85, HZ-101 en [`hallazgos.md`](hallazgos.md).
