import type { Prisma } from "@prisma/client";
import { huella } from "@/lib/auth/claves";
import { reservarEnVentana, type ReglaIntentos, type ReservaVentana } from "@/lib/auth/limiteIntentos";
import { hoyEnChetumal, type FechaCalendario } from "@/lib/fechasChetumal";

// DEC-066 (PM, 2026-11-23, KAN-44): el formulario del Centro de ayuda es público y cada consulta manda un correo a cada
// admin. Los contadores viven en `ContadorIntentos`, como los del login (KAN-52), y la tarea diaria borra los vencidos.

const MINUTO_MS = 60_000;
const HORA_MS = 60 * MINUTO_MS;

/** 3 consultas por correo en 24 horas. */
export const LIMITE_POR_CORREO: ReglaIntentos = { intentos: 3, ventanaMs: 24 * HORA_MS, bloqueoMs: 0 };
/** 10 por conexión por hora: más holgado porque en la red de la UT muchos alumnos salen por la misma IP. */
export const LIMITE_POR_CONEXION: ReglaIntentos = { intentos: 10, ventanaMs: HORA_MS, bloqueoMs: 0 };
/** Las primeras 20 consultas del día (de Chetumal) mandan correo; las demás, solo bandeja y campana. */
export const CORREOS_DE_CONSULTAS_AL_DIA = 20;
// La clave cambia cada día; la ventana solo tiene que durar más que el día
const VENTANA_DEL_DIA: ReglaIntentos = { intentos: CORREOS_DE_CONSULTAS_AL_DIA, ventanaMs: 25 * HORA_MS, bloqueoMs: 0 };

const PREFIJO = "soporte:";

/** Ni el correo ni la IP quedan en claro en el contador: solo su HMAC. */
export function claveCorreoConsulta(correo: string): string {
    return `${PREFIJO}correo:${huella("limite-envios:soporte", `correo:${correo.trim().toLowerCase()}`)}`;
}

export function claveConexionConsulta(ip: string): string {
    return `${PREFIJO}conexion:${huella("limite-envios:soporte", `conexion:${ip}`)}`;
}

export function claveCorreosDelDia(hoy: FechaCalendario): string {
    return `${PREFIJO}correos-del-dia:${hoy}`;
}

export type LimiteConsulta = { limite: "correo" | "conexion"; esperaMs: number };

function esperaDe(reserva: ReservaVentana, regla: ReglaIntentos, ahora: Date): number {
    return Math.max(0, reserva.ventanaInicio.getTime() + regla.ventanaMs - ahora.getTime());
}

type ClienteSql = Pick<Prisma.TransactionClient, "$queryRaw">;

/**
 * Cuenta la consulta en los dos contadores con el cliente de la transacción que la guarda: aunque lleguen muchas a la
 * vez, nunca se guardan más de 3 por correo ni 10 por conexión en cada ventana. Si alguno pasó su límite, devuelve el
 * que obliga a esperar más y quien llama deshace la transacción: así un envío rechazado o un error al guardar no gasta
 * ningún contador, y el límite cuenta consultas guardadas (revisión de KAN-44). Siempre en el mismo orden, correo y
 * luego conexión, para que dos transacciones no se esperen una a la otra.
 */
export async function reservarConsulta(tx: ClienteSql, correo: string, ip: string, ahora = new Date()): Promise<LimiteConsulta | null> {
    const porCorreo = await reservarEnVentana(tx, claveCorreoConsulta(correo), null, LIMITE_POR_CORREO, ahora);
    const porConexion = await reservarEnVentana(tx, claveConexionConsulta(ip), null, LIMITE_POR_CONEXION, ahora);
    const excedidos: LimiteConsulta[] = [];
    if (porCorreo.intentos > LIMITE_POR_CORREO.intentos) {
        excedidos.push({ limite: "correo", esperaMs: esperaDe(porCorreo, LIMITE_POR_CORREO, ahora) });
    }
    if (porConexion.intentos > LIMITE_POR_CONEXION.intentos) {
        excedidos.push({ limite: "conexion", esperaMs: esperaDe(porConexion, LIMITE_POR_CONEXION, ahora) });
    }
    if (excedidos.length === 0) return null;
    return excedidos.reduce((mayor, actual) => (actual.esperaMs > mayor.esperaMs ? actual : mayor));
}

/**
 * Reserva un lugar del tope diario de correos con el cliente de la transacción que guarda la consulta: si la
 * transacción falla, el lugar no se gasta. `true` si esta consulta todavía manda correo.
 */
export async function reservarCorreoDelDia(tx: ClienteSql, ahora = new Date()): Promise<boolean> {
    const reserva = await reservarEnVentana(tx, claveCorreosDelDia(hoyEnChetumal(ahora)), null, VENTANA_DEL_DIA, ahora);
    return reserva.intentos <= CORREOS_DE_CONSULTAS_AL_DIA;
}

/** «45 minutos», «1 hora», «3 horas». Redondea hacia arriba: nunca promete menos de lo que falta. */
export function textoEspera(esperaMs: number): string {
    const minutos = Math.max(1, Math.ceil(esperaMs / MINUTO_MS));
    if (minutos < 60) return `${minutos} ${minutos === 1 ? "minuto" : "minutos"}`;
    const horas = Math.ceil(minutos / 60);
    return `${horas} ${horas === 1 ? "hora" : "horas"}`;
}

// Textos provisionales (KAN-44)
export function mensajeLimiteConsulta({ limite, esperaMs }: LimiteConsulta): string {
    const espera = textoEspera(esperaMs);
    if (limite === "correo") {
        return `Ya recibimos ${LIMITE_POR_CORREO.intentos} consultas de este correo. Podrás enviar otra en ${espera}.`;
    }
    return `Se enviaron muchas consultas desde esta conexión. Podrás enviar otra en ${espera}.`;
}
