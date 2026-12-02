"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus";
import { urlPerfilPublicoVacante } from "@/lib/vacanteUrls";
import { etiquetaContrato, etiquetaModalidad } from "@/lib/etiquetasVacante";
import { elegirRecomendaciones } from "@/lib/recomendacionesVacantes";

// DEC-089 (opción B): las vacantes que piden habilidades que el estudiante tiene, ordenadas por cuántas coinciden y
// luego por fecha (`elegirRecomendaciones`). Sin porcentaje y sin IA: no gasta tokens.

export interface RecomendacionExplicable {
    vacanteId: number;
    titulo: string;
    /** El detalle de la vacante (perfil público de la empresa con la vacante abierta) */
    enlace: string;
    empresaNombre: string;
    /** Ya con su nombre en español (HZ-117) */
    modalidad: string;
    tipoContrato: string;
    estado?: string | null;
    municipio?: string | null;
    /** Las habilidades que pide la vacante y el estudiante tiene, y las que le faltan */
    habilidadesCoincidentes: string[];
    habilidadesFaltantes: string[];
}

export async function obtenerRecomendacionesExplicablesAction(): Promise<{
    success: boolean;
    recomendaciones?: RecomendacionExplicable[];
    error?: string;
}> {
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo los estudiantes pueden recibir recomendaciones personalizadas de vacantes." };
    }

    const estudiante = await prisma.estudiante.findUnique({
        where: { id: usuario.estudiante.id },
        select: { habilidades: true },
    });
    if (!estudiante) return { success: false, error: "Estudiante no encontrado." };
    if (estudiante.habilidades.length === 0) return { success: true, recomendaciones: [] };

    // RN-VAC-04 + RN-GEN-05: solo vacantes que el estudiante puede ver. Primero lo mínimo de todas para elegir; los
    // detalles (con el logo) solo de las elegidas
    const candidatas = await prisma.vacante.findMany({
        where: filtroVacanteVisibleParaEstudiantes(),
        select: { id: true, habilidades_req: true, createdAt: true },
    });
    const elegidas = elegirRecomendaciones(estudiante.habilidades, candidatas);
    if (elegidas.length === 0) return { success: true, recomendaciones: [] };

    const detalles = await prisma.vacante.findMany({
        where: { id: { in: elegidas.map((v) => v.id) } },
        select: {
            id: true, empresaId: true, titulo: true, modalidad: true, tipo_contrato: true, estado: true, municipio: true,
            // Sin el logo: el widget no lo muestra (HZ-133)
            empresa: { select: { nombre_comercial: true } },
        },
    });
    const porId = new Map(detalles.map((d) => [d.id, d]));

    const recomendaciones = elegidas.flatMap(({ id, coincidentes, faltantes }) => {
        const vacante = porId.get(id);
        if (!vacante) return [];
        return [{
            vacanteId: vacante.id,
            titulo: vacante.titulo,
            enlace: urlPerfilPublicoVacante(vacante.empresaId, vacante.id),
            empresaNombre: vacante.empresa.nombre_comercial,
            modalidad: etiquetaModalidad(vacante.modalidad),
            tipoContrato: etiquetaContrato(vacante.tipo_contrato),
            estado: vacante.estado,
            municipio: vacante.municipio,
            habilidadesCoincidentes: coincidentes,
            habilidadesFaltantes: faltantes,
        }];
    });

    return { success: true, recomendaciones };
}
