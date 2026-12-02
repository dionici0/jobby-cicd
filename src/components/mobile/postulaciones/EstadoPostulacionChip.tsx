import type { EstatusPostulacion } from "@prisma/client";
import { ETIQUETA_ESTATUS_POSTULACION } from "@/lib/vacanteEstatus";
import { cn } from "@/lib/utils";

// Los nombres son los de la web (ETIQUETA_ESTATUS_POSTULACION): «Seleccionada», «No seleccionada»… (DEC-095)
const COLOR: Record<EstatusPostulacion, string> = {
    ENVIADA: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
    VISTA: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    EN_REVISION: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
    ACEPTADA: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    RECHAZADA: "bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800/60 dark:text-stone-300 dark:border-stone-700",
    CANCELADA: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
};

export function EstadoPostulacionChip({ estatus, className }: { estatus: EstatusPostulacion; className?: string }) {
    return (
        <span className={cn("inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap", COLOR[estatus], className)}>
            {ETIQUETA_ESTATUS_POSTULACION[estatus]}
        </span>
    );
}
