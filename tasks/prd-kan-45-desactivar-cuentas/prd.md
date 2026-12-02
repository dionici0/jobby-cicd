# PRD · KAN-45 · Desactivar cuentas y cerrar sus sesiones

## Overview

La escuela no puede sacar a nadie de Joby, y las sesiones no se pueden cortar (HZ-32, HZ-44):

- nada desactiva una cuenta: el campo `activo` existe, pero nada lo cambia;
- una sesión dura 7 días aunque la persona cambie su contraseña;
- la escuela no tiene una sección de estudiantes;
- el estado de la cuenta se deduce de varios campos sueltos.

Afecta a estudiantes, empresas y la escuela (admins), en la web y en la app. Fuente: ticket 20 de
`docs/spec/tickets.md` y las reglas RN-CTA-10, RN-CTA-11, RN-CTA-17, RN-ADM-05, RN-ADM-09 y RN-GEN-05.

**Se entrega en dos MR:**

1. **Este:**
   - el estado de la cuenta en una sola columna;
   - el corte de sesiones;
   - desactivar y reactivar, con sus cierres y correos;
   - la sección Estudiantes.
2. **El siguiente:** que una cuenta desactivada no se muestre en ninguna pantalla y aparezca como
   "Usuario no disponible" donde hay historial (RN-GEN-05). Toca unas 35 consultas: perfiles públicos,
   comunidad, testimonios, chat y vistas de candidatos.

**Decisiones del PM (2026-11-04):**

- **Al entrar o con la sesión cortada**, la persona ve: «Tu cuenta está desactivada. Si crees que es un
  error, comunícate con Vinculación de la UT Chetumal.». No se muestra el motivo.
- **Se manda un correo** al desactivar y al reactivar, sin el motivo.
- **Los candidatos de una empresa desactivada** reciben: «Esta vacante se cerró y tu postulación ya no
  continuará. Gracias por tu interés; sigue explorando otras vacantes en Joby.». Desactivar es lo
  definitivo; la suspensión temporal es otra cosa (DEC-026, KAN-37).
- **En comunidad**, sus publicaciones se ocultan y sus comentarios quedan como "Usuario no disponible".
  Esto va en el segundo MR.

## Objectives

- Cada cuenta está en un solo estado: `PENDIENTE`, `ACTIVA`, `BAJA_SOLICITADA` o `DESACTIVADA` (DEC-014).
- Una cuenta desactivada no entra y sus sesiones abiertas dejan de servir de inmediato, en la web y en la
  app (RN-CTA-10).
- Cambiar o restablecer la contraseña cierra la sesión en todos los dispositivos (RN-CTA-17).
- La escuela desactiva y reactiva desde la ficha del estudiante y de la empresa, con motivo, y los
  procesos se cierran con respuesta (RN-CTA-11, RN-ADM-05).
- La escuela busca estudiantes por nombre, matrícula o correo (RN-ADM-09).
- Medida de éxito: cada regla tiene pruebas con su ID. La cascada se prueba contra PostgreSQL y el flujo
  completo con `next dev`.

## User Stories

- Como **escuela**, quiero desactivar la cuenta de alguien que cometió fraude o acoso, sin dejar procesos
  sin respuesta.
- Como **escuela**, quiero buscar a un estudiante por su matrícula y ver el estado de su cuenta.
- Como **estudiante o empresa desactivada**, quiero saber por qué ya no puedo entrar y a quién acudir.
- Como **usuario que cambió su contraseña**, quiero que cualquier sesión abierta en otro dispositivo se
  cierre.
- Como **estudiante con una postulación**, si la empresa se desactiva, quiero una respuesta y no quedarme
  esperando.

## Core Features

1. **Estado de la cuenta (DEC-014).**
   - Columna `User.estadoCuenta`, con `estadoCuentaAt`, `estadoCuentaMotivo` y `estadoCuentaPorId`.
   - Se quita `activo`.
   - Toda revisión de estado lee la columna: login, sesión, acciones, tareas diarias y la app.
2. **Corte de sesiones (RN-CTA-10, RN-CTA-17).**
   - `User.sesionVersion` va dentro del token.
   - `getSession()` revisa en la base el estado y la versión.
   - La versión sube al desactivar y al cambiar o restablecer la contraseña.
   - El login dice por qué se cortó la sesión.
3. **Desactivar (RN-CTA-11).**
   - Motivo obligatorio. Solo cuentas activas o con la baja solicitada.
   - **Estudiante:** lo que estaba en proceso pasa a Cancelada; si lo habían seleccionado, se avisa a la
     empresa.
   - **Empresa:** sus vacantes se cierran y sus candidatos pasan a Rechazada con el mensaje neutro, en
     cuanto termina la desactivación.
   - Si había pedido su baja, se cancela el borrado.
   - Se manda el correo a la persona.
4. **Reactivar (RN-CTA-11).** Puede volver a entrar; lo cerrado sigue cerrado. Se manda un correo.
5. **Panel de la escuela (DEC-045).**
   - Sección **Estudiantes**: búsqueda paginada y ficha.
   - Tarjeta **Estado de la cuenta** en la ficha del estudiante y de la empresa. Antes de confirmar, dice
     qué va a pasar.

## User Experience

- **Ficha:** estado (Activa, Sin verificar, Baja solicitada, Desactivada), último cambio y motivo si está
  desactivada.
  - «Desactivar cuenta» abre un diálogo con las consecuencias y el motivo.
  - «Reactivar cuenta» pide un motivo opcional.
- **Cuenta desactivada que intenta entrar:** ve el aviso de arriba.
- **Cambiar la contraseña en Configuración:** «Por seguridad cerramos tu sesión en todos tus dispositivos.
  Entra con tu nueva contraseña.» y lleva a `/login`.

## High-Level Technical Constraints

- **Migración** con el paso de datos de los campos sueltos a la columna. No hay usuarios reales.
- **Las cascadas usan los bloqueos de siempre** (`bloquearCuentaCascada`, `bloquearCascadasCuenta`) y el
  cierre por lotes de vacantes (`procesarCierreVacante.ts`).
- **Correos:** van por la cola (`OutboxEvento`). Mientras no llegue KAN-29, salen con la tarea diaria.

## Out of Scope

- **Ocultar cuentas desactivadas en todas las pantallas** (RN-GEN-05): segundo MR de KAN-45.
- **Corregir la matrícula** desde la ficha: KAN-35.
- **La bitácora de acciones del admin y los permisos del superadmin:** KAN-47.
- **Que la baja del estudiante no borre sus postulaciones:** KAN-34.
- **La suspensión temporal de empresas y su plazo de 30 días:** KAN-37.
