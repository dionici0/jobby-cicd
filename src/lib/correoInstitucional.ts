export const DOMINIO_INSTITUCIONAL = "@utchetumal.edu.mx";
export const MENSAJE_CORREO_NO_INSTITUCIONAL = "Debes usar tu correo institucional @utchetumal.edu.mx.";

export type ResultadoCorreoInstitucional =
    | { ok: true; correoNormalizado: string }
    | { ok: false; mensaje: string };

export function validarCorreoInstitucional(correo: unknown): ResultadoCorreoInstitucional {
    if (typeof correo !== "string") {
        return { ok: false, mensaje: "Correo inválido." };
    }
    const limpio = correo.trim().toLowerCase();
    if (!limpio) {
        return { ok: false, mensaje: "Ingresa tu correo institucional." };
    }
    if (!limpio.endsWith(DOMINIO_INSTITUCIONAL)) {
        return { ok: false, mensaje: MENSAJE_CORREO_NO_INSTITUCIONAL };
    }
    if (limpio.includes(" ")) {
        return { ok: false, mensaje: "El correo no debe contener espacios." };
    }
    return { ok: true, correoNormalizado: limpio };
}

export function correoEsInstitucional(correo: string): boolean {
    return correo.trim().toLowerCase().endsWith(DOMINIO_INSTITUCIONAL);
}
