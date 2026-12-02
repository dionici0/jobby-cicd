"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ChevronRight, Phone } from "lucide-react";
import { guardarTelefonoEmpresa } from "@/actions/perfilEmpresa";
import { cn } from "@/lib/utils";

/** RN-EMP-11: la empresa aprobada cambia su teléfono sin tocar el contacto autorizado (DEC-017). */
export default function FormTelefonoEmpresa({ telefonoInicial }: { telefonoInicial: string }) {
    const router = useRouter();
    const [telefono, setTelefono] = useState(telefonoInicial);
    const [error, setError] = useState<string | null>(null);
    const [pendiente, iniciar] = useTransition();

    const guardar = (event: React.FormEvent) => {
        event.preventDefault();
        if (!/^(\d{10})?$/.test(telefono.trim())) {
            setError("El teléfono debe tener 10 dígitos.");
            return;
        }
        setError(null);
        iniciar(async () => {
            const resultado = await guardarTelefonoEmpresa({ telefono_contacto: telefono });
            if (resultado?.error) {
                toast.error(resultado.error);
                return;
            }
            toast.success("Teléfono guardado.");
            router.push("/empresa/perfil-empresa/editar/paso-3");
        });
    };

    return (
        <form onSubmit={guardar} className="space-y-8">
            <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 space-y-5">
                <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                    <Phone className="w-4 h-4 text-violet-600" /> Contacto Directo
                </h3>
                <div className="flex flex-col space-y-1.5">
                    <label htmlFor="telefono_contacto" className="text-sm font-medium text-gray-700">
                        Teléfono de contacto <span className="text-gray-400">(10 dígitos)</span>
                    </label>
                    <input
                        id="telefono_contacto"
                        type="tel"
                        value={telefono}
                        onChange={(event) => setTelefono(event.target.value)}
                        className={cn(
                            "w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:ring-2 focus:ring-violet-500 outline-none max-w-sm",
                            error && "border-red-500",
                        )}
                        placeholder="9831234567"
                        maxLength={10}
                    />
                    {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
                    <p className="text-[11px] text-gray-400">Solo dígitos, sin espacios ni guiones.</p>
                </div>
            </div>

            <div className="flex justify-between pt-4 border-t border-gray-100">
                <button type="button" onClick={() => router.push("/empresa/perfil-empresa/editar/paso-1")} className="flex items-center text-sm font-medium text-gray-600 hover:bg-gray-100 px-4 py-2.5 rounded-xl transition-colors">
                    <ArrowLeft className="w-4 h-4 mr-1" /> Atrás
                </button>
                <button type="submit" disabled={pendiente} className="flex items-center bg-violet-600 text-white text-sm font-bold px-6 py-2.5 rounded-xl hover:bg-violet-700 transition-colors shadow-sm disabled:opacity-50">
                    {pendiente ? "Guardando..." : "Guardar y Continuar"} <ChevronRight className="w-4 h-4 ml-1" />
                </button>
            </div>
        </form>
    );
}
