import { EstadoCuenta, EstatusPostulacion, EstatusVacante, type Prisma } from "@prisma/client";
import { corteFechaLimiteVigente, fechaLimiteVigente } from "@/lib/fechasChetumal";
import { EMPRESA_VISIBLE } from "@/lib/cuentas/visibilidad";

export type VacanteConEmpresaMin = {
    estatus: EstatusVacante
    fecha_limite: Date | null
    empresa?: {
        estatus_verificacion?: string
        // Admite un `usuario` leído sin `estadoCuenta` (entonces no se decide por la cuenta).
        usuario?: { estadoCuenta?: EstadoCuenta | string; [campo: string]: unknown } | null
    } | null
}

/**
 * RN-VAC-04 en una consulta: la vacante no tiene fecha límite o recibe postulaciones hasta las
 * 23:59:59 de su fecha, hora de Chetumal. Va dentro de `AND` para no chocar con otro `OR`.
 */
export function filtroFechaLimiteVigente(ahora: Date = new Date()): Prisma.VacanteWhereInput {
    return { OR: [{ fecha_limite: null }, { fecha_limite: { gte: corteFechaLimiteVigente(ahora) } }] }
}

/**
 * RN-VAC-04 + RN-GEN-05 en una consulta: vacante ABIERTA, vigente y de una empresa que se puede mostrar
 * (aprobada y con la cuenta activa). Va como un elemento más de un `AND` o como el `where` completo.
 */
export function filtroVacanteVisibleParaEstudiantes(ahora: Date = new Date()): Prisma.VacanteWhereInput {
    return {
        estatus: EstatusVacante.ABIERTA,
        empresa: EMPRESA_VISIBLE,
        AND: [filtroFechaLimiteVigente(ahora)],
    }
}

export function esVisibleParaEstudiantes(v: VacanteConEmpresaMin, ahora: Date = new Date()): boolean {
    if (v.estatus !== EstatusVacante.ABIERTA) return false
    if (v.empresa?.estatus_verificacion && v.empresa.estatus_verificacion !== "APROBADA") {
        return false
    }
    // RN-GEN-05: la vacante de una empresa con la cuenta no activa no se muestra (si se leyó el estado).
    const estadoCuenta = v.empresa?.usuario?.estadoCuenta
    if (estadoCuenta && estadoCuenta !== EstadoCuenta.ACTIVA) return false
    return fechaLimiteVigente(v.fecha_limite, ahora)
}

export function esEditableCompleta(
    v: { estatus: EstatusVacante; fecha_limite: Date | null },
    ahora: Date = new Date(),
): boolean {
    if (v.estatus === EstatusVacante.VENCIDA || v.estatus === EstatusVacante.CERRADA) {
        return false
    }
    return (
        (v.estatus === EstatusVacante.ABIERTA || v.estatus === EstatusVacante.PAUSADA) &&
        fechaLimiteVigente(v.fecha_limite, ahora)
    )
}

export function prioridadOrdenEstatus(estatus: EstatusVacante): number {
    switch (estatus) {
        case EstatusVacante.ABIERTA:
            return 0
        case EstatusVacante.PAUSADA:
            return 1
        case EstatusVacante.VENCIDA:
            return 2
        case EstatusVacante.CERRADA:
            return 3
        default:
            return 99
    }
}

export function etiquetaEstatusVacante(estatus: EstatusVacante | string): string {
    switch (estatus) {
        case EstatusVacante.ABIERTA:
            return "Abierta"
        case EstatusVacante.PAUSADA:
            return "Pausada"
        case EstatusVacante.VENCIDA:
            return "Vencida"
        case EstatusVacante.CERRADA:
            return "Cerrada"
        default:
            return estatus
    }
}

export function clasesBadgeEstatus(estatus: EstatusVacante | string): string {
    switch (estatus) {
        case EstatusVacante.ABIERTA:
            return "bg-emerald-50 text-emerald-700 border-emerald-200"
        case EstatusVacante.PAUSADA:
            return "bg-amber-50 text-amber-800 border-amber-200"
        case EstatusVacante.VENCIDA:
            return "bg-red-50 text-red-700 border-red-200"
        case EstatusVacante.CERRADA:
            return "bg-slate-100 text-slate-700 border-slate-300"
        default:
            return "bg-gray-100 text-gray-500 border-gray-200"
    }
}

/** Borde y hover de la tarjeta en el listado de vacantes (empresa). */
export function clasesTarjetaVacanteEstatus(estatus: EstatusVacante | string): string {
    switch (estatus) {
        case EstatusVacante.VENCIDA:
            return "border-red-200 hover:border-red-300 hover:shadow-red-500/5"
        case EstatusVacante.PAUSADA:
            return "border-amber-200 hover:border-amber-300 hover:shadow-amber-500/5"
        case EstatusVacante.CERRADA:
            return "border-slate-200 hover:border-slate-300 hover:shadow-slate-500/5"
        default:
            return "border-gray-100 hover:border-violet-200 hover:shadow-xl hover:shadow-violet-500/5"
    }
}

/** Fondo del encabezado del modal de detalle de vacante. */
export function clasesEncabezadoDetalleVacante(estatus: EstatusVacante | string): string {
    switch (estatus) {
        case EstatusVacante.VENCIDA:
            return "bg-red-50/50 border-red-100"
        case EstatusVacante.PAUSADA:
            return "bg-amber-50/50 border-amber-100"
        case EstatusVacante.CERRADA:
            return "bg-slate-50/50 border-slate-200"
        case EstatusVacante.ABIERTA:
            return "bg-emerald-50/40 border-emerald-100"
        default:
            return "bg-violet-50/40 border-violet-100"
    }
}

export function ordenarVacantesPorEstatus<T extends { estatus: EstatusVacante; createdAt: Date }>(
    vacantes: T[]
): T[] {
    return [...vacantes].sort((a, b) => {
        const pa = prioridadOrdenEstatus(a.estatus)
        const pb = prioridadOrdenEstatus(b.estatus)
        if (pa !== pb) return pa - pb
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
}

/**
 * ===================================================================
 * Postulaciones (EstatusPostulacion): helpers de UI para Mis Postulaciones
 * ===================================================================
 */

export const ETIQUETA_ESTATUS_POSTULACION: Record<EstatusPostulacion, string> = {
    ENVIADA: "Enviada",
    VISTA: "Vista",
    EN_REVISION: "En Revisión",
    ACEPTADA: "Seleccionada",
    RECHAZADA: "No seleccionada",
    CANCELADA: "Cancelada",
};

/** Tone Joby a usar en JobyBadge según el estatus de la postulación. */
export function tonoJobyEstatusPostulacion(
    e: EstatusPostulacion | string
): "blue" | "amber" | "violet" | "emerald" | "stone" | "rose" {
    switch (e) {
        case EstatusPostulacion.ENVIADA:
        case EstatusPostulacion.VISTA:
        case EstatusPostulacion.EN_REVISION:
            return "blue";
        case EstatusPostulacion.ACEPTADA:
            return "emerald";
        case EstatusPostulacion.RECHAZADA:
            return "stone";
        case EstatusPostulacion.CANCELADA:
            return "rose";
        default:
            return "stone";
    }
}

/** Color de acento decorativo (corner blur) por estatus. */
export function acentoEstatusPostulacion(e: EstatusPostulacion | string): string {
    switch (e) {
        case EstatusPostulacion.ENVIADA:
            return "bg-sky-200/60 dark:bg-sky-800/30";
        case EstatusPostulacion.VISTA:
            return "bg-amber-200/60 dark:bg-amber-800/30";
        case EstatusPostulacion.EN_REVISION:
            return "bg-violet-200/60 dark:bg-violet-800/30";
        case EstatusPostulacion.ACEPTADA:
            return "bg-emerald-200/60 dark:bg-emerald-800/30";
        case EstatusPostulacion.RECHAZADA:
            return "bg-stone-200/70 dark:bg-stone-700/40";
        case EstatusPostulacion.CANCELADA:
            return "bg-rose-200/60 dark:bg-rose-800/30";
        default:
            return "bg-muted";
    }
}

/** Indica si el estatus está en un estado "vivo" (aún sin decisión). */
export function estatusActivo(e: EstatusPostulacion | string): boolean {
    return (
        e === EstatusPostulacion.ENVIADA ||
        e === EstatusPostulacion.VISTA ||
        e === EstatusPostulacion.EN_REVISION
    );
}

/**
 * Filtros consolidados para la vista Mis Postulaciones.
 * 5 grupos (no 6 estatus sueltos) → más simples y agrupados lógicamente.
 */
export type FiltroPostulaciones =
    | "TODAS"
    | "EN_PROCESO"
    | "ACEPTADA"
    | "RECHAZADA"
    | "CANCELADA";

export interface FiltroPostulacionDef {
    id: FiltroPostulaciones;
    nombre: string;
    /** Lista de estatus Postulacion que pertenecen al grupo (vacío = todas). */
    estatus: EstatusPostulacion[];
    /** Tone para el JobyBadge / pill activa. */
    tone: "stone" | "blue" | "emerald" | "rose";
}

export const FILTROS_POSTULACIONES: FiltroPostulacionDef[] = [
    { id: "TODAS", nombre: "Todas", estatus: [], tone: "stone" },
    {
        id: "EN_PROCESO",
        nombre: "En Proceso",
        estatus: [
            EstatusPostulacion.ENVIADA,
            EstatusPostulacion.VISTA,
            EstatusPostulacion.EN_REVISION,
        ],
        tone: "blue",
    },
    { id: "ACEPTADA", nombre: "Seleccionadas", estatus: [EstatusPostulacion.ACEPTADA], tone: "emerald" },
    { id: "RECHAZADA", nombre: "No seleccionadas", estatus: [EstatusPostulacion.RECHAZADA], tone: "stone" },
    { id: "CANCELADA", nombre: "Canceladas", estatus: [EstatusPostulacion.CANCELADA], tone: "rose" },
];

export function esFiltroPostulacionesValido(v: unknown): v is FiltroPostulaciones {
    return (
        typeof v === "string" &&
        FILTROS_POSTULACIONES.some((f) => f.id === v)
    );
}

export function getFiltroPostulacionDef(id: FiltroPostulaciones): FiltroPostulacionDef {
    return FILTROS_POSTULACIONES.find((f) => f.id === id) ?? FILTROS_POSTULACIONES[0];
}
