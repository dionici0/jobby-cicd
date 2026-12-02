import { prisma } from "@/lib/prisma"
import { Settings2 } from "lucide-react"
import FormEditarPerfil from "./FormEditarPerfil"
import AdminsConfiguracion from "@/components/admin/AdminsConfiguracion"
import { exigirPermisoAdmin } from "@/lib/auth/exigirPermisoAdmin"
import { listarAdmins } from "@/lib/admins/personal"

/**
 * RN-ADM-02 (DEC-048): «Personal y Config» es solo del superadmin; el servidor lo revisa, no solo el menú. Un admin
 * normal vuelve al Dashboard y no ve la lista de admins. Sus datos los escribe el superadmin al crearlo (PM, 2026-11-22).
 */
export default async function AdminConfiguracionPage() {
    const usuarioId = await exigirPermisoAdmin("admin.configuracion.ver")

    const [adminActual, admins] = await Promise.all([
        prisma.admin.findUnique({ where: { usuarioId } }),
        listarAdmins(usuarioId),
    ])

    return (
        <div className="p-6 lg:p-10 max-w-5xl mx-auto font-sans">
            <header className="mb-8 border-b border-gray-100 pb-6">
                <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">Configuración y Personal</h1>
                <p className="text-gray-500 text-sm">Gestiona quién tiene acceso de nivel administrativo a Joby.</p>
            </header>

            <div className="max-w-3xl space-y-8">
                <div className="space-y-4">
                    <h2 className="text-lg font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                        <Settings2 className="w-5 h-5 text-gray-500" />
                        Mis Datos de Administrador
                    </h2>
                    <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm">
                        <FormEditarPerfil adminActual={adminActual} />
                    </div>
                </div>

                <AdminsConfiguracion admins={admins} />
            </div>
        </div>
    )
}
