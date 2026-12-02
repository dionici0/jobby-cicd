# PRD · KAN-27 · Todas las fechas en hora de Chetumal

## Overview

Joby calcula y muestra las fechas con la hora del servidor. En Vercel el servidor trabaja en UTC, cinco
horas adelante de Chetumal, y cada parte compara la fecha límite de una vacante de forma distinta: el
catálogo la esconde desde las 19:00 del día anterior y la acción de postular la acepta hasta las 18:59
del día límite. "Como mínimo mañana" también usa la hora del servidor, y las pantallas y los correos
formatean fechas sin zona horaria (HZ-12).

Este PRD aplica la decisión DEC-061: una sola hora oficial, la de Chetumal (`America/Cancun`, UTC−5 todo
el año), para todo Joby. Es para estudiantes, empresas y administradores, que hoy ven reglas distintas
según la pantalla y la hora.

Reglas: **RN-GEN-04** (`docs/spec/08-transversal.md`) y **RN-VAC-04** (`docs/spec/03-vacante.md`).
Decisión: **DEC-061**. Hallazgo: **HZ-12**. Ticket: **KAN-27**.

## Objectives

- Una vacante recibe postulaciones hasta las 23:59:59 de su fecha límite, hora de Chetumal, y el
  catálogo, el inicio del estudiante, `GET /api/vacantes`, el botón "Postular" y la acción de postular
  deciden con esa misma regla (RN-VAC-04).
- "Como mínimo mañana" se calcula con la fecha de Chetumal en el formulario y en el servidor.
- Todas las fechas que Joby muestra (pantallas y correos) salen en hora de Chetumal, y una fecha de
  calendario (como la fecha límite) nunca se corre de día.
- El resultado es el mismo con el servidor en UTC (`TZ=UTC`) que en Chetumal (`TZ=America/Cancun`).
- Métrica de éxito: pruebas con el reloj fijado a las 19:00 del día anterior, a las 23:59 y a las 00:00
  de Chetumal, que pasan con ambas zonas del servidor.

## User Stories

- Como **empresa**, después de las 19:00 de Chetumal quiero poder elegir mañana como fecha límite, para
  no recibir "La fecha de cierre debe ser como mínimo mañana" cuando sí es mañana.
- Como **empresa**, quiero saber hasta qué hora exacta recibo postulaciones, para publicar con la fecha
  correcta aunque esté en otra ciudad (por ejemplo, Guadalajara).
- Como **estudiante**, quiero ver una vacante en el catálogo y postular hasta las 23:59 de su fecha
  límite, y saber que es hora de Chetumal aunque esté en otra ciudad.
- Como **estudiante**, si la vacante ya no recibe postulaciones, quiero verlo en el botón antes de
  intentar postular.
- Como **estudiante, empresa o admin**, quiero que las fechas de pantallas y correos (publicación,
  mensajes, notificaciones, eliminación de cuenta, reserva de plaza) correspondan al día de Chetumal.
- Caso borde: una vacante guardada antes de este cambio (medianoche UTC o medianoche de un equipo en
  UTC−5) se lee con la misma fecha límite.

## Core Features

1. **Un solo módulo de fechas** (`src/lib/fechasChetumal.ts`, en `America/Cancun`). Da la fecha de hoy
   en Chetumal, el fin del día de una fecha límite, "como mínimo mañana" y el formato para mostrar
   fechas. Cada decisión de fecha de Joby lo usa (RN-GEN-04).
2. **Fecha de calendario e instante.** Las fechas sin hora (fecha límite, inicio y fin de una
   experiencia o proyecto) se muestran con su fecha guardada; los instantes (`createdAt`, envío de un
   mensaje, vencimiento de una reserva) se muestran en hora de Chetumal.
3. **Regla de la fecha límite (RN-VAC-04):** recibe postulaciones hasta las 23:59:59 de su fecha, hora
   de Chetumal. La usan el catálogo `/vacantes`, el inicio del estudiante, `GET /api/vacantes`, el
   perfil público de la empresa, la pantalla TV, los indicadores públicos, el botón "Postular", la
   intención de postular, la acción de postular, el vencimiento al abrir `/empresa/vacantes` y la
   tarea diaria (KAN-28).
4. **"Como mínimo mañana"** con la fecha de Chetumal en el formulario de vacante, en "Extender
   convocatoria" y en el servidor. El límite de 90 días es de KAN-40.
5. **Correos** con fechas en hora de Chetumal (eliminación de cuenta, reserva de plaza, recordatorios
   de la tarea diaria).
6. **Aviso de la hora oficial** junto a la fecha límite (precisión de 2026-11-03, pendiente de
   confirmar con el PM): en el formulario de la empresa (crear, editar y extender) y en el detalle de la
   vacante que ve el estudiante. Texto: "Recibe postulaciones hasta el 10 de noviembre, 23:59 (hora de
   Chetumal)".
7. **Plazos en días** en fechas de Chetumal (DEC-061): la tarea diaria de KAN-28 sigue usando las mismas
   funciones.

## User Experience

- **Empresa:** debajo de "Cierre de vacante" ve "Recibe postulaciones hasta el 10 de noviembre, 23:59
  (hora de Chetumal)" con la fecha elegida, y puede elegir mañana a cualquier hora del día.
- **Estudiante:** en el detalle de la vacante (perfil público de la empresa con la vacante resaltada) ve
  el mismo texto. Si la vacante ya no recibe postulaciones, el botón dice "Esta vacante ya no recibe
  postulaciones" y no abre el formulario.
- Textos cortos, en español natural, iguales en las tres pantallas. Sin cambios de diseño; el aviso es
  una línea de texto secundario y funciona en móvil.
- Fechas de pantallas en español de México; las horas en formato de 24 horas (23:59).

## High-Level Technical Constraints

- Zona oficial `America/Cancun`, sin horario de verano, con `Intl` (sin librerías nuevas).
- Servidor y navegador deben producir el mismo texto (sin errores de hidratación), así que los
  componentes de cliente usan las mismas funciones con la zona explícita.
- Las filas existentes pueden tener la fecha límite a las 00:00Z o a las 05:00Z; las dos se leen igual.
- Preferir no cambiar el esquema. No hay usuarios reales en producción.
- Las pruebas deben pasar con `TZ=UTC` y con `TZ=America/Cancun`; las de KAN-28 siguen pasando.

## Out of Scope

- El límite de 90 días de la fecha límite (KAN-40, RN-VAC-11).
- Las recomendaciones de vacantes, que no filtran por fecha ni por empresa aprobada (HZ-50, KAN-37).
- Las reglas de acreditación de experiencias (30 y 45 días en milisegundos,
  `src/actions/experiencias/acreditaciones.ts`): no son plazos de DEC-061.
- El formato de las respuestas JSON (`/api/vacantes`, `/api/v1/*`): siguen en ISO.
- Cambiar qué se borra en las cuentas programadas (KAN-34) o el texto de los correos fuera de la fecha.
- Elegir otra zona horaria por usuario o empresa: Joby tiene una sola hora oficial (DEC-061).
