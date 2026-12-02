# Tech Spec · KAN-54 · Registro, botón de la vacante y modal de postulación

## Executive Summary

Tres arreglos de pantalla, sin cambios en la base ni en las acciones del servidor:

- **HZ-100:** los botones «Continuar» y «Finalizar y Crear Cuenta» del registro llevan cada uno su
  `key`, así React cambia el elemento al pasar al último paso.
- **HZ-66:** una función pura, `estadoBotonPostular`, decide qué ofrece la vacante a partir de la
  postulación. La página la calcula y `PostularButton` recibe el estado en vez de `yaPostulado`.
- **HZ-101:** el modal de postulación tiene un alto máximo y su formulario se desplaza por dentro.

## System Architecture

### Component Overview

| Módulo | Cambio |
|---|---|
| `src/app/registro/page.tsx` | `key` distinto en el botón de avanzar y en el de enviar; freno del doble clic y foco al llegar al último paso (HZ-100) |
| `src/lib/reglasPostulacion.ts` | `estadoBotonPostular`, su tipo y `AVISO_CANCELADA_FUERA_DE_GRACIA` (RN-POS-03, RN-POS-04) |
| `src/app/perfil-publico-empresa/[id]/page.tsx` | Lee `estatus`, `motivoResolucion` y `editableHasta` de la postulación y pasa el estado |
| `src/components/PostularButton.tsx` | Prop `estadoPostulacion`; estado «Postulación cancelada» con su aviso |
| `src/components/ModalPostulacion.tsx` | Panel con alto máximo, encabezado fijo y formulario desplazable (HZ-101); `role="dialog"` con su título y «Cerrar» con nombre |

### Por qué el registro se enviaba solo (HZ-100)

Los dos botones están en la misma posición de un ternario y son del mismo tipo (`Button`), así que React
reutiliza el mismo `<button>` y solo le cambia `type="button"` por `type="submit"`:

1. El clic en «Continuar» llama a `avanzarPaso`, que espera la validación (`trigger`).
2. En el navegador, la validación termina en una microtarea durante el mismo clic. `setPasoActual(3)`
   tiene la prioridad de un clic y React vuelve a pintar ahí mismo.
3. Cuando el navegador ejecuta la acción por defecto del clic, el botón ya es `type="submit"`: envía el
   formulario. Con el paso 3 válido y el consentimiento marcado, `manejarSubmit` crea la cuenta.

Con `key="continuar"` y `key="finalizar"`, React quita el botón del clic y pone uno nuevo. El que recibió
el clic sigue siendo `type="button"` y ya no está en la página, así que no envía nada.

En el registro de empresa el último paso es el 2, y pasar del 1 al 2 espera una petición
(`verificarCorreoDisponibleRegistro`), así que con un solo clic no pasaba. Con un doble clic sí, en los
dos registros: el segundo clic cae sobre «Finalizar y Crear Cuenta», que aparece en el mismo lugar ya
habilitado. Por eso `avanzarPaso`, al llegar al último paso, también pone `lastActionTime`: el freno de 600
ms que ya tenía `manejarSubmit` descarta ese segundo clic. Como «Continuar» deja la página, el foco pasa al
título del último paso (`tabIndex={-1}`) para quien usa el teclado.

## Implementation Design

### Core Interfaces

```ts
// src/lib/reglasPostulacion.ts
export type EstadoBotonPostular = "PUEDE_POSTULAR" | "YA_POSTULADO" | "CANCELADA" | "CANCELADA_CON_LA_CUENTA";

/** RN-POS-03, RN-POS-04 (DEC-038, HZ-66): qué ofrece la vacante según la postulación del estudiante. */
export function estadoBotonPostular(
    postulacion: { estatus: EstatusPostulacion; motivoResolucion: string | null; editableHasta: Date } | null,
    ahora?: Date,
): EstadoBotonPostular;

export const AVISO_CANCELADA_FUERA_DE_GRACIA = "Ya no puedes volver a postularte a esta vacante."; // provisional
```

| Postulación | Estado |
|---|---|
| ninguna | `PUEDE_POSTULAR` |
| CANCELADA con `MOTIVO_BAJA_ESTUDIANTE` o `MOTIVO_CUENTA_DESACTIVADA` | `CANCELADA_CON_LA_CUENTA` |
| CANCELADA por el estudiante, con `editableHasta` en el futuro | `PUEDE_POSTULAR` |
| CANCELADA por el estudiante, con `editableHasta` ya cumplido | `CANCELADA` |
| ENVIADA, VISTA, EN_REVISION, ACEPTADA o RECHAZADA | `YA_POSTULADO` |

El corte es el mismo de `postularVacanteAction`: vuelve a postular solo si `editableHasta > ahora`.

### Página y botón

- La página pide la postulación con `select: { estatus, motivoResolucion, editableHasta }` y calcula
  `estadoPostulacion`. El aviso «Continúa tu postulación cuando estés listo» solo sale con
  `PUEDE_POSTULAR`.
- `PostularButton` cambia `yaPostulado?: boolean` por `estadoPostulacion?: EstadoBotonPostular`, con
  `PUEDE_POSTULAR` por defecto. `YA_POSTULADO` pinta lo de hoy. `CANCELADA` y `CANCELADA_CON_LA_CUENTA` pintan un
  botón desactivado «Postulación cancelada», con el estilo gris de «Esta vacante ya no recibe
  postulaciones» y el aviso debajo. La apertura automática del modal solo pasa con `PUEDE_POSTULAR`.

### Modal

- Panel: `flex flex-col max-h-full` dentro del fondo `fixed inset-0 p-4`, que ya tiene un alto definido.
- Encabezado: `shrink-0`.
- Formulario: `min-h-0 overflow-y-auto overscroll-contain`, para que se encoja y se desplace por dentro.
- `useScrollLock` sigue bloqueando el fondo.

## Testing Approach

### Unit Tests

- `src/lib/reglasPostulacion.test.ts`: `estadoBotonPostular` con los cinco casos de la tabla, incluido el
  borde `editableHasta === ahora` (RN-POS-03, RN-POS-04, HZ-66).
- `src/components/PostularButton.test.tsx`: «Postulación cancelada» con cada aviso, sin abrir el modal ni
  con `autoAbrirModal`; con `PUEDE_POSTULAR` abre el formulario (HZ-66).
- `src/app/perfil-publico-empresa/[id]/page.test.tsx`: la página lee los tres campos de la postulación y
  pasa el estado al botón, y con la vacante guardada el aviso «Continúa tu postulación» solo sale cuando
  puede postular (HZ-66). Sin esa condición, fallan tres pruebas.
- `src/app/registro/registroEstudiante.test.tsx`: al pasar del paso 2 al 3, el botón del clic ya no está en
  la página y el de enviar es otro elemento (HZ-100). jsdom no reproduce la microtarea del navegador, así
  que la prueba comprueba la causa: sin las `key`, React reutiliza el mismo elemento y la prueba falla.
  Otra prueba hace el doble clic con el paso 3 ya lleno: no crea la cuenta, el foco queda en el título del
  paso 3 y un clic pasados 600 ms sí la crea. Sin el freno, falla.
- `src/components/ModalPostulacion.test.tsx` (nuevo): el panel tiene alto máximo y el formulario se
  desplaza (HZ-101). jsdom no calcula tamaños, así que se revisan las clases; el tamaño real se revisa en el
  navegador.

### E2E Tests

No hay Playwright. Revisión manual en `npm run dev` con una base temporal:

- registro con matrícula repetida → «Atrás» → «Continuar» lleva al paso 3 y no crea la cuenta;
- cancelar dentro de la gracia → la vacante deja postular; pasada la gracia → «Postulación cancelada»;
  cancelada con la cuenta → el aviso de la cuenta;
- modal de una vacante de estadía con la ventana de 663 px de alto y con 375 px de ancho.

## Development Sequencing

### Build Order

1. `estadoBotonPostular` y sus pruebas.
2. `PostularButton` y la página, con sus pruebas.
3. Las `key` del registro y su prueba.
4. El modal y su prueba.
5. Spec (`hallazgos.md`, `04-postulacion.md`, `01-cuentas.md`, `decisiones.md`, `tickets.md`), revisión y
   prueba en el navegador.

### Technical Dependencies

Ninguna. No toca la base, así que no hay migración.

## Technical Considerations

### Key Decisions

- **`key` en vez de cambiar el flujo del registro:** es la causa exacta, no cambia la validación por paso y
  cubre el registro de estudiante y el de empresa, que usan los mismos botones. El doble clic se frena con
  el freno de 600 ms que ya existía, en vez de uno nuevo.
- **Una función pura para el botón:** la página y el botón no repiten la regla, y es la misma que aplica
  la acción de postular.
- **Clases en vez de cambiar a `Dialog`/`Sheet`:** `responsive.md` los recomienda, pero cambiar de modal
  es más grande que esta falla. El modal actual queda usable desde 320 px.

### Known Risks

- La página se pinta con el estado del momento: si la gracia termina con la página abierta, el botón sigue
  ofreciendo postular y la acción responde que el período de gracia ya pasó. Es lo mismo que pasa hoy al
  editar desde «Mis postulaciones».
- Al volver a enviar desde la vacante dentro de la gracia, el modal dice «Tendrás 5 minutos…», pero el
  servidor conserva el `editableHasta` original, y el aviso dice «¡Postulación actualizada correctamente!».
  Es lo que ya pasaba al editar desde «Mis postulaciones»; se deja como está.
- «Postulación cancelada» y `AVISO_CANCELADA_FUERA_DE_GRACIA` son provisionales hasta que el PM los confirme.
- Un clic en «Finalizar y Crear Cuenta» en los primeros 600 ms del último paso se ignora sin aviso. Nadie
  llena ese paso tan rápido; las pruebas que lo hacían esperan.

### Standards Compliance

- `react.md`, `ui.md`: componentes existentes, Tailwind y `lucide-react`.
- `responsive.md`: el modal funciona desde 320 px y en ventanas bajas.
- `spec.md`: pruebas con el ID de la regla o del hallazgo; spec actualizado en el mismo MR.
- `git.md`: Conventional Commits, sin atribución.

### Relevant and dependent files

- `src/app/registro/page.tsx`, `src/app/registro/registroEstudiante.test.tsx`
- `src/lib/reglasPostulacion.ts`, `src/lib/reglasPostulacion.test.ts`
- `src/app/perfil-publico-empresa/[id]/page.tsx`, `src/app/perfil-publico-empresa/[id]/page.test.tsx`
- `src/components/PostularButton.tsx`, `src/components/PostularButton.test.tsx`
- `src/components/ModalPostulacion.tsx`, `src/components/ModalPostulacion.test.tsx`
- `src/actions/postulaciones.ts` (sin cambios: ya aplica la misma regla al postular)
