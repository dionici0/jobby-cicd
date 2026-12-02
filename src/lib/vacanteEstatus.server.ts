import { EstatusVacante, type Prisma } from "@prisma/client"
import { ejecutarTransaccionSeleccion, ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion"
import { corteFechaLimiteVigente } from "@/lib/fechasChetumal"
import { ACCION_VACANTE_VENCIDA, ACTOR_SISTEMA, OBJETIVO_VACANTE, registrarEnBitacora } from "@/lib/cuentas/bitacora"

/** RN-ADM-07 (DEC-050): el vencimiento es automático y queda como «Sistema», lo haga la tarea diaria o esta revisión. */
export async function registrarVencimientoEnBitacora(tx: Prisma.TransactionClient, vacanteId: number, estatusAnterior: EstatusVacante) {
    await registrarEnBitacora(tx, {
        actor: { tipo: ACTOR_SISTEMA }, accion: ACCION_VACANTE_VENCIDA, objetivoTipo: OBJETIVO_VACANTE, objetivoId: vacanteId,
        antes: { estatus: estatusAnterior }, despues: { estatus: EstatusVacante.VENCIDA },
    })
}

/**
 * Marca ABIERTA/PAUSADA con fecha pasada como VENCIDA (lazy sync). Solo servidor. Usa el mismo corte
 * que la tarea diaria: una fecha límite anterior a hoy en Chetumal ya venció (RN-VAC-04).
 */
export async function sincronizarVacantesVencidas(empresaId?: number) {
    await ejecutarTransaccionSeleccion(async (tx) => {
        const empresas = await tx.empresa.findMany({
            where: empresaId != null ? { id: empresaId } : {},
            select: { id: true }, orderBy: { id: "asc" },
        })
        for (const empresa of empresas) {
            await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${empresa.id} FOR UPDATE`
            const inicioHoy = corteFechaLimiteVigente()
            const candidatas = await tx.vacante.findMany({
                where: { empresaId: empresa.id, estatus: { in: [EstatusVacante.ABIERTA, EstatusVacante.PAUSADA] }, fecha_limite: { lt: inicioHoy } },
                select: { id: true }, orderBy: { id: "asc" },
            })
            for (const candidata of candidatas) {
                await tx.$queryRaw`SELECT id FROM "Vacante" WHERE id = ${candidata.id} AND "empresaId" = ${empresa.id} FOR UPDATE`
                const vacante = await tx.vacante.findUnique({ where: { id: candidata.id, empresaId: empresa.id } })
                if (!vacante || ![EstatusVacante.ABIERTA, EstatusVacante.PAUSADA].some((estatus) => estatus === vacante.estatus) ||
                    !vacante.fecha_limite || vacante.fecha_limite >= inicioHoy) continue
                const resultado = await tx.vacante.updateMany({
                    where: { id: vacante.id, empresaId: empresa.id, updatedAt: vacante.updatedAt,
                        estatus: vacante.estatus, procesoConcluidoAt: vacante.procesoConcluidoAt, fecha_limite: { lt: inicioHoy } },
                    data: { estatus: EstatusVacante.VENCIDA },
                })
                if (resultado.count !== 1) throw new ErrorProcesoSeleccion("La vacante cambió durante la actualización de vencimiento.")
                await registrarVencimientoEnBitacora(tx, vacante.id, vacante.estatus)
            }
        }
    })
}
