"use server"

import { revalidatePath } from "next/cache"
import { getSession } from "@/lib/session"
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion"
import { crearAdmin, desactivarAdmin, reactivarAdmin, reenviarEnlaceAdmin } from "@/lib/admins/personal"

// RN-ADM-02 (DEC-048): «Personal y Config». El permiso del superadmin lo revisa `src/lib/admins/personal.ts` dentro
// de cada transacción, con la cuenta bloqueada.

/** `aviso`: la acción se hizo, pero el enlace no salió (la pantalla lo muestra como advertencia). */
type Resultado = { success: true; mensaje: string; aviso?: boolean } | { error: string }

function mensajeError(error: unknown, alternativa: string): { error: string } {
    if (error instanceof ErrorProcesoSeleccion) return { error: error.message }
    console.error(alternativa, error)
    return { error: alternativa }
}

function avisoEnlace(correo: string, enlaceEnviado: boolean) {
    // Textos provisionales (fila 22 de «Detalles por definir»)
    return enlaceEnviado
        ? `Le enviamos a ${correo} un enlace para crear su contraseña. Vence en 24 horas.`
        : `No pudimos enviar el enlace a ${correo}. Intenta con «Reenviar enlace» en unos minutos.`
}

export async function crearAdminAction(entrada: unknown): Promise<Resultado> {
    const session = await getSession()
    if (!session) return { error: "No autorizado." }
    try {
        const { correo, enlaceEnviado } = await crearAdmin(session.userId, entrada)
        revalidatePath("/admin/configuracion")
        return { success: true, mensaje: `Admin creado. ${avisoEnlace(correo, enlaceEnviado)}`, aviso: !enlaceEnviado }
    } catch (error) {
        return mensajeError(error, "No se pudo crear al admin.")
    }
}

export async function reenviarEnlaceAdminAction(adminId: number): Promise<Resultado> {
    const session = await getSession()
    if (!session) return { error: "No autorizado." }
    if (!Number.isInteger(adminId) || adminId < 1) return { error: "Admin inválido." }
    try {
        const { correo, enlaceEnviado } = await reenviarEnlaceAdmin(session.userId, adminId)
        return enlaceEnviado ? { success: true, mensaje: avisoEnlace(correo, true) } : { error: avisoEnlace(correo, false) }
    } catch (error) {
        return mensajeError(error, "No se pudo reenviar el enlace.")
    }
}

export async function desactivarAdminAction(adminId: number, motivo: string): Promise<Resultado> {
    const session = await getSession()
    if (!session) return { error: "No autorizado." }
    if (!Number.isInteger(adminId) || adminId < 1) return { error: "Admin inválido." }
    try {
        await desactivarAdmin(session.userId, adminId, motivo)
        revalidatePath("/admin/configuracion")
        return { success: true, mensaje: "Admin desactivado. Ya no puede entrar y sus sesiones se cerraron." }
    } catch (error) {
        return mensajeError(error, "No se pudo desactivar al admin.")
    }
}

export async function reactivarAdminAction(adminId: number, motivo: string): Promise<Resultado> {
    const session = await getSession()
    if (!session) return { error: "No autorizado." }
    if (!Number.isInteger(adminId) || adminId < 1) return { error: "Admin inválido." }
    try {
        const { enlaceEnviado } = await reactivarAdmin(session.userId, adminId, motivo)
        revalidatePath("/admin/configuracion")
        if (enlaceEnviado === null) return { success: true, mensaje: "Admin reactivado. Ya puede entrar con su contraseña." }
        return {
            success: true,
            mensaje: enlaceEnviado
                ? "Admin reactivado. Como todavía no creaba su contraseña, le reenviamos el enlace."
                : "Admin reactivado, pero no pudimos enviarle el enlace. Intenta con «Reenviar enlace».",
            aviso: !enlaceEnviado,
        }
    } catch (error) {
        return mensajeError(error, "No se pudo reactivar al admin.")
    }
}
