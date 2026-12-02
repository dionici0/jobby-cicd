import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { exigirPermisoAdmin } from "@/lib/auth/exigirPermisoAdmin"
import { formatearInstante } from "@/lib/fechasChetumal"
import EstadoCuentaAdmin from "@/components/admin/EstadoCuentaAdmin"
import CorregirMatriculaAdmin from "@/components/admin/CorregirMatriculaAdmin"
import { historialMatricula } from "@/lib/cuentas/matricula"
import { puedeAcceder } from "@/lib/permisosAdmin"

export const dynamic = "force-dynamic"

const ESTATUS_ACADEMICO: Record<string, string> = { ACTIVO: "Activo", EGRESADO: "Egresado" }

/**
 * RN-ADM-09 (DEC-045): ficha del estudiante para la escuela: datos de cuenta, estatus académico y estado
 * de la cuenta, con desactivar y reactivar (RN-CTA-11) y corregir la matrícula (RN-CTA-20). No muestra
 * sus postulaciones.
 */
export default async function FichaEstudianteAdminPage(props: { params: Promise<{ id: string }> }) {
    const adminUsuarioId = await exigirPermisoAdmin("admin.estudiantes.ver")
    const { id } = await props.params
    const estudianteId = Number(id)
    if (!Number.isInteger(estudianteId) || estudianteId < 1) notFound()

    const estudiante = await prisma.estudiante.findUnique({
        where: { id: estudianteId },
        select: {
            nombre: true, apellidoPaterno: true, apellidoMaterno: true, matricula: true,
            estatus_academico: true, periodo_academico: true,
            carrera: { select: { nombre: true } },
            usuario: {
                select: {
                    id: true, correo: true, createdAt: true, verifiedAt: true,
                    estadoCuenta: true, estadoCuentaAt: true, estadoCuentaMotivo: true,
                },
            },
        },
    })
    if (!estudiante) notFound()
    const { usuario } = estudiante
    const historial = (await historialMatricula(estudianteId)).map((c) => ({ ...c, fecha: formatearInstante(c.fecha, "larga") }))
    // El botón se muestra solo a quien el servidor le deja corregir (RN-CTA-20)
    const perfilAdmin = await prisma.admin.findUnique({ where: { usuarioId: adminUsuarioId }, select: { esSuperAdmin: true } })
    const puedeCorregir = puedeAcceder({ rol: "ADMIN", esSuperAdmin: perfilAdmin?.esSuperAdmin }, "admin.estudiantes.matricula.corregir")
    const nombre = [estudiante.nombre, estudiante.apellidoPaterno, estudiante.apellidoMaterno].filter(Boolean).join(" ")

    const datos: [string, string][] = [
        ["Correo", usuario.correo],
        ["Registro", formatearInstante(usuario.createdAt, "larga")],
        ["Correo verificado", usuario.verifiedAt ? formatearInstante(usuario.verifiedAt, "larga") : "No"],
        ["Carrera", estudiante.carrera?.nombre ?? "—"],
        ["Estatus académico", ESTATUS_ACADEMICO[estudiante.estatus_academico] ?? estudiante.estatus_academico],
        ["Cuatrimestre", estudiante.periodo_academico ? String(estudiante.periodo_academico) : "—"],
    ]

    return (
        <div className="p-6 lg:p-10 max-w-4xl mx-auto font-sans">
            <Link href="/admin/estudiantes" className="inline-flex items-center text-sm font-medium text-gray-500 hover:text-primary transition-colors mb-4">
                <ChevronLeft className="w-4 h-4 mr-1" /> Volver a Estudiantes
            </Link>
            <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-6">{nombre}</h1>

            <EstadoCuentaAdmin
                usuarioId={usuario.id}
                rol="ESTUDIANTE"
                estado={usuario.estadoCuenta}
                cambioAt={formatearInstante(usuario.estadoCuentaAt, "larga")}
                motivo={usuario.estadoCuentaMotivo}
            />

            <CorregirMatriculaAdmin estudianteId={estudianteId} matricula={estudiante.matricula} historial={historial} puedeCorregir={puedeCorregir} />

            <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                <h2 className="text-sm font-bold text-gray-900 mb-4">Datos de la cuenta</h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {datos.map(([etiqueta, valor]) => (
                        <div key={etiqueta}>
                            <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">{etiqueta}</dt>
                            <dd className="text-sm text-gray-800 mt-0.5 break-words">{valor}</dd>
                        </div>
                    ))}
                </dl>
            </section>
        </div>
    )
}
