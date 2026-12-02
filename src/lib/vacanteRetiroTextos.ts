/*
 * Textos y límites del retiro de una vacante por la escuela (RN-VAC-12, DEC-046). Sin dependencias, para que
 * los usen el servidor y la confirmación del panel. Provisionales salvo el mensaje al estudiante, que es el del
 * spec (fila 21 de «Detalles por definir»).
 */

/** Causa de conclusión de una vacante que retiró la escuela (`Vacante.causaConclusion`). */
export const CAUSA_RETIRO_ESCUELA = "RETIRADA_ESCUELA";

export const MAX_CARACTERES_MOTIVO_RETIRO = 500;

/** RN-VAC-12: lo que ven los candidatos de una vacante retirada; no dice por qué. */
export const MENSAJE_VACANTE_RETIRADA = "La vacante ya no está disponible. Te invitamos a seguir postulando.";

export const AVISO_VACANTE_YA_CONCLUIDA = "Esta vacante ya está concluida y no se puede retirar.";

/** El aviso a la empresa, por correo y para su campana, con el motivo que escribió la escuela. */
export function avisoRetiroEmpresa(titulo: string, motivo: string) {
    return {
        titulo: "La escuela retiró tu vacante",
        notificacion: `La escuela retiró tu vacante «${titulo}». Motivo: «${motivo}». La vacante quedó cerrada y no se puede reabrir.`,
        asunto: `La escuela retiró tu vacante: ${titulo}`,
        correo: `La escuela retiró tu vacante «${titulo}» por este motivo:\n\n«${motivo}»\n\nLa vacante quedó cerrada y no se puede reabrir. Los candidatos que esperaban respuesta recibieron «No seleccionada»; los que ya seleccionaste no cambian.\n\nSi tienes dudas, comunícate con Vinculación de la UT Chetumal.`,
    };
}
