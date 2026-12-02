# PRD · KAN-37 · Qué puede hacer una empresa según su estado y qué ven sus candidatos

## Overview

Hoy el servidor solo distingue «aprobada» de «no aprobada»:

- **La suspendida ve todo:** sigue abriendo candidatos, expedientes y CV, y comenta y da «me gusta» en comunidad
  (HZ-28, HZ-60).
- **La que está en correcciones no puede actuar:** no rechaza ni cierra, aunque lo acordado es que sí pueda
  (HZ-28). Además, sus vacantes siguen abiertas (HZ-29).
- **Los candidatos de una suspendida se quedan sin respuesta para siempre** (HZ-27).
- **Textos que no dicen la verdad:** «Cuenta Suspendida Temporalmente», «Tu cuenta corporativa está siendo
  revisada…» para cualquier estado, y «Penalizadas sin acceso» (HZ-54).

Las recomendaciones y la vacante del enlace o QR ya usan el filtro del catálogo (RN-GEN-05, KAN-45), y el botón
dice «Esta vacante ya no recibe postulaciones» (RN-VAC-04). Aquí solo se comprueba que siga así (HZ-47, HZ-50).

Fuente: ticket KAN-37 (ticket 12 de `docs/spec/tickets.md`).
- **Reglas:** RN-EMP-01, RN-EMP-07, RN-EMP-08, RN-EMP-09, RN-EMP-17, RN-EMP-19, RN-POS-06 y RN-ADM-04.
- **Decisiones:** DEC-019, DEC-023, DEC-026, DEC-029, DEC-033 y DEC-064.

**Respuestas del PM (2026-11-19), fila 12 de «Detalles por definir»:**

1. **Mensaje neutro** a los candidatos cuando se cierran por la suspensión: el mismo que se usa al desactivar a
   una empresa, «Esta vacante se cerró y tu postulación ya no continuará. Gracias por tu interés; sigue explorando
   otras vacantes en Joby.».
2. **Solo se rechaza a una empresa que nunca fue aprobada (DEC-084).** El rechazo es para la solicitud de registro.
   Una vez aprobada, a una empresa solo se le suspende o se le desactiva. Por eso una rechazada nunca tiene vacantes
   ni candidatos, y las preguntas de qué ve y qué pasa con sus vacantes ya no aplican.
3. **«Vista» en correcciones:** si la empresa ya fue aprobada y está en correcciones, abrir el expediente marca la
   postulación como «Vista», igual que una aprobada. En revisión, tras reenviar su solicitud, abrirlo no cambia
   nada.

## Objectives

- **Una sola revisión de permisos (`permisosEmpresa`).** Dice qué puede hacer la empresa según su estado y si ya
  fue aprobada. La usan las acciones del servidor y las pantallas.

| Estado | Ver candidatos, expedientes y CV | «Vista», «En revisión» y rechazar | «Cerrar vacante» | Seleccionar | Comentar y «me gusta» |
|---|---|---|---|---|---|
| Aprobada | Sí | Sí | Sí | Sí | Sí |
| En correcciones (ya aprobada) | Sí | Sí | Sí | No | Sí |
| En revisión (ya aprobada) | Sí | No | No | No | Sí |
| Suspendida | No | No | No | No | No |
| Nunca aprobada | No tiene candidatos | | | | Como hoy (DEC-058) |

  Crear, reabrir, extender, editar y eliminar vacantes siguen exigiendo empresa aprobada. El chat no entra: está
  en pausa (P-GEN-05).
- **Vacantes en correcciones (RN-EMP-08):** cuando la escuela pide cambios a una aprobada, sus vacantes abiertas
  pasan a pausadas en la misma operación, como al suspender. Al reaprobarla siguen pausadas.
- **Aviso neutro al estudiante (RN-EMP-17).** Se muestra en cada postulación en proceso (Enviada, Vista o En
  revisión), en la web y en la app. Nunca lleva el motivo del admin, ni va a la campana o al correo.
  - **En correcciones o en revisión:** «La empresa está actualizando su información con la UT. Por ahora la vacante
    no recibe postulaciones; tu postulación sigue activa.».
  - **Suspendida:** «La empresa no está disponible por ahora. Si no se resuelve en 30 días, tu postulación se cerrará
    y te avisaremos.».
- **Suspensión de 30 días (RN-EMP-09, RN-ADM-04):**
  - al suspender se guarda la fecha;
  - la tarea diaria, cumplidos 30 días de Chetumal, cierra sus vacantes y pasa sus postulaciones en proceso a «No
    seleccionada», con el mensaje neutro, aviso en la campana y correo (las vacantes, PM 2026-11-19, en la revisión);
  - si la suspensión se levanta antes, todo continúa; si se levanta después, lo ya cerrado sigue cerrado;
  - cada suspensión cuenta su propio plazo.
- **Rechazo (RN-EMP-19, DEC-084):**
  - «Rechazar» solo aparece, y el servidor solo lo acepta, para una empresa que nunca fue aprobada;
  - la rechazada no reenvía su solicitud y su panel enlaza al Centro de ayuda.
- **Textos (HZ-54):** el panel de la suspendida, el aviso de «Mis Vacantes» según el estado, la tarjeta del
  Dashboard del admin y los modales de suspender y pedir cambios dicen lo que de verdad pasa.

## User Stories

- Como **estudiante**, quiero saber por qué mi postulación no avanza y recibir una respuesta si la empresa no
  vuelve.
- Como **empresa en correcciones**, quiero seguir dando respuesta a mis candidatos mientras corrijo mis datos.
- Como **escuela**, quiero que suspender a una empresa le corte el acceso a los CV sin dejar candidatos esperando.

## Core Features

1. **`src/lib/empresas/permisosEmpresa.ts`** (sin dependencias): `permisosEmpresa`, los avisos al estudiante y los
   textos por estado.
2. **Acciones:**
   - las de candidatos (`postulaciones.ts`, `seleccionarCandidato.ts`) y «Cerrar vacante» (`vacantes.ts`) usan la
     revisión;
   - el expediente y el CV (`accesoPostulacion.ts`) no se abren para una empresa que no ve candidatos;
   - comentar y reaccionar en comunidad, igual.
3. **Admin (`adminEmpresas.ts`):**
   - pedir cambios a una aprobada pausa sus vacantes;
   - suspender guarda la fecha y levantarla la borra;
   - rechazar exige que nunca haya sido aprobada.
4. **Tarea diaria:** `suspensionesVencidas` cierra las vacantes y sus postulaciones a los 30 días. A una empresa
   suspendida no se le mandan el recordatorio de candidatos sin respuesta ni el aviso de postulación nueva: no puede
   verlos.
5. **Pantallas:**
   - candidatos, expediente y modal de decisión según la revisión;
   - «Mis Vacantes» con su aviso por estado;
   - panel de la empresa (suspendida y rechazada);
   - «Mis postulaciones» y `GET /api/v1/postulaciones` con el aviso;
   - Dashboard y ficha del admin.
6. **Migración `kan37_suspension_empresa`:** `Empresa.suspendidaAt`. A las que ya están suspendidas se les cuenta
   desde la migración, porque sus candidatos no habían visto el aviso. Pausa las vacantes que seguían abiertas en
   empresas no aprobadas.

## Out of scope

- **El chat** (P-GEN-05).
- **El perfil público de una empresa no aprobada** (KAN-39).
- **El cierre por desactivación** (KAN-45, ya hecho), que manda sobre la suspensión.
- **Suspender directo desde revisión.** Una empresa que ya fue aprobada y está en revisión se regresa a
  correcciones y luego se suspende, o se desactiva. Agregar esa transición sería un cambio a la matriz.

## Success Metrics

- Ninguna postulación de una empresa suspendida sigue en proceso pasados 30 días de Chetumal.
- La empresa suspendida no abre un expediente ni un CV, tampoco escribiendo la dirección.
- Pruebas con el ID de cada regla; lint y build sin errores nuevos.
