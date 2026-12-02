"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { irAlLogin } from "@/lib/auth/irAlLogin";

const LS_CHECK_KEY = "joby_notif_last_check";
const LS_REV_KEY = "joby_notif_last_revision";
const INTERVALO_BASE_MS = 45000; // 45 segundos

export function useNotificacionesLigeras() {
    const router = useRouter();
    const lastRevisionRef = useRef<string | null>(null);
    const initializedRef = useRef<boolean>(false);
    const timeoutIdRef = useRef<NodeJS.Timeout | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);

    useEffect(() => {
        let isMounted = true;
        let isTabVisible = typeof document !== "undefined" ? !document.hidden : true;
        let errorCount = 0;

        const procesarNuevaRevision = (nuevaRevision: string) => {
            if (!initializedRef.current) {
                lastRevisionRef.current = nuevaRevision;
                initializedRef.current = true;
                return;
            }

            if (lastRevisionRef.current !== null && nuevaRevision !== lastRevisionRef.current) {
                lastRevisionRef.current = nuevaRevision;

                toast.info("Actualización en tus postulaciones", {
                    description: "Tienes novedades recientes en tu proceso.",
                    action: {
                        label: "Ver",
                        onClick: () => router.push("/mis-postulaciones")
                    },
                    duration: 7000
                });

                router.refresh();
            }
        };

        const scheduleNext = (delayMs: number) => {
            if (!isMounted) return;
            if (timeoutIdRef.current) clearTimeout(timeoutIdRef.current);
            timeoutIdRef.current = setTimeout(checkVersion, delayMs);
        };

        const checkVersion = async () => {
            if (!isMounted || !isTabVisible) return;

            // Sincronización multi-pestaña mediante localStorage:
            // Si otra pestaña ya consultó en los últimos 35 segundos, reutilizamos el valor
            try {
                const ultimoCheckStr = localStorage.getItem(LS_CHECK_KEY);
                const ultimaRevStr = localStorage.getItem(LS_REV_KEY);
                const ahora = Date.now();

                if (ultimoCheckStr && ahora - Number(ultimoCheckStr) < 35000 && ultimaRevStr) {
                    procesarNuevaRevision(ultimaRevStr);
                    scheduleNext(INTERVALO_BASE_MS);
                    return;
                }
            } catch {
                // Silencioso si localStorage no está disponible
            }

            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
            abortControllerRef.current = new AbortController();

            try {
                const res = await fetch("/api/notificaciones/version", {
                    cache: "no-store",
                    signal: abortControllerRef.current.signal
                });

                if (!res.ok) {
                    if (res.status === 401 || res.status === 403) {
                        // RN-CTA-10: la sesión se cortó (cuenta desactivada o contraseña cambiada). El login
                        // dice por qué; así una pestaña abierta no se queda sin aviso.
                        irAlLogin("/login");
                        return;
                    }
                    errorCount++;
                    const backoff = Math.min(90000, INTERVALO_BASE_MS * Math.pow(1.4, errorCount));
                    scheduleNext(backoff);
                    return;
                }

                const data = await res.json();
                if (!data.ok) {
                    scheduleNext(INTERVALO_BASE_MS);
                    return;
                }

                errorCount = 0;
                const nuevaRevision = String(data.revision);

                // Compartir resultado con otras pestañas
                try {
                    localStorage.setItem(LS_CHECK_KEY, String(Date.now()));
                    localStorage.setItem(LS_REV_KEY, nuevaRevision);
                } catch {}

                procesarNuevaRevision(nuevaRevision);
                scheduleNext(INTERVALO_BASE_MS);

            } catch (err: any) {
                if (err?.name === "AbortError") return;
                errorCount++;
                const backoff = Math.min(90000, INTERVALO_BASE_MS + errorCount * 10000);
                scheduleNext(backoff);
            }
        };

        // Escuchar sincronización de otras pestañas en tiempo real
        const handleStorageChange = (e: StorageEvent) => {
            if (e.key === LS_REV_KEY && e.newValue) {
                procesarNuevaRevision(e.newValue);
            }
        };

        const handleVisibilityChange = () => {
            if (document.hidden) {
                isTabVisible = false;
                if (timeoutIdRef.current) clearTimeout(timeoutIdRef.current);
                if (abortControllerRef.current) abortControllerRef.current.abort();
            } else {
                isTabVisible = true;
                // Al volver al foco, revisar con un pequeño delay
                scheduleNext(1500);
            }
        };

        window.addEventListener("storage", handleStorageChange);
        document.addEventListener("visibilitychange", handleVisibilityChange);

        // Primer chequeo con delay suave para permitir que la página cargue primero
        const initialTimer = setTimeout(checkVersion, 2000);

        return () => {
            isMounted = false;
            clearTimeout(initialTimer);
            if (timeoutIdRef.current) clearTimeout(timeoutIdRef.current);
            if (abortControllerRef.current) abortControllerRef.current.abort();
            window.removeEventListener("storage", handleStorageChange);
            document.removeEventListener("visibilitychange", handleVisibilityChange);
        };
    }, [router]);
}
