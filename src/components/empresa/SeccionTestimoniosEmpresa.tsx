"use client";

import { useState } from "react";
import { Star, ShieldCheck, ThumbsUp, MessageSquare, Plus, Sparkles } from "lucide-react";
import ModalCrearTestimonio from "./ModalCrearTestimonio";
import { formatearInstante } from "@/lib/fechasChetumal";

interface Props {
    empresaId: number;
    empresaNombre: string;
    testimonios: any[];
    estadisticas: {
        total: number;
        promedioGeneral: number;
        promedioAprendizaje: number;
        promedioTutor: number;
        promedioAmbiente: number;
        promedioApoyos: number;
        porcentajeRecomienda: number;
    };
    experienciaConfirmadaParaEvaluar?: any | null;
}

export default function SeccionTestimoniosEmpresa({
    empresaId,
    empresaNombre,
    testimonios,
    estadisticas,
    experienciaConfirmadaParaEvaluar
}: Props) {
    const [mostrarModal, setMostrarModal] = useState(false);

    const renderEstrellas = (rating: number) => {
        return (
            <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                            s <= Math.round(rating)
                                ? "text-amber-400 fill-amber-400"
                                : "text-stone-300 dark:text-stone-700"
                        }`}
                    />
                ))}
            </div>
        );
    };

    return (
        <div className="bg-white rounded-[40px] p-8 shadow-sm border border-gray-100 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h3 className="text-xl font-black text-gray-900 flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-teal-600" />
                        <span>Testimonios y Evaluaciones de Estadías</span>
                        <span className="text-xs font-semibold px-2 py-0.5 bg-teal-50 text-teal-700 rounded-full">
                            {estadisticas.total}
                        </span>
                    </h3>
                    <p className="text-xs text-gray-500 mt-1">
                        Opiniones verificadas exclusivamente por estudiantes con estadías o prácticas formalmente confirmadas.
                    </p>
                </div>

                {experienciaConfirmadaParaEvaluar && (
                    <button
                        onClick={() => setMostrarModal(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs shrink-0"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Evaluar mi Estadía</span>
                    </button>
                )}
            </div>

            {estadisticas.total === 0 ? (
                <div className="text-center py-10 bg-stone-50 rounded-2xl border border-dashed border-stone-200 p-6">
                    <p className="text-xs font-semibold text-stone-600">
                        Esta empresa aún no cuenta con evaluaciones de practicantes registradas.
                    </p>
                    <p className="text-[11px] text-stone-400 mt-0.5">
                        Los testimonios requieren acreditación previa de la estadía por parte de la empresa o la UT Chetumal.
                    </p>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* Tarjeta Resumen de Puntuaciones */}
                    <div className="bg-gradient-to-br from-stone-50 to-teal-50/40 p-6 rounded-3xl border border-teal-100/60 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="flex flex-col items-center justify-center p-3 text-center border-b sm:border-b-0 sm:border-r border-stone-200/60">
                            <span className="text-3xl font-black text-stone-900">
                                {estadisticas.promedioGeneral}
                            </span>
                            <div className="my-1">
                                {renderEstrellas(estadisticas.promedioGeneral)}
                            </div>
                            <span className="text-[11px] text-stone-500 font-medium">
                                Promedio general ({estadisticas.total} evaluaciones)
                            </span>
                        </div>

                        <div className="flex flex-col justify-center space-y-2 text-xs text-stone-700 px-2">
                            <div className="flex justify-between items-center">
                                <span>Aprendizaje:</span>
                                <span className="font-bold text-stone-900">{estadisticas.promedioAprendizaje}/5</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span>Tutoría empresarial:</span>
                                <span className="font-bold text-stone-900">{estadisticas.promedioTutor}/5</span>
                            </div>
                        </div>

                        <div className="flex flex-col justify-center space-y-2 text-xs text-stone-700 px-2">
                            <div className="flex justify-between items-center">
                                <span>Ambiente laboral:</span>
                                <span className="font-bold text-stone-900">{estadisticas.promedioAmbiente}/5</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span>Apoyos y horarios:</span>
                                <span className="font-bold text-stone-900">{estadisticas.promedioApoyos}/5</span>
                            </div>
                        </div>

                        <div className="flex flex-col items-center justify-center p-3 text-center sm:border-l border-stone-200/60">
                            <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center mb-1">
                                <ThumbsUp className="w-5 h-5" />
                            </div>
                            <span className="text-lg font-bold text-teal-800">
                                {estadisticas.porcentajeRecomienda}%
                            </span>
                            <span className="text-[11px] text-stone-500 font-medium">
                                Recomienda esta estadía
                            </span>
                        </div>
                    </div>

                    {/* Lista de Testimonios */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {testimonios.map((t) => (
                            <div
                                key={t.id}
                                className="p-5 rounded-2xl bg-white border border-stone-200 shadow-xs space-y-3 flex flex-col justify-between"
                            >
                                <div className="space-y-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-xs font-bold text-stone-900">
                                                    {t.estudiante.nombre}
                                                </span>
                                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                                    <ShieldCheck className="w-3 h-3" />
                                                    <span>Estadía Verificada</span>
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-stone-500 mt-0.5">
                                                {t.estudiante.carrera?.nombre || "UT Chetumal"} &middot; {t.experiencia?.puestoFuncion}
                                            </p>
                                        </div>

                                        <div className="flex flex-col items-end">
                                            {renderEstrellas((t.calidadAprendizaje + t.apoyoTutorEmpresarial + t.ambienteLaboral + t.cumplimientoApoyos) / 4)}
                                            <span className="text-[10px] text-stone-400 mt-0.5" suppressHydrationWarning>
                                                {formatearInstante(t.createdAt, "mesAnio")}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Tags del Catálogo */}
                                    {t.tags && t.tags.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                            {t.tags.map((tag: any) => (
                                                <span
                                                    key={tag.id}
                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-medium leading-tight ${
                                                        tag.polaridad === "POSITIVA"
                                                            ? "bg-teal-50 text-teal-800 border border-teal-200/70"
                                                            : tag.polaridad === "NEUTRAL"
                                                            ? "bg-stone-100 text-stone-700 border border-stone-200"
                                                            : "bg-rose-50 text-rose-800 border border-rose-200/70"
                                                    }`}
                                                >
                                                    <Sparkles className="w-3 h-3 shrink-0 opacity-70" />
                                                    <span>{tag.texto}</span>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-[11px] text-stone-500">
                                    <span className="flex items-center gap-1">
                                        {t.recomiendaEstadia ? (
                                            <span className="text-teal-700 font-semibold flex items-center gap-1">
                                                <ThumbsUp className="w-3 h-3" /> Recomienda la estadía
                                            </span>
                                        ) : (
                                            <span className="text-stone-400 font-medium">
                                                No recomienda la estadía
                                            </span>
                                        )}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Modal de Creación / Edición */}
            {mostrarModal && experienciaConfirmadaParaEvaluar && (
                <ModalCrearTestimonio
                    empresaId={empresaId}
                    experiencia={experienciaConfirmadaParaEvaluar}
                    empresaNombre={empresaNombre}
                    onClose={() => setMostrarModal(false)}
                    onSuccess={() => window.location.reload()}
                />
            )}
        </div>
    );
}
