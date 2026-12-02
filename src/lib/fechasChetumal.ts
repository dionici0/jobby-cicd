/**
 * Fechas en hora de Chetumal (DEC-061, RN-GEN-04): el único módulo de fechas de Joby.
 *
 * Hay dos tipos de valor y cada uno se lee distinto:
 * - **Fecha de calendario** (sin hora): `Vacante.fecha_limite`, inicio y fin de una experiencia o un
 *   proyecto. Se guarda como un instante y se lee con los getters UTC (`fechaGuardadaComoCalendario`);
 *   se muestra desde esa fecha, nunca convertida a Chetumal.
 * - **Instante**: `createdAt`, `expiraAt`, etc. Se muestra en hora de Chetumal (`formatearInstante`).
 *
 * Dentro del módulo, una fecha de calendario es un texto "AAAA-MM-DD"; así se compara y se suma sin
 * depender de la zona horaria del servidor ni del navegador. Sirve en servidor y en cliente.
 */

export const ZONA_HORARIA_CHETUMAL = "America/Cancun";

/** Fecha de calendario "AAAA-MM-DD". */
export type FechaCalendario = string;

/** Lo que llega de Prisma (`Date`), de props serializadas o de JSON (`string`) o de `Date.now()`. */
export type EntradaFecha = Date | string | number;

const MS_POR_DIA = 24 * 60 * 60 * 1000;
const FORMATO_FECHA_CALENDARIO = /^(\d{4})-(\d{2})-(\d{2})$/;

const partesEnChetumal = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_HORARIA_CHETUMAL,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

const OPCIONES_FECHA = {
    /** 3 de noviembre de 2026 */
    larga: { day: "numeric", month: "long", year: "numeric" },
    /** 3 nov 2026 */
    corta: { day: "numeric", month: "short", year: "numeric" },
    /** 3/11/2026 */
    numerica: { day: "numeric", month: "numeric", year: "numeric" },
    /** 3 nov */
    diaMes: { day: "numeric", month: "short" },
    /** 3 de noviembre */
    diaMesLargo: { day: "numeric", month: "long" },
    /** nov 2026 */
    mesAnio: { month: "short", year: "numeric" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

const OPCIONES_SOLO_INSTANTE = {
    /** 14:05 */
    hora: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
    /** 3 nov, 14:05 */
    diaMesHora: { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
    /** 3 nov 2026, 14:05 */
    fechaHora: { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

/** Formatos de una fecha de calendario (y de la parte de fecha de un instante). */
export type FormatoFecha = keyof typeof OPCIONES_FECHA;
/** Formatos de un instante: los de fecha más los que llevan hora. */
export type FormatoInstante = FormatoFecha | keyof typeof OPCIONES_SOLO_INSTANTE;

const OPCIONES_FORMATO: Record<FormatoInstante, Intl.DateTimeFormatOptions> = {
    ...OPCIONES_FECHA,
    ...OPCIONES_SOLO_INSTANTE,
};

const formateadores = new Map<string, Intl.DateTimeFormat>();

function obtenerFormateador(formato: FormatoInstante, zona: string): Intl.DateTimeFormat {
    const clave = `${formato}|${zona}`;
    const existente = formateadores.get(clave);
    if (existente) return existente;
    const nuevo = new Intl.DateTimeFormat("es-MX", { ...OPCIONES_FORMATO[formato], timeZone: zona });
    formateadores.set(clave, nuevo);
    return nuevo;
}

function leerFecha(fecha: FechaCalendario) {
    const coincidencia = FORMATO_FECHA_CALENDARIO.exec(fecha);
    if (!coincidencia) throw new Error(`Fecha de calendario inválida: ${fecha}`);
    const [, anio, mes, dia] = coincidencia;
    return { anio: Number(anio), mes: Number(mes), dia: Number(dia) };
}

function medianocheUTC(fecha: FechaCalendario): number {
    const { anio, mes, dia } = leerFecha(fecha);
    return Date.UTC(anio, mes - 1, dia);
}

function aFechaCalendario(msUTC: number): FechaCalendario {
    return new Date(msUTC).toISOString().slice(0, 10);
}

/** `null` si la entrada no es una fecha válida. */
function aInstante(entrada: EntradaFecha): Date | null {
    const instante = entrada instanceof Date ? entrada : new Date(entrada);
    return Number.isNaN(instante.getTime()) ? null : instante;
}

function relojEnChetumal(instante: Date) {
    const partes = Object.fromEntries(
        partesEnChetumal.formatToParts(instante).map(({ type, value }) => [type, Number(value)]),
    );
    return {
        anio: partes.year, mes: partes.month, dia: partes.day,
        hora: partes.hour, minuto: partes.minute, segundo: partes.second,
    };
}

/** El texto es una fecha "AAAA-MM-DD" que existe (sin rodamiento: "2026-02-30" no lo es). */
export function esFechaCalendario(texto: string): texto is FechaCalendario {
    const coincidencia = FORMATO_FECHA_CALENDARIO.exec(texto);
    if (!coincidencia) return false;
    const [, anio, mes, dia] = coincidencia.map(Number);
    return aFechaCalendario(Date.UTC(anio, mes - 1, dia)) === texto;
}

/** Fecha de Chetumal en la que cae un instante. */
export function fechaEnChetumal(instante: EntradaFecha): FechaCalendario {
    const { anio, mes, dia } = relojEnChetumal(new Date(instante));
    return aFechaCalendario(Date.UTC(anio, mes - 1, dia));
}

/** Fecha de hoy en Chetumal. */
export function hoyEnChetumal(ahora: Date = new Date()): FechaCalendario {
    return fechaEnChetumal(ahora);
}

/** Fecha de mañana en Chetumal: el "como mínimo mañana" de la fecha límite (DEC-061). */
export function mananaEnChetumal(ahora: Date = new Date()): FechaCalendario {
    return sumarDias(hoyEnChetumal(ahora), 1);
}

/** Año en curso en Chetumal. */
export function anioEnChetumal(ahora: Date = new Date()): number {
    return relojEnChetumal(ahora).anio;
}

export function sumarDias(fecha: FechaCalendario, dias: number): FechaCalendario {
    return aFechaCalendario(medianocheUTC(fecha) + dias * MS_POR_DIA);
}

/** Negativo si `a` es anterior a `b`, cero si son la misma fecha, positivo si es posterior. */
export function compararFechas(a: FechaCalendario, b: FechaCalendario): number {
    return medianocheUTC(a) - medianocheUTC(b);
}

/** Días de calendario de `desde` a `hasta` (negativo si `hasta` es anterior). */
export function diasEntre(desde: FechaCalendario, hasta: FechaCalendario): number {
    return Math.round(compararFechas(hasta, desde) / MS_POR_DIA);
}

/** Convención de DEC-061: un plazo de N días se cumple en la fecha de inicio más N días o después. */
export function plazoCumplido(inicio: FechaCalendario, dias: number, hoy: FechaCalendario): boolean {
    return compararFechas(sumarDias(inicio, dias), hoy) <= 0;
}

/** Instante en que empieza (00:00) una fecha en Chetumal. */
export function inicioDelDiaEnChetumal(fecha: FechaCalendario): Date {
    const medianoche = medianocheUTC(fecha);
    const reloj = relojEnChetumal(new Date(medianoche));
    const relojComoUTC = Date.UTC(reloj.anio, reloj.mes - 1, reloj.dia, reloj.hora, reloj.minuto, reloj.segundo);
    const desfase = relojComoUTC - medianoche;
    return new Date(medianoche - desfase);
}

/** Último instante (23:59:59.999) de una fecha en Chetumal. */
export function finDelDiaEnChetumal(fecha: FechaCalendario): Date {
    return new Date(inicioDelDiaEnChetumal(sumarDias(fecha, 1)).getTime() - 1);
}

/**
 * Fecha de calendario de una fecha guardada (`Vacante.fecha_limite`, inicio y fin de experiencias y
 * proyectos). Se guarda a las 00:00:00.000Z (`instanteDeFechaGuardada`); las filas anteriores a KAN-27
 * pueden tener 05:00Z (equipo en Chetumal) o 06:00Z (Ciudad de México), y las de `perfil/*` 12:00Z. Todas
 * caen en la misma fecha UTC, así que se lee la parte de fecha en UTC.
 */
export function fechaGuardadaComoCalendario(instante: EntradaFecha): FechaCalendario {
    return aFechaCalendario(new Date(instante).getTime());
}

/**
 * Cómo se guarda una fecha de calendario: las 00:00:00.000Z de esa fecha. También sirve de corte en
 * consultas: `fecha_limite < instanteDeFechaGuardada(f)` equivale a "antes de la fecha f".
 */
export function instanteDeFechaGuardada(fecha: FechaCalendario): Date {
    return new Date(medianocheUTC(fecha));
}

/**
 * RN-VAC-04: una fecha límite recibe postulaciones hasta las 23:59:59.999 de su fecha, hora de
 * Chetumal. Sin fecha límite, siempre está vigente.
 */
export function fechaLimiteVigente(fechaLimite: EntradaFecha | null | undefined, ahora: Date = new Date()): boolean {
    if (fechaLimite == null) return true;
    const cierre = finDelDiaEnChetumal(fechaGuardadaComoCalendario(fechaLimite));
    return ahora.getTime() <= cierre.getTime();
}

/** Corte de RN-VAC-04 para consultas: `fecha_limite >= corte` equivale a `fechaLimiteVigente`. */
export function corteFechaLimiteVigente(ahora: Date = new Date()): Date {
    return instanteDeFechaGuardada(hoyEnChetumal(ahora));
}

/** Formatea una fecha de calendario "AAAA-MM-DD" sin correrla de día ("3 de noviembre de 2026"). */
export function formatearFechaCalendario(fecha: FechaCalendario, formato: FormatoFecha = "larga"): string {
    return obtenerFormateador(formato, "UTC").format(new Date(medianocheUTC(fecha)));
}

/** Formatea una fecha de calendario guardada (fecha límite, inicio y fin). `""` si no es válida. */
export function formatearFechaGuardada(fecha: EntradaFecha, formato: FormatoFecha = "larga"): string {
    const instante = aInstante(fecha);
    if (!instante) return "";
    return formatearFechaCalendario(fechaGuardadaComoCalendario(instante), formato);
}

/** Formatea un instante en hora de Chetumal. `""` si no es válido. */
export function formatearInstante(instante: EntradaFecha, formato: FormatoInstante = "larga"): string {
    const valor = aInstante(instante);
    if (!valor) return "";
    return obtenerFormateador(formato, ZONA_HORARIA_CHETUMAL).format(valor);
}
