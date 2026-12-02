# Techspec · KAN-48 · Corregir el CV con IA para poder encenderlo

Ver el [PRD](prd.md). Respuestas del PM del 2026-11-23. Sin cambios en la base: `AIUsageLog` ya tiene `action`,
`tokensInput`, `tokensOutput` y el índice `(usuarioId, createdAt)`.

## Cliente de MiniMax (`src/lib/ia/minimax.ts`)

- `llamarMiniMax({ mensajes, temperatura, maxTokens })` devuelve `{ texto, tokensEntrada, tokensSalida }`.
  - Hace `POST` a `MINIMAX_API_URL`, o a `https://api.minimax.io/v1/chat/completions` si no se define. La dirección
    configurable sirve para probar con un MiniMax falso.
  - La clave es `MINIMAX_API_KEY` o, si falta, `GEMINI_API_KEY`, como hoy (`.env.example`). Sin ninguna lanza
    `ErrorProveedorIa` sin llamar.
  - Modelo `MiniMax-M3`. Espera máxima de 50 segundos: las rutas declaran `maxDuration = 60`, que cabe en cualquier
    plan de Vercel (revisión).
  - Los tokens salen de `usage.prompt_tokens` y `usage.completion_tokens`, o 0 si MiniMax no los manda.
  - Cualquier falla (red, tiempo agotado, estado no 2xx, respuesta sin texto) lanza `ErrorProveedorIa`. Su mensaje
    trae el estado y no el cuerpo, que podría repetir el CV.
  - `respondio` es `true` si MiniMax contestó 2xx, aunque sea vacío o sin JSON: esa llamada ya se cobró y cuenta
    (revisión).

## Datos del CV (`src/lib/ia/datosCv.ts`, revisión)

- Sin dependencias de servidor; lo usan `cv-upload`, el importador y `importar-ia`.
- `LIMITES_IMPORTAR` reúne los límites. El puesto mide 140 caracteres, como `ExperienciaEstudiante.puestoFuncion`.
- **`normalizarDatosCv`** acomoda cualquier respuesta (`null`, un arreglo, campos de más) a la forma esperada:
  - recorta a los límites;
  - quita repetidos y vacíos;
  - pasa las fechas a AAAA-MM-DD. «2020» y «2020-03» se completan; lo demás queda vacío.
- `cvSinDatos` dice si no quedó nada.
- `limpiarRespuestaJson(texto)`: quita `<think>…</think>`, los bloques de código y lo que rodea al JSON (lo que hacían
  las rutas).

## Límite de uso (`src/lib/ia/usoIa.ts`)

- `LIMITES_IA`:
  - `CV_PDF_PARSE` (analizar un CV): 3 por mes;
  - `CV_ASSISTANT`: 4 por día.
  - Son los nombres de `action` que ya usaba `AIUsageLog`.
- **`periodoDeUso(periodo, ahora)`** usa la zona de Chetumal (DEC-061) y devuelve `{ desde, renuevaEl }`:
  - **día:** desde el inicio del día, y se renueva mañana;
  - **mes:** desde el día 1, y se renueva el día 1 del mes siguiente.
- **`reservarUsoIa(usuarioId, accion)`** corre en una transacción:
  1. bloquea la fila del usuario (`SELECT … FOR UPDATE`), así dos peticiones a la vez no pasan el límite;
  2. cuenta los usos del periodo;
  3. si quedan, crea la fila de `AIUsageLog` antes de llamar a la IA y devuelve `{ ok: true, id, restantes }`; si no,
     `{ ok: false, renuevaEl }`.
- **Después de llamar:**
  - `registrarTokensUsoIa(id, tokens)` guarda los tokens;
  - `liberarUsoIa(id)` borra la fila si MiniMax falló, porque no cuenta.
- `consultarUsoIa(usuarioId, accion)` devuelve `{ limite, usados, restantes, renuevaEl }` para mostrarlo en pantalla.
- **Mensajes:**
  - `mensajeLimiteIa`:
    - «Ya usaste tus 3 análisis de CV con IA de este mes. Se renuevan el 1 de diciembre.»
    - «Ya usaste tus 4 mensajes con el asistente de hoy. Se renuevan mañana.»
  - `textoUsoIa`:
    - «Te quedan 2 de 3 análisis este mes.»
    - «Te quedan 3 de 4 mensajes hoy.»

## Solo estudiantes (`src/lib/ia/estudianteIa.ts`)

- `estudianteParaIa()` devuelve `{ usuarioId, estudianteId }`, o la respuesta de error:
  - sin sesión, 401 «No autorizado», como hoy;
  - quien no sea `ESTUDIANTE` con `estadoCuenta` `ACTIVA` y su registro de estudiante, 403 «Solo los estudiantes pueden
    usar el CV con IA.».
- Va después del interruptor, que sigue respondiendo 404 sin tocar nada (RN-GEN-02).

## Rutas

### `cv-upload`

- **`GET`:** el uso de `CV_PDF_PARSE`.
- **`POST`, en este orden:**
  1. el interruptor;
  2. el rol;
  3. el archivo (tipo y 3 MB);
  4. el texto del PDF. Se quitan las marcas «-- 1 of 2 --» de pdf-parse. Sin texto (escaneado), responde 400 «No
     pudimos leer texto en tu PDF. Si es escaneado, súbelo como imagen.». Con más de 40,000 caracteres, responde 400
     `CV_MUY_LARGO` (revisión). Ninguno de los dos gasta un uso.
- **Después, la reserva:**
  - al límite, 429 `{ error: "LIMITE_IA", message, renuevaEl }`;
  - si hay uso, **una sola llamada** que revisa si es un CV (`esCV` en el esquema) y extrae los datos. Antes eran dos,
    con el documento completo en cada una (revisión).
- **Resultados:**
  - si MiniMax no responde, se libera el uso y responde 502 «El servicio de IA no respondió. Inténtalo más tarde;
    este intento no cuenta.»;
  - en cuanto responde, el uso cuenta y se guardan sus tokens:
    - «no es un CV» responde 400;
    - una respuesta vacía, ilegible o sin datos responde 422;
    - lo demás pasa por `normalizarDatosCv`.
- **Respuesta exitosa:** `{ success, data, usosRestantes }`.
- Ya no se escribe la respuesta cruda de la IA en el registro.

### `cv-assistant`

- **`GET`:** el uso de `CV_ASSISTANT`.
- **`POST`:**
  1. el interruptor y el rol;
  2. valida `messages`. Cada mensaje se recorta a 2,000 caracteres, y la sección del perfil a 20,000 al convertirla a
     JSON, para acotar el costo;
  3. el texto sin sentido se contesta sin IA ni uso, como hoy;
  4. reserva y llama a la IA.
- **Resultados:**
  - al límite, 429;
  - si MiniMax no responde, se libera el uso y responde 502;
  - si responde vacío, cuenta y contesta «No pude generar una respuesta. Intenta preguntarlo de otra forma.» (revisión);
  - si la IA no devuelve JSON, su texto se usa como mensaje, como hoy, sin escribirlo en el registro.
- **Respuesta exitosa:** `{ success, data, usosRestantes }`.
- Ya no se devuelve `error.message` al navegador.

### `perfil/importar-ia`

- El interruptor y el rol. Ya no registra un uso en `AIUsageLog`: guardar no llama a la IA.
- **Esquema con límites** (`LIMITES_IMPORTAR`; el puesto, hasta 140 caracteres). Las fechas deben ser AAAA-MM-DD y el
  error dice qué revisar, por ejemplo «Revisa las experiencias (2): falta el puesto.» (revisión). Antes de la revisión
  eran estos:
  - el resumen, hasta 2,000 caracteres;
  - hasta 50 habilidades y 20 idiomas, de 100 caracteres cada uno;
  - hasta 30 experiencias:
    - la empresa y el puesto, hasta 200 caracteres;
    - hasta 20 logros, de 1,000 caracteres cada uno;
  - hasta 30 estudios, con el título y la institución de hasta 200 caracteres y el año entre 1950 y 2100.
  - Los textos se recortan y se quitan las habilidades e idiomas vacíos.
- **Reemplaza por sección**, y una sección vacía conserva lo que había:
  - la biografía, si el resumen trae texto (respuesta del PM);
  - las habilidades e idiomas, si traen al menos uno (habilidades: respuesta del PM; idiomas: propuesta);
  - las experiencias declaradas (`DECLARADA`, sin `postulacionId`), si llega al menos una (propuesta). Se borran con
    sus publicaciones del muro (revisión). Las acreditadas, las que una empresa está revisando y las ligadas a una
    vacante nunca se tocan, como hoy;
  - la educación, si llega al menos un estudio (propuesta).
- La respuesta dice qué se conservó.

### `cv-optimize`

Se borra.

## Pantallas

- **`ImportarCVModal`:**
  - **Al abrir:** pide el uso con `GET /api/cv-upload` y muestra «Te quedan N de 3 análisis este mes». En 0, muestra el
    mensaje de renovación y no deja subir.
  - **Aviso nuevo:** «Al confirmar se reemplazan tu biografía, habilidades, idiomas, educación y las experiencias que
    declaraste. No se tocan las experiencias acreditadas ni las ligadas a una vacante. Si una sección queda vacía, se
    conserva lo que ya tienes.»
  - **Vista previa:** repite el aviso. El botón dice «Reemplazar mi perfil con estos datos».
  - El resumen vacío ya no impide guardar: se conserva la biografía.
  - **Límites** (revisión):
    - los campos tienen el `maxLength` de `LIMITES_IMPORTAR`;
    - agregar se detiene en el tope;
    - lo que devuelve el servidor se vuelve a pasar por `normalizarDatosCv`.
  - **Confirmar al descartar** (revisión): en la vista previa, la X y «Atrás (Cargar otro)» piden confirmarlo, porque el
    análisis ya contó.
  - El 429 y el 502 muestran el mensaje del servidor.
- **`MagicCVBuilder` y `AssistantDrawer`:**
  - **Al abrir el asistente:** pide el uso con `GET /api/cv-assistant` y lo muestra bajo la caja de texto.
  - **Después de cada respuesta:** actualiza el uso.
  - **Al límite:** el mensaje del servidor aparece como respuesta del asistente y la caja se desactiva.
  - **No se reenvían a la IA** (revisión): el saludo, el mensaje del límite y los de error se marcan `soloLocal`.

## Spec y configuración

- **RN-GEN-02:**
  - el límite decidido;
  - solo estudiantes;
  - sin `cv-optimize`.
- **DEC-060:** precisión con las respuestas del PM.
- **HZ-77:** resuelto, menos el aviso de privacidad, que sigue pendiente.
- **Tickets:**
  - la fila 23 y sus detalles;
  - en el 28, `INTERRUPTOR_CV_IA=apagado` mientras no se decida el aviso de privacidad.
- `.env.example` y README: `MINIMAX_API_URL` y sin `cv-optimize`. Las reglas que nombran `cv-optimize`.

## Pruebas

- **Unitarias:**
  - cliente de MiniMax: petición, clave de respaldo, sin clave, error sin cuerpo, tiempo agotado, tokens y limpieza del
    JSON;
  - periodos de Chetumal en el borde del día y del mes, y los mensajes;
  - cada ruta con mocks:
    - interruptor y rol;
    - límite (429 sin llamar a MiniMax);
    - liberar si MiniMax falla;
    - «no es CV» cuenta;
    - PDF sin texto no cuenta;
    - tokens guardados;
    - importar conserva las secciones vacías y valida los tamaños.
- **Integración (PostgreSQL):**
  - 8 reservas en paralelo dejan pasar exactamente 3;
  - los usos del mes anterior no cuentan;
  - liberar devuelve el uso;
  - las dos acciones se cuentan por separado;
  - importar sin biografía ni habilidades las conserva, reemplaza las experiencias declaradas y no toca una ligada a
    una postulación.
