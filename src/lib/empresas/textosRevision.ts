// RN-EMP-05, RN-EMP-10, RN-EMP-18 (KAN-36): los textos de cada decisión de la escuela sobre una empresa. El
// motivo lo escribe el admin; la empresa lo ve en su panel y en el correo, nunca el nombre del admin. Sin
// dependencias. Textos provisionales (fila 11 de «Detalles por definir»).

export const MAX_CARACTERES_MOTIVO_REVISION = 1000;
export const MAX_CARACTERES_ASUNTO_REVISION = 150;

/** Asunto del historial cuando la escuela levanta una suspensión y la empresa vuelve a APROBADA. */
export const ASUNTO_SUSPENSION_LEVANTADA = "Se levantó la suspensión";
/** Días que la empresa aprobada ve en su panel el motivo con el que se levantó su suspensión. */
export const DIAS_AVISO_SUSPENSION_LEVANTADA = 30;

/** El último mensaje de la escuela, si es el de la suspensión levantada y aún no pasan los 30 días. */
export function avisoSuspensionLevantadaVigente<T extends { asunto: string; createdAt: Date }>(ultimo: T | undefined, ahora = new Date()): T | null {
    if (!ultimo || ultimo.asunto !== ASUNTO_SUSPENSION_LEVANTADA) return null;
    return ahora.getTime() - ultimo.createdAt.getTime() < DIAS_AVISO_SUSPENSION_LEVANTADA * 86_400_000 ? ultimo : null;
}

export type AvisoRevision = { historial: { asunto: string; tipo: "CORRECCION_DATOS" | "RECHAZO" | "SUSPENSION" | "AVISO_GENERAL" }; correo: { asunto: string; titulo: string; mensaje: string; tipoColor: "SUCCESS" | "WARNING" | "DANGER" | "INFO" } };

const DUDAS = "Si tienes dudas, comunícate con Vinculación de la UT Chetumal.";
/** RN-EMP-08, RN-POS-06 (KAN-37): lo que pasa con sus vacantes y sus candidatos mientras corrige. */
const VACANTES_EN_CORRECCIONES = "Mientras tanto tus vacantes abiertas quedan pausadas. Puedes marcar candidatos «En revisión», rechazarlos o cerrar una vacante, pero no seleccionar. Cuando la escuela apruebe tu cuenta, reabre tus vacantes desde «Mis Vacantes».";

export function avisoRechazo(motivo: string): AvisoRevision {
    return {
        historial: { asunto: "Solicitud no aprobada", tipo: "RECHAZO" },
        correo: {
            asunto: "Actualización sobre tu cuenta - Joby", titulo: "Tu solicitud no fue aprobada", tipoColor: "DANGER",
            mensaje: `La escuela no aprobó tu solicitud por el siguiente motivo:\n\n"${motivo}"\n\nSi la escuela decide reabrirla, te avisaremos para que corrijas tus datos. ${DUDAS}`,
        },
    };
}

export function avisoSuspension(motivo: string): AvisoRevision {
    return {
        historial: { asunto: "Cuenta suspendida", tipo: "SUSPENSION" },
        correo: {
            asunto: "AVISO IMPORTANTE: Cuenta suspendida", titulo: "Tu cuenta fue suspendida", tipoColor: "DANGER",
            mensaje: `La escuela suspendió tu cuenta por el siguiente motivo:\n\n"${motivo}"\n\nTus vacantes abiertas se pausaron y no reciben postulaciones, y mientras tanto no puedes ver a tus candidatos. Si la suspensión no se levanta en 30 días, tus vacantes se cerrarán y Joby avisará a cada candidato en proceso. ${DUDAS}`,
        },
    };
}

export function avisoDiscrepancia(motivo: string): AvisoRevision {
    return {
        historial: { asunto: "La constancia fiscal no coincide", tipo: "CORRECCION_DATOS" },
        correo: {
            asunto: "Acción requerida: tu constancia fiscal no coincide", titulo: "Tu constancia fiscal no coincide", tipoColor: "WARNING",
            mensaje: `Al revisar tu Constancia de Situación Fiscal encontramos lo siguiente:\n\n"${motivo}"\n\nCorrige tus datos si hace falta, adjunta una constancia nueva y vuelve a enviar tu solicitud.`,
        },
    };
}

export function avisoCambiosAprobada(motivo: string, pedirCsfNueva: boolean): AvisoRevision {
    const csf = pedirCsfNueva
        ? "Realiza los ajustes solicitados, adjunta una Constancia de Situación Fiscal nueva y vuelve a enviar tu solicitud."
        : "Realiza los ajustes solicitados y vuelve a enviar tu solicitud. Tu constancia fiscal sigue validada, salvo que cambies tu RFC o tu razón social: en ese caso tendrás que adjuntar una nueva.";
    return {
        historial: { asunto: "Acción Requerida: Cambios en tu cuenta aprobada", tipo: "CORRECCION_DATOS" },
        correo: {
            asunto: "Acción Requerida: Cambios en tu cuenta", titulo: "Necesitamos que actualices tu información", tipoColor: "WARNING",
            mensaje: `Tu cuenta verificada debe pasar nuevamente por revisión.\n\n"${motivo}"\n\n${csf}\n\n${VACANTES_EN_CORRECCIONES}`,
        },
    };
}

/** RN-EMP-10 (DEC-022, DEC-063): el aviso depende de a dónde vuelve la empresa. */
export function avisoReactivacion(desde: "RECHAZADA" | "SUSPENDIDA", hacia: "APROBADA" | "REQUIERE_CAMBIOS", motivo: string): AvisoRevision {
    if (desde === "RECHAZADA") {
        return {
            historial: { asunto: "Reabrimos tu solicitud", tipo: "AVISO_GENERAL" },
            correo: {
                asunto: "Reabrimos tu solicitud en Joby", titulo: "Puedes corregir tu solicitud", tipoColor: "INFO",
                mensaje: `${motivo}\n\nTu solicitud volvió a correcciones. Corrige tus datos, adjunta una Constancia de Situación Fiscal nueva y vuelve a enviarla.`,
            },
        };
    }
    if (hacia === "APROBADA") {
        return {
            historial: { asunto: ASUNTO_SUSPENSION_LEVANTADA, tipo: "AVISO_GENERAL" },
            correo: {
                asunto: "Se levantó la suspensión de tu cuenta - Joby", titulo: "Tu cuenta vuelve a estar activa", tipoColor: "SUCCESS",
                mensaje: `${motivo}\n\nTu empresa vuelve a estar verificada. Tus vacantes siguen pausadas: reábrelas desde «Mis Vacantes» cuando quieras.`,
            },
        };
    }
    return {
        historial: { asunto: "Se levantó la suspensión: termina tus correcciones", tipo: "AVISO_GENERAL" },
        correo: {
            asunto: "Se levantó la suspensión de tu cuenta - Joby", titulo: "Termina tus correcciones", tipoColor: "INFO",
            mensaje: `${motivo}\n\nTu cuenta vuelve a correcciones. Termina de ajustar tu perfil y vuelve a enviar tu solicitud. Si habías subido una constancia fiscal que aún no se revisaba, súbela de nuevo.`,
        },
    };
}
