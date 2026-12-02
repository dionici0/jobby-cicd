"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useChatSSE } from "@/hooks/useChatSSE";
import {
    enviarMensajeAction,
    consultarMensajesDeltaAction,
    marcarLecturaConversacionAction
} from "@/actions/chat/mensajes";
import { responderInvitacionAction, cancelarInvitacionAction } from "@/actions/chat/solicitudes";
import { revocarPermisoDocumentoAction } from "@/actions/chat/documentos";
import { ModalCompartirDocumento } from "@/components/chat/ModalCompartirDocumento";
import {
    MessageSquare,
    Send,
    Paperclip,
    FileText,
    Download,
    ShieldX,
    Check,
    CheckCheck,
    Clock,
    AlertCircle,
    User,
    Users,
    Building2,
    Briefcase,
    Inbox,
    MailCheck,
    X,
    Loader2
} from "lucide-react";
import { formatearInstante } from "@/lib/fechasChetumal";
import { AVISO_CUENTA_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";
import { contraparteDisponible, nombreDeContraparte } from "@/components/chat/contraparte";

function formatearFechaCorta(fechaInput: string | Date) {
    if (!fechaInput) return "";
    return formatearInstante(fechaInput, "diaMes");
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
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
    } catch {
        // Silent catch for browser autoplay restrictions
    }
}

function mostrarNotificacionNavegador(nombreEmisor?: string, mensajeTexto?: string) {
    if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "granted") {
            new Notification(nombreEmisor ? `Mensaje de ${nombreEmisor}` : "Nuevo mensaje en Joby", {
                body: mensajeTexto || "Has recibido un nuevo mensaje en Joby.",
                icon: "/favicon.ico"
            });
        } else if (Notification.permission !== "denied") {
            Notification.requestPermission().catch(() => {});
        }
    }
}

interface BandejaMensajesClientProps {
    usuario: any;
    perfilComunidad: any;
    conversacionesIniciales: any[];
    solicitudesRecibidasIniciales: any[];
    solicitudesEnviadasIniciales: any[];
    conversacionSeleccionadaId?: number;
}

export function BandejaMensajesClient({
    usuario,
    perfilComunidad,
    conversacionesIniciales,
    solicitudesRecibidasIniciales,
    solicitudesEnviadasIniciales,
    conversacionSeleccionadaId
}: BandejaMensajesClientProps) {
    const [conversaciones, setConversaciones] = useState<any[]>(conversacionesIniciales);
    const [solicitudesRecibidas, setSolicitudesRecibidas] = useState<any[]>(solicitudesRecibidasIniciales);
    const [solicitudesEnviadas, setSolicitudesEnviadas] = useState<any[]>(solicitudesEnviadasIniciales);
    const [tabActiva, setTabActiva] = useState<"chats" | "solicitudes">("chats");

    const [conversacionActivaId, setConversacionActivaId] = useState<number | null>(
        conversacionSeleccionadaId || (conversacionesIniciales.length > 0 ? conversacionesIniciales[0].id : null)
    );

    const [mensajes, setMensajes] = useState<any[]>([]);
    const [cargandoMensajes, setCargandoMensajes] = useState(false);
    const [textoMensaje, setTextoMensaje] = useState("");
    const [enviando, setEnviando] = useState(false);
    const [errorChat, setErrorChat] = useState<string | null>(null);
    const [modalCompartirOpen, setModalCompartirOpen] = useState(false);
    const [revocandoPermisoId, setRevocandoPermisoId] = useState<number | null>(null);

    // Tick periódico para reevaluar el indicador "En línea" sin depender de tráfico
    // SSE o de cambios de estado. Sin esto, el componente solo se re-renderiza cuando
    // llega un mensaje nuevo o el usuario escribe, y el dot verde queda congelado.
    const [nowTick, setNowTick] = useState(0);
    useEffect(() => {
        const interval = setInterval(() => setNowTick(t => t + 1), 10_000);
        return () => clearInterval(interval);
    }, []);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const fetchTimerRef = useRef<NodeJS.Timeout | null>(null); // Solo para catch-up puntual, no polling
    const mensajesRef = useRef<any[]>(mensajes);
    const conversacionActivaIdRef = useRef<number | null>(null);

    // Titulo dinamico del documento con mensajes sin leer
    const totalSinLeerGlobal = conversaciones.reduce((acc, c) => (c.id !== conversacionActivaId ? acc + (c.sinLeerCount || 0) : acc), 0);
    useEffect(() => {
        if (typeof document !== "undefined") {
            if (totalSinLeerGlobal > 0) {
                document.title = `(${totalSinLeerGlobal}) Mensajes - Joby`;
            } else {
                document.title = "Mensajes - Joby";
            }
        }
    }, [totalSinLeerGlobal, conversacionActivaId]);

    useEffect(() => {
        mensajesRef.current = mensajes;
    }, [mensajes]);

    const conversacionActiva = conversaciones.find(c => c.id === conversacionActivaId) || null;
    const esEstudiante = !!usuario?.estudiante;
    // RN-GEN-05: con una cuenta que ya no se muestra queda el historial, sin poder responderle.
    const puedeResponder = contraparteDisponible(conversacionActiva?.contraparte);

    const contraparteParticipante = conversacionActiva?.participantes?.find(
        (p: any) => p.perfilId !== perfilComunidad?.id
    );
    const contraparteLecturaSecuencia = contraparteParticipante?.ultimaLecturaSecuencia || 0;
    const contraparteUltimaLecturaAt = contraparteParticipante?.ultimaLecturaAt || conversacionActiva?.contraparte?.ultimaLecturaAt;

    // Estado en línea: si la contraparte tuvo actividad en los últimos 60 segundos (60,000 ms)
    // nowTick fuerza la re-evaluación periódica para que el dot verde no quede
    // congelado cuando no hay tráfico (sin mensajes ni escritura).
    const estaEnLinea = Boolean(
        contraparteUltimaLecturaAt &&
        (Date.now() - new Date(contraparteUltimaLecturaAt).getTime() < 60000)
    );
    void nowTick;

    /**
     * Fetch delta: obtiene mensajes nuevos desde la última secuencia conocida.
     * Se llama SOLO cuando el servidor notifica (SSE push) o al reconectar.
     * No hay polling — cero peticiones vacías.
     */
    const fetchDelta = useCallback(async (convId: number) => {
        const ultSec = mensajesRef.current.length > 0
            ? Math.max(...mensajesRef.current.map((m: any) => m.secuencia))
            : 0;

        try {
            const deltaRes = await consultarMensajesDeltaAction({
                conversacionId: convId,
                desdeSecuencia: ultSec
            });

            if (!deltaRes.success) return;

            // Actualizar resumen de la bandeja lateral
            if (deltaRes.resumenBandeja) {
                let hayMensajeNuevoEnOtroChat = false;
                setConversaciones(prev => {
                    const actualizadas = prev.map(c => {
                        const resu = deltaRes.resumenBandeja.find((r: any) => r.conversacionId === c.id);
                        if (resu) {
                            if (c.id !== convId && (resu.sinLeerCount || 0) > (c.sinLeerCount || 0)) {
                                hayMensajeNuevoEnOtroChat = true;
                            }
                            return {
                                ...c,
                                ultimaSecuencia: resu.ultimaSecuencia,
                                ultimoMensajeAt: resu.ultimoMensajeAt,
                                sinLeerCount: c.id === convId ? 0 : (resu.sinLeerCount || 0),
                                ultimoMensaje: resu.ultimoMensaje || c.ultimoMensaje
                            };
                        }
                        return c;
                    });
                    if (hayMensajeNuevoEnOtroChat) {
                        reproducirSonidoNotificacion();
                        mostrarNotificacionNavegador();
                    }
                    return actualizadas;
                });
            }

            // Actualizar estado en línea de participantes
            if (deltaRes.participantes) {
                setConversaciones(prev => prev.map(c => {
                    if (c.id !== convId) return c;
                    return {
                        ...c,
                        participantes: deltaRes.participantes.map((part: any) => {
                            const pExist = c.participantes?.find((p: any) => p.perfilId === part.perfilId);
                            return { ...pExist, ...part };
                        })
                    };
                }));
            }

            // Agregar mensajes nuevos sin duplicar
            if (deltaRes.mensajes && deltaRes.mensajes.length > 0) {
                const actual = mensajesRef.current;
                const ids = new Set(actual.map((m: any) => m.id));
                const nuevos = deltaRes.mensajes.filter((m: any) => !ids.has(m.id));
                if (nuevos.length > 0) {
                    const combinado = [...actual, ...nuevos].sort((a: any, b: any) => a.secuencia - b.secuencia);
                    setMensajes(combinado);
                    const maxSec = Math.max(...combinado.map((m: any) => m.secuencia));
                    marcarLecturaConversacionAction({ conversacionId: convId, secuenciaLeida: maxSec }).catch(() => {});
                }
            }
        } catch {
            // Ignorar errores de red — el SSE intentará reconectar y hará catch-up
        }
    }, []);

    // === SSE: el único mecanismo de actualización en tiempo real ===
    // onNuevoMensaje: el servidor hizo push → fetch delta inmediato
    const handleSSEMensaje = useCallback((_secuencia: number) => {
        const convId = conversacionActivaIdRef.current;
        if (convId) fetchDelta(convId);
    }, [fetchDelta]);

    // onReconectado: el SSE se reconectó tras una caída → fetch catch-up para mensajes perdidos
    const handleSSEReconectado = useCallback(() => {
        const convId = conversacionActivaIdRef.current;
        if (!convId) return;
        // Pequeño delay para que el servidor esté listo
        if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
        fetchTimerRef.current = setTimeout(() => fetchDelta(convId), 400);
    }, [fetchDelta]);

    useChatSSE({
        conversacionId: conversacionActivaId,
        onNuevoMensaje: handleSSEMensaje,
        onReconectado: handleSSEReconectado,
    });

    // Cargar mensajes al abrir/cambiar conversación (fetch único, CERO polling)
    useEffect(() => {
        if (!conversacionActivaId) {
            setMensajes([]);
            return;
        }

        let isSubscribed = true;
        conversacionActivaIdRef.current = conversacionActivaId;
        setCargandoMensajes(true);
        setErrorChat(null);

        async function cargarInicial() {
            try {
                const res = await consultarMensajesDeltaAction({
                    conversacionId: conversacionActivaId!,
                    desdeSecuencia: 0 // Carga completa al abrir la conversación
                });

                if (!isSubscribed) return;

                if (res.success) {
                    if (res.mensajes) setMensajes(res.mensajes);

                    if (res.participantes) {
                        setConversaciones(prev => prev.map(c => {
                            if (c.id !== conversacionActivaId) return c;
                            return {
                                ...c,
                                participantes: res.participantes.map((part: any) => {
                                    const pExist = c.participantes?.find((p: any) => p.perfilId === part.perfilId);
                                    return { ...pExist, ...part };
                                })
                            };
                        }));
                    }

                    if (res.mensajes && res.mensajes.length > 0) {
                        const maxSec = Math.max(...res.mensajes.map((m: any) => m.secuencia));
                        marcarLecturaConversacionAction({
                            conversacionId: conversacionActivaId!,
                            secuenciaLeida: maxSec
                        }).catch(() => {});
                    }
                }
            } catch {
                if (isSubscribed) setErrorChat("Error al cargar mensajes.");
            } finally {
                if (isSubscribed) setCargandoMensajes(false);
            }
        }

        cargarInicial();

        return () => {
            isSubscribed = false;
            if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
        };
    }, [conversacionActivaId]);

    // Auto-scroll al final del chat
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [mensajes]);

    async function handleEnviarMensaje(e?: React.FormEvent) {
        if (e) e.preventDefault();
        const limpio = textoMensaje.trim();
        if (!limpio || !conversacionActivaId || enviando) return;

        setEnviando(true);
        setErrorChat(null);

        // Clave de idempotencia única cliente
        const claveIdempotencia = `cli-${conversacionActivaId}-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

        try {
            const res = await enviarMensajeAction({
                conversacionId: conversacionActivaId,
                cuerpo: limpio,
                claveIdempotencia
            });

            if (res.success && res.mensaje) {
                setTextoMensaje("");
                setMensajes(prev => {
                    if (prev.some(m => m.id === res.mensaje.id)) return prev;
                    return [...prev, res.mensaje].sort((a, b) => a.secuencia - b.secuencia);
                });

                // Actualizar último mensaje en la lista izquierda
                setConversaciones(prev =>
                    prev.map(c => {
                        if (c.id === conversacionActivaId) {
                            return {
                                ...c,
                                ultimaSecuencia: res.mensaje.secuencia,
                                ultimoMensajeAt: res.mensaje.createdAt,
                                ultimoMensaje: {
                                    cuerpo: res.mensaje.cuerpo,
                                    secuencia: res.mensaje.secuencia,
                                    createdAt: res.mensaje.createdAt,
                                    esMio: true
                                }
                            };
                        }
                        return c;
                    })
                );
            } else {
                setErrorChat(res.error || "No se pudo enviar el mensaje.");
            }
        } catch (err) {
            setErrorChat("Error de conexión al enviar el mensaje.");
        } finally {
            setEnviando(false);
        }
    }

    async function handleResponderSolicitud(solicitudId: number, respuesta: "ACEPTAR" | "RECHAZAR") {
        try {
            const res = await responderInvitacionAction({ solicitudId, respuesta });
            if (res.success) {
                // Remover de recibidas
                setSolicitudesRecibidas(prev => prev.filter(s => s.id !== solicitudId));

                if (respuesta === "ACEPTAR" && res.conversacionId) {
                    // Cambiar a la pestaña de chats y seleccionar la nueva conversación
                    setTabActiva("chats");
                    setConversacionActivaId(res.conversacionId);
                    window.location.reload(); // Recargar para traer todas las relaciones completas
                }
            } else {
                alert(res.error || "Error al responder invitación.");
            }
        } catch (err) {
            alert("Error al procesar la respuesta.");
        }
    }

    async function handleCancelarSolicitud(solicitudId: number) {
        try {
            const res = await cancelarInvitacionAction({ solicitudId });
            if (res.success) {
                setSolicitudesEnviadas(prev => prev.filter(s => s.id !== solicitudId));
            } else {
                alert(res.error || "No se pudo cancelar la invitación.");
            }
        } catch (err) {
            alert("Error al cancelar la invitación.");
        }
    }

    async function handleRevocarPermiso(permisoId: number) {
        if (!confirm("¿Deseas revocar el acceso a este documento? La empresa ya no podrá descargarlo ni verlo.")) {
            return;
        }

        setRevocandoPermisoId(permisoId);
        try {
            const res = await revocarPermisoDocumentoAction({ permisoId });
            if (res.success) {
                setMensajes(prev =>
                    prev.map(m => {
                        if (m.documentoPermiso && m.documentoPermiso.id === permisoId) {
                            return {
                                ...m,
                                documentoPermiso: {
                                    ...m.documentoPermiso,
                                    estatus: "REVOCADO"
                                }
                            };
                        }
                        return m;
                    })
                );
            } else {
                alert(res.error || "No se pudo revocar el documento.");
            }
        } catch (err) {
            alert("Error al revocar el documento.");
        } finally {
            setRevocandoPermisoId(null);
        }
    }

    const totalPendientes = solicitudesRecibidas.length;

    return (
        <div className="flex h-[calc(100vh-5rem)] bg-white rounded-3xl border border-gray-200/80 shadow-sm overflow-hidden">
            
            {/* Panel Izquierdo: Lista de Chats y Solicitudes */}
            <div className="w-full md:w-80 lg:w-96 border-r border-gray-100 flex flex-col bg-gray-50/50 shrink-0">
                
                {/* Header Selector de Tabs */}
                <div className="p-4 border-b border-gray-100 bg-white">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-lg font-black text-gray-900 tracking-tight flex items-center gap-2">
                            <MessageSquare className="w-5 h-5 text-teal-600" />
                            Mensajes
                        </h2>
                        {totalPendientes > 0 && (
                            <span className="px-2.5 py-0.5 text-xs font-bold bg-amber-100 text-amber-800 rounded-full animate-pulse">
                                {totalPendientes} solicitud{totalPendientes > 1 ? "es" : ""}
                            </span>
                        )}
                    </div>

                    <div className="flex rounded-xl bg-gray-100 p-1">
                        <button
                            onClick={() => setTabActiva("chats")}
                            className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                                tabActiva === "chats"
                                    ? "bg-white text-gray-900 shadow-sm"
                                    : "text-gray-500 hover:text-gray-900"
                            }`}
                        >
                            Conversaciones ({conversaciones.length})
                        </button>
                        <button
                            onClick={() => setTabActiva("solicitudes")}
                            className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all relative ${
                                tabActiva === "solicitudes"
                                    ? "bg-white text-gray-900 shadow-sm"
                                    : "text-gray-500 hover:text-gray-900"
                            }`}
                        >
                            Invitaciones
                            {totalPendientes > 0 && (
                                <span className="ml-1.5 px-1.5 py-0.2 bg-amber-500 text-white rounded-full text-[10px]">
                                    {totalPendientes}
                                </span>
                            )}
                        </button>
                    </div>
                </div>

                {/* Contenido de la lista */}
                <div className="flex-1 overflow-y-auto">
                    {tabActiva === "chats" ? (
                        conversaciones.length === 0 ? (
                            <div className="p-8 text-center text-gray-400 flex flex-col items-center justify-center h-full">
                                <Inbox className="w-12 h-12 text-gray-300 mb-3" />
                                <h4 className="text-sm font-bold text-gray-700 mb-1">Sin conversaciones activas</h4>
                                <p className="text-xs text-gray-400 max-w-[200px]">
                                    Las conversaciones se inician cuando una empresa envía una invitación y el estudiante la acepta.
                                </p>
                            </div>
                        ) : (
                            <div className="divide-y divide-gray-100">
                                {conversaciones.map(conv => {
                                    const activa = conv.id === conversacionActivaId;
                                    const contraparte = conv.contraparte;
                                    const nombre = nombreDeContraparte(contraparte, "Contacto");
                                    const logo = contraparte?.empresa?.logo_url || contraparte?.estudiante?.foto_perfil_url;

                                    return (
                                        <button
                                            key={conv.id}
                                            onClick={() => setConversacionActivaId(conv.id)}
                                            className={`w-full text-left p-4 transition-all flex items-start gap-3 hover:bg-teal-50/40 ${
                                                activa ? "bg-teal-50/70 border-l-4 border-teal-600 shadow-sm" : ""
                                            }`}
                                        >
                                            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-100 to-teal-200 text-teal-800 font-bold flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                                                {logo ? (
                                                    <img src={logo} alt={nombre} className="w-full h-full object-cover" />
                                                ) : contraparte?.empresa ? (
                                                    <Building2 className="w-5 h-5 text-teal-700" />
                                                ) : (
                                                    <User className="w-5 h-5 text-teal-700" />
                                                )}
                                            </div>

                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between mb-0.5">
                                                    <h4 className="text-sm font-bold text-gray-900 truncate">{nombre}</h4>
                                                    <span suppressHydrationWarning className="text-[10px] text-gray-400 shrink-0">
                                                        {formatearFechaCorta(conv.ultimoMensajeAt)}
                                                    </span>
                                                </div>

                                                {conv.vacante && (
                                                    <p className="text-[11px] font-semibold text-teal-700 truncate flex items-center gap-1 mb-1">
                                                        <Briefcase className="w-3 h-3" />
                                                        {conv.vacante.titulo}
                                                    </p>
                                                )}

                                                <p className="text-xs text-gray-500 truncate">
                                                    {conv.ultimoMensaje ? conv.ultimoMensaje.cuerpo : "Conversación iniciada"}
                                                </p>
                                            </div>

                                            {(conv.sinLeerCount > 0 || conv.noLeidos > 0) && conv.id !== conversacionActivaId && (
                                                <span className="px-2 py-0.5 text-[10px] font-extrabold bg-teal-600 text-white rounded-full shrink-0 animate-pulse shadow-sm shadow-teal-500/50">
                                                    {conv.sinLeerCount || conv.noLeidos}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )
                    ) : (
                        <div className="p-4 space-y-4">
                            {/* Solicitudes Recibidas (para Estudiantes) */}
                            <div>
                                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                                    Invitaciones Recibidas ({solicitudesRecibidas.length})
                                </h3>

                                {solicitudesRecibidas.length === 0 ? (
                                    <div className="p-4 bg-white rounded-2xl border border-gray-100 text-center text-xs text-gray-400">
                                        No tienes invitaciones pendientes por responder.
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {solicitudesRecibidas.map(sol => (
                                            <div key={sol.id} className="p-4 bg-white rounded-2xl border border-gray-200/80 shadow-sm space-y-3">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden border border-violet-200/60 shadow-2xs">
                                                        {sol.emisorPerfil?.empresa?.logo_url ? (
                                                            <img
                                                                src={sol.emisorPerfil.empresa.logo_url}
                                                                alt={sol.emisorPerfil.empresa.nombre_comercial || "Empresa"}
                                                                className="w-full h-full object-cover"
                                                                onError={(e) => {
                                                                    e.currentTarget.style.display = 'none';
                                                                }}
                                                            />
                                                        ) : (
                                                            <Building2 className="w-4 h-4" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <h4 className="text-xs font-bold text-gray-900 truncate">
                                                            {sol.emisorPerfil?.empresa?.nombre_comercial || "Empresa"}
                                                        </h4>
                                                        {sol.vacante && (
                                                            <p className="text-[10px] text-violet-600 truncate font-semibold">
                                                                {sol.vacante.titulo}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>

                                                <p className="text-xs text-gray-700 bg-gray-50 p-2.5 rounded-xl italic border border-gray-100">
                                                    "{sol.mensaje}"
                                                </p>

                                                <div className="flex items-center justify-between text-[10px] text-gray-400">
                                                    <span suppressHydrationWarning className="flex items-center gap-1">
                                                        <Clock className="w-3 h-3" />
                                                        Expira: {formatearFechaCorta(sol.expiraAt)}
                                                    </span>
                                                </div>

                                                <div className="flex gap-2 pt-1">
                                                    <button
                                                        onClick={() => handleResponderSolicitud(sol.id, "RECHAZAR")}
                                                        className="flex-1 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-colors"
                                                    >
                                                        Rechazar
                                                    </button>
                                                    <button
                                                        onClick={() => handleResponderSolicitud(sol.id, "ACEPTAR")}
                                                        className="flex-1 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-colors shadow-sm"
                                                    >
                                                        Aceptar y Chatear
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Solicitudes Enviadas (para Empresas) */}
                            {solicitudesEnviadas.length > 0 && (
                                <div>
                                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                                        Invitaciones Enviadas ({solicitudesEnviadas.length})
                                    </h3>
                                    <div className="space-y-2.5">
                                        {solicitudesEnviadas.map(sol => (
                                            <div key={sol.id} className="p-3 bg-white rounded-xl border border-gray-100 flex items-center justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold text-gray-800 truncate">
                                                        {sol.receptorPerfil.estudiante?.nombre} {sol.receptorPerfil.estudiante?.apellidoPaterno}
                                                    </p>
                                                    <span className="text-[10px] text-amber-600 font-semibold bg-amber-50 px-1.5 py-0.5 rounded">
                                                        {sol.estatus}
                                                    </span>
                                                </div>
                                                {sol.estatus === "PENDIENTE" && (
                                                    <button
                                                        onClick={() => handleCancelarSolicitud(sol.id)}
                                                        className="text-[11px] font-bold text-red-600 hover:underline shrink-0"
                                                    >
                                                        Cancelar
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Panel Derecho: Chat Activo */}
            <div className="flex-1 flex flex-col bg-white">
                {conversacionActiva ? (
                    <>
                        {/* Cabecera del Chat */}
                        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-white shadow-xs">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-100 to-teal-200 text-teal-800 font-bold flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                                    {conversacionActiva.contraparte?.empresa?.logo_url || conversacionActiva.contraparte?.estudiante?.foto_perfil_url ? (
                                        <img
                                            src={conversacionActiva.contraparte?.empresa?.logo_url || conversacionActiva.contraparte?.estudiante?.foto_perfil_url}
                                            alt="Avatar"
                                            className="w-full h-full object-cover"
                                        />
                                    ) : conversacionActiva.contraparte?.empresa ? (
                                        <Building2 className="w-5 h-5 text-teal-700" />
                                    ) : (
                                        <User className="w-5 h-5 text-teal-700" />
                                    )}
                                </div>

                                <div className="min-w-0">
                                    <h3 className="font-bold text-gray-900 text-base truncate">
                                        {nombreDeContraparte(conversacionActiva.contraparte, "Contacto")}
                                    </h3>
                                    <div className="flex items-center gap-2">
                                        {conversacionActiva.vacante && (
                                            <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md flex items-center gap-1">
                                                <Briefcase className="w-3 h-3" />
                                                {conversacionActiva.vacante.titulo}
                                            </span>
                                        )}
                                        {conversacionActiva.contexto === "CONEXION_ESTUDIANTIL" && (
                                            <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md flex items-center gap-1">
                                                <Users className="w-3 h-3" />
                                                Red Académica
                                            </span>
                                        )}
                                        {estaEnLinea ? (
                                            <span className="text-[11px] text-emerald-600 font-bold flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-sm shadow-emerald-500/50" />
                                                En línea
                                            </span>
                                        ) : (
                                            <span suppressHydrationWarning className="text-[11px] text-stone-500 font-medium flex items-center gap-1.5 bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-md">
                                                <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                                                {contraparteUltimaLecturaAt
                                                    ? `Visto ${formatearInstante(contraparteUltimaLecturaAt, "hora")}`
                                                    : "Desconectado"}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Acciones de cabecera */}
                            {esEstudiante && puedeResponder && conversacionActiva.contexto !== "CONEXION_ESTUDIANTIL" && (
                                <button
                                    onClick={() => setModalCompartirOpen(true)}
                                    className="px-3.5 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors border border-teal-200/60"
                                >
                                    <Paperclip className="w-3.5 h-3.5 text-teal-600" />
                                    Compartir Documento
                                </button>
                            )}
                        </div>

                        {/* Mensajes Scroll */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-gray-50/40">
                            {cargandoMensajes ? (
                                <div className="py-20 text-center text-gray-400 flex flex-col items-center justify-center">
                                    <Loader2 className="w-8 h-8 animate-spin text-teal-600 mb-2" />
                                    <p className="text-xs font-semibold">Cargando mensajes cifrados...</p>
                                </div>
                            ) : mensajes.length === 0 ? (
                                <div className="py-20 text-center text-gray-400 flex flex-col items-center justify-center">
                                    <div className="w-12 h-12 rounded-full bg-teal-100/60 text-teal-700 flex items-center justify-center mb-3">
                                        <MailCheck className="w-6 h-6" />
                                    </div>
                                    <h4 className="text-sm font-bold text-gray-700">Canal de conversación abierto</h4>
                                    <p className="text-xs text-gray-400 max-w-sm mt-1">
                                        Escribe el primer mensaje para coordinar entrevistas, resolver dudas o compartir información profesional.
                                    </p>
                                </div>
                            ) : (
                                mensajes.map(msg => {
                                    const esMio = msg.emisorPerfilId === perfilComunidad?.id;
                                    const permiso = msg.documentoPermiso;

                                    return (
                                        <div
                                            key={msg.id}
                                            className={`flex flex-col ${esMio ? "items-end" : "items-start"}`}
                                        >
                                            <div
                                                className={`max-w-[75%] rounded-3xl p-4 shadow-xs ${
                                                    esMio
                                                        ? "bg-teal-600 text-white rounded-tr-xs"
                                                        : "bg-white text-gray-800 border border-gray-200/70 rounded-tl-xs"
                                                }`}
                                            >
                                                {/* Contenido del mensaje */}
                                                <p className="text-sm font-medium whitespace-pre-wrap leading-relaxed">
                                                    {msg.cuerpo}
                                                </p>

                                                {/* Tarjeta de Documento Adjunto con Permiso */}
                                                {permiso && permiso.documento && (
                                                    <div
                                                        className={`mt-3 p-3.5 rounded-2xl border transition-all ${
                                                            esMio
                                                                ? "bg-teal-700/60 border-teal-500/50 text-white"
                                                                : "bg-gray-50 border-gray-200 text-gray-800"
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between gap-2 mb-2">
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <FileText className={`w-4 h-4 shrink-0 ${esMio ? "text-teal-200" : "text-teal-600"}`} />
                                                                <span className="text-xs font-bold truncate">
                                                                    {permiso.documento.titulo}
                                                                </span>
                                                            </div>
                                                            <span
                                                                className={`text-[9px] uppercase font-bold px-2 py-0.5 rounded-md shrink-0 ${
                                                                    permiso.estatus === "ACTIVO"
                                                                        ? "bg-emerald-100 text-emerald-800"
                                                                        : "bg-red-100 text-red-800"
                                                                }`}
                                                            >
                                                                {permiso.estatus === "ACTIVO" ? "Válido" : "Revocado"}
                                                            </span>
                                                        </div>

                                                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                                                            {permiso.estatus === "ACTIVO" ? (
                                                                <a
                                                                    href={`/api/chat/documentos/${permiso.id}/descargar`}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className={`text-xs font-bold inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg transition-colors ${
                                                                        esMio
                                                                            ? "bg-white text-teal-800 hover:bg-teal-50"
                                                                            : "bg-teal-600 text-white hover:bg-teal-700"
                                                                    }`}
                                                                >
                                                                    <Download className="w-3 h-3" /> Ver / Descargar
                                                                </a>
                                                            ) : (
                                                                <span className="text-[11px] text-red-300 italic flex items-center gap-1">
                                                                    <ShieldX className="w-3.5 h-3.5" /> Acceso revocado
                                                                </span>
                                                            )}

                                                            {/* Botón de Revocar para el estudiante dueño */}
                                                            {esEstudiante && esMio && permiso.estatus === "ACTIVO" && (
                                                                <button
                                                                    onClick={() => handleRevocarPermiso(permiso.id)}
                                                                    disabled={revocandoPermisoId === permiso.id}
                                                                    className="text-[11px] font-bold text-red-200 hover:text-white underline"
                                                                >
                                                                    {revocandoPermisoId === permiso.id ? "Revocando..." : "Revocar"}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Pie del mensaje: Secuencia, Hora y Estado de Visto */}
                                                <div
                                                    className={`text-[10px] mt-1.5 flex items-center justify-end gap-1.5 ${
                                                        esMio ? "text-teal-100" : "text-gray-400"
                                                    }`}
                                                >
                                                    <span suppressHydrationWarning>{formatearInstante(msg.createdAt, "hora")}</span>
                                                    {esMio && (
                                                        msg.secuencia <= contraparteLecturaSecuencia ? (
                                                            <span title="Visto por el destinatario" className="flex items-center gap-0.5 font-bold text-cyan-200">
                                                                <CheckCheck className="w-3.5 h-3.5 text-cyan-200" />
                                                                <span className="text-[9px] uppercase tracking-tighter">Visto</span>
                                                            </span>
                                                        ) : (
                                                            <span title="Entregado" className="flex items-center gap-0.5 text-teal-200/60">
                                                                <CheckCheck className="w-3.5 h-3.5 text-teal-200/60" />
                                                            </span>
                                                        )
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* Barra de Entrada de Texto */}
                        <div className="p-4 border-t border-gray-100 bg-white">
                            {errorChat && (
                                <div className="mb-2 p-2.5 bg-red-50 text-red-700 rounded-xl text-xs flex items-center gap-2 border border-red-100">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    <span>{errorChat}</span>
                                </div>
                            )}

                            <form onSubmit={handleEnviarMensaje} className="flex items-center gap-2">
                                {esEstudiante && (
                                    <button
                                        type="button"
                                        onClick={() => setModalCompartirOpen(true)}
                                        disabled={!puedeResponder}
                                        className="p-3 text-gray-400 hover:text-teal-600 hover:bg-teal-50 rounded-2xl transition-colors shrink-0 disabled:opacity-40 disabled:pointer-events-none"
                                        title="Compartir documento de mi biblioteca"
                                    >
                                        <Paperclip className="w-5 h-5" />
                                    </button>
                                )}

                                <input
                                    type="text"
                                    value={textoMensaje}
                                    onChange={(e) => setTextoMensaje(e.target.value)}
                                    placeholder={puedeResponder ? "Escribe un mensaje seguro..." : AVISO_CUENTA_NO_DISPONIBLE}
                                    maxLength={2000}
                                    disabled={enviando || !puedeResponder}
                                    className="flex-1 px-4 py-3 text-sm rounded-2xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-teal-500 font-medium"
                                />

                                <button
                                    type="submit"
                                    disabled={enviando || !puedeResponder || !textoMensaje.trim()}
                                    className="p-3 bg-teal-600 hover:bg-teal-700 text-white rounded-2xl font-bold transition-all shadow-md shadow-teal-100 disabled:opacity-40 shrink-0"
                                >
                                    {enviando ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                                </button>
                            </form>
                        </div>
                    </>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-gray-400 bg-gray-50/20">
                        <div className="w-16 h-16 rounded-3xl bg-teal-50 text-teal-600 flex items-center justify-center mb-4 shadow-sm">
                            <MessageSquare className="w-8 h-8" />
                        </div>
                        <h3 className="font-bold text-gray-800 text-lg">Bandeja de Mensajes de Joby</h3>
                        <p className="text-xs text-gray-400 max-w-sm mt-1">
                            Selecciona una conversación del panel izquierdo o revisa tus solicitudes de contacto pendientes.
                        </p>
                    </div>
                )}
            </div>

            {/* Modal para compartir documentos desde biblioteca */}
            {conversacionActivaId && (
                <ModalCompartirDocumento
                    isOpen={modalCompartirOpen}
                    onClose={() => setModalCompartirOpen(false)}
                    conversacionId={conversacionActivaId}
                    onDocumentoCompartido={async () => {
                        if (!conversacionActivaId) return;
                        const r = await consultarMensajesDeltaAction({
                            conversacionId: conversacionActivaId,
                            desdeSecuencia: 0
                        });
                        if (r.success && r.mensajes) setMensajes(r.mensajes);
                    }}
                />
            )}
        </div>
    );
}
