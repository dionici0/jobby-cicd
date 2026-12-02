"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ipDeLaPeticion } from "@/lib/auth/conexion";
import { registrarConsulta } from "@/lib/soporte/consultas";
import { PERFILES_CONSULTA } from "@/lib/soporte/perfilesConsulta";
import { mensajeLimiteConsulta } from "@/lib/soporte/limiteConsultas";

const MAX_LONGITUD = 1500;

const consultaSchema = z.object({
    nombre: z.string().trim().min(2, "Indica tu nombre.").max(120),
    correo: z.string().trim().email("Ingresa un correo válido.").max(160),
    tipoPersona: z.enum(PERFILES_CONSULTA, { message: "Selecciona un perfil." }),
    mensaje: z.string().trim().min(10, "Cuéntanos brevemente tu consulta.").max(MAX_LONGITUD),
    // Campo trampa (propuesta, KAN-44): oculto para las personas; un bot que llena todo lo llena
    sitioWeb: z.string().optional(),
});

export type ResultadoConsulta = {
    ok: boolean;
    error?: string;
};

/**
 * RN-NOT-10 (DEC-056, KAN-44): la consulta del Centro de ayuda llega a la bandeja del panel admin, con aviso en la
 * campana y correo a cada admin activo. Límite por correo y por conexión (DEC-066, PM 2026-11-23).
 */
export async function enviarConsultaSoporteAction(input: {
    nombre: string;
    correo: string;
    tipoPersona: (typeof PERFILES_CONSULTA)[number];
    mensaje: string;
    sitioWeb?: string;
}): Promise<ResultadoConsulta> {
    const parsed = consultaSchema.safeParse(input);
    if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
    }
    const { nombre, correo, tipoPersona, mensaje, sitioWeb } = parsed.data;
    // Al bot se le responde como si se hubiera enviado: no guarda nada ni gasta el límite de nadie. El aviso en el
    // registro sirve para medir si algún autollenado lo llena por error (revisión de KAN-44)
    if (sitioWeb?.trim()) {
        console.warn("[centro-de-ayuda] Llegó una consulta con el campo trampa lleno; no se guardó.");
        return { ok: true };
    }

    try {
        const resultado = await registrarConsulta({ nombre, correo, perfil: tipoPersona, mensaje }, await ipDeLaPeticion());
        if (!resultado.guardada) return { ok: false, error: mensajeLimiteConsulta(resultado.limite) };
        revalidatePath("/admin", "layout");
        return { ok: true };
    } catch (error) {
        console.error("Error registrando consulta de soporte:", error);
        return { ok: false, error: "No pudimos registrar tu consulta. Intenta de nuevo." };
    }
}
