import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateSecureToken, hashToken } from "@/lib/utils/crypto";
import { sendEmail } from "@/lib/mail";

/** RN-CTA-14 (DEC-073): el enlace sirve una sola vez y vence a los 15 minutos. */
export const VIGENCIA_ENLACE_MINUTOS = 15;
/** Si pidió un enlace hace menos de esto, no se manda otro. */
export const ESPERA_ENTRE_ENLACES_MINUTOS = 2;

/**
 * HZ-11: la misma respuesta exista o no el correo, aunque se haya pedido hace poco o el correo no se
 * haya podido enviar (PM, 2026-11-05). Así no se puede averiguar qué correos usan Joby.
 */
export const RESPUESTA_RECUPERACION =
    "Si el correo está registrado, recibirás un enlace de recuperación. Si no te llega en unos minutos, revisa tu carpeta de spam o vuelve a intentarlo.";

function correoSegunRol(usuario: {
    rol: string;
    estudiante: { nombre: string } | null;
    empresa: { nombre: string } | null;
    admin: { nombre: string } | null;
}) {
    if (usuario.rol === "EMPRESA") {
        return {
            tipo: "INFO" as const,
            asunto: "Recuperación de contraseña empresarial - Joby",
            titulo: "Acceso Empresarial",
            mensaje: `Estimado(a) ${usuario.empresa?.nombre || "Reclutador"},\n\nDetectamos una solicitud para restablecer la contraseña de tu cuenta de empresa en Joby.\n\nPara continuar y establecer una nueva contraseña de acceso, haz clic en el botón de abajo. Este enlace es válido por ${VIGENCIA_ENLACE_MINUTOS} minutos y solo puede ser usado una vez.`,
        };
    }
    if (usuario.rol === "ESTUDIANTE") {
        return {
            tipo: "SUCCESS" as const,
            asunto: "Recupera tu contraseña - Joby",
            titulo: "Restablece tu contraseña",
            mensaje: `Hola ${usuario.estudiante?.nombre || "Estudiante"},\n\nRecibimos una solicitud para restablecer la contraseña de tu cuenta institucional en Joby.\n\nPara continuar con el restablecimiento, haz clic en el botón de abajo. Este enlace es válido por ${VIGENCIA_ENLACE_MINUTOS} minutos y solo puede ser usado una vez.`,
        };
    }
    return {
        tipo: "SUCCESS" as const,
        asunto: "Recuperación de contraseña administrativa - Joby",
        titulo: "Restablecer contraseña de administrador",
        mensaje: `Hola ${usuario.admin?.nombre || "Administrador"},\n\nSe ha solicitado un restablecimiento de contraseña para tu cuenta de administrador de Joby.\n\nPara continuar, haz clic en el botón de abajo. Este enlace es válido por ${VIGENCIA_ENLACE_MINUTOS} minutos y solo puede ser usado una vez.`,
    };
}

/**
 * HZ-11: deja el envío para después de responder (`after`), así que la respuesta tarda lo mismo y dice
 * lo mismo exista o no el correo, se haya pedido hace poco o falle el envío o la base. Lo usan la web
 * (`requestPasswordResetAction`) y la app (`/api/v1/auth/forgot-password`), que responden enseguida
 * `RESPUESTA_RECUPERACION`.
 */
export function programarEnlaceRecuperacion(correo: string, urlApp: string): void {
    after(() => solicitarEnlaceRecuperacion(correo, urlApp).catch((error) => {
        console.error("Error al preparar el enlace de recuperación:", error);
    }));
}

/** Manda el enlace de recuperación si el correo existe y no pidió otro hace menos de 2 minutos. */
export async function solicitarEnlaceRecuperacion(correo: string, urlApp: string): Promise<void> {
    const usuario = await prisma.user.findUnique({
        where: { correo },
        select: {
            rol: true,
            estudiante: { select: { nombre: true } },
            empresa: { select: { nombre: true } },
            admin: { select: { nombre: true } },
        },
    });

    if (!usuario) return;

    const anterior = await prisma.passwordResetToken.findUnique({ where: { email: correo }, select: { createdAt: true } });
    if (anterior && Date.now() - anterior.createdAt.getTime() < ESPERA_ENTRE_ENLACES_MINUTOS * 60 * 1000) return;

    const token = generateSecureToken();
    const datos = { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + VIGENCIA_ENLACE_MINUTOS * 60 * 1000) };
    await prisma.passwordResetToken.upsert({
        where: { email: correo },
        update: { ...datos, createdAt: new Date() },
        create: { email: correo, ...datos },
    });

    const correoRol = correoSegunRol(usuario);
    const envio = await sendEmail({
        to: correo,
        subject: correoRol.asunto,
        title: correoRol.titulo,
        message: correoRol.mensaje,
        buttonText: "Restablecer Contraseña",
        buttonUrl: `${urlApp}/recuperar-contrasena/confirmar?token=${token}`,
        type: correoRol.tipo,
    });
    // La falla queda en el registro del servidor; a la persona se le responde lo mismo (HZ-11).
    if (!envio.success) console.error("Error al enviar el correo de recuperación:", envio.error);
}
