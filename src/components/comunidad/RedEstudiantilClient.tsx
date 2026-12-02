"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    Users,
    UserPlus,
    UserCheck,
    UserX,
    MessageSquare,
    GraduationCap,
    Clock,
    Search,
    Send,
    Check,
    X,
    AlertCircle,
    Loader2,
    Sparkles,
    ArrowLeft,
    ShieldCheck
} from "lucide-react";
import {
    solicitarConexionAction,
    responderSolicitudConexionAction,
    cancelarSolicitudConexionAction,
    eliminarConexionAction
} from "@/actions/comunidad/conexiones";
import { iniciarChatConexionAction } from "@/actions/chat/chatEstudiante";
import { formatearInstante } from "@/lib/fechasChetumal";

interface EstudianteMin {
    id: number;
    nombre: string;
    apellidoPaterno: string;
    foto_perfil_url?: string | null;
    carrera?: {
        nombre: string;
    } | null;
}

interface ConexionItem {
    id: number;
    conexionPerfilId: number;
    estudiante: EstudianteMin | null;
    createdAt: Date | string;
}

interface SolicitudRecibidaItem {
    id: number;
    mensaje: string | null;
    createdAt: Date | string;
    solicitante: {
        id: number;
        estudiante: EstudianteMin | null;
    };
}

interface SolicitudEnviadaItem {
    id: number;
    mensaje: string | null;
    estatus: string;
    createdAt: Date | string;
    receptor: {
        id: number;
        estudiante: EstudianteMin | null;
    };
}

interface SugerenciaItem {
    id: number;
    estudiante: EstudianteMin | null;
}

interface RedEstudiantilClientProps {
    /** Con el chat apagado (RN-GEN-01) no aparece «Mensaje» en las conexiones. */
    chatDisponible?: boolean;
    tabInicial?: string;
    conexionesIniciales: ConexionItem[];
    solicitudesRecibidasIniciales: SolicitudRecibidaItem[];
    solicitudesEnviadasIniciales: SolicitudEnviadaItem[];
    sugerenciasIniciales: SugerenciaItem[];
}

export function RedEstudiantilClient({
    tabInicial,
    conexionesIniciales,
    solicitudesRecibidasIniciales,
    solicitudesEnviadasIniciales,
    sugerenciasIniciales,
    chatDisponible = false,
}: RedEstudiantilClientProps) {
    const router = useRouter();
    const [tabActiva, setTabActiva] = useState<"conexiones" | "solicitudes" | "sugerencias">(
        tabInicial === "solicitudes" || tabInicial === "sugerencias" ? tabInicial : "conexiones"
    );
    const [filtroBusqueda, setFiltroBusqueda] = useState("");

    // Estados locales reactivos
    const [conexiones, setConexiones] = useState<ConexionItem[]>(conexionesIniciales);
    const [recibidas, setRecibidas] = useState<SolicitudRecibidaItem[]>(solicitudesRecibidasIniciales);
    const [enviadas, setEnviadas] = useState<SolicitudEnviadaItem[]>(solicitudesEnviadasIniciales);
    const [sugerencias, setSugerencias] = useState<SugerenciaItem[]>(sugerenciasIniciales);

    // Feedback
    const [mensajeFeedback, setMensajeFeedback] = useState<{ tipo: "success" | "error"; texto: string } | null>(null);
    const [isPending, startTransition] = useTransition();
    const [abriendoChatId, setAbriendoChatId] = useState<number | null>(null);

    // Modal de solicitud con mensaje opcional
    const [modalSolicitud, setModalSolicitud] = useState<{ open: boolean; receptorPerfilId: number; nombre: string } | null>(null);
    const [notaMensaje, setNotaMensaje] = useState("");
    const [enviandoSolicitud, setEnviandoSolicitud] = useState(false);

    // Confirmación para eliminar conexión
    const [conexionAEliminar, setConexionAEliminar] = useState<ConexionItem | null>(null);

    const mostrarNotificacion = (tipo: "success" | "error", texto: string) => {
        setMensajeFeedback({ tipo, texto });
        setTimeout(() => setMensajeFeedback(null), 5000);
    };

    // 1. Iniciar chat con conexión
    const handleIniciarChat = (conexionPerfilId: number) => {
        setAbriendoChatId(conexionPerfilId);
        startTransition(async () => {
            try {
                const res = await iniciarChatConexionAction({ conexionPerfilId });
                if (res.success && res.conversacionId) {
                    router.push(`/mensajes?c=${res.conversacionId}`);
                } else {
                    mostrarNotificacion("error", res.error || "No se pudo iniciar la conversación.");
                    setAbriendoChatId(null);
                }
            } catch (err) {
                mostrarNotificacion("error", "Error inesperado al abrir el chat.");
                setAbriendoChatId(null);
            }
        });
    };

    // 2. Responder solicitud recibida
    const handleResponder = (conexionId: number, respuesta: "ACEPTAR" | "RECHAZAR") => {
        startTransition(async () => {
            const res = await responderSolicitudConexionAction({ conexionId, respuesta });
            if (res.success) {
                const solicitudAfectada = recibidas.find(r => r.id === conexionId);
                setRecibidas(prev => prev.filter(r => r.id !== conexionId));

                if (respuesta === "ACEPTAR" && solicitudAfectada) {
                    setConexiones(prev => [
                        {
                            id: conexionId,
                            conexionPerfilId: solicitudAfectada.solicitante.id,
                            estudiante: solicitudAfectada.solicitante.estudiante,
                            createdAt: new Date()
                        },
                        ...prev
                    ]);
                }
                mostrarNotificacion("success", res.mensaje || "Operación completada.");
            } else {
                mostrarNotificacion("error", res.error || "Error al procesar solicitud.");
            }
        });
    };

    // 3. Cancelar solicitud enviada
    const handleCancelarSolicitud = (conexionId: number) => {
        startTransition(async () => {
            const res = await cancelarSolicitudConexionAction({ conexionId });
            if (res.success) {
                setEnviadas(prev => prev.filter(e => e.id !== conexionId));
                mostrarNotificacion("success", "Solicitud cancelada correctamente.");
            } else {
                mostrarNotificacion("error", res.error || "Error al cancelar.");
            }
        });
    };

    // 4. Enviar solicitud de conexión
    const handleEnviarSolicitud = async () => {
        if (!modalSolicitud) return;
        setEnviandoSolicitud(true);
        try {
            const res = await solicitarConexionAction({
                receptorPerfilId: modalSolicitud.receptorPerfilId,
                mensaje: notaMensaje
            });
            if (res.success) {
                // Remover de sugerencias
                const receptorSug = sugerencias.find(s => s.id === modalSolicitud.receptorPerfilId);
                setSugerencias(prev => prev.filter(s => s.id !== modalSolicitud.receptorPerfilId));
                if (receptorSug) {
                    setEnviadas(prev => [
                        {
                            id: res.conexionId || Date.now(),
                            mensaje: notaMensaje.trim() || null,
                            estatus: "PENDIENTE",
                            createdAt: new Date(),
                            receptor: {
                                id: receptorSug.id,
                                estudiante: receptorSug.estudiante
                            }
                        },
                        ...prev
                    ]);
                }
                mostrarNotificacion("success", res.mensaje || "Solicitud de conexión enviada.");
                setModalSolicitud(null);
                setNotaMensaje("");
            } else {
                mostrarNotificacion("error", res.error || "No se pudo enviar la solicitud.");
            }
        } finally {
            setEnviandoSolicitud(false);
        }
    };

    // 5. Eliminar conexión
    const handleEliminarConexion = async () => {
        if (!conexionAEliminar) return;
        startTransition(async () => {
            const res = await eliminarConexionAction({ conexionId: conexionAEliminar.id });
            if (res.success) {
                setConexiones(prev => prev.filter(c => c.id !== conexionAEliminar.id));
                mostrarNotificacion("success", "Conexión eliminada de tu red.");
                setConexionAEliminar(null);
            } else {
                mostrarNotificacion("error", res.error || "Error al eliminar conexión.");
            }
        });
    };

    // Filtrar conexiones activas
    const conexionesFiltradas = conexiones.filter(c => {
        if (!filtroBusqueda.trim()) return true;
        const query = filtroBusqueda.toLowerCase();
        const nombreCompleto = `${c.estudiante?.nombre || ""} ${c.estudiante?.apellidoPaterno || ""}`.toLowerCase();
        const carrera = (c.estudiante?.carrera?.nombre || "").toLowerCase();
        return nombreCompleto.includes(query) || carrera.includes(query);
    });

    const totalSolicitudesPendientes = recibidas.length;

    return (
        <div className="max-w-6xl mx-auto space-y-6">
            {/* Cabecera Principal */}
            <div className="bg-gradient-to-r from-teal-700 via-teal-800 to-emerald-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
                <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-teal-500/10 rounded-full blur-2xl pointer-events-none" />
                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <Link
                            href="/comunidad"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-200 hover:text-white transition-colors mb-3"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Volver al Muro de Comunidad
                        </Link>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
                            <Users className="w-8 h-8 text-teal-300" />
                            Red Académica Estudiantil
                        </h1>
                        <p className="text-sm text-teal-100/90 mt-1 max-w-2xl">
                            Conéctate con compañeros de tu carrera, colabora en proyectos académicos y comunícate de forma segura.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 text-xs bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 shrink-0">
                        <ShieldCheck className="w-4 h-4 text-teal-300 shrink-0" />
                        <span className="text-teal-100">
                            <strong>Privacidad protegida:</strong> Tu expediente y documentos nunca se comparten en la red.
                        </span>
                    </div>
                </div>
            </div>

            {/* Banner de Feedback */}
            {mensajeFeedback && (
                <div
                    className={`p-4 rounded-2xl border text-sm flex items-center justify-between shadow-sm animate-fadeIn ${
                        mensajeFeedback.tipo === "success"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "bg-red-50 text-red-800 border-red-200"
                    }`}
                >
                    <div className="flex items-center gap-2.5">
                        {mensajeFeedback.tipo === "success" ? (
                            <Check className="w-5 h-5 text-emerald-600 shrink-0" />
                        ) : (
                            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                        )}
                        <span>{mensajeFeedback.texto}</span>
                    </div>
                    <button onClick={() => setMensajeFeedback(null)} className="text-gray-400 hover:text-gray-600">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Navegación por Pestañas */}
            <div className="flex items-center gap-2 border-b border-gray-200 pb-2 overflow-x-auto">
                <button
                    onClick={() => setTabActiva("conexiones")}
                    className={`px-4 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center gap-2 shrink-0 ${
                        tabActiva === "conexiones"
                            ? "bg-teal-700 text-white shadow-md shadow-teal-700/20"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    <UserCheck className="w-4 h-4" />
                    Mis Conexiones
                    <span
                        className={`text-xs px-2 py-0.5 rounded-full ${
                            tabActiva === "conexiones" ? "bg-white/20 text-white" : "bg-gray-200 text-gray-700"
                        }`}
                    >
                        {conexiones.length}
                    </span>
                </button>

                <button
                    onClick={() => setTabActiva("solicitudes")}
                    className={`px-4 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center gap-2 shrink-0 ${
                        tabActiva === "solicitudes"
                            ? "bg-teal-700 text-white shadow-md shadow-teal-700/20"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    <Clock className="w-4 h-4" />
                    Solicitudes
                    {totalSolicitudesPendientes > 0 && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500 text-white animate-pulse">
                            {totalSolicitudesPendientes}
                        </span>
                    )}
                </button>

                <button
                    onClick={() => setTabActiva("sugerencias")}
                    className={`px-4 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center gap-2 shrink-0 ${
                        tabActiva === "sugerencias"
                            ? "bg-teal-700 text-white shadow-md shadow-teal-700/20"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    Descubrir Compañeros
                    <span
                        className={`text-xs px-2 py-0.5 rounded-full ${
                            tabActiva === "sugerencias" ? "bg-white/20 text-white" : "bg-gray-200 text-gray-700"
                        }`}
                    >
                        {sugerencias.length}
                    </span>
                </button>
            </div>

            {/* CONTENIDO DE PESTAÑAS */}

            {/* TAB 1: MIS CONEXIONES */}
            {tabActiva === "conexiones" && (
                <div className="space-y-4">
                    {/* Buscador */}
                    <div className="flex items-center gap-3 bg-white p-3 rounded-2xl border border-gray-200/80 shadow-xs">
                        <Search className="w-4 h-4 text-gray-400 ml-2" />
                        <input
                            type="text"
                            placeholder="Buscar por nombre o carrera..."
                            value={filtroBusqueda}
                            onChange={e => setFiltroBusqueda(e.target.value)}
                            className="w-full text-sm bg-transparent outline-none placeholder:text-gray-400"
                        />
                        {filtroBusqueda && (
                            <button onClick={() => setFiltroBusqueda("")} className="text-gray-400 hover:text-gray-600 pr-2">
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>

                    {conexionesFiltradas.length === 0 ? (
                        <div className="bg-white rounded-3xl p-12 border border-gray-200/80 text-center space-y-4 shadow-xs">
                            <div className="w-16 h-16 bg-teal-50 text-teal-700 rounded-3xl flex items-center justify-center mx-auto shadow-inner">
                                <Users className="w-8 h-8" />
                            </div>
                            <div className="max-w-md mx-auto space-y-1">
                                <h3 className="text-base font-bold text-gray-900">
                                    {filtroBusqueda ? "No se encontraron coincidencias" : "Aún no tienes conexiones en tu red"}
                                </h3>
                                <p className="text-xs text-gray-500">
                                    {filtroBusqueda
                                        ? "Prueba buscando con otro término o carrera."
                                        : "Explora la pestaña 'Descubrir Compañeros' para conectar con estudiantes de tu carrera."}
                                </p>
                            </div>
                            {!filtroBusqueda && (
                                <button
                                    onClick={() => setTabActiva("sugerencias")}
                                    className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-teal-700/20"
                                >
                                    Ver Compañeros Sugeridos
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {conexionesFiltradas.map(c => {
                                const estudiante = c.estudiante;
                                const nombre = `${estudiante?.nombre || "Estudiante"} ${estudiante?.apellidoPaterno || ""}`.trim();
                                const carrera = estudiante?.carrera?.nombre || "Universidad Tecnológica de Chetumal";
                                const esAbriendo = abriendoChatId === c.conexionPerfilId;

                                return (
                                    <div
                                        key={c.id}
                                        className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs hover:shadow-md hover:border-teal-200 transition-all flex flex-col justify-between"
                                    >
                                        <div className="flex items-start gap-3.5">
                                            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-100 to-teal-200 text-teal-800 font-extrabold flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                                                {estudiante?.foto_perfil_url ? (
                                                    <img src={estudiante.foto_perfil_url} alt={nombre} className="w-full h-full object-cover" />
                                                ) : (
                                                    <span>{nombre[0] || "E"}</span>
                                                )}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <h3 className="text-sm font-bold text-gray-900 truncate">{nombre}</h3>
                                                <p className="text-xs text-teal-700 font-medium flex items-center gap-1 truncate mt-0.5">
                                                    <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                                                    {carrera}
                                                </p>
                                                <span className="text-[10px] text-gray-400 block mt-1">
                                                    Conectados desde {formatearInstante(c.createdAt, "diaMes")}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                                            {chatDisponible && <button
                                                onClick={() => handleIniciarChat(c.conexionPerfilId)}
                                                disabled={isPending || esAbriendo}
                                                className="flex-1 px-3 py-2 bg-teal-50 hover:bg-teal-100 text-teal-800 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors border border-teal-200/60 disabled:opacity-60"
                                            >
                                                {esAbriendo ? (
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
                                                ) : (
                                                    <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
                                                )}
                                                <span>Mensaje</span>
                                            </button>}

                                            <button
                                                onClick={() => setConexionAEliminar(c)}
                                                className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                                                title="Eliminar conexión"
                                            >
                                                <UserX className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* TAB 2: SOLICITUDES (RECIBIDAS Y ENVIADAS) */}
            {tabActiva === "solicitudes" && (
                <div className="space-y-8">
                    {/* Sección Recibidas */}
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
                                <UserPlus className="w-4 h-4 text-teal-600" />
                                Solicitudes Recibidas ({recibidas.length})
                            </h2>
                        </div>

                        {recibidas.length === 0 ? (
                            <div className="bg-white rounded-2xl p-6 border border-gray-200/80 text-center text-xs text-gray-400">
                                No tienes solicitudes de conexión pendientes por responder.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {recibidas.map(sol => {
                                    const solicitante = sol.solicitante.estudiante;
                                    const nombre = `${solicitante?.nombre || "Estudiante"} ${solicitante?.apellidoPaterno || ""}`.trim();
                                    const carrera = solicitante?.carrera?.nombre || "UT Chetumal";

                                    return (
                                        <div
                                            key={sol.id}
                                            className="bg-white rounded-2xl p-5 border border-teal-100 shadow-sm flex flex-col justify-between space-y-4"
                                        >
                                            <div className="flex items-start gap-3.5">
                                                <div className="w-12 h-12 rounded-2xl bg-teal-100 text-teal-800 font-extrabold flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                                                    {solicitante?.foto_perfil_url ? (
                                                        <img src={solicitante.foto_perfil_url} alt={nombre} className="w-full h-full object-cover" />
                                                    ) : (
                                                        <span>{nombre[0] || "E"}</span>
                                                    )}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <h3 className="text-sm font-bold text-gray-900 truncate">{nombre}</h3>
                                                    <p className="text-xs text-teal-700 font-medium truncate mt-0.5">
                                                        {carrera}
                                                    </p>
                                                    <span className="text-[10px] text-gray-400 block mt-1">
                                                        {formatearInstante(sol.createdAt, "diaMes")}
                                                    </span>
                                                </div>
                                            </div>

                                            {sol.mensaje && (
                                                <p className="text-xs text-gray-700 bg-teal-50/50 p-3 rounded-xl italic border border-teal-100">
                                                    "{sol.mensaje}"
                                                </p>
                                            )}

                                            <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
                                                <button
                                                    onClick={() => handleResponder(sol.id, "ACEPTAR")}
                                                    disabled={isPending}
                                                    className="flex-1 py-2 px-3 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm disabled:opacity-60"
                                                >
                                                    <Check className="w-3.5 h-3.5" />
                                                    Aceptar Conexión
                                                </button>
                                                <button
                                                    onClick={() => handleResponder(sol.id, "RECHAZAR")}
                                                    disabled={isPending}
                                                    className="py-2 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition-all disabled:opacity-60"
                                                >
                                                    Rechazar
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Sección Enviadas */}
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wider flex items-center gap-2">
                                <Send className="w-4 h-4 text-gray-500" />
                                Solicitudes Enviadas ({enviadas.length})
                            </h2>
                        </div>

                        {enviadas.length === 0 ? (
                            <div className="bg-white rounded-2xl p-6 border border-gray-200/80 text-center text-xs text-gray-400">
                                No tienes invitaciones de conexión enviadas activas.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {enviadas.map(sol => {
                                    const receptor = sol.receptor.estudiante;
                                    const nombre = `${receptor?.nombre || "Estudiante"} ${receptor?.apellidoPaterno || ""}`.trim();
                                    const carrera = receptor?.carrera?.nombre || "UT Chetumal";

                                    return (
                                        <div
                                            key={sol.id}
                                            className="bg-white rounded-2xl p-4 border border-gray-200/80 flex items-center justify-between gap-3 shadow-xs"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-10 h-10 rounded-xl bg-gray-100 text-gray-700 font-bold flex items-center justify-center shrink-0 overflow-hidden">
                                                    {receptor?.foto_perfil_url ? (
                                                        <img src={receptor.foto_perfil_url} alt={nombre} className="w-full h-full object-cover" />
                                                    ) : (
                                                        <span>{nombre[0] || "E"}</span>
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <h3 className="text-xs font-bold text-gray-900 truncate">{nombre}</h3>
                                                    <p className="text-[11px] text-gray-500 truncate">{carrera}</p>
                                                    <span className="text-[10px] text-amber-600 font-semibold bg-amber-50 px-1.5 py-0.5 rounded inline-block mt-0.5">
                                                        Pendiente de respuesta
                                                    </span>
                                                </div>
                                            </div>

                                            <button
                                                onClick={() => handleCancelarSolicitud(sol.id)}
                                                disabled={isPending}
                                                className="text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 px-3 py-1.5 rounded-xl transition-colors shrink-0"
                                            >
                                                Cancelar
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* TAB 3: DESCUBRIR COMPAÑEROS (SUGERENCIAS) */}
            {tabActiva === "sugerencias" && (
                <div>
                    <div className="mb-4">
                        <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-amber-500" />
                            Compañeros recomendados de tu carrera
                        </h2>
                        <p className="text-xs text-gray-500 mt-0.5">
                            Estudiantes con presencia comunitaria activa en la UT Chetumal.
                        </p>
                    </div>

                    {sugerencias.length === 0 ? (
                        <div className="bg-white rounded-3xl p-12 border border-gray-200/80 text-center space-y-3">
                            <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-3xl flex items-center justify-center mx-auto">
                                <Sparkles className="w-7 h-7" />
                            </div>
                            <h3 className="text-sm font-bold text-gray-900">
                                No hay nuevas sugerencias por ahora
                            </h3>
                            <p className="text-xs text-gray-500 max-w-sm mx-auto">
                                Ya estás conectado o tienes solicitudes pendientes con todos los compañeros activos de tu carrera.
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {sugerencias.map(sug => {
                                const est = sug.estudiante;
                                const nombre = `${est?.nombre || "Estudiante"} ${est?.apellidoPaterno || ""}`.trim();
                                const carrera = est?.carrera?.nombre || "UT Chetumal";

                                return (
                                    <div
                                        key={sug.id}
                                        className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs hover:shadow-md hover:border-teal-200 transition-all flex flex-col justify-between space-y-4"
                                    >
                                        <div className="flex items-start gap-3.5">
                                            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-50 to-teal-100 text-teal-800 font-extrabold flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                                                {est?.foto_perfil_url ? (
                                                    <img src={est.foto_perfil_url} alt={nombre} className="w-full h-full object-cover" />
                                                ) : (
                                                    <span>{nombre[0] || "E"}</span>
                                                )}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <h3 className="text-sm font-bold text-gray-900 truncate">{nombre}</h3>
                                                <p className="text-xs text-teal-700 font-medium truncate mt-0.5 flex items-center gap-1">
                                                    <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                                                    {carrera}
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            onClick={() =>
                                                setModalSolicitud({
                                                    open: true,
                                                    receptorPerfilId: sug.id,
                                                    nombre
                                                })
                                            }
                                            className="w-full py-2 px-3 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm"
                                        >
                                            <UserPlus className="w-3.5 h-3.5" />
                                            Conectar
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* MODAL: PRESENTACIÓN DE SOLICITUD DE CONEXIÓN */}
            {modalSolicitud && modalSolicitud.open && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-fadeIn">
                    <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-100 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                                <UserPlus className="w-5 h-5 text-teal-600" />
                                Conectar con {modalSolicitud.nombre}
                            </h3>
                            <button
                                onClick={() => {
                                    setModalSolicitud(null);
                                    setNotaMensaje("");
                                }}
                                className="text-gray-400 hover:text-gray-600"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <p className="text-xs text-gray-600 leading-relaxed">
                            Puedes añadir una breve nota de saludo o motivo académico para acompañar tu invitación (opcional):
                        </p>

                        <div className="space-y-1">
                            <textarea
                                value={notaMensaje}
                                onChange={e => setNotaMensaje(e.target.value)}
                                maxLength={200}
                                rows={3}
                                placeholder="Hola, me gustaría conectar contigo para compartir proyectos académicos..."
                                className="w-full text-xs p-3 rounded-2xl border border-gray-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none resize-none"
                            />
                            <div className="text-[10px] text-gray-400 text-right">
                                {notaMensaje.length}/200 caracteres
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2">
                            <button
                                onClick={() => {
                                    setModalSolicitud(null);
                                    setNotaMensaje("");
                                }}
                                disabled={enviandoSolicitud}
                                className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleEnviarSolicitud}
                                disabled={enviandoSolicitud}
                                className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-sm transition-all disabled:opacity-60"
                            >
                                {enviandoSolicitud ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <Send className="w-3.5 h-3.5" />
                                )}
                                Enviar Invitación
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: CONFIRMAR ELIMINACIÓN DE CONEXIÓN */}
            {conexionAEliminar && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-fadeIn">
                    <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-gray-100 space-y-4">
                        <div className="w-12 h-12 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
                            <UserX className="w-6 h-6" />
                        </div>

                        <div className="text-center space-y-1">
                            <h3 className="text-base font-bold text-gray-900">¿Eliminar conexión?</h3>
                            <p className="text-xs text-gray-500">
                                Dejarás de estar conectado con{" "}
                                <strong>
                                    {conexionAEliminar.estudiante?.nombre} {conexionAEliminar.estudiante?.apellidoPaterno}
                                </strong>
                                . Podrán volver a enviarse una solicitud en cualquier momento.
                            </p>
                        </div>

                        <div className="flex items-center gap-2 pt-2">
                            <button
                                onClick={() => setConexionAEliminar(null)}
                                disabled={isPending}
                                className="flex-1 py-2 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleEliminarConexion}
                                disabled={isPending}
                                className="flex-1 py-2 px-3 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm"
                            >
                                {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserX className="w-3.5 h-3.5" />}
                                Eliminar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
