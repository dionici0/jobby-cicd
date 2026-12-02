"use client";

import { useState, useTransition } from "react";
import { LogOut, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { mobileLogoutAction } from "@/actions/auth";
import { ConfirmDialog } from "./ConfirmDialog";

/**
 * Botón "Cerrar sesión" para la app móvil.
 *
 * Flujo:
 *   1. Usuario toca el botón.
 *   2. Se abre un ConfirmDialog preguntando "¿Cerrar sesión?".
 *   3. Si confirma → llama `mobileLogoutAction` que borra cookies y
 *      redirige a `/m/login`.
 *   4. Si cancela → cierra el diálogo, no pasa nada.
 *
 * La action hace redirect internamente — sin try/catch en el client
 * para no atrapar el NEXT_REDIRECT.
 *
 * Como el redirect corta la ejecución antes de que el toast se muestre,
 * NO usamos toast.success aquí (igual que antes): el usuario ve el
 * cambio de pantalla como confirmación. Si la action falla por algún
 * motivo excepcional, mostramos toast.error.
 */
export function BotonCerrarSesion() {
    const [open, setOpen] = useState(false);
    const [pending, startTransition] = useTransition();

    function handleConfirm() {
        startTransition(async () => {
            try {
                // mobileLogoutAction hace redirect a /m/login — esto
                // propaga NEXT_REDIRECT y nunca retorna.
                await mobileLogoutAction();
            } catch {
                toast.error("No se pudo cerrar la sesión. Intenta de nuevo.");
                setOpen(false);
            }
        });
    }

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                disabled={pending}
                className={[
                    "m-press m-no-tap-highlight",
                    "w-full flex items-center justify-between gap-3 px-4 py-3.5",
                    "text-start hover:bg-destructive/5 active:bg-destructive/10 transition-colors",
                    "disabled:opacity-60 disabled:cursor-wait",
                ].join(" ")}
            >
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-destructive">
                        Cerrar sesión
                    </p>
                    <p className="text-[11px] text-muted-foreground leading-snug">
                        Saldrás de tu cuenta en este dispositivo.
                    </p>
                </div>
                <LogOut className="w-5 h-5 text-destructive shrink-0" />
            </button>

            <ConfirmDialog
                open={open}
                onClose={() => !pending && setOpen(false)}
                onConfirm={handleConfirm}
                title="¿Cerrar sesión?"
                description="Tendrás que volver a iniciar sesión para usar la app. Tus datos en Joby no se eliminan."
                confirmText="Sí, cerrar sesión"
                cancelText="Cancelar"
                variant="danger"
                loading={pending}
            />
        </>
    );
}
