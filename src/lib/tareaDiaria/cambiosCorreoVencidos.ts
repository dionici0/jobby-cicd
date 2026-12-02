import { prisma } from "@/lib/prisma";
import { HORAS_CAMBIO_CORREO_VENCIDO } from "@/lib/empresas/cuentaLimites";
import { resultadoVacio, type ContextoTrabajo, type ResultadoTrabajo } from "./lotes";

/**
 * RN-EMP-16: borra los cambios de correo que nadie confirmó. A las 24 horas la escalera de reenvíos ya volvió a
 * empezar (DEC-078), así que a las 48 el renglón no guarda nada útil y solo conservaría un correo ajeno. Es una sola
 * sentencia.
 */
export async function borrarCambiosCorreoVencidos({ presupuesto }: ContextoTrabajo, ahora = new Date()): Promise<ResultadoTrabajo> {
    if (presupuesto.agotado()) return { ...resultadoVacio(), incompleto: true };
    const corte = new Date(ahora.getTime() - HORAS_CAMBIO_CORREO_VENCIDO * 3_600_000);
    const { count } = await prisma.cambioCorreoPendiente.deleteMany({ where: { ultimoEnvioAt: { lt: corte } } });
    return { ...resultadoVacio(), procesados: count };
}
