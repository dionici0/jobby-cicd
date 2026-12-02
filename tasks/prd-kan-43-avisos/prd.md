# PRD · KAN-43 · Campana para la empresa y el admin, y qué avisos van por correo

## Overview

Solo el estudiante tiene campana, y qué va por correo no sigue lo acordado (RN-NOT-03).

- **La empresa y el admin no tienen campana** (HZ-72). Los avisos que Joby ya crea para ellos se guardan y nadie
  los ve; si entran a `/notificaciones`, ven «Error cargando perfil».
- **Los admins no se enteran de las solicitudes:** cuando una empresa envía o reenvía la suya, solo cambia un
  contador del Dashboard (RN-NOT-05, RN-ADM-08).
- **La empresa no ve en su panel los cambios de su cuenta:** aprobar, pedir correcciones, rechazar, suspender y
  reactivar solo le preparan un correo (RN-EMP-06).
- **Postulaciones nuevas:** la empresa recibiría un correo por cada postulación, y el aviso en su panel solo lo crea
  la cola de correos.
- **«En revisión» le manda un correo al estudiante**, aunque lo acordado es que solo le llegue a la campana.
- **El registro muestra dos interruptores de alertas** ya activados que no hacen nada (HZ-73, RN-NOT-07).

Fuente: ticket KAN-43 (ticket 18 de `docs/spec/tickets.md`).
- **Reglas:** RN-NOT-02, RN-NOT-03, RN-NOT-04, RN-NOT-05, RN-NOT-07, RN-NOT-08, RN-EMP-06 y RN-ADM-08.
- **Decisiones:** DEC-053, DEC-054, DEC-055, DEC-057 y DEC-068.
- **Hallazgos:** HZ-72 y HZ-73.

**Respuestas del PM (2026-11-22):**

1. **Campana de la empresa:** «no ha visto» es que la postulación **sigue en «Enviada»**: la empresa todavía no
   abre a ese candidato. El número baja al abrir cada expediente, no con «Marcar todas como leídas». Se ve una fila
   por vacante.
2. **Resumen diario:** sí, como en DEC-053, y **sin IA**: es un conteo con la plantilla de correo de Joby.
   - Cuenta las postulaciones que terminaron su gracia **desde el resumen anterior** y que la empresa **todavía no
     abre**. Cada postulación sale en un solo resumen.
   - Si no hubo postulaciones nuevas, no se manda.
   - Tiene su propio interruptor, `INTERRUPTOR_RESUMEN_POSTULACIONES`, **encendido** si la variable no existe,
     para apagarlo si la universidad no lo quiere.
   - Se quita el correo por cada postulación.
3. **Acreditación de experiencias:** se queda. Sus dos correos (el recordatorio a la empresa y la insignia al
   estudiante) se quitan; sus avisos quedan solo en la campana, como dice RN-NOT-03.
4. **Admins:** el correo y la campana de cada solicitud llegan **solo a los admins activos**: no a los
   desactivados ni a los que todavía no crean su contraseña.

## Objectives

### Campana para la empresa y el admin (RN-NOT-08, HZ-72)

- La empresa y el admin tienen la misma campana que el estudiante (contador, últimos avisos y «Marcar todas como
  leídas»), en computadora y en celular.
- «Ver todas las notificaciones» lleva a la lista de sus avisos: `/empresa/notificaciones` y
  `/admin/notificaciones`. Nunca a «Error cargando perfil»: si una empresa o un admin abre `/notificaciones`, va a
  su panel.

### Postulaciones nuevas en la campana de la empresa (RN-NOT-02, DEC-068)

- Ninguna tarea crea su aviso. La campana cuenta, cada vez que consulta, las postulaciones cuya gracia de 5 minutos
  ya terminó y que siguen en «Enviada».
- Una postulación cancelada dentro de la gracia nunca aparece, ni una que ya tiene respuesta.
- Una empresa que no puede ver a sus candidatos (suspendida) no las ve en la campana.
- Se quita el aviso que hoy crea la cola de correos y el correo por cada postulación.

### Resumen diario (RN-NOT-03, RN-NOT-09)

- La tarea diaria manda a cada empresa un correo con sus postulaciones nuevas, por vacante, solo si hubo.
- Sin IA y con su interruptor, encendido por defecto.

### Cambios de la cuenta de la empresa (RN-EMP-06)

- Aprobar, pedir correcciones (también por la constancia fiscal y a una aprobada), rechazar, suspender y reactivar
  le dejan un aviso en la campana, en la misma operación que el correo.
- **Propuesta del implementador:** también le dejan aviso los otros correos que ya recibe la empresa: los
  recordatorios de candidatos sin respuesta y el cambio de su nombre comercial por la escuela. Así la campana tiene
  todos sus avisos (DEC-053). El retiro de una vacante y la persona seleccionada que ya no está disponible ya lo
  dejaban.

### Solicitudes de empresa (RN-NOT-05, RN-ADM-08, DEC-055)

- Cuando una empresa envía o reenvía su solicitud, cada admin activo recibe un correo y un aviso en su campana, con
  enlace a la revisión de esa empresa.

### Estudiante (RN-NOT-03, RN-NOT-04)

- «En revisión» solo deja el aviso en la campana, sin correo. «No seleccionada» sigue con campana y correo.
- Pausa, vencimiento, correcciones y suspensión no le avisan (ya era así).

### Registro (RN-NOT-07, DEC-057)

- Se quitan los dos interruptores de alertas. La columna `aceptaNotificacionesEmpleo` y el código de alertas se
  quedan sin usar. El aviso de privacidad no se toca (DEC-076).

## User Stories

- Como empresa, quiero ver en mi panel cuántas postulaciones nuevas tengo y los cambios de mi cuenta.
- Como empresa que casi no entra a Joby, quiero un solo correo al día cuando hay postulaciones nuevas, no uno por
  cada una.
- Como admin, quiero enterarme por correo y en el panel cuando una empresa envía su solicitud.
- Como estudiante, quiero que me lleguen por correo solo las decisiones que cambian mi situación.

## Core Features

1. **Campana** en los paneles de empresa y admin, con su página de «Ver todas».
2. **Conteo de postulaciones sin abrir** en la campana de la empresa, sin tarea programada.
3. **Resumen diario** de postulaciones nuevas, con su interruptor.
4. **Avisos en la campana** de la empresa para los cambios de su cuenta.
5. **Correo y campana a los admins activos** con cada solicitud.
6. **Correos que se quitan:** por cada postulación, «En revisión» y los dos de la acreditación.
7. **Registro** sin los interruptores de alertas.

## Out of scope

- Que los correos salgan al momento: es KAN-29. Hasta entonces, los correos nuevos (el de cada solicitud a los
  admins y el resumen) van a la cola y salen con la tarea diaria, como los demás. Con KAN-29 salen al momento sin
  tocar este ticket.
- La bandeja y el correo del Centro de ayuda: es KAN-44. Sus avisos ya existentes se ven en la campana del admin.
- Preferencias de correo por usuario (DEC-057).
- La campana en la app móvil (la app es solo para estudiantes, DEC-064).
- Los correos del chat (P-GEN-05).

## Success Metrics

- La empresa y el admin ven su campana en computadora y en celular, y «Ver todas» abre su lista.
- Una postulación aparece en la campana de la empresa al terminar su gracia y desaparece al abrirla.
- Ninguna empresa recibe un correo por postulación; la tarea diaria manda el resumen solo a quien tuvo
  postulaciones nuevas.
- Cada solicitud de empresa deja aviso y correo a cada admin activo.
- «En revisión» no prepara correo.
