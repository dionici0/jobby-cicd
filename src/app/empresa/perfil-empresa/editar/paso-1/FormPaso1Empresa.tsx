"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { ChevronRight, MapPin, Building2, FileText, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { guardarConstanciaFiscal, guardarPaso1Empresa } from "@/actions/perfilEmpresa";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import SelectorEstadoMunicipio from "@/components/SelectorEstadoMunicipio";
import { formatearInstante } from "@/lib/fechasChetumal";

// Validación RFC mexicano: 3-4 letras + 6 dígitos + 3 alfanuméricos
const rfcRegex = /^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$/i;

const paso1EmpresaSchema = z.object({
    rfc: z.string()
        .min(1, "El RFC es obligatorio")
        .regex(rfcRegex, "RFC inválido. Formato esperado: XAXX010101000"),
    razon_social: z.string()
        .min(3, "La razón social debe tener al menos 3 caracteres")
        .max(200, "Máximo 200 caracteres"),
    estado: z.string().min(1, "Selecciona un estado"),
    municipio: z.string().min(1, "Selecciona un municipio"),
});

type FormValues = z.infer<typeof paso1EmpresaSchema>;

interface FormPaso1EmpresaProps {
    valoresIniciales: FormValues;
    constanciaFiscal: {
        disponible: boolean;
        validada: boolean;
        subidaAt: string | null;
    };
}

export default function FormPaso1Empresa({ valoresIniciales, constanciaFiscal }: FormPaso1EmpresaProps) {
    const router = useRouter();
    const [archivoFiscal, setArchivoFiscal] = useState<File | null>(null);
    const [errorArchivo, setErrorArchivo] = useState<string | null>(null);

    const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm<FormValues>({
        resolver: zodResolver(paso1EmpresaSchema),
        defaultValues: valoresIniciales,
    });

    const estadoActual = watch("estado");
    const municipioActual = watch("municipio");

    const onSubmit = async (data: FormValues) => {
        const cambioIdentidadFiscal =
            data.rfc.trim().toUpperCase() !== valoresIniciales.rfc.trim().toUpperCase() ||
            data.razon_social.trim() !== valoresIniciales.razon_social.trim();
        const yaTieneConstancia = constanciaFiscal.disponible || constanciaFiscal.validada;

        if (!archivoFiscal && (!yaTieneConstancia || cambioIdentidadFiscal)) {
            setErrorArchivo("Adjunta una Constancia de Situación Fiscal para validar el RFC y la razón social.");
            return;
        }

        setErrorArchivo(null);
        const idCarga = toast.loading("Guardando datos legales...");
        const result = await guardarPaso1Empresa(data);

        if (result?.error) {
            toast.dismiss(idCarga);
            toast.error(result.error);
            return;
        }

        if (archivoFiscal) {
            const formData = new FormData();
            formData.set("constanciaFiscal", archivoFiscal);
            const resultadoArchivo = await guardarConstanciaFiscal(formData);

            if (resultadoArchivo?.error) {
                toast.dismiss(idCarga);
                toast.error(resultadoArchivo.error);
                return;
            }
        }

        toast.dismiss(idCarga);
        toast.success("Datos legales y constancia guardados.");
        router.push("/empresa/perfil-empresa/editar/paso-2");
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
            
            {/* SECCIÓN 1: DATOS DE FACTURACIÓN */}
            <div className="bg-violet-50/40 p-5 rounded-2xl border border-violet-100 space-y-5">
                <h3 className="text-sm font-bold text-violet-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-violet-600" /> Datos de Facturación
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* RFC */}
                    <div className="flex flex-col space-y-1.5">
                        <label className="text-sm font-medium text-gray-700">RFC *</label>
                        <input
                            {...register("rfc")}
                            type="text"
                            className={cn(
                                "w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:ring-2 focus:ring-violet-500 outline-none uppercase",
                                errors.rfc && "border-red-500"
                            )}
                            placeholder="XAXX010101000"
                            maxLength={13}
                        />
                        {errors.rfc && <p className="text-xs text-red-500">{errors.rfc.message}</p>}
                    </div>

                    {/* RAZÓN SOCIAL */}
                    <div className="flex flex-col space-y-1.5">
                        <label className="text-sm font-medium text-gray-700">Razón Social *</label>
                        <input
                            {...register("razon_social")}
                            type="text"
                            className={cn(
                                "w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:ring-2 focus:ring-violet-500 outline-none",
                                errors.razon_social && "border-red-500"
                            )}
                            placeholder="Ej: Grupo Experiencias Xcaret S.A.P.I. de C.V."
                        />
                        {errors.razon_social && <p className="text-xs text-red-500">{errors.razon_social.message}</p>}
                    </div>
                </div>
            </div>

            {/* SECCIÓN 2: UBICACIÓN */}
            <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 space-y-5">
                <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-violet-600" /> Ubicación de la Empresa
                </h3>
                
                <SelectorEstadoMunicipio
                    estado={estadoActual}
                    municipio={municipioActual}
                    onEstadoChange={(e) => setValue("estado", e, { shouldValidate: true })}
                    onMunicipioChange={(m) => setValue("municipio", m, { shouldValidate: true })}
                    errorEstado={errors.estado?.message}
                    errorMunicipio={errors.municipio?.message}
                />
            </div>

            <div className="bg-amber-50/70 p-5 rounded-2xl border border-amber-200 space-y-4">
                <div className="flex items-start gap-3">
                    <FileText className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                    <div>
                        <h3 className="text-sm font-bold text-amber-950">Constancia de Situación Fiscal</h3>
                        <p className="text-sm text-amber-900/80 mt-1">
                            Adjunta un PDF emitido durante los últimos 3 meses. Vinculación cotejará el RFC y la razón social antes de verificar tu empresa.
                        </p>
                        <p className="text-xs text-amber-900/70 mt-2">
                            El documento solo estará disponible para el equipo que revisa empresas. Se elimina después de la revisión y no aparece en tu perfil público.
                        </p>
                        {/* RN-EMP-12 (DEC-021). Texto provisional, fila 13 de «Detalles por definir» */}
                        <p className="text-xs text-amber-900/70 mt-1">
                            Si no envías tu solicitud a revisión en 30 días, borramos la constancia y tendrás que subirla de nuevo.
                        </p>
                        <p className="text-xs text-amber-900/70 mt-1">
                            No adjuntes identificaciones personales, datos bancarios ni otros documentos que no se solicitan aquí.
                        </p>
                    </div>
                </div>

                {constanciaFiscal.validada ? (
                    <div className="rounded-xl bg-white border border-emerald-200 p-3 text-sm text-emerald-800">
                        Constancia revisada. Si cambias el RFC o la razón social, tendrás que adjuntar una nueva.
                    </div>
                ) : constanciaFiscal.disponible ? (
                    <div className="rounded-xl bg-white border border-amber-200 p-3 text-sm text-amber-900">
                        Constancia cargada{constanciaFiscal.subidaAt ? ` el ${formatearInstante(constanciaFiscal.subidaAt, "numerica")}` : ""}; pendiente de revisión.
                    </div>
                ) : null}

                <div className="space-y-1.5">
                    <label htmlFor="constanciaFiscal" className="text-sm font-medium text-gray-800">
                        {constanciaFiscal.validada ? "Reemplazar constancia (opcional)" : "Archivo PDF *"}
                    </label>
                    <input
                        id="constanciaFiscal"
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={(event) => {
                            const file = event.target.files?.[0] || null;
                            setArchivoFiscal(file);
                            setErrorArchivo(null);
                            if (file && file.size > 4 * 1024 * 1024) {
                                event.target.value = "";
                                setArchivoFiscal(null);
                                setErrorArchivo("El PDF no debe exceder 4 MB.");
                            }
                        }}
                        className="block w-full text-sm text-gray-700 file:mr-4 file:rounded-lg file:border-0 file:bg-white file:px-4 file:py-2 file:text-sm file:font-semibold file:text-violet-700 hover:file:bg-violet-50"
                    />
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5" /> Solo PDF, máximo 4 MB.
                    </p>
                    {archivoFiscal && <p className="text-xs text-emerald-700">Seleccionado: {archivoFiscal.name}</p>}
                    {errorArchivo && <p role="alert" className="text-xs text-red-600">{errorArchivo}</p>}
                </div>
            </div>

            {/* BOTÓN DE ENVÍO */}
            <div className="flex justify-end pt-4 border-t border-gray-100">
                <Button type="submit" disabled={isSubmitting} className="bg-violet-600 hover:bg-violet-700 px-8 rounded-xl shadow-sm">
                    {isSubmitting ? "Guardando..." : "Guardar y Continuar"} <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
            </div>
        </form>
    );
}
