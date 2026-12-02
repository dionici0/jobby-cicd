"use server"

import { after } from "next/server"
import { revalidatePath, revalidateTag } from "next/cache"
import { getSession } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { puedeAcceder, type AccionAdministrativa } from "@/lib/permisosAdmin"
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion"
import { z } from "zod"
import { MAX_CARACTERES_MOTIVO, desactivarCuenta, procesarCierresDesactivacion, reactivarCuenta } from "@/lib/cuentas/desactivacion"
import { corregirMatricula } from "@/lib/cuentas/matricula"
import { enviarCorreosAlTerminar } from "@/lib/notificaciones/envioAlMomento"

const entradaSchema = z.object({
    usuarioId: z.number().int().positive(),
    motivo: z.string().max(MAX_CARACTERES_MOTIVO, `El motivo no puede pasar de ${MAX_CARACTERES_MOTIVO} caracteres.`),
})

function leerEntrada(usuarioId: unknown, motivo: unknown) {
    const entrada = entradaSchema.safeParse({ usuarioId, motivo: motivo ?? "" })
    if (!entrada.success) throw new ErrorProcesoSeleccion(entrada.error.issues[0]?.message ?? "Datos inválidos.")
    return entrada.data
}

// RN-CTA-11, RN-ADM-05 (DEC-011, DEC-045): la escuela desactiva o reactiva cuentas de estudiantes y
// empresas desde su panel.

async function adminConPermiso(accion: AccionAdministrativa): Promise<number> {
    const session = await getSession()
    if (!session) throw new ErrorProcesoSeleccion("No autorizado.")
    const usuario = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { id: true, rol: true, admin: { select: { esSuperAdmin: true } } },
    })
    if (!usuario?.admin || !puedeAcceder({ rol: usuario.rol, esSuperAdmin: usuario.admin.esSuperAdmin }, accion)) {
        throw new ErrorProcesoSeleccion("No tienes permisos para esta acción administrativa.")
    }
    return usuario.id
}

function mensajeError(error: unknown, alternativa: string) {
    if (error instanceof ErrorProcesoSeleccion) return error.message
    console.error(alternativa, error)
    return alternativa
}

function revalidarPaneles() {
    revalidatePath("/admin/estudiantes", "layout")
    revalidatePath("/admin/empresas", "layout")
    // Las bandejas de chat guardan nombres unos segundos (RN-GEN-05)
    revalidateTag("chat-bandeja", "max")
    revalidateTag("chat-solicitudes", "max")
}

export async function desactivarCuentaAction(usuarioId: number, motivo: string) {
    try {
        const adminId = await adminConPermiso("admin.cuentas.desactivar")
        const entrada = leerEntrada(usuarioId, motivo)
        const { trabajosCierre } = await desactivarCuenta(adminId, entrada.usuarioId, entrada.motivo)
        // "De inmediato": los candidatos de una empresa reciben su respuesta en cuanto termina la desactivación
        if (trabajosCierre.length > 0) {
            // KAN-29: los correos de esos cierres salen cuando cada lote ya se confirmó (un `after()` anidado correría antes)
            after(() => enviarCorreosAlTerminar(() => procesarCierresDesactivacion(trabajosCierre)).catch((error) => {
                console.error("[desactivar] No se pudieron terminar los cierres; la tarea diaria los retoma:", error)
            }))
        }
        revalidarPaneles()
        return { success: true as const }
    } catch (error) {
        return { error: mensajeError(error, "No se pudo desactivar la cuenta.") }
    }
}

export async function reactivarCuentaAdminAction(usuarioId: number, motivo: string) {
    try {
        const adminId = await adminConPermiso("admin.cuentas.reactivar")
        const entrada = leerEntrada(usuarioId, motivo)
        await reactivarCuenta(adminId, entrada.usuarioId, entrada.motivo)
        revalidarPaneles()
        return { success: true as const }
    } catch (error) {
        return { error: mensajeError(error, "No se pudo reactivar la cuenta.") }
    }
}

const correccionSchema = z.object({
    estudianteId: z.number().int().positive(),
    matricula: z.string().max(20),
    motivo: z.string(),
})

/** RN-CTA-20 (DEC-013): la escuela corrige la matrícula de un estudiante con un motivo (RN-ADM-07). */
export async function corregirMatriculaAction(estudianteId: number, matricula: string, motivo: string) {
    try {
        const adminId = await adminConPermiso("admin.estudiantes.matricula.corregir")
        const entrada = correccionSchema.safeParse({ estudianteId, matricula, motivo })
        if (!entrada.success) throw new ErrorProcesoSeleccion("Datos inválidos.")
        await corregirMatricula(adminId, entrada.data.estudianteId, entrada.data.matricula, entrada.data.motivo)
        revalidatePath("/admin/estudiantes", "layout")
        revalidatePath("/configuracion")
        return { success: true as const }
    } catch (error) {
        return { error: mensajeError(error, "No se pudo corregir la matrícula.") }
    }
}
