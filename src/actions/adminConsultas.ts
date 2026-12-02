"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getSession } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { puedeAcceder } from "@/lib/permisosAdmin"
import { ErrorConsulta, marcarConsultaAtendida, regresarConsultaAPendientes } from "@/lib/soporte/atenderConsulta"

// RN-NOT-10 (DEC-056, KAN-44): la bandeja de consultas del Centro de ayuda. Cualquier admin las marca como atendidas o
// las regresa a pendientes.

// Un id que no cabe en la columna (INT4) no llega a la base (revisión)
const idSchema = z.number().int().positive().max(2_147_483_647)

type Resultado = { success: true } | { error: string }

async function adminQueAtiende() {
    const session = await getSession()
    if (!session) throw new ErrorConsulta("No autorizado.")
    const usuario = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { rol: true, admin: { select: { id: true, nombre: true, apellidoPaterno: true, esSuperAdmin: true } } },
    })
    if (!usuario?.admin || !puedeAcceder({ rol: usuario.rol, esSuperAdmin: usuario.admin.esSuperAdmin }, "admin.consultas.atender")) {
        throw new ErrorConsulta("No tienes permisos para esta acción administrativa.")
    }
    return usuario.admin
}

async function ejecutar(consultaId: unknown, accion: typeof marcarConsultaAtendida | typeof regresarConsultaAPendientes, alternativa: string): Promise<Resultado> {
    try {
        const admin = await adminQueAtiende()
        const id = idSchema.safeParse(consultaId)
        if (!id.success) throw new ErrorConsulta("Consulta no válida.")
        await accion(admin, id.data)
        revalidatePath("/admin/consultas", "layout")
        revalidatePath("/admin")
        return { success: true }
    } catch (error) {
        if (error instanceof ErrorConsulta) return { error: error.message }
        console.error(alternativa, error)
        return { error: alternativa }
    }
}

export async function marcarConsultaAtendidaAction(consultaId: number): Promise<Resultado> {
    return ejecutar(consultaId, marcarConsultaAtendida, "No se pudo marcar la consulta como atendida.")
}

export async function regresarConsultaAPendientesAction(consultaId: number): Promise<Resultado> {
    return ejecutar(consultaId, regresarConsultaAPendientes, "No se pudo regresar la consulta a pendientes.")
}
