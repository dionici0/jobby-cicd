# PRD · KAN-42 · Lo que ve cada lado de una postulación

## Overview

Hoy cada lado de una postulación recibe más de lo que le toca:

- **«Mis postulaciones» manda al navegador del estudiante** las notas internas de la empresa, el CV en base64 de
  cada postulación y la copia completa de su perfil, aunque la pantalla no los muestra (HZ-04).
- **El CV se copia completo en cada postulación.** Quien postula a 10 vacantes guarda su CV 11 veces: una en el
  perfil y una por postulación. Además, la lista de candidatos manda el PDF de cada postulante al navegador
  (HZ-16, HZ-58).
- **Las pestañas no cuadran.** Las postulaciones terminadas hace más de 30 días desaparecen de todas las pestañas,
  el filtro se aplica después de la consulta y por eso los conteos no coinciden y una página puede salir vacía
  (HZ-15).
- **«Mensaje de la empresa» muestra textos que no son de la empresa:** los de Joby (cierres, vencimiento, textos
  predeterminados, «La empresa ha visualizado…») y los del propio estudiante (HZ-67).
- **El generador de CV guarda como CV lo que mande el navegador,** sin revisar que sea un PDF (HZ-81).
- **El CV que genera Joby lleva el correo** y la empresa lo ve desde que el estudiante postula, aunque el modal de
  postular promete que lo verá al seleccionarlo (HZ-103).

Fuente: ticket KAN-42 (ticket 17 de `docs/spec/tickets.md`).
- **Reglas:** RN-POS-05, RN-POS-12, RN-POS-14 y RN-POS-15 (precisión).
- **Decisiones:** DEC-031, DEC-037, DEC-041 y DEC-042.

**Respuestas del PM (2026-11-12):**
- **Etiqueta:** los textos automáticos de Joby llevan la etiqueta «Aviso de Joby», también el texto
  predeterminado cuando la empresa no escribe. «Mensaje de la empresa» solo cuando la empresa escribió. Lo que hizo
  el propio estudiante y el «Vista» no se muestran como mensaje.
- **CV sin uso:** se borra el archivo de CV que ya nada usa, ni el perfil ni ninguna postulación (opción A).
- **HZ-103:** la empresa ve el CV completo desde que el estudiante postula, con los datos que traiga; el correo de
  la cuenta y el teléfono del perfil aparecen al seleccionar. Joby no modifica el CV, tampoco el que genera. Se
  corrige el aviso del modal de postular.

## Objectives

- **El CV se guarda una sola vez (RN-POS-05, DEC-042).**
  - Cada archivo de CV queda una vez en una tabla propia: el que se sube, el que se genera en Joby y el que se
    sube solo para una postulación.
  - El perfil y cada postulación guardan una referencia, no una copia.
  - El mismo PDF del mismo estudiante no se guarda dos veces.
  - La empresa sigue viendo el CV con que se postuló aunque el estudiante lo cambie o lo borre después.
  - El archivo que ya nada usa se borra en la misma operación que lo dejó sin uso.
- **El CV se abre por una dirección que revisa permisos.**
  - La de una postulación la abren la empresa de la vacante (con las reglas del expediente), el estudiante y un
    admin.
  - La del perfil la abre su dueño.
  - Para cualquier otro, «no encontrado».
- **Las listas solo mandan lo que muestran (RN-POS-05, RN-POS-12).**
  - «Candidatos»: nombre, biografía y habilidades de la copia, sin el PDF ni la copia completa.
  - «Mis postulaciones»: sin notas internas, sin datos privados de la empresa, sin el PDF ni la copia completa.
- **Pestañas (RN-POS-14, DEC-041).**
  - «Todas» deja fuera las No seleccionadas y Canceladas con más de 30 días de terminadas.
  - Siguen en «No seleccionadas» y «Canceladas».
  - El filtro va en la consulta: conteos y «Cargar más postulaciones» coinciden con lo que se ve.
- **Quién escribió cada mensaje (HZ-67).** El historial guarda el autor de cada mensaje y la tarjeta usa
  «Mensaje de la empresa» o «Aviso de Joby».
- **Generador de CV (HZ-81):** el PDF exportado se revisa como la subida normal; si no es válido, error y no se
  guarda nada.
- **HZ-103:** RN-POS-15 y el aviso del modal dicen que el CV se ve desde que se postula.
- **Medida de éxito:** cada punto de «Cómo comprobarlo» tiene una prueba con el ID de su regla, también contra
  PostgreSQL para el almacenamiento y la migración.

## User Stories

- Como **estudiante**, quiero que mi navegador no reciba lo que la empresa escribió solo para ella.
- Como **estudiante**, quiero ver en «Todas» lo reciente, encontrar lo antiguo en su pestaña y que los números
  cuadren.
- Como **estudiante**, quiero saber si un mensaje lo escribió la empresa o es un aviso automático.
- Como **empresa**, quiero abrir el CV con que se postuló cada candidato sin que la lista tarde en cargar.
- Como **escuela**, quiero que la base no guarde el mismo PDF muchas veces ni archivos que ya nadie puede abrir.

## Core Features

1. **Almacenamiento del CV.** Tabla `ArchivoCV` (estudiante, hash, contenido), referencias desde `Estudiante` y
   `Postulacion`, migración que mueve los CV actuales y quita las columnas viejas.
2. **Direcciones con permiso.** `/api/cv/postulacion/[id]` y `/api/cv/perfil`, con la regla del expediente en un
   solo módulo.
3. **Escrituras.** Subir, generar, borrar el CV del perfil y postular usan el almacenamiento nuevo y borran el
   archivo que queda sin uso.
4. **«Mis postulaciones».** Consulta por pestaña, conteos que coinciden y un objeto por tarjeta con solo lo que
   muestra.
5. **Autor del mensaje.** Columna `PostulacionEvento.autorMensaje`; cada escritura lo pone; la tarjeta elige el
   mensaje y su etiqueta.
6. **«Candidatos» y expediente.** Sin PDF ni copia completa en la lista; el expediente usa la dirección.
7. **Generador de CV.** `saveMagicCVAction` valida el PDF antes de escribir nada.
8. **Aviso del modal de postular** (HZ-103).

## User Experience

Los textos son provisionales salvo la etiqueta «Aviso de Joby», que eligió el PM.

- **Tarjeta:** «Mensaje de la empresa» con lo que escribió la empresa; «Aviso de Joby» con los textos
  automáticos. Si solo hay acciones del estudiante o el «Vista», la tarjeta no muestra mensaje.
- **«Ver mi envío»:** igual que hoy; el botón «Abrir» abre el CV por su dirección.
- **Expediente:** igual que hoy; la vista previa y «Descargar PDF» usan la dirección.
- **Aviso del modal de postular:** «Si la empresa te selecciona, verá tu correo y tu teléfono. Tu CV lo ve desde
  que te postulas, con los datos que incluya.»

## High-Level Technical Constraints

- Cambia la base: tabla `ArchivoCV`, enum `AutorMensaje`, columnas `Estudiante.cvArchivoId`,
  `Postulacion.cvArchivoId` y `PostulacionEvento.autorMensaje`; se quitan `Estudiante.cv_url` y
  `Postulacion.cv_url_snapshot` después de mover los datos. En producción la aplica el PM (KAN-53).
- Sin servicio de archivos externo (DEC-042). La lectura y la escritura del CV quedan en un solo módulo para
  poder migrar después.
- Orden de bloqueos de siempre, con el estudiante después de su cuenta: cuenta → Estudiante → Empresa → Vacante →
  Postulación. Cambiar el CV del perfil y postular bloquean la fila del estudiante.

## Out of Scope

- **El CV del perfil público `/p`** sigue como hoy, incrustado en la página; la dirección con el permiso
  «Compartir mi CV» la agrega KAN-39 (DEC-059).
- **Qué empresa puede ver expedientes y CV según su estado:** KAN-37. La revisión queda en un solo lugar.
- **La app móvil:** `/api/v1/cv` sigue entregando el CV como data URL; sus pestañas no cambian.
- **Cancelar dentro de la gracia** (punto 9 de KAN-42): ya resuelto en KAN-54 (HZ-66).
- **Mostrar al estudiante la copia de la vacante** (HZ-62): «Detalles» sigue con la vacante actual; desde KAN-40
  sus condiciones ya no cambian con postulantes.
