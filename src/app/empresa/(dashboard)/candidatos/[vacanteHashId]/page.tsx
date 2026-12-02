import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { MOTIVO_BAJA_ESTUDIANTE, esCandidaturaVisibleParaEmpresa } from "@/lib/reglasPostulacion";
import { SELECT_VISIBILIDAD_ESTUDIANTE, estudianteVisible } from "@/lib/cuentas/visibilidad";
import { decodeId } from "@/lib/utils/hash";
import { resumenCandidato } from "@/lib/postulaciones/snapshot";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, Calendar, Lock } from "lucide-react";
import Link from "next/link";
import TablaCandidatosClient from "@/components/empresa/TablaCandidatosClient";
import { formatearInstante } from "@/lib/fechasChetumal";
import { motivoSinPermiso, permisosEmpresa } from "@/lib/empresas/permisosEmpresa";

function VolverAMisVacantes() {
    return (
        <Link
            href="/empresa/vacantes"
            className="inline-flex items-center gap-2 text-gray-400 hover:text-teal-600 font-bold mb-8 transition-colors group"
        >
            <div className="p-2 bg-gray-50 rounded-xl group-hover:bg-teal-50 transition-colors">
                <ChevronLeft className="w-4 h-4" />
            </div>
            Volver a mis vacantes
        </Link>
    );
}

export default async function CandidatosVacantePage({ params }: { params: Promise<{ vacanteHashId: string }> }) {
    const { vacanteHashId } = await params;
    const vacanteId = decodeId(vacanteHashId);
    
    if (!vacanteId) notFound();

    const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["EMPRESA"], incluirDetalles: false });
    if (!usuario) redirect("/login");
    if (!usuario.empresa || usuario.empresa.usuarioId !== usuario.id) notFound();

    // RN-EMP-07 (DEC-026): una empresa que no puede ver a sus candidatos (suspendida) no los lee
    const permisos = permisosEmpresa(usuario.empresa);
    if (!permisos.verCandidatos) {
        return (
            <div className="max-w-3xl mx-auto px-6 py-12">
                <VolverAMisVacantes />
                <div role="status" className="bg-white border border-gray-200 rounded-3xl p-8 flex flex-col sm:flex-row gap-4 items-start shadow-sm">
                    <div className="w-12 h-12 bg-gray-100 rounded-2xl flex items-center justify-center shrink-0">
                        <Lock className="w-6 h-6 text-gray-500" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-gray-900">No puedes ver a tus candidatos</h1>
                        <p className="text-sm text-gray-600 mt-2 leading-relaxed">{motivoSinPermiso(usuario.empresa, "ver")}</p>
                    </div>
                </div>
            </div>
        );
    }

    // Verificar que la vacante pertenezca a la empresa logueada.
    // Solo se seleccionan los campos que la tabla necesita (sin perfiles completos).
    const vacante = await prisma.vacante.findUnique({
        where: { id: vacanteId },
        select: {
            id: true,
            titulo: true,
            createdAt: true,
            empresaId: true,
            procesoConcluidoAt: true,
            empresa: { select: { usuarioId: true } },
            postulaciones: {
                select: {
                    id: true,
                    estatus: true,
                    version: true,
                    createdAt: true,
                    editableHasta: true,
                    canceladaAt: true,
                    motivoResolucion: true,
                    primeraVistaAt: true,
                    // Solo en el servidor: a la tabla llega su resumen (RN-POS-05)
                    perfil_snapshot: true,
                    estudiante: {
                        select: { id: true, nombre: true, apellidoPaterno: true, matricula: true, ...SELECT_VISIBILIDAD_ESTUDIANTE },
                    },
                },
                orderBy: { createdAt: "desc" }
            }
        }
    });

    if (!vacante || vacante.empresaId !== usuario.empresa.id || vacante.empresa.usuarioId !== usuario.id) {
        notFound();
    }

    // Regla D01 y D04: Ocultar candidaturas que aún están en periodo de gracia de 5 min o canceladas
    // (RN-CTA-12: salvo las canceladas por la baja del estudiante, que la empresa ya tenía)
    const postulacionesVisibles = vacante.postulaciones.filter((postulacion) =>
        esCandidaturaVisibleParaEmpresa(postulacion)
    );

    // RN-GEN-05: la postulación de un estudiante que ya no se muestra queda con su estatus, pero sin
    // nombre, matrícula, expediente ni CV ("Usuario no disponible"). RN-CTA-12: si su cuenta ya se borró,
    // llega sin estudiante ("Estudiante dado de baja"). RN-POS-05 (HZ-58): de la copia solo viaja lo que la
    // tabla muestra; el CV se abre en el expediente.
    const candidatos = postulacionesVisibles.map(({ estudiante, motivoResolucion, perfil_snapshot, ...postulacion }) => {
        const porBaja = postulacion.estatus === "CANCELADA" && motivoResolucion === MOTIVO_BAJA_ESTUDIANTE;
        return estudiante && estudianteVisible(estudiante)
            ? {
                ...postulacion,
                disponible: true,
                dadoDeBaja: false,
                canceladaPorBaja: porBaja,
                resumen: resumenCandidato(perfil_snapshot),
                estudiante: {
                    id: estudiante.id, nombre: estudiante.nombre,
                    apellidoPaterno: estudiante.apellidoPaterno, matricula: estudiante.matricula,
                },
            }
            : {
                ...postulacion,
                disponible: false,
                dadoDeBaja: !estudiante,
                canceladaPorBaja: porBaja,
                resumen: null,
                estudiante: null,
            };
    });

    // Sin margen lateral propio: el panel de empresa ya lo pone (con los dos, la tabla perdía 48 px)
    return (
        <div className="max-w-7xl mx-auto py-6">
            <VolverAMisVacantes />

            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-10">
                <div>
                    <div className="flex items-center gap-3 mb-3">
                        <span className="px-3 py-1 bg-teal-50 text-teal-700 text-[10px] font-black uppercase tracking-widest rounded-lg border border-teal-100">
                            {postulacionesVisibles.length} {postulacionesVisibles.length === 1 ? "Candidato Recibido" : "Candidatos Recibidos"}
                        </span>
                        <span className="text-xs font-bold text-gray-400 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            Publicado el {formatearInstante(vacante.createdAt, "numerica")}
                        </span>
                    </div>
                    <h1 className="text-3xl md:text-4xl font-black text-gray-900 tracking-tight leading-none">
                        Candidatos para: <span className="text-teal-600">{vacante.titulo}</span>
                    </h1>
                </div>
            </div>

            {!permisos.avanzarCandidatos && (
                <p role="status" className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm font-semibold text-amber-800">
                    {motivoSinPermiso(usuario.empresa, "avanzar")}
                </p>
            )}

            {/* RN-POS-06 (DEC-019, DEC-029): en correcciones decide sin seleccionar; en revisión solo consulta */}
            <TablaCandidatosClient
                candidatos={candidatos}
                puedeDecidir={permisos.avanzarCandidatos && !vacante.procesoConcluidoAt}
                puedeSeleccionar={permisos.seleccionar}
            />
        </div>
    );
}
