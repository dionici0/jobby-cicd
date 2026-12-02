"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { crearVacanteAction, editarVacanteAction, type VacanteItemConPostulaciones } from "@/actions/vacantes"
import { toast } from "sonner"
import {
    X,
    Briefcase,
    MapPin,
    DollarSign,
    Sparkles,
    Clock,
    AlertCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import SelectorEstadoMunicipio from "@/components/SelectorEstadoMunicipio"
import SelectorHabilidades from "@/components/empresa/SelectorHabilidades"
import SelectorIdiomas from "@/components/empresa/SelectorIdiomas"
import { separarHabilidadesEIdiomas } from "@/lib/habilidadesVacante"
import {
    getMaximaFechaCierreVacanteString,
    getMinimaFechaCierreVacanteString,
    textoCierrePostulaciones,
    textoRangoFechaCierre,
    TEXTO_CIERRE_POSTULACIONES_SIN_FECHA,
} from "@/lib/vacanteFechaLimite"
import { avisoCondicionesFijas, condicionesDe, NOTA_CAMPO_BLOQUEADO } from "@/lib/vacanteCondiciones"
import { esFechaCalendario } from "@/lib/fechasChetumal"
import {
    vacanteFormSchema,
    vacanteFormSchemaCondicionesFijas,
    parseSueldo,
    fechaLimiteParaFormulario,
    horarioRegex,
    type VacanteFormValues,
} from "@/lib/vacanteForm"

interface FormularioVacanteProps {
    onSuccess: () => void
    onCancel: () => void
    vacanteAEditar?: VacanteItemConPostulaciones | null
    /** Las sugerencias de habilidades (DEC-089) */
    opcionesHabilidades: readonly string[]
}

export default function FormularioVacante({ onSuccess, onCancel, vacanteAEditar, opcionesHabilidades }: FormularioVacanteProps) {
    const [habilidadesSeleccionadas, setHabilidadesSeleccionadas] = React.useState<string[]>(
        () => separarHabilidadesEIdiomas(vacanteAEditar?.habilidades_req).habilidades
    )
    const [idiomasSeleccionados, setIdiomasSeleccionados] = React.useState<string[]>(
        () => separarHabilidadesEIdiomas(vacanteAEditar?.habilidades_req, vacanteAEditar?.idiomas_req).idiomas
    )
    const [horaEntrada, setHoraEntrada] = React.useState(() => {
        if (vacanteAEditar?.horario && horarioRegex.test(vacanteAEditar.horario)) {
            return vacanteAEditar.horario.split(" - ")[0]
        }
        return "09:00"
    })
    const [horaSalida, setHoraSalida] = React.useState(() => {
        if (vacanteAEditar?.horario && horarioRegex.test(vacanteAEditar.horario)) {
            return vacanteAEditar.horario.split(" - ")[1]
        }
        return "18:00"
    })
    const [errorRequisitos, setErrorRequisitos] = React.useState(false)
    const [confirmarGuardar, setConfirmarGuardar] = React.useState(false)
    // RN-VAC-09: con postulantes (sin contar las canceladas) las condiciones quedan fijas
    const postulantes = vacanteAEditar?.postulantes ?? 0
    const condicionesFijas = postulantes > 0
    // Un horario antiguo en otro formato no cabe en los campos de hora: se muestra tal cual
    const horarioGuardadoLibre = condicionesFijas && vacanteAEditar?.horario && !horarioRegex.test(vacanteAEditar.horario)
        ? vacanteAEditar.horario
        : null

    const {
        register,
        handleSubmit,
        setValue,
        watch,
        formState: { errors, isSubmitting },
    } = useForm<VacanteFormValues>({
        // RN-VAC-09: las condiciones bloqueadas no se validan; se envían tal como están guardadas
        resolver: zodResolver(condicionesFijas ? vacanteFormSchemaCondicionesFijas : vacanteFormSchema),
        defaultValues: {
            titulo: vacanteAEditar?.titulo || "",
            descripcion: vacanteAEditar?.descripcion || "",
            tipo_contrato: (vacanteAEditar?.tipo_contrato ?? "") as VacanteFormValues["tipo_contrato"],
            modalidad: (vacanteAEditar?.modalidad ?? "") as VacanteFormValues["modalidad"],
            estado: vacanteAEditar?.estado || "",
            municipio: vacanteAEditar?.municipio || "",
            sueldo_min: vacanteAEditar?.sueldo_min != null ? String(vacanteAEditar.sueldo_min) : "",
            sueldo_max: vacanteAEditar?.sueldo_max != null ? String(vacanteAEditar.sueldo_max) : "",
            fecha_limite: fechaLimiteParaFormulario(vacanteAEditar?.fecha_limite),
        },
    })

    const estadoActual = watch("estado")
    const municipioActual = watch("municipio")
    const tipoContrato = watch("tipo_contrato")
    const fechaLimiteElegida = watch("fecha_limite")
    // Una fecha conservada al editar puede no cumplir el mínimo; el aviso se muestra con la que sí es real.
    const avisoCierre = esFechaCalendario(fechaLimiteElegida ?? "")
        ? textoCierrePostulaciones(fechaLimiteElegida)
        : TEXTO_CIERRE_POSTULACIONES_SIN_FECHA

    const onSubmit = async (data: VacanteFormValues) => {
        if (habilidadesSeleccionadas.length === 0 && idiomasSeleccionados.length === 0) {
            setErrorRequisitos(true)
            return
        }

        const horarioStr = `${horaEntrada} - ${horaSalida}`
        const horario =
            horarioStr.trim() && horarioRegex.test(horarioStr) ? horarioStr : null

        const fecha_limite = data.fecha_limite.trim()
        // RN-VAC-09: las condiciones fijas se envían tal como están guardadas
        const condiciones = condicionesFijas && vacanteAEditar
            ? condicionesDe(vacanteAEditar)
            : {
                tipo_contrato: data.tipo_contrato,
                modalidad: data.modalidad,
                estado: data.estado,
                municipio: data.municipio,
                horario,
                sueldo_min: parseSueldo(data.sueldo_min),
                sueldo_max: parseSueldo(data.sueldo_max),
            }

        const datos = {
            titulo: data.titulo,
            descripcion: data.descripcion,
            ...condiciones,
            habilidades_req: habilidadesSeleccionadas,
            idiomas_req: idiomasSeleccionados,
            fecha_limite,
        }

        try {
            let res;
            if (vacanteAEditar) {
                res = await editarVacanteAction(vacanteAEditar.id, datos)
            } else {
                res = await crearVacanteAction(datos)
            }

            if (res.success) {
                toast.success(res.message)
                setConfirmarGuardar(false)
                onSuccess()
            } else {
                toast.error("Error al procesar", { description: res.error })
            }
        } catch {
            toast.error("Error crítico", {
                description: "Fallo inesperado en la comunicación con el servidor.",
            })
        }
    }

    const solicitarConfirmacionGuardar = () => {
        handleSubmit(
            () => {
                if (habilidadesSeleccionadas.length === 0 && idiomasSeleccionados.length === 0) {
                    setErrorRequisitos(true)
                    setConfirmarGuardar(false)
                    return
                }
                setErrorRequisitos(false)
                setConfirmarGuardar(true)
            },
            () => setConfirmarGuardar(false)
        )()
    }

    const esEdicion = !!vacanteAEditar

    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-lg overflow-hidden animate-in zoom-in-95 duration-300 max-h-[90vh] overflow-y-auto">
            {/* RN-VAC-09 (DEC-034): con postulantes, qué queda fijo y qué hacer para cambiarlo */}
            {condicionesFijas && (
                <div role="note" className="bg-amber-50 border-b border-amber-200 p-4 flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-800 leading-relaxed">{avisoCondicionesFijas(postulantes)}</p>
                </div>
            )}

            <div className="relative z-10 flex items-start justify-between gap-4 p-5 bg-violet-50/40 border-b border-violet-100">
                <div>
                    <h2 className="text-lg font-bold text-violet-900 flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-violet-600" />
                        {vacanteAEditar ? "Editar Vacante" : "Nueva Vacante"}
                    </h2>
                    <p className="text-sm text-gray-600 mt-1">
                        {vacanteAEditar ? "Modifica los datos de la oferta laboral." : "Completa los datos para publicar en Joby."}
                    </p>
                </div>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={onCancel}
                    className="shrink-0 text-gray-500 hover:text-violet-800"
                    aria-label="Cerrar"
                >
                    <X className="w-5 h-5" />
                </Button>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-8">
                <div className="bg-violet-50/40 p-5 rounded-2xl border border-violet-100 space-y-5">
                    <h3 className="text-sm font-bold text-violet-900 flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-violet-600" />
                        Información general
                    </h3>
                    <div className="space-y-1.5">
                        <Label htmlFor="vacante-titulo" className="text-sm font-medium text-gray-700">
                            Título de la oferta *
                        </Label>
                        <Input
                            id="vacante-titulo"
                            placeholder="Ej: Desarrollador Backend Junior"
                            className={cn(errors.titulo && "border-red-500 focus-visible:ring-red-200")}
                            {...register("titulo")}
                        />
                        {errors.titulo && (
                            <p className="text-xs text-red-500">{errors.titulo.message}</p>
                        )}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="vacante-descripcion" className="text-sm font-medium text-gray-700">
                            Descripción del puesto *
                        </Label>
                        <textarea
                            id="vacante-descripcion"
                            rows={4}
                            placeholder="Describe brevemente el puesto, beneficios y cultura corporativa..."
                            className={cn(
                                "flex w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 resize-none min-h-[100px]",
                                errors.descripcion && "border-red-500 focus-visible:ring-red-200"
                            )}
                            {...register("descripcion")}
                        />
                        {errors.descripcion && (
                            <p className="text-xs text-red-500">{errors.descripcion.message}</p>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 space-y-5">
                        <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                            <MapPin className="w-4 h-4 text-violet-600" />
                            Ubicación y contrato
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="vacante-tipo-contrato" className="text-sm font-medium text-gray-700">
                                    Tipo de contrato
                                </Label>
                                <select
                                    id="vacante-tipo-contrato"
                                    disabled={condicionesFijas}
                                    className={cn(
                                        "w-full rounded-lg border border-gray-300 bg-white p-2.5 text-sm focus:ring-2 focus:ring-violet-500 outline-none disabled:bg-gray-100 disabled:cursor-not-allowed",
                                        errors.tipo_contrato && "border-red-500"
                                    )}
                                    {...register("tipo_contrato")}
                                >
                                    <option value="">Selecciona una opción...</option>
                                    <option value="ESTADIA">Estadía Profesional</option>
                                    <option value="MEDIO_TIEMPO">Medio Tiempo</option>
                                    <option value="TIEMPO_COMPLETO">Tiempo Completo</option>
                                </select>
                                {condicionesFijas && <NotaBloqueado />}
                                {errors.tipo_contrato && (
                                    <p className="text-xs text-red-500">{errors.tipo_contrato.message}</p>
                                )}
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="vacante-modalidad" className="text-sm font-medium text-gray-700">
                                    Modalidad
                                </Label>
                                <select
                                    id="vacante-modalidad"
                                    disabled={condicionesFijas}
                                    className={cn(
                                        "w-full rounded-lg border border-gray-300 bg-white p-2.5 text-sm focus:ring-2 focus:ring-violet-500 outline-none disabled:bg-gray-100 disabled:cursor-not-allowed",
                                        errors.modalidad && "border-red-500"
                                    )}
                                    {...register("modalidad")}
                                >
                                    <option value="">Selecciona una opción...</option>
                                    <option value="PRESENCIAL">Presencial</option>
                                    <option value="HIBRIDO">Híbrido</option>
                                    <option value="REMOTO">Remoto</option>
                                </select>
                                {condicionesFijas && <NotaBloqueado />}
                                {errors.modalidad && (
                                    <p className="text-xs text-red-500">{errors.modalidad.message}</p>
                                )}
                            </div>
                        </div>

                        <div className="rounded-xl border border-dashed border-gray-200 bg-white/80 p-4 space-y-3">
                            <Label htmlFor="vacante-hora-entrada" className="text-sm font-medium text-gray-700 flex items-center gap-2">
                                <Clock className="w-4 h-4 text-violet-600" />
                                Rango de horario (entrada — salida)
                            </Label>
                            {horarioGuardadoLibre ? (
                                <Input id="vacante-hora-entrada" value={horarioGuardadoLibre} disabled readOnly />
                            ) : (
                                <>
                                    <div className="flex flex-wrap items-center gap-3">
                                        <Input
                                            id="vacante-hora-entrada"
                                            type="time"
                                            aria-label="Hora de entrada"
                                            value={horaEntrada}
                                            disabled={condicionesFijas}
                                            onChange={(e) => setHoraEntrada(e.target.value)}
                                            className="flex-1 min-w-[120px]"
                                        />
                                        <span className="text-gray-400 text-sm font-medium">—</span>
                                        <Input
                                            type="time"
                                            aria-label="Hora de salida"
                                            value={horaSalida}
                                            disabled={condicionesFijas}
                                            onChange={(e) => setHoraSalida(e.target.value)}
                                            className="flex-1 min-w-[120px]"
                                        />
                                    </div>
                                    <p className="text-xs text-gray-500">
                                        Formato 24 h: {horaEntrada} a {horaSalida}
                                    </p>
                                </>
                            )}
                            {condicionesFijas && <NotaBloqueado />}
                        </div>

                        <div className="space-y-1.5">
                            <SelectorEstadoMunicipio
                                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                                contentClassName="z-[110]"
                                align="start"
                                disabled={condicionesFijas}
                                estado={estadoActual}
                                municipio={municipioActual}
                                onEstadoChange={(e) => setValue("estado", e, { shouldValidate: true })}
                                onMunicipioChange={(m) => setValue("municipio", m, { shouldValidate: true })}
                                errorEstado={errors.estado?.message}
                                errorMunicipio={errors.municipio?.message}
                            />
                            {condicionesFijas && <NotaBloqueado />}
                        </div>
                    </div>

                    <div className="bg-violet-50/40 p-5 rounded-2xl border border-violet-100 space-y-5">
                        <h3 className="text-sm font-bold text-violet-900 flex items-center gap-2">
                            <DollarSign className="w-4 h-4 text-violet-600" />
                            {tipoContrato === "ESTADIA"
                                ? "Beca / apoyo económico"
                                : "Sueldo y plazo"}
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="vacante-sueldo-min" className="text-sm font-medium text-gray-700">
                                    {tipoContrato === "ESTADIA" ? "Beca mín." : "Sueldo mín."}
                                </Label>
                                <Input
                                    id="vacante-sueldo-min"
                                    type="number"
                                    min={0}
                                    step={1}
                                    placeholder="0"
                                    disabled={condicionesFijas}
                                    {...register("sueldo_min")}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="vacante-sueldo-max" className="text-sm font-medium text-gray-700">
                                    {tipoContrato === "ESTADIA" ? "Beca máx." : "Sueldo máx."}
                                </Label>
                                <Input
                                    id="vacante-sueldo-max"
                                    type="number"
                                    min={0}
                                    step={1}
                                    placeholder="0"
                                    disabled={condicionesFijas}
                                    {...register("sueldo_max")}
                                />
                            </div>
                            {condicionesFijas && <div className="sm:col-span-2"><NotaBloqueado /></div>}
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="vacante-fecha-limite" className="text-sm font-medium text-gray-700">
                                Cierre de vacante *
                            </Label>
                            {/* RN-VAC-11 (DEC-032): de mañana a 90 días, también al editar (se puede acortar) */}
                            <Input
                                id="vacante-fecha-limite"
                                type="date"
                                min={getMinimaFechaCierreVacanteString()}
                                max={getMaximaFechaCierreVacanteString()}
                                className={cn(errors.fecha_limite && "border-red-500 focus-visible:ring-red-200")}
                                {...register("fecha_limite")}
                            />
                            {errors.fecha_limite && (
                                <p className="text-xs text-red-500">{errors.fecha_limite.message}</p>
                            )}
                            <p className="text-xs text-gray-600 font-medium">{avisoCierre}.</p>
                            <p className="text-xs text-gray-500">{textoRangoFechaCierre()}</p>
                        </div>
                    </div>
                </div>

                <SelectorHabilidades
                    habilidades={habilidadesSeleccionadas}
                    opciones={opcionesHabilidades}
                    onChange={(nuevas) => {
                        if (nuevas.length > habilidadesSeleccionadas.length) setErrorRequisitos(false)
                        setHabilidadesSeleccionadas(nuevas)
                    }}
                    error={errorRequisitos}
                />

                <SelectorIdiomas
                    idiomas={idiomasSeleccionados}
                    onChange={(nuevos) => {
                        if (nuevos.length > idiomasSeleccionados.length) setErrorRequisitos(false)
                        setIdiomasSeleccionados(nuevos)
                    }}
                    error={errorRequisitos}
                />
                {errorRequisitos && (
                    <p className="text-sm text-red-500 font-medium animate-in fade-in-50 duration-200">
                        * Debes añadir al menos una habilidad o un idioma requerido.
                    </p>
                )}

                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-4 border-t border-gray-100">
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                            setConfirmarGuardar(false)
                            onCancel()
                        }}
                        className="text-gray-600 hover:text-gray-900 sm:w-auto"
                    >
                        Descartar
                    </Button>
                    {confirmarGuardar ? (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:justify-end">
                            <Button
                                type="submit"
                                disabled={isSubmitting}
                                className="bg-violet-600 hover:bg-violet-700 text-white font-semibold rounded-xl shadow-sm sm:min-w-[200px]"
                            >
                                {isSubmitting
                                    ? esEdicion
                                        ? "Guardando…"
                                        : "Publicando…"
                                    : esEdicion
                                      ? "Confirmar cambios"
                                      : "Confirmar publicación"}
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                disabled={isSubmitting}
                                onClick={() => setConfirmarGuardar(false)}
                                className="text-gray-600"
                            >
                                No
                            </Button>
                        </div>
                    ) : (
                        <Button
                            type="button"
                            onClick={solicitarConfirmacionGuardar}
                            className="border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100 hover:text-violet-900 font-semibold rounded-xl sm:min-w-[200px]"
                        >
                            {esEdicion ? "Guardar cambios" : "Publicar vacante"}
                        </Button>
                    )}
                </div>
            </form>
        </div>
    )
}

function NotaBloqueado() {
    return <p className="text-[11px] text-amber-700 font-semibold mt-1">{NOTA_CAMPO_BLOQUEADO}</p>
}
