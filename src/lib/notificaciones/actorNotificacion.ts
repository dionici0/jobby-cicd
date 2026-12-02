import type { Prisma } from "@prisma/client";
import {
    SELECT_VISIBILIDAD_EMPRESA, SELECT_VISIBILIDAD_ESTUDIANTE, USUARIO_NO_DISPONIBLE, perfilVisible,
} from "@/lib/cuentas/visibilidad";

/** Lo que se lee del perfil que generó una notificación (quien reaccionó, comentó o pidió seguir). */
export const SELECT_ACTOR_NOTIFICACION = {
    id: true,
    estudiante: {
        select: { nombre: true, apellidoPaterno: true, foto_perfil_url: true, ...SELECT_VISIBILIDAD_ESTUDIANTE },
    },
    empresa: {
        select: { nombre_comercial: true, logo_url: true, ...SELECT_VISIBILIDAD_EMPRESA },
    },
} as const satisfies Prisma.PerfilComunidadSelect;

type ActorLeido = Prisma.PerfilComunidadGetPayload<{ select: typeof SELECT_ACTOR_NOTIFICACION }>;

export interface ActorNotificacion {
    nombre: string | null;
    avatar: string | null;
}

/** Nombre y foto de quien generó la notificación, como los ve el destinatario. */
export function describirActorNotificacion(actor: ActorLeido | null): ActorNotificacion | null {
    if (!actor) return null;
    // RN-GEN-05: la notificación se conserva; quien la generó, si ya no se muestra, queda sin nombre ni foto.
    if (!perfilVisible(actor)) return { nombre: USUARIO_NO_DISPONIBLE, avatar: null };
    return {
        nombre: actor.estudiante
            ? `${actor.estudiante.nombre} ${actor.estudiante.apellidoPaterno}`
            : actor.empresa?.nombre_comercial ?? null,
        avatar: actor.estudiante?.foto_perfil_url ?? actor.empresa?.logo_url ?? null,
    };
}
