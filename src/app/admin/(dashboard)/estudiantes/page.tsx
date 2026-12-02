import Link from "next/link"
import { Search } from "lucide-react"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { exigirPermisoAdmin } from "@/lib/auth/exigirPermisoAdmin"
import { COLOR_ESTADO_CUENTA, ETIQUETA_ESTADO_CUENTA } from "@/lib/auth/etiquetasEstadoCuenta"

export const dynamic = "force-dynamic"

const TAMANO_PAGINA = 20

/** RN-ADM-09 (DEC-045): la escuela busca estudiantes por nombre, matrícula o correo. No ve postulaciones. */
export default async function EstudiantesAdminPage(props: { searchParams?: Promise<{ q?: string; page?: string }> }) {
    await exigirPermisoAdmin("admin.estudiantes.ver")
    const sp = await props.searchParams
    const q = typeof sp?.q === "string" ? sp.q.trim().slice(0, 100) : ""
    const pagina = Math.max(1, Number(sp?.page ?? "1") || 1)

    const palabras = q.split(/\s+/).filter(Boolean)
    const where: Prisma.EstudianteWhereInput = palabras.length > 0 ? {
        AND: palabras.map((palabra) => ({
            OR: [
                { nombre: { contains: palabra, mode: "insensitive" } },
                { apellidoPaterno: { contains: palabra, mode: "insensitive" } },
                { apellidoMaterno: { contains: palabra, mode: "insensitive" } },
                { matricula: { contains: palabra } },
                { usuario: { correo: { contains: palabra.toLowerCase() } } },
            ],
        })),
    } : {}

    const [estudiantes, total] = await Promise.all([
        prisma.estudiante.findMany({
            where,
            orderBy: [{ apellidoPaterno: "asc" }, { nombre: "asc" }, { id: "asc" }],
            skip: (pagina - 1) * TAMANO_PAGINA,
            take: TAMANO_PAGINA,
            select: {
                id: true, nombre: true, apellidoPaterno: true, apellidoMaterno: true, matricula: true,
                carrera: { select: { nombre: true } },
                usuario: { select: { correo: true, estadoCuenta: true } },
            },
        }),
        prisma.estudiante.count({ where }),
    ])
    const paginas = Math.max(1, Math.ceil(total / TAMANO_PAGINA))
    const enlace = (p: number) => `/admin/estudiantes?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`

    return (
        <div className="p-6 lg:p-10 max-w-7xl mx-auto font-sans">
            <header className="mb-8">
                <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">Estudiantes</h1>
                <p className="text-gray-500 text-sm">Busca un estudiante para ver su ficha y el estado de su cuenta.</p>
            </header>

            <form className="relative w-full md:w-96 mb-6">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                    name="q"
                    defaultValue={q}
                    placeholder="Nombre, matrícula o correo..."
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition"
                />
            </form>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                        <tr>
                            <th className="px-4 py-3">Nombre</th>
                            <th className="px-4 py-3">Matrícula</th>
                            <th className="px-4 py-3">Correo</th>
                            <th className="px-4 py-3">Carrera</th>
                            <th className="px-4 py-3">Cuenta</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {estudiantes.map((e) => (
                            <tr key={e.id} className="hover:bg-gray-50">
                                <td className="px-4 py-3 font-semibold text-gray-900">
                                    <Link href={`/admin/estudiantes/${e.id}`} className="hover:text-primary">
                                        {[e.nombre, e.apellidoPaterno, e.apellidoMaterno].filter(Boolean).join(" ")}
                                    </Link>
                                </td>
                                <td className="px-4 py-3 font-mono text-gray-700">{e.matricula}</td>
                                <td className="px-4 py-3 text-gray-600">{e.usuario.correo}</td>
                                <td className="px-4 py-3 text-gray-600">{e.carrera?.nombre ?? "—"}</td>
                                <td className="px-4 py-3">
                                    <span className={`inline-flex px-2.5 py-0.5 rounded-full border text-xs font-bold ${COLOR_ESTADO_CUENTA[e.usuario.estadoCuenta]}`}>
                                        {ETIQUETA_ESTADO_CUENTA[e.usuario.estadoCuenta]}
                                    </span>
                                </td>
                            </tr>
                        ))}
                        {estudiantes.length === 0 && (
                            <tr><td colSpan={5} className="px-4 py-10 text-center text-gray-500">No hay estudiantes que coincidan con la búsqueda.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            {paginas > 1 && (
                <nav className="flex items-center justify-between mt-4 text-sm text-gray-600">
                    <span>Página {pagina} de {paginas} · {total} estudiantes</span>
                    <div className="flex gap-2">
                        {pagina > 1 && <Link className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50" href={enlace(pagina - 1)}>Anterior</Link>}
                        {pagina < paginas && <Link className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50" href={enlace(pagina + 1)}>Siguiente</Link>}
                    </div>
                </nav>
            )}
        </div>
    )
}
