"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Shield, ChevronDown, Loader2 } from "lucide-react";
import { actualizarPasswordEstudiante } from "@/actions/perfil";
import { validarPassword } from "@/lib/configuracionEstudiante";

interface SeccionSeguridadProps {
    isOpen: boolean;
    onToggle: () => void;
}

/** Sección de acordeón para cambiar la contraseña. Extraída de FormConfiguracion. */
export default function SeccionSeguridad({ isOpen, onToggle }: SeccionSeguridadProps) {
    const [passwordActual, setPasswordActual] = useState("");
    const [passwordNuevo, setPasswordNuevo] = useState("");
    const [confirmarPasswordNuevo, setConfirmarPasswordNuevo] = useState("");
    const [passwordLoading, setPasswordLoading] = useState(false);
    const [passwordErrors, setPasswordErrors] = useState<{ [key: string]: string }>({});
    const router = useRouter();

    const handlePasswordSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const errs = validarPassword({ passwordActual, passwordNuevo, confirmarPasswordNuevo });
        setPasswordErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setPasswordLoading(true);
        try {
            const res = await actualizarPasswordEstudiante({
                passwordActual,
                passwordNuevo
            });

            if (res.error) {
                toast.error("Error al cambiar contraseña", { description: res.error });
            } else {
                // RN-CTA-17: cambiar la contraseña cierra todas las sesiones, también esta
                toast.success("¡Contraseña actualizada!", {
                    description: "Por seguridad cerramos tu sesión en todos tus dispositivos. Entra con tu nueva contraseña.",
                });
                setPasswordActual("");
                setPasswordNuevo("");
                setConfirmarPasswordNuevo("");
                router.push("/login");
            }
        } catch {
            toast.error("Ocurrió un error inesperado al cambiar la contraseña.");
        } finally {
            setPasswordLoading(false);
        }
    };

    return (
        <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden transition-all duration-300">
            <button
                type="button"
                onClick={onToggle}
                className="w-full flex items-center justify-between p-6 sm:p-8 text-left hover:bg-muted/60 transition-colors focus:outline-none cursor-pointer"
            >
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-primary/10 text-primary rounded-2xl">
                        <Shield className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-foreground">Seguridad (Contraseña)</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">Actualiza tus credenciales de acceso</p>
                    </div>
                </div>
                <ChevronDown className={`w-5 h-5 text-muted-foreground transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} />
            </button>

            <div className={`transition-all duration-300 ease-in-out overflow-hidden ${isOpen
                    ? "max-h-[800px] opacity-100 border-t border-border"
                    : "max-h-0 opacity-0 pointer-events-none"
                }`}>
                <form onSubmit={handlePasswordSubmit} className="p-6 sm:p-8 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="passwordActual">Contraseña actual *</Label>
                            <Input
                                id="passwordActual"
                                type="password"
                                value={passwordActual}
                                onChange={(e) => setPasswordActual(e.target.value)}
                                placeholder="••••••••"
                                className={passwordErrors.passwordActual ? "border-destructive focus-visible:ring-destructive" : ""}
                            />
                            {passwordErrors.passwordActual && <p className="text-xs text-destructive font-semibold">{passwordErrors.passwordActual}</p>}
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="passwordNuevo">Nueva contraseña *</Label>
                            <Input
                                id="passwordNuevo"
                                type="password"
                                value={passwordNuevo}
                                onChange={(e) => setPasswordNuevo(e.target.value)}
                                placeholder="Mín. 8 caracteres"
                                className={passwordErrors.passwordNuevo ? "border-destructive focus-visible:ring-destructive" : ""}
                            />
                            {passwordErrors.passwordNuevo && <p className="text-xs text-destructive font-semibold">{passwordErrors.passwordNuevo}</p>}
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="confirmarPasswordNuevo">Confirmar nueva contraseña *</Label>
                            <Input
                                id="confirmarPasswordNuevo"
                                type="password"
                                value={confirmarPasswordNuevo}
                                onChange={(e) => setConfirmarPasswordNuevo(e.target.value)}
                                placeholder="Repite la contraseña"
                                className={passwordErrors.confirmarPasswordNuevo ? "border-destructive focus-visible:ring-destructive" : ""}
                            />
                            {passwordErrors.confirmarPasswordNuevo && <p className="text-xs text-destructive font-semibold">{passwordErrors.confirmarPasswordNuevo}</p>}
                        </div>
                    </div>

                    <div className="flex items-center justify-end pt-4 border-t border-border mt-6">
                        <Button
                            type="submit"
                            disabled={passwordLoading}
                            className="font-bold px-8 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-sm transition-all"
                        >
                            {passwordLoading ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Actualizando...
                                </>
                            ) : (
                                "Actualizar contraseña"
                            )}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}