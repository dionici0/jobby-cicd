import { TipoNotificacion } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SELECT_ACTOR_NOTIFICACION, describirActorNotificacion } from "@/lib/notificaciones/actorNotificacion";
import { filtroAvisosVisibles } from "@/lib/notificaciones/avisosVisibles";

export const NOTIFICACIONES_POR_PAGINA = 20;

/** Un tipo que existe, o `null` (todas). */
export function leerTipoNotificacion(tipo: string | undefined): TipoNotificacion | null {
    return tipo && Object.values(TipoNotificacion).includes(tipo as TipoNotificacion) ? (tipo as TipoNotificacion) : null;
}

/**
 * La primera página de «Ver todas las notificaciones» de cualquier rol (RN-NOT-08, KAN-43): las siguientes las pide
 * la lista a `/api/notificaciones/historial`.
 */
export async function leerNotificaciones(usuarioId: number, opciones: { tipo?: TipoNotificacion | null; cursor?: string } = {}) {
    const cursor = opciones.cursor ? Number.parseInt(opciones.cursor, 10) : Number.NaN;
    const visibles = filtroAvisosVisibles();
    const where = { usuarioId, ...(opciones.tipo ? { tipo: opciones.tipo } : {}), AND: [visibles] };

    const [notificaciones, total, noLeidas] = await Promise.all([
        prisma.notificacion.findMany({
            where,
            take: NOTIFICACIONES_POR_PAGINA + 1,
            cursor: Number.isInteger(cursor) ? { id: cursor } : undefined,
            skip: Number.isInteger(cursor) ? 1 : 0,
            orderBy: { createdAt: "desc" },
            include: { actorPerfil: { select: SELECT_ACTOR_NOTIFICACION } },
        }),
        prisma.notificacion.count({ where: { usuarioId, ...visibles } }),
        prisma.notificacion.count({ where: { usuarioId, leidaAt: null, ...visibles } }),
    ]);

    let siguienteCursor: number | null = null;
    if (notificaciones.length > NOTIFICACIONES_POR_PAGINA) {
        const siguiente = notificaciones.pop();
        siguienteCursor = siguiente ? siguiente.id : null;
    }

    return {
        total,
        noLeidas,
        siguienteCursor,
        notificaciones: notificaciones.map((n) => ({
            id: n.id,
            tipo: n.tipo,
            titulo: n.titulo,
            mensaje: n.mensaje,
            enlace: n.enlace,
            datos: n.datos,
            leidaAt: n.leidaAt?.toISOString() ?? null,
            createdAt: n.createdAt.toISOString(),
            actor: describirActorNotificacion(n.actorPerfil),
        })),
    };
}
