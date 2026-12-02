"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { consumirRegresoAVacanteAction } from "@/actions/intentPostulacion";

type Props = {
    titulo: string;
    empresa: string;
    destino: string;
    /** El perfil ya tiene lo necesario para postular (RN-POS-02). */
    listo: boolean;
    /** Lo que le falta al perfil para postular, si no está listo. */
    faltantes: string[];
    /** Joby prometió regresarlo a la vacante al terminar su perfil. */
    regresoPendiente: boolean;
    /** En `/perfil`, el regreso es automático; en los pasos de "Completa tu Perfil", solo con el enlace. */
    regresarAutomaticamente: boolean;
};

export const AVISO_REGRESO_A_VACANTE = "Tu perfil ya tiene lo necesario. Te llevamos a la vacante para que envíes tu postulación.";

/**
 * RN-CTA-16: en cuanto el perfil tiene lo necesario (al guardar, la página se vuelve a pintar con
 * `listo`), cumple la promesa de regresarlo a la vacante una sola vez. El servidor decide si la promesa
 * sigue en pie (`consumirRegresoAVacanteAction`), así que dos avisos a la vez no lo llevan dos veces.
 */
export default function AvisoVacantePendienteCliente({
    titulo, empresa, destino, listo, faltantes, regresoPendiente, regresarAutomaticamente,
}: Props) {
    const router = useRouter();
    const regresando = useRef(false);
    const montado = useRef(false);

    useEffect(() => {
        montado.current = true;
        return () => { montado.current = false; };
    }, []);

    useEffect(() => {
        if (!regresarAutomaticamente || !listo || !regresoPendiente || regresando.current) return;
        regresando.current = true;
        consumirRegresoAVacanteAction()
            .then(({ regresar }) => {
                // Si ya se fue a otra página, no lo saca de ahí
                if (!regresar || !montado.current) return;
                toast.success(AVISO_REGRESO_A_VACANTE, { id: "regreso-a-vacante" });
                router.push(destino);
            })
            .catch(() => { regresando.current = false; });
    }, [regresarAutomaticamente, listo, regresoPendiente, destino, router]);

    return (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-5 py-4 text-sm text-foreground">
            <BellRing className="mt-0.5 size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
                {listo ? (
                    <>
                        <p className="font-bold">Tienes pendiente tu postulación a «{titulo}»</p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {empresa}. Tu perfil ya tiene lo necesario para postularte.
                        </p>
                    </>
                ) : (
                    <>
                        <p className="font-bold">Completa tu perfil para postularte a «{titulo}»</p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {empresa}.{faltantes.length > 0 && ` Te falta: ${faltantes.join(", ")}.`}
                            {regresoPendiente && " Cuando tu perfil tenga lo necesario, te llevamos de regreso a la vacante."}
                        </p>
                    </>
                )}
            </div>
            {listo && (
                <Link href={destino} className="inline-flex shrink-0 items-center gap-1 self-center text-xs font-bold text-primary hover:underline">
                    Ir a la vacante
                    <ChevronRight className="size-4" />
                </Link>
            )}
        </div>
    );
}
