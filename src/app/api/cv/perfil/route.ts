import { RolUsuario } from "@prisma/client";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { leerContenidoCV, respuestaNoEncontrado, respuestaPdf } from "@/lib/cv/archivoCV";

export const dynamic = "force-dynamic";

/** RN-POS-05 (DEC-042): el CV del perfil, solo para su dueño. El perfil público `/p` lo agrega KAN-39 (DEC-059). */
export async function GET() {
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false, exigirVerificado: false });
    const estudiante = usuario?.rol === RolUsuario.ESTUDIANTE ? usuario.estudiante : null;
    if (!estudiante?.cvArchivoId || estudiante.usuarioId !== usuario?.id) return respuestaNoEncontrado();

    const contenido = await leerContenidoCV(estudiante.cvArchivoId);
    return contenido ? respuestaPdf(contenido) : respuestaNoEncontrado();
}
