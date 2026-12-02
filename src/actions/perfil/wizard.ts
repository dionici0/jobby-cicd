"use server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { DisponibilidadReubicacion, TipoContrato } from "@prisma/client";
import { sincronizarHitoPerfilEstudiante } from "./_shared";
import { validarTelefono } from "@/lib/telefonoContacto";
import { normalizarListaHabilidades } from "@/lib/habilidades";

export async function guardarPaso1(data: {
    estado: string;
    municipio: string;
    reubicacion: DisponibilidadReubicacion;
    tipos_contrato: TipoContrato[];
    bio: string;
    /** RN-POS-15 (DEC-037): opcional; vacío lo borra. */
    telefono?: string;
}) {
    const session = await getSession();
    if (!session) return { error: "No autorizado" };
    const telefono = validarTelefono(data.telefono);
    if (!telefono.ok) return { error: telefono.mensaje };

    try {
        await prisma.estudiante.update({
            where: { usuarioId: session.userId },
            data: {
                estado: data.estado,
                municipio: data.municipio,
                reubicacion: data.reubicacion,
                tipos_contrato: data.tipos_contrato,
                bio: data.bio,
                // Si no llega, se conserva el que había
                ...(data.telefono !== undefined ? { telefono: telefono.telefono } : {}),
            }
        });
        await sincronizarHitoPerfilEstudiante(session.userId);
        return { success: true };
    } catch (error) {
        return { error: "Error al guardar los datos" };
    }
}

export async function guardarPaso2(data: { habilidades: string[]; idiomas: string[] }) {
    const session = await getSession();
    if (!session) return { error: "No autorizado" };
    // DEC-089 (HZ-123): la forma del catálogo si corresponde; si no, como se escribió. Sin repetidas y hasta 15
    const recibidas = Array.isArray(data?.habilidades) ? data.habilidades.filter((h): h is string => typeof h === "string") : [];
    const habilidades = normalizarListaHabilidades(recibidas);
    // DEC-039: sin habilidades no se puede postular
    if (habilidades.length === 0) return { error: "Ingresa al menos una habilidad." };

    try {
        await prisma.estudiante.update({
            where: { usuarioId: session.userId },
            data: {
                habilidades,
                idiomas: data.idiomas,
            }
        });
        await sincronizarHitoPerfilEstudiante(session.userId);
        return { success: true };
    } catch (error) {
        return { error: "Error al guardar habilidades" };
    }
}

export async function guardarPaso3(data: { linkedin?: string; github?: string }) {
    const session = await getSession();
    if (!session) return { error: "No autorizado" };

    try {
        await prisma.estudiante.update({
            where: { usuarioId: session.userId },
            data: {
                // Guardamos los links dentro del objeto Json 'enlaces'
                enlaces: {
                    linkedin: data.linkedin || "",
                    github: data.github || ""
                }
            }
        });
    } catch (error) {
        console.error("Error guardando paso 3:", error);
        return { error: "Error al guardar los enlaces" };
    }

    const recienCompletado = await sincronizarHitoPerfilEstudiante(session.userId);
    return { success: true, recienCompletado };
}
