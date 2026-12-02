# 03 · Vacante

Creación, publicación, pausa, vencimiento, cierre y eliminación de vacantes.

## Resumen

- Desde KAN-40, crear, reactivar, extender, editar y eliminar exigen empresa `APROBADA`; pausar no (RN-VAC-01).
  Desde KAN-37 «Cerrar vacante» lo puede usar también la empresa en correcciones que ya fue aprobada
  (`permisosEmpresa`, RN-POS-06).
- Desde KAN-50 la empresa tiene "Pausar" y "Cerrar vacante" (DEC-033). "Cerrar vacante" responde en el
  momento a todos los pendientes, también a los que siguen en su gracia (DEC-067); "Cerrar recepción" se
  retiró.
- El vencimiento por fecha límite lo registra la tarea diaria cada noche (KAN-28); el catálogo, postular y
  la tarea deciden con la misma regla en hora de Chetumal (KAN-27). La fecha límite va de mañana a 90 días,
  al crear, editar y extender (DEC-032, KAN-40).
- Los postulantes sin respuesta de una vacante vencida se cierran a los 30 días de la fecha límite, con
  recordatorios a la empresa los días 15 y 27 (DEC-031, KAN-28).
- Desde KAN-46 la escuela puede retirar una vacante que todavía no esté concluida: queda cerrada y sus
  pendientes reciben respuesta en ese momento (RN-VAC-12, DEC-046).
- El estudiante ve la vacante **actual**, no las condiciones con las que postuló (HZ-62); desde KAN-40,
  con postulantes las condiciones ya no se pueden editar (DEC-034), así que coinciden.

## 1. Cómo funciona hoy

Verificado el 2026-10-20 sobre `develop`.

### 1.1 Datos de una vacante — `src/lib/vacanteForm.ts`, `src/actions/vacantes.ts:13-105`
Título (5–100), descripción (mín. 20, sin máximo), tipo de contrato (`ESTADIA`, `MEDIO_TIEMPO`,
`TIEMPO_COMPLETO`), modalidad (`PRESENCIAL`, `HIBRIDO`, `REMOTO`), estado y municipio, horario
(`HH:mm - HH:mm`), al menos una habilidad o un idioma, sueldo mínimo y máximo opcionales y **fecha límite** obligatoria: **de mañana a 90 días** en Chetumal, al crear,
al editar (también para acortarla) y al extender (`vacanteFechaLimite.ts`, KAN-40). El calendario no deja
elegir fuera del rango y dice «De mañana a 90 días (hasta el …).»; el servidor lo revisa con la misma
función. Se guarda a las 00:00Z de la fecha elegida y el formulario avisa "Recibe postulaciones hasta el
…, 23:59 (hora de Chetumal)".

### 1.2 Dónde la gestiona la empresa
Panel de empresa → menú **"Vacantes"** (`/empresa/vacantes`). Pestañas *Activas* (ABIERTA y PAUSADA),
*Vencidas* y *Cerradas*, sin contadores (`VacantesClient.tsx:40-44`). Cada tarjeta tiene el lápiz
"Editar vacante" y **"Ver detalles"**, que abre una ventana con los botones de acción
(`DetalleVacanteModal.tsx`). A una empresa no aprobada no se le ofrecen el lápiz, "Extender convocatoria",
"Reactivar", "Eliminar Vacante" ni "Cerrar vacante"; sí "Pausar" (KAN-40). Las tarjetas no muestran cuántos
candidatos esperan respuesta; la lista carga los postulantes de cada vacante (sin contar las canceladas) solo
para bloquear las condiciones en el formulario (`vacanteEmpresa.ts`, RN-VAC-09).

### 1.3 Estados y transiciones

| Origen → Destino | Quién | Condición | Efecto en postulaciones |
|---|---|---|---|
| (nueva) → `ABIERTA` | Empresa aprobada | `vacantes.ts:160` | — |
| `ABIERTA` → `PAUSADA` | Empresa (cualquier estado) o admin al suspenderla | — | Ninguno; siguen evaluables |
| `PAUSADA` → `ABIERTA` | Empresa aprobada | No concluida y fecha vigente | — |
| `ABIERTA`/`PAUSADA` → `VENCIDA` | Automático: la tarea diaria cada noche (KAN-28) y al abrir la empresa `/empresa/vacantes` | Terminó el día de la fecha límite, hora de Chetumal (RN-VAC-04) | Ninguno |
| `VENCIDA`/`ABIERTA`/`PAUSADA` → `ABIERTA` ("Extender convocatoria") | Empresa aprobada | No `CERRADA` ni concluida; fecha de mañana a 90 días | — |
| → `CERRADA` + concluida ("Cerrar vacante") | Empresa aprobada, o en correcciones si ya fue aprobada (`cerrarVacanteAction` con `permisosEmpresa`, KAN-37) | Que no esté concluida; también una que se cerró con el antiguo "Cerrar recepción" | En la misma transacción, cada postulación Enviada, Vista o En revisión pasa a RECHAZADA, también las que siguen en su gracia, con mensaje, campana y correo en la cola (KAN-50). Sin `TrabajoCierre` |
| → `CERRADA` + concluida (`CUPO_CUBIERTO`) | Automático | Las plazas confirmadas llegaban al total | ⚫ Retirado (DEC-024, DEC-025, KAN-41): ya no hay plazas. El trabajo de cierre por lotes sigue para la empresa desactivada y para los trabajos de cupo encolados antes |
| `CERRADA` por cupo → reabierta | Automático | Un estudiante confirmado se daba de baja | ⚫ Retirado (DEC-024, KAN-41) |
| → `CERRADA` + concluida (`RETIRADA_ESCUELA`, "Retirar vacante") | Admin (`retirarVacanteAction`, RN-VAC-12) | Que no esté concluida (PM, 2026-11-17) | Lo mismo que "Cerrar vacante", con el mensaje «La vacante ya no está disponible. Te invitamos a seguir postulando.»; la empresa recibe el motivo (KAN-46) |

- **"Cerrar vacante"** abre una confirmación que explica que es definitivo y que los pendientes, también
  los que se postularon hace menos de 5 minutos, recibirán «No seleccionada» con un aviso y un correo
  (`DetalleVacanteModal.tsx`, texto provisional). El mensaje al estudiante es el de siempre: «Convocatoria
  concluida: La empresa dio por concluido el proceso de selección. Tu candidatura no fue seleccionada.»
- La respuesta a cada candidato la escribe `resolverCandidaturaPorCierre`
  (`src/lib/postulaciones/cierreVacante.ts`), que también usa el trabajo de cierre por lotes para el cupo
  cubierto y la empresa desactivada; ese trabajo sí espera a que termine la gracia (RN-CTA-11).
- **"Recepción cerrada" y "concluida" se ven igual**: badge "Cerrada" en la lista de la empresa y
  "Convocatoria cerrada" para el estudiante.

### 1.4 Lo que ve el estudiante — `src/app/(dashboard)/mis-postulaciones`
- Su postulación sigue "Enviada", "Vista" o "En revisión" (filtro "En proceso"), con la etiqueta
  "Convocatoria pausada", "vencida" o "cerrada" (`PostulacionCard.tsx:276-282`). Una vacante vencida
  sin sincronizar no muestra etiqueta.
- "Detalles" abre la **vacante actual** (`mis-postulaciones/page.tsx:61-64`,
  `ModalDetalleVacante.tsx:59-139`). La copia de condiciones que se guarda al postular
  (`vacante_snapshot`: título, descripción, contrato, modalidad, ubicación, horario, sueldo, empresa;
  `snapshot.ts:171-184`) **no se muestra en ninguna pantalla** (HZ-62). "Ver mi Envío" solo muestra su
  perfil y CV congelados.
- La app móvil no tiene pantalla de postulaciones; su API devuelve los estados sin mensajes
  (`api/v1/postulaciones/route.ts:44-94`).

### 1.5 Visibilidad pública — `src/lib/vacanteEstatus.ts:23-29`, `src/app/vacantes/page.tsx`
- **Catálogo `/vacantes`, sin cuenta:** solo ABIERTA, de empresa APROBADA y vigentes, 12 por página,
  con búsqueda y filtros (`vacantes/page.tsx:67-95`). Se llega desde el buscador de la portada y el pie
  de página; dice "No necesitas cuenta para verlas; sí la necesitas para postularte" (`:151`).
- **Detalle:** no hay página propia; es el perfil público de la empresa con la vacante resaltada
  (sueldo, horario, modalidad, descripción y "Recibe postulaciones hasta el …, 23:59 (hora de
  Chetumal)") (`perfil-publico-empresa/[id]/page.tsx`). Si ya no recibe postulaciones, el botón lo dice y
  no abre el formulario.
- **Postular sin sesión:** abre el inicio de sesión en la misma página y regresa a la vacante. Quien se
  registra va a completar su perfil con un aviso de la vacante y, en cuanto tiene lo necesario, Joby lo
  regresa a ella; la vacante guardada dura 24 horas (RN-CTA-16, KAN-33).
- **Buscadores:** `/vacantes` y la cartelera `/tv` llevan `noindex` (KAN-40; `/tv` por respuesta del PM,
  2026-11-09). La portada se indexa. El perfil público de la empresa, donde está el detalle de la vacante,
  todavía no lo lleva (KAN-39). No hay `robots.txt` ni sitemap.
- `GET /api/vacantes` es pública, entrega hasta 100 por consulta y no tiene límite de peticiones.
- El catálogo, el inicio, `GET /api/vacantes`, el botón "Postular" y la acción de postular usan la misma
  regla: hasta las 23:59:59 de la fecha límite, hora de Chetumal (RN-VAC-04, KAN-27).
- ⚠️ Fuera del catálogo se ven vacantes de empresas no aprobadas o cerradas: recomendaciones, enlace o
  QR, comunidad (HZ-29, HZ-30, HZ-47, HZ-50).
- ⚠️ El perfil público muestra nombre, apellido y foto de estudiantes que compartieron su experiencia,
  aunque tengan apagada "Visibilidad Pública en Internet" (HZ-63).

### 1.6 Editar — `editarVacanteAction`, `vacanteCondiciones.ts`, `FormularioVacante.tsx`
- Solo una empresa aprobada y solo en `ABIERTA` o `PAUSADA` sin concluir (KAN-40).
- **Con postulantes** (todas las postulaciones menos las canceladas) no cambian sueldo, modalidad, estado y
  municipio, horario ni tipo de contrato. El formulario los muestra bloqueados («Bloqueado: ya hay
  postulantes.») con el aviso «Esta vacante ya tiene N postulantes. Para respetar las condiciones con las
  que se postularon… cierra esta vacante y publica otra.» (texto provisional), y los envía tal como están
  guardados. El servidor cuenta los postulantes con la Empresa bloqueada (nadie postula ni cancela mientras
  tanto) y rechaza cualquier cambio de condiciones sin escribir; solo guarda título, descripción,
  requisitos y fecha. Un horario antiguo en otro formato se compara, no se valida.
- Sin postulantes, o con todas canceladas, se edita todo. Como una cancelada no fija las condiciones, la
  empresa puede cambiarlas durante la gracia del estudiante; si lo hace, reactivar esa postulación se rechaza
  («La empresa cambió las condiciones de la vacante después de que cancelaste…», texto provisional) y el
  estudiante vuelve a postularse desde la vacante: ve las condiciones nuevas, se guarda la copia otra vez y,
  en una estadía, confirma los trámites (RN-POS-16).
- La fecha va de mañana a 90 días; se puede acortar (PM, 2026-11-09).
- Pide confirmar dos veces y no avisa a nadie: no crea notificación, correo ni evento.

### 1.7 Eliminar — `eliminarVacanteAction`, `vacanteEliminacion.ts`
- Solo una empresa aprobada (KAN-40), y solo si la vacante nunca tuvo cierre, postulaciones (aun
  canceladas), reservas, trabajos de cierre, publicaciones, solicitudes de contacto, chats ni avisos que
  apunten a ella. Si tiene historial, la única salida es cerrarla.
- "Ver detalles" → "Eliminar Vacante" → "¿CONFIRMAS ELIMINAR?" → "SÍ, BORRAR". El botón solo aparece cuando
  de verdad se puede borrar: la página de vacantes calcula `eliminable` con la misma revisión que usa el
  servidor (`vacantesEliminables`, tres consultas para toda la lista).
- No existe duplicar, archivar ni ocultar vacantes. Desde KAN-46 la escuela ve todas en `/admin/vacantes` y
  puede retirar una (RN-VAC-12, DEC-046).

## 2. Reglas

### RN-VAC-01 · Solo una empresa aprobada crea, reabre, extiende, edita o elimina vacantes
Decisión: 🟢 Aprobada (DEC-034, DEC-035) · Código: ✅ Cumple (KAN-40: el servidor lo revisa en las cinco acciones y la pantalla no las ofrece a una empresa no aprobada)
Excepción: en correcciones la empresa puede cerrar sus vacantes (DEC-019, DEC-033). Aún no existe: hasta el
ticket 12 (KAN-37) solo cierra una empresa aprobada.
Mensaje (provisional): «Solo las empresas verificadas pueden publicar | reactivar | extender | editar |
eliminar | cerrar vacantes.»

### RN-VAC-02 · Una vacante recibe postulaciones solo si está abierta, vigente y su empresa aprobada
Decisión: 🟢 Aprobada (DEC-073) · Código: ✅ Cumple (postular, en la web y en la app, desde KAN-40; recomendaciones y enlace con la misma regla, KAN-45 y KAN-27; vacantes pausadas en correcciones, KAN-37; el perfil público solo muestra empresas aprobadas, KAN-39)

### RN-VAC-03 · Las vacantes se ven sin cuenta, pero no se indexan en buscadores; postular exige sesión
Decisión: 🟢 Aprobada (D-01, DEC-036, DEC-072) · Código: ✅ Cumple (públicas y con sesión para postular; `/vacantes` y `/tv` llevan `noindex` desde KAN-40, y el perfil público de la empresa y `/p` desde KAN-39)
- El catálogo `/vacantes` y el detalle de la vacante en el perfil público de la empresa se ven sin
  cuenta y llevan `noindex`. La cartelera `/tv` también (PM, 2026-11-09).
- Todo el perfil público de la empresa y el perfil público del estudiante (`/p`) también llevan
  `noindex`; se comparten por enlace o QR (DEC-072, RN-GEN-03).
- La portada sí se indexa.

### RN-VAC-04 · Una vacante vence al terminar el día de su fecha límite (hora de Chetumal)
Decisión: 🟢 Aprobada (DEC-061; regla general en RN-GEN-04) · Código: ✅ Cumple (catálogo, inicio, API, botón y acción de postular, KAN-27; la tarea diaria la vence cada noche, KAN-28)
Recibe postulaciones hasta las 23:59:59 de su fecha límite, hora de Chetumal (`America/Cancun`).
- **Precisión (2026-11-03):** una sola hora oficial aunque la empresa o el estudiante estén en otra
  ciudad; junto a la fecha límite se indica «hora de Chetumal» (por confirmar con el PM).

### RN-VAC-05 · Pausar detiene las postulaciones nuevas sin afectar las existentes
Decisión: 🟢 Aprobada (DEC-033; sin aviso al estudiante, solo la etiqueta en su postulación, DEC-054) · Código: ✅ Cumple
Es la forma de dejar de recibir postulaciones y seguir evaluando; se puede reabrir. Una vacante
pausada también vence en su fecha límite (RN-VAC-07).

### RN-VAC-06 · "Cerrar vacante" resuelve en el momento a todos los postulantes pendientes y les avisa
Decisión: 🟢 Aprobada (DEC-033, DEC-067) · Código: ✅ Cumple (KAN-50: `cerrarVacanteAction` y `responderPendientesAlCerrar`; desde KAN-37 también la empresa en correcciones que ya fue aprobada)
- **Dado** una vacante con postulaciones ENVIADA, VISTA o EN_REVISION
- **Cuando** la empresa presiona "Cerrar vacante" y confirma
- **Entonces** la vacante queda CERRADA y esas postulaciones pasan a RECHAZADA ("No seleccionada") en la
  misma operación, con mensaje y aviso al estudiante
- **Y** las que siguen en sus 5 minutos de gracia también pasan a RECHAZADA en ese momento, con el
  mismo mensaje y aviso; no esperan a la tarea diaria (DEC-067)
- La confirmación explica que es definitivo y qué recibirán los pendientes.
- "Cerrar recepción" se retira; CERRADA siempre significa que todos tienen respuesta.

### RN-VAC-07 · Los pendientes de una vacante vencida se cierran a los 30 días de su fecha límite
Decisión: 🟢 Aprobada (DEC-031, DEC-071) · Código: ✅ Cumple (tarea diaria, KAN-28; lo de empresas suspendidas, con RN-EMP-09, KAN-37)
- **Dado** una vacante (abierta o pausada) cuya fecha límite pasó con postulaciones ENVIADA, VISTA o
  EN_REVISION
- **Cuando** pasan 15 días y cuando faltan 3 para el día 30
- **Entonces** la empresa recibe un recordatorio por correo (DEC-053): "Tienes N candidatos sin
  respuesta en «vacante»"
- **Cuando** se cumplen 30 días
- **Entonces** esas postulaciones pasan a RECHAZADA con el mensaje de Joby "La convocatoria terminó sin
  una respuesta de la empresa. Te invitamos a seguir postulando", y el estudiante recibe aviso
- Si la empresa extiende la vacante antes del día 30, el plazo se reinicia con la nueva fecha; si la
  extiende después, las postulaciones ya cerradas siguen cerradas.
- Si la empresa está suspendida aplica también RN-EMP-09 (DEC-026); se cumple el primer plazo que
  llegue.
- El plazo no se detiene si la empresa está en revisión de la escuela (DEC-029, DEC-071).
- Lo hace la tarea diaria (RN-NOT-09), que también marca las vacantes vencidas (HZ-12).
- Los días se cuentan en fechas de Chetumal desde la fecha límite (DEC-061). Si la tarea no corrió el día
  15, el recordatorio sale en la primera corrida posterior; si ya toca el del día 27, sale solo ese.
- El cierre lo firma Joby: el evento queda sin actor (`actorRol` ADMIN y `actorId` nulo, como el
  vencimiento automático de reservas) y con `motivoResolucion` `SIN_RESPUESTA_EMPRESA`.

Evidencia: `src/lib/tareaDiaria/candidatosSinRespuesta.ts`; cada recordatorio lleva la clave
`sin-respuesta:<vacante>:d<15|27>:<fecha límite>` en `OutboxEvento.claveDeduplicacion`, así que una
segunda corrida no lo repite y una extensión de la vacante reinicia los plazos. Pruebas en
`candidatosSinRespuesta.test.ts`.

### RN-VAC-08 · Una vacante se elimina solo si no tiene historial
Decisión: 🟢 Aprobada (DEC-035) · Código: ✅ Cumple (KAN-40: el botón usa la misma revisión que el servidor, `vacanteEliminacion.ts`, y exige empresa aprobada)

### RN-VAC-09 · Con postulantes, las condiciones de la vacante no cambian
Decisión: 🟢 Aprobada (DEC-034) · Código: ✅ Cumple (KAN-40: `vacanteCondiciones.ts`, en el formulario y en el servidor)
- **Dado** una vacante con postulaciones (sin contar las canceladas)
- **Cuando** la empresa la edita
- **Entonces** no puede cambiar sueldo, modalidad, estado y municipio, horario ni tipo de contrato
- **Y** sí puede cambiar título, descripción, requisitos y fecha límite (RN-VAC-11)
- Para cambiar condiciones, cierra la vacante y publica otra.

### RN-VAC-10 · Cuando se cubren todas las plazas, la vacante se cierra sola
Decisión: ⚫ Retirada (DEC-024, DEC-025) · Código: ⚫ Se dejó de usar (KAN-41: sin campo de plazas ni reservas; `numPosiciones` y `AsignacionPlaza` se quedan en la base sin usarse, DEC-001)
La vacante ya no tiene número de plazas ni se cierra por cupo; la empresa la cierra con "Cerrar
vacante".

### RN-VAC-11 · La fecha límite va de mañana a 90 días
Decisión: 🟢 Aprobada (DEC-032) · Código: ✅ Cumple (KAN-40: `vacanteFechaLimite.ts`, en el calendario y en el servidor)
Aplica al crear, editar y extender. Al editar también se puede acortar (PM, 2026-11-09; HZ-88). Mensaje
(provisional): «La fecha de cierre debe estar entre mañana y 90 días».

### RN-VAC-12 · La escuela puede retirar una vacante; queda cerrada y sus pendientes reciben respuesta
Decisión: 🟢 Aprobada (DEC-046, DEC-067) · Código: ✅ Cumple (KAN-46: `vacanteRetiro.ts`, con el cierre de `cierreVacante.ts`)
- **Dado** una vacante con postulaciones ENVIADA, VISTA o EN_REVISION
- **Cuando** un admin la retira con un motivo
- **Entonces** la vacante queda CERRADA y esas postulaciones pasan a RECHAZADA en la misma operación,
  con el mensaje "La vacante ya no está disponible. Te invitamos a seguir postulando" y aviso al
  estudiante
- **Y** las seleccionadas no cambian
- **Y** la empresa recibe aviso con el motivo y no puede reabrirla
- Las postulaciones que siguen en su ventana de gracia también pasan a RECHAZADA en ese momento, como
  en RN-VAC-06 (DEC-067).
- Se retira una vacante que todavía no está concluida: Abierta, Pausada, Vencida o cerrada con el antiguo
  «Cerrar recepción» (PM, 2026-11-17).
- La causa del cierre es `RETIRADA_ESCUELA`. El evento lo firma la escuela y su mensaje se muestra como «Aviso
  de Joby» (DEC-083). El estudiante no ve el motivo.
- La empresa recibe el motivo por correo y lo ve en el detalle de la vacante. Su aviso en la campana queda
  guardado hasta que KAN-43 agregue la campana de la empresa.
- La vista del admin: RN-ADM-06.

## 3. Preguntas abiertas de este dominio

P-VAC-01 a P-VAC-06 en [`preguntas-abiertas.md`](preguntas-abiertas.md#vacante): todas respondidas
(2026-10-20).

## 4. Hallazgos relacionados

HZ-02, HZ-12, HZ-27, HZ-29, HZ-30, HZ-39, HZ-42, HZ-47, HZ-50, HZ-62, HZ-63 en
[`hallazgos.md`](hallazgos.md).
