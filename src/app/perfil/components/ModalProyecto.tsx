"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { X, FolderGit2 } from "lucide-react";
import { agregarProyecto, editarProyecto } from "@/actions/perfil";
import { JobyButton } from "@/components/joby";
import { compararFechas, esFechaCalendario, fechaGuardadaComoCalendario, hoyEnChetumal } from "@/lib/fechasChetumal";

interface ProyectoInicial {
    id: number;
    nombre?: string;
    url_enlace?: string | null;
    fechaInicio?: Date | null;
    fechaFin?: Date | null;
    puntos_clave?: string[];
}

export default function ModalProyecto({
    proyectoInicial,
    onClose,
}: {
    proyectoInicial: ProyectoInicial | null;
    onClose: () => void;
}) {
    const [isPending, startTransition] = useTransition();

    const formatFecha = (fecha: Date | null | undefined) =>
        fecha ? fechaGuardadaComoCalendario(fecha) : "";
    const hoyStr = hoyEnChetumal();

    const [nombre, setNombre] = useState(proyectoInicial?.nombre || "");
    const [url, setUrl] = useState(proyectoInicial?.url_enlace || "");
    const [fechaInicio, setFechaInicio] = useState(
        formatFecha(proyectoInicial?.fechaInicio) || ""
    );
    const [fechaFin, setFechaFin] = useState(
        formatFecha(proyectoInicial?.fechaFin) || ""
    );
    const [enCurso, setEnCurso] = useState(
        !proyectoInicial?.fechaFin && proyectoInicial != null
    );

    const [puntos, setPuntos] = useState<string[]>(
        proyectoInicial?.puntos_clave || []
    );
    const [nuevoPunto, setNuevoPunto] = useState("");

    const handleAgregarPunto = (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
        if (nuevoPunto.trim().length > 0) {
            setPuntos([...puntos, nuevoPunto.trim()]);
            setNuevoPunto("");
        }
    };

    const handleQuitarPunto = (index: number) => {
        setPuntos(puntos.filter((_, i) => i !== index));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (!nombre.trim()) return toast.error("El nombre es obligatorio");
        if (!fechaInicio)
            return toast.error("Selecciona una fecha de inicio");
        if (!enCurso && !fechaFin)
            return toast.error(
                "Selecciona una fecha de fin o marca 'En desarrollo'"
            );
        if (puntos.length === 0)
            return toast.error("Agrega al menos un punto clave");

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
                    "Si el proyecto termina en el futuro, marca 'En desarrollo'"
                );
        }

        const payload = {
            nombre: nombre.trim(),
            url_enlace: url.trim(),
            puntos_clave: puntos,
            fechaInicio,
            fechaFin: enCurso ? null : fechaFin,
        };

        startTransition(async () => {
            const idCarga = toast.loading(
                proyectoInicial ? "Actualizando..." : "Guardando proyecto..."
            );
            const result = proyectoInicial
                ? await editarProyecto(proyectoInicial.id, payload)
                : await agregarProyecto(payload);

            if (result.error) {
                toast.dismiss(idCarga);
                toast.error(result.error);
            } else {
                toast.dismiss(idCarga);
                toast.success(
                    proyectoInicial ? "Proyecto actualizado" : "Proyecto guardado"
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
                        <div className="w-9 h-9 rounded-xl bg-violet-500/10 text-violet-600 flex items-center justify-center">
                            <FolderGit2 className="size-4" />
                        </div>
                        {proyectoInicial ? "Editar Proyecto" : "Nuevo Proyecto"}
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
                                Nombre del Proyecto *
                            </label>
                            <input
                                value={nombre}
                                onChange={(e) => setNombre(e.target.value)}
                                className="w-full rounded-xl border border-border bg-muted/30 focus:bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-foreground uppercase tracking-widest">
                                Enlace (URL)
                            </label>
                            <input
                                type="url"
                                value={url}
                                onChange={(e) => setUrl(e.target.value)}
                                className="w-full rounded-xl border border-border bg-muted/30 focus:bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none"
                                placeholder="https://"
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
                                    En desarrollo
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
                                Puntos Clave *
                            </label>
                            <span className="text-[10px] text-muted-foreground">
                                {puntos.length} {puntos.length === 1 ? "punto" : "puntos"}
                            </span>
                        </div>
                        <div className="flex gap-2">
                            <input
                                value={nuevoPunto}
                                onChange={(e) => setNuevoPunto(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter")
                                        handleAgregarPunto(
                                            e as unknown as React.MouseEvent<HTMLButtonElement>
                                        );
                                }}
                                className="flex-1 rounded-xl border border-border bg-muted/30 focus:bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none"
                                placeholder="Escribe un punto y presiona Añadir"
                            />
                            <JobyButton
                                type="button"
                                variant="soft"
                                size="default"
                                onClick={handleAgregarPunto}
                                disabled={!nuevoPunto.trim()}
                            >
                                Añadir
                            </JobyButton>
                        </div>
                        {puntos.length > 0 && (
                            <ul className="space-y-2 mt-2">
                                {puntos.map((punto, index) => (
                                    <li
                                        key={index}
                                        className="flex justify-between bg-violet-500/[0.04] text-foreground p-2.5 rounded-xl text-sm border border-violet-500/10"
                                    >
                                        <span className="flex gap-2">
                                            <span className="text-violet-600 mt-0.5">
                                                •
                                            </span>{" "}
                                            {punto}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleQuitarPunto(index)
                                            }
                                            aria-label="Quitar punto"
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
                            {proyectoInicial ? "Guardar Cambios" : "Crear Proyecto"}
                        </JobyButton>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}
