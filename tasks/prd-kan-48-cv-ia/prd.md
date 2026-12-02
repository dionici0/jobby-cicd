# PRD · KAN-48 · Corregir el CV con IA para poder encenderlo

## Overview

El CV con IA permite tres cosas: importar los datos del perfil desde un CV, usar el asistente que sugiere mejoras en el
generador de CV, y «optimizar», que no tiene botón. Hoy tiene los defectos de HZ-77:

- **Costo sin tope:** el límite de uso está comentado. Cada CV importado hace 2 llamadas a MiniMax que no se registran,
  y `AIUsageLog` guarda 0 tokens.
- **Cualquier rol con sesión** puede llamar a las APIs de IA, también una empresa o un admin.
- **Importar borra datos:** si la IA no trae la biografía o las habilidades, las deja vacías, y entonces el estudiante ya
  no puede postularse (DEC-039). También borra toda la educación y las experiencias declaradas. El aviso solo menciona
  las experiencias, las habilidades y los idiomas.
- **`cv-optimize`:** está expuesto aunque ninguna pantalla lo usa.
- **Registros del servidor:** la respuesta de la IA, con los datos del CV, se escribe en ellos.

Fuente: ticket KAN-48 (ticket 23 de `docs/spec/tickets.md`). Regla RN-GEN-02, decisión DEC-060, hallazgo HZ-77.

**Respuestas del PM (2026-11-23):**

1. **Límite:** cada estudiante puede analizar 3 CV al mes y mandar 4 mensajes al día al asistente. Es provisional:
   «después evaluaremos».
2. **Importar:** reemplaza lo que había, con un aviso claro. La biografía y las habilidades nunca quedan vacías: si la IA
   no las trae, se conservan las actuales.
3. **`cv-optimize`:** «si realmente no se usa, quitarla». Ninguna pantalla ni la app la llaman, así que se quita.
4. **Aviso de privacidad:** queda pendiente, «dado que no estamos totalmente seguros que IA se usará». Mientras no se
   decida, en producción el CV con IA va apagado (`INTERRUPTOR_CV_IA=apagado`, anotado en el ticket 28).

## Objectives

### Límite de uso (RN-GEN-02)

- **Analizar un CV:** 3 veces por mes calendario de Chetumal (se renueva el día 1).
  - Analizar un CV es una sola llamada a la IA, que revisa si es un CV y extrae los datos (revisión).
  - **Cuenta** en cuanto MiniMax responde, también si dice que el archivo no es un CV o si su respuesta llega vacía o no
    se puede leer: ya se cobró (revisión).
  - **No cuenta:**
    - si MiniMax no responde (red, tiempo agotado o error);
    - si el archivo no pasa las revisiones previas: tipo, tamaño, PDF ilegible, PDF sin texto o más de 40,000
      caracteres. El tope de texto es de la revisión.
- **Asistente:** 4 mensajes por día de Chetumal. No cuentan los mensajes que se contestan sin llamar a la IA (texto sin
  sentido) ni los que fallan en MiniMax.
- Dos peticiones al mismo tiempo no pueden pasar el límite.
- **Al llegar al límite:** el estudiante ve un mensaje claro con la fecha en que se renueva, y Joby no llama a la IA.
- **Antes de usarlo:**
  - el importador muestra cuántos análisis quedan este mes;
  - el asistente muestra cuántos mensajes quedan hoy.
- Cada uso guarda los tokens que reporta MiniMax, para evaluar el costo después.

### Solo estudiantes

- Las tres APIs que quedan responden 403 a quien no sea un estudiante con su cuenta activa: `cv-upload`, `cv-assistant`
  e `importar-ia`.

### Importar sin perder datos

- **El aviso** dice exactamente qué se reemplaza: la biografía, las habilidades, los idiomas, la educación y las
  experiencias que el estudiante declaró. También dice que no se tocan las experiencias acreditadas, las que una empresa
  está revisando ni las ligadas a una vacante.
- Las experiencias declaradas se borran con sus publicaciones del muro, como al eliminarlas a mano (revisión).
- **Lo que se conserva:**
  - la biografía y las habilidades, si la IA no las trae (respuesta del PM);
  - **propuesta del implementador:** también los idiomas, la educación o las experiencias, si esa sección llega vacía.
    Así importar nunca deja en blanco algo que el estudiante ya tenía, y la vista previa lo dice.
- **Validación:** los datos que se guardan se revisan con límites de tamaño, porque llegan del navegador.
- **Los mismos límites en la vista previa** (revisión):
  - lo que devuelve la IA se acomoda a ellos (el puesto mide hasta 140 caracteres, como su columna);
  - una fecha que no se entiende queda vacía para que el estudiante la llene, en lugar de guardarse como «hoy»;
  - un error dice qué revisar.
- **Confirmar al descartar:** cerrar la vista previa o cargar otro archivo pide confirmarlo, porque el análisis ya contó
  (revisión).

### Sin `cv-optimize`

- Se borra la ruta y se quita de la documentación.

### Privacidad en los registros (HZ-77)

- Ya no se escribe en los registros del servidor la respuesta de la IA ni el detalle del error de MiniMax.
- El aviso de privacidad queda pendiente (respuesta 4 del PM).

## User Stories

- Como estudiante, quiero saber cuántos análisis y mensajes me quedan, para no gastarlos sin querer.
- Como estudiante, quiero saber exactamente qué se reemplaza al importar mi CV, y no quedarme sin biografía ni
  habilidades.
- Como escuela, quiero un tope de uso de la IA para que el costo no crezca sin control.
- Como escuela, quiero que solo los estudiantes puedan usar la IA.

## Core Features

1. Límite de uso con reserva atómica en `AIUsageLog`.
2. Revisión de rol en las tres APIs.
3. Importar con aviso claro y sin dejar secciones vacías.
4. Quitar `cv-optimize`.
5. Un solo cliente de MiniMax: sin registrar respuestas, con espera máxima y guardando los tokens.

## Out of scope

- El aviso de privacidad y la decisión de encender la IA en producción (pendientes del PM, con Vinculación, DEC-076).
- Cambiar de proveedor de IA o el `GEMINI_API_KEY` de respaldo: sigue como lo describe `.env.example`.
- Que la IA llene el modelo de experiencias que usa el generador (`Experiencia`): sigue como hoy.
- Un panel para ver el consumo: los datos quedan en `AIUsageLog`.

## Success Metrics

- El cuarto análisis del mes y el quinto mensaje del día responden 429, con la fecha de renovación y sin llamar a
  MiniMax.
- Una empresa recibe 403 en las tres APIs.
- Importar un CV sin biografía ni habilidades conserva las que había, y el estudiante puede seguir postulándose.
- `/api/cv-optimize` ya no existe.
- `AIUsageLog` guarda los tokens de cada uso.
