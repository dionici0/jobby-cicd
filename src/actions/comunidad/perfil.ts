"use server";

import { logger } from "@/lib/logger";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obtenerOCrearPerfilComunidad } from "./helpers";
import { PERFIL_VISIBLE } from "@/lib/cuentas/visibilidad";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

// RN-GEN-03 (PM, 2026-11-20): lo público del estudiante lo decide solo «Compartir mi Perfil»; Configuración ya no tiene
// «Visibilidad Pública en Internet» y `mostrarEnInternet` deja de escribirse.
// HZ-109: cada campo es opcional y solo se guarda lo que llega. El interruptor de la app manda solo
// `presenciaSocialActiva`; antes, por pedir todos, borraba la presentación y apagaba las propuestas.
const actualizarPerfilSchema = z.object({
    presenciaSocialActiva: z.boolean().optional(),
    permitirPropuestas: z.boolean().optional(),
    biografiaCorta: z.string().max(280).optional().nullable(),
});

export async function obtenerMiPerfilComunidadAction() {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "No autorizado. Sesión inválida o cuenta inactiva." };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "Tu cuenta no tiene asignado un perfil de estudiante o empresa." };
        }

        const { perfil, tipo } = resolved;

        // RN-GEN-05: solo cuentan las cuentas que se muestran.
        const conteoSeguidores = await prisma.seguimiento.count({
            where: { seguidoPerfilId: perfil.id, seguidor: PERFIL_VISIBLE }
        });

        const conteoSeguidos = await prisma.seguimiento.count({
            where: { seguidorPerfilId: perfil.id, seguido: PERFIL_VISIBLE }
        });

        return {
            success: true,
            perfil: {
                id: perfil.id,
                tipo,
                presenciaSocialActiva: perfil.presenciaSocialActiva,
                permitirPropuestas: perfil.permitirPropuestas,
                biografiaCorta: perfil.biografiaCorta,
                conteoSeguidores,
                conteoSeguidos,
            }
        };
    } catch (error: any) {
        logger.error("Error al obtener perfil de comunidad:", error);
        return { error: "Error al cargar la información de comunidad." };
    }
}

export async function actualizarConfiguracionComunidadAction(cambios: {
    presenciaSocialActiva?: boolean;
    permitirPropuestas?: boolean;
    biografiaCorta?: string | null;
}) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "No autorizado. Sesión inválida o cuenta inactiva." };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "Tu cuenta no tiene asignado un perfil de estudiante o empresa." };
        }

        const parsed = actualizarPerfilSchema.safeParse(cambios);
        if (!parsed.success) {
            return { error: parsed.error.issues[0]?.message || "Datos inválidos." };
        }
        const { presenciaSocialActiva, permitirPropuestas, biografiaCorta } = parsed.data;

        // Prisma no toca los campos que van como `undefined`
        const perfilActualizado = await prisma.perfilComunidad.update({
            where: { id: resolved.perfil.id },
            data: {
                presenciaSocialActiva,
                permitirPropuestas,
                biografiaCorta: biografiaCorta === undefined ? undefined : biografiaCorta?.trim() || null,
            }
        });

        revalidatePath("/perfil");
        revalidatePath("/comunidad");

        return {
            success: true,
            mensaje: "Preferencias de comunidad actualizadas correctamente.",
            perfil: perfilActualizado
        };
    } catch (error: any) {
        logger.error("Error al actualizar perfil de comunidad:", error);
        return { error: "Ocurrió un error al guardar las preferencias." };
    }
}
