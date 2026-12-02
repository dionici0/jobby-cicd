"use client";

import Link from "next/link";
import EtiquetaBeta from "@/components/comunidad/EtiquetaBeta";
import { usePathname } from "next/navigation";
import {
    Briefcase,
    Send,
    Users,
    MessageCircle,
    User,
    Settings,
    type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { strings } from "./strings";

interface Tab {
    href: string;
    label: string;
    icon: LucideIcon;
    /** Interruptor del que depende la pestaña (RN-GEN-01): apagado, no aparece. */
    funcion?: "chat" | "comunidad";
    /** Si la pestaña debe mostrar un badge (ej: chats sin leer). */
    badge?: number;
    /** DEC-096: la función está en beta. */
    beta?: boolean;
}

const nav = strings.es.nav;

// DEC-095: Vacantes y Postulaciones van primero; la app abre en Vacantes. Con el chat y la comunidad apagados
// quedan cuatro pestañas; con todo encendido, seis (como en la rama de la app de Leonel).
const tabs: Tab[] = [
    { href: "/m/vacantes", label: nav.vacantes, icon: Briefcase },
    { href: "/m/postulaciones", label: nav.postulaciones, icon: Send },
    { href: "/m/comunidad", label: nav.comunidad, icon: Users, funcion: "comunidad", beta: true },
    { href: "/m/chat", label: nav.chat, icon: MessageCircle, funcion: "chat" },
    { href: "/m/perfil", label: nav.perfil, icon: User },
    { href: "/m/configuracion", label: nav.config, icon: Settings },
];

/**
 * Barra de navegación inferior fija de la app móvil.
 *
 * Diseño mobile-first:
 * - De 4 a 6 tabs distribuidos uniformemente, según los interruptores.
 * - Iconos de w-5 h-5 para que quepan seis pestañas con su texto.
 * - Labels cortos (una palabra).
 * - Estado activo: color primario + ícono ligeramente escalado + barra
 *   superior del color primario como indicador visual.
 * - Feedback de presión con la clase `m-press` (ver globals.css).
 * - min-h-[44px] en cada celda para cumplir WCAG touch target.
 */
export function MobileBottomNav({ funciones = { chat: false, comunidad: false } }: {
    funciones?: { chat: boolean; comunidad: boolean };
}) {
    const pathname = usePathname();

    return (
        <nav
            className="m-bottom-nav"
            aria-label="Navegación principal"
        >
            <ul className="flex items-stretch justify-around h-16">
                {tabs.filter((tab) => !tab.funcion || funciones[tab.funcion]).map((tab) => {
                    const active = pathname.startsWith(tab.href);
                    const Icon = tab.icon;
                    return (
                        <li
                            key={tab.href}
                            className="flex-1 min-w-0"
                        >
                            <Link
                                href={tab.href}
                                aria-current={active ? "page" : undefined}
                                aria-label={tab.beta ? `${tab.label} (beta)` : tab.label}
                                className={cn(
                                    "m-press m-no-tap-highlight",
                                    "relative flex flex-col items-center justify-center",
                                    "h-full min-h-[64px] px-1 gap-1",
                                    "text-[10px] font-semibold transition-colors",
                                    active
                                        ? "text-primary"
                                        : "text-muted-foreground hover:text-foreground",
                                )}
                            >
                                {/* Indicador activo (barra superior) */}
                                <span
                                    aria-hidden
                                    className={cn(
                                        "absolute top-0 inset-x-3 h-[3px] rounded-b-full transition-all",
                                        active
                                            ? "bg-primary opacity-100"
                                            : "bg-transparent opacity-0",
                                    )}
                                />

                                <span className="relative inline-flex">
                                    <Icon
                                        className={cn(
                                            "w-5 h-5 transition-transform duration-150",
                                            active && "scale-110",
                                        )}
                                        strokeWidth={active ? 2.5 : 2}
                                    />
                                    {tab.beta && (
                                        <EtiquetaBeta className="absolute -top-2 left-3.5 px-1 py-px text-[8px] ring-2 ring-background" />
                                    )}
                                    {typeof tab.badge === "number" &&
                                        tab.badge > 0 && (
                                            <span className="absolute -top-1 -end-1.5 min-w-[16px] h-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold inline-flex items-center justify-center ring-2 ring-background">
                                                {tab.badge > 99
                                                    ? "99+"
                                                    : tab.badge}
                                            </span>
                                        )}
                                </span>

                                <span
                                    className={cn(
                                        "leading-none truncate max-w-full",
                                        active && "font-bold",
                                    )}
                                >
                                    {tab.label}
                                </span>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
