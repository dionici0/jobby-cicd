import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { NIVEL_CONEXION, ponerBloqueo, reservarIntento } from "@/lib/auth/limiteIntentos";
import { describirEspera } from "@/lib/registro/registroPendiente";

// RN-CTA-18 (HZ-98): cuando una acción pide la contraseña actual (cambiar el correo de la empresa, cambiar la contraseña
// o darse de baja), cuenta con el mismo límite que el nivel 1 del login: 10 fallos en 15 minutos dan 15 minutos de
// espera. Así, con una sesión abierta en una computadora compartida no se puede probar contraseñas sin fin.

/** El contador de la contraseña actual del estudiante, compartido por cambiar la contraseña y darse de baja. */
export function claveContrasenaActual(usuarioId: number): string {
    return `contrasena-actual:${usuarioId}`;
}

function mensajeEspera(hasta: Date, ahora: Date): string {
    const segundos = Math.max(1, Math.ceil((hasta.getTime() - ahora.getTime()) / 1000));
    return `Demasiados intentos con la contraseña. Intenta de nuevo en ${describirEspera(segundos)}.`;
}

/**
 * Revisa la contraseña con el límite: el intento se cuenta antes de comparar y uno correcto borra el contador.
 * Devuelve el error que se le muestra (la espera, o `avisoIncorrecta`), o `null` si es correcta.
 */
export async function revisarContrasenaConLimite(
    clave: string, passwordHash: string, password: string, avisoIncorrecta: string, ahora: Date = new Date(),
): Promise<string | null> {
    const bloqueo = await prisma.contadorIntentos.findUnique({ where: { clave }, select: { bloqueadoHasta: true } });
    if (bloqueo?.bloqueadoHasta && bloqueo.bloqueadoHasta > ahora) return mensajeEspera(bloqueo.bloqueadoHasta, ahora);

    const intentos = await reservarIntento(clave, null, NIVEL_CONEXION, ahora);
    if (intentos > NIVEL_CONEXION.intentos) {
        await ponerBloqueo(clave, NIVEL_CONEXION, ahora);
        return mensajeEspera(new Date(ahora.getTime() + NIVEL_CONEXION.bloqueoMs), ahora);
    }
    if (await bcrypt.compare(password, passwordHash)) {
        await prisma.contadorIntentos.deleteMany({ where: { clave } });
        return null;
    }
    if (intentos >= NIVEL_CONEXION.intentos) await ponerBloqueo(clave, NIVEL_CONEXION, ahora);
    return avisoIncorrecta;
}
