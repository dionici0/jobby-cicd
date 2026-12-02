import type { Prisma } from "@prisma/client";
import { POSTULACIONES_QUE_FIJAN_CONDICIONES } from "@/lib/vacanteCondiciones";
import { CAUSA_RETIRO_ESCUELA } from "@/lib/vacanteRetiroTextos";

/**
 * Lo que la lista de vacantes de la empresa lee de cada vacante: lo que necesitan las tarjetas, el detalle y el
 * formulario. Sin documentos (las vacantes no los tienen).
 */
export const seleccionVacanteEmpresa = {
    id: true,
    empresaId: true,
    titulo: true,
    descripcion: true,
    tipo_contrato: true,
    modalidad: true,
    estado: true,
    municipio: true,
    horario: true,
    habilidades_req: true,
    idiomas_req: true,
    sueldo_min: true,
    sueldo_max: true,
    estatus: true,
    fecha_limite: true,
    cerrada_en: true,
    procesoConcluidoAt: true,
    causaConclusion: true,
    createdAt: true,
    // RN-VAC-09: los postulantes que fijan las condiciones (sin contar las canceladas)
    _count: { select: { postulaciones: { where: POSTULACIONES_QUE_FIJAN_CONDICIONES } } },
} satisfies Prisma.VacanteSelect;

export type FilaVacanteEmpresa = Prisma.VacanteGetPayload<{ select: typeof seleccionVacanteEmpresa }>;

/**
 * DTO mínimo para el módulo Empresa.
 * - `postulantes`: postulaciones que no están canceladas; con alguna, las condiciones quedan fijas (RN-VAC-09).
 * - `eliminable`: el resultado de la misma revisión que hace el servidor al eliminar (RN-VAC-08).
 * - `retiro`: si la retiró la escuela, con el motivo de la bitácora (RN-VAC-12); si no, null.
 */
export type VacanteEmpresaDTO = Omit<FilaVacanteEmpresa, "_count"> & {
    postulantes: number;
    eliminable: boolean;
    retiro: { motivo: string | null } | null;
};

export function aVacanteEmpresaDTO(
    { _count, ...vacante }: FilaVacanteEmpresa,
    eliminables: Set<number>,
    motivosRetiro: Map<number, string> = new Map(),
): VacanteEmpresaDTO {
    return {
        ...vacante,
        postulantes: _count.postulaciones,
        eliminable: eliminables.has(vacante.id),
        retiro: vacante.causaConclusion === CAUSA_RETIRO_ESCUELA ? { motivo: motivosRetiro.get(vacante.id) ?? null } : null,
    };
}
