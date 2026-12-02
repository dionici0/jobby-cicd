import { compararHabilidades } from "@/lib/habilidades";
import { separarHabilidadesEIdiomas } from "@/lib/habilidadesVacante";

// DEC-089 (opción B): una vacante se recomienda si pide al menos una habilidad que el estudiante tiene. Se ordenan por
// cuántas de las que pide tiene (más primero) y, a igualdad, por la más reciente. Sin porcentaje: el estudiante ve
// «X de Y habilidades», cuáles tiene y cuáles le faltan. Los idiomas, la carrera y el tipo de contrato no cuentan.

export const RECOMENDACIONES_A_MOSTRAR = 4;

export type VacanteCandidata = { id: number; habilidades_req: string[]; createdAt: Date };
export type VacanteRecomendada = { id: number; coincidentes: string[]; faltantes: string[] };

export function elegirRecomendaciones(
    habilidadesEstudiante: readonly string[],
    vacantes: readonly VacanteCandidata[],
    max = RECOMENDACIONES_A_MOSTRAR,
): VacanteRecomendada[] {
    if (habilidadesEstudiante.length === 0) return [];
    return vacantes
        .map((vacante) => {
            // Las vacantes viejas podían traer idiomas mezclados («Inglés - B2»): esos no son habilidades
            const requeridas = separarHabilidadesEIdiomas(vacante.habilidades_req).habilidades;
            return { vacante, ...compararHabilidades(habilidadesEstudiante, requeridas) };
        })
        .filter((r) => r.coincidentes.length > 0)
        .sort((a, b) =>
            b.coincidentes.length - a.coincidentes.length
            || b.vacante.createdAt.getTime() - a.vacante.createdAt.getTime()
            || b.vacante.id - a.vacante.id)
        .slice(0, max)
        .map(({ vacante, coincidentes, faltantes }) => ({ id: vacante.id, coincidentes, faltantes }));
}
