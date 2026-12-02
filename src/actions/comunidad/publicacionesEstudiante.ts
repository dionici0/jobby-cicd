"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { AVISO_SIN_PRESENCIA_SOCIAL, obtenerOCrearPerfilComunidad, puedePublicarEnComunidad } from "@/actions/comunidad/helpers";
import { revalidatePath } from "next/cache";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

export async function crearPublicacionEstudianteAction(input: {
    contenido: string;
    audiencia?: "COMUNIDAD_JOBY" | "PUBLICA";
}) {
    if (!estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo los estudiantes registrados pueden realizar publicaciones estudiantiles." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "No se identificó su perfil de estudiante." };
    }

    if (!puedePublicarEnComunidad(perfilInfo)) {
        return { success: false, error: AVISO_SIN_PRESENCIA_SOCIAL };
    }

    const contenidoLimpio = (input.contenido || "").trim();
    if (contenidoLimpio.length < 10) {
        return { success: false, error: "La publicación debe tener al menos 10 caracteres." };
    }

    if (contenidoLimpio.length > 2000) {
        return { success: false, error: "La publicación no puede superar los 2000 caracteres." };
    }

    const publicacion = await prisma.publicacion.create({
        data: {
            autorPerfilId: perfilInfo.perfil.id,
            creadoPorUsuarioId: usuario.id,
            empresaId: null, // Publicación estudiantil
            contenido: contenidoLimpio,
            audiencia: input.audiencia || "COMUNIDAD_JOBY",
            vacanteId: null,
            activa: true
        }
    });

    revalidatePath("/comunidad");
    revalidatePath("/empresa/comunidad");

    return {
        success: true,
        publicacionId: publicacion.id,
        mensaje: "¡Publicación compartida con la comunidad Joby!"
    };
}
