"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerOCrearPerfilComunidad, existeBloqueoBilateral } from "@/actions/comunidad/helpers";
import { revalidatePath } from "next/cache";
import { AVISO_CUENTA_NO_DISPONIBLE, perfilVisible, SELECT_VISIBILIDAD_PERFIL } from "@/lib/cuentas/visibilidad";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

/**
 * Inicia o recupera el canal de conversación privado entre dos estudiantes conectados mutuamente.
 */
export async function iniciarChatConexionAction(input: { conexionPerfilId: number }) {
    if (!estaEncendido("chat") || !estaEncendido("comunidad")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo estudiantes pueden abrir conversaciones de red académica." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "Perfil no encontrado." };
    }

    if (perfilInfo.perfil.id === input.conexionPerfilId) {
        return { success: false, error: "No puedes iniciar una conversación contigo mismo." };
    }

    // 1. Verificar que exista una conexión ACEPTADA
    const conexion = await prisma.conexionEstudiante.findFirst({
        where: {
            OR: [
                { solicitantePerfilId: perfilInfo.perfil.id, receptorPerfilId: input.conexionPerfilId },
                { solicitantePerfilId: input.conexionPerfilId, receptorPerfilId: perfilInfo.perfil.id }
            ],
            estatus: "ACEPTADA"
        }
    });

    if (!conexion) {
        return {
            success: false,
            error: "Debes estar conectado académicamente con este estudiante para abrir un chat privado."
        };
    }

    // RN-GEN-05: no se abre un chat con una cuenta que ya no se muestra.
    const perfilConexion = await prisma.perfilComunidad.findUnique({
        where: { id: input.conexionPerfilId },
        select: SELECT_VISIBILIDAD_PERFIL
    });
    if (!perfilVisible(perfilConexion)) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    // 2. Verificar que no haya bloqueo bilateral
    const bloqueado = await existeBloqueoBilateral(perfilInfo.perfil.id, input.conexionPerfilId);
    if (bloqueado) {
        return { success: false, error: "No se puede iniciar el chat debido a un bloqueo de privacidad activo." };
    }

    // 3. Buscar conversación existente de contexto CONEXION_ESTUDIANTIL entre ambos
    const conversacionExistente = await prisma.conversacion.findFirst({
        where: {
            contexto: "CONEXION_ESTUDIANTIL",
            AND: [
                { participantes: { some: { perfilId: perfilInfo.perfil.id } } },
                { participantes: { some: { perfilId: input.conexionPerfilId } } }
            ]
        }
    });

    if (conversacionExistente) {
        return {
            success: true,
            conversacionId: conversacionExistente.id
        };
    }

    // 4. Crear nueva conversación
    const nuevaConv = await prisma.conversacion.create({
        data: {
            contexto: "CONEXION_ESTUDIANTIL",
            estatus: "ACTIVA",
            ultimaSecuencia: 0,
            ultimoMensajeAt: new Date(),
            participantes: {
                create: [
                    { perfilId: perfilInfo.perfil.id },
                    { perfilId: input.conexionPerfilId }
                ]
            }
        }
    });

    revalidatePath("/mensajes");

    return {
        success: true,
        conversacionId: nuevaConv.id
    };
}
