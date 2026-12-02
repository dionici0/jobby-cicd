"use client";

import { useState, useEffect, memo, useMemo } from "react";
import { createPortal } from "react-dom";
import {
    Clock,
    Building2,
    Calendar,
    ChevronRight,
    FileText,
    Trash2,
    Loader2,
    RotateCcw,
    AlertCircle,
    Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
    acentoEstatusPostulacion,
    clasesBadgeEstatus,
    etiquetaEstatusVacante,
    estatusActivo,
    ETIQUETA_ESTATUS_POSTULACION,
    tonoJobyEstatusPostulacion,
} from "@/lib/vacanteEstatus";
import {
    cancelarPostulacionAction,
    reactivarPostulacionAction,
} from "@/actions/postulaciones";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { JobyBadge, JobyButton, JobyCard } from "@/components/joby";
import ModalDetalleSnapshot from "@/components/ModalDetalleSnapshot";
import ModalPostulacion from "@/components/ModalPostulacion";
import ModalDetalleVacante from "@/components/ModalDetalleVacante";
import { EstatusPostulacion, type TipoContrato } from "@prisma/client";
import { formatearInstante } from "@/lib/fechasChetumal";
import type { TarjetaPostulacion } from "@/lib/postulaciones/misPostulaciones";

interface PostulacionCardProps {
    /** RN-POS-12, RN-POS-05: solo lo que la tarjeta muestra; lo arma `aTarjetaPostulacion` en el servidor. */
    postulacion: TarjetaPostulacion;
    index?: number;
}

const CINCO_MINUTOS_MS = 5 * 60 * 1000;

/**
 * Subcomponente que mantiene su propio setInterval. Solo este nodo se re-renderiza
 * cada segundo; la card padre permanece estática hasta que cambie su estado real
 * (isPending, showSnap, etc.) o hasta que el timer expire.
 */
const CountdownTimer = memo(function CountdownTimer({
    fechaLimiteMs,
    esCancelada,
    onExpire,
}: {
    fechaLimiteMs: number;
    esCancelada: boolean;
    onExpire: () => void;
}) {
    const [restante, setRestante] = useState<number>(() => Math.max(0, fechaLimiteMs - Date.now()));

    useEffect(() => {
        // Si ya expiró antes de montar, notificar de una vez.
        if (restante <= 0) {
            onExpire();
            return;
        }
        const id = setInterval(() => {
            const r = fechaLimiteMs - Date.now();
            if (r <= 0) {
                setRestante(0);
                onExpire();
                clearInterval(id);
            } else {
                setRestante(r);
            }
        }, 1000);
        return () => clearInterval(id);
        // onExpire se omite intencionalmente: el efecto solo debe correr una vez al montar.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fechaLimiteMs]);

    const texto = useMemo(() => {
        const totalSegundos = Math.floor(restante / 1000);
        const m = Math.floor(totalSegundos / 60);
        const s = totalSegundos % 60;
        return `${m}:${s.toString().padStart(2, "0")}`;
    }, [restante]);

    return (
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-2xl border bg-primary/[0.06] text-primary border-primary/20 dark:bg-primary/[0.08]">
            <Clock className="w-4 h-4 animate-pulse" />
            {/* HZ-120: el servidor y el navegador calculan el tiempo restante en momentos distintos; si cambia el
                segundo entre los dos, React avisaba de una diferencia de hidratación (#418) */}
            <span className="text-xs font-black tabular-nums tracking-tight" suppressHydrationWarning>
                {esCancelada ? "REACTIVABLE: " : "EDITABLE: "}
                {texto}
            </span>
        </div>
    );
});

export default function PostulacionCard({ postulacion, index = 0 }: PostulacionCardProps) {
    const router = useRouter();
    const [isPending, setIsPending] = useState(false);
    const [showSnap, setShowSnap] = useState(false);
    const [showEdit, setShowEdit] = useState(false);
    const [showDetalleVacante, setShowDetalleVacante] = useState(false);
    // Solo se setea a true cuando el timer expira. Antes de eso, vale false aunque
    // el tiempo haya pasado (el componente se encarga de mantener el countdown).
    const [timerExpirado, setTimerExpirado] = useState(false);

    const estatus = postulacion.estatus as EstatusPostulacion;
    const estatusLabel = ETIQUETA_ESTATUS_POSTULACION[estatus] ?? estatus;
    const estatusTone = tonoJobyEstatusPostulacion(estatus);
    const accentBlurClass = acentoEstatusPostulacion(estatus);
    const esCancelada = estatus === EstatusPostulacion.CANCELADA;
    const estaSeleccionada = estatus === EstatusPostulacion.ACEPTADA;
    const activo = estatusActivo(estatus);

    // RN-POS-03: lo que se canceló con la baja o la desactivación de la cuenta ya no se reactiva
    const bloqueadoPorEstatus = (estatus !== EstatusPostulacion.ENVIADA && estatus !== EstatusPostulacion.CANCELADA) ||
        postulacion.canceladaConLaCuenta;
    const bloqueado = bloqueadoPorEstatus || timerExpirado;

    const fechaLimiteMs = useMemo(() => {
        return postulacion.editableHasta
            ? new Date(postulacion.editableHasta).getTime()
            : new Date(postulacion.createdAt).getTime() + CINCO_MINUTOS_MS;
    }, [postulacion.editableHasta, postulacion.createdAt]);

    const handleCancelar = async () => {
        setIsPending(true);
        const res = await cancelarPostulacionAction(postulacion.id);
        if (res.success) {
            toast.success(res.message);
            router.refresh();
        } else {
            toast.error(res.error);
        }
        setIsPending(false);
    };

    const handleReactivar = async () => {
        setIsPending(true);
        const res = await reactivarPostulacionAction(postulacion.id);
        if (res.success) {
            toast.success(res.message);
            router.refresh();
        } else {
            toast.error(res.error);
        }
        setIsPending(false);
    };

    const estatusVacante = postulacion.vacante?.estatus as string | undefined;
    const vacanteNoAbierta = estatusVacante && estatusVacante !== "ABIERTA";

    // HZ-67: el último mensaje de la empresa o de Joby, con su etiqueta
    const mensaje = postulacion.mensaje;

    return (
        <JobyCard
            variant="elevated"
            padding="none"
            className={cn(
                "group relative overflow-hidden",
                "animate-in fade-in slide-in-from-bottom-2",
                esCancelada && "opacity-80"
            )}
            style={{ animationDelay: `${(index % 8) * 60}ms` }}
        >
            {/* Corner blur decorativo por estatus */}
            <div
                aria-hidden
                className={cn(
                    "absolute -right-8 -top-10 w-36 h-36 blur-3xl transition-opacity rounded-full",
                    "group-hover:opacity-90 opacity-50 pointer-events-none",
                    accentBlurClass
                )}
            />

            <div className="relative p-5 sm:p-6 md:p-7">
                <div className="flex flex-col md:flex-row gap-5 items-start">
                    {/* Logo Empresa */}
                    <div className="w-14 h-14 sm:w-16 sm:h-16 bg-muted rounded-2xl border border-border flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                        {postulacion.vacante.empresa.logo_url ? (
                            <img
                                src={postulacion.vacante.empresa.logo_url}
                                alt={postulacion.vacante.empresa.nombre_comercial}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <Building2 className="w-7 h-7 text-muted-foreground/50" />
                        )}
                    </div>

                    {/* Info Vacante */}
                    <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-2">
                            <JobyBadge tone={estatusTone} pulse={activo} size="sm">
                                {estatusLabel}
                            </JobyBadge>

                            {vacanteNoAbierta && estatusVacante && (
                                <span className={cn(
                                    "px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border",
                                    clasesBadgeEstatus(estatusVacante)
                                )}>
                                    Convocatoria {etiquetaEstatusVacante(estatusVacante).toLowerCase()}
                                </span>
                            )}
                        </div>

                        <h3 className="text-lg sm:text-xl md:text-2xl font-black text-foreground leading-tight pr-4 group-hover:text-primary transition-colors">
                            {postulacion.vacante.titulo}
                        </h3>
                        <p className="text-sm font-bold text-muted-foreground flex items-center gap-1.5 mt-1">
                            <Building2 className="w-3.5 h-3.5" />
                            {postulacion.vacante.empresa.nombre_comercial}
                        </p>

                        {/* RN-EMP-17: la empresa está en correcciones, en revisión o suspendida; nunca el motivo del admin */}
                        {postulacion.avisoEmpresa && (
                            <div role="status" className="mt-3 p-3 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-2xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                                <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                <p className="leading-relaxed">{postulacion.avisoEmpresa}</p>
                            </div>
                        )}

                        {/* Aviso de invitación de chat pendiente si existe */}
                        {postulacion.tieneInvitacionChat && (
                            <div className="mt-3 p-3 bg-violet-50/80 dark:bg-violet-950/30 border border-violet-100 dark:border-violet-900/60 rounded-2xl flex items-center justify-between gap-3 text-xs text-violet-900 dark:text-violet-200">
                                <div className="flex items-center gap-2 min-w-0">
                                    <AlertCircle className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                                    <span className="truncate">La empresa te ha enviado una invitación para conversar por chat.</span>
                                </div>
                                <Link
                                    href="/mensajes"
                                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600 text-white font-bold rounded-xl shrink-0 text-[11px] transition-all shadow-xs"
                                >
                                    Ver Mensajes
                                </Link>
                            </div>
                        )}

                        {/* HZ-67: «Mensaje de la empresa» o «Aviso de Joby», según quién lo escribió */}
                        {mensaje && (
                            <div className={cn(
                                "mt-3 p-3 border rounded-2xl flex items-start gap-2.5 text-xs text-foreground",
                                mensaje.deJoby
                                    ? "bg-muted/60 border-border"
                                    : "bg-primary/[0.04] dark:bg-primary/[0.06] border-primary/15 dark:border-primary/20",
                            )}>
                                {mensaje.deJoby
                                    ? <Info className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                                    : <AlertCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" />}
                                <div>
                                    <p className={cn("font-black text-[10px] uppercase tracking-wider", mensaje.deJoby ? "text-muted-foreground" : "text-primary")}>
                                        {mensaje.etiqueta}
                                    </p>
                                    <p className="mt-0.5 leading-relaxed text-foreground/80">{mensaje.texto}</p>
                                </div>
                            </div>
                        )}
                    </div>


                    {/* Bloque de Tiempo y Acciones */}
                    <div className="w-full md:w-auto mt-4 md:mt-0 pt-4 md:pt-0 md:pl-6 border-t md:border-t-0 md:border-l border-border flex md:flex-col items-center md:items-end justify-between md:justify-start gap-4">
                        {!bloqueado && (
                            <CountdownTimer
                                fechaLimiteMs={fechaLimiteMs}
                                esCancelada={esCancelada}
                                onExpire={() => setTimerExpirado(true)}
                            />
                        )}

                        <div className="text-[10px] font-bold text-muted-foreground flex items-center gap-1 bg-muted/60 px-2 py-1 rounded-lg">
                            <Calendar className="w-3 h-3" />
                            Enviada el {formatearInstante(postulacion.createdAt, "numerica")}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <JobyButton
                                variant="soft"
                                size="sm"
                                leftIcon={<FileText className="size-3.5" />}
                                onClick={() => setShowSnap(true)}
                            >
                                Ver mi Envío
                            </JobyButton>

                            {/* Botón de reactivar si está cancelada pero aún en gracia */}
                            {esCancelada && !bloqueado && (
                                <JobyButton
                                    variant="primary"
                                    size="sm"
                                    leftIcon={isPending ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
                                    onClick={handleReactivar}
                                    disabled={isPending}
                                    className="bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600"
                                >
                                    Reactivar
                                </JobyButton>
                            )}

                            {/* Botones de edición y cancelación si está ENVIADA y en gracia */}
                            {estatus === EstatusPostulacion.ENVIADA && !bloqueado && (
                                <>
                                    <JobyButton
                                        variant="outline"
                                        size="icon-sm"
                                        onClick={() => setShowEdit(true)}
                                        aria-label="Editar Postulación"
                                        className="border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 hover:text-blue-700 dark:hover:text-blue-300"
                                    >
                                        <FileText className="size-3.5" />
                                    </JobyButton>
                                    <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <JobyButton
                                                variant="outline"
                                                size="icon-sm"
                                                disabled={isPending}
                                                aria-label="Cancelar Envío"
                                                className="border-rose-200 dark:border-rose-800 text-rose-500 dark:text-rose-400 hover:bg-rose-500 hover:text-white hover:border-rose-500"
                                            >
                                                {isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                                            </JobyButton>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>¿Deseas cancelar esta postulación?</AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    Tu postulación no será enviada a la empresa. Podrás reactivarla mientras esté vigente tu período de gracia de 5 minutos.
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel disabled={isPending}>Volver</AlertDialogCancel>
                                                <AlertDialogAction onClick={handleCancelar} className="bg-rose-600 hover:bg-rose-700 text-white" disabled={isPending}>
                                                    Cancelar Postulación
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </>
                            )}

                            <JobyButton
                                variant={estaSeleccionada ? "gradient" : "outline"}
                                size="sm"
                                rightIcon={<ChevronRight className="size-3.5" />}
                                onClick={() => setShowDetalleVacante(true)}
                                className={cn(
                                    !estaSeleccionada && "border-border hover:border-primary/40"
                                )}
                            >
                                Detalles
                            </JobyButton>
                        </div>
                    </div>
                </div>
            </div>

            {/* Modales de Gestión — se montan solo cuando la pantalla muestra su flag.
                Sin createPortal aquí: el componente ModalX ya hace su propio portal. */}
            {showSnap && (
                <ModalDetalleSnapshotPortal
                    postulacion={postulacion}
                    onClose={() => setShowSnap(false)}
                />
            )}

            {showEdit && (
                <ModalPostulacionPortal
                    vacanteId={postulacion.vacanteId}
                    vacanteTitulo={postulacion.vacante.titulo}
                    empresaNombre={postulacion.vacante.empresa.nombre_comercial}
                    tipoContrato={postulacion.vacante.tipo_contrato}
                    onClose={() => setShowEdit(false)}
                    onSuccess={() => router.refresh()}
                />
            )}

            {showDetalleVacante && (
                <ModalDetalleVacantePortal
                    vacante={postulacion.vacante}
                    onClose={() => setShowDetalleVacante(false)}
                />
            )}
        </JobyCard>
    );
}

// Wrappers memoizados para los 3 modales. Reciben props estables del padre
// (que ya no re-renderiza cada segundo), por lo que solo se re-renderizan cuando
// el padre los monta/desmonta o sus props cambian de referencia.
const ModalDetalleSnapshotPortal = memo(function ModalDetalleSnapshotPortal(props: {
    postulacion: TarjetaPostulacion;
    onClose: () => void;
}) {
    if (typeof document === "undefined") return null;
    return createPortal(<ModalDetalleSnapshot {...props} />, document.body);
});

const ModalPostulacionPortal = memo(function ModalPostulacionPortal(props: {
    vacanteId: number;
    vacanteTitulo: string;
    empresaNombre: string;
    /** RN-POS-16 (HZ-85): con una estadía, el modal de edición también muestra el aviso y su casilla. */
    tipoContrato: TipoContrato;
    onClose: () => void;
    onSuccess: () => void;
}) {
    if (typeof document === "undefined") return null;
    return createPortal(
        <ModalPostulacion {...props} tieneCVPerfil={true} isEdit={true} />,
        document.body
    );
});

const ModalDetalleVacantePortal = memo(function ModalDetalleVacantePortal(props: {
    vacante: TarjetaPostulacion["vacante"];
    onClose: () => void;
}) {
    if (typeof document === "undefined") return null;
    return createPortal(<ModalDetalleVacante {...props} />, document.body);
});