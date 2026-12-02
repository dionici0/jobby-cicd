import Link from "next/link";
import { Building2, ChevronRight, Info } from "lucide-react";
import type { PostulacionTarjetaMovil } from "@/lib/mobile/postulacionesMovil";
import { EstadoPostulacionChip } from "./EstadoPostulacionChip";

/** Tarjeta de «Mis postulaciones» en la app (diseño de la rama de Leonel, datos de develop). */
export function MobilePostulacionCard({ postulacion }: { postulacion: PostulacionTarjetaMovil }) {
    const inicial = postulacion.empresaNombre.charAt(0).toUpperCase() || "J";
    return (
        <Link href={`/m/postulaciones/${postulacion.hash}`} className="m-press m-no-tap-highlight block rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
            <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl border border-border/60 bg-accent text-primary flex items-center justify-center font-bold shrink-0 overflow-hidden">
                    {postulacion.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={postulacion.logo} alt="" className="w-full h-full object-cover" />
                    ) : (
                        <span aria-hidden>{inicial}</span>
                    )}
                </div>
                <div className="flex-1 min-w-0">
                    <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground truncate">
                        <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
                        <span className="truncate">{postulacion.empresaNombre}</span>
                    </p>
                    <h2 className="text-sm font-bold text-foreground leading-snug line-clamp-2 mt-0.5">{postulacion.titulo}</h2>
                    <div className="mt-2 flex items-center justify-between gap-2">
                        <EstadoPostulacionChip estatus={postulacion.estatus} />
                        <span className="text-[11px] text-muted-foreground">{postulacion.enviada}</span>
                    </div>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-center" aria-hidden />
            </div>
            {postulacion.aviso && (
                <p className="mt-3 flex items-start gap-2 text-[11px] text-muted-foreground border-t border-border/40 pt-2.5">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden />
                    {postulacion.aviso}
                </p>
            )}
        </Link>
    );
}
