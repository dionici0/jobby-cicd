# PRD · KAN-41 · Seleccionar a un candidato: sin reservas, sin chat y sin experiencias automáticas

## Overview

Hoy seleccionar a un candidato hace mucho más de lo acordado:

- **Crea una «reserva de plaza» de 3 días** que el estudiante debe confirmar o declinar. Si declina o deja
  vencer la reserva, la postulación sigue «Seleccionada» y la empresa no se entera (HZ-33). La vacante tiene un
  número de plazas y se cierra sola por cupo.
- **Crea perfiles de comunidad** (el de la empresa, público sin pedirlo) y **una invitación de chat**. Si eso
  falla, se deshace la selección (HZ-23).
- **Deja a la empresa sin contacto.** El expediente no muestra correo ni teléfono, y junto al sobre aparece la
  matrícula (HZ-64).
- **Fabrica experiencias.** Joby crea una experiencia laboral «actual» al abrir «Acreditaciones» o «Mi Perfil»,
  y la acredita sola tras 3 recordatorios (HZ-61, HZ-59, HZ-79).
- **Exige mensaje en todas las decisiones,** aunque el formulario no lo indica (HZ-13). Los avisos muestran
  nombres internos como «EN_REVISION» (HZ-54).

Fuente: ticket KAN-41 (ticket 16 de `docs/spec/tickets.md`).
- **Reglas:** RN-POS-08, RN-POS-09, RN-POS-11, RN-POS-13, RN-POS-15 y RN-VAC-10 (retirada).
- **Decisiones:** DEC-024, DEC-025, DEC-030, DEC-037, DEC-040 y DEC-065.

**Respuestas del PM (2026-11-09):**
- El teléfono va en el paso 1 de «Editar perfil», en una sección «Contacto».
- El formato es abierto, porque hay alumnos de Belice: con o sin `+`, de 7 a 15 dígitos.
- El título del aviso de selección en la campana es provisional.

## Objectives

- **«Seleccionada» es el final dentro de Joby (RN-POS-08).**
  - Seleccionar pide el mensaje (obligatorio, hasta 1000 caracteres).
  - Queda ACEPTADA sin reserva, confirmación ni vencimiento.
  - El estudiante recibe aviso y correo con «La empresa quiere continuar contigo y te contactará para los
    siguientes pasos» más el mensaje de la empresa.
  - Se puede seleccionar a varios candidatos mientras la vacante siga abierta.
- **Sin plazas (DEC-024, DEC-025, RN-VAC-10).**
  - Desaparecen el campo «Plazas / Cupos disponibles» y los textos «N plazas disponibles».
  - La selección ya no cuenta cupo.
  - Se dejan de llamar las reservas, confirmar y declinar, su vencimiento en la tarea diaria, el cierre por cupo y
    la liberación de plazas en la baja.
  - El código y las tablas se quedan sin usarse, porque el refactor está pausado (DEC-001).
- **Ambos lados ven el mismo estado final (RN-POS-09):** no hay reservas que solo vea un lado.
- **Sin chat ni comunidad (RN-POS-13):** seleccionar no crea invitaciones ni perfiles. «Invitar a Conversar» se
  queda como hoy.
- **Sin experiencias automáticas (DEC-065).**
  - No se crean al abrir «Acreditaciones» ni «Mi Perfil».
  - No se acreditan solas.
  - El estudiante crea la suya y pide la confirmación como hoy.
- **Contacto (RN-POS-15).**
  - Del seleccionado, la empresa ve en el expediente el correo de la cuenta y, si lo registró, el teléfono.
  - Antes de seleccionar no los ve, ni tampoco si la cuenta está dada de baja o desactivada.
  - No se guardan en la copia de la postulación.
  - Junto al sobre ya no aparece la matrícula.
- **Teléfono del estudiante:** campo opcional «Teléfono de contacto» en el paso 1 del perfil. El modal de
  postular avisa que la empresa verá el correo y el teléfono si lo selecciona.
- **Mensaje opcional en «En revisión» y «Rechazar» (RN-POS-11):** con texto predeterminado si la empresa no
  escribe. El formulario marca cuándo es obligatorio.
- **Ningún aviso, correo ni pantalla de la decisión** muestra el nombre interno de un estado.
- **Medida de éxito:** cada punto de «Cómo comprobarlo» tiene una prueba con el ID de su regla, también contra
  PostgreSQL.

## User Stories

- Como **empresa**, quiero seleccionar a quien quiero entrevistar y tener su correo y su teléfono para
  contactarle.
- Como **empresa**, quiero rechazar o marcar en revisión sin tener que escribir un mensaje cada vez.
- Como **estudiante**, quiero saber que una empresa quiere continuar conmigo, sin responder a una «reserva» que no
  entiendo.
- Como **estudiante**, quiero que mi perfil solo muestre las experiencias que yo registré.

## Core Features

1. **Selección.**
   - `seleccionarCandidatoService` sin cupo, reserva, perfiles de comunidad ni invitación de chat.
   - Escribe el evento, la campana y el correo con los textos nuevos, en la misma transacción y con los mismos
     bloqueos.
2. **Otras decisiones** (`cambiarEstatusPostulacionAction`).
   - El mensaje solo es obligatorio al seleccionar.
   - En «En revisión» y «Rechazar» se usa el texto predeterminado si la empresa no escribe.
   - Títulos y mensajes sin nombres internos.
3. **Modal de decisión.**
   - Marca «obligatorio» u «opcional».
   - Muestra el aviso de «fuera de Joby» al seleccionar.
   - Muestra el estado actual con su etiqueta.
4. **Plazas.**
   - Se quitan el campo del formulario, los textos y el conteo de cupo al editar.
   - Se quitan las acciones de confirmar y declinar, el trabajo de vencer reservas y la liberación de plazas en
     la baja.
   - Se quitan el aviso de reserva y la invitación automática en «Mis postulaciones».
5. **Experiencias.** Se quitan la creación al leer las dos páginas y la acreditación automática.
6. **Contacto.**
   - Columna nueva `Estudiante.telefono`, con su migración.
   - Campo en el paso 1 del perfil, validado en el servidor.
   - Expediente con correo y teléfono del seleccionado.
   - Aviso en el modal de postular.

## User Experience

Los textos son provisionales salvo los que fija el spec, que van entre comillas en RN-POS-08, RN-POS-11 y
RN-POS-15.

- **Aviso de selección:**
  - título «Una empresa quiere continuar contigo» (provisional, PM);
  - cuerpo «La empresa quiere continuar contigo y te contactará para los siguientes pasos.» más el mensaje de la
    empresa.
- **Modal de la empresa al seleccionar:** «Selecciona a quien quieras contactar para seguir el proceso fuera de
  Joby. Es definitivo.»
- **Teléfono:** campo opcional en el paso 1 del perfil, con el ejemplo «983 123 4567 o +501 612 3456».
- **Expediente del seleccionado:** sección «Contacto» con el correo y el teléfono, o «No registró teléfono».

## High-Level Technical Constraints

- Cambia la base: columna nueva `Estudiante.telefono` (texto opcional), con su migración. En producción la
  aplica el PM (KAN-53).
- `numPosiciones` y `AsignacionPlaza` se quedan en la base, sin usarse.
- Orden de bloqueos de siempre: cuenta → Empresa → Vacante → Postulación.

## Out of Scope

- **Quitar el correo de «En revisión»** (va solo a la campana, RN-NOT-03): ticket 18 (KAN-43).
- **Separar los textos de Joby de los mensajes de la empresa** en las pantallas: ticket 17 (KAN-42).
- **Quién puede seleccionar según el estado de la empresa:** ticket 12 (KAN-37); se queda «solo aprobada».
- **Borrar el código y las tablas de las plazas:** refactor pausado (DEC-001).
- **El resto del chat y de la comunidad** (P-GEN-05), y el perfil de comunidad que se crea al abrir el perfil
  público (HZ-48, KAN-39).
