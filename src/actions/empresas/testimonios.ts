"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { revalidatePath } from "next/cache";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";
import { encodeId } from "@/lib/hash";
import {
    AVISO_CUENTA_NO_DISPONIBLE,
    EMPRESA_VISIBLE,
    ESTUDIANTE_VISIBLE,
    SELECT_VISIBILIDAD_EMPRESA,
    empresaVisible,
} from "@/lib/cuentas/visibilidad";

async function getCatalogoFrasesSafe(filter?: { activo?: boolean; id?: { in: string[] } }): Promise<Array<{ id: string; texto: string; polaridad: any; activo: boolean }>> {
    try {
        if ((prisma as any).catalogoFrasesTestimonio?.findMany) {
            return await (prisma as any).catalogoFrasesTestimonio.findMany({
                where: filter || { activo: true },
                orderBy: { creadoEn: "asc" }
            });
        }
    } catch {
        // Fallback a queryRaw
    }

    try {
        if (filter?.id?.in) {
            if (filter.id.in.length === 0) return [];
            return await prisma.$queryRaw<Array<{ id: string; texto: string; polaridad: any; activo: boolean }>>`
                SELECT id, texto, polaridad, activo FROM "CatalogoFrasesTestimonio"
                WHERE activo = true AND id = ANY(${filter.id.in}::text[])
                ORDER BY "creadoEn" ASC
            `;
        }
        return await prisma.$queryRaw<Array<{ id: string; texto: string; polaridad: any; activo: boolean }>>`
            SELECT id, texto, polaridad, activo FROM "CatalogoFrasesTestimonio"
            WHERE activo = true
            ORDER BY "creadoEn" ASC
        `;
    } catch (e: any) {
        console.error("Error al consultar CatalogoFrasesTestimonio:", e);
        return [];
    }
}

export async function obtenerCatalogoFrasesAction() {
    // DEC-085: con el interruptor apagado no se consulta nada
    if (!estaEncendido("testimonios")) return { success: false, error: MENSAJE_FUNCION_APAGADA, frases: [] };
    try {
        const frases = await getCatalogoFrasesSafe();
        return { success: true, frases };
    } catch (e: any) {
        return { success: false, error: e.message, frases: [] };
    }
}

export async function obtenerMiTestimonioParaEmpresaAction(empresaId: number) {
    if (!estaEncendido("testimonios")) return { success: false, testimonio: null };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, testimonio: null };
    }

    const testimonio = await prisma.testimonioEmpresa.findFirst({
        where: {
            empresaId,
            estudianteId: usuario.estudiante.id,
            archivadoEn: null
        }
    });

    return { success: true, testimonio };
}

export async function crearTestimonioEstadiaAction(input: {
    experienciaId: number;
    calidadAprendizaje: number;
    apoyoTutorEmpresarial: number;
    ambienteLaboral: number;
    cumplimientoApoyos: number;
    recomiendaEstadia: boolean;
    tagsSeleccionados: string[];
    esAnonimo?: boolean;
}) {
    // DEC-085: con el interruptor apagado no se aceptan testimonios nuevos. DEC-090: se evalúa una estadía acreditada,
    // así que también piden las acreditaciones
    if (!estaEncendido("testimonios") || !estaEncendido("acreditaciones")) {
        return { success: false, error: MENSAJE_FUNCION_APAGADA };
    }

    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo los estudiantes pueden emitir evaluaciones de estadías." };
    }

    const experiencia = await prisma.experienciaEstudiante.findUnique({
        where: { id: input.experienciaId },
        include: { empresa: { include: { usuario: SELECT_VISIBILIDAD_EMPRESA.usuario } } }
    });

    if (!experiencia) {
        return { success: false, error: "La experiencia seleccionada no existe." };
    }

    if (experiencia.estudianteId !== usuario.estudiante.id) {
        return { success: false, error: "No tienes permiso para evaluar sobre esta experiencia." };
    }

    // Regla de Oro / Axioma: La experiencia debe estar formalmente confirmada
    const estatusValidos = ["CONFIRMADA_EMPRESA", "CONFIRMADA_INSTITUCION", "ACREDITACION_AUTOMATICA"];
    if (!estatusValidos.includes(experiencia.estatusConfirmacion)) {
        return {
            success: false,
            error: "Solo puedes publicar una opinión si tu estadía o práctica ha sido formalmente acreditada."
        };
    }

    if (!experiencia.empresaId) {
        return {
            success: false,
            error: "La empresa asociada no cuenta con un perfil registrado en Joby para recibir evaluaciones públicas."
        };
    }

    // RN-GEN-05: no se evalúa a una empresa que ya no se muestra (inactiva o sin aprobar).
    if (!empresaVisible(experiencia.empresa)) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    // Validar calificaciones 1 a 5
    const califs = [
        input.calidadAprendizaje,
        input.apoyoTutorEmpresarial,
        input.ambienteLaboral,
        input.cumplimientoApoyos
    ];
    for (const c of califs) {
        if (!Number.isInteger(c) || c < 1 || c > 5) {
            return { success: false, error: "Las calificaciones deben ser números enteros entre 1 y 5 estrellas." };
        }
    }

    // Validar tags seleccionados (mínimo 1, máximo 3)
    if (!Array.isArray(input.tagsSeleccionados) || input.tagsSeleccionados.length < 1 || input.tagsSeleccionados.length > 3) {
        return { success: false, error: "Debes seleccionar entre 1 y 3 frases que describan tu experiencia." };
    }

    // Validar que los tags existan y estén activos en el catálogo
    const tagsValidos = await getCatalogoFrasesSafe({
        id: { in: input.tagsSeleccionados },
        activo: true
    });
    const idsValidos = tagsValidos.map(t => t.id);
    if (idsValidos.length === 0) {
        return { success: false, error: "Las frases seleccionadas no son válidas o están inactivas." };
    }

    // Unicidad: buscar si ya existe testimonio activo para este estudiante y empresa
    const testimonioPrevio = await prisma.testimonioEmpresa.findFirst({
        where: {
            empresaId: experiencia.empresaId,
            estudianteId: usuario.estudiante.id,
            archivadoEn: null
        }
    });

    let testimonioId: number;

    if (testimonioPrevio) {
        // Actualizar testimonio existente (Modo edición)
        const actualizado = await prisma.testimonioEmpresa.update({
            where: { id: testimonioPrevio.id },
            data: {
                experienciaId: experiencia.id,
                calidadAprendizaje: input.calidadAprendizaje,
                apoyoTutorEmpresarial: input.apoyoTutorEmpresarial,
                ambienteLaboral: input.ambienteLaboral,
                cumplimientoApoyos: input.cumplimientoApoyos,
                recomiendaEstadia: input.recomiendaEstadia,
                tagsSeleccionados: idsValidos,
                esAnonimo: Boolean(input.esAnonimo),
                comentario: null,
                publicado: true
            }
        });
        testimonioId = actualizado.id;
    } else {
        // Crear nuevo testimonio
        const creado = await prisma.testimonioEmpresa.create({
            data: {
                empresaId: experiencia.empresaId,
                estudianteId: usuario.estudiante.id,
                experienciaId: experiencia.id,
                calidadAprendizaje: input.calidadAprendizaje,
                apoyoTutorEmpresarial: input.apoyoTutorEmpresarial,
                ambienteLaboral: input.ambienteLaboral,
                cumplimientoApoyos: input.cumplimientoApoyos,
                recomiendaEstadia: input.recomiendaEstadia,
                tagsSeleccionados: idsValidos,
                esAnonimo: Boolean(input.esAnonimo),
                comentario: null,
                publicado: true
            }
        });
        testimonioId = creado.id;
    }

    revalidatePath(`/perfil-publico-empresa/${encodeId(experiencia.empresaId)}`);
    revalidatePath("/perfil");

    return {
        success: true,
        testimonioId,
        mensaje: "¡Evaluación registrada con éxito! Tu retroalimentación ayuda a futuros compañeros universitarios."
    };
}

const SIN_TESTIMONIOS = {
    success: true,
    testimonios: [],
    estadisticas: {
        total: 0,
        promedioGeneral: 0,
        promedioAprendizaje: 0,
        promedioTutor: 0,
        promedioAmbiente: 0,
        promedioApoyos: 0,
        porcentajeRecomienda: 0
    }
};

export async function obtenerTestimoniosEmpresaAction(empresaId: number) {
    // DEC-085: con el interruptor apagado no se muestra ningún testimonio
    if (!estaEncendido("testimonios")) return SIN_TESTIMONIOS;

    const [testimonios, catalogo] = await Promise.all([
        prisma.testimonioEmpresa.findMany({
            where: {
                empresaId,
                publicado: true,
                ocultoPorModeracion: false,
                archivadoEn: null,
                // RN-GEN-05: el testimonio de un estudiante que ya no se muestra se oculta (también si es anónimo).
                estudiante: ESTUDIANTE_VISIBLE
            },
            orderBy: { createdAt: "desc" },
            include: {
                estudiante: {
                    select: {
                        nombre: true,
                        carrera: { select: { nombre: true } }
                    }
                },
                experiencia: {
                    select: {
                        puestoFuncion: true,
                        tipo: true,
                        estatusConfirmacion: true,
                        fechaInicio: true,
                        fechaFin: true
                    }
                }
            }
        }),
        getCatalogoFrasesSafe()
    ]);

    const mapaFrases = new Map(catalogo.map(f => [f.id, { id: f.id, texto: f.texto, polaridad: f.polaridad }]));

    const total = testimonios.length;
    if (total === 0) return SIN_TESTIMONIOS;

    const sumAprendizaje = testimonios.reduce((acc, t) => acc + t.calidadAprendizaje, 0);
    const sumTutor = testimonios.reduce((acc, t) => acc + t.apoyoTutorEmpresarial, 0);
    const sumAmbiente = testimonios.reduce((acc, t) => acc + t.ambienteLaboral, 0);
    const sumApoyos = testimonios.reduce((acc, t) => acc + t.cumplimientoApoyos, 0);
    const totalRecomiendan = testimonios.filter(t => t.recomiendaEstadia).length;

    const promedioAprendizaje = Number((sumAprendizaje / total).toFixed(1));
    const promedioTutor = Number((sumTutor / total).toFixed(1));
    const promedioAmbiente = Number((sumAmbiente / total).toFixed(1));
    const promedioApoyos = Number((sumApoyos / total).toFixed(1));
    const promedioGeneral = Number(((promedioAprendizaje + promedioTutor + promedioAmbiente + promedioApoyos) / 4).toFixed(1));
    const porcentajeRecomienda = Math.round((totalRecomiendan / total) * 100);

    const testimoniosFormateados = testimonios.map(t => {
        const tagsResueltos = (t.tagsSeleccionados || [])
            .map(id => mapaFrases.get(id))
            .filter(Boolean);

        return {
            id: t.id,
            empresaId: t.empresaId,
            experienciaId: t.experienciaId,
            calidadAprendizaje: t.calidadAprendizaje,
            apoyoTutorEmpresarial: t.apoyoTutorEmpresarial,
            ambienteLaboral: t.ambienteLaboral,
            cumplimientoApoyos: t.cumplimientoApoyos,
            recomiendaEstadia: t.recomiendaEstadia,
            esAnonimo: t.esAnonimo,
            tags: tagsResueltos,
            tagsSeleccionados: t.tagsSeleccionados,
            createdAt: t.createdAt,
            estudiante: {
                nombre: t.esAnonimo ? "Estudiante Verificado" : t.estudiante.nombre,
                carrera: t.estudiante.carrera
            },
            experiencia: t.experiencia
        };
    });

    return {
        success: true,
        testimonios: testimoniosFormateados,
        estadisticas: {
            total,
            promedioGeneral,
            promedioAprendizaje,
            promedioTutor,
            promedioAmbiente,
            promedioApoyos,
            porcentajeRecomienda
        }
    };
}

export async function obtenerMisExperienciasParaEvaluarAction() {
    if (!estaEncendido("testimonios")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "No autenticado." };
    }

    const estatusValidos = ["CONFIRMADA_EMPRESA", "CONFIRMADA_INSTITUCION", "ACREDITACION_AUTOMATICA"];
    const experiencias = await prisma.experienciaEstudiante.findMany({
        where: {
            estudianteId: usuario.estudiante.id,
            estatusConfirmacion: { in: estatusValidos as any },
            empresaId: { not: null },
            // RN-GEN-05: no se ofrece evaluar a una empresa que ya no se muestra.
            empresa: EMPRESA_VISIBLE
        },
        include: {
            empresa: {
                select: {
                    id: true,
                    nombre_comercial: true,
                    logo_url: true
                }
            },
            testimonio: true
        }
    });

    return {
        success: true,
        experiencias
    };
}

