"use client";

import React, { useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
    crearComentarioAction,
    eliminarComentarioAction,
    obtenerComentariosPublicacionAction,
    obtenerMasRespuestasHiloAction
} from "@/actions/comunidad/comentarios";
import { Send, User, Building2, Loader2, AlertCircle, CornerDownRight, X } from "lucide-react";
import { toast } from "sonner";
import ModalReportar from "./ModalReportar";
import BotonEliminarComentario from "./BotonEliminarComentario";
import { formatearInstante } from "@/lib/fechasChetumal";
import { ESTUDIANTE_DADO_DE_BAJA, USUARIO_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

interface SeccionComentariosProps {
    publicacionId: number;
    onComentarioAgregado?: () => void;
    /** Cuántos comentarios se quitaron: un comentario raíz se lleva sus respuestas. */
    onComentarioEliminado?: (eliminados: number) => void;
}

type RespuestaAPI = {
    id: number;
    contenido: string;
    createdAt: string | Date;
    activo: boolean;
    parentId: number | null;
    autorPerfil: AutorComentario;
    /** HZ-136: lo calcula el servidor; sin sesión los dos son falsos. */
    esMio?: boolean;
    puedeEliminar?: boolean;
};

type RaizAPI = RespuestaAPI & {
    respuestas: RespuestaAPI[];
    totalRespuestas?: number;
    respuestasRestantes?: number;
};

const PAGE_SIZE = 10;
const RESPUESTAS_POR_PAGINA = 10;

type AutorComentario = {
    noDisponible?: boolean;
    /** RN-CTA-19: la cuenta del autor se borró; el comentario se conserva sin su nombre. */
    dadoDeBaja?: boolean;
    estudiante?: {
        nombre?: string | null;
        apellidoPaterno?: string | null;
        foto_perfil_url?: string | null;
        carrera?: { nombre?: string | null } | null;
    } | null;
    empresa?: { nombre_comercial?: string | null; logo_url?: string | null } | null;
};

// RN-GEN-05: el servidor marca `noDisponible` al autor que ya no se muestra (sin estudiante ni empresa).
function nombreDelAutor(perfil: AutorComentario | null | undefined): string {
    if (perfil?.dadoDeBaja) return ESTUDIANTE_DADO_DE_BAJA;
    if (perfil?.noDisponible) return USUARIO_NO_DISPONIBLE;
    if (perfil?.empresa) return perfil.empresa.nombre_comercial || "Empresa";
    return `${perfil?.estudiante?.nombre || "Usuario"} ${perfil?.estudiante?.apellidoPaterno || ""}`.trim();
}

async function fetchComentariosPage(args: {
    publicacionId: number;
    cursor?: number | null;
}): Promise<{ comentarios: RaizAPI[]; siguienteCursor: number | null }> {
    const res = await obtenerComentariosPublicacionAction({
        publicacionId: args.publicacionId,
        cursor: args.cursor ?? undefined,
        limite: PAGE_SIZE,
    });
    return {
        comentarios: res.comentarios as RaizAPI[],
        siguienteCursor: res.siguienteCursor ?? null,
    };
}

export default function SeccionComentarios({
    publicacionId,
    onComentarioAgregado,
    onComentarioEliminado
}: SeccionComentariosProps) {
    const queryClient = useQueryClient();
    const QUERY_KEY = ["comentarios", publicacionId] as const;

    const [texto, setTexto] = useState("");
    const [parentIdForm, setParentIdForm] = useState<number | null>(null);
    const [textoRespuesta, setTextoRespuesta] = useState("");
    const [error, setError] = useState<string | null>(null);

    const [respuestasExtra, setRespuestasExtra] = useState<Record<number, RespuestaAPI[]>>({});
    const [cursoresHilo, setCursoresHilo] = useState<Record<number, number | null>>({});
    const [cargandoHilo, setCargandoHilo] = useState<Record<number, boolean>>({});
    const [hilosTerminados, setHilosTerminados] = useState<Record<number, boolean>>({});

    const query = useInfiniteQuery({
        queryKey: QUERY_KEY,
        queryFn: ({ pageParam }) => fetchComentariosPage({ publicacionId, cursor: pageParam }),
        initialPageParam: null as number | null,
        getNextPageParam: (lastPage) => lastPage.siguienteCursor,
        staleTime: 10_000,
        enabled: typeof window !== "undefined",
    });

    const comentarios = query.data?.pages.flatMap(p => p.comentarios) ?? [];
    const cargando = query.isLoading;
    const cargandoMas = query.isFetchingNextPage;

    const cargarMasRespuestas = async (raizId: number) => {
        if (cargandoHilo[raizId] || hilosTerminados[raizId]) return;
        setCargandoHilo(prev => ({ ...prev, [raizId]: true }));
        try {
            // HZ-138: la primera vez empieza después de la última respuesta visible, no desde la primera
            const visibles = [...(comentarios.find((c) => c.id === raizId)?.respuestas ?? []), ...(respuestasExtra[raizId] ?? [])];
            const cursorActual = cursoresHilo[raizId] ?? visibles[visibles.length - 1]?.id;
            const res = await obtenerMasRespuestasHiloAction({
                parentId: raizId,
                publicacionId,
                cursor: cursorActual,
                limite: RESPUESTAS_POR_PAGINA,
            });
            if (!res.success) {
                setError(res.error || "No se pudieron cargar más respuestas.");
                return;
            }
            const yaVisibles = new Set(visibles.map((r) => r.id));
            setRespuestasExtra(prev => ({
                ...prev,
                [raizId]: [...(prev[raizId] ?? []), ...(res.respuestas as RespuestaAPI[]).filter((r) => !yaVisibles.has(r.id))],
            }));
            setCursoresHilo(prev => ({ ...prev, [raizId]: res.siguienteCursor }));
            if (!res.siguienteCursor) {
                setHilosTerminados(prev => ({ ...prev, [raizId]: true }));
            }
        } finally {
            setCargandoHilo(prev => ({ ...prev, [raizId]: false }));
        }
    };

    const crearMutation = useMutation({
        mutationFn: async (input: { contenido: string; parentId?: number | null }) => {
            const res = await crearComentarioAction({
                publicacionId,
                contenido: input.contenido,
                parentId: input.parentId ?? null,
            });
            if (!res.success) throw new Error(res.error || "No se pudo publicar el comentario.");
            return res.comentario as RespuestaAPI;
        },
        onSuccess: (nuevo) => {
            setError(null);
            if (nuevo.parentId === null) {
                queryClient.setQueryData(QUERY_KEY, (oldData: typeof query.data | undefined) => {
                    if (!oldData) return oldData;
                    return {
                        ...oldData,
                        pages: oldData.pages.map((page, idx) =>
                            idx === oldData.pages.length - 1
                                ? { ...page, comentarios: [...page.comentarios, { ...nuevo, respuestas: [] } as RaizAPI] }
                                : page
                        ),
                    };
                });
                setTexto("");
            } else {
                const parentId = nuevo.parentId!;
                setParentIdForm(null);
                setTextoRespuesta("");
                queryClient.setQueryData(QUERY_KEY, (oldData: typeof query.data | undefined) => {
                    if (!oldData) return oldData;
                    return {
                        ...oldData,
                        pages: oldData.pages.map(page => ({
                            ...page,
                            comentarios: page.comentarios.map(c =>
                                c.id === parentId
                                    ? {
                                        ...c,
                                        respuestas: [...c.respuestas, nuevo],
                                        totalRespuestas: (c.totalRespuestas ?? c.respuestas.length) + 1,
                                        respuestasRestantes: Math.max(0, (c.respuestasRestantes ?? 0)),
                                    }
                                    : c
                            ),
                        })),
                    };
                });
                // HZ-137: la respuesta nueva va solo en los datos de la consulta; `respuestasExtra` es para las páginas de
                // «Ver más respuestas». Antes se agregaba en los dos lados y se veía duplicada hasta recargar.
                setHilosTerminados(prev => ({ ...prev, [parentId]: false }));
            }
            if (onComentarioAgregado) onComentarioAgregado();
        },
        onError: (err: Error) => {
            setError(err.message);
        },
    });

    const eliminarMutation = useMutation({
        mutationFn: async (comentarioId: number) => {
            const res = await eliminarComentarioAction({ comentarioId });
            if (!res.success) throw new Error(res.error || "No se pudo eliminar.");
            return { comentarioId, eliminados: res.eliminados ?? 1 };
        },
        onSuccess: ({ comentarioId, eliminados }) => {
            // La raíz de la respuesta borrada (en la primera página o en «Ver más»): su «N respuestas» baja en 1
            const raizDeRespuesta = comentarios.find((c) =>
                c.respuestas.some((r) => r.id === comentarioId) || (respuestasExtra[c.id] ?? []).some((r) => r.id === comentarioId),
            )?.id;
            queryClient.setQueryData(QUERY_KEY, (oldData: typeof query.data | undefined) => {
                if (!oldData) return oldData;
                return {
                    ...oldData,
                    pages: oldData.pages.map(page => ({
                        ...page,
                        comentarios: page.comentarios.map(c => {
                            if (c.id === comentarioId) {
                                return { ...c, activo: false };
                            }
                            if (c.id === raizDeRespuesta) {
                                return {
                                    ...c,
                                    respuestas: c.respuestas.filter(r => r.id !== comentarioId),
                                    totalRespuestas: Math.max(0, (c.totalRespuestas ?? c.respuestas.length) - 1),
                                };
                            }
                            return c;
                        }),
                    })),
                };
            });
            setRespuestasExtra(prev => {
                const next: Record<number, RespuestaAPI[]> = {};
                for (const [key, list] of Object.entries(prev)) {
                    next[Number(key)] = list.filter(r => r.id !== comentarioId);
                }
                return next;
            });
            if (onComentarioEliminado) onComentarioEliminado(eliminados);
        },
        onError: (err: Error) => {
            toast.error(err.message);
        },
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const limpio = texto.trim();
        if (!limpio || crearMutation.isPending) return;
        crearMutation.mutate({ contenido: limpio, parentId: null });
    };

    const handleEnviarRespuesta = (parentId: number) => {
        const limpio = textoRespuesta.trim();
        if (!limpio || crearMutation.isPending) return;
        crearMutation.mutate({ contenido: limpio, parentId });
    };

    const eliminando = (comentarioId: number) => eliminarMutation.isPending && eliminarMutation.variables === comentarioId;

    function renderCabeceraAutor(perfil: AutorComentario) {
        const esEmpresa = !!perfil.empresa;
        const nombre = nombreDelAutor(perfil);
        const subtitulo = perfil.noDisponible
            ? null
            : esEmpresa
                ? "Empresa Verificada"
                : perfil.estudiante?.carrera?.nombre || "Estudiante UTCH";
        const avatar = esEmpresa ? perfil.empresa?.logo_url : perfil.estudiante?.foto_perfil_url;

        // min-w-0 y max-w-full: en celular, una carrera de nombre largo se recorta en lugar de empujar «Reportar» y
        // «Eliminar» fuera de la pantalla
        return (
            <div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap min-w-0">
                <div className="w-6 h-6 rounded-lg bg-teal-100 dark:bg-teal-900 text-teal-800 dark:text-teal-200 flex items-center justify-center shrink-0 overflow-hidden font-bold text-[10px]">
                    {avatar ? (
                        <img src={avatar} alt={nombre} className="w-full h-full object-cover" />
                    ) : esEmpresa ? (
                        <Building2 className="w-3 h-3" />
                    ) : (
                        <User className="w-3 h-3" />
                    )}
                </div>
                <span className="font-bold text-stone-900 dark:text-stone-100 text-[11px] truncate max-w-full">
                    {nombre}
                </span>
                {subtitulo && (
                    <span className="text-[10px] text-stone-400 truncate max-w-full">
                        · {subtitulo}
                    </span>
                )}
            </div>
        );
    }

    return (
        <div className="mt-4 pt-4 border-t border-stone-100 dark:border-stone-800 space-y-4">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                    type="text"
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    placeholder="Escribe un comentario profesional..."
                    maxLength={500}
                    disabled={crearMutation.isPending}
                    className="flex-1 px-4 py-2 text-xs sm:text-sm rounded-xl border border-stone-200 dark:border-stone-700 dark:bg-stone-800 focus:outline-none focus:ring-2 focus:ring-teal-500 font-medium"
                />
                <button
                    type="submit"
                    aria-label="Enviar comentario"
                    disabled={crearMutation.isPending || !texto.trim()}
                    className="p-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-40 shrink-0 shadow-sm"
                >
                    {crearMutation.isPending && !parentIdForm ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
            </form>

            {error && (
                <div className="p-2.5 bg-red-50 text-red-700 rounded-xl text-xs flex items-center gap-2 border border-red-100">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {cargando ? (
                <div className="py-4 text-center text-stone-400 flex items-center justify-center gap-2 text-xs">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                    <span>Cargando comentarios...</span>
                </div>
            ) : comentarios.length === 0 ? (
                <p className="text-xs text-stone-400 italic py-2 text-center">
                    Sé el primero en comentar esta publicación.
                </p>
            ) : (
                <div className="space-y-3">
                    {comentarios.map(c => {
                        if (c.activo === false) return null;
                        const perfil = c.autorPerfil;
                        const nombreAutor = nombreDelAutor(perfil);
                        const respuestasIniciales = c.respuestas;
                        const respuestasCargadas = respuestasExtra[c.id] ?? [];
                        const respuestasAMostrar = [...respuestasIniciales, ...respuestasCargadas];
                        const restantesServidor = c.respuestasRestantes ?? 0;
                        const tieneCursor = cursoresHilo[c.id] != null && !hilosTerminados[c.id];
                        const mostrarBotonCargar = restantesServidor > 0 && (tieneCursor || cursoresHilo[c.id] == null);

                        return (
                            <div key={c.id} className="space-y-2">
                                <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-100 dark:border-stone-800 text-xs">
                                    <div className="w-8 h-8 rounded-xl bg-teal-100 dark:bg-teal-900 text-teal-800 dark:text-teal-200 flex items-center justify-center shrink-0 overflow-hidden font-bold text-[11px]">
                                        {perfil.empresa?.logo_url || perfil.estudiante?.foto_perfil_url ? (
                                            <img
                                                src={perfil.empresa?.logo_url || perfil.estudiante?.foto_perfil_url || undefined}
                                                alt={nombreAutor}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : perfil.empresa ? (
                                            <Building2 className="w-4 h-4" />
                                        ) : (
                                            <User className="w-4 h-4" />
                                        )}
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            {renderCabeceraAutor(perfil)}
                                            <div className="flex items-center gap-1 shrink-0">
                                                {!c.esMio && (
                                                    <ModalReportar
                                                        tipoDestino="COMENTARIO"
                                                        targetId={c.id}
                                                        tituloElemento={`Comentario de ${nombreAutor}`}
                                                    />
                                                )}
                                                {c.puedeEliminar && (
                                                    <BotonEliminarComentario
                                                        elemento="comentario"
                                                        pendiente={eliminando(c.id)}
                                                        onConfirmar={() => eliminarMutation.mutate(c.id)}
                                                    />
                                                )}
                                            </div>
                                        </div>

                                        <p className="mt-1 text-stone-700 dark:text-stone-300 font-medium whitespace-pre-wrap leading-relaxed">
                                            {c.contenido}
                                        </p>

                                        <div className="flex items-center gap-3 mt-1.5">
                                            <span className="text-[10px] text-stone-400">
                                                {formatearInstante(c.createdAt, "diaMesHora")}
                                            </span>
                                            {!perfil.noDisponible && (
                                                <button
                                                    type="button"
                                                    onClick={() => setParentIdForm(parentIdForm === c.id ? null : c.id)}
                                                    className="text-[10px] font-bold text-teal-700 dark:text-teal-400 hover:underline"
                                                >
                                                    Responder
                                                </button>
                                            )}
                                            {c.totalRespuestas !== undefined && c.totalRespuestas > 0 && (
                                                <span className="text-[10px] text-stone-400">
                                                    · {c.totalRespuestas} respuesta{c.totalRespuestas !== 1 ? "s" : ""}
                                                </span>
                                            )}
                                        </div>

                                        {parentIdForm === c.id && (
                                            <div className="mt-2 flex items-center gap-2">
                                                <CornerDownRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                                                <input
                                                    type="text"
                                                    value={textoRespuesta}
                                                    onChange={(e) => setTextoRespuesta(e.target.value)}
                                                    placeholder={`Responder a ${nombreAutor}...`}
                                                    maxLength={500}
                                                    disabled={crearMutation.isPending}
                                                    className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-stone-200 dark:border-stone-700 dark:bg-stone-900 focus:outline-none focus:ring-2 focus:ring-teal-500 font-medium"
                                                    autoFocus
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleEnviarRespuesta(c.id)}
                                                    aria-label="Enviar respuesta"
                                                    disabled={crearMutation.isPending || !textoRespuesta.trim()}
                                                    className="p-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-40 shrink-0"
                                                >
                                                    {crearMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => { setParentIdForm(null); setTextoRespuesta(""); }}
                                                    aria-label="Cancelar respuesta"
                                                    className="p-1.5 text-stone-400 hover:text-stone-700 transition-colors shrink-0"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {respuestasAMostrar.length > 0 && (
                                    <div className="ml-8 space-y-2 border-l-2 border-stone-100 dark:border-stone-800 pl-3">
                                        {respuestasAMostrar.map(r => (
                                            <div key={r.id} className="flex flex-col gap-0.5 p-2.5 rounded-xl bg-stone-50/60 dark:bg-stone-900/40 border border-stone-100/60 dark:border-stone-800/60 text-xs">
                                                {/* El autor arriba y el texto abajo: en celular el texto tiene todo el ancho */}
                                                {renderCabeceraAutor(r.autorPerfil)}
                                                <div className="w-full min-w-0">
                                                    <div className="flex items-center justify-between gap-2 mt-1">
                                                        <p className="text-stone-700 dark:text-stone-300 font-medium whitespace-pre-wrap leading-relaxed flex-1">
                                                            {r.contenido}
                                                        </p>
                                                        <div className="flex items-center gap-1 shrink-0">
                                                            {!r.esMio && (
                                                                <ModalReportar
                                                                    tipoDestino="COMENTARIO"
                                                                    targetId={r.id}
                                                                    tituloElemento={`Respuesta de ${nombreDelAutor(r.autorPerfil)}`}
                                                                />
                                                            )}
                                                            {r.puedeEliminar && (
                                                                <BotonEliminarComentario
                                                                    elemento="respuesta"
                                                                    pendiente={eliminando(r.id)}
                                                                    onConfirmar={() => eliminarMutation.mutate(r.id)}
                                                                />
                                                            )}
                                                        </div>
                                                    </div>
                                                    <span className="text-[10px] text-stone-400 mt-1 block">
                                                        {formatearInstante(r.createdAt, "diaMesHora")}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}

                                        {mostrarBotonCargar && (
                                            <button
                                                type="button"
                                                onClick={() => cargarMasRespuestas(c.id)}
                                                disabled={cargandoHilo[c.id]}
                                                className="text-[11px] font-bold text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-50 inline-flex items-center gap-1"
                                            >
                                                {cargandoHilo[c.id] ? (
                                                    <>
                                                        <Loader2 className="w-3 h-3 animate-spin" /> Cargando...
                                                    </>
                                                ) : (
                                                    <>Ver {restantesServidor} respuesta{restantesServidor !== 1 ? "s" : ""} más</>
                                                )}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {query.hasNextPage && !cargando && (
                <button
                    onClick={() => query.fetchNextPage()}
                    disabled={cargandoMas}
                    className="w-full py-2 text-xs font-bold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 rounded-xl transition-colors disabled:opacity-50"
                >
                    {cargandoMas ? "Cargando..." : "Cargar más comentarios"}
                </button>
            )}
        </div>
    );
}
