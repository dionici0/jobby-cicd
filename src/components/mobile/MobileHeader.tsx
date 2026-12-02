"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface MobileHeaderProps {
    /** Título del header. Se trunca si es muy largo. */
    title?: string;
    /** Muestra un botón de volver a la izquierda. */
    showBack?: boolean;
    /** URL del botón de volver. Default: "/" (home mobile). */
    backHref?: string;
    /**
     * Slot derecho. Para iconos adicionales o acciones.
     * Reservado para futuro LanguageSwitcher.
     */
    right?: ReactNode;
    /** Variante visual: sólido (con fondo blur) o transparente. */
    variant?: "solid" | "transparent";
    className?: string;
}

/**
 * Header fijo de las páginas mobile.
 *
 * - Sticky top con safe-area para iOS notch.
 * - Backdrop blur sutil cuando variant="solid" (default).
 * - Altura consistente (h-14 = 56px) más safe-area.
 * - Botón "Volver" con tamaño de tap target generoso (44x44px min).
 * - Título truncable con font-bold para legibilidad.
 */
export function MobileHeader({
    title,
    showBack,
    backHref = "/m/vacantes",
    right,
    variant = "solid",
    className,
}: MobileHeaderProps) {
    return (
        <header
            className={cn(
                "m-safe-top sticky top-0 z-30 border-b border-border",
                variant === "solid" &&
                    "bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70",
                variant === "transparent" &&
                    "bg-transparent border-transparent",
                className,
            )}
        >
            <div className="flex items-center justify-between h-14 px-3 gap-2">
                <div className="flex items-center min-w-0 flex-1">
                    {showBack && (
                        <Link
                            href={backHref}
                            aria-label="Volver"
                            className="m-press m-no-tap-highlight -ms-1 shrink-0 w-11 h-11 rounded-full inline-flex items-center justify-center text-foreground hover:bg-secondary/60 transition-colors"
                        >
                            <ArrowLeft className="w-5 h-5" />
                        </Link>
                    )}
                    {title && (
                        <h1
                            className={cn(
                                "ms-1 text-[17px] font-bold truncate text-foreground",
                                showBack ? "" : "ms-3",
                            )}
                        >
                            {title}
                        </h1>
                    )}
                </div>

                <div className="shrink-0 flex items-center gap-1">
                    {right}
                </div>
            </div>
        </header>
    );
}
