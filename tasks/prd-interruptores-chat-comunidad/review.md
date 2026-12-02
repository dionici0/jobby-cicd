# Revisión · Interruptores del chat y de la comunidad (ticket 30)

**Rama:** `feat/interruptores-chat-comunidad` contra `develop`

**Commits revisados:**
- `4754207` feat(interruptores): apaga el chat y la comunidad hasta definirlos
- `eb62f77` docs(spec): registra el ticket 30

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES. No hubo nada de severidad alta. Los dos problemas medios se
corrigieron, y de los bajos, todos menos uno.

## Resumen de la revisión

- Cada acción exportada de `src/actions/chat/*`, `src/actions/comunidad/*` y `experiencias/publicacion.ts` revisa su
  interruptor en la primera línea y devuelve una forma compatible con quien la llama.
- Todo lo que crea publicaciones, comentarios, reacciones, seguimientos, conexiones, conversaciones, mensajes,
  invitaciones o documentos está detrás de una guarda. El único correo del chat sale de `enviarMensajeAction`.
- **Siguen sin cambios:**
  - las experiencias;
  - importar con IA;
  - aprobar empresas;
  - las bajas;
  - la tarea diaria;
  - la moderación del admin.
- Cada componente que recibe `funciones` la recibe con el valor real.
- La bandeja, el conteo de no leídas, el historial y `leerNotificaciones` usan el mismo filtro.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | El correo «¡Plaza confirmada!» llevaba a `/empresa/mensajes`, que con el chat apagado no existe. | Va a `/empresa/vacantes` con el chat apagado. Ese código ya no se llama desde que se quitaron las plazas (HZ-110), pero quedó corregido. |
| 2 | Media | Con la comunidad apagada, el estudiante no podía retirar una estadía ya compartida, que sigue visible en el perfil público de la empresa. | `retirarTarjetaLogroAction` queda sin guarda, como las demás formas de quitar lo ya publicado, y «Retirar del Muro» aparece siempre que la estadía esté compartida. Prueba. |
| 3 | Baja | `/notificaciones` mostraba los filtros de la comunidad, que siempre salían vacíos. | Con la comunidad apagada solo queda «Todas». |
| 4 | Baja | «Marcar todas como leídas» marcaba también los avisos ocultos. | No toca los ocultos: al encender la comunidad vuelven como estaban. |
| 5 | Baja | «Mis postulaciones» sigue leyendo la tabla de invitaciones con el chat apagado. | **Se queda:** la consulta es compartida con `GET /api/v1/postulaciones`, solo se deja de anunciar la invitación. Por eso HZ-22 queda resuelto en parte. |
| 6 | Baja | Ninguna prueba recorría los flujos que deben seguir con los dos apagados. Una prueba prometía tres barras y probaba una. Varias pruebas limpiaban las variables al final del cuerpo. | La integración ahora importa un CV con los dos apagados, contra PostgreSQL. La prueba sin prop revisa las tres barras. Las variables se limpian en `afterEach`. |
| 7 | Baja | `invalidarCacheSolicitudes` no tenía guarda. `ExpedienteDecisionBar` traía «Invitar a Conversar» encendido por defecto. La techspec nombraba mal una acción. | Corregidos. |

## Dudas de la revisión para el PM

1. **Reportar una empresa:** con la comunidad apagada desaparece «Reportar» del perfil de la empresa, que incluye el
   motivo «Fraude o cobro». ¿Debe seguir aunque la comunidad esté apagada? Hoy queda el Centro de ayuda.
2. **Experiencias compartidas:** la sección «Experiencias y Prácticas Compartidas» del perfil de la empresa sigue
   visible, porque son experiencias, y el estudiante puede retirarlas. ¿Se queda así?
3. **Chat entre estudiantes:** con el chat encendido y la comunidad apagada, las conversaciones que se abrieron desde
   una conexión siguen y se puede escribir en ellas. ¿Se deja así?

## Verificación

- `npx vitest run`: 3,105 pruebas en verde.
- `npm run test:integracion`: 142 en verde. Una corrida falló una vez sin que se viera cuál prueba; al repetirla
  pasaron todas.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 431 problemas, como en `develop`.
- `npm run build`: compila.
- **En Chrome**, con el build de producción, una base temporal y las variables sin poner:
  - el estudiante no vio «Comunidad», «Mensajes» ni el chat flotante;
  - la campana mostró solo el aviso general;
  - `/comunidad` mostró «no encontrado»;
  - la empresa no vio «Comunidad» ni «Mensajes»;
  - con `INTERRUPTOR_CHAT=true` e `INTERRUPTOR_COMUNIDAD=true` volvieron los menús, `/comunidad` y el chat en tiempo
    real.
- **Detalle visto en Chrome, sin corregir:** la pestaña de `/comunidad` apagada sigue titulada «Comunidad
  Profesional», porque el título viene del `metadata` de la página. El contenido sí es «no encontrado». El código de
  respuesta es 200 y no 404, porque el panel ya empezó a mandarse por partes, como pasa hoy con el reloj.
