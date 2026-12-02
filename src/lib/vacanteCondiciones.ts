import { EstatusPostulacion, type Prisma, type Vacante } from "@prisma/client";

/**
 * RN-VAC-09 (DEC-034): con postulantes, estas condiciones de la vacante ya no cambian. El título, la
 * descripción, los requisitos y la fecha límite sí. Lo usan el formulario, la acción de editar y la pantalla.
 */
export const CAMPOS_CONDICIONES = [
    "tipo_contrato", "modalidad", "estado", "municipio", "horario", "sueldo_min", "sueldo_max",
] as const;

export type CampoCondicion = (typeof CAMPOS_CONDICIONES)[number];
export type CondicionesVacante = Pick<Vacante, CampoCondicion>;

/** Postulantes que fijan las condiciones: todas las postulaciones menos las canceladas (DEC-034). */
export const POSTULACIONES_QUE_FIJAN_CONDICIONES = {
    estatus: { not: EstatusPostulacion.CANCELADA },
} satisfies Prisma.PostulacionWhereInput;

/** Textos provisionales (KAN-40). */
export const MENSAJE_CONDICIONES_FIJAS =
    "Esta vacante ya tiene postulantes: no puedes cambiar sueldo, modalidad, ubicación, horario ni tipo de contrato. Si necesitas cambiarlos, cierra la vacante y publica otra.";
export const NOTA_CAMPO_BLOQUEADO = "Bloqueado: ya hay postulantes.";
/**
 * Una postulación cancelada no fija las condiciones, así que la empresa pudo cambiarlas durante la gracia. Al
 * reactivarla, si ya no coinciden con su copia, el estudiante vuelve a postularse desde la vacante: así ve las
 * condiciones nuevas, se guarda la copia otra vez y, en una estadía, confirma los trámites (RN-POS-16).
 */
export const MENSAJE_CONDICIONES_CAMBIARON_AL_REACTIVAR =
    "La empresa cambió las condiciones de la vacante después de que cancelaste. Para enviarla de nuevo, vuelve a postularte desde la vacante y revisa las condiciones nuevas.";

export function avisoCondicionesFijas(postulantes: number): string {
    const quienes = postulantes === 1 ? "1 postulante" : `${postulantes} postulantes`;
    return `Esta vacante ya tiene ${quienes}. Para respetar las condiciones con las que se postularon, no puedes cambiar el sueldo, la modalidad, la ubicación, el horario ni el tipo de contrato. Si necesitas cambiarlas, cierra esta vacante y publica otra.`;
}

/** Solo las condiciones de una vacante, tal como están guardadas. */
export function condicionesDe(vacante: CondicionesVacante): CondicionesVacante {
    return {
        tipo_contrato: vacante.tipo_contrato,
        modalidad: vacante.modalidad,
        estado: vacante.estado,
        municipio: vacante.municipio,
        horario: vacante.horario,
        sueldo_min: vacante.sueldo_min,
        sueldo_max: vacante.sueldo_max,
    };
}

/** Vacío, `null` y `undefined` son lo mismo, y los textos se comparan sin espacios a los lados. */
function normalizar(valor: unknown): unknown {
    if (valor === undefined || valor === null) return null;
    if (typeof valor !== "string") return valor;
    const texto = valor.trim();
    return texto === "" ? null : texto;
}

/**
 * Condiciones que la petición cambia respecto de las guardadas. Una condición que no llega cuenta como
 * cambio: una petición incompleta o alterada no se acepta a medias.
 */
export function condicionesCambiadas(datos: unknown, guardadas: CondicionesVacante): CampoCondicion[] {
    const recibidas = typeof datos === "object" && datos !== null ? (datos as Record<string, unknown>) : {};
    return CAMPOS_CONDICIONES.filter((campo) => normalizar(recibidas[campo]) !== normalizar(guardadas[campo]));
}
