"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getSession } from "@/lib/session"
import { logger } from "@/lib/logger"
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion"
import { retirarVacante } from "@/lib/vacanteRetiro"

// RN-VAC-12, RN-ADM-06 (DEC-046): la escuela retira una vacante desde su panel. La regla vive en
// `src/lib/vacanteRetiro.ts`; aquí van la sesión, el resultado y la revalidación.

/** Textos provisionales (fila 21 de «Detalles por definir»). */
function mensajeRetiro(respondidas: number) {
    if (respondidas === 0) return "Vacante retirada."
    return respondidas === 1
        ? "Vacante retirada. 1 candidato recibió «No seleccionada»."
        : `Vacante retirada. ${respondidas} candidatos recibieron «No seleccionada».`
}

export async function retirarVacanteAction(vacanteId: number, motivo: string): Promise<{ success: true; message: string } | { error: string }> {
    try {
        const session = await getSession()
        if (!session) return { error: "No autorizado." }
        if (!z.number().int().positive().safeParse(vacanteId).success) return { error: "Vacante no válida." }

        const { respondidas } = await retirarVacante(session.userId, vacanteId, motivo)

        revalidatePath("/admin", "layout")
        revalidatePath("/empresa/vacantes")
        revalidatePath("/empresa/inicio")
        revalidatePath("/empresa/candidatos/[vacanteHashId]", "page")
        revalidatePath("/vacantes")
        revalidatePath("/inicio")
        revalidatePath("/mis-postulaciones")
        return { success: true, message: mensajeRetiro(respondidas) }
    } catch (error: unknown) {
        if (error instanceof ErrorProcesoSeleccion) return { error: error.message }
        // Un fallo inesperado deja la vacante como estaba; se registra para poder revisarlo
        logger.error("No se pudo retirar la vacante", { vacanteId, error: error instanceof Error ? error.message : String(error) })
        return { error: "No se pudo retirar la vacante. Intenta de nuevo." }
    }
}
