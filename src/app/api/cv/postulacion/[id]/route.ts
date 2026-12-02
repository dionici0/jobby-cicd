import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { decodeId } from "@/lib/utils/hash";
import { SELECT_VISIBILIDAD_ESTUDIANTE } from "@/lib/cuentas/visibilidad";
import { leerContenidoCV, respuestaNoEncontrado, respuestaPdf } from "@/lib/cv/archivoCV";
import {
    estudianteOcultoAlLector, filtroLectorPostulacion, lectorDePostulacion, lectorPuedeVer,
} from "@/lib/postulaciones/accesoPostulacion";

export const dynamic = "force-dynamic";

/**
 * RN-POS-05 (DEC-042): el CV con que se envió una postulación. Lo abren la empresa de la vacante (con las reglas
 * del expediente), el estudiante y un admin; para cualquier otro, la dirección no existe.
 */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
    const { id } = await context.params;
    const postulacionId = decodeId(id);
    if (!postulacionId) return respuestaNoEncontrado();

    const usuario = await getUsuarioAutenticado({ incluirDetalles: false, exigirVerificado: false });
    const lector = usuario ? lectorDePostulacion(usuario) : null;
    if (!lector) return respuestaNoEncontrado();

    const ahora = new Date();
    const postulacion = await prisma.postulacion.findFirst({
        where: { id: postulacionId, ...filtroLectorPostulacion(lector, ahora) },
        select: {
            estatus: true, editableHasta: true, motivoResolucion: true, canceladaAt: true, cvArchivoId: true,
            estudiante: { select: SELECT_VISIBILIDAD_ESTUDIANTE },
        },
    });
    if (!postulacion?.cvArchivoId || !lectorPuedeVer(lector, postulacion, ahora) ||
        estudianteOcultoAlLector(lector, postulacion.estudiante)) {
        return respuestaNoEncontrado();
    }

    const contenido = await leerContenidoCV(postulacion.cvArchivoId);
    return contenido ? respuestaPdf(contenido) : respuestaNoEncontrado();
}
