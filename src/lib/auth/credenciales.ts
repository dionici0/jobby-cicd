import bcrypt from "bcryptjs";
import { after } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import { urlDeLaApp } from "@/lib/urlApp";
import {
    consultarBloqueoLogin, devolverIntentoLogin, mensajeBloqueo, nivelExcedido, reglaDe, registrarFalloLogin,
    reservarIntentoLogin, type ReservaLogin,
} from "./limiteIntentos";

// RN-CTA-18 y DEC-075: toda revisión de contraseña sin sesión pasa por aquí. Son el login de la web y de
// la app, "Reactivar cuenta" y el registro con un correo que ya existe. Cambiar la contraseña y darse de
// baja piden sesión y todavía no pasan por aquí (HZ-98).

export const CREDENCIALES_INCORRECTAS = "Credenciales incorrectas.";

// Hash bcrypt de relleno, con el mismo costo que los reales: con un correo que no existe también se
// compara una contraseña, así que la respuesta tarda lo mismo y no revela qué correos existen.
const HASH_DE_RELLENO = "$2b$10$XIH0B.mM8XRxGejZFrEStOeJcITlh6RJfNluiO.Yu.wQM0XclltUO";

export type UsuarioConPerfiles = Prisma.UserGetPayload<{ include: { estudiante: true; empresa: true } }>;

export type ResultadoCredenciales =
    | { ok: true; usuario: UsuarioConPerfiles }
    | { ok: false; motivo: "credenciales" | "bloqueo"; error: string };

/**
 * Revisa el correo (ya normalizado) y la contraseña con el límite de intentos.
 * - Mientras hay un bloqueo, ni la contraseña correcta entra.
 * - El intento se cuenta antes de comparar. Si rebasa el límite, se responde bloqueo sin comparar, así
 *   que ni con peticiones en paralelo se prueban más contraseñas de las permitidas.
 * - Un correo inexistente y una contraseña incorrecta dan el mismo mensaje y cuentan igual.
 * - Un acierto borra el contador de su conexión y devuelve su intento a la cuenta.
 * - Cuando se bloquea la cuenta se avisa al dueño por correo, una sola vez y después de responder, así
 *   que el tiempo de respuesta no revela si la cuenta existe.
 */
export async function comprobarCredenciales(correo: string, password: string, ip: string): Promise<ResultadoCredenciales> {
    const ahora = new Date();
    const bloqueo = await consultarBloqueoLogin(correo, ip, ahora);
    if (bloqueo) return { ok: false, motivo: "bloqueo", error: mensajeBloqueo(bloqueo, ahora) };

    const reserva = await reservarIntentoLogin(correo, ip, ahora);
    const usuario = await prisma.user.findUnique({
        where: { correo },
        include: { estudiante: true, empresa: true },
    });

    const excedido = nivelExcedido(reserva);
    if (excedido) {
        await anotarFallo(correo, ip, reserva, ahora, usuario?.correo);
        const hasta = new Date(ahora.getTime() + reglaDe(excedido).bloqueoMs);
        return { ok: false, motivo: "bloqueo", error: mensajeBloqueo({ nivel: excedido, hasta }, ahora) };
    }

    const coincide = await bcrypt.compare(password, usuario?.password_hash ?? HASH_DE_RELLENO);
    if (usuario && coincide) {
        await devolverIntentoLogin(correo, ip);
        return { ok: true, usuario };
    }

    await anotarFallo(correo, ip, reserva, ahora, usuario?.correo);
    return { ok: false, motivo: "credenciales", error: CREDENCIALES_INCORRECTAS };
}

async function anotarFallo(correo: string, ip: string, reserva: ReservaLogin, ahora: Date, correoDelDueno?: string) {
    const { cuentaRecienBloqueada } = await registrarFalloLogin(correo, ip, reserva, ahora);
    if (cuentaRecienBloqueada && correoDelDueno) after(() => avisarBloqueoAlDueno(correoDelDueno));
}

// Texto provisional, por confirmar con el PM (KAN-52).
async function avisarBloqueoAlDueno(correo: string): Promise<void> {
    console.warn(`[login] Cuenta bloqueada 1 hora por intentos fallidos: ${correo.replace(/^(.).*@/, "$1***@")}`);
    try {
        const envio = await sendEmail({
            to: correo,
            subject: "Intentos de inicio de sesión en tu cuenta - Joby",
            title: "Bloqueamos el acceso a tu cuenta por 1 hora",
            message:
                "Alguien intentó entrar a tu cuenta de Joby muchas veces con una contraseña incorrecta, así que " +
                "bloqueamos el acceso por 1 hora.\n\nSi no fuiste tú, cambia tu contraseña. Si fuiste tú, espera " +
                "una hora o restablece tu contraseña para entrar ahora.",
            buttonText: "Cambiar mi contraseña",
            buttonUrl: `${urlDeLaApp()}/recuperar-contrasena`,
            type: "WARNING",
        });
        if (!envio.success) console.error("[login] No se pudo avisar del bloqueo:", envio.error);
    } catch (error) {
        console.error("[login] No se pudo avisar del bloqueo:", error);
    }
}
