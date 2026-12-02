import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Banknote, Briefcase, Building2, Calendar, Clock, ExternalLink, Info, MapPin, Sparkles } from "lucide-react";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { decodeId, encodeId } from "@/lib/hash";
import { urlDeLaApp } from "@/lib/urlApp";
import { faltantesParaPostular, mensajeFaltaParaPostular } from "@/lib/perfilEstudiante";
import { SELECT_VACANTE_MOVIL, detalleVacanteMovil, recibePostulaciones } from "@/lib/mobile/vacantesMovil";
import { MobileHeader } from "@/components/mobile/MobileHeader";
import { BotonPostularMovil } from "@/components/mobile/vacantes/BotonPostularMovil";
import { strings } from "@/components/mobile/strings";

export const metadata: Metadata = { title: "Vacante" };
export const dynamic = "force-dynamic";

const t = strings.es.vacantes;

function Dato({ icono: Icono, titulo, valor }: { icono: typeof MapPin; titulo: string; valor: string }) {
    return (
        <div className="rounded-2xl border border-border/70 bg-card p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-semibold">
                <Icono className="w-4 h-4 text-primary" aria-hidden />
                <span>{titulo}</span>
            </div>
            <p className="text-sm font-bold text-foreground">{valor}</p>
        </div>
    );
}

function Etiquetas({ titulo, valores }: { titulo: string; valores: string[] }) {
    if (valores.length === 0) return null;
    return (
        <section className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-foreground">{titulo}</h2>
            <div className="flex flex-wrap gap-1.5">
                {valores.map((valor) => (
                    <span key={valor} className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-secondary text-secondary-foreground border border-border/60">{valor}</span>
                ))}
            </div>
        </section>
    );
}

/**
 * DEC-095: el detalle de una vacante en la app. Se ve si recibe postulaciones (las mismas reglas que la acción de
 * postular) o si el estudiante ya se postuló a ella; si no, «no encontrado», como una vacante que no existe.
 */
export default async function VacanteMovilPage({ params }: { params: Promise<{ id: string }> }) {
    const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["ESTUDIANTE"], incluirDetalles: false });
    if (!usuario?.estudiante) redirect("/m/login");

    const vacanteId = decodeId((await params).id);
    if (!vacanteId) notFound();
    const [vacante, postulacion] = await Promise.all([
        prisma.vacante.findUnique({ where: { id: vacanteId }, select: SELECT_VACANTE_MOVIL }),
        prisma.postulacion.findUnique({
            where: { estudianteId_vacanteId: { estudianteId: usuario.estudiante.id, vacanteId } },
            select: { id: true },
        }),
    ]);
    if (!vacante) notFound();
    const ahora = new Date();
    const abierta = recibePostulaciones(vacante, ahora);
    if (!abierta && !postulacion) notFound();

    const detalle = detalleVacanteMovil(vacante, ahora);
    // RN-POS-02: lo que le falta al perfil lo dice antes de abrir el modal; la acción lo vuelve a revisar
    const faltantes = faltantesParaPostular(usuario.estudiante);
    const inicial = detalle.empresaNombre.charAt(0).toUpperCase() || "J";
    // Lo que mide la barra de acción según lo que muestra, para que no tape el final de la página
    const espacioInferior = !postulacion && faltantes.length > 0
        ? "pb-[calc(13rem+env(safe-area-inset-bottom,0px))]"
        : "pb-[calc(11rem+env(safe-area-inset-bottom,0px))]";

    return (
        <div className="flex flex-col flex-1">
            <MobileHeader title={t.detalleTitulo} showBack backHref="/m/vacantes" />
            <main className={`m-page px-4 pt-4 space-y-4 ${espacioInferior}`}>
                <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm space-y-3">
                    <div className="flex items-start gap-3">
                        <div className="w-14 h-14 rounded-2xl border border-border/60 bg-accent text-primary flex items-center justify-center font-bold text-xl shrink-0 overflow-hidden">
                            {detalle.logo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={detalle.logo} alt="" className="w-full h-full object-cover" />
                            ) : (
                                <span aria-hidden>{inicial}</span>
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground truncate">
                                <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
                                <span>{detalle.empresaNombre}</span>
                            </p>
                            <h1 className="text-lg font-bold text-foreground leading-snug mt-1">{detalle.titulo}</h1>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border border-border bg-secondary/60">{detalle.modalidad}</span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-secondary/80 border border-border/50">
                            <Briefcase className="w-3 h-3" aria-hidden />
                            {detalle.contrato}
                        </span>
                    </div>
                </section>

                <div className="grid grid-cols-2 gap-2.5">
                    <Dato icono={Banknote} titulo={t.sueldo} valor={detalle.sueldo ?? t.sueldoNoEspecificado} />
                    <Dato icono={MapPin} titulo={t.ubicacion} valor={detalle.ubicacion ?? t.sinUbicacion} />
                    {detalle.horario && <Dato icono={Clock} titulo={t.horario} valor={detalle.horario} />}
                    {detalle.cierre && <Dato icono={Calendar} titulo={t.cierre} valor={`${detalle.cierre}, ${t.horaChetumal}`} />}
                </div>

                <section className="rounded-2xl border border-border/80 bg-card p-4 space-y-2">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-primary" aria-hidden />
                        {t.descripcion}
                    </h2>
                    <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">{detalle.descripcion}</p>
                </section>
                <Etiquetas titulo={t.habilidades} valores={detalle.habilidades} />
                <Etiquetas titulo={t.idiomas} valores={detalle.idiomas} />
            </main>

            <div className="m-barra-accion bg-background/95 backdrop-blur-md border-t border-border p-3 space-y-2">
                {postulacion ? (
                    <Link href={`/m/postulaciones/${encodeId(postulacion.id)}`} className="m-press w-full h-12 rounded-xl border border-primary/40 bg-primary/10 text-primary font-bold text-sm inline-flex items-center justify-center gap-2">
                        {t.verMiPostulacion}
                    </Link>
                ) : faltantes.length > 0 ? (
                    <>
                        <p className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                            <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
                            {mensajeFaltaParaPostular(faltantes)}
                        </p>
                        {/* Como «Mi perfil» de la app: la edición está en la web y se abre en el navegador */}
                        <a href={`${urlDeLaApp()}/perfil/editar/paso-1`} target="_blank" rel="noopener noreferrer" className="m-press w-full h-11 rounded-xl border border-border bg-card font-bold text-sm inline-flex items-center justify-center gap-2">
                            {t.completarPerfil}
                            <ExternalLink className="w-4 h-4" aria-hidden />
                        </a>
                    </>
                ) : (
                    <BotonPostularMovil
                        vacanteId={vacante.id}
                        vacanteTitulo={detalle.titulo}
                        empresaNombre={detalle.empresaNombre}
                        tipoContrato={vacante.tipo_contrato}
                        tieneCVPerfil={Boolean(usuario.estudiante.cvArchivoId)}
                    />
                )}
                {postulacion && !abierta && <p className="text-center text-xs text-muted-foreground">{t.noRecibe}</p>}
            </div>
        </div>
    );
}
