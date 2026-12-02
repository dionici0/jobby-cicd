import { cn } from "@/lib/utils";

/** DEC-096: la comunidad está en beta, fuera del núcleo de Joby. Va junto a cada entrada a la comunidad. */
export default function EtiquetaBeta({ className }: { className?: string }) {
    return (
        <span
            title="Función en prueba: puede cambiar"
            className={cn(
                "inline-flex items-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
                "px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide leading-none",
                className,
            )}
        >
            Beta
        </span>
    );
}

/** El texto que acompaña a la etiqueta en los muros. */
export const TEXTO_BETA = "La comunidad está en beta: la estamos probando y puede cambiar.";
