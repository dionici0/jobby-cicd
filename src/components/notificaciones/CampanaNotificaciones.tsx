"use client";

import { createContext, use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Heart, MessageSquare, MessageCircle, UserPlus, Check, Share2, Loader2, Users } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { marcarNotificacionLeidaAction, marcarTodasNotificacionesLeidasAction } from "@/actions/notificaciones";
import { toast } from "sonner";
import Link from "next/link";
import { formatearInstante } from "@/lib/fechasChetumal";
import { abrirEnlaceNotificacion } from "@/lib/notificaciones/enlace";
import { EVENTO_NOTIFICACIONES_CAMBIARON, explicarCampana } from "./campana";

interface NotificacionReciente {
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

/** RN-NOT-02 (DEC-068, KAN-43): las postulaciones que la empresa todavía no abre, por vacante. */
interface PostulacionesNuevas {
    total: number;
    totalVacantes: number;
    vacantes: Array<{ titulo: string; total: number; enlace: string }>;
}

const POLL_MS = 30_000;

function textoPostulacionesSinAbrir(total: number) {
    return total === 1 ? "1 postulación nueva sin abrir" : `${total} postulaciones nuevas sin abrir`;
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

interface BellBadge {
    noLeidas: number;
    badge: string;
    /** Qué suma el número: avisos sin leer y postulaciones sin abrir, por separado */
    explicacion: string;
}

const BellBadgeContext = createContext<BellBadge>({ noLeidas: 0, badge: "", explicacion: "" });

/**
 * `rutaTodas`: la lista completa de avisos de cada rol (RN-NOT-08): `/notificaciones` (estudiante),
 * `/empresa/notificaciones` y `/admin/notificaciones`.
 */
export function NotificacionesBellRoot({ children, rutaTodas = "/notificaciones" }: { children: React.ReactNode; rutaTodas?: string }) {
    const router = useRouter();
    const [recientes, setRecientes] = useState<NotificacionReciente[]>([]);
    const [noLeidas, setNoLeidas] = useState(0);
    const [postulaciones, setPostulaciones] = useState<PostulacionesNuevas | null>(null);
    const [abierto, setAbierto] = useState(false);
    const [cargando, setCargando] = useState(true);
    const ultimaRevision = useRef<string | null>(null);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    // Hay tres disparadores (la consulta periódica, el aviso de la página y el regreso a la pestaña): solo cuenta la
    // respuesta de la última consulta, para que una más vieja no regrese un número ya leído
    const ultimaConsulta = useRef(0);

    async function cargar(mostrarCargaInicial = false) {
        const consulta = ++ultimaConsulta.current;
        try {
            if (mostrarCargaInicial) setCargando(true);
            const res = await fetch("/api/notificaciones/bandeja", {
                cache: "no-store",
            });
            if (consulta !== ultimaConsulta.current) return;
            if (!res.ok) {
                if (mostrarCargaInicial) setCargando(false);
                return;
            }
            const data = await res.json();
            if (consulta !== ultimaConsulta.current) return;
            if (data.ok) {
                setNoLeidas(data.noLeidas ?? 0);
                setRecientes(data.recientes ?? []);
                setPostulaciones(data.postulacionesNuevas ?? null);
                ultimaRevision.current = data.revision;
            }
        } catch (err) {
            console.error("Error al cargar notificaciones:", err);
        } finally {
            if (mostrarCargaInicial) setCargando(false);
        }
    }

    useEffect(() => {
        const detener = () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
            intervalRef.current = null;
        };
        const iniciar = () => {
            detener();
            intervalRef.current = setInterval(() => cargar(false), POLL_MS);
        };
        // Con la pestaña oculta no se consulta; al volver se pone al día de inmediato
        const alCambiarVisibilidad = () => {
            if (document.visibilityState === "hidden") return detener();
            cargar(false);
            iniciar();
        };
        // La página de notificaciones avisa cuando marca avisos como leídos
        const alCambiarNotificaciones = () => cargar(false);

        cargar(true);
        if (document.visibilityState !== "hidden") iniciar();
        document.addEventListener("visibilitychange", alCambiarVisibilidad);
        window.addEventListener(EVENTO_NOTIFICACIONES_CAMBIARON, alCambiarNotificaciones);
        return () => {
            detener();
            document.removeEventListener("visibilitychange", alCambiarVisibilidad);
            window.removeEventListener(EVENTO_NOTIFICACIONES_CAMBIARON, alCambiarNotificaciones);
        };
    }, []);

    async function handleClickItem(n: NotificacionReciente) {
        if (!n.leidaAt) {
            const res = await marcarNotificacionLeidaAction(n.id);
            if (res.ok) {
                setNoLeidas(prev => Math.max(0, prev - 1));
                setRecientes(prev =>
                    prev.map(r => (r.id === n.id ? { ...r, leidaAt: new Date().toISOString() } : r))
                );
            }
        }
        setAbierto(false);
        abrirEnlaceNotificacion(n.enlace, (ruta) => router.push(ruta));
    }

    function abrirVacante(enlace: string) {
        setAbierto(false);
        router.push(enlace);
    }

    async function handleMarcarTodas() {
        const res = await marcarTodasNotificacionesLeidasAction();
        if (res.ok) {
            setNoLeidas(0);
            setRecientes(prev => prev.map(r => ({ ...r, leidaAt: r.leidaAt ?? new Date().toISOString() })));
            toast.success("Notificaciones marcadas como leídas.");
        } else {
            toast.error(res.error || "No se pudieron marcar.");
        }
    }

    // El contador suma los avisos sin leer y las postulaciones sin abrir; estas bajan al abrir cada expediente, no
    // con «Marcar todas como leídas» (PM, 2026-11-22)
    const pendientes = noLeidas + (postulaciones?.total ?? 0);
    const badge = pendientes > 99 ? "99+" : String(pendientes);
    const explicacion = explicarCampana(noLeidas, postulaciones?.total ?? 0);
    const vacantesNuevas = postulaciones?.vacantes ?? [];
    // La campana muestra las primeras vacantes; las demás, en «Ver todas»
    const vacantesDeMas = Math.max(0, (postulaciones?.totalVacantes ?? 0) - vacantesNuevas.length);

    return (
        <BellBadgeContext.Provider value={{ noLeidas: pendientes, badge, explicacion }}>
            <Popover open={abierto} onOpenChange={setAbierto}>
                {children}
                <PopoverContent
                    align="end"
                    sideOffset={8}
                    className="w-[360px] p-0 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800"
                >
                    <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100 dark:border-stone-800">
                        <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">Notificaciones</h3>
                        {noLeidas > 0 && (
                            <button
                                type="button"
                                onClick={handleMarcarTodas}
                                className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                            >
                                Marcar todas como leídas
                            </button>
                        )}
                    </div>
                    {(postulaciones?.total ?? 0) > 0 && (
                        <p className="px-4 py-2 text-[11px] text-stone-500 dark:text-stone-400 border-b border-stone-100 dark:border-stone-800">
                            Las postulaciones sin abrir se quitan al abrir cada expediente.
                        </p>
                    )}

                    <div className="max-h-[400px] overflow-y-auto">
                        {cargando ? (
                            <div className="py-8 flex items-center justify-center text-stone-400">
                                <Loader2 className="w-4 h-4 animate-spin" />
                            </div>
                        ) : recientes.length === 0 && vacantesNuevas.length === 0 ? (
                            <div className="py-10 px-4 text-center">
                                <Bell className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                                <p className="text-xs font-semibold text-stone-500">Sin notificaciones por ahora</p>
                                <p className="text-[11px] text-stone-400 mt-1">Te avisaremos aquí cuando haya algo nuevo.</p>
                            </div>
                        ) : (
                            <>
                            {vacantesNuevas.map(v => (
                                <button
                                    key={v.enlace}
                                    type="button"
                                    onClick={() => abrirVacante(v.enlace)}
                                    className="w-full flex items-start gap-3 px-4 py-3 text-left transition-colors border-b border-stone-100 dark:border-stone-800/60 bg-teal-50/40 dark:bg-teal-950/20 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                                >
                                    <div className="shrink-0 w-8 h-8 rounded-full bg-stone-100 dark:bg-stone-800 flex items-center justify-center">
                                        <Users className="w-4 h-4 text-teal-600" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">«{v.titulo}»</p>
                                        <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5">
                                            {textoPostulacionesSinAbrir(v.total)}
                                        </p>
                                    </div>
                                </button>
                            ))}
                            {vacantesDeMas > 0 && (
                                <button
                                    type="button"
                                    onClick={() => abrirVacante(rutaTodas)}
                                    className="w-full px-4 py-2 text-left text-[11px] font-semibold text-teal-700 dark:text-teal-400 border-b border-stone-100 dark:border-stone-800/60 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                                >
                                    {vacantesDeMas === 1 ? "y 1 vacante más con postulaciones sin abrir" : `y ${vacantesDeMas} vacantes más con postulaciones sin abrir`}
                                </button>
                            )}
                            {recientes.map(n => {
                                const noLeida = !n.leidaAt;
                                return (
                                    <button
                                        key={n.id}
                                        type="button"
                                        onClick={() => handleClickItem(n)}
                                        className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors border-b border-stone-100 dark:border-stone-800/60 last:border-0 ${
                                            noLeida
                                                ? "bg-teal-50/40 dark:bg-teal-950/20 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                                                : "hover:bg-stone-50 dark:hover:bg-stone-800/50"
                                        }`}
                                    >
                                        <div className="shrink-0 w-8 h-8 rounded-full bg-stone-100 dark:bg-stone-800 flex items-center justify-center overflow-hidden">
                                            {n.actor?.avatar ? (
                                                <img src={n.actor.avatar} alt={n.actor.nombre ?? ""} className="w-full h-full object-cover" />
                                            ) : (
                                                iconoPorTipo(n.tipo)
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-start gap-2">
                                                <p className="text-xs font-bold text-stone-900 dark:text-stone-100 flex-1 min-w-0">
                                                    {n.titulo}
                                                </p>
                                                {noLeida && (
                                                    <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0 mt-1.5" />
                                                )}
                                            </div>
                                            <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 line-clamp-2">
                                                {n.mensaje}
                                            </p>
                                            <p className="text-[10px] text-stone-400 mt-1">
                                                {formatearInstante(n.createdAt, "diaMesHora")}
                                            </p>
                                        </div>
                                    </button>
                                );
                            })}
                            </>
                        )}
                    </div>

                    <div className="border-t border-stone-100 dark:border-stone-800 p-2">
                        <Link
                            href={rutaTodas}
                            onClick={() => setAbierto(false)}
                            className="block text-center text-xs font-bold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 rounded-xl py-2"
                        >
                            Ver todas las notificaciones
                        </Link>
                    </div>
                </PopoverContent>
            </Popover>
        </BellBadgeContext.Provider>
    );
}

export function NotificacionesBellButton() {
    const { noLeidas, badge, explicacion } = use(BellBadgeContext);
    return (
        <PopoverTrigger asChild>
            <button
                type="button"
                aria-label="Notificaciones"
                title={explicacion}
                className="relative p-2 rounded-xl text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
                <Bell className="w-5 h-5" />
                {noLeidas > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-stone-900">
                        {badge}
                    </span>
                )}
            </button>
        </PopoverTrigger>
    );
}

export default function CampanaNotificaciones({ rutaTodas }: { rutaTodas?: string }) {
    return (
        <NotificacionesBellRoot rutaTodas={rutaTodas}>
            <NotificacionesBellButton />
        </NotificacionesBellRoot>
    );
}