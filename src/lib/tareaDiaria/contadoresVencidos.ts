import { borrarContadoresVencidos } from "@/lib/auth/limiteIntentos";
import { resultadoVacio, type ContextoTrabajo, type ResultadoTrabajo } from "./lotes";

/**
 * RN-CTA-18 (HZ-45): borra los contadores de intentos cuya ventana y bloqueo ya pasaron. Es una sola
 * sentencia; los contadores vigentes no se tocan.
 */
export async function borrarContadoresDeIntentosVencidos({ presupuesto }: ContextoTrabajo): Promise<ResultadoTrabajo> {
    if (presupuesto.agotado()) return { ...resultadoVacio(), incompleto: true };
    return { ...resultadoVacio(), procesados: await borrarContadoresVencidos() };
}
