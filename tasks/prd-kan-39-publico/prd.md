# PRD · KAN-39 · Qué se muestra en público: perfiles de estudiantes y empresas

## Overview

Lo que Joby muestra sin iniciar sesión no siempre es cierto ni respeta a cada persona.

**Perfil público de la empresa** (`/perfil-publico-empresa/…`, `/e/…`, `/v/…` y QR):

- **Una empresa no aprobada da el 404 genérico.** KAN-45 ya oculta a las que no están aprobadas o activas, pero sin
  explicar nada. Tampoco hay vista previa para los admins.
- **«Empresa Verificada» está fija en el código** (HZ-46), y sus publicaciones se marcan como aprobadas a la fuerza.
- **Abrir el perfil escribe en la base:** crea un perfil de comunidad (HZ-48).
- **Los buscadores lo pueden indexar** (DEC-072).
- **Muestra a estudiantes sin su permiso:** nombre, foto y carrera de quien compartió una experiencia en el muro,
  aunque no haya decidido mostrarse en Internet (HZ-63).
- **Testimonios:** muestran nombre y carrera.

**Perfil público del estudiante (`/p/…`):**

- **Muestra la matrícula** y el CV incrustado en la página, aunque Configuración dice que nunca se exponen (HZ-75).
- **El enlace se puede alterar** para llegar a otro estudiante, y cambia en cada visita a «Mi Perfil» (HZ-76).
- **Promete de más:** «Compartir mi Perfil» habla de «tu CV verificado».

Fuente: ticket KAN-39 (ticket 14 de `docs/spec/tickets.md`).
- **Reglas:** RN-EMP-14 y RN-GEN-03.
- **Decisiones:** DEC-027, DEC-059, DEC-069 y DEC-072.
- **Hallazgos:** HZ-30, HZ-46, HZ-48, HZ-49, HZ-63, HZ-75 y HZ-76.

**Respuestas del PM (2026-11-19 y 2026-11-20):**

1. **Un solo interruptor para lo público del estudiante:** «Compartir mi Perfil» (en «Mi Perfil»). El de
   Configuración, «Visibilidad Pública en Internet», sobra y se quita.
2. **Qué se ve del estudiante en el perfil público de una empresa** (propuesta del implementador, en espera de
   confirmar; el PM pidió que las empresas sí puedan ver el perfil y que el enlace sea para el público en general):
   - con sesión (empresas, estudiantes y admins) se ven las experiencias que el estudiante compartió en el muro;
   - sin sesión, solo las de quien activó «Compartir mi Perfil»;
   - el `/p` del estudiante sigue abriendo solo si él lo activó, para todos;
   - la empresa ve el perfil completo de quien se postula, en el expediente, como hoy.
3. **Testimonios:** se apagan con un interruptor nuevo, `INTERRUPTOR_TESTIMONIOS`. Viene apagado aunque la variable
   no exista (DEC-085).
4. **Portada (HZ-82):** no se toca en este ticket; las cifras fijas se quitan después.

## Objectives

### Perfil público de la empresa (RN-EMP-14, DEC-027)

1. **Solo se muestra si la empresa está aprobada y su cuenta activa.**
   - **Para los demás:** una página «Esta empresa no está disponible por ahora», no el 404 genérico. El título y la
     vista previa del enlace tampoco muestran sus datos.
   - **La propia empresa y los admins** lo ven como vista previa, con un aviso, sin «Seguir», «Reportar» ni «Compartir».
2. **«Empresa Verificada» y «Validada»** solo aparecen si la empresa está aprobada. Las publicaciones llevan el estado
   real de la empresa.
3. **Abrir el perfil no escribe en la base.** El perfil de comunidad de la empresa se crea al aprobarla; si no lo
   tiene, no salen «Seguir» ni «Reportar».
4. **Experiencias compartidas en el muro:** solo las confirmadas. La comunidad de Joby (un estudiante o un admin
   activos, o una empresa aprobada y activa) ve todas; los demás, solo las de estudiantes con «Compartir mi Perfil»
   activado (respuesta 2; ajustado en la revisión).
5. **Testimonios:** con el interruptor apagado no salen la sección, el botón «Evaluar Empresa» del estudiante ni la
   evaluación desde el perfil, y el servidor no acepta testimonios nuevos.
6. **Las direcciones no cambian de forma.** Con el punto 1, recorrerlas solo muestra empresas aprobadas (HZ-49,
   mitigado).
7. **La vacante del enlace o QR** muestra «Esta vacante ya no recibe postulaciones» cuando no está abierta (ya lo
   hace, RN-VAC-04). Aquí solo se comprueba.

### Perfil público del estudiante (RN-GEN-03, DEC-059)

8. **Nunca muestra la matrícula.**
9. **«Compartir mi CV».** Es un interruptor nuevo que viene apagado, junto a las «Secciones a compartir».
   - El CV no va dentro de la página: se abre en `/api/cv/publico/<enlace>`.
   - Esa dirección lo entrega solo si el perfil está compartido, «Compartir mi CV» está activado y la cuenta está
     activa (DEC-069).
10. **Enlace firmado.** No se puede adivinar ni alterar, y no cambia en cada visita. Los enlaces anteriores dejan de
    servir: no hay usuarios.
11. **Textos que dicen lo que pasa:** «Compartir mi Perfil» y el encabezado de `/p` ya no hablan de un «CV verificado».
    Configuración pierde «Visibilidad Pública en Internet».
12. **Los enlaces internos al perfil de un estudiante** (su nombre en una publicación del muro) usan el enlace firmado,
    y solo salen si compartió su perfil. Hoy llevan a «Acceso Restringido».
12b. **La empresa de cada experiencia en `/p`** muestra su nombre comercial, o «Usuario no disponible» si ya no se
    muestra; hoy dice «Empresa externa» (HZ-107, encontrado al trabajarlo).

### Los dos perfiles (DEC-072)

13. **`/p` y todo el perfil público de la empresa llevan `noindex`.** La portada, no.

## User Stories

- Como **estudiante**, quiero compartir mi perfil sin exponer mi matrícula, y decidir si también comparto mi CV.
- Como **estudiante**, quiero aparecer en Internet solo si yo lo activé.
- Como **escuela**, quiero que solo las empresas aprobadas se presenten como verificadas por la UT.
- Como **empresa en revisión**, quiero ver cómo quedará mi perfil antes de que lo aprueben.

## Core Features

1. **`src/lib/perfilPublico/enlace.ts`:**
   - `enlacePerfilPublico(id)` firma el id con HMAC-SHA256 y `ENCRYPTION_KEY`;
   - `leerEnlacePerfilPublico(enlace)` lo comprueba.

   Reemplaza `src/lib/utils/encryption.ts`.
2. **`/p/[id]`:**
   - lee el enlace firmado;
   - quita la matrícula y el CV incrustado;
   - muestra «Ver mi CV» con «Compartir mi CV»;
   - lleva `noindex`.
3. **`/api/cv/publico/[enlace]`:** entrega el CV con el permiso del punto 9.
4. **«Compartir mi Perfil»:**
   - el interruptor «Compartir mi CV»;
   - el enlace firmado;
   - los textos.

   `updateOpcionesCompartir` acepta solo esos interruptores; hoy guarda cualquier campo que le manden.
5. **Perfil de la empresa:**
   - la página «no disponible» y la vista previa;
   - la insignia y las publicaciones con el estado real;
   - sin escribir en la base;
   - experiencias según la sesión;
   - testimonios con el interruptor;
   - `noindex`.
6. **`aprobarEmpresa`** crea el perfil de comunidad de la empresa si no lo tiene.
7. **Interruptor `testimonios`:** apagado si la variable no existe.
8. **Configuración:** sin «Visibilidad Pública en Internet».
9. **Migración `kan39_perfil_publico`:**
   - agrega `Estudiante.compartir_cv` (apagado);
   - crea el perfil de comunidad de las empresas aprobadas que no lo tienen.

## Out of scope

- **La portada y Acerca de (HZ-82):** las cifras fijas se quitan después (PM, 2026-11-19).
- **Los enlaces internos a empresas no aprobadas** (muro y tarjetas de logro, pendiente de DEC-027). Ya se cumple
  desde KAN-45: esas tarjetas muestran «Usuario no disponible», sin enlace.
- **Que `decodeId` deje de aceptar números** (HZ-49 queda mitigado).
- **Quitar la columna `PerfilComunidad.mostrarEnInternet`:** queda sin uso.
- **El enlace del aviso de solicitud de seguimiento** (`/p/<id de perfil>`, comunidad): se registra como hallazgo.

## Success Metrics

- Sin sesión, solo se ve el perfil de una empresa aprobada y activa; las demás dicen «Esta empresa no está disponible
  por ahora».
- Abrir el perfil de una empresa no crea registros.
- `/p` no muestra la matrícula. El CV solo se abre con «Compartir mi CV», y un enlace alterado no abre otro perfil.
- Pruebas con el ID de cada regla; lint y build sin errores nuevos.
