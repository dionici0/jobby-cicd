# Revisión · KAN-54 · Registro, botón de la vacante y modal de postulación

**Rama:** `fix/kan-54-registro-vacante-modal` contra `develop`

**Commits revisados:**
- `f864a28` fix(registro): «Continuar» ya no crea la cuenta al llegar al último paso
- `55536f5` fix(postulaciones): la vacante muestra el estado real de una postulación cancelada
- `ee7279e` fix(postulaciones): el modal para postularse cabe en la pantalla y se desplaza
- `b3b27e6` docs(spec): registra KAN-54 y los hallazgos HZ-100 a HZ-102

**Después de la revisión:**
- `81f3a55` fix(registro): frena el doble clic al llegar al último paso y le pasa el foco
- `c2e140a` refactor(postulaciones): nombra YA_POSTULADO y prueba el aviso de la vacante guardada
- el commit de documentos de esta revisión

**Estado de la revisión:** APROBADA CON OBSERVACIONES. **Después de las correcciones:** los dos problemas
de severidad media quedaron resueltos con su prueba; los de severidad baja, resueltos o anotados (columna
«Cómo quedó»).

## Resumen de la revisión

Los tres arreglos eran correctos para el caso del ticket:

- **HZ-100:** la causa es la que dice la techspec. La validación de zod termina en microtareas, la
  actualización hereda la prioridad del clic y React pinta antes de la acción por defecto del botón. Con
  la `key`, el botón del clic queda fuera de la página y sigue siendo `type="button"`.
- **HZ-66:** `estadoBotonPostular` sigue exactamente lo que impone `postularVacanteAction`. El corte
  `editableHasta > ahora` es el mismo de la acción, revisa `canceladaConLaCuenta` antes que la gracia y
  tiene prueba del borde. Además, el `select` nuevo deja de traer `cv_url_snapshot`, que puede ser un PDF
  de hasta 5 MB.
- **HZ-101:** el contenedor tiene alto definido, el panel tiene alto máximo y el formulario se encoge y se
  desplaza. «Editar Postulación» también queda cubierto.

Las pruebas llevan su ID y fallan sin el arreglo (se comprobó quitando las `key`).

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | Un doble clic en «Continuar» seguía creando la cuenta: el segundo clic caía sobre «Finalizar y Crear Cuenta», que aparece en el mismo lugar ya habilitado. El freno de 600 ms de `manejarSubmit` no actuaba, porque `avanzarPaso` no actualizaba `lastActionTime`. En empresa pasaba igual. | Al llegar al último paso, `avanzarPaso` pone `lastActionTime`. Prueba: con el paso 3 lleno, el doble clic no crea la cuenta y un clic pasados 600 ms sí; sin la línea, falla. Se comprobó en Chrome con un doble clic real. La prueba de empresa que pulsaba «Finalizar» en menos de 600 ms ahora espera. |
| 2 | Media | Sin prueba que lo detecte: el aviso «Continúa tu postulación» solo cuando puede postular, y que con una cancelada el modal no se abra solo (la prueba revisaba antes de que corriera el efecto). | La página tiene pruebas del aviso con la vacante guardada en los cuatro casos; sin la condición, fallan tres. La del botón espera un ciclo antes de revisar. |
| 3 | Baja | Los documentos decían que HZ-100 pasaba igual en empresa con un solo clic. No es así: su paso 1 espera una petición antes de avanzar. | `hallazgos.md`, `01-cuentas.md`, el PRD y la techspec lo explican: en empresa solo pasaba con doble clic. |
| 4 | Baja | Al volver a enviar desde la vacante dentro de la gracia: el botón no se actualiza si la gracia vence con la página abierta; el modal dice «Tendrás 5 minutos» aunque se conserva el plazo original, y el aviso dice «Postulación actualizada». | Se deja como está; es lo que ya pasaba al editar desde «Mis postulaciones». Anotado en los riesgos de la techspec. |
| 5 | Baja | La etiqueta «Postulación cancelada» quedó como un hecho en `decisiones.md`; solo el texto de debajo estaba marcado como provisional. | Las dos son provisionales en `tickets.md` (ticket 29), `decisiones.md`, `04-postulacion.md`, `hallazgos.md` y el PRD. |
| 6 | Baja | El título de HZ-66 no se actualizó, `01-cuentas.md` no listaba HZ-100 ni HZ-102 y `tasks.md` seguía sin marcar. | Corregidos. |
| 7 | Baja | El modal declaraba `aria-modal` sin encerrar el foco ni cerrar con Escape; la X no tenía nombre y el `id` del título era fijo. | Se quitó `aria-modal`, la X se llama «Cerrar» y el título usa `useId`. Encerrar el foco y cerrar con Escape quedan para cuando el modal pase a `Dialog`/`Sheet` (`responsive.md`). |
| 8 | Baja | Al llegar al último paso, «Continuar» deja la página y el foco se iba a `body`. | El foco pasa al título del último paso (`tabIndex={-1}`); la prueba del doble clic lo revisa. |
| 9 | Baja | El botón gris nuevo repetía la clase del de «ya no recibe postulaciones» y usa colores de la paleta. | Comparten `CLASE_BOTON_DESACTIVADO`. Los colores siguen como el resto del archivo. |
| 10 | Baja | La prueba de la página usaba el texto `"CUENTA_DESACTIVADA"`; la del modal revisa clases de Tailwind. | Usa `MOTIVO_CUENTA_DESACTIVADA`. La del modal se queda así: jsdom no calcula tamaños, y el tamaño se revisó en el navegador. |
| 11 | Baja | El estado `ENVIADA` también cubría ACEPTADA y RECHAZADA. | Se llama `YA_POSTULADO`. |
| 12 | Baja (fuera del diff) | `AvisoVacantePendiente` oculta el aviso del perfil con cualquier postulación, también con una cancelada que sigue en la gracia, aunque la vacante ya deja postular. | Se deja; es un caso de pocos minutos. |

## Verificación

- `npx vitest run`: 2109 pruebas en verde (78 omitidas, las de integración sin base).
- `npx tsc --noEmit`: sin errores. `npm run lint`: 458 problemas, los mismos de `develop`; los archivos
  tocados no suman ninguno. `npm run build`: compila.
- En Chrome, con `npm run dev` y una base temporal:
  - registro con matrícula repetida → «Atrás» → «Continuar» lleva al paso 3 sin crear la cuenta; lo mismo
    con un doble clic;
  - postulación cancelada dentro de la gracia → la vacante deja volver a enviarla y queda «Enviada»;
    cancelada fuera de la gracia y cancelada con la cuenta → «Postulación cancelada» con su aviso;
  - modal de una vacante de estadía: cabe en la ventana y en un marco de 375 × 667 px, se desplaza y el
    botón de enviar se alcanza.
- En la misma prueba apareció HZ-102 (el panel del estudiante falla una vez si su perfil llega al 100 %
  sin marcarse). Queda registrado en `hallazgos.md`, sin ticket.
