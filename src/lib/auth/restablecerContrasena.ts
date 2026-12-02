import bcrypt from "bcryptjs";
import { EstadoCuenta, RolUsuario } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/utils/crypto";
import { quitarBloqueosLogin } from "@/lib/auth/limiteIntentos";

/**
 * Crear o restablecer la contraseña con el enlace del correo. Lo usan la web (`resetPasswordAction`) y la app
 * (`/api/v1/auth/reset-password`).
 * - RN-CTA-14: el enlace sirve una sola vez y vence.
 * - RN-CTA-17: cierra todas las sesiones abiertas. RN-CTA-18: quita los bloqueos del login de esa cuenta.
 * - RN-ADM-02 (DEC-048, KAN-47): un admin nuevo crea aquí su contraseña; su correo queda verificado y su cuenta,
 *   activa. Si lo desactivaron mientras tanto, su enlace ya se borró y nada cambia. Un admin desactivado que pide
 *   otro enlace queda verificado pero sigue desactivado: si lo reactivan, vuelve activo.
 */

export const LONGITUD_MINIMA_CONTRASENA = 8;

export type ResultadoRestablecer = { ok: true; rol: RolUsuario } | { ok: false; error: string };

export async function restablecerConEnlace(token: string, passwordNueva: string): Promise<ResultadoRestablecer> {
    if (!token) return { ok: false, error: "Token inválido o ausente." };
    if (!passwordNueva || passwordNueva.length < LONGITUD_MINIMA_CONTRASENA) {
        return { ok: false, error: `La contraseña debe tener al menos ${LONGITUD_MINIMA_CONTRASENA} caracteres.` };
    }

    const registro = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!registro) return { ok: false, error: "El enlace es inválido o ya ha sido utilizado." };
    if (new Date() > registro.expiresAt) {
        await prisma.passwordResetToken.delete({ where: { id: registro.id } }).catch(() => {});
        return { ok: false, error: "El enlace ha expirado. Por favor, solicita uno nuevo." };
    }

    const usuario = await prisma.user.findUnique({
        where: { correo: registro.email },
        select: { rol: true, estadoCuenta: true, verifiedAt: true },
    });
    if (!usuario) return { ok: false, error: "El enlace es inválido o ya ha sido utilizado." };

    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(passwordNueva, salt);
    const ahora = new Date();
    const esAdmin = usuario.rol === RolUsuario.ADMIN;
    const activaAdmin = esAdmin && usuario.estadoCuenta === EstadoCuenta.PENDIENTE;

    // Todo o nada: si el enlace ya no existe (se usó o desactivaron la cuenta), el borrado falla y no cambia nada
    await prisma.$transaction([
        prisma.user.update({
            where: { correo: registro.email },
            data: {
                password_hash,
                sesionVersion: { increment: 1 },
                ...(esAdmin && !usuario.verifiedAt ? { verifiedAt: ahora } : {}),
                ...(activaAdmin ? { estadoCuenta: EstadoCuenta.ACTIVA, estadoCuentaAt: ahora } : {}),
            },
        }),
        prisma.passwordResetToken.delete({ where: { id: registro.id } }),
        quitarBloqueosLogin(registro.email),
    ]);
    return { ok: true, rol: usuario.rol };
}
