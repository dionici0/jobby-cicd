"use client";

import { useState } from "react";
import { Plus, X, Briefcase, Globe, Users, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { crearPublicacionEmpresaAction } from "@/actions/comunidad/publicaciones";
import { CLAVE_MURO } from "./claveMuro";

interface VacanteOption {
    id: number;
    titulo: string;
}

interface CrearPublicacionModalProps {
    vacantesDisponibles?: VacanteOption[];
}

export default function CrearPublicacionModal({
    vacantesDisponibles = [],
}: CrearPublicacionModalProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [contenido, setContenido] = useState("");
    const [audiencia, setAudiencia] = useState<"COMUNIDAD_JOBY" | "PUBLICA">("COMUNIDAD_JOBY");
    const [vacanteId, setVacanteId] = useState<string>("");
    const [publicando, setPublicando] = useState(false);
    const queryClient = useQueryClient();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (contenido.trim().length < 5) {
            toast.error("El contenido debe tener al menos 5 caracteres.");
            return;
        }

        setPublicando(true);
        const res = await crearPublicacionEmpresaAction({
            contenido: contenido.trim(),
            audiencia,
            vacanteId: vacanteId ? parseInt(vacanteId) : null,
        });

        setPublicando(false);
        if (res.error) {
            toast.error(res.error);
        } else {
            toast.success("¡Publicación compartida con la comunidad!");
            setContenido("");
            setVacanteId("");
            setIsOpen(false);
            // El muro vuelve a pedir sus publicaciones y muestra la nueva
            queryClient.invalidateQueries({ queryKey: [CLAVE_MURO] });
        }
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-semibold shadow-sm hover:shadow transition-all"
            >
                <Plus className="w-4 h-4" />
                <span>Nueva Publicación</span>
            </button>

            {isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950">
                            <h3 className="font-semibold text-stone-900 dark:text-stone-100 text-base">
                                Crear Publicación Corporativa
                            </h3>
                            <button
                                type="button"
                                onClick={() => setIsOpen(false)}
                                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 transition-colors p-1"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                                    Mensaje o Novedad
                                </label>
                                <textarea
                                    value={contenido}
                                    onChange={(e) => setContenido(e.target.value)}
                                    rows={4}
                                    maxLength={2000}
                                    placeholder="Comparte noticias de tu empresa, actividades, convocatorias o consejos profesionales..."
                                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-200 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-teal-600 resize-none"
                                    required
                                />
                                <span className="text-[11px] text-stone-400 block text-right">
                                    {contenido.length}/2000
                                </span>
                            </div>

                            {/* Enlace opcional a vacante */}
                            {vacantesDisponibles.length > 0 && (
                                <div>
                                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5 flex items-center gap-1.5">
                                        <Briefcase className="w-3.5 h-3.5 text-teal-600" />
                                        <span>Adjuntar Vacante Abierta (Opcional)</span>
                                    </label>
                                    <select
                                        value={vacanteId}
                                        onChange={(e) => setVacanteId(e.target.value)}
                                        className="w-full px-3 py-2 text-sm rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-teal-600"
                                    >
                                        <option value="">Ninguna vacante adjunta</option>
                                        {vacantesDisponibles.map(v => (
                                            <option key={v.id} value={v.id}>
                                                {v.titulo}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {/* Audiencia */}
                            <div>
                                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                                    Audiencia de la publicación
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setAudiencia("COMUNIDAD_JOBY")}
                                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-medium transition-all ${
                                            audiencia === "COMUNIDAD_JOBY"
                                                ? "border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 font-semibold"
                                                : "border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:bg-stone-50"
                                        }`}
                                    >
                                        <Users className="w-4 h-4 text-teal-600 shrink-0" />
                                        <span>Comunidad Joby (Solo usuarios)</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setAudiencia("PUBLICA")}
                                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-medium transition-all ${
                                            audiencia === "PUBLICA"
                                                ? "border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 font-semibold"
                                                : "border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:bg-stone-50"
                                        }`}
                                    >
                                        <Globe className="w-4 h-4 text-teal-600 shrink-0" />
                                        <span>Pública (Visible en Internet)</span>
                                    </button>
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                                <button
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                    className="px-4 py-2 text-xs font-medium text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={publicando}
                                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg transition-colors shadow-sm"
                                >
                                    {publicando ? (
                                        <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            <span>Publicando...</span>
                                        </>
                                    ) : (
                                        <span>Publicar</span>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}
