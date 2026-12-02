import { EstatusPostulacion, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { rutaCandidatosVacante } from "@/lib/vacanteUrls";

/** Cuántas vacantes muestra la campana; el total cuenta todas. */
export const MAX_VACANTES_EN_CAMPANA = 5;

export type VacanteConPostulacionesNuevas = { titulo: string; total: number; enlace: string };
/** `total`: todas las postulaciones; `totalVacantes`: cuántas vacantes las tienen; `vacantes`: las primeras. */
export type PostulacionesNuevas = { total: number; totalVacantes: number; vacantes: VacanteConPostulacionesNuevas[] };

/**
 * Postulaciones que la empresa todavía no abre (siguen en «Enviada», PM 2026-11-22) y cuya gracia de 5 minutos ya
 * terminó (DEC-038). Una cancelada dentro de la gracia o una que ya tiene respuesta no está en ENVIADA.
 */
export function filtroPostulacionesSinAbrir(empresaId: number, hasta: Date): Prisma.PostulacionWhereInput {
    return {
        vacante: { empresaId },
        estatus: EstatusPostulacion.ENVIADA,
        editableHasta: { lte: hasta },
        // RN-CTA-19: la postulación de una cuenta borrada queda solo como historial
        estudianteId: { not: null },
    };
}

/** Cuenta por vacante, de la que tiene más a la que tiene menos. */
export async function contarPorVacante(
    cliente: Pick<Prisma.TransactionClient, "postulacion" | "vacante">,
    filtro: Prisma.PostulacionWhereInput,
): Promise<Array<{ vacanteId: number; titulo: string; total: number }>> {
    const grupos = await cliente.postulacion.groupBy({
        by: ["vacanteId"], where: filtro, _count: { _all: true },
    });
    if (grupos.length === 0) return [];
    const vacantes = await cliente.vacante.findMany({
        where: { id: { in: grupos.map((g) => g.vacanteId) } }, select: { id: true, titulo: true },
    });
    const titulos = new Map(vacantes.map((v) => [v.id, v.titulo]));
    return grupos
        .map((g) => ({ vacanteId: g.vacanteId, titulo: titulos.get(g.vacanteId) ?? "Vacante", total: g._count._all }))
        .sort((a, b) => b.total - a.total || a.vacanteId - b.vacanteId);
}

/**
 * RN-NOT-02, RN-NOT-08 (DEC-068): la campana de la empresa cuenta sus postulaciones nuevas cada vez que consulta;
 * ninguna tarea programada crea ese aviso. Quien llama revisa antes que la empresa pueda ver a sus candidatos.
 */
export async function contarPostulacionesSinAbrir(
    empresaId: number, ahora = new Date(), limite: number | null = MAX_VACANTES_EN_CAMPANA,
): Promise<PostulacionesNuevas> {
    const porVacante = await contarPorVacante(prisma, filtroPostulacionesSinAbrir(empresaId, ahora));
    return {
        total: porVacante.reduce((suma, v) => suma + v.total, 0),
        totalVacantes: porVacante.length,
        // La campana muestra las primeras; «Ver todas» (`limite` null), todas
        vacantes: (limite === null ? porVacante : porVacante.slice(0, limite)).map((v) => ({
            titulo: v.titulo, total: v.total, enlace: rutaCandidatosVacante(v.vacanteId),
        })),
    };
}

/** Texto de cada fila (provisional). */
export function textoPostulacionesSinAbrir(total: number): string {
    return total === 1 ? "1 postulación nueva sin abrir" : `${total} postulaciones nuevas sin abrir`;
}
