# PRD · KAN-40 · Crear, editar y eliminar vacantes con sus límites

## Overview

Una empresa publica, edita y borra vacantes casi sin límites:

- **Fecha límite sin máximo:** una vacante puede quedar abierta años, y el cierre de sus pendientes a los 30
  días de la fecha límite (KAN-28) nunca llegaría.
- **Condiciones que cambian sin aviso:** con postulantes, la empresa puede cambiar sueldo, modalidad,
  ubicación y horario. El estudiante que postuló a «$12,000, remoto» ve «$8,000, presencial». Hoy solo se
  bloquea el tipo de contrato, y el conteo incluye las postulaciones canceladas.
- **Empresas no aprobadas:** una empresa en correcciones o suspendida puede editar y eliminar vacantes.
- **«Eliminar Vacante» engaña:** el botón aparece en vacantes que no se pueden borrar (por ejemplo, una adjunta
  a una publicación del muro) y, al confirmar, falla.
- **Buscadores:** ninguna página pide que no se indexe.
- **Calendario y servidor no coinciden (HZ-88):** al editar, el calendario no deja acortar la fecha límite y el
  servidor sí lo acepta.

Fuente: ticket KAN-40 (ticket 15 de `docs/spec/tickets.md`). Reglas RN-VAC-01, RN-VAC-02, RN-VAC-03,
RN-VAC-08, RN-VAC-09 y RN-VAC-11; decisiones DEC-032, DEC-034, DEC-035, DEC-036 y DEC-072; hallazgos HZ-42 y
HZ-88.

**Respuestas del PM (2026-11-09):**
- `/tv`, la cartelera para pantallas, también lleva `noindex`.
- Al editar, la empresa puede acortar la fecha límite: va de mañana a 90 días, igual que al crear y al
  extender (HZ-88).

## Objectives

- **Fecha límite (RN-VAC-11, DEC-032):** de mañana a 90 días desde el día en que se elige, en hora de
  Chetumal. Aplica al crear, al editar (también para acortarla) y al extender. El calendario no deja elegir
  fuera del rango, el texto de ayuda lo dice y el servidor lo revisa.
- **Condiciones fijas con postulantes (RN-VAC-09, DEC-034):** con una postulación que no esté cancelada, no
  cambian sueldo, modalidad, estado y municipio, horario ni tipo de contrato. Sí cambian título, descripción,
  habilidades, idiomas y fecha límite. El formulario muestra esos campos bloqueados y el servidor rechaza el
  cambio aunque se altere la petición. Si todas las postulaciones están canceladas, se edita todo.
- **Solo empresa aprobada (RN-VAC-01):**
  - el servidor exige empresa aprobada para editar y eliminar, como ya lo hace para crear, reactivar y extender;
  - la pantalla no ofrece a una empresa no aprobada el lápiz, «Eliminar Vacante», «Reactivar» ni «Extender
    convocatoria»;
  - «Pausar» sigue igual, y «Cerrar vacante» se queda como lo dejó KAN-50.
- **Eliminar (RN-VAC-08, DEC-035):** sigue siendo solo para vacantes sin historial. El botón aparece solo
  cuando de verdad se puede borrar: la pantalla usa la misma revisión que el servidor.
- **Buscadores (RN-VAC-03, DEC-036):** `/vacantes` y `/tv` llevan `noindex`; la portada se sigue indexando. Las
  vacantes se siguen viendo sin cuenta y postular sigue pidiendo sesión.
- **Recibir postulaciones (RN-VAC-02):** quedan cubiertos con pruebas los rechazos a una vacante pausada,
  vencida, cerrada o de una empresa no aprobada, en la web y en la app.
- **Medida de éxito:** cada punto de «Cómo comprobarlo» del ticket tiene una prueba con el ID de su regla en el
  nombre, también contra PostgreSQL.

## User Stories

- Como **empresa**, quiero saber desde el calendario qué fechas puedo elegir, para no enterarme al publicar.
- Como **empresa**, quiero entender por qué no puedo cambiar el sueldo de una vacante con postulantes y qué
  hacer si lo necesito.
- Como **estudiante**, quiero que la vacante a la que postulé mantenga el sueldo, la modalidad, la ubicación, el
  horario y el contrato con los que postulé.
- Como **escuela**, quiero que solo las empresas aprobadas gestionen vacantes y que las vacantes no aparezcan
  en Google.

## Core Features

1. **Rango de fechas.**
   - Una sola regla en `src/lib/vacanteFechaLimite.ts`: mínimo mañana y máximo hoy + 90 días, en hora de
     Chetumal.
   - La usan el formulario, «Extender convocatoria» y las tres acciones del servidor.
   - Se quita la excepción que aceptaba la fecha original sin revisarla al editar. Solo servía para fechas de
     más de 90 días, que ahora no se aceptan.
2. **Condiciones fijas.**
   - La lista de condiciones y la forma de contar postulantes viven en un solo módulo, que usan el formulario,
     la acción de editar y la pantalla.
   - Con postulantes, el servidor compara las condiciones recibidas con las guardadas. Si alguna cambió, rechaza
     la edición sin escribir nada; si no, guarda solo título, descripción, requisitos, plazas y fecha.
   - El formulario bloquea los campos y envía las condiciones guardadas tal cual.
3. **Revisión de empresa aprobada** en editar y eliminar, con un mensaje claro y el mismo para todas las
   acciones.
4. **Revisión de eliminar compartida.** Un módulo dice qué vacantes no se pueden borrar y por qué. La acción la
   usa con la vacante bloqueada; la página de vacantes la usa, en una sola tanda, para decidir si muestra el
   botón.
5. **`noindex`** en los metadatos de `/vacantes` y de `/tv`.
6. **Pruebas de postular** a vacantes que no reciben postulaciones, en la web, en la app y contra PostgreSQL.

## User Experience

Todos los textos son provisionales; el PM puede cambiarlos.

- **Fecha:**
  - texto de ayuda: «De mañana a 90 días (hasta el 7 de febrero).», con la fecha calculada;
  - error: «La fecha de cierre debe estar entre mañana y 90 días»;
  - se mantiene el aviso «Recibe postulaciones hasta el …, 23:59 (hora de Chetumal)».
- **Aviso amarillo con postulantes:** «Esta vacante ya tiene N postulantes. Para respetar las condiciones con
  las que se postularon, no puedes cambiar el sueldo, la modalidad, la ubicación, el horario ni el tipo de
  contrato. Si necesitas cambiarlas, cierra esta vacante y publica otra.»
- **Debajo de cada campo bloqueado:** «Bloqueado: ya hay postulantes.»
- **Si el servidor rechaza un cambio de condiciones:** «Esta vacante ya tiene postulantes: no puedes cambiar
  sueldo, modalidad, ubicación, horario ni tipo de contrato. Si necesitas cambiarlos, cierra la vacante y
  publica otra.»
- **Empresa no aprobada:** «Solo las empresas verificadas pueden publicar | reactivar | extender | editar |
  eliminar vacantes.» Reemplaza los textos anteriores («Acceso Denegado: …»).

## High-Level Technical Constraints

- Sin cambios en la base.
- Orden de bloqueos de siempre: cuenta → Empresa → Vacante. Postular y cancelar también toman primero la
  Empresa, así que contar postulantes con la Empresa bloqueada da un número que no cambia antes de guardar.
- Fechas con las funciones de `src/lib/fechasChetumal.ts` (KAN-27).

## Out of Scope

- **Permisos por estado de la empresa (ticket 12, KAN-37):** se queda «solo aprobada».
- **Vacantes de empresas no aprobadas fuera del catálogo** (HZ-29, HZ-47, HZ-50): ticket 12.
- **`noindex` del perfil público de la empresa**, donde está el detalle de la vacante (DEC-072, HZ-30): ticket
  14 (KAN-39).
- **Campo «Plazas / Cupos disponibles»:** lo quita el ticket 16 (KAN-41).
- **Mostrar al estudiante la copia de condiciones** guardada al postular (HZ-62): ticket 17 (KAN-42).
