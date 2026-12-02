"use client";

import { useState } from "react";
import { Users, Shield, Save, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { actualizarConfiguracionComunidadAction } from "@/actions/comunidad/perfil";

interface SeccionComunidadConfiguracionProps {
    perfilInicial: {
        presenciaSocialActiva: boolean;
        permitirPropuestas: boolean;
        biografiaCorta: string | null;
    };
}

export default function SeccionComunidadConfiguracion({ perfilInicial }: SeccionComunidadConfiguracionProps) {
    const [presenciaSocialActiva, setPresenciaSocialActiva] = useState(perfilInicial.presenciaSocialActiva);
    const [permitirPropuestas, setPermitirPropuestas] = useState(perfilInicial.permitirPropuestas);
    const [biografiaCorta, setBiografiaCorta] = useState(perfilInicial.biografiaCorta || "");
    const [guardando, setGuardando] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setGuardando(true);

        const res = await actualizarConfiguracionComunidadAction({
            presenciaSocialActiva,
            permitirPropuestas,
            biografiaCorta: biografiaCorta.trim() || null,
        });

        setGuardando(false);
        if (res.error) {
            toast.error(res.error);
        } else {
            toast.success(res.mensaje || "Preferencias guardadas.");
        }
    };

    return (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex items-center gap-3 border-b border-stone-100 dark:border-stone-800 pb-4">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 flex items-center justify-center">
                    <Sparkles className="w-5 h-5" />
                </div>
                <div>
                    <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                        Comunidad y Privacidad Social
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                        Controla cómo interactúas con la red estudiantil y qué visibilidad tiene tu perfil.
                    </p>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                {/* Switch: Presencia Social Activa */}
                <div className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/40 border border-stone-200/60 dark:border-stone-700/60">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <Users className="w-4 h-4 text-teal-600" />
                            <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                                Presencia Social en Joby
                            </span>
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed max-w-xl">
                            Si está desactivada, puedes seguir buscando vacantes y postularte normalmente con tus snapshots protegidos, pero no podrás publicar ni comentar en la comunidad y tu perfil no aparecerá en el directorio comunitario ni en recomendaciones.
                        </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                        <input
                            type="checkbox"
                            checked={presenciaSocialActiva}
                            onChange={(e) => setPresenciaSocialActiva(e.target.checked)}
                            aria-label="Presencia Social en Joby"
                            className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600"></div>
                    </label>
                </div>

                {/* Biografía Corta / Presentación */}
                <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                        Presentación o Biografía Corta (Opcional)
                    </label>
                    <textarea
                        value={biografiaCorta}
                        onChange={(e) => setBiografiaCorta(e.target.value)}
                        maxLength={280}
                        rows={2}
                        placeholder="Una frase breve sobre tus intereses profesionales o área de especialidad..."
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-teal-600 resize-none"
                    />
                    <span className="text-[11px] text-stone-400 block text-right">
                        {biografiaCorta.length}/280
                    </span>
                </div>

                <div className="flex justify-end pt-2">
                    <button
                        type="submit"
                        disabled={guardando}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
                    >
                        {guardando ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Guardando...</span>
                            </>
                        ) : (
                            <>
                                <Save className="w-4 h-4" />
                                <span>Guardar Preferencias de Comunidad</span>
                            </>
                        )}
                    </button>
                </div>
            </form>
        </div>
    );
}
