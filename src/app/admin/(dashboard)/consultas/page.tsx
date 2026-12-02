import type { Metadata } from "next"
import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { exigirPermisoAdmin } from "@/lib/auth/exigirPermisoAdmin"
import { puedeAcceder } from "@/lib/permisosAdmin"
import {
    SELECT_CONSULTA, TAMANO_PAGINA_CONSULTAS, enlaceBandeja, filtroConsultas, leerFiltrosConsultas, ordenConsultas,
    type EstadoBandeja,
} from "@/lib/soporte/bandejaConsultas"
import TarjetaConsulta from "@/components/admin/TarjetaConsulta"

export const metadata: Metadata = { title: "Consultas | Admin Joby" }
export const dynamic = "force-dynamic"

const PESTANAS: Array<{ estado: EstadoBandeja; etiqueta: string; vacio: string }> = [
    { estado: "pendientes", etiqueta: "Pendientes", vacio: "No hay consultas pendientes." },
    { estado: "atendidas", etiqueta: "Atendidas", vacio: "Todavía no hay consultas atendidas." },
]

/**
 * RN-NOT-10 (DEC-056, KAN-44): la bandeja de consultas del Centro de ayuda. «Pendientes», de la más antigua a la más
 * reciente, y «Atendidas», que es el archivo: no se borra nada (PM, 2026-11-23). Textos provisionales.
 */
export default async function ConsultasAdminPage(props: { searchParams?: Promise<{ estado?: string; page?: string }> }) {
    const adminUsuarioId = await exigirPermisoAdmin("admin.consultas.ver")
    const { estado, pagina: paginaPedida } = leerFiltrosConsultas(await props.searchParams)

    const [pendientes, atendidas, perfilAdmin] = await Promise.all([
        prisma.consultaSoporte.count({ where: filtroConsultas("pendientes") }),
        prisma.consultaSoporte.count({ where: filtroConsultas("atendidas") }),
        prisma.admin.findUnique({ where: { usuarioId: adminUsuarioId }, select: { esSuperAdmin: true } }),
    ])
    const total = estado === "atendidas" ? atendidas : pendientes
    const paginas = Math.max(1, Math.ceil(total / TAMANO_PAGINA_CONSULTAS))
    // Al atender la última de una página, la bandeja muestra la anterior en lugar de una página vacía
    const pagina = Math.min(paginaPedida, paginas)
    const consultas = await prisma.consultaSoporte.findMany({
        where: filtroConsultas(estado),
        orderBy: ordenConsultas(estado),
        skip: (pagina - 1) * TAMANO_PAGINA_CONSULTAS,
        take: TAMANO_PAGINA_CONSULTAS,
        select: SELECT_CONSULTA,
    })
    const puedeAtender = puedeAcceder({ rol: "ADMIN", esSuperAdmin: perfilAdmin?.esSuperAdmin }, "admin.consultas.atender")
    const conteo: Record<EstadoBandeja, number> = { pendientes, atendidas }
    const pestana = PESTANAS.find((p) => p.estado === estado)!

    return (
        <div className="p-6 lg:p-10 max-w-4xl mx-auto font-sans">
            <header className="mb-8">
                <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">Consultas</h1>
                <p className="text-gray-500 text-sm">Las preguntas que llegan desde el Centro de ayuda. Responde desde tu correo y márcalas como atendidas.</p>
            </header>

            <nav className="flex gap-2 mb-6" aria-label="Estado de las consultas">
                {PESTANAS.map((p) => {
                    const activa = p.estado === estado
                    return (
                        <Link
                            key={p.estado}
                            href={enlaceBandeja(p.estado)}
                            aria-current={activa ? "page" : undefined}
                            className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${activa ? "bg-primary text-white border-primary" : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"}`}
                        >
                            {p.etiqueta} ({conteo[p.estado]})
                        </Link>
                    )
                })}
            </nav>

            {consultas.length === 0 ? (
                <p className="bg-white rounded-2xl border border-gray-100 p-8 text-center text-sm text-gray-500">{pestana.vacio}</p>
            ) : (
                <div className="space-y-4">
                    {consultas.map((consulta) => (
                        <TarjetaConsulta key={consulta.id} consulta={consulta} puedeAtender={puedeAtender} />
                    ))}
                </div>
            )}

            {paginas > 1 && (
                <nav className="flex items-center justify-between mt-6 text-sm text-gray-600" aria-label="Páginas">
                    <span>Página {pagina} de {paginas}</span>
                    <div className="flex gap-2">
                        {pagina > 1 && <Link className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50" href={enlaceBandeja(estado, pagina - 1)}>Anterior</Link>}
                        {pagina < paginas && <Link className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50" href={enlaceBandeja(estado, pagina + 1)}>Siguiente</Link>}
                    </div>
                </nav>
            )}
        </div>
    )
}
