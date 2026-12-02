import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

interface AvisoFaltantesEmpresaProps {
    /** Lo que le falta del expediente (`faltantesDelExpediente`); sin nada, no se muestra. */
    faltantes: string[];
    /** En la ficha, el texto se ve; en la lista, va en el «!» y se lee al pasar el mouse o con lector de pantalla. */
    conTexto?: boolean;
    className?: string;
}

/** El «!» de lo que le falta a una empresa (DEC-091). */
export default function AvisoFaltantesEmpresa({ faltantes, conTexto = false, className }: AvisoFaltantesEmpresaProps) {
    if (faltantes.length === 0) return null;
    const texto = `Le falta: ${faltantes.join(", ")}`;
    if (conTexto) {
        return (
            <p className={cn("flex items-center gap-1.5 text-sm font-medium text-amber-700", className)}>
                <CircleAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                {texto}
            </p>
        );
    }
    return (
        <span role="img" aria-label={texto} title={texto} className={cn("inline-flex shrink-0 text-amber-600", className)}>
            <CircleAlert className="w-4 h-4" aria-hidden="true" />
        </span>
    );
}
