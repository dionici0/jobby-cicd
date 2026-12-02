# Revisión · KAN-36 · Revisión de la empresa: requisitos, cambios de estado y motivos

**Rama:** `feat/kan-36-revision-empresa` contra `develop`

**Commits revisados:**
- `546e8b4` feat(empresa): la revisión de la empresa sigue la matriz acordada, con requisitos y motivos
- `ae32d57` docs(spec): registra KAN-36 con su PRD y marca RN-EMP-03, 04, 05, 10, 13, 18 y RN-ADM-03

El commit `e504f1b` solo marca el ticket 13 en `tickets.md`.

**Después de la revisión:** un commit de código (`5c8a215`) y uno de documentos.

**Estado de la revisión:** APROBADA CON OBSERVACIONES.
- No hubo problemas de severidad alta.
- Los dos de severidad media quedaron resueltos.
- Los de severidad baja se corrigieron. Uno era una pregunta para el PM, que ya respondió.

## Resumen de la revisión

La revisión confirmó que:

- la matriz, las seis acciones del admin, el orden de bloqueo (admin, luego Empresa) y el trato de la CSF en cada
  camino coinciden con RN-EMP-04, RN-ADM-03 y DEC-063;
- la ficha y la lista muestran lo mismo que acepta el servidor;
- no hay errores de lint nuevos (el `any` de la lista de empresas ya estaba).

## Problemas y cómo quedaron

| # | Severidad | Problema | Cómo quedó |
|---|---|---|---|
| 1 | Media | **La suite de integración del ticket 13 quedaba rota.** Ahora la discrepancia crea historial, y su limpieza no lo borraba: la segunda corrida fallaba. | La limpieza borra el historial. Corre dos veces seguidas en verde. |
| 2 | Media | **Empresas que quedaron en revisión sin una CSF que se pueda revisar** (por la reactivación o la discrepancia anteriores) se quedaban sin salida: la empresa no puede subirla en revisión y el admin no puede aprobar. | La migración las pasa a correcciones, con «Adjunta una Constancia de Situación Fiscal nueva y vuelve a enviar tu solicitud.». Si aun así pasa, la ficha indica usar «Prevenir / Regresar». Probado contra datos con esas formas. |
| 3 | Baja | **El relleno de «ya fue aprobada» dejaba fuera a empresas que sí lo fueron.** Faltaban las que tienen una suspensión en su historial o alguna vacante. | Agregado a la migración y probado. |
| 4 | Baja | **Textos que contradecían lo que pasa:** la discrepancia («corrige… o adjunta»); levantar una suspensión hacia correcciones (no decía que se vuelve a subir la CSF borrada); pedir cambios sin CSF (no advertía del RFC); «tus vacantes siguen pausadas»; el texto de discrepancia de la ficha. | Corregidos (provisionales). |
| 5 | Baja | **Pregunta para el PM:** en revisión la empresa podía cambiar su correo y su responsable, contra RN-EMP-13. | **Decisión del PM (2026-11-19):** en revisión solo el admin cambia el correo. «Cuenta» lo explica y el servidor lo revisa también al confirmar el código. |
| 6 | Baja | **Carrera entre el envío de la solicitud y el borrado de la CSF sin enviar.** La empresa podía quedar en revisión sin constancia. | El borrado actualiza la empresa, así que el envío simultáneo choca con su condición. |
| 7 | Baja | **Spec desactualizado:** la matriz y los botones de `05-administracion.md`; la matriz de eventos; RN-EMP-04 sin decir que vacantes y candidatos son de KAN-37; referencias a líneas viejas. | Actualizados. |
| 8 | Baja | **Detalles:** «, » sin ubicación; el error de longitud sin decir el campo; formularios sin tope; un comentario viejo. | Corregidos. |
| 9 | Baja | **Pruebas que faltaban:** «otro mensaje» en el aviso de suspensión levantada; la ficha en revisión sin CSF; el bloqueo del correo en revisión. | Agregadas. La migración se probó a mano contra una base con datos de cada caso; no hay prueba automática de migraciones. |

## Verificación

- `npx vitest run`: 2538 pruebas en verde.
- `npm run test:integracion` contra una base temporal: 99 en verde, corrida dos veces. Seis son de este ticket:
  - la discrepancia en una operación;
  - suspender y levantar desde aprobada;
  - suspender en correcciones (solo si ya fue aprobada) y volver a correcciones;
  - reabrir un rechazo;
  - aprobar con faltantes;
  - no subir la CSF en revisión.
- `npx tsc --noEmit`: sin errores.
- `npm run lint`: 450 problemas, igual que `develop`.
- `npm run build`: compila.
- **En Chrome**, con el build de producción y una base temporal:
  - **Admin:**
    - la empresa sin logo tiene «Aprobar» deshabilitado con «Para aprobar falta»;
    - la discrepancia pide el motivo y manda a correcciones;
    - suspender y levantar la suspensión vuelve a «Aprobada» con la CSF validada;
    - «Solicitar nuevos cambios» se cierra y conserva la CSF;
    - la que está en correcciones y ya fue aprobada solo se puede suspender; la que nunca fue aprobada no tiene
      botones;
    - reabrir un rechazo manda a correcciones con CSF nueva.
  - **Tras las correcciones:** la ficha en revisión sin CSF indica usar «Prevenir / Regresar» y muestra «Sin
    ubicación».
  - **Empresa:**
    - la aprobada ve «La escuela levantó la suspensión de tu cuenta» con el motivo;
    - en revisión no edita y «Cuenta» no ofrece cambiar el correo;
    - la nueva arranca en 5 % con la ubicación vacía.
  - En la base: estados, CSF, historial y un correo por decisión.
