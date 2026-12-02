import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { idsRetiradas, motivosDeRetiro } from "@/lib/vacanteRetiro"
import { ORDEN_VACANTES_ADMIN, SELECT_FILA_VACANTE_ADMIN, aFilaVacanteAdmin } from "@/lib/vacantesAdmin"
import TablaVacantesAdmin from "./TablaVacantesAdmin"

const MAXIMO_EN_FICHA = 20

/**
 * RN-ADM-06 (DEC-046): las vacantes de una empresa en su ficha del panel, con la misma acción de retirar. Va
 * aparte de `RevisionWizardClient.tsx`, que también tocan los tickets de la fila de empresa.
 */
export default async function VacantesEmpresaAdmin({ empresaId, puedeRetirar }: { empresaId: number; puedeRetirar: boolean }) {
    const where = { empresaId }
    const [filas, total] = await Promise.all([
        prisma.vacante.findMany({ where, orderBy: ORDEN_VACANTES_ADMIN, take: MAXIMO_EN_FICHA, select: SELECT_FILA_VACANTE_ADMIN }),
        prisma.vacante.count({ where }),
    ])
    const motivos = await motivosDeRetiro(prisma, idsRetiradas(filas))
    const vacantes = filas.map((fila) => aFilaVacanteAdmin(fila, motivos))

    return (
        <section className="mt-8" aria-labelledby="vacantes-empresa">
            <div className="flex items-baseline justify-between gap-4 mb-4">
                <h2 id="vacantes-empresa" className="text-xl font-bold text-gray-900">Vacantes</h2>
                {total > MAXIMO_EN_FICHA && (
                    <Link href={`/admin/vacantes?empresa=${empresaId}`} className="text-sm font-medium text-primary hover:underline">
                        Ver las {total} vacantes
                    </Link>
                )}
            </div>
            <TablaVacantesAdmin vacantes={vacantes} mostrarEmpresa={false} puedeRetirar={puedeRetirar} vacio="Esta empresa no ha publicado vacantes." />
        </section>
    )
}
