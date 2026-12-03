import { TipoNotificacion, type Prisma } from "@prisma/client";
import { estaEncendido } from "@/lib/interruptores";

// RN-GEN-01 (PM 2026-11-24): con la comunidad apagada, sus avisos ya guardados (reacciones, comentarios, seguimientos y
// publicaciones compartidas) no se muestran ni se cuentan: llevarían a páginas que responden «no encontrado». Al
// encenderla vuelven a aparecer.

export const TIPOS_AVISO_COMUNIDAD: readonly TipoNotificacion[] = [
    TipoNotificacion.REACCION_PUBLICACION,
    TipoNotificacion.COMENTARIO_PUBLICACION,
    TipoNotificacion.RESPUESTA_COMENTARIO,
    TipoNotificacion.SOLICITUD_SEGUIMIENTO,
    TipoNotificacion.SOLICITUD_SEGUIMIENTO_ACEPTADA,
    TipoNotificacion.COMPARTO_PUBLICACION,
];

/** DEC-097: ya no hay solicitudes de seguimiento; las que quedaron guardadas no se muestran ni se cuentan nunca. */
export const TIPOS_AVISO_RETIRADOS: readonly TipoNotificacion[] = [
    TipoNotificacion.SOLICITUD_SEGUIMIENTO,
    TipoNotificacion.SOLICITUD_SEGUIMIENTO_ACEPTADA,
];

/** Condición para cualquier consulta o conteo de avisos de la campana y del historial. */
export function filtroAvisosVisibles(): Prisma.NotificacionWhereInput {
    const ocultos = estaEncendido("comunidad") ? TIPOS_AVISO_RETIRADOS : [...TIPOS_AVISO_COMUNIDAD, ...TIPOS_AVISO_RETIRADOS];
    return { tipo: { notIn: [...new Set(ocultos)] } };
}
