"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerOCrearPerfilComunidad, existeBloqueoBilateral } from "@/actions/comunidad/helpers";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { sendEmail } from "@/lib/mail";
import { emitirNuevoMensaje, emitirEventoPerfil } from "@/lib/chatPubSub";
import { obtenerSolicitudesContactoAction } from "@/actions/chat/solicitudes";
import {
    AVISO_CUENTA_NO_DISPONIBLE,
    SELECT_VISIBILIDAD_EMPRESA,
    SELECT_VISIBILIDAD_ESTUDIANTE,
    perfilVisible,
    SELECT_VISIBILIDAD_PERFIL,
} from "@/lib/cuentas/visibilidad";
import { urlDeLaApp } from "@/lib/urlApp";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

// HZ-99: del documento adjunto, el navegador solo recibe sus datos; el archivo se baja por
// /api/chat/documentos/[id]/descargar, que revisa el permiso y que la cuenta se muestre.
const SELECT_DOCUMENTO_EN_MENSAJE = {
    id: true, tipo: true, titulo: true, archivoNombre: true, archivoMime: true, archivoPesoBytes: true,
} as const;

export interface EnviarMensajeInput {
    conversacionId: number;
    cuerpo: string;
    claveIdempotencia: string;
    documentoPermisoId?: number;
}

/**
 * Envía un mensaje en una conversación activa con orden monotónico garantizado e idempotencia estricta.
 */
export async function enviarMensajeAction(input: EnviarMensajeInput) {
    if (!estaEncendido("chat")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return { success: false, error: "No autorizado. Inicie sesión para enviar mensajes." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "No se pudo identificar su perfil." };
    }

    const claveIdempotencia = (input.claveIdempotencia || "").trim();
    if (!claveIdempotencia) {
        return { success: false, error: "Se requiere una clave de idempotencia válida para la entrega confiable." };
    }

    const cuerpoLimpio = (input.cuerpo || "").trim();
    if (cuerpoLimpio.length === 0 && !input.documentoPermisoId) {
        return { success: false, error: "El mensaje no puede estar vacío." };
    }

    if (cuerpoLimpio.length > 2000) {
        return { success: false, error: "El mensaje excede el límite máximo de 2000 caracteres." };
    }

    // 1. Verificar existencia e idempotencia previa antes de abrir transacción pesada
    const mensajeExistente = await prisma.mensaje.findUnique({
        where: {
            conversacionId_claveIdempotencia: {
                conversacionId: input.conversacionId,
                claveIdempotencia: claveIdempotencia
            }
        },
        include: {
            documentoPermiso: {
                include: {
                    documento: { select: SELECT_DOCUMENTO_EN_MENSAJE }
                }
            }
        }
    });

    if (mensajeExistente) {
        // Idempotencia: Retornamos el mensaje ya persistido sin fallar ni duplicar
        return {
            success: true,
            duplicado: true,
            mensaje: mensajeExistente
        };
    }

    // 2. Verificar conversación y membresía
    const conversacion = await prisma.conversacion.findUnique({
        where: { id: input.conversacionId },
        include: {
            participantes: {
                include: { perfil: { select: SELECT_VISIBILIDAD_PERFIL } }
            }
        }
    });

    if (!conversacion) {
        return { success: false, error: "La conversación no existe." };
    }

    if (conversacion.estatus !== "ACTIVA") {
        return { success: false, error: `La conversación no admite nuevos mensajes porque se encuentra ${conversacion.estatus.toLowerCase()}.` };
    }

    const esParticipante = conversacion.participantes.some(p => p.perfilId === perfilInfo.perfil.id);
    if (!esParticipante) {
        return { success: false, error: "No tiene permisos para enviar mensajes en esta conversación." };
    }

    // Identificar a la contraparte para verificar bloqueos bilaterales
    const contraparte = conversacion.participantes.find(p => p.perfilId !== perfilInfo.perfil.id);
    // RN-GEN-05: no se escribe a una cuenta que ya no se muestra. RN-CTA-19: sin contraparte, su cuenta
    // se borró y la conversación solo queda como historial.
    if (!contraparte || !perfilVisible(contraparte.perfil)) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    const bloqueado = await existeBloqueoBilateral(perfilInfo.perfil.id, contraparte.perfilId);
    if (bloqueado) {
        return { success: false, error: "No se puede enviar mensajes a este perfil debido a un bloqueo de interacción." };
    }

    // Validar permiso de documento si aplica
    if (input.documentoPermisoId) {
        const permiso = await prisma.permisoDocumento.findUnique({
            where: { id: input.documentoPermisoId },
            include: { documento: true }
        });

        if (!permiso || permiso.conversacionId !== input.conversacionId) {
            return { success: false, error: "El documento compartido no pertenece a esta conversación." };
        }

        if (permiso.otorgadoPorPerfilId !== perfilInfo.perfil.id) {
            return { success: false, error: "No tiene autorización para adjuntar este documento." };
        }

        if (permiso.estatus !== "ACTIVO") {
            return { success: false, error: "El permiso sobre este documento se encuentra inactivo o revocado." };
        }
    }

    // 4. Transacción atómica: incremento de secuencia y creación del mensaje
    const ahora = new Date();
    try {
        const nuevoMensaje = await prisma.$transaction(async (tx) => {
            // Actualizar conversación incrementando secuencia
            const convActualizada = await tx.conversacion.update({
                where: { id: input.conversacionId },
                data: {
                    ultimaSecuencia: { increment: 1 },
                    ultimoMensajeAt: ahora
                },
                select: { ultimaSecuencia: true }
            });

            const secuenciaAsignada = convActualizada.ultimaSecuencia;

            const mensajeCreado = await tx.mensaje.create({
                data: {
                    conversacionId: input.conversacionId,
                    emisorPerfilId: perfilInfo.perfil.id,
                    emisorUsuarioId: usuario.id,
                    secuencia: secuenciaAsignada,
                    claveIdempotencia: claveIdempotencia,
                    cuerpo: cuerpoLimpio,
                    documentoPermisoId: input.documentoPermisoId || null
                },
                include: {
                    documentoPermiso: {
                        include: {
                            documento: { select: SELECT_DOCUMENTO_EN_MENSAJE }
                        }
                    }
                }
            });

            // Marcar lectura automática para el emisor
            await tx.participanteConversacion.update({
                where: {
                    conversacionId_perfilId: {
                        conversacionId: input.conversacionId,
                        perfilId: perfilInfo.perfil.id
                    }
                },
                data: {
                    ultimaLecturaSecuencia: secuenciaAsignada,
                    ultimaLecturaAt: ahora
                }
            });

            return mensajeCreado;
        });

        revalidatePath(`/mensajes/${input.conversacionId}`);
        revalidatePath("/mensajes");
        invalidarCacheBandeja();

        // Emitir evento SSE a los clientes suscritos a esta conversación
        emitirNuevoMensaje(input.conversacionId, nuevoMensaje.secuencia);

        // Notificar en tiempo real al canal personal de los participantes
        (async () => {
            try {
                const participantes = await prisma.participanteConversacion.findMany({
                    where: { conversacionId: input.conversacionId },
                    select: { perfilId: true }
                });
                participantes.forEach(p => {
                    emitirEventoPerfil(p.perfilId, {
                        tipo: "MENSAJE",
                        conversacionId: input.conversacionId,
                        secuencia: nuevoMensaje.secuencia,
                        timestamp: Date.now()
                    });
                });
            } catch (errPub) {
                console.error("Error al emitir evento de perfil:", errPub);
            }
        })();

        // Despachar notificación por correo si el destinatario no está activo
        (async () => {
            try {
                const participantes = await prisma.participanteConversacion.findMany({
                    where: { conversacionId: input.conversacionId },
                    include: {
                        perfil: {
                            include: {
                                estudiante: { include: { usuario: true } },
                                empresa: { include: { usuario: true } }
                            }
                        }
                    }
                });

                const destinatario = participantes.find(p => p.perfilId !== perfilInfo.perfil.id);
                if (destinatario) {
                    const ultimaAct = destinatario.ultimaLecturaAt;
                    const estaEnLinea = Boolean(ultimaAct && (Date.now() - new Date(ultimaAct).getTime() < 60000));

                    // RN-GEN-05: si quien escribe ya no se muestra (p. ej. una empresa suspendida), el correo
                    // no lo nombra; tampoco tiene caso llamar a una conversación que no se puede contestar.
                    const emisorVisible = perfilVisible(
                        conversacion.participantes.find(p => p.perfilId === perfilInfo.perfil.id)?.perfil,
                    );
                    if (!estaEnLinea && emisorVisible) {
                        const correoDestino = destinatario.perfil.estudiante?.usuario?.correo || destinatario.perfil.empresa?.usuario?.correo;
                        const emisorNombre = perfilInfo.tipo === "ESTUDIANTE"
                            ? `${usuario.estudiante?.nombre || "Un estudiante"} ${usuario.estudiante?.apellidoPaterno || ""}`.trim()
                            : (usuario.empresa?.nombre_comercial || "Una empresa");

                        if (correoDestino) {
                            const baseUrl = urlDeLaApp();
                            const linkChat = destinatario.perfil.empresa
                                ? `${baseUrl}/empresa/mensajes?c=${input.conversacionId}`
                                : `${baseUrl}/mensajes?c=${input.conversacionId}`;

                            await sendEmail({
                                to: correoDestino,
                                subject: `✉️ Tienes un nuevo mensaje de ${emisorNombre} en Joby`,
                                title: "Nuevo mensaje recibido",
                                message: `${emisorNombre} te ha enviado un mensaje en Joby:\n\n"${cuerpoLimpio.substring(0, 180)}${cuerpoLimpio.length > 180 ? "..." : ""}"`,
                                buttonText: "Ver y responder mensaje",
                                buttonUrl: linkChat,
                                type: "SUCCESS"
                            });
                        }
                    }
                }
            } catch (errEmail) {
                console.error("Error al enviar notificación de correo por chat:", errEmail);
            }
        })();

        return {
            success: true,
            duplicado: false,
            mensaje: nuevoMensaje
        };
    } catch (err: any) {
        // Si ocurrió colisión única por concurrencia en la clave de idempotencia
        if (err.code === "P2002") {
            const recheck = await prisma.mensaje.findUnique({
                where: {
                    conversacionId_claveIdempotencia: {
                        conversacionId: input.conversacionId,
                        claveIdempotencia: claveIdempotencia
                    }
                },
                include: {
                    documentoPermiso: {
                        include: { documento: { select: SELECT_DOCUMENTO_EN_MENSAJE } }
                    }
                }
            });
            if (recheck) {
                return { success: true, duplicado: true, mensaje: recheck };
            }
        }
        console.error("Error al enviar mensaje:", err);
        return { success: false, error: "No se pudo entregar el mensaje. Intente de nuevo." };
    }
}

/**
 * Consulta los mensajes nuevos a partir de un cursor de secuencia (sincronización delta) y la actividad de los participantes.
 */
export async function consultarMensajesDeltaAction(input: { conversacionId: number; desdeSecuencia: number }) {
    if (!estaEncendido("chat")) return { success: false, error: MENSAJE_FUNCION_APAGADA, mensajes: [], participantes: [], resumenBandeja: [] };
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false });
    if (!usuario) {
        return { success: false, error: "No autenticado", mensajes: [], participantes: [], resumenBandeja: [] };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "Perfil no encontrado", mensajes: [], participantes: [], resumenBandeja: [] };
    }

    const esMiembro = await prisma.participanteConversacion.findUnique({
        where: {
            conversacionId_perfilId: {
                conversacionId: input.conversacionId,
                perfilId: perfilInfo.perfil.id
            }
        }
    });

    if (!esMiembro) {
        return { success: false, error: "No tiene acceso a esta conversación", mensajes: [], participantes: [], resumenBandeja: [] };
    }

    await prisma.participanteConversacion.update({
        where: { id: esMiembro.id },
        data: { ultimaLecturaAt: new Date() }
    }).catch(() => null);

    const [mensajes, participantes, misParticipaciones] = await Promise.all([
        prisma.mensaje.findMany({
            where: {
                conversacionId: input.conversacionId,
                secuencia: { gt: input.desdeSecuencia || 0 }
            },
            orderBy: { secuencia: "asc" },
            include: {
                emisorPerfil: {
                    include: {
                        estudiante: {
                            select: {
                                id: true,
                                nombre: true,
                                apellidoPaterno: true,
                                foto_perfil_url: true,
                                ...SELECT_VISIBILIDAD_ESTUDIANTE
                            }
                        },
                        empresa: {
                            select: {
                                id: true,
                                nombre_comercial: true,
                                logo_url: true,
                                ...SELECT_VISIBILIDAD_EMPRESA
                            }
                        }
                    }
                },
                documentoPermiso: {
                    include: {
                        documento: { select: SELECT_DOCUMENTO_EN_MENSAJE }
                    }
                }
            }
        }),
        prisma.participanteConversacion.findMany({
            where: { conversacionId: input.conversacionId },
            select: {
                perfilId: true,
                ultimaLecturaSecuencia: true,
                ultimaLecturaAt: true,
                perfil: { select: SELECT_VISIBILIDAD_PERFIL }
            }
        }),
        prisma.participanteConversacion.findMany({
            where: { perfilId: perfilInfo.perfil.id },
            select: {
                conversacionId: true,
                ultimaLecturaSecuencia: true,
                conversacion: {
                    select: {
                        id: true,
                        ultimaSecuencia: true,
                        ultimoMensajeAt: true,
                        mensajes: {
                            orderBy: { secuencia: "desc" },
                            take: 1,
                            select: {
                                cuerpo: true,
                                createdAt: true,
                                secuencia: true,
                                emisorPerfilId: true
                            }
                        }
                    }
                }
            }
        })
    ]);

    const resumenBandeja = misParticipaciones.map(p => {
        const ultMsg = p.conversacion.mensajes[0] || null;
        const sinLeer = Math.max(0, p.conversacion.ultimaSecuencia - p.ultimaLecturaSecuencia);
        return {
            conversacionId: p.conversacionId,
            ultimaSecuencia: p.conversacion.ultimaSecuencia,
            ultimoMensajeAt: p.conversacion.ultimoMensajeAt,
            sinLeerCount: sinLeer,
            ultimoMensaje: ultMsg ? {
                cuerpo: ultMsg.cuerpo,
                createdAt: ultMsg.createdAt,
                secuencia: ultMsg.secuencia,
                esMio: ultMsg.emisorPerfilId === perfilInfo.perfil.id
            } : null
        };
    });

    const miPerfilId = perfilInfo.perfil.id;

    return {
        success: true,
        // RN-GEN-05: el mensaje de una cuenta que ya no se muestra se conserva, sin su nombre ni su foto.
        mensajes: mensajes.map(m => m.emisorPerfilId === miPerfilId || perfilVisible(m.emisorPerfil)
            ? m
            : { ...m, documentoPermiso: null, emisorPerfil: {
                id: m.emisorPerfil?.id ?? null, estudiante: null, empresa: null, disponible: false,
                // RN-CTA-19: el emisor ya no existe; su cuenta se borró
                dadoDeBaja: !m.emisorPerfil,
            } }),
        // RN-GEN-05: tampoco se muestra si está en línea.
        participantes: participantes.map(({ perfil, ...p }) => ({
            ...p,
            ultimaLecturaAt: p.perfilId === miPerfilId || perfilVisible(perfil) ? p.ultimaLecturaAt : null
        })),
        resumenBandeja
    };
}

/**
 * Actualiza la última secuencia leída por el participante en la conversación.
 */
export async function marcarLecturaConversacionAction(input: { conversacionId: number; secuenciaLeida: number }) {
    if (!estaEncendido("chat")) return { success: false };
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false });
    if (!usuario) return { success: false };

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) return { success: false };

    try {
        await prisma.participanteConversacion.update({
            where: {
                conversacionId_perfilId: {
                    conversacionId: input.conversacionId,
                    perfilId: perfilInfo.perfil.id
                }
            },
            data: {
                ultimaLecturaSecuencia: input.secuenciaLeida,
                ultimaLecturaAt: new Date()
            }
        });
        return { success: true };
    } catch {
        return { success: false };
    }
}

function aIso(fecha: Date | string | null): string | null {
    if (!fecha) return null;
    return fecha instanceof Date ? fecha.toISOString() : fecha;
}

/**
 * Implementación cacheable de la bandeja de entrada para un perfil dado.
 * Se cachea por 5s con tag por perfil para evitar golpear Prisma en cada polling del dock.
 * La invalidación se hace con `revalidateTag('chat:bandeja:' + perfilId)` al recibir/enviar mensaje.
 */
const _obtenerBandejaPorPerfilCache = unstable_cache(
    async (perfilId: number) => {
        const participaciones = await prisma.participanteConversacion.findMany({
            where: {
                perfilId
            },
            take: 50,
            include: {
                conversacion: {
                    include: {
                        participantes: {
                            include: {
                                perfil: {
                                    include: {
                                        estudiante: {
                                            select: {
                                                id: true,
                                                nombre: true,
                                                apellidoPaterno: true,
                                                foto_perfil_url: true,
                                                carrera: { select: { nombre: true } },
                                                ...SELECT_VISIBILIDAD_ESTUDIANTE
                                            }
                                        },
                                        empresa: {
                                            select: {
                                                id: true,
                                                nombre_comercial: true,
                                                logo_url: true,
                                                municipio: true,
                                                ...SELECT_VISIBILIDAD_EMPRESA
                                            }
                                        }
                                    }
                                }
                            }
                        },
                        vacante: {
                            select: {
                                id: true,
                                titulo: true,
                                tipo_contrato: true
                            }
                        },
                        postulacion: {
                            select: {
                                id: true,
                                estatus: true
                            }
                        },
                        mensajes: {
                            orderBy: { secuencia: "desc" },
                            take: 1
                        }
                    }
                }
            },
            orderBy: {
                conversacion: {
                    ultimoMensajeAt: "desc"
                }
            }
        });

        return participaciones.map(part => {
            const conv = part.conversacion;
            const contraparte = conv.participantes.find(p => p.perfilId !== perfilId);
            const ultimoMensaje = conv.mensajes[0] || null;
            const noLeidos = Math.max(0, conv.ultimaSecuencia - part.ultimaLecturaSecuencia);
            // RN-GEN-05: la conversación es historial; si la otra cuenta ya no se muestra, queda como
            // "Usuario no disponible": sin nombre, foto ni presencia, y sin poder responderle.
            const mostrarParticipante = (p: (typeof conv.participantes)[number]) =>
                p.perfilId === perfilId || perfilVisible(p.perfil);

            return {
                id: conv.id,
                contexto: conv.contexto,
                estatus: conv.estatus,
                ultimaSecuencia: conv.ultimaSecuencia,
                ultimoMensajeAt: conv.ultimoMensajeAt,
                noLeidos,
                silenciado: part.silenciado,
                vacante: conv.vacante,
                postulacion: conv.postulacion,
                participantes: conv.participantes.map(p => ({
                    perfilId: p.perfilId,
                    ultimaLecturaSecuencia: p.ultimaLecturaSecuencia,
                    ultimaLecturaAt: mostrarParticipante(p) ? aIso(p.ultimaLecturaAt) : null
                })),
                ultimoMensaje: ultimoMensaje ? {
                    cuerpo: ultimoMensaje.cuerpo,
                    secuencia: ultimoMensaje.secuencia,
                    createdAt: ultimoMensaje.createdAt,
                    esMio: ultimoMensaje.emisorPerfilId === perfilId
                } : null,
                // RN-CTA-19: sin contraparte, la cuenta del estudiante se borró ("Estudiante dado de baja")
                contraparte: !contraparte ? {
                    perfilId: null,
                    disponible: false,
                    dadoDeBaja: true,
                    estudiante: null,
                    empresa: null,
                    ultimaLecturaAt: null
                } : mostrarParticipante(contraparte) ? {
                    perfilId: contraparte.perfil.id,
                    disponible: true,
                    estudiante: contraparte.perfil.estudiante,
                    empresa: contraparte.perfil.empresa,
                    ultimaLecturaAt: aIso(contraparte.ultimaLecturaAt)
                } : {
                    perfilId: contraparte.perfil.id,
                    disponible: false,
                    estudiante: null,
                    empresa: null,
                    ultimaLecturaAt: null
                }
            };
        });
    },
    ['chat-bandeja-por-perfil'],
    { revalidate: 5, tags: ['chat-bandeja'] }
);

/**
 * Obtiene la lista completa de conversaciones en la bandeja de entrada del usuario.
 * Cacheada por 5s con tag por perfil para optimizar polling del dock sin perder real-time
 * (se invalida explícitamente al enviar/recibir mensajes).
 */
export async function obtenerConversacionesBandejaAction() {
    if (!estaEncendido("chat")) return [];
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return [];
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return [];
    }

    return _obtenerBandejaPorPerfilCache(perfilInfo.perfil.id);
}

/**
 * Invalida la caché de bandeja de mensajería para todos los perfiles.
 * Estrategia: el caché tiene TTL de 5s, así que la invalidación explícita es opcional.
 * Se usa cuando queremos que el siguiente poll/server-action vea el cambio inmediatamente.
 */
export async function invalidarCacheBandeja() {
    if (!estaEncendido("chat")) return null;
    revalidateTag("chat-bandeja", "max");
}

/**
 * Consulta unificada para inicializar y sincronizar el dock flotante de mensajería (estilo LinkedIn).
 */
export async function obtenerEstadoMensajeriaFlotanteAction() {
    if (!estaEncendido("chat")) return null;
    const usuario = await getUsuarioAutenticado();
    if (!usuario) return null;

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) return null;

    const [conversaciones, solicitudes] = await Promise.all([
        obtenerConversacionesBandejaAction(),
        obtenerSolicitudesContactoAction()
    ]);

    const totalSinLeer = conversaciones.reduce((acc, c) => acc + (c.noLeidos || 0), 0);

    return {
        usuario: {
            id: usuario.id,
            correo: usuario.correo,
            rol: usuario.rol,
            estudiante: usuario.estudiante ? {
                id: usuario.estudiante.id,
                nombre: usuario.estudiante.nombre,
                apellidoPaterno: usuario.estudiante.apellidoPaterno,
                foto_perfil_url: usuario.estudiante.foto_perfil_url
            } : null,
            empresa: usuario.empresa ? {
                id: usuario.empresa.id,
                nombre_comercial: usuario.empresa.nombre_comercial,
                logo_url: usuario.empresa.logo_url
            } : null
        },
        perfilComunidad: perfilInfo.perfil,
        conversaciones,
        solicitudesRecibidas: solicitudes.recibidas,
        solicitudesEnviadas: solicitudes.enviadas,
        totalSinLeer
    };
}
