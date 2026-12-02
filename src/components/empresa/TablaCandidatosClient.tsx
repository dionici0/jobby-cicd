"use client";

import { useState } from "react";
import { Users, Eye, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { encodeId } from "@/lib/utils/hash";
import ModalCambiarEstatusCandidato from "./ModalCambiarEstatusCandidato";
import { useRouter } from "next/navigation";
import { EstatusPostulacion } from "@prisma/client";
import { ETIQUETA_ESTATUS_POSTULACION } from "@/lib/vacanteEstatus";
import type { ResumenCandidato } from "@/lib/postulaciones/snapshot";
import { formatearInstante } from "@/lib/fechasChetumal";
import { ESTUDIANTE_DADO_DE_BAJA, USUARIO_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

interface CandidatoItem {
    id: number;
    estatus: EstatusPostulacion;
    version: number;
    createdAt: Date | string;
    primeraVistaAt: Date | string | null;
    /** RN-POS-05 (HZ-58): solo lo que la tabla muestra de la copia; ni el CV ni la copia completa. */
    resumen: ResumenCandidato | null;
    /** RN-GEN-05: false si la cuenta del estudiante ya no se muestra; llega sin expediente. */
    disponible: boolean;
    /** RN-CTA-12: la cuenta del estudiante ya se borró; la postulación se conserva sin datos personales. */
    dadoDeBaja: boolean;
    /** RN-CTA-12: se canceló porque el estudiante se dio de baja. */
    canceladaPorBaja: boolean;
    estudiante: {
        id: number;
        nombre: string;
        apellidoPaterno: string;
        matricula: string;
    } | null;
}

/** RN-CTA-12 (DEC-009): el motivo que ve la empresa en una postulación cancelada por la baja del estudiante. */
export const MOTIVO_CANCELADA_POR_BAJA = "El estudiante se dio de baja";

interface TablaCandidatosClientProps {
    candidatos: CandidatoItem[];
    puedeDecidir?: boolean;
    /** RN-POS-06: sin él, el modal no ofrece «Seleccionar» (empresa en correcciones). */
    puedeSeleccionar?: boolean;
}

/** Nombre del expediente histórico; sin identidad guardada no se usa el perfil actual. */
function nombreCandidato(c: CandidatoItem): string {
    if (c.dadoDeBaja) return ESTUDIANTE_DADO_DE_BAJA;
    if (!c.disponible) return USUARIO_NO_DISPONIBLE;
    return c.resumen?.nombre ?? "Candidato";
}

export default function TablaCandidatosClient({
    candidatos,
    puedeDecidir = true,
    puedeSeleccionar = true,
}: TablaCandidatosClientProps) {
    const router = useRouter();
    const [filtroEstatus, setFiltroEstatus] = useState<string>("TODAS");
    const [candidatoSeleccionadoId, setCandidatoSeleccionadoId] = useState<number | null>(null);
    const candidatoSeleccionado = candidatos.find((c) => c.id === candidatoSeleccionadoId);
    const puedeDecidirSeleccionado = candidatoSeleccionado && puedeDecidir && candidatoSeleccionado.disponible
        && candidatoSeleccionado.estatus !== EstatusPostulacion.ACEPTADA
        && candidatoSeleccionado.estatus !== EstatusPostulacion.RECHAZADA
        && candidatoSeleccionado.estatus !== EstatusPostulacion.CANCELADA;

    // Conteo por estatus
    const conteos = {
        TODAS: candidatos.length,
        ENVIADA: candidatos.filter((c) => c.estatus === EstatusPostulacion.ENVIADA).length,
        VISTA: candidatos.filter((c) => c.estatus === EstatusPostulacion.VISTA).length,
        EN_REVISION: candidatos.filter((c) => c.estatus === EstatusPostulacion.EN_REVISION).length,
        ACEPTADA: candidatos.filter((c) => c.estatus === EstatusPostulacion.ACEPTADA).length,
        RECHAZADA: candidatos.filter((c) => c.estatus === EstatusPostulacion.RECHAZADA).length,
        CANCELADA: candidatos.filter((c) => c.estatus === EstatusPostulacion.CANCELADA).length,
    };

    const candidatosFiltrados = candidatos.filter((c) => {
        if (filtroEstatus === "TODAS") return true;
        return c.estatus === filtroEstatus;
    });

    return (
        <div>
            {/* Pestañas de Filtrado */}
            <div className="flex flex-wrap items-center gap-2 mb-8 bg-slate-100/70 p-1.5 rounded-2xl border border-slate-200/60 w-fit">
                {[
                    { id: "TODAS", label: "Todas", count: conteos.TODAS },
                    { id: EstatusPostulacion.ENVIADA, label: "Nuevas", count: conteos.ENVIADA },
                    { id: EstatusPostulacion.VISTA, label: "Vistas", count: conteos.VISTA },
                    { id: EstatusPostulacion.EN_REVISION, label: "En Revisión", count: conteos.EN_REVISION },
                    { id: EstatusPostulacion.ACEPTADA, label: "Seleccionados", count: conteos.ACEPTADA },
                    { id: EstatusPostulacion.RECHAZADA, label: "No Seleccionados", count: conteos.RECHAZADA },
                    // RN-CTA-12: solo aparecen las canceladas por la baja del estudiante
                    ...(conteos.CANCELADA > 0 ? [{ id: EstatusPostulacion.CANCELADA, label: "Canceladas", count: conteos.CANCELADA }] : []),
                ].map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setFiltroEstatus(tab.id)}
                        className={cn(
                            "px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2",
                            filtroEstatus === tab.id
                                ? "bg-white text-slate-900 shadow-sm"
                                : "text-slate-500 hover:text-slate-900"
                        )}
                    >
                        <span>{tab.label}</span>
                        <span className={cn(
                            "px-2 py-0.5 rounded-full text-[10px]",
                            filtroEstatus === tab.id ? "bg-slate-100 text-slate-800" : "bg-slate-200 text-slate-600"
                        )}>
                            {tab.count}
                        </span>
                    </button>
                ))}
            </div>

            {candidatosFiltrados.length === 0 ? (
                <div className="bg-white rounded-[40px] p-20 border-2 border-dashed border-slate-200 flex flex-col items-center text-center">
                    <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6">
                        <Users className="w-10 h-10 text-slate-300" />
                    </div>
                    <h3 className="text-xl font-black text-slate-800 mb-2">No hay candidatos en esta sección</h3>
                    <p className="text-slate-500 text-sm max-w-sm">
                        {filtroEstatus === "TODAS"
                            ? "Aún no has recibido postulaciones para esta vacante."
                            : `No hay candidatos con estatus '${filtroEstatus}' actualmente.`}
                    </p>
                </div>
            ) : (
                <div className="bg-white rounded-[32px] overflow-hidden border border-slate-200 shadow-sm">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-slate-50/70 border-b border-slate-200 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                                    {/* Con poco ancho se esconden las columnas secundarias para que «Ver» y «Decidir» siempre se vean;
                                        las habilidades y la fecha siguen en el expediente */}
                                    <th className="px-6 py-5">Candidato / Expediente</th>
                                    <th className="hidden xl:table-cell px-6 py-5">Habilidades (Congeladas)</th>
                                    <th className="px-6 py-5">Estatus Actual</th>
                                    <th className="hidden lg:table-cell px-6 py-5">Fecha Envío</th>
                                    <th className="px-6 py-5 text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-xs">
                                {candidatosFiltrados.map((c) => {
                                    const nombreCompleto = nombreCandidato(c);
                                    const habilidades = c.resumen?.habilidades ?? [];
                                    const bio = c.resumen?.bio || "Sin biografía capturada.";

                                    return (
                                        <tr key={c.id} className="hover:bg-slate-50/50 transition-colors">
                                            <td className="px-6 py-6">
                                                <div className="flex items-center gap-3.5">
                                                    {c.disponible ? (
                                                        <div className="w-12 h-12 bg-gradient-to-br from-teal-500 to-teal-700 rounded-2xl flex items-center justify-center text-white font-black text-lg shadow-sm">
                                                            {nombreCompleto.charAt(0)}
                                                        </div>
                                                    ) : (
                                                        <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400 shadow-sm">
                                                            <UserRound className="w-6 h-6" />
                                                        </div>
                                                    )}
                                                    <div>
                                                        <p className="font-black text-slate-900 text-sm leading-snug">
                                                            {nombreCompleto}
                                                        </p>
                                                        {c.disponible && (
                                                            <>
                                                                <p className="text-[11px] font-bold text-slate-400 mt-0.5">
                                                                    Matrícula: {c.estudiante?.matricula}
                                                                </p>
                                                                <p className="text-[11px] text-slate-500 italic line-clamp-1 max-w-xs mt-1">
                                                                    &quot;{bio}&quot;
                                                                </p>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="hidden xl:table-cell px-6 py-6">
                                                <div className="flex flex-wrap gap-1 max-w-xs">
                                                    {habilidades.slice(0, 4).map((h: string, idx: number) => (
                                                        <span key={idx} className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md font-semibold text-[11px]">
                                                            {h}
                                                        </span>
                                                    ))}
                                                    {habilidades.length > 4 && (
                                                        <span className="text-[10px] font-bold text-slate-400 px-1 py-0.5">
                                                            +{habilidades.length - 4}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-6 py-6">
                                                <span className={cn(
                                                    "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border inline-block",
                                                    c.estatus === EstatusPostulacion.ENVIADA && "bg-blue-50 text-blue-700 border-blue-200",
                                                    c.estatus === EstatusPostulacion.VISTA && "bg-amber-50 text-amber-700 border-amber-200",
                                                    c.estatus === EstatusPostulacion.EN_REVISION && "bg-indigo-50 text-indigo-700 border-indigo-200",
                                                    c.estatus === EstatusPostulacion.ACEPTADA && "bg-emerald-50 text-emerald-700 border-emerald-200",
                                                    c.estatus === EstatusPostulacion.RECHAZADA && "bg-slate-100 text-slate-500 border-slate-200",
                                                    c.estatus === EstatusPostulacion.CANCELADA && "bg-destructive/10 text-destructive border-destructive/20"
                                                )}>
                                                    {ETIQUETA_ESTATUS_POSTULACION[c.estatus]}
                                                </span>
                                                {c.canceladaPorBaja && (
                                                    <p className="mt-1.5 text-[11px] font-semibold text-muted-foreground">{MOTIVO_CANCELADA_POR_BAJA}</p>
                                                )}
                                                {/* Cuando la columna «Fecha Envío» se esconde, la fecha va aquí */}
                                                <p className="lg:hidden mt-1.5 text-[11px] font-bold text-slate-400">
                                                    {formatearInstante(c.createdAt, "numerica")}
                                                </p>
                                            </td>

                                            <td className="hidden lg:table-cell px-6 py-6 text-slate-400 font-bold text-[11px]">
                                                {formatearInstante(c.createdAt, "numerica")}
                                            </td>

                                            <td className="px-6 py-6 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    {c.disponible && <Link
                                                        href={`/perfil-estudiante-snapshot/${encodeId(c.id)}`}
                                                        className="px-3.5 py-2 bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 font-black rounded-xl transition-all border border-slate-200/80 flex items-center gap-1.5"
                                                        title="Ver Expediente Completo"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                        <span>Ver</span>
                                                    </Link>}

                                                    {puedeDecidir && c.disponible && c.estatus !== EstatusPostulacion.ACEPTADA && c.estatus !== EstatusPostulacion.RECHAZADA && c.estatus !== EstatusPostulacion.CANCELADA && <button
                                                        onClick={() => setCandidatoSeleccionadoId(c.id)}
                                                        className="px-3.5 py-2 bg-slate-900 hover:bg-teal-600 text-white font-black rounded-xl transition-all shadow-sm flex items-center gap-1.5"
                                                        title="Calificar Candidatura"
                                                    >
                                                        <Settings className="w-3.5 h-3.5" />
                                                        <span>Decidir</span>
                                                    </button>}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Modal de decisión */}
            {candidatoSeleccionado && puedeDecidirSeleccionado && (
                <ModalCambiarEstatusCandidato
                    postulacionId={candidatoSeleccionado.id}
                    nombreCandidato={nombreCandidato(candidatoSeleccionado)}
                    estatusActual={candidatoSeleccionado.estatus}
                    versionActual={candidatoSeleccionado.version}
                    puedeSeleccionar={puedeSeleccionar}
                    onClose={() => setCandidatoSeleccionadoId(null)}
                    onSuccess={() => router.refresh()}
                />
            )}
        </div>
    );
}
