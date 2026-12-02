"use client";

import Link from "next/link";
import EtiquetaBeta from "@/components/comunidad/EtiquetaBeta";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
    AlertTriangle,
    Search,
    FileText,
    Users,
    MessageSquare,
    User,
    Settings,
    LogOut,
    ChevronDown,
    ChevronUp,
    MapPin,
    Briefcase,
    GraduationCap,
    Languages,
    CheckCircle2,
    X
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ModalSalir } from "./ModalSalir";

interface SidebarProps {
    perfil?: {
        nombre: string;
        carrera: string;
        universidad: string;
        ubicacion: string | null;
        progreso: number;
        faltantes?: string[];
        faltantesAlerta?: string[];
        perfilCompletado?: boolean;
        idiomas: string[];
        fotoUrl?: string | null;
        buscando: string | null;
    };
    onClose?: () => void;
    /** Interruptores del chat y la comunidad (RN-GEN-01): apagados, «Mensajes» y «Comunidad» no aparecen. */
    funciones?: { chat: boolean; comunidad: boolean };
}

export default function Sidebar({ perfil, onClose, funciones = { chat: false, comunidad: false } }: SidebarProps) {
    const pathname = usePathname();
    const [modalSalir, setModalSalir] = useState(false);
    const [detallesExpandidos, setDetallesExpandidos] = useState(false);

    const abrirMensajeriaFlotante = () => {
        window.dispatchEvent(new CustomEvent("toggle-mensajeria-flotante"));
        if (onClose) onClose();
    };

    // Helper para estado activo/inactivo de un nav item
    const navItemClasses = (activo: boolean) =>
        cn(
            "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all",
            activo
                ? "text-primary bg-primary/10 border-l-2 border-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
        );

    const navIconClasses = (activo: boolean) =>
        cn("w-4 h-4", activo ? "text-primary" : "text-muted-foreground/70");

    return (
        <>
            <aside className="flex flex-col w-72 lg:w-76 bg-card border-r border-border h-screen sticky top-0 rounded-r-2xl shadow-sm z-40 overflow-y-auto no-scrollbar transition-all">
                {/* Header Logo */}
                <div className="p-5 pb-3 flex items-center justify-between border-b border-border/60">
                    <Link href="/inicio" className="flex items-center gap-2.5 group">
                        <div className="w-8 h-8 bg-gradient-to-tr from-teal-700 to-emerald-500 rounded-xl flex items-center justify-center text-white font-extrabold italic text-xs shadow-xs group-hover:scale-105 transition-transform">
                            UT
                        </div>
                        <div className="flex items-baseline gap-1.5">
                            <span className="font-extrabold text-primary text-xl tracking-tight">Joby</span>
                            <span className="text-[11px] text-muted-foreground font-medium">· UT Chetumal</span>
                        </div>
                    </Link>
                    {onClose && (
                        <button
                            onClick={onClose}
                            className="md:hidden p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                            aria-label="Cerrar menú"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    )}
                </div>

                {/* Resumen del Perfil */}
                <div className="px-5 py-4 border-b border-border/60 bg-gradient-to-b from-card to-card/60">
                    <div className="flex items-center gap-3">
                        {/* Avatar con doble aro y estado activo */}
                        <div className="relative w-13 h-13 rounded-full bg-gradient-to-br from-teal-100 to-emerald-100 dark:from-teal-900/40 dark:to-emerald-900/40 p-0.5 shadow-2xs shrink-0">
                            {perfil?.fotoUrl ? (
                                <img
                                    src={perfil.fotoUrl}
                                    alt="Foto de perfil"
                                    className="w-full h-full rounded-full object-cover"
                                />
                            ) : (
                                <div className="w-full h-full rounded-full bg-primary/10 dark:bg-primary/15 flex items-center justify-center text-primary font-bold text-lg">
                                    {perfil ? perfil.nombre.charAt(0) : "U"}
                                </div>
                            )}
                            <span
                                className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-card rounded-full shadow-xs"
                                title="En línea"
                            ></span>
                        </div>

                        {/* Nombre y Carrera */}
                        <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-foreground text-sm truncate leading-tight">
                                {perfil ? perfil.nombre : "Cargando..."}
                            </h3>
                            <p className="text-[11px] font-medium text-primary/80 truncate mt-0.5">
                                {perfil ? perfil.carrera : "Cargando carrera"}
                            </p>

                            {/* Badge de estado del perfil compacto */}
                            <div className="mt-1.5 flex items-center gap-1.5">
                                {perfil?.perfilCompletado || (perfil && perfil.progreso >= 100) ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                        Perfil completo
                                    </span>
                                ) : perfil ? (
                                    <div className="flex items-center gap-1.5 w-full">
                                        <div className="flex-1 bg-muted rounded-full h-1.5 overflow-hidden">
                                            <div
                                                className="bg-primary h-full rounded-full transition-all duration-500"
                                                style={{ width: `${perfil.progreso}%` }}
                                            ></div>
                                        </div>
                                        <span className="text-[10px] font-bold text-primary">
                                            {perfil.progreso}%
                                        </span>
                                    </div>
                                ) : null}
                            </div>
                        </div>
                    </div>

                    {/* Fila de micro-chips informativos discretos */}
                    {perfil && (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                            {perfil.ubicacion && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted border border-border px-2 py-0.5 rounded-md shadow-2xs">
                                    <MapPin className="w-2.5 h-2.5 text-primary" />
                                    {perfil.ubicacion.split(",")[0]}
                                </span>
                            )}
                            {perfil.buscando && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted border border-border px-2 py-0.5 rounded-md shadow-2xs capitalize">
                                    <Briefcase className="w-2.5 h-2.5 text-primary" />
                                    {perfil.buscando.split(",")[0].toLowerCase()}
                                </span>
                            )}
                            {perfil.idiomas && perfil.idiomas.length > 0 && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted border border-border px-2 py-0.5 rounded-md shadow-2xs">
                                    <Languages className="w-2.5 h-2.5 text-primary" />
                                    {perfil.idiomas.length} idioma{perfil.idiomas.length > 1 ? "s" : ""}
                                </span>
                            )}
                        </div>
                    )}

                    {/* Botón Acordeón para ver detalles sin saturar la pantalla */}
                    {perfil && (
                        <div className="mt-2.5">
                            <button
                                type="button"
                                onClick={() => setDetallesExpandidos(!detallesExpandidos)}
                                className="w-full flex items-center justify-between text-[11px] font-semibold text-muted-foreground hover:text-primary py-1 transition-colors group"
                            >
                                <span>{detallesExpandidos ? "Ocultar detalles" : "Ver detalles del perfil"}</span>
                                {detallesExpandidos ? (
                                    <ChevronUp className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary" />
                                ) : (
                                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary" />
                                )}
                            </button>

                            {/* Acordeón desplegable estilizado */}
                            {detallesExpandidos && (
                                <div className="mt-2 p-3 bg-card rounded-xl border border-border shadow-2xs space-y-2.5 text-xs animate-in fade-in slide-in-from-top-2 duration-150">
                                    <div className="flex items-start gap-2 text-foreground">
                                        <GraduationCap className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                                        <span className="text-[11px] font-medium">{perfil.universidad}</span>
                                    </div>
                                    <div className="flex items-start gap-2 text-foreground">
                                        <MapPin className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                                        <span className="text-[11px]">{perfil.ubicacion || "Ubicación pendiente"}</span>
                                    </div>
                                    <div className="flex items-start gap-2 text-foreground">
                                        <Briefcase className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                                        <span className="text-[11px] capitalize">Busca: {perfil.buscando?.toLowerCase() || "No especificado"}</span>
                                    </div>

                                    {/* Idiomas */}
                                    <div className="pt-1 border-t border-border/60">
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Idiomas</p>
                                        <div className="flex flex-wrap gap-1">
                                            {perfil.idiomas && perfil.idiomas.length > 0 ? (
                                                perfil.idiomas.map((idioma, idx) => (
                                                    <span key={idx} className="text-[10px] bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded font-medium">
                                                        {idioma}
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="text-[10px] italic text-muted-foreground">Sin idiomas</span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Alertas de campos faltantes si aplican */}
                                    {perfil.faltantesAlerta && perfil.faltantesAlerta.length > 0 && (
                                        <div className="bg-amber-500/10 p-2 rounded-lg border border-amber-500/30 text-[10px] text-amber-700 dark:text-amber-400">
                                            <p className="font-bold flex items-center gap-1 mb-1">
                                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                                Atención requerida:
                                            </p>
                                            <ul className="list-disc list-inside space-y-0.5 text-amber-800/90 dark:text-amber-300/80">
                                                {perfil.faltantesAlerta.map((f, i) => (
                                                    <li key={i}>{f}</li>
                                                ))}
                                            </ul>
                                            <Link
                                                href="/perfil/editar/paso-1"
                                                className="mt-1.5 block text-center font-bold text-primary hover:underline"
                                            >
                                                Completar datos
                                            </Link>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Navegación Principal */}
                <nav className="flex-1 p-3.5 space-y-1 mt-1">
                    <Link
                        href="/inicio"
                        className={navItemClasses(pathname === "/inicio")}
                    >
                        <Search className={navIconClasses(pathname === "/inicio")} />
                        <span>Buscar Vacantes</span>
                    </Link>

                    <Link
                        href="/mis-postulaciones"
                        className={navItemClasses(
                            pathname === "/mis-postulaciones" || (pathname?.startsWith("/mis-postulaciones/") ?? false)
                        )}
                    >
                        <FileText
                            className={navIconClasses(
                                pathname === "/mis-postulaciones" || (pathname?.startsWith("/mis-postulaciones/") ?? false)
                            )}
                        />
                        <span>Mis Postulaciones</span>
                    </Link>

                    {funciones.comunidad && <Link
                        href="/comunidad"
                        className={navItemClasses(
                            pathname === "/comunidad" || (pathname?.startsWith("/comunidad/") ?? false)
                        )}
                    >
                        <Users
                            className={navIconClasses(
                                pathname === "/comunidad" || (pathname?.startsWith("/comunidad/") ?? false)
                            )}
                        />
                        <span>Comunidad</span>
                        <EtiquetaBeta className="ml-auto" />
                    </Link>}

                    {/* Mensajes: Abre el dock flotante estilo LinkedIn y da opción de bandeja */}
                    {funciones.chat && <button
                        type="button"
                        onClick={abrirMensajeriaFlotante}
                        className={cn(
                            "w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group",
                            (pathname?.startsWith("/mensajes") ?? false)
                                ? "text-primary bg-primary/10 border-l-2 border-primary"
                                : "text-muted-foreground hover:text-foreground hover:bg-muted"
                        )}
                    >
                        <div className="flex items-center gap-3">
                            <MessageSquare
                                className={cn(
                                    "w-4 h-4",
                                    (pathname?.startsWith("/mensajes") ?? false)
                                        ? "text-primary"
                                        : "text-muted-foreground/70 group-hover:text-primary"
                                )}
                            />
                            <span>Mensajes</span>
                        </div>
                        <span className="text-[10px] text-primary bg-primary/10 border border-primary/30 px-1.5 py-0.2 rounded-md font-bold group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                            Chat
                        </span>
                    </button>}

                    <Link
                        href="/perfil"
                        className={navItemClasses(
                            pathname === "/perfil" ||
                                ((pathname?.startsWith("/perfil") ?? false) && !(pathname?.startsWith("/perfil/editar") ?? false))
                        )}
                    >
                        <User
                            className={navIconClasses(
                                pathname === "/perfil" ||
                                    ((pathname?.startsWith("/perfil") ?? false) && !(pathname?.startsWith("/perfil/editar") ?? false))
                            )}
                        />
                        <span>Mi Perfil</span>
                    </Link>

                    <Link
                        href="/configuracion"
                        className={navItemClasses(pathname === "/configuracion")}
                    >
                        <Settings className={navIconClasses(pathname === "/configuracion")} />
                        <span>Configuración</span>
                    </Link>
                </nav>

                {/* Cerrar Sesión */}
                <div className="p-3.5 border-t border-border/60">
                    <button
                        onClick={() => setModalSalir(true)}
                        className="w-full flex items-center justify-center gap-2 p-2.5 text-xs text-destructive hover:text-destructive/90 hover:bg-destructive/10 rounded-xl font-semibold transition-colors"
                    >
                        <LogOut className="w-4 h-4" />
                        <span>Cerrar sesión</span>
                    </button>
                </div>
            </aside>

            <ModalSalir open={modalSalir} onClose={() => setModalSalir(false)} />
        </>
    );
}