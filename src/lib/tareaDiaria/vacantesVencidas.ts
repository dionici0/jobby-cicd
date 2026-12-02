import { EstatusVacante } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { instanteDeFechaGuardada, type FechaCalendario } from "@/lib/fechasChetumal";
import { bloquearVacante, ErrorProcesoSeleccion, ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import { recorrerPorLotes, type ContextoTrabajo, type ResultadoElemento } from "./lotes";
import { registrarVencimientoEnBitacora } from "@/lib/vacanteEstatus.server";

const ESTATUS_QUE_VENCEN = [EstatusVacante.ABIERTA, EstatusVacante.PAUSADA];

/** Una fecha límite guardada antes de este instante es anterior a hoy en Chetumal: la vacante venció. */
export function corteVacantesVencidas(hoy: FechaCalendario): Date {
    return instanteDeFechaGuardada(hoy);
}

/**
 * A diferencia de `sincronizarVacantesVencidas` (una sola transacción para todas las empresas, con la
 * hora del servidor), cada vacante se vence en su propia transacción: una que falla no deshace ni
 * detiene a las demás.
 */
async function vencerVacante(vacanteId: number, corte: Date): Promise<ResultadoElemento> {
    const vencida = await ejecutarTransaccionSeleccion(async (tx) => {
        const vacante = await bloquearVacante(tx, vacanteId);
        if (!vacante || !ESTATUS_QUE_VENCEN.some((estatus) => estatus === vacante.estatus) ||
            !vacante.fecha_limite || vacante.fecha_limite >= corte) return false;
        const cambio = await tx.vacante.updateMany({
            where: { id: vacante.id, empresaId: vacante.empresaId, updatedAt: vacante.updatedAt,
                estatus: vacante.estatus, fecha_limite: { lt: corte } },
            data: { estatus: EstatusVacante.VENCIDA },
        });
        if (cambio.count !== 1) throw new ErrorProcesoSeleccion("La vacante cambió durante el vencimiento.");
        await registrarVencimientoEnBitacora(tx, vacante.id, vacante.estatus);
        return true;
    });
    return vencida ? "procesado" : "omitido";
}

/** RN-VAC-04: marca como VENCIDA cada vacante abierta o pausada cuya fecha límite ya terminó. */
export async function vencerVacantes({ hoy, presupuesto }: ContextoTrabajo) {
    const corte = corteVacantesVencidas(hoy);
    return recorrerPorLotes({
        trabajo: "vacantesVencidas",
        presupuesto,
        buscarLote: (despuesDeId, tamano) => prisma.vacante.findMany({
            where: { id: { gt: despuesDeId }, estatus: { in: ESTATUS_QUE_VENCEN }, fecha_limite: { lt: corte } },
            select: { id: true },
            orderBy: { id: "asc" },
            take: tamano,
        }),
        procesar: ({ id }) => vencerVacante(id, corte),
    });
}
