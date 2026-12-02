import type { Prisma } from "@prisma/client";

// Datos académicos del estudiante para la app móvil (commit f502330, adaptado a develop): los usan el inicio de sesión,
// la verificación del código y `GET /api/v1/perfil`, así las tres respuestas dicen lo mismo.

export const SELECT_DATOS_ACADEMICOS = {
    id: true,
    nombre: true,
    apellidoPaterno: true,
    apellidoMaterno: true,
    matricula: true,
    periodo_academico: true,
    foto_perfil_url: true,
    estatus_academico: true,
    carrera: { select: { id: true, nombre: true } },
    universidad: { select: { id: true, nombre: true, siglas: true, tipo_periodo: true } },
} as const satisfies Prisma.EstudianteSelect;

export type EstudianteAcademico = Prisma.EstudianteGetPayload<{ select: typeof SELECT_DATOS_ACADEMICOS }>;

/** «3° cuatrimestre», o «3° semestre» si la universidad es semestral (como dice la web). */
export function textoPeriodoAcademico(periodo: number | null, tipoPeriodo?: string | null): string | null {
    if (!periodo) return null;
    const tipo = tipoPeriodo?.toUpperCase().startsWith("SEMESTR") ? "semestre" : "cuatrimestre";
    return `${periodo}° ${tipo}`;
}

/**
 * `incluirFoto`: la foto se guarda como data URL y puede pesar megas; al entrar solo viaja `tieneFoto`, y la foto, en
 * `GET /api/v1/perfil`.
 */
export function datosAcademicos(estudiante: EstudianteAcademico, { incluirFoto = false }: { incluirFoto?: boolean } = {}) {
    const nombreCompleto = [estudiante.nombre, estudiante.apellidoPaterno, estudiante.apellidoMaterno]
        .filter(Boolean).join(" ");
    return {
        id: estudiante.id,
        nombre: estudiante.nombre,
        apellidoPaterno: estudiante.apellidoPaterno,
        apellidoMaterno: estudiante.apellidoMaterno,
        nombreCompleto,
        matricula: estudiante.matricula,
        periodo_academico: estudiante.periodo_academico,
        periodo_academico_texto: textoPeriodoAcademico(estudiante.periodo_academico, estudiante.universidad?.tipo_periodo),
        carrera: estudiante.carrera ? { id: estudiante.carrera.id, nombre: estudiante.carrera.nombre } : null,
        universidad: estudiante.universidad
            ? {
                id: estudiante.universidad.id,
                nombre: estudiante.universidad.nombre,
                siglas: estudiante.universidad.siglas,
                tipo_periodo: estudiante.universidad.tipo_periodo,
            }
            : null,
        tieneFoto: !!estudiante.foto_perfil_url,
        ...(incluirFoto ? { foto_perfil_url: estudiante.foto_perfil_url } : {}),
        estatus_academico: estudiante.estatus_academico,
    };
}
