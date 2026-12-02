import { prisma } from "@/lib/prisma";
import { leerContenidoCV, respuestaNoEncontrado, respuestaPdf } from "@/lib/cv/archivoCV";
import { SELECT_VISIBILIDAD_ESTUDIANTE, estudianteVisible } from "@/lib/cuentas/visibilidad";
import { leerEnlacePerfilPublico } from "@/lib/perfilPublico/enlace";

export const dynamic = "force-dynamic";

/**
 * RN-GEN-03 (DEC-059, DEC-069): el CV del perfil público. Lo entrega solo si el estudiante compartió su perfil y su CV
 * y su cuenta está activa; si apaga «Compartir mi CV», esta dirección deja de servir. Para todos los demás casos, la
 * dirección no existe.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ enlace: string }> }) {
    const { enlace } = await params;
    const estudianteId = leerEnlacePerfilPublico(enlace);
    if (!estudianteId) return respuestaNoEncontrado();

    const estudiante = await prisma.estudiante.findUnique({
        where: { id: estudianteId },
        select: { perfil_publico: true, compartir_cv: true, cvArchivoId: true, ...SELECT_VISIBILIDAD_ESTUDIANTE },
    });
    if (!estudiante?.perfil_publico || !estudiante.compartir_cv || !estudiante.cvArchivoId || !estudianteVisible(estudiante)) {
        return respuestaNoEncontrado();
    }

    const contenido = await leerContenidoCV(estudiante.cvArchivoId);
    if (!contenido) return respuestaNoEncontrado();

    const respuesta = respuestaPdf(contenido);
    // DEC-072: como el perfil, el CV compartido no se indexa
    respuesta.headers.set("X-Robots-Tag", "noindex");
    return respuesta;
}
