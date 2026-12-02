import { randomInt } from "node:crypto";
import { Prisma, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import { urlDeLaApp } from "@/lib/urlApp";
import { LOGIN_PARA_VERIFICAR, codigoVencido, describirEspera } from "./registroPendiente";

// Código de verificación del correo (RN-CTA-04, DEC-007): 6 dígitos, vence a los 15 minutos y deja de
// servir al quinto intento fallido. Un código nuevo vuelve a dar 5 intentos; para pedirlo se respeta la
// espera de reenvío. El login ya no reinicia nada de esto (HZ-06).

export const MINUTOS_CODIGO = 15;
export const MAX_INTENTOS_CODIGO = 5;

/** Espera escalonada entre reenvíos: 1 min → 5 min → 15 min → 1 h. */
const ESPERAS_REENVIO_MS = [1, 5, 15, 60].map((minutos) => minutos * 60_000);
/**
 * DEC-078: después del cuarto reenvío hay que esperar 24 horas. Pasado ese tiempo la escalera vuelve a
 * empezar desde 1 minuto. Son como mucho 25 intentos de código al día (5 códigos × 5 intentos).
 */
export const HORAS_REINICIO_REENVIOS = 24;
const ESPERA_REINICIO_MS = HORAS_REINICIO_REENVIOS * 60 * 60_000;

export const CODIGO_AGOTADO = "El código dejó de servir después de 5 intentos. Pide uno nuevo.";
/** HZ-96 (KAN-29, PM 2026-11-23): el código del registro no salió, así que no se creó la cuenta. */
export const NO_SE_ENVIO_CODIGO = "No pudimos enviar el código a tu correo. Revisa que esté bien escrito e inténtalo de nuevo.";
export const CODIGO_VENCIDO = "El código ha expirado. Solicita uno nuevo.";

/**
 * Línea que llevan todos los correos con el código (DEC-079): el botón ya no basta para verificar, así
 * que quien no se registró puede ignorarlo sin riesgo.
 */
export const SI_NO_FUISTE_TU = "Si no fuiste tú, ignora este correo. Sin este código nadie puede activar la cuenta.";

/** Ya se hicieron los 4 reenvíos de la escalera: el siguiente espera 24 horas (DEC-078). */
export function reenviosAgotados(intentosReenvio: number): boolean {
    return intentosReenvio >= ESPERAS_REENVIO_MS.length;
}

/** Espera antes del siguiente reenvío, según los reenvíos ya hechos. */
export function esperaDeReenvioMs(intentosReenvio: number): number {
    return ESPERAS_REENVIO_MS[intentosReenvio] ?? ESPERA_REINICIO_MS;
}

/** Segundos que faltan para poder pedir otro código; 0 si ya se puede. */
export function segundosParaReenviar(
    usuario: Pick<User, "intentos_reenvio" | "ultimo_reenvio_at">,
    ahora = new Date(),
): number {
    if (!usuario.ultimo_reenvio_at) return 0;
    const faltanMs = esperaDeReenvioMs(usuario.intentos_reenvio) - (ahora.getTime() - usuario.ultimo_reenvio_at.getTime());
    return faltanMs > 0 ? Math.ceil(faltanMs / 1000) : 0;
}

/**
 * Botón de los correos con el código (DEC-079, HZ-97). Lleva a iniciar sesión, no a la pantalla del
 * código: para verificar hay que tener la contraseña y el correo a la vez. En el navegador donde se
 * registró, el middleware lo manda directo a la pantalla del código.
 */
export function enlaceVerificacion(usuario: Pick<User, "rol">): string {
    const consulta = usuario.rol === "EMPRESA" ? "/login?tipo=empresa&aviso=verificar" : LOGIN_PARA_VERIFICAR;
    return `${urlDeLaApp()}${consulta}`;
}

/** Datos de un código recién generado, para el registro y para cada reenvío. */
export function nuevoCodigo(ahora = new Date()) {
    return {
        otpCode: randomInt(100_000, 1_000_000).toString(),
        otpExpiresAt: new Date(ahora.getTime() + MINUTOS_CODIGO * 60_000),
        intentos_otp_fallidos: 0,
    };
}

/** El código sigue vigente y le quedan intentos. Solo decide si hace falta reenviar. */
export function codigoUtilizable(
    usuario: Pick<User, "otpCode" | "otpExpiresAt" | "intentos_otp_fallidos">,
    ahora = new Date(),
): boolean {
    return Boolean(usuario.otpCode) && !codigoVencido(usuario.otpExpiresAt, ahora) &&
        usuario.intentos_otp_fallidos < MAX_INTENTOS_CODIGO;
}

/** Lo que va debajo del código en cada correo de verificación (DEC-079). */
export function notaDelCodigo(): string {
    return `Este código expira automáticamente en ${MINUTOS_CODIGO} minutos.\n\n${SI_NO_FUISTE_TU}`;
}

export type ResultadoReenvio =
    | { ok: true }
    | { ok: false; error: string; tiempo_restante?: number; bloqueado?: boolean; yaEnviado?: boolean };

/**
 * Genera y envía un código nuevo al dueño del registro, con la espera escalonada. La actualización solo
 * pasa si nadie reenvió mientras tanto (doble clic, otra pestaña), así la espera vale también en paralelo.
 */
export async function reenviarCodigo(usuario: User): Promise<ResultadoReenvio> {
    const ahora = new Date();
    const segundos = segundosParaReenviar(usuario, ahora);
    const agotados = reenviosAgotados(usuario.intentos_reenvio);
    if (segundos > 0 && agotados) {
        // Texto provisional, por confirmar con el PM (fila 27 de "Detalles por definir")
        return {
            ok: false, bloqueado: true, tiempo_restante: segundos,
            error: `Ya pediste varios códigos seguidos. Podrás pedir otro en ${describirEspera(segundos)}.`,
        };
    }
    if (segundos > 0) {
        return { ok: false, tiempo_restante: segundos, error: `Debes esperar ${describirEspera(segundos)} antes de solicitar otro código.` };
    }

    const codigo = nuevoCodigo(ahora);
    const { count } = await prisma.user.updateMany({
        where: {
            id: usuario.id,
            estadoCuenta: "PENDIENTE",
            intentos_reenvio: usuario.intentos_reenvio,
            ultimo_reenvio_at: usuario.ultimo_reenvio_at,
        },
        // DEC-078: pasadas las 24 horas, este código abre una escalera nueva que empieza en 1 minuto
        data: { ...codigo, ultimo_reenvio_at: ahora, intentos_reenvio: agotados ? 0 : { increment: 1 } },
    });
    if (count !== 1) return { ok: false, yaEnviado: true, error: "Ya te enviamos un código nuevo. Revisa tu correo." };

    const envio = await sendEmail({
        to: usuario.correo,
        subject: "Tu nuevo código de verificación - Joby",
        title: "Verifica tu identidad",
        message: "Detectamos un intento de registro o acceso a tu cuenta. Para continuar de forma segura, por favor ingresa este código de 6 dígitos:",
        codigo: codigo.otpCode,
        nota: notaDelCodigo(),
        buttonText: "Ir a verificar mi cuenta",
        buttonUrl: enlaceVerificacion(usuario),
        type: "SUCCESS",
    });
    if (!envio.success) {
        console.error("No se pudo enviar el código de verificación:", envio.error);
        return { ok: false, error: "No se pudo enviar el correo. Intenta de nuevo en unos minutos." };
    }
    return { ok: true };
}

export type ResultadoCodigo =
    | { ok: true }
    | { ok: false; error: string; agotado?: boolean; vencido?: boolean; incorrecto?: boolean };

/**
 * Revisa un código y, si es correcto, verifica la cuenta. Cada intento se cuenta antes de comparar.
 * PostgreSQL vuelve a evaluar la condición al tomar el candado de la fila, así que ni con intentos en
 * paralelo pasan más de 5.
 */
export async function comprobarCodigo(usuario: Pick<User, "id" | "otpCode" | "otpExpiresAt">, codigo: string): Promise<ResultadoCodigo> {
    const ahora = new Date();
    if (!usuario.otpCode || codigoVencido(usuario.otpExpiresAt, ahora)) return { ok: false, vencido: true, error: CODIGO_VENCIDO };

    let actual: Pick<User, "otpCode" | "otpExpiresAt" | "intentos_otp_fallidos">;
    try {
        actual = await prisma.user.update({
            where: { id: usuario.id, estadoCuenta: "PENDIENTE", intentos_otp_fallidos: { lt: MAX_INTENTOS_CODIGO } },
            data: { intentos_otp_fallidos: { increment: 1 } },
            select: { otpCode: true, otpExpiresAt: true, intentos_otp_fallidos: true },
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
            return { ok: false, agotado: true, error: CODIGO_AGOTADO };
        }
        throw error;
    }

    if (!actual.otpCode || codigoVencido(actual.otpExpiresAt, ahora)) return { ok: false, vencido: true, error: CODIGO_VENCIDO };
    if (actual.otpCode !== codigo) {
        const restantes = MAX_INTENTOS_CODIGO - actual.intentos_otp_fallidos;
        if (restantes <= 0) return { ok: false, agotado: true, error: CODIGO_AGOTADO };
        return {
            ok: false,
            incorrecto: true,
            error: `El código es incorrecto. Te ${restantes === 1 ? "queda 1 intento" : `quedan ${restantes} intentos`}.`,
        };
    }

    const { count } = await prisma.user.updateMany({
        where: { id: usuario.id, estadoCuenta: "PENDIENTE", otpCode: codigo },
        data: {
            // DEC-014: verificar el correo activa la cuenta
            estadoCuenta: "ACTIVA",
            estadoCuentaAt: ahora,
            verifiedAt: ahora,
            otpCode: null,
            otpExpiresAt: null,
            intentos_reenvio: 0,
            ultimo_reenvio_at: null,
            intentos_otp_fallidos: 0,
        },
    });
    if (count !== 1) return { ok: false, vencido: true, error: CODIGO_VENCIDO };
    return { ok: true };
}
