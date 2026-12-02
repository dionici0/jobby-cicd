"use client";

import { useState, useTransition } from "react";
import { X, CheckCircle2, XCircle, Clock, AlertCircle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { cambiarEstatusPostulacionAction } from "@/actions/postulaciones";
import { toast } from "sonner";
import { EstatusPostulacion } from "@prisma/client";
import { transicionesPostulacionPermitidas } from "@/lib/transicionesPostulacion";
import { useScrollLock } from "@/hooks/useScrollLock";
import { ETIQUETA_ESTATUS_POSTULACION } from "@/lib/vacanteEstatus";
import { MAX_CARACTERES_MENSAJE_POSTULACION } from "@/lib/reglasPostulacion";
import { AVISO_SELECCIONAR_FUERA_DE_JOBY, MENSAJES_PREDETERMINADOS, mensajeObligatorio } from "@/lib/postulaciones/textosDecision";
import { AVISO_SIN_SELECCIONAR_EN_CORRECCIONES } from "@/lib/empresas/permisosEmpresa";

const OPCIONES_DECISION = [
    EstatusPostulacion.EN_REVISION,
    EstatusPostulacion.ACEPTADA,
    EstatusPostulacion.RECHAZADA,
] as const;

const CONFIGURACION_OPCION: Record<
    (typeof OPCIONES_DECISION)[number],
    { etiqueta: string; icono: typeof Clock; iconoClase: string; activo: string; inactivo: string }
> = {
    [EstatusPostulacion.EN_REVISION]: {
        etiqueta: "En Revisión",
        icono: Clock,
        iconoClase: "text-blue-500",
        activo: "border-blue-500 bg-blue-50/50 text-blue-700 font-black",
        inactivo: "border-slate-100 hover:border-slate-200 text-slate-600 font-bold",
    },
    [EstatusPostulacion.ACEPTADA]: {
        etiqueta: "Seleccionar",
        icono: CheckCircle2,
        iconoClase: "text-emerald-500",
        activo: "border-emerald-500 bg-emerald-50/50 text-emerald-700 font-black",
        inactivo: "border-slate-100 hover:border-slate-200 text-slate-600 font-bold",
    },
    [EstatusPostulacion.RECHAZADA]: {
        etiqueta: "Rechazar",
        icono: XCircle,
        iconoClase: "text-rose-500",
        activo: "border-rose-500 bg-rose-50/50 text-rose-700 font-black",
        inactivo: "border-slate-100 hover:border-slate-200 text-slate-600 font-bold",
    },
};

interface ModalCambiarEstatusCandidatoProps {
    postulacionId: number;
    nombreCandidato: string;
    estatusActual: EstatusPostulacion;
    versionActual: number;
    /** RN-POS-06 (DEC-019): en correcciones la empresa no selecciona. */
    puedeSeleccionar?: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

export default function ModalCambiarEstatusCandidato({
    postulacionId,
    nombreCandidato,
    estatusActual,
    versionActual,
    puedeSeleccionar = true,
    onClose,
    onSuccess,
}: ModalCambiarEstatusCandidatoProps) {
    useScrollLock();
    const [isPending, startTransition] = useTransition();
    // Solo se ofrecen las transiciones permitidas desde el estatus actual.
    const opcionesDisponibles = OPCIONES_DECISION.filter((opcion) =>
        transicionesPostulacionPermitidas(estatusActual).includes(opcion) &&
        (puedeSeleccionar || opcion !== EstatusPostulacion.ACEPTADA)
    );
    const [nuevoEstatus, setNuevoEstatus] = useState<EstatusPostulacion>(
        opcionesDisponibles[0] ?? EstatusPostulacion.EN_REVISION
    );
    const [mensajePublico, setMensajePublico] = useState("");
    const [notaInterna, setNotaInterna] = useState("");
    // RN-POS-11 (DEC-030, DEC-040): obligatorio al seleccionar; opcional en «En revisión» y al rechazar
    const obligatorio = mensajeObligatorio(nuevoEstatus);
    const predeterminado = MENSAJES_PREDETERMINADOS[nuevoEstatus];

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        startTransition(async () => {
            const res = await cambiarEstatusPostulacionAction({
                postulacionId,
                nuevoEstatus,
                mensajePublico: mensajePublico.trim() || undefined,
                notaInterna: notaInterna.trim() || undefined,
                versionEsperada: versionActual,
            });

            if (res.success) {
                toast.success(res.message);
                onSuccess();
                onClose();
            } else {
                toast.error(res.error || "No se pudo actualizar el estatus.");
            }
        });
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
            <div className="bg-white rounded-[36px] w-full max-w-lg overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 border border-slate-200">
                {/* Header */}
                <div className="bg-slate-900 p-8 text-white relative">
                    <button
                        onClick={onClose}
                        className="absolute top-6 right-6 p-2 text-slate-400 hover:text-white rounded-full transition-all hover:bg-white/10"
                    >
                        <X className="w-5 h-5" />
                    </button>
                    <p className="text-xs font-bold text-teal-400 uppercase tracking-widest mb-1">Gestión de Candidatura</p>
                    <h2 className="text-2xl font-black">{nombreCandidato}</h2>
                    <p className="text-xs text-slate-400 mt-1">Estatus actual: <span className="font-bold text-white">{ETIQUETA_ESTATUS_POSTULACION[estatusActual]}</span></p>
                </div>

                <form onSubmit={handleSubmit} className="p-8 space-y-6">
                    {/* Selector de nuevo estatus */}
                    <div>
                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest block mb-3">
                            Selecciona el Nuevo Estatus
                        </label>
                        <div className={cn("grid gap-2", opcionesDisponibles.length > 2 ? "grid-cols-3" : "grid-cols-2")}>
                            {opcionesDisponibles.map((opcion) => {
                                const config = CONFIGURACION_OPCION[opcion];
                                const Icono = config.icono;
                                return (
                                    <button
                                        key={opcion}
                                        type="button"
                                        onClick={() => setNuevoEstatus(opcion)}
                                        className={cn(
                                            "p-3 rounded-2xl border-2 text-center transition-all flex flex-col items-center gap-1.5",
                                            nuevoEstatus === opcion ? config.activo : config.inactivo
                                        )}
                                    >
                                        <Icono className={`w-5 h-5 ${config.iconoClase}`} />
                                        <span className="text-xs">{config.etiqueta}</span>
                                    </button>
                                );
                            })}
                        </div>
                        {!puedeSeleccionar && (
                            <p className="mt-3 text-xs font-semibold text-slate-500">{AVISO_SIN_SELECCIONAR_EN_CORRECCIONES}</p>
                        )}
                    </div>

                    {/* Mensaje público para el estudiante */}
                    <div>
                        <label htmlFor="mensaje-estudiante" className="text-xs font-black text-slate-400 uppercase tracking-widest block mb-1">
                            Mensaje para el Estudiante{" "}
                            <span className={cn("font-bold normal-case tracking-normal", obligatorio ? "text-rose-500" : "text-slate-400")}>
                                ({obligatorio ? "obligatorio" : "opcional"})
                            </span>{" "}
                            {/* RN-NOT-03 (KAN-43): «En revisión» solo va a su campana; seleccionar y rechazar, también por correo */}
                            <span className="text-slate-300 font-normal">
                                {nuevoEstatus === EstatusPostulacion.EN_REVISION ? "(Visible en su portal)" : "(Visible en su portal y por correo)"}
                            </span>
                        </label>
                        <textarea
                            id="mensaje-estudiante"
                            required={obligatorio}
                            maxLength={MAX_CARACTERES_MENSAJE_POSTULACION}
                            value={mensajePublico}
                            onChange={(e) => setMensajePublico(e.target.value)}
                            placeholder={
                                nuevoEstatus === EstatusPostulacion.ACEPTADA
                                    ? "Ej: Nos ha gustado tu perfil. Te contactaremos vía telefónica el jueves a las 10:00 AM para agendar la primera entrevista."
                                    : nuevoEstatus === EstatusPostulacion.RECHAZADA
                                    ? "Ej: Gracias por tu postulación. En esta ocasión hemos decidido continuar con otro perfil que se ajusta más a los requerimientos técnicos."
                                    : "Ej: Estamos evaluando tu currículum con el equipo técnico."
                            }
                            rows={3}
                            className="w-full text-xs p-4 bg-slate-50 border border-slate-200 rounded-2xl text-slate-800 focus:outline-none focus:border-teal-500 transition-colors"
                        />
                        {predeterminado && (
                            <p className="text-[11px] text-slate-500 mt-1.5">
                                Si no escribes nada, Joby le enviará: «{predeterminado}».
                            </p>
                        )}
                    </div>

                    {/* Nota interna confidencial */}
                    <div>
                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest block mb-1">
                            Nota Interna <span className="text-slate-300 font-normal">(Solo tu empresa puede ver esto)</span>
                        </label>
                        <input
                            type="text"
                            value={notaInterna}
                            onChange={(e) => setNotaInterna(e.target.value)}
                            placeholder="Ej: Pedirle portafolio de GitHub en la llamada."
                            className="w-full text-xs p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-slate-800 focus:outline-none focus:border-teal-500 transition-colors"
                        />
                    </div>

                    {/* Aviso de decisión final (RN-POS-08: al seleccionar, se sigue fuera de Joby) */}
                    {(nuevoEstatus === EstatusPostulacion.ACEPTADA || nuevoEstatus === EstatusPostulacion.RECHAZADA) && (
                        <div role="note" className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 flex items-start gap-2.5 text-amber-800 text-[11px] leading-relaxed">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <span>
                                <strong>Importante:</strong>{" "}
                                {nuevoEstatus === EstatusPostulacion.ACEPTADA
                                    ? AVISO_SELECCIONAR_FUERA_DE_JOBY
                                    : "Esta es una decisión definitiva en esta convocatoria. El estudiante recibirá una notificación por email."}
                            </span>
                        </div>
                    )}

                    <div className="flex items-center gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 py-3.5 text-slate-400 hover:text-slate-600 text-xs font-bold uppercase tracking-wider transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={isPending}
                            className="flex-1 py-3.5 bg-slate-900 hover:bg-teal-600 text-white font-black text-xs uppercase tracking-wider rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            {isPending ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Guardando...
                                </>
                            ) : (
                                "Confirmar Decisión"
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
