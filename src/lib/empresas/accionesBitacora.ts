// RN-EMP-12, RN-EMP-16 (DEC-021, DEC-050): acciones de la bitácora sobre la cuenta de una empresa
// (`objetivoTipo = EMPRESA`). Sin dependencias, para que el historial no arrastre el correo.

export const ACCION_CORREO_CAMBIADO = "EMPRESA_CORREO_CAMBIADO";
export const ACCION_NOMBRE_COMERCIAL_CAMBIADO = "EMPRESA_NOMBRE_COMERCIAL_CAMBIADO";
export const ACCION_CSF_REVISADA = "CSF_REVISADA";
export const ACCION_CSF_DESCARGADA = "CSF_DESCARGADA";
export const ACCION_CSF_BORRADA_SIN_ENVIAR = "CSF_BORRADA_SIN_ENVIAR";
// DEC-092: el admin corrige la ubicación o el contacto (antes y después, solo lo que cambió) y la empresa aprobada edita
// su perfil público (actor EMPRESA; en las imágenes, su huella)
export const ACCION_DATOS_EMPRESA_CORREGIDOS = "EMPRESA_DATOS_CORREGIDOS";
export const ACCION_PERFIL_PUBLICO_EDITADO = "EMPRESA_PERFIL_PUBLICO_EDITADO";

// RN-ADM-07 (KAN-47): el envío de la solicitud (actor EMPRESA) y los cambios de estado que hace la escuela. Antes y
// después llevan el estado de la empresa (`estatus`).
export const ACCION_SOLICITUD_ENVIADA = "SOLICITUD_ENVIADA";
export const ACCION_EMPRESA_APROBADA = "EMPRESA_APROBADA";
export const ACCION_EMPRESA_RECHAZADA = "EMPRESA_RECHAZADA";
export const ACCION_EMPRESA_CORRECCIONES_PEDIDAS = "EMPRESA_CORRECCIONES_PEDIDAS";
export const ACCION_EMPRESA_SUSPENDIDA = "EMPRESA_SUSPENDIDA";
export const ACCION_EMPRESA_REACTIVADA = "EMPRESA_REACTIVADA";
