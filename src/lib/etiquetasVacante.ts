import type { ModalidadTrabajo, TipoContrato } from "@prisma/client";

// HZ-117: los nombres con que se muestran la modalidad y el tipo de contrato. En la base van como valores internos
// («TIEMPO_COMPLETO», «HIBRIDO»); en pantalla, siempre con estas etiquetas.

export const ETIQUETA_MODALIDAD: Record<ModalidadTrabajo, string> = {
    PRESENCIAL: "Presencial",
    HIBRIDO: "Híbrido",
    REMOTO: "Remoto",
};

export const ETIQUETA_CONTRATO: Record<TipoContrato, string> = {
    ESTADIA: "Estadía",
    MEDIO_TIEMPO: "Medio tiempo",
    TIEMPO_COMPLETO: "Tiempo completo",
};

/** La etiqueta de una modalidad; un valor desconocido se muestra tal cual. */
export function etiquetaModalidad(valor: string | null | undefined): string {
    if (!valor) return "";
    return ETIQUETA_MODALIDAD[valor as ModalidadTrabajo] ?? valor;
}

/** La etiqueta de un tipo de contrato; un valor desconocido se muestra tal cual. */
export function etiquetaContrato(valor: string | null | undefined): string {
    if (!valor) return "";
    return ETIQUETA_CONTRATO[valor as TipoContrato] ?? valor;
}
