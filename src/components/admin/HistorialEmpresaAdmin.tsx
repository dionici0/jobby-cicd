import { historialEmpresa } from "@/lib/empresas/historialEmpresa"
import { formatearInstante } from "@/lib/fechasChetumal"

/**
 * RN-EMP-12, RN-EMP-16, RN-ADM-07 (DEC-021, DEC-050): el historial de la cuenta en la ficha de la empresa. Su solicitud,
 * los cambios de estado y de su cuenta, de correo y de nombre comercial, y la constancia fiscal, con quién y cuándo.
 */
export default async function HistorialEmpresaAdmin({ empresaId }: { empresaId: number }) {
    const registros = await historialEmpresa(empresaId)

    return (
        <section className="mt-8" aria-labelledby="historial-empresa">
            <h2 id="historial-empresa" className="mb-4 text-xl font-bold text-gray-900">Historial de la cuenta</h2>
            {registros.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-gray-200 bg-white p-6 text-sm text-gray-500">
                    Todavía no hay movimientos en la cuenta de esta empresa.
                </p>
            ) : (
                <ol className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
                    {registros.map((r) => (
                        <li key={r.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-gray-900">{r.titulo}</p>
                                {r.detalle && <p className="text-sm text-gray-600 break-words">{r.detalle}</p>}
                                {r.motivo && <p className="text-sm text-gray-500 break-words">Motivo: {r.motivo}</p>}
                            </div>
                            <div className="shrink-0 text-xs text-gray-500 sm:text-right">
                                <p>{formatearInstante(r.fecha, "fechaHora")}</p>
                                <p>{r.quien}</p>
                            </div>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    )
}
