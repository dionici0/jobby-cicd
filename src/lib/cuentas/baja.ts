// RN-CTA-12, RN-CTA-19 (DEC-009, DEC-010): textos de la baja del estudiante. Son provisionales, por
// confirmar con el PM (fila 9 de "Detalles por definir").

/** Correo al darse de baja; `fechaLimite` es el último día para reactivar, en hora de Chetumal. */
export function correoBaja(fechaLimite: string): string {
    return [
        "Hola,",
        "Recibimos tu solicitud para dar de baja tu cuenta de Joby.",
        [
            "* Tu perfil ya no es visible para las empresas.",
            "* Tus postulaciones en proceso se cancelaron. Las empresas conservan las que ya habían recibido, sin tu nombre.",
            `* Tienes hasta el ${fechaLimite} para reactivar tu cuenta: inicia sesión y acepta el aviso que aparecerá. Tus postulaciones canceladas seguirán canceladas.`,
            "* Después de esa fecha se borran tu cuenta, tu perfil, tu CV, tus fotos y los documentos que compartiste. Tus mensajes, publicaciones y comentarios se conservan sin tu nombre. Para volver a Joby tendrás que registrarte de nuevo.",
        ].join("\n"),
        "Si no realizaste esta solicitud, inicia sesión cuanto antes para cancelar el proceso.",
    ].join("\n\n");
}

/** Correo al reactivar la cuenta dentro de los 15 días. */
export const CORREO_REACTIVACION_BAJA =
    "Hola,\n\nTu cuenta de Joby está activa de nuevo y ya puedes entrar normalmente.\n\n" +
    "Las postulaciones que se cancelaron con tu baja siguen canceladas y no se pueden volver a enviar. " +
    "Puedes postularte a otras vacantes cuando quieras.\n\n¡Bienvenido de nuevo!";
