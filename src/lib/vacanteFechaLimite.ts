import {
    compararFechas, esFechaCalendario, formatearFechaCalendario, hoyEnChetumal, instanteDeFechaGuardada,
    mananaEnChetumal, sumarDias, type FechaCalendario,
} from "@/lib/fechasChetumal"

/** RN-VAC-11 (DEC-032): la fecha límite va como máximo a 90 días del día en que se elige. */
export const DIAS_MAXIMOS_FECHA_LIMITE = 90

/** Texto provisional (KAN-40): lo usan el formulario, «Extender convocatoria» y el servidor. */
export const MENSAJE_FECHA_CIERRE_FUERA_DE_RANGO = "La fecha de cierre debe estar entre mañana y 90 días"

/** Fecha mínima de cierre de una vacante: mañana en Chetumal, "AAAA-MM-DD" (DEC-061). */
export function getMinimaFechaCierreVacanteString(ahora: Date = new Date()): FechaCalendario {
    return mananaEnChetumal(ahora)
}

/** Fecha máxima de cierre de una vacante: hoy más 90 días en Chetumal (RN-VAC-11). */
export function getMaximaFechaCierreVacanteString(ahora: Date = new Date()): FechaCalendario {
    return sumarDias(hoyEnChetumal(ahora), DIAS_MAXIMOS_FECHA_LIMITE)
}

/**
 * RN-VAC-11: la fecha elegida debe ser real y estar entre mañana y hoy más 90 días, en Chetumal. Vale igual al
 * crear, al editar (también para acortarla, PM 2026-11-09) y al extender.
 */
export function esFechaCierreVacanteValida(fecha: string, ahora: Date = new Date()): boolean {
    if (!fecha || !esFechaCalendario(fecha)) return false
    return compararFechas(fecha, getMinimaFechaCierreVacanteString(ahora)) >= 0 &&
        compararFechas(fecha, getMaximaFechaCierreVacanteString(ahora)) <= 0
}

/** Ayuda junto al calendario (texto provisional, KAN-40): «De mañana a 90 días (hasta el 7 de febrero).» */
export function textoRangoFechaCierre(ahora: Date = new Date()): string {
    const maxima = formatearFechaCalendario(getMaximaFechaCierreVacanteString(ahora), "diaMesLargo")
    return `De mañana a ${DIAS_MAXIMOS_FECHA_LIMITE} días (hasta el ${maxima}).`
}

/** Cómo se guarda la fecha límite: las 00:00:00.000Z de la fecha elegida (se lee en UTC). */
export function fechaLimiteParaGuardar(fecha: FechaCalendario): Date {
    return instanteDeFechaGuardada(fecha)
}

/**
 * Aviso de la hora oficial junto a la fecha límite (RN-VAC-04, precisión de 2026-11-03):
 * "Recibe postulaciones hasta el 10 de noviembre, 23:59 (hora de Chetumal)".
 */
export function textoCierrePostulaciones(fecha: FechaCalendario): string {
    return `Recibe postulaciones hasta el ${formatearFechaCalendario(fecha, "diaMesLargo")}, 23:59 (hora de Chetumal)`
}

/** Para cuando aún no hay una fecha válida elegida en el formulario. */
export const TEXTO_CIERRE_POSTULACIONES_SIN_FECHA =
    "Recibe postulaciones hasta las 23:59 de esa fecha (hora de Chetumal)"
