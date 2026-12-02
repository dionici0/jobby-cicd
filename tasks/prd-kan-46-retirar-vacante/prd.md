# PRD · KAN-46 · La escuela ve todas las vacantes y puede retirar una

## Overview

Hoy la escuela no ve vacantes:

- **La tarjeta «Vacantes Activas» del panel no lleva a ningún lado** (enlaza a `#`) y cuenta algo distinto de lo
  que ve el estudiante: todas las vacantes abiertas, sin revisar si la empresa está aprobada ni si la fecha sigue
  vigente (HZ-44).
- **Si una vacante tiene un problema, la única salida es suspender a toda la empresa.** Eso pausa todas sus
  vacantes y deja a sus candidatos esperando.

Fuente: ticket KAN-46 (ticket 21 de `docs/spec/tickets.md`).
- **Reglas:** RN-ADM-06 y RN-VAC-12.
- **Decisiones:** DEC-046 y DEC-067.

**Respuesta del PM (2026-11-17):** se puede retirar cualquier vacante que todavía no esté concluida: Abierta,
Pausada o Vencida, y también una que se cerró con el antiguo «Cerrar recepción» y dejó candidatos sin respuesta.
Es la misma regla de «Cerrar vacante». Una vacante concluida ya tiene a todos sus candidatos respondidos.

## Objectives

- **Lista de vacantes en el panel (RN-ADM-06).** `/admin/vacantes` muestra las vacantes de todas las empresas,
  con filtro por empresa y por estado. Se llega desde la tarjeta «Vacantes Activas» y desde el menú.
- **«Vacantes Activas» cuenta lo mismo que el catálogo:** abiertas, de empresa visible y con la fecha vigente.
  Su enlace abre la lista con ese mismo filtro, así que el número coincide con las filas.
- **Ficha de la empresa:** muestra sus vacantes, con la misma acción de retirar.
- **«Retirar vacante» (RN-VAC-12, DEC-067).** Con un motivo obligatorio y una confirmación que explica que es
  definitivo y qué recibirán los candidatos. En una sola operación:
  - la vacante queda Cerrada y concluida;
  - cada postulación Enviada, Vista o En revisión pasa a «No seleccionada», también las que siguen en sus 5
    minutos de gracia, con el mensaje «La vacante ya no está disponible. Te invitamos a seguir postulando.», un
    aviso en la campana y un correo;
  - las Seleccionadas, No seleccionadas y Canceladas no cambian;
  - la empresa recibe el motivo por correo; el aviso para su campana queda guardado hasta que KAN-43 la
    agregue;
  - queda en la bitácora quién la retiró, cuándo y por qué (RN-ADM-07).
  - Si algo falla, no cambia nada.
- **La empresa no puede reabrirla, extenderla, editarla ni eliminarla,** y en el detalle ve que la retiró la
  escuela y el motivo.
- **Medida de éxito:** cada punto de «Cómo comprobarlo» tiene una prueba con el ID de su regla, también contra
  PostgreSQL para el retiro.

## User Stories

- Como **escuela**, quiero ver todas las vacantes y filtrarlas por empresa y estado.
- Como **escuela**, quiero retirar una vacante problemática sin suspender a toda la empresa.
- Como **estudiante**, quiero saber en el momento que una vacante a la que me postulé ya no sigue.
- Como **empresa**, quiero saber que la escuela retiró mi vacante y por qué.

## Core Features

1. **Retiro.** Acción del servidor `retirarVacanteAction`, con la regla en `src/lib/vacanteRetiro.ts`: bloquea la
   vacante, la cierra, responde a los pendientes con el cierre de KAN-50, registra la bitácora y avisa a la
   empresa.
2. **Lista `/admin/vacantes`.** Filtros por empresa y estado (incluido «Visibles en el catálogo»), paginación y el
   botón «Retirar».
3. **Tarjeta del Dashboard** con el conteo del catálogo y su enlace.
4. **Menú del panel:** «Vacantes».
5. **Ficha de la empresa:** sección «Vacantes» con la misma tabla.
6. **Lado de la empresa:** el detalle de la vacante muestra «La escuela retiró esta vacante» con el motivo.

## User Experience

Los textos son provisionales salvo el mensaje al estudiante, que es el del spec.

- **Lista:** título, empresa, estado (con «Retirada por la escuela» cuando aplica), candidatos pendientes, fecha
  límite y el botón «Retirar» mientras la vacante no esté concluida.
- **Confirmación:** «Retirar vacante», que explica que es definitivo, cuántos candidatos pendientes recibirán
  «No seleccionada» (también los de los últimos 5 minutos), que los seleccionados no cambian y que la empresa
  recibe el motivo por correo y lo ve en el detalle. El botón «Sí, retirar» no se habilita sin motivo.
- **Estudiante:** la tarjeta dice «No seleccionada» con el mensaje como «Aviso de Joby» (DEC-083), más el aviso en
  la campana y el correo, sin el motivo.
- **Empresa:** correo «La escuela retiró tu vacante», con el motivo; el mismo aviso queda guardado para la
  campana de KAN-43. En «Mis Vacantes» la vacante sale en «Cerradas» y su detalle dice que la retiró la escuela y
  por qué.

## High-Level Technical Constraints

- **Sin cambio de base.** La causa del cierre va en `Vacante.causaConclusion` (texto). Quién, cuándo y el motivo
  van en `BitacoraAdmin`, que ya admite vacantes como objetivo; de ahí lee la empresa el motivo.
- Orden de bloqueos: cuenta del admin → cuenta de la empresa → Empresa → Vacante → Postulación. La cuenta de la
  empresa va antes que su Empresa, como en la desactivación y la baja (revisión).
- Las acciones nuevas van en archivos aparte de `adminEmpresas.ts` y `RevisionWizardClient.tsx` (KAN-36, KAN-37 y
  KAN-47 los tocan).

## Out of Scope

- **La pantalla de la bitácora:** KAN-47. El retiro queda registrado para cuando exista.
- **El escape de HTML de los correos (HZ-71):** KAN-29. El motivo lo escribe la escuela.
- **Qué puede hacer una empresa según su estado:** KAN-37.
- **Ocultar una vacante ya concluida** (por ejemplo, de la ficha pública de la empresa): no lo pide el spec.
