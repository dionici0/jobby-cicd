"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { ChevronRight, MapPin, UserCircle, Briefcase, Phone } from "lucide-react";
import { useRouter } from "next/navigation";
import { guardarPaso1 } from "@/actions/perfil"; 
import { cn } from "@/lib/utils";

import SelectorEstadoMunicipio from "@/components/SelectorEstadoMunicipio";
import { EJEMPLO_TELEFONO, MENSAJE_TELEFONO_INVALIDO, validarTelefono } from "@/lib/telefonoContacto";
import { JobyButton } from "@/components/joby";

// 👇 Añadimos tipos_contrato al esquema
const paso1Schema = z.object({
    estado: z.string().min(1, "Selecciona un estado"),
    municipio: z.string().min(1, "Selecciona un municipio"),
    reubicacion: z.enum(["NO_DISPONIBLE", "DENTRO_DEL_ESTADO", "NACIONAL", "INTERNACIONAL"]),
    tipos_contrato: z.array(z.enum(["ESTADIA", "MEDIO_TIEMPO", "TIEMPO_COMPLETO"])).min(1, "Selecciona al menos una opción"),
    bio: z.string().max(500, "Máximo 500 caracteres").optional().nullable(),
    // RN-POS-15 (DEC-037): opcional; formato abierto (México, Belice, …)
    telefono: z.string().refine((valor) => validarTelefono(valor).ok, { message: MENSAJE_TELEFONO_INVALIDO }),
});

type FormValues = z.infer<typeof paso1Schema>;

export default function FormPaso1({ valoresIniciales }: { valoresIniciales: FormValues }) {
    const router = useRouter();

    const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm<FormValues>({
        resolver: zodResolver(paso1Schema),
        defaultValues: valoresIniciales,
    });

    const estadoActual = watch("estado");
    const municipioActual = watch("municipio");
    const contratosActuales = watch("tipos_contrato") || []; // 👈 Vigilamos los contratos

    const onSubmit = async (data: FormValues) => {
        const idCarga = toast.loading("Guardando información...");
        const result = await guardarPaso1({
            ...data,
            bio: data.bio || "",
        });

        if (result?.error) {
            toast.dismiss(idCarga);
            toast.error(result.error);
        } else {
            toast.dismiss(idCarga);
            toast.success("¡Información personal guardada!");
            router.push("/perfil/editar/paso-2");
        }
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
            
            {/* SECCIÓN 1: UBICACIÓN */}
            <div className="bg-muted/30 p-5 rounded-2xl border border-border space-y-5">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-primary" /> Ubicación actual
                </h3>
                
                <SelectorEstadoMunicipio
                    estado={estadoActual}
                    municipio={municipioActual}
                    onEstadoChange={(e) => setValue("estado", e, { shouldValidate: true })}
                    onMunicipioChange={(m) => setValue("municipio", m, { shouldValidate: true })}
                    errorEstado={errors.estado?.message}
                    errorMunicipio={errors.municipio?.message}
                />

                <div className="space-y-1.5 pt-2">
                    <label className="text-sm font-medium text-gray-700">¿Hasta dónde te reubicarías por una buena oferta? *</label>
                    <select {...register("reubicacion")} className="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:ring-2 focus:ring-teal-500 outline-none bg-white">
                        <option value="NO_DISPONIBLE">No me mudo (Solo en mi ciudad)</option>
                        <option value="DENTRO_DEL_ESTADO">Nivel Estatal (Cualquier municipio de mi estado)</option>
                        <option value="NACIONAL">Nivel Nacional (Cualquier estado de México)</option>
                        <option value="INTERNACIONAL">Nivel Internacional (Dispuesto a salir del país)</option>
                    </select>
                </div>
            </div>

            {/* RN-POS-15 (DEC-037): teléfono opcional; la empresa lo ve solo si te selecciona */}
            <div className="bg-muted/30 p-5 rounded-2xl border border-border space-y-3">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Phone className="w-4 h-4 text-primary" /> Contacto
                </h3>
                <div className="space-y-1.5">
                    <label htmlFor="perfil-telefono" className="text-sm font-medium text-gray-700">Teléfono de contacto (opcional)</label>
                    <input
                        id="perfil-telefono"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        maxLength={25}
                        placeholder={EJEMPLO_TELEFONO}
                        {...register("telefono")}
                        className={cn("w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:ring-2 focus:ring-teal-500 outline-none bg-white", errors.telefono && "border-destructive")}
                    />
                    {errors.telefono && <p className="text-xs text-destructive">{errors.telefono.message}</p>}
                    <p className="text-xs text-muted-foreground">
                        Solo lo verá una empresa que te seleccione, junto con tu correo.
                    </p>
                </div>
            </div>

            {/* SECCIÓN 2: QUÉ BUSCAS */}
            <div className="bg-primary/[0.04] p-5 rounded-2xl border border-primary/15 space-y-4">
                <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-primary" /> ¿Qué estás buscando?
                </h3>

                <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">Tipos de oportunidad que te interesan *</label>
                    <div className="flex flex-wrap gap-2">
                        {[
                            { id: "ESTADIA", label: "Estadía Profesional" },
                            { id: "MEDIO_TIEMPO", label: "Medio Tiempo" },
                            { id: "TIEMPO_COMPLETO", label: "Tiempo Completo" }
                        ].map((tipo) => (
                            <button
                                key={tipo.id} type="button"
                                onClick={() => {
                                    const nuevos = contratosActuales.includes(tipo.id as any)
                                        ? contratosActuales.filter(c => c !== tipo.id)
                                        : [...contratosActuales, tipo.id as any];
                                    setValue("tipos_contrato", nuevos as any, { shouldValidate: true });
                                }}
                                className={cn("px-4 py-2 rounded-xl text-xs font-bold border transition-all",
                                    contratosActuales.includes(tipo.id as any)
                                    ? "bg-primary border-primary text-primary-foreground shadow-sm"
                                    : "bg-card border-border text-muted-foreground hover:border-primary/40 hover:text-foreground")}
                            >
                                {tipo.label}
                            </button>
                        ))}
                    </div>
                    {errors.tipos_contrato && <p className="text-xs text-destructive mt-1">{errors.tipos_contrato.message}</p>}
                </div>
            </div>

            {/* SECCIÓN 3: BIOGRAFÍA */}
            <div className="space-y-3">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2 border-b border-border pb-2">
                    <UserCircle className="w-4 h-4 text-primary" /> Sobre ti
                </h3>

                <div className="space-y-1.5">
                    <label className="text-sm font-medium text-foreground">Tu Elevator Pitch (Biografía)</label>
                    <textarea
                        {...register("bio")}
                        className={cn("w-full rounded-xl border border-border bg-background p-3 text-sm focus:ring-2 focus:ring-ring focus:border-ring outline-none h-32 resize-none", errors.bio && "border-destructive")}
                        placeholder="Cuéntale a las empresas qué estudias, qué te apasiona y qué estás buscando..."
                    />
                </div>
            </div>

            {/* BOTÓN DE ENVÍO */}
            <div className="flex justify-end pt-4 border-t border-border">
                <JobyButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    loading={isSubmitting}
                    loadingText="Guardando..."
                    rightIcon={<ChevronRight className="size-4" />}
                >
                    Guardar y Continuar
                </JobyButton>
            </div>
        </form>
    );
}