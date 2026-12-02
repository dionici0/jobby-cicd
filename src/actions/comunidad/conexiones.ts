"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerOCrearPerfilComunidad, existeBloqueoBilateral } from "@/actions/comunidad/helpers";
import { revalidatePath } from "next/cache";
import {
    AVISO_CUENTA_NO_DISPONIBLE, ESTUDIANTE_VISIBLE, PERFIL_VISIBLE, SELECT_VISIBILIDAD_ESTUDIANTE, estudianteVisible,
} from "@/lib/cuentas/visibilidad";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

const URL_REGEX = /(https?:\/\/|www\.|\.com|\.org|\.net|\.edu)/i;

/**
 * Envía una solicitud de conexión académica mutua entre estudiantes.
 */
export async function solicitarConexionAction(input: { receptorPerfilId: number; mensaje?: string }) {
    if (!estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo los estudiantes pueden solicitar conexiones académicas." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "No se identificó su perfil de estudiante." };
    }

    if (perfilInfo.perfil.id === input.receptorPerfilId) {
        return { success: false, error: "No puedes solicitar una conexión contigo mismo." };
    }

    // Verificar que el receptor exista y tenga presencia social activa
    const receptorPerfil = await prisma.perfilComunidad.findUnique({
        where: { id: input.receptorPerfilId },
        include: { estudiante: { select: SELECT_VISIBILIDAD_ESTUDIANTE } }
    });

    if (!receptorPerfil || !receptorPerfil.estudianteId) {
        return { success: false, error: "El estudiante receptor no existe." };
    }

    // RN-GEN-05: no se conecta con una cuenta que ya no se muestra.
    if (!estudianteVisible(receptorPerfil.estudiante)) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    if (!receptorPerfil.presenciaSocialActiva) {
        return {
            success: false,
            error: "El estudiante ha configurado su perfil en modo privado y no recibe solicitudes de conexión."
        };
    }

    // Verificar bloqueo bilateral
    const bloqueado = await existeBloqueoBilateral(perfilInfo.perfil.id, input.receptorPerfilId);
    if (bloqueado) {
        return { success: false, error: "No se puede enviar la solicitud debido a restricciones de privacidad." };
    }

    // Comprobar si ya existe una conexión previa (en cualquier sentido)
    const conexionExistente = await prisma.conexionEstudiante.findFirst({
        where: {
            OR: [
                { solicitantePerfilId: perfilInfo.perfil.id, receptorPerfilId: input.receptorPerfilId },
                { solicitantePerfilId: input.receptorPerfilId, receptorPerfilId: perfilInfo.perfil.id }
            ]
        }
    });

    if (conexionExistente) {
        if (conexionExistente.estatus === "ACEPTADA") {
            return { success: false, error: "Ya estás conectado con este estudiante." };
        }
        if (conexionExistente.estatus === "PENDIENTE") {
            return { success: false, error: "Ya existe una solicitud de conexión pendiente entre ustedes." };
        }
    }

    const mensajeLimpio = (input.mensaje || "").trim();
    if (mensajeLimpio.length > 200) {
        return { success: false, error: "El mensaje de presentación no puede superar los 200 caracteres." };
    }

    if (mensajeLimpio && URL_REGEX.test(mensajeLimpio)) {
        return { success: false, error: "Por seguridad, no se permiten enlaces externos en las solicitudes de conexión." };
    }

    const conexion = await prisma.conexionEstudiante.create({
        data: {
            solicitantePerfilId: perfilInfo.perfil.id,
            receptorPerfilId: input.receptorPerfilId,
            estatus: "PENDIENTE",
            mensaje: mensajeLimpio || null
        }
    });

    revalidatePath("/comunidad");
    revalidatePath("/comunidad/red");

    return {
        success: true,
        conexionId: conexion.id,
        mensaje: "Solicitud de conexión enviada exitosamente."
    };
}

/**
 * Responde a una solicitud de conexión recibida (ACEPTAR o RECHAZAR).
 */
export async function responderSolicitudConexionAction(input: { conexionId: number; respuesta: "ACEPTAR" | "RECHAZAR" }) {
    if (!estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "No autorizado." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "Perfil no identificado." };
    }

    const conexion = await prisma.conexionEstudiante.findUnique({
        where: { id: input.conexionId },
        include: { solicitante: { select: { estudiante: { select: SELECT_VISIBILIDAD_ESTUDIANTE } } } }
    });

    if (!conexion || conexion.receptorPerfilId !== perfilInfo.perfil.id) {
        return { success: false, error: "La solicitud de conexión no existe o no fue dirigida a tu perfil." };
    }

    if (conexion.estatus !== "PENDIENTE") {
        return { success: false, error: `La solicitud ya fue ${conexion.estatus.toLowerCase()} previamente.` };
    }

    // RN-GEN-05: no se acepta la conexión de una cuenta que ya no se muestra (rechazarla sí se puede).
    if (input.respuesta === "ACEPTAR" && !estudianteVisible(conexion.solicitante.estudiante)) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    const ahora = new Date();
    const nuevoEstatus = input.respuesta === "ACEPTAR" ? "ACEPTADA" : "RECHAZADA";

    await prisma.conexionEstudiante.update({
        where: { id: conexion.id },
        data: {
            estatus: nuevoEstatus,
            respondidaAt: ahora
        }
    });

    revalidatePath("/comunidad");
    revalidatePath("/comunidad/red");

    return {
        success: true,
        estatus: nuevoEstatus,
        mensaje: input.respuesta === "ACEPTAR" ? "¡Conexión aceptada! Ahora son contactos académicos." : "Solicitud rechazada."
    };
}

/**
 * Cancela una solicitud de conexión enviada mientras siga PENDIENTE.
 */
export async function cancelarSolicitudConexionAction(input: { conexionId: number }) {
    if (!estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "No autorizado." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "Perfil no encontrado." };
    }

    const conexion = await prisma.conexionEstudiante.findUnique({
        where: { id: input.conexionId }
    });

    if (!conexion || conexion.solicitantePerfilId !== perfilInfo.perfil.id) {
        return { success: false, error: "No tienes permiso para cancelar esta solicitud." };
    }

    if (conexion.estatus !== "PENDIENTE") {
        return { success: false, error: `No se puede cancelar una solicitud ${conexion.estatus.toLowerCase()}.` };
    }

    await prisma.conexionEstudiante.update({
        where: { id: conexion.id },
        data: {
            estatus: "CANCELADA",
            respondidaAt: new Date()
        }
    });

    revalidatePath("/comunidad/red");
    return { success: true, mensaje: "Solicitud cancelada correctamente." };
}

/**
 * Disuelve una conexión existente entre dos estudiantes.
 */
export async function eliminarConexionAction(input: { conexionId: number }) {
    if (!estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "No autorizado." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "Perfil no encontrado." };
    }

    const conexion = await prisma.conexionEstudiante.findUnique({
        where: { id: input.conexionId }
    });

    if (!conexion) {
        return { success: false, error: "La conexión no existe." };
    }

    const soyParte = conexion.solicitantePerfilId === perfilInfo.perfil.id || conexion.receptorPerfilId === perfilInfo.perfil.id;
    if (!soyParte) {
        return { success: false, error: "No formas parte de esta conexión." };
    }

    await prisma.conexionEstudiante.delete({
        where: { id: conexion.id }
    });

    revalidatePath("/comunidad/red");
    return { success: true, mensaje: "Conexión eliminada de tu red." };
}

/**
 * Obtiene las conexiones aceptadas, recibidas y enviadas del estudiante activo.
 */
export async function obtenerConexionesAction() {
    if (!estaEncendido("comunidad")) return { conexiones: [], recibidas: [], enviadas: [] };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { conexiones: [], recibidas: [], enviadas: [] };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { conexiones: [], recibidas: [], enviadas: [] };
    }

    // RN-GEN-05: en las tres listas solo aparece la contraparte que se puede mostrar.
    const [conexionesAceptadas, solicitudesRecibidas, solicitudesEnviadas] = await Promise.all([
        prisma.conexionEstudiante.findMany({
            where: {
                OR: [
                    { solicitantePerfilId: perfilInfo.perfil.id, estatus: "ACEPTADA", receptor: PERFIL_VISIBLE },
                    { receptorPerfilId: perfilInfo.perfil.id, estatus: "ACEPTADA", solicitante: PERFIL_VISIBLE }
                ]
            },
            include: {
                solicitante: {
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
                receptor: {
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
                }
            },
            orderBy: { createdAt: "desc" }
        }),
        prisma.conexionEstudiante.findMany({
            where: {
                receptorPerfilId: perfilInfo.perfil.id,
                estatus: "PENDIENTE",
                solicitante: PERFIL_VISIBLE
            },
            include: {
                solicitante: {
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
                }
            },
            orderBy: { createdAt: "desc" }
        }),
        prisma.conexionEstudiante.findMany({
            where: {
                solicitantePerfilId: perfilInfo.perfil.id,
                estatus: "PENDIENTE",
                receptor: PERFIL_VISIBLE
            },
            include: {
                receptor: {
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
                }
            },
            orderBy: { createdAt: "desc" }
        })
    ]);

    // Mapear cada conexión aceptada para retornar a la contraparte
    const conexionesMapeadas = conexionesAceptadas.map(c => {
        const esSolicitante = c.solicitantePerfilId === perfilInfo.perfil.id;
        const companeroPerfil = esSolicitante ? c.receptor : c.solicitante;
        return {
            id: c.id,
            conexionPerfilId: companeroPerfil.id,
            estudiante: companeroPerfil.estudiante,
            createdAt: c.createdAt
        };
    });

    return {
        conexiones: conexionesMapeadas,
        recibidas: solicitudesRecibidas,
        enviadas: solicitudesEnviadas
    };
}

/**
 * Obtiene sugerencias de compañeros de la misma carrera o universidad.
 */
export async function obtenerSugerenciasConexionesAction() {
    if (!estaEncendido("comunidad")) return [];
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return [];
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return [];
    }

    // IDs de perfiles con los que ya existe conexión o solicitud
    const conexionesPrevias = await prisma.conexionEstudiante.findMany({
        where: {
            OR: [
                { solicitantePerfilId: perfilInfo.perfil.id },
                { receptorPerfilId: perfilInfo.perfil.id }
            ]
        },
        select: {
            solicitantePerfilId: true,
            receptorPerfilId: true
        }
    });

    const perfilesConectados = new Set<number>();
    conexionesPrevias.forEach(c => {
        perfilesConectados.add(c.solicitantePerfilId);
        perfilesConectados.add(c.receptorPerfilId);
    });
    perfilesConectados.add(perfilInfo.perfil.id);

    // Buscar perfiles de estudiantes activos en comunidad de la misma carrera
    const sugerencias = await prisma.perfilComunidad.findMany({
        where: {
            estudianteId: { not: null },
            presenciaSocialActiva: true,
            id: { notIn: Array.from(perfilesConectados) },
            // RN-GEN-05: solo compañeros que se pueden mostrar.
            estudiante: {
                carreraId: usuario.estudiante.carreraId,
                ...ESTUDIANTE_VISIBLE
            }
        },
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
        },
        take: 12
    });

    return sugerencias;
}
