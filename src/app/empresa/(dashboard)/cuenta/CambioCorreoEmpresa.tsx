"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyRound, MailCheck } from "lucide-react";
import {
    cancelarCambioCorreoAction, confirmarCambioCorreoAction, reenviarCodigoCambioAction, solicitarCambioCorreoAction,
} from "@/actions/cuentaEmpresa";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { AVISO_LOGIN_CORREO_CAMBIADO, AVISO_LOGIN_CORREO_CAMBIADO_SIN_ENLACE } from "@/lib/empresas/avisosCambioCorreo";

type Contacto = { nombre: string; apellidoPaterno: string; apellidoMaterno: string; cargo: string };

/**
 * RN-EMP-16 (DEC-018): cambio de correo en dos pasos. Primero el correo nuevo y la contraseña (el código va al
 * correo nuevo); después el código, los datos de la persona responsable y su declaración. Textos provisionales:
 * fila 13 de «Detalles por definir».
 */
export default function CambioCorreoEmpresa({ correoActual, contacto, enCurso }: {
    correoActual: string;
    contacto: Contacto;
    enCurso: { correoNuevo: string; vencido: boolean; agotado: boolean } | null;
}) {
    const router = useRouter();
    const [abierto, setAbierto] = useState(false);
    const [pendiente, iniciar] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const [solicitud, setSolicitud] = useState({ correoNuevo: "", password: "" });
    const [datos, setDatos] = useState({ codigo: "", ...contacto, autorizado: false });

    type Resultado = { success: true; message: string; enlaceEnviado?: boolean } | { error: string };
    const ejecutar = (accion: () => Promise<Resultado>, alTerminar?: (resultado: { enlaceEnviado?: boolean }) => boolean | void) => {
        setError(null);
        iniciar(async () => {
            const resultado = await accion();
            if ("error" in resultado) {
                setError(resultado.error);
                return;
            }
            // `true`: ya navegó a otra pantalla, que da su propio aviso
            if (alTerminar?.(resultado) === true) return;
            toast.success(resultado.message);
            router.refresh();
        });
    };

    if (enCurso) {
        const confirmar = (event: React.FormEvent) => {
            event.preventDefault();
            // Se cerraron todas las sesiones, también esta: se entra con la contraseña que se crea con el enlace
            ejecutar(() => confirmarCambioCorreoAction(datos), ({ enlaceEnviado }) => {
                const aviso = enlaceEnviado ? AVISO_LOGIN_CORREO_CAMBIADO : AVISO_LOGIN_CORREO_CAMBIADO_SIN_ENLACE;
                router.push(`/login?tipo=empresa&aviso=${aviso}`);
                return true;
            });
        };
        return (
            <form onSubmit={confirmar} className="border-t border-gray-100 pt-6 space-y-5" aria-label="Confirmar el cambio de correo">
                <div className="flex items-start gap-3 rounded-2xl bg-violet-50 border border-violet-100 p-4">
                    <MailCheck className="w-5 h-5 text-violet-600 mt-0.5 shrink-0" />
                    <div className="text-sm text-violet-950">
                        <p>Escribe el código que enviamos a <strong className="break-all">{enCurso.correoNuevo}</strong>. Vence a los 15 minutos.</p>
                        {enCurso.vencido && <p className="mt-1 font-medium">El código venció. Pide uno nuevo.</p>}
                        {!enCurso.vencido && enCurso.agotado && <p className="mt-1 font-medium">El código dejó de servir después de 5 intentos. Pide uno nuevo.</p>}
                    </div>
                </div>

                <div className="space-y-1.5 max-w-xs">
                    <Label htmlFor="codigo">Código de 6 dígitos</Label>
                    <Input id="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={datos.codigo}
                        onChange={(e) => setDatos({ ...datos, codigo: e.target.value.replace(/\D/g, "") })} />
                </div>

                <fieldset className="space-y-4">
                    <legend className="text-sm font-semibold text-gray-800">Persona responsable de la cuenta</legend>
                    <p className="text-xs text-gray-500">Si cambió la persona, escribe sus datos. Si es la misma, déjalos como están.</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="nombre">Nombre(s)</Label>
                            <Input id="nombre" value={datos.nombre} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="apellidoPaterno">Apellido paterno</Label>
                            <Input id="apellidoPaterno" value={datos.apellidoPaterno} onChange={(e) => setDatos({ ...datos, apellidoPaterno: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="apellidoMaterno">Apellido materno (opcional)</Label>
                            <Input id="apellidoMaterno" value={datos.apellidoMaterno} onChange={(e) => setDatos({ ...datos, apellidoMaterno: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="cargo">Cargo</Label>
                            <Input id="cargo" value={datos.cargo} onChange={(e) => setDatos({ ...datos, cargo: e.target.value })} />
                        </div>
                    </div>
                    <label className="flex items-start gap-3 cursor-pointer">
                        <input type="checkbox" checked={datos.autorizado} onChange={(e) => setDatos({ ...datos, autorizado: e.target.checked })}
                            className="mt-1 h-4 w-4 rounded border-gray-300 text-violet-600 focus:ring-violet-500" />
                        <span className="text-sm text-gray-700">
                            Declaro que estoy autorizado(a) por la empresa para gestionar su cuenta y sus vacantes en Joby.
                        </span>
                    </label>
                </fieldset>

                <p className="text-xs text-gray-500">
                    Al confirmar, se cierran todas las sesiones de la cuenta, también esta, y la contraseña actual deja de servir.
                    Te enviaremos a {enCurso.correoNuevo} un enlace para crear la nueva y avisaremos a {correoActual}.
                </p>
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

                <div className="flex flex-wrap gap-3">
                    <Button type="submit" disabled={pendiente || datos.codigo.length !== 6 || !datos.autorizado} className="bg-violet-600 hover:bg-violet-700">
                        {pendiente ? "Confirmando..." : "Confirmar cambio"}
                    </Button>
                    <Button type="button" variant="outline" disabled={pendiente} onClick={() => ejecutar(reenviarCodigoCambioAction)}>
                        Reenviar código
                    </Button>
                    <Button type="button" variant="ghost" disabled={pendiente} onClick={() => ejecutar(cancelarCambioCorreoAction)}>
                        Cancelar
                    </Button>
                </div>
            </form>
        );
    }

    if (!abierto) {
        return (
            <div className="border-t border-gray-100 pt-6">
                <Button type="button" variant="outline" onClick={() => setAbierto(true)}>
                    <KeyRound className="w-4 h-4 mr-2" /> Cambiar correo
                </Button>
            </div>
        );
    }

    const pedirCodigo = (event: React.FormEvent) => {
        event.preventDefault();
        ejecutar(() => solicitarCambioCorreoAction(solicitud), () => setSolicitud({ correoNuevo: "", password: "" }));
    };

    return (
        <form onSubmit={pedirCodigo} className="border-t border-gray-100 pt-6 space-y-5" aria-label="Cambiar el correo de la cuenta">
            <p className="text-sm text-gray-600">
                Te enviaremos un código de 6 dígitos al correo nuevo. Después escribirás el código y los datos de la persona responsable.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <Label htmlFor="correoNuevo">Correo nuevo</Label>
                    <Input id="correoNuevo" type="email" autoComplete="email" value={solicitud.correoNuevo}
                        onChange={(e) => setSolicitud({ ...solicitud, correoNuevo: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="password">Tu contraseña actual</Label>
                    <PasswordInput id="password" autoComplete="current-password" value={solicitud.password}
                        onChange={(e) => setSolicitud({ ...solicitud, password: e.target.value })} />
                </div>
            </div>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={pendiente || !solicitud.correoNuevo.trim() || !solicitud.password} className="bg-violet-600 hover:bg-violet-700">
                    {pendiente ? "Enviando..." : "Enviar código"}
                </Button>
                <Button type="button" variant="ghost" disabled={pendiente} onClick={() => { setAbierto(false); setError(null); }}>
                    Cancelar
                </Button>
            </div>
        </form>
    );
}
