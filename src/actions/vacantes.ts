"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { EstatusVacante, type Empresa, type Prisma, type Vacante } from "@prisma/client"
import { getSession } from "@/lib/session"
import { bloquearCuentaActor, ejecutarTransaccionSeleccion, ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion"
import { esFechaCierreVacanteValida, fechaLimiteParaGuardar, MENSAJE_FECHA_CIERRE_FUERA_DE_RANGO } from "@/lib/vacanteFechaLimite"
import { fechaLimiteVigente } from "@/lib/fechasChetumal"
import { CAUSA_CIERRE_EMPRESA, responderPendientesAlCerrar } from "@/lib/postulaciones/cierreVacante"
import { condicionesCambiadas, MENSAJE_CONDICIONES_FIJAS, POSTULACIONES_QUE_FIJAN_CONDICIONES } from "@/lib/vacanteCondiciones"
import { estadoPermiteEliminar, historialQueImpideEliminar, MOTIVO_HISTORIAL_DE_CIERRE } from "@/lib/vacanteEliminacion"
import { logger } from "@/lib/logger"
import { motivoSinPermiso, permisosEmpresa } from "@/lib/empresas/permisosEmpresa"
import { normalizarListaHabilidades } from "@/lib/habilidades"

const sueldoVacante = z
    .number("El sueldo debe ser un número.")
    .int("El sueldo debe ser un número entero.")
    .min(0, "El sueldo no puede ser negativo.")
    .refine(Number.isSafeInteger, "El sueldo es demasiado grande.")
    .optional()
    .nullable()

const vacanteCamposComunes = {
    titulo: z.string().trim().min(5, "El título debe tener al menos 5 caracteres").max(100),
    descripcion: z.string().trim().min(20, "La descripción debe ser más detallada (mín. 20 caracteres)"),
    tipo_contrato: z.enum(["ESTADIA", "MEDIO_TIEMPO", "TIEMPO_COMPLETO"]),
    modalidad: z.enum(["PRESENCIAL", "HIBRIDO", "REMOTO"]),
    estado: z.string().trim().min(2, "Selecciona un estado"),
    municipio: z.string().trim().min(2, "Selecciona un municipio"),
    // DEC-089: la forma del catálogo si corresponde; si no, como se escribió. Sin repetidas y hasta 15
    habilidades_req: z.array(z.string().trim().min(1, "Los requisitos no pueden estar vacíos."))
        .transform((lista) => normalizarListaHabilidades(lista)),
    idiomas_req: z.array(z.string().trim().min(1, "Los requisitos no pueden estar vacíos.")),
    sueldo_min: sueldoVacante,
    sueldo_max: sueldoVacante,
    horario: z
        .string()
        .regex(
            /^([01][0-9]|2[0-3]):[0-5][0-9] - ([01][0-9]|2[0-3]):[0-5][0-9]$/,
            "Formato inválido. Usa: HH:mm - HH:mm (24h)"
        )
        .optional()
        .nullable(),
}

/**
 * Fecha de cierre compartida por creación, edición y extensión (RN-VAC-11, DEC-032): de mañana a 90 días en
 * Chetumal, también al editar para acortarla (PM, 2026-11-09). Se guarda a las 00:00Z (RN-VAC-04).
 */
function schemaFechaCierre() {
    return z
        .string()
        .min(1, "Selecciona la fecha de cierre de la vacante")
        .refine((val) => esFechaCierreVacanteValida(val), { message: MENSAJE_FECHA_CIERRE_FUERA_DE_RANGO })
        .transform((val) => fechaLimiteParaGuardar(val))
}

type DatosVacanteValidada = {
    habilidades_req: string[];
    idiomas_req: string[];
    sueldo_min?: number | null;
    sueldo_max?: number | null;
};

const tieneRequisito = (data: DatosVacanteValidada): boolean =>
    data.habilidades_req.length > 0 || data.idiomas_req.length > 0;

const sueldosCoherentes = (data: DatosVacanteValidada): boolean =>
    data.sueldo_min == null || data.sueldo_max == null || data.sueldo_min <= data.sueldo_max;

const REQUISITO_FALTANTE = {
    message: "Debes añadir al menos una habilidad o idioma requerido.",
    path: ["habilidades_req"],
};

const SUELDO_INCOHERENTE = {
    message: "El sueldo mínimo no puede ser mayor que el máximo.",
    path: ["sueldo_max"],
};

const vacanteSchema = z
    .object({
        ...vacanteCamposComunes,
        fecha_limite: schemaFechaCierre(),
    })
    .refine(tieneRequisito, REQUISITO_FALTANTE)
    .refine(sueldosCoherentes, SUELDO_INCOHERENTE);

const vacanteExtensionSchema = z.object({
    fecha_limite: schemaFechaCierre(),
});

const vacanteEdicionSchema = z
    .object({
        ...vacanteCamposComunes,
        fecha_limite: schemaFechaCierre(),
    })
    .refine(tieneRequisito, REQUISITO_FALTANTE)
    .refine(sueldosCoherentes, SUELDO_INCOHERENTE);

/**
 * RN-VAC-09: con postulantes solo se validan y guardan los campos que se pueden cambiar. Las condiciones solo
 * se comparan con las guardadas: un horario antiguo en otro formato no impide editar el título.
 */
const vacanteEdicionConPostulantesSchema = z
    .object({
        titulo: vacanteCamposComunes.titulo,
        descripcion: vacanteCamposComunes.descripcion,
        habilidades_req: vacanteCamposComunes.habilidades_req,
        idiomas_req: vacanteCamposComunes.idiomas_req,
        fecha_limite: schemaFechaCierre(),
    })
    .refine(tieneRequisito, REQUISITO_FALTANTE);

function errorDeValidacion(issues: z.core.$ZodIssue[]) {
    const detalle = issues.map((e) => `${(e.path || []).join(".") || "campo"}: ${e.message}`).join(" | ")
    return new ErrorProcesoSeleccion(`Datos inválidos: ${detalle}`)
}

export type CrearVacanteInput = z.input<typeof vacanteSchema>
export type { VacanteEmpresaDTO as VacanteItemConPostulaciones } from "@/lib/vacanteEmpresa";

async function conEmpresa<T>(operacion: (tx: Prisma.TransactionClient, empresa: Empresa) => Promise<T>) {
    const session = await getSession()
    if (!session) throw new ErrorProcesoSeleccion("Sesión expirada o perfil empresarial no encontrado.")
    return ejecutarTransaccionSeleccion(async (tx) => {
        const actor = await bloquearCuentaActor(tx, { usuarioId: session.userId, rol: "EMPRESA" })
        if (!actor.empresa) throw new ErrorProcesoSeleccion("Perfil empresarial no encontrado.")
        await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${actor.empresa.id} FOR UPDATE`
        const empresa = await tx.empresa.findUnique({ where: { id: actor.empresa.id, usuarioId: actor.id } })
        if (!empresa) throw new ErrorProcesoSeleccion("Perfil empresarial no encontrado.")
        return operacion(tx, empresa)
    })
}

function condicionVacante(vacante: Vacante) {
    return { id: vacante.id, empresaId: vacante.empresaId, updatedAt: vacante.updatedAt,
        estatus: vacante.estatus, procesoConcluidoAt: vacante.procesoConcluidoAt }
}

async function bloquearVacantePropia(tx: Prisma.TransactionClient, id: number, empresaId: number) {
    await tx.$queryRaw`SELECT id FROM "Vacante" WHERE id = ${id} AND "empresaId" = ${empresaId} FOR UPDATE`
    return tx.vacante.findUnique({ where: { id, empresaId } })
}

async function actualizarVacante(tx: Prisma.TransactionClient, vacante: Vacante, data: Prisma.VacanteUpdateManyMutationInput) {
    const resultado = await tx.vacante.updateMany({ where: condicionVacante(vacante), data })
    if (resultado.count !== 1) throw new ErrorProcesoSeleccion("La vacante cambió. Recarga la página e intenta de nuevo.")
}

/**
 * RN-VAC-01 (DEC-034, DEC-035), RN-EMP-01: solo una empresa aprobada publica, reactiva, extiende, edita o elimina
 * vacantes; pausar no lo exige. «Cerrar vacante» lo decide `permisosEmpresa` (KAN-37). Texto provisional.
 */
function exigirEmpresaAprobada(empresa: Empresa, accion: "publicar" | "reactivar" | "extender" | "editar" | "eliminar") {
    if (!permisosEmpresa(empresa).gestionarVacantes) {
        throw new ErrorProcesoSeleccion(`Solo las empresas verificadas pueden ${accion} vacantes.`)
    }
}

function mensajeError(error: unknown) {
    return error instanceof ErrorProcesoSeleccion ? error.message : "No se pudo completar la operación. Intenta de nuevo."
}

function revalidarRutasVacante() {
    revalidatePath("/empresa/vacantes")
    revalidatePath("/inicio")
}

export async function crearVacanteAction(datos: unknown) {
    try {
        await conEmpresa(async (tx, empresa) => {
            exigirEmpresaAprobada(empresa, "publicar")

            const validacion = vacanteSchema.safeParse(datos)
            if (!validacion.success) throw errorDeValidacion(validacion.error.issues)

            const data = validacion.data

            await tx.vacante.create({
                data: {
                    empresaId: empresa.id,
                    titulo: data.titulo,
                    descripcion: data.descripcion,
                    tipo_contrato: data.tipo_contrato,
                    modalidad: data.modalidad,
                    estado: data.estado,
                    municipio: data.municipio,
                    habilidades_req: data.habilidades_req || [],
                    idiomas_req: data.idiomas_req || [],
                    sueldo_min: data.sueldo_min,
                    sueldo_max: data.sueldo_max,
                    horario: data.horario,
                    fecha_limite: data.fecha_limite,
                    estatus: EstatusVacante.ABIERTA,
                },
            })
        })

        revalidarRutasVacante()
        return { success: true, message: "¡Vacante publicada exitosamente!" }
    } catch (error: unknown) {
        return { success: false, error: mensajeError(error) }
    }
}

/**
 * Editar (RN-VAC-01, RN-VAC-09, RN-VAC-11). Con la Empresa bloqueada nadie postula ni cancela mientras tanto,
 * así que el número de postulantes no cambia antes de guardar. Con postulantes (sin contar las canceladas),
 * cualquier cambio de condiciones se rechaza sin escribir y solo se guardan título, descripción, requisitos y
 * fecha. Sin postulantes se edita todo. Editar no avisa a nadie (DEC-034).
 */
export async function editarVacanteAction(id: number, datos: unknown) {
    try {
        await conEmpresa(async (tx, empresa) => {
            exigirEmpresaAprobada(empresa, "editar")
            const vacanteExistente = await bloquearVacantePropia(tx, id, empresa.id)

            if (!vacanteExistente || vacanteExistente.empresaId !== empresa.id) {
                throw new ErrorProcesoSeleccion("La vacante no existe o no tienes permiso para editarla.")
            }

            if (
                vacanteExistente.procesoConcluidoAt !== null ||
                vacanteExistente.estatus === EstatusVacante.VENCIDA ||
                vacanteExistente.estatus === EstatusVacante.CERRADA
            ) {
                throw new ErrorProcesoSeleccion(
                    "Esta vacante ya no se puede editar. Extiende la convocatoria o consulta el historial de candidatos."
                )
            }

            const postulantes = await tx.postulacion.count({ where: { vacanteId: id, ...POSTULACIONES_QUE_FIJAN_CONDICIONES } })
            let cambios: Prisma.VacanteUpdateManyMutationInput
            if (postulantes > 0) {
                if (condicionesCambiadas(datos, vacanteExistente).length > 0) throw new ErrorProcesoSeleccion(MENSAJE_CONDICIONES_FIJAS)
                const validacion = vacanteEdicionConPostulantesSchema.safeParse(datos)
                if (!validacion.success) throw errorDeValidacion(validacion.error.issues)
                const data = validacion.data
                cambios = {
                    titulo: data.titulo,
                    descripcion: data.descripcion,
                    habilidades_req: data.habilidades_req,
                    idiomas_req: data.idiomas_req,
                    fecha_limite: data.fecha_limite,
                }
            } else {
                const validacion = vacanteEdicionSchema.safeParse(datos)
                if (!validacion.success) throw errorDeValidacion(validacion.error.issues)
                const data = validacion.data
                cambios = {
                    titulo: data.titulo,
                    descripcion: data.descripcion,
                    tipo_contrato: data.tipo_contrato,
                    modalidad: data.modalidad,
                    estado: data.estado,
                    municipio: data.municipio,
                    habilidades_req: data.habilidades_req,
                    idiomas_req: data.idiomas_req,
                    sueldo_min: data.sueldo_min,
                    sueldo_max: data.sueldo_max,
                    horario: data.horario,
                    fecha_limite: data.fecha_limite,
                }
            }

            // DEC-024, DEC-025: la vacante ya no tiene número de plazas (`numPosiciones` se queda sin usarse)
            await actualizarVacante(tx, vacanteExistente, cambios)
        })

        revalidarRutasVacante()
        return { success: true, message: "¡Vacante actualizada exitosamente!" }
    } catch (error: unknown) {
        return { success: false, error: mensajeError(error) }
    }
}

export async function cambiarEstatusVacanteAction(
    id: number,
    nuevoEstatus: "ABIERTA" | "PAUSADA"
) {
    try {
        await conEmpresa(async (tx, empresa) => {
            const vacante = await bloquearVacantePropia(tx, id, empresa.id)

            if (!vacante) throw new ErrorProcesoSeleccion("Vacante no encontrada o no pertenece a tu empresa")

            if (vacante.estatus === EstatusVacante.CERRADA) {
                throw new ErrorProcesoSeleccion("Esta vacante está cerrada y no se puede modificar.")
            }

            if (vacante.estatus === EstatusVacante.VENCIDA) {
                throw new ErrorProcesoSeleccion(
                    "La convocatoria ya venció. Usa «Extender convocatoria» para publicarla de nuevo."
                )
            }

            if (nuevoEstatus === "ABIERTA") {
                if (vacante.procesoConcluidoAt) throw new ErrorProcesoSeleccion("El proceso de selección ya concluyó y no puede reabrirse.")
                exigirEmpresaAprobada(empresa, "reactivar")
                if (!fechaLimiteVigente(vacante.fecha_limite)) {
                    throw new ErrorProcesoSeleccion(
                        "La fecha de cierre ya pasó. Extiende la convocatoria con una nueva fecha antes de reactivar."
                    )
                }
                if (vacante.estatus !== EstatusVacante.PAUSADA) {
                    throw new ErrorProcesoSeleccion("Solo puedes reactivar vacantes que están pausadas.")
                }
            } else if (nuevoEstatus === "PAUSADA") {
                if (vacante.estatus !== EstatusVacante.ABIERTA) {
                    throw new ErrorProcesoSeleccion("Solo puedes pausar vacantes que están abiertas.")
                }
            } else throw new ErrorProcesoSeleccion("Estatus inválido.")

            await actualizarVacante(tx, vacante, {
                estatus:
                    nuevoEstatus === "ABIERTA"
                        ? EstatusVacante.ABIERTA
                        : EstatusVacante.PAUSADA,
            })
        })

        revalidarRutasVacante()
        return {
            success: true,
            message: nuevoEstatus === "ABIERTA" ? "Vacante reactivada" : "Vacante pausada",
        }
    } catch (error: unknown) {
        return { success: false, error: mensajeError(error) }
    }
}

export async function extenderVacanteAction(id: number, fecha_limite: string) {
    try {
        await conEmpresa(async (tx, empresa) => {
            exigirEmpresaAprobada(empresa, "extender")
            const vacante = await bloquearVacantePropia(tx, id, empresa.id)

            if (!vacante) throw new ErrorProcesoSeleccion("Vacante no encontrada o no pertenece a tu empresa")
            if (vacante.procesoConcluidoAt) throw new ErrorProcesoSeleccion("El proceso de selección ya concluyó y no puede reabrirse.")

            if (vacante.estatus === EstatusVacante.CERRADA) {
                throw new ErrorProcesoSeleccion("Esta vacante está cerrada definitivamente.")
            }

            const validacionFecha = vacanteExtensionSchema.safeParse({
                fecha_limite: typeof fecha_limite === "string" ? fecha_limite.trim() : fecha_limite,
            })
            if (!validacionFecha.success) {
                const mensaje = validacionFecha.error.issues[0]?.message
                throw new ErrorProcesoSeleccion(mensaje || MENSAJE_FECHA_CIERRE_FUERA_DE_RANGO)
            }

            await actualizarVacante(tx, vacante, {
                fecha_limite: validacionFecha.data.fecha_limite,
                estatus: EstatusVacante.ABIERTA,
                cerrada_en: null,
            })
        })

        revalidarRutasVacante()
        return { success: true, message: "¡Convocatoria extendida y reabierta!" }
    } catch (error: unknown) {
        return { success: false, error: mensajeError(error) }
    }
}

/**
 * RN-VAC-06 (DEC-033, DEC-067): «Cerrar vacante». En una sola transacción la vacante queda CERRADA y
 * concluida, y cada postulación Enviada, Vista o En revisión pasa a «No seleccionada», también las que
 * siguen en sus 5 minutos de gracia, con su mensaje, aviso y correo. Si algo falla, no cambia nada.
 * Reemplaza a «Cerrar recepción» y a «Concluir selección».
 *
 * La aprobada y la que está en correcciones tras haber sido aprobada (RN-POS-06, KAN-37).
 */
export async function cerrarVacanteAction(id: number) {
    if (!z.number().int().positive().safeParse(id).success) return { success: false, error: "Vacante no válida." }
    try {
        const resultado = await conEmpresa(async (tx, empresa) => {
            // RN-POS-06 (DEC-019, DEC-033): también la que está en correcciones tras haber sido aprobada
            if (!permisosEmpresa(empresa).cerrarVacante) throw new ErrorProcesoSeleccion(motivoSinPermiso(empresa, "cerrar"))
            const vacante = await bloquearVacantePropia(tx, id, empresa.id)
            if (!vacante || vacante.empresaId !== empresa.id) {
                throw new ErrorProcesoSeleccion("Vacante no encontrada o no pertenece a tu empresa")
            }
            if (vacante.procesoConcluidoAt !== null) return { yaCerrada: true, respondidas: 0 }

            const ahora = new Date()
            await actualizarVacante(tx, vacante, {
                procesoConcluidoAt: ahora,
                causaConclusion: CAUSA_CIERRE_EMPRESA,
                estatus: EstatusVacante.CERRADA,
                cerrada_en: vacante.cerrada_en ?? ahora,
            })
            const respondidas = await responderPendientesAlCerrar(tx, {
                id: vacante.id, titulo: vacante.titulo, causaConclusion: CAUSA_CIERRE_EMPRESA, empresa,
            }, ahora)
            return { yaCerrada: false, respondidas }
        })

        revalidarRutasVacante()
        revalidatePath("/empresa/inicio")
        revalidatePath("/empresa/candidatos/[vacanteHashId]", "page")
        revalidatePath("/perfil-estudiante-snapshot/[id]", "page")
        revalidatePath("/mis-postulaciones")
        return { success: true, message: armarMensajeCierre(resultado) }
    } catch (error: unknown) {
        // Un fallo inesperado deja la vacante como estaba; se registra para poder revisarlo
        if (!(error instanceof ErrorProcesoSeleccion)) logger.error("No se pudo cerrar la vacante", { vacanteId: id, error: error instanceof Error ? error.message : String(error) })
        return { success: false, error: mensajeError(error) }
    }
}

/** Textos provisionales (KAN-50). */
function armarMensajeCierre({ yaCerrada, respondidas }: { yaCerrada: boolean; respondidas: number }) {
    if (yaCerrada) return "La vacante ya estaba cerrada."
    if (respondidas === 0) return "Vacante cerrada."
    return respondidas === 1
        ? "Vacante cerrada. 1 candidato recibió «No seleccionada»."
        : `Vacante cerrada. ${respondidas} candidatos recibieron «No seleccionada».`
}

/**
 * Eliminar (RN-VAC-01, RN-VAC-08): solo una empresa aprobada y solo una vacante sin historial. La revisión es la
 * misma que usa la página para mostrar el botón (`vacanteEliminacion.ts`), aquí con la vacante bloqueada.
 */
export async function eliminarVacanteAction(id: number) {
    try {
        await conEmpresa(async (tx, empresa) => {
            exigirEmpresaAprobada(empresa, "eliminar")
            const vacante = await bloquearVacantePropia(tx, id, empresa.id)

            if (!vacante) throw new ErrorProcesoSeleccion("No puedes eliminar esta vacante")
            if (!estadoPermiteEliminar(vacante)) throw new ErrorProcesoSeleccion(MOTIVO_HISTORIAL_DE_CIERRE)

            await tx.$queryRaw`SELECT id FROM "Postulacion" WHERE "vacanteId" = ${id} ORDER BY id FOR UPDATE`
            await tx.$queryRaw`SELECT id FROM "AsignacionPlaza" WHERE "vacanteId" = ${id} ORDER BY id FOR UPDATE`
            const motivo = (await historialQueImpideEliminar(tx, [vacante])).get(vacante.id)
            if (motivo) throw new ErrorProcesoSeleccion(motivo)

            const resultado = await tx.vacante.deleteMany({ where: condicionVacante(vacante) })
            if (resultado.count !== 1) throw new ErrorProcesoSeleccion("La vacante cambió. Recarga la página e intenta de nuevo.")
        })

        revalidarRutasVacante()
        return { success: true, message: "Vacante eliminada exitosamente" }
    } catch (error: unknown) {
        return { success: false, error: mensajeError(error) }
    }
}
