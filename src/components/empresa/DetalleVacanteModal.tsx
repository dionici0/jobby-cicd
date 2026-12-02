"use client"

import * as React from "react"
import { useState } from "react"
import {
    X,
    Briefcase,
    MapPin,
    Clock,
    DollarSign,
    Calendar,
    Wrench,
    Languages,
    Trash2,
    PauseCircle,
    PlayCircle,
    Info,
    AlertTriangle,
    CalendarClock,
    QrCode,
} from "lucide-react"
import {
    cambiarEstatusVacanteAction,
    cerrarVacanteAction,
    eliminarVacanteAction,
} from "@/actions/vacantes"
import type { VacanteItemConPostulaciones } from "@/actions/vacantes"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog"
import {
    clasesBadgeEstatus,
    clasesEncabezadoDetalleVacante,
    etiquetaEstatusVacante,
} from "@/lib/vacanteEstatus"
import { urlCortaVacante } from "@/lib/vacanteUrls"
import { separarHabilidadesEIdiomas } from "@/lib/habilidadesVacante"
import CompartirVacanteModal from "@/components/CompartirVacanteModal"
import { formatearFechaGuardada, formatearInstante } from "@/lib/fechasChetumal"
import { etiquetaContrato, etiquetaModalidad } from "@/lib/etiquetasVacante"


interface DetalleVacanteModalProps {
    vacante: VacanteItemConPostulaciones
    onClose: () => void
    onUpdate: () => void
    onExtender?: () => void
    /** RN-VAC-06, RN-POS-06: la aprobada y la que está en correcciones tras haber sido aprobada (`permisosEmpresa`). */
    puedeCerrarVacante?: boolean
    /** RN-VAC-01: solo una empresa aprobada reactiva, extiende o elimina vacantes. Pausar no lo exige. */
    puedeGestionarVacante?: boolean
}

export default function DetalleVacanteModal({
    vacante,
    onClose,
    onUpdate,
    onExtender,
    puedeCerrarVacante = false,
    puedeGestionarVacante = false,
}: DetalleVacanteModalProps) {
    const [isPending, setIsPending] = useState(false)
    const [confirmarEliminar, setConfirmarEliminar] = useState(false)
    const [confirmarCerrar, setConfirmarCerrar] = useState(false)
    const [showQrModal, setShowQrModal] = useState(false)

    const origin = typeof window !== "undefined" ? window.location.origin : ""
    const publicUrl = urlCortaVacante(vacante.empresaId, vacante.id, origin)

    const estatus = vacante.estatus
    const esCerrada = estatus === "CERRADA"
    const esVencida = estatus === "VENCIDA"
    const esAbierta = estatus === "ABIERTA"
    const esPausada = estatus === "PAUSADA"
    const concluida = Boolean(vacante.procesoConcluidoAt)
    // RN-VAC-06: también una vacante con la recepción cerrada sin concluir (el botón anterior) se puede cerrar
    const puedeCerrar = puedeCerrarVacante && !concluida
    // RN-VAC-08: `eliminable` viene de la misma revisión que hace el servidor al eliminar
    const puedeEliminar = puedeGestionarVacante && vacante.eliminable
    const puedeReactivar = puedeGestionarVacante && esPausada && !concluida

    const handlePausar = async () => {
        if (!esAbierta || concluida || isPending) return
        setIsPending(true)
        try {
            const res = await cambiarEstatusVacanteAction(vacante.id, "PAUSADA")
            if (res.success) {
                toast.success(res.message)
                onUpdate()
                onClose()
            } else {
                toast.error(res.error)
            }
        } catch {
            toast.error("Error al pausar la vacante")
        } finally {
            setIsPending(false)
        }
    }

    const handleReactivar = async () => {
        if (!puedeReactivar || isPending) return
        setIsPending(true)
        try {
            const res = await cambiarEstatusVacanteAction(vacante.id, "ABIERTA")
            if (res.success) {
                toast.success(res.message)
                onUpdate()
                onClose()
            } else {
                toast.error(res.error)
            }
        } catch {
            toast.error("Error al reactivar la vacante")
        } finally {
            setIsPending(false)
        }
    }

    const handleCerrar = async () => {
        if (!puedeCerrar || isPending) return
        setIsPending(true)
        try {
            const res = await cerrarVacanteAction(vacante.id)
            if (res.success) {
                toast.success(res.message)
                onUpdate()
                onClose()
            } else {
                toast.error(res.error)
            }
        } catch {
            toast.error("Error al cerrar la vacante")
        } finally {
            setIsPending(false)
            setConfirmarCerrar(false)
        }
    }

    const handleEliminar = async () => {
        if (!puedeEliminar || isPending) return
        setIsPending(true)
        try {
            const res = await eliminarVacanteAction(vacante.id)
            if (res.success) {
                toast.success(res.message)
                onUpdate()
                onClose()
            } else {
                toast.error(res.error)
            }
        } catch {
            toast.error("Error al eliminar la vacante")
        } finally {
            setIsPending(false)
            setConfirmarEliminar(false)
        }
    }

    const { habilidades, idiomas } = separarHabilidadesEIdiomas(vacante.habilidades_req, vacante.idiomas_req)

    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-lg overflow-hidden animate-in zoom-in-95 duration-300 max-h-[90vh] flex flex-col w-full max-w-2xl">
            <div
                className={cn(
                    "relative z-10 flex flex-col gap-4 p-5 border-b shrink-0",
                    clasesEncabezadoDetalleVacante(estatus)
                )}
            >
                <div className="flex items-start justify-between gap-3">
                    <span
                        className={cn(
                            "inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border",
                            clasesBadgeEstatus(estatus)
                        )}
                    >
                        {etiquetaEstatusVacante(estatus)}
                    </span>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={onClose}
                        className="shrink-0 text-gray-500 hover:text-violet-800"
                        aria-label="Cerrar"
                    >
                        <X className="w-5 h-5" />
                    </Button>
                </div>
                {esVencida && !concluida && (
                    <p className="text-xs text-red-700 font-medium">
                        {puedeGestionarVacante
                            ? "La recepción venció. Puedes extenderla o continuar la selección de los candidatos recibidos."
                            : "La recepción venció. Puedes continuar la selección de los candidatos recibidos."}
                    </p>
                )}
                {esCerrada && !concluida && (
                    <p className="text-xs text-slate-600 font-medium">
                        {puedeCerrar
                            ? "Esta vacante ya no recibe postulaciones. Ciérrala para dar respuesta a los candidatos pendientes."
                            : "Esta vacante ya no recibe postulaciones."}
                    </p>
                )}
                {concluida && !vacante.retiro && (
                    <p className="text-xs text-slate-600 font-medium">
                        Vacante cerrada: ya no recibe postulaciones ni se puede reabrir.
                    </p>
                )}
                {/* RN-VAC-12 (DEC-046): la retiró la escuela; la empresa ve el motivo. Texto provisional (fila 21) */}
                {vacante.retiro && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                        <p className="font-semibold">La escuela retiró esta vacante: ya no recibe postulaciones ni se puede reabrir.</p>
                        {vacante.retiro.motivo && <p className="mt-1">Motivo: {vacante.retiro.motivo}</p>}
                    </div>
                )}
                <div>
                    <h2 className="text-lg font-bold text-violet-900 flex items-center gap-2">
                        <Briefcase className="w-5 h-5 text-violet-600 shrink-0" />
                        {vacante.titulo}
                    </h2>
                    <div className="mt-3 flex flex-wrap gap-4 text-sm text-gray-600">
                        <div className="flex items-center gap-1.5">
                            <MapPin className="w-4 h-4 text-violet-600 shrink-0" />
                            <span>
                                {vacante.municipio}, {vacante.estado}
                            </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-violet-600 shrink-0" />
                            <span>
                                {etiquetaContrato(vacante.tipo_contrato)} • {etiquetaModalidad(vacante.modalidad)}
                                {vacante.horario && ` • ${vacante.horario}`}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto flex-1 min-h-0">
                <div className="bg-violet-50/40 p-5 rounded-2xl border border-violet-100 space-y-3">
                    <h3 className="text-sm font-bold text-violet-900 flex items-center gap-2">
                        <Info className="w-4 h-4 text-violet-600" />
                        Descripción del Puesto
                    </h3>
                    <p className="text-gray-700 leading-relaxed font-medium whitespace-pre-wrap">
                        {vacante.descripcion}
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 space-y-4">
                        <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                            <Wrench className="w-4 h-4 text-violet-600" />
                            Habilidades
                        </h3>
                        <div className="flex flex-wrap gap-2">
                            {habilidades.length > 0 ? (
                                habilidades.map((h: string, i: number) => (
                                    <span
                                        key={i}
                                        className="px-3 py-1.5 bg-violet-50 text-violet-700 rounded-lg text-xs font-bold border border-violet-100"
                                    >
                                        {h}
                                    </span>
                                ))
                            ) : (
                                <p className="text-xs text-gray-400 italic">No especificadas</p>
                            )}
                        </div>
                    </div>

                    <div className="bg-violet-50/40 p-5 rounded-2xl border border-violet-100 space-y-4">
                        <h3 className="text-sm font-bold text-violet-900 flex items-center gap-2">
                            <DollarSign className="w-4 h-4 text-violet-600" />
                            Remuneración
                        </h3>
                        <div className="rounded-xl border border-violet-100 bg-white p-4 italic">
                            {vacante.sueldo_min || vacante.sueldo_max ? (
                                <p className="text-lg font-black text-gray-900">
                                    {vacante.sueldo_min && vacante.sueldo_max
                                        ? `$${vacante.sueldo_min.toLocaleString()} - $${vacante.sueldo_max.toLocaleString()}`
                                        : vacante.sueldo_min
                                          ? `Desde $${vacante.sueldo_min.toLocaleString()}`
                                          : `Hasta $${(vacante.sueldo_max ?? 0).toLocaleString()}`}
                                    <span className="text-xs font-normal text-gray-500 ml-2">
                                        MXN Mensuales
                                    </span>
                                </p>
                            ) : (
                                <p className="text-sm text-gray-500">Sueldo no mostrado</p>
                            )}
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 space-y-4">
                        <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                            <Languages className="w-4 h-4 text-violet-600" />
                            Idiomas
                        </h3>
                        <div className="space-y-2">
                            {idiomas.length > 0 ? (
                                idiomas.map((idioma: string, i: number) => (
                                    <div
                                        key={i}
                                        className="flex items-center gap-2 text-sm font-bold text-gray-700"
                                    >
                                        <div className="w-2 h-2 bg-violet-400 rounded-full" />
                                        {idioma}
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-gray-400 italic">Ninguno requerido</p>
                            )}
                        </div>
                    </div>

                    <div className="bg-violet-50/40 p-5 rounded-2xl border border-violet-100 space-y-4">
                        <h3 className="text-sm font-bold text-violet-900 flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-violet-600" />
                            Fechas Clave
                        </h3>
                        <div className="space-y-2 text-sm">
                            <p className="text-xs text-gray-500 font-medium tracking-tight">
                                Publicada el: {formatearInstante(vacante.createdAt, "numerica")}
                            </p>
                            {vacante.fecha_limite && (
                                <p
                                    className={cn(
                                        "text-xs font-black",
                                        esVencida ? "text-red-600" : "text-amber-600"
                                    )}
                                >
                                    Límite de postulación:{" "}
                                    {formatearFechaGuardada(vacante.fecha_limite, "numerica")}
                                </p>
                            )}
                            {vacante.cerrada_en && (
                                <p className="text-xs text-slate-600 font-medium">
                                    Cerrada el: {formatearInstante(vacante.cerrada_en, "numerica")}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <div className="p-5 bg-gray-50 border-t border-gray-100 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                    {puedeEliminar &&
                        (confirmarEliminar ? (
                            <div className="flex flex-wrap items-center gap-2 animate-in slide-in-from-left-2">
                                <span className="text-xs font-semibold text-red-700 flex items-center gap-1.5 bg-red-50 px-3 py-2 rounded-lg border border-red-100">
                                    <AlertTriangle className="w-4 h-4 shrink-0" />
                                    ¿CONFIRMAS ELIMINAR?
                                </span>
                                <Button
                                    type="button"
                                    onClick={handleEliminar}
                                    disabled={isPending}
                                    className="bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase rounded-lg tracking-tight"
                                >
                                    SÍ, BORRAR
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setConfirmarEliminar(false)}
                                    className="text-xs text-gray-600"
                                >
                                    Cancelar
                                </Button>
                            </div>
                        ) : (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setConfirmarEliminar(true)}
                                className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                            >
                                <Trash2 className="w-4 h-4 mr-2" />
                                Eliminar Vacante
                            </Button>
                        ))}
                </div>

                <div className="flex flex-row flex-wrap items-center gap-2 sm:justify-end">
                    <Button
                        type="button"
                        onClick={() => setShowQrModal(true)}
                        className="bg-violet-50 text-violet-700 hover:bg-violet-100 border border-violet-200 font-semibold rounded-xl"
                    >
                        <QrCode className="w-4 h-4 mr-2" />
                        Código QR
                    </Button>

                    {puedeGestionarVacante && esVencida && !concluida && onExtender && (
                        <Button
                            type="button"
                            onClick={onExtender}
                            disabled={isPending}
                            className="bg-violet-600 hover:bg-violet-700 text-white font-semibold rounded-xl shadow-sm"
                        >
                            <CalendarClock className="w-4 h-4 mr-2" />
                            Extender convocatoria
                        </Button>
                    )}

                    {esAbierta && !concluida && (
                        <Button
                            type="button"
                            onClick={handlePausar}
                            disabled={isPending}
                            className="bg-amber-100 text-amber-900 hover:bg-amber-200 border border-amber-200 font-semibold rounded-xl"
                        >
                            <PauseCircle className="w-4 h-4 mr-2" />
                            Pausar
                        </Button>
                    )}

                    {puedeReactivar && (
                        <Button
                            type="button"
                            onClick={handleReactivar}
                            disabled={isPending}
                            className="bg-emerald-100 text-emerald-900 hover:bg-emerald-200 border border-emerald-200 font-semibold rounded-xl"
                        >
                            <PlayCircle className="w-4 h-4 mr-2" />
                            Reactivar
                        </Button>
                    )}

                    {puedeCerrar && (
                        <Button type="button" variant="outline" disabled={isPending}
                            onClick={() => setConfirmarCerrar(true)}
                            className="border-red-300 bg-red-50 text-red-700 hover:bg-red-100 hover:text-red-800 font-semibold rounded-xl">
                            Cerrar vacante
                        </Button>
                    )}
                </div>
            </div>

            {/* RN-VAC-06 (DEC-033): la confirmación explica que es definitivo y qué reciben los pendientes */}
            <AlertDialog open={confirmarCerrar && puedeCerrar} onOpenChange={setConfirmarCerrar}>
                <AlertDialogContent className="z-[110]">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Cerrar vacante</AlertDialogTitle>
                        <AlertDialogDescription>
                            Cerrar la vacante es definitivo: deja de recibir postulaciones y no se puede reabrir. Los candidatos
                            que siguen pendientes, también los que se postularon hace menos de 5 minutos, recibirán «No
                            seleccionada» con un aviso y un correo. Los que ya seleccionaste no cambian.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction disabled={isPending} onClick={handleCerrar}>Sí, cerrar vacante</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Modal de Compartir QR */}
            <CompartirVacanteModal
                isOpen={showQrModal}
                onClose={() => setShowQrModal(false)}
                tituloVacante={vacante.titulo}
                nombreEmpresa="Nuestra Empresa"
                publicUrl={publicUrl}
                colorTheme="violet"
            />
        </div>
    )
}
