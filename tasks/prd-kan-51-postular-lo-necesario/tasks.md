# Resumen de tareas · KAN-51 · Para postular solo se pide lo necesario

Detalle técnico en `techspec.md`. Puerta de cada tarea:

- `npx vitest run` en verde;
- `npm run lint` sin errores nuevos (línea base de `develop`);
- al final, `npx tsc --noEmit`, `npm run build` y `npm run test:integracion`.

## Tasks

- [x] 1.0 Requisitos para postular (RN-POS-02)
  - [x] 1.1 `REQUISITOS_PARA_POSTULAR`, `faltantesParaPostular`, `perfilListoParaPostular`, `mensajeFaltaParaPostular` y su `select`
  - [x] 1.2 La barra cuenta `experienciasAcreditadas` (HZ-09)
  - [x] 1.3 Pruebas
- [x] 2.0 Postular (RN-POS-02, RN-POS-16)
  - [x] 2.1 La acción usa los requisitos nuevos en sus dos revisiones
  - [x] 2.2 La acción exige la casilla de estadía al postular y al editar
  - [x] 2.3 La app recibe la casilla en JSON y multipart
  - [x] 2.4 El modal manda la casilla; el de edición recibe el tipo de contrato
  - [x] 2.5 Pruebas
- [x] 3.0 Avisos y vacante (RN-POS-02, RN-CTA-16)
  - [x] 3.1 La vacante pasa los faltantes al botón; «Perfil Incompleto» muestra solo lo que falta
  - [x] 3.2 El aviso del perfil y el regreso a la vacante usan la misma lista
  - [x] 3.3 Pruebas
- [x] 4.0 Panel del estudiante (HZ-102)
  - [x] 4.1 Guardar la fecha al pintar no llama a `revalidatePath`; el layout, el inicio y el perfil traen `experienciasAcreditadas`
  - [x] 4.2 Pruebas
- [x] 5.0 «Acerca de» (HZ-54, DEC-044)
- [x] 6.0 Verificación y spec
  - [x] 6.1 `npx vitest run`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:integracion`
  - [x] 6.2 Revisión en `npm run dev` con una base temporal
  - [x] 6.3 `04-postulacion.md`, `01-cuentas.md`, `hallazgos.md`, `tickets.md`
  - [x] 6.4 Revisión independiente y `review.md`
- [x] 7.0 Cambios de la revisión
  - [x] 7.1 `tipoContrato` obligatorio en el modal, el portal de edición y el botón; prueba de `PostulacionCard`
  - [x] 7.2 La casilla se vuelve a revisar con la vacante bloqueada; la app responde en español y acepta «on»
  - [x] 7.3 `marcarPerfilCompletoSiAplica` sin `revalidatePath` ni opción; la barra recorta la biografía
  - [x] 7.4 Prueba de RN-POS-01 con un egresado; ayuda pública; textos del spec y del README de la app

## Execution Order

- step 1: [1]
- step 2: [2, 3, 4, 5]
- step 3: [6]
