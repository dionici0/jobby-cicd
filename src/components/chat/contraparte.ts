import { ESTUDIANTE_DADO_DE_BAJA, USUARIO_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

interface ContraparteChat {
    disponible?: boolean;
    /** RN-CTA-19: la cuenta del estudiante se borró; la conversación se conserva sin su nombre. */
    dadoDeBaja?: boolean;
    estudiante?: { nombre: string; apellidoPaterno: string; carrera?: { nombre: string } | null } | null;
    empresa?: { nombre_comercial: string; municipio?: string | null } | null;
}

/** RN-GEN-05: una cuenta que ya no se muestra llega sin datos (`disponible: false`). */
export function contraparteDisponible(contraparte: ContraparteChat | null | undefined): boolean {
    return contraparte?.disponible !== false;
}

/** Nombre con el que se muestra la otra parte de una conversación. */
export function nombreDeContraparte(contraparte: ContraparteChat | null | undefined, respaldo: string): string {
    if (contraparte?.dadoDeBaja) return ESTUDIANTE_DADO_DE_BAJA;
    if (!contraparteDisponible(contraparte)) return USUARIO_NO_DISPONIBLE;
    if (contraparte?.empresa?.nombre_comercial) return contraparte.empresa.nombre_comercial;
    if (contraparte?.estudiante) return `${contraparte.estudiante.nombre} ${contraparte.estudiante.apellidoPaterno}`;
    return respaldo;
}

/** Línea bajo el nombre en la ventana del chat: la vacante, el municipio de la empresa o la carrera. */
export function subtituloDeContraparte(contraparte: ContraparteChat | null | undefined, vacanteTitulo?: string | null): string {
    const vacante = vacanteTitulo ? `Vacante: ${vacanteTitulo}` : "";
    if (!contraparteDisponible(contraparte)) return vacante;
    if (contraparte?.empresa) return vacante || contraparte.empresa.municipio || "Empresa";
    return contraparte?.estudiante?.carrera?.nombre || "Estudiante UTCH";
}
