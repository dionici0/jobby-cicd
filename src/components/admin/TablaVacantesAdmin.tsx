import Link from "next/link"
import { clasesBadgeEstatus } from "@/lib/vacanteEstatus"
import type { FilaVacanteAdmin } from "@/lib/vacantesAdmin"
import RetirarVacanteBoton from "./RetirarVacanteBoton"

interface TablaVacantesAdminProps {
    vacantes: FilaVacanteAdmin[]
    /** En la ficha de una empresa no hace falta la columna de la empresa. */
    mostrarEmpresa?: boolean
    vacio: string
    /** Solo quien tiene `admin.vacantes.retirar` ve el botón; el servidor lo revisa de nuevo. */
    puedeRetirar: boolean
}

/** RN-ADM-06: la tabla de vacantes del panel, con «Retirar» mientras la vacante no esté concluida (RN-VAC-12). */
export default function TablaVacantesAdmin({ vacantes, mostrarEmpresa = true, vacio, puedeRetirar }: TablaVacantesAdminProps) {
    const columnas = mostrarEmpresa ? 6 : 5
    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                    <tr>
                        <th className="px-4 py-3">Vacante</th>
                        {mostrarEmpresa && <th className="px-4 py-3">Empresa</th>}
                        <th className="px-4 py-3">Estado</th>
                        <th className="px-4 py-3">Pendientes</th>
                        <th className="px-4 py-3">Fecha límite</th>
                        <th className="px-4 py-3"><span className="sr-only">Acciones</span></th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {vacantes.map((v) => (
                        <tr key={v.id} className="hover:bg-gray-50 align-top">
                            <td className="px-4 py-3">
                                <p className="font-semibold text-gray-900">{v.titulo}</p>
                                <p className="text-xs text-gray-400">Publicada el {v.publicada}</p>
                            </td>
                            {mostrarEmpresa && (
                                <td className="px-4 py-3">
                                    <Link href={`/admin/empresas/${v.empresa.id}`} className="text-gray-700 hover:text-primary">
                                        {v.empresa.nombre}
                                    </Link>
                                </td>
                            )}
                            <td className="px-4 py-3">
                                <span className={`inline-flex px-2.5 py-0.5 rounded-full border text-xs font-bold ${clasesBadgeEstatus(v.estatus)}`}>
                                    {v.etiquetaEstatus}
                                </span>
                                {v.retiro && (
                                    <p className="text-xs text-red-700 mt-1 max-w-xs">
                                        Retirada por la escuela{v.retiro.motivo ? `: ${v.retiro.motivo}` : ""}
                                    </p>
                                )}
                            </td>
                            <td className="px-4 py-3 text-gray-700">{v.pendientes}</td>
                            <td className="px-4 py-3 text-gray-600">{v.fechaLimite ?? "Sin fecha"}</td>
                            <td className="px-4 py-3 text-right">
                                {puedeRetirar && v.retirable && (
                                    <RetirarVacanteBoton vacanteId={v.id} titulo={v.titulo} empresa={v.empresa.nombre} pendientes={v.pendientes} />
                                )}
                            </td>
                        </tr>
                    ))}
                    {vacantes.length === 0 && (
                        <tr><td colSpan={columnas} className="px-4 py-10 text-center text-gray-500">{vacio}</td></tr>
                    )}
                </tbody>
            </table>
        </div>
    )
}
