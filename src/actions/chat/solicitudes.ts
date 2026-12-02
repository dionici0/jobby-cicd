"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerOCrearPerfilComunidad, existeBloqueoBilateral } from "@/actions/comunidad/helpers";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { emitirEventoPerfil } from "@/lib/chatPubSub";
import { invalidarCacheBandeja } from "@/actions/chat/mensajes";
import {
    AVISO_CUENTA_NO_DISPONIBLE,
    PERFIL_VISIBLE,
    SELECT_VISIBILIDAD_ESTUDIANTE,
    estudianteVisible,
    perfilVisible,
    SELECT_VISIBILIDAD_PERFIL,
} from "@/lib/cuentas/visibilidad";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

export interface EnviarInvitacionInput {
    contexto: "POSTULACION" | "PROPUESTA_DIRECTA";
    mensaje: string;
    postulacionId?: number;
    vacanteId?: number;
    estudiantePerfilId?: number;
}

const URL_REGEX = /(https?:\/\/|www\.|\.com|\.org|\.net|\.edu)/i;

/**
 * Envía una invitación formal de contacto con consentimiento previo (Empresa -> Estudiante).
 */
export async function enviarInvitacionConversarAction(input: EnviarInvitacionInput) {
    if (!estaEncendido("chat")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return { success: false, error: "No autorizado. Inicie sesión para continuar." };
    }

    if (!usuario.empresa) {
        return { success: false, error: "Solo los representantes de empresas pueden enviar invitaciones de conversación." };
    }

    if (usuario.empresa.estatus_verificacion !== "APROBADA") {
        return { success: false, error: "La empresa debe estar aprobada por la UTCH para iniciar conversaciones." };
    }

    const emisorInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!emisorInfo) {
        return { success: false, error: "No se pudo resolver el perfil de la empresa." };
    }

    const mensajeLimpio = (input.mensaje || "").trim();
    if (mensajeLimpio.length < 5 || mensajeLimpio.length > 300) {
        return { success: false, error: "El mensaje de invitación debe tener entre 5 y 300 caracteres." };
    }

    // Regla de producto: Sin URLs externas en la invitación inicial para prevenir spam y evasión
    if (URL_REGEX.test(mensajeLimpio)) {
        return { success: false, error: "Por seguridad, la invitación inicial no puede contener enlaces web o correos externos." };
    }

    let receptorPerfilId: number | null = null;
    let vacanteIdParaSolicitud: number | null = input.vacanteId || null;
    const postulacionIdParaSolicitud: number | null = input.postulacionId || null;

    if (input.contexto === "POSTULACION") {
        if (!input.postulacionId) {
            return { success: false, error: "Debe especificar la postulación a la cual se vincula la invitación." };
        }

        const postulacion = await prisma.postulacion.findUnique({
            where: { id: input.postulacionId },
            include: {
                vacante: true,
                estudiante: {
                    include: {
                        perfilComunidad: true,
                        ...SELECT_VISIBILIDAD_ESTUDIANTE
                    }
                }
            }
        });

        if (!postulacion) {
            return { success: false, error: "La postulación indicada no existe." };
        }

        if (postulacion.vacante.empresaId !== usuario.empresa.id) {
            return { success: false, error: "No tiene permisos para contactar a un candidato de otra empresa." };
        }

        // RN-GEN-05: no se invita a una cuenta que ya no se muestra.
        if (!postulacion.estudiante || !estudianteVisible(postulacion.estudiante)) {
            return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
        }

        // Regla inviolable D01/D05: Respeto estricto de la ventana de gracia de 5 minutos
        const ahora = new Date();
        if (postulacion.editableHasta && new Date(postulacion.editableHasta) > ahora) {
            return {
                success: false,
                error: "La postulación aún se encuentra en su ventana de gracia de 5 minutos. Podrá contactar al alumno una vez que el expediente se congele formalmente."
            };
        }

        // Asegurar que el estudiante tenga PerfilComunidad
        if (postulacion.estudiante.perfilComunidad) {
            receptorPerfilId = postulacion.estudiante.perfilComunidad.id;
        } else {
            const nuevoPerfil = await prisma.perfilComunidad.create({
                data: {
                    estudianteId: postulacion.estudiante.id,
                    presenciaSocialActiva: false,
                    permitirPropuestas: false,
                    mostrarEnInternet: false
                }
            });
            receptorPerfilId = nuevoPerfil.id;
        }

        vacanteIdParaSolicitud = postulacion.vacanteId;
    } else if (input.contexto === "PROPUESTA_DIRECTA") {
        if (!input.vacanteId || !input.estudiantePerfilId) {
            return { success: false, error: "Debe especificar la vacante y el perfil del estudiante." };
        }

        const vacante = await prisma.vacante.findFirst({
            where: {
                id: input.vacanteId,
                empresaId: usuario.empresa.id,
                estatus: "ABIERTA"
            }
        });

        if (!vacante) {
            return { success: false, error: "La vacante no existe o no se encuentra abierta." };
        }

        const receptorPerfil = await prisma.perfilComunidad.findUnique({
            where: { id: input.estudiantePerfilId },
            include: { estudiante: { select: SELECT_VISIBILIDAD_ESTUDIANTE } }
        });

        if (!receptorPerfil || !receptorPerfil.estudianteId) {
            return { success: false, error: "El estudiante receptor no existe." };
        }

        // RN-GEN-05: no se invita a una cuenta que ya no se muestra.
        if (!estudianteVisible(receptorPerfil.estudiante)) {
            return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
        }

        // Regla de privacidad: el estudiante debe haber habilitado permitirPropuestas
        if (!receptorPerfil.permitirPropuestas) {
            return {
                success: false,
                error: "El estudiante ha configurado su perfil para no recibir propuestas directas no solicitadas."
            };
        }

        receptorPerfilId = receptorPerfil.id;
    }

    if (!receptorPerfilId) {
        return { success: false, error: "No se pudo determinar el perfil del estudiante." };
    }

    // Comprobar bloqueo bilateral
    const bloqueado = await existeBloqueoBilateral(emisorInfo.perfil.id, receptorPerfilId);
    if (bloqueado) {
        return { success: false, error: "No es posible establecer contacto debido a una restricción de privacidad o bloqueo." };
    }

    // Verificar si ya hay una invitación PENDIENTE
    const invitacionPendiente = await prisma.solicitudContacto.findFirst({
        where: {
            emisorPerfilId: emisorInfo.perfil.id,
            receptorPerfilId: receptorPerfilId,
            estatus: "PENDIENTE",
            expiraAt: { gt: new Date() },
            ...(postulacionIdParaSolicitud ? { postulacionId: postulacionIdParaSolicitud } : {})
        }
    });

    if (invitacionPendiente) {
        return { success: false, error: "Ya existe una invitación pendiente enviada a este estudiante para este proceso." };
    }

    // Verificar si ya existe una conversación activa para este contexto
    const conversacionExistente = await prisma.conversacion.findFirst({
        where: {
            postulacionId: postulacionIdParaSolicitud || undefined,
            vacanteId: vacanteIdParaSolicitud || undefined,
            estatus: "ACTIVA",
            participantes: {
                some: { perfilId: receptorPerfilId }
            }
        }
    });

    if (conversacionExistente) {
        return { success: false, error: "Ya existe un canal de conversación activo con este candidato." };
    }

    // Expiración a los 14 días naturales
    const expiraAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    const solicitud = await prisma.solicitudContacto.create({
        data: {
            emisorPerfilId: emisorInfo.perfil.id,
            receptorPerfilId: receptorPerfilId,
            contexto: input.contexto,
            postulacionId: postulacionIdParaSolicitud,
            vacanteId: vacanteIdParaSolicitud,
            mensaje: mensajeLimpio,
            estatus: "PENDIENTE",
            expiraAt: expiraAt
        }
    });

    revalidatePath("/mensajes");
    revalidatePath("/solicitudes");
    invalidarCacheSolicitudes();

    // Emitir evento en tiempo real al estudiante receptor
    emitirEventoPerfil(receptorPerfilId, {
        tipo: "SOLICITUD",
        solicitudId: solicitud.id,
        timestamp: Date.now()
    });

    return {
        success: true,
        solicitudId: solicitud.id,
        mensaje: "Invitación de conversación enviada exitosamente. El estudiante recibirá la notificación."
    };
}

/**
 * Responde a una invitación recibida (Estudiante: ACEPTAR o RECHAZAR).
 */
export async function responderInvitacionAction(input: { solicitudId: number; respuesta: "ACEPTAR" | "RECHAZAR" }) {
    if (!estaEncendido("chat")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo el estudiante destinatario puede responder a esta invitación." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "No se pudo identificar su perfil." };
    }

    const solicitud = await prisma.solicitudContacto.findUnique({
        where: { id: input.solicitudId },
        include: { emisorPerfil: { select: SELECT_VISIBILIDAD_PERFIL } }
    });

    if (!solicitud || solicitud.receptorPerfilId !== perfilInfo.perfil.id) {
        return { success: false, error: "La invitación no existe o no está dirigida a su perfil." };
    }
    const { emisorPerfilId } = solicitud;
    const receptorPerfilId = perfilInfo.perfil.id;
    // RN-CTA-19: el perfil que invitó ya no existe
    if (emisorPerfilId === null) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    // RN-GEN-05: no se abre una conversación con una cuenta que ya no se muestra.
    if (input.respuesta === "ACEPTAR" && !perfilVisible(solicitud.emisorPerfil)) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    if (solicitud.estatus !== "PENDIENTE") {
        return { success: false, error: `Esta invitación ya fue previamente ${solicitud.estatus.toLowerCase()}.` };
    }

    // Verificar si expiró
    const ahora = new Date();
    if (solicitud.expiraAt < ahora) {
        await prisma.solicitudContacto.update({
            where: { id: solicitud.id },
            data: { estatus: "EXPIRADA" }
        });
        return { success: false, error: "Esta invitación ha expirado y ya no puede ser aceptada." };
    }

    // Verificar bloqueo bilateral
    const bloqueado = await existeBloqueoBilateral(emisorPerfilId, perfilInfo.perfil.id);
    if (bloqueado) {
        return { success: false, error: "No se puede responder debido a un bloqueo de privacidad activo." };
    }

    if (input.respuesta === "RECHAZAR") {
        await prisma.solicitudContacto.update({
            where: { id: solicitud.id },
            data: {
                estatus: "RECHAZADA",
                respondidaAt: ahora
            }
        });

        revalidatePath("/mensajes");
        invalidarCacheSolicitudes();

        emitirEventoPerfil(emisorPerfilId, {
            tipo: "SOLICITUD_RESPONDIDA",
            solicitudId: solicitud.id,
            estatus: "RECHAZADA",
            timestamp: Date.now()
        });

        return { success: true, mensaje: "Invitación rechazada amablemente." };
    }

    // Si acepta: transacción atómica creando la Conversacion y los 2 participantes
    const resultado = await prisma.$transaction(async (tx) => {
        const solicitudActualizada = await tx.solicitudContacto.update({
            where: { id: solicitud.id },
            data: {
                estatus: "ACEPTADA",
                respondidaAt: ahora
            }
        });

        const nuevaConversacion = await tx.conversacion.create({
            data: {
                solicitudId: solicitudActualizada.id,
                contexto: solicitudActualizada.contexto,
                postulacionId: solicitudActualizada.postulacionId,
                vacanteId: solicitudActualizada.vacanteId,
                estatus: "ACTIVA",
                ultimaSecuencia: 0,
                ultimoMensajeAt: ahora,
                participantes: {
                    create: [
                        { perfilId: emisorPerfilId },
                        { perfilId: receptorPerfilId }
                    ]
                }
            }
        });

        return nuevaConversacion;
    });

    revalidatePath("/mensajes");
    invalidarCacheSolicitudes();
    invalidarCacheBandeja();

    // Notificar en tiempo real a ambos perfiles
    emitirEventoPerfil(emisorPerfilId, {
        tipo: "SOLICITUD_RESPONDIDA",
        solicitudId: solicitud.id,
        estatus: "ACEPTADA",
        conversacionId: resultado.id,
        timestamp: Date.now()
    });
    emitirEventoPerfil(receptorPerfilId, {
        tipo: "CONVERSACION",
        conversacionId: resultado.id,
        timestamp: Date.now()
    });

    return {
        success: true,
        conversacionId: resultado.id,
        mensaje: "¡Invitación aceptada! La conversación ha quedado habilitada."
    };
}

/**
 * Permite a la empresa cancelar una invitación que envió mientras esté PENDIENTE.
 */
export async function cancelarInvitacionAction(input: { solicitudId: number }) {
    if (!estaEncendido("chat")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.empresa) {
        return { success: false, error: "Solo la empresa emisora puede cancelar una invitación." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "No se identificó el perfil de empresa." };
    }

    const solicitud = await prisma.solicitudContacto.findUnique({
        where: { id: input.solicitudId }
    });

    if (!solicitud || solicitud.emisorPerfilId !== perfilInfo.perfil.id) {
        return { success: false, error: "No tiene permisos para cancelar esta solicitud." };
    }

    if (solicitud.estatus !== "PENDIENTE") {
        return { success: false, error: `La solicitud no se puede cancelar porque está ${solicitud.estatus.toLowerCase()}.` };
    }

    await prisma.solicitudContacto.update({
        where: { id: solicitud.id },
        data: {
            estatus: "CANCELADA",
            respondidaAt: new Date()
        }
    });

    revalidatePath("/mensajes");
    invalidarCacheSolicitudes();
    return { success: true, mensaje: "Invitación cancelada correctamente." };
}

/**
 * Implementación cacheable de la consulta de solicitudes de contacto para un perfil.
 * Se cachea por 10s (más permisivo que la bandeja porque las invitaciones son menos frecuentes).
 */
const _obtenerSolicitudesPorPerfilCache = unstable_cache(
    async (perfilId: number) => {
        const [recibidas, enviadas] = await Promise.all([
            prisma.solicitudContacto.findMany({
                where: {
                    receptorPerfilId: perfilId,
                    estatus: "PENDIENTE",
                    expiraAt: { gt: new Date() },
                    // RN-GEN-05: la invitación de una cuenta que ya no se muestra no aparece.
                    emisorPerfil: PERFIL_VISIBLE
                },
                include: {
                    emisorPerfil: {
                        include: {
                            empresa: {
                                select: {
                                    id: true,
                                    nombre_comercial: true,
                                    logo_url: true,
                                    municipio: true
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
                    }
                },
                orderBy: { createdAt: "desc" }
            }),
            prisma.solicitudContacto.findMany({
                where: {
                    emisorPerfilId: perfilId,
                    // RN-GEN-05: tampoco la enviada a una cuenta que ya no se muestra.
                    receptorPerfil: PERFIL_VISIBLE
                },
                include: {
                    receptorPerfil: {
                        include: {
                            estudiante: {
                                select: {
                                    id: true,
                                    nombre: true,
                                    apellidoPaterno: true,
                                    foto_perfil_url: true,
                                    carrera: { select: { nombre: true } }
                                }
                            }
                        }
                    },
                    vacante: {
                        select: {
                            id: true,
                            titulo: true
                        }
                    }
                },
                orderBy: { createdAt: "desc" },
                take: 20
            })
        ]);

        return { recibidas, enviadas };
    },
    ['chat-solicitudes-por-perfil'],
    { revalidate: 10, tags: ['chat-solicitudes'] }
);

/**
 * Consulta las solicitudes recibidas y enviadas para la bandeja de mensajes.
 * Cacheada por 10s con tag global para optimizar polling del dock flotante.
 */
export async function obtenerSolicitudesContactoAction() {
    if (!estaEncendido("chat")) return { recibidas: [], enviadas: [] };
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return { recibidas: [], enviadas: [] };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { recibidas: [], enviadas: [] };
    }

    return _obtenerSolicitudesPorPerfilCache(perfilInfo.perfil.id);
}

/**
 * Invalida la caché de solicitudes de contacto. Llamar al crear/responder/cancelar invitaciones.
 */
export async function invalidarCacheSolicitudes() {
    if (!estaEncendido("chat")) return;
    revalidateTag("chat-solicitudes", "max");
}
