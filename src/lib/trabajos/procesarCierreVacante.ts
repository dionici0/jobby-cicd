import { prisma } from "@/lib/prisma";
import { Prisma, type TrabajoCierre } from "@prisma/client";
import { ejecutarTransaccionSeleccion, ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import {
    CAUSA_CIERRE_EMPRESA, CAUSA_EMPRESA_DESACTIVADA, ESTATUS_PENDIENTES_DE_RESPUESTA, INCLUDE_ESTUDIANTE_PARA_CIERRE,
    armarResolucionCierre, resolverCandidaturaPorCierre,
} from "@/lib/postulaciones/cierreVacante";

export { CAUSA_EMPRESA_DESACTIVADA, MENSAJE_VACANTE_CERRADA } from "@/lib/postulaciones/cierreVacante";

// CANCELADA_EMPRESA solo queda para trabajos encolados antes de KAN-50: «Cerrar vacante» ya responde al momento.
const CAUSAS_SOPORTADAS = ["CUPO_CUBIERTO", CAUSA_CIERRE_EMPRESA, CAUSA_EMPRESA_DESACTIVADA];

type ResultadoLote = { procesados: number; finalizado: boolean; cursor?: number; error?: string; busy?: boolean };

async function intentarBloquearVacante(tx: Prisma.TransactionClient, vacanteId: number) {
    const ruta = await tx.vacante.findUnique({ where: { id: vacanteId }, select: { empresaId: true } });
    if (!ruta) return null;
    const empresas = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM "Empresa" WHERE id = ${ruta.empresaId} FOR UPDATE SKIP LOCKED`;
    if (empresas.length === 0) return null;
    const vacantes = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM "Vacante" WHERE id = ${vacanteId} FOR UPDATE SKIP LOCKED`;
    if (vacantes.length === 0) return null;
    return tx.vacante.findUnique({ where: { id: vacanteId, empresaId: ruta.empresaId }, include: { empresa: true } });
}

/**
 * Worker durable que procesa la conclusión de convocatorias por lotes acotados (ej. 25): cupo cubierto y
 * empresa desactivada. «Cerrar vacante» responde en su propia transacción (`responderPendientesAlCerrar`).
 * - No colapsa la transacción HTTP original.
 * - Respeta la ventana de gracia de 5 minutos de aspirantes que acaban de postularse.
 * - Distingue CUPO_CUBIERTO de la conclusion formal CANCELADA_EMPRESA, no del cierre de recepcion.
 * - Solo resuelve candidaturas no seleccionadas; conserva ofertas y asignaciones sin cambios.
 * - Encola notificaciones in-app y correos Outbox deduplicados.
 * - Cancela invitaciones de chat pendientes huérfanas.
 * - Con `trabajoId`, solo considera ese trabajo (la tarea diaria los recorre uno por uno).
 */
export async function procesarLoteCierreVacante(limiteLote = 25, trabajoId?: number): Promise<ResultadoLote> {
    const rutas = await prisma.trabajoCierre.findMany({
        where: {
            estado: { in: ["PENDIENTE", "EN_PROCESO"] },
            ...(trabajoId !== undefined ? { id: trabajoId } : {}),
        },
        orderBy: [{ updatedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        take: 25,
        select: { id: true, vacanteId: true },
    });

    const limite = Math.max(1, Math.min(25, Number.isFinite(limiteLote) ? Math.floor(limiteLote) : 25));
    let errorBloqueado: string | undefined;
    let ocupado = false;
    for (const ruta of rutas) {
        let reclamado: TrabajoCierre | undefined;
        try {
            const resultado = await ejecutarTransaccionSeleccion<ResultadoLote | { ocupado: true } | { omitido: true } | { error: string }>(async (tx) => {
                reclamado = undefined;
                const vacante = await intentarBloquearVacante(tx, ruta.vacanteId);
                if (!vacante) return { ocupado: true };

                const pendientes = ESTATUS_PENDIENTES_DE_RESPUESTA;
                // Esta lectura solo enruta los bloqueos: Empresa -> Vacante -> Postulacion -> TrabajoCierre.
                const referencia = await tx.trabajoCierre.findUnique({ where: { id: ruta.id } });
                if (!referencia || referencia.vacanteId !== vacante.id ||
                    !["PENDIENTE", "EN_PROCESO"].includes(referencia.estado)) {
                    return { omitido: true };
                }
                reclamado = referencia;
                const errorDatos = !vacante.procesoConcluidoAt
                    ? "Trabajo de cierre inconsistente: la vacante no tiene procesoConcluidoAt."
                    : !CAUSAS_SOPORTADAS.includes(vacante.causaConclusion ?? "")
                        ? `Causa de conclusion no soportada: ${vacante.causaConclusion ?? "null"}.`
                        : undefined;
                const candidatos = await tx.postulacion.findMany({
                    where: { vacanteId: vacante.id, id: { gt: referencia.cursorPostulacionId }, estatus: { in: pendientes } },
                    select: { id: true },
                    take: errorDatos ? 0 : limite,
                    orderBy: { id: "asc" },
                });
                const ids = candidatos.map((post) => post.id);
                if (ids.length > 0) {
                    await tx.$queryRaw`SELECT id FROM "Postulacion" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
                }
                await tx.$queryRaw`SELECT id FROM "TrabajoCierre" WHERE id = ${ruta.id} FOR UPDATE`;
                const trabajo = await tx.trabajoCierre.findUnique({ where: { id: ruta.id } });
                if (!trabajo || trabajo.vacanteId !== vacante.id ||
                    !["PENDIENTE", "EN_PROCESO"].includes(trabajo.estado) ||
                    trabajo.version !== referencia.version || trabajo.cursorPostulacionId !== referencia.cursorPostulacionId) {
                    return { omitido: true };
                }
                reclamado = trabajo;
                const ahora = new Date();
                if (errorDatos) {
                    const cambio = await tx.trabajoCierre.updateMany({
                        where: { id: trabajo.id, vacanteId: vacante.id, version: trabajo.version, estado: trabajo.estado,
                            cursorPostulacionId: trabajo.cursorPostulacionId },
                        data: { estado: "ERROR", ultimoError: errorDatos, updatedAt: ahora, version: { increment: 1 } },
                    });
                    if (cambio.count !== 1) throw new ErrorProcesoSeleccion("El trabajo cambió durante el cierre.");
                    return { error: errorDatos };
                }
                const resolucion = armarResolucionCierre(vacante);
                const postulaciones = await tx.postulacion.findMany({
                    where: {
                        vacanteId: trabajo.vacanteId,
                        id: { in: ids, gt: trabajo.cursorPostulacionId },
                        estatus: { in: pendientes },
                    },
                    take: limite,
                    orderBy: { id: "asc" },
                    include: INCLUDE_ESTUDIANTE_PARA_CIERRE,
                });

                let procesadasEnEsteLote = 0;
                let ultimoIdProcesado = trabajo.cursorPostulacionId;

                for (const post of postulaciones) {
                    ultimoIdProcesado = post.id;

                    // Regla: si aún está en ventana de gracia de 5 min, no resolver todavía
                    if (post.editableHasta > ahora) {
                        continue;
                    }

                    // El worker representa la decision original de la empresa, aun si fue suspendida.
                    await resolverCandidaturaPorCierre(tx, { vacante, post, resolucion, ahora, respetarGracia: true });
                    procesadasEnEsteLote++;
                }

                const restantes = await tx.postulacion.count({
                    where: { vacanteId: vacante.id, estatus: { in: pendientes } },
                });
                const finalizado = restantes === 0;
                // Al alcanzar el final, volver a los diferidos aunque su gracia ya haya vencido.
                const cursor = !finalizado && postulaciones.length === 0 ? 0 : ultimoIdProcesado;
                const progreso = await tx.trabajoCierre.updateMany({
                    where: { id: trabajo.id, vacanteId: vacante.id, version: trabajo.version, estado: trabajo.estado },
                    data: {
                        estado: finalizado ? "COMPLETADO" : "EN_PROCESO",
                        version: { increment: 1 },
                        cursorPostulacionId: cursor,
                        procesadas: { increment: procesadasEnEsteLote },
                        ultimoError: null,
                        updatedAt: ahora
                    }
                });
                if (progreso.count !== 1) throw new ErrorProcesoSeleccion("El trabajo cambió durante el cierre.");

                return {
                    procesados: procesadasEnEsteLote,
                    finalizado,
                    cursor,
                };
            });
            if ("error" in resultado) errorBloqueado = resultado.error;
            if ("ocupado" in resultado) ocupado = true;
            if ("procesados" in resultado) return resultado;
        } catch (error) {
            const fallido = reclamado;
            if (fallido) {
                // El lote ya hizo rollback. No sobrescribir progreso de otro worker.
                try {
                    await ejecutarTransaccionSeleccion(async (tx) => {
                        const vacante = await intentarBloquearVacante(tx, fallido.vacanteId);
                        if (!vacante) return;
                        await tx.$queryRaw`SELECT id FROM "TrabajoCierre" WHERE id = ${fallido.id} FOR UPDATE`;
                        const actual = await tx.trabajoCierre.findUnique({ where: { id: fallido.id } });
                        if (!actual || actual.vacanteId !== fallido.vacanteId || actual.version !== fallido.version ||
                            actual.estado !== fallido.estado || actual.cursorPostulacionId !== fallido.cursorPostulacionId) return;
                        const registro = await tx.trabajoCierre.updateMany({
                            where: { id: actual.id, vacanteId: actual.vacanteId, version: actual.version,
                                estado: actual.estado, cursorPostulacionId: actual.cursorPostulacionId },
                            data: { ultimoError: error instanceof Error ? error.message : String(error),
                                updatedAt: new Date(), version: { increment: 1 } },
                        });
                        if (registro.count !== 1) throw new ErrorProcesoSeleccion("El trabajo cambió al registrar el fallo.");
                    });
                } catch (registroError) {
                    console.error("No se pudo registrar el fallo del cierre", registroError);
                }
            }
            throw error;
        }
    }
    return { procesados: 0, finalizado: false, ...(errorBloqueado ? { error: errorBloqueado } : {}),
        ...(ocupado ? { busy: true } : {}) };
}

