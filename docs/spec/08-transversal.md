# 08 · Transversal: zona horaria y funciones extra

Reglas que cruzan todos los dominios (zona horaria) y el estado de las funciones fuera del núcleo
(registro → la escuela verifica empresas → la empresa publica → el estudiante postula → la empresa
decide).

## Resumen

- **Zona horaria (DEC-061):** todo se calcula en hora de Chetumal (`America/Cancun`) y la fecha límite
  incluye el día completo. Desde KAN-27 el código lo cumple con un solo módulo de fechas (RN-GEN-04).
- **Funciones extra (DEC-058):** el reloj, las suscripciones y el CV con IA tienen un interruptor
  (variable de entorno) que viene encendido; los testimonios tienen uno que viene apagado (DEC-085); las
  demás no tienen (RN-GEN-01, RN-GEN-02).

| Estado | Funciones |
|---|---|
| Activas en el MVP | Perfil público `/p` (DEC-059), generador de CV sin IA, app móvil con `/api/v1`, pantalla TV, CV con IA (entre lo último, DEC-060) |
| Se congelan con interruptor | Reloj, suscripciones; testimonios, apagados por defecto (DEC-085) |
| Se quedan como están; se definen después | Comunidad, chat, experiencias e insignias, recomendaciones de vacantes |

## 1. Zona horaria — cómo funciona hoy

Verificado el 2026-11-03 (KAN-27).

- Un solo módulo de fechas, `src/lib/fechasChetumal.ts`, en `America/Cancun`: fecha de hoy y de mañana
  en Chetumal, fin del día de una fecha, la regla de la fecha límite y el formato. Sirve igual en el
  servidor y en el navegador; el resultado no depende de `TZ`.
- **Fecha de calendario e instante.** La fecha límite y el inicio y fin de experiencias y proyectos son
  fechas de calendario: se guardan a las 00:00Z (o 12:00Z en `perfil/*`) y se leen y muestran con su
  fecha UTC, sin pasar por Chetumal. Las filas anteriores con 05:00Z se leen igual. Los instantes
  (`createdAt`, envío de mensajes, reservas, eliminación de cuenta) se muestran en hora de Chetumal.
- El catálogo, el inicio, `GET /api/vacantes`, el perfil público, la pantalla TV, los indicadores, el
  botón "Postular", la intención de postular, la acción de postular, el vencimiento al abrir
  `/empresa/vacantes` y la tarea diaria deciden con la misma regla (RN-VAC-04).
- Pantallas y correos formatean con `formatearInstante` o `formatearFechaGuardada` (es-MX, 24 horas).
- **Decidido (DEC-061, convención):** los plazos en días (DEC-006, DEC-010, DEC-021, DEC-026, DEC-031)
  se cuentan en fechas de Chetumal y se cumplen en la primera corrida diaria cuya fecha sea igual o
  posterior a la de inicio más N días; hasta esa corrida siguen valiendo la reactivación y el
  levantamiento de la suspensión.

## 2. Funciones extra — cómo están hoy

Tamaños aproximados en líneas de código. Los interruptores están en RN-GEN-01 y RN-GEN-02 (§3).

### 2.1 Activas en el MVP

| Función | Qué es y cómo se llega | Costo externo | Defectos |
|---|---|---|---|
| **Perfil público `/p`** | Perfil por enlace firmado y QR; tarjeta "Compartir mi Perfil" en `/perfil`. Apagado por defecto (`Estudiante.perfil_publico`); el CV, con su propio interruptor (`compartir_cv`). ~1,000 líneas | Ninguno (QR en el servidor) | Corregidos en KAN-39 (HZ-75, HZ-76, HZ-107) y KAN-45 (HZ-41). No hay que quitar `/api/qr`, que usan las vacantes |
| **Generador de CV** ("Magic Resume", sin IA) | Arma un PDF desde el perfil; botones en "Mi Perfil" > Currículum. ~3,600 líneas | Ninguno | Guarda cualquier archivo como CV (HZ-81, resuelto); desde el 2026-11-30 lee las experiencias de «Mi Perfil» (HZ-124) |
| **CV con IA** | Importar CV, asistente y "optimizar" con MiniMax (`MiniMax-M3`). Se apaga con `INTERRUPTOR_CV_IA` (RN-GEN-02). ~1,900 líneas | 2 llamadas por CV subido, 1 por mensaje; sin límite | HZ-77 |
| **App móvil y `/api/v1`** | App Android (Capacitor) con comunidad, chat, perfil y ajustes; API para clientes nativos. Solo por dirección directa. ~3,400 líneas + `android/` | Correo de Joby (OTP, recuperación) | HZ-25 |
| **Pantalla TV** | `/tv`: carrusel público de vacantes con QR, sin enlace en menús. Se apaga con `INTERRUPTOR_TV`, que viene encendido (DEC-087). ~400 líneas | Ninguno | Las cifras de la portada (HZ-82) se resolvieron en DEC-086. La copia de prueba `/test-slide` se retiró (HZ-17) |

### 2.2 Se congelan con interruptor

| Función | Qué es | Defectos |
|---|---|---|
| **Reloj** | Vincular un reloj con un código de 6 dígitos (Configuración > "Reloj Inteligente", `/reloj`, `/api/smartwatch/*`). Se congela con `INTERRUPTOR_RELOJ` apagado. ~430 líneas, modelo `DeviceLinkCode` | No funciona y sus APIs públicas permiten probar códigos (HZ-78) |
| **Suscripciones** | Plan gratis o premium para limitar la IA. `INTERRUPTOR_SUSCRIPCIONES` | Solo existe el modelo `Subscription`. Desde KAN-48 el límite de la IA es el de RN-GEN-02, sin planes, así que el interruptor hoy no controla nada |
| **Testimonios** | Reseña con estrellas y frases de catálogo en el perfil público de la empresa. `INTERRUPTOR_TESTIMONIOS`, que viene apagado (DEC-085, KAN-39). ~950 líneas | Depende de una experiencia acreditada, así que sin las acreditaciones no se puede evaluar; HZ-83 |
| **Acreditaciones e insignias** | Acreditación de estadías por la empresa, insignia con competencias y estrellas, recordatorios del estudiante y tarjeta de logro; menú «Acreditaciones» (empresa). `INTERRUPTOR_ACREDITACIONES`, que viene apagado (DEC-090). Lo que falta definir está en P-GEN-07. ~4,000 líneas. `ExperienciaEstudiante` también es la trayectoria laboral del CV, la copia al postular y la importación con IA: el modelo se queda | Nunca recibe nada (HZ-114); HZ-59, HZ-79, HZ-108. Ya no se crean ni se acreditan solas (DEC-065) |

### 2.3 Se quedan como están; se definen después

| Función | Qué es y cómo se llega | Costo externo | Acoplamiento con el núcleo | Defectos |
|---|---|---|---|---|
| **Comunidad** | Muro general, comentarios, "me gusta" y grupos por carrera, sin seguir ni conexiones (DEC-097); menú "Comunidad". ~7,500 líneas, 14 modelos | Ninguno | El panel del estudiante crea su perfil de comunidad en cada carga (HZ-22); chat, experiencias e importación con IA usan `PerfilComunidad` | Moderación (HZ-26, DEC-049), HZ-60, HZ-69 (falta «Bloquear»), HZ-106 (en parte), HZ-108. Resueltos con la comunidad apagada (2026-11-29): HZ-45, HZ-109, HZ-129, HZ-130 y HZ-131 |
| **Chat** | Mensajes empresa–estudiante con invitación ("Invitar a Conversar") y documentos con permiso; menú "Mensajes" y chat flotante. ~4,700 líneas, 6 modelos | Un correo por mensaje (HZ-70); conexión abierta en Vercel y consulta cada 20 s; se define al completar el MVP si entra en la versión final (P-GEN-05) | El panel del estudiante lo consulta en cada carga (HZ-22); seleccionar crea una invitación (HZ-23, DEC-037 la retira); borrar una vacante con chats falla | HZ-24, HZ-65, HZ-71, HZ-74, HZ-80 |
| **Recomendaciones de vacantes** | Widget «Recomendadas para ti» en `/inicio` del estudiante: hasta 4 vacantes que piden habilidades de su perfil, ordenadas por cuántas coinciden y luego por fecha, con «X de Y habilidades», cuáles tiene y cuáles le faltan (DEC-089, `src/lib/recomendacionesVacantes.ts`). ~200 líneas | Ninguno (sin IA) | Solo lee | Las vacantes de empresas no aprobadas ya no salen (HZ-29, HZ-50 resueltos) |

## 3. Reglas

### RN-GEN-01 · Cada función congelada tiene un interruptor que la oculta por completo
Decisión: 🟢 Aprobada (DEC-058; encendido por defecto, 2026-11-03; testimonios apagados por defecto, DEC-085; chat y
comunidad apagados por defecto, PM 2026-11-24; acreditaciones apagadas por defecto y sin rastro del chat, DEC-090) ·
Código: ✅ Cumple
- **Dado** una función que se congela (reloj, suscripciones) con su interruptor apagado
- **Entonces** sus menús y botones no aparecen, sus páginas responden "no encontrado" (sin su título en la pestaña,
  DEC-090) y sus acciones y APIs se niegan sin tocar la base de datos
- El código se conserva y la función se reactiva cambiando su interruptor (variable de entorno). En
  Vercel, el cambio se aplica en el siguiente despliegue.
- El interruptor viene encendido: si su variable no existe o tiene otro valor, la función sigue como
  hoy. Solo la apaga `false`, `0`, `off`, `no` o `apagado`, sin distinguir mayúsculas. Para congelar el
  reloj y las suscripciones hay que poner su variable en apagado en cada entorno (DEC-058, 2026-11-03).
- Reloj (`INTERRUPTOR_RELOJ`): sin la sección "Reloj Inteligente" de Configuración, `/reloj` responde
  "no encontrado", `vincularRelojAction` y `desvincularRelojAction` se niegan, y `/api/smartwatch/code`
  y `/api/smartwatch/poll` responden 404 sin crear ni consultar códigos.
- Cartelera (`INTERRUPTOR_TV`, DEC-087): viene encendida, como el reloj. Apagada, `/tv` responde "no encontrado" sin
  consultar la base; no tiene enlace en ningún menú.
- El reloj y la cartelera se apagan en producción, en Preview y en la demo local (DEC-088).
- Suscripciones (`INTERRUPTOR_SUSCRIPCIONES`): no tienen pantallas ni APIs. KAN-48 quitó el límite gratis o premium
  que estaba comentado en `importar-ia` (el límite de la IA es el de RN-GEN-02), así que hoy no controla nada.
- Testimonios (`INTERRUPTOR_TESTIMONIOS`, DEC-085): **viene apagado** aunque la variable no exista o esté vacía; se
  enciende con cualquier valor que no sea de apagado (por ejemplo, `true`). Apagado, el perfil público de la empresa
  no consulta ni muestra testimonios, el estudiante no ve «Evaluar Empresa», sus acciones responden «Esta función no
  está disponible.» sin consultar la base y no se pueden reportar. La moderación del admin de lo ya reportado sigue
  igual (KAN-39).
- Chat (`INTERRUPTOR_CHAT`) y comunidad (`INTERRUPTOR_COMUNIDAD`), PM 2026-11-24: **vienen apagados**, como los
  testimonios, hasta que se definan (P-GEN-05, DEC-058). Se encienden con `true`. Las acciones que ya existían se conservan.
  - **Chat apagado:**
    - no aparecen «Mensajes», el chat flotante, «Invitar a Conversar» en el expediente, el aviso de invitación en
      «Mis postulaciones» ni «Mensaje» en las conexiones;
    - `/mensajes`, `/empresa/mensajes` y `/m/chat` responden «no encontrado»;
    - sus acciones y `/api/chat/*` se niegan sin tocar la base, y no sale ningún correo de chat (RN-NOT-11);
    - el panel del estudiante ya no consulta conversaciones ni crea el perfil de comunidad al cargar (HZ-22).
  - **Comunidad apagada:**
    - no aparecen «Comunidad» (web, empresa y app) ni «Presumir en Muro»; «Retirar del Muro» sigue para lo ya compartido;
    - en los perfiles públicos no aparecen seguir, seguidores, «Reportar» ni publicaciones, y no se consultan;
    - no aparece su sección en Configuración, y sus avisos ya guardados no se muestran ni se cuentan en la campana ni en
      `/notificaciones`; «Marcar todas como leídas» no los toca;
    - `/comunidad`, `/empresa/comunidad` y `/m/comunidad` responden «no encontrado», y sus acciones se niegan sin
      tocar la base;
    - en la app, el inicio de sesión lleva al perfil en lugar del muro.
  - **Comunidad en beta (DEC-096, 2026-12-02):** para la presentación se enciende con `INTERRUPTOR_COMUNIDAD=true` en
    cada entorno, con el chat apagado. Encendida, lleva la etiqueta «Beta» en los menús de estudiante y empresa, en la
    pestaña de la app y en los muros, y «Moderación» aparece en el menú del admin. El valor por defecto sigue apagado.
    Desde DEC-097 es un solo muro general, sin seguir, solicitudes ni conexiones.
  - **Siguen igual con los dos apagados:**
    - las experiencias, importar el CV con IA y aprobar empresas, que crean el perfil de comunidad cuando lo
      necesitan;
    - la moderación del admin de lo ya reportado;
    - los cierres y bajas que tocan invitaciones o mensajes;
    - quitar una publicación ya hecha, también retirar del muro una estadía ya compartida (se ve en el perfil público
      de la empresa mientras las acreditaciones estén encendidas).
  - Abrir un chat desde una conexión pide los dos interruptores. Reportar un testimonio depende del de testimonios, y
    reportar cualquier otra cosa, del de comunidad.
  - **Textos (DEC-090):** con el chat o la comunidad apagados, el aviso de privacidad, los términos y la configuración
    de la app no los mencionan (mensajería, documentos compartidos, moderación y denuncias de la comunidad). El acceso
    y el cierre de sesión de la app usan textos que valen con o sin ellos. Desde DEC-093 siguen la misma regla los
    testimonios (con nombre y carrera, o solo la carrera si son anónimos) y el CV con IA (el proveedor, MiniMax).
- Acreditaciones e insignias (`INTERRUPTOR_ACREDITACIONES`, DEC-090): **vienen apagadas**, como los testimonios, hasta
  que se defina su flujo (P-GEN-07). Se encienden con `true`. Apagadas:
  - no aparecen «Acreditaciones» en el menú de la empresa, «Insignias y Estadías Verificadas» ni el contador
    «Insignias» en `/perfil`, la etiqueta «Declarada» en la trayectoria, ni las experiencias compartidas del perfil
    público de la empresa, que no se consultan;
  - `/empresa/experiencias` responde «no encontrado»;
  - pedir y responder la confirmación, la validación de la escuela, recordar a la empresa, otorgar la insignia y
    publicar la tarjeta de logro se niegan sin tocar la base; la lista de estadías y la bandeja de la empresa
    regresan vacías;
  - el muro no muestra las tarjetas de logro ya publicadas, y «Retirar del Muro», que vive en la sección de insignias,
    tampoco aparece: lo compartido no se ve en ningún lado;
  - el aviso de privacidad, los términos y el aviso de importar el CV con IA no mencionan acreditar competencias ni
    experiencias acreditadas;
  - siguen igual la trayectoria laboral del perfil (agregar, editar y borrar experiencias), su copia al postular y la
    importación con IA;
  - los testimonios necesitan una estadía acreditada: con las acreditaciones apagadas no se aceptan testimonios nuevos
    aunque su interruptor esté encendido.
- Resumen diario de postulaciones (`INTERRUPTOR_RESUMEN_POSTULACIONES`, KAN-43, DEC-053): no es una función extra,
  pero usa el mismo mecanismo y viene encendido. Apagado, la tarea diaria no manda el resumen a las empresas; su
  campana las sigue contando (PM, 2026-11-22).
Evidencia: `src/lib/interruptores.ts`, `src/app/(dashboard)/configuracion/page.tsx`,
`src/app/(dashboard)/reloj/page.tsx`, `src/actions/smartwatch.ts`, `src/app/api/smartwatch/*`,
testimonios: `src/actions/empresas/testimonios.ts`,
`src/actions/comunidad/moderacion.ts` (no se reportan), `src/app/perfil-publico-empresa/[id]/page.tsx` y
`src/app/(dashboard)/perfil/page.tsx`; acreditaciones: `src/actions/experiencias/*`, `SeccionExperiencias.tsx`,
`SidebarEmpresa.tsx`, `src/app/empresa/(dashboard)/experiencias/page.tsx`; textos: `src/app/aviso-de-privacidad/page.tsx`,
`src/app/terminos-y-condiciones/page.tsx`, `src/app/(mobile)/m/(protected)/configuracion/page.tsx`. Pruebas en
`interruptores.test.ts`, `navegacionInterruptores.test.tsx`, `interruptorAcreditaciones.test.ts`,
`SeccionExperiencias.test.tsx`, `(dashboard)/perfil/page.test.tsx`, `perfil-publico-empresa/[id]/page.test.tsx`,
`gestion.test.ts`, `comunidad/publicaciones.test.ts`, `textosSegunInterruptores.test.tsx` y
`(mobile)/m/(protected)/configuracion/page.test.tsx`

### RN-GEN-02 · El CV con IA se puede apagar con un interruptor
Decisión: 🟢 Aprobada (DEC-060; encendido por defecto, 2026-11-03; límite de uso, PM 2026-11-23) · Código: ✅ Cumple
(KAN-48)
Con `INTERRUPTOR_CV_IA` apagado, "Importar datos desde mi CV con IA", "Importar datos desde CV" y
"Asistente" no aparecen (en Mi Perfil y en el paso 3 del perfil), y `/api/cv-upload`,
`/api/cv-assistant` y `/api/perfil/importar-ia` responden 404 sin llamar a MiniMax ni tocar la base de datos.
"Optimizar" (`/api/cv-optimize`), que no tenía botón, se quitó (KAN-48).

**Límite de uso (KAN-48, PM 2026-11-23, provisional: «después evaluaremos»):** cada estudiante puede analizar 3 CV
por mes calendario y mandar 4 mensajes al asistente por día, en la zona de Chetumal.
- **Cuenta en cuanto MiniMax responde:** también «no es un CV», una respuesta vacía o una que no se puede leer, porque
  ya se cobró. Analizar un CV es una sola llamada.
- **No cuenta:**
  - si MiniMax no responde (red, tiempo agotado o error);
  - si el archivo no pasa las revisiones previas: tipo, tamaño, PDF ilegible, PDF sin texto, o más de 40,000
    caracteres, unas 15 páginas;
  - si el asistente contesta sin IA un texto sin sentido.
- **Al llegar al tope:** Joby no llama a la IA y el estudiante ve cuándo se renueva.
- **Antes de usarlo:** el importador y el asistente muestran cuántos quedan.
- **Atómico:** dos peticiones a la vez no pasan el límite.
- **Solo estudiantes:** las tres APIs responden 403 a quien no sea un estudiante con su cuenta activa.

**Importar** reemplaza la biografía, las habilidades, los idiomas, la educación y las experiencias declaradas, con un
aviso que lo dice todo. Una sección que llega vacía conserva lo que había, así el estudiante nunca se queda sin
biografía ni habilidades (DEC-039). Las experiencias acreditadas, las que una empresa está revisando y las ligadas a una
vacante no se tocan. Las declaradas se borran con sus publicaciones del muro, como al eliminarlas a mano. La vista previa
tiene los mismos límites que el guardado y lo que devuelve la IA se acomoda a ellos. Subir un PDF y el generador de CV ("Generar Magic
Resume con mis datos") siguen funcionando.
Si la variable no existe, queda encendido, como hoy; se apaga con los mismos valores que RN-GEN-01
(DEC-060, 2026-11-03).
Estado al lanzar: encendido si se termina de corregir a tiempo (es de lo último del MVP); si no, apagado
(DEC-060, 2026-10-28).
**Proveedor (DEC-094):** `IA_PROVEEDOR` elige quién contesta: MiniMax si no existe, Gemini de Google con `gemini`
(`GEMINI_API_KEY`, modelo `gemini-flash-latest` o el de `GEMINI_MODELO`). Las rutas llaman a `llamarIa`
(`src/lib/ia/proveedorIa.ts`) y no saben cuál contesta; los dos comparten los errores, el tiempo máximo y la limpieza
de la respuesta (`src/lib/ia/llamadaIa.ts`). Para la presentación, la versión gratuita de Gemini, solo con datos de prueba.
Evidencia: `src/lib/interruptores.ts`, `src/app/perfil/components/GestionCV.tsx`,
`src/app/perfil/components/magic-cv/MagicCVHeader.tsx`, `src/app/perfil/components/MagicCVBuilder.tsx`,
`src/app/api/{cv-upload,cv-assistant,perfil/importar-ia}/route.ts`, `src/lib/ia/{proveedorIa,llamadaIa,minimax,gemini,usoIa,estudianteIa}.ts`

### RN-GEN-03 · El perfil público nunca muestra la matrícula; el CV solo si el estudiante lo elige
Decisión: 🟢 Aprobada (DEC-059, DEC-069, DEC-072, DEC-093) · Código: ✅ Cumple (KAN-39; secciones apagadas, lote 10)
- El interruptor "Compartir mi CV" viene apagado.
- **Secciones apagadas (DEC-093, PM 2026-11-30):** las de «Secciones a compartir» (trayectoria, proyectos,
  habilidades, idiomas y educación) también vienen apagadas; el estudiante activa las que quiera mostrar. La migración
  `lote10_secciones_apagadas` solo cambia el valor por defecto: lo que cada estudiante ya eligió se queda. Al activar
  «Compartir mi Perfil», la tarjeta avisa «Ninguna sección se muestra hasta que la actives: elige solo lo que quieras
  compartir.» (provisional). Lo que la empresa recibe al postularse no depende de estas secciones (RN-POS-05).
- El CV se sirve por la ruta con permiso de DEC-042, no incrustado en la página; el permiso es
  "Compartir mi CV" activado y la cuenta ACTIVA (DEC-069).
- `/p` lleva `noindex` (DEC-072).
- El texto de Configuración describe lo que de verdad se publica.
- **Precisión (PM, 2026-11-20):** lo público del estudiante lo decide un solo interruptor, «Compartir mi Perfil»
  (en «Mi Perfil»). «Visibilidad Pública en Internet», en Configuración, sobraba y se quita.
- **Cómo quedó (KAN-39):**
  - **Enlace firmado (HZ-76):** `/p/<id en base 36>-<firma>`, con HMAC-SHA256 y `ENCRYPTION_KEY`
    (`src/lib/perfilPublico/enlace.ts`). Siempre es el mismo; uno alterado da 404. Los enlaces anteriores dejaron de
    servir.
  - **Sin matrícula.**
  - **CV:** «Mi CV en PDF» entre las secciones de «Compartir mi Perfil», apagado (`Estudiante.compartir_cv`,
    migración `kan39_perfil_publico`). El CV se abre en `/api/cv/publico/<enlace>`, que lo entrega solo con el
    perfil compartido, «Compartir mi CV» y la cuenta ACTIVA, y responde con `X-Robots-Tag: noindex`.
  - **`updateOpcionesCompartir`** acepta solo los interruptores de compartir; antes guardaba cualquier campo del
    estudiante que le mandaran.
  - **Enlaces internos:** el nombre del autor en el muro lleva a su `/p` solo si compartió su perfil.
  - **En el perfil de una empresa** (HZ-63, provisional): la comunidad de Joby ve a todos los que compartieron su
    experiencia confirmada en el muro; los demás, solo a los que activaron «Compartir mi Perfil» (RN-EMP-14).
  - **`/p` nombra a la empresa de Joby de cada experiencia** (HZ-107), o «Usuario no disponible» si ya no se
    muestra.
  - **`ENCRYPTION_KEY`** firma los enlaces: cambiarla deja sin servir todos los enlaces y QR ya compartidos.
  - **Provisionales:** el encabezado de `/p` («Perfil compartido por el estudiante»), «Currículum en PDF»,
    «Compartido por el estudiante» y «Ver CV»; en «Compartir mi Perfil», la descripción («Crea un enlace o código QR
    para compartir tu perfil con quien quieras, sin que tenga que iniciar sesión. No muestra tu matrícula ni tus
    datos de contacto, salvo los que vengan en tu CV si decides compartirlo.»), «Mi CV en PDF», «Quien tenga tu enlace
    podrá abrirlo», la nota al compartir el CV («Tu CV puede incluir tu correo u otros datos de contacto: quien tenga
    tu enlace podrá verlos.», porque el CV que genera Joby lleva el correo, HZ-103), «Escanea para ver mi perfil» y el
    aviso al hacerlo público («Tu perfil ahora es público: cualquiera con tu enlace puede verlo.»).

### RN-GEN-04 · Todas las fechas se calculan en hora de Chetumal
Decisión: 🟢 Aprobada (DEC-061) · Código: ✅ Cumple (KAN-27; `src/lib/fechasChetumal.ts`)
`America/Cancun` para el catálogo, postular, el vencimiento, el "mínimo mañana" de la fecha límite,
las fechas en pantallas y correos, y la tarea diaria. La fecha límite incluye el día completo
(RN-VAC-04).
- Los plazos en días (DEC-006, DEC-010, DEC-021, DEC-026, DEC-031) se cuentan en fechas de Chetumal y
  se cumplen en la primera corrida diaria cuya fecha sea igual o posterior a la de inicio más N días;
  hasta esa corrida siguen valiendo la reactivación y el levantamiento de la suspensión (DEC-061).
- Una fecha de calendario (como la fecha límite) se muestra con su fecha guardada; un instante, en hora
  de Chetumal.
- **Precisión (2026-11-03):** una sola hora oficial aunque la empresa o el estudiante estén en otra
  ciudad; junto a la fecha límite se indica «hora de Chetumal» (por confirmar con el PM).

### RN-GEN-05 · Una cuenta desactivada o dada de baja no se muestra en ninguna pantalla
Decisión: 🟢 Aprobada (DEC-069) · Código: ✅ Cumple (KAN-45; HZ-63, KAN-39)
- **Dado** una cuenta que no está ACTIVA (desactivada o dada de baja), o una empresa que no está
  APROBADA
- **Cuando** alguien abre el perfil público del estudiante, el perfil público de la empresa, la
  comunidad, los testimonios o el chat
- **Entonces** esa cuenta no se muestra
- **Y** donde haya historial (conversaciones, comentarios, postulaciones) aparece como "Usuario no
  disponible"
- Aplica en la web y en la app (`/api/v1`) (DEC-064).
- **Cómo se cumple (KAN-45):** `src/lib/cuentas/visibilidad.ts` define qué se muestra.
  - **No aparece:** perfiles públicos, publicaciones, testimonios, conexiones, sugerencias, invitaciones de
    chat, vacantes y conteos.
  - **Aparece como "Usuario no disponible", sin foto ni enlace:** comentarios, conversaciones, mensajes,
    notificaciones, candidatos, postulaciones y experiencias. Quien la ve ya no le puede escribir, y el
    documento que haya compartido no se muestra.
  - **No deja invitar, escribir, comentar ni reaccionar:** responde «Esta cuenta ya no está disponible.». (Seguir y
    conectar ya no existen, DEC-097.)
  - **Nunca se aplica a la propia cuenta.** El admin la ve en su panel y en el expediente de la
    postulación. En los perfiles públicos la ve igual que cualquiera.
  - **Pendiente (PM):** los textos que ya están guardados todavía pueden nombrarla: notificaciones,
    mensajes automáticos del chat y publicaciones de logro. Es la pregunta 8 del ticket 20.

### RN-GEN-06 · Las habilidades se escriben libres, pero se guardan y se comparan igual en todo Joby
Decisión: 🟢 Aprobada (DEC-089) · Código: ✅ Cumple (2026-11-29)
- **Dado** una habilidad escrita en el perfil, en una vacante, en la importación con IA, en el Magic Resume o en la app
- **Entonces** se guarda con la forma del catálogo si corresponde a una de sus habilidades o variantes («nodejs» →
  «Node.js», «reactjs» → «React», «reposteria» → «Repostería»); si no, como se escribió, sin espacios de más
- **Y** dos habilidades son la misma si su clave es igual: sin mayúsculas, acentos, espacios ni signos, conservando
  «#» y «+». Nunca se compara «una contiene a la otra» («Java» no es «JavaScript»)
- Sin repetidas (por clave), hasta 40 caracteres cada una y hasta 15 por perfil o vacante.
- Las sugerencias son el catálogo y las de fuera que ya usan al menos 2 perfiles o vacantes distintos, con su forma más
  usada; hasta 5, primero las que empiezan igual que lo escrito, y también por variante («js» sugiere «JavaScript»). Se
  calculan cada 5 minutos como máximo.
- La vista previa de la importación con IA ya muestra las habilidades normalizadas, para que se guarde lo que se ve; un
  perfil con más de 15 (anterior a esta regla) no se puede guardar hasta quitar las que sobran.
- Las recomendaciones de `/inicio` comparan con la misma clave (DEC-089).
- **Evidencia:** `src/lib/habilidades.ts` (`normalizarHabilidad`, `normalizarListaHabilidades`, `compararHabilidades`,
  `sugerirHabilidades`), el catálogo `src/lib/data/habilidades.ts`, las sugerencias `src/lib/habilidadesUsadas.ts` y el
  script `npm run datos:normalizar-habilidades` para lo ya guardado (las de vacantes viejas que mezclaban idiomas los
  conserva aparte). Pruebas en `habilidades.test.ts`, `habilidadesUsadas.test.ts`, `recomendacionesVacantes.test.ts`,
  `SelectorHabilidades.test.tsx`, `TextoResaltado.test.tsx`, `wizard.test.ts`, `datosCv.test.ts`, `cvIa.test.ts`,
  `cv.test.ts` y `api/v1/perfil/route.test.ts`.

## 4. Preguntas abiertas de este dominio

P-GEN-01 a P-GEN-06 en [`preguntas-abiertas.md`](preguntas-abiertas.md#general). La validación con
Vinculación (P-GEN-04) se pospuso (DEC-076). Quedan abiertas P-GEN-05 (si el chat entra en la versión
final) y P-GEN-06 (dónde se aloja Joby en producción y cuánto cuesta).

## 5. Hallazgos relacionados

HZ-12, HZ-17, HZ-22 a HZ-26, HZ-29, HZ-41, HZ-50, HZ-59 a HZ-61, HZ-63, HZ-65, HZ-69 a HZ-71 y HZ-74 a HZ-83 en
[`hallazgos.md`](hallazgos.md).
