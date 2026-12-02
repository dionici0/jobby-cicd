"use client";

import { useState } from "react";
import type { InfiniteData } from "@tanstack/react-query";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, Building2, Users, RefreshCw, Loader2, MessageSquareOff } from "lucide-react";
import PublicacionCard from "./PublicacionCard";
import { obtenerMuroComunidadAction } from "@/actions/comunidad/publicaciones";
import { CLAVE_MURO } from "./claveMuro";

interface PublicacionItem {
    id: number;
    contenido: string;
    audiencia: string;
    createdAt: Date | string;
    empresa?: {
        id: number;
        nombre_comercial: string;
        logo_url: string | null;
        estatus_verificacion: string;
    } | null;
    autorEstudiante?: {
        id: number;
        nombre: string;
        apellidoPaterno: string;
        foto_perfil_url: string | null;
        carrera?: { nombre: string };
        enlacePerfil?: string | null;
    } | null;
    vacante: {
        id: number;
        titulo: string;
        modalidad: string;
        tipo_contrato: string;
        estatus: string;
        disponible: boolean;
    } | null;
    experiencia?: any;
    conteoLikes: number;
    conteoComentarios?: number;
    dioLike: boolean;
    esMio: boolean;
}

type Filtro = "TODO" | "SIGUIENDO" | "EMPRESAS";

interface MuroClientProps {
    publicacionesIniciales: PublicacionItem[];
    siguienteCursorInicial: number | null;
    filtroInicial?: Filtro;
}

const PAGE_SIZE = 10;

type PaginaMuro = { publicaciones: PublicacionItem[]; siguienteCursor: number | null };

async function fetchMuroPage(args: { filtro: Filtro; cursor?: number | null }): Promise<PaginaMuro> {
    const res = await obtenerMuroComunidadAction({
        filtro: args.filtro,
        cursor: args.cursor ?? undefined,
        limite: PAGE_SIZE,
    });
    if (res.error || !res.publicaciones) {
        throw new Error(res.error || "Error al cargar muro");
    }
    return {
        publicaciones: res.publicaciones,
        siguienteCursor: res.siguienteCursor ?? null,
    };
}

export default function MuroClient({
    publicacionesIniciales,
    siguienteCursorInicial,
    filtroInicial = "TODO",
}: MuroClientProps) {
    const [filtro, setFiltro] = useState<Filtro>(filtroInicial);
    // Cuándo llegaron los datos del servidor: si la caché se borra y se vuelven a usar, ya cuentan como viejos y se piden
    const [montadoEn] = useState(() => Date.now());
    const queryClient = useQueryClient();
    const QUERY_KEY = [CLAVE_MURO, filtro] as const;

    // La primera página ya viene de la página del servidor: se muestra sin volver a pedirla. Al publicar, el modal
    // invalida CLAVE_MURO y el muro se vuelve a pedir con la publicación nueva.
    const query = useInfiniteQuery({
        queryKey: QUERY_KEY,
        queryFn: ({ pageParam }) => fetchMuroPage({ filtro, cursor: pageParam }),
        initialPageParam: null as number | null,
        getNextPageParam: (lastPage) => lastPage.siguienteCursor,
        initialData: filtro === filtroInicial
            ? { pages: [{ publicaciones: publicacionesIniciales, siguienteCursor: siguienteCursorInicial }], pageParams: [null] }
            : undefined,
        initialDataUpdatedAt: montadoEn,
        staleTime: 15_000,
    });

    const cambiarFiltro = (nuevoFiltro: Filtro) => {
        if (nuevoFiltro === filtro) return;
        setFiltro(nuevoFiltro);
    };

    // Se quita de todas las pestañas del muro, no solo de la abierta
    const handlePublicacionRetirada = (id: number) => {
        queryClient.setQueriesData<InfiniteData<PaginaMuro>>({ queryKey: [CLAVE_MURO] }, (oldData) => {
            if (!oldData) return oldData;
            return {
                ...oldData,
                pages: oldData.pages.map(page => ({
                    ...page,
                    publicaciones: page.publicaciones.filter(p => p.id !== id),
                })),
            };
        });
    };

    const publicaciones = query.data?.pages.flatMap(p => p.publicaciones) ?? [];
    const isLoading = query.isLoading;
    const isLoadingMore = query.isFetchingNextPage;
    const hasNextPage = query.hasNextPage;
    const errorAlCargar = query.error && !query.data;

    return (
        <div className="space-y-6">
            <div className="flex items-center gap-1.5 p-1 bg-stone-100 dark:bg-stone-800/80 rounded-2xl max-w-fit">
                <button
                    type="button"
                    onClick={() => cambiarFiltro("TODO")}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                        filtro === "TODO"
                            ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm"
                            : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                    }`}
                >
                    <Sparkles className="w-4 h-4 text-teal-600" />
                    <span>Todas</span>
                </button>

                <button
                    type="button"
                    onClick={() => cambiarFiltro("SIGUIENDO")}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                        filtro === "SIGUIENDO"
                            ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm"
                            : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                    }`}
                >
                    <Users className="w-4 h-4 text-teal-600" />
                    <span>Siguiendo</span>
                </button>

                <button
                    type="button"
                    onClick={() => cambiarFiltro("EMPRESAS")}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                        filtro === "EMPRESAS"
                            ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm"
                            : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                    }`}
                >
                    <Building2 className="w-4 h-4 text-teal-600" />
                    <span>Empresas</span>
                </button>
            </div>

            {errorAlCargar ? (
                <div role="alert" className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-8 text-center max-w-md mx-auto space-y-3">
                    <p className="text-sm text-stone-700 dark:text-stone-300">No se pudieron cargar las publicaciones.</p>
                    <button
                        type="button"
                        onClick={() => query.refetch()}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl text-xs sm:text-sm font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800 transition-all"
                    >
                        <RefreshCw className="w-4 h-4 text-teal-600" />
                        <span>Reintentar</span>
                    </button>
                </div>
            ) : isLoading && publicaciones.length === 0 ? (
                <div className="py-16 text-center text-stone-400 flex flex-col items-center justify-center gap-3">
                    <Loader2 className="w-7 h-7 animate-spin text-teal-600" />
                    <p className="text-sm font-medium">Actualizando muro...</p>
                </div>
            ) : publicaciones.length === 0 ? (
                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-12 text-center max-w-md mx-auto space-y-3">
                    <div className="w-12 h-12 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-600 flex items-center justify-center mx-auto">
                        <MessageSquareOff className="w-6 h-6" />
                    </div>
                    <h3 className="font-semibold text-stone-900 dark:text-stone-100 text-base">
                        {filtro === "SIGUIENDO"
                            ? "Aún no sigues a ninguna empresa"
                            : "No hay publicaciones en este momento"}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                        {filtro === "SIGUIENDO"
                            ? "Explora el catálogo de empresas validadas y pulsa «Seguir» para ver sus noticias y convocatorias en esta pestaña."
                            : "Las empresas colaboradoras compartirán aquí convocatorias de prácticas, vacantes y novedades profesionales."}
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {publicaciones.map(pub => (
                        <PublicacionCard
                            key={pub.id}
                            publicacion={pub}
                            onRetirada={handlePublicacionRetirada}
                        />
                    ))}

                    {hasNextPage && (
                        <div className="text-center pt-4">
                            <button
                                type="button"
                                onClick={() => query.fetchNextPage()}
                                disabled={isLoadingMore}
                                className="inline-flex items-center gap-2 px-5 py-2.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl text-xs sm:text-sm font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800 transition-all shadow-sm"
                            >
                                {isLoadingMore ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                                        <span>Cargando más novedades...</span>
                                    </>
                                ) : (
                                    <>
                                        <RefreshCw className="w-4 h-4 text-teal-600" />
                                        <span>Cargar más publicaciones</span>
                                    </>
                                )}
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
