"use client";

import { useState, useTransition } from "react";
import {
    Briefcase,
    Building2,
    Calendar,
    Award,
    ShieldCheck,
    Clock,
    Share2,
    Trash2,
    Edit3,
    Plus,
    AlertCircle,
    Check,
    Loader2,
    EyeOff,
    Star,
    Bell,
    CheckCheck,
    XCircle,
    Sparkles,
} from "lucide-react";
import { ModalExperiencia } from "./ModalExperiencia";
import { eliminarExperienciaAction } from "@/actions/experiencias/gestion";
import { recordarAcreditacionEmpresaAction, EstadiaAcreditadaItem } from "@/actions/experiencias/acreditaciones";
import { retirarTarjetaLogroAction } from "@/actions/experiencias/publicacion";
import ModalCrearTestimonio from "@/components/empresa/ModalCrearTestimonio";
import { ModalCompartirInsignia } from "./ModalCompartirInsignia";
import { formatearMesAnio } from "@/lib/utils/dateFormatter";
import {
    JobyButton,
    JobyBadge,
    JobySection,
    JobyEmptyState,
    JobyConfirmDialog,
} from "@/components/joby";
import { useDerivedState } from "@/hooks/joby/useDerivedState";
import { toast } from "sonner";

interface EmpresaMin {
    id: number;
    nombre_comercial: string;
    logo_url?: string | null;
    estatus_verificacion?: string;
    /** RN-GEN-05: false si la empresa ya no se muestra. */
    disponible?: boolean;
}

interface ConfirmacionItem {
    id: number;
    resultado: string;
    motivo?: string | null;
    versionConfirmada: number;
    createdAt: Date | string;
}

interface ExperienciaItem {
    id: number;
    puestoFuncion: string;
    tipo: string;
    fechaInicio: Date | string;
    fechaFin?: Date | string | null;
    esActual: boolean;
    actividades?: string | null;
    aportacionLogro?: string | null;
    habilidades: string[];
    version: number;
    estatusConfirmacion: string;
    compartidaEnMuro: boolean;
    empresaId?: number | null;
    empresaNombreExterno?: string | null;
    postulacionId?: number | null;
    competenciasAcreditadas?: string[];
    ratingEmpresa?: number | null;
    comentarioEmpresa?: string | null;
    recordatorioEnviadoAt?: Date | string | null;
    acreditadaAt?: Date | string | null;
    empresa?: EmpresaMin | null;
    confirmaciones: ConfirmacionItem[];
}

interface SeccionExperienciasProps {
    experienciasIniciales: ExperienciaItem[];
    estadiasJobyIniciales?: EstadiaAcreditadaItem[];
    empresasDisponibles?: EmpresaMin[];
    /** DEC-085: con el interruptor de testimonios apagado no se ofrece «Evaluar Empresa». */
    testimoniosDisponibles?: boolean;
    /** Con la comunidad apagada (RN-GEN-01) no aparece «Presumir en Muro»; «Retirar del Muro» sigue para lo ya compartido. */
    comunidadDisponible?: boolean;
    /** DEC-090: con las acreditaciones apagadas no aparecen «Insignias y Estadías Verificadas» ni la etiqueta «Declarada». */
    acreditacionesDisponibles?: boolean;
}

export function SeccionExperiencias({
    experienciasIniciales,
    estadiasJobyIniciales = [],
    empresasDisponibles = [],
    testimoniosDisponibles = false,
    comunidadDisponible = false,
    acreditacionesDisponibles = false,
}: SeccionExperienciasProps) {
    // Estado derivado del prop: se sincroniza al recibir nuevas referencias tras revalidación.
    const [experienciasExternas, setExperienciasExternas] = useDerivedState(
        experienciasIniciales,
        (list) => list.filter((e) => !e.postulacionId)
    );
    const [estadiasJoby, setEstadiasJoby] = useDerivedState(
        estadiasJobyIniciales,
        (list) => [...list]
    );

    const [modalExperienciaAbierto, setModalExperienciaAbierto] = useState(false);
    const [experienciaAEditar, setExperienciaAEditar] = useState<ExperienciaItem | null>(null);
    const [experienciaParaTestimonio, setExperienciaParaTestimonio] = useState<ExperienciaItem | null>(null);
    const [estadiaParaCompartir, setEstadiaParaCompartir] = useState<EstadiaAcreditadaItem | null>(null);
    const [, setEstadiaParaTestimonio] = useState<EstadiaAcreditadaItem | null>(null);

    const [experienciaAEliminar, setExperienciaAEliminar] = useState<ExperienciaItem | null>(null);

    const [isPendingDelete, startTransitionDelete] = useTransition();
    const [recordandoId, setRecordandoId] = useState<number | null>(null);
    const [compartiendoId, setCompartiendoId] = useState<number | null>(null);
    const [retirandoId, setRetirandoId] = useState<number | null>(null);
    const [feedback, setFeedback] = useState<{ tipo: "success" | "error"; texto: string } | null>(null);

    const mostrarFeedback = (tipo: "success" | "error", texto: string) => {
        setFeedback({ tipo, texto });
        setTimeout(() => setFeedback(null), 5000);
    };

    const handleRecordarEmpresa = (estadiaId: number) => {
        setRecordandoId(estadiaId);
        const recordatorioPrev = estadiasJoby.find((e) => e.id === estadiaId);
        if (recordatorioPrev) {
            setEstadiasJoby((prev) =>
                prev.map((e) =>
                    e.id === estadiaId
                        ? {
                              ...e,
                              puedeRecordar: false,
                              horasRestantesCooldown: 48,
                              recordatorioEnviadoAt: new Date(),
                          }
                        : e
                )
            );
        }
        startTransitionDelete(async () => {
            try {
                const res = await recordarAcreditacionEmpresaAction({ experienciaId: estadiaId });
                if (res.success) {
                    mostrarFeedback("success", res.mensaje || "Recordatorio enviado a la empresa.");
                } else {
                    if (recordatorioPrev) setEstadiasJoby((prev) => [...prev]);
                    mostrarFeedback("error", res.error || "No se pudo enviar el recordatorio.");
                }
            } finally {
                setRecordandoId(null);
            }
        });
    };

    const handleCompartirEnMuro = (expId: number) => {
        setCompartiendoId(expId);
        setEstadiasJoby((prev) =>
            prev.map((e) => (e.id === expId ? { ...e, compartidaEnMuro: true } : e))
        );
        const target = estadiasJoby.find((e) => e.id === expId) || null;
        setEstadiaParaCompartir(target);
        setCompartiendoId(null);
    };

    const handleRetirarDelMuro = (expId: number) => {
        setRetirandoId(expId);
        setEstadiasJoby((prev) =>
            prev.map((e) => (e.id === expId ? { ...e, compartidaEnMuro: false } : e))
        );
        startTransitionDelete(async () => {
            try {
                const res = await retirarTarjetaLogroAction({ experienciaId: expId });
                if (res.success) {
                    mostrarFeedback("success", "Insignia retirada del muro.");
                } else {
                    setEstadiasJoby((prev) =>
                        prev.map((e) => (e.id === expId ? { ...e, compartidaEnMuro: true } : e))
                    );
                    mostrarFeedback("error", res.error || "Error al retirar.");
                }
            } finally {
                setRetirandoId(null);
            }
        });
    };

    const handleEliminarExperiencia = async () => {
        if (!experienciaAEliminar) return;
        const expId = experienciaAEliminar.id;
        const snapshot = experienciaAEliminar;

        // Optimista: la quitamos de inmediato para feedback instantáneo.
        setExperienciasExternas((prev) => prev.filter((e) => e.id !== expId));

        startTransitionDelete(async () => {
            try {
                const res = await eliminarExperienciaAction({ experienciaId: expId });
                if (res.success) {
                    mostrarFeedback("success", "Experiencia eliminada.");
                    toast.success(res.mensaje || "Experiencia eliminada.");
                } else {
                    // Rollback: la volvemos a meter.
                    setExperienciasExternas((prev) => [snapshot, ...prev]);
                    mostrarFeedback("error", res.error || "Error al eliminar.");
                    toast.error(res.error || "Error al eliminar.");
                }
            } catch {
                setExperienciasExternas((prev) => [snapshot, ...prev]);
                toast.error("Error de conexión al eliminar.");
            } finally {
                setExperienciaAEliminar(null);
            }
        });
    };

    const handleGuardadoExitoso = () => {
        // El modal cierra por sí solo. La action ya revalidó `/perfil`,
        // así que `experienciasIniciales` cambiará y `useDerivedState` sincroniza.
        mostrarFeedback("success", "Experiencia guardada con éxito.");
    };

    const insigniasConfirmadas = estadiasJoby.filter(
        (e) =>
            e.estatusConfirmacion === "CONFIRMADA_EMPRESA" ||
            e.estatusConfirmacion === "CONFIRMADA_INSTITUCION" ||
            e.estatusConfirmacion === "ACREDITACION_AUTOMATICA"
    );

    return (
        <div className="space-y-6">
            {/* Feedback inline */}
            {feedback && (
                <div
                    className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between shadow-sm animate-in fade-in duration-200 ${
                        feedback.tipo === "success"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800"
                            : "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800"
                    }`}
                >
                    <div className="flex items-center gap-2.5">
                        {feedback.tipo === "success" ? (
                            <Check className="size-4 text-emerald-600 shrink-0" />
                        ) : (
                            <AlertCircle className="size-4 text-rose-600 shrink-0" />
                        )}
                        <span>{feedback.texto}</span>
                    </div>
                    <button
                        onClick={() => setFeedback(null)}
                        className="text-muted-foreground hover:text-foreground text-xs font-semibold"
                    >
                        Cerrar
                    </button>
                </div>
            )}

            {/* ====== INSIGNIAS Y ESTADÍAS VERIFICADAS ====== */}
            {acreditacionesDisponibles && <JobySection
                variant="default"
                title="Insignias y Estadías Verificadas"
                description="Acreditaciones oficiales respaldadas por empresas que te contrataron o aceptaron en estadías a través de Joby."
                icon={<ShieldCheck className="size-5" />}
                badge={
                    insigniasConfirmadas.length > 0 ? (
                        <JobyBadge tone="emerald" pulse>
                            <Award className="size-3" />
                            {insigniasConfirmadas.length}{" "}
                            {insigniasConfirmadas.length === 1 ? "Insignia Oficial" : "Insignias Oficiales"}
                        </JobyBadge>
                    ) : null
                }
                contentClassName="space-y-4"
            >
                {estadiasJoby.length === 0 ? (
                    <JobyEmptyState
                        tone="primary"
                        icon={<ShieldCheck className="size-7" />}
                        title="Aún no tienes estadías o prácticas registradas en Joby"
                        description="Registra tu estadía o empleo en tu experiencia y pide a la empresa que la confirme."
                    />
                ) : (
                    <div className="space-y-4">
                        {estadiasJoby.map((estadia) => {
                            const nombreEmpresa = estadia.empresa.nombre_comercial;
                            const fInicio = formatearMesAnio(estadia.fechaInicio);
                            const fFin = estadia.esActual
                                ? "Presente"
                                : (estadia.fechaFin ? formatearMesAnio(estadia.fechaFin) : "En curso");

                            const esConfirmada =
                                estadia.estatusConfirmacion === "CONFIRMADA_EMPRESA" ||
                                estadia.estatusConfirmacion === "CONFIRMADA_INSTITUCION";
                            const esCargandoRecordatorio =
                                recordandoId === estadia.id && isPendingDelete;
                            const esCargandoMuro = compartiendoId === estadia.id;

                            return (
                                <div
                                    key={estadia.id}
                                    className={`p-5 sm:p-6 rounded-2xl border transition-all space-y-4 ${
                                        esConfirmada
                                            ? "bg-card border-emerald-200 shadow-soft hover:border-emerald-300 dark:border-emerald-800 dark:hover:border-emerald-700"
                                            : "bg-muted/30 border-border hover:border-primary/30"
                                    }`}
                                >
                                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                        <div className="flex items-start gap-3.5 min-w-0">
                                            <div className="w-12 h-12 rounded-2xl bg-card border border-border flex items-center justify-center shrink-0 overflow-hidden shadow-soft">
                                                {estadia.empresa.logo_url ? (
                                                    <img
                                                        src={estadia.empresa.logo_url}
                                                        alt={nombreEmpresa}
                                                        className="w-full h-full object-contain p-1.5"
                                                    />
                                                ) : (
                                                    <Building2 className="size-6 text-primary" />
                                                )}
                                            </div>

                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <h3 className="text-sm font-extrabold text-foreground">
                                                        {estadia.puestoFuncion}
                                                    </h3>
                                                    {esConfirmada && (
                                                        <JobyBadge tone="emerald" size="xs">
                                                            <Check className="size-2.5" />
                                                            Verificada
                                                        </JobyBadge>
                                                    )}
                                                </div>

                                                <p className="text-xs font-semibold text-primary mt-0.5">
                                                    {nombreEmpresa}
                                                </p>
                                                <p
                                                    className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5"
                                                    suppressHydrationWarning
                                                >
                                                    <Calendar className="size-3" />
                                                    <span suppressHydrationWarning>
                                                        {fInicio} - {fFin}
                                                    </span>
                                                    <span className="text-border">•</span>
                                                    <JobyBadge tone="blue" size="xs">
                                                        Vacante Joby
                                                    </JobyBadge>
                                                </p>
                                            </div>
                                        </div>

                                        <div className="shrink-0 self-start sm:self-auto">
                                            {esConfirmada ? (
                                                estadia.estatusConfirmacion === "ACREDITACION_AUTOMATICA" ? (
                                                    <JobyBadge tone="blue" size="default">
                                                        <ShieldCheck className="size-3.5" />
                                                        Acreditación Automática
                                                    </JobyBadge>
                                                ) : (
                                                    <JobyBadge tone="emerald" size="default">
                                                        <ShieldCheck className="size-3.5" />
                                                        Participación Acreditada
                                                    </JobyBadge>
                                                )
                                            ) : estadia.esRechazada ||
                                              estadia.estatusConfirmacion === "RECHAZADA_EMPRESA" ? (
                                                <JobyBadge tone="stone" size="default">
                                                    <XCircle className="size-3.5" />
                                                    No Acreditada
                                                </JobyBadge>
                                            ) : estadia.estaEnCurso ? (
                                                <JobyBadge tone="blue" size="default">
                                                    <Clock className="size-3.5" />
                                                    En Curso
                                                </JobyBadge>
                                            ) : (
                                                <JobyBadge tone="amber" size="default">
                                                    <Clock className="size-3.5" />
                                                    Pendiente de Acreditación
                                                </JobyBadge>
                                            )}
                                        </div>
                                    </div>

                                    {/* Detalle según estatus */}
                                    {esConfirmada ? (
                                        <div className="bg-emerald-50/50 dark:bg-emerald-950/20 rounded-2xl p-4 border border-emerald-100 dark:border-emerald-900 space-y-3">
                                            {estadia.ratingEmpresa && (
                                                <div className="flex items-center gap-1.5">
                                                    <div className="flex items-center gap-0.5 text-amber-500">
                                                        {[1, 2, 3, 4, 5].map((s) => (
                                                            <Star
                                                                key={s}
                                                                className={`size-4 ${
                                                                    s <= (estadia.ratingEmpresa || 0)
                                                                        ? "fill-amber-400 text-amber-400"
                                                                        : "text-muted-foreground/30"
                                                                }`}
                                                            />
                                                        ))}
                                                    </div>
                                                    <span className="text-xs font-bold text-foreground ml-1">
                                                        {estadia.ratingEmpresa}/5 Calificación de la empresa
                                                    </span>
                                                </div>
                                            )}

                                            {estadia.competenciasAcreditadas &&
                                                estadia.competenciasAcreditadas.length > 0 && (
                                                    <div>
                                                        <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200 block mb-1.5">
                                                            Competencias Oficialmente Acreditadas
                                                        </span>
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {estadia.competenciasAcreditadas.map((comp, idx) => (
                                                                <span
                                                                    key={idx}
                                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-card text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 shadow-soft"
                                                                >
                                                                    <Check className="size-3 text-emerald-600" />
                                                                    {comp}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}

                                            {estadia.comentarioEmpresa && (
                                                <div className="text-xs text-foreground italic bg-card p-3 rounded-xl border border-emerald-100 dark:border-emerald-900">
                                                    &ldquo;{estadia.comentarioEmpresa}&rdquo;
                                                    <span className="block text-[10px] text-muted-foreground font-semibold not-italic mt-1">
                                                        — Reconocimiento emitido por {nombreEmpresa}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    ) : estadia.esRechazada ||
                                      estadia.estatusConfirmacion === "RECHAZADA_EMPRESA" ? (
                                        <div className="bg-muted/50 rounded-2xl p-4 border border-border text-xs text-muted-foreground space-y-1">
                                            <strong className="block font-bold text-foreground">
                                                Estadía concluida sin acreditación de competencias
                                            </strong>
                                            <p className="text-[11px] leading-relaxed">
                                                La empresa ha finalizado este proceso de estadía sin
                                                otorgar insignias de competencias oficiales.
                                            </p>
                                        </div>
                                    ) : estadia.estaEnCurso ? (
                                        <div className="bg-blue-50/70 dark:bg-blue-950/30 rounded-2xl p-4 border border-blue-200/80 dark:border-blue-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                                            <div className="space-y-0.5 text-blue-900 dark:text-blue-200">
                                                <strong className="block font-bold flex items-center gap-1.5">
                                                    <span>Estadía en curso ⏳</span>
                                                </strong>
                                                <p className="text-blue-800/90 dark:text-blue-300/90 text-[11px] leading-relaxed">
                                                    Tu periodo de estadía está activo. Podrás enviar un
                                                    recordatorio formal a la empresa cuando concluyan tus
                                                    actividades.
                                                </p>
                                            </div>
                                            <JobyBadge tone="blue" size="default">
                                                Periodo activo
                                            </JobyBadge>
                                        </div>
                                    ) : (
                                        <div className="bg-amber-50/60 dark:bg-amber-950/20 rounded-2xl p-4 border border-amber-200/80 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                                            <div className="space-y-0.5 text-amber-900 dark:text-amber-200">
                                                <strong className="block font-bold">
                                                    Periodo de estadía concluido
                                                </strong>
                                                <p className="text-amber-800/90 dark:text-amber-300/90 text-[11px] leading-relaxed">
                                                    Puedes enviar un recordatorio formal para que la empresa
                                                    valide tus competencias en su panel.
                                                </p>
                                            </div>

                                            <div className="shrink-0">
                                                {estadia.puedeRecordar ? (
                                                    <JobyButton
                                                        variant="soft"
                                                        size="sm"
                                                        loading={esCargandoRecordatorio}
                                                        loadingText="Enviando..."
                                                        onClick={() =>
                                                            handleRecordarEmpresa(estadia.id)
                                                        }
                                                        leftIcon={
                                                            esCargandoRecordatorio ? (
                                                                <Loader2 className="size-3.5 animate-spin" />
                                                            ) : (
                                                                <Bell className="size-3.5" />
                                                            )
                                                        }
                                                        className="bg-amber-100 text-amber-800 hover:bg-amber-200 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800"
                                                    >
                                                        Recordar ({estadia.contadorRecordatorios || 0}/3)
                                                    </JobyButton>
                                                ) : (
                                                    <JobyBadge tone="amber" size="default">
                                                        <CheckCheck className="size-3.5" />
                                                        Enviado ({estadia.horasRestantesCooldown}h)
                                                    </JobyBadge>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {/* Acciones */}
                                    {esConfirmada && (
                                        <div className="pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                {/* RN-GEN-05: no se presume una estadía con una empresa que ya no se muestra */}
                                                {estadia.empresa.disponible && comunidadDisponible && (
                                                    <JobyButton
                                                        variant={estadia.compartidaEnMuro ? "soft" : "primary"}
                                                        size="sm"
                                                        loading={esCargandoMuro}
                                                        onClick={() => handleCompartirEnMuro(estadia.id)}
                                                        leftIcon={
                                                            <Share2 className="size-3.5" />
                                                        }
                                                    >
                                                        {estadia.compartidaEnMuro
                                                            ? "En el Muro"
                                                            : "Presumir en Muro 🌟"}
                                                    </JobyButton>
                                                )}

                                                {estadia.empresa.disponible && testimoniosDisponibles && (
                                                    <JobyButton
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => {
                                                            setEstadiaParaTestimonio(estadia);
                                                            setExperienciaParaTestimonio(estadia as unknown as ExperienciaItem);
                                                        }}
                                                    >
                                                        Evaluar Empresa
                                                    </JobyButton>
                                                )}
                                            </div>

                                            {/* Retirar lo ya compartido sigue aunque la comunidad esté apagada */}
                                            {estadia.compartidaEnMuro && (
                                                <JobyButton
                                                    variant="ghost"
                                                    size="xs"
                                                    loading={retirandoId === estadia.id}
                                                    onClick={() => handleRetirarDelMuro(estadia.id)}
                                                    leftIcon={<EyeOff className="size-3" />}
                                                    className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                                >
                                                    Retirar del Muro
                                                </JobyButton>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </JobySection>}

            {/* ====== TRAYECTORIA LABORAL ====== */}
            <JobySection
                title="Trayectoria Laboral"
                description="Empleos, prácticas y voluntariados registrados en tu perfil."
                icon={<Briefcase className="size-5" />}
                badge={
                    experienciasExternas.length > 0 ? (
                        <JobyBadge tone="teal" size="default">
                            <Sparkles className="size-3" />
                            {experienciasExternas.length}{" "}
                            {experienciasExternas.length === 1 ? "registro" : "registros"}
                        </JobyBadge>
                    ) : null
                }
                action={
                    <JobyButton
                        variant="primary"
                        size="default"
                        onClick={() => {
                            setExperienciaAEditar(null);
                            setModalExperienciaAbierto(true);
                        }}
                        leftIcon={<Plus className="size-4" />}
                        className="w-full sm:w-auto"
                    >
                        Agregar Experiencia
                    </JobyButton>
                }
            >
                {experienciasExternas.length === 0 ? (
                    <JobyEmptyState
                        tone="primary"
                        icon={<Briefcase className="size-7" />}
                        title="Aún no tienes experiencias registradas"
                        description="Agrega empleos, prácticas o voluntariados para enriquecer tu CV. Las empresas valoran mucho ver tu crecimiento profesional."
                        action={
                            <JobyButton
                                variant="primary"
                                size="default"
                                onClick={() => {
                                    setExperienciaAEditar(null);
                                    setModalExperienciaAbierto(true);
                                }}
                                leftIcon={<Plus className="size-4" />}
                            >
                                Agregar primera experiencia
                            </JobyButton>
                        }
                    />
                ) : (
                    <div className="space-y-3">
                        {experienciasExternas.map((exp) => {
                            const nombreEmpresa =
                                exp.empresaNombreExterno || exp.empresa?.nombre_comercial || "Empresa";
                            const fInicio = formatearMesAnio(exp.fechaInicio);
                            const fFin = exp.esActual
                                ? "Presente"
                                : exp.fechaFin
                                  ? formatearMesAnio(exp.fechaFin)
                                  : "";

                            return (
                                <div
                                    key={exp.id}
                                    className="group p-4 sm:p-5 rounded-2xl border border-border bg-card hover:border-primary/30 hover:shadow-soft transition-all space-y-3"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-start gap-3 min-w-0">
                                            <div className="w-10 h-10 rounded-xl bg-muted border border-border flex items-center justify-center shrink-0 group-hover:bg-primary/10 group-hover:border-primary/30 transition-colors">
                                                <Building2 className="size-5 text-muted-foreground group-hover:text-primary transition-colors" />
                                            </div>
                                            <div className="min-w-0">
                                                <h4 className="text-sm font-bold text-foreground leading-tight">
                                                    {exp.puestoFuncion}
                                                </h4>
                                                <p className="text-xs font-semibold text-primary mt-0.5 truncate">
                                                    {nombreEmpresa}
                                                </p>
                                                <p
                                                    className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5 flex-wrap"
                                                    suppressHydrationWarning
                                                >
                                                    <Calendar className="size-3" />
                                                    <span suppressHydrationWarning>
                                                        {fInicio} - {fFin || "—"}
                                                    </span>
                                                    {acreditacionesDisponibles && exp.estatusConfirmacion === "DECLARADA" && (
                                                        <JobyBadge tone="amber" size="xs">
                                                            Declarada
                                                        </JobyBadge>
                                                    )}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                onClick={() => {
                                                    setExperienciaAEditar(exp);
                                                    setModalExperienciaAbierto(true);
                                                }}
                                                aria-label="Editar experiencia"
                                                className="size-8 sm:size-9 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors flex items-center justify-center"
                                            >
                                                <Edit3 className="size-4" />
                                            </button>
                                            <button
                                                onClick={() => setExperienciaAEliminar(exp)}
                                                aria-label="Eliminar experiencia"
                                                className="size-8 sm:size-9 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors flex items-center justify-center"
                                            >
                                                <Trash2 className="size-4" />
                                            </button>
                                        </div>
                                    </div>

                                    {exp.aportacionLogro && (
                                        <p className="text-xs text-foreground bg-muted/50 p-2.5 rounded-xl italic border-l-2 border-primary/40">
                                            &ldquo;{exp.aportacionLogro}&rdquo;
                                        </p>
                                    )}

                                    {exp.habilidades && exp.habilidades.length > 0 && (
                                        <div className="flex flex-wrap gap-1">
                                            {exp.habilidades.map((h, i) => (
                                                <JobyBadge key={i} tone="stone" size="xs">
                                                    {h}
                                                </JobyBadge>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </JobySection>

            {/* Modal de edición */}
            <ModalExperiencia
                isOpen={modalExperienciaAbierto}
                onClose={() => {
                    setModalExperienciaAbierto(false);
                    setExperienciaAEditar(null);
                }}
                onGuardadoExitoso={handleGuardadoExitoso}
                experienciaAEditar={experienciaAEditar}
                empresasDisponibles={empresasDisponibles}
            />

            {/* Confirmación eliminar */}
            <JobyConfirmDialog
                open={!!experienciaAEliminar}
                onOpenChange={(open) => {
                    if (!open) setExperienciaAEliminar(null);
                }}
                title="¿Eliminar experiencia?"
                description={
                    experienciaAEliminar
                        ? `Se borrará el registro de "${experienciaAEliminar.puestoFuncion}" en ${experienciaAEliminar.empresaNombreExterno || experienciaAEliminar.empresa?.nombre_comercial || "la empresa"}. Esta acción no se puede deshacer.`
                        : undefined
                }
                confirmLabel={isPendingDelete ? "Eliminando..." : "Sí, eliminar"}
                cancelLabel="Cancelar"
                tone="danger"
                loading={isPendingDelete}
                onConfirm={handleEliminarExperiencia}
            />

            {/* Testimonio */}
            {experienciaParaTestimonio && (
                <ModalCrearTestimonio
                    empresaId={
                        experienciaParaTestimonio.empresa?.id ||
                        experienciaParaTestimonio.empresaId ||
                        0
                    }
                    experiencia={experienciaParaTestimonio}
                    empresaNombre={
                        experienciaParaTestimonio.empresa?.nombre_comercial ||
                        "la empresa"
                    }
                    onClose={() => setExperienciaParaTestimonio(null)}
                    onSuccess={() => {
                        setExperienciaParaTestimonio(null);
                        mostrarFeedback("success", "¡Testimonio publicado con éxito!");
                    }}
                />
            )}

            {/* Compartir insignia */}
            {estadiaParaCompartir && comunidadDisponible && (
                    <ModalCompartirInsignia
                        isOpen={!!estadiaParaCompartir}
                        onClose={() => setEstadiaParaCompartir(null)}
                        estadia={estadiaParaCompartir as unknown as Parameters<typeof ModalCompartirInsignia>[0]["estadia"]}
                        onSuccess={(compartida, mensaje) => {
                            const targetId = estadiaParaCompartir.id;
                            setEstadiasJoby((prev) =>
                                prev.map((e) =>
                                    e.id === targetId ? { ...e, compartidaEnMuro: compartida } : e
                                )
                            );
                            mostrarFeedback("success", mensaje);
                        }}
                    />
            )}
        </div>
    );
}
