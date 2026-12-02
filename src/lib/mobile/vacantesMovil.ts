import type { Prisma } from "@prisma/client";
import { SELECT_EMPRESA_HISTORIAL, empresaEnHistorial } from "@/lib/cuentas/empresaEnHistorial";
import { etiquetaContrato, etiquetaModalidad } from "@/lib/etiquetasVacante";
import { diasEntre, fechaEnChetumal, formatearFechaGuardada, formatearInstante, hoyEnChetumal } from "@/lib/fechasChetumal";
import { encodeId } from "@/lib/hash";
import { esVisibleParaEstudiantes } from "@/lib/vacanteEstatus";
import { formatearSueldo } from "@/lib/vacantes/sueldo";

/**
 * DEC-095: lo que la app lee de cada vacante y cómo lo muestra. Las reglas son las de la web: la visibilidad
 * (RN-VAC-04, RN-GEN-05), las fechas en hora de Chetumal (RN-GEN-04, HZ-118) y el logo por su dirección (HZ-133).
 */

export const TAMANO_PAGINA_MOVIL = 10;

/** Lo que muestra la tarjeta de una vacante, ya preparado en el servidor: id ofuscado y fechas formateadas. */
export interface VacanteTarjetaMovil {
    hash: string;
    titulo: string;
    empresaNombre: string;
    logo: string | null;
    modalidad: string;
    contrato: string;
    ubicacion: string | null;
    sueldo: string | null;
    publicada: string;
    cierre: string | null;
    yaPostulado: boolean;
}

export const SELECT_VACANTE_MOVIL = {
    id: true,
    titulo: true,
    descripcion: true,
    modalidad: true,
    tipo_contrato: true,
    horario: true,
    municipio: true,
    estado: true,
    sueldo_min: true,
    sueldo_max: true,
    habilidades_req: true,
    idiomas_req: true,
    fecha_limite: true,
    estatus: true,
    procesoConcluidoAt: true,
    createdAt: true,
    empresa: { select: SELECT_EMPRESA_HISTORIAL },
} as const satisfies Prisma.VacanteSelect;

export type VacanteLeidaMovil = Prisma.VacanteGetPayload<{ select: typeof SELECT_VACANTE_MOVIL }>;

/** «Hoy», «Ayer», «Hace 3 días» o la fecha corta, contando días de Chetumal. */
export function publicadaRelativa(creada: Date, ahora: Date = new Date()): string {
    const dias = diasEntre(fechaEnChetumal(creada), hoyEnChetumal(ahora));
    if (dias <= 0) return "Hoy";
    if (dias === 1) return "Ayer";
    if (dias < 30) return `Hace ${dias} días`;
    return formatearInstante(creada, "corta");
}

function ubicacion(vacante: Pick<VacanteLeidaMovil, "municipio" | "estado">): string | null {
    return [vacante.municipio, vacante.estado].filter(Boolean).join(", ") || null;
}

export function aTarjetaVacanteMovil(vacante: VacanteLeidaMovil, yaPostulado: boolean, ahora: Date = new Date()): VacanteTarjetaMovil {
    const empresa = empresaEnHistorial(vacante.empresa);
    return {
        hash: encodeId(vacante.id),
        titulo: vacante.titulo,
        empresaNombre: empresa.nombre_comercial,
        logo: empresa.logo_url,
        modalidad: etiquetaModalidad(vacante.modalidad),
        contrato: etiquetaContrato(vacante.tipo_contrato),
        ubicacion: ubicacion(vacante),
        sueldo: formatearSueldo(vacante.sueldo_min, vacante.sueldo_max),
        publicada: publicadaRelativa(vacante.createdAt, ahora),
        // La fecha límite es de calendario (guardada a medianoche UTC): se muestra con su fecha guardada
        cierre: vacante.fecha_limite ? formatearFechaGuardada(vacante.fecha_limite, "corta") : null,
        yaPostulado,
    };
}

/** RN-POS-02/RN-VAC-02: recibe postulaciones si es visible y su proceso no terminó, igual que la acción de postular. */
export function recibePostulaciones(vacante: VacanteLeidaMovil, ahora: Date = new Date()): boolean {
    return vacante.procesoConcluidoAt === null && esVisibleParaEstudiantes(vacante, ahora);
}

export function detalleVacanteMovil(vacante: VacanteLeidaMovil, ahora: Date = new Date()) {
    return {
        ...aTarjetaVacanteMovil(vacante, false, ahora),
        descripcion: vacante.descripcion,
        horario: vacante.horario,
        habilidades: vacante.habilidades_req,
        idiomas: vacante.idiomas_req,
        empresaDisponible: empresaEnHistorial(vacante.empresa).disponible,
    };
}
