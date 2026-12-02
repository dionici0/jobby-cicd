"use server"

import { RESPUESTA_RECUPERACION, programarEnlaceRecuperacion } from "@/lib/auth/recuperacion"
import { restablecerConEnlace } from "@/lib/auth/restablecerContrasena"

/**
 * Solicita el restablecimiento de la contraseña para un correo dado. La respuesta es la misma, y tarda
 * lo mismo, exista o no el correo, aunque se haya pedido hace poco o no se pueda enviar (HZ-11).
 */
export async function requestPasswordResetAction(formData: FormData) {
  const email = formData.get("email");
  if (typeof email !== "string" || !email.trim()) {
    return { error: "Por favor introduce un correo válido." };
  }

  programarEnlaceRecuperacion(email.toLowerCase().trim(), urlDeLaApp());
  return { success: true, message: RESPUESTA_RECUPERACION };
}

function urlDeLaApp() {
  return process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` :
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000"));
}

/**
 * Procesa el cambio de contraseña utilizando un token válido. También es donde un admin nuevo crea la suya
 * (RN-ADM-02): devuelve el rol para mandarlo a su acceso.
 */
export async function resetPasswordAction(token: string, passwordNueva: string) {
  try {
    const resultado = await restablecerConEnlace(token, passwordNueva);
    if (!resultado.ok) return { error: resultado.error };
    return { success: true, rol: resultado.rol };
  } catch (error) {
    console.error("Error en resetPasswordAction:", error);
    return { error: "Error al actualizar la contraseña. Por favor, intenta de nuevo." };
  }
}
