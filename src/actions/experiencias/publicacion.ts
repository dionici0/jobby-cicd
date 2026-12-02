"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerOCrearPerfilComunidad } from "@/actions/comunidad/helpers";
import { revalidatePath } from "next/cache";
import { formatearFechaGuardada } from "@/lib/fechasChetumal";
import { AVISO_CUENTA_NO_DISPONIBLE, SELECT_VISIBILIDAD_EMPRESA, empresaVisible } from "@/lib/cuentas/visibilidad";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

/**
 * Publicación voluntaria de una tarjeta de logro en el muro de comunidad.
 * Regla Inviolable: Confirmar una experiencia NUNCA la publica automáticamente.
 * Solo el estudiante puede decidir compartirla, sin revelar evidencias privadas.
 */
export async function publicarTarjetaLogroAction(input: {
    experienciaId: number;
    mensajePersonal?: string;
}) {
    // La tarjeta de logro presume una insignia: necesita la comunidad y las acreditaciones (DEC-090)
    if (!estaEncendido("comunidad") || !estaEncendido("acreditaciones")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo los estudiantes pueden publicar tarjetas de logros." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "Perfil social no disponible." };
    }

    if (!perfilInfo.perfil.presenciaSocialActiva) {
        return {
            success: false,
            error: "Debes activar tu presencia social en Configuración para poder compartir logros en el muro de la comunidad."
        };
    }

    const exp = await prisma.experienciaEstudiante.findUnique({
        where: { id: input.experienciaId },
        include: { empresa: { select: { nombre_comercial: true, ...SELECT_VISIBILIDAD_EMPRESA } } }
    });

    if (!exp || exp.estudianteId !== usuario.estudiante.id) {
        return { success: false, error: "La experiencia no existe o no te pertenece." };
    }

    // RN-GEN-05: el texto del logro nombra a la empresa; si ya no se muestra, no se publica.
    if (exp.empresa && !empresaVisible(exp.empresa)) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    const nombreEmpresa = exp.empresa?.nombre_comercial || exp.empresaNombreExterno || "Empresa";
    const fechaInicioStr = formatearFechaGuardada(exp.fechaInicio, "mesAnio");
    const fechaFinStr = exp.esActual
        ? "Presente"
        : (exp.fechaFin ? formatearFechaGuardada(exp.fechaFin, "mesAnio") : "");

    // Mensaje descriptivo del logro profesional
    let textoCuerpo = (input.mensajePersonal || "").trim();
    if (!textoCuerpo) {
        textoCuerpo = `¡Muy orgulloso de compartir que concluí mi estadía como ${exp.puestoFuncion} en ${nombreEmpresa} y obtuve mi Insignia Oficial Verificada! 🎓✨`;
        if (exp.comentarioEmpresa) {
            textoCuerpo += `\n\n"${exp.comentarioEmpresa}"`;
        } else if (exp.aportacionLogro) {
            textoCuerpo += `\n\n"${exp.aportacionLogro}"`;
        }
    }

    // Si ya tenía una publicación activa, reactivar o actualizar
    const publicacionPrevia = await prisma.publicacion.findFirst({
        where: { experienciaId: exp.id }
    });

    let publicacionId: number;

    if (publicacionPrevia) {
        const pub = await prisma.publicacion.update({
            where: { id: publicacionPrevia.id },
            data: {
                contenido: textoCuerpo,
                activa: true,
                ocultaPorModeracion: false
            }
        });
        publicacionId = pub.id;
    } else {
        const nuevaPub = await prisma.publicacion.create({
            data: {
                autorPerfilId: perfilInfo.perfil.id,
                creadoPorUsuarioId: usuario.id,
                empresaId: null, // Publicación estudiantil
                contenido: textoCuerpo,
                audiencia: "COMUNIDAD_JOBY",
                experienciaId: exp.id,
                activa: true
            }
        });
        publicacionId = nuevaPub.id;
    }

    await prisma.experienciaEstudiante.update({
        where: { id: exp.id },
        data: { compartidaEnMuro: true }
    });

    revalidatePath("/perfil");
    revalidatePath("/comunidad");

    return {
        success: true,
        publicacionId,
        mensaje: "¡Logro compartido con éxito en el muro de la comunidad!"
    };
}

/**
 * Retira la tarjeta de logro del muro comunitario sin eliminar el registro del currículum personal.
 */
export async function retirarTarjetaLogroAction(input: { experienciaId: number }) {
    // Quitar lo ya publicado sigue disponible con la comunidad apagada (RN-GEN-01): con las acreditaciones encendidas,
    // la estadía compartida se ve en el perfil público de la empresa, y el estudiante debe poder retirarla
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "No autorizado." };
    }

    const exp = await prisma.experienciaEstudiante.findUnique({
        where: { id: input.experienciaId }
    });

    if (!exp || exp.estudianteId !== usuario.estudiante.id) {
        return { success: false, error: "Experiencia no encontrada." };
    }

    await prisma.publicacion.updateMany({
        where: { experienciaId: exp.id },
        data: { activa: false }
    });

    await prisma.experienciaEstudiante.update({
        where: { id: exp.id },
        data: { compartidaEnMuro: false }
    });

    revalidatePath("/perfil");
    revalidatePath("/comunidad");

    return {
        success: true,
        mensaje: "La tarjeta de logro fue retirada del muro comunitario."
    };
}
