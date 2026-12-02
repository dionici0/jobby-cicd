import { prisma } from "@/lib/prisma";
import { filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus";
import { EMPRESA_VISIBLE, ESTUDIANTE_VISIBLE } from "@/lib/cuentas/visibilidad";

export type IndicadoresPublicos = {
    estudiantesRegistrados: number;
    empresasVerificadas: number;
    vacantesAbiertas: number;
    cargadoEn: string;
};

export async function obtenerIndicadoresPublicos(): Promise<IndicadoresPublicos> {
    // RN-GEN-05: solo cuentan las cuentas que se pueden mostrar (activas y, si es empresa, aprobada).
    const [estudiantes, empresas, vacantes] = await Promise.all([
        prisma.estudiante.count({ where: ESTUDIANTE_VISIBLE }),
        prisma.empresa.count({ where: EMPRESA_VISIBLE }),
        prisma.vacante.count({ where: filtroVacanteVisibleParaEstudiantes() }),
    ]);

    return {
        estudiantesRegistrados: estudiantes,
        empresasVerificadas: empresas,
        vacantesAbiertas: vacantes,
        cargadoEn: new Date().toISOString(),
    };
}
