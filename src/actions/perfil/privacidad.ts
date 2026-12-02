"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { RolUsuario } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";

/**
 * Los interruptores de «Compartir mi Perfil». Solo estos: el objeto viene del navegador y antes se guardaba tal cual
 * en el estudiante (cualquier campo). RN-GEN-03 (DEC-059): `compartir_cv` decide si el CV se abre desde `/p`.
 */
const opcionesCompartirSchema = z.object({
    perfil_publico: z.boolean(),
    compartir_experiencia: z.boolean(),
    compartir_proyectos: z.boolean(),
    compartir_habilidades: z.boolean(),
    compartir_idiomas: z.boolean(),
    compartir_educacion: z.boolean(),
    compartir_cv: z.boolean(),
}).partial().strict();

export type OpcionesCompartir = z.infer<typeof opcionesCompartirSchema>;

export async function updateOpcionesCompartir(data: OpcionesCompartir) {
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false, rolesPermitidos: [RolUsuario.ESTUDIANTE] });
    if (!usuario?.estudiante) {
        throw new Error("No autorizado");
    }

    const opciones = opcionesCompartirSchema.safeParse(data);
    if (!opciones.success || Object.keys(opciones.data).length === 0) {
        throw new Error("Opciones de privacidad inválidas");
    }

    await prisma.estudiante.update({
        where: { id: usuario.estudiante.id },
        data: opciones.data,
    });

    revalidatePath("/perfil");

    return { success: true };
}
