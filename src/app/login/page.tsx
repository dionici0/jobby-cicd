import LoginClient from "./LoginClient"
import { motivoSesionInvalida } from "@/lib/session"
import { avisoDeSesionCortada } from "@/lib/auth/estadoCuenta"

export const dynamic = "force-dynamic"

// RN-CTA-10: si este navegador trae una sesión que se cortó, el login dice por qué. Así cualquier pantalla
// que mande aquí muestra el mensaje, sin que cada una tenga que saberlo.
export default async function LoginPage() {
  return <LoginClient avisoSesion={avisoDeSesionCortada(await motivoSesionInvalida())} />
}
