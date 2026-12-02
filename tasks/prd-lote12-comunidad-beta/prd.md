# PRD · Lote 12 · La comunidad se enciende en beta, con moderación que tiene efecto

## Overview

La comunidad (muro, «me gusta», comentarios, red, grupos de carrera y reportes) existe desde septiembre, pero está
apagada con su interruptor (DEC-058, RN-GEN-01). La app móvil de la materia se diseñó alrededor de ella, y el APK de
los compañeros abre en `/m/comunidad`. El PM decidió (2026-12-02) encenderla **como beta**: es un adicional fuera del
núcleo de la versión web institucional. El chat sigue apagado.

Antes de encenderla, una revisión de la comunidad encontró tres problemas:

- **HZ-136 · Borrar una respuesta borra el hilo completo.** `eliminarComentarioAction` toma el comentario de arriba
  y desactiva toda la conversación, incluido el comentario de otra persona. Además, el botón de borrar aparece en
  todos los comentarios y usa los diálogos nativos del navegador.
- **HZ-26 · La moderación casi no tiene efecto.** De las 5 medidas solo «Ocultar contenido» hace algo. Nadie le avisa
  al admin de un reporte nuevo, la página no está en su menú y el caso no dice quién escribió lo reportado.
- **Publicar sin presencia social.** En la web el botón de publicar aparece aunque el estudiante no haya activado
  «Permitir publicar», y falla al enviar. En la app el botón ya se oculta y la pantalla lo explica.

Afecta a estudiantes y empresas en la comunidad (web y app) y a los admins en el panel web. La administración es solo
web.

## Objectives

- Borrar una respuesta quita solo esa respuesta; borrar un comentario quita ese comentario y sus respuestas. Solo se
  ofrece borrar a quien puede hacerlo (el autor del comentario o el de la publicación).
- Cada reporte nuevo llega a la campana de los admins y lleva al caso.
- El admin tiene 4 medidas, todas con efecto:
  - **Descartar:** el reporte se cierra sin medida.
  - **Ocultar contenido:** la publicación o el comentario dejan de verse (como hoy).
  - **Enviar advertencia:** al autor le llega un aviso en la campana y un correo, con el motivo.
  - **Suspender cuenta:** la misma acción del panel según quién sea el autor. A una empresa se le aplica
    «Suspender empresa» (RN-ADM-03, DEC-026): sus vacantes se pausan, no interactúa en la comunidad y un admin la
    levanta. A un estudiante, «Desactivar cuenta» (RN-CTA-11): no entra, sus postulaciones en proceso se cancelan y
    un admin la reactiva desde su ficha. Solo un admin revierte cualquiera de las dos.
- «Restringir publicaciones» deja de ofrecerse. No tenía efecto, y una restricción solo de la comunidad necesita
  reglas y un cambio de base que quedan para después.
- El admin ve en cada caso quién es el autor, el estado de su cuenta y cuántos reportes previos tiene. Así nota la
  reincidencia y elige la medida.
- «Moderación» aparece en el menú del admin con el número de reportes pendientes.
- La comunidad muestra la etiqueta **Beta** en los menús de estudiante y empresa, en la pestaña de la app y en el muro.
- En la web, el estudiante sin presencia social ve un aviso para activarla, en lugar de un botón que falla.

## User Stories

- Como **estudiante o empresa**, quiero borrar mi respuesta sin que desaparezcan los comentarios de otros.
- Como **estudiante o empresa**, quiero reportar una publicación o un comentario, en la web o en la app, y que la
  escuela lo revise.
- Como **admin**, quiero enterarme en la campana de cada reporte nuevo y llegar directo al caso.
- Como **admin**, quiero ver quién escribió lo reportado y si ya tiene reportes previos, para decidir la medida.
- Como **admin**, quiero advertir al autor o suspender su cuenta desde el caso, con las mismas reglas del panel.
- Como **autor**, quiero saber por qué la escuela me advirtió o suspendió mi cuenta.
- Como **PM**, quiero presentar la comunidad como una beta, sin prometerla como parte del núcleo.

## Core Features

1. **Borrado de comentarios (HZ-136).** El servidor desactiva solo la respuesta, o la raíz con sus respuestas, y
   ajusta el contador. La lista dice si cada comentario es mío y si lo puedo borrar. La pantalla confirma en línea, sin
   `confirm()` ni `alert()`.
2. **Aviso a los admins (RN-NOT-05).** En la misma transacción del reporte, un aviso en la campana de cada admin
   activo, con enlace a `/admin/moderacion?reporte=<id>`. No manda correo, porque cada correo cuesta (DEC-066).
3. **Medidas con efecto.**
   - Ocultar, como hoy, solo para publicaciones y comentarios.
   - Advertencia: campana y correo al autor.
   - Suspender: llama a la acción del panel (`suspenderEmpresa` o `desactivarCuentaAction`), con sus permisos, su
     bitácora y su correo. Si esa acción falla, el reporte sigue pendiente.
   - Un reporte ya resuelto no se vuelve a resolver.
4. **Caso completo.** Autor, estado de su cuenta, enlace a su ficha y reportes previos. Solo se ofrecen las medidas que
   aplican al reporte. Textos en español.
5. **Menú y etiqueta.** «Moderación» con el contador; «Beta» en la comunidad; aviso de presencia social en la web.

## User Experience

- **Estudiante y empresa:** el muro y la pestaña dicen «Beta». El ícono de borrar solo sale en lo que pueden borrar,
  y pide confirmar ahí mismo. «Reportar» no sale en lo propio.
- **Admin:** la campana avisa «Reporte nuevo en la comunidad». El menú muestra «Moderación (N)». El caso muestra la
  evidencia, el autor y sus reportes previos. Las medidas se describen según el autor: «a la empresa la suspende» o
  «al estudiante le desactiva la cuenta».

## High-Level Technical Constraints

- Sin cambios de esquema. La advertencia usa el aviso `GENERAL` y la cola de correos existente (tipo de texto libre).
- Las medidas de cuenta reutilizan las acciones del panel, sin copiar sus reglas.
- Interruptores sin cambio de valor por defecto: la comunidad se enciende con `INTERRUPTOR_COMUNIDAD=true` en cada
  entorno. El chat sigue apagado.

## Out of Scope

- Avisar a quien reportó del resultado.
- Una restricción solo de la comunidad («no publica por N días»), deshacer «Ocultar» y apelaciones.
- Reportar perfiles de estudiante o publicaciones de grupos de carrera, y la pantalla de «Bloquear» (HZ-69).
- La pantalla de avisos en la app (la advertencia también llega por correo).
- El sistema de sanciones de la rama `feat/movil` (DEC-095).
