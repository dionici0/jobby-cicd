import MobileLoginClient from "./MobileLoginClient";
import { motivoSesionInvalida } from "@/lib/session";
import { avisoDeSesionCortada } from "@/lib/auth/estadoCuenta";

export const dynamic = "force-dynamic";

// RN-CTA-10: igual que en la web, si la sesión de este dispositivo se cortó, el login dice por qué.
export default async function MobileLoginPage() {
    // DEC-095: después de entrar abre en Vacantes, la función principal de la app (no depende de ningún interruptor)
    return <MobileLoginClient avisoSesion={avisoDeSesionCortada(await motivoSesionInvalida())} inicio="/m/vacantes" />;
}
