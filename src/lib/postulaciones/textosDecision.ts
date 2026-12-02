import { EstatusPostulacion } from "@prisma/client";
import { ETIQUETA_ESTATUS_POSTULACION } from "@/lib/vacanteEstatus";

/**
 * Textos de las decisiones de la empresa sobre una candidatura (RN-POS-08, RN-POS-11, DEC-030, DEC-040). Ningún
 * aviso, correo ni respuesta muestra el nombre interno de un estado (HZ-54): se usan las etiquetas que ve el
 * estudiante («En revisión», «Seleccionada», «No seleccionada»).
 */

/** RN-POS-08 (DEC-030): lo que Joby le dice al estudiante seleccionado, junto con el mensaje de la empresa. */
export const AVISO_SELECCION = "La empresa quiere continuar contigo y te contactará para los siguientes pasos.";

/** Título del aviso de selección en la campana y en el correo. Provisional: lo decide el PM (2026-11-09). */
export const TITULO_SELECCION = "Una empresa quiere continuar contigo";

/** RN-POS-11 (DEC-040): lo que Joby envía cuando la empresa no escribe mensaje. */
export const MENSAJES_PREDETERMINADOS: Partial<Record<EstatusPostulacion, string>> = {
    [EstatusPostulacion.EN_REVISION]: "La empresa está revisando tu postulación",
    [EstatusPostulacion.RECHAZADA]: "Gracias por tu interés. En esta ocasión la empresa decidió continuar con otros candidatos",
};

/** RN-POS-11: el mensaje es opcional en «En revisión» y al rechazar; en lo demás (seleccionar) es obligatorio. */
export function mensajeObligatorio(estatus: EstatusPostulacion): boolean {
    return MENSAJES_PREDETERMINADOS[estatus] === undefined;
}

/** Título del aviso y del correo al estudiante cuando la empresa decide (sin nombres internos). */
export function tituloDecision(estatus: EstatusPostulacion): string {
    switch (estatus) {
        case EstatusPostulacion.EN_REVISION:
            return "Tu postulación está en revisión";
        case EstatusPostulacion.ACEPTADA:
            return TITULO_SELECCION;
        case EstatusPostulacion.RECHAZADA:
            return "Actualización de tu postulación";
        default:
            return `Tu postulación: ${ETIQUETA_ESTATUS_POSTULACION[estatus]}`;
    }
}

/** Lo que ve la empresa al guardar una decisión (texto provisional, KAN-41). */
export function confirmacionDecision(estatus: EstatusPostulacion): string {
    return `Candidatura actualizada: ${ETIQUETA_ESTATUS_POSTULACION[estatus]}.`;
}

/** Lo que ve la empresa al seleccionar (texto provisional, KAN-41). */
export const CONFIRMACION_SELECCION =
    "Candidato seleccionado. En su expediente ya ves su correo y, si lo registró, su teléfono.";

/** Aviso del modal de la empresa al seleccionar (RN-POS-08, texto del spec). */
export const AVISO_SELECCIONAR_FUERA_DE_JOBY =
    "Selecciona a quien quieras contactar para seguir el proceso fuera de Joby. Es definitivo.";
