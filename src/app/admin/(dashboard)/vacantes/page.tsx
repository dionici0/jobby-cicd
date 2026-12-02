import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { exigirPermisoAdmin } from "@/lib/auth/exigirPermisoAdmin"
import { puedeAcceder } from "@/lib/permisosAdmin"
import { idsRetiradas, motivosDeRetiro } from "@/lib/vacanteRetiro"
import {
    LARGO_MAXIMO_BUSQUEDA, OPCIONES_ESTADO_ADMIN, ORDEN_VACANTES_ADMIN, SELECT_FILA_VACANTE_ADMIN, aFilaVacanteAdmin,
    filtroVacantesAdmin, leerFiltrosVacantesAdmin,
} from "@/lib/vacantesAdmin"
import TablaVacantesAdmin from "@/components/admin/TablaVacantesAdmin"

export const dynamic = "force-dynamic"

const TAMANO_PAGINA = 20

/** RN-ADM-06 (DEC-046): la escuela ve las vacantes de todas las empresas, las filtra y puede retirar una. */
export default async function VacantesAdminPage(props: { searchParams?: Promise<{ empresa?: string; estado?: string; page?: string; q?: string | string[] }> }) {
    const adminUsuarioId = await exigirPermisoAdmin("admin.vacantes.ver")
    const { empresaId, estado, q, pagina } = leerFiltrosVacantesAdmin(await props.searchParams)
    const where = filtroVacantesAdmin({ empresaId, estado, q })

    const [filas, total, empresas, perfilAdmin] = await Promise.all([
        prisma.vacante.findMany({
            where,
            orderBy: ORDEN_VACANTES_ADMIN,
            skip: (pagina - 1) * TAMANO_PAGINA,
            take: TAMANO_PAGINA,
            select: SELECT_FILA_VACANTE_ADMIN,
        }),
        prisma.vacante.count({ where }),
        // Para el filtro: las empresas que tienen al menos una vacante
        prisma.empresa.findMany({
            where: { vacantes: { some: {} } },
            orderBy: [{ nombre_comercial: "asc" }, { id: "asc" }],
            select: { id: true, nombre_comercial: true },
        }),
        prisma.admin.findUnique({ where: { usuarioId: adminUsuarioId }, select: { esSuperAdmin: true } }),
    ])
    // El botón «Retirar» solo para quien tiene el permiso; la acción lo revisa de nuevo
    const puedeRetirar = puedeAcceder({ rol: "ADMIN", esSuperAdmin: perfilAdmin?.esSuperAdmin }, "admin.vacantes.retirar")
    const motivos = await motivosDeRetiro(prisma, idsRetiradas(filas))
    const vacantes = filas.map((fila) => aFilaVacanteAdmin(fila, motivos))

    const paginas = Math.max(1, Math.ceil(total / TAMANO_PAGINA))
    const enlace = (p: number) => `/admin/vacantes?${new URLSearchParams({
        ...(empresaId ? { empresa: String(empresaId) } : {}),
        ...(estado ? { estado } : {}),
        ...(q ? { q } : {}),
        page: String(p),
    })}`
    const claseCampo = "w-full sm:w-auto px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"

    return (
        <div className="p-6 lg:p-10 max-w-7xl mx-auto font-sans">
            <header className="mb-8">
                <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">Vacantes</h1>
                <p className="text-gray-500 text-sm">Las vacantes de todas las empresas. Retira una si tiene un problema; sus candidatos pendientes reciben respuesta en ese momento.</p>
            </header>

            <form className="flex flex-col sm:flex-row gap-3 mb-6" aria-label="Filtrar vacantes">
                <label className="sr-only" htmlFor="filtro-texto">Buscar por título o empresa</label>
                <input
                    id="filtro-texto"
                    type="search"
                    name="q"
                    defaultValue={q ?? ""}
                    maxLength={LARGO_MAXIMO_BUSQUEDA}
                    placeholder="Buscar por título o empresa"
                    className={`${claseCampo} sm:min-w-64 sm:flex-1`}
                />
                <label className="sr-only" htmlFor="filtro-empresa">Empresa</label>
                <select id="filtro-empresa" name="empresa" defaultValue={empresaId ? String(empresaId) : ""} className={claseCampo}>
                    <option value="">Todas las empresas</option>
                    {empresas.map((e) => <option key={e.id} value={e.id}>{e.nombre_comercial}</option>)}
                </select>
                <label className="sr-only" htmlFor="filtro-estado">Estado</label>
                <select id="filtro-estado" name="estado" defaultValue={estado ?? ""} className={claseCampo}>
                    <option value="">Todos los estados</option>
                    {OPCIONES_ESTADO_ADMIN.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
                </select>
                <button type="submit" className="px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90">Filtrar</button>
                {(empresaId || estado || q) && (
                    <Link href="/admin/vacantes" className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-600 hover:bg-gray-50 text-center">Quitar filtros</Link>
                )}
            </form>

            <TablaVacantesAdmin vacantes={vacantes} puedeRetirar={puedeRetirar} vacio="No hay vacantes con estos filtros." />

            <nav className="flex items-center justify-between mt-4 text-sm text-gray-600">
                <span>{paginas > 1 ? `Página ${pagina} de ${paginas} · ` : ""}{total === 1 ? "1 vacante" : `${total} vacantes`}</span>
                {paginas > 1 && (
                    <div className="flex gap-2">
                        {pagina > 1 && <Link className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50" href={enlace(pagina - 1)}>Anterior</Link>}
                        {pagina < paginas && <Link className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50" href={enlace(pagina + 1)}>Siguiente</Link>}
                    </div>
                )}
            </nav>
        </div>
    )
}
