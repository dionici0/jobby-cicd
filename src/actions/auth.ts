"use server"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import { createSession } from "@/lib/session"
import { redirect } from "next/navigation"
import { sendEmail } from "@/lib/mail"
import {
  crearIntencionPostular, esRutaInternaPermitida, intencionEsDe, leerIntencionPostular, limpiarIntencionPostular,
  type PostularIntentPayload,
} from "@/lib/intentPostulacion"
import { destinoTrasVerificar } from "@/lib/postulaciones/regresoAVacante"
import { formatearInstante } from "@/lib/fechasChetumal"
import { CORREO_REACTIVACION_BAJA } from "@/lib/cuentas/baja"
import { normalizarCorreo } from "@/lib/registro/esquemas"
import { comprobarCredenciales } from "@/lib/auth/credenciales"
import { ipDeLaPeticion } from "@/lib/auth/conexion"
import { borrarAccesoPendiente, establecerAccesoPendiente, obtenerRegistroPendiente } from "@/lib/registro/accesoPendiente"
import { comprobarCodigo, reenviarCodigo } from "@/lib/registro/codigoVerificacion"
import { AVISO_INICIA_SESION_PARA_VERIFICAR, rutaPantallaCodigo } from "@/lib/registro/registroPendiente"
import { AVISO_ADMIN_SIN_CONTRASENA, AVISO_CUENTA_DESACTIVADA } from "@/lib/auth/estadoCuenta"

// RN-CTA-08: cada rol entra por su acceso. Si falta el tipo es "estudiante", como hoy; cualquier otro
// valor se rechaza (HZ-84).
const TIPOS_DE_ACCESO = ["estudiante", "empresa", "admin"] as const
type TipoAcceso = (typeof TIPOS_DE_ACCESO)[number]
const ROL_DEL_ACCESO = { estudiante: "ESTUDIANTE", empresa: "EMPRESA", admin: "ADMIN" } as const

// DEC-075: estos avisos solo salen con la contraseña correcta.
const AVISO_ACCESO_EQUIVOCADO: Record<TipoAcceso, string> = {
  admin: "Este correo no tiene permisos de administrador.",
  empresa: "Este correo no está registrado como empresa. ¿Intentaste iniciar sesión como estudiante?",
  estudiante: "Este correo no está registrado como estudiante. ¿Intentaste iniciar sesión como empresa?",
}

function esTipoDeAcceso(valor: string): valor is TipoAcceso {
  return (TIPOS_DE_ACCESO as readonly string[]).includes(valor)
}

/**
 * RN-CTA-16 (HZ-134): al entrar con una cuenta activa, la vacante guardada solo sirve al estudiante que inicia sesión
 * desde una vacante (el formulario trae su `redirect`), como en el registro, y si no es de otra cuenta. Entrar desde la
 * portada o el menú la descarta: quien cerró el aviso de postular sin entrar ya no vuelve a esa vacante sin pedirlo.
 */
async function vacanteGuardadaDelInicio(
  usuario: { id: number; rol: string },
  redirectUrl: string,
): Promise<PostularIntentPayload | null> {
  const intent = await leerIntencionPostular()
  const vieneDeVacante = usuario.rol === "ESTUDIANTE" && esRutaInternaPermitida(redirectUrl)
  if (vieneDeVacante && intencionEsDe(intent, usuario.id) && esRutaInternaPermitida(intent.redirect)) return intent
  if (intent) await limpiarIntencionPostular()
  return null
}

export async function loginAction(formData: FormData) {
  const email = normalizarCorreo((formData.get("email") as string) || "")
  const password = formData.get("password") as string
  const tipo = (formData.get("tipo") as string) || "estudiante"
  const redirectUrl = (formData.get("redirect") as string) || ""

  if (!email || !password) return { error: "Por favor, llena todos los campos." }
  if (!esTipoDeAcceso(tipo)) return { error: "Acceso no válido." }

  try {
    // RN-CTA-18: primero el límite de intentos y la contraseña; el rol, después (DEC-075)
    const credenciales = await comprobarCredenciales(email, password, await ipDeLaPeticion())
    if (!credenciales.ok) return { error: credenciales.error }
    const user = credenciales.usuario

    // RN-CTA-10/RN-CTA-11: una cuenta desactivada no entra. Como el aviso de acceso, solo sale con la
    // contraseña correcta, así que no revela qué correos existen.
    if (user.estadoCuenta === "DESACTIVADA") return { error: AVISO_CUENTA_DESACTIVADA }

    if (user.rol !== ROL_DEL_ACCESO[tipo]) return { error: AVISO_ACCESO_EQUIVOCADO[tipo] }

    // RN-ADM-02 (DEC-048): un admin nuevo entra hasta que crea su contraseña con el enlace del correo
    if (user.rol === "ADMIN" && user.estadoCuenta === "PENDIENTE") return { error: AVISO_ADMIN_SIN_CONTRASENA }

    // Baja solicitada: ofrece reactivarla durante sus 15 días (RN-CTA-19)
    if (user.estadoCuenta === "BAJA_SOLICITADA") {
      const scheduledDate = user.scheduledDeletionAt ? new Date(user.scheduledDeletionAt) : new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
      const fechaLimite = formatearInstante(scheduledDate, "larga");

      return {
        suspended: true,
        email: user.correo,
        scheduledDeletionAt: fechaLimite
      }
    }

    // Cuenta sin verificar: la contraseña correcta da acceso a su pantalla del código desde este
    // navegador (HZ-93). El código y la espera de reenvío no se tocan (RN-CTA-04, HZ-06).
    if ((user.rol === "ESTUDIANTE" || user.rol === "EMPRESA") && user.estadoCuenta === "PENDIENTE") {
      await establecerAccesoPendiente(user)

      // RN-CTA-16: la cuenta sin verificar sigue su registro y conserva la vacante con la que se registró aunque entre
      // sin `redirect` (el acceso a la pantalla del código dura 15 minutos y el correo del código lleva al login sin él)
      const intent = await leerIntencionPostular()
      const destino = intencionEsDe(intent, user.id) && esRutaInternaPermitida(intent.redirect)
        ? intent.redirect
        : (esRutaInternaPermitida(redirectUrl) ? redirectUrl : "")

      return { redirect: rutaPantallaCodigo({ redirect: destino || undefined }) }
    }

    // Creamos la cookie de sesión
    await createSession(user.id, user.sesionVersion)

    // RN-CTA-16: si entró desde la vacante guardada, vuelve directo a ella y la vacante pasa a ser de su cuenta
    const intent = await vacanteGuardadaDelInicio(user, redirectUrl)
    if (intent) {
      if (intent.usuarioId === undefined) await crearIntencionPostular({ ...intent, usuarioId: user.id })
      return { success: true, rol: user.rol, redirect: intent.redirect }
    }

    return { success: true, rol: user.rol }

  } catch (error) {
    console.error("Error en login:", error)
    return { error: "Error interno del servidor. Intenta más tarde." }
  }
}

// RN-CTA-16: al cerrar sesión también se borra la vacante guardada, para que no le toque a quien use
// el navegador después.
export async function logoutAction() {
  const cookieStore = await cookies()
  cookieStore.delete("session")
  await limpiarIntencionPostular()
  redirect("/login")
}

export async function logoutAdminAction() {
  const cookieStore = await cookies()
  cookieStore.delete("session")
  await limpiarIntencionPostular()
  redirect("/admin/login")
}

export async function mobileLogoutAction() {
  const cookieStore = await cookies()
  cookieStore.delete("session")
  await limpiarIntencionPostular()
  redirect("/m/login")
}


// -----------------------------------------------------------------------------
// PANTALLA DEL CÓDIGO (HZ-93, HZ-94, HZ-95)
// -----------------------------------------------------------------------------
// Estas acciones no reciben el correo: lo toman del acceso al registro pendiente (cookie firmada o
// sesión). Sin acceso, piden iniciar sesión.
const SIN_ACCESO = { error: AVISO_INICIA_SESION_PARA_VERIFICAR, sinAcceso: true } as const

export async function verificarOTPAction(codigo: string) {
  try {
    const user = await obtenerRegistroPendiente()
    if (!user) return SIN_ACCESO

    // RN-CTA-04: 5 intentos fallidos por código
    const resultado = await comprobarCodigo(user, String(codigo ?? "").trim())
    if (!resultado.ok) {
      return { error: resultado.error, agotado: resultado.agotado, incorrecto: resultado.incorrecto }
    }

    // Eliminar la cookie registro_pendiente
    await borrarAccesoPendiente()

    // Iniciar Sesión automáticamente
    await createSession(user.id, user.sesionVersion)

    // RN-CTA-16 (DEC-008): con una vacante guardada, el estudiante va a completar su perfil y Joby lo
    // regresa a la vacante al terminar; si su perfil ya tiene lo necesario, va directo a ella. La cuenta
    // ya quedó verificada y con sesión: si esto falla, se sigue al inicio en vez de responder con error.
    const redirect = user.rol === "ESTUDIANTE"
      ? await destinoTrasVerificar(user.id).catch((error) => {
        console.error("Error al decidir el destino después de verificar:", error)
        return null
      })
      : null

    return { success: true, rol: user.rol, redirect }
  } catch (error) {
    console.error("Error al verificar OTP:", error)
    return { error: "Error interno verificando código." }
  }
}

export async function reenviarOTPAction() {
  try {
    const user = await obtenerRegistroPendiente()
    if (!user) return SIN_ACCESO

    const resultado = await reenviarCodigo(user)
    // Renovar la cookie del navegador que pidió el código
    await establecerAccesoPendiente(user)
    if (!resultado.ok) {
      return { error: resultado.error, tiempo_restante: resultado.tiempo_restante, bloqueado: resultado.bloqueado }
    }
    return { success: true }
  } catch (error) {
    console.error("Error reenviando OTP:", error)
    return { error: "Error al reenviar el código" }
  }
}

// -----------------------------------------------------------------------------
// REACTIVAR CUENTA SUSPENDIDA
// -----------------------------------------------------------------------------
export async function reactivarCuentaAction(formData: FormData) {
  const email = normalizarCorreo((formData.get("email") as string) || "")
  const password = formData.get("password") as string

  if (!email || !password) return { error: "Por favor, ingresa tus credenciales." }

  try {
    // RN-CTA-18: el mismo límite y el mismo mensaje que el login, sin revelar si el correo existe
    const credenciales = await comprobarCredenciales(email, password, await ipDeLaPeticion())
    if (!credenciales.ok) return { error: credenciales.error }
    const user = credenciales.usuario

    // Solo se reactiva una baja solicitada; una cuenta que desactivó la escuela la reactiva la escuela
    if (user.estadoCuenta === "DESACTIVADA") return { error: AVISO_CUENTA_DESACTIVADA }
    if (user.estadoCuenta !== "BAJA_SOLICITADA") return { error: "Esta cuenta no está suspendida." }

    // Reactivar: limpiar campos de eliminación (DEC-014: vuelve a estar activa)
    const reactivada = await prisma.user.updateMany({
      where: { id: user.id, estadoCuenta: "BAJA_SOLICITADA" },
      data: {
        deletedAt: null,
        scheduledDeletionAt: null,
        estadoCuenta: "ACTIVA",
        estadoCuentaAt: new Date(),
      }
    })
    if (reactivada.count !== 1) return { error: "Tu cuenta cambió. Vuelve a intentarlo." }

    // Enviar correo de confirmación de reactivación
    await sendEmail({
      to: user.correo,
      subject: "Tu cuenta de Bolsa Educativa ha sido reactivada - Joby",
      title: "¡Cuenta Reactivada con Éxito!",
      // RN-CTA-19: lo cancelado por la baja sigue cancelado
      message: CORREO_REACTIVACION_BAJA,
      type: "SUCCESS"
    })

    // Iniciar sesión creando cookie
    await createSession(user.id, user.sesionVersion)
    return { success: true, rol: user.rol }
  } catch (error) {
    console.error("Error al reactivar cuenta:", error)
    return { error: "Error interno al reactivar la cuenta." }
  }
}

// "Modificar correo": regresa al formulario sin borrar el registro anterior (RN-CTA-06). Ese registro
// se queda hasta que su código venza (DEC-074) o hasta la limpieza de los 7 días (RN-CTA-05). El rol sale
// del acceso, no de un correo que mande el navegador (HZ-94).
export async function prepararModificacionCorreoAction() {
  try {
    const user = await obtenerRegistroPendiente()

    // Borrar la cookie para que el middleware permita acceder a /registro
    await borrarAccesoPendiente()

    return { success: true, rol: user?.rol === "EMPRESA" ? "EMPRESA" : "ESTUDIANTE" }
  } catch (error) {
    console.error("Error al preparar modificacion de correo:", error)
    return { error: "Error en el servidor al preparar la modificación" }
  }
}
