"use client";

import React from "react";
import Link from "next/link";
import {
    Award,
    ShieldCheck,
    GraduationCap,
    Building2,
    Calendar,
    Sparkles,
    CheckCircle2,
    Star,
    Quote,
    ExternalLink,
    Check
} from "lucide-react";
import { encodeId } from "@/lib/hash";
import { formatearFechaGuardada, formatearInstante } from "@/lib/fechasChetumal";

interface TarjetaLogroPublicacionProps {
    experiencia: {
        id: number;
        puestoFuncion: string;
        tipo: string;
        fechaInicio: Date | string;
        fechaFin?: Date | string | null;
        esActual?: boolean;
        actividades?: string | null;
        aportacionLogro?: string | null;
        habilidades?: string[];
        competenciasAcreditadas?: string[];
        ratingEmpresa?: number | null;
        comentarioEmpresa?: string | null;
        acreditadaAt?: Date | string | null;
        estatusConfirmacion: string;
        empresaNombreExterno?: string | null;
        empresa?: {
            id: number;
            nombre_comercial: string;
            logo_url?: string | null;
            estatus_verificacion?: string;
        } | null;
        estudiante?: {
            id: number;
            nombre: string;
            apellidoPaterno: string;
            apellidoMaterno?: string | null;
            foto_perfil_url?: string | null;
            carrera?: { nombre: string };
        } | null;
    };
}

export function TarjetaLogroPublicacion({ experiencia }: TarjetaLogroPublicacionProps) {
    const nombreEmpresa = experiencia.empresa?.nombre_comercial || experiencia.empresaNombreExterno || "Empresa";
    const fechaInicioStr = formatearFechaGuardada(experiencia.fechaInicio, "mesAnio");
    const fechaFinStr = experiencia.esActual
        ? "Presente"
        : (experiencia.fechaFin ? formatearFechaGuardada(experiencia.fechaFin, "mesAnio") : "Concluida");

    const fechaAcreditadaStr = experiencia.acreditadaAt
        ? formatearInstante(experiencia.acreditadaAt, "corta")
        : null;

    // Tipología legible
    const tiposLegibles: Record<string, string> = {
        ESTADIA_PRACTICAS: "Estadía Profesional",
        SERVICIO_SOCIAL: "Servicio Social",
        EMPLEO_FORMAL: "Empleo Profesional",
        PROYECTO_INTEGRADOR: "Proyecto Integrador",
        OTRO: "Experiencia Profesional"
    };

    const tipoLabel = tiposLegibles[experiencia.tipo] || "Estadía Profesional";
    const esConfirmada = experiencia.estatusConfirmacion === "CONFIRMADA_EMPRESA" || experiencia.estatusConfirmacion === "CONFIRMADA_INSTITUCION" || experiencia.estatusConfirmacion === "ACREDITACION_AUTOMATICA";
    const rating = experiencia.ratingEmpresa || (esConfirmada ? 5 : null);
    const competencias = (experiencia.competenciasAcreditadas && experiencia.competenciasAcreditadas.length > 0)
        ? experiencia.competenciasAcreditadas
        : (experiencia.habilidades || []);

    const certCode = `UTCH-JOBY-${experiencia.id.toString().padStart(5, "0")}`;
    const empresaHash = experiencia.empresa?.id ? encodeId(experiencia.empresa.id) : null;

    return (
        <div className="my-3 overflow-hidden rounded-2xl border border-emerald-100 dark:border-stone-800 bg-gradient-to-b from-white via-stone-50/50 to-emerald-50/20 dark:from-stone-900 dark:to-stone-950 shadow-xs hover:shadow-md transition-all duration-200">
            {/* ENCABEZADO INSTITUCIONAL DISCRETO Y ELEGANTE */}
            <div className="px-4 py-2.5 bg-emerald-50/70 dark:bg-emerald-950/30 border-b border-emerald-100/80 dark:border-emerald-900/30 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                        <Award className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-bold text-emerald-950 dark:text-emerald-300">
                        Insignia Oficial de Estadía
                    </span>
                    <span className="text-stone-300 dark:text-stone-700">•</span>
                    <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                        {tipoLabel}
                    </span>
                </div>

                {/* Badge según el estado de acreditación */}
                <div>
                    {experiencia.estatusConfirmacion === "CONFIRMADA_EMPRESA" && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            Acreditada por Empresa
                        </span>
                    )}

                    {experiencia.estatusConfirmacion === "ACREDITACION_AUTOMATICA" && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-100 text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
                            <ShieldCheck className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                            Acreditación Automática
                        </span>
                    )}

                    {experiencia.estatusConfirmacion === "CONFIRMADA_INSTITUCION" && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            <GraduationCap className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                            Validada por UTCH
                        </span>
                    )}

                    {!esConfirmada && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 text-stone-700 border border-stone-200">
                            <CheckCircle2 className="w-3 h-3 text-stone-500" />
                            Declarada
                        </span>
                    )}
                </div>
            </div>

            {/* CONTENIDO PRINCIPAL: EMPRESA, PUESTO Y CALIFICACIÓN */}
            <div className="p-4 sm:p-5 space-y-3.5">
                <div className="flex items-start gap-3.5">
                    {/* Logo de Empresa */}
                    <div className="w-12 h-12 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 p-1.5 shadow-2xs flex items-center justify-center shrink-0 overflow-hidden">
                        {experiencia.empresa?.logo_url ? (
                            <img
                                src={experiencia.empresa.logo_url}
                                alt={nombreEmpresa}
                                className="w-full h-full object-contain"
                            />
                        ) : (
                            <Building2 className="w-6 h-6 text-teal-700 dark:text-teal-400" />
                        )}
                    </div>

                    <div className="min-w-0 flex-1">
                        <h4 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-white tracking-tight leading-tight">
                            {experiencia.puestoFuncion}
                        </h4>

                        {empresaHash ? (
                            <Link
                                href={`/perfil-publico-empresa/${empresaHash}`}
                                className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-teal-700 dark:text-teal-400 hover:text-teal-800 hover:underline transition-colors mt-0.5"
                            >
                                <span>{nombreEmpresa}</span>
                                <ExternalLink className="w-3 h-3 opacity-60" />
                            </Link>
                        ) : (
                            <p className="text-xs sm:text-sm font-bold text-teal-700 dark:text-teal-400 mt-0.5">
                                {nombreEmpresa}
                            </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                            <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-stone-400" />
                                <span>{fechaInicioStr} - {fechaFinStr}</span>
                            </span>
                            {fechaAcreditadaStr && (
                                <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                                    <Sparkles className="w-3 h-3 text-amber-500" />
                                    <span>Acreditada el {fechaAcreditadaStr}</span>
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                {/* Calificación en Estrellas */}
                {rating && (
                    <div className="flex items-center gap-2.5 bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/80 rounded-xl px-3 py-2">
                        <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                    key={s}
                                    className={`w-3.5 h-3.5 ${
                                        s <= rating
                                            ? "text-amber-500 fill-amber-400"
                                            : "text-stone-300 dark:text-stone-600"
                                    }`}
                                />
                            ))}
                        </div>
                        <span className="text-xs font-bold text-stone-800 dark:text-stone-200">
                            {rating}.0 / 5.0
                        </span>
                        <span className="text-stone-300 dark:text-stone-600">•</span>
                        <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                            Desempeño Sobresaliente
                        </span>
                    </div>
                )}

                {/* Comentario del Tutor de la Empresa */}
                {experiencia.comentarioEmpresa && (
                    <div className="relative bg-emerald-50/50 dark:bg-emerald-950/20 border-l-3 border-emerald-500 rounded-r-xl p-3 text-xs text-stone-700 dark:text-stone-300 italic leading-relaxed">
                        <Quote className="w-4 h-4 text-emerald-400 absolute top-2 right-2 opacity-30 pointer-events-none" />
                        <p className="pr-4">"{experiencia.comentarioEmpresa}"</p>
                        <p className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-400 not-italic mt-1.5">
                            — Tutor Empresarial • {nombreEmpresa}
                        </p>
                    </div>
                )}

                {/* Aportación destacada (si aplica) */}
                {experiencia.aportacionLogro && !experiencia.comentarioEmpresa && (
                    <div className="bg-stone-50 dark:bg-stone-800/40 rounded-xl p-3 border border-stone-200/70 dark:border-stone-700/70 text-xs text-stone-700 dark:text-stone-300">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 block mb-0.5">
                            Aportación Principal
                        </span>
                        "{experiencia.aportacionLogro}"
                    </div>
                )}

                {/* Competencias Validadas */}
                {competencias.length > 0 && (
                    <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 block mb-1.5">
                            Competencias Validadas:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                            {competencias.map((comp, i) => (
                                <span
                                    key={i}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800"
                                >
                                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                    <span>{comp}</span>
                                </span>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* PIE DE TARJETA: CÓDIGO DE TRAZABILIDAD Y ENLACE DE EMPRESA */}
            <div className="px-4 py-2 bg-stone-50 dark:bg-stone-900 border-t border-stone-200/70 dark:border-stone-800 flex items-center justify-between text-[11px] text-stone-400">
                <span className="font-mono text-stone-500 dark:text-stone-400">
                    Registro: {certCode}
                </span>

                {empresaHash && (
                    <Link
                        href={`/perfil-publico-empresa/${empresaHash}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 hover:underline"
                    >
                        <span>Ver Perfil de la Empresa</span>
                        <ExternalLink className="w-3 h-3" />
                    </Link>
                )}
            </div>
        </div>
    );
}
