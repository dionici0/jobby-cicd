"use server"

import { revalidatePath } from "next/cache"
import { getSession } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { ACCION_ADMIN_DATOS_CAMBIADOS, ACTOR_ADMIN, OBJETIVO_ADMIN, nombreDeAdmin, registrarEnBitacora } from "@/lib/cuentas/bitacora"

function capitalizar(texto: string | null | undefined) {
    if (!texto) return "";
    return texto.trim().toLowerCase().replace(/(^|\s)\S/g, l => l.toUpperCase());
}

export async function completarPerfilAdmin(formData: FormData) {
    const session = await getSession();
    if (!session) return { error: "No autorizado." }

    const nombre = capitalizar(formData.get("nombre") as string);
    const apellidoPaterno = capitalizar(formData.get("apellidoPaterno") as string);
    const apellidoMaterno = capitalizar(formData.get("apellidoMaterno") as string);
    const telefono = formData.get("telefono") as string;

    if (!nombre || !apellidoPaterno) {
        return { error: "Nombre y Apellido Paterno son obligatorios." }
    }

    try {
        const adminData = await prisma.admin.findUnique({
            where: { usuarioId: session.userId }
        });

        if (!adminData) {
             return { error: "Tu usuario no tiene asignado el rol de jerarquía para completar perfil." }
        }
        // RN-ADM-02 (PM, 2026-11-22): «Mis Datos de Administrador» está en «Personal y Config», que es solo del
        // superadmin. Un admin normal solo completa su perfil la primera vez (si el script lo creó sin nombre); después
        // nadie edita sus datos desde el panel (pregunta abierta, fila 22 de «Detalles por definir»).
        if (!adminData.esSuperAdmin && adminData.nombre.trim()) {
            return { error: "Ya completaste tus datos; no se pueden cambiar desde tu cuenta." }
        }

        const antes = nombreDeAdmin(adminData)
        await prisma.$transaction(async (tx) => {
            await tx.admin.update({
                where: { usuarioId: session.userId },
                data: {
                    nombre,
                    apellidoPaterno,
                    apellidoMaterno: apellidoMaterno || null,
                    telefono: telefono || null
                }
            })
            // RN-ADM-07 (KAN-47): el nombre guardado en cada acción depende de este; un cambio de nombre queda registrado
            const despues = nombreDeAdmin({ nombre, apellidoPaterno })
            if (antes && antes !== despues) {
                await registrarEnBitacora(tx, {
                    actor: { tipo: ACTOR_ADMIN, adminId: adminData.id, nombre: antes }, accion: ACCION_ADMIN_DATOS_CAMBIADOS,
                    objetivoTipo: OBJETIVO_ADMIN, objetivoId: adminData.id, antes: { nombre: antes }, despues: { nombre: despues },
                })
            }
        })

        // HZ-116: el layout de /admin decide si muestra este formulario o el panel; sin refrescarlo, la pantalla se
        // quedaba en «Guardando...» aunque el nombre ya estuviera guardado
        revalidatePath("/admin", "layout")
        return { success: true }
    } catch (error) {
        console.error("Error al completar perfil admin:", error);
        return { error: "Ocurrió un error al guardar tus datos de administrador." }
    }
}
