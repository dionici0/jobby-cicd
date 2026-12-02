"use client";

import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { crearPublicacionEstudianteAction } from "@/actions/comunidad/publicacionesEstudiante";
import { CLAVE_MURO } from "./claveMuro";
import { Plus, Send, X, AlertCircle, CheckCircle2, Sparkles, Loader2, Globe, Users } from "lucide-react";

export default function CrearPublicacionEstudianteModal() {
    const [open, setOpen] = useState(false);
    const [contenido, setContenido] = useState("");
    const [audiencia, setAudiencia] = useState<"COMUNIDAD_JOBY" | "PUBLICA">("COMUNIDAD_JOBY");
    const [subiendo, setSubiendo] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [exito, setExito] = useState(false);
    const queryClient = useQueryClient();

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        const limpio = contenido.trim();
        if (limpio.length < 10) {
            setError("Tu publicación debe tener al menos 10 caracteres.");
            return;
        }

        setSubiendo(true);
        setError(null);
        try {
            const res = await crearPublicacionEstudianteAction({
                contenido: limpio,
                audiencia
            });

            if (res.success) {
                // El muro vuelve a pedir sus publicaciones y muestra la nueva
                queryClient.invalidateQueries({ queryKey: [CLAVE_MURO] });
                setExito(true);
                setTimeout(() => {
                    setExito(false);
                    setContenido("");
                    setOpen(false);
                }, 1500);
            } else {
                setError(res.error || "No se pudo compartir la publicación.");
            }
        } catch (err) {
            setError("Error de conexión al publicar.");
        } finally {
            setSubiendo(false);
        }
    }

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs sm:text-sm font-bold transition-all shadow-sm"
            >
                <Plus className="w-4 h-4" />
                <span>Compartir Proyecto / Logro</span>
            </button>

            {open && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in">
                    <div className="bg-white dark:bg-stone-900 rounded-3xl w-full max-w-lg shadow-2xl border border-stone-100 dark:border-stone-800 overflow-hidden flex flex-col">
                        {/* Cabecera */}
                        <div className="px-6 py-5 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300 flex items-center justify-center font-bold">
                                    <Sparkles className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">Publicar en Comunidad</h3>
                                    <p className="text-xs text-stone-400">Comparte proyectos, aprendizajes o certificaciones</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setOpen(false)}
                                className="w-8 h-8 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-400 flex items-center justify-center transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {exito ? (
                            <div className="p-8 text-center flex flex-col items-center">
                                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-3">
                                    <CheckCircle2 className="w-6 h-6" />
                                </div>
                                <h4 className="font-bold text-stone-900 dark:text-stone-100 text-lg">¡Publicación Compartida!</h4>
                                <p className="text-xs text-stone-400 mt-1">Ya es visible para la comunidad universitaria.</p>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="p-6 space-y-4">
                                {error && (
                                    <div className="p-3 bg-red-50 text-red-700 rounded-xl text-xs flex items-center gap-2 border border-red-100">
                                        <AlertCircle className="w-4 h-4 shrink-0" />
                                        <span>{error}</span>
                                    </div>
                                )}

                                <div>
                                    <textarea
                                        value={contenido}
                                        onChange={(e) => setContenido(e.target.value)}
                                        placeholder="¿Qué estás aprendiendo o qué proyecto nuevo completaste? Comparte tu experiencia profesional..."
                                        rows={5}
                                        maxLength={2000}
                                        className="w-full px-4 py-3 text-sm rounded-2xl border border-stone-200 dark:border-stone-700 dark:bg-stone-800 focus:outline-none focus:ring-2 focus:ring-teal-500 font-medium resize-none"
                                        required
                                    />
                                    <div className="text-right text-[11px] text-stone-400 mt-1">
                                        {contenido.length}/2000 caracteres
                                    </div>
                                </div>

                                {/* Selector de Audiencia */}
                                <div className="flex items-center justify-between p-3 bg-stone-50 dark:bg-stone-800/50 rounded-2xl border border-stone-100 dark:border-stone-800 text-xs">
                                    <span className="font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                                        <Users className="w-4 h-4 text-teal-600" />
                                        Visibilidad:
                                    </span>
                                    <div className="flex gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setAudiencia("COMUNIDAD_JOBY")}
                                            className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors ${
                                                audiencia === "COMUNIDAD_JOBY"
                                                    ? "bg-teal-600 text-white shadow-xs"
                                                    : "bg-white dark:bg-stone-700 text-stone-600 dark:text-stone-300"
                                            }`}
                                        >
                                            Comunidad Joby
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setAudiencia("PUBLICA")}
                                            className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors ${
                                                audiencia === "PUBLICA"
                                                    ? "bg-teal-600 text-white shadow-xs"
                                                    : "bg-white dark:bg-stone-700 text-stone-600 dark:text-stone-300"
                                            }`}
                                        >
                                            Pública
                                        </button>
                                    </div>
                                </div>

                                <div className="flex gap-2 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setOpen(false)}
                                        className="flex-1 py-2.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 text-stone-700 dark:text-stone-300 text-xs font-bold rounded-xl transition-colors"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={subiendo || contenido.trim().length < 10}
                                        className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm disabled:opacity-40 flex items-center justify-center gap-1.5"
                                    >
                                        {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                                        {subiendo ? "Publicando..." : "Publicar"}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
