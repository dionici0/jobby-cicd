import { prisma } from "@/lib/prisma";
import { deshacerRegistroSinCodigo } from "@/lib/postulaciones/cascadasCuenta";

/**
 * HZ-96 (KAN-29, PM 2026-11-23): el código del registro no salió, así que el registro se deshace y el correo, la
 * matrícula o el RFC quedan libres para reintentar.
 *
 * Si no se puede borrar (la cuenta cambió o la base falló), el código que nunca salió queda vencido y sin espera de
 * reenvío: al reintentar con la misma contraseña se manda uno nuevo al momento, y con otros datos el registro se libera
 * como cualquier pendiente vencido (DEC-074).
 */
export async function deshacerRegistroSinCodigoEnviado(usuarioId: number, otpExpiresAt: Date): Promise<void> {
    try {
        if (await deshacerRegistroSinCodigo(usuarioId, otpExpiresAt)) return;
    } catch (error) {
        console.error("[registro] No se pudo deshacer el registro cuyo código no salió:", error);
    }
    try {
        await prisma.user.updateMany({
            where: { id: usuarioId, estadoCuenta: "PENDIENTE", otpExpiresAt },
            data: { otpExpiresAt: new Date(Date.now() - 1000), ultimo_reenvio_at: null, intentos_reenvio: 0 },
        });
    } catch (error) {
        console.error("[registro] No se pudo vencer el código que no salió:", error);
    }
}
