"use server";

import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import {
    PUBLICACION_DE_AUTOR_VISIBLE, SELECT_AUTOR_PUBLICACION, autorPublicacionVisible, obtenerOCrearPerfilComunidad,
    rutaMuroComunidad,
} from "./helpers";
import {
    AVISO_CUENTA_NO_DISPONIBLE, SELECT_VISIBILIDAD_EMPRESA, SELECT_VISIBILIDAD_ESTUDIANTE, USUARIO_NO_DISPONIBLE,
    empresaVisible, estudianteVisible,
} from "@/lib/cuentas/visibilidad";
import { revisarLimiteFrecuencia } from "@/lib/comunidad/limiteFrecuencia";
import { AVISO_SUSPENDIDA_EN_COMUNIDAD, permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { crearNotificacion } from "@/lib/notificaciones/crearNotificacion";
import { logger } from "@/lib/logger";
import { enlacePerfilPublico } from "@/lib/perfilPublico/enlace";
import { ACCION_PUBLICACION_RETIRADA, ACTOR_ADMIN, OBJETIVO_PUBLICACION, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";
import { encodeId } from "@/lib/hash";

/** Los dos muros y, si es de una empresa, su perfil público, que lista sus últimas publicaciones. */
function revalidarMuros(empresaId: number | null) {
    revalidatePath("/comunidad");
    revalidatePath("/empresa/comunidad");
    if (empresaId) revalidatePath(`/perfil-publico-empresa/${encodeId(empresaId)}`);
}

const crearPublicacionSchema = z.object({
    contenido: z.string().min(5, "El contenido debe tener al menos 5 caracteres").max(2000, "Máximo 2,000 caracteres"),
    audiencia: z.enum(["COMUNIDAD_JOBY", "PUBLICA"]).default("COMUNIDAD_JOBY"),
    vacanteId: z.number().int().positive().optional().nullable(),
});

/**
 * Crea una publicación corporativa autorizada (solo empresas aprobadas en Fase 1).
 */
export async function crearPublicacionEmpresaAction(input: {
    contenido: string;
    audiencia?: "COMUNIDAD_JOBY" | "PUBLICA";
    vacanteId?: number | null;
}) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["EMPRESA"] });
        if (!usuario || !usuario.empresa) {
            return { error: "Solo los representantes de empresas pueden publicar en esta fase." };
        }

        if (usuario.empresa.estatus_verificacion !== "APROBADA") {
            return { error: "La empresa debe estar aprobada por Joby para publicar." };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "No se pudo resolver el perfil social de la empresa." };
        }

        const parsed = crearPublicacionSchema.safeParse(input);
        if (!parsed.success) {
            return { error: parsed.error.issues[0]?.message || "Datos inválidos." };
        }

        // Si se incluye una vacante, verificar que pertenezca a la empresa y esté ABIERTA
        if (parsed.data.vacanteId) {
            const vacante = await prisma.vacante.findUnique({
                where: { id: parsed.data.vacanteId }
            });

            if (!vacante || vacante.empresaId !== usuario.empresa.id) {
                return { error: "La vacante especificada no pertenece a tu empresa." };
            }

            if (vacante.estatus !== "ABIERTA") {
                return { error: "Solo puedes enlazar vacantes con estatus ABIERTA." };
            }
        }

        const publicacion = await prisma.publicacion.create({
            data: {
                autorPerfilId: resolved.perfil.id,
                creadoPorUsuarioId: usuario.id,
                empresaId: usuario.empresa.id,
                contenido: parsed.data.contenido.trim(),
                audiencia: parsed.data.audiencia,
                vacanteId: parsed.data.vacanteId || null,
            }
        });

        revalidarMuros(usuario.empresa.id);

        return {
            success: true,
            mensaje: "Publicación creada exitosamente.",
            publicacion
        };
    } catch (error: any) {
        logger.error("Error al crear publicación:", error);
        return { error: "Ocurrió un error al procesar la publicación." };
    }
}

/**
 * Retira una publicación (borrado lógico para preservar integridad y auditoría).
 */
export async function retirarPublicacionAction(input: {
    publicacionId: number;
    motivo?: string;
}) {
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "No autorizado." };
        }

        const publicacion = await prisma.publicacion.findUnique({
            where: { id: input.publicacionId },
            select: {
                id: true, activa: true, empresaId: true, experienciaId: true, autorPerfil: { select: { estudianteId: true } },
            },
        });

        if (!publicacion) {
            return { error: "La publicación no existe." };
        }

        // La retira quien la publicó (la empresa dueña o el estudiante autor, como en su botón del muro) o un admin
        const esAdmin = usuario.rol === "ADMIN";
        const esDueno = publicacion.empresaId
            ? publicacion.empresaId === usuario.empresa?.id
            : !!usuario.estudiante && publicacion.autorPerfil?.estudianteId === usuario.estudiante.id;

        if (!esAdmin && !esDueno) {
            return { error: "No tienes permisos para retirar esta publicación." };
        }

        const motivoRetirada = input.motivo || (esAdmin ? "Retirada por administración" : "Retirada por el autor");
        await prisma.$transaction(async (tx) => {
            await tx.publicacion.update({
                where: { id: input.publicacionId },
                data: { activa: false, retiradaAt: new Date(), motivoRetirada },
            });
            // Si el autor retira su tarjeta de logro, su experiencia deja de marcarse como compartida (como al retirarla del
            // perfil). Si la retira un admin, sigue marcada: así no se ofrece volver a publicar lo que quitó la moderación.
            if (publicacion.experienciaId && esDueno) {
                await tx.experienciaEstudiante.update({
                    where: { id: publicacion.experienciaId }, data: { compartidaEnMuro: false },
                });
            }
            // RN-ADM-07 (DEC-050, KAN-47): lo que un admin retira de la comunidad queda en la bitácora
            if (esAdmin && !esDueno && usuario.admin) {
                await registrarEnBitacora(tx, {
                    actor: { tipo: ACTOR_ADMIN, adminId: usuario.admin.id }, accion: ACCION_PUBLICACION_RETIRADA,
                    objetivoTipo: OBJETIVO_PUBLICACION, objetivoId: publicacion.id, motivo: motivoRetirada,
                    antes: { activa: publicacion.activa }, despues: { activa: false },
                });
            }
        });

        revalidarMuros(publicacion.empresaId);
        if (publicacion.experienciaId && esDueno) revalidatePath("/perfil");

        return {
            success: true,
            mensaje: "Publicación retirada correctamente."
        };
    } catch (error: any) {
        logger.error("Error al retirar publicación:", error);
        return { error: "Ocurrió un error al retirar la publicación." };
    }
}

/**
 * Establece el estado de reacción (like) deseado (idempotente y atómico).
 * Mantiene el contador materializado Publicacion.conteoReacciones.
 */
export async function establecerReaccionAction(input: {
    publicacionId: number;
    meGusta: boolean;
}) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "Debes iniciar sesión para reaccionar a publicaciones." };
        }

        // RN-EMP-07 (DEC-026, DEC-064): una empresa suspendida no da «me gusta»; quitarlo sí puede
        if (input.meGusta && usuario.empresa && !permisosEmpresa(usuario.empresa).interactuarEnComunidad) {
            return { error: AVISO_SUSPENDIDA_EN_COMUNIDAD };
        }

        const rate = await revisarLimiteFrecuencia(usuario.id, "reaccion");
        if (!rate.permitido) {
            return { error: `Demasiadas reacciones. Intenta en ${rate.reintentarEnSegundos}s.` };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "Perfil social no disponible." };
        }

        const miPerfilId = resolved.perfil.id;
        const { publicacionId, meGusta } = input;

        const publicacion = await prisma.publicacion.findUnique({
            where: { id: publicacionId },
            select: {
                id: true, activa: true, ocultaPorModeracion: true, autorPerfilId: true, creadoPorUsuarioId: true,
                ...SELECT_AUTOR_PUBLICACION,
            },
        });

        if (!publicacion || !publicacion.activa || publicacion.ocultaPorModeracion) {
            return { error: "La publicación ya no está disponible." };
        }

        // RN-GEN-05: no se reacciona a la publicación de una cuenta que ya no se muestra; quitar la
        // reacción sí se puede, como dejar de seguir.
        if (meGusta && publicacion.autorPerfilId !== miPerfilId && !autorPublicacionVisible(publicacion)) {
            return { error: AVISO_CUENTA_NO_DISPONIBLE };
        }

        const esPropiaReaccion = publicacion.creadoPorUsuarioId === usuario.id;

        const resultado = await prisma.$transaction(async (tx) => {
            if (meGusta) {
                const existente = await tx.reaccionPublicacion.findUnique({
                    where: {
                        publicacionId_perfilId: { publicacionId, perfilId: miPerfilId },
                    },
                    select: { id: true },
                });
                if (existente) {
                    const current = await tx.publicacion.findUnique({
                        where: { id: publicacionId },
                        select: { conteoReacciones: true },
                    });
                    return current?.conteoReacciones ?? 0;
                }
                await tx.reaccionPublicacion.create({
                    data: { publicacionId, perfilId: miPerfilId },
                });
                const updated = await tx.publicacion.update({
                    where: { id: publicacionId },
                    data: { conteoReacciones: { increment: 1 } },
                    select: { conteoReacciones: true },
                });
                if (!esPropiaReaccion && publicacion.creadoPorUsuarioId !== null) {
                    await crearNotificacion(tx, {
                        usuarioId: publicacion.creadoPorUsuarioId,
                        tipo: "REACCION_PUBLICACION",
                        titulo: "Nueva reacción en tu publicación",
                        mensaje: "Alguien reaccionó a tu publicación.",
                        enlace: rutaMuroComunidad(!!publicacion.empresa),
                        datos: { publicacionId },
                        actorPerfilId: miPerfilId,
                    });
                }
                return updated.conteoReacciones;
            } else {
                const { count } = await tx.reaccionPublicacion.deleteMany({
                    where: { publicacionId, perfilId: miPerfilId },
                });
                if (count > 0) {
                    const updated = await tx.publicacion.update({
                        where: { id: publicacionId },
                        data: { conteoReacciones: { decrement: 1 } },
                        select: { conteoReacciones: true },
                    });
                    return updated.conteoReacciones;
                }
                const current = await tx.publicacion.findUnique({
                    where: { id: publicacionId },
                    select: { conteoReacciones: true },
                });
                return current?.conteoReacciones ?? 0;
            }
        });

        return {
            success: true,
            meGusta,
            conteoLikes: resultado,
        };
    } catch (error: any) {
        logger.error("Error al reaccionar a publicación:", error);
        return { error: "Ocurrió un error al procesar tu reacción." };
    }
}

const INCLUDE_LOGRO = {
    empresa: {
        select: {
            id: true,
            nombre_comercial: true,
            logo_url: true,
            ...SELECT_VISIBILIDAD_EMPRESA,
        }
    },
    estudiante: {
        select: {
            id: true,
            nombre: true,
            apellidoPaterno: true,
            apellidoMaterno: true,
            foto_perfil_url: true,
            carrera: { select: { nombre: true } },
            ...SELECT_VISIBILIDAD_ESTUDIANTE,
        }
    }
} satisfies Prisma.ExperienciaEstudianteInclude;

type LogroLeido = Prisma.ExperienciaEstudianteGetPayload<{ include: typeof INCLUDE_LOGRO }>;

/**
 * Datos de la tarjeta de logro. RN-GEN-05: la empresa que ya no se muestra sale como "Usuario no disponible"
 * (sin logo ni enlace) y el estudiante que ya no se muestra no se envía.
 */
function formatearLogro(experiencia: LogroLeido) {
    const { empresa, estudiante } = experiencia;
    const empresaOculta = !!empresa && !empresaVisible(empresa);
    return {
        id: experiencia.id,
        puestoFuncion: experiencia.puestoFuncion,
        tipo: experiencia.tipo,
        fechaInicio: experiencia.fechaInicio,
        fechaFin: experiencia.fechaFin,
        esActual: experiencia.esActual,
        actividades: experiencia.actividades,
        aportacionLogro: experiencia.aportacionLogro,
        habilidades: experiencia.habilidades,
        competenciasAcreditadas: experiencia.competenciasAcreditadas || [],
        ratingEmpresa: experiencia.ratingEmpresa,
        comentarioEmpresa: experiencia.comentarioEmpresa,
        acreditadaAt: experiencia.acreditadaAt,
        estatusConfirmacion: experiencia.estatusConfirmacion,
        empresaNombreExterno: empresaOculta ? USUARIO_NO_DISPONIBLE : experiencia.empresaNombreExterno,
        empresa: empresa && !empresaOculta ? {
            id: empresa.id,
            nombre_comercial: empresa.nombre_comercial,
            logo_url: empresa.logo_url,
            estatus_verificacion: empresa.estatus_verificacion,
        } : null,
        estudiante: estudiante && estudianteVisible(estudiante) ? {
            id: estudiante.id,
            nombre: estudiante.nombre,
            apellidoPaterno: estudiante.apellidoPaterno,
            apellidoMaterno: estudiante.apellidoMaterno,
            foto_perfil_url: estudiante.foto_perfil_url,
            carrera: estudiante.carrera,
        } : null,
    };
}

type AutorEstudianteLeido = {
    id: number;
    nombre: string;
    apellidoPaterno: string;
    foto_perfil_url: string | null;
    carrera: { nombre: string };
    perfil_publico: boolean;
};

/**
 * RN-GEN-03 (HZ-76): el nombre del autor lleva a su perfil público con el enlace firmado, solo si lo compartió; si no,
 * sería «Acceso Restringido». No se envía si compartió o no, solo el enlace.
 */
function autorEstudianteDelMuro(estudiante: AutorEstudianteLeido | null | undefined) {
    if (!estudiante) return null;
    const { perfil_publico, ...autor } = estudiante;
    return { ...autor, enlacePerfil: perfil_publico ? enlacePerfilPublico(estudiante.id) : null };
}

/**
 * Consulta el muro comunitario paginado por cursor aplicando la política común de lectura y exclusión de bloqueos.
 */
export async function obtenerMuroComunidadAction(input?: {
    filtro?: "TODO" | "SIGUIENDO" | "EMPRESAS";
    cursor?: number;
    limite?: number;
}) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA, publicaciones: [], siguienteCursor: null };
    try {
        const usuario = await getUsuarioAutenticado();
        const limite = input?.limite || 10;
        const filtro = input?.filtro || "TODO";

        let miPerfilId: number | null = null;
        let perfilesBloqueadosIds: number[] = [];
        let perfilesSeguidosIds: number[] = [];

        if (usuario) {
            const resolved = await obtenerOCrearPerfilComunidad(usuario);
            if (resolved) {
                miPerfilId = resolved.perfil.id;

                // Obtener IDs de perfiles con bloqueo bilateral
                const bloqueos = await prisma.bloqueo.findMany({
                    where: {
                        OR: [
                            { bloqueadorPerfilId: miPerfilId },
                            { bloqueadoPerfilId: miPerfilId },
                        ]
                    }
                });

                perfilesBloqueadosIds = bloqueos.map(b =>
                    b.bloqueadorPerfilId === miPerfilId ? b.bloqueadoPerfilId : b.bloqueadorPerfilId
                );

                if (filtro === "SIGUIENDO") {
                    const seguimientos = await prisma.seguimiento.findMany({
                        where: { seguidorPerfilId: miPerfilId },
                        select: { seguidoPerfilId: true }
                    });
                    perfilesSeguidosIds = seguimientos.map(s => s.seguidoPerfilId);
                }
            }
        }

        // Construir condiciones WHERE seguras
        const whereClause: any = {
            activa: true,
            ocultaPorModeracion: false,
        };

        // Exclusión de bloqueos
        if (perfilesBloqueadosIds.length > 0) {
            whereClause.autorPerfilId = { notIn: perfilesBloqueadosIds };
        }

        // RN-GEN-05: se ocultan las publicaciones de cuentas que ya no se muestran (las propias, nunca).
        whereClause.AND = [
            miPerfilId ? { OR: [{ autorPerfilId: miPerfilId }, PUBLICACION_DE_AUTOR_VISIBLE] } : PUBLICACION_DE_AUTOR_VISIBLE,
        ];
        // DEC-090: con las acreditaciones apagadas tampoco salen las tarjetas de logro ya publicadas
        if (!estaEncendido("acreditaciones")) whereClause.AND.push({ experienciaId: null });

        // Audiencia: si no está autenticado, solo publicaciones PUBLICA
        if (!usuario) {
            whereClause.audiencia = "PUBLICA";
        }

        // Aplicar filtro de pestaña
        if (filtro === "SIGUIENDO") {
            if (perfilesSeguidosIds.length === 0) {
                return { publicaciones: [], siguienteCursor: null };
            }
            whereClause.autorPerfilId = { in: perfilesSeguidosIds };
        }
        // «Empresas»: solo lo que publican las empresas (antes mostraba todo)
        if (filtro === "EMPRESAS") whereClause.empresaId = { not: null };

        const publicaciones = await prisma.publicacion.findMany({
            where: whereClause,
            take: limite + 1,
            cursor: input?.cursor ? { id: input.cursor } : undefined,
            skip: input?.cursor ? 1 : 0,
            orderBy: { createdAt: "desc" },
            include: {
                empresa: {
                    select: {
                        id: true,
                        nombre_comercial: true,
                        logo_url: true,
                        estatus_verificacion: true,
                    }
                },
                autorPerfil: {
                    include: {
                        estudiante: {
                            select: {
                                id: true,
                                nombre: true,
                                apellidoPaterno: true,
                                foto_perfil_url: true,
                                carrera: { select: { nombre: true } },
                                perfil_publico: true,
                            }
                        }
                    }
                },
                vacante: {
                    select: {
                        id: true,
                        titulo: true,
                        modalidad: true,
                        tipo_contrato: true,
                        estatus: true,
                    }
                },
                experiencia: { include: INCLUDE_LOGRO },
                reacciones: miPerfilId ? {
                    where: { perfilId: miPerfilId },
                    select: { id: true }
                } : false
            }
        });

        let siguienteCursor: number | null = null;
        if (publicaciones.length > limite) {
            // HZ-138: el cursor es la última publicación que sí se devuelve; con `skip: 1`, la página siguiente empieza
            // después de ella (antes se perdía una en cada página)
            publicaciones.pop();
            siguienteCursor = publicaciones[publicaciones.length - 1]?.id ?? null;
        }

        const formatted = publicaciones.map(p => ({
            id: p.id,
            contenido: p.contenido,
            audiencia: p.audiencia,
            createdAt: p.createdAt,
            empresa: p.empresa,
            autorEstudiante: autorEstudianteDelMuro(p.autorPerfil?.estudiante),
            vacante: p.vacante ? {
                id: p.vacante.id,
                titulo: p.vacante.titulo,
                modalidad: p.vacante.modalidad,
                tipo_contrato: p.vacante.tipo_contrato,
                estatus: p.vacante.estatus,
                disponible: p.vacante.estatus === "ABIERTA",
            } : null,
            experiencia: p.experiencia ? formatearLogro(p.experiencia) : null,
            conteoLikes: p.conteoReacciones,
            conteoComentarios: p.conteoComentarios,
            dioLike: miPerfilId ? (Array.isArray(p.reacciones) && p.reacciones.length > 0) : false,
            esMio: miPerfilId ? p.autorPerfilId === miPerfilId : false,
        }));

        return {
            publicaciones: formatted,
            siguienteCursor
        };
    } catch (error: any) {
        logger.error("Error al obtener muro comunitario:", error);
        return { error: "Ocurrió un error al cargar las publicaciones." };
    }
}

/**
 * Registra que un perfil compartió una publicación y notifica al autor.
 * Mantiene el contador materializado Publicacion.conteoCompartidos.
 */
export async function compartirPublicacionAction(input: {
    publicacionId: number;
    plataforma: "LINK_COPIADO" | "WHATSAPP" | "FACEBOOK" | "X" | "EMAIL" | "NATIVE_SHARE" | "OTRO";
}) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "Debes iniciar sesión para compartir." };
        }

        const rate = await revisarLimiteFrecuencia(usuario.id, "seguimiento");
        if (!rate.permitido) {
            return { error: `Demasiados compartidos. Intenta en ${rate.reintentarEnSegundos}s.` };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "Perfil social no disponible." };
        }

        const publicacion = await prisma.publicacion.findUnique({
            where: { id: input.publicacionId },
            select: {
                id: true, activa: true, ocultaPorModeracion: true, autorPerfilId: true, creadoPorUsuarioId: true,
                ...SELECT_AUTOR_PUBLICACION,
            },
        });

        if (!publicacion || !publicacion.activa || publicacion.ocultaPorModeracion) {
            return { error: "La publicación ya no está disponible." };
        }

        // RN-GEN-05: no se comparte la publicación de una cuenta que ya no se muestra.
        if (publicacion.autorPerfilId !== resolved.perfil.id && !autorPublicacionVisible(publicacion)) {
            return { error: AVISO_CUENTA_NO_DISPONIBLE };
        }

        await prisma.$transaction(async (tx) => {
            await tx.compartidoPublicacion.create({
                data: {
                    publicacionId: input.publicacionId,
                    actorPerfilId: resolved.perfil.id,
                    plataforma: input.plataforma,
                },
            });
            await tx.publicacion.update({
                where: { id: input.publicacionId },
                data: { conteoCompartidos: { increment: 1 } },
            });
            if (publicacion.creadoPorUsuarioId !== null && publicacion.creadoPorUsuarioId !== usuario.id) {
                await crearNotificacion(tx, {
                    usuarioId: publicacion.creadoPorUsuarioId,
                    tipo: "COMPARTO_PUBLICACION",
                    titulo: "Alguien compartió tu publicación",
                    mensaje: "Tu publicación fue compartida.",
                    enlace: rutaMuroComunidad(!!publicacion.empresa),
                    datos: { publicacionId: input.publicacionId },
                    actorPerfilId: resolved.perfil.id,
                });
            }
        });

        return { success: true };
    } catch (error: any) {
        logger.error("Error al compartir publicación:", error);
        return { error: "No se pudo registrar el compartido." };
    }
}

