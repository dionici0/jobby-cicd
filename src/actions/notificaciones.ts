"use server"

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { revalidatePath } from "next/cache";
import { filtroAvisosVisibles } from "@/lib/notificaciones/avisosVisibles";

export async function obtenerNotificacionesUsuarioAction() {
    try {
        const usuario = await getUsuarioAutenticado({ exigirVerificado: false });
        if (!usuario) return { ok: false, notificaciones: [], noLeidas: 0 };

        const notificaciones = await prisma.notificacion.findMany({
            where: { usuarioId: usuario.id, ...filtroAvisosVisibles() },
            orderBy: { createdAt: "desc" },
            take: 30,
        });

        const noLeidas = notificaciones.filter((n) => !n.leidaAt).length;

        return { ok: true, notificaciones, noLeidas };
    } catch (error) {
        return { ok: false, notificaciones: [], noLeidas: 0 };
    }
}

export async function marcarNotificacionLeidaAction(notificacionId: number) {
    try {
        const usuario = await getUsuarioAutenticado({ exigirVerificado: false });
        if (!usuario) return { ok: false, error: "No autorizado" };

        const notif = await prisma.notificacion.findUnique({
            where: { id: notificacionId }
        });

        if (!notif || notif.usuarioId !== usuario.id) {
            return { ok: false, error: "Notificación no encontrada o ajena" };
        }

        await prisma.notificacion.update({
            where: { id: notificacionId },
            data: { leidaAt: new Date() }
        });

        revalidatePath("/inicio");
        return { ok: true };
    } catch (error) {
        return { ok: false, error: "Error al actualizar notificación" };
    }
}

export async function marcarTodasNotificacionesLeidasAction() {
    try {
        const usuario = await getUsuarioAutenticado({ exigirVerificado: false });
        if (!usuario) return { ok: false, error: "No autorizado" };

        await prisma.notificacion.updateMany({
            where: {
                usuarioId: usuario.id,
                leidaAt: null,
                // Los avisos ocultos de la comunidad apagada vuelven como estaban al encenderla
                ...filtroAvisosVisibles(),
            },
            data: { leidaAt: new Date() }
        });

        revalidatePath("/inicio");
        return { ok: true };
    } catch (error) {
        return { ok: false, error: "Error al marcar notificaciones" };
    }
}
