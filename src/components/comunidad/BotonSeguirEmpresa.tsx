"use client";

import { useState } from "react";
import { UserPlus, UserCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { establecerSeguimientoAction } from "@/actions/comunidad/seguimientos";

interface BotonSeguirEmpresaProps {
    destinoPerfilId: number;
    inicialSiguiendo: boolean;
    inicialConteoSeguidores: number;
    nombreEmpresa?: string;
    /** Sin sesión (o para la propia empresa) solo se muestra cuántos la siguen: el servidor rechazaría el «Seguir». */
    puedeSeguir?: boolean;
}

export default function BotonSeguirEmpresa({
    destinoPerfilId,
    inicialSiguiendo,
    inicialConteoSeguidores,
    nombreEmpresa,
    puedeSeguir = true,
}: BotonSeguirEmpresaProps) {
    const [siguiendo, setSiguiendo] = useState(inicialSiguiendo);
    const [conteo, setConteo] = useState(inicialConteoSeguidores);
    const [cargando, setCargando] = useState(false);

    const handleToggle = async () => {
        const nuevoEstado = !siguiendo;
        setSiguiendo(nuevoEstado);
        setConteo(prev => nuevoEstado ? prev + 1 : Math.max(0, prev - 1));
        setCargando(true);

        const res = await establecerSeguimientoAction({
            destinoPerfilId,
            seguir: nuevoEstado,
        });

        setCargando(false);

        if (res.error) {
            // Revertir optimismo
            setSiguiendo(!nuevoEstado);
            setConteo(prev => !nuevoEstado ? prev + 1 : Math.max(0, prev - 1));
            toast.error(res.error);
        } else {
            if ("conteoSeguidores" in res && typeof res.conteoSeguidores === "number") setConteo(res.conteoSeguidores);
            // Lo que publica sale en el muro, en «Siguiendo» (antes decía «en tu inicio», donde no aparece)
            toast.success(
                nuevoEstado
                    ? `Ahora sigues a ${nombreEmpresa || "esta empresa"}. Verás sus publicaciones en Comunidad, en «Siguiendo».`
                    : `Has dejado de seguir a ${nombreEmpresa || "esta empresa"}.`
            );
        }
    };

    return (
        <div className="inline-flex items-center gap-2">
            {puedeSeguir && (
                <button
                    type="button"
                    onClick={handleToggle}
                    disabled={cargando}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all shadow-sm active:scale-95 ${
                        siguiendo
                            ? "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:hover:bg-red-950/40 dark:hover:text-red-300 dark:hover:border-red-800 group"
                            : "bg-teal-600 hover:bg-teal-700 text-white"
                    }`}
                >
                    {cargando ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                    ) : siguiendo ? (
                        <>
                            <UserCheck className="w-4 h-4 group-hover:hidden" />
                            <span className="group-hover:hidden">Siguiendo</span>
                            <span className="hidden group-hover:inline text-red-600 dark:text-red-400">Dejar de seguir</span>
                        </>
                    ) : (
                        <>
                            <UserPlus className="w-4 h-4" />
                            <span>Seguir</span>
                        </>
                    )}
                </button>
            )}

            <span className="text-xs text-stone-500 dark:text-stone-400 font-medium px-2 py-1 bg-stone-100 dark:bg-stone-800 rounded-lg">
                {conteo} {conteo === 1 ? "seguidor" : "seguidores"}
            </span>
        </div>
    );
}
