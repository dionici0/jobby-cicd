import type { ModalidadTrabajo, Prisma, TipoContrato } from "@prisma/client";
import { filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus";

/**
 * El catálogo de vacantes para estudiantes: el público `/vacantes` y el de la app `/m/vacantes` (DEC-095). Los dos
 * leen los mismos filtros y aplican la misma visibilidad (RN-VAC-04 + RN-GEN-05), así la app nunca muestra una
 * vacante que la web esconde.
 */

export const MODALIDADES_CATALOGO = ["PRESENCIAL", "HIBRIDO", "REMOTO"] as const satisfies readonly ModalidadTrabajo[];
export const CONTRATOS_CATALOGO = ["ESTADIA", "MEDIO_TIEMPO", "TIEMPO_COMPLETO"] as const satisfies readonly TipoContrato[];

export type ParametrosCatalogo = { q?: string; modalidad?: string; tipo_contrato?: string; page?: string };

export type FiltrosCatalogo = {
    q: string;
    modalidad?: ModalidadTrabajo;
    tipoContrato?: TipoContrato;
    pagina: number;
};

function esDeLista<T extends string>(lista: readonly T[], valor: string | undefined): valor is T {
    return valor !== undefined && (lista as readonly string[]).includes(valor);
}

/** Lo que llega en la URL, validado: un valor desconocido se ignora y la página mínima es la 1. */
export function leerFiltrosCatalogo(params: ParametrosCatalogo): FiltrosCatalogo {
    return {
        q: (params.q ?? "").trim(),
        modalidad: esDeLista(MODALIDADES_CATALOGO, params.modalidad) ? params.modalidad : undefined,
        tipoContrato: esDeLista(CONTRATOS_CATALOGO, params.tipo_contrato) ? params.tipo_contrato : undefined,
        pagina: Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1),
    };
}

/**
 * RN-VAC-04 + RN-GEN-05: abiertas, vigentes y de empresas aprobadas con la cuenta activa. La búsqueda y los filtros
 * van aparte, sin pisar la visibilidad.
 */
export function filtroCatalogoVacantes(filtros: FiltrosCatalogo, ahora: Date = new Date()): Prisma.VacanteWhereInput {
    const condiciones: Prisma.VacanteWhereInput[] = [filtroVacanteVisibleParaEstudiantes(ahora)];
    if (filtros.q) {
        condiciones.push({
            OR: [
                { titulo: { contains: filtros.q, mode: "insensitive" } },
                { descripcion: { contains: filtros.q, mode: "insensitive" } },
                { empresa: { nombre_comercial: { contains: filtros.q, mode: "insensitive" } } },
            ],
        });
    }
    if (filtros.modalidad) condiciones.push({ modalidad: filtros.modalidad });
    if (filtros.tipoContrato) condiciones.push({ tipo_contrato: filtros.tipoContrato });
    return { AND: condiciones };
}

/** La consulta de la URL con los filtros activos y la página (sin `page` en la primera). */
export function consultaCatalogo(filtros: FiltrosCatalogo, pagina = filtros.pagina): string {
    const params = new URLSearchParams();
    if (filtros.q) params.set("q", filtros.q);
    if (filtros.modalidad) params.set("modalidad", filtros.modalidad);
    if (filtros.tipoContrato) params.set("tipo_contrato", filtros.tipoContrato);
    if (pagina > 1) params.set("page", String(pagina));
    const texto = params.toString();
    return texto ? `?${texto}` : "";
}
