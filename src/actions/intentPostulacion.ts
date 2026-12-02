"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { crearIntencionPostular, intencionEsDe, leerIntencionPostular } from "@/lib/intentPostulacion";
import { getSession } from "@/lib/session";
import { encodeId } from "@/lib/hash";
import { prisma } from "@/lib/prisma";
import { fechaLimiteVigente } from "@/lib/fechasChetumal";

const inputSchema = z.object({
    vacanteId: z.number().int().positive(),
    redirect: z.string().min(1).max(512),
    regresarAlCompletar: z.boolean().optional(),
});

/**
 * Guarda la vacante para volver a ella después de entrar o registrarse (RN-CTA-16). Con
 * `regresarAlCompletar`, el estudiante va a completar su perfil y Joby lo regresa al terminar.
 */
export async function iniciarIntencionPostularAction(input: {
    vacanteId: number;
    redirect: string;
    regresarAlCompletar?: boolean;
}) {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
        return { error: "Solicitud inválida." };
    }

    const vacante = await prisma.vacante.findUnique({
        where: { id: parsed.data.vacanteId },
        select: {
            id: true,
            empresaId: true,
            estatus: true,
            fecha_limite: true,
            empresa: { select: { estatus_verificacion: true } },
        },
    });
    if (!vacante) {
        return { error: "La vacante ya no está disponible." };
    }
    if (vacante.estatus !== "ABIERTA" || vacante.empresa.estatus_verificacion !== "APROBADA") {
        return { error: "Esta vacante no está abierta para postulaciones." };
    }
    // RN-VAC-04: hasta las 23:59:59 de la fecha límite, hora de Chetumal.
    if (!fechaLimiteVigente(vacante.fecha_limite)) {
        return { error: "La vacante ya cerró." };
    }

    const hashVacante = encodeId(vacante.id);
    // Con sesión («Completar mi Perfil»), la vacante queda ligada a la cuenta; sin sesión, al entrar.
    const session = await getSession();
    await crearIntencionPostular({
        vacanteId: vacante.id,
        redirect: `/perfil-publico-empresa/${encodeId(vacante.empresaId)}?vacante=${hashVacante}`,
        regresarAlCompletar: parsed.data.regresarAlCompletar,
        ...(session ? { usuarioId: session.userId } : {}),
    });

    revalidatePath("/");
    return { success: true, vacanteId: vacante.id };
}

/**
 * RN-CTA-16: el aviso del perfil cumple la promesa de regresar al estudiante a la vacante. Quita la
 * marca y responde `regresar: true` solo a la primera llamada que la encontró puesta, así que dos
 * avisos a la vez (o un reintento) no lo llevan dos veces. La vacante conserva su vencimiento.
 */
export async function consumirRegresoAVacanteAction(): Promise<{ regresar: boolean }> {
    const session = await getSession();
    if (!session) return { regresar: false };
    const intencion = await leerIntencionPostular();
    if (!intencionEsDe(intencion, session.userId) || !intencion.regresarAlCompletar) return { regresar: false };
    await crearIntencionPostular({ ...intencion, usuarioId: session.userId, regresarAlCompletar: false });
    return { regresar: true };
}
