import { EstatusEmpresa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { inicioDelDiaEnChetumal, sumarDias, type FechaCalendario } from "@/lib/fechasChetumal";
import { ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import { ACTOR_SISTEMA, OBJETIVO_EMPRESA, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { ACCION_CSF_BORRADA_SIN_ENVIAR } from "@/lib/empresas/accionesBitacora";
import { recorrerPorLotes, type ContextoTrabajo, type ResultadoElemento } from "./lotes";

/** RN-EMP-12 (DEC-021): una CSF subida y nunca enviada a revisión se borra a los 30 días. */
export const DIAS_CSF_SIN_ENVIAR = 30;

/** Una empresa en estos estados todavía no envió su expediente: su CSF no está en revisión. */
const ESTADOS_SIN_ENVIAR: EstatusEmpresa[] = [EstatusEmpresa.SIN_ENVIAR, EstatusEmpresa.REQUIERE_CAMBIOS];

/** Una CSF subida antes de este instante ya cumplió los 30 días en fechas de Chetumal (KAN-27). */
export function corteConstanciasSinEnviar(hoy: FechaCalendario): Date {
    return inicioDelDiaEnChetumal(sumarDias(hoy, 1 - DIAS_CSF_SIN_ENVIAR));
}

/**
 * Borra el archivo con la Empresa bloqueada, en el orden de la carga y la revisión (Empresa → documento). Si la
 * empresa la envió o subió otra mientras tanto, no se toca.
 */
async function borrarConstancia(documento: { id: number; empresaId: number; archivoSubidoAt: Date | null }, corte: Date): Promise<ResultadoElemento> {
    const borrada = await ejecutarTransaccionSeleccion(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${documento.empresaId} FOR UPDATE`;
        const actual = await tx.documentoVerificacionEmpresa.findUnique({
            where: { id: documento.id },
            select: { archivoBase64: true, archivoSubidoAt: true, resultado: true, empresa: { select: { estatus_verificacion: true } } },
        });
        if (!actual?.archivoBase64 || actual.resultado !== "PENDIENTE" || !actual.archivoSubidoAt ||
            actual.archivoSubidoAt >= corte || !ESTADOS_SIN_ENVIAR.includes(actual.empresa.estatus_verificacion)) return false;
        const { count } = await tx.documentoVerificacionEmpresa.updateMany({
            where: { id: documento.id, archivoSubidoAt: actual.archivoSubidoAt, resultado: "PENDIENTE" },
            data: { archivoBase64: null, archivoSubidoAt: null },
        });
        if (count !== 1) return false;
        // Un envío de la solicitud que leyó la CSF antes de borrarla choca con la condición sobre `updatedAt`, así
        // que la empresa no queda en revisión sin constancia
        await tx.empresa.update({ where: { id: documento.empresaId }, data: { updatedAt: new Date() } });
        // DEC-050: las acciones automáticas también quedan en la bitácora, como «Sistema»
        await registrarEnBitacora(tx, {
            actor: { tipo: ACTOR_SISTEMA }, accion: ACCION_CSF_BORRADA_SIN_ENVIAR, objetivoTipo: OBJETIVO_EMPRESA,
            objetivoId: documento.empresaId, antes: { subidaAt: actual.archivoSubidoAt.toISOString() },
        });
        return true;
    });
    return borrada ? "procesado" : "omitido";
}

export async function borrarConstanciasSinEnviar({ hoy, presupuesto }: ContextoTrabajo) {
    const corte = corteConstanciasSinEnviar(hoy);
    return recorrerPorLotes({
        trabajo: "constanciasSinEnviar",
        presupuesto,
        buscarLote: (despuesDeId, tamano) => prisma.documentoVerificacionEmpresa.findMany({
            where: {
                id: { gt: despuesDeId },
                archivoBase64: { not: null },
                resultado: "PENDIENTE",
                archivoSubidoAt: { lt: corte },
                empresa: { estatus_verificacion: { in: ESTADOS_SIN_ENVIAR } },
            },
            orderBy: { id: "asc" },
            take: tamano,
            select: { id: true, empresaId: true, archivoSubidoAt: true },
        }),
        procesar: (documento) => borrarConstancia(documento, corte),
    });
}
