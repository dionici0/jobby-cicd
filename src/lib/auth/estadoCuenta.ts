import { EstadoCuenta } from "@prisma/client";

// DEC-014: el estado de la cuenta se lee solo de `User.estadoCuenta`. `verifiedAt`, `deletedAt` y
// `scheduledDeletionAt` quedan como fechas.

/** RN-ADM-02 (DEC-048, KAN-47): un admin nuevo entra hasta que crea su contraseña. Texto provisional (fila 22). */
export const AVISO_ADMIN_SIN_CONTRASENA = "Primero crea tu contraseña con el enlace que te enviamos por correo.";

/** RN-CTA-10: lo que ve una cuenta desactivada al entrar o cuando se corta su sesión (PM, 2026-11-04). */
export const AVISO_CUENTA_DESACTIVADA =
    "Tu cuenta está desactivada. Si crees que es un error, comunícate con Vinculación de la UT Chetumal.";

/** RN-CTA-17: la sesión se cortó porque cambió la contraseña (o la versión de sesión subió). */
export const AVISO_SESION_CERRADA = "Tu sesión se cerró. Si cambiaste tu contraseña, entra con la nueva.";

/**
 * Puede usar Joby: activa, o pendiente si la pantalla no exige el correo verificado. Una baja solicitada
 * solo entra para reactivarse (RN-CTA-19) y una cuenta desactivada no entra (RN-CTA-11).
 */
export function cuentaUtilizable(estado: EstadoCuenta, exigirVerificado = true): boolean {
    if (estado === EstadoCuenta.ACTIVA) return true;
    return estado === EstadoCuenta.PENDIENTE && !exigirVerificado;
}

/** RN-GEN-05 (DEC-069): solo se muestra a los demás una cuenta activa. */
export const CUENTA_VISIBLE = { estadoCuenta: EstadoCuenta.ACTIVA } as const;

/** RN-GEN-05: donde hay historial, una cuenta que ya no está activa aparece así. */
export const USUARIO_NO_DISPONIBLE = "Usuario no disponible";

/** Texto para la pantalla de login según por qué se cortó la sesión de este navegador. */
export function avisoDeSesionCortada(motivo: "desactivada" | "cerrada" | null): string | null {
    if (motivo === "desactivada") return AVISO_CUENTA_DESACTIVADA;
    if (motivo === "cerrada") return AVISO_SESION_CERRADA;
    return null;
}
