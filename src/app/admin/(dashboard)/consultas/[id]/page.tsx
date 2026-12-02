import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { exigirPermisoAdmin } from "@/lib/auth/exigirPermisoAdmin"
import { puedeAcceder } from "@/lib/permisosAdmin"
import { SELECT_CONSULTA, enlaceBandeja } from "@/lib/soporte/bandejaConsultas"
import TarjetaConsulta from "@/components/admin/TarjetaConsulta"

export const metadata: Metadata = { title: "Consulta | Admin Joby" }
export const dynamic = "force-dynamic"

/** El id más grande que cabe en la columna (INT4). */
const ID_MAXIMO = 2_147_483_647

/** RN-NOT-10 (DEC-056, KAN-44): una consulta del Centro de ayuda. Aquí llevan el aviso de la campana y el correo. */
export default async function ConsultaAdminPage(props: { params: Promise<{ id: string }> }) {
    const adminUsuarioId = await exigirPermisoAdmin("admin.consultas.ver")
    const { id } = await props.params
    // Solo ids que caben en la columna (INT4): uno más grande daría error en lugar de 404 (revisión)
    const consultaId = /^\d{1,10}$/.test(id) ? Number(id) : NaN
    if (!Number.isSafeInteger(consultaId) || consultaId > ID_MAXIMO) notFound()

    const [consulta, perfilAdmin] = await Promise.all([
        prisma.consultaSoporte.findUnique({ where: { id: consultaId }, select: SELECT_CONSULTA }),
        prisma.admin.findUnique({ where: { usuarioId: adminUsuarioId }, select: { esSuperAdmin: true } }),
    ])
    if (!consulta) notFound()
    const puedeAtender = puedeAcceder({ rol: "ADMIN", esSuperAdmin: perfilAdmin?.esSuperAdmin }, "admin.consultas.atender")

    return (
        <div className="p-6 lg:p-10 max-w-4xl mx-auto font-sans">
            <Link
                href={enlaceBandeja(consulta.atendidaAt ? "atendidas" : "pendientes")}
                className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800 mb-6"
            >
                <ArrowLeft className="w-4 h-4" /> Volver a la bandeja
            </Link>
            <h1 className="sr-only">Consulta de {consulta.nombre}</h1>
            <TarjetaConsulta consulta={consulta} puedeAtender={puedeAtender} enlazarTitulo={false} />
        </div>
    )
}
