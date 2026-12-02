"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useChatSSE } from "@/hooks/useChatSSE";
import {
    enviarMensajeAction,
    consultarMensajesDeltaAction,
    marcarLecturaConversacionAction,
    obtenerEstadoMensajeriaFlotanteAction
} from "@/actions/chat/mensajes";
import { responderInvitacionAction } from "@/actions/chat/solicitudes";
import { ModalCompartirDocumento } from "@/components/chat/ModalCompartirDocumento";
import {
    MessageSquare,
    Send,
    Paperclip,
    FileText,
    Download,
    Check,
    CheckCheck,
    Search,
    ChevronUp,
    ChevronDown,
    Minus,
    X,
    Maximize2,
    ExternalLink,
    Building2,
    Briefcase,
    Clock,
    Loader2,
    Sparkles
} from "lucide-react";
import { fechaEnChetumal, formatearInstante, hoyEnChetumal } from "@/lib/fechasChetumal";
import { AVISO_CUENTA_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";
import { contraparteDisponible, nombreDeContraparte, subtituloDeContraparte } from "@/components/chat/contraparte";

function formatearFechaCorta(fechaInput: string | Date | null | undefined) {
    if (!fechaInput) return "";
    const d = new Date(fechaInput);
    if (isNaN(d.getTime())) return "";
    // "Hoy" es el día de Chetumal, igual en el servidor y en el navegador (RN-GEN-04).
    if (fechaEnChetumal(d) === hoyEnChetumal()) return formatearInstante(d, "hora");
    return formatearInstante(d, "diaMes");
}

function reproducirSonidoNotificacion() {
    try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
    } catch {
        // Ignorar restricciones de autoplay del navegador
    }
}

interface FloatingMessagingDockProps {
    chatInicial?: {
        usuario?: any;
        perfilComunidad?: any;
        conversaciones?: any[];
        solicitudesRecibidas?: any[];
        solicitudesEnviadas?: any[];
    };
}

export function FloatingMessagingDock({ chatInicial }: FloatingMessagingDockProps) {
    const pathname = usePathname();

    // Estados principales hidratados con datos del servidor si están disponibles
    const [mounted, setMounted] = useState(false);
    const [inicializado, setInicializado] = useState(Boolean(chatInicial?.usuario));
    const [estaAbierto, setEstaAbierto] = useState(false);
    const [usuario, setUsuario] = useState<any>(chatInicial?.usuario || null);
    const [perfilComunidad, setPerfilComunidad] = useState<any>(chatInicial?.perfilComunidad || null);
    const [conversaciones, setConversaciones] = useState<any[]>(chatInicial?.conversaciones || []);
    const [solicitudesRecibidas, setSolicitudesRecibidas] = useState<any[]>(chatInicial?.solicitudesRecibidas || []);
    const [tabActiva, setTabActiva] = useState<"chats" | "solicitudes">("chats");
    const [filtroBusqueda, setFiltroBusqueda] = useState("");

    // Chat Activo flotante
    const [chatActivoId, setChatActivoId] = useState<number | null>(null);
    const [chatMinimizado, setChatMinimizado] = useState(false);
    const [mensajesChat, setMensajesChat] = useState<any[]>([]);
    const [cargandoMensajes, setCargandoMensajes] = useState(false);
    const [textoInput, setTextoInput] = useState("");
    const [enviando, setEnviando] = useState(false);
    const [modalCompartirOpen, setModalCompartirOpen] = useState(false);
    const [respondiendoSolicitudId, setRespondiendoSolicitudId] = useState<number | null>(null);
    const [nowTick, setNowTick] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => setNowTick((t) => t + 1), 10_000);
        return () => clearInterval(interval);
    }, []);
    void nowTick;

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const mensajesChatRef = useRef<any[]>(mensajesChat);
    const chatActivoIdRef = useRef<number | null>(chatActivoId);

    useEffect(() => {
        mensajesChatRef.current = mensajesChat;
    }, [mensajesChat]);

    useEffect(() => {
        chatActivoIdRef.current = chatActivoId;
    }, [chatActivoId]);

    // Sincronizar datos con el servidor
    const sincronizarDatos = useCallback(async () => {
        try {
            const data = await obtenerEstadoMensajeriaFlotanteAction();
            if (data) {
                setUsuario(data.usuario);
                setPerfilComunidad(data.perfilComunidad);
                setConversaciones(data.conversaciones);
                setSolicitudesRecibidas(data.solicitudesRecibidas);
            }
        } catch (err) {
            console.error("Error sincronizando mensajería flotante:", err);
        } finally {
            setInicializado(true);
        }
    }, []);

    // Montaje y canal SSE global en tiempo real
    useEffect(() => {
        setMounted(true);

        // Si no vino con datos iniciales del servidor, sincronizar de inmediato
        if (!chatInicial?.usuario) {
            sincronizarDatos();
        }

        // Suscribirse a SSE global (/api/chat/stream sin conversacionId) para eventos en tiempo real
        let es: EventSource | null = null;
        try {
            es = new EventSource("/api/chat/stream");

            es.addEventListener("mensaje", () => {
                sincronizarDatos();
                reproducirSonidoNotificacion();
            });

            es.addEventListener("solicitud", () => {
                sincronizarDatos();
                reproducirSonidoNotificacion();
            });

            es.addEventListener("solicitud_respondida", () => {
                sincronizarDatos();
            });

            es.addEventListener("conversacion", () => {
                sincronizarDatos();
                reproducirSonidoNotificacion();
            });

            es.onmessage = () => {
                sincronizarDatos();
            };
        } catch (err) {
            console.error("Error al conectar SSE global del chat:", err);
        }

        // Heartbeat de respaldo periódico (cada 20 segundos cuando la pestaña está visible).
        // Subido de 12s a 20s porque la caché de bandeja tiene TTL de 5-10s y el SSE da real-time
        // cuando funciona; este polling solo es red de seguridad.
        const intervalId = setInterval(() => {
            if (typeof document !== "undefined" && !document.hidden) {
                sincronizarDatos();
            }
        }, 20000);

        return () => {
            if (es) {
                es.close();
            }
            clearInterval(intervalId);
        };
    }, [chatInicial, sincronizarDatos]);

    // Escuchar eventos globales para abrir o alternar el dock
    useEffect(() => {
        const handleAbrir = (e: any) => {
            setEstaAbierto(true);
            if (e?.detail?.conversacionId) {
                abrirChat(e.detail.conversacionId);
            }
        };

        const handleToggle = () => {
            setEstaAbierto((prev) => !prev);
        };

        window.addEventListener("abrir-mensajeria-flotante", handleAbrir);
        window.addEventListener("toggle-mensajeria-flotante", handleToggle);

        return () => {
            window.removeEventListener("abrir-mensajeria-flotante", handleAbrir);
            window.removeEventListener("toggle-mensajeria-flotante", handleToggle);
        };
    }, []);

    // Fetch delta para el chat activo
    const fetchDelta = useCallback(async (convId: number) => {
        const ultSec = mensajesChatRef.current.length > 0
            ? Math.max(...mensajesChatRef.current.map((m: any) => m.secuencia))
            : 0;

        try {
            const deltaRes = await consultarMensajesDeltaAction({
                conversacionId: convId,
                desdeSecuencia: ultSec
            });

            if (!deltaRes.success) return;

            // Actualizar bandeja
            if (deltaRes.resumenBandeja) {
                let hayNuevo = false;
                setConversaciones((prev) =>
                    prev.map((c) => {
                        const resu = deltaRes.resumenBandeja.find((r: any) => r.conversacionId === c.id);
                        if (resu) {
                            if (c.id !== convId && (resu.sinLeerCount || 0) > (c.noLeidos || 0)) {
                                hayNuevo = true;
                            }
                            return {
                                ...c,
                                ultimaSecuencia: resu.ultimaSecuencia,
                                ultimoMensajeAt: resu.ultimoMensajeAt,
                                noLeidos: c.id === convId ? 0 : (resu.sinLeerCount || 0),
                                ultimoMensaje: resu.ultimoMensaje || c.ultimoMensaje
                            };
                        }
                        return c;
                    })
                );

                if (hayNuevo) {
                    reproducirSonidoNotificacion();
                }
            }

            // Actualizar estado en línea de participantes
            if (deltaRes.participantes) {
                setConversaciones((prev) =>
                    prev.map((c) => {
                        if (c.id !== convId) return c;
                        const contrapartePart = deltaRes.participantes.find((p: any) => p.perfilId === c.contraparte?.perfilId);
                        return {
                            ...c,
                            participantes: deltaRes.participantes,
                            contraparte: c.contraparte ? {
                                ...c.contraparte,
                                ultimaLecturaAt: contrapartePart?.ultimaLecturaAt ?? c.contraparte.ultimaLecturaAt
                            } : c.contraparte
                        };
                    })
                );
            }

            // Mensajes nuevos en el chat activo
            if (deltaRes.mensajes && deltaRes.mensajes.length > 0) {
                const actual = mensajesChatRef.current;
                const ids = new Set(actual.map((m: any) => m.id));
                const nuevos = deltaRes.mensajes.filter((m: any) => !ids.has(m.id));
                if (nuevos.length > 0) {
                    const combinado = [...actual, ...nuevos].sort((a: any, b: any) => a.secuencia - b.secuencia);
                    setMensajesChat(combinado);
                    const maxSec = Math.max(...combinado.map((m: any) => m.secuencia));
                    marcarLecturaConversacionAction({ conversacionId: convId, secuenciaLeida: maxSec }).catch(() => {});
                    reproducirSonidoNotificacion();
                }
            }
        } catch (err) {
            console.error("Error en delta chat:", err);
        }
    }, []);

    // Conexión SSE para la conversación específica abierta en ventana flotante
    useChatSSE({
        conversacionId: chatActivoId,
        onNuevoMensaje: () => {
            if (chatActivoIdRef.current) {
                fetchDelta(chatActivoIdRef.current);
            }
        },
        onReconectado: () => {
            if (chatActivoIdRef.current) {
                fetchDelta(chatActivoIdRef.current);
            }
        },
        enabled: Boolean(chatActivoId && !chatMinimizado)
    });

    // Auto-scroll al final del chat activo
    useEffect(() => {
        if (!chatMinimizado && chatActivoId) {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }
    }, [mensajesChat, chatMinimizado, chatActivoId]);

    // Abrir conversación
    const abrirChat = async (convId: number) => {
        setChatActivoId(convId);
        setChatMinimizado(false);
        setCargandoMensajes(true);

        // Limpiar contador no leídos en estado local
        setConversaciones((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, noLeidos: 0 } : c))
        );

        try {
            const res = await consultarMensajesDeltaAction({
                conversacionId: convId,
                desdeSecuencia: 0
            });

            if (res.success) {
                if (res.mensajes) {
                    setMensajesChat(res.mensajes);
                    const maxSec = res.mensajes.length > 0 ? Math.max(...res.mensajes.map((m: any) => m.secuencia)) : 0;
                    if (maxSec > 0) {
                        marcarLecturaConversacionAction({ conversacionId: convId, secuenciaLeida: maxSec }).catch(() => {});
                    }
                }
                if (res.participantes) {
                    setConversaciones((prev) =>
                        prev.map((c) => {
                            if (c.id !== convId) return c;
                            const contrapartePart = res.participantes.find((p: any) => p.perfilId === c.contraparte?.perfilId);
                            return {
                                ...c,
                                participantes: res.participantes,
                                contraparte: c.contraparte ? {
                                    ...c.contraparte,
                                    ultimaLecturaAt: contrapartePart?.ultimaLecturaAt ?? c.contraparte.ultimaLecturaAt
                                } : c.contraparte
                            };
                        })
                    );
                }
            }
        } catch (err) {
            console.error("Error al cargar mensajes:", err);
        } finally {
            setCargandoMensajes(false);
        }
    };

    // Enviar mensaje en chat activo
    const handleEnviarMensaje = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const texto = textoInput.trim();
        if (!texto || !chatActivoId || enviando) return;

        const convId = chatActivoId;
        const claveIdempotencia = `flotante_${convId}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

        const mensajeOptimista = {
            id: -Date.now(),
            cuerpo: texto,
            secuencia: (mensajesChat.length > 0 ? Math.max(...mensajesChat.map((m) => m.secuencia)) : 0) + 1,
            emisorPerfilId: perfilComunidad?.id,
            createdAt: new Date().toISOString(),
            emisorPerfil: {
                estudiante: usuario?.estudiante || null,
                empresa: usuario?.empresa || null
            },
            optimista: true
        };

        setMensajesChat((prev) => [...prev, mensajeOptimista]);
        setTextoInput("");
        setEnviando(true);

        try {
            const res = await enviarMensajeAction({
                conversacionId: convId,
                cuerpo: texto,
                claveIdempotencia
            });

            if (res.success && res.mensaje) {
                setMensajesChat((prev) =>
                    prev.map((m) => (m.id === mensajeOptimista.id ? res.mensaje : m))
                );

                setConversaciones((prev) =>
                    prev.map((c) =>
                        c.id === convId
                            ? {
                                  ...c,
                                  ultimoMensaje: {
                                      cuerpo: res.mensaje.cuerpo,
                                      secuencia: res.mensaje.secuencia,
                                      createdAt: res.mensaje.createdAt,
                                      esMio: true
                                  },
                                  ultimoMensajeAt: res.mensaje.createdAt
                              }
                            : c
                    )
                );
            }
        } catch (err) {
            console.error("Error al enviar mensaje:", err);
        } finally {
            setEnviando(false);
        }
    };

    // Responder a solicitud de contacto
    const handleResponderSolicitud = async (solicitudId: number, respuesta: "ACEPTAR" | "RECHAZAR") => {
        setRespondiendoSolicitudId(solicitudId);
        try {
            const res = await responderInvitacionAction({ solicitudId, respuesta });
            if (res.success) {
                setSolicitudesRecibidas((prev) => prev.filter((s) => s.id !== solicitudId));
                await sincronizarDatos();
                if (respuesta === "ACEPTAR" && res.conversacionId) {
                    abrirChat(res.conversacionId);
                }
            } else {
                alert(res.error || "No se pudo procesar la solicitud.");
            }
        } catch (err) {
            console.error("Error respondiendo solicitud:", err);
        } finally {
            setRespondiendoSolicitudId(null);
        }
    };

    if (!mounted || (!inicializado && !chatInicial?.usuario)) {
        return null;
    }

    if (pathname === "/mensajes" || pathname?.startsWith("/mensajes/")) {
        return null;
    }

    const totalSinLeer = conversaciones.reduce((acc, c) => acc + (c.noLeidos || 0), 0);
    const totalSolicitudes = solicitudesRecibidas.length;

    const conversacionActiva = conversaciones.find((c) => c.id === chatActivoId);
    const contraparteActiva = conversacionActiva?.contraparte;
    const contrapartePartActivo = conversacionActiva?.participantes?.find(
        (p: any) => p.perfilId === contraparteActiva?.perfilId
    );
    const contraparteUltimaLecturaAt = contrapartePartActivo?.ultimaLecturaAt || contraparteActiva?.ultimaLecturaAt;
    const estaEnLineaActivo = Boolean(
        contraparteUltimaLecturaAt &&
        (Date.now() - new Date(contraparteUltimaLecturaAt).getTime() < 60000)
    );
    // RN-GEN-05: con una cuenta que ya no se muestra queda el historial, sin poder responderle.
    const puedeResponder = contraparteDisponible(contraparteActiva);
    const nombreContraparte = nombreDeContraparte(contraparteActiva, "Chat");
    const avatarContraparte =
        contraparteActiva?.empresa?.logo_url || contraparteActiva?.estudiante?.foto_perfil_url;
    const subtituloContraparte = subtituloDeContraparte(contraparteActiva, conversacionActiva?.vacante?.titulo);

    // Filtrar conversaciones
    const conversacionesFiltradas = conversaciones.filter((c) => {
        if (!filtroBusqueda.trim()) return true;
        const query = filtroBusqueda.toLowerCase();
        const nombre = nombreDeContraparte(c.contraparte, "");
        const vacante = c.vacante?.titulo || "";
        const ultimo = c.ultimoMensaje?.cuerpo || "";
        return (
            nombre.toLowerCase().includes(query) ||
            vacante.toLowerCase().includes(query) ||
            ultimo.toLowerCase().includes(query)
        );
    });

    const fotoUsuario = usuario?.estudiante?.foto_perfil_url || usuario?.empresa?.logo_url;
    const inicialUsuario = usuario?.estudiante?.nombre?.charAt(0) || usuario?.empresa?.nombre_comercial?.charAt(0) || "U";

    return (
        <>
            {/* VENTANA FLOTANTE DE CHAT ACTIVO (Estilo LinkedIn a la izquierda del dock) */}
            {chatActivoId && conversacionActiva && (
                <div
                    className={`fixed bottom-0 z-50 bg-white rounded-t-2xl shadow-2xl border border-gray-200/90 flex flex-col overflow-hidden transition-all duration-200
                        ${chatMinimizado ? "h-12 w-72 right-4 sm:right-[390px]" : "h-[490px] max-h-[82vh] w-full max-w-[360px] sm:w-[360px] right-2 sm:right-[384px]"}
                    `}
                >
                    {/* Header Chat Activo */}
                    <div
                        onClick={() => setChatMinimizado(!chatMinimizado)}
                        className="px-3.5 py-2.5 bg-white border-b border-gray-100 flex items-center justify-between cursor-pointer hover:bg-slate-50/80 transition-colors select-none"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative w-8 h-8 rounded-full bg-teal-50 border border-teal-100 flex items-center justify-center shrink-0">
                                {avatarContraparte ? (
                                    <img src={avatarContraparte} alt={nombreContraparte} className="w-full h-full rounded-full object-cover" />
                                ) : (
                                    <span className="text-xs font-bold text-teal-700">{nombreContraparte.charAt(0)}</span>
                                )}
                                {estaEnLineaActivo && (
                                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full"></span>
                                )}
                            </div>
                            <div className="min-w-0 flex-1">
                                <h4 className="text-xs font-bold text-slate-800 truncate leading-snug">{nombreContraparte}</h4>
                                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 truncate leading-none mt-0.5">
                                    <span className="truncate">{subtituloContraparte}</span>
                                    {estaEnLineaActivo ? (
                                        <span className="inline-flex items-center gap-1 text-emerald-600 font-bold shrink-0">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                            En línea
                                        </span>
                                    ) : contraparteUltimaLecturaAt ? (
                                        <span suppressHydrationWarning className="inline-flex items-center gap-1 text-slate-400 shrink-0">
                                            <span>•</span>
                                            Visto {formatearInstante(contraparteUltimaLecturaAt, "hora")}
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 text-slate-400 shrink-0">
                                            <span>•</span>
                                            Desconectado
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Botones de acción del header */}
                        <div className="flex items-center gap-1 text-slate-400" onClick={(e) => e.stopPropagation()}>
                            <Link
                                href={`/mensajes?c=${chatActivoId}`}
                                title="Abrir en pantalla completa"
                                className="p-1 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                            >
                                <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                            <button
                                onClick={() => setChatMinimizado(!chatMinimizado)}
                                title={chatMinimizado ? "Expandir" : "Minimizar"}
                                className="p-1 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                            >
                                <Minus className="w-3.5 h-3.5" />
                            </button>
                            <button
                                onClick={() => {
                                    setChatActivoId(null);
                                    setChatMinimizado(false);
                                }}
                                title="Cerrar chat"
                                className="p-1 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>

                    {/* Contenido Chat Activo */}
                    {!chatMinimizado && (
                        <>
                            {/* Cuerpo de Mensajes */}
                            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/50 text-xs">
                                <div className="text-center py-4 border-b border-gray-100">
                                    <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-tr from-teal-50 to-emerald-100 border-2 border-white shadow-sm flex items-center justify-center mb-2">
                                        {avatarContraparte ? (
                                            <img src={avatarContraparte} alt={nombreContraparte} className="w-full h-full rounded-full object-cover" />
                                        ) : (
                                            <span className="text-lg font-bold text-teal-700">{nombreContraparte.charAt(0)}</span>
                                        )}
                                    </div>
                                    <h5 className="font-bold text-slate-800 text-sm">{nombreContraparte}</h5>
                                    <p className="text-[11px] text-slate-500 max-w-[240px] mx-auto mt-0.5">{subtituloContraparte}</p>
                                    <div className="inline-block mt-2 px-2.5 py-0.5 bg-slate-100 rounded-full text-[10px] text-slate-500 font-medium">
                                        Chat verificado por Bolsa de Trabajo UTCH
                                    </div>
                                </div>

                                {cargandoMensajes ? (
                                    <div className="flex items-center justify-center py-8 text-slate-400 gap-2">
                                        <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                                        <span>Cargando mensajes...</span>
                                    </div>
                                ) : mensajesChat.length === 0 ? (
                                    <div className="text-center py-8 px-4 text-slate-400 space-y-1">
                                        <MessageSquare className="w-8 h-8 text-slate-300 mx-auto stroke-[1.5]" />
                                        <p className="text-xs font-medium text-slate-600">Comienza la conversación</p>
                                        <p className="text-[11px]">Envía un saludo formal o presenta tus preguntas sobre la vacante.</p>
                                    </div>
                                ) : (
                                    mensajesChat.map((msg, idx) => {
                                        const esMio = msg.emisorPerfilId === perfilComunidad?.id;
                                        return (
                                            <div key={msg.id || idx} className={`flex flex-col ${esMio ? "items-end" : "items-start"}`}>
                                                <div
                                                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[12px] leading-relaxed shadow-2xs ${
                                                        esMio
                                                            ? "bg-teal-700 text-white rounded-br-xs"
                                                            : "bg-white text-slate-800 border border-gray-200/80 rounded-bl-xs"
                                                    }`}
                                                >
                                                    <p className="whitespace-pre-wrap break-words">{msg.cuerpo}</p>

                                                    {msg.documentoPermiso && (
                                                        <div className={`mt-2 p-2 rounded-lg flex items-center justify-between gap-2 ${esMio ? "bg-teal-800/60 text-white" : "bg-teal-50/80 border border-teal-100 text-teal-900"}`}>
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <FileText className="w-4 h-4 shrink-0 text-teal-400" />
                                                                <span className="text-[11px] font-medium truncate">{msg.documentoPermiso.documento?.titulo || "Documento adjunto"}</span>
                                                            </div>
                                                            {msg.documentoPermiso.estatus === "ACTIVO" && (
                                                                <a
                                                                    href={`/api/chat/documentos/${msg.documentoPermiso.id}/descargar`}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="p-1 hover:bg-black/10 rounded transition-colors"
                                                                    title="Descargar documento"
                                                                >
                                                                    <Download className="w-3.5 h-3.5" />
                                                                </a>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-1 mt-1 px-1 text-[9px] text-slate-400">
                                                    <span>{formatearFechaCorta(msg.createdAt)}</span>
                                                    {esMio && (
                                                        msg.optimista ? (
                                                            <Clock className="w-2.5 h-2.5 text-slate-300" />
                                                        ) : (
                                                            <CheckCheck className="w-3 h-3 text-teal-600" />
                                                        )
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                                <div ref={messagesEndRef} />
                            </div>

                            {/* Footer Input */}
                            <form onSubmit={handleEnviarMensaje} className="p-2.5 bg-white border-t border-gray-100 flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setModalCompartirOpen(true)}
                                    disabled={!puedeResponder}
                                    title="Adjuntar documento o CV"
                                    className="p-2 text-slate-400 hover:text-teal-700 hover:bg-teal-50 rounded-xl transition-colors shrink-0 disabled:opacity-40 disabled:pointer-events-none"
                                >
                                    <Paperclip className="w-4 h-4" />
                                </button>

                                <input
                                    type="text"
                                    value={textoInput}
                                    onChange={(e) => setTextoInput(e.target.value)}
                                    disabled={!puedeResponder}
                                    placeholder={puedeResponder ? "Escribe un mensaje..." : AVISO_CUENTA_NO_DISPONIBLE}
                                    className="flex-1 bg-slate-100 hover:bg-slate-100/80 focus:bg-white text-slate-800 text-xs px-3 py-2 rounded-xl border border-transparent focus:border-teal-400 focus:outline-hidden transition-all disabled:cursor-not-allowed"
                                />

                                <button
                                    type="submit"
                                    disabled={!puedeResponder || !textoInput.trim() || enviando}
                                    title="Enviar mensaje"
                                    className={`p-2 rounded-xl shrink-0 transition-all ${
                                        textoInput.trim() && !enviando
                                            ? "bg-teal-700 hover:bg-teal-800 text-white shadow-xs"
                                            : "bg-slate-100 text-slate-300 cursor-not-allowed"
                                    }`}
                                >
                                    {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                                </button>
                            </form>
                        </>
                    )}
                </div>
            )}

            {/* DOCK PRINCIPAL DE MENSAJERÍA (Abajo a la derecha) */}
            <div
                className={`fixed bottom-0 right-4 sm:right-6 z-40 bg-white rounded-t-2xl shadow-2xl border border-gray-200/90 flex flex-col overflow-hidden transition-all duration-200
                    ${estaAbierto ? "h-[500px] max-h-[82vh] w-80 sm:w-88" : "h-12 w-64 sm:w-72 cursor-pointer hover:bg-slate-50/80"}
                `}
            >
                {/* Header del Dock */}
                <div
                    onClick={() => setEstaAbierto(!estaAbierto)}
                    className="h-12 px-3.5 flex items-center justify-between border-b border-gray-100 select-none bg-white"
                >
                    <div className="flex items-center gap-2.5">
                        <div className="relative w-7 h-7 rounded-full bg-teal-50 border border-teal-100 flex items-center justify-center shrink-0">
                            {fotoUsuario ? (
                                <img src={fotoUsuario} alt="Foto usuario" className="w-full h-full rounded-full object-cover" />
                            ) : (
                                <span className="text-xs font-bold text-teal-700">{inicialUsuario}</span>
                            )}
                        </div>
                        <span className="font-bold text-slate-800 text-xs tracking-tight">Mensajes</span>
                        {(totalSinLeer > 0 || totalSolicitudes > 0) && (
                            <span className="px-1.5 py-0.2 bg-emerald-600 text-white font-extrabold text-[10px] rounded-full shadow-2xs">
                                {totalSinLeer + totalSolicitudes}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-1 text-slate-400" onClick={(e) => e.stopPropagation()}>
                        {estaAbierto && (
                            <>
                                <Link
                                    href="/mensajes"
                                    title="Abrir bandeja completa"
                                    className="p-1 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                                >
                                    <Maximize2 className="w-3.5 h-3.5" />
                                </Link>
                                <button
                                    onClick={() => sincronizarDatos()}
                                    title="Actualizar mensajes"
                                    className="p-1 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                                >
                                    <Sparkles className="w-3.5 h-3.5" />
                                </button>
                            </>
                        )}
                        <button
                            onClick={() => setEstaAbierto(!estaAbierto)}
                            title={estaAbierto ? "Minimizar" : "Expandir"}
                            className="p-1 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                        >
                            {estaAbierto ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                        </button>
                    </div>
                </div>

                {/* Contenido Expandido del Dock */}
                {estaAbierto && (
                    <div className="flex-1 flex flex-col min-h-0 bg-white">
                        {/* Buscador de mensajes */}
                        <div className="p-2.5 border-b border-gray-100">
                            <div className="relative flex items-center">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                                <input
                                    type="text"
                                    value={filtroBusqueda}
                                    onChange={(e) => setFiltroBusqueda(e.target.value)}
                                    placeholder="Buscar mensajes o solicitudes..."
                                    className="w-full bg-slate-100 hover:bg-slate-100/80 focus:bg-white text-slate-800 text-xs pl-8 pr-7 py-1.5 rounded-lg border border-transparent focus:border-teal-400 focus:outline-hidden transition-all placeholder:text-slate-400"
                                />
                                {filtroBusqueda && (
                                    <button
                                        onClick={() => setFiltroBusqueda("")}
                                        className="absolute right-2 text-slate-400 hover:text-slate-600"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Pestañas: Prioritarios (Chats) / Solicitudes */}
                        <div className="flex border-b border-gray-100 text-xs font-semibold px-2 bg-slate-50/50">
                            <button
                                onClick={() => setTabActiva("chats")}
                                className={`flex-1 py-2 text-center transition-colors relative ${
                                    tabActiva === "chats" ? "text-teal-800" : "text-slate-500 hover:text-slate-800"
                                }`}
                            >
                                Prioritarios
                                {totalSinLeer > 0 && (
                                    <span className="ml-1.5 px-1.5 py-0.2 bg-teal-100 text-teal-800 text-[10px] rounded-full">
                                        {totalSinLeer}
                                    </span>
                                )}
                                {tabActiva === "chats" && (
                                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-teal-700"></div>
                                )}
                            </button>

                            <button
                                onClick={() => setTabActiva("solicitudes")}
                                className={`flex-1 py-2 text-center transition-colors relative ${
                                    tabActiva === "solicitudes" ? "text-teal-800" : "text-slate-500 hover:text-slate-800"
                                }`}
                            >
                                Solicitudes
                                {totalSolicitudes > 0 && (
                                    <span className="ml-1.5 px-1.5 py-0.2 bg-amber-500 text-white font-extrabold text-[10px] rounded-full">
                                        {totalSolicitudes}
                                    </span>
                                )}
                                {tabActiva === "solicitudes" && (
                                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-teal-700"></div>
                                )}
                            </button>
                        </div>

                        {/* Lista según pestaña */}
                        <div className="flex-1 overflow-y-auto divide-y divide-gray-50 no-scrollbar">
                            {tabActiva === "chats" ? (
                                conversacionesFiltradas.length === 0 ? (
                                    <div className="p-8 text-center text-slate-400 space-y-2">
                                        <MessageSquare className="w-8 h-8 text-slate-300 mx-auto stroke-[1.5]" />
                                        <p className="text-xs font-medium text-slate-600">Sin mensajes aún</p>
                                        <p className="text-[11px]">
                                            {filtroBusqueda ? "No se encontraron coincidencias." : "Las conversaciones activas con empresas aparecerán aquí."}
                                        </p>
                                    </div>
                                ) : (
                                    conversacionesFiltradas.map((conv) => {
                                        const contra = conv.contraparte;
                                        const nombre = nombreDeContraparte(contra, "Chat");
                                        const avatar = contra?.empresa?.logo_url || contra?.estudiante?.foto_perfil_url;
                                        const ultimoMsg = conv.ultimoMensaje;
                                        const esActivo = chatActivoId === conv.id;
                                        const contraPart = conv.participantes?.find((p: any) => p.perfilId === contra?.perfilId);
                                        const ultLectura = contraPart?.ultimaLecturaAt || contra?.ultimaLecturaAt;
                                        const estaEnLineaItem = Boolean(
                                            ultLectura &&
                                            (Date.now() - new Date(ultLectura).getTime() < 60000)
                                        );

                                        return (
                                            <div
                                                key={conv.id}
                                                onClick={() => abrirChat(conv.id)}
                                                className={`p-3 flex items-start gap-3 cursor-pointer transition-colors ${
                                                    esActivo ? "bg-teal-50/70" : "hover:bg-slate-50"
                                                }`}
                                            >
                                                <div className="relative w-9 h-9 rounded-full bg-teal-50 border border-teal-100 flex items-center justify-center shrink-0">
                                                    {avatar ? (
                                                        <img src={avatar} alt={nombre} className="w-full h-full rounded-full object-cover" />
                                                    ) : (
                                                        <span className="text-xs font-bold text-teal-700">{nombre.charAt(0)}</span>
                                                    )}
                                                    {estaEnLineaItem && (
                                                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full"></span>
                                                    )}
                                                </div>

                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center justify-between gap-1">
                                                        <h5 className={`text-xs truncate ${conv.noLeidos > 0 ? "font-bold text-slate-900" : "font-semibold text-slate-700"}`}>
                                                            {nombre}
                                                        </h5>
                                                        <span className="text-[10px] text-slate-400 shrink-0">
                                                            {formatearFechaCorta(conv.ultimoMensajeAt)}
                                                        </span>
                                                    </div>

                                                    <p className={`text-[11px] truncate mt-0.5 ${conv.noLeidos > 0 ? "font-semibold text-slate-900" : "text-slate-500"}`}>
                                                        {ultimoMsg ? (
                                                            <>
                                                                {ultimoMsg.esMio && <span className="text-teal-600">Tú: </span>}
                                                                {ultimoMsg.cuerpo}
                                                            </>
                                                        ) : (
                                                            <span className="italic text-slate-400">Conversación iniciada</span>
                                                        )}
                                                    </p>

                                                    {conv.vacante?.titulo && (
                                                        <span className="inline-block text-[9px] text-teal-700/80 bg-teal-50 px-1.5 py-0.2 rounded mt-1 truncate max-w-full">
                                                            {conv.vacante.titulo}
                                                        </span>
                                                    )}
                                                </div>

                                                {conv.noLeidos > 0 && (
                                                    <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0 mt-2"></span>
                                                )}
                                            </div>
                                        );
                                    })
                                )
                            ) : (
                                solicitudesRecibidas.length === 0 ? (
                                    <div className="p-8 text-center text-slate-400 space-y-2">
                                        <Briefcase className="w-8 h-8 text-slate-300 mx-auto stroke-[1.5]" />
                                        <p className="text-xs font-medium text-slate-600">Sin solicitudes pendientes</p>
                                        <p className="text-[11px]">Cuando una empresa quiera contactarte para una vacante, aparecerá aquí.</p>
                                    </div>
                                ) : (
                                    solicitudesRecibidas.map((sol) => {
                                        const empresa = sol.emisorPerfil?.empresa;
                                        const nombreEmpresa = empresa?.nombre_comercial || "Empresa";
                                        const logoEmpresa = empresa?.logo_url;
                                        const vacanteTitulo = sol.vacante?.titulo;

                                        return (
                                            <div key={sol.id} className="p-3.5 space-y-2.5 bg-white border-b border-gray-100 hover:bg-slate-50/50 transition-colors">
                                                <div className="flex items-start gap-2.5">
                                                    <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center font-bold text-xs shrink-0 border border-violet-200/60 overflow-hidden shadow-2xs">
                                                        {logoEmpresa ? (
                                                            <img
                                                                src={logoEmpresa}
                                                                alt={nombreEmpresa}
                                                                className="w-full h-full object-cover"
                                                                onError={(e) => {
                                                                    e.currentTarget.style.display = 'none';
                                                                }}
                                                            />
                                                        ) : (
                                                            <Building2 className="w-4 h-4 text-violet-700" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <h5 className="text-xs font-bold text-slate-900 truncate leading-snug">{nombreEmpresa}</h5>
                                                        {vacanteTitulo && (
                                                            <p className="text-[10px] text-violet-700 font-semibold truncate leading-none mt-0.5">{vacanteTitulo}</p>
                                                        )}
                                                    </div>
                                                </div>

                                                <p className="text-xs text-slate-700 bg-slate-50/90 p-2.5 rounded-xl border border-slate-200/60 leading-relaxed italic">
                                                    "{sol.mensaje}"
                                                </p>

                                                <div className="flex items-center justify-between pt-0.5">
                                                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                                        <Clock className="w-3 h-3" />
                                                        Expira: {formatearFechaCorta(sol.expiraAt)}
                                                    </span>

                                                    <div className="flex items-center gap-1.5">
                                                        <button
                                                            onClick={() => handleResponderSolicitud(sol.id, "RECHAZAR")}
                                                            disabled={respondiendoSolicitudId === sol.id}
                                                            className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                                                        >
                                                            Rechazar
                                                        </button>
                                                        <button
                                                            onClick={() => handleResponderSolicitud(sol.id, "ACEPTAR")}
                                                            disabled={respondiendoSolicitudId === sol.id}
                                                            className="px-3 py-1 text-[11px] font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-2xs transition-colors flex items-center gap-1"
                                                        >
                                                            {respondiendoSolicitudId === sol.id ? (
                                                                <Loader2 className="w-3 h-3 animate-spin" />
                                                            ) : (
                                                                <Check className="w-3 h-3" />
                                                            )}
                                                            Aceptar y Chatear
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })
                                )
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Modal para compartir documentos si se abre */}
            {chatActivoId && (
                <ModalCompartirDocumento
                    isOpen={modalCompartirOpen}
                    onClose={() => setModalCompartirOpen(false)}
                    conversacionId={chatActivoId}
                    onDocumentoCompartido={() => {
                        setModalCompartirOpen(false);
                        fetchDelta(chatActivoId);
                    }}
                />
            )}
        </>
    );
}
