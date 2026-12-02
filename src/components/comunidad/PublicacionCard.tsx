"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Heart, Building2, Briefcase, Trash2, ShieldCheck, Clock, MessageSquare, User, Share2, Link as LinkIcon, Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import { establecerReaccionAction, retirarPublicacionAction, compartirPublicacionAction } from "@/actions/comunidad/publicaciones";
import { JobyConfirmDialog } from "@/components/joby";
import ModalReportar from "./ModalReportar";
import SeccionComentarios from "./SeccionComentarios";
import { TarjetaLogroPublicacion } from "./TarjetaLogroPublicacion";
import { encodeId } from "@/lib/hash";
import { formatearInstante } from "@/lib/fechasChetumal";
import { etiquetaContrato, etiquetaModalidad } from "@/lib/etiquetasVacante";

interface PublicacionCardProps {
    publicacion: {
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
            /** RN-GEN-03 (HZ-76): su enlace firmado `/p/<enlace>`, solo si compartió su perfil. */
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
    };
    onRetirada?: (id: number) => void;
    /** RN-EMP-14: en la vista previa de un perfil que no es público no se reporta ni se comparte. */
    soloLectura?: boolean;
}

export default function PublicacionCard({ publicacion, onRetirada, soloLectura = false }: PublicacionCardProps) {
    const [dioLike, setDioLike] = useState(publicacion.dioLike);
    const [likes, setLikes] = useState(publicacion.conteoLikes);
    const [comentariosCount, setComentariosCount] = useState(publicacion.conteoComentarios || 0);
    const [mostrarComentarios, setMostrarComentarios] = useState(false);
    const [reaccionando, setReaccionando] = useState(false);
    const [retirando, setRetirando] = useState(false);
    const [confirmarRetiro, setConfirmarRetiro] = useState(false);
    const [compartirAbierto, setCompartirAbierto] = useState(false);
    const [linkCopiado, setLinkCopiado] = useState(false);

    const esEmpresa = !!publicacion.empresa;
    const autorNombre = esEmpresa
        ? publicacion.empresa?.nombre_comercial
        : `${publicacion.autorEstudiante?.nombre || "Estudiante"} ${publicacion.autorEstudiante?.apellidoPaterno || ""}`.trim();
    // La insignia «Validada» de la empresa sale aparte y solo si está aprobada (RN-EMP-14); esto es la carrera del estudiante
    const autorSubtitulo = publicacion.autorEstudiante?.carrera?.nombre || "Comunidad Universitaria";
    const autorAvatar = esEmpresa ? publicacion.empresa?.logo_url : publicacion.autorEstudiante?.foto_perfil_url;

    const handleLike = async () => {
        if (reaccionando) return;
        const nuevoEstado = !dioLike;
        setDioLike(nuevoEstado);
        setLikes(prev => nuevoEstado ? prev + 1 : Math.max(0, prev - 1));
        setReaccionando(true);

        const res = await establecerReaccionAction({
            publicacionId: publicacion.id,
            meGusta: nuevoEstado,
        });

        setReaccionando(false);
        if (res.error) {
            setDioLike(!nuevoEstado);
            setLikes(prev => !nuevoEstado ? prev + 1 : Math.max(0, prev - 1));
            toast.error(res.error);
        }
    };

    const handleRetirar = async () => {
        setRetirando(true);

        const res = await retirarPublicacionAction({
            publicacionId: publicacion.id,
        });

        setRetirando(false);
        setConfirmarRetiro(false);
        if (res.error) {
            toast.error(res.error);
        } else {
            toast.success("Publicación retirada.");
            if (onRetirada) onRetirada(publicacion.id);
        }
    };

    const urlPublica = typeof window !== "undefined"
        ? `${window.location.origin}/comunidad?pub=${publicacion.id}`
        : `/comunidad?pub=${publicacion.id}`;

    const textoCompartir = (publicacion.contenido || "").slice(0, 140);

    async function registrarCompartido(plataforma: "LINK_COPIADO" | "WHATSAPP" | "FACEBOOK" | "X" | "EMAIL" | "NATIVE_SHARE" | "OTRO") {
        const res = await compartirPublicacionAction({ publicacionId: publicacion.id, plataforma });
        if (res?.error) toast.error(res.error);
    }

    async function handleCopiarLink() {
        try {
            await navigator.clipboard.writeText(urlPublica);
            setLinkCopiado(true);
            setTimeout(() => setLinkCopiado(false), 2000);
            await registrarCompartido("LINK_COPIADO");
            toast.success("Enlace copiado al portapapeles.");
        } catch {
            toast.error("No se pudo copiar el enlace.");
        }
    }

    function handleWhatsApp() {
        const url = `https://wa.me/?text=${encodeURIComponent(textoCompartir + " — " + urlPublica)}`;
        window.open(url, "_blank", "noopener,noreferrer");
        registrarCompartido("WHATSAPP");
        setCompartirAbierto(false);
    }

    function handleFacebook() {
        const url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(urlPublica)}`;
        window.open(url, "_blank", "noopener,noreferrer");
        registrarCompartido("FACEBOOK");
        setCompartirAbierto(false);
    }

    function handleX() {
        const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(textoCompartir)}&url=${encodeURIComponent(urlPublica)}`;
        window.open(url, "_blank", "noopener,noreferrer");
        registrarCompartido("X");
        setCompartirAbierto(false);
    }

    function handleEmail() {
        const subject = "Publicación de Joby";
        const body = `${textoCompartir}\n\n${urlPublica}`;
        window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        registrarCompartido("EMAIL");
        setCompartirAbierto(false);
    }

    async function handleNativeShare() {
        if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
            try {
                await navigator.share({ title: "Publicación en Joby", text: textoCompartir, url: urlPublica });
                await registrarCompartido("NATIVE_SHARE");
            } catch (err: any) {
                if (err?.name !== "AbortError") toast.error("No se pudo compartir.");
            }
        } else {
            await handleCopiarLink();
        }
        setCompartirAbierto(false);
    }

    const fechaFormateada = formatearInstante(publicacion.createdAt, "corta");

    return (
        <article className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-md transition-all">
            {/* Cabecera del Autor */}
            <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-800 flex items-center justify-center shrink-0 border border-stone-200 dark:border-stone-700">
                        {autorAvatar ? (
                            <Image
                                src={autorAvatar}
                                alt={autorNombre || "Avatar"}
                                width={44}
                                height={44}
                                // El logo de la empresa llega por su dirección con `?v=` (HZ-133), que el optimizador de
                                // Next rechaza; antes era un `data:` y ya se mostraba sin optimizar
                                unoptimized
                                className="w-full h-full object-cover"
                            />
                        ) : esEmpresa ? (
                            <Building2 className="w-5 h-5 text-stone-400" />
                        ) : (
                            <User className="w-5 h-5 text-teal-600" />
                        )}
                    </div>
                    <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {esEmpresa ? (
                                <Link
                                    href={`/perfil-publico-empresa/${encodeId(publicacion.empresa?.id)}`}
                                    className="font-semibold text-stone-900 dark:text-stone-100 hover:text-teal-600 dark:hover:text-teal-400 transition-colors text-sm sm:text-base"
                                >
                                    {autorNombre}
                                </Link>
                            ) : publicacion.autorEstudiante?.enlacePerfil ? (
                                <Link
                                    href={`/p/${publicacion.autorEstudiante.enlacePerfil}`}
                                    className="font-semibold text-stone-900 dark:text-stone-100 hover:text-teal-600 dark:hover:text-teal-400 transition-colors text-sm sm:text-base"
                                >
                                    {autorNombre}
                                </Link>
                            ) : (
                                <span className="font-semibold text-stone-900 dark:text-stone-100 text-sm sm:text-base">
                                    {autorNombre}
                                </span>
                            )}

                            {esEmpresa && publicacion.empresa?.estatus_verificacion === "APROBADA" && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 px-1.5 py-0.5 rounded border border-teal-200 dark:border-teal-800" title="Empresa Validada por Joby">
                                    <ShieldCheck className="w-3 h-3 text-teal-600" />
                                    <span>Validada</span>
                                </span>
                            )}

                            {!esEmpresa && (
                                <span className="text-[10px] font-medium bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 px-1.5 py-0.5 rounded">
                                    {autorSubtitulo}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-stone-400 mt-0.5">
                            <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {fechaFormateada}
                            </span>
                            <span>•</span>
                            <span className="capitalize">{publicacion.audiencia === "PUBLICA" ? "Público" : "Comunidad Joby"}</span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {/* La publicación propia se retira, no se reporta */}
                    {!soloLectura && !publicacion.esMio && (
                        <ModalReportar
                            tipoDestino="PUBLICACION"
                            targetId={publicacion.id}
                            tituloElemento={`Publicación de ${autorNombre}`}
                        />
                    )}
                    {publicacion.esMio && (
                        <>
                            <button
                                type="button"
                                onClick={() => setConfirmarRetiro(true)}
                                disabled={retirando}
                                className="p-1.5 text-stone-400 hover:text-red-600 dark:hover:text-red-400 transition-colors rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
                                title="Retirar publicación"
                                aria-label="Retirar publicación"
                            >
                                <Trash2 className="w-4 h-4" />
                            </button>
                            <JobyConfirmDialog
                                open={confirmarRetiro}
                                onOpenChange={setConfirmarRetiro}
                                title="¿Retirar esta publicación?"
                                description="Dejará de verse en el muro de la comunidad."
                                confirmLabel="Retirar"
                                loading={retirando}
                                onConfirm={handleRetirar}
                            />
                        </>
                    )}
                </div>
            </div>

            {/* Contenido Principal */}
            <p className="text-stone-800 dark:text-stone-200 text-sm sm:text-base leading-relaxed whitespace-pre-line mb-4">
                {publicacion.contenido}
            </p>

            {/* Tarjeta de Vacante Adjunta (si existe) */}
            {publicacion.vacante && esEmpresa && (
                <div className="mb-4 bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-xl p-4 hover:border-teal-300 dark:hover:border-teal-800 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                            <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 uppercase tracking-wider flex items-center gap-1">
                                <Briefcase className="w-3.5 h-3.5" />
                                Vacante Oportunidad
                            </span>
                            <h4 className="font-semibold text-stone-900 dark:text-stone-100 text-sm sm:text-base">
                                {publicacion.vacante.titulo}
                            </h4>
                            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 flex-wrap">
                                <span>{etiquetaContrato(publicacion.vacante.tipo_contrato)}</span>
                                <span>•</span>
                                <span>{etiquetaModalidad(publicacion.vacante.modalidad)}</span>
                            </div>
                        </div>

                        <div>
                            {publicacion.vacante.disponible ? (
                                <Link
                                    href={`/perfil-publico-empresa/${encodeId(publicacion.empresa?.id)}?vacante=${encodeId(publicacion.vacante.id)}`}
                                    className="inline-flex items-center px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors shrink-0"
                                >
                                    Ver Vacante
                                </Link>
                            ) : (
                                <span className="inline-flex items-center px-2.5 py-1 text-xs font-medium text-stone-500 bg-stone-200 dark:bg-stone-800 rounded-lg">
                                    Vacante Concluida
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Tarjeta de Logro / Experiencia Confirmada (Fase 4) */}
            {publicacion.experiencia && (
                <TarjetaLogroPublicacion experiencia={publicacion.experiencia} />
            )}

            {/* Acciones Inferiores (Likes y Comentarios) */}
            <div className="flex items-center justify-between pt-3 border-t border-stone-100 dark:border-stone-800/60">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={handleLike}
                        disabled={reaccionando}
                        className={`inline-flex items-center gap-2 text-xs sm:text-sm font-medium px-3 py-1.5 rounded-lg transition-all ${
                            dioLike
                                ? "text-rose-600 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-400 font-semibold"
                                : "text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
                        }`}
                    >
                        <Heart className={`w-4 h-4 transition-transform active:scale-125 ${dioLike ? "fill-current text-rose-600 dark:text-rose-400" : ""}`} />
                        <span>{likes}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setMostrarComentarios(prev => !prev)}
                        className={`inline-flex items-center gap-2 text-xs sm:text-sm font-medium px-3 py-1.5 rounded-lg transition-all ${
                            mostrarComentarios
                                ? "text-teal-700 bg-teal-50 dark:bg-teal-950/40 font-semibold"
                                : "text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
                        }`}
                    >
                        <MessageSquare className="w-4 h-4" />
                        <span>{comentariosCount}</span>
                        <span className="hidden sm:inline">comentario{comentariosCount !== 1 ? "s" : ""}</span>
                    </button>

                    {!soloLectura && (
                    <Popover open={compartirAbierto} onOpenChange={setCompartirAbierto}>
                        <PopoverTrigger asChild>
                            <button
                                type="button"
                                className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium px-3 py-1.5 rounded-lg text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-all"
                            >
                                <Share2 className="w-4 h-4" />
                                <span className="hidden sm:inline">Compartir</span>
                            </button>
                        </PopoverTrigger>
                        <PopoverContent align="end" sideOffset={6} className="w-56 p-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                            <div className="flex flex-col gap-1">
                                <button
                                    type="button"
                                    onClick={handleWhatsApp}
                                    className="w-full text-left px-3 py-2 text-xs font-semibold rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-2"
                                >
                                    <span className="text-base">💬</span> WhatsApp
                                </button>
                                <button
                                    type="button"
                                    onClick={handleFacebook}
                                    className="w-full text-left px-3 py-2 text-xs font-semibold rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-2"
                                >
                                    <span className="text-base">📘</span> Facebook
                                </button>
                                <button
                                    type="button"
                                    onClick={handleX}
                                    className="w-full text-left px-3 py-2 text-xs font-semibold rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-2"
                                >
                                    <span className="text-base">✕</span> X (Twitter)
                                </button>
                                <button
                                    type="button"
                                    onClick={handleEmail}
                                    className="w-full text-left px-3 py-2 text-xs font-semibold rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-2"
                                >
                                    <span className="text-base">✉️</span> Email
                                </button>
                                <button
                                    type="button"
                                    onClick={handleNativeShare}
                                    className="w-full text-left px-3 py-2 text-xs font-semibold rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-2"
                                >
                                    <Share2 className="w-3.5 h-3.5" /> Compartir nativo
                                </button>
                                <button
                                    type="button"
                                    onClick={handleCopiarLink}
                                    className="w-full text-left px-3 py-2 text-xs font-semibold rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-2"
                                >
                                    {linkCopiado ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <LinkIcon className="w-3.5 h-3.5" />}
                                    {linkCopiado ? "¡Copiado!" : "Copiar enlace"}
                                </button>
                            </div>
                        </PopoverContent>
                    </Popover>
                    )}
                </div>

                <div className="text-xs text-stone-400">
                    Joby Comunidad
                </div>
            </div>

            {/* Desplegable de Comentarios */}
            {mostrarComentarios && (
                <SeccionComentarios
                    publicacionId={publicacion.id}
                    onComentarioAgregado={() => setComentariosCount(prev => prev + 1)}
                    onComentarioEliminado={(eliminados) => setComentariosCount(prev => Math.max(0, prev - eliminados))}
                />
            )}
        </article>
    );
}

