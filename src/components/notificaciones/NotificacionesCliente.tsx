"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Heart, MessageSquare, MessageCircle, UserPlus, Check, Share2, Loader2, CheckCheck } from "lucide-react";
import {
    marcarNotificacionLeidaAction,
    marcarTodasNotificacionesLeidasAction,
} from "@/actions/notificaciones";
import { toast } from "sonner";
import { formatearInstante } from "@/lib/fechasChetumal";
import { abrirEnlaceNotificacion } from "@/lib/notificaciones/enlace";
import { avisarCambioNotificaciones } from "./campana";

interface NotificacionItem {
    id: number;
    tipo: string;
    titulo: string;
    mensaje: string;
    enlace: string | null;
    datos: any;
    leidaAt: string | null;
    createdAt: string;
    actor: { nombre: string | null; avatar: string | null } | null;
}

function iconoPorTipo(tipo: string) {
    switch (tipo) {
        case "REACCION_PUBLICACION":
            return <Heart className="w-4 h-4 text-rose-500" />;
        case "COMENTARIO_PUBLICACION":
            return <MessageSquare className="w-4 h-4 text-teal-500" />;
        case "RESPUESTA_COMENTARIO":
            return <MessageCircle className="w-4 h-4 text-teal-500" />;
        case "SOLICITUD_SEGUIMIENTO":
            return <UserPlus className="w-4 h-4 text-amber-500" />;
        case "SOLICITUD_SEGUIMIENTO_ACEPTADA":
            return <Check className="w-4 h-4 text-emerald-500" />;
        case "COMPARTO_PUBLICACION":
            return <Share2 className="w-4 h-4 text-indigo-500" />;
        default:
            return <Bell className="w-4 h-4 text-stone-500" />;
    }
}

interface Props {
    notificacionesIniciales: NotificacionItem[];
    siguienteCursorInicial: number | null;
    tipoFiltro: string | null;
}

export default function NotificacionesCliente({
    notificacionesIniciales,
    siguienteCursorInicial,
    tipoFiltro,
}: Props) {
    const router = useRouter();
    const [items, setItems] = useState<NotificacionItem[]>(notificacionesIniciales);
    const [siguienteCursor, setSiguienteCursor] = useState<number | null>(siguienteCursorInicial);
    const [cargandoMas, setCargandoMas] = useState(false);

    async function handleClick(n: NotificacionItem) {
        if (!n.leidaAt) {
            const res = await marcarNotificacionLeidaAction(n.id);
            if (res.ok) {
                setItems(prev =>
                    prev.map(i => (i.id === n.id ? { ...i, leidaAt: new Date().toISOString() } : i))
                );
                avisarCambioNotificaciones();
            }
        }
        abrirEnlaceNotificacion(n.enlace, (ruta) => router.push(ruta));
    }

    const handleCargarMas = async () => {
        if (!siguienteCursor || cargandoMas) return;
        setCargandoMas(true);
        try {
            const params = new URLSearchParams({ cursor: String(siguienteCursor) });
            if (tipoFiltro) params.set("tipo", tipoFiltro);
            const res = await fetch(`/api/notificaciones/historial?${params.toString()}`, {
                cache: "no-store",
            });
            if (!res.ok) {
                toast.error("No se pudieron cargar más notificaciones.");
                return;
            }
            const data = await res.json();
            if (data.ok) {
                setItems(prev => [...prev, ...data.notificaciones]);
                setSiguienteCursor(data.siguienteCursor);
            }
        } catch {
            toast.error("Error de red.");
        } finally {
            setCargandoMas(false);
        }
    };

    async function handleMarcarTodas() {
        const res = await marcarTodasNotificacionesLeidasAction();
        if (res.ok) {
            setItems(prev => prev.map(i => ({ ...i, leidaAt: i.leidaAt ?? new Date().toISOString() })));
            // La campana se actualiza sin esperar su siguiente consulta
            avisarCambioNotificaciones();
            toast.success("Todas marcadas como leídas.");
        } else {
            toast.error(res.error || "No se pudieron marcar.");
        }
    }

    if (items.length === 0) {
        return (
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-12 text-center">
                <Bell className="w-10 h-10 text-stone-300 mx-auto mb-3" />
                <p className="text-sm font-bold text-stone-700 dark:text-stone-200">
                    No hay notificaciones {tipoFiltro ? "de este tipo" : ""}
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                    Tus avisos nuevos aparecerán aquí.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-3">
            <div className="flex justify-end">
                <button
                    type="button"
                    onClick={handleMarcarTodas}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 rounded-xl transition-colors"
                >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Marcar todas como leídas
                </button>
            </div>

            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
                {items.map(n => {
                    const noLeida = !n.leidaAt;
                    return (
                        <button
                            key={n.id}
                            type="button"
                            onClick={() => handleClick(n)}
                            className={`w-full flex items-start gap-3 px-4 py-4 text-left transition-colors border-b border-stone-100 dark:border-stone-800/60 last:border-0 ${
                                noLeida
                                    ? "bg-teal-50/40 dark:bg-teal-950/20 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                                    : "hover:bg-stone-50 dark:hover:bg-stone-800/50"
                            }`}
                        >
                            <div className="shrink-0 w-10 h-10 rounded-full bg-stone-100 dark:bg-stone-800 flex items-center justify-center overflow-hidden">
                                {n.actor?.avatar ? (
                                    <img src={n.actor.avatar} alt={n.actor.nombre ?? ""} className="w-full h-full object-cover" />
                                ) : (
                                    iconoPorTipo(n.tipo)
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-start gap-2">
                                    <p className="text-sm font-bold text-stone-900 dark:text-stone-100 flex-1 min-w-0">
                                        {n.titulo}
                                    </p>
                                    {noLeida && (
                                        <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0 mt-2" />
                                    )}
                                </div>
                                <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                                    {n.mensaje}
                                </p>
                                <p className="text-[10px] text-stone-400 mt-1">
                                    {formatearInstante(n.createdAt, "fechaHora")}
                                </p>
                            </div>
                        </button>
                    );
                })}
            </div>

            {siguienteCursor && (
                <button
                    onClick={handleCargarMas}
                    disabled={cargandoMas}
                    className="w-full py-2.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-xs font-bold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 rounded-2xl transition-colors disabled:opacity-50"
                >
                    {cargandoMas ? "Cargando..." : "Cargar más notificaciones"}
                </button>
            )}
        </div>
    );
}
