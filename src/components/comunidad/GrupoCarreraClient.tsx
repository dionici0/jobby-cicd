"use client";

import { useState } from "react";
import { CategoriaPublicacionGrupo } from "@prisma/client";
import { publicarEnGrupoCarreraAction, eliminarPublicacionGrupoAction } from "@/actions/comunidad/gruposCarrera";
import { GraduationCap, MessageSquare, Send, BookOpen, HelpCircle, Calendar, FileText, Trash2, Shield, Users } from "lucide-react";
import Link from "next/link";
import { formatearInstante } from "@/lib/fechasChetumal";

interface Props {
    grupo: {
        id: number;
        carreraId: number;
        descripcion: string | null;
        reglas: string | null;
        carrera: {
            id: number;
            nombre: string;
        };
    };
    publicacionesIniciales: any[];
    todasLasCarreras: { id: number; nombre: string }[];
    carreraActualId: number;
    esMiCarrera: boolean;
    usuarioId?: number;
}

const CATEGORIAS_CONFIG: Record<CategoriaPublicacionGrupo, { label: string; icon: any; color: string; bg: string }> = {
    GENERAL: { label: "General", icon: MessageSquare, color: "text-stone-700 dark:text-stone-300", bg: "bg-stone-100 dark:bg-stone-800" },
    PROYECTO: { label: "Proyecto Integrador", icon: BookOpen, color: "text-teal-700 dark:text-teal-400", bg: "bg-teal-50 dark:bg-teal-950/50" },
    DUDA: { label: "Duda Académica", icon: HelpCircle, color: "text-amber-700 dark:text-amber-400", bg: "bg-amber-50 dark:bg-amber-950/50" },
    CONVOCATORIA: { label: "Convocatoria / Evento", icon: Calendar, color: "text-blue-700 dark:text-blue-400", bg: "bg-blue-50 dark:bg-blue-950/50" },
    RECURSO: { label: "Recurso / Guía", icon: FileText, color: "text-purple-700 dark:text-purple-400", bg: "bg-purple-50 dark:bg-purple-950/50" }
};

export default function GrupoCarreraClient({
    grupo,
    publicacionesIniciales,
    todasLasCarreras,
    carreraActualId,
    esMiCarrera,
    usuarioId
}: Props) {
    const [publicaciones, setPublicaciones] = useState<any[]>(publicacionesIniciales);
    const [categoriaFiltro, setCategoriaFiltro] = useState<string>("TODAS");
    const [contenido, setContenido] = useState("");
    const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<CategoriaPublicacionGrupo>("GENERAL");
    const [publicando, setPublicando] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [exitoMsg, setExitoMsg] = useState<string | null>(null);

    const publicacionesFiltradas = categoriaFiltro === "TODAS"
        ? publicaciones
        : publicaciones.filter(p => p.categoria === categoriaFiltro);

    const handlePublicar = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setExitoMsg(null);

        if (!contenido.trim()) return;

        setPublicando(true);
        try {
            const res = await publicarEnGrupoCarreraAction({
                grupoId: grupo.id,
                contenido,
                categoria: categoriaSeleccionada
            });

            if (!res.success) {
                setErrorMsg(res.error || "Ocurrió un error al publicar.");
            } else {
                setExitoMsg(res.mensaje || "¡Publicación compartida con tu carrera!");
                setContenido("");
                // Crear publicación optimista
                const nuevaPub = {
                    id: res.publicacionId || Date.now(),
                    grupoId: grupo.id,
                    categoria: categoriaSeleccionada,
                    contenido: contenido.trim(),
                    autorUsuarioId: usuarioId,
                    createdAt: new Date().toISOString(),
                    autorPerfil: {
                        estudiante: {
                            nombre: "Tú",
                            apellidoPaterno: "",
                            carrera: { nombre: grupo.carrera.nombre },
                            foto_perfil_url: null,
                            estatus_academico: "ACTIVO"
                        }
                    }
                };
                setPublicaciones([nuevaPub, ...publicaciones]);
            }
        } catch (err: any) {
            setErrorMsg(err.message || "Error al conectar con el servidor.");
        } finally {
            setPublicando(false);
        }
    };

    const handleEliminar = async (publicacionId: number) => {
        if (!confirm("¿Deseas eliminar esta publicación del grupo?")) return;
        const res = await eliminarPublicacionGrupoAction(publicacionId);
        if (res.success) {
            setPublicaciones(prev => prev.filter(p => p.id !== publicacionId));
        } else {
            alert(res.error || "Error al eliminar");
        }
    };

    return (
        <div className="space-y-6">
            {/* Banner del Grupo de Carrera */}
            <div className="bg-gradient-to-br from-teal-800 via-teal-900 to-stone-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
                <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
                
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-3">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-semibold backdrop-blur-sm border border-teal-500/30">
                            <GraduationCap className="w-3.5 h-3.5" />
                            <span>Comunidad Académica Oficial UTCH</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                            {grupo.carrera.nombre}
                        </h1>
                        <p className="text-stone-300 text-sm max-w-2xl leading-relaxed">
                            {grupo.descripcion || "Espacio exclusivo para compartir proyectos, dudas, recursos y convocatorias de la carrera."}
                        </p>
                    </div>

                    {/* Selector de otra carrera para consulta */}
                    <div className="shrink-0 bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/15">
                        <label className="block text-[11px] font-semibold text-stone-300 uppercase tracking-wider mb-1.5">
                            Explorar otra carrera
                        </label>
                        <select
                            value={carreraActualId}
                            onChange={(e) => {
                                window.location.href = `/comunidad/carrera?carreraId=${e.target.value}`;
                            }}
                            className="bg-stone-900/90 text-white text-xs font-medium rounded-xl px-3 py-2 border border-white/20 focus:outline-none focus:ring-2 focus:ring-teal-400 w-full"
                        >
                            {todasLasCarreras.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.nombre}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            {/* Aviso de Reglas o Pertenencia */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 space-y-6">
                    {/* Formulario de Publicación Rápida (Solo para alumnos de la carrera) */}
                    {esMiCarrera ? (
                        <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-sm">
                            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 mb-3 flex items-center gap-2">
                                <Send className="w-4 h-4 text-teal-600" />
                                <span>Compartir con compañeros de carrera</span>
                            </h3>

                            {errorMsg && (
                                <div className="mb-3 p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-700 dark:text-red-300">
                                    {errorMsg}
                                </div>
                            )}

                            {exitoMsg && (
                                <div className="mb-3 p-3 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 rounded-xl text-xs text-teal-700 dark:text-teal-300">
                                    {exitoMsg}
                                </div>
                            )}

                            <form onSubmit={handlePublicar} className="space-y-3">
                                <div>
                                    <textarea
                                        value={contenido}
                                        onChange={(e) => setContenido(e.target.value)}
                                        placeholder={`¿Tienes dudas sobre una materia, un proyecto integrador o un recurso de ${grupo.carrera.nombre}?`}
                                        rows={3}
                                        className="w-full text-xs sm:text-sm p-3.5 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
                                    />
                                </div>

                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-stone-500 dark:text-stone-400 font-medium">Categoría:</span>
                                        <select
                                            value={categoriaSeleccionada}
                                            onChange={(e) => setCategoriaSeleccionada(e.target.value as CategoriaPublicacionGrupo)}
                                            className="text-xs font-semibold bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 rounded-lg px-2.5 py-1.5 border border-stone-200 dark:border-stone-700"
                                        >
                                            <option value="GENERAL">General</option>
                                            <option value="PROYECTO">Proyecto Integrador</option>
                                            <option value="DUDA">Duda Académica</option>
                                            <option value="CONVOCATORIA">Convocatoria / Evento</option>
                                            <option value="RECURSO">Recurso / Guía</option>
                                        </select>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={publicando || !contenido.trim()}
                                        className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
                                    >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>{publicando ? "Publicando..." : "Publicar"}</span>
                                    </button>
                                </div>
                            </form>
                        </div>
                    ) : (
                        <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-2xl text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
                            <Shield className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>
                                Estás consultando el espacio de <strong>{grupo.carrera.nombre}</strong>. Solo los estudiantes matriculados en esta carrera pueden crear nuevas publicaciones.
                            </span>
                        </div>
                    )}

                    {/* Filtros de Categoría */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
                        <button
                            onClick={() => setCategoriaFiltro("TODAS")}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                                categoriaFiltro === "TODAS"
                                    ? "bg-teal-700 text-white shadow-xs"
                                    : "bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200"
                            }`}
                        >
                            Todas las aportaciones
                        </button>
                        {Object.entries(CATEGORIAS_CONFIG).map(([key, config]) => {
                            const Icon = config.icon;
                            return (
                                <button
                                    key={key}
                                    onClick={() => setCategoriaFiltro(key)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                                        categoriaFiltro === key
                                            ? "bg-teal-700 text-white shadow-xs"
                                            : "bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200"
                                    }`}
                                >
                                    <Icon className="w-3 h-3" />
                                    <span>{config.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Feed de Publicaciones del Grupo */}
                    <div className="space-y-4">
                        {publicacionesFiltradas.length === 0 ? (
                            <div className="text-center py-12 bg-stone-50 dark:bg-stone-900/50 rounded-2xl border border-dashed border-stone-300 dark:border-stone-800 p-6">
                                <Users className="w-8 h-8 text-stone-400 mx-auto mb-2" />
                                <p className="text-sm font-semibold text-stone-700 dark:text-stone-300">
                                    Aún no hay publicaciones en esta categoría.
                                </p>
                                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                                    Sé el primero en compartir un proyecto o consulta con tus compañeros.
                                </p>
                            </div>
                        ) : (
                            publicacionesFiltradas.map((pub) => {
                                const cfg = CATEGORIAS_CONFIG[pub.categoria as CategoriaPublicacionGrupo] || CATEGORIAS_CONFIG.GENERAL;
                                const IconCat = cfg.icon;
                                const esMio = pub.autorUsuarioId === usuarioId;

                                return (
                                    <div
                                        key={pub.id}
                                        className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200/80 dark:border-stone-800 shadow-xs hover:border-teal-500/40 transition-all space-y-3"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <div className="w-9 h-9 rounded-full bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-200 font-bold text-xs flex items-center justify-center overflow-hidden border border-teal-200 dark:border-teal-800">
                                                    {pub.autorPerfil?.estudiante?.foto_perfil_url ? (
                                                        <img
                                                            src={pub.autorPerfil.estudiante.foto_perfil_url}
                                                            alt=""
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <span>{pub.autorPerfil?.estudiante?.nombre?.[0] || "U"}</span>
                                                    )}
                                                </div>
                                                <div>
                                                    <h4 className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100">
                                                        {pub.autorPerfil?.estudiante?.nombre} {pub.autorPerfil?.estudiante?.apellidoPaterno}
                                                    </h4>
                                                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                                                        {formatearInstante(pub.createdAt, "diaMesHora")}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2">
                                                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full ${cfg.bg} ${cfg.color}`}>
                                                    <IconCat className="w-3 h-3" />
                                                    <span>{cfg.label}</span>
                                                </span>

                                                {esMio && (
                                                    <button
                                                        onClick={() => handleEliminar(pub.id)}
                                                        className="text-stone-400 hover:text-red-600 transition-colors p-1"
                                                        title="Eliminar publicación"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <p className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 leading-relaxed whitespace-pre-wrap">
                                            {pub.contenido}
                                        </p>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Sidebar Informativo del Grupo */}
                <div className="space-y-4">
                    <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-xs space-y-3">
                        <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 uppercase tracking-wider">
                            Reglas de Convivencia
                        </h3>
                        <p className="text-xs text-stone-600 dark:text-stone-400 whitespace-pre-line leading-relaxed">
                            {grupo.reglas || "1. Respeta el código de conducta universitario.\n2. Dudas y recursos pertinentes a la carrera.\n3. Sin enlaces spam o comerciales."}
                        </p>
                    </div>

                    <div className="bg-gradient-to-br from-stone-50 to-teal-50/40 dark:from-stone-900 dark:to-teal-950/20 rounded-2xl p-5 border border-teal-100 dark:border-teal-900/40 shadow-xs space-y-2.5">
                        <div className="flex items-center gap-2 text-teal-800 dark:text-teal-300 font-bold text-xs">
                            <Shield className="w-4 h-4 text-teal-600" />
                            <span>Privacidad y Blindaje</span>
                        </div>
                        <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                            Participar en el grupo de tu carrera no expone tus documentos privados, kardex ni expediente de postulación a otros compañeros.
                        </p>
                        <Link
                            href="/comunidad"
                            className="inline-block mt-2 text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline"
                        >
                            &larr; Volver al Muro General
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
