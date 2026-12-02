"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerOCrearPerfilComunidad } from "@/actions/comunidad/helpers";
import { revalidatePath } from "next/cache";
import { TipoExperiencia } from "@prisma/client";
import { SELECT_EMPRESA_HISTORIAL, empresaEnHistorial } from "@/lib/cuentas/empresaEnHistorial";

export interface CrearExperienciaInput {
    tipo: TipoExperiencia;
    puestoFuncion: string;
    empresaId?: number | null;
    empresaNombreExterno?: string | null;
    fechaInicio: string; // ISO string o YYYY-MM-DD
    fechaFin?: string | null;
    esActual?: boolean;
    actividades?: string | null;
    habilidades?: string[];
    aportacionLogro?: string | null;
    archivoEvidenciaUrl?: string | null;
}

export interface EditarExperienciaInput extends CrearExperienciaInput {
    experienciaId: number;
}

/**
 * Registra una nueva experiencia o práctica estudiantil (Fase 4).
 * Comienza con estatus DECLARADA y versión 1.
 */
export async function crearExperienciaAction(input: CrearExperienciaInput) {
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo los estudiantes registrados pueden agregar experiencias a su expediente." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "Perfil social no disponible." };
    }

    const puesto = (input.puestoFuncion || "").trim();
    if (puesto.length < 3 || puesto.length > 140) {
        return { success: false, error: "El puesto o función debe tener entre 3 y 140 caracteres." };
    }

    if (!input.empresaId && !input.empresaNombreExterno?.trim()) {
        return { success: false, error: "Debes seleccionar una empresa de Joby o especificar el nombre de la empresa externa." };
    }

    const fInicio = new Date(input.fechaInicio);
    if (isNaN(fInicio.getTime())) {
        return { success: false, error: "La fecha de inicio es inválida." };
    }

    let fFin: Date | null = null;
    if (!input.esActual && input.fechaFin) {
        fFin = new Date(input.fechaFin);
        if (isNaN(fFin.getTime())) {
            return { success: false, error: "La fecha de conclusión es inválida." };
        }
        if (fFin < fInicio) {
            return { success: false, error: "La fecha de fin no puede ser anterior a la de inicio." };
        }
    }

    // Si se vincula a una empresa de Joby, verificar que exista
    let empresaIdFinal: number | null = null;
    if (input.empresaId) {
        const empresa = await prisma.empresa.findUnique({ where: { id: input.empresaId } });
        if (empresa) {
            empresaIdFinal = empresa.id;
        }
    }

    const experiencia = await prisma.experienciaEstudiante.create({
        data: {
            estudianteId: usuario.estudiante.id,
            perfilId: perfilInfo.perfil.id,
            empresaId: empresaIdFinal,
            empresaNombreExterno: empresaIdFinal ? null : (input.empresaNombreExterno?.trim() || null),
            tipo: input.tipo || "ESTADIA_PRACTICAS",
            puestoFuncion: puesto,
            fechaInicio: fInicio,
            fechaFin: fFin,
            esActual: input.esActual || false,
            actividades: input.actividades?.trim() || null,
            habilidades: input.habilidades || [],
            aportacionLogro: input.aportacionLogro?.trim() || null,
            archivoEvidenciaUrl: input.archivoEvidenciaUrl?.trim() || null,
            version: 1,
            estatusConfirmacion: "DECLARADA",
            compartidaEnMuro: false
        }
    });

    revalidatePath("/perfil");
    return {
        success: true,
        experienciaId: experiencia.id,
        mensaje: "Experiencia agregada a tu expediente profesional con la etiqueta 'Declarada por el estudiante'."
    };
}

/**
 * Edita una experiencia existente.
 * Regla Inviolable de Inmutabilidad: Si la experiencia ya contaba con confirmación empresarial
 * o institucional y se alteran datos sensibles (fechas, empresa, puesto o aportación),
 * la experiencia incrementa su versión y revierte su estatus a DECLARADA hasta nueva revisión.
 */
export async function editarExperienciaAction(input: EditarExperienciaInput) {
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "No autorizado." };
    }

    const expExistente = await prisma.experienciaEstudiante.findUnique({
        where: { id: input.experienciaId }
    });

    if (!expExistente || expExistente.estudianteId !== usuario.estudiante.id) {
        return { success: false, error: "Experiencia no encontrada o no pertenece a tu perfil." };
    }

    const puesto = (input.puestoFuncion || "").trim();
    if (puesto.length < 3 || puesto.length > 140) {
        return { success: false, error: "El puesto o función debe tener entre 3 y 140 caracteres." };
    }

    const fInicio = new Date(input.fechaInicio);
    if (isNaN(fInicio.getTime())) {
        return { success: false, error: "Fecha de inicio inválida." };
    }

    let fFin: Date | null = null;
    if (!input.esActual && input.fechaFin) {
        fFin = new Date(input.fechaFin);
        if (isNaN(fFin.getTime())) {
            return { success: false, error: "Fecha de conclusión inválida." };
        }
        if (fFin < fInicio) {
            return { success: false, error: "La fecha de fin no puede ser anterior a la de inicio." };
        }
    }

    let empresaIdFinal: number | null = null;
    if (input.empresaId) {
        const emp = await prisma.empresa.findUnique({ where: { id: input.empresaId } });
        if (emp) empresaIdFinal = emp.id;
    }

    // Detectar si hubo cambios en hechos confirmables
    const cambioHechosConfirmados =
        expExistente.puestoFuncion !== puesto ||
        expExistente.empresaId !== empresaIdFinal ||
        expExistente.fechaInicio.getTime() !== fInicio.getTime() ||
        (expExistente.fechaFin?.getTime() || null) !== (fFin?.getTime() || null) ||
        expExistente.esActual !== (input.esActual || false) ||
        (expExistente.aportacionLogro || "") !== (input.aportacionLogro?.trim() || "");

    let nuevoEstatus = expExistente.estatusConfirmacion;
    let nuevaVersion = expExistente.version;

    // Si estaba confirmada y cambiaron hechos, pierde la insignia y sube de versión
    const estabaConfirmada =
        expExistente.estatusConfirmacion === "CONFIRMADA_EMPRESA" ||
        expExistente.estatusConfirmacion === "CONFIRMADA_INSTITUCION";

    if (cambioHechosConfirmados && estabaConfirmada) {
        nuevaVersion = expExistente.version + 1;
        nuevoEstatus = "DECLARADA";
    }

    const expActualizada = await prisma.experienciaEstudiante.update({
        where: { id: expExistente.id },
        data: {
            empresaId: empresaIdFinal,
            empresaNombreExterno: empresaIdFinal ? null : (input.empresaNombreExterno?.trim() || null),
            tipo: input.tipo || expExistente.tipo,
            puestoFuncion: puesto,
            fechaInicio: fInicio,
            fechaFin: fFin,
            esActual: input.esActual || false,
            actividades: input.actividades?.trim() || null,
            habilidades: input.habilidades || [],
            aportacionLogro: input.aportacionLogro?.trim() || null,
            archivoEvidenciaUrl: input.archivoEvidenciaUrl !== undefined ? input.archivoEvidenciaUrl : expExistente.archivoEvidenciaUrl,
            version: nuevaVersion,
            estatusConfirmacion: nuevoEstatus
        }
    });

    revalidatePath("/perfil");
    return {
        success: true,
        experienciaId: expActualizada.id,
        mensaje: cambioHechosConfirmados && estabaConfirmada
            ? "Experiencia actualizada. Debido a que se modificaron datos sensibles de fechas o funciones, requerirá una nueva confirmación para reactivar la insignia."
            : "Experiencia actualizada correctamente."
    };
}

/**
 * Elimina una experiencia y retira cualquier publicación asociada en el muro.
 */
export async function eliminarExperienciaAction(input: { experienciaId: number }) {
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "No autorizado." };
    }

    const exp = await prisma.experienciaEstudiante.findUnique({
        where: { id: input.experienciaId }
    });

    if (!exp || exp.estudianteId !== usuario.estudiante.id) {
        return { success: false, error: "Experiencia no encontrada o no pertenece a tu perfil." };
    }

    // Desvincular o eliminar publicaciones asociadas en el muro
    await prisma.publicacion.deleteMany({
        where: { experienciaId: exp.id }
    });

    await prisma.experienciaEstudiante.delete({
        where: { id: exp.id }
    });

    revalidatePath("/perfil");
    revalidatePath("/comunidad");

    return {
        success: true,
        mensaje: "Experiencia eliminada de tu perfil."
    };
}

/**
 * Obtiene todas las experiencias del estudiante con sus bitácoras de validación.
 */
export async function obtenerMisExperienciasAction() {
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return [];
    }

    const experiencias = await prisma.experienciaEstudiante.findMany({
        where: { estudianteId: usuario.estudiante.id },
        include: {
            empresa: { select: SELECT_EMPRESA_HISTORIAL },
            confirmaciones: {
                orderBy: { createdAt: "desc" }
            }
        },
        orderBy: { fechaInicio: "desc" }
    });

    // RN-GEN-05: una empresa que ya no se muestra aparece como "Usuario no disponible", sin logo.
    return experiencias.map((experiencia) => ({
        ...experiencia,
        empresa: experiencia.empresa ? empresaEnHistorial(experiencia.empresa) : null,
    }));
}
