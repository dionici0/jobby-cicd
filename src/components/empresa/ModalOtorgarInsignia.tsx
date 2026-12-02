"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useScrollLock } from "@/hooks/useScrollLock";
import {
    X,
    ShieldCheck,
    Star,
    Sparkles,
    Check,
    Loader2,
    AlertCircle,
    User,
    GraduationCap,
    Plus,
    Briefcase
} from "lucide-react";
import { otorgarInsigniaEmpresaAction } from "@/actions/experiencias/acreditaciones";

interface ModalOtorgarInsigniaProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: (mensaje: string) => void;
    solicitud: {
        id: number;
        puestoFuncion: string;
        habilidades?: string[];
        competenciasAcreditadas?: string[];
        ratingEmpresa?: number | null;
        comentarioEmpresa?: string | null;
        estudiante: {
            id: number;
            nombre: string;
            apellidoPaterno: string;
            apellidoMaterno?: string | null;
            matricula: string;
            foto_perfil_url?: string | null;
            carrera?: { nombre: string } | null;
        };
        postulacion?: {
            vacante?: {
                titulo?: string;
                habilidades_req?: string[];
            } | null;
        } | null;
    } | null;
}

const COMPETENCIAS_TRANSVERSALES = [
    "Trabajo en equipo",
    "Puntualidad y compromiso",
    "Resolución de problemas",
    "Iniciativa y proactividad",
    "Comunicación asertiva",
    "Adaptabilidad"
];

const DESCRIPCIONES_RATING: Record<number, string> = {
    1: "Cumplimiento básico",
    2: "Buen desempeño",
    3: "Muy buen desempeño",
    4: "Sobresaliente",
    5: "Excepcional / Altamente recomendado"
};

export function ModalOtorgarInsignia({
    isOpen,
    onClose,
    onSuccess,
    solicitud
}: ModalOtorgarInsigniaProps) {
    const [competenciasDisponibles, setCompetenciasDisponibles] = useState<string[]>([]);
    const [competenciasSeleccionadas, setCompetenciasSeleccionadas] = useState<Set<string>>(new Set());
    const [rating, setRating] = useState<number>(5);
    const [hoverRating, setHoverRating] = useState<number | null>(null);
    const [comentario, setComentario] = useState("");
    const [nuevaCompetencia, setNuevaCompetencia] = useState("");
    const [mostrarInputExtra, setMostrarInputExtra] = useState(false);

    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (solicitud) {
            // Reunir competencias técnicas de la vacante / experiencia + transversales
            const vacanteSkills = solicitud.postulacion?.vacante?.habilidades_req || [];
            const expSkills = solicitud.habilidades || [];
            const preexistentes = solicitud.competenciasAcreditadas || [];

            const conjunto = new Set<string>();
            vacanteSkills.forEach(s => s.trim() && conjunto.add(s.trim()));
            expSkills.forEach(s => s.trim() && conjunto.add(s.trim()));
            COMPETENCIAS_TRANSVERSALES.forEach(s => conjunto.add(s));
            preexistentes.forEach(s => s.trim() && conjunto.add(s.trim()));

            const lista = Array.from(conjunto);
            setCompetenciasDisponibles(lista);

            // Si ya tenía competencias acreditadas o seleccionamos por defecto las de la vacante
            if (preexistentes.length > 0) {
                setCompetenciasSeleccionadas(new Set(preexistentes));
            } else {
                // Seleccionar por defecto las 3 primeras o las de la vacante
                const iniciales = new Set<string>();
                vacanteSkills.forEach(s => s.trim() && iniciales.add(s.trim()));
                if (iniciales.size === 0) {
                    iniciales.add("Trabajo en equipo");
                    iniciales.add("Puntualidad y compromiso");
                }
                setCompetenciasSeleccionadas(iniciales);
            }

            setRating(solicitud.ratingEmpresa || 5);
            setComentario(solicitud.comentarioEmpresa || "");
            setError(null);
            setNuevaCompetencia("");
            setMostrarInputExtra(false);
        }
    }, [solicitud, isOpen]);

    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        setMounted(true);
    }, []);

    useScrollLock(isOpen);

    if (!isOpen || !mounted || !solicitud) return null;

    const toggleCompetencia = (comp: string) => {
        setCompetenciasSeleccionadas(prev => {
            const next = new Set(prev);
            if (next.has(comp)) {
                next.delete(comp);
            } else {
                next.add(comp);
            }
            return next;
        });
    };

    const handleAgregarCompetenciaManual = () => {
        const limpia = nuevaCompetencia.trim();
        if (limpia && !competenciasDisponibles.includes(limpia)) {
            setCompetenciasDisponibles(prev => [...prev, limpia]);
            setCompetenciasSeleccionadas(prev => new Set(prev).add(limpia));
            setNuevaCompetencia("");
            setMostrarInputExtra(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        const compArray = Array.from(competenciasSeleccionadas);
        if (compArray.length === 0) {
            setError("Por favor selecciona al menos una competencia demostrada por el alumno.");
            return;
        }

        setGuardando(true);
        try {
            const res = await otorgarInsigniaEmpresaAction({
                experienciaId: solicitud.id,
                competencias: compArray,
                rating: rating > 0 ? rating : undefined,
                comentario: comentario.trim() || undefined
            });

            if (res.success) {
                onSuccess(res.mensaje || "Insignia oficial otorgada.");
                onClose();
            } else {
                setError(res.error || "No se pudo otorgar la insignia.");
            }
        } catch (err) {
            setError("Error inesperado al emitir la insignia.");
        } finally {
            setGuardando(false);
        }
    };

    const est = solicitud.estudiante;
    const nombreCompleto = `${est.nombre} ${est.apellidoPaterno} ${est.apellidoMaterno || ""}`.trim();

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 my-8 space-y-6">
                {/* Cabecera */}
                <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-teal-600 to-emerald-500 text-white flex items-center justify-center font-bold shadow-md shadow-teal-600/20">
                            <ShieldCheck className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-lg font-extrabold text-gray-900 tracking-tight">
                                Emitir Insignia Verificada de Empresa
                            </h3>
                            <p className="text-xs text-gray-500">
                                Acredita las competencias demostradas por el estudiante en su estadía.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 p-1.5 rounded-xl hover:bg-gray-100 transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Tarjeta del Estudiante */}
                <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/80 flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-teal-100 text-teal-800 font-extrabold flex items-center justify-center shrink-0 overflow-hidden">
                        {est.foto_perfil_url ? (
                            <img src={est.foto_perfil_url} alt={nombreCompleto} className="w-full h-full object-cover" />
                        ) : (
                            <span className="text-base">{est.nombre[0]}</span>
                        )}
                    </div>
                    <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-gray-900 truncate">{nombreCompleto}</h4>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-500 mt-0.5">
                            <span className="text-teal-700 font-semibold">{solicitud.puestoFuncion}</span>
                            <span className="text-gray-300">•</span>
                            <span>{est.carrera?.nombre || "UT Chetumal"}</span>
                            {est.matricula && (
                                <>
                                    <span className="text-gray-300">•</span>
                                    <span>Matrícula: {est.matricula}</span>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Feedback de Error */}
                {error && (
                    <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5 text-xs">
                    {/* Sección 1: Chips de Competencias Demostradas */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className="font-bold text-gray-800 flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                                <span>Competencias Acreditadas *</span>
                            </label>
                            <span className="text-[11px] text-gray-400">
                                {competenciasSeleccionadas.size} seleccionada(s)
                            </span>
                        </div>
                        <p className="text-[11px] text-gray-500 mb-2.5">
                            Haz clic sobre las competencias técnicas y transversales que el estudiante demostró en su puesto:
                        </p>

                        <div className="flex flex-wrap gap-2">
                            {competenciasDisponibles.map(comp => {
                                const seleccionada = competenciasSeleccionadas.has(comp);
                                return (
                                    <button
                                        type="button"
                                        key={comp}
                                        onClick={() => toggleCompetencia(comp)}
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs transition-all ${
                                            seleccionada
                                                ? "bg-teal-700 text-white shadow-sm shadow-teal-700/25 scale-[1.02]"
                                                : "bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200/60"
                                        }`}
                                    >
                                        {seleccionada && <Check className="w-3 h-3 text-teal-200" />}
                                        <span>{comp}</span>
                                    </button>
                                );
                            })}

                            {mostrarInputExtra ? (
                                <div className="inline-flex items-center gap-1">
                                    <input
                                        type="text"
                                        placeholder="Nueva competencia..."
                                        value={nuevaCompetencia}
                                        onChange={e => setNuevaCompetencia(e.target.value)}
                                        onKeyDown={e => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                handleAgregarCompetenciaManual();
                                            }
                                        }}
                                        className="p-1 px-2.5 bg-gray-50 border border-teal-300 rounded-xl outline-none text-xs w-36"
                                        autoFocus
                                    />
                                    <button
                                        type="button"
                                        onClick={handleAgregarCompetenciaManual}
                                        className="px-2 py-1 bg-teal-600 text-white rounded-xl font-bold text-xs"
                                    >
                                        +
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setMostrarInputExtra(false)}
                                        className="p-1 text-gray-400 hover:text-gray-600"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setMostrarInputExtra(true)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-teal-700 hover:bg-teal-50 border border-dashed border-teal-300 transition-colors"
                                >
                                    <Plus className="w-3 h-3" />
                                    <span>Agregar otra</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Sección 2: Calificación Rápida */}
                    <div>
                        <label className="font-bold text-gray-800 block mb-1">
                            Calificación General del Desempeño (Opcional)
                        </label>
                        <div className="flex items-center gap-2 mt-1.5">
                            <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map(star => {
                                    const activa = (hoverRating !== null ? hoverRating : rating) >= star;
                                    return (
                                        <button
                                            type="button"
                                            key={star}
                                            onClick={() => setRating(star)}
                                            onMouseEnter={() => setHoverRating(star)}
                                            onMouseLeave={() => setHoverRating(null)}
                                            className="p-1 hover:scale-110 transition-transform focus:outline-none"
                                        >
                                            <Star
                                                className={`w-6 h-6 ${
                                                    activa
                                                        ? "text-amber-400 fill-amber-400"
                                                        : "text-gray-300"
                                                }`}
                                            />
                                        </button>
                                    );
                                })}
                            </div>
                            <span className="text-xs font-semibold text-amber-700 ml-2">
                                {DESCRIPCIONES_RATING[hoverRating || rating]}
                            </span>
                        </div>
                    </div>

                    {/* Sección 3: Comentario Breve de 1 línea */}
                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <label className="font-bold text-gray-800 block">
                                Comentario de la Empresa (Opcional - 1 sola línea)
                            </label>
                            <span className="text-[10px] text-gray-400">{comentario.length}/200</span>
                        </div>
                        <input
                            type="text"
                            maxLength={200}
                            placeholder="Ej: Excelente desempeño, gran iniciativa y rapidez para resolver problemas técnicos."
                            value={comentario}
                            onChange={e => setComentario(e.target.value)}
                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-200"
                        />
                    </div>

                    {/* Acciones */}
                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={guardando}
                            className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-xl font-bold"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={guardando || competenciasSeleccionadas.size === 0}
                            className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl flex items-center gap-2 shadow-md shadow-teal-700/20 disabled:opacity-60 transition-all"
                        >
                            {guardando ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <ShieldCheck className="w-4 h-4 text-teal-200" />
                            )}
                            <span>Emitir Insignia Oficial</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}
