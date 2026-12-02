"use client"

import { useEffect } from "react";
import { toast } from "sonner";
import { useRouter, useSearchParams } from "next/navigation";

export default function AlertsInterceptor() {
    const searchParams = useSearchParams();
    const router = useRouter();

    useEffect(() => {
        const errorType = searchParams.get("error");
        
        if (errorType === "locked") {
            // RN-EMP-11, RN-EMP-13: la aprobada edita su perfil público; esto pasa en revisión, rechazada o suspendida.
            // Texto provisional, fila 13 de «Detalles por definir»
            toast.error("Edición no disponible", {
                description: "Tu perfil no se puede editar en el estado actual de tu empresa. Si tienes dudas, comunícate con Vinculación de la UT Chetumal."
            });
            // Opcional: Limpiar la URL sin recargar
            router.replace("/empresa/inicio", { scroll: false });
        }
    }, [searchParams, router]);

    return null;
}
