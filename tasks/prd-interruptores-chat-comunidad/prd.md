# PRD · Interruptores del chat y de la comunidad

## Overview

El chat (mensajes entre empresa y estudiante) y la comunidad (muro, comentarios, seguimientos, conexiones y grupos por
carrera) están visibles en Joby, pero sus reglas no están definidas. DEC-058 los dejó «como están, se definen después»
y P-GEN-05 sigue abierta. Además tienen defectos conocidos:

- **Chat:**
  - un documento cuyo permiso el estudiante revocó sigue llegando a la otra parte (HZ-74);
  - cada mensaje no leído manda un correo sin límite (HZ-70, RN-NOT-11). Con el plan gratis de Resend (100 al día)
    compite con los códigos de registro;
  - el tiempo real no funciona entre instancias de Vercel (HZ-24);
  - hay detalles menores (HZ-80).
- **Comunidad:**
  - se puede publicar en el muro una experiencia sin confirmar (HZ-108);
  - avisos con enlaces rotos (HZ-106) y controles que no hacen lo que dicen (HZ-69, HZ-109).
- **Ambos:** el panel del estudiante consulta el chat y crea el perfil de comunidad en cada carga, así que si fallan,
  cae todo el panel (HZ-22).

**Decisión del PM (2026-11-24):** un interruptor para cada uno, como los del reloj y los testimonios (RN-GEN-01,
DEC-058), apagados en producción hasta que se definan. Es la opción A de P-GEN-05, la que ya recomendaba la spec.

## Objectives

- **Dos interruptores nuevos en `src/lib/interruptores.ts`:** `chat` (`INTERRUPTOR_CHAT`) y `comunidad`
  (`INTERRUPTOR_COMUNIDAD`).
- **Vienen apagados**, como los testimonios (DEC-085): si la variable no existe o está vacía, la función queda apagada.
  Se encienden con cualquier valor que no sea de apagado (por ejemplo, `true`).
  - **Propuesta del implementador:** así quedan apagados en producción sin depender de que alguien ponga la variable
    en Vercel.
- **Apagado, como en RN-GEN-01:**
  - sus menús, botones y enlaces no aparecen;
  - sus páginas responden «no encontrado»;
  - sus acciones y APIs se niegan sin tocar la base;
  - no salen sus correos ni sus avisos.
- **Lo demás sigue funcionando sin ellos:**
  - el panel del estudiante y el de la empresa ya no consultan el chat ni crean el perfil de comunidad al cargar
    (HZ-22);
  - las experiencias, importar el CV con IA, los perfiles públicos y la moderación de testimonios siguen igual.
- **El código y los datos se conservan:** al encenderlos, todo vuelve como estaba.

### Piezas compartidas (propuestas del implementador)

- **Abrir un chat desde una conexión** de la comunidad pide los dos interruptores.
- **Reportar:** un testimonio depende de su interruptor; cualquier otra cosa (publicaciones, comentarios, perfiles), del
  de la comunidad. Se revisa antes de tocar la base.
- **La moderación del admin** de lo ya reportado sigue igual, como con los testimonios. Quitar una publicación ya hecha
  también.
- **Los avisos de la comunidad ya guardados** no se muestran ni se cuentan en la campana mientras esté apagada:
  llevarían a páginas que responden «no encontrado». Al encenderla vuelven.
- **App:** con la comunidad apagada, el inicio de sesión lleva al perfil en lugar del muro.
- **Pruebas:** la configuración de Vitest enciende los dos, así las pruebas que ya existen prueban la función como es.
  Las pruebas nuevas los apagan.

## Out of scope

- Definir las reglas del chat y de la comunidad (P-GEN-05, DEC-058) y corregir sus defectos (HZ-74, HZ-70, HZ-24,
  HZ-80, HZ-108, HZ-106, HZ-69, HZ-109): se hace al encenderlos.
- Las experiencias e insignias (DEC-058): siguen visibles. Solo se oculta «Presumir en Muro», porque publica en la
  comunidad.
- La app móvil (KAN-49, en pausa): sus rutas de chat y comunidad se niegan igual que las de la web.

## Success Metrics

- Sin variables, en producción no aparece «Mensajes», el chat flotante, «Invitar a Conversar» ni «Comunidad», y sus
  direcciones responden «no encontrado».
- Una acción o API del chat o de la comunidad responde «Esta función no está disponible.» sin consultar la base.
- El panel del estudiante carga sin tocar las tablas del chat ni de la comunidad.
- Con `INTERRUPTOR_CHAT=true` e `INTERRUPTOR_COMUNIDAD=true`, todo funciona como hoy.
