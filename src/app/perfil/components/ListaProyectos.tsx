"use client";

import { useState, useTransition } from "react";
import { Plus, Edit2, Trash2, Calendar, Link as LinkIcon, FolderGit2 } from "lucide-react";
import { toast } from "sonner";
import { eliminarProyecto } from "@/actions/perfil";
import ModalProyecto from "./ModalProyecto";
import {
    JobyButton,
    JobyEmptyState,
    JobyConfirmDialog,
} from "@/components/joby";
import { formatearFechaGuardada } from "@/lib/fechasChetumal";

type Proyecto = {
    id: number;
    nombre: string;
    url_enlace: string | null;
    puntos_clave: string[];
    fechaInicio: Date;
    fechaFin: Date | null;
};

const LIMITE_INICIAL = 2;

export default function ListaProyectos({
    proyectos,
}: {
    proyectos: Proyecto[];
}) {
    const [mostrarTodos, setMostrarTodos] = useState(false);
    const [modalAbierto, setModalAbierto] = useState(false);
    const [proyectoEditando, setProyectoEditando] = useState<Proyecto | null>(null);
    const [proyectoAEliminar, setProyectoAEliminar] = useState<Proyecto | null>(null);

    const [, startTransition] = useTransition();

    const proyectosVisibles = mostrarTodos
        ? proyectos
        : proyectos.slice(0, LIMITE_INICIAL);

    const abrirParaCrear = () => {
        setProyectoEditando(null);
        setModalAbierto(true);
    };

    const abrirParaEditar = (proyecto: Proyecto) => {
        setProyectoEditando(proyecto);
        setModalAbierto(true);
    };

    const handleEliminar = () => {
        if (!proyectoAEliminar) return;
        const id = proyectoAEliminar.id;
        startTransition(async () => {
            const idCarga = toast.loading("Eliminando proyecto...");
            const res = await eliminarProyecto(id);
            if (res.error) {
                toast.error(res.error, { id: idCarga });
            } else {
                toast.success("Proyecto eliminado", { id: idCarga });
            }
            setProyectoAEliminar(null);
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
                        Proyectos Destacados
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        Tu portafolio académico y personal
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

            {proyectos.length === 0 ? (
                <JobyEmptyState
                    tone="primary"
                    icon={<FolderGit2 className="size-7" />}
                    title="Sin proyectos registrados"
                    description="Suma tus proyectos académicos, integradores o personales para mostrar tu trabajo a las empresas."
                    action={
                        <JobyButton
                            variant="primary"
                            size="default"
                            onClick={abrirParaCrear}
                            leftIcon={<Plus className="size-4" />}
                        >
                            Añadir primer proyecto
                        </JobyButton>
                    }
                />
            ) : (
                <div className="space-y-3">
                    {proyectosVisibles.map((proyecto) => {
                        const fInicio = formatearFecha(proyecto.fechaInicio);
                        const fFin = formatearFecha(proyecto.fechaFin);
                        return (
                            <div
                                key={proyecto.id}
                                className="group relative p-4 sm:p-5 border border-border bg-card rounded-2xl shadow-soft hover:border-primary/30 hover:shadow-elev transition-all"
                            >
                                <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                    <button
                                        onClick={() => abrirParaEditar(proyecto)}
                                        aria-label="Editar proyecto"
                                        className="size-8 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors flex items-center justify-center"
                                    >
                                        <Edit2 className="size-4" />
                                    </button>
                                    <button
                                        onClick={() =>
                                            setProyectoAEliminar(proyecto)
                                        }
                                        aria-label="Eliminar proyecto"
                                        className="size-8 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors flex items-center justify-center"
                                    >
                                        <Trash2 className="size-4" />
                                    </button>
                                </div>

                                <h4 className="font-bold text-foreground pr-16 text-base">
                                    {proyecto.nombre}
                                </h4>

                                <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                                    <span className="flex items-center gap-1 text-muted-foreground">
                                        <Calendar className="size-3" />
                                        {fInicio} — {fFin ?? "Actual"}
                                    </span>
                                    {proyecto.url_enlace && (
                                        <a
                                            href={proyecto.url_enlace}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="flex items-center gap-1 text-primary hover:underline font-semibold"
                                        >
                                            <LinkIcon className="size-3" />
                                            Ver proyecto
                                        </a>
                                    )}
                                </div>

                                {proyecto.puntos_clave.length > 0 && (
                                    <ul className="space-y-1.5 pl-1 mt-3 pt-3 border-t border-border/60">
                                        {proyecto.puntos_clave.map(
                                            (punto, idx) => (
                                                <li
                                                    key={idx}
                                                    className="text-sm text-foreground flex gap-2 items-start"
                                                >
                                                    <span className="text-primary mt-1.5 size-1.5 rounded-full bg-primary shrink-0" />
                                                    <span>{punto}</span>
                                                </li>
                                            )
                                        )}
                                    </ul>
                                )}
                            </div>
                        );
                    })}

                    {proyectos.length > LIMITE_INICIAL && (
                        <JobyButton
                            variant="ghost"
                            size="sm"
                            onClick={() => setMostrarTodos(!mostrarTodos)}
                            className="w-full"
                        >
                            {mostrarTodos
                                ? "Mostrar menos"
                                : `Ver todos los proyectos (${proyectos.length})`}
                        </JobyButton>
                    )}
                </div>
            )}

            {modalAbierto && (
                <ModalProyecto
                    proyectoInicial={proyectoEditando}
                    onClose={() => setModalAbierto(false)}
                />
            )}

            <JobyConfirmDialog
                open={!!proyectoAEliminar}
                onOpenChange={(o) => !o && setProyectoAEliminar(null)}
                title="¿Eliminar proyecto?"
                description={
                    proyectoAEliminar
                        ? `Se eliminará "${proyectoAEliminar.nombre}" de tu portafolio. Perderás la información y los puntos clave registrados.`
                        : undefined
                }
                confirmLabel="Sí, eliminar"
                tone="danger"
                onConfirm={handleEliminar}
            />
        </div>
    );
}
