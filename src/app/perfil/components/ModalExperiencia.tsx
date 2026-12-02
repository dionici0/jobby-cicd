"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { X, Building2 } from "lucide-react";
import { agregarExperiencia, editarExperiencia } from "@/actions/perfil";
import { JobyButton } from "@/components/joby";
import { compararFechas, esFechaCalendario, fechaGuardadaComoCalendario, hoyEnChetumal } from "@/lib/fechasChetumal";

interface ExperienciaInicial {
    id: number;
    puesto?: string;
    empresa?: string;
    fechaInicio?: Date | null;
    fechaFin?: Date | null;
    logros?: string[];
}

export default function ModalExperiencia({
    experienciaInicial,
    onClose,
}: {
    experienciaInicial: ExperienciaInicial | null;
    onClose: () => void;
}) {
    const [isPending, startTransition] = useTransition();

    const formatFecha = (fecha: Date | null | undefined) =>
        fecha ? fechaGuardadaComoCalendario(fecha) : "";
    const hoyStr = hoyEnChetumal();

    const [puesto, setPuesto] = useState(experienciaInicial?.puesto || "");
    const [empresa, setEmpresa] = useState(
        experienciaInicial?.empresa || ""
    );
    const [fechaInicio, setFechaInicio] = useState(
        formatFecha(experienciaInicial?.fechaInicio) || ""
    );
    const [fechaFin, setFechaFin] = useState(
        formatFecha(experienciaInicial?.fechaFin) || ""
    );
    const [enCurso, setEnCurso] = useState(
        !experienciaInicial?.fechaFin && experienciaInicial != null
    );

    const [logros, setLogros] = useState<string[]>(
        experienciaInicial?.logros || []
    );
    const [nuevoLogro, setNuevoLogro] = useState("");

    const handleAgregarLogro = (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
        if (nuevoLogro.trim().length > 0) {
            setLogros([...logros, nuevoLogro.trim()]);
            setNuevoLogro("");
        }
    };

    const handleQuitarLogro = (index: number) => {
        setLogros(logros.filter((_, i) => i !== index));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (!puesto.trim()) return toast.error("El puesto es obligatorio");
        if (!empresa.trim()) return toast.error("La empresa es obligatoria");
        if (!fechaInicio)
            return toast.error("Selecciona una fecha de inicio");
        if (!enCurso && !fechaFin)
            return toast.error(
                "Selecciona una fecha de fin o marca 'Trabajo actual'"
            );
        if (logros.length === 0)
            return toast.error("Agrega al menos un logro o responsabilidad");

        // Fechas de calendario "AAAA-MM-DD" contra hoy en Chetumal (RN-GEN-04).
        if (!esFechaCalendario(fechaInicio) || (!enCurso && fechaFin && !esFechaCalendario(fechaFin)))
            return toast.error("Selecciona una fecha válida");
        if (compararFechas(fechaInicio, hoyStr) > 0)
            return toast.error("La fecha de inicio no puede ser en el futuro");

        if (!enCurso && fechaFin) {
            if (compararFechas(fechaFin, fechaInicio) < 0)
                return toast.error(
                    "La fecha de fin no puede ser anterior al inicio"
                );
            if (compararFechas(fechaFin, hoyStr) > 0)
                return toast.error(
                    "Si sigues trabajando ahí, marca 'Trabajo actual'"
                );
        }

        const payload = {
            puesto: puesto.trim(),
            empresa: empresa.trim(),
            logros,
            fechaInicio,
            fechaFin: enCurso ? null : fechaFin,
        };

        startTransition(async () => {
            const idCarga = toast.loading(
                experienciaInicial ? "Actualizando..." : "Guardando experiencia..."
            );
            const result = experienciaInicial
                ? await editarExperiencia(experienciaInicial.id, payload)
                : await agregarExperiencia(payload);

            if (result.error) {
                toast.dismiss(idCarga);
                toast.error(result.error);
            } else {
                toast.dismiss(idCarga);
                toast.success(
                    experienciaInicial
                        ? "Experiencia actualizada"
                        : "Experiencia guardada"
                );
                onClose();
            }
        });
    };

    if (typeof document === "undefined") return null;

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-card rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col border border-border">
                <div className="flex items-center justify-between p-5 border-b border-border bg-muted/30">
                    <h3 className="text-lg font-extrabold text-foreground flex items-center gap-2">
                        <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                            <Building2 className="size-4" />
                        </div>
                        {experienciaInicial
                            ? "Editar Experiencia"
                            : "Nueva Experiencia"}
                    </h3>
                    <button
                        onClick={onClose}
                        className="size-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                <form
                    onSubmit={handleSubmit}
                    className="p-6 space-y-5 overflow-y-auto"
                >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-foreground uppercase tracking-widest">
                                Puesto *
                            </label>
                            <input
                                value={puesto}
                                onChange={(e) => setPuesto(e.target.value)}
                                className="w-full rounded-xl border border-border bg-muted/30 focus:bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none"
                                placeholder="Ej. Desarrollador Frontend"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-foreground uppercase tracking-widest">
                                Empresa *
                            </label>
                            <input
                                value={empresa}
                                onChange={(e) => setEmpresa(e.target.value)}
                                className="w-full rounded-xl border border-border bg-muted/30 focus:bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none"
                                placeholder="Ej. Tech Solutions"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-muted/30 p-4 rounded-2xl border border-border">
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-foreground uppercase tracking-widest">
                                Fecha de Inicio *
                            </label>
                            <input
                                type="date"
                                max={hoyStr}
                                value={fechaInicio}
                                onChange={(e) => setFechaInicio(e.target.value)}
                                className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-foreground uppercase tracking-widest flex justify-between">
                                Fecha de Fin
                                <label className="flex items-center gap-1.5 text-primary font-bold text-xs cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={enCurso}
                                        onChange={(e) =>
                                            setEnCurso(e.target.checked)
                                        }
                                        className="accent-primary size-4"
                                    />
                                    Trabajo actual
                                </label>
                            </label>
                            <input
                                type="date"
                                min={fechaInicio}
                                max={hoyStr}
                                value={fechaFin}
                                onChange={(e) => setFechaFin(e.target.value)}
                                disabled={enCurso}
                                className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none disabled:opacity-40 disabled:bg-muted"
                            />
                        </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-border">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-foreground uppercase tracking-widest">
                                Logros y Responsabilidades *
                            </label>
                            <span className="text-[10px] text-muted-foreground">
                                {logros.length} {logros.length === 1 ? "logro" : "logros"}
                            </span>
                        </div>
                        <div className="flex gap-2">
                            <input
                                value={nuevoLogro}
                                onChange={(e) => setNuevoLogro(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter")
                                        handleAgregarLogro(
                                            e as unknown as React.MouseEvent<HTMLButtonElement>
                                        );
                                }}
                                className="flex-1 rounded-xl border border-border bg-muted/30 focus:bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none"
                                placeholder="Ej. Lideré la migración a Next.js..."
                            />
                            <JobyButton
                                type="button"
                                variant="soft"
                                size="default"
                                onClick={handleAgregarLogro}
                                disabled={!nuevoLogro.trim()}
                            >
                                Añadir
                            </JobyButton>
                        </div>
                        {logros.length > 0 && (
                            <ul className="space-y-2 mt-2">
                                {logros.map((logro, index) => (
                                    <li
                                        key={index}
                                        className="flex justify-between bg-primary/[0.04] text-foreground p-2.5 rounded-xl text-sm border border-primary/10"
                                    >
                                        <span className="flex gap-2">
                                            <span className="text-primary mt-0.5">
                                                •
                                            </span>{" "}
                                            {logro}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleQuitarLogro(index)
                                            }
                                            aria-label="Quitar logro"
                                            className="text-muted-foreground hover:text-rose-600"
                                        >
                                            <X className="size-4" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div className="flex justify-end gap-2 pt-4 border-t border-border">
                        <JobyButton
                            type="button"
                            variant="ghost"
                            onClick={onClose}
                            disabled={isPending}
                        >
                            Cancelar
                        </JobyButton>
                        <JobyButton
                            type="submit"
                            variant="primary"
                            loading={isPending}
                            loadingText="Guardando..."
                        >
                            {experienciaInicial
                                ? "Guardar Cambios"
                                : "Guardar Experiencia"}
                        </JobyButton>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}
