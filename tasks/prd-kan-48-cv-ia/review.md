# Revisión · KAN-48 · Corregir el CV con IA para poder encenderlo

**Rama:** `feat/kan-48-cv-ia` contra `develop`

**Commits revisados:**
- `c45be27` feat(cv-ia): límite de uso, solo estudiantes e importar sin perder datos
- `e56da1f` docs(spec): registra KAN-48 con su PRD y el límite del CV con IA

**Después de la revisión:** un commit de código y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES.
- El problema de severidad alta y el de severidad media se corrigieron.
- De los de severidad baja, se corrigieron casi todos; los que quedan están anotados abajo.
- Las dudas se dejaron para el PM.

## Resumen de la revisión

La revisión confirmó que:

- **El bloqueo de la reserva** (`SELECT … FOR UPDATE` sobre el usuario, en READ COMMITTED) es correcto.
- **Los periodos de Chetumal** son correctos en los bordes del día y del mes, también de diciembre a enero.
- **El rol** se revisa en los tres `POST` y en los dos `GET`.
- **Ninguna llamada a MiniMax** ocurre sin reserva.
- **Los registros del servidor** ya no guardan la respuesta de la IA ni el cuerpo de los errores.

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Alta | **Análisis que se cobran y no cuentan, y costo sin tope.** El texto del PDF iba completo dos veces (validación y extracción). Si la primera llamada respondía y la segunda se pasaba de tiempo, el uso se borraba: un PDF enorme se podía repetir gratis. Una respuesta 200 vacía también se liberaba. | **Una sola llamada**, que revisa si es un CV (`esCV`) y extrae los datos: la mitad del costo. Un PDF de más de 40,000 caracteres (unas 15 páginas) se rechaza antes de reservar. `ErrorProveedorIa.respondio` distingue: si MiniMax contestó, aunque sea vacío, el uso cuenta y se guardan los tokens; solo se libera si no contestó. Pruebas: respuesta vacía, `null`, arreglo y texto ilegible cuentan; sin respuesta, no; el PDF largo no llega a MiniMax. |
| 2 | Media | **Límites del servidor que la vista previa no conocía.** El puesto aceptaba 200 caracteres, pero la columna es `VarChar(140)`: daba un 500. Con 55 habilidades salía un 400 sin decir qué revisar, con el análisis ya gastado. | `src/lib/ia/datosCv.ts` reúne los límites (`LIMITES_IMPORTAR`, el puesto en 140). `cv-upload` acomoda lo que devuelve la IA a esos límites. El importador pone `maxLength` y topes al agregar, y el servidor responde qué revisar, por ejemplo «Revisa las experiencias (1): máximo 140 caracteres.». |
| 3 | Baja | **Documentos viejos.** README y `08-transversal.md` decían que el límite de pago comentado de `importar-ia` dependía de `INTERRUPTOR_SUSCRIPCIONES`. `.claude/commands` y la plantilla nombraban `cv-optimize`. | Corregidos. El interruptor de suscripciones hoy no controla nada: queda como duda para el PM. |
| 4 | Baja | **Sin `maxDuration`:** dos llamadas de hasta 60 s cada una podían pasar el tope de Vercel y dejar el uso reservado. | Una sola llamada con espera máxima de 50 s, y `maxDuration = 60` en `cv-upload` y `cv-assistant`, que cabe en cualquier plan de Vercel. Si Vercel corta la función, el uso queda contado: es el lado seguro para el costo. |
| 5 | Baja | **Importar borraba más de lo que decía el aviso.** Las publicaciones del muro de las experiencias borradas quedaban huérfanas. Las experiencias en revisión con una empresa no se mencionaban. | Las declaradas se borran con sus publicaciones, como `eliminarExperienciaAction`. El aviso ya dice que no se tocan las que una empresa está revisando. Se queda como duda para el PM: borrar las declaradas con evidencia, ligadas a una empresa de Joby o de tipo estadía. Prueba de integración. |
| 6 | Baja | **Detalles de pantalla.** La X y «Atrás (Cargar otro)» tiraban un análisis ya contado sin preguntar. Los mensajes de límite y de error se reenviaban a la IA. | La vista previa pide confirmar: «Vas a descartar este análisis. Ya contó…». El saludo, el límite y los errores se marcan `soloLocal` y no se mandan. **Se queda:** el uso del asistente se refresca al abrirlo y al mandar, no a medianoche. |
| 7 | Baja | **No se revisaba la forma de lo que devolvía la IA.** Un `null` tronaba el modal y un arreglo dejaba la vista previa vacía. | `normalizarDatosCv` acomoda cualquier respuesta. Si no queda nada, responde 422 y cuenta. |
| 8 | Baja | **Fechas que se perdían sin aviso** (venía de antes). El prompt pedía «Enero 2020» y el servidor guardaba «hoy». | El prompt pide AAAA-MM-DD. «2020» y «2020-03» se completan; lo demás queda vacío para que el estudiante lo llene. `importar-ia` exige AAAA-MM-DD. |
| 9 | Baja | **Reglas y pruebas.** `estudianteIa` comparaba `estadoCuenta` directo. La integración no probaba lo que prometía. La validación con `maxTokens: 100` podía no alcanzar a responder. | `cuentaUtilizable` de `@/lib/auth/estadoCuenta`. La integración prueba también una experiencia en revisión y la publicación borrada. La validación ya no existe por separado (problema 1). |

## Dudas de la revisión para el PM

1. **Qué cuenta:** que un análisis cuente en cuanto MiniMax responde, aunque la respuesta venga vacía, es el lado seguro
   para el costo; el estudiante lo ve en el mensaje. ¿Se queda así?
2. **Tamaño máximo del CV:** 40,000 caracteres, unas 15 páginas. ¿Está bien?
3. **Experiencias declaradas especiales:** al importar, ¿se borran también las que tienen evidencia, las ligadas a una
   empresa de Joby o las de tipo estadía? Hoy se borran, porque son «las que declaraste».
4. **`INTERRUPTOR_SUSCRIPCIONES`** ya no controla nada. ¿Se quita, o se deja por si vuelven las suscripciones?
5. **`GEMINI_API_KEY` de respaldo:** se manda a MiniMax si falta `MINIMAX_API_KEY`, como dice `.env.example`. ¿Se quita
   antes de encender la función?

## Verificación

- `npx vitest run`: 3,026 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 142 en verde. Entre ellas:
  - 8 análisis en paralelo dejan pasar exactamente 3;
  - lo del mes anterior no cuenta, liberar devuelve el uso y el asistente se cuenta aparte;
  - importar sin biografía ni habilidades las conserva, reemplaza las declaradas con su publicación y no toca las
    acreditadas ni las que están en revisión;
  - una empresa recibe 403.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 431 problemas, 13 menos que en `develop`.
- `npm run build`: compila.
- **En Chrome**, con el build de producción, una base temporal y un MiniMax falso local:
  - el importador mostró el aviso nuevo y «Te quedan 3 de 3 análisis este mes»;
  - con una imagen de CV, la vista previa repitió el aviso y el botón dijo «Reemplazar mi perfil con estos datos»;
  - al guardar sin biografía ni habilidades, la base conservó las dos, reemplazó los idiomas y agregó la experiencia y
    el estudio;
  - quedó un solo uso con los tokens de la llamada;
  - al tope, el importador lo dijo en rojo y no dejó subir, y el servidor respondió 429 sin llamar a MiniMax;
  - el asistente mostró «Te quedan 4 de 4 mensajes hoy», contestó y bajó a 3. Al tope, contestó con la renovación y
    desactivó la caja;
  - **después de la revisión:**
    - el análisis fue una sola llamada;
    - cerrar o «Atrás» en la vista previa pidieron confirmar;
    - «Descartar» volvió a la carga con «Te quedan 1 de 3».
