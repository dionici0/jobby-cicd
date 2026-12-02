"use client";

import { useState } from "react";
import {
    ShieldAlert,
    AlertTriangle,
    Eye,
    CheckCircle2,
    XCircle,
    Clock,
    FileText,
    User,
    Building2,
    Loader2
} from "lucide-react";
import { resolverReporteAction } from "@/actions/comunidad/moderacion";
import { toast } from "sonner";
import { AccionModeracion, EstatusReporte } from "@prisma/client";
import { formatearInstante } from "@/lib/fechasChetumal";

interface ReporteItem {
    id: number;
    tipoDestino: string;
    tipo: string;
    motivoExplicacion: string | null;
    estatus: EstatusReporte;
    createdAt: Date | string;
    evidencia: {
        contenidoTexto: string;
        metadatosSnapshot: any;
        capturadoEnServidorAt: Date | string;
    } | null;
    eventos: {
        id: number;
        accion: string;
        estadoNuevo: string;
        motivoResolucion: string;
        createdAt: Date | string;
        admin: {
            nombre: string;
            apellidoPaterno: string;
        };
    }[];
}

interface ModeracionCasosClientProps {
    reportesIniciales: ReporteItem[];
}

export default function ModeracionCasosClient({ reportesIniciales }: ModeracionCasosClientProps) {
    const [reportes, setReportes] = useState<ReporteItem[]>(reportesIniciales);
    const [reporteSeleccionado, setReporteSeleccionado] = useState<ReporteItem | null>(
        reportesIniciales.length > 0 ? reportesIniciales[0] : null
    );
    const [filtroEstatus, setFiltroEstatus] = useState<string>("TODOS");
    const [accionSeleccionada, setAccionSeleccionada] = useState<AccionModeracion>("DESCARTE");
    const [motivoResolucion, setMotivoResolucion] = useState("");
    const [resolviendo, setResolviendo] = useState(false);

    const reportesFiltrados = reportes.filter(r => {
        if (filtroEstatus === "TODOS") return true;
        return r.estatus === filtroEstatus;
    });

    const handleResolver = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!reporteSeleccionado) return;
        if (motivoResolucion.trim().length < 5) {
            toast.error("Debes ingresar un motivo de resolución de al menos 5 caracteres.");
            return;
        }

        setResolviendo(true);
        const res = await resolverReporteAction({
            reporteId: reporteSeleccionado.id,
            accion: accionSeleccionada,
            motivo: motivoResolucion.trim(),
        });

        setResolviendo(false);

        if (res.error) {
            toast.error(res.error);
        } else {
            toast.success(res.mensaje);
            // Actualizar estado local
            const nuevoEstatus: EstatusReporte = accionSeleccionada === "DESCARTE"
                ? "DESCARTADO"
                : "RESUELTO_SANCIONADO";

            setReportes(prev => prev.map(r => {
                if (r.id === reporteSeleccionado.id) {
                    return {
                        ...r,
                        estatus: nuevoEstatus,
                        eventos: [
                            {
                                id: Date.now(),
                                accion: accionSeleccionada,
                                estadoNuevo: nuevoEstatus,
                                motivoResolucion: motivoResolucion.trim(),
                                createdAt: new Date(),
                                admin: { nombre: "Tú", apellidoPaterno: "(Admin)" }
                            },
                            ...r.eventos
                        ]
                    };
                }
                return r;
            }));

            setReporteSeleccionado(prev => prev ? { ...prev, estatus: nuevoEstatus } : null);
            setMotivoResolucion("");
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Lista de Casos */}
            <div className="lg:col-span-5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100 dark:border-stone-800">
                    <h3 className="font-semibold text-stone-900 dark:text-stone-100 text-sm">
                        Bandeja de Reportes ({reportesFiltrados.length})
                    </h3>
                    <select
                        value={filtroEstatus}
                        onChange={(e) => setFiltroEstatus(e.target.value)}
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300"
                    >
                        <option value="TODOS">Todos los estatus</option>
                        <option value="PENDIENTE">Pendientes</option>
                        <option value="RESUELTO_SANCIONADO">Sancionados</option>
                        <option value="DESCARTADO">Descartados</option>
                    </select>
                </div>

                <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                    {reportesFiltrados.length === 0 ? (
                        <div className="py-12 text-center text-stone-400 text-xs">
                            No hay reportes en esta categoría.
                        </div>
                    ) : (
                        reportesFiltrados.map((rep) => {
                            const isSelected = reporteSeleccionado?.id === rep.id;
                            return (
                                <button
                                    key={rep.id}
                                    type="button"
                                    onClick={() => setReporteSeleccionado(rep)}
                                    className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                                        isSelected
                                            ? "border-teal-500 bg-teal-50/60 dark:bg-teal-950/40 shadow-sm"
                                            : "border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800/60"
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2 mb-1.5">
                                        <span className="text-[11px] font-bold text-stone-900 dark:text-stone-100">
                                            #{rep.id} · {rep.tipo}
                                        </span>
                                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                            rep.estatus === "PENDIENTE"
                                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                                : rep.estatus === "RESUELTO_SANCIONADO"
                                                ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                                : "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400"
                                        }`}>
                                            {rep.estatus}
                                        </span>
                                    </div>
                                    <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2">
                                        {rep.motivoExplicacion || "Sin explicación adicional del usuario."}
                                    </p>
                                    <div className="flex items-center gap-2 mt-2 text-[10px] text-stone-400">
                                        <span>Destino: {rep.tipoDestino}</span>
                                        <span>•</span>
                                        <span>{formatearInstante(rep.createdAt, "numerica")}</span>
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Detalle y Resolución */}
            <div className="lg:col-span-7 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-sm space-y-6">
                {reporteSeleccionado ? (
                    <>
                        <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-4">
                            <div>
                                <span className="text-xs text-stone-400 uppercase tracking-wider font-semibold">
                                    Expediente de Moderación
                                </span>
                                <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                                    Caso #{reporteSeleccionado.id} · {reporteSeleccionado.tipo}
                                </h2>
                            </div>
                            <span className="text-xs text-stone-500 bg-stone-100 dark:bg-stone-800 px-3 py-1 rounded-lg font-medium">
                                Objetivo: {reporteSeleccionado.tipoDestino}
                            </span>
                        </div>

                        {/* Evidencia Congelada en Servidor */}
                        <div className="bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-2">
                            <div className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-stone-300">
                                <FileText className="w-4 h-4 text-teal-600" />
                                <span>Evidencia Congelada en Servidor (Inmutable)</span>
                            </div>
                            {reporteSeleccionado.evidencia ? (
                                <div className="space-y-2 text-xs">
                                    <div className="p-3 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg text-stone-800 dark:text-stone-200 font-mono whitespace-pre-wrap">
                                        {reporteSeleccionado.evidencia.contenidoTexto}
                                    </div>
                                    <p className="text-[11px] text-stone-400">
                                        Capturado: {formatearInstante(reporteSeleccionado.evidencia.capturadoEnServidorAt, "fechaHora")}
                                    </p>
                                </div>
                            ) : (
                                <p className="text-xs text-stone-400">No hay evidencia capturada.</p>
                            )}
                        </div>

                        {/* Explicación del Denunciante */}
                        {reporteSeleccionado.motivoExplicacion && (
                            <div className="space-y-1">
                                <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                                    Comentario del denunciante:
                                </span>
                                <p className="text-xs text-stone-600 dark:text-stone-400 italic bg-amber-50/50 dark:bg-amber-950/20 p-3 rounded-lg border border-amber-200/50">
                                    "{reporteSeleccionado.motivoExplicacion}"
                                </p>
                            </div>
                        )}

                        {/* Formulario de Resolución (si está pendiente) */}
                        {reporteSeleccionado.estatus === "PENDIENTE" ? (
                            <form onSubmit={handleResolver} className="border-t border-stone-100 dark:border-stone-800 pt-4 space-y-4">
                                <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100 uppercase tracking-wider">
                                    Tomar Decisión de Moderación
                                </h4>

                                <div>
                                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                                        Acción a aplicar
                                    </label>
                                    <select
                                        value={accionSeleccionada}
                                        onChange={(e) => setAccionSeleccionada(e.target.value as AccionModeracion)}
                                        className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-200"
                                    >
                                        <option value="DESCARTE">Descartar reporte (Sin infracción comprobable)</option>
                                        <option value="ADVERTENCIA">Emitir advertencia a la cuenta</option>
                                        <option value="OCULTAR_CONTENIDO">Ocultar contenido infractor de la comunidad</option>
                                        <option value="RESTRINGIR_PUBLICACIONES">Restringir permisos de publicación</option>
                                        <option value="SUSPENDER_PERFIL">Suspender perfil social de forma preventiva</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                                        Motivo justificado (Requerido para auditoría)
                                    </label>
                                    <textarea
                                        value={motivoResolucion}
                                        onChange={(e) => setMotivoResolucion(e.target.value)}
                                        rows={3}
                                        placeholder="Fundamento de la decisión administrativa..."
                                        className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-200 resize-none"
                                        required
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={resolviendo}
                                    className="w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {resolviendo ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>Guardando resolución...</span>
                                        </>
                                    ) : (
                                        <span>Confirmar Resolución de Moderación</span>
                                    )}
                                </button>
                            </form>
                        ) : (
                            <div className="bg-stone-50 dark:bg-stone-950 p-4 rounded-xl border border-stone-200 dark:border-stone-800 space-y-3">
                                <span className="text-xs font-semibold text-stone-700 dark:text-stone-300 block">
                                    Historial de Decisiones Registradas
                                </span>
                                <div className="space-y-2">
                                    {reporteSeleccionado.eventos.map(ev => (
                                        <div key={ev.id} className="text-xs p-3 bg-white dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 space-y-1">
                                            <div className="flex items-center justify-between">
                                                <span className="font-semibold text-teal-700 dark:text-teal-400">
                                                    Acción: {ev.accion}
                                                </span>
                                                <span className="text-[10px] text-stone-400">
                                                    {formatearInstante(ev.createdAt, "fechaHora")}
                                                </span>
                                            </div>
                                            <p className="text-stone-600 dark:text-stone-400">
                                                Motivo: {ev.motivoResolucion}
                                            </p>
                                            <span className="text-[10px] text-stone-400 block">
                                                Por: {ev.admin.nombre} {ev.admin.apellidoPaterno}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </>
                ) : (
                    <div className="py-20 text-center text-stone-400 text-xs">
                        Selecciona un reporte de la lista para ver su evidencia y resolverlo.
                    </div>
                )}
            </div>
        </div>
    );
}
