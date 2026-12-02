"use client";

import { useState, useTransition } from "react";
import { Loader2, Check, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { actualizarConfiguracionComunidadAction } from "@/actions/comunidad/perfil";

interface ToggleComunidadProps {
    initialValue: boolean;
}

/**
 * Toggle "Permitir publicar en comunidad".
 *
 * Persiste el cambio en `PerfilComunidad.presenciaSocialActiva` vía la server
 * action `actualizarConfiguracionComunidadAction`. Optimistic update con
 * rollback si falla.
 *
 * Mejoras de UX:
 * - Tap target ampliado: el contenedor completo es clickeable (no solo el toggle)
 * - Switch más grande (w-12 h-7) con knob más visible (w-5 h-5)
 * - Indicadores de éxito/error visibles junto al toggle
 * - Feedback visual claro al cambiar estado
 */
export function ToggleComunidad({ initialValue }: ToggleComunidadProps) {
    const [enabled, setEnabled] = useState(initialValue);
    const [pending, startTransition] = useTransition();

    function handleToggle() {
        const next = !enabled;
        setEnabled(next); // optimistic
        startTransition(async () => {
            try {
                // HZ-109: solo este campo; la presentación y las propuestas quedan como estaban
                const res = await actualizarConfiguracionComunidadAction({ presenciaSocialActiva: next });
                if (!res?.success) {
                    setEnabled(!next); // rollback
                    toast.error(res?.error || "No se pudo guardar el cambio.");
                } else {
                    toast.success(
                        next
                            ? "Listo. Ya puedes publicar y comentar."
                            : "Publicar y comentar desactivados.",
                        {
                            duration: 2500,
                        },
                    );
                }
            } catch {
                setEnabled(!next); // rollback
                toast.error("Error de conexión. Intenta de nuevo.");
            }
        });
    }

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={handleToggle}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleToggle();
                }
            }}
            aria-label={`Permitir publicar en comunidad: ${enabled ? "activado" : "desactivado"}`}
            aria-pressed={enabled}
            className={cn(
                "m-press m-no-tap-highlight",
                "px-4 py-3 flex items-center justify-between gap-3",
                "cursor-pointer select-none",
                "hover:bg-secondary/40 transition-colors",
                pending && "opacity-60 cursor-wait",
            )}
        >
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">
                    Permitir publicar en comunidad
                </p>
                <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                    {enabled
                        ? "Puedes crear publicaciones y comentar."
                        : "No podrás crear publicaciones ni comentar."}
                </p>
            </div>

            {/* Switch visual más grande (track 48x28, knob 24x24) */}
            <span
                aria-hidden
                className={cn(
                    "relative inline-flex shrink-0 h-7 w-12 items-center rounded-full transition-colors duration-200",
                    enabled ? "bg-primary" : "bg-muted",
                )}
            >
                <span
                    className={cn(
                        "inline-flex items-center justify-center h-6 w-6 transform rounded-full bg-background shadow-md transition-transform duration-200",
                        "text-[10px] font-bold",
                        enabled
                            ? "translate-x-[22px] text-primary"
                            : "translate-x-[2px] text-muted-foreground",
                    )}
                >
                    {pending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : enabled ? (
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                    ) : (
                        <X className="w-3.5 h-3.5" strokeWidth={2.5} />
                    )}
                </span>
            </span>
        </div>
    );
}
