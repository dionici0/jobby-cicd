# Techspec · KAN-36 · Revisión de la empresa

PRD: `prd.md`.

## Base de datos (`kan36_revision_empresa`)

```prisma
model Empresa {
  estado    String?  // sin valor por defecto (HZ-51)
  municipio String?
  // DEC-047: se usa para saber si una empresa en correcciones se puede suspender (y en KAN-37)
  primeraAprobacionAt      DateTime?
  // DEC-063: a dónde vuelve al levantar la suspensión
  estatusAntesDeSuspension EstatusEmpresa?
}
```

La migración, dentro de un solo `BEGIN … COMMIT`:

- quita los valores por defecto;
- llena `primeraAprobacionAt` para APROBADA y SUSPENDIDA (con `updatedAt`) y para las que recibieron «Cambios en
  tu cuenta aprobada» (con la fecha de ese mensaje);
- pone `estatusAntesDeSuspension = APROBADA` en las SUSPENDIDA, porque antes solo se suspendía desde APROBADA.
- también da por aprobadas a las que tienen una suspensión en su historial o alguna vacante (revisión);
- pasa a REQUIERE_CAMBIOS a las que quedaron en PENDIENTE sin una CSF que se pueda revisar (revisión).

Los datos que ya tienen la ubicación por defecto se quedan como están.

## `src/lib/transicionesEmpresa.ts`

- **`TRANSICIONES_PERMITIDAS`:** las 11 de RN-EMP-04.
  - **Empresa:** SIN_ENVIAR o REQUIERE_CAMBIOS → PENDIENTE.
  - **Admin:**
    - PENDIENTE → REQUIERE_CAMBIOS, APROBADA o RECHAZADA;
    - APROBADA → REQUIERE_CAMBIOS o SUSPENDIDA;
    - REQUIERE_CAMBIOS → SUSPENDIDA;
    - SUSPENDIDA → APROBADA o REQUIERE_CAMBIOS;
    - RECHAZADA → REQUIERE_CAMBIOS.
- **`ESTADOS_EDITABLES_POR_EMPRESA`:** SIN_ENVIAR y REQUIERE_CAMBIOS (sin PENDIENTE).
- **`accionesAdminEmpresa({ estatus, primeraAprobacionAt, estatusAntesDeSuspension })`** devuelve
  `{ pedirCorreccion, rechazar, aprobar, pedirCambiosAprobada, suspender, reactivarHacia }`, según RN-ADM-03 y
  DEC-063.

## `src/lib/perfilEmpresa.ts`

`faltantesParaAprobar(empresa, csfValidada)`: los faltantes (sin porcentaje) de `calcularProgresoEmpresa`, sin el
bono de aprobada, y la CSF validada.

## `src/actions/adminEmpresas.ts`

- **`validarTexto(texto, campo, max)`:** recorta y exige texto. Motivo hasta 1000 caracteres; asunto hasta 150.
- **`aprobarEmpresa`:**
  - exige `accionesAdminEmpresa().aprobar` y `faltantesParaAprobar` vacío; el error dice qué falta;
  - guarda `primeraAprobacionAt` si no tenía.
- **`revisarConstanciaFiscal(empresaId, coincide, motivo?)`:**
  - **si no coincide,** el motivo es obligatorio. En la misma transacción:
    - el documento pasa a `CORRECCION_REQUERIDA`;
    - la Empresa pasa a REQUIERE_CAMBIOS con `motivo_rechazo`;
    - se crean el historial (`CORRECCION_DATOS`, «La constancia fiscal no coincide») y el correo por la cola;
    - la bitácora lleva el motivo.
- **`solicitarCorreccion`:** solo desde PENDIENTE; valida asunto y mensaje.
- **`enviarCambioDesdeAprobada(empresaId, mensaje, pedirCsfNueva)`:**
  - solo con `pedirCsfNueva` se reinicia la CSF;
  - el correo dice si hay que adjuntar otra.
- **`suspenderEmpresa`:**
  - desde APROBADA, o desde REQUIERE_CAMBIOS con `primeraAprobacionAt`;
  - guarda `estatusAntesDeSuspension`;
  - borra solo una CSF sin revisar.
- **`reactivarEmpresa`:**
  - **SUSPENDIDA:** vuelve a `estatusAntesDeSuspension` (APROBADA si falta) sin tocar la CSF, y limpia el origen.
  - **RECHAZADA:** pasa a REQUIERE_CAMBIOS y reinicia la CSF.
  - **En los dos:** `motivo_rechazo`, historial (`AVISO_GENERAL`) y correo según el destino.
- **`rechazarEmpresa`:** valida el motivo con el mismo tope.

## Pantallas

- **`RevisionWizardClient.tsx`** recibe `acciones` (calculadas en la página) y `faltantesAprobar`:
  - botones según `acciones`;
  - «Registrar discrepancia» abre un modal con motivo;
  - el modal de rechazo explica que la escuela puede reabrir;
  - el de reactivación dice a qué estado vuelve;
  - el de cambios tiene la casilla de CSF y se cierra al confirmar;
  - el de suspensión ya no dice «perderá su acceso público».
- **`TableRowAcciones.tsx`** recibe `puedeSuspender`.
- **`inicio/page.tsx`:**
  - la aprobada ve «La escuela levantó la suspensión» con el motivo, si es el último mensaje y tiene menos de 30
    días;
  - en revisión no hay enlace de edición.
- **`perfil-empresa/page.tsx`:** en PENDIENTE, «Tu solicitud está en revisión…».
- **`PublicHelpCenter.tsx`:** todos los requisitos.

## Pruebas

- **Unitarias:** la matriz, `accionesAdminEmpresa`, `faltantesParaAprobar`, las acciones del admin (cada
  transición, motivos, CSF), la edición en PENDIENTE, la ficha, la lista y el panel.
- **Integración con PostgreSQL:**
  - discrepancia en una operación;
  - suspender y levantar en los dos orígenes, con la CSF validada intacta;
  - reabrir un rechazo;
  - aprobar con faltantes.
