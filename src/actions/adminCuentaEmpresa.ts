"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getSession } from "@/lib/session"
import { logger } from "@/lib/logger"
import { encodeId } from "@/lib/hash"
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion"
import { cambiarCorreoPorAdmin } from "@/lib/empresas/cambioCorreo"
import { cambiarNombreComercial } from "@/lib/empresas/nombreComercial"
import { corregirDatosEmpresa } from "@/lib/empresas/correccionDatos"

// RN-EMP-16 (DEC-018, DEC-045): desde la ficha de la empresa, la escuela cambia el correo de una empresa que perdió
// el acceso y su nombre comercial. Las reglas viven en `src/lib/empresas/`; aquí van la sesión y la revalidación.

type Resultado = { success: true; message: string } | { error: string }

const empresaIdSchema = z.number().int().positive()

function revalidarEmpresa(empresaId: number) {
    revalidatePath(`/admin/empresas/${empresaId}`)
    revalidatePath("/admin", "layout")
    revalidatePath("/empresa", "layout")
    revalidatePath(`/perfil-publico-empresa/${encodeId(empresaId)}`)
}

export async function cambiarCorreoEmpresaAction(empresaId: number, datos: unknown): Promise<Resultado> {
    try {
        const session = await getSession()
        if (!session) return { error: "No autorizado." }
        if (!empresaIdSchema.safeParse(empresaId).success) return { error: "Empresa no válida." }

        const { correoNuevo, enlaceEnviado } = await cambiarCorreoPorAdmin(session.userId, empresaId, datos)
        revalidarEmpresa(empresaId)
        // Textos provisionales (fila 13 de «Detalles por definir»)
        return {
            success: true,
            message: enlaceEnviado
                ? `Correo cambiado a ${correoNuevo}. Le enviamos un enlace para crear su contraseña.`
                : `Correo cambiado a ${correoNuevo}, pero no se pudo enviar el enlace. La empresa puede usar «¿Olvidaste tu contraseña?».`,
        }
    } catch (error: unknown) {
        if (error instanceof ErrorProcesoSeleccion) return { error: error.message }
        logger.error("No se pudo cambiar el correo de la empresa", { empresaId, error: error instanceof Error ? error.message : String(error) })
        return { error: "No se pudo cambiar el correo. Intenta de nuevo." }
    }
}

export async function cambiarNombreComercialAction(empresaId: number, datos: unknown): Promise<Resultado> {
    try {
        const session = await getSession()
        if (!session) return { error: "No autorizado." }
        if (!empresaIdSchema.safeParse(empresaId).success) return { error: "Empresa no válida." }

        await cambiarNombreComercial(session.userId, empresaId, datos)
        revalidarEmpresa(empresaId)
        // El nombre sale en las vacantes y en las postulaciones de los estudiantes
        revalidatePath("/vacantes")
        revalidatePath("/inicio")
        revalidatePath("/mis-postulaciones")
        return { success: true, message: "Nombre comercial cambiado." }
    } catch (error: unknown) {
        if (error instanceof ErrorProcesoSeleccion) return { error: error.message }
        logger.error("No se pudo cambiar el nombre comercial", { empresaId, error: error instanceof Error ? error.message : String(error) })
        return { error: "No se pudo cambiar el nombre comercial. Intenta de nuevo." }
    }
}

/** DEC-092: el admin corrige la ubicación y el contacto de la empresa, con motivo, bitácora y aviso a la empresa. */
export async function corregirDatosEmpresaAction(empresaId: number, datos: unknown): Promise<Resultado> {
    try {
        const session = await getSession()
        if (!session) return { error: "No autorizado." }
        if (!empresaIdSchema.safeParse(empresaId).success) return { error: "Empresa no válida." }

        const { avisada } = await corregirDatosEmpresa(session.userId, empresaId, datos)
        revalidarEmpresa(empresaId)
        return { success: true, message: avisada ? "Datos corregidos. La empresa recibió un aviso." : "Datos corregidos. Su cuenta no está activa: no se le avisó." }
    } catch (error: unknown) {
        if (error instanceof ErrorProcesoSeleccion) return { error: error.message }
        logger.error("No se pudieron corregir los datos de la empresa", { empresaId, error: error instanceof Error ? error.message : String(error) })
        return { error: "No se pudieron corregir los datos. Intenta de nuevo." }
    }
}
