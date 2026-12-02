"use client";

import { useId, useState, useTransition } from "react";
import {
    X,
    FileText,
    Upload,
    ShieldCheck,
    Clock,
    Phone,
    AlertTriangle,
    ChevronRight,
    Loader2,
    Info
} from "lucide-react";
import { cn } from "@/lib/utils";
import { postularVacanteAction } from "@/actions/postulaciones";
import { toast } from "sonner";
import { useScrollLock } from "@/hooks/useScrollLock";
import { AVISO_CONTACTO_AL_POSTULAR } from "@/lib/postulaciones/contactoSeleccionado";
import {
    AVISO_CONFIRMAR_TRAMITES_ESTADIA, CAMPO_ACEPTA_TRAMITES_ESTADIA, esVacanteEstadiaProfesional, MENSAJE_AVISO_ESTADIA,
} from "@/lib/avisoEstadia";
import type { TipoContrato } from "@prisma/client";
import { MAX_BYTES_ARCHIVO, ARCHIVO_MUY_GRANDE, TEXTO_MAX_ARCHIVO } from "@/lib/limitesSubida";

interface ModalPostulacionProps {
    vacanteId: number;
    vacanteTitulo: string;
    empresaNombre: string;
    tieneCVPerfil: boolean;
    /** RN-POS-16: con una estadía muestra el aviso y su casilla, también al editar. Obligatorio para no perderlo. */
    tipoContrato: TipoContrato;
    isEdit?: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

export default function ModalPostulacion({
    vacanteId,
    vacanteTitulo,
    empresaNombre,
    tieneCVPerfil,
    tipoContrato,
    isEdit = false,
    onClose,
    onSuccess
}: ModalPostulacionProps) {
    useScrollLock();
    const idTitulo = useId();
    const [isPending, startTransition] = useTransition();
    const [opcionCV, setOpcionCV] = useState<"perfil" | "nuevo">(tieneCVPerfil ? "perfil" : "nuevo");
    const [archivoNuevo, setArchivoNuevo] = useState<File | null>(null);
    const [aceptaTramitesEstadia, setAceptaTramitesEstadia] = useState(false);

    const requiereAvisoEstadia = esVacanteEstadiaProfesional({ tipo_contrato: tipoContrato });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (requiereAvisoEstadia && !aceptaTramitesEstadia) {
            return toast.error(AVISO_CONFIRMAR_TRAMITES_ESTADIA);
        }

        const formData = new FormData();
        formData.append("vacanteId", vacanteId.toString());
        formData.append("opcionCV", opcionCV);
        // RN-POS-16: el servidor también revisa la casilla de los trámites de estadía
        if (requiereAvisoEstadia) formData.append(CAMPO_ACEPTA_TRAMITES_ESTADIA, "true");

        if (opcionCV === "nuevo") {
            if (!archivoNuevo) {
                return toast.error("Por favor selecciona un archivo PDF.");
            }
            formData.append("nuevo_cv", archivoNuevo);
        }

        startTransition(async () => {
            const result = await postularVacanteAction(formData);
            if (result.success) {
                toast.success(result.message);
                onSuccess();
                onClose();
            } else {
                toast.error(result.error);
            }
        });
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
            {/* HZ-101: el panel nunca pasa del alto de la pantalla; si no cabe, el formulario se desplaza por dentro */}
            <div
                role="dialog"
                aria-labelledby={idTitulo}
                className="bg-white rounded-[40px] w-full max-w-lg max-h-full flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 slide-in-from-bottom-4 duration-300 border border-white/20"
            >
                {/* Header */}
                <div className="bg-gradient-to-br from-gray-900 to-gray-800 p-8 text-white relative h-32 shrink-0 flex flex-col justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar"
                        className="absolute top-6 right-6 p-2 hover:bg-white/10 rounded-full transition-all"
                    >
                        <X className="w-5 h-5" />
                    </button>
                    <h2 id={idTitulo} className="text-2xl font-black leading-tight">
                        {isEdit ? "Editar Postulación" : "Postularse a Vacante"}
                    </h2>
                    <p className="text-gray-400 text-xs font-bold uppercase tracking-widest mt-1 truncate">
                        {vacanteTitulo} @ {empresaNombre}
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="p-8 min-h-0 overflow-y-auto overscroll-contain">
                    {requiereAvisoEstadia && (
                        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                            <div className="flex items-start gap-3">
                                <Info className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                                <div className="space-y-1">
                                    <p className="text-xs font-black uppercase tracking-tighter text-amber-900">
                                        Vacante de estadía profesional
                                    </p>
                                    <p className="text-xs text-amber-900/80 leading-relaxed">
                                        {MENSAJE_AVISO_ESTADIA}
                                    </p>
                                </div>
                            </div>
                            <label className="flex items-start gap-2 text-xs text-amber-900 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={aceptaTramitesEstadia}
                                    onChange={(event) => setAceptaTramitesEstadia(event.target.checked)}
                                    className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                                />
                                <span>
                                    Entiendo que debo completar los trámites de estadía ante Vinculación Académica antes de iniciar formalmente con la empresa.
                                </span>
                            </label>
                        </div>
                    )}

                    {/* Selección de CV */}
                    <div className="space-y-4 mb-8">
                        <label className="text-xs font-black text-gray-400 uppercase tracking-widest mb-2 block">
                            Selecciona tu Currículum Vitae (PDF)
                        </label>
                        
                        <div className="grid grid-cols-1 gap-3">
                            {/* Opción A: Perfil */}
                            <button
                                type="button"
                                disabled={!tieneCVPerfil}
                                onClick={() => setOpcionCV("perfil")}
                                className={cn(
                                    "flex items-center gap-4 p-5 rounded-[24px] border-2 transition-all text-left group",
                                    opcionCV === "perfil" 
                                        ? "border-teal-500 bg-teal-50/50" 
                                        : "border-gray-100 hover:border-gray-200 bg-white",
                                    !tieneCVPerfil && "opacity-50 grayscale cursor-not-allowed"
                                )}
                            >
                                <div className={cn(
                                    "w-12 h-12 rounded-2xl flex items-center justify-center transition-colors",
                                    opcionCV === "perfil" ? "bg-teal-500 text-white" : "bg-gray-100 text-gray-400 group-hover:bg-gray-200"
                                )}>
                                    <FileText className="w-6 h-6" />
                                </div>
                                <div className="flex-1">
                                    <p className={cn("text-sm font-black", opcionCV === "perfil" ? "text-teal-900" : "text-gray-700")}>
                                        Usar mi CV del perfil
                                    </p>
                                    <p className="text-xs font-bold text-gray-400">
                                        {tieneCVPerfil ? "Se envía una copia del CV de tu perfil" : "No tienes un CV guardado"}
                                    </p>
                                </div>
                                <div className={cn(
                                    "w-6 h-6 rounded-full border-2 flex items-center justify-center",
                                    opcionCV === "perfil" ? "border-teal-500 bg-teal-500" : "border-gray-200"
                                )}>
                                    {opcionCV === "perfil" && <div className="w-2 h-2 rounded-full bg-white" />}
                                </div>
                            </button>

                            {/* Opción B: Nuevo */}
                            <div
                                onClick={() => setOpcionCV("nuevo")}
                                className={cn(
                                    "p-5 rounded-[24px] border-2 transition-all cursor-pointer group",
                                    opcionCV === "nuevo" 
                                        ? "border-teal-500 bg-teal-50/50" 
                                        : "border-gray-100 hover:border-gray-200 bg-white"
                                )}
                            >
                                <div className="flex items-center gap-4 mb-3">
                                    <div className={cn(
                                        "w-12 h-12 rounded-2xl flex items-center justify-center transition-colors",
                                        opcionCV === "nuevo" ? "bg-teal-500 text-white" : "bg-gray-100 text-gray-400 group-hover:bg-gray-200"
                                    )}>
                                        <Upload className="w-6 h-6" />
                                    </div>
                                    <div className="flex-1">
                                        <p className={cn("text-sm font-black", opcionCV === "nuevo" ? "text-teal-900" : "text-gray-700")}>
                                            Subir un CV específico
                                        </p>
                                        <p className="text-xs font-bold text-gray-400">Sólo archivos PDF (máx. {TEXTO_MAX_ARCHIVO})</p>
                                    </div>
                                    <div className={cn(
                                        "w-6 h-6 rounded-full border-2 flex items-center justify-center",
                                        opcionCV === "nuevo" ? "border-teal-500 bg-teal-500" : "border-gray-200"
                                    )}>
                                        {opcionCV === "nuevo" && <div className="w-2 h-2 rounded-full bg-white" />}
                                    </div>
                                </div>

                                {opcionCV === "nuevo" && (
                                    <div className="mt-4 animate-in slide-in-from-top-2">
                                        <input 
                                            type="file" 
                                            accept=".pdf"
                                            onChange={(e) => {
                                                const archivo = e.target.files?.[0] || null;
                                                // HZ-113: se avisa antes de enviar, en lugar del error de Vercel
                                                if (archivo && archivo.size > MAX_BYTES_ARCHIVO) {
                                                    toast.error(ARCHIVO_MUY_GRANDE);
                                                    e.target.value = "";
                                                    setArchivoNuevo(null);
                                                    return;
                                                }
                                                setArchivoNuevo(archivo);
                                            }}
                                            className="block w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-black file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Advertencias */}
                    <div className="bg-gray-50 rounded-[28px] p-6 space-y-4 mb-8 border border-gray-100">
                        <div className="flex items-start gap-3">
                            <ShieldCheck className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-xs font-black text-gray-800 uppercase tracking-tighter">Copia fija de tu postulación</p>
                                <p className="text-[10px] font-bold text-gray-500 leading-tight">
                                    Tu perfil y CV se «congelarán» para esta empresa. Si editas tu perfil general después de postularte, la empresa seguirá viendo esta versión.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <Clock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-xs font-black text-gray-800 uppercase tracking-tighter">Período de Gracia</p>
                                <p className="text-[10px] font-bold text-gray-500 leading-tight">
                                    Tendrás **5 minutos** para cancelar o modificar tu solicitud. Pasado ese tiempo, el envío será definitivo.
                                </p>
                            </div>
                        </div>
                        {/* RN-POS-15 (DEC-037) */}
                        <div className="flex items-start gap-3">
                            <Phone className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-xs font-black text-gray-800 uppercase tracking-tighter">Tus datos de contacto</p>
                                <p className="text-[10px] font-bold text-gray-500 leading-tight">{AVISO_CONTACTO_AL_POSTULAR}</p>
                            </div>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={isPending}
                        className="w-full py-4.5 bg-gray-900 hover:bg-teal-600 text-white font-black rounded-[24px] transition-all flex items-center justify-center gap-3 shadow-xl shadow-gray-200 hover:shadow-teal-100 disabled:opacity-50"
                    >
                        {isPending ? (
                            <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                Procesando...
                            </>
                        ) : (
                            <>
                                {isEdit ? "Actualizar Postulación" : "Confirmar y Enviar Postulación"}
                                <ChevronRight className="w-5 h-5" />
                            </>
                        )}
                    </button>
                    
                    <button 
                        type="button" 
                        onClick={onClose}
                        className="w-full text-center mt-6 text-xs font-bold text-gray-400 hover:text-gray-600 transition-colors uppercase tracking-widest"
                    >
                        Cancelar y volver
                    </button>
                </form>
            </div>
        </div>
    );
}
