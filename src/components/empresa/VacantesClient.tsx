"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import type { VacanteEmpresaDTO } from "@/lib/vacanteEmpresa"
import FormularioVacante from "@/components/empresa/FormularioVacante"
import DetalleVacanteModal from "@/components/empresa/DetalleVacanteModal"
import ExtenderVacanteModal from "@/components/empresa/ExtenderVacanteModal"
import {
    Plus,
    Briefcase,
    Lock,
    ShieldCheck,
    Clock,
    MapPin,
    Pencil,
    AlertCircle,
    Users,
    CalendarClock,
} from "lucide-react"
import { encodeId } from "@/lib/utils/hash"
import {
    esEditableCompleta,
    clasesBadgeEstatus,
    clasesTarjetaVacanteEstatus,
    etiquetaEstatusVacante,
} from "@/lib/vacanteEstatus"
import { formatearFechaGuardada } from "@/lib/fechasChetumal"
import type { AvisoVacantes, PermisosEmpresa } from "@/lib/empresas/permisosEmpresa"
import { etiquetaContrato, etiquetaModalidad } from "@/lib/etiquetasVacante"

export type FiltroVacantes = "activas" | "vencidas" | "cerradas"

interface VacantesClientProps {
    vacantes: VacanteEmpresaDTO[]
    totalVacantes: number
    /** RN-EMP-07 (KAN-37): lo que la empresa puede hacer según su estado, calculado en el servidor. */
    permisos: PermisosEmpresa
    /** HZ-54: el aviso de «Mis Vacantes» según el estado, o null si está aprobada. */
    aviso: AvisoVacantes | null
    filtroTab: FiltroVacantes
    /** Las sugerencias de habilidades del formulario (DEC-089) */
    opcionesHabilidades: readonly string[]
}

const tabs: { id: FiltroVacantes; label: string }[] = [
    { id: "activas", label: "Activas" },
    { id: "vencidas", label: "Vencidas" },
    { id: "cerradas", label: "Cerradas" },
]

export default function VacantesClient({
    vacantes,
    totalVacantes,
    permisos,
    aviso,
    filtroTab,
    opcionesHabilidades,
}: VacantesClientProps) {
    const router = useRouter()
    // Solo identificadores: los registros completos viven en las props del servidor.
    const [mostrarForm, setMostrarForm] = useState(false)
    const [seleccionadaId, setSeleccionadaId] = useState<number | null>(null)
    const [editarId, setEditarId] = useState<number | null>(null)
    const [extenderId, setExtenderId] = useState<number | null>(null)

    const vacanteSeleccionada = vacantes.find((v) => v.id === seleccionadaId) ?? null
    const vacanteAEditar = vacantes.find((v) => v.id === editarId) ?? null
    const vacanteParaExtender = vacantes.find((v) => v.id === extenderId) ?? null

    // RN-VAC-01: solo una empresa aprobada publica, edita, extiende, reactiva o elimina; «Cerrar vacante» también la que
    // está en correcciones tras haber sido aprobada (RN-POS-06)
    const estaAprobada = permisos.gestionarVacantes
    const puedeEditar = (v: VacanteEmpresaDTO) => estaAprobada && esEditableCompleta(v)

    const abrirCrearForm = () => {
        setEditarId(null)
        setMostrarForm(true)
    }

    const abrirEditarForm = (vacanteId: number) => {
        setSeleccionadaId(null)
        setEditarId(vacanteId)
        setMostrarForm(true)
    }

    const recargar = () => {
        router.refresh()
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-700">
            {/* Header Creativo */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-4xl font-black text-gray-900 tracking-tight mb-2">Mis Vacantes</h1>
                    <p className="text-gray-500 font-medium flex items-center gap-2">
                        <Briefcase className="w-4 h-4" />
                        Gestiona tus ofertas laborales y encuentra talento.
                    </p>
                </div>

                <button
                    onClick={abrirCrearForm}
                    disabled={!estaAprobada}
                    className={`flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl font-black transition-all shadow-lg active:scale-95 ${
                        estaAprobada
                        ? 'bg-violet-600 hover:bg-violet-700 text-white shadow-violet-200 text-sm'
                        : 'bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200 shadow-none text-sm'
                    }`}
                >
                    <Plus className="w-5 h-5 font-black" />
                    Crear Nueva Vacante
                </button>
            </div>

            {/* HZ-54: el aviso dice lo que pasa en el estado de la empresa (textos provisionales, fila 12) */}
            {aviso && (
                <div role="status" className="bg-gradient-to-r from-amber-50 to-orange-50 border-2 border-amber-200/50 rounded-3xl p-6 flex flex-col md:flex-row items-center gap-5 relative overflow-hidden group">
                    <div className="w-14 h-14 bg-amber-100 rounded-2xl flex items-center justify-center shrink-0">
                        <Lock className="w-7 h-7 text-amber-600" />
                    </div>
                    <div className="text-center md:text-left relative z-10">
                        <h3 className="text-amber-900 font-black text-lg mb-1">{aviso.titulo}</h3>
                        <p className="text-amber-700 font-medium leading-relaxed max-w-2xl">{aviso.texto}</p>
                    </div>
                    <div className="absolute right-0 top-0 p-4 opacity-5 pointer-events-none group-hover:scale-110 transition-transform">
                        <ShieldCheck className="w-32 h-32 text-amber-950" />
                    </div>
                </div>
            )}

            {/* Filtros por estatus */}
            {totalVacantes > 0 && (
                <div className="flex flex-wrap gap-2">
                    {tabs.map((tab) => (
                        <Link
                            key={tab.id}
                            href={tab.id === "activas" ? "/empresa/vacantes" : `/empresa/vacantes?tab=${tab.id}`}
                            aria-current={filtroTab === tab.id ? "page" : undefined}
                            className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                                filtroTab === tab.id
                                    ? "bg-violet-600 text-white shadow-md"
                                    : "bg-white text-gray-600 border border-gray-200 hover:border-violet-200"
                            }`}
                        >
                            {tab.label}
                        </Link>
                    ))}
                </div>
            )}

            {/* Listado de Vacantes */}
            <div className="grid grid-cols-1 gap-4">
                {totalVacantes === 0 ? (
                    <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-gray-100">
                        <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-6">
                            <Briefcase className="w-10 h-10 text-gray-300" />
                        </div>
                        <h3 className="text-xl font-bold text-gray-800 mb-2">No tienes vacantes publicadas</h3>
                        <p className="text-gray-500 max-w-xs mx-auto mb-8 font-medium">
                            Comienza a publicar para que los alumnos de la UTCH puedan postularse.
                        </p>
                        {estaAprobada && (
                            <button
                                onClick={abrirCrearForm}
                                className="bg-violet-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-violet-700 transition-all shadow-md active:scale-95"
                            >
                                Publicar mi primera vacante
                            </button>
                        )}
                    </div>
                ) : vacantes.length === 0 ? (
                    <div className="text-center py-16 bg-white rounded-3xl border-2 border-dashed border-gray-100">
                        <p className="text-gray-500 font-medium">No hay vacantes en esta categoría.</p>
                    </div>
                ) : (
                    vacantes.map((v) => (
                        <div
                            key={v.id}
                            className={`relative bg-white p-6 rounded-3xl border transition-all group ${clasesTarjetaVacanteEstatus(v.estatus)}`}
                        >
                            {puedeEditar(v) && (
                                <button
                                    type="button"
                                    onClick={() => abrirEditarForm(v.id)}
                                    title="Editar vacante"
                                    aria-label="Editar vacante"
                                    className="absolute top-4 right-4 md:hidden inline-flex items-center justify-center h-9 w-9 rounded-lg border border-gray-200 bg-white text-gray-400 hover:text-violet-600 hover:border-violet-200 hover:bg-violet-50 transition-all"
                                >
                                    <Pencil className="w-4 h-4" />
                                </button>
                            )}
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className={`space-y-1 min-w-0 flex-1 ${puedeEditar(v) ? "pr-10 md:pr-0" : ""}`}>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="text-xl font-black text-gray-800 group-hover:text-violet-600 transition-colors tracking-tight">
                                            {v.titulo}
                                        </h3>
                                        <span
                                            className={`px-2 py-0.5 text-[10px] font-black rounded-lg uppercase tracking-wider border ${clasesBadgeEstatus(v.estatus)}`}
                                        >
                                            {etiquetaEstatusVacante(v.estatus)}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-4 text-sm text-gray-400 font-medium">
                                        <div className="flex items-center gap-1.5">
                                            <MapPin className="w-4 h-4" />
                                            {v.municipio}, {v.estado}
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Clock className="w-4 h-4" />
                                            {etiquetaModalidad(v.modalidad)} • {etiquetaContrato(v.tipo_contrato)}{" "}
                                            {v.horario && `• ${v.horario}`}
                                        </div>
                                        {v.fecha_limite && (
                                            <div
                                                className={`flex items-center gap-1.5 ${
                                                    v.estatus === "VENCIDA"
                                                        ? "text-red-600 font-semibold"
                                                        : "text-amber-500"
                                                }`}
                                            >
                                                <AlertCircle className="w-4 h-4" />
                                                Cierra el{" "}
                                                {formatearFechaGuardada(v.fecha_limite, "numerica")}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className="flex flex-col gap-2 shrink-0 w-full md:w-auto">
                                    {estaAprobada && v.estatus === "VENCIDA" && (
                                        <button
                                            type="button"
                                            onClick={() => setExtenderId(v.id)}
                                            title="Extender convocatoria"
                                            className="inline-flex items-center justify-center gap-2 h-10 px-4 w-full md:w-auto bg-violet-600 text-white text-sm font-bold rounded-xl hover:bg-violet-700 transition-all whitespace-nowrap"
                                        >
                                            <CalendarClock className="w-4 h-4 shrink-0" />
                                            Extender convocatoria
                                        </button>
                                    )}
                                    <div className="grid grid-cols-2 md:flex md:flex-row md:items-center gap-2">
                                        {/* RN-EMP-07 (DEC-026): la suspendida no ve a sus candidatos */}
                                        {permisos.verCandidatos && (
                                            <Link
                                                href={`/empresa/candidatos/${encodeId(v.id)}`}
                                                className="inline-flex items-center justify-center gap-2 h-10 px-3 md:px-4 bg-teal-600 text-white text-sm font-bold rounded-xl hover:bg-teal-700 transition-all group/cand shadow-sm whitespace-nowrap"
                                            >
                                                <Users className="w-4 h-4 shrink-0" />
                                                <span className="truncate">Candidatos</span>
                                            </Link>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => setSeleccionadaId(v.id)}
                                            className="inline-flex items-center justify-center h-10 px-3 md:px-4 text-sm font-semibold text-gray-600 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 hover:text-violet-700 hover:border-violet-200 transition-all whitespace-nowrap"
                                        >
                                            Ver detalles
                                        </button>
                                        {puedeEditar(v) && (
                                            <button
                                                type="button"
                                                onClick={() => abrirEditarForm(v.id)}
                                                title="Editar vacante"
                                                aria-label="Editar vacante"
                                                className="hidden md:inline-flex items-center justify-center h-10 w-10 shrink-0 rounded-xl border border-gray-200 bg-white text-gray-400 hover:text-violet-600 hover:border-violet-200 hover:bg-violet-50 transition-all"
                                            >
                                                <Pencil className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* MODAL DEL FORMULARIO */}
            {mostrarForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
                    <div className="w-full max-w-4xl my-8">
                        <FormularioVacante
                            vacanteAEditar={vacanteAEditar}
                            opcionesHabilidades={opcionesHabilidades}
                            onSuccess={() => { setMostrarForm(false); setEditarId(null); recargar(); }}
                            onCancel={() => { setMostrarForm(false); setEditarId(null); }}
                        />
                    </div>
                </div>
            )}

            {/* MODAL DE DETALLE DE VACANTE */}
            {vacanteSeleccionada && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <DetalleVacanteModal
                        vacante={vacanteSeleccionada}
                        puedeCerrarVacante={permisos.cerrarVacante}
                        puedeGestionarVacante={estaAprobada}
                        onClose={() => setSeleccionadaId(null)}
                        onUpdate={recargar}
                        onExtender={
                            estaAprobada && vacanteSeleccionada.estatus === "VENCIDA"
                                ? () => {
                                      setExtenderId(vacanteSeleccionada.id)
                                      setSeleccionadaId(null)
                                  }
                                : undefined
                        }
                    />
                </div>
            )}

            {vacanteParaExtender && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <ExtenderVacanteModal
                        vacante={vacanteParaExtender}
                        onSuccess={() => {
                            setExtenderId(null)
                            recargar()
                        }}
                        onCancel={() => setExtenderId(null)}
                    />
                </div>
            )}
        </div>
    )
}
