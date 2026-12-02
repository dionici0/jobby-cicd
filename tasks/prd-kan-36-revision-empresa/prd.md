# PRD · KAN-36 · Revisión de la empresa: requisitos, cambios de estado y motivos

## Overview

Hoy la revisión de una empresa no sigue la matriz acordada:

- **Botones que no sirven:** la ficha del admin ofrece botones que el servidor rechaza, y no ofrece suspender a
  una empresa en correcciones que ya fue aprobada (HZ-34).
- **«Activar de Nuevo» deja a la empresa atorada:** siempre la manda a revisión y borra la CSF validada. La
  empresa queda sin CSF, sin poder subir otra y sin ver el motivo (HZ-35).
- **«Registrar discrepancia» no avisa:** no cambia el estado ni le dice nada a la empresa (HZ-35).
- **El admin puede aprobar lo que no revisó:** en revisión la empresa puede cambiar su perfil y su CSF, y aprobar
  no revisa logo, descripción ni fotos (RN-EMP-03, RN-EMP-13).
- **Detalles que confunden:**
  - el texto «veredicto final» en un rechazo que se puede reabrir;
  - una ubicación que cuenta como capturada sin haberla elegido (HZ-51);
  - un modal que no se cierra (HZ-55).

Fuente: ticket KAN-36 (ticket 11 de `docs/spec/tickets.md`).
- **Reglas:** RN-EMP-03, RN-EMP-04, RN-EMP-05, RN-EMP-10, RN-EMP-13, RN-EMP-18 y RN-ADM-03.
- **Decisiones:** DEC-016, DEC-020, DEC-022, DEC-023, DEC-028, DEC-047 y DEC-063.

**Respuestas del PM (2026-11-19), fila 11 de «Detalles por definir»:**

1. **«Solicitar nuevos cambios» a una aprobada** pide otra CSF solo si el admin marca «Pedir también una CSF
   nueva»; si no, la validada se conserva. Si la empresa cambia su RFC o su razón social, se le pide otra de todos
   modos (DEC-021).
2. **Si una empresa en correcciones subió una CSF sin reenviar y la suspenden,** esa CSF se borra, como hoy. Una
   CSF ya validada nunca se borra al suspender (DEC-022).
3. **Los textos nuevos del rechazo y de la suspensión** quedan provisionales.

## Objectives

- **Requisitos iguales para enviar y para aprobar (RN-EMP-03, DEC-028):**
  - razón social, RFC, estado y municipio elegidos por la empresa;
  - contacto autorizado y CSF;
  - logo, descripción y al menos una foto.

  Aprobar exige además la CSF validada. El servidor dice qué falta.
- **Ubicación:** solo cuenta si la empresa la eligió; una empresa nueva arranca en 5 % (HZ-51).
- **En revisión la empresa no edita su perfil ni su CSF (RN-EMP-13, DEC-016).**
- **Matriz de estados (RN-EMP-04, RN-ADM-03):** solo las transiciones acordadas.
  - Se guarda que la empresa ya fue aprobada y el estado desde el que se la suspendió.
  - Levantar una suspensión la regresa a ese estado sin pedir otra CSF.
  - Reabrir un rechazo la manda a correcciones con CSF nueva.
- **La ficha y la lista solo muestran los botones válidos.**
- **Motivo visible (RN-EMP-05):**
  - rechazar, pedir correcciones, suspender y reactivar piden motivo, y el servidor lo valida (también el asunto);
  - la empresa lo ve en su panel, también al volver a aprobada tras una suspensión.
- **Discrepancia de la CSF (RN-EMP-18, DEC-020):** con motivo obligatorio, en una sola operación la empresa pasa a
  correcciones, ve el motivo, queda en su historial y recibe el correo.
- **Textos:** el rechazo ya no dice «veredicto final» sin más. El modal de cambios se cierra.

## User Stories

- Como **escuela**, quiero ver solo los botones que sirven en cada estado y que el sistema no me deje aprobar un
  perfil incompleto.
- Como **escuela**, quiero que levantar una suspensión regrese a la empresa a donde estaba, sin borrar su CSF.
- Como **empresa**, quiero saber por qué la escuela me regresó, me suspendió o me reabrió.

## Core Features

1. **Matriz y capacidades** en `transicionesEmpresa.ts`: `accionesAdminEmpresa(estado)`, que usan el servidor, la
   ficha y la lista.
2. **Acciones del admin** (`adminEmpresas.ts`):
   - requisitos al aprobar;
   - discrepancia con motivo;
   - suspensión desde correcciones;
   - reactivación al estado de origen o a correcciones;
   - CSF opcional al pedir cambios;
   - validación de motivo y asunto.
3. **Edición:** PENDIENTE deja de ser editable.
4. **Pantallas:**
   - la ficha (botones, modales y textos);
   - la lista;
   - el panel de la empresa (motivo al volver a aprobada; sin «Editar perfil» en revisión);
   - la ayuda pública.
5. **Migración `kan36_revision_empresa`:**
   - `Empresa.primeraAprobacionAt` y `Empresa.estatusAntesDeSuspension`;
   - sin valores por defecto en estado y municipio.

## Out of Scope

- **Qué pasa con las vacantes y candidatos en cada estado:** es KAN-37. Se conserva lo que hoy hace la suspensión
  (pausa las abiertas).
- **Registrar qué admin aprobó y la fecha de envío:** es KAN-47.
- **El enlace al Centro de ayuda en el panel de la rechazada (RN-EMP-19):** es KAN-37.
