# PRD · KAN-50 · Cerrar una vacante le da respuesta a todos sus candidatos

## Overview

La empresa tiene dos botones para terminar una vacante y ninguno responde a los candidatos en el momento:

- **«Cerrar recepción»** deja la vacante `CERRADA` sin tocar las postulaciones; se quedan «en proceso» y
  no se puede deshacer.
- **«Concluir selección»** marca la vacante como concluida y encola un trabajo de cierre. Desde el ticket
  3 (KAN-28) la tarea diaria lo termina cada noche, en lotes, y deja las postulaciones en gracia para
  después. El estudiante puede esperar hasta un día.

DEC-033 deja solo «Pausar» y «Cerrar vacante», y DEC-067 pide que al cerrar también se respondan las
postulaciones en sus 5 minutos de gracia. Fuente: ticket KAN-50 (ticket 25 de `docs/spec/tickets.md`),
RN-VAC-06, RN-POS-10, DEC-033, DEC-053, DEC-067 y HZ-27.

## Objectives

- La empresa ve «Pausar» y «Cerrar vacante»; «Cerrar recepción» desaparece (RN-VAC-06, DEC-033).
- «Cerrar vacante» pide confirmación y explica que es definitivo y qué recibirán los pendientes.
- Al confirmar, en una sola transacción: la vacante queda `CERRADA` y concluida, y cada postulación
  Enviada, Vista o En revisión pasa a RECHAZADA («No seleccionada»), también las que están en gracia
  (DEC-067). Si algo falla, no cambia nada.
- Cada estudiante afectado recibe el mensaje en su postulación, un aviso en la campana y un correo
  (DEC-053). Lo seleccionado o ya resuelto no cambia.
- Solo cierra una empresa aprobada, como hoy «Concluir selección», hasta que el ticket 12 defina los
  permisos por estado (lo dice el ticket).
- Medida de éxito: cada punto de «Cómo comprobarlo» del ticket tiene una prueba con «RN-VAC-06» o
  «RN-POS-10» en su nombre, también contra PostgreSQL.

## User Stories

- Como **empresa**, quiero un solo botón para terminar una vacante que avise a todos los que esperan.
- Como **estudiante**, quiero saber en cuanto la vacante se cierra que no fui seleccionado, aunque me haya
  postulado hace un minuto.
- Como **escuela**, quiero que «Cerrada» signifique que todos los candidatos tienen respuesta.

## Core Features

1. **Una sola acción, `cerrarVacanteAction`.** Reemplaza a la de «Cerrar recepción» y a
   `concluirSeleccionVacanteAction`:
   - exige empresa aprobada;
   - bloquea la vacante y sus postulaciones pendientes;
   - marca la vacante `CERRADA`, `procesoConcluidoAt` y la causa `CANCELADA_EMPRESA`;
   - responde a todos los pendientes en la misma transacción, sin `TrabajoCierre`;
   - si ya estaba concluida, no hace nada y lo dice.
2. **Responder a los pendientes.** Lo hace una función compartida con el trabajo de cierre
   (`src/lib/postulaciones/cierreVacante.ts`):
   - escribe en bloque, unas pocas consultas sin importar cuántos candidatos haya; las filas (evento,
     aviso y correo) se arman con las mismas funciones que usa el trabajo de cierre, así los dos escriben lo
     mismo;
   - escribe por cada postulación el evento RECHAZADA con el mensaje, la notificación de la campana y el
     correo en la cola, y vence sus solicitudes de contacto pendientes;
   - los textos son los que Joby usa hoy para «Concluir selección»: «Convocatoria concluida: La empresa
     dio por concluido el proceso de selección. Tu candidatura no fue seleccionada.»
3. **El trabajo de cierre** (cupo cubierto y empresa desactivada) usa los mismos textos y filas, candidatura
   por candidatura, y sigue esperando la gracia, como manda RN-CTA-11.
4. **El aviso de «nueva postulación» a la empresa** no sale para una candidatura que ya recibió «No
   seleccionada» (la cola lo descarta), así cerrar durante la gracia no le anuncia a quien acaba de cerrar.
5. **Pantalla de la empresa** (`DetalleVacanteModal`):
   - sin «Cerrar recepción»;
   - «Cerrar vacante» con su confirmación;
   - una vacante cerrada con el botón anterior (recepción cerrada sin concluir) también muestra «Cerrar
     vacante», para dar respuesta a sus candidatos.

## User Experience

- **Confirmación (texto provisional):** «Cerrar la vacante es definitivo: deja de recibir postulaciones
  y no se puede reabrir. Los candidatos que siguen pendientes, también los que se postularon hace menos de
  5 minutos, recibirán «No seleccionada» con un aviso y un correo. Los que ya seleccionaste no cambian.»
- Al cerrar: «Vacante cerrada. N candidatos recibieron «No seleccionada».» (provisional).
- La vacante pasa a la pestaña *Cerradas*. En «Mis postulaciones», el estudiante ve «No seleccionada»
  con el mensaje.

## High-Level Technical Constraints

- Sin cambios en la base.
- Orden de bloqueos de siempre: cuenta → Empresa → Vacante → Postulación.
- El correo sale por la cola (`OutboxEvento`), como los demás avisos de postulación; enviarlo al momento es
  del ticket 4.

## Out of Scope

- Plazas, reservas y ofertas (ticket 16): no se tocan.
- Quién puede cerrar según el estado de la empresa (ticket 12): se deja «solo aprobada».
- El retiro de la vacante por la escuela (ticket 21), que reutilizará este cierre.
- Cambiar los textos de los mensajes al estudiante: el PM puede elegir otros.
