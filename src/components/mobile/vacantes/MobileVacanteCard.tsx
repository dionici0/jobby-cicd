import Link from "next/link";
import { Banknote, Briefcase, Building2, Calendar, CheckCircle2, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VacanteTarjetaMovil } from "@/lib/mobile/vacantesMovil";
import { strings } from "../strings";

const t = strings.es.vacantes;

/** Tarjeta de una vacante en el catálogo de la app (diseño de la rama de Leonel, datos de develop). */
export function MobileVacanteCard({ vacante }: { vacante: VacanteTarjetaMovil }) {
    const inicial = vacante.empresaNombre.charAt(0).toUpperCase() || "J";
    return (
        <Link
            href={`/m/vacantes/${vacante.hash}`}
            className={cn(
                "m-press m-no-tap-highlight block w-full rounded-2xl border border-border/70 bg-card p-4",
                "shadow-sm transition-all relative overflow-hidden",
                vacante.yaPostulado && "border-primary/40 bg-primary/[0.02]",
            )}
        >
            <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-xl border border-border/60 bg-accent text-primary flex items-center justify-center font-bold text-lg shrink-0 overflow-hidden">
                    {vacante.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={vacante.logo} alt="" className="w-full h-full object-cover" />
                    ) : (
                        <span aria-hidden>{inicial}</span>
                    )}
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 justify-between">
                        <span className="text-xs font-semibold text-muted-foreground truncate flex items-center gap-1">
                            <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
                            {vacante.empresaNombre}
                        </span>
                        <span className="text-[11px] text-muted-foreground shrink-0 flex items-center gap-1">
                            <Calendar className="w-3 h-3" aria-hidden />
                            {vacante.publicada}
                        </span>
                    </div>
                    <h2 className="text-[15px] font-bold text-foreground leading-snug line-clamp-2 mt-0.5">{vacante.titulo}</h2>
                </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border border-border bg-secondary/60 text-secondary-foreground">
                    {vacante.modalidad}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-secondary/80 text-secondary-foreground border border-border/50">
                    <Briefcase className="w-2.5 h-2.5" aria-hidden />
                    {vacante.contrato}
                </span>
                {vacante.yaPostulado && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/30">
                        <CheckCircle2 className="w-3 h-3" aria-hidden />
                        {t.yaPostulado}
                    </span>
                )}
            </div>

            <div className="mt-3 pt-2.5 border-t border-border/40 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-1 min-w-0">
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{vacante.ubicacion ?? t.sinUbicacion}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0 font-bold text-foreground">
                    <Banknote className="w-3.5 h-3.5 text-primary" aria-hidden />
                    <span>{vacante.sueldo ?? t.sueldoNoEspecificado}</span>
                </div>
            </div>
            {vacante.cierre && (
                <p className="mt-2 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                    {t.cierre} {vacante.cierre}
                </p>
            )}
        </Link>
    );
}
