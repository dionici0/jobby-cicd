"use client";

import { useEffect } from "react";
import { irAlLogin } from "@/lib/auth/irAlLogin";

const INTERVALO_MS = 60_000;

/**
 * RN-CTA-10: revisa cada minuto, mientras la pestaña está a la vista, que la sesión siga sirviendo. Si se
 * cortó, lleva al login, que dice por qué. Es para los paneles que no consultan la campana.
 */
export default function VigiaSesion({ rutaLogin }: { rutaLogin: string }) {
    useEffect(() => {
        let activo = true;
        let temporizador: ReturnType<typeof setTimeout> | null = null;

        const programar = (esperaMs: number) => {
            if (!activo) return;
            if (temporizador) clearTimeout(temporizador);
            temporizador = setTimeout(revisar, esperaMs);
        };

        async function revisar() {
            if (!activo || document.hidden) return;
            try {
                const res = await fetch("/api/notificaciones/version", { cache: "no-store" });
                if (res.status === 401 || res.status === 403) {
                    irAlLogin(rutaLogin);
                    return;
                }
            } catch {
                // Sin red: se vuelve a revisar en el siguiente intervalo
            }
            programar(INTERVALO_MS);
        }

        const alCambiarVisibilidad = () => {
            if (!document.hidden) programar(1_500);
        };

        document.addEventListener("visibilitychange", alCambiarVisibilidad);
        programar(INTERVALO_MS);

        return () => {
            activo = false;
            if (temporizador) clearTimeout(temporizador);
            document.removeEventListener("visibilitychange", alCambiarVisibilidad);
        };
    }, [rutaLogin]);

    return null;
}
