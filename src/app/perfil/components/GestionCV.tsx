"use client";

import { useTransition, useRef, useState } from "react";
import { uploadCVAction, deleteCVAction } from "@/actions/cv";
import { FileText, Trash2, ExternalLink, Loader2, UploadCloud, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import dynamic from 'next/dynamic';
import { MAX_BYTES_ARCHIVO, ARCHIVO_MUY_GRANDE, TEXTO_MAX_ARCHIVO } from "@/lib/limitesSubida";

const MagicCVBuilder = dynamic(() => import('./MagicCVBuilder'), { 
    ssr: false 
});

import ImportarCVModal from "./ImportarCVModal";
import { JobyButton, JobyConfirmDialog, JobyBadge } from "@/components/joby";

interface GestionCVProps {
    cvUrl?: string | null;
    /** Interruptor del CV con IA (RN-GEN-02), leído en el servidor. Apagado oculta importar y el asistente. */
    cvIaDisponible: boolean;
    /** DEC-090: el aviso de importar solo habla de experiencias acreditadas si las acreditaciones están encendidas. */
    acreditacionesDisponibles?: boolean;
}

export default function GestionCV({ cvUrl, cvIaDisponible, acreditacionesDisponibles = false }: GestionCVProps) {
    const [isPending, startTransition] = useTransition();
    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [showBuilder, setShowBuilder] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [showConfirmDelete, setShowConfirmDelete] = useState(false);

    const processFile = async (file: File) => {
        if (file.type !== "application/pdf") {
            toast.error("Solo se permiten archivos PDF");
            if (fileInputRef.current) fileInputRef.current.value = "";
            return;
        }

        if (file.size > MAX_BYTES_ARCHIVO) {
            toast.error(ARCHIVO_MUY_GRANDE);
            if (fileInputRef.current) fileInputRef.current.value = "";
            return;
        }

        const formData = new FormData();
        formData.append("cv", file);

        startTransition(async () => {
            const idToast = toast.loading("Subiendo Currículum...");
            const res = await uploadCVAction(formData);
            if (res?.error) {
                toast.error(res.error, { id: idToast });
            } else {
                toast.success("Currículum subido correctamente", { id: idToast });
                router.refresh();
            }
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        });
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) processFile(file);
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        if (!isPending && !isDeleting && !cvUrl) setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(false);
        if (isPending || isDeleting || cvUrl) return;

        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            processFile(e.dataTransfer.files[0]);
        }
    };

    const handleDelete = () => {
        startTransition(async () => {
            setIsDeleting(true);
            const idToast = toast.loading("Eliminando Currículum...");
            const res = await deleteCVAction();
            if (res?.error) {
                toast.error(res.error, { id: idToast });
            } else {
                toast.success("Currículum eliminado", { id: idToast });
                router.refresh();
            }
            setIsDeleting(false);
            setShowConfirmDelete(false);
        });
    };

    const handleGenerate = () => {
        // En vez de generar ciegamente, abrimos el Live Preview Builder
        setShowBuilder(true);
    };

    // RN-POS-05 (DEC-042): el CV se abre por su dirección, que revisa que sea su dueño; no viaja en la página
    const handleViewPDF = (e: React.MouseEvent) => {
        if (!cvUrl) return;
        e.preventDefault();
        window.open(cvUrl, "_blank", "noopener,noreferrer");
    };

    const isLocked = isPending || isDeleting || showBuilder;
    const isMagic = !!cvUrl && cvUrl.includes("magic");

    return (
        <div className="w-full">
            <input
                type="file"
                accept="application/pdf"
                className="hidden"
                ref={fileInputRef}
                onChange={handleFileChange}
                disabled={isLocked}
            />

            {showBuilder && (
                <MagicCVBuilder asistenteDisponible={cvIaDisponible} onClose={() => setShowBuilder(false)} />
            )}
            {cvIaDisponible && showImportModal && <ImportarCVModal onClose={() => setShowImportModal(false)} acreditacionesDisponibles={acreditacionesDisponibles} />}

            {cvUrl ? (
                // Vista Cuando Ya Existe Archivo
                <div className="space-y-4">
                    <div className="flex flex-col gap-3 p-3.5 bg-primary/[0.04] border border-primary/15 rounded-2xl w-full overflow-hidden transition-all hover:bg-primary/[0.06] shadow-soft">
                      <div className="flex items-center gap-3 w-full min-w-0">
                        <div className="shrink-0 bg-primary/15 text-primary p-2.5 rounded-xl flex items-center justify-center">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-foreground truncate">
                            {isMagic ? "📄 Mi Magic Resume (Joby)" : "📄 Mi Currículum Subido"}
                          </p>
                          <p className="text-xs text-primary truncate">
                            Listo para impresionar
                          </p>
                        </div>
                        {isMagic && (
                            <JobyBadge tone="violet" size="xs">
                                <Sparkles className="size-2.5" /> Magic
                            </JobyBadge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 w-full pt-2 border-t border-primary/10">
                        <JobyButton
                            variant="outline"
                            size="sm"
                            leftIcon={<ExternalLink className="size-3" />}
                            onClick={(e) => handleViewPDF(e as React.MouseEvent)}
                            className="flex-1 sm:flex-none"
                        >
                            Ver PDF
                        </JobyButton>

                        <button
                            type="button"
                            onClick={() => setShowConfirmDelete(true)}
                            disabled={isLocked}
                            aria-label="Eliminar CV"
                            className="size-8 shrink-0 bg-card border border-rose-200 text-rose-500 hover:bg-rose-50 hover:text-rose-600 rounded-lg transition-colors shadow-soft disabled:opacity-50 flex items-center justify-center"
                            title="Eliminar CV"
                        >
                            {isDeleting ? (
                                <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                                <Trash2 className="size-4" />
                            )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                        <button
                            type="button"
                            onClick={handleGenerate}
                            disabled={isLocked}
                            className="text-xs flex items-center gap-1.5 text-primary hover:text-primary/80 font-bold disabled:opacity-50 px-2 py-1 rounded-lg hover:bg-primary/[0.06] transition-colors"
                        >
                            <Sparkles className="w-3.5 h-3.5" />
                            {isMagic ? "Editar Magic Resume" : "Generar Magic Resume"}
                        </button>
                        {cvIaDisponible && (
                            <button
                                type="button"
                                onClick={() => setShowImportModal(true)}
                                disabled={isLocked}
                                className="text-xs flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 font-bold disabled:opacity-50 px-2 py-1 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors"
                            >
                                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                                Importar datos desde CV
                            </button>
                        )}
                    </div>
                </div>
            ) : (
                <div className="space-y-3">
                    {cvIaDisponible && (
                        <JobyButton
                            variant="gradient"
                            size="lg"
                            onClick={() => setShowImportModal(true)}
                            disabled={isLocked}
                            leftIcon={<Sparkles className="size-5" />}
                            className="w-full"
                        >
                            Importar datos desde mi CV con IA
                        </JobyButton>
                    )}

                    <JobyButton
                        variant="soft"
                        size="lg"
                        onClick={handleGenerate}
                        disabled={isLocked}
                        leftIcon={<Sparkles className="size-5" />}
                        className="w-full"
                    >
                        Generar Magic Resume con mis datos
                    </JobyButton>

                    <div className="flex items-center gap-3 py-1">
                        <hr className="flex-1 border-border" />
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                            O sube el tuyo
                        </span>
                        <hr className="flex-1 border-border" />
                    </div>

                    <div
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => !isLocked && fileInputRef.current?.click()}
                        className={`w-full group flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-2xl transition-all cursor-pointer ${
                            isDragging
                                ? "border-primary bg-primary/[0.04]"
                                : "border-border hover:border-primary/40 hover:bg-primary/[0.03] bg-muted/30"
                        } ${isLocked ? "opacity-70 pointer-events-none" : ""}`}
                    >
                        <div
                            className={`p-4 rounded-full mb-3 transition-colors ${
                                isDragging
                                    ? "bg-primary/15 text-primary"
                                    : "bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary"
                            }`}
                        >
                            {isPending ? (
                                <Loader2 className="size-8 animate-spin" />
                            ) : (
                                <UploadCloud className="size-8" />
                            )}
                        </div>
                        <p
                            className={`text-sm font-bold ${
                                isDragging
                                    ? "text-primary"
                                    : "text-foreground group-hover:text-primary"
                            }`}
                        >
                            {isPending
                                ? "Subiendo archivo..."
                                : isDragging
                                  ? "¡Suelta el archivo aquí!"
                                  : "Haz clic o arrastra tu PDF"}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                            Máximo {TEXTO_MAX_ARCHIVO} · Solo PDF
                        </p>
                    </div>
                </div>
            )}

            <JobyConfirmDialog
                open={showConfirmDelete}
                onOpenChange={setShowConfirmDelete}
                title="¿Eliminar tu Currículum?"
                description={
                    isDeleting
                        ? "Eliminando archivo..."
                        : "Esta acción no se puede deshacer. El archivo se quitará de tu perfil."
                }
                confirmLabel={isDeleting ? "Eliminando..." : "Sí, eliminar"}
                tone="danger"
                loading={isDeleting}
                onConfirm={handleDelete}
            />
        </div>
    );
}
