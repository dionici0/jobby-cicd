"use client";

import { useState, useTransition } from "react";
import { Plus, Edit2, Trash2, Calendar, Building2 } from "lucide-react";
import { toast } from "sonner";
import { eliminarExperiencia } from "@/actions/perfil";
import ModalExperiencia from "./ModalExperiencia";
import {
    JobyButton,
    JobyBadge,
    JobyEmptyState,
    JobyConfirmDialog,
} from "@/components/joby";
import { formatearFechaGuardada } from "@/lib/fechasChetumal";

type Experiencia = {
    id: number;
    puesto: string;
    empresa: string;
    logros: string[];
    fechaInicio: Date;
    fechaFin: Date | null;
};

const LIMITE_INICIAL = 2;

export default function ListaExperiencias({
    experiencias,
}: {
    experiencias: Experiencia[];
}) {
    const [mostrarTodos, setMostrarTodos] = useState(false);
    const [modalAbierto, setModalAbierto] = useState(false);
    const [experienciaEditando, setExperienciaEditando] = useState<Experiencia | null>(null);
    const [experienciaAEliminar, setExperienciaAEliminar] = useState<Experiencia | null>(null);

    const [, startTransition] = useTransition();

    const experienciasVisibles = mostrarTodos
        ? experiencias
        : experiencias.slice(0, LIMITE_INICIAL);

    const abrirParaCrear = () => {
        setExperienciaEditando(null);
        setModalAbierto(true);
    };

    const abrirParaEditar = (exp: Experiencia) => {
        setExperienciaEditando(exp);
        setModalAbierto(true);
    };

    const handleEliminar = () => {
        if (!experienciaAEliminar) return;
        const id = experienciaAEliminar.id;
        startTransition(async () => {
            const idCarga = toast.loading("Eliminando experiencia...");
            const res = await eliminarExperiencia(id);
            if (res.error) {
                toast.error(res.error, { id: idCarga });
            } else {
                toast.success("Experiencia eliminada", { id: idCarga });
            }
            setExperienciaAEliminar(null);
        });
    };

    // Inicio y fin son fechas de calendario: se muestran con su fecha guardada (RN-GEN-04).
    const formatearFecha = (fecha: Date | string | null) =>
        fecha ? formatearFechaGuardada(fecha, "mesAnio") : null;

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h3 className="text-base font-extrabold text-foreground">
                        Experiencia Laboral
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        Empleos, prácticas y voluntariado
                    </p>
                </div>
                <JobyButton
                    variant="soft"
                    size="sm"
                    onClick={abrirParaCrear}
                    leftIcon={<Plus className="size-4" />}
                >
                    Añadir
                </JobyButton>
            </div>

            {experiencias.length === 0 ? (
                <JobyEmptyState
                    tone="primary"
                    icon={<Building2 className="size-7" />}
                    title="Sin experiencias registradas"
                    description="Suma empleos, prácticas o voluntariados para enriquecer tu CV y aumentar tus oportunidades."
                    action={
                        <JobyButton
                            variant="primary"
                            size="default"
                            onClick={abrirParaCrear}
                            leftIcon={<Plus className="size-4" />}
                        >
                            Añadir primera experiencia
                        </JobyButton>
                    }
                />
            ) : (
                <div className="space-y-3">
                    {experienciasVisibles.map((exp) => {
                        const fInicio = formatearFecha(exp.fechaInicio);
                        const fFin = formatearFecha(exp.fechaFin);
                        return (
                            <div
                                key={exp.id}
                                className="group relative p-4 sm:p-5 border border-border bg-card rounded-2xl shadow-soft hover:border-primary/30 hover:shadow-elev transition-all"
                            >
                                <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                    <button
                                        onClick={() => abrirParaEditar(exp)}
                                        aria-label="Editar experiencia"
                                        className="size-8 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors flex items-center justify-center"
                                    >
                                        <Edit2 className="size-4" />
                                    </button>
                                    <button
                                        onClick={() =>
                                            setExperienciaAEliminar(exp)
                                        }
                                        aria-label="Eliminar experiencia"
                                        className="size-8 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors flex items-center justify-center"
                                    >
                                        <Trash2 className="size-4" />
                                    </button>
                                </div>

                                <h4 className="font-bold text-foreground pr-16 text-base">
                                    {exp.puesto}
                                </h4>

                                <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                                    <JobyBadge tone="teal" size="default">
                                        <Building2 className="size-3" /> {exp.empresa}
                                    </JobyBadge>
                                    <span className="flex items-center gap-1 text-muted-foreground">
                                        <Calendar className="size-3" />
                                        {fInicio} — {fFin ?? "Actual"}
                                    </span>
                                </div>

                                {exp.logros.length > 0 && (
                                    <ul className="space-y-1.5 pl-1 mt-3 pt-3 border-t border-border/60">
                                        {exp.logros.map((logro, idx) => (
                                            <li
                                                key={idx}
                                                className="text-sm text-foreground flex gap-2 items-start"
                                            >
                                                <span className="text-primary mt-1.5 size-1.5 rounded-full bg-primary shrink-0" />
                                                <span>{logro}</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        );
                    })}

                    {experiencias.length > LIMITE_INICIAL && (
                        <JobyButton
                            variant="ghost"
                            size="sm"
                            onClick={() => setMostrarTodos(!mostrarTodos)}
                            className="w-full"
                        >
                            {mostrarTodos
                                ? "Mostrar menos"
                                : `Ver toda la experiencia (${experiencias.length})`}
                        </JobyButton>
                    )}
                </div>
            )}

            {modalAbierto && (
                <ModalExperiencia
                    experienciaInicial={experienciaEditando}
                    onClose={() => setModalAbierto(false)}
                />
            )}

            <JobyConfirmDialog
                open={!!experienciaAEliminar}
                onOpenChange={(o) => !o && setExperienciaAEliminar(null)}
                title="¿Eliminar experiencia?"
                description={
                    experienciaAEliminar
                        ? `Se borrará permanentemente el registro de ${experienciaAEliminar.puesto} en ${experienciaAEliminar.empresa}.`
                        : undefined
                }
                confirmLabel="Sí, eliminar"
                tone="danger"
                onConfirm={handleEliminar}
            />
        </div>
    );
}
