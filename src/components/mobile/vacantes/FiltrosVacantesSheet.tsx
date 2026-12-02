"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { strings } from "../strings";

const t = strings.es.vacantes;

type Opcion = { valor: string; etiqueta: string };

interface Props {
    modalidades: Opcion[];
    contratos: Opcion[];
    modalidadActual?: string;
    contratoActual?: string;
}

const TODAS = "";

function Grupo({ titulo, opciones, todas, valor, onCambio }: { titulo: string; opciones: Opcion[]; todas: string; valor: string; onCambio: (v: string) => void }) {
    return (
        <fieldset className="space-y-2">
            <legend className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{titulo}</legend>
            <div className="flex flex-wrap gap-2">
                {[{ valor: TODAS, etiqueta: todas }, ...opciones].map((opcion) => {
                    const activa = valor === opcion.valor;
                    return (
                        <button
                            key={opcion.valor || "todas"}
                            type="button"
                            aria-pressed={activa}
                            onClick={() => onCambio(opcion.valor)}
                            className={cn(
                                "m-press inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold",
                                activa ? "bg-primary text-primary-foreground border-primary" : "bg-card text-foreground border-border",
                            )}
                        >
                            {activa && <Check className="w-3.5 h-3.5" aria-hidden />}
                            {opcion.etiqueta}
                        </button>
                    );
                })}
            </div>
        </fieldset>
    );
}

/**
 * Panel inferior con los filtros de modalidad y contrato (diseño de Leonel). Usa el `Dialog` del proyecto, así cierra
 * con Escape, atrapa el foco y lo devuelve al botón. Aplicar los filtros vuelve a la página 1.
 */
export function FiltrosVacantesSheet({ modalidades, contratos, modalidadActual = TODAS, contratoActual = TODAS }: Props) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [abierto, setAbierto] = useState(false);
    const [modalidad, setModalidad] = useState(modalidadActual);
    const [contrato, setContrato] = useState(contratoActual);
    const activos = (modalidadActual ? 1 : 0) + (contratoActual ? 1 : 0);

    function cambiarAbierto(abrir: boolean) {
        if (abrir) {
            setModalidad(modalidadActual);
            setContrato(contratoActual);
        }
        setAbierto(abrir);
    }

    function irCon(nuevaModalidad: string, nuevoContrato: string) {
        const params = new URLSearchParams(searchParams.toString());
        if (nuevaModalidad) params.set("modalidad", nuevaModalidad);
        else params.delete("modalidad");
        if (nuevoContrato) params.set("tipo_contrato", nuevoContrato);
        else params.delete("tipo_contrato");
        params.delete("page");
        setAbierto(false);
        const consulta = params.toString();
        router.push(consulta ? `${pathname}?${consulta}` : pathname);
    }

    return (
        <Dialog open={abierto} onOpenChange={cambiarAbierto}>
            <DialogTrigger
                aria-label={t.filtros}
                className="m-press relative h-11 w-11 shrink-0 rounded-xl border border-border bg-card inline-flex items-center justify-center text-foreground"
            >
                <SlidersHorizontal className="w-4 h-4" />
                {activos > 0 && (
                    <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold inline-flex items-center justify-center">
                        {activos}
                    </span>
                )}
            </DialogTrigger>
            <DialogContent
                showCloseButton={false}
                aria-describedby={undefined}
                className="top-auto bottom-0 translate-y-0 max-w-[480px] sm:max-w-[480px] w-full rounded-t-3xl rounded-b-none border-x-0 border-b-0 bg-card p-5 gap-5 m-safe-bottom data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom"
            >
                <div className="flex items-center justify-between">
                    <DialogTitle className="text-base font-bold text-foreground">{t.filtrosTitulo}</DialogTitle>
                    <DialogClose aria-label={strings.es.generico.cerrar} className="m-press w-9 h-9 rounded-full inline-flex items-center justify-center text-muted-foreground">
                        <X className="w-4 h-4" />
                    </DialogClose>
                </div>
                <Grupo titulo={t.modalidad} opciones={modalidades} todas={t.todas} valor={modalidad} onCambio={setModalidad} />
                <Grupo titulo={t.contrato} opciones={contratos} todas={t.todos} valor={contrato} onCambio={setContrato} />
                <div className="flex gap-2 pt-1">
                    <Button type="button" variant="outline" className="flex-1 h-11 rounded-xl" onClick={() => irCon(TODAS, TODAS)}>
                        {t.limpiar}
                    </Button>
                    <Button type="button" className="flex-1 h-11 rounded-xl" onClick={() => irCon(modalidad, contrato)}>
                        {t.aplicar}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
