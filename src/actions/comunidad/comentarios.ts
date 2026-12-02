"use server";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import {
    AVISO_SIN_PRESENCIA_SOCIAL, SELECT_AUTOR_PUBLICACION, autorPublicacionVisible, existeBloqueoBilateral,
    obtenerOCrearPerfilComunidad, puedePublicarEnComunidad, rutaMuroComunidad,
} from "@/actions/comunidad/helpers";
import { revalidatePath } from "next/cache";
import { revisarLimiteFrecuencia } from "@/lib/comunidad/limiteFrecuencia";
import { AVISO_SUSPENDIDA_EN_COMUNIDAD, permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { crearNotificacion } from "@/lib/notificaciones/crearNotificacion";
import {
    AVISO_CUENTA_NO_DISPONIBLE,
    SELECT_VISIBILIDAD_EMPRESA,
    SELECT_VISIBILIDAD_ESTUDIANTE,
    perfilVisible,
    SELECT_VISIBILIDAD_PERFIL,
} from "@/lib/cuentas/visibilidad";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

const INCLUDE_AUTOR_COMENTARIO = {
    autorPerfil: {
        include: {
            estudiante: {
                select: {
                    id: true,
                    nombre: true,
                    apellidoPaterno: true,
                    foto_perfil_url: true,
                    carrera: { select: { nombre: true } },
                    ...SELECT_VISIBILIDAD_ESTUDIANTE,
                }
            },
            empresa: {
                select: {
                    id: true,
                    nombre_comercial: true,
                    logo_url: true,
                    ...SELECT_VISIBILIDAD_EMPRESA,
                }
            }
        }
    }
} satisfies Prisma.ComentarioPublicacionInclude;

type ComentarioLeido = Prisma.ComentarioPublicacionGetPayload<{ include: typeof INCLUDE_AUTOR_COMENTARIO }>;

/**
 * RN-GEN-05 (PM, 2026-11-04): el comentario de una cuenta que ya no se muestra se queda, pero su autor sale
 * como "Usuario no disponible": sin nombre, foto ni datos del perfil. Los propios nunca se ocultan.
 */
function mostrarAutorComentario<T extends ComentarioLeido>(comentario: T, miUsuarioId: number | null) {
    const { autorPerfil } = comentario;
    const esMio = miUsuarioId !== null && comentario.autorUsuarioId === miUsuarioId;
    // RN-CTA-19: sin autor, la cuenta del estudiante se borró y el comentario se conserva como "Estudiante dado de baja"
    if (!autorPerfil || (!esMio && !perfilVisible(autorPerfil))) {
        return { ...comentario, autorPerfil: { noDisponible: true as const, dadoDeBaja: !autorPerfil, estudiante: null, empresa: null } };
    }
    const { estudiante, empresa } = autorPerfil;
    return {
        ...comentario,
        autorPerfil: {
            ...autorPerfil,
            noDisponible: false as const,
            dadoDeBaja: false,
            estudiante: estudiante ? {
                id: estudiante.id,
                nombre: estudiante.nombre,
                apellidoPaterno: estudiante.apellidoPaterno,
                foto_perfil_url: estudiante.foto_perfil_url,
                carrera: estudiante.carrera,
            } : null,
            empresa: empresa ? { id: empresa.id, nombre_comercial: empresa.nombre_comercial, logo_url: empresa.logo_url } : null,
        },
    };
}

/**
 * Publica un nuevo comentario en una publicación de la comunidad.
 * Si parentId es provisto, crea una respuesta (1 nivel de threading).
 * Mantiene el contador materializado Publicacion.conteoComentarios.
 */
export async function crearComentarioAction(input: {
    publicacionId: number;
    contenido: string;
    parentId?: number | null;
}) {
    if (!estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return { success: false, error: "Inicia sesión para comentar en la comunidad." };
    }

    // RN-EMP-07 (DEC-026, DEC-064): una empresa suspendida no comenta
    if (usuario.empresa && !permisosEmpresa(usuario.empresa).interactuarEnComunidad) {
        return { success: false, error: AVISO_SUSPENDIDA_EN_COMUNIDAD };
    }

    const rate = await revisarLimiteFrecuencia(usuario.id, "comentario");
    if (!rate.permitido) {
        return { success: false, error: `Demasiados comentarios. Intenta en ${rate.reintentarEnSegundos}s.` };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "No se pudo identificar su perfil." };
    }
    if (!puedePublicarEnComunidad(perfilInfo)) {
        return { success: false, error: AVISO_SIN_PRESENCIA_SOCIAL };
    }

    const limpio = (input.contenido || "").trim();
    if (limpio.length === 0) {
        return { success: false, error: "El comentario no puede estar vacío." };
    }

    if (limpio.length > 500) {
        return { success: false, error: "El comentario no puede superar los 500 caracteres." };
    }

    const pub = await prisma.publicacion.findUnique({
        where: { id: input.publicacionId },
        select: {
            id: true,
            autorPerfilId: true,
            creadoPorUsuarioId: true,
            activa: true,
            ocultaPorModeracion: true,
            ...SELECT_AUTOR_PUBLICACION,
        }
    });

    if (!pub || !pub.activa || pub.ocultaPorModeracion) {
        return { success: false, error: "La publicación no está disponible para interactuar." };
    }

    // RN-GEN-05: no se comenta la publicación de una cuenta que ya no se muestra (ni la de una cuenta borrada).
    if (pub.autorPerfilId === null || (pub.autorPerfilId !== perfilInfo.perfil.id && !autorPublicacionVisible(pub))) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    const bloqueado = await existeBloqueoBilateral(perfilInfo.perfil.id, pub.autorPerfilId);
    if (bloqueado) {
        return { success: false, error: "No es posible comentar debido a restricciones de privacidad." };
    }

    let parentData: { id: number; raizId: number | null; parentId: number | null; publicacionId: number; autorUsuarioId: number | null } | null = null;
    let autorPadreEsEmpresa = false;
    if (input.parentId) {
        const padre = await prisma.comentarioPublicacion.findUnique({
            where: { id: input.parentId },
            select: {
                id: true, raizId: true, parentId: true, publicacionId: true, autorUsuarioId: true,
                autorPerfil: { select: SELECT_VISIBILIDAD_PERFIL },
            },
        });
        if (!padre || padre.publicacionId !== pub.id) {
            return { success: false, error: "El comentario padre no pertenece a esta publicación." };
        }
        if (padre.parentId !== null) {
            return { success: false, error: "Solo se permite responder a comentarios raíz." };
        }
        // RN-GEN-05: no se responde a "Usuario no disponible".
        if (padre.autorUsuarioId !== usuario.id && !perfilVisible(padre.autorPerfil)) {
            return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
        }
        parentData = padre;
        autorPadreEsEmpresa = !!padre.autorPerfil?.empresa;
    }

    const raizIdFinal = parentData ? (parentData.raizId ?? parentData.id) : null;

    const comentario = await prisma.$transaction(async (tx) => {
        const nuevo = await tx.comentarioPublicacion.create({
            data: {
                publicacionId: pub.id,
                parentId: input.parentId ?? null,
                raizId: raizIdFinal,
                autorPerfilId: perfilInfo.perfil.id,
                autorUsuarioId: usuario.id,
                contenido: limpio,
                activo: true
            },
            include: INCLUDE_AUTOR_COMENTARIO
        });
        await tx.publicacion.update({
            where: { id: pub.id },
            data: { conteoComentarios: { increment: 1 } },
        });

        // RN-CTA-19: si el autor ya no existe (cuenta borrada), no hay a quién avisar
        const autorPadreId = parentData?.autorUsuarioId ?? null;
        if (input.parentId && autorPadreId !== null && autorPadreId !== usuario.id) {
            await crearNotificacion(tx, {
                usuarioId: autorPadreId,
                tipo: "RESPUESTA_COMENTARIO",
                titulo: "Nueva respuesta a tu comentario",
                mensaje: "Alguien respondió a tu comentario.",
                enlace: rutaMuroComunidad(autorPadreEsEmpresa),
                datos: { publicacionId: pub.id, comentarioId: nuevo.id },
                actorPerfilId: perfilInfo.perfil.id,
            });
        } else if (!input.parentId && pub.creadoPorUsuarioId !== null && pub.creadoPorUsuarioId !== usuario.id) {
            await crearNotificacion(tx, {
                usuarioId: pub.creadoPorUsuarioId,
                tipo: "COMENTARIO_PUBLICACION",
                titulo: "Nuevo comentario en tu publicación",
                mensaje: "Alguien comentó tu publicación.",
                enlace: rutaMuroComunidad(!!pub.empresa),
                datos: { publicacionId: pub.id, comentarioId: nuevo.id },
                actorPerfilId: perfilInfo.perfil.id,
            });
        }
        return nuevo;
    });

    revalidatePath("/comunidad");
    revalidatePath("/empresa/comunidad");

    return {
        success: true,
        comentario: mostrarAutorComentario(comentario, usuario.id)
    };
}

/**
 * Elimina un comentario (el autor del comentario o el autor de la publicación pueden hacerlo).
 * Si es raíz, desactiva también todas sus respuestas en cascada lógica.
 * Mantiene el contador materializado Publicacion.conteoComentarios.
 */
export async function eliminarComentarioAction(input: { comentarioId: number }) {
    if (!estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return { success: false, error: "No autorizado." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "Perfil no encontrado." };
    }

    const comentario = await prisma.comentarioPublicacion.findUnique({
        where: { id: input.comentarioId },
        select: {
            id: true,
            autorPerfilId: true,
            activo: true,
            parentId: true,
            publicacionId: true,
            publicacion: { select: { autorPerfilId: true } }
        }
    });

    if (!comentario) {
        return { success: false, error: "El comentario no existe." };
    }

    const esAutorComentario = comentario.autorPerfilId === perfilInfo.perfil.id;
    const esAutorPublicacion = comentario.publicacion.autorPerfilId === perfilInfo.perfil.id;

    if (!esAutorComentario && !esAutorPublicacion) {
        return { success: false, error: "No tienes permiso para eliminar este comentario." };
    }

    await prisma.$transaction(async (tx) => {
        const raices = comentario.parentId === null ? [comentario.id] : (comentario.parentId ? [comentario.parentId] : []);
        if (raices.length > 0) {
            const desactivados = await tx.comentarioPublicacion.updateMany({
                where: {
                    publicacionId: comentario.publicacionId,
                    activo: true,
                    OR: [
                        { id: { in: raices } },
                        { parentId: { in: raices } },
                    ],
                },
                data: { activo: false },
            });
            if (desactivados.count > 0) {
                await tx.publicacion.update({
                    where: { id: comentario.publicacionId },
                    data: { conteoComentarios: { decrement: desactivados.count } },
                });
            }
        } else {
            const result = await tx.comentarioPublicacion.updateMany({
                where: { id: comentario.id, activo: true },
                data: { activo: false },
            });
            if (result.count > 0) {
                await tx.publicacion.update({
                    where: { id: comentario.publicacionId },
                    data: { conteoComentarios: { decrement: 1 } },
                });
            }
        }
    });

    revalidatePath("/comunidad");
    revalidatePath("/empresa/comunidad");

    return { success: true, mensaje: "Comentario eliminado." };
}

/**
 * Consulta los comentarios activos de una publicación con paginación cursor-based.
 * Devuelve comentarios raíz con sus respuestas (lazy: solo las primeras 2 por hilo).
 * Si el total de respuestas en una publicación excede el cap, se hace un groupBy
 * para conocer el conteo real por hilo y la UI puede cargar más bajo demanda.
 */
const MAX_RESPUESTAS_INICIALES = 50;
const RESPUESTAS_VISIBLES_POR_RAIZ = 2;

export async function obtenerComentariosPublicacionAction(input: {
    publicacionId: number;
    cursor?: number;
    limite?: number;
}) {
    if (!estaEncendido("comunidad")) return { comentarios: [], siguienteCursor: null };
    const limite = input.limite ?? 10;
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false });
    const miUsuarioId = usuario?.id ?? null;

    const raices = await prisma.comentarioPublicacion.findMany({
        where: {
            publicacionId: input.publicacionId,
            activo: true,
            ocultoPorModeracion: false,
            parentId: null,
        },
        take: limite + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        skip: input.cursor ? 1 : 0,
        orderBy: { createdAt: "asc" },
        include: INCLUDE_AUTOR_COMENTARIO,
    });

    let siguienteCursor: number | null = null;
    if (raices.length > limite) {
        const next = raices.pop();
        siguienteCursor = next ? next.id : null;
    }

    const raicesIds = raices.map(r => r.id);

    if (raicesIds.length === 0) {
        return { comentarios: [], siguienteCursor };
    }

    const respuestasRaw = await prisma.comentarioPublicacion.findMany({
        where: {
            publicacionId: input.publicacionId,
            activo: true,
            ocultoPorModeracion: false,
            parentId: { in: raicesIds },
        },
        orderBy: { createdAt: "asc" },
        take: MAX_RESPUESTAS_INICIALES + 1,
        include: INCLUDE_AUTOR_COMENTARIO,
    });

    const hayOverflow = respuestasRaw.length > MAX_RESPUESTAS_INICIALES;
    const respuestasLimitadas = hayOverflow
        ? respuestasRaw.slice(0, MAX_RESPUESTAS_INICIALES)
        : respuestasRaw;

    const conteosPorRaiz: Record<number, number> = {};
    if (hayOverflow) {
        const grupos = await prisma.comentarioPublicacion.groupBy({
            by: ["parentId"],
            where: {
                publicacionId: input.publicacionId,
                activo: true,
                ocultoPorModeracion: false,
                parentId: { in: raicesIds },
            },
            _count: { _all: true },
        });
        for (const g of grupos) {
            if (g.parentId !== null) conteosPorRaiz[g.parentId] = g._count._all;
        }
    }

    const respuestasPorRaiz = new Map<number, typeof respuestasLimitadas>();
    for (const r of respuestasLimitadas) {
        if (r.parentId === null) continue;
        const lista = respuestasPorRaiz.get(r.parentId) ?? [];
        lista.push(r);
        respuestasPorRaiz.set(r.parentId, lista);
    }

    const comentarios = raices.map(r => {
        const todasDelRaiz = respuestasPorRaiz.get(r.id) ?? [];
        const totalReal = hayOverflow
            ? (conteosPorRaiz[r.id] ?? todasDelRaiz.length)
            : todasDelRaiz.length;
        return {
            ...mostrarAutorComentario(r, miUsuarioId),
            respuestas: todasDelRaiz.slice(0, RESPUESTAS_VISIBLES_POR_RAIZ).map(resp => mostrarAutorComentario(resp, miUsuarioId)),
            totalRespuestas: totalReal,
            respuestasRestantes: Math.max(0, totalReal - RESPUESTAS_VISIBLES_POR_RAIZ),
        };
    });

    return { comentarios, siguienteCursor };
}

/**
 * Carga más respuestas de un hilo específico (paginación cursor-based).
 * Usado por la UI cuando el usuario hace click en "Ver N respuestas más".
 */
export async function obtenerMasRespuestasHiloAction(input: {
    parentId: number;
    publicacionId: number;
    cursor?: number;
    limite?: number;
}) {
    if (!estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA, respuestas: [], siguienteCursor: null };
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return { success: false, error: "No autorizado.", respuestas: [], siguienteCursor: null };
    }

    const limite = input.limite ?? 10;

    const parent = await prisma.comentarioPublicacion.findUnique({
        where: { id: input.parentId },
        select: {
            id: true,
            parentId: true,
            publicacionId: true,
            publicacion: { select: { autorPerfilId: true, activa: true, ocultaPorModeracion: true, audiencia: true } },
        },
    });

    if (!parent || parent.publicacionId !== input.publicacionId) {
        return { success: false, error: "Comentario no encontrado.", respuestas: [], siguienteCursor: null };
    }

    if (parent.parentId !== null) {
        return { success: false, error: "Solo se pueden cargar respuestas de comentarios raíz.", respuestas: [], siguienteCursor: null };
    }

    if (!parent.publicacion.activa || parent.publicacion.ocultaPorModeracion) {
        return { success: false, error: "La publicación no está disponible.", respuestas: [], siguienteCursor: null };
    }

    if (parent.publicacion.audiencia === "PUBLICA") {
    } else {
        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { success: false, error: "Perfil no disponible.", respuestas: [], siguienteCursor: null };
        }
        // RN-CTA-19: la publicación de una cuenta borrada ya no se muestra
        const autorPerfilId = parent.publicacion.autorPerfilId;
        const bloqueado = autorPerfilId === null || await existeBloqueoBilateral(resolved.perfil.id, autorPerfilId);
        if (bloqueado) {
            return { success: false, error: "No autorizado.", respuestas: [], siguienteCursor: null };
        }
    }

    const respuestas = await prisma.comentarioPublicacion.findMany({
        where: {
            parentId: input.parentId,
            publicacionId: input.publicacionId,
            activo: true,
            ocultoPorModeracion: false,
        },
        take: limite + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        skip: input.cursor ? 1 : 0,
        orderBy: { createdAt: "asc" },
        include: INCLUDE_AUTOR_COMENTARIO,
    });

    let siguienteCursor: number | null = null;
    if (respuestas.length > limite) {
        const next = respuestas.pop();
        siguienteCursor = next ? next.id : null;
    }

    return {
        success: true,
        respuestas: respuestas.map(r => mostrarAutorComentario(r, usuario.id)),
        siguienteCursor,
    };
}
