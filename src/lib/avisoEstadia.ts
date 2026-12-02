import { TipoContrato } from "@prisma/client";

export type VacanteAvisoEstadia = {
    tipo_contrato: TipoContrato;
};

export function esVacanteEstadiaProfesional(vacante: VacanteAvisoEstadia): boolean {
    return vacante.tipo_contrato === "ESTADIA";
}

export const MENSAJE_AVISO_ESTADIA =
    "Antes de formalizar con la empresa, debes completar los documentos y trámites de estadía. Más información con Vinculación Académica, edificio de biblioteca.";

export const MENSAJE_ETIQUETA_ESTADIA = "Vacante de estadía profesional";

/** RN-POS-16 (DEC-044): respuesta si se postula a una estadía sin marcar «Entiendo que…». */
export const AVISO_CONFIRMAR_TRAMITES_ESTADIA = "Confirma que completarás los trámites de estadía antes de iniciar con la empresa.";

/** Nombre del campo con el que el modal y la app confirman los trámites de estadía. */
export const CAMPO_ACEPTA_TRAMITES_ESTADIA = "aceptaTramitesEstadia";
