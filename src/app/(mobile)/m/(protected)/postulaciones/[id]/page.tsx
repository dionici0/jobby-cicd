import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Building2, ChevronRight, FileText, Info, MessageSquare } from "lucide-react";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { decodeId, encodeId } from "@/lib/hash";
import { formatearInstante } from "@/lib/fechasChetumal";
import { SELECT_TARJETA_POSTULACION, aTarjetaPostulacion } from "@/lib/postulaciones/misPostulaciones";
import { MobileHeader } from "@/components/mobile/MobileHeader";
import { EstadoPostulacionChip } from "@/components/mobile/postulaciones/EstadoPostulacionChip";
import { GraciaPostulacion } from "@/components/mobile/postulaciones/GraciaPostulacion";
import { strings } from "@/components/mobile/strings";

export const metadata: Metadata = { title: "Mi postulación" };
export const dynamic = "force-dynamic";

const t = strings.es.postulaciones;

/**
 * DEC-095: el detalle de una postulación propia en la app. Solo se lee si es del estudiante; si no, «no encontrado»,
 * sin decir que existe. Lo que muestra sale de `aTarjetaPostulacion`, como en la web.
 */
export default async function PostulacionMovilPage({ params }: { params: Promise<{ id: string }> }) {
    const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["ESTUDIANTE"], incluirDetalles: false });
    if (!usuario?.estudiante) redirect("/m/login");

    const postulacionId = decodeId((await params).id);
    if (!postulacionId) notFound();
    const leida = await prisma.postulacion.findFirst({
        where: { id: postulacionId, estudianteId: usuario.estudiante.id },
        select: SELECT_TARJETA_POSTULACION,
    });
    if (!leida) notFound();
    const p = aTarjetaPostulacion(leida);
    const { empresa } = p.vacante;
    const inicial = empresa.nombre_comercial.charAt(0).toUpperCase() || "J";

    return (
        <div className="flex flex-col flex-1">
            <MobileHeader title={t.detalleTitulo} showBack backHref="/m/postulaciones" />
            <main className="m-page px-4 pt-4 space-y-4">
                <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm space-y-3">
                    <div className="flex items-start gap-3">
                        <div className="w-12 h-12 rounded-xl border border-border/60 bg-accent text-primary flex items-center justify-center font-bold text-lg shrink-0 overflow-hidden">
                            {empresa.logo_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={empresa.logo_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                                <span aria-hidden>{inicial}</span>
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground truncate">
                                <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
                                <span className="truncate">{empresa.nombre_comercial}</span>
                            </p>
                            <h1 className="text-base font-bold text-foreground leading-snug mt-0.5">{p.vacante.titulo}</h1>
                        </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/40">
                        <EstadoPostulacionChip estatus={p.estatus} />
                        <span className="text-xs text-muted-foreground">
                            {t.enviadaEl} {formatearInstante(p.createdAt, "fechaHora")}
                        </span>
                    </div>
                    {p.avisoEmpresa && (
                        <p className="flex items-start gap-2 text-xs text-muted-foreground">
                            <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
                            {p.avisoEmpresa}
                        </p>
                    )}
                </section>

                <GraciaPostulacion
                    postulacionId={p.id}
                    estatus={p.estatus}
                    editableHasta={p.editableHasta.toISOString()}
                    canceladaConLaCuenta={p.canceladaConLaCuenta}
                />

                {p.mensaje && (
                    <section className="rounded-2xl border border-border/80 bg-card p-4 space-y-1.5">
                        <h2 className="flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-wider">
                            <MessageSquare className="w-3.5 h-3.5" aria-hidden />
                            {p.mensaje.etiqueta || t.mensajeEmpresa}
                        </h2>
                        <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-line">{p.mensaje.texto}</p>
                    </section>
                )}

                {p.envio.urlCV && (
                    <a href={p.envio.urlCV} target="_blank" rel="noopener noreferrer" className="m-press flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card p-4">
                        <span className="flex items-center gap-2.5 text-sm font-bold text-foreground">
                            <FileText className="w-5 h-5 text-primary" aria-hidden />
                            {t.cvEnviado}
                        </span>
                        <span className="text-xs font-bold text-primary">{t.abrirCv}</span>
                    </a>
                )}

                {empresa.disponible && (
                    <Link href={`/m/vacantes/${encodeId(p.vacanteId)}`} className="m-press flex items-center justify-between rounded-2xl border border-border/80 bg-card p-4 text-sm font-bold">
                        {t.verVacante}
                        <ChevronRight className="w-4 h-4 text-muted-foreground" aria-hidden />
                    </Link>
                )}
            </main>
        </div>
    );
}
