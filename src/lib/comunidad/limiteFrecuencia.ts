import { reservarEnVentana, type ReglaIntentos } from "@/lib/auth/limiteIntentos";
import { prisma } from "@/lib/prisma";

// HZ-45: los contadores de comunidad viven en la base (`ContadorIntentos`), como los del login (KAN-52) y los del Centro
// de ayuda (KAN-44), para que el límite valga en todas las instancias de Vercel. La tarea diaria borra los vencidos.
// Antes vivían en la memoria de cada instancia con el mismo número de acciones por minuto.

const MINUTO_MS = 60_000;

/** Acciones por usuario en un minuto. */
export const LIMITES_POR_MINUTO = {
    reaccion: 30,
    comentario: 10,
    seguimiento: 20,
    reporte: 5,
} as const;

export type AccionLimitada = keyof typeof LIMITES_POR_MINUTO;

export type ResultadoLimite = { permitido: true } | { permitido: false; reintentarEnSegundos: number };

export function claveLimiteComunidad(accion: AccionLimitada, usuarioId: number): string {
    return `comunidad:${accion}:${usuarioId}`;
}

/**
 * Cuenta la acción en una sola sentencia (así las peticiones en paralelo no se pierden) y dice si cabe en el minuto.
 * La ventana empieza con la primera acción; si se pasa, dice cuántos segundos faltan para que termine.
 */
export async function revisarLimiteFrecuencia(
    usuarioId: number, accion: AccionLimitada, ahora = new Date(),
): Promise<ResultadoLimite> {
    const regla: ReglaIntentos = { intentos: LIMITES_POR_MINUTO[accion], ventanaMs: MINUTO_MS, bloqueoMs: 0 };
    const { intentos, ventanaInicio } = await reservarEnVentana(
        prisma, claveLimiteComunidad(accion, usuarioId), null, regla, ahora,
    );
    if (intentos <= regla.intentos) return { permitido: true };
    const esperaMs = ventanaInicio.getTime() + regla.ventanaMs - ahora.getTime();
    return { permitido: false, reintentarEnSegundos: Math.max(1, Math.ceil(esperaMs / 1000)) };
}
