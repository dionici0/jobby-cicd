"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { AVISO_SIN_PRESENCIA_SOCIAL, obtenerOCrearPerfilComunidad, puedePublicarEnComunidad } from "@/actions/comunidad/helpers";
import { revalidatePath } from "next/cache";
import { CategoriaPublicacionGrupo } from "@prisma/client";
import { PERFIL_VISIBLE } from "@/lib/cuentas/visibilidad";
import { ACCION_PUBLICACION_GRUPO_ELIMINADA, ACTOR_ADMIN, OBJETIVO_PUBLICACION_GRUPO, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

export async function obtenerMiGrupoCarreraAction(carreraIdParam?: number, categoriaFiltro?: CategoriaPublicacionGrupo) {
    if (!estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return { success: false, error: "No autenticado." };
    }

    let carreraId = carreraIdParam;

    if (!carreraId && usuario.estudiante) {
        carreraId = usuario.estudiante.carreraId;
    }

    if (!carreraId) {
        // Obtener la primera carrera disponible
        const primeraCarrera = await prisma.carrera.findFirst();
        if (!primeraCarrera) {
            return { success: false, error: "No hay carreras registradas en la institución." };
        }
        carreraId = primeraCarrera.id;
    }

    // Asegurar que el grupo existe
    let grupo = await prisma.grupoCarrera.findUnique({
        where: { carreraId },
        include: {
            carrera: true
        }
    });

    if (!grupo) {
        const carrera = await prisma.carrera.findUnique({ where: { id: carreraId } });
        if (!carrera) return { success: false, error: "Carrera no encontrada." };
        grupo = await prisma.grupoCarrera.create({
            data: {
                carreraId: carrera.id,
                descripcion: `Comunidad oficial de ${carrera.nombre} en la Universidad Tecnológica de Chetumal.`,
                reglas: "1. Respeto mutuo y compañerismo.\n2. Dudas y aportaciones pertinentes a la carrera.\n3. Sin enlaces spam o comerciales."
            },
            include: { carrera: true }
        });
    }

    const wherePublicaciones: any = {
        grupoId: grupo.id,
        activo: true,
        ocultoPorModeracion: false,
        // RN-GEN-05: se ocultan las publicaciones de cuentas que ya no se muestran, nunca las propias.
        autorPerfil: { OR: [PERFIL_VISIBLE, { estudiante: { usuarioId: usuario.id } }] }
    };

    if (categoriaFiltro) {
        wherePublicaciones.categoria = categoriaFiltro;
    }

    const publicaciones = await prisma.publicacionGrupoCarrera.findMany({
        where: wherePublicaciones,
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
            autorPerfil: {
                include: {
                    estudiante: {
                        select: {
                            nombre: true,
                            apellidoPaterno: true,
                            foto_perfil_url: true,
                            estatus_academico: true,
                            carrera: { select: { nombre: true } }
                        }
                    }
                }
            }
        }
    });

    const todasLasCarreras = await prisma.carrera.findMany({
        orderBy: { nombre: "asc" },
        select: { id: true, nombre: true }
    });

    const esMiCarrera = usuario.estudiante ? usuario.estudiante.carreraId === carreraId : false;

    return {
        success: true,
        grupo,
        publicaciones,
        todasLasCarreras,
        carreraActualId: carreraId,
        esMiCarrera,
        usuarioId: usuario.id
    };
}

export async function publicarEnGrupoCarreraAction(input: {
    grupoId: number;
    contenido: string;
    categoria?: CategoriaPublicacionGrupo;
}) {
    if (!estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo los estudiantes registrados de la carrera pueden publicar en este grupo." };
    }

    const grupo = await prisma.grupoCarrera.findUnique({
        where: { id: input.grupoId }
    });

    if (!grupo || !grupo.activo) {
        return { success: false, error: "El grupo de carrera no se encuentra activo." };
    }

    // Regla de pertenencia: Solo estudiantes de esa carrera (o que pertenezcan a la carrera)
    if (usuario.estudiante.carreraId !== grupo.carreraId) {
        return {
            success: false,
            error: "Solo los estudiantes inscritos o egresados de esta carrera pueden compartir publicaciones aquí."
        };
    }

    const contenidoLimpio = (input.contenido || "").trim();
    if (contenidoLimpio.length < 5) {
        return { success: false, error: "El mensaje debe contener al menos 5 caracteres." };
    }
    if (contenidoLimpio.length > 2500) {
        return { success: false, error: "El mensaje no puede exceder 2,500 caracteres." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "No se encontró el perfil de comunidad." };
    }
    if (!puedePublicarEnComunidad(perfilInfo)) {
        return { success: false, error: AVISO_SIN_PRESENCIA_SOCIAL };
    }

    const publicacion = await prisma.publicacionGrupoCarrera.create({
        data: {
            grupoId: grupo.id,
            autorPerfilId: perfilInfo.perfil.id,
            autorUsuarioId: usuario.id,
            categoria: input.categoria || "GENERAL",
            contenido: contenidoLimpio
        }
    });

    revalidatePath("/comunidad/carrera");

    return {
        success: true,
        publicacionId: publicacion.id,
        mensaje: "Publicación compartida con tus compañeros de carrera."
    };
}

export async function eliminarPublicacionGrupoAction(publicacionId: number) {
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return { success: false, error: "No autenticado." };
    }

    const publicacion = await prisma.publicacionGrupoCarrera.findUnique({
        where: { id: publicacionId }
    });

    if (!publicacion) {
        return { success: false, error: "Publicación no encontrada." };
    }

    if (publicacion.autorUsuarioId !== usuario.id && usuario.rol !== "ADMIN") {
        return { success: false, error: "No tienes permiso para eliminar esta publicación." };
    }

    await prisma.$transaction(async (tx) => {
        await tx.publicacionGrupoCarrera.update({
            where: { id: publicacionId },
            data: { activo: false }
        });
        // RN-ADM-07 (DEC-050, KAN-47): lo que un admin quita de la comunidad queda en la bitácora
        if (usuario.rol === "ADMIN" && publicacion.autorUsuarioId !== usuario.id && usuario.admin) {
            await registrarEnBitacora(tx, {
                actor: { tipo: ACTOR_ADMIN, adminId: usuario.admin.id }, accion: ACCION_PUBLICACION_GRUPO_ELIMINADA,
                objetivoTipo: OBJETIVO_PUBLICACION_GRUPO, objetivoId: publicacion.id,
                antes: { activo: publicacion.activo }, despues: { activo: false },
            });
        }
    });

    revalidatePath("/comunidad/carrera");
    return { success: true, mensaje: "Publicación eliminada." };
}
