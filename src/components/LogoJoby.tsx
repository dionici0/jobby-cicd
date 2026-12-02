import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * El logo de Joby: el teléfono con el portafolio sobre el círculo verde. Va en la portada, en el panel del inicio de
 * sesión y en el acceso de administración (la pestaña usa `src/app/icon.png`); los demás encabezados conservan «UT».
 * `decorativo` cuando va junto al nombre «Joby», para que un lector de pantalla no lo diga dos veces.
 */
export function LogoJoby({ tamano, className, prioridad = false, decorativo = false }: {
    tamano: number;
    className?: string;
    prioridad?: boolean;
    decorativo?: boolean;
}) {
    return (
        <Image
            src="/marca/joby-logo.png"
            alt={decorativo ? "" : "Joby"}
            width={tamano}
            height={tamano}
            priority={prioridad}
            className={cn("rounded-full", className)}
        />
    );
}
