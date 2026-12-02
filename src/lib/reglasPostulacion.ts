import { EstatusPostulacion } from "@prisma/client";

/** RN-POS-14 (DEC-041): días que una postulación terminada sigue en «Todas»; el filtro está en `misPostulaciones.ts`. */
export const DIAS_VISIBLES_ESTADO_TERMINAL = 30;

/** RN-CTA-12 (DEC-009): motivo de las postulaciones que se cancelaron porque el estudiante se dio de baja. */
export const MOTIVO_BAJA_ESTUDIANTE = "BAJA_ESTUDIANTE";
/** RN-CTA-11 (DEC-011): motivo de las postulaciones que se cancelaron porque la escuela desactivó la cuenta. */
export const MOTIVO_CUENTA_DESACTIVADA = "CUENTA_DESACTIVADA";

/** RN-POS-03: respuesta al intentar volver a enviar o reactivar una postulación cancelada con la cuenta. */
export const AVISO_CANCELADA_CON_LA_CUENTA = "Esta postulación se canceló cuando se cerró tu cuenta y ya no se puede volver a enviar.";

/**
 * RN-POS-03, RN-CTA-19: una postulación cancelada por la baja o la desactivación de la cuenta sigue
 * cancelada al reactivarla, aunque siguiera dentro de sus 5 minutos de gracia.
 */
export function canceladaConLaCuenta(postulacion: { estatus: EstatusPostulacion; motivoResolucion: string | null }): boolean {
    return postulacion.estatus === EstatusPostulacion.CANCELADA &&
        (postulacion.motivoResolucion === MOTIVO_BAJA_ESTUDIANTE || postulacion.motivoResolucion === MOTIVO_CUENTA_DESACTIVADA);
}

/** RN-POS-03 (DEC-038): bajo «Postulación cancelada» cuando ya pasaron sus 5 minutos. Texto provisional (KAN-54). */
export const AVISO_CANCELADA_FUERA_DE_GRACIA = "Ya no puedes volver a postularte a esta vacante.";

/** Qué ofrece la vacante al estudiante según su postulación. */
export type EstadoBotonPostular = "PUEDE_POSTULAR" | "YA_POSTULADO" | "CANCELADA" | "CANCELADA_CON_LA_CUENTA";

/**
 * RN-POS-03, RN-POS-04 (DEC-038, HZ-66): lo que el estudiante canceló dentro de sus 5 minutos se puede
 * volver a enviar; pasada la gracia, o si se canceló con la cuenta, ya no. El corte es el mismo de
 * `postularVacanteAction`: vuelve a postular solo mientras `editableHasta` siga en el futuro.
 */
export function estadoBotonPostular(
    postulacion: { estatus: EstatusPostulacion; motivoResolucion: string | null; editableHasta: Date } | null,
    ahora: Date = new Date(),
): EstadoBotonPostular {
    if (!postulacion) return "PUEDE_POSTULAR";
    if (postulacion.estatus !== EstatusPostulacion.CANCELADA) return "YA_POSTULADO";
    if (canceladaConLaCuenta(postulacion)) return "CANCELADA_CON_LA_CUENTA";
    return new Date(postulacion.editableHasta).getTime() > ahora.getTime() ? "PUEDE_POSTULAR" : "CANCELADA";
}

/**
 * Regla D01 y D04: una candidatura es visible para la empresa cuando ya terminó su periodo de gracia de 5
 * minutos y no está cancelada. RN-CTA-12: la que se canceló porque el estudiante se dio de baja se sigue
 * viendo, si la empresa ya la tenía (se canceló después de la gracia).
 * `editableHasta` es no nulo en el esquema; no hay sustitutos por fecha de creación.
 */
export function esCandidaturaVisibleParaEmpresa(
    postulacion: { estatus: EstatusPostulacion; editableHasta: Date; motivoResolucion?: string | null; canceladaAt?: Date | null },
    ahora: Date = new Date(),
): boolean {
    const editableHasta = new Date(postulacion.editableHasta).getTime();
    if (postulacion.estatus === EstatusPostulacion.CANCELADA) {
        return postulacion.motivoResolucion === MOTIVO_BAJA_ESTUDIANTE && !!postulacion.canceladaAt &&
            new Date(postulacion.canceladaAt).getTime() >= editableHasta;
    }
    return ahora.getTime() >= editableHasta;
}

export const MAX_CARACTERES_MENSAJE_POSTULACION = 1000;

export function validarMensajePostulacion(texto: unknown): { ok: true; limpio: string } | { ok: false; mensaje: string } {
    if (typeof texto !== "string") {
        return { ok: false, mensaje: "Mensaje inválido." };
    }
    const limpio = texto.trim();
    if (limpio.length === 0) {
        return { ok: false, mensaje: "El mensaje no puede estar vacío." };
    }
    if (limpio.length > MAX_CARACTERES_MENSAJE_POSTULACION) {
        return {
            ok: false,
            mensaje: `El mensaje supera el límite de ${MAX_CARACTERES_MENSAJE_POSTULACION} caracteres.`,
        };
    }
    return { ok: true, limpio };
}
