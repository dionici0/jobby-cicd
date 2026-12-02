"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Settings, Loader2, MessageSquare } from "lucide-react";
import ModalCambiarEstatusCandidato from "./ModalCambiarEstatusCandidato";
import { ModalInvitarConversar } from "@/components/chat/ModalInvitarConversar";
import { useRouter } from "next/navigation";
import { EstatusPostulacion } from "@prisma/client";
import { ETIQUETA_ESTATUS_POSTULACION } from "@/lib/vacanteEstatus";
import { cn } from "@/lib/utils";
import { marcarPostulacionVistaAction } from "@/actions/postulaciones";

interface ExpedienteDecisionBarProps {
    postulacionId: number;
    nombreCandidato: string;
    estatusActual: EstatusPostulacion;
    versionActual: number;
    registrarPrimeraVista?: boolean;
    puedeDecidir?: boolean;
    /** RN-POS-06: sin él, el modal no ofrece «Seleccionar» (empresa en correcciones). */
    puedeSeleccionar?: boolean;
    /** El chat sigue como estaba (solo empresa aprobada) hasta P-GEN-05. */
    puedeInvitarAConversar?: boolean;
}

export default function ExpedienteDecisionBar({
    postulacionId,
    nombreCandidato,
    estatusActual,
    versionActual,
    registrarPrimeraVista = false,
    puedeDecidir = true,
    puedeSeleccionar = true,
    puedeInvitarAConversar = false,
}: ExpedienteDecisionBarProps) {
    const router = useRouter();
    const [showModal, setShowModal] = useState<string | null>(null);
    const [showModalChat, setShowModalChat] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();
    const [intentoVista, setIntentoVista] = useState(0);
    const [primeraVista, setPrimeraVista] = useState<{
        clave: string;
        intento: number;
        resultado: Awaited<ReturnType<typeof marcarPostulacionVistaAction>>;
    } | null>(null);
    const solicitudVista = useRef<{
        clave: string;
        intento: number;
        promesa: ReturnType<typeof marcarPostulacionVistaAction>;
    } | null>(null);
    const claveVista = `${postulacionId}:${versionActual}`;

    useEffect(() => {
        if (!registrarPrimeraVista) return;
        let vigente = true;

        startTransition(async () => {
            try {
                // Reutiliza la solicitud durante la repeticion de efectos en StrictMode.
                if (solicitudVista.current?.clave !== claveVista || solicitudVista.current.intento !== intentoVista) {
                    solicitudVista.current = {
                        clave: claveVista,
                        intento: intentoVista,
                        promesa: marcarPostulacionVistaAction(postulacionId, versionActual),
                    };
                }
                const resultado = await solicitudVista.current.promesa;
                if (vigente) {
                    setPrimeraVista({ clave: claveVista, intento: intentoVista, resultado });
                }
            } catch {
                if (vigente) {
                    setPrimeraVista({
                        clave: claveVista,
                        intento: intentoVista,
                        resultado: { success: false, error: "No se pudo registrar la apertura del expediente. Intenta de nuevo." },
                    });
                }
            }
        });

        return () => { vigente = false; };
    }, [registrarPrimeraVista, claveVista, postulacionId, versionActual, intentoVista]);

    // Los props vuelven a ser la fuente de verdad cuando cambia su version o expediente.
    const resultadoVista = registrarPrimeraVista && primeraVista?.clave === claveVista && primeraVista.intento === intentoVista
        ? primeraVista.resultado
        : null;
    const aperturaConfirmada = !registrarPrimeraVista || resultadoVista?.success === true;
    const estatusActivo = resultadoVista?.success ? resultadoVista.estatusActual : estatusActual;
    const versionActiva = resultadoVista?.success ? resultadoVista.versionActual : versionActual;
    const errorVista = resultadoVista?.success === false ? resultadoVista.error : null;
    const esFinal = estatusActivo === EstatusPostulacion.ACEPTADA || estatusActivo === EstatusPostulacion.RECHAZADA || estatusActivo === EstatusPostulacion.CANCELADA;

    return (
        <>
            <div className="bg-white rounded-[24px] p-6 border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4" aria-busy={!aperturaConfirmada && isPending}>
                <div>
                    <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Estado de la Candidatura</p>
                    <div className="flex items-center gap-2 mt-1">
                        <span className={cn(
                            "px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border",
                            estatusActivo === EstatusPostulacion.ENVIADA && "bg-blue-50 text-blue-700 border-blue-200",
                            estatusActivo === EstatusPostulacion.VISTA && "bg-amber-50 text-amber-700 border-amber-200",
                            estatusActivo === EstatusPostulacion.EN_REVISION && "bg-indigo-50 text-indigo-700 border-indigo-200",
                            estatusActivo === EstatusPostulacion.ACEPTADA && "bg-emerald-50 text-emerald-700 border-emerald-200",
                            estatusActivo === EstatusPostulacion.RECHAZADA && "bg-slate-100 text-slate-500 border-slate-200"
                        )}>
                            {ETIQUETA_ESTATUS_POSTULACION[estatusActivo]}
                        </span>
                        {esFinal && (
                            <span className="text-xs text-slate-400 font-semibold">(Resolución final)</span>
                        )}
                    </div>
                    {!aperturaConfirmada && !errorVista && (
                        <p role="status" className="mt-3 flex items-center gap-2 text-xs font-semibold text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                            Registrando apertura del expediente...
                        </p>
                    )}
                    {errorVista && (
                        <div className="mt-3 space-y-2">
                            <p role="alert" className="text-xs font-semibold text-red-700 break-words">{errorVista}</p>
                            <button
                                type="button"
                                onClick={() => setIntentoVista((intento) => intento + 1)}
                                className="min-h-11 px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-teal-700 hover:bg-teal-50"
                            >
                                Reintentar apertura
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
                    {puedeInvitarAConversar && <button
                        type="button"
                        disabled={!aperturaConfirmada}
                        onClick={() => setShowModalChat(claveVista)}
                        className="w-full sm:w-auto px-5 py-3 bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <MessageSquare className="w-4 h-4 text-violet-600" />
                        <span>Invitar a Conversar</span>
                    </button>}

                    {puedeDecidir && !esFinal && (
                        <button
                            type="button"
                            disabled={!aperturaConfirmada}
                            onClick={() => setShowModal(claveVista)}
                            className="w-full sm:w-auto px-6 py-3 bg-slate-900 hover:bg-teal-600 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Settings className="w-4 h-4" />
                            <span>Calificar / Decidir Candidato</span>
                        </button>
                    )}
                </div>
            </div>

            {showModal === claveVista && aperturaConfirmada && puedeDecidir && !esFinal && (
                <ModalCambiarEstatusCandidato
                    postulacionId={postulacionId}
                    nombreCandidato={nombreCandidato}
                    estatusActual={estatusActivo}
                    versionActual={versionActiva}
                    puedeSeleccionar={puedeSeleccionar}
                    onClose={() => setShowModal(null)}
                    onSuccess={() => router.refresh()}
                />
            )}

            <ModalInvitarConversar
                key={claveVista}
                isOpen={puedeInvitarAConversar && showModalChat === claveVista && aperturaConfirmada}
                onClose={() => setShowModalChat(null)}
                candidatoNombre={nombreCandidato}
                postulacionId={postulacionId}
                contexto="POSTULACION"
            />
        </>
    );
}
