import { prisma } from "@/lib/prisma";
import { crearIntencionPostular, esRutaInternaPermitida, intencionEsDe, leerIntencionPostular } from "@/lib/intentPostulacion";
import { SELECT_REQUISITOS_PARA_POSTULAR, perfilListoParaPostular } from "@/lib/perfilEstudiante";


/**
 * RN-CTA-16 (DEC-008): a dónde va un estudiante que acaba de verificar su cuenta con una vacante
 * guardada. Con el perfil listo, a la vacante; si no, a completar su perfil, con la promesa de
 * regresarlo a la vacante al terminar. Sin vacante guardada, `null`.
 */
export async function destinoTrasVerificar(usuarioId: number): Promise<string | null> {
    const intencion = await leerIntencionPostular();
    if (!intencionEsDe(intencion, usuarioId) || !esRutaInternaPermitida(intencion.redirect)) return null;

    const estudiante = await prisma.estudiante.findUnique({ where: { usuarioId }, select: SELECT_REQUISITOS_PARA_POSTULAR });
    if (!estudiante) return null;
    if (perfilListoParaPostular(estudiante)) return intencion.redirect;

    // La vacante pasa a ser de esta cuenta, con la promesa de regresarla al completar su perfil
    await crearIntencionPostular({ ...intencion, usuarioId, regresarAlCompletar: true });
    return "/perfil";
}
