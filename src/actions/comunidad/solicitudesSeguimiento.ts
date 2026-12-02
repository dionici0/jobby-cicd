"use server";

import { logger } from "@/lib/logger";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { existeBloqueoBilateral, obtenerOCrearPerfilComunidad, rutaMuroComunidad } from "./helpers";
import { revisarLimiteFrecuencia } from "@/lib/comunidad/limiteFrecuencia";
import { crearNotificacion } from "@/lib/notificaciones/crearNotificacion";
import { AVISO_CUENTA_NO_DISPONIBLE, PERFIL_VISIBLE, perfilVisible, SELECT_VISIBILIDAD_PERFIL } from "@/lib/cuentas/visibilidad";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";
import { urlPerfilPublico } from "@/lib/perfilPublico/enlace";

/**
 * HZ-106: el aviso lleva al perfil público de quien manda la solicitud, donde están «Aceptar» y «Rechazar», si lo
 * compartió. Si no, el aviso va sin enlace: antes llevaba a `/p/<id del perfil de comunidad>`, que da 404.
 */
function enlaceSolicitante(usuario: { estudiante: { id: number; perfil_publico: boolean } | null }): string | undefined {
    return usuario.estudiante?.perfil_publico ? urlPerfilPublico(usuario.estudiante.id) : undefined;
}

/**
 * Envía una solicitud de seguimiento a otro perfil (estudiante o empresa).
 * Si ya existe un seguimiento directo, no crea solicitud.
 */
export async function enviarSolicitudSeguimientoAction(input: {
    receptorPerfilId: number;
    mensaje?: string;
}) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "No autorizado. Sesión inválida." };
        }

        const rate = await revisarLimiteFrecuencia(usuario.id, "seguimiento");
        if (!rate.permitido) {
            return { error: `Demasiadas solicitudes. Intenta en ${rate.reintentarEnSegundos}s.` };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "Tu cuenta no tiene un perfil social asignado." };
        }

        const miPerfilId = resolved.perfil.id;
        const { receptorPerfilId, mensaje } = input;

        if (miPerfilId === receptorPerfilId) {
            return { error: "No puedes enviarte una solicitud a ti mismo." };
        }

        const perfilDestino = await prisma.perfilComunidad.findUnique({
            where: { id: receptorPerfilId },
            select: { id: true, ...SELECT_VISIBILIDAD_PERFIL },
        });

        if (!perfilDestino) {
            return { error: "El perfil destino no existe." };
        }

        // RN-GEN-05: no se pide seguir a una cuenta que ya no se muestra.
        if (!perfilVisible(perfilDestino)) {
            return { error: AVISO_CUENTA_NO_DISPONIBLE };
        }

        const bloqueado = await existeBloqueoBilateral(miPerfilId, receptorPerfilId);
        if (bloqueado) {
            return { error: "No es posible enviar solicitud debido a restricciones de privacidad." };
        }

        const seguimientoExistente = await prisma.seguimiento.findUnique({
            where: {
                seguidorPerfilId_seguidoPerfilId: {
                    seguidorPerfilId: miPerfilId,
                    seguidoPerfilId: receptorPerfilId,
                },
            },
            select: { id: true },
        });
        if (seguimientoExistente) {
            return { error: "Ya sigues a este perfil." };
        }

        const mensajeLimpio = mensaje?.trim();
        if (mensajeLimpio && mensajeLimpio.length > 200) {
            return { error: "El mensaje no puede superar los 200 caracteres." };
        }

        const solicitud = await prisma.solicitudSeguimiento.upsert({
            where: {
                solicitantePerfilId_receptorPerfilId: {
                    solicitantePerfilId: miPerfilId,
                    receptorPerfilId,
                },
            },
            create: {
                solicitantePerfilId: miPerfilId,
                receptorPerfilId,
                mensaje: mensajeLimpio || null,
                estatus: "PENDIENTE",
            },
            update: {
                estatus: "PENDIENTE",
                mensaje: mensajeLimpio || null,
                respondidaAt: null,
            },
        });

        const receptorPerfil = await prisma.perfilComunidad.findUnique({
            where: { id: receptorPerfilId },
            include: {
                estudiante: { select: { usuarioId: true } },
                empresa: { select: { usuarioId: true } },
            },
        });
        const receptorUsuarioId = receptorPerfil?.estudiante?.usuarioId ?? receptorPerfil?.empresa?.usuarioId;
        if (receptorUsuarioId && receptorUsuarioId !== usuario.id) {
            await prisma.$transaction(async (tx) => {
                await crearNotificacion(tx, {
                    usuarioId: receptorUsuarioId,
                    tipo: "SOLICITUD_SEGUIMIENTO",
                    titulo: "Nueva solicitud de seguimiento",
                    mensaje: "Alguien quiere seguirte y ver tus próximas publicaciones.",
                    enlace: enlaceSolicitante(usuario),
                    datos: { solicitudId: solicitud.id, solicitantePerfilId: miPerfilId },
                    actorPerfilId: miPerfilId,
                });
            });
        }

        revalidatePath("/comunidad");

        return {
            success: true,
            solicitudId: solicitud.id,
            mensaje: "Solicitud de seguimiento enviada.",
        };
    } catch (error: any) {
        logger.error("Error al enviar solicitud de seguimiento:", error);
        return { error: "Ocurrió un error al procesar la solicitud." };
    }
}

/**
 * Responde una solicitud de seguimiento. Si se acepta, crea el Seguimiento
 * efectivo dentro de la misma transacción.
 */
export async function responderSolicitudSeguimientoAction(input: {
    solicitudId: number;
    aceptar: boolean;
}) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "No autorizado. Sesión inválida." };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "Tu cuenta no tiene un perfil social asignado." };
        }

        const miPerfilId = resolved.perfil.id;
        const { solicitudId, aceptar } = input;

        const solicitud = await prisma.solicitudSeguimiento.findUnique({
            where: { id: solicitudId },
            select: {
                id: true,
                receptorPerfilId: true,
                solicitantePerfilId: true,
                estatus: true,
                solicitante: { select: SELECT_VISIBILIDAD_PERFIL },
            },
        });

        if (!solicitud) {
            return { error: "La solicitud no existe." };
        }
        if (solicitud.receptorPerfilId !== miPerfilId) {
            return { error: "Solo el receptor puede responder esta solicitud." };
        }
        if (solicitud.estatus !== "PENDIENTE") {
            return { error: `La solicitud ya fue ${solicitud.estatus.toLowerCase()}.` };
        }
        // RN-GEN-05: no se acepta a una cuenta que ya no se muestra (rechazarla sí se puede).
        if (aceptar && !perfilVisible(solicitud.solicitante)) {
            return { error: AVISO_CUENTA_NO_DISPONIBLE };
        }

        await prisma.$transaction(async (tx) => {
            await tx.solicitudSeguimiento.update({
                where: { id: solicitud.id },
                data: {
                    estatus: aceptar ? "ACEPTADA" : "RECHAZADA",
                    respondidaAt: new Date(),
                },
            });
            if (aceptar) {
                await tx.seguimiento.upsert({
                    where: {
                        seguidorPerfilId_seguidoPerfilId: {
                            seguidorPerfilId: solicitud.solicitantePerfilId,
                            seguidoPerfilId: solicitud.receptorPerfilId,
                        },
                    },
                    create: {
                        seguidorPerfilId: solicitud.solicitantePerfilId,
                        seguidoPerfilId: solicitud.receptorPerfilId,
                    },
                    update: {},
                });
            }
        });

        if (aceptar) {
            const solicitantePerfil = await prisma.perfilComunidad.findUnique({
                where: { id: solicitud.solicitantePerfilId },
                include: {
                    estudiante: { select: { usuarioId: true } },
                    empresa: { select: { usuarioId: true } },
                },
            });
            const solicitanteUsuarioId = solicitantePerfil?.estudiante?.usuarioId ?? solicitantePerfil?.empresa?.usuarioId;
            if (solicitanteUsuarioId && solicitanteUsuarioId !== usuario.id) {
                await prisma.$transaction(async (tx) => {
                    await crearNotificacion(tx, {
                        usuarioId: solicitanteUsuarioId,
                        tipo: "SOLICITUD_SEGUIMIENTO_ACEPTADA",
                        titulo: "Tu solicitud fue aceptada",
                        mensaje: "Aceptaron tu solicitud. Ahora puedes ver sus próximas publicaciones.",
                        enlace: rutaMuroComunidad(!!solicitantePerfil?.empresa),
                        datos: { receptorPerfilId: solicitud.receptorPerfilId },
                        actorPerfilId: miPerfilId,
                    });
                });
            }
        }

        revalidatePath("/comunidad");

        return {
            success: true,
            mensaje: aceptar ? "Solicitud aceptada." : "Solicitud rechazada.",
        };
    } catch (error: any) {
        logger.error("Error al responder solicitud de seguimiento:", error);
        return { error: "Ocurrió un error al procesar la respuesta." };
    }
}

/**
 * Cancela una solicitud de seguimiento pendiente (solo el solicitante).
 */
export async function cancelarSolicitudSeguimientoAction(input: { solicitudId: number }) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "No autorizado. Sesión inválida." };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "Tu cuenta no tiene un perfil social asignado." };
        }

        const miPerfilId = resolved.perfil.id;
        const { solicitudId } = input;

        const solicitud = await prisma.solicitudSeguimiento.findUnique({
            where: { id: solicitudId },
            select: {
                id: true,
                solicitantePerfilId: true,
                estatus: true,
            },
        });

        if (!solicitud) {
            return { error: "La solicitud no existe." };
        }
        if (solicitud.solicitantePerfilId !== miPerfilId) {
            return { error: "Solo el solicitante puede cancelar." };
        }
        if (solicitud.estatus !== "PENDIENTE") {
            return { error: `No se puede cancelar una solicitud ${solicitud.estatus.toLowerCase()}.` };
        }

        await prisma.solicitudSeguimiento.update({
            where: { id: solicitud.id },
            data: { estatus: "CANCELADA", respondidaAt: new Date() },
        });

        revalidatePath("/comunidad");

        return { success: true, mensaje: "Solicitud cancelada." };
    } catch (error: any) {
        logger.error("Error al cancelar solicitud de seguimiento:", error);
        return { error: "Ocurrió un error al cancelar." };
    }
}

/**
 * Lista las solicitudes de seguimiento recibidas por el usuario autenticado,
 * con paginación cursor-based.
 */
export async function obtenerSolicitudesSeguimientoRecibidasAction(input?: {
    cursor?: number;
    limite?: number;
}) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA, solicitudes: [], siguienteCursor: null };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "No autorizado.", solicitudes: [], siguienteCursor: null };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { solicitudes: [], siguienteCursor: null };
        }

        const limite = input?.limite ?? 20;
        const solicitudes = await prisma.solicitudSeguimiento.findMany({
            where: {
                receptorPerfilId: resolved.perfil.id,
                estatus: "PENDIENTE",
                // RN-GEN-05: no aparecen solicitantes que ya no se muestran.
                solicitante: PERFIL_VISIBLE,
            },
            take: limite + 1,
            cursor: input?.cursor ? { id: input.cursor } : undefined,
            skip: input?.cursor ? 1 : 0,
            orderBy: { createdAt: "desc" },
            include: {
                solicitante: {
                    select: {
                        id: true,
                        estudiante: {
                            select: {
                                id: true,
                                nombre: true,
                                apellidoPaterno: true,
                                foto_perfil_url: true,
                                carrera: { select: { nombre: true } },
                            },
                        },
                        empresa: {
                            select: {
                                id: true,
                                nombre_comercial: true,
                                logo_url: true,
                            },
                        },
                    },
                },
            },
        });

        let siguienteCursor: number | null = null;
        if (solicitudes.length > limite) {
            // HZ-138: el cursor es la última solicitud que sí se devuelve; con `skip: 1`, la siguiente página empieza después
            solicitudes.pop();
            siguienteCursor = solicitudes[solicitudes.length - 1]?.id ?? null;
        }

        return { success: true, solicitudes, siguienteCursor };
    } catch (error: any) {
        logger.error("Error al obtener solicitudes de seguimiento:", error);
        return { error: "Error al cargar solicitudes.", solicitudes: [], siguienteCursor: null };
    }
}

/**
 * Estado de relación completo entre el usuario activo y un perfil destino.
 * Incluye seguimiento directo, solicitud pendiente enviada/recibida y bloqueos.
 */
export async function obtenerEstadoRelacionCompletoAction(destinoPerfilId: number) {
    if (!estaEncendido("comunidad")) return { siguiendo: false, bloqueadoPorMi: false, meTieneBloqueado: false, esMismoPerfil: false, solicitudEnviada: false, solicitudRecibida: false };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return {
                siguiendo: false,
                bloqueadoPorMi: false,
                meTieneBloqueado: false,
                esMismoPerfil: false,
                solicitudEnviada: false,
                solicitudRecibida: false,
            };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return {
                siguiendo: false,
                bloqueadoPorMi: false,
                meTieneBloqueado: false,
                esMismoPerfil: false,
                solicitudEnviada: false,
                solicitudRecibida: false,
            };
        }

        const miPerfilId = resolved.perfil.id;
        if (miPerfilId === destinoPerfilId) {
            return {
                siguiendo: false,
                bloqueadoPorMi: false,
                meTieneBloqueado: false,
                esMismoPerfil: true,
                solicitudEnviada: false,
                solicitudRecibida: false,
            };
        }

        const [seguimiento, solicitudMiDireccion, bloqueoEmitido, bloqueoRecibido] = await Promise.all([
            prisma.seguimiento.findUnique({
                where: {
                    seguidorPerfilId_seguidoPerfilId: {
                        seguidorPerfilId: miPerfilId,
                        seguidoPerfilId: destinoPerfilId,
                    },
                },
                select: { id: true },
            }),
            prisma.solicitudSeguimiento.findFirst({
                where: {
                    OR: [
                        { solicitantePerfilId: miPerfilId, receptorPerfilId: destinoPerfilId },
                        { solicitantePerfilId: destinoPerfilId, receptorPerfilId: miPerfilId },
                    ],
                    estatus: "PENDIENTE",
                },
                select: { id: true, solicitantePerfilId: true },
            }),
            prisma.bloqueo.findUnique({
                where: {
                    bloqueadorPerfilId_bloqueadoPerfilId: {
                        bloqueadorPerfilId: miPerfilId,
                        bloqueadoPerfilId: destinoPerfilId,
                    },
                },
                select: { id: true },
            }),
            prisma.bloqueo.findUnique({
                where: {
                    bloqueadorPerfilId_bloqueadoPerfilId: {
                        bloqueadorPerfilId: destinoPerfilId,
                        bloqueadoPerfilId: miPerfilId,
                    },
                },
                select: { id: true },
            }),
        ]);

        const solicitudEnviada = !!solicitudMiDireccion && solicitudMiDireccion.solicitantePerfilId === miPerfilId;
        const solicitudRecibida = !!solicitudMiDireccion && solicitudMiDireccion.solicitantePerfilId === destinoPerfilId;

        return {
            siguiendo: seguimiento !== null,
            bloqueadoPorMi: bloqueoEmitido !== null,
            meTieneBloqueado: bloqueoRecibido !== null,
            esMismoPerfil: false,
            solicitudEnviada,
            solicitudRecibida,
            solicitudId: solicitudMiDireccion?.id ?? null,
        };
    } catch (error: any) {
        logger.error("Error al obtener estado de relación completo:", error);
        return {
            siguiendo: false,
            bloqueadoPorMi: false,
            meTieneBloqueado: false,
            esMismoPerfil: false,
            solicitudEnviada: false,
            solicitudRecibida: false,
        };
    }
}



