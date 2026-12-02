"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Clock, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cancelarPostulacionAction, reactivarPostulacionAction } from "@/actions/postulaciones";
import { formatearCuentaRegresiva, segundosDeGracia } from "@/lib/mobile/gracia";
import { strings } from "../strings";

const t = strings.es.postulaciones;

interface Props {
    postulacionId: number;
    estatus: "ENVIADA" | "CANCELADA" | string;
    /** ISO: el fin de los 5 minutos, que puso el servidor al postular (RN-POS-04). */
    editableHasta: string;
    /** RN-POS-03: lo cancelado con la baja o la desactivación de la cuenta no se reactiva. */
    canceladaConLaCuenta: boolean;
}

/**
 * RN-POS-04 (diseño de Leonel): mientras corren los 5 minutos, la cuenta regresiva y «Cancelar»; si la canceló dentro
 * de ese plazo, «Reactivar». Las dos acciones son las de la web y el servidor vuelve a revisar el plazo.
 */
export function GraciaPostulacion({ postulacionId, estatus, editableHasta, canceladaConLaCuenta }: Props) {
    const router = useRouter();
    const [segundos, setSegundos] = useState(() => segundosDeGracia(editableHasta));
    const [confirmando, setConfirmando] = useState(false);
    const [pendiente, startTransition] = useTransition();

    useEffect(() => {
        if (segundos <= 0) return;
        const intervalo = setInterval(() => setSegundos(segundosDeGracia(editableHasta)), 1000);
        return () => clearInterval(intervalo);
    }, [editableHasta, segundos]);

    const puedeCancelar = estatus === "ENVIADA" && segundos > 0;
    const puedeReactivar = estatus === "CANCELADA" && segundos > 0 && !canceladaConLaCuenta;
    if (!puedeCancelar && !puedeReactivar) return null;

    function ejecutar(accion: typeof cancelarPostulacionAction) {
        startTransition(async () => {
            const resultado = await accion(postulacionId);
            if (resultado.error) {
                toast.error(resultado.error);
                return;
            }
            toast.success(resultado.message);
            setConfirmando(false);
            router.refresh();
        });
    }

    return (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] p-4 space-y-3">
            <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" aria-hidden />
                </div>
                <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-amber-900 dark:text-amber-200">{t.graciaTitulo}</span>
                        {/* role="timer" no se anuncia en cada segundo; el servidor y el navegador pueden diferir en un
                            segundo al hidratar, como en «Mis postulaciones» de la web (HZ-120) */}
                        <span role="timer" aria-label="Tiempo restante" suppressHydrationWarning className="font-mono text-xs font-black text-amber-700 dark:text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-full">
                            {formatearCuentaRegresiva(segundos)}
                        </span>
                    </div>
                    <p className="text-[11px] text-amber-800/90 dark:text-amber-300/80 leading-relaxed">
                        {puedeCancelar ? t.graciaTexto : t.reactivarTexto}
                    </p>
                </div>
            </div>

            {puedeReactivar && (
                <Button type="button" disabled={pendiente} onClick={() => ejecutar(reactivarPostulacionAction)} className="w-full h-10 rounded-xl text-xs font-bold gap-1.5">
                    {pendiente ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <RotateCcw className="w-3.5 h-3.5" aria-hidden />}
                    {t.reactivar}
                </Button>
            )}

            {puedeCancelar && !confirmando && (
                <Button type="button" variant="outline" onClick={() => setConfirmando(true)} className="w-full h-10 rounded-xl text-xs font-bold text-destructive gap-1.5">
                    <Ban className="w-3.5 h-3.5" aria-hidden />
                    {t.cancelar}
                </Button>
            )}

            {puedeCancelar && confirmando && (
                <div className="p-3 rounded-xl bg-background border border-border space-y-2" role="group" aria-label={t.confirmarCancelar}>
                    <p className="text-xs font-bold text-foreground">{t.confirmarCancelar}</p>
                    <p className="text-[11px] text-muted-foreground leading-snug">{t.confirmarCancelarTexto}</p>
                    <div className="flex items-center gap-2 pt-1">
                        <Button type="button" variant="ghost" disabled={pendiente} onClick={() => setConfirmando(false)} className="flex-1 h-9 rounded-xl text-xs">
                            {strings.es.generico.volver}
                        </Button>
                        <Button type="button" variant="destructive" disabled={pendiente} onClick={() => ejecutar(cancelarPostulacionAction)} className="flex-1 h-9 rounded-xl text-xs font-bold">
                            {pendiente ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : t.siCancelar}
                        </Button>
                    </div>
                </div>
            )}
        </section>
    );
}
