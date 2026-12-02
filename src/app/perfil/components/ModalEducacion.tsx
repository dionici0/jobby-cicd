"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { X, GraduationCap } from "lucide-react";
import { agregarEducacion, editarEducacion } from "@/actions/perfil";
import { JobyButton } from "@/components/joby";
import { anioEnChetumal } from "@/lib/fechasChetumal";

type EducacionExtra = {
    id: number;
    titulo: string;
    institucion: string;
    año: number | null;
};

export default function ModalEducacion({
    educacionInicial,
    onClose,
}: {
    educacionInicial: EducacionExtra | null;
    onClose: () => void;
}) {
    const [isPending, startTransition] = useTransition();

    const [titulo, setTitulo] = useState(educacionInicial?.titulo || "");
    const [institucion, setInstitucion] = useState(
        educacionInicial?.institucion || ""
    );
    const [año, setAño] = useState<string>(
        educacionInicial?.año?.toString() || ""
    );

    const currentYear = anioEnChetumal();
    const añosOptions = Array.from({ length: 41 }, (_, i) => currentYear - i);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!titulo.trim())
            return toast.error("El título/carrera es obligatorio");
        if (!institucion.trim())
            return toast.error("La institución es obligatoria");

        const parsedAño = año ? parseInt(año, 10) : null;
        const payload = {
            titulo: titulo.trim(),
            institucion: institucion.trim(),
            año: parsedAño,
        };

        startTransition(async () => {
            const idCarga = toast.loading(
                educacionInicial ? "Actualizando..." : "Guardando educación..."
            );
            const result = educacionInicial
                ? await editarEducacion(educacionInicial.id, payload)
                : await agregarEducacion(payload);
            if (result.error) {
                toast.dismiss(idCarga);
                toast.error(result.error);
            } else {
                toast.dismiss(idCarga);
                toast.success(
                    educacionInicial
                        ? "Educación actualizada"
                        : "Educación guardada"
                );
                onClose();
            }
        });
    };

    if (typeof document === "undefined") return null;

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-card rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col border border-border">
                <div className="flex items-center justify-between p-5 border-b border-border bg-muted/30">
                    <h3 className="text-lg font-extrabold text-foreground flex items-center gap-2">
                        <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 flex items-center justify-center">
                            <GraduationCap className="size-4" />
                        </div>
                        {educacionInicial
                            ? "Editar Educación"
                            : "Nueva Educación"}
                    </h3>
                    <button
                        onClick={onClose}
                        className="size-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-5">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-foreground uppercase tracking-widest">
                            Título / Carrera / Curso / Certificación *
                        </label>
                        <input
                            value={titulo}
                            onChange={(e) => setTitulo(e.target.value)}
                            className="w-full rounded-xl border border-border bg-muted/30 focus:bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none"
                            placeholder="Ej. TSU en Desarrollo de Software Multiplataforma"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-foreground uppercase tracking-widest">
                            Institución / Centro Educativo / Emisor *
                        </label>
                        <input
                            value={institucion}
                            onChange={(e) => setInstitucion(e.target.value)}
                            className="w-full rounded-xl border border-border bg-muted/30 focus:bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none"
                            placeholder="Ej. Universidad Tecnológica de Chetumal"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-foreground uppercase tracking-widest">
                            Año de finalización (opcional)
                        </label>
                        <select
                            value={año}
                            onChange={(e) => setAño(e.target.value)}
                            className="w-full rounded-xl border border-border bg-muted/30 focus:bg-background p-2.5 text-sm focus:ring-2 focus:ring-ring outline-none"
                        >
                            <option value="">No especificado / En curso</option>
                            {añosOptions.map((yr) => (
                                <option key={yr} value={yr}>
                                    {yr}
                                </option>
                            ))}
                        </select>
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
                            {educacionInicial
                                ? "Guardar Cambios"
                                : "Guardar Educación"}
                        </JobyButton>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}
