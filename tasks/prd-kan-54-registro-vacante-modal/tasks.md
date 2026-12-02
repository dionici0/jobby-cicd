# Resumen de tareas · KAN-54 · Registro, botón de la vacante y modal de postulación

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin errores nuevos (línea base de `develop`);
- al final, `npx tsc --noEmit` y `npm run build`.

## Tasks

- [x] 1.0 Botón de la vacante (HZ-66)
  - [x] 1.1 `estadoBotonPostular` y `AVISO_CANCELADA_FUERA_DE_GRACIA` en `src/lib/reglasPostulacion.ts`
  - [x] 1.2 `PostularButton` con `estadoPostulacion` y el estado «Postulación cancelada»
  - [x] 1.3 La página de la vacante lee la postulación y pasa el estado
  - [x] 1.4 Pruebas de la regla, del botón y de la página
- [x] 2.0 Pasos del registro (HZ-100)
  - [x] 2.1 `key` en «Continuar» y en «Finalizar y Crear Cuenta»
  - [x] 2.2 Prueba que falla sin las `key`
- [x] 3.0 Modal de postulación (HZ-101)
  - [x] 3.1 Panel con alto máximo, encabezado fijo y formulario desplazable
  - [x] 3.2 Prueba del modal
- [x] 4.0 Verificación y spec
  - [x] 4.1 `npx vitest run`, `npx tsc --noEmit`, `npm run lint`, `npm run build`
  - [x] 4.2 Revisión en `npm run dev` con una base temporal: ventana de 663 px de alto y 375 px de ancho
  - [x] 4.3 `hallazgos.md`, `04-postulacion.md`, `01-cuentas.md`, `decisiones.md`, `tickets.md`
  - [x] 4.4 Revisión independiente y `review.md`
- [x] 5.0 Cambios de la revisión
  - [x] 5.1 Freno del doble clic y foco al llegar al último paso del registro, con su prueba (HZ-100)
  - [x] 5.2 Pruebas del aviso «Continúa tu postulación» y de la apertura automática del modal (HZ-66)
  - [x] 5.3 `YA_POSTULADO` en vez de `ENVIADA`; clase compartida del botón gris; «Cerrar» con nombre y título con `useId`
  - [x] 5.4 Documentos: el doble clic, el registro de empresa y «Postulación cancelada» como texto provisional

## Execution Order

- step 1: [1.1]
- step 2: [1.2, 1.3, 2, 3]
- step 3: [1.4, 2.2, 3.2]
- step 4: [4]
