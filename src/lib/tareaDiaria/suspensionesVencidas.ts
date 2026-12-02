import { EstatusVacante } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fechaEnChetumal, inicioDelDiaEnChetumal, plazoCumplido, sumarDias, type FechaCalendario } from "@/lib/fechasChetumal";
import { DIAS_CIERRE_SUSPENSION } from "@/lib/empresas/permisosEmpresa";
import { CAUSA_EMPRESA_SUSPENDIDA, responderPendientesAlCerrar } from "@/lib/postulaciones/cierreVacante";
import { bloquearVacante, ejecutarTransaccionSeleccion, ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import { recorrerPorLotes, type ContextoTrabajo, type ResultadoElemento } from "./lotes";
import { ACCION_VACANTE_CERRADA_POR_SUSPENSION, ACTOR_SISTEMA, OBJETIVO_VACANTE, registrarEnBitacora } from "@/lib/cuentas/bitacora";

/**
 * Instante antes del cual empezó una suspensión que ya cumplió sus 30 días hoy: suspendida el día D (en Chetumal),
 * se cierra en la corrida del día D + 30 o después (DEC-061).
 */
export function corteSuspension(hoy: FechaCalendario): Date {
    return inicioDelDiaEnChetumal(sumarDias(hoy, 1 - DIAS_CIERRE_SUSPENSION));
}

/** La suspensión que empezó en `suspendidaAt` ya cumplió sus 30 días de Chetumal. */
export function suspensionVencida(suspendidaAt: Date, hoy: FechaCalendario): boolean {
    return plazoCumplido(fechaEnChetumal(suspendidaAt), DIAS_CIERRE_SUSPENSION, hoy);
}

/**
 * Cierra una vacante si su empresa sigue suspendida y ya pasaron los 30 días. Bloquea Empresa → Vacante y vuelve a
 * revisar todo: si la escuela levantó la suspensión o la vacante ya se concluyó (cerrada, retirada o de una empresa
 * desactivada), no hace nada. En la misma transacción la vacante queda CERRADA y concluida, y sus postulaciones
 * pendientes, también las que siguieran en su gracia, reciben «No seleccionada» con aviso y correo, como en el
 * retiro por la escuela (RN-VAC-12). Así una empresa reactivada después no reabre esas vacantes.
 */
async function cerrarVacanteDeSuspendida(vacanteId: number, hoy: FechaCalendario): Promise<ResultadoElemento> {
    const cerrada = await ejecutarTransaccionSeleccion(async (tx) => {
        const vacante = await bloquearVacante(tx, vacanteId);
        const empresa = vacante?.empresa;
        if (!vacante || !empresa || empresa.estatus_verificacion !== "SUSPENDIDA" || !empresa.suspendidaAt ||
            !suspensionVencida(empresa.suspendidaAt, hoy) || vacante.procesoConcluidoAt !== null) return false;
        const ahora = new Date();
        const cambio = await tx.vacante.updateMany({
            where: { id: vacante.id, updatedAt: vacante.updatedAt, procesoConcluidoAt: null },
            data: {
                estatus: EstatusVacante.CERRADA,
                procesoConcluidoAt: ahora,
                causaConclusion: CAUSA_EMPRESA_SUSPENDIDA,
                cerrada_en: vacante.cerrada_en ?? ahora,
            },
        });
        if (cambio.count !== 1) throw new ErrorProcesoSeleccion("La vacante cambió durante el cierre.");
        // RN-ADM-07 (DEC-050): el cierre automático queda como «Sistema»
        await registrarEnBitacora(tx, {
            actor: { tipo: ACTOR_SISTEMA }, accion: ACCION_VACANTE_CERRADA_POR_SUSPENSION, objetivoTipo: OBJETIVO_VACANTE,
            objetivoId: vacante.id, antes: { estatus: vacante.estatus }, despues: { estatus: EstatusVacante.CERRADA },
        });
        await responderPendientesAlCerrar(tx, {
            id: vacante.id, titulo: vacante.titulo, causaConclusion: CAUSA_EMPRESA_SUSPENDIDA,
            empresa: { usuarioId: empresa.usuarioId, nombre_comercial: empresa.nombre_comercial },
        }, ahora);
        return true;
    });
    return cerrada ? "procesado" : "omitido";
}

/**
 * RN-EMP-09, RN-ADM-04 (DEC-026; PM, 2026-11-19): en la corrida del día 30 de Chetumal de la suspensión, las vacantes
 * sin concluir de la empresa (abiertas, pausadas o vencidas) se cierran y sus postulaciones en proceso pasan a «No
 * seleccionada» con el mensaje neutro, aviso en la campana y correo. Si la escuela levanta la suspensión antes, no se
 * toca nada; cada suspensión cuenta su plazo.
 */
export async function cerrarVacantesDeSuspendidas({ hoy, presupuesto }: ContextoTrabajo) {
    const corte = corteSuspension(hoy);
    return recorrerPorLotes({
        trabajo: "suspensionesVencidas",
        presupuesto,
        buscarLote: (despuesDeId, tamano) => prisma.vacante.findMany({
            where: {
                id: { gt: despuesDeId },
                procesoConcluidoAt: null,
                empresa: { estatus_verificacion: "SUSPENDIDA", suspendidaAt: { lt: corte } },
            },
            select: { id: true },
            orderBy: { id: "asc" },
            take: tamano,
        }),
        procesar: ({ id }) => cerrarVacanteDeSuspendida(id, hoy),
    });
}
