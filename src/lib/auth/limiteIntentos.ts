import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { huella } from "./claves";

// RN-CTA-18 (DEC-007): límite de intentos fallidos del login, en dos niveles. Los contadores viven en la
// base (`ContadorIntentos`), no en la memoria del servidor, para que valgan en todas las instancias
// (HZ-45). Nunca se bloquea una conexión completa: el nivel 1 es siempre cuenta + conexión.

const MINUTO_MS = 60_000;

export type ReglaIntentos = { intentos: number; ventanaMs: number; bloqueoMs: number };

/** Nivel 1: misma cuenta desde la misma conexión. 10 fallos en 15 minutos → 15 minutos de espera. */
export const NIVEL_CONEXION: ReglaIntentos = { intentos: 10, ventanaMs: 15 * MINUTO_MS, bloqueoMs: 15 * MINUTO_MS };
/** Nivel 2: misma cuenta desde cualquier conexión. 30 fallos en 1 hora → 1 hora de bloqueo y correo. */
export const NIVEL_CUENTA: ReglaIntentos = { intentos: 30, ventanaMs: 60 * MINUTO_MS, bloqueoMs: 60 * MINUTO_MS };

export type BloqueoLogin = { nivel: "conexion" | "cuenta"; hasta: Date };

const PREFIJO_LOGIN = "login:";

// Se cuenta por el correo escrito, exista o no: así el bloqueo tampoco revela qué cuentas existen.
export function claveCuenta(correo: string): string {
    return `${PREFIJO_LOGIN}cuenta:${correo}`;
}

/** La IP no se guarda en claro: solo su HMAC (`claves.ts`). */
export function claveConexion(correo: string, ip: string): string {
    return `${PREFIJO_LOGIN}conexion:${correo}:${huella("limite-intentos:conexion", ip)}`;
}

/** El bloqueo vigente de esa cuenta desde esa conexión, o `null`. El de la cuenta manda: es el más largo. */
export async function consultarBloqueoLogin(correo: string, ip: string, ahora = new Date()): Promise<BloqueoLogin | null> {
    const cuenta = claveCuenta(correo);
    const conexion = claveConexion(correo, ip);
    const filas = await prisma.contadorIntentos.findMany({
        where: { clave: { in: [cuenta, conexion] }, bloqueadoHasta: { gt: ahora } },
        select: { clave: true, bloqueadoHasta: true },
    });
    const deCuenta = filas.find((fila) => fila.clave === cuenta)?.bloqueadoHasta;
    if (deCuenta) return { nivel: "cuenta", hasta: deCuenta };
    const deConexion = filas.find((fila) => fila.clave === conexion)?.bloqueadoHasta;
    return deConexion ? { nivel: "conexion", hasta: deConexion } : null;
}

/**
 * Fecha para SQL directo. Prisma guarda las fechas en UTC en columnas sin zona horaria; un `Date` pasado
 * tal cual a `$queryRaw` lo convertiría con la zona de la sesión de PostgreSQL. El texto ISO con
 * `::timestamp` queda en UTC sin depender de esa zona.
 */
function utc(fecha: Date): string {
    return fecha.toISOString();
}

/** Lo que lleva una ventana después de reservar: los intentos, contando el actual, y cuándo empezó. */
export type ReservaVentana = { intentos: number; ventanaInicio: Date };

/** El cliente de Prisma o el de una transacción: los dos pueden correr SQL directo. */
type ClienteSql = Pick<Prisma.TransactionClient, "$queryRaw">;

/**
 * Suma un intento en una sola sentencia y devuelve cuántos lleva la ventana y cuándo empezó, así los intentos en
 * paralelo no se pierden. La ventana empieza en el primer intento y, cuando pasa, el contador vuelve a 1. Acepta el
 * cliente de una transacción: si la transacción falla, el intento no se cuenta (tope diario del Centro de ayuda,
 * KAN-44).
 */
export async function reservarEnVentana(
    cliente: ClienteSql, clave: string, correo: string | null, regla: ReglaIntentos, ahora = new Date(),
): Promise<ReservaVentana> {
    const inicioVentana = utc(new Date(ahora.getTime() - regla.ventanaMs));
    const vence = utc(new Date(ahora.getTime() + regla.ventanaMs + regla.bloqueoMs));
    const filas = await cliente.$queryRaw<{ intentos: number; ventanaInicio: Date }[]>`
        INSERT INTO "ContadorIntentos" ("clave", "correo", "intentos", "ventanaInicio", "vence")
        VALUES (${clave}, ${correo}, 1, ${utc(ahora)}::timestamp, ${vence}::timestamp)
        ON CONFLICT ("clave") DO UPDATE SET
            "intentos" = CASE WHEN "ContadorIntentos"."ventanaInicio" > ${inicioVentana}::timestamp
                THEN "ContadorIntentos"."intentos" + 1 ELSE 1 END,
            "ventanaInicio" = CASE WHEN "ContadorIntentos"."ventanaInicio" > ${inicioVentana}::timestamp
                THEN "ContadorIntentos"."ventanaInicio" ELSE ${utc(ahora)}::timestamp END,
            "vence" = ${vence}::timestamp
        RETURNING "intentos", "ventanaInicio"`;
    return { intentos: filas[0]?.intentos ?? 0, ventanaInicio: filas[0]?.ventanaInicio ?? ahora };
}

/** `reservarEnVentana` con el cliente global, cuando solo importan los intentos (login, cambio de correo). */
export async function reservarIntento(clave: string, correo: string | null, regla: ReglaIntentos, ahora = new Date()): Promise<number> {
    return (await reservarEnVentana(prisma, clave, correo, regla, ahora)).intentos;
}

/** Pone el bloqueo si no hay uno vigente. Devuelve `true` solo a la petición que lo puso. */
export async function ponerBloqueo(clave: string, regla: ReglaIntentos, ahora = new Date()): Promise<boolean> {
    const hasta = utc(new Date(ahora.getTime() + regla.bloqueoMs));
    const puestos = await prisma.$executeRaw`
        UPDATE "ContadorIntentos" SET "bloqueadoHasta" = ${hasta}::timestamp
        WHERE "clave" = ${clave} AND ("bloqueadoHasta" IS NULL OR "bloqueadoHasta" <= ${utc(ahora)}::timestamp)`;
    return puestos === 1;
}

/** Intentos que lleva la ventana de cada nivel, contando el actual. */
export type ReservaLogin = { conexion: number; cuenta: number };

/**
 * RN-CTA-18: el intento se cuenta en los dos niveles **antes** de comparar la contraseña. Así, aunque
 * lleguen muchas peticiones a la vez, nunca se comparan más de 10 por conexión ni 30 por cuenta en cada
 * ventana (igual que el código de verificación, RN-CTA-04).
 */
export async function reservarIntentoLogin(correo: string, ip: string, ahora = new Date()): Promise<ReservaLogin> {
    const [conexion, cuenta] = await Promise.all([
        reservarIntento(claveConexion(correo, ip), correo, NIVEL_CONEXION, ahora),
        reservarIntento(claveCuenta(correo), correo, NIVEL_CUENTA, ahora),
    ]);
    return { conexion, cuenta };
}

/** El nivel que este intento ya rebasó, si alguno: se responde bloqueo sin comparar la contraseña. */
export function nivelExcedido(reserva: ReservaLogin): BloqueoLogin["nivel"] | null {
    if (reserva.cuenta > NIVEL_CUENTA.intentos) return "cuenta";
    if (reserva.conexion > NIVEL_CONEXION.intentos) return "conexion";
    return null;
}

export function reglaDe(nivel: BloqueoLogin["nivel"]): ReglaIntentos {
    return nivel === "cuenta" ? NIVEL_CUENTA : NIVEL_CONEXION;
}

/**
 * Tras un fallo (o un intento que rebasó el límite), bloquea los niveles que llegaron a su límite.
 * `cuentaRecienBloqueada` indica cuándo avisar al dueño: una sola vez por bloqueo.
 */
export async function registrarFalloLogin(correo: string, ip: string, reserva: ReservaLogin, ahora = new Date()) {
    const [, cuentaRecienBloqueada] = await Promise.all([
        reserva.conexion >= NIVEL_CONEXION.intentos ? ponerBloqueo(claveConexion(correo, ip), NIVEL_CONEXION, ahora) : false,
        reserva.cuenta >= NIVEL_CUENTA.intentos ? ponerBloqueo(claveCuenta(correo), NIVEL_CUENTA, ahora) : false,
    ]);
    return { cuentaRecienBloqueada };
}

/**
 * Un login correcto borra el contador de su conexión y le devuelve a la cuenta el intento que reservó.
 * Los demás fallos de la cuenta vencen solos, así que quien prueba desde muchas redes no gana intentos
 * cuando el dueño entra.
 */
export async function devolverIntentoLogin(correo: string, ip: string): Promise<void> {
    await Promise.all([
        prisma.contadorIntentos.deleteMany({ where: { clave: claveConexion(correo, ip) } }),
        prisma.$executeRaw`
            UPDATE "ContadorIntentos" SET "intentos" = GREATEST("intentos" - 1, 0) WHERE "clave" = ${claveCuenta(correo)}`,
    ]);
}

/**
 * Restablecer la contraseña quita los bloqueos de la cuenta en los dos niveles (RN-CTA-18). Devuelve la
 * operación sin ejecutarla, para que vaya en la misma transacción que el cambio de contraseña.
 */
export function quitarBloqueosLogin(correo: string) {
    return prisma.contadorIntentos.deleteMany({ where: { correo, clave: { startsWith: PREFIJO_LOGIN } } });
}

/** Tarea diaria: borra los contadores cuya ventana y bloqueo ya pasaron. */
export async function borrarContadoresVencidos(ahora = new Date()): Promise<number> {
    const { count } = await prisma.contadorIntentos.deleteMany({ where: { vence: { lt: ahora } } });
    return count;
}

// Textos provisionales, por confirmar con el PM (KAN-52). No dicen si la cuenta existe.
export function mensajeBloqueo(bloqueo: BloqueoLogin, ahora = new Date()): string {
    const minutos = Math.max(1, Math.ceil((bloqueo.hasta.getTime() - ahora.getTime()) / MINUTO_MS));
    const espera = `${minutos} ${minutos === 1 ? "minuto" : "minutos"}`;
    if (bloqueo.nivel === "cuenta") {
        return `Esta cuenta está bloqueada por demasiados intentos fallidos. Vuelve a intentarlo en ${espera} o restablece tu contraseña para entrar.`;
    }
    return `Demasiados intentos fallidos. Espera ${espera} para volver a intentarlo.`;
}
