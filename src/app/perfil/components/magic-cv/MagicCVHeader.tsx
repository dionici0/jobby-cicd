"use client";

import { memo } from "react";
import { Sparkles, X, Save, Loader2, Check, AlertCircle, FileText } from "lucide-react";
import type { AutoSaveStatus } from "@/hooks/useAutoSave";

export interface MagicCVHeaderProps {
    autoSaveStatus: AutoSaveStatus;
    hasUnsavedChanges: boolean;
    saving: boolean;
    /** Interruptor del CV con IA (RN-GEN-02). Apagado oculta el botón "Asistente". */
    asistenteDisponible: boolean;
    showAssistant: boolean;
    onToggleAssistant: () => void;
    onClose: () => void;
    onManualSave: () => void;
}

function StatusBadge({ status, hasUnsavedChanges }: { status: AutoSaveStatus; hasUnsavedChanges: boolean }) {
    if (status === "saving" || status === "pending") {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-100 text-stone-600 text-[11px] font-medium border border-stone-200/80">
                <span className="relative flex w-2 h-2">
                    <span className="absolute inset-0 rounded-full bg-stone-400 animate-ping opacity-75" />
                    <span className="relative inline-flex w-2 h-2 rounded-full bg-stone-500" />
                </span>
                Guardando
            </span>
        );
    }
    if (status === "saved") {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium border border-emerald-200/60 animate-in fade-in duration-300">
                <Check className="w-3 h-3" strokeWidth={2.5} />
                Guardado
            </span>
        );
    }
    if (status === "error") {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-[11px] font-medium border border-rose-200/60">
                <AlertCircle className="w-3 h-3" strokeWidth={2.5} />
                Error al guardar
            </span>
        );
    }
    if (hasUnsavedChanges) {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-[11px] font-medium border border-amber-200/60">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Cambios sin guardar
            </span>
        );
    }
    return null;
}

function MagicCVHeaderImpl({
    autoSaveStatus,
    hasUnsavedChanges,
    saving,
    asistenteDisponible,
    showAssistant,
    onToggleAssistant,
    onClose,
    onManualSave,
}: MagicCVHeaderProps) {
    return (
        <header className="relative flex items-center justify-between gap-3 px-5 sm:px-6 py-3 bg-white border-b border-stone-200/80 z-10">
            <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-stone-900 shrink-0">
                    <FileText className="w-4 h-4 text-white" strokeWidth={2.25} />
                </div>
                <div className="min-w-0 flex flex-col">
                    <div className="flex items-center gap-2">
                        <h2 className="text-[15px] font-semibold text-stone-900 tracking-tight truncate">
                            Resume Builder
                        </h2>
                        <StatusBadge status={autoSaveStatus} hasUnsavedChanges={hasUnsavedChanges} />
                    </div>
                    <p className="text-[11px] text-stone-500 font-medium truncate">
                        Personaliza tu currículum profesional
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
                <button
                    type="button"
                    onClick={onManualSave}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium text-stone-700 bg-white border border-stone-200 hover:bg-stone-50 hover:border-stone-300 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                    title="Generar PDF y guardar"
                >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">Exportar PDF</span>
                </button>
                {asistenteDisponible && (
                    <button
                        type="button"
                        onClick={onToggleAssistant}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium transition-all shadow-xs ${
                            showAssistant
                                ? "bg-stone-900 text-white border border-stone-900 hover:bg-stone-800"
                                : "bg-white text-stone-700 border border-stone-200 hover:bg-stone-50 hover:border-stone-300"
                        }`}
                    >
                        <Sparkles className="w-3.5 h-3.5" strokeWidth={2} />
                        <span className="hidden sm:inline">Asistente</span>
                    </button>
                )}
                <div className="w-px h-5 bg-stone-200 mx-0.5" />
                <button
                    onClick={onClose}
                    disabled={saving}
                    className="p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 rounded-md transition-colors disabled:opacity-50"
                    aria-label="Cerrar Resume Builder"
                >
                    <X className="w-4 h-4" strokeWidth={2} />
                </button>
            </div>
        </header>
    );
}

export const MagicCVHeader = memo(MagicCVHeaderImpl);
