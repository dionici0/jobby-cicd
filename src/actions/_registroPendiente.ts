// Utilidades de servidor de los registros pendientes. NO lleva "use server": no son endpoints, las
// usan las acciones de registro (mismo patrón que `perfil/_shared.ts`).
import type { User } from "@prisma/client";
import { comprobarCredenciales } from "@/lib/auth/credenciales";
import { ipDeLaPeticion } from "@/lib/auth/conexion";
import { establecerAccesoPendiente } from "@/lib/registro/accesoPendiente";
import { codigoUtilizable, reenviarCodigo } from "@/lib/registro/codigoVerificacion";
import { CORREO_YA_REGISTRADO, rutaPantallaCodigo } from "@/lib/registro/registroPendiente";

export type ResultadoRegistro =
    | { success: true; redirect: string; error?: undefined }
    | { success: false; error: string; redirect?: undefined };

/** Tras crear el registro, este navegador queda con acceso a su pantalla del código (HZ-93). */
export async function establecerCookieRegistroPendiente(usuario: Pick<User, "id" | "correo">) {
    await establecerAccesoPendiente(usuario);
}

/**
 * Registrarse con un correo que ya existe no cambia la contraseña ni los datos de esa cuenta (RN-CTA-06).
 * - Si es un registro pendiente y la contraseña es la misma, lleva a su pantalla del código. Si el código
 *   ya no sirve, pide uno nuevo con la espera de reenvío vigente; el correo siempre va al dueño.
 * - En cualquier otro caso dice "Este correo ya está registrado en Joby.": con otra contraseña, con el
 *   login bloqueado o con una cuenta verificada.
 *
 * La contraseña se revisa siempre, también con una cuenta verificada. Así un registro pendiente y una
 * cuenta verificada tardan lo mismo y cuentan igual en el límite del login: el registro no revela cuál
 * es cuál (HZ-93, HZ-94).
 */
export async function responderCorreoRegistrado(
    existente: Pick<User, "correo">,
    password: string,
    redirect?: string,
): Promise<ResultadoRegistro> {
    const credenciales = await comprobarCredenciales(existente.correo, password, await ipDeLaPeticion());
    if (!credenciales.ok) return { success: false, error: CORREO_YA_REGISTRADO };
    const usuario = credenciales.usuario;
    const pendiente = usuario.estadoCuenta === "PENDIENTE" && (usuario.rol === "ESTUDIANTE" || usuario.rol === "EMPRESA");
    if (!pendiente) return { success: false, error: CORREO_YA_REGISTRADO };

    if (codigoUtilizable(usuario)) {
        await establecerAccesoPendiente(usuario);
        return { success: true, redirect: rutaPantallaCodigo({ status: "already_sent", redirect }) };
    }
    const reenvio = await reenviarCodigo(usuario);
    // Con la espera o los reenvíos agotados, o si otra pestaña ya lo reenvió, la pantalla del código muestra el estado
    if (!reenvio.ok && !reenvio.tiempo_restante && !reenvio.bloqueado && !reenvio.yaEnviado) {
        return { success: false, error: reenvio.error };
    }
    await establecerAccesoPendiente(usuario);
    return { success: true, redirect: rutaPantallaCodigo({ redirect }) };
}
