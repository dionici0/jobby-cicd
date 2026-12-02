/**
 * Teléfono de contacto del estudiante (RN-POS-15, DEC-037). Es opcional y la empresa lo ve solo cuando lo
 * selecciona. El formato es abierto porque hay alumnos de Belice, no solo de México (PM, 2026-11-09):
 * un `+` opcional al inicio y de 7 a 15 dígitos, con espacios, guiones, puntos o paréntesis.
 * Sirve en el servidor y en el cliente.
 */

export const LONGITUD_MAXIMA_TELEFONO = 25;
const MIN_DIGITOS = 7;
const MAX_DIGITOS = 15;
const FORMATO_TELEFONO = /^\+?[\d\s().-]+$/;

/** Textos provisionales (KAN-41). */
export const MENSAJE_TELEFONO_INVALIDO =
    "Escribe un teléfono válido: de 7 a 15 dígitos; puedes empezar con + y usar espacios, guiones o paréntesis.";
export const EJEMPLO_TELEFONO = "Ej: 983 123 4567 o +501 612 3456";

/** Quita espacios a los lados y deja uno solo entre partes. Vacío o lo que no es texto es `null`. */
export function normalizarTelefono(texto: unknown): string | null {
    if (typeof texto !== "string") return null;
    const limpio = texto.trim().replace(/\s+/g, " ");
    return limpio === "" ? null : limpio;
}

/** Un teléfono ya normalizado tiene un formato aceptable. */
export function esTelefonoValido(telefono: string): boolean {
    if (telefono.length > LONGITUD_MAXIMA_TELEFONO || !FORMATO_TELEFONO.test(telefono)) return false;
    const digitos = telefono.replace(/\D/g, "").length;
    return digitos >= MIN_DIGITOS && digitos <= MAX_DIGITOS;
}

/** Valida y normaliza lo que escribió el estudiante: `null` si lo dejó vacío. */
export function validarTelefono(texto: unknown): { ok: true; telefono: string | null } | { ok: false; mensaje: string } {
    // Lo que no es texto (un número, un objeto) se rechaza; no se toma como «vacío»
    if (texto !== undefined && texto !== null && typeof texto !== "string") return { ok: false, mensaje: MENSAJE_TELEFONO_INVALIDO };
    const telefono = normalizarTelefono(texto);
    if (telefono === null) return { ok: true, telefono: null };
    return esTelefonoValido(telefono) ? { ok: true, telefono } : { ok: false, mensaje: MENSAJE_TELEFONO_INVALIDO };
}
